// The commands, as typed in PowerShell and in cmd.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { before, describe, test } from 'node:test';
import { at, fiindz, MADE, portOpen, programs, serve, sessions, shell, shells, shot, stage } from './stage.mjs';

before(async () => { await stage(); await fiindz('--panel', 'off'); await sessions(); await fiindz('--kill', ':4310', '--yes'); await serve('shop', 4310); await fiindz('--reindex'); }, { timeout: 300000 });
const lines = (r) => r.out.trim().split(/\r?\n/);

for (const [name, sh] of Object.entries(shells)) describe(name, () => {
  test('a port, a URL, a name and a folder lead to the project', async () => {
    const path1 = async (line) => lines(await sh(`fiindz --path ${line}`))[0];
    for (const line of ['4310', ':4310', 'localhost:4310', '"http://localhost:4310/cart?x=1&y=2"', 'shop', '"C:\\MADE UP\\Shop"']) assert.equal(await path1(line), at('shop'), line);
    assert.equal(await path1('4320'), at('billing'), 'PORT in a .env with CRLF');
    // letters that are not English arrive too, in the letters this shell expects
    const there = name === 'cmd' ? (what) => `for /f "delims=" %i in ('fiindz --path ${what}') do @if exist "%i\\package.json" echo found` : (what) => `$p = fiindz --path ${what}; if (Test-Path -LiteralPath "$p\\package.json") { 'found' }`;
    for (const what of ['4330', 'muller', 'mueller', '4340', 'garden']) assert.equal((await sh(there(what))).out.trim(), 'found', what);
    for (const [what, dir] of [['4330', 'Müller café'], ['garden', '北 garden']]) assert.equal(JSON.parse((await sh(`fiindz --json ${what}`)).out)[0].path, at(dir));
    const [row] = JSON.parse((await sh('fiindz --json 4310')).out);
    assert.deepEqual([row.path, row.running, row.process], [at('shop'), true, 'node server.js -p 4310']);
    assert.equal(JSON.parse((await sh('fiindz --json .', { cwd: at('shop') })).out)[0].port, 4310);
  });
  test('--ls, --dev and --active', async () => {
    assert.match((await sh('fiindz --ls')).out, /#1 .*Shop.*4310/s);
    assert.match((await sh('fiindz --dev 4000-4500 --path')).out, /^4310\tC:\\made up\\shop$/m);
    assert.match((await sh('fiindz --active 1d', { cwd: MADE })).out, /Müller café[\s\S]*shop/);
  });
  test('busy, past and tty', async () => {
    assert.match((await sh('fiindz past checkout')).out, /Fix checkout bug/);
    assert.match((await sh('fiindz tty roadmap')).out, /Draft the roadmap/);
    assert.match((await sh('fiindz busy')).out, /^0 of \d+ open Claude sessions working/);
  });
  test('--kill stops the whole process tree', async () => {
    assert.equal(await portOpen(4310), true);
    const tree = JSON.parse(execFileSync('powershell.exe', ['-NoProfile', '-Command', "ConvertTo-Json @(Get-CimInstance Win32_Process | ? { $_.CommandLine -match 'server\\.js -p 4310|npm-cli\\.js\\\"? run dev|npm run dev' -and $_.Name -match 'node|cmd' } | % { [int]$_.ProcessId })"], { encoding: 'utf8' }));
    assert.ok(tree.length >= 3, `npm, cmd and node: ${tree}`);
    const asked = await sh('fiindz --kill :4310');
    assert.equal(asked.code, 2, 'without a terminal it only says what it would do'); assert.equal(await portOpen(4310), true);
    await sh('fiindz --ls'); // the numbers are those of the last list
    const r = await sh(name === 'cmd' ? 'fiindz --kill #1 --yes' : "fiindz --kill '#1' --yes");
    assert.equal(r.code, 0, r.out + r.err); assert.equal(await portOpen(4310), false);
    for (const pid of tree) assert.throws(() => process.kill(pid, 0), `${pid} still runs`);
    await serve('shop', 4310);
  });
});
test('--doctor', async () => {
  const { out } = await fiindz('--doctor');
  for (const part of [/windows +Windows/, /tabs +Windows Terminal \d/, /claude +.*claude\.(exe|cmd)/, /panel +off/]) assert.match(out, part);
});
test('a program that Windows does not let run is said in one sentence', async () => {
  const exe = path.join(programs()[0], 'fiindz.exe'), program = readFileSync(exe); writeFileSync(exe, 'not a program');
  try { const r = await fiindz('--ls'); assert.equal(r.code, 1); assert.match(r.err, /^fiindz: Windows did not let fiindz run the program it made here \(.*fiindz\.exe\); Smart App Control and some antivirus programs block that\r?\n$/); } finally { writeFileSync(exe, program); }
  assert.equal((await fiindz('--ls')).code, 0);
});
test('typed in Windows Terminal, with a picture of each', { timeout: 240000 }, async () => {
  const t = await shell(at('shop'));
  for (const [line, shows, name] of [['fiindz localhost:4310', /Shop/, 'port'], ['fiindz .', /4310/, 'here'], ['fiindz --ls', /Shop/, 'ls'], ['fiindz --dev', /4310/, 'dev'], ['fiindz --active 1d "C:\\made up"', /Müller café/, 'active'], ['fiindz --doctor', /Windows Terminal/, 'doctor'], ['fiindz busy', /./, 'busy']]) {
    assert.match(await t.run(line), shows, line); await shot(`command-${name}`);
  }
  await t.close();
});
