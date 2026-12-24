// Two people, one question, two right answers: the frames in the real panel, with real keys and real Claude Code, on a Mac and on
// Windows. Ada sits at this computer. Ben has a home folder and an account of their own on it, and sends commands. A server, the shop
// and the orders of both are made up (frame/made-up), and so is the API that Claude Code asks (windows/api.mjs): it has the program of
// the shop run the way it was told. So the number on the screen says whose data and whose definitions were used.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { command, FILE, FRAME, MONTH, right } from './frame/made-up/dataset.mjs';
import { agent, claude, inside, keeper, PASS, person, premises } from './frame/made-up/world.mjs';

const WINDOWS = process.platform === 'win32', stage = await import(WINDOWS ? './windows/stage.mjs' : './mac/stage.mjs');
const { ask, fiindz, inFront, json, shot, sleep, until } = stage;

// ───────────────────────── one way to say it on both ─────────────────────────

const [KEYS, SIGNS] = WINDOWS
  ? [{ enter: '{ENTER}', esc: '{ESC}', tab: '{TAB}', right: '{RIGHT}', down: '{DOWN}', space: ' ', use: '^p', ask: '^f', both: '^{ENTER}', away: '^{BACKSPACE}', share: '^l', make: '^m', scroll: '^{DOWN}', panel: '%+z' }, { enter: 'Enter', both: 'Ctrl+Enter', away: 'Ctrl+Backspace', share: 'Ctrl+L', make: 'Ctrl+M' }]
  : [{ enter: 'return', esc: 'esc', tab: 'tab', right: 'right', down: 'down', space: 'space', use: 'ctrl+p', ask: 'ctrl+f', both: 'cmd+return', away: 'cmd+delete', share: 'cmd+l', make: 'cmd+m', scroll: 'cmd+down', panel: 'alt+f' }, { enter: '↩', both: '⌘↩', away: '⌘⌫', share: '⌘L', make: '⌘M' }];
const press = (...names) => stage.keys(...names.map((n) => KEYS[n] || assert.fail(`no key ${n}`)));
const flat = (text) => String(text || '').replace(/\s+/g, ' '), has = (text, what) => (what instanceof RegExp ? what.test(text) : text.includes(what));
// The terminal tab in front says this. A line can be broken anywhere, so the spaces do not count
const screen = (what, seconds = 60) => inFront(`${what}`, (t) => has(flat(t.text), what), seconds).then((t) => flat(t.text));
// What came from somebody else is read to its last line first
const readOn = () => inFront('the last line', async (t) => { if (!/Space read on, \d+ more line/.test(flat(t.text))) return true; await press('space'); await sleep(500); }, 30);
// A line typed into the tab in front, letter by letter
const line = async (text) => { await stage.type(text); await sleep(300); await press('enter'); };
// A window of its own with a prompt in that folder
const prompt = async (dir) => {
  if (WINDOWS) return stage.shell(dir);
  await stage.open(path.relative(stage.MADE, dir)); await inFront(`a prompt in ${dir}`, (t) => t.text.trimEnd().endsWith(`${dir.replace(os.homedir(), '~')} $`));
};

// What is on the panel, or null while it is closed
async function look() {
  const p = await stage.panel(); if (!p) return null;
  const rows = p.rows.map((r) => ({ title: r.name.split(', ')[0], name: r.name, on: WINDOWS ? /highlighted/.test(r.status) : r.on, marked: WINDOWS ? /marked/.test(r.status) : r.sign === '✓' }));
  const does = Object.fromEntries(Object.entries(SIGNS).map(([k, sign]) => [k, p.keys.find((l) => l.startsWith(`${sign} `))?.slice(sign.length + 1)]));
  const [title, ...notes] = WINDOWS ? [p.pagetitle, p.pagenote] : p.page;
  return { list: p.list, lists: p.lists, text: p.text, note: p.note, rows, row: rows.find((r) => r.on), does, page: { title, notes }, cut: p.cut || [], asks: WINDOWS ? (p.askingtitle ? flat([p.askingtitle, ...p.keys].join(' ')) : '') : /^(Start|Start your) .*server.*\?$/.test(p.page[0]) ? flat(p.page.join(' ')) : '' };
}
// Reading it takes a moment, and while it changes one half can be new and the other old. So it has to say the same twice
const see = async (what, test, seconds = 20) => {
  let last = '';
  const p = await until(`the panel: ${what}`, async () => { const p = await look(), now = JSON.stringify(p), same = now === last; last = now; return p && same && !/…$/.test(p.note) && test(p) && p; }, seconds);
  let { cut } = p; for (let i = 0; cut.length && i < 8; i++) { await sleep(250); cut = (await look())?.cut || []; } // a line that is laid out again can stick out for a moment
  assert.deepEqual(cut, [], `${what}: what is not on the panel as a whole`); return p;
};
const gone = () => until('the panel to close', async () => !(await look()), 10);
const open = async () => { if (await look()) { await press('esc', 'esc', 'esc', 'esc'); await gone(); } if (!WINDOWS) await stage.toTerminal(); await press('panel'); return see('open', (p) => p.rows.length || p.note); };
// Each key is seen before the next one: on a slow computer the list of before is still there for a moment, and one key too many goes past the list
const toList = (name) => async () => { const opened = await open(); for (let i = 0, at = opened.list; i < 8 && at?.split(', ')[0] !== name; i++) { await press('right'); at = (await until(`another list than ${at}`, async () => { const p = await look(); return p?.list && p.list.split(', ')[0] !== at.split(', ')[0] && p; })).list; } return { opened, ...(await see(`the list ${name}`, (p) => p.list?.split(', ')[0] === name)) }; };
const toFrames = toList('Frames'), toInbox = toList('Inbox'), leads = (r) => r.title === 'Server', frames = (p) => p.rows.filter((r) => !leads(r)); // among the frames a row leads to the server
const choose = async (what, test) => { for (let i = 0; i < 12 && !test((await look()).row || {}); i++) await press('down'); return see(what, (p) => p.row && test(p.row)); };
const toServer = async () => { await toFrames(); await choose('the way to the server', leads); await press('enter'); return see('the server', (p) => p.list?.startsWith('Frames') && p.rows.length && !p.rows.some(leads) && p.rows.some((r) => r.title === 'Invite somebody')); };
// What the page beside the list says
const beside = async (what, ...words) => {
  let text = '';
  return until(`the page beside the list: ${what}`, async () => { text = flat(WINDOWS ? (await stage.panel())?.page : (await ask('page'))?.text.join(' ')); return words.every((w) => has(text, w)) && text; }, 30).catch((e) => assert.fail(`${e.message.split(';')[0]}; not there: ${words.filter((w) => !has(text, w)).join(' | ')}; it says: ${text}`));
};
const enters = async () => { await press('enter'); await gone(); };
const yours = (r) => r.title === 'Monthly revenue' && !/, from ben,/.test(r.name), bens = (r) => r.title === 'Monthly revenue' && /, from ben,/.test(r.name);

// Until the tab in front says this. Claude Code asks about a folder that is new to it, and on Windows, where nothing else holds a command
// back, about each one in the frame of someone else. The answer is yes
const asked = new Set();
const through = (what, seconds = 120) => inFront(`Claude: ${what}`, async (t) => {
  const text = flat(t.text), about = /I trust this folder/.test(text) ? 'the folder' : /Do you want to proceed\?/.test(text) ? 'a command' : null;
  if (!about) return has(text, what);
  if (!asked.has(about)) { asked.add(about); await shot(`frames-claude-asks-about-${about}`); }
  if (/❯ (\d\. )?No/.test(text)) await press('down');
  await press('enter'); await sleep(1500);
}, seconds).then((t) => flat(t.text));

// ───────────────────────── the two of them ─────────────────────────

const HOME = os.homedir(), KEPT = path.join(HOME, '.config', 'fiindz', 'frames'), money = (who) => right(who).toFixed(2), PURPOSE = 'The monthly revenue for the tax office, 每月營收';
let ada, ben, net, dirs, ids;
const ok = (r) => { assert.equal(r.code, 0, r.err || r.out); return r.out; };
const mine = async () => (await json('tty')).filter((t) => t.title === 'Monthly revenue');

before(async () => {
  await stage.stage(); if (WINDOWS) await stage.closeAll();
  ada = person('ada', { FIINDZ_AI: '0' }, HOME); ben = person('ben', { FIINDZ_AI: '0', FIINDZ_PASSPHRASE: PASS.ben }, path.join(mkdtempSync(path.join(os.tmpdir(), 'ben-')), 'ben')); agent(ben);
  const shop = premises(ada, ben); dirs = shop.dirs;
  // Ada works in this folder every day, and lets Claude run the program of the shop
  const state = path.join(HOME, '.claude.json'), known = JSON.parse(readFileSync(state, 'utf8')), settings = path.join(HOME, '.claude', 'settings.json'), set = JSON.parse(readFileSync(settings, 'utf8'));
  for (const p of [dirs.ada, dirs.ada.replaceAll('\\', '/')]) known.projects[p] = { hasTrustDialogAccepted: true, hasCompletedProjectOnboarding: true, allowedTools: [] };
  writeFileSync(state, JSON.stringify(known)); writeFileSync(settings, JSON.stringify({ ...set, permissions: { ...set.permissions, allow: [...set.permissions.allow, 'Bash(node report.mjs:*)'] } }));
  ids = { ben: claude(ben, 12, { cwd: dirs.ben, commit: shop.commit, title: 'Monthly revenue', recap: `The revenue of November 2026 is ${money('ben')} EUR.`, typed: ['What was the revenue in November 2026? The orders are in ~/exports/orders.csv', ...FRAME.ben.said], at: new Date(Date.now() - 36e5).toISOString(), tools: [['Bash', { command: command(ben.at(...FILE.split('/')), FRAME.ben.means) }]] }) };
  net = await keeper(ada);
  if (!WINDOWS) await stage.toTerminal(); // macOS asks about Terminal only while it is running
  ok(await fiindz('--panel', 'on'));
  if (!WINDOWS) {
    for (let i = 0; i < 40 && !(await ask('push', { id: 'com.apple.UserNotificationCenter', button: 'Allow' })); i++) await sleep(500); // about Terminal, once: the test of the panel may have said yes before
    execFileSync('bash', [path.join(import.meta.dirname, 'mac', 'setup.sh'), 'panel'], { stdio: 'inherit' }); await sleep(1500);
  }
}, { timeout: 300000 });
after(async () => { await fiindz('--panel', 'off'); await net?.stop(); });

test('an account of their own: a name and a passphrase, typed in a terminal', { timeout: 120000 }, async () => {
  await prompt(dirs.ada); await line(`fiindz frame join '${net.first}'`);
  await screen('Your name there'); await line('ada'); await screen('Your passphrase'); await line(PASS.ada); await screen('Once more'); await line(PASS.ada);
  const said = await screen(`You are ada on ${net.url}`); await shot('frames-01-joined');
  for (const two of ['amber river', 'river seven', 'seven kites']) { // one word alone can be in the passphrase that it suggests
    assert.ok(!said.includes(two), `the passphrase is not on the screen: ${said}`); assert.ok(!readFileSync(path.join(KEPT, 'account.json'), 'utf8').includes(two), 'nor in a file');
  }
  // out, and in again: with the wrong passphrase and with the right one
  await line('fiindz frame logout'); await until('logged out', async () => (await ada.run(['me'])).code !== 0);
  await line(`fiindz frame login ${net.url} --name ada`); await screen('Passphrase'); await line('amber river seven'); await screen('that name and that passphrase do not go together');
  await line(`fiindz frame login ${net.url} --name ada`); await screen(/not go together.*Passphrase/); await line(PASS.ada); await until('logged in', async () => /^ada on /.test((await ada.run(['me'])).out)); await shot('frames-02-logged-in');
});

test('Claude Code counts the revenue the way Ada means it', { timeout: 180000 }, async () => {
  await prompt(dirs.ada); await line("claude 'What was the revenue in November 2026? The orders are in ~/exports/orders.csv'");
  await through(/The revenue of 2026-11 is \d+\.\d\d EUR/); await sleep(800); await line('Revenue counts on the day it was paid, without tax and minus refunds');
  await through(`${money('ada')} EUR`); await until('its title', async () => (await mine()).length === 1); await shot('frames-03-session');
});

test('the list of frames is empty at first, and makes one of the session in this tab', { timeout: 180000 }, async () => {
  let p = await toFrames(); assert.deepEqual(p.rows.map((r) => r.title), ['Server']); assert.equal(p.note, 'no frame yet'); assert.equal(p.does.make, 'new from this tab'); await beside('what a frame is', 'A frame is how you got to a result', `${SIGNS.make} makes one of the session in this tab`, 'Paste the link into the search'); await shot('frames-04-none');
  await press('make'); await gone(); await screen('What belongs to this frame'); await sleep(500); await shot('frames-05-make');
  if (!WINDOWS) { const { name } = (await stage.tabs()).find((t) => t.front); assert.ok(!/\w=/.test(name), `nothing of the environment is in the title of the window: ${name}`); }
  // what it is for, the question, what was decided, the command, and the file with what is in it
  await press('down'); await stage.type(PURPOSE); await press('down', 'down', 'down', 'use', 'down', 'space', 'down', 'space', 'down', 'space', 'space');
  await screen('the file itself goes along'); await shot('frames-06-filled'); await press('enter'); await screen('monthly-revenue, version 1, is kept on this computer');
  const made = JSON.parse(ok(await ada.run(['show', 'monthly-revenue', '--json']))), frame = made.frame || made;
  assert.equal(frame.purpose, PURPOSE); assert.deepEqual(frame.decided, ['Revenue counts on the day it was paid, without tax and minus refunds']);
  assert.match(frame.steps.join('\n'), /node report\.mjs \S*orders\.csv\S* --month 2026-11 --date paid --tax without --refunds minus/); assert.match(frame.result, new RegExp(money('ada')));
  assert.equal(frame.sources.length, 1); assert.ok(frame.sources[0].hash);
  // what another program reads from it, also one that expects the letters of an old Windows
  for (const [name, sh] of Object.entries(stage.shells || {})) assert.equal(JSON.parse((await sh('fiindz frame show monthly-revenue --json')).out).purpose, PURPOSE, name);
});

test('it is shared with someone, and gives Ben the number of Ada', { timeout: 180000 }, async () => {
  const [link] = ok(await ada.run(['invite'])).split('\n'); ok(await ben.run(['join', link, '--name', 'ben'])); ok(await ada.run(['inbox']));
  const p = await toFrames(); assert.equal(frames(p).length, 1); assert.ok(yours(p.row), 'the first frame, not the way to the server'); assert.equal(p.does.enter, 'go on in it'); assert.equal(p.does.share, 'share'); assert.equal(p.page.title, 'Monthly revenue');
  await beside('what Ada decided', PURPOSE, `${money('ada')} EUR`, 'without tax and minus refunds'); await shot('frames-07-own');
  await press('share'); await gone(); await screen('With whom'); await press('space'); await sleep(300); await shot('frames-08-share'); await press('enter'); await screen('Share version 1 with ben? Enter again'); await sleep(500); await press('enter'); await screen('ben has version 1');
  assert.match(ok(await ben.run(['inbox'])), /ada\/monthly-revenue, version 1, from ada/);
  assert.match(ok(await ben.run(['use', 'ada/monthly-revenue', '--yes'], { cwd: dirs.ben })), new RegExp(`Revenue ${MONTH}: ${money('ada')} EUR`));
});

test('what comes from Ben is counted behind the name of the list, and stands in it', { timeout: 180000 }, async () => {
  ok(await ben.run(['make', ids.ben, '--purpose', FRAME.ben.purpose, '--prompt', 'Give me the revenue of November 2026, by what was shipped.', ...FRAME.ben.said.flatMap((d) => ['--decided', d]), '--step', command(ben.at(...FILE.split('/')), FRAME.ben.means), '--result', `Revenue ${MONTH}: ${money('ben')} EUR`, '--with', 'orders.csv', '--yes'], { cwd: dirs.ben }));
  ok(await ben.run(['share', 'monthly-revenue', 'ada', '--with', 'orders.csv', '--yes'])); ok(await ben.run(['send', 'ada', 'Why is your number smaller than mine?', '--frame', 'ada/monthly-revenue', '--kind', 'question']));
  // the panel asks the server once a minute: here that minute is over
  const inbox = path.join(KEPT, 'inbox.json'); writeFileSync(inbox, JSON.stringify({ ...JSON.parse(readFileSync(inbox, 'utf8')), at: new Date(Date.now() - 12e4).toISOString() }));
  await open(); await see('a frame, a letter, and Ben who has come', (p) => p.lists.includes('Frames, 2 new') && p.lists.includes('Inbox, 1 new'), 30); await shot('frames-09-two-new');
  await toInbox(); let p = await see('the letter', (x) => x.rows[0]?.title === 'ben'); assert.match(p.rows[0].name, /^ben, asks about Monthly revenue, (new · )?Why is your number smaller than mine\?/); /* new for two seconds: a slow computer reads the screen after that */ assert.equal(p.does.enter, 'read and answer'); await beside('the letter', 'Why is your number smaller than mine?', /about Monthly revenue, version 1/); await shot('frames-10-letter');
  await see('it was on the screen, so it is not new any more', (x) => x.lists.includes('Inbox') && !/new · /.test(x.rows[0].name), 30);
  await toFrames(); p = await see('both frames', (x) => frames(x).length === 2); assert.deepEqual(frames(p).map((r) => [r.title, bens(r)]), [['Monthly revenue', true], ['Monthly revenue', false]]);
  await beside('a frame', 'What it is for'); const light = await stage.flash(KEYS.down); assert.ok(light < 100, `the dark page flashes: ${light} of 255`);
  const q = await choose('the frame of Ben', bens); assert.equal(q.does.enter, 'look, then go in'); assert.equal(q.does.share, undefined, 'only who made it can share it'); await see('what is the same here', (x) => /4 of 4 the same here/.test(x.page.notes.join()));
  await beside('what Ben decided, and what is here', FRAME.ben.purpose, FRAME.ben.said[0], `${money('ben')} EUR`, 'it comes with the frame'); await shot('frames-11-bens');
  await press('esc'); await gone(); await open(); await see('only Ben is new', (x) => x.lists.includes('Frames, 1 new') && x.lists.includes('Inbox')); await toServer(); await choose('Ben', (r) => r.title === 'ben'); await shot('frames-11-server');
  await press('esc'); await see('back at the frames, on that row', (x) => x.row && leads(x.row)); await press('esc'); await gone(); await open(); await see('nothing new', (x) => x.lists.includes('Frames') && x.lists.includes('Inbox')); await press('esc'); await gone();
});

test('two frames side by side say why they give two numbers', { timeout: 120000 }, async () => {
  await toFrames(); await choose('the frame of Ben', bens); await press('tab'); await see('one mark', (p) => p.rows.filter((r) => r.marked).length === 1 && /compare/.test(p.does.both)); await choose('that of Ada', yours); assert.equal((await look()).does.both, 'compare with this one');
  await press('both'); const p = await see('the comparison', (x) => x.page.title === 'The two came out differently.', 30); assert.ok(p);
  await beside('both numbers and the reasons', money('ada'), money('ben'), 'This can be why', 'orders.csv', 'This cannot be why', 'report.mjs'); await shot('frames-12-compared');
  await press('esc', 'esc', 'esc'); await gone();
});

const toAda = async () => { await open(); await stage.type('revenue'); await see('the session of Ada', (p) => p.rows[0]?.title === 'Monthly revenue'); await enters(); await screen(`${money('ada')} EUR`); };
const intoBens = async () => { await toFrames(); await choose('the frame of Ben', bens); await enters(); await screen('4 of 4 the same here'); await sleep(400); await shot('frames-13-before'); await readOn(); await press('enter'); return through(`${money('ben')} EUR, from`); };
test('in the frame of Ben Claude Code uses the data and the definitions of Ben', { timeout: 240000 }, async () => {
  await toAda(); const text = await intoBens(); assert.ok(!text.includes(money('ada'))); await shot('frames-14-in-bens');
});
test('"fiindz frame back" goes to the tab where Ada still has the session open', { timeout: 180000 }, async () => {
  const open = (await mine()).length; assert.equal(open, 1);
  await line('/exit'); await screen('"fiindz frame back" goes on where you were'); await sleep(500); await line('fiindz frame back'); const text = await screen(/without tax and minus refunds/); assert.ok(text.includes(money('ada'))); await shot('frames-15-back');
  assert.equal((await mine()).length, 1, 'Claude is not started a second time in the same session');
});
test('the panel has the way back as its first row', { timeout: 240000 }, async () => {
  await intoBens(); const p = await toFrames(); assert.equal(p.rows[0].title, 'Back to "Monthly revenue"'); assert.ok(p.rows[0].on); assert.equal(p.does.enter, 'go back'); await beside('where that is', 'You were in', '“Monthly revenue”', /code.shop/); await shot('frames-16-way-back');
  await enters(); await screen(/without tax and minus refunds/); assert.equal((await mine()).length, 1); assert.ok(!(await toFrames()).rows.some((r) => r.title.startsWith('Back'))); await press('esc'); await gone();
});

test('what Ben asks is asked in the frame: a copy of the session reads the letter, and answers with the number of Ada', { timeout: 180000 }, async () => {
  const settings = path.join(HOME, '.claude', 'settings.json'), was = readFileSync(settings, 'utf8'), set = JSON.parse(was), open = (await mine()).length;
  writeFileSync(settings, JSON.stringify({ ...set, permissions: { ...set.permissions, defaultMode: 'default' } })); // it asks about every file that it was not told of
  await toInbox(); await choose('the letter', (r) => r.title === 'ben'); await enters(); await screen('Ctrl+F ask it in the frame'); await press('ask');
  await screen(`ben asks: Why is your number smaller than mine? The revenue of ${MONTH} is ${money('ada')} EUR`); await shot('frames-17-asked'); writeFileSync(settings, was);
  const kept = path.join(HOME, '.claude', 'projects'), has = (words) => readdirSync(kept, { recursive: true }).filter((n) => n.endsWith('.jsonl') && readFileSync(path.join(kept, n), 'utf8').includes(words)).length;
  assert.deepEqual([has('ben asks something about this frame'), has('Revenue counts on the day it was paid, without tax and minus refunds')], [1, 2], 'the session of Ada stays as it was');
  assert.equal(ok(await ben.run(['inbox'])).includes('ada answers'), false, 'nothing was sent'); assert.ok((await mine()).length >= open);
});
test('a letter is read and answered', { timeout: 180000 }, async () => {
  await toInbox(); await choose('the letter', (r) => r.title === 'ben'); await enters(); await screen('Why is your number smaller than mine?'); await screen('Your answer'); await stage.type('I count what was paid, without tax.'); await sleep(300); await shot('frames-18-answer');
  await press('enter'); await screen('Send this to ben? Enter again'); await sleep(500); await press('enter'); await screen('sent to ben'); await press('esc');
  assert.match(ok(await ben.run(['inbox'])), /ada answers[^]*I count what was paid, without tax\./); assert.match((await toInbox()).rows[0].name, /^ben, asks about Monthly revenue, .*I count what was paid, without tax\./); await press('esc'); await gone();
});
test('Ben says how it went, with the agent of Ben: a notice comes by itself, takes nothing from the keyboard, and a click on it opens the inbox', { timeout: 240000 }, async () => {
  const b = await inside(ben, { cwd: dirs.ben }), sent = await b.call('feedback', { about: 'ada/monthly-revenue', worked: 'partly', summary: 'The refunds of November are missing.', used_for: ['The revenue of November'], problems: ['The column "refunded" is empty in all rows'], needs: ['Fill that column'] }); await b.end();
  assert.ok(!sent.bad && !sent.error, sent.text || JSON.stringify(sent.error)); assert.match(b.asked[0], /^Send this feedback to ada\?/, 'Ben has seen it before');
  await prompt(dirs.ada); const n = await until('the notice', async () => { const x = await stage.notice(); return x?.text && x; }, 100); // the panel asks once a minute
  assert.match(flat(n.text), /ben gives feedback/); assert.ok(flat(n.text).includes('The refunds of November are missing.'), n.text); const [x, y, wide, high] = n.at, middle = [Math.round(x + wide / 2), Math.round(y + high / 2)];
  await ask('click', { at: middle, wheel: 0 }); await stage.typing('while the notice is there'); await shot('frames-19-notice'); // it stays while the mouse is on it
  await ask('click', { at: middle });
  const p = await see('the inbox, at that row', (q) => q.list?.startsWith('Inbox') && q.row?.title === 'ben' && /feedback on/.test(q.row.name)); assert.equal(p.does.enter, 'answer with Claude'); assert.equal(await stage.notice(), null);
  await beside('the feedback', 'It worked in part', 'The refunds of November are missing.', 'What did not work', 'is empty in all rows', 'What would help', 'Fill that column'); await shot('frames-20-feedback'); await press('esc'); await gone();
});

test('a frame is removed from this computer after a question, and who made it still has it', { timeout: 120000 }, async () => {
  await toFrames(); await choose('the frame of Ben', bens); await press('away'); const p = await see('the question', (x) => /^remove /.test(x.does.enter || '')); assert.match(p.does.enter, /^remove “?Monthly revenue”? from this computer$/); assert.equal(p.note, 'who made it still has it'); await shot('frames-21-remove');
  await press('enter'); await see('it is gone', (x) => !x.rows.some(bens) && x.rows.some(yours)); await press('esc'); await gone();
  assert.ok(!ok(await ada.run(['list'])).includes('ben/')); assert.match(ok(await ben.run(['list'])), /monthly-revenue/);
});

test('Claude Code starts the server of the frames that it can ask itself', { timeout: 120000 }, async () => {
  await prompt(dirs.ada); await line('claude mcp add fiindz -- fiindz frame mcp'); await screen(/Added stdio MCP server fiindz/); await line('claude mcp list'); await screen(/fiindz: fiindz frame mcp - \S+ Connected/); await shot('frames-22-mcp');
});

test('before a server starts, a window says what it opens and to whom: Esc leaves it off, and Enter starts it', { timeout: 240000 }, async () => {
  ok(await ada.run(['data', 'share', `~/${FILE}`, 'ben', '--yes'])); await net.stop();
  const on = () => fetch(net.url, { signal: AbortSignal.timeout(2000) }).then(() => true, () => false), off = (r) => /your server is off/.test(r.name); assert.equal(await on(), false);
  await toServer(); await see('it is off', (p) => p.rows.some(off), 40); assert.equal((await choose('my server', off)).does.enter, 'start it again');
  await press('enter'); let p = await see('what it opens', (x) => x.asks);
  for (const words of ['Start your server again?', 'Only this computer reaches it.', 'Data that others can read', path.basename(FILE), 'ben', 'Keys in its .env', 'None.']) assert.ok(p.asks.includes(words), `${words}: ${p.asks}`);
  await shot('frames-23-before-it-starts'); await press('esc'); await see('the list again', (x) => !x.asks && x.rows.some(off)); assert.equal(await on(), false, 'Esc has started nothing');
  await press('enter'); await see('it asks again', (x) => x.asks); await sleep(500); await enters(); await until('the server is there again', on, 60); await screen(/a server on http:/); await shot('frames-24-started');
});

test('logged out, the frames stay and nothing new comes', { timeout: 120000 }, async () => {
  await prompt(dirs.ada); await line('fiindz frame logout'); await until('logged out', async () => (await ada.run(['me'])).code !== 0); await shot('frames-25-out');
  assert.ok(!existsSync(path.join(KEPT, 'account.json'))); const p = await toFrames(); assert.ok(p.rows.some(yours)); await press('esc'); await gone();
});
