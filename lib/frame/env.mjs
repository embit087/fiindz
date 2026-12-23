// The keys of the server: a .env of its own, for sources in the cloud that open only with a key. The server reads such a source for the
// people that its owner has granted it to, and only what was granted. They get the answer and never the key.
//   ~/.config/fiindz/frames/.env       the values, for the owner of this computer alone
//   ~/.config/fiindz/frames/keys.json  { NAME: { host: the only one it goes to, header: how, with $NAME in the place of the value } }
import { mkdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { linkOf } from './sources.mjs';
import { alone, edit, load, safeLine, save, tilde } from './text.mjs';

const MB = 1 << 20,
  TIME = 50000, // ms for a source to answer
  MOST = 32 * MB, // and how big its answer can be
  SHORT = 8, // a value that is shorter turns up in an answer by chance
  KEYS = 50;
const NAME = /^[A-Za-z_]\w{0,99}$/,
  HEADER = /^([A-Za-z][\w-]{0,60}): ?([\x20-\x7e]{1,500})$/,
  NOT_THESE = /^(host|connection|content-.*|transfer-encoding|upgrade|te|trailer|cookie2?|proxy-.*|expect|keep-alive|accept.*|user-agent)$/i,
  LOCAL = /^(localhost|127(\.\d+){3}|\[::1\])$/,
  good = (v) => typeof v === 'string' && v.length >= SHORT && v.length <= 8000 && /^[\x21-\x7e]+$/.test(v);
class Told extends Error {} // the one who asked is told

// ───────────────────────── the file ─────────────────────────

const LINE = /^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=\s*(.*)$/;
// → Map of the names and what they stand for
export function envIn(text) {
  const out = new Map();
  for (const line of String(text).replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const [, name, raw] = LINE.exec(line) || [];
    if (!name) continue;
    const [, q, inner] = /^(["'`])(.*?)\1\s*(?:#.*)?$/.exec(raw) || [];
    out.set(name, q ? inner : raw.replace(/(^|\s+)#.*$/, '').trim());
  }
  return out;
}
export function envOf(file) {
  try {
    return statSync(file).size < MB ? envIn(readFileSync(file, 'utf8')) : new Map();
  } catch {
    return new Map();
  }
}
// The line of one name is written, or taken out. The others stay as they are, also those written by hand.
function write(file, name, value) {
  mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  alone(file, () => {
    let was = '';
    try {
      was = readFileSync(file, 'utf8');
    } catch (e) {
      if (e.code !== 'ENOENT') throw e; // one that cannot be read is not written over
    }
    const lines = was.split(/\r?\n/).filter((l) => LINE.exec(l)?.[1] !== name),
      q = /^["'`]|#/.test(value || '') ? (value.includes("'") ? '"' : "'") : '';
    while (lines.length && !lines.at(-1)) lines.pop();
    if (value !== undefined) lines.push(`${name}=${q}${value}${q}`);
    save(file, lines.length ? `${lines.join('\n')}\n` : '');
  });
}

// ───────────────────────── the keys ─────────────────────────

const keysIn = (FILE) => load(FILE.keys, {});
// → [{ name, host, header, there: whether there is a value for it }]
export function keysOf(FILE) {
  const values = envOf(FILE.env);
  return Object.entries(keysIn(FILE)).map(([name, k]) => ({ name, host: k.host, header: k.header, at: k.at, there: good(values.get(name)) }));
}
export const hostOf = (text) => {
  try {
    const u = new URL(/^https?:\/\//.test(text) ? text : `https://${text}`);
    if (u.host && (u.protocol === 'https:' || LOCAL.test(u.hostname))) return u.host;
  } catch {
    /* below */
  }
  throw new Error(`"${text}" is no host, as in api.example.com`);
};
export const isName = (name) => {
  if (!NAME.test(name || '')) throw new Error('first the name of a variable, as in SHOP_TOKEN. What it stands for is asked for afterwards, and never typed here'); // and not repeated: it can be in there
};
// value: what it stands for, or nothing when it is in the file already. Nobody can use it because of that: it is granted one by one
export function putKey(FILE, { name, host, header, value }) {
  isName(name);
  const at = hostOf(host),
    v = value ?? envOf(FILE.env).get(name),
    [, field, form] = HEADER.exec(header || `Authorization: Bearer $${name}`) || [];
  if (!good(v)) throw new Error(`that does not look like a key: it has at least ${SHORT} characters and no spaces`);
  if (header?.includes(v)) throw new Error(`write $${name} there, and not what it stands for`);
  if (!field || NOT_THESE.test(field) || form.split(`$${name}`).length !== 2) throw new Error(`the header is written like this: 'X-Api-Key: $${name}'`);
  const is = keysIn(FILE);
  if (!Object.hasOwn(is, name) && Object.keys(is).length >= KEYS) throw new Error(`${KEYS} keys are there already`);
  // It was granted for the host it had then
  if (Object.hasOwn(is, name) && is[name].host !== at) throw new Error(`${name} is for ${is[name].host}: fiindz frame env remove ${name} comes first`);
  if (value !== undefined) write(FILE.env, name, value);
  edit(FILE.keys, {}, (all) => {
    all[name] = { host: at, header: `${field}: ${form}`, at: new Date().toISOString() };
  });
  return { name, host: at, header: `${field}: ${form}` };
}
export function dropKey(FILE, name) {
  if (!Object.hasOwn(keysIn(FILE), name)) throw new Error(`the server has no ${safeLine(name || 'such key', 60)}: fiindz frame env`);
  edit(FILE.keys, {}, (all) => {
    delete all[name];
  });
  write(FILE.env, name);
}

// ───────────────────────── addresses ─────────────────────────

// What is granted: one address, or with /* at its end all that is below it. → { url, below }
export function sourceOf(text) {
  let u;
  try {
    u = new URL(text);
  } catch {
    throw new Error(`"${safeLine(text, 100)}" is no address`);
  }
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && LOCAL.test(u.hostname))) throw new Error('that has to be https, or http on this computer: otherwise a key can be read on the way');
  u.hash = '';
  const below = /\/\*$/.test(u.pathname) && !u.search,
    clean = linkOf(u.href);
  if (u.username || u.password || clean !== u.href.replace(/["'<>\\^`{|}]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`))
    throw new Error('there is a key or a password in that address. It goes into the .env of the server: fiindz frame env add NAME HOST');
  if (u.pathname.replace(/\/\*$/, '').includes('*')) throw new Error('a * is only at the end of an address, after a /');
  if (!within({ url: below ? u.href.slice(0, -1) : u.href, below }, u.pathname.replace(/\*$/, '') + u.search)) throw new Error('that address can be read in more than one way: write it without %2F, %2E and \\');
  return { url: below ? u.href.slice(0, -1) : u.href, below };
}
export const shown = (o) => `${o.url.replace(/^https:\/\//, '')}${o.below ? '*' : ''}`;
// ask: a path, with what stands after the ?. → the address, or null when it is not within what was granted. A / or a . in another spelling can
// be another place for the one who answers, so there is only one spelling.
export function within(o, ask) {
  if (typeof ask !== 'string' || ask.length > 4000 || !/^\/(?!\/)/.test(ask) || /[\\\s#\x00-\x1f\x7f]/.test(ask) || /%(2e|2f|5c|25|[01]|7f|c[01])|\/\.\.?(;|\/|$)/i.test(ask.split('?')[0])) return null;
  const base = new URL(o.url),
    u = new URL(base.origin + ask);
  if (u.origin !== base.origin) return null;
  return (o.below ? u.pathname.startsWith(base.pathname) : u.pathname + u.search === base.pathname + base.search) ? u : null;
}

// ───────────────────────── asking ─────────────────────────

// The ways in which programs write a value: an answer with one of them in it does not go on
function formsOf(v) {
  const in64 = [0, 1, 2].map((i) => {
    const s = Buffer.from('\0'.repeat(i) + v).toString('base64').replace(/=+$/, '');
    return s.slice(i ? i + 1 : 0, (v.length + i) % 3 ? -1 : undefined); // without the letters that also stand for what is beside it
  });
  return [...new Set([v, encodeURIComponent(v), JSON.stringify(v).slice(1, -1), Buffer.from(v).toString('hex'), ...in64, ...in64.map((s) => s.replaceAll('+', '-').replaceAll('/', '_'))])];
}
// o: what was granted, with the names of the keys it was granted with. u: from within(). Only to read, and nothing of the request of the
// other person goes along but the address. All of the answer is here before any of it goes on, because the key could be in it.
// → { status, type, bytes }, or { why, ... } when there is no answer
export async function askCloud(FILE, o, u) {
  const stop = AbortSignal.timeout(TIME),
    keys = keysIn(FILE),
    values = envOf(FILE.env),
    headers = { accept: '*/*', 'user-agent': 'fiindz' },
    hidden = [];
  try {
    for (const name of o.keys || []) {
      const k = Object.hasOwn(keys, name) ? keys[name] : null,
        v = values.get(name);
      if (!k || k.host !== u.host || !good(v)) throw new Told(`the server does not have ${name} any more`);
      const [, field, form] = HEADER.exec(k.header);
      headers[field.toLowerCase()] = form.replace(`$${name}`, () => v);
      hidden.push(...formsOf(v));
    }
    let at = u,
      res;
    for (let i = 0; ; i++) {
      res = await fetch(at, { headers, redirect: 'manual', signal: stop });
      const to = res.status >= 300 && res.status < 400 && res.headers.get('location');
      if (!to) break;
      await res.body?.cancel();
      const next = new URL(to, at);
      at = i < 3 && next.origin === u.origin && within(o, next.pathname + next.search);
      if (!at) throw new Told(`${u.host} leads to another place, and that was not granted`);
    }
    const parts = [];
    let size = 0;
    for await (const c of res.body || []) {
      size += c.length;
      if (size > MOST) throw new Told(`the answer is bigger than ${MOST / MB} MB: ask for a part of it`);
      parts.push(c);
    }
    const bytes = Buffer.concat(parts),
      type = safeLine(res.headers.get('content-type') || 'application/octet-stream', 120);
    if (hidden.some((f) => bytes.includes(f) || type.includes(f))) throw new Told('the answer has the key in it, so it does not go on');
    return { status: res.status, type, bytes };
  } catch (e) {
    // and no more than that: the text of an error can have the request in it
    const why = e instanceof Told ? e.message : stop.aborted ? `${u.host} did not answer in time` : `${u.host} cannot be reached from the server`;
    return { why, status: 502, type: 'text/plain; charset=utf-8', bytes: Buffer.from(`${why}\n`) };
  }
}
export const envFile = (FILE) => tilde(FILE.env);
