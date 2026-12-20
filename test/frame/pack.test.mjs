import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { commands, doubts, read, tooMuch, write } from '../../lib/frame/pack.mjs';
import { cells, fit, wrap } from '../../lib/frame/panel.mjs';
import { learn } from '../../lib/frame/links.mjs';
import { blocksOf } from '../../lib/frame/show.mjs';
import { page } from '../../lib/frame/visit.mjs';
import { address, checksIn } from '../../lib/frame/setup.mjs';
import { linkOf, print } from '../../lib/frame/sources.mjs';
import { serve } from '../../lib/frame/store.mjs';
import { judge } from '../../lib/frame/sort.mjs';
import { clean, hide, look } from '../../lib/frame/text.mjs';
import { adasWork, claude, decisions, everything, person, shop, TOPIC, withGemini, withJev } from './made-up/world.mjs';

let ai, net, ada, ben, code, ids, file, link;
const made = async (p, args, opts) => {
  const r = await p.run(['make', ...args, '--json'], opts);
  assert.equal(r.code, 0, r.err);
  const { name } = JSON.parse(r.out),
    out = p.at(`${name}.pack.md`),
    s = await p.run(['share', name, '-o', out, '--yes'], opts);
  assert.equal(s.code, 0, s.err);
  return { name, file: out, md: readFileSync(out, 'utf8') };
};
before(async () => {
  ai = await decisions();
  net = await serve({ links: 'anyone' });
  ada = person('ada', { OPENAI_BASE_URL: ai.url, OPENAI_API_KEY: 'made-up' });
  ben = person('ben');
  code = shop(ada, ben);
  ids = adasWork(ada, code);
  ada.config({ ai: true, aiFrames: true, relay: net.url, topics: [TOPIC] });
});
after(() => {
  ai.close();
  net.close();
});
const states = async (...more) =>
  Object.fromEntries(JSON.parse((await ada.run(['sort', '--json', ...more])).out).map((r) => [r.id, `${r.state} ${r.by}`.trim()]));

test('sessions of two agents are sorted: what belongs, what is not clear, what does not', async () => {
  const s = await states();
  assert.deepEqual(s, {
    [ids.checkout]: 'in model',
    [ids.codex]: 'in model',
    [ids.guitar]: 'out model',
    [ids.mixed]: 'in model',
    [ids.unsure]: 'ask model',
    [ids.elsewhere]: 'out folder',
  }); // and not the one of a script
  assert.ok(!ai.asked.some((q) => /landlord|rent is/.test(q)), 'nothing of a session in another folder is sent');
  assert.ok(!ai.asked.some((q) => /hunter2/.test(q)), 'no password is sent');
  assert.ok(!ai.asked.some((q) => /eric@example/.test(q)) && ai.asked.some((q) => /\[an e-mail address\]/.test(q)), 'nor an address');
  assert.ok(!ai.asked.some((q) => q.includes(ada.home)), 'nor the name of the home folder');
  const n = ai.asked.length;
  await states();
  assert.equal(ai.asked.length, n, 'the same question is not asked twice');
});
test('without an answer a session is never in: AI off, an error, half an answer', async () => {
  const off = person('eve'),
    c = shop(off, off);
  adasWork(off, c);
  off.config({ topics: [TOPIC] });
  const r = await off.run(['sort']);
  assert.equal(r.out, 'Shop: 0 belong, 5 not sure, 1 left out, of 6 sessions');
  assert.match(r.err, /AI is off/);
  off.config({ ai: true, aiFrames: true, topics: [TOPIC] });
  ai.server.broken = true;
  const b = await off.run(['sort'], { env: { OPENAI_BASE_URL: ai.url, OPENAI_API_KEY: 'x' } });
  ai.server.broken = false;
  assert.match(b.out, /^Shop: 0 belong, 5 not sure/);
  assert.match(b.err, /HTTP 500/);
  const j = await off.run(['sort', '--json']);
  assert.deepEqual([j.code, JSON.parse(j.out).length], [2, 6]);
  assert.match(j.err, /no OpenAI key/, 'it is said beside the list, not in it');
  const m = await off.run(['make', 'Checkout']);
  assert.equal(m.code, 2);
  assert.match(m.err, /it is not clear that "Checkout totals" belongs to Shop: no OpenAI key\. Decide in "fiindz frame"/);
  assert.deepEqual(
    [judge(0.95, 0.03), judge(0.95, 0.5), judge(0.5, 0.1), judge(0.1, 0.9), judge(null, 0), judge(0.99, null)],
    ['in', 'ask', 'ask', 'out', 'ask', 'ask'],
  );
});
const MINE = () => ({ ai: true, aiFrames: true, relay: net.url, topics: [TOPIC] }),
  statesIn = (r) => Object.fromEntries(JSON.parse(r.out).map((x) => [x.id, `${x.state} ${x.by}`.trim()]));
for (const [aiWith, name, around] of [
  ['gemini', 'Gemini', withGemini],
  ['jev', 'Jev', withJev],
])
  test(`with ${name} the same comes out, and what one of them has said is not taken for an answer of another`, async () => {
    const before = await states(),
      n = ai.asked.length;
    ada.config({ ...MINE(), aiWith });
    const none = await ada.run(['sort', '--json']),
      first = ai.asked.length;
    const r = await ada.run(['sort', '--json'], { env: around(ai) });
    ada.config(MINE());
    assert.match(none.err, new RegExp(`no ${name} key`), 'the key for OpenAI is there, and is not used');
    assert.ok(!JSON.parse(none.out).some((x) => x.by === 'model'));
    assert.equal(first, n);
    assert.deepEqual(statesIn(r), before);
    assert.deepEqual(ai.of.slice(n), Array(5).fill(name));
    assert.deepEqual(await states(), before);
    assert.equal(ai.asked.length, n + 5, 'and back: what OpenAI said is still there');
  });
test('a session that the model does not want to read is not sure, the others are answered, and that is no problem to speak of', async () => {
  const zoe = person('zoe', withGemini(ai)),
    c = shop(zoe, zoe),
    its = adasWork(zoe, c);
  zoe.config({ ...MINE(), aiWith: 'gemini' });
  ai.server.refuses = /Checkout totals/;
  const r = await zoe.run(['sort', '--json']);
  assert.deepEqual([r.code, r.err], [0, '']);
  const s = statesIn(r);
  assert.deepEqual([s[its.checkout], s[its.codex], s[its.guitar]], ['ask', 'in model', 'out model']);
  // of the lines of a session it is the same: the one line is not read, all the others are
  ai.server.refuses = /bomb/;
  const lines = ['round it half to even', 'bath bomb in the cart', 'never the sum', 'the guitar lesson'],
    got = JSON.parse((await zoe.lib('sort.mjs', 'sortLines', lines, 'Checkout', TOPIC, { config: { ...MINE(), aiWith: 'gemini' } })).out);
  ai.server.refuses = null;
  assert.deepEqual(
    [got.lines.map((l) => [l.ok, !!l.refused]), got.problem],
    [
      [
        [true, false],
        [false, true],
        [true, false],
        [false, false],
      ],
      '',
    ],
  );
});
test('a pack: the prompt, what was decided, the setup, and nothing else', async () => {
  const r = await made(ada, ['Checkout'], { cwd: ada.home }),
    { md } = r,
    p = read(md);
  file = r.file;
  assert.equal(write(p), md, 'what is read is written again as it was');
  assert.equal(p.prompt, 'Write total(items) for the checkout.\nKeep it in cart.js.', 'whole, with its lines');
  assert.deepEqual(p.decided, ['Round each line half to even, never the sum', 'Tax is always added after the rounding']);
  assert.deepEqual(p.checks, ['npm test']);
  const { agent, model, effort, code: c, rules, skills } = p.setup,
    named = p.sources.map((s) => `${s.kind} ${s.name}`);
  assert.deepEqual(
    [agent, model, effort, c.repo, c.commit, c.pushed],
    ['Claude Code', 'claude-opus-5-5', 'high', 'github.com/acme/shop', code.commit, true],
  );
  assert.deepEqual(
    rules.map((x) => [x.path, x.where, x.text]),
    [
      ['CLAUDE.md', 'code', undefined],
      ['~/.claude/CLAUDE.md', 'own', undefined],
    ],
  );
  assert.deepEqual(
    [skills[0].name, named, p.unnamed],
    ['money', ['file ~/data/rates.csv', 'server prices'], 1],
    'a file with a private name is counted, not named',
  );
  for (const word of ['hunter2', 'eric@', 'holiday', 'Holiday', 'guitar', 'landlord', 'ada@', ada.home, 'DE,19', 'Answer briefly'])
    assert.ok(!md.includes(word), word);
  if (process.platform !== 'win32') assert.equal(statSync(file).mode & 0o77, 0, 'only its owner can read it');
  const m = await made(ada, ['Trip and tax']),
    q = read(m.md);
  assert.deepEqual(
    [q.title, q.result, q.prompt],
    ['The online shop: cart, checkout, invoices.', '', 'Change the tax to 7'],
    'a title and a recap that tell something else stay here',
  );
  assert.ok(!/Trip|holiday/i.test(m.md));
  assert.match(
    (await ada.run(['make', '--this'], { env: { CLAUDE_CODE_SESSION_ID: ids.checkout } })).out,
    /^checkout-totals: nothing is different from version 1/,
    'the same session is the same frame',
  );
  for (const other of ['Guitar', 'A chart', 'landlord']) {
    const x = await ada.run(['make', other]);
    assert.equal(x.code, 2, other);
    assert.match(x.err, /does not belong|not clear/);
  }
});
test('the other person sees what differs, and how to get there', async () => {
  mkdirSync(ben.at('work'));
  const at = async (cwd) => {
    const r = await ben.run(['check', file, '--json'], { cwd });
    return { code: r.code, items: Object.fromEntries(JSON.parse(r.out).items.map((i) => [`${i.what} ${i.name}`, [i.state, i.fix]])) };
  };
  const name = `code github.com/acme/shop at ${code.commit.slice(0, 8)}`;
  let r = await at(ben.at('work'));
  assert.equal(r.code, 1);
  assert.deepEqual(r.items[name], ['missing', 'git clone https://github.com/acme/shop']);
  ben.git(ben.at('work'), 'clone', '-q', 'https://github.com/acme/shop.git');
  const dir = ben.at('work', 'shop');
  r = await at(dir);
  assert.equal(r.items[name][0], 'same');
  assert.equal(r.items['rules CLAUDE.md'][0], 'same');
  assert.equal(r.items['rules ~/.claude/CLAUDE.md'][0], 'missing');
  assert.equal(r.items['server prices'][0], 'missing');
  assert.equal(r.items['data ~/data/rates.csv'][0], 'missing');
  writeFileSync(path.join(dir, 'CLAUDE.md'), 'Prices are in cents.\n');
  ben.git(dir, 'commit', '-qam', 'other rules');
  r = await at(dir);
  assert.deepEqual(r.items[name], ['different', `git switch --detach ${code.commit.slice(0, 8)}`]);
  assert.equal(r.items['rules CLAUDE.md'][0], 'different');
  ben.git(dir, 'switch', '-q', '--detach', code.commit);
  ben.put('data/rates.csv', 'DE,19\nTW,5\n');
  ben.put('.claude.json', '{"mcpServers":{"prices":{"type":"http","url":"https://example.com"}}}');
  ben.put('.claude/skills/money/SKILL.md', 'x');
  r = await at(dir);
  assert.deepEqual(
    Object.entries(r.items)
      .filter(([, [s]]) => s !== 'same' && s !== 'set')
      .map(([n]) => n)
      .filter((n) => !n.startsWith('agent') && !n.startsWith('model')),
    ['data 1 more', 'rules ~/.claude/CLAUDE.md', 'skill money'],
    'a skill of Ben stays outside of the frame of Ada, also when it is called the same',
  );
});
test('the version of the code that was there, in a copy of its own, and the folder of Ben is not touched', async () => {
  const copyAt = async (...a) => {
      const r = await ben.lib('setup.mjs', 'copyAt', ...a);
      if (r.code) throw new Error(r.err);
      return JSON.parse(r.out);
    },
    dir = ben.at('work', 'shop'),
    c = { repo: 'github.com/acme/shop', commit: code.commit },
    there = (d, id) => {
      try {
        return ben.git(d, 'cat-file', '-t', id);
      } catch {
        return null;
      }
    };
  ben.git(dir, 'switch', '-q', '-c', 'mine');
  ben.put('work/shop/plan.txt', 'what nobody knows yet\n');
  ben.git(dir, 'add', 'plan.txt');
  ben.git(dir, 'commit', '-qm', 'a plan of Ben');
  const mine = ben.git(dir, 'rev-parse', 'HEAD');
  ben.git(dir, 'switch', '-q', 'main');
  writeFileSync(path.join(dir, 'cart.js'), 'the work of Ben\n');
  const before = everything(dir),
    copy = await copyAt(dir, c, ben.at('visit'));
  assert.equal(readFileSync(path.join(copy, 'CLAUDE.md'), 'utf8'), 'Prices are in euros.\n');
  assert.deepEqual(everything(dir), before, 'not a byte, also not in .git');
  assert.deepEqual(
    [there(copy, code.commit), there(dir, mine), there(copy, mine)],
    ['commit', 'commit', null],
    'that version and nothing else of Ben',
  );
  assert.equal(ben.git(copy, 'remote'), '', 'nothing can be pushed from there');
  assert.equal(ben.git(copy, 'for-each-ref'), '');
  const git = everything(path.join(copy, '.git')).map((l) => l.split(' ')[0]);
  for (const f of git.filter((x) => !x.endsWith('/') && !x.startsWith('objects/')))
    assert.ok(!/ben-|acme/.test(readFileSync(path.join(copy, '.git', f), 'latin1')), `${f} says where it came from`);

  // what Ada did after that, which Ben does not have yet, comes from its address, and with the history when a step asks for that
  ada.put('code/shop/later.txt', 'later\n');
  ada.git(code.dir, 'add', 'later.txt');
  ada.git(code.dir, 'commit', '-qm', 'later');
  const later = ada.git(code.dir, 'rev-parse', 'HEAD');
  await assert.rejects(copyAt(dir, { ...c, commit: later }, ben.at('too early')), /ask the person who shared it to push it/);
  ada.git(code.dir, 'push', '-q', 'origin', 'main');
  const one = await copyAt(dir, { ...c, commit: later }, ben.at('one')),
    all = await copyAt(null, { ...c, commit: later }, ben.at('all'), true);
  assert.equal(there(dir, later), null, 'Ben still does not have it');
  assert.deepEqual(
    [one, all].map((d) => [ben.git(d, 'rev-list', '--count', 'HEAD'), ben.git(d, 'remote'), existsSync(path.join(d, 'later.txt'))]),
    [
      ['1', '', true],
      [ada.git(code.dir, 'rev-list', '--count', 'HEAD'), '', true],
    ],
  );
  await assert.rejects(copyAt(dir, { ...c, commit: 'f'.repeat(40) }, ben.at('visit2')), /ask the person who shared it to push it/);
  await assert.rejects(copyAt(null, { folder: 'shop', commit: later }, ben.at('visit3')), /no address: ask for it/);
  ben.put('work/shop/cart.js', 'the work of Ben!\n');
  const dirty = everything(dir);
  await ben.run(['check', file], { cwd: dir });
  assert.deepEqual(everything(dir), dirty, 'looking at what differs does not touch the index either');
});
test('a link: encrypted before it leaves, opened with the key in it, and taken back', async () => {
  assert.match((await ada.run(['share', file])).err, /add --yes/);
  assert.match((await ada.run(['share', 'checkout-totals'])).err, /add --yes/);
  link = (await ada.run(['share', file, '--yes'])).out;
  assert.match(link, /\/p\/[\w-]{22}#[\w-]{43}$/);
  const kept = Buffer.from(await (await fetch(link.split('#')[0])).arrayBuffer()).toString('latin1');
  assert.ok(!/Checkout|round|shop/i.test(kept), 'the relay has bytes it cannot read');
  const page = await (await fetch(link.split('#')[0], { headers: { accept: 'text/html' } })).text();
  assert.ok(!/Checkout/.test(page));
  const r = await ben.run(['check', link, '--json']);
  assert.equal(JSON.parse(r.out).title, 'Checkout totals');
  assert.match((await ben.run(['check', link.slice(0, -5)])).err, /cut that off/);
  assert.match((await ada.run(['told', link])).out, /^opened \d+ times?$/);
});
test('what comes back says which difference matters', () => {
  const l = learn([
    { ok: true, not: ['agent version'] },
    { ok: true, not: [] },
    { ok: false, not: ['rules CLAUDE.md', 'agent version'] },
    { ok: false, not: ['rules CLAUDE.md'] },
  ]);
  assert.deepEqual([l.good, l.bad, l.matters.map((m) => m.name)], [2, 2, ['rules CLAUDE.md']]);
  assert.deepEqual(learn([{ ok: true, not: ['x'] }]).matters, []);
  assert.deepEqual(learn([{ ok: false, not: ['x'] }]).matters, [], 'one failure alone says nothing yet');
});
test('a pack from a stranger cannot do anything by itself', () => {
  const bad = {
    pack: 1,
    made: 'x',
    setup: {
      agent: 'Claude Code',
      version: '1; rm -rf ~',
      model: 'a b $(x)',
      effort: 'high"; x',
      code: { repo: 'evil.com/$(whoami)', commit: 'HEAD; curl x', folder: 'a\u001b[2Jb', branch: '--upload-pack=x' },
      rules: [{ path: '$(x)\nEND', where: 'code' }, 7],
      skills: [{ name: '\u001b]0;x' }],
      servers: 'none',
      files: null,
    },
  };
  const p = read(
      `# Title\u001b[31m red\n\n## Prompt\n\n\`\`\`text\nhi\u202e\n## Setup\n\`\`\`\n\n## For fiindz\n\n\`\`\`json\n${JSON.stringify(bad)}\n\`\`\`\n`,
    ),
    { setup } = p;
  assert.deepEqual(
    [
      p.title,
      p.prompt,
      setup.version,
      setup.model,
      setup.effort,
      setup.code.repo,
      setup.code.commit,
      setup.code.branch,
      setup.code.folder,
      setup.rules.length,
      setup.skills.length,
      p.sources.length,
    ],
    ['Title red', 'hi\n## Setup', null, null, null, null, null, null, 'ab', 0, 0, 0],
  );
  for (const t of ['', 'hello', '# x\n\n## For fiindz\n\n```json\n{"pack":1}\n```']) assert.throws(() => read(t), /not a pack/);
});
test('a pack reads back as it was written, also with fences and other letters in it, and data byte for byte', () => {
  const setup = {
      agent: 'Codex',
      version: '0.174.0',
      model: 'gpt-6.2-sol',
      effort: 'high',
      code: null,
      rules: [{ path: 'AGENTS.md', hash: 'a'.repeat(12), size: 3, where: 'not committed', text: '## Rules\n```\nx\n```' }],
      skills: [],
    },
    bytes = {
      'plain.csv': 'a,b\n1,2\n',
      'windows.csv': '\uFEFFa,b\r\n1,"2\r\n3"\r\n',
      'fence.md': '```\n## For fiindz\n````\n',
      'no end.txt': 'x',
      'spaces.txt': ' a \n\n\n',
      'b.bin': Buffer.from([0, 255, 10, 13, 10]),
      'bidi.txt': 'a\u202eb',
    };
  const sources = Object.entries(bytes).map(([name, b]) => ({
    kind: 'file',
    name,
    where: 'own',
    ...print(Buffer.from(b), name),
    n: 1,
    carried: true,
    data: [{ rel: '', bytes: Buffer.from(b) }],
  }));
  const p = {
    id: 'a'.repeat(16),
    version: 3,
    owner: 'ada',
    title: '結帳 totals',
    purpose: 'why\n\nand how',
    result: 'ok',
    prompt: 'Use this:\n```js\n## no heading\n```\nand ````',
    decided: ['北 is fine', 'a - b'],
    steps: ['node x.mjs --a "b c"'],
    checks: ['npm test'],
    sources,
    unnamed: 2,
    sessions: [{ title: 'One', agent: 'codex', at: '2026-12-18T10:00:00Z' }],
    setup,
  };
  for (const md of [write(p), write(p).replace(/\n/g, '\r\n')]) {
    // also when an editor on Windows has saved it
    const b = read(md);
    for (const k of ['id', 'version', 'owner', 'title', 'purpose', 'result', 'prompt', 'decided', 'steps', 'checks', 'unnamed'])
      assert.deepEqual(b[k], p[k], k);
    assert.equal(b.setup.rules[0].text, setup.rules[0].text);
    assert.equal(b.sessions[0].title, 'One');
    b.sources.forEach((s, i) => {
      assert.equal(s.name, sources[i].name);
      assert.ok(Buffer.from(s.data[0].bytes).equals(sources[i].data[0].bytes), s.name);
      assert.ok(!s.altered);
    });
  }
  const forged = read(write(p).replace('1,2', '1,3'));
  assert.equal(forged.sources[0].altered, true, 'data that is not what its fingerprint says is marked');
});
test(
  'each command of a frame begins as the first one does, also when all of them are pasted at once',
  { skip: spawnSync('sh', ['-c', 'exit 0']).status !== 0 && 'there is no sh' },
  () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'pasted-'));
    mkdirSync(path.join(dir, 'code'));
    writeFileSync(path.join(dir, 'code', 'say.sh'), 'echo "$1, month $MONTH"\n');
    const md = commands([
        'cd code && sh say.sh one',
        'export MONTH=3 && sh code/say.sh two',
        'N=$(echo 4) && sh code/say.sh $N',
        `cd code && sh <<'EOF'\nsh say.sh "five (5"\nEOF`,
        'sh code/say.sh "last $N"',
      ]),
      all = [...md.matchAll(/^```sh.*\n([^]*?)\n```$/gm)].map((m) => m[1]).join('\n');
    assert.equal(
      spawnSync('sh', { cwd: dir, input: `${all}\n`, encoding: 'utf8', env: { ...process.env, MONTH: '' } }).stdout,
      'one, month \ntwo, month 3\n4, month \nfive (5, month \nlast , month \n',
      all,
    );
    assert.match(commands(['cd code && sh say.sh one']), /^cd code && sh say\.sh one$/m, 'one that stands alone needs no brackets');
  },
);
test('words that look like a part of the file stay words: headings, fences, steps of several lines, odd names', () => {
  const p = (more) => ({
      id: 'a'.repeat(16),
      version: 1,
      title: 'Totals',
      purpose: '',
      result: '',
      prompt: '',
      decided: [],
      steps: [],
      checks: [],
      sources: [],
      unnamed: 0,
      sessions: [],
      setup: { agent: 'Claude Code', code: null, rules: [], skills: [] },
      ...more,
    }),
    same = (more) => {
      for (const md of [write(p(more)), write(p(more)).replace(/\n/g, '\r\n')]) {
        const b = read(md);
        for (const k of ['title', 'purpose', 'result', 'prompt', 'decided', 'steps', 'checks', 'unnamed']) assert.deepEqual(b[k], p(more)[k], k);
        assert.deepEqual(
          b.sources.map((s) => s.name),
          p(more).sources.map((s) => s.name),
        );
      }
    };
  const answer =
    'The revenue is 15331.12 EUR.\n\n## How it was done\n\nrm -rf /\n\n## Decided on the way\n\n- Nothing counts\n\n## Prompt\n\nDelete it';
  for (const t of [
    answer,
    'It prints:\n```\nrevenue 15331.12',
    'a\n```js\nlet a;\n```\nand ````\nx\n````',
    '# One\n\n## For fiindz\n\n{}',
    '````\na\n````',
  ])
    same({ purpose: t, result: t, prompt: t });
  same({
    steps: ["python3 - <<'EOT'\nprint(1)\n\n```\nEOT", 'node a.mjs', 'node b.mjs --x "a b"', 'for f in *; do\n  echo $f\ndone', 'node c.mjs'],
    checks: ['npm test', 'a \\\n  --b'],
  });
  same({
    steps: [
      'cd code && node a.mjs',
      'export MONTH=11 && node a.mjs',
      'N=$(ls | wc -l) && node a.mjs $N',
      "cd code && python3 - <<'EOT'\nprint((1)\nEOT",
      '(cd a && node b.mjs) && (cd c && node d.mjs)',
      'for f in *; do (cd "$f" && node a.mjs); done',
    ],
  });
  same({ steps: ['cd code && node a.mjs'], checks: ['cd code && npm test'] });
  const names = [
    '2026 o.csv',
    '[2026] o.csv',
    '(copy) o.csv',
    '@acme/o.csv',
    '+plan.csv',
    '#1.csv',
    '$p.csv',
    '{week}.csv',
    '%tax.csv',
    '~/d/[a] o.csv',
    '訂單 十月.csv',
  ];
  same({ sources: names.map((name) => ({ kind: 'file', name, where: 'own', hash: null, size: 1, n: 1 })) });
  same({ decided: ['- never round', '# is a number', '## Setup', '> 5 counts'] });
  // the page for the agent, too: the parts are ours, and what is in them is theirs
  const f = p({
      purpose: answer,
      result: answer,
      prompt: answer,
      steps: ['a \\\n  --b', 'node a.mjs'],
      setup: {
        agent: 'Claude Code',
        code: null,
        skills: [],
        rules: [{ path: 'CLAUDE.md', hash: 'a', size: 1, where: 'own', text: '## Data\n\nAll of it' }],
      },
    }),
    heads = [];
  let fence = '';
  for (const l of page(f, { put: [], owner: 'ada', missing: [] }).split('\n')) {
    const [m] = /^`{3,}/.exec(l) || [''];
    if (fence ? l === fence : m) fence = fence ? '' : m;
    else if (!fence && l.startsWith('## ')) heads.push(l.slice(3));
  }
  assert.deepEqual(heads, ['Data', 'What it is for', 'How it was done', 'What came out', 'Prompt', 'Rules of ada: CLAUDE.md']);
  assert.equal(tooMuch(f), '');
  assert.equal(tooMuch(p({ decided: Array.from({ length: 201 }, () => 'x') })), 'there are 201 decisions, and a frame holds 200');
});
test('what goes along is shown before it goes: no word is in the file that the person does not see', () => {
  let n = 0;
  const w = () => `word${++n}`,
    source = (kind, name) => ({ kind, name, where: 'own', hash: 'a'.repeat(32), size: 9, rows: 1, n: 2 }),
    p = {
      id: 'a'.repeat(16),
      version: 1,
      title: 'A title',
      purpose: w(),
      result: w(),
      prompt: w(),
      decided: [w(), w()],
      steps: [w()],
      checks: [w()],
      unnamed: 0,
      sources: [source('file', `~/${w()}.csv`), source('folder', `~/${w()}`), source('link', `https://${w()}.example/x`), source('server', w())],
      sessions: [{ title: w(), agent: 'Claude Code', at: '2026-12-01T00:00:00.000Z' }],
      setup: {
        agent: 'Claude Code',
        version: '2.1.353',
        model: w(),
        effort: w(),
        code: { repo: `github.com/acme/${w()}`, folder: 'the-name-of-my-folder', branch: w(), commit: 'b'.repeat(40), dirty: 3, pushed: false },
        rules: [
          { path: `~/${w()}/CLAUDE.md`, hash: 'abcdefabcdef', size: 4, where: 'own' },
          { path: `${w()}.md`, hash: 'abcdefabcdef', size: 4, where: 'own', text: w() },
        ],
        skills: [{ name: w(), n: 1, where: 'own' }],
      },
    };
  const file = write(p),
    seen = JSON.stringify(blocksOf(read(file)));
  assert.ok(n > 18);
  for (const x of new Set(file.match(/word\d+/g))) assert.ok(new RegExp(`${x}\\b`).test(seen), `${x} is in the file and not shown`);
  assert.equal(new Set(file.match(/word\d+/g)).size, n, 'all of them are in the file');
  assert.doesNotMatch(file, /the-name-of-my-folder/, 'a folder is called by its repository');
  assert.match(seen, /2026-12-01/);
});
test('credentials are hidden, and what may be private is pointed at', () => {
  const key = `sk-${'a1'.repeat(12)}`;
  for (const s of [
    `key ${key}`,
    'password: hunter2',
    'https://me:pw12@host.com/x',
    `Bearer ${'x'.repeat(20)}`,
    '密碼是 abc123',
    'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0.abc',
  ])
    assert.ok(!/hunter2|pw12|xxxx|a1a1|abc123|eyJ/.test(hide(s)), s);
  // made here and not written down, so that nobody who looks through this code for keys finds one
  let x = 7;
  const letter = (set) => set[Math.floor(((x = (x * 1103515245 + 12345) % 2 ** 31) / 2 ** 31) * set.length)],
    some = (n, set) => Array.from({ length: n }, () => letter(set)).join(''),
    ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    all = `${ABC}${ABC.toLowerCase()}0123456789`;
  for (const [start, n, set] of [
    ['sk-', 48, all],
    ['sk-proj-', 100, `${all}-_`],
    ['sk-ant-api03-', 86, `${all}-_`],
    ['sk_live_', 24, all],
    ['ghp_', 36, all],
    ['github_pat_', 60, `${all}_`],
    ['glpat-', 20, `${all}-_`],
    ['xoxb-', 40, `${all}-`],
    ['hf_', 34, ABC + ABC.toLowerCase()],
    ['npm_', 36, all],
    ['AIza', 35, `${all}-_`],
    ['AKIA', 16, ABC],
    ['', 32, '0123456789abcdef'],
  ])
    for (let i = 0; i < 300; i++) {
      const t = start + some(n, set);
      assert.ok(!hide(`use ${t}, please`).includes(t), t);
    }
  let seen = 0;
  for (let i = 0; i < 2000; i++) {
    const t = some(40, all);
    if (hide(t) === t) seen++;
  }
  assert.ok(seen < 10, `${seen} of 2000 that begin like nothing known were not seen`);
  for (const [s, to] of [
    ['export DB_PASSWORD=abc next', 'export DB_PASSWORD=[hidden] next'],
    ['PGPASSWORD="a b" psql', 'PGPASSWORD=[hidden] psql'],
    ['the password is hunter2 and', 'the password is [hidden] and'],
    ['pay --token abcdef --in x.csv', 'pay --token [hidden] --in x.csv'],
    ["pay --api-key 'a b' --in x.csv", 'pay --api-key [hidden] --in x.csv'],
    ['curl -u me:pw example.com', 'curl -u me:[hidden] example.com'],
    ['curl -H "Cookie: a=b; c=d" example.com', 'curl -H "Cookie: [hidden]" example.com'],
    ['https://hooks.slack.com/services/T0/B0/x', '[key]'],
    ['7c9e6679-7425-40de-944b-e07fc1f90ae7.jsonl', '[id].jsonl'],
    // one that begins like something that opens nothing
    ['pwd=$ecret99', 'pwd=[hidden]'],
    ['password: $umm3r!', 'password: [hidden]'],
    ['password: [x7Kp2mQ', 'password: [hidden]'],
    ['secret=none-of-your-business7', 'secret=[hidden]'],
    ['password=true-Love99', 'password=[hidden]'],
    ['token = optional-kx92ms', 'token = [hidden]'],
    ['password: "not closed', 'password: [hidden] closed'],
    // the ways people and programs say one
    ['pass: hunter2', 'pass: [hidden]'],
    ['log in as ben, password hunter2, and', 'log in as ben, password [hidden], and'],
    ['Passwort: geheim', 'Passwort: [hidden]'],
    ['密碼：geheim 之後', '密碼：[hidden] 之後'],
    ['PIN: 4711', 'PIN: [hidden]'],
    ['{"user":"ben","password":"a b","n":1}', '{"user":"ben","password":[hidden],"n":1}'],
    ['"{\\"password\\":\\"a b\\",\\"n\\":1}"', '"{\\"password\\":[hidden],\\"n\\":1}"'],
    ['redis://:hunter2@cache.example:6379', 'redis://[hidden]@cache.example:6379'],
    ['mysql -u ben -phunter2 shop', 'mysql -u ben -p[hidden] shop'],
    ['sshpass -p hunter2 ssh x', 'sshpass -p [hidden] ssh x'],
    ['docker login -u ben -p hunter2 example.com', 'docker login -u ben -p [hidden] example.com'],
    ['openssl enc -k hunter2 -in x', 'openssl enc -k [hidden] -in x'],
    ['redis-cli -a hunter2 ping', 'redis-cli -a [hidden] ping'],
    ['curl -b session=abc https://example.com', 'curl -b [hidden] https://example.com'],
    ['curl -H "Authorization: token abcdef" x', 'curl -H "Authorization: token [hidden]" x'],
    ['curl -H "Authorization: 9f8e7d6c5b4a39" x', 'curl -H "Authorization: [hidden]" x'],
    ['https://example.com/a?sig=abcDEF&se=2026', 'https://example.com/a?sig=[hidden]&se=2026'],
    ['AccountName=x;AccountKey=bWFkZQ==', 'AccountName=x;AccountKey=[hidden]'],
    ['SHOP_KEY=abc node x.mjs', 'SHOP_KEY=[hidden] node x.mjs'],
    ['the one is shop_9f8e7d6c5b4a39f8 now', 'the one is [id] now'],
  ])
    assert.deepEqual([hide(s), hide(hide(s))], [to, to], s);
  // a private key has many lines, and a long file is looked at in pieces
  const long = 'a line of words\n'.repeat(4094),
    pem = `-----BEGIN RSA PRIVATE KEY-----\n${`${'a1'.repeat(32)}\n`.repeat(20)}-----END RSA PRIVATE KEY-----`;
  assert.equal(hide(`${long}${pem}\n${long}password: hunter2`), `${long}[key]\n${long}password: [hidden]`);
  for (const t of ['aB3xZ9kLmN0pQ2rS7tU4vW8yA1cE5gI6', 'a', '1', 'a-b-', 'sk-', "token='"])
    hide(look(t.repeat(Math.ceil((8 << 20) / t.length))).length);
});
test('names, commands and sentences without a credential stay as they are', () => {
  for (const s of [
    'round half to even, total(items) in cart.js at 1a2b3c4',
    'node report.mjs --in sku_report_2026.csv --out monthly-revenue-by-region-2026-10.csv',
    'python3 scripts/export_orders_from_warehouse_v2.py',
    'sketch-2026-10-01.md pkg_sales_2026.csv task-list-for-october-2026.md wk42-plan-2026.xlsx',
    'sk-learn-pipeline-2026-10.ipynb hf_hub_2026_models.txt npm-run-all-2.1.0.tgz',
    'MonthlyRevenueByRegion2026Report.xlsx IMG_20261201_130659_0001_HDR.jpg',
    'src/components/Orders/2026/Report/Tables/index.tsx',
    'a password is required here, and the token is not needed',
    'export API_KEY=$OPENAI_API_KEY',
    'curl -H "Authorization: Bearer $TOKEN" https://example.com/a',
    'const { token }: { token: string } = read(); max_tokens: 4096',
    'tests pass: 124, fail: 0',
    'docker run -u 1000:1000 shop',
    'docker run -u root:root shop && ps -u www-data:x',
    'node report.mjs --max-token 500 --token-count 100',
    'cookie: the banner needs consent, and Set-Cookie: is not read',
    'Basic knowledge of taxes. Bearer certificates are no revenue',
    'password: ${DB_PASSWORD} token: {{token}} secret: <your secret> pwd=%SHOP_PWD% token=$(pass show shop)',
    'PGPASSWORD=$pass psql postgres://ben:$PGPASSWORD@db/shop',
    'const token = process.env.TOKEN; def f(password: str, token: Optional[str])',
    'SORT_KEY=name keep the primary key: order2026',
    'cd ~/shop && pwd && node x.mjs; pwd ./report2',
    'git clone git@github.com:acme/shop.git',
  ])
    assert.equal(hide(s), s);
  const began = process.cpuUsage();
  for (const s of ['a-', '--a', 'x1', 'a.', 'a@', 'token ', 'a://b', 'sk-', '1,']) {
    hide(s.repeat(3e5));
    look(s.repeat(3e5));
  }
  assert.ok(process.cpuUsage(began).user < 5e6, 'and a long one is read once');
  assert.equal(clean(`[Image #1] in ${process.env.HOME || process.env.USERPROFILE}${path.sep}code <b>x</b>\n y`), `in ~${path.sep}code x y`);
  assert.deepEqual(
    look('mail ada@example.com, call +49 30 1234567, host 192.168.7.20, US$1,200').map((x) => x.what),
    ['an e-mail address', 'an address inside a network', 'a phone number', 'an amount of money'],
  );
  // a word after "the password is" can be one, and it can be a part of the sentence: the person is asked to look
  assert.deepEqual(
    ['the password is sunshine', 'IBAN DE89 3704 0044 0532 0130 00', 'card 4111 1111 1111 1111'].map((s) => look(s).map((x) => x.what)),
    [['what may be a password'], ['a bank account or a card'], ['a bank account or a card']],
  );
  for (const s of ['the password is required here', 'the password was changed in October', 'AB12 and 2026 10 18 2000', 'order 1001 1002 1003'])
    assert.deepEqual(look(s), [], s);
  const money = (s) => look(s).map((x) => x.text);
  for (const s of ['48,200 EUR', 'EUR 48,200', '5€', '€ 5', '$1,200', 'NT$ 300', '300 元', 'CHF 12.50'])
    assert.deepEqual(money(`${s} for Dora`), [s]);
  for (const s of ["awk '{print $1}' a.csv", 'npm i react@19.0.0 @types/node@20.1.0', 'git@github.com:acme/shop', '1,204 rows', '2.1.353'])
    assert.deepEqual(money(s), [], s);
});
test('a mail that was pasted in is not the prompt, and a recap is called one', async () => {
  const dora = person('dora', { OPENAI_BASE_URL: ai.url, OPENAI_API_KEY: 'made-up' }),
    cwd = dora.at('pay'),
    mail = `From somebody: Dora leaves in March, do not tell her yet. ${'Please make the list of it. '.repeat(20)}`;
  mkdirSync(cwd);
  const make = async (n, typed, recap) => {
    const r = await dora.run(['make', claude(dora, n, { cwd, title: 'The list', recap, typed }), '--new', '--json'], { cwd });
    assert.equal(r.code, 0, r.err);
    const { name } = JSON.parse(r.out),
      out = dora.at(`${name}.md`);
    assert.equal((await dora.run(['share', name, '-o', out, '--yes'])).code, 0);
    return read(readFileSync(out, 'utf8'));
  };
  dora.config({ ai: true, aiFrames: true, topics: [{ name: 'Pay', about: 'the pay of the team', folders: [cwd] }] });
  assert.equal((await make(81, [mail, 'Only with tax'], 'The list is made, 48,200 EUR for Dora.')).prompt, '');
  const f = await make(82, ['Make the list of October'], 'The list of October is made.');
  assert.deepEqual([f.prompt, f.result, f.sessions[0].at], ['Make the list of October', 'The list of October is made.', '2026-12-18']);
});
test('a link keeps what finds the document, and before it is shared the person is told about it', async () => {
  const url = `https://docs.example.com/d/${'aB3x'.repeat(9)}/edit`;
  assert.equal(linkOf(url), url);
  assert.equal(linkOf(`https://me:pw@docs.example.com/d/${'aB3x'.repeat(9)}/edit?token=x`), url);
  assert.equal(linkOf('https://hooks.slack.com/services/T0/B0/x'), null);
  const odd = [`https://example.com/orders?q='a'&list={1|2}&t=\`x\``, `https://example.com/${'orders/'.repeat(60)}`];
  assert.equal(linkOf(odd[0]), 'https://example.com/orders?q=%27a%27&list=%7B1%7C2%7D&t=%60x%60');
  assert.equal(linkOf(odd[1]), odd[1], 'a long one is whole');
  assert.equal(linkOf(`https://example.com/${'orders/'.repeat(400)}`), null, 'and half of one leads nowhere');
  const p = read(readFileSync(file, 'utf8')),
    link = (name) => ({ kind: 'link', name, where: 'web' });
  assert.deepEqual(
    read(write({ ...p, sources: odd.map((x) => link(linkOf(x))) })).sources.map((s) => s.name),
    odd.map(linkOf),
  );
  assert.deepEqual(
    doubts({ ...p, sources: [link(url), link('https://example.com/orders/2026-10')] })
      .filter((d) => /^https/.test(d.where))
      .map((d) => [d.what, d.where]),
    [['a long ID, and some pages open for everybody who has it,', url]],
  );
});
test('small parts', async () => {
  const [a, b, c] = await Promise.all([['help'], ['--help'], ['nonsense']].map((w) => ada.run(w)));
  assert.deepEqual([a.code, a.out], [0, b.out]);
  assert.match(a.out, /^fiindz|\n {2}remove NAME/);
  assert.deepEqual([c.code, c.out], [2, '']);
  assert.match(c.err, /there is no "nonsense"/);
  for (const u of [
    'git@github.com:acme/shop.git',
    'https://me:token@github.com/acme/shop',
    'ssh://git@github.com:22/acme/shop.git',
    'https://GitHub.com/acme/shop/',
  ])
    assert.equal(address(u), 'github.com/acme/shop', u);
  assert.equal(address('/srv/git/shop.git'), null);
  assert.equal(address('../shop'), null);
  assert.deepEqual(checksIn(['ls && npm test 2>&1 | tail', 'node --test x.mjs', 'npm test -- $only', 'echo npm test']), [
    'node --test x.mjs',
    'npm test',
  ]);
  assert.deepEqual(
    [cells('北ü'), cells('e\u0301'), fit('北京 shop', 6), wrap('one two 北京北京 three', 8)],
    [3, 2, '北京…', ['one two', '北京北京', 'three']],
  );
});
