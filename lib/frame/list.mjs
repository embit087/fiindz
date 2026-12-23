// The frames in the panel (fiindz tty --serve): the rows of their list, the page beside the highlighted one, and what its keys do.
// It knows the frames, the account and the server of the person. Tabs and sessions it is told about. What needs an answer of the
// person happens in a new tab, with the same commands as in a terminal.
import { readdirSync, realpathSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WINDOWS } from '../win.mjs';
import { invitationIn } from './account.mjs';
import * as app from './app.mjs';
import { besidePage } from './beside.mjs';
import { paperOf } from './desk.mjs';
import { ahead, typed as asTyped } from './servers.mjs';
import { blocksOf, compared, letterBlocks, letterOf } from './show.mjs';
import { load, save, tilde } from './text.mjs';

const NEWS_AGE = 60000; // how often the server is asked for what is new
const LOOK_AGE = 2000; // and how often it is looked at how far the person is on the way to sharing
const WAIT = 350; // ms: a page waits this long for what is different here, and is shown without it after that
const { account, frames, Told } = app;
// In the place of the page as long as there is no frame
const ABOUT = [
  'A frame is how you got to a result: the data, what was decided, the commands, the version of the code, and what came out.',
  `${WINDOWS ? 'Ctrl+M' : '⌘M'} makes one of the session in this tab. You see what goes in, and leave out what does not belong.`,
  'Later you go back into it, compare it with another one, or share it. Until you share it, nobody else sees it.',
  'Somebody has sent you an invitation? Paste the link into the search.',
].join('\n\n');
const ENTER = WINDOWS ? 'Enter' : '↩';
const kindOf = (id) => (id === 'back' ? id : id === 'server' || id === 'invitation' ? 'server' : id.startsWith('letter-') ? 'letter' : 'frame');
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
};
const trying = (f) => {
  try {
    return f();
  } catch {
    return null;
  }
};

// This fiindz as it is typed in a tab: by its name, where a shell finds it, else by its two files.
function typed() {
  const self = realpathSync(fileURLToPath(new URL('../../bin/fiindz.mjs', import.meta.url)));
  const places = [path.dirname(process.execPath), '/opt/homebrew/bin', '/usr/local/bin', ...(process.env.PATH || '').split(path.delimiter)];
  return !WINDOWS && places.some((d) => trying(() => realpathSync(path.join(d, 'fiindz'))) === self) ? ['fiindz'] : [process.execPath, self];
}

// emit: a line to the panel · changed: the rows on screen are old · front: () → { folder, session } of the tab the person is in, or {}:
// also when that one is in Linux, because what is kept in Windows knows nothing of a session there
// run: (folder, words) → a new tab with that command in it · open: (session) → the tab it is open in, as goTo takes it, or null
export function framesList({ emit, changed, front, run, open, goTo }) {
  // ── the rows ──

  const rowOf = ({ under, fresh, name, ...r }) => ({ ...r, open: false, session: false, kind: kindOf(r.id) });
  const rows = (q) => {
    app.refresh();
    if (pasted(q)) return { note: 'an invitation', rows: [invitedRow()] };
    const found = app.rows(q);
    looked();
    if (Date.now() - lookedAt > LOOK_AGE) look().catch(() => {});
    const list = found.rows.map(rowOf);
    if (way && list.length && !q) list.push(sharingRow()); // the last one, so that no other row moves when it comes a moment later
    return { note: q ? found.note : [found.note, joined()].filter(Boolean).join(', '), rows: list, about: list.length || q ? undefined : ABOUT };
  };
  const joined = () => account.joined.length && `${account.joined.join(', ')} ${account.joined.length > 1 ? 'have' : 'has'} joined`;

  // ── the way to sharing ──

  // One row that says how far the person is: a server, an account on it, somebody to share with. ↩ does the next step in a new tab.
  let way = null,
    lookedAt = 0,
    looking = null,
    beside = null; // the row whose page is shown
  const look = () =>
    (looking ||= (async () => {
      const now = await ahead(app.FILE, account.me, account.me ? Object.keys(account.people) : []),
        same = JSON.stringify(now) === JSON.stringify(way);
      way = now;
      lookedAt = Date.now();
      if (same) return;
      changed();
      if (beside === 'server') put('server', sharingPage());
    })().finally(() => (looking = null)));
  const wayRow = (r) => ({ kind: 'server', used: '', live: false, here: false, top: false, fits: false, match: null, open: false, session: false, ...r });
  const sharingRow = () =>
    wayRow({
      id: 'server',
      title: 'Sharing',
      folder: way.url ? new URL(way.url).host : '',
      used: way.live ? 'on' : way.url ? 'off' : '',
      now: [joined(), way.now].filter(Boolean).join(' · '),
      live: way.live,
      does: way.does,
      blocked: way.words ? undefined : way.now,
    });
  const sharingPage = () => {
    const { me } = account,
      people = me ? Object.entries(account.people) : [],
      step = (what, name, there, note) => ({ what, name, note, state: there ? 'here' : 'missing' });
    return [
      {
        title: 'What sharing needs',
        items: [
          step('A server:', way.url || 'none yet', way.live, way.url && [way.here && 'on this computer', !way.live && 'it does not answer'].filter(Boolean).join(', ')),
          step('Your account:', me?.name || 'none yet', !!me),
          step('Somebody to share with:', people.map(([n]) => n).join(', ') || 'nobody yet', people.length > 0),
        ],
      },
      { title: way.words ? `Next, with ${ENTER}` : 'Next', lines: [way.says] },
      ...(way.words ? [{ title: 'What it types in a new tab', lines: [asTyped(way.words)], kind: 'code' }] : []),
      ...(me ? [] : [{ title: 'Somebody has sent you an invitation?', lines: ['Paste the link into the search of this list.'] }]),
      ...(way.then.length ? [{ title: 'Good to know', lines: way.then, list: true }] : []),
      ...(people.length
        ? [
            {
              title: 'Whom you have added',
              items: people.map(([n, p]) => ({
                what: n,
                name: '',
                note: p.sure ? (p.sure === 'invitation' ? 'sure, by invitation' : 'sure, you compared the words') : `not compared yet: ${asTyped(['people', 'check', n])}`,
                state: p.sure ? 'same' : 'unknown',
              })),
            },
            { title: 'To share', lines: [`${WINDOWS ? 'Ctrl+L' : '⌘L'} on a frame of yours asks with whom, and what goes along.`] },
          ]
        : []),
      ...(me ? [{ title: 'Your words, for those who want to be sure that it is you', lines: [account.words(me.name)], kind: 'code' }] : []),
    ];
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
    return wayRow({
      id: 'invitation',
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
  // The ones that a model says are meant come first. It is asked only where the words alone do not settle it.
  const byMeaning = async (q) => {
    if (invitationIn(q)) return rows(q);
    const { some = [], why } = await app.look(q);
    if (why) return { ...rows(q), note: why };
    if (!some.length) return rows(q);
    const at = new Map(some.map((f, i) => [f.key, i])),
      all = rows('').rows.filter((r) => r.kind === 'frame');
    return {
      note: `${some.length} of ${all.length} match`,
      rows: all.sort((a, b) => (at.get(a.id) ?? 1e9) - (at.get(b.id) ?? 1e9)).map((r) => ({ ...r, top: at.get(r.id) < 5, fits: at.has(r.id) })),
    };
  };

  // ── the page beside the list ──

  // Each is in a folder of its own, as the pages of the artifacts are, because the panel reads nothing outside of it. They go when
  // this ends, and what one left behind that was stopped goes when the next one begins.
  const shelf = path.join(app.FILE.beside, String(process.pid)),
    pages = new Map(),
    wholes = new Map();
  for (const pid of trying(() => readdirSync(app.FILE.beside)) || [])
    if (!alive(Number(pid))) rmSync(path.join(app.FILE.beside, pid), { recursive: true, force: true });
  process.on('exit', () => rmSync(shelf, { recursive: true, force: true }));

  const put = (id, blocks, more = {}) => {
    const html = besidePage(blocks),
      was = pages.get(id),
      page = was?.html === html ? was : { html, rev: (was?.rev || 0) + 1 },
      dir = path.join(shelf, id);
    if (page !== was) {
      save(path.join(dir, 'index.html'), html);
      pages.set(id, page);
    }
    emit({ type: 'page', page: id, state: 'ready', dir, rev: page.rev, ...more });
  };
  let turn = 0; // what was on its way for another row is not shown any more
  const show = async (id) => {
    const mine = ++turn;
    beside = id;
    if (id === 'invitation') return invited ? put(id, invitedPage()) : undefined;
    if (kindOf(id) === 'server') {
      if (!way) await look();
      if (mine !== turn) return;
      put(id, sharingPage());
      return account.sawJoined();
    }
    if (kindOf(id) === 'back') {
      const { to } = app.back();
      return put(id, [
        { title: 'You were in', lines: [to.session ? `“${to.session.title}”` : 'a folder without a session'] },
        { title: 'Its folder', lines: [tilde(to.folder)] },
        ...(to.frame ? [{ title: 'Your frame', lines: [to.frame.name] }] : []),
      ]);
    }
    if (kindOf(id) === 'letter') {
      const l = app.letterAt(id),
        f = app.meantBy(l),
        said = letterOf(l, f, f && app.versionOf(f, l.frame.version));
      return put(id, letterBlocks(l, said, account.inbox.letters), { note: said.when });
    }
    const f = app.entryOf(id);
    // what is different here takes a moment, because the files are looked at
    const whole = paperOf(f, { folder: front().folder || os.homedir() }).catch((e) => ({ why: e.message })),
      soon = await Promise.race([whole, new Promise((r) => setTimeout(r, WAIT))]);
    if (mine !== turn) return;
    const last = wholes.get(id); // how it was a moment ago, so that coming back to a row does not turn its page twice
    if (!soon)
      put(id, last?.version === f.latest ? last.blocks : blocksOf(frames.get(f.key).frame, { owner: f.owner }), {
        note: 'looking at what is different here…',
      });
    const p = await whole;
    if (mine !== turn) return;
    if (p.why) return emit({ type: 'page', page: id, state: 'none', note: p.why });
    wholes.set(id, { version: f.latest, blocks: p.blocks });
    put(id, p.blocks, { note: p.right[1] });
  };
  // Why two frames give two results, in the place of the highlighted one.
  const compare = async ([a, b], id) => {
    beside = null;
    const mine = ++turn,
      r = await compared(app.sideOf(app.entryOf(a)), app.sideOf(app.entryOf(b)));
    if (mine !== turn) return;
    put(
      id,
      [...r.sides.map(([name, result]) => ({ title: name, lines: [result || 'no result in it'], kind: result ? 'came' : undefined })), ...r.blocks],
      { title: r.said || 'Two frames side by side', note: 'two frames' },
    );
  };

  // ── what the keys do ──

  const start = (folder, ...words) => run(folder || os.homedir(), [...typed(), 'frame', ...words]);
  // To the tab of a session that is open. → null when it is open nowhere: Claude is never started a second time in the same session.
  const there = async (session) => {
    const tab = session && (await open(session.id));
    if (!tab) return null;
    if (!tab.tty) throw new Told('that session is open in another app; close it there first');
    return goTo(tab.tty);
  };
  const go = async (id) => {
    const { folder, session } = front(),
      kind = kindOf(id);
    if (kind === 'letter') return start(folder, 'open', id);
    if (id === 'invitation') {
      app.refresh(); // the account can be there by now
      const { now, words } = invited ? taking() : { now: 'paste the link again' };
      if (!words) throw new Told(now);
      return start(os.homedir(), ...words);
    }
    if (kind === 'server') {
      await look(); // it can have changed since it was on the screen
      if (!way.words) throw new Told(way.says);
      return start(os.homedir(), ...way.words);
    }
    if (kind === 'back') {
      const b = app.back(),
        went = await there(b.to.session);
      if (went === null) return start(b.to.folder, 'back');
      if (went) b.forget();
      return went;
    }
    const f = app.entryOf(id),
      last = f.owner ? null : app.lastSession(f),
      went = await there(last);
    if (went && session && session !== last.id) app.leaving(await app.here({ session }));
    if (went !== null) return went;
    return start(last?.cwd || folder, 'use', f.name, ...(session ? ['--from', session] : []));
  };
  const resume = (id, folder) => start(folder, 'resume', id); // a session that was in a frame
  const share = (id) => start(front().folder, 'share', app.entryOf(id).name);
  const make = (session) => {
    if (!session?.id) throw new Told('there is no Claude session in this tab');
    if (session.linux) throw new Told('this session is in Linux (WSL): type "fiindz frame make" there');
    return start(session.folder, 'make', session.id);
  };
  const remove = (ids) => {
    const done = [];
    let why = '';
    for (const id of ids) {
      try {
        if (kindOf(id) === 'server') throw new Told('that row stays: it says how far you are with sharing');
        if (kindOf(id) === 'letter') account.forgetLetter(app.letterAt(id).id);
        else frames.drop(id);
        rmSync(path.join(shelf, id), { recursive: true, force: true });
        pages.delete(id);
        done.push(id);
      } catch (e) {
        why ||= e.message;
      }
    }
    count();
    return { done, shared: [], said: `${done.length} removed`, why };
  };

  // ── what is new from others ──

  // Something is news until the list has been on the screen. Its row says "new" until somebody opens it.
  let told = 0;
  const count = () => {
    const known = load(app.FILE.looked, []),
      n = app.unread().filter((id) => !known.includes(id)).length;
    if (n !== told) emit({ type: 'news', count: (told = n) });
  };
  const looked = () => {
    const now = app.unread();
    if (now.join() !== load(app.FILE.looked, []).join()) save(app.FILE.looked, now);
    count();
  };
  const news = async () => {
    count();
    if (!account.me || Date.now() - Date.parse(account.inbox.at) < NEWS_AGE) return;
    await account.news({ quiet: true }).catch(() => {}); // without the server there is still what came before
    count();
    changed();
  };

  return { rows, byMeaning, asks: app.asks, look, show, compare, go, resume, share, make, remove, news };
}
