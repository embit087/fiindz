// npm test: what goes to OpenAI, and when. This is the table under "What leaves your computer" in the manual, as a test.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const WINDOWS = process.platform === 'win32', KEY = 'sk-made-up-0000000000000000', LINK = 'https://claude.ai/artifact/11111111-0000-4000-8000-000000000001';
const home = (WINDOWS ? realpathSync.native : String)(mkdtempSync(path.join(tmpdir(), 'fiindz-ai-'))), bin = fileURLToPath(new URL('../bin/fiindz.mjs', import.meta.url)), sentTo = path.join(home, 'sent.txt');
after(() => rmSync(home, { recursive: true, force: true, maxRetries: 5 }));
beforeEach(() => rmSync(sentTo, { force: true }));
const write = (file, text, mode) => { const to = path.join(home, file); mkdirSync(path.dirname(to), { recursive: true }); writeFileSync(to, text, { mode }); return to; };
const { SystemRoot, TEMP } = process.env, env = { ...(WINDOWS ? { USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), SystemRoot, TEMP, PATH: `${SystemRoot}\\System32;${SystemRoot}` } : { HOME: home, PATH: '/usr/bin:/bin:/usr/sbin:/sbin' }), LANG: 'en_US.UTF-8', OPENAI_API_KEY: KEY, SENT: sentTo, NODE_OPTIONS: `--import ${new URL('openai.mjs', import.meta.url)}` };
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
test('on: a project that has its name sends nothing when it is found again', async () => {
  const [row] = JSON.parse((await run({}, 'web-7', '--json')).out); assert.deepEqual([row.name, row.path], ['Northlight', shoes]);
  assert.deepEqual(sent(), []);
});
test('on: the link of an artifact in the open tabs or the groups sends nothing either', { skip: process.platform !== 'darwin' && 'macOS: it needs a Terminal, which is made up here' }, async () => {
  write('stubs/osascript', `#!/bin/sh\necho '${JSON.stringify({ id: [7], shown: [true], bounds: [{}], tty: [['/dev/ttys901']], title: [['laces']], mini: [false], front: [true] })}'\n`, 0o755); write('.cache/fiindz/groups.json', '[{"name":"laces","ids":[7]}]');
  for (const [what, query, so] of [['tty', LINK, 0], ['group', LINK, 0], ['tty', 'laces', 1], ['group', 'laces', 2]]) { await run({ PATH: `${home}/stubs:${env.PATH}` }, what, query, '--json'); assert.equal(sent().length, so, `${what} ${query}`); }
});
test('on: a search of the open tabs sends title, folder, recap and prompts, without the credentials in them', async () => {
  process.env.SENT = sentTo; await import('./openai.mjs'); const { rankByDecisions } = await import('../lib/tty.mjs');
  const typed = { claude: true, typed: 2, cwd: shoes, usedAt: '2026-11-03T09:00:00Z' }, tabs = [{ ...typed, title: 'Size chart', reply: 'It is the right way up now', prompts: ['turn it around'] }, { ...typed, title: 'Money, password: hunter2', recap: 'Waiting for the bank', reply: 'I have asked', prompts: ['why is the refund late'] }, { title: 'zsh', cwd: home, process: 'top' }];
  const { rows } = await rankByDecisions(tabs, 'money back', KEY), [{ what, asked }] = sent(), text = JSON.stringify(asked);
  assert.deepEqual([what, rows[0].tab.title, rows[0].score, rows[1].score], ['decisions', tabs[1].title, 1, 0]);
  has(text, ['Size chart', 'turn it around', 'It is the right way up now', 'Waiting for the bank', 'why is the refund late', 'running top', 'money back', `It is now ${new Date().getFullYear()}-`], ['hunter2', 'I have asked']);
});
test('when OpenAI says no, it says why and matches words', async () => {
  for (const [REFUSE, why] of [['401', /HTTP 401 Incorrect API key/], ['429', /HTTP 429 Your credit balance is too low/]]) {
    const r = await run({ REFUSE }, 'past', 'size chart', '--json'); assert.match(r.err, why); assert.match(r.err, /searching only for the words you typed/); assert.match(JSON.parse(r.out)[0].title, /size chart/);
  }
  const r = await run({ REFUSE: '401' }, 'shoes'); assert.match(r.err, /AI step skipped \(HTTP 401.*showing the exact results only/); assert.match(r.out, /web-7|shoes/i);
});
