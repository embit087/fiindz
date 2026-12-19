using System;
using System.Collections.Generic;

static class Panel {
  public static object Command(string[] a) {
    switch (a[0]) {
      case "hotkey": return new Dictionary<string, object> { { "name", a[1] } };
      case "panel-state": return new Dictionary<string, object> { { "running", false } };
      default: return null;
    }
  }
}
