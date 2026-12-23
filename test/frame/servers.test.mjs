// "I have started the server, and the page for sharing still says that I need one." What comes next is said where somebody looks for it:
// where the server runs, in fiindz frame servers, in the form for sharing, and in the last row of the frames in the panel.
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
// The last row of the frames, the page beside it, and what Enter types in a new tab
const row = async () => {
  app.refresh();
  await list.look();
  const r = list.rows('').rows.at(-1);
  assert.equal(r.kind, 'server');
  for (const k of ['id', 'title', 'folder', 'used', 'now']) assert.equal(typeof r[k], 'string', k); // or the panel cannot read it
  await list.show('server');
  const p = sent.filter((m) => m.type === 'page').at(-1);
  assert.deepEqual([p.page, p.state], ['server', 'ready']);
  ran.length = 0;
  await list.go('server').catch((e) => ran.push(e.message));
  return { ...r, page: readFileSync(path.join(p.dir, 'index.html'), 'utf8'), types: ran[0] };
};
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
  assert.match(r.page, /class="missing">A server: none yet[\s\S]*class="missing">Your account: none yet[\s\S]*fiindz frame serve 4620 0\.0\.0\.0/);

  assert.match(r.page, /Somebody has sent you an invitation\?[\s\S]*Paste the link into the search/);

  net = await keeper(ada);
  assert.match(await look(), /Your server runs on http:\/\/127[\s\S]*The first one is yours/);
  panel.press('', { name: 'return' });
  await idle(panel);
  assert.equal(copied, 'fiindz frame join');
  r = await row();
  assert.deepEqual([r.does, r.live, r.used, r.types], ['make your account', true, 'on', ['join']]);
  assert.match(r.page, /class="here">A server: http:\/\/127[\s\S]*class="missing">Your account/);
  assert.ok(!r.page.includes(net.first.split('#')[1]), 'the invitation is not in a page');
  assert.ok(said(panel).includes(copied), 'on one line, or it cannot be copied with the mouse');
  const known = ok(await ada.run(['servers']));
  assert.match(known, /runs on this computer, keeps its things in ~[\\/]server data, nobody has an account there yet/);
  assert.ok(known.includes(`fiindz frame join '${net.first}'`));
  assert.match(known, /only this computer reaches it/);

  assert.match(ok(await ada.run(['join', '--name', 'ada'])), /^You are ada on http[\s\S]*Next, a link for somebody else: fiindz frame invite/);
  r = await row();
  assert.deepEqual([r.does, r.now, r.types], ['invite somebody', 'you are ada, and nobody else is there yet', ['invite']]);
  assert.match(await look(), /You are ada on http:[\s\S]*fiindz frame invite[\s\S]*has to run with 0\.0\.0\.0/);
  assert.match(ok(await ada.run(['servers'])), /you are ada there/);
  const link = ok(await ada.run(['invite'])).split('\n')[0];
  ok(await ben.run(['join', link, '--name', 'ben']));
  assert.match(await look(), /With whom\s+○ ben/);
  r = await row();
  assert.deepEqual([r.does, r.now], ['invite somebody else', 'you are ada, with ben']);
  assert.match(r.page, /class="same">ben {2}<small>sure, by invitation<\/small>[\s\S]*on a frame of yours asks with whom/);
});

// What the list shows for something that was pasted into the search, the page beside it, and what Enter types
const pasted = async (text) => {
  const { rows, note } = list.rows(text);
  assert.deepEqual([rows.length, rows[0].id, rows[0].kind, note], [1, 'invitation', 'server', 'an invitation']);
  sent.length = ran.length = 0;
  await list.show('invitation');
  await list.go('invitation').catch((e) => ran.push(e.message));
  return { ...rows[0], page: readFileSync(path.join(sent.at(-1).dir, 'index.html'), 'utf8'), types: ran[0] };
};

test('who takes an invitation is news for the one who made it, until the row was looked at', { skip: worker }, async () => {
  const carl = person('carl', { FIINDZ_PASSPHRASE: PASS.ben }),
    link = ok(await ada.run(['invite'])).split('\n')[0],
    counts = () => sent.filter((m) => m.type === 'news').map((m) => m.count);
  ok(await carl.run(['join', link, '--name', 'carl']));
  app.refresh();
  list.rows('');
  app.account.inbox.at = '2026-12-01T00:00:00Z'; // the last look at the server is long ago
  sent.length = 0;
  await list.news();
  assert.deepEqual(counts(), [1]);
  await list.look();
  let { rows, note } = list.rows('');
  assert.deepEqual([note, rows.at(-1).now, counts()], ['1 frame, carl has joined', 'carl has joined · you are ada, with ben, carl', [1, 0]]);
  assert.match(list.rows('').note, /carl has joined/, 'it stays until somebody looks at it');
  const { at } = app.account.people.carl,
    since = (when) => app.account.changePeople((all) => (all.carl.at = when));
  since(new Date(Date.now() - 25 * 36e5).toISOString());
  assert.equal(list.rows('').note, '1 frame', 'or for a day');
  since(at);
  await list.show('server');
  ({ rows, note } = list.rows(''));
  assert.deepEqual([note, rows.at(-1).now], ['1 frame', 'you are ada, with ben, carl']);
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
  await net.stop();
  assert.match(ok(await ben.run(['servers'])), /does not answer, you are ben there/);
  let r = await row();
  assert.deepEqual([r.does, r.now, r.used, r.live], ['start it again', 'your server is off', 'off', false]);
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
