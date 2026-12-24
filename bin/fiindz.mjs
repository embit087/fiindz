#!/usr/bin/env node
// fiindz: turn a dev URL, a port or a loose project name into the codebase behind it.
//
// Exact answers come from the OS first: lsof (who is listening, from which folder),
// ps, docker, and an index of the port settings in your projects' own config files.
// An OpenAI model (Structured Outputs) is only asked when that is not enough:
// to break ties between candidates, to read free-text queries, and to name projects.

import { execFile, spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { decide, SERVICES } from '../lib/ask.mjs';
import { aiForFrames, aiOff as offInSettings, aiOn, askedOf, CACHE_DIR, CONFIG_DIR, CONFIG_FILE, decider as whoDecides, expand, keep, keyFor, KEYS, noMark, readJSON, settings, writeJSONAtomic } from '../lib/config.mjs';
import { HELP } from '../lib/help.mjs';
import { alone, real } from '../lib/frame/text.mjs';
import { commandOf, cwdOf, LINUX, listening, processes, startOf } from '../lib/linux.mjs';
import * as win from '../lib/win.mjs';
import { artifactIn, closeTabs, focusTab, inUtf8, listSessions, listTabs, listWindows, makers, named, nameGroup, openSessions, otherWords, rankByDecisions, rankByWords, rankGroups, runInNewTab, showGroup, shq, splitTabs, tabsBehind, tilde, transcriptOf, trashSessions, workingSessions } from '../lib/tty.mjs';
import { startFrom } from '../lib/scope.mjs';
import * as update from '../lib/update.mjs';
import { addToGroup, asTab, BATCHES, canPreview, deleteArtifacts, deleteGroup, fetchAny, listArtifacts, loadArtifacts, loadGroups, pageFile, pageOf, takeFromGroup } from '../lib/artifacts.mjs';

const VERSION = '0.18.0';
const SELF = fileURLToPath(import.meta.url);
const HOME = os.homedir(), { WINDOWS } = win;
const INDEX_FILE = path.join(CACHE_DIR, 'index.json');
const NAMES_FILE = path.join(CACHE_DIR, 'names.json');
const HISTORY_FILE = path.join(CACHE_DIR, 'history');
const REFRESH_MARK = path.join(CACHE_DIR, 'refreshing');
const LAST_LIST_FILE = path.join(CACHE_DIR, 'last-list.json'); // the numbered rows --kill refers to
const TTY_FILE = path.join(CACHE_DIR, 'tty-digests.json'); // what each open terminal tab is about
const GROUPS_FILE = path.join(CACHE_DIR, 'groups.json'); // groups made from a tab search: its words and the tabs
const SCOPES_DIR = path.join(CACHE_DIR, 'scopes'); // what each session started with ⌘S was given
const PAST_FILE = path.join(CACHE_DIR, 'past-digests.json'); // what each Claude Code session on disk was about
const ARTIFACT_DIR = path.join(CACHE_DIR, 'artifacts'); // the list of claude.ai artifacts and a copy of each page
const ARTIFACT_GROUPS = path.join(CONFIG_DIR, 'artifact-groups.json'); // the person's own groups of artifacts
const INDEX_VERSION = 2; // 2: the kind says whether a package.json is a Next.js app
const INDEX_MAX_AGE = 24 * 3600e3; // older than this: refresh in the background
const INDEX_RETRY_AGE = 5 * 60e3; // on a miss, re-scan if the index is older than this
const MAX_ROWS = 8;
const STRONG = 70; // evidence weight that counts as "this project really uses that port"
const DEFAULT_MODEL = 'gpt-5.4-mini';
const [ENTER, GROUP_KEY] = WINDOWS ? ['Enter', 'Ctrl+Enter'] : ['↩', '⌘↩']; // in what the panel shows

// ───────────────────────── flags ─────────────────────────

const DEV_RANGE = [3000, 9999];

// "3000-9999" → {lo, hi}; "8000" → {8000, 8000}; empty → default range; junk → null
function parseRange(spec) {
  if (!spec) return { lo: DEV_RANGE[0], hi: DEV_RANGE[1] };
  const m = String(spec).match(/^(\d+)(?:-(\d+))?$/);
  if (!m) return null;
  const a = Number(m[1]), b = Number(m[2] ?? m[1]);
  if (a < 1 || b > 65535) return null;
  return { lo: Math.min(a, b), hi: Math.max(a, b) };
}

// A word that can only be part of a --kill / --open selection: 1,3  #1,#3  2-4  :3000
const SEL_WORD = WINDOWS ? /^'?[#:\d][#:\d, -]*'?$/ : /^[#:\d][#:\d,-]*$/; // PowerShell makes "1 3" of 1,3 and cmd keeps the quotes of '#1,#3'
// A time period for --active: 36h, 10d, 2w, or a start date 2026-12-04
const PERIOD_WORD = /^(\d+(\.\d+)?[hdw]|\d{4}-\d{2}-\d{2})$/i;

function parseArgs(list) {
  const f = { json: false, pathOnly: false, ls: false, dev: null, kill: null, open: null, yes: false, force: false, active: null, all: false, reindex: false, quiet: false, noAi: false, why: false, doctor: false, help: false, version: false, alias: false };
  const rest = [];
  if (WINDOWS) list = list.map((a) => a.replace(/(?<=.)"$/, '')); // "C:\my shop\" arrives as C:\my shop"
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (a === '--') { f.words = list.slice(i + 1); rest.push(...f.words); break; } // what comes after it is no option
    const actEq = a.match(/^--(?:active|recent)=(.*)$/);
    if (a === '--active' || a === '--recent' || a === '-r' || actEq) {
      // --active [PERIOD] [DIR]; the folder comes from the positionals
      f.active = actEq ? actEq[1] : PERIOD_WORD.test(list[i + 1] || '') ? list[++i] : '';
      continue;
    }
    const killEq = a.match(/^--kill=(.*)$/);
    if (a === '--kill' || a === '-k' || killEq) {
      // --kill 1,3   -k '#1,#3'   -k 1 3   --kill=:3000 ; an empty value means "ask"
      let spec = killEq ? killEq[1] : '';
      while (!killEq && SEL_WORD.test(list[i + 1] || '')) spec += `,${list[++i]}`;
      f.kill = spec;
      continue;
    }
    const openEq = a.match(/^--open=(.*)$/);
    if (a === '--open' || a === '-o' || openEq) {
      // --open 1,3   -o 1 3   --open=:3000 ; same selection words as --kill
      let spec = openEq ? openEq[1] : '';
      while (!openEq && SEL_WORD.test(list[i + 1] || '')) spec += `,${list[++i]}`;
      f.open = spec;
      continue;
    }
    const devEq = a.match(/^--dev=(.*)$/);
    if (a === '--dev' || a === '-d' || devEq) {
      // --dev [LO-HI]  (also --dev=LO-HI); default range 3000-9999
      let spec = devEq ? devEq[1] : null;
      if (!spec && /^\d+(-\d+)?$/.test(list[i + 1] || '')) spec = list[++i];
      f.dev = parseRange(spec);
      if (!f.dev) { f.badDev = spec; f.dev = { lo: DEV_RANGE[0], hi: DEV_RANGE[1] }; }
      continue;
    }
    switch (a) {
      case '--json': f.json = true; break;
      case '--path': f.pathOnly = true; break;
      case '--ls': case '-l': f.ls = true; break;
      case '--all': case '-a': f.all = true; break;
      case '--reindex': f.reindex = true; break;
      case '--quiet': case '-q': f.quiet = true; break;
      case '--no-ai': f.noAi = true; break;
      case '--ai': f.ai = ['on', 'off', ...Object.keys(SERVICES)].includes(list[i + 1]?.toLowerCase()) ? list[++i].toLowerCase() : 'show'; break;
      case '--why': case '-v': case '--verbose': f.why = true; break;
      case '--doctor': f.doctor = true; break;
      case '--update': f.update = /^(daily|off|v?\d+\.\d+\.\d+)$/i.test(list[i + 1] || '') ? list[++i].toLowerCase() : ''; break;
      case '--alias': f.alias = true; break;
      case '--yes': case '-y': f.yes = true; break;
      case '--force': f.force = true; break;
      case '--learn-names': f.learnNames = true; break;
      case '--serve': f.serve = true; break;
      case '--sync': f.sync = true; break;
      case '--group': f.group = list[++i] || ''; break;
      case '--groups': f.groups = true; break;
      case '--watch': case '-w': f.watch = true; break;
      case '--split': f.split = []; while (/^((\/dev\/)?ttys|pane)\d+$/.test(list[i + 1] || '')) f.split.push(path.basename(list[++i])); break;
      case '--panel': f.panel = list[++i] || 'on'; break;
      case '--hotkey': f.hotkey = list[++i] || ''; break;
      case '-h': case '--help': f.help = true; break;
      case '--zhtw': case '--zh-tw': f.zhtw = true; break;
      case '-V': case '--version': f.version = true; break;
      default: rest.push(a);
    }
  }
  return { flags: f, rest };
}

// A word that looks like an option and is none: --no-ia must not become a search that goes to a model.
const notAnOption = (words, f) => { const w = words.slice(0, words.length - (f.words?.length || 0)).find((x) => /^--?[a-z][\w-]*(?:=.*)?$/i.test(x)); return w && `there is no option ${w}; fiindz --help has all of them, and to search for it: -- ${w}`; };

process.argv.splice(2, Infinity, ...win.unquoted(process.argv.slice(2)));
const { flags, rest: positional } = parseArgs(process.argv.slice(2));

// ───────────────────────── output helpers ─────────────────────────

const COLOR = !!process.stdout.isTTY && !process.env.NO_COLOR && !flags.json && !flags.pathOnly;
const paint = (code) => (s) => (COLOR ? `\x1b[${code}m${s}\x1b[0m` : String(s));
const dim = paint('2'), bold = paint('1'), green = paint('32'), yellow = paint('33'), cyan = paint('36'), red = paint('31');
const ERR_TTY = !!process.stderr.isTTY;

// A name, a title or a script in a package.json can have sequences in it that move the cursor or write to the clipboard. Colors are ours.
const shown = (s) => String(s).replace(/\x1b(?!\[[\d;]*m)|[\x00-\x08\x0b-\x1a\x1c-\x1f\x7f-\x9f]/g, '');
if (!flags.json) for (const to of ['log', 'error']) { const print = console[to]; console[to] = (...all) => print(...all.map((s) => (typeof s === 'string' ? shown(s) : s))); }
function status(msg) { if (ERR_TTY && !flags.quiet) process.stderr.write(`\r\x1b[2K\x1b[2m${shown(msg)}\x1b[0m`); }
function clearStatus() { if (ERR_TTY && !flags.quiet) process.stderr.write('\r\x1b[2K'); }
const warned = new Set();
function warn(msg) {
  if (flags.quiet || warned.has(msg)) return;
  warned.add(msg);
  clearStatus();
  process.stderr.write(ERR_TTY ? `\x1b[33mfiindz: ${shown(msg)}\x1b[0m\n` : `fiindz: ${shown(msg)}\n`);
}

const ANSI = /\x1b\[[0-9;]*m/g;
function charWidth(cp) {
  if (cp < 32 || (cp >= 0x7f && cp < 0xa0)) return 0;
  if ((cp >= 0x300 && cp <= 0x36f) || cp === 0x200b || cp === 0x200d || (cp >= 0xfe00 && cp <= 0xfe0f)) return 0;
  if ((cp >= 0x1100 && cp <= 0x115f) || (cp >= 0x2e80 && cp <= 0xa4cf) || (cp >= 0xac00 && cp <= 0xd7a3) ||
      (cp >= 0xf900 && cp <= 0xfaff) || (cp >= 0xfe30 && cp <= 0xfe4f) || (cp >= 0xff00 && cp <= 0xff60) ||
      (cp >= 0xffe0 && cp <= 0xffe6) || (cp >= 0x1f300 && cp <= 0x1f64f) || (cp >= 0x1f900 && cp <= 0x1f9ff) ||
      (cp >= 0x20000 && cp <= 0x3fffd)) return 2;
  return 1;
}
function strWidth(s) { let w = 0; for (const ch of String(s).replace(ANSI, '')) w += charWidth(ch.codePointAt(0)); return w; }
// Lines that are wider than the window, broken between words; the rest goes under the words, not under the command before them.
function fitted(text, width = process.stdout.columns) {
  if (!width) return text;
  const lines = text.split('\n'), out = [];
  while (lines.length) {
    const line = lines.shift();
    if (strWidth(line) < width) { out.push(line); continue; }
    let [, row, words] = line.match(/^(\s*\S.*?\s{2,}|\s*)(\S.*)$/), under = strWidth(row), fresh = true;
    while (lines[0]?.startsWith(' '.repeat(under)) && /^[^\sA-Z]/.test(lines[0].slice(under))) words += ` ${lines.shift().slice(under)}`; // the same sentence goes on there
    if (width - under < 30 && row.trim()) { [, row, words] = (row + words).match(/^(\s*)(.*)$/); under = row ? row.length + 4 : 0; } // too little room beside the command
    for (const word of words.split(' ')) {
      const more = fresh ? row + word : `${row} ${word}`;
      if (fresh || strWidth(more) < width) { row = more; fresh = false; } else { out.push(row); row = ' '.repeat(under) + word; fresh = !word; }
    }
    out.push(row);
  }
  return out.join('\n');
}
function truncate(s, max) {
  s = shown(s);
  if (strWidth(s) <= max) return s;
  let out = '', w = 0;
  for (const ch of s) { const cw = charWidth(ch.codePointAt(0)); if (w + cw > max - 1) break; out += ch; w += cw; }
  return out + '…';
}
// Keep the end, which is the informative part of a path: …/billing/invoice-api-next
function truncateLeft(s, max) {
  s = shown(s);
  if (strWidth(s) <= max) return s;
  const chars = [...s];
  let out = '', w = 0;
  for (let i = chars.length - 1; i >= 0; i--) { const cw = charWidth(chars[i].codePointAt(0)); if (w + cw > max - 1) break; out = chars[i] + out; w += cw; }
  return '…' + out;
}
const slashes = (p) => (WINDOWS ? p.replaceAll('\\', '/') : p); // for the patterns that look at a path
const fullPath = (p) => (WINDOWS ? win.exact(path.resolve(expand(p))) : path.resolve(expand(p)));
const atTop = (d) => path.dirname(d) === d; // "/", and on Windows C:\ and D:\ too
function ago(ms) {
  const s = Math.round(ms / 1000);
  if (s < 90) return `${s}s ago`;
  if (s < 5400) return `${Math.round(s / 60)}m ago`;
  if (s < 129600) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}

// ───────────────────────── shell + small utils ─────────────────────────

const execFileP = promisify(execFile);
async function sh(cmd, args, opts = {}) {
  if (WINDOWS && !(cmd = win.onPath(cmd))) return ''; // Windows would also take one from the folder you are in
  try { return (await execFileP(cmd, args, { maxBuffer: 256 << 20, ...inUtf8(), ...opts })).stdout; }
  catch (e) { return typeof e.stdout === 'string' ? e.stdout : ''; } // lsof/find exit non-zero on partial results
}
async function pMap(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
}
// Lower-case, strip diacritics, and fold German "oe/ae/ue" so müller = muller = mueller.
const loose = (s) => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/([aou])e/g, '$1');
const sortEv = (ev) => [...(ev || [])].sort((a, b) => b.weight - a.weight);

// ───────────────────────── config ─────────────────────────

// On Windows many people keep their code beside their home folder, in C:\dev or D:\projects. Those that exist are searched too.
const codeFolders = () => ['C', 'D', 'E'].flatMap((d) => ['dev', 'code', 'src', 'source', 'repos', 'projects', 'git', 'work', 'workspace'].map((n) => `${d}:\\${n}`)).filter((d) => existsSync(d)).map(win.exact);

function loadConfig() {
  const def = { roots: ['~', ...(WINDOWS ? codeFolders() : [])], exclude: ['~/go/pkg'], aliases: {}, model: DEFAULT_MODEL, ai: false, resumeArgs: [] };
  if (!existsSync(CONFIG_FILE)) {
    try { mkdirSync(CONFIG_DIR, { recursive: true }); writeFileSync(CONFIG_FILE, JSON.stringify(def, null, 2) + '\n', { flag: 'wx' }); } catch {}
    return { ...def };
  }
  const { c, wrong } = settings();
  if (wrong) warn(`${wrong}. fiindz goes on without it`);
  for (const k of ['roots', 'exclude', 'skipDirs', 'languages', 'resumeArgs']) {
    if (typeof c[k] === 'string') c[k] = [c[k]];
    else if (c[k] !== undefined && !(Array.isArray(c[k]) && c[k].every((x) => typeof x === 'string'))) { warn(`"${k}" in ${tilde(CONFIG_FILE)} has to be a list of texts, as in ["…"]. fiindz goes on without it`); delete c[k]; }
  }
  return { ...def, ...c, aliases: { ...(c.aliases || {}) } };
}
// Nothing goes to a model until the person has turned it on (fiindz --ai on), also when a key is there.
const aiOff = (cfg) => flags.noAi || offInSettings(cfg);

function aiSettings(cfg) {
  const id = askedOf(cfg), { key, source, problem } = keyFor(cfg, id), off = aiOff(cfg), [, named, shared] = KEYS[id] || [];
  return {
    id,
    enabled: !!key && !off,
    writes: !!SERVICES[id]?.writes, // names and reasons. The others decide and write nothing
    key,
    source,
    model: SERVICES[id] && !SERVICES[id].writes ? SERVICES[id].model : process.env.FIINDZ_MODEL || cfg.model || DEFAULT_MODEL,
    effort: cfg.reasoningEffort || 'low',
    why: !SERVICES[id] ? `"${typeof cfg.ai === 'string' ? 'ai' : 'aiWith'}" in the config has to be ${Object.keys(SERVICES).map((x) => `"${x}"`).join(', ').replace(/,([^,]*)$/, ' or$1')}, and not "${id}"` : off ? 'fiindz --ai on says what it sends and turns it on' : !key ? problem || `no key: set "${named}" in the config or ${shared}` : null,
  };
}

const decider = (cfg) => (flags.noAi ? null : whoDecides(cfg, warn));
const writersKey = (cfg) => { const who = decider(cfg); return who && SERVICES[who.id].writes ? who.key : ''; };

// ───────────────────────── input parsing ─────────────────────────

function parseInput(raw) {
  const s = raw.trim();
  if (!s) return null;
  let m = s.match(/^:?(\d{1,5})$/);
  if (!m) m = s.match(/^(?:[a-z][\w+.-]*:\/\/)?(?:[^\s/@]+@)?(?:\[[0-9a-f:]+\]|[\w.-]+)?:(\d{1,5})(?:[/?#]\S*)?$/i);
  if (m) {
    const port = Number(m[1]);
    if (port > 0 && port < 65536) return { type: 'port', port, raw: s };
  }
  if (WINDOWS ? /^(~|\.{1,2})([\\/]|$)|^[a-z]:([\\/]|$)|^[\\/]/i.test(s) : /^(~|\.{1,2})(\/|$)|^\//.test(s)) return { type: 'path', path: s, raw: s };
  return { type: 'query', query: s, raw: s };
}

// ───────────────────────── project roots ─────────────────────────

const ROOT_MARKERS = ['package.json', 'pyproject.toml', 'Cargo.toml', 'go.mod', 'deno.json', 'deno.jsonc', 'wrangler.toml',
  'wrangler.jsonc', 'wrangler.json', 'Gemfile', 'composer.json', 'mix.exs', 'pom.xml', 'build.gradle', 'manage.py',
  'requirements.txt', '.git'];

// Nearest folder at or above `dir` that looks like a project. Never your home folder or "/".
const isHome = (d) => d === HOME || (WINDOWS && win.linuxes().some((l) => l.path(l.home) === d));
function findRoot(dir) {
  if (!dir) return null;
  let d = path.resolve(dir);
  while (!atTop(d) && !isHome(d)) {
    if (ROOT_MARKERS.some((m) => existsSync(path.join(d, m)))) return d;
    const up = path.dirname(d);
    if (up === d) break;
    d = up;
  }
  return null;
}

// ───────────────────────── live processes ─────────────────────────

const DOCKERISH = /docker|vpnkit|orbstack|lima|colima/i;

async function listeners(port) {
  if (LINUX) return listening(port);
  if (WINDOWS) return win.listening(port);
  const out = await sh('lsof', ['-nP', port ? `-iTCP:${port}` : '-iTCP', '-sTCP:LISTEN', '-Fpcn']);
  const procs = new Map();
  let cur = null;
  for (const line of out.split('\n')) {
    const t = line[0], v = line.slice(1);
    if (t === 'p') { const pid = Number(v); cur = procs.get(pid) || { pid, cmd: '', ports: new Set(), hosts: new Map() }; procs.set(pid, cur); }
    else if (t === 'c' && cur) cur.cmd = v;
    else if (t === 'n' && cur) {
      // *:3000  127.0.0.1:3000  [::1]:3000 : the address it is bound to decides the URL --open uses
      const m = v.match(/^(.*):(\d+)$/);
      if (!m) continue;
      const port = Number(m[2]);
      cur.ports.add(port);
      if (!cur.hosts.has(port)) cur.hosts.set(port, new Set());
      cur.hosts.get(port).add(m[1]);
    }
  }
  return [...procs.values()].map((p) => ({ ...p, ports: [...p.ports].sort((a, b) => a - b) }));
}

// cwd + full command line for many pids, in two subprocess calls.
async function procInfos(pids, commands = true) {
  const m = new Map(pids.map((p) => [p, { cwd: null, cmdline: '' }]));
  if (!pids.length) return m;
  if (LINUX) return new Map(pids.map((p) => [p, { cwd: cwdOf(p), cmdline: commandOf(p) }]));
  if (WINDOWS) return win.infos(pids); // they came with the ports
  const list = pids.join(',');
  const [cwdOut, psOut] = await Promise.all([
    sh('lsof', ['-a', '-d', 'cwd', '-p', list, '-Fpn']),
    commands ? sh('ps', ['-o', 'pid=,command=', '-p', list]) : '',
  ]);
  let cur = null;
  for (const l of cwdOut.split('\n')) {
    if (l[0] === 'p') cur = m.get(Number(l.slice(1)));
    else if (l[0] === 'n' && cur) cur.cwd = l.slice(1);
  }
  for (const l of psOut.split('\n')) {
    const mm = l.match(/^\s*(\d+)\s+(.*)$/);
    if (mm && m.has(Number(mm[1]))) m.get(Number(mm[1])).cmdline = mm[2];
  }
  return m;
}

function rootForProc(info) {
  let root = findRoot(info.cwd);
  if (!root && info.cmdline) {
    // e.g. `node ~/proj/server.js` started from somewhere else
    for (const tok of WINDOWS ? win.argsOf(info.cmdline) : info.cmdline.split(/\s+/)) {
      if (WINDOWS ? !win.isPath(tok) || /\/(node_modules|Program Files[^/]*|Windows|AppData|\.[^/]+)\//i.test(slashes(tok)) : !tok.startsWith(HOME + '/') || /\/(node_modules|Library|\.[^/]+)\//.test(tok)) continue;
      root = findRoot(path.dirname(tok));
      if (root) break;
    }
  }
  return root;
}

function shortCmd(cmd) {
  if (!cmd) return '';
  if (WINDOWS) return truncate(win.argsOf(cmd).slice(0, 4).map((t, i) => (i && !win.isPath(t) ? t : win.bare(t))).join(' '), 40);
  const toks = cmd.split(/\s+/).slice(0, 4).map((t) => (t.startsWith('/') ? path.basename(t) : t));
  return truncate(toks.join(' '), 40);
}

let dockerCache = { at: 0, map: null };
async function dockerPorts() {
  if (dockerCache.map && Date.now() - dockerCache.at < 5000) return dockerCache.map;
  const out = await sh('docker', ['ps', '--format', '{{.Names}}\t{{.Image}}\t{{.Ports}}\t{{.Label "com.docker.compose.project.working_dir"}}'], { timeout: 5000 });
  const map = new Map();
  for (const line of out.split('\n').filter(Boolean)) {
    const [name, image, ports, wd] = line.split('\t');
    for (const m of (ports || '').matchAll(/(?:[\d.]+|\[::\]|::):(\d+)(?:-(\d+))?->/g)) {
      const a = Number(m[1]), b = Number(m[2] || m[1]);
      for (let p = a; p <= b && p - a < 1000; p++) if (!map.has(p)) map.set(p, { name, image, wd: wd || null });
    }
  }
  dockerCache = { at: Date.now(), map };
  return map;
}

function liveRow(p, info, port, docker) {
  if (docker) {
    const root = docker.wd ? findRoot(docker.wd) || docker.wd : null;
    return { path: root, port, live: true, pid: p.pid, proc: `docker · ${docker.name} (${docker.image})`, isProject: !!root, container: docker.name };
  }
  const root = rootForProc(info);
  const hosts = [...(p.hosts?.get(port) || [])];
  return { path: root || info.cwd || null, port, live: true, pid: p.pid, proc: shortCmd(info.cmdline || p.cmd), procName: p.cmd, isProject: !!root, hosts };
}

async function liveForPort(port) {
  const procs = await listeners(port);
  if (!procs.length) return [];
  const info = await procInfos(procs.map((p) => p.pid));
  const rows = [];
  for (const p of procs) {
    const d = DOCKERISH.test(p.cmd) ? (await dockerPorts()).get(port) : null;
    rows.push(liveRow(p, info.get(p.pid) || {}, port, d));
  }
  const seen = new Map();
  for (const r of rows) { const k = r.path || `pid:${r.pid}`; if (!seen.has(k)) seen.set(k, r); }
  return [...seen.values()];
}

// The panel asks for less, to be quick: only ports `below` this, and no command lines (`ps` alone takes half a second).
async function liveAll({ below = 65536, commands = true } = {}) {
  const procs = (await listeners(null)).map((p) => ({ ...p, ports: p.ports.filter((x) => x < below) })).filter((p) => p.ports.length);
  const info = await procInfos(procs.map((p) => p.pid), commands);
  const rows = [];
  for (const p of procs) {
    if (DOCKERISH.test(p.cmd)) {
      const map = await dockerPorts();
      for (const port of p.ports) if (map.has(port)) rows.push(liveRow(p, {}, port, map.get(port)));
      continue;
    }
    for (const port of p.ports) rows.push(liveRow(p, info.get(p.pid) || {}, port, null));
  }
  return rows.sort((a, b) => a.port - b.port);
}

// ───────────────────────── static index of project configs ─────────────────────────

// Folders that never hold a project of their own. The data-like names matter most: scraped
// images and raw dumps (e.g. a collector's data/ with 40k files) made a full scan take a minute.
const PRUNE_DIRS = ['node_modules', 'Library', 'Applications', 'Pictures', 'Movies', 'Music', '__pycache__', 'venv',
  'site-packages', 'dist', 'build', 'out', 'target', 'vendor', 'Pods', 'DerivedData', 'bower_components', 'coverage',
  'tmp', 'temp', 'data', 'images', 'img', 'thumbs', 'thumbnails', 'raw', 'snapshots', 'screenshots', 'uploads',
  'media', 'logs', 'cache', 'public', ...(WINDOWS ? ['AppData', 'Videos', 'Windows', 'Program Files', 'Program Files (x86)', 'ProgramData', '$Recycle.Bin', 'System Volume Information'] : [])];
const FILE_PATTERNS = ['package.json', 'pyproject.toml', 'Cargo.toml', 'go.mod', 'deno.json', 'deno.jsonc', 'Gemfile',
  'manage.py', 'Procfile', '.env', '.env.local', '.env.development', '.env.development.local', 'vite.config.*',
  'astro.config.*', 'nuxt.config.*', 'docker-compose.yml', 'docker-compose.yaml', 'compose.yml', 'compose.yaml',
  'wrangler.toml', 'wrangler.json', 'wrangler.jsonc'];
const FILE_RE = new RegExp(`^(?:${FILE_PATTERNS.map((p) => p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')).join('|')})$`);

function scriptPorts(cmd) {
  const out = new Set();
  const res = [
    /(?:^|\s)(?:-p|--port|-l|--listen)(?:\s+|=)(?:tcp:\/\/)?(?:[a-zA-Z][\w.-]*:|\d{1,3}(?:\.\d{1,3}){3}:)?(\d{2,5})(?!\d)/g,
    /\bPORT=["']?(\d{2,5})\b/g,
    /\bhttp\.server\s+(\d{2,5})\b/g,
    /\brunserver\s+(?:[\w.]+:)?(\d{2,5})\b/g,
    /--bind[= ][\w.]+:(\d{2,5})\b/g,
  ];
  for (const re of res) for (const m of cmd.matchAll(re)) out.add(Number(m[1]));
  return [...out];
}

function defaultPort(cmd) {
  if (/\bnext\s+(dev|start)\b/.test(cmd)) return 3000;
  if (/\bastro\s+(dev|preview)\b/.test(cmd)) return 4321;
  if (/\bvite\s+preview\b/.test(cmd)) return 4173;
  if (/\bvite\b(?!\s+build)/.test(cmd)) return 5173;
  if (/\bwrangler\s+(pages\s+)?dev\b/.test(cmd)) return 8787;
  if (/\breact-scripts\s+start\b|\bremix\s+dev\b|\bnux[ti]\s+dev\b/.test(cmd)) return 3000;
  if (/\bstorybook\s+dev\b|start-storybook/.test(cmd)) return 6006;
  if (/\bng\s+serve\b/.test(cmd)) return 4200;
  if (/\buvicorn\b|\bmanage\.py\s+runserver\b|\bfastapi\s+dev\b/.test(cmd)) return 8000;
  if (/\bflask\s+run\b/.test(cmd)) return 5000;
  return null;
}

function scriptWeight(s) {
  if (s === 'dev') return 100;
  if (/^(start|serve|preview)$/.test(s)) return 90;
  if (/^(dev|start|serve)[:-]|[:-](dev|start|serve)$/.test(s)) return 85;
  return 75;
}

async function parseFile(file) {
  let st, text;
  try {
    st = await fs.stat(file);
    if (!st.isFile() || st.size > 512 * 1024) return null;
    text = noMark(await fs.readFile(file, 'utf8'));
  } catch { return null; }
  const base = path.basename(file);
  const r = { kind: null, name: null, nameRank: 0, ports: [], mtime: st.mtimeMs };
  const add = (port, source, detail, weight, isDefault = false) => {
    port = Number(port);
    if (Number.isInteger(port) && port > 0 && port < 65536) {
      r.ports.push({ port, source, detail: String(detail).trim().slice(0, 160), weight, ...(isDefault ? { default: true } : {}) });
    }
  };

  if (base === 'package.json') {
    r.kind = 'node'; r.nameRank = 3;
    let j;
    try { j = JSON.parse(text); } catch { return r; }
    if (typeof j.name === 'string') r.name = j.name;
    if (j.dependencies?.next || j.devDependencies?.next || Object.values(j.scripts || {}).some((c) => /\bnext (dev|build|start)\b/.test(c))) r.kind = 'next';
    for (const [script, cmd] of Object.entries(j.scripts || {})) {
      if (typeof cmd !== 'string') continue;
      const found = scriptPorts(cmd);
      for (const p of found) add(p, `package.json › ${script}`, cmd, scriptWeight(script));
      if (!found.length && /^(dev|start|serve|preview)$/.test(script)) {
        const d = defaultPort(cmd);
        if (d) add(d, `package.json › ${script}`, cmd, 15, true);
      }
      for (const m of cmd.matchAll(/(?:localhost|127\.0\.0\.1):(\d{2,5})\b/g)) add(m[1], `package.json › ${script} (mentions it)`, cmd, 14);
    }
  } else if (base === 'pyproject.toml') {
    r.kind = 'python'; r.nameRank = 1;
    r.name = text.match(/^\s*name\s*=\s*["']([^"']+)["']/m)?.[1] || null;
  } else if (base.startsWith('.env')) {
    for (const m of text.matchAll(/^\s*(?:export\s+)?(?:PORT|DEV_PORT|APP_PORT|SERVER_PORT|HTTP_PORT|VITE_PORT)\s*=\s*["']?(\d{2,5})\b.*$/gm)) add(m[1], base, m[0], 85);
  } else if (/^(vite|astro|nuxt)\.config\./.test(base)) {
    for (const m of text.matchAll(/\bport\s*:\s*(\d{2,5})\b/g)) add(m[1], base, m[0], 88);
  } else if (/compose\.ya?ml$/.test(base)) {
    for (const m of text.matchAll(/^\s*-\s*["']?(?:\d{1,3}(?:\.\d{1,3}){3}:)?(\d{2,5}):\d{2,5}(?:\/\w+)?["']?\s*(?:#.*)?$/gm)) add(m[1], base, m[0], 80);
    for (const m of text.matchAll(/^\s*published:\s*["']?(\d{2,5})\b.*$/gm)) add(m[1], base, m[0], 80);
  } else if (base === 'wrangler.toml') {
    r.kind = 'worker'; r.nameRank = 2;
    r.name = text.match(/^\s*name\s*=\s*["']([^"']+)["']/m)?.[1] || null;
    const dev = text.match(/^\s*\[dev\]([\s\S]*?)(?=^\s*\[|$(?![\s\S]))/m)?.[1] || '';
    const p = dev.match(/^\s*port\s*=\s*(\d{2,5})/m)?.[1];
    if (p) add(p, 'wrangler.toml › [dev]', `port = ${p}`, 85); else add(8787, 'wrangler.toml', 'wrangler dev', 15, true);
  } else if (base === 'wrangler.json' || base === 'wrangler.jsonc') {
    r.kind = 'worker'; r.nameRank = 2;
    const clean = text.replace(/^\s*\/\/.*$/gm, '');
    r.name = clean.match(/"name"\s*:\s*"([^"]+)"/)?.[1] || null;
    const p = clean.match(/"dev"\s*:\s*\{[^}]*?"port"\s*:\s*(\d{2,5})/s)?.[1];
    if (p) add(p, `${base} › dev`, `"port": ${p}`, 85); else add(8787, base, 'wrangler dev', 15, true);
  } else if (base === 'Procfile') {
    for (const line of text.split('\n')) {
      const found = scriptPorts(line);
      for (const p of found) add(p, 'Procfile', line, 80);
      if (!found.length) { const d = defaultPort(line); if (d) add(d, 'Procfile', line, 15, true); }
    }
  } else if (base === 'manage.py') {
    r.kind = 'python';
    add(8000, 'manage.py runserver', 'manage.py runserver', 15, true);
  } else if (base === 'Cargo.toml') r.kind = 'rust';
  else if (base === 'go.mod') r.kind = 'go';
  else if (base.startsWith('deno.')) r.kind = 'deno';
  else if (base === 'Gemfile') r.kind = 'ruby';
  return r;
}

function mergeIntoEntries(parsed) {
  const byDir = new Map();
  for (const [file, p] of parsed) {
    if (!p) continue;
    const dir = path.dirname(file);
    let e = byDir.get(dir);
    if (!e) byDir.set(dir, (e = { path: dir, name: null, nameRank: -1, kinds: [], ports: [], mtime: 0 }));
    if (p.name && p.nameRank > e.nameRank) { e.name = p.name; e.nameRank = p.nameRank; }
    if (p.kind && !e.kinds.includes(p.kind)) e.kinds.push(p.kind);
    e.ports.push(...p.ports);
    e.mtime = Math.max(e.mtime, p.mtime || 0);
  }
  const entries = [];
  for (const e of byDir.values()) {
    if (!e.kinds.length && !e.ports.length) continue;
    const seen = new Set();
    e.ports = sortEv(e.ports).filter((p) => { const k = `${p.port}|${p.source}`; if (seen.has(k)) return false; seen.add(k); return true; });
    delete e.nameRank;
    entries.push(e);
  }
  return entries;
}

async function buildIndex(cfg, quiet = false) {
  const t0 = Date.now();
  const roots = [...new Set(cfg.roots.map(expand))].filter((r) => existsSync(r)).map((r) => (WINDOWS ? win.exact(path.resolve(r)) : r));
  if (!quiet) status(`indexing ${roots.map(tilde).join(', ')} for projects and their ports …`);
  const prune = new Set([...PRUNE_DIRS, ...(cfg.skipDirs || [])]);
  const excluded = new Set((cfg.exclude || []).map(expand));
  const expr = ['(', '-type', 'd', '(', '-name', '.*'];
  for (const n of prune) expr.push('-o', '-name', n);
  for (const p of excluded) expr.push('-o', '-path', p);
  expr.push(')', ')', '-prune', '-o', '-type', 'f', '(');
  FILE_PATTERNS.forEach((n, i) => { if (i) expr.push('-o'); expr.push('-name', n); });
  expr.push(')', '-print0');
  // Walk the top two levels here, then run one `find` per folder below them in parallel,
  // so a scan costs about as long as the slowest single folder.
  const files = [];
  const jobs = [];
  const walk = async (dir, depth) => {
    let ents = [];
    try { ents = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
    const below = [];
    for (const d of ents) {
      const p = path.join(dir, d.name);
      if (d.isFile() && FILE_RE.test(d.name)) files.push(p);
      else if (d.isDirectory() && !d.name.startsWith('.') && !prune.has(d.name) && !excluded.has(p)) {
        if (depth > 1) below.push(p); else jobs.push(p);
      }
    }
    if (WINDOWS) await pMap(below, 8, (p) => walk(p, depth)); else for (const p of below) await walk(p, depth - 1);
  };
  for (const r of roots) await walk(r, WINDOWS ? Infinity : 2); // the find of Windows is another program
  const outs = await pMap(jobs, 12, (j) => sh('find', [j, ...expr]));
  for (const o of outs) for (const f of o.split('\0')) if (f) files.push(f);
  if (!quiet) status(`reading ${files.length.toLocaleString()} config files …`);
  const parsed = await pMap(files, 64, async (f) => [f, await parseFile(f)]);
  const entries = mergeIntoEntries(parsed);
  // README headings make descriptions searchable ("northern lights shop" → nl-shop-next)
  await pMap(entries, 64, async (e) => { if (e.kinds.length) { const h = await readHeading(e.path); if (h) e.title = h; } });
  const idx = { version: INDEX_VERSION, builtAt: Date.now(), ms: Date.now() - t0, roots, files: files.length, entries };
  try { writeJSONAtomic(INDEX_FILE, JSON.stringify(idx)); } catch (e) { warn(`${tilde(CACHE_DIR)} cannot be written (${e.code || e.message}), so the next run looks through your folders again`); }
  if (!quiet) clearStatus();
  return idx;
}

// The first "# heading", not a "# comment" in a code block; of a link only its text stays.
const firstHeading = (md) => md.replace(/^\s*(```|~~~)[\s\S]*?(^\s*\1|$(?![\s\S]))/gm, '').match(/^#\s+(.+)$/m)?.[1].replace(/\]\(.*?\)|[*_`[\]]/g, '').trim().slice(0, 120);

async function readHeading(dir) {
  for (const f of ['README.md', 'readme.md', 'Readme.md', 'README.MD']) {
    let fh;
    try {
      fh = await fs.open(path.join(dir, f), 'r');
      const buf = Buffer.alloc(4096);
      const { bytesRead } = await fh.read(buf, 0, 4096, 0);
      const h = firstHeading(buf.toString('utf8', 0, bytesRead));
      if (h) return h;
    } catch {} finally { await fh?.close().catch(() => {}); }
  }
  return null;
}

// One folder, scanned on the spot (for `fiindz .` on a folder outside the index).
async function scanDir(dir) {
  let names = [];
  try { names = (await fs.readdir(dir)).filter((n) => FILE_RE.test(n)); } catch {}
  const parsed = await Promise.all(names.map(async (n) => [path.join(dir, n), await parseFile(path.join(dir, n))]));
  return mergeIntoEntries(parsed)[0] || { path: dir, name: null, kinds: [], ports: [], mtime: 0 };
}

function refreshInBackground() {
  try {
    if (existsSync(REFRESH_MARK) && Date.now() - statSync(REFRESH_MARK).mtimeMs < 10 * 60e3) return;
    mkdirSync(CACHE_DIR, { recursive: true });
    writeFileSync(REFRESH_MARK, String(Date.now()));
    spawn(process.execPath, [SELF, '--reindex', '--quiet'], { detached: true, windowsHide: true, stdio: 'ignore' }).unref();
  } catch {}
}

// ───────────────────────── ranking ─────────────────────────

const COPY_RE = /[/-]wt-|\/worktrees?\/|\/conductor\/workspaces\/|\/(archive|archived|old|backups?|deprecated|legacy|copy)(\/|$)|backup|\bcopy\b/i;
// A git worktree's .git is a file ("gitdir: …/.git/worktrees/x"), the main checkout's is a folder.
const copyCache = new Map();
function isCopy(p) {
  if (!p) return false;
  if (copyCache.has(p)) return copyCache.get(p);
  let v = COPY_RE.test(slashes(p));
  for (let d = p; !v && !atTop(d) && d !== HOME; d = path.dirname(d)) {
    const g = path.join(d, '.git');
    let st = null;
    try { st = statSync(g); } catch {}
    if (!st) continue;
    if (st.isFile()) { try { v = /\/worktrees\//.test(readFileSync(g, 'utf8')); } catch {} }
    break;
  }
  copyCache.set(p, v);
  return v;
}
function pathAdjust(p) {
  let s = 0;
  if (isCopy(p)) s -= 40;
  p = slashes(p);
  if (/\/(Downloads|Desktop|tmp|temp)\//.test(p)) s -= 15;
  if (/\/(examples?|templates?|fixtures?|tests?|__tests__|demos?|samples?)(\/|$)/i.test(p)) s -= 25;
  return s;
}

function staticForPort(idx, port) {
  const hits = [];
  for (const e of idx.entries) {
    const ev = e.ports.filter((p) => p.port === port);
    if (!ev.length) continue;
    const best = sortEv(ev)[0];
    hits.push({ ...e, evidence: sortEv(ev), best, score: best.weight + pathAdjust(e.path), isProject: true });
  }
  return hits.sort((a, b) => b.score - a.score || (b.mtime || 0) - (a.mtime || 0) || a.path.length - b.path.length);
}

const STOP = new Set(['the', 'a', 'an', 'for', 'of', 'my', 'our', 'project', 'repo', 'codebase', 'code', 'where', 'is',
  'which', 'one', 'that', 'with', 'on', 'in', 'to', 'and', 'folder', 'dir', 'path', 'find', 'me', 'thing', 'running']);
function tokens(q) {
  const all = loose(q).replace(/\bnext\.js\b/g, 'nextjs').split(/[^\p{L}\p{N}]+/u).filter(Boolean), telling = all.filter((t) => !STOP.has(t));
  return telling.length ? telling : all; // a project can be called "code"
}

// The word "nextjs" (or "next.js") is a filter: only Next.js apps, whatever their folder is called.
const onlyNext = (q) => tokens(q).includes('nextjs');
const isNext = (e) => e.kinds.includes('next');
function searchIndex(idx, q, names, limit = 40) {
  const strict = onlyNext(q), toks = tokens(q).filter((t) => t !== 'nextjs');
  if (!toks.length && !strict) return [];
  // short queries ("mueller shop") need every word; longer descriptions need most of them
  const need = toks.length <= 3 ? toks.length : Math.ceil(toks.length * 0.6);
  const out = [];
  for (const e of idx.entries) {
    if (strict && !isNext(e)) continue;
    const base = loose(path.basename(e.path));
    const parts = base.split(/[^\p{L}\p{N}]+/u);
    const pkg = loose(e.name);
    const disp = loose(names[e.path]?.name);
    const title = loose(e.title).split(/[^\p{L}\p{N}]+/u);
    const full = loose(e.path);
    let score = strict ? 2 : 0, hit = 0;
    for (const t of toks) {
      let s = 0;
      if (base === t || pkg === t || disp === t) s = 8;
      else if (parts.includes(t) || disp.split(/\s+/).includes(t)) s = 5;
      else if (base.includes(t) || pkg.includes(t) || disp.includes(t)) s = 3;
      else if (title.some((w) => w === t || (/[^\x00-\x7f]/.test(t) && w.includes(t)))) s = 3; // Chinese has no spaces: part of a heading counts
      else if (full.includes(t)) s = 1;
      if (s) { hit++; score += s; }
    }
    if (hit >= need && score > 1) out.push({ ...e, evidence: sortEv(e.ports), score: score * 10 + hit * 5 + pathAdjust(e.path) / 2, isProject: true });
  }
  return out.sort((a, b) => b.score - a.score || a.path.length - b.path.length).slice(0, limit);
}

function lev(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const dp = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

function typoSearch(idx, q) {
  const strict = onlyNext(q), toks = tokens(q).filter((t) => t.length >= 4 && t !== 'nextjs');
  if (!toks.length) return [];
  const out = [];
  for (const e of idx.entries) {
    if (strict && !isNext(e)) continue;
    const parts = loose(path.basename(e.path)).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    let score = 0;
    for (const t of toks) {
      let best = 9;
      for (const p of parts) best = Math.min(best, lev(t, p));
      if (best <= (t.length >= 7 ? 2 : 1)) score += 3 - best;
    }
    if (score) out.push({ ...e, evidence: sortEv(e.ports), score: score * 10 + pathAdjust(e.path) / 2, isProject: true, typo: true });
  }
  return out.sort((a, b) => b.score - a.score || a.path.length - b.path.length).slice(0, 30);
}

// ───────────────────────── AI fallback (OpenAI Structured Outputs, or a decision of Gemini or Jev) ─────────────────────────

async function askAI(ai, name, schema, instructions, input) {
  if (!ai.enabled) return null;
  status('asking the model …');
  const call = (withEffort) => fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${ai.key}` },
    body: JSON.stringify({
      model: ai.model, instructions, input, store: false,
      text: { format: { type: 'json_schema', name, schema, strict: true } },
      ...(withEffort ? { reasoning: { effort: ai.effort } } : {}),
    }),
    signal: AbortSignal.timeout(20000),
  });
  try {
    const reasoning = /^(gpt-5|o\d)/.test(ai.model);
    let res = await call(reasoning);
    let errText = res.ok ? '' : await res.text();
    // models that do not take a reasoning effort: retry once without it
    if (!res.ok && reasoning && res.status === 400 && /reasoning|effort/i.test(errText)) { res = await call(false); errText = res.ok ? '' : await res.text(); }
    if (!res.ok) throw new Error(`HTTP ${res.status} ${errText.replace(/\s+/g, ' ').slice(0, 160)}`);
    const body = await res.json();
    const text = (body.output || []).flatMap((o) => o.content || []).find((c) => c.type === 'output_text')?.text;
    return text ? JSON.parse(text) : null;
  } catch (e) { return skipped(e); } finally { clearStatus(); }
}
const skipped = (e) => { warn(`AI step skipped (${e.name === 'TimeoutError' ? 'timed out' : e.message}); showing the exact results only`); return null; };

const RANK_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['ranked'],
  properties: { ranked: { type: 'array', items: {
    type: 'object', additionalProperties: false, required: ['id', 'confidence', 'reason'],
    properties: { id: { type: 'string' }, confidence: { type: 'number' }, reason: { type: 'string' } },
  } } },
};
const RANK_INSTRUCTIONS = `You help a developer find which codebase on their own computer they mean.
You get a query (a localhost URL or port, or a loose description of a project) and candidate project folders with the evidence that links each one to the query.
Return the candidates that plausibly match, most likely first. Prefer:
- a process that is running now over a config file;
- an explicit port setting (dev script, .env PORT, server.port) over a framework default or a mere mention;
- the primary checkout over git worktrees, archives, backups, examples, templates or copies;
- folder names, package names and README headings that match the meaning of the query, not just its letters;
- when nothing else separates two projects, the one modified most recently.
Never add ids that are not in the input. confidence is 0 to 1. reason is at most 12 words.`;

// The same question for those that only decide and give no reasons: of each project whether it can be meant, and which one it is, in both orders.
async function chooseProject(ai, query, list) {
  status('asking the model …');
  const ids = list.map((_, i) => `P${i + 1}`), called = list.map((c) => path.basename(c.path)), of = ids.map((id, i) => [id, called[i]]), newest = list.map((c) => c.last_modified || '').sort().at(-1);
  const about = (c, i) => [`## ${ids[i]}: ${called[i]}`, `folder: ${tilde(c.path)}`, c.package_name && `package name: ${c.package_name}`, c.readme_heading && `README heading: ${c.readme_heading}`, `runs now: ${c.running ? 'yes' : 'no'}`,
    c.git_worktree_or_copy && 'it is a git worktree or a copy of another project', c.last_modified && `last changed: ${c.last_modified}${c.last_modified === newest ? ', the latest of these' : ''}`, c.evidence.length && `found by: ${c.evidence.join('; ')}`].filter(Boolean).join('\n');
  const ask = `A developer types "${query.replace(/"/g, "'")}" to find one of these projects.`;
  const which = `${ask} Which one do they mean? What counts, the most important first: that it runs now; a port that is set in the project over the default of a framework or a mere mention; the project itself over a git worktree, an archive, a backup, an example or a copy; a folder name, package name or heading that means what the words say, not only one with the same letters; and when nothing else tells two apart, the one that was changed last.`;
  try {
    const { answers } = await decide(ai, `Projects on the computer of a developer, with what links each of them to what was typed.\n\n${list.map(about).join('\n\n')}`,
      [...ids.map((id, i) => ({ name: id, ask: `${ask} Can it be ${id} (${called[i]})?` })), { name: 'forward', ask: which, of }, { name: 'reverse', ask: which, of: [...of].reverse() }], { signal: AbortSignal.timeout(20000), tries: 2 });
    const p = (id) => (answers.get('forward')?.get(id) + answers.get('reverse')?.get(id)) / 2;
    return { ranked: list.map((c, i) => ({ id: c.id, confidence: ((answers.get(ids[i]) ?? 0) + (p(ids[i]) || 0)) / 2, reason: null })).sort((a, b) => b.confidence - a.confidence) };
  } catch (e) { return skipped(e); } finally { clearStatus(); }
}

async function aiRerank(query, results, ctx) {
  if (!ctx.ai.enabled || results.length < 2) return results;
  const top = results.slice(0, 20);
  const candidates = top.map((r, i) => ({
    id: String(i), path: r.path, package_name: r.name || null, readme_heading: r.title || null, running: !!r.live,
    git_worktree_or_copy: isCopy(r.path), last_modified: r.mtime ? new Date(r.mtime).toISOString().slice(0, 10) : null,
    evidence: (r.evidence || []).slice(0, 4).map((e) => `:${e.port} from ${e.source}${e.default ? ' (framework default)' : ''}`), // not the line itself: a dev script can have a key in it
  }));
  const out = ctx.ai.writes ? await askAI(ctx.ai, 'rank_projects', RANK_SCHEMA, RANK_INSTRUCTIONS, JSON.stringify({ query, candidates })) : await chooseProject(ctx.ai, query, candidates);
  if (!out?.ranked?.length) return results;
  const used = new Set();
  const picked = [];
  for (const r of out.ranked) {
    const i = Number(r.id);
    if (!Number.isInteger(i) || !top[i] || used.has(i)) continue;
    used.add(i);
    picked.push({ ...top[i], ai: { confidence: Math.max(0, Math.min(1, r.confidence)), reason: r.reason } });
  }
  // keep anything the model dropped, after its picks, so nothing exact is ever hidden
  return [...picked, ...results.filter((_, i) => !used.has(i))];
}

const NAME_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['names'],
  properties: { names: { type: 'array', items: {
    type: 'object', additionalProperties: false, required: ['id', 'name'],
    properties: { id: { type: 'string' }, name: { type: 'string' } },
  } } },
};
const NAME_INSTRUCTIONS = `You name local software projects for a developer's terminal tool.
For each project return a short human name (1 to 3 words), the way its owner would say it.
- Expand short or cryptic folder names from the README heading, page title or description: nl-shop-next whose README says "Northern Lights" is "Northern Lights".
- Keep the spelling those sources use, including diacritics and capitals ("Müller", not "Muller").
- Drop framework and deployment suffixes (next, wkr, worker, app, web, site) and words already implied by the parent folders: a project at …/shop/muller-shop-next is "Müller".
- Do not invent words the inputs do not support. "suggested" is a rough rule-based guess; improve on it whenever the inputs allow.`;

// ───────────────────────── display names ─────────────────────────

const TECH = new Set(['next', 'nextjs', 'wkr', 'worker', 'workers', 'app', 'web', 'site', 'vite', 'astro', 'react', 'vue',
  'svelte', 'nuxt', 'remix', 'ts', 'js', 'py', 'frontend', 'fe']);
const ACRONYM = new Set(['hr', 'ai', 'api', 'ui', 'ux', 'crm', 'erp', 'bi', 'sso', 'cli', 'sdk', 'db', 'ios', 'llm', 'mcp',
  'pdf', 'seo', 'qa', 'ocr', 'rbac', 'cms', 'pm', 'kpi']);

async function titleHints(dir) {
  const hints = {};
  for (const f of ['README.md', 'readme.md', 'Readme.md', 'README.MD']) {
    try {
      const h = firstHeading((await fs.readFile(path.join(dir, f), 'utf8')).slice(0, 65536));
      if (h) { hints.readme = h; break; }
    } catch {}
  }
  for (const f of ['app/layout.tsx', 'app/layout.jsx', 'src/app/layout.tsx', 'index.html', 'public/index.html', 'src/index.html']) {
    try {
      const t = await fs.readFile(path.join(dir, f), 'utf8');
      const m = t.match(/<title>([^<]{1,120})<\/title>/i) || t.match(/\btitle\s*:\s*(?:\{\s*default\s*:\s*)?["'`]([^"'`]{1,120})["'`]/);
      if (m && !m[1].includes('${')) { hints.title = m[1].trim(); break; }
    } catch {}
  }
  try {
    const pj = JSON.parse(await fs.readFile(path.join(dir, 'package.json'), 'utf8'));
    if (typeof pj.description === 'string' && pj.description) hints.description = pj.description.slice(0, 160);
  } catch {}
  return hints;
}

// muller-shop-next under …/shop/ → "Müller" (spelling borrowed from the README heading)
function heuristicName(dir, hints = {}) {
  const base = path.basename(dir);
  if (!base) return dir; // a container can have been started in /
  const parents = new Set(dir.split(path.sep).slice(-4, -1).map(loose));
  const toks = base.split(/[-_.\s]+/).filter(Boolean);
  let kept = toks.filter((t) => !TECH.has(t.toLowerCase()));
  // drop words the parent folders already say (…/shop/muller-shop-next → muller), but never the first word
  const noParent = kept.filter((t, i) => i === 0 || !parents.has(loose(t)));
  if (noParent.length) kept = noParent;
  if (!kept.length) kept = toks.length ? toks : [base];
  const dict = new Map();
  for (const w of `${hints.readme || ''} ${hints.title || ''}`.split(/[^\p{L}\p{N}]+/u)) {
    // prefer a spelling that carries information (Müller over mueller, ACME over acme)
    const k = loose(w);
    if (w && (!dict.has(k) || (dict.get(k) === dict.get(k).toLowerCase() && w !== w.toLowerCase()))) dict.set(k, w);
  }
  const cap = (t) => (ACRONYM.has(t.toLowerCase()) ? t.toUpperCase() : t === t.toLowerCase() ? t[0].toUpperCase() + t.slice(1) : t);
  return kept.map((t) => cap(dict.get(loose(t)) || t)).join(' ');
}

// Fill r.display right away (alias → learned name → rule-based guess). Projects that have no
// learned name yet are handed to a detached `fiindz --learn-names` so the model never adds wait time.
async function nameRows(rows, ctx) {
  const unnamed = new Set();
  const guesses = new Map();
  for (const r of rows) {
    if (!r.path || !r.isProject) {
      r.display = r.container || (r.procName ? r.procName : r.path ? path.basename(r.path) || r.path : 'unknown');
      continue;
    }
    const alias = ctx.cfg.aliases[r.path];
    if (alias) { r.display = alias; continue; }
    const cached = ctx.names[r.path];
    if (cached?.name) { r.display = cached.name; continue; }
    if (!guesses.has(r.path)) guesses.set(r.path, heuristicName(r.path, await titleHints(r.path)));
    r.display = guesses.get(r.path);
    unnamed.add(r.path);
  }
  if (unnamed.size && ctx.ai.enabled && ctx.ai.writes) {
    try { spawn(process.execPath, [SELF, '--learn-names', '--quiet', ...[...unnamed].slice(0, 12)], { detached: true, windowsHide: true, stdio: 'ignore' }).unref(); } catch {}
  }
}

async function learnNames(paths, ctx) {
  if (!ctx.ai.enabled || !ctx.ai.writes || !paths.length) return;
  const list = await Promise.all(paths.map(async (dir) => {
    const hints = await titleHints(dir);
    return { dir, hints, suggested: heuristicName(dir, hints), pkg: (await ctx.entry(dir))?.name || null };
  }));
  const input = list.map((p, i) => ({
    id: String(i), folder: path.basename(p.dir), parent_folders: p.dir.split(path.sep).slice(-4, -1),
    package_name: p.pkg, readme_heading: p.hints.readme || null, page_title: p.hints.title || null,
    description: p.hints.description || null, suggested: p.suggested,
  }));
  const out = await askAI(ctx.ai, 'name_projects', NAME_SCHEMA, NAME_INSTRUCTIONS, JSON.stringify({ projects: input }));
  if (!out?.names?.length) return;
  const names = readJSON(NAMES_FILE, {}); // re-read: another fiindz may have written meanwhile
  for (const n of out.names) {
    const item = list[Number(n.id)];
    const name = String(n.name || '').trim().slice(0, 40);
    if (item && name) names[item.dir] = { name, model: ctx.ai.model, at: new Date().toISOString() };
  }
  writeJSONAtomic(NAMES_FILE, names);
}

// ───────────────────────── context ─────────────────────────

function makeCtx(cfg) {
  let idx = null, loading = null, byPath = null, liveCache = { at: 0, rows: null };
  const ctx = {
    cfg,
    ai: aiSettings(cfg),
    names: readJSON(NAMES_FILE, {}),
    async index() {
      if (idx) return idx;
      loading ||= (async () => {
        const j = readJSON(INDEX_FILE, null);
        if (j?.version === INDEX_VERSION && Array.isArray(j.entries)) {
          if (Date.now() - j.builtAt > INDEX_MAX_AGE) refreshInBackground();
          return j;
        }
        return buildIndex(cfg);
      })();
      idx = await loading;
      byPath = null;
      return idx;
    },
    hasIndex: () => !!idx || existsSync(INDEX_FILE),
    age: () => (idx ? Date.now() - idx.builtAt : Infinity),
    async rebuild(quiet = false) { idx = await buildIndex(cfg, quiet); loading = Promise.resolve(idx); byPath = null; return idx; },
    async entry(p) {
      const i = await ctx.index();
      byPath ||= new Map(i.entries.map((e) => [e.path, e]));
      return byPath.get(p) || null;
    },
    async live() {
      if (liveCache.rows && Date.now() - liveCache.at < 3000) return liveCache.rows;
      liveCache = { at: Date.now(), rows: await liveAll() };
      return liveCache.rows;
    },
  };
  return ctx;
}

// ───────────────────────── resolvers ─────────────────────────

const there = (r) => existsSync(r.path); // it can have been moved or deleted since the index was made

async function resolvePort(port, ctx) {
  const [live] = await Promise.all([liveForPort(port), ctx.index()]);
  let idx = await ctx.index();
  let stat = staticForPort(idx, port).filter(there);
  if (!live.length && !stat.some((s) => s.best.weight >= STRONG) && ctx.age() > INDEX_RETRY_AGE) {
    status(`:${port} is not in the index yet; re-scanning …`);
    idx = await ctx.rebuild();
    stat = staticForPort(idx, port).filter(there);
  }
  const rows = [];
  const seen = new Set();
  for (const l of live) {
    const e = l.path ? await ctx.entry(l.path) : null;
    const ev = (e?.ports || []).filter((p) => p.port === port);
    rows.push({ ...(e || {}), ...l, evidence: sortEv(ev), best: sortEv(ev)[0], score: 1000 });
    seen.add(l.path);
  }
  // with something running, only list other projects that are really set up for this port (likely conflicts)
  for (const s of stat) if (!seen.has(s.path) && (!live.length || s.best.weight >= STRONG)) rows.push(s);
  let results = rows.map((r) => ({ ...r, port }));
  if (!live.length && results.length >= 2 && results[0].best?.weight >= STRONG && results[0].score - results[1].score < 10) {
    results = await aiRerank(`localhost:${port}`, results, ctx);
  }
  return results;
}

async function resolveQuery(q, ctx) {
  const idx = await ctx.index(), known = searchIndex(idx, q, ctx.names);
  let res = known.filter(there);
  if (known.length && !res.length && ctx.age() > INDEX_RETRY_AGE) { status('it is not where it was; re-scanning …'); res = searchIndex(await ctx.rebuild(), q, ctx.names).filter(there); }
  if (!res.length) res = typoSearch(await ctx.index(), q).filter(there);
  const live = await ctx.live();
  const liveBy = new Map();
  for (const l of live) if (l.path && l.port < 49152) { if (!liveBy.has(l.path)) liveBy.set(l.path, []); liveBy.get(l.path).push(l); }
  for (const r of res) {
    const l = liveBy.get(r.path)?.[0];
    if (l) { Object.assign(r, { live: true, port: l.port, pid: l.pid, proc: l.proc }); r.score += 25; }
    else { r.port = r.evidence?.[0]?.port; r.best = r.evidence?.[0]; }
  }
  res.sort((a, b) => b.score - a.score || a.path.length - b.path.length);
  // ask the model only when the exact ranking is unsure: a description-like query, a typo match,
  // or two different (non-copy) projects scoring about the same
  const words = tokens(q).length;
  const originals = res.filter((r) => !isCopy(r.path));
  const close = originals.length >= 2 && originals[1].score >= originals[0].score * 0.85 && !originals[0].live;
  if (res.length >= 2 && (words >= 4 || res[0].typo || close)) res = await aiRerank(q, res, ctx);
  return res;
}

async function resolvePathInput(input, ctx) {
  const abs = fullPath(input);
  if (!existsSync(abs)) return [];
  const root = findRoot(abs) || abs, itself = real(root); // what runs there says where it really is, also behind a link
  const e = (await ctx.entry(root)) || (await scanDir(root));
  const base = { ...e, path: root, isProject: !!findRoot(abs) || e.kinds?.length > 0 };
  const live = (await ctx.live()).filter((l) => l.path === root || l.path === itself).map((l) => ({ ...l, path: root }));
  const rows = [];
  const seen = new Set();
  for (const l of live) {
    if (seen.has(l.port)) continue;
    seen.add(l.port);
    const ev = sortEv((e.ports || []).filter((p) => p.port === l.port));
    rows.push({ ...base, ...l, evidence: ev, best: ev[0], score: 1000 });
  }
  for (const ev of sortEv(e.ports)) {
    if (seen.has(ev.port)) continue;
    seen.add(ev.port);
    rows.push({ ...base, port: ev.port, evidence: sortEv(e.ports.filter((p) => p.port === ev.port)), best: ev, score: ev.weight });
  }
  if (!rows.length) rows.push({ ...base, evidence: [], score: 0 });
  return rows;
}

async function resolve(input, ctx) {
  const parsed = parseInput(input);
  if (!parsed) return null;
  let results;
  if (parsed.type === 'port') results = await resolvePort(parsed.port, ctx);
  else if (parsed.type === 'path') results = await resolvePathInput(parsed.path, ctx);
  else results = await resolveQuery(parsed.query, ctx);
  clearStatus();
  return { parsed, results };
}

// ───────────────────────── rendering ─────────────────────────

function noteFor(r) {
  const bits = [];
  if (r.live) bits.push(`running · pid ${r.pid}${r.proc ? ` · ${r.proc}` : ''}`);
  else if (r.best) bits.push(r.best.default ? `${r.best.source} (framework default)` : r.best.source);
  else if (r.isProject) bits.push('no port configured');
  if (r.live && !r.isProject && !r.container) bits.push('not inside a project folder');
  if (r.path && isCopy(r.path)) bits.push('worktree/copy');
  if (r.typo) bits.push('close spelling');
  return bits.join(' · ');
}

// opts.shrink: [[column, minWidth, 'left'?], …] narrowed in that order when the terminal is too
// narrow ('left' keeps the end of the text). Default: only the last column. null = does not fit.
function drawTable(header, rows, style, opts = {}) {
  const n = header.length;
  const widths = header.map((h, c) => Math.max(strWidth(h), ...rows.map((r) => strWidth(r[c]))));
  const termW = process.stdout.columns || 160;
  const total = () => widths.reduce((a, b) => a + b, 0) + n * 3 + 1;
  const shrink = opts.shrink || [[n - 1, 10]];
  const fromLeft = new Set(shrink.filter((s) => s[2] === 'left').map((s) => s[0]));
  for (const [c, min] of shrink) if (total() > termW) widths[c] = Math.max(Math.min(min, widths[c]), widths[c] - (total() - termW));
  if (total() > termW) return null;
  const pad = (t, w) => t + ' '.repeat(Math.max(0, w - strWidth(t)));
  const rule = (l, m, r) => dim(l + widths.map((w) => '─'.repeat(w + 2)).join(m) + r);
  const bar = dim('│');
  const line = (cells, ri) => bar + cells.map((t, c) => {
    const tt = fromLeft.has(c) ? truncateLeft(t, widths[c]) : truncate(t, widths[c]);
    return ` ${pad(ri < 0 ? dim(tt) : style(ri, c, tt), widths[c])} `;
  }).join(bar) + bar;
  return [rule('┌', '┬', '┐'), line(header, -1), rule('├', '┼', '┤'), ...rows.map((r, i) => line(r, i)), rule('└', '┴', '┘')].join('\n');
}

function render(results, opts = {}) {
  const shown = opts.all ? results : results.slice(0, MAX_ROWS);
  const rows = shown.map((r) => [
    r.live ? '●' : '○',
    r.display || '?',
    `${r.path || '—'}${r.port ? ` (:${r.port})` : ''}`,
    noteFor(r),
  ]);
  const style = (ri, c, t) => {
    const r = shown[ri];
    if (c === 0) return r.live ? green(t) : dim(t);
    if (c === 1) return bold(t);
    if (c === 2) return ri === 0 ? cyan(t) : t;
    return dim(t);
  };
  let out = drawTable(['', 'Project', 'Path', 'Found via'], rows, style);
  if (out === null) {
    out = shown.map((r, i) => `${style(i, 0, rows[i][0])} ${bold(rows[i][1])}${r.port ? dim(`  :${r.port}`) : ''}\n  ${i === 0 ? cyan(r.path || '—') : r.path || '—'}\n  ${dim(rows[i][3])}`).join('\n');
  }
  if (opts.why) out += evidenceLines(shown);
  if (shown[0]?.ai) out += `\n${dim(`AI tie-break · top pick ${Math.round(shown[0].ai.confidence * 100)}%${shown[0].ai.reason ? ` · ${shown[0].ai.reason}` : ''}`)}`;
  if (results.length > shown.length) out += `\n${dim(`+${results.length - shown.length} more; add --all to see them`)}`;
  return out;
}

function evidenceLines(rows) {
  const lines = [];
  for (const r of rows) {
    if (!r.evidence?.length) continue;
    lines.push(`${bold(r.display || r.path)} ${dim(r.path || '')}`);
    for (const e of r.evidence.slice(0, 6)) lines.push(dim(`  :${e.port}  ${e.source}${e.default ? ' (framework default)' : ''}  ${truncate(e.detail, 90)}`));
  }
  return lines.length ? `\n${lines.join('\n')}` : '';
}

// --ls / --dev: one numbered row per listening port. The numbers are what --kill takes.
function runningTable(rows) {
  const cells = rows.map((r) => [`#${r.n}`, `:${r.port}`, r.display || '—', r.path ? tilde(r.path) : '—', String(r.pid ?? '—'), r.proc || '']);
  const style = (ri, c, t) => {
    const r = rows[ri];
    if (c === 0) return bold(t);
    if (c === 1) return green(t);
    if (c === 2) return r.isProject ? bold(t) : dim(t);
    if (c === 3) return r.isProject ? t : dim(t);
    return dim(t);
  };
  const out = drawTable(['#', 'Port', 'Project', 'Path', 'PID', 'Process'], cells, style, { shrink: [[5, 14], [3, 24, 'left'], [2, 10]] });
  if (out !== null) return out;
  return rows.map((r, i) => `${bold(cells[i][0])} ${green(cells[i][1])} ${style(i, 2, cells[i][2])}\n   ${style(i, 3, cells[i][3])}\n   ${dim(`pid ${cells[i][4]} · ${cells[i][5]}`)}`).join('\n');
}

// "open: fiindz -o 1,3 · kill: fiindz -k 1,3" built from the list's own numbers.
// fish and bash read an unquoted # as a comment.
let kept = true;
function killHint(nums) {
  if (!nums.length || !kept) return '';
  const pick = nums.slice(0, 2).join(',');
  return `open: fiindz -o ${pick} · kill: fiindz -k ${pick}  (with #, quote it: '${nums.slice(0, 2).map((n) => `#${n}`).join(',')}')`;
}

// The last numbered list, so `fiindz -k 2,5` / `fiindz -o 2,5` mean the #2 and #5 you just saw: the last one of the same shell, or else the
// last of all, because a script or an agent starts a new shell for every command. A shell is its number and when it began: the next one gets
// the number of one that has ended, on Windows within seconds.
let shell;
const whose = () => (shell ||= (WINDOWS ? win.shellAbove() : LINUX ? Promise.resolve(startOf(process.ppid)) : sh('ps', ['-o', 'lstart=', '-p', String(process.ppid)])).then((began) => (String(began).trim() ? `${WINDOWS ? '' : `${process.ppid} `}${String(began).trim()}` : ''), () => ''));
async function saveList(cmd, rows) {
  const me = await whose();
  const data = {
    at: Date.now(), cmd,
    rows: rows.map((r) => ({
      n: r.n, display: r.display || null, path: r.path || null,
      live: (r.liveList || (r.live ? [r] : [])).map((l) => ({ pid: l.pid, port: l.port, container: l.container || null })),
    })),
  };
  try {
    alone(LAST_LIST_FILE, () => {
      const before = Object.entries(readJSON(LAST_LIST_FILE, null)?.shells || {}).filter(([s]) => s !== me).sort(([, a], [, b]) => b.at - a.at).slice(0, 19);
      writeJSONAtomic(LAST_LIST_FILE, JSON.stringify({ ...data, shells: { ...Object.fromEntries(before), ...(me && { [me]: data }) } }));
    });
  } catch (e) { kept = false; warn(`this list cannot be kept (${e.code || e.message}), so its numbers are none for -k and -o`); }
}
async function loadList() { const me = await whose(), j = readJSON(LAST_LIST_FILE, null), own = (me && j?.shells?.[me]) || j; return own && Array.isArray(own.rows) ? own : null; }

function emptyMessage(parsed, ctx) {
  const where = (ctx.cfg.roots || ['~']).join(', ');
  if (parsed.type === 'port') {
    return `${yellow('nothing found')} for :${parsed.port}. No process is listening on it and no project under ${where} sets it.\n` +
      dim('  try: fiindz --reindex   ·   add folders to "roots" in ' + (WINDOWS ? tilde(CONFIG_FILE) : '~/.config/fiindz/config.json'));
  }
  if (parsed.type === 'path') return `${yellow('no such folder')}: ${tilde(fullPath(parsed.path))}`;
  return `${yellow('no project matches')} "${parsed.raw}".` + (ctx.ai.enabled ? '' : dim('  (fiindz --ai on lets a model read looser descriptions)'));
}

// PowerShell and cmd read what a program gives them, as in cd (fiindz --path 3000), in the letters of their console, which is
// seldom UTF-8. Git Bash does read UTF-8.
async function printPaths(lines) {
  const bytes = WINDOWS && !process.stdout.isTTY && !process.env.MSYSTEM && /[^\x00-\x7f]/.test(lines.join()) && await win.encoded(lines).catch(() => null);
  if (bytes) process.stdout.write(bytes); else for (const l of lines) process.stdout.write(`${process.stdout.isTTY ? shown(l) : l}\n`); // for a program exactly as it is called
}
const toJSON = (r) => ({
  name: r.display || null, path: r.path || null, port: r.port ?? null, running: !!r.live, pid: r.pid ?? null,
  process: r.proc || null, evidence: (r.evidence || []).map(({ port, source, detail, default: d }) => ({ port, source, detail, frameworkDefault: !!d })),
  ai: r.ai || null,
});

// ───────────────────────── commands ─────────────────────────

async function runOnce(input, ctx, opts = flags) {
  const out = await resolve(input, ctx);
  if (!out) { if (opts.json) console.log('[]'); return false; }
  const { parsed, results } = out;
  await nameRows(results.slice(0, opts.all ? results.length : MAX_ROWS), ctx);
  if (opts.json) console.log(JSON.stringify(results.map(toJSON), null, 2));
  else if (opts.pathOnly) { if (results[0]?.path) await printPaths([results[0].path]); }
  else console.log(results.length ? render(results, opts) : emptyMessage(parsed, ctx));
  return results.length > 0;
}

async function runLs(ctx, opts = flags) {
  status('looking at listening ports …');
  const rows = (await ctx.live()).filter((r) => opts.all || (r.isProject && r.port < 49152));
  await Promise.all([...new Set(rows.map((r) => r.path).filter(Boolean))].map((p) => ctx.entry(p)));
  for (const r of rows) {
    const e = r.path ? await ctx.entry(r.path) : null;
    if (e) { r.name = e.name; r.evidence = sortEv(e.ports.filter((p) => p.port === r.port)); }
  }
  clearStatus();
  await nameRows(rows, ctx);
  rows.forEach((r, i) => { r.n = i + 1; });
  await saveList('fiindz --ls', rows);
  if (opts.json) return console.log(JSON.stringify(rows.map((r) => ({ n: r.n, ...toJSON(r) })), null, 2));
  if (!rows.length) return console.log(dim(opts.all ? 'nothing is listening on TCP.' : 'no dev servers running inside a project folder. (--all shows every listener)'));
  let out = runningTable(rows);
  if (opts.why) out += evidenceLines(rows);
  out += `\n${fitted(dim(`${rows.length} running · ${killHint(rows.map((r) => r.n))}`))}`;
  console.log(out);
}

// --dev: every listener in a port range (default 3000-9999), sorted by port, with its codebase path.
async function runDev(ctx, opts = flags) {
  const { lo, hi } = opts.dev;
  if (opts.badDev) { console.error(`fiindz: --dev expects a range like 3000-9999, got "${opts.badDev}"`); process.exitCode = 2; return; }
  status(`looking at listening ports ${lo}-${hi} …`);
  const rows = (await ctx.live())
    .filter((r) => r.port >= lo && r.port <= hi && (opts.all || r.isProject))
    .sort((a, b) => a.port - b.port || a.pid - b.pid);
  for (const r of rows) {
    const e = r.path && r.isProject ? await ctx.entry(r.path) : null;
    if (e) { r.name = e.name; r.evidence = sortEv(e.ports.filter((p) => p.port === r.port)); }
  }
  clearStatus();
  await nameRows(rows, ctx);
  if (opts.pathOnly) return printPaths(rows.filter((r) => r.isProject && r.path).map((r) => `${r.port}\t${r.path}`));
  rows.forEach((r, i) => { r.n = i + 1; });
  await saveList(`fiindz --dev ${lo}-${hi}`, rows);
  if (opts.json) return console.log(JSON.stringify(rows.map((r) => ({ n: r.n, ...toJSON(r), isProject: !!r.isProject })), null, 2));
  if (!rows.length) return console.log(dim(`no dev servers listening on ${lo}-${hi}.${opts.all ? '' : ' (--all also shows listeners outside any project)'}`));
  let out = runningTable(rows);
  const projects = new Set(rows.filter((r) => r.isProject).map((r) => r.path)).size;
  out += `\n${fitted(dim(`${rows.length} listening port${rows.length === 1 ? '' : 's'} on ${lo}-${hi} · ${projects} codebase${projects === 1 ? '' : 's'}${opts.all ? '' : ' · --all adds non-project listeners'} · ${killHint(rows.map((r) => r.n))}`))}`;
  console.log(out);
}

// ───────────────────────── --kill ─────────────────────────

// "1,3"  "#1,#3"  "#1, #3"  "2-4"  ":3000" → [{type:'n', n}, {type:'port', port}]
function parseSelection(spec) {
  const items = [];
  for (const tok of String(spec || '').replace(WINDOWS ? /'/g : /(?!)/, '').split(/[\s,]+/).filter(Boolean)) {
    let m;
    if ((m = tok.match(/^#?(\d+)$/))) items.push({ type: 'n', n: Number(m[1]) });
    else if ((m = tok.match(/^#?(\d+)-#?(\d+)$/))) {
      const a = Number(m[1]), b = Number(m[2]);
      if (b < a || b - a > 500) return { error: `cannot read the range "${tok}"` };
      for (let k = a; k <= b; k++) items.push({ type: 'n', n: k });
    } else if ((m = tok.match(/^:(\d{1,5})$/)) && Number(m[1]) > 0 && Number(m[1]) < 65536) items.push({ type: 'port', port: Number(m[1]) });
    else return { error: `cannot read "${tok}": give list numbers like 1,3 (or '#1,#3'), a range like 2-4, or ports like :3000` };
  }
  return { items };
}

async function procTable() {
  if (LINUX) return processes();
  if (WINDOWS) return win.processes();
  const out = await sh('ps', ['-A', '-o', 'pid=,ppid=,uid=,command=']);
  const m = new Map();
  for (const l of out.split('\n')) {
    const x = l.match(/^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/);
    if (x) m.set(Number(x[1]), { pid: Number(x[1]), ppid: Number(x[2]), uid: Number(x[3]), cmd: x[4].trim() });
  }
  return m;
}
const number = (pid) => Number(String(pid).split(':').pop()); // in WSL a process is called Ubuntu:1234
function ancestorsOf(pid, procs) {
  const s = new Set([pid]);
  for (let p = procs.get(pid); p && number(p.ppid) > 1 && !s.has(p.ppid); p = procs.get(p.ppid)) s.add(p.ppid);
  return s;
}

const exeName = (cmd) => (WINDOWS ? win.bare(win.argsOf(cmd)[0]) : path.basename(String(cmd).split(/\s+/)[0] || '').replace(/^-/, ''));
const LAUNCHER = /^(node|nodejs|npm|npx|pnpm|pnpx|yarn|bun|bunx|deno|tsx|ts-node|nodemon|vite|next|next-server|wrangler|workerd|esbuild|turbo|concurrently|python[\d.]*|uv|uvicorn|gunicorn|flask|ruby|rails|puma|air)$/i;
const SHELL_RUN = WINDOWS ? [/^(sh|bash|dash|zsh|cmd)$/i, /\s[-/]c\s/i] : [/^(sh|bash|dash|zsh)$/, /\s-c\s/]; // a shell that was started for one command
// What starts servers without being a part of them: a coding agent, an editor, a notebook, what keeps other programs running. Many are scripts of
// node or python themselves. Their names count as the name of a program, a script or a package, not somewhere in a path: a project may be called claude-notes.
const AGENT = /^(?:claude|codex|cursor|copilot|gemini|qwen|grok|kimi|aider|amp|cline|kilo(?:code)?|opencode|openclaw|crush|goose|droid|auggie|junie|kiro|windsurf|openhands|interpreter|vscode|code|electron|jupyter\w*|ipykernel\w*|ipython|supervisord|pm2)(?:[-_](?:cli|code|agent|server|launcher|lab|notebook|chat|tunnel))?(?:-?\d[\d.]*)?$/i;
const EDITOR = /\/\.?(?:vscode|cursor|windsurf|kiro|code)-server(?:-[\w.]+)?\/|\/(?:cursor-agent|claude-code|gemini-cli|codex-cli|qwen-code|copilot-cli|kiro-cli)\/|\/(?:Cursor|Windsurf|Kiro|Claude|Codex|Zed|VSCodium|Electron|Visual Studio Code[^/]*)\.app\/|\/(?:cursor|windsurf|kiro|Microsoft VS Code[^/]*)\/resources\/app\//i;
function agentish(cmd) {
  const words = (WINDOWS ? win.argsOf(cmd) : String(cmd).split(/\s+/)).filter((w) => !w.startsWith('-')).slice(0, 4).map(slashes);
  const names = (w) => [w.split('/').pop().replace(/\.(?:exe|cmd|[cm]?js|ts|py)$/i, ''), ...[...w.matchAll(/(?:node_modules|site-packages)\/(?:@[^/]+\/)?([^/]+)/g)].map((m) => m[1])];
  return EDITOR.test(words.slice(0, 2).join(' ')) || words.some((w) => names(w).some((n) => AGENT.test(n)));
}

// A dev server is a small tree (npm run dev → node next dev → next-server). Stopping only the
// listener leaves npm behind, so climb from it through launcher parents and take that whole
// subtree. Never climb into a shell, launchd, a coding agent, another user, or fiindz's own ancestors.
function serverTree(pid, procs, mine) {
  let top = procs.get(pid);
  if (!top) return { top: null, pids: [pid] };
  const climbable = (p, from) => p && number(p.pid) > 1 && !mine.has(p.pid) && p.uid === from.uid && LAUNCHER.test(exeName(p.cmd)) && !agentish(p.cmd);
  for (;;) {
    const parent = procs.get(top.ppid);
    if (climbable(parent, top)) { top = parent; continue; }
    // npm runs a script with && in it through `sh -c "…"` (on Windows every script, through `cmd /d /s /c …`): step over that
    // shell, only when a launcher started it
    const grand = parent && procs.get(parent.ppid);
    if (parent && SHELL_RUN[0].test(exeName(parent.cmd)) && SHELL_RUN[1].test(parent.cmd) && !mine.has(parent.pid) && climbable(grand, top)) { top = grand; continue; }
    break;
  }
  const kids = new Map();
  for (const p of procs.values()) { if (!kids.has(p.ppid)) kids.set(p.ppid, []); kids.get(p.ppid).push(p.pid); }
  const pids = [];
  const seen = new Set();
  const stack = [top.pid];
  while (stack.length) {
    const p = stack.pop();
    if (seen.has(p) || mine.has(p)) continue;
    seen.add(p);
    pids.push(p);
    stack.push(...(kids.get(p) || []));
  }
  return { top, pids };
}

async function stillAlive(pids) {
  if (!pids.length) return new Set();
  if (LINUX) return new Set([...processes(pids).values()].filter((p) => p.state !== 'Z').map((p) => p.pid));
  if (WINDOWS) return win.alive(pids);
  const out = await sh('ps', ['-o', 'pid=,stat=', '-p', pids.join(',')]);
  const s = new Set();
  for (const l of out.split('\n')) { const m = l.match(/^\s*(\d+)\s+(\S+)/); if (m && !m[2].startsWith('Z')) s.add(Number(m[1])); }
  return s;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function askLine(q) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    let done = false;
    const finish = (a) => { if (!done) { done = true; rl.close(); resolve(a); } };
    rl.question(q, finish);
    rl.on('SIGINT', () => { process.stdout.write('\n'); finish(''); });
    rl.on('close', () => finish(''));
  });
}

function fail(msg) { console.error(`fiindz: ${msg}`); process.exitCode = 2; }

async function runKill(ctx, spec, opts = flags, ask = askLine) {
  const tty = !!process.stdin.isTTY && !!process.stdout.isTTY;
  let sel = parseSelection(spec);
  if (sel.error) return fail(sel.error);
  if (!sel.items.length) {
    if (!tty || opts.json) return fail(`--kill needs list numbers, e.g. fiindz --kill 1,3 (in fish and bash an unquoted # starts a comment: write 1,3 or '#1,#3')`);
    if (!opts.interactive) console.log(dim(`nothing came after --kill. If you typed #1,#3, the shell read it as a comment: write fiindz -k 1,3 or fiindz -k '#1,#3'.`));
    await runLs(ctx, { ...opts, json: false });
    if (!(await loadList())?.rows.length) return;
    sel = parseSelection(await ask(`${bold('kill which?')} ${dim('e.g. 1,3 · enter cancels')} › `));
    if (sel.error) return fail(sel.error);
    if (!sel.items.length) return console.log(dim('nothing stopped.'));
  }

  const list = await loadList();
  status('checking what is still running …');
  const live = await liveAll();
  const targets = [];
  const notes = [];
  for (const it of sel.items) {
    if (it.type === 'port') {
      const hits = live.filter((l) => l.port === it.port);
      if (!hits.length) notes.push(`:${it.port}: nothing is listening`);
      for (const h of hits) targets.push({ ...h, n: null });
      continue;
    }
    if (!list) { notes.push(`#${it.n}: there is no numbered list yet; run fiindz --ls first`); continue; }
    const row = list.rows.find((r) => r.n === it.n);
    if (!row) { notes.push(`#${it.n} is not in the last list (${list.cmd}: #1-#${list.rows.length})`); continue; }
    const label = row.display || (row.path ? tilde(row.path) : '');
    if (!row.live.length) { notes.push(`#${row.n} ${label} is not running`); continue; }
    for (const l of row.live) {
      // the list may be minutes old: only stop what still matches it
      const now = live.find((x) => (l.container ? x.container === l.container : x.pid === l.pid) && x.port === l.port);
      if (now) { targets.push({ ...now, n: row.n, display: row.display }); continue; }
      const other = live.find((x) => x.port === l.port);
      notes.push(other ? `#${row.n} :${l.port} is now served by pid ${other.pid}, not ${l.pid}; list again with fiindz --ls` : `#${row.n} :${l.port} ${label} has already stopped`);
    }
  }
  clearStatus();
  for (const n of notes) warn(n);

  // one entry per process or container (a server can listen on several ports)
  const byKey = new Map();
  for (const t of targets) {
    const k = t.container ? `c:${t.container}` : `p:${t.pid}`;
    const prev = byKey.get(k);
    if (prev) { if (!prev.ports.includes(t.port)) prev.ports.push(t.port); prev.n ??= t.n; } else byKey.set(k, { ...t, ports: [t.port] });
  }
  const plan = [...byKey.values()];
  await nameRows(plan.filter((t) => !t.display), ctx);
  const nothing = () => { if (opts.json) console.log('[]'); process.exitCode = 1; };
  if (!plan.length) return nothing();

  const procs = await procTable();
  const mine = ancestorsOf(process.pid, procs);
  const owner = new Map(); // pid → plan entry, so two picks from one tree stop it once
  for (const t of plan) {
    if (t.container) { t.how = `docker stop ${t.container}`; t.pids = []; continue; }
    if (mine.has(t.pid)) { t.skip = 'it is fiindz itself or the shell running it'; continue; }
    const tree = serverTree(t.pid, procs, mine);
    const first = owner.get(t.pid);
    if (first) { first.ports.push(...t.ports.filter((p) => !first.ports.includes(p))); t.merged = true; continue; }
    t.pids = tree.pids.filter((p) => !owner.has(p));
    for (const p of t.pids) owner.set(p, t);
    const n = tree.pids.length;
    t.how = `${shortCmd(tree.top?.cmd || '') || `pid ${t.pid}`}${n > 1 ? ` · ${n} processes` : ''}`;
  }
  for (let i = plan.length - 1; i >= 0; i--) if (plan[i].merged) plan.splice(i, 1);
  for (const t of plan) {
    // other ports that go down with this tree: say so before asking
    const extra = [...new Set(live.filter((l) => owner.get(l.pid) === t && !t.ports.includes(l.port)).map((l) => `:${l.port}`))];
    if (extra.length) t.how += ` · also stops ${extra.join(' ')}`;
  }
  for (const t of plan) if (t.skip) warn(`:${t.ports.join(',:')} skipped: ${t.skip}`);
  const act = plan.filter((t) => !t.skip);
  if (!act.length) return nothing();

  if (!opts.json) {
    if (list && act.some((t) => t.n)) console.log(dim(`from the list of ${list.cmd}, ${ago(Date.now() - list.at)}`));
    const cells = act.map((t) => [t.n ? `#${t.n}` : '', t.ports.map((p) => `:${p}`).join(' '), t.display || '—', t.path ? tilde(t.path) : '—', t.how]);
    const style = (ri, c, tx) => (c === 0 ? bold(tx) : c === 1 ? green(tx) : c === 2 ? bold(tx) : c === 4 ? dim(tx) : tx);
    console.log(drawTable(['#', 'Port', 'Project', 'Path', 'Stops'], cells, style, { shrink: [[4, 16], [3, 20, 'left'], [2, 10]] }) ??
      cells.map((c) => `${bold(c[0])} ${green(c[1])} ${bold(c[2])}\n   ${c[3]}\n   ${dim(c[4])}`).join('\n'));
  }
  if (!opts.yes) {
    if (!tty) return fail('add --yes to stop without the prompt');
    const a = await ask(`stop ${act.length === 1 ? 'it' : `these ${act.length}`}? ${dim('[y/N]')} `);
    if (!/^y(es)?$/i.test(a.trim())) return console.log(dim('nothing stopped.'));
    // The question can have stood there for hours: what is another process by now, or has given up its port, is left alone.
    const now = await procTable(), ports = await liveAll(), taken = new Set();
    for (const t of act) {
      if (t.container) continue;
      const same = now.get(t.pid)?.cmd === procs.get(t.pid)?.cmd && ports.some((l) => l.pid === t.pid && t.ports.includes(l.port));
      if (!same) { t.error = ports.some((l) => t.ports.includes(l.port)) ? 'is another process by now; list again with fiindz --ls' : 'has stopped meanwhile'; t.pids = []; continue; }
      t.pids = serverTree(t.pid, now, mine).pids.filter((p) => !taken.has(p));
      for (const p of t.pids) taken.add(p);
    }
  }

  for (const t of act) {
    if (t.error) continue;
    if (t.container) {
      try { await execFileP((WINDOWS && win.onPath('docker')) || 'docker', ['stop', t.container], { timeout: 60000 }); }
      catch (e) { t.error = String(e.stderr || e.message).trim().split('\n')[0]; }
      continue;
    }
    if (WINDOWS) { const [no] = await win.end(t.pids); if (no) t.error = `Windows does not let you stop pid ${no}; it needs a terminal opened as administrator`; continue; }
    for (const p of [...t.pids].reverse()) {
      try { process.kill(p, 'SIGTERM'); } catch (e) { if (e.code === 'EPERM') t.error = `no permission to stop pid ${p}`; }
    }
  }
  status('waiting for them to exit …');
  const all = act.flatMap((t) => t.pids);
  let alive = await stillAlive(all);
  for (const end = Date.now() + 5000; alive.size && Date.now() < end;) { await sleep(200); alive = await stillAlive(all); }
  if (alive.size && opts.force) {
    if (WINDOWS) await win.end([...alive], 'KILL'); else for (const p of alive) { try { process.kill(p, 'SIGKILL'); } catch {} }
    await sleep(600);
    alive = await stillAlive(all);
  }
  const after = await liveAll();
  clearStatus();

  let failed = 0;
  const results = [];
  for (const t of act) {
    const left = t.pids.filter((p) => alive.has(p));
    const up = after.filter((l) => t.ports.includes(l.port));
    const stopped = !t.error && !left.length && !(t.container && up.some((l) => l.container === t.container));
    const back = stopped ? up : [];
    if (!stopped) failed++;
    results.push({ n: t.n, ports: t.ports, name: t.display || null, path: t.path || null, pids: t.pids, stopped, stillRunning: left, error: t.error || null, listeningAgain: back.map((l) => ({ port: l.port, pid: l.pid, process: l.proc || null })) });
    if (opts.json) continue;
    const head = `${t.n ? `#${t.n} ` : ''}${t.ports.map((p) => `:${p}`).join(' ')} ${bold(t.display || tilde(t.path || ''))}`;
    if (stopped) console.log(`${green('✓')} ${head} ${dim(`stopped${t.pids.length > 1 ? ` (${t.pids.length} processes)` : ''}`)}`);
    else if (t.error) console.log(`${yellow('✗')} ${head} ${t.error}`);
    else console.log(`${yellow('✗')} ${head} still running: pid ${left.join(', ')} ${dim(opts.force || (WINDOWS && left.every(Number)) ? '' : `· add --force to send SIGKILL`)}`);
    for (const l of back) console.log(`  ${yellow('!')} :${l.port} is listening again: pid ${l.pid}${l.proc ? ` (${l.proc})` : ''}; something restarted it`);
  }
  if (opts.json) console.log(JSON.stringify(results, null, 2));
  process.exitCode = failed ? 1 : 0;
}

// ───────────────────────── --open ─────────────────────────

// localhost, not 127.0.0.1: local sign-in cookies are set on localhost and shared across its ports.
// Only a server bound to one other address (e.g. a LAN IP) gets that address in its URL.
const LOCAL_BIND = (h) => h === '*' || h === '0.0.0.0' || h === '[::]' || h === '[::1]' || h === 'localhost' || /^127\./.test(h);
function urlFor(l) {
  const hosts = l.hosts || [];
  const host = !hosts.length || hosts.some(LOCAL_BIND) ? 'localhost' : hosts[0];
  return `http://${host}:${l.port}/`;
}

async function openUrls(urls, cfg) {
  if (process.platform === 'darwin') {
    // one `open` call, so the browser puts them in one window as tabs, in this order.
    // "browser" in config.json (e.g. "Google Chrome", "Safari") picks the app; default: the system default browser
    await execFileP('open', cfg.browser ? ['-a', cfg.browser, ...urls] : urls, { timeout: 15000 });
    return;
  }
  if (WINDOWS) return win.open(urls, cfg.browser);
  for (const u of urls) await execFileP(cfg.browser || 'xdg-open', [u], { timeout: 15000 });
}

async function runOpen(ctx, spec, opts = flags, ask = askLine) {
  const tty = !!process.stdin.isTTY && !!process.stdout.isTTY;
  let sel = parseSelection(spec);
  if (sel.error) return fail(sel.error);
  if (!sel.items.length) {
    if (!tty || opts.json) return fail(`--open needs list numbers, e.g. fiindz --open 1,3 (in fish and bash an unquoted # starts a comment: write 1,3 or '#1,#3')`);
    if (!opts.interactive) console.log(dim(`nothing came after --open. If you typed #1,#3, the shell read it as a comment: write fiindz -o 1,3 or fiindz -o '#1,#3'.`));
    await runLs(ctx, { ...opts, json: false });
    if (!(await loadList())?.rows.length) return;
    sel = parseSelection(await ask(`${bold('open which?')} ${dim('e.g. 1,3 · enter cancels')} › `));
    if (sel.error) return fail(sel.error);
    if (!sel.items.length) return console.log(dim('nothing opened.'));
  }

  const list = await loadList();
  status('checking what is running …');
  const live = await liveAll();
  clearStatus();
  const picks = [];
  const notes = [];
  const seen = new Set();
  const add = (l, n, display) => {
    if (seen.has(l.port)) return;
    seen.add(l.port);
    picks.push({ ...l, n, display: display || null, url: urlFor(l) });
  };
  for (const it of sel.items) {
    if (it.type === 'port') {
      const hit = live.find((l) => l.port === it.port);
      if (hit) add(hit, null, null); else notes.push(`:${it.port}: nothing is listening`);
      continue;
    }
    if (!list) { notes.push(`#${it.n}: there is no numbered list yet; run fiindz --ls first`); continue; }
    const row = list.rows.find((r) => r.n === it.n);
    if (!row) { notes.push(`#${it.n} is not in the last list (${list.cmd}: #1-#${list.rows.length})`); continue; }
    const label = row.display || (row.path ? tilde(row.path) : '');
    if (!row.live.length) { notes.push(`#${row.n} ${label} is not running`); continue; }
    for (const l of row.live) {
      // a tab is harmless, so a port that changed hands still opens; it just says so
      const now = live.find((x) => x.port === l.port);
      if (!now) { notes.push(`#${row.n} :${l.port} ${label} has stopped`); continue; }
      const same = l.container ? now.container === l.container : now.pid === l.pid;
      if (!same) notes.push(`#${row.n} :${l.port} is now served by pid ${now.pid}, not ${l.pid}; opening it anyway (fiindz --ls lists again)`);
      add(now, row.n, same ? row.display : null);
    }
  }
  for (const n of notes) warn(n);
  if (!picks.length) { if (opts.json) console.log('[]'); process.exitCode = 1; return; }
  await nameRows(picks.filter((p) => !p.display), ctx);

  let error = null;
  try { await openUrls(picks.map((p) => p.url), ctx.cfg); }
  catch (e) { error = String(e.stderr || e.message).trim().split('\n')[0]; }

  if (opts.json) {
    console.log(JSON.stringify(picks.map((p) => ({ n: p.n, port: p.port, name: p.display || null, path: p.path || null, url: p.url, opened: !error })), null, 2));
  } else {
    if (list && picks.some((p) => p.n)) console.log(dim(`from the list of ${list.cmd}, ${ago(Date.now() - list.at)}`));
    for (const p of picks) console.log(`${error ? yellow('✗') : green('↗')} ${p.n ? `${bold(`#${p.n}`)} ` : ''}${green(`:${p.port}`)} ${bold(p.display || tilde(p.path || ''))}  ${dim(p.url)}`);
  }
  if (error) warn(`could not open the browser: ${error}`);
  process.exitCode = error ? 1 : 0;
}

// ───────────────────────── --active ─────────────────────────

// Folders whose files say nothing about work on a codebase: dependencies, build output, copies.
const ACTIVE_SKIP = ['node_modules', 'vendor', 'worktrees', 'dist', 'build', 'out', 'coverage', '__pycache__', 'venv',
  'site-packages', 'target', 'Pods', 'DerivedData', 'bower_components', 'Library', 'Applications', 'Pictures', 'Movies', 'Music'];
// Data-like folders, skipped unless --all: one scrape or export can touch 40k files in a run.
const ACTIVE_DATA = ['data', 'public', 'images', 'img', 'raw', 'snapshots', 'screenshots', 'media', 'logs', 'cache',
  'tmp', 'temp', 'uploads', 'thumbs', 'thumbnails'];
const NOISE_FILES = new Set(['.DS_Store', ...(WINDOWS ? ['Thumbs.db', 'desktop.ini'] : [])]);

function parsePeriod(spec) {
  if (!spec) return { since: Date.now() - 7 * 86400e3, label: 'the last 7d' };
  let m = spec.match(/^(\d+(?:\.\d+)?)([hdw])$/i);
  if (m) {
    const ms = Number(m[1]) * { h: 3600e3, d: 86400e3, w: 7 * 86400e3 }[m[2].toLowerCase()];
    return ms > 0 ? { since: Date.now() - ms, label: `the last ${m[1]}${m[2].toLowerCase()}` } : null;
  }
  m = spec.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) {
    const t = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
    return Number.isFinite(t) && t < Date.now() ? { since: t, label: `since ${spec}` } : null;
  }
  return null;
}

const pad2 = (n) => String(n).padStart(2, '0');
const dayKey = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
function stamp(ms) {
  const d = new Date(ms);
  const md = `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  return d.getFullYear() === new Date().getFullYear() ? md : `${d.getFullYear()}-${md}`;
}
// ["2026-12-07", "2026-12-08", "2026-12-11"] → "12-07, 08, 11"
function dayList(days) {
  let month = null;
  return days.map((k) => { const [, mo, da] = k.split('-'); const s = mo === month ? da : `${mo}-${da}`; month = mo; return s; }).join(', ');
}

// Files under `dir` modified since `since`: [path, mtimeMs][]. Same parallel walk as the index.
async function recentFiles(dir, since, cfg, withData) {
  const prune = new Set([...ACTIVE_SKIP, ...(withData ? [] : ACTIVE_DATA), ...(cfg.skipDirs || [])]);
  const excluded = new Set((cfg.exclude || []).map(expand));
  const mins = Math.max(1, Math.ceil((Date.now() - since) / 60e3));
  const expr = ['(', '-type', 'd', '(', '-name', '.*'];
  for (const n of prune) expr.push('-o', '-name', n);
  for (const p of excluded) expr.push('-o', '-path', p);
  expr.push(')', ')', '-prune', '-o', '-type', 'f');
  for (const n of NOISE_FILES) expr.push('!', '-name', n);
  expr.push('-mmin', `-${mins}`, '-print0');
  const files = [], jobs = [];
  const walk = async (d, depth) => {
    let ents = [];
    try { ents = await fs.readdir(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const p = path.join(d, e.name);
      if (e.isFile()) { if (!NOISE_FILES.has(e.name)) files.push(p); }
      else if (e.isDirectory() && !e.name.startsWith('.') && !prune.has(e.name) && !excluded.has(p)) {
        if (depth > 1) await walk(p, depth - 1); else jobs.push(p);
      }
    }
  };
  await walk(dir, WINDOWS ? Infinity : 2);
  const outs = await pMap(jobs, 12, (j) => sh('find', [j, ...expr]));
  for (const o of outs) for (const f of o.split('\0')) if (f) files.push(f);
  const stats = await pMap(files, 64, async (f) => {
    try { const st = await fs.lstat(f); return st.isFile() && st.mtimeMs >= since ? [f, st.mtimeMs] : null; } catch { return null; }
  });
  return stats.filter(Boolean);
}

// git reset / checkout / stash / pull rewrite files and give them that moment's mtime. Such a burst
// is not work on the code, so it is set aside (the reflog says when it happened).
async function gitRewriteEvents(dirs, since) {
  const tops = new Set();
  await pMap([...dirs], 8, async (d) => { const t = (await sh('git', ['-C', d, 'rev-parse', '--show-toplevel'])).trim(); if (t) tops.add(WINDOWS ? win.exact(path.resolve(t)) : t); });
  const events = [];
  await pMap([...tops], 8, async (top) => {
    const out = await sh('git', ['-c', 'log.showSignature=false', '-C', top, 'reflog', '--date=unix', '--format=%gd|%gs', '-n', '300']); // to check one would run the program that this project names for it
    for (const l of out.split('\n')) {
      const m = l.match(/@\{(\d+)\}\|((?:reset|checkout|merge|pull|rebase|cherry-pick|revert)\b.*)$/);
      if (m && Number(m[1]) * 1000 >= since - 120e3) events.push({ top, at: Number(m[1]) * 1000, what: m[2].slice(0, 50), files: 0 });
    }
  });
  return events;
}

async function runActive(ctx, opts = flags, args = positional) {
  let spec = opts.active || '';
  const dirs = [];
  for (const a of args) { if (!spec && PERIOD_WORD.test(a)) spec = a; else dirs.push(a); }
  const period = parsePeriod(spec);
  if (!period) return fail(`--active takes a period like 36h, 10d, 2w or a start date like 2026-12-04, not "${spec}"`);
  if (dirs.length > 1) return fail(`--active takes one folder, got ${dirs.length}: ${dirs.join(' ')}`);
  let scanDir;
  try { scanDir = WINDOWS ? fullPath(dirs[0] || '.') : await fs.realpath(path.resolve(expand(dirs[0] || '.'))); if (WINDOWS) await fs.access(scanDir); }
  catch {
    if (/^\d/.test(dirs[0])) return fail(`--active takes a period like 36h, 10d, 2w or a start date like 2026-12-04, not "${dirs[0]}"`);
    return fail(`no such folder: ${dirs[0]}`);
  }
  if (!statSync(scanDir).isDirectory()) return fail(`not a folder: ${dirs[0]}`);

  status(`scanning ${tilde(scanDir)} for files changed in ${period.label} …`);
  const [files, live] = await Promise.all([recentFiles(scanDir, period.since, ctx.cfg, opts.all), ctx.live()]);

  const rootCache = new Map();
  const rootOf = (dir) => {
    if (rootCache.has(dir)) return rootCache.get(dir);
    let r = null;
    if (!atTop(dir) && dir !== HOME) {
      if (ROOT_MARKERS.some((m) => existsSync(path.join(dir, m)))) r = dir;
      else { const up = path.dirname(dir); if (up !== dir) r = rootOf(up); }
    }
    rootCache.set(dir, r);
    return r;
  };
  // a folder that is itself a project counts as one; a monorepo top (only .git) is split by folder
  const scanIsProject = ROOT_MARKERS.some((m) => m !== '.git' && existsSync(path.join(scanDir, m)));
  const keyFor = (file) => {
    const root = rootOf(path.dirname(file));
    if (root && root.startsWith(scanDir + path.sep)) return { kind: 'codebase', path: root };
    if (root === scanDir && scanIsProject) return { kind: 'codebase', path: scanDir };
    const rel = path.relative(scanDir, file).split(path.sep);
    if (rel.length === 1) return { kind: 'folder', path: scanDir, label: '(top-level files)' };
    const segs = rel.slice(0, Math.min(2, rel.length - 1));
    return { kind: 'folder', path: path.join(scanDir, ...segs), label: segs.join('/') };
  };

  const keyed = files.map(([f, mt]) => ({ f, mt, key: keyFor(f) }));
  const repoDirs = new Set([scanDir]);
  for (const k of keyed) if (k.key.kind === 'codebase' && existsSync(path.join(k.key.path, '.git'))) repoDirs.add(k.key.path);
  const events = await gitRewriteEvents([...repoDirs].slice(0, 40), period.since);
  const eventFor = (k) => events.find((e) => k.f.startsWith(e.top + path.sep) && k.mt >= e.at - 120e3 && k.mt <= e.at + 5e3);
  for (const k of keyed) { const e = eventFor(k); if (e) { e.files++; k.event = e; } }
  // a checkout that changed a handful of files is ordinary; only a burst is set aside
  for (const e of events) e.burst = e.files >= 10;

  const groups = new Map();
  const rewriteOnly = new Set(); // codebases whose only "changes" were a git rewrite
  for (const k of keyed) {
    if (k.event?.burst) { if (k.key.kind === 'codebase') rewriteOnly.add(k.key.path); continue; }
    let g = groups.get(k.key.path);
    if (!g) groups.set(k.key.path, (g = { ...k.key, files: 0, last: 0, lastFile: null, days: new Set() }));
    g.files++;
    g.days.add(dayKey(k.mt));
    if (k.mt > g.last) { g.last = k.mt; g.lastFile = path.relative(g.path, k.f) || path.basename(k.f); }
  }
  for (const p of groups.keys()) rewriteOnly.delete(p);
  const bursts = events.filter((e) => e.burst);

  const byTime = (a, b) => b.last - a.last;
  const rows = [...groups.values()].filter((g) => g.kind === 'codebase').sort(byTime);
  const folders = [...groups.values()].filter((g) => g.kind === 'folder').sort(byTime);
  const liveBy = new Map();
  for (const l of live) {
    if (!l.path || l.port >= 49152) continue; // ephemeral ports are not dev servers (--all here means data folders)
    if (!liveBy.has(l.path)) liveBy.set(l.path, []);
    liveBy.get(l.path).push(l);
  }
  rows.forEach((r, i) => {
    r.n = i + 1;
    r.isProject = true;
    r.liveList = (liveBy.get(r.path) || []).sort((a, b) => a.port - b.port);
    r.dayKeys = [...r.days].sort();
  });
  clearStatus();
  await nameRows(rows, ctx);
  await saveList(`fiindz --active ${spec || '7d'} ${tilde(scanDir)}`, rows);

  if (opts.pathOnly) return printPaths(rows.map((r) => r.path));
  if (opts.json) {
    return console.log(JSON.stringify({
      dir: scanDir, since: new Date(period.since).toISOString(),
      codebases: rows.map((r) => ({
        n: r.n, name: r.display || null, path: r.path, lastChange: new Date(r.last).toISOString(), lastFile: r.lastFile,
        files: r.files, days: r.dayKeys, running: r.liveList.length > 0,
        ports: r.liveList.map((l) => ({ port: l.port, pid: l.pid, process: l.proc || null })),
      })),
      outsideCodebases: folders.map((g) => ({ folder: g.label, path: g.path, lastChange: new Date(g.last).toISOString(), files: g.files })),
      gitRewrites: bursts.map((e) => ({ repo: e.top, at: new Date(e.at).toISOString(), what: e.what, files: e.files })),
      changedOnlyByGitRewrite: [...rewriteOnly],
    }, null, 2));
  }

  const running = rows.filter((r) => r.liveList.length).length;
  const head = `${bold('active')} in ${cyan(tilde(scanDir))} ${dim(`· ${period.label} (since ${stamp(period.since)}) · ${rows.length} codebase${rows.length === 1 ? '' : 's'}${running ? `, ${running} running` : ''}`)}`;
  if (!rows.length && !folders.length) {
    console.log(`${head}\n${dim(`nothing changed here in ${period.label}.${opts.all ? '' : ' (data folders were not scanned; --all includes them)'}`)}`);
    return;
  }
  const out = [head];
  if (rows.length) {
    const cells = rows.map((r) => [
      `#${r.n}`, r.liveList.slice(0, 3).map((l) => `:${l.port}`).join(' ') + (r.liveList.length > 3 ? ` +${r.liveList.length - 3}` : ''),
      r.display || '?', path.relative(scanDir, r.path) || '.',
      stamp(r.last), dayList(r.dayKeys), r.files.toLocaleString(),
    ]);
    const style = (ri, c, t) => (c === 0 ? bold(t) : c === 1 ? green(t) : c === 2 ? bold(t) : c === 5 || c === 6 ? dim(t) : t);
    out.push(drawTable(['#', 'Port', 'Project', 'Path', 'Last change', 'Days', 'Files'], cells, style, { shrink: [[3, 28, 'left'], [5, 12], [2, 10], [3, 16, 'left']] }) ??
      rows.map((r, i) => `${bold(cells[i][0])} ${green(cells[i][1])} ${bold(cells[i][2])}  ${dim(cells[i][4])}\n   ${cells[i][3]}\n   ${dim(`${cells[i][6]} files · ${cells[i][5]}`)}`).join('\n'));
    if (opts.why) for (const r of rows) out.push(dim(`  #${r.n} last file: ${r.lastFile}`));
  }
  if (folders.length) {
    const shown = folders.slice(0, 8).map((g) => `${g.label} ${g.files.toLocaleString()}`);
    out.push(fitted(dim(`outside any codebase: ${shown.join(' · ')}${folders.length > 8 ? ` · +${folders.length - 8} more` : ''}`)));
  }
  for (const e of bursts) out.push(fitted(dim(`set aside ${e.files.toLocaleString()} files that git rewrote at ${stamp(e.at)} (${e.what})`)));
  if (rewriteOnly.size) out.push(fitted(dim(`${rewriteOnly.size} more codebase${rewriteOnly.size === 1 ? ' was' : 's were'} touched only by that, so ${rewriteOnly.size === 1 ? 'it is' : 'they are'} not listed`)));
  if (!opts.all) out.push(fitted(dim(`data folders (data/, public/, logs/ …) not scanned; --all includes them`)));
  if (running) out.push(fitted(dim(killHint(rows.filter((r) => r.liveList.length).map((r) => r.n)))));
  console.log(out.join('\n'));
}

// ───────────────────────── close tabs, delete sessions and artifacts ─────────────────────────

// Only after the person has confirmed it, in the panel or in a list here; there is no command that does it without asking.
// mode: tabs, past or artifacts. → { done: [ids], said, why: the first problem, shared: [ids] to ask about again }
const TRASH = WINDOWS ? 'Recycle Bin' : 'Trash';
const itemId = (tab) => tab.key || tab.tty || tab.sessionId;
async function removeItems(mode, items, opts) {
  const results = await { tabs: closeTabs, past: trashSessions, artifacts: (list) => deleteArtifacts(ARTIFACT_DIR, list.map((t) => ({ id: t.key, url: t.url, title: t.title })), opts) }[mode](items);
  const of = (test) => items.filter((_, i) => test(results[i])), done = of((r) => !r.why && !r.shared).map(itemId), shared = of((r) => r.shared), failed = of((r) => r.why);
  const n = done.length, s = n === 1 ? '' : 's', title = (t) => `“${truncate(t.title || '(no title)', 40)}”`;
  if (mode === 'artifacts' && n) for (const g of loadGroups(ARTIFACT_GROUPS)) if (g.ids.some((i) => done.includes(i))) takeFromGroup(ARTIFACT_GROUPS, g.name, done);
  return {
    done, shared: shared.map(itemId),
    said: n ? { tabs: `closed ${n} tab${s}`, past: `${n} session${s} moved to the ${TRASH}`, artifacts: `deleted ${n} artifact${s} from claude.ai` }[mode] : '',
    why: [shared.length && `${title(shared[0])} is open to others: ${results.find((r) => r.shared).shared}`,
      failed.length && `${title(failed[0])}: ${results.find((r) => r.why).why}${failed.length > 1 ? ` (and ${failed.length - 1} more)` : ''}`].filter(Boolean).join(' · '),
  };
}
async function removeAndTell(mode, items) {
  status(mode === 'tabs' ? 'closing …' : 'deleting …');
  const gone = [];
  for (let list = items, opts; list.length;) {
    const r = await removeItems(mode, list, opts).catch((e) => ({ done: [], shared: [], said: '', why: e.message }));
    clearStatus();
    gone.push(...r.done);
    if (r.said) console.log(`${green('✓')} ${r.said}`);
    if (r.why) console.log(yellow(r.why));
    list = r.shared.length && /^y(es)?$/i.test((await askLine(`delete ${r.shared.length === 1 ? 'it' : `these ${r.shared.length}`} for everyone? ${dim('[y/N]')} `)).trim()) ? list.filter((t) => r.shared.includes(itemId(t))) : [];
    opts = { sharedToo: true };
  }
  return gone;
}

// ───────────────────────── tty: find an open terminal tab ─────────────────────────

const TOP = 5; // the matches that stand out in the list
const TTY_WEAK = 0.15; // no tab reaches this probability: say so instead of presenting a guess as an answer

const recentFirst = (tabs) => [...tabs].sort((a, b) => String(b.usedAt || '').localeCompare(String(a.usedAt || ''))).map((tab) => ({ tab }));
const nowText = (tab) => (tab.claude ? (tab.recap || tab.reply || (tab.url ? '' : 'nothing asked yet')).replace(/[*`#|]+/g, '').replace(/\s+/g, ' ').trim() : tab.process || 'shell');
const usedText = (tab) => (tab.open ? 'open now' : tab.usedAt ? ago(Date.now() - Date.parse(tab.usedAt)) : '—');
// Everything stays in the list, best match first; only the first five matches stand out.
function withRest(rows, all, query, weak) {
  const id = (t) => t.key || t, hit = new Set(rows.map((r) => id(r.tab)));
  const fits = (r) => (r.could === undefined ? r.score > 0 : r.could >= 0.5) || named(r.tab, query); // is about the topic, not only the closest
  if (rows[0]?.could !== undefined) rows = [...rows.filter(fits), ...rows.filter((r) => !fits(r))];
  return [...rows.map((r, i) => ({ ...r, top: !weak && i < TOP && r.score > 0, fits: fits(r) })), ...recentFirst(all.filter((t) => !hit.has(id(t))))];
}
const isWeak = (rows) => Math.max(0, ...rows.map((r) => r.could)) < TTY_WEAK;

// The list as lines: head, one block per row, tail. With `pick` the # column leaves room for the ❯ marker.
const markId = (tab) => tab.tty || tab.key || tab.sessionId;
function ttyLines(rows, ranked, pick, what = 'Tab', marks = null, asked = null) { // asked: the markIds picked to close or delete
  const header = ['#', ...(ranked ? ['Match'] : []), what, ...(what === 'Group' ? ['Window', 'Last used', 'Tabs'] : what === 'Artifact' ? ['Kind', 'Updated', 'About'] : ['Folder', 'Last used', 'Now'])];
  const gap = pick ? '  ' : '';
  if (pick) header[0] = '  #';
  const cells = rows.map((r) => [
    asked?.has(markId(r.tab)) ? `${gap}✕` : marks?.has(markId(r.tab)) ? `${gap}✓` : gap + r.n, ...(ranked ? [r.score === undefined ? '' : `${Math.round(r.score * 100)}%`] : []), `${r.tab.title || '(no title)'}${r.tab.self ? ' (this tab)' : ''}`, r.tab.kind || tilde(r.tab.cwd) || '—',
    usedText(r.tab), nowText(r.tab),
  ]);
  const k = ranked ? 1 : 0, some = rows.some((r) => r.top);
  const style = (ri, c, t) => (c < 2 + k && asked?.has(markId(rows[ri].tab)) ? red(t) : c === 0 && marks?.has(markId(rows[ri].tab)) ? green(t) : some && !rows[ri].top ? dim(t) : c === 0 ? bold(t) : ranked && c === 1 ? (rows[ri].score >= 0.5 ? green(t) : dim(t)) : c === 1 + k ? (rows[ri].top ? cyan(t) : t) : dim(t));
  const out = drawTable(header, cells, style, { shrink: [[4 + k, 24], [2 + k, 24, 'left'], [1 + k, 18], [2 + k, 10, 'left']] });
  if (out !== null) { const l = out.split('\n'); return { head: l.slice(0, 3), items: l.slice(3, -1).map((x) => [x]), tail: l.slice(-1) }; }
  const width = (process.stdout.columns || 80) - 4 - gap.length;
  return { head: [], tail: [], items: cells.map((c, i) => [
    `${bold(c[0])}  ${ranked ? `${style(i, 1, c[1])}  ` : ''}${style(i, 1 + k, truncate(c[1 + k], width - 10))}`,
    `${gap}   ${dim(truncate(`${c[2 + k]} · ${c[3 + k]} · ${c[4 + k]}`, width))}`,
  ]) };
}

// The highlighted row: ❯ in front, and reversed colours inside the table borders.
function markRow(lines) {
  return lines.map((l, i) => {
    let t = l.replace(ANSI, '');
    if (i === 0) t = t.replace(/^(│ )?  /, '$1❯ ');
    if (!COLOR) return t;
    const m = t.match(/^│(.*)│$/);
    return m ? `${dim('│')}\x1b[7m${m[1]}\x1b[0m${dim('│')}` : `\x1b[7m${t}\x1b[0m`;
  });
}

// The list with a moving highlight. ↑↓ move, Enter goes; a number moves to that row, other words become a new search.
// Ctrl-X picks the marked rows, else the highlighted one, to be closed or deleted, or lets it go again; more can be picked
// the same way, and Enter then does it. Typing drops what was picked.
// → { row } | { text } | { split } | { remove: [tabs] } | null (quit). The list is redrawn in place and stays on screen unless a new search replaces it.
// marks: a Set of markIds, when rows can be marked. back: what Ctrl-R looks up for a row, → { session } of the one to go back to.
function pickRow(rows, ranked, note, what = 'Tab', enter = 'go', marks = null, back = null) {
  const { stdin, stdout } = process;
  let at = 0, text = '', said = '', top = 0, page = 1, drawn = 0, widths = [], waiting = null; // drawn: lines above the cursor
  const verb = { Tab: 'close', Session: 'delete', Artifact: 'delete' }[what], noun = what.toLowerCase(), grouping = marks && what !== 'Session';
  const known = new Map(rows.map((r) => [markId(r.tab), r.tab])), asked = new Set(); // asked: markIds that Enter closes or deletes
  const question = () => {
    const one = asked.size === 1, it = one ? `"${truncate(known.get([...asked][0]).title || '(no title)', 40)}"` : `these ${asked.size} ${noun}s`;
    return `${verb} ${it}? ${{ Tab: 'what runs there stops', Session: `${one ? 'it goes' : 'they go'} to the ${TRASH}`, Artifact: `for good, on claude.ai; ${one ? 'its link stops' : 'their links stop'} working` }[what]} · Enter yes · Ctrl-X select more · Esc no`;
  };
  const isNumber = () => /^#?\d+$/.test(text);

  const paintAll = (last) => {
    const width = stdout.columns || 80;
    const { head, items, tail } = rows.length ? ttyLines(rows, ranked, true, what, marks, asked) : { head: [], items: [], tail: [] };
    const each = items[0]?.length || 1;
    const fit = Math.max(1, Math.floor(((stdout.rows || 24) - head.length - tail.length - 3) / each));
    page = fit;
    top = Math.max(0, Math.min(Math.max(top, at - fit + 1), at, items.length - Math.min(fit, items.length)));
    const lines = [...head, ...items.slice(top, top + fit).flatMap((l, i) => (top + i === at ? markRow(l) : l)), ...tail];
    const foot = [note, items.length > fit ? `${top + 1}-${top + fit} of ${items.length}` : ''].filter(Boolean).join(' · ');
    if (foot) lines.push(dim(truncate(foot, width - 1)));
    let out = `${drawn ? `\x1b[${drawn}A` : ''}\r\x1b[J${lines.map((l) => `${l}\n`).join('')}`;
    if (!last) {
      const keys = asked.size ? question() : said || (rows.length ? marks?.size ? `${grouping ? `Ctrl-G ${what === 'Artifact' ? `groups the ${marks.size} marked` : `moves the ${marks.size} marked to their own window`} · ` : ''}Ctrl-X ${verb}s ${marks.size === 1 ? 'it' : 'them'} · Tab marks or unmarks · Esc quit` : `↑↓ choose · Enter ${enter} · ${back ? 'Ctrl-R its session · ' : ''}${marks ? `Tab mark · Ctrl-X ${verb} · ` : ''}type ${rows.length > 1 ? `1-${rows.length} or ` : ''}new words to search · Esc quit` : 'type other words to search · Esc quit');
      const shown = truncateLeft(text, width - 4);
      out += `${cyan('›')} ${shown}`;
      if (!text) { const h = truncate(keys, width - 4); out += `${asked.size ? red(h) : said ? yellow(h) : dim(h)}\r\x1b[2C`; }
    }
    stdout.write(out);
    drawn = lines.length;
    widths = lines.map(strWidth);
  };

  return new Promise((resolve) => {
    const wasRaw = stdin.isRaw, others = stdin.listeners('keypress');
    // a narrower window wraps the lines already on screen, so count them again before drawing over them
    const resize = () => { drawn = widths.reduce((n, w) => n + Math.max(1, Math.ceil(w / (stdout.columns || 80))), 0); paintAll(); };
    const finish = (result) => {
      waiting = null;
      stdin.off('keypress', onKey);
      stdout.off('resize', resize);
      for (const l of others) stdin.on('keypress', l);
      stdin.setRawMode(!!wasRaw);
      if (!others.length) stdin.pause();
      if (result?.text) stdout.write(`${drawn ? `\x1b[${drawn}A` : ''}\r\x1b[J`); else paintAll(true);
      resolve(result);
    };
    const move = (to) => { text = ''; if (rows.length) at = (to + rows.length) % rows.length; };
    const onKey = (ch, key = {}) => {
      const { name, ctrl, meta } = key;
      if (waiting) { if (ctrl && name === 'c') { waiting.abort(); finish(null); } return; }
      said = '';
      if (asked.size) {
        if (name === 'return' || name === 'enter') return finish({ remove: [...asked].map((id) => known.get(id)) });
        if (name === 'escape') { asked.clear(); return paintAll(); }
        if (ch && !ctrl && !meta && ch >= ' ' && ch !== '\x7f') asked.clear();
      }
      if (ctrl && (name === 'c' || name === 'd')) return finish(null);
      if (name === 'escape') { if (!text) return finish(null); text = ''; }
      else if (name === 'return' || name === 'enter') {
        if (text.trim() && !isNumber()) return finish({ text: text.trim() });
        const row = text.trim() ? rows.find((r) => r.n === Number(text.replace('#', ''))) : rows[at];
        if (row) return finish({ row });
        if (text) said = `there is no ${text} in this list`;
        text = '';
      } else if (marks && name === 'tab') {
        const id = rows[at] && markId(rows[at].tab);
        const set = asked.size ? asked : marks;
        if (id && !set.delete(id)) set.add(id);
        text = ''; if (at < rows.length - 1) at++;
      } else if (marks && ctrl && (name === 'x' || (name === 'g' && asked.size))) {
        const id = rows[at] && markId(rows[at].tab), marked = [...marks].filter((i) => known.has(i));
        if (!asked.size && marked.length) marked.forEach((i) => asked.add(i));
        else if (asked.delete(id)) marks.delete(id);
        else if (id) asked.add(id);
        text = '';
      } else if (grouping && ctrl && name === 'g') {
        if (marks.size) return finish({ split: true });
        for (const r of rows) if (r.fits) marks.add(markId(r.tab)); // shown first, moved on the next Ctrl-G
        if (!marks.size && rows[at]) marks.add(markId(rows[at].tab));
      } else if (back && ctrl && name === 'r') {
        if (!rows[at] || asked.size) return;
        waiting = new AbortController(); said = 'reading the sessions …'; text = '';
        back(rows[at].tab, waiting.signal).then((found) => found || { why: NO_MAKER }, (e) => ({ why: e.message })).then(({ session, why }) => {
          if (!waiting) return; // Ctrl-C meanwhile
          waiting = null;
          if (session) finish({ session }); else { said = why; paintAll(); }
        });
      } else if (name === 'up' || (ctrl && name === 'p')) move(at - 1);
      else if (name === 'down' || (ctrl && name === 'n')) move(at + 1);
      else if (name === 'home') move(0);
      else if (name === 'end') move(rows.length - 1);
      else if (name === 'pageup') move(Math.max(0, at - page));
      else if (name === 'pagedown') move(Math.min(rows.length - 1, at + page));
      else if (name === 'backspace') text = [...text].slice(0, -1).join('');
      else if (ctrl && name === 'u') text = '';
      else if (ctrl && name === 'w') text = text.replace(/\S+\s*$/, '');
      else if (ch && !ctrl && !meta && ch >= ' ' && ch !== '\x7f') {
        text += ch;
        if (isNumber()) { const i = rows.findIndex((r) => r.n === Number(text.replace('#', ''))); if (i >= 0) at = i; }
      } else return;
      paintAll();
    };
    // Inside the fiindz prompt its own line editor is listening too: set it aside until a choice is made.
    readline.emitKeypressEvents(stdin, { escapeCodeTimeout: 50 });
    stdin.on('keypress', onKey);
    for (const l of others) stdin.off('keypress', l);
    stdin.setRawMode(true);
    stdin.resume();
    stdout.on('resize', resize);
    paintAll();
  });
}

// fiindz tty 'what it was about' → the closest open tabs; choose one with the arrow keys or its number.
const many = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`;
async function runTty(ctx, topic, opts = flags) {
  if (process.platform !== 'darwin' && !WINDOWS) return fail('tty works with Terminal.app on macOS only');
  let query = topic.trim();
  const marks = new Set();
  let name = ''; // the search the first tab was marked with names the group
  const split = async (tabs, ttys) => {
    const chosen = [...ttys].map((tty) => tabs.find((t) => t.tty === tty));
    if (!chosen.length || chosen.includes(undefined)) return fail(`no open tab ${[...ttys].filter((t, i) => !chosen[i]).join(', ') || `given, e.g. fiindz tty --split ${WINDOWS ? 'pane4312 pane9920' : 'ttys012 ttys038'}`}`);
    const problem = await splitTabs(chosen);
    if (problem) return fail(problem);
    name ||= query;
    nameGroup(GROUPS_FILE, name, chosen, tabs);
    console.log(`${green('→')} ${chosen.length} tab${chosen.length > 1 ? 's' : ''} in ${chosen.length > 1 ? 'their' : 'its'} own window${name ? `, group "${name}"` : dim(' (no search, so no group)')}`);
  };
  for (;;) {
    status('reading the open tabs …');
    const tabs = await listTabs(TTY_FILE);
    clearStatus();
    if (opts.split) return split(tabs, opts.split);
    if (!tabs.length) { console.log(opts.json ? '[]' : yellow(`no ${WINDOWS ? 'Windows Terminal' : 'Terminal'} tabs are open`)); process.exitCode = 1; return; }

    const link = artifactIn(query);
    let rows, by = null, weak = false;
    if (query) {
      const others = tabs.filter((t) => !t.self), who = link ? null : decider(ctx.cfg); // a link is looked up here
      if (who?.key && others.length) {
        status('asking the model …');
        try { rows = (await rankByDecisions(others, query, who)).rows; by = who.model; }
        catch (e) { warn(`${e.name === 'TimeoutError' ? `${who.name} timed out` : e.message}; matching words instead`); }
        clearStatus();
      }
      weak = !!by && isWeak(rows);
      rows = withRest(rows || (link ? tabsBehind(others, await readSessions('the sessions'), link) : rankByWords(others, query)), others, query, weak);
    } else rows = recentFirst(tabs);
    rows = rows.map((r, i) => ({ ...r, n: i + 1 }));

    if (opts.json) {
      console.log(JSON.stringify(rows.map(({ n, tab, score, could, fits }) => ({
        n, fits: !!fits, match: score ?? null, probability: could ?? null, title: tab.title, folder: tab.cwd, tty: tab.tty, lastUsed: tab.usedAt || null,
        sessionId: tab.sessionId || null, process: tab.process, minimized: tab.minimized, now: tab.recap || tab.reply || null,
      })), null, 2));
      return;
    }
    const without = WINDOWS && win.above ? ' · not those of a Windows Terminal that runs as administrator' : '', open = `${many(tabs.length, 'tab')} open${without}`;
    const searched = `${tabs.filter((t) => !t.self).length} tabs searched · ${by || (link ? 'for who made it' : 'word match')}${without}`;
    if (query && !by && !rows.some((r) => r.top)) console.log(link ? yellow('no open tab made this artifact') : `${yellow('no open tab mentions')} "${query}"`);
    else if (weak) console.log(yellow(`nothing matches "${query}" well; the closest tabs are:`));
    if (!process.stdin.isTTY || !process.stdout.isTTY) {
      if (rows.length) { const { head, items, tail } = ttyLines(rows, !!query); console.log([...head, ...items.flat(), ...tail].join('\n')); }
      console.log(dim(query ? searched : open));
      return;
    }
    const picked = await pickRow(rows, !!query, query ? `"${query}" · ${searched}` : open, 'Tab', 'go', marks);
    if (!picked) return;
    if (picked.split) return split(tabs, marks);
    if (picked.remove) { await removeAndTell('tabs', picked.remove); marks.clear(); name = ''; continue; }
    if (picked.text) { name = marks.size ? name || query : ''; query = picked.text; continue; }
    const { row } = picked;
    if (await focusTab(row.tab.tty)) console.log(`${green('→')} ${row.tab.title}`);
    else fail('that tab has been closed; run the search again');
    return;
  }
}

// fiindz group 'checkout' → the groups made from a tab search, by name or by what their tabs are about; Enter shows one and
// minimizes the other windows.
const NO_GROUPS = 'no groups yet';
async function runGroup(ctx, topic, opts = flags) {
  if (process.platform !== 'darwin' && !WINDOWS) return fail('group works with Terminal.app on macOS only');
  let query = topic.trim();
  for (;;) {
    status('reading the open tabs …');
    const windows = await listWindows(await listTabs(TTY_FILE), GROUPS_FILE), groups = windows.filter((w) => w.title), tabs = groups.flatMap((g) => g.tabs);
    clearStatus();
    if (!groups.length) {
      console.log(opts.json ? '[]' : `${yellow(NO_GROUPS)}${dim(". Search the open tabs (fiindz tty 'checkout'), then Ctrl-G twice: the search becomes the group's name.")}`);
      process.exitCode = 1;
      return;
    }
    const link = artifactIn(query);
    let rows, by = null, weak = false;
    if (query) {
      const who = link ? null : decider(ctx.cfg);
      let found = link && tabsBehind(tabs, await readSessions('the sessions'), link);
      if (who?.key) {
        status('asking the model …');
        try { found = (await rankByDecisions(tabs, query, who)).rows; by = who.model; }
        catch (e) { warn(`${e.name === 'TimeoutError' ? `${who.name} timed out` : e.message}; matching words instead`); }
        clearStatus();
      }
      rows = rankGroups(groups, query, found || rankByWords(tabs, query));
      weak = !!by && isWeak(rows);
      rows = withRest(rows, groups, query, weak);
    } else rows = currentLast(groups);
    rows = rows.map((r, i) => ({ ...r, n: i + 1 }));
    if (opts.json) {
      console.log(JSON.stringify(rows.map(({ n, tab, score, fits }) => ({
        n, fits: !!fits, match: score ?? null, name: tab.title, minimized: tab.minimized, front: tab.here, lastUsed: tab.usedAt || null,
        tabs: tab.tabs.map((t) => ({ title: t.title, folder: t.cwd, tty: t.tty })),
      })), null, 2));
      return;
    }
    if (weak) console.log(yellow(`nothing matches "${query}" well; the closest groups are:`));
    if (!process.stdin.isTTY || !process.stdout.isTTY) { const { head, items, tail } = ttyLines(rows, !!query, false, 'Group'); console.log([...head, ...items.flat(), ...tail].join('\n')); return; }
    const picked = await pickRow(rows, !!query, `${query ? `"${query}" · ` : ''}${groups.length} group${groups.length > 1 ? 's' : ''}, ${tabs.length} tabs`, 'Group', 'show only this group');
    if (!picked) return;
    if (picked.text) { query = picked.text; continue; }
    const group = groups.find((g) => g.key === picked.row.tab.key);
    if (await showGroup(group, windows)) console.log(`${green('→')} ${group.title}`);
    else fail('that window has been closed; run the search again');
    return;
  }
}
const currentLast = (groups) => [...recentFirst(groups.filter((g) => !g.here)), ...groups.filter((g) => g.here).map((tab) => ({ tab }))];

// ───────────────────────── past: find an earlier Claude Code session and continue it ─────────────────────────

const PAST_PRINT = 20; // rows printed when the output is not a terminal (--all prints every session)
// "resumeArgs" in the config: more arguments for claude, for example ["--model", "opus"]. None by default.
let resumeArgs = [];
// One in WSL that was in a frame goes on with the limits it had there, and the fiindz in there knows them.
const inFrameOfLinux = (tab) => WINDOWS && /\\fiindz\\frames\\visits\\[^\\]/.test(tab.cwd || '') && !!win.linuxOf(tab.cwd);
const resumeWords = (tab) => (inFrameOfLinux(tab) ? ['fiindz', 'frame', 'resume', tab.sessionId] : ['claude', '--resume', tab.sessionId, ...resumeArgs]);
const resumeCommand = (tab) => (inFrame(tab) ? `fiindz frame resume ${tab.sessionId}` : WINDOWS ? win.typed(tab.cwd, resumeWords(tab)) : `cd ${shq(tab.cwd)} && ${resumeWords(tab).map(shq).join(' ')}`);
// A session that was in a frame goes on with the limits it had there, so lib/frame starts it.
const VISITS = path.join(process.env.FIINDZ_FRAMES || path.join(CONFIG_DIR, 'frames'), 'visits'), truePath = (p) => { try { return realpathSync.native(p); } catch { return path.resolve(p); } };
const inFrame = (tab) => /[\\/]visits[\\/]/.test(tab.cwd || '') && !/^\.\.|^$/.test(path.relative(truePath(VISITS), truePath(tab.cwd))) && !path.isAbsolute(path.relative(truePath(VISITS), truePath(tab.cwd)));

// Turns this process into claude, so the tab holds only claude, as if the command had been typed in the shell.
function resumeSession(tab) {
  if (!tab.cwd || !existsSync(tab.cwd)) return fail(`"${tab.title}" cannot be resumed: its folder ${tab.cwd ? `${tilde(tab.cwd)} is gone` : 'is not recorded'}`);
  if (inFrame(tab)) {
    console.log(`${green('→')} ${tab.title}\n${dim(`  ${resumeCommand(tab)}`)}`);
    if (process.stdin.isTTY) process.stdin.setRawMode(false);
    process.chdir(tab.cwd);
    process.argv.splice(2, Infinity, 'frame', 'resume', tab.sessionId);
    return import('../lib/frame/cli.mjs');
  }
  if (WINDOWS) {
    console.log(`${green('→')} ${tab.title}\n${dim(`  ${resumeCommand(tab)}`)}`);
    if (process.stdin.isTTY) process.stdin.setRawMode(false);
    return win.runHere(tab.cwd, resumeWords(tab)).then((code) => process.exit(code), (e) => fail(e.message));
  }
  const claude = (process.env.PATH || '').split(path.delimiter).map((d) => path.join(d, 'claude')).find((f) => existsSync(f));
  if (!claude) return fail('claude is not on the PATH');
  console.log(`${green('→')} ${tab.title}\n${dim(`  ${resumeCommand(tab)}`)}`);
  if (process.stdin.isTTY) process.stdin.setRawMode(false);
  const args = ['--resume', tab.sessionId, ...resumeArgs], env = { ...process.env, PWD: tab.cwd };
  process.chdir(tab.cwd);
  if (process.execve) process.execve(claude, ['claude', ...args], env);
  process.exit(spawnSync(claude, args, { stdio: 'inherit', env }).status ?? 1);
}

// The languages that synonyms are looked up in: "languages" in the config, else English and those of this computer.
let spoken;
const languages = (cfg) => (spoken ||= (async () => {
  if (Array.isArray(cfg.languages) && cfg.languages.length) return cfg.languages.map(String);
  const listed = WINDOWS ? await win.languages().catch(() => null) : process.platform === 'darwin' ? (await sh('defaults', ['read', '-g', 'AppleLanguages'])).match(/[A-Za-z]{2,3}(-[A-Za-z0-9]+)*/g) : null, names = new Intl.DisplayNames(['en'], { type: 'language' });
  const name = (tag) => { try { const l = new Intl.Locale(tag).maximize(); return names.of(l.language === 'zh' ? `zh-${l.script}` : l.language); } catch { return null; } };
  return [...new Set(['English', ...(listed || [Intl.DateTimeFormat().resolvedOptions().locale]).map(name).filter(Boolean)])].slice(0, 3);
})());

// Without a query: the closed ones, last used first. Those still open are what `fiindz tty` lists.
const closedFirst = (all) => recentFirst(all.filter((t) => !t.open));

const readSessions = async (what) => {
  status(`reading ${what} …`);
  try { return await listSessions(PAST_FILE, (n, of) => { if (n % 20 === 0) status(`reading ${what} … ${n}/${of}`); }); } finally { clearStatus(); }
};
// Two processes must not write one transcript, so a session that is open is shown instead of started again.
async function continueHere(tab) {
  const now = (await openSessions()).get(tab.sessionId);
  if (!now) return resumeSession(tab);
  if (now.tty && await focusTab(now.tty)) console.log(`${green('→')} ${tab.title} ${dim('(it was still open)')}`);
  else fail(`"${tab.title}" is open in another app (process ${now.pid}); close it there first`);
}
// From an artifact back to the sessions behind it.
const NO_MAKER = 'no session on this computer made this artifact', NOT_LISTED = 'this artifact is not in your list';
const madeIn = (found) => (!found.length ? NO_MAKER : found.length === 1 ? (found[0].made ? 'the session that made this artifact' : 'this session changed the artifact; the one that made it is gone')
  : found[0].made ? 'the first one made this artifact, the others changed it' : 'these sessions changed the artifact; the one that made it is gone');

// fiindz past 'what it was about' → earlier sessions; Enter continues one here, or goes to its tab when it is open.
// fiindz past <link of an artifact>, or only the link → the session that made it, and those that changed it.
async function runPast(ctx, topic, opts = flags) {
  let query = topic.trim();
  const marks = new Set();
  for (;;) {
    const sessions = await readSessions('past sessions'), all = sessions.filter((s) => s.past), link = artifactIn(query), found = link ? makers(sessions, link) : null;
    if (found && opts.pathOnly) { // the output is for cd, so what went wrong does not belong in it
      const it = found[0]?.session; if (it?.cwd) return printPaths([it.cwd]);
      fail(it ? `the folder of "${it.title || '(no title)'}" is not recorded` : NO_MAKER); process.exitCode = 1; return;
    }
    if (found && !found.length) { console.log(opts.json ? '[]' : yellow(madeIn(found))); process.exitCode = 1; return; }
    if (!all.length && !found) { console.log(opts.json ? '[]' : yellow('there are no Claude Code sessions on this computer')); process.exitCode = 1; return; }
    let rows, more = false, hit = 0;
    if (found) rows = found.map(({ session }) => ({ tab: session, top: true, fits: true }));
    else if (query) {
      const key = writersKey(ctx.cfg);
      let extra = [];
      if (key) {
        status('looking for other words …');
        try { extra = await otherWords(query, key, await languages(ctx.cfg)); more = true; }
        catch (e) { warn(`${e.name === 'TimeoutError' ? 'OpenAI timed out' : e.message}; searching only for the words you typed`); }
        clearStatus();
      }
      const hits = rankByWords(all, query, extra);
      hit = hits.length;
      rows = withRest(hits, all, query);
    } else rows = opts.all ? recentFirst(all) : closedFirst(all);
    const listed = rows.length, screen = process.stdin.isTTY && process.stdout.isTTY && !opts.json;
    rows = (screen || opts.all ? rows : rows.slice(0, PAST_PRINT)).map((r, i) => ({ ...r, n: i + 1 }));

    if (opts.json) {
      console.log(JSON.stringify(rows.map(({ n, tab, score, top }) => ({
        n, top: !!top, match: score ?? null, title: tab.title, folder: tab.cwd, sessionId: tab.sessionId, lastUsed: tab.usedAt,
        open: tab.open, resume: tab.open || !tab.cwd ? null : resumeCommand(tab), now: tab.recap || tab.reply || null, ...(found && { made: found[n - 1].made }),
      })), null, 2));
      if (!rows.length) process.exitCode = 1;
      return;
    }
    const searched = found ? madeIn(found) : `${hit} of ${all.length} sessions match${more ? ', synonyms and translations included' : ''}`;
    if (query && !found && !hit) console.log(`${yellow('no session mentions')} "${query}"`);
    if (!screen) {
      if (rows.length) { const { head, items, tail } = ttyLines(rows, false, false, 'Session'); console.log([...head, ...items.flat(), ...tail].join('\n')); }
      console.log(dim(`${query ? searched : `${listed} past sessions`}${rows.length < listed ? ` · first ${rows.length} shown, --all shows the rest` : ''}`));
      return;
    }
    const picked = await pickRow(rows, false, found ? searched : query ? `"${query}" · ${searched}` : `${rows.length} past sessions, last used first`, 'Session', 'continue', marks);
    if (!picked) return;
    if (picked.remove) { await removeAndTell('past', picked.remove); marks.clear(); continue; }
    if (picked.text) { query = picked.text; continue; }
    return continueHere(picked.row.tab);
  }
}

// ───────────────────────── codebases: the project folders, as a list for the Option+F panel ─────────────────────────

const CODE_ROWS = 200; // rows sent at most; a typed port (4 digits) is then never taken for a row number
const KIND_NAMES = { next: 'Next.js', worker: 'Worker', python: 'Python', rust: 'Rust', go: 'Go', deno: 'Deno', ruby: 'Ruby', node: 'Node' };

// Every project in the index with what is running now and when it last ran. Dev servers and builds write .next or
// .wrangler, so their time says more than package.json's, which one port sync changes in all projects at once.
async function listCode(ctx) {
  const { entries } = await ctx.index(), ports = new Map();
  const time = (p) => fs.stat(p).then((s) => s.mtimeMs, () => 0);
  const ranAt = async (dir) => Math.max(await time(path.join(dir, '.next')), await time(path.join(dir, '.wrangler')));
  const [ran, live] = await Promise.all([pMap(entries, 64, (e) => ranAt(e.path)), liveAll({ below: 49152, commands: false })]);
  for (const l of live) if (l.isProject) ports.set(l.path, [...(ports.get(l.path) || []), l.port]);
  const known = new Set(entries.map((e) => e.path));
  const extra = await Promise.all([...ports.keys()].filter((p) => !known.has(p)).map(scanDir)); // running, but newer than the index
  return [...entries, ...extra].map((e, i) => {
    const open = ports.get(e.path) || [], own = open.find((p) => e.ports.some((x) => x.port === p));
    return { ...e, live: own ?? open[0] ?? null, ran: ran[i] || 0, copy: isCopy(e.path) };
  });
}

// Everything here is local: no model is asked. → { sure, rows, note }; not sure: nothing matches, or only similar names do
function findCode(all, q, ctx) {
  const parsed = parseInput(q), byPath = new Map(all.map((e) => [e.path, e])), idx = { entries: all };
  const latest = (a, b) => !!b.live - !!a.live || b.ran - a.ran || b.mtime - a.mtime;
  const withScore = (found) => found.map((r) => ({ e: byPath.get(r.path), score: r.score + (byPath.get(r.path).live ? 25 : 0) }));
  let hits, similar = false;
  if (!parsed) hits = all.filter((e) => !e.copy).sort(latest);
  else {
    let found;
    if (parsed.type === 'port') found = [...all.filter((e) => e.live === parsed.port).map((e) => ({ e, score: 1000 })), ...withScore(staticForPort(idx, parsed.port)).filter((r) => r.e.live !== parsed.port)];
    else if (parsed.type === 'path') { const at = path.resolve(expand(parsed.path)), begins = WINDOWS ? (e) => e.path.toLowerCase().startsWith(at.toLowerCase()) : (e) => e.path.startsWith(at); found = all.filter(begins).map((e) => ({ e, score: e.path === at ? 1 : 0 })); }
    else { found = withScore(searchIndex(idx, q, ctx.names, Infinity)); if (!found.length) { similar = true; found = withScore(typoSearch(idx, q)); } }
    // worktrees and other copies come after the projects they were made from
    hits = found.sort((a, b) => a.e.copy - b.e.copy || b.score - a.score || latest(a.e, b.e)).map((r) => r.e);
  }
  hits = hits.filter((e, i) => i >= CODE_ROWS || existsSync(e.path));
  const n = hits.length.toLocaleString(), first = hits.length > CODE_ROWS ? ` · first ${CODE_ROWS} shown` : '';
  const note = parsed ? (hits.length ? (similar ? `no exact match; ${n} similar` : `${n} match${first}`) : 'no codebase matches this') : `${n} codebases · ${hits.filter((e) => e.live).length} running`;
  return { sure: !similar && hits.length > 0, note, rows: hits.slice(0, CODE_ROWS).map((e, i) => codeRow(e, !!parsed && i < TOP && (!e.copy || hits[0].copy), ctx)) };
}

function codeRow(e, top, ctx) {
  const base = path.basename(e.path), plain = base.split(/[-_.\s]+/).every((t) => TECH.has(t.toLowerCase())); // "web" alone says nothing
  const kind = Object.keys(KIND_NAMES).find((k) => e.kinds.includes(k)), port = e.live ? null : e.ports.find((p) => !p.default)?.port;
  let about = ctx.cfg.aliases[e.path] || e.title || ctx.names[e.path]?.name || '';
  if (about.startsWith(base)) about = about.slice(base.length).replace(/^[\s:：–—-]+/, ''); // it repeats the folder name
  return {
    id: e.path, title: plain ? `${path.basename(path.dirname(e.path))}/${base}` : base, folder: tilde(e.path), live: !!e.live,
    used: e.live ? `running :${e.live}` : e.ran ? ago(Date.now() - e.ran) : '—',
    now: truncate([KIND_NAMES[kind], port && `:${port}`, e.copy && 'copy', about].filter(Boolean).join(' · ') || 'project', 160),
    top, fits: false, here: false, match: null,
  };
}

// ───────────────────────── fiindz busy: the sessions in which Claude is working now ─────────────────────────

const lasting = (since) => ago(Date.now() - since).replace(/ ago$/, '').replace(/^just now$/, '0m');
const whereText = (s) => s.tty || (/desktop/.test(s.app) ? 'Claude app' : s.app);
const workingText = ({ list, open }) => `${list.length} of ${open} open Claude sessions working`;

async function runBusy(opts = flags) {
  const lines = ({ list, open }) => {
    const rows = list.map((s, i) => [String(i + 1), s.title || '(no title)', tilde(s.cwd) || '—', whereText(s), lasting(s.since)]);
    const text = workingText({ list, open });
    if (!rows.length) return dim(text);
    const table = drawTable(['#', 'Session', 'Folder', 'Where', 'Working for'], rows, (ri, c, t) => (c === 0 ? bold(t) : c === 4 ? green(t) : c === 1 ? t : dim(t)), { shrink: [[2, 14, 'left'], [1, 18]] });
    return `${table ?? rows.map((x) => `${x[0]}  ${x[1]}  ${dim(`${x[3]} · ${x[4]}`)}`).join('\n')}\n${green(text)}`;
  };
  const now = await workingSessions();
  if (opts.json) { console.log(JSON.stringify({ open: now.open, working: now.list.map((s) => ({ ...s, since: new Date(s.since).toISOString() })) }, null, 2)); return; }
  if (!opts.watch || !process.stdout.isTTY) { console.log(lines(now)); return; }
  for (let drawn = 0, state = now; ; state = await workingSessions()) { // until Ctrl-C
    const out = `${lines(state)}\n${dim('every 2 s · Ctrl-C to stop')}\n`, width = process.stdout.columns || 80;
    process.stdout.write(`${drawn ? `\x1b[${drawn}A` : ''}\r\x1b[J${out}`);
    drawn = out.split('\n').slice(0, -1).reduce((n, l) => n + Math.max(1, Math.ceil(strWidth(l) / width)), 0);
    await sleep(2000);
  }
}

// ───────────────────────── fiindz artifacts: everything in the claude.ai account ─────────────────────────

// For ⌘↩: an artifact is about the search when every word is in its title or description. Its text alone is not enough,
// because half of the pages mention a brand somewhere.
const withArtifacts = (hits, all, q) => withRest(hits, all, q).map((r) => ({ ...r, fits: named({ title: `${r.tab.title} ${r.tab.recap}` }, q) }));
const LIST_AGE = 60e3; // a list younger than this is not asked for again
const toRead = (cache, skip = () => false) => cache.items.filter((a) => canPreview(a) && !skip(a) && !pageOf(ARTIFACT_DIR, cache, a));

// fiindz artifacts 'roadmap' → the artifacts, last updated first or best match first; Enter opens one in the browser, Ctrl-R goes
// back to the session that made it.
async function runArtifacts(ctx, topic, opts = flags) {
  let cache = loadArtifacts(ARTIFACT_DIR), query = topic.trim();
  if (opts.sync || Date.now() - cache.at > LIST_AGE) {
    status('asking claude.ai for your artifacts …');
    try { cache = await listArtifacts(ARTIFACT_DIR); } catch (e) { clearStatus(); if (!cache.items.length) return fail(e.message); warn(`${e.message}; this is the list from ${ago(Date.now() - cache.at)}`); }
    clearStatus();
  }
  if (opts.sync) {
    const wanted = toRead(cache), failed = [];
    let done = 0;
    for (const kind of Object.keys(BATCHES)) for (let all = wanted.filter((a) => a.kind === kind); all.length; all = all.slice(BATCHES[kind])) {
      status(`reading the pages … ${done} of ${wanted.length}`);
      try { failed.push(...await fetchAny(ARTIFACT_DIR, all.slice(0, BATCHES[kind]), { onPage: () => done++ })); }
      catch (e) { clearStatus(); return fail(`${e.message} (${done} of ${wanted.length} pages read)`); }
    }
    clearStatus();
    const name = (id) => cache.items.find((a) => a.id === id)?.title || id;
    console.log(`${cache.items.length} artifacts · ${done} page${done === 1 ? '' : 's'} read now · ${cache.items.filter(canPreview).length - failed.length} can be previewed`);
    for (const id of failed) console.log(yellow(`could not be read: ${name(id)}`));
    return;
  }
  let everything = cache.items.map((a) => asTab(ARTIFACT_DIR, cache, a));
  let groups;
  try { groups = loadGroups(ARTIFACT_GROUPS); } catch (e) { return fail(e.message); }
  if (opts.groups) {
    const list = groups.map((g) => ({ name: g.name, artifacts: everything.filter((t) => g.ids.includes(t.key)).map((t) => ({ title: t.title, url: t.url })) }));
    console.log(opts.json ? JSON.stringify(list, null, 2) : list.map((g) => `${bold(g.name)}  ${dim(`${g.artifacts.length}: ${truncate(g.artifacts.map((a) => a.title).join(' · '), 100)}`)}`).join('\n') || dim('no groups of artifacts yet: search, Tab marks, Ctrl-G groups'));
    return;
  }
  const only = opts.group === undefined ? null : groups.find((g) => g.name.toLowerCase() === opts.group.trim().toLowerCase());
  if (only === undefined) return fail(`no group of artifacts called "${opts.group}"; there ${groups.length === 1 ? 'is' : 'are'}: ${groups.map((g) => g.name).join(', ') || 'none yet'}`);
  let all = only ? everything.filter((t) => only.ids.includes(t.key)) : everything;
  const marks = new Set();
  let name = ''; // the search the first artifact was marked with names the group
  let sessions; // read when it is asked which one made an artifact
  const maker = async (tab, signal) => makers(sessions ||= await listSessions(PAST_FILE, undefined, signal), artifactIn(tab.url))[0];
  for (;;) {
    let rows;
    const link = artifactIn(query);
    if (link) rows = withRest(all.filter((t) => artifactIn(t.url) === link).map((tab) => ({ tab, score: 1 })), all, query);
    else if (query) {
      const key = opts.noAi ? '' : writersKey(ctx.cfg), extra = key ? await otherWords(query, key, await languages(ctx.cfg)).catch(() => []) : [];
      rows = withArtifacts(rankByWords(all, query, extra), all, query);
    } else rows = recentFirst(all);
    rows = rows.map((r, i) => ({ ...r, n: i + 1 }));
    if (opts.json) {
      sessions = await readSessions('the sessions');
      const by = ({ session: s, made }) => ({ made, title: s.title, sessionId: s.sessionId, folder: s.cwd, open: s.open, resume: s.open || !s.cwd ? null : resumeCommand(s) });
      console.log(JSON.stringify(rows.map(({ n, tab, score }) => ({ n, match: score ?? null, title: tab.title, url: tab.url, kind: tab.kind, updatedAt: tab.usedAt, about: tab.recap, session: makers(sessions, artifactIn(tab.url)).slice(0, 1).map(by)[0] || null })), null, 2));
      return;
    }
    if (query && !rows.some((r) => r.top)) console.log(link ? yellow(NOT_LISTED) : `${yellow('no artifact mentions')} "${query}"`);
    const note = only ? `${all.length} artifacts in "${only.name}"` : `${all.length} artifacts${groups.length ? ` · groups: ${groups.map((g) => g.name).join(', ')} (--group NAME)` : ''}`;
    if (!process.stdin.isTTY || !process.stdout.isTTY) { const { head, items, tail } = ttyLines(rows, !!query, false, 'Artifact'); console.log([...head, ...items.flat(), ...tail, dim(note)].join('\n')); return; }
    const picked = await pickRow(rows, !!query, note, 'Artifact', 'open', marks, maker);
    if (!picked) return;
    if (picked.session) return continueHere(picked.session);
    if (picked.split) {
      name ||= query;
      if (!name) { warn('search first: the search becomes the name of the group'); continue; }
      const g = addToGroup(ARTIFACT_GROUPS, name, [...marks]);
      console.log(`${green('→')} group "${g.name}": ${g.ids.length} artifact${g.ids.length > 1 ? 's' : ''}`);
      return;
    }
    if (picked.remove) {
      const gone = await removeAndTell('artifacts', picked.remove);
      all = all.filter((t) => !gone.includes(t.key)); marks.clear(); name = '';
      continue;
    }
    if (picked.text) { name = marks.size ? name || query : ''; query = picked.text; continue; }
    await openUrls([picked.row.tab.url], ctx.cfg);
    console.log(`${green('→')} ${picked.row.tab.url}`);
    return;
  }
}

// fiindz tty --serve: the same search for the Option+F panel (panel/Panel.swift), one JSON object per line.
// in   {"id":3,"q":"checkout bug"}   {"id":3,"q":"…","now":true} (do not wait for more typing)   {"go":"ttys012"}
//      {"split":["ttys012","ttys038"],"name":"checkout"} moves those tabs into a window of their own; "name" is the search
//      they were marked with and names the group, without it they are in no group
//      with "mode":"groups" the rows are those groups, and "go" shows one and minimizes the other windows
//      with "mode":"past" the same for earlier sessions; a row's id is then its session id, and "go" continues it in a new tab
//      with "mode":"code" the project folders; a row's id is its path, and "go" opens a new tab in it
//      with "mode":"artifacts" the artifacts of the claude.ai account; a row's id is the artifact's, "go" opens it in the browser
//      {"go":"<artifact id>","mode":"artifacts","back":true} goes back to the session that made it. A row has that session as
//      "from":{"title":"…","open":true,"blocked":"why not"} once the sessions have been read ("traced":true), or none made it here
//      {"preview":"<artifact id>"} asks for a copy of its page to show beside the list
//      the groups of artifacts are rows with "group":true and the id "group:<name>"; a search with "in":"<name>" lists one
//      {"group":[ids],"name":"roadmap"} makes or adds to a group, {"ungroup":[ids],"name":…} takes out, {"dissolve":"<name>"}
//      deletes it; each answers {"type":"grouped","group":"<the group to show, or none>"} or {"type":"failed","note":"…"}
//      with "mode":"frames" the frames (lib/frame); a row's id is the frame's, "letter-…", "back" or "server", and its "kind" says
//      which. "go" goes to the tab its session is open in, or into it in a new tab; on "server" it does what is still missing for
//      sharing. {"preview":"<id>","mode":"frames"} asks for what is in it
//      {"compare":[id,id],"beside":"<id>"} says why those two give two results, in the place of the page of that one
//      {"share":"<id>"} and {"make":"<id of a row, or nothing for the tab in front>","mode":"past"} do that in a new tab
//      {"remove":[ids],"mode":"past"} closes those tabs (no mode), or deletes those sessions, artifacts or frames. Send it only for what
//      the person has just confirmed; "shared":true when they were also told that other people can open the artifact. It answers
//      {"type":"removed","ids":[done],"left":[not done],"note":"closed 2 tabs","why":"…","ask":[ids to confirm again]}
// out  {"type":"page","page":"<artifact id>","state":"ready|loading|none","dir":"…","rev":1,"note":"…"} more than once while it is read
//      {"type":"working","total":5,"outside":1,"tabs":{"ttys012":"3m"}} when that changes: where Claude is working, how long
//      {"type":"news","count":2} when that changes: letters and frames from others that nobody has looked at yet
//      {"type":"rows","id":3,"final":false,"rows":[…]} word match at once, then the model's answer with "final":true, or the same
//      words again with "plain":true where AI is off
//      {"type":"went"} / {"type":"gone"}   also the answer to {"start":[{"id":"…","mode":"artifacts"},…]}
//        {"type":"error","note":"…"}
const SERVE_PAUSE = 350; // ms without typing before the model is asked
async function serveTty(ctx) {
  // half an emoji, where a title was cut, is no text for Swift, and the Mac panel would not get this line at all
  const emit = (m) => process.stdout.write(`${JSON.stringify(m, (key, v) => (typeof v === 'string' ? v.toWellFormed() : v))}\n`);
  const why = (tab) => (tab.open ? (tab.open.tty ? undefined : 'open in another app; close it there first') : tab.sessionId && !tab.tty && !(tab.cwd && existsSync(tab.cwd)) ? 'cannot continue: its folder is gone' : undefined);
  const row = ({ tab, score, top, fits }) => ({ top: !!top, fits: !!fits, id: itemId(tab), blocked: why(tab), open: !!tab.open, session: !!tab.typed, title: tab.title || '(no title)', folder: tilde(tab.cwd) || '—', used: usedText(tab), now: truncate(nowText(tab), 160), here: !!tab.front && !tab.key, match: score ?? null, ...(tab.url && { folder: '', link: tab.url, from: from(tab), now: truncate([tab.kind !== 'web page' && tab.kind, nowText(tab)].filter(Boolean).join(' · '), 160) }) });
  let tabs, sessions, reading, windows, groups, code, rescan;
  const past = () => sessions?.filter((s) => s.past) || [];
  const read = () => (reading ||= listSessions(PAST_FILE).then((all) => { sessions = all; }, (e) => { reading = null; throw e; })); // once, for the past ones and for who made which artifact
  const from = (tab) => { const m = sessions && makers(sessions, artifactIn(tab.url))[0]; return m && { title: m.session.title || '(no title)', open: !!m.session.open, blocked: why(m.session) }; };
  const inGroups = () => groups.flatMap((g) => g.tabs), howMany = () => `${groups.length} group${groups.length > 1 ? 's' : ''}`;
  const synonyms = new Map(); // search → other words for it
  let old = null; // a newer version, for those who have turned that on
  const everyTab = (id) => emit({ type: 'rows', id, final: true, count: tabs.length, ...(old || WINDOWS && win.above ? { note: [`${many(tabs.length, 'tab')} open${WINDOWS && win.above ? ', not those run as administrator' : ''}`, old && `fiindz ${old} is out: fiindz --update`].filter(Boolean).join(' · ') } : {}), rows: recentFirst(tabs.filter((x) => !x.front)).map(row) });
  const ready = listTabs(TTY_FILE).then((t) => {
    tabs = t; everyTab(0);
  }).catch((e) => { emit({ type: 'error', note: e.message }); process.exit(1); });

  const stopped = new AbortController(); // the runs of claude end with the panel
  const art = artifactReader(stopped.signal, emit, (nothing) => { if (last.mode !== 'artifacts') return; if (nothing) emit({ type: 'error', note: nothing }); else answer(last); }); // another list may be on the screen by now
  let last = {};
  // What was confirmed is finished, also when the panel is closed meanwhile.
  let removing = Promise.resolve();
  const leave = async () => { stopped.abort(); await removing; process.exit(0); };
  process.on('SIGTERM', leave);
  process.stdout.on('error', () => {});
  const remove = async (ids, mode, sharedToo) => {
    if (mode === 'frames' || mode === 'server' || mode === 'inbox') {
      const list = await framesHere(), { done, said, why } = await (mode === 'server' ? list.server : list).remove(ids);
      emit({ type: 'removed', ids: done, left: ids.filter((i) => !done.includes(i)), note: said && (done.length || mode === 'server') ? said : undefined, why: why || undefined });
      if (last.mode === mode && (done.length || mode === 'server')) await ofFrames(last);
      return;
    }
    const list = { tabs, past: sessions, artifacts: art.tabs() }[mode] || [], items = list.filter((t) => ids.includes(itemId(t)));
    const r = await removeItems(mode, items, { sharedToo }).catch((e) => ({ done: [], shared: [], said: '', why: e.message }));
    const stay = (t) => !r.done.includes(itemId(t));
    if (mode === 'tabs') { const shut = tabs.filter((t) => !stay(t)).map((t) => t.sessionId); tabs = tabs.filter(stay); windows = null; for (const t of sessions || []) if (shut.includes(t.sessionId)) t.open = null; } else if (mode === 'past') sessions = sessions?.filter(stay); else art.reload();
    emit({ type: 'removed', ids: r.done, left: ids.filter((i) => !r.done.includes(i)), note: r.said || undefined, why: r.why || undefined, ask: r.shared.length ? r.shared : undefined });
    if (mode === 'artifacts' && last.mode === mode && r.done.length) answer(last);
  };

  // Which tabs Claude is working in, checked while the panel is open.
  let told = '';
  const watch = async () => {
    const { list } = await workingSessions(), here = new Set(tabs.map((t) => t.tty));
    const now = JSON.stringify({ type: 'working', total: list.length, outside: list.filter((s) => !here.has(s.tty)).length, tabs: Object.fromEntries(list.filter((s) => s.tty).map((s) => [s.tty, lasting(s.since)])) });
    if (now !== told) process.stdout.write(`${told = now}\n`);
  };
  ready.then(async () => { for (;;) { await watch().catch(() => {}); await sleep(2000); } });

  // The tab the person is in. From a browser, say, it is the one they were in last.
  const inFront = () => tabs.find((x) => x.front) || tabs.filter((x) => x.shown && !x.minimized).sort((a, b) => a.order - b.order)[0];
  // The frames are read when their list is opened, and once the tabs are there: something can have come from somebody.
  let shelf;
  const has = (process.env.FIINDZ_PANEL_HAS || '').split(',');
  const inLinux = (t) => WINDOWS && !!(win.linuxOf(t.cwd) || t.sessionId && win.linuxOf(transcriptOf(t.sessionId))); // in WSL
  const framesHere = () => (shelf ||= import('../lib/frame/list.mjs').then(({ framesList }) => framesList({
    emit, goTo: focusTab, changed: () => { if (['frames', 'server', 'inbox'].includes(last.mode)) ofFrames(last); }, inbox: has.includes('inbox'), nested: has.includes('server'), // an older panel has no inbox, or has the server as a list of its own
    front: () => { const t = inFront(); return !t || inLinux(t) ? {} : { folder: t.cwd, session: t.typed ? t.sessionId : null }; },
    run: async (folder, words) => existsSync(folder) && !!(await runInNewTab(folder, words, true)),
    open: async (id) => (await openSessions()).get(id) || null,
  })));
  // asking: the model is asked too, so these rows are not the last ones
  const ofFrames = async ({ id, q, mode }, asking = false) => {
    try { const list = await framesHere(); emit({ type: 'rows', id, final: !asking, plain: !asking, ...await (mode === 'server' ? list.server.rows(q) : mode === 'inbox' ? list.inbox(q) : list.rows(q)) }); } catch (e) { emit({ type: 'rows', id, final: true, note: e.message, rows: [] }); }
  };
  const askForNews = async () => { if (existsSync(process.env.FIINDZ_FRAMES || path.join(CONFIG_DIR, 'frames'))) await (await framesHere()).news(); };
  ready.then(async () => { for (;;) { await askForNews().catch(() => {}); await sleep(60000); } });
  ready.then(async () => { for (;;) { old = await update.daily(loadConfig(), VERSION, { wait: 8000 }).catch(() => null); await sleep(3600e3); } });

  let timer, abort;
  const search = async (id, q, mode) => {
    abort = new AbortController();
    const { signal } = abort;
    if (mode === 'frames') {
      const found = await (await framesHere()).byMeaning(q).catch((e) => ({ note: e.message, rows: [] }));
      if (!signal.aborted) emit({ type: 'rows', id, final: true, ...found });
      return;
    }
    if (mode === 'code') { // not in the index: the project may be newer than that
      rescan ||= ctx.rebuild(true).catch(() => {}).finally(() => { code = rescan = null; });
      await rescan;
      if (signal.aborted) return;
      const { sure, ...found } = findCode(code ||= await listCode(ctx), q, ctx);
      emit({ type: 'rows', id, final: true, ...found });
      return;
    }
    const who = decider(ctx.cfg), until = AbortSignal.any([signal, AbortSignal.timeout(byWords(mode) ? 6000 : 15000)]);
    try {
      if (!who || byWords(mode) && !SERVICES[who.id].writes) { emit({ type: 'rows', id, final: true, plain: true, ...matched(mode, q) }); return; }
      if (!who.key) throw new Error(`word match only: no ${who.name} key`);
      if (byWords(mode)) {
        if (!synonyms.has(q)) synonyms.set(q, await otherWords(q, who.key, await languages(ctx.cfg), until));
        emit({ type: 'rows', id, final: true, ...matched(mode, q, synonyms.get(q)) });
        return;
      }
      let { rows } = await rankByDecisions(mode === 'groups' ? inGroups() : tabs, q, who, { signal: until });
      if (mode === 'groups') rows = rankGroups(groups, q, rows);
      const weak = isWeak(rows), all = mode === 'groups' ? groups : tabs;
      emit({ type: 'rows', id, final: true, ranked: true, weak, ...(mode === 'groups' ? { note: weak ? undefined : howMany() } : { count: tabs.length }), rows: withRest(rows, all, q, weak).map(row) });
    } catch (e) {
      if (signal.aborted) return; // replaced by newer typing
      emit({ type: 'rows', id, final: true, ...matched(mode, q), note: e.name === 'TimeoutError' ? `${who.name} timed out; word match only` : e.message });
    }
  };
  const byWords = (mode) => mode === 'past' || mode === 'artifacts'; // ranked on this machine; only the search goes to OpenAI, and nothing to the others
  // The artifacts on screen again, after the list or a page came in: the same question, no new request to OpenAI.
  // The groups of artifacts, the one with the newest artifact first.
  let broken = false;
  const saved = () => {
    try { return loadGroups(ARTIFACT_GROUPS); } catch (e) { if (!broken) emit({ type: 'failed', note: e.message }); broken = true; return []; }
  };
  const artGroups = () => saved().map((g) => ({ name: g.name, tabs: recentFirst(art.tabs().filter((t) => g.ids.includes(t.key))).map((r) => r.tab) }))
    .sort((a, b) => String(b.tabs[0]?.usedAt || '').localeCompare(String(a.tabs[0]?.usedAt || '')));
  const groupRow = (g, top) => ({ id: `group:${g.name}`, group: true, title: g.name, folder: '', used: g.tabs[0] ? usedText(g.tabs[0]) : '—', now: truncate([`${g.tabs.length} artifact${g.tabs.length === 1 ? '' : 's'}`, ...g.tabs.map((t) => t.title)].join(' · '), 160), here: false, top: top === true, fits: false, match: null });
  const pool = () => { const ids = saved().find((g) => g.name === last.in)?.ids; return last.in ? art.tabs().filter((t) => ids?.includes(t.key)) : art.tabs(); };
  const answer = ({ id, q }) => {
    const list = pool();
    if (!q && last.in) emit({ type: 'rows', id, final: true, traced: !!sessions, note: `${list.length} artifact${list.length === 1 ? '' : 's'} in “${last.in}”`, rows: recentFirst(list).map(row) });
    else if (!q) emit({ type: 'rows', id, final: true, traced: !!sessions, note: art.note(), rows: [...artGroups().map(groupRow), ...recentFirst(list).map(row)] });
    else emit({ type: 'rows', id, final: true, ...matched('artifacts', q, synonyms.get(q)) });
  };
  // What a search finds on this machine: by its words, or by the link of an artifact: that one, or the sessions behind it.
  const behind = (link) => makers(sessions || [], link).map((m) => m.session);
  const hitsOf = (mode, all, q, extra) => {
    const link = artifactIn(q);
    if (!link) return rankByWords(all, q, extra);
    if (mode !== 'past' && mode !== 'artifacts') return tabsBehind(all, sessions || [], link);
    return (mode === 'past' ? behind(link) : all.filter((t) => artifactIn(t.url) === link)).map((tab) => ({ tab, score: 1 }));
  };
  const matched = (mode, q, extra) => {
    const all = mode === 'past' ? past() : mode === 'groups' ? groups : mode === 'artifacts' ? pool() : tabs, hits = mode === 'groups' ? rankGroups(groups, q, hitsOf(mode, inGroups(), q)) : hitsOf(mode, all, q, extra);
    const what = { past: 'session', groups: 'group', artifacts: 'artifact' }[mode] || 'tab', link = artifactIn(q), none = !link ? `no ${what} mentions this` : mode === 'artifacts' ? NOT_LISTED : `no ${what} made this artifact`;
    const note = link && mode === 'past' ? madeIn(makers(sessions || [], link)) : hits.length ? `${hits.length} of ${all.length} match` : none;
    if (mode === 'artifacts') {
      const found = last.in ? [] : artGroups().filter((g) => named({ title: g.name }, q));
      return { traced: !!sessions, note, rows: [...found.map((g) => groupRow(g, true)), ...withArtifacts(hits, all, q).map(row)] };
    }
    return { note, rows: withRest(hits, all, q).map(row) };
  };
  // Goes to the tab of a session, or continues it in a new one.
  const goOn = async (tab) => {
    const open = (await openSessions()).get(tab.sessionId);
    if (open) return open.tty ? focusTab(open.tty) : false;
    if (!tab.cwd || !existsSync(tab.cwd)) return false;
    return inFrame(tab) ? (await framesHere()).resume(tab.sessionId, tab.cwd) : !!(await runInNewTab(tab.cwd, resumeWords(tab)));
  };
  const go = async (id, mode, back, sure) => {
    if (!mode) return focusTab(id);
    if (mode === 'groups') { const g = groups?.find((x) => x.key === id); return !!g && showGroup(g, windows); }
    if (mode === 'code') return !!code?.some((e) => e.path === id) && existsSync(id) && !!(await runInNewTab(id));
    if (mode === 'frames' || mode === 'inbox') return (await framesHere()).go(id);
    if (mode === 'server') return (await framesHere()).server.go(id, sure);
    if (mode === 'artifacts') {
      const a = art.tabs().find((x) => x.key === id);
      if (a && back) { await read(); const [m] = makers(sessions, artifactIn(a.url)); return !!m && goOn(m.session); }
      if (a) await openUrls([a.url], ctx.cfg);
      return !!a;
    }
    const tab = sessions?.find((t) => t.sessionId === id);
    return !!tab && goOn(tab);
  };
  // ⌘S: a new session that starts from what was picked, in any of the lists. A group counts as everything in it.
  const picked = ({ id, mode }) => {
    const session = (t) => (t.sessionId ? { kind: 'session', title: t.title || 'a session', dir: t.cwd, file: transcriptOf(t.sessionId), prompts: t.prompts, recap: t.recap || t.reply } : t.cwd ? { kind: 'codebase', title: path.basename(t.cwd), dir: t.cwd } : null);
    const artifact = (t) => { const page = pageFile(ARTIFACT_DIR, t.key); return { kind: 'artifact', title: t.title, url: t.url, about: t.recap, page: existsSync(page) ? page : undefined }; };
    if (mode === 'code') { const e = code?.find((x) => x.path === id); return e ? [{ kind: 'codebase', title: ctx.cfg.aliases[id] || e.title || path.basename(id), dir: id }] : []; }
    if (mode === 'artifacts') return (id.startsWith('group:') ? artGroups().find((g) => `group:${g.name}` === id)?.tabs || [] : art.tabs().filter((t) => t.key === id)).map(artifact);
    return (mode === 'groups' ? groups?.find((g) => g.key === id)?.tabs || [] : (mode === 'past' ? sessions : tabs)?.filter((t) => itemId(t) === id) || []).map(session).filter(Boolean);
  };
  const start = async (list) => {
    const items = list.flatMap(picked);
    if (!items.length) return false;
    const { folder, args } = startFrom(items, { home: HOME, dir: SCOPES_DIR, more: resumeArgs, ...(WINDOWS && { rewrite: await win.forClaude(items) }) });
    return existsSync(folder) && !!(await runInNewTab(folder, args));
  };
  for await (const line of readline.createInterface({ input: process.stdin })) {
    let m;
    try { m = JSON.parse(line); } catch { continue; }
    await ready;
    if (Array.isArray(m.start)) { emit((await start(m.start).catch(() => false)) ? { type: 'went' } : { type: 'gone', note: 'could not start a session from these' }); continue; }
    const mode = ['past', 'groups', 'code', 'artifacts', 'frames', 'server', 'inbox'].includes(m.mode) ? m.mode : null;
    if (m.split) {
      const chosen = m.split.map((tty) => tabs.find((t) => t.tty === tty)).filter(Boolean), note = chosen.length ? await splitTabs(chosen) : 'those tabs have been closed';
      if (!note) nameGroup(GROUPS_FILE, String(m.name || '').trim(), chosen, tabs);
      emit(note ? { type: 'gone', note } : { type: 'went' });
      continue;
    }
    if (m.preview?.startsWith('group:')) {
      const g = artGroups().find((x) => `group:${x.name}` === m.preview), titles = g?.tabs.map((t) => t.title) || [];
      emit({ type: 'page', page: m.preview, state: 'group', note: [...titles.slice(0, 18), ...(titles.length > 18 ? [`and ${titles.length - 18} more`] : [])].join('\n') });
      continue;
    }
    // what is asked before a server starts: what it opens. The yes comes back with what it was a yes to
    if (m.asks) { framesHere().then((f) => f.server.asks(m.asks)).then(({ any, ...asks }) => emit({ type: 'asks', page: m.asks, ...asks }), (e) => emit({ type: 'failed', note: e.message })); continue; }
    if (m.act) { framesHere().then((f) => f.server.act(m.act)).then((note) => emit({ type: 'done', note }), (e) => emit({ type: 'failed', note: e.message })); continue; }
    if (m.preview && (mode === 'frames' || mode === 'server' || mode === 'inbox') || m.compare) {
      const id = m.preview || m.beside;
      framesHere().then((f) => (m.compare ? f.compare(m.compare, id) : f.show(id))).catch((e) => emit({ type: 'page', page: id, state: 'none', note: e.message }));
      continue;
    }
    if (m.preview) { art.show(m.preview); continue; }
    if (m.share || typeof m.make === 'string') {
      const t = !m.make ? inFront() : (mode === 'past' ? sessions : tabs)?.find((x) => itemId(x) === m.make);
      const done = framesHere().then((f) => (m.share ? f.share(m.share) : f.make(t?.typed ? { id: t.sessionId, folder: t.cwd, linux: inLinux(t) } : null)));
      emit(await done.then((ok) => (ok ? { type: 'went' } : { type: 'gone', note: 'could not open a tab in that folder' }), (e) => ({ type: 'gone', note: e.message })));
      continue;
    }
    if (m.remove) { if (mode !== 'code' && mode !== 'groups') removing = removing.then(() => remove(m.remove, mode || 'tabs', m.shared === true)); continue; }
    if (m.group || m.ungroup || m.dissolve) {
      try {
        const g = m.group ? addToGroup(ARTIFACT_GROUPS, String(m.name), m.group) : m.ungroup ? takeFromGroup(ARTIFACT_GROUPS, String(m.name), m.ungroup) : deleteGroup(ARTIFACT_GROUPS, String(m.dissolve));
        emit({ type: 'grouped', group: g.ids.length ? g.name : undefined });
      } catch (e) { emit({ type: 'failed', note: e.message }); }
      continue;
    }
    if (m.go) { let why; emit((await go(m.go, mode, m.back === true, typeof m.sure === 'string' ? m.sure : undefined).catch((e) => { if (WINDOWS || mode === 'frames' || mode === 'server' || mode === 'inbox') why = e.message; return false; })) ? { type: 'went' } : { type: 'gone', note: mode === 'code' ? 'could not open a tab in that folder' : mode === 'artifacts' ? why || (m.back ? 'could not continue that session' : 'could not open the browser') : why }); continue; }
    clearTimeout(timer);
    abort?.abort();
    const q = String(m.q || '').trim();
    last = { id: m.id, q, mode, in: m.in || null };
    if (mode === 'server' || mode === 'inbox') { await ofFrames(last); continue; }
    if (mode === 'frames') {
      const asking = !!q && (await framesHere().then((f) => f.asks(), () => false));
      await ofFrames(last, asking);
      if (asking) timer = setTimeout(search, m.now ? 0 : SERVE_PAUSE, m.id, q, mode);
      continue;
    }
    if (mode === 'artifacts') {
      if (!reading) read().then(() => { if (last.mode === mode && art.tabs().length) answer(last); }, () => {});
      art.refresh();
      if (!art.tabs().length) continue; // the very first time: the list answers when it is there
      if (!q) { answer(last); continue; }
    }
    const link = artifactIn(q);
    if (link && mode !== 'artifacts' || mode === 'past') try { await read(); } catch (e) { emit({ type: 'rows', id: m.id, final: true, note: e.message, rows: [] }); continue; }
    if (mode === 'code' && link) { // the folders of the sessions behind it
      code ||= await listCode(ctx);
      const as = (p) => (WINDOWS ? p.toLowerCase() : p) + path.sep, around = (cwd) => code.filter((e) => cwd && as(cwd).startsWith(as(e.path))).sort((a, b) => b.path.length - a.path.length)[0];
      const found = [...new Set(behind(link).map((s) => around(s.cwd)).filter(Boolean))];
      emit({ type: 'rows', id: m.id, final: true, note: found.length ? `${found.length} match` : 'no codebase made this artifact', rows: found.map((e) => codeRow(e, true, ctx)) });
      continue;
    }
    if (mode === 'code') {
      const { sure, ...found } = findCode(code ||= await listCode(ctx), q, ctx), final = sure || !q || ctx.age() <= INDEX_RETRY_AGE;
      emit({ type: 'rows', id: m.id, final, ...found });
      if (!final) timer = setTimeout(search, SERVE_PAUSE, m.id, q, mode);
      continue;
    }
    if (mode === 'groups') { windows ||= await listWindows(tabs, GROUPS_FILE); groups = windows.filter((w) => w.title); }
    if (mode === 'groups' && !groups.length) { emit({ type: 'rows', id: m.id, final: true, note: `${NO_GROUPS}: search the open tabs, then ${GROUP_KEY}`, rows: [] }); continue; }
    if (mode === 'groups' && !q) { emit({ type: 'rows', id: m.id, final: true, note: howMany(), rows: currentLast(groups).map(row) }); continue; }
    if (mode === 'past' && !q) { const rows = closedFirst(past()); emit({ type: 'rows', id: m.id, final: true, note: past().length ? `${rows.length} past sessions` : 'there are no Claude Code sessions on this computer', rows: rows.map(row) }); continue; }
    if (!q) { everyTab(m.id); continue; }
    if (link) { emit({ type: 'rows', id: m.id, final: true, plain: true, ...matched(mode, q) }); continue; } // no model is asked about a link
    if (!m.now) emit({ type: 'rows', id: m.id, final: false, ...matched(mode, q) });
    timer = setTimeout(search, m.now ? 0 : SERVE_PAUSE, m.id, q, mode);
  }
  await leave();
}

// The artifacts for the panel: the list from before at once and the new one when it comes; the page of the highlighted
// artifact first, then the others one batch at a time, so that the next ones are there when the arrow reaches them.
function artifactReader(signal, emit, changed) {
  let cache = loadArtifacts(ARTIFACT_DIR), made = null, listing = null, problem = '', shown = null, wait, urgent = false, filling = false;
  const reading = new Set(), failed = new Map(); // ids
  const reload = () => { cache = loadArtifacts(ARTIFACT_DIR); made = null; };
  const missing = () => toRead(cache, (a) => reading.has(a.id) || failed.has(a.id));
  const tell = () => {
    const a = cache.items.find((x) => x.id === shown);
    if (!a) return;
    const page = cache.pages[a.id], fresh = pageOf(ARTIFACT_DIR, cache, a), copy = fresh || (page && existsSync(pageFile(ARTIFACT_DIR, a.id)));
    if (!canPreview(a)) emit({ type: 'page', page: a.id, state: 'none', note: `its content is kept in claude.ai; ${ENTER} opens it in the browser` });
    else if (copy) emit({ type: 'page', page: a.id, state: 'ready', dir: path.dirname(pageFile(ARTIFACT_DIR, a.id)), rev: page.at || 1, note: fresh ? (page.missing ? `${page.missing} of its files not shown` : a.kind === 'Docs' ? 'text only' : '') : failed.has(a.id) ? 'an older version' : 'an older version, reading the new one…' });
    else emit({ type: 'page', page: a.id, state: failed.has(a.id) ? 'none' : 'loading', note: failed.get(a.id) || (a.kind === 'Docs' ? 'reading the text, about 15 seconds…' : 'reading the page, about 8 seconds…') });
  };
  const read = async (list) => {
    list.forEach((a) => reading.add(a.id));
    try {
      const onPage = (id) => { reading.delete(id); reload(); if (id === shown) tell(); };
      for (const id of await fetchAny(ARTIFACT_DIR, list, { signal, onPage })) failed.set(id, `this page could not be read; ${ENTER} opens it in the browser`);
    } catch (e) { for (const a of list) if (reading.has(a.id)) failed.set(a.id, e.message); }
    list.forEach((a) => reading.delete(a.id));
    if (signal.aborted) return;
    reload(); changed();
    if (list.some((a) => a.id === shown)) tell();
  };
  const batch = (first) => { // an artifact and the ones of its kind that follow it in the list
    const all = missing().filter((a) => a.kind === first.kind), at = Math.max(0, all.findIndex((a) => a.id === first.id));
    return all.slice(at, at + BATCHES[first.kind]);
  };
  const urge = async () => {
    const a = missing().find((x) => x.id === shown);
    if (!a || urgent || signal.aborted) return;
    urgent = true;
    await read(batch(a));
    urgent = false;
    urge();
  };
  const fill = async () => {
    if (filling) return;
    filling = true;
    for (let next; !signal.aborted && (next = missing()[0]);) await read(batch(next));
    filling = false;
  };
  return {
    tabs: () => (made ||= cache.items.map((a) => asTab(ARTIFACT_DIR, cache, a))),
    reload,
    note: () => `${cache.items.length} artifacts${listing ? ' · checking for new ones…' : problem ? `, as of ${ago(Date.now() - cache.at)} · ${problem}` : ''}`,
    show(id) { shown = id; tell(); clearTimeout(wait); wait = setTimeout(urge, SERVE_PAUSE); },
    refresh() {
      if (listing) return;
      const none = () => changed(problem || 'no artifacts in this account');
      if (Date.now() - cache.at < LIST_AGE) { if (cache.items.length) fill(); else none(); return; }
      problem = '';
      listing = listArtifacts(ARTIFACT_DIR, { signal }).then(() => reload(), (e) => { problem = e.message; }).then(() => {
        listing = null;
        if (signal.aborted) return;
        if (!cache.items.length) { none(); return; }
        changed(); tell(); fill();
      });
    },
  };
}

// fiindz --panel [on|off]: build, install and start the Option+F panel, or remove it.
function runPanel(how) {
  if (process.platform !== 'darwin' && !WINDOWS) return fail('the panel is for macOS only');
  if (how !== 'on' && how !== 'off') return fail('use: fiindz --panel on   or   fiindz --panel off');
  if (WINDOWS) return panelOnWindows(how);
  const script = path.join(path.dirname(SELF), '..', 'panel', 'install.sh');
  const child = spawn('/bin/bash', [script, how, process.execPath, SELF], { stdio: 'inherit' });
  return new Promise((res) => child.on('close', (code) => { process.exitCode = code ?? 1; res(); }));
}

// The panel of Windows is part of the program in lib/win.mjs. It starts when you sign in, as on a Mac.
async function panelOnWindows(how) {
  try {
    if (how === 'off') { await win.panelOff(); return console.log('panel removed; its key is free again'); }
    const { hotkey, said } = await win.panelOn(SELF, loadConfig().hotkey);
    clearStatus();
    console.log(`panel on: press ${hotkey}, in any program${said ? `\n${yellow(said)}` : ''}`);
  } catch (e) { clearStatus(); fail(e.message); }
}
// fiindz --hotkey ctrl+alt+k: another key for the panel. On a Mac it is Option+F.
async function setHotkey(keys) {
  if (!WINDOWS) return fail('the key of the panel can be changed on Windows only; here it is Option+F');
  try {
    const name = await win.checkHotkey(keys);
    await keep({ hotkey: name });
    if (await win.panelRuns()) return panelOnWindows('on');
    console.log(`the key is ${name}; fiindz --panel on starts the panel`);
  } catch (e) { clearStatus(); fail(e.message); }
}

// fiindz --ai [on|off|openai|gemini|jev]: whether anything may go to a model, and to whose. Turning it on first says what that is, and asks.
async function runAi(cfg, how) {
  if (how === 'off') { try { await keep((c) => ({ ai: false, ...(SERVICES[askedOf(c)] && askedOf(c) !== 'openai' && { aiWith: askedOf(c) }) })); } catch (e) { return fail(e.message); } return console.log('AI is off: nothing goes to a model.'); }
  const was = askedOf(cfg), id = SERVICES[how] ? how : SERVICES[was] ? was : 'openai', { name, whose, writes, note } = SERVICES[id];
  const on = aiOn(cfg), now = on && id === was, all = now && cfg.aiFrames === true; // the frames came later
  const sent = [
    ['looking up a project', 'what you type, and of the projects that could be meant the folder, package name, README heading, whether it runs or is a copy, which file sets its port and the day of the last change'],
    writes && ['naming a project', 'when it is shown for the first time: its folder and the three above it, package name and description, README heading and page title'],
    ['searching the open tabs', "what you type, the time, and of every tab the title, folder, program, time of last use, latest recap (or Claude's last answer) and what you typed in it, shortened. Keys and passwords are masked by pattern, which can miss some"],
    writes && ['past sessions, artifacts', 'only what you type in the search, and which languages you use'],
    ['searching the frames', 'what you type, and the title and purpose of each frame, when the words alone do not find one. Those of others only after you have looked at them'],
    ['sorting your sessions', 'the topic, and of every session in its folders the title, folders, latest recap and what you typed, shortened. Masked as above, with e-mail addresses, phone numbers and bank accounts'],
    ['making a frame', 'the same of its session, and the commands that ran, the names of its files, MCP servers and skills and the addresses of the pages it opened, to mark what belongs in. Masked like the sessions'],
  ].filter(Boolean);
  const is = `AI is ${on ? `${green('on')}, with ${SERVICES[was].name}` : yellow('off')}${now && !all ? ', but not for frames yet' : ''}`, said = [!writes && `${name} decides here and writes nothing. So fiindz names projects by itself, and in past sessions and artifacts it looks only for the words you type: nothing is sent for these two.`, note].filter(Boolean);
  const wide = Math.min(process.stdout.columns || 120, 120);
  console.log(fitted(`${is}. ${now ? '' : on ? `With ${name} ` : 'When it is on, '}fiindz sends this to ${whose}, with your key:\n\n${sent.map(([what, words]) => `  ${bold(what)}${' '.repeat(28 - what.length)}${words}`).join('\n')}\n${said.map((s) => `\n${s}\n`).join('')}`, wide));
  if (how === 'show') return console.log(dim(`${all ? 'fiindz --ai off turns it off' : now ? 'fiindz --ai on turns it on for frames too, fiindz --ai off turns it off' : 'fiindz --ai on turns it on'}\nto ask another one: ${Object.keys(SERVICES).filter((x) => x !== id).map((x) => `fiindz --ai ${x}`).join(', ')}`));
  if (!all && !flags.yes) {
    if (!process.stdin.isTTY || !process.stdout.isTTY) return fail(`run fiindz --ai ${how} in a terminal, or add --yes`);
    if (!/^y(es)?$/i.test((await askLine(`turn it on${now ? ' for frames too' : on ? `, with ${name} instead of ${SERVICES[was].name}` : ''}? ${dim('[y/N]')} `)).trim())) return console.log(dim(on ? 'it stays as it is.' : 'it stays off.'));
  }
  const chosen = { ai: id === 'openai' ? true : id, aiFrames: true, ...(id !== was && { aiWith: id }) };
  try { await keep(chosen); } catch (e) { return fail(e.message); }
  const ai = aiSettings({ ...cfg, ...chosen }), turned = green(`AI is on, with ${name}`), has = Object.keys(SERVICES).filter((x) => x !== id && keyFor(cfg, x).key);
  console.log(fitted(ai.enabled ? `${turned} · key from ${ai.source}` : `${turned}, but there is ${ai.why}${has.map((x) => `. There is one for ${SERVICES[x].name}: fiindz --ai ${x}`).join('')}`, wide));
}

async function setAlias(cfg, args) {
  const [target, ...nameParts] = args;
  if (!target) { console.error('usage: fiindz --alias <path> <name>   (omit <name> to clear)'); process.exitCode = 2; return; }
  const abs = fullPath(target);
  const root = findRoot(abs) || abs;
  const name = nameParts.join(' ').trim();
  if (name && !existsSync(abs)) return fail(`no such folder: ${tilde(abs)}`);
  try { await keep(({ aliases = {} }) => ({ aliases: name ? { ...aliases, [root]: name } : Object.fromEntries(Object.entries(aliases).filter(([p]) => p !== root)) })); } catch (e) { return fail(e.message); }
  console.log(name ? `${bold(name)} ${dim('→')} ${root}` : `alias cleared for ${root}`);
}

// The panel of a Mac is made by fiindz --panel on, and stays as it was made when fiindz is updated. Is it the one of this fiindz?
function panelOnMac() {
  const read = (file) => { try { return readFileSync(file); } catch { return ''; } };
  const has = String(read(path.join(os.homedir(), 'Applications', 'Fiindz Panel.app', 'Contents', 'Info.plist')));
  const made = createHash('sha256').update(read(path.join(path.dirname(SELF), '..', 'panel', 'Panel.swift'))).digest('hex').slice(0, 16);
  return !has ? 'off (fiindz --panel on)' : has.includes(`<string>${made}</string>`) ? 'on · Option+F' : yellow('on, but older than this fiindz: fiindz --panel on makes it again');
}
// fiindz --update: what is the latest release, and with your yes it is installed. daily, off: whether fiindz looks by itself.
// A version of your own choice can be an older one, as a way back.
async function runUpdate(cfg, how) {
  if (how === 'daily' || how === 'off') {
    try { await keep({ updates: how === 'daily' }); } catch (e) { return fail(e.message); }
    return console.log(how === 'daily' ? 'fiindz asks GitHub once a day for the latest version, and says so when there is a newer one. Nothing is installed by itself. fiindz --update off ends it' : 'fiindz does not look for a newer version by itself any more');
  }
  let to = update.numbers(how)?.join('.');
  if (!to) {
    try { status('asking GitHub for the latest version…'); to = await update.latest(); } catch (e) { return fail(e.message); } finally { clearStatus(); }
    if (!update.newer(to, VERSION)) return console.log(`fiindz ${VERSION} is ${to === VERSION ? 'the latest version' : `newer than the latest release, ${to}`}`);
  } else if (to === VERSION) return console.log(`this is fiindz ${VERSION} already`);
  console.log(`${bold(`fiindz ${to}`)}, and this is ${VERSION}. What is in it: ${update.notes(to)}`);
  const { how: by, root } = await update.cameBy(SELF), mac = process.platform === 'darwin' && !panelOnMac().startsWith('off');
  if (by === 'folder') return console.log(`This one runs from a folder with the code, so git brings it: ${tilde(root)}${mac ? '\nThen, for the panel: fiindz --panel on' : ''}`);
  const line = update.installLine(to), all = [line, ...(mac ? ['fiindz --panel on'] : [])];
  if (by === 'other') return console.log(`It was not installed by the npm of this shell, so fiindz leaves it alone. By hand:\n${all.map((l) => `  ${l}`).join('\n')}`);
  console.log(`\n${all.map((l) => `  ${l}`).join('\n')}\n`);
  if (!flags.yes) {
    if (!process.stdin.isTTY || !process.stdout.isTTY) { console.log('To do it: fiindz --update --yes'); process.exitCode = 2; return; }
    if (!/^y(es)?$/i.test((await askLine(`do it? ${dim('[y/N]')} `)).trim())) return console.log('nothing has changed');
  }
  const code = await update.install(to);
  if (code) return fail(`npm did not finish (${code}), and what it says is above. By hand: ${line}`);
  const now = spawnSync(process.execPath, [SELF, '--version'], { encoding: 'utf8' }).stdout?.trim(); // the new one says it itself
  if (now !== to) return fail(`npm is done, but fiindz here is still ${now || 'not there'}. By hand: ${line}`);
  if (mac && spawnSync(process.execPath, [SELF, '--panel', 'on'], { stdio: 'inherit' }).status) return fail(`fiindz is ${to} now, but its panel could not be made. Once more: fiindz --panel on`);
  console.log(green(`fiindz ${to} is here`));
}
// Said at the end of a command that a person has typed, to those who have turned it on
async function sayIfOld(cfg) {
  if (!process.stdout.isTTY || !process.stderr.isTTY || flags.json || flags.pathOnly || flags.quiet) return;
  const is = await update.daily(cfg, VERSION);
  if (is) console.error(dim(`fiindz ${is} is out, and this is ${VERSION}: fiindz --update`));
}
async function doctor(ctx) {
  const idx = readJSON(INDEX_FILE, null), last = await update.latest({ wait: 3000 }).catch((e) => e);
  const lines = [
    `${bold('fiindz')} ${VERSION} · node ${process.version}`,
    `update  ${last instanceof Error ? `${last.message}, so nobody knows whether there is a newer one` : update.newer(last, VERSION) ? yellow(`${last} is out: fiindz --update`) : 'this is the latest version'}${ctx.cfg.updates === true ? ' · asked once a day' : ''}`,
    `config  ${tilde(CONFIG_FILE)}`,
    `roots   ${(ctx.cfg.roots || []).join(', ')}${ctx.cfg.exclude?.length ? dim(`  (excluding ${ctx.cfg.exclude.join(', ')})`) : ''}`,
    idx ? `index   ${idx.entries.length.toLocaleString()} projects from ${idx.files.toLocaleString()} config files · built ${ago(Date.now() - idx.builtAt)} in ${(idx.ms / 1000).toFixed(1)}s`
        : `index   ${yellow('not built yet')} (runs on first lookup, or: fiindz --reindex)`,
    ctx.ai.enabled ? `AI      ${green('on')} · model ${ctx.ai.model} · key from ${ctx.ai.source} · used for ties, loose queries ${ctx.ai.writes ? 'and names' : 'and open tabs'}${aiForFrames(ctx.cfg) ? ', and for frames' : ' · not for frames yet (fiindz --ai on)'}`
                   : `AI      ${yellow('off')} (${ctx.ai.why}) · exact lookups still work`,
    `names   ${Object.keys(ctx.names).length} learned · ${Object.keys(ctx.cfg.aliases).length} aliases`,
    ...(process.platform === 'darwin' ? [`panel   ${panelOnMac()}`] : []),
    ...(WINDOWS ? (await win.report()).map(([word, what, ok]) => `${word.padEnd(8)}${ok === false ? yellow(what) : what}`) : []),
  ];
  console.log(lines.join('\n'));
}

// fiindz --help as tables, in English or in Traditional Chinese (--zhtw). On Windows some words are other ones.
function help(lang = 'en', width = process.stdout.columns) {
  const h = HELP[lang], say = (t) => (WINDOWS ? h.windows.reduce((s, [a, b]) => s.replace(a, b), t) : t), prose = (text) => text.split('\n').flatMap((p) => wrapLine(p, (width || 120) - 1)).join('\n');
  const sections = h.sections.map((s) => ({ ...s, rows: (WINDOWS ? s.rows.flatMap((r) => (r[0] === 'fiindz --panel off' ? [r, h.hotkey] : [r])) : s.rows).map(([a, b]) => [a, say(b)]) }));
  const tables = listTables(sections.map((s) => [s.heads.map(say), s.rows]), width);
  return [prose(say(h.intro)), ...sections.map((s, i) => `${bold(say(s.title))}\n${tables[i]}`), prose(say(h.how)), 'by Hochien Wu'].join('\n\n');
}
// One line broken to fit `width` columns: between words, and in Chinese between two characters, but never before ，。）」 and the like.
const WIDE = '\\u2e80-\\u9fff\\uf900-\\ufaff\\uff00-\\uffef\\u3000-\\u303f', CLOSING = /^[，。、；：）」』！？]/;
function wrapLine(text, width) {
  const lines = []; let line = '', space = false, opening = '';
  for (let t of text.match(new RegExp(`[${WIDE}]|[^\\s${WIDE}]+|\\s+`, 'g')) || []) {
    if (/^\s/.test(t)) { space = !!line; continue; }
    if (/^[（「『]$/.test(t)) { opening += t; continue; } // goes with what comes after it
    t = opening + t; opening = '';
    if (line && CLOSING.test(t)) { // goes with what came before it, a character or a word
      space = false; if (strWidth(line + t) <= width) { line += t; continue; }
      const last = line.match(new RegExp(`(?:[^\\s${WIDE}]+|[${WIDE}])$`))?.[0] || '';
      if (last && last.length < line.length) { lines.push(line.slice(0, -last.length).trimEnd()); line = last + t; } else line += t;
      continue;
    }
    const more = line + (space ? ' ' : '') + t; space = false;
    if (line && strWidth(more) > width) { lines.push(line); line = t; } else line = more;
  }
  return [...lines, line + opening];
}
// Tables of [first, second] rows under a header, all with the same two columns, one string each. The first column stays on one
// line; the second is broken to fit the window, and a "\n" in it starts a new line. So nothing is lost or moved in any width.
function listTables(tables, width = process.stdout.columns) {
  const all = tables.flatMap(([head, rows]) => [head, ...rows]), one = Math.max(...all.map(([a]) => strWidth(a)));
  const two = Math.max(16, Math.min(Math.max(...all.flatMap(([, b]) => b.split('\n').map(strWidth))), (width || 120) - one - 8));
  const wrap = (text) => text.split('\n').flatMap((part) => wrapLine(part, two));
  const pad = (t, w) => t + ' '.repeat(Math.max(0, w - strWidth(t))), bar = dim('│'), rule = (l, m, r) => dim(`${l}${'─'.repeat(one + 2)}${m}${'─'.repeat(two + 2)}${r}`);
  const row = ([a, b], head) => wrap(b).map((t, i) => `${bar} ${pad(i ? '' : head ? dim(a) : a, one)} ${bar} ${pad(head ? dim(t) : t, two)} ${bar}`);
  return tables.map(([head, rows]) => [rule('┌', '┬', '┐'), ...row(head, true), rule('├', '┼', '┤'), ...rows.flatMap((r) => row(r)), rule('└', '┴', '┘')].join('\n'));
}

async function interactive(ctx) {
  if (!ctx.hasIndex()) {
    console.log(dim('First run: indexing your projects once. Later lookups are instant.'));
    await ctx.rebuild();
    const idx = await ctx.index();
    console.log(dim(`Indexed ${idx.entries.length.toLocaleString()} projects in ${(idx.ms / 1000).toFixed(1)}s.`));
  } else {
    ctx.index().catch(() => {});
  }
  const aiLine = ctx.ai.enabled ? green(`AI on · ${ctx.ai.model}`) : dim('AI off (fiindz --ai on)');
  console.log(`${bold('fiindz')} ${dim('paste a dev URL or port, or type a project name.')}  ${dim(':tty topic  :past topic  :ls running  :dev ports  :open 1,3  :kill 1,3  :active 10d  :reindex  :q quit')}  ${aiLine}`);

  const history = (() => { try { return readFileSync(HISTORY_FILE, 'utf8').split('\n').filter(Boolean).slice(0, 500); } catch { return []; } })();
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true, history, historySize: 500, removeHistoryDuplicates: true, escapeCodeTimeout: 50 });
  rl.setPrompt(`${cyan('fiindz')} ${dim('›')} `);
  rl.on('SIGINT', () => rl.close());
  rl.on('close', () => {
    try { mkdirSync(CACHE_DIR, { recursive: true, mode: 0o700 }); writeFileSync(HISTORY_FILE, (rl.history || []).join('\n'), { mode: 0o600 }); } catch {}
    process.stdout.write('\n');
    process.exit(0);
  });
  rl.prompt();
  const ask = (q) => new Promise((res) => rl.question(q, res));
  for await (const raw of rl) {
    const { flags: lf, rest } = parseArgs(raw.trim().split(/\s+/).filter(Boolean));
    const line = rest.join(' ');
    const word = rest[0] || '', wrong = notAnOption(rest, lf), before = [flags.noAi, ctx.ai];
    if (lf.noAi) { flags.noAi = true; ctx.ai = aiSettings(ctx.cfg); } // for this line
    try {
      if (/^(:?q|:?quit|:?exit)$/i.test(line)) { rl.close(); break; }
      else if (wrong) console.log(yellow(wrong));
      else if (/^:?tty$/i.test(word)) await runTty(ctx, rest.slice(1).join(' '), lf);
      else if (/^:?groups?$/i.test(word)) await runGroup(ctx, rest.slice(1).join(' '), lf);
      else if (/^:?busy$/i.test(word)) await runBusy({ ...lf, watch: false });
      else if (/^:?artifacts?$/i.test(word)) await runArtifacts(ctx, rest.slice(1).join(' '), lf);
      else if (/^:?past$/i.test(word)) await runPast(ctx, rest.slice(1).join(' '), lf);
      // here a # is safe: ":kill #1,#3", "kill 1,3", "-k 2-4"
      else if (lf.kill !== null || /^:?(k|kill)$/i.test(word)) {
        const extra = lf.kill !== null ? rest : rest.slice(1);
        await runKill(ctx, [lf.kill || '', ...extra].join(','), { ...lf, interactive: true }, ask);
      } else if (lf.open !== null || /^:?(o|open)$/i.test(word)) {
        // ":open 1,3", "open #1,#3", "o 2-4", or a bare "1,3" right after a list
        const extra = lf.open !== null ? rest : rest.slice(1);
        await runOpen(ctx, [lf.open || '', ...extra].join(','), { ...lf, interactive: true }, ask);
      } else if (rest.length && rest.every((w) => SEL_WORD.test(w)) && rest.some((w) => /[#,-]/.test(w))) {
        await runOpen(ctx, rest.join(','), { ...lf, interactive: true }, ask);
      } else if (lf.active !== null || /^:?(active|recent)$/i.test(word)) {
        await runActive(ctx, { ...lf, active: lf.active || '' }, lf.active !== null ? rest : rest.slice(1));
      }
      else if (/^:?dev$/i.test(line)) await runDev(ctx, { ...lf, dev: parseRange(null) });
      else if (lf.dev && !line) await runDev(ctx, lf);
      else if (/^(:?ls|:?running)$/i.test(line) || (lf.ls && !line)) await runLs(ctx, lf);
      else if (/^:?reindex$/i.test(line) || (lf.reindex && !line)) {
        const idx = await ctx.rebuild();
        console.log(dim(`Indexed ${idx.entries.length.toLocaleString()} projects in ${(idx.ms / 1000).toFixed(1)}s.`));
      } else if (/^(:?help|\?)$/i.test(line)) console.log(help());
      else if (artifactIn(line)) await runPast(ctx, line, lf);
      else if (line) await runOnce(line, ctx, lf);
    } catch (e) {
      clearStatus();
      console.log(yellow(`fiindz: ${e.message}`));
    } finally { [flags.noAi, ctx.ai] = before; }
    rl.prompt();
  }
}

async function main() {
  win.onFirstUse(status);
  if (WINDOWS && flags.json && !process.stdout.isTTY) { // see printPaths; JSON can do without those letters
    const { log } = console;
    console.log = (s) => log(String(s).replace(/[\u007f-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`));
  }
  if (/^frames?$/i.test(process.argv[2] || '')) { // has words and options of its own
    if (flags.noAi) { process.env.FIINDZ_AI = '0'; process.argv = process.argv.filter((a) => a !== '--no-ai'); }
    return import('../lib/frame/cli.mjs');
  }
  if (flags.help || flags.zhtw) return console.log(help(flags.zhtw ? 'zh' : 'en'));
  if (flags.version) return console.log(VERSION);
  try { if (!WINDOWS && statSync(CACHE_DIR).mode & 0o077) chmodSync(CACHE_DIR, 0o700); } catch {} // the lines of your scripts are in there
  const cfg = loadConfig();
  if (flags.alias) return setAlias(cfg, positional);
  const wrong = !flags.learnNames && notAnOption(positional, flags);
  if (wrong) return fail(wrong);
  if (flags.ai) return runAi(cfg, flags.ai);
  const ctx = makeCtx(cfg);
  if (Array.isArray(cfg.resumeArgs)) resumeArgs = cfg.resumeArgs.map(String);
  if (flags.learnNames) return learnNames(positional, ctx);
  if (flags.reindex) {
    const idx = await ctx.rebuild(flags.quiet);
    try { await fs.rm(REFRESH_MARK, { force: true }); } catch {}
    if (!flags.quiet && !positional.length) console.log(`indexed ${idx.entries.length.toLocaleString()} projects from ${idx.files.toLocaleString()} config files in ${(idx.ms / 1000).toFixed(1)}s`);
    if (!positional.length) return;
  }
  if (flags.doctor) return doctor(ctx);
  if (flags.update !== undefined) return runUpdate(cfg, flags.update);
  if (flags.panel) return runPanel(flags.panel);
  if (flags.hotkey !== undefined) return setHotkey(flags.hotkey);
  if (flags.kill !== null) return runKill(ctx, [flags.kill, ...positional].join(','));
  if (flags.open !== null) return runOpen(ctx, [flags.open, ...positional].join(','));
  // `fiindz open 1,3` / `fiindz kill 1,3`: the words, when list numbers follow (otherwise "open" is a name search)
  const verb = (positional[0] || '').toLowerCase();
  if ((verb === 'open' || verb === 'kill') && positional.length > 1 && positional.slice(1).every((w) => SEL_WORD.test(w))) {
    const sel = positional.slice(1).join(',');
    return verb === 'open' ? runOpen(ctx, sel) : runKill(ctx, sel);
  }
  if (verb === 'group' || verb === 'groups') return runGroup(ctx, positional.slice(1).join(' '));
  if (verb === 'past') return runPast(ctx, positional.slice(1).join(' '));
  if (verb === 'busy') return runBusy();
  if (verb === 'artifacts' || verb === 'artifact') return runArtifacts(ctx, positional.slice(1).join(' '));
  if (verb === 'tty') return flags.serve ? serveTty(ctx) : runTty(ctx, positional.slice(1).join(' '));
  if (flags.active !== null) return runActive(ctx);
  if (flags.dev) {
    if (positional.length) { console.error(`fiindz: --dev takes a port range like 3000-9999, not "${positional.join(' ')}"`); process.exitCode = 2; return; }
    return runDev(ctx);
  }
  if (flags.ls) return runLs(ctx);
  if (artifactIn(positional.join(' '))) return runPast(ctx, positional.join(' '));
  if (positional.length) { process.exitCode = (await runOnce(positional.join(' '), ctx)) ? 0 : 1; return; }
  if (!process.stdin.isTTY) {
    const input = await new Promise((res) => { let s = ''; process.stdin.setEncoding('utf8'); process.stdin.on('data', (d) => (s += d)); process.stdin.on('end', () => res(s)); });
    let any = false;
    for (const line of input.split('\n').map((l) => l.trim()).filter(Boolean)) any = (await runOnce(line, ctx)) || any;
    process.exitCode = any ? 0 : 1;
    return;
  }
  return interactive(ctx);
}

main().then(() => flags.update === undefined && !flags.doctor && !/^(frames?|tty)$/i.test(process.argv[2] || '') && sayIfOld(settings().c)).then(win.leave).catch((e) => { clearStatus(); console.error(`fiindz: ${e instanceof win.Told ? e.message : e.stack || e.message}`); process.exit(1); });
