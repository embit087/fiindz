// The hands and eyes of the tests on Windows: presses keys, takes pictures, and reads the panel and Windows Terminal the way
// a screen reader does. One JSON object per line in, one per line out. stage.mjs compiles it and talks to it.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Automation;
using System.Windows.Automation.Text;
using System.Windows.Forms;
using Map = System.Collections.Generic.Dictionary<string, object>;

static class Hands {
  delegate bool Each(IntPtr h, IntPtr l);
  [StructLayout(LayoutKind.Sequential)] struct Box { public int left, top, right, bottom; }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct Mode { [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string device; public short a, b, size, extra; public int fields, x, y, turn, fixedOut; public short c, d, e, f, g; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string form; public short pixels; public int bits, width, height, flags, hertz, i, j, k, l, m, n, o, p; }
  [DllImport("user32")] static extern bool SetProcessDpiAwarenessContext(IntPtr how);
  [DllImport("user32")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32")] static extern bool ShowWindow(IntPtr h, int how);
  [DllImport("user32")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32")] static extern bool GetWindowRect(IntPtr h, out Box r);
  [DllImport("user32")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32")] static extern bool EnumWindows(Each each, IntPtr l);
  [DllImport("user32", CharSet = CharSet.Unicode)] static extern int GetWindowTextW(IntPtr h, StringBuilder s, int n);
  [DllImport("user32", CharSet = CharSet.Unicode)] static extern int GetClassNameW(IntPtr h, StringBuilder s, int n);
  [DllImport("user32")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32")] static extern bool EnumChildWindows(IntPtr h, Each each, IntPtr l);
  [DllImport("user32")] static extern bool AttachThreadInput(uint a, uint b, bool on);
  [DllImport("user32")] static extern IntPtr SetFocus(IntPtr h);
  [DllImport("kernel32")] static extern uint GetCurrentThreadId();
  [DllImport("ntdll")] static extern int NtSuspendProcess(IntPtr process);
  [DllImport("ntdll")] static extern int NtResumeProcess(IntPtr process);
  [DllImport("kernel32")] static extern bool DebugActiveProcess(int pid);
  [DllImport("kernel32")] static extern bool WaitForDebugEvent(byte[] it, int ms);
  [DllImport("kernel32")] static extern bool ContinueDebugEvent(int pid, int thread, int how);
  [DllImport("user32")] static extern void mouse_event(uint what, int x, int y, int data, IntPtr extra);
  [DllImport("user32", CharSet = CharSet.Unicode)] static extern int ChangeDisplaySettingsW(ref Mode m, int flags);
  [DllImport("user32", CharSet = CharSet.Unicode)] static extern bool EnumDisplaySettingsW(string device, int n, ref Mode m);
  [DllImport("user32")] static extern bool SystemParametersInfoW(int what, int n, IntPtr p, int how);
  [DllImport("user32")] static extern bool SystemParametersInfoW(int what, int n, ref int value, int how);
  [DllImport("user32")] static extern bool RegisterHotKey(IntPtr h, int id, uint mods, uint key);
  [DllImport("user32")] static extern bool UnregisterHotKey(IntPtr h, int id);
  [DllImport("user32")] static extern IntPtr GetKeyboardLayout(uint thread);
  [DllImport("user32")] static extern void keybd_event(byte key, byte scan, uint flags, IntPtr extra);
  [DllImport("user32")] static extern uint MapVirtualKeyW(uint key, uint how);
  // Down in this order and up again in the other, with the codes of a real keyboard. only: "down" or "up"
  static void Press(string[] names, string only) {
    Action<string, uint> one = (name, up) => { var k = (byte)(name == "lalt" ? 0xA4 : name == "shift" ? 0xA0 : name == "ctrl" ? 0xA2 : name == "win" ? 0x5B : name == "enter" ? 13 : name == "esc" ? 27 : name == "left" ? 37 : name == "up" ? 38 : name == "right" ? 39 : name == "down" ? 40 : char.ToUpperInvariant(name[0])); keybd_event(k, (byte)MapVirtualKeyW(k, 0), up | (k >= 37 && k <= 40 ? 1u : 0), IntPtr.Zero); Thread.Sleep(40); };
    if (only != "up") foreach (var n in names) one(n, 0); if (only != "down") foreach (var n in names.Reverse()) one(n, 2);
  }

  // Alt+Shift+Z held down, as the keyboard repeats it
  static void Hold(int times) {
    keybd_event(0xA4, 0x38, 0, IntPtr.Zero); keybd_event(0xA0, 0x2A, 0, IntPtr.Zero); for (var i = 0; i < times; i++) { keybd_event(0x5A, 0x2C, 0, IntPtr.Zero); Thread.Sleep(i == 0 ? 300 : 35); }
    keybd_event(0x5A, 0x2C, 2, IntPtr.Zero); keybd_event(0xA0, 0x2A, 2, IntPtr.Zero); keybd_event(0xA4, 0x38, 2, IntPtr.Zero);
  }

  static string Title(IntPtr h) { var s = new StringBuilder(512); GetWindowTextW(h, s, 512); return s.ToString(); }
  static string Class(IntPtr h) { var s = new StringBuilder(128); GetClassNameW(h, s, 128); return s.ToString(); }
  static List<IntPtr> Windows() { var all = new List<IntPtr>(); EnumWindows((h, l) => { if (IsWindowVisible(h)) all.Add(h); return true; }, IntPtr.Zero); return all; }
  static Map About(IntPtr h) { uint pid; GetWindowThreadProcessId(h, out pid); Box r; GetWindowRect(h, out r); return new Map { { "window", h.ToInt64() }, { "title", Title(h) }, { "class", Class(h) }, { "pid", pid }, { "minimized", IsIconic(h) }, { "at", new[] { r.left, r.top, r.right - r.left, r.bottom - r.top } } }; }
  const string TERMINAL = "CASCADIA_HOSTING_WINDOW_CLASS";

  static PropertyCondition Is(AutomationProperty p, object v) { return new PropertyCondition(p, v); }
  static AutomationElementCollection All(AutomationElement e, ControlType t) { return e.FindAll(TreeScope.Descendants, Is(AutomationElement.ControlTypeProperty, t)); }

  static IntPtr PanelWindow() { return Windows().FirstOrDefault(w => Title(w) == "Fiindz" && Class(w).StartsWith("HwndWrapper")); }
  // Takes the keyboard for the page beside the list, as a page that loads does now and then. → whether Windows let it
  static bool Grab() {
    var page = IntPtr.Zero; EnumChildWindows(PanelWindow(), (c, l) => { if (Class(c) == "Chrome_WidgetWin_1") page = c; return true; }, IntPtr.Zero); if (page == IntPtr.Zero) throw new Exception("there is no page");
    uint pid, there = GetWindowThreadProcessId(page, out pid), here = GetCurrentThreadId(); if (!AttachThreadInput(here, there, true)) throw new Exception("no way to its thread");
    var got = SetFocus(page) != IntPtr.Zero; AttachThreadInput(here, there, false); return got; // it answers with who had it before
  }
  // Ctrl+B, which does nothing in the panel, while the panel hangs. Ctrl is up again by the time it hears of B, and Windows joins its keyboard with ours
  // meanwhile, as it does when a page gets its window in there. That makes it forget that Ctrl was held
  static void Late() {
    uint pid, there = GetWindowThreadProcessId(PanelWindow(), out pid), here = GetCurrentThreadId(); var panel = System.Diagnostics.Process.GetProcessById((int)pid); var ok = false;
    Press(new[] { "ctrl" }, "down"); Thread.Sleep(80); NtSuspendProcess(panel.Handle);
    try { Press(new[] { "b" }, null); Press(new[] { "ctrl" }, "up"); ok = AttachThreadInput(here, there, true); AttachThreadInput(here, there, false); } finally { NtResumeProcess(panel.Handle); }
    Thread.Sleep(200); if (!ok) throw new Exception("no way to its thread");
  }
  static object Panel() {
    var h = PanelWindow(); if (h == IntPtr.Zero) return null;
    var e = AutomationElement.FromHandle(h); var said = About(h); var named = new Map(); var keys = new List<string>(); var lines = new List<string>(); // lines: of the page beside the list. What it says about a key is none of the keys below it
    foreach (AutomationElement t in All(e, ControlType.Text)) { var id = t.Current.AutomationId; if (t.Current.FrameworkId == "Chrome") lines.Add(t.Current.Name); else if (id != "") named[id] = t.Current.IsOffscreen ? "" : t.Current.Name; else if (!t.Current.IsOffscreen) keys.Add(t.Current.Name); }
    var field = All(e, ControlType.Edit)[0];
    said["text"] = ((ValuePattern)field.GetCurrentPattern(ValuePattern.Pattern)).Current.Value; said["typing"] = field.Current.HasKeyboardFocus;
    var buttons = All(e, ControlType.Button).Cast<AutomationElement>().ToList(); said["list"] = buttons.Where(b => b.Current.ItemStatus == "shown").Select(b => b.Current.Name).FirstOrDefault(); said["lists"] = buttons.Select(b => b.Current.Name).ToArray();
    // what the page beside the list says; the points of a list on it are list items as well, without an id
    var page = e.FindFirst(TreeScope.Descendants, Is(AutomationElement.ControlTypeProperty, ControlType.Document)); object words; said["page"] = page != null && page.TryGetCurrentPattern(TextPattern.Pattern, out words) ? ((TextPattern)words).DocumentRange.GetText(-1) : null;
    if (page != null && !page.Current.BoundingRectangle.IsEmpty) { var r = page.Current.BoundingRectangle; said["pageat"] = new[] { (int)r.X, (int)r.Y, (int)r.Width, (int)r.Height }; }
    said["rows"] = All(e, ControlType.ListItem).Cast<AutomationElement>().Where(r => r.Current.AutomationId != "").Select(r => { var b = r.Current.BoundingRectangle; return new Map { { "id", r.Current.AutomationId }, { "name", r.Current.Name }, { "status", r.Current.ItemStatus }, { "at", b.IsEmpty ? null : new[] { (int)(b.X + b.Width / 2), (int)(b.Y + b.Height / 2) } } }; }).ToArray();
    said["keys"] = keys; said["lines"] = lines; foreach (var n in named) said[n.Key.ToLowerInvariant()] = n.Value;
    return said;
  }
  static object Terminals(bool text) {
    return Windows().Where(h => Class(h) == TERMINAL).Select(h => {
      var said = About(h); if (IsIconic(h)) return said;
      var e = AutomationElement.FromHandle(h); var tabs = All(e, ControlType.TabItem).Cast<AutomationElement>().ToList();
      said["tabs"] = tabs.Select(t => t.Current.Name).ToArray(); var on = tabs.FindIndex(t => ((SelectionItemPattern)t.GetCurrentPattern(SelectionItemPattern.Pattern)).Current.IsSelected); said["index"] = on; said["tab"] = on < 0 ? null : tabs[on].Current.Name;
      if (text) { var c = e.FindFirst(TreeScope.Descendants, Is(AutomationElement.ClassNameProperty, "TermControl")); if (c != null) said["text"] = string.Join("\n", ((TextPattern)c.GetCurrentPattern(TextPattern.Pattern)).GetVisibleRanges().Select(r => r.GetText(-1))).Replace('\u00a0', ' '); }
      return said;
    }).ToArray();
  }

  // closes tabs the way a mouse does
  static object Drop(string not) {
    foreach (var h in Windows().Where(h => Class(h) == TERMINAL && !IsIconic(h))) for (var i = 0; i < 40; i++) {
      var t = All(AutomationElement.FromHandle(h), ControlType.TabItem).Cast<AutomationElement>().FirstOrDefault(x => !System.Text.RegularExpressions.Regex.IsMatch(x.Current.Name, not)); if (t == null) break;
      var b = t.FindFirst(TreeScope.Descendants, Is(AutomationElement.AutomationIdProperty, "CloseButton")); if (b == null) break;
      ((InvokePattern)b.GetCurrentPattern(InvokePattern.Pattern)).Invoke(); Thread.Sleep(250); if (!Windows().Contains(h)) break;
    }
    return null;
  }

  // another program, with a box for text
  static Form other; static TextBox words;
  // Windows lets a program come to the front only right after some input; 0xE8 is a key that does nothing
  static void Raise(IntPtr h) {
    for (int i = 0, stays = 0; i < 60; i++) { // a tab that was gone to a moment ago can still come before it
      if (GetForegroundWindow() != h) { stays = 0; keybd_event(0xE8, 0, 0, IntPtr.Zero); keybd_event(0xE8, 0, 2, IntPtr.Zero); SetForegroundWindow(h); } else if (++stays == 3) return; Thread.Sleep(60);
    }
    throw new Exception("it did not come to the front, " + Title(GetForegroundWindow()) + " is there");
  }
  static void Other() {
    var there = new ManualResetEvent(false);
    var t = new Thread(() => { other = new Form { Text = "Another program", Width = 700, Height = 420, StartPosition = FormStartPosition.Manual, Left = 100, Top = 120 }; words = new TextBox { Multiline = true, Dock = DockStyle.Fill, Font = new Font("Segoe UI", 14) }; other.Controls.Add(words); other.Shown += (s, e) => there.Set(); Application.Run(other); other = null; }) { IsBackground = true }; t.SetApartmentState(ApartmentState.STA); t.Start(); there.WaitOne(5000);
  }

  static object Do(Map m) {
    var what = (string)m["do"];
    switch (what) {
      case "keys": foreach (string k in (object[])m["keys"]) { SendKeys.SendWait(k); Thread.Sleep(m.ContainsKey("wait") ? (int)m["wait"] : 150); } return null;
      case "press": Press(((object[])m["keys"]).Cast<string>().ToArray(), null); return null;
      case "hold": Hold((int)m["times"]); return null;
      case "front": return About(GetForegroundWindow());
      case "windows": return Windows().Select(About).Where(w => (string)w["title"] != "").ToArray();
      case "panel": for (var i = 0; ; i++) try { return Panel(); } catch (Exception e) { if (i > 8) throw; GC.KeepAlive(e); Thread.Sleep(60); } // it was drawing a new list
      case "notice": { // what says that a letter has come, while the panel is closed
        var h = Windows().FirstOrDefault(w => Title(w) == "Fiindz news"); if (h == IntPtr.Zero) return null;
        var said = About(h); said["text"] = string.Join(" ", All(AutomationElement.FromHandle(h), ControlType.Text).Cast<AutomationElement>().Select(t => t.Current.Name)); return said; }
      case "terminals": return Terminals(m.ContainsKey("text"));
      case "other": if (other == null) Other(); other.Invoke(new Action(() => { words.Text = ""; other.Activate(); })); Raise((IntPtr)other.Invoke(new Func<IntPtr>(() => other.Handle))); return null;
      case "raise": Raise((IntPtr)Convert.ToInt64(m["window"])); return null;
      case "otherText": return other.Invoke(new Func<string>(() => words.Text));
      case "otherGone": if (other != null) other.Invoke(new Action(() => other.Close())); return null;
      case "cling": { // the panel does nothing for so long, and does not go when it is ended meanwhile
        var held = new ManualResetEvent(false); var ok = false;
        new Thread(() => { // Windows lets no thread of a process end before its debugger has heard of that
          ok = DebugActiveProcess(System.Diagnostics.Process.GetProcessesByName("fiindz")[0].Id); held.Set(); Thread.Sleep((int)m["ms"]);
          for (var it = new byte[256]; WaitForDebugEvent(it, 10000) && ContinueDebugEvent(BitConverter.ToInt32(it, 4), BitConverter.ToInt32(it, 8), 0x10002) && it[0] != 5; ) { }
        }) { IsBackground = true }.Start();
        held.WaitOne(); return ok;
      }
      case "hang": // the panel, until it is told to go on
        foreach (var p in System.Diagnostics.Process.GetProcessesByName("fiindz")) try { if (true.Equals(m["on"])) NtSuspendProcess(p.Handle); else NtResumeProcess(p.Handle); } catch (InvalidOperationException) { } // one that a command used, and that has just ended
        return null;
      case "drop": return Drop((string)m["not"]);
      case "show": ShowWindow((IntPtr)Convert.ToInt64(m["window"]), (int)m["how"]); return null; // 3 maximized, 6 minimized, 9 as before
      case "click": { var at = (object[])m["at"]; SetCursorPos((int)at[0], (int)at[1]); Thread.Sleep(50); if (m.ContainsKey("wheel")) mouse_event(0x800, 0, 0, (int)m["wheel"], IntPtr.Zero); else { mouse_event(2, 0, 0, 0, IntPtr.Zero); mouse_event(4, 0, 0, 0, IntPtr.Zero); } return null; }
      case "grab": return Grab();
      case "late": Late(); return null;
      case "routing": { // where the wheel goes: 0 to the window with the keyboard, 2 to the one under the mouse. → how it was
        var was = 0; SystemParametersInfoW(0x201C, 0, ref was, 0); if (!SystemParametersInfoW(0x201D, 0, (IntPtr)(int)m["to"], 0)) throw new Exception("not changed"); return was;
      }
      case "clipboard": { if (m.ContainsKey("text")) { Clipboard.SetText((string)m["text"]); return null; } return Clipboard.GetText(); }
      case "picture": {
        var s = SystemInformation.VirtualScreen; var a = m.ContainsKey("at") ? ((object[])m["at"]).Cast<int>().ToArray() : new[] { s.Left, s.Top, s.Width, s.Height };
        using (var b = new Bitmap(a[2], a[3])) { using (var g = Graphics.FromImage(b)) g.CopyFromScreen(a[0], a[1], 0, 0, b.Size); b.Save((string)m["file"], ImageFormat.Png); } return null;
      }
      case "flash": { // the lightest this part of the screen gets in the second after a key, from 0 for black to 255 for white
        var a = ((object[])m["at"]).Cast<int>().ToArray(); var most = 0; SendKeys.SendWait((string)m["key"]);
        using (var b = new Bitmap(a[2], a[3])) using (var g = Graphics.FromImage(b)) for (var end = DateTime.UtcNow.AddSeconds(1); DateTime.UtcNow < end; ) {
          g.CopyFromScreen(a[0], a[1], 0, 0, b.Size); var sum = 0; for (var x = 0; x < 20; x++) for (var y = 0; y < 20; y++) { var c = b.GetPixel(x * a[2] / 20, y * a[3] / 20); sum += (c.R + c.G + c.B) / 3; } most = Math.Max(most, sum / 400);
        }
        return most;
      }
      case "screen": { // the largest one up to this width
        var best = new Mode(); for (var i = 0; ; i++) { var t = new Mode { size = (short)Marshal.SizeOf(typeof(Mode)) }; if (!EnumDisplaySettingsW(null, i, ref t)) break; if (t.width <= (int)m["width"] && t.width > best.width || t.width == best.width && t.height > best.height && t.height <= t.width * 5 / 8) best = t; }
        if (best.width > 0) ChangeDisplaySettingsW(ref best, 0); Thread.Sleep(500); return new[] { Screen.PrimaryScreen.Bounds.Width, Screen.PrimaryScreen.Bounds.Height };
      }
      case "scale": SystemParametersInfoW(0x9F, (int)m["steps"], IntPtr.Zero, 1); return null; // steps from the size Windows recommends
      case "take": return RegisterHotKey(IntPtr.Zero, 7, (uint)(int)m["mods"], (uint)(int)m["key"]); // as another program would
      case "free": return UnregisterHotKey(IntPtr.Zero, 7);
      case "layout": { uint pid; return GetKeyboardLayout(GetWindowThreadProcessId(GetForegroundWindow(), out pid)).ToInt64() & 0xFFFFFFFF; }
      default: throw new Exception("what is " + what + "?");
    }
  }
  [STAThread] static void Main() {
    SetProcessDpiAwarenessContext((IntPtr)(-4)); var json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
    var input = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false)); var output = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)) { AutoFlush = true };
    for (string line; (line = input.ReadLine()) != null; ) {
      object said; try { said = new Map { { "ok", Do((Map)json.DeserializeObject(line)) } }; } catch (Exception e) { said = new Map { { "error", e.GetType().Name + " " + e.Message } }; }
      output.WriteLine(json.Serialize(said));
    }
  }
}
