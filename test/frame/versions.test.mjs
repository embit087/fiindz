// What is in a new version of a frame: everything of the one before, what is new, and nothing that the person took out. Also when two windows
// make one at the same time.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readdirSync, rmSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { after, before, test } from 'node:test';
import { between } from '../../lib/frame/compare.mjs';
import { inOrder } from '../../lib/frame/make.mjs';
import { claude, decisions, endAll, inside, keeper, mine, office, PASS, person } from './made-up/world.mjs';

let ai, ada, ben, o, net;
const ok = (r) => {
    assert.equal(r.code, 0, r.err + r.out);
    return r.out;
  },
  at = () => ({ cwd: o.dirs.ada }),
  show = async (name, ...more) => JSON.parse(ok(await ada.run(['show', name, '--json', ...more], at()))),
  make = async (...a) => ok(await ada.run(['make', ...a], at())),
  // a session in Ada's shop. n: its number, what: the commands that ran
  session = (n, title, typed, what = [], more = {}) =>
    claude(ada, n, {
      cwd: o.dirs.ada,
      commit: o.commit,
      title,
      recap: `${title} is done.`,
      typed,
      tools: what.map((command) => ['Bash', { command: `cd ${o.dirs.ada} && ${command}` }]),
      at: `2026-12-18T10:00:${String(n % 60).padStart(2, '0')}.000Z`,
      ...more,
    });
const LIB = new URL('../../lib/frame/app.mjs', import.meta.url).href;
// another window of Ada: a program of its own. line(): the next line it says
function open(code, ...args) {
  ada.put('window.mjs', code);
  const c = mine(
      spawn(process.execPath, [ada.at('window.mjs'), LIB, ...args], { cwd: o.dirs.ada, env: ada.env, stdio: ['pipe', 'pipe', 'inherit'] }),
    ),
    lines = createInterface({ input: c.stdout })[Symbol.asyncIterator]();
  return { line: async () => (await lines.next()).value, go: () => c.stdin.write('go\n'), ended: once(c, 'exit') };
}
before(async () => {
  ai = await decisions();
  ada = person('ada', { OPENAI_BASE_URL: ai.url, OPENAI_API_KEY: 'made-up', FIINDZ_PASSPHRASE: PASS.ada });
  ben = person('ben', { FIINDZ_PASSPHRASE: PASS.ben });
  o = office(ada, ben);
  ada.config({ ai: true, aiFrames: true });
  for (const f of ['fetch.mjs', 'clean.mjs', 'send.mjs']) ada.put(`code/shop/${f}`, '');
});
after(async () => {
  endAll();
  ai.close();
  await net?.stop();
});

test('what the person took out stays out, whatever session the next version is of', async () => {
  const boss = 'The boss must never hear that we only count what Miller paid',
    a = session(21, 'Revenue again', ['What was the revenue?', 'Always without tax', boss]),
    b = session(22, 'Revenue by day', ['Show the revenue of each day', 'Revenue counts on the day it was paid']),
    decided = async () => (await show('revenue')).decided;
  await make(a, '--new', '--title', 'Revenue', '--purpose', 'The revenue');
  assert.ok((await decided()).includes(boss));
  assert.match(await make(a, '--frame', 'revenue', '--not', 'The boss'), /Not in it any more: The boss must never/);
  for (const s of [a, b, a]) {
    await make(s, '--frame', 'revenue', '--purpose', `The revenue, as in ${s.slice(-2)}`);
    assert.ok(!(await decided()).includes(boss), s);
  }
  assert.deepEqual((await decided()).toSorted(), ['Always without tax', 'Revenue counts on the day it was paid']);
  await make(b, '--frame', 'revenue', '--decided', `${boss.toUpperCase()}.`);
  assert.equal((await decided()).length, 3, 'who names it wants it');
});
test('their agent cannot bring back what the person took out, and says how the person does', async () => {
  const [one, boss] = ['Revenue is always without tax', "The boss mustn't hear that we leave Miller out"],
    s = session(28, 'By Claude', ['Do it']),
    c = await inside(ada, { cwd: o.dirs.ada, session: s }),
    say = async (decided) => {
      const r = await c.call('make_frame', { purpose: 'tax office revenue', title: 'By Claude', decided });
      assert.ok(!r.bad && !r.error, r.text);
      return r.text;
    };
  await say([one, boss]);
  await make(s, '--frame', 'by-claude', '--not', 'The boss');
  const t = await say([one, boss, 'Round to cents']);
  assert.deepEqual((await show('by-claude')).decided, [one, 'Round to cents']);
  const [, typed] = /stays out: The boss [^\n]*in a terminal: fiindz frame ([^\n]+)/.exec(t) || [];
  assert.ok(typed, t);
  // what it says to type, word by word, does bring it back. An apostrophe is '' in PowerShell and '\'' elsewhere
  const apostrophe = process.platform === 'win32' ? "''" : "'\\''",
    words = typed.replaceAll(apostrophe, '\0').match(/'[^']*'|[^\s']+/g);
  ok(
    await ada.run(
      words.map((w) => w.replaceAll("'", '').replaceAll('\0', "'")),
      at(),
    ),
  );
  assert.ok((await show('by-claude')).decided.includes(boss));
  assert.doesNotMatch(await say([one, boss]), /stays out/);
  await c.end();
});
test('a result that somebody wrote stays, and the recap of a session does not take its place', async () => {
  const s = session(23, 'November', ['Make the report'], [], { recap: 'The last test run took 14.5 seconds.' });
  await make(s, '--new', '--title', 'Written', '--purpose', 'The revenue', '--result', '29606.34 EUR');
  await make(s, '--frame', 'written', '--decided', 'Round to cents');
  assert.equal((await show('written')).result, '29606.34 EUR');
  assert.match(await make(s, '--frame', 'written', '--result', '29606.35 EUR'), /Not in it any more: the result before \("29606\.34 EUR"\)/);
  // a recap is replaced by the next one, because nobody has written it
  await make(s, '--new', '--title', 'By itself', '--purpose', 'The revenue');
  assert.equal((await show('by-itself')).result, 'The last test run took 14.5 seconds.');
  await make(session(24, 'December', ['Once more'], [], { recap: 'It took 9.5 seconds.' }), '--frame', 'by-itself');
  assert.equal((await show('by-itself')).result, 'It took 9.5 seconds.');
});
test('one more sentence for a frame: of the session it was made of, and also when that one is gone', async () => {
  const s = session(25, 'Fetch them', ['Fetch the orders'], ['node fetch.mjs --shop 7'], { at: '2026-12-10T10:00:00.000Z' });
  await make(s, '--new', '--title', 'An old one', '--purpose', 'The orders');
  session(26, 'Something else', ['Something else'], ['node send.mjs'], { at: '2026-12-19T23:00:00.000Z' });
  const was = await show('an-old-one');
  assert.match(await make('--frame', 'an-old-one', '--decided', 'Only shop 7'), /version 2, of "Fetch them"/);
  const two = await show('an-old-one');
  assert.deepEqual([two.decided, two.steps, two.sessions, two.setup], [['Only shop 7'], was.steps, was.sessions, was.setup]);
  rmSync(ada.at('.claude', 'projects', o.dirs.ada.replace(/[^A-Za-z0-9]/g, '-'), `${s}.jsonl`));
  assert.match(await make('--frame', 'an-old-one', '--decided', 'And shop 8'), /^an-old-one, version 3$/m, 'no session is named');
  const three = await show('an-old-one');
  assert.deepEqual(three.decided.toSorted(), ['And shop 8', 'Only shop 7']);
  assert.deepEqual([three.steps, three.purpose, three.setup, three.sources], [two.steps, two.purpose, two.setup, two.sources]);
});
test('what is said stays as it is said: every step whole, and two sentences that are not about the same thing', async () => {
  const s = session(27, 'By hand', ['Do it'], ['node report.mjs ~/exports/orders.csv --month 2026-10']),
    said = [
      'npm run fetch && node totals.mjs orders.json',
      'node fetch.mjs --out /tmp/x.json; node totals.mjs /tmp/x.json',
      'TZ=UTC node report.mjs ~/exports/orders.csv --month 2026-10',
      './fetch.sh | node totals.mjs',
      'git pull',
      "python3 - <<'EOT'\nprint(1)\n\nprint(2)\nEOT",
      'python3 manage.py load_orders',
      'python3 manage.py revenue',
      'node report.mjs ~/exports/orders.csv --month 2026-11',
      'node report.mjs ~/exports/orders.csv --month 2026-12',
    ],
    two = ['Refunds are counted', 'Refunds of a marketplace are counted the month after'];
  await make(s, '--new', '--title', 'Said', '--purpose', 'x', ...said.flatMap((x) => ['--step', x]), ...two.flatMap((x) => ['--decided', x]));
  assert.deepEqual((await show('said')).steps, said);
  await make('--frame', 'said', '--decided', 'Round to cents');
  const f = await show('said');
  assert.deepEqual([f.steps, f.decided.toSorted()], [said, [...two, 'Round to cents'].toSorted()]);
});
test('the steps keep their order over three sessions', async () => {
  const ran = [
    session(31, 'Fetch the orders', ['Fetch the orders'], ['node fetch.mjs --shop 7']),
    session(32, 'Clean them', ['Clean them'], ['node clean.mjs orders.json']),
    session(33, 'The report', ['The report'], ['node report.mjs orders.json --tax without']),
  ];
  await make(ran[0], '--new', '--title', 'Three', '--purpose', 'orders', '--step', 'node fetch.mjs --shop 7');
  await make(ran[1], '--frame', 'three', '--step', 'node clean.mjs orders.json');
  await make(ran[2], '--frame', 'three', '--step', 'node report.mjs orders.json --tax without');
  assert.deepEqual((await show('three')).steps, [
    'node fetch.mjs --shop 7',
    'node clean.mjs orders.json',
    'node report.mjs orders.json --tax without',
  ]);
  const texts = (...a) => inOrder(...a).flatMap((x) => (x.on ? [x.text] : [])),
    r = (text, sure = true) => ({ text, sure });
  assert.deepEqual(texts(['a 1', 'c 1'], [r('b 1'), r('c 1')], []), ['a 1', 'b 1', 'c 1'], 'what ran before a step comes before it');
  assert.deepEqual(texts(['node a.mjs 1', 'node b.mjs'], [r('node a.mjs 2')], []), ['node a.mjs 2', 'node b.mjs'], 'a newer call in its place');
  assert.deepEqual(texts(['node a.mjs 1', 'node a.mjs 2'], [r('node a.mjs 3')], []), ['node a.mjs 1', 'node a.mjs 2', 'node a.mjs 3']);
  assert.deepEqual(texts([], [r('b', false), r('c', false)], ['a', 'b', 'c', 'd']), ['a', 'b', 'c', 'd'], 'said steps as they are said');
});
test('what the version before had and this session did not use is in it, too', async () => {
  const tools = [
      ['Skill', { skill: 'money' }],
      ['mcp__prices__lookup', {}],
      ['Bash', { command: `cd ${o.dirs.ada} && npm test` }],
    ],
    a = session(41, 'Prices', ['Make the price list', 'Prices must be without tax'], [], { tools }),
    b = session(42, 'Prices again', ['Once more', 'Round always to cents']);
  await make(a, '--new', '--title', 'Prices', '--purpose', 'The price list', '--with', 'prices');
  const one = await show('prices');
  assert.deepEqual([one.checks, one.sources.map((s) => s.name), one.setup.skills.map((s) => s.name)], [['npm test'], ['prices'], ['money']]);
  await make(b, '--frame', 'prices');
  const two = await show('prices');
  assert.deepEqual([two.checks, two.sources, two.setup.skills], [one.checks, one.sources, one.setup.skills]);
  assert.deepEqual(two.decided.toSorted(), ['Prices must be without tax', 'Round always to cents']);
});
test('a long frame is whole, and one that is too long says so before anything is kept', async () => {
  const s = session(43, 'Big', ['Make it big']),
    many = (n, f) => Array.from({ length: n }, (_, i) => f(i + 1));
  for (const part of [1, 2, 3, 4]) {
    await make(
      s,
      ...(part === 1 ? ['--new', '--title', 'Big', '--purpose', 'x'] : ['--frame', 'big']),
      ...many(12, (i) => ['--step', `node part${part}-${i}.mjs`]).flat(),
      ...many(22, (i) => ['--decided', `Rule ${part}.${i}: region ${'ABCD'[part - 1]}${i} is counted from week ${part * 7 + i}`]).flat(),
    );
  }
  const f = await show('big');
  assert.deepEqual([f.steps.length, f.decided.length], [48, 88]);
  assert.deepEqual(
    f.steps,
    [1, 2, 3, 4].flatMap((p) => many(12, (i) => `node part${p}-${i}.mjs`)),
  );
  for (const [a, re] of [
    [['--result', 'x '.repeat(5000)], /the result has 9,999 characters, and a frame holds 8,000\. Leave something out, or make a second frame/],
    [['--decided', 'y'.repeat(2500)], /one of the decisions \("y+…"\) has 2,500 characters, and a frame holds 2,000/],
    [many(60, (i) => ['--step', `node more-${i}.mjs`]).flat(), /there are 108 steps, and a frame holds 100/],
  ]) {
    const r = await ada.run(['make', s, '--frame', 'big', ...a], at());
    assert.ok(r.code && re.test(r.err), r.err);
  }
  assert.equal((await show('big')).version, 4);
});
test('four windows make a version at the same time: each is there, and the last one has all of it', async () => {
  const s = session(44, 'At once', ['Do it']),
    said = ['Round to cents', 'A week begins on Monday', 'Vouchers are no revenue', 'Deposits are no revenue'];
  await make(s, '--new', '--title', 'At once', '--purpose', 'x');
  const out = await Promise.all(said.map((x) => make(s, '--frame', 'at-once', '--decided', x)));
  assert.deepEqual(out.map((t) => +/version (\d)/.exec(t)[1]).toSorted(), [2, 3, 4, 5]);
  const all = await Promise.all([2, 3, 4, 5].map((v) => show('at-once', '--version', String(v))));
  assert.deepEqual(
    all.map((f) => f.decided.length),
    [1, 2, 3, 4],
    'none of them has lost what another one has put in',
  );
  assert.deepEqual(all.at(-1).decided.toSorted(), said.toSorted());
});
test('a version comes while the form is open: what is new in both is in it, and what was taken out in one of them is not', async () => {
  const s = session(45, 'The form', ['Do it']);
  await make(
    s,
    '--new',
    '--title',
    'The form',
    '--purpose',
    'x',
    '--result',
    'one',
    '--decided',
    'Always without tax',
    '--decided',
    'Round to cents',
  );
  const w = open(
    `import { once } from 'node:events';
const app = await import(process.argv[2]),
  o = { which: process.argv[3], into: 'the-form', said: { decided: ['Vouchers are no revenue'], steps: ['node a.mjs'], not: ['Round to cents'] } },
  { row, t } = await app.chosen(o),
  d = await app.makeDraft([row], t, o);
console.log('the person reads it');
await once(process.stdin, 'data');
const r = app.keepDraft(d);
console.log(JSON.stringify({ version: r.version, late: r.late, gone: r.gone, said: app.meanwhile(r) }));
process.exit();`,
    s,
  );
  assert.equal(await w.line(), 'the person reads it');
  await make(s, '--frame', 'the-form', '--not', 'Always without tax', '--decided', 'A week begins on Monday', '--result', 'two');
  w.go();
  const made = JSON.parse(await w.line()),
    f = await show('the-form');
  assert.deepEqual([made.version, made.late, f.version], [3, 2, 3]);
  assert.match(made.said, /^Version 2 came while this one was made/);
  assert.deepEqual([f.decided.toSorted(), f.steps, f.result], [['A week begins on Monday', 'Vouchers are no revenue'], ['node a.mjs'], 'two']);
  assert.deepEqual(made.gone.toSorted(), ['Always without tax', 'Round to cents', 'the result before ("one")']);
  await make(s, '--frame', 'the-form', '--purpose', 'z');
  assert.equal((await show('the-form')).decided.length, 2, 'and both stay out');
});
test('two windows have the same inbox open, and no letter is lost', async () => {
  net = await keeper(ada);
  ok(await ada.run(['join', net.first, '--name', 'ada']));
  ok(await ben.run(['join', ok(await ada.run(['invite'])).split('\n')[0], '--name', 'ben']));
  ok(await ada.run(['inbox']));
  const send = async (t) => ok(await ben.run(['send', 'ada', t]));
  await send('one');
  const w = open(`import { once } from 'node:events';
const { account } = await import(process.argv[2]);
await account.news({ quiet: true }); // it knows the inbox as it is now
console.log('open');
await once(process.stdin, 'data');
await account.news({ quiet: true }); // and has something to write into it
console.log(account.inbox.letters.length);
process.exit();`);
  assert.equal(await w.line(), 'open');
  await send('two');
  ok(await ada.run(['inbox'])); // the other window fetches it, and the server has it no more
  await send('three');
  w.go();
  assert.equal(await w.line(), '3');
  const { letters } = JSON.parse(ok(await ada.run(['inbox', '--json'])));
  assert.deepEqual(letters.map((l) => l.text).toSorted(), ['one', 'three', 'two']);
});
test('a lock that a program has left behind holds nobody up, and no file of it stays', async () => {
  const kept = ada.at('.config', 'fiindz', 'frames');
  ada.put('.config/fiindz/frames/kept.lock', '999999999');
  await make('--frame', 'written', '--decided', 'A week begins on Monday');
  assert.deepEqual(
    readdirSync(kept, { recursive: true }).filter((f) => /\.lock$|\.\d+\.tmp$/.test(f)),
    [],
  );
});
test('why two results: the words a program is called with count, too', async () => {
  const side = (who, steps, sources = []) => ({
      who,
      data: () => [],
      frame: { decided: [], steps, sources, unnamed: 0, result: '', setup: { agent: 'Claude Code', rules: [], skills: [], code: null } },
    }),
    file = (name, c) => ({ kind: 'file', name, hash: c.repeat(64), size: 10, rows: 1 }),
    of = async (a, b, x, y) =>
      (await between(side('yours', a, x), side('ada', b, y))).rows.filter((r) => r.what === 'step').map((r) => `${r.can} ${r.name}: ${r.note}`);
  const same = 'no node report.mjs: called the same way';
  for (const [a, b, said, x, y] of [
    [['npm run fetch'], ['npm run draft'], ['yes npm run fetch: only in yours', "yes npm run draft: only in ada's"]],
    [['node report.mjs october.csv'], ['node report.mjs november.csv'], ['yes node report.mjs: october.csv / november.csv']],
    [['node report.mjs october.csv --tax with'], ['node ./report.mjs "october.csv" --tax=with'], [same]],
    [['node report.mjs a.csv --tax'], ['node report.mjs a.csv'], ['yes node report.mjs: --tax given / not given']],
    [['MONTH=10 node report.mjs a.csv'], ['export MONTH=11 && node report.mjs a.csv'], ['yes node report.mjs: MONTH 10 / 11']],
    [['MONTH=11 timeout 60 node report.mjs a.csv'], ["export MONTH='11' && node report.mjs a.csv"], [same]],
    [['node report.mjs -e A=1 -e B=2'], ['node report.mjs -e A=3 -e B=2'], ['yes node report.mjs: -e A=1 B=2 / A=3 B=2']],
    [
      ['node report.mjs x', 'node report.mjs y'],
      ['node report.mjs y', 'node report.mjs x'],
      [same, same],
    ],
    [['cd a && node report.mjs'], ['cd b && node report.mjs'], ['yes node report.mjs: cd a / b']],
    [
      ['node report.mjs ~/exports/o.csv'],
      ['node report.mjs ~/data/2026.csv'],
      [same],
      [file('~/exports/o.csv', 'a')],
      [file('~/data/2026.csv', 'a')],
    ],
  ])
    assert.deepEqual(await of(a, b, x, y), said, `${a} | ${b}`);
});
