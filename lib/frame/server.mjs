// The server that keeps what is shared: one function from Request to Response, so it is the same in Node (fiindz frame serve) and in
// a Worker (worker/). Frames and letters are bytes to it, it never gets a key that opens one. What it does see: names, who shares
// with whom, when, and how big.
// store: get(key) → { bytes, tag } or null · put(key, bytes, { tag, days }) → false when someone else was quicker (tag null: it must
// not be there yet; no tag: whatever is there) · delete(key) · all(prefix) → [{ key, bytes }], prefix: at least two words
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { page } from './page.mjs';
import { ID, WHO } from './words.mjs';

const KB = 1 << 10,
  MB = 1 << 20;
export const LIMIT = {
  json: 256 * KB,
  frame: 12 * MB,
  meta: 16 * KB,
  letter: 96 * KB,
  account: 200 * MB,
  frames: 200,
  versions: 10,
  people: 100,
  shares: 500,
  each: 50,
  unread: 20,
  inbox: 300,
  strangers: 100,
  shut: 200,
  links: 100,
  invites: 20,
  devices: 20,
  joins: 100,
  networks: 10,
  word: 2 * KB,
  words: 500,
  reads: 1500, // of the data on the computer of the server, in a quarter of an hour
};
const DAYS = { link: 30, invite: 7, letter: 90 },
  QUARTER = 15 * 60e3,
  HOLD = 10 * 60e3,
  HIDDEN = new Set([
    'someone',
    'you',
    'yours',
    'me',
    'all',
    'everyone',
    'server',
    'admin',
    'root',
    'support',
    'fiindz',
    'claude',
    'codex',
    'anthropic',
    'openai',
    'google',
    'gemini',
    'typesafe',
    'jev',
  ]);

class No extends Error {
  constructor(status, message, headers = {}) {
    super(message);
    Object.assign(this, { status, headers });
  }
}
const no = (status, message, headers) => {
  throw new No(status, message, headers);
};
const hash = (s) => createHash('sha256').update(String(s)).digest('hex'),
  rand = (n) => randomBytes(n).toString('base64url'),
  own = (o, k) => (o && Object.hasOwn(o, k) ? o[k] : undefined),
  has = (l, x) => !!l && l.includes(x); // a person can be called constructor
const alike = (a, b) => {
  const [x, y] = [a, b].map((s) => Buffer.from(String(s)));
  return x.length === y.length && timingSafeEqual(x, y);
};
const is = (s, re, most) => typeof s === 'string' && s.length <= most && re.test(s),
  B64 = /^[\w-]+$/,
  KEY = /^[\w-]{43}$/,
  HEX = /^[0-9a-f]{64}$/,
  LETTER = /^[0-9a-z]+-[\w-]{12}$/;
// Where somebody is, for counting. Who has one address of IPv6 has 2^64 of them, so only the first half counts. The same address can be
// written in many ways, so it is written out for that, and one of IPv4 can be inside of it.
export const network = (a) => {
  const s = String(a || 'none')
      .toLowerCase()
      .replace(/^(\d+(?:\.\d+){3}):\d+$/, '$1')
      .replace(/^\[([^\]]*)\](:\d+)?$/, '$1')
      .replace(/%.*$/, ''),
    [, before, ...four] = /^(.*:)?(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(s) || [];
  if (!s.includes(':')) return s.replace(/[^\w-]/g, '-').slice(0, 60);
  const two = (x, y) => ((+x << 8) | +y).toString(16),
    [head, tail] = (before ? `${before}${two(four[0], four[1])}:${two(four[2], four[3])}` : s).split('::').map((p) => p.split(':').filter(Boolean)),
    all = [...head, ...Array(Math.max(0, 8 - head.length - (tail?.length || 0))).fill('0'), ...(tail || [])].map((g) => parseInt(g, 16) & 0xffff);
  return all[5] === 0xffff && !all.slice(0, 5).some(Boolean)
    ? [all[6] >> 8, all[6] & 255, all[7] >> 8, all[7] & 255].join('-')
    : all
        .slice(0, 4)
        .map((g) => g.toString(16))
        .join('-');
};

// JSON and bytes in one body: how long the JSON is, the JSON, the bytes.
export const both = (json, bytes = Buffer.alloc(0)) => {
  const j = Buffer.from(JSON.stringify(json)),
    n = Buffer.alloc(4);
  n.writeUInt32BE(j.length);
  return Buffer.concat([n, j, bytes]);
};
export function apart(b, most = 4 * MB) {
  const n = b.length >= 4 ? b.readUInt32BE(0) : -1;
  let json;
  if (n >= 2 && n <= most && b.length >= 4 + n)
    try {
      json = JSON.parse(b.subarray(4, 4 + n).toString('utf8'));
    } catch {
      /* said below, without any of it */
    }
  if (!json) throw new Error('this is not what a server of fiindz sends');
  return { json, bytes: b.subarray(4 + n) };
}

// from: the address it comes from. first: the invitation for the first person, while there is nobody. links: who can put a frame behind
// a link: 'members', or 'anyone'. people: how many accounts there can be
export async function server(request, store, { from = '', first = null, links = 'members', people = 200, data = null } = {}) {
  const url = new URL(request.url),
    { method } = request,
    net = network(from);
  const HEADERS = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' };
  const say = (status, body = {}, headers = {}) =>
    new Response(Buffer.isBuffer(body) ? body : JSON.stringify(body), {
      status,
      headers: { 'content-type': Buffer.isBuffer(body) ? 'application/octet-stream' : 'application/json', ...HEADERS, ...headers },
    });

  const take = async (most) => {
    if (+request.headers.get('content-length') > most) no(413, 'that is too big');
    const parts = [],
      r = request.body?.getReader();
    let n = 0;
    while (r) {
      const { done, value } = await r.read();
      if (done) break;
      if ((n += value.length) > most) {
        r.cancel().catch(() => {});
        no(413, 'that is too big');
      }
      parts.push(value);
    }
    return Buffer.concat(parts);
  };
  const json = async () => {
    const b = await take(LIMIT.json);
    let o;
    try {
      o = JSON.parse(b.toString('utf8'));
    } catch {
      /* said below */
    }
    if (!o || typeof o !== 'object' || Array.isArray(o)) no(400, 'this is not what I expected');
    return o;
  };
  const parse = (e) => (e ? JSON.parse(Buffer.from(e.bytes).toString('utf8')) : null),
    read = async (key) => parse(await store.get(key));
  // Reads, changes and writes, and begins again when somebody was quicker.
  const change = async (key, f, days) => {
    for (let i = 0; i < 80; i++) {
      const e = await store.get(key),
        next = f(parse(e));
      if (next === undefined) return null;
      if (await store.put(key, Buffer.from(JSON.stringify(next)), { tag: e ? e.tag : null, days })) return next;
      await new Promise((r) => setTimeout(r, Math.random() * 10 * Math.min(i, 10)));
    }
    return no(503, 'busy, try again');
  };
  // A try is counted before it is looked at, so that a thousand at once are a thousand. [how many in a quarter of an hour, ...of what]
  const attempt = async (...tries) => {
    const keys = tries.map(([most, ...what]) => [`tries/${what[0]}-${hash(JSON.stringify(what)).slice(0, 32)}`, most]);
    for (const [k, most] of keys)
      await change(
        k,
        (t) => {
          const now = t && t.until > Date.now() ? t : { n: 0, until: Date.now() + QUARTER },
            wait = Math.ceil((now.until - Date.now()) / 1000);
          if (now.n >= most) no(429, `too many tries: wait ${Math.ceil(wait / 60)} minutes`, { 'retry-after': String(wait) });
          return { n: now.n + 1, until: now.until };
        },
        1,
      );
    return async () => {
      for (const [k] of keys) await store.delete(k);
    };
  };
  const about = async () => (await read('server/id')) || change('server/id', (s) => s || { id: randomBytes(8).toString('hex'), members: 0 });
  const here = (u) => !!u && !u.gone && !u.leaving,
    user = async (name) => {
      const u = is(name, WHO, 24) ? await read(`user/${name}`) : null;
      return here(u) ? u : null;
    };
  // The networks somebody was logged in from, as a hash. Whoever tries passphrases from elsewhere cannot keep them out there.
  const spot = (name) => hash(`${name} ${net}`).slice(0, 16),
    been = (u, name) => [spot(name), ...(u?.nets || []).filter((x) => x !== spot(name))].slice(0, LIMIT.networks);
  const device = (label) => {
    const token = rand(32),
      id = rand(6);
    return {
      id,
      token,
      entry: { hash: hash(token), name: is(label, /^[\p{L}\p{N} .,()-]+$/u, 60) ? label : 'a computer', at: Date.now(), last: Date.now() },
    };
  };
  const me = async (leaves = false) => {
    const m = /^Bearer ([a-z][a-z0-9-]{1,23})\.([\w-]{8})\.([\w-]{43})$/.exec(request.headers.get('authorization') || ''),
      u = m && (leaves ? await read(`user/${m[1]}`) : await user(m[1])),
      d = own(u?.devices, m?.[2]);
    if (!d || !alike(d.hash, hash(m[3]))) no(401, 'not logged in here: fiindz frame login');
    if (Date.now() - d.last > 36e5)
      await change(`user/${m[1]}`, (x) => {
        const e = own(x?.devices, m[2]);
        if (!e) return undefined;
        e.last = Date.now();
        return { ...x, nets: been(x, m[1]) };
      });
    return { name: m[1], device: m[2], user: u };
  };
  const frameOf = async (owner, id) => {
      if (!is(owner, WHO, 24) || !is(id, ID, 16)) no(404, 'there is no such frame');
      return read(`frames/${owner}/${id}`);
    },
    latest = (f) => Math.max(...Object.keys(f.versions).map(Number));
  const framesOf = async (name) => (await store.all(`frames/${name}/`)).map((e) => ({ id: e.key.split('/')[2], ...parse(e) }));
  const listed = (owner, f, v, name) => {
    const { size, at, meta, sig, hash: h } = f.versions[v];
    return {
      owner,
      id: f.id,
      version: v,
      size,
      at,
      meta,
      sig,
      hash: h,
      wrap: own(f.versions[v].with, name),
      ...(owner === name
        ? {
            with: [...new Set(Object.values(f.versions).flatMap((x) => Object.keys(x.with)))]
              .filter((n) => n !== name)
              .map((n) => ({
                name: n,
                version: Math.max(
                  ...Object.keys(f.versions)
                    .filter((k) => own(f.versions[k].with, n))
                    .map(Number),
                ),
              })),
          }
        : {}),
    };
  };
  const unlist = (name, owner, id) =>
    change(`with/${name}`, (w) => (w ? { list: w.list.filter((x) => x.owner !== owner || x.id !== id) } : undefined));
  // What waits for somebody has room for a few things of each, and those one has never added share a part of it: so one person
  // with many accounts cannot fill all of it. Who is shut out does not count, and gets the same answers as before.
  const full = (names, u, who, each, all) => {
    const l = names.filter((n) => !has(u.not, n));
    return names.filter((n) => n === who).length >= each
      ? 'each'
      : l.length >= all || (!has(u.knows, who) && l.filter((n) => !has(u.knows, n)).length >= LIMIT.strangers)
        ? 'all'
        : '';
  };
  const knows = (name, who) =>
    change(`user/${name}`, (x) =>
      !here(x)
        ? undefined
        : { ...x, knows: [...(x.knows || []).filter((n) => n !== who), who].slice(-LIMIT.shares), not: (x.not || []).filter((n) => n !== who) },
    );
  const listing = (w, u, n, owner, id) => {
    const l = (w?.list || []).filter((x) => x.owner !== owner || x.id !== id),
      why = full(
        l.map((x) => x.owner),
        u,
        owner,
        LIMIT.each,
        LIMIT.shares,
      );
    if (why) no(409, why === 'each' ? `${n} has ${LIMIT.each} frames of yours already: take one back first` : `${n} cannot take any more frames`);
    return { list: [...l, { owner, id }] };
  };
  const fits = async (who, owner, id) => {
      for (const [n, u] of Object.entries(who)) listing(await read(`with/${n}`), u, n, owner, id);
    },
    list = async (who, owner, id) => {
      for (const [n, u] of Object.entries(who)) await change(`with/${n}`, (w) => listing(w, u, n, owner, id));
    };
  const wraps = async (o, owner) => {
    const names = Object.keys(o && typeof o === 'object' ? o : {});
    if (!names.length || names.length > LIMIT.people || !names.every((n) => is(n, WHO, 24) && is(o[n], B64, 400)))
      no(400, 'this is not what I expected');
    const who = {};
    for (const n of names) if (n !== owner) who[n] = (await user(n)) || no(404, `there is no ${n} here`);
    return [Object.fromEntries(names.map((n) => [n, o[n]])), who];
  };
  const drop = async (owner, f) => {
    for (const v of Object.values(f.versions)) {
      await store.delete(v.blob);
      for (const n of Object.keys(v.with)) if (n !== owner) await unlist(n, owner, f.id);
    }
    await store.delete(`frames/${owner}/${f.id}`);
  };
  // Room is held before anything is written, and whoever came later counts what came before: so two at once cannot both have the last
  // of it. What an upload has left that never came to its end is cleared away by the next one.
  const letGo = (name, blob) => change(`room/${name}`, (r) => (r ? { list: r.list.filter((x) => x.blob !== blob) } : undefined), DAYS.link + 1);
  const hold = async (name, x) => {
    let ended = [];
    const now = Date.now(),
      { list: l } = await change(
        `room/${name}`,
        (r) => {
          const all = r?.list || [];
          ended = all.filter((y) => y.until <= now);
          return { list: [...all.filter((y) => y.until > now), x] };
        },
        DAYS.link + 1,
      );
    const all = await framesOf(name),
      kept = all.flatMap((f) => Object.values(f.versions)),
      there = new Set(kept.map((v) => v.blob)),
      before = l.slice(0, -1).filter((y) => !there.has(y.blob));
    for (const y of ended) if (!there.has(y.blob)) await store.delete(y.blob);
    const why = x.id
        ? new Set([...all.map((f) => f.id), ...before.map((y) => y.id).filter(Boolean), x.id]).size > LIMIT.frames &&
          `${LIMIT.frames} frames are here already: take one back`
        : before.filter((y) => !y.id).length >= LIMIT.links && `${LIMIT.links} links are open: take one back`,
      size = [...kept, ...before, x].reduce((n, y) => n + y.size, 0);
    if (why || size > LIMIT.account) {
      await letGo(name, x.blob);
      no(why ? 409 : 413, why || 'there is no room left for you here: take a frame or a link back');
    }
  };
  // What waits for somebody: a list of who wrote when, and each letter for itself.
  const still = (p) => (p?.list || []).filter((x) => x.at > Date.now() - DAYS.letter * 864e5),
    waiting = async (name) => still(await read(`post/${name}`)),
    mail = (name, f) =>
      change(
        `post/${name}`,
        (p) => {
          const l = f(still(p));
          return l && { list: l };
        },
        DAYS.letter,
      );
  const unlink = async (id) => {
    await store.delete(`blob/link/${id}`);
    await store.delete(`link/${id}`);
    for (const e of await store.all(`said/${id}/`)) await store.delete(e.key);
  };

  const routes = {
    'GET /v1/hello': async () => {
      const s = await about();
      return say(200, { v: 1, id: s.id, empty: !s.members });
    },

    // ── accounts ──
    'POST /v1/join': async () => {
      const b = await json(),
        { name } = b,
        key = `invite/${hash(b.invite)}`;
      if (!is(name, WHO, 24) || HIDDEN.has(name)) no(400, 'a name has 2 to 24 small letters, digits and dashes, and begins with a letter');
      if (!is(b.auth, KEY, 43) || !is(b.sign, KEY, 43) || !is(b.box, KEY, 43) || !is(b.sealed, B64, 2000) || (b.proof && !is(b.proof, KEY, 43)))
        no(400, 'this is not what I expected');
      await attempt([LIMIT.joins, 'join', net]);
      const s = await about(),
        gone = 'this invitation was used already, or is older than 7 days: ask for a new one',
        word = hash(b.invite),
        isFirst = !!first && !s.members && !has(s.firsts, word) && alike(word, hash(first)),
        used = { name, proof: b.proof || null, at: Date.now() };
      const i = isFirst ? null : await read(key);
      if (!isFirst && (!i || i.used)) no(403, gone);
      if (await read(`user/${name}`)) no(409, `there is a ${name} here already, or there was one: take another name`);
      // The place is taken before there is an account, so that two at once cannot both have the last one. The first invitation is never
      // good again, also when everybody has left.
      await change('server/id', (x) => {
        if (isFirst && x.members) no(403, gone);
        if (x.members >= people) no(409, `there is room for ${people} people on this server, and they are here. Ask whoever runs it`);
        return { ...x, members: x.members + 1, ...(isFirst ? { firsts: [...(x.firsts || []), word].slice(-20) } : {}) };
      });
      const d = device(b.device);
      try {
        if (!isFirst) await change(key, (x) => (!x || x.used ? no(403, gone) : { ...x, used }), 30);
        const made = await store.put(
          `user/${name}`,
          Buffer.from(
            JSON.stringify({
              auth: hash(b.auth),
              sealed: b.sealed,
              sign: b.sign,
              box: b.box,
              since: Date.now(),
              devices: { [d.id]: d.entry },
              invites: [],
              nets: been(null, name),
              knows: i?.by ? [i.by] : [],
            }),
          ),
          { tag: null },
        );
        if (!made) {
          if (!isFirst) await change(key, (x) => ({ ...x, used: null }), DAYS.invite - (Date.now() - i.at) / 864e5);
          no(409, `there is a ${name} here already: take another name`);
        }
      } catch (e) {
        await change('server/id', (x) => ({
          ...x,
          members: Math.max(0, x.members - 1),
          firsts: (x.firsts || []).filter((w) => !isFirst || w !== word),
        }));
        throw e;
      }
      if (i?.by) await knows(i.by, name);
      return say(201, { name, token: `${name}.${d.id}.${d.token}`, by: i?.by || null });
    },
    'POST /v1/login': async () => {
      const b = await json(),
        name = is(b.name, WHO, 24) ? b.name : 'nobody-',
        u = await user(name),
        done = await attempt(
          [30, 'login', net],
          [10, 'login', net, name],
          ...(has(u?.nets, spot(name)) ? [] : [[50, 'login', 'anywhere else', name]]),
        ),
        good = alike(u?.auth || hash('nobody'), hash(b.auth));
      if (!good || !u) no(401, 'that name and that passphrase do not go together');
      const d = device(b.device);
      await change(`user/${name}`, (x) => {
        const all = Object.entries({ ...x.devices, [d.id]: d.entry })
          .sort((a, c) => c[1].last - a[1].last)
          .slice(0, LIMIT.devices);
        return { ...x, devices: Object.fromEntries(all), nets: been(x, name) };
      });
      await done();
      return say(200, { name, token: `${name}.${d.id}.${d.token}`, sealed: u.sealed, sign: u.sign, box: u.box });
    },
    'POST /v1/logout': async () => {
      const m = await me(),
        b = await json();
      await change(`user/${m.name}`, (x) => ({
        ...x,
        devices: b.all ? {} : Object.fromEntries(Object.entries(x.devices).filter(([id]) => id !== (is(b.device, B64, 8) ? b.device : m.device))),
      }));
      return say(200);
    },
    'GET /v1/me': async () => {
      const m = await me(),
        all = await framesOf(m.name),
        open = ((await read(`room/${m.name}`))?.list || []).filter((x) => !x.id && x.until > Date.now());
      return say(200, {
        name: m.name,
        sign: m.user.sign,
        box: m.user.box,
        since: m.user.since,
        devices: Object.entries(m.user.devices).map(([id, d]) => ({ id, name: d.name, at: d.at, last: d.last, here: id === m.device })),
        frames: all.length,
        links: open.length,
        size: [...all.flatMap((f) => Object.values(f.versions)), ...open].reduce((n, v) => n + v.size, 0),
        most: LIMIT.account,
        not: m.user.not || [],
      });
    },
    'POST /v1/passphrase': async () => {
      // stay: it is the same one, for another address, so nobody is logged out
      const m = await me(),
        b = await json();
      if (!is(b.next, KEY, 43) || !is(b.sealed, B64, 2000)) no(400, 'this is not what I expected');
      const done = await attempt([10, 'own', m.name, m.device]);
      if (!alike(m.user.auth, hash(b.auth))) no(401, 'that is not the passphrase');
      await change(`user/${m.name}`, (x) => ({
        ...x,
        auth: hash(b.next),
        sealed: b.sealed,
        devices: b.stay === true ? x.devices : Object.fromEntries(Object.entries(x.devices).filter(([id]) => id === m.device)),
      }));
      await done();
      return say(200);
    },
    'POST /v1/leave': async () => {
      const m = await me(true),
        b = await json(),
        done = await attempt([10, 'own', m.name, m.device]);
      if (!alike(m.user.auth, hash(b.auth))) no(401, 'that is not the passphrase');
      await done();
      // First nobody sees them any more and nothing new comes in, then all of theirs goes. When that stops half way, they can do it again.
      await change(`user/${m.name}`, (x) => (x.gone ? undefined : { ...x, leaving: true }));
      for (const f of await framesOf(m.name)) await drop(m.name, f);
      for (const { id } of await waiting(m.name)) await store.delete(`letter/${m.name}/${id}`);
      await store.delete(`post/${m.name}`);
      for (const { blob, id } of (await read(`room/${m.name}`))?.list || []) await (id ? store.delete(blob) : unlink(blob.split('/')[2]));
      await store.delete(`room/${m.name}`);
      for (const h of m.user.invites) {
        const i = await read(`invite/${h}`);
        if (i && !i.used) await store.delete(`invite/${h}`);
      }
      for (const { owner, id } of (await read(`with/${m.name}`))?.list || [])
        await change(`frames/${owner}/${id}`, (f) => {
          if (!f) return undefined;
          for (const v of Object.values(f.versions)) delete v.with[m.name];
          return f;
        });
      await store.delete(`with/${m.name}`);
      // The name stays taken: nobody else can be this person. Twice at once is still one person less.
      if (await change(`user/${m.name}`, (x) => (x.gone ? undefined : { gone: Date.now() })))
        await change('server/id', (x) => ({ ...x, members: Math.max(0, x.members - 1) }));
      return say(200);
    },
    'GET /v1/people/*': async (name) => {
      await me();
      const u = await user(name);
      if (!u) no(404, `there is no ${is(name, WHO, 24) ? name : 'such person'} here`);
      return say(200, { name, sign: u.sign, box: u.box, since: u.since });
    },
    // Nothing is taken from them any more, and they are not told: the answers they get stay the same.
    'DELETE /v1/people/*': async (name) => {
      const m = await me();
      if (name === m.name || !(await user(name))) no(404, 'there is no such person here');
      await change(`user/${m.name}`, (x) => {
        const not = [...new Set([...(x.not || []), name])];
        if (not.length > LIMIT.shut) no(409, `${LIMIT.shut} people are shut out: let somebody in again`);
        return { ...x, not, knows: (x.knows || []).filter((n) => n !== name) };
      });
      const theirs = (await waiting(m.name)).filter((x) => x.from === name && !x.shut);
      if (theirs.length) await mail(m.name, (l) => l.map((x) => (x.from === name ? { ...x, shut: true } : x)));
      for (const x of theirs) await store.delete(`letter/${m.name}/${x.id}`);
      return say(200);
    },
    // Somebody one knows: they have the part of the room that strangers cannot fill, and are let in again if they were shut out.
    'PUT /v1/people/*': async (name) => {
      const m = await me();
      if (name === m.name || !(await user(name))) no(404, 'there is no such person here');
      await knows(m.name, name);
      if (has(m.user.not, name)) await mail(m.name, (l) => l.filter((x) => x.from !== name || !x.shut));
      return say(200);
    },

    // ── invitations: the client sends only the hash of the code, so a list of them opens nothing ──
    'POST /v1/invites': async () => {
      const m = await me(),
        b = await json();
      if (!is(b.code, HEX, 64)) no(400, 'this is not what I expected');
      const over = [];
      for (const h of m.user.invites) if (!(await store.get(`invite/${h}`))) over.push(h);
      await change(`user/${m.name}`, (x) => {
        const open = x.invites.filter((h) => !over.includes(h));
        if (open.length >= LIMIT.invites) no(409, `${LIMIT.invites} invitations are open: wait, or take one back`);
        return { ...x, invites: [...open, b.code] };
      });
      if (
        !(await store.put(`invite/${b.code}`, Buffer.from(JSON.stringify({ by: m.name, at: Date.now(), used: null })), {
          tag: null,
          days: DAYS.invite,
        }))
      )
        no(409, 'there is such an invitation already');
      return say(201, { days: DAYS.invite });
    },
    'GET /v1/invites': async () => {
      const m = await me(),
        out = [];
      for (const h of m.user.invites) {
        const i = await read(`invite/${h}`);
        if (i) out.push({ code: h, at: i.at, used: i.used });
      }
      return say(200, { invites: out });
    },
    'DELETE /v1/invites/*': async (h) => {
      const m = await me();
      if (!m.user.invites.includes(h)) no(404, 'there is no such invitation');
      await store.delete(`invite/${h}`);
      return say(200);
    },

    // ── frames ──
    'GET /v1/frames': async () => {
      const m = await me(),
        mine = (await framesOf(m.name)).map((f) => listed(m.name, f, latest(f), m.name)),
        theirs = [];
      for (const { owner, id } of (await read(`with/${m.name}`))?.list || []) {
        if (has(m.user.not, owner)) continue;
        const f = await read(`frames/${owner}/${id}`),
          v =
            f &&
            Object.keys(f.versions)
              .map(Number)
              .filter((n) => own(f.versions[n].with, m.name))
              .sort((a, b) => b - a)[0];
        if (v) theirs.push(listed(owner, { id, ...f }, v, m.name));
      }
      return say(200, { frames: [...mine, ...theirs] });
    },
    'GET /v1/frames/*/*/*': async (owner, id, v) => {
      const m = await me(),
        f = await frameOf(owner, id),
        x = own(f?.versions, v);
      if (!x || !own(x.with, m.name)) no(404, 'there is no such frame, or it was taken back');
      const b = await store.get(x.blob);
      if (!b) no(404, 'there is no such frame, or it was taken back');
      return say(200, both(listed(owner, { id, ...f }, +v, m.name), Buffer.from(b.bytes)));
    },
    'PUT /v1/frames/*/*': async (id, v) => {
      const m = await me(),
        n = +v;
      if (!is(id, ID, 16) || !Number.isInteger(n) || n < 1 || n > 9999) no(400, 'this is not what I expected');
      let b;
      try {
        b = apart(await take(LIMIT.frame));
      } catch (e) {
        if (e instanceof No) throw e;
        no(400, 'this is not what I expected');
      }
      const { meta, sig, hash: h } = b.json;
      if (!is(meta, B64, LIMIT.meta) || !is(sig, B64, 100) || !is(h, KEY, 43) || !b.bytes.length) no(400, 'this is not what I expected');
      const [given, who] = await wraps(b.json.with, m.name);
      if (!own(given, m.name)) no(400, 'this is not what I expected');
      await fits(who, m.name, id);
      const blob = `blob/${m.name}/${id}-${n}-${rand(9)}`;
      await hold(m.name, { blob, id, size: b.bytes.length, until: Date.now() + HOLD });
      let old = [];
      try {
        await store.put(blob, b.bytes, {});
        await change(`frames/${m.name}/${id}`, (f) => {
          const vs = { ...f?.versions };
          if (Object.keys(vs).some((k) => +k >= n)) no(409, `version ${latest(f)} is here already`);
          vs[n] = { blob, size: b.bytes.length, at: Date.now(), meta, sig, hash: h, with: given };
          old = Object.keys(vs)
            .map(Number)
            .sort((x, y) => y - x)
            .slice(LIMIT.versions)
            .map((k) => {
              const { blob: o } = vs[k];
              delete vs[k];
              return o;
            });
          return { versions: vs };
        });
      } catch (e) {
        await store.delete(blob);
        throw e;
      } finally {
        await letGo(m.name, blob);
      }
      for (const o of old) await store.delete(o);
      await list(who, m.name, id);
      return say(201);
    },
    'POST /v1/frames/*/*/with': async (id, v) => {
      const m = await me(),
        [given, who] = await wraps((await json()).with, m.name);
      await fits(who, m.name, id);
      if (
        !(await change(`frames/${m.name}/${is(id, ID, 16) ? id : no(404, 'there is no such frame')}`, (f) => {
          const x = own(f?.versions, v);
          if (!x) no(404, 'there is no such frame');
          const all = { ...x.with, ...given };
          if (Object.keys(all).length > LIMIT.people) no(409, `at most ${LIMIT.people} people`);
          x.with = all;
          return f;
        }))
      )
        no(404, 'there is no such frame');
      await list(who, m.name, id);
      return say(200);
    },
    'DELETE /v1/frames/*': async (id) => {
      const m = await me(),
        f = await frameOf(m.name, id);
      if (!f) no(404, 'there is no such frame');
      await drop(m.name, { id, ...f });
      return say(200);
    },
    'DELETE /v1/frames/*/with/*': async (id, name) => {
      const m = await me();
      if (name === m.name || !(await frameOf(m.name, id))) no(404, 'there is no such frame');
      await change(`frames/${m.name}/${id}`, (f) => {
        if (!f) return undefined;
        for (const x of Object.values(f.versions)) if (own(x.with, name)) delete x.with[name];
        return f;
      });
      if (is(name, WHO, 24)) await unlist(name, m.name, id);
      return say(200);
    },

    // ── letters ──
    'POST /v1/letters': async () => {
      const m = await me(),
        { to, body } = await json();
      if (!is(body, B64, LIMIT.letter)) no(is(body, B64, Infinity) ? 413 : 400, 'that is too long');
      const u = await user(to);
      if (!u) no(404, `there is no ${is(to, WHO, 24) ? to : 'such person'} here`);
      const at = Date.now(),
        id = `${at.toString(36)}-${rand(9)}`,
        key = `letter/${to}/${id}`,
        shut = has(u.not, m.name),
        room = (l) => {
          const why = full(
            l.map((x) => x.from),
            u,
            m.name,
            LIMIT.unread,
            LIMIT.inbox,
          );
          if (why) no(429, why === 'each' ? `${to} has not fetched ${LIMIT.unread} letters of yours yet` : `the inbox of ${to} is full`);
        };
      room(await waiting(to));
      // The letter first, and then that there is one: whoever asks in between would find nothing under that name, and take it for gone
      if (!shut) await store.put(key, Buffer.from(JSON.stringify({ from: m.name, at, body })), { tag: null, days: DAYS.letter });
      await mail(to, (l) => {
        room(l); // others can have written meanwhile
        return [...l, { id, from: m.name, at, ...(shut ? { shut } : {}) }];
      }).catch(async (e) => {
        if (!shut) await store.delete(key);
        throw e;
      });
      return say(201, { id });
    },
    'GET /v1/letters': async () => {
      const m = await me();
      return say(200, { letters: (await waiting(m.name)).filter((x) => !x.shut).map(({ id, from: who, at }) => ({ id, from: who, at })) });
    }, // only who wrote: one after the other is fetched, and nothing of a stranger
    'GET /v1/letters/*': async (id) => {
      const m = await me(),
        l = is(id, LETTER, 40) && (await read(`letter/${m.name}/${id}`));
      if (!l) no(404, 'there is no such letter');
      return say(200, l);
    },
    'DELETE /v1/letters/*': async (id) => {
      const m = await me();
      if (is(id, LETTER, 40)) {
        await store.delete(`letter/${m.name}/${id}`);
        await mail(m.name, (l) => (l.some((x) => x.id === id) ? l.filter((x) => x.id !== id) : undefined));
      }
      return say(200);
    },

    // ── links: for someone without an account. The key is the part after the #, which no browser and no fiindz sends ──
    'POST /p': async () => {
      const m = links === 'anyone' && !request.headers.get('authorization') ? null : await me(),
        word = request.headers.get('x-owner');
      if (!is(word, HEX, 64)) no(400, 'this is not what I expected');
      await attempt([60, 'link', net]);
      const body = await take(LIMIT.frame);
      if (!body.length) no(400, 'there is nothing in it');
      const id = rand(16),
        until = Date.now() + DAYS.link * 864e5;
      if (m) await hold(m.name, { blob: `blob/link/${id}`, size: body.length, until });
      await store.put(`blob/link/${id}`, body, { days: DAYS.link });
      await store.put(`link/${id}`, Buffer.from(JSON.stringify({ owner: word, opened: 0, until, ...(m ? { by: m.name } : {}) })), {
        tag: null,
        days: DAYS.link,
      });
      return say(201, { id, days: DAYS.link });
    },
    'GET /p/*': async (id) => {
      if ((request.headers.get('accept') || '').includes('text/html')) return page('pack', HEADERS);
      const l = is(id, /^[\w-]{22}$/, 22) && (await read(`link/${id}`)),
        b = l && (await store.get(`blob/link/${id}`));
      if (!b) no(404, 'gone');
      await change(`link/${id}`, (x) => (x ? { ...x, opened: x.opened + 1 } : undefined), (l.until - Date.now()) / 864e5);
      return say(200, Buffer.from(b.bytes));
    },
    'DELETE /p/*': async (id) => {
      const l = is(id, /^[\w-]{22}$/, 22) && (await read(`link/${id}`));
      if (!l) no(404, 'gone');
      if (!alike(hash(request.headers.get('x-owner') || ''), l.owner)) no(403, 'only the one who shared it can take it back');
      await unlink(id);
      if (l.by) await letGo(l.by, `blob/link/${id}`);
      return say(200);
    },
    'GET /p/*/r': async (id) => {
      const l = is(id, /^[\w-]{22}$/, 22) && (await read(`link/${id}`));
      if (!l) no(404, 'gone');
      return say(200, { opened: l.opened, words: (await store.all(`said/${id}/`)).map((e) => Buffer.from(e.bytes).toString('base64url')) });
    },
    'POST /p/*/r': async (id) => {
      const l = is(id, /^[\w-]{22}$/, 22) && (await read(`link/${id}`));
      if (!l) no(404, 'gone');
      await attempt([60, 'said', net]);
      const b = await take(LIMIT.word);
      if (!b.length) no(400, 'there is nothing in it');
      if ((await store.all(`said/${id}/`)).length >= LIMIT.words) no(429, 'enough');
      await store.put(`said/${id}/${rand(9)}`, b, { tag: null, days: DAYS.link });
      return say(201);
    },
    'GET /i': async () => page('invitation', HEADERS),

    // ── files of the one who runs it, which stay where they are: there is a way to read them, and none to change them ──
    'GET /v1/data': async () => {
      const m = await me();
      return say(200, (await data?.list((await about()).id, m.name)) || {});
    },
    'GET /v1/data/*': async (id) => {
      const m = await me(),
        s = await about();
      if (data) await attempt([LIMIT.reads, 'data', m.name]);
      const r = await data?.open(s.id, id, m.name, request.headers.get('x-ask'));
      if (r === 'busy') no(503, 'others are reading here now: again in a moment');
      if (!r) no(404, 'there is no such file for you');
      return Object.assign(new Response(r, { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } }), { long: true });
    },
  };

  try {
    const at = url.pathname.split('/'),
      hits = Object.entries(routes)
        .map(([r, f]) => {
          const [m, p] = r.split(' '),
            want = p.split('/');
          return (
            want.length === at.length &&
            want.every((w, i) => (w === '*' ? at[i] : w === at[i])) && { m, f, args: at.filter((_, i) => want[i] === '*') }
          );
        })
        .filter(Boolean),
      hit = hits.find((h) => h.m === method);
    if (!hit) no(hits.length ? 405 : 404, 'there is nothing here');
    return await hit.f(...hit.args);
  } catch (e) {
    if (e instanceof No) return say(e.status, { error: e.message }, e.headers);
    throw e;
  }
}
