# Run in a fresh process with powershell.exe -NoProfile -File profile.test.ps1
# or pwsh -NoProfile -File profile.test.ps1.
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$profilePath = Join-Path $PSScriptRoot 'profile.ps1'
$env:TERAX_BLOCKS = ''
function global:prompt { 'original prompt' }

# Where Windows PowerShell ends up instead of a folder with brackets.
$folder = Join-Path ([System.IO.Path]::GetTempPath()) "terax [$PID]"
[void][System.IO.Directory]::CreateDirectory($folder)
$env:TERAX_START = $folder
Set-Location -LiteralPath $PSHOME

# No Warp_Alt variables or native command status exist in a fresh shell.
. $profilePath
if ((Split-Path -Leaf (Get-Location).ProviderPath) -ne "terax [$PID]") { throw 'The shell did not go to its folder' }
if (Test-Path Env:TERAX_START) { throw 'The folder to start in was left behind' }
Set-Location -LiteralPath $PSScriptRoot
Remove-Item -LiteralPath $folder
Get-Variable -Name __terax_missing_test_variable -ErrorAction SilentlyContinue
$first = prompt
if (-not $first.Contains(']133;D;1')) {
    throw 'The first prompt lost the failed cmdlet status'
}
if (-not $first.Contains('original prompt')) {
    throw 'The user prompt was replaced'
}

$shell = (Get-Process -Id $PID).Path
$Error.Clear()
& $shell -NoProfile -Command 'exit 17'
$second = prompt
if (-not $second.Contains(']133;D;17') -or $global:LASTEXITCODE -ne 17) {
    throw 'The prompt did not preserve the last native exit code'
}

# LASTEXITCODE stays at 17 while the commands that follow are not programs.
Get-Date | Out-Null
$third = prompt
if (-not $third.Contains(']133;D;0') -or $global:LASTEXITCODE -ne 17) {
    throw 'A command that worked was reported with the code of an earlier program'
}
Write-Error 'failed' -ErrorAction SilentlyContinue
if (-not (prompt).Contains(']133;D;1' + [char]27)) {
    throw 'A failed cmdlet was not reported as such'
}

# With $ErrorActionPreference = 'Stop' the list of errors holds the exception.
$Error.Insert(0, [System.Management.Automation.RuntimeException]::new('stopped'))
Write-Error 'failed' -ErrorAction Ignore
if (-not (prompt).Contains(']133;D;1' + [char]27)) {
    throw 'An error that stopped a command was reported with the code of an earlier program'
}
# A line that cannot be read runs nothing, and leaves $? as it was.
$Error.Insert(0, [System.Management.Automation.ParseException]::new('unread'))
Get-Date | Out-Null
if (-not (prompt).Contains(']133;D;1' + [char]27)) { throw 'A line that cannot be read was reported as good' }
$Error.Clear()

# The prompt of the user can tell a failure, as in a normal PowerShell.
function global:__terax_user_prompt { "status $?" }
Write-Error 'failed' -ErrorAction SilentlyContinue
if (-not (prompt).Contains('status False')) { throw 'The user prompt lost the failed status' }
Get-Date | Out-Null
if (-not (prompt).Contains('status True')) { throw 'The user prompt lost the good status' }

$env:TERAX_BLOCKS = '1'
$initialBlock = prompt
if (-not $initialBlock.Contains(']133;B') -or $initialBlock.Contains('original prompt') -or
    $initialBlock.Contains("`n`n")) {
    throw 'The initial block prompt rendered the shell prompt or an extra gap'
}

# A second load must preserve the state collected by the readline hook.
$global:__terax_block_seen = $true
. $profilePath
if (-not (prompt).Contains("`n`n")) {
    throw 'Reloading the profile reset the block prompt'
}

$global:__terax_readline_done = $false
function global:PSConsoleHostReadLine {
    ('a' * 255) + [char]::ConvertFromUtf32(0x1F600) + 'b'
}
__terax_install_readline
$captured = [System.IO.StringWriter]::new()
$previous = [Console]::Out
[Console]::SetOut($captured)
try {
    $line = PSConsoleHostReadLine
} finally {
    [Console]::SetOut($previous)
}
$esc = [char]27
$expected = "$esc]133;C;$('a' * 255)$esc\"
if (-not [string]::Equals($captured.ToString(), $expected, [StringComparison]::Ordinal)) {
    throw 'The command label was cut inside a surrogate pair'
}
if ($line -cne (('a' * 255) + [char]::ConvertFromUtf32(0x1F600) + 'b')) {
    throw 'Truncating the label changed the submitted command'
}
