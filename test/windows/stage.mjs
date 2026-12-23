// The made-up computer of the tests on Windows: projects, servers, sessions of Claude Code in Windows Terminal and a Claude API
// that always has the same answers. The tests use the keyboard and the screen, so they run one after the other and on a
// machine that is thrown away afterwards. Nothing in it is real, and nothing needs an account.
import { execFile, execFileSync, spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

if (!process.env.CI) throw new Error('These tests take the keyboard, close every tab and write over your settings of Claude Code and Windows Terminal. They are for a Windows that is thrown away afterwards; there, set CI=true.');
const HERE = path.dirname(fileURLToPath(import.meta.url)), HOME = os.homedir();
export const BIN = process.env.FIINDZ_BIN || path.join(HERE, '../../bin/fiindz.mjs'), SHOTS = process.env.SHOTS || 'C:\\shots', TOOLS = 'C:\\test tools';
export const MADE = 'C:\\made up', at = (...p) => path.join(MADE, ...p), CACHE = path.join(process.env.XDG_CACHE_HOME || path.join(HOME, '.cache'), 'fiindz'), CONFIG = path.join(process.env.XDG_CONFIG_HOME || path.join(HOME, '.config'), 'fiindz', 'config.json');
// Claude Code, as its own installer leaves it or as npm does
export const NATIVE = path.join(HOME, '.local', 'bin', 'claude.exe'), CLAUDE = existsSync(NATIVE) ? NATIVE : process.env.PATH.split(';').map((d) => path.join(d, 'claude.cmd')).find(existsSync);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const OWN = /hosted-compute|^Default$/i, MACHINE = /hosted-compute|^Default$|wsl\.exe$/i; // a tab, and the window, of the test machine itself
let failures = 0;
// Asks again and again until the answer will do, and takes a picture when it never does. → that answer
export async function until(what, test, seconds = 20) {
  const end = Date.now() + seconds * 1000;
  for (let last; ;) {
    try { last = await test(); if (last) return last; } catch (e) { last = e; }
    if (Date.now() > end) await shot(`failed ${++failures} ${what.replace(/[^\w ]+/g, ' ').slice(0, 50)}`).catch(() => {});
    if (Date.now() > end) throw new Error(`waited ${seconds} s for: ${what}${last ? `; the last thing seen: ${last.stack || JSON.stringify(last).slice(0, 1500)}` : ''}`);
    await sleep(150);
  }
}

// ───────────────────────── programs ─────────────────────────

export const run = (file, args, opts = {}) => new Promise((done) => {
  const from = Date.now(), { input, ...more } = opts;
  const child = execFile(file, args, { windowsHide: file !== 'wt.exe', maxBuffer: 64 << 20, timeout: 120000, ...more }, (e, out, err) => done({ code: e ? e.code ?? 1 : 0, out, err, ms: Date.now() - from }));
  child.stdin.on('error', () => {});
  child.stdin.end(input ?? '');
});
export const fiindz = (...args) => run(process.execPath, [BIN, ...args]);
export const json = async (...args) => { const r = await fiindz(...args, '--json'); try { return JSON.parse(r.out); } catch { throw new Error(`no JSON from fiindz ${args.join(' ')}: ${r.out}${r.err}`); } };
// A line as a person would type it, in the shell itself. → { code, out, err }
export const shells = {
  PowerShell: (line, opts) => run('powershell.exe', ['-NoProfile', '-Command', `${line}; exit $LASTEXITCODE`], opts),
  cmd: (line, opts) => run(process.env.ComSpec, ['/d', '/s', '/c', `"${line}"`], { windowsVerbatimArguments: true, ...opts }),
};
export const portOpen = (port) => new Promise((done) => { const s = net.connect(port, '127.0.0.1').on('connect', () => { s.destroy(); done(true); }).on('error', () => done(false)); });
// npm run dev as it is started by hand (cmd → npm → cmd → node), in a console that is not on the screen
export async function serve(name, port) {
  await run('powershell.exe', ['-NoProfile', '-Command', `Start-Process cmd.exe '/d /c npm run dev' -WorkingDirectory '${at(name)}' -WindowStyle Hidden`]);
  await until(`${name} on port ${port}`, () => portOpen(port), 60);
}

// ───────────────────────── hands.cs ─────────────────────────

let hands = null;
export async function ask(what, more = {}) {
  hands ||= start();
  const h = await hands, awake = setInterval(() => {}, 1000); // the program does not keep this one running, a question does
  const answer = JSON.parse(await new Promise((done) => { h.waiting.push(done); h.child.stdin.write(`${JSON.stringify({ do: what, ...more })}\n`); }));
  clearInterval(awake);
  if (answer.error) throw new Error(`${what}: ${answer.error}`);
  return answer.ok;
}
async function start() {
  mkdirSync(TOOLS, { recursive: true }); mkdirSync(SHOTS, { recursive: true });
  const net4 = path.join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319'), exe = path.join(TOOLS, `hands-${process.pid}.exe`);
  execFileSync(path.join(net4, 'csc.exe'), ['/nologo', '/target:winexe', `/out:${exe}`, `/lib:${path.join(net4, 'WPF')}`, ...['System.Web.Extensions', 'System.Drawing', 'System.Windows.Forms', 'UIAutomationClient', 'UIAutomationTypes', 'WindowsBase'].map((r) => `/r:${r}.dll`), path.join(HERE, 'hands.cs')], { stdio: 'pipe' });
  const child = spawn(exe, { stdio: ['pipe', 'pipe', 'inherit'] }), waiting = []; // with windowsHide its own window would be hidden too
  readline.createInterface({ input: child.stdout }).on('line', (l) => waiting.shift()?.(l));
  child.unref(); child.stdin.unref?.(); child.stdout.unref?.();
  process.on('exit', () => child.kill());
  return { child, waiting };
}
export const keys = (...k) => ask('keys', { keys: k });
export const type = (text) => keys(text.replace(/[+^%~(){}[\]]/g, '{$&}'));
export const front = () => ask('front');
export const otherProgram = () => ask('other');
export const panel = () => ask('panel');
export const notice = () => ask('notice'); // what says that a letter has come: { text, at }, or null
export const terminals = (text) => ask('terminals', text ? { text: true } : {});
export const shot = async (name) => { await sleep(250); await ask('picture', { file: path.join(SHOTS, `${name}.png`) }); };
// How light the page beside the list gets in the second after this key, from 0 to 255
export const flash = async (key) => ask('flash', { key, at: (await panel()).pageat });
// Waits until the tab on screen in the window in front is the one that is wanted.
export const inFront = (what, test, seconds = 40) => until(what, async () => { const f = await front(), w = (await terminals(true)).find((x) => x.window === f.window); return w && await test(w) && w; }, seconds);
// What is typed now arrives at the prompt on screen, every letter of it.
export async function typing(what) {
  await type('typed at once'); await until(`what is typed ${what}`, async () => { const f = await front(), w = (await terminals(true)).find((x) => x.window === f.window); return w && /[❯>] ?typed at once/.test(w.text); }, 10);
  await keys(...Array(13).fill('{BACKSPACE}')); await sleep(200);
}
export const plain = (title) => String(title || '').replace(/^[^\p{L}\p{N}]+/u, ''); // without the sign Claude Code puts before it

// ───────────────────────── Windows Terminal ─────────────────────────

const PROMPT = /^(PS )?[A-Z]:\\[^>\n]*>\s*$/;
let windows = 0;
// A window of its own with a shell in it, ready for typing.
export async function shell(dir, program = ['powershell.exe', '-NoLogo']) {
  const name = `typing-${process.pid}-${++windows}`, before = new Set((await terminals()).map((w) => w.window));
  await run('wt.exe', ['-w', name, 'new-tab', '-d', dir, ...program]);
  const here = () => terminals(true).then((all) => all.find((w) => w.text !== undefined && w.window === own.window));
  const own = await until('a new window with a prompt', async () => (await terminals(true)).find((w) => !before.has(w.window) && PROMPT.test(w.text?.trimEnd().split('\n').pop())), 40);
  if ((await front()).window !== own.window) await ask('raise', { window: own.window }); // a question of the machine itself was in front
  const raise = async () => { if ((await front()).window !== own.window) { await run('wt.exe', ['-w', name, 'focus-tab', '-t', '0']); await until('the window in front', async () => (await front()).window === own.window, 5); } };
  const text = async () => (await here())?.text.replace(/[ \t]+$/gm, '').trimEnd() ?? '';
  return {
    window: own.window, text, raise,
    type: async (line) => { await raise(); await type(line); },
    // types a line on an empty screen and waits for the prompt to come back. → what is on the screen
    run: async (line, seconds = 30) => {
      await raise(); await type('cls'); await keys('{ENTER}'); await until('an empty screen', async () => PROMPT.test(await text()) && !(await text()).includes('\n'), 10);
      await type(line); await keys('{ENTER}'); await sleep(300);
      return until(`the end of: ${line}`, async () => { const t = await text(); return t.includes('\n') && PROMPT.test(t.split('\n').pop()) && t; }, seconds);
    },
    // types a line that opens a list and waits until it shows this
    list: async (line, shows, seconds = 30) => {
      await raise(); await type('cls'); await keys('{ENTER}'); await type(line); await keys('{ENTER}');
      return until(`${line} to show ${shows}`, async () => { const t = await text(); return shows.test(t) && t; }, seconds);
    },
    close: async () => { await raise(); await type('exit'); await keys('{ENTER}'); },
  };
}

// ───────────────────────── the computer ─────────────────────────

const ENV = { ANTHROPIC_API_KEY: 'sk-ant-api03-made-up-key-for-tests-only-0000000000000000000000', ANTHROPIC_BASE_URL: 'http://127.0.0.1:4599', DISABLE_AUTOUPDATER: '1', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1' };
const put = (file, text) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, text); };
// says on disk which browser has come by
const server = (name, port) => `require('http').createServer((q, r) => { require('fs').appendFileSync('${TOOLS.replaceAll('\\', '/')}/seen-${port}.txt', q.headers['user-agent'] + '\\n'); r.end('${name}'); }).listen(${port}, '127.0.0.1', () => console.log('http://localhost:${port}'));\r\n`;

export async function stage() {
  // projects: a space, letters that are not English, and files with the line ends of Windows
  put(at('shop', 'package.json'), '{\r\n  "name": "shop",\r\n  "title": "Shop",\r\n  "scripts": { "dev": "node server.js -p 4310" }\r\n}\r\n'); put(at('shop', 'server.js'), server('shop', 4310));
  put(at('billing', 'package.json'), '{\r\n  "name": "billing",\r\n  "scripts": { "dev": "node server.js" }\r\n}\r\n'); put(at('billing', '.env'), '# made up\r\nPORT=4320\r\n'); put(at('billing', 'server.js'), server('billing', 4320));
  put(at('Müller café', 'package.json'), '{"name":"muller-cafe","scripts":{"dev":"node server.js"}}'); put(at('Müller café', '.env'), 'PORT=4330\r\n'); put(at('Müller café', 'server.js'), server('café', 4330));
  put(at('北 garden', 'package.json'), '{"name":"garden","scripts":{"dev":"node server.js --port 4340"}}'); put(at('北 garden', 'server.js'), server('garden', 4340));
  mkdirSync(at('twins'), { recursive: true });

  const config = existsSync(CONFIG) ? JSON.parse(readFileSync(CONFIG, 'utf8').replace(/^\uFEFF/, '')) : {}; // as the manual says for code that is not in the home folder
  if (!config.roots?.includes(MADE)) put(CONFIG, JSON.stringify({ ...config, roots: ['~', MADE] }));

  // Claude Code starts without a sign-in and without questions, and asks the made-up API. What runs in billing can publish artifacts
  const publishes = { mcpServers: { 'claude-artifacts': { type: 'stdio', command: process.execPath, args: [path.join(TOOLS, 'mcp.mjs')], alwaysLoad: true } } };
  const known = Object.fromEntries(['shop', 'billing', 'Müller café', '北 garden', 'twins'].flatMap((n) => [at(n), at(n).replaceAll('\\', '/')]).map((p) => [p, { hasTrustDialogAccepted: true, hasCompletedProjectOnboarding: true, allowedTools: [], ...(/billing$/.test(p) && publishes) }]));
  const file = path.join(HOME, '.claude.json'), before = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  if (!before.projects?.[at('北 garden')]) writeFileSync(file, JSON.stringify({ ...before, hasCompletedOnboarding: true, lastOnboardingVersion: '99.0.0', theme: 'dark', numStartups: 5, bypassPermissionsModeAccepted: true, customApiKeyResponses: { approved: [ENV.ANTHROPIC_API_KEY.slice(-20)], rejected: [] }, projects: { ...before.projects, ...known } }));
  const settings = path.join(HOME, '.claude', 'settings.json'), own = existsSync(settings) ? JSON.parse(readFileSync(settings, 'utf8')) : {}; // its installer leaves one
  put(settings, JSON.stringify({ ...own, theme: 'dark', skipDangerousModePermissionPrompt: true, permissions: { allow: ['mcp__claude-artifacts__publish_version'] } }));
  for (const [k, v] of Object.entries(ENV)) { process.env[k] = v; execFileSync('reg', ['add', 'HKCU\\Environment', '/v', k, '/d', v, '/f'], { stdio: 'ignore' }); } // where Windows Terminal takes it from
  mkdirSync(TOOLS, { recursive: true }); for (const f of ['api.mjs', 'mcp.mjs']) copyFileSync(path.join(HERE, f), path.join(TOOLS, f));
  if (!(await portOpen(4599))) {
    spawn(process.execPath, [path.join(TOOLS, 'api.mjs'), '4599'], { detached: true, stdio: 'ignore', windowsHide: true, cwd: TOOLS }).unref();
    await until('the made-up API', () => portOpen(4599));
  }
  await ask('screen', { width: 1920 }); if (/^Windows\.UI\.Core/.test((await front()).class)) await keys('{ESC}'); // a fresh Windows opens its Start menu by itself
  if (CLAUDE === NATIVE && !process.env.PATH.includes(path.dirname(NATIVE))) process.env.PATH = `${path.dirname(NATIVE)};${process.env.PATH}`; // a tab opened with wt.exe gets the variables of who opens it
  for (const w of await ask('windows')) if (MACHINE.test(w.title)) await ask('show', { window: w.window, how: 6 });
}

const tab = (window, dir, ...more) => run('wt.exe', ['-w', window, 'new-tab', ...(more[0] === '--title' ? more.splice(0, 3) : []), '-d', at(dir), ...more]);
export const named = async () => (await terminals()).flatMap((w) => w.tabs || []).map(plain);
// Seven tabs in two windows: Claude started by itself, from cmd and from PowerShell; two with the same title; one renamed by
// hand; and one without Claude.
export async function sessions() {
  const want = ['Fix checkout bug', 'Export invoices as PDF', 'Claude Code', 'Claude Code', 'My own name', 'Draft the roadmap'], have = await named();
  if (want.every((t) => have.filter((h) => h === t).length === want.filter((w) => w === t).length)) return;
  await closeAll();
  // an artifact has one maker: the session of an earlier test that made the same one is not there any more
  const billing = path.join(HOME, '.claude', 'projects', at('billing').replace(/[^a-zA-Z0-9]/g, '-')); await until('its sessions to be gone', () => { forget(billing); return !existsSync(billing); });
  const shows = (t, n = 1) => until(`a tab called ${t}`, async () => (await named()).filter((x) => x === t).length >= n, 60);
  await tab('made-up', 'shop', CLAUDE, 'Please fix the checkout bug'); await shows('Fix checkout bug');
  await tab('made-up', 'billing', 'cmd.exe', '/k', CLAUDE, 'Export the invoice list'); await shows('Export invoices as PDF');
  await until('the artifact it publishes', () => readdirSync(billing).some((n) => n.endsWith('.jsonl') && /"tool_result"[^\n]*claude\.ai\/artifact/.test(readFileSync(path.join(billing, n), 'utf8'))), 40);
  await tab('made-up', 'twins', 'powershell.exe', '-NoLogo', '-NoExit', '-Command', 'claude'); await shows('Claude Code');
  await tab('made-up', '北 garden', 'powershell.exe', '-NoLogo', '-NoExit', '-Command', 'claude'); await shows('Claude Code', 2);
  await tab('made-up', 'shop', 'cmd.exe');
  await tab('made-up', 'Müller café', '--title', 'My own name', '--suppressApplicationTitle', CLAUDE, 'Is the menu of the café 北 ok'); await shows('My own name');
  await tab('second', 'Müller café', CLAUDE, 'Write the roadmap'); await shows('Draft the roadmap');
}
// One more, in which Claude does not come to an end (the made-up API lets it wait four minutes).
export async function busy() {
  if ((await json('busy')).working.length) return;
  await tab('made-up', 'shop', CLAUDE, 'Please stay busy'); await until('a session that works', async () => /1 of/.test((await fiindz('busy')).out), 40);
}
// Ends what runs in every tab, except the one of the test machine itself.
export async function closeAll() {
  const panes = (await json('tty')).filter((t) => !OWN.test(t.title));
  if (panes.length) await run(path.join(programs()[0], 'fiindz.exe'), ['close', ...panes.map((t) => t.tty.replace('pane', ''))]);
  await ask('drop', { not: OWN.source }); // and those where everything has ended already
}
// From here on `claude` is an npm install of a program that has artifacts without an account (claude.mjs).
export const NPM = path.join(TOOLS, 'npm');
export function standIn() {
  const dir = NPM; forget(dir, path.join(HOME, '.stand-in.json'), path.join(HOME, '.stand-in-since'), path.join(CACHE, 'artifacts'), path.join(path.dirname(CONFIG), 'artifact-groups.json'));
  execFileSync(process.execPath, [path.join(HERE, 'claude.mjs'), '--shim', dir, CLAUDE]);
  process.env.PATH = `${dir};${process.env.PATH}`;
  // the panel and the tabs it opens have the variables that are set in Windows
  execFileSync('powershell.exe', ['-NoProfile', '-Command', `$p = [Environment]::GetEnvironmentVariable('PATH', 'Machine'); if (-not $p.StartsWith('${dir};')) { [Environment]::SetEnvironmentVariable('PATH', '${dir};' + $p, 'Machine') }`]);
}
// a program in a tab of its own, as the Start menu or Win+R opens it
export const fromStart = (file, args, dir) => run('powershell.exe', ['-NoProfile', '-Command', `(New-Object -ComObject Shell.Application).ShellExecute('${file}', '${args}', '${dir}', 'open', 1)`]);
// the folders with the program fiindz has made here
export const programs = () => { const dir = path.join(CACHE, 'windows'); return !existsSync(dir) ? [] : readdirSync(dir).filter((n) => existsSync(path.join(dir, n, 'fiindz.exe'))).map((n) => path.join(dir, n)); };
export const forget = (...files) => files.forEach((f) => rmSync(f, { recursive: true, force: true, maxRetries: 5 }));
