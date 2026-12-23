// What lsof, ps, osascript and Terminal's menus are to fiindz on a Mac, as one small program for Windows.
// lib/win.mjs compiles it with the C# compiler that is part of Windows (so C# 5, and nothing to download) the first time it
// is needed. Every command prints one JSON value. It has no window and no console of its own.
//
//   ports [port]            who listens on which TCP port, and what those processes are
//   ps [pid,pid…]           processes; with their working folders when pids are given
//   panes                   Windows Terminal: what runs in each pane
//   tabs <pid>              the same, with the tab and window each one is in. pid: whose own pane is marked "self"
//   focus <pane>            selects the tab of that pane and brings its window to the front
//   close <pane>…           closes those tabs
//   move <pane>…            moves those tabs into one window of their own
//   only <window> <w>…      shows the first window and minimizes the others
//   environment             the variables a program gets that this person starts now, as { name: value }
//   trash                   moves the files named on stdin (one per line) to the Recycle Bin
//   open [browser]          opens the addresses on stdin
//   encode <pid>            the lines on stdin in the letters that the console of that process expects
//   languages               the languages of this person, most used first
//   linuxes                 the Linux systems installed in WSL
//   panel <node> <fiindz.mjs> <key>      the panel (Panel.cs), until it is stopped
//   panel-on <node> <fiindz.mjs> <key>   starts it, now and at every sign-in
//   panel-off               ends it, and removes what fiindz added to Windows and Windows Terminal
//   panel-renew <script>    after an update of fiindz: the panel it has started goes on with this program
//   panel-state             whether it runs, its key, and what is wrong with that
//   panel-key <key>         the name of a key, if it is free for the panel
//
// A pane is known by the process id of its console host (OpenConsole.exe): one per pane, for as long as the pane lives.
//
// Which tab a pane is in: Windows Terminal tells accessibility tools the names of its tabs, but not what runs in them, and a
// console knows its title, but not its tab. So the two are matched by that title. When several have the same one, they get
// a different title each for a few hundredths of a second. A tab that was renamed by hand keeps its name whatever the
// title says; there the progress ring in the tab is switched on for a moment instead.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Runtime.InteropServices;
using System.Security.Principal;
using System.Text;
using System.Threading;
using System.Windows.Automation;
using Microsoft.Win32;

[assembly: System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.8")]
[assembly: System.Reflection.AssemblyTitle("Fiindz"), System.Reflection.AssemblyProduct("Fiindz"), System.Reflection.AssemblyCopyright("Copyright 2026 Hochien Wu")]

class Problem : Exception { public Problem(string why) : base(why) { } }

static class Json {
  public static string Of(object v) { var b = new StringBuilder(); Write(b, v); return b.ToString(); }
  static void Write(StringBuilder b, object v) {
    if (v == null) { b.Append("null"); return; }
    if (v is bool) { b.Append((bool)v ? "true" : "false"); return; }
    if (v is IntPtr) { b.Append(((IntPtr)v).ToInt64()); return; }
    if (v is int || v is uint || v is long) { b.Append(Convert.ToString(v, CultureInfo.InvariantCulture)); return; }
    var map = v as IDictionary<string, object>;
    if (map != null) { b.Append('{'); var n = 0; foreach (var e in map) { if (n++ > 0) b.Append(','); Text(b, e.Key); b.Append(':'); Write(b, e.Value); } b.Append('}'); return; }
    var s = v as string;
    if (s != null) { Text(b, s); return; }
    var list = v as System.Collections.IEnumerable;
    if (list != null) { b.Append('['); var n = 0; foreach (var e in list) { if (n++ > 0) b.Append(','); Write(b, e); } b.Append(']'); return; }
    Text(b, v.ToString());
  }
  static void Text(StringBuilder b, string s) {
    b.Append('"');
    foreach (var c in s) if (c == '"' || c == '\\') b.Append('\\').Append(c); else if (c < 32 || c > 126) b.Append("\\u").Append(((int)c).ToString("x4")); else b.Append(c);
    b.Append('"');
  }
}

// ───────────────────────── processes ─────────────────────────

class Proc {
  public uint pid, ppid, host, pane; // host: its console; pane: the same when that is in Windows Terminal, else 0
  public long start;
  public string name, user, cmd, path;
  public bool raised; // runs as administrator
  public Dictionary<string, object> Row(bool withFolder) {
    var r = new Dictionary<string, object> { { "pid", pid }, { "ppid", ppid }, { "name", name }, { "user", user }, { "cmd", cmd ?? name }, { "pane", pane } };
    if (withFolder) { r["cwd"] = Processes.Folder(pid); r["start"] = start.ToString(); }
    return r;
  }
}

static class Processes {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct Entry { public uint size, usage, pid; public IntPtr heap; public uint module, threads, ppid; public int pri; public uint flags; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string exe; }
  [DllImport("kernel32")] static extern IntPtr CreateToolhelp32Snapshot(uint flags, uint pid);
  [DllImport("kernel32", CharSet = CharSet.Unicode)] static extern bool Process32FirstW(IntPtr h, ref Entry e);
  [DllImport("kernel32", CharSet = CharSet.Unicode)] static extern bool Process32NextW(IntPtr h, ref Entry e);
  [DllImport("kernel32")] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
  [DllImport("kernel32")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32")] static extern bool GetProcessTimes(IntPtr h, out long start, out long end, out long kernel, out long user);
  [DllImport("kernel32", CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageNameW(IntPtr h, uint flags, StringBuilder s, ref uint n);
  [DllImport("kernel32")] static extern bool ReadProcessMemory(IntPtr h, IntPtr at, byte[] to, IntPtr n, out IntPtr read);
  [DllImport("advapi32")] static extern bool OpenProcessToken(IntPtr h, uint access, out IntPtr token);
  [DllImport("advapi32")] static extern bool GetTokenInformation(IntPtr token, int what, out int answer, int size, out int needed);
  [DllImport("ntdll")] static extern int NtQueryInformationProcess(IntPtr h, int what, IntPtr into, int size, out int got);
  const uint LIMITED = 0x1000, VM_READ = 0x10;

  public static Dictionary<uint, Proc> All() {
    var all = new Dictionary<uint, Proc>();
    var h = CreateToolhelp32Snapshot(2, 0); var e = new Entry(); e.size = (uint)Marshal.SizeOf(typeof(Entry));
    if (Process32FirstW(h, ref e)) do all[e.pid] = new Proc { pid = e.pid, ppid = e.ppid, name = e.exe }; while (Process32NextW(h, ref e));
    CloseHandle(h);
    foreach (var p in all.Values) Fill(p);
    // Windows keeps the number of a parent that has ended, and gives it to another program: a parent is never younger
    foreach (var p in all.Values) { Proc up; if (!all.TryGetValue(p.ppid, out up) || (up.start != 0 && p.start != 0 && up.start > p.start)) p.ppid = 0; }
    var hosts = Terminal.Hosts(all);
    foreach (var p in all.Values) if (hosts.Contains(p.host)) p.pane = p.host;
    return all;
  }
  static void Fill(Proc p) {
    var h = OpenProcess(LIMITED, false, p.pid); if (h == IntPtr.Zero) return;
    try {
      long a, b, c; GetProcessTimes(h, out p.start, out a, out b, out c);
      IntPtr token;
      if (OpenProcessToken(h, 8, out token)) { try { using (var who = new WindowsIdentity(token)) p.user = who.User.Value; } catch { } int yes, n4; p.raised = GetTokenInformation(token, 20, out yes, 4, out n4) && yes != 0; CloseHandle(token); }
      var n = 1024u; var s = new StringBuilder(1024); if (QueryFullProcessImageNameW(h, 0, s, ref n)) p.path = s.ToString();
      p.cmd = CommandLine(h);
      var m = Marshal.AllocHGlobal(8); int got; // 49: the console host
      try { if (NtQueryInformationProcess(h, 49, m, IntPtr.Size, out got) == 0) p.host = (uint)(Marshal.ReadIntPtr(m).ToInt64() & ~3L); } finally { Marshal.FreeHGlobal(m); }
    } finally { CloseHandle(h); }
  }
  static string CommandLine(IntPtr h) { // 60: needs no right to read the memory of the process
    int size; NtQueryInformationProcess(h, 60, IntPtr.Zero, 0, out size); if (size < 16 || size > 1 << 20) return null;
    var m = Marshal.AllocHGlobal(size);
    try { return NtQueryInformationProcess(h, 60, m, size, out size) == 0 ? Marshal.PtrToStringUni(Marshal.ReadIntPtr(m, IntPtr.Size), (ushort)Marshal.ReadInt16(m) / 2) : null; }
    finally { Marshal.FreeHGlobal(m); }
  }

  // The working folder and the environment are in the memory of the process, at places that have not moved since Windows Vista.
  // A 32-bit process keeps them in a block of its own (class 26).
  class Block : IDisposable {
    readonly IntPtr h; readonly bool small; readonly long at;
    public Block(uint pid) {
      h = OpenProcess(LIMITED | VM_READ, false, pid); if (h == IntPtr.Zero) return;
      var m = Marshal.AllocHGlobal(48); int got;
      try {
        if (NtQueryInformationProcess(h, 26, m, IntPtr.Size, out got) == 0 && Marshal.ReadIntPtr(m) != IntPtr.Zero) { small = true; at = Number(Marshal.ReadIntPtr(m).ToInt64() + 0x10); }
        else if (NtQueryInformationProcess(h, 0, m, 48, out got) == 0) at = Number(Marshal.ReadIntPtr(m, 8).ToInt64() + 0x20);
      } finally { Marshal.FreeHGlobal(m); }
    }
    byte[] Read(long from, int n) { var b = new byte[n]; IntPtr got; return n > 0 && from != 0 && ReadProcessMemory(h, (IntPtr)from, b, (IntPtr)n, out got) ? b : null; }
    long Number(long from) { var b = Read(from, small ? 4 : 8); return b == null ? 0 : small ? BitConverter.ToUInt32(b, 0) : BitConverter.ToInt64(b, 0); }
    public string Folder() {
      if (at == 0) return null;
      var from = at + (small ? 0x24 : 0x38); var n = Read(from, 2); if (n == null) return null;
      var text = Read(Number(from + (small ? 4 : 8)), BitConverter.ToUInt16(n, 0));
      return text == null ? null : Encoding.Unicode.GetString(text);
    }
    public string Variable(string name) {
      if (at == 0 || small) return null;
      var text = Read(Number(at + 0x80), (int)Math.Min(Number(at + 0x3F0), 1 << 18)); if (text == null) return null;
      return Encoding.Unicode.GetString(text).Split('\0').Where(v => v.StartsWith(name + "=", StringComparison.OrdinalIgnoreCase)).Select(v => v.Substring(name.Length + 1)).FirstOrDefault();
    }
    public void Dispose() { if (h != IntPtr.Zero) CloseHandle(h); }
  }
  public static string Folder(uint pid) {
    using (var b = new Block(pid)) { var f = b.Folder(); return f == null ? null : f.Length > 3 ? f.TrimEnd('\\') : f; }
  }
  public static string Variable(uint pid, string name) { using (var b = new Block(pid)) return b.Variable(name); }
}

static class Ports {
  [DllImport("iphlpapi")] static extern uint GetExtendedTcpTable(IntPtr table, ref int size, bool sort, int family, int what, int zero);
  static uint Port(byte[] b, int at) { return (uint)(b[at] << 8 | b[at + 1]); }
  public static List<object> Listening(uint only) {
    var rows = new List<object>();
    foreach (var six in new[] { false, true }) {
      var size = 0; GetExtendedTcpTable(IntPtr.Zero, ref size, false, six ? 23 : 2, 3, 0);
      for (var tries = 0; tries < 5; tries++) { // the table can grow between the two calls
        size += 4096; var m = Marshal.AllocHGlobal(size);
        try {
          if (GetExtendedTcpTable(m, ref size, false, six ? 23 : 2, 3, 0) != 0) continue;
          int n = Marshal.ReadInt32(m), one = six ? 56 : 24; var b = new byte[n * one]; Marshal.Copy(m + 4, b, 0, b.Length);
          for (var i = 0; i < n; i++) {
            var at = i * one; var port = Port(b, at + (six ? 20 : 8)); if (only != 0 && port != only) continue;
            var ip = new IPAddress(b.Skip(at + (six ? 0 : 4)).Take(six ? 16 : 4).ToArray());
            var host = ip.Equals(IPAddress.Any) || ip.Equals(IPAddress.IPv6Any) ? "*" : ip.IsIPv4MappedToIPv6 ? ip.MapToIPv4().ToString() : six ? "[" + ip + "]" : ip.ToString();
            rows.Add(new Dictionary<string, object> { { "pid", BitConverter.ToUInt32(b, at + (six ? 52 : 20)) }, { "port", port }, { "host", host } });
          }
          break;
        } finally { Marshal.FreeHGlobal(m); }
      }
    }
    return rows;
  }
}

// ───────────────────────── Windows Terminal ─────────────────────────

class Pane { public uint host; public long start; public List<Proc> procs; public string title; public IntPtr window; public Tab tab; }
class Tab {
  public Window window; public AutomationElement item; public string id, name; public bool selected;
  public bool Ring { get { return item.FindFirst(TreeScope.Children, new PropertyCondition(AutomationElement.AutomationIdProperty, "HeaderProgressRing")) != null; } }
}
class Window { public IntPtr handle; public int order; public string title; public bool minimized, front; public List<Tab> tabs = new List<Tab>(); }

static class Terminal {
  [DllImport("kernel32", SetLastError = true)] static extern bool AttachConsole(uint pid);
  [DllImport("kernel32")] static extern bool FreeConsole();
  [DllImport("kernel32")] static extern IntPtr GetConsoleWindow();
  [DllImport("user32")] static extern IntPtr GetAncestor(IntPtr h, uint what);
  [DllImport("kernel32", CharSet = CharSet.Unicode)] static extern uint GetConsoleTitleW(StringBuilder s, uint n);
  [DllImport("kernel32", CharSet = CharSet.Unicode)] static extern bool SetConsoleTitleW(string s);
  [DllImport("kernel32")] public static extern bool SetConsoleCtrlHandler(IntPtr handler, bool add);
  [DllImport("kernel32", CharSet = CharSet.Unicode)] static extern IntPtr CreateFileW(string name, uint access, uint share, IntPtr security, uint how, uint flags, IntPtr template);
  [DllImport("kernel32", CharSet = CharSet.Unicode)] static extern bool WriteConsoleW(IntPtr h, string s, uint n, out uint written, IntPtr zero);
  [DllImport("kernel32")] static extern bool GetConsoleMode(IntPtr h, out uint mode);
  [DllImport("kernel32")] static extern bool SetConsoleMode(IntPtr h, uint mode);
  [DllImport("kernel32")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32")] static extern uint GetCurrentThreadId();
  [DllImport("user32")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32")] static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32")] static extern bool AttachThreadInput(uint a, uint b, bool on);
  [DllImport("user32")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32")] static extern bool IsWindow(IntPtr h);
  [DllImport("user32")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32")] static extern bool ShowWindow(IntPtr h, int how);
  [DllImport("user32", CharSet = CharSet.Unicode)] static extern int GetWindowTextW(IntPtr h, StringBuilder s, int n);
  [DllImport("user32", CharSet = CharSet.Unicode)] static extern int GetClassNameW(IntPtr h, StringBuilder s, int n);
  [DllImport("user32")] static extern void keybd_event(byte key, byte scan, uint flags, IntPtr extra);
  delegate bool Each(IntPtr h, IntPtr l);
  [DllImport("user32")] static extern bool EnumWindows(Each each, IntPtr l);

  public static Func<IntPtr> InFront = GetForegroundWindow; // the panel says which window it was opened over
  public static Func<IntPtr, bool> Behind = h => false; // it has been opened again since Enter was pressed, so this window waits behind it
  public static string Cache; // which tab was matched to which pane, so that the same titles need not be told apart again

  static bool Until(int ms, Func<bool> done) { var end = Stopwatch.StartNew(); for (;;) { if (done()) return true; if (end.ElapsedMilliseconds > ms) return false; Thread.Sleep(15); } }

  // ── what is there ──
  static readonly Condition IsTab = new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.TabItem);
  public static List<Window> Windows(bool read = true) {
    var list = new List<Window>(); var front = InFront();
    EnumWindows((h, l) => { // from front to back
      if (IsTerminal(h) && IsWindowVisible(h)) { var t = new StringBuilder(1024); GetWindowTextW(h, t, 1024); list.Add(new Window { handle = h, order = list.Count, title = t.ToString(), minimized = IsIconic(h), front = h == front }); }
      return true;
    }, IntPtr.Zero);
    if (read) foreach (var w in list) { try { Read(w); } catch (ElementNotAvailableException) { } }
    return list;
  }
  // A Windows Terminal that runs as administrator keeps its consoles from everything that does not: how many of its windows there are
  public static int Above(List<Window> windows, Dictionary<uint, Proc> all) {
    Proc it; using (var me = Process.GetCurrentProcess()) if (all.TryGetValue((uint)me.Id, out it) && it.raised) return 0;
    return windows.Count(w => { uint pid; GetWindowThreadProcessId(w.handle, out pid); return all.TryGetValue(pid, out it) && (it.raised || it.user == null); });
  }
  static bool IsTerminal(IntPtr h) { var s = new StringBuilder(64); GetClassNameW(h, s, 64); return s.ToString() == "CASCADIA_HOSTING_WINDOW_CLASS"; }
  static void Read(Window w) {
    w.tabs.Clear();
    var root = AutomationElement.FromHandle(w.handle); var bar = root.FindFirst(TreeScope.Descendants, new PropertyCondition(AutomationElement.AutomationIdProperty, "TabListView"));
    var want = new CacheRequest(); want.Add(AutomationElement.NameProperty); want.Add(AutomationElement.RuntimeIdProperty); want.Add(SelectionItemPattern.IsSelectedProperty);
    if (bar != null) using (want.Activate()) foreach (AutomationElement t in bar.FindAll(TreeScope.Children, IsTab))
      w.tabs.Add(new Tab { window = w, item = t, name = t.Cached.Name, id = string.Join(".", t.GetRuntimeId()), selected = true.Equals(t.GetCachedPropertyValue(SelectionItemPattern.IsSelectedProperty)) });
    // without a tab bar (focus mode, or a single tab that hides it) the window has the title of the one tab that shows
    if (w.tabs.Count == 0) w.tabs.Add(new Tab { window = w, name = w.title, id = "w" + w.handle, selected = true });
  }

  // the console hosts that belong to Windows Terminal, and not to an editor or to a window of their own
  public static HashSet<uint> Hosts(Dictionary<uint, Proc> all) {
    Proc up; var open = all.Values.Where(p => p.name.Equals("OpenConsole.exe", StringComparison.OrdinalIgnoreCase)).ToList();
    var its = new HashSet<uint>(open.Where(p => all.TryGetValue(p.ppid, out up) && IsTerminal(up)).Select(p => p.pid));
    // A program started elsewhere, from the Start menu or with Win+R, gets a console of Windows itself, which hands it to Windows
    // Terminal. Windows goes on to name the first one as its host, so each of those is asked where it is shown.
    var handed = open.Count(p => (p.cmd ?? "").IndexOf("-Embedding", StringComparison.OrdinalIgnoreCase) >= 0);
    if (handed > 0) foreach (var g in all.Values.Where(p => p.host != 0 && !its.Contains(p.host)).GroupBy(p => p.host)) {
      var home = IntPtr.Zero; if (In(g, () => home = Home()) && home != IntPtr.Zero && its.Add(g.Key) && --handed == 0) break;
    }
    return its;
  }
  public static List<Pane> Panes(Dictionary<uint, Proc> all) {
    var list = new List<Pane>();
    foreach (var g in all.Values.Where(p => p.pane != 0 && all.ContainsKey(p.pane)).GroupBy(p => p.pane)) {
      var pane = new Pane { host = g.Key, start = all[g.Key].start, procs = g.OrderBy(p => p.start).ToList() };
      if (In(pane.procs, () => { pane.title = Title(); pane.window = Home(); })) list.Add(pane);
    }
    return list;
  }
  public static bool IsTerminal(Proc p) { return p.name.Equals("WindowsTerminal.exe", StringComparison.OrdinalIgnoreCase); }

  // ── inside a console ──
  [DllImport("kernel32")] static extern uint GetConsoleOutputCP();
  public static int CodePage(uint pid) { FreeConsole(); if (!AttachConsole(pid)) return 0; try { return (int)GetConsoleOutputCP(); } finally { FreeConsole(); } }
  static bool In(Pane p, Action act) { return In(p.procs, act); }
  static bool In(IEnumerable<Proc> procs, Action act) {
    foreach (var x in procs) { FreeConsole(); if (!AttachConsole(x.pid)) continue; try { act(); return true; } finally { FreeConsole(); } }
    return false;
  }
  // The window of Windows Terminal that shows this console: it owns the hidden window every console has. Zero: an older version does not say.
  static IntPtr Home() { var h = GetConsoleWindow(); if (h == IntPtr.Zero) return h; h = GetAncestor(h, 3); return IsTerminal(h) ? h : IntPtr.Zero; }
  static string Title() { var s = new StringBuilder(4096); GetConsoleTitleW(s, 4096); return s.ToString(); }
  static void Ring(bool on) {
    var h = CreateFileW("CONOUT$", 0xC0000000, 3, IntPtr.Zero, 3, 0, IntPtr.Zero); uint mode, n;
    try { if (!GetConsoleMode(h, out mode) || (mode & 4) == 0) return; var s = on ? "\x1b]9;4;3;0\x07" : "\x1b]9;4;0;0\x07"; WriteConsoleW(h, s, (uint)s.Length, out n, IntPtr.Zero); } // without 4 it would be printed
    finally { CloseHandle(h); }
  }

  // ── matching ──
  // Claude Code turns a sign in front of its title while it works
  static string Plain(string s) {
    for (var i = 0; i < s.Length; i++) { if (char.IsLowSurrogate(s[i])) continue; if (char.IsLetterOrDigit(s, i) || "#/~\"'(".IndexOf(s[i]) >= 0) return s.Substring(i).Trim(); }
    return s.Trim();
  }
  static void Join(Tab t, Pane p) { p.tab = t; }
  public static void Match(List<Window> windows, List<Pane> panes) {
    var known = new Dictionary<string, string[]>(); // tab → its pane and its name, the last time
    try { foreach (var l in File.ReadAllLines(Cache)) { var x = l.Split(new[] { ' ' }, 3); known[x[0]] = new[] { x[1], x[2] }; } } catch { }
    foreach (var w in windows) Match(w.tabs, panes.Where(p => p.window == w.handle).ToList(), known);
    var lost = panes.Where(p => windows.All(w => w.handle != p.window)).ToList(); if (lost.Count > 0) Match(windows.SelectMany(w => w.tabs).Where(t => panes.All(p => p.tab != t)).ToList(), lost, known);
    try { File.WriteAllLines(Cache, panes.Where(p => p.tab != null && p.tab.item != null).Select(p => p.tab.id + " " + p.host + " " + p.tab.name.Replace('\n', ' '))); } catch { }
  }
  static void Match(List<Tab> tabs, List<Pane> panes, Dictionary<string, string[]> known) {
    Func<List<Tab>> freeTabs = () => tabs.Where(t => !panes.Any(p => p.tab == t)).ToList();
    Func<List<Pane>> freePanes = () => panes.Where(p => p.tab == null).ToList();
    foreach (var t in tabs) { var p = freePanes().FirstOrDefault(x => t.name == Sign(x)); if (p != null) Join(t, p); } // it got this a moment ago, and Windows Terminal shows the next title a little later
    Action<Func<Tab, Pane, string, bool>> asBefore = same => { foreach (var t in freeTabs()) { string[] was; Pane p; if (known.TryGetValue(t.id, out was) && (p = freePanes().FirstOrDefault(x => x.host.ToString() == was[0])) != null && same(t, p, was[1])) Join(t, p); } };
    asBefore((t, p, name) => Plain(p.title) == Plain(t.name));

    Action byTitle = () => { foreach (var g in freePanes().GroupBy(p => Plain(p.title))) { var same = freeTabs().Where(t => Plain(t.name) == g.Key).ToList(); if (same.Count == 1 && g.Count() == 1) Join(same[0], g.First()); } };
    byTitle();
    var twins = freePanes().Where(p => freeTabs().Any(t => Plain(t.name) == Plain(p.title))).ToList();
    if (twins.Count > 0) Signs(tabs, twins);
    if (freeTabs().Count > 0 && freePanes().Count > 0) { // a title can have changed between the two readings
      foreach (var p in freePanes()) In(p, () => p.title = Title());
      var rest = freeTabs().Where(t => t.item != null).ToList(); foreach (var t in rest) try { t.name = t.item.Current.Name; } catch (ElementNotAvailableException) { }
      byTitle();
    }
    asBefore((t, p, name) => t.name == name); // renamed by hand
    if (freeTabs().Any(t => t.item != null)) foreach (var p in freePanes()) Rings(freeTabs().Where(t => t.item != null).ToList(), p);
    if (freeTabs().Count == 1 && freePanes().Count == 1) Join(freeTabs()[0], freePanes()[0]);
    if (tabs.Count == 1 && tabs[0].item != null) foreach (var p in freePanes()) if (p.window == tabs[0].window.handle) Join(tabs[0], p); // panes beside each other in the only tab
  }
  // each of these panes gets a title of its own for a moment
  static string Sign(Pane p) { return "fiindz " + p.host; }
  static void Signs(List<Tab> tabs, List<Pane> panes) {
    try {
      foreach (var p in panes) In(p, () => { p.title = Title(); SetConsoleTitleW(Sign(p)); });
      Until(900, () => {
        foreach (var t in tabs) {
          if (t.item == null || panes.Any(p => p.tab == t)) continue;
          string now; try { now = t.item.Current.Name; } catch (ElementNotAvailableException) { continue; }
          var hit = panes.FirstOrDefault(p => p.tab == null && now == Sign(p)); if (hit != null) Join(t, hit);
        }
        return panes.All(p => p.tab != null);
      });
    } finally { foreach (var p in panes) In(p, () => { if (Title() == Sign(p)) SetConsoleTitleW(p.title); }); }
  }
  static void Rings(List<Tab> tabs, Pane p) {
    tabs = tabs.Where(t => !t.Ring).ToList(); if (tabs.Count == 0) return; // it has one already: something reports its progress there
    In(p, () => {
      Ring(true);
      try { Until(500, () => { var hit = tabs.FirstOrDefault(t => { try { return t.Ring; } catch (ElementNotAvailableException) { return false; } }); if (hit != null) Join(hit, p); return hit != null; }); }
      finally { Ring(false); }
    });
  }

  // ── doing something ──
  static void Key(params byte[] keys) { foreach (var k in keys) keybd_event(k, 0, 0, IntPtr.Zero); foreach (var k in keys.Reverse()) keybd_event(k, 0, 2, IntPtr.Zero); }
  public static bool Front(IntPtr h, bool politely = false) { // politely: not over a panel that has been opened again
    Func<bool> waits = () => { if (!politely || !Behind(h)) return false; if (IsIconic(h)) ShowWindow(h, 4); return true; };
    if (waits()) return false;
    if (IsIconic(h)) ShowWindow(h, 9);
    for (var i = 0; i < 6; i++) {
      if (GetForegroundWindow() == h) return true;
      if (waits()) return false;
      // Windows lets a program change the window in front only right after it had some input. 0xE8 is a key that does nothing.
      if (i > 0) Key(0xE8);
      uint x; uint mine = GetCurrentThreadId(), theirs = GetWindowThreadProcessId(GetForegroundWindow(), out x); var joined = i > 2 && theirs != 0 && AttachThreadInput(mine, theirs, true);
      SetForegroundWindow(h); BringWindowToTop(h);
      if (joined) AttachThreadInput(mine, theirs, false);
      Until(120, () => GetForegroundWindow() == h);
    }
    return GetForegroundWindow() == h;
  }
  static Pane Find(List<Pane> panes, string id) { uint host; return uint.TryParse(id, out host) ? panes.FirstOrDefault(p => p.host == host) : null; }
  static void Select(Tab t) { if (t.item == null) return; var p = (SelectionItemPattern)t.item.GetCurrentPattern(SelectionItemPattern.Pattern); if (!p.Current.IsSelected) p.Select(); }
  // Selecting the tab that shows already leaves the keyboard on its name, and what is typed next would be lost. So this looks
  // where the keyboard is, and puts it into the terminal: into this half, when the tab has more than one.
  static void Keyboard(IntPtr h, AutomationElement half) {
    Until(700, () => {
      if (Behind(h)) return true;
      try {
        var on = half ?? AutomationElement.FocusedElement; if (on != null && on.Current.ClassName == "TermControl" && on.Current.HasKeyboardFocus) return true;
        var pane = half ?? AutomationElement.FromHandle(h).FindFirst(TreeScope.Descendants, Panels); if (pane != null) pane.SetFocus();
      } catch (ElementNotAvailableException) { } catch (InvalidOperationException) { } catch (COMException) { }
      return false;
    });
  }
  static readonly Condition Panels = new PropertyCondition(AutomationElement.ClassNameProperty, "TermControl");

  // Of the panes in one tab, the one that was meant. Each says the title of its console as its help text, so this console gets
  // one of its own for a moment.
  static AutomationElement Half(IntPtr h, Pane p) {
    string was = null, sign = Sign(p); AutomationElement half = null;
    try {
      In(p, () => { was = Title(); SetConsoleTitleW(sign); });
      Until(700, () => {
        try { half = AutomationElement.FromHandle(h).FindAll(TreeScope.Descendants, Panels).Cast<AutomationElement>().FirstOrDefault(c => c.Current.HelpText == sign); if (half != null) half.SetFocus(); }
        catch (ElementNotAvailableException) { } catch (InvalidOperationException) { } catch (COMException) { }
        return half != null;
      });
    } finally { In(p, () => { if (Title() == sign) SetConsoleTitleW(was); }); }
    return half;
  }

  // All panes, and the tabs of these ones; with neighbours also of those in the same windows. Of two panes in one tab only the
  // one used last gives it its name, but the tab shows the progress of both. A tab that cannot be told is a reason to stop,
  // not to guess.
  static List<Pane> Look(out List<Window> windows, IEnumerable<string> ids, bool neighbours) {
    var panes = Panes(Processes.All()); var all = windows = Windows(); Match(all, panes); var these = ids.Select(i => Find(panes, i)).Where(p => p != null).ToList();
    foreach (var p in panes.Where(x => x.tab == null && (these.Contains(x) || neighbours && these.Any(t => t.window == x.window))).ToList()) foreach (var w in all) if (w.handle == p.window) Rings(w.tabs.Where(t => t.item != null).ToList(), p);
    return panes;
  }
  static string Lost(Pane p) { return p == null ? "gone" : "Windows Terminal does not say which tab it is in; focus mode hides the tabs"; }

  public static string Focus(string id) {
    for (var here = false; ; here = true) {
      List<Window> windows; var panes = Look(out windows, new[] { id }, false); var p = Find(panes, id); if (p == null || p.tab == null && p.window == IntPtr.Zero) return Lost(p);
      var sure = p.tab != null && p.tab.item != null; if (sure) Select(p.tab);
      var h = sure ? p.tab.window.handle : p.window == IntPtr.Zero ? p.tab.window.handle : p.window;
      // before the window comes to the front: what is typed from then on belongs to the pane that was meant
      var half = sure && panes.Any(x => x != p && (x.tab == p.tab || x.tab == null && x.window == p.window)) ? Half(h, p) : null;
      if (Front(h, true) && (sure || here)) Keyboard(h, half);
      if (sure || here) return null;
      Thread.Sleep(200); // a minimized window may tell its tabs only when it is there
    }
  }

  public static List<object> Close(IEnumerable<string> ids) {
    List<Window> windows; var panes = Look(out windows, ids, true); var front = GetForegroundWindow();
    var said = ids.Select(id => {
      var p = Find(panes, id); string why = null;
      if (p == null) return (object)new Dictionary<string, object>(); // closed already
      if (p.tab == null) why = Lost(p);
      else if (panes.Any(x => x != p && x.tab == p.tab)) why = "it shares its tab with another pane; close it there";
      else if (p.tab.item != null && panes.Any(x => x.tab == null && x.window == p.window && Alive(x.host))) why = "another pane may be in the same tab; close it there";
      else {
        var t = p.tab; AutomationElement x = null;
        try {
          if (t.item != null) x = t.item.FindFirst(TreeScope.Children, new PropertyCondition(AutomationElement.AutomationIdProperty, "CloseButton"));
          if (x == null && t.item != null) { Select(t); Until(400, () => (x = t.item.FindFirst(TreeScope.Children, new PropertyCondition(AutomationElement.AutomationIdProperty, "CloseButton"))) != null); } // only the tab in front may have one
          if (x != null) ((InvokePattern)x.GetCurrentPattern(InvokePattern.Pattern)).Invoke();
          else { Select(t); if (Front(t.window.handle)) Key(0x11, 0x10, 0x57); } // Ctrl+Shift+W
        } catch (ElementNotAvailableException) { }
        if (!Until(8000, () => !Alive(p.host))) why = "Windows Terminal did not close it; it may be asking you something";
      }
      return why == null ? new Dictionary<string, object>() : new Dictionary<string, object> { { "why", why } };
    }).ToList();
    // a window that shows its next tab comes to the front with it, and the next key would go there
    IntPtr now = front; if (Until(400, () => (now = GetForegroundWindow()) != front && now != IntPtr.Zero) && windows.Any(w => w.handle == now) && IsWindow(front) && IsWindowVisible(front)) Front(front);
    return said;
  }
  static bool Alive(uint pid) { try { using (var p = Process.GetProcessById((int)pid)) return !p.HasExited; } catch { return false; } }

  public static void Only(IntPtr keep, IEnumerable<IntPtr> others) {
    if (!IsWindow(keep)) throw new Problem("gone");
    foreach (var h in others) if (IsWindow(h) && !IsIconic(h)) ShowWindow(h, 6);
    if (Front(keep, true)) Keyboard(keep, null); else if (!Behind(keep)) ShowWindow(keep, 9);
  }

  // Windows Terminal has an action that moves a tab into a window with a name, but no way to call it from outside. It does read
  // extra actions from the folder made for extensions, and shows them in its command palette: so fiindz adds its own there,
  // one for each of a number of windows, and chooses it as a person would.
  public static readonly string Extension = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Microsoft\Windows Terminal\Fragments\fiindz");
  const int SLOTS = 40;
  static string ActionName(int slot) { return "fiindz: move this tab to window " + slot.ToString("00") + "."; } // the palette also finds letters that are apart: 1. in 11.
  static bool Extend() {
    var file = Path.Combine(Extension, "fiindz.json");
    var text = "{\"actions\":[\n" + string.Join(",\n", Enumerable.Range(1, SLOTS).Select(i => "{\"id\":\"fiindz.move" + i + "\",\"name\":\"" + ActionName(i) + "\",\"command\":{\"action\":\"moveTab\",\"window\":\"fiindz-" + i + "\"}}")) + "\n]}\n";
    if (File.Exists(file) && File.ReadAllText(file) == text) return false;
    Directory.CreateDirectory(Extension); File.WriteAllText(file, text, new UTF8Encoding(false));
    return true;
  }
  // It reads them again when its settings file is saved. Only the time of the file changes.
  static void Reload() {
    var local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
    var files = new List<string> { Path.Combine(local, @"Microsoft\Windows Terminal\settings.json") };
    try { files.AddRange(Directory.GetDirectories(Path.Combine(local, "Packages"), "Microsoft.WindowsTerminal*").Select(d => Path.Combine(d, @"LocalState\settings.json"))); } catch { }
    foreach (var p in Processes.All().Values.Where(IsTerminal)) if (p.path != null) files.Add(Path.Combine(Path.GetDirectoryName(p.path), @"settings\settings.json"));
    foreach (var f in files) try { if (File.Exists(f)) File.SetLastWriteTimeUtc(f, DateTime.UtcNow); } catch { }
  }
  static AutomationElement Part(Window w, string id) { try { return AutomationElement.FromHandle(w.handle).FindFirst(TreeScope.Descendants, new PropertyCondition(AutomationElement.AutomationIdProperty, id)); } catch (ElementNotAvailableException) { return null; } }
  static bool Choose(Window w, string action) {
    AutomationElement box = null, list = null;
    Func<bool> open = () => { try { return (box = Part(w, "_searchBox")) != null && !box.Current.IsOffscreen; } catch (ElementNotAvailableException) { return false; } };
    if (!open()) { Key(0x11, 0x10, 0x50); if (!Until(2500, open)) throw new Problem("the command palette of Windows Terminal did not open with Ctrl+Shift+P, so the tabs stay where they are"); }
    var text = (ValuePattern)box.GetCurrentPattern(ValuePattern.Pattern); text.SetValue(action);
    var found = Until(1200, () => { list = Part(w, "_filteredActionsView"); if (list == null) return false; var all = list.FindAll(TreeScope.Children, new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.ListItem)); return all.Count == 1 && all[0].Current.Name.StartsWith(action); });
    var here = GetForegroundWindow() == w.handle; if (found && here) { Key(0x0D); return true; }
    text.SetValue(""); if (!here) throw new Problem("another program came to the front, so the other tabs stay where they are"); // the key would be for that one
    Key(0x1B); Until(800, () => !open()); // escape closes the palette only when nothing is typed in it
    return false;
  }
  public static void Move(List<string> ids) {
    var fresh = Extend(); if (fresh) { Reload(); Thread.Sleep(1500); }
    List<Window> windows; var count = Cache + ".moves"; int slot = 0; // a window keeps its name as long as it is open, so each group takes the next one
    try { slot = int.Parse(File.ReadAllText(count)) % SLOTS; } catch { }
    File.WriteAllText(count, (++slot).ToString()); var there = new HashSet<uint>(); // the panes that are in the new window
    foreach (var id in ids) {
      for (var tries = 0; ; tries++) {
        var panes = Look(out windows, new[] { id }, true); var p = Find(panes, id); if (p != null && there.Contains(p.host)) break; if (p == null || p.tab == null) throw new Problem(p == null ? "one of the tabs has been closed" : Lost(p));
        if (p.tab.item == null) throw new Problem(Lost(p));
        var from = p.tab.window; var both = panes.Where(x => x.tab == p.tab).Select(x => x.host); Select(p.tab);
        if (!Front(from.handle)) throw new Problem("Windows did not let fiindz bring Windows Terminal to the front");
        if (Choose(from, ActionName(slot))) { var tab = p.tab.id; if (Until(5000, () => { if (!IsWindow(from.handle)) return true; try { Read(from); } catch (ElementNotAvailableException) { return true; } return from.tabs.All(t => t.id != tab); })) { there.UnionWith(both); break; } throw new Problem("Windows Terminal did not move a tab to a new window"); }
        if (tries > 3) throw new Problem("Windows Terminal does not show the action that fiindz added for moving a tab; close all its windows once, or update it");
        Reload(); Thread.Sleep(2000);
      }
      Thread.Sleep(250);
    }
  }
}

// ───────────────────────── the rest ─────────────────────────

// The variables of this person as they are set now, like for a program started from the desktop. Those fiindz has itself are
// from the moment it was started, in a terminal where something else may have been set.
static class Fresh {
  [DllImport("userenv", SetLastError = true)] static extern bool CreateEnvironmentBlock(out IntPtr block, IntPtr token, bool inherit);
  [DllImport("userenv")] static extern bool DestroyEnvironmentBlock(IntPtr block);
  [DllImport("advapi32")] static extern bool OpenProcessToken(IntPtr h, uint access, out IntPtr token);
  [DllImport("kernel32")] static extern IntPtr GetCurrentProcess();
  [DllImport("kernel32")] static extern bool CloseHandle(IntPtr h);
  public static Dictionary<string, object> Variables() {
    var all = new Dictionary<string, object>(); IntPtr token, block; if (!OpenProcessToken(GetCurrentProcess(), 0xA, out token)) return all;
    try {
      if (!CreateEnvironmentBlock(out block, token, false)) return all;
      for (var at = block; ; ) { var s = Marshal.PtrToStringUni(at); if (string.IsNullOrEmpty(s)) break; var n = s.IndexOf('=', 1); if (n > 0) all[s.Substring(0, n)] = s.Substring(n + 1); at = (IntPtr)(at.ToInt64() + (s.Length + 1) * 2); }
      DestroyEnvironmentBlock(block);
    } finally { CloseHandle(token); }
    return all;
  }
  public static void Use() { // for what this process starts from now on
    var all = Variables(); if (all.Count == 0) return;
    foreach (string name in Environment.GetEnvironmentVariables().Keys) if (!all.ContainsKey(name)) Environment.SetEnvironmentVariable(name, null);
    foreach (var v in all) Environment.SetEnvironmentVariable(v.Key, (string)v.Value);
  }
}

static class Files {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct Op { public IntPtr window; public uint what; public string from, to; public ushort flags; public bool stopped; public IntPtr map; public string title; }
  [DllImport("shell32", CharSet = CharSet.Unicode)] static extern int SHFileOperationW(ref Op op);
  [DllImport("shell32", CharSet = CharSet.Unicode)] static extern int SHQueryRecycleBinW(string root, IntPtr info);
  [DllImport("kernel32", CharSet = CharSet.Unicode)] static extern bool GetVolumeNameForVolumeMountPointW(string root, StringBuilder name, uint size);
  static bool Off(string root) {
    const string Explorer = @"Software\Microsoft\Windows\CurrentVersion\"; var name = new StringBuilder(64); // \\?\Volume{…}\
    foreach (var all in new[] { Registry.CurrentUser, Registry.LocalMachine }) using (var k = all.OpenSubKey(Explorer + @"Policies\Explorer")) if (k != null && 1.Equals(k.GetValue("NoRecycleFiles"))) return true;
    if (!GetVolumeNameForVolumeMountPointW(root, name, 64)) return false;
    using (var k = Registry.CurrentUser.OpenSubKey(Explorer + @"Explorer\BitBucket\Volume\" + name.ToString().Substring(10).TrimEnd('\\'))) return k != null && 1.Equals(k.GetValue("NukeOnDelete"));
  }
  public static void Trash(List<string> files) {
    // where there is no Recycle Bin (a network drive, a folder of WSL) or it is turned off, Windows would delete for good, without a word
    foreach (var f in files) {
      var root = Path.GetPathRoot(f); if (root.StartsWith(@"\\") || new DriveInfo(root).DriveType == DriveType.Network) throw new Problem("there is no Recycle Bin on " + root);
      if (Off(root)) throw new Problem("the Recycle Bin is turned off for " + root + ", so nothing is deleted");
    }
    var op = new Op { what = 3, from = string.Join("\0", files) + "\0\0", flags = 0x40 | 0x10 | 0x4 | 0x400 | 0x4000 }; // can be undone, no questions, no window; but Windows does ask about a file that is too large for the bin
    var code = SHFileOperationW(ref op);
    if (code != 0 || op.stopped || files.Any(f => File.Exists(f) || Directory.Exists(f))) throw new Problem(code == 1223 ? "it does not fit into the Recycle Bin, and stays" : "Windows did not move it to the Recycle Bin" + (code != 0 ? " (error " + code + ")" : ""));
  }
}

static class Program {
  static string given; // what would be on stdin, when the panel is asked
  static List<string> Input() {
    if (given == null) using (var r = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false))) given = r.ReadToEnd();
    return given.Split('\n').Select(l => l.TrimEnd('\r')).Where(l => l.Length > 0).ToList();
  }
  // The Linux systems installed in WSL. Asking wsl.exe would start one, or offer to install it where there is none.
  static List<string> Linuxes() {
    var list = new List<string>();
    using (var k = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Lxss")) if (k != null) foreach (var n in k.GetSubKeyNames()) using (var d = k.OpenSubKey(n)) {
      var name = d.GetValue("DistributionName") as string; if (name != null && !name.StartsWith("docker-desktop") && !name.StartsWith("rancher-desktop")) list.Add(name);
    }
    return list;
  }
  static object Tabs(uint me, bool look) {
    var all = Processes.All(); var panes = Terminal.Panes(all); var windows = Terminal.Windows(look); if (look) Terminal.Match(windows, panes); Proc self; all.TryGetValue(me, out self);
    return new Dictionary<string, object> {
      { "linuxes", Linuxes() }, { "terminal", all.Values.Where(Terminal.IsTerminal).Select(p => p.path ?? "").FirstOrDefault() },
      { "hidden", Terminal.Above(windows, all) }, { "raised", self != null && self.raised }, // raised: who asks, when the panel answers
      { "panes", panes.Select(p => {
        var t = p.tab; var w = t != null ? t.window : look ? windows.FirstOrDefault(x => x.handle == p.window) : null; var wsl = p.procs.FirstOrDefault(x => x.name.Equals("wsl.exe", StringComparison.OrdinalIgnoreCase));
        return new Dictionary<string, object> {
          { "pane", p.host }, { "start", p.start }, { "title", p.title }, { "self", self != null && self.host == p.host }, { "procs", p.procs.Select(x => x.Row(true)) }, { "wt", wsl == null ? null : Processes.Variable(wsl.pid, "WT_SESSION") },
          { "window", w == null ? (object)null : w.handle }, { "order", w == null ? 999 : w.order }, { "selected", t != null && t.selected }, { "minimized", w != null && w.minimized }, { "front", w != null && w.front },
        };
      }) },
    };
  }
  static object Listening(uint only) {
    var rows = Ports.Listening(only); var all = Processes.All(); Proc p;
    var pids = rows.Select(r => (uint)((Dictionary<string, object>)r)["pid"]).Distinct().Where(all.ContainsKey);
    return new Dictionary<string, object> { { "linuxes", Linuxes() }, { "ports", rows }, { "procs", pids.Select(x => { all.TryGetValue(x, out p); return p.Row(true); }) } };
  }
  // What a program prints into a pipe is read by PowerShell and cmd in the code page of their console, which is seldom UTF-8.
  // A name that this code page cannot write is given in its short form, which is made of plain letters.
  [DllImport("kernel32", CharSet = CharSet.Unicode)] static extern uint GetShortPathNameW(string p, StringBuilder s, uint n);
  static object Encode(uint pid, List<string> lines) {
    var page = Terminal.CodePage(pid); if (page == 0 || page == 65001) return null;
    var letters = Encoding.GetEncoding(page, EncoderFallback.ExceptionFallback, DecoderFallback.ExceptionFallback);
    Func<string, byte[]> bytes = s => { try { return letters.GetBytes(s + "\n"); } catch (EncoderFallbackException) { return null; } };
    return Convert.ToBase64String(lines.SelectMany(line => {
      var b = bytes(line); if (b != null) return b;
      var at = line.IndexOf('\t') + 1; var s = new StringBuilder(1024); // --dev --path writes the port and a tab first
      return (GetShortPathNameW(line.Substring(at), s, 1024) > 0 ? bytes(line.Substring(0, at) + s) : null) ?? Encoding.UTF8.GetBytes(line + "\n");
    }).ToArray());
  }
  static object Done(string why) { return why == null ? new Dictionary<string, object> { { "ok", true } } : new Dictionary<string, object> { { "ok", false }, { "why", why } }; }
  static object Run(string[] a) {
    switch (a[0]) {
      case "ports": return Listening(a.Length > 1 ? uint.Parse(a[1]) : 0);
      case "ps": { var all = Processes.All(); if (a.Length < 2) return all.Values.Select(p => p.Row(false)); Proc q; return a[1].Split(',').Select(uint.Parse).Where(all.ContainsKey).Select(p => { all.TryGetValue(p, out q); return q.Row(true); }); }
      case "panes": return Tabs(a.Length > 1 ? uint.Parse(a[1]) : 0, false);
      case "tabs": return Tabs(uint.Parse(a[1]), true);
      case "focus": return Done(Terminal.Focus(a[1]));
      case "close": return Terminal.Close(a.Skip(1));
      case "move": Terminal.Move(a.Skip(1).ToList()); return Done(null);
      case "only": Terminal.Only((IntPtr)long.Parse(a[1]), a.Skip(2).Select(x => (IntPtr)long.Parse(x))); return Done(null);
      case "trash": Files.Trash(Input()); return Done(null);
      case "open": foreach (var url in Input()) { using (Process.Start(a.Length > 1 ? new ProcessStartInfo(a[1], "\"" + url.Replace("\"", "%22") + "\"") { UseShellExecute = true } : new ProcessStartInfo(url) { UseShellExecute = true })) { } Thread.Sleep(80); } return Done(null);
      case "linuxes": return Linuxes();
      case "environment": return Fresh.Variables();
      case "encode": return Encode(uint.Parse(a[1]), Input());
      case "languages": using (var k = Registry.CurrentUser.OpenSubKey(@"Control Panel\International\User Profile")) return (k == null ? null : k.GetValue("Languages") as string[]) ?? new[] { CultureInfo.CurrentUICulture.Name };
      case "panel": try { Fiindz.App.Run(a.Skip(1).ToArray()); } catch (Exception e) { Fiindz.App.Note(e); throw; } return null; // nobody reads what it says
      default: return Fiindz.App.Command(a);
    }
  }
  [STAThread] static int Main(string[] a) {
    var o = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false));
    Terminal.SetConsoleCtrlHandler(IntPtr.Zero, true); // Ctrl+C in a console it looks into is not meant for it
    Terminal.Cache = Path.Combine(Path.GetDirectoryName(typeof(Program).Assembly.Location), "tabs.txt");
    var said = Say(a, null); try { o.Write(said); o.Flush(); } catch (IOException) { } // who asked has gone meanwhile
    return 0;
  }
  public static string Say(string[] a, string input) {
    given = input;
    try { return Json.Of(Run(a)); }
    catch (Problem e) { return Json.Of(Done(e.Message)); }
    catch (Exception e) { return Json.Of(Done(e.GetType().Name + ": " + e.Message)); }
  }
}
