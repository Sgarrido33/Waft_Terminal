# Checks on real Windows what only shows there: one keyboard for several panes,
# an agent that goes on after the window is closed, and a computer that stays
# awake meanwhile. For the build machine: it starts the app with a clean profile.
param([Parameter(Mandatory)] [string]$Exe, [Parameter(Mandatory)] [string]$Identifier, [string]$Out = 'background')
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force $Out | Out-Null
$Out = (Resolve-Path $Out).Path
. "$PSScriptRoot/common.ps1"
$work = Join-Path $env:TEMP 'check-background'
Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue; New-Item -ItemType Directory $work | Out-Null
$result = [ordered]@{ startedIgnoringCtrlC = [Probe]::IgnoresCtrlC() }; $failed = @()
function Expect([string]$what, [bool]$ok) { $result[$what] = $ok; if (!$ok) { $script:failed += $what }; "$(if ($ok) { 'ok    ' } else { 'FAILED' }) $what" | Write-Host }
function Until([int]$seconds, [scriptblock]$test) {
  $clock = [Diagnostics.Stopwatch]::StartNew()
  while ($clock.Elapsed.TotalSeconds -lt $seconds) { if (& $test) { return $true }; Start-Sleep -Milliseconds 100 }
  $false
}
function Awake { (powercfg.exe /requests | Out-String) -match 'an agent is working' }
function Window { $ids = [System.Collections.Generic.HashSet[uint32]]::new(); [void]$ids.Add($app.Id); [Probe]::FindWindow($ids) }
function Beats { @(Get-Content "$work/beats.txt" -ErrorAction SilentlyContinue).Count }
function Run([string]$line) { [Probe]::Type($line); Start-Sleep -Milliseconds 300; [Probe]::Key(0x0D) }
function Screen([string]$name) {
  $size = [Windows.Forms.Screen]::PrimaryScreen.Bounds
  $picture = [Drawing.Bitmap]::new($size.Width, $size.Height); $from = [Drawing.Graphics]::FromImage($picture)
  $from.CopyFromScreen($size.Location, [Drawing.Point]::Empty, $size.Size); $from.Dispose()
  $picture.Save("$Out/$name.png"); $picture.Dispose()
}
function Load([int]$seconds) {
  $a = Usage $app.Id; $clock = [Diagnostics.Stopwatch]::StartNew(); Start-Sleep $seconds; $b = Usage $app.Id
  [ordered]@{ memoryMB = $b.privateMB; cpuPercent = [math]::Round(($b.cpuMs - $a.cpuMs) / $clock.ElapsedMilliseconds * 100, 2); byProcess = $b.byProcess }
}

# Says that it works, as an agent does, and proves twice a second that it lives.
# It notes the keys it gets and can end without the keyboard.
@'
$esc = [char]27
[Console]::Write("$esc]777;notify;Warp_Alt;claude;working$esc\")
foreach ($n in 1..400) { Add-Content "$PSScriptRoot/beats.txt" $n; Write-Host "line $n"
  while ([Console]::KeyAvailable) { Add-Content "$PSScriptRoot/keys.txt" ([Console]::ReadKey($true).KeyChar) }
  if (Test-Path "$PSScriptRoot/end") { break }; Start-Sleep -Milliseconds 500 }
'@ | Set-Content "$work/agent.ps1"

$dir = Join-Path $env:APPDATA $Identifier
Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue; New-Item -ItemType Directory -Force $dir | Out-Null
'{"welcome":"seen"}' | Set-Content -Encoding utf8NoBOM (Join-Path $dir 'terax-settings.json')
$env:CHECK = $work
$app = Start-Process $Exe -PassThru
try {
  if (!(Until 40 { (Window) -ne [IntPtr]::Zero })) { throw 'no window' }
  Start-Sleep 8; $h = Window; [Probe]::Place($h, 1000, 680); Start-Sleep 1; [void][Probe]::Front($h); [Probe]::Click($h, 0.7, 0.5); Start-Sleep 1

  # Each shell leaves a file with its own number.
  [Probe]::Chord(0x44); Start-Sleep 5; [Probe]::Chord(0x59); Start-Sleep 1
  Run '1>$env:CHECK/both-$PID'
  Expect 'both panes get what is typed' (Until 10 { @(Get-ChildItem "$work/both-*").Count -eq 2 })
  [Probe]::Shot($h, "$Out/1-together.png")
  [Probe]::Chord(0x59); Start-Sleep 1
  Run '1>$env:CHECK/one-$PID'; Start-Sleep 3
  Expect 'only one pane gets it after turning that off' (@(Get-ChildItem "$work/one-*").Count -eq 1)

  Expect 'nothing keeps the computer awake without an agent' (!(Awake))
  Run '&$env:CHECK/agent.ps1'
  Expect 'the agent starts' (Until 15 { (Beats) -gt 2 })
  Expect 'an agent at work keeps the computer awake' (Until 30 { Awake })
  $result.open = Load 15
  [Probe]::Shot($h, "$Out/2-agent.png")

  # With the button, which then has the keyboard inside the page.
  [Probe]::Click($h, 980 / 1000, 21 / 680)
  Expect 'closing hides the window' (Until 10 { (Window) -eq [IntPtr]::Zero })
  Start-Sleep 2; Screen '3-closed'
  Expect 'an icon by the clock leads back' ([Probe]::HasIcon($app.Id))
  $before = Beats; $result.closed = Load 20
  Expect 'the agent goes on' ((Beats) -ge $before + 25)
  Expect 'the computer still stays awake' (Awake)

  $clock = [Diagnostics.Stopwatch]::StartNew(); $second = Start-Process $Exe -PassThru
  Expect 'opening it again shows the same window' (Until 10 { (Window) -eq $h })
  $result.backMs = $clock.ElapsedMilliseconds
  Expect 'and leaves no second copy' ($second.WaitForExit(8000))
  Start-Sleep 1; [Probe]::Shot($h, "$Out/4-back.png")
  $before = Beats; Start-Sleep 3; Expect 'the agent still goes on' ((Beats) -gt $before)

  $result.keyboard = [Probe]::Keyboard()
  [Probe]::Type('k')
  Expect 'the keyboard works without a click' (Until 5 { Test-Path "$work/keys.txt" })
  [Probe]::Ctrl(0x43); Start-Sleep 2; $before = Beats; Start-Sleep 2
  Expect 'Ctrl+C stops the agent' ((Beats) -eq $before)
  # The checks that follow need it to end.
  New-Item "$work/end" | Out-Null; Start-Sleep 2
  Run '1>$env:CHECK/back-$PID'
  Expect 'the terminal goes on after the agent' (Until 10 { Test-Path "$work/back-*" })
  Expect 'the icon goes away' (!([Probe]::HasIcon($app.Id)))
  Expect 'the computer may sleep once the agent ends' (Until 30 { !(Awake) })
  [Probe]::Shot($h, "$Out/5-ended.png")

  Run 'ping -n 60 127.0.0.1'; Start-Sleep 2
  [void]$app.CloseMainWindow(); $hidden = Until 10 { (Window) -eq [IntPtr]::Zero }; Start-Sleep 1
  [Probe]::ClickIcon($app.Id)
  Expect 'a click on the icon brings it back' ($hidden -and (Until 10 { (Window) -eq $h }))
  Start-Sleep 2; $result.keyboardFromIcon = [Probe]::Keyboard()
  [void][Probe]::Front($h); [Probe]::Click($h, 0.7, 0.5); Start-Sleep 1; [Windows.Forms.SendKeys]::SendWait('^c'); Start-Sleep 3
  # SendKeys leaves out where the key is, as remote desktops and macros may do.
  Expect 'Ctrl+C from another program stops one too' (!(Get-Process ping -ErrorAction SilentlyContinue))
  Get-Process ping -ErrorAction SilentlyContinue | Stop-Process; Start-Sleep 1
  [void]$app.CloseMainWindow()
  Expect 'closing ends it when nothing runs' ($app.WaitForExit(10000))
}
catch { $failed += "$_"; $_ | Out-String | Write-Host; Screen 'error' }
finally {
  if (!$app.HasExited) { $app.Kill($true) }
  $result.failed = $failed
  $result | ConvertTo-Json -Depth 5 | Tee-Object "$Out/background.json"
}
if ($failed.Count) { throw "$($failed.Count) checks failed" }
