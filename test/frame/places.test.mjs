// Places: one folder has many names, and the name of a person or a customer can be in one. And what a transcript says that nobody typed.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, symlinkSync } from 'node:fs';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { command, FRAME } from './made-up/dataset.mjs';
import { claude, codex, decisions, office, person } from './made-up/world.mjs';

const WINDOWS = process.platform === 'win32',
  ok = (r) => {
    assert.equal(r.code, 0, r.err + r.out);
    return r.out;
  },
  said = (r) => `${r.code} ${r.err.split('\n')[0]}`;
let ai, ada, ben, o, A, B;
const show = async (p, name, more) => JSON.parse(ok(await p.run(['show', name, '--json'], more)));
before(async () => {
  ai = await decisions();
  ada = person('ada');
  ben = person('ben', { OPENAI_BASE_URL: ai.url, OPENAI_API_KEY: 'made-up' });
  o = office(ada, ben);
  A = { cwd: o.dirs.ada };
  B = { cwd: o.dirs.ben };
});
after(() => ai.close());

test('the home folder is ~ in all the ways to write it, and a folder that only begins like it is not', async () => {
  const ways = {
    'C:\\Users\\Zoë Müller': {
      'node a.mjs C:\\Users\\Zoë Müller\\x.csv': 'node a.mjs ~\\x.csv',
      'node a.mjs "c:/Users/Zoë Müller/x.csv"': 'node a.mjs "~/x.csv"',
      'cat /c/Users/Zoë\\ Müller/x.csv': 'cat ~/x.csv',
      "cat '/c/Users/Zoë Müller/x.csv'": "cat '~/x.csv'",
      'cat "/mnt/c/Users/Zoë Müller/x.csv"': 'cat "~/x.csv"',
      'open("C:\\\\Users\\\\Zoë Müller\\\\x.csv")': 'open("~\\\\x.csv")',
      'file:///C:/Users/Zo%C3%AB%20M%C3%BCller/x.csv': 'file:///~/x.csv',
      'C:\\Users\\Zoë Müllerin\\x.csv': null,
      'C:\\Users\\Zoë Müller.old\\x.csv': null,
      'D:\\Users\\Zoë Müller\\x.csv': null,
    },
    '/Users/ada': {
      'cat /Users/ada/x.csv': 'cat ~/x.csv',
      'cd /Users/ada && ls': 'cd ~ && ls',
      'It is in /Users/ada.': 'It is in ~.',
      '{"file":"\\/Users\\/ada\\/x.csv"}': '{"file":"~\\/x.csv"}',
      'cat /Users/adam/x.csv': null,
      'cat /Users/ada-2025/x.csv': null,
      'cat /Users/ada.old/x.csv': null,
    },
    // what looks like something that a machine made is hidden, but first this is the home folder
    '/home/u7Kq2mXw9RbT4nLc8VzY3pGh6JdS1fEa': { 'cat /home/u7Kq2mXw9RbT4nLc8VzY3pGh6JdS1fEa/x.csv': 'cat ~/x.csv' },
  };
  for (const [home, all] of Object.entries(ways)) {
    const p = person('zoe', { HOME: home, USERPROFILE: home }),
      got = JSON.parse(ok(await p.lib('text.mjs', 'tidied', Object.keys(all).join('\n')))).split('\n');
    for (const [i, [from, to]] of Object.entries(all).entries()) assert.equal(got[i], to ?? from);
  }
});
test('a home folder that is a link, as on some systems and at a company: the frame is the same, and does not say where that leads', async () => {
  const dora = person('ada'),
    { dirs } = office(dora, person('ben')),
    link = path.join(path.dirname(dora.home), path.basename(dora.home) + '-link'),
    at = { cwd: dirs.ada };
  symlinkSync(dora.home, link, 'junction');
  Object.assign(dora.env, { HOME: link, USERPROFILE: link }); // Claude Code writes down where things really are
  ok(
    await dora.run(
      [
        'make',
        '--title',
        'Revenue',
        '--purpose',
        'x',
        '--step',
        command(dora.at('exports', 'orders.csv'), FRAME.ben.means),
        '--with',
        'orders.csv',
        '--yes',
      ],
      at,
    ),
  );
  const f = await show(dora, 'revenue', at);
  assert.deepEqual(
    f.sources.map((s) => s.name),
    ['~/exports/orders.csv'],
  );
  assert.deepEqual(f.steps, [command('~/exports/orders.csv', FRAME.ben.means)]);
  ok(await dora.run(['share', 'revenue', '-o', dora.at('out.md'), '--yes'], at));
  const text = readFileSync(dora.at('out.md'), 'utf8');
  for (const name of [dora.home, link, path.basename(dora.home)]) assert.ok(!text.includes(name), name);
  assert.match(ok(await dora.run(['check', 'revenue'], at)), /same +data +~\/exports\/orders\.csv/);
});
test('a command can say a place in other ways: with a variable, or as the top of the code', async () => {
  const s = claude(ada, 21, {
    cwd: o.dirs.ada,
    commit: o.commit,
    title: 'In other words',
    recap: 'Done.',
    typed: ['Do it'],
    tools: [
      ['Bash', { command: `cd "$(git rev-parse --show-toplevel)" && ${command('$HOME/exports/orders.csv', FRAME.ada.means)}` }],
      ['Bash', { command: 'cd "$HOME/code/shop" && node cart.js --all' }],
      ['Bash', { command: 'cd $SOMEWHERE && node other.js' }],
    ],
  });
  ok(await ada.run(['make', s, '--new', '--purpose', 'x', '--with', 'orders.csv', '--step', 'node cart.js --all', '--yes'], A));
  const f = await show(ada, 'in-other-words', A);
  assert.ok(
    f.sources.some((x) => x.name === '~/exports/orders.csv'),
    JSON.stringify(f.sources),
  );
  const left = ok(await ada.run(['make', s, '--new', '--title', 'Again', '--purpose', 'x', '--yes'], A));
  assert.ok(left.includes(`step ${command('~/exports/orders.csv', FRAME.ada.means)}; `), left);
  assert.match(left, /step node cart\.js --all/);
  assert.match(left, /step node other\.js/, 'nobody can say where that is, so nothing is said about it');
});
test(
  'on Windows Claude Code works in Git Bash, where C:\\code is /c/code',
  { skip: !WINDOWS && 'only Windows has two names for a drive' },
  async () => {
    const bash = (p) => p.replace(/^([A-Z]):/i, (_, d) => `/${d.toLowerCase()}`).replaceAll('\\', '/'),
      small = (p) => p.replace(/^[A-Z]:/, (d) => d.toLowerCase());
    for (const [n, [name, as]] of Object.entries({ 'Git Bash': bash, 'VS Code': small }).entries()) {
      const s = claude(ada, 31 + n, {
        cwd: as === small ? small(o.dirs.ada) : o.dirs.ada,
        commit: o.commit,
        title: `As ${name} says it`,
        recap: 'Done.',
        typed: ['Do it'],
        tools: [
          [
            'Bash',
            {
              command: `cd "${as(o.dirs.ada)}" && ${command(as(ada.at('exports', 'orders.csv')), FRAME.ada.means)} --out "${as(ada.at('out put', 'x.csv'))}"`,
            },
          ],
        ],
      });
      const left = ok(await ada.run(['make', s, '--new', '--purpose', 'x', '--with', 'orders.csv', '--yes'], A)),
        f = await show(ada, `as-${name.toLowerCase().replace(' ', '-')}-says-it`, A);
      assert.deepEqual(
        f.sources.map((x) => x.name),
        ['~/exports/orders.csv'],
      );
      assert.ok(left.includes(`step ${command('~/exports/orders.csv', FRAME.ada.means)} --out "~/out put/x.csv"`), left);
      assert.equal(f.setup.code.commit, o.commit, 'and which code that was');
    }
  },
);
test('the notes of Claude Code stand in a folder that is named after the project, and that name stays here', async () => {
  const dir = ada.at('clients', 'miller-and-sons', 'audit'),
    slug = dir.replace(/[^A-Za-z0-9]/g, '-');
  mkdirSync(dir, { recursive: true });
  const rules = [{ path: ada.at('.claude', 'projects', slug, 'memory', 'MEMORY.md'), type: 'AutoMem', content: 'Ada likes short answers.\n' }];
  const s = claude(ada, 22, { cwd: dir, title: 'Audit', recap: 'Done.', typed: ['Do it'], rules });
  ok(await ada.run(['make', s, '--new', '--purpose', 'The audit', '--yes'], { cwd: dir }));
  ok(await ada.run(['share', 'audit', '-o', ada.at('audit.md'), '--yes'], { cwd: dir }));
  const text = readFileSync(ada.at('audit.md'), 'utf8');
  assert.match(text, /^- Rules: memory\/MEMORY\.md, notes of the agent, not in here$/m);
  assert.ok(!text.includes('miller'));
  assert.ok(!ok(await ada.run(['show', 'audit'], { cwd: dir })).includes('miller'));
});
test('a frame of a session that was in a frame: its prompt is what the person asked, not how fiindz began it', async () => {
  ok(
    await ada.run(
      ['make', o.ids.ada, '--purpose', 'x', '--step', command('~/exports/orders.csv', FRAME.ada.means), '--with', 'orders.csv', '--yes'],
      A,
    ),
  );
  ok(await ada.run(['share', 'monthly-revenue', '--with', 'orders.csv', '-o', ada.at('revenue.md'), '--yes'], A));
  ben.config({ ai: true, aiFrames: true, topics: [{ name: 'Shop', about: 'The revenue of the shop.', folders: ['~/work/shop'] }] });
  for (const [n, question, prompt] of [
    [41, 'What was it in week 45?', 'What was it in week 45?'],
    [42, '', 'And by week?'],
  ]) {
    ok(await ben.run(['use', ada.at('revenue.md'), ...(question ? [question] : []), '--yes'], B));
    const { argv, cwd } = ben.started().at(-1),
      [first] = argv;
    assert.match(first, /^Read .*frame\.md first\./);
    const s = claude(ben, n, { cwd, title: `Week ${n}`, recap: 'Done.', typed: [first, 'And by week?'], at: new Date().toISOString() });
    ok(await ben.run(['make', s, '--new', '--yes'], B));
    const f = await show(ben, `week-${n}`, B);
    assert.equal(f.prompt, prompt);
    assert.ok(!JSON.stringify(f).includes('gets to this result'));
    codex(ben, n, { cwd, typed: [first], patch: 'x.js' });
  }
  const all = JSON.parse(ok(await ben.lib('app.mjs', 'everySession')));
  assert.deepEqual(
    all
      .filter((s) => s.agent === 'codex')
      .map((s) => s.title)
      .sort(),
    ['What was it in week 45?', 'in the frame of someone'],
  );
});
test('a session in a frame is asked about for the topic that the person came from, and for no other', async () => {
  const about = () => ai.asked.filter((x) => /Title: Week 4[12]/.test(JSON.stringify(x))).length,
    topic = (name, folder) => ben.config({ ai: true, aiFrames: true, topics: [{ name, about: 'x', folders: [folder] }] });
  ai.asked.length = 0;
  topic('Garden', '~/garden');
  assert.match(ok(await ben.run(['sort'], B)), /Garden: 0 belong, 0 not sure/);
  assert.equal(about(), 0);
  topic('Work', '~/work');
  ok(await ben.run(['sort'], B));
  assert.equal(about(), 2);
});
test('words that a command does not understand are said, and nothing else is done', async () => {
  const run = (...a) => ada.run(a, A);
  for (const v of ['x', '0', '-1', '1.5']) {
    assert.match(said(await run('show', 'monthly-revenue', '--version', v)), /^2 fiindz: --version is the number of one of its versions/, v);
    assert.match(said(await run('use', 'monthly-revenue', '--version', v)), /^2 fiindz: --version is/, v);
  }
  assert.match(said(await run('show', 'monthly-revenue', '--version', '9')), /^2 fiindz: there is no version 9/);
  assert.match(ok(await run('--version')), /^\d+\.\d+\.\d+$/);
  for (const a of ['--frame', '--version', '--decided', '-o'])
    assert.equal(said(await run('make', '--yes', a)), `2 fiindz: ${a} needs something after it`);
  const alone = await run('share', 'monthly-revenue', 'carl', '--yes');
  assert.equal(said(alone), '2 fiindz: with whom?');
  assert.match(
    alone.err,
    /\n  a person +needs an account, and so do you: fiindz frame join LINK.*\n  a file +fiindz frame share monthly-revenue -o FILE\n/,
  );
  assert.deepEqual(JSON.parse(ok(await run('share', 'monthly-revenue', '-o', ada.at('x.md'), '--yes', '--json'))), {
    file: ada.at('x.md'),
    version: 1,
  });
  assert.match(ok(await run('use', 'monthly-revenue', '--agent', 'claude')), /Monthly revenue: a new session starts in ~[\\/]code[\\/]shop/);
});
