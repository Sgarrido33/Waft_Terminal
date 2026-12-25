// Real-window measurements for Windows: start time, key-to-screen latency and
// memory. It works from outside the program, with real key events and the
// pixels Windows shows, so any terminal can be measured the same way.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

public static class Probe
{
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
    delegate bool EnumProc(IntPtr h, IntPtr l);
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc p, IntPtr l);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool MoveWindow(IntPtr h, int x, int y, int w, int hh, bool r);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int c);
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
    [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] static extern void mouse_event(uint f, uint x, uint y, uint d, UIntPtr e);
    [DllImport("user32.dll")] static extern IntPtr GetDC(IntPtr h);
    [DllImport("user32.dll")] static extern int ReleaseDC(IntPtr h, IntPtr dc);
    [DllImport("gdi32.dll")] static extern bool BitBlt(IntPtr d, int x, int y, int w, int h, IntPtr s, int sx, int sy, uint rop);
    [DllImport("gdi32.dll")] static extern IntPtr CreateCompatibleDC(IntPtr h);
    [DllImport("gdi32.dll")] static extern IntPtr SelectObject(IntPtr dc, IntPtr o);
    [DllImport("gdi32.dll")] static extern bool DeleteDC(IntPtr dc);
    [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr o);
    [DllImport("gdi32.dll")] static extern IntPtr CreateDIBSection(IntPtr dc, ref BMI i, uint u, out IntPtr bits, IntPtr s, uint o);
    [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(POINT p);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint f);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string type, string title);
    [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(uint thread, ref GUI info);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, System.Text.StringBuilder name, int size);
    [DllImport("shell32.dll")] static extern int Shell_NotifyIconGetRect(ref ICON icon, out RECT r);
    [StructLayout(LayoutKind.Sequential)] struct GUI { public int Size, Flags; public IntPtr Active, Focus, Capture, Menu, Move, Caret; public RECT R; }
    [StructLayout(LayoutKind.Sequential)] struct ICON { public int Size; public IntPtr H; public uint Id; public Guid Item; }
    [DllImport("winmm.dll")] static extern uint timeBeginPeriod(uint ms);
    [StructLayout(LayoutKind.Sequential)]
    struct BMI { public int Size, W, H; public short Planes, Bits; public int Comp, Img, X, Y, Used, Imp, Pal; }

    // One screen rectangle that can be read again and again without allocating.
    public sealed class Area : IDisposable
    {
        public readonly int X, Y, W, H; readonly IntPtr screen, mem, bmp, old, bits; public readonly int[] Px;
        public Area(int x, int y, int w, int h)
        {
            X = x; Y = y; W = w; H = h; screen = GetDC(IntPtr.Zero); mem = CreateCompatibleDC(screen);
            var i = new BMI { Size = 40, W = w, H = -h, Planes = 1, Bits = 32 };
            bmp = CreateDIBSection(mem, ref i, 0, out bits, IntPtr.Zero, 0); old = SelectObject(mem, bmp); Px = new int[w * h];
        }
        public int[] Read() { BitBlt(mem, 0, 0, W, H, screen, X, Y, 0x00CC0020); Marshal.Copy(bits, Px, 0, Px.Length); return Px; }
        public void Dispose() { SelectObject(mem, old); DeleteObject(bmp); DeleteDC(mem); ReleaseDC(IntPtr.Zero, screen); }
    }

    public static void Init() { SetProcessDPIAware(); timeBeginPeriod(1); }

    public static IntPtr FindWindow(HashSet<uint> pids)
    {
        IntPtr best = IntPtr.Zero; int size = 0;
        EnumWindows((h, l) =>
        {
            uint pid; GetWindowThreadProcessId(h, out pid); RECT r;
            if (pids.Contains(pid) && IsWindowVisible(h) && GetWindowRect(h, out r))
            { int a = (r.R - r.L) * (r.B - r.T); if (a > size && a > 60000) { size = a; best = h; } }
            return true;
        }, IntPtr.Zero);
        return best;
    }

    public static void Place(IntPtr h, int w, int hh) { ShowWindow(h, 9); MoveWindow(h, 10, 10, w, hh, true); Front(h); }
    public static bool Front(IntPtr h)
    {
        for (int i = 0; i < 20 && GetForegroundWindow() != h; i++)
        { Press(0x12, false); SetForegroundWindow(h); Press(0x12, true); Thread.Sleep(50); }
        return GetForegroundWindow() == h;
    }
    // Fails when another window has the keyboard or covers this one, so that a
    // measurement never belongs to some other window.
    public static void Check(IntPtr h)
    {
        RECT r; GetWindowRect(h, out r);
        if (GetForegroundWindow() != h) throw new InvalidOperationException("another window has the keyboard");
        foreach (double fx in new[] { 0.1, 0.5, 0.9 }) foreach (double fy in new[] { 0.15, 0.5, 0.85 })
        {
            var p = new POINT { X = r.L + (int)((r.R - r.L) * fx), Y = r.T + (int)((r.B - r.T) * fy) };
            if (GetAncestor(WindowFromPoint(p), 2) != h) throw new InvalidOperationException("another window covers this one at " + p.X + "," + p.Y);
        }
    }
    // What has the keyboard: the kind of its window, and whether a menu took it.
    public static string Keyboard()
    {
        uint pid; IntPtr front = GetForegroundWindow(); var info = new GUI { Size = Marshal.SizeOf(typeof(GUI)) };
        if (!GetGUIThreadInfo(GetWindowThreadProcessId(front, out pid), ref info)) return "unknown";
        var name = new System.Text.StringBuilder(200); GetClassName(info.Focus, name, 200);
        return "process " + pid + ", " + (info.Focus == IntPtr.Zero ? "nothing" : name.ToString()) + ((info.Flags & 4) != 0 ? ", in a menu" : "");
    }
    [DllImport("ntdll.dll")] static extern int NtQueryInformationProcess(IntPtr p, int kind, IntPtr[] info, int size, IntPtr read);
    // Whether this program, and so what it starts, was told to ignore Ctrl+C.
    public static bool IgnoresCtrlC()
    {
        var info = new IntPtr[6]; // The second is the PEB, which leads to the start parameters.
        if (NtQueryInformationProcess(Process.GetCurrentProcess().Handle, 0, info, 6 * IntPtr.Size, IntPtr.Zero) != 0) return false;
        return (Marshal.ReadInt32(Marshal.ReadIntPtr(info[1], 0x20), 0x18) & 1) != 0;
    }
    // The icon by the clock, which may be folded away, and a click on it.
    static IntPtr TrayWindow(uint pid)
    {
        IntPtr h = IntPtr.Zero; uint owner;
        while ((h = FindWindowEx(IntPtr.Zero, h, "tray_icon_app", null)) != IntPtr.Zero)
            if (GetWindowThreadProcessId(h, out owner) != 0 && owner == pid) return h;
        return IntPtr.Zero;
    }
    public static bool HasIcon(uint pid)
    {
        IntPtr h = TrayWindow(pid); RECT r; if (h == IntPtr.Zero) return false;
        for (uint id = 0; id < 50; id++)
        { var icon = new ICON { Size = Marshal.SizeOf(typeof(ICON)), H = h, Id = id }; if (Shell_NotifyIconGetRect(ref icon, out r) == 0) return true; }
        return false;
    }
    public static void ClickIcon(uint pid) { PostMessage(TrayWindow(pid), 6002, IntPtr.Zero, (IntPtr)0x0202); }
    public static void Close(IntPtr h) { PostMessage(h, 0x10, IntPtr.Zero, IntPtr.Zero); Thread.Sleep(500); }
    public static void Chord(byte vk)
    {
        Press(0x11, false); Press(0x10, false); Key(vk);
        Press(0x10, true); Press(0x11, true);
    }
    public static void Click(IntPtr h, double fx, double fy)
    {
        RECT r; GetWindowRect(h, out r); SetCursorPos(r.L + (int)((r.R - r.L) * fx), r.T + (int)((r.B - r.T) * fy));
        mouse_event(2, 0, 0, 0, UIntPtr.Zero); mouse_event(4, 0, 0, 0, UIntPtr.Zero); Thread.Sleep(80);
        SetCursorPos(2, 2);
    }
    public static void Send(string keys) { SendKeys.SendWait(keys); }
    // On the clock of the whole system, to compare with what the program notes.
    public static readonly List<long> Pressed = new List<long>(), Seen = new List<long>(), Letter = new List<long>();
    static long Us() { return (long)(Stopwatch.GetTimestamp() * 1e6 / Stopwatch.Frequency); }
    [DllImport("user32.dll")] static extern uint MapVirtualKey(uint code, uint type);
    // With its place on the keyboard, as a real key. A page gets no `code`
    // without it, and the terminal then takes the letter as loose text.
    static void Press(byte vk, bool up)
    {
        bool extended = vk >= 0x21 && vk <= 0x2E;
        keybd_event(vk, (byte)MapVirtualKey(vk, 0), (up ? 2u : 0u) | (extended ? 1u : 0u), UIntPtr.Zero);
    }
    public static void Key(byte vk) { Press(vk, false); Press(vk, true); }
    public static void Type(string s) { foreach (char c in s) { SendKeys.SendWait(c == ' ' ? " " : "{" + c + "}"); Thread.Sleep(15); } }

    public static void Shot(IntPtr h, string file)
    {
        RECT r; GetWindowRect(h, out r); int w = r.R - r.L, hh = r.B - r.T;
        using (var b = new Bitmap(w, hh)) { using (var g = Graphics.FromImage(b)) g.CopyFromScreen(r.L, r.T, 0, 0, new Size(w, hh)); b.Save(file, ImageFormat.Png); }
    }

    // Time from `since` until the window has shown something and then nothing
    // more changed for `quiet` ms. Returns { window, the first content, last change }.
    public static double[] Settled(IntPtr h, Stopwatch since, int quiet, int limit)
    {
        RECT r; GetWindowRect(h, out r);
        using (var a = new Area(r.L, r.T, r.R - r.L, r.B - r.T))
        {
            int[] prev = (int[])a.Read().Clone(); double first = since.Elapsed.TotalMilliseconds, last = first, painted = -1;
            while (since.ElapsedMilliseconds < limit)
            {
                Thread.Sleep(15); var now = a.Read(); int changed = 0;
                for (int i = 0; i < now.Length; i += 3) if (now[i] != prev[i]) changed++;
                double t = since.Elapsed.TotalMilliseconds;
                if (painted < 0 && changed > now.Length / 600) painted = t;
                if (changed > 20) { last = t; Array.Copy(now, prev, now.Length); }
                else if (t - last > quiet) break;
            }
            return new[] { first, painted, last };
        }
    }

    // PowerShell hides the cursor before it writes the letter, so the first change
    // need not be the letter. Follows the row until it rests, and tells when the
    // cell of the letter first looked as it does at the end.
    static double LetterAt(Area a, int[] was, Stopwatch clock, double first)
    {
        var at = new List<double> { first }; var looks = new List<int[]> { (int[])a.Px.Clone() };
        while (clock.Elapsed.TotalMilliseconds < at[at.Count - 1] + 80 && looks.Count < 40)
        {
            var now = a.Read(); var last = looks[looks.Count - 1]; bool same = true;
            for (int i = 0; i < now.Length; i++) if (now[i] != last[i]) { same = false; break; }
            if (!same) { at.Add(clock.Elapsed.TotalMilliseconds); looks.Add((int[])now.Clone()); }
        }
        var end = looks[looks.Count - 1]; int left = a.W, right = -1;
        for (int i = 0; i < end.Length; i++) if (end[i] != was[i]) { left = Math.Min(left, i % a.W); right = Math.Max(right, i % a.W); }
        if (right < 0) return first;
        // The change covers the letter and the cursor in the next cell.
        int edge = left + Math.Max(1, (right - left + 1) * 4 / 10);
        for (int k = 0; k < looks.Count; k++)
        {
            bool done = true;
            for (int i = 0; i < end.Length && done; i++) { int x = i % a.W; if (x >= left && x < edge && looks[k][i] != end[i]) done = false; }
            if (done) return at[k];
        }
        return at[at.Count - 1];
    }

    // Presses a letter and waits for the pixels where the text appears.
    // Every sample is one real key; the first ones only find the place.
    public static double[] Latency(IntPtr h, int count, int gap, out string note)
    {
        Check(h);
        RECT r; GetWindowRect(h, out r); int w = r.R - r.L, hh = r.B - r.T; note = "";
        int top = -1, bottom = -1, left = 0;
        using (var a = new Area(r.L, r.T, w, hh))
        {
            int[] before = (int[])a.Read().Clone(); Key(0x58); Thread.Sleep(600); int[] after = a.Read();
            // The echo is the row with the most changed pixels. Something else, such
            // as a counter in a side panel, may change in the same moment.
            var rows = new int[hh]; int best = 0;
            for (int y = 0; y < hh; y++) for (int x = 0; x < w; x++) if (before[y * w + x] != after[y * w + x]) rows[y]++;
            for (int y = 1; y < hh; y++) if (rows[y] > rows[best]) best = y;
            if (rows[best] > 0)
            {
                top = bottom = best;
                while (top > 0 && best - top < 20 && rows[top - 1] > 0) top--;
                while (bottom < hh - 1 && bottom - best < 20 && rows[bottom + 1] > 0) bottom++;
                left = w; for (int y = top; y <= bottom; y++) for (int x = 0; x < w; x++) if (before[y * w + x] != after[y * w + x]) left = Math.Min(left, x);
            }
        }
        if (top < 0) { note = "no echo"; return new double[0]; }
        note = "row " + top + "-" + bottom + ", x " + left;
        var result = new List<double>(); var rnd = new Random(7); var clock = new Stopwatch();
        // Few enough letters to stay on one row of a 960 wide window.
        int perLine = 30, typed = 1; Pressed.Clear(); Seen.Clear(); Letter.Clear();
        using (var a = new Area(r.L + left, r.T + top, w - left - 12, Math.Max(4, Math.Min(bottom - top + 1, 40))))
            while (result.Count < count)
            {
                Thread.Sleep(gap + rnd.Next(0, 17)); int[] was = (int[])a.Read().Clone();
                // A screen read ends with a display frame. Without this wait every
                // key would come at the same point of the frame and hide small gains.
                double phase = rnd.NextDouble() * 1000 / 60; clock.Restart();
                while (clock.Elapsed.TotalMilliseconds < phase) Thread.SpinWait(50);
                Pressed.Add(Us()); clock.Restart(); Key((byte)(0x41 + rnd.Next(0, 26))); typed++;
                double seen = -1;
                while (clock.ElapsedMilliseconds < 1000)
                {
                    var now = a.Read(); bool diff = false;
                    for (int i = 0; i < now.Length; i++) if (now[i] != was[i]) { diff = true; break; }
                    if (diff) { seen = clock.Elapsed.TotalMilliseconds; break; }
                }
                result.Add(seen); Seen.Add(Us()); Letter.Add(seen < 0 ? -1 : Pressed[Pressed.Count - 1] + (long)(LetterAt(a, was, clock, seen) * 1000));
                if (typed >= perLine) { for (int i = 0; i < typed + 2; i++) { Key(0x08); Thread.Sleep(12); } Thread.Sleep(400); typed = 0; Check(h); }
            }
        for (int i = 0; i < typed + 2; i++) { Key(0x08); Thread.Sleep(12); }
        return result.ToArray();
    }

    // How long one screen read takes, and the least a plain window needs from
    // the key to the pixels. No terminal can measure below this floor here.
    public static IntPtr Floor()
    {
        IntPtr handle = IntPtr.Zero; var ready = new ManualResetEvent(false);
        var t = new Thread(() =>
        {
            var f = new Form { Text = "floor", StartPosition = FormStartPosition.Manual, Left = 10, Top = 10, Width = 900, Height = 600, BackColor = Color.Black };
            int x = 10; var font = new Font("Consolas", 12);
            f.KeyPreview = true;
            f.KeyDown += (s, e) =>
            {
                using (var g = f.CreateGraphics())
                    if (e.KeyCode == Keys.Back) { x = Math.Max(10, x - 11); g.FillRectangle(Brushes.Black, x, 40, 14, 22); }
                    else if (e.KeyCode >= Keys.A && e.KeyCode <= Keys.Z) { g.DrawString(e.KeyCode.ToString(), font, Brushes.White, x, 40); x += 11; }
            };
            f.Shown += (s, e) => { handle = f.Handle; ready.Set(); }; Application.Run(f);
        });
        t.SetApartmentState(ApartmentState.STA); t.IsBackground = true; t.Start(); ready.WaitOne(8000); return handle;
    }
}
