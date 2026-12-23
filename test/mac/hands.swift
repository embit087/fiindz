// The hands and eyes of the test on macOS: presses real keys, reads the panel and the windows of Terminal through the
// accessibility interface, as a screen reader does, and takes pictures. One JSON question per line, one JSON answer per line.
import AppKit
import Carbon.HIToolbox

let panelID = "com.hochienwu.terminal-panel", terminalID = "com.apple.Terminal"
func get(_ e: AXUIElement, _ name: String) -> AnyObject? { var v: AnyObject?; return AXUIElementCopyAttributeValue(e, name as CFString, &v) == .success ? v : nil }
func kids(_ e: AXUIElement) -> [AXUIElement] { get(e, kAXChildrenAttribute) as? [AXUIElement] ?? [] }
func text(_ e: AXUIElement, _ name: String) -> String { get(e, name) as? String ?? "" }
func app(_ id: String) -> AXUIElement? { NSRunningApplication.runningApplications(withBundleIdentifier: id).first.map { AXUIElementCreateApplication($0.processIdentifier) } }
func dump(_ e: AXUIElement, _ depth: Int = 0) -> [String: Any] {
  var d: [String: Any] = ["role": text(e, kAXRoleAttribute)]
  for (k, a) in [("title", kAXTitleAttribute), ("label", kAXDescriptionAttribute), ("placeholder", kAXPlaceholderValueAttribute)] where !text(e, a).isEmpty { d[k] = text(e, a) }
  if let v = get(e, kAXValueAttribute) { d["value"] = (v as? String) ?? (v as? NSNumber)?.stringValue ?? "?" }
  if let s = get(e, kAXSelectedAttribute) as? Bool, s { d["selected"] = true }
  if let v = get(e, kAXPositionAttribute), let z = get(e, kAXSizeAttribute) { var p = CGPoint.zero, s = CGSize.zero; AXValueGetValue(v as! AXValue, .cgPoint, &p); AXValueGetValue(z as! AXValue, .cgSize, &s); d["at"] = [p.x, p.y, s.width, s.height].map { $0.isFinite ? Int($0) : -1 } }
  let c = depth < 16 && !["AXMenuBar", "AXMenu", "AXWebArea"].contains(text(e, kAXRoleAttribute)) ? kids(e).map { dump($0, depth + 1) } : []
  if !c.isEmpty { d["in"] = c }
  return d
}
func onScreen(_ id: String, higher: CGFloat = 60) -> [[String: Any]] { // its windows, the one in front first
  let pid = NSRunningApplication.runningApplications(withBundleIdentifier: id).first?.processIdentifier
  return (CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []).filter { ($0[kCGWindowOwnerPID as String] as? pid_t) == pid && (($0[kCGWindowBounds as String] as? [String: CGFloat])?["Height"] ?? 0) > higher }
}
func press(_ code: CGKeyCode, _ with: [String], _ letters: String? = nil) {
  var flags: CGEventFlags = []
  for w in with { flags.insert(["cmd": .maskCommand, "alt": .maskAlternate, "ctrl": .maskControl, "shift": .maskShift][w]!) }
  for down in [true, false] {
    let e = CGEvent(keyboardEventSource: CGEventSource(stateID: .hidSystemState), virtualKey: code, keyDown: down)!
    e.flags = flags
    if let l = letters { let u = Array(l.utf16); e.keyboardSetUnicodeString(stringLength: u.count, unicodeString: u) }
    e.post(tap: .cghidEventTap); usleep(12_000)
  }
}
func answer(_ q: [String: Any]) throws -> Any {
  switch q["do"] as? String ?? "" {
  case "key": press(CGKeyCode(q["code"] as! Int), q["with"] as? [String] ?? []); return true
  case "type": for c in q["text"] as! String { press(0, [], String(c)); usleep(25_000) }; return true
  case "panel": return onScreen(panelID, higher: 200).isEmpty ? NSNull() : // the notice of a letter is a window of it too, and a low one
    (app(panelID).map { dump($0) } ?? [:])
  case "notice": // what says that a letter has come, while the panel is closed
    guard let w = app(panelID).map(kids)?.first(where: { text($0, kAXTitleAttribute) == "Fiindz news" }) else { return NSNull() }; return dump(w)
  case "app": return app(q["id"] as! String).map { dump($0) } ?? [:]
  case "click":
    let at = q["at"] as! [Double], p = CGPoint(x: at[0], y: at[1])
    let wheel = q["wheel"] as? Int; for t in wheel == nil ? [CGEventType.mouseMoved, .leftMouseDown, .leftMouseUp] : [.mouseMoved] { CGEvent(mouseEventSource: nil, mouseType: t, mouseCursorPosition: p, mouseButton: .left)?.post(tap: .cghidEventTap); usleep(40_000) }
    if let w = wheel { CGEvent(scrollWheelEvent2Source: nil, units: .pixel, wheelCount: 1, wheel1: Int32(w), wheel2: 0, wheel3: 0)?.post(tap: .cghidEventTap) }
    return true
  case "page": // the web page on the panel: where it is, and its text
    func web(_ e: AXUIElement, _ n: Int = 0) -> AXUIElement? { if text(e, kAXRoleAttribute) == "AXWebArea" { return e }; if n > 16 { return nil }; for k in kids(e) { if let f = web(k, n + 1) { return f } }; return nil }
    func said(_ e: AXUIElement, _ n: Int = 0) -> [String] { (text(e, kAXRoleAttribute) == "AXStaticText" ? [text(e, kAXValueAttribute)] : []) + (n > 12 ? [] : kids(e).flatMap { said($0, n + 1) }) }
    guard let a = app(panelID), let w = web(a), let v = get(w, kAXParentAttribute).flatMap({ get($0 as! AXUIElement, kAXPositionAttribute) }), let z = get(w, kAXParentAttribute).flatMap({ get($0 as! AXUIElement, kAXSizeAttribute) }) else { return NSNull() }
    var at = CGPoint.zero, size = CGSize.zero; AXValueGetValue(v as! AXValue, .cgPoint, &at); AXValueGetValue(z as! AXValue, .cgSize, &size); return ["at": [at.x, at.y, size.width, size.height], "text": said(w)]
  case "flash": // the lightest this part of the screen gets in the second after a key, from 0 for black to 255 for white
    let at = (q["at"] as! [Double]).map { String(Int($0)) }.joined(separator: ","), file = NSTemporaryDirectory() + "flash.png", end = Date() + 1; var most = 0.0
    press(CGKeyCode(q["code"] as! Int), [])
    while Date() < end {
      let p = Process(); p.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture"); p.arguments = ["-x", "-R", at, file]; try p.run(); p.waitUntilExit()
      guard let d = FileManager.default.contents(atPath: file), let b = NSBitmapImageRep(data: d) else { continue }
      var sum = 0.0; for x in 0..<20 { for y in 0..<20 { if let c = b.colorAt(x: x * b.pixelsWide / 20, y: y * b.pixelsHigh / 20)?.usingColorSpace(.deviceRGB) { sum += (c.redComponent + c.greenComponent + c.blueComponent) / 3 } } }
      most = max(most, sum / 400 * 255)
    }
    return Int(most)
  case "clipboard":
    if let t = q["text"] as? String { NSPasteboard.general.clearContents(); NSPasteboard.general.setString(t, forType: .string) }
    return NSPasteboard.general.string(forType: .string) ?? ""
  case "input": // the way of typing, for example com.apple.keylayout.US. → the one that is used now
    let id = { (s: TISInputSource) in TISGetInputSourceProperty(s, kTISPropertyInputSourceID).map { Unmanaged<CFString>.fromOpaque($0).takeUnretainedValue() as String } ?? "" }
    if let want = q["id"] as? String { for s in TISCreateInputSourceList(nil, true).takeRetainedValue() as! [TISInputSource] where want == id(s) || want.hasPrefix(id(s) + ".") { TISEnableInputSource(s); if want == id(s) { TISSelectInputSource(s) } } }
    return id(TISCopyCurrentKeyboardInputSource().takeRetainedValue())
  case "push": // the button with this name in that app
    guard let a = app(q["id"] as! String) else { return false }
    func find(_ e: AXUIElement, _ n: Int = 0) -> AXUIElement? { if text(e, kAXRoleAttribute) == "AXButton", text(e, kAXTitleAttribute) == q["button"] as! String { return e }; if n > 10 { return nil }; for k in kids(e) { if let f = find(k, n + 1) { return f } }; return nil }
    return find(a).map { AXUIElementPerformAction($0, kAXPressAction as CFString) == .success } ?? false
  case "activate": return NSRunningApplication.runningApplications(withBundleIdentifier: q["id"] as! String).first?.activate(options: [.activateAllWindows]) ?? false
  default: return NSNull()
  }
}
while let line = readLine() {
  let q = (try? JSONSerialization.jsonObject(with: Data(line.utf8))) as? [String: Any] ?? [:]
  let a: Any = (try? answer(q)) ?? NSNull()
  print(String(data: try! JSONSerialization.data(withJSONObject: ["ok": a], options: [.fragmentsAllowed]), encoding: .utf8)!); fflush(stdout)
}
