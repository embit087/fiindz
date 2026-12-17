// npm run tour → site/tour.mp4, site/tour.jpg and brand/tour.gif: the real panel with the sample data of the site, played
// off the screen. Needs swiftc, Google Chrome and ffmpeg. Nothing of this computer's tabs or sessions is read.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const at = (p) => fileURLToPath(new URL(p, import.meta.url)), tmp = process.env.TOUR_DIR || mkdtempSync(path.join(tmpdir(), 'tour-'));
const { TABS, LISTS, PAGES } = new Function(`${readFileSync(at('../../site/data.js'), 'utf8')}\n${readFileSync(at('../../site/pages.js'), 'utf8')}\nreturn { TABS, LISTS, PAGES };`)();

// ── the script. ch: the key in the row under the window; key: what is pressed; hold: how long to look at it, in ms
const steps = [], say = (text, ms, last) => [...text].forEach((c, i) => steps.push({ do: 'type', arg: text.slice(0, i + 1), key: text.slice(0, i + 1), typed: true, hold: i + 1 < text.length ? ms : last }));
const add = (action, hold, more = {}) => steps.push({ do: action, hold, ...more });
add('rest', 900, { ch: 'open', front: 'Flaky login test' });
add('open', 1900, { key: '⌥ F' });
steps.push({ ch: 'type', do: 'rest', hold: 1 }); say('payments fail twice', 70, 1700);
add('list', 1500, { ch: 'lists', arg: 1, key: '→' }); add('list', 700, { arg: -1, key: '←' }); add('list', 2000, { arg: -1, key: '←' });
add('esc', 900, { ch: 'choose', key: 'esc' }); add('move', 1200, { arg: 1, key: '↓' }); add('move', 1500, { arg: 1, key: '↓' });
add('enter', 1900, { ch: 'go', key: '↩', web: 'Error budget' }); add('open', 500, { key: '⌥ F' }); say('payments', 70, 700); add('enter', 1700, { key: '↩', front: 'Checkout retry bug' });
add('open', 500, { ch: 'gather', key: '⌥ F' }); say('checkout', 70, 800); add('group', 1700, { key: '⌘ ↩' }); add('group', 2000, { key: '⌘ ↩', only: ['Checkout retry bug', 'French checkout copy', 'Receipt emails'] });
add('open', 500, { ch: 'remove', key: '⌥ F' }); add('list', 900, { arg: 1, key: '→' }); add('move', 450, { arg: 1, key: '↓' }); add('remove', 900, { key: '⌘ ⌫' });
add('move', 300, { arg: 1, key: '↓' }); add('move', 450, { arg: 1, key: '↓' }); add('remove', 1600, { key: '⌘ ⌫' }); add('enter', 2000, { key: '↩' });

// ── the real panel: panel/Panel.swift with another service and another ending
LISTS.artifacts.rows.forEach((r, i) => { const dir = path.join(tmp, 'pages', String(i)), p = PAGES[r.title]; mkdirSync(dir, { recursive: true }); writeFileSync(path.join(dir, 'index.html'), `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:${p.bg}}svg{display:block;width:100%;max-width:1000px;margin:auto}</style>${p.svg}`); });
let source = readFileSync(at('../../panel/Panel.swift'), 'utf8');
const swap = (a, b) => { if (source.split(a).length !== 2) throw Error(`Panel.swift has changed: ${a}`); source = source.replace(a, () => b); };
source = source.slice(0, source.indexOf('if CommandLine.arguments.contains("--windows")'));
swap('guard let node = info["FiindzNode"] as? String, let script = info["FiindzScript"] as? String else { return nil }', `_ = info; let node = ${JSON.stringify(process.execPath)}, script = ${JSON.stringify(at('service.mjs'))}`);
swap('private(set) var view: Quiet?', 'var view: Quiet?');
swap('NSSize(width: 1280, height: 760)', 'NSSize(width: 1200, height: 456)');
writeFileSync(path.join(tmp, 'main.swift'), source + readFileSync(at('panel.swift'), 'utf8'));
execFileSync('swiftc', ['-O', '-o', path.join(tmp, 'panel'), path.join(tmp, 'main.swift')], { stdio: ['ignore', 'ignore', 'inherit'] });
writeFileSync(path.join(tmp, 'steps.json'), JSON.stringify(steps));
execFileSync(path.join(tmp, 'panel'), [path.join(tmp, 'steps.json'), tmp], { env: { ...process.env, TOUR_DIR: tmp }, stdio: ['ignore', 'ignore', 'ignore'], timeout: 180000 });

// ── the Terminal window around it, drawn with the styles of the site
const W = 1360, H = 520, BAR = 64, esc = (s) => s.replace(/[&<>]/g, (c) => `&#${c.charCodeAt()};`);
let here = TABS[0], open = false, tabs = TABS;
const frames = steps.map((s, i) => {
  if (s.front) here = TABS.find((t) => t.title === s.front);
  if (s.do === 'open') { open = true; tabs = TABS; }
  const was = open; if (s.web || (s.front && s.do === 'enter') || s.only) open = false;
  if (s.only) { tabs = s.only.map((x) => TABS.find((t) => t.title === x)); here = tabs[0]; }
  const strip = s.web ? `<span class="on">${esc(s.web)}, in your browser</span>` : tabs.map((t) => `<span class="${t === here ? 'on' : ''}">${esc(t.title)}</span>`).join('');
  const lines = [`<p class="you">&gt; ${esc(here.about.split('|')[0])}</p>`, ...here.did.map((d) => `<p class="did">${esc(d)}</p>`), `<p>${esc(here.now)}</p>`, '<p class="you caret">&gt; </p>'].join('');
  return { ms: s.hold, png: open ? i : null, key: s.key || '', typed: !!s.typed, html: `<div class="stage${open ? '' : ' bare'}"><div class="strip">${strip}</div><div class="body">${lines}</div>${s.web ? `<div class="web" style="background:${PAGES[s.web].bg}">${PAGES[s.web].svg}</div>` : ''}${open ? `<img src="data:image/png;base64,${readFileSync(path.join(tmp, `${i}.png`)).toString('base64')}">` : ''}</div>`, was };
});
const css = readFileSync(at('../../site/style.css'), 'utf8').replace(/@font-face[^}]*\}/g, '');
writeFileSync(path.join(tmp, 'scene.html'), `<!doctype html><meta charset="utf-8"><style>${css}
  body { display: block; padding: 0; min-height: 0; height: auto; background: #0f1115; }
  .stage { width: ${W}px; height: ${H}px; border-radius: 0; } .stage img { position: absolute; left: 50%; top: calc(50% + 17px); translate: -50% -50%; zoom: .5; filter: drop-shadow(0 30px 60px #000a); } .stage .body { transition: none; }
  #bar { height: ${BAR}px; display: flex; align-items: center; justify-content: center; } #bar kbd { padding: 6px 16px; border-radius: 8px; background: #ffb51f; color: #14171a; font-size: 22px; font-weight: 600; } #bar kbd.typed { background: #2b3038; color: #eef0f3; font: 500 18px var(--mono); }
</style><div id="scene"></div><div id="bar"></div>`);

const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars', `--user-data-dir=${tmp}/chrome`, '--remote-debugging-port=9391', 'about:blank'], { stdio: 'ignore' });
try {
  let page; for (let i = 0; i < 60 && !page; i++) { await wait(250); page = await fetch('http://127.0.0.1:9391/json').then((r) => r.json()).then((l) => l.find((x) => x.type === 'page')).catch(() => null); }
  const ws = new WebSocket(page.webSocketDebuggerUrl), waiting = new Map(); let n = 0;
  await new Promise((ok) => (ws.onopen = ok)); ws.onmessage = (m) => { const d = JSON.parse(m.data); waiting.get(d.id)?.(d.result); };
  const call = (method, params = {}) => new Promise((ok) => { waiting.set(++n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
  await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  await call('Emulation.setDeviceMetricsOverride', { width: W, height: H + BAR, deviceScaleFactor: 2, mobile: false });
  await call('Page.navigate', { url: `file://${tmp}/scene.html` }); await wait(800);
  for (const [i, f] of frames.entries()) {
    await call('Runtime.evaluate', { awaitPromise: true, expression: `(async () => { scene.innerHTML = ${JSON.stringify(f.html)}; bar.innerHTML = ${JSON.stringify(f.key ? `<kbd class="${f.typed ? 'typed' : ''}">${esc(f.key)}</kbd>` : '')}; const i = document.querySelector('#scene img'); if (i) await i.decode(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); })()` });
    writeFileSync(path.join(tmp, `f${i}.png`), Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  }
  ws.close();
} finally { chrome.kill(); }

// ── the files
const list = frames.map((f, i) => `file 'f${i}.png'\nduration ${(f.ms / 1000).toFixed(3)}`).join('\n') + `\nfile 'f${frames.length - 1}.png'\n`;
writeFileSync(path.join(tmp, 'list.txt'), list);
const total = steps.reduce((ms, s) => ms + s.hold, 0), ff = (...a) => execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(tmp, 'list.txt'), ...a], { stdio: 'inherit' });
ff('-vf', `crop=${W * 2}:${H * 2}:0:0,fps=30,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p`, '-t', (total / 1000).toFixed(2), '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '21', '-tune', 'animation', '-movflags', '+faststart', '-map_metadata', '-1', '-an', at('../../site/tour.mp4'));
ff('-vf', `fps=12,scale=1200:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`, '-loop', '0', at('../tour.gif'));
let t = 0; const chapters = []; steps.forEach((s) => { if (s.ch) chapters.push([s.ch, +(t / 1000).toFixed(2)]); t += s.hold; });
const still = steps.findIndex((s) => s.ch === 'choose') - 1;
execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', path.join(tmp, `f${still}.png`), '-vf', `crop=${W * 2}:${H * 2}:0:0,scale=1360:-1`, '-q:v', '3', at('../../site/tour.jpg')]);
writeFileSync(at('../../site/chapters.js'), `// written by brand/tour/make.mjs: where each key starts in tour.mp4, in seconds\nconst CHAPTERS = ${JSON.stringify(chapters)};\n`);
console.log(`${(t / 1000).toFixed(1)} s, ${frames.length} pictures in ${tmp}`, JSON.stringify(chapters));
