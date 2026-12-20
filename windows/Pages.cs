// The page of an artifact beside the list, in the WebView2 that is part of Windows 11. Microsoft's library for it is a
// download, so fiindz talks to it directly: these are the few calls it needs, in the order of WebView2.h (a number is a call
// that is there but not used).
//
// The copy is shown under the rules the page has on claude.ai: scripts, styles and fonts from the same public hosts and
// nothing else from the network. It gets an address of its own (https://<id>.fiindz.invalid, which exists nowhere), reads only
// its own folder, keeps nothing and cannot save a file.
namespace Fiindz {
  using System;
  using System.Collections.Generic;
  using System.IO;
  using System.Linq;
  using System.Runtime.InteropServices;
  using System.Runtime.InteropServices.ComTypes;
  using System.Windows;
  using System.Windows.Interop;
  using System.Windows.Media;
  using System.Windows.Threading;
  using Microsoft.Win32;

  public struct Box { public int left, top, right, bottom; }

  [ComImport, Guid("ee0eb9df-6f12-46ce-b53f-3f47b9c928e0"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface IWebEnvironment {
    void _1();
    void CreateWebResourceResponse(IStream content, int status, [MarshalAs(UnmanagedType.LPWStr)] string reason, [MarshalAs(UnmanagedType.LPWStr)] string headers, out IWebResponse response);
    void _3(); void _4(); void _5(); void _6(); void _7(); void _8(); void _9(); void _10(); void _11(); void _12(); void _13(); void _14(); void _15(); void _16(); void _17();
    void CreateCoreWebView2ControllerOptions(out IWebOptions options);
    void CreateCoreWebView2ControllerWithOptions(IntPtr window, IWebOptions options, IControllerMade made);
  }
  [ComImport, Guid("2fde08a8-1e9a-4766-8c05-95a9ceb9d1c5"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface IWebChoices {
    void get_AdditionalBrowserArguments([MarshalAs(UnmanagedType.LPWStr)] out string value); void _2([MarshalAs(UnmanagedType.LPWStr)] string value); void get_Language([MarshalAs(UnmanagedType.LPWStr)] out string value); void _4([MarshalAs(UnmanagedType.LPWStr)] string value);
    void get_TargetCompatibleBrowserVersion([MarshalAs(UnmanagedType.LPWStr)] out string value); void _6([MarshalAs(UnmanagedType.LPWStr)] string value); void get_AllowSingleSignOnUsingOSPrimaryAccount(out int value); void _8(int value);
  }
  [ComImport, Guid("12aae616-8ccb-44ec-bcb3-eb1831881635"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface IWebOptions { void _1(); void _2(); void _3(); void put_IsInPrivateModeEnabled(int on); }
  [ComImport, Guid("4d00c0d1-9434-4eb6-8078-8697a560334f"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface IWebController {
    void _1(); void put_IsVisible(int on); void _3(); void put_Bounds(Box bounds); void _5(); void put_ZoomFactor(double zoom);
    void _7(); void _8(); void _9(); void _10(); void _11(); void _12(); void _13(); void _14(); void _15(); void _16(); void _17(); void _18(); void _19(); void _20(); void _21();
    void Close(); void get_CoreWebView2(out IWeb web);
  }
  [ComImport, Guid("d33a35bf-1c49-4f98-93ab-006e0533fe1c"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface ILoaded { [PreserveSig] int Invoke(IntPtr sender, ILoadedArgs args); }
  [ComImport, Guid("30d68b7d-20d9-4752-a9ca-ec8448fbb5c1"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface ILoadedArgs { void get_IsSuccess(out int yes); }
  public struct Shade { public byte a, r, g, b; }
  [ComImport, Guid("c979903e-d4ca-4228-92eb-47ee3fa96eab"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface IWebController2 {
    void _1(); void _2(); void _3(); void _4(); void _5(); void _6(); void _7(); void _8(); void _9(); void _10(); void _11(); void _12(); void _13(); void _14(); void _15(); void _16(); void _17(); void _18(); void _19(); void _20(); void _21(); void _22(); void _23(); void _24();
    void put_DefaultBackgroundColor(Shade shade);
  }
  [ComImport, Guid("76eceacb-0462-4d94-ac83-423a6793775e"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface IWeb {
    void get_Settings(out IWebSettings settings); void _2(); void Navigate([MarshalAs(UnmanagedType.LPWStr)] string uri); void _4();
    void add_NavigationStarting(INavigating handler, out long token); void _6(); void _7(); void _8(); void _9(); void _10(); void _11(); void _12(); void add_NavigationCompleted(ILoaded handler, out long token); void _14();
    void add_FrameNavigationStarting(INavigating handler, out long token); void _16(); void _17(); void _18(); void _19(); void _20();
    void add_PermissionRequested(IAsking handler, out long token); void _22(); void _23(); void _24();
    void AddScriptToExecuteOnDocumentCreated([MarshalAs(UnmanagedType.LPWStr)] string script, IntPtr handler); void _26();
    void _27(); void _28(); void _29(); void _30(); void _31(); void _32(); void _33(); void CallDevToolsProtocolMethod([MarshalAs(UnmanagedType.LPWStr)] string method, [MarshalAs(UnmanagedType.LPWStr)] string with, IntPtr handler); void _35(); void _36(); void _37(); void _38(); void _39(); void _40(); void Stop();
    void add_NewWindowRequested(IOpening handler, out long token); void _43(); void _44(); void _45(); void _46(); void _47(); void _48(); void _49(); void _50(); void _51(); void _52();
    void add_WebResourceRequested(IRequesting handler, out long token); void _54(); void AddWebResourceRequestedFilter([MarshalAs(UnmanagedType.LPWStr)] string uri, int kind);
  }
  [ComImport, Guid("e562e4f0-d7fa-43ac-8d71-c05150499f00"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  public interface IWebSettings {
    void _1(); void _2(); void _3(); void put_IsWebMessageEnabled(int on); void _5(); void put_AreDefaultScriptDialogsEnabled(int on); void _7(); void put_IsStatusBarEnabled(int on); void _9(); void put_AreDevToolsEnabled(int on);
    void _11(); void put_AreDefaultContextMenusEnabled(int on); void _13(); void put_AreHostObjectsAllowed(int on); void _15(); void put_IsZoomControlEnabled(int on); void _17(); void put_IsBuiltInErrorPageEnabled(int on);
  }
  [ComImport, Guid("aafcc94f-fa27-48fd-97df-830ef75aaec9"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] public interface IWebResponse { }
  [ComImport, Guid("97055cd4-512c-4264-8b5f-e3f446cea6a5"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] public interface IWebRequest { void get_Uri([MarshalAs(UnmanagedType.LPWStr)] out string uri); }
  [ComImport, Guid("453e667f-12c7-49d4-be6d-ddbe7956f57a"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] public interface IRequestArgs { void get_Request(out IWebRequest request); void _2(); void put_Response(IWebResponse response); void _4(); void get_ResourceContext(out int kind); }
  [ComImport, Guid("5b495469-e119-438a-9b18-7604f25f2e49"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] public interface INavigateArgs { void get_Uri([MarshalAs(UnmanagedType.LPWStr)] out string uri); void get_IsUserInitiated(out int yes); void _3(); void _4(); void _5(); void put_Cancel(int yes); }
  [ComImport, Guid("34acb11c-fc37-4418-9132-f9c21d1eafb9"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] public interface IOpenArgs { void get_Uri([MarshalAs(UnmanagedType.LPWStr)] out string uri); void _2(); void _3(); void put_Handled(int yes); void _5(); void get_IsUserInitiated(out int yes); }
  [ComImport, Guid("973ae2ef-ff18-4894-8fb2-3c758f046810"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] public interface IAskArgs { void _1(); void _2(); void _3(); void _4(); void put_State(int state); }

  // what it calls back
  [ComImport, Guid("4e8a3389-c9d8-4bd2-b6b5-124fee6cc14d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] public interface IEnvironmentMade { [PreserveSig] int Invoke(int error, [MarshalAs(UnmanagedType.IUnknown)] object made); }
  [ComImport, Guid("6c4819f3-c9b7-4260-8127-c9f5bde7f68c"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] public interface IControllerMade { [PreserveSig] int Invoke(int error, IWebController made); }
  [ComImport, Guid("9adbe429-f36d-432b-9ddc-f8881fbd76e3"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] public interface INavigating { [PreserveSig] int Invoke(IntPtr sender, INavigateArgs args); }
  [ComImport, Guid("d4c185fe-c81c-4989-97af-2d3fa7ab5651"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] public interface IOpening { [PreserveSig] int Invoke(IntPtr sender, IOpenArgs args); }
  [ComImport, Guid("ab00b74c-15f1-4646-80e8-e76341d25d71"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] public interface IRequesting { [PreserveSig] int Invoke(IntPtr sender, IRequestArgs args); }
  [ComImport, Guid("15e1c6a3-c72a-4df3-91d7-d097fbec6bfd"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] public interface IAsking { [PreserveSig] int Invoke(IntPtr sender, IAskArgs args); }

  public sealed class Pages : HwndHost, IEnvironmentMade, IControllerMade, IOpening, IRequesting, IAsking, ILoaded {
    static readonly HashSet<string> Hosts = new HashSet<string> { "cdnjs.cloudflare.com", "cdn.tailwindcss.com", "code.jquery.com", "unpkg.com", "cdn.plot.ly", "cdn.jsdelivr.net", "fonts.googleapis.com", "fonts.gstatic.com" };
    static readonly Dictionary<string, string> Types = new Dictionary<string, string> {
      { ".html", "text/html; charset=utf-8" }, { ".htm", "text/html; charset=utf-8" }, { ".css", "text/css; charset=utf-8" }, { ".js", "text/javascript; charset=utf-8" }, { ".mjs", "text/javascript; charset=utf-8" }, { ".json", "application/json" }, { ".svg", "image/svg+xml" },
      { ".png", "image/png" }, { ".jpg", "image/jpeg" }, { ".jpeg", "image/jpeg" }, { ".gif", "image/gif" }, { ".webp", "image/webp" }, { ".avif", "image/avif" }, { ".ico", "image/x-icon" }, { ".woff", "font/woff" }, { ".woff2", "font/woff2" }, { ".ttf", "font/ttf" }, { ".otf", "font/otf" },
      { ".mp4", "video/mp4" }, { ".webm", "video/webm" }, { ".mp3", "audio/mpeg" }, { ".wav", "audio/wav" }, { ".pdf", "application/pdf" }, { ".txt", "text/plain; charset=utf-8" }, { ".md", "text/plain; charset=utf-8" }, { ".csv", "text/csv; charset=utf-8" }, { ".xml", "text/xml; charset=utf-8" }, { ".wasm", "application/wasm" } };
    static readonly string Rules = "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob: {0}; style-src 'self' 'unsafe-inline' data: blob: {0}; font-src 'self' data: blob: {0}; form-action 'none'; sandbox allow-scripts allow-same-origin allow-forms allow-popups".Replace("{0}", string.Join(" ", Hosts.Select(h => "https://" + h)));
    const string Own = ".fiindz.invalid";
    // what claude.ai offers a page (saved data, connectors) is not here: it finds nothing instead of failing. And no calls to other computers
    const string Ahead = "window.claude ||= { use: async () => null }; for (const x of ['RTCPeerConnection', 'webkitRTCPeerConnection']) delete window[x]";
    static readonly Shade Ground = new Shade { a = 255, r = 0x26, g = 0x2B, b = 0x38 }; // lib/frame/beside.mjs

    [DllImport("user32", CharSet = CharSet.Unicode)] static extern IntPtr CreateWindowExW(int ex, string type, string name, int style, int x, int y, int w, int h, IntPtr parent, IntPtr menu, IntPtr instance, IntPtr data);
    [DllImport("user32")] static extern bool DestroyWindow(IntPtr h);
    [DllImport("user32")] static extern bool GetClientRect(IntPtr h, out Box r);
    [DllImport("user32")] static extern bool EnableWindow(IntPtr h, bool on);
    [DllImport("user32")] static extern bool GetCursorPos(out Spot p);
    [DllImport("user32")] static extern bool ScreenToClient(IntPtr h, ref Spot p);
    [DllImport("user32")] static extern IntPtr WindowFromPoint(Spot p);
    [DllImport("user32")] static extern bool InSendMessage();
    struct Spot { public int x, y; }
    [DllImport("user32")] static extern int SetWindowRgn(IntPtr h, IntPtr region, bool draw);
    [DllImport("gdi32")] static extern IntPtr CreateRoundRectRgn(int l, int t, int r, int b, int w, int h);
    [DllImport("gdi32")] static extern IntPtr CreateRectRgn(int l, int t, int r, int b);
    [DllImport("kernel32", CharSet = CharSet.Unicode)] static extern IntPtr LoadLibraryW(string file);
    [DllImport("kernel32", CharSet = CharSet.Ansi)] static extern IntPtr GetProcAddress(IntPtr library, string name);
    [DllImport("shlwapi")] static extern IStream SHCreateMemStream(byte[] from, uint size);
    delegate int Create([MarshalAs(UnmanagedType.I1)] bool running, int kind, [MarshalAs(UnmanagedType.LPWStr)] string data, IWebChoices options, IEnvironmentMade made);
    // The rules of a page do not hold for everything: an address it wants to have fetched ahead is asked all the same. So the browser behind it knows no
    // other host than those, and calls nobody.
    sealed class Choices : IWebChoices {
      public void get_AdditionalBrowserArguments(out string value) { value = "--host-resolver-rules=\"MAP * ~NOTFOUND," + string.Join(",", Hosts.Select(h => "EXCLUDE " + h)) + "\" --force-webrtc-ip-handling-policy=disable_non_proxied_udp"; }
      public void get_Language(out string value) { value = null; }
      public void get_TargetCompatibleBrowserVersion(out string value) { value = "102.0.1245.22"; }
      public void get_AllowSingleSignOnUsingOSPrimaryAccount(out int value) { value = 0; }
      public void _2(string value) { } public void _4(string value) { } public void _6(string value) { } public void _8(int value) { }
    }

    public Action Left = delegate { }; // a link was followed
    public Action<string> Failed = delegate { };
    public Action Made = delegate { }; // it can show a page now
    public bool Ready { get { return controller != null; } }
    readonly string data;
    readonly DispatcherTimer next = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(80) }, late = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(250) };
    IntPtr box; IWebEnvironment environment; IWebController controller; IWeb web;
    Page wanted, shown, drawn; bool gone, on, ours, seen; Spot last;

    public Pages(string keep) { data = keep; next.Tick += (s, e) => { next.Stop(); Load(); }; late.Tick += (s, e) => See(false); GetCursorPos(out last); }

    // Where Windows keeps it. Updates put a new one beside the old one and change this entry.
    static string Library() {
      var kind = Environment.GetEnvironmentVariable("PROCESSOR_ARCHITECTURE") == "ARM64" ? "arm64" : IntPtr.Size == 8 ? "x64" : "x86";
      foreach (var root in new[] { Registry.LocalMachine, Registry.CurrentUser }) foreach (var at in new[] { @"SOFTWARE\WOW6432Node\", @"SOFTWARE\" })
        using (var k = root.OpenSubKey(at + @"Microsoft\EdgeUpdate\ClientState\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}")) {
          var dir = k == null ? null : k.GetValue("EBWebView") as string; if (dir == null) continue;
          var file = Path.Combine(dir, "EBWebView", kind, "EmbeddedBrowserWebView.dll"); if (File.Exists(file)) return file;
        }
      return null;
    }
    protected override HandleRef BuildWindowCore(HandleRef parent) {
      box = CreateWindowExW(0, "static", "", 0x40000000 | 0x10000000 | 0x08000000 | 0x02000000 | 0x04000000, 0, 0, 10, 10, parent.Handle, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero);
      try {
        var file = Library(); var make = file == null ? IntPtr.Zero : GetProcAddress(LoadLibraryW(file), "CreateWebViewEnvironmentWithOptionsInternal");
        if (make == IntPtr.Zero) throw new Problem("Microsoft Edge WebView2 is not on this computer");
        Directory.CreateDirectory(data);
        var error = ((Create)Marshal.GetDelegateForFunctionPointer(make, typeof(Create)))(true, 0, data, new Choices(), this); if (error != 0) throw new Problem("WebView2 did not start (" + error.ToString("x") + ")");
      } catch (Exception e) { No(e); }
      return new HandleRef(this, box);
    }
    void No(Exception e) { if (!gone) Failed("no preview: " + e.Message + "; Enter opens it in the browser"); }
    int IEnvironmentMade.Invoke(int error, object made) {
      try {
        if (gone) return 0; if (error != 0) throw new Problem("WebView2 did not start (" + error.ToString("x") + ")");
        environment = made as IWebEnvironment; if (environment == null) throw new Problem("this WebView2 is too old");
        IWebOptions options; environment.CreateCoreWebView2ControllerOptions(out options); options.put_IsInPrivateModeEnabled(1);
        environment.CreateCoreWebView2ControllerWithOptions(box, options, this);
      } catch (Exception e) { No(e); }
      return 0;
    }
    int IControllerMade.Invoke(int error, IWebController made) {
      try {
        if (error != 0) throw new Problem("WebView2 did not start (" + error.ToString("x") + ")");
        if (gone) { made.Close(); return 0; }
        controller = made; controller.get_CoreWebView2(out web); long token;
        IWebSettings s; web.get_Settings(out s); s.put_IsWebMessageEnabled(0); s.put_AreDefaultScriptDialogsEnabled(0); s.put_IsStatusBarEnabled(0); s.put_AreDevToolsEnabled(0); s.put_AreDefaultContextMenusEnabled(0); s.put_AreHostObjectsAllowed(0); s.put_IsZoomControlEnabled(0); s.put_IsBuiltInErrorPageEnabled(0);
        web.AddWebResourceRequestedFilter("*", 0); web.add_WebResourceRequested(this, out token);
        web.add_NavigationStarting(new Navigating(this, false), out token); web.add_FrameNavigationStarting(new Navigating(this, true), out token); web.add_NavigationCompleted(this, out token); web.add_NewWindowRequested(this, out token); web.add_PermissionRequested(this, out token);
        controller.put_ZoomFactor(0.7);
        web.AddScriptToExecuteOnDocumentCreated(Ahead, IntPtr.Zero);
        Fit(); Load(); Made();
      } catch (Exception e) { No(e); }
      return 0;
    }
    // The mouse works in a page, the keyboard never does: letters and arrows are for the list. A page that loads, or a script in it, can take the
    // keyboard, and then the next letters are gone. Windows gives a window that is turned off neither of the two, so this one is off until the mouse
    // moves over it, and off again with the next key. What a click takes, the panel takes back (Panel.cs, Keep).
    internal void Turn(bool to) { if (to == on || box == IntPtr.Zero) return; GetCursorPos(out last); EnableWindow(box, on = to); }
    static readonly int[] Presses = { 0x201, 0x204, 0x207, 0x20B }, Wheels = { 0x20A, 0x20E };
    internal bool Mouse(int what, IntPtr w) { // what the panel hears of it: beside the page, or over one that is off. → it is for the page
      Spot p; Box r; if (!GetCursorPos(out p) || (what == 0x200 && p.x == last.x && p.y == last.y)) return false; // Windows says "moved" also when what is under it has
      Win32.GetWindowRect(box, out r); last = p; var was = on; Turn(seen && Win32.IsWindowVisible(box) && p.x >= r.left && p.x < r.right && p.y >= r.top && p.y < r.bottom);
      // A key was the last thing and the mouse has not moved since, or Windows is set to give the wheel to the window with the keyboard. Not what the page itself sends up: that would go round in a circle
      var wheel = Wheels.Contains(what); if (!on || (wheel ? InSendMessage() : was || !Presses.Contains(what))) return false;
      var page = WindowFromPoint(p); if (!wheel) ScreenToClient(page, ref p); return Win32.PostMessageW(page, (uint)what, w, (IntPtr)(p.y << 16 | (p.x & 0xFFFF)));
    }
    int IAsking.Invoke(IntPtr sender, IAskArgs args) { args.put_State(2); return 0; } // no camera, no place, no notifications

    void Fit() {
      Box r; if (box == IntPtr.Zero || !GetClientRect(box, out r)) return;
      var source = PresentationSource.FromVisual(this); var round = (int)(16 * (source == null ? 1 : source.CompositionTarget.TransformToDevice.M11));
      SetWindowRgn(box, seen ? CreateRoundRectRgn(0, 0, r.right + 1, r.bottom + 1, round, round) : CreateRectRgn(0, 0, 0, 0), true);
      if (controller != null) { controller.put_Bounds(r); controller.put_IsVisible(1); }
    }
    protected override void OnWindowPositionChanged(Rect r) { base.OnWindowPositionChanged(r); Fit(); }

    // A page of ours about a frame is dark, and WebView2 is white until it has drawn its first page. So one of ours is seen when it has been loaded, and the
    // one before it stays until then. A hidden window would begin white again: this one is there all the time, and what is not to be seen has no area.
    void See(bool to) { late.Stop(); if (to == seen) return; seen = to; Fit(); }
    static bool Same(Page a, Page b) { return a != null && b != null && a.id == b.id && a.rev == b.rev; }
    int ILoaded.Invoke(IntPtr sender, ILoadedArgs args) { int yes; args.get_IsSuccess(out yes); if (yes == 0) return 0; drawn = shown; if (Same(wanted, shown)) See(true); return 0; }
    // beside the frames: there is nothing for this row, or (now is false) it is on its way
    internal void Empty(bool now) { wanted = null; next.Stop(); if (now || !ours) See(false); else if (seen && !late.IsEnabled) late.Start(); }

    internal void Show(Page page, bool dark) { // after a moment, so that holding the arrow does not load every page on the way
      if (page == null || page.dir == null || page.state != "ready") return;
      late.Stop(); if (Same(page, drawn)) { wanted = page; next.Stop(); See(true); return; }
      if (Same(page, wanted)) return;
      if (!dark) See(true); else if (!ours) See(false);
      wanted = page; ours = dark; next.Stop(); next.Start();
    }
    void Load() { if (web == null || wanted == null || Same(wanted, shown) || gone) return; shown = wanted; drawn = null; var c = controller as IWebController2; if (c != null) c.put_DefaultBackgroundColor(ours ? Ground : new Shade { a = 255, r = 255, g = 255, b = 255 }); web.Navigate("https://" + shown.id.ToLowerInvariant() + Own + "/index.html"); }
    // Not ExecuteScript: to the page that is a click of the person, and a script in it could then open the browser
    public void Scroll(double by) { if (web != null) web.CallDevToolsProtocolMethod("Runtime.evaluate", "{\"expression\":\"scrollBy({ top: innerHeight * " + by.ToString(System.Globalization.CultureInfo.InvariantCulture) + ", behavior: 'smooth' })\",\"userGesture\":false}", IntPtr.Zero); }

    int IRequesting.Invoke(IntPtr sender, IRequestArgs args) {
      IWebRequest request = null; IWebResponse response = null; IStream stream = null;
      try { Answer(args, ref request, ref response, ref stream); return 0; }
      finally { foreach (var o in new object[] { stream, response, request, args }) if (o != null) Marshal.ReleaseComObject(o); } // they hold the whole file, and .NET does not let go of them while the panel is open
    }
    void Answer(IRequestArgs args, ref IWebRequest request, ref IWebResponse response, ref IStream stream) {
      string uri; int kind; args.get_Request(out request); request.get_Uri(out uri); args.get_ResourceContext(out kind);
      Uri at; if (!Uri.TryCreate(uri, UriKind.Absolute, out at)) return;
      byte[] bytes = null; var type = "text/plain";
      if (shown != null && at.Host == shown.id.ToLowerInvariant() + Own) {
        try {
          var name = Uri.UnescapeDataString(at.AbsolutePath).TrimStart('/'); var root = Path.GetFullPath(shown.dir); var file = Path.GetFullPath(Path.Combine(root, name.Length == 0 ? "index.html" : name.Replace('/', '\\')));
          if (file.StartsWith(root + "\\", StringComparison.OrdinalIgnoreCase) && File.Exists(file)) { bytes = File.ReadAllBytes(file); if (!Types.TryGetValue(Path.GetExtension(file).ToLowerInvariant(), out type)) type = "application/octet-stream"; }
        } catch (Exception) { bytes = null; }
      } else if (at.Scheme == "data" || at.Scheme == "blob" || (at.Scheme == "https" && Hosts.Contains(at.Host) && (kind == 2 || kind == 5 || kind == 6))) return; // a style, a font or a script
      var data = bytes ?? new byte[0]; stream = SHCreateMemStream(data, (uint)data.Length);
      environment.CreateWebResourceResponse(stream, bytes == null ? 404 : 200, bytes == null ? "Not here" : "OK", "Content-Type: " + type + "\r\nCache-Control: no-store\r\nContent-Security-Policy: " + Rules, out response);
      args.put_Response(response);
    }
    sealed class Navigating : INavigating {
      readonly Pages pages; readonly bool frame;
      public Navigating(Pages p, bool f) { pages = p; frame = f; }
      public int Invoke(IntPtr sender, INavigateArgs args) {
        string uri; int person; args.get_Uri(out uri); args.get_IsUserInitiated(out person);
        if (uri.StartsWith("https://" + pages.shown.id.ToLowerInvariant() + Own + "/") || (frame && (uri.StartsWith("about:") || uri.StartsWith("blob:") || uri.StartsWith("data:")))) return 0;
        args.put_Cancel(1); if (person != 0) pages.Follow(uri);
        return 0;
      }
    }
    int IOpening.Invoke(IntPtr sender, IOpenArgs args) { string uri; int person; args.get_Uri(out uri); args.get_IsUserInitiated(out person); args.put_Handled(1); if (person != 0) Follow(uri); return 0; }
    void Follow(string uri) {
      if (!uri.StartsWith("https://") && !uri.StartsWith("http://") && !uri.StartsWith("mailto:")) return;
      Dispatcher.BeginInvoke(new Action(() => { Left(); try { using (System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(uri) { UseShellExecute = true })) { } } catch (Exception) { } }));
    }

    protected override void DestroyWindowCore(HandleRef h) {
      gone = true; next.Stop(); late.Stop();
      try { if (controller != null) controller.Close(); } catch (Exception) { }
      foreach (var o in new object[] { web, controller, environment }) if (o != null) Marshal.FinalReleaseComObject(o);
      web = null; controller = null; environment = null; DestroyWindow(h.Handle); box = IntPtr.Zero;
    }
  }
}
