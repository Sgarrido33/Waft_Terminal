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
  # Extra environment variables, and only the latency, to compare builds.
  [hashtable]$Environment = @{},
  [switch]$OnlyLatency,
  [string]$Out = 'measurements',
  [int]$Starts = 4,
  [int]$Keys = 120,
  [int]$Gap = 60,
  # For an app that does not start in a terminal: how to get to one, how to open
  # one more, and the folder of its programs, to count the ones it detaches.
  [scriptblock]$Open,
  [scriptblock]$NewTab,
  [string]$Folder = ''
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
  if ($Folder) { Get-CimInstance Win32_Process -Property ProcessId, ExecutablePath | Where-Object { $_.ExecutablePath -like "$Folder\*" } | ForEach-Object { [void]$ids.Add($_.ProcessId) } }
  $perf = Get-CimInstance Win32_PerfRawData_PerfProc_Process | Where-Object { $ids.Contains([uint32]$_.IDProcess) }
  $cpu = 0.0; foreach ($i in $ids) { $q = Get-Process -Id $i -ErrorAction SilentlyContinue; if ($q) { $cpu += $q.TotalProcessorTime.TotalMilliseconds } }
  $own = $perf | Where-Object { $Name -like 'conhost*' -or $_.Name -notmatch '^(pwsh|powershell|cmd|conhost|OpenConsole)' }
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
  [Probe]::Close($h)
}
else {
  $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = $Browser; $result.browser = $Browser
  foreach ($key in $Environment.Keys) { Set-Item "env:$key" $Environment[$key] }
  if ($Identifier) {
    # Skips the welcome screen, as after the first start.
    $dir = Join-Path $env:APPDATA $Identifier
    # The tabs of the measurement before this one must not come back.
    Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue; New-Item -ItemType Directory -Force $dir | Out-Null
    '{"welcome":"seen","confirmCloseRunningTerminal":false}' | Set-Content -Encoding utf8NoBOM (Join-Path $dir 'terax-settings.json')
  }
  $firstMs = @(); $paintedMs = @(); $readyMs = @()
  for ($i = 0; $i -le $Starts; $i++) {
    $clock = [Diagnostics.Stopwatch]::StartNew()
    $p = if ($Arguments) { Start-Process $Exe $Arguments -PassThru } else { Start-Process $Exe -PassThru }
    $h = [IntPtr]::Zero
    while ($h -eq [IntPtr]::Zero -and $clock.ElapsedMilliseconds -lt 40000) {
      # A console window belongs to the shell inside it, not to conhost.
      if ($clock.ElapsedMilliseconds -gt 100 -and $Name -like 'conhost*') { $ids = Tree $p.Id }
      else { $ids = [System.Collections.Generic.HashSet[uint32]]::new(); [void]$ids.Add($p.Id) }
      $h = [Probe]::FindWindow($ids); if ($h -eq [IntPtr]::Zero) { Start-Sleep -Milliseconds 5 }
    }
    if ($h -eq [IntPtr]::Zero) { throw "$Name showed no window" }
    $times = [Probe]::Settled($h, $clock, 2000, 40000)
    # The first start fills caches (WebView2 profile), so it is reported apart.
    if ($i -eq 0) { $result.firstStartMs = [ordered]@{ window = [math]::Round($times[0]); painted = [math]::Round($times[1]); ready = [math]::Round($times[2]) } }
    else { $firstMs += $times[0]; $paintedMs += $times[1]; $readyMs += $times[2] }
    if ($i -lt $Starts) { [void]$p.CloseMainWindow(); if (-not $p.WaitForExit(8000)) { $p.Kill($true) }; Start-Sleep 2 }
  }
  $result.windowMs = Stats $firstMs; $result.paintedMs = Stats $paintedMs; $result.readyMs = Stats $readyMs
  [Probe]::Place($h, 960, 640); Start-Sleep 2
  $result.foreground = [Probe]::Front($h); # A click selects text in a console window.
  if ($Name -notlike 'conhost*') { if ($Open) { & $Open } else { [Probe]::Click($h, 0.7, 0.5) } }
  Start-Sleep 1; [Probe]::Check($h)
  [Probe]::Shot($h, "$Out/$Name-1-start.png")
  $note = ''; $all = [Probe]::Latency($h, $Keys, $Gap, [ref]$note)
  $result.latencyMs = Stats ($all | Where-Object { $_ -ge 0 }); $result.lost = @($all | Where-Object { $_ -lt 0 }).Count; $result.note = $note
  $result.raw = @($all | ForEach-Object { [math]::Round($_, 1) })
  if ($OnlyLatency) {
    [void]$p.CloseMainWindow(); if (-not $p.WaitForExit(8000)) { $p.Kill($true) }
    $result | ConvertTo-Json -Depth 6 | Set-Content -Encoding utf8 "$Out/$Name.json"
    foreach ($key in $Environment.Keys) { Remove-Item "env:$key" }
    return
  }
  [Probe]::Type('dir'); [Probe]::Key(0x0D); Start-Sleep 2; [Probe]::Shot($h, "$Out/$Name-2-dir.png")
  $probes = @(); Start-Sleep 10; $a = Usage $p.Id; $probes += $a
  foreach ($n in 1..2) { Start-Sleep 10; $b = Usage $p.Id; $probes += $b }
  $result.memory = $b; $result.memoryMB = Stats ($probes | ForEach-Object { $_.privateMB })
  $result.idleCpuPercent = [math]::Round(($b.cpuMs - $a.cpuMs) / 200, 2)
  if ($Identifier -or $NewTab) {
    # Three more tabs, each with its shell, as with several agents.
    foreach ($n in 1..3) { if ($NewTab) { & $NewTab } else { [Probe]::Chord(0x54) }; Start-Sleep 3 }
    [Probe]::Shot($h, "$Out/$Name-tabs.png"); Start-Sleep 8; $result.memoryFourTabs = Usage $p.Id
  }
  # 200,000 lines. The shell itself writes the time down, so a run that never
  # reached the terminal cannot pass for a fast one.
  [Probe]::Check($h); $mark = Join-Path $env:TEMP 'mark.txt'; Remove-Item $mark -ErrorAction SilentlyContinue
  $line = '$t=[datetime]::Now;1..200000;([datetime]::Now-$t).TotalMilliseconds>$env:TEMP/mark.txt'
  [Probe]::Type($line); $clock = [Diagnostics.Stopwatch]::StartNew(); [Probe]::Key(0x0D)
  while (-not (Test-Path $mark) -and $clock.ElapsedMilliseconds -lt 150000) { Start-Sleep -Milliseconds 50 }
  if (Test-Path $mark) {
    Start-Sleep 1; $result.output200kLinesMs = [math]::Round([double]::Parse((Get-Content $mark -Raw).Trim(), [cultureinfo]::CurrentCulture))
    Start-Sleep 5; $result.memoryAfterOutput = Usage $p.Id
  }
  else { $result.output200kLinesMs = $null; $result.outputError = 'the command did not finish or did not reach the shell' }
  [Probe]::Shot($h, "$Out/$Name-3-output.png")
  [void]$p.CloseMainWindow(); if (-not $p.WaitForExit(8000)) { $result.killed = $true; $p.Kill($true) }
}
$result | ConvertTo-Json -Depth 6 | Set-Content -Encoding utf8 "$Out/$Name.json"
$result | ConvertTo-Json -Depth 6 -Compress | Write-Host
