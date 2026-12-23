// npm run tour → site/tour.mp4, site/tour.jpg and brand/tour.gif: the real panel with the sample data of the site, played
// off the screen. Needs swiftc, Google Chrome and ffmpeg. Nothing of this computer's tabs or sessions is read.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { besidePage } from '../../lib/frame/beside.mjs';

const at = (p) => fileURLToPath(new URL(p, import.meta.url)), tmp = process.env.TOUR_DIR || mkdtempSync(path.join(tmpdir(), 'tour-'));
const { TABS, LISTS, MADE, CLAUDE, PAGES, COMPARED, SERVER, opened } = new Function(`${['frames', 'server', 'data', 'pages'].map((f) => readFileSync(at(`../../site/${f}.js`), 'utf8')).join('\n')}\nreturn { TABS, LISTS, MADE, CLAUDE, PAGES, COMPARED, SERVER, opened };`)();

// ── the script. ch: the key in the row under the window; key and what: shown large; hold: how long to look at it, in ms
const steps = [], add = (action, hold, more = {}) => steps.push({ do: action, hold, ...more });
const type = (text, last) => [...text].forEach((c, i) => add('type', i + 1 < text.length ? 65 : last, { arg: text.slice(0, i + 1), key: text.slice(0, i + 1), what: 'search', words: true }));
const open = (hold, more) => add('open', hold, { key: '⌥ F', what: 'open the panel', ...more });
const mark = (what) => add('group', 1500, { key: '⌘ ↩', what }), pick = (what, hold) => add('scope', hold, { key: '⌘ S', what });
add('rest', 900, { ch: 'open', set: { front: 'Flaky login test' } }); open(1800);
add('rest', 1, { ch: 'type' }); type('payments fail twice', 1700);
add('list', 1300, { ch: 'look', arg: 1, key: '→', what: 'past sessions' }); add('list', 600, { arg: -1, key: '←', what: 'open tabs' }); add('list', 2000, { arg: -1, key: '←', what: 'artifacts' });
add('esc', 1300, { key: 'esc', what: 'clear the search' }); for (const x of ['Business model', 'Codebase map', 'Checkout sequence']) add('move', 1400, { arg: 1, key: '↓', what: x });
add('enter', 1700, { ch: 'go', key: '↩', what: 'open it in the browser', web: 'Checkout sequence' }); open(450); type('payments', 700); add('enter', 1800, { key: '↩', what: 'go to that tab, in its window', set: { front: 'Checkout retry bug' }, front: 'Checkout retry bug' });
open(500, { ch: 'combine' }); add('list', 800, { arg: -1, key: '←', what: 'artifacts' }); pick('start from this artifact', 1400);
for (const what of ['inbox', 'server', 'frames']) add('list', 200, { arg: -1, key: '←', what }); add('list', 200, { arg: -1, key: '←', what: 'groups' }); add('list', 700, { arg: -1, key: '←', what: 'codebases' }); pick('and this codebase', 1300); add('list', 700, { arg: -1, key: '←', what: 'past sessions' }); pick('and this session', 1600);
add('enter', 900, { key: '↩', what: 'a new session with all three', claude: 0, set: { made: '1' } }); for (let ms = 900; ms < CLAUDE.long; ms += 90) add('rest', 90, { claude: ms });
add('rest', 2800, { web: MADE.title, at: 'localhost:3000/exports' });
open(450, { ch: 'gather', set: { front: 'Invoice exports' } }); add('list', 900, { arg: -1, key: '←', what: 'it is here now' }); type('invoice', 700); mark('mark what matches'); mark('one group');
add('esc', 1300, { key: 'esc', what: 'all artifacts, the group on top' }); add('list', 500, { arg: 1, key: '→', what: 'open tabs' }); type('checkout', 700); mark('three tabs, three windows'); add('group', 2000, { key: '⌘ ↩', what: 'one window', only: ['Checkout retry bug', 'French checkout copy', 'Receipt emails'] });
const [ada, mine] = LISTS.frames.rows, toInbox = (hold, what) => { add('list', 250, { arg: -1, key: '←', what: 'artifacts' }); add('list', hold, { arg: -1, key: '←', what }); }, toFrames = (hold, what, from = 200, says = 'inbox') => { toInbox(from, says); add('list', 200, { arg: -1, key: '←', what: 'server' }); add('list', hold, { arg: -1, key: '←', what }); };
open(450, { ch: 'share', set: { front: 'Flaky login test' }, front: 'Flaky login test' }); toFrames(1900, 'how ada got there', 3200, 'what the Claude of ada found'); add('mark', 900, { key: '⇥', what: 'mark it' }); add('group', 3000, { key: '⌘ ↩', what: 'why two results?' });
add('esc', 250, { key: 'esc', what: 'clear the marks' }); add('move', 700, { arg: -1, key: '↑', what: 'the one of ada' }); add('enter', 2600, { key: '↩', what: 'go into it, in a copy', tab: opened(ada), set: { front: opened(ada).title, in: '1', away: 'Flaky login test' } });
open(450); toFrames(1500, 'the way back is on top'); add('enter', 1300, { key: '↩', what: 'back to my own', set: { front: 'Flaky login test', away: '' }, front: 'Flaky login test' });
open(350); toFrames(500, 'frames'); add('move', 1100, { arg: 1, key: '↓', what: 'this one is mine' }); add('share', 2600, { key: '⌘ L', what: 'share it', tab: opened(mine, true) });
open(450, { ch: 'remove', set: { front: 'Checkout retry bug' }, front: 'Checkout retry bug' }); add('list', 700, { arg: 1, key: '→', what: 'past sessions' }); add('move', 450, { arg: 1, key: '↓', what: 'next' }); add('remove', 900, { key: '⌘ ⌫', what: 'pick to delete' });
add('move', 250, { arg: 1, key: '↓', what: 'next' }); add('move', 400, { arg: 1, key: '↓', what: 'next' }); add('remove', 1400, { key: '⌘ ⌫', what: 'and this one' }); add('enter', 2000, { key: '↩', what: 'both to the Trash' });

// ── the real panel: panel/Panel.swift with another service and another ending
for (const f of ['made', 'looked', 'read', 'in', 'away']) rmSync(path.join(tmp, f), { force: true });
for (const [title, p] of Object.entries(PAGES)) { const dir = path.join(tmp, 'pages', title); mkdirSync(dir, { recursive: true }); writeFileSync(path.join(dir, 'index.html'), `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:${p.bg}}svg{display:block;width:100%}</style>${p.svg}`); }
const sheet = (name, blocks) => { const dir = path.join(tmp, 'pages', name); mkdirSync(dir, { recursive: true }); writeFileSync(path.join(dir, 'index.html'), besidePage(blocks)); };
for (const r of [...LISTS.frames.rows, ...LISTS.inbox.rows, ...SERVER]) sheet(r.id, r.page);
for (const [two, c] of Object.entries(COMPARED)) sheet(two, c.page);
sheet('back', [{ title: 'You were in', lines: ['“Flaky login test”'] }, { title: 'Its folder', lines: ['~/code/api'] }]);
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
const W = 1360, H = 560, esc = (s) => s.replace(/[&<>]/g, (c) => `&#${c.charCodeAt()};`), byTitle = (x) => TABS.find((t) => t.title === x);
const picks = [LISTS.artifacts.rows[0], LISTS.code.rows[0], LISTS.past.rows[0]], made = { title: MADE.title, win: 1 };
const more = []; // the tabs that were opened for a frame stay
let here = byTitle('Flaky login test'), open_ = false, only = null, claude = null, isMade = false;
const frames = steps.map((s, i) => {
  if (s.front) here = byTitle(s.front);
  if (s.tab) { more.unshift(here = { ...s.tab, win: 2 }); claude = null; only = null; }
  if (s.claude === 0) { here = made; isMade = true; }
  if (s.claude !== undefined) claude = s.claude; else if (s.do !== 'rest' && s.front) claude = null;
  if (s.do === 'open') { open_ = true; only = null; }
  if (s.web || s.claude === 0 || (s.front && s.do === 'enter') || s.tab || s.only) open_ = false;
  if (s.only) { only = s.only.map(byTitle); here = only[0]; claude = null; }
  const tabs = only || [...(isMade && here.win === 1 ? [made] : here.win === 2 ? more : []), ...TABS.filter((t) => t.win === here.win)];
  const strip = s.web ? `<span class="on">${esc(s.at || `${s.web}, in your browser`)}</span>` : `<span class="win">${only ? '“checkout”' : `Window ${here.win} of 3`}</span>` + tabs.map((t) => `<span class="${t === here ? 'on' : ''}">${esc(t.title)}</span>`).join('');
  const p = (cls, text) => `<p class="${cls}">${esc(text)}</p>`, stream = here === made;
  const lines = stream ? CLAUDE.at(claude ?? CLAUDE.long, picks).map(([cls, text]) => p(cls, text)) : here.command ? [p('you', `${here.folder} $ ${here.command}`), ...here.did.map((d) => p('did', d)), ...(here.about ? [p('you', `> ${here.about}`)] : []), p('say', here.now), p('you caret', '> ')] : [p('you', `> ${here.about.split('|')[0]}`), ...here.did.map((d) => p('did', d)), p('', here.now), p('you caret', '> ')];
  const keys = s.key ? `<div class="float">${s.words ? `<kbd class="words">${esc(s.key)}</kbd>` : s.key.split(' ').map((k) => `<kbd>${k}</kbd>`).join('')}<span>${esc(s.what)}</span></div>` : '';
  return { ms: s.hold, html: `<div class="stage${open_ ? '' : ' bare'}"><div class="strip">${strip}</div><div class="body${stream ? ' stream' : ''}">${lines.join('')}</div>${s.web ? `<div class="web" style="background:${PAGES[s.web].bg}">${PAGES[s.web].svg}</div>` : ''}${open_ ? `<img src="data:image/png;base64,${readFileSync(path.join(tmp, `${i}.png`)).toString('base64')}">` : ''}${keys}</div>` };
});
// what a key did stays on screen while the next thing happens by itself
for (let i = 1; i < frames.length; i++) if (steps[i].claude && steps[i].claude < 1800) frames[i].html = frames[i].html.replace(/<\/div>$/, `${frames[i - 1].html.match(/<div class="float">.*?<\/div>/)?.[0] || ''}</div>`);
const css = readFileSync(at('../../site/style.css'), 'utf8').replace(/@font-face[^}]*\}/g, '');
writeFileSync(path.join(tmp, 'scene.html'), `<!doctype html><meta charset="utf-8"><style>${css}
  body { display: block; padding: 0; min-height: 0; height: auto; background: #0f1115; }
.stage { width: ${W}px; height: ${H}px; border-radius: 0; } .stage img { position: absolute; left: 50%; top: 84px; translate: -50% 0; zoom: .5; filter: drop-shadow(0 30px 60px #000a); } .stage .body { transition: none; } .caret::after { animation: none !important; }
</style><div id="scene"></div>`);

const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--disable-gpu', '--no-first-run', '--hide-scrollbars', `--user-data-dir=${tmp}/chrome`, '--remote-debugging-port=9391', 'about:blank'], { stdio: 'ignore' });
try {
  let page; for (let i = 0; i < 60 && !page; i++) { await wait(250); page = await fetch('http://127.0.0.1:9391/json').then((r) => r.json()).then((l) => l.find((x) => x.type === 'page')).catch(() => null); }
  const ws = new WebSocket(page.webSocketDebuggerUrl), waiting = new Map(); let n = 0;
  await new Promise((ok) => (ws.onopen = ok)); ws.onmessage = (m) => { const d = JSON.parse(m.data); waiting.get(d.id)?.(d.result); };
  const call = (method, params = {}) => new Promise((ok) => { waiting.set(++n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
  await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  await call('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 2, mobile: false });
  await call('Page.navigate', { url: `file://${tmp}/scene.html` }); await wait(800);
  for (const [i, f] of frames.entries()) {
await call('Runtime.evaluate', { awaitPromise: true, expression: `(async () => { scene.innerHTML = ${JSON.stringify(f.html)}; const i = document.querySelector('#scene img'), b = document.querySelector('.stream'); if (b) b.scrollTop = b.scrollHeight; if (i) await i.decode(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); })()` });
    writeFileSync(path.join(tmp, `f${i}.png`), Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  }
  ws.close();
} finally { chrome.kill(); }

// ── the files
const list = frames.map((f, i) => `file 'f${i}.png'\nduration ${(f.ms / 1000).toFixed(3)}`).join('\n') + `\nfile 'f${frames.length - 1}.png'\n`;
writeFileSync(path.join(tmp, 'list.txt'), list);
const total = steps.reduce((ms, s) => ms + s.hold, 0), ff = (...a) => execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(tmp, 'list.txt'), ...a], { stdio: 'inherit' });
ff('-vf', `fps=30,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p`, '-t', (total / 1000).toFixed(2), '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '21', '-tune', 'animation', '-movflags', '+faststart', '-map_metadata', '-1', '-an', at('../../site/tour.mp4'));
ff('-vf', `fps=10,scale=1100:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=160:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`, '-loop', '0', at('../tour.gif'));
let t = 0; const chapters = []; steps.forEach((s) => { if (s.ch) chapters.push([s.ch, +(t / 1000).toFixed(2)]); t += s.hold; });
const still = steps.findIndex((s) => s.what === 'clear the search');
// pictures for the guide (docs/GUIDE.md)
mkdirSync(at('../../site/docs/img'), { recursive: true });
const picture = (name, n) => execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', path.join(tmp, `f${n}.png`), '-vf', 'scale=1360:-1', '-q:v', '4', at(`../../site/docs/img/${name}.jpg`)]);
const last = (text) => steps.findLastIndex((s) => s.what === text), typed = (text) => steps.findIndex((s) => s.key === text && s.words);
for (const [name, n] of [['open', steps.findIndex((s) => s.do === 'open')], ['search', typed('payments fail twice')], ['artifacts', last('Business model')], ['scope', last('and this session')], ['stream', steps.findIndex((s) => s.claude > 8800)], ['groups', last('one group')], ['letter', last('what the Claude of ada found')], ['frames', last('how ada got there')], ['compare', last('why two results?')], ['delete', last('and this one')]]) picture(name, n);
execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', path.join(tmp, `f${still}.png`), '-vf', `scale=1360:-1`, '-q:v', '3', at('../../site/tour.jpg')]);
writeFileSync(at('../../site/chapters.js'), `// written by brand/tour/make.mjs: where each key starts in tour.mp4, in seconds\nconst CHAPTERS = ${JSON.stringify(chapters)};\n`);
console.log(`${(t / 1000).toFixed(1)} s, ${frames.length} pictures in ${tmp}`, JSON.stringify(chapters));
