// The setup behind a session (the agent, the code, the rules, the tools), the one of this computer, and what differs.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { CACHE_DIR } from '../config.mjs';
import { HOME } from './agents.mjs';
import { asked, discreet, FUNCTION, goesTo, partsOf, programAt, SCRIPTS, settings, spelledOut, unbracketed, wholesOf } from './shell.mjs';
import { alike, much, namedIn, nameOf, pathOf, printOf, usedIn } from './sources.mjs';
import { around, launch, startable, onPath } from './start.mjs';
import { hash, hide, load, quoted, real, tidied, tilde } from './text.mjs';

const run = (cmd, args, opts = {}) =>
  new Promise((done) =>
    execFile(cmd, args, { timeout: 15000, maxBuffer: 32 << 20, windowsHide: true, env: around(), ...opts }, (e, out) => done(e ? null : out)),
  );
// git never waits for a password, and not for one in a window either. It means the folder it is told, also when this was started by git.
const QUIET = {
    ...Object.fromEntries(
      Object.entries(around()).filter(([k]) => !/^GIT_(DIR|WORK_TREE|INDEX_FILE|COMMON_DIR|NAMESPACE|PREFIX|.*OBJECT.*)$/i.test(k)),
    ),
    GIT_TERMINAL_PROMPT: '0',
    GIT_ASKPASS: '',
    GCM_INTERACTIVE: 'never',
  },
  // A folder can come from somebody else with its .git, and the settings in there can name programs that git starts by itself.
  SAFELY = [
    'core.fsmonitor=false',
    'core.hooksPath=/dev/null',
    'log.showSignature=false',
    'protocol.ext.allow=never',
    'safe.bareRepository=explicit',
    'submodule.recurse=false',
  ].flatMap((x) => ['-c', x]),
  GIT = onPath('git') || 'git'; // by its whole name: Windows looks for a bare one in the folder you are in first
// Only looking: nothing is written in that folder, not even the index of git, nothing is fetched, and none of those programs is started.
export const git = async (dir, ...args) =>
  dir && existsSync(dir)
    ? ((
        await run(GIT, [...SAFELY, '-c', 'core.sshCommand=false', '-C', dir, ...args], {
          env: { ...QUIET, GIT_OPTIONAL_LOCKS: '0', GIT_NO_LAZY_FETCH: '1', GIT_LITERAL_PATHSPECS: '1' },
        })
      )?.trim() ?? null)
    : null;
// How many files were changed there and not committed. For that git reads them through the programs which the settings of the folder name
// for it, so these are taken out first, all but those of Git LFS. → null when it cannot be said
export async function changedIn(dir) {
  const all = await git(dir, 'config', '--includes', '--show-scope', '-z', '--list'),
    out = [];
  if (all === null) return null;
  const bits = all.split('\0');
  for (let i = 0; i + 1 < bits.length; i += 2) {
    const [name, value = ''] = bits[i + 1].split(/\n([^]*)/);
    if (!/^(local|worktree)$/.test(bits[i])) continue;
    if (/^lfs\.extension\./i.test(name)) return null;
    if (!/^filter\..+\.(clean|smudge|process|required)$/i.test(name)) continue;
    if (/^filter\.lfs\./.test(name) && /^(true|git-lfs (clean -- %f|smudge -- %f|filter-process))$/.test(value)) continue;
    if (name.includes('=')) return null;
    out.push('-c', `${name}=${/required$/i.test(name) ? 'false' : ''}`);
  }
  const said = await git(dir, ...out, 'status', '--porcelain', '--ignore-submodules=all');
  return said === null ? null : said.split('\n').filter(Boolean).length;
}
const within = (p, dir) => p === dir || p.startsWith(dir + path.sep);

// git@github.com:acme/shop.git and https://me:token@github.com/acme/shop → github.com/acme/shop. A folder is no address for others.
export function address(url) {
  const m = /^(?:[a-z+]+:\/\/)?(?:[^@/\s]+@)?([\w.-]+\.[a-z]{2,})(?::\d+(?=\/))?[:/]+(.+?)(?:\.git)?\/*$/i.exec(String(url || '').trim());
  return m && !/\.\./.test(m[2]) ? `${m[1].toLowerCase()}/${m[2]}` : null;
}

// Where somebody has that code on this computer: in the folder they are in, or else in one of `more`, or in a project of the index of fiindz
// that is called like it. What counts is its address, or that the version is in there. → a folder
export async function codeIn(folder, code, more = []) {
  const has = async (d) =>
    (code.repo && address(await git(d, 'config', '--get', 'remote.origin.url')) === code.repo) ||
    (code.commit && !!(await git(d, 'rev-parse', '--verify', '--quiet', `${code.commit}^{commit}`)));
  if (!code || (await has(folder))) return folder;
  const name = code.repo?.split('/').pop().toLowerCase(),
    { entries = [] } = name ? load(path.join(CACHE_DIR, 'index.json'), {}) : {};
  const called = entries
    .sort((a, b) => b.mtime - a.mtime)
    .map((e) => {
      const parts = e.path.split(path.sep),
        i = parts.findIndex((x) => x.toLowerCase() === name);
      return i > 0 && parts.slice(0, i + 1).join(path.sep);
    });
  for (const d of [...new Set([...more, ...called])].filter(Boolean).slice(0, 12)) if (await has(d)) return d;
  return folder;
}

// ───────────────────────── of a session ─────────────────────────

const roots = new Map();
const rootOf = async (dir) => {
  let d = dir;
  while (d && !existsSync(d) && path.dirname(d) !== d) d = path.dirname(d);
  if (!roots.has(d)) roots.set(d, (await git(d, 'rev-parse', '--show-toplevel')) || null);
  const r = roots.get(d);
  return r && real(path.normalize(r));
};
// The code a session worked on: not always the folder it was started in.
export async function codeOf(s, k = {}) {
  const count = new Map();
  for (const [dir, n] of Object.entries(s.places)) {
    const r = await rootOf(dir);
    if (r) count.set(r, (count.get(r) || 0) + n);
  }
  const started = await rootOf(s.cwd),
    root = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] || started;
  if (!root) return null;
  const head = k.commit && root === started ? await git(root, 'rev-parse', '--verify', '--quiet', `${k.commit}^{commit}`) : null;
  const commit =
    head ||
    (s.began ? await git(root, 'rev-list', '-1', `--before=${new Date(s.began).toISOString()}`, 'HEAD') : await git(root, 'rev-parse', 'HEAD')); // none: it began before the first commit
  return {
    root,
    folder: path.basename(root),
    repo: address(await git(root, 'config', '--get', 'remote.origin.url')),
    branch: k.branch || (await git(root, 'rev-parse', '--abbrev-ref', 'HEAD')),
    commit: commit || null,
    dirty: head ? k.dirty : 0,
    pushed: commit ? !!(await git(root, 'branch', '-r', '--contains', commit)) : false,
  };
}

const CHECK =
  /^(?:(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?(?:test|check|lint|typecheck|build)\b|node --test|npx\s+(?:vitest|jest|tsc|playwright)|pytest|python3? -m (?:pytest|unittest)|cargo (?:test|check)|go (?:test|vet)|make (?:test|check)|dotnet test|swift test|bundle exec rspec)/;
// The commands that told whether it worked, the last one first.
export function checksIn(commands) {
  const found = [];
  for (const c of [...commands].reverse())
    for (const part of partsOf(c, true).map((p) => programAt(p.replace(/\s+\d?>.*$/, ''))[1]))
      if (CHECK.test(part) && part.length < 160 && !/[$`]/.test(part) && !found.includes(part)) found.push(tidied(part));
  return found.slice(0, 3);
}
const STEP =
  /^(?:(?:node|deno|bun|python3?|uv|ruby|Rscript|php|perl|java|dotnet|go run|cargo run|make|npm run|pnpm|yarn|npx|sqlite3|duckdb|psql|mysql|bq|jq|awk|curl|sh|bash|pwsh)\b|\.{0,2}[\\/][\w./\\-]+)/;
// Looking around, in a program of one line or in a file of settings
const INLINE =
  /^(?:node|deno|bun|python3?|ruby|perl|php|sh|bash|zsh|pwsh)\s+(?:-\S+\s+)*-{1,2}(?:l?c|e|p|r|eval|print|Command|\w{0,3}[np]e)(?=\s|$)|-m json\.tool\b/;
const runs = (part) => STEP.test(part) && !CHECK.test(part) && !INLINE.test(part) && !part.includes('<<');
// Is it a step? One that reads a file for the next one counts with it: cat orders.csv | node report.mjs. But not for a program that only asks.
const isStep = (part) => {
  const [one, ...then] = partsOf(part, true).map((p) => programAt(p)[1]);
  return runs(one) || then.some((p) => runs(p) && !ASKS.test(p) && !/^(?:sh|bash)\b/.test(p));
};
// Two commands are the same step when the same program has the same thing to do, such as a report that ran for October and again for November.
// What it has to do is the script, or the first word that is no option and does not only say where. All of a query counts, but for its numbers.
export const ASKS = /^(?:curl|jq|awk|sqlite3|duckdb|psql|mysql|bq)\b/;
const SCRIPT = /\.(?:[cm]?[jt]sx?|py|rb|R|php|pl|sh|ps1|jar|sql)$/i,
  SEVERAL = /(?:^|[\\/])(?:manage|artisan|cli|main|app|run|tasks?|console|rails|index)(?:\.\w+)?$/i, // python3 manage.py load: the word after it says what it does
  WHERE = /^(?:-C|-w|--(?:cwd|prefix|directory|filter|workspace|project|env-file|with|from))$/;
export const programOf = (step) => {
  const parts = partsOf(step).filter((p) => !/^(?:cd|pushd|Set-Location)\s/.test(p) && !settings(p)),
    piped = partsOf(parts[0], true).map((p) => programAt(p)[1]),
    one = runs(piped[0] || '') ? piped[0] : piped.find(runs) || piped[0] || '',
    words = one.replace(/["']/g, '').split(/\s+/);
  if (parts.length !== 1) return step;
  if (ASKS.test(one)) return programAt(parts[0])[1].replace(/\d+/g, '#');
  let i = 1;
  while (i < words.length - 1 && /^(?:-.*|run|exec|dlx|x)$/.test(words[i])) i += WHERE.test(words[i]) ? 2 : 1;
  const script = words.slice(1).find((w) => SCRIPT.test(w)) || words[i] || '',
    then = words[words.indexOf(script, 1) + 1] || '';
  return `${words[0]} ${script}${SEVERAL.test(script) && /^[a-z][\w:-]*$/i.test(then) ? ` ${then}` : ''}`;
};
// How it was done: what it ran, in the order of the last time. Of the same step only the last call, which is the one that was
// kept. ran: [{ command, cwd, ps }], root: the folder of the code. A file that is a source has the name of the source, and one in the
// code is said from the folder the command runs in, because that is the same in a copy.
// Without what is private, and the same on every system
const plainly = (s) =>
  hide(process.platform === 'win32' ? tilde(s).replace(/(["'])~[\\/](?:(?!\1)[^\n])*\1|~\\[^\s"']*/g, (p) => p.replace(/\\+/g, '/')) : tilde(s));
const slash = (p) => p.replaceAll('\\', '/'),
  exact = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const naming = ({ root = null, sources = [] }) => {
  const at = new Map(sources.filter((s) => s.path).map((s) => [s.path, s]));
  return {
    names(r) {
      const scripts = [];
      let text = r.command.replace(SCRIPTS, (s) => `\0${scripts.push(s) - 1}\0`); // in there a name is said as that language wants it
      for (const f of namedIn({ ...r, command: text }).found) {
        const p = real(f.path),
          s = at.get(p),
          own = s && s.where !== 'code',
          name = own
            ? s.name
            : root && within(p, root) && (path.isAbsolute(f.raw) || f.raw.startsWith('~'))
              ? slash(path.relative(real(f.dir), p)) || '.'
              : null;
        if (name && f.raw && f.raw !== name)
          for (const q of /^[\w./~-]+$/.test(name) ? ['"', "'", ''] : ['']) {
            const all = new RegExp(`(^|[\\s=@<>|;&("'])${q}${exact(f.raw)}${q}(?=$|[\\s|;&<>)"'\\\\/])`, 'g');
            text = text.replace(all, (_, a) => a + name); // the short name may need no quotes any more
          }
      }
      return text.replace(/\0(\d+)\0/g, (_, i) => scripts[i]);
    },
    from(dir) {
      const here = real(dir || root || ''),
        rel = root && slash(within(here, root) ? path.relative(root, here) : here);
      return rel ? `cd ${quoted(tilde(rel))} && ` : '';
    },
  };
};
// What is set for a program. What is the same for every program on this computer says nothing about this one.
const OURS = /^(?:PATH|HOME|PWD|TMPDIR|TE?MP|TERM|LANG|LC_\w+|SHELL|EDITOR|PAGER|CI|NODE_OPTIONS|(?:NO|FORCE|CLI)_?COLOR\w*|\w*_PROXY)$/i;
const said = (sets) => sets.filter((s) => !OURS.test(s.name)).map((s) => ({ ...s, text: discreet(s.text) }));
export function stepsIn(ran, code = {}) {
  const found = new Map(),
    { names, from } = naming(code);
  for (const r of ran) {
    const outside = [], // what counts again at the end of a bracket
      unsure = new Set();
    let dir = r.cwd || code.root || '',
      sets = [];
    const each = (text) => {
      for (const whole of wholesOf(text))
        if (whole === '(') outside.push([dir, sets]);
        else if (whole === ')') [dir, sets] = outside.pop() || [dir, sets];
        else one(whole);
    };
    const one = (whole) => {
      const to = goesTo(whole, dir, code.root),
        set = settings(whole),
        into = /^(?:export\s+)?[A-Za-z_]\w*="?\$\(([\s\S]*)\)"?$/.exec(whole)?.[1]; // N=$(node report.mjs): what it runs is in there
      if (into) {
        const here = [dir, sets];
        each(into);
        [dir, sets] = here;
      }
      if (to) dir = to;
      if (set) sets = [...sets, ...said(set)];
      if (to || set) return;
      const [given, program] = programAt(
          whole.replace(/\s*(?:2>&1|2>\s*[^\s;&|()]+)\s*/g, ' ').replace(/\s*\|\s*(?:tail|head|less|more|cat|tee)\b[^|;()]*$/, ''),
        ),
        part = [...said(given.flatMap((g) => settings(g) || [])).map((s) => s.text), program].join(' ').trim();
      if (part.length > 2000 || FUNCTION.test(part) || !(/^(?:for|while|until)\s/.test(part) ? partsOf(part) : [part]).some(isStep)) return;
      const needs = asked(part),
        before = sets.filter((s) => !unsure.has(s.name) && (s.all || needs.has(s.name))).map((s) => `${s.all ? 'export ' : ''}${s.text} && `),
        key = ASKS.test(program) ? program.split(/\s+/).slice(0, 2).join(' ') : programOf(part); // with these a session looks around: the last one is the step
      found.delete(key);
      found.set(key, plainly(`${from(dir)}${before.join('')}${discreet(part)}`));
      for (const [, name] of whole.matchAll(/(?:^|[\s;&|(])([A-Za-z_]\w*)\+?=/g)) sets = sets.filter((s) => s.name !== name); // a loop has changed it
    };
    each(names({ ...r, command: spelledOut(r.command, { ps: r.ps, cwd: r.cwd, root: code.root || '', unsure }) }));
  }
  return [...found.values()].slice(-12);
}
// One that a person or their agent says. It stays as it was said: only its files and the folder it begins in get the names they have in the
// frame. Going to a folder is no step by itself, it says where the next ones are run. → { step, cwd }
export function stepSaid(said, { cwd, ...code }) {
  const { names, from } = naming(code),
    text = unbracketed(said.replace(/\r\n?/g, '\n').trim()),
    [first = ''] = partsOf(text);
  let to = goesTo(first, cwd, code.root);
  if (to && !existsSync(to) && code.root) {
    const end = path.sep + path.normalize(first.replace(/^\S+\s+/, '').replace(/["']/g, '')); // cd code/shop, said from somewhere above it
    if (real(code.root).endsWith(end)) to = code.root;
  }
  if (to && first === text) return { step: '', cwd: to };
  const then = to && text.startsWith(first) && /^\s*(?:&&|;|\n)\s*([\s\S]+)$/.exec(text.slice(first.length)),
    r = then ? { command: then[1], cwd: to } : { command: text, cwd };
  return { step: plainly(`${from(r.cwd)}${discreet(names(r))}`), cwd };
}

// Claude Code keeps its notes about a project in a folder that is called like the path of that project: -Users-ada-clients-acme
const noted = (p) => nameOf(p).replace(/^.*\/projects\/[^/]+\/(?=.)/, '');

// → { setup, sources, hidden, steps, checks }
export async function setupOf(s, k, agentName) {
  const code = await codeOf(s, k),
    root = code?.root,
    rules = [],
    places = [root, await rootOf(s.cwd)].filter((r, i, all) => r && all.indexOf(r) === i);
  const first = (look) => {
    for (const r of places.length ? places : [null]) {
      const at = look(r);
      if (at) return r === root || (at.where || at) !== 'code' ? at.where || at : 'own';
    }
    return null;
  }; // rules and tools of another folder do not come with the code
  for (const r of k.rules) {
    const at = real(r.path),
      inside = root && within(at, root),
      rel = inside ? path.relative(root, at).replaceAll('\\', '/') : r.notes ? noted(r.path) : nameOf(r.path);
    const committed = inside && code.commit ? await git(root, 'cat-file', 'blob', `${code.commit}:${rel}`) : null;
    rules.push({
      path: rel,
      hash: r.hash,
      size: r.text.length,
      where: committed !== null && hash(committed) === r.hash ? 'code' : r.notes ? 'notes' : inside ? 'not committed' : 'own',
      text: r.text,
    });
  }
  const { sources, hidden } = await usedIn(s, k, code, git),
    used = (m) => [...m].sort((a, b) => b[1] - a[1]);
  return {
    setup: {
      agent: agentName,
      version: k.version,
      model: k.model,
      effort: k.effort,
      code,
      rules,
      skills: used(k.skills).map(([name, n]) => ({ name, n, where: first((r) => skillAt(name, r)) || 'built in' })),
    },
    sources: [
      ...sources,
      ...used(k.servers)
        .filter(([name]) => !/^fiindz/.test(name))
        .map(([name, n]) => ({ kind: 'server', name, where: first((r) => serverAt(name, r)) || 'own', hash: null, size: 0, rows: null, n })),
    ],
    hidden,
    steps: stepsIn(k.ran, { root: root || real(s.cwd), sources }),
    checks: checksIn(k.commands),
  };
}

// ───────────────────────── of this computer ─────────────────────────

const CLAUDE = process.env.CLAUDE_CONFIG_DIR || path.join(HOME, '.claude');
export function skillAt(name, root) {
  const [plugin, own] = name.includes(':') ? name.split(':') : [null, name];
  if (plugin)
    return Object.keys(load(path.join(CLAUDE, 'plugins', 'installed_plugins.json'), {}).plugins || {}).some((p) => p.split('@')[0] === plugin)
      ? { where: 'plugin' }
      : null;
  for (const [where, dir] of [
    ['code', root && path.join(root, '.claude', 'skills')],
    ['own', path.join(CLAUDE, 'skills')],
    ['code', root && path.join(root, '.claude', 'commands')],
    ['own', path.join(CLAUDE, 'commands')],
  ]) {
    const file = dir && [path.join(dir, own, 'SKILL.md'), path.join(dir, `${own}.md`)].find(existsSync);
    if (file) return { where, file, hash: hash(readFileSync(file, 'utf8')) };
  }
  return null;
}
const plain = (n) => n.replace(/[^A-Za-z0-9_-]/g, '_');
// The folder that somebody's MCP servers for this code are set up for: Claude Code takes the one at the top of the repository, also when it
// was started further down.
export const projectOf = async (folder, code) => (await git(await codeIn(folder, code), 'rev-parse', '--show-toplevel')) || folder;
// What Claude Code keeps about one project. On Windows it writes C:/code/shop for C:\code\shop
const keptOf = (c, root) => {
  const same = (p) => (process.platform === 'win32' ? path.normalize(p).toLowerCase() : p);
  return root && Object.entries(c.projects || {}).find(([dir]) => same(dir) === same(root))?.[1];
};
export function serverAt(name, root) {
  if (name.startsWith('claude_ai_')) return 'connector';
  if (name.startsWith('plugin_')) return 'plugin';
  const has = (o) => Object.keys(o || {}).some((n) => plain(n) === plain(name));
  if (root && has(load(path.join(root, '.mcp.json'), {}).mcpServers)) return 'code';
  const c = load(process.env.CLAUDE_CONFIG_DIR ? path.join(CLAUDE, '.claude.json') : path.join(HOME, '.claude.json'), {});
  return has(c.mcpServers) || has(keptOf(c, root)?.mcpServers) ? 'own' : null;
}

// How the servers with these names are started here, for a session that gets no others. Only those that the person has set up in Claude Code
// itself: what comes with the code, a plugin or the account at claude.ai is not among them, and neither is the one of the frames.
export function serversHere(names, root) {
  const c = load(process.env.CLAUDE_CONFIG_DIR ? path.join(CLAUDE, '.claude.json') : path.join(HOME, '.claude.json'), {}),
    all = { ...c.mcpServers, ...keptOf(c, root)?.mcpServers };
  return Object.fromEntries(Object.entries(all).filter(([n]) => !/^fiindz/i.test(n) && names.some((x) => plain(x) === plain(n))));
}

export const CLI = { 'Claude Code': 'claude', Codex: 'codex' };
export async function agentHere(name) {
  const file = CLI[name] && onPath(CLI[name]);
  if (!file) return null;
  const [cmd, args, more] = launch([...startable(file), '--version']),
    out = await run(cmd, args, more);
  return out ? /\d+\.\d+[\w.-]*/.exec(out)?.[0] || 'yes' : null;
}

// ───────────────────────── what differs ─────────────────────────

// The words of an ordinary file. A name from somebody else can be that of a device, and reading one never ends.
function textAt(file) {
  try {
    const st = file && statSync(file);
    return st?.isFile() && st.size < 4 << 20 ? readFileSync(file, 'utf8') : null;
  } catch {
    return null;
  }
}
const OUTSIDE = 'it stays outside of the frame of someone else';
// state: same · set (the start takes care of it) · here (it comes with the frame) · different · missing · unknown
// known: fingerprints of files that are on this computer in another place. → [{ what, name, state, note, fix }]
export async function compare(p, folder, known = new Map()) {
  const { setup } = p,
    items = [],
    add = (what, name, state, note = '', fix = '', more = {}) => items.push({ what, name, state, note, fix, ...more });
  const version = await agentHere(setup.agent),
    minor = (v) =>
      String(v || '')
        .split('.')
        .slice(0, 2)
        .join('.');
  add(
    'agent',
    [setup.agent, setup.version].filter(Boolean).join(' '),
    !version ? 'missing' : minor(version) === minor(setup.version) ? 'same' : 'different',
    version && version !== setup.version ? `${version} here` : version ? '' : 'not installed here',
  );
  if (setup.model)
    add(
      'model',
      [setup.model, setup.effort && `effort ${setup.effort}`].filter(Boolean).join(', '),
      version ? 'set' : 'unknown',
      version ? 'set when you start' : '',
    );

  const code = setup.code,
    root = await git(await codeIn(folder, code), 'rev-parse', '--show-toplevel');
  if (code) {
    const short = code.commit?.slice(0, 8),
      name = `${code.repo || code.folder}${short ? ` at ${short}` : ''}`,
      mine = root && address(await git(root, 'config', '--get', 'remote.origin.url'));
    const there = root && code.commit ? await git(root, 'rev-parse', '--verify', '--quiet', `${code.commit}^{commit}`) : null;
    if (!root || (code.repo ? mine !== code.repo && !there : !there))
      add(
        'code',
        name,
        'missing',
        root ? 'this folder has other code' : 'no code in this folder',
        code.repo ? `git clone https://${code.repo}` : 'it has no address: ask for it',
        { copy: !!code.repo && code.pushed !== false },
      );
    else if (!there)
      add(
        'code',
        name,
        'missing',
        code.pushed === false ? 'that version was never pushed: ask for it' : 'this copy does not have that version yet',
        code.pushed === false ? '' : 'git fetch --all',
        { copy: code.pushed !== false },
      );
    else {
      const head = await git(root, 'rev-parse', 'HEAD'),
        [ahead, behind] = ((await git(root, 'rev-list', '--left-right', '--count', `HEAD...${there}`)) || '0\t0').split(/\s+/).map(Number);
      const changed = await changedIn(root);
      add(
        'code',
        name,
        head === there ? 'same' : 'different',
        [ahead && `${ahead} newer commit${ahead > 1 ? 's' : ''} here`, behind && `${behind} missing here`, `in ${tilde(path.normalize(root))}`]
          .filter(Boolean)
          .join(', '),
        head === there ? '' : `git switch --detach ${short}`,
        { copy: true },
      );
      if (changed)
        add(
          'code',
          `${changed} file${changed > 1 ? 's' : ''} changed here`,
          'different',
          `not committed, so the other side does not have ${changed > 1 ? 'them' : 'it'}`,
        );
    }
    if (code.dirty)
      add(
        'code',
        `${code.dirty} file${code.dirty > 1 ? 's' : ''} changed there`,
        'unknown',
        `not committed when it started: ask for ${code.dirty > 1 ? 'them' : 'it'}`,
      );
  }
  const project = p.sources.some((s) => s.kind === 'server') && (await projectOf(folder, code));
  for (const s of p.sources) {
    if (s.kind === 'server') {
      const at = serverAt(s.name, project),
        comes =
          p.owner &&
          at &&
          (Object.keys(serversHere([s.name], project)).length
            ? 'the one that you have by that name. You are asked each time before it is used'
            : OUTSIDE);
      add(
        'server',
        s.name,
        comes === OUTSIDE ? 'missing' : at === 'connector' || at === 'plugin' ? 'unknown' : at ? 'same' : 'missing',
        comes ||
          (at === 'connector'
            ? 'a claude.ai connector: see /mcp'
            : at === 'plugin'
              ? 'from a plugin: see /mcp'
              : at
                ? ''
                : 'used there, not set up here'),
        at ? '' : `${CLI[setup.agent] || 'claude'} mcp add`,
      );
      continue;
    }
    if (s.kind === 'link') {
      add('link', s.name, 'unknown', 'what it says can have changed since');
      continue;
    }
    const mine = s.data?.length && s.where === 'code',
      now = await printOf(pathOf(s, root, !p.owner) || ''),
      same = now && s.hash && alike(now.hash, s.hash),
      yours = now && !same ? `yours has ${much({ ...now, name: s.name }) || 'nothing in it'}, theirs ${much(s) || 'nothing'}` : '',
      else_ = !same && s.hash && known.get(s.hash.slice(0, 12));
    if (s.altered) add('data', s.name, 'different', 'what comes with it is not what its fingerprint says: ask for it again');
    else if (s.data?.length)
      add(
        'data',
        s.name,
        same ? 'same' : 'here',
        same ? '' : `${mine ? 'their own file in the code' : 'it comes with the frame'}${yours ? `; ${yours}` : ''}`,
      );
    else
      add(
        'data',
        s.name,
        same ? 'same' : now ? 'different' : 'missing',
        same ? '' : else_ ? `you have the same one: ${tilde(else_)}` : now ? yours : 'used there, not sent along',
        same || else_ ? '' : 'ask for it',
      );
  }
  if (p.unnamed) add('data', `${p.unnamed} more`, 'unknown', 'used there, not named in it: ask');
  for (const r of setup.rules) {
    if (r.text) {
      add('rules', r.path, 'here', 'it comes with the frame');
      continue;
    }
    if (r.where === 'notes') {
      add('rules', r.path, 'missing', 'the notes of that agent, they stay there');
      continue;
    }
    const text = textAt(pathOf({ name: r.path, where: r.where === 'code' || r.where === 'not committed' ? 'code' : 'own' }, root, !p.owner));
    add(
      'rules',
      r.path,
      text === null ? 'missing' : alike(hash(text), r.hash) ? 'same' : 'different',
      text === null
        ? r.where === 'own'
          ? 'their own rules, not sent along'
          : ''
        : alike(hash(text), r.hash)
          ? ''
          : r.where === 'code'
            ? 'another version'
            : 'yours say something else',
    );
  }
  for (const s of setup.skills) {
    const at = skillAt(s.name, root);
    if (p.owner) add('skill', s.name, s.where === 'code' ? 'here' : 'missing', s.where === 'code' ? 'it is in the code' : OUTSIDE);
    else
      add(
        'skill',
        s.name,
        at ? 'same' : s.where === 'built in' ? 'unknown' : 'missing',
        at ? '' : s.where === 'built in' ? 'it was built into that agent' : s.where === 'plugin' ? 'from a plugin' : '',
      );
  }
  return items;
}
export const same = (i) => ['same', 'set', 'here'].includes(i.state);

// The code as it was there, in a folder of its own: that version, and nothing else of the folder it comes from, no other branch and no
// address to push to, because the programs of somebody else may run in there. deep: with what led to that version, for steps that ask git.
// → that folder
export async function copyAt(folder, code, dir, deep = false) {
  const { commit } = code,
    short = commit.slice(0, 8),
    url = code.repo && `https://${code.repo}`,
    has = (d) => git(d, 'rev-parse', '--verify', '--quiet', `${commit}^{commit}`),
    work = async (...args) =>
      (await run(
        GIT,
        [...SAFELY, ...['advice.detachedHead=false', 'gc.auto=0', 'maintenance.auto=false'].flatMap((x) => ['-c', x]), '-C', dir, ...args],
        {
          env: QUIET,
          timeout: 600000,
        },
      )) !== null,
    root = folder && (await git(folder, 'rev-parse', '--show-toplevel')),
    here = root && (await has(root));
  if (!here && !url) throw new Error('that code has no address: ask for it');
  mkdirSync(dir, { recursive: true });
  const get = (from) => work('fetch', '--quiet', '--no-tags', '--no-recurse-submodules', ...(deep ? [] : ['--depth=1']), '--', from, commit);
  if (!(await work('init', '--quiet', '--template=', ...(commit.length === 64 ? ['--object-format=sha256'] : []))))
    throw new Error('git could not be started: is it installed?');
  // A folder that has the version can still lack files of it, when it was cloned without them. And not every server gives a version by its
  // number, but each gives its branches.
  if (!(here && (await get(root))) && url && !(await get(url))) {
    if (!(await work('fetch', '--quiet', '--no-recurse-submodules', '--', url, '+refs/heads/*:refs/there/*')))
      throw new Error(`git could not get ${code.repo}: is it yours to read?`);
    if (!(await has(dir))) throw new Error(`the version ${short} is not in ${code.repo}: ask the person who shared it to push it`);
  }
  rmSync(path.join(dir, '.git', 'FETCH_HEAD'), { force: true }); // it says where this came from
  // Git LFS asks the address for the big files, so it is there for this one command.
  if (!(await work(...(url ? ['-c', `remote.origin.url=${url}`] : []), 'checkout', '--quiet', '--detach', commit)))
    throw new Error(`git could not make ${tilde(dir)}`);
  return path.normalize(dir);
}
