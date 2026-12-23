// The data of a project as a list: the files on this computer, the links and the MCP servers that its sessions used, or that the person has
// added. And a file of that list that somebody else may read where it is: through the server that runs on this computer, as it is now, and
// only to read. A request names an ID and never a path, only the people named for that file get an answer, and it is locked for each of them.
import { createHash, randomBytes } from 'node:crypto';
import { constants, existsSync, statSync } from 'node:fs';
import * as fs from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { place } from './account.mjs';
import { AGENTS, HOME, knew } from './agents.mjs';
import { askCloud, dropKey, keysOf, shown, within } from './env.mjs';
import { b64, isSigned, lock, lockFor, signed, un64, unlock, unlockMine } from './keys.mjs';
import { running } from './servers.mjs';
import { git, setupOf } from './setup.mjs';
import { linkOf, nameOf, printOf, SECRET } from './sources.mjs';
import { edit, load, real, safeLine, tilde, untilde } from './text.mjs';
import { WHO } from './words.mjs';

const MB = 1 << 20,
  MOST = 200, // sources in the list of one project, and files that are open to others
  AT_ONCE = 6, // files that are read by others at the same time
  IDLE = 60000; // ms without a byte, and it is given up
const DATA_ID = /^[\w-]{16}$/;
const number = (n) => (Number.isSafeInteger(n) && n >= 0 ? n : 0);

// ───────────────────────── the list of a project ─────────────────────────

const all = (FILE) => {
  const d = load(FILE.data, {});
  return { projects: d.projects || {}, open: d.open || {} };
};
const change = (FILE, f) =>
  edit(FILE.data, {}, (d) => {
    d.projects ||= {};
    d.open ||= {};
    f(d);
  });
// The folder that the list belongs to: the whole of the code, when there is some
export const projectAt = async (folder) => real((await git(folder, 'rev-parse', '--show-toplevel')) || folder);
// What is hidden, and what looks like a key, is never in it. → why not, or ''
export function closed(file) {
  const home = path.relative(real(HOME), file),
    inside = (home.startsWith('..') || path.isAbsolute(home) ? path.resolve(file) : home).split(path.sep);
  if (SECRET.test(file)) return `${tilde(file)} looks like something that opens an account, so it goes nowhere`;
  // Programs keep what they know there: but for these, which are folders of the cloud
  if (process.platform === 'darwin' && inside[0] === 'Library' && !/^(CloudStorage|Mobile Documents)$/.test(inside[1])) inside[0] = '.Library';
  if (inside.some((p) => /^\.[^.]|^AppData$/i.test(p))) return `${tilde(file)} is hidden, or in a hidden folder, so it goes nowhere`;
  return '';
}
const openAs = (FILE, file) => Object.entries(all(FILE).open).find(([, o]) => o.path === file) || [];
// → [{ kind, name, path, hash, size, rows, there, open: { id, to, read } }]
export async function listOf(FILE, root) {
  const items = all(FILE).projects[root] || [];
  return Promise.all(
    items.map(async (s) => {
      if (s.kind !== 'file' && s.kind !== 'folder') {
        const o = s.kind === 'link' && lentOut(FILE).find((x) => x.url && (x.url === s.name || x.name === s.name.replace(/^https:\/\//, '')));
        return { ...s, there: true, ...(o && { open: { id: o.id, to: o.to, read: o.read, keys: o.keys } }) };
      }
      const now = await printOf(s.path),
        [id, o] = openAs(FILE, s.path);
      return { ...s, ...now, kind: now?.kind || s.kind, there: !!now, ...(o && { open: { id, to: o.to, read: o.read || {} } }) };
    }),
  );
}
// what: a file, a folder, or the address of something in the cloud. → its row
export async function add(FILE, root, what, cwd) {
  let s;
  if (/^https?:\/\//i.test(what)) {
    const name = linkOf(what);
    if (!name) throw new Error('there is no address left without the key in it');
    s = { kind: 'link', name };
  } else {
    const p = real(path.resolve(cwd, untilde(what))),
      now = await printOf(p);
    if (!now) throw new Error(`there is no file ${tilde(p)}`);
    const why = closed(p);
    if (why) throw new Error(why);
    s = { kind: now.kind, name: nameOf(p), path: p };
  }
  let is = false;
  change(FILE, (d) => {
    const l = (d.projects[root] ||= []);
    is = l.some((x) => x.name === s.name);
    if (is) return;
    if (l.length >= MOST) throw new Error(`${MOST} sources are in the list already`);
    l.push({ ...s, at: new Date().toISOString() });
  });
  return { ...s, is };
}
// Only the row goes. What it stands for stays where it is, and nobody reads it from here any more.
export function remove(FILE, root, s) {
  change(FILE, (d) => {
    d.projects[root] = (d.projects[root] || []).filter((x) => x.name !== s.name);
    if (s.open) delete d.open[s.open.id];
  });
}
// What the sessions of a folder used: files outside of the code, links and MCP servers. → { found: [sources], sessions, hidden }
export async function usedBy(sessions) {
  const found = new Map();
  let hidden = 0;
  for (const s of sessions) {
    const of = await setupOf(s, await knew(s), AGENTS[s.agent].name);
    hidden += of.hidden;
    for (const x of of.sources) {
      if (x.path && closed(x.path)) hidden++;
      else if (!found.has(x.name)) found.set(x.name, x.kind === 'file' || x.kind === 'folder' ? { kind: x.kind, name: nameOf(x.path), path: x.path } : { kind: x.kind, name: x.name });
    }
  }
  return { found: [...found.values()], sessions: sessions.length, hidden };
}
export const keepAll = (FILE, root, found) => {
  let n = 0;
  change(FILE, (d) => {
    const l = (d.projects[root] ||= []);
    for (const s of found)
      if (l.length < MOST && !l.some((x) => x.name === s.name)) {
        l.push({ ...s, at: new Date().toISOString() });
        n++;
      }
  });
  return n;
};

// ───────────────────────── what others may read here ─────────────────────────

// what: a file, or an address: { url, below, keys: the names of those it is granted with }. A key that comes later is not in it
export async function lend(FILE, account, what, names) {
  names = [...new Set(names)];
  const { id } = account.in,
    s = typeof what === 'string' ? { path: what } : what;
  if (s.path) {
    const why = closed(s.path);
    if (why) throw new Error(why);
    if (!statSync(s.path).isFile()) throw new Error('one file at a time can be read by others, and not a folder');
  }
  if (names.some((n) => !account.person(n)?.sure)) await account.heardInvites(true).catch(() => {}); // they can have come a moment ago
  for (const n of names) if (!account.person(n)) throw new Error(`you have not added ${n} yet: fiindz frame people add ${n}`);
  const mine = (await running(FILE)).find((x) => x.id === id);
  if (!mine)
    throw new Error(
      s.path
        ? `your server does not run on this computer, and a file is read from where it is. To send a copy with a frame: fiindz frame make --with '${nameOf(s.path)}'`
        : 'your server does not run on this computer, and it is the one that reads this for others',
    );
  const now = await account.ask('GET', '/v1/data').catch(() => null);
  if (now?.owner !== account.name || (s.url && !now.links)) throw new Error('the server that runs is an older fiindz, or was started by somebody else: stop it, and start it again');
  let to;
  change(FILE, (d) => {
    const is = (o) => (s.path ? o.path === s.path : o.url === s.url && !!o.below === !!s.below),
      [key = randomBytes(12).toString('base64url'), was] = Object.entries(d.open).find(([, o]) => is(o)) || [];
    if (!was && Object.keys(d.open).length >= MOST) throw new Error(`${MOST} of them are open already`);
    to = [...new Set([...(was?.to || []), ...names])];
    d.open[key] = { ...was, ...s, to, at: new Date().toISOString() };
  });
  return to;
}
// who: only from that person. → who can still read it
export function close(FILE, id, who) {
  let left = [];
  change(FILE, (d) => {
    const o = d.open[id];
    if (!o) return;
    left = who ? o.to.filter((n) => n !== who) : [];
    if (left.length) o.to = left;
    else delete d.open[id];
  });
  return left;
}
// → [{ id, path or url, below, name, to, read: { who: when }, there, keys: the names of those it was granted with }]
export const lentOut = (FILE) =>
  Object.entries(all(FILE).open).map(([id, o]) => ({
    id,
    path: o.path,
    url: o.url,
    below: !!o.below,
    name: o.url ? shown(o) : path.basename(o.path),
    to: o.to,
    at: o.at,
    read: o.read || {},
    there: o.url ? true : existsSync(o.path),
    keys: o.keys || [],
  }));
// A key goes, and with it all that was granted with it
export function takeKey(FILE, name) {
  dropKey(FILE, name);
  for (const o of lentOut(FILE)) if (o.keys.includes(name)) close(FILE, o.id);
}

const about = (...more) => ['data', ...more];
const title = (s) => safeLine(path.basename(String(s || '')), 120);

// Something in pieces that are locked one by one, so that its size does not matter, and the last one says what all of it was.
// next: () → bytes, or null at its end. ends: () → what else the last piece says. close: when it is over, also when nobody wants the rest
function inPieces({ me, box, what, head, next, ends, close: over }) {
  const key = randomBytes(32),
    wrap = b64(lockFor(key, box, what)),
    print = createHash('sha256'),
    framed = (b) => {
      const size = Buffer.alloc(4);
      size.writeUInt32BE(b.length);
      return new Uint8Array(Buffer.concat([size, b]));
    };
  let n = 0,
    begun = false;
  return new ReadableStream(
    {
      async pull(c) {
        try {
          if (!begun) {
            begun = true;
            return c.enqueue(
              framed(Buffer.from(JSON.stringify({ sealed: b64(lock(Buffer.from(JSON.stringify(head)), key, [...what, 'head'])), wrap, sig: signed(me.keys, [...what, wrap]) }))),
            );
          }
          const b = await next();
          if (b?.length) {
            print.update(b);
            return c.enqueue(framed(lock(b, key, [...what, n++, false])));
          }
          c.enqueue(framed(lock(Buffer.from(JSON.stringify({ ...(await ends()), hash: print.digest('hex') })), key, [...what, n, true])));
          await over();
          return c.close();
        } catch (e) {
          await over();
          return c.error(e);
        }
      },
      cancel: over,
    },
    { highWaterMark: 1 },
  );
}

// ── the side of the server: it runs on the computer of the one whose files these are ──

// What the server answers with. It works with the keys of the person who runs it, when they are logged in there.
export function lender(FILE, account) {
  let busy = 0,
    heard = 0;
  const known = (server, name) => {
    account.load(); // the account, the people and the files can have changed since it began
    const { me } = account;
    if (!me || me.id !== server) return null;
    return { me, p: account.person(name) };
  };
  // Is it still that file? A link that was put in its place leads somewhere else
  const still = (o) => {
    if (o.url) return true;
    try {
      return real(o.path) === o.path && !closed(o.path) && statSync(o.path).isFile();
    } catch {
      return false;
    }
  };
  const wasRead = (id, name) =>
    change(FILE, (d) => {
      if (d.open[id]) (d.open[id].read ||= {})[name] = new Date().toISOString();
    });

  // A file as it is now
  async function ofFile(o, more, done, id, name) {
    let h = null;
    try {
      h = await fs.open(o.path, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
      const st = await h.stat();
      if (!st.isFile()) throw new Error('no file');
      let at = 0;
      return inPieces({
        ...more,
        head: { name: path.basename(o.path), size: st.size, at: Math.round(st.mtimeMs) },
        next: async () => {
          const b = Buffer.alloc(Math.min(MB, st.size - at)),
            { bytesRead } = b.length ? await h.read(b, 0, b.length, at) : { bytesRead: 0 };
          at += bytesRead;
          return b.subarray(0, bytesRead);
        },
        ends: async () => {
          const now = await h.stat(),
            same = at === st.size && now.size === st.size && now.mtimeMs === st.mtimeMs;
          if (same) wasRead(id, name);
          return { same };
        },
        close: async () => {
          done();
          await h.close().catch(() => {});
        },
      });
    } catch (e) {
      done();
      await h?.close().catch(() => {});
      if (['ENOENT', 'EACCES', 'EPERM', 'ELOOP'].includes(e.code)) return null;
      throw e;
    }
  }
  // A source in the cloud, asked here with the key that it was granted with
  async function ofCloud(o, u, more, done, id, name) {
    const r = await askCloud(FILE, o, u);
    let at = 0;
    if (!r.why) wasRead(id, name);
    return inPieces({
      ...more,
      head: { name: path.posix.basename(u.pathname) || u.host, size: r.bytes.length, at: Date.now(), status: r.status, type: r.type, ...(r.why && { why: r.why }) },
      next: async () => r.bytes.subarray(at, (at += MB)),
      ends: async () => ({ same: true }),
      close: async () => done(),
    });
  }
  return {
    // what somebody may read, locked for them. → null without an account here
    async list(server, name) {
      let k = known(server, name);
      if (!k) return null;
      // They can have come with an invitation a moment ago, and the person who runs this has not looked since
      if (!k.p && name !== k.me.name && Date.now() - heard > 5000) {
        heard = Date.now();
        await account.heardInvites(true).catch(() => {});
        k = known(server, name);
        if (!k) return null;
      }
      if (!k.p) return { owner: k.me.name, links: true };
      const { open } = all(FILE),
        files = Object.entries(open)
          .filter(([, o]) => o.to.includes(name) && still(o))
          .map(([id, o]) => {
            if (o.url) return { id, name: shown(o), url: o.url, below: !!o.below, keys: o.keys || [] };
            const { size, mtimeMs } = statSync(o.path);
            return { id, name: path.basename(o.path), size, at: Math.round(mtimeMs) };
          }),
        // Of a key they see its name and its host, also when nothing of it is granted to them. Not where else it is used, nor by whom
        l = { files, keys: keysOf(FILE).map(({ name: n, host, there }) => ({ name: n, host, there })) },
        what = about('list', server, k.me.name, name),
        sealed = b64(lockFor(Buffer.from(JSON.stringify(l)), k.p.box, what));
      return { owner: k.me.name, links: true, sealed, sig: signed(k.me.keys, [...what, sealed]) };
    },
    // asked: what of an address, locked for the one whose key it is and signed by the one who asks. → a stream, 'busy', or null
    async open(server, id, name, asked) {
      const k = known(server, name),
        o = DATA_ID.test(id) && Object.hasOwn(all(FILE).open, id) ? all(FILE).open[id] : null;
      if (!k?.p || !o?.to.includes(name) || !still(o)) return null;
      let u = null;
      if (o.url) {
        const [sealed, sig] = String(asked || '').split('.'),
          what = about('ask', server, k.me.name, id, name);
        if (!isSigned(k.p, [...what, sealed], sig)) return null;
        try {
          u = within(o, JSON.parse(unlockMine(un64(sealed), k.me.keys, what)).path);
        } catch {
          /* it is not for this one */
        }
        if (!u) return null;
      }
      if (busy >= AT_ONCE) return 'busy';
      busy++;
      let over = false;
      const done = () => {
          if (!over) busy--;
          over = true;
        },
        more = { me: k.me, box: k.p.box, what: about('file', server, k.me.name, id, name) };
      return u ? ofCloud(o, u, more, done, id, name) : ofFile(o, more, done, id, name);
    },
  };
}

// ── the side of the one who reads ──

const theirs = (account, r) => {
  if (!WHO.test(r?.owner || '')) return null;
  return r.owner === account.name ? null : account.person(r.owner);
};
// → [{ owner, id, name, size, at }, or with url and below for a source in the cloud]: what the one who runs the server lets you read, and with
// it keys: [{ owner, name, host, granted: those of the list that go with it }]
export async function offered(account) {
  const r = await account.ask('GET', '/v1/data').catch((e) => {
      if (e.status === 404) return null; // a server from before there was this, or one in the cloud
      throw e;
    }),
    p = theirs(account, r);
  if (!p || !r.sealed) return Object.assign([], { keys: [] });
  const { id, name, keys } = account.in,
    what = about('list', id, r.owner, name);
  if (!isSigned(p, [...what, r.sealed], r.sig)) throw new Error(`the list of files is not signed by ${r.owner}`);
  const l = JSON.parse(unlockMine(un64(r.sealed), keys, what)),
    list = (x) => (Array.isArray(x) ? x : []).slice(0, MOST),
    word = (x) => safeLine(String(x || ''), 200);
  const given = list(l.files)
    .filter((x) => DATA_ID.test(x?.id || ''))
    .map((x) => {
      if (!x.url) return { owner: r.owner, id: x.id, name: title(x.name), size: number(x.size), at: number(x.at) };
      try {
        const { origin, host, pathname, search } = new URL(x.url);
        return { owner: r.owner, id: x.id, url: origin + pathname + search, below: !!x.below, host, get: word(`${r.owner}/${host}${pathname}${search}`), name: word(shown(x)), keys: list(x.keys).map(word), size: 0, at: 0 };
      } catch {
        return null;
      }
    })
    .filter(Boolean);
  return Object.assign(given, {
    // what the server has a key for, and what of it is granted to you
    keys: list(l.keys).map((k) => ({ owner: r.owner, name: word(k?.name), host: word(k?.host), there: !!k?.there, granted: given.filter((x) => x.keys?.includes(word(k?.name))) })),
  });
}
// The one that an address is within, as it is written after the name of the owner: ada/api.example.com/v1/orders/7?full=1. → { x, path }
export function grantedFor(given, text) {
  for (const x of given)
    if (x.url && text.startsWith(`${x.owner}/${x.host}`)) {
      const ask = text.slice(`${x.owner}/${x.host}`.length).replace(/\*$/, '') || '/';
      if (within(x, ask)) return { x, path: ask };
    }
  return null;
}
// A name of somebody else becomes one of a file in a folder of yours: no path, not hidden, and none that Windows takes for a device.
export const plainName = (s) =>
  title(s)
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
    .replace(/^[.\s-]+|[.\s]+$/g, '')
    .replace(/^(con|prn|aux|nul|com\d|lpt\d)(?=\.|$)/i, '$1-') || 'data';
// Reads one of them. into: { write(bytes), done(head) }, which gets it piece by piece, and has all of it, as it was signed, when this ends.
// ask: what of a source in the cloud, as a path. → { head, size, hash }
async function receive(account, x, { ask, write, progress = () => {} }) {
  const { id, name, keys, server, token } = account.in,
    p = account.person(x.owner),
    what = about('file', id, x.owner, x.id, name);
  if (!p) throw new Error(`you have not added ${x.owner} yet`);
  const headers = { authorization: `Bearer ${token}`, accept: 'application/octet-stream' },
    { host } = new URL(place(server).address),
    stop = new AbortController();
  if (x.url) {
    // The address is locked too: what somebody looks for can say a lot
    const asks = about('ask', id, x.owner, x.id, name),
      sealed = b64(lockFor(Buffer.from(JSON.stringify({ path: ask })), p.box, asks));
    headers['x-ask'] = `${sealed}.${signed(keys, [...asks, sealed])}`;
  }
  let idle = setTimeout(() => stop.abort(), IDLE),
    res;
  try {
    res = await fetch(`${server}/v1/data/${x.id}`, { headers, redirect: 'error', signal: stop.signal });
  } catch (e) {
    clearTimeout(idle);
    throw new Error(`cannot reach ${host} (${e.cause?.code || e.name})`);
  }
  try {
    if (!res.ok) throw new Error(res.status === 404 ? `${x.owner} does not let you read that any more` : safeLine((await res.json().catch(() => ({}))).error || `${host} answered HTTP ${res.status}`, 200));
    const print = createHash('sha256');
    let have = [],
      held = 0,
      want = null,
      key = null,
      head = null,
      n = 0,
      size = 0,
      end = null;
    const take = (k) => {
      const b = Buffer.concat(have);
      have = [b.subarray(k)];
      held -= k;
      return b.subarray(0, k);
    };
    for await (const c of res.body) {
      clearTimeout(idle);
      idle = setTimeout(() => stop.abort(), IDLE);
      have.push(Buffer.from(c));
      held += c.length;
      while (!end) {
        if (want === null) {
          if (held < 4) break;
          want = take(4).readUInt32BE();
          if (want > 2 * MB) throw new Error('that is no file of fiindz');
        }
        if (held < want) break;
        const b = take(want);
        want = null;
        if (!key) {
          const h = JSON.parse(b);
          if (!isSigned(p, [...what, h.wrap], h.sig)) throw new Error(`what came is not what ${x.owner} signed`);
          key = unlockMine(un64(h.wrap), keys, what);
          head = JSON.parse(unlock(un64(h.sealed), key, [...what, 'head']));
          continue;
        }
        let plain;
        try {
          plain = unlock(b, key, [...what, n, false]);
        } catch {
          end = JSON.parse(unlock(b, key, [...what, n, true])); // the last piece says so, so nothing can be cut off
          break;
        }
        n++;
        size += plain.length;
        print.update(plain);
        await write(plain);
        progress(size, number(head.size));
      }
    }
    if (!end || size !== head.size) throw new Error('it ended before all of it was here: once more');
    if (!end.same) throw new Error(`${x.owner} changed it while it was read: once more`);
    const hash = print.digest('hex');
    if (hash !== end.hash) throw new Error('what came is not what was sent: once more');
    return { head, size, hash };
  } catch (e) {
    throw e.name === 'AbortError' ? new Error(`${host} has stopped sending: once more`) : e;
  } finally {
    clearTimeout(idle);
    stop.abort();
  }
}
// To a file. It has its name only when all of it is there and is what was signed. → { file, size, hash }
export async function fetchData(account, x, file, { ask, progress } = {}) {
  const taken = () => {
      if (existsSync(file)) throw new Error(`there is a ${tilde(file)} already: -o FILE takes another name`);
    },
    part = path.join(path.dirname(file), `.fiindz-${randomBytes(6).toString('hex')}`);
  taken();
  let out = null;
  try {
    out = await fs.open(part, 'wx', 0o600);
    const { head, size, hash } = await receive(account, x, { ask, progress, write: (b) => out.write(b) });
    if (head.why || (head.status && (head.status < 200 || head.status > 299))) throw new Error(head.why ? safeLine(head.why, 300) : `${x.host} answered HTTP ${number(head.status)}`);
    await out.sync();
    await out.close();
    out = null;
    taken();
    await fs.rename(part, file);
    return { file, size, hash };
  } finally {
    await out?.close().catch(() => {});
    await fs.rm(part, { force: true }).catch(() => {});
  }
}
// A source in the cloud as one answer, for a program that asks for it. → { status, type, bytes }
export async function askGranted(account, x, ask) {
  const parts = [],
    { head } = await receive(account, x, { ask, write: (b) => parts.push(b) }),
    status = number(head.status);
  return { status: status >= 200 && status < 600 ? status : 502, type: safeLine(String(head.type || ''), 120).replace(/[^\x20-\x7e]/g, '') || 'application/octet-stream', bytes: Buffer.concat(parts) };
}

// A port on this computer that stands for one host: a program has only the beginning of its address changed, and needs no key. A page in the
// browser cannot use it, and there is nothing but reading.
export async function openPort(account, given, host, port = 0) {
  const mine = given.filter((x) => x.url && x.host === host);
  const http = createServer(async (q, r) => {
    const at = http.address().port,
      say = (status, type, bytes) => {
        r.writeHead(status, { 'content-type': type, 'content-length': bytes.length, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox" });
        r.end(q.method === 'HEAD' ? undefined : bytes);
      },
      no = (status, text) => say(status, 'text/plain; charset=utf-8', Buffer.from(`${text}\n`));
    try {
      if (![`127.0.0.1:${at}`, `localhost:${at}`].includes(q.headers.host) || q.headers.origin || !/^(none|same-origin)?$/.test(q.headers['sec-fetch-site'] || '')) return no(403, 'this is for programs on this computer, and not for pages');
      if (q.method !== 'GET' && q.method !== 'HEAD') return no(405, 'only to read');
      const x = mine.find((y) => within(y, q.url));
      if (!x) return no(403, `not granted: ${host} is open to you at ${mine.map((y) => y.name).join(', ')}`);
      const a = await askGranted(account, x, q.url);
      return say(a.status, a.type, a.bytes);
    } catch (e) {
      return no(502, safeLine(e.message, 300));
    }
  });
  await new Promise((done, not) => http.listen(port, '127.0.0.1', done).on('error', not));
  return { url: `http://127.0.0.1:${http.address().port}`, close: () => (http.closeAllConnections(), http.close()) };
}
