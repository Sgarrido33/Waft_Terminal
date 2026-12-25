# What the checks on real Windows share.
# The parts of Windows Forms are split differently in each version of .NET.
$parts = Get-ChildItem $PSHOME -Filter *.dll | Where-Object Name -Match '^System\.(Windows\.Forms|Drawing|Private\.Windows)[\w.]*\.dll$'
$basic = 'System.Collections', 'System.ComponentModel.Primitives', 'System.Diagnostics.Process', 'System.Threading', 'System.Threading.Thread', 'System.Runtime.InteropServices', 'System.Runtime', 'System.Linq', 'Microsoft.Win32.Primitives'
Add-Type -Path "$PSScriptRoot/Probe.cs" -ReferencedAssemblies (@($parts.FullName) + $basic)
[Probe]::Init()

function Tree([int]$root) {
  $all = Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId, CreationDate
  $born = @{}; foreach ($p in $all) { $born[$p.ProcessId] = $p.CreationDate }
  $ids = [System.Collections.Generic.HashSet[uint32]]::new(); [void]$ids.Add($root)
  # Windows gives the number of a program that ended to a new one, so a parent
  # younger than its child is not its parent.
  do { $more = $false; foreach ($p in $all) { if ($ids.Contains($p.ParentProcessId) -and $born[$p.ParentProcessId] -le $p.CreationDate -and $ids.Add($p.ProcessId)) { $more = $true } } } while ($more)
  , $ids
}
function Usage([int]$root) {
  $ids = Tree $root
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
