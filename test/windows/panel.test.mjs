// The panel: its key from another program, every list, every key, the mouse, and a picture of each.
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { before, test } from 'node:test';
import { ask, at, BIN, CONFIG, fiindz, forget, front, inFront, json, keys, MACHINE, named, otherProgram, OWN, panel, plain, programs, run, serve, sessions, shot, sleep, stage, standIn, terminals, TOOLS, type, typing, until } from './stage.mjs';

const KEY = '%+z', titles = (p) => p.rows.map((r) => r.name.split(', ')[0]), on = (p) => p.rows.findIndex((r) => /highlighted/.test(r.status)), marked = (p) => p.rows.filter((r) => /marked/.test(r.status)).map((r) => r.name.split(', ')[0]);
const see = (what, test, seconds = 15) => until(`the panel: ${what}`, async () => { const p = await panel(); return p && test(p) && p; }, seconds);
const gone = () => until('the panel to close', async () => !(await panel()), 10);
const open = async (key = KEY) => { if (await panel()) { await keys('{ESC}', '{ESC}', '{ESC}', '{ESC}'); await gone(); } await otherProgram(); await keys(key); return see('open with its rows', (p) => p.rows.length && p.typing && !/…$/.test(p.note)); }; // at first it shows those of the last time
const list = async (name) => { for (let i = 0; i < 8 && (await panel()).list !== name; i++) await keys('{RIGHT}'); return see(`the list ${name}`, (p) => p.list === name && !/…$/.test(p.note)); };
const search = async (words, first) => { await type(words); return see(`${first} first`, (p) => titles(p)[0] === first && /match$/.test(p.note)); };

before(async () => {
  await stage(); await fiindz('--panel', 'off'); await sessions(); await fiindz('--kill', ':4310', '--yes'); await serve('shop', 4310); await fiindz('--reindex');
  standIn(); // artifacts without an account, and claude as npm installs it
}, { timeout: 300000 });

test('a key that another program has is refused, and says so', async () => {
  assert.equal(await ask('take', { mods: 5, key: 0x5A }), true); // Alt+Shift+Z
  const r = await fiindz('--panel', 'on');
  assert.equal(r.code, 2); assert.match(r.err, /Alt\+Shift\+Z is used by Windows or another program; choose another key: fiindz --hotkey ctrl\+alt\+k/);
  await ask('free');
  for (const [bad, why] of [['z', /not a key fiindz can use/], ['shift+z', /not a key fiindz can use/], ['ctrl+alt+enter', /not a key fiindz can use/]]) assert.match((await fiindz('--hotkey', bad)).err, why);
});
test('--panel on starts it, now and at every sign-in', async () => {
  const r = await fiindz('--panel', 'on');
  assert.equal(r.code, 0, r.err); assert.match(r.out, /press Alt\+Shift\+Z, in any program/);
  assert.match(execFileSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', '/v', 'fiindz panel'], { encoding: 'utf8' }), /REG_SZ\s+".*\\fiindz\.exe" panel\r/);
  assert.match((await fiindz('--doctor')).out, /panel +on · Alt\+Shift\+Z/);
});
test('the line that Windows keeps for the sign-in starts it', async () => {
  const line = execFileSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', '/v', 'fiindz panel'], { encoding: 'utf8' }).match(/REG_SZ\s+(".*)\r/)[1], on = async () => /panel +on ·/.test((await fiindz('--doctor')).out);
  assert.ok(line.length < 260, 'Windows leaves out longer ones'); execFileSync('taskkill', ['/f', '/im', 'fiindz.exe'], { stdio: 'ignore' }); await until('it to be gone', async () => !(await on()));
  execFileSync(process.env.ComSpec, ['/d', '/s', '/c', `"start "" ${line}"`], { cwd: 'C:\\', windowsVerbatimArguments: true, stdio: 'ignore' }); await until('the panel', on); await open(); await keys('{ESC}'); await gone();
});
test('the key opens it over any program, and Esc gives the keyboard back', async () => {
  const p = await open();
  assert.equal(p.list, 'Open tabs'); assert.deepEqual(new Set(titles(p).filter((t) => !OWN.test(t))), new Set(['Draft the roadmap', 'Müller café menu', 'Export invoices as PDF', 'Fix checkout bug', 'Claude Code', 'Administrator: cmd.exe']));
  await shot('panel-open');
  await type('abc'); assert.equal((await panel()).text, 'abc'); assert.equal(await ask('otherText'), '');
  await keys('{ESC}'); assert.equal((await panel()).text, ''); await keys('{ESC}'); await gone();
  assert.equal((await front()).title, 'Another program'); await type('back'); assert.equal(await ask('otherText'), 'back');
  await open(); await keys(KEY); await gone(); assert.equal((await front()).title, 'Another program', 'the same key closes it');
  for (const times of [12, 13]) { await otherProgram(); await ask('hold', { times }); await sleep(600); assert.ok(await panel(), `held, with ${times} repeats, it opens once`); await keys('{ESC}', '{ESC}'); await gone(); }
});
test('the search', async () => {
  await open();
  await search('checkout', 'Fix checkout bug'); await shot('panel-search');
  await keys('{BACKSPACE}'); assert.equal((await panel()).text, 'checkou');
  await keys('{ESC}'); await search('rounded', 'Fix checkout bug'); // what Claude said last is searched too
  await keys('{ESC}'); await type('zebra'); await see('no match', (p) => p.note === 'no tab mentions this'); await shot('panel-no-match');
  await keys('{ESC}'); await type('北'); await see('a Chinese word', (p) => titles(p)[0] === 'Müller café menu' && /match$/.test(p.note));
});
test('over Windows Terminal it opens in the middle of that window, and Esc goes back to it', async () => {
  await open(); await search('checkout', 'Fix checkout bug'); await keys('{ENTER}'); await gone(); await inFront('the terminal', (x) => plain(x.tab) === 'Fix checkout bug');
  const w = await front(); await keys(KEY); const p = await see('open with its rows', (x) => x.rows.length && x.typing && !/…$/.test(x.note)), middle = ({ at: [x, y, wide, high] }) => [x + wide / 2, y + high / 2];
  middle(w).forEach((v, i) => assert.ok(Math.abs(v - middle(p)[i]) < 12, `${middle(w)} and ${middle(p)}`)); assert.ok(!titles(p).includes('Fix checkout bug'), 'without a search the tab you are in is not in the list');
  await search('menu', 'Müller café menu'); await shot('panel-over-terminal'); await keys('{ESC}', '{ESC}'); await gone(); assert.equal((await front()).window, w.window); await typing('after Esc');
});
test('the arrows', async () => {
  const { rows } = await open(), n = rows.length;
  assert.equal(on(await panel()), 0);
  await keys('{DOWN}', '{DOWN}'); assert.equal(on(await panel()), 2); await shot('panel-arrows');
  await keys('{UP}'); assert.equal(on(await panel()), 1);
  await keys('{UP}', '{UP}'); await see('the last row', (p) => /highlighted/.test(p.rows.at(-1).status)); await keys('{DOWN}'); await see('the first row again', (p) => on(p) === 0);
  await keys('{PGDN}'); await see('six rows on', (p) => on(p) === Math.min(6, n - 1)); await keys('{PGUP}'); await see('back', (p) => on(p) === 0);
  for (const name of ['Past sessions', 'Codebases', 'Groups', 'Frames', 'Inbox', 'Artifacts', 'Open tabs']) { await keys('{RIGHT}'); await see(name, (p) => p.list === name); }
  await keys('{LEFT}'); await see('around the other way', (p) => p.list === 'Artifacts');
});
test('Enter goes to the tab: by its title, one renamed by hand, and one of two with the same title', async () => {
  for (const [words, title, shows] of [['checkout', 'Fix checkout bug', /Please fix the checkout bug/], ['menu', 'Müller café menu', /Is the menu of the café/], ['roadmap', 'Draft the roadmap', /Write the roadmap/]]) {
    await open(); await search(words, title); await keys('{ENTER}'); await gone(); await inFront(title, (w) => shows.test(w.text)); await typing(`in ${title}`);
    await open(); await search(words, title); await keys('{ENTER}'); await gone(); await inFront(`${title} again, which is the tab that shows in its window`, (w) => shows.test(w.text)); await typing(`in ${title}, again`);
  }
  await open(); await keys('checkout{ENTER}'); await gone(); await inFront('Enter at once, before the list has settled', (w) => /Please fix the checkout bug/.test(w.text)); await typing('after a quick Enter');
  for (const folder of ['twins', '北 garden']) {
    const p = await open(), i = p.rows.findIndex((r) => r.name.startsWith(`Claude Code, ${at(folder)}`)); assert.ok(i >= 0, folder);
    await keys(...Array(i).fill('{DOWN}')); await see(folder, (x) => on(x) === i); await keys('{ENTER}'); await gone(); await inFront(folder, (w) => w.text.includes(at(folder))); await typing(`in ${folder}`);
  }
  await shot('panel-went');
});
test('a number picks a row, Ctrl and a number goes there at once, and so does a click', async () => {
  const p = await open(), at3 = titles(p)[2];
  await type('3'); await see('row 3', (x) => on(x) === 2 && x.rows.length === p.rows.length); await keys('{ENTER}'); await gone(); await inFront('the third tab', (w) => plain(w.tab) === at3);
  const q = await open(), i = titles(q).indexOf(at3); await keys(`^${i + 1}`); await gone(); await inFront('the same tab', (w) => plain(w.tab) === at3);
  const r = await open(), j = titles(r).indexOf('Fix checkout bug'); await ask('click', { at: r.rows[j].at }); await gone(); await inFront('the clicked tab', (w) => plain(w.tab) === 'Fix checkout bug');
});
test('opened again while the tab that was chosen is still on its way, it stays and keeps the keyboard', { timeout: 120000 }, async () => {
  const again = async (name) => { const p = await open(); await keys(`^${titles(p).indexOf(name) + 1}`); await gone(); await keys(KEY); for (let i = 0; i < 12; i++) { await sleep(200); assert.ok(await panel(), `${name}: gone after ${(i + 1) * 200} ms`); } };
  for (const name of ['Draft the roadmap', 'Fix checkout bug', 'Draft the roadmap', 'Fix checkout bug']) {
    await again(name); await type('inv'); await see('what is typed then', (p) => p.text === 'inv' && p.typing); await keys('{ESC}', '{ESC}'); await gone(); await inFront('the tab that was chosen', (w) => plain(w.tab) === name); await typing(`in ${name}, after Esc`);
  }
  // a click on the terminal closes it, also then
  const { window } = await front(); await ask('show', { window, how: 3 }); await sleep(500); await again('Draft the roadmap'); const [x, y, w, h] = (await terminals()).find((t) => t.window === window).at;
  await ask('click', { at: [Math.round(x + w / 2), y + h - 60] }); await gone(); await sleep(1500); assert.equal(await panel(), null); assert.equal((await front()).window, window); await ask('show', { window, how: 9 });
  // the tab is there, and has been looked at. Now another window that comes to the front closes the panel, also one of Windows Terminal, as with Alt+Tab
  await sleep(1500); await open(); await ask('raise', { window }); await gone(); assert.equal((await front()).window, window);
});
test('opened again while a new tab is on its way: a click in the panel does not close it, and Esc goes to that tab', { timeout: 120000 }, async () => {
  const prompt = `PS ${at('北 garden')}>`, there = async () => (await terminals(true)).some((w) => w.text?.includes(prompt)); assert.ok(!(await there()));
  await open(); await list('Codebases'); await type('4340'); await see('by its port', (p) => titles(p)[0].toLowerCase().includes('garden')); await keys('{ENTER}'); await gone(); await sleep(300); await keys(KEY); // no hand is faster
  const { at: [x, y] } = await see('there again', (p) => p.typing); await ask('click', { at: [x + 200, y + 24] }); await until('the new tab', there, 40); await sleep(1500); assert.ok(await panel(), 'the panel is still there');
  await keys('{ESC}', '{ESC}'); await gone(); await inFront('the new tab', (w) => w.text.includes(prompt)); await typing('in the new tab'); await type('exit'); await keys('{ENTER}'); await until('that tab to be closed', async () => !(await there()));
});
test('Tab marks, and Ctrl+Enter moves the marked tabs into a window that is a group', async () => {
  await open(); await search('invoice', 'Export invoices as PDF');
  await keys('^{ENTER}'); await see('what matches is marked', (p) => marked(p).join() === 'Export invoices as PDF');
  await keys('{ESC}'); await see('the marks stay', (p) => p.text === '' && marked(p).length === 1);
  const p = await panel(), i = titles(p).indexOf('Draft the roadmap'); for (let n = 0; n < 12 && on(await panel()) !== i; n++) await keys('{DOWN}');
  await keys('{TAB}'); await see('two marks', (x) => marked(x).length === 2 && x.keys.some((k) => /group 2 as “invoice”/.test(k))); await shot('panel-marked');
  await keys('^{ENTER}'); await gone();
  await until('a window with the two', async () => (await terminals()).some((w) => w.tabs?.length === 2 && w.tabs.map(plain).sort().join() === 'Draft the roadmap,Export invoices as PDF'), 40); await shot('panel-grouped');
  await until('and it is a group', async () => (await json('group')).some((g) => g.name === 'invoice' && g.tabs.length === 2));
});
test('another program comes to the front while tabs are moved: it gets no Enter', { timeout: 90000 }, async () => {
  const ids = (await json('tty')).filter((t) => ['Draft the roadmap', 'Export invoices as PDF'].includes(t.title)).map((t) => t.tty.replace('pane', '')); assert.equal(ids.length, 2); await otherProgram(); const { window } = await front();
  let said; const moved = run(path.join(programs()[0], 'fiindz.exe'), ['move', ...ids]).then((r) => { said = JSON.parse(r.out); }); while (!said) { await ask('raise', { window }).catch(() => {}); await sleep(100); } await moved;
  assert.equal(await ask('otherText'), ''); if (said.ok === false) assert.match(said.why, /^(another program came to the front, so the other tabs stay where they are|the command palette of Windows Terminal did not open)/);
  for (const w of await terminals()) if (w.tabs?.map(plain).some((t) => ['Draft the roadmap', 'Export invoices as PDF'].includes(t))) { await ask('raise', { window: w.window }); await keys('{ESC}', '{ESC}'); } // what it left open there
  assert.equal((await json('tty')).filter((t) => ['Draft the roadmap', 'Export invoices as PDF'].includes(t.title)).length, 2);
});
test('the groups: Enter shows that window and minimizes the others', async () => {
  await open(); const p = await list('Groups'); assert.ok(titles(p).includes('invoice')); await shot('panel-groups');
  await type('invoice'); await see('found', (x) => titles(x)[0] === 'invoice' && /match$/.test(x.note)); await keys('{ENTER}'); await gone();
  await until('only that window', async () => { const w = (await terminals()).filter((x) => !MACHINE.test(x.title)), shown = w.filter((x) => !x.minimized); return w.length > 1 && shown.length === 1 && shown[0].tabs.map(plain).includes('Draft the roadmap'); });
  await shot('panel-group-shown'); await typing('in the group');
  for (const w of await terminals()) if (w.minimized && !MACHINE.test(w.title)) await ask('show', { window: w.window, how: 9 });
});
test('two panes in one tab: Enter goes to the one that was meant, and neither can take the other with it', async () => {
  const half = path.join(TOOLS, 'half.txt'), program = path.join(programs()[0], 'fiindz.exe'), cmd = (title, name) => ['cmd.exe', '/k', `title ${title}& set half=${name}`];
  for (const [left, right] of [['left half', 'right half'], ['twin half', 'twin half']]) {
    await run('wt.exe', ['-w', 'halves', 'new-tab', '-d', at('shop'), ...cmd(left, 'left'), ';', 'split-pane', '-V', '-d', at('billing'), ...cmd(right, 'right'), ';', 'new-tab', '-d', at('shop'), 'cmd.exe', '/k', 'title whole tab']);
    const ours = async () => (await json('tty')).filter((x) => / half$/.test(x.title)), both = await until('both panes', async () => { const all = await ours(); return all.length === 2 && all; }), id = (folder) => both.find((x) => x.folder === at(folder)).tty.replace('pane', '');
    for (const [folder, name] of [['shop', 'left'], ['billing', 'right'], ['billing', 'right'], ['shop', 'left']]) {
      forget(half); execFileSync(program, ['focus', id(folder)]); await type(`echo %half%> "${half}"`); await keys('{ENTER}');
      assert.equal((await until(`an answer from the ${name} half`, () => existsSync(half) && readFileSync(half, 'utf8').trim())), name);
    }
    for (const folder of ['shop', 'billing']) { const [said] = JSON.parse(execFileSync(program, ['close', id(folder)], { encoding: 'utf8' })); assert.match(said.why, /another pane/); assert.equal((await ours()).length, 2, 'both are still there'); }
    await open(); await type('half'); await see('both', (p) => titles(p).filter((x) => / half$/.test(x)).length === 2); await keys('{ENTER}'); await gone(); await inFront('a half', (w) => / half$/.test(w.title)); forget(half); await type(`echo %half%> "${half}"`); await keys('{ENTER}'); await until('one of them', () => existsSync(half));
    await type('exit'); await keys('{ENTER}'); const [rest] = await until('the other one alone', async () => { const all = await ours(); return all.length === 1 && all; }); execFileSync(program, ['close', rest.tty.replace('pane', '')]); await until('no halves', async () => !(await ours()).length);
    execFileSync(program, ['close', (await json('tty')).find((x) => /whole tab$/.test(x.title)).tty.replace('pane', '')]);
  }
});
test('Ctrl+Backspace closes tabs, after it has asked', async () => {
  await open(); await type('cmd'); await see('the cmd tab', (p) => titles(p)[0] === 'Administrator: cmd.exe' && /match$/.test(p.note));
  await keys('^{BACKSPACE}'); const p = await see('a question', (x) => /to remove/.test(x.rows[0].status)); assert.ok(p.keys.includes('Enter close “Administrator: cmd.exe”'), p.keys.join()); assert.equal(p.note, 'what runs there stops'); await shot('panel-close-asks');
  await keys('{ESC}', '{ESC}'); await see('kept', (x) => !x.rows.some((r) => /to remove/.test(r.status))); assert.ok((await named()).includes('Administrator: cmd.exe'));
  await type('cmd'); await see('again', (x) => titles(x)[0] === 'Administrator: cmd.exe' && /match$/.test(x.note)); await keys('^{BACKSPACE}', '{ENTER}');
  await see('closed', (x) => !titles(x).includes('Administrator: cmd.exe') && /closed/.test(x.note)); assert.ok(!(await named()).includes('Administrator: cmd.exe')); await shot('panel-closed-one');
});
const SPARE = /spare (one|two)$/, spares = async () => (await json('tty')).filter((t) => SPARE.test(t.title)), picked = (p) => p.rows.filter((r) => /picked/.test(r.status)).length, has = (p, key) => p.keys.includes(key);
// Both of them, picked with Ctrl+S. Each step is seen before the next key
const pickTwo = async () => {
  await open(); await type('spare'); await see('both', (p) => titles(p).slice(0, 2).every((t) => SPARE.test(t)) && /^2 of .* match$/.test(p.note));
  await keys('^s'); await see('one is picked', (p) => picked(p) === 1); await keys('{DOWN}'); await see('the next one', (p) => on(p) === 1); await keys('^s'); return see('two are picked', (p) => picked(p) === 2);
};
const twoMore = async (window) => { for (const name of ['one', 'two']) await run('wt.exe', ['-w', window, 'new-tab', '-d', at('shop'), 'cmd.exe', '/k', `title spare ${name}`]); await until('two more tabs', async () => (await spares()).length === 2, 40); };
test('tabs that no search finds together: picked with Ctrl+S, Ctrl+Enter asks for a name, and they are a group', { timeout: 180000 }, async () => {
  await twoMore('made-up');
  let p = await pickTwo(); assert.ok(has(p, 'Ctrl+Enter group 2') && has(p, 'Ctrl+Backspace close 2'), p.keys.join()); await shot('panel-picked-two');
  await keys('^{ENTER}'); p = await see('the box is for a name', (x) => x.text === '' && has(x, 'Enter move 2 to their own window, without a name')); assert.ok(has(p, 'Esc back'), p.keys.join()); await shot('panel-name-asked');
  await type('Month end'); await see('the name, and the same rows', (x) => has(x, 'Enter group 2 as “Month end”') && x.rows.length === p.rows.length); await keys('{LEFT}'); assert.equal((await panel()).list, 'Open tabs', 'Left is for the text now'); await shot('panel-name');
  await keys('{ESC}'); await see('the search is back, and both are picked', (x) => x.text === 'spare' && picked(x) === 2); await keys('^{ENTER}'); await see('asked again', (x) => x.text === ''); await type('Month end'); await see('the name again', (x) => has(x, 'Enter group 2 as “Month end”'));
  await keys('{ENTER}'); await gone(); await until('a window with the two', async () => (await terminals()).some((w) => w.tabs?.length === 2 && w.tabs.every((x) => SPARE.test(plain(x)))), 40); await shot('panel-named-group');
  await until('and it is a group with that name', async () => (await json('group')).some((g) => g.name === 'Month end' && g.tabs.length === 2));
});
test('Ctrl+S picks several, Ctrl+Backspace closes them all, after it has asked once', { timeout: 120000 }, async () => {
  await pickTwo(); await keys('^{BACKSPACE}'); const p = await see('one question for both', (x) => has(x, 'Enter close 2 tabs')); assert.equal(picked(p), 0); assert.equal(p.rows.filter((r) => /to remove/.test(r.status)).length, 2); assert.equal(p.note, 'what runs there stops'); await shot('panel-close-two');
  await keys('{ESC}'); await see('Esc clears the search first', (x) => x.text === '' && has(x, 'Enter close 2 tabs')); await keys('{ESC}'); await see('kept, and still picked', (x) => has(x, 'Enter start Claude with these 2') && has(x, 'Ctrl+Backspace close 2')); assert.equal((await spares()).length, 2);
  await keys('^{BACKSPACE}'); await see('the question again', (x) => has(x, 'Enter close 2 tabs')); await keys('{ENTER}'); await see('closed, and nothing is picked', (x) => /closed/.test(x.note) && picked(x) === 0); await shot('panel-closed-two'); await until('both to be gone', async () => !(await spares()).length);
});
// With its last tab the window goes too, and Windows takes the one behind it to the front: another program, and not always at the same moment
test('the panel stays when a whole window closes under it', { timeout: 240000 }, async () => {
  for (const window of ['made-up-1', 'made-up-2', 'made-up-3']) {
    await twoMore(window); await pickTwo(); await keys('^{BACKSPACE}'); await see('the question', (x) => has(x, 'Enter close 2 tabs')); await keys('{ENTER}'); await see('closed, and still there', (x) => /closed/.test(x.note) && picked(x) === 0);
    await until('both to be gone', async () => !(await spares()).length); await sleep(1000); assert.ok((await panel())?.typing, `${window}: the panel has the keyboard`);
  }
});
test('a past session goes on in a new tab', async () => {
  const [{ tty, sessionId }] = (await json('tty', 'checkout')).filter((t) => t.title === 'Fix checkout bug');
  execFileSync(path.join(programs()[0], 'fiindz.exe'), ['close', tty.replace('pane', '')]); await until('its tab to be gone', async () => !(await named()).includes('Fix checkout bug'));
  await open(); await list('Past sessions'); await shot('panel-past'); await search('checkout', 'Fix checkout bug'); await keys('{ENTER}'); await gone();
  await inFront('the same conversation', (w) => /Please fix the checkout bug/.test(w.text) && /rounded twice/.test(w.text)); await shot('panel-continued');
  await until('the same session', async () => (await json('tty', 'checkout')).some((t) => t.sessionId === sessionId));
});
test('a shell that goes to another folder when it starts: the session is still in its own', async (t) => {
  const its = ['WindowsPowerShell', 'PowerShell'].map((n) => path.join(os.homedir(), 'Documents', n, 'profile.ps1')); t.after(() => forget(...its));
  for (const f of its) { mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, 'Set-Location C:\\Windows\r\n'); }
  const [{ tty }] = (await json('tty', 'checkout')).filter((x) => x.title === 'Fix checkout bug'); execFileSync(path.join(programs()[0], 'fiindz.exe'), ['close', tty.replace('pane', '')]); await until('its tab to be gone', async () => !(await named()).includes('Fix checkout bug'));
  await open(); await list('Past sessions'); await search('checkout', 'Fix checkout bug'); await keys('{ENTER}'); await gone(); await inFront('the same conversation', (w) => /Please fix the checkout bug/.test(w.text) && /rounded twice/.test(w.text));
  await until('its folder', async () => (await json('tty', 'checkout')).find((x) => x.title === 'Fix checkout bug')?.folder === at('shop'));
});
test('a past session is deleted into the Recycle Bin', async () => {
  const bin = () => execFileSync('powershell.exe', ['-NoProfile', '-Command', '(New-Object -ComObject Shell.Application).Namespace(10).Items() | % Name'], { encoding: 'utf8' });
  const [{ tty, sessionId }] = (await json('tty', 'menu')).filter((t) => t.title === 'Müller café menu'); // the one renamed by hand
  execFileSync(path.join(programs()[0], 'fiindz.exe'), ['close', tty.replace('pane', '')]); await until('its tab to be gone', async () => !(await named()).includes('My own name'));
  await open(); await list('Past sessions'); await search('menu', 'Müller café menu');
  await keys('^{BACKSPACE}'); const p = await see('a question', (x) => /to remove/.test(x.rows[0].status)); assert.equal(p.note, 'it goes to the Recycle Bin'); await shot('panel-delete-asks');
  const turned = (off) => execFileSync('powershell.exe', ['-NoProfile', '-Command', `$v = (Get-CimInstance Win32_Volume | ? DriveLetter -eq 'C:').DeviceID -replace '.*(\\{.*\\}).*', '$1'; $k = "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\BitBucket\\Volume\\$v"; if (-not (Test-Path $k)) { New-Item -Force $k | Out-Null }; Set-ItemProperty $k NukeOnDelete ${off} -Type DWord`], { env: { ...process.env, PSModulePath: '' } });
  turned(1); try { await keys('{ENTER}'); await see('that the bin is off', (x) => x.note.endsWith(': the Recycle Bin is turned off for C:\\, so nothing is deleted')); await shot('panel-no-bin'); assert.ok((await json('past')).some((s) => s.sessionId === sessionId)); } finally { turned(0); }
  if (!/to remove/.test((await panel()).rows[0].status)) await keys('^{BACKSPACE}'); await see('a question again', (x) => /to remove/.test(x.rows[0].status));
  await keys('{ENTER}'); await see('deleted', (x) => x.note === '1 session moved to the Recycle Bin'); assert.ok(!(await json('past')).some((s) => s.sessionId === sessionId)); assert.match(bin(), new RegExp(sessionId));
});
test('the codebases: Enter opens a tab in the folder, Ctrl+C copies its path', async () => {
  await open(); await list('Codebases'); await shot('panel-codebases'); await type('4340'); await see('by its port', (p) => titles(p)[0].toLowerCase().includes('garden')); await keys('{ENTER}'); await gone();
  await inFront('a prompt in that folder', (w) => new RegExp(`PS ${at('北 garden').replaceAll('\\', '\\\\')}>`).test(w.text)); await shot('panel-codebase-opened');
  await ask('clipboard', { text: 'before' }); await open(); await list('Codebases'); await type('shop'); await see('shop', (p) => titles(p)[0].toLowerCase() === 'shop'); await keys('^c'); await gone(); assert.equal(await ask('clipboard'), at('shop'));
});
test('the artifacts: the page beside the list, its link, a group, and delete', async () => {
  const visits = path.join(TOOLS, 'seen-4310.txt'); forget(visits);
  await open(); await list('Artifacts'); let p = await see('the list and the first page', (x) => titles(x)[0] === 'Invoice exports' && x.pagetitle === 'Invoice exports' && !x.waitnote, 40); await sleep(1500); await shot('panel-artifact');
  await keys('{DOWN}'); await see('the next page', (x) => x.pagetitle === 'System architecture' && !x.waitnote); await sleep(1200); await shot('panel-artifact-2');
  await type('handbook'); await see('a Doc', (x) => x.pagetitle === 'Team handbook' && !x.waitnote && x.pagenote === 'text only', 40); await sleep(900); await shot('panel-artifact-doc'); await keys('{ESC}');
  await type('strange'); await see('a page with files of its own', (x) => x.pagetitle.startsWith('Strange page') && !x.waitnote, 40); await sleep(2500); await shot('panel-artifact-strange'); assert.equal((await panel()).typing, true, 'the page did not take the keyboard'); assert.ok(!existsSync(path.join(os.homedir(), 'Downloads', 'fiindz-not-wanted.txt')), 'and did not save a file'); await keys('^{DOWN}'); await sleep(2500); await shot('panel-artifact-scrolled'); assert.ok(await panel(), 'the panel is still there'); assert.ok(!existsSync(visits), 'and the page has not opened the browser by itself'); await keys('{ESC}');
  await type('quarter'); await see('one that cannot be shown', (x) => x.pagetitle === 'Quarter review' && /its content is kept in claude\.ai/.test(x.waitnote)); await keys('{ESC}');
  await ask('clipboard', { text: 'before' }); await type('reliability'); await see('reliability', (x) => titles(x)[0] === 'Reliability'); await keys('^c'); await gone(); assert.match(await ask('clipboard'), /^https:\/\/claude\.ai\/artifact\/7/);
  // a group of artifacts
  await open(); await list('Artifacts'); await keys('{TAB}', '{TAB}'); await type('plans'); await see('two marks', (x) => x.keys.some((k) => /group 2 as “plans”/.test(k))); await keys('^{ENTER}'); p = await see('the group', (x) => x.chiptext === 'plans' && x.rows.length === 2); await shot('panel-artifact-group'); await keys('{ESC}'); await see('all of them, with the group', (x) => titles(x)[0] === 'plans');
  // delete
  await type('roadmap'); await see('roadmap', (x) => titles(x)[0] === 'Spring roadmap'); await keys('^{BACKSPACE}'); p = await see('a question', (x) => /to remove/.test(x.rows[0].status)); assert.equal(p.note, 'its link stops working'); await shot('panel-artifact-delete-asks'); await keys('{ENTER}'); await see('deleted', (x) => !titles(x).includes('Spring roadmap'), 25);
  await keys('{ESC}'); await type('strange'); await see('strange', (x) => titles(x)[0].startsWith('Strange')); await keys('^{BACKSPACE}', '{ENTER}'); await see('asked again: other people can open it', (x) => /is open to others: everyone in your organization/.test(x.note), 25); await shot('panel-artifact-shared'); await keys('{ESC}', '{ESC}');
});
const spot = (p, x, y) => [Math.round(p.at[0] + 410 + (p.at[2] - 430) * x), Math.round(p.at[1] + 90 + (p.at[3] - 130) * y)], said = (p) => p.lines.map((k) => k.match(/^(\d+) clicks, scrolled (\d+)$/)).find(Boolean)?.slice(1).map(Number);
test('the page beside the list gets the mouse, and the search every letter', async () => {
  const seen = path.join(TOOLS, 'seen-4310.txt');
  const words = async (text) => { await ask('keys', { keys: [...text], wait: 40 }); await sleep(200); assert.equal((await panel()).text, text); };
  await ask('click', { at: [5, 5], wheel: 0 }); await open(); await list('Artifacts'); await words('quarter'); await keys('{ESC}'); // while it is still starting
  await words('strange'); const p = await see('the page, with its script', (x) => x.pagetitle.startsWith('Strange page') && said(x), 40);
  // a key was the last thing: Windows gives the page nothing. The mouse was: what the page takes is back before the next letter
  for (let i = 0; i < 5; i++) { await keys('{END}'); assert.equal(await ask('grab'), false, 'the page has the keyboard'); }
  for (let i = 0; i < 5; i++) {
    for (const y of [.4, .5]) await ask('click', { at: spot(p, .3 + i / 20, y), wheel: 0 }); await sleep(100); assert.equal(await ask('grab'), true); await sleep(60); assert.equal((await panel()).typing, true);
    await keys('{END}'); assert.equal(await ask('grab'), false, 'off again with the first key');
  }
  // clicks, also one that comes after a key without a move of the mouse, and the wheel
  let n = said(await panel())[0]; for (let i = 0; i < 8; i++) { if (i % 2) await keys('{END}'); await ask('click', { at: spot(p, .3, .5) }); await see(`click ${i + 1}`, (x) => said(x)?.[0] === n + 1, 5); n++; }
  await keys('{ESC}'); await words('strange'); await see('it again', (x) => said(x)?.[1] === 0);
  const wheel = async (what) => { const was = said(await panel())[1]; await ask('click', { at: spot(p, .3, .5), wheel: -120 }); await see(`the wheel, ${what}`, (x) => said(x)?.[1] > was, 5); }; await wheel('after a key'); await wheel('again'); await shot('panel-artifact-wheel');
  const way = await ask('routing', { to: 0 }); try { await wheel('which Windows gives to the window with the keyboard'); await keys('{HOME}'); await wheel('the same after a key'); } finally { await ask('routing', { to: way }); }
  for (const w of ['reliability', 'invoice', 'checkout']) { await ask('click', { at: spot(await panel(), .3, .4) }); await keys('{ESC}'); await words(w); await sleep(500); }
  // a link in it opens in the browser of Windows, and so does one that wants a window of its own
  await keys('{ESC}');
  for (const y of [.9, .6]) {
    if (!(await panel())) { await open(); await list('Artifacts'); }
    await words('strange'); await see('it again', (x) => said(x), 40); forget(seen); await ask('click', { at: spot(p, .9, y) }); await gone(); await until('a visit', () => existsSync(seen) && /Edg/.test(readFileSync(seen, 'utf8')), 60);
    execFileSync('powershell.exe', ['-NoProfile', '-Command', 'Get-Process msedge -ErrorAction SilentlyContinue | Stop-Process -Force; exit 0']); await sleep(500);
  }
});
test('Ctrl counts, also when Windows has forgotten that it was held', async () => { // so Ctrl+M was an m, when the first page of the day got its window meanwhile
  await open(); for (let i = 0; i < 5; i++) await ask('late'); assert.equal((await panel()).text, '', 'Ctrl+B is no letter');
  await type('b'); await see('b is one', (p) => p.text === 'b'); await keys('{ESC}', '{ESC}'); await gone();
});
test('a page that loads without end does not take a letter', async () => { // two ways to lose one: .NET waited after a collection of garbage, and a space came before the letter that was typed before it
  await open(); await list('Artifacts'); await type('strange'); let text = 'strange'; const more = ' s t r a n g e'.repeat(4), p = await see('the page, with its script', (x) => x.pagetitle.startsWith('Strange page') && said(x), 40);
  await sleep(1500); await ask('click', { at: spot(p, .1, .95) }); await see('the click', (x) => said(x)?.[0] === 1); await sleep(500); // not before its script has tried to leave
  for (let i = 0; i < 8; i++) { await ask('keys', { keys: [more], wait: 1 }); text += more; try { await see(`all ${text.length} letters`, (x) => x.text === text, 20); } catch (e) { assert.equal((await panel())?.text, text, e.message); } }
  await see('the same page, still loading', (x) => said(x)?.[0] === 1); await shot('panel-artifact-busy');
});
test('Ctrl+R on an artifact goes to the session that made it, or goes on with it', async () => {
  const says = (p) => p.keys.find((k) => k.startsWith('Ctrl+R ')), closed = path.join(programs()[0], 'fiindz.exe');
  await open(); await list('Artifacts'); await search('invoice exports', 'Invoice exports'); await see('the session that made it', (p) => says(p) === 'Ctrl+R go to “Export invoices as PDF”'); await sleep(900); await shot('panel-artifact-session');
  await keys('^r'); await gone(); await inFront('its tab', (w) => plain(w.tab) === 'Export invoices as PDF' && /Export the invoice list/.test(w.text)); await typing('in it');
  await open(); await list('Artifacts'); await search('architecture', 'System architecture'); await keys('^r'); const p = await see('a sentence', (x) => x.note === 'no session on this computer made it'); assert.equal(says(p), undefined); await shot('panel-artifact-no-session');
  await keys('{ESC}'); await list('Past sessions'); await type('https://claude.ai/artifact/11111111-0000-4000-8000-000000000001'); await see('the session behind a link', (x) => titles(x)[0] === 'Export invoices as PDF' && x.note === 'the session that made this artifact'); await shot('panel-artifact-link');
  for (const [name, first] of [['Codebases', 'billing'], ['Groups', 'invoice'], ['Open tabs', 'export invoices as pdf']]) { await list(name); await see(`${name}: what is behind the link`, (x) => titles(x)[0]?.toLowerCase() === first && /^1( of \d+)? match$/.test(x.note)); }
  execFileSync(closed, ['close', (await json('tty')).find((x) => x.title === 'Export invoices as PDF').tty.replace('pane', '')]);
  await open(); await list('Artifacts'); await search('invoice exports', 'Invoice exports'); await see('that it is closed', (x) => says(x) === 'Ctrl+R continue “Export invoices as PDF”');
  await keys('^r'); await gone(); await inFront('the same conversation in a new tab', (w) => /Export the invoice list/.test(w.text) && /one file per month/.test(w.text)); await shot('panel-artifact-continued');
});
test('Enter on an artifact opens the browser', async () => {
  const seen = path.join(TOOLS, 'browser.txt'), before = JSON.parse(readFileSync(CONFIG, 'utf8').replace(/^\uFEFF/, '')); forget(seen);
  writeFileSync(path.join(TOOLS, 'browser.cmd'), `@echo %*> "${seen}"\r\n`); writeFileSync(CONFIG, JSON.stringify({ ...before, browser: path.join(TOOLS, 'browser.cmd') }));
  try { await open(); await list('Artifacts'); await search('codebase map', 'Codebase map'); await keys('{ENTER}'); await gone(); await until('the browser', () => existsSync(seen) && /claude\.ai\/artifact\/4/.test(readFileSync(seen, 'utf8'))); } finally { writeFileSync(CONFIG, JSON.stringify(before)); }
});
test('Ctrl+S picks from any list, and Enter starts Claude with that', async () => {
  await open(); await search('invoice', 'Export invoices as PDF'); await keys('^s'); await see('one picked', (p) => /picked/.test(p.rows[0].status) && /1 session/.test(p.note)); await keys('{ESC}');
  await list('Codebases'); await type('shop'); await see('shop', (p) => titles(p)[0].toLowerCase() === 'shop'); await keys('^s'); await see('two', (p) => /1 codebase, 1 session/.test(p.note)); await keys('{ESC}');
  await list('Artifacts'); await type('reliability'); await see('reliability', (p) => titles(p)[0] === 'Reliability'); await keys('^s'); const p = await see('three', (x) => /1 artifact, 1 codebase, 1 session/.test(x.note) && x.keys.some((k) => /start Claude with these 3/.test(k))); assert.ok(p); await shot('panel-picked');
  await keys('{ENTER}'); await gone();
  // Claude Code itself asks about each folder that is new to it
  let asked = 0; await inFront('Claude, told what to read', async (w) => { if (/Yes, add it/.test(w.text)) { if (!asked++) await shot('panel-started-asks'); await keys('{DOWN}', '{ENTER}'); await sleep(1500); } return /Read .*scope\.md/.test(w.text.replace(/\s+/g, ' ')) && !/Yes, add it/.test(w.text); }); await sleep(1500); await shot('panel-started');
});
const language = (...tags) => execFileSync('powershell.exe', ['-NoProfile', '-Command', `Set-WinUserLanguageList ${tags.join(',')} -Force -WarningAction SilentlyContinue`], { env: { ...process.env, PSModulePath: '' } });
test('typing Chinese: a word is searched when it is finished, and the arrows are free', async (t) => {
  t.after(async () => { language('en-US'); await sleep(1500); });
  const press = async (...names) => { for (const k of names) { await ask('press', { keys: [k] }); await sleep(120); } };
  language('en-US', 'zh-TW'); await sleep(2000); await otherProgram(); for (let i = 0; i < 4 && (await ask('layout')) !== 0x4040404; i++) { await ask('press', { keys: ['lalt', 'shift'] }); await sleep(1200); }
  await press('1', 'o', '3', 'enter'); if (await ask('otherText') !== '北') { assert.ok(!process.env.KEYBOARD, 'Bopomofo is installed, and writes no 北'); return t.skip('the language package with Bopomofo is not installed here'); }
  await open(); assert.equal(await ask('layout'), 0x4040404);
  await press('down', 'down'); await see('two rows down', (p) => on(p) === 2); await press('up', 'up'); await see('and up', (p) => on(p) === 0);
  await press('1', 'o', '3'); await sleep(500); let p = await panel(); assert.deepEqual([p.text, /match/.test(p.note)], ['北', false], 'not searched yet'); await shot('panel-chinese-typing');
  await press('enter'); p = await see('searched', (x) => /match$/.test(x.note)); assert.equal(p.text, '北'); await shot('panel-chinese');
  await press('esc'); await see('empty', (x) => x.text === ''); await press('c', 'j', '8'); await sleep(300); assert.equal((await panel()).text, 'ㄏㄨㄚ'); await press('esc'); await see('the word is dropped', (x) => x.text === ''); await press('esc'); await gone();
});
test('a terminal whose title looks like the one of the panel is not taken for it', { timeout: 60000 }, async () => {
  await run('wt.exe', ['-w', 'looks-like-it', 'new-tab', '-d', at('shop'), 'cmd.exe', '/k', 'title fiindz panel^|Alt+Q^|']); const there = async () => (await terminals()).find((w) => /fiindz panel\|Alt\+Q/.test(w.title)); const { window } = await until('its window', there);
  await ask('raise', { window }); assert.match((await fiindz('--doctor')).out, /panel +on · Alt\+Shift\+Z/); const r = await fiindz('--panel', 'on'); assert.equal(r.code, 0, r.err); assert.ok(await there(), 'it is still open');
  await ask('raise', { window }); await type('exit'); await keys('{ENTER}'); await until('it to be closed', async () => !(await there())); await open(); await keys('{ESC}'); await gone();
});
test('a panel that hangs: the commands go on without it, and the next one takes its place', async () => {
  const its = path.join(programs()[0], 'pipe.txt'), services = async () => +(await run('powershell.exe', ['-NoProfile', '-Command', "@(Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object CommandLine -match 'tty --serve').Count"])).out;
  await ask('hang', { on: true });
  for (const r of await Promise.all([1, 2, 3].map(() => fiindz('tty', '--json')))) { assert.ok(JSON.parse(r.out).length > 3); assert.ok(r.ms < 15000, `${r.ms} ms`); }
  assert.ok(!existsSync(its), 'it is still asked'); await ask('hang', { on: false }); await until('it is asked again', () => existsSync(its));
  assert.ok(await ask('cling', { ms: 5500 })); assert.match((await fiindz('--hotkey', 'ctrl+alt+k')).out, /press Ctrl\+Alt\+K/); await open('^%k'); await keys('{ESC}'); await gone();
  await ask('hang', { on: true }); assert.match((await fiindz('--hotkey', 'alt+shift+z')).out, /press Alt\+Shift\+Z/); await open(); await keys('{ESC}'); await gone();
  await until('nothing is left of those two', async () => (await services()) === 0);
});
test('another key: --hotkey', async () => {
  const r = await fiindz('--hotkey', 'ctrl+alt+k'); assert.equal(r.code, 0, r.err); assert.match(r.out, /press Ctrl\+Alt\+K/); assert.match((await fiindz('--doctor')).out, /panel +on · Ctrl\+Alt\+K/);
  await otherProgram(); await keys(KEY); await sleep(800); assert.equal(await panel(), null, 'the old key is free'); await open('^%k'); await keys('{ESC}'); await gone();
  await fiindz('--hotkey', 'alt+shift+z');
});
test('after an update the panel goes on with the new program, and a second fiindz leaves it alone', async () => {
  const copy = path.join(TOOLS, 'updated'), root = path.join(path.dirname(BIN), '..'), its = (...args) => execFileSync(process.execPath, [path.join(copy, 'bin', 'fiindz.mjs'), ...args], { encoding: 'utf8' });
  const used = () => execFileSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', '/v', 'fiindz panel'], { encoding: 'utf8' }).match(/"([^"]*)"/)[1];
  forget(copy); for (const n of ['bin', 'lib', 'windows', 'package.json']) cpSync(path.join(root, n), path.join(copy, n), { recursive: true });
  its('--panel', 'on'); const old = used(), cs = path.join(copy, 'windows', 'Panel.cs'); writeFileSync(cs, `${readFileSync(cs, 'utf8')}\r\n// newer\r\n`); // as npm does it: the same place, other files
  const tty = () => new Promise((done) => execFile(process.execPath, [path.join(copy, 'bin', 'fiindz.mjs'), 'tty'], done)), panels = () => Number(execFileSync('powershell.exe', ['-NoProfile', '-Command', `@(Get-CimInstance Win32_Process -Filter "Name='fiindz.exe'" | Where-Object CommandLine -Match ' panel\\s*$').Count`], { encoding: 'utf8' }));
  await Promise.all([tty(), tty()]); const now = used(); assert.notEqual(now, old); assert.equal(panels(), 1, 'two that renew it at once leave one panel'); await open(); await shot('panel-updated'); await keys('{ESC}'); await gone();
  await fiindz('tty'); assert.equal(used(), now); await open(); await keys('{ESC}'); await gone(); // this one has a program of its own
  writeFileSync(cs, `${readFileSync(cs, 'utf8')}// newer still\r\n`); await otherProgram(); await keys(KEY); // updated, and the panel is the first to see it
  await until('the newest program', () => used() !== now); await see('open again with its rows', (p) => p.rows.length && p.typing); await keys('{ESC}'); await gone();
  await fiindz('--panel', 'on'); assert.equal(used(), old); await open(); await keys('{ESC}'); await gone();
});
test('large letters in Windows: 150 %', async (t) => {
  await ask('scale', { steps: 2 }); await sleep(2500); t.after(() => ask('scale', { steps: 0 }));
  const p = await open(); await shot('panel-150-percent'); assert.ok(p.at[2] >= 1300, `${p.at}`); await list('Artifacts'); await sleep(2500); await shot('panel-150-percent-artifact'); await keys('{ESC}'); await gone();
});
test('--panel off leaves nothing behind', async () => {
  const r = await fiindz('--panel', 'off'); assert.equal(r.code, 0, r.err); assert.match(r.out, /its key is free again/);
  assert.equal(await ask('take', { mods: 5, key: 0x5A }), true, 'the key is free'); await ask('free');
  assert.throws(() => execFileSync('reg', ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', '/v', 'fiindz panel'], { stdio: 'pipe' }));
  assert.equal(existsSync(path.join(process.env.LOCALAPPDATA, 'Microsoft', 'Windows Terminal', 'Fragments', 'fiindz')), false); assert.deepEqual(programs(), []);
});
