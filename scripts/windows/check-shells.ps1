# Checks on real Windows, with real keys, what depends on each shell: changing
# folder without typing cd, keys that WebView2 would take for itself, and
# dialogs. For the build machine: it starts the app with a clean profile.
param([Parameter(Mandatory)] [string]$Exe, [Parameter(Mandatory)] [string]$Identifier, [string]$Out = 'shells')
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force $Out | Out-Null
$Out = (Resolve-Path $Out).Path
. "$PSScriptRoot/common.ps1"
$work = Join-Path $env:TEMP 'check-shells'
Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory "$work/start", "$work/out" | Out-Null
[void][IO.Directory]::CreateDirectory("$work/start/app [id]")
$env:CHECK = "$work/out" -replace '\\', '/'
$result = [ordered]@{}; $failed = @()
function Expect([string]$what, [bool]$ok) { $result[$what] = $ok; if (!$ok) { $script:failed += $what }; "$(if ($ok) { 'ok    ' } else { 'FAILED' }) $what" | Write-Host }
function Until([int]$seconds, [scriptblock]$test) {
  $clock = [Diagnostics.Stopwatch]::StartNew()
  while ($clock.Elapsed.TotalSeconds -lt $seconds) { if (& $test) { return $true }; Start-Sleep -Milliseconds 100 }
  $false
}
function Window { $ids = [System.Collections.Generic.HashSet[uint32]]::new(); [void]$ids.Add($app.Id); [Probe]::FindWindow($ids) }
function Run([string]$line) { [Probe]::Type($line); Start-Sleep -Milliseconds 300; [Probe]::Key(0x0D) }
function Said([string]$name) { "$(Get-Content -LiteralPath "$work/out/$name" -ErrorAction SilentlyContinue)".Trim() }

$bash = "$env:ProgramFiles\Git\bin\bash.exe"
$shells = @(
  @{ Name = 'pwsh'; Path = (Get-Command pwsh.exe).Source; Pid = '$PID'; Folder = '(pwd).Path'; Half = 'ni $env:CHECK/half-pwsh ' }
  @{ Name = 'powershell'; Path = "$env:WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe"; Pid = '$PID'; Folder = '(pwd).Path'; Half = 'ni $env:CHECK/half-powershell ' }
  @{ Name = 'bash'; Path = $bash; Pid = 'echo $$'; Folder = 'pwd'; Half = 'touch $CHECK/half-bash ' }
) | Where-Object { Test-Path $_.Path }
Expect 'the three shells are here' ($shells.Count -eq 3)

$dir = Join-Path $env:APPDATA $Identifier
foreach ($shell in $shells) {
  $name = $shell.Name; $to = if ($name -eq 'bash') { '>$CHECK' } else { '>$env:CHECK' }
  Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue; New-Item -ItemType Directory -Force $dir | Out-Null
  @{ welcome = 'seen'; terminalShell = $shell.Path } | ConvertTo-Json | Set-Content -Encoding utf8NoBOM (Join-Path $dir 'terax-settings.json')
  $app = Start-Process $Exe -PassThru -WorkingDirectory "$work/start"
  try {
    if (!(Until 40 { (Window) -ne [IntPtr]::Zero })) { throw 'no window' }
    Start-Sleep 9; $h = Window; [Probe]::Place($h, 1000, 680); Start-Sleep 1; [void][Probe]::Front($h); [Probe]::Click($h, 0.7, 0.5); Start-Sleep 1
    # Tells a letter lost while the shell was still starting from one lost later.
    [Probe]::Shot($h, "$Out/$name-0-before.png")
    Run "$($shell.Pid)$to/first-$name"
    Expect "$name`: the shell answers" (Until 15 { Said "first-$name" })
    [Probe]::Shot($h, "$Out/$name-1-first.png")

    if ($name -eq 'bash') {
      foreach ($n in 1..10) { Run "echo x$n$to/letter-$n"; Start-Sleep -Milliseconds 500 }
      Expect 'bash: no first letter is lost at a prompt' (@(1..10 | Where-Object { (Said "letter-$_") -eq "x$_" }).Count -eq 10)
    }

    # The half-typed command would leave a file if it ran.
    [Probe]::Type($shell.Half); Start-Sleep -Milliseconds 500
    [Probe]::Chord(0x4A); Start-Sleep 2; [Probe]::Type('[id'); Start-Sleep 1
    [Probe]::Shot($h, "$Out/$name-2-folders.png")
    [Probe]::Key(0x0D); Start-Sleep 2
    Run "$($shell.Folder)$to/folder-$name"
    Expect "$name`: enters a folder with brackets in its name" ((Until 10 { Said "folder-$name" }) -and (Said "folder-$name") -like '*app `[id`]')
    Expect "$name`: what was typed before does not run" (!(Test-Path "$work/out/half-$name"))
    [Probe]::Shot($h, "$Out/$name-3-inside.png")

    if ($name -eq 'pwsh') {
      # With the keyboard outside the terminal, where WebView2 would reload.
      [Probe]::Click($h, 0.12, 0.6); Start-Sleep 1
      [Probe]::Key(0x74); Start-Sleep 3; [Windows.Forms.SendKeys]::SendWait('^r'); Start-Sleep 4
      [Probe]::Shot($h, "$Out/$name-4-after-f5.png")
      [Probe]::Click($h, 0.7, 0.5); Start-Sleep 1; [Windows.Forms.SendKeys]::SendWait('{ESC}'); Start-Sleep 1
      Run "$($shell.Pid)$to/later-$name"
      Expect 'F5 and Ctrl+R do not end the terminals' ((Until 10 { Said "later-$name" }) -and (Said "later-$name") -eq (Said "first-$name"))

      # A capital letter, which needs Shift, and then Escape.
      [Probe]::Chord(0x50); Start-Sleep 1; [Probe]::Type('Saved commands'); Start-Sleep 1; [Probe]::Key(0x0D); Start-Sleep 1
      [Probe]::Key(0x0D); Start-Sleep 1; [Probe]::Type('Hola'); Start-Sleep 1; [Probe]::Shot($h, "$Out/$name-5-dialog.png")
      # The first Escape leaves the form and keeps the draft, the second closes.
      [Probe]::Key(0x1B); Start-Sleep 1; [Probe]::Key(0x1B); Start-Sleep 1; [Probe]::Shot($h, "$Out/$name-6-closed.png")
      Run "$($shell.Pid)$to/dialog-$name"
      Expect 'Escape closes a dialog after a capital letter' (Until 8 { Said "dialog-$name" })
    }

    # In a block tab, one command that fails and one that works after it.
    [Probe]::Chord(0x51); Start-Sleep 6
    Run "$($shell.Folder)$to/block-$name"
    Expect "$name`: a new tab opens in the same folder" ((Until 10 { Said "block-$name" }) -and (Said "block-$name") -like '*app `[id`]')
    Run 'ls /not-here'; Start-Sleep 2; Run 'echo fine'; Start-Sleep 2
    [Probe]::Shot($h, "$Out/$name-7-blocks.png")
    [Windows.Forms.SendKeys]::SendWait('^r'); Start-Sleep 1; [Probe]::Shot($h, "$Out/$name-8-history.png")
  }
  catch { $failed += "$name`: $_"; $_ | Out-String | Write-Host }
  finally { if (!$app.HasExited) { $app.Kill($true); [void]$app.WaitForExit(5000) } }
}

# The part of the shells that needs no window, in both versions of PowerShell.
foreach ($program in 'pwsh.exe', 'powershell.exe') {
  & $program -NoProfile -ExecutionPolicy Bypass -File "$PSScriptRoot/../../src-tauri/src/modules/pty/scripts/profile.test.ps1" *> "$Out/profile-$program.txt"
  Expect "$program`: the profile reports each command" ($LASTEXITCODE -eq 0)
}
$result.failed = $failed
$result | ConvertTo-Json -Depth 5 | Tee-Object "$Out/shells.json"
if ($failed.Count) { throw "$($failed.Count) checks failed" }
