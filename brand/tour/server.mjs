// node brand/tour/server.mjs → site/server.js: what two people and their server have after each step. A real server runs for it, with two
// made-up people on it: their rows are those of the list Server in the panel, and what the server has is read from its folder.
import { execFile } from 'node:child_process';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { claude, inside, keeper, person } from '../../test/frame/made-up/world.mjs';

const ok = (r) => { if (r.code) throw new Error(r.err + r.out); return r.out; }, lib = (f) => pathToFileURL(fileURLToPath(new URL(`../../lib/frame/${f}`, import.meta.url))).href;
const P = (name) => person(name, { FIINDZ_PASSPHRASE: 'amber river seven kites' }), ben = P('ben'), ada = P('ada');

// ── the same question, asked by two people with two exports: as in brand/tour/frames.mjs
const invoices = (n) => `${['invoice,customer,paid,net,tax,total,refunded', ...Array.from({ length: n }, (_, i) => { const net = 4000 + ((i * 7919) % 61000), tax = Math.round(net * 0.1); return `INV-${20461 + i},C-${1000 + ((i * 37) % 640)},2026-11-${String(1 + Math.floor(i / 41)).padStart(2, '0')},${(net / 100).toFixed(2)},${(tax / 100).toFixed(2)},${((net + tax) / 100).toFixed(2)},${i % 41 ? '0.00' : (net / 200).toFixed(2)}`; })].join('\n')}\n`;
const make = async (p, n, rows, prompt, purpose, result, decided, options) => {
  p.put('exports/invoices.csv', invoices(rows)); p.put('code/billing/report.mjs', '// made up\n');
  const step = `node report.mjs ~/exports/invoices.csv --month 2026-11 ${options}`;
  claude(p, n, { cwd: p.at('code', 'billing'), title: 'Monthly revenue', recap: result, typed: [prompt], at: new Date(Date.now() - 36e5).toISOString(), tools: [['Bash', { command: step.replace('~', p.home) }]] });
  ok(await p.run(['make', '--title', 'Monthly revenue', '--purpose', purpose, '--result', result, '--prompt', prompt, ...decided.flatMap((d) => ['--decided', d]), '--step', step, '--with', '~/exports/invoices.csv', '--yes'], { cwd: p.at('code', 'billing') }));
};
await make(ada, 21, 1204, 'What did we take in November? The board wants the number that is on the invoices.', 'The revenue for the board, with tax', 'November 2026: $482,310.45, from 1,204 invoices', ['With tax, as the customer sees it', 'Refunds stay out of it'], '--tax with --refunds keep');
await make(ben, 22, 1198, 'Revenue of November for the tax office, please', 'The revenue for the tax office, without tax and minus refunds', 'November 2026: $431,905.20, from 1,198 invoices', ['Without tax', 'Refunds are taken off in the month they were paid back'], '--tax without --refunds minus');

// ── what each of them sees, and what the server has
// The list Server of that person, in a process of its own as in the panel: its rows, the page beside each, and what ↩ types
const panel = (p, { q = '', act = '' } = {}) => new Promise((done, not) => execFile(process.execPath, ['--input-type=module', '-e', `
  const { sharing } = await import(${JSON.stringify(lib('sharing.mjs'))}), app = await import(${JSON.stringify(lib('app.mjs'))}), pages = {}; let ran, link;
  const s = sharing({ put: (id, b) => (pages[id] = b), changed() {}, start: (...w) => (ran = w), startIn: (_, ...w) => (ran = w), enter: (key) => (ran = ['use', key]), copy: (t) => (link = t, true) });
  if (app.account.me) { await app.account.news({ quiet: true }).catch(() => {}); app.refresh(); }
  await s.look(); ${act ? `await s.act(${JSON.stringify(act)});` : ''}
  const { rows, note } = await s.rows(${JSON.stringify(q)});
  for (const r of rows) { ran = null; await s.show(r.id); await s.go(r.id).catch(() => {}); r.words = ran; r.page = pages[r.id]; }
  process.stdout.write(JSON.stringify({ link, rows, note }), () => process.exit());`],
{ env: p.env, cwd: p.home, maxBuffer: 1 << 24 }, (e, out, err) => (e ? not(new Error(err)) : done(JSON.parse(out)))));
// The list Inbox of that person, in the same way
const inbox = (p) => new Promise((done, not) => execFile(process.execPath, ['--input-type=module', '-e', `
  const { framesList } = await import(${JSON.stringify(lib('list.mjs'))}), app = await import(${JSON.stringify(lib('app.mjs'))});
  await app.account.news({ quiet: true }); app.refresh();
  const list = framesList({ emit() {}, changed() {}, front: () => ({}), run() {}, open: () => null, goTo() {}, inbox: true });
  process.stdout.write(JSON.stringify({ asks: 'What was it about?', ...list.inbox('') }), () => process.exit());`],
{ env: p.env, cwd: p.home, maxBuffer: 1 << 24 }, (e, out, err) => (e ? not(new Error(err)) : done(JSON.parse(out)))));
const disk = (dir) => readdirSync(dir, { recursive: true }).map((f) => path.join(dir, f)).filter((f) => statSync(f).isFile()).map((f) => { const b = readFileSync(f), n = b.indexOf(10) + 1; return { key: path.relative(dir, f).replaceAll('\\', '/').replace(/(^|\/)_/g, '$1'), size: b.length - n, bytes: b.subarray(n) }; });
const much = (n) => (n < 1024 ? `${n} bytes` : `${Math.round(n / 1024)} KB`), part = (b) => Buffer.from(b).toString('base64').slice(0, 220);
// What whoever runs the server can read of it, and a piece of what nobody there can
function has(dir) {
  const all = disk(dir), of = (k) => all.filter((x) => x.key.startsWith(`${k}/`)), json = (x) => JSON.parse(x.bytes);
  return [
    ...of('user').map((x) => ({ id: x.key, what: `An account, ${x.key.split('/')[1]}`, note: 'its keys, locked with a passphrase', locked: json(x).sealed.slice(0, 220) })),
    ...of('invite').map((x) => ({ id: x.key, what: 'An invitation', note: 'a fingerprint of it, for 7 days', locked: x.key.split('/').pop() })),
    ...of('letter').map((x) => ({ id: x.key, what: `A letter from ${json(x).from} to ${x.key.split('/')[1]}`, note: `${much(x.size)}, until it is fetched`, locked: json(x).body.slice(0, 220) })),
    ...of('frames').flatMap((x) => Object.values(json(x).versions).map((v) => ({ id: x.key, what: `${x.key.split('/')[1]} shares with ${Object.keys(v.with).filter((n) => n !== x.key.split('/')[1]).join(', ')}`, note: much(v.size), locked: part(all.find((y) => y.key === v.blob).bytes.subarray(0, 200)) }))),
  ];
}

// ── the steps
const shop = createServer((q, r) => { r.writeHead(q.headers.authorization ? 200 : 401, { 'content-type': 'application/json' }); r.end(JSON.stringify({ order: 7, paid: '2026-11-04', total: 129.9 })); });
await new Promise((done) => shop.listen(0, '127.0.0.1', done));
const at = `127.0.0.1:${shop.address().port}`, steps = [], before = await panel(ada), net = await keeper(ben);
const named = (x) => (x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, /^(title|name)$/.test(k) && typeof v === 'string' ? v.replace('https://api.example.com', 'api.example.com') : Array.isArray(v) ? v.map((y) => (typeof y === 'string' ? y : named(y))) : named(v)])) : x); // as the app names an address with https
const plain = (x) => x.map((y) => named(JSON.parse(JSON.stringify(y).replaceAll(`http://${at}`, 'https://api.example.com').replaceAll(at, 'api.example.com').replaceAll(new URL(net.url).host, '192.168.1.20:4620'))));
const step = (name, says, b, a, more = {}) => steps.push({ name, says, ben: b, ada: a, disk: has(net.dir), ...more });
const token = () => JSON.parse(readFileSync(ada.at('.config', 'fiindz', 'frames', 'account.json'), 'utf8')).token;
const passes = async (id, ask) => Buffer.from(await (await fetch(`${net.url}/v1/data/${id}`, { headers: { authorization: `Bearer ${token()}`, ...(ask && { 'x-ask': ask }) } })).arrayBuffer()); // what goes over the line

ok(await ben.run(['join', net.first, '--name', 'ben']));
step('Start', 'Ben starts a server on his computer, with one command. It keeps its things in one folder.', { ...(await panel(ben)), on: 'server' }, { ...before, on: 'server' });
const invited = await panel(ben, { act: 'invite' });
step('Invite', 'He copies a link for one person. Ada pastes it into the search of her panel.', { ...invited, on: 'invite' }, { ...(await panel(ada, { q: invited.link })), on: 'invitation', q: `${invited.link.slice(0, 40)}…` });
ok(await ada.run(['join', invited.link, '--name', 'ada']));
step('Join', 'The link proves to each of them which key is that of the other, so nobody compares anything.', { ...(await panel(ben)), on: 'person-ada' }, { ...(await panel(ada)), on: 'person-ben' });
ok(await ada.run(['share', 'monthly-revenue', 'ben', '--yes'])); ok(await ben.run(['list']));
step('Share', 'Ada shares how she got to her number. It is locked on her computer, for Ben. The server sees who, for whom, and how big.', { ...(await panel(ben)), on: 'shared-' }, { ...(await panel(ada)), on: 'shared-' });
step('Compare', 'His number is another one. The computer of Ben says why, and the server hears nothing of it.', { compare: true }, steps.at(-1).ada, { quiet: true });
ok(await ben.run(['data', 'share', '~/exports/invoices.csv', 'ada', '--yes']));
{
  const b = await panel(ben), a = await panel(ada), id = b.rows.find((r) => r.id.startsWith('lent-')).id.slice(5), bytes = await passes(id);
  step('Read a file', 'Ada reads the export of Ben where it is, as it is now. She cannot change it, and the server keeps no copy.', { ...b, on: 'lent-' }, { ...a, on: 'given-' }, { through: { what: 'invoices.csv goes through, for ada', note: `${much(bytes.length)}, only to read, not kept`, locked: part(bytes.subarray(600, 800)) } });
}
{
  const m = await inside(ada), sent = await m.call('feedback', { about: 'ben/invoices.csv', worked: 'partly', summary: 'Six invoices are missing, so your number is too low.', used_for: ['Revenue of November for the board'], problems: ['The file has 1,198 invoices, and mine has 1,204'], needs: ['Export it again: it was made before the last six were booked'] });
  await m.end(); if (sent.bad || sent.error) throw new Error(sent.text || JSON.stringify(sent.error));
  const lies = has(net.dir), a = await inbox(ada), b = await inbox(ben); // what lies there before it is fetched
  step('Feedback', 'The Claude of Ada writes how it went, and she says yes to it. The panel of Ben tells him, and his Claude can answer.', { ...b, on: b.rows[0].id }, { ...a, on: a.rows[0].id }, { disk: lies });
}
for (const [name, host] of [['SHOP_TOKEN', at], ['BILLING_KEY', 'billing.example.com']]) ok(await ben.run(['env', 'add', name, host], { env: { FIINDZ_KEY: `made-up-${name}` } }));
ok(await ben.run(['env', 'grant', `http://${at}/v1/orders/*`, 'ada', '--yes'])); ok(await ada.run(['data', 'get', `ben/${at}/v1/orders/7`]));
step('Use a key', 'The server asks a source in the cloud with a key of Ben. Ada gets the answer for what was granted, and never the key.', { ...(await panel(ben)), on: 'key-SHOP' }, { ...(await panel(ada)), on: 'granted' }, { through: { what: 'api.example.com answers, for ada', note: 'asked with SHOP_TOKEN, which stays here', locked: '' } });
const list = plain(steps.at(-1).ben.rows), note = steps.at(-1).ben.note;
ok(await ada.run(['unshare', 'monthly-revenue', '--yes'])); ok(await ben.run(['env', 'revoke', `http://${at}/v1/orders/*`])); ok(await ben.run(['list']));
step('Take back', 'Each of them takes back what is theirs. What was opened stays opened, and nothing more comes.', { ...(await panel(ben)), on: 'shared-' }, { ...(await panel(ada)), on: 'closed-SHOP' });
await net.stop(); shop.close();

// ── the file: of a row only what is on the screen
const small = ({ rows, on, q, compare, asks }) => compare ? { compare } : { ...(q && { q }), ...(asks && { asks }), on: Math.max(0, rows.findIndex((r) => (on === 'granted' ? r.folder === 'granted' : r.id.startsWith(on)))), rows: rows.map((r) => ({ id: r.id, title: r.title, folder: r.folder, when: r.used, now: r.now, does: r.does })) };
const out = plain(steps.map((s) => ({ ...s, ben: small(s.ben), ada: small(s.ada) })));
writeFileSync(new URL('../../site/server.js', import.meta.url), `// written by brand/tour/server.mjs: two people and their server after each step, from the real program. In use on the page and in the demo\nconst SHARED = ${JSON.stringify(out, null, 1)};\nconst SERVER = ${JSON.stringify(list.map((r) => ({ id: r.id, title: r.title, folder: r.folder, when: r.used, now: r.now, does: r.does, blocked: r.blocked, words: r.words, page: r.page, note: '', about: '', did: [] })), null, 1)};\nconst SERVER_NOTE = ${JSON.stringify(note)};\n`);
for (const s of out) { console.log(`\n${s.name}: ${s.says}`); for (const p of ['ben', 'ada']) if (s[p].rows) console.log(` ${p}\n${s[p].rows.map((r, i) => `  ${i === s[p].on ? '>' : ' '} ${r.title} | ${r.folder} | ${r.when} | ${r.now} | ${r.does}`).join('\n')}`); console.log(` disk\n${[...s.disk, s.through].filter(Boolean).map((d) => `    ${d.what} | ${d.note} | ${d.locked.slice(0, 40)}`).join('\n')}`); }
process.exit();
