# waft-shell-integration (PowerShell)
# Emits OSC 7 (cwd) + OSC 133 A/B/C/D so the host tracks cwd and prompt
# boundaries. C comes from a PSConsoleHostReadLine wrapper (PowerShell has no
# preexec hook).

# Under StrictMode, check that the global marker exists before reading it.
if ((Test-Path Variable:global:__WAFT_HOOKS_LOADED) -and
    $global:__WAFT_HOOKS_LOADED) { return }
$global:__WAFT_HOOKS_LOADED = $true
$global:__waft_readline_done = $false
$global:__waft_block_seen = $false
$global:__waft_last_error = $null

# Windows PowerShell starts in its own folder when the name of the one it was
# given has brackets. Any other place was chosen by the profile of the user.
if ($env:WAFT_START) {
    if ((Get-Location).Path -eq $PSHOME) {
        Set-Location -LiteralPath $env:WAFT_START -ErrorAction SilentlyContinue
    }
    Remove-Item Env:WAFT_START
}

if ($env:WAFT_CLI -and (Test-Path -LiteralPath $env:WAFT_CLI -PathType Leaf)) {
    function global:waft {
        & $env:WAFT_CLI @args
    }
}

try {
    [Console]::InputEncoding  = [System.Text.UTF8Encoding]::new($false)
    [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
    $global:OutputEncoding    = [System.Text.UTF8Encoding]::new($false)
} catch {}

# PowerShell 7 shows folders on a blue background, where the black text of a
# light theme cannot be read. A color chosen by the user stays.
try {
    $__waft_esc = [char]27
    if ($PSStyle.FileInfo.Directory -eq "$__waft_esc[44;1m") {
        $PSStyle.FileInfo.Directory = "$__waft_esc[34;1m"
    }
    Remove-Variable __waft_esc
} catch {}

if (Test-Path Function:prompt) {
    Copy-Item Function:prompt Function:__waft_user_prompt -Force -ErrorAction SilentlyContinue
}

function global:__waft_urlencode {
    param([string]$s)
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($s)
    $sb = [System.Text.StringBuilder]::new($bytes.Length)
    foreach ($b in $bytes) {
        if (($b -ge 0x30 -and $b -le 0x39) -or
            ($b -ge 0x41 -and $b -le 0x5A) -or
            ($b -ge 0x61 -and $b -le 0x7A) -or
            $b -eq 0x2F -or $b -eq 0x2E -or $b -eq 0x5F -or
            $b -eq 0x7E -or $b -eq 0x2D) {
            [void]$sb.Append([char]$b)
        } else {
            [void]$sb.AppendFormat('%{0:X2}', $b)
        }
    }
    $sb.ToString()
}

# Wrap PSConsoleHostReadLine (defined by PSReadLine) to emit OSC 133 C with
# the accepted command line just before execution. Installed lazily from
# prompt: PSReadLine may finish loading only after this profile has run.
function global:__waft_install_readline {
    if ($global:__waft_readline_done) { return }
    if (-not (Test-Path Function:PSConsoleHostReadLine)) { return }
    $global:__waft_readline_done = $true
    # global: is required -- a plain Function: copy made inside a function
    # lands in its local scope and vanishes when it returns, leaving the
    # wrapper calling a missing command on every read (empty-input loop).
    Copy-Item Function:PSConsoleHostReadLine Function:global:__waft_user_readline -Force
    function global:PSConsoleHostReadLine {
        try {
            $line = __waft_user_readline
        } catch {
            # Self-heal: restore the original reader so a broken wrapper can
            # never lock the shell out of input.
            Copy-Item Function:__waft_user_readline Function:global:PSConsoleHostReadLine -Force
            return ''
        }
        try {
            if ($line -is [string] -and $line.Trim().Length -gt 0) {
                $global:__waft_block_seen = $true
                $global:__waft_last_error = if ($global:Error.Count) { $global:Error[0] } else { $null }
                $esc = [char]27
                $cmd = $line -replace '[\x00-\x1F\x7F]', ' '
                if ($cmd.Length -gt 256) {
                    $cut = if ([char]::IsHighSurrogate($cmd[255])) { 255 } else { 256 }
                    $cmd = $cmd.Substring(0, $cut)
                }
                [Console]::Write("$esc]133;C;$cmd$esc\")
            }
        } catch {}
        $line
    }
}

function global:prompt {
    $promptStatus = $?
    __waft_install_readline
    $native = if (Test-Path Variable:global:LASTEXITCODE) { $global:LASTEXITCODE } else { $null }
    # LASTEXITCODE keeps the code of the last program, however many commands
    # ran since. Only $? tells how this one ended.
    $lec = if ($promptStatus) { 0 } elseif ($native) { $native } else { 1 }
    if ($global:Error.Count) {
        $last = $global:Error[0]
        if (-not [object]::ReferenceEquals($last, $global:__waft_last_error)) {
            # A line that cannot be read runs nothing, and leaves $? as it was.
            $unread = $last -is [System.Management.Automation.ParseException]
            # With $ErrorActionPreference = 'Stop' this is the exception itself.
            if ($last -is [System.Management.Automation.IContainsErrorRecord]) { $last = $last.ErrorRecord }
            if ($unread -or (-not $promptStatus -and "$last" -and
                $last -is [System.Management.Automation.ErrorRecord] -and
                $last.FullyQualifiedErrorId -notlike 'Native*')) { $lec = 1 }
        }
    }
    $esc = [char]27

    $oscD = "$esc]133;D;$lec$esc\"
    $oscA = "$esc]133;A$esc\"
    $oscB = "$esc]133;B$esc\"

    $loc = Get-Location
    $osc7 = ''
    if ($loc.Provider.Name -eq 'FileSystem') {
        $cwd = $loc.ProviderPath -replace '\\','/'
        if ($cwd -match '^[A-Za-z]:') { $cwd = "/$cwd" }
        $cwdEnc = __waft_urlencode $cwd
        $hostName = [System.Environment]::MachineName
        $osc7 = "$esc]7;file://$hostName$cwdEnc$esc\"
    }

    # Block mode: the host renders its own input bar, so suppress the shell
    # prompt (markers only) and reserve the header/gap rows in the prompt
    # itself -- same layout contract as the zsh integration.
    if ($env:WAFT_BLOCKS) {
        $gap = if ($global:__waft_block_seen) { "`n`n" } else { "`n" }
        return "$oscD$oscA$osc7$gap$oscB"
    }

    $original = if (Test-Path Function:__waft_user_prompt) {
        try {
            # A prompt that shows a failed command reads $?.
            if (-not $promptStatus) { Write-Error 'failed' -ErrorAction Ignore }
            & __waft_user_prompt
        } catch { "PS $((Get-Location).Path)> " }
    } else {
        "PS $((Get-Location).Path)> "
    }

    if ($null -ne $native) { $global:LASTEXITCODE = $native }
    "$oscD$oscA$osc7${original}${oscB}"
}
