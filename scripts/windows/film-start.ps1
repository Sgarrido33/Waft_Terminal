# Saves the screen each time it changes, so the first moments of an app can be
# looked at afterwards. The name of a picture is its time in milliseconds.
param([Parameter(Mandatory)] [string]$Out, [int]$Seconds = 20, [int]$Most = 40)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing, System.Windows.Forms
$screen = [Windows.Forms.Screen]::PrimaryScreen.Bounds
$full = New-Object Drawing.Bitmap $screen.Width, $screen.Height
$small = New-Object Drawing.Bitmap 640, ([int](640 * $screen.Height / $screen.Width))
$from = [Drawing.Graphics]::FromImage($full); $to = [Drawing.Graphics]::FromImage($small)
Add-Type 'using System; using System.Runtime.InteropServices; public static class Frame { [StructLayout(LayoutKind.Sequential)] public struct R { public int L, T, W, H; } [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out R r); [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h); }'
New-Item -ItemType Directory -Force $Out | Out-Null
$frames = New-Object Collections.Generic.List[string]; $lastFrame = ''
$clock = [Diagnostics.Stopwatch]::StartNew(); $before = ''; $saved = 0; $looks = 0
while ($clock.Elapsed.TotalSeconds -lt $Seconds -and $saved -lt $Most) {
  $at = $clock.ElapsedMilliseconds
  # The size Windows gives the window, apart from how it animates it on screen.
  $app = Get-Process warp_alt, terax -ErrorAction SilentlyContinue | Where-Object MainWindowHandle -ne 0 | Select-Object -First 1
  if ($app) {
    $r = New-Object Frame+R; [void][Frame]::GetWindowRect($app.MainWindowHandle, [ref]$r)
    $frame = "$($app.ProcessName) visible=$([Frame]::IsWindowVisible($app.MainWindowHandle)) at $($r.L),$($r.T) to $($r.W),$($r.H)"
    if ($frame -ne $lastFrame) { $frames.Add("$at ms $frame"); $lastFrame = $frame }
  }
  $from.CopyFromScreen($screen.Location, [Drawing.Point]::Empty, $screen.Size)
  $to.DrawImage($full, 0, 0, $small.Width, $small.Height)
  $memory = New-Object IO.MemoryStream
  $small.Save($memory, [Drawing.Imaging.ImageFormat]::Jpeg)
  $now = [Convert]::ToBase64String($memory.ToArray()); $looks++
  if ($now -ne $before) { [IO.File]::WriteAllBytes((Join-Path $Out ('{0:d6}.jpg' -f $at)), $memory.ToArray()); $saved++; $before = $now }
  Start-Sleep -Milliseconds 10
}
$frames | Set-Content (Join-Path $Out 'window.txt')
"$looks looks in $($clock.ElapsedMilliseconds) ms, $saved pictures" | Set-Content (Join-Path $Out 'film.txt')
