// macOS, Windows or Linux: what the visitor has, or has chosen. The home page and the manual write the keys and the install
// commands for it, from this one place.
const SYSTEMS = {
  mac: { name: 'macOS', pc: 'Mac', run: 'fiindz', needs: ['macOS 14 or later', 'macOS 14+'], install: ['npm install -g --allow-git=all github:embit087/fiindz', 'fiindz --panel on'] },
  windows: { name: 'Windows', pc: 'PC', run: 'fiindz.cmd', needs: ['Windows 11, in PowerShell or cmd', 'Windows 11'], install: ['npm.cmd install -g --allow-remote=all https://github.com/embit087/fiindz/tarball/main', 'fiindz.cmd --panel on'] },
  linux: { name: 'Linux', pc: 'PC', run: 'fiindz', needs: ['The panel below needs macOS or Windows', 'commands only', 'no panel'], install: ['npm install -g --allow-git=all github:embit087/fiindz', 'fiindz --ls'] },
};
const System = (() => {
  const kept = () => { try { return localStorage.getItem('system'); } catch { return null; } };
  const has = `${navigator.userAgentData?.platform || navigator.platform || ''} ${navigator.userAgent}`; // a phone has neither: the computer it belongs to is a guess
  let name = SYSTEMS[kept()] ? kept() : /android|windows|win32/i.test(has) ? 'windows' : /mac|iphone|ipad/i.test(has) ? 'mac' : /linux|x11|cros/i.test(has) ? 'linux' : 'mac';
  const changed = [], KEY = { '↩': 'Enter', '⌫': 'Backspace' }, mark = () => { document.documentElement.dataset.system = name; document.querySelectorAll('[data-system-is]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.systemIs === name)); };
  // the keys of a Mac in a text → those of this system
  const keys = (text) => (name === 'mac' ? text : text.replace(/\uFE0E/g, '').replace(/⌥ or ⌘/g, 'Ctrl or Shift').replace(/⌥ ?F\b|Option\+F/g, 'Alt+Shift+Z').replace(/⌘ ?([↩⌫↑↓A-Z0-9])/g, (_, k) => `Ctrl+${KEY[k] || k}`).replace(/↩/g, 'Enter').replace(/⇥/g, 'Tab').replace(/\besc\b/g, 'Esc').replace(/\bthe Trash\b/g, 'the Recycle Bin'));
  addEventListener('DOMContentLoaded', mark);
  document.addEventListener('click', (e) => {
    const to = e.target.closest?.('[data-system-is]')?.dataset.systemIs; if (!to || to === name) return;
    name = to; try { localStorage.setItem('system', to); } catch {} mark(); changed.forEach((f) => f());
  });
  return { get name() { return name; }, keys, onchange: (f) => changed.push(f) };
})();
