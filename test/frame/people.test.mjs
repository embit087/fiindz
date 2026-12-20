// Two people with separate homes and logins and a real server process between them: the whole way, as they would type it.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { ASK, right, verdict } from './made-up/dataset.mjs';
import { claude, decisions, everything, keeper, kept, office, PASS, person, withGemini } from './made-up/world.mjs';

const OWN = /^(\.config|\.cache|started\.jsonl|server data|\.claude\/projects\/.*visits)/;
let ai, ada, ben, o, net;
before(async () => {
  ai = await decisions();
  ada = person('ada', { OPENAI_BASE_URL: ai.url, OPENAI_API_KEY: 'made-up', FIINDZ_PASSPHRASE: PASS.ada });
  ben = person('ben', { ...withGemini(ai), FIINDZ_PASSPHRASE: PASS.ben });
  o = office(ada, ben);
  net = await keeper(ada);
  ada.config({
    ai: true,
    aiFrames: true,
    topics: [{ name: 'Revenue', about: 'The monthly revenue for the tax office: what was really paid to us', folders: ['~/code/shop'] }],
  });
  ben.config({
    ai: true,
    aiFrames: true,
    aiWith: 'gemini',
    topics: [{ name: 'Revenue', about: 'The monthly revenue for the warehouse: what has left the house', folders: ['~/work/shop'] }],
  });
});
after(async () => {
  ai.close();
  await net.stop();
});
const ok = (r) => {
    assert.equal(r.code, 0, r.err + r.out);
    return r.out;
  },
  no = (r, re) => {
    assert.equal(r.code, 2, r.out);
    assert.match(r.err, re);
  },
  at = (p) => ({ cwd: o.dirs[p.name] }),
  json = (r) => JSON.parse(ok(r));
const files = (d) =>
  readdirSync(d, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.join(e.parentPath || e.path, e.name));

test('an account: with the first invitation, then with one of Ada, and both know whose key is whose', async () => {
  no(await ben.run(['list', '--json']).then(() => ben.run(['inbox'])), /no account here yet/);
  assert.match(ok(await ada.run(['join', net.first, '--name', 'ada'])), /^You are ada on http:\/\/127/);
  no(await ben.run(['join', net.first, '--name', 'ben']), /used already/);
  const link = ok(await ada.run(['invite'])).split('\n')[0];
  assert.match(link, /\/i#[\w-]{22}\.[\w-]{22}\.ada\.[\w-]{11}$/);
  no(await ben.run(['join', link, '--name', 'ada']), /there is a ada here already/);
  no(await ben.run(['join', link, '--name', 'ben'], { env: { FIINDZ_PASSPHRASE: 'short' } }), /too short/);
  no(await ben.run(['join', link, '--name', '../ben']), /small letters/);
  assert.match(ok(await ben.run(['join', link, '--name', 'ben'])), /ada is added\. The invitation came from ada/);
  no(await person('carl', { FIINDZ_PASSPHRASE: PASS.carl }).run(['join', link, '--name', 'carl']), /used already/);
  assert.match(ok(await ada.run(['inbox'])), /ben came with your invitation, and is added/);
  const words = async (p, n) => json(await p.run(['people', '--json'])).find((x) => x.name === n),
    me = async (p) => json(await p.run(['me', '--json']));
  assert.deepEqual([(await words(ada, 'ben')).words, (await words(ada, 'ben')).sure], [(await me(ben)).words, 'invitation']);
  assert.deepEqual([(await words(ben, 'ada')).words, (await words(ben, 'ada')).sure], [(await me(ada)).words, 'invitation']);
  if (process.platform !== 'win32')
    for (const f of ['account.json', 'people.json'])
      assert.equal(statSync(ada.at('.config', 'fiindz', 'frames', f)).mode & 0o77, 0, 'only its owner can read it');
});
test('a frame shared with one person, with its data: Ben gets the number of Ada, Ada keeps it, and Ben has the one of Ben again', async () => {
  ok(await ada.run(['make'], at(ada)));
  ok(await ben.run(['make'], at(ben)));
  no(
    await ada.run(['share', 'monthly-revenue', 'ben', '--with', 'orders.csv'], at(ada)),
    /ben will get version 1\.[\s\S]*These files go along: ~\/exports\/orders\.csv \(395 rows, 21 KB\)[\s\S]*add --yes/,
  );
  assert.equal(
    ok(await ada.run(['share', 'monthly-revenue', 'ben', '--with', 'orders.csv', '--yes'], at(ada))),
    'ben has version 1 of monthly-revenue, with its data',
  );
  assert.match(ok(await ben.run(['list'], at(ben))), /^new: ada\/monthly-revenue, version 1, from ada/);
  const mine = everything(ben.home, OWN);
  no(await ben.run(['use', 'ada/monthly-revenue', ASK], at(ben)), /look at it first/);
  no(
    await ben.run(['show', 'ada/monthly-revenue'], { ...at(ben), env: { CLAUDECODE: '1' } }),
    /a person (has to look|looks first)|nobody has looked/,
  );
  assert.equal(verdict(ok(await ben.run(['use', 'ada/monthly-revenue', ASK, '--yes'], at(ben)))), 'ada');
  assert.deepEqual(everything(ben.home, OWN), mine);
  assert.equal(verdict(ok(await ben.run(['use', 'monthly-revenue', ASK], at(ben)))), 'ben');
  assert.equal(verdict(ok(await ada.run(['use', 'monthly-revenue', ASK], at(ada)))), 'ada');
  assert.match(ok(await ben.run(['back'], at(ben))), /^back to/);
});
test('the server can read nothing of it', () => {
  const all = files(net.dir);
  assert.ok(all.length >= 6);
  for (const f of all) {
    const t = readFileSync(f).toString('latin1');
    for (const word of [
      'revenue',
      'Revenue',
      'tax office',
      'orders.csv',
      'paid',
      '29606',
      'report.mjs',
      'S-1001',
      ...Object.values(PASS),
      'amber',
      'acme',
    ])
      assert.ok(!t.includes(word), `${word} in ${path.relative(net.dir, f)}`);
  }
  assert.ok(
    !all.some((f) => readFileSync(f).includes(JSON.parse(readFileSync(ada.at('.config', 'fiindz', 'frames', 'account.json'), 'utf8')).keys.box.d)),
    'no private key',
  );
  assert.ok(
    !all.some((f) =>
      readFileSync(f).includes(JSON.parse(readFileSync(ada.at('.config', 'fiindz', 'frames', 'account.json'), 'utf8')).token.split('.')[2]),
    ),
    'nor the word that opens the account',
  );
});
test('a question, an answer and a result go back and forth', async () => {
  assert.equal(
    ok(await ben.run(['send', 'ada', 'Why is it less than mine in November?', '--frame', 'ada/monthly-revenue'])),
    'sent to ada, as a question',
  );
  const list = ok(await ada.run(['inbox']));
  assert.match(list, /1 {2}ben asks · Monthly revenue, version 1 · 1m · new/);
  const l = ok(await ada.run(['inbox', '1']));
  assert.match(l, /^ben asks, 1m ago, about your frame monthly-revenue, version 1\n/);
  assert.match(l, /Why is it less than mine/);
  assert.match(l, /--re 1/);
  assert.match(l, /fiindz frame use monthly-revenue/);
  assert.ok(!/new/.test(ok(await ada.run(['inbox']))));
  assert.equal(ok(await ada.run(['send', 'ben', 'I count what was paid, without tax, minus refunds.', '--re', '1'])), 'sent to ben, as an answer');
  assert.equal(
    ok(await ada.run(['send', 'ben', `Revenue 2026-11: ${right('ada')} EUR`, '--frame', 'monthly-revenue', '--kind', 'result'])),
    'sent to ben, as a result',
  );
  ok(await ben.run(['inbox']));
  assert.match(ok(await ben.run(['inbox', '1'])), /^ada answers, 1m ago, about the frame ada\/monthly-revenue/);
  assert.match(
    ok(await ben.run(['inbox', '2'])),
    /^ada has a result[\s\S]*The frame has another number: The revenue of October 2026/,
    'another month, so another number, and it says so',
  );
  no(await ben.run(['inbox', '1'], { env: { CLAUDECODE: '1' } }).then((r) => (r.code ? r : { code: 2, err: 'seen before' })), /seen before/);
  no(await ben.run(['send', 'ada', 'hi', '--yes'], { env: { CLAUDECODE: '1' } }), /needs the yes of the person/);
});
test('why the two are different, with the frame that came', async () => {
  const r = json(await ben.run(['compare', 'monthly-revenue', 'ada/monthly-revenue', '--json'], at(ben)));
  assert.equal(r.results, 'different');
  assert.deepEqual([...new Set(r.rows.filter((x) => x.can === 'yes').map((x) => x.what))], ['data', 'definition', 'step']);
});
test('a new version goes only to those who are named, and the old one stays', async () => {
  ok(await ada.run(['make', '--decided', 'Round to cents, never to euros'], at(ada)));
  assert.ok(!/new:/.test(ok(await ben.run(['list']))));
  assert.equal(
    ok(await ada.run(['share', 'monthly-revenue', '--yes'])),
    'ben has version 2 of monthly-revenue, with its data',
    'without a name: those who have it already',
  );
  const { key } = json(await ada.run(['list', '--json'])).find((f) => f.name === 'monthly-revenue'),
    here = () => JSON.parse(readFileSync(ada.at('.config', 'fiindz', 'frames', 'kept', key, 'here.json'), 'utf8')).versions[2],
    was = here();
  assert.deepEqual(was.shared, ['ben']);
  assert.match(ok(await ada.run(['make'], at(ada))), /nothing is different from version 2/);
  assert.deepEqual(here(), was, 'and it is still known who has that version');
  const r = await ben.run(['inbox', '--json']);
  assert.ok(Array.isArray(json(r).letters), 'what is new does not stand in the way of a program that reads this');
  assert.match(r.err, /new: ada\/monthly-revenue, version 2, from ada/);
  assert.equal(json(await ben.run(['show', 'ada/monthly-revenue', '--json', '--yes'])).decided.length, 4);
  assert.equal(json(await ben.run(['show', 'ada/monthly-revenue', '--version', '1', '--json', '--yes'])).decided.length, 3);
  no(await ben.run(['share', 'ada/monthly-revenue', 'ada', '--yes']), /this is the frame of ada/);
});
test('a second computer: the passphrase opens the account, the own frames come back, and the first one can be shut out', async () => {
  const two = person('ada-two', { FIINDZ_PASSPHRASE: PASS.ada });
  no(await two.run(['login', net.url, '--name', 'ada'], { env: { FIINDZ_PASSPHRASE: 'amber river seven kite' } }), /do not go together/);
  assert.match(ok(await two.run(['login', net.url, '--name', 'ada'])), /yours, from another computer: monthly-revenue, version 2/);
  const me = json(await two.run(['me', '--json']));
  assert.equal(me.words, json(await ada.run(['me', '--json'])).words);
  assert.equal(me.devices.length, 2);
  const f = json(await two.run(['show', 'monthly-revenue', '--json']));
  assert.deepEqual([f.owner, f.version, f.decided.length], [null, 2, 4]);
  ok(await two.run(['logout', '--everywhere']));
  no(await ada.run(['me']), /not logged in here/);
  no(await two.run(['me']), /no account here yet/);
  ok(await ada.run(['logout']));
  ok(await ada.run(['login', net.url, '--name', 'ada']));
  assert.equal(json(await ada.run(['me', '--json'])).devices.length, 1);
  assert.equal(json(await ada.run(['people', '--json'])).length, 1, 'the people are still known');
  ok(await ada.run(['passphrase'], { env: { FIINDZ_NEW_PASSPHRASE: 'granite pigeon eleven boats' } }));
  no(await two.run(['login', net.url, '--name', 'ada']), /do not go together/);
  ok(await ada.run(['passphrase'], { env: { FIINDZ_PASSPHRASE: 'granite pigeon eleven boats', FIINDZ_NEW_PASSPHRASE: PASS.ada } }));
});
test('on a second computer the server says who has a frame, and that is no reason to send them the next version', async () => {
  ok(await ada.run(['make', '--new', '--title', 'Returns', '--purpose', 'What came back'], at(ada)));
  ok(await ada.run(['share', 'returns', 'ben', '--yes']));
  const two = person('ada-again', { FIINDZ_PASSPHRASE: PASS.ada }),
    here = (key) => JSON.parse(readFileSync(two.at('.config', 'fiindz', 'frames', 'kept', key, 'here.json'), 'utf8')).versions[1],
    mine = async () => json(await two.run(['list', '--json'])).find((f) => f.name === 'returns');
  ok(await two.run(['login', net.url, '--name', 'ada']));
  const { key } = await mine();
  assert.deepEqual([here(key).with, here(key).shared], [['ben'], undefined]);
  no(
    await two.run(['share', 'returns', '--yes']),
    /with whom\? The server says that it went to ben from another computer\. Name those you mean: fiindz frame share returns ben/,
  );
  const entry = json(await two.lib('app.mjs', 'entryOf', key));
  assert.deepEqual(json(await two.lib('app.mjs', 'heldBy', entry)), ['ben'], 'it is shown');
  assert.deepEqual(json(await two.lib('app.mjs', 'sharedWith', entry)), []);
  ok(await two.run(['unshare', 'returns', '--yes']));
  assert.deepEqual([here(key).with || [], here(key).shared || []], [[], []]);
  no(await two.run(['share', 'returns', '--yes']), /with whom\?/);
  ok(await two.run(['logout']));
  assert.ok(!/returns/.test(ok(await ben.run(['list']))), 'taken back before Ben had looked');
  ok(await ada.run(['remove', 'returns', '--yes']));
});
test('two computers of one person give two versions the same number: nobody gets the one for the other', async () => {
  const two = person('ada-three', { FIINDZ_PASSPHRASE: PASS.ada }),
    carl = person('carl-two', { FIINDZ_PASSPHRASE: PASS.carl }),
    make = async (p, dir, ...more) => ok(await p.run(['make', '--frame', 'doors', ...more, '--yes'], { cwd: dir })).split('\n')[0],
    NEW = ['Round to cents', 'A draft, not for Carl', 'Blue ones too', 'Green ones too', 'And red ones'],
    has = async (p, name, ...more) => {
      const f = json(await p.run(['show', name, '--json', '--yes', ...more]));
      return [f.version, ...NEW.filter((d) => f.decided.includes(d))];
    };
  ok(await carl.run(['join', ok(await ada.run(['invite'])).split('\n')[0], '--name', 'carl']));
  ok(await ada.run(['inbox']));
  ok(await ada.run(['make', '--new', '--title', 'Doors', '--purpose', 'Which doors we sell', '--decided', 'Without tax', '--yes'], at(ada)));
  ok(await ada.run(['share', 'doors', 'ben', '--yes']));
  ok(await two.run(['login', net.url, '--name', 'ada']));
  ok(await two.run(['people']));
  two.put('code/shop/a.txt', 'a');
  claude(two, 31, { cwd: two.at('code', 'shop'), title: 'Doors, on the train', recap: 'Done', typed: ['And the doors?'] });
  await make(two, two.at('code', 'shop'), '--decided', 'A draft, not for Carl');
  assert.equal(ok(await two.run(['share', 'doors', 'ben', '--yes'])), 'ben has version 2 of doors');
  assert.match(await make(ada, at(ada).cwd, '--decided', 'Round to cents'), /^doors, version 2,/);
  assert.equal(
    ok(await ada.run(['share', 'doors', 'carl', '--yes'])),
    'carl has version 3 of doors\nVersion 2 is one from another computer of yours, so the one from here is version 3 now. What is new in one of them is not in the other',
  );
  assert.match(ok(await carl.run(['list'])), /^new: ada\/doors, version 3, from ada/);
  assert.deepEqual(await has(carl, 'ada/doors'), [3, 'Round to cents']);
  assert.deepEqual(
    [await has(ada, 'doors'), await has(ada, 'doors', '--version', '2')],
    [
      [3, 'Round to cents'],
      [2, 'A draft, not for Carl'],
    ],
  );
  assert.match(ok(await two.run(['list'])), /^yours, from another computer: doors, version 3$/m);
  assert.deepEqual(await has(ben, 'ada/doors'), [2, 'A draft, not for Carl'], 'and Ben has the one that was meant for Ben');
  // the same, found when it is looked for what is new
  await make(two, two.at('code', 'shop'), '--decided', 'Blue ones too');
  ok(await two.run(['share', 'doors', 'ben', '--yes']));
  await make(ada, at(ada).cwd, '--decided', 'Green ones too');
  await make(ada, at(ada).cwd, '--decided', 'And red ones');
  assert.match(
    ok(await ada.run(['list'])),
    /^yours, from another computer: doors, version 4\. What you made here is version 5 to 6 now\. What is new in one of them is not in the other$/m,
  );
  assert.deepEqual(
    [await has(ada, 'doors', '--version', '4'), await has(ada, 'doors', '--version', '5'), await has(ada, 'doors')],
    [
      [4, 'Round to cents', 'Blue ones too'],
      [5, 'Round to cents', 'Green ones too'],
      [6, 'Round to cents', 'Green ones too', 'And red ones'],
    ],
  );
  assert.doesNotMatch(ok(await ada.run(['list'])), /another computer/, 'it is said once');
  assert.match(ok(await ada.run(['use', 'doors', ASK], at(ada))), /going on with/, 'and the sessions are still those of their version');
  // taken back and shared again: as it was it has the same number, and with a file it has another one
  ok(await ada.run(['unshare', 'doors', 'carl', '--yes']));
  ok(await carl.run(['list']));
  ok(await ada.run(['share', 'doors', 'carl', '--yes']));
  assert.match(ok(await carl.run(['list'])), /^new: ada\/doors, version 6, from ada\nada\/doors +from ada, version 6, 1m, new\n/);
  ok(await ada.run(['unshare', 'doors', 'carl', '--yes']));
  ok(await carl.run(['list']));
  assert.match(ok(await ada.run(['share', 'doors', 'carl', '--with', 'orders.csv', '--yes'])), /^carl has version 7 of doors, with its data$/);
  const list = ok(await carl.run(['list']));
  assert.match(list, /^new: ada\/doors, version 7, from ada/);
  assert.doesNotMatch(list, /taken back/);
  assert.equal(json(await carl.run(['show', 'ada/doors', '--json', '--yes'])).sources.find((s) => /orders/.test(s.name)).carried, true);
  ok(await two.run(['logout']));
  ok(await ada.run(['unshare', 'doors', '--yes']));
  ok(await ada.run(['remove', 'doors', '--yes']));
  ok(await ada.run(['people', 'remove', 'carl', '--yes']));
  ok(await carl.run(['leave', '--yes']));
});
test('what was removed stays away until there is a newer version, or until a person names it', async () => {
  const has = async (p) => /parcels/.test(ok(await p.run(['list']))),
    make = async (...more) => ok(await ada.run(['make', '--purpose', 'Which parcels left late', ...more], at(ada))),
    drop = async (p, name) => ok(await p.run(['remove', name, '--yes']));
  await make('--new', '--title', 'Parcels');
  ok(await ada.run(['share', 'parcels', 'ben', '--yes']));
  assert.match(ok(await ben.run(['list'])), /^new: ada\/parcels, version 1, from ada/);
  assert.equal(
    await drop(ben, 'ada/parcels'),
    'ada/parcels is removed, until there is a newer one\nTo have it here again: fiindz frame show ada/parcels',
  );
  assert.deepEqual([await has(ben), await has(ben), /parcels/.test(ok(await ben.run(['inbox'])))], [false, false, false]);
  ok(await ben.run(['logout']));
  assert.doesNotMatch(ok(await ben.run(['login', net.url, '--name', 'ben'])), /new:/, 'also after coming in again');
  assert.equal(await has(ben), false);
  if (process.platform !== 'win32')
    assert.equal(statSync(ben.at('.config', 'fiindz', 'frames', 'kept', 'removed.json')).mode & 0o77, 0, 'only its owner can read it');
  const two = person('ben-two', { FIINDZ_PASSPHRASE: PASS.ben });
  ok(await two.run(['login', net.url, '--name', 'ben']));
  assert.match(
    ok(await two.run(['people', 'add', 'ada'])),
    /new: ada\/parcels, version 1, from ada/,
    'another computer of the same person is not touched by it',
  );
  ok(await two.run(['logout']));
  no(await ben.run(['show', 'ada/parcels', '--yes'], { env: { CLAUDECODE: '1' } }), /ada has shared no frame like that with you/);
  assert.equal(await has(ben), false, 'an agent brings nothing back');
  assert.match(ok(await ben.run(['show', 'ada/parcels', '--yes'])), /^ada\/parcels was removed here, and is fetched again\nParcels\n/);
  assert.equal(await has(ben), true);
  await drop(ben, 'ada/parcels');
  assert.equal(await has(ben), false);
  await make('--frame', 'parcels', '--decided', 'Late is three days');
  ok(await ada.run(['share', 'parcels', '--yes']));
  const list = ok(await ben.run(['list']));
  assert.match(list, /^new: ada\/parcels, version 2, from ada/);
  assert.match(list, /ada\/parcels +from ada, version 2, 1m, new/, 'a newer one is new, like any other');
  no(await ada.run(['remove', 'parcels']), /ben has it too, and keeps it\./);
  assert.equal(
    await drop(ada, 'parcels'),
    'parcels is removed here, and ben still has it\nTo take it back from ben: fiindz frame unshare parcels\nTo have it here again: fiindz frame show parcels',
  );
  assert.deepEqual([await has(ada), await has(ada)], [false, false], 'an own one stays away too');
  assert.match(ok(await ada.run(['show', 'parcels'])), /^parcels was removed here, and is fetched again\n/);
  await make('--frame', 'parcels', '--title', 'Late parcels');
  const said = await drop(ada, 'late-parcels'),
    id = /unshare ([0-9a-f]{16})\nTo have it here again: fiindz frame show \1$/.exec(said)?.[1];
  assert.ok(id, `on the server it has another title, so it is named by its ID: ${said}`);
  assert.equal(ok(await ada.run(['unshare', id, '--yes'])), 'parcels is taken back');
  assert.match(ok(await ben.run(['list'])), /ada has taken back ada\/parcels/);
  assert.equal(await drop(ben, 'ada/parcels'), 'ada/parcels is removed\nada has taken it back, so it cannot be fetched again');
  no(await ada.run(['unshare', id, '--yes']), /there is no frame/);
  await make('--new', '--title', 'Parcels');
  ok(await ada.run(['share', 'parcels', 'ben', '--yes']));
  assert.equal(await has(ben), true);
  ok(await ben.run(['make', '--new', '--title', 'Parcels', '--purpose', 'Which parcels came back'], at(ben)));
  ok(await ben.run(['share', 'Parcels', 'ada', '--yes']));
  assert.equal(await has(ada), true);
  await drop(ada, 'parcels');
  no(await ada.run(['remove', 'parcels', '--yes']), /with --yes it needs the whole name, and this one is ben\/parcels/);
  no(await ben.run(['share', 'came back', 'ada', '--yes']), /the whole name, and this one is parcels/);
  no(await ben.run(['unshare', 'came back', '--yes']), /the whole name, and this one is parcels/);
  assert.match(
    ok(await ada.run(['show', 'parcels'])),
    /^parcels was removed here, and is fetched again\nParcels\nparcels · yours/,
    'the name of the own one, and not the one of ben that has the same words',
  );
  assert.match(ok(await ada.run(['show', 'ben/parcels', '--yes'])), /^Parcels\nben\/parcels · from ben/);
  for (const p of [ada, ben]) ok(await p.run(['unshare', 'parcels', '--yes']));
  for (const [p, n] of [
    [ada, 'parcels'],
    [ada, 'ben/parcels'],
    [ben, 'parcels'],
    [ben, 'ada/parcels'],
  ])
    await drop(p, n);
  for (let i = 0; i < 2; i++) await make('--new', '--title', 'Twins');
  const twins = json(await ada.run(['list', '--json'])).filter((f) => f.title === 'Twins');
  assert.equal(twins.length, 2);
  for (const f of twins) {
    ok(await ada.run(['share', f.key, 'ben', '--yes']));
    await drop(ada, f.key);
  }
  no(
    await ada.run(['unshare', 'twins', '--yes']),
    new RegExp(`which one\\? (${twins[0].key}, ${twins[1].key}|${twins[1].key}, ${twins[0].key})`),
    'two of the same name are not guessed at',
  );
  no(await ada.run(['show', 'twins']), /which one\? /);
  for (const f of twins) ok(await ada.run(['unshare', f.key, '--yes']));
});
test('taking back: nobody can fetch it any more, and what was opened stays', async () => {
  no(await ada.run(['unshare', 'monthly-revenue', 'ben']), /What somebody has opened already stays with them[\s\S]*--yes/);
  ok(await ada.run(['unshare', 'monthly-revenue', 'ben', '--yes']));
  assert.match(ok(await ben.run(['list'])), /ada has taken back ada\/monthly-revenue/);
  assert.match(ok(await ben.run(['list'])), /taken back/);
  assert.equal(json(await ben.run(['show', 'ada/monthly-revenue', '--json', '--yes'])).version, 2);
  const left = (await kept(net)).filter((e) => /^(frames|with)\//.test(e.key));
  assert.ok(left.length >= 2 && !left.some((e) => e.text.includes('ben')), JSON.stringify(left));
  ok(await ada.run(['unshare', 'monthly-revenue', '--yes']));
  assert.deepEqual(
    (await kept(net)).map((e) => e.key).filter((k) => /^(blob|frames)\//.test(k)),
    [],
    'the bytes are gone too',
  );
});
test('the server starts again and everything is there; leaving deletes everything of mine', async () => {
  const { dir } = net;
  await net.stop();
  net = await keeper(ada);
  assert.equal(net.dir, dir);
  assert.equal(net.first, undefined, 'no first invitation when there is somebody');
  for (const p of [ada, ben]) {
    const f = p.at('.config', 'fiindz', 'frames', 'account.json'),
      a = JSON.parse(readFileSync(f, 'utf8'));
    p.put('.config/fiindz/frames/account.json', JSON.stringify({ ...a, server: net.url }));
  }
  assert.equal(json(await ben.run(['me', '--json'])).name, 'ben');
  ok(await ben.run(['send', 'ada', 'one more']));
  ok(await ben.run(['share', 'monthly-revenue', 'ada', '--yes'], at(ben)));
  no(await ben.run(['leave']), /--yes/);
  no(await ben.run(['leave', '--yes'], { env: { FIINDZ_PASSPHRASE: 'wrong words of mine' } }), /not the passphrase/);
  ok(await ben.run(['leave', '--yes']));
  const left = (await kept(net)).filter((e) => e.key.split('/').includes('ben'));
  assert.deepEqual(
    left.map((e) => e.key),
    ['user/ben'],
  );
  assert.match(left[0].text, /^\{"gone":\d+\}$/, 'only that there was a ben, so that nobody else can be ben');
  no(await ben.run(['inbox']), /no account here yet/);
  const link = ok(await ada.run(['invite'])).split('\n')[0];
  no(
    await ben.run(['join', link, '--name', 'ben']),
    /says it is the one you know as http/,
    'the same server under another address could be somebody who wants the passphrase',
  );
  const was = /you know as (http\S+)\. /.exec((await ben.run(['join', link, '--name', 'ben'])).err)[1];
  no(
    await ben.run(['join', link, '--name', 'ben', '--moved', 'http://127.0.0.1:1']),
    /you know this server as http\S+, not as http:\/\/127\.0\.0\.1:1/,
  );
  no(await ben.run(['join', link, '--name', 'ben', '--moved', was]), /or there was one/);
  no(await ada.run(['send', 'ben', 'hello?']), /there is no ben here/);
});
