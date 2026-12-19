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

  [STAThread] static int Main(string[] a) {
    o = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)); o.AutoFlush = true;
    SetConsoleCtrlHandler(IntPtr.Zero, true);
    var sw = Stopwatch.StartNew();
    if (a[0] == "focus") {
      var name = a[1];
      foreach (var w in Windows()) foreach (AutomationElement t in Tabs(w)) if (t.Current.Name == name || Rid(t) == name) {
        ((SelectionItemPattern)t.GetCurrentPattern(SelectionItemPattern.Pattern)).Select();
        var h = (IntPtr)w.Current.NativeWindowHandle; if (IsIconic(h)) ShowWindow(h, 9);
        var ok = SetForegroundWindow(h); Thread.Sleep(300);
        o.WriteLine("{{\"selected\":{0},\"foreground\":{1},\"set\":{2},\"windowTitle\":{3},\"ms\":{4}}}", ((SelectionItemPattern)t.GetCurrentPattern(SelectionItemPattern.Pattern)).Current.IsSelected ? "true" : "false", GetForegroundWindow() == h ? "true" : "false", ok ? "true" : "false", J(w.Current.Name), sw.ElapsedMilliseconds);
        return 0;
      }
      o.WriteLine("{\"error\":\"no such tab\"}"); return 1;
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
