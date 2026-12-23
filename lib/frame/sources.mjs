// Where the numbers came from: the files, folders, links and MCP servers that a session really used. Each has a fingerprint, so
// that two people can tell whether they looked at the same thing.
//   { kind: 'file' | 'folder' | 'link' | 'server', name, where: 'code' | 'own', hash, size, rows, n, later }
// A file that is in the code at the version of the session comes with the code, so it is not one of these.
import { isUtf8 } from 'node:buffer';
import { createHash } from 'node:crypto';
import { createReadStream, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { HOME, temporary } from './agents.mjs';
import { spelledOut } from './shell.mjs';
import { hideKeys, HOMES, placeOf, real, tilde, untilde } from './text.mjs';

const WINDOWS = process.platform === 'win32',
  MB = 1 << 20;
const WHOLE = 64 * MB,
  STREAM = 2048 * MB,
  FILES = 2000,
  FOLDER = 256 * MB; // above that a fingerprint takes longer than it is worth
export const ONE = 8 * MB,
  ALL = 16 * MB; // what can go along with a frame
const there = (p) => {
  try {
    return statSync(p);
  } catch {
    return null;
  }
};

// ───────────────────────── fingerprints ─────────────────────────

export const digest = (b) => createHash('sha256').update(b).digest('hex');
const sha = (b) => digest(b).slice(0, 32);
// A line end inside quotes is part of a cell.
function rowsOf(text, table) {
  let n = 1,
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 34 && table) quoted = !quoted;
    else if (c === 10 && !quoted) n++;
  }
  return text ? n - (table ? 1 : 0) : 0;
}
// Text is the same text on every system, so the kind of line end does not count. In all other files every byte does.
export function print(bytes, name = '') {
  const b = Buffer.from(bytes.buffer || bytes, bytes.byteOffset, bytes.byteLength);
  if (b.includes(0) || !isUtf8(b)) return { hash: sha(b), size: b.length, rows: null };
  const t = b.toString('utf8').replace(/\r\n/g, '\n').trim();
  return { hash: sha(t), size: b.length, rows: rowsOf(t, /\.(csv|tsv)$/i.test(name)) };
}
const SKIP = /^(\.git|node_modules|\.DS_Store|Thumbs\.db|desktop\.ini)$/i;
// Every file in a folder, or null when there are too many. A link to somewhere else is not followed.
export function filesIn(dir) {
  const out = [];
  let size = 0;
  const walk = (d, rel) => {
    for (const e of readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (SKIP.test(e.name)) continue;
      const at = path.join(d, e.name),
        r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) {
        if (!walk(at, r)) return false;
      } else if (e.isFile()) {
        size += there(at)?.size || 0;
        if (out.push({ rel: r, path: at }) > FILES || size > FOLDER) return false;
      }
    }
    return true;
  };
  try {
    return walk(dir, '') ? out : null;
  } catch {
    return null;
  }
}
// → { kind, hash, size, rows } of what is there now, or null. hash is null when it is too big to say.
export async function printOf(file) {
  const st = there(file);
  if (st?.isDirectory()) {
    const files = filesIn(file);
    if (!files) return { kind: 'folder', hash: null, size: 0, rows: null };
    const each = [];
    let size = 0;
    for (const f of files) {
      const p = await printOf(f.path);
      each.push(`${f.rel}\0${p?.hash}`);
      size += p?.size || 0;
    }
    return { kind: 'folder', hash: sha(each.join('\n')), size, rows: files.length };
  }
  if (!st?.isFile()) return null; // a pipe or a device never ends
  if (st.size <= WHOLE)
    try {
      return { kind: 'file', ...print(readFileSync(file), file) };
    } catch {
      return null;
    }
  if (st.size > STREAM) return { kind: 'file', hash: null, size: st.size, rows: null };
  const h = createHash('sha256');
  for await (const c of createReadStream(file)) h.update(c);
  return { kind: 'file', hash: h.digest('hex').slice(0, 32), size: st.size, rows: null };
}
// Fingerprints of an older format are shorter.
export const alike = (a, b) => !!a && !!b && (a.length < b.length ? b.startsWith(a) : a.startsWith(b));

// 1,204 rows, 88 KB
export const much = (s) =>
  [
    s.kind === 'folder'
      ? s.rows !== null && `${s.rows} file${s.rows === 1 ? '' : 's'}`
      : s.rows && `${s.rows.toLocaleString('en')} ${/\.(csv|tsv)$/i.test(s.name) ? 'row' : 'line'}${s.rows === 1 ? '' : 's'}`,
    s.size && (s.size < 1024 ? `${s.size} bytes` : s.size < MB ? `${Math.round(s.size / 1024)} KB` : `${(s.size / MB).toFixed(1)} MB`),
  ]
    .filter(Boolean)
    .join(', ');

// ───────────────────────── names ─────────────────────────

// ~/exports/orders.csv, also on Windows, so that a frame reads the same on every system
export function nameOf(p) {
  const short = tilde(p),
    name = short.startsWith('~') ? short : p; // /Volumes/Backup/Users/ada is another place than the home folder
  return WINDOWS ? name.replaceAll('\\', '/') : name;
}
// own: it is a name from this computer. One from somebody else can lead to another computer in the network, and asking that one for a file
// tells it who you are, or to a device, and reading one never ends. → null for these
const ELSEWHERE = /^[\\/]{2}/,
  DEVICE = /(^|[\\/])(con|prn|aux|nul|com[\d¹²³]|lpt[\d¹²³]|conin\$|conout\$|clock\$)\s*(\.[^\\/]*)?([\\/]|$)/i;
export const pathOf = (source, root, own = false) =>
  !own && (ELSEWHERE.test(source.name) || (WINDOWS && DEVICE.test(source.name)))
    ? null
    : source.where === 'code'
      ? root && path.join(root, ...source.name.split('/'))
      : path.normalize(untilde(source.name));
// Never named, never sent along.
export const SECRET =
  /(^|[\\/])(\.env(\.[\w.-]*)?|\.netrc|\.npmrc|\.pypirc|\.pgpass|id_(rsa|dsa|ecdsa|ed25519)|[^\\/]*\.(pem|p12|pfx|key|keychain|kdbx|jks)|[^\\/]*(credential|secret|password|passwd|token)s?[^\\/]*|\.(ssh|aws|gnupg|azure|kube|docker)([\\/].*)?)$/i;
// Without who you are and without what opens it. A long ID in it stays, because without it nobody finds the document: before it is
// shared, the person is told about it.
export function linkOf(url) {
  let u;
  try {
    u = new URL(String(url));
  } catch {
    return null;
  }
  if (!/^https?:$/.test(u.protocol)) return null;
  u.username = '';
  u.password = '';
  u.hash = '';
  for (const k of [...u.searchParams.keys()])
    if (/key|token|sig|auth|pass|secret|code|session|credential|expires|x-amz/i.test(k)) u.searchParams.delete(k);
  const at = hideKeys(u.href).replace(/["'<>\\^`{|}]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return at.startsWith('http') && at.length <= 2000 ? at : null; // a link that is a key and nothing else is no source
}

// An address that leads to another place on every computer
export const localOnly = (s) => s.kind === 'link' && /^https?:\/\/([^/]*\.)?(localhost|127(\.\d+){3}|0\.0\.0\.0|\[::1?\])(:\d+)?(\/|$)/i.test(s.name);

// ───────────────────────── what a session used ─────────────────────────

const PIECE = /"((?:[^"\\]|\\.)*)"|'([^']*)'|(&&|\|\|?|;|\n|>>?|<|(?<![^\s;&|(])\()|((?:[^\s"'|;&<>\\]|\\.)+)/g,
  PIECE_PS = /"([^"]*)"|'([^']*)'|(&&|\|\|?|;|\n|>>?|<|(?<![^\s;&|(])\()|([^\s"'|;&<>]+)/g;
const LOOKS =
  /^(cd|ls|ll|dir|mkdir|rm|mv|rmdir|open|start|code|git|touch|chmod|pwd|echo|export|set|which|type|Set-Location|Get-ChildItem|New-Item|Remove-Item)$/i; // they name a place, they do not use what is in it
// The files and folders a command names and that are there, and how it names them. What it writes is no source.
export function namedIn({ command, cwd, ps, root = '' }) {
  const found = [],
    outside = [], // the folders that count again at the end of a bracket
    windows = ps || (WINDOWS && /[A-Za-z]:\\/.test(command));
  let dir = cwd || HOME,
    verb = '',
    skip = false,
    ends = 0,
    set = [], // W=~/exports: that a folder has a name does not say that it is used. With a program after it, it does
    link = [];
  for (let [whole, a, b, op, c] of spelledOut(command, { ps: windows, comments: false, cwd, root }).matchAll(windows ? PIECE_PS : PIECE)) {
    for (; ends; ends--) dir = outside.pop() ?? dir;
    if (op) {
      if (/^>/.test(op)) skip = true;
      else if (op !== '<') [verb, set] = ['', []];
      if (op === '(') outside.push(dir);
      continue;
    }
    for (const [, inner] of a?.matchAll(/\$\(((?:[^()]|\([^()]*\))*)\)/g) || []) {
      const its = namedIn({ command: inner, cwd: dir, ps, root });
      found.push(...its.found);
      link.push(...its.link);
    }
    const [into, inner] = /^(?:[A-Za-z_]\w*=)?\$\((.*)$/s.exec(c || '') || []; // N=$(cat a.csv): in there is a command of its own
    if (into) {
      outside.push(dir);
      verb = '';
      whole = c = inner;
    }
    for (let more = c ? c.split(')').length - c.split('(').length : 0; more > 0 && c.endsWith(')'); more--) {
      c = c.slice(0, -1); // a.csv) at the end of a bracket
      ends++;
    }
    if (c === '') continue;
    const raw = a ?? b ?? (ps ? c : c.replace(/\\(.)/g, '$1')),
      word = raw.replace(/^-{0,2}[\w.-]*=/, '').replace(/^@/, '');
    if (skip) {
      skip = false;
      continue;
    }
    if (/^(-o|-O|--out|--output|-OutFile|--outfile)$/.test(raw)) {
      skip = true;
      continue;
    }
    if (/^https?:\/\//i.test(word)) {
      link.push(word);
      continue;
    }
    const sets = /^\w+=/.test(whole);
    if (!verb && !sets) {
      verb = path.basename(raw);
      found.push(...set);
      if (!/[\\/]/.test(raw)) continue;
    }
    let p = placeOf(word);
    if (!word || word.startsWith('-') || /[$`]|^\d+$/.test(p)) continue;
    const star = /[*?]/.exec(p);
    if (star) p = p.slice(0, star.index).replace(/[^\\/]*$/, '') || '.';
    const full = path.resolve(dir, p).replace(/(?<=.)[\\/]$/, '');
    if (/^(cd|Set-Location|pushd)$/i.test(verb)) {
      dir = full;
      continue;
    }
    const st = there(full);
    if (st && (st.isFile() ? path.extname(full) : st.isDirectory() && (!LOOKS.test(verb) || (sets && verb === 'export'))))
      (verb || st.isFile() ? found : set).push({
        path: full,
        dir,
        raw: star ? word.slice(0, word.search(/[*?]/)).replace(/[\\/]?[^\\/]*$/, '') : word,
      });
  }
  return { found, link };
}

// Is the file the one of that version? git would read it through the programs that the settings of the folder name for it, so this looks at
// the bytes itself: as they are, with the line ends of git, or by the note that Git LFS keeps in the place of a big file.
async function committed(git, root, commit, rel) {
  const [, , id, size] = (await git(root, 'ls-tree', '-l', commit, '--', rel))?.split(/\s+/) || [],
    at = path.join(root, ...rel.split('/')),
    st = there(at);
  if (!id || !st?.isFile() || st.size > WHOLE) return false;
  const now = readFileSync(at),
    is = (b) =>
      createHash(id.length === 64 ? 'sha256' : 'sha1')
        .update(`blob ${b.length}\0`)
        .update(b)
        .digest('hex') === id;
  if (is(now) || (now.includes('\r\n') && is(Buffer.from(now.toString('latin1').replaceAll('\r\n', '\n'), 'latin1')))) return true;
  return +size < 1024 && /^oid sha256:([0-9a-f]{64})$/m.exec(await git(root, 'cat-file', 'blob', id))?.[1] === digest(now);
}
// git: how to ask about the code. → the sources, those used most first
export async function usedIn(s, k, code, git) {
  const root = code?.root || null,
    base = root || real(s.cwd),
    reachable = !!(code?.repo && code.pushed && code.commit),
    files = new Map(),
    links = new Map(k.links),
    add = (p, n = 1) => {
      const at = real(path.normalize(p));
      files.set(at, (files.get(at) || 0) + n);
    };
  for (const f of k.read) add(f, 2);
  for (const f of k.searched) add(f);
  for (const r of k.ran) {
    const { found, link } = namedIn({ ...r, root: root || '' });
    found.forEach((f) => add(f.path));
    link.forEach((l) => links.set(l, (links.get(l) || 0) + 1));
  }
  if (!reachable) for (const f of k.changed) add(f); // the program it wrote is the code, and nobody else can get it
  const within = (p, dir) => p === dir || p.startsWith(dir.endsWith(path.sep) ? dir : dir + path.sep),
    out = [];
  let hidden = 0;
  for (const [p, n] of [...files].sort((a, b) => b[1] - a[1]).slice(0, 200)) {
    const inside = within(p, base),
      rel = inside ? path.relative(base, p).replaceAll('\\', '/') : null;
    if (!there(p) || temporary(p) || within(base, p) || HOMES.includes(p) || path.dirname(p) === p) continue; // the folder of the code and those above it
    if (SECRET.test(inside ? rel : p)) {
      hidden++;
      continue;
    }
    if (!inside && k.changed.has(p) && !k.read.has(p)) continue; // it made this one
    if (inside && there(p).isDirectory()) continue; // the folders of the code
    if (inside && root && code.commit && reachable && (await committed(git, root, code.commit, rel))) continue;
    if (inside && /^(CLAUDE|AGENTS)(\.local)?\.md$/i.test(path.basename(p))) continue; // a rule, see there
    const now = await printOf(p);
    if (now)
      out.push({
        kind: now.kind,
        name: inside ? rel : nameOf(p),
        path: p,
        where: inside ? 'code' : 'own',
        hash: now.hash,
        size: now.size,
        rows: now.rows,
        n,
        later: there(p).mtimeMs > Date.parse(s.at || 0) + 60000,
      });
  }
  const folders = out.filter((x) => x.kind === 'folder'),
    kept = out.filter((x) => x.kind === 'folder' || !folders.some((f) => within(x.path, f.path)));
  for (const [url, n] of links) {
    const name = linkOf(url);
    if (name && !kept.some((x) => x.name === name)) kept.push({ kind: 'link', name, where: 'own', hash: null, size: 0, rows: null, n });
  }
  return { sources: kept.slice(0, 60), hidden: hidden + Math.max(0, kept.length - 60) };
}
