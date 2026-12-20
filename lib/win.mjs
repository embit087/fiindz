// Windows. What lsof, ps and osascript tell fiindz on a Mac, one small program tells it here: windows/Helper.cs. Windows has a
// C# compiler on board, so that program is made on this computer the first time it is needed, and nothing is downloaded.
// Linux in WSL has its own processes and its own home, so each one that runs is asked too.
import { execFile, execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { word } from './frame/text.mjs';

export const WINDOWS = process.platform === 'win32';
export class Told extends Error {} // something to tell the person as it is
// cmd knows no single quotes, so 'tax office' arrives as two words with a quote each. PowerShell has taken them away by then, and '' in them is '
export function unquoted(words, windows = WINDOWS) {
  const out = [];
  for (let i = 0; i < words.length; i++) {
    const n = windows && words[i].startsWith("'") ? words.slice(i).findIndex((w, k) => w.endsWith("'") && (k || w.length > 1)) : -1;
    out.push(n < 0 ? words[i] : words.slice(i, i + n + 1).join(' ').slice(1, -1).replaceAll("''", "'"));
    i += Math.max(n, 0);
  }
  return out;
}
const HOME = os.homedir();
export const BUILDS = path.join(process.env.XDG_CACHE_HOME || path.join(HOME, '.cache'), 'fiindz', 'windows');

// ───────────────────────── the helper program ─────────────────────────

const SOURCE = fileURLToPath(new URL('../windows', import.meta.url)), CODE = ['Helper.cs', 'Panel.cs', 'Pages.cs'], LOOK_OF_PANEL = 'Panel.xaml', MANIFEST = 'fiindz.manifest';
const USES = ['System.Core', 'System.Web.Extensions', 'System.Xaml', 'WindowsBase', 'PresentationCore', 'PresentationFramework', 'UIAutomationClient', 'UIAutomationTypes'];
const SCRIPT = fileURLToPath(new URL('../bin/fiindz.mjs', import.meta.url)), from = (f) => path.join(SOURCE, f);
let told = () => {};
export const onFirstUse = (say) => { told = say; };

const madeAt = (dir) => { try { return statSync(path.join(dir, 'fiindz.exe')).mtimeMs; } catch { return 0; } };

let made = null;
export const program = () => (made ||= make());
async function make() {
  const id = createHash('sha1').update(Buffer.concat([...CODE, LOOK_OF_PANEL, MANIFEST].map((f) => readFileSync(from(f))))).digest('hex').slice(0, 10), dir = path.join(BUILDS, id), exe = path.join(dir, 'fiindz.exe');
  if (existsSync(exe)) return exe;
  const net4 = ['FrameworkArm64', 'Framework64', 'Framework'].filter((n) => n !== 'FrameworkArm64' || process.arch === 'arm64').map((n) => path.join(process.env.SystemRoot || 'C:\\Windows', 'Microsoft.NET', n, 'v4.0.30319')).find((d) => existsSync(path.join(d, 'csc.exe')));
  if (!net4) throw new Told('the C# compiler that comes with Windows (.NET Framework 4.8) is missing on this computer, and fiindz needs it');
  told('first use on this computer: making the part that talks to Windows …');
  const fresh = path.join(dir, `new-${process.pid}`); // another fiindz can be at it too
  mkdirSync(fresh, { recursive: true });
  const said = await new Promise((done) => execFile(path.join(net4, 'csc.exe'), ['/nologo', '/target:winexe', '/optimize+', `/out:${path.join(fresh, 'fiindz.exe')}`, `/win32manifest:${from(MANIFEST)}`, `/resource:${from(LOOK_OF_PANEL)},${LOOK_OF_PANEL}`, `/lib:${path.join(net4, 'WPF')}`, ...USES.map((u) => `/r:${u}.dll`), ...CODE.map(from)],
    { cwd: dir, windowsHide: true, timeout: 120000 }, (e, out) => done(e ? `${out || e.message}`.trim() : '')));
  if (!existsSync(path.join(fresh, 'fiindz.exe'))) throw new Told(`the C# compiler of Windows stopped: ${said.split('\n').find((l) => /error/i.test(l)) || said.slice(0, 200)}`);
  if (!existsSync(exe)) try { renameSync(path.join(fresh, 'fiindz.exe'), exe); } catch (e) { if (!existsSync(exe)) throw e; }
  const used = await renew(exe), others = readdirSync(BUILDS).filter((n) => /^[0-9a-f]{10}$/.test(n) && n !== id).map((n) => path.join(BUILDS, n));
  // those of older versions go, but not one of the last day: it may belong to a second fiindz that is in use here
  for (const d of [fresh, ...others.filter((d) => d !== used && !(madeAt(d) > Date.now() - 864e5))]) try { rmSync(d, { recursive: true, force: true, maxRetries: 3 }); } catch {}
  return exe;
}

// The panel that runs goes on with this program. When it is that panel that asked, it ends, and so does this fiindz, and with
// a process of node end those it has started: so this one is detached. → the folder of the program the panel is
const renew = (exe) => new Promise((done) => {
  let said = '', child;
  try { child = spawn(exe, ['panel-renew', SCRIPT], { detached: true, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return done(null); }
  child.stdout.setEncoding('utf8').on('data', (d) => { said += d; });
  child.on('error', () => done(null)).on('close', () => { try { done(JSON.parse(said)); } catch { done(null); } });
});

// Runs one command of the helper and gives its answer. A panel that is running has everything loaded already, so it answers
// in a tenth of the time. alone: do not ask it.
export async function helper(args, input = '', alone = args[0].startsWith('panel-')) {
  const exe = await program(), asked = args.map(String), answer = JSON.parse((!alone && await askPanel(exe, asked, input)) || await run(exe, asked, input));
  if (answer?.ok === false) throw new Told(answer.why);
  return answer;
}
const run = (exe, args, input = '') => new Promise((done, fail) => {
  const blocked = () => new Told(`Windows did not let fiindz run the program it made here (${exe}); Smart App Control and some antivirus programs block that`);
  let child;
  try {
    child = execFile(exe, args, { windowsHide: true, maxBuffer: 64 << 20, timeout: 300000, encoding: 'utf8' }, (e, text) => (text ? done(text) : fail(e?.killed ? new Told('Windows Terminal took too long') : blocked())));
  } catch { return fail(blocked()); }
  child.stdin.on('error', () => {});
  child.stdin.end(input);
});
function askPanel(exe, args, input) {
  const note = path.join(path.dirname(exe), 'pipe.txt'), read = () => { try { return readFileSync(note, 'utf8').trim(); } catch { return ''; } }, name = read();
  if (!name) return null;
  return new Promise((done, fail) => {
    let out = '';
    const pipe = net.connect(`\\\\.\\pipe\\${name}`), end = () => { clearTimeout(late); done(/^\n.+\n$/s.test(out) ? out : null); };
    // It says with an empty line that it begins. One that hangs is not asked again until it has written its note anew.
    const late = setTimeout(() => { stuck ||= pipe.connecting; if (read() === name) try { rmSync(note, { force: true }); } catch {} end(); pipe.destroy(); }, 4000);
    pipe.setEncoding('utf8').setTimeout(300000, () => { fail(new Told('the panel does not answer; fiindz --panel on starts it again')); pipe.destroy(); });
    pipe.on('connect', () => pipe.write(`${Buffer.from([...args, input].join('\0')).toString('base64')}\n`));
    pipe.on('data', (d) => { clearTimeout(late); out += d; });
    pipe.on('error', end).on('close', end); // not running any more
  });
}
// Windows tries for half a minute to reach a panel that hangs, and Node does not end before that.
let stuck = false;
export const leave = () => { if (stuck) process.stdout.write('', () => process.exit()); };

// ───────────────────────── names and command lines ─────────────────────────

// C:\MADE UP\shop and C:\made up\Shop are one folder. This gives the name as it is on the disk.
export function exact(p) {
  if (!p) return p;
  const as = p[0].toUpperCase() + p.slice(1); // c: is C:
  try { const real = realpathSync.native(p); return real.toLowerCase() === p.toLowerCase() ? real : as; } catch { return as; }
}
// "C:\Program Files\nodejs\node.exe" server.js → its words, without the quotes
export const argsOf = (cmd) => (String(cmd || '').match(/(?:[^\s"]|"[^"]*"?)+/g) || []).map((a) => a.replace(/"/g, ''));
export const isPath = (s) => /^([a-z]:[\\/]|\\\\)/i.test(s);
export const bare = (file) => path.basename(String(file || '')).replace(/\.(exe|cmd|bat|com)$/i, '');
// A word for PowerShell. It takes the curly ones for a ' too, so a title like What’s new would end there and the rest would run.
export const ps = (s) => (/^(--[\w-]+|[\w][\w:./\\-]*)$/.test(s) ? s : `'${String(s).replace(/['\u2018-\u201b]/g, '$&$&')}'`);
// Windows looks for a program in the folder you are in first, and that can be one you have just downloaded. So these have their
// full path.
const system = (name) => path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', name);

// An npm install of a program is a .cmd file, which only a shell can start, and a shell reads % & ^ in a way of its own and stops
// at the end of a line. So this finds what the .cmd file would start. → [program, first arguments]
export function startable(file) {
  // Volta and mise look up the version each time, and say which one it is when they are asked
  const keeper = file.match(/\\(volta|mise)\\[^\\]+\\[^\\]+$/i)?.[1], its = keeper && onPath(keeper);
  let real = '';
  if (its) try { real = execFileSync(its, ['which', bare(file)], { encoding: 'utf8', windowsHide: true, timeout: 10000, stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch {}
  if (real) for (const e of ['.exe', '.cmd', '']) { const f = path.normalize(real + e); if (/\.(exe|cmd)$/i.test(f) && there(f) && f !== file) return startable(f); }
  if (!SCRIPTED.test(file)) return [file];
  const target = [...readFileSync(file, 'utf8').matchAll(/"?%(?:~dp0|dp0%)\\?([^"%*]+?\.(?:exe|cmd|c?m?js))"/gi)].map((m) => path.join(path.dirname(file), m[1].replaceAll('\\', path.sep))).filter((f) => bare(f) !== 'node' && f !== file && existsSync(f)).pop();
  return !target ? [file] : /\.[cm]?js$/i.test(target) ? [process.execPath, target] : startable(target);
}
const SCRIPTED = /\.(cmd|bat)$/i;
// For spawn. Where only the .cmd file is known, cmd runs it, with everything on one line and the kind of quotes it can take.
export const launch = ([file, ...args]) => (!SCRIPTED.test(file) ? [file, args, {}] : [process.env.ComSpec || system('cmd.exe'), ['/d', '/s', '/c', `"${[file, ...args].map((a) => `"${oneLine(a)}"`).join(' ')}"`], { windowsVerbatimArguments: true }]);
const oneLine = (s) => s.replace(/"/g, "'").replace(/\s*\n\s*/g, ' ');
// lstat: a program from the Store (wt.exe, pwsh.exe) is a kind of link that existsSync does not see
const there = (f) => { try { return !lstatSync(f).isDirectory(); } catch { return false; } };
export function onPath(name, more = []) {
  for (const d of [...(process.env.PATH || process.env.Path || '').split(path.delimiter), ...more]) for (const e of ['.exe', '.cmd', '.bat']) { const f = path.join(d.replace(/"/g, ''), name + e); if (d && there(f)) return f; }
  return null;
}
export const endTree = (pid) => spawn(system('taskkill.exe'), ['/T', '/F', '/PID', String(pid)], { detached: true, stdio: 'ignore', windowsHide: true }).on('error', () => {}); // detached: it goes on when this fiindz ends

// ───────────────────────── processes and ports ─────────────────────────

// A process in WSL has its own number, so it is written with the name of its Linux: Ubuntu:1234
const seen = new Map();
export async function listening(only) {
  const { ports, procs, linuxes } = await helper(['ports', ...(only ? [only] : [])]), found = new Map();
  for (const p of procs) { seen.set(p.pid, { cwd: exact(p.cwd), cmdline: p.cmd }); if (bare(p.name) !== 'wslrelay') found.set(p.pid, { pid: p.pid, cmd: bare(p.name), ports: new Set(), hosts: new Map() }); }
  const add = (pid, port, host) => { const p = found.get(pid); if (!p) return; p.ports.add(port); p.hosts.set(port, (p.hosts.get(port) || new Set()).add(host)); };
  for (const { pid, port, host } of ports) add(pid, port, host);
  for (const l of await running(linuxes)) for (const { pid, port, host } of l.listening) {
    if (only && port !== only) continue;
    const key = `${l.name}:${pid}`, p = l.procs.get(pid);
    seen.set(key, { cwd: l.path(p.cwd), cmdline: p.cmd });
    if (!found.has(key)) found.set(key, { pid: key, cmd: p.name, ports: new Set(), hosts: new Map() });
    add(key, port, host);
  }
  return [...found.values()].filter((p) => p.ports.size).map((p) => ({ ...p, ports: [...p.ports].sort((a, b) => a - b) }));
}
export const infos = (pids) => new Map(pids.map((p) => [p, seen.get(p) || { cwd: null, cmdline: '' }]));

// what `ps -A` would say
export async function processes() {
  const all = new Map((await helper(['ps'])).map((p) => [p.pid, { pid: p.pid, ppid: p.ppid, uid: p.user, name: bare(p.name), cmd: p.cmd }]));
  for (const l of known) for (const p of l.procs.values()) all.set(`${l.name}:${p.pid}`, { ...p, pid: `${l.name}:${p.pid}`, ppid: `${l.name}:${p.ppid}`, uid: `${l.name}:${p.uid}` });
  return all;
}
// The shell that a command was typed into: its number and when it began. Out of PowerShell npm's fiindz.cmd runs in a cmd of its own, which is passed over.
export async function shellAbove(pid = process.ppid) {
  const [p] = await helper(['ps', pid]); if (!p) return '';
  return p.ppid && /^cmd\.exe$/i.test(p.name) && /fi+ndz\.cmd\b/i.test(p.cmd) ? shellAbove(p.ppid) : `${p.pid} ${p.start}`;
}
export const isAlive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
// Windows has no gentle signal for another program: it ends at once. Linux in WSL has.
export async function end(pids, signal = 'TERM') {
  const refused = [];
  for (const p of pids) if (typeof p === 'number') { try { process.kill(p, 'SIGKILL'); } catch (e) { if (e.code === 'EPERM') refused.push(p); } }
  for (const [name, list] of byLinux(pids)) await wsl(name, `kill -${signal} ${list.join(' ')} 2>/dev/null`);
  lookedAt = 0; // what is known about Linux is old now
  return refused;
}
export async function alive(pids) {
  const left = new Set(pids.filter((p) => typeof p === 'number' && isAlive(p)));
  for (const [name, list] of byLinux(pids)) for (const p of (await wsl(name, `for p in ${list.join(' ')}; do [ -d /proc/$p ] && ! grep -q '^State:.Z' /proc/$p/status && echo $p; done`)).split('\n')) if (p) left.add(`${name}:${p}`);
  return left;
}
function byLinux(pids) {
  const by = new Map();
  for (const p of pids) if (typeof p === 'string') { const at = p.lastIndexOf(':'), name = p.slice(0, at); by.set(name, [...(by.get(name) || []), Number(p.slice(at + 1))]); }
  return by;
}

// ───────────────────────── Linux in WSL ─────────────────────────

const wsl = (name, script) => new Promise((done) => {
  const child = execFile(system('wsl.exe'), name ? ['-d', name, '-e', 'sh'] : ['--list', '--running', '--quiet'], { windowsHide: true, maxBuffer: 64 << 20, timeout: 15000, encoding: 'utf8', env: { ...process.env, WSL_UTF8: '1' } }, (e, out) => done(out || ''));
  child.stdin.on('error', () => {});
  child.stdin.end(script);
});
const LOOK = `say() { printf '%s\\n' "$1"; }
say "H$HOME"; say "S$SHELL"; say "I$(id -u)"
sed 's/^/T/' /proc/net/tcp /proc/net/tcp6 2>/dev/null
ls -ldn /proc/[0-9]* 2>/dev/null | sed 's/^/U/'
ls -l /proc/[0-9]*/fd 2>/dev/null | sed -n 's/^\\(\\/proc\\/.*\\):$/F\\1/p; s/.*\\(socket:\\[[0-9]*\\]\\)$/K\\1/p'
for d in /proc/[0-9]*; do read -r s < $d/stat || continue; say "P$s"; say "C$(tr '\\0\\n' '  ' < $d/cmdline)"; say "W$(readlink $d/cwd)"; say "E$(tr '\\0' '\\n' < $d/environ | sed -n 's/^WT_SESSION=//p')"; done 2>/dev/null
`;
let known = [], lookedAt = 0;
export const linuxes = () => known;
export const inLinux = (id) => { const at = id.lastIndexOf(':'); return !!known.find((l) => l.name === id.slice(0, at))?.procs.has(Number(id.slice(at + 1))); };
// The Linux systems that run now, with their processes. One that does not run is left alone: asking would start it.
// → [{ name, home, shell, procs, listening, path(linuxPath), claudeDir }]
export async function running(installed) {
  if (Date.now() - lookedAt < 1500) return known;
  installed ||= await helper(['linuxes']);
  known = installed.length ? await Promise.all((await wsl()).split(/\r?\n/).map((n) => n.trim()).filter((n) => installed.includes(n)).map(look)) : [];
  lookedAt = Date.now();
  return known;
}
async function look(name) {
  const l = { name, home: '/root', shell: '/bin/sh', uid: 0, procs: new Map(), listening: [], path: (p) => windowsPath(name, p) }, owner = new Map(), sockets = new Map();
  let pid = 0, p = null;
  for (const line of (await wsl(name, LOOK)).split('\n')) {
    const kind = line[0], s = line.slice(1);
    if (kind === 'H') l.home = s;
    else if (kind === 'S') l.shell = s || l.shell;
    else if (kind === 'I') l.uid = Number(s);
    else if (kind === 'T') { const f = s.trim().split(/\s+/); if (f[3] === '0A') { const [host, port] = f[1].split(':'); sockets.set(`socket:[${f[9]}]`, { host: /^0+$/.test(host) ? '*' : '127.0.0.1', port: parseInt(port, 16) }); } }
    else if (kind === 'U') { const f = s.split(/\s+/); owner.set(Number(f.at(-1).slice(6)), Number(f[2])); }
    else if (kind === 'F') pid = Number(s.split('/')[2]);
    else if (kind === 'K') { const at = sockets.get(s); if (at) l.listening.push({ pid, ...at }); }
    else if (kind === 'P') { const end = s.lastIndexOf(')'), f = s.slice(end + 2).split(' '); pid = Number(s.split(' ')[0]); l.procs.set(pid, p = { pid, ppid: Number(f[1]), uid: owner.get(pid), name: s.slice(s.indexOf('(') + 1, end), tty: f[4] !== '0', start: Number(f[19]), cmd: '', cwd: null, wt: null }); }
    else if (kind === 'C' && p) p.cmd = s.trim() || p.name;
    else if (kind === 'W' && p) p.cwd = s || null;
    else if (kind === 'E' && p) p.wt = s || null;
  }
  l.listening = l.listening.filter((x) => l.procs.has(x.pid));
  l.claudeDir = windowsPath(name, `${l.home}/.claude`);
  return l;
}

const SHARE = /^\\\\wsl(?:\.localhost|\$)\\([^\\]+)(.*)$/i;
export const windowsPath = (name, p) => (!p ? null : /^\/mnt\/[a-z](\/|$)/.test(p) ? `${p[5].toUpperCase()}:\\${p.slice(7).replaceAll('/', '\\')}` : `\\\\wsl.localhost\\${name}${p.replaceAll('/', '\\')}`);
export const linuxPath = (p) => { const m = p.match(SHARE); return m ? m[2].replaceAll('\\', '/') || '/' : isPath(p) ? `/mnt/${p[0].toLowerCase()}${p.slice(2).replaceAll('\\', '/')}` : p; };
export const linuxOf = (p) => p?.match(SHARE)?.[1] || null;
// \\wsl.localhost\Ubuntu\home\me\shop → Ubuntu:~/shop
export function shortLinux(p) {
  const m = p.match(SHARE);
  if (!m) return p;
  const home = known.find((l) => l.name === m[1])?.home, at = linuxPath(p);
  return `${m[1]}:${home && (at === home || at.startsWith(`${home}/`)) ? `~${at.slice(home.length)}` : at}`;
}

// ───────────────────────── tabs of Windows Terminal ─────────────────────────

const ID = (pane) => (pane ? `pane${pane}` : null);
const numberOf = (id) => String(id).replace(/^pane/, '');
export let above = 0; // windows of a Windows Terminal that runs as administrator, whose tabs are not in the list
// The panes as tabs, in the shape lib/tty.mjs wants them. sessions: pid → folder of the .claude that has its session file
export async function tabs(claudeOf) {
  let all = await helper(['tabs', process.pid]);
  if (all.hidden && all.raised) all = await helper(['tabs', process.pid], '', true); // the panel does not run as administrator, but this fiindz does
  const own = new Map(); above = all.hidden;
  if (above && !all.panes.length) throw new Told('Windows Terminal runs as administrator: only a fiindz that does too sees it');
  for (const l of await running(all.linuxes)) for (const p of l.procs.values()) if (p.wt && p.tty) own.set(p.wt, [...(own.get(p.wt) || []), { ...p, linux: l }]);
  return all.panes.map((p) => {
    const all = [...p.procs.map((x) => ({ pid: x.pid, name: bare(x.name), cwd: exact(x.cwd) })), ...(own.get(p.wt) || []).sort((a, b) => a.start - b.start).map((x) => ({ pid: `${x.linux.name}:${x.pid}`, name: x.name, cwd: x.linux.path(x.cwd) }))];
    const claude = all.find((x) => /^(claude|node|bun)/i.test(x.name) && claudeOf(x.pid)), last = claude || all.at(-1), on = { pid: last?.pid ?? null, process: claude ? 'claude' : last?.name ?? null, cwd: last?.cwd || null };
    return { tty: ID(p.pane), windowId: `${p.pane}.${p.start}`, order: p.order, shown: p.selected, frame: String(p.window ?? `none${p.pane}`), minimized: p.minimized, front: p.front && p.selected, self: p.self, ...on, pids: all.map((x) => x.pid), title: p.title };
  });
}
// Which pane a process is in: Map of pid → pane. Those of WSL are found through the number Windows Terminal gives each pane.
export async function panesOf(pids) {
  const on = new Map(), here = pids.filter((p) => typeof p === 'number'), there = pids.filter((p) => typeof p === 'string');
  if (here.length) for (const p of await helper(['ps', here.join(',')])) on.set(p.pid, { name: bare(p.name), tty: ID(p.pane) });
  if (there.length) {
    const { panes } = await helper(['panes']);
    for (const id of there) { const [name, pid] = [id.slice(0, id.lastIndexOf(':')), Number(id.slice(id.lastIndexOf(':') + 1))], p = known.find((l) => l.name === name)?.procs.get(pid); if (p) on.set(id, { name: p.name, tty: ID(panes.find((x) => x.wt && x.wt === p.wt)?.pane) }); }
  }
  return on;
}
export const focus = async (id) => (await helper(['focus', numberOf(id)]).catch((e) => { if (e.message === 'gone') return null; throw e; }))?.ok === true;
export const close = (ids) => helper(['close', ...ids.map(numberOf)]);
export const move = (ids) => helper(['move', ...ids.map(numberOf)]).then(() => null, (e) => e.message);
export const only = (keep, rest) => helper(['only', keep, ...rest]).then(() => true, () => false);
export const trash = (files) => helper(['trash'], files.join('\n'));
export const open = (urls, browser) => helper(['open', ...(browser ? [browser] : [])], urls.join('\n'));
export const languages = () => helper(['languages']);
// these lines as bytes in the letters of this console; null: they are right as they are
export async function encoded(lines) {
  const said = await helper(['encode', process.pid], lines.join('\n'));
  return said && Buffer.from(said, 'base64');
}

// Claude Code as this person has it: the one for Windows, else one in a Linux that runs.
const claudeFile = () => onPath('claude', [path.join(HOME, '.local', 'bin'), path.join(process.env.APPDATA || HOME, 'npm')]);
const hasClaude = async (l) => !!(await wsl(l.name, `${l.shell} -lic 'command -v claude' 2>/dev/null`)).trim();
export async function claudeHere() {
  const file = claudeFile();
  if (file) return { linux: null, start: startable(file) };
  for (const l of await running()) if (await hasClaude(l)) return { linux: l, start: null };
  return null;
}

// A command in Linux, in the folder dir of this computer. Its words go there in a variable, because wsl.exe and the two
// shells on the way each have an idea of their own about quotes.
export function inWsl(l, dir, words, env) {
  const line = words.map(word).join(' '), vars = { ...env, FIINDZ_RUN: line }, own = ['FIINDZ_RUN', ...Object.keys(env).filter((k) => k.startsWith('CLAUDE_CODE_'))];
  return { start: [system('wsl.exe'), '-d', l.name, '--cd', linuxPath(dir), '-e', l.shell, '-lic', 'eval "exec $FIINDZ_RUN"'], env: { ...vars, WSLENV: [env.WSLENV, ...own.map((k) => `${k}/u`)].filter(Boolean).join(':') }, path: l.path };
}

// Which claude runs in a folder: that of the Linux the folder is in, else the one of this computer.
async function claudeFor(folder) {
  const name = linuxOf(folder), there = name && (await running()).find((l) => l.name === name), c = there ? { linux: there } : await claudeHere();
  if (!c) throw new Told('claude is not installed here');
  return c;
}
// Runs claude in this window, as if it had been typed here. → its exit code
export async function runHere(folder, words) {
  const c = await claudeFor(folder), { start, env } = c.linux ? inWsl(c.linux, folder, words, process.env) : { start: [...c.start, ...words.slice(1)], env: process.env }, [file, args, more] = launch(start);
  process.on('SIGINT', () => {}); // Ctrl-C is for claude
  return new Promise((done, fail) => spawn(file, args, { cwd: folder, env, stdio: 'inherit', ...more }).on('error', fail).on('close', (code) => done(code ?? 1)));
}
// The same as a line to type in PowerShell.
export function typed(folder, words) {
  const name = linuxOf(folder);
  return name ? `wsl -d ${ps(name)} --cd ${ps(linuxPath(folder))} -e bash -lic ${ps(words.map((w) => (/^[\w@%+:,./-]+$/.test(w) ? w : word(w))).join(' '))}` : `cd ${ps(folder)}; ${words.map(ps).join(' ')}`;
}
// What a new session is told to read: with the paths of Linux when claude runs there.
export async function forClaude() {
  const c = await claudeHere();
  return (folder, text) => (linuxOf(folder) || c?.linux ? linuxText(text) : text);
}

// Opens a tab in a folder, with claude in it or only a shell. Windows Terminal takes ; as the end of a command, also in
// quotes, and puts quotes around words with a space without a look at what is in them. own: args is a program of this computer
// and not claude. In Linux it can also be the fiindz of that one
export async function newTab(folder, args, own = false) {
  if (own) return openTab(folder, { windows: `Set-Location -LiteralPath ${ps(folder)}; & ${args.map((a) => ps(a.replace(/"/g, "'"))).join(' ')}` }, null);
  let command = null, linux = linuxOf(folder);
  if (args) {
    const words = args.map((a) => a.replace(/"/g, "'")), c = await claudeFor(folder); // Windows PowerShell loses them on the way to a program
    linux = c.linux?.name || null;
    // in Linux first the folder again: what runs at the start of a shell can have gone to another one
    command = c.linux ? { shell: c.linux.shell, linux: `cd ${word(linuxPath(folder))} && ${words[0]} ${words.slice(1).map((w) => word(linuxText(w))).join(' ')}` } : { windows: `Set-Location -LiteralPath ${ps(folder)}; & ${[...c.start, ...words.slice(1).map((w) => (SCRIPTED.test(c.start[0]) ? oneLine(w) : w))].map(ps).join(' ')}` };
  }
  return openTab(folder, command, linux);
}
// a path of Windows somewhere in a text, as Linux in WSL finds it
const linuxText = (s) => s.replace(/(?:\\\\wsl\.localhost|[A-Za-z]:)\\[^:*?"<>|\n]*/g, (p) => linuxPath(p));
async function openTab(folder, command, linux) {
  const at = (p) => p.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, p.includes(' ') ? '$1$1' : '$1').replaceAll(';', '\\;');
  const shell = onPath('pwsh') || system('WindowsPowerShell\\v1.0\\powershell.exe');
  const args = linux ? [system('wsl.exe'), '-d', linux, '--cd', linuxPath(folder), ...(command ? ['-e', command.shell, '-lic', `${command.linux}; exec ${command.shell} -l`] : [])]
    : command ? [shell, '-NoLogo', '-NoExit', '-Command', command.windows] : [];
  const env = await helper(['environment']); // a tab opened with wt.exe would get those of fiindz
  return new Promise((done, fail) => {
    const child = spawn(onPath('wt') || 'wt.exe', ['-w', '0', 'new-tab', ...(linux ? [] : ['-d', at(folder)]), ...args.map(at)], { stdio: 'ignore', env: env.Path || env.PATH ? env : process.env }); // without windowsHide: a new window of Windows Terminal would stay hidden
    child.on('error', () => fail(new Told('Windows Terminal (wt.exe) is not installed')));
    child.on('close', (code) => (code ? fail(new Told('Windows Terminal did not open a tab')) : done('tab')));
  });
}

// ───────────────────────── the panel ─────────────────────────

export const DEFAULT_HOTKEY = 'Alt+Shift+Z';
export const checkHotkey = async (keys) => (await helper(['panel-key', keys])).name;
export const panelRuns = async () => (await helper(['panel-state'])).running;
// Starts the panel now and at every sign-in. script: bin/fiindz.mjs, which answers it. → { hotkey, said: what is wrong with it }
export const panelOn = (script, keys = DEFAULT_HOTKEY) => helper(['panel-on', lastingNode(), script, keys]);
// fnm gives every shell a node of its own, in a folder that goes with the shell
const lastingNode = () => (/\\fnm_multishells\\/i.test(process.execPath) ? realpathSync.native(process.execPath) : process.execPath);
export async function panelOff() {
  await helper(['panel-off']);
  for (const n of readdirSync(BUILDS)) try { rmSync(path.join(BUILDS, n), { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }); } catch {}
}

// for fiindz --doctor: [word, what, false when something is missing]
export async function report() {
  const rows = [['windows', `${os.version()} (${os.release()})`]];
  try {
    const { terminal, hidden, raised, linuxes: installed } = await helper(['panes', process.pid]), v = terminal?.match(/_(\d+(?:\.\d+)+)_/)?.[1], on = await running(installed), c = await claudeHere(), p = await helper(['panel-state']);
    const unseen = !hidden || raised ? '' : hidden > 1 ? ` · ${hidden} windows run as administrator, so their tabs are not listed` : ' · 1 window runs as administrator, so its tabs are not listed';
    rows.push(['tabs', terminal ? `Windows Terminal${v ? ` ${v}` : ''}${unseen}` : 'Windows Terminal is not running', !!terminal && !unseen]);
    if (installed.length) rows.push(['wsl', installed.map((n) => `${n} (${on.some((l) => l.name === n) ? 'running' : 'stopped: its sessions are not listed'})`).join(', ')]);
    rows.push(['claude', c ? (c.linux ? `in ${c.linux.name}` : c.start.at(-1)) : 'not installed here', !!c], ['panel', p.running ? `on · ${p.said || p.hotkey}` : 'off (fiindz --panel on)', p.running && !p.said]);
  } catch (e) { rows.push(['helper', e.message, false]); }
  return rows;
}
