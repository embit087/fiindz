// npm test: what goes to OpenAI, to Gemini or to Jev, and when. This is the table under "What leaves your computer" in the manual, as a test.
import { execFile, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { inTerminal } from './terminal.mjs';

const WINDOWS = process.platform === 'win32', KEY = 'sk-made-up-0000000000000000', LINK = 'https://claude.ai/artifact/11111111-0000-4000-8000-000000000001';
const home = (WINDOWS ? realpathSync.native : String)(mkdtempSync(path.join(tmpdir(), 'fiindz-ai-'))), bin = fileURLToPath(new URL('../bin/fiindz.mjs', import.meta.url)), sentTo = path.join(home, 'sent.txt');
after(() => rmSync(home, { recursive: true, force: true, maxRetries: 5 }));
beforeEach(() => rmSync(sentTo, { force: true }));
const write = (file, text, mode) => { const to = path.join(home, file); mkdirSync(path.dirname(to), { recursive: true }); writeFileSync(to, text, { mode }); return to; };
const { SystemRoot, TEMP } = process.env, env = { ...(WINDOWS ? { USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), SystemRoot, TEMP, PATH: `${SystemRoot}\\System32;${SystemRoot}` } : { HOME: home, PATH: '/usr/bin:/bin:/usr/sbin:/sbin' }), LANG: 'en_US.UTF-8', OPENAI_API_KEY: KEY, SENT: sentTo, NODE_OPTIONS: `--import ${new URL('answers.mjs', import.meta.url)}` };
const run = (more, ...args) => new Promise((done) => execFile(process.execPath, [bin, ...args], { env: { ...env, ...more } }, (e, out, err) => done({ code: e?.code ?? 0, out, err })));
const sent = () => (existsSync(sentTo) ? readFileSync(sentTo, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : []);

const until = async (f) => { for (let i = 0; i < 100; i++) { const x = f(); if (x) return x; await new Promise((r) => setTimeout(r, 100)); } throw new Error('waited 10 s'); };

const shoes = path.dirname(write('code/shoes-shop/package.json', '{ "name": "web-7", "description": "Where people buy them", "scripts": { "dev": "SAFE=1234 next dev -p 45681" } }')); write('code/shoes-shop/README.md', '# Northlight shoes\n\nThe key is under the mat.\n');
write('code/shoes-repair/package.json', '{ "name": "web-8", "scripts": { "dev": "SAFE=1234 next dev -p 45681" } }'); write('code/shoes-repair/README.md', '# Shoes and bags, repaired\n'); write('code/shoes-repair/.env', 'PORT=45681 # 1234\nSAFE=1234\n');
const session = (id, ...said) => write(`.claude/projects/-shoes/${id}.jsonl`, said.map((content, i) => `${JSON.stringify({ type: i % 2 ? 'assistant' : 'user', cwd: shoes, entrypoint: 'cli', timestamp: `2026-11-03T09:0${i}:00Z`, message: { role: i % 2 ? 'assistant' : 'user', content } })}\n`).join(''));
session('aaaaaaaa-0000-4000-8000-000000000000', 'Give the accountant a CSV of the laces we sold', 'Done, it is in reports.'); session('bbbbbbbb-0000-4000-8000-000000000000', 'Why is the size chart upside down', 'It was the print style sheet.');
const names = path.join(home, '.cache/fiindz/names.json'), has = (text, words, not) => { for (const w of words) assert.ok(text.includes(w), `has ${w}`); for (const w of not) assert.ok(!text.includes(w), `does not have ${w}`); };

test('off, as it is at first: nothing, also with a key there', async () => {
  for (const args of [['past', 'spreadsheet download'], ['shoes'], ['web-7'], ['45681']]) await run({}, ...args, '--json');
  assert.deepEqual(sent(), []);
});
test('on: a search of past sessions sends the words you type, and nothing of a session', async () => {
  assert.equal((await run({}, '--ai', 'on', '--yes')).code, 0);
  const [first] = JSON.parse((await run({}, 'past', 'spreadsheet download', '--json')).out), [{ what, key, asked }, ...more] = sent();
  assert.match(first.title, /^Give the accountant a CSV/, 'found by a word that nobody typed'); assert.deepEqual([what, key, asked.input, asked.store, more.length], ['responses', `Bearer ${KEY}`, 'spreadsheet download', false, 0]); assert.match(asked.instructions, /The sessions are in \w/);
  has(JSON.stringify(asked), [], ['accountant', 'laces', 'size chart', 'reports', 'shoes', home]);
});
test('on: the link of an artifact, and everything with --no-ai or FIINDZ_AI=0, sends nothing', async () => {
  for (const args of [['past', LINK], [LINK], ['past', 'spreadsheet download', '--no-ai'], ['shoes', '--no-ai'], ['45681', '--no-ai']]) await run({}, ...args, '--json');
  for (const args of [['past', 'spreadsheet download'], ['shoes']]) await run({ FIINDZ_AI: '0' }, ...args, '--json');
  assert.deepEqual(sent(), []);
});
test('on: two projects that could be meant send folder, package name, heading and where the port is set, but no line of a file', async () => {
  const fields = ['id', 'path', 'package_name', 'readme_heading', 'running', 'git_worktree_or_copy', 'last_modified', 'evidence'], questions = (name) => sent().filter((x) => x.asked.text?.format.name === name).map((x) => JSON.parse(x.asked.input));
  for (const [asks, query] of [['shoes', 'shoes'], ['45681', 'localhost:45681']]) {
    const found = JSON.parse((await run({}, asks, '--json')).out); assert.deepEqual([found.length, found[0].ai?.reason], [2, 'it sells shoes'], asks);
    const asked = questions('rank_projects').find((x) => x.query === query); assert.deepEqual([Object.keys(asked), Object.keys(asked.candidates[0])], [['query', 'candidates'], fields]); has(JSON.stringify(asked.candidates), ['web-7', 'web-8', 'Northlight shoes', ':45681 from package.json › dev', ':45681 from .env'], ['1234', 'SAFE', 'next dev', 'mat', 'accountant']);
    await until(() => existsSync(names)); // it asks for those in the background
  }
  const asked = questions('name_projects'), [{ projects }] = asked; assert.equal(asked.length, 1, 'and the names, once');
  assert.deepEqual(Object.keys(projects[0]), ['id', 'folder', 'parent_folders', 'package_name', 'readme_heading', 'page_title', 'description', 'suggested']); has(JSON.stringify(projects), ['web-7', 'Where people buy them'], ['1234', 'SAFE', 'next dev', 'mat', 'accountant']);
});
test('on, at the prompt: --no-ai holds for its line, and a word that only looks like it is no search', { skip: WINDOWS && 'the prompt there is tested in test/windows' }, async () => {
  const count = []; const then = (keys) => () => { count.push(sent().length); return keys; }, found = /2 matches|web-7[^]*web-8|shoes-repair/;
  const { said, left } = await inTerminal(`"${process.execPath}" "${bin}"`, [[/paste|:ls/, 'shoes --no-ai\r'], [found, then('shoes\r')], [/top pick|it sells shoes/, then('shoes --no-ia\r')], [/there is no option --no-ia/, then(':q\r')], [/./]], env);
  assert.equal(left, 0, said.join('\n---\n')); assert.equal(count[0], 0, 'nothing for the first one'); assert.ok(count[1] > 0, 'the next line asks again'); assert.equal(count[2], count[1]);
});
test('on: a project that has its name sends nothing when it is found again', async () => {
  const [row] = JSON.parse((await run({}, 'web-7', '--json')).out); assert.deepEqual([row.name, row.path], ['Northlight', shoes]);
  assert.deepEqual(sent(), []);
});
test('on: the link of an artifact in the open tabs or the groups sends nothing either', { skip: process.platform !== 'darwin' && 'macOS: it needs a Terminal, which is made up here' }, async () => {
  write('stubs/osascript', `#!/bin/sh\necho '${JSON.stringify({ id: [7], shown: [true], bounds: [{}], tty: [['/dev/ttys901']], title: [['laces']], mini: [false], front: [true] })}'\n`, 0o755); write('.cache/fiindz/groups.json', '[{"name":"laces","ids":[7]}]');
  for (const [what, query, so] of [['tty', LINK, 0], ['group', LINK, 0], ['tty', 'laces', 1], ['group', 'laces', 2]]) { await run({ PATH: `${home}/stubs:${env.PATH}` }, what, query, '--json'); assert.equal(sent().length, so, `${what} ${query}`); }
});
test('on: a search of the open tabs sends title, folder, recap and prompts, without the credentials in them', async () => {
  process.env.SENT = sentTo; await import('./answers.mjs'); const { rankByDecisions } = await import('../lib/tty.mjs');
  const typed = { claude: true, typed: 2, cwd: shoes, usedAt: '2026-11-03T09:00:00Z' }, tabs = [{ ...typed, title: 'Size chart', reply: 'It is the right way up now', prompts: ['turn it around'] }, { ...typed, title: 'Money, password: hunter2', recap: 'Waiting for the bank', reply: 'I have asked', prompts: ['why is the refund late'] }, { title: 'zsh', cwd: home, process: 'top' }];
  for (const [id, what] of [['openai', 'decisions'], ['gemini', 'decisions'], ['jev', 'systemone']]) {
    rmSync(sentTo, { force: true });
    const { rows } = await rankByDecisions(tabs, 'money back', { id, key: KEY }), [one, ...more] = sent(), text = JSON.stringify(one.asked);
    assert.deepEqual([one.to, one.what, one.key, more.length, rows[0].tab.title, rows[0].score, rows[1].score], [id, what, id === 'gemini' ? KEY : `Bearer ${KEY}`, 0, tabs[1].title, 1, 0]);
    has(text, ['Size chart', 'turn it around', 'It is the right way up now', 'Waiting for the bank', 'why is the refund late', 'running top', 'money back', `It is now ${new Date().getFullYear()}-`], ['hunter2', 'I have asked']);
  }
});
test('more tabs than Jev or Gemini can read at once: it is asked about them in parts, then which of the best ones it is', async () => {
  const { rankByDecisions } = await import('../lib/tty.mjs'), many = Array.from({ length: 90 }, (_, i) => ({ claude: true, typed: 9, cwd: shoes, usedAt: '2026-11-03T09:00:00Z', title: `第${i}件`, prompts: Array.from({ length: 9 }, () => `${i === 71 ? 'refund' : 'laces'} ${'庫存報表每個月自動寄給倉庫'.repeat(9)}`) }));
  for (const [id, from, to] of [['jev', 5, 8], ['gemini', 3, 3]]) {
    rmSync(sentTo, { force: true }); const { rows } = await rankByDecisions(many, 'money back', { id, key: KEY }), asked = sent().map((x) => Object.keys(x.asked.questions));
    assert.deepEqual([rows.length, rows[0].tab, rows[0].score, rows[1].score], [90, many[71], 1, 0]); assert.equal(asked.flat().filter((q) => /^T/.test(q)).length, 90); assert.deepEqual(asked.filter((q) => q.includes('forward')), [['forward', 'reverse']]);
    assert.ok(asked.length >= from && asked.length <= to, `${id}: ${asked.length} requests`);
    process.env.MOST = 9000; // what if its count is another one than ours
    const dense = many.map((t) => ({ ...t, prompts: t.prompts.map((p) => p.replace(/[庫存報表每個月自動寄給倉庫]/g, 'x9')) })), again = await rankByDecisions(dense, 'money back', { id, key: KEY }); delete process.env.MOST;
    assert.deepEqual([again.rows.length, again.rows[0].tab, again.rows[0].score], [90, dense[71], 1]);
  }
});
test('when OpenAI says no, it says why and matches words', async () => {
  for (const [REFUSE, why] of [['401', /HTTP 401 Incorrect API key/], ['429', /HTTP 429 Your credit balance is too low/]]) {
    const r = await run({ REFUSE }, 'past', 'size chart', '--json'); assert.match(r.err, why); assert.match(r.err, /searching only for the words you typed/); assert.match(JSON.parse(r.out)[0].title, /size chart/);
  }
  const r = await run({ REFUSE: '401' }, 'shoes'); assert.match(r.err, /AI step skipped \(HTTP 401.*showing the exact results only/); assert.match(r.out, /web-7|shoes/i);
});
const config = path.join(home, '.config/fiindz/config.json'), kept = () => JSON.parse(readFileSync(config, 'utf8'));
for (const { id, name, whose, what: at, model, env: variable, file, auth } of [
  { id: 'gemini', name: 'Gemini', whose: 'Google', what: 'decisions', model: 'gemini-decision-2', env: 'GEMINI_API_KEY', file: 'geminiKeyFile', auth: (key) => key },
  { id: 'jev', name: 'Jev', whose: 'TypeSafe, the company behind Jev', what: 'systemone', model: 'jev-1.16.0', env: 'TYPESAFE_API_KEY', file: 'jevKeyFile', auth: (key) => `Bearer ${key}` },
]) {
  const KEYS = { [variable]: `made-up-${id}` }, free = /With a key of the free tier Google uses what is sent/;
  test(`${name} in place of OpenAI: it says what goes to whom, and waits for a yes of its own although AI is on`, async () => {
    writeFileSync(config, JSON.stringify({ ...kept(), ai: true, aiWith: undefined })); const no = await run(KEYS, '--ai', id); assert.equal(no.code, 2); assert.match(no.err, new RegExp(`run fiindz --ai ${id} in a terminal, or add --yes`)); assert.equal(kept().aiWith, undefined);
    has(no.out.replace(/\s+/g, ' '), [`AI is on, with OpenAI. With ${name} fiindz sends this to ${whose}, with your key:`, 'looking up a project', 'searching the open tabs', 'sorting your sessions', 'making a frame', `${name} decides here and writes nothing.`, 'nothing is sent for these two'], ['naming a project', 'which languages you use', 'sends this to OpenAI']); assert.equal(free.test(no.out.replace(/\s+/g, ' ')), id === 'gemini');
    const show = await run(KEYS, '--ai'); has(show.out.replace(/\s+/g, ' '), ['AI is on, with OpenAI. fiindz sends this to OpenAI, with your key:', 'naming a project', 'to ask another one: fiindz --ai gemini, fiindz --ai jev'], ['decides here', 'free tier']);
    assert.match((await run(KEYS, '--ai', id, '--yes')).out, new RegExp(`AI is on, with ${name} · key from env ${variable}`)); assert.deepEqual([kept().ai, kept().aiFrames, kept().aiWith], [id, true, id], 'a fiindz from before 0.17 takes a name for off, and does not ask OpenAI');
    assert.ok((await run(KEYS, '--doctor')).out.includes(`on · model ${model} · key from env ${variable} · used for ties, loose queries and open tabs, and for frames`));
    assert.ok((await run({}, '--doctor')).out.includes(`off (no key: set "${file}" in the config or ${variable})`)); // the key for OpenAI is there
    assert.match((await run({}, '--ai', id, '--yes')).out.replace(/\s+/g, ' '), new RegExp(`AI is on, with ${name}, but there is no key: .*There is one for OpenAI: fiindz --ai openai`));
    write(`${id}.txt`, `made-up-${id}\n`); writeFileSync(config, JSON.stringify({ ...kept(), [file]: `~/${id}.txt` })); assert.match((await run({}, '--doctor')).out, new RegExp(`key from ~[/\\\\]${id}\\.txt`));
    assert.deepEqual(sent(), []);
  });
  test(`with ${name}: two projects that could be meant send the same as before, to ${name} alone. It names none, and other words are not asked for`, async () => {
    rmSync(names, { force: true });
    for (const [asks, query] of [['shoes', 'shoes'], ['45681', 'localhost:45681']]) {
      const found = JSON.parse((await run({}, asks, '--json')).out); assert.deepEqual([found.length, found[0].path, found[0].ai], [2, shoes, { confidence: 1, reason: null }]);
      const [{ to, what, key, asked }, ...more] = sent(); assert.deepEqual([to, what, key, asked.model, Object.keys(asked.questions), more.length], [id, at, auth(`made-up-${id}`), model, ['P1', 'P2', 'forward', 'reverse'], 0]);
      has(JSON.stringify(asked), [`types \\"${query}\\"`, 'web-7', 'web-8', 'Northlight shoes', ':45681 from package.json › dev', ':45681 from .env'], ['1234', 'SAFE', 'next dev', 'mat', 'accountant', home]); rmSync(sentTo);
    }
    assert.match((await run({}, '45681')).out, /AI tie-break · top pick 100%\s/); rmSync(sentTo);
    const past = JSON.parse((await run({}, 'past', 'spreadsheet download', '--json')).out); assert.equal(past.filter((r) => r.top).length, 0); assert.match(JSON.parse((await run({}, 'past', 'laces', '--json')).out)[0].title, /laces/);
    assert.deepEqual(sent(), []); assert.equal(existsSync(names), false);
  });
  test(`with ${name}: the open tabs, the groups and the panel`, { skip: process.platform !== 'darwin' && 'macOS: it needs a Terminal, which is made up here', timeout: 60000 }, async (t) => {
    const PATH = `${home}/stubs:${env.PATH}`;
    for (const [what, so] of [['tty', 1], ['group', 2]]) { const r = await run({ PATH }, what, 'laces', '--json'); assert.equal(r.code, 0, r.err); assert.equal(sent().length, so, what); } assert.deepEqual([...new Set(sent().map((x) => x.to))], [id]);
    rmSync(sentTo); const child = spawn(process.execPath, [bin, 'tty', '--serve'], { env: { ...env, PATH }, stdio: ['pipe', 'pipe', 'ignore'] }); t.after(() => child.kill()); let out = ''; child.stdout.on('data', (d) => { out += d; });
    const answer = (n) => until(() => out.split('\n').slice(0, -1).map((l) => JSON.parse(l)).find((m) => m.type === 'rows' && m.id === n && m.final)), ask = (n, q, mode) => { child.stdin.write(`${JSON.stringify({ id: n, q, mode })}\n`); return answer(n); };
    const tabs = await ask(1, 'laces', 'tabs'); assert.deepEqual([tabs.ranked, tabs.note, sent().length], [true, undefined, 1]);
    const past = await ask(2, 'laces', 'past'); assert.deepEqual([past.plain, past.note?.includes('OpenAI') || false, sent().length], [true, false, 1]); child.stdin.end();
  });
  test(`when ${name} says no, it says why and goes by itself`, async () => {
    const r = await run({ REFUSE: '401' }, 'shoes'); assert.match(r.err, new RegExp(`AI step skipped \\(${name} does not know this key\\); showing the exact results only`)); assert.match(r.out, /web-7|shoes/i);
  });
}
test('a tab that Gemini does not read is left out of the question, and when it is the search it does not read, words are matched', async () => {
  const { rankByDecisions } = await import('../lib/tty.mjs'), who = { id: 'gemini', key: KEY }, tab = (title) => ({ claude: true, typed: 2, cwd: shoes, usedAt: '2026-11-03T09:00:00Z', title, prompts: ['go on'] }), tabs = ['laces', 'BLOCKED refund', 'refund', 'soles'].map(tab);
  const { rows } = await rankByDecisions(tabs, 'money back', who); assert.deepEqual([rows.length, rows[0].tab, rows[0].score, rows.filter((r) => r.score).length], [4, tabs[2], 1, 1]); assert.ok(sent().length <= 6, `${sent().length} requests`);
  await assert.rejects(rankByDecisions(tabs.map((t) => ({ ...t, title: `BLOCKED ${t.title}` })), 'money back', who), { refused: true });
});
test('back to OpenAI, and a service that fiindz does not know is never asked', async () => {
  assert.match((await run({}, '--ai', 'openai', '--yes')).out, /AI is on, with OpenAI · key from env OPENAI_API_KEY/); assert.equal(kept().aiWith, 'openai'); await run({}, 'shoes', '--json'); assert.deepEqual([...new Set(sent().map((x) => x.to))], ['openai']);
  await until(() => existsSync(names)); rmSync(sentTo); writeFileSync(config, JSON.stringify({ ...kept(), aiWith: 'jeff' }));
  assert.match((await run({}, '--doctor')).out, /AI +off \("aiWith" in the config has to be "openai", "gemini" or "jev", and not "jeff"\)/); for (const args of [['shoes'], ['past', 'spreadsheet download']]) await run({ TYPESAFE_API_KEY: 'made-up-jev', GEMINI_API_KEY: 'made-up-gemini' }, ...args, '--json'); assert.deepEqual(sent(), []);
});
