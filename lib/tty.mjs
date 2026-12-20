// fiindz tty: the open tabs of Terminal.app or Windows Terminal, what each one is about, and which of them a loose
// description means.
// fiindz past: the same for every Claude Code session still on this disk, open or not (listSessions), and which of them
// made an artifact (makers).
//
// A tab running Claude Code is described by its session, not by its whole transcript (those run to 100+ MB):
//   tab → tty → claude pid → ~/.claude/sessions/<pid>.json → ~/.claude/projects/*/<sessionId>.jsonl
// and from that file only the title, the latest recap and the prompts the person typed. Transcripts are append-only,
// so each digest is cached with its byte offset and the next run reads only what was added.
//
// Ranking is one question to a model (ask.mjs) with many parts: the digests are the shared text, each tab gets a yes or no
// ("is this the tab they mean?"), and one more asks which of all tabs it is, in forward and reverse order because the order of the
// options moves the answer. Without it, a local word match does the ranking.

import { execFile } from 'node:child_process';
import { decide, inParts, parts, SERVICES } from './ask.mjs';
import { hide, word } from './frame/text.mjs';
import { LINUX, processes } from './linux.mjs';
import * as win from './win.mjs';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const HOME = os.homedir(), { WINDOWS } = win;
const CLAUDE_DIR = process.env.CLAUDE_CONFIG_DIR || path.join(HOME, '.claude');
const DIGEST_VERSION = 7; // what earlier ones kept was masked by fewer patterns
const KEEP_FIRST = 4, KEEP_LAST = 14; // typed prompts kept per tab: how it began, and what it is about now
const PROMPT_CHARS = 180, SUMMARY_CHARS = 320;

const run = promisify(execFile);
// lsof and ps write 北 as \xe5\x8c\x97 unless a language is set, and what macOS starts by itself, such as the panel, has none.
export const inUtf8 = () => (process.platform === 'darwin' ? { env: { ...process.env, LC_ALL: 'en_US.UTF-8' } } : {});
const sh = async (cmd, args) => {
  try { return (await run(cmd, args, { maxBuffer: 64 << 20, ...inUtf8() })).stdout; }
  catch (e) { return typeof e.stdout === 'string' ? e.stdout : ''; }
};
export const tilde = (p) => (p && (p === HOME || p.startsWith(HOME + path.sep)) ? `~${p.slice(HOME.length)}` : p && WINDOWS ? win.shortLinux(p) : p);
const clip = (s, n) => { const c = [...s]; return c.length > n ? `${c.slice(0, n - 1).join('')}…` : s; };

// ───────────────────────── text ─────────────────────────

// Nothing that looks like a credential leaves this machine (hide). What was typed and answered is kept without them too; a title is kept as
// it is, because it has to be found again in the bar of the terminal, and is masked when it is sent.
const textOf = (c) => (typeof c === 'string' ? c : (c || []).filter((b) => b.type === 'text').map((b) => b.text).join(' '));
function cleanPrompt(s) {
  return hide(s
    .replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, ' ')
    .replace(/<\/?[a-z][\w-]*(?:\s[^<>]*)?>/gi, ' ')
    .replace(/\[(?:Image|Pasted text|Request interrupted)[^\]]*\]|\(turn off recaps in \/config\)/g, ' ')
    .replace(/\s+/g, ' ').trim());
}
const FILLER = /^(y|yes|yep|no|ok|okay|sure|go|go on|go ahead|continue|proceed|do it|thanks?|thank you|好|好的|可以|繼續|對|是)[\s.!,。，！]*$/i;

// ───────────────────────── session digest ─────────────────────────

const emptyState = () => ({ v: DIGEST_VERSION, off: 0, cwd: null, via: null, title: null, recap: null, reply: null, first: [], last: [], typed: 0, at: null, artifacts: {}, calls: {} });

function addPrompt(st, raw, at, keep) {
  const t = cleanPrompt(raw);
  if (!t) return;
  st.typed++;
  if (at) st.at = at;
  if (FILLER.test(t)) return;
  const p = clip(t, PROMPT_CHARS);
  if (st.first.length < KEEP_FIRST) { st.first.push(p); return; }
  st.last.push(p);
  if (st.last.length > keep) st.last.shift();
}

// Big rows are tool output and images: look only at both ends of them.
const has = (b, s) => (b.length < 65536 ? b.includes(s) : b.subarray(0, 2048).includes(s) || b.subarray(-2048).includes(s));

// A session can only be resumed from the folder it was started in: the one its transcript folder is named after.
// On Windows c: is C:, and which of the two a program says depends on who started it: VS Code says c:, a terminal C:.
const slug = (p) => p.replace(/[^A-Za-z0-9]/g, '-');
export const folderOf = (cwd, dir) => (WINDOWS ? slug(cwd).toLowerCase() === dir.toLowerCase() : slug(cwd) === dir);

// The artifacts of a session: { id: [when, 1 it was made here | 0 it was changed here, when it first came up here] }. The row of
// a call says which tool it is (Claude Code's own, or a connector of claude.ai: artifacts, Claude Docs), and the row of its answer
// has the link. So the calls without an answer yet are kept: { id of the call: 1 a new artifact | 0 one that exists }.
const ARTIFACT_CALL = /"name":"(?:Artifact|[\w-]+__(?:publish_files|publish_version|edit_version|create_from_type)|[\w-]+Docs__(?:batch|update))"/;
// What came first says whether it was made here, because a later call of Claude Code looks the same as that of a new artifact.
// Of several changes the last one counts.
const joined = (a, b) => { if (!a) return b; const [first, then] = a[2] <= b[2] ? [a, b] : [b, a]; return first[1] ? first : [first[0] > then[0] ? first[0] : then[0], 0, first[2]]; };
function readArtifacts(st, line) {
  const content = (text) => { try { const d = JSON.parse(text); return { at: d.timestamp, blocks: Array.isArray(d.message?.content) ? d.message.content : [] }; } catch { return { blocks: [] }; } };
  if (has(line, '"tool_use"') && ARTIFACT_CALL.test(line.toString('latin1', 0, 65536))) {
    for (const { type, id, name, input } of content(line.toString('utf8')).blocks) {
      if (type !== 'tool_use' || !ARTIFACT_CALL.test(`"name":"${name}"`)) continue;
      if (name !== 'Artifact') st.calls[id] = /__create_from_type$/.test(name) || (/Docs__/.test(name) ? input?.container?.create : !input?.slug) ? 1 : 0;
      else if ((input?.action || 'publish') === 'publish') st.calls[id] = input?.url ? 0 : 1; // it also lists, reads and deletes
    }
    return;
  }
  let id;
  for (const c in st.calls) if (has(line, c)) id = c;
  if (!id || !has(line, '"tool_result"')) return;
  const { at, blocks } = content(line.toString('utf8')), answer = blocks.find((b) => b.tool_use_id === id);
  if (!answer) return; // a row that only mentions it
  const made = st.calls[id], it = answer.is_error ? null : artifactIn(textOf(answer.content));
  delete st.calls[id];
  if (it) st.artifacts[it] = joined(st.artifacts[it], [at || '', made, at || '']);
}

function readRow(st, line, dir, keep) {
  if (!st.cwd && has(line, '"cwd"')) {
    try { const { cwd, entrypoint } = JSON.parse(line.toString('utf8')); if (cwd && folderOf(cwd, dir)) { st.cwd = cwd; st.via = entrypoint || null; } } catch {}
  }
  const system = has(line, '"away_summary"'), title = has(line, '"ai-title"') || has(line, '"custom-title"');
  const queued = has(line, '"queued_command"'), user = has(line, '"type":"user"') && !has(line, '"type":"tool_result"');
  const assistant = !user && has(line, '"role":"assistant"') && has(line, '"type":"text"');
  if (!user) readArtifacts(st, line);
  if (!system && !title && !queued && !user && !assistant) return;
  let d;
  try { d = JSON.parse(line.toString('utf8')); } catch { return; }
  if (d.type === 'custom-title' && d.customTitle) { st.title = d.customTitle; st.named = true; }
  else if (d.type === 'ai-title' && d.aiTitle && !st.named) st.title = d.aiTitle;
  else if (d.type === 'system' && d.subtype === 'away_summary') st.recap = clip(cleanPrompt(String(d.content || '')), SUMMARY_CHARS);
  else if (d.isSidechain || d.isMeta || d.isCompactSummary) return;
  else if (d.type === 'attachment' && d.attachment?.type === 'queued_command') {
    // typed while Claude was still working
    if (d.attachment.origin?.kind === 'human') addPrompt(st, textOf(d.attachment.prompt), d.attachment.timestamp || d.timestamp, keep);
  } else if (d.type === 'user') {
    // rows without an origin come from older versions; those that start with a tag are not typed
    const t = textOf(d.message?.content);
    if (d.origin ? d.origin.kind === 'human' : !/^\s*</.test(t)) addPrompt(st, t, d.timestamp, keep);
  } else if (d.type === 'assistant') {
    const t = textOf(d.message?.content).trim();
    if (t) { st.said = t; st.recap = null; } // a recap describes the turns before it
  }
}

async function digest(file, prev, keep = KEEP_LAST, read = readRow) {
  const dir = path.basename(path.dirname(file));
  const size = (await fs.stat(file)).size;
  const st = prev && prev.v === DIGEST_VERSION && prev.off <= size ? structuredClone(prev) : emptyState();
  if (st.off === size) return st;
  const fh = await fs.open(file, 'r');
  try {
    const chunk = Buffer.allocUnsafe(8 << 20);
    let rest = [];
    for (let pos = st.off; pos < size;) {
      const { bytesRead } = await fh.read(chunk, 0, Math.min(chunk.length, size - pos), pos);
      if (!bytesRead) break;
      pos += bytesRead;
      const buf = chunk.subarray(0, bytesRead);
      let a = 0;
      for (let nl = buf.indexOf(10); nl !== -1; nl = buf.indexOf(10, a)) {
        const part = buf.subarray(a, nl);
        const line = rest.length ? Buffer.concat([...rest, part]) : part;
        rest = [];
        read(st, line, dir, keep);
        st.off += line.length + 1; // a half-written last line is read again next time
        a = nl + 1;
      }
      if (a < bytesRead) rest.push(Buffer.from(buf.subarray(a)));
    }
  } finally { await fh.close(); }
  if (st.said) { st.reply = clip(cleanPrompt(st.said), SUMMARY_CHARS); delete st.said; } // only the last answer is kept, so only that one is cleaned
  return st;
}

// ───────────────────────── open tabs ─────────────────────────

const JXA_LIST = `ObjC.import('CoreGraphics');const T=Application('Terminal');const seen={};
ObjC.deepUnwrap(ObjC.castRefToObject($.CGWindowListCopyWindowInfo(1,0))).forEach(w=>seen[w.kCGWindowNumber]=1);
T.running()?(()=>{const id=T.windows.id();return JSON.stringify({id,shown:id.map(i=>!!seen[i]),bounds:T.windows.bounds(),
tty:T.windows.tabs.tty(),title:T.windows.tabs.customTitle(),mini:T.windows.miniaturized(),front:T.windows.frontmost()})})():'null'`;

// Where Claude Code keeps its sessions: in one folder, and on Windows in one more for each Linux that runs in WSL.
// → [{ dir, id: how fiindz writes a process number from there, path: how this computer writes a folder from there }]
const here = { dir: CLAUDE_DIR, id: (pid) => pid, path: WINDOWS ? win.exact : (p) => p };
const homes = async () => (WINDOWS ? [here, ...(await win.running()).map((l) => ({ dir: l.claudeDir, id: (pid) => `${l.name}:${pid}`, path: l.path }))] : [here]);
async function sessionFiles() {
  const files = new Map();
  for (const home of await homes()) {
    let names = [];
    try { names = readdirSync(path.join(home.dir, 'sessions')).filter((n) => /^\d+\.json$/.test(n)); } catch {}
    for (const n of names) files.set(home.id(parseInt(n, 10)), { home, file: path.join(home.dir, 'sessions', n) });
  }
  return files;
}

export function transcriptOf(sessionId) {
  for (const dir of [CLAUDE_DIR, ...win.linuxes().map((l) => l.claudeDir)]) {
    const root = path.join(dir, 'projects');
    if (!existsSync(root)) continue; // Claude Code has not been asked anything here yet
    for (const d of filesIn(root)) {
      const f = path.join(root, d, `${sessionId}.jsonl`);
      if (existsSync(f)) return f;
    }
  }
  return null;
}

// An artifact's link has its id in one of two ways: as a UUID, or the same number in the 58 letters and digits that cannot be
// mistaken for each other. → the UUID of the first link in this text, or null
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const ARTIFACT_LINK = /claude\.ai\/(?:code\/)?artifact\/(?:([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})|([1-9A-HJ-NP-Za-km-z]{16,22}))(?![\w-])/;
export function artifactIn(text) {
  const [, uuid, short] = ARTIFACT_LINK.exec(text) || [];
  if (!short) return uuid || null;
  const n = [...short].reduce((sum, c) => sum * 58n + BigInt(B58.indexOf(c)), 0n).toString(16).padStart(32, '0');
  return n.length > 32 ? null : n.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
}

// The terminal fiindz itself runs in, so that it never offers the tab you are typing in.
function ownTty(procs) {
  for (let p = procs.get(process.pid), i = 0; p && i < 40; p = procs.get(p.ppid), i++) if (p.tty !== '??') return p.tty;
  return null;
}

// The caches keep digests (typed prompts, redacted), so they are readable by the owner only.
function loadCache(file) { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return {}; } }
function saveCache(file, data) {
  const tmp = `${file}.${process.pid}.tmp`;
  try {
    mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    writeFileSync(tmp, JSON.stringify(data), { mode: 0o600 });
    renameSync(tmp, file);
  } catch { try { rmSync(tmp, { force: true }); } catch {} }
}

const plainTitle = (t) => (t || '').replace(/^[^\p{L}\p{N}#/~"'(]+/u, '').trim(); // without the sign Claude Code turns while it works
async function windowsTabs() {
  const files = await sessionFiles();
  return (await win.tabs((pid) => files.has(pid))).map((t) => ({ ...t, title: plainTitle(t.title), from: t.process === 'claude' ? files.get(t.pid) : undefined }));
}
async function terminalTabs() {
  const [listed, ps] = await Promise.all([
    run('osascript', ['-l', 'JavaScript', '-e', JXA_LIST], { timeout: 60000 }).then((r) => r.stdout, (e) => {
      throw new Error(e.killed ? 'macOS is waiting for an answer: look for a window asking about controlling Terminal' : /-1743|not authori[sz]ed/i.test(String(e.stderr))
        ? 'macOS blocked access to Terminal: System Settings → Privacy & Security → Automation, switch Terminal on'
        : `cannot list Terminal tabs (${String(e.stderr || e.message).trim().slice(0, 160)})`);
    }),
    sh('ps', ['-A', '-o', 'pid=,ppid=,tty=,stat=,comm=']),
  ]);
  const T = JSON.parse(listed);
  if (!T) return [];
  const procs = new Map();
  for (const l of ps.split('\n')) {
    const m = l.match(/^\s*(\d+)\s+(\d+)\s+(\S+)\s+(\S+)\s+(.*)$/);
    if (m) procs.set(Number(m[1]), { pid: Number(m[1]), ppid: Number(m[2]), tty: m[3], stat: m[4], comm: path.basename(m[5]) });
  }
  const mine = ownTty(procs);
  const tabs = [];
  T.id.forEach((windowId, w) => (T.tty[w] || []).forEach((dev, t) => {
    if (!dev) return;
    const tty = path.basename(dev);
    const on = [...procs.values()].filter((p) => p.tty === tty);
    const claude = on.find((p) => p.comm === 'claude');
    const front = on.filter((p) => p.stat.includes('+')).pop() || on.pop();
    tabs.push({
      tty, windowId, order: w, shown: T.shown[w], frame: Object.values(T.bounds[w] || {}).join(), minimized: !!T.mini[w], front: !!T.front[w], self: tty === mine, pid: (claude || front)?.pid ?? null, process: (claude || front)?.comm ?? null,
      title: plainTitle(T.title[w]?.[t]),
    });
  }));
  return tabs;
}

export async function listTabs(cacheFile) {
  const cache = loadCache(cacheFile), next = {}, tabs = await (WINDOWS ? windowsTabs() : terminalTabs());
  await Promise.all(tabs.map(async (tab) => {
    let s = null;
    const { home, file: own } = tab.from || { home: here, file: path.join(CLAUDE_DIR, 'sessions', `${tab.pid}.json`) };
    delete tab.from;
    if (tab.process === 'claude') { try { s = JSON.parse(readFileSync(own, 'utf8')); } catch {} }
    tab.claude = !!s;
    if (!s) {
      if (WINDOWS) return; // its folder came with the list
      const out = tab.pid ? await sh('lsof', ['-a', '-p', String(tab.pid), '-d', 'cwd', '-Fn']) : '';
      tab.cwd = out.split('\n').find((l) => l.startsWith('n'))?.slice(1) || null;
      return;
    }
    tab.cwd = home.path(s.cwd); tab.sessionId = s.sessionId; tab.status = s.status || null;
    const file = transcriptOf(s.sessionId);
    if (!file) return; // opened, nothing asked yet
    const d = await digest(file, cache[file]);
    next[file] = d;
    tab.title = d.title || s.name || tab.title;
    tab.recap = d.recap; tab.reply = d.reply; tab.prompts = [...d.first, ...d.last]; tab.typed = d.typed; tab.usedAt = d.at;
  }));
  saveCache(cacheFile, next);
  // a fixed order keeps the request identical between searches, so the API can reuse its prompt cache
  return tabs.sort((a, b) => a.tty.localeCompare(b.tty));
}

// ───────────────────────── past sessions ─────────────────────────

// every claude that runs now: [{ pid, tty }]. pids: the ones that left a session file; Windows is only asked about those
async function claudes(pids) {
  if (WINDOWS) return [...await win.panesOf(pids)].filter(([, p]) => /^(claude|node|bun)/i.test(p.name)).map(([pid, { tty }]) => ({ pid, tty }));
  if (LINUX) return [...processes().values()].filter((p) => p.name === 'claude' || /^(\S*\/)?(node\s+)?\S*\/?claude(\s|$)/.test(p.cmd)).map(({ pid, tty }) => ({ pid, tty }));
  return (await sh('ps', ['-A', '-o', 'pid=,tty=,comm='])).split('\n').map((l) => l.match(/^\s*(\d+)\s+(\S+)\s+(.*)$/)).filter((m) => m && path.basename(m[3]) === 'claude')
    .map((m) => ({ pid: Number(m[1]), tty: m[2].startsWith('?') ? null : m[2] }));
}

// sessionId → { pid, tty } for the sessions a running claude process has open; tty is null outside a terminal.
export async function openSessions() {
  const files = await sessionFiles(), open = new Map(), tty = new Map();
  for (const c of await claudes([...files.keys()])) tty.set(c.pid, c.tty);
  for (const [pid, { file }] of files) {
    if (!tty.has(pid)) continue; // left over from a process that has ended
    try { open.set(JSON.parse(readFileSync(file, 'utf8')).sessionId, { pid, tty: tty.get(pid) }); } catch {}
  }
  return open;
}

// The sessions in which Claude is at work at this moment: thinking, writing or running a tool. Claude Code keeps this in
// ~/.claude/sessions/<pid>.json itself: "busy" from the question to the end of the answer, "idle" while it waits.
// Checked 2026-12-17: 5 busy of 46 open, all 5 had written to their transcript in the last 10 seconds.
export async function workingSessions() {
  const busy = new Map();
  let open = 0;
  for (const [pid, { home, file }] of await sessionFiles()) {
    if (typeof pid === 'string' ? !win.inLinux(pid) : !win.isAlive(pid)) continue; // left over from a process that has ended
    let s;
    try { s = JSON.parse(readFileSync(file, 'utf8')); } catch { continue; }
    if ((s.kind && s.kind !== 'interactive') || /^sdk/.test(s.entrypoint || '')) continue; // claude -p and the like: nobody has it open
    open++;
    if (s.status === 'busy') busy.set(pid, { pid, sessionId: s.sessionId, title: s.name || path.basename(s.cwd || ''), cwd: home.path(s.cwd) || null, since: s.statusUpdatedAt || Date.now(), app: s.entrypoint || 'cli' });
  }
  // a pid can be given to another program after a crash, so ask what these really are
  const list = busy.size ? (await claudes([...busy.keys()])).filter((c) => busy.has(c.pid)).map((c) => ({ ...busy.get(c.pid), tty: c.tty })) : [];
  return { open, list: list.sort((a, b) => a.since - b.since) };
}

const filesIn = (dir, how) => { try { return readdirSync(dir, how); } catch { return []; } }; // none in a folder that may not be read
// The agents a session has started write files of their own, in a folder with the name of the session.
function helpers(file) {
  const dir = path.join(file.slice(0, -'.jsonl'.length), 'subagents');
  return filesIn(dir, { recursive: true }).filter((n) => n.endsWith('.jsonl')).map((n) => path.join(dir, n));
}
// Every Claude Code session on this disk. past: the person typed something in it, so it belongs in the past sessions; the
// others are claude -p, run by a script. Nothing is dropped from the middle here (keep: Infinity), because the word match
// should find a topic that came up once, halfway. signal: stop reading, nobody waits for it any more.
export async function listSessions(cacheFile, progress = () => {}, signal) {
  const files = [], used = (await homes()).map((home) => ({ home, root: path.join(home.dir, 'projects') })).filter(({ root }) => existsSync(root));
  if (!used.length) return []; // Claude Code was never used here
  for (const { home, root } of used) for (const d of filesIn(root, { withFileTypes: true })) {
    if (d.isDirectory()) for (const n of filesIn(path.join(root, d.name))) if (n.endsWith('.jsonl')) files.push({ home, file: path.join(root, d.name, n) });
  }
  const cache = loadCache(cacheFile), next = {}, all = [];
  const open = await openSessions();
  let i = 0, done = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (i < files.length && !signal?.aborted) {
      const { home, file } = files[i++];
      let d;
      try { d = await digest(file, cache[file], Infinity); } catch { continue; } // cleaned up meanwhile
      next[file] = d;
      const artifacts = { ...d.artifacts };
      for (const f of helpers(file)) {
        try { next[f] = await digest(f, cache[f], 0, readArtifacts); } catch { continue; }
        for (const [id, it] of Object.entries(next[f].artifacts)) artifacts[id] = joined(artifacts[id], it);
      }
      progress(++done, files.length);
      const sessionId = path.basename(file, '.jsonl'), prompts = [...d.first, ...d.last];
      all.push({ claude: true, past: d.typed > 0 && d.via !== 'sdk-cli', artifacts, sessionId, file, title: d.title || clip(prompts[0] || '', 60), cwd: home.path(d.cwd), recap: d.recap, reply: d.reply, prompts, typed: d.typed, usedAt: d.at, open: open.get(sessionId) || null });
    }
  }));
  signal?.throwIfAborted();
  saveCache(cacheFile, next);
  return all.sort((a, b) => a.sessionId.localeCompare(b.sessionId));
}

// The sessions that had a hand in an artifact, the one to go back to first: the one that made it, and after it, or when that one
// is deleted, those that changed it, the latest first. → [{ session, made }]
export function makers(sessions, artifact) {
  const found = sessions.filter((s) => s.artifacts[artifact]).map((session) => ({ session, at: session.artifacts[artifact][0], made: !!session.artifacts[artifact][1] }));
  return found.sort((a, b) => b.made - a.made || (a.made ? a.at.localeCompare(b.at) : b.at.localeCompare(a.at)) || String(b.session.usedAt || '').localeCompare(String(a.session.usedAt || ''))); // a copy of a session has the same moment
}

// The open tabs among them, as a search finds them.
export const tabsBehind = (tabs, sessions, artifact) => makers(sessions, artifact).flatMap(({ session }) => tabs.filter((t) => t.sessionId === session.sessionId)).map((tab) => ({ tab, score: 1 }));

// Other words for a search: translations (people mix their own language with English), synonyms, technical names. Only the
// search itself is sent, never anything from a session. Measured on 26 searches over 357 sessions (2026-12-16): the right
// session was in the first five 24 times with these words, 21 times without. They have to be written, so only OpenAI is asked.
const TERMS = { type: 'object', additionalProperties: false, required: ['terms'], properties: { terms: { type: 'array', items: { type: 'string' } } } };
export async function otherWords(query, key, languages, signal = AbortSignal.timeout(6000)) {
  const all = languages.join(', '), translate = languages.length > 1 ? `the translation of each word into the other language${languages.length > 2 ? 's' : ''} (${languages.join(' or ')}), and ` : '';
  const res = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, signal,
    body: JSON.stringify({
      model: SERVICES.openai.model, reasoning: { effort: 'none' }, max_output_tokens: 400, store: false, input: query,
      instructions: `A person searches their own past coding agent sessions by words. The sessions are in ${all}${languages.length > 1 ? ' or a mix' : ''}. For the search given, list other words that the same session could contain instead: ${translate}close synonyms, short forms and technical names. Single words or short terms, most likely first, 6 to 14 of them. Do not repeat the given words and add no general words such as project, code or page.`,
      text: { format: { type: 'json_schema', name: 'terms', strict: true, schema: TERMS } },
    }),
  });
  const out = await res.json();
  if (!res.ok) throw new Error(`OpenAI HTTP ${res.status} ${String(out.error?.message || '').slice(0, 120)}`);
  return JSON.parse(out.output.flatMap((o) => o.content || []).map((c) => c.text || '').join('')).terms;
}

// ───────────────────────── ranking ─────────────────────────

const localTime = (iso) => { const d = new Date(iso); return Number.isNaN(+d) ? '' : `${d.toLocaleDateString('sv')} ${d.toTimeString().slice(0, 5)}`; };

export function describe(tab, id) {
  const head = [`## ${id}: ${hide(tab.title || '(no title)')}`, `folder ${tilde(tab.cwd) || '?'}`];
  if (!tab.claude) return `${head.join(' | ')} | a plain terminal running ${tab.process || 'a shell'}`;
  if (!tab.typed) return `${head.join(' | ')} | a new Claude Code session, nothing asked yet`;
  head.push(`last used ${localTime(tab.usedAt)}`);
  const lines = [head.join(' | ')];
  if (tab.recap || tab.reply) lines.push(`Now: ${tab.recap || tab.reply}`);
  lines.push('The person asked, oldest first:', ...tab.prompts.map((p) => `- ${p}`));
  return lines.join('\n');
}

const CJK = /[぀-ヿ㐀-鿿]/;
const STOP = new Set(['the', 'a', 'an', 'of', 'to', 'in', 'on', 'for', 'and', 'or', 'is', 'was', 'i', 'my', 'me', 'we', 'one', 'that', 'this', 'with', 'where',
  'which', 'what', 'about', 'tab', 'tabs', 'terminal', 'tty', 'find', 'session', 'did', 'do', 'it', 'at', 'from']);
const fold = (s) => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
function words(q) {
  const out = new Set();
  for (const w of fold(q).split(/[^\p{L}\p{N}]+/u).filter(Boolean)) {
    for (const part of w.match(/[぀-ヿ㐀-鿿]+|[^぀-ヿ㐀-鿿]+/g) || []) {
      if (CJK.test(part)) { if (part.length < 3) out.add(part); else for (let i = 0; i + 2 <= part.length; i++) out.add(part.slice(i, i + 2)); }
      else if (part.length > 1 && !STOP.has(part)) out.add(part);
    }
  }
  return [...out];
}

// Every word typed is in the tab's title or folder: then it belongs to the topic, whatever the model thinks of it.
export function named(tab, query) {
  const q = words(query), at = fold(`${tab.title} ${tilde(tab.cwd) || ''}`);
  return q.length > 0 && q.every((w) => at.includes(w));
}

// Local word match (BM25): rarer words count more, a word that keeps coming back counts more than one mentioned once,
// and a hit in the title adds to it. `extra` holds other words for the same thing (synonyms); they count less.
const K = 1.2, B = 0.5, TITLE = 1.5, EXTRA = 0.5;
export function rankByWords(tabs, query, extra = []) {
  const typed = words(query), more = [...new Set(extra.flatMap(words))].filter((w) => !typed.includes(w));
  const docs = tabs.map((t) => ({ title: fold(t.title), lines: [t.recap, t.reply, ...(t.prompts || []), t.cwd, t.process].filter(Boolean).map(fold) }));
  const avg = docs.reduce((n, d) => n + d.lines.length, 0) / docs.length || 1;
  const score = (list) => {
    const idf = list.map((w) => Math.log(1 + tabs.length / (1 + docs.filter((d) => d.title.includes(w) || d.lines.some((l) => l.includes(w))).length)));
    const max = idf.reduce((x, y) => x + y, 0) * (TITLE + K + 1) || 1;
    return docs.map((d) => list.reduce((sum, w, i) => {
      const n = d.lines.reduce((c, l) => c + l.includes(w), 0);
      return sum + idf[i] * ((d.title.includes(w) ? TITLE : 0) + (n * (K + 1)) / (n + K * (1 - B + (B * d.lines.length) / avg)));
    }, 0) / max);
  };
  const a = score(typed), b = more.length ? score(more) : null;
  return tabs.map((tab, i) => ({ tab, score: a[i] + (b ? b[i] * EXTRA : 0) }))
    .filter((r) => r.score > 0).sort((x, y) => y.score - x.score || String(y.tab.usedAt).localeCompare(String(x.tab.usedAt)));
}

const BEST = 6; // of so many it is asked which one it is, when there are too many tabs to be asked about at once
// who: { id, key } → { rows: [{ tab, could: it can be the one, best: it is rather this than the others, score }], the first first, tokens, model }
export async function rankByDecisions(tabs, query, who, { signal = AbortSignal.timeout(20000) } = {}) {
  const ask = `The person is looking for one of these tabs and describes it as: "${query.replace(/"/g, "'")}". The words can be loose, misspelled, or in another language than the tab. It is now ${localTime(new Date())}.`;
  const name = (tab, none) => clip(hide(tab.title || none), 80), could = (tab, id) => `${ask} Is ${id} (${name(tab, 'no title')}) a tab they could mean: was the described thing worked on in it?`;
  let tokens = 0, model;
  const about = async (some, { each, which }) => {
    const ids = some.map((_, i) => `T${i + 1}`), of = ids.map((id, i) => [id, name(some[i], '(no title)')]), choose = `${ask} Which tab do they mean? Judge by what was worked on in the tab, not only by its title.`;
    const text = `These are the terminal tabs one person has open on their computer. Most run a coding agent; each is listed with its title, folder and what the person asked in it.\n\n${some.map((t, i) => describe(t, ids[i])).join('\n\n')}`;
    const got = await decide(who, text, [...(each ? ids.map((id, i) => ({ name: id, ask: could(some[i], id) })) : []), ...(which ? [{ name: 'forward', ask: choose, of }, { name: 'reverse', ask: choose, of: [...of].reverse() }] : [])], { signal, tries: 2 });
    tokens += got.tokens; ({ model } = got);
    return some.map((tab, i) => { const p = ['forward', 'reverse'].map((q) => got.answers.get(q)?.get(ids[i])).filter((x) => x !== undefined); return { tab, could: got.answers.get(ids[i]) ?? 0, best: p.length ? p.reduce((x, y) => x + y, 0) / p.length : null }; });
  };
  const whole = (some) => some.length === tabs.length;
  let rows = await inParts(parts(who, tabs, (t) => describe(t, 'T99'), (t) => could(t, 'T99') + name(t, '').repeat(2)), (some) => about(some, { each: true, which: whole(some) && tabs.length > 1 }), ([tab], e) => [{ tab, could: 0, best: 0, refused: e }]);
  const open = rows.filter((r) => !r.refused); if (!open.length && rows.length) throw rows[0].refused; // then it is the words of the person that it does not read
  if (open.length > 1 && open.every((r) => r.best === null)) {
    const few = open.sort((x, y) => y.could - x.could).slice(0, BEST), best = new Map((await about(few.map((r) => r.tab), { which: true })).map((r) => [r.tab, r.best]));
    rows = rows.map((r) => ({ ...r, best: best.get(r.tab) ?? 0 }));
  }
  rows = rows.map((r) => ({ ...r, best: r.best ?? r.could, score: (r.could + (r.best ?? r.could)) / 2 }));
  return { rows: rows.sort((x, y) => y.score - x.score || String(y.tab.usedAt).localeCompare(String(x.tab.usedAt))), tokens, model };
}

// ───────────────────────── go there ─────────────────────────

// Terminal.app counts each tab of a tab bar as its own window, so raising that window selects the tab.
const JXA_FOCUS = `function run([tty]){const T=Application('Terminal');const all=T.windows.tabs.tty();
for(let w=0;w<all.length;w++){const t=(all[w]||[]).indexOf('/dev/'+tty);if(t<0)continue;
const id=T.windows[w].id(),win=T.windows.byId(id);if(win.miniaturized())win.miniaturized=false;
if(all[w].length>1)win.selectedTab=win.tabs[t];win.frontmost=true;T.activate();return 'ok'}return 'gone'}`;
// A new tab in the front window, through Terminal's own service (AppleScript alone can only open windows).
const JXA_RUN = `ObjC.import('AppKit');function run([folder,command]){const T=Application('Terminal');
const ttys=()=>[].concat(...T.windows.tabs.tty());const before=ttys();
const p=$.NSPasteboard.pasteboardWithUniqueName;p.declareTypesOwner($(['NSFilenamesPboardType']),$());p.setPropertyListForType($([folder]),'NSFilenamesPboardType');
if($.NSPerformService('New Terminal Tab at Folder',p))for(let i=0;i<30;i++){delay(0.1);const all=T.windows.tabs.tty();
for(let w=0;w<all.length;w++)for(let t=0;t<all[w].length;t++)if(!before.includes(all[w][t])){T.doScript(command,{in:T.windows[w].tabs[t]});T.activate();return 'tab'}}
T.doScript(command);T.activate();return 'window'}`;
export const shq = (s) => (/^[\w@+:,./-][\w@%+=:,./-]*$/.test(s) ? s : word(s)); // %self is a word to fish, =ls one to zsh
// args: claude and what it is given, or nothing for an empty tab in that folder. own: it is another program, written out as it is
// They are typed into a shell, and there Ctrl-C and Return are keys, also between quotes. A folder that was cloned can be called anything
const KEY = /[\x00-\x1f\x7f-\x9f]+/g;
export async function runInNewTab(folder, args, own = false) {
  if (folder.search(KEY) >= 0) throw new Error('no tab is opened in a folder whose name has control characters in it');
  args &&= args.map((a) => a.replace(KEY, ' '));
  if (WINDOWS) return win.newTab(folder, args, own);
  const command = `cd ${shq(folder)}${args ? ` && ${args.map(shq).join(' ')}` : ''}`;
  return (await run('osascript', ['-l', 'JavaScript', '-e', JXA_RUN, folder, command], { timeout: 20000 })).stdout.trim();
}
const SPLITTER = path.join(HOME, 'Applications/Fiindz Panel.app/Contents/MacOS/FiindzPanel');

// ───────────────────────── groups: windows made by searching tabs and grouping them ─────────────────────────

// Terminal reports every tab as a window. Tabs of one real window share its frame, which settles it unless two windows
// lie exactly on top of each other (both zoomed, say); then the tab bars, read through Accessibility, tell them apart.
// A window is a group only when its tabs were grouped from a search; the search is its name (title). Every other window
// has title null and is never listed as a group: no name is made up for it.
export async function listWindows(tabs, namesFile) {
  const boxes = new Map();
  for (const t of [...tabs].sort((a, b) => a.order - b.order)) {
    const box = `${t.frame}${t.minimized ? ' min' : ''}`;
    boxes.set(box, [...(boxes.get(box) || []), t]);
  }
  let bars = [];
  if (existsSync(SPLITTER)) { try { bars = JSON.parse((await run(SPLITTER, ['--windows'], { timeout: 5000 })).stdout); } catch {} } // no permission: frames only
  const sets = [];
  for (const box of boxes.values()) {
    const heads = bars.filter((b) => b.tabs.length > 1 && box.some((t) => t.windowId === b.id));
    if (!bars.length || box.length === 1 || heads.some((h) => h.tabs.length === box.length)) { sets.push(box); continue; }
    const left = new Set(box);
    for (const h of heads) {
      const head = box.find((t) => t.windowId === h.id), set = [head];
      left.delete(head);
      const names = [...h.tabs];
      names.splice(Math.max(0, names.findIndex((n) => n.includes(head.title))), 1);
      for (const n of names) { const t = [...left].find((x) => x.title && n.includes(x.title)); if (t) { set.push(t); left.delete(t); } }
      sets.push(set);
    }
    for (const t of left) sets.push([t]);
  }
  const saved = loadNames(namesFile);
  return sets.map((set) => {
    const head = set.find((t) => t.shown) || set[0], latest = [...set].sort((a, b) => String(b.usedAt || '').localeCompare(String(a.usedAt || '')));
    // a name stays with a window as long as most of its tabs are from that group
    const own = saved.map((g) => ({ g, n: set.filter((t) => g.ids.includes(t.windowId)).length })).sort((a, b) => b.n - a.n)[0];
    return {
      claude: true, key: `w${head.windowId}`, title: own && own.n * 2 > set.length ? own.g.name : null, tabs: latest, head: head.windowId,
      minimized: head.minimized, here: set.some((t) => t.front), usedAt: latest[0].usedAt,
      cwd: [`${set.length} tab${set.length > 1 ? 's' : ''}`, head.minimized ? 'minimized' : '', set.some((t) => t.front) ? 'this window' : ''].filter(Boolean).join(' · '),
      recap: latest.map((t) => t.title || t.process || 'shell').join(' · '), prompts: latest.map((t) => tilde(t.cwd) || ''),
    };
  });
}
const loadNames = (file) => { const g = loadCache(file); return Array.isArray(g) ? g : []; };
// name: the search the tabs were found with. Without one the tabs are in no group (and leave the one they were in).
export function nameGroup(file, name, tabs, open) {
  const ids = tabs.map((t) => t.windowId), live = new Set(open.map((t) => t.windowId));
  const rest = loadNames(file).map((g) => ({ ...g, ids: g.ids.filter((i) => live.has(i) && !ids.includes(i)) })).filter((g) => g.ids.length);
  saveCache(file, name ? [...rest, { name, ids }] : rest);
}
// The groups in the order of the tabs found: a group is as good as its best tab.
export function rankGroups(groups, query, found) {
  const by = new Map(found.map((r) => [r.tab, r]));
  return groups.map((g) => {
    const hits = g.tabs.map((t) => by.get(t)).filter(Boolean).sort((a, b) => b.score - a.score), own = named({ title: g.title }, query);
    const order = [...hits.filter((r) => (r.could ?? r.score) >= 0.5).map((r) => r.tab)];
    return { tab: { ...g, recap: [...order, ...g.tabs.filter((t) => !order.includes(t))].map((t) => t.title || t.process || 'shell').join(' · ') },
      could: own ? 1 : hits[0]?.could, score: own ? 1 : hits[0]?.score ?? 0 };
  }).filter((r) => r.score > 0).sort((a, b) => b.score - a.score);
}
const JXA_ONLY = `function run([keep,...rest]){const T=Application('Terminal');const w=T.windows.byId(+keep);
if(!w.exists())return 'gone';if(w.miniaturized())w.miniaturized=false;w.frontmost=true;
for(const id of rest){const o=T.windows.byId(+id);if(o.exists()&&!o.miniaturized())o.miniaturized=true}
w.frontmost=true;T.activate();return 'ok'}`;
// Shows one group and minimizes every other window, whether it is a group or not.
export async function showGroup(group, windows) {
  if (WINDOWS) return win.only(group.tabs[0].frame, windows.filter((g) => g !== group && !g.minimized).map((g) => g.tabs[0].frame));
  const rest = windows.filter((g) => g !== group && !g.minimized).map((g) => String(g.head));
  return (await run('osascript', ['-l', 'JavaScript', '-e', JXA_ONLY, String(group.head), ...rest], { timeout: 20000 })).stdout.trim() === 'ok';
}

// Moves tabs into a window of their own (Splitter in panel/Panel.swift). → null, or what went wrong.
export async function splitTabs(tabs) {
  if (WINDOWS) return win.move(tabs.map((t) => t.tty));
  if (!existsSync(SPLITTER)) return 'moving tabs needs the panel app: fiindz --panel on';
  try { await run(SPLITTER, ['--split', ...tabs.map((t) => String(t.windowId))], { timeout: 85000 }); return null; }
  catch (e) { return e.killed ? 'Terminal took too long' : String(e.stderr || e.message).trim().split('\n').pop(); }
}
// ───────────────────────── close and delete ─────────────────────────

// All three answer with one object for each item, in order: {} when it is done, { why } when it is not.

const JXA_WHERE = `(()=>{const T=Application('Terminal');return JSON.stringify(T.running()?{id:T.windows.id(),tty:T.windows.tabs.tty()}:{id:[],tty:[]})})()`;
const JXA_CLOSE = `function run(ids){const T=Application('Terminal');for(const id of ids){const w=T.windows.byId(+id);if(w.exists()&&w.tabs.length<2)w.close({saving:'no'})}
delay(0.3);return JSON.stringify(ids.filter(id=>{const w=T.windows.byId(+id);return w.exists()&&w.visible()}))}`;
async function onTtys(ttys) {
  const out = new Map(ttys.map((t) => [t, []]));
  for (const l of (await sh('ps', ['-A', '-o', 'pid=,tty=,stat=,comm='])).split('\n')) {
    const m = l.match(/^\s*(\d+)\s+(\S+)\s+(\S+)\s+(.*)$/), comm = m && path.basename(m[4]).replace(/^-/, '');
    if (m && out.has(m[2]) && !m[3].startsWith('Z') && comm !== 'login') out.get(m[2]).push({ pid: Number(m[1]), comm, front: m[3].includes('+') }); // login (root's) ends with the shell
  }
  return out;
}
// Is in a tab without Claude what the list showed? Where it showed a shell, that one has to wait for a command; a program can have ended.
// front: { pid, name } of what is in front there now, pids: all that runs there
const SHELL = /^-?(?:ba|z|fi|da|k|tc|c|pw)?sh$|^(?:powershell|cmd|nu|xonsh)$/i;
const unchanged = (tab, front, pids) => !front || (SHELL.test(tab.process || '') ? front.pid === tab.pid : pids.includes(tab.pid) || SHELL.test(front.name || ''));
// Closes open tabs. What runs in them gets the hang-up signal, as when a tab is closed by hand, and Claude Code then ends
// its session properly; the tab is closed once nothing is left in it, so Terminal has nothing to ask about.
export async function closeTabs(tabs) {
  if (WINDOWS) return closeOnWindows(tabs);
  const { id, tty } = JSON.parse((await run('osascript', ['-l', 'JavaScript', '-e', JXA_WHERE], { timeout: 20000 })).stdout);
  const ttys = tabs.map((t) => t.tty), running = await onTtys(ttys);
  const why = tabs.map((t) => {
    const w = id.indexOf(t.windowId), on = running.get(t.tty), now = on.find((p) => p.comm === 'claude')?.pid, front = on.filter((p) => p.front).pop();
    const still = t.process === 'claude' ? now === t.pid : !now && unchanged(t, front && { pid: front.pid, name: front.comm }, on.map((p) => p.pid));
    if (t.self) return 'fiindz runs in it';
    if (w < 0) return null; // closed already
    // the list can be minutes old: close only what was shown
    return tty[w]?.length !== 1 || tty[w][0] !== `/dev/${t.tty}` || !still ? 'something else runs in it now; open the list again' : null;
  });
  const mine = tabs.filter((t, i) => !why[i] && id.includes(t.windowId));
  for (const t of mine) for (const p of running.get(t.tty)) { try { process.kill(p.pid, 'SIGHUP'); } catch {} }
  let left = running;
  for (const end = Date.now() + 8000; ;) {
    left = await onTtys(ttys);
    if (Date.now() > end || mine.every((t) => !left.get(t.tty).length)) break;
    await new Promise((r) => setTimeout(r, 150));
  }
  const empty = mine.filter((t) => !left.get(t.tty).length).map((t) => String(t.windowId));
  const open = empty.length ? JSON.parse((await run('osascript', ['-l', 'JavaScript', '-e', JXA_CLOSE, ...empty], { timeout: 20000 })).stdout) : [];
  return tabs.map((t, i) => {
    const still = mine.includes(t) && left.get(t.tty)[0], reason = why[i] || (still ? `${still.comm} did not stop` : open.includes(String(t.windowId)) ? 'Terminal did not close it' : null);
    return reason ? { why: reason } : {};
  });
}

// Windows Terminal closes a tab as its close button does: what runs there is told, and has a few seconds to end.
async function closeOnWindows(tabs) {
  const now = new Map((await windowsTabs()).map((t) => [t.windowId, t])), pid = (t) => (t.process === 'claude' ? t.pid : null);
  const still = (t, n) => pid(n) === pid(t) && (t.process === 'claude' || unchanged(t, n.pid && { pid: n.pid, name: n.process }, n.pids));
  const why = tabs.map((t) => (t.self ? 'fiindz runs in it' : now.has(t.windowId) && !still(t, now.get(t.windowId)) ? 'something else runs in it now; open the list again' : null));
  const mine = tabs.filter((t, i) => !why[i] && now.has(t.windowId)), done = mine.length ? await win.close(mine.map((t) => t.tty)) : [];
  return tabs.map((t, i) => (why[i] ? { why: why[i] } : done[mine.indexOf(t)] || {})); // not there any more: closed already
}

// Into the Trash, from where it can be put back.
export async function trash(...files) {
  if (WINDOWS) return win.trash(files);
  if (!existsSync('/usr/bin/trash')) throw new Error('this computer has no trash command (macOS 15 and later have it)');
  return run('/usr/bin/trash', ['-s', ...files], { timeout: 20000 });
}

// Deletes past sessions: the transcript, and the folder beside it with what its subagents and tools wrote.
export async function trashSessions(list) {
  const open = await openSessions();
  return Promise.all(list.map(async ({ sessionId, file }) => {
    if (open.has(sessionId)) return { why: 'it is open; close its tab first' };
    const beside = file.replace(/\.jsonl$/, '');
    try { await trash(file, ...(existsSync(beside) ? [beside] : [])); return {}; }
    catch (e) { return { why: String(e.stderr || e.message).trim().split('\n').pop() }; }
  }));
}

export async function focusTab(tty) {
  if (WINDOWS) return win.focus(tty);
  return (await run('osascript', ['-l', 'JavaScript', '-e', JXA_FOCUS, tty])).stdout.trim() === 'ok';
}
