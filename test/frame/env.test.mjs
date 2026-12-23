// "The frame server needs a .env of its own: when a source is in the cloud, it gives the others an address that is signed in already, so that
// they can read what the server can, and the server never shows its keys. Only what was granted, and they see what is granted and what is not."
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { askCloud, envIn, sourceOf, within } from '../../lib/frame/env.mjs';
import { BIN, keeper, PASS, person } from './made-up/world.mjs';

const skip = !!process.env.FIINDZ_TEST_WORKER && 'a server in the cloud has no keys of anybody';
const KEY = 'shop-7Qm2vXk9TzLw4RbN',
  OTHER = 'bill-Zp8sYd3HuEj6CfGa';
const ok = (r) => {
    assert.equal(r.code, 0, r.err + r.out);
    return r.out;
  },
  no = (r, says) => {
    assert.notEqual(r.code, 0, r.out);
    assert.match(r.err + r.out, says);
  };
let ada, ben, carl, net, token, shop, bill, elsewhere;
// Two shops in the cloud that open only with a key, and what each was asked
const cloud = async (key, field = 'authorization', form = `Bearer ${key}`) => {
  const asked = [];
  const http = createServer((q, r) => {
    asked.push({ method: q.method, url: q.url, headers: q.headers });
    const say = (status, text, more = {}) => {
      r.writeHead(status, { 'content-type': 'application/json', ...more });
      r.end(text);
    };
    if (q.headers[field] !== form) return say(401, '{"error":"no key"}');
    const u = new URL(q.url, 'http://x');
    if (u.pathname === '/v1/orders/7') return say(200, JSON.stringify({ order: 7, amount: 1200, full: u.searchParams.get('full') }), { 'set-cookie': `s=${key}` });
    if (u.pathname === '/v1/orders/') return say(200, '[7,8]');
    if (u.pathname === '/v1/orders/whoami') return say(200, JSON.stringify({ you: q.headers[field] }));
    if (u.pathname === '/v1/orders/hidden') return say(200, JSON.stringify({ basic: Buffer.from(`ada:${key}`).toString('base64') }));
    if (u.pathname === '/v1/orders/away') return say(302, '', { location: `${elsewhere.url}/v1/orders/7` });
    if (u.pathname === '/v1/orders/up') return say(302, '', { location: '/v1/salaries' });
    if (u.pathname === '/v1/orders/moved') return say(302, '', { location: '/v1/orders/7' });
    if (u.pathname === '/v1/orders/big') return say(200, 'x'.repeat(33 << 20));
    if (u.pathname === '/v1/orders/some') return say(200, 'y'.repeat(3 << 20));
    if (u.pathname === '/v1/orders/none') return say(404, '{"error":"no such order"}');
    if (u.pathname === '/v1/salaries') return say(200, '{"ada":90000}');
    return say(404, '{}');
  });
  await new Promise((done) => http.listen(0, '127.0.0.1', done));
  return { url: `http://127.0.0.1:${http.address().port}`, host: `127.0.0.1:${http.address().port}`, asked, close: () => (http.closeAllConnections(), http.close()) };
};
const env = (p, ...a) => p.run(['env', ...a], { cwd: p.home }),
  seen = async (p) => JSON.parse(ok(await env(p, '--json'))),
  get = (p, what, ...a) => p.run(['data', 'get', what, ...a], { cwd: p.home }),
  FILE = () => ({ env: ada.at('.config', 'fiindz', 'frames', '.env'), keys: ada.at('.config', 'fiindz', 'frames', 'keys.json') });
const ask = (p, { as = token.ben, method = 'GET', headers = {} } = {}) => fetch(`${net.url}${p}`, { method, headers: { ...(as && { authorization: `Bearer ${as}` }), ...headers } });
// The list Server in the panel of that person: each row with its page, and what Enter types
const panelOf = (p, { then = '' } = {}) =>
  new Promise((done, not) =>
    execFile(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `import { readFileSync } from 'node:fs'; import path from 'node:path';
        const { framesList } = await import(${JSON.stringify(pathToFileURL(path.join(path.dirname(BIN), '..', 'lib', 'frame', 'list.mjs')).href)});
        const sent = [], ran = [], { server } = framesList({ emit: (m) => sent.push(m), changed() {}, front: () => ({ folder: ${JSON.stringify(p.home)} }), run: async (...a) => ran.push(a) > 0, open: async () => null, goTo: async () => true, copy: () => true });
        await server.look();
        const all = [], { rows, note } = await server.rows('');
        for (const r of rows) {
          await server.show(r.id);
          const page = readFileSync(path.join(sent.filter((m) => m.type === 'page').at(-1).dir, 'index.html'), 'utf8').replace(/<style[\\s\\S]*?<\\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\\s+/g, ' ');
          ran.length = 0;
          await server.go(r.id).catch((e) => ran.push(e.message));
          all.push({ ...r, page, went: ran[0] });
        }
        const removed = ${then ? `await server.remove(rows.filter((r) => ${then}).map((r) => r.id))` : 'null'};
        process.stdout.write(JSON.stringify({ note, removed, rows: all }), () => process.exit());`,
      ],
      { env: p.env, cwd: p.home, maxBuffer: 1 << 24 },
      (e, out, err) => (e ? not(new Error(err)) : done(JSON.parse(out))),
    ),
  );
before(async () => {
  [ada, ben, carl] = ['ada', 'ben', 'carl'].map((n) => person(n, { FIINDZ_PASSPHRASE: PASS[n] }));
  [shop, bill, elsewhere] = await Promise.all([cloud(KEY), cloud(OTHER, 'x-api-key', OTHER), cloud(KEY)]);
  if (skip) return;
  net = await keeper(ada);
  ok(await ada.run(['join', net.first, '--name', 'ada']));
  for (const p of [ben, carl]) {
    const [link] = /http\S+\/i#[\w.-]+/.exec(ok(await ada.run(['invite'])));
    ok(await p.run(['join', link, '--name', p.name]));
  }
  token = Object.fromEntries([ada, ben, carl].map((p) => [p.name, JSON.parse(readFileSync(p.at('.config', 'fiindz', 'frames', 'account.json'), 'utf8')).token]));
});
after(async () => {
  await net?.stop();
  for (const c of [shop, bill, elsewhere]) c?.close();
});

test('a .env is read as programs read it', () => {
  const m = envIn(`# a comment\nA=1\nexport B = two words # and why\nC="x # y"\r\nD='a=b'\n\nE=\n bad line\nF=a#b\nA=last`);
  assert.deepEqual([...m], [['A', 'last'], ['B', 'two words'], ['C', 'x # y'], ['D', 'a=b'], ['E', ''], ['F', 'a#b']]);
});

test('what is granted is one place, and there is only one way to write it', () => {
  const all = sourceOf('https://api.example.com/v1/orders/*'),
    one = sourceOf('https://api.example.com/v1/report?month=10#top');
  assert.deepEqual([all, one], [{ url: 'https://api.example.com/v1/orders/', below: true }, { url: 'https://api.example.com/v1/report?month=10', below: false }]);
  for (const p of ['/v1/orders/', '/v1/orders/7', '/v1/orders/7?full=1&next=/../x', '/v1/orders/a%20b']) assert.ok(within(all, p), p);
  for (const p of [
    '/v1/orders', '/v1/ordersx', '/v1/salaries', '/v1/orders/../salaries', '/v1/orders/%2e%2e/salaries', '/v1/orders/.%2E/salaries', '/v1/orders/..%2fsalaries', '/v1/orders/..%5csalaries',
    '/v1/orders/..;/salaries', '/v1/orders/..;x=1/salaries', '/v1/orders/%c0%ae%c0%ae/salaries', '/v1/orders/7/..',
    '/v1/orders/%252e%252e/salaries', '/v1/orders\\..\\salaries', '//evil.example/v1/orders/', 'https://evil.example/v1/orders/', '@evil.example/v1/orders/', '/v1/orders/a\tb', '/v1/orders/%00', '/v1/orders/%0d%0aX: 1', '', null, 7, `/v1/orders/${'a'.repeat(5000)}`,
  ])
    assert.equal(within(all, p), null, String(p));
  assert.ok(within(one, '/v1/report?month=10'));
  for (const p of ['/v1/report', '/v1/report?month=11', '/v1/report?month=10&all=1', '/v1/report/']) assert.equal(within(one, p), null, p);
  for (const [bad, says] of [
    ['http://api.example.com/v1/*', /has to be https/], ['ftp://api.example.com/x', /has to be https/], ['orders', /is no address/], ['https://ada:pass@api.example.com/v1/*', /a key or a password/],
    ['https://api.example.com/v1?token=abc12345', /a key or a password/], ['https://api.example.com/*/orders', /only at the end/], ['https://api.example.com/a%2Fb/*', /more than one way/],
  ])
    assert.throws(() => sourceOf(bad), says, bad);
});

test('a key goes into the .env of the server, and is shown nowhere', async () => {
  no(await env(ada, 'add', `SHOP_TOKEN=${KEY}`, shop.host), /first the name of a variable/);
  assert.ok(!(await env(ada, 'add', `SHOP_TOKEN=${KEY}`, shop.host)).err.includes(KEY));
  no(await env(ada, 'add', 'SHOP_TOKEN', shop.url), /typed in a terminal, taken from a file with --file, or given in FIINDZ_KEY/);
  no(await env(ada, 'add', 'SHOP_TOKEN', 'http://api.example.com', '--file', '~/x'), /is no host/);
  ada.put('app/.env', `# the shop\nSHOP_TOKEN="${KEY}"\nBILLING_KEY=${OTHER}\nSHORT=abc\n`);
  no(await env(ada, 'add', 'SHORT', shop.url, '--file', '~/app/.env'), /does not look like a key/);
  no(await env(ada, 'add', 'NOTHING', shop.url, '--file', '~/app/.env'), /there is no NOTHING in/);
  const a = ok(await env(ada, 'add', 'SHOP_TOKEN', shop.url, '--file', '~/app/.env')),
    b = ok(await ada.run(['env', 'add', 'BILLING_KEY', bill.url, '--header', 'X-Api-Key: $BILLING_KEY'], { env: { FIINDZ_KEY: OTHER } }));
  assert.match(a, /SHOP_TOKEN is in ~[\\/]\.config[\\/]fiindz[\\/]frames[\\/]\.env\. Your server sends it to 127\.0\.0\.1:\d+ and to nobody else, as Authorization: Bearer \$SHOP_TOKEN/);
  for (const h of ['Host: $BILLING_KEY', 'Cookie: $BILLING_KEY', 'X-Api-Key: BILLING_KEY', 'X-Api-Key $BILLING_KEY']) no(await env(ada, 'add', 'BILLING_KEY', bill.url, '--header', h), /the header is written like this/);
  no(await env(ada, 'add', 'BILLING_KEY', 'other.example.com'), /env remove BILLING_KEY comes first/, 'a key does not move to another host with what was granted');
  assert.equal(readFileSync(FILE().env, 'utf8'), `SHOP_TOKEN=${KEY}\nBILLING_KEY=${OTHER}\n`);
  if (process.platform !== 'win32') assert.equal(statSync(FILE().env).mode & 0o777, 0o600);
  const out = [a, b, ok(await env(ada)), JSON.stringify(await seen(ada)), readFileSync(FILE().keys, 'utf8')].join('');
  for (const v of [KEY, OTHER]) assert.ok(!out.includes(v));
  assert.match(ok(await env(ada)), /SHOP_TOKEN {2}127\.0\.0\.1:\d+\n +not granted: /);
});

test('nothing is open because a key is there: each address is granted to each person', { skip }, async () => {
  const s = await seen(ben);
  assert.deepEqual([s.granted, s.not.map((k) => k.name)], [[], ['SHOP_TOKEN', 'BILLING_KEY']], 'he sees that there are two, and that neither is granted');
  no(await get(ben, `ada/${shop.host}/v1/orders/7`), /nobody lets you read anything/);
  no(await env(ben, 'open'), /nothing in the cloud is granted to you/);
  no(await env(ada, 'grant', `${shop.url}/v1/orders/*`, 'dora', '--yes'), /you have not added dora/);
  no(await env(ada, 'grant', `${shop.url}/v1/orders/*`, 'ben'), /asks 127\.0\.0\.1:\d+ with SHOP_TOKEN\. They get the answer, and never the key[\s\S]*add --yes/);
  assert.deepEqual((await seen(ada)).grants, []);
  assert.match(ok(await env(ada, 'grant', `${shop.url}/v1/orders/*`, 'ben', '--yes')), /^ben can read .*\/v1\/orders\/\* through your server now/);
  const t = ok(await env(ben));
  assert.match(t, /On the server of ada:\n {2}granted {6}http:\/\/127\.0\.0\.1:\d+\/v1\/orders\/\* {2}with SHOP_TOKEN\n {2}not granted {2}127\.0\.0\.1:\d+ {2}with BILLING_KEY/);
  assert.deepEqual((await seen(carl)).granted, []);
  assert.match(ok(await env(ada)), /granted to ben: .*orders\/\*\n +not granted: carl\n[\s\S]*BILLING_KEY[^\n]*\n +not granted: ben, carl/);
  assert.equal(shop.asked.length, 0, 'and until somebody reads, nobody has asked there');
});

test('he gets the answer, with the key of the server and without seeing it', { skip }, async () => {
  assert.match(ok(await get(ben, `ada/${shop.host}/v1/orders/7?full=1`)), /127\.0\.0\.1:\d+ has answered to the server of ada/);
  assert.deepEqual(JSON.parse(readFileSync(ben.at('7'), 'utf8')), { order: 7, amount: 1200, full: '1' });
  const q = shop.asked.at(-1);
  assert.deepEqual([q.method, q.url, q.headers.authorization], ['GET', '/v1/orders/7?full=1', `Bearer ${KEY}`]);
  for (const h of ['x-ask', 'cookie', 'x-forwarded-for', 'origin', 'referer']) assert.equal(q.headers[h], undefined, h);
  assert.match(ok(await env(ada)), /granted to ben: .*orders\/\*, read .* ago/);
  ok(await get(ben, `ada/${shop.host}/v1/orders/some`));
  assert.equal(statSync(ben.at('some')).size, 3 << 20);
  ok(await get(ben, `ada/${shop.host}/v1/orders/moved`, '-o', 'moved.json'));
  const n = shop.asked.length;
  for (const p of ['/v1/salaries', '/v1/orders/../salaries', '/v1/orders/%2e%2e/salaries']) no(await get(ben, `ada/${shop.host}${p}`), /which one\?/);
  no(await get(carl, `ada/${shop.host}/v1/orders/7`), /nobody lets you read anything/);
  no(await get(ben, `ada/${bill.host}/v1/orders/7`), /which one\?/);
  assert.equal(shop.asked.length, n, 'and the shop was not even asked');
  assert.equal(bill.asked.length, 0);
});

test('an answer with the key in it, one that leads elsewhere and one that is too big do not go on', { skip }, async () => {
  const before = elsewhere.asked.length;
  for (const [p, says] of [
    ['whoami', /has the key in it/], ['hidden', /has the key in it/], ['away', /leads to another place/], ['up', /leads to another place/], ['big', /bigger than 32 MB/], ['none', /answered HTTP 404/],
  ]) {
    no(await get(ben, `ada/${shop.host}/v1/orders/${p}`, '-o', 'not.json'), says);
    assert.equal(existsSync(ben.at('not.json')), false, p);
  }
  assert.equal(elsewhere.asked.length, before, 'the key went to nobody else');
  assert.ok(!shop.asked.some((q) => q.url === '/v1/salaries'));
  assert.deepEqual(readdirSync(ben.home).filter((f) => f.startsWith('.fiindz-')), []);
});

test('who asks the server without fiindz gets no further', { skip }, async () => {
  const [{ id }] = (await seen(ada)).grants,
    n = shop.asked.length;
  for (const [as, status] of [[token.ben, 404], [token.carl, 404], [token.ada, 404], [null, 401]]) assert.equal((await ask(`/v1/data/${id}`, { as })).status, status);
  for (const x of ['x.y', '.', 'e30.e30', `${'a'.repeat(300)}.${'b'.repeat(86)}`]) assert.equal((await ask(`/v1/data/${id}`, { headers: { 'x-ask': x } })).status, 404, x.slice(0, 20));
  for (const p of [`/v1/data/${id}/v1/orders/7`, `/v1/data/${id}?path=/v1/orders/7`]) assert.equal((await ask(p)).status, 404, p);
  for (const method of ['POST', 'PUT', 'DELETE', 'PATCH']) assert.equal((await ask(`/v1/data/${id}`, { method })).status, 405, method);
  assert.equal(shop.asked.length, n);
  const list = Buffer.from(await (await ask('/v1/data')).arrayBuffer());
  for (const word of ['SHOP_TOKEN', shop.host, 'orders', KEY]) assert.ok(!list.includes(word), `${word} is locked on the way`);
});

test('a program of his gets an address on his computer that is signed in already', { skip }, async (t) => {
  const child = spawn(process.execPath, [BIN, 'frame', 'env', 'open', '--json'], { env: ben.env, cwd: ben.home, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(() => child.kill());
  const { url, granted } = JSON.parse(await new Promise((done, not) => (child.stdout.once('data', done), child.once('exit', not)))),
    at = (p, more) => fetch(url + p, more);
  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal(granted.length, 1);
  const r = await at('/v1/orders/7?full=yes');
  assert.deepEqual([r.status, r.headers.get('content-type'), await r.json()], [200, 'application/json', { order: 7, amount: 1200, full: 'yes' }]);
  assert.equal(r.headers.get('set-cookie'), null, 'what else is in that answer stays there: it can hold a key');
  assert.deepEqual(await (await at('/v1/orders/')).json(), [7, 8]);
  assert.equal((await at('/v1/orders/none')).status, 404, 'an error of the shop is one here too');
  assert.match(await (await at('/v1/salaries')).text(), /not granted/);
  assert.equal((await at('/v1/salaries')).status, 403);
  const w = await at('/v1/orders/whoami');
  assert.deepEqual([w.status, (await w.text()).includes(KEY)], [502, false]);
  for (const method of ['POST', 'DELETE', 'PUT']) assert.equal((await at('/v1/orders/7', { method })).status, 405);
  assert.equal((await at('/v1/orders/7', { headers: { origin: 'https://evil.example' } })).status, 403, 'a page in the browser cannot use it');
  assert.equal((await at('/v1/orders/7', { headers: { 'sec-fetch-site': 'cross-site' } })).status, 403);
  const name = await new Promise((done) => import('node:http').then(({ get: g }) => g(`${url}/v1/orders/7`, { agent: false, headers: { host: 'evil.example' } }, (x) => x.resume().on('end', () => done(x.statusCode))).on('error', done)));
  assert.equal(name, 403, 'nor under another name for this computer');
  ok(await env(ada, 'revoke', `${shop.url}/v1/orders/*`));
  assert.equal((await at('/v1/orders/7')).status, 502, 'it ends at once, also for what is open');
  ok(await env(ada, 'grant', `${shop.url}/v1/orders/*`, 'ben', '--yes'));
});

test('the panel shows both: what is granted, and what is not', { skip }, async () => {
  const b = await panelOf(ben),
    a = await panelOf(ada),
    of = (l, id) => l.rows.find((r) => r.id.startsWith(id));
  for (const l of [a, b]) for (const x of l.rows) for (const k of ['id', 'title', 'folder', 'used', 'now', 'does']) assert.equal(typeof x[k], 'string', `${x.id} ${k}`);
  for (const l of [a, b]) for (const v of [KEY, OTHER]) assert.ok(!JSON.stringify(l).includes(v));
  assert.match(b.note, /1 person, 0 frames and 1 address shared/);
  const given = of(b, 'given-'),
    shut = b.rows.filter((r) => r.id.startsWith('closed-'));
  assert.deepEqual([given.folder, given.now, given.does], ['granted', 'by ada, with SHOP_TOKEN, which stays there', 'open it for your programs']);
  assert.deepEqual(given.went[1].slice(-3), ['env', 'open', shop.host]);
  assert.match(given.page, /What the server of ada can read for you Granted: .*\/v1\/orders\/\*.*Not granted: 127\.0\.0\.1:\d+ BILLING_KEY/);
  assert.deepEqual(shut.map((r) => [r.id, r.title, r.folder, r.does]), [['closed-BILLING_KEY', bill.host, 'not granted', 'ask ada for it']]);
  assert.deepEqual(shut[0].went[1].slice(-2), ['send', 'ada']);
  assert.match(of(b, 'server').page, /Granted: [\s\S]*Not granted: /);
  assert.equal(of(b, 'key-'), undefined);
  assert.equal(of(b, 'newkey'), undefined);
  const key = of(a, 'key-SHOP_TOKEN');
  assert.deepEqual([key.folder, key.now, key.does], [`key for ${shop.host}`, 'granted to ben · not to carl', 'grant an address']);
  assert.match(key.page, /ben: .*orders\/\*.*carl: not granted/);
  assert.equal(of(a, 'key-BILLING_KEY').now, 'granted to nobody');
  assert.deepEqual(of(a, 'newkey').went[1].slice(-2), ['env', 'add']);
  assert.match(of(a, 'person-ben').page, /What ben can read with the keys of your server Granted: .*Not granted: /);
  assert.match(of(a, 'lent-').now, /^to ben · nobody has read it yet · with SHOP_TOKEN$/);
  const gone = await panelOf(ada, { then: "r.id.startsWith('lent-')" });
  assert.match(gone.removed.said, /nobody can read .* through your server any more/);
  assert.equal((await panelOf(ben)).rows.filter((r) => r.id.startsWith('closed-')).length, 2, 'and now neither is granted');
});

test('before a server starts it is said what it opens, and to whom, and it starts only after a yes', { skip }, async () => {
  ada.put('exports/orders.csv', 'order,amount\n7,1200\n');
  ok(await ada.run(['data', 'share', '~/exports/orders.csv', 'ben', 'carl', '--yes']));
  ok(await env(ada, 'grant', `${shop.url}/v1/orders/*`, 'ben', '--yes'));
  const serve = (...more) => ada.run(['serve', '0', '127.0.0.1', '--data', ada.at('another'), ...more]);
  const r = await serve(); // nobody is there to say yes
  assert.notEqual(r.code, 0);
  assert.match(r.err, /What this server opens:[\s\S]*Only this computer reaches it\.[\s\S]*✓ orders\.csv {2}ben, carl {2}~[\\/]exports[\s\S]*✓ http:\/\/127\.0\.0\.1:\d+\/v1\/orders\/\* {2}ben {2}with SHOP_TOKEN[\s\S]*✓ SHOP_TOKEN {2}granted to ben[\s\S]*− BILLING_KEY {2}granted to nobody[\s\S]*add --yes/);
  assert.ok(!existsSync(ada.at('another')), 'and nothing was begun');
  no(await ada.run(['serve', '0', '--yes'], { env: { CLAUDECODE: '1' } }), /this needs the yes of the person/);
  for (const v of [KEY, OTHER]) assert.ok(!(r.err + r.out).includes(v));

  // the same list in the window of the panel, and what a yes is worth after a grant has changed
  const FILES = pathToFileURL(path.join(path.dirname(BIN), '..', 'lib', 'frame')).href,
    now = async () =>
      JSON.parse(
        await new Promise((done, not) =>
          execFile(process.execPath, ['--input-type=module', '-e', `const { opens } = await import('${FILES}/opens.mjs'), { FILE, account, frames } = await import('${FILES}/app.mjs'); process.stdout.write(JSON.stringify(opens(FILE, account, frames, { port: 4620, host: '0.0.0.0' })), () => process.exit());`], { env: ada.env }, (e, out, err) => (e ? not(new Error(err)) : done(out))),
        ),
      ),
    a = await now(),
    items = (o, n) => o.blocks[n].items.map((i) => [i.what, i.name, i.state]);
  assert.equal(a.any, true);
  assert.deepEqual(items(a, 1), [['orders.csv', 'ben, carl', 'here'], [`${shop.url}/v1/orders/*`, 'ben', 'here']]);
  assert.deepEqual(items(a, 2), [['SHOP_TOKEN', 'granted to ben', 'here'], ['BILLING_KEY', 'granted to nobody', 'missing']]);
  assert.equal((await now()).sure, a.sure);
  ok(await env(ada, 'grant', `${shop.url}/v1/orders/*`, 'carl', '--yes'));
  assert.notEqual((await now()).sure, a.sure, 'a yes to ben is none to carl');
  ok(await env(ada, 'revoke', `${shop.url}/v1/orders/*`));
  ok(await ada.run(['data', 'unshare', '~/exports/orders.csv']));
});

test('a key that comes later, changes or goes: what was granted stays what it was', { skip }, async () => {
  ok(await env(ada, 'grant', `${shop.url}/v1/orders/*`, 'ben', 'carl', '--yes'));
  assert.match(ok(await env(ada, 'revoke', `${shop.url}/v1/orders/*`, 'carl')), /^ben can still read/);
  assert.equal((await seen(carl)).granted.length, 0);
  const text = readFileSync(FILE().env, 'utf8');
  writeFileSync(FILE().env, text.replace(/^SHOP_TOKEN=.*\n/m, ''));
  no(await get(ben, `ada/${shop.host}/v1/orders/7`, '-o', 'x.json'), /the server does not have SHOP_TOKEN any more/);
  assert.match(ok(await env(ada)), /its value is missing/);
  writeFileSync(FILE().env, `# mine\nMINE=keep this one\n${text}`);
  ok(await get(ben, `ada/${shop.host}/v1/orders/7`, '-o', 'x.json'));
  no(await env(ada, 'remove', 'SHOP_TOKEN'), /may be the only copy[\s\S]*add --yes/);
  assert.match(ok(await env(ada, 'remove', 'SHOP_TOKEN', '--yes')), /SHOP_TOKEN is gone, and nobody can read/);
  assert.equal(readFileSync(FILE().env, 'utf8'), `# mine\nMINE=keep this one\nBILLING_KEY=${OTHER}\n`, 'the rest of the file is as it was');
  assert.deepEqual([(await seen(ben)).granted, (await seen(ben)).not.map((k) => k.name)], [[], ['BILLING_KEY']]);
  // granted while there was no key for that host: one that comes afterwards is not in it
  ok(await env(ada, 'grant', `${shop.url}/v1/orders/*`, 'ben', '--yes'));
  assert.match(ok(await env(ada, 'add', 'SHOP_TOKEN', shop.url, '--file', '~/app/.env')), /still without it: /);
  no(await get(ben, `ada/${shop.host}/v1/orders/7`, '-o', 'y.json'), /answered HTTP 401/);
  assert.equal(shop.asked.at(-1).headers.authorization, undefined);
});

test('an agent can look, and gives and takes nothing', async () => {
  for (const a of [['add', 'X_TOKEN', shop.url, '--file', '~/app/.env'], ['grant', `${shop.url}/v1/*`, 'ben', '--yes'], ['revoke', `${shop.url}/v1/orders/*`], ['remove', 'BILLING_KEY', '--yes'], ['open']])
    no(await ada.run(['env', ...a], { env: { CLAUDECODE: '1' } }), /this needs the yes of the person/);
  ok(await ada.run(['env'], { env: { CLAUDECODE: '1' } }));
});

test('an error does not say what was asked with, nor does a host that is not there', async () => {
  const r = await askCloud(FILE(), { url: 'http://127.0.0.1:1/', below: true, keys: [] }, new URL('http://127.0.0.1:1/'));
  assert.deepEqual([r.status, r.why], [502, '127.0.0.1:1 cannot be reached from the server']);
});
