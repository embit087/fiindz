// The lists fiindz shows in Windows Terminal itself: typed at a prompt, used with the keys, and what they do.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { ask, at, busy, CONFIG, fiindz, forget, inFront, json, keys, MACHINE, named, NPM, plain, portOpen, serve, sessions, shell, shells, shot, sleep, stage, standIn, fromStart, terminals, TOOLS, type, typing, until } from './stage.mjs';

const seen = path.join(TOOLS, 'browser.txt'), others = (w) => MACHINE.test(w.title);
const everyWindow = async () => { for (const w of await terminals()) if (w.minimized && !others(w)) await ask('show', { window: w.window, how: 9 }); };
let t, config;
const leave = (...how) => until('the prompt again', async () => /PS [^>]*>$/.test(await t.text()) || (await keys(...(how.length ? how : ['{ESC}'])), await sleep(900), false)); // out of a list, or out of Claude
before(async () => {
  await stage(); await fiindz('--panel', 'off'); await sessions(); await fiindz('--kill', ':4310', '--yes'); await serve('shop', 4310); await fiindz('--reindex'); standIn();
  config = readFileSync(CONFIG, 'utf8').replace(/^\uFEFF/, ''); // a browser that only writes down what it is given
  writeFileSync(path.join(TOOLS, 'browser.cmd'), `@echo %*>> "${seen}"\r\n`); writeFileSync(CONFIG, JSON.stringify({ ...JSON.parse(config), browser: path.join(TOOLS, 'browser.cmd') })); forget(seen);
  t = await shell(at('shop')); await t.run(`$env:PATH = '${NPM};' + $env:PATH`);
}, { timeout: 300000 });
after(async () => { if (config) writeFileSync(CONFIG, config); await t?.close(); });

test('tty: search, arrows, Enter goes to the tab', async () => {
  await t.list('fiindz tty checkout', /❯ 1 .*Fix checkout bug[\s\S]*Enter/); await shot('list-tty');
  await keys('{DOWN}'); assert.match(await t.text(), /❯ 2 /); await keys('{UP}', '{ENTER}');
  await inFront('that tab', (w) => plain(w.tab) === 'Fix checkout bug'); await shot('list-tty-went'); await typing('in that tab');
});
test('tty: without words every tab, a number, another search, Esc', async () => {
  await t.list('fiindz tty', /❯ 1 [\s\S]*Enter/); await type('3'); await until('row 3', async () => /❯ 3 /.test(await t.text()));
  await keys('{ESC}'); await type('roadmap'); await keys('{ENTER}'); await until('the other search', async () => /❯ 1 .*%.*Draft the roadmap[\s\S]*"roadmap" · /.test(await t.text())); await leave();
});
test('tty: the right tab of a minimized window comes back', async () => {
  const w = (await terminals()).find((x) => x.tabs?.map(plain).includes('Export invoices as PDF')); assert.ok(w.tabs.length > 4 && plain(w.tab) !== 'Export invoices as PDF', 'one of many, and not the one that shows'); await ask('show', { window: w.window, how: 6 });
  await t.list('fiindz tty invoice', /❯ 1 .*Export invoices as PDF[\s\S]*Enter/); await keys('{ENTER}'); await inFront('the minimized one', (x) => x.window === w.window && plain(x.tab) === 'Export invoices as PDF');
});
test('tty: a tab from the Start menu, which Windows hands to Windows Terminal', async () => {
  await fromStart('cmd.exe', '', at('billing')); await until('its tab', async () => (await named()).some((n) => /System32\\cmd\.exe$/i.test(n))); await sleep(500);
  await t.list('fiindz tty system32', /❯ 1 .*Administrator: C:.*billing[\s\S]*Enter/i); await shot('list-from-the-start-menu'); await keys('{ENTER}'); await inFront('that one', (w) => /System32\\cmd/i.test(w.tab) && /billing>/.test(w.text)); await typing('in it');
  await type('exit'); await keys('{ENTER}'); await until('it is gone', async () => !(await named()).some((n) => /System32\\cmd\.exe$/i.test(n)));
});
test('tty: Tab marks, Ctrl+G moves the marked tabs into a window that is a group', async () => {
  await t.list('fiindz tty invoice', /❯ 1 .*Export invoices as PDF[\s\S]*Enter/); await keys('{TAB}'); await type('roadmap'); await keys('{ENTER}'); await until('the other search', async () => /❯ 1 .*Draft the roadmap/.test(await t.text())); await keys('{TAB}'); await sleep(400); await shot('list-marked');
  await keys('^g'); await until('a window with the two', async () => (await terminals()).some((w) => w.tabs?.length === 2 && w.tabs.map(plain).sort().join() === 'Draft the roadmap,Export invoices as PDF'), 40);
  await until('and it is a group', async () => (await json('group')).some((g) => g.name === 'invoice' && g.tabs.length === 2));
});
test('group: Enter shows that window and minimizes the others', async () => {
  await t.list('fiindz group', /invoice[\s\S]*Enter/); await shot('list-group'); await keys('{ENTER}');
  await until('only that window', async () => { const w = (await terminals()).filter((x) => !others(x)), shown = w.filter((x) => !x.minimized); return w.length > 2 && shown.length === 1 && shown[0].tabs.map(plain).includes('Draft the roadmap'); }); await shot('list-group-shown');
  await everyWindow();
});
test('tty: Ctrl+X closes a tab, after it has asked', async () => {
  await t.list('fiindz tty cmd', /❯ 1 .*cmd\.exe[\s\S]*Enter/); await keys('^x'); await until('a question', async () => /close .*\?.*Enter yes/s.test(await t.text())); await shot('list-close-asks');
  await keys('{ENTER}'); await until('closed', async () => /closed 1 tab/.test(await t.text())); assert.ok(!(await named()).includes('Administrator: cmd.exe')); await leave();
});
test('busy: which sessions Claude is working in', async () => {
  await busy(); await t.raise(); const text = await t.run('fiindz busy'); assert.match(text, /1 of \d+ open Claude sessions working/); assert.match(text, /shop/); await shot('list-busy');
});
test('past: a session that is still open is gone to, not opened twice', async () => {
  await t.list('fiindz past menu', /❯ 1 .*Müller café menu[\s\S]*Enter/); await shot('list-past'); await keys('{ENTER}'); await inFront('its tab', (w) => /Is the menu of the café/.test(w.text) && w.window !== t.window);
});
test('past: Enter continues a closed one in this tab', async () => {
  await t.list('fiindz tty menu', /❯ 1 .*Müller café menu[\s\S]*Enter/); await keys('^x', '{ENTER}'); await until('closed', async () => /closed 1 tab/.test(await t.text())); await leave();
  await t.list('fiindz past menu', /❯ 1 .*Müller café menu[\s\S]*Enter/); await keys('{ENTER}'); await until('the same conversation in this tab', async () => /Is the menu of the café[\s\S]*correctly now/.test(await t.text()), 40); await shot('list-past-continued');
  await type('and the invoice'); await until('every key arrives', async () => /❯ and the invoice\s/.test(await t.text())); await keys('{ENTER}'); await until('an answer', async () => /Invoices now export as PDF/.test(await t.text())); await leave('^c', '^c');
});
test('past: Ctrl+X puts one into the Recycle Bin', async () => {
  const before = (await json('past', '--all')).length;
  await t.list('fiindz past menu', /❯ 1 .*Müller café menu[\s\S]*Enter/); await keys('^x'); await until('a question', async () => /delete .*\?.*Recycle Bin/s.test(await t.text())); await shot('list-delete-asks'); await keys('{ENTER}'); await until('deleted', async () => /1 session moved to the Recycle Bin/.test(await t.text())); await leave();
  assert.equal((await json('past', '--all')).length, before - 1);
});
test('artifacts: the list, a group, and Enter opens one in the browser', async () => {
  await t.list('fiindz artifacts', /❯ 1 .*Invoice exports[\s\S]*Enter/); await shot('list-artifacts'); await leave();
  await t.list('fiindz artifacts roadmap', /❯ 1 .*Spring roadmap[\s\S]*Enter/); await keys('{ENTER}'); await until('the browser', () => existsSync(seen) && /claude\.ai\/artifact\//.test(readFileSync(seen, 'utf8')));
});
test('artifacts: Ctrl+R goes to the session that made one, or goes on with it here, and so does its link', async () => {
  await t.list('fiindz artifacts architecture', /❯ 1 .*System architecture[\s\S]*Ctrl-R its session/); await keys('^r'); await until('a sentence', async () => /no session on this computer made this artifact/.test(await t.text())); await shot('list-artifact-no-session'); await leave();
  await t.list('fiindz artifacts exports', /❯ 1 .*Invoice exports[\s\S]*Ctrl-R its session/); await shot('list-artifact-session');
  for (const k of [['^x'], ['^r', '{DOWN}']]) { await keys(...k); await sleep(600); assert.match(await t.text(), /for good, on claude/, 'Enter would delete it, so it has to say that'); } await keys('{ESC}'); await until('its keys again', async () => /Ctrl-R its session/.test(await t.text())); await keys('{UP}');
  await keys('^r'); await inFront('its tab', (w) => plain(w.tab) === 'Export invoices as PDF' && w.window !== t.window); await typing('in it');
  await t.list('fiindz https://claude.ai/artifact/11111111-0000-4000-8000-000000000001', /❯ 1 .*Export invoices as PDF[\s\S]*the session that made this artifact/); await shot('list-artifact-link'); await leave();
  await t.list('fiindz tty invoice', /❯ 1 .*Export invoices as PDF[\s\S]*Enter/); await keys('^x', '{ENTER}'); await until('closed', async () => /closed 1 tab/.test(await t.text())); await leave();
  await t.list('fiindz artifacts exports', /❯ 1 .*Invoice exports[\s\S]*Ctrl-R its session/); await keys('^r'); await until('the same conversation in this tab', async () => /Export the invoice list[\s\S]*one file per month/.test(await t.text()), 40); await shot('list-artifact-continued'); await leave('^c', '^c');
});
test('-o opens what was picked from the last list, quoted or not', async () => {
  for (const [name, line] of [['PowerShell', "fiindz -o '#1'"], ['PowerShell', 'fiindz -o 1,1'], ['PowerShell', 'fiindz open :4310'], ['cmd', 'fiindz -o #1'], ['cmd', "fiindz -o '#1,#1'"]]) {
    await fiindz('--dev', '4310'); forget(seen); const r = await shells[name](line); assert.equal(r.code, 0, `${name}: ${line}: ${r.err}`); await until(`${name}: ${line}`, () => existsSync(seen) && /http:\/\/localhost:4310\//.test(readFileSync(seen, 'utf8')));
  }
});
test('-o uses the browser of Windows', async () => {
  const visits = path.join(TOOLS, 'seen-4310.txt'); forget(visits); writeFileSync(CONFIG, config);
  await t.run('fiindz -o :4310'); await until('a visit', () => existsSync(visits) && /Mozilla/.test(readFileSync(visits, 'utf8')), 60); await sleep(3000); await shot('opened-in-the-browser');
  execFileSync('powershell.exe', ['-NoProfile', '-Command', 'Get-Process msedge -ErrorAction SilentlyContinue | Stop-Process -Force; exit 0']);
});
test('"browser" in the config: another one', async () => {
  const visits = path.join(TOOLS, 'seen-4310.txt'), chrome = ['ProgramFiles', 'ProgramFiles(x86)'].map((v) => path.join(process.env[v] || '', 'Google', 'Chrome', 'Application', 'chrome.exe')).find(existsSync); assert.ok(chrome, 'Chrome is on the test machines');
  for (const name of ['chrome', chrome]) {
    forget(visits); writeFileSync(CONFIG, JSON.stringify({ ...JSON.parse(config), browser: name })); assert.equal((await fiindz('-o', ':4310')).code, 0);
    await until(`a visit by ${name}`, () => existsSync(visits) && /Chrome/.test(readFileSync(visits, 'utf8')) && !/Edg/.test(readFileSync(visits, 'utf8')), 60);
    execFileSync('powershell.exe', ['-NoProfile', '-Command', 'Get-Process chrome -ErrorAction SilentlyContinue | Stop-Process -Force; exit 0']); await sleep(800);
  }
  writeFileSync(CONFIG, config);
});
test('-k asks, and y stops the server', async () => {
  await t.list('fiindz -k :4310', /\[y\/N\]/); await shot('kill-asks'); await type('n'); await keys('{ENTER}'); await sleep(800); assert.equal(await portOpen(4310), true);
  await t.list('fiindz -k :4310', /\[y\/N\]/); await type('y'); await keys('{ENTER}'); await until('stopped', async () => /stopped/.test(await t.text())); await shot('kill-done'); assert.equal(await portOpen(4310), false); await serve('shop', 4310);
});
test('the prompt of fiindz itself, and the question before AI is turned on', async () => {
  await t.list('fiindz', /:ls|paste/); await type('4310'); await keys('{ENTER}'); await until('the project', async () => /made up\\shop/.test(await t.text())); await type(':ls'); await keys('{ENTER}'); await until('the list', async () => /\d running · open/.test(await t.text())); await shot('prompt'); await type(':q'); await keys('{ENTER}'); await until('the prompt of PowerShell', async () => /PS [^>]*>$/.test(await t.text()));
  await t.list('fiindz --ai on', /\[y\/N\]/); await shot('ai-asks'); assert.match(await t.text(), /README\s+heading, whether/, 'lines are broken between words'); await type('n'); await keys('{ENTER}'); await sleep(600); assert.match((await fiindz('--doctor')).out, /AI +off/);
});
