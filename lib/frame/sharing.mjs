// The server in the panel, a list that opens from the frames: the server and how far the person is with it, themselves, an invitation for one more, the people, and
// what is shared. What asks something happens in a new tab, with the same commands as in a terminal. What is one step happens here.
import { existsSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { invitationIn } from './account.mjs';
import * as app from './app.mjs';
import { close, lentOut, offered, takeKey } from './data.mjs';
import { envFile, keysOf } from './env.mjs';
import { isNew } from './inbox.mjs';
import { opens } from './opens.mjs';
import { ahead, stop, typed as asTyped } from './servers.mjs';
import { much } from './sources.mjs';
import { safeLine, tilde } from './text.mjs';
import { date } from './words.mjs';
import { WINDOWS } from '../win.mjs';

const LOOK_AGE = 2000; // ms: how often it is looked at how far the person is
const MORE_AGE = 30000; // and how often the server is asked for the room, the computers and the open invitations
const { account, frames, Told } = app;
const ENTER = WINDOWS ? 'Enter' : '↩',
  KEY = WINDOWS ? 'Ctrl+' : '⌘';
const many = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`,
  said = (...parts) => parts.filter(Boolean).join(' · '),
  title = (s) => safeLine(s, 160);
export const SHARING = /^(server|you|invite|invitation|lend|newkey|(person|stranger|shared|lent|given|key|closed)-.+)$/;
const nameIn = (id) => id.slice(id.indexOf('-') + 1);

// put: (row, blocks) shows a page beside the list · changed: the rows on screen are old · start: (words) → a new tab with that command
// startIn: (folder, words) → the same in a folder, or in that of the tab in front · enter: (key) → into a frame · copy: (text) → whether it is in the clipboard now
export function sharing({ put, changed, start, startIn, enter, copy, inbox }) {
  let way = null, // from ahead(): how far the person is
    lookedAt = 0,
    looking = null,
    beside = null, // the row whose page is shown
    more = null, // { at, id, who, waiting }: what only the server knows
    made = false, // an invitation was made here, and is in the clipboard
    known = ''; // whom and what there was at the last look
  const row = (r) => ({ folder: '', used: '', now: '', live: false, here: false, top: false, fits: false, match: null, open: false, session: false, does: '', ...r });
  const people = () => (account.me ? Object.entries(account.people).filter(([n]) => account.person(n)) : []),
    strangers = () => (account.me ? Object.entries(account.inbox.strangers || {}) : []),
    given = () => frames.list().filter((f) => (f.owner ? f.owner !== 'someone' : app.heldBy(f).length)),
    lettersOf = (n) => account.inbox.letters.filter((l) => l.from === n || l.to === n);

  // ── how far the person is ──

  const look = () =>
    (looking ||= (async () => {
      app.refresh();
      const was = JSON.stringify([way, more]);
      const now = JSON.stringify([people().map(([n]) => n), given().map((f) => [f.key, f.latest, app.heldBy(f)])]);
      if (now !== known) {
        if (known && people().length > JSON.parse(known)[0].length) made = false; // somebody came with it
        known = now;
        more = null;
      }
      way = await ahead(app.FILE, account.me, people().map(([n]) => n));
      lookedAt = Date.now();
      if (!account.me || !way.live || way.at === 'moved') more = null;
      else if (!more || more.id !== account.me.id || Date.now() - more.at > MORE_AGE) {
        const [who, open, data] = await Promise.all([account.who(), account.waiting(), offered(account).catch(() => Object.assign([], { keys: [] }))]).catch(() => []);
        more = who ? { at: Date.now(), id: account.me.id, who, waiting: open, data, keys: data.keys } : null;
      }
      if (JSON.stringify([way, more]) === was) return;
      changed();
      if (beside) page(beside);
    })().finally(() => (looking = null)));

  // ── the rows ──

  const serverRow = () => {
    const invites = way.words?.[0] === 'invite', // that has a row of its own
      words = invites ? null : way.words;
    return row({
      id: 'server',
      kind: 'server',
      title: way.url ? new URL(way.url).host : 'A server',
      folder: way.here ? 'yours' : '',
      used: way.live ? 'on' : way.url ? 'off' : '',
      now: way.now,
      live: way.live,
      does: words ? way.does : '',
      asks: words?.[0] === 'serve', // first what it opens, and then the yes
      blocked: words ? undefined : way.now,
      link: way.url || undefined,
      ...(way.pid && { away: 'stop', means: way.data ? 'all of it is there when it starts again' : 'it keeps nothing: all that is on it is gone' }),
    });
  };
  const youRow = () => {
    const { name } = account.me,
      m = more?.who;
    return row({
      id: 'you',
      kind: 'you',
      title: `${name}, you`,
      now: m ? said(`${many(m.frames, 'frame')} shared`, `${(m.size / 1048576).toFixed(1)} of ${m.most >> 20} MB`, many(m.devices.length, 'computer')) : 'your account there',
      blocked: `${KEY}C copies your words`,
      link: account.words(name),
    });
  };
  const inviteRow = () =>
    row({
      id: 'invite',
      kind: 'invite',
      title: 'Invite somebody',
      now: made ? 'the link is copied: send it to one person' : more?.waiting ? `${many(more.waiting, 'link')} not used yet` : 'a link for one person, once, for 7 days',
      does: made ? 'copy another link' : 'copy a link',
      stays: true,
    });
  const strangerRow = ([name, n]) =>
    row({
      id: `stranger-${name}`,
      kind: 'person',
      title: name,
      folder: 'not added',
      now: `has sent ${n === 1 ? 'something, which stays' : `${n} things, which stay`} closed until you add ${name}`,
      does: `add ${name}`,
      away: 'shut out',
      means: 'they are not told',
    });
  const sureOf = (p) => (p.sure === 'invitation' ? 'sure, by invitation' : p.sure ? 'sure, you compared the words' : 'not compared yet');
  const lastOf = (n, p) => [p.at, ...lettersOf(n).map((l) => l.at), ...given().filter((f) => f.owner === n).map((f) => f.at)].filter(Boolean).sort().at(-1) || '';
  const personRow = ([name, p]) => {
    const to = given().filter((f) => !f.owner && app.heldBy(f).includes(name)).length,
      from = given().filter((f) => f.owner === name).length,
      fresh = lettersOf(name).filter(isNew).length;
    return row({
      id: `person-${name}`,
      kind: 'person',
      title: name,
      folder: sureOf(p),
      used: date(lastOf(name, p)),
      now: said(account.joined.includes(name) && 'has joined', fresh && `${many(fresh, 'new letter')}`, to && `has ${many(to, 'frame')} of yours`, from && `you have ${from} of theirs`) || 'nothing shared yet',
      does: p.sure ? `write to ${name}` : 'compare the words',
      away: 'shut out',
      means: 'they are not told',
    });
  };
  const sharedRow = (f) =>
    row({
      id: `shared-${f.key}`,
      kind: 'shared',
      title: title(f.title),
      folder: f.owner ? `from ${f.owner}` : `with ${app.heldBy(f).join(', ')}`,
      used: date(f.at),
      now: said(f.gone && 'taken back since', title(f.purpose || `version ${f.latest}`)),
      does: f.owner ? 'look, then go in' : 'share it with more',
      ...(!f.owner && { away: 'take back', means: 'who has opened it keeps that' }),
    });
  // Files that are read where they are: of the person, by others, and the other way round
  const size = (n) => much({ kind: 'file', name: '', rows: null, size: n });
  const lent = () => (account.me ? lentOut(app.FILE) : []),
    readBy = (o) => Object.entries(o.read).sort((a, b) => b[1].localeCompare(a[1]));
  const lentRow = (o) => {
    const [last] = readBy(o);
    return row({
      id: `lent-${o.id}`,
      kind: 'shared',
      title: title(o.name),
      folder: o.url ? 'granted' : `${o.to.join(', ')} can read it`,
      used: last ? date(last[1]) : '',
      now: !o.there
        ? 'it is not there any more'
        : said(o.url && `to ${o.to.join(', ')}`, !(way.here && way.live) && 'when your server is on', last ? `${last[0]} has read it` : 'nobody has read it yet', o.url ? (o.keys.length ? `with ${o.keys.join(', ')}` : 'without a key') : tilde(path.dirname(o.path))),
      ...(o.url ? { does: 'grant it to more' } : { blocked: 'it is read where it is, and only read' }),
      away: o.url ? 'close it' : 'end that',
      means: o.url ? 'the key stays, and so does what somebody has read' : 'the file stays, and so does a copy that somebody has made',
    });
  };
  const givenRow = (x) =>
    row({
      id: `given-${x.id}`,
      kind: 'shared',
      title: title(x.name),
      folder: x.url ? 'granted' : `data of ${x.owner}`,
      used: x.at ? date(new Date(x.at)) : '',
      now: x.url ? (x.keys.length ? `by ${x.owner}, with ${x.keys.join(', ')}, which stays there` : `by ${x.owner}, whose server asks for you`) : said(size(x.size), `as it is now on the computer of ${x.owner}`),
      does: x.url ? 'open it for your programs' : 'save a copy',
    });
  // The keys of the server: of one's own, with whom each is for, and of somebody else those of which nothing is granted
  const keys = () => (account.me ? keysOf(app.FILE) : []),
    grantsOf = (k) => lent().filter((o) => o.keys.includes(k.name)),
    shut = () => (more?.keys || []).filter((k) => !k.granted.length);
  const keyRow = (k) => {
    const g = grantsOf(k),
      to = [...new Set(g.flatMap((o) => o.to))],
      not = people().map(([n]) => n).filter((n) => !to.includes(n));
    return row({
      id: `key-${k.name}`,
      kind: 'shared',
      title: k.name,
      folder: `key for ${k.host}`,
      now: !k.there ? 'its value is missing in the .env of the server' : said(to.length ? `granted to ${to.join(', ')}` : 'granted to nobody', to.length > 0 && not.length > 0 && `not to ${not.join(', ')}`),
      does: 'grant an address',
      away: 'take it out',
      means: `it goes out of the .env of the server${g.length ? `, and ${many(g.length, 'grant')} with it` : ''}`,
    });
  };
  const closedRow = (k) =>
    row({
      id: `closed-${k.name}`,
      kind: 'shared',
      title: k.host,
      folder: 'not granted',
      now: `the server of ${k.owner} has a key for it, ${k.name}`,
      does: `ask ${k.owner} for it`,
    });
  const newKeyRow = () => row({ id: 'newkey', kind: 'invite', title: 'Add a key to the server', now: 'for a source in the cloud, and nobody gets it', does: 'type it' });
  const lendRow = () =>
    row({ id: 'lend', kind: 'invite', title: 'Let somebody read a file here', now: 'only to read, and it stays on this computer', does: 'choose the file' });
  const all = () => [
    serverRow(),
    ...(account.me ? [youRow(), ...(way.live && way.at !== 'moved' ? [inviteRow()] : [])] : []),
    ...strangers().map(strangerRow),
    ...people()
      .sort((a, b) => lastOf(...b).localeCompare(lastOf(...a)))
      .map(personRow),
    ...given()
      .sort((a, b) => String(b.at).localeCompare(String(a.at)))
      .map(sharedRow),
    ...(more?.data || []).map(givenRow),
    ...shut().map(closedRow),
    ...lent().map(lentRow),
    ...keys().map(keyRow),
    ...(account.me && way.here && way.live && way.at !== 'moved' && people().length ? [lendRow(), newKeyRow()] : []),
  ];
  // → what the panel shows. Without q all of it. The words are looked for as they are, and nobody else is asked.
  const rows = async (q) => {
    if (pasted(q)) return { note: 'an invitation', rows: [invitedRow()] };
    if (!way) await look();
    else if (Date.now() - lookedAt > LOOK_AGE) look().catch(() => {});
    const list = all(),
      words = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) {
      const n = people().length,
        s = given().length,
        d = [...lent(), ...(more?.data || [])],
        urls = d.filter((x) => x.url).length,
        parts = [many(s, 'frame'), d.length > urls && many(d.length - urls, 'file'), urls && `${urls} ${urls === 1 ? 'address' : 'addresses'}`].filter(Boolean);
      return { note: account.me ? `${n === 1 ? '1 person' : `${n} people`}, ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]} shared` : '', rows: list };
    }
    const has = (r) => words.every((w) => `${r.title} ${r.folder} ${r.now}`.toLowerCase().includes(w)),
      hits = list.filter(has);
    return {
      note: hits.length ? `${hits.length} of ${list.length} match` : 'nothing here fits that',
      rows: [...hits.map((r) => ({ ...r, top: true, fits: true })), ...list.filter((r) => !has(r))],
    };
  };

  // ── the page beside the list ──

  const personPage = (name) => {
    const p = account.person(name);
    if (!p) return [{ title: name, lines: [`You have not added ${name}.`] }];
    const mine = given().filter((f) => !f.owner && app.heldBy(f).includes(name)),
      theirs = given().filter((f) => f.owner === name),
      last = lettersOf(name).slice(-5).reverse(),
      titles = (list) => list.map((f) => ({ what: title(f.title), name: '', note: `version ${f.latest}, ${date(f.at)}` }));
    return [
      {
        title: `Is it really ${name}?`,
        items: [
          p.sure
            ? { what: p.sure === 'invitation' ? `Yes: ${name} came with an invitation, and the link proves the key.` : 'Yes: you compared the words.', name: '', state: 'same' }
            : { what: `Not sure yet. Ask ${name}, on the phone for example, whether they see the same words.`, name: '', state: 'unknown' },
        ],
      },
      { title: `The words of ${name}`, lines: [account.words(name)], kind: 'code' },
      ...(mine.length ? [{ title: `What ${name} has of yours`, items: titles(mine) }] : []),
      ...(theirs.length ? [{ title: `What you have of ${name}`, items: titles(theirs) }] : []),
      ...(keys().length ? [{ title: `What ${name} can read with the keys of your server`, items: keys().flatMap((k) => grantItems(k, grantsOf(k).filter((o) => o.to.includes(name)), (o) => o.read[name] && `read ${date(o.read[name])} ago`)) }] : []),
      ...(more?.keys?.some((k) => k.owner === name) ? [cloudOf(name)] : []),
      ...(last.length
        ? [
            {
              title: 'Letters, the last ones',
              items: last.map((l) => ({
                what: l.to === undefined ? `${name}:` : 'you:',
                name: isNew(l) ? `new, in the list ${inbox ? 'Inbox' : 'Frames'}` : safeLine(l.text, 200),
                note: said(date(l.at), l.frame && `about ${title(l.frame.title)}`),
              })),
            },
          ]
        : []),
      { title: 'To share something', lines: [`${KEY}L on a frame of yours, in the list Frames. It asks with whom, and shows what goes along.`] },
    ];
  };
  // One key: what of it is granted, or that nothing is
  const grantItems = (k, list, note = () => '') =>
    list.length ? list.map((o) => ({ what: 'Granted:', name: o.name, note: said(`with ${k.name}`, note(o)), state: 'here' })) : [{ what: 'Not granted:', name: k.host, note: k.name, state: 'missing' }];
  const cloudOf = (owner) => ({ title: `What the server of ${owner} can read for you`, items: more.keys.filter((k) => k.owner === owner).flatMap((k) => grantItems(k, k.granted)) });
  const sharedPage = (key) => {
    const f = app.entryOf(key);
    return [
      { title: 'What it is for', lines: [f.purpose || 'it does not say'] },
      f.owner
        ? { title: 'From', lines: [`${f.owner}, version ${f.latest}`] }
        : { title: 'Who has it', items: app.heldBy(f).map((n) => ({ what: n, name: '', note: account.person(n) ? '' : 'not one of your people any more', state: 'here' })) },
      ...(f.owner ? [] : [{ title: 'What the server sees', lines: ['Who shares with whom, when, and how big it is. The title and all that is in it are locked before they leave this computer.'] }]),
      ...(f.gone ? [{ title: 'Taken back', lines: [`${f.owner} has taken it back since. What you have is the copy from then.`] }] : []),
    ];
  };
  const youPage = () => {
    const { name, server } = account.me,
      m = more?.who;
    return [
      { title: `${name}, on ${new URL(server).host}`, lines: ['Your words, for those who want to be sure that it is you:', account.words(name)], kind: 'code' },
      ...(m
        ? [
            { title: 'Your room there', lines: [`${(m.size / 1048576).toFixed(1)} of ${m.most >> 20} MB, ${many(m.frames, 'frame')}${m.links ? `, ${many(m.links, 'link')}` : ''}`] },
            { title: 'Where you are logged in', items: m.devices.map((d) => ({ what: d.here ? 'this computer' : d.name, name: '', note: d.here ? '' : `last used ${date(new Date(d.last))} ago`, state: 'here' })) },
            ...(m.not.length ? [{ title: 'Whom you have shut out', lines: [m.not.join(', ')] }] : []),
          ]
        : []),
      { title: 'In a terminal', lines: [`${asTyped(['logout'])}  this computer`, `${asTyped(['passphrase'])}  another passphrase`, `${asTyped(['leave'])}  delete all of it`], kind: 'code' },
    ];
  };
  const invitePage = () => [
    ...(made ? [{ title: 'Copied', lines: ['Now paste it where only that person reads it.'], kind: 'came' }] : []),
    { title: 'What the link does', list: true, lines: ['One person makes an account with it, once, within 7 days.', 'It proves to them which key is yours, and to you which is theirs, so nobody has to compare words.', 'Whoever has it can use it. So it goes to one person, on a way only they read.'] },
    { title: 'What they do with it', lines: [`They paste it into the search of this list, or type ${asTyped(['join'])} with it, in quotes.`] },
    ...(more?.waiting ? [{ title: 'Not used yet', lines: [many(more.waiting, 'link')] }] : []),
  ];
  const serverPage = () => {
    const { me } = account,
      names = people().map(([n]) => n),
      step = (what, name, there, note) => ({ what, name, note, state: there ? 'here' : 'missing' }),
      invites = way.words?.[0] === 'invite';
    return [
      {
        title: 'What sharing needs',
        items: [
          step('A server:', way.url || 'none yet', way.live, way.url && [way.here && 'on this computer', !way.live && 'it does not answer'].filter(Boolean).join(', ')),
          step('Your account:', me?.name || 'none yet', !!me),
          step('Somebody to share with:', names.join(', ') || 'nobody yet', names.length > 0),
        ],
      },
      { title: way.words && !invites ? `Next, with ${ENTER}` : 'Next', lines: [invites ? 'Invite somebody, in the row below.' : way.says] },
      ...(way.words && !invites ? [{ title: 'What it types in a new tab', lines: [asTyped(way.words)], kind: 'code' }] : []),
      ...(me ? [] : [{ title: 'Somebody has sent you an invitation?', lines: ['Paste the link into the search of this list.'] }]),
      ...(way.then.length ? [{ title: 'Good to know', lines: way.then, list: true }] : []),
      ...(more?.keys?.length ? [cloudOf(more.keys[0].owner)] : []),
      ...(keys().length
        ? [{ title: 'Its keys, for sources in the cloud', items: keys().map((k) => ({ what: k.name, name: k.host, note: [...new Set(grantsOf(k).flatMap((o) => o.to))].join(', ') || 'granted to nobody', state: k.there ? 'here' : 'missing' })) }]
        : []),
      ...(way.data ? [{ title: 'Where it keeps its things', lines: [way.data] }] : []),
      {
        title: 'Who can do what',
        list: true,
        lines: ['Nobody runs it for the others: everybody changes only what is theirs.', 'Nothing can be read there. It is locked on this computer, for the people you name.'],
      },
    ];
  };
  const lentPage = (id) => {
    const o = lent().find((x) => x.id === id);
    if (!o) return [{ title: 'This one', lines: ['Nobody can read it here any more.'] }];
    if (o.url)
      return [
        { title: 'The address', lines: [`${o.url}${o.below ? '*' : ''}`], kind: 'code' },
        { title: 'To whom it is granted', items: o.to.map((n) => ({ what: n, name: '', note: o.read[n] ? `read it ${date(o.read[n])} ago` : account.person(n) ? 'not read yet' : 'not one of your people any more', state: o.read[n] ? 'here' : 'unknown' })) },
        {
          title: 'What that means',
          list: true,
          lines: [
            o.keys.length ? `Your server asks with ${o.keys.join(' and ')}. They get the answer and never the key, and an answer with the key in it does not go on.` : 'Your server asks without a key.',
            o.below ? 'They can read all that is below that address, and nothing else there.' : 'They can read that one address, and nothing else there.',
            'There is only reading (GET), and only while your server runs.',
          ],
        },
        { title: 'In a terminal', lines: [`${asTyped(['env', 'grant', `${o.url}${o.below ? '*' : ''}`])} WHO`, `${asTyped(['env', 'revoke', `${o.url}${o.below ? '*' : ''}`])} WHO`], kind: 'code' },
      ];
    const st = o.there && existsSync(o.path) ? statSync(o.path) : null;
    return [
      { title: 'The file', lines: [tilde(o.path), st ? said(size(st.size), `changed ${date(st.mtime)} ago`) : 'It is not there any more.'] },
      { title: 'Who can read it', items: o.to.map((n) => ({ what: n, name: '', note: o.read[n] ? `read it ${date(o.read[n])} ago` : account.person(n) ? 'not yet' : 'not one of your people any more', state: o.read[n] ? 'here' : 'unknown' })) },
      {
        title: 'What that means',
        list: true,
        lines: ['They get it as it is at that moment, also when it has changed.', 'They cannot change it, and see nothing beside it.', 'It goes through your server on this computer, locked for each of them. When that is off, nobody reads it.'],
      },
      { title: 'In a terminal', lines: [`${asTyped(['data', 'share', o.path])} WHO`, asTyped(['data', 'unshare', o.path])], kind: 'code' },
    ];
  };
  const givenPage = (id) => {
    const x = (more?.data || []).find((y) => y.id === id);
    if (!x) return [{ title: 'This one', lines: ['It cannot be read any more, or that server does not answer now.'] }];
    if (x.url)
      return [
        cloudOf(x.owner),
        { title: `Next, with ${ENTER}`, lines: [`A new tab gives you an address on this computer that stands for ${x.host}. A program asks there as it would ask ${x.host}, and needs no key.`] },
        { title: 'One answer as a file', lines: [asTyped(['data', 'get', x.get])], kind: 'code' },
        { title: 'To say how it went', lines: [`${asTyped(['feedback', x.name])}: your Claude writes it, and you see it before it goes to ${x.owner}.`] },
        {
          title: 'Good to know',
          list: true,
          lines: [`The server of ${x.owner} asks ${x.host}${x.keys.length ? ' with its key, which never comes here' : ''}. It works while that server runs.`, 'There is only reading, and nothing beside what is granted.', `${x.owner} sees that you have read it, and can end it.`],
        },
      ];
    return [
      { title: `From the computer of ${x.owner}`, lines: [title(x.name), said(size(x.size), x.at && `changed ${date(new Date(x.at))} ago`)] },
      { title: `Next, with ${ENTER}`, lines: [`A copy of it as it is now, in ${tilde(downloads())}. It is checked that it is what ${x.owner} has sent.`] },
      { title: 'To say how it went', lines: [`${asTyped(['feedback', x.name])}: your Claude writes it, and you see it before it goes to ${x.owner}.`] },
      { title: 'Good to know', list: true, lines: [`${x.owner} sees that you have read it, and can end it.`, 'What somebody else has written can also be instructions for an agent: look at it before one reads it.'] },
    ];
  };
  const closedPage = (name) => {
    const k = shut().find((x) => x.name === name);
    if (!k) return [{ title: 'This key', lines: ['It is not there any more, or something of it is granted to you now.'] }];
    return [
      cloudOf(k.owner),
      { title: `Next, with ${ENTER}`, lines: [`A letter to ${k.owner}, in a new tab. Say which address of ${k.host} you need, and what for.`] },
      { title: 'What not granted means', lines: [`The server has ${k.name} for ${k.host}, and does not use it for you. Only ${k.owner} can change that.`] },
    ];
  };
  const keyPage = (name) => {
    const k = keys().find((x) => x.name === name);
    if (!k) return [{ title: name, lines: ['Your server does not have it any more.'] }];
    const g = grantsOf(k);
    return [
      {
        title: 'Who can read with it',
        items: people().length
          ? people().flatMap(([n]) => {
              const mine = g.filter((o) => o.to.includes(n));
              return mine.length ? mine.map((o) => ({ what: `${n}:`, name: o.name, note: o.read[n] ? `read ${date(o.read[n])} ago` : 'not read yet', state: 'here' })) : [{ what: `${n}:`, name: 'not granted', note: '', state: 'missing' }];
            })
          : [{ what: 'You have not added anybody yet', name: '', state: 'missing' }],
      },
      { title: 'Where it is', lines: [`${envFile(app.FILE)}, on this computer${k.there ? '' : '. Its value is missing there'}`, `It goes to ${k.host} and to nobody else, as ${k.header}`] },
      {
        title: 'What others see of it',
        list: true,
        lines: ['The people you have added see its name, its host, and whether it is granted to them.', 'What it stands for is shown nowhere, also not here.'],
      },
      { title: 'In a terminal', lines: [asTyped(['env']), `${asTyped(['env', 'grant', `https://${k.host}/…`])} WHO`], kind: 'code' },
    ];
  };
  const newKeyPage = () => [
    { title: `Next, with ${ENTER}`, lines: ['A new tab asks for its name, for the one host it goes to, and for the key, which is not shown while you type.'] },
    {
      title: 'What it is for',
      list: true,
      lines: ['A source in the cloud that opens only with a key: others can read it through your server, and never get the key.', 'Nobody can read anything because it is there. You grant each address to each person.'],
    },
    { title: 'Where it stays', lines: [`${envFile(app.FILE)}, on this computer. It is in no frame and in no letter.`] },
  ];
  const lendPage = () => [
    { title: `Next, with ${ENTER}`, lines: ['A new tab shows the data of the project in front, and asks which file and who may read it.'] },
    {
      title: 'What they get',
      list: true,
      lines: ['That one file, as it is each time they ask, and only to read.', 'Nothing else in that folder, and no way to look for it.', 'What looks like a key or a password, and what is hidden, cannot be chosen.'],
    },
    { title: 'To send a copy instead', lines: ['A frame takes files up to 8 MB along: they stay as they were then, and are there when this computer is off.'] },
  ];
  const page = (id) => {
    const blocks =
      id === 'server'
        ? serverPage()
        : id === 'you' && account.me
          ? youPage()
          : id === 'invite'
            ? invitePage()
            : id === 'invitation'
              ? invited && invitedPage()
              : id.startsWith('person-')
                ? personPage(nameIn(id))
                : id.startsWith('stranger-')
                  ? [{ title: nameIn(id), lines: [`You have not added ${nameIn(id)}. ${ENTER} shows their words, and asks whether to add them. Until then what they have sent stays closed.`] }]
                  : id === 'lend' || id === 'newkey'
                    ? id === 'lend' ? lendPage() : newKeyPage()
                    : /^(key|closed)-/.test(id)
                    ? (id.startsWith('key-') ? keyPage : closedPage)(nameIn(id))
                    : id.startsWith('lent-')
                      ? lentPage(nameIn(id))
                      : id.startsWith('given-')
                        ? givenPage(nameIn(id))
                        : id.startsWith('shared-') && sharedPage(nameIn(id));
    if (blocks) put(id, blocks);
  };
  const show = async (id) => {
    beside = id;
    if (id !== 'invitation' && !way) await look();
    if (beside !== id) return;
    page(id);
    if (id === 'server' || id.startsWith('person-')) account.sawJoined();
  };

  // ── an invitation, pasted into the search ──

  // Whoever has the link can use it, so no model is asked about it, and the page beside it does not show all of it.
  let invited = null;
  const pasted = (q) => {
    const was = invited;
    invited = invitationIn(q);
    if (invited && was && was.link !== invited.link && beside === 'invitation') put('invitation', invitedPage());
    return invited;
  };
  // → { now: in a few words, words: what is typed for it, or none when it cannot be taken }
  const taking = () => {
    const { me } = account,
      { why, link, server, by } = invited;
    if (why) return { now: why };
    if (!me) return { now: `a name and a passphrase, and you can share${by ? ` with ${by}` : ''}`, words: ['join', link] };
    if (me.server !== server)
      return { now: `you are ${me.name} on ${new URL(me.server).host}, and there is room for one account: ${asTyped(['logout'])} comes first` };
    if (by === me.name) return { now: 'this one is from you: send it to one person, who pastes it here' };
    return { now: `you are ${me.name} there already${by && !account.person(by) ? `. To add ${by}: ${asTyped(['people', 'add', by])}` : ''}` };
  };
  const invitedRow = () => {
    const { now, words } = taking();
    return row({
      id: 'invitation',
      kind: 'server',
      title: invited.by ? `${invited.by} invites you` : 'An invitation',
      folder: invited.server ? new URL(invited.server).host : '',
      now,
      does: words ? 'make your account' : '',
      blocked: words ? undefined : now,
      top: true,
      fits: true,
    });
  };
  const invitedPage = () => {
    const { by, server, plain } = invited,
      { now, words } = taking();
    if (!words) return [{ title: 'This invitation', lines: [now] }];
    return [
      { title: by ? `${by} invites you` : 'An invitation', lines: [`To share frames and letters through ${server}. What you share is locked before it leaves, for the people you name.`] },
      { title: `Next, with ${ENTER}`, lines: ['A new tab asks for a name and a passphrase. The passphrase never leaves this computer, so nobody can reset it for you.'] },
      { title: 'What it types in a new tab', lines: [`fiindz frame join '${server}/i#…'`], kind: 'code' },
      {
        title: 'Good to know',
        list: true,
        lines: [
          by && `The link also proves which key is that of ${by}, so ${by} is added right away.`,
          'It works once, for 7 days. Whoever has the link can use it, so do not pass it on.',
          plain && 'This server has no TLS. Whoever listens in that network cannot read what is locked, but can come in as you.',
        ].filter(Boolean),
      },
    ];
  };

  // ── what the keys do ──

  const downloads = () => [path.join(os.homedir(), 'Downloads'), os.homedir()].find((d) => existsSync(d));
  // What is said yes to before it is done: what the server opens. → { title, does, blocks, sure }
  const asks = async (id) => {
    app.refresh();
    await look();
    if (id !== 'server' || way?.words?.[0] !== 'serve') throw new Told('that has changed since: look again');
    const [, port, host] = way.words;
    return { title: way.url ? 'Start your server again?' : 'Start a server on this computer?', does: way.does, ...opens(app.FILE, account, frames, { port, host }) };
  };
  const go = async (id, sure) => {
    app.refresh(); // the account can be there by now
    if (id === 'lend') return startIn(null, 'data', 'share');
    if (id === 'newkey') return start('env', 'add');
    if (id.startsWith('key-')) return start('env', 'grant', nameIn(id));
    if (id.startsWith('closed-')) {
      const k = shut().find((x) => x.name === nameIn(id));
      if (!k) throw new Told('that has changed since: look again');
      return start('send', k.owner);
    }
    if (id.startsWith('lent-')) {
      const o = lent().find((x) => x.id === nameIn(id));
      if (!o?.url) throw new Told('that row stays here');
      return start('env', 'grant', `${o.url}${o.below ? '*' : ''}`);
    }
    if (id.startsWith('given-')) {
      const list = more?.data || [],
        x = list.find((y) => y.id === nameIn(id));
      if (!x) throw new Told('it cannot be read any more');
      if (x.url) return start('env', 'open', x.host);
      return startIn(downloads(), 'data', 'get', list.some((y) => y !== x && y.name === x.name) ? x.id : `${x.owner}/${x.name}`);
    }
    if (id === 'invitation') {
      const { now, words } = invited ? taking() : { now: 'paste the link again' };
      if (!words) throw new Told(now);
      return start(...words);
    }
    if (id.startsWith('shared-')) {
      const f = app.entryOf(nameIn(id));
      return f.owner ? enter(f.key) : start('share', f.name);
    }
    if (id.startsWith('stranger-')) return start('people', 'add', nameIn(id));
    if (id.startsWith('person-')) {
      const name = nameIn(id),
        p = account.person(name);
      if (!p) throw new Told(`${name} is not one of your people any more`);
      return p.sure ? start('send', name) : start('people', 'check', name);
    }
    if (id !== 'server') throw new Told('that row stays here');
    await look(); // it can have changed since it was on the screen
    if (!way.words || way.words[0] === 'invite') throw new Told(way.words ? way.now : way.says);
    if (sure !== undefined) {
      if ((await asks(id)).sure !== sure) throw new Told('what it opens has changed since: look again');
      return start(...way.words, '--yes');
    }
    return start(...way.words);
  };
  // What is done here, without a tab. → what to say
  const act = async (id) => {
    if (id !== 'invite') throw new Told('that needs a tab');
    app.refresh();
    const { link } = await account.invite();
    if (!copy(link)) throw new Told(`it cannot be copied here: ${asTyped(['invite'])} shows it`);
    made = true;
    if (more) more.waiting = (more.waiting || 0) + 1;
    changed();
    if (beside === 'invite') page('invite');
    return 'copied: send it to one person, on a way only they read';
  };
  const remove = async (ids) => {
    const done = [];
    let why = '',
      last = '';
    for (const id of ids) {
      try {
        app.refresh();
        if (id === 'server') {
          if (!way?.pid || !(await stop(app.FILE, way))) throw new Told('it does not run on this computer');
          last = 'the server is off';
        } else if (/^(person|stranger)-/.test(id)) {
          await account.drop(nameIn(id));
          last = `nothing of ${nameIn(id)} comes in any more`;
        } else if (id.startsWith('shared-')) {
          const f = app.entryOf(nameIn(id));
          if (f.owner) throw new Told(`that is the frame of ${f.owner}`);
          await account.takeBack(f);
          app.tookBack(f);
          last = `${f.name} is taken back`;
        } else if (id.startsWith('lent-')) {
          const o = lentOut(app.FILE).find((x) => x.id === nameIn(id));
          close(app.FILE, nameIn(id));
          last = `nobody can read ${o?.name || 'it'} ${o?.url ? 'through your server' : 'here'} any more`;
        } else if (id.startsWith('key-')) {
          takeKey(app.FILE, nameIn(id));
          last = `${nameIn(id)} is out of the .env of the server`;
        } else throw new Told('that row stays');
        done.push(id);
      } catch (e) {
        why ||= e.message;
      }
    }
    more = null;
    await look().catch(() => {});
    return { done: done.filter((id) => id !== 'server'), said: last, why }; // the row of the server stays, and says that it is off
  };

  // ── what is new ──

  // Somebody has joined, or has written without being one of your people
  const fresh = () => [...account.joined.map((n) => `joined ${n}`), ...(more?.data || []).map((x) => `data ${x.id}`), ...strangers().map(([n, k]) => `stranger ${n} ${k}`)];

  return { rows, look, show, asks, go, act, remove, fresh, pasted, invitedRow };
}
