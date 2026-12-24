// What stands between the panels and the frames: the rows, the page beside them, and what each key starts. This process is Ada, Ben
// types commands, and a server of their own is between them. What would go into a new tab is run here, with a stand-in for Claude Code.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { besidePage } from '../../lib/frame/beside.mjs';
import { decisions, keeper, office, PASS, person } from './made-up/world.mjs';

let ai, ada, ben, net, o, app, list, framesList;
const was = { ...process.env },
  said = [],
  ran = [],
  went = [],
  ok = (r) => {
    assert.equal(r.code, 0, r.err + r.out);
    return r.out;
  };
// What a terminal and the open sessions say. tab: where the person is when the panel is opened
const world = { tab: {}, open: new Map(), changed: 0 };
const pageOf = (m) => readFileSync(path.join(m.dir, 'index.html'), 'utf8'),
  shown = async (id) => {
    said.length = 0;
    await list.show(id);
    return said.filter((m) => m.type === 'page').at(-1);
  },
  news = () => said.filter((m) => m.type === 'news').map((m) => m.count),
  typed = ({ folder, words }, ...more) =>
    new Promise((done) =>
      execFile(words[0], [...words.slice(1), ...more], { cwd: folder, env: ada.env }, (e, out, err) =>
        done({ code: e ? e.code : 0, out: out.trimEnd(), err: err.trimEnd() }),
      ),
    );

before(async () => {
  ai = await decisions();
  const env = (n) => ({ OPENAI_BASE_URL: ai.url, OPENAI_API_KEY: 'made-up', FIINDZ_PASSPHRASE: PASS[n] });
  ada = person('ada', env('ada'));
  ben = person('ben', env('ben'));
  o = office(ada, ben);
  net = await keeper(ada);
  for (const k of Object.keys(process.env)) delete process.env[k];
  Object.assign(process.env, ada.env);
  app = await import('../../lib/frame/app.mjs');
  ({ framesList } = await import('../../lib/frame/list.mjs')); // this process is Ada from here on
  mkdirSync(path.join(app.FILE.beside, '4194300', 'x'), { recursive: true }); // of a panel that was stopped: no process has this number
  list = framesList({
    emit: (m) => said.push(m),
    changed: () => world.changed++,
    front: () => world.tab,
    run: async (folder, words) => ran.push({ folder, words }) > 0,
    open: async (id) => world.open.get(id) || null,
    copy: () => false, // what is copied is in servers.test.mjs
    goTo: async (tty) => tty !== 'closed' && went.push(tty) > 0,
  });
});
after(async () => {
  Object.assign(process.env, was);
  ai.close();
  await net.stop();
});

test('without a frame the list says how one is made, and only a Claude session becomes one', async () => {
  const { note, rows, about } = list.rows('');
  assert.deepEqual([rows, note], [[], 'no frame yet']);
  assert.match(
    about,
    process.platform === 'win32'
      ? /^A frame is how[\s\S]*\nCtrl\+M makes one of the session in this tab/
      : /^A frame is how[\s\S]*\n⌘M makes one of the session in this tab/,
  );
  assert.deepEqual(
    [list.rows('tax').about, list.rows('tax').note],
    [undefined, 'no frame fits that'],
    'that is said to somebody who looks, not to somebody who searches',
  );
  assert.throws(() => list.make(null), /there is no Claude session in this tab/);
  assert.throws(() => list.make({ id: o.ids.ada, folder: o.dirs.ada, linux: true }), /in Linux \(WSL\): type "fiindz frame make" there/);
  assert.equal(ran.length, 0);
  assert.deepEqual(readdirSync(app.FILE.beside), [], 'what a panel left that was stopped is gone');
});

test('in a panel that has the server among the frames, a row leads to it', async () => {
  const its = framesList({ emit: (m) => said.push(m), changed: () => {}, front: () => ({}), run: () => true, open: () => null, goTo: () => true, nested: true });
  const { rows, note, about } = its.rows('');
  assert.deepEqual([rows.map((r) => [r.id, r.kind, r.title, r.list, r.does, r.used]), note, about], [[['sharing', 'server', 'Server', 'server', 'open', '']], 'no frame yet', undefined]);
  for (const k of ['id', 'title', 'folder', 'used', 'now']) assert.equal(typeof rows[0][k], 'string', k);
  said.length = 0;
  await its.show('sharing');
  const page = pageOf(said.filter((m) => m.type === 'page').at(-1));
  assert.match(page, /A frame is how you got to a result[\s\S]*Paste the link into the search/);
  assert.doesNotMatch(page, /the next list, Server/);
  for (const [q, there] of [['serv', true], [' Server ', true], ['server of ben', false], ['tax', false]]) assert.equal(its.rows(q).rows.some((r) => r.id === 'sharing' && r.top), there, q);
  assert.ok(!list.rows('').rows.length, 'an older panel has it as a list of its own');
});

test('a key makes a frame of the session in the tab, in a new tab of its folder', async () => {
  assert.equal(await list.make({ id: o.ids.ada, folder: o.dirs.ada }), true);
  assert.equal(ran.at(-1).folder, o.dirs.ada);
  assert.match(ok(await typed(ran.at(-1))), /^monthly-revenue, version 1, of "Monthly revenue"/);
  const { rows, note } = list.rows('');
  assert.equal(note, '1 frame');
  assert.deepEqual(
    rows.map((r) => [r.kind, r.title, r.mine]),
    [['frame', 'Monthly revenue', true]],
  );
});

test('news: something from others counts until the list was on the screen, and stays new until it is opened', async () => {
  ok(await ada.run(['join', net.first, '--name', 'ada']));
  ok(await ben.run(['join', ok(await ada.run(['invite'])).split('\n')[0], '--name', 'ben']));
  ok(
    await ben.run(
      [
        'make',
        '--title',
        'Monthly revenue',
        '--purpose',
        'For the warehouse <script>alert(1)</script>',
        '--result',
        'Revenue 2026-10: 15152.75 EUR',
        '--decided',
        'Revenue counts on the day the parcel was shipped',
        '--with',
        'orders.csv',
      ],
      { cwd: o.dirs.ben },
    ),
  );
  ok(await ben.run(['share', 'monthly-revenue', 'ada', '--yes']));
  ok(await ben.run(['send', 'ada', 'Why is yours lower?', '--frame', 'monthly-revenue']));
  app.refresh();
  world.changed = 0;
  app.account.inbox.at = '2026-12-01T00:00:00Z'; // the last look at the server is long ago
  said.length = 0;
  await list.news();
  assert.deepEqual([news(), world.changed], [[2], 1]); // a frame and a letter
  assert.equal(said.filter((m) => m.type === 'news').at(-1).server, 1, 'and Ben himself, in the list Server')
  await list.news();
  assert.deepEqual([news(), world.changed], [[2], 1], 'the server is asked once a minute, and nothing is said twice');
  const its = framesList({ emit: () => {}, changed: () => {}, front: () => ({}), run: () => true, open: () => null, goTo: () => true, inbox: true, nested: true }),
    [way, ...others] = its.rows('').rows;
  assert.deepEqual([way.used, way.live, others.map((r) => r.kind)], ['1 new', true, ['frame', 'frame']]);
  assert.match(way.now, /^you are ada on 127\.0\.0\.1:\d+, with 1 person$/);

  const { rows, note } = list.rows('');
  assert.deepEqual(news(), [2, 0]);
  assert.equal(note, '2 frames, 1 new in the inbox');
  assert.deepEqual(
    rows.map((r) => [r.kind, r.title, r.folder, r.mine === true, r.now.startsWith('new · ')]),
    [
      ['letter', 'ben asks', 'about Monthly revenue', false, false],
      ['frame', 'Monthly revenue', 'from ben', false, true],
      ['frame', 'Monthly revenue', path.join('~', 'code', 'shop'), true, false],
    ],
  );
  for (const r of rows) for (const k of ['id', 'title', 'folder', 'used', 'now']) assert.equal(typeof r[k], 'string', `${r.kind} ${k}`);
  ok(await ben.run(['send', 'ada', 'Are you there?']));
  app.account.inbox.at = '2026-12-01T00:00:00Z';
  await list.news();
  assert.deepEqual(news(), [2, 0, 1], 'only what came since');
  assert.equal(list.rows('').note, '2 frames, 2 new in the inbox');
});

test('a search puts what it finds first, and the model is asked when the words do not settle it', async () => {
  assert.deepEqual(
    list
      .rows('warehouse')
      .rows.filter((r) => r.fits)
      .map((r) => r.folder),
    ['from ben'],
  );
  assert.equal(list.asks(), false);
  assert.equal(list.rows('guitar').note, 'no frame fits that');
  ok(await ada.run(['make', '--purpose', 'The monthly revenue for the tax office: what was really paid to us'], { cwd: o.dirs.ada }));
  ada.config({ ai: true });
  list.rows('');
  assert.equal(list.asks(), false, 'it was turned on before there were frames, and frames send more');
  ada.config({ ai: true, aiFrames: true });
  list.rows('');
  assert.equal(list.asks(), true);
  const asked = ai.asked.length,
    r = await list.byMeaning('what do I send to the authority');
  assert.equal(ai.asked.length, asked + 1);
  assert.match(ai.asked.at(-1), /tax office/);
  assert.doesNotMatch(ai.asked.at(-1), /warehouse/, 'what Ben wrote goes to nobody before Ada has read it');
  assert.deepEqual([r.rows[0].mine, r.rows[0].top, r.rows[0].fits, r.rows[1].fits], [true, true, true, false]);
  assert.match(r.note, /^1 of 2 match/);
  const some = ai.asked.length;
  for (const link of [`https://frames.example.com/i#${'a'.repeat(22)}`, 'https://frames.example.com/i#cut-off'])
    assert.equal((await list.byMeaning(link)).rows[0].id, 'invitation');
  assert.equal(ai.asked.length, some, 'whoever has an invitation can use it, so no model gets to see one');
  ai.server.broken = true;
  const none = await list.byMeaning('what do I send to the authority');
  ai.server.broken = false;
  assert.equal(none.note, 'looking for it by its meaning did not work: OpenAI answered HTTP 500');
  assert.deepEqual([none.rows.length, none.rows.filter((x) => x.fits).length], [2, 0], 'the frames are still there');
});

test('the page beside the list: what is in a frame, what is different here, and nothing in it runs or leads away', async () => {
  world.tab = { folder: o.dirs.ada, session: o.ids.ada };
  const { rows } = list.rows(''),
    l = rows.find((r) => r.kind === 'letter'),
    mine = rows.find((r) => r.mine),
    bens = rows.find((r) => r.kind === 'frame' && !r.mine);
  let m = await shown(bens.id);
  assert.deepEqual([m.page, m.state], [bens.id, 'ready']);
  assert.match(m.note, /^\d+ of \d+ the same here$/);
  let html = pageOf(m);
  assert.match(
    html,
    /For the warehouse &#60;script&#62;alert\(1\)&#60;&#47;script&#62;|For the warehouse &#60;script&#62;alert\(1\)&#60;\/script&#62;/,
  );
  assert.doesNotMatch(html, /<script|<a |<img|<form|https?:/i);
  assert.match(html, /default-src 'none'/);
  assert.match(html, /Revenue 2026-10: 15152\.75 EUR/);
  assert.match(
    html,
    /<li class="here">data ~\/exports\/orders\.csv <small>it comes with the frame; yours has 395 rows, 21 KB, theirs 387 rows, 22 KB<\/small>/,
  );
  assert.match(
    html,
    /In there[^]*Claude Code works in a copy of its own\. Your settings, rules, skills, hooks and other sessions stay outside, and (so do your files\.|it opens no file of yours\. A command can, because )/,
  );
  assert.doesNotMatch(html, /made with Codex/);
  const step = besidePage([{ title: 'How it was done', list: true, lines: ['node report.mjs --tax with --since=<b> x-y'] }]);
  assert.match(step, /report\.mjs <i>--tax<\/i> with <i>--since<\/i>=&#60;b&#62; x-y</, 'no line ends inside the name of an option');
  const { rev } = m;
  m = await shown(bens.id);
  assert.equal(m.rev, rev, 'the same page is not loaded again');
  assert.ok(
    app.unread().some((x) => x.startsWith(bens.id)),
    'to see it beside the list is not to open it',
  );

  m = await shown(mine.id);
  assert.match(pageOf(m), /The monthly revenue for the tax office/);
  assert.match(m.note, /^version 2, /);
  m = await shown(l.id);
  assert.match(pageOf(m), /Are you there\?|Why is yours lower\?/);

  const { write } = await import('../../lib/frame/pack.mjs'), // not above: it would take the home of this computer for that of Ada
    { frame } = app.frames.get(bens.id),
    codex = { ...frame, owner: null, id: 'c'.repeat(16), title: 'Made with Codex', setup: { ...frame.setup, agent: 'Codex' } };
  ada.put('codex.md', write(codex));
  ok(await ada.run(['show', ada.at('codex.md'), '--yes']));
  app.refresh();
  const its = list.rows('').rows.find((r) => r.title === 'Made with Codex');
  assert.match(
    pageOf(await shown(its.id)),
    /In there[^]*It was made with Codex\. Here Claude Code goes in, because of the agents only that one can be told to keep your own files closed/,
  );
  ok(await ada.run(['remove', 'someone/made-with-codex', '--yes']));
  app.refresh();

  said.length = 0;
  await list.compare([bens.id, mine.id], bens.id);
  m = said.at(-1);
  assert.deepEqual([m.page, m.note], [bens.id, 'two frames']);
  assert.match(m.title, /^The two came out /);
  html = pageOf(m);
  assert.match(html, /This can be why/);
  assert.match(html, /orders\.csv/);
  assert.equal((await shown(bens.id)).rev > m.rev, true, 'and back');

  said.length = 0;
  list.show(bens.id);
  await list.show(mine.id);
  await new Promise((r) => setTimeout(r, 600));
  assert.deepEqual([...new Set(said.filter((x) => x.type === 'page').map((x) => x.page))], [mine.id], 'only the last one asked for');
});

test('Enter: into the frame of someone else from where I am, and back to the tab I came from', async () => {
  const bens = list.rows('').rows.find((r) => r.kind === 'frame' && !r.mine);
  world.tab = { folder: o.dirs.ada, session: o.ids.ada };
  assert.equal(await list.go(bens.id), true);
  const { folder, words } = ran.at(-1);
  assert.equal(folder, o.dirs.ada);
  assert.deepEqual(words.slice(-4), ['use', 'ben/monthly-revenue', '--from', o.ids.ada]);
  const n = ada.started().length;
  ok(await typed(ran.at(-1), '--yes'));
  const there = ada.started()[n];
  assert.ok(there.cwd.startsWith(app.FILE.visits), `it runs in a folder of its own: ${there.cwd}`);

  const back = list.rows('').rows[0];
  assert.deepEqual([back.id, back.kind, back.title], ['back', 'back', 'Back to "Monthly revenue"']);
  assert.match(pageOf(await shown('back')), /“Monthly revenue”/);
  // the session I came from is still open in its tab: there, and no second Claude in the same session
  world.open.set(o.ids.ada, { tty: 'ttys901' });
  const many = ran.length;
  assert.equal(await list.go('back'), true);
  assert.deepEqual([went, ran.length], [['ttys901'], many]);
  assert.notEqual(list.rows('').rows[0].id, 'back', 'and then there is no way back any more');
  world.open.clear();
});

test('Enter on my own: the tab it is open in, else a new one; never twice, and never into another app', async () => {
  const mine = list.rows('').rows.find((r) => r.mine);
  world.tab = { folder: ada.home, session: null };
  assert.equal(await list.go(mine.id), true);
  assert.deepEqual([ran.at(-1).folder, ran.at(-1).words.slice(-2)], [o.dirs.ada, ['use', 'monthly-revenue']]);
  const n = ada.started().length;
  assert.match(ok(await typed(ran.at(-1))), /going on with "Monthly revenue"/);
  assert.ok(JSON.stringify(ada.started()[n]).includes(o.ids.ada));

  const many = ran.length;
  world.open.set(o.ids.ada, { tty: 'ttys902' });
  assert.equal(await list.go(mine.id), true);
  assert.deepEqual([went.at(-1), ran.length], ['ttys902', many]);
  world.open.set(o.ids.ada, { tty: 'closed' });
  assert.equal(await list.go(mine.id), false, 'a tab that cannot be reached is not started again');
  world.open.set(o.ids.ada, { tty: null });
  await assert.rejects(list.go(mine.id), /open in another app; close it there first/);
  assert.equal(ran.length, many);
  world.open.clear();
});

test('from another folder the code is found where this computer has it, and its address decides, not its name', async () => {
  const bens = list.rows('').rows.find((r) => r.kind === 'frame' && !r.mine),
    codeOf = (m) => /<li class="(\w+)">code github\.com\/acme\/shop at \w{8} <small>([^<]*)<\/small>/.exec(pageOf(m)).slice(1);
  world.tab = { folder: ada.home, session: null };
  assert.deepEqual(codeOf(await shown(bens.id)), ['missing', 'no code in this folder']);
  const other = ada.at('old', 'shop'),
    index = ada.at('.cache', 'fiindz', 'index.json');
  ada.put('old/shop/package.json', '{}');
  ada.git(other, 'init', '-q');
  ada.git(other, 'remote', 'add', 'origin', 'https://github.com/elsewhere/shop');
  ada.put(
    '.cache/fiindz/index.json',
    JSON.stringify({
      entries: [
        { path: other, mtime: 2 },
        { path: path.join(o.dirs.ada, 'web'), mtime: 1 },
      ],
    }),
  );
  const m = await shown(bens.id),
    [state, where] = codeOf(m);
  assert.equal(state, 'same');
  assert.match(where, /^in ~[\\/]code[\\/]shop$/);
  assert.match(m.note, /^(\d+) of \1 the same here$/);
  const n = ada.started().length;
  ok(await ada.run(['use', 'ben/monthly-revenue', '--yes'], { cwd: ada.home }));
  assert.ok(existsSync(path.join(ada.started()[n].cwd, 'code', 'report.mjs')), 'nobody answers at that address, so it is a copy of what was here');
  rmSync(index);
});

test('a letter is opened in a new tab, a frame is shared in one, and what goes away goes from the list and the disk', async () => {
  const lettersNow = () => list.rows('').rows.filter((r) => r.kind === 'letter');
  const rows = list.rows('').rows,
    letters = rows.filter((r) => r.kind === 'letter'),
    mine = rows.find((r) => r.mine),
    bens = rows.find((r) => r.kind === 'frame' && !r.mine);
  assert.deepEqual(
    letters.map((r) => [r.title, r.now]),
    [
      ['ben asks', 'Are you there?'],
      ['ben asks', 'Why is yours lower?'],
    ],
  );
  for (const l of letters) {
    await list.go(l.id);
    assert.match(ok(await typed(ran.at(-1))), /^ben asks/);
  }
  assert.deepEqual(
    lettersNow().map((r) => r.now),
    ['not answered yet · Are you there?', 'not answered yet · Why is yours lower?'],
    'a question that was read stays until it is answered, or nobody could find it again',
  );
  assert.equal(list.rows('').note, '2 frames', 'but it is not new any more');
  ok(await ada.run(['send', 'ben', 'Yes', '--re', app.account.inbox.letters.find((l) => l.text === 'Are you there?').id]));
  assert.deepEqual(
    lettersNow().map((r) => r.now),
    ['not answered yet · Why is yours lower?'],
  );
  await list.share(mine.id);
  assert.deepEqual(ran.at(-1).words.slice(-2), ['share', 'monthly-revenue']);
  assert.match(ok(await typed(ran.at(-1), 'ben', '--yes')), /ben/);

  const { dir } = await shown(letters[1].id);
  assert.ok(existsSync(dir));
  const r = list.remove([letters[1].id, bens.id, 'no-such-frame']);
  assert.deepEqual([r.done, r.said], [[letters[1].id, bens.id], '2 removed']);
  assert.ok(r.why);
  assert.match(list.remove(['invitation']).why, /that row stays/);
  assert.ok(!existsSync(dir));
  assert.deepEqual(
    list
      .rows('')
      .rows.map((x) => x.id)
      .filter((id) => id !== 'back'),
    [mine.id],
  );
});
