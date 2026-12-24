# Opens the app next to a stand-in for Claude Code and fails when any other
# window appears, or when the agent is started over and over.
param([Parameter(Mandatory)] [string]$Exe, [Parameter(Mandatory)] [string]$Identifier, [string]$Out = 'windows', [switch]$ExpectFailure)
$ErrorActionPreference = 'Stop'
$work = Join-Path $env:TEMP "check-$Identifier"; New-Item -ItemType Directory -Force $work, (Split-Path -Parent "$Out.txt") | Out-Null
$calls = Join-Path $work 'calls.txt'; Remove-Item $calls -ErrorAction SilentlyContinue
$source = Join-Path $work 'claude.cs'
@'
using System; using System.IO;
class P { static void Main(string[] a) {
  File.AppendAllText(Environment.GetEnvironmentVariable("CLAUDE_CALLS"), string.Join(" ", a) + "\n");
  System.Threading.Thread.Sleep(150); Console.WriteLine("2.1.999 (Claude Code)"); } }
'@ | Set-Content $source
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo "/out:$work\claude.exe" $source
if ($LASTEXITCODE) { throw 'could not build the stand-in' }
$env:CLAUDE_CALLS = $calls; $env:Path = "$work;$env:Path"
# As on the first start, which offers to set up the agents.
Remove-Item (Join-Path $env:APPDATA $Identifier) -Recurse -Force -ErrorAction SilentlyContinue
$film = Start-Process powershell.exe -PassThru -WindowStyle Hidden "-NoProfile -ExecutionPolicy Bypass -File `"$PSScriptRoot\film-start.ps1`" -Out `"$([IO.Path]::GetFullPath("$Out-start", $PWD))`""
Start-Sleep 2
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$PSScriptRoot/watch-windows.ps1" -Seconds 30 -Exe $Exe -Out "$Out.txt"
$film.WaitForExit(20000) | Out-Null
Get-Process ([IO.Path]::GetFileNameWithoutExtension($Exe)) -ErrorAction SilentlyContinue | Stop-Process -Force
$foreign = @(Get-Content "$Out.txt" | Where-Object { $_ -match ' SHOW ' -and $_ -notmatch 'class=(Tauri|Chrome|tooltips|Windows\.UI|MSCTFIME|IME)' })
$started = @(Get-Content $calls -ErrorAction SilentlyContinue).Count
$bad = $foreign.Count -gt 0 -or $started -gt 3 -or $started -eq 0
"$Identifier`: $($foreign.Count) foreign windows, agent started $started times" | Tee-Object "$Out-summary.txt"
$foreign | Select-Object -First 5
if ($bad -ne [bool]$ExpectFailure) { throw $(if ($bad) { 'windows flash on the screen' } else { 'the check did not notice a version with the fault' }) }
