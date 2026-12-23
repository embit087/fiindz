// Installs fiindz with the commands of the README, on a computer that has never seen it, uses it, and removes it with the
// commands of the README. It changes the computer it runs on, so only a test machine runs it (.github/workflows/test.yml).
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

if (!process.env.CI) throw new Error('These tests install fiindz, turn its panel on and remove both again. They are for a computer that is thrown away afterwards; there, set CI=true.');
const { platform } = process, WINDOWS = platform === 'win32', MAC = platform === 'darwin', HOME = os.homedir(), here = (f) => fileURLToPath(new URL(`../${f}`, import.meta.url));
const README = readFileSync(here('README.md'), 'utf8'), { version } = JSON.parse(readFileSync(here('package.json'), 'utf8'));
const block = (has) => README.match(new RegExp(`\`\`\`sh\\n([^\`]*${has}[^\`]*)\`\`\``))[1].trim().split('\n');
const [install, panelOn] = block(WINDOWS ? 'npm\\.cmd install' : 'github:embit087'), [panelOff, uninstall] = block('npm uninstall');
const sha = process.env.GITHUB_SHA, thisOne = (line) => line.replace(/tarball\/main$/, `tarball/${sha}`).replace(/(github:\S+)$/, `$1#${sha}`); // the commit that is tested, not main
// As it is typed. On Windows in a PowerShell that runs no scripts, as on a computer where nobody has allowed them, and in cmd.
const shells = WINDOWS ? { PowerShell: ['powershell.exe', '-NoProfile', '-ExecutionPolicy', 'Restricted', '-Command'], cmd: ['cmd.exe', '/d', '/c'] } : { sh: ['sh', '-c'] }, first = Object.keys(shells)[0];
const type = (line, shell = first) => { const [file, ...args] = shells[shell], r = spawnSync(file, [...args, line], { encoding: 'utf8', cwd: HOME, timeout: 300000, windowsVerbatimArguments: shell === 'cmd' }); console.log(`$ ${line}\n${r.stdout}${r.stderr}`); return { code: r.status, out: r.stdout, err: r.stderr }; };
const fiindz = WINDOWS ? 'fiindz.cmd' : 'fiindz', open = (port) => new Promise((done) => { const s = net.connect(port, '127.0.0.1').on('connect', () => { s.destroy(); done(true); }).on('error', () => done(false)); });
const run = (key) => execFileSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', '/v', key], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });

test('it is not here yet', () => { assert.notEqual(type(`${fiindz} --version`).code, 0); for (const d of ['.config/fiindz', '.cache/fiindz']) assert.equal(existsSync(path.join(HOME, d)), false); });
test('the first command of the README installs it', { timeout: 300000 }, () => {
  assert.ok(sha, 'GITHUB_SHA'); const line = thisOne(install); assert.ok(line.includes(sha), line);
  assert.equal(type(line).code, 0); for (const shell of Object.keys(shells)) assert.equal(type(`${fiindz} --version`, shell).out.trim(), version, shell);
});
test('--update goes to one release and the README line back to this one, with the real npm and GitHub', { timeout: 600000 }, () => {
  const old = 'v0.17.0', r = type(`${fiindz} --update ${old} --yes`); assert.equal(r.code, 0); assert.match(r.out, /fiindz 0\.17\.0 is here/); assert.equal(type(`${fiindz} --version`).out.trim(), '0.17.0');
  assert.equal(type(thisOne(install)).code, 0); assert.equal(type(`${fiindz} --version`).out.trim(), version); assert.match(type(`${fiindz} --doctor`).out, /^update +(this is the latest version|\d+\.\d+\.\d+ is out|.*nobody knows)/m);
});
test('it finds a project, its server, and stops it', { timeout: 120000 }, async (t) => {
  const shop = path.join(HOME, 'my code', 'Müller shop'); mkdirSync(shop, { recursive: true });
  writeFileSync(path.join(shop, 'package.json'), JSON.stringify({ name: 'shop', scripts: { dev: 'node server.js' } })); writeFileSync(path.join(shop, '.env'), 'PORT=45680\r\n'); writeFileSync(path.join(shop, 'server.js'), "require('http').createServer((q, r) => r.end('ok')).listen(45680, '127.0.0.1');");
  const child = spawn(process.execPath, ['server.js'], { cwd: shop, stdio: 'ignore' }); t.after(() => child.kill()); for (let i = 0; !(await open(45680)) && i < 100; i++) await new Promise((r) => setTimeout(r, 100));
  for (const shell of Object.keys(shells)) { const [row] = JSON.parse(type(`${fiindz} --json 45680`, shell).out); assert.deepEqual([path.basename(row.path), row.running, row.pid], ['Müller shop', true, child.pid], shell); }
  assert.match(type(`${fiindz} --ls`).out, /45680/); assert.match(type(`${fiindz} --doctor`).out, /AI +off/); assert.equal(type(`${fiindz} -k :45680 --yes`).code, 0); assert.equal(await open(45680), false);
});
test('the second command turns the panel on', { skip: !WINDOWS && !MAC && 'there is no panel for Linux', timeout: 300000 }, async () => {
  const r = type(panelOn); assert.equal(r.code, 0); assert.match(r.out, WINDOWS ? /panel on: press Alt\+Shift\+Z, in any program/ : /panel on: press Option\+F in any Terminal tab/);
  if (WINDOWS) { assert.match(type(`${fiindz} --doctor`).out, /panel +on · Alt\+Shift\+Z/); assert.match(run('fiindz panel'), /fiindz\.exe/); }
  else { assert.match(type(`${fiindz} --doctor`).out, /panel +on · Option\+F/); await new Promise((r) => setTimeout(r, 2000)); assert.match(execFileSync('ps', ['-A', '-o', 'comm='], { encoding: 'utf8' }), /Fiindz Panel\.app/); }
});
test('the commands under "Remove it" leave nothing running and nothing behind', { timeout: 120000 }, () => {
  const line = WINDOWS ? (l) => l.replace(/^(fiindz|npm)\b/, '$1.cmd') : (l) => l;
  if (WINDOWS || MAC) assert.equal(type(line(panelOff)).code, 0); assert.equal(type(line(uninstall)).code, 0);
  assert.notEqual(type(`${fiindz} --version`).code, 0); assert.match(README, /Then delete `\.config\/fiindz` and `\.cache\/fiindz` in your home folder/);
  if (WINDOWS) {
    assert.throws(() => run('fiindz panel')); assert.equal(execFileSync('tasklist', ['/fi', 'imagename eq fiindz.exe'], { encoding: 'utf8' }).includes('fiindz.exe'), false);
    assert.equal(existsSync(path.join(process.env.LOCALAPPDATA, 'Microsoft', 'Windows Terminal', 'Fragments', 'fiindz')), false); assert.equal(existsSync(path.join(HOME, '.cache', 'fiindz', 'windows', 'fiindz.exe')), false);
  }
  if (MAC) { assert.equal(existsSync(path.join(HOME, 'Applications', 'Fiindz Panel.app')), false); assert.doesNotMatch(execFileSync('ps', ['-A', '-o', 'comm='], { encoding: 'utf8' }), /Fiindz Panel\.app/); }
});
