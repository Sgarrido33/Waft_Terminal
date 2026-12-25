# Compares ways to show a key, in turns on the same machine, and then what the
# best of them cost in memory, CPU and long output.
param([string]$Out = 'results', [int]$Rounds = 2)
function Measure-App { param([hashtable]$with)
  try { ./scripts/windows/measure.ps1 @with -Out $Out } catch { "$($with.Name): $_`n$($_.ScriptStackTrace)" | Tee-Object -Append "$Out/measure-errors.txt" } }
# Starts from nothing, without the welcome page, which asks for an agent.
function Reset-T3 {
  Get-Process -Name 't3*' -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 1
  Remove-Item "$HOME/.t3", "$env:APPDATA/t3code" -Recurse -Force -ErrorAction SilentlyContinue
  mkdir -Force "$HOME/.t3/userdata", "$env:TEMP/one" | Out-Null
  '{"onboardingCompletedAt":"2026-12-24T00:00:00.000Z"}' | Set-Content -Encoding utf8NoBOM "$HOME/.t3/userdata/client-settings.json"
  npx -y "t3@$env:T3_VERSION" project add "$env:TEMP/one" *>> "$Out/t3-setup.log"
}
$console = (Resolve-Path setup/console).Path
$warp = @{ Exe = $env:WARP; Identifier = 'io.github.sgarrido33.warpalt' }
$variants = [ordered]@{
  before  = @{ Flags = '' }
  console = @{ Flags = ''; Console = $console }
  direct  = @{ Flags = 'direct,echo,stream' }
  both    = @{ Flags = 'direct,echo,stream'; Console = $console }
  input   = @{ Flags = 'direct,echo,stream,keys' }
  eager   = @{ Flags = 'direct,echo,stream,eager' }
  all     = @{ Flags = 'direct,echo,stream,keys,eager'; Console = $console }
}
function Variant([string]$name, [string]$label, [hashtable]$more, [string]$trace = 'trace') {
  $v = $variants[$name]; $with = $warp + $more
  $with.Name = $label; $with.Environment = @{ TERAX_LAT = "$trace,$($v.Flags)" }
  if ($v.Console) { $with.Console = $v.Console }
  Measure-App $with
}
$quick = @{ OnlyLatency = $true; Starts = 1 }
Measure-App @{ Name = 'floor' }
$page = ([uri](Resolve-Path scripts/windows/web-floor.html).Path).AbsoluteUri
foreach ($round in 1..$Rounds) {
  foreach ($name in $variants.Keys) { Variant $name "$name-r$round" $quick }
  # As tall as the terminal of T3 Code, which has 15 rows in this window.
  foreach ($name in 'before', 'all') { Variant $name "$name-small-r$round" ($quick + @{ Height = 360 }) }
  Measure-App ($quick + @{ Name = "web-floor-r$round"; Exe = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"; Arguments = "--app=$page --no-first-run --user-data-dir=$env:TEMP\web-floor" })
  Reset-T3
  Measure-App ($quick + @{ Name = "t3code-r$round"; Exe = $env:T3; Folder = (Split-Path $env:T3)
      Open = { [Probe]::Send('^%n'); Start-Sleep 5; [Probe]::Send('^j'); Start-Sleep 8 } })
  Get-Process -Name 't3*' -ErrorAction SilentlyContinue | Stop-Process -Force
}
# The whole measurement, without noting each step.
foreach ($name in 'before', 'direct', 'both') { Variant $name "$name-full" @{ Starts = 2 } 'quiet' }
Get-ChildItem "$env:LOCALAPPDATA/io.github.sgarrido33.warpalt/logs/*.log" -ErrorAction SilentlyContinue | Get-Content -Tail 200 | Set-Content "$Out/app.log"
