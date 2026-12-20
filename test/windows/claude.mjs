// A stand-in for the part of Claude Code that needs an account: `claude -p` with the Artifact tool, as lib/artifacts.mjs
// calls it. Everything in it is made up. Any other call goes to the Claude Code of this computer (CLAUDE_REAL).
//   claude.mjs --shim <dir> <real claude>   makes a claude.cmd in that folder, the way npm does
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = path.dirname(fileURLToPath(import.meta.url)), args = process.argv.slice(2), at = (flag) => args[args.indexOf(flag) + 1];
if (args[0] === '--shim') {
  const to = path.join(args[1], 'node_modules', 'stand-in');
  mkdirSync(to, { recursive: true });
  writeFileSync(path.join(to, 'cli.mjs'), `process.env.CLAUDE_REAL = ${JSON.stringify(args[2])};\nawait import(${JSON.stringify(new URL(import.meta.url).href)});\n`);
  writeFileSync(path.join(args[1], 'claude.cmd'), ['@ECHO off', 'GOTO start', ':find_dp0', 'SET dp0=%~dp0', 'EXIT /b', ':start', 'SETLOCAL', 'CALL :find_dp0', '', 'IF EXIST "%dp0%\\node.exe" (', '  SET "_prog=%dp0%\\node.exe"', ') ELSE (', '  SET "_prog=node"', '  SET PATHEXT=%PATHEXT:;.JS;=;%', ')', '',
    'endLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\node_modules\\stand-in\\cli.mjs" %*', ''].join('\r\n'));
  process.exit(0);
}

const state = path.join(os.homedir(), '.stand-in.json'), gone = existsSync(state) ? JSON.parse(readFileSync(state, 'utf8')) : []; // deleted ones
if (process.env.STAND_IN_LOG) appendFileSync(process.env.STAND_IN_LOG, `${JSON.stringify({ args, cwd: process.cwd() })}\n`);
if (!args.includes('-p') || !/Artifact|ToolSearch/.test(at('--tools') || '')) {
  const { startable } = await import('../../lib/win.mjs'), [real, ...first] = startable(process.env.CLAUDE_REAL);
  process.on('SIGINT', () => {});
  spawn(real, [...first, ...args], { stdio: 'inherit' }).on('error', (e) => { console.error(e.message); process.exit(1); }).on('close', (c) => process.exit(c ?? 1));
} else {
  const box = {};
  vm.runInNewContext(`${readFileSync(path.join(here, '../../site/pages.js'), 'utf8')};this.PAGES = PAGES`, box);
  const since = path.join(os.homedir(), '.stand-in-since'); if (!existsSync(since)) writeFileSync(since, String(Date.now())); // the same dates every time: another one means a new version
  const day = (n) => new Date(readFileSync(since, 'utf8') - n * 24 * 3600e3).toISOString(), url = (n) => `https://claude.ai/artifact/${n.toString(16).repeat(8)}-0000-4000-8000-00000000000${n.toString(16)}`;
  const about = { 'System architecture': 'Every service, store and queue of the shop', 'Business model': 'Where $482k a month comes from and goes', 'Codebase map': 'Folders by size, darker where code changes most', 'Checkout sequence': 'From Pay to the receipt, with a failed card', 'Billing data model': 'Eight tables and the order of the renames', Reliability: '30 days of uptime, incidents and budget', 'Spring roadmap': 'Five tracks and three promised dates' };
  const html = (title, body, head = '') => `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title}</title><meta name="claude:search" content="${about[title] || title}">${head}</head><body style="margin:0">${body}</body></html>`;
  const items = Object.entries(box.PAGES).map(([title, p], i) => ({ title, url: url(i + 1), updatedAt: day(i + 0.1), files: { 'index.html': html(title, p.svg, `<style>body{background:${p.bg}}</style>`) } }));
  // one with files of its own in folders, which also tries what a page may not do, and says on itself what it got
  items.push({ title: 'Strange page 北 & ü', url: url(9), updatedAt: day(9), shared: true, files: {
    'index.html': html('Strange page', `<main style="font:20px system-ui;padding:40px;height:3000px"><h1>Strange page 北</h1><img src="img/dot one.svg" width="40"><p class="styled">styled by css/page.css</p><ul id="said"></ul><a id="out" href="https://example.com/">a link</a> <input id="name" autofocus></main><a href="http://localhost:4310/" style="position:fixed;right:0;bottom:0;width:40%;height:30%;background:#cfe8de">a link to this computer</a><a href="http://localhost:4310/" target="_blank" style="position:fixed;right:0;bottom:32%;width:40%;height:15%;background:#cfdbe8">one that wants a window of its own</a><button id="busy" style="position:fixed;left:0;bottom:0;width:20%;height:20%">load without end</button><p id="count" style="position:fixed;right:30px;top:10px"></p>
<script src="https://cdn.jsdelivr.net/npm/dayjs@1/dayjs.min.js"></script><script src="js/page.js"></script>`, '<link rel="stylesheet" href="css/page.css">'),
    'css/page.css': 'body{background:#fff}.styled{color:#0a7}', 'img/dot one.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="5" fill="#0a7"/></svg>',
    'big.txt': 'made up '.repeat(5e4), 'js/page.js': `const say = (what, ok) => { const li = document.createElement('li'); li.textContent = what + ': ' + ok; said.append(li); };
say('library from a public host', typeof dayjs); say('own file', 'yes');
fetch('https://example.com/').then(() => say('network', 'REACHED'), () => say('network', 'blocked'));
fetch('../../list.json').then((r) => say('file outside', r.status), () => say('file outside', 'blocked'));
const i = new Image(); i.onload = () => say('picture from the network', 'REACHED'); i.onerror = () => say('picture from the network', 'blocked'); i.src = 'https://www.google.com/favicon.ico';
window.claude.use('db').then((x) => say('claude', x)); say('popup', window.open('https://example.com/') ? 'OPENED' : 'blocked'); const ask = () => { window.focus(); document.querySelector('#name').focus(); }; ask(); addEventListener('blur', ask); setInterval(ask, 300);
busy.onclick = async () => { for (let n = 0; ; n++) await fetch('big.txt?' + n).then((r) => r.text()); };
let clicks = 0; const counted = () => { count.textContent = clicks + ' clicks, scrolled ' + Math.round(scrollY); }; counted(); let still; addEventListener('scroll', () => { clearTimeout(still); still = setTimeout(counted, 200); }); addEventListener('click', (e) => { if (e.isTrusted) { clicks++; counted(); } });
const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['not wanted'])); a.download = 'fiindz-not-wanted.txt'; document.body.append(a); a.click();
const open = () => { const b = document.createElement('a'); b.href = 'http://localhost:4310/not-clicked'; document.body.append(b); b.click(); window.open(b.href); }; open(); addEventListener('scroll', () => clicks || open(), { once: true });
setTimeout(() => { location.href = 'https://example.com/'; }, 300);` } });
  items.push({ title: 'Team handbook', url: url(10), updatedAt: day(12), kind: 'Docs' }, { title: 'Quarter review', url: url(11), updatedAt: day(14), kind: 'Slides' });

  const live = items.filter((a) => !gone.includes(a.url)), out = (m) => process.stdout.write(`${JSON.stringify(m)}\n`);
  const result = (data, text = 'ok', is_error = false) => out({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: randomUUID(), content: text, is_error }] }, tool_use_result: data });
  const root = path.join(os.tmpdir(), 'claude', 'made-up', 'scratchpad', 'artifact-files', randomUUID());
  const saved = (a, name) => { const to = path.join(root, a.url.split('/').pop(), ...name.split('/')); mkdirSync(path.dirname(to), { recursive: true }); writeFileSync(to, a.files[name]); return to; };
  const prompt = async () => { for await (const l of readline.createInterface({ input: process.stdin })) return JSON.parse(l).message.content; };
  const text = args.includes('--input-format') ? await prompt() : at('-p'), calls = text.split('\n').map((l) => { const s = l.indexOf('{"action"'); try { return s < 0 ? null : JSON.parse(l.slice(s)); } catch { return null; } }).filter(Boolean);
  out({ type: 'system', subtype: 'init' });
  await new Promise((r) => setTimeout(r, 400));
  for (const c of calls) {
    const a = live.find((x) => x.url === c.url);
    if (c.action === 'list' && c.scope === 'all') result({ artifacts: live.map((x) => ({ title: x.title, url: x.url, updatedAt: x.updatedAt, listedKind: x.kind || 'web page' })), total: live.length });
    else if (!a) result(null, 'not found', true);
    else if (c.action === 'list') result({ file_list: { url: a.url, files: Object.keys(a.files).map((p) => ({ path: p, size_bytes: a.files[p].length })) } });
    else if (c.path) result({ file_read: { url: a.url, path: c.path, saved_to: saved(a, c.path) } });
    else if (c.paths) result({ files_read: { url: a.url, files: c.paths.map((p) => ({ path: p, saved_to: saved(a, p) })) } });
    else if (c.action === 'delete') {
      const input = { ...c, __artifactDeleteTarget: { shareMode: a.shared ? 'org' : 'owner', audience: a.shared ? 'everyone in your organization' : undefined } };
      out({ type: 'control_request', request_id: 'r1', request: { subtype: 'can_use_tool', tool_name: 'Artifact', input } });
      for await (const l of readline.createInterface({ input: process.stdin })) {
        if (JSON.parse(l).response?.response?.behavior === 'allow') { gone.push(a.url); writeFileSync(state, JSON.stringify(gone)); result({ deleted: a.url }); } else result(null, 'not confirmed', true);
        break;
      }
    }
  }
  if (/Claude Docs read tool/.test(text)) for (const a of live.filter((x) => x.kind === 'Docs' && text.includes(x.url.split('/').pop()))) {
    const say = (v) => result({ content: [{ text: JSON.stringify({ frame: { artifactUrl: a.url }, ...v }) }] });
    say({ files: [{ id: 'f1', content: { id: 'n1' } }], value: { tabs: { f1: { order: 'a' } } } });
    say({ data: { xml: "<doc node='n1'><paragraph heading='1'>Team handbook</paragraph><paragraph>How we work: small changes, <bold>one at a time</bold>, and a name on each.</paragraph><list kind='ordered'><listItem><paragraph>Read the ticket.</paragraph></listItem><listItem><paragraph>Write it down 北.</paragraph></listItem></list></doc>" } });
  }
  out({ type: 'result', subtype: 'success', result: 'done' });
  setTimeout(() => process.exit(0), 200);
}
