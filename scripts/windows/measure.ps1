# Measures an installed terminal on real Windows, from outside the program:
# start time, key-to-screen latency, memory and idle CPU. Needs a signed-in
# desktop, and nobody typing while it runs.
param(
  [Parameter(Mandatory)] [string]$Name,
  [string]$Exe,
  [string]$Arguments = '',
  [string]$Identifier = '',
  # Extra WebView2 switches, to compare them on the same build.
  [string]$Browser = '',
  [string]$Out = 'measurements',
  [int]$Starts = 5,
  [int]$Keys = 120,
  [int]$Gap = 60
)
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force $Out | Out-Null
# The parts of Windows Forms are split differently in each version of .NET.
$parts = Get-ChildItem $PSHOME -Filter *.dll | Where-Object Name -Match '^System\.(Windows\.Forms|Drawing|Private\.Windows)[\w.]*\.dll$'
$basic = 'System.Collections', 'System.ComponentModel.Primitives', 'System.Diagnostics.Process', 'System.Threading', 'System.Threading.Thread', 'System.Runtime.InteropServices', 'System.Runtime', 'System.Linq', 'Microsoft.Win32.Primitives'
Add-Type -Path "$PSScriptRoot/Probe.cs" -ReferencedAssemblies (@($parts.FullName) + $basic)
[Probe]::Init()

function Tree([int]$root) {
  $all = Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId, Name
  $ids = [System.Collections.Generic.HashSet[uint32]]::new(); [void]$ids.Add($root)
  do { $more = $false; foreach ($p in $all) { if ($ids.Contains($p.ParentProcessId) -and $ids.Add($p.ProcessId)) { $more = $true } } } while ($more)
  , $ids
}
function Usage([int]$root) {
  $ids = Tree $root
  $perf = Get-CimInstance Win32_PerfRawData_PerfProc_Process | Where-Object { $ids.Contains([uint32]$_.IDProcess) }
  $cpu = 0.0; foreach ($i in $ids) { $q = Get-Process -Id $i -ErrorAction SilentlyContinue; if ($q) { $cpu += $q.TotalProcessorTime.TotalMilliseconds } }
  $own = $perf | Where-Object { $_.Name -notmatch '^(pwsh|powershell|cmd|conhost|OpenConsole)' }
  [ordered]@{
    privateMB = [math]::Round(($own | Measure-Object WorkingSetPrivate -Sum).Sum / 1MB, 1)
    commitMB  = [math]::Round(($own | Measure-Object PrivateBytes -Sum).Sum / 1MB, 1)
    withShellPrivateMB = [math]::Round(($perf | Measure-Object WorkingSetPrivate -Sum).Sum / 1MB, 1)
    processes = @($perf).Count
    byProcess = @($perf | ForEach-Object { "$($_.Name)=$([math]::Round($_.WorkingSetPrivate/1MB,1))" })
    cpuMs = [math]::Round($cpu, 1)
  }
}
function Stats($values) {
  $v = @($values | Sort-Object); if (!$v.Count) { return $null }
  $at = { param($q) [math]::Round($v[[math]::Min($v.Count - 1, [int][math]::Floor($q * $v.Count))], 1) }
  [ordered]@{ n = $v.Count; min = & $at 0; p50 = & $at 0.5; p90 = & $at 0.9; p99 = & $at 0.99; max = & $at 1 }
}
$result = [ordered]@{ name = $Name; when = (Get-Date).ToString('s'); os = [Environment]::OSVersion.VersionString; cpu = (Get-CimInstance Win32_Processor | Select-Object -First 1).Name; gpu = @(Get-CimInstance Win32_VideoController | ForEach-Object Name) }

if ($Name -eq 'floor') {
  $h = [Probe]::Floor(); [void][Probe]::Front($h); $note = ''
  $all = [Probe]::Latency($h, $Keys, $Gap, [ref]$note)
  $result.latencyMs = Stats ($all | Where-Object { $_ -ge 0 }); $result.lost = @($all | Where-Object { $_ -lt 0 }).Count; $result.note = $note
}
else {
  $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = $Browser; $result.browser = $Browser
  if ($Identifier) {
    # Skips the welcome screen, as after the first start.
    $dir = Join-Path $env:APPDATA $Identifier; New-Item -ItemType Directory -Force $dir | Out-Null
    '{"welcome":"seen","confirmCloseRunningTerminal":false}' | Set-Content -Encoding utf8NoBOM (Join-Path $dir 'terax-settings.json')
  }
  $firstMs = @(); $readyMs = @()
  for ($i = 0; $i -le $Starts; $i++) {
    $clock = [Diagnostics.Stopwatch]::StartNew()
    $p = if ($Arguments) { Start-Process $Exe $Arguments -PassThru } else { Start-Process $Exe -PassThru }
    $h = [IntPtr]::Zero
    while ($h -eq [IntPtr]::Zero -and $clock.ElapsedMilliseconds -lt 40000) {
      $ids = [System.Collections.Generic.HashSet[uint32]]::new(); [void]$ids.Add($p.Id)
      $h = [Probe]::FindWindow($ids); if ($h -eq [IntPtr]::Zero) { Start-Sleep -Milliseconds 5 }
    }
    if ($h -eq [IntPtr]::Zero) { throw "$Name showed no window" }
    $times = [Probe]::Settled($h, $clock, 2000, 40000)
    # The first start fills caches (WebView2 profile), so it is reported apart.
    if ($i -eq 0) { $result.firstStartMs = [ordered]@{ window = [math]::Round($times[0]); ready = [math]::Round($times[1]) } }
    else { $firstMs += $times[0]; $readyMs += $times[1] }
    if ($i -lt $Starts) { [void]$p.CloseMainWindow(); if (-not $p.WaitForExit(8000)) { $p.Kill($true) }; Start-Sleep 2 }
  }
  $result.windowMs = Stats $firstMs; $result.readyMs = Stats $readyMs
  [Probe]::Place($h, 1100, 720); Start-Sleep 2
  $result.foreground = [Probe]::Front($h); [Probe]::Click($h, 0.6, 0.4); Start-Sleep 1
  [Probe]::Shot($h, "$Out/$Name-1-start.png")
  $note = ''; $all = [Probe]::Latency($h, $Keys, $Gap, [ref]$note)
  $result.latencyMs = Stats ($all | Where-Object { $_ -ge 0 }); $result.lost = @($all | Where-Object { $_ -lt 0 }).Count; $result.note = $note
  $result.raw = @($all | ForEach-Object { [math]::Round($_, 1) })
  [Probe]::Type('dir'); [Probe]::Key(0x0D); Start-Sleep 2; [Probe]::Shot($h, "$Out/$Name-2-dir.png")
  Start-Sleep 10; $a = Usage $p.Id; Start-Sleep 20; $b = Usage $p.Id
  $result.memory = $b; $result.idleCpuPercent = [math]::Round(($b.cpuMs - $a.cpuMs) / 200, 2)
  # 200,000 lines, to see throughput and what stays in memory.
  $clock = [Diagnostics.Stopwatch]::StartNew()
  if ($Name -ne 'conhost-cmd') {
    [Probe]::Type('1..200000'); [Probe]::Key(0x0D); $t = [Probe]::Settled($h, $clock, 2500, 90000); $result.output200kLinesMs = [math]::Round($t[1])
    Start-Sleep 5; $result.memoryAfterOutput = Usage $p.Id
  }
  [Probe]::Shot($h, "$Out/$Name-3-output.png")
  [void]$p.CloseMainWindow(); if (-not $p.WaitForExit(8000)) { $result.killed = $true; $p.Kill($true) }
}
$result | ConvertTo-Json -Depth 6 | Set-Content -Encoding utf8 "$Out/$Name.json"
$result | ConvertTo-Json -Depth 6 -Compress | Write-Host
