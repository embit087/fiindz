// The sessions of the coding agents on this computer, in one shape whatever the agent: Claude Code and Codex so far.
//   { agent, id, file, title, cwd, began, at, recap, lines: what the person typed, places: { folder: how often it worked there } }
// and, for one session at a time, what that agent knew: its version and model, the code, the rules, the tools (knew).
// The files are the agents' own and change between versions, so a field that is not there is left empty, never guessed.
import { existsSync, readdirSync } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { folderOf } from '../tty.mjs';
import { clean, hash, load, placeOf, save, tilde } from './text.mjs';
import { askedIn } from './words.mjs';

export const HOME = os.homedir();
const VERSION = 5,
  KEEP = 400,
  LINE = 600;

// ───────────────────────── reading ─────────────────────────

// Calls row(line) for each line after `from`. A transcript only grows, so the next run goes on where this one stopped. → that place
async function rows(file, from, size, row) {
  const fh = await fs.open(file, 'r'),
    chunk = Buffer.allocUnsafe(4 << 20);
  let done = from,
    rest = [];
  try {
    for (let pos = from; pos < size;) {
      const { bytesRead } = await fh.read(chunk, 0, Math.min(chunk.length, size - pos), pos);
      if (!bytesRead) break;
      pos += bytesRead;
      const buf = chunk.subarray(0, bytesRead);
      let a = 0;
      for (let nl = buf.indexOf(10); nl !== -1; nl = buf.indexOf(10, a)) {
        const part = buf.subarray(a, nl),
          line = rest.length ? Buffer.concat([...rest, part]) : part;
        rest = [];
        done += line.length + 1;
        a = nl + 1; // a half-written last line is read again next time
        row(line);
      }
      if (a < bytesRead) rest.push(Buffer.from(buf.subarray(a)));
    }
  } finally {
    await fh.close();
  }
  return done;
}
// Big rows are tool output and pictures: look only at both ends of them.
const has = (b, s) => (b.length < 65536 ? b.includes(s) : b.subarray(0, 2048).includes(s) || b.subarray(-2048).includes(s));
const parse = (line) => {
  try {
    return JSON.parse(line.toString('utf8'));
  } catch {
    return null;
  }
};
const textOf = (c) =>
  typeof c === 'string'
    ? c
    : (c || [])
        .filter((b) => /text$/.test(b.type))
        .map((b) => b.text)
        .join(' ');

const FILLER = /^(y|yes|yep|no|ok|okay|sure|go|go on|go ahead|continue|proceed|do it|thanks?|thank you|好|好的|可以|繼續|對|是)[\s.!,。，！]*$/i;
function typed(st, raw, at) {
  const ours = askedIn(raw), // fiindz started it in a frame, and only the question at the end is of the person
    said = ours ? ours.said : raw;
  if (st.full) {
    const whole = clean(said, true);
    if (whole && !FILLER.test(whole)) st.full.push(whole);
    return;
  }
  const text = clean(said);
  if (!text && !ours) return;
  if (ours) st.inside ||= ours.owner ? `in the frame of ${ours.owner}` : 'in a frame';
  if (at) {
    st.at = at;
    st.began ||= at;
  }
  st.typed++;
  if (!text || FILLER.test(text)) return;
  if (st.lines.length < KEEP) st.lines.push(text.length > LINE ? `${text.slice(0, LINE - 1)}…` : text);
}

// Where it worked: the folder of each file it changed, and each folder it went to in a shell.
export const temporary = (p) =>
  /^(?:\/private)?\/(?:tmp|var\/(?:tmp|folders))\/|^\/dev\/shm\/|[\\/]AppData[\\/]Local[\\/]Temp[\\/]|[\\/]\.(?:claude|codex|cache)[\\/]|[\\/]scratchpad[\\/]/i.test(
    tilde(p),
  );
const CD =
    /(?:^|[\s;&|(])(?:cd|Set-Location)\s+(?:\/d\s+)?(?:"([^"]+)"|'([^']+)'|((?:~|\/|[A-Za-z]:[\\/]|\$(?:HOME|env:USERPROFILE)\b)[^\s;&|)"']*))/g,
  PATCH = /\*\*\* (?:Add|Update|Delete) File: ([^\n]+?)(?=\\n|\n|$)/g;
function place(st, p, folder = false) {
  let full = placeOf(String(p || '').trim());
  if (!path.isAbsolute(full)) {
    if (!st.cwd || !full) return;
    full = path.join(st.cwd, full);
  }
  if (temporary(full) || /[$`*]/.test(full)) return;
  const dir = folder ? path.normalize(full).replace(/(?<=.)[\\/]$/, '') : path.dirname(full);
  if (st.places[dir] || Object.keys(st.places).length < 300) st.places[dir] = (st.places[dir] || 0) + 1;
}
const shell = (st, command) => {
  for (const m of String(command || '').matchAll(CD)) place(st, m[1] || m[2] || m[3], true);
};

// ───────────────────────── Claude Code ─────────────────────────

const slug = (p) => p.replace(/[^A-Za-z0-9]/g, '-');
const claude = {
  name: 'Claude Code',
  files() {
    const root = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(HOME, '.claude'), 'projects'),
      found = [];
    if (existsSync(root))
      for (const d of readdirSync(root, { withFileTypes: true }))
        if (d.isDirectory())
          for (const n of readdirSync(path.join(root, d.name)))
            if (n.endsWith('.jsonl') && !n.startsWith('agent-')) found.push(path.join(root, d.name, n));
    return found;
  },
  id: (file) => path.basename(file, '.jsonl'),
  // where a session is kept, also one that has just been started
  fileOf(id, cwd) {
    const root = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(HOME, '.claude'), 'projects'),
      first = path.join(root, slug(cwd || ''), `${id}.jsonl`);
    if (existsSync(first)) return first;
    for (const d of existsSync(root) ? readdirSync(root) : []) {
      const f = path.join(root, d, `${id}.jsonl`);
      if (existsSync(f)) return f;
    }
    return null;
  },
  row(st, line, file) {
    if (!st.cwd && has(line, '"cwd"')) {
      const d = parse(line);
      if (d?.cwd && folderOf(d.cwd, path.basename(path.dirname(file)))) {
        st.cwd = placeOf(d.cwd);
        if (d.entrypoint === 'sdk-cli') st.script = true;
      }
    }
    const user = has(line, '"type":"user"') && !has(line, '"type":"tool_result"'),
      uses = has(line, '"type":"tool_use"');
    if (!user && !uses && !has(line, '"away_summary"') && !has(line, '-title"') && !has(line, '"queued_command"')) return;
    const d = parse(line);
    if (!d) return;
    if (d.type === 'custom-title' && d.customTitle) {
      st.title = clean(d.customTitle);
      st.named = true;
    } else if (d.type === 'ai-title' && d.aiTitle && !st.named) st.title = clean(d.aiTitle);
    else if (d.type === 'system' && d.subtype === 'away_summary') st.recap = clean(d.content).slice(0, LINE);
    else if (d.isSidechain || d.isMeta || d.isCompactSummary) return;
    else if (d.type === 'attachment' && d.attachment?.type === 'queued_command') {
      if (d.attachment.origin?.kind === 'human') typed(st, textOf(d.attachment.prompt), d.timestamp);
    } else if (d.type === 'user') {
      const t = textOf(d.message?.content);
      if (d.origin ? d.origin.kind === 'human' : !/^\s*</.test(t)) typed(st, t, d.timestamp);
    } else if (d.type === 'assistant')
      for (const b of d.message?.content || [])
        if (b.type === 'tool_use') {
          if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(b.name)) place(st, b.input?.file_path || b.input?.notebook_path);
          else if (b.name === 'Bash' || b.name === 'PowerShell') shell(st, b.input?.command);
        }
  },
  knew(k, line, file) {
    if (!has(line, '"type":"assistant"') && !has(line, '"attachment"') && !has(line, '"type":"user"')) return;
    claude.row(k, line, file);
    const d = parse(line);
    if (!d || d.isSidechain) return;
    const a = d.attachment || {};
    if (d.version) k.version = d.version;
    if (a.type === 'instructions') for (const f of a.files || []) k.rules.set(f.path, { path: f.path, text: f.content, notes: f.type === 'AutoMem' });
    if (a.type === 'session_context' && !k.commit) {
      const g = String(a.context?.gitStatus || '');
      k.commit = /Recent commits:\s*([0-9a-f]{7,40})\b/.exec(g)?.[1] || null;
      k.dirty = (/Status:\n([\s\S]*?)\n\nRecent/.exec(g)?.[1] || '').split('\n').filter((l) => l.trim() && l.trim() !== '(clean)').length;
    }
    if (a.type === 'environment') k.folders.push(...(a.snapshot?.additionalWorkingDirectories || []));
    if (a.type === 'skill_listing') (a.names || []).forEach((n, i) => k.digests.set(n, a.digests?.[i]));
    if (d.type !== 'assistant') return;
    if (d.message?.model && !d.message.model.startsWith('<')) k.model = d.message.model;
    if (d.effort) k.effort = d.effort;
    const said = textOf(d.message?.content).trim();
    if (said) k.last = said;
    for (const b of d.message?.content || [])
      if (b.type === 'tool_use') {
        const server = /^mcp__(.+?)__/.exec(b.name)?.[1],
          file = b.input?.file_path;
        if (server) k.servers.set(server, (k.servers.get(server) || 0) + 1);
        if (b.name === 'Skill' && b.input?.skill) k.skills.set(b.input.skill, (k.skills.get(b.input.skill) || 0) + 1);
        if (b.name === 'Read' && file) k.read.add(file);
        if (/^(Edit|Write|MultiEdit)$/.test(b.name) && file) k.changed.add(file);
        if (/^(Grep|Glob)$/.test(b.name) && b.input?.path) k.searched.add(path.resolve(d.cwd || k.cwd || HOME, b.input.path));
        if (b.name === 'WebFetch' && b.input?.url) k.links.set(b.input.url, (k.links.get(b.input.url) || 0) + 1);
        if (/^(Bash|PowerShell)$/.test(b.name)) {
          k.commands.push(b.input?.command || '');
          k.ran.push({ command: b.input?.command || '', cwd: d.cwd || k.cwd, ps: b.name === 'PowerShell' });
        }
      }
  },
  // A session that has the tools of fiindz, also where they were not added. They ask the person themselves, so Claude Code does not ask as well.
  // from: a copy of that session, which knows what was done in it
  withTools: ({ ask, from, servers, tools }) => ['claude', ...(from ? ['--resume', from] : []), ask, ...(from ? ['--fork-session'] : []), '--mcp-config', servers, '--allowedTools', tools.map((t) => `mcp__fiindz__${t}`).join()],
  // strict: for the frame of someone else.
  // Without ask it comes in another way: every program here can read the words that another one was started with.
  start: ({ ask, name, model, effort, dirs = [], id, settings, servers, strict }) => [
    'claude',
    ...(ask ? [ask] : []),
    '--name',
    name,
    ...(id ? ['--session-id', id] : []),
    ...(model ? ['--model', model] : []),
    ...(effort ? ['--effort', effort] : []),
    ...(strict ? STRICT : []),
    ...(settings ? ['--settings', settings] : []),
    ...(servers ? ['--mcp-config', servers] : []),
    ...(dirs.length ? ['--add-dir', ...dirs] : []),
  ], // --add-dir takes all that follows, so it is last
  // copy: the session itself stays as it is
  resume: (id, { ask, effort, settings, servers, copy, strict } = {}) => [
    'claude',
    '--resume',
    id,
    ...(ask ? [word(ask)] : []),
    ...(copy ? ['--fork-session'] : []),
    ...(effort ? ['--effort', effort] : []), // this one it does not remember
    ...(strict ? STRICT : []),
    ...(settings ? ['--settings', settings] : []),
    ...(servers ? ['--mcp-config', servers] : []),
  ],
};
// In the frame of someone else nothing counts that the person has set or installed for work of their own: no permission, no hook, no
// plugin, no server but those it is given. It has the tools that the work takes. The others reach further: into the other sessions of
// the person, or into the cloud. Glob and Grep are tools on Windows only, elsewhere the shell has them.
export const TOOLS = [
    ...['Bash', 'PowerShell', 'Read', 'Edit', 'Write', 'NotebookEdit', 'WebFetch', 'WebSearch'],
    ...['AskUserQuestion', 'EnterPlanMode', 'ExitPlanMode', 'TaskStop'],
    ...(process.platform === 'win32' ? ['Glob', 'Grep'] : []),
  ],
  STRICT = ['--permission-mode', 'default', '--restricted', '--strict-mcp-config', '--tools', TOOLS.join()];

// ───────────────────────── Codex ─────────────────────────

const codex = {
  name: 'Codex',
  files() {
    const root = path.join(process.env.CODEX_HOME || path.join(HOME, '.codex'), 'sessions'),
      found = [];
    const walk = (dir, depth) => {
      for (const d of existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : [])
        if (d.isDirectory() && depth) walk(path.join(dir, d.name), depth - 1);
        else if (d.name.endsWith('.jsonl')) found.push(path.join(dir, d.name));
    };
    walk(root, 3);
    return found;
  },
  id: (file) => /([0-9a-f]{8}-[0-9a-f-]{27})\.jsonl$/.exec(file)?.[1] || path.basename(file, '.jsonl'),
  fileOf: (id) => codex.files().find((f) => codex.id(f) === id) || null,
  row(st, line) {
    const meta = has(line, '"session_meta"'),
      user = has(line, '"role":"user"'),
      call = has(line, '_call"');
    if (!meta && !user && !call) return;
    const d = parse(line),
      p = d?.payload;
    if (!p) return;
    if (d.type === 'session_meta') {
      st.cwd ||= p.cwd && placeOf(p.cwd);
      if (typeof p.source === 'object' || p.source === 'exec') st.script = true;
    } // an agent started by an agent, or a script
    else if (p.type === 'message' && p.role === 'user') {
      const kinds = p.internal_chat_message_metadata_passthrough?.content_item_kinds || [];
      for (const [i, c] of (p.content || []).entries())
        if (c.text && (kinds[i] ? kinds[i] === 'user.text' : !/^\s*(<|# AGENTS\.md)/.test(c.text)))
          typed(st, c.text.replace(/^[\s\S]*?## My request for Codex:\s*/, ''), d.timestamp);
    } else if (/_call$/.test(p.type || '')) {
      const input = String(p.input || p.arguments || '');
      for (const m of input.matchAll(PATCH)) place(st, m[1]);
      shell(st, input.replaceAll('\\"', '"'));
      const dir = /"?workdir"?:\s*"([^"]+)"/.exec(input)?.[1];
      if (dir) place(st, dir, true);
    }
  },
  knew(k, line) {
    codex.row(k, line);
    const d = parse(line),
      p = d?.payload;
    if (!p) return;
    if (d.type === 'session_meta' && !k.version) {
      k.version = p.cli_version;
      k.commit = p.git?.commit_hash || null;
      k.branch = p.git?.branch || null;
    }
    if (d.type === 'turn_context') {
      k.model = p.model || k.model;
      k.effort = p.effort || k.effort;
    }
    if (p.type === 'message' && p.role === 'user')
      for (const c of p.content || []) {
        const m = /^# AGENTS\.md instructions for ([^\n]+)\n+<INSTRUCTIONS>\n?([\s\S]*?)\n?<\/INSTRUCTIONS>/.exec(c.text || '');
        if (m) {
          const file = path.join(m[1].trim(), 'AGENTS.md');
          k.rules.set(file, { path: file, text: m[2] });
        }
      }
    if (/_call$/.test(p.type || '')) {
      const input = String(p.input || p.arguments || ''),
        server = /^mcp__(.+?)__/.exec(p.name || '')?.[1];
      if (server) k.servers.set(server, (k.servers.get(server) || 0) + 1);
      for (const m of input.matchAll(PATCH)) k.changed.add(path.isAbsolute(m[1]) ? m[1] : path.join(k.cwd || '', m[1]));
      const cmd = /"cmd"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(input)?.[1];
      if (cmd) {
        const command = cmd.replaceAll('\\"', '"').replaceAll('\\n', '\n');
        k.commands.push(command);
        k.ran.push({ command, cwd: /"?workdir"?:\s*"([^"]+)"/.exec(input)?.[1] || k.cwd });
      }
    }
  },
  // strict: its commands change this one folder and have no network, and it asks before it goes further. off: what reaches beyond that
  // here, the MCP servers and the browser for example. There is no way to tell it which files it may read.
  start: ({ ask, model, effort, strict, off }) => [
    'codex',
    ...(model ? ['--model', model] : []),
    ...(effort ? ['-c', `model_reasoning_effort="${effort}"`] : []),
    ...(strict ? shutIn(off) : []),
    ask,
  ],
  resume: (id, { ask, copy, strict, off } = {}) => [
    'codex',
    copy ? 'fork' : 'resume',
    ...(strict ? shutIn(off) : []),
    id,
    ...(ask ? [word(ask)] : []),
  ],
};

const shutIn = (off = []) => [
  ...['--sandbox', 'workspace-write', '--ask-for-approval', 'on-request'],
  ...['sandbox_workspace_write.network_access=false', 'sandbox_workspace_write.writable_roots=[]', ...off].flatMap((o) => ['-c', o]),
];
const word = (ask) => (ask.startsWith('-') ? ` ${ask}` : ask); // a question, and no option
export const AGENTS = { claude, codex };

// ───────────────────────── all sessions ─────────────────────────

const empty = () => ({ v: VERSION, off: 0, cwd: null, title: null, recap: null, lines: [], typed: 0, places: {}, began: null, at: null });

// Every session in which a person typed something, newest first. scripts: also those that a program started
export async function sessions(cacheFile, progress = () => {}, { scripts = false } = {}) {
  const cache = load(cacheFile, {}),
    next = {},
    all = [],
    files = Object.entries(AGENTS).flatMap(([agent, a]) => a.files().map((file) => ({ agent, file })));
  let i = 0,
    done = 0;
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      while (i < files.length) {
        const { agent, file } = files[i++];
        let st;
        try {
          const { size } = await fs.stat(file),
            old = cache[file];
          st = old?.v === VERSION && old.off <= size ? old : empty();
          if (st.off < size) st.off = await rows(file, st.off, size, (line) => AGENTS[agent].row(st, line, file));
        } catch {
          continue;
        } // cleaned up meanwhile
        next[file] = st;
        progress(++done, files.length);
        if (!st.typed || (st.script && !scripts) || !st.cwd) continue;
        const { off, v, script, named, ...rest } = st;
        all.push({ agent, id: AGENTS[agent].id(file), file, ...rest, title: st.title || st.lines[0]?.slice(0, 60) || st.inside || 'no title' });
      }
    }),
  );
  save(cacheFile, next);
  return all.sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

// What the agent knew in one session, for the setup of a frame.
export async function knew(session) {
  const k = {
    ...empty(),
    full: [],
    cwd: session.cwd,
    version: null,
    model: null,
    effort: null,
    commit: null,
    branch: null,
    dirty: 0,
    rules: new Map(),
    skills: new Map(),
    digests: new Map(),
    servers: new Map(),
    read: new Set(),
    changed: new Set(),
    searched: new Set(),
    links: new Map(),
    folders: [],
    commands: [],
    ran: [],
    last: '',
  };
  await rows(session.file, 0, (await fs.stat(session.file)).size, (line) => AGENTS[session.agent].knew(k, line, session.file));
  return { ...k, rules: [...k.rules.values()].map((r) => ({ ...r, hash: hash(r.text) })) };
}
