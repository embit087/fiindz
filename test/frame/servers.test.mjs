// "I have started the server, and the page for sharing still says that I need one." What comes next is said where somebody looks for it:
// where the server runs, in fiindz frame servers, in the form for sharing, and in the list Server of the panel, with the people in it.
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { keeper, office, PASS, person } from './made-up/world.mjs';

let ada, ben, o, net, app, desk, list;
const was = { ...process.env },
  worker = !!process.env.FIINDZ_TEST_WORKER, // that one does not run as fiindz frame serve
  sent = [],
  ran = [];
let clip = '', // in the place of the clipboard of this computer
  can = true;
const ok = (r) => {
  assert.equal(r.code, 0, r.err + r.out);
  return r.out;
};
before(async () => {
  ada = person('ada', { FIINDZ_PASSPHRASE: PASS.ada });
  ben = person('ben', { FIINDZ_PASSPHRASE: PASS.ben });
  o = office(ada, ben);
  ok(await ada.run(['make', '--title', 'Monthly revenue', '--purpose', 'For the tax office', '--yes'], { cwd: o.dirs.ada }));
  for (const k of Object.keys(process.env)) delete process.env[k];
  Object.assign(process.env, ada.env);
  process.chdir(o.dirs.ada);
  app = await import('../../lib/frame/app.mjs');
  ({ desk } = await import('../../lib/frame/desk.mjs')); // this process is Ada from here on
  const { framesList } = await import('../../lib/frame/list.mjs');
  list = framesList({
    emit: (m) => sent.push(m),
    changed: () => {},
    front: () => ({}),
    run: async (folder, words) => ran.push(words.slice(words.indexOf('frame') + 1)) > 0,
    open: async () => null,
    goTo: async () => true,
    copy: (t) => can && ((clip = t), true),
  });
});
after(async () => {
  process.chdir('/');
  Object.assign(process.env, was);
  await net?.stop();
});
const said = (p) =>
  p
    .draw(160, 50)
    .lines.map((l) => l.map(([, t]) => t).join(''))
    .join('\n');
// A row of the list Server, the page beside it, and what Enter types in a new tab
const row = async (id = 'server') => {
  app.refresh();
  await list.server.look();
  const { rows } = await list.server.rows(''),
    r = rows.find((x) => x.id === id);
  assert.equal(rows[0].id, 'server');
  for (const x of rows) for (const k of ['id', 'title', 'folder', 'used', 'now']) assert.equal(typeof x[k], 'string', `${x.id} ${k}`); // or the panel cannot read it
  if (!r) return null;
  await list.server.show(id);
  const p = sent.filter((m) => m.type === 'page').at(-1);
  assert.deepEqual([p.page, p.state], [id, 'ready']);
  ran.length = 0;
  await list.server.go(id).catch((e) => ran.push(e.message));
  return { ...r, page: readFileSync(path.join(p.dir, 'index.html'), 'utf8'), types: ran[0] };
};
const ids = async () => (await list.server.rows('')).rows.map((r) => r.id);
const idle = async (p) => {
  do await new Promise((r) => setTimeout(r, 10));
  while (p.busy);
  assert.equal(p.problem, '');
};

test('from no server to somebody to share with, and the form says each step', { skip: worker }, async () => {
  assert.match(ok(await ada.run(['servers'])), /No server runs on this computer[\s\S]*frame serve 4620 0\.0\.0\.0/);
  let copied = '';
  const { panel, ready } = await desk({ all: [], copy: (t) => (copied = t) });
  await ready;
  const key = app.frames.list()[0].key,
    look = async () => {
      panel.press('', { name: 'r', ctrl: true });
      await idle(panel);
      return said(panel);
    };
  panel.show(await panel.can.share(key));
  assert.match(said(panel), /With whom[\s\S]*no server runs on this computer[\s\S]*fiindz frame serve 4620 0\.0\.0\.0[\s\S]*Enter copy the command/);
  let r = await row();
  assert.deepEqual([r.does, r.live, r.folder], ['start a server', false, '']);
  assert.deepEqual(r.types, ['serve', '4620', '0.0.0.0', '--data', ada.at('frames')]);
  // before it starts it says what it opens, also when that is nothing, and the yes is a yes to just that
  assert.equal(r.asks, true);
  const asks = await list.server.asks('server');
  assert.deepEqual([asks.title, asks.does, asks.any], ['Start a server on this computer?', 'start a server', false]);
  assert.deepEqual(asks.blocks.map((b) => b.title), ['Where', 'Data that others can read', 'Keys in its .env']);
  assert.match(JSON.stringify(asks.blocks), /:4620.*Whoever is in this network reaches it.*None\. Each file.*None\./);
  ran.length = 0;
  await assert.rejects(list.server.go('server', 'another'), /what it opens has changed since: look again/);
  await list.server.go('server', asks.sure);
  assert.deepEqual(ran, [['serve', '4620', '0.0.0.0', '--data', ada.at('frames'), '--yes']]);
  assert.match(r.page, /class="missing">A server: none yet[\s\S]*class="missing">Your account: none yet[\s\S]*fiindz frame serve 4620 0\.0\.0\.0/);

  assert.match(r.page, /Somebody has sent you an invitation\?[\s\S]*Paste the link into the search/);
  assert.deepEqual(await ids(), ['server'], 'without an account there is nothing else in that list');

  net = await keeper(ada);
  assert.match(await look(), /Your server runs on http:\/\/127[\s\S]*The first one is yours/);
  panel.press('', { name: 'return' });
  await idle(panel);
  assert.equal(copied, 'fiindz frame join');
  r = await row();
  assert.deepEqual([r.does, r.live, r.used, r.types], ['make your account', true, 'on', ['join']]);
  assert.equal(r.asks, false, 'only a start is asked about');
  await assert.rejects(list.server.asks('server'), /that has changed since: look again/);
  assert.deepEqual([r.folder, r.link], ['yours', net.url]);
  assert.match(r.page, /class="here">A server: http:\/\/127[\s\S]*class="missing">Your account/);
  assert.ok(!r.page.includes(net.first.split('#')[1]), 'the invitation is not in a page');
  assert.ok(said(panel).includes(copied), 'on one line, or it cannot be copied with the mouse');
  const known = ok(await ada.run(['servers']));
  assert.match(known, /runs on this computer, keeps its things in ~[\\/]server data, nobody has an account there yet/);
  assert.ok(known.includes(`fiindz frame join '${net.first}'`));
  assert.match(known, /only this computer reaches it/);

  assert.match(ok(await ada.run(['join', '--name', 'ada'])), /^You are ada on http[\s\S]*Next, a link for somebody else: fiindz frame invite/);
  r = await row();
  assert.deepEqual([r.does, r.now, r.types], ['', 'you are ada, and nobody else is there yet', r.now]);
  assert.deepEqual(await ids(), ['server', 'you', 'invite']);
  r = await row('you');
  assert.deepEqual([r.title, r.link], ['ada, you', app.account.words('ada')]);
  assert.match(r.now, /^0 frames shared · 0\.0 of \d+ MB · 1 computer$/);
  assert.match(r.page, /Where you are logged in[\s\S]*this computer[\s\S]*fiindz frame logout/);
  assert.match(await look(), /You are ada on http:[\s\S]*fiindz frame invite[\s\S]*has to run with 0\.0\.0\.0/);
  assert.match(ok(await ada.run(['servers'])), /you are ada there/);
  can = false;
  await assert.rejects(list.server.act('invite'), /cannot be copied here: fiindz frame invite shows it/);
  can = true;
  assert.match(await list.server.act('invite'), /^copied/);
  assert.match(clip, new RegExp(`^${net.url}/i#[^ ]+$`), 'an invitation is one key: made here, and copied');
  r = await row('invite');
  assert.deepEqual([r.now, r.does, r.stays], ['the link is copied: send it to one person', 'copy another link', true]);
  assert.ok(!r.page.includes(clip.split('#')[1]), 'and it is in no page');
  await assert.rejects(list.server.act('server'), /needs a tab/);
  ok(await ben.run(['join', clip, '--name', 'ben']));
  assert.match(await look(), /With whom\s+○ ben/);
  r = await row();
  assert.deepEqual([r.does, r.now], ['', 'you are ada, with ben']);
  assert.match((await row('invite')).now, /^1 link not used yet$/, 'the one that could not be copied is still open, and the other one was used');
});

test('the people and what is shared: each is a row, with one key to write, to share and to take back', { skip: worker }, async () => {
  let r = await row('person-ben');
  assert.deepEqual([r.title, r.folder, r.now, r.does, r.types], ['ben', 'sure, by invitation', 'nothing shared yet', 'write to ben', ['send', 'ben']]);
  assert.ok(r.page.includes(app.account.words('ben')));
  ok(await ada.run(['share', 'monthly-revenue', 'ben', '--yes'], { cwd: o.dirs.ada }));
  ok(await ben.run(['send', 'ada', 'Is', 'it', 'with', 'tax?']));
  app.account.inbox.at = '2026-12-01T00:00:00Z';
  await list.news();
  r = await row('person-ben');
  assert.equal(r.now, '1 new letter · has 1 frame of yours');
  assert.match(r.page, /What ben has of yours[\s\S]*Monthly revenue[\s\S]*new, in the list Frames/);
  assert.ok(!r.page.includes('with tax'), 'a letter is new until it was opened');
  const shared = (await ids()).find((id) => id.startsWith('shared-'));
  r = await row(shared);
  assert.deepEqual([r.title, r.folder, r.does, r.away, r.types], ['Monthly revenue', 'with ben', 'share it with more', 'take back', ['share', 'monthly-revenue']]);
  assert.match((await row('you')).now, /^1 frame shared/);

  let found = await list.server.rows('BEN');
  assert.deepEqual([found.note, found.rows.filter((x) => x.fits).map((x) => x.id)], ['3 of 7 match', ['server', 'person-ben', shared]]);
  assert.equal((await list.server.rows('zebra')).note, 'nothing here fits that');

  for (const [id, why] of [['you', /that row stays/], ['invite', /that row stays/]]) assert.match((await list.server.remove([id])).why, why);
  found = await list.server.remove([shared]);
  assert.deepEqual(found, { done: [shared], said: 'monthly-revenue is taken back', why: '' });
  assert.equal(await row(shared), null);
  assert.match(ok(await ben.run(['list'])), /no frame|nothing/i, 'nobody can fetch it any more');
});

test('somebody who has written and was never added is a row too, and who is shut out is gone', { skip: worker }, async () => {
  const dora = person('dora', { FIINDZ_PASSPHRASE: PASS.ben }),
    link = ok(await ben.run(['invite'])).split('\n')[0];
  ok(await dora.run(['join', link, '--name', 'dora']));
  ok(await dora.run(['people', 'add', 'ada']));
  ok(await dora.run(['send', 'ada', 'Hello']));
  app.account.inbox.at = '2026-12-01T00:00:00Z';
  sent.length = 0;
  await list.news();
  assert.deepEqual(sent.filter((m) => m.type === 'news').map((m) => m.server), [1]);
  let r = await row('stranger-dora');
  assert.deepEqual([r.folder, r.does, r.types], ['not added', 'add dora', ['people', 'add', 'dora']]);
  assert.match(r.now, /has sent something, which stays closed until you add dora/);
  ok(await ada.run(['people', 'add', 'dora']));
  r = await row('person-dora');
  assert.deepEqual([r.folder, r.does, r.types], ['not compared yet', 'compare the words', ['people', 'check', 'dora']]);
  assert.deepEqual(await list.server.remove(['person-dora']), { done: ['person-dora'], said: 'nothing of dora comes in any more', why: '' });
  assert.ok(!(await ids()).some((id) => id.endsWith('dora')));
});

// What the list shows for something that was pasted into the search, the page beside it, and what Enter types
const pasted = async (text) => {
  const { rows, note } = list.rows(text);
  assert.deepEqual([rows.length, rows[0].id, rows[0].kind, note], [1, 'invitation', 'server', 'an invitation']);
  assert.deepEqual(await list.server.rows(text), { rows, note }, 'in both lists');
  sent.length = ran.length = 0;
  await list.show('invitation');
  await list.go('invitation').catch((e) => ran.push(e.message));
  return { ...rows[0], page: readFileSync(path.join(sent.at(-1).dir, 'index.html'), 'utf8'), types: ran[0] };
};

test('who takes an invitation is news for the one who made it, until the row was looked at', { skip: worker }, async () => {
  const carl = person('carl', { FIINDZ_PASSPHRASE: PASS.ben }),
    link = ok(await ada.run(['invite'])).split('\n')[0],
    counts = () => sent.filter((m) => m.type === 'news').map((m) => m.server),
    theirs = async () => (await list.server.rows('')).rows.find((r) => r.id === 'person-carl').now;
  ok(await carl.run(['join', link, '--name', 'carl']));
  app.refresh();
  list.rows('');
  app.account.inbox.at = '2026-12-01T00:00:00Z'; // the last look at the server is long ago
  sent.length = 0;
  await list.news();
  assert.deepEqual(counts(), [1]);
  assert.deepEqual([await theirs(), counts()], ['has joined', [1, 0]]);
  assert.equal(await theirs(), 'has joined', 'it stays until somebody looks at it');
  const { at } = app.account.people.carl,
    since = (when) => app.account.changePeople((all) => (all.carl.at = when));
  since(new Date(Date.now() - 25 * 36e5).toISOString());
  assert.equal(await theirs(), 'nothing shared yet', 'or for a day');
  since(at);
  await list.server.show('person-carl');
  assert.equal(await theirs(), 'nothing shared yet');
});

test('an invitation is taken where it is pasted: the link, or the command around it', { skip: worker }, async () => {
  const link = ok(await ada.run(['invite'])).split('\n')[0],
    [, secret] = link.split('#'),
    elsewhere = `https://frames.example.com/i#${secret}`;
  app.refresh();
  assert.match((await pasted(link)).now, /^this one is from you/);
  let r = await pasted(elsewhere.replace('.ada.', '.dora.'));
  assert.deepEqual([r.title, r.folder, r.does], ['dora invites you', 'frames.example.com', '']);
  assert.match(r.types, /^you are ada on 127[^ ]+, and there is room for one account: fiindz frame logout comes first/);
  assert.match((await pasted(link.replace('.ada.', '.dora.'))).now, /^you are ada there already\. To add dora: fiindz frame people add dora$/);

  ok(await ada.run(['logout']));
  for (const text of [link, `  ${link} `, `fiindz frame join '${link}'`, `Come in: ${link}.`]) {
    app.refresh();
    r = await pasted(text);
    assert.deepEqual([r.title, r.does, r.blocked, r.types], ['ada invites you', 'make your account', undefined, ['join', link]], text);
  }
  assert.match(r.page, /asks for a name and a passphrase[\s\S]*ada is added right away/);
  assert.ok(!r.page.includes(secret.slice(0, 22)), 'whoever has the link can use it, so it is not in a page');
  assert.deepEqual((await pasted(`https://frames.example.com/i#${secret.slice(0, 22)}`)).title, 'An invitation');
  for (const [text, why] of [
    [link.slice(0, -4), /a part of the link is missing/],
    [`${link.split('#')[0]}#`, /a part of the link is missing/],
    [elsewhere.replace('https', 'http'), /has to begin with https/],
  ]) {
    r = await pasted(text);
    assert.match(r.types, why, text);
    assert.deepEqual([r.does, r.blocked], ['', r.now]);
  }
  assert.equal(list.rows('https://example.com/import').note, 'no frame fits that', 'another link is a search as before');
  await assert.rejects(list.go('invitation'), /paste the link again/);
  ok(await ada.run(['login', net.url, '--name', 'ada']));
  app.refresh();
});

test('the invitation for the first account is for the person: not for an agent, not in JSON, not for others on this computer', { skip: worker }, async () => {
  const carl = person('carl'),
    his = await keeper(carl);
  try {
    const word = his.first.split('#')[1];
    assert.ok(ok(await carl.run(['servers'])).includes(word));
    assert.ok(!ok(await carl.run(['servers'], { env: { CLAUDECODE: '1' } })).includes(word));
    const [s, ...more] = JSON.parse(ok(await carl.run(['servers', '--json'])));
    assert.deepEqual([s.url, s.here, s.answers, s.empty, s.me, more.length], [his.url, true, true, true, null, 0]);
    assert.ok(!JSON.stringify(s).includes(word));
    if (process.platform !== 'win32') assert.equal(statSync(carl.at('.config', 'fiindz', 'frames', 'serving.json')).mode & 0o77, 0);
  } finally {
    await his.stop();
  }
  assert.match(ok(await carl.run(['servers'])), /is off, on this computer[^\n]*\n {2}to start it again: fiindz frame serve \d+ 127\.0\.0\.1 --data ~\/"server data"$/);
});

test('one that was stopped is still known, and does not answer. When it runs again there is no first account to make', { skip: worker }, async () => {
  assert.deepEqual([(await row()).away, (await row()).means], ['stop', 'all of it is there when it starts again']);
  assert.deepEqual(await list.server.remove(['server']), { done: [], said: 'the server is off', why: '' });
  assert.match((await list.server.remove(['server'])).why, /it does not run on this computer/, 'and it is stopped once');
  await net.stop();
  assert.match(ok(await ben.run(['servers'])), /does not answer, you are ben there/);
  let r = await row();
  assert.deepEqual([r.does, r.now, r.used, r.live, r.asks], ['start it again', 'your server is off', 'off', false, true]);
  assert.equal((await list.server.asks('server')).title, 'Start your server again?');
  assert.deepEqual([r.away, await row('invite')], [undefined, null], 'there is nothing to stop, and nobody can be invited');
  assert.deepEqual([r.types[0], r.types.slice(2)], ['serve', ['127.0.0.1', '--data', ada.at('server data')]]);
  net = await keeper(ada);
  assert.equal(net.first, undefined);
  r = await row(); // on another port, as a laptop has another address in another network
  assert.deepEqual([r.does, r.now, r.blocked], ['', 'your server has another address now', r.now]);
  assert.match(r.types, /^Your server runs on http/, 'it is two commands, so none is typed, and it says why');
  const old = app.account.me.server;
  assert.ok(r.page.includes(`fiindz frame login ${net.url} --moved ${old}`.replace('--moved', '<i>--moved</i>')));
  ok(await ada.run(['logout']));
  ok(await ada.run(['login', net.url, '--name', 'ada', '--moved', old]));
  assert.equal((await row()).now, 'you are ada, with ben, carl');
  ok(await ada.run(['logout']));
  r = await row();
  assert.deepEqual([r.does, r.types], ['log in', ['login', net.url]]);
  assert.match(ok(await ada.run(['servers'])), /runs on this computer[^\n]*you are not logged in there\n {2}fiindz frame login http/);
});
