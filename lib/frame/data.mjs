// The data of a project as a list: the files on this computer, the links and the MCP servers that its sessions used, or that the person has
// added. And a file of that list that somebody else may read where it is: through the server that runs on this computer, as it is now, and
// only to read. A request names an ID and never a path, only the people named for that file get an answer, and it is locked for each of them.
import { createHash, randomBytes } from 'node:crypto';
import { constants, existsSync, statSync } from 'node:fs';
import * as fs from 'node:fs/promises';
import path from 'node:path';
import { place } from './account.mjs';
import { AGENTS, HOME, knew } from './agents.mjs';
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
      if (s.kind !== 'file' && s.kind !== 'folder') return { ...s, there: true };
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

// ───────────────────────── a file that others may read here ─────────────────────────

export async function lend(FILE, account, file, names) {
  const why = closed(file),
    { id } = account.in;
  if (why) throw new Error(why);
  if (!statSync(file).isFile()) throw new Error('one file at a time can be read by others, and not a folder');
  if (names.some((n) => !account.person(n)?.sure)) await account.heardInvites(true).catch(() => {}); // they can have come a moment ago
  for (const n of names) if (!account.person(n)) throw new Error(`you have not added ${n} yet: fiindz frame people add ${n}`);
  const mine = (await running(FILE)).find((s) => s.id === id);
  if (!mine)
    throw new Error(
      `your server does not run on this computer, and a file is read from where it is. To send a copy with a frame: fiindz frame make --with '${nameOf(file)}'`,
    );
  if ((await account.ask('GET', '/v1/data').catch(() => null))?.owner !== account.name) throw new Error('the server that runs is an older fiindz, or was started by somebody else: stop it, and start it again');
  let to;
  change(FILE, (d) => {
    const [key = randomBytes(12).toString('base64url'), was] = Object.entries(d.open).find(([, o]) => o.path === file) || [];
    if (!was && Object.keys(d.open).length >= MOST) throw new Error(`${MOST} files are open already`);
    to = [...new Set([...(was?.to || []), ...names])];
    d.open[key] = { ...was, path: file, to, at: new Date().toISOString() };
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
// → [{ id, path, name, to, read: { who: when }, there }]
export const lentOut = (FILE) =>
  Object.entries(all(FILE).open).map(([id, o]) => ({ id, path: o.path, name: path.basename(o.path), to: o.to, at: o.at, read: o.read || {}, there: existsSync(o.path) }));

const about = (...more) => ['data', ...more];
const title = (s) => safeLine(path.basename(String(s || '')), 120);

// ── the side of the server: it runs on the computer of the one whose files these are ──

// What the server answers with. It works with the keys of the person who runs it, when they are logged in there.
export function lender(FILE, account) {
  let busy = 0;
  const known = (server, name) => {
    account.load(); // the account, the people and the files can have changed since it began
    const { me } = account;
    if (!me || me.id !== server) return null;
    return { me, p: account.person(name) };
  };
  // Is it still that file? A link that was put in its place leads somewhere else
  const still = (o) => {
    try {
      return real(o.path) === o.path && !closed(o.path) && statSync(o.path).isFile();
    } catch {
      return false;
    }
  };
  return {
    // what somebody may read, locked for them. → null without an account here
    list(server, name) {
      const k = known(server, name);
      if (!k) return null;
      if (!k.p) return { owner: k.me.name };
      const l = Object.entries(all(FILE).open)
          .filter(([, o]) => o.to.includes(name) && still(o))
          .map(([id, o]) => {
            const { size, mtimeMs } = statSync(o.path);
            return { id, name: path.basename(o.path), size, at: Math.round(mtimeMs) };
          }),
        what = about('list', server, k.me.name, name),
        sealed = b64(lockFor(Buffer.from(JSON.stringify(l)), k.p.box, what));
      return { owner: k.me.name, sealed, sig: signed(k.me.keys, [...what, sealed]) };
    },
    // One file as it is now, in pieces that are locked one by one, so that its size does not matter. → a stream, or null
    async open(server, id, name) {
      const k = known(server, name),
        o = DATA_ID.test(id) && Object.hasOwn(all(FILE).open, id) ? all(FILE).open[id] : null;
      if (!k?.p || !o?.to.includes(name) || !still(o)) return null;
      if (busy >= AT_ONCE) return 'busy';
      busy++;
      let h = null,
        over = false;
      const end = async () => {
        if (over) return;
        over = true;
        busy--;
        await h?.close().catch(() => {});
      };
      try {
        h = await fs.open(o.path, constants.O_RDONLY | (constants.O_NOFOLLOW || 0));
        const st = await h.stat();
        if (!st.isFile()) throw new Error('no file');
        const key = randomBytes(32),
          what = about('file', server, k.me.name, id, name),
          head = { name: path.basename(o.path), size: st.size, at: Math.round(st.mtimeMs), wrap: b64(lockFor(key, k.p.box, what)) },
          print = createHash('sha256'),
          piece = (b, n, last) => {
            const c = lock(b, key, [...what, n, last]),
              size = Buffer.alloc(4);
            size.writeUInt32BE(c.length);
            return Buffer.concat([size, c]);
          };
        let n = 0,
          at = 0,
          begun = false;
        return new ReadableStream(
          {
            async pull(c) {
              try {
                if (!begun) {
                  begun = true;
                  const j = Buffer.from(JSON.stringify({ sealed: b64(lock(Buffer.from(JSON.stringify({ name: head.name, size: head.size, at: head.at })), key, [...what, 'head'])), wrap: head.wrap, sig: signed(k.me.keys, [...what, head.wrap]) })),
                    size = Buffer.alloc(4);
                  size.writeUInt32BE(j.length);
                  return c.enqueue(new Uint8Array(Buffer.concat([size, j])));
                }
                const b = Buffer.alloc(Math.min(MB, st.size - at)),
                  { bytesRead } = b.length ? await h.read(b, 0, b.length, at) : { bytesRead: 0 };
                if (bytesRead) {
                  at += bytesRead;
                  print.update(b.subarray(0, bytesRead));
                  return c.enqueue(new Uint8Array(piece(b.subarray(0, bytesRead), n++, false)));
                }
                const now = await h.stat(),
                  same = at === st.size && now.size === st.size && now.mtimeMs === st.mtimeMs;
                c.enqueue(new Uint8Array(piece(Buffer.from(JSON.stringify({ same, hash: print.digest('hex') })), n, true)));
                await end();
                if (same)
                  change(FILE, (d) => {
                    if (d.open[id]) (d.open[id].read ||= {})[name] = new Date().toISOString();
                  });
                return c.close();
              } catch (e) {
                await end();
                return c.error(e);
              }
            },
            cancel: end,
          },
          { highWaterMark: 1 },
        );
      } catch (e) {
        await end();
        if (['ENOENT', 'EACCES', 'EPERM', 'ELOOP'].includes(e.code)) return null;
        throw e;
      }
    },
  };
}

// ── the side of the one who reads ──

const theirs = (account, r) => {
  if (!WHO.test(r?.owner || '')) return null;
  return r.owner === account.name ? null : account.person(r.owner);
};
// → [{ owner, id, name, size, at }]: the files that the one who runs the server lets you read
export async function offered(account) {
  const r = await account.ask('GET', '/v1/data').catch((e) => {
      if (e.status === 404) return null; // a server from before there was this, or one in the cloud
      throw e;
    }),
    p = theirs(account, r);
  if (!p || !r.sealed) return [];
  const { id, name, keys } = account.in,
    what = about('list', id, r.owner, name);
  if (!isSigned(p, [...what, r.sealed], r.sig)) throw new Error(`the list of files is not signed by ${r.owner}`);
  const l = JSON.parse(unlockMine(un64(r.sealed), keys, what));
  return (Array.isArray(l) ? l : [])
    .filter((x) => DATA_ID.test(x?.id || ''))
    .slice(0, MOST)
    .map((x) => ({ owner: r.owner, id: x.id, name: title(x.name), size: number(x.size), at: number(x.at) }));
}
// A name of somebody else becomes one of a file in a folder of yours: no path, not hidden, and none that Windows takes for a device.
export const plainName = (s) =>
  title(s)
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
    .replace(/^[.\s-]+|[.\s]+$/g, '')
    .replace(/^(con|prn|aux|nul|com\d|lpt\d)(?=\.|$)/i, '$1-') || 'data';
// Takes one of these to a file. It has its name only when all of it is there and is what was signed. → { file, size, hash }
export async function fetchData(account, x, file, { progress = () => {} } = {}) {
  const { id, name, keys, server, token } = account.in,
    p = account.person(x.owner),
    what = about('file', id, x.owner, x.id, name);
  if (!p) throw new Error(`you have not added ${x.owner} yet`);
  if (existsSync(file)) throw new Error(`there is a ${tilde(file)} already: -o FILE takes another name`);
  const { host } = new URL(place(server).address),
    stop = new AbortController();
  let idle = setTimeout(() => stop.abort(), IDLE),
    res;
  try {
    res = await fetch(`${server}/v1/data/${x.id}`, { headers: { authorization: `Bearer ${token}`, accept: 'application/octet-stream' }, redirect: 'error', signal: stop.signal });
  } catch (e) {
    clearTimeout(idle);
    throw new Error(`cannot reach ${host} (${e.cause?.code || e.name})`);
  }
  const part = path.join(path.dirname(file), `.fiindz-${randomBytes(6).toString('hex')}`);
  let out = null;
  try {
    if (!res.ok) throw new Error(res.status === 404 ? `${x.owner} does not let you read that any more` : safeLine((await res.json().catch(() => ({}))).error || `${host} answered HTTP ${res.status}`, 200));
    out = await fs.open(part, 'wx', 0o600);
    const print = createHash('sha256');
    let have = [],
      held = 0,
      key = null,
      head = null,
      n = 0,
      size = 0,
      done = null;
    const take = (k) => {
      const b = Buffer.concat(have);
      have = [b.subarray(k)];
      held -= k;
      return b.subarray(0, k);
    };
    let want = null;
    for await (const c of res.body) {
      clearTimeout(idle);
      idle = setTimeout(() => stop.abort(), IDLE);
      have.push(Buffer.from(c));
      held += c.length;
      while (!done) {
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
          done = JSON.parse(unlock(b, key, [...what, n, true])); // the last piece says so, so nothing can be cut off
          break;
        }
        n++;
        size += plain.length;
        print.update(plain);
        await out.write(plain);
        progress(size, number(head.size));
      }
    }
    if (!done || size !== head.size) throw new Error('it ended before all of it was here: once more');
    if (!done.same) throw new Error(`${x.owner} changed it while it was read: once more`);
    const hash = print.digest('hex');
    if (hash !== done.hash) throw new Error('what came is not what was sent: once more');
    await out.sync();
    await out.close();
    out = null;
    if (existsSync(file)) throw new Error(`there is a ${tilde(file)} already: -o FILE takes another name`);
    await fs.rename(part, file);
    return { file, size, hash };
  } catch (e) {
    throw e.name === 'AbortError' ? new Error(`${host} has stopped sending: once more`) : e;
  } finally {
    clearTimeout(idle);
    await out?.close().catch(() => {});
    await fs.rm(part, { force: true }).catch(() => {});
    stop.abort();
  }
}
