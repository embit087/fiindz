// Projects and sessions inside Linux (WSL), seen from fiindz on Windows. wsl.ps1 makes the Linux first.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { ask, at, CLAUDE, fiindz, inFront, json, keys, named, panel, plain, run, shell, shot, sleep, stage, terminals, type, until } from './stage.mjs';

const LINUX = '\\\\wsl.localhost\\Ubuntu\\home\\me', there = (line) => execFileSync('wsl.exe', ['-d', 'Ubuntu', '-e', 'bash', '-lc', line], { encoding: 'utf8', env: { ...process.env, WSL_UTF8: '1' } }).trim();
const inside = (dir, line) => spawn('powershell.exe', ['-NoProfile', '-Command', `Start-Process wsl.exe '-d Ubuntu --cd "${dir}" -e bash -lc "${line}"' -WindowStyle Hidden`], { stdio: 'ignore' });
const garden = () => until('the server in Linux', async () => JSON.parse((await fiindz('--json', '4350')).out)[0]?.running, 40);
const tabs = () => json('tty');
let t;
before(async () => {
  await stage(); await fiindz('--panel', 'off');
  if (!there('pgrep -f "[a]pi.mjs 4598" || true')) inside('/home/me', 'node api.mjs 4598');
  if (!there('pgrep -f "[n]ode server.js" || true')) inside('/home/me/garden', 'npm run dev'); await garden();
  if (!(await named()).includes('Fix checkout bug in Linux') && !there('pgrep -x claude || true')) {
    const tab = (dir, line) => run('wt.exe', ['-w', 'linux', 'new-tab', 'wsl.exe', '-d', 'Ubuntu', '--cd', dir, '-e', 'bash', '-lic', line]);
    await tab('/home/me/garden', "claude 'Please fix the checkout bug'"); await until('its title', async () => (await named()).includes('Fix checkout bug'), 60);
    await tab('/home/me/Müller büro', "claude 'Is the menu of the café 北 ok'"); await until('its title', async () => (await named()).includes('Müller café menu'), 60);
  }
  await fiindz('--reindex'); t = await shell(at('shop'));
}, { timeout: 300000 });
after(async () => { await t?.close(); });

test('a port in Linux leads to the project in Linux', async () => {
  const [row] = JSON.parse((await fiindz('--json', '4350')).out); assert.deepEqual([row.path, row.running], [`${LINUX}\\garden`, true]); assert.match(String(row.pid), /^Ubuntu:\d+$/);
  assert.match((await fiindz('--ls')).out, /Garden.*Ubuntu:~\/garden/i); assert.equal(JSON.parse((await fiindz('--json', `${LINUX}\\garden`)).out)[0].port, 4350);
  assert.match((await fiindz('--active', '1d', LINUX)).out, /garden/i); assert.match(await t.run('fiindz --ls'), /Ubuntu:~\/garden/); await shot('wsl-ls');
});
test('--doctor names the Linux that runs', async () => assert.match((await fiindz('--doctor')).out, /wsl +Ubuntu \(running\)/));
test('the open sessions in Linux, and Enter goes to one', async () => {
  const all = await tabs(); assert.ok(all.some((x) => x.title === 'Fix checkout bug' && x.folder === `${LINUX}\\garden`), JSON.stringify(all)); assert.ok(all.some((x) => x.title === 'Müller café menu' && x.folder === `${LINUX}\\Müller büro`));
  await t.list('fiindz tty checkout', /❯ 1 .*Fix checkout bug.*Ubuntu:~\/garden[\s\S]*Enter/); await shot('wsl-tty'); await keys('{ENTER}'); await inFront('the tab with Linux', (w) => plain(w.tab) === 'Fix checkout bug' && /Please fix the checkout bug/.test(w.text)); await shot('wsl-went');
});
test('a past session in Linux goes on in this tab, with every key', async () => {
  await t.list('fiindz tty menu', /❯ 1 .*Müller café menu[\s\S]*Enter/); await keys('^x', '{ENTER}'); await until('closed', async () => /closed 1 tab/.test(await t.text())); await keys('{ESC}', '{ESC}'); await until('the prompt', async () => /PS [^>]*>$/.test(await t.text()));
  await t.list('fiindz past menu', /❯ 1 .*Müller café menu.*Ubuntu:~\/Müller büro[\s\S]*Enter/); await keys('{ENTER}'); await until('the conversation', async () => /Is the menu of the café[\s\S]*correctly now/.test(await t.text()), 40);
  await type('and the invoice'); await keys('{ENTER}'); await until('an answer', async () => /❯ and the invoice\s[\s\S]*Invoices now export as PDF/.test(await t.text())); await shot('wsl-past'); await keys('^c', '^c'); await until('the prompt', async () => /PS [^>]*>$/.test(await t.text()));
});
test('a session in Linux that was in a frame goes on with the fiindz in there, which knows its limits', async () => {
  const id = '00000000-0000-4000-8000-0000000000f1', dir = '/home/me/.config/fiindz/frames/visits/ben-monthly-revenue-v1', folder = LINUX + dir.slice(8).replaceAll('/', '\\'), kept = `${LINUX}\\.claude\\projects\\${dir.replace(/[^A-Za-z0-9]/g, '-')}`;
  for (const d of [folder, kept, `${LINUX}\\.local\\bin`]) mkdirSync(d, { recursive: true });
  const row = (o) => `${JSON.stringify({ cwd: dir, sessionId: id, version: '2.1.353', timestamp: new Date().toISOString(), ...o })}\n`;
  writeFileSync(`${kept}\\${id}.jsonl`, row({ type: 'user', message: { role: 'user', content: 'What was the turnover of November?' } }) + row({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: '33,407.87 EUR.' }] } }) + row({ type: 'custom-title', customTitle: 'Turnover of November' }));
  writeFileSync(`${LINUX}\\.local\\bin\\fiindz`, '#!/bin/bash\necho "$PWD: $*" > ~/went; echo it went on\n'); there('chmod +x ~/.local/bin/fiindz'); // stands in for the one in Linux
  const went = async (how) => { await until(`it goes on ${how}`, () => there('cat ~/went 2> /dev/null || true') === `${dir}: frame resume ${id}`, 40); there('rm ~/went'); }, prompt = () => until('the prompt', async () => /PS [^>]*>$/.test(await t.text()));
  const [found] = await json('past', 'turnover of November'); assert.equal(found.sessionId, id); assert.match(found.resume, new RegExp(`^wsl -d '?Ubuntu'? --cd '?${dir.replaceAll('.', '\\.')}'? -e bash -lic 'fiindz frame resume ${id}'$`));
  await t.list('fiindz past turnover', /❯ 1 .*Turnover of November[\s\S]*Enter/); await keys('{ENTER}'); await went('in this tab'); await prompt();
  await run(process.execPath, ['--input-type=module', '-e', `const w = await import(${JSON.stringify(new URL('../../lib/win.mjs', import.meta.url).href)}); await w.newTab(${JSON.stringify(folder)}, ['fiindz', 'frame', 'resume', '${id}']);`]);
  await went('in a new tab'); await inFront('that tab', (w) => /it went on/.test(w.text)); await type('exit'); await keys('{ENTER}'); await until('only the tab of before', async () => (await terminals()).find((w) => w.window === t.window)?.tabs.length === 1);
  there('rm ~/.local/bin/fiindz');
});
test('the panel: a tab in a folder of Linux, and a new session there with the paths of Linux', async () => {
  assert.equal((await fiindz('--panel', 'on')).code, 0);
  const see = (what, f, s = 20) => until(`the panel: ${what}`, async () => { const p = await panel(); return p && f(p) && p; }, s), first = (p) => p.rows[0]?.name.split(', ')[0].toLowerCase(), open = async () => { await ask('other'); await keys('%+z'); await see('open', (p) => p.rows.length && p.typing && !/…$/.test(p.note)); await keys('{RIGHT}', '{RIGHT}'); await see('the codebases', (p) => p.list === 'Codebases' && !/…$/.test(p.note)); await type('garden'); await see('garden', (p) => first(p) === 'garden' && /Ubuntu:~\/garden/.test(p.rows[0].name)); };
  await open(); await shot('wsl-panel'); await keys('{ENTER}'); await inFront('a prompt of Linux in that folder', (w) => /me@.*:~\/garden\$/.test(w.text)); await shot('wsl-new-tab'); await type('exit'); await keys('{ENTER}');
  await open(); await keys('^s'); await see('picked', (p) => /1 codebase/.test(p.note)); await keys('{ENTER}'); await inFront('Claude in Linux, told what to read', async (w) => { if (/Yes, add it/.test(w.text)) { await keys('{DOWN}', '{ENTER}'); await sleep(1500); } return /Read \/mnt\/c\/.*scope\.md/.test(w.text.replace(/\s+/g, ' ')) && !/Yes, add it/.test(w.text); }); await shot('wsl-started');
  await keys('^c', '^c'); await inFront('the prompt of Linux', (w) => /\$ *$/.test(w.text.trimEnd())); await type('exit'); await keys('{ENTER}'); await until('only the tab of before', async () => (await terminals()).find((w) => w.window === t.window)?.tabs.length === 1);
  await fiindz('--panel', 'off');
});
test('a file in Linux has no Recycle Bin: it says so and keeps the file', async () => {
  const before = (await json('past', '--all')).length; const text = await t.list('fiindz past menu', /Müller café menu.*Ubuntu:[\s\S]*Enter/), [, row] = text.match(/(\d+) │ Müller café menu +│ Ubuntu:/); await type(row); await until('its row', async () => new RegExp(`❯ ${row} .*Ubuntu:`).test(await t.text())); await keys('^x'); await until('a question', async () => /delete/.test(await t.text())); await keys('{ENTER}'); await until('why not', async () => /there is no Recycle Bin on/.test(await t.text())); await shot('wsl-no-recycle-bin');
  await keys('{ESC}', '{ESC}'); await until('the prompt', async () => /PS [^>]*>$/.test(await t.text())); assert.equal((await json('past', '--all')).length, before);
});
test('Claude Code only in Linux, not on Windows', async () => {
  renameSync(CLAUDE, `${CLAUDE}.off`); try { assert.match((await fiindz('--doctor')).out, /claude +in Ubuntu/); } finally { renameSync(`${CLAUDE}.off`, CLAUDE); }
});
test('--kill stops a server in Linux', async () => {
  const r = await fiindz('--kill', ':4350', '--yes'); assert.equal(r.code, 0, r.out + r.err); assert.match(r.out, /stopped/); assert.equal(there('pgrep -f "[n]ode server.js" || true'), ''); inside('/home/me/garden', 'npm run dev'); await garden();
});
test('a Linux that does not run is left alone', async () => {
  execFileSync('wsl.exe', ['--shutdown']); await sleep(3000); const running = () => { try { return execFileSync('wsl.exe', ['--list', '--running', '--quiet'], { encoding: 'utf8', env: { ...process.env, WSL_UTF8: '1' }, stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };
  assert.equal(running(), ''); for (const a of [['--ls'], ['tty'], ['busy'], ['past']]) await fiindz(...a); assert.match((await fiindz('--doctor')).out, /wsl +Ubuntu \(stopped: its sessions are not listed\)/); assert.equal(running(), '');
});
