// npm test: the command as a new user meets it, in an empty home folder
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const home = mkdtempSync(path.join(tmpdir(), 'fiindz-')), bin = fileURLToPath(new URL('../bin/fiindz.mjs', import.meta.url));
after(() => rmSync(home, { recursive: true, force: true }));
const project = (name, file, text) => { const dir = path.join(home, 'code', name); mkdirSync(dir, { recursive: true }); writeFileSync(path.join(dir, file), text); return dir; };
const shop = project('shop', 'package.json', JSON.stringify({ name: 'shop', scripts: { dev: 'next dev -p 45671' }, dependencies: { next: '16' } }));
project('muller-api', 'package.json', JSON.stringify({ name: 'muller-api', scripts: { dev: 'PORT=45672 node server.js' } }));
const run = (...args) => new Promise((done) => execFile(process.execPath, [bin, ...args], { env: { HOME: home, PATH: '/usr/bin:/bin:/usr/sbin:/sbin', OPENAI_API_KEY: 'not-a-key' } }, (e, out, err) => done({ code: e?.code ?? 0, out, err })));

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
test('without Claude Code it says so', async () => {
  const past = await run('past', 'anything');
  assert.equal(past.code, 1); assert.match(past.out, /no Claude Code sessions/);
  assert.match((await run('artifacts')).err, /claude is not installed/);
});
test('the version is the one in package.json', async () => {
  assert.equal((await run('--version')).out.trim(), JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version);
});
