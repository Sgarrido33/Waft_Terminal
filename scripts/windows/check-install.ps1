# Installs over the app while a terminal is open, and then takes it away. For the
# build machine: it leaves no app installed.
param([Parameter(Mandatory)] [string]$Setup, [Parameter(Mandatory)] [string]$Exe, [Parameter(Mandatory)] [string]$Identifier, [string]$Out = 'install')
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force $Out | Out-Null
. "$PSScriptRoot/common.ps1"
$folder = Split-Path $Exe; $result = [ordered]@{}; $failed = @()
function Expect([string]$what, [bool]$ok) { $result[$what] = $ok; if (!$ok) { $script:failed += $what }; "$(if ($ok) { 'ok    ' } else { 'FAILED' }) $what" | Write-Host }
function Until([int]$seconds, [scriptblock]$test) {
  $clock = [Diagnostics.Stopwatch]::StartNew()
  while ($clock.Elapsed.TotalSeconds -lt $seconds) { if (& $test) { return $true }; Start-Sleep -Milliseconds 200 }
  $false
}
# The terminal of the app runs in the console that came with it.
function Console($app) { $ids = Tree $app.Id; @(Get-Process OpenConsole -ErrorAction SilentlyContinue | Where-Object { $ids.Contains([uint32]$_.Id) -and $_.Path -eq "$folder\OpenConsole.exe" }).Count -gt 0 }
function Left { @(Get-ChildItem $folder -Recurse -File -ErrorAction SilentlyContinue | ForEach-Object Name) }

$dir = Join-Path $env:APPDATA $Identifier
Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue; New-Item -ItemType Directory -Force $dir | Out-Null
@{ welcome = 'seen' } | ConvertTo-Json | Set-Content -Encoding utf8NoBOM (Join-Path $dir 'terax-settings.json')
try {
  $app = Start-Process $Exe -PassThru
  Expect 'the terminal uses the console of the installer' (Until 40 { Console $app })

  $before = (Get-Item "$folder\OpenConsole.exe").CreationTimeUtc
  $again = Start-Process $Setup '/S' -PassThru
  Expect 'it installs over an open app' ($again.WaitForExit(90000) -and $again.ExitCode -eq 0)
  $files = Left; $result.files = $files
  Expect 'both files of the console are there' ('OpenConsole.exe' -in $files -and 'conpty.dll' -in $files)
  Expect 'no old file is left' (!($files -like '*.old.*'))
  $result.consoleCreated = "$before, then $((Get-Item "$folder\OpenConsole.exe").CreationTimeUtc)"

  Get-Process warp_alt -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 2
  $app = Start-Process $Exe -PassThru
  Expect 'the terminal works after that' (Until 40 { Console $app })

  # The uninstaller goes on from a copy of itself, so its end says nothing.
  Start-Process "$folder\uninstall.exe" '/S' -Wait
  $gone = Until 60 { !(Left).Count }; $result.left = Left
  Expect 'uninstalling leaves no file' $gone
}
catch { $failed += "$_"; $_ | Out-String | Write-Host }
finally {
  Get-Process warp_alt -ErrorAction SilentlyContinue | Stop-Process -Force
  $result.failed = $failed
  $result | ConvertTo-Json -Depth 5 | Tee-Object "$Out/install.json"
}
if ($failed.Count) { throw "$($failed.Count) checks failed" }
