// node brand/tour/frames.mjs → site/frames.js: the frames of the demo and of the recording. The people, their invoices and their
// numbers are made up. What stands beside the list is what fiindz itself makes of such a frame, so the demo says what the app says.
import { writeFileSync } from 'node:fs';
import { asWords } from '../../lib/frame/feedback.mjs';
import { headOf, talkBlocks, talks } from '../../lib/frame/inbox.mjs';
import { blocksOf, compared } from '../../lib/frame/show.mjs';
import { much, print } from '../../lib/frame/sources.mjs';

// ── the data: two exports of the same invoices, and the second one is six invoices older
const table = (head, n, row) => Buffer.from([head, ...Array.from({ length: n }, (_, i) => row(i))].join('\n') + '\n');
const invoices = (n) => table('invoice,customer,paid,net,tax,total,refunded', n, (i) => { const net = 4000 + ((i * 7919) % 61000), tax = Math.round(net * 0.1); return `INV-${20461 + i},C-${1000 + ((i * 37) % 640)},2026-11-${String(1 + Math.floor(i / 41)).padStart(2, '0')},${(net / 100).toFixed(2)},${(tax / 100).toFixed(2)},${((net + tax) / 100).toFixed(2)},${i % 41 ? '0.00' : (net / 200).toFixed(2)}`; });
const file = (name, bytes, more = {}) => ({ kind: 'file', name, ...print(bytes, name), bytes, carried: true, ...more });

// ── the frames
const CODE = { billing: { repo: 'github.com/acme/billing', commit: '75f5138c', folder: 'billing' }, shop: { repo: 'github.com/acme/shop', commit: 'a14be902', folder: 'shop' }, web: { repo: 'github.com/acme/web', commit: '3d0f77c1', folder: 'web' } };
const frame = (code, effort, f) => ({ checks: [], rules: [], sessions: [], version: 1, ...f, setup: { agent: 'Claude Code', version: '2.1.353', model: 'claude-opus-5-5', effort, code: CODE[code], rules: f.rules || [], skills: [] } });
const ada = frame('billing', 'high', {
  title: 'Monthly revenue', purpose: 'The revenue for the board: everything that was paid in the month, with tax',
  result: 'November 2026: $482,310.45, from 1,204 invoices', prompt: 'What did we take in November? The board wants the number that is on the invoices.',
  decided: ['An invoice counts on the day it was paid', 'With tax, as the customer sees it', 'Refunds stay out of it'],
  steps: ['node report.mjs ~/exports/invoices.csv --month 2026-11 --tax with --refunds keep'], sources: [file('~/exports/invoices.csv', invoices(1204))],
});
const mine = frame('billing', 'high', {
  title: 'Monthly revenue', purpose: 'The revenue for the tax office: what was paid, without tax and minus refunds', version: 2,
  result: 'November 2026: $431,905.20, from 1,198 invoices', prompt: 'Revenue of November for the tax office, please',
  decided: ['An invoice counts on the day it was paid', 'Without tax', 'Refunds are taken off in the month they were paid back'],
  steps: ['node report.mjs ~/exports/invoices.csv --month 2026-11 --tax without --refunds minus'], sources: [file('~/exports/invoices.csv', invoices(1198))],
});
const ben = frame('web', 'medium', {
  title: 'Slowest pages', purpose: 'Which pages to make faster first, by what visitors waited', result: 'Search results: 2.9 s for one visitor in twenty', prompt: 'Which five pages are slow for real people, and how slow?',
  decided: ['The 95th percentile counts, not the average', 'Pages with under 200 visits a week stay out', 'Our own office is not a visitor'],
  steps: ['node scripts/speed.mjs ~/exports/visits.csv --week 50 --percentile 95 --least 200'], sources: [file('~/exports/visits.csv', table('page,at,ms,country', 8412, (i) => `/p/${(i * 31) % 190},2026-12-${String(7 + (i % 7)).padStart(2, '0')},${180 + ((i * 977) % 3100)},${['DE', 'FR', 'US', 'JP'][i % 4]}`))],
});
const retries = frame('shop', 'high', {
  title: 'Second attempts', purpose: 'For the bank: how often a second attempt at a card works', result: '61% of 212 second attempts went through in October', prompt: 'How many of the second attempts worked?',
  decided: ['Only attempts within 24 hours of the first', 'A new card is a first attempt'], steps: ['node scripts/retries.mjs ~/exports/attempts.csv --month 2026-10 --within 24h'],
  sources: [file('~/exports/attempts.csv', table('attempt,order,at,result', 3960, (i) => `A-${i},O-${Math.floor(i / 2)},2026-10-${String(1 + (i % 31)).padStart(2, '0')},${i % 18 ? 'paid' : 'declined'}`))],
});

// ── what is different on the computer of the visitor, and their own sessions
const item = (what, name, state, note = '', fix = '') => ({ what, name, state, note, fix });
const agent = (f) => [item('agent', `${f.setup.agent} ${f.setup.version}`, 'same'), item('model', `${f.setup.model}, effort ${f.setup.effort}`, 'set', 'set when you start')];
const code = (f, state, note, fix) => item('code', `${f.setup.code.repo} at ${f.setup.code.commit}`, state, note, fix);
const here = (title, id) => ({ sessions: [{ title, id, file: new URL(import.meta.url), at: new Date(Date.now() - 2 * 864e5).toISOString() }] });
const items = { ada: [...agent(ada), code(ada, 'same', 'in ~/code/billing'), item('data', ada.sources[0].name, 'here', `it comes with the frame; yours has ${much(mine.sources[0])}, theirs ${much(ada.sources[0])}`)],
  ben: [...agent(ben), code(ben, 'different', '3 newer commits here, in ~/code/web', `git switch --detach ${ben.setup.code.commit}`), item('data', ben.sources[0].name, 'here', 'it comes with the frame; you have no such file')] };
const right = (l) => `${l.filter((x) => x.state !== 'different' && x.state !== 'missing').length} of ${l.length} the same here`;

// ── the rows, the pages beside them, and the comparisons
// the inbox: what the agent of ada says about a file, and a question with its answer
const letter = (id, minutes, l) => ({ id, by: 'person', seen: true, re: null, frame: null, at: new Date(Date.now() - minutes * 6e4).toISOString(), ...l }), about = { owner: 'me', id: 'f1', version: 2, title: mine.title };
const use = { about: { kind: 'file', name: 'invoices.csv' }, worked: 'partly', said: 'Six invoices are missing, so your number is too low.', did: ['Revenue of November for the board'], wrong: ['The file has 1,198 invoices, and mine has 1,204', 'It ends with INV-21658, and mine with INV-21664'], needs: ['Export it again: it was made before the last six were booked'] };
const letters = [
  letter('l1', 200, { from: 'ada', kind: 'question', frame: about, text: 'Mine is $482,310.45. Why is yours lower? I have to tell the board one number on Thursday.' }),
  letter('l2', 180, { from: 'ben', to: 'ada', kind: 'answer', re: 'l1', frame: about, text: 'Mine is without tax, and refunds are taken off. For the board take yours.' }),
  letter('l3', 4, { from: 'ada', kind: 'feedback', by: 'agent', seen: false, use, text: asWords(use) }),
];
const inbox = talks(letters).map((t) => ({ id: `talk-${t.root.id}`, kind: 'letter', ...headOf(t), when: `${t.fresh ? '4m' : '3h'}`, about: t.letters.map((l) => l.text).join(' '), page: talkBlocks(t), note: `${t.letters.length} letter${t.letters.length > 1 ? 's' : ''}`, does: t.root.kind === 'feedback' ? 'answer with Claude' : '' }));
const rows = [
  { id: 'ada', kind: 'theirs', title: ada.title, folder: 'from ada', when: '12m', now: `new · ${ada.purpose}`, about: 'revenue november money board invoices paid', page: blocksOf(ada, { owner: 'ada', items: items.ada }), note: right(items.ada) },
  { id: 'mine', kind: 'mine', title: mine.title, folder: '~/code/billing', when: '2d', now: `${mine.purpose} · with ada`, about: 'revenue november money tax office invoices paid', page: blocksOf(mine, { here: here('Revenue for the tax office', '4e7a90c2') }), note: 'version 2, 2d old' },
  { id: 'retries', kind: 'mine', title: retries.title, folder: '~/code/shop', when: '5d', now: retries.purpose, about: 'payments card retry declined checkout', page: blocksOf(retries, { here: here('How often a retry works', 'b31d0c55') }), note: 'version 1, 5d old' },
  { id: 'ben', kind: 'theirs', title: ben.title, folder: 'from ben', when: '9d', now: ben.purpose, about: 'speed performance slow p95', page: blocksOf(ben, { owner: 'ben', items: items.ben }), note: right(items.ben) },
];
const all = { ada: [ada, 'ada', 'ada/monthly-revenue'], mine: [mine, null, 'monthly-revenue'], retries: [retries, null, 'second-attempts'], ben: [ben, 'ben', 'ben/slowest-pages'] }, pairs = {};
const side = ([f, owner, name]) => ({ f: { owner, name }, frame: f, here: {}, data: (s) => [{ rel: s.name, bytes: s.bytes }] });
for (const a of Object.keys(all)) for (const b of Object.keys(all)) if (a !== b) {
  const r = await compared(side(all[a]), side(all[b]));
  pairs[`${a} ${b}`] = { title: r.said || 'Two frames side by side', page: [...r.sides.map(([title, result]) => ({ title, lines: [result], kind: 'came' })), ...r.blocks] };
}
writeFileSync(new URL('../../site/frames.js', import.meta.url), `// written by brand/tour/frames.mjs: the sample frames of the demo. Everybody in them is made up.\nconst FRAMES = ${JSON.stringify(rows, null, 1)};\nconst COMPARED = ${JSON.stringify(pairs)};\nconst INBOX = ${JSON.stringify(inbox, null, 1)};\n`);
console.log(`${rows.length} rows, ${inbox.length} conversations, ${Object.keys(pairs).length} comparisons`);
