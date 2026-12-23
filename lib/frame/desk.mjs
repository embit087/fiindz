// What the panel does with the frames, the letters, the links and the sessions. The panel draws, app.mjs works, and this stands
// in between: each function gives the next thing to show.
import { AGENTS } from './agents.mjs';
import * as app from './app.mjs';
import { wordsOf } from './keys.mjs';
import { heard, takeBack } from './links.mjs';
import { meant } from './make.mjs';
import { doubtful, doubts } from './pack.mjs';
import { Panel } from './panel.mjs';
import { ahead, typed } from './servers.mjs';
import { compare, same } from './setup.mjs';
import { blocksOf, compared, letterBlocks, letterOf } from './show.mjs';
import { say } from './sort.mjs';
import { much } from './sources.mjs';
import { edit, load, safeLine, tilde } from './text.mjs';
import { date } from './words.mjs';

const { account, FILE, frames, Told } = app,
  told = (s) => {
    throw new Told(s);
  },
  entry = app.entryOf,
  text = (title, ...lines) => ({ title, lines: lines.filter(Boolean) });
export const heardOf = (h) =>
  [
    `opened ${h.opened} time${h.opened === 1 ? '' : 's'}`,
    h.good + h.bad && `the same result for ${h.good} of ${h.good + h.bad}`,
    h.matters.length &&
      `what seems to matter: ${h.matters
        .slice(0, 3)
        .map((m) => m.name)
        .join(', ')}`,
  ]
    .filter(Boolean)
    .join(' · ');

// A frame to look at: that version with that text, and Enter starts this one and no other. go: what it gives to the command that opened
// this. An agent may read it when its end has been in sight
export const CODEX =
  'Codex can read every file of yours while it is in there. Of the agents, only Claude Code can be told to keep them closed. Its commands change this copy only and have no network, and your MCP servers, its apps and its browser are off.';
const NOT_CODEX =
  'It was made with Codex. Here Claude Code goes in, because of the agents only that one can be told to keep your own files closed. With Codex: fiindz frame use NAME --agent codex.';
const inThere = () => {
  const outside = 'Your settings, rules, skills, hooks and other sessions stay outside';
  return app.fenced()
    ? `Claude Code works in a copy of its own. ${outside}, and so do your files.`
    : `Claude Code works in a copy of its own. ${outside}, and it opens no file of yours. A command can, because ${app.whyNotFenced()}, so you are asked before each one.`;
};
// letter: what somebody asks in it
export async function paperOf(f, { version, print, folder = process.cwd(), kind, question, letter, go, items = null } = {}) {
  const { frame, here, version: v, print: now } = app.exactly(f, version, print);
  if (f.owner) items ||= await compare(frame, folder, frames.known());
  const alike = items?.filter(same).length,
    h = f.from?.link ? await heard(f.from.link).catch(() => null) : null,
    agent = app.agentOf(f, frame, kind);
  return {
    read: !f.owner || f.seen?.[v] === now,
    ended: () => app.saw(f, v, now),
    chip: !f.owner ? 'yours' : f.owner === 'someone' ? 'from a file or link' : f.owner,
    title: frame.title,
    right: items
      ? [alike === items.length ? 'good' : 'start', `${alike} of ${items.length} the same here`]
      : ['faint', `version ${frame.version}, ${date(here.at)} old`],
    blocks: [
      ...(letter ? [text(`${letter.from} asks`, letter.text)] : question ? [text('You ask', question)] : []),
      ...(f.owner && agent === 'codex' ? [{ ...text('With Codex', CODEX), ink: 'start' }] : []),
      ...(f.owner && agent !== 'codex' ? [text('In there', inThere(), frame.setup.agent === 'Codex' && NOT_CODEX)] : []),
      ...(f.gone ? [{ ...text('Taken back', `${f.owner} has taken this back since. What you have is the copy from then.`), ink: 'start' }] : []),
      ...blocksOf(frame, { owner: f.owner, here: f.owner ? null : here, items }),
      ...(h && h.good + h.bad ? [text('Others', heardOf(h))] : []),
    ],
    does: [
      {
        key: 'return',
        says: f.owner ? `start ${AGENTS[agent].name} in a copy` : 'go on',
        busy: 'starting…',
        whole: true,
        run: () => ({ go: go || { key: f.key, question, letter: letter?.id, version: v, print: now } }),
      },
    ],
  };
}

// own: what only the command line has: { link(text of a frame, key) → link or null when there is no server for links, copy(text), say(line) }
export async function desk({ topic: wanted, all, link = null, copy = () => {} }) {
  const { topics } = app;
  let topic = wanted || topics.length ? app.topicOf(wanted) : null;
  const panel = new Panel(),
    can = {},
    links = () => load(FILE.shared, []);
  const letters = () =>
    account.me
      ? [
          ...Object.entries(account.inbox.strangers || {}).map(([from, n]) => ({
            id: `stranger:${from}`,
            from,
            stranger: true,
            title: `${from}, whom you have not added`,
            text: `has sent ${n === 1 ? 'something' : `${n} things`}. It stays closed until you add ${from}`,
          })),
          ...account.inbox.letters
            .filter((l) => l.to === undefined)
            .reverse()
            .map((l) => {
              const { says, about } = letterOf(l, app.meantBy(l));
              return {
                id: l.id,
                from: l.from,
                title: `${l.from} ${says}`,
                about,
                text: l.text,
                at: l.at,
                seen: l.seen,
                answered: app.answered(l) ? 'answered' : '',
              };
            }),
        ]
      : null;
  const fresh = () => {
      Object.assign(panel, { letters: letters(), links: links() });
      panel.refresh();
    },
    back = (more) => {
      fresh();
      return { list: 'frames', ...more };
    };

  // ───────────────────────── frames ─────────────────────────

  can.frames = (words) => app.rows(words, { letters: false });
  if (app.asks())
    can.meaning = async (words) => {
      const { some, why } = await app.look(words),
        { rows } = app.rows('', { letters: false });
      if (why) throw new Error(why);
      return some.map((f) => rows.find((r) => r.id === f.key)).filter(Boolean);
    };
  can.look = async (key) => {
    const f = entry(key),
      p = await paperOf(f);
    if (!f.owner) p.does.push({ key: 'ctrl+l', says: 'share', run: () => can.share(key) });
    return { paper: p };
  };
  can.compare = async (a, b) => {
    const r = await compared(app.sideOf(entry(a)), app.sideOf(entry(b)));
    return {
      paper: {
        chip: 'two frames',
        title: r.said || 'Two frames side by side',
        blocks: [...r.sides.map(([name, result]) => text(name, result || 'no result in it')), ...r.blocks],
      },
    };
  };
  can.remove = (key) => {
    const [says] = app.afterwards(entry(key));
    frames.drop(key);
    fresh();
    return { note: says };
  };
  can.share = async (key, along = []) => {
    const f = entry(key);
    if (f.owner) told(`this is the frame of ${f.owner}`);
    if (account.me && !Object.keys(account.people).length) await can.news(); // whoever took the invitation meanwhile is added by it
    let { frame, version, print } = frames.get(key); // what the form is about: another text that comes meanwhile is not shared by it
    const has = app.sharedWith(f),
      said = app.heldBy(f), // also from another computer, as the server says it: shown, and not marked by itself
      people = account.me ? Object.entries(account.people) : [],
      first = doubts(app.withData(key, frame)),
      files = frame.sources.filter((s) => (s.kind === 'file' || s.kind === 'folder') && frames.data(key, s)?.length),
      head = (t, note) => ({ kind: 'head', text: t, note }),
      info = (t, bad) => ({ kind: 'info', text: t, bad });
    const rows = [
      info(
        'They get what the frame says: what it is for, the result, the prompt, what was decided, the steps, the setup, the names and fingerprints of the data and of your rules, and the days of your sessions. The sessions stay here, and so does the data itself, unless you mark it.',
      ),
      head('With whom'),
    ]; // what a person marks here is what leaves
    for (const [who, p] of people)
      rows.push({
        kind: 'line',
        who,
        text: who,
        on: has.includes(who),
        why: p.sure ? (has.includes(who) ? 'has it' : said.includes(who) ? 'has it, says the server' : '') : 'not compared yet',
        bad: !p.sure,
        words: p.sure ? '' : account.words(who),
      });
    const lacks = people.length ? null : await ahead(FILE, account.me),
      command = lacks?.words && typed(lacks.words);
    if (lacks)
      rows.push(
        info(lacks.says),
        ...(command ? [info(command, true)] : []),
        ...lacks.then.map((t) => info(t)),
        info(`Without a server, as a file: fiindz frame share ${f.name} -o FILE.`),
      );
    if (files.length) {
      rows.push(head('The data itself', 'only what you mark goes along'));
      for (const s of files)
        rows.push({ kind: 'line', source: s, text: [s.name, much(s)].filter(Boolean).join('  '), on: !!s.carried || along.some((w) => meant(s, w)) });
    }
    if (first.length) {
      rows.push(head('Look at these first'));
      for (const d of first) rows.push(info(doubtful([d]), true));
    }
    const marked = (what) => rows.filter((r) => r.on && r[what]),
      names = () => marked('who').map((r) => r.who),
      next = () =>
        app.marked(
          f,
          marked('source').map((r) => r.source.name),
          true,
        ),
      carry = () => {
        app.still(f, version, print);
        const g = app.carry(
          f,
          marked('source').map((r) => r.source.name),
          true,
        );
        ({ version, print } = frames.get(key));
        return g;
      };
    const does = [
      ...(people.length
        ? [
            {
              key: 'return',
              says: 'share it',
              busy: 'locking and sharing…',
              wrong: () => (names().length ? '' : 'with whom? Space marks a person'),
              ask: () => {
                const open = marked('who').find((r) => r.words);
                return `Share version ${next().frame.version} with ${names().join(', ')}? Enter again${open ? `. The words of ${open.who}: ${open.words}` : ''}`;
              },
              run: async () => {
                const who = names();
                for (const n of who) await account.meet(n);
                const g = carry();
                const { version: v, after } = await account.share(g, who);
                return back({
                  at: key,
                  note: `${who.join(', ')} ${who.length > 1 ? 'have' : 'has'} version ${v}${after ? `. ${app.taken(after, v)}` : ''}`,
                });
              },
            },
          ]
        : [
            ...(command
              ? [
                  {
                    key: 'return',
                    says: 'copy the command',
                    run: () => {
                      copy(command);
                      panel.note = 'it is copied: paste it in another tab';
                    },
                  },
                ]
              : []),
            {
              key: 'ctrl+r',
              says: 'look again',
              busy: 'looking…',
              run: () => {
                app.refresh(); // the account can be there now
                fresh();
                return can.share(key, along);
              },
            },
          ]),
      ...(link
        ? [
            {
              key: 'ctrl+l',
              says: 'a link instead',
              busy: 'locking and sharing…',
              ask: () => 'Whoever has the link can read it. Make one? Ctrl+L again',
              run: async () => {
                const g = carry(),
                  url = await link(frames.pack(g.key, undefined, account.me ? account.name : undefined), g.key);
                panel.said = url;
                fresh();
                return { paper: linkPaper(url, f.title) };
              },
            },
          ]
        : []),
    ];
    return {
      form: {
        chip: 'share',
        title: f.title,
        count: () =>
          [`${names().length} ${names().length === 1 ? 'person' : 'people'}`, files.length && `${marked('source').length} of ${files.length} files`]
            .filter(Boolean)
            .join(', '),
        rows,
        does,
      },
    };
  };
  const linkPaper = (url, title) => ({
    chip: 'link',
    title,
    blocks: [
      { title: 'Send this link', lines: [url], ink: 'accent' },
      text(
        'What it is',
        'It opens in a browser, and with fiindz frame open in a terminal.',
        'The frame was locked on this computer. The key is the part after the #, so the server cannot read it.',
        'It works for 30 days. What comes back is under Links, and there you can take it back.',
      ),
    ],
    does: [
      {
        key: 'return',
        says: 'copy',
        run: () => {
          copy(url);
          panel.note = 'it is copied';
        },
      },
    ],
  });

  // ───────────────────────── sessions ─────────────────────────

  const under = (s) => ({ ...s, cwd: tilde(s.cwd) }),
    whole = (picked) => picked.map((p) => ({ ...all.find((s) => s.id === p.id), state: p.state || 'in', by: p.by || (topic ? undefined : 'you') }));
  can.make = async (picked) => {
    const list = whole(picked);
    return can.form(await app.makeDraft(list, topic || { name: safeLine(list[0].title, 80), about: '', folders: [] }));
  };
  can.form = (d) => {
    const kept = (r) =>
        r.isNew
          ? `${r.name}, version ${r.version}, is kept on this computer${r.late ? `. ${app.meanwhile(r)}` : ''}`
          : `nothing is different from version ${r.version} of ${r.name}`,
      keep = () => {
        const r = app.keepDraft(d);
        Object.assign(panel, { made: r, said: kept(r) });
        panel.marks.sessions.clear();
        fresh();
        return r;
      };
    return {
      form: {
        title: d.was ? `A new version of ${d.was.title}` : 'What belongs to this frame',
        count: (rows) => `${rows.filter((r) => r.on).length} lines marked, only those go in`,
        rows: d.rows,
        does: [
          {
            key: 'return',
            says: 'keep it',
            busy: 'keeping it…',
            run: () => {
              const r = keep();
              return back({ at: r.key, note: kept(r) });
            },
          },
          { key: 'ctrl+l', says: 'and share', busy: 'keeping it…', run: () => can.share(keep().key) },
        ],
      },
    };
  };
  can.say = (id, word) => say(FILE.mine, topic, id, word);
  const sort = async () => {
    panel.topic = topic?.name || '';
    if (!topic) {
      panel.sessions = all.map(under);
      return panel.refresh();
    }
    const known = await app.sorted(all, topic, { ask: false });
    panel.sessions = known.rows.map(under);
    const open = known.rows.filter((r) => !r.by).length;
    panel.refresh();
    if (!open) return;
    if (known.problem) {
      panel.problem = `${known.problem}: ${open} are not sorted`;
      return;
    }
    const r = await app.sorted(all, topic, {
        progress: (n, of) => {
          panel.note = `asking about ${n} of ${of}`;
          panel.changed();
        },
      }),
      at = new Map(r.rows.map((x) => [x.id, x]));
    for (const x of panel.sessions) {
      const y = at.get(x.id);
      if (x.by !== 'you' && y) Object.assign(x, { state: y.state, by: y.by, p: y.p });
    }
    panel.note = '';
    panel.problem = r.problem;
    panel.refresh(); // what you said meanwhile stays
  };
  if (topics.length > 1)
    can.topic = () => {
      topic = topics[(topics.indexOf(topic) + 1) % topics.length];
      panel.marks.sessions.clear();
      sort();
    };

  // ───────────────────────── letters and links ─────────────────────────

  can.letter = (row) => {
    if (row.stranger) return can.stranger(row.from);
    const l = account.letter(row.id),
      f = app.meantBy(l),
      p = letterOf(l, f, f && app.versionOf(f, l.frame.version));
    const field = { label: 'Your answer', value: '', hint: `what you want to tell ${l.from}` };
    return {
      paper: {
        read: l.seen,
        ended: () => {
          account.saw(l);
          fresh();
        },
        chip: l.from,
        title: `${p.says}${p.by}`,
        right: ['faint', p.when],
        field,
        blocks: letterBlocks(l, p, account.inbox.letters),
        does: [
          {
            key: 'return',
            says: 'send',
            busy: 'locking and sending…',
            wrong: () => (field.value.trim() ? '' : 'write something first'),
            ask: () => `Send this to ${l.from}? Enter again`,
            run: async () => {
              await account.send(l.from, { kind: 'answer', text: field.value, frame: l.frame, re: l.id });
              fresh();
              return { list: 'inbox', note: `sent to ${l.from}` };
            },
          },
          ...(f
            ? [
                {
                  key: 'ctrl+f',
                  says: l.kind === 'question' ? 'ask it in the frame' : 'into the frame',
                  whole: true,
                  run: () => ({ go: { key: f.key, letter: l.kind === 'question' ? l.id : undefined } }),
                },
              ]
            : []),
        ],
      },
    };
  };
  can.stranger = async (who) => {
    const p = await account.meet(who);
    return {
      paper: {
        chip: who,
        title: 'has sent you something',
        blocks: [
          text('You have not added them', `Add ${who} only if you know who that is. What they sent is opened after that.`),
          text(
            `The words of ${who}`,
            wordsOf(who, p),
            `Ask ${who} on another way, on the phone for example, whether "fiindz frame me" shows the same words. If not, somebody is in between.`,
          ),
        ],
        does: [
          {
            key: 'return',
            says: 'add them',
            busy: 'adding…',
            ask: () => `Add ${who}? Enter again`,
            run: async () => {
              await account.add(who, p);
              await can.news();
              return { list: 'inbox', note: `${who} is added` };
            },
          },
          {
            key: 'ctrl+x',
            says: 'take nothing from them',
            busy: 'telling the server…',
            ask: () => `Take nothing more from ${who}? Ctrl+X again`,
            run: () => can.shut(who),
          },
        ],
      },
    };
  };
  can.shut = async (who) => {
    await account.drop(who);
    fresh();
    return { list: 'inbox', note: `nothing of ${who} comes in any more, and they are not told` };
  };
  can.forget = (row) => {
    if (row.stranger) return can.shut(row.from);
    account.forgetLetter(row.id);
    fresh();
    return { note: 'removed' };
  };
  let asking = null; // a form can want it while the start still asks
  can.news = () => (asking ||= news().finally(() => (asking = null)));
  const news = async () => {
    if (!account.me) return;
    try {
      const n = await account.news();
      for (const c of n.came)
        if (c.good) panel.note = `${c.name} came with your invitation, and is added`;
        else
          panel.problem = c.known
            ? `somebody used your invitation with the name ${c.name}, and it is not the ${c.name} you know. Nothing has changed here`
            : `somebody used your invitation as ${c.name}, with another key than the server shows. Do not send anything to ${c.name}`;
    } catch (e) {
      panel.problem = `${e.message}: this is what was here already`;
    }
    fresh();
  };
  can.hear = () =>
    Promise.all(
      panel.links.map(async (s) => {
        s.under = await heard(s.link).then(heardOf, (e) => e.message);
        panel.changed();
      }),
    );
  can.takeBack = async (s) => {
    await takeBack(s.link, s.owner).catch((e) => {
      if (!/is gone/.test(e.message)) throw e;
    });
    edit(FILE.shared, [], (all) => all.filter((x) => x.link !== s.link));
    fresh();
    return { note: 'nobody can open it any more' };
  };
  can.copy = copy;
  can.start = (to) => to;

  Object.assign(panel, { can, frames: can.frames(''), letters: letters(), links: links() });
  panel.list = panel.frames.rows.length || panel.letters?.some((l) => !l.seen) ? 'frames' : topic ? 'in' : 'all';
  const ready = Promise.all([sort(), can.news()]);
  ready.catch((e) => {
    panel.problem = e.message;
  });
  return { panel, ready };
}
