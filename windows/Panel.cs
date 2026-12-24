// Fiindz Panel for Windows: a key, in any program, opens a search box over Windows Terminal.
// ← and → switch between the open tabs, the past Claude Code sessions, the codebases, the groups (windows), the frames and the
// claude.ai artifacts. Enter goes to the tab, continues the session in a new tab, opens a new tab in the codebase's
// folder, shows that window and minimizes the others, opens the artifact in the browser, or goes into the frame in a new
// tab. The highlighted artifact or frame is shown beside the list, from a page fiindz keeps (Pages.cs).
// It only draws and takes keys. Listing, ranking, switching and resuming is `fiindz tty --serve` (bin/fiindz.mjs),
// started when the panel opens and ended when it closes. It does what panel/Panel.swift does on a Mac, and a change in one
// belongs in the other.
//
// The same program is the helper (Helper.cs). While the panel runs, it answers those commands too, on a named pipe whose
// name is in pipe.txt: what it needs is loaded already, so a list takes a tenth of the time.
namespace Fiindz {
  using System;
  using System.Collections.Concurrent;
  using System.Collections.Generic;
  using System.ComponentModel;
  using System.Diagnostics;
  using System.Globalization;
  using System.IO;
  using System.IO.Pipes;
  using System.Linq;
  using System.Runtime.InteropServices;
  using System.Security.AccessControl;
  using System.Security.Principal;
  using System.Text;
  using System.Threading;
  using System.Web.Script.Serialization;
  using System.Windows;
  using System.Windows.Controls;
  using System.Windows.Documents;
  using System.Windows.Input;
  using System.Windows.Interop;
  using System.Windows.Markup;
  using System.Windows.Media;
  using System.Windows.Threading;
  using Microsoft.Win32;
  using Map = System.Collections.Generic.Dictionary<string, object>;

  // ───────────────────────── fiindz tty --serve ─────────────────────────

  enum Mode { tabs, past, code, groups, frames, server, inbox, artifacts }
  // What a new session will start from; from any list, kept while the list and the search change.
  sealed class Pick { public string id, title; public Mode mode; public bool group; }
  // The artifact or the frame beside the list. dir: the folder of its page, null while there is none. title: when it is not that of the row
  sealed class Page { public string id, state, dir, note, title; public double rev; }

  // The session that made an artifact. blocked: why it cannot go on
  public sealed class Maker { public string title, blocked; public bool open; }

  // One line of a list: what it says, and how it is drawn now.
  public sealed class Row : INotifyPropertyChanged {
    public string id, title, folder, used, now;
    public bool here, top, fits; // top: one of the five best matches; fits: is about what was searched
    public double? match;
    public string blocked; // why this one cannot be opened
    public bool live; // a codebase with a dev server running
    public string link; // an artifact's address
    public Maker from; // the session that made this artifact
    public bool group; // a group of artifacts, not one artifact
    public bool open; // a past session that is still open somewhere
    public bool session; // Claude was asked something in it, so it is kept in the past sessions
    public string kind; public bool mine; // in the frames: "back" to where you were, a "letter", or a "frame", your own or that of someone else
    public string does; public bool stays, asks; // in the list of the server: what Enter does, whether it does it here, without a tab, and whether it shows first what that opens
    public string away, means; // what Ctrl+Backspace does there, and what that means
    public string list; // it leads to this list

    public int number; public bool on, ranked, found, marked, picked, asked; public string working, leaving;
    public event Action Changed = delegate { }; public event PropertyChangedEventHandler PropertyChanged = delegate { };
    string drawn;
    internal void Draw() { var now = string.Join("|", number, on, ranked, found, marked, picked, asked, working, leaving); if (now == drawn) return; drawn = now; Changed(); PropertyChanged(this, new PropertyChangedEventArgs("")); }
    // for a screen reader
    public string Id { get { return id; } }
    public string Spoken { get { return title + ", " + (here ? "this tab" : folder) + ", " + now + ", " + Right; } }
    public string Status { get { return string.Join(" ", new[] { on ? "highlighted" : null, marked ? "marked" : null, picked ? "picked" : null, asked ? "to remove" : null }.Where(s => s != null)); } }
    public string Right { get { return leaving ?? (working != null ? "working " + working : used); } }
  }

  // What is shown in the middle of the panel, and done only after a yes. sure: what the yes is a yes to
  sealed class Asking { public string id, title, does, sure; public List<Map> blocks; public DateTime at; }

  sealed class Service {
    readonly Process process; readonly Stream input; bool ended;
    public Service(string node, string script, Action<Map> reply, Action end) {
      var ui = Dispatcher.CurrentDispatcher; var json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
      var start = new ProcessStartInfo(node, "\"" + script + "\" tty --serve") { UseShellExecute = false, CreateNoWindow = true, RedirectStandardInput = true, RedirectStandardOutput = true, StandardOutputEncoding = new UTF8Encoding(false), WorkingDirectory = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile) };
      start.EnvironmentVariables["FIINDZ_PANEL_HAS"] = "inbox,server"; // so the letters are not among the frames, and the server is
      process = Process.Start(start); input = process.StandardInput.BaseStream; input.WriteByte(10); input.Flush(); // .NET may start with a byte order mark: it gets a line of its own
      new Thread(() => {
        for (string line; (line = process.StandardOutput.ReadLine()) != null; ) {
          Map said; try { said = json.DeserializeObject(line) as Map; } catch (Exception) { continue; }
          if (said != null) ui.BeginInvoke(reply, said);
        }
        ended = true; ui.BeginInvoke(end);
      }) { IsBackground = true }.Start();
    }
    public void Send(object message) { // on a thread of its own: it waits while the other side is busy
      var line = Encoding.UTF8.GetBytes(Json.Of(message) + "\n");
      lock (process) { last = last.ContinueWith(_ => { try { input.Write(line, 0, line.Length); input.Flush(); } catch (Exception) { } }); }
    }
    System.Threading.Tasks.Task last = System.Threading.Tasks.Task.FromResult(0);
    // It ends by itself when there is no more to read, after what was confirmed is done.
    public void Stop() { lock (process) last = last.ContinueWith(_ => { try { input.Close(); } catch (Exception) { } if (!ended && !process.WaitForExit(600000)) try { process.Kill(); } catch (Exception) { } }); }
    public void StopIn(int seconds) { var t = new DispatcherTimer { Interval = TimeSpan.FromSeconds(seconds) }; t.Tick += (s, e) => { t.Stop(); Stop(); }; t.Start(); }
  }

  // ───────────────────────── state ─────────────────────────

  sealed class Search {
    public string text = "", selected, group, workingNote = "", note = "", problem = "", about = ""; // about: in the place of the page, what this list is for as long as nothing is in it; group: the group of artifacts on screen; null: all of them
    public List<Row> rows = new List<Row>(); public Page page; public bool busy, ranked; public Mode mode = Mode.tabs;
    public bool Wide { get { return mode == Mode.artifacts || Ours; } } // with a page beside the list
    public bool Ours { get { return mode == Mode.frames || Says; } } // and that page is made by fiindz
    public bool Says { get { return mode == Mode.server || mode == Mode.inbox; } } // each row says itself what its keys do
    public Mode Above { get { return mode == Mode.server ? Mode.frames : mode; } } // the server is in the frames: a row there leads to it, and Esc back
    public int news, joined, letters; // frames from others that nobody has looked at yet, people, and what they wrote
    public List<string> marked = new List<string>(); // tabs to move into their own window, or artifacts to group; kept while the search changes
    public List<string> asked = new List<string>(); // picked to close or delete (red); kept while the highlight moves and the search changes
    public List<Pick> scope = new List<Pick>();
    public string title; // the name of a group, while it is typed; null: what is typed is a search
    public string Shown { get { return title ?? text; } } // in the box
    public Asking asking;
    public string hotkey;
    readonly HashSet<string> removing = new HashSet<string>(); // on its way out
    Map working = new Map(); // tab → how long Claude has been working there
    readonly Dictionary<string, Row> seen = new Dictionary<string, Row>(); // every row of this list so far: what was picked can be off the screen by now
    public Action close, reopen, resize, changed; public Action<bool> hold; public Func<Action<Map>, Action, Service> serve;

    Service service;
    int query;           // the newest question; older answers are ignored
    bool moved;          // the highlight was placed by hand, so a late answer must not take it away
    bool goWhenReady, markWhenReady;
    string wanted;       // the row to begin with, when it is there
    bool leaving;
    public DateTime coming; // until then what was chosen last can bring its window to the front
    bool traced;         // the sessions have been read, so an artifact without one was not made on this computer
    bool sharedToo;      // the question said that other people can open the artifact
    bool armed;          // Enter does it at once; after a new search it asks again first, because there Enter usually opens something
    string name = "";    // the search the first tab was marked with
    int opened;

    static void Beep() { System.Media.SystemSounds.Beep.Play(); }
    static string Str(Map m, string key) { object v; return m.TryGetValue(key, out v) ? v as string : null; }
    static bool Yes(Map m, string key) { object v; return m.TryGetValue(key, out v) && true.Equals(v); }
    static double? Number(Map m, string key) { object v; return m.TryGetValue(key, out v) && v != null ? Convert.ToDouble(v, CultureInfo.InvariantCulture) : (double?)null; }
    static List<string> Strings(Map m, string key) { object v; return m.TryGetValue(key, out v) && v is object[] ? ((object[])v).OfType<string>().ToList() : null; }
    static Maker From(Map m) { object v; var f = m.TryGetValue("from", out v) ? v as Map : null; return f == null ? null : new Maker { title = Str(f, "title"), open = Yes(f, "open"), blocked = Str(f, "blocked") }; }
    static bool Any(Map m, string key) { object v; return m.TryGetValue(key, out v) && v != null; }

    public void Open() {
      text = ""; query = 0; moved = goWhenReady = markWhenReady = leaving = traced = ranked = false; marked.Clear(); seen.Clear(); problem = ""; asked.Clear(); removing.Clear(); scope.Clear(); asking = null; title = null; // until the new list is there nothing can be closed: what is on the screen is the one of the last time
      if (mode != Mode.tabs) { mode = Mode.tabs; rows = new List<Row>(); }
      group = null; page = null; working = new Map(); workingNote = "";
      busy = true; note = "reading the open tabs…";
      selected = rows.Count > 0 ? rows[0].id : null;
      var mine = ++opened; // a service from an earlier opening may still be finishing; it must not speak for this one
      try {
        service = serve(r => {
          if (opened == mine) { Received(r); changed(); return; }
          var said = Str(r, "type"); if (said == "went") coming = DateTime.UtcNow.AddSeconds(1); else if (said == "gone") { coming = DateTime.MinValue; problem = Str(r, "note") ?? "that tab has been closed"; changed(); }
        }, () => {
          if (opened != mine || !busy || leaving) return;
          busy = false; if (note.EndsWith("…")) note = "fiindz stopped; press " + hotkey + " twice to try again"; changed();
        });
      } catch (Exception) { service = null; busy = false; note = "cannot start fiindz; run: fiindz --panel on"; }
      changed();
    }
    public void End() { if (service != null) service.Stop(); service = null; page = null; title = null; if (text != "") { rows = new List<Row>(); ranked = false; } }

    void Select(string id) { if (id == selected) return; selected = id; if (Wide && id != null && service != null) service.Send(new Map { { "preview", id }, { "mode", mode.ToString() } }); }

    public void Typed(string value) {
      if (value == Shown) return;
      if (title != null) { title = value; problem = ""; changed(); return; }
      var wasNumber = RowNumber != 0;
      text = value; goWhenReady = markWhenReady = armed = false; problem = ""; asking = null;
      if (RowNumber != 0) { Select(rows[RowNumber - 1].id); moved = true; changed(); return; } // "2" picks row 2 of the list on screen
      if (value == "" && wasNumber && query == 0) { changed(); return; }
      Ask(false); changed();
    }
    // A bare number means a row only while no other search has been typed.
    int RowNumber { get { int n; return !ranked && int.TryParse(text, NumberStyles.None, CultureInfo.InvariantCulture, out n) && n >= 1 && n <= rows.Count ? n : 0; } }
    string Searched { get { return RowNumber == 0 ? text.Trim() : ""; } }
    // What the marked tabs will be called as a group: always a search. Empty: they only move, and are no group.
    public string GroupName { get { return marked.Count == 0 || name == "" ? Searched : name; } }
    public void Step(int by) { var next = ((int)Above + by + 8) % 8; if (next == (int)Mode.server) next += by; Show((Mode)next); }
    // The words stay, so the same search runs on the other list.
    public void Show(Mode next, string row = null) {
      wanted = row; if (next == mode || leaving) return;
      Keep(); seen.Clear(); asking = null; title = null;
      var was = Wide;
      mode = next; rows = new List<Row>(); selected = null; page = null; about = ""; group = null; ranked = goWhenReady = markWhenReady = false; marked.Clear(); problem = "";
      Ask(false);
      if (text == "") note = new[] { "reading the open tabs…", "reading past sessions…", "reading the codebases…", "reading the groups…", "reading the frames…", "asking the server…", "reading what came…", "asking claude.ai for your artifacts…" }[(int)next];
      if (Wide != was) resize();
      changed();
    }
    void Ask(bool now) {
      if (!now) { query++; moved = false; }
      busy = true; note = text.Trim() == "" ? "" : "searching…";
      if (service != null) service.Send(new Map { { "id", query }, { "q", text }, { "now", now }, { "mode", mode.ToString() }, { "in", group ?? "" } });
    }

    void Received(Map r) {
      switch (Str(r, "type")) {
        case "gone": var was = mode; leaving = false; coming = DateTime.MinValue; Beep(); reopen(); if (was == Mode.frames || was == Mode.server || was == Mode.inbox) Show(was); problem = Str(r, "note") ?? "that tab has been closed"; break;
        case "went": coming = DateTime.UtcNow.AddSeconds(1); if (service != null) service.Stop(); break;
        case "grouped": ShowGroup(Str(r, "group")); break;
        case "done": problem = ""; note = Str(r, "note") ?? ""; break;
        case "asks": {
          object all; if (Str(r, "page") != selected || mode != Mode.server || Str(r, "sure") == null || !r.TryGetValue("blocks", out all) || !(all is object[])) return;
          problem = ""; asking = new Asking { id = selected, title = Str(r, "title") ?? "", does = Str(r, "does") ?? "go on", sure = Str(r, "sure"), blocks = ((object[])all).OfType<Map>().ToList(), at = DateTime.UtcNow };
          break;
        }
        case "failed": problem = Str(r, "note") ?? "that did not work"; Beep(); break;
        case "removed": {
          var gone = Strings(r, "ids") ?? new List<string>(); var left = Strings(r, "left") ?? new List<string>(); var ask = Strings(r, "ask");
          removing.ExceptWith(gone); removing.ExceptWith(left); if (removing.Count == 0) hold(false);
          marked.RemoveAll(gone.Contains); asked.RemoveAll(gone.Contains);
          var at = rows.FindIndex(x => x.id == selected);
          if (at >= 0 && gone.Contains(rows[at].id)) { // on to the next one that stays
            var next = rows.Skip(at).Concat(rows.Take(at).Reverse()).FirstOrDefault(x => !gone.Contains(x.id)); Select(next == null ? null : next.id); moved = true;
          }
          rows = rows.Where(x => !gone.Contains(x.id)).ToList();
          if (Str(r, "note") != null) note = Str(r, "note");
          if (Str(r, "why") != null) { problem = Str(r, "why"); Beep(); }
          if (ask != null && mode == Mode.artifacts && asked.Count == 0) { asked = ask; sharedToo = armed = true; }
          break;
        }
        case "page": if (Str(r, "page") == selected && selected != null) page = new Page { id = selected, state = Str(r, "state") ?? "none", dir = Str(r, "dir"), rev = Number(r, "rev") ?? 0, note = Str(r, "note") ?? "", title = Str(r, "title") }; break;
        case "news": news = (int)(Number(r, "count") ?? 0); joined = (int)(Number(r, "server") ?? 0); letters = (int)(Number(r, "inbox") ?? 0); break;
        case "working": {
          object tabs; working = r.TryGetValue("tabs", out tabs) && tabs is Map ? (Map)tabs : new Map();
          double n = Number(r, "total") ?? 0, outside = Number(r, "outside") ?? 0;
          workingNote = n == 0 ? "" : n + " working" + (outside > 0 ? " (" + outside + " not in Windows Terminal)" : "");
          break;
        }
        case "error": busy = false; note = Str(r, "note") ?? "fiindz failed"; break;
        case "rows": {
          object list; if (Number(r, "id") != query || !r.TryGetValue("rows", out list) || !(list is object[])) return;
          var fresh = ((object[])list).OfType<Map>().Select(m => new Row {
            id = Str(m, "id"), title = Str(m, "title") ?? "", folder = Str(m, "folder") ?? "", used = Str(m, "used") ?? "", now = Str(m, "now") ?? "", here = Yes(m, "here"), top = Yes(m, "top"), fits = Yes(m, "fits"), match = Number(m, "match"),
            blocked = Str(m, "blocked"), from = From(m), live = Yes(m, "live"), link = Str(m, "link"), group = Yes(m, "group"), open = Yes(m, "open"), session = Yes(m, "session"), kind = Str(m, "kind"), does = Str(m, "does"), stays = Yes(m, "stays"), asks = Yes(m, "asks"), away = Str(m, "away"), means = Str(m, "means"), list = Str(m, "list"), mine = Yes(m, "mine"),
          }).ToList();
          var final = !Any(r, "final") || Yes(r, "final");
          if (!final && !fresh.Any(x => x.top)) return; // nothing matched yet: keep what is on screen until the answer
          rows = fresh; foreach (var x in fresh) seen[x.id] = x;
          ranked = Yes(r, "ranked"); traced |= Yes(r, "traced"); about = fresh.Count == 0 ? Str(r, "about") ?? "" : "";
          if (!(moved && fresh.Any(x => x.id == selected))) { var first = fresh.FirstOrDefault(x => x.id == wanted) ?? fresh.FirstOrDefault(x => x.list == null || x.top) ?? fresh.FirstOrDefault(); Select(first == null ? null : first.id); moved = false; }
          wanted = null;
          if (!final) return;
          busy = false;
          note = Str(r, "note") ?? (Yes(r, "weak") ? "nothing matches well; these are the closest" : fresh.Count == 0 && text != "" ? "no tab mentions this" : Any(r, "count") ? Number(r, "count") == 1 ? "1 tab open" : Number(r, "count") + " tabs open" : "");
          if (markWhenReady) { markWhenReady = false; MarkMatches(); }
          if (goWhenReady) {
            goWhenReady = false;
            // Enter was pressed before the answer came: go only when it is clear which tab is meant
            double top = fresh.Count > 0 ? fresh[0].match ?? 0 : 0, next = fresh.Count > 1 ? fresh[1].match ?? 0 : 0; var hit = fresh.Count > 0 && fresh[0].top;
            if (ranked && !Yes(r, "weak") && top >= 0.6 && top - next >= 0.3 || hit && Yes(r, "plain") && (mode == Mode.tabs || mode == Mode.groups)) Go(fresh[0]);
            else if (mode == Mode.past && hit) note = "Enter again continues the highlighted one";
            else if ((mode == Mode.code || Wide) && hit) note = "Enter again opens the highlighted one";
          }
          break;
        }
      }
    }

    int At { get { return rows.FindIndex(r => r.id == selected); } }
    bool Last { get { return rows.Count > 0 && rows[rows.Count - 1].id == selected; } }
    void To(int i) { Select(rows[i].id); moved = true; goWhenReady = false; }
    public void Move(int step) { if (rows.Count == 0) return; var at = At; To(((at < 0 ? step > 0 ? -1 : 0 : at) + step + rows.Count) % rows.Count); changed(); }
    public void MovePage(int step) { if (rows.Count == 0) return; To(Math.Min(Math.Max(Math.Max(At, 0) + step * 6, 0), rows.Count - 1)); changed(); } // one screenful, stopping at the ends
    // Tab marks the highlighted tab and moves on; once something is picked to delete it picks more of that
    public void Mark() {
      if (title != null) { Beep(); return; }
      if (asked.Count > 0) { Remove(); if (!Last) Move(1); return; }
      if (scope.Count > 0) { PickUp(); if (!Last) Move(1); return; }
      var row = Highlighted;
      if (row == null || (mode != Mode.tabs && mode != Mode.past && mode != Mode.artifacts && row.kind != "frame") || row.group || removing.Contains(row.id)) { Beep(); return; }
      problem = ""; goWhenReady = false;
      if (marked.Count == 0 || name == "") name = Searched;
      if (!marked.Remove(row.id)) marked.Add(row.id);
      if (!Last) Move(1); else changed();
    }
    void MarkMatches() {
      var fits = rows.Where(r => r.fits).Select(r => r.id).ToList(); var row = Highlighted;
      name = Searched;
      marked = fits.Count > 0 ? fits : row == null || row.group ? new List<string>() : new List<string> { row.id };
      if (marked.Count == 0) problem = "nothing here to mark";
    }
    public Row Highlighted { get { return rows.FirstOrDefault(r => r.id == selected); } }
    // One group of artifacts, or all of them again with the group just left highlighted.
    void ShowGroup(string next) {
      var left = group;
      group = next; text = ""; marked.Clear(); problem = ""; page = null; asked.Clear();
      Ask(false);
      if (next == null && left != null) { selected = "group:" + left; moved = true; } else selected = null;
    }
    // Ctrl+S puts the highlighted row, or the marked ones, in the scope of a new session, or takes it out again. It works in
    // every list and a group counts as all that is in it; Enter then starts Claude with them.
    public void PickUp() {
      var ids = marked.Count == 0 ? selected == null ? new List<string>() : new List<string> { selected } : marked.ToList(); var found = ids.Where(seen.ContainsKey).Select(i => seen[i]).ToList();
      if (leaving || asked.Count > 0 || found.Count == 0 || removing.Overlaps(ids) || Ours) { Beep(); return; }
      problem = ""; goWhenReady = markWhenReady = false; marked.Clear();
      foreach (var row in found) if (scope.RemoveAll(p => p.id == row.id && p.mode == mode) == 0) scope.Add(new Pick { id = row.id, mode = mode, title = row.title, group = row.group || mode == Mode.groups });
      changed();
    }
    // The open tabs among them: they can also be closed, or grouped. Only those of this list as it is now
    public List<string> PickedTabs { get { return mode == Mode.tabs ? scope.Where(p => p.mode == Mode.tabs && seen.ContainsKey(p.id)).Select(p => p.id).ToList() : new List<string>(); } }
    // "1 artifact, 1 codebase, 2 sessions"
    public string ScopeNote { get {
      Func<string, Func<Pick, bool>, string> of = (what, which) => { var n = scope.Count(which); return n == 0 ? null : n + " " + what + (n == 1 ? "" : "s"); };
      return string.Join(", ", new[] { of("artifact", p => p.mode == Mode.artifacts && !p.group), of("codebase", p => p.mode == Mode.code), of("session", p => p.mode == Mode.tabs || p.mode == Mode.past), of("group", p => p.group) }.Where(s => s != null));
    } }
    // The service lives on past the close: it still has to switch, open or move something.
    void Leave(Map message, int seconds) { leaving = true; coming = message.ContainsKey("split") ? DateTime.MinValue : DateTime.UtcNow.AddSeconds(seconds); var s = service; service = null; s.Send(message); close(); s.StopIn(seconds); }
    void Start() { if (service == null || leaving) { Beep(); return; } Leave(new Map { { "start", scope.Select(p => new Map { { "id", p.id }, { "mode", p.mode.ToString() } }).ToArray() } }, 20); }
    // Ctrl+Backspace picks the highlighted row to be closed (tabs) or deleted (past sessions, artifacts, a group of artifacts,
    // frames), or lets it go again. The first time it takes the marked rows, or the tabs picked with Ctrl+S, when there are any. What is picked stays picked, so more can
    // be added, also from another search; Enter then does it. Inside a group it takes the artifact out, which needs no question.
    // False: not for this list, delete text as usual.
    public bool Remove() {
      if (title != null || mode != Mode.tabs && mode != Mode.past && !Wide) return false;
      var tabs = PickedTabs; var ids = asked.Count > 0 || marked.Count == 0 && tabs.Count == 0 ? selected == null ? new List<string>() : new List<string> { selected } : marked.Count == 0 ? tabs : marked.ToList(); var picked = ids.Where(seen.ContainsKey).Select(i => seen[i]).ToList();
      Func<string, bool> no = why => { problem = why; Beep(); changed(); return true; };
      if (service == null || leaving || picked.Count == 0 || removing.Overlaps(ids) || picked.Any(r => r.kind == "back" || r.kind == "server" && mode == Mode.frames || r.away == null && Says)) return no("");
      if (scope.Count > 0 && asked.Count == 0 && tabs.Count == 0) return no("Esc first: you are picking what to start from");
      problem = ""; goWhenReady = markWhenReady = false;
      if (mode == Mode.artifacts && group != null) { service.Send(new Map { { "ungroup", ids }, { "name", group } }); changed(); return true; }
      armed = true;
      if (asked.Remove(ids[0])) { marked.Remove(ids[0]); scope.RemoveAll(p => p.mode == mode && p.id == ids[0]); changed(); return true; }
      var open = picked.Count(r => r.open);
      if (open > 0) return no(ids.Count == 1 ? "it is still open; close its tab first" : open + " of them still open; close the tabs first");
      if (asked.Count + ids.Count > 1 && asked.Concat(ids).Any(i => seen.ContainsKey(i) && seen[i].group)) return no("a group is deleted on its own");
      if (Says) asked.Clear(); // each of these is another thing, so one at a time
      asked.AddRange(ids); sharedToo = false; changed();
      return true;
    }
    void Keep() { if (asked.Count > 0) { asked.Clear(); problem = ""; } }
    void Confirmed() {
      var ids = asked.ToList(); asked.Clear(); problem = ""; Row one; seen.TryGetValue(ids[0], out one);
      if (one != null && one.group) { if (service != null) service.Send(new Map { { "dissolve", one.title } }); return; }
      scope.RemoveAll(p => p.mode == mode && ids.Contains(p.id)); // Enter once more must not start Claude with what is on its way out
      removing.UnionWith(ids); if (mode == Mode.tabs) hold(true);
      if (service != null) service.Send(new Map { { "remove", ids }, { "mode", mode.ToString() }, { "shared", sharedToo } });
    }
    public static string Short(string s, int n) { return s.Length > n ? s.Substring(0, n - 1) + "…" : s; }
    // What Enter is about to do, and what that means. Null: nothing is picked to close or delete.
    public string[] Question { get {
      if (asked.Count == 0) return null;
      var n = asked.Count; Row one; seen.TryGetValue(asked[0], out one); var title = "“" + (one == null ? "it" : Short(one.title, 34)) + "”"; var it = n == 1;
      if (mode == Mode.tabs) {
        var still = asked.Count(working.ContainsKey); var kept = asked.Any(i => seen.ContainsKey(i) && seen[i].session);
        return new[] { it ? "close " + title : "close " + n + " tabs", still == 0 ? kept ? "Past sessions can continue " + (it ? "it" : "the Claude ones") : "what runs there stops" : it ? "Claude is still working there" : "Claude is still working in " + still + " of them" };
      }
      if (mode == Mode.past) return new[] { it ? "delete " + title : "delete " + n + " sessions", it ? "it goes to the Recycle Bin" : "they go to the Recycle Bin" };
      if (mode == Mode.frames) return !it ? new[] { "remove these " + n + " from this computer", "sessions and files stay" } : one != null && one.kind == "letter" ? new[] { "remove this letter", "only here" } : new[] { "remove " + title + " from this computer", one != null && one.mine ? "sessions and files stay" : "who made it still has it" };
      if (mode == Mode.inbox) return new[] { "remove this conversation", one == null ? "" : one.means ?? "" };
      if (mode == Mode.server) return new[] { (one == null ? "remove" : one.away) + " " + title, one == null ? "" : one.means ?? "" };
      if (one != null && one.group) return new[] { "delete the group " + title, "its artifacts stay" };
      return new[] { it ? "delete " + title + " for good" : "delete " + n + " artifacts for good", sharedToo ? "for everyone" : it ? "its link stops working" : "their links stop working" };
    } }
    bool AskedGroup { get { return asked.Any(i => seen.ContainsKey(i) && seen[i].group); } }
    // Ctrl+Enter first marks what matches, so that it can be checked; with marks it moves those tabs into their own window, or
    // puts those artifacts in a group. Tabs without a search have no name yet, so it asks for one; those picked with Ctrl+S always,
    // because the search was for each of them
    public void Split() {
      if (title != null) { if (title.Trim() == "") Beep(); else Enter(); return; } // held down it comes again, before there is a name
      if ((mode != Mode.tabs && mode != Mode.past && !Wide) || Says || leaving) { Beep(); return; }
      if (scope.Count > 0 && asked.Count == 0) { if (PickedTabs.Count == 0) PickUp(); else AskForName(); return; }
      if (asked.Count > 0 || mode == Mode.past) { Remove(); return; } // nothing to group here: pick to delete
      problem = "";
      if (mode == Mode.frames) { Compare(); return; }
      if (marked.Count == 0) { if (busy && query > 0 && text != "") { markWhenReady = true; Ask(true); } else MarkMatches(); }
      else if (mode == Mode.artifacts) { if (GroupName == "") problem = "type a name for the group, then Ctrl+Enter"; else if (service != null) service.Send(new Map { { "group", marked.ToList() }, { "name", GroupName } }); }
      else if (GroupName == "") AskForName();
      else if (service == null) Beep();
      else Leave(new Map { { "split", marked.ToList() }, { "name", GroupName } }, 90);
      changed();
    }
    // The box is for the name now. Enter makes the group, or without a name only the window, and Esc gives the search back
    void AskForName() { problem = ""; goWhenReady = false; title = ""; changed(); }
    List<string> ToGroup { get { var tabs = PickedTabs; return tabs.Count == 0 ? marked.ToList() : tabs; } }
    // Ctrl+Enter in the frames: why two of them give two results, beside the list. One can be marked, the other one highlighted.
    void Compare() {
      var row = Highlighted; var two = marked.Count == 1 && row != null && row.kind == "frame" && marked[0] != selected ? new List<string> { marked[0], selected } : marked.ToList();
      if (two.Count != 2) { problem = "mark two frames with Tab, then Ctrl+Enter"; Beep(); } else if (service != null) service.Send(new Map { { "compare", two }, { "beside", selected ?? "" } });
      changed();
    }
    // Ctrl+L shares the highlighted frame, in a new tab: there one says with whom, and sees what goes along.
    public void Share() {
      var row = Highlighted; if (mode != Mode.frames || row == null || row.kind != "frame" || asked.Count > 0 || service == null || leaving) { Beep(); return; }
      if (!row.mine) { problem = "only who made it can share it"; Beep(); changed(); return; }
      Leave(new Map { { "share", row.id } }, 20);
    }
    // Ctrl+M makes a frame of the highlighted session, in a new tab: there one says what belongs to it. In the frames it takes the session
    // in the tab in front.
    public void Make() {
      var row = Highlighted; if ((mode != Mode.tabs && mode != Mode.past && mode != Mode.frames) || asked.Count > 0 || scope.Count > 0 || service == null || leaving) { Beep(); return; }
      if (mode != Mode.frames && (row == null || !row.session)) { problem = "only a Claude session can become a frame"; Beep(); changed(); return; }
      Leave(new Map { { "make", mode == Mode.frames ? "" : row.id }, { "mode", mode.ToString() } }, 20);
    }
    public void Yes() { var yes = asking; if (yes == null) return; asking = null; Leave(new Map { { "go", yes.id }, { "mode", mode.ToString() }, { "sure", yes.sure } }, 20); }
    public void Escape() {
      if (asking != null) { asking = null; changed(); return; }
      if (title != null) { title = null; problem = ""; changed(); return; }
      if (text != "") { Typed(""); return; }
      if (asked.Count > 0) Keep(); else if (scope.Count > 0) { scope.Clear(); problem = ""; } else if (marked.Count > 0) { marked.Clear(); problem = ""; } else if (group != null) ShowGroup(null); else if (Above != mode) Show(Above, "sharing"); else { close(); return; }
      changed();
    }
    public void Enter() {
      if (asking != null) { if ((DateTime.UtcNow - asking.at).TotalSeconds > .35) Yes(); return; } // not with the press that has opened it
      if (title != null) { if (service == null || leaving) { Beep(); return; } Leave(new Map { { "split", ToGroup }, { "name", title.Trim() } }, 90); return; }
      if (armed && asked.Count > 0) Confirmed();
      else if (scope.Count > 0 && asked.Count == 0) Start();
      else if (asked.Count > 0) { armed = true; problem = "Enter again to " + Question[0]; }
      else if (busy && !moved && query > 0 && text != "") { goWhenReady = true; Ask(true); }
      else Go(Highlighted);
      changed();
    }
    // Ctrl+C in the codebases: the folder's path, in the artifacts the link, and for the server its address or your words, ready to paste. False: copy the selected text.
    public bool CopyPath() {
      var row = Highlighted; var what = row == null ? null : mode == Mode.code ? row.id : mode == Mode.artifacts || mode == Mode.server ? row.link : null; if (what == null) return false;
      try { Clipboard.SetDataObject(what, true); } catch (COMException) { problem = "another program holds the clipboard"; Beep(); changed(); return true; }
      close(); return true;
    }
    // A click opens the row, or picks it once something is picked to delete.
    public void Click(Row row) { if (title != null) { Beep(); return; } if (scope.Count > 0 && asked.Count == 0) { Select(row.id); moved = true; PickUp(); } else if (asked.Count == 0) Go(row); else { Select(row.id); moved = true; Remove(); } changed(); }
    public void Go(int index) { if (index < rows.Count) { Go(rows[index]); changed(); } }
    void Go(Row row) {
      if (row == null || service == null || leaving || removing.Contains(row.id)) { Beep(); return; }
      Keep();
      if (row.group) { ShowGroup(row.title); return; }
      Mode next; if (row.list != null && Enum.TryParse(row.list, out next)) { text = ""; Show(next); return; }
      if (row.blocked != null) { note = row.blocked; Beep(); return; }
      if (row.asks) { problem = ""; service.Send(new Map { { "asks", row.id }, { "mode", mode.ToString() } }); return; }
      if (row.stays) { problem = ""; service.Send(new Map { { "act", row.id }, { "mode", mode.ToString() } }); return; }
      Leave(new Map { { "go", row.id }, { "mode", mode.ToString() } }, 20);
    }
    // Ctrl+R goes back to the session that made the highlighted artifact: to its tab, or it goes on in a new one.
    public void GoBack() {
      var row = Highlighted; if (mode != Mode.artifacts || row == null || row.group || service == null || leaving) { Beep(); return; }
      var why = scope.Count > 0 ? "Esc first: you are picking what to start from" : row.from != null ? row.from.blocked : traced ? "no session on this computer made it" : "still reading the sessions, try again";
      if (why != null) { problem = why; Beep(); changed(); return; }
      Keep(); Leave(new Map { { "go", row.id }, { "mode", mode.ToString() }, { "back", true } }, 20);
    }

    // ── what the panel shows ──
    public void Draw() {
      for (var i = 0; i < rows.Count; i++) {
        var r = rows[i]; object since;
        r.number = i + 1; r.on = r.id == selected; r.ranked = ranked; r.found = rows[0].top; r.marked = marked.Contains(r.id); r.picked = scope.Any(p => p.id == r.id && p.mode == mode) && !asked.Contains(r.id); r.asked = asked.Contains(r.id);
        r.working = mode == Mode.tabs && working.TryGetValue(r.id, out since) ? since as string : null; r.leaving = removing.Contains(r.id) ? mode == Mode.tabs ? "closing…" : "deleting…" : null;
        r.Draw();
      }
    }
    public string Hint { get { return title != null ? "What is this group called?" : new[] { "Which tab? Say what it was about", "Which one? Say what it was about", "Which codebase? Name or port", "Which group?", "Which frame? Say what it is for", "Who? Or paste an invitation", "What was it about?", group == null ? "Which artifact?" : "Which one in this group?" }[(int)mode]; } }
    // the keys that do something now: key, what it does, …
    public List<string> Keys { get {
      var k = new List<string>(); Action<string, string> add = (key, does) => { k.Add(key); k.Add(does); };
      var name = GroupName; var m = marked.Count; var count = m > 1 ? " " + m : ""; var row = Highlighted;
      Action start = () => add("Ctrl+S", "start from"), frame = () => { if (row != null && row.session) add("Ctrl+M", "make a frame"); }, common = () => { add("←→", "switch list"); add("Esc", text != "" ? "clear" : group != null ? "all artifacts" : Above != mode ? "all frames" : "close"); };
      if (asking != null) { add("Enter", asking.does); add("Esc", "not now"); add("↑↓", "scroll"); return k; }
      if (title != null) {
        var n = ToGroup.Count; var called = title.Trim();
        add("Enter", called == "" ? "move " + n + " to " + (n == 1 ? "its" : "their") + " own window, without a name" : "group " + n + " as “" + Short(called, 30) + "”"); add("Esc", "back"); return k;
      }
      if (asked.Count > 0) { add("Enter", Question[0]); if (!AskedGroup && !Says) add("Ctrl+Backspace", "select more"); add("Esc", text == "" ? "keep" : "clear search"); return k; }
      if (scope.Count > 0) { add("Enter", "start Claude with " + (scope.Count == 1 ? "this" : "these " + scope.Count)); var tabs = PickedTabs.Count; var these = tabs > 1 ? " " + tabs : ""; if (tabs > 0) { add("Ctrl+Enter", "group" + these); add("Ctrl+Backspace", "close" + these); } add("Ctrl+S", "add or drop"); add("←→", "switch list"); add("Esc", text == "" ? "drop all" : "clear search"); return k; }
      if (rows.Count > 0) switch (mode) {
        case Mode.groups: add("Enter", "show only this group"); start(); break;
        case Mode.code: add("Enter", "open in a new tab"); add("Ctrl+C", "copy path"); start(); break;
        case Mode.past: add("Enter", "continue"); add("Tab", "mark"); add("Ctrl+Backspace", "delete" + count); start(); frame(); break;
        case Mode.artifacts: {
          Action away = () => add("Ctrl+Backspace", group != null ? "take out of “" + Short(group, 30) + "”" : "delete" + count);
          if (m > 0) { add("Ctrl+Enter", name == "" ? "group " + m + ": type a name first" : "group " + m + " as “" + Short(name, 30) + "”"); add("Tab", "mark or unmark"); away(); return k; }
          if (row != null && row.group) { add("Enter", "show the group"); add("Ctrl+Backspace", "delete the group"); start(); if (name != "") add("Ctrl+Enter", "group"); break; }
          add("Enter", "open in the browser"); add("Ctrl+C", "copy link"); add("Ctrl+↓", "scroll"); add("Tab", "mark"); if (name != "") add("Ctrl+Enter", "group"); away(); start(); break;
        }
        case Mode.server: case Mode.inbox:
          if (row == null) break; if (!string.IsNullOrEmpty(row.does)) add("Enter", row.does); if (row.link != null) add("Ctrl+C", row.kind == "you" ? "copy your words" : "copy the address");
          if (row.away != null) add("Ctrl+Backspace", row.away); add("Ctrl+↓", "scroll"); break;
        case Mode.frames: {
          Action away = () => add("Ctrl+Backspace", "remove" + count);
          if (m > 0) { add("Ctrl+Enter", m == 2 ? "compare the two" : m == 1 ? "compare with this one" : "two can be compared"); add("Tab", "mark or unmark"); away(); return k; }
          if (row == null) break; if (row.kind == "back") { add("Enter", "go back"); break; } if (row.kind == "letter") { add("Enter", "read and answer"); away(); break; }
          if (row.kind == "server") { if (!string.IsNullOrEmpty(row.does)) add("Enter", row.does); if (row.list != null) add("Ctrl+M", "new from this tab"); add("Ctrl+↓", "scroll"); break; }
          add("Enter", row.mine ? "go on in it" : "look, then go in"); if (row.mine) add("Ctrl+L", "share"); add("Ctrl+↓", "scroll"); add("Tab", "mark"); away(); add("Ctrl+M", "new from this tab"); break;
        }
        default:
          if (m == 0) { add("Enter", "go"); add("Tab", "mark"); if (name != "") add("Ctrl+Enter", "group"); add("Ctrl+Backspace", "close"); start(); frame(); break; }
          add("Ctrl+Enter", name == "" ? "group" + count : "group " + m + " as “" + Short(name, 30) + "”"); add("Tab", "mark or unmark"); add("Ctrl+Backspace", "close" + count); return k;
      }
      else if (mode == Mode.frames && !busy && text == "") add("Ctrl+M", "new from this tab");
      common();
      return k;
    } }
  }

  // ───────────────────────── drawing ─────────────────────────

  static class Ink {
    public static Brush Of(uint argb) { var b = new SolidColorBrush(Color.FromArgb((byte)(argb >> 24), (byte)(argb >> 16), (byte)(argb >> 8), (byte)argb)); b.Freeze(); return b; }
    public static Brush Of(Brush b, double opacity) { var c = ((SolidColorBrush)b).Color; return Of((uint)(opacity * 255) << 24 | (uint)c.R << 16 | (uint)c.G << 8 | c.B); }
    public static readonly Brush Text = Of(0xFFEBEBEB), Faint = Of(0x80EBEBEB), Key = Of(0xBFEBEBEB), Accent = Of(0xFF7DCFD6), Good = Of(0xFF8CCC87), Bad = Of(0xFFF28078), Start = Of(0xFFFFB51F), White = Of(0xFFFFFFFF), Box = Of(0x0DFFFFFF), Ground = Of(0xFF262B38); // Ground: of our own pages about frames (lib/frame/beside.mjs)
  }

  public sealed class RowView : FrameworkElement {
    static readonly Typeface Mono = new Typeface(new FontFamily("Cascadia Mono, Consolas"), FontStyles.Normal, FontWeights.Normal, FontStretches.Normal), Bold = new Typeface(Mono.FontFamily, FontStyles.Normal, FontWeights.Bold, FontStretches.Normal), Plain = new Typeface("Segoe UI");
    static readonly Geometry Folder = Geometry.Parse("M0.5,2 A1.5,1.5 0 0 1 2,0.5 L4.6,0.5 L6.2,2.2 L11,2.2 A1.5,1.5 0 0 1 12.5,3.7 L12.5,8.5 A1.5,1.5 0 0 1 11,10 L2,10 A1.5,1.5 0 0 1 0.5,8.5 Z"),
      Letter = Geometry.Parse("M0.5,1 L12.5,1 L12.5,10 L0.5,10 Z M0.5,1.2 L6.5,6 L12.5,1.2"), Return = Geometry.Parse("M4.2,0.8 L1,4 L4.2,7.2 M1,4 L8.6,4 A3,3 0 0 1 8.6,10 L5.4,10"),
      People = Geometry.Parse("M2.6,2.8 A2,2 0 1 1 6.6,2.8 A2,2 0 1 1 2.6,2.8 M0.6,10 A4,4 0 0 1 8.6,10 M8.2,0.9 A2,2 0 0 1 8.2,4.7 M9.6,6.4 A4,4 0 0 1 12.4,10");
    Row row;
    public RowView() { DataContextChanged += (s, e) => { if (row != null) row.Changed -= InvalidateVisual; row = DataContext as Row; if (row != null) row.Changed += InvalidateVisual; InvalidateVisual(); }; }

    FormattedText Write(string s, Typeface face, double size, Brush ink, double width) {
      var t = new FormattedText(s.Replace('\n', ' '), CultureInfo.CurrentUICulture, FlowDirection.LeftToRight, face, size, ink, null, TextFormattingMode.Display, VisualTreeHelper.GetDpi(this).PixelsPerDip);
      if (width < double.MaxValue) { t.MaxTextWidth = Math.Max(width, 1); t.MaxLineCount = 1; t.Trimming = TextTrimming.CharacterEllipsis; }
      return t;
    }
    FormattedText Whole(string s, Typeface face, double size, Brush ink) { return Write(s, face, size, ink, double.MaxValue); }
    protected override void OnRender(DrawingContext d) {
      if (row == null) return;
      var r = row; double w = ActualWidth, h = ActualHeight - 2, right = w - 12, left = 50;
      var back = r.asked ? Ink.Of(Ink.Bad, r.on ? .42 : .2) : r.picked ? Ink.Of(Ink.Start, r.on ? .34 : .18) : r.on ? Ink.Of(Ink.White, .15) : r.marked ? Ink.Of(Ink.Good, .13) : r.top ? Ink.Of(Ink.Accent, .09) : Brushes.Transparent;
      d.DrawRoundedRectangle(back, null, new Rect(0, 0, w, h), 8, 8);
      var dim = r.leaving != null ? .4 : r.found && !r.top && !r.on && !r.marked && !r.asked && !r.picked ? .45 : 1; if (dim < 1) d.PushOpacity(dim);

      var number = Whole(r.picked ? "+" : r.marked ? "✓" : r.number.ToString(), r.picked || r.marked ? Bold : Mono, 13, r.picked ? Ink.Start : r.marked ? Ink.Good : r.on ? Ink.Text : Ink.Faint);
      d.DrawText(number, new Point(38 - number.Width, 8));
      var lineTop = 8 + number.Baseline; double lineNow = lineTop + 20, side = 0;

      if (r.ranked && r.match > 0) { var m = Whole(Math.Round(r.match.Value * 100) + "%", Mono, 13, r.match >= .5 ? Ink.Good : Ink.Faint); d.DrawText(m, new Point(right - m.Width, lineTop - m.Baseline)); side = m.Width; }
      var used = Whole(r.Right, Mono, 11, r.working != null || r.live ? Ink.Good : Ink.Faint); d.DrawText(used, new Point(right - used.Width, (r.ranked && r.match > 0 ? lineNow : lineTop) - used.Baseline)); side = Math.Max(side, used.Width);
      var room = right - side - 20 - left;

      var icon = r.group ? Folder : r.kind == "letter" ? Letter : r.kind == "back" ? Return : r.kind == "server" ? People : null;
      if (icon != null) { d.PushTransform(new TranslateTransform(left, lineTop - 9.5)); d.DrawGeometry(null, new Pen(r.kind == "letter" && r.live ? Ink.Start : r.on ? Ink.Accent : Ink.Faint, 1.2), icon); d.Pop(); left += 21; room -= 21; }
      var title = Write(r.title, Mono, 13, r.asked ? r.on ? Ink.Text : Ink.Bad : r.on ? Ink.Accent : Ink.Text, room); d.DrawText(title, new Point(left, lineTop - title.Baseline));
      var folder = r.here ? "this tab" : r.folder; var space = room - title.WidthIncludingTrailingWhitespace - 10; // the end of a path says more than its start
      if (folder != "" && space > 24) {
        var f = Whole(folder, Mono, 11, Ink.Faint);
        if (f.Width > space) { var cut = (int)Math.Ceiling(folder.Length * (1 - space / f.Width)); do f = Whole("…" + folder.Substring(Math.Min(++cut, folder.Length)), Mono, 11, Ink.Faint); while (f.Width > space && cut < folder.Length); }
        d.DrawText(f, new Point(left + title.WidthIncludingTrailingWhitespace + 10, lineTop - f.Baseline));
      }
      var now = Write(r.now, Plain, 12, Ink.Of(Ink.Text, r.on ? .75 : .5), room); d.DrawText(now, new Point(left, lineNow - now.Baseline));
      if (dim < 1) d.Pop();
    }
  }

  // ───────────────────────── something has come ─────────────────────────

  // Once a minute fiindz is asked whether somebody has written, also while the panel is closed. What came stands at the bottom right of the
  // screen for some seconds, where Windows says such things. It never takes the keyboard. A click opens the inbox.
  // `fiindz frame inbox --notify off` ends it.
  static class News {
    public static Action<string> Open; public static Func<bool> Looking; // Looking: the panel is on the screen, and says it itself
    static Window window; static bool asks; static int rest; static DispatcherTimer end;

    public static void Start(string node, string script) {
      var t = new DispatcherTimer { Interval = TimeSpan.FromSeconds(3) };
      t.Tick += (s, e) => { t.Interval = TimeSpan.FromSeconds(60); Ask(t.Dispatcher, node, script); }; t.Start();
    }
    public static void Again() { rest = 0; } // the panel was open: there may be an account now
    static void Ask(Dispatcher ui, string node, string script) {
      int state; if (asks || Looking() || Win32.SHQueryUserNotificationState(out state) == 0 && state >= 2 && state <= 4) return; // it is said later
      if (rest > 0) { rest--; return; }
      asks = true;
      new Thread(() => {
        object[] all = null;
        try {
          var start = new ProcessStartInfo(File.Exists(node) ? node : "node.exe", "\"" + script + "\" frame inbox --new") { UseShellExecute = false, CreateNoWindow = true, RedirectStandardInput = true, RedirectStandardOutput = true, StandardOutputEncoding = new UTF8Encoding(false), WorkingDirectory = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile) };
          using (var p = Process.Start(start)) { p.StandardInput.Close(); all = new JavaScriptSerializer().DeserializeObject(p.StandardOutput.ReadToEnd()) as object[]; }
        } catch (Exception) { }
        ui.BeginInvoke(new Action(() => { asks = false; rest = all == null ? 4 : 0; if (all != null && all.Length > 0) Tell(all.OfType<Map>().ToList()); })); // null: nobody has joined a server, or it is off
      }) { IsBackground = true }.Start();
    }
    static string Str(Map m, string key) { object v; return m.TryGetValue(key, out v) ? v as string ?? "" : ""; }
    static TextBlock Line(string text, double size, Brush ink, string font) { return new TextBlock { Text = text, FontFamily = new FontFamily(font), FontSize = size, Foreground = ink, TextWrapping = TextWrapping.Wrap, TextTrimming = TextTrimming.CharacterEllipsis, Margin = new Thickness(0, 0, 0, 4) }; }
    static void Tell(List<Map> all) {
      Close(); if (all.Count == 0) return;
      var one = all.Count == 1 ? all[0] : null; var id = Str(all[all.Count - 1], "id");
      var said = new StackPanel(); var title = Line(one != null ? Str(one, "title") : all.Count + " new letters", 13, Ink.Text, "Segoe UI"); title.FontWeight = FontWeights.SemiBold; said.Children.Add(title);
      if (one != null && Str(one, "about") != "") { var about = Line(Str(one, "about"), 11, Ink.Accent, "Cascadia Mono, Consolas"); about.TextWrapping = TextWrapping.NoWrap; said.Children.Add(about); }
      var text = Line(one != null ? Str(one, "text") : string.Join(", ", all.Select(m => Str(m, "title"))), 12, Ink.Of(Ink.Text, .75), "Segoe UI"); text.MaxHeight = 50; said.Children.Add(text);
      var icon = new System.Windows.Shapes.Path { Data = Geometry.Parse("M0.5,1 L15.5,1 L15.5,12 L0.5,12 Z M0.5,1.2 L8,7.2 L15.5,1.2"), Stroke = Ink.Start, StrokeThickness = 1.3, Margin = new Thickness(0, 3, 13, 0), VerticalAlignment = VerticalAlignment.Top };
      var away = new TextBlock { Text = "✕", FontSize = 11, Foreground = Ink.Faint, Background = Brushes.Transparent, Padding = new Thickness(8, 2, 6, 6), VerticalAlignment = VerticalAlignment.Top };
      var row = new DockPanel { Margin = new Thickness(16, 13, 8, 10) }; DockPanel.SetDock(icon, Dock.Left); DockPanel.SetDock(away, Dock.Right); row.Children.Add(icon); row.Children.Add(away); row.Children.Add(said);
      var box = new Border { Background = Ink.Of(0xFF262B38), Child = row, Width = 370 }; box.Measure(new Size(370, double.PositiveInfinity));
      var area = SystemParameters.WorkArea; var high = Math.Ceiling(box.DesiredSize.Height);
      var w = new Window { Title = "Fiindz news", WindowStyle = WindowStyle.None, ResizeMode = ResizeMode.NoResize, ShowInTaskbar = false, ShowActivated = false, Topmost = true, Width = 370, Height = high, Left = area.Right - 370 - 14, Top = area.Bottom - high - 14, Background = Ink.Of(0xFF262B38), Content = box };
      w.SourceInitialized += (s, e) => { var h = new WindowInteropHelper(w).Handle; Win32.SetWindowLongW(h, -20, Win32.GetWindowLongW(h, -20) | 0x08000080); foreach (var x in new[] { new[] { 33, 2 }, new[] { 20, 1 } }) Win32.DwmSetWindowAttribute(h, x[0], ref x[1], 4); }; // it is never the active window, and not in Alt+Tab
      away.MouseLeftButtonUp += (s, e) => { e.Handled = true; Close(); }; box.MouseLeftButtonUp += (s, e) => { Close(); Open(id); };
      box.MouseEnter += (s, e) => { if (end != null) end.Stop(); }; box.MouseLeave += (s, e) => Later(4);
      window = w; w.Show(); Later(10);
    }
    static void Later(int seconds) { if (end != null) end.Stop(); var t = new DispatcherTimer { Interval = TimeSpan.FromSeconds(seconds) }; t.Tick += (s, e) => { t.Stop(); if (end == t) Close(); }; end = t; t.Start(); }
    public static void Close() { if (end != null) end.Stop(); end = null; var w = window; window = null; if (w != null) w.Close(); }
  }

  // ───────────────────────── the window ─────────────────────────

  static class Win32 {
    [StructLayout(LayoutKind.Sequential)] public struct Monitor { public int size; public Box all, work; public int flags; }
    [DllImport("user32", SetLastError = true)] public static extern bool RegisterHotKey(IntPtr h, int id, uint mods, uint key);
    [DllImport("user32")] public static extern bool UnregisterHotKey(IntPtr h, int id);
    [DllImport("user32")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32")] public static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32")] public static extern bool LockSetForegroundWindow(uint how); // 1: no other program may come to the front, 2: again as usual; a click always may
    [DllImport("user32")] public static extern bool GetWindowRect(IntPtr h, out Box r);
    [DllImport("user32")] public static extern bool IsIconic(IntPtr h);
    [DllImport("user32")] public static extern bool IsChild(IntPtr of, IntPtr h);
    [DllImport("user32")] public static extern IntPtr SetFocus(IntPtr h);
    [DllImport("user32")] public static extern bool IsWindowVisible(IntPtr h);
    // Of a click that is already over, such as a tap on a touchpad, GetAsyncKeyState knows only for the first program that asks, and that can be the
    // one that was clicked. So while a tab is on its way Windows tells the panel of every press of the mouse, wherever it is.
    [StructLayout(LayoutKind.Sequential)] struct Told { public ushort page, usage; public uint how; public IntPtr window; }
    [StructLayout(LayoutKind.Sequential)] struct Spot { public int x, y; }
    [DllImport("user32")] static extern bool RegisterRawInputDevices(Told[] all, uint n, uint size);
    [DllImport("user32")] static extern uint GetRawInputData(IntPtr input, uint what, byte[] data, ref uint size, uint head);
    [DllImport("user32")] static extern bool GetCursorPos(out Spot at);
    static readonly byte[] raw = new byte[4096];
    public static void Listen(IntPtr h) { RegisterRawInputDevices(new[] { new Told { page = 1, usage = 2, how = h == IntPtr.Zero ? 1u : 0x100u, window = h } }, 1, (uint)Marshal.SizeOf(typeof(Told))); } // none: no more of it
    public static bool Pressed(IntPtr input) { // a button went down, and it did not only move
      uint size = (uint)raw.Length, head = (uint)(8 + 2 * IntPtr.Size); var n = GetRawInputData(input, 0x10000003, raw, ref size, head);
      return n != uint.MaxValue && n > head + 4 && raw[0] == 0 && (raw[head + 4] & 0x15) != 0;
    }
    public static bool Over(IntPtr h) { Spot p; Box r; return GetCursorPos(out p) && GetWindowRect(h, out r) && p.x >= r.left && p.x < r.right && p.y >= r.top && p.y < r.bottom; }
    [DllImport("user32")] public static extern IntPtr MonitorFromWindow(IntPtr h, int other);
    [DllImport("user32")] public static extern bool GetMonitorInfoW(IntPtr h, ref Monitor m);
    [DllImport("shcore")] public static extern int GetDpiForMonitor(IntPtr h, int kind, out uint x, out uint y);
    [DllImport("user32")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int t, uint flags);
    [DllImport("dwmapi")] public static extern int DwmSetWindowAttribute(IntPtr h, int what, ref int value, int size);
    [DllImport("dwmapi")] public static extern int DwmExtendFrameIntoClientArea(IntPtr h, ref Box margins);
    [DllImport("user32", CharSet = CharSet.Unicode)] public static extern int GetWindowTextW(IntPtr h, StringBuilder s, int n);
    [DllImport("user32", CharSet = CharSet.Unicode)] public static extern int GetClassNameW(IntPtr h, StringBuilder s, int n);
    [DllImport("user32", CharSet = CharSet.Unicode)] public static extern bool SetWindowTextW(IntPtr h, string s);
    [DllImport("user32")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32")] public static extern bool PeekMessageW(out System.Windows.Interop.MSG m, IntPtr h, uint first, uint last, uint take);
    [DllImport("user32")] public static extern bool PostMessageW(IntPtr h, uint what, IntPtr w, IntPtr l);
    [DllImport("user32")] public static extern short GetKeyState(int key);
    [DllImport("user32")] public static extern bool GetKeyboardState(byte[] keys);
    [DllImport("user32")] public static extern bool SetKeyboardState(byte[] keys);
    [DllImport("user32")] public static extern int GetWindowLongW(IntPtr h, int what);
    [DllImport("user32")] public static extern int SetWindowLongW(IntPtr h, int what, int value);
    [DllImport("shell32")] public static extern int SHQueryUserNotificationState(out int state); // 2, 3, 4: a program fills the screen, a game, or a presentation
    public delegate bool Each(IntPtr h, IntPtr l);
    [DllImport("user32")] public static extern bool EnumWindows(Each each, IntPtr l);
    [DllImport("advapi32")] public static extern bool GetTokenInformation(IntPtr token, int what, out int answer, int size, out int needed);
    public static string Class(IntPtr h) { var s = new StringBuilder(64); GetClassNameW(h, s, 64); return s.ToString(); }
    public static string Title(IntPtr h) { var s = new StringBuilder(512); GetWindowTextW(h, s, 512); return s.ToString(); }
  }

  // "ctrl+alt+k" → its name, "Ctrl+Alt+K", and what Windows calls it
  sealed class Hotkey {
    static readonly string[] Mods = { "Alt", "Ctrl", "Shift", "Win" }; // in the order of their bits
    public readonly uint mods, key; public readonly string name;
    public Hotkey(string said) {
      var words = said.Split('+').Select(w => w.Trim().ToLowerInvariant()).ToList(); string last = words.Last(), plain = null; int f;
      foreach (var w in words.Take(words.Count - 1)) { var i = Array.IndexOf(new[] { "alt", "ctrl", "shift", "win" }, w == "control" ? "ctrl" : w == "windows" ? "win" : w); if (i < 0) throw Wrong(said); mods |= 1u << i; }
      if (last.Length == 1 && (last[0] >= 'a' && last[0] <= 'z' || last[0] >= '0' && last[0] <= '9')) { plain = last.ToUpperInvariant(); key = plain[0]; }
      else if (last == "space") { plain = "Space"; key = 0x20; }
      else if (last.Length > 1 && last[0] == 'f' && int.TryParse(last.Substring(1), NumberStyles.None, CultureInfo.InvariantCulture, out f) && f >= 1 && f <= 24) { plain = "F" + f; key = (uint)(0x6F + f); }
      if (plain == null || ((mods & ~4u) == 0 && key < 0x70)) throw Wrong(said); // a letter alone, or with Shift, is for typing
      name = string.Join("+", new[] { 3, 1, 0, 2 }.Where(i => (mods & 1u << i) != 0).Select(i => Mods[i]).Concat(new[] { plain }));
    }
    static Problem Wrong(string said) { return new Problem("“" + said + "” is not a key fiindz can use; write it like ctrl+alt+k or alt+shift+f9: Ctrl, Alt or Win with a letter, a digit, Space or F1 to F24"); }
    public string Taken { get { return name + " is used by Windows or another program; choose another key: fiindz --hotkey ctrl+alt+k"; } }
  }

  static class App {
    const string Name = "fiindz panel", SignIn = @"Software\Microsoft\Windows\CurrentVersion\Run";
    static readonly string Me = typeof(App).Assembly.Location, Here = Path.GetDirectoryName(Me);

    // A panel that runs is found by the window that takes its key. The title of that says the key, and what is wrong with it. Any program can give
    // its window such a title, as a terminal does with what runs in it, so the class has to be one of fiindz.exe too.
    static List<IntPtr> All() { var found = new List<IntPtr>(); Win32.EnumWindows((h, l) => { if (Win32.Title(h).StartsWith(Name + "|") && Win32.Class(h).StartsWith("HwndWrapper[fiindz", StringComparison.OrdinalIgnoreCase)) found.Add(h); return true; }, IntPtr.Zero); return found; }
    static IntPtr Running() { return All().FirstOrDefault(); }
    static object State() { var at = Running(); var says = at == IntPtr.Zero ? new[] { "", null, null } : Win32.Title(at).Split('|'); return new Map { { "running", at != IntPtr.Zero }, { "hotkey", says[1] }, { "said", says[2] == "" ? null : says[2] } }; }
    static Hotkey Free(string keys) {
      var k = new Hotkey(keys); if (All().Any(h => Win32.Title(h) == Name + "|" + k.name + "|")) return k;
      if (!Win32.RegisterHotKey(IntPtr.Zero, 1, k.mods, k.key)) throw new Problem(k.Taken);
      Win32.UnregisterHotKey(IntPtr.Zero, 1); return k;
    }
    // Started by someone who can do without: then everything the panel opens would run as administrator too.
    static bool Raised() { int kind, size; using (var me = WindowsIdentity.GetCurrent()) return Win32.GetTokenInformation(me.Token, 18, out kind, 4, out size) && kind == 2; }
    // Windows starts nothing at sign-in whose line is longer than 260 letters, so what the panel needs to know is in a file beside it.
    static string Notes(string dir) { return Path.Combine(dir, "start.txt"); }
    static void Start(string node, string script, string keys) {
      if (Raised()) throw new Problem("the panel would run as administrator, and so would all it opens; type this in a PowerShell that does not");
      var key = Free(keys).name; Stop();
      File.WriteAllLines(Notes(Here), new[] { node, script, key });
      using (var k = Registry.CurrentUser.CreateSubKey(SignIn)) k.SetValue(Name, "\"" + Me + "\" panel");
      Fresh.Use(); // and not what is set in the tab where this was typed
      var from = DateTime.UtcNow;
      using (var p = Process.Start(new ProcessStartInfo(Me, "panel") { UseShellExecute = true, WorkingDirectory = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile) })) while (Running() == IntPtr.Zero) {
        var ended = p != null && p.HasExited; if (ended && Running() != IntPtr.Zero) break;
        if (ended || DateTime.UtcNow > from.AddSeconds(40)) throw new Problem("the panel did not start" + (ended ? ", it ended with " + p.ExitCode : "") + Trouble(from));
        Thread.Sleep(100);
      }
    }
    static bool Shown(IntPtr at) { // is a window of that panel on the screen?
      uint pid; Win32.GetWindowThreadProcessId(at, out pid); var open = false;
      Win32.EnumWindows((h, l) => { uint its; Win32.GetWindowThreadProcessId(h, out its); open |= its == pid && Win32.IsWindowVisible(h); return !open; }, IntPtr.Zero); return open;
    }
    // What goes wrong in a panel that nobody sees
    static string Errors { get { return Path.Combine(Here, "errors.txt"); } }
    public static void Note(object e) { try { File.AppendAllText(Errors, DateTime.Now.ToString("s") + " " + e + "\r\n"); } catch (Exception) { } }
    static string Trouble(DateTime since) {
      try {
        if (File.GetLastWriteTimeUtc(Errors) < since) return "";
        var last = File.ReadAllLines(Errors).LastOrDefault(l => l.StartsWith("20")); return last == null ? "" : ": " + (last.Length > 300 ? last.Substring(0, 300) : last);
      } catch (IOException) { return ""; }
    }
    static bool Stop() { var open = false; foreach (var at in All()) open |= Stop(at); return open; } // → was it on screen? There can be two, of a fiindz from before they took turns
    static bool Stop(IntPtr at) {
      uint pid; Win32.GetWindowThreadProcessId(at, out pid); var open = Shown(at);
      Win32.PostMessageW(at, 0x10, IntPtr.Zero, IntPtr.Zero);
      try {
        using (var p = Process.GetProcessById((int)pid)) if (!p.WaitForExit(3000)) {
          try { p.Kill(); } catch (InvalidOperationException) { } catch (System.ComponentModel.Win32Exception) { if (!p.WaitForExit(2000)) throw; } // it may be ending just now
          if (!p.WaitForExit(5000)) throw new Problem("Windows does not end the panel that runs; end fiindz.exe in the Task Manager, then try again"); // the next one does not start while the window of this one is there
        }
      } catch (ArgumentException) { } catch (System.ComponentModel.Win32Exception) { throw new Problem("the panel runs as administrator, so only a window that also does can stop it"); }
      return open;
    }

    // One command after the other: after an update two of them can renew the panel at once, and there would be two panels, and the key with the one that is stopped last
    public static object Command(string[] a) {
      using (var turn = new Mutex(false, "fiindz panel commands")) {
        bool mine; try { mine = turn.WaitOne(60000); } catch (AbandonedMutexException) { mine = true; } // the one before was ended in the middle
        try { return Do(a); } finally { if (mine) turn.ReleaseMutex(); }
      }
    }
    static object Do(string[] a) {
      switch (a[0]) {
        case "panel-key": return new Map { { "name", Free(a[1]).name } };
        case "panel-state": return State();
        case "panel-on": Start(a[1], a[2], a[3]); return State();
        case "panel-off":
          Stop(); using (var k = Registry.CurrentUser.OpenSubKey(SignIn, true)) if (k != null) k.DeleteValue(Name, false);
          if (Directory.Exists(Terminal.Extension)) Directory.Delete(Terminal.Extension, true);
          return null;
        case "panel-renew": { // only the panel that this same fiindz has started: another install has its own. → the folder of the program the panel is
          string line; using (var k = Registry.CurrentUser.OpenSubKey(SignIn)) line = k == null ? null : k.GetValue(Name) as string; if (line == null) return null;
          var dir = Path.GetDirectoryName(line.Split('"')[1]); string[] was; try { was = File.ReadAllLines(Notes(dir)); } catch (IOException) { return null; } if (was.Length != 3) return null;
          if (dir.Equals(Here, StringComparison.OrdinalIgnoreCase) || !was[1].Equals(a[1], StringComparison.OrdinalIgnoreCase) || Raised()) return dir;
          var open = Stop(); Start(was[0], was[1], was[2]); if (open) Win32.PostMessageW(Running(), 0x312, Come, IntPtr.Zero);
          return Here;
        }
        default: throw new Problem("unknown command " + a[0]);
      }
    }

    // ── answering helper commands ──
    static void Answer() {
      var jobs = new BlockingCollection<Action>(); // one after the other: a process can look into one console at a time
      var worker = new Thread(() => { foreach (var job in jobs.GetConsumingEnumerable()) job(); }) { IsBackground = true }; worker.SetApartmentState(ApartmentState.MTA); worker.Start();
      var name = "fiindz-" + Guid.NewGuid().ToString("N"); var mine = new PipeSecurity(); mine.AddAccessRule(new PipeAccessRule(WindowsIdentity.GetCurrent().User, PipeAccessRights.FullControl, AccessControlType.Allow));
      Func<NamedPipeServerStream> fresh = () => new NamedPipeServerStream(name, PipeDirection.InOut, NamedPipeServerStream.MaxAllowedServerInstances, PipeTransmissionMode.Byte, PipeOptions.None, 0, 0, mine);
      Action note = () => { try { File.WriteAllText(Path.Combine(Here, "pipe.txt"), name); } catch (Exception) { } };
      var next = fresh(); note();
      new Thread(() => {
        for (;;) {
          var pipe = next; try { pipe.WaitForConnection(); } catch (IOException) { pipe.Dispose(); next = fresh(); continue; }
          next = fresh(); // before this one is answered, so that another can come meanwhile
          ThreadPool.QueueUserWorkItem(_ => {
            try {
              var words = Encoding.UTF8.GetString(Convert.FromBase64String(new StreamReader(pipe).ReadLine() ?? "")).Split('\0'); var done = new ManualResetEvent(false); byte[] said = null;
              jobs.Add(() => { try { pipe.WriteByte(10); said = Encoding.UTF8.GetBytes(Program.Say(words.Take(words.Length - 1).ToArray(), words.Last()) + "\n"); } catch (IOException) { note(); } finally { done.Set(); } }); // whoever asked has not waited so long, and has taken the note away
              done.WaitOne(); pipe.Write(said, 0, said.Length); pipe.WaitForPipeDrain();
            } catch (Exception) { } finally { pipe.Dispose(); } // the other side has gone
          });
        }
      }) { IsBackground = true }.Start();
      jobs.Add(() => Program.Say(new[] { "tabs", "0" }, "")); // once now, so that the first list is as fast as the others
    }

    // ── the panel ──
    static readonly Search search = new Search();
    static Window window; static IntPtr handle, before; static Pages pages; static volatile bool up; // the panel is on the screen, or on its way there
    static T Part<T>(string name) where T : class { return (T)window.FindName(name); }
    static TextBox field; static ListBox list; static bool composing; static string known = ""; static object shown; static string lit, failed, told = "0|0|0";

    public static void Run(string[] said) {
      if (Running() != IntPtr.Zero) return;
      // After a garbage collection .NET lets go of what WebView2 gave it, and waits for that in a loop of COM which throws away what is typed
      // meanwhile. So it does not do that by itself on this thread: see Hide
      Thread.CurrentThread.DisableComObjectEagerCleanup();
      if (said.Length == 0) said = File.ReadAllLines(Notes(Here)); string node = said[0], script = said[1], keys = said[2];
      for (var i = 0; i < 120 && !Directory.Exists(Path.GetPathRoot(script)); i++) Thread.Sleep(1000); // a drive that needs a moment after the sign-in
      if (!File.Exists(script)) { if (Directory.Exists(Path.GetPathRoot(script))) using (var k = Registry.CurrentUser.OpenSubKey(SignIn, true)) if (k != null) k.DeleteValue(Name, false); return; } // fiindz has been removed, and this was left
      var hotkey = new Hotkey(keys); var app = new Application { ShutdownMode = ShutdownMode.OnExplicitShutdown };
      app.DispatcherUnhandledException += (s, e) => { Note(e.Exception); e.Handled = true; };
      search.hotkey = hotkey.name; search.close = () => Hide(false); search.reopen = Show; search.resize = Place; search.changed = Draw; search.hold = Hold;
      News.Looking = () => window.IsVisible; News.Open = id => { if (!window.IsVisible) Show(); search.Show(Mode.inbox, id); };
      search.serve = (reply, end) => { if (!File.Exists(script)) throw new FileNotFoundException(script); return new Service(File.Exists(node) ? node : "node.exe", script, reply, end); };
      Build(); Terminal.InFront = () => { var front = Win32.GetForegroundWindow(); return front == handle ? before : front; }; Terminal.Behind = h => { if (!up) return false; before = h; return true; }; Answer();

      var ears = new HwndSource(new HwndSourceParameters(Name + "|" + hotkey.name + "|") { WindowStyle = 0, Width = 0, Height = 0 }); // never shown
      Func<bool> listen = () => Win32.RegisterHotKey(ears.Handle, 1, hotkey.mods | 0x4000, hotkey.key); // once, also when it is held
      if (!listen()) { // it may be free later, when the program that has it is closed
        Win32.SetWindowTextW(ears.Handle, Name + "|" + hotkey.name + "|" + hotkey.Taken);
        var again = new DispatcherTimer { Interval = TimeSpan.FromSeconds(5) }; again.Tick += (s, e) => { if (!listen()) return; again.Stop(); Win32.SetWindowTextW(ears.Handle, Name + "|" + hotkey.name + "|"); }; again.Start();
      }
      ears.AddHook((IntPtr h, int what, IntPtr w, IntPtr l, ref bool handled) => {
        if (what == 0x312) { handled = true; if (window.IsVisible) Hide(true); else { if (w == Come) comes = DateTime.UtcNow.AddSeconds(1.5); Show(); } } else if (what == 0x10 || what == 0x16 && w != IntPtr.Zero) { handled = true; Hide(true); app.Shutdown(); } // the key; to stop; Windows ends
        return IntPtr.Zero;
      });
      News.Start(node, script);
      app.Run();
      try { File.Delete(Path.Combine(Here, "pipe.txt")); } catch (IOException) { }
    }

    static void Build() {
      using (var xaml = typeof(App).Assembly.GetManifestResourceStream("Panel.xaml")) window = (Window)XamlReader.Load(xaml);
      field = Part<TextBox>("Field"); list = Part<ListBox>("List");
      handle = new WindowInteropHelper(window).EnsureHandle(); var source = HwndSource.FromHwnd(handle);
      // round corners, dark, the blur of a menu behind it, and there at once
      source.CompositionTarget.BackgroundColor = Colors.Transparent; var all = new Box { left = -1, top = -1, right = -1, bottom = -1 }; Win32.DwmExtendFrameIntoClientArea(handle, ref all);
      foreach (var x in new[] { new[] { 33, 2 }, new[] { 20, 1 }, new[] { 38, 3 }, new[] { 3, 1 } }) Win32.DwmSetWindowAttribute(handle, x[0], ref x[1], 4);
      Win32.SetWindowLongW(handle, -20, Win32.GetWindowLongW(handle, -20) | 0x80); // not in Alt+Tab
      source.AddHook((IntPtr h, int what, IntPtr w, IntPtr l, ref bool handled) => {
        if (what == 0x112 && (w.ToInt64() & 0xFFF0) == 0xF100) handled = true; // letting go of Alt would open the window menu, and that takes the next key
        else if (what == 8 && Win32.IsChild(handle, w)) window.Dispatcher.BeginInvoke(DispatcherPriority.Send, new Action(Keep));
        else if (what >= 0x200 && what <= 0x20E && pages != null) handled = pages.Mouse(what, w);
        else if (what == 0xFF) { if (Win32.Pressed(l) && !Win32.Over(handle)) beside = true; if (DateTime.UtcNow > search.coming && DateTime.UtcNow > comes && DateTime.UtcNow > held) Win32.Listen(IntPtr.Zero); }
        return IntPtr.Zero;
      });
      window.Closing += (s, e) => { e.Cancel = true; Hide(true); };
      window.Deactivated += (s, e) => { var now = DateTime.UtcNow; if (now < held || now < search.coming || now < comes) Back(); else Hide(false); };
      // Chinese, Japanese and Korean input takes some keys first (the arrows too): they are for a word only while there is one
      // When there is much to do, Windows hands over a key before the letter of the key before it. WPF takes that letter for one of the second key,
      // and drops it when the box has used that key itself, such as a space. So the letters that wait come first
      ComponentDispatcher.ThreadFilterMessage += (ref MSG m, ref bool done) => { MSG letter; if (m.message == 0x100) while (Win32.PeekMessageW(out letter, handle, 0x102, 0x103, 1)) ComponentDispatcher.RaiseThreadMessage(ref letter); Held(ref m); };
      window.PreviewKeyDown += (s, e) => { if (search.asking != null && e.IsRepeat && e.Key == Key.Enter) { e.Handled = true; return; } if (pages != null) pages.Turn(false); var ime = e.Key == Key.ImeProcessed; if (!(ime && composing) && Pressed(ime ? e.ImeProcessedKey : e.Key == Key.System ? e.SystemKey : e.Key, Keyboard.Modifiers)) e.Handled = true; };

      // while a word is put together (Chinese, Japanese, Korean) its letters are in the box, but they are no search yet
      Action typed = () => { if (!composing && window.IsVisible) search.Typed(known = field.Text); Part<TextBlock>("Hint").Visibility = field.Text == "" ? Visibility.Visible : Visibility.Hidden; };
      TextCompositionManager.AddPreviewTextInputStartHandler(field, (s, e) => composing = true);
      TextCompositionManager.AddPreviewTextInputUpdateHandler(field, (s, e) => composing = e.TextComposition.CompositionText != "");
      field.AddHandler(TextCompositionManager.TextInputEvent, new TextCompositionEventHandler((s, e) => { composing = false; field.Dispatcher.BeginInvoke(typed); }), true);
      field.TextChanged += (s, e) => typed();

      foreach (Button b in Part<StackPanel>("Tabs").Children) { var mode = (Mode)Enum.Parse(typeof(Mode), (string)b.Tag); b.Click += (s, e) => search.Show(mode); }
      list.PreviewMouseLeftButtonUp += (s, e) => { var at = e.OriginalSource as FrameworkElement; var row = at == null ? null : at.DataContext as Row; if (row != null) search.Click(row); };
      Part<Button>("Maker").Click += (s, e) => search.GoBack();
      Part<Button>("AskingYes").Click += (s, e) => search.Yes(); Part<Button>("AskingNo").Click += (s, e) => search.Escape();
      Part<Grid>("Asking").MouseLeftButtonUp += (s, e) => { if (!Part<Border>("AskingBox").IsMouseOver) search.Escape(); };
      search.changed();
    }

    // The page beside the list is of another program. While its window is made, keys can wait for a second or two. Then Windows joins the keyboards of
    // the two, looks which keys are down now, and the M of Ctrl+M is a letter. So Ctrl is remembered here, the left one (0xA2) or the right one (0xA3),
    // and held again
    static int ctrl;
    static void Held(ref MSG m) {
      if ((m.message | 5) != 0x105) return; // a key goes down or up
      if (DateTime.UtcNow < held && (m.message == 0x104 && m.wParam == (IntPtr)0x12 || m.message == 0x100 && (m.wParam == (IntPtr)0x5B || m.wParam == (IntPtr)0x5C))) beside = true; // Alt, or the Windows key
      if (m.wParam == (IntPtr)0x11) ctrl = (m.message & 1) == 1 ? 0 : (m.lParam.ToInt64() & 0x1000000) == 0 ? 0xA2 : 0xA3;
      else if (ctrl != 0 && Win32.GetKeyState(0x11) >= 0) { var keys = new byte[256]; Win32.GetKeyboardState(keys); keys[0x11] = keys[ctrl] = 0x80; Win32.SetKeyboardState(keys); }
    }

    static bool Pressed(Key k, ModifierKeys mods) {
      if (search.asking != null) { // Enter, Esc and the arrows are all it takes; a letter closes it and searches
        var scroll = Part<ScrollViewer>("AskingScroll"); var by = k == Key.Down ? 26 : k == Key.Up ? -26 : k == Key.PageDown ? 260 : k == Key.PageUp ? -260 : 0;
        if (by != 0) { scroll.ScrollToVerticalOffset(scroll.VerticalOffset + by); return true; }
        if (mods == ModifierKeys.None && k == Key.Enter) { search.Enter(); return true; }
        if (mods == ModifierKeys.None && k == Key.Escape) { search.Escape(); return true; }
        if (mods == ModifierKeys.Control && k == Key.W) { Hide(true); return true; }
        return mods != ModifierKeys.None && mods != ModifierKeys.Shift || k == Key.Left || k == Key.Right || k == Key.Tab;
      }
      if (search.title != null) { // the box is for a name now: what writes goes there, and the arrows move the cursor in it
        if (k == Key.Enter && (mods == ModifierKeys.None || mods == ModifierKeys.Control)) { search.Enter(); return true; }
        if (k == Key.Escape && mods == ModifierKeys.None) { search.Escape(); return true; }
        if (k == Key.W && mods == ModifierKeys.Control) { Hide(true); return true; }
        if (k == Key.Up || k == Key.Down) search.Move(k == Key.Up ? -1 : 1);
        return k == Key.Tab || k == Key.Up || k == Key.Down;
      }
      if (mods == ModifierKeys.None) switch (k) {
        case Key.Up: search.Move(-1); return true;
        case Key.Down: search.Move(1); return true;
        case Key.PageUp: search.MovePage(-1); return true;
        case Key.PageDown: search.MovePage(1); return true;
        // plain arrows change the list; Ctrl and Shift with an arrow still move the cursor in the text
        case Key.Left: search.Step(-1); return true;
        case Key.Right: search.Step(1); return true;
        case Key.Enter: search.Enter(); return true;
        case Key.Escape: search.Escape(); return true;
        case Key.Tab: search.Mark(); return true;
      }
      if (k == Key.Tab) return true;
      if (mods != ModifierKeys.Control) return false;
      if (k >= Key.D1 && k <= Key.D9) { search.Go(k - Key.D1); return true; }
      switch (k) {
        case Key.Enter: search.Split(); return true;
        case Key.Down: case Key.Up: if (!search.Wide || pages == null) return false; pages.Scroll(k == Key.Down ? .8 : -.8); return true;
        case Key.S: search.PickUp(); return true;
        case Key.R: search.GoBack(); return true;
        case Key.L: search.Share(); return true;
        case Key.M: search.Make(); return true;
        case Key.C: return field.SelectionLength == 0 && search.CopyPath();
        case Key.Back: return search.Remove();
        case Key.W: Hide(true); return true;
      }
      return false;
    }

    // What is new from others, behind the name of its list
    static void Badge(string name, int n) {
      var b = Part<Button>(name); var t = new TextBlock(new Run(name)); if (n > 0) t.Inlines.Add(new Run(" " + n) { Foreground = Ink.Start }); b.Content = t;
      System.Windows.Automation.AutomationProperties.SetName(b, n > 0 ? name + ", " + n + " new" : name);
    }
    static void Draw() {
      if (search.Shown != known) { known = search.Shown; if (field.Text != known) { field.Text = known; field.CaretIndex = known.Length; } } // only what the search has changed itself: the box can be a letter ahead of it
      Part<TextBlock>("Hint").Text = search.Hint; System.Windows.Automation.AutomationProperties.SetName(field, search.Hint);
      Part<Border>("Chip").Visibility = search.group == null && search.mode != Mode.server ? Visibility.Collapsed : Visibility.Visible; Part<TextBlock>("ChipText").Text = search.group ?? (search.mode == Mode.server ? "Server" : "");
      foreach (Button b in Part<StackPanel>("Tabs").Children) { var on = (string)b.Tag == search.Above.ToString(); b.Foreground = on ? Ink.Text : Ink.Faint; b.Background = on ? Ink.Of(Ink.White, .13) : Brushes.Transparent; System.Windows.Automation.AutomationProperties.SetItemStatus(b, on ? "shown" : ""); }
      var fresh = search.news + "|" + search.joined + "|" + search.letters; if (told != fresh) { told = fresh; Badge("Frames", search.news + search.joined); Badge("Inbox", search.letters); }

      search.Draw(); var row = search.Highlighted;
      if (shown != search.rows || lit != search.selected) { if (shown != search.rows) list.ItemsSource = search.rows; shown = search.rows; lit = search.selected; if (row != null) list.ScrollIntoView(row); } // only then: the wheel may have scrolled it

      var keys = Part<WrapPanel>("Keys").Children; keys.Clear(); var k = search.Keys; // one line of it shows, so a key for which there is no room is left out whole
      for (var i = 0; i < k.Count; i += 2) { var t = new TextBlock { Margin = new Thickness(0, 0, 19, 0), Height = 24 }; t.Inlines.Add(new Run(k[i]) { Foreground = Ink.Key }); t.Inlines.Add(new Run(" " + k[i + 1])); keys.Add(t); }
      var ask = search.Question; bool calm = search.problem == "" && ask == null; var notes = Part<TextBlock>("Note").Inlines; notes.Clear();
      if (search.scope.Count > 0 && search.asked.Count == 0) notes.Add(new Run(search.ScopeNote + "  ") { Foreground = Ink.Start });
      if (calm && search.scope.Count == 0 && search.mode == Mode.tabs && !search.busy && search.workingNote != "") notes.Add(new Run(search.workingNote + "  ") { Foreground = Ink.Good });
      Part<TextBlock>("Note").MaxWidth = window.ActualWidth * .6;
      if (search.scope.Count == 0 || search.asked.Count > 0 || search.problem != "") notes.Add(new Run(search.problem != "" ? search.problem : ask != null ? ask[1] : search.note) { Foreground = ask != null ? Ink.Bad : search.busy || search.problem != "" ? Ink.Accent : Ink.Faint });

      var split = search.Wide; Part<ColumnDefinition>("ListColumn").Width = split ? new GridLength(400) : new GridLength(1, GridUnitType.Star); Part<ColumnDefinition>("PageColumn").Width = split ? new GridLength(1, GridUnitType.Star) : new GridLength(0);
      if (split) DrawPage(row);
      DrawAsking();
    }
    static Asking drawn;
    static void DrawAsking() {
      var asking = search.asking; Part<Grid>("Asking").Visibility = asking == null ? Visibility.Collapsed : Visibility.Visible; Part<Grid>("Middle").Opacity = asking == null ? 1 : .16;
      if (asking == drawn) return; drawn = asking; if (asking == null) return;
      Part<TextBlock>("AskingTitle").Text = asking.title; Part<ScrollViewer>("AskingScroll").ScrollToTop();
      Action<string, string, string> button = (name, key, does) => { var t = new TextBlock(new Run(key + "  ") { FontSize = 11 }); t.Inlines.Add(does); Part<Button>(name).Content = t; System.Windows.Automation.AutomationProperties.SetName(Part<Button>(name), key + " " + does); };
      button("AskingYes", "Enter", asking.does); button("AskingNo", "Esc", "not now");
      var lines = Part<StackPanel>("AskingLines").Children; lines.Clear(); var plain = new FontFamily("Segoe UI");
      Func<Map, string, string> str = (m, key) => { object v; return m.TryGetValue(key, out v) ? v as string ?? "" : ""; };
      foreach (var b in asking.blocks) {
        object items, more; lines.Add(new TextBlock { Text = str(b, "title"), Foreground = Ink.Faint, Margin = new Thickness(0, lines.Count == 0 ? 0 : 15, 0, 0) });
        var has = b.TryGetValue("items", out items) && items is object[];
        if (has) foreach (var i in ((object[])items).OfType<Map>()) {
          var open = str(i, "state") == "here"; var line = new DockPanel { Margin = new Thickness(0, 6, 10, 0) };
          var note = new TextBlock { Text = str(i, "note"), Foreground = Ink.Faint, Margin = new Thickness(12, 2, 0, 0), MaxWidth = 230, TextTrimming = TextTrimming.CharacterEllipsis }; DockPanel.SetDock(note, Dock.Right); line.Children.Add(note);
          var t = new TextBlock { FontFamily = plain, FontSize = 13, TextTrimming = TextTrimming.CharacterEllipsis };
          t.Inlines.Add(new Run(open ? "✓  " : "−  ") { Foreground = open ? Ink.Good : Ink.Faint }); t.Inlines.Add(new Run(str(i, "what") + "  ") { Foreground = Ink.Text, FontWeight = FontWeights.Medium }); t.Inlines.Add(new Run(str(i, "name")) { Foreground = open ? Ink.Start : Ink.Faint });
          line.Children.Add(t); lines.Add(line);
        }
        if (b.TryGetValue("lines", out more) && more is object[]) foreach (var l in ((object[])more).OfType<string>())
          lines.Add(new TextBlock { Text = l, FontFamily = plain, FontSize = 13, TextWrapping = TextWrapping.Wrap, Foreground = Ink.Of(Ink.Text, has ? .55 : .88), Margin = new Thickness(0, 6, 10, 0) });
      }
    }
    static void DrawPage(Row row) {
      var page = search.page != null && search.page.id == search.selected ? search.page : null; var ready = page != null && page.state == "ready" && failed == null; var holder = Part<Border>("Web"); var group = row != null && row.group;
      if (pages == null && window.IsVisible) {
        pages = new Pages(Path.Combine(Here, "web")) { Left = () => Hide(false) }; pages.Failed = why => { failed = why; Draw(); }; pages.Made = Draw; holder.Child = pages;
      }
      var ours = search.Ours; Part<Border>("Box").Background = ours ? Ink.Ground : Ink.Box;
      holder.Visibility = search.asking == null && pages != null && pages.Ready && (ready || (ours && row != null)) ? Visibility.Visible : Visibility.Hidden;
      if (pages != null) { if (ready) pages.Show(page, ours); else if (ours) pages.Empty(row == null || page != null); }
      Part<TextBlock>("PageTitle").Text = page != null && page.title != null ? page.title : row == null ? "" : row.title; Part<TextBlock>("PageNote").Text = ready ? page.note : "";
      var maker = Part<Button>("Maker"); var from = row == null ? null : row.from; maker.Visibility = from == null ? Visibility.Collapsed : Visibility.Visible;
      if (from != null) { var does = (from.open ? "go to" : "continue") + " “" + Search.Short(from.title, 36) + "”"; var t = new TextBlock(new Run("Ctrl+R") { Foreground = Ink.Key }); t.Inlines.Add(" " + does); maker.Content = t; System.Windows.Automation.AutomationProperties.SetName(maker, "Ctrl+R " + does); }
      var titles = Part<TextBlock>("Titles"); titles.Text = row == null ? search.about : group && page != null ? page.note : ""; titles.TextWrapping = row == null ? TextWrapping.Wrap : TextWrapping.NoWrap;
      Part<StackPanel>("Wait").Visibility = row != null && !group && !ready && (!ours || page != null) ? Visibility.Visible : Visibility.Hidden;
      Part<TextBlock>("WaitAbout").Text = row == null || row.now == "not read yet" ? "" : row.now;
      var note = Part<TextBlock>("WaitNote"); note.Text = page == null ? "" : failed != null && page.state == "ready" ? failed : page.note; note.Foreground = page != null && page.state == "loading" ? Ink.Accent : Ink.Faint;
    }

    // The page beside the list has taken the keyboard: back with it, before the next letter.
    static void Keep() { if (!window.IsVisible) return; ctrl = 0; Win32.SetFocus(handle); Keyboard.Focus(field); }

    // Windows Terminal comes to the front when one of its tabs closes, and with the last tab of a window whatever is behind that. The panel asked for
    // that, so it stays where it is, unless somebody clicks beside it or goes to another window with Alt+Tab or the Windows key.
    static DateTime held;
    static void Hold(bool on) {
      held = on ? DateTime.MaxValue : DateTime.UtcNow.AddSeconds(.7); Win32.LockSetForegroundWindow(1); if (on) { beside = false; Win32.Listen(handle); return; }
      var end = new DispatcherTimer { Interval = TimeSpan.FromSeconds(.7) }; end.Tick += (s, e) => { end.Stop(); if (DateTime.UtcNow >= held) Win32.LockSetForegroundWindow(2); }; end.Start();
    }
    // After an update it comes back by itself, without a key. Another program can take the front from such a window at once: then it comes again
    static readonly IntPtr Come = (IntPtr)2; static DateTime comes;
    static bool beside; // somebody has clicked beside the panel since it was opened, or gone to another window with the keyboard while tabs close
    static void Back() {
      var left = 10; var soon = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(30) }; soon.Tick += (s, e) => {
        var front = Win32.GetForegroundWindow(); if (front == IntPtr.Zero && --left > 0) return; // it is on its way
        soon.Stop(); if (!window.IsVisible || front == handle) return;
        if (!beside && (DateTime.UtcNow < comes || DateTime.UtcNow < held || Win32.Class(front) == "CASCADIA_HOSTING_WINDOW_CLASS")) { if (DateTime.UtcNow >= held) before = front; Win32.LockSetForegroundWindow(2); Terminal.Front(handle); Keyboard.Focus(field); } else Hide(false); // that was a click, or it is another program
      }; soon.Start();
    }

    // Middle of Windows Terminal when that is in front, else of the screen with the window in front.
    static void Place() {
      var front = window.IsVisible ? before : Win32.GetForegroundWindow(); var screen = Win32.MonitorFromWindow(front, 1); var m = new Win32.Monitor { size = Marshal.SizeOf(typeof(Win32.Monitor)) }; Win32.GetMonitorInfoW(screen, ref m);
      uint dpi, y; if (Win32.GetDpiForMonitor(screen, 0, out dpi, out y) != 0) dpi = 96; var scale = dpi / 96.0; Box a = m.work, around = a, r;
      if (Win32.Class(front) == "CASCADIA_HOSTING_WINDOW_CLASS" && !Win32.IsIconic(front) && Win32.GetWindowRect(front, out r)) around = r;
      var big = search.Wide; int gap = (int)(8 * scale), w = Math.Min((int)((big ? 1280 : 940) * scale), a.right - a.left - 2 * gap), h = Math.Min((int)((big ? 760 : 440) * scale), a.bottom - a.top - 2 * gap);
      int left = Math.Min(Math.Max((around.left + around.right - w) / 2, a.left + gap), a.right - w - gap), top = Math.Min(Math.Max((around.top + around.bottom - h) / 2, a.top + gap), a.bottom - h - gap);
      for (var i = 0; i < 2; i++) Win32.SetWindowPos(handle, (IntPtr)(-1), left, top, w, h, 0x10); // twice: the first time it may come to a screen with another scale, and changes its size by itself
    }
    static void Show() {
      News.Close();
      // the tab that was chosen last can come to the front right now, or wait behind the panel from here on
      if (!window.IsVisible) { before = IntPtr.Zero; up = true; Interlocked.CompareExchange(ref before, Win32.GetForegroundWindow(), IntPtr.Zero); }
      failed = null; ctrl = 0; beside = false; if (DateTime.UtcNow < search.coming || DateTime.UtcNow < comes) Win32.Listen(handle); Place(); window.Show(); Place();
      window.Activate(); Win32.SetForegroundWindow(handle); if (Win32.GetForegroundWindow() != handle) Terminal.Front(handle); held = DateTime.MinValue; composing = false; field.Text = known = ""; Keyboard.Focus(field);
      search.Open();
    }
    static void Hide(bool back) { // back: nothing was chosen, so the window from before gets the keyboard again
      if (!window.IsVisible) return; up = false;
      if (back && before != IntPtr.Zero) Win32.SetForegroundWindow(before); if (!window.IsVisible) return; // that has hidden it already
      window.Hide(); News.Again(); Win32.Listen(IntPtr.Zero); search.End(); Part<Border>("Web").Child = null; if (pages != null) pages.Dispose(); pages = null;
      window.Dispatcher.BeginInvoke(DispatcherPriority.ApplicationIdle, new Action(() => { if (!window.IsVisible) Marshal.CleanupUnusedObjectsInCurrentContext(); })); // nobody types here now
    }
  }
}
