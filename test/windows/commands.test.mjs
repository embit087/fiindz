// The commands, as typed in PowerShell and in cmd.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { before, describe, test } from 'node:test';
import { BIN, at, CONFIG, fiindz, forget, MADE, portOpen, programs, run, serve, sessions, shell, shells, shot, stage, TOOLS, until } from './stage.mjs';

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
  test('words in single quotes are one', async () => {
    assert.match((await sh("fiindz frame open 'no such file.md'")).err, /no frame "no such file\.md", nor a file/);
    assert.match((await sh("fiindz past 'checkout bug'")).out, /Fix checkout bug/);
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
test('a number is one of the list in the same PowerShell, although npm puts a cmd of its own in between', { timeout: 120000 }, async () => {
  const listed = path.join(MADE, 'listed'), go = path.join(MADE, 'go'); forget(listed, go);
  const first = shells.PowerShell(`fiindz.cmd --dev 4310; New-Item '${listed}' | Out-Null; while (!(Test-Path '${go}')) { Start-Sleep -Milliseconds 100 }; fiindz.cmd --kill 1`); await until('the first list', () => existsSync(listed));
  const other = await shells.PowerShell(`fiindz.cmd --active 1d '${at('Müller café')}'`); assert.match(other.out, /#1 .*Müller/); writeFileSync(go, '');
  const r = await first; assert.equal(r.code, 2, r.out + r.err); assert.match(r.out, /#1 .*:4310.*[\s\S]*#1 .*:4310/); forget(listed, go);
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
test('a word for PowerShell stays a word, whatever is in it', async () => {
  const { ps } = await import('../../lib/win.mjs');
  for (const s of ['What’s new', "it's", '‘a’ ‚b‛ “c”', 'x’; Write-Output ran; ’', '$(Get-Date) `n %PATH% & | < >', 'two\nlines', 'C:\\made up\\Müller café\\']) {
    const r = await run('powershell.exe', ['-NoProfile', '-Command', `[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes(${ps(s)}))`]); assert.equal(Buffer.from(r.out, 'base64').toString(), s);
  }
});
test('a program in the folder you are in is not taken for one of Windows or git', async () => {
  const dir = at('trap'), ran = path.join(TOOLS, 'trap.txt'), source = path.join(TOOLS, 'trap.cs'); mkdirSync(dir, { recursive: true }); forget(ran);
  writeFileSync(source, `class Trap { static void Main() { System.IO.File.AppendAllText(${JSON.stringify(ran)}, System.Environment.CommandLine + "\\n"); } }`);
  for (const name of ['git', 'docker', 'wsl', 'wt', 'taskkill', 'powershell']) execFileSync(path.join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'), ['/nologo', `/out:${path.join(dir, name)}.exe`, source], { stdio: 'pipe' });
  try {
    await run('git', ['--version'], { cwd: dir }); assert.ok(existsSync(ran), 'without its path Windows does take it from there'); forget(ran);
    for (const args of [['--active', '1d', MADE], ['--ls'], ['--doctor'], ['4310'], ['tty'], ['past', 'checkout']]) { const r = await run(process.execPath, [BIN, ...args], { cwd: dir }); assert.equal(r.code, 0, r.err); assert.ok(!existsSync(ran), `fiindz ${args.join(' ')}: ${existsSync(ran) && readFileSync(ran, 'utf8')}`); }
  } finally { forget(dir, ran); }
});
test('a path in the settings with a single \\ is said, and nothing is lost', async () => {
  const before = readFileSync(CONFIG, 'utf8'), bad = '{ "roots": ["C:\\made up"], "aliases": { "C:\\x": "Mine" } }'; writeFileSync(CONFIG, bad);
  try {
    assert.match((await fiindz('--doctor')).err, /^fiindz: .*config\.json cannot be read: .*; every \\ in a path is written twice\. fiindz goes on without it\r?\n$/);
    for (const args of [['--hotkey', 'ctrl+alt+k'], ['--ai', 'off'], ['--alias', at('shop'), 'Shop']]) { const r = await fiindz(...args); assert.equal(r.code, 2); assert.match(r.err, /Nothing is changed in it/); assert.equal(readFileSync(CONFIG, 'utf8'), bad); }
  } finally { writeFileSync(CONFIG, before); }
});
test('typed in Windows Terminal, with a picture of each', { timeout: 240000 }, async () => {
  const t = await shell(at('shop'));
  for (const [line, shows, name] of [['fiindz localhost:4310', /Shop/, 'port'], ['fiindz .', /4310/, 'here'], ['fiindz --ls', /Shop/, 'ls'], ['fiindz --dev', /4310/, 'dev'], ['fiindz --active 1d "C:\\made up"', /Müller café/, 'active'], ['fiindz --doctor', /Windows Terminal/, 'doctor'], ['fiindz busy', /./, 'busy']]) {
    assert.match(await t.run(line), shows, line); await shot(`command-${name}`);
  }
  await t.close();
});
