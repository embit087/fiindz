// fiindz --update: what is out is asked at a stand-in for GitHub, and what installs it is a stand-in for npm, which writes down what it was
// told and puts the new version in the place of the old one. The real npm and the real GitHub are in install.test.mjs.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { newer, numbers } from '../lib/update.mjs';

const WINDOWS = process.platform === 'win32', here = (f) => fileURLToPath(new URL(`../${f}`, import.meta.url)), { version: VERSION } = JSON.parse(readFileSync(here('package.json'), 'utf8'));
const home = (WINDOWS ? realpathSync.native : realpathSync)(mkdtempSync(path.join(tmpdir(), 'fiindz-update-'))), at = (...p) => path.join(home, ...p);
const modules = at('npm', 'node_modules'), installed = path.join(modules, 'fiindz'), asked = [], NEXT = '99.1.0';
let github, answer = { tag_name: `v${NEXT}` }, status = 200;
const told = () => (existsSync(at('told.txt')) ? readFileSync(at('told.txt'), 'utf8').trim().split('\n') : []);
const kept = () => JSON.parse(readFileSync(at('.config', 'fiindz', 'config.json'), 'utf8'));
const run = (bin, args, more = {}) => new Promise((done) => execFile(process.execPath, [bin, ...args], { env: {
  ...(WINDOWS ? { USERPROFILE: home, LOCALAPPDATA: at('AppData', 'Local'), SystemRoot: process.env.SystemRoot, ComSpec: process.env.ComSpec, TEMP: process.env.TEMP, PATH: `${at('stubs')};${process.env.SystemRoot}\\System32` } : { HOME: home, PATH: `${at('stubs')}:/usr/bin:/bin:/usr/sbin:/sbin` }),
  FIINDZ_RELEASES: `http://127.0.0.1:${github.address().port}`, NO_COLOR: '1', NEXT, MODULES: modules, TOLD: at('told.txt'), ...more } }, (e, out, err) => done({ code: e?.code ?? 0, out, err })));
const fiindz = (...args) => run(path.join(installed, 'bin', 'fiindz.mjs'), args);
const fresh = () => { rmSync(at('npm'), { recursive: true, force: true }); rmSync(at('told.txt'), { force: true }); mkdirSync(installed, { recursive: true }); for (const f of ['bin', 'lib', 'panel', 'windows', 'package.json']) cpSync(here(f), path.join(installed, f), { recursive: true }); };

before(async () => {
  github = createServer((q, r) => { asked.push([q.url, q.headers['user-agent']]); r.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(answer)); });
  await new Promise((done) => github.listen(0, '127.0.0.1', done));
  mkdirSync(at('stubs'), { recursive: true });
  writeFileSync(at('stubs', 'npm.js'), `const fs = require('fs'), path = require('path'), args = process.argv.slice(2);
    if (args.join(' ') === 'root -g') { console.log(process.env.MODULES); process.exit(); }
    fs.appendFileSync(process.env.TOLD, args.join(' ') + '\\n'); if (process.env.NPM_FAILS) process.exit(7);
    const f = path.join(process.env.MODULES, 'fiindz', 'bin', 'fiindz.mjs'), v = /v(\\d+\\.\\d+\\.\\d+)$/.exec(args.at(-1))[1];
    if (!process.env.NPM_LIES) fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/const VERSION = '[^']*'/, "const VERSION = '" + v + "'"));`);
  if (WINDOWS) writeFileSync(at('stubs', 'npm.cmd'), `@"${process.execPath}" "%~dp0npm.js" %*\r\n`);
  else { writeFileSync(at('stubs', 'npm'), `#!/bin/sh\nexec "${process.execPath}" "${at('stubs', 'npm.js')}" "$@"\n`); chmodSync(at('stubs', 'npm'), 0o755); }
  fresh();
});
after(() => { github.close(); github.closeAllConnections(); rmSync(home, { recursive: true, force: true, maxRetries: 5 }); });

test('which of two versions is newer goes by the numbers, and nothing else is a version', () => {
  assert.deepEqual([['0.18.0', '0.17.0'], ['0.17.10', '0.17.9'], ['1.0.0', '0.99.99'], ['0.17.0', '0.17.0'], ['0.9.0', '0.17.0'], ['x', '0.1.0'], ['1.0.0', undefined]].map(([a, b]) => newer(a, b)), [true, true, true, false, false, false, false]);
  for (const v of ['v1.2', '1.2.3-beta', '1.2.3 && rm -rf ~', '$(id)', '', null, '1.2.3\n4']) assert.equal(numbers(v), null, String(v));
  assert.match(readFileSync(here('bin/fiindz.mjs'), 'utf8'), new RegExp(`^const VERSION = '${VERSION.replaceAll('.', '\\.')}';$`, 'm'), 'package.json and the command say the same');
});
test('it says what is out and what it would do, and does nothing before the yes', async () => {
  const r = await fiindz('--update');
  assert.equal(r.code, 2); assert.match(r.out, new RegExp(`fiindz ${NEXT}, and this is ${VERSION}[\\s\\S]*releases/tag/v${NEXT}[\\s\\S]*npm(\\.cmd)? install -g [\\s\\S]*fiindz --update --yes`));
  assert.deepEqual(asked.at(-1), ['/repos/embit087/fiindz/releases/latest', 'fiindz'], 'GitHub hears the name and nothing else'); assert.deepEqual(told(), []);
  assert.match((await fiindz('--doctor')).out, new RegExp(`^update +${NEXT} is out: fiindz --update$`, 'm'));
});
test('with the yes npm installs exactly that release, and the new one says that it is there', async () => {
  const r = await fiindz('--update', '--yes'); assert.equal(r.code, 0, r.err); assert.match(r.out, new RegExp(`fiindz ${NEXT} is here`));
  assert.deepEqual(told(), [WINDOWS ? `install -g --allow-remote=all https://github.com/embit087/fiindz/tarball/v${NEXT}` : `install -g --allow-git=all github:embit087/fiindz#v${NEXT}`]);
  assert.equal((await fiindz('--version')).out.trim(), NEXT); assert.match((await fiindz('--update')).out, /is the latest version/);
  const back = await fiindz('--update', `v${VERSION}`, '--yes'); assert.equal(back.code, 0, back.err); assert.equal((await fiindz('--version')).out.trim(), VERSION, 'and there is a way back');
});
test('what goes wrong is said, with the line to type by hand', async () => {
  fresh(); const bin = path.join(installed, 'bin', 'fiindz.mjs'), by = /By hand: npm(\.cmd)? install -g/;
  let r = await run(bin, ['--update', '--yes'], { NPM_FAILS: '1' }); assert.equal(r.code, 2); assert.match(r.err, /npm did not finish \(7\)/); assert.match(r.err, by);
  r = await run(bin, ['--update', '--yes'], { NPM_LIES: '1' }); assert.equal(r.code, 2); assert.match(r.err, new RegExp(`fiindz here is still ${VERSION.replaceAll('.', '\\.')}`)); assert.match(r.err, by);
  rmSync(at('told.txt'), { force: true });
  for (const [code, body, why] of [[403, {}, /asked too often/], [500, {}, /HTTP 500/], [200, { tag_name: 'v1.2.3; rm -rf ~' }, /did not say which version/], [200, [], /did not say which version/]]) {
    [status, answer] = [code, body]; r = await fiindz('--update', '--yes'); assert.equal(r.code, 2); assert.match(r.err, why); assert.match((await fiindz('--doctor')).out, /^update .*so nobody knows whether there is a newer one$/m);
  }
  [status, answer] = [200, { tag_name: 'v0.1.0' }]; assert.match((await fiindz('--update')).out, /is newer than the latest release, 0\.1\.0/); answer = { tag_name: `v${NEXT}` };
  r = await run(bin, ['--update'], { FIINDZ_RELEASES: 'http://127.0.0.1:9' }); assert.match(r.err, /GitHub does not answer/); assert.deepEqual(told(), []);
});
test('one that npm did not put there is left alone', async () => {
  let r = await run(bin(), ['--update', '--yes'], { MODULES: at('elsewhere') }); assert.match(r.out, /was not installed by the npm of this shell[\s\S]*npm(\.cmd)? install -g/);
  mkdirSync(path.join(installed, '.git')); r = await fiindz('--update', '--yes'); assert.match(r.out, /runs from a folder with the code, so git brings it/); assert.deepEqual(told(), []); rmSync(path.join(installed, '.git'), { recursive: true });
  function bin() { return path.join(installed, 'bin', 'fiindz.mjs'); }
});
test('nobody is asked by itself until it is turned on, and then once a day', async () => {
  const { daily } = await import('../lib/update.mjs'), n = asked.length; await fiindz('--ls'); await fiindz('--version'); assert.equal(asked.length, n);
  assert.equal(await daily({}, VERSION), null); assert.equal(asked.length, n);
  await fiindz('--update', 'daily'); assert.equal(kept().updates, true); await fiindz('--update', 'off'); assert.equal(kept().updates, false); assert.equal(asked.length, n);
  const script = `import('${new URL('../lib/update.mjs', import.meta.url)}').then(async (u) => console.log(await u.daily({ updates: true }, '${VERSION}'), await u.daily({ updates: true }, '${NEXT}')))`;
  rmSync(at('.cache', 'fiindz', 'update.json'), { force: true });
  const said = () => new Promise((done) => execFile(process.execPath, ['-e', script], { env: { HOME: home, USERPROFILE: home, SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, FIINDZ_RELEASES: `http://127.0.0.1:${github.address().port}` } }, (e, out, err) => done(out.trim() || err)));
  assert.equal(await said(), `${NEXT} null`); assert.equal(await said(), `${NEXT} null`); assert.equal(asked.length, n + 1);
});
