// Where the server keeps things in Node: in memory, or in a folder. And the server itself, for this computer or an office.
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { server } from './server.mjs';

const NAME = /^[\w-]+(\/[\w-]+)+$/,
  tagOf = (b) => createHash('sha256').update(b).digest('base64url').slice(0, 16),
  until = (days) => (days ? Date.now() + days * 864e5 : 0),
  over = (t) => t && t < Date.now();

export function memory() {
  const all = new Map(),
    live = (k) => {
      const e = all.get(k);
      if (e && over(e.until)) all.delete(k);
      return all.get(k);
    };
  let n = 0;
  return {
    get: async (k) => {
      const e = live(k);
      return e ? { bytes: e.bytes, tag: e.tag } : null;
    },
    delete: async (k) => void all.delete(k),
    all: async (p) =>
      [...all.keys()]
        .filter((k) => k.startsWith(p) && live(k))
        .sort()
        .map((key) => ({ key, bytes: all.get(key).bytes })),
    put: async (k, bytes, { tag, days } = {}) => {
      const e = live(k);
      if (tag !== undefined && (e?.tag ?? null) !== tag) return false;
      all.set(k, { bytes: Buffer.from(bytes), tag: `${++n}`, until: until(days) });
      return true;
    },
  };
}
// A file for each key, with the time it ends in the first line. Every name begins with _, because a person can be called con, which
// is a device on Windows. One process at a time.
export async function files(dir) {
  const at = (key) => {
      if (!NAME.test(key)) throw new Error(`not a key: ${key}`);
      return path.join(dir, ...key.split('/').map((k) => `_${k}`));
    },
    queue = new Map();
  const alone = async (key, f) => {
    const before = queue.get(key) || Promise.resolve(),
      mine = before.then(f, f);
    queue.set(key, mine);
    try {
      return await mine;
    } finally {
      if (queue.get(key) === mine) queue.delete(key);
    }
  };
  // Only a file that is not there is nothing. One that cannot be read is said: as nothing it would be written over, and with it who is who.
  const read = async (key) => {
    let b;
    for (let i = 0; ; i++)
      try {
        b = await fs.readFile(at(key));
        break;
      } catch (e) {
        if (e.code === 'ENOENT') return null;
        if (i > 20 || !/EPERM|EACCES|EBUSY/.test(e.code)) throw e;
        await new Promise((r) => setTimeout(r, 5 * i));
      } // Windows, while somebody writes it
    const n = b.indexOf(10),
      bytes = b.subarray(n + 1);
    if (n < 1 || !/^\d+$/.test(b.subarray(0, n))) throw new Error(`this file is broken: ${at(key)}`);
    if (over(+b.subarray(0, n))) {
      await fs.rm(at(key), { force: true });
      return null;
    }
    return { bytes, tag: tagOf(bytes) };
  };
  const under = async (d, key) => {
    const out = [];
    const all = await fs.readdir(d, { withFileTypes: true }).catch((e) => {
      if (e.code !== 'ENOENT') throw e;
      return [];
    });
    for (const e of all) {
      if (!e.name.startsWith('_')) continue;
      const k = `${key}/${e.name.slice(1)}`;
      if (e.isDirectory()) out.push(...(await under(path.join(d, e.name), k)));
      else out.push(k);
    }
    return out;
  };
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  const store = {
    get: read,
    delete: (key) => alone(key, () => fs.rm(at(key), { force: true })),
    all: async (p) => {
      const base = p.split('/').filter(Boolean),
        d = path.join(dir, ...base.map((k) => `_${k}`)),
        out = [];
      for (const key of (await under(d, base.join('/'))).sort()) {
        const e = await read(key);
        if (e) out.push({ key, bytes: e.bytes });
      }
      return out;
    },
    put: (key, bytes, { tag, days } = {}) =>
      alone(key, async () => {
        if (tag !== undefined && ((await read(key))?.tag ?? null) !== tag) return false;
        const file = at(key),
          tmp = path.join(dir, `tmp-${randomBytes(6).toString('hex')}`);
        await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
        const h = await fs.open(tmp, 'w', 0o600);
        try {
          await h.writeFile(Buffer.concat([Buffer.from(`${until(days)}\n`), bytes]));
          await h.sync(); // on the disk before it takes the place of the old one, also when the power goes
        } finally {
          await h.close();
        }
        for (let i = 0; ; i++)
          try {
            await fs.rename(tmp, file);
            return true;
          } catch (e) {
            if (i > 20 || !/EPERM|EACCES|EBUSY/.test(e.code)) throw e;
            await new Promise((r) => setTimeout(r, 10 * i));
          } // Windows, while somebody reads it
      }),
    sweep: async () => {
      for (const e of await fs.readdir(dir).catch(() => []))
        if (e.startsWith('tmp-')) await fs.rm(path.join(dir, e), { force: true });
        else if (e.startsWith('_'))
          for (const key of await under(path.join(dir, e), e.slice(1))) {
            const h = await fs.open(at(key)).catch(() => null);
            if (!h) continue;
            const { buffer } = await h.read(Buffer.alloc(20), 0, 20, 0);
            await h.close();
            if (over(parseInt(buffer.toString(), 10))) await fs.rm(at(key), { force: true });
          }
    },
  };
  await store.sweep();
  setInterval(() => store.sweep().catch(() => {}), 36e5).unref();
  return store;
}

// The body of a request. Whoever does not read it to the end can still answer: the rest is thrown away, for two seconds at most.
const bodyOf = (q) => {
  let over = false;
  return new ReadableStream(
    {
      start(c) {
        q.on('data', (d) => {
          if (over) return;
          c.enqueue(new Uint8Array(d));
          if (c.desiredSize <= 0) q.pause();
        });
        q.on('end', () => {
          if (!over) c.close();
          over = true;
        });
        q.on('error', (e) => {
          if (!over) c.error(e);
          over = true;
        });
        q.on('close', () => {
          if (!over) c.error(new Error('closed'));
          over = true;
        });
        q.pause();
      },
      pull() {
        q.resume();
      },
      cancel() {
        over = true;
        q.resume();
      },
    },
    { highWaterMark: 4 },
  );
};
// An answer of any size, as fast as the other side takes it. Who stops taking it for a minute is not waited for.
async function long(res, r, wrong) {
  const reader = res.body.getReader();
  let gone = false,
    go = () => {};
  r.on('drain', () => go());
  r.on('close', () => {
    gone = true;
    reader.cancel().catch(() => {});
    go();
  });
  r.setTimeout(60000, () => r.destroy());
  r.writeHead(res.status, Object.fromEntries(res.headers));
  try {
    for (let c; !gone && !(c = await reader.read()).done; )
      if (!r.write(c.value) && !gone) await new Promise((done) => (go = done));
    r.end();
  } catch (e) {
    if (!gone) wrong(e);
    r.destroy(); // so that the other side sees that it is not all of it
  }
}
// proxy: how many proxies of your own stand in front of it; only then is x-forwarded-for believed, counted from the right.
// wrong: what went wrong in here, for whoever runs it. Those who asked are only told that something did.
export async function serve({ port = 0, host = '127.0.0.1', store = memory(), proxy = 0, wrong = () => {}, ...opts } = {}) {
  const http = createServer({ requestTimeout: 120000, headersTimeout: 15000, keepAliveTimeout: 5000 }, async (q, r) => {
    const from = proxy
        ? String(q.headers['x-forwarded-for'] || '')
            .split(',')
            .at(-proxy)
            ?.trim()
        : q.socket.remoteAddress,
      body = /^(POST|PUT|DELETE)$/.test(q.method) && (q.headers['content-length'] > 0 || q.headers['transfer-encoding']);
    let res;
    try {
      res = await server(
        new Request(`http://here${q.url.startsWith('/') ? q.url : '/'}`, {
          method: q.method,
          headers: Object.fromEntries(Object.entries(q.headers).filter(([, v]) => typeof v === 'string')),
          ...(body ? { body: bodyOf(q), duplex: 'half' } : {}),
        }),
        store,
        { from, ...opts },
      );
      if (!res) throw new Error('no answer');
    } catch (e) {
      wrong(e);
      res = new Response('{"error":"something went wrong in the server"}', { status: 500, headers: { 'content-type': 'application/json' } });
    }
    if (res.long) return long(res, r, wrong);
    const bytes = Buffer.from(await res.arrayBuffer());
    r.writeHead(res.status, {
      ...Object.fromEntries(res.headers),
      'content-length': bytes.length,
      ...(body && !q.complete ? { connection: 'close' } : {}),
    });
    if (q.method === 'HEAD' || !body || q.complete) return r.end(q.method === 'HEAD' ? undefined : bytes);
    r.write(bytes);
    const t = setTimeout(() => q.destroy(), 2000),
      end = () => {
        clearTimeout(t);
        r.end();
      };
    q.on('end', end).on('close', end).resume();
    return undefined; // an answer while it is still being sent: the end comes when all of it is, or it would be lost
  });
  await new Promise((done, not) => http.listen(port, host, done).on('error', not));
  return {
    url: `http://${host.includes(':') ? `[${host}]` : host}:${http.address().port}`,
    store,
    close: () => {
      http.closeAllConnections();
      http.close();
    },
  };
}
