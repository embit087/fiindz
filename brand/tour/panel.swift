// Appended to panel/Panel.swift by make.mjs: the real panel, off the screen, played step by step and photographed.
let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
let d = App(), S = d.search, out = CommandLine.arguments[2]
let steps = try! JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))) as! [[String: Any]]
func run(_ s: Double) { RunLoop.main.run(until: Date().addingTimeInterval(s)) }
func until(_ t: Double, _ f: () -> Bool) { let e = Date().addingTimeInterval(t); while Date() < e, !f() { run(0.02) } }
func size() { d.panel.setFrame(NSRect(origin: .zero, size: S.mode.wide ? previewSize : panelSize), display: true) }
var shown = false, loads = 0
d.buildPanel()
S.resize = size; S.allowed = { true }; S.close = { shown = false; S.end(); S.pages.drop() }
S.pages.loaded = { loads += 1 }

func shot(_ name: String) {
  let v = d.panel.contentView!, c = WKSnapshotConfiguration(); v.layoutSubtreeIfNeeded()
  let rep = v.bitmapImageRepForCachingDisplay(in: v.bounds)!, img = NSImage(size: v.bounds.size)
  v.cacheDisplay(in: v.bounds, to: rep)
  img.lockFocus()
  NSBezierPath(roundedRect: v.bounds, xRadius: 14, yRadius: 14).addClip()
  NSColor(red: 0.13, green: 0.145, blue: 0.18, alpha: 1).setFill(); v.bounds.fill(); rep.draw(in: v.bounds) // stands in for the blur
  img.unlockFocus()
  if S.mode.wide, let w = S.pages.view, w.window != nil, S.page?.state == "ready" {
    var done = false; c.afterScreenUpdates = true
    w.takeSnapshot(with: c) { i, _ in
      if let i { let r = w.convert(w.bounds, to: v); img.lockFocus(); NSBezierPath(roundedRect: r, xRadius: 8, yRadius: 8).addClip(); i.draw(in: r); img.unlockFocus() }
      done = true
    }
    until(8) { done }
  }
  try! NSBitmapImageRep(data: img.tiffRepresentation!)!.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: "\(out)/\(name).png"))
}

for (i, step) in steps.enumerated() {
  let arg = step["arg"], before = S.mode.wide ? S.selected : nil, had = loads, compares = S.mode == .frames && step["do"] as! String == "group"
  for (file, text) in step["set"] as? [String: String] ?? [:] { try! text.write(toFile: "\(out)/\(file)", atomically: true, encoding: .utf8) } // read by the service when it starts
  switch step["do"] as! String {
  case "open": S.open(); shown = true; size(); d.focusField()
  case "type": S.typed(arg as! String)
  case "list": S.step(arg as! Int)
  case "move": S.move(arg as! Int)
  case "enter": S.enter()
  case "group": S.split()
  case "remove": _ = S.remove()
  case "scope": S.pick()
  case "mark": S.mark()
  case "share": S.share()
  case "esc": S.escape()
  default: break
  }
  run(0.12); until(8) { !S.busy || !shown }
  if shown, S.mode.wide, S.selected != before || compares { until(8) { loads > had }; run(0.25) }
  run(0.15)
  if let t = d.panel.firstResponder as? NSTextView { t.setSelectedRange(NSRange(location: t.string.utf16.count, length: 0)) }
  if shown { shot("\(i)") }
}
exit(0)
