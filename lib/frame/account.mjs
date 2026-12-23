// An account on a server: coming in, the people you know there, and what goes to them and comes from them. The private keys and the
// word that opens the account stay in account.json, which only you can read.
import { createHmac, randomBytes } from 'node:crypto';
import { rmSync } from 'node:fs';
import { isIP } from 'node:net';
import { networkInterfaces } from 'node:os';
import {
  b64,
  fingerprint,
  fromPassphrase,
  isPublic,
  isSigned,
  keepKeys,
  lock,
  lockFor,
  newKeys,
  openKeys,
  plain,
  publicOf,
  sha,
  signed,
  un64,
  unlock,
  unlockMine,
  wordsOf,
} from './keys.mjs';
import { slug } from './frames.mjs';
import { packed, read, unpacked } from './pack.mjs';
import { apart, both, LIMIT } from './server.mjs';
import { asWords, useOf } from './feedback.mjs';
import { alone, edit, load, safe, safeLine, save } from './text.mjs';
import { ID, WHO } from './words.mjs';

// feedback is written by an agent, in parts: feedback.mjs
export const KINDS = { question: 'asks', answer: 'answers', result: 'has a result', note: 'writes', feedback: 'gives feedback' },
  TYPED = Object.keys(KINDS).filter((k) => k !== 'feedback'),
  LONG = 20000;
const hex = (s) => sha(s).toString('hex'),
  short = (b) => b64(b).slice(0, 11),
  TOKEN = /^[a-z][a-z0-9-]{1,23}\.[\w-]{8}\.[\w-]{43}$/,
  KEPT = 1000, // letters that were read
  UNREAD = 200, // and not read, of one person
  SETTLES = 600000, // ms: so long a letter that is announced and not there may still come
  ROOM = 1 << 30; // for the frames of one person
// A number and a list as a server says them, and it can say anything.
const number = (n, most = 8.64e15) => (Number.isFinite(+n) && +n > 0 ? Math.min(Math.round(+n), most) : 0),
  list = (a) => (Array.isArray(a) ? a.filter((x) => x && typeof x === 'object') : []);

// ───────────────────────── the way to a server ─────────────────────────

const NEAR = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|\[?(::1|f[cd]|fe80))/i;
// → { address, plain: without TLS, and not on this computer }. Without TLS only to this computer, or inside a network of your own.
export function place(text) {
  let u;
  try {
    u = new URL(/^[a-z][\w+.-]*:\/\//i.test(text) ? text : `${NEAR.test(text) ? 'http' : 'https'}://${text}`);
  } catch {
    throw new Error('this is not the address of a server');
  }
  const host = u.hostname.replace(/^\[|\]$/g, ''),
    mine = isIP(host) ? NEAR.test(host) : host === 'localhost' || !host.includes('.') || /\.(local|lan|internal|home\.arpa)$/i.test(host);
  if (!/^https?:$/.test(u.protocol) || u.username || (u.protocol === 'http:' && !mine))
    throw new Error('outside of your own network the address has to begin with https://');
  return { address: `${u.origin}${u.pathname.replace(/\/+$/, '')}`, plain: u.protocol === 'http:' && !/^(localhost|127\.|::1)/.test(host) };
}
// A server that listens everywhere is reached by the address of this computer in its network, and that is what others can type.
export function reachable(url) {
  if (!/\/\/(0\.0\.0\.0|\[::\])/.test(url)) return url;
  const all = Object.values(networkInterfaces())
    .flat()
    .filter((a) => a.family === 'IPv4' && !a.internal)
    .map((a) => a.address);
  return `http://${all.find((a) => NEAR.test(a) && !a.startsWith('169.254.')) || '127.0.0.1'}:${new URL(url).port}`;
}
export class Gone extends Error {}
export async function call(address, method, path, { token, json, bytes, accept, wait, headers = {} } = {}) {
  let res;
  const body = bytes ?? (json ? JSON.stringify(json) : undefined);
  try {
    res = await fetch(`${address}${path}`, {
      method,
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(wait || (bytes || accept ? 300000 : 15000)),
      headers: {
        ...(json ? { 'content-type': 'application/json' } : {}),
        ...(bytes ? { 'content-type': 'application/octet-stream' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        accept: accept || 'application/json',
        ...headers,
      },
    });
  } catch (e) {
    throw new Error(`cannot reach ${new URL(address).host} (${e.cause?.code || e.name})`);
  }
  if (res.ok)
    return accept
      ? Buffer.from(await res.arrayBuffer())
      : res.json().catch(() => {
          throw new Error(`${new URL(address).host} is no server of fiindz`);
        });
  let said = '';
  try {
    said = safeLine((await res.json()).error, 200);
  } catch {
    /* not one of ours */
  }
  throw Object.assign(new (res.status === 404 ? Gone : Error)(said || `${new URL(address).host} answered HTTP ${res.status}`), {
    status: res.status,
  });
}

// ───────────────────────── you ─────────────────────────

const INVITATION = /^(https?:\/\/[^\s#?]+)\/i#([\w-]{22})(?:\.([\w-]{22})\.([a-z][a-z0-9-]{1,23})\.([\w-]{11}))?$/;
// An invitation in what somebody pastes: the link alone, or the command around it that the page of the link shows.
// → { link, server, plain, by: who invites, when the link says it }, { why: what is wrong with it }, or null when there is none
export function invitationIn(text) {
  const [all] = /https?:\/\/[^\s#?'"]+\/i#[^\s'"]*/i.exec(String(text ?? '')) || [];
  if (!all) return null;
  const [link, at, , , by = null] = INVITATION.exec(all.replace(/[.,;:!)\]>]+$/, '')) || []; // the end of a sentence is not the link
  if (!link) return { why: 'a part of the link is missing, a chat may have cut it off: ask for it again' };
  try {
    const { address, plain } = place(at);
    return { link: `${address}${link.slice(at.length)}`, server: address, plain, by };
  } catch (e) {
    return { why: e.message };
  }
}
export const weak = (p, name) => {
  const t = plain(p);
  return t.length < 12
    ? 'that is too short: at least 12 letters, or a few words'
    : new Set(t.toLowerCase()).size < 6 || t.toLowerCase().includes('password') || t.toLowerCase().replace(/[^a-z]/g, '') === name
      ? 'that is too easy to guess'
      : '';
};
const proofOf = (secret, name, p) =>
  b64(
    createHmac('sha256', un64(secret))
      .update(JSON.stringify([name, p.sign, p.box]))
      .digest(),
  );

export class Account {
  constructor(FILE, frames) {
    this.FILE = FILE;
    this.frames = frames;
    this.load();
  }
  load() {
    this.me = load(this.FILE.account, null);
    this.all = load(this.FILE.people, {});
    this.inbox = { ...EMPTY(), ...load(this.FILE.inbox, {}) };
  }
  // A panel stays open for hours, and another window changes these files meanwhile. So a change is made to what is in the file now, and
  // never to what was read at the start: a letter that the other one has fetched is not on the server any more.
  changeInbox(f) {
    this.inbox = edit(this.FILE.inbox, {}, (now) => {
      const all = { ...EMPTY(), ...now };
      f(all);
      return all;
    });
  }
  changePeople(f) {
    this.all = edit(this.FILE.people, {}, (all) => {
      f((all[this.in.id] ||= {}));
    });
  }
  changeMe(f) {
    alone(this.FILE.account, () => {
      const me = load(this.FILE.account, null);
      if (me?.token !== this.me.token) return; // signed out in another window
      f(me);
      save(this.FILE.account, JSON.stringify(me, null, 1));
      this.me = me;
    });
  }
  keepMe() {
    alone(this.FILE.account, () => save(this.FILE.account, JSON.stringify(this.me, null, 1)));
  }
  get name() {
    return this.me?.name || null;
  }
  get in() {
    if (!this.me)
      throw new Error('you have no account here yet: fiindz frame join LINK, with the invitation of someone, or fiindz frame login SERVER');
    return this.me;
  }
  ask(method, path, more = {}) {
    const { server, token } = this.in;
    return call(server, method, path, { ...more, token });
  }

  // The same server under another address could be somebody who wants to come in with what you type.
  // old: where it was before, said by the person, because whoever runs it has told them.
  async greet(address, old) {
    const h = await call(address, 'GET', '/v1/hello'),
      known = load(this.FILE.servers, {});
    if (number(h.v) > 1 && ID.test(h.id || '')) throw new Error(`the server on ${new URL(address).host} needs a newer fiindz than yours: fiindz --update`);
    if (h.v !== 1 || !ID.test(h.id || '')) throw new Error(`${new URL(address).host} is no server of fiindz`);
    if (known[h.id] && known[h.id] !== address && known[h.id] !== old)
      throw new Error(
        old
          ? `you know this server as ${known[h.id]}, not as ${old}`
          : `this server says it is the one you know as ${known[h.id]}. If whoever runs it has told you that it has moved: --moved ${known[h.id]}. If not, somebody wants your passphrase`,
      );
    edit(this.FILE.servers, {}, (all) => {
      all[h.id] = address;
    });
    return h;
  }
  async join(link, name, passphrase, label, old) {
    const m = INVITATION.exec(String(link).trim());
    if (!m) throw new Error('this is not an invitation: it ends with # and a long word, and a chat may have cut that off');
    const [, at, code, secret, by, print] = m,
      { address } = place(at),
      { id } = await this.greet(address, old && place(old).address);
    const keys = newKeys(),
      pub = publicOf(keys),
      k = await fromPassphrase(passphrase, name, address, id),
      r = await call(address, 'POST', '/v1/join', {
        json: {
          invite: code,
          name,
          auth: k.auth,
          sealed: keepKeys(keys, k.keep, name, id),
          ...pub,
          proof: secret ? proofOf(secret, name, pub) : null,
          device: label,
        },
      });
    this.me = { server: address, door: address, id, name, token: this.token(r), keys, invites: [] };
    this.keepMe();
    if (!by) return { by: null };
    const p = await this.fetchPerson(by);
    if (short(fingerprint(by, p)) !== print) return { by, wrong: true };
    this.pin(by, p, 'invitation');
    return { by }; // the link came from them, so the key in it is theirs
  }
  // A server that has moved knows the passphrase by its old address, until somebody has come in by the new one with --moved.
  async login(server, name, passphrase, label, old) {
    const { address } = place(server),
      was = old && place(old).address,
      { id } = await this.greet(address, was),
      doors = [...new Set([was, address].filter(Boolean))];
    let r, k, door;
    for (door of doors) {
      k = await fromPassphrase(passphrase, name, door, id);
      try {
        r = await call(address, 'POST', '/v1/login', { json: { name, auth: k.auth, device: label } });
        break;
      } catch (e) {
        if (e.status === 401 && !was) e.message += '. If the server had another address when you made the account: --moved ADDRESS';
        if (e.status !== 401 || door === doors.at(-1)) throw e;
      }
    }
    let keys;
    try {
      keys = openKeys(r.sealed, k.keep, name, id);
    } catch {
      throw new Error('the keys the server gave cannot be opened with this passphrase');
    }
    this.me = { server: address, door, id, name, token: this.token(r), keys, invites: [] };
    this.keepMe();
    if (door !== address) await this.passphrase(passphrase, passphrase, true);
  }
  token({ token }) {
    if (!TOKEN.test(token || '')) throw new Error('this is no server of fiindz');
    return token;
  }
  forget() {
    this.me = null;
    rmSync(this.FILE.account, { force: true });
  }
  async logout(all) {
    this.in;
    let why = '';
    try {
      await this.ask('POST', '/v1/logout', { json: { all: !!all } });
    } catch (e) {
      why = e.message;
    }
    this.forget();
    return why;
  }
  async who() {
    const m = await this.ask('GET', '/v1/me'),
      n = Object.fromEntries(['since', 'frames', 'links', 'size', 'most'].map((k) => [k, number(m[k])]));
    return {
      name: this.name,
      ...n,
      devices: list(m.devices)
        .slice(0, 100)
        .map((d) => ({ name: safeLine(d.name, 60), at: number(d.at), last: number(d.last), here: d.here === true })),
      not: (Array.isArray(m.not) ? m.not : []).filter((x) => WHO.test(x)),
    };
  }
  async passphrase(now, next, stay) {
    const { id, name, keys, server, door } = this.in,
      [a, b] = [await fromPassphrase(now, name, door, id), await fromPassphrase(next, name, server, id)];
    await this.ask('POST', '/v1/passphrase', { json: { auth: a.auth, next: b.auth, sealed: keepKeys(keys, b.keep, name, id), stay: !!stay } });
    this.changeMe((me) => {
      me.door = server;
    });
  }
  async leave(passphrase) {
    const { id, name, door } = this.in;
    await this.ask('POST', '/v1/leave', { json: { auth: (await fromPassphrase(passphrase, name, door, id)).auth } });
    this.forget();
  }

  // ───────────────────────── people ─────────────────────────

  get people() {
    return (this.all[this.in.id] ||= {});
  }
  person(name) {
    const p = Object.hasOwn(this.people, name) ? this.people[name] : null;
    return p && isPublic(p) ? p : null;
  }
  // fresh: they came with an invitation of yours, and nobody has been told yet
  pin(name, { sign, box }, sure = null, fresh = false) {
    this.changePeople((all) => {
      const was = Object.hasOwn(all, name) ? all[name] : null;
      all[name] = {
        sign,
        box,
        at: was?.at || new Date().toISOString(),
        sure: sure || (was && was.sign === sign && was.box === box ? was.sure : null),
        ...(fresh ? { fresh } : {}),
      };
    });
    this.known(name);
    return this.people[name];
  }
  get joined() {
    const said = (p) => p.fresh && Date.now() - Date.parse(p.at) < 864e5; // for a day, also when nobody looks at it
    return this.me ? Object.keys(this.people).filter((n) => said(this.people[n])) : [];
  }
  sawJoined() {
    if (this.joined.length)
      this.changePeople((all) => {
        for (const p of Object.values(all)) delete p.fresh;
      });
  }
  known(name) {
    if (Object.hasOwn(this.inbox.strangers, name))
      this.changeInbox((i) => {
        delete i.strangers[name];
      });
  }
  words(name) {
    return name === this.name ? wordsOf(name, publicOf(this.in.keys)) : wordsOf(name, this.person(name));
  }
  async fetchPerson(name) {
    if (!WHO.test(name || '')) throw new Error('that is no name');
    const p = await this.ask('GET', `/v1/people/${name}`).catch((e) => {
      throw e instanceof Gone ? new Gone(`there is no ${name} here`) : e;
    });
    if (!isPublic(p)) throw new Error(`the server gave no key for ${name}`);
    return { sign: p.sign, box: p.box };
  }
  // The key of a person, as it was the first time. Another one now is said and never taken by itself.
  async meet(name) {
    if (name === this.name) throw new Error('that is you');
    if (!this.person(name)?.sure) await this.heardInvites(true).catch(() => {}); // they can have come with a link of yours a moment ago
    const p = await this.fetchPerson(name),
      was = this.person(name);
    if (was && (was.sign !== p.sign || was.box !== p.box))
      throw Object.assign(
        new Error(
          `the key of ${name} is not the one you know. Either ${name} made everything new, or somebody is in between. Ask ${name} on another way for these words: ${wordsOf(name, p)}. Only if they are the same: fiindz frame people add ${name} --new`,
        ),
        { changed: p },
      );
    return was || Object.assign(p, { stranger: true });
  }
  // Somebody you know, by a decision of yours. Who was shut out is let in again.
  async add(name, p, sure) {
    await this.ask('PUT', `/v1/people/${name}`);
    return this.pin(name, p, sure);
  }
  // The server takes nothing more from them for you. They are not told: what they send is answered as before and thrown away.
  async drop(name) {
    if (!WHO.test(name || '')) throw new Error('that is no name');
    await this.ask('DELETE', `/v1/people/${name}`);
    this.changePeople((all) => {
      delete all[name];
    });
    this.known(name);
  }

  async invite() {
    const code = b64(randomBytes(16)),
      secret = b64(randomBytes(16)),
      { server, name, keys } = this.in,
      r = await this.ask('POST', '/v1/invites', { json: { code: hex(code) } });
    this.changeMe((me) => {
      me.invites.push({ code: hex(code), secret });
    });
    return { link: `${server}/i#${code}.${secret}.${name}.${short(fingerprint(name, publicOf(keys)))}`, days: number(r.days, 365) || 7 };
  }
  // How many of yours nobody has used yet
  async waiting() {
    return list((await this.ask('GET', '/v1/invites')).invites).filter((i) => !i.used).length;
  }
  // Who came with an invitation of yours. The link proves which key is theirs, so nobody has to compare words. But whoever has read the
  // link can use it with the name of somebody you know already, and that key is never taken in place of the one you know (known).
  // quiet: nobody reads what comes out of it, so what is wrong with one stays until somebody does.
  async heardInvites(quiet) {
    const out = [];
    if (!this.in.invites.length) return out;
    const { invites } = await this.ask('GET', '/v1/invites');
    for (const i of list(invites)) {
      const mine = this.me.invites.find((x) => x.code === i.code);
      if (!mine || !WHO.test(i.used?.name || '')) continue;
      const p = await this.fetchPerson(i.used.name).catch(() => null);
      if (p) {
        const was = this.person(i.used.name),
          known = !!was && (was.sign !== p.sign || was.box !== p.box),
          good = !known && proofOf(mine.secret, i.used.name, p) === i.used.proof;
        if (!good && quiet) continue;
        if (good) this.pin(i.used.name, p, 'invitation', quiet && !was);
        out.push({ name: i.used.name, good, known });
      }
      this.changeMe((me) => {
        me.invites = me.invites.filter((x) => x.code !== i.code);
      });
      await this.ask('DELETE', `/v1/invites/${i.code}`).catch(() => {});
    }
    return out;
  }

  // ───────────────────────── frames ─────────────────────────

  about(owner, id, version) {
    return ['frame', this.in.id, owner, id, version];
  }
  mine(list, id) {
    return list.find((x) => x.owner === this.name && x.id === id);
  }
  async onServer() {
    return list((await this.ask('GET', '/v1/frames')).frames)
      .filter((x) => WHO.test(x.owner || '') && ID.test(x.id || '') && Number.isInteger(x.version) && x.version > 0 && x.version < 1e4)
      .map((x) => ({ ...x, at: number(x.at) || Date.now(), with: list(x.with).filter((w) => WHO.test(w.name || '')) }));
  }
  // Locked here with a key of its own for each version, and that key once for every person who gets it.
  // → { version: the number it has, after: that of one from another computer of the same person, which has taken this one's }
  async share(f, names, version = f.latest) {
    const { keys, name } = this.in,
      people = names.map((n) => [n, this.person(n)]);
    for (const [n, p] of people) if (!p) throw new Error(`you have not added ${n} yet: fiindz frame people add ${n}`);
    const there = this.mine(await this.onServer(), f.id),
      its = there && this.frames.here(f.key).versions[there.version];
    if (there && there.version > version) throw new Error(`version ${there.version} is shared already, so an older one cannot be`);
    // The same number can be another text there, with other people: it never goes to somebody in the place of this one.
    const after = its && its.hash !== there.hash && (await this.bring(there)).moved ? there.version : null;
    if (after) version += 1;
    const about = this.about(name, f.id, version);
    if (there?.version === version) {
      const key = unlockMine(un64(there.wrap), keys, [...about, name]);
      await this.ask('POST', `/v1/frames/${f.id}/${version}/with`, {
        json: { with: Object.fromEntries(people.map(([n, p]) => [n, b64(lockFor(key, p.box, [...about, n]))])) },
      });
    } else {
      const text = this.frames.pack(f.key, version, name),
        p = read(text),
        key = randomBytes(32),
        body = lock(packed(text), key, [...about, 'body']),
        meta = b64(lock(Buffer.from(JSON.stringify({ title: p.title.slice(0, 160), purpose: p.purpose.slice(0, 600) })), key, [...about, 'meta'])),
        hash = b64(sha(body));
      if (body.length > LIMIT.frame - 64 * 1024)
        throw new Error(
          `it is too big to share: ${Math.ceil(body.length / 1048576)} MB, at most ${LIMIT.frame >> 20}. Leave the data out, or share a smaller file`,
        );
      await this.ask('PUT', `/v1/frames/${f.id}/${version}`, {
        bytes: both(
          {
            meta,
            hash,
            sig: signed(keys, [...about, hash, meta]),
            with: Object.fromEntries([[name, publicOf(keys)], ...people].map(([n, q]) => [n, b64(lockFor(key, q.box, [...about, n]))])),
          },
          body,
        ),
      });
      this.frames.change(f.key, (h) => Object.assign(h.versions[version], { hash }));
    }
    this.frames.change(f.key, (h) => {
      const v = h.versions[version];
      v.shared = [...new Set([...(v.shared || []), ...names])];
    });
    return { version, after };
  }
  async takeBack(f, who) {
    await this.ask('DELETE', who ? `/v1/frames/${f.id}/with/${who}` : `/v1/frames/${f.id}`);
  }
  // One frame from the server: signed by its owner, whose key is known, and locked for me. → its text
  async fetchFrame({ owner, id, version }) {
    const { keys, name } = this.in,
      p = owner === name ? publicOf(keys) : this.person(owner),
      about = this.about(owner, id, version);
    if (!p) throw new Error(`you have not added ${owner} yet`);
    const { json, bytes } = apart(await this.ask('GET', `/v1/frames/${owner}/${id}/${version}`, { accept: 'application/octet-stream' }));
    if (b64(sha(bytes)) !== json.hash || !isSigned(p, [...about, json.hash, json.meta], json.sig))
      throw new Error(`what came is not what ${owner} signed`);
    const key = unlockMine(un64(json.wrap), keys, [...about, name]);
    return unpacked(unlock(bytes, key, [...about, 'body']));
  }

  // One from the server, kept here. with: who has it, when it was shared from another computer. Only the server says that, so it is shown
  // and nobody gets anything because of it.
  // → its entry, with came: its number, known: that text was here already, moved: what was made here with that number comes after it now
  async bring(x) {
    const { name, id } = this.in,
      own = x.owner === name,
      owner = own ? null : x.owner;
    if (owner && this.frames.sizeOf(owner) > ROOM)
      throw new Error(`there is 1 GB of ${owner} here already. Remove some of it, or fiindz frame people remove ${owner}`);
    const text = await this.fetchFrame(x),
      p = read(text);
    if (p.id !== x.id) throw new Error('it is another frame than it says');
    const key = own ? x.id : `${x.owner}.${x.id}`,
      has = !!this.frames.here(key)?.versions[x.version],
      known = has && this.frames.isSame(key, x.version, p),
      moved = has && own && !known,
      about = { hash: x.hash, ...(own && { with: x.with.filter((w) => w.version === x.version).map((w) => w.name) }) };
    if (moved) this.frames.makeRoom(key, x.version);
    if (known)
      this.frames.change(key, (h) => {
        Object.assign(h.versions[x.version], about);
        delete h.gone;
      });
    else
      this.frames.put(
        { ...p, owner },
        { at: new Date(x.at).toISOString(), ...about, ...(own && { sessions: [], files: [], shared: undefined }) },
        { owner, version: x.version, text, more: { from: { server: id }, gone: undefined } },
      );
    return { ...this.frames.list().find((f) => f.key === key), came: x.version, known, moved };
  }
  // What is on the server and not here, by the ID or the name it had here. Titles are locked there, so each is opened for that.
  // → [{ key, id, owner, name, with: who has it, x: for bring }]
  async elsewhere(what) {
    const { keys, name } = this.in,
      t = String(what || '')
        .trim()
        .toLowerCase(),
      here = new Set(this.frames.list().map((f) => f.key)),
      out = [];
    for (const x of t ? await this.onServer() : []) {
      const own = x.owner === name,
        key = own ? x.id : `${x.owner}.${x.id}`,
        p = own ? publicOf(keys) : this.person(x.owner),
        about = this.about(x.owner, x.id, x.version);
      if (here.has(key) || !p) continue;
      try {
        if (!isSigned(p, [...about, x.hash, x.meta], x.sig)) continue;
        const { title } = JSON.parse(unlock(un64(x.meta), unlockMine(un64(x.wrap), keys, [...about, name]), [...about, 'meta']).toString('utf8')),
          n = `${own ? '' : `${x.owner}/`}${slug(title)}`;
        if ([key, n, `${n}-${x.id.slice(0, 4)}`].includes(t))
          out.push({ key, id: x.id, owner: own ? null : x.owner, name: n, with: own ? x.with.map((w) => w.name) : [], x });
      } catch {
        /* not for us to open */
      }
    }
    return out;
  }

  // ───────────────────────── letters ─────────────────────────

  // use: the parts of a feedback. unasked: the agent went on by itself, as the person has allowed for this conversation
  async send(to, { kind = 'note', text, frame = null, re = null, by = 'person', use = null, unasked = false }) {
    const p = this.person(to),
      { keys, name, id } = this.in;
    if (!p) throw new Error(`you have not added ${to} yet: fiindz frame people add ${to}`);
    if (!Object.hasOwn(KINDS, kind)) throw new Error(`there is no ${kind}`);
    if ((kind === 'feedback') !== !!use) throw new Error('feedback comes in parts');
    const t = use ? asWords(use) : safe(text, LONG + 1).trim();
    if (!t) throw new Error('there is nothing in it');
    if (t.length > LONG) throw new Error(`it is too long for a letter: at most ${LONG.toLocaleString('en')} characters`);
    const l = { id: b64(randomBytes(9)), kind, text: t, frame, re, by, at: new Date().toISOString(), ...(use && { use }), ...(unasked && { alone: true }) },
      json = Buffer.from(JSON.stringify(l)),
      about = ['letter', id, name, to];
    await this.ask('POST', '/v1/letters', {
      json: { to, body: b64(lockFor(Buffer.concat([un64(signed(keys, [...about, b64(sha(json))])), json]), p.box, about)) },
    });
    this.changeInbox((i) => {
      i.letters.push({ ...l, from: name, to, seen: true });
    });
    return l;
  }
  openLetter(from, body) {
    const about = ['letter', this.in.id, from, this.name],
      b = unlockMine(un64(body), this.in.keys, about),
      json = b.subarray(64);
    if (!isSigned(this.person(from), [...about, b64(sha(json))], b64(b.subarray(0, 64)))) throw new Error('not signed by them');
    const l = JSON.parse(json.toString('utf8')),
      f = l.frame,
      use = l.kind === 'feedback' ? useOf(l.use) : null;
    if (!/^[\w-]{12}$/.test(l.id)) throw new Error('no letter');
    return {
      id: l.id,
      from,
      kind: Object.hasOwn(KINDS, l.kind) && (l.kind !== 'feedback' || use) ? l.kind : 'note',
      ...(use && { use }),
      ...(l.by === 'agent' && l.alone === true && { alone: true }),
      // of a feedback the text is made here: what a person sees in its parts is what an agent reads
      text: use ? asWords(use) : safe(l.text, LONG).replace(/\n[^\S\n]*(\n[^\S\n]*)+\n/g, '\n\n'),
      re: /^[\w-]{12}$/.test(l.re || '') ? l.re : null,
      by: l.by === 'agent' ? 'agent' : 'person',
      at: Number.isNaN(Date.parse(l.at)) ? null : new Date(l.at).toISOString(),
      frame:
        f && WHO.test(f.owner || '') && ID.test(f.id || '')
          ? { owner: f.owner, id: f.id, version: Math.min(Math.max(1, Math.round(+f.version) || 1), 9999), title: safeLine(f.title, 160) }
          : null,
      seen: false,
    };
  }

  // Fetches what is new. Of people you have not added only the name is told, and what they sent stays locked on the server.
  // → { frames: [entries], letters: [...], came: [{ name, good }], gone: [entries], strangers: { name: how many }, problems: [] }
  async news({ quiet = false } = {}) {
    const { name, id } = this.in,
      out = { frames: [], letters: [], came: await this.heardInvites(quiet), gone: [], strangers: {}, problems: [] },
      here = new Map(this.frames.list().map((f) => [f.key, f])),
      removed = this.frames.removed(),
      seen = new Set(),
      stranger = (n) => {
        out.strangers[n] = (Object.hasOwn(out.strangers, n) ? out.strangers[n] : 0) + 1;
      };
    for (const x of await this.onServer()) {
      const own = x.owner === name,
        key = own ? x.id : `${x.owner}.${x.id}`,
        was = here.get(key);
      seen.add(key);
      if (!own && !this.person(x.owner)) {
        stranger(x.owner);
        continue;
      }
      const has = was?.versions[x.version];
      if (was?.latest >= x.version && !was.gone && (!has || has.hash === x.hash)) continue;
      if (!was && removed[key] >= x.version) continue;
      try {
        const f = await this.bring(x);
        if (!f.known || was.gone) out.frames.push(f);
      } catch (e) {
        out.problems.push(safeLine(`a frame of ${x.owner}: ${e.message}`, 400));
      }
    }
    for (const f of here.values())
      if (f.owner && this.person(f.owner) && f.from?.server === id && !f.gone && !seen.has(f.key)) {
        this.frames.change(f.key, (h) => {
          h.gone = new Date().toISOString();
        });
        out.gone.push(f);
      }
    const { letters } = await this.ask('GET', '/v1/letters'),
      waits = new Set();
    for (const l of list(letters)) {
      if (!WHO.test(l.from || '') || !/^[\w-]{1,40}$/.test(l.id || '')) continue;
      if (!this.person(l.from)) {
        stranger(l.from);
        continue;
      }
      if (waits.has(l.from) || this.inbox.letters.filter((o) => o.from === l.from && !o.seen && !o.shown).length >= UNREAD) {
        waits.add(l.from);
        continue;
      }
      const { body } = await this.ask('GET', `/v1/letters/${l.id}`).catch((e) => {
        if (e instanceof Gone) return {};
        throw e;
      });
      // A server from before 0.18 says that there is one a moment before it has it. That one is fetched the next time
      if (!body && Date.now() - l.at < SETTLES) continue;
      let o = null;
      if (body)
        try {
          o = this.openLetter(l.from, body);
        } catch (e) {
          out.problems.push(`a letter from ${l.from}: ${/^not signed/.test(e.message) ? e.message : 'it cannot be opened'}`);
        }
      if (o)
        this.changeInbox((i) => {
          if (i.gone.includes(o.id) || i.letters.some((x) => x.id === o.id)) return;
          i.letters.push(o);
          out.letters.push(o);
        });
      await this.ask('DELETE', `/v1/letters/${l.id}`).catch(() => {});
    }
    for (const n of waits) out.problems.push(`${n} has written ${UNREAD} letters here that you have not read. The next ones wait until you have`);
    this.changeInbox((i) => {
      i.strangers = out.strangers;
      i.at = new Date().toISOString();
      throwAway(
        i,
        i.letters
          .filter((l) => l.seen || l.shown) // what nobody has read is never thrown away
          .slice(0, -KEPT)
          .map((l) => l.id),
      );
    });
    return out;
  }
  // Is there something from one of your people? It says nothing of what
  async waits() {
    const { letters } = await this.ask('GET', '/v1/letters');
    return list(letters).some((l) => WHO.test(l.from || '') && this.person(l.from));
  }
  letter(which) {
    const all = this.inbox.letters,
      n = /^\d+$/.test(which) ? all.filter((l) => l.to === undefined)[+which - 1] : all.find((l) => l.id === which);
    if (!n) throw new Error(`there is no letter ${which}`);
    return n;
  }
  saw(l) {
    l.seen = true;
    this.changeInbox((i) => {
      for (const x of i.letters) if (x.id === l.id) x.seen = true;
    });
  }
  // They were on the screen, on the page beside the list. That is less than opening one: an agent still asks before it reads them.
  showed(ids) {
    if (this.inbox.letters.some((l) => ids.includes(l.id) && !l.seen && !l.shown && l.to === undefined))
      this.changeInbox((i) => {
        for (const x of i.letters) if (ids.includes(x.id) && !x.seen && x.to === undefined) x.shown = true;
      });
  }
  forgetLetter(...ids) {
    this.changeInbox((i) => throwAway(i, ids));
  }
}
const EMPTY = () => ({ letters: [], strangers: {}, gone: [] });
// The server could bring a letter again that was removed here, so its ID stays.
function throwAway(inbox, ids) {
  inbox.letters = inbox.letters.filter((l) => !ids.includes(l.id));
  inbox.gone = [...inbox.gone, ...ids].slice(-2000);
}
