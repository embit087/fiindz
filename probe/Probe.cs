using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Automation;

static class P {
  [DllImport("kernel32", SetLastError = true)] static extern bool AttachConsole(uint pid);
  [DllImport("kernel32", SetLastError = true)] static extern bool FreeConsole();
  [DllImport("kernel32", SetLastError = true, CharSet = CharSet.Unicode)] static extern uint GetConsoleTitleW(StringBuilder s, uint n);
  [DllImport("kernel32", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool SetConsoleTitleW(string s);
  [DllImport("kernel32", SetLastError = true)] static extern uint GetConsoleProcessList(uint[] l, uint n);
  [DllImport("kernel32")] static extern bool SetConsoleCtrlHandler(IntPtr h, bool add);
  [DllImport("user32")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32")] static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32", CharSet = CharSet.Unicode)] static extern int GetWindowTextW(IntPtr h, StringBuilder s, int n);
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32")] static extern bool EnumWindows(EnumProc p, IntPtr l);
  [DllImport("user32", CharSet = CharSet.Unicode)] static extern int GetClassNameW(IntPtr h, StringBuilder s, int n);
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct PE { public uint size, usage, pid; public IntPtr heap; public uint module, threads, ppid; public int pri; public uint flags; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string exe; }
  [DllImport("kernel32")] static extern IntPtr CreateToolhelp32Snapshot(uint f, uint p);
  [DllImport("kernel32", CharSet = CharSet.Unicode)] static extern bool Process32FirstW(IntPtr h, ref PE e);
  [DllImport("kernel32", CharSet = CharSet.Unicode)] static extern bool Process32NextW(IntPtr h, ref PE e);
  [DllImport("kernel32", SetLastError = true)] static extern IntPtr OpenProcess(uint a, bool i, uint pid);
  [DllImport("kernel32")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32")] static extern bool ReadProcessMemory(IntPtr h, IntPtr a, byte[] b, IntPtr n, out IntPtr r);
  [DllImport("ntdll")] static extern int NtQueryInformationProcess(IntPtr h, int c, IntPtr[] i, int n, out int r);
  static StreamWriter o;
  static string J(string s) {
    if (s == null) return "null";
    var b = new StringBuilder("\"");
    foreach (char c in s) { if (c == '"' || c == '\\') b.Append('\\').Append(c); else if (c < 32 || c > 126) b.AppendFormat("\\u{0:x4}", (int)c); else b.Append(c); }
    return b.Append('"').ToString();
  }
  static List<PE> Procs() {
    var l = new List<PE>(); var h = CreateToolhelp32Snapshot(2, 0); var e = new PE(); e.size = (uint)Marshal.SizeOf(typeof(PE));
    if (Process32FirstW(h, ref e)) do l.Add(e); while (Process32NextW(h, ref e));
    CloseHandle(h); return l;
  }
  static string US(IntPtr h, long a) {
    var b = new byte[16]; IntPtr n; if (!ReadProcessMemory(h, (IntPtr)a, b, (IntPtr)16, out n)) return null;
    int len = BitConverter.ToUInt16(b, 0); var t = new byte[len]; if (!ReadProcessMemory(h, (IntPtr)BitConverter.ToInt64(b, 8), t, (IntPtr)len, out n)) return null;
    return Encoding.Unicode.GetString(t);
  }
  static long Ptr(IntPtr h, long a) { var b = new byte[8]; IntPtr n; return ReadProcessMemory(h, (IntPtr)a, b, (IntPtr)8, out n) ? BitConverter.ToInt64(b, 0) : 0; }
  static string[] Peb(uint pid) { // cwd, command line, WT_SESSION
    var h = OpenProcess(0x410, false, pid); if (h == IntPtr.Zero) return new[] { "open failed " + Marshal.GetLastWin32Error(), null, null };
    try {
      var i = new IntPtr[6]; int r; if (NtQueryInformationProcess(h, 0, i, 48, out r) != 0) return new[] { "query failed", null, null };
      long pp = Ptr(h, (long)i[1] + 0x20), env = Ptr(h, pp + 0x80), size = Math.Min(Ptr(h, pp + 0x3F0), 200000);
      string wt = null; var b = new byte[size]; IntPtr n;
      if (size > 0 && ReadProcessMemory(h, (IntPtr)env, b, (IntPtr)size, out n)) wt = Encoding.Unicode.GetString(b).Split('\0').FirstOrDefault(x => x.StartsWith("WT_SESSION="));
      return new[] { US(h, pp + 0x38), US(h, pp + 0x70), wt };
    } finally { CloseHandle(h); }
  }
  static string Title() { var s = new StringBuilder(4096); GetConsoleTitleW(s, 4096); return s.ToString(); }
  static List<AutomationElement> Windows() {
    var l = new List<AutomationElement>();
    EnumWindows((h, _) => { var s = new StringBuilder(200); GetClassNameW(h, s, 200); if (s.ToString() == "CASCADIA_HOSTING_WINDOW_CLASS") l.Add(AutomationElement.FromHandle(h)); return true; }, IntPtr.Zero);
    return l;
  }
  static AutomationElementCollection Tabs(AutomationElement w) { return w.FindAll(TreeScope.Descendants, new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.TabItem)); }
  static string[] Names() { return Windows().SelectMany(w => Tabs(w).Cast<AutomationElement>().Select(t => t.Current.Name)).ToArray(); }
  static string Rid(AutomationElement e) { return string.Join(".", e.GetRuntimeId()); }

  [DllImport("kernel32", SetLastError = true, CharSet = CharSet.Unicode)] static extern IntPtr CreateFileW(string n, uint a, uint s, IntPtr sec, uint c, uint f, IntPtr t);
  [DllImport("kernel32", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool WriteConsoleW(IntPtr h, string s, uint n, out uint w, IntPtr r);
  [DllImport("kernel32")] static extern bool GetConsoleMode(IntPtr h, out uint m);
  [DllImport("kernel32")] static extern bool SetConsoleMode(IntPtr h, uint m);
  [DllImport("user32")] static extern void keybd_event(byte k, byte s, uint f, IntPtr e);
  static void Key(params byte[] ks) { foreach (var k in ks) { keybd_event(k, 0, 0, IntPtr.Zero); Thread.Sleep(15); } foreach (var k in ks.Reverse()) { keybd_event(k, 0, 2, IntPtr.Zero); Thread.Sleep(15); } }
  static bool Osc(uint pid, string t) {
    FreeConsole(); if (!AttachConsole(pid)) return false;
    var h = CreateFileW("CONOUT$", 0xC0000000, 3, IntPtr.Zero, 3, 0, IntPtr.Zero); uint m, w; GetConsoleMode(h, out m);
    if ((m & 4) == 0) SetConsoleMode(h, m | 5); var ok = WriteConsoleW(h, t, (uint)t.Length, out w, IntPtr.Zero); if ((m & 4) == 0) SetConsoleMode(h, m);
    CloseHandle(h); FreeConsole(); o.WriteLine("# osc mode={0} ok={1}", m, ok); return ok;
  }
  static void Dump(AutomationElement e, int d, int max) {
    if (d > max) return; var c = e.Current;
    o.WriteLine("{0}{1} name={2} id={3} class={4} off={5}", new string(' ', d * 2), c.ControlType.ProgrammaticName.Replace("ControlType.", ""), J(c.Name.Length > 60 ? c.Name.Substring(0, 60) : c.Name), c.AutomationId, c.ClassName, c.IsOffscreen);
    for (var k = TreeWalker.RawViewWalker.GetFirstChild(e); k != null; k = TreeWalker.RawViewWalker.GetNextSibling(k)) Dump(k, d + 1, max);
  }
  static AutomationElement Find(AutomationElement r, AutomationProperty p, object v) { return r.FindFirst(TreeScope.Descendants, new PropertyCondition(p, v)); }
  static bool Front(IntPtr h) {
    if (IsIconic(h)) ShowWindow(h, 9);
    for (int i = 0; i < 4 && GetForegroundWindow() != h; i++) { if (i > 0) Key(0x12 == 0 ? (byte)0 : (byte)0xE8); SetForegroundWindow(h); Thread.Sleep(80); }
    return GetForegroundWindow() == h;
  }

  [STAThread] static int Main(string[] a) {
    o = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)); o.AutoFlush = true;
    SetConsoleCtrlHandler(IntPtr.Zero, true);
    var sw = Stopwatch.StartNew();
    if (a[0] == "focus") {
      var name = a[1];
      foreach (var w in Windows()) foreach (AutomationElement t in Tabs(w)) if (t.Current.Name == name || Rid(t) == name) {
        ((SelectionItemPattern)t.GetCurrentPattern(SelectionItemPattern.Pattern)).Select();
        var h = (IntPtr)w.Current.NativeWindowHandle; if (IsIconic(h)) ShowWindow(h, 9);
        var ok = Front(h); Thread.Sleep(300);
        o.WriteLine("{{\"selected\":{0},\"foreground\":{1},\"set\":{2},\"windowTitle\":{3},\"ms\":{4}}}", ((SelectionItemPattern)t.GetCurrentPattern(SelectionItemPattern.Pattern)).Current.IsSelected ? "true" : "false", GetForegroundWindow() == h ? "true" : "false", ok ? "true" : "false", J(w.Current.Name), sw.ElapsedMilliseconds);
        return 0;
      }
      o.WriteLine("{\"error\":\"no such tab\"}"); return 1;
    }
    if (a[0] == "bench") {
      for (int i = 0; i < 4; i++) { sw.Restart(); var ws = Windows(); var t1 = sw.ElapsedMilliseconds; int n = 0; foreach (var w in ws) n += Tabs(w).Count; var t2 = sw.ElapsedMilliseconds; Names(); o.WriteLine("bench windows {0} ms, {1} tabs {2} ms, names {3} ms", t1, n, t2, sw.ElapsedMilliseconds); }
      foreach (var w in Windows()) { // a narrower search: the tab list first, then its children
        sw.Restart(); var tab = Find(w, AutomationElement.ControlTypeProperty, ControlType.Tab); var x = sw.ElapsedMilliseconds;
        var cr = new CacheRequest(); cr.Add(AutomationElement.NameProperty); cr.Add(AutomationElement.RuntimeIdProperty); cr.Add(SelectionItemPattern.IsSelectedProperty);
        using (cr.Activate()) { var l = tab == null ? null : tab.FindAll(TreeScope.Descendants, new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.TabItem)); o.WriteLine("narrow: list {0} ms, {1} items {2} ms", x, l == null ? -1 : l.Count, sw.ElapsedMilliseconds); }
      }
      return 0;
    }
    if (a[0] == "dump") { foreach (var w in Windows()) if (w.Current.Name.Contains(a[1])) Dump(w, 0, 14); return 0; }
    if (a[0] == "ring") {
      var pid = uint.Parse(a[1]); Osc(pid, "\x1b]9;4;3;0\x07"); Func<string> bars = () => string.Join(" | ", Windows().SelectMany(w => Tabs(w).Cast<AutomationElement>()).Select(t => t.Current.Name + "=" + string.Join(",", t.FindAll(TreeScope.Descendants, Condition.TrueCondition).Cast<AutomationElement>().Select(c => c.Current.ControlType.ProgrammaticName.Replace("ControlType.", "") + ":" + c.Current.AutomationId))).ToArray());
      Thread.Sleep(400); o.WriteLine("ring on:  " + J(bars())); Osc(pid, "\x1b]9;4;0;0\x07"); Thread.Sleep(400); o.WriteLine("ring off: " + J(bars())); return 0;
    }
    if (a[0] == "close") foreach (var w in Windows()) foreach (AutomationElement t in Tabs(w)) if (t.Current.Name == a[1]) {
      var b = Find(t, AutomationElement.ControlTypeProperty, ControlType.Button); o.WriteLine("close button: " + (b == null ? "none" : b.Current.AutomationId + " " + J(b.Current.Name)));
      if (b != null) { ((InvokePattern)b.GetCurrentPattern(InvokePattern.Pattern)).Invoke(); Thread.Sleep(1500); o.WriteLine("now: " + J(string.Join(" | ", Names()))); if (a.Length > 2) Dump(w, 0, 9); } return 0;
    }
    if (a[0] == "palette") { // tab name, text to type
      foreach (var w in Windows()) foreach (AutomationElement t in Tabs(w)) if (t.Current.Name == a[1]) {
        var h = (IntPtr)w.Current.NativeWindowHandle; ((SelectionItemPattern)t.GetCurrentPattern(SelectionItemPattern.Pattern)).Select(); o.WriteLine("front {0}", Front(h));
        Key(0x11, 0x10, 0x50); Thread.Sleep(700); var box = Find(w, AutomationElement.AutomationIdProperty, "_searchBox"); if (box == null) box = AutomationElement.FocusedElement;
        o.WriteLine("box {0} {1}", box.Current.AutomationId, J(box.Current.Name)); ((ValuePattern)box.GetCurrentPattern(ValuePattern.Pattern)).SetValue(a[2]); Thread.Sleep(700);
        var l = Find(w, AutomationElement.AutomationIdProperty, "_filteredActionsView"); o.WriteLine("list: " + (l == null ? "none" : J(string.Join(" | ", l.FindAll(TreeScope.Children, Condition.TrueCondition).Cast<AutomationElement>().Select(x => x.Current.Name)))));
        if (a.Length > 3) return 0; Key(0x0D); Thread.Sleep(2000); foreach (var v in Windows()) o.WriteLine("window {0}: {1}", J(v.Current.Name), J(string.Join(" | ", Tabs(v).Cast<AutomationElement>().Select(x => x.Current.Name)))); return 0;
      }
      o.WriteLine("no such tab"); return 1;
    }
    o.WriteLine("# windows");
    foreach (var w in Windows()) {
      uint pid; var h = (IntPtr)w.Current.NativeWindowHandle; GetWindowThreadProcessId(h, out pid);
      o.WriteLine("window hwnd={0} pid={1} title={2} front={3} rect={4}", h, pid, J(w.Current.Name), GetForegroundWindow() == h, w.Current.BoundingRectangle);
      int i = 0; foreach (AutomationElement t in Tabs(w)) o.WriteLine("  tab {0} name={1} rid={2} selected={3} autoId={4}", i++, J(t.Current.Name), Rid(t), ((SelectionItemPattern)t.GetCurrentPattern(SelectionItemPattern.Pattern)).Current.IsSelected, t.Current.AutomationId);
    }
    o.WriteLine("# took {0} ms", sw.ElapsedMilliseconds); sw.Restart();
    var all = Procs(); var exe = all.ToDictionary(p => p.pid, p => p.exe);
    var terms = new HashSet<uint>(all.Where(p => p.exe.Equals("WindowsTerminal.exe", StringComparison.OrdinalIgnoreCase)).Select(p => p.pid));
    var shells = all.Where(p => terms.Contains(p.ppid) && !new[] { "OpenConsole.exe", "conhost.exe" }.Contains(p.exe)).ToList();
    var titles = new Dictionary<uint, string>();
    foreach (var s in shells) {
      FreeConsole(); var ok = AttachConsole(s.pid); int err = Marshal.GetLastWin32Error(); var l = new uint[64]; uint n = ok ? GetConsoleProcessList(l, 64) : 0; var t = ok ? Title() : null; if (ok) titles[s.pid] = t; FreeConsole();
      var peb = Peb(s.pid);
      o.WriteLine("pane shell={0} {1} attached={2} err={3} title={4} procs={5} cwd={6} {7}", s.pid, s.exe, ok, err, J(t), string.Join(",", l.Take((int)n).Select(x => x + ":" + (exe.ContainsKey(x) ? exe[x] : "?"))), J(peb[0]), peb[2]);
    }
    o.WriteLine("# took {0} ms", sw.ElapsedMilliseconds);
    if (a[0] == "mark") foreach (var s in shells) {
      if (!titles.ContainsKey(s.pid)) continue;
      sw.Restart(); var mark = "fiindz " + s.pid; FreeConsole(); AttachConsole(s.pid); SetConsoleTitleW(mark);
      long seen = -1; while (sw.ElapsedMilliseconds < 1500) { if (Names().Contains(mark)) { seen = sw.ElapsedMilliseconds; break; } Thread.Sleep(10); }
      SetConsoleTitleW(titles[s.pid]); long back = -1; while (sw.ElapsedMilliseconds < 4000) { if (!Names().Contains(mark)) { back = sw.ElapsedMilliseconds; break; } Thread.Sleep(10); }
      FreeConsole(); o.WriteLine("mark shell={0} seen after {1} ms, gone after {2} ms", s.pid, seen, back);
    }
    return 0;
  }
}
