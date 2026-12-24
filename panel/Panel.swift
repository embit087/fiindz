// Fiindz Panel: Option+F over any Terminal tab opens a search box in the middle of that window.
// ← and → switch between the open tabs, the past Claude Code sessions, the codebases, the groups (windows), the frames, the server,
// the inbox and the claude.ai artifacts. Enter goes to the tab, continues the session in a new tab, opens a new tab in the codebase's
// folder, shows that window and minimizes the others, opens the artifact in the browser, or goes into the frame in a new
// tab. The highlighted artifact or frame is shown beside the list, from a page fiindz keeps.
// It only draws and takes keys. Listing, ranking, switching and resuming is `fiindz tty --serve` (bin/fiindz.mjs),
// started when the panel opens and ended when it closes.
//
// The hotkey is registered only while Terminal is the active app, so Option+F keeps its meaning everywhere else.
// The panel does not activate this app: Terminal stays in front and gets the keyboard back when the panel closes.

// `FiindzPanel --split <window id>…` (used by the panel and by `fiindz tty`) moves those tabs into a window of their own;
// `--windows` prints the tabs of every window.

import AppKit
import Carbon.HIToolbox
import SwiftUI
import UniformTypeIdentifiers
import WebKit

let terminalID = "com.apple.Terminal"
let panelSize = NSSize(width: 940, height: 440) // six rows and half of the next, which shows that the list goes on
let previewSize = NSSize(width: 1280, height: 760) // with the page of an artifact or a frame beside the list; less on a small screen
let listWidth: CGFloat = 400 // of the artifacts and the frames, left of the page

// MARK: - moving tabs into their own window

// Terminal has no command for this, so it is done with its Window menu, which needs the Accessibility permission:
// "Move Tab to New Window" for each tab, then "Merge All Windows". Merging leaves minimized windows alone, so every
// other window is minimized for that moment and comes back afterwards. What runs in the tabs is not touched.
@_silgen_name("_AXUIElementGetWindow") func axWindowID(_ e: AXUIElement, _ id: UnsafeMutablePointer<CGWindowID>) -> AXError

struct Splitter {
  struct Window { let element: AXUIElement, id: CGWindowID, frame: CGRect, minimized: Bool, tabs: Int }
  struct Problem: Error { let text: String }
  let app: AXUIElement

  init() throws {
    guard AXIsProcessTrusted() else { throw Problem(text: "needs System Settings › Privacy & Security › Accessibility") }
    guard let t = NSRunningApplication.runningApplications(withBundleIdentifier: terminalID).first else { throw Problem(text: "Terminal is not running") }
    app = AXUIElementCreateApplication(t.processIdentifier)
    AXUIElementSetMessagingTimeout(app, 3)
  }
  func get(_ e: AXUIElement, _ name: String) -> AnyObject? {
    var v: AnyObject?
    return AXUIElementCopyAttributeValue(e, name as CFString, &v) == .success ? v : nil
  }
  func children(_ e: AXUIElement) -> [AXUIElement] { get(e, kAXChildrenAttribute) as? [AXUIElement] ?? [] }
  func window(_ e: AXUIElement) -> Window {
    var id: CGWindowID = 0, p = CGPoint.zero, s = CGSize.zero
    _ = axWindowID(e, &id)
    if let v = get(e, kAXPositionAttribute) { AXValueGetValue(v as! AXValue, .cgPoint, &p) }
    if let v = get(e, kAXSizeAttribute) { AXValueGetValue(v as! AXValue, .cgSize, &s) }
    let bar = children(e).first { get($0, kAXRoleAttribute) as? String == kAXTabGroupRole }
    return Window(element: e, id: id, frame: CGRect(origin: p, size: s), minimized: get(e, kAXMinimizedAttribute) as? Bool ?? false,
                  tabs: bar.flatMap { (get($0, kAXTabsAttribute) as? [AXUIElement])?.count } ?? 1)
  }
  func windows() -> [Window] { (get(app, kAXWindowsAttribute) as? [AXUIElement] ?? []).map(window) }
  func front() -> Window? { get(app, kAXFocusedWindowAttribute).map { window($0 as! AXUIElement) } }
  // The names in each tab bar, with the window id of the tab in front
  func bars() -> [[String: Any]] {
    windows().map { w in
      let bar = children(w.element).first { get($0, kAXRoleAttribute) as? String == kAXTabGroupRole }
      let tabs = bar.flatMap { get($0, kAXTabsAttribute) as? [AXUIElement] } ?? []
      return ["id": Int(w.id), "tabs": tabs.map { get($0, kAXTitleAttribute) as? String ?? "" }]
    }
  }
  func wait(_ seconds: Double, _ done: () -> Bool) -> Bool {
    let end = Date().addingTimeInterval(seconds)
    while Date() < end { if done() { return true }; RunLoop.current.run(until: Date().addingTimeInterval(0.04)) }
    return done()
  }
  func minimize(_ w: Window, _ on: Bool) { AXUIElementSetAttributeValue(w.element, kAXMinimizedAttribute as CFString, on as CFBoolean) }
  func choose(_ action: String) -> Bool { // a menu item by its action, so it works in every language
    guard let bar = get(app, kAXMenuBarAttribute) else { return false }
    for menu in children(bar as! AXUIElement) {
      for item in children(menu).flatMap(children) where get(item, kAXIdentifierAttribute) as? String == action {
        return wait(1.5) { get(item, kAXEnabledAttribute) as? Bool == true } && AXUIElementPerformAction(item, kAXPressAction as CFString) == .success
      }
    }
    return false
  }
  // Each tab is a window of its own to AppleScript; raising that window selects the tab. → was its window minimized?
  func select(_ id: CGWindowID) throws -> Bool {
    var error: NSDictionary?
    let script = NSAppleScript(source: "tell application \"Terminal\"\nset w to window id \(id)\nset m to miniaturized of w\nif m then set miniaturized of w to false\nset frontmost of w to true\nactivate\nreturn m\nend tell")
    let was = script?.executeAndReturnError(&error).booleanValue ?? false
    guard error == nil, wait(2.5, { front()?.id == id }) else { throw Problem(text: "one of the tabs could not be reached; it may have been closed") }
    return was
  }

  func split(_ ids: [CGWindowID]) throws {
    var away = Set<CGWindowID>() // windows that were minimized before and go back there
    for id in ids {
      let wasMinimized = try select(id)
      guard let w = front(), w.tabs > 1 else { continue }
      guard choose("moveTabToNewWindow:"), wait(2.5, { front()?.id == id && front()?.tabs == 1 }) else { throw Problem(text: "Terminal did not move a tab to a new window") }
      if wasMinimized { away.formUnion(windows().filter { !$0.minimized && $0.frame.origin == w.frame.origin && !ids.contains($0.id) }.map(\.id)) }
    }
    let others = windows().filter { !$0.minimized && !ids.contains($0.id) }
    if ids.count > 1 {
      others.forEach { minimize($0, true) }
      defer { others.filter { !away.contains($0.id) }.forEach { minimize($0, false) } }
      guard wait(4, { !windows().contains { !$0.minimized && !ids.contains($0.id) } }) else { throw Problem(text: "the other windows could not be put aside; the tabs are in separate windows") }
      _ = try select(ids[0])
      guard choose("mergeAllWindows:"), wait(4, { front()?.tabs == ids.count }) else { throw Problem(text: "the tabs are out, but Terminal did not join them into one window") }
    } else { others.filter { away.contains($0.id) }.forEach { minimize($0, true) } }
    _ = wait(1.5) { !others.contains { o in !away.contains(o.id) && window(o.element).minimized } }
    _ = try select(ids[0])
  }
}

// MARK: - fiindz tty --serve

enum Mode: String, CaseIterable {
  case tabs, past, code, groups, frames, server, inbox, artifacts
  var wide: Bool { self == .artifacts || ours } // with a page beside the list
  var ours: Bool { self == .frames || says } // and that page is made by fiindz
  var says: Bool { self == .server || self == .inbox } // each row says itself what its keys do
  var above: Mode { self == .server ? .frames : self } // the server is in the frames: a row there leads to it, and esc back
}
struct Maker: Decodable, Equatable { let title: String, open: Bool, blocked: String? } // blocked: why it cannot go on
struct Row: Decodable, Identifiable, Equatable {
  let id: String, title: String, folder: String, used: String, now: String
  let here: Bool, top: Bool, fits: Bool // top: one of the five best matches; fits: is about what was searched
  let match: Double?
  let blocked: String? // why this one cannot be opened
  let live: Bool? // a codebase with a dev server running
  let link: String? // an artifact's address
  let from: Maker? // the session that made this artifact
  let group: Bool? // a group of artifacts, not one artifact
  let open: Bool? // a past session that is still open somewhere
  let session: Bool? // Claude was asked something in it, so it is kept in the past sessions
  let kind: String?, mine: Bool? // in the frames: "back" to where you were, a "letter", or a "frame", your own or that of someone else
  let does: String?, stays: Bool?, asks: Bool? // in the list of the server: what ↩ does, whether it does it here, without a tab, and whether it shows first what that opens
  let away: String?, means: String? // what ⌘⌫ does there, and what that means
  let list: String? // it leads to this list
}
// What is shown in the middle of the panel, and done only after a yes. sure: what the yes is a yes to
struct Asking: Equatable { let id: String, title: String, does: String, blocks: [Block], sure: String, at: Date }
struct Block: Decodable, Equatable { let title: String, items: [Item]?, lines: [String]? }
struct Item: Decodable, Equatable { let what: String, name: String, note: String, state: String }
// What a new session will start from; from any list, kept while the list and the search change.
struct Pick: Equatable { let id: String, mode: Mode, title: String, group: Bool }
struct Reply: Decodable {
  let type: String
  let id: Int?, count: Int?, server: Int?, inbox: Int? // the last three: what is new in the frames, in the list of the server, and in the inbox
  let final: Bool?, ranked: Bool?, weak: Bool?, plain: Bool? // plain: no model was asked, so these rows were on screen already
  let note: String?
  let rows: [Row]?
  let about: String? // in the place of the page: what this list is for, as long as nothing is in it
  let traced: Bool? // the sessions have been read, so an artifact without one was not made on this computer
  let page: String?, state: String?, dir: String?, rev: Double?, title: String? // the copy of an artifact's page, or what is in a frame
  let group: String? // the group of artifacts to show now
  let ids: [String]?, left: [String]?, ask: [String]?, why: String? // closed or deleted, not done, to confirm again, and why
  let does: String?, blocks: [Block]?, sure: String? // what a server opens, before it starts
  let total: Int?, outside: Int?, tabs: [String: String]? // where Claude is working, and for how long
}
// The artifact or the frame beside the list. dir: the folder of its page, nil while there is none. title: when it is not that of the row
struct Page: Equatable { let id: String, state: String, dir: String?, rev: Double, note: String, title: String? }

final class Service {
  private let process = Process(), input = Pipe(), output = Pipe()
  private var buffer = Data()

  init?(onReply: @escaping (Reply) -> Void, onExit: @escaping () -> Void) {
    let info = Bundle.main.infoDictionary ?? [:]
    guard let node = info["FiindzNode"] as? String, let script = info["FiindzScript"] as? String else { return nil }
    process.executableURL = URL(fileURLWithPath: node)
    process.arguments = [script, "tty", "--serve"]
    process.environment = ProcessInfo.processInfo.environment.merging(["FIINDZ_PANEL_HAS": "inbox,server"]) { $1 } // so the letters are not among the frames, and the server is
    process.standardInput = input
    process.standardOutput = output
    process.standardError = FileHandle.nullDevice
    output.fileHandleForReading.readabilityHandler = { [weak self] handle in
      let data = handle.availableData
      if data.isEmpty { handle.readabilityHandler = nil; return }
      DispatchQueue.main.async {
        guard let self else { return }
        self.buffer.append(data)
        while let nl = self.buffer.firstIndex(of: 10) {
          let line = self.buffer[self.buffer.startIndex..<nl]
          if let reply = try? JSONDecoder().decode(Reply.self, from: line) { onReply(reply) }
          self.buffer.removeSubrange(self.buffer.startIndex...nl)
        }
      }
    }
    process.terminationHandler = { _ in DispatchQueue.main.async(execute: onExit) }
    do { try process.run() } catch { return nil }
  }

  func send(_ message: [String: Any]) {
    guard process.isRunning, var data = try? JSONSerialization.data(withJSONObject: message) else { return }
    data.append(10)
    try? input.fileHandleForWriting.write(contentsOf: data)
  }
  func stop() { if process.isRunning { process.terminate() } }
}

// MARK: - state

final class Search: ObservableObject {
  @Published var text = ""
  @Published var rows: [Row] = []
  @Published var selected: String? { didSet {
    guard selected != oldValue else { return }
    if mode.wide, let id = selected { service?.send(["preview": id, "mode": mode.rawValue]) }
  } }
  @Published var group: String? // the group of artifacts on screen; nil: all of them
  @Published var page: Page?
  @Published var about = ""
  @Published var working: [String: String] = [:] // tab → how long Claude has been working there
  @Published var workingNote = ""
  @Published var news = 0 // frames from others that nobody has looked at yet
  @Published var letters = 0 // and what they wrote
  @Published var joined = 0 // and people, in the list of the server
  @Published var note = ""
  @Published var busy = false
  @Published var ranked = false
  @Published var mode = Mode.tabs
  @Published var marked: [String] = [] // tabs to move into their own window, or artifacts to group; kept while the search changes
  @Published var problem = ""
  @Published var asking: Asking?
  @Published var line = 0 // the first one of it that is seen
  @Published var asked: [String] = [] // picked to close or delete (red); kept while the highlight moves and the search changes
  @Published var removing: Set<String> = [] // on its way out
  @Published var scope: [Pick] = []
  @Published var title: String? // the name of a group, while it is typed; nil: what is typed is a search
  var close: () -> Void = {}, reopen: () -> Void = {}, resize: () -> Void = {}
  var allowed: () -> Bool = { AXIsProcessTrustedWithOptions([kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary) }

  private var service: Service?
  private var query = 0          // the newest question; older answers are ignored
  private var moved = false      // the highlight was placed by hand, so a late answer must not take it away
  private var goWhenReady = false, markWhenReady = false
  private var wanted: String? // the row to begin with, when it is there
  private var leaving = false, traced = false
  private var sharedToo = false // the question said that other people can open the artifact
  private var armed = false // ↩ does it at once; after a new search it asks again first, because there ↩ usually opens something
  private var seen: [String: Row] = [:] // every row of this list so far: what was picked can be off the screen by now
  private var name = "" // the search the first tab was marked with
  private var opened = 0
  let pages = Pages()

  func open() {
    text = ""; query = 0; moved = false; goWhenReady = false; markWhenReady = false; leaving = false; traced = false; ranked = false; marked = []; problem = ""; asked = []; removing = []; scope = []; asking = nil; title = nil
    seen = [:] // until the new list is there nothing can be closed: macOS gives the number of a closed tab to the next one
    if mode != .tabs { mode = .tabs; rows = [] }
    group = nil; page = nil; working = [:]; workingNote = ""
    busy = true; note = "reading the open tabs…"
    selected = rows.first?.id
    opened += 1
    let mine = opened // a service from an earlier opening may still be finishing; it must not speak for this one
    service = Service(onReply: { [weak self] in if self?.opened == mine { self?.received($0) } }, onExit: { [weak self] in
      guard let self, self.opened == mine, self.busy, !self.leaving else { return }
      self.busy = false
      if self.note.hasSuffix("…") { self.note = "fiindz stopped; press ⌥F twice to try again" }
    })
    if service == nil { busy = false; note = "cannot start fiindz; run: fiindz --panel on" }
  }
  // It ends in the first list, where it begins again: then the page of the list it was in goes too, and is made anew when it is wanted
  func end() { service?.stop(); service = nil; page = nil; title = nil; if !text.isEmpty { rows = []; ranked = false }; if mode != .tabs { mode = .tabs; rows = [] } }

  var shown: String { title ?? text } // in the field
  func typed(_ value: String) {
    guard value != shown else { return }
    if title != nil { title = value; problem = ""; return }
    let wasNumber = rowNumber != nil
    text = value; asking = nil
    goWhenReady = false; markWhenReady = false; problem = ""; armed = false
    if let n = rowNumber { selected = rows[n - 1].id; moved = true; return } // "2" picks row 2 of the list on screen
    if value.isEmpty && wasNumber && query == 0 { return }
    ask(now: false)
  }
  // A bare number means a row only while no other search has been typed.
  var rowNumber: Int? {
    guard let n = Int(text), n >= 1, n <= rows.count, !ranked else { return nil }
    return n
  }
  private var searched: String { rowNumber == nil ? text.trimmingCharacters(in: .whitespacesAndNewlines) : "" }
  // What the marked tabs will be called as a group: always a search. Empty: they only move, and are no group.
  var groupName: String { marked.isEmpty || name.isEmpty ? searched : name }
  func step(_ by: Int) {
    if asking != nil { NSSound.beep(); return }
    let all = Mode.allCases.filter { $0.above == $0 }
    show(all[(all.firstIndex(of: mode.above)! + by + all.count) % all.count])
  }
  // The words stay, so the same search runs on the other list.
  func show(_ next: Mode, at row: String? = nil) {
    wanted = row
    guard next != mode, !leaving else { return }
    keep(); seen = [:]; asking = nil; title = nil
    let grows = mode.wide != next.wide
    mode = next; rows = []; selected = nil; page = nil; about = ""; group = nil; ranked = false; goWhenReady = false; markWhenReady = false; marked = []; problem = ""
    ask(now: false)
    if text.isEmpty { note = next == .past ? "reading past sessions…" : next == .code ? "reading the codebases…" : next == .groups ? "reading the groups…" : next == .artifacts ? "asking claude.ai for your artifacts…" : next == .frames ? "reading the frames…" : next == .server ? "asking the server…" : next == .inbox ? "reading what came…" : "reading the open tabs…" }
    if grows { resize() }
  }
  private func ask(now: Bool) {
    if !now { query += 1; moved = false }
    busy = true; note = text.trimmingCharacters(in: .whitespaces).isEmpty ? "" : "searching…"
    service?.send(["id": query, "q": text, "now": now, "mode": mode.rawValue, "in": group ?? ""])
  }

  private func received(_ r: Reply) {
    switch r.type {
    case "gone":
      let why = r.note ?? "that tab has been closed"
      let was = mode
      leaving = false; NSSound.beep(); reopen(); if was.ours { show(was) }; problem = why
    case "went": service?.stop()
    case "grouped": showGroup(r.group)
    case "done": problem = ""; note = r.note ?? ""
    case "asks":
      guard let id = r.page, id == selected, mode == .server, let blocks = r.blocks, let sure = r.sure else { return }
      problem = ""; line = 0; asking = Asking(id: id, title: r.title ?? "", does: r.does ?? "go on", blocks: blocks, sure: sure, at: Date())
    case "failed": problem = r.note ?? "that did not work"; NSSound.beep()
    case "removed":
      let gone = r.ids ?? []
      removing.subtract(gone + (r.left ?? []))
      marked.removeAll { gone.contains($0) }; asked.removeAll { gone.contains($0) }
      if let at = rows.firstIndex(where: { $0.id == selected }), gone.contains(rows[at].id) { // on to the next one that stays
        selected = (rows[at...] + rows[..<at].reversed()).first { !gone.contains($0.id) }?.id; moved = true
      }
      rows.removeAll { gone.contains($0.id) }
      if let said = r.note { note = said }
      if let why = r.why { problem = why; NSSound.beep() }
      if let ids = r.ask, mode == .artifacts, asked.isEmpty { asked = ids; sharedToo = true; armed = true }
    case "page":
      guard let id = r.page, id == selected else { return }
      page = Page(id: id, state: r.state ?? "none", dir: r.dir, rev: r.rev ?? 0, note: r.note ?? "", title: r.title)
    case "news": news = r.count ?? 0; joined = r.server ?? 0; letters = r.inbox ?? 0
    case "working":
      working = r.tabs ?? [:]
      let n = r.total ?? 0, outside = r.outside ?? 0
      workingNote = n == 0 ? "" : "\(n) working" + (outside > 0 ? " (\(outside) not in Terminal)" : "")
    case "error": busy = false; note = r.note ?? "fiindz failed"
    case "rows":
      guard r.id == query, let fresh = r.rows else { return }
      let final = r.final ?? true
      if !final && !fresh.contains(where: \.top) { return } // nothing matched yet: keep what is on screen until the answer
      rows = fresh
      for row in fresh { seen[row.id] = row }
      ranked = r.ranked ?? false; traced = traced || r.traced == true; about = fresh.isEmpty ? r.about ?? "" : ""
      if !(moved && fresh.contains { $0.id == selected }) { selected = (fresh.first { $0.id == wanted } ?? fresh.first { $0.list == nil || $0.top } ?? fresh.first)?.id; moved = false }
      wanted = nil
      guard final else { return }
      busy = false
      note = r.note ?? (r.weak == true ? "nothing matches well; these are the closest" : fresh.isEmpty ? "no tab mentions this" : r.count.map { "\($0) tabs open" } ?? "")
      if markWhenReady { markWhenReady = false; markMatches() }
      if goWhenReady {
        goWhenReady = false
        // Enter was pressed before the answer came: go only when it is clear which tab is meant
        let top = fresh.first?.match ?? 0, next = fresh.dropFirst().first?.match ?? 0
        if ranked && r.weak != true && top >= 0.6 && top - next >= 0.3 || r.plain == true && fresh.first?.top == true && (mode == .tabs || mode == .groups) { go(fresh.first) }
        else if mode == .past, fresh.first?.top == true { note = "↩ again continues the highlighted one" }
        else if mode == .code || mode.wide, fresh.first?.top == true { note = "↩ again opens the highlighted one" }
      }
    default: break
    }
  }

  func move(_ step: Int) {
    if let asking { line = min(max(line + step, 0), max(asking.blocks.reduce(0) { $0 + 1 + ($1.items?.count ?? 0) + ($1.lines?.count ?? 0) } - 1, 0)); return }
    guard !rows.isEmpty else { return }
    let at = rows.firstIndex { $0.id == selected } ?? (step > 0 ? -1 : 0)
    selected = rows[(at + step + rows.count) % rows.count].id
    moved = true; goWhenReady = false
  }
  func page(_ step: Int) { // one screenful, stopping at the ends
    if asking != nil { return move(step * 6) }
    guard !rows.isEmpty else { return }
    let at = rows.firstIndex { $0.id == selected } ?? 0
    selected = rows[min(max(at + step * 6, 0), rows.count - 1)].id
    moved = true; goWhenReady = false
  }
  // ⇥ marks the highlighted tab and moves on; once something is picked to delete it picks more of that
  func mark() {
    if asking != nil || title != nil { NSSound.beep(); return }
    if !asked.isEmpty { _ = remove(); if selected != rows.last?.id { move(1) }; return }
    if !scope.isEmpty { pick(); if selected != rows.last?.id { move(1) }; return }
    guard mode == .tabs || mode == .past || mode == .artifacts || highlighted?.kind == "frame", let id = selected, highlighted?.group != true, !removing.contains(id) else { NSSound.beep(); return }
    problem = ""; goWhenReady = false
    if marked.isEmpty || name.isEmpty { name = searched }
    if let at = marked.firstIndex(of: id) { marked.remove(at: at) } else { marked.append(id) }
    if id != rows.last?.id { move(1) }
  }
  private func markMatches() {
    let fits = rows.filter(\.fits).map(\.id)
    name = searched
    marked = !fits.isEmpty ? fits : highlighted?.group == true ? [] : [selected].compactMap { $0 }
    if marked.isEmpty { problem = "nothing here to mark" }
  }
  var highlighted: Row? { rows.first { $0.id == selected } }
  // One group of artifacts, or all of them again with the group just left highlighted.
  func showGroup(_ next: String?) {
    let left = group
    group = next; text = ""; marked = []; problem = ""; page = nil; asked = []
    ask(now: false)
    if next == nil, let left { selected = "group:\(left)"; moved = true } else { selected = nil }
  }
  // ⌘S puts the highlighted row, or the marked ones, in the scope of a new session, or takes it out again. It works in every
  // list and a group counts as all that is in it; ↩ then starts Claude with them.
  func pick() {
    let ids = marked.isEmpty ? [selected].compactMap { $0 } : marked, found = ids.compactMap { seen[$0] }
    guard !leaving, asked.isEmpty, !found.isEmpty, removing.isDisjoint(with: ids), !mode.ours else { NSSound.beep(); return }
    problem = ""; goWhenReady = false; markWhenReady = false; marked = []
    for row in found {
      if let at = scope.firstIndex(where: { $0.id == row.id && $0.mode == mode }) { scope.remove(at: at) }
      else { scope.append(Pick(id: row.id, mode: mode, title: row.title, group: row.group == true || mode == .groups)) }
    }
  }
  func inScope(_ row: Row) -> Bool { scope.contains { $0.id == row.id && $0.mode == mode } }
  // The open tabs among them: they can also be closed, or grouped. Only those of this list as it is now
  var pickedTabs: [String] { mode == .tabs ? scope.filter { $0.mode == .tabs && seen[$0.id] != nil }.map(\.id) : [] }
  // "1 artifact, 1 codebase, 2 sessions"
  var scopeNote: String {
    let of: [(String, [Pick])] = [("artifact", scope.filter { $0.mode == .artifacts && !$0.group }), ("codebase", scope.filter { $0.mode == .code }), ("session", scope.filter { $0.mode == .tabs || $0.mode == .past }), ("group", scope.filter(\.group))]
    return of.filter { !$0.1.isEmpty }.map { "\($0.1.count) \($0.0)\($0.1.count == 1 ? "" : "s")" }.joined(separator: ", ")
  }
  private func start() { leave(["start": scope.map { ["id": $0.id, "mode": $0.mode.rawValue] }]) }
  // The service lives on past the close: it still has to switch, open or move something.
  private func leave(_ message: [String: Any], for seconds: Double = 20) {
    guard let service, !leaving else { NSSound.beep(); return }
    leaving = true
    self.service = nil
    service.send(message)
    close()
    DispatchQueue.main.asyncAfter(deadline: .now() + seconds) { service.stop() }
  }
  // ⌘⌫ picks the highlighted row to be closed (tabs) or deleted (past sessions, artifacts, a group of artifacts, frames), or lets it
  // go again. The first time it takes the marked rows, or the tabs picked with ⌘S, when there are any. What is picked stays picked, so more can be
  // added, also from another search; ↩ then does it. In a text field ⌘⌫ deletes the text, and who wants that presses it
  // twice: here that picks nothing. Inside a group it takes the artifact out, which needs no question.
  // False: not for this list, delete text as usual.
  func remove() -> Bool {
    guard title == nil, mode == .tabs || mode == .past || mode.wide else { return false }
    let tabs = pickedTabs, ids = !asked.isEmpty || marked.isEmpty && tabs.isEmpty ? [selected].compactMap { $0 } : marked.isEmpty ? tabs : marked, picked = ids.compactMap { seen[$0] }
    func no(_ why: String = "") -> Bool { problem = why; NSSound.beep(); return true }
    guard let service, !leaving, !picked.isEmpty, removing.isDisjoint(with: ids), !picked.contains(where: { $0.kind == "back" || $0.kind == "server" && mode == .frames || $0.away == nil && mode.says }) else { return no() }
    if !scope.isEmpty, asked.isEmpty, tabs.isEmpty { return no("esc first: you are picking what to start from") }
    problem = ""; goWhenReady = false; markWhenReady = false
    if mode == .artifacts, let group { service.send(["ungroup": ids, "name": group]); return true }
    armed = true
    if let at = asked.firstIndex(of: ids[0]) { asked.remove(at: at); drop([ids[0]]); return true }
    let open = picked.filter { $0.open == true }.count
    if open > 0 { return no(ids.count == 1 ? "it is still open; close its tab first" : "\(open) of them still open; close the tabs first") }
    if asked.count + ids.count > 1, (asked + ids).contains(where: { seen[$0]?.group == true }) { return no("a group is deleted on its own") }
    asked = mode.says ? ids : asked + ids; sharedToo = false // each of these is another thing, so one at a time
    return true
  }
  private func drop(_ ids: [String]) { marked.removeAll { ids.contains($0) }; scope.removeAll { $0.mode == mode && ids.contains($0.id) } }
  private func keep() { if !asked.isEmpty { asked = []; problem = "" } }
  private func confirmed() {
    let ids = asked
    asked = []; problem = ""
    if let row = seen[ids[0]], row.group == true { service?.send(["dissolve": row.title]); return }
    removing.formUnion(ids)
    scope.removeAll { $0.mode == mode && ids.contains($0.id) } // ↩ once more must not start Claude with what is on its way out
    service?.send(["remove": ids, "mode": mode.rawValue, "shared": sharedToo])
  }
  var askedGroup: Bool { asked.contains { seen[$0]?.group == true } }
  // What ↩ is about to do, and what that means.
  var question: (does: String, means: String)? {
    guard let first = asked.first else { return nil }
    let n = asked.count, one = seen[first], title = one.map { $0.title.count > 34 ? $0.title.prefix(33) + "…" : $0.title[...] } ?? "it"
    switch mode {
    case .tabs:
      let busy = asked.filter { working[$0] != nil }.count, kept = asked.contains { seen[$0]?.session == true }
      return (n == 1 ? "close “\(title)”" : "close \(n) tabs", busy == 0 ? (kept ? "Past sessions can continue \(n == 1 ? "it" : "the Claude ones")" : "what runs there stops") : n == 1 ? "Claude is still working there" : "Claude is still working in \(busy) of them")
    case .past: return (n == 1 ? "delete “\(title)”" : "delete \(n) sessions", n == 1 ? "it goes to the Trash" : "they go to the Trash")
    case .frames:
      if n > 1 { return ("remove these \(n) from this computer", "sessions and files stay") }
      return one?.kind == "letter" ? ("remove this letter", "only here") : ("remove “\(title)” from this computer", one?.mine == true ? "sessions and files stay" : "who made it still has it")
    case .inbox: return ("remove this conversation", one?.means ?? "")
    case .server: return ("\(one?.away ?? "remove") “\(title)”", one?.means ?? "")
    default:
      if one?.group == true { return ("delete the group “\(title)”", "its artifacts stay") }
      return (n == 1 ? "delete “\(title)” for good" : "delete \(n) artifacts for good", sharedToo ? "for everyone" : n == 1 ? "its link stops working" : "their links stop working")
    }
  }
  // ⌘↩ first marks what matches, so that it can be checked; with marks it moves those tabs into their own window, or puts
  // those artifacts in a group. Tabs without a search have no name yet, so it asks for one; those picked with ⌘S always, because
  // the search was for each of them
  func split() {
    if title != nil { if newName.isEmpty { NSSound.beep() } else { enter() }; return } // held down it comes again, before there is a name
    guard mode == .tabs || mode == .past || mode.wide, !leaving else { NSSound.beep(); return }
    if !scope.isEmpty, asked.isEmpty { if pickedTabs.isEmpty { pick() } else { askForName() }; return }
    if !asked.isEmpty || mode == .past { _ = remove(); return } // nothing to group here: pick to delete
    if mode.says { NSSound.beep(); return }
    problem = ""
    if mode == .frames { compare(); return }
    if marked.isEmpty {
      if busy && query > 0 && !text.isEmpty { markWhenReady = true; ask(now: true) } else { markMatches() }
      return
    }
    if mode == .artifacts {
      if groupName.isEmpty { problem = "type a name for the group, then ⌘↩" } else { service?.send(["group": marked, "name": groupName]) }
      return
    }
    if groupName.isEmpty { askForName(); return }
    guard mayMove() else { return }
    leave(["split": marked, "name": groupName], for: 90)
  }
  private func mayMove() -> Bool { if allowed() { return true }; problem = "allow Fiindz Panel in Accessibility, then ⌘↩ again"; return false }
  // The field is for the name now. ↩ makes the group, or without a name only the window, and esc gives the search back
  private func askForName() { if mayMove() { problem = ""; goWhenReady = false; title = "" } }
  var toGroup: [String] { pickedTabs.isEmpty ? marked : pickedTabs }
  var newName: String { (title ?? "").trimmingCharacters(in: .whitespacesAndNewlines) }
  // ⌘↩ in the frames: why two of them give two results, beside the list. One can be marked, the other one highlighted.
  private func compare() {
    let two = marked.count == 1 && highlighted?.kind == "frame" && marked[0] != selected ? marked + [selected!] : marked
    guard two.count == 2 else { problem = "mark two frames with ⇥, then ⌘↩"; NSSound.beep(); return }
    service?.send(["compare": two, "beside": selected ?? ""])
  }
  // ⌘L shares the highlighted frame, in a new tab: there one says with whom, and sees what goes along.
  func share() {
    guard mode == .frames, let row = highlighted, row.kind == "frame", asked.isEmpty, !leaving else { NSSound.beep(); return }
    guard row.mine == true else { problem = "only who made it can share it"; NSSound.beep(); return }
    leave(["share": row.id])
  }
  // ⌘M makes a frame of the highlighted session, in a new tab: there one says what belongs to it. In the frames it takes the session
  // in the tab in front.
  func make() {
    guard mode == .tabs || mode == .past || mode == .frames, asked.isEmpty, scope.isEmpty, !leaving else { NSSound.beep(); return }
    guard mode == .frames || highlighted?.session == true else { problem = "only a Claude session can become a frame"; NSSound.beep(); return }
    leave(["make": mode == .frames ? "" : selected ?? "", "mode": mode.rawValue])
  }
  func escape() {
    if asking != nil { asking = nil } else if title != nil { title = nil; problem = "" } else if !text.isEmpty { typed("") } else if !asked.isEmpty { keep() } else if !scope.isEmpty { scope = []; problem = "" } else if !marked.isEmpty { marked = []; problem = "" } else if group != nil { showGroup(nil) } else if mode.above != mode { show(mode.above, at: "sharing") } else { close() }
  }
  func enter() {
    if let yes = asking { // not with the press that has opened it, nor while it is held down
      guard Date().timeIntervalSince(yes.at) > 0.35, NSApp.currentEvent?.type != .keyDown || NSApp.currentEvent?.isARepeat == false else { return }
      self.yes(); return
    }
    if title != nil { leave(["split": toGroup, "name": newName], for: 90); return }
    if armed, !asked.isEmpty { confirmed(); return }
    if !scope.isEmpty, asked.isEmpty { start(); return }
    if let ask = question { armed = true; problem = "↩ again to \(ask.does)"; return }
    if busy && !moved && query > 0 && !text.isEmpty { goWhenReady = true; ask(now: true); return }
    go(rows.first { $0.id == selected })
  }
  func yes() { if let yes = asking { asking = nil; leave(["go": yes.id, "mode": mode.rawValue, "sure": yes.sure]) } }
  // ⌘C in the codebases: the folder's path, in the artifacts the link, and for the server its address or your words, ready to paste. False: copy the selected text.
  func copyPath() -> Bool {
    guard let path = mode == .code ? selected : mode == .artifacts || mode == .server ? rows.first(where: { $0.id == selected })?.link : nil else { return false }
    NSPasteboard.general.clearContents()
    NSPasteboard.general.setString(path, forType: .string)
    close()
    return true
  }
  // A click opens the row, or picks it once something is picked to delete.
  func click(_ row: Row) { if title != nil { NSSound.beep() } else if !scope.isEmpty, asked.isEmpty { selected = row.id; moved = true; pick() } else if asked.isEmpty { go(row) } else { selected = row.id; moved = true; _ = remove() } }
  func go(index: Int) { if rows.indices.contains(index) { go(rows[index]) } }
  func go(_ row: Row?) {
    guard let row, service != nil, !leaving, !removing.contains(row.id) else { NSSound.beep(); return }
    keep()
    if row.group == true { showGroup(row.title); return }
    if let next = row.list.flatMap(Mode.init) { text = ""; show(next); return }
    if let why = row.blocked { note = why; NSSound.beep(); return }
    if row.asks == true { problem = ""; service?.send(["asks": row.id, "mode": mode.rawValue]); return }
    if row.stays == true { problem = ""; service?.send(["act": row.id, "mode": mode.rawValue]); return }
    leave(["go": row.id, "mode": mode.rawValue])
  }
  // ⌘R goes back to the session that made the highlighted artifact: to its tab, or it goes on in a new one.
  func goBack() {
    guard mode == .artifacts, let row = highlighted, row.group != true, !leaving else { NSSound.beep(); return }
    let none = traced ? "no session on this computer made it" : "still reading the sessions, try again"
    if let why = !scope.isEmpty ? "esc first: you are picking what to start from" : row.from == nil ? none : row.from?.blocked { problem = why; NSSound.beep(); return }
    keep()
    leave(["go": row.id, "mode": mode.rawValue, "back": true])
  }
}

// MARK: - view

extension Color {
  static let ink = Color(white: 0.92), faint = Color(white: 0.92).opacity(0.5)
  static let accent = Color(red: 0.49, green: 0.81, blue: 0.84), good = Color(red: 0.55, green: 0.80, blue: 0.53), bad = Color(red: 0.95, green: 0.50, blue: 0.47)
  static let start = Color(red: 1.0, green: 0.71, blue: 0.12)
}

struct SearchField: NSViewRepresentable {
  @ObservedObject var search: Search

  func makeNSView(context: Context) -> NSTextField {
    let f = NSTextField()
    f.isBordered = false; f.drawsBackground = false; f.focusRingType = .none
    f.font = .monospacedSystemFont(ofSize: 17, weight: .regular)
    f.textColor = NSColor(white: 0.95, alpha: 1)
    f.cell?.usesSingleLineMode = true; f.cell?.isScrollable = true
    f.delegate = context.coordinator
    return f
  }
  func updateNSView(_ f: NSTextField, context: Context) {
    let composing = (f.currentEditor() as? NSTextView)?.hasMarkedText() ?? false
    if !composing && f.stringValue != search.shown { f.stringValue = search.shown }
    let hint = search.title != nil ? "What is this group called?" : [Mode.tabs: "Which tab? Say what it was about", .past: "Which one? Say what it was about", .code: "Which codebase? Name or port", .groups: "Which group?", .artifacts: search.group == nil ? "Which artifact?" : "Which one in this group?", .frames: "Which frame? Say what it is for", .server: "Who? Or paste an invitation", .inbox: "What was it about?"][search.mode]!
    // while there is text the field's editor keeps the placeholder it started with, so it is set when the text is gone
    guard search.shown.isEmpty, context.coordinator.hint != hint else { return }
    context.coordinator.hint = hint
    f.placeholderAttributedString = nil
    f.placeholderAttributedString = NSAttributedString(string: hint, attributes: [
      .font: NSFont.monospacedSystemFont(ofSize: 17, weight: .regular), .foregroundColor: NSColor(white: 1, alpha: 0.32)])
    f.setAccessibilityLabel(hint)
  }
  func makeCoordinator() -> Coordinator { Coordinator(search) }

  final class Coordinator: NSObject, NSTextFieldDelegate {
    let search: Search
    var hint = "" // the placeholder on screen
    init(_ s: Search) { search = s }
    func controlTextDidChange(_ n: Notification) {
      guard let f = n.object as? NSTextField else { return }
      if (f.currentEditor() as? NSTextView)?.hasMarkedText() == true { return } // Chinese input not committed yet
      search.typed(f.stringValue)
    }
    func control(_ c: NSControl, textView: NSTextView, doCommandBy s: Selector) -> Bool {
      switch s {
      case #selector(NSResponder.moveUp(_:)): search.move(-1)
      case #selector(NSResponder.moveDown(_:)): search.move(1)
      case #selector(NSResponder.scrollPageUp(_:)), #selector(NSResponder.pageUp(_:)): search.page(-1)
      case #selector(NSResponder.scrollPageDown(_:)), #selector(NSResponder.pageDown(_:)): search.page(1)
      // plain arrows change the list; ⌥ and ⌘ with an arrow still move the cursor in the text
      case #selector(NSResponder.moveLeft(_:)), #selector(NSResponder.moveRight(_:)):
        if search.title != nil { return false } // in a name they move the cursor too
        search.step(s == #selector(NSResponder.moveLeft(_:)) ? -1 : 1)
      case #selector(NSResponder.insertNewline(_:)): search.enter()
      case #selector(NSResponder.cancelOperation(_:)): search.escape()
      case #selector(NSResponder.insertTab(_:)): search.mark()
      case #selector(NSResponder.insertBacktab(_:)): break
      default: return false
      }
      return true
    }
  }
}

struct RowView: View {
  let row: Row, number: Int, on: Bool, ranked: Bool, found: Bool, marked: Bool
  var working: String? = nil
  var picked = false // part of what a new session starts from
  var asked = false, leaving: String? = nil // ↩ closes or deletes it; what is being done to it
  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 12) {
      Text(picked ? "+" : marked ? "✓" : "\(number)").fontWeight(marked || picked ? .bold : .regular).foregroundStyle(picked ? Color.start : marked ? Color.good : on ? Color.ink : Color.faint).fixedSize().frame(width: 26, alignment: .trailing)
      VStack(alignment: .leading, spacing: 3) {
        HStack(spacing: 10) {
          if let icon = row.group == true ? "folder" : row.kind == "letter" ? (row.live == true ? "envelope.badge" : "envelope") : row.kind == "back" ? "arrow.uturn.left" : row.kind == "server" ? "person.2" : nil { Image(systemName: icon).foregroundStyle(row.kind == "letter" && row.live == true ? Color.start : on ? Color.accent : Color.faint) }
          Text(row.title).foregroundStyle(asked ? (on ? Color.ink : Color.bad) : on ? Color.accent : Color.ink).lineLimit(1)
          Text(row.here ? "this tab" : row.folder).font(.system(size: 11, design: .monospaced)).foregroundStyle(Color.faint).lineLimit(1).truncationMode(.head).layoutPriority(-1)
        }
        Text(row.now).font(.system(size: 12)).foregroundStyle(Color.ink.opacity(on ? 0.75 : 0.5)).lineLimit(1)
      }
      Spacer(minLength: 8)
      VStack(alignment: .trailing, spacing: 3) {
        if ranked, let m = row.match, m > 0 { Text("\(Int((m * 100).rounded()))%").foregroundStyle(m >= 0.5 ? Color.good : Color.faint) }
        Text(leaving ?? working.map { "working \($0)" } ?? row.used).font(.system(size: 11, design: .monospaced)).foregroundStyle(working != nil || row.live == true ? Color.good : Color.faint).fixedSize()
      }
    }
    .font(.system(size: 13, design: .monospaced))
    .padding(.horizontal, 12).padding(.vertical, 8)
    .opacity(leaving != nil ? 0.4 : found && !row.top && !on && !marked && !asked && !picked ? 0.45 : 1)
    .background(RoundedRectangle(cornerRadius: 8).fill(asked ? Color.bad.opacity(on ? 0.42 : 0.2) : picked ? Color.start.opacity(on ? 0.34 : 0.18) : on ? Color.white.opacity(0.15) : marked ? Color.good.opacity(0.13) : row.top ? Color.accent.opacity(0.09) : .clear))
    .contentShape(Rectangle())
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(on ? [.isButton, .isSelected] : .isButton)
  }
}

// A key and what it does. The keys are drawn as symbols, larger than the words: as letters they were too small to read.
struct Hint: View {
  let keys: String, label: String
  static let symbols: [Character: String] = ["↩": "return", "⇥": "arrow.right.to.line", "↔": "arrow.left.and.right", "⌘": "command", "⌫": "delete.left"]
  var body: some View {
    HStack(spacing: 7) {
      HStack(spacing: 2) {
        if keys.contains(where: { Hint.symbols[$0] != nil }) {
          ForEach(Array(keys.enumerated()), id: \.offset) { _, c in
            if let name = Hint.symbols[c] { Image(systemName: name).font(.system(size: 15, weight: .medium)) }
            else { Text(String(c)).font(.system(size: 15, weight: .medium, design: .monospaced)) }
          }
        } else { Text(keys) }
      }
      Text(label)
    }
    .accessibilityElement(children: .ignore).accessibilityLabel("\(keys) \(label)")
  }
}

struct PanelView: View {
  @ObservedObject var search: Search
  var hints: [(keys: String, label: String)] {
    let common = [(keys: "↔", label: "switch list"), (keys: "esc", label: !search.text.isEmpty ? "clear" : search.group != nil ? "all artifacts" : search.mode.above != search.mode ? "all frames" : "close")]
    if let asking = search.asking { return [(keys: "↩", label: asking.does), (keys: "esc", label: "not now"), (keys: "↑↓", label: "scroll")] }
    func short(_ name: String) -> String { "“\(name.count > 30 ? name.prefix(29) + "…" : name)”" }
    if search.title != nil {
      let n = search.toGroup.count, name = search.newName
      return [(keys: "↩", label: name.isEmpty ? "move \(n) to \(n == 1 ? "its" : "their") own window, without a name" : "group \(n) as \(short(name))"), (keys: "esc", label: "back")]
    }
    if let ask = search.question { return [(keys: "↩", label: ask.does)] + (search.askedGroup || search.mode.says ? [] : [(keys: "⌘⌫", label: "select more")]) + [(keys: "esc", label: search.text.isEmpty ? "keep" : "clear search")] }
    let n = search.scope.count
    let tabs = search.pickedTabs.count, these = tabs > 1 ? " \(tabs)" : ""
    if n > 0 { return [(keys: "↩", label: "start Claude with \(n == 1 ? "this" : "these \(n)")")] + (tabs == 0 ? [] : [(keys: "⌘↩", label: "group\(these)"), (keys: "⌘⌫", label: "close\(these)")]) + [(keys: "⌘S", label: "add or drop"), (keys: "↔", label: "switch list"), (keys: "esc", label: search.text.isEmpty ? "drop all" : "clear search")] }
    let scope = [(keys: "⌘S", label: "start from")], frame = search.highlighted?.session == true ? [(keys: "⌘M", label: "make a frame")] : []
    let count = search.marked.count > 1 ? " \(search.marked.count)" : ""
    switch search.mode {
    case .groups: return (search.rows.isEmpty ? [] : [(keys: "↩", label: "show only this group")] + scope) + common
    case .code: return [(keys: "↩", label: "open in a new tab"), (keys: "⌘C", label: "copy path")] + scope + common
    case .past: return [(keys: "↩", label: "continue"), (keys: "⇥", label: "mark"), (keys: "⌘⌫", label: "delete\(count)")] + scope + frame + common
    case .artifacts:
      let n = search.marked.count, name = search.groupName, out = search.group.map { [(keys: "⌘⌫", label: "take out of \(short($0))")] } ?? []
      if n > 0 { return [(keys: "⌘↩", label: name.isEmpty ? "group \(n): type a name first" : "group \(n) as \(short(name))"), (keys: "⇥", label: "mark or unmark")] + (search.group == nil ? [(keys: "⌘⌫", label: "delete\(count)")] : out) }
      if search.highlighted?.group == true { return [(keys: "↩", label: "show the group"), (keys: "⌘⌫", label: "delete the group")] + scope + (name.isEmpty ? [] : [(keys: "⌘↩", label: "group")]) + common }
      return [(keys: "↩", label: "open in the browser"), (keys: "⌘C", label: "copy link"), (keys: "⌘↓", label: "scroll"), (keys: "⇥", label: "mark")] + (name.isEmpty ? [] : [(keys: "⌘↩", label: "group")]) + (search.group == nil ? [(keys: "⌘⌫", label: "delete")] : out) + scope + common
    case .tabs:
      let n = search.marked.count, name = search.groupName, unmark = (keys: "⇥", label: "mark or unmark"), shut = (keys: "⌘⌫", label: "close\(count)")
      if n == 0 { return [(keys: "↩", label: "go"), (keys: "⇥", label: "mark")] + (name.isEmpty ? [] : [(keys: "⌘↩", label: "group")]) + [shut] + scope + frame + common }
      if name.isEmpty { return [(keys: "⌘↩", label: "group\(count)"), unmark, shut] }
      return [(keys: "⌘↩", label: "group \(n) as \(short(name))"), unmark, shut]
    case .server, .inbox:
      let row = search.highlighted, does = row?.does ?? ""
      return (does.isEmpty ? [] : [(keys: "↩", label: does)]) + (row?.link == nil ? [] : [(keys: "⌘C", label: row?.kind == "you" ? "copy your words" : "copy the address")]) + (row?.away == nil ? [] : [(keys: "⌘⌫", label: row!.away!)]) + (row == nil ? [] : [(keys: "⌘↓", label: "scroll")]) + common
    case .frames:
      let n = search.marked.count, mark = (keys: "⇥", label: n > 0 ? "mark or unmark" : "mark"), away = (keys: "⌘⌫", label: "remove\(count)"), new = (keys: "⌘M", label: "new from this tab")
      if n > 0 { return [(keys: "⌘↩", label: n == 2 ? "compare the two" : n == 1 ? "compare with this one" : "two can be compared"), mark, away] }
      switch search.highlighted?.kind {
      case "back": return [(keys: "↩", label: "go back")] + common
      case "letter": return [(keys: "↩", label: "read and answer"), away] + common
      case "server": return (search.highlighted?.does.flatMap { $0.isEmpty ? nil : [(keys: "↩", label: $0)] } ?? []) + (search.highlighted?.list == nil ? [] : [new]) + [(keys: "⌘↓", label: "scroll")] + common
      case "frame": return [(keys: "↩", label: search.highlighted?.mine == true ? "go on in it" : "look, then go in")] + (search.highlighted?.mine == true ? [(keys: "⌘L", label: "share")] : []) + [(keys: "⌘↓", label: "scroll"), mark, away, new] + common
      default: return (search.busy || !search.text.isEmpty ? [] : [new]) + common
      }
    }
  }
  func tab(_ name: String, _ mode: Mode, new: Int = 0) -> some View {
    let on = search.mode.above == mode
    return (Text(name) + Text(new > 0 ? " \(new)" : "").foregroundStyle(Color.start)).font(.system(size: 11, weight: .medium, design: .monospaced)).foregroundStyle(on ? Color.ink : Color.faint).fixedSize()
      .padding(.horizontal, 8).padding(.vertical, 5)
      .background(RoundedRectangle(cornerRadius: 6).fill(Color.white.opacity(on ? 0.13 : 0)))
      .contentShape(Rectangle()).onTapGesture { search.show(mode) }
      .accessibilityLabel(new > 0 ? "\(name), \(new) new" : name)
      .accessibilityAddTraits(on ? [.isButton, .isSelected] : .isButton)
  }
  var body: some View {
    VStack(spacing: 0) {
      HStack(spacing: 10) {
        Text("›").font(.system(size: 20, weight: .medium, design: .monospaced)).foregroundStyle(Color.accent)
        if let inside = search.group ?? (search.mode == .server ? "Server" : nil) {
          HStack(spacing: 6) { Image(systemName: search.group != nil ? "folder" : "person.2"); Text(inside).lineLimit(1) }
            .font(.system(size: 13, weight: .medium, design: .monospaced)).foregroundStyle(Color.accent)
            .padding(.horizontal, 10).padding(.vertical, 5).background(RoundedRectangle(cornerRadius: 6).fill(Color.accent.opacity(0.13)))
            .frame(maxWidth: 260).fixedSize(horizontal: true, vertical: false)
        }
        SearchField(search: search).frame(height: 24)
        HStack(spacing: 2) { tab("Open tabs", .tabs); tab("Past sessions", .past); tab("Codebases", .code); tab("Groups", .groups); tab("Frames", .frames, new: search.news + search.joined); tab("Inbox", .inbox, new: search.letters); tab("Artifacts", .artifacts) }
      }
      .padding(.horizontal, 22).frame(height: 60)

      HStack(spacing: 0) {
        list.frame(maxWidth: search.mode.wide ? listWidth : .infinity)
        if search.mode.wide { PageView(search: search).padding(.trailing, 12) }
      }
      .frame(maxHeight: .infinity)
      .opacity(search.asking == nil ? 1 : 0.16).allowsHitTesting(search.asking == nil).accessibilityHidden(search.asking != nil)
      .overlay { if let asking = search.asking { AskingView(search: search, asking: asking) } }

      HStack {
        // on a small screen a key for which there is no room is left out, from the end; it would push the list and the page out of the panel
        ViewThatFits(in: .horizontal) {
          ForEach((1...hints.count).reversed(), id: \.self) { n in HStack(spacing: 18) { ForEach(hints.prefix(n), id: \.keys) { Hint(keys: $0.keys, label: $0.label) } }.fixedSize() }
        }
        .layoutPriority(1)
        Spacer(minLength: 16)
        if !search.scope.isEmpty, search.asked.isEmpty { Text(search.scopeNote).foregroundStyle(Color.start).lineLimit(1).fixedSize() }
        if search.problem.isEmpty, search.asked.isEmpty, search.scope.isEmpty, search.mode == .tabs, !search.busy, !search.workingNote.isEmpty { Text(search.workingNote).foregroundStyle(Color.good).lineLimit(1).fixedSize() }
        if search.scope.isEmpty || !search.asked.isEmpty || !search.problem.isEmpty { Text(!search.problem.isEmpty ? search.problem : search.question?.means ?? search.note).foregroundStyle(search.question != nil ? Color.bad : search.busy || !search.problem.isEmpty ? Color.accent : Color.faint).lineLimit(1).layoutPriority(2) }
      }
      .font(.system(size: 11, design: .monospaced)).foregroundStyle(Color.faint)
      .padding(.horizontal, 22).frame(height: 38)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(Color(red: 0.115, green: 0.13, blue: 0.175).opacity(0.86)) // Terminal's "Clear Dark", a little lighter
    .environment(\.colorScheme, .dark)
  }
  var list: some View {
      ScrollViewReader { scroll in
        ScrollView {
          LazyVStack(spacing: 2) {
            ForEach(Array(search.rows.enumerated()), id: \.element.id) { i, row in
              // percentages only from the model: a word-match score is not a probability
              RowView(row: row, number: i + 1, on: row.id == search.selected, ranked: search.ranked, found: search.rows.first?.top ?? false, marked: search.marked.contains(row.id), working: search.mode == .tabs ? search.working[row.id] : nil,
                      picked: search.inScope(row) && !search.asked.contains(row.id), asked: search.asked.contains(row.id), leaving: search.removing.contains(row.id) ? (search.mode == .tabs ? "closing…" : "deleting…") : nil)
                .id(row.id).onTapGesture { search.click(row) }
            }
          }
          .padding(.horizontal, 10)
        }
        .scrollIndicators(.visible)
        .onChange(of: search.selected) { _, id in if let id { scroll.scrollTo(id) } }
        .onChange(of: search.rows) { _, _ in if let id = search.selected { scroll.scrollTo(id) } }
      }
  }
}

// What is about to be opened to others, in the middle, before it is
struct AskingView: View {
  @ObservedObject var search: Search
  let asking: Asking
  func line(_ item: Item) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: 9) {
      Text(item.state == "here" ? "✓" : "−").foregroundStyle(item.state == "here" ? Color.good : Color.faint).frame(width: 10)
      Text(item.what).font(.system(size: 13, weight: .medium)).foregroundStyle(Color.ink).lineLimit(1).truncationMode(.middle)
      Text(item.name).font(.system(size: 13)).foregroundStyle(item.state == "here" ? Color.start : Color.faint).lineLimit(1).layoutPriority(1)
      Spacer(minLength: 12)
      Text(item.note).font(.system(size: 11, design: .monospaced)).foregroundStyle(Color.faint).lineLimit(1).truncationMode(.middle)
    }
    .accessibilityElement(children: .combine)
  }
  // with the number of its first line, for the arrows
  var parts: [(Block, Int)] {
    var n = 0
    return asking.blocks.map { b in defer { n += 1 + (b.items?.count ?? 0) + (b.lines?.count ?? 0) }; return (b, n) }
  }
  var all: some View {
    VStack(alignment: .leading, spacing: 15) {
      ForEach(parts, id: \.1) { b, at in
        VStack(alignment: .leading, spacing: 6) {
          Text(b.title).font(.system(size: 11, design: .monospaced)).foregroundStyle(Color.faint).id(at)
          ForEach(Array((b.items ?? []).enumerated()), id: \.offset) { i, item in line(item).id(at + 1 + i) }
          ForEach(Array((b.lines ?? []).enumerated()), id: \.offset) { i, text in
            Text(text).font(.system(size: 13)).foregroundStyle(Color.ink.opacity(b.items == nil ? 0.88 : 0.55)).fixedSize(horizontal: false, vertical: true).id(at + 1 + (b.items?.count ?? 0) + i)
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      }
    }
  }
  var body: some View {
    ZStack {
      Color.clear.contentShape(Rectangle()).onTapGesture { search.escape() }
      VStack(alignment: .leading, spacing: 0) {
        Text(asking.title).font(.system(size: 16, weight: .semibold)).foregroundStyle(Color.ink).padding(.bottom, 14)
        ScrollViewReader { scroll in
          ViewThatFits(in: .vertical) { all; ScrollView { all } }.onChange(of: search.line) { _, n in scroll.scrollTo(n, anchor: .top) }
        }
        HStack(spacing: 8) {
          button("↩", asking.does, Color.start, Color.black) { search.yes() }
          button("esc", "not now", Color.white.opacity(0.1), Color.ink) { search.escape() }
        }
        .padding(.top, 18)
      }
      .padding(24)
      .frame(width: 620)
      .background(RoundedRectangle(cornerRadius: 14).fill(Color(red: 0.19, green: 0.212, blue: 0.27)).shadow(color: .black.opacity(0.45), radius: 34, y: 14))
      .padding(.vertical, 12)
      .accessibilityElement(children: .contain).accessibilityLabel(asking.title).accessibilityAddTraits(.isModal)
    }
  }
  func button(_ keys: String, _ label: String, _ back: Color, _ ink: Color, _ does: @escaping () -> Void) -> some View {
    HStack(spacing: 8) { Text(keys).font(.system(size: 12, weight: .semibold, design: .monospaced)).opacity(0.7); Text(label).font(.system(size: 13, weight: .semibold)) }
      .foregroundStyle(ink).padding(.horizontal, 14).padding(.vertical, 8).background(RoundedRectangle(cornerRadius: 8).fill(back))
      .contentShape(Rectangle()).onTapGesture(perform: does).accessibilityElement(children: .combine).accessibilityAddTraits(.isButton)
  }
}

// MARK: - the page of an artifact

// The copy is shown under the rules the page has on claude.ai: scripts, styles and fonts from the same public hosts and
// nothing else from the network. It gets an origin of its own (page://<id>), reads only its own folder and keeps nothing.
final class Pages: NSObject, WKURLSchemeHandler, WKNavigationDelegate {
  static let hosts = ["cdnjs.cloudflare.com", "cdn.tailwindcss.com", "code.jquery.com", "unpkg.com", "cdn.plot.ly", "cdn.jsdelivr.net", "fonts.googleapis.com", "fonts.gstatic.com"]
  static var rules: WKContentRuleList?
  static func compile(then done: @escaping () -> Void) {
    if rules != nil { return done() }
    // the pattern language has no "or", so one rule for each
    let blocked = ["https?", "wss?", "ftp", "file"].map { ["trigger": ["url-filter": "^\($0):"], "action": ["type": "block"]] }
    let allowed = hosts.map { ["trigger": ["url-filter": "^https://\($0.replacingOccurrences(of: ".", with: "\\."))/", "resource-type": ["script", "style-sheet", "font"]], "action": ["type": "ignore-previous-rules"]] }
    let json = String(data: try! JSONSerialization.data(withJSONObject: blocked + allowed), encoding: .utf8)
    WKContentRuleListStore.default().compileContentRuleList(forIdentifier: "fiindz-pages-1", encodedContentRuleList: json) { list, error in
      if let error { NSLog("fiindz panel: rules for pages: %@", "\(error)") }
      rules = list
      done()
    }
  }

  // Never takes the keyboard, by a click or by a script (that part is in FloatingPanel): ↑ and ↓ stay with the list.
  final class Quiet: WKWebView {
    override var acceptsFirstResponder: Bool { false }
  }
  private(set) var view: Quiet?, era = 0 // of each view: one that was dropped is not taken for the next one
  private var wanted: Page?, shown: Page?, drawn: Page?, next: DispatchWorkItem?, late: DispatchWorkItem?, ours = false
  private var presses: Any?, pressed = Date.distantPast // the last click on the page that is shown
  var dir = "", left: () -> Void = {}, loaded: () -> Void = {}
  static let ground = Color(red: 0x26 / 255, green: 0x2b / 255, blue: 0x38 / 255) // of our own pages about frames (lib/frame/beside.mjs)

  // dark: a page of ours about a frame. WebKit is white until it has drawn a page, so there it draws no ground of its own, and the page before this
  // one stays until it has been loaded, unless that takes long. blank: there is nothing for this row
  func show(_ page: Page?, dark: Bool, blank: Bool) {
    next?.cancel()
    guard let page, let dir = page.dir, page.state == "ready" else {
      guard dark else { return }
      wanted = nil
      if blank || !ours { see(false) } else if late == nil {
        let soon = DispatchWorkItem { [weak self] in self?.see(false) }
        late = soon; DispatchQueue.main.asyncAfter(deadline: .now() + 0.25, execute: soon)
      }
      return
    }
    late?.cancel(); late = nil; wanted = page
    if same(page, drawn) { return see(true) }
    if dark != ours { see(false) } // not a frame beside an artifact, nor the other way round
    ours = dark
    if same(page, shown) { return } // it is being loaded
    let work = DispatchWorkItem { [weak self] in // after a moment, so that holding ↓ does not load every page on the way
      Pages.compile {
        guard let self, let view = self.view, let url = URL(string: "page://\(page.id.lowercased())/index.html") else { return }
        guard let rules = Pages.rules else { return } // without the rules nothing is shown
        if self.shown == nil { view.configuration.userContentController.add(rules) }
        self.shown = page; self.drawn = nil; self.dir = dir; self.pressed = .distantPast
        view.setValue(!dark, forKey: "drawsBackground")
        view.load(URLRequest(url: url))
      }
    }
    next = work
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.08, execute: work)
  }
  func make() -> Quiet {
    if let view { return view }
    let c = WKWebViewConfiguration()
    c.websiteDataStore = .nonPersistent()
    c.mediaTypesRequiringUserActionForPlayback = .all
    c.preferences.javaScriptCanOpenWindowsAutomatically = false
    // no calls to other computers: the rules do not cover them, and macOS would ask whether the panel may look for devices on the network
    if c.preferences.responds(to: Selector(("_setPeerConnectionEnabled:"))) { c.preferences.setValue(false, forKey: "peerConnectionEnabled") }
    c.setURLSchemeHandler(self, forURLScheme: "page")
    // what claude.ai offers a page (saved data, connectors) is not here: it finds nothing instead of failing
    c.userContentController.addUserScript(WKUserScript(source: "window.claude ||= { use: async () => null }", injectionTime: .atDocumentStart, forMainFrameOnly: false))
    let v = Quiet(frame: NSRect(x: 0, y: 0, width: 800, height: 600), configuration: c)
    v.navigationDelegate = self
    v.pageZoom = 0.7
    presses = NSEvent.addLocalMonitorForEvents(matching: [.leftMouseDown, .rightMouseDown, .otherMouseDown]) { [weak self] e in
      if let self, let v = self.view, e.window == v.window, v.bounds.contains(v.convert(e.locationInWindow, from: nil)) { self.pressed = Date() }
      return e
    }
    view = v
    return v
  }
  private func same(_ a: Page?, _ b: Page?) -> Bool { a != nil && a?.id == b?.id && a?.rev == b?.rev }
  private func see(_ yes: Bool) { late?.cancel(); late = nil; view?.alphaValue = yes ? 1 : 0 }
  // A page that is there has not been drawn yet: until then WebKit shows the one before it
  private func reveal(_ v: WKWebView) {
    guard v.alphaValue == 0, let page = shown else { return }
    let now = { [weak self] in if let self, self.same(self.wanted, page) { self.see(true) } }
    v.callAsyncJavaScript("await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))", in: nil, in: .defaultClient) { _ in now() }
    if same(drawn, page) { DispatchQueue.main.asyncAfter(deadline: .now() + 0.5, execute: now) } // where nothing is drawn, as behind another window
  }
  func drop() {
    next?.cancel(); late?.cancel(); late = nil; view?.stopLoading(); view?.removeFromSuperview(); view = nil; era += 1
    if let presses { NSEvent.removeMonitor(presses) }
    presses = nil
    wanted = nil; shown = nil; drawn = nil; ours = false
  }
  func scroll(_ by: Double) { view?.evaluateJavaScript("scrollBy({ top: innerHeight * \(by), behavior: 'smooth' })") }

  func webView(_ v: WKWebView, start task: WKURLSchemeTask) {
    let url = task.request.url!, root = URL(fileURLWithPath: dir).resolvingSymlinksInPath()
    let name = url.path.isEmpty || url.path == "/" ? "index.html" : String(url.path.dropFirst())
    let file = root.appendingPathComponent(name).standardizedFileURL.resolvingSymlinksInPath()
    // the page from before still runs for a moment, and is not told what is in this one
    let data = url.host == shown?.id.lowercased() && file.path.hasPrefix(root.path + "/") ? try? Data(contentsOf: file) : nil
    let type = file.pathExtension == "html" ? "text/html; charset=utf-8" : UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
    // the rules above do not know every kind of connection (WebTransport), this one is about all of them
    let own = "connect-src page: data: blob:"
    task.didReceive(HTTPURLResponse(url: url, statusCode: data == nil ? 404 : 200, httpVersion: "HTTP/1.1", headerFields: ["Content-Type": type, "Content-Length": "\(data?.count ?? 0)", "Cache-Control": "no-store", "Content-Security-Policy": own])!)
    task.didReceive(data ?? Data())
    task.didFinish()
  }
  func webView(_ v: WKWebView, stop task: WKURLSchemeTask) {}
  func webView(_ v: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
    let scheme = a.request.url?.scheme ?? ""
    if scheme == "page" || (a.targetFrame?.isMainFrame == false && ["about", "blob", "data"].contains(scheme)) { return decisionHandler(.allow) }
    decisionHandler(.cancel)
    // to WebKit a click that a script makes is one too, so somebody has to have clicked the page, and one click opens one address
    guard a.navigationType == .linkActivated, pressed.timeIntervalSinceNow > -5, ["http", "https", "mailto"].contains(scheme), let url = a.request.url else { return }
    pressed = .distantPast; left(); NSWorkspace.shared.open(url)
  }
  func webView(_ v: WKWebView, didCommit n: WKNavigation!) { if !ours { reveal(v) } } // an artifact may go on loading for a while
  func webView(_ v: WKWebView, didFinish n: WKNavigation!) { loaded(); drawn = shown; reveal(v) }
}

struct PageView: View {
  @ObservedObject var search: Search
  struct Web: NSViewRepresentable {
    let pages: Pages, page: Page?, ours: Bool, blank: Bool
    func makeNSView(context: Context) -> NSView {
      let box = NSView(), web = pages.make()
      web.frame = box.bounds; web.autoresizingMask = [.width, .height]
      box.addSubview(web)
      return box
    }
    func updateNSView(_ v: NSView, context: Context) { pages.show(page, dark: ours, blank: blank) }
    static func dismantleNSView(_ v: NSView, coordinator: ()) { v.subviews.forEach { $0.removeFromSuperview() } }
  }
  var body: some View {
    let row = search.rows.first { $0.id == search.selected }, page = search.page?.id == search.selected ? search.page : nil
    let ready = page?.state == "ready", ours = search.mode.ours
    VStack(alignment: .leading, spacing: 8) {
      HStack(alignment: .firstTextBaseline, spacing: 10) {
        // no text where there is nothing to say: under accessibilityHidden(false) an empty one is read out, as something at the corner of the screen
        if let title = page?.title ?? row?.title, !title.isEmpty { Text(title).font(.system(size: 13, weight: .medium)).foregroundStyle(Color.ink) }
        Spacer(minLength: 8)
        if ready, let note = page?.note, !note.isEmpty { Text(note).fixedSize() }
        if let from = row?.from {
          Hint(keys: "⌘R", label: "\(from.open ? "go to" : "continue") “\(from.title.count > 36 ? from.title.prefix(35) + "…" : from.title)”")
            .contentShape(Rectangle()).onTapGesture { search.goBack() }.accessibilityAddTraits(.isButton)
        }
      }
      .font(.system(size: 11, design: .monospaced)).foregroundStyle(Color.faint).lineLimit(1)
      .padding(.horizontal, 4).frame(height: 18)
      ZStack {
        RoundedRectangle(cornerRadius: 8).fill(ours ? Pages.ground : Color.white.opacity(0.05))
        Web(pages: search.pages, page: page, ours: ours, blank: row == nil || page != nil).id(search.pages.era).clipShape(RoundedRectangle(cornerRadius: 8)).opacity(search.asking == nil && (ready || (ours && row != nil)) ? 1 : 0)
        if row?.group == true || (row == nil && !search.about.isEmpty) {
          Text(row == nil ? search.about : page?.note ?? " ").font(.system(size: 14)).lineSpacing(9).foregroundStyle(Color.ink.opacity(0.8))
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading).padding(28)
        } else if !ready, let row, !ours || page != nil {
          VStack(spacing: 10) {
            if !row.now.isEmpty, row.now != "not read yet" { Text(row.now).font(.system(size: 13)).foregroundStyle(Color.ink.opacity(0.75)).multilineTextAlignment(.center) }
            if let note = page?.note, !note.isEmpty { Text(note).font(.system(size: 12, design: .monospaced)).foregroundStyle(page?.state == "loading" ? Color.accent : Color.faint).multilineTextAlignment(.center) }
          }
          .frame(maxWidth: 460)
        }
      }
    }
  }
}

// MARK: - something has come

// Once a minute fiindz is asked whether somebody has written, also while the panel is closed. What came stands at the top right of the
// screen for some seconds. It is a window of our own, so macOS asks for no permission, and it never takes the keyboard. A click
// opens the inbox. `fiindz frame inbox --notify off` ends it.
struct Letter: Decodable, Equatable { let id: String, from: String, title: String, about: String, text: String }

struct NewsView: View {
  let all: [Letter], open: () -> Void, close: () -> Void, over: (Bool) -> Void
  var body: some View {
    let one = all.count == 1 ? all[0] : nil
    HStack(alignment: .top, spacing: 12) {
      Image(systemName: "envelope.badge").font(.system(size: 15)).foregroundStyle(Color.start).padding(.top, 1)
      VStack(alignment: .leading, spacing: 5) {
        Text(one?.title ?? "\(all.count) new letters").font(.system(size: 13, weight: .semibold)).foregroundStyle(Color.ink)
        if let one, !one.about.isEmpty { Text(one.about).font(.system(size: 11, design: .monospaced)).foregroundStyle(Color.accent).lineLimit(1).truncationMode(.middle) }
        Text(one?.text ?? all.map(\.title).joined(separator: ", ")).font(.system(size: 12)).lineSpacing(2).foregroundStyle(Color.ink.opacity(0.75)).lineLimit(3).fixedSize(horizontal: false, vertical: true)
      }
      Spacer(minLength: 4)
      Image(systemName: "xmark").font(.system(size: 10, weight: .semibold)).foregroundStyle(Color.faint).frame(width: 22, height: 22).contentShape(Rectangle())
        .onTapGesture(perform: close).accessibilityLabel("close").accessibilityAddTraits(.isButton)
    }
    .padding(.leading, 16).padding(.trailing, 8).padding(.vertical, 14)
    .frame(width: 370, alignment: .leading)
    .background(RoundedRectangle(cornerRadius: 12).fill(Color(red: 0.15, green: 0.168, blue: 0.22)))
    .contentShape(Rectangle()).onTapGesture(perform: open).onHover(perform: over)
    .environment(\.colorScheme, .dark)
    .accessibilityElement(children: .combine).accessibilityAddTraits(.isButton)
  }
}
final class Teller {
  final class Window: NSPanel { override var canBecomeKey: Bool { false } }
  final class Host: NSHostingView<NewsView> { override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true } }
  var open: (String?) -> Void = { _ in }, looking: () -> Bool = { false } // looking: the panel is on the screen, and says it itself
  private var window: Window?, asks = false, rest = 0, end: DispatchWorkItem?, timer: DispatchSourceTimer?, awake: NSObjectProtocol?

  func start() {
    awake = ProcessInfo.processInfo.beginActivity(options: .userInitiatedAllowingIdleSystemSleep, reason: "asks once a minute whether a letter has come") // without it macOS lets an app without a window wait for a long time
    let t = DispatchSource.makeTimerSource(queue: .main)
    t.schedule(deadline: .now() + 3, repeating: 60, leeway: .seconds(5))
    t.setEventHandler { [weak self] in self?.ask() }
    t.resume(); timer = t
  }
  func again() { rest = 0 } // the panel was open: there may be an account now
  private func ask() {
    // a screen that is shown to others as well tells them nothing; it is said later
    guard !asks, !looking(), CGDisplayIsInMirrorSet(CGMainDisplayID()) == 0 else { return }
    if rest > 0 { rest -= 1; return }
    let info = Bundle.main.infoDictionary ?? [:], p = Process(), out = Pipe()
    guard let node = info["FiindzNode"] as? String, let script = info["FiindzScript"] as? String else { return }
    p.executableURL = URL(fileURLWithPath: node); p.arguments = [script, "frame", "inbox", "--new"]
    p.standardInput = FileHandle.nullDevice; p.standardOutput = out; p.standardError = FileHandle.nullDevice
    guard (try? p.run()) != nil else { return }
    asks = true
    DispatchQueue.global(qos: .utility).async {
      let data = out.fileHandleForReading.readDataToEndOfFile()
      let all = try? JSONDecoder().decode([Letter].self, from: data)
      DispatchQueue.main.async { self.asks = false; self.rest = all == nil ? 4 : 0; if let all, !all.isEmpty { self.tell(all) } } // nil: nobody has joined a server, or it is off
    }
  }
  func tell(_ all: [Letter]) {
    close()
    let host = Host(rootView: NewsView(all: all, open: { [weak self] in self?.close(); self?.open(all.last?.id) }, close: { [weak self] in self?.close() }, over: { [weak self] in $0 ? self?.end?.cancel() : self?.later(4) }))
    let size = host.fittingSize, area = (NSScreen.main ?? NSScreen.screens.first)?.visibleFrame ?? .zero
    let w = Window(contentRect: NSRect(x: area.maxX - size.width - 14, y: area.maxY - size.height - 14, width: size.width, height: size.height), styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
    w.level = .statusBar; w.isOpaque = false; w.backgroundColor = .clear; w.hasShadow = true; w.hidesOnDeactivate = false; w.isReleasedWhenClosed = false
    w.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .transient]; w.title = "Fiindz news"
    w.contentView = host; w.orderFrontRegardless()
    window = w; later(10)
    NSAccessibility.post(element: NSApp as Any, notification: .announcementRequested, userInfo: [.announcement: all.map { "\($0.title) \($0.about)" }.joined(separator: ", "), .priority: NSAccessibilityPriorityLevel.medium.rawValue])
  }
  private func later(_ seconds: Double) {
    end?.cancel()
    let work = DispatchWorkItem { [weak self] in self?.close() }
    end = work; DispatchQueue.main.asyncAfter(deadline: .now() + seconds, execute: work)
  }
  func close() { end?.cancel(); window?.orderOut(nil); window = nil }
}

// MARK: - window

final class FloatingPanel: NSPanel {
  var onKey: (NSEvent) -> Bool = { _ in false }
  var onResign: () -> Void = {}
  override var canBecomeKey: Bool { true }
  @discardableResult override func makeFirstResponder(_ r: NSResponder?) -> Bool { r is WKWebView ? false : super.makeFirstResponder(r) }
  override func resignKey() { super.resignKey(); onResign() }
  override func performKeyEquivalent(with event: NSEvent) -> Bool { onKey(event) || super.performKeyEquivalent(with: event) }
}

final class App: NSObject, NSApplicationDelegate {
  let search = Search(), teller = Teller()
  var panel: FloatingPanel!
  var hotKey: EventHotKeyRef?

  func applicationDidFinishLaunching(_ n: Notification) {
    buildPanel()
    search.close = { [weak self] in self?.hide() }
    search.reopen = { [weak self] in self?.show() }
    search.resize = { [weak self] in self?.place() }
    search.pages.left = { [weak self] in self?.hide() }
    teller.looking = { [weak self] in self?.panel.isVisible == true }
    teller.open = { [weak self] id in
      guard let self else { return }
      if !self.panel.isVisible { self.show() }
      self.search.show(.inbox, at: id)
    }
    teller.start()

    var pressed = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
    InstallEventHandler(GetApplicationEventTarget(), { _, _, me in
      Unmanaged<App>.fromOpaque(me!).takeUnretainedValue().toggle()
      return noErr
    }, 1, &pressed, Unmanaged.passUnretained(self).toOpaque(), nil)
    NSWorkspace.shared.notificationCenter.addObserver(forName: NSWorkspace.didActivateApplicationNotification, object: nil, queue: .main) { [weak self] n in
      self?.listen((n.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication)?.bundleIdentifier == terminalID)
    }
    listen(NSWorkspace.shared.frontmostApplication?.bundleIdentifier == terminalID)

    // Ask macOS once, now, for permission to list and switch Terminal tabs, not in the middle of the first search.
    DispatchQueue.global().async {
      let terminal = NSAppleEventDescriptor(bundleIdentifier: terminalID)
      withExtendedLifetime(terminal) {
        guard let target = terminal.aeDesc else { return }
        let status = AEDeterminePermissionToAutomateTarget(target, typeWildCard, typeWildCard, true)
        NSLog("fiindz panel: permission for Terminal = %d", status)
      }
    }
  }

  func listen(_ on: Bool) {
    if on, hotKey == nil {
      let status = RegisterEventHotKey(UInt32(kVK_ANSI_F), UInt32(optionKey), EventHotKeyID(signature: 0x464E_445A, id: 1), GetApplicationEventTarget(), 0, &hotKey)
      if status != noErr { NSLog("fiindz panel: cannot register Option+F (%d)", status) }
    } else if !on, let key = hotKey {
      UnregisterEventHotKey(key); hotKey = nil
      hide()
    }
  }

  func buildPanel() {
    panel = FloatingPanel(contentRect: NSRect(origin: .zero, size: panelSize), styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
    panel.level = .floating
    panel.isOpaque = false; panel.backgroundColor = .clear; panel.hasShadow = true
    panel.hidesOnDeactivate = false; panel.isReleasedWhenClosed = false
    panel.animationBehavior = .none
    panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .transient]
    panel.appearance = NSAppearance(named: .darkAqua)
    panel.title = "Fiindz"

    let blur = NSVisualEffectView(frame: NSRect(origin: .zero, size: panelSize))
    blur.material = .hudWindow; blur.blendingMode = .behindWindow; blur.state = .active
    let r: CGFloat = 14
    let mask = NSImage(size: NSSize(width: r * 2 + 1, height: r * 2 + 1), flipped: false) { NSColor.black.setFill(); NSBezierPath(roundedRect: $0, xRadius: r, yRadius: r).fill(); return true }
    mask.capInsets = NSEdgeInsets(top: r, left: r, bottom: r, right: r); mask.resizingMode = .stretch
    blur.maskImage = mask
    let host = NSHostingView(rootView: PanelView(search: search))
    host.sizingOptions = [] // the panel decides its size, not the content
    host.frame = blur.bounds; host.autoresizingMask = [.width, .height]
    host.wantsLayer = true; host.layer?.cornerRadius = r; host.layer?.masksToBounds = true
    blur.addSubview(host)
    panel.contentView = blur

    panel.onResign = { [weak self] in self?.hide() }
    panel.onKey = { [weak self] e in
      guard let self, e.modifierFlags.intersection([.command, .option, .control]) == .command, let key = e.charactersIgnoringModifiers, let c = key.allSatisfy(\.isASCII) ? key : e.characters else { return false } // ⌘M, where the key writes ь
      if self.search.asking != nil, c != "w" { // ↩, esc and the arrows are all it takes
        if e.keyCode == kVK_DownArrow || e.keyCode == kVK_UpArrow { self.search.page(e.keyCode == kVK_DownArrow ? 1 : -1) } else { NSSound.beep() }
        return true
      }
      if self.search.title != nil, "123456789srlm".contains(c) { NSSound.beep(); return true } // the field is for a name now
      if let n = Int(c), n >= 1 { self.search.go(index: n - 1); return true }
      if c == "\r" { self.search.split(); return true }
      if self.search.mode.wide, e.keyCode == kVK_DownArrow || e.keyCode == kVK_UpArrow { self.search.pages.scroll(e.keyCode == kVK_DownArrow ? 0.8 : -0.8); return true }
      if c == "s" { self.search.pick(); return true }
      if c == "r" { self.search.goBack(); return true }
      if c == "l" { self.search.share(); return true }
      if c == "m" { self.search.make(); return true }
      if c == "c", (self.panel.firstResponder as? NSTextView)?.selectedRange().length ?? 0 == 0, self.search.copyPath() { return true }
      // an app without a menu bar gets no editing shortcuts of its own
      let edit: [String: Selector] = ["v": #selector(NSText.paste(_:)), "c": #selector(NSText.copy(_:)), "x": #selector(NSText.cut(_:)), "a": #selector(NSText.selectAll(_:)), "z": Selector(("undo:"))]
      if let action = edit[c] { return NSApp.sendAction(action, to: nil, from: self) }
      if e.keyCode == kVK_Delete { return self.search.remove() }
      if c == "w" { self.hide(); return true }
      return false
    }
  }

  // Middle of the front Terminal window, kept inside its screen. Window bounds need no screen-recording permission.
  func place() {
    let pid = NSRunningApplication.runningApplications(withBundleIdentifier: terminalID).first?.processIdentifier
    let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []
    let front = list.first { ($0[kCGWindowOwnerPID as String] as? pid_t) == pid && ($0[kCGWindowLayer as String] as? Int) == 0 }
      .flatMap { $0[kCGWindowBounds as String] as? NSDictionary }.flatMap { CGRect(dictionaryRepresentation: $0) }
    let top = NSScreen.screens.first?.frame.maxY ?? 0
    let window = front.map { NSRect(x: $0.minX, y: top - $0.maxY, width: $0.width, height: $0.height) }
    let screen = NSScreen.screens.max { a, b in
      let x = window.map { a.frame.intersection($0) } ?? .zero, y = window.map { b.frame.intersection($0) } ?? .zero
      return x.width * x.height < y.width * y.height
    } ?? NSScreen.main
    let area = screen?.visibleFrame ?? .zero, around = window ?? area
    let wanted = search.mode.wide ? previewSize : panelSize
    let size = NSSize(width: min(wanted.width, area.width - 16), height: min(wanted.height, area.height - 16))
    let x = min(max(around.midX - size.width / 2, area.minX + 8), area.maxX - size.width - 8)
    let y = min(max(around.midY - size.height / 2, area.minY + 8), area.maxY - size.height - 8)
    panel.setFrame(NSRect(x: x.rounded(), y: y.rounded(), width: size.width, height: size.height), display: true)
  }

  func toggle() { panel.isVisible ? hide() : show() }
  func show() {
    teller.close()
    search.open()
    place()
    panel.makeKeyAndOrderFront(nil)
    focusField()
  }
  // SwiftUI builds the text field during its first layout, so on the first opening it may not exist yet.
  func focusField(tries: Int = 10) {
    func find(_ v: NSView) -> NSTextField? { (v as? NSTextField) ?? v.subviews.lazy.compactMap(find).first }
    panel.contentView?.layoutSubtreeIfNeeded()
    if let f = panel.contentView.flatMap(find) { f.stringValue = ""; panel.makeFirstResponder(f) }
    else if tries > 0 { DispatchQueue.main.asyncAfter(deadline: .now() + 0.01) { self.focusField(tries: tries - 1) } }
  }
  func hide() {
    guard panel.isVisible else { return }
    panel.orderOut(nil)
    teller.again()
    search.end()
    search.pages.drop()
  }
}

if CommandLine.arguments.contains("--windows") {
  guard let s = try? Splitter(), let json = try? JSONSerialization.data(withJSONObject: s.bars()) else { exit(1) }
  FileHandle.standardOutput.write(json)
  exit(0)
}
if let at = CommandLine.arguments.firstIndex(of: "--split") {
  do { try Splitter().split(CommandLine.arguments[(at + 1)...].compactMap { CGWindowID($0) }) }
  catch { FileHandle.standardError.write(Data("\((error as? Splitter.Problem)?.text ?? "\(error)")\n".utf8)); exit(1) }
  exit(0)
}

signal(SIGPIPE, SIG_IGN) // fiindz has ended, and something is written to it
let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let delegate = App()
app.delegate = delegate
app.run()
