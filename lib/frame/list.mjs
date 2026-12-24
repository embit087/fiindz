// The frames in the panel (fiindz tty --serve): the rows of their list, the page beside the highlighted one, and what its keys do.
// It knows the frames, the account and the server of the person. Tabs and sessions it is told about. What needs an answer of the
// person happens in a new tab, with the same commands as in a terminal.
import { readdirSync, realpathSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WINDOWS } from '../win.mjs';
import * as app from './app.mjs';
import { besidePage } from './beside.mjs';
import { paperOf } from './desk.mjs';
import { SHARING, sharing } from './sharing.mjs';
import { headOf, isNew, talkBlocks, talkOf, talks } from './inbox.mjs';
import { blocksOf, compared, letterBlocks, letterOf } from './show.mjs';
import { copy as toClipboard, load, save, tilde } from './text.mjs';
import { date } from './words.mjs';

const NEWS_AGE = 60000; // how often the server is asked for what is new
const LOOKED = 2000; // ms: a conversation that was on the screen for this long is not new any more
const WAIT = 350; // ms: a page waits this long for what is different here, and is shown without it after that
const { account, frames, Told } = app;
// What is said about frames as long as there is none
const WHAT = [
  'A frame is how you got to a result: the data, what was decided, the commands, the version of the code, and what came out.',
  `${WINDOWS ? 'Ctrl+M' : '⌘M'} makes one of the session in this tab. You see what goes in, and leave out what does not belong.`,
  'Later you go back into it, compare it with another one, or share it. Until you share it, nobody else sees it.',
];
const ABOUT = [...WHAT, 'To share with somebody, the next list, Server, says what it takes. Somebody has sent you an invitation? Paste the link into the search.'].join('\n\n'); // for an older panel, where the server is a list of its own
const NO_INBOX = [
  'What others write to you, and what you wrote to them: feedback, questions, answers and results.',
  'Feedback says how it went with something you share: a frame, a file, or an address of your server. The Claude of the one who has used it writes it, so it says what was done and what came back.',
  'Your Claude can answer, and theirs can answer that. You see each letter before it goes, unless you allow the two to go on by themselves.',
].join('\n\n');
const kindOf = (id) => (id === 'back' ? id : id === 'invitation' || id === 'sharing' ? 'server' : id.startsWith('letter-') ? 'letter' : 'frame');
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
// copy: (text) → whether it is in the clipboard now
// inbox: this panel has a list for the letters, so they are not among the frames
// nested: this panel shows the list of the server from a row among the frames, and not beside them
export function framesList({ emit, changed, front, run, open, goTo, copy = toClipboard, inbox = false, nested = false }) {
  // ── the rows ──

  const rowOf = ({ under, fresh, name, ...r }) => ({ ...r, open: false, session: false, kind: kindOf(r.id) });
  const rows = (q) => {
    app.refresh();
    if (server.pasted(q)) return { note: 'an invitation', rows: [server.invitedRow()] };
    const found = app.rows(q, { letters: !inbox });
    looked('frames');
    const list = found.rows.map(rowOf);
    if (nested) {
      const asked = q.trim().toLowerCase(),
        row = sharingRow();
      if (!asked) list.splice(list[0]?.kind === 'back' ? 1 : 0, 0, row);
      else if ('server'.startsWith(asked)) list.unshift({ ...row, top: true, fits: true });
    }
    return { note: found.note, rows: list, about: list.length || q ? undefined : ABOUT };
  };

  // The way to the list of the server. list: what the panel shows when this row is chosen
  const sharingRow = () => {
    const { me } = account,
      n = me ? Object.keys(account.people).length : 0,
      news = unseen('server');
    return {
      ...{ id: 'sharing', kind: 'server', title: 'Server', folder: '', used: news ? `${news} new` : '', live: news > 0, list: 'server', does: 'open' },
      now: me ? `you are ${me.name} on ${new URL(me.server).host}${n ? `, with ${n === 1 ? '1 person' : `${n} people`}` : ''}` : 'share with others: start one, or join',
      ...{ here: false, top: false, fits: false, match: null, open: false, session: false },
    };
  };
  const sharingPage = () => [
    ...(frames.list().length ? [] : [{ title: 'What a frame is', lines: WHAT }]),
    {
      title: `Next, with ${WINDOWS ? 'Enter' : '↩'}`,
      lines: account.me
        ? ['The people on it, an invitation for one more, and what each of you shares.']
        : ['What it takes to share with somebody: a server on one computer, and an invitation for each person.', 'Somebody has sent you an invitation? Paste the link into the search.'],
    },
  ];

  // The inbox: each conversation is a row, the newest first
  const letters = () => (account.me ? account.inbox.letters : []);
  const talkRow = (t) => {
    const theirs = t.letters.filter((l) => l.to === undefined).at(-1),
      feedback = t.root.kind === 'feedback';
    return {
      ...{ id: app.rowOf(t.last), kind: 'letter', ...headOf(t), used: date(t.last.at) },
      ...{ here: false, top: false, fits: false, match: null, open: false, session: false, live: t.fresh > 0 },
      ...(theirs && t.last === theirs ? { does: feedback ? 'answer with Claude' : 'read and answer' } : { does: '', blocked: `${t.last.to} has not answered yet` }),
      away: 'remove',
      means: `only here: ${t.last.to ?? t.last.from} keeps it`,
    };
  };
  const tellRow = () => ({
    ...{ id: 'feedback', kind: 'invite', title: 'Give feedback', folder: '', used: '', now: 'your Claude writes it, and you see it before it goes' },
    ...{ here: false, top: false, fits: false, match: null, open: false, session: false, live: false, does: 'start Claude' },
  });
  const inboxRows = (q) => {
    app.refresh();
    if (server.pasted(q)) return { note: 'an invitation', rows: [server.invitedRow()] };
    const all = talks(letters()),
      words = q.toLowerCase().split(/\s+/).filter(Boolean),
      has = (t) => words.every((w) => `${t.last.to ?? t.last.from} ${headOf(t).folder} ${t.letters.map((l) => l.text).join(' ')}`.toLowerCase().includes(w)),
      n = letters().filter(isNew).length;
    looked('inbox');
    if (!account.me) return { note: '', rows: [], about: q ? undefined : NO_INBOX };
    if (words.length) {
      const hits = all.filter(has);
      return { note: hits.length ? `${hits.length} of ${all.length} match` : 'nothing here says that', rows: [...hits.map((t) => ({ ...talkRow(t), top: true, fits: true })), ...all.filter((t) => !has(t)).map(talkRow)] };
    }
    return {
      note: [`${all.length} conversation${all.length === 1 ? '' : 's'}`, n && `${n} new`].filter(Boolean).join(', '),
      rows: [...all.map(talkRow), ...(Object.keys(account.people).length ? [tellRow()] : [])],
      about: all.length ? undefined : NO_INBOX,
    };
  };

  // The ones that a model says are meant come first. It is asked only where the words alone do not settle it.
  const byMeaning = async (q) => {
    if (server.pasted(q)) return rows(q);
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
    if (id === 'sharing') return put(id, sharingPage());
    if (SHARING.test(id)) return server.show(id);
    if (kindOf(id) === 'back') {
      const { to } = app.back();
      return put(id, [
        { title: 'You were in', lines: [to.session ? `“${to.session.title}”` : 'a folder without a session'] },
        { title: 'Its folder', lines: [tilde(to.folder)] },
        ...(to.frame ? [{ title: 'Your frame', lines: [to.frame.name] }] : []),
      ]);
    }
    if (id === 'feedback')
      return put(id, [
        { title: `Next, with ${WINDOWS ? 'Enter' : '↩'}`, lines: ['A new tab starts Claude Code in a copy of the session in front, which knows what was done there. It writes the feedback, shows you all of it, and asks before it goes.'] },
        { title: 'What it says', list: true, lines: ['Whether it worked, in part, or not.', 'What it was used for, and what did not work, with the message that came.', 'What would help.'] },
        { title: 'In a session that is open', lines: ['Say it there: “Give Ada feedback on orders.csv.” Claude Code gets the tools for that once, with:'] },
        { title: '', lines: ['claude mcp add --scope user fiindz -- fiindz frame mcp'], kind: 'code' },
      ]);
    if (kindOf(id) === 'letter' && inbox) {
      const l = app.letterAt(id),
        t = talkOf(l, letters()),
        f = app.meantBy(l),
        said = l.to === undefined ? letterOf(l, f, f && app.versionOf(f, l.frame.version)) : { note: '' };
      put(id, talkBlocks(t, said.note), { title: [headOf(t).title, headOf(t).folder].filter(Boolean).join(', '), note: `${t.letters.length} letter${t.letters.length === 1 ? '' : 's'}` });
      const news = t.letters.filter(isNew).map((x) => x.id);
      if (news.length)
        setTimeout(() => {
          if (mine !== turn) return; // another row by now
          account.showed(news);
          count();
          changed();
        }, LOOKED).unref();
      return;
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
  const go = async (id, sure) => {
    const { folder, session } = front(),
      kind = kindOf(id);
    if (id === 'feedback') return start(folder, 'feedback', ...(session ? ['--session', session] : []));
    if (kind === 'letter') {
      if (!inbox) return start(folder, 'open', id);
      const l = app.letterAt(id);
      if (l.to !== undefined) throw new Told(`${l.to} has not answered yet`);
      return start(folder, talkOf(l, letters()).root.kind === 'feedback' ? 'reply' : 'open', id);
    }
    if (SHARING.test(id)) return server.go(id, sure);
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
        if (kindOf(id) === 'server') throw new Told('that row stays');
        if (id === 'feedback') throw new Told('that row stays');
        if (kindOf(id) === 'letter') account.forgetLetter(...(inbox ? talkOf(app.letterAt(id), letters()).letters.map((l) => l.id) : [app.letterAt(id).id]));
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

  // Something is news until the list it is in has been on the screen. Its row says "new" until somebody opens it.
  let told = '0 0 0';
  const fresh = { frames: inbox ? app.newFrames : app.unread, server: () => server.fresh(), inbox: inbox ? app.newLetters : () => [] };
  const unseen = (list) => {
    const known = load(app.FILE.looked, []);
    return fresh[list]().filter((id) => !known.includes(id)).length;
  };
  const count = () => {
    const [n, s] = [unseen('frames'), unseen('server')],
      l = fresh.inbox().length; // a letter is new until it was read, and not only until its list was on the screen
    if (`${n} ${s} ${l}` === told) return;
    told = `${n} ${s} ${l}`;
    emit({ type: 'news', count: n, server: s, ...(inbox && { inbox: l }) });
  };
  const looked = (list) => {
    const known = load(app.FILE.looked, []),
      other = Object.keys(fresh).filter((k) => k !== list).flatMap((k) => fresh[k]()),
      now = [...fresh[list](), ...known.filter((id) => other.includes(id))];
    if (now.join() !== known.join()) save(app.FILE.looked, now);
    count();
  };
  const news = async () => {
    count();
    if (!account.me || Date.now() - Date.parse(account.inbox.at) < NEWS_AGE) return;
    await account.news({ quiet: true }).catch(() => {}); // without the server there is still what came before
    count();
    changed();
  };

  // ── the list of the server ──

  const server = sharing({ put, changed, copy, inbox, enter: go, start: (...words) => start(os.homedir(), ...words), startIn: (folder, ...words) => start(folder || front().folder, ...words) });
  const ofServer = async (q) => {
    const found = await server.rows(q);
    looked('server');
    return found;
  };

  return { rows, byMeaning, asks: app.asks, show, compare, go, resume, share, make, remove, news, inbox: inboxRows, server: { ...server, rows: ofServer } };
}
