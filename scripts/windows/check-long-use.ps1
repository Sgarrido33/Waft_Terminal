# Checks on real Windows that long use leaves nothing behind: tabs that open and
# close, and a window that closes to the background and comes back, many times.
# For the build machine: it starts the app with a clean profile.
param([Parameter(Mandatory)] [string]$Exe, [Parameter(Mandatory)] [string]$Identifier, [string]$Out = 'long-use')
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force $Out | Out-Null
$Out = (Resolve-Path $Out).Path
. "$PSScriptRoot/common.ps1"
$work = Join-Path $env:TEMP 'check-long-use'
Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue; New-Item -ItemType Directory $work | Out-Null
$env:CHECK = $work
$result = [ordered]@{}; $failed = @(); $samples = [Collections.Generic.List[object]]::new()
function Expect([string]$what, [bool]$ok) { $result[$what] = $ok; if (!$ok) { $script:failed += $what }; "$(if ($ok) { 'ok    ' } else { 'FAILED' }) $what" | Write-Host }
function Until([int]$seconds, [scriptblock]$test) {
  $clock = [Diagnostics.Stopwatch]::StartNew()
  while ($clock.Elapsed.TotalSeconds -lt $seconds) { if (& $test) { return $true }; Start-Sleep -Milliseconds 100 }
  $false
}
function Window { $ids = [System.Collections.Generic.HashSet[uint32]]::new(); [void]$ids.Add($app.Id); [Probe]::FindWindow($ids) }
function Run([string]$line) { [Probe]::Type($line); Start-Sleep -Milliseconds 300; [Probe]::Key(0x0D) }
function Sample([string]$when) {
  $use = Usage $app.Id; $main = Get-Process -Id $app.Id
  $one = [ordered]@{ when = $when; memoryMB = $use.privateMB; processes = $use.processes; handles = $main.HandleCount; threads = $main.Threads.Count; byProcess = $use.byProcess }
  $samples.Add($one); "$when`: $($one.memoryMB) MB, $($one.processes) processes, $($one.handles) handles, $($one.threads) threads" | Write-Host
  $one
}

$dir = Join-Path $env:APPDATA $Identifier
Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue; New-Item -ItemType Directory -Force $dir | Out-Null
@{ welcome = 'seen'; terminalShell = "$env:WINDIR\System32\cmd.exe" } | ConvertTo-Json | Set-Content -Encoding utf8NoBOM (Join-Path $dir 'terax-settings.json')
$app = Start-Process $Exe -PassThru
try {
  if (!(Until 40 { (Window) -ne [IntPtr]::Zero })) { throw 'no window' }
  Start-Sleep 8; $h = Window; [Probe]::Place($h, 1000, 680); Start-Sleep 1; [void][Probe]::Front($h); [Probe]::Click($h, 0.7, 0.5); Start-Sleep 1

  # The first tabs fill caches that stay, so what counts is the growth after them.
  foreach ($round in 0..3) {
    foreach ($n in 1..8) {
      [Probe]::Chord(0x54); Start-Sleep -Milliseconds 1200
      Run "echo $n>%CHECK%\tab-$round-$n"; Start-Sleep -Milliseconds 400
      [Probe]::Chord(0x57); Start-Sleep -Milliseconds 700
    }
    Start-Sleep 3; $now = Sample "tabs $(8 * ($round + 1))"
    if ($round -eq 0) { $first = $now }
  }
  Expect 'every tab ran its command' (@(Get-ChildItem "$work/tab-*").Count -eq 32)
  Expect 'closed tabs leave no process' ($now.processes -le $first.processes)
  Expect 'closed tabs leave no handles' ($now.handles - $first.handles -lt 48)
  Expect 'closed tabs give their memory back' ($now.memoryMB - $first.memoryMB -lt 40)
  [Probe]::Shot($h, "$Out/1-tabs.png")

  Run 'ping -n 600 127.0.0.1'; Start-Sleep 2
  $first = Sample 'before closing the window'; $same = $true
  # Each ten times are measured alone: a leak grows in all of them, a cache only
  # in the first.
  foreach ($n in 1..30) {
    [void]$app.CloseMainWindow(); $same = $same -and (Until 10 { (Window) -eq [IntPtr]::Zero })
    $second = Start-Process $Exe -PassThru
    $same = $same -and (Until 10 { (Window) -eq $h }) -and $second.WaitForExit(8000); Start-Sleep -Milliseconds 500
    if ($n % 10 -eq 0) { Start-Sleep 3; $now = Sample "after $n times"; if ($n -eq 10) { $tenth = $now } }
  }
  Expect 'the same window comes back each time' $same
  Expect 'reopening leaves no process' ($now.processes -le $first.processes)
  Expect 'reopening leaves no handles' ($now.handles - $tenth.handles -lt 40)
  Expect 'reopening gives its memory back' ($now.memoryMB - $first.memoryMB -lt 40)
  Expect 'the program in the terminal is still there' ([bool](Get-Process ping -ErrorAction SilentlyContinue))
  [Probe]::Shot($h, "$Out/2-back.png")
}
catch { $failed += "$_"; $_ | Out-String | Write-Host }
finally {
  if (!$app.HasExited) { $app.Kill($true) }
  $result.failed = $failed; $result.samples = $samples
  $result | ConvertTo-Json -Depth 5 | Tee-Object "$Out/long-use.json"
}
if ($failed.Count) { throw "$($failed.Count) checks failed" }
