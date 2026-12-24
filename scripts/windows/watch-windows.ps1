# Lists every window that appears or closes, and every process that starts,
# while a program runs. Shows who opens a console that flashes on the screen.
param([int]$Seconds = 40, [string]$Exe = '', [string]$Out = 'windows.txt')
Add-Type -ReferencedAssemblies System.Windows.Forms @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
public static class Watch {
  delegate void Hook(IntPtr k, uint e, IntPtr h, int obj, int child, uint thread, uint time);
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct PE {
    public uint Size, Usage, Pid; public IntPtr Heap; public uint Module, Threads, Parent; public int Pri; public uint Flags;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string Exe; }
  [DllImport("user32.dll")] static extern IntPtr SetWinEventHook(uint a, uint b, IntPtr m, Hook p, uint pid, uint tid, uint f);
  [DllImport("user32.dll")] static extern bool UnhookWinEvent(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint f);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("kernel32.dll")] static extern IntPtr CreateToolhelp32Snapshot(uint f, uint p);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool Process32FirstW(IntPtr s, ref PE e);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool Process32NextW(IntPtr s, ref PE e);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  static readonly List<string> lines = new List<string>();
  static readonly Dictionary<uint, string[]> procs = new Dictionary<uint, string[]>();
  static readonly HashSet<IntPtr> shown = new HashSet<IntPtr>();
  static readonly Stopwatch clock = new Stopwatch(); static volatile bool stop;
  static void Log(string s) { lock (lines) lines.Add(clock.ElapsedMilliseconds.ToString().PadLeft(6) + " " + s); }
  static string Name(uint pid) {
    var chain = new List<string>();
    lock (procs) for (int i = 0; i < 6; i++) { string[] p; if (!procs.TryGetValue(pid, out p)) { if (i == 0) chain.Add("?:" + pid); break; } chain.Add(p[0] + ":" + pid); pid = uint.Parse(p[1]); }
    return string.Join(" < ", chain.ToArray());
  }
  static void Scan(bool first) {
    IntPtr s = CreateToolhelp32Snapshot(2, 0); var e = new PE(); e.Size = (uint)Marshal.SizeOf(typeof(PE)); var now = new HashSet<uint>(); var fresh = new List<uint>();
    if (Process32FirstW(s, ref e)) do { now.Add(e.Pid); lock (procs) { string[] old; if (!procs.TryGetValue(e.Pid, out old) || old[0] != e.Exe) { procs[e.Pid] = new[] { e.Exe, e.Parent.ToString() }; fresh.Add(e.Pid); } } } while (Process32NextW(s, ref e));
    CloseHandle(s);
    if (!first) foreach (uint p in fresh) Log("PROCESS " + Name(p));
  }
  static void On(IntPtr k, uint ev, IntPtr h, int obj, int child, uint t, uint time) {
    if (obj != 0 || child != 0 || h == IntPtr.Zero) return;
    if (ev == 0x8002) {
      if (GetAncestor(h, 2) != h || !IsWindowVisible(h)) return;
      RECT r; GetWindowRect(h, out r); uint pid; GetWindowThreadProcessId(h, out pid); Scan(false);
      var c = new StringBuilder(128); GetClassName(h, c, 128); var n = new StringBuilder(128); GetWindowText(h, n, 128);
      shown.Add(h); Log("SHOW " + h + " " + (r.R - r.L) + "x" + (r.B - r.T) + " class=" + c + " title=[" + n + "] " + Name(pid));
    }
    else if (shown.Remove(h)) Log((ev == 0x8001 ? "DESTROY " : "HIDE ") + h);
  }
  public static string[] Run(int seconds, string exe) {
    Hook cb = On; Scan(true); clock.Start();
    IntPtr hook = SetWinEventHook(0x8001, 0x8003, IntPtr.Zero, cb, 0, 0, 0);
    var scan = new Thread(delegate() { while (!stop) { Scan(false); Thread.Sleep(5); } }); scan.IsBackground = true; scan.Start();
    if (exe != "") { Process.Start(new ProcessStartInfo(exe) { UseShellExecute = true }); Log("STARTED " + exe); }
    while (clock.Elapsed.TotalSeconds < seconds) { System.Windows.Forms.Application.DoEvents(); Thread.Sleep(5); }
    stop = true; UnhookWinEvent(hook); GC.KeepAlive(cb); return lines.ToArray();
  }
}
'@
[Watch]::Run($Seconds, $Exe) | Set-Content -Encoding utf8 $Out
"$((Get-Content $Out | Where-Object { $_ -match ' SHOW ' }).Count) windows, see $Out"
