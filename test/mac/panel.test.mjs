// The panel on a Mac: Option+F in a real Terminal, every list, every key, the mouse, and a picture of each.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { before, test } from 'node:test';
import { ask, at, cut, fiindz, front, HOME, inFront, json, keys, LINK, open as tab, panel, run, sessions, shot, sleep, stage, tabs, TERMINAL, toTerminal, type, typing, until } from './stage.mjs';

const KEY = 'alt+f', APP = path.join(HOME, 'Applications/Fiindz Panel.app'), LOGIN = path.join(HOME, 'Library/LaunchAgents/com.hochienwu.terminal-panel.plist'), CONFIG = path.join(HOME, '.config/fiindz/config.json');
const titles = (p) => p.rows.map((r) => r.name.split(', ')[0]), on = (p) => p.rows.findIndex((r) => r.on), marked = (p) => p.rows.filter((r) => r.sign === '✓').map((r) => r.name.split(', ')[0]), says = (p, key) => p.keys.find((k) => k.startsWith(`${key} `))?.slice(key.length + 1);
const see = async (what, test, seconds = 15) => { const p = await until(`the panel: ${what}`, async () => { const p = await panel(); return p && test(p) && p; }, seconds); assert.deepEqual(await cut(p), [], `${what}: what is not on the panel as a whole`); return p; };
// Reading the panel takes a moment, and while it changes the note can be new and the rows still old. So it has to say the same twice
const settled = (test) => { let last = ''; return (p) => { const now = JSON.stringify([p.note, p.list, p.rows]), same = now === last; last = now; return same && p.note && !/…$/.test(p.note) && test(p); }; };
const gone = () => until('the panel to close', async () => !(await panel()), 10);
const open = async () => { if (await panel()) { await keys('esc', 'esc', 'esc', 'esc'); await gone(); } await toTerminal(); await keys(KEY); return see('open with its rows', settled((p) => p.rows.length)); };
const list = async (name) => { for (let i = 0; i < 8 && (await panel()).list !== name; i++) await keys('right'); return see(`the list ${name}`, settled((p) => p.list === name), 30); };
const search = async (words, first) => { await type(words); return see(`${first} first`, (p) => titles(p)[0] === first && /match$/.test(p.note)); };
const SAYS = { 'Fix checkout bug': /Please fix the checkout bug/, 'Export invoices as PDF': /Export the invoice list/, 'Müller café menu': /Is the menu of the café/, 'Draft the roadmap': /Write the roadmap/ };
const goTo = async (words, title) => { await open(); await search(words, title); await keys('return'); await gone(); return inFront(title, (t) => SAYS[title].test(t.text)); };
const named = async () => (await json('tty')).map((t) => t.title);

before(async () => { await stage(); await sessions(); await fiindz('--reindex'); }, { timeout: 300000 });

test('--panel on builds it, starts it now and at every sign-in, and macOS asks once about Terminal', { timeout: 240000 }, async () => {
  const r = await fiindz('--panel', 'on'); assert.equal(r.code, 0, r.err); assert.match(r.out, /press Option\+F in any Terminal tab/);
  assert.ok(existsSync(APP)); assert.match(readFileSync(LOGIN, 'utf8'), /RunAtLoad/); assert.match((await fiindz('--doctor')).out, /panel +on · Option\+F/);
  await until('the question of macOS', async () => { const q = JSON.stringify(await ask('app', { id: 'com.apple.UserNotificationCenter' })); return /wants access to control “Terminal”/.test(q) && q.includes('Fiindz lists your Terminal tabs'); }); await shot('panel-macos-asks');
  assert.equal(await ask('push', { id: 'com.apple.UserNotificationCenter', button: 'Allow' }), true);
  execFileSync('bash', [path.join(import.meta.dirname, 'setup.sh'), 'panel'], { stdio: 'inherit' }); await sleep(1500); // Accessibility, which is needed only to move tabs
});
test('Option+F opens it in Terminal, and Esc gives the keyboard back', async () => {
  const p = await open(); assert.equal(p.list, 'Open tabs'); assert.deepEqual(new Set(titles(p)), new Set(['Müller café menu', 'Export invoices as PDF', 'Fix checkout bug', 'Terminal'])); await shot('panel-open');
  await type('abc'); await see('what was typed', (x) => x.text === 'abc'); await keys('esc'); await see('empty', (x) => x.text === ''); await keys('esc'); await gone(); assert.equal((await front()), TERMINAL); await typing('after Esc');
  await open(); await keys(KEY); await gone();
  await ask('activate', { id: 'com.apple.finder' }); await until('the Finder in front', async () => (await front()) === 'com.apple.finder'); await keys(KEY); await sleep(800); assert.equal(await panel(), null, 'only in Terminal');
});
test('the search', async () => {
  await open(); await search('checkout', 'Fix checkout bug'); await shot('panel-search'); await keys('delete'); await see('one letter less', (p) => p.text === 'checkou');
  await keys('esc'); await search('rounded', 'Fix checkout bug'); // what Claude said last is searched too
  await keys('esc'); await type('zebra'); await see('no match', (p) => p.note === 'no tab mentions this'); await shot('panel-no-match');
  await keys('esc'); await search('北', 'Müller café menu');
});
test('the arrows', async () => {
  const { rows } = await open(), n = rows.length; assert.equal(on(await panel()), 0);
  await keys('down', 'down'); await see('two down', (p) => on(p) === 2); await keys('up'); await see('one up', (p) => on(p) === 1); await keys('up', 'up'); await see('the last row', (p) => on(p) === n - 1); await keys('down'); await see('the first again', (p) => on(p) === 0);
  await keys('pgdn'); await see('a page down', (p) => on(p) === Math.min(6, n - 1)); await keys('pgup'); await see('and back', (p) => on(p) === 0);
  for (const name of ['Past sessions', 'Codebases', 'Groups', 'Frames', 'Inbox', 'Artifacts', 'Open tabs']) { await keys('right'); await see(name, (p) => p.list === name); } await keys('left'); await see('around the other way', (p) => p.list === 'Artifacts');
});
test('Return goes to the tab: by its title, one renamed by hand, and one in a minimized window', async () => {
  for (const [words, title] of [['checkout', 'Fix checkout bug'], ['menu', 'Müller café menu'], ['roadmap', 'Draft the roadmap']]) { await goTo(words, title); await typing(`in ${title}`); }
  await run('osascript', ['-e', 'tell application "Terminal" to set miniaturized of front window to true']); await sleep(1200);
  await goTo('roadmap', 'Draft the roadmap'); await typing('in the one that was minimized'); await shot('panel-went');
  await open(); await type('checkout'); await keys('return'); await gone(); await inFront('Return at once, before the list has settled', (t) => /Please fix the checkout bug/.test(t.text)); await typing('after a quick Return');
});
test('a number picks a row, ⌘ and a number goes there at once, and so does a click', async () => {
  await goTo('roadmap', 'Draft the roadmap'); // the tab the panel opens over is not in its own list
  let p = await open(), i = titles(p).indexOf('Fix checkout bug'); await type(`${i + 1}`); await see('that row, and all the others', (x) => on(x) === i && x.rows.length === p.rows.length); await keys('return'); await gone(); await inFront('that row', (t) => SAYS['Fix checkout bug'].test(t.text));
  p = await open(); i = titles(p).indexOf('Export invoices as PDF'); await keys(`cmd+${i + 1}`); await gone(); await inFront('the row with that number', (t) => SAYS['Export invoices as PDF'].test(t.text));
  p = await open(); const { at: place } = p.rows[titles(p).indexOf('Fix checkout bug')]; await ask('click', { at: [place[0] + 200, place[1] + 25] }); await gone(); await inFront('the clicked one', (t) => SAYS['Fix checkout bug'].test(t.text));
});
test('Tab marks, and ⌘↩ moves the marked tabs into a window that is a group', async () => {
  await goTo('checkout', 'Fix checkout bug'); await open(); await search('invoice', 'Export invoices as PDF'); await keys('cmd+return'); await see('what matches is marked', (p) => marked(p).join() === 'Export invoices as PDF');
  await keys('esc'); let p = await see('the marks stay', (x) => x.text === '' && marked(x).length === 1); const i = titles(p).indexOf('Draft the roadmap'); assert.ok(i >= 0); for (let n = 0; n < 12 && on(await panel()) !== i; n++) await keys('down');
  await keys('tab'); await see('two marks', (x) => marked(x).length === 2 && says(x, '⌘↩') === 'group 2 as “invoice”'); await shot('panel-marked');
  await keys('cmd+return'); await gone(); await until('a group of two', async () => (await json('group')).some((g) => g.name === 'invoice' && g.tabs.length === 2), 60); await sleep(800); await shot('panel-grouped');
});
test('the groups: Return shows that window and minimizes the others', async () => {
  await tab('shop'); await sleep(800); await open(); await list('Groups'); await search('invoice', 'invoice'); await shot('panel-groups'); await keys('return'); await gone();
  await until('only that window', async () => { const all = await tabs(), shown = all.filter((t) => !t.mini && t.front); return all.some((t) => t.mini) && shown.length === 1 && /Export the invoice list|Write the roadmap/.test(shown[0].text); }); await shot('panel-group-shown'); await typing('in the group');
  await run('osascript', ['-e', 'tell application "Terminal" to set miniaturized of every window to false']); await sleep(1200);
});
const picked = (p) => p.rows.filter((r) => r.sign === '+').length;
// Two of the tabs with that title, picked with ⌘S. Each step is seen before the next key
const pickTwo = async (words, title) => {
  await open(); await search(words, title); let p = await settledOn((x) => titles(x)[1] === title);
  await keys('cmd+s'); await see('one is picked', (x) => picked(x) === 1); await keys('down'); await see('the next one', (x) => on(x) === 1); await keys('cmd+s'); return see('two are picked', (x) => picked(x) === 2);
};
const settledOn = (test) => see('the same twice', settled(test));
test('tabs that no search finds together: picked with ⌘S, ⌘↩ asks for a name, and they are a group', { timeout: 240000 }, async () => {
  for (let i = 0; i < 4 && (await named()).filter((t) => t === 'Terminal').length < 3; i++) { await tab('shop'); await sleep(800); }
  let p = await pickTwo('bash', 'Terminal'); assert.equal(says(p, '⌘↩'), 'group 2'); assert.equal(says(p, '⌘⌫'), 'close 2'); await shot('panel-picked-two');
  await keys('cmd+return'); p = await see('the box is for a name', (x) => x.text === '' && says(x, '↩') === 'move 2 to their own window, without a name'); assert.equal(says(p, 'esc'), 'back'); await shot('panel-name-asked');
  await type('Month end'); await see('the name, and the same rows', (x) => says(x, '↩') === 'group 2 as “Month end”' && x.rows.length === p.rows.length); await keys('left'); assert.equal((await panel()).list, 'Open tabs', '← is for the text now'); await shot('panel-name');
  await keys('esc'); await see('the search is back, and both are picked', (x) => x.text === 'bash' && picked(x) === 2); await keys('cmd+return'); await see('asked again', (x) => x.text === ''); await type('Month end'); await see('the name again', (x) => says(x, '↩') === 'group 2 as “Month end”');
  await keys('return'); await gone(); await until('a group with that name', async () => (await json('group')).some((g) => g.name === 'Month end' && g.tabs.length === 2), 60); await sleep(800); await shot('panel-named-group');
});
test('⌘S picks several, ⌘⌫ closes them all, after it has asked once', { timeout: 120000 }, async () => {
  const count = async () => (await named()).filter((t) => t === 'Terminal').length, before = await count(); let p = await pickTwo('bash', 'Terminal');
  await keys('cmd+delete'); p = await see('one question for both', (x) => says(x, '↩') === 'close 2 tabs'); assert.equal(picked(p), 0); assert.equal(p.note, 'what runs there stops'); await shot('panel-close-two');
  await keys('esc'); await see('esc clears the search first', (x) => x.text === '' && says(x, '↩') === 'close 2 tabs'); await keys('esc'); await see('kept, and still picked', (x) => says(x, '↩') === 'start Claude with these 2' && says(x, '⌘⌫') === 'close 2'); assert.equal(await count(), before);
  await keys('cmd+delete'); await see('the question again', (x) => says(x, '↩') === 'close 2 tabs'); await keys('return'); await see('closed, and nothing is picked', (x) => /closed/.test(x.note) && picked(x) === 0); await shot('panel-closed-two');
  await until('two tabs less', async () => (await count()) === before - 2);
});
test('⌘⌫ closes tabs, after it has asked', async () => {
  await tab('shop'); await sleep(800);
  const before = (await named()).filter((t) => t === 'Terminal').length; await open(); await type('bash'); let p = await see('the shells', (x) => titles(x)[0] === 'Terminal' && /match$/.test(x.note)); assert.ok(before >= 1);
  await keys('cmd+delete'); p = await see('a question', (x) => says(x, '↩') === 'close “Terminal”'); assert.equal(p.note, 'what runs there stops'); await shot('panel-close-asks');
  await keys('esc', 'esc'); await see('kept', (x) => says(x, '↩') === 'go'); assert.equal((await named()).filter((t) => t === 'Terminal').length, before);
  await type('bash'); await see('again', (x) => titles(x)[0] === 'Terminal' && /match$/.test(x.note)); await keys('cmd+delete'); await see('the question', (x) => says(x, '↩') === 'close “Terminal”'); await keys('return'); await see('closed', (x) => /closed/.test(x.note)); await shot('panel-closed-one');
  await until('one tab less', async () => (await named()).filter((t) => t === 'Terminal').length === before - 1);
});
const close = async (words, title) => { await open(); await search(words, title); await keys('cmd+delete'); const p = await see('the question', (x) => says(x, '↩') === `close “${title}”`); assert.match(p.note, /^Past sessions can continue it$|working/); await keys('return'); await see('closed', (x) => !titles(x).includes(title)); await keys('esc', 'esc'); await gone(); await until('its tab to be gone', async () => !(await named()).includes(title)); };
test('a past session goes on in a new tab', async () => {
  await tab('shop'); await sleep(800); // new tabs go into the window in front: not into the one of the group, which would lose its name among them
  const { sessionId } = (await json('tty', 'checkout')).find((t) => t.title === 'Fix checkout bug'); await close('checkout', 'Fix checkout bug');
  await open(); await list('Past sessions'); await shot('panel-past'); await search('checkout', 'Fix checkout bug'); await keys('return'); await gone();
  await inFront('the same conversation', (t) => /Please fix the checkout bug/.test(t.text) && /rounded twice/.test(t.text)); await shot('panel-continued'); await until('the same session', async () => (await json('tty', 'checkout')).some((t) => t.sessionId === sessionId));
});
test('a past session is deleted into the Trash', async () => {
  const { sessionId } = (await json('tty', 'menu')).find((t) => t.title === 'Müller café menu'); await close('menu', 'Müller café menu');
  await open(); await list('Past sessions'); await search('menu', 'Müller café menu'); await keys('cmd+delete'); const p = await see('a question', (x) => says(x, '↩') === 'delete “Müller café menu”'); assert.equal(p.note, 'it goes to the Trash'); await shot('panel-delete-asks');
  await keys('return'); await see('deleted', (x) => x.note === '1 session moved to the Trash'); assert.ok(!(await json('past')).some((s) => s.sessionId === sessionId));
});
test('the codebases: Return opens a tab in the folder, ⌘C copies its path', async () => {
  await open(); await list('Codebases'); await shot('panel-codebases'); await type('4340'); await see('by its port', (p) => titles(p)[0].includes('garden') && /running :4340$/.test(p.rows[0].name)); await keys('return'); await gone(); await inFront('a prompt in that folder', (t) => /made up\/北 garden \$/.test(t.text)); await shot('panel-codebase-opened');
  await tab('shop'); await sleep(800); await open(); await see('the folder of that tab', (p) => p.rows.some((r) => r.name.startsWith('Terminal, ~/made up/北 garden,'))); await keys('esc'); await gone();
  await ask('clipboard', { text: 'before' }); await open(); await list('Codebases'); await type('shop'); await see('shop', (p) => titles(p)[0].toLowerCase() === 'shop'); await keys('cmd+c'); await gone(); assert.equal(await ask('clipboard'), at('shop'));
});
test('the artifacts: the page beside the list, its link, a group, and delete', { timeout: 240000 }, async () => {
  await open(); await list('Artifacts'); await see('the list and the first page', (p) => titles(p)[0] === 'Invoice exports' && p.page[0] === 'Invoice exports' && p.page.length === 1, 40); await sleep(1500); await shot('panel-artifact');
  await keys('down'); await see('the next page', (p) => p.page[0] === 'System architecture' && p.page.length === 1); await sleep(1200); await shot('panel-artifact-2');
  await type('handbook'); await see('a Doc', (p) => p.page[0] === 'Team handbook' && p.page.includes('text only'), 40); await sleep(900); await shot('panel-artifact-doc'); await keys('esc');
  const visits = path.join(HOME, 'seen-4310.txt'); rmSync(visits, { force: true });
  await type('strange'); await see('a page with files of its own', (p) => p.page[0]?.startsWith('Strange page') && p.page.length === 1, 40); await sleep(2500); await shot('panel-artifact-strange'); assert.ok(!existsSync(path.join(HOME, 'Downloads/fiindz-not-wanted.txt')), 'it did not save a file'); await keys('cmd+down'); await sleep(2000); await shot('panel-artifact-scrolled'); assert.ok(await panel(), 'the panel is still there'); assert.ok(!existsSync(visits), 'and the page has not opened the browser by itself'); await keys('esc'); await see('the page did not take the keyboard', (p) => p.text === '');
  await type('quarter'); await see('one that cannot be shown', (p) => p.page.some((t) => /its content is kept in claude\.ai/.test(t))); await keys('esc');
  await ask('clipboard', { text: 'before' }); await type('reliability'); await see('reliability', (p) => titles(p)[0] === 'Reliability'); await keys('cmd+c'); await gone(); assert.match(await ask('clipboard'), /^https:\/\/claude\.ai\/artifact\/7/);
  await open(); await list('Artifacts'); await keys('tab', 'tab'); await type('plans'); await see('two marks', (p) => says(p, '⌘↩') === 'group 2 as “plans”'); await keys('cmd+return'); await see('the group', (p) => p.rows.length === 2 && p.asks === 'Which one in this group?'); await shot('panel-artifact-group'); await keys('esc'); await see('all of them, with the group', (p) => titles(p)[0] === 'plans');
  await type('roadmap'); await see('roadmap', (p) => titles(p)[0] === 'Spring roadmap'); await keys('cmd+delete'); const p = await see('a question', (x) => says(x, '↩') === 'delete “Spring roadmap” for good'); assert.equal(p.note, 'its link stops working'); await shot('panel-artifact-delete-asks'); await keys('return'); await see('deleted', (x) => !titles(x).includes('Spring roadmap'), 25);
  await keys('esc'); await type('strange'); await see('strange', (x) => titles(x)[0].startsWith('Strange')); await keys('cmd+delete', 'return'); await see('asked again: other people can open it', (x) => /is open to others: everyone in your organization/.test(x.note), 25); await shot('panel-artifact-shared'); await keys('esc', 'esc');
});
test('the page beside the list gets the mouse, and the search every letter', { timeout: 240000 }, async () => {
  const seen = path.join(HOME, 'seen-4310.txt'), words = async (text) => { await type(text); await see(`every letter of ${text}`, (p) => p.text === text, 5); };
  const page = () => ask('page'), said = (w) => w?.text.map((t) => t.match(/^(\d+) clicks, scrolled (\d+)$/)).find(Boolean)?.slice(1).map(Number), spot = (w, x, y) => [w.at[0] + w.at[2] * x, w.at[1] + w.at[3] * y];
  const strange = async () => { await words('strange'); return until('the page, with its script', async () => { const w = await page(); return said(w)?.[1] === 0 && w; }, 40); };
  await open(); await list('Artifacts'); await words('quarter'); await keys('esc'); // while it is still starting
  const w = await strange(); for (let n = 1; n <= 5; n++) { await ask('click', { at: spot(w, .3 + n / 20, .5) }); await until(`click ${n}`, async () => said(await page())?.[0] === n, 5); }
  await ask('click', { at: spot(w, .3, .5), wheel: -300 }); await until('the wheel', async () => said(await page())?.[1] > 0, 5); await shot('panel-artifact-wheel');
  for (const text of ['reliability', 'invoice', 'checkout']) { await ask('click', { at: spot(w, .3, .4) }); await keys('esc'); await words(text); await sleep(500); }
  // a link in it opens in the browser, and so does one that wants a window of its own
  await keys('esc');
  for (const y of [.9, .6]) {
    if (!(await panel())) { await open(); await list('Artifacts'); }
    rmSync(seen, { force: true }); await strange(); await ask('click', { at: spot(w, .9, y) }); await gone(); await until('a visit', () => existsSync(seen) && /Safari/.test(readFileSync(seen, 'utf8')), 60); await sleep(1000); await run('pkill', ['-x', 'Safari']); await sleep(500);
  }
});
test('⌘R on an artifact goes to the session that made it, or goes on with it', async () => {
  await open(); await list('Artifacts'); await search('invoice exports', 'Invoice exports'); await see('the session that made it', (p) => says(p, '⌘R') === 'go to “Export invoices as PDF”'); await sleep(900); await shot('panel-artifact-session');
  await keys('cmd+r'); await gone(); await inFront('its tab', (t) => /Export the invoice list/.test(t.text)); await typing('in it');
  await open(); await list('Artifacts'); await search('architecture', 'System architecture'); await keys('cmd+r'); const p = await see('a sentence', (x) => x.note === 'no session on this computer made it'); assert.equal(says(p, '⌘R'), undefined); await shot('panel-artifact-no-session');
  await keys('esc'); await list('Past sessions'); await type(LINK); await see('the session behind a link', (x) => titles(x)[0] === 'Export invoices as PDF' && x.note === 'the session that made this artifact'); await shot('panel-artifact-link');
  for (const [name, first] of [['Codebases', 'billing'], ['Groups', 'invoice'], ['Open tabs', 'export invoices as pdf']]) { await list(name); await see(`${name}: what is behind the link`, (x) => titles(x)[0]?.toLowerCase() === first && /^1( of \d+)? match$/.test(x.note)); }
  await close('invoice', 'Export invoices as PDF'); await open(); await list('Artifacts'); await search('invoice exports', 'Invoice exports'); await see('that it is closed', (x) => says(x, '⌘R') === 'continue “Export invoices as PDF”');
  await keys('cmd+r'); await gone(); await inFront('the same conversation in a new tab', (t) => /Export the invoice list/.test(t.text) && /one file per month/.test(t.text)); await shot('panel-artifact-continued');
});
test('⌘S picks from any list, and Return starts Claude with that', async () => {
  await open(); await search('invoice', 'Export invoices as PDF'); await keys('cmd+s'); await see('one picked', (p) => p.rows[0].sign === '+' && p.note === '1 session'); await keys('esc');
  await list('Codebases'); await type('shop'); await see('shop', (p) => titles(p)[0].toLowerCase() === 'shop'); await keys('cmd+s'); await see('two', (p) => p.note === '1 codebase, 1 session'); await keys('esc');
  await list('Artifacts'); await type('reliability'); await see('reliability', (p) => titles(p)[0] === 'Reliability'); await keys('cmd+s'); await see('three', (p) => p.note === '1 artifact, 1 codebase, 1 session' && says(p, '↩') === 'start Claude with these 3'); await sleep(900); await shot('panel-picked');
  await keys('return'); await gone(); let asked = 0; // Claude Code itself asks about each folder that is new to it
  await inFront('Claude, told what to read', async (t) => { if (/Yes, add it|Yes, I trust/.test(t.text)) { if (!asked++) await shot('panel-started-asks'); await keys(/Yes, add it/.test(t.text) ? 'down' : 'return', 'return'); await sleep(1500); } return /❯\s*Read \/.*scope\.md/.test(t.text.replace(/\s+/g, ' ')) && !/Yes, add it|Yes, I trust/.test(t.text); }); await sleep(1500); await shot('panel-started');
});
test('Return on an artifact opens the browser', async () => {
  const seen = path.join(HOME, 'browser.txt'), before = readFileSync(CONFIG, 'utf8'), app = path.join(HOME, 'Applications/Made Up Browser.app');
  execFileSync('osacompile', ['-o', app, '-e', `on open location this\ndo shell script "echo " & quoted form of this & " > " & quoted form of "${seen}"\nend open location`]);
  execFileSync('/usr/libexec/PlistBuddy', ['-c', 'Add :CFBundleIdentifier string up.made.browser', '-c', 'Add :CFBundleURLTypes array', '-c', 'Add :CFBundleURLTypes:0 dict', '-c', 'Add :CFBundleURLTypes:0:CFBundleURLName string web', '-c', 'Add :CFBundleURLTypes:0:CFBundleURLSchemes array', '-c', 'Add :CFBundleURLTypes:0:CFBundleURLSchemes:0 string https', path.join(app, 'Contents/Info.plist')]); execFileSync('codesign', ['--force', '--sign', '-', app], { stdio: 'ignore' });
  writeFileSync(CONFIG, JSON.stringify({ ...JSON.parse(before), browser: app }));
  try { await open(); await list('Artifacts'); await search('codebase map', 'Codebase map'); await keys('return'); await gone(); await until('the browser', () => existsSync(seen) && /claude\.ai\/artifact\/4/.test(readFileSync(seen, 'utf8'))); } finally { writeFileSync(CONFIG, before); }
});
test('typing Chinese: a word is searched when it is finished, and the arrows are free', async (t) => {
  const ZHUYIN = 'com.apple.inputmethod.TCIM.Zhuyin'; t.after(() => ask('input', { id: 'com.apple.keylayout.US' })); await toTerminal(); if (await ask('input', { id: ZHUYIN }) !== ZHUYIN) return t.skip(`no Zhuyin here: ${await ask('input')}`);
  await open(); await keys('down'); await sleep(2000); // macOS starts it with the first key, and that key is lost in every app
  await open(); for (const [key, row] of [['down', 1], ['down', 2], ['up', 1], ['up', 0]]) { await keys(key); await see(`${key}, with Zhuyin, to row ${row}`, (p) => on(p) === row); }
  await keys('1', 'o', '3'); await sleep(500); let p = await panel(); assert.ok(!/match/.test(p.note), `not searched yet: ${p.text}, ${p.note}`); await shot('panel-chinese-typing'); await keys('return'); p = await see('searched', (x) => /match$|mentions/.test(x.note)); assert.match(p.text, /^\p{Script=Han}$/u); await shot('panel-chinese');
});
test('⌘V and the other keys with ⌘, where the keyboard writes Russian', async (t) => {
  const RUSSIAN = 'com.apple.keylayout.Russian'; t.after(() => ask('input', { id: 'com.apple.keylayout.US' })); await toTerminal(); if (await ask('input', { id: RUSSIAN }) !== RUSSIAN) return t.skip(`no Russian here: ${await ask('input')}`);
  await ask('clipboard', { text: 'checkout' }); await open(); await keys('cmd+v'); await see('what was pasted', (p) => p.text === 'checkout' && titles(p)[0] === 'Fix checkout bug' && /match$/.test(p.note)); await keys('cmd+a', 'delete'); await see('nothing', (p) => p.text === ''); await keys('cmd+w'); await gone();
});
test('installed again from a folder called R&D, over the panel that runs, with a node that works in this shell only', { timeout: 240000 }, async () => {
  await ask('input', { id: 'com.apple.keylayout.US' }); const copy = path.join(HOME, 'R&D <1>', 'fiindz'), shims = path.join(HOME, 'shims'); for (const d of ['bin', 'lib', 'panel', 'package.json']) cpSync(path.join(import.meta.dirname, '../..', d), path.join(copy, d), { recursive: true });
  mkdirSync(shims, { recursive: true }); writeFileSync(path.join(shims, 'node'), '#!/usr/bin/env bash\nexec asdf exec node "$@"\n', { mode: 0o755 }); writeFileSync(path.join(shims, 'asdf'), `#!/bin/sh\nshift 2; exec "${process.execPath}" "$@"\n`, { mode: 0o755 });
  const r = await run(process.execPath, [path.join(copy, 'bin/fiindz.mjs'), '--panel', 'on'], { env: { ...process.env, PATH: `${shims}:${process.env.PATH}` } }); assert.equal(r.code, 0, r.out + r.err);
  const said = (key) => execFileSync('/usr/libexec/PlistBuddy', ['-c', `Print :${key}`, path.join(APP, 'Contents/Info.plist')], { encoding: 'utf8' }).trim(); assert.deepEqual([said('FiindzNode'), said('FiindzScript')], [process.execPath, path.join(realpathSync(copy), 'bin/fiindz.mjs')]);
  await sleep(1500); await open(); await search('checkout', 'Fix checkout bug'); await keys('esc', 'esc'); await gone();
});
test('--panel off leaves nothing behind', async () => {
  await ask('input', { id: 'com.apple.keylayout.US' }); if (await panel()) { await keys('esc', 'esc'); await gone(); }
  const r = await fiindz('--panel', 'off'); assert.equal(r.code, 0, r.err); assert.match(r.out, /Option\+F is free again/); assert.ok(!existsSync(APP) && !existsSync(LOGIN));
  await toTerminal(); await keys(KEY); await sleep(1000); assert.equal(await panel(), null); assert.notEqual((await run('launchctl', ['print', `gui/${process.getuid()}/com.hochienwu.terminal-panel`])).code, 0);
});
