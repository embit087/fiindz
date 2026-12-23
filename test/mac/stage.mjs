// The made-up Mac of the tests: projects, sessions of Claude Code in Terminal and a Claude API that always has the same
// answers. The tests use the keyboard and the screen, so they run one after the other and on a machine that is thrown away
// afterwards. Nothing in it is real, and nothing needs an account.
import { execFile, execFileSync, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

if (!process.env.CI) throw new Error('These tests take the keyboard and write over your settings of Claude Code and Terminal. They are for a Mac that is thrown away afterwards; there, set CI=true.');
const HERE = path.dirname(fileURLToPath(import.meta.url));
export const HOME = os.homedir(), BIN = path.join(HERE, '../../bin/fiindz.mjs'), SHOTS = process.env.SHOTS || '/tmp/shots', MADE = path.join(HOME, 'made up'), at = (...p) => path.join(MADE, ...p), TERMINAL = 'com.apple.Terminal';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
// Asks again and again until the answer will do, and takes a picture when it never does. → that answer
export async function until(what, test, seconds = 20) {
  const start = Date.now(), end = start + seconds * 1000;
  for (let last; ;) {
    try { last = await test(); if (last) { if (Date.now() - start > 4000) console.log(`${Math.round((Date.now() - start) / 1000)} s: ${what}`); return last; } } catch (e) { last = e; }
    if (Date.now() > end) { await shot(`failed ${++failures} ${what.replace(/[^\w ]+/g, ' ').slice(0, 50)}`).catch(() => {}); throw new Error(`waited ${seconds} s for: ${what}${last ? `; the last thing seen: ${last.stack || JSON.stringify(last).slice(0, 1500)}` : ''}`); }
    await sleep(150);
  }
}
export const run = (file, args, opts = {}) => new Promise((done) => { execFile(file, args, { maxBuffer: 64 << 20, timeout: 120000, ...opts }, (e, out, err) => done({ code: e ? e.code ?? 1 : 0, out, err })).stdin.end(); });
export const fiindz = (...args) => run(process.execPath, [BIN, ...args]);
export const json = async (...args) => { const r = await fiindz(...args, '--json'); try { return JSON.parse(r.out); } catch { throw new Error(`no JSON from fiindz ${args.join(' ')}: ${r.out}${r.err}`); } };
export const portOpen = (port) => new Promise((done) => { const s = net.connect(port, '127.0.0.1').on('connect', () => { s.destroy(); done(true); }).on('error', () => done(false)); });

// ───────────────────────── hands.swift ─────────────────────────

let hands = null;
export async function ask(what, more = {}) {
  hands ||= start();
  const awake = setInterval(() => {}, 1000), answer = JSON.parse(await new Promise((done) => { hands.waiting.push(done); hands.child.stdin.write(`${JSON.stringify({ do: what, ...more })}\n`); })); clearInterval(awake);
  return answer.ok;
}
function start() {
  const dir = path.join(os.tmpdir(), 'fiindz-hands'), exe = path.join(dir, 'hands'); mkdirSync(dir, { recursive: true }); mkdirSync(SHOTS, { recursive: true });
  execFileSync('swiftc', ['-O', '-swift-version', '5', path.join(HERE, 'hands.swift'), '-o', exe], { stdio: ['ignore', 'inherit', 'inherit'] });
  const child = spawn(exe, { stdio: ['pipe', 'pipe', 'inherit'] }), waiting = [];
  readline.createInterface({ input: child.stdout }).on('line', (l) => waiting.shift()?.(l));
  child.unref(); child.stdin.unref?.(); child.stdout.unref?.(); process.on('exit', () => child.kill());
  return { child, waiting };
}
const CODES = { return: 36, tab: 48, delete: 51, esc: 53, left: 123, right: 124, down: 125, up: 126, pgup: 116, pgdn: 121, space: 49, a: 0, c: 8, f: 3, r: 15, s: 1, t: 17, v: 9, w: 13, 1: 18, 2: 19, 3: 20, 4: 21, 5: 23, 6: 22, 7: 26, 8: 28, 9: 25, j: 38, l: 37, m: 46, o: 31, p: 35 };
export const keys = async (...all) => { for (const k of all) { const parts = k.split('+'), name = parts.pop(); if (!(name in CODES)) throw new Error(`no key ${name}`); await ask('key', { code: CODES[name], with: parts }); await sleep(60); } };
export const type = (text) => ask('type', { text });
// The app in front, asked anew each time.
export const front = async () => (await run('/bin/sh', ['-c', 'lsappinfo info -only bundleid "$(lsappinfo front)"'])).out.match(/"([^"]+)"\s*$/)?.[1] ?? '';
export const shot = async (name) => { await sleep(350); await run('/usr/sbin/screencapture', ['-x', path.join(SHOTS, `${name}.png`)]); };
// How light the page beside the list gets in the second after this key, from 0 to 255
export const flash = async (key) => ask('flash', { code: CODES[key], at: (await ask('page')).at });
const flat = (e) => [e, ...(e.in || []).flatMap(flat)], NOTICE = 'Fiindz news';
// What is on the panel, read as a screen reader reads it; null while it is closed. Rows are "1, title, folder, what happened, when".
export async function panel() {
  const said = await ask('panel'), w = said?.in?.find((x) => x.role === 'AXWindow' && x.title !== NOTICE); if (!w?.at) return null;
  const all = flat(w), [x, y, wide, high] = w.at, list = all.find((e) => e.role === 'AXScrollArea' && e.at[0] < x + 60), inList = new Set(list ? flat(list) : []), low = (e) => e.at?.[1] > y + high - 45, rest = all.filter((e) => e.at && !inList.has(e));
  const rows = [...inList].filter((e) => e.role === 'AXButton' && e.at && /^(\d+|✓|\+), /.test(e.label || '')).sort((a, b) => a.at[1] - b.at[1]).map((e) => ({ name: e.label.replace(/^\S+, /, ''), sign: e.label.match(/^\S+(?=,)/)[0], on: !!e.selected, at: e.at }));
  const field = rest.find((e) => e.role === 'AXTextField'), middle = rest.filter((e) => e.role === 'AXStaticText' && !low(e) && e.at[1] > y + 50).map((e) => e.value);
  const cut = all.filter((e) => e.at && /Button|Text|Unknown|Image/.test(e.role) && (e.at[0] < x || e.at[0] + e.at[2] > x + wide)).map((e) => e.label || e.value || e.role); // sticks out at the left or at the right
  return { at: w.at, text: field?.value ?? '', asks: field?.placeholder, rows, list: rest.find((e) => e.role === 'AXButton' && e.selected && e.at[1] < y + 60)?.label, lists: rest.filter((e) => e.role === 'AXButton' && e.at[1] < y + 60).map((e) => e.label), keys: rest.filter((e) => /^(\S+) \S/.test(e.label || '') && !/Text|Field/.test(e.role) && e.at[1] > y + 50).map((e) => e.label), note: rest.filter((e) => e.role === 'AXStaticText' && low(e)).map((e) => e.value).pop() ?? '', page: middle, cut };
}
// What says that a letter has come: { text, at }, or null
export async function notice() { const w = await ask('notice'); return w?.at ? { text: flat(w).flatMap((e) => [e.label, e.value]).filter(Boolean).join(' '), at: w.at } : null; }
// What sticks out of the panel at the left or at the right. While a line is laid out again it can, for a moment; what stays so is a mistake.
export async function cut(p) { for (let i = 0; p?.cut.length && i < 8; i++) { await sleep(250); p = await panel(); } return p?.cut || []; }

// ───────────────────────── Terminal ─────────────────────────

const script = async (text) => { const r = await run('osascript', ['-l', 'JavaScript', '-e', text], { timeout: 20000 }); if (r.code) throw new Error(r.err); return r.out.trim() ? JSON.parse(r.out) : null; };
// Every tab is a window to Terminal: { id, name, tty, text, front, mini }. Only the tab on screen has a frontmost window
export const tabs = () => script(`const T=Application('Terminal');JSON.stringify(T.windows().flatMap(w=>{try{const t=w.selectedTab;return[{id:w.id(),name:w.name(),tty:t.tty(),text:t.contents(),front:w.frontmost(),mini:w.miniaturized()}]}catch{return[]}}))`);
export const inFront = (what, test, seconds = 40) => until(what, async () => { if ((await front()) !== TERMINAL) return null; const t = (await tabs()).find((x) => x.front); return t && await test(t) && t; }, seconds);
// What is typed now arrives at the prompt on screen, every letter of it.
export async function typing(what) {
  await type('typed at once'); await until(`what is typed ${what}`, async () => /[❯>$]\s*typed at once/.test((await tabs()).find((x) => x.front)?.text), 10);
  await keys(...Array(13).fill('delete')); await sleep(200);
}
export const toTerminal = () => until('Terminal in front', async () => (await front()) === TERMINAL || (await script(`Application('Terminal').activate();null`), await sleep(700), false)); // one that is just starting does not always listen
// A line in a new window of Terminal, or in a new tab of the window in front, typed in by Terminal itself
export async function open(dir, line = '', where = 'window') {
  const text = JSON.stringify(`cd '${at(dir)}' && clear${line && ` && ${line}`}`);
  await toTerminal();
  if (where === 'window') return script(`Application('Terminal').doScript(${text});null`);
  const before = (await tabs()).length; await keys('cmd+t'); await until('a new tab', async () => (await tabs()).length > before);
  return script(`const T=Application('Terminal');T.doScript(${text},{in:T.windows().find(w=>w.frontmost()).selectedTab});null`);
}

// ───────────────────────── the computer ─────────────────────────

const KEY = 'sk-ant-api03-made-up-key-for-tests-only-0000000000000000000000', put = (file, text) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, text); };
// says on disk which browser has come by
const server = (name, port) => `require('http').createServer((q, r) => { require('fs').appendFileSync('${HOME}/seen-${port}.txt', q.headers['user-agent'] + '\\n'); r.end('${name}'); }).listen(${port}, '127.0.0.1');\n`;
export async function stage() {
  put(at('shop', 'package.json'), '{"name":"shop","title":"Shop","scripts":{"dev":"node server.js -p 4310"}}'); put(at('shop', 'server.js'), server('shop', 4310));
  put(at('billing', 'package.json'), '{"name":"billing","scripts":{"dev":"node server.js"}}'); put(at('billing', '.env'), 'PORT=4320\n');
  put(at('Müller café', 'package.json'), '{"name":"muller-cafe","scripts":{"dev":"node server.js"}}'); put(at('Müller café', '.env'), 'PORT=4330\n');
  put(at('北 garden', 'package.json'), '{"name":"garden","scripts":{"dev":"node server.js --port 4340"}}'); put(at('北 garden', 'server.js'), server('garden', 4340));
  put(path.join(HOME, '.config/fiindz/config.json'), JSON.stringify({ roots: [MADE] }));

  // Claude Code starts without a sign-in and without questions, and asks the made-up API. What runs in billing can publish artifacts
  const publishes = { mcpServers: { 'claude-artifacts': { type: 'stdio', command: process.execPath, args: [path.join(HERE, '../windows/mcp.mjs')], alwaysLoad: true } } };
  writeFileSync(path.join(HOME, '.claude.json'), JSON.stringify({ hasCompletedOnboarding: true, lastOnboardingVersion: '99.0.0', theme: 'dark', numStartups: 5, bypassPermissionsModeAccepted: true, customApiKeyResponses: { approved: [KEY.slice(-20)], rejected: [] },
    projects: Object.fromEntries(['shop', 'billing', 'Müller café', '北 garden'].map((n) => [at(n), { hasTrustDialogAccepted: true, hasCompletedProjectOnboarding: true, allowedTools: [], ...(n === 'billing' && publishes) }])) }));
  put(path.join(HOME, '.claude/settings.json'), JSON.stringify({ theme: 'dark', skipDangerousModePermissionPrompt: true, permissions: { allow: ['mcp__claude-artifacts__publish_version'] } }));
  const env = `export PATH="${process.env.PATH}" ANTHROPIC_API_KEY=${KEY} ANTHROPIC_BASE_URL=http://127.0.0.1:4599 DISABLE_AUTOUPDATER=1 CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1 BASH_SILENCE_DEPRECATION_WARNING=1\n`;
  for (const f of ['.zshenv', '.bash_profile']) writeFileSync(path.join(HOME, f), `${env}PS1='\\w $ '\n`);
  // the artifacts come from a stand-in without an account, where the panel looks for claude; the tabs have the real one
  put(path.join(HOME, '.local/bin/claude'), `#!/bin/sh\nexec "${process.execPath}" "${path.join(HERE, '../windows/claude.mjs')}" "$@"\n`); execFileSync('chmod', ['+x', path.join(HOME, '.local/bin/claude')]);
  for (const [port, args, cwd] of [[4599, [path.join(HERE, '../windows/api.mjs'), '4599'], HOME], [4310, ['server.js', '-p', '4310'], at('shop')], [4340, ['server.js', '--port', '4340'], at('北 garden')]]) { spawn(process.execPath, args, { detached: true, stdio: 'ignore', cwd }).unref(); await until(`port ${port}`, () => portOpen(port)); }
  process.env.PATH = `${path.join(HOME, '.local/bin')}:${process.env.PATH}`;
}
export const LINK = 'https://claude.ai/artifact/11111111-0000-4000-8000-000000000001';
const called = async (title) => (await json('tty')).some((t) => t.title === title);
// Five tabs in two windows, four of them with Claude; one renamed by hand, and one without Claude.
export async function sessions() {
  await open('shop', "claude 'Please fix the checkout bug'"); await until('checkout', () => called('Fix checkout bug'), 60);
  await open('billing', "claude 'Export the invoice list'", 'tab'); await until('invoices', () => called('Export invoices as PDF'), 60); await until('the artifact it publishes', async () => (await fiindz('--path', LINK)).out.includes(at('billing')), 60);
  await open('shop', '', 'tab');
  await open('Müller café', "claude 'Is the menu of the café 北 ok'"); await until('menu', () => called('Müller café menu'), 60); await script(`Application('Terminal').windows().find(w=>w.frontmost()).selectedTab.customTitle='My own name';null`);
  await open('Müller café', "claude 'Write the roadmap'", 'tab'); await until('roadmap', () => called('Draft the roadmap'), 60);
}
