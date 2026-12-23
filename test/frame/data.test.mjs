// "We need a setup that collects the data sources as a list, with links to the cloud and files on this computer, and somebody else has to be
// able to read one of those where it is." The list of a project, and a file that is read through the server of the one who has it.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { BIN, keeper, office, PASS, person } from './made-up/world.mjs';

const skip = !!process.env.FIINDZ_TEST_WORKER && 'a server in the cloud has no files of anybody';
let ada, ben, carl, o, net, token;
const ok = (r) => {
    assert.equal(r.code, 0, r.err + r.out);
    return r.out;
  },
  no = (r, says) => {
    assert.notEqual(r.code, 0, r.out);
    assert.match(r.err + r.out, says);
  },
  here = (...a) => ada.run(['data', ...a], { cwd: o.dirs.ada }),
  there = (...a) => ben.run(['data', ...a], { cwd: ben.home }),
  list = async (p = here) => JSON.parse(ok(await p('--json'))),
  hash = (b) => createHash('sha256').update(b).digest('hex');
const ask = (p, { as = token.ben, method = 'GET', body } = {}) =>
  fetch(`${net.url}${p}`, { method, body, headers: { ...(as && { authorization: `Bearer ${as}` }), ...(body && { 'content-type': 'application/json' }) } });
// The list Server in the panel of that person, in a process of its own: what is in it, the page of each row, and what Enter types
const panelOf = (p, { then = '' } = {}) =>
  new Promise((done, not) =>
    execFile(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `import { readFileSync } from 'node:fs'; import path from 'node:path';
        const { framesList } = await import(${JSON.stringify(pathToFileURL(path.join(path.dirname(BIN), '..', 'lib', 'frame', 'list.mjs')).href)});
        const sent = [], ran = [], { server } = framesList({ emit: (m) => sent.push(m), changed() {}, front: () => ({ folder: ${JSON.stringify(o.dirs[p.name] || p.home)} }), run: async (...a) => ran.push(a) > 0, open: async () => null, goTo: async () => true, copy: () => true });
        await server.look();
        const all = [], { rows, note } = await server.rows('');
        for (const r of rows) {
          await server.show(r.id);
          const page = readFileSync(path.join(sent.filter((m) => m.type === 'page').at(-1).dir, 'index.html'), 'utf8');
          ran.length = 0;
          await server.go(r.id).catch((e) => ran.push(e.message));
          all.push({ ...r, page, went: ran[0] });
        }
        const removed = ${then ? `await server.remove(rows.filter((r) => ${then}).map((r) => r.id))` : 'null'};
        process.stdout.write(JSON.stringify({ note, removed, rows: all, after: (await server.rows('')).rows.map((r) => r.id) }), () => process.exit());`,
      ],
      { env: p.env, cwd: p.home, maxBuffer: 1 << 24 },
      (e, out, err) => (e ? not(new Error(err)) : done(JSON.parse(out))),
    ),
  );
before(async () => {
  [ada, ben, carl] = ['ada', 'ben', 'carl'].map((n) => person(n, { FIINDZ_PASSPHRASE: PASS[n] }));
  o = office(ada, ben);
  if (skip) return;
  net = await keeper(ada);
  ok(await ada.run(['join', net.first, '--name', 'ada']));
  for (const p of [ben, carl]) {
    const [link] = /http\S+\/i#[\w.-]+/.exec(ok(await ada.run(['invite'])));
    ok(await p.run(['join', link, '--name', p.name]));
  }
  token = Object.fromEntries([ada, ben, carl].map((p) => [p.name, JSON.parse(readFileSync(p.at('.config', 'fiindz', 'frames', 'account.json'), 'utf8')).token]));
});
after(() => net?.stop());

test('the list of a project: what its sessions used, and what the person adds', async () => {
  assert.match(ok(await here()), /nothing is in the list yet\. fiindz frame data collect/);
  no(await here('collect'), /~\/exports\/orders\.csv[\s\S]*add --yes/);
  assert.deepEqual((await list()).list, [], 'only with a yes');
  assert.match(ok(await here('collect', '--yes')), /1 are in the list now|1 is in the list now/);
  assert.match(ok(await here('collect', '--yes')), /^nothing new in the last 1 session/);
  ok(await here('add', 'https://ada:pass@docs.example.com/sheets/4?token=abc&tab=2#x', 'http://localhost:5432/orders'));
  assert.match(ok(await here('add', '~/exports/orders.csv')), /is in the list already/);
  const l = (await list()).list;
  assert.deepEqual(
    l.map((s) => [s.kind, s.name]),
    [
      ['file', '~/exports/orders.csv'],
      ['link', 'https://docs.example.com/sheets/4?tab=2'],
      ['link', 'http://localhost:5432/orders'],
    ],
  );
  const t = ok(await here());
  assert.match(t, /1 {2}~\/exports\/orders\.csv\n +395 rows, 21 KB\n/);
  assert.match(t, /sheets\/4\?tab=2\n +a link: whoever opens it needs access there/);
  assert.match(t, /localhost:5432\/orders\n +only this computer reaches it/);
  assert.match(ok(await there()), /nothing is in the list yet/, 'and it is of that folder and that person');
});

test('what opens an account, and what is hidden, is never in it', async () => {
  for (const f of ['.env', 'exports/api-token.txt', '.config/thing/data.csv', '.ssh/config']) {
    ada.put(f, 'a,b\n1,2\n');
    no(await here('add', `~/${f}`), /goes nowhere/);
  }
  if (process.platform === 'darwin') {
    ada.put('Library/Safari/History.csv', 'a\n');
    no(await here('add', '~/Library/Safari/History.csv'), /is hidden/);
    ada.put('Library/CloudStorage/Disk/plan.csv', 'a\n1\n');
    ok(await here('add', '~/Library/CloudStorage/Disk/plan.csv'));
    ok(await here('remove', '~/Library/CloudStorage/Disk/plan.csv'));
  }
  no(await here('add', '~/exports/nothing.csv'), /there is no file ~[\\/]exports[\\/]nothing\.csv/);
  assert.equal((await list()).list.length, 3);
});

test('a new frame offers what is in the list, and takes it only when it is named', async () => {
  ada.put('exports/rates.csv', 'month,rate\n10,1.19\n');
  ok(await here('add', '~/exports/rates.csv'));
  const make = async (...more) => {
    ok(await ada.run(['make', '--new', '--title', `Revenue ${more.length}`, '--purpose', 'For the tax office', '--yes', ...more], { cwd: o.dirs.ada }));
    return JSON.parse(ok(await ada.run(['show', `revenue-${more.length}`, '--json'], { cwd: o.dirs.ada })));
  };
  const without = await make(),
    names = (f) => f.sources.map((s) => s.name);
  assert.deepEqual([names(without), without.unnamed], [[], 1], 'the one is what the session used: what is only in the list does not count');
  const f = await make('--with', '~/exports/rates.csv', '--with', 'https://docs.example.com/sheets/4?tab=2');
  assert.deepEqual(names(f).sort(), ['https://docs.example.com/sheets/4?tab=2', '~/exports/rates.csv']);
  assert.deepEqual(
    f.sources.map((s) => !!s.carried),
    f.sources.map((s) => s.kind === 'file'),
    'a file goes along, and of a link there is only the address',
  );
});

test('somebody reads a file where it is, as it is now, and nobody else does', { skip }, async () => {
  no(await here('share', '1', 'dora', '--yes'), /you have not added dora/);
  no(await here('share', '1', 'ben'), /Let ben read ~[\\/]exports[\\/]orders\.csv\?|add --yes/);
  assert.equal((await list()).open.length, 0);
  assert.match(ok(await here('share', '1', 'ben', '--yes')), /^ben can read orders\.csv now/);
  assert.match(ok(await here()), /orders\.csv\n +395 rows, 21 KB, ben can read it here\n/);
  assert.deepEqual((await list(there)).given.map((x) => [x.owner, x.name, x.size]), [['ada', 'orders.csv', statSync(ada.at('exports', 'orders.csv')).size]]);
  assert.match(ok(await there()), /From ada, to read:\n +orders\.csv {2}21 KB, changed .* ago\n +fiindz frame data get ada\/orders\.csv/);
  assert.match(ok(await there('get', 'ada/orders.csv')), /orders\.csv {2}21 KB, fingerprint [0-9a-f]{8}\nIt is what ada has now/);
  assert.deepEqual(readFileSync(ben.at('orders.csv')), readFileSync(ada.at('exports', 'orders.csv')));
  assert.match(ok(await here()), /ben can read it here, ben read it .* ago/);
  no(await there('get', 'ada/orders.csv'), /there is a ~[\\/]orders\.csv already: -o FILE/);
  appendFileSync(ada.at('exports', 'orders.csv'), 'S-9999,2026-11-01,2026-11-01,2026-11-02,10.00,1.90,0.00\n');
  ok(await there('get', 'orders.csv', '-o', 'later.csv'));
  assert.deepEqual(readFileSync(ben.at('later.csv')), readFileSync(ada.at('exports', 'orders.csv')), 'as it is now');
  assert.deepEqual((await list((...a) => carl.run(['data', ...a]))).given, []);
  assert.deepEqual(readdirSync(ben.home).filter((f) => f.startsWith('.fiindz-')), [], 'nothing half is left');
});

test('there is a way to read and none to change, and only for the one who is named', { skip }, async () => {
  const [{ id }] = (await list()).open,
    was = readFileSync(ada.at('exports', 'orders.csv')),
    status = async (...a) => (await ask(...a)).status;
  assert.equal(await status(`/v1/data/${id}`), 200);
  assert.equal(await status(`/v1/data/${id}`, { as: null }), 401);
  assert.equal(await status('/v1/data', { as: null }), 401);
  assert.equal(await status(`/v1/data/${id}`, { as: token.carl }), 404, 'he is there too, and the file is not for him');
  assert.equal(await status(`/v1/data/${id}`, { as: token.ada }), 404);
  for (const method of ['PUT', 'POST', 'DELETE', 'PATCH'])
    for (const p of [`/v1/data/${id}`, '/v1/data']) assert.equal(await status(p, { method, ...(method !== 'DELETE' && { body: '{"to":["carl"]}' }) }), 405, `${method} ${p}`);
  for (const p of ['orders.csv', '..%2f..%2fexports%2forders.csv', encodeURIComponent(ada.at('exports', 'orders.csv')), 'constructor', '__proto__', `${id}x`, `${id}/`, '%00'])
    assert.equal(await status(`/v1/data/${p}`), 404, p);
  assert.deepEqual(readFileSync(ada.at('exports', 'orders.csv')), was);
  for (const p of ['/v1/data', `/v1/data/${id}`]) {
    const b = Buffer.from(await (await ask(p)).arrayBuffer());
    for (const word of ['orders.csv', 'S-9999', 'exports']) assert.ok(!b.includes(word), `${word} is not readable on the way in ${p}`);
  }
});

test('a link in the place of the file, a file that is gone, and one that looks like a key are not read', { skip }, async (t) => {
  const file = ada.at('exports', 'orders.csv'),
    [{ id }] = (await list()).open,
    given = async () => (await list(there)).given.length;
  renameSync(file, `${file}.was`);
  t.after(() => existsSync(`${file}.was`) && renameSync(`${file}.was`, file));
  assert.equal(await given(), 0);
  assert.equal((await ask(`/v1/data/${id}`)).status, 404);
  assert.match(ok(await here()), /it is not there any more/);
  ada.put('exports/diary.txt', 'nobody is to read this\n');
  try {
    symlinkSync(ada.at('exports', 'diary.txt'), file);
    assert.equal(await given(), 0);
    assert.equal((await ask(`/v1/data/${id}`)).status, 404);
    rmSync(file);
  } catch (e) {
    if (e.code !== 'EPERM') throw e; // Windows makes a link only for an administrator
  }
  mkdirSync(file);
  assert.equal(await given(), 0);
  assert.equal((await ask(`/v1/data/${id}`)).status, 404);
  rmSync(file, { recursive: true });
  renameSync(`${file}.was`, file);
  assert.equal(await given(), 1);
  no(await here('share', '~/.env', 'ben', '--yes'), /goes nowhere/);
  no(await here('share', '~/exports', 'ben', '--yes'), /one file at a time/);
});

test('a big one comes in pieces, and one that ends too early or changes meanwhile is not kept', { skip }, async () => {
  const big = randomBytes(24 << 20);
  writeFileSync(ada.at('exports', 'big.bin'), big);
  ok(await here('share', '~/exports/big.bin', 'ben', '--yes'));
  ok(await there('get', 'ada/big.bin'));
  assert.equal(hash(readFileSync(ben.at('big.bin'))), hash(big));
  const { id } = (await list()).open.find((x) => x.name === 'big.bin'),
    r = await ask(`/v1/data/${id}`),
    reader = r.body.getReader();
  await reader.read();
  appendFileSync(ada.at('exports', 'big.bin'), 'more');
  let n = 0;
  for (let c; !(c = await reader.read()).done; ) n += c.value.length;
  assert.ok(n < big.length + (1 << 20), 'and not more than there was when it began');
  assert.equal((await list()).list.find((s) => s.name.endsWith('big.bin')).open.read.ben.length > 0, true);
  ok(await here('unshare', '~/exports/big.bin'));
  assert.equal((await ask(`/v1/data/${id}`)).status, 404);
  no(await there('get', 'ada/big.bin', '-o', 'again.bin'), /which one\? ada\/orders\.csv/);
});

test('the panel has them: what others read here, what they let you read, and a way to choose a file', { skip }, async () => {
  ok(await here('share', '1', 'ben', '--yes'));
  mkdirSync(ben.at('Downloads'), { recursive: true });
  const a = await panelOf(ada),
    b = await panelOf(ben),
    of = (l, id) => l.rows.find((r) => r.id.startsWith(id));
  for (const l of [a, b]) for (const x of l.rows) for (const k of ['id', 'title', 'folder', 'used', 'now', 'does']) assert.equal(typeof x[k], 'string', `${x.id} ${k}`);
  assert.match(a.note, /2 people, 0 frames and 1 file shared/);
  const lent = of(a, 'lent-');
  assert.deepEqual([lent.title, lent.folder, lent.away], ['orders.csv', 'ben can read it', 'end that']);
  assert.match(lent.now, /^ben has read it · ~[\\/]exports$/);
  assert.match(lent.page, /They cannot change it[\s\S]*fiindz frame data unshare/);
  assert.match(lent.went, /stays here/);
  const lend = of(a, 'lend');
  assert.deepEqual([lend.went[0], lend.went[1].slice(-2)], [o.dirs.ada, ['data', 'share']], 'in the folder of the tab in front, because that has the list');
  assert.equal(of(b, 'lend'), undefined, 'his server does not run here');
  const given = of(b, 'given-');
  assert.deepEqual([given.title, given.folder, given.does], ['orders.csv', 'data of ada', 'save a copy']);
  assert.deepEqual([given.went[0], given.went[1].slice(-3)], [ben.at('Downloads'), ['data', 'get', 'ada/orders.csv']]);
  assert.match(given.page, /From the computer of ada[\s\S]*Downloads/);
  const ended = await panelOf(ada, { then: "r.id.startsWith('lent-')" });
  assert.match(ended.removed.said, /nobody can read orders\.csv here any more/);
  assert.ok(!ended.after.some((id) => id.startsWith('lent-')));
  assert.equal((await panelOf(ben)).rows.some((x) => x.id.startsWith('given-')), false);
  ok(await here('share', '1', 'ben', '--yes'));
});

test('what was changed on the way is not taken', { skip }, async () => {
  const { createServer } = await import('node:http');
  let how = (b) => b;
  const between = createServer(async (q, s) => {
    const r = await fetch(`${net.url}${q.url}`, { headers: { authorization: q.headers.authorization } }),
      b = how(Buffer.from(await r.arrayBuffer()), q.url);
    s.writeHead(r.status, { 'content-type': r.headers.get('content-type') });
    s.end(b);
  });
  await new Promise((done) => between.listen(0, '127.0.0.1', done));
  const file = ben.at('.config', 'fiindz', 'frames', 'account.json'),
    was = readFileSync(file, 'utf8');
  writeFileSync(file, JSON.stringify({ ...JSON.parse(was), server: `http://127.0.0.1:${between.address().port}` }));
  try {
    ok(await there('get', 'ada/orders.csv', '-o', 'same.csv'));
    const isFile = (u) => /data\/./.test(u);
    for (const [name, f, says] of [
      ['cut off', (b) => b.subarray(0, b.length - 200), /once more/],
      ['the last piece is gone', (b) => b.subarray(0, 4 + b.readUInt32BE() + 4 + b.readUInt32BE(4 + b.readUInt32BE())), /once more/],
      ['one byte is another', (b) => ((b[b.length >> 1] ^= 1), b), /./],
      ['the beginning', (b) => ((b[40] ^= 1), b), /./],
      ['something else', () => Buffer.from('hello, this is no file of that kind at all'), /no file of fiindz/],
    ]) {
      how = (b, u) => (isFile(u) ? f(b) : b);
      no(await there('get', 'ada/orders.csv', '-o', 'bad.csv'), says);
      assert.equal(existsSync(ben.at('bad.csv')), false, name);
    }
    how = (b, u) => (isFile(u) ? b : Buffer.from(JSON.stringify({ ...JSON.parse(b), sig: 'x'.repeat(86) })));
    no(await there('get', 'ada/orders.csv', '-o', 'bad.csv'), /not signed by ada/);
    assert.deepEqual(readdirSync(ben.home).filter((f) => f.startsWith('.fiindz-')), []);
  } finally {
    writeFileSync(file, was);
    between.close();
  }
});

test('who came with a link of hers a moment ago is one of her people, whatever she does first', { skip }, async () => {
  const come = async (name) => {
      const p = person(name, { FIINDZ_PASSPHRASE: PASS.carl }),
        [link] = /http\S+\/i#[\w.-]+/.exec(ok(await ada.run(['invite'])));
      ok(await p.run(['join', link, '--name', name]));
    },
    sure = () => JSON.parse(readFileSync(ada.at('.config', 'fiindz', 'frames', 'people.json'), 'utf8'));
  const [server] = Object.keys(sure());
  await come('emil');
  ok(await here('share', '1', 'emil', '--yes'));
  assert.equal(sure()[server].emil.sure, 'invitation');
  await come('finn');
  ok(await ada.run(['share', JSON.parse(ok(await ada.run(['list', '--json'])))[0].name, 'finn', '--yes'], { cwd: o.dirs.ada }));
  assert.equal(sure()[server].finn.sure, 'invitation', 'and not as somebody whose words she has to compare');
  await come('gina');
  assert.match(ok(await ada.run(['people'])), /gina {2}sure, by invitation/);
  ok(await here('unshare', '1', 'emil'));
});

test('it ends with one word, with the person, and with the server', { skip }, async () => {
  ok(await here('share', '1', 'ben', 'carl', '--yes'));
  assert.match(ok(await here('unshare', '1', 'carl')), /^ben can still read orders\.csv/);
  assert.equal((await list((...a) => carl.run(['data', ...a]))).given.length, 0);
  ok(await ada.run(['people', 'remove', 'ben', '--yes']));
  assert.equal((await list(there)).given.length, 0, 'who is not one of her people reads nothing');
  ok(await here('unshare', '1'));
  ok(await here('remove', '1'));
  assert.ok(existsSync(ada.at('exports', 'orders.csv')), 'only the row goes');
  await net.stop();
  no(await here('share', '~/exports/orders.csv', 'carl', '--yes'), /your server does not run on this computer/);
});

test('an agent can look and collect nothing, share nothing and take nothing', async () => {
  const agent = (...a) => ada.run(['data', ...a], { cwd: o.dirs.ada, env: { CLAUDECODE: '1' } });
  for (const a of [['collect', '--yes'], ['add', '~/exports/rates.csv'], ['share', '1', 'ben', '--yes'], ['unshare', '1'], ['get', 'ada/orders.csv']]) no(await agent(...a), /this needs the yes of the person/);
});
