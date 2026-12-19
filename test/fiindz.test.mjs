// npm test: the command as a new user meets it, in an empty home folder
import { execFile, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const WINDOWS = process.platform === 'win32';
const home = (WINDOWS ? realpathSync.native : String)(mkdtempSync(path.join(tmpdir(), 'fiindz-'))), bin = fileURLToPath(new URL('../bin/fiindz.mjs', import.meta.url)); // Windows may write this folder C:\Users\RUNNER~1\…
after(() => rmSync(home, { recursive: true, force: true, maxRetries: 5 }));
const project = (name, file, text) => { const dir = path.join(home, 'code', name); mkdirSync(dir, { recursive: true }); writeFileSync(path.join(dir, file), text); return dir; };
const shop = project('shop', 'package.json', JSON.stringify({ name: 'shop', scripts: { dev: 'next dev -p 45671' }, dependencies: { next: '16' } }));
project('muller-api', 'package.json', JSON.stringify({ name: 'muller-api', scripts: { dev: 'PORT=45672 node server.js' } }));
const { SystemRoot, TEMP } = process.env, env = { ...(WINDOWS ? { USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), SystemRoot, TEMP, PATH: `${SystemRoot}\\System32;${SystemRoot}` } : { HOME: home, PATH: '/usr/bin:/bin:/usr/sbin:/sbin' }), OPENAI_API_KEY: 'not-a-key' };
const run = (...args) => new Promise((done) => execFile(process.execPath, [bin, ...args], { env }, (e, out, err) => done({ code: e?.code ?? 0, out, err })));

test('a port, a URL and a name lead to the project', async () => {
  for (const what of ['45671', 'http://localhost:45671/cart?x=1', 'shop']) assert.equal(JSON.parse((await run('--json', what)).out)[0].path, shop, what);
  assert.match((await run('mueller')).out, /muller-api/);
});
test('AI is off, also when a key is there, until it is turned on', async () => {
  assert.match((await run('--doctor')).out, /AI +off/);
  assert.equal((await run('--ai', 'on')).code, 2, 'asks first, so it needs a terminal');
  await run('--ai', 'on', '--yes');
  assert.match((await run('--doctor')).out, /AI +on/);
  await run('--ai', 'off');
  assert.equal(JSON.parse(readFileSync(path.join(home, '.config/fiindz/config.json'), 'utf8')).ai, false);
});
test('settings with a mistake in them are said, and not written over', async () => {
  const file = path.join(home, '.config/fiindz/config.json'), before = readFileSync(file, 'utf8'), bad = `${before.trim().slice(0, -1)}, }`; writeFileSync(file, bad);
  const found = await run('--json', '45671'); assert.equal(JSON.parse(found.out)[0].path, shop); assert.match(found.err, /config\.json cannot be read: .*\. fiindz goes on without it/);
  for (const args of [['--ai', 'on', '--yes'], ['--ai', 'off'], ['--alias', shop, 'The shop']]) { const r = await run(...args); assert.equal(r.code, 2, args.join(' ')); assert.match(r.err, /Nothing is changed in it/); assert.equal(readFileSync(file, 'utf8'), bad); }
  writeFileSync(file, before); assert.equal((await run('--alias', shop, 'The shop')).code, 0); assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), { ...JSON.parse(before), aliases: { [shop]: 'The shop' } });
  await run('--alias', shop); assert.equal(readFileSync(file, 'utf8'), before);
});
test('without Claude Code it says so', async () => {
  const past = await run('past', 'anything');
  assert.equal(past.code, 1); assert.match(past.out, /no Claude Code sessions/);
  assert.match((await run('artifacts')).err, /claude is not installed|sign in to Claude Code first/); // it also looks in /usr/local/bin
});
test('a server that runs is found by its port, listed and stopped', { timeout: 60000 }, async (t) => {
  const child = spawn(process.execPath, ['-e', "require('http').createServer((q, r) => r.end('ok')).listen(45673, '127.0.0.1', () => console.log('up'))"], { cwd: shop });
  t.after(() => child.kill());
  const port = '45673', ended = new Promise((done) => child.once('exit', done));
  await new Promise((up) => child.stdout.once('data', up));
  const [row] = JSON.parse((await run('--json', port)).out);
  assert.deepEqual([row?.path, row?.running, row?.pid], [realpathSync(shop), true, child.pid]);
  assert.match((await run('--ls')).out, new RegExp(port));
  await run('--kill', `:${port}`, '--yes'); await ended;
  assert.deepEqual(JSON.parse((await run('--json', port)).out), []);
});
test('the version is the one in package.json', async () => {
  assert.equal((await run('--version')).out.trim(), JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version);
});
test('a new session gets what was picked, and the folders it may read', async () => {
  const { startFrom } = await import('../lib/scope.mjs'), page = path.join(home, 'pages/a1/index.html');
  const { folder, file, args } = startFrom([
    { kind: 'artifact', title: "It's the plan", url: 'https://claude.ai/artifact/x', about: 'A plan', page }, { kind: 'artifact', title: 'No copy', url: 'https://claude.ai/artifact/y' },
    { kind: 'codebase', title: 'shop', dir: shop }, { kind: 'codebase', title: 'shop', dir: shop }, { kind: 'codebase', title: 'api', dir: path.join(home, 'code/muller-api') },
    { kind: 'session', title: 'Invoice export', dir: path.join(shop, 'src'), file: '/x/1.jsonl', prompts: ['export a csv'], recap: 'It works.' },
  ], { home, dir: path.join(home, 'scopes'), more: ['--model', 'opus'] });
  const text = readFileSync(file, 'utf8');
  assert.equal(folder, shop);
  assert.deepEqual(args.slice(args.indexOf('--add-dir') + 1), [path.dirname(file), path.join(home, 'code/muller-api'), path.dirname(page)], 'not the folder itself, nor one inside it');
  assert.deepEqual(args.slice(2, 6), ['--name', "It's the plan + No copy + shop + 2 more", '--model', 'opus']);
  assert.match(args[1], /scope\.md/);
  for (const part of ['https://claude.ai/artifact/x', 'No copy here', 'export a csv', 'It works.', '(this session runs here)']) assert.ok(text.includes(part), part);
  assert.equal(text.split('**shop**').length, 2, 'the same thing only once');
});
