// What fiindz can do, without a word on the screen: the commands, the panel and the server inside Claude Code all use this.
import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdtempSync, readdirSync, rmSync, statSync, unlinkSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CACHE_DIR, CONFIG_DIR, CONFIG_FILE } from '../config.mjs';
import { above } from './above.mjs';
import { Account, KINDS } from './account.mjs';
import { AGENTS, HOME, sessions } from './agents.mjs';
import { find, Frames, slug } from './frames.mjs';
import { isNew } from './inbox.mjs';
import { listOf, projectAt } from './data.mjs';
import { aboutOf, draft, frameOf, meant, together } from './make.mjs';
import { doubts, read } from './pack.mjs';
import { agentHere, codeIn, compare, projectOf, same, serversHere } from './setup.mjs';
import { answerer, matchFrames, say, sortSessions } from './sort.mjs';
import { partsOf, programAt } from './shell.mjs';
import { alike, much, pathOf, printOf } from './sources.mjs';
import { apart, around, fenced, isOnPath, launch, onPath, quietly, startable, whyNotFenced } from './start.mjs';
import { edit, HOMES, load, quoted, real, safeLine, save, tilde } from './text.mjs';
import { ask, askOf, letterIn, page, prepare } from './visit.mjs';
import { date } from './words.mjs';

const CONFIG = process.env.FIINDZ_FRAMES || path.join(CONFIG_DIR, 'frames'),
  CACHE = process.env.FIINDZ_FRAMES ? path.join(CONFIG, 'cache') : path.join(CACHE_DIR, 'frames');
// The settings are those of fiindz; everything else about frames is in a folder of its own.
export const FILE = {
  home: CONFIG,
  config: CONFIG_FILE,
  mine: path.join(CONFIG, 'mine.json'),
  shared: path.join(CONFIG, 'shared.json'),
  where: path.join(CONFIG, 'where.json'),
  account: path.join(CONFIG, 'account.json'),
  people: path.join(CONFIG, 'people.json'),
  inbox: path.join(CONFIG, 'inbox.json'),
  servers: path.join(CONFIG, 'servers.json'),
  serving: path.join(CONFIG, 'serving.json'), // what runs on this computer now
  env: path.join(CONFIG, '.env'), // the keys of the server, which nobody gets
  keys: path.join(CONFIG, 'keys.json'),
  data: path.join(CONFIG, 'data.json'), // the data of each project, and who may read some of it here
  kept: path.join(CONFIG, 'server'),
  visits: path.join(CONFIG, 'visits'),
  sessions: path.join(CACHE, 'sessions.json'),
  sorted: path.join(CACHE, 'sorted.json'),
  start: path.join(CACHE, 'start'),
  beside: path.join(CACHE, 'beside'),
  looked: path.join(CACHE, 'looked.json'),
  told: path.join(CACHE, 'told.json'), // of which letters somebody was told already
  asked: path.join(CACHE, 'asked'), // what is asked just now, in full
};
export const frames = new Frames(path.join(CONFIG, 'kept')),
  config = {},
  topics = [];
export const account = new Account(FILE, frames);
// Read again what the person may have changed in a terminal meanwhile.
export function refresh() {
  for (const k of Object.keys(config)) delete config[k];
  Object.assign(config, load(FILE.config, {}));
  topics.splice(0, topics.length, ...(config.topics || []).filter((t) => t?.name && t.about));
  account.load();
}
refresh();
export class Told extends Error {} // the person can do something about it
const told = (s) => {
    throw new Told(s);
  },
  alive = (s) => !!s?.file && existsSync(s.file) && existsSync(s.cwd || '');
// Inside Claude Code: an agent reads what a command prints, and nobody can be asked there. commanded: by a command of the agent, not by
// the agent itself, as a server of its own is.
export let inAgent = ['CLAUDECODE', 'CODEX_THREAD_ID', 'CODEX_SANDBOX'].some((k) => process.env[k]);
export let commanded = false;
export async function whoReads() {
  const { agent, shell } = await above(FILE.home);
  inAgent ||= agent;
  commanded = shell;
}
// Who reads what is said here, when it is an agent, gets the key of a frame that nobody has looked at, because its name is words of others.
export const reader = { agent: false };
export const callOf = (f) => ((inAgent || reader.agent) && unseen(f) ? f.key : f.name);

// ───────────────────────── sessions ─────────────────────────

export const everySession = (progress, more) => sessions(FILE.sessions, progress, more);
export function sorted(all, topic, more = {}) {
  const been = frames
    .list()
    .flatMap((f) => f.visits || [])
    .filter((v) => v.from)
    .map((v) => ({ ...v, at: real(v.cwd) }))
    .reverse();
  const from = (s, at = real(s.cwd)) => (been.find((v) => v.session === s.id) || been.find((v) => v.at === at))?.from;
  const own = { config, cacheFile: FILE.sorted, mineFile: FILE.mine, ...more };
  return sortSessions(been.length ? all.map((s) => ({ ...s, from: from(s) })) : all, topic, own);
}
export function topicOf(name) {
  const t = name ? topics.find((x) => x.name.toLowerCase() === name.toLowerCase()) : topics[0];
  return (
    t ||
    told(
      topics.length
        ? `there is no topic "${name}": ${topics.map((x) => x.name).join(', ')}`
        : 'say first what belongs together: "fiindz frame topic add" in the folder of your project',
    )
  );
}
// By a part of its ID or its title; without one, the last in this folder. Who says the ID also gets one that a program started.
export async function sessionOf(which) {
  const all = await everySession(undefined, { scripts: /^[0-9a-f-]{6,}$/.test(which || '') });
  if (!which) {
    const at = real(process.cwd());
    return all.find((s) => real(s.cwd) === at) || told('there is no session in this folder: say which one, by its ID or a part of its title');
  }
  const hit = all.filter((s) => s.id.startsWith(which)),
    named = hit.length ? hit : all.filter((s) => s.title.toLowerCase().includes(String(which).toLowerCase()));
  return named.length === 1
    ? named[0]
    : told(
        named.length
          ? `${named.length} sessions are called that: ${named
              .slice(0, 5)
              .map((s) => s.id.slice(0, 8))
              .join(', ')}`
          : 'there is no such session',
      );
}
// The frame a session belongs to: one's own that was made of it or goes on in it, before that of somebody else it was in
const frameWith = (id) => {
  const all = frames.list(),
    been = (f) => f.visits?.some((v) => v.session === id);
  return all.find((f) => !f.owner && (Object.values(f.versions).some((v) => v.sessions?.some((s) => s.id === id)) || been(f))) || all.find(been);
};

// ───────────────────────── making ─────────────────────────

// → { draft } to look at. A session that is in a frame already gives a new version of that one, unless it is to be a new one.
export async function makeDraft(picked, topic, { said, into, fresh } = {}) {
  const entry = fresh ? null : into ? pick(into) : frameWith(picked[0].id),
    last = entry && !entry.owner ? frames.get(entry.key) : null;
  const listed = await listOf(FILE, await projectAt(picked[0]?.cwd || last?.here?.folder || process.cwd()));
  return {
    ...(await draft(picked, topic, { config, said, was: last?.frame || null, here: last?.here, listed })),
    print: last?.print,
    fresh,
    id: last?.frame.id || randomBytes(8).toString('hex'),
  };
}
// What came into that frame since the draft was made of it
function since(d) {
  const key = d.was || d.fresh ? d.id : frameWith(d.picked[0].id)?.key,
    e = key && frames.here(key),
    now = e && !e.owner ? frames.get(key) : null;
  return now && now.print !== d.print ? now : null;
}
export function keepDraft(d) {
  let frame = { ...frameOf(d), id: d.id },
    about = aboutOf(d),
    late;
  frames.holdAll(frame);
  const r = frames.alone(() => {
    late = since(d);
    if (late) {
      ({ frame, about } = together(d, frame, about, late));
      frame.id = late.frame.id;
    }
    return frames.put(frame, about); // what others would get is asked for when it is shared
  });
  const all = (f) => [
      ...(f?.decided || []),
      ...(f?.steps || []),
      ...(f?.sources || []).map((s) => s.name),
      ...(f?.setup.skills || []).map((s) => `skill ${s.name}`),
      ...(f?.setup.rules || []).filter((x) => x.text).map((x) => `the text of ${x.path}`),
    ],
    was = [d.was && { frame: d.was, here: d.here }, late].filter(Boolean),
    gone = [...new Set(was.flatMap((w) => all(w.frame)))].filter((x) => !all(frame).includes(x));
  for (const w of was) {
    const t = `the result before ("${safeLine(w.frame.result, 100)}")`;
    if (w.frame.result && !w.here.recap && w.frame.result !== frame.result && !gone.includes(t)) gone.push(t);
  }
  return {
    ...r,
    name: nameOf(r.key),
    frame,
    gone,
    stay: d.stay, // what their agent has named although the person does not want it
    late: r.isNew && late ? late.version : null,
    doubts: doubts(withData(r.key, frame)),
    warn: d.rows.filter((x) => x.kind === 'info' && x.bad).map((x) => x.text),
    left: d.rows
      .filter((x) => !x.on && !x.out && (x.field === 'source' || x.field === 'step') && !gone.includes(x.text))
      .map((x) => `${x.field === 'step' ? 'step' : 'data'} ${x.text}`),
  };
}
export const meanwhile = ({ late }) => `Version ${late} came while this one was made. What is new in it is in this one too`;
// Into a frame of one's own, with something that is said and without a session: the one it was made of. That one can be gone, because
// Claude Code throws old ones away, and then the frame is enough.
async function sessionFor(into) {
  const f = pick(into),
    last = !f.owner && lastSession(f);
  return f.owner ? sessionOf() : (last && (await everySession(undefined, { scripts: true })).find((s) => s.id === last.id)) || null;
}
const says = (said) => Object.values(said).some((x) => x?.length);
// Which session, and what it belongs to. sure(session, topic): asks the person, when that is not clear
export async function chosen({ session, which, topic, into, said = {}, sure }) {
  const s = session || (!which && into && says(said) ? await sessionFor(into) : await sessionOf(which));
  if (!s) return { s: null, row: null, t: { name: '', about: '', folders: [] } };
  let row = s,
    t;
  if (topics.length) {
    t = topicOf(topic);
    const r = await sorted([s], t);
    [row] = r.rows;
    if (row.state !== 'in' && (await sure?.(s, t))) {
      say(FILE.mine, t, s.id, true);
      row = { ...row, state: 'in', by: 'you' };
    }
    if (row.state !== 'in')
      told(
        row.state === 'out'
          ? `"${s.title}" does not belong to ${t.name}, so it goes into no frame. If it does, say so in "fiindz frame", under Left out: Ctrl+Y`
          : `it is not clear that "${s.title}" belongs to ${t.name}${r.problem && `: ${r.problem}`}. Decide in "fiindz frame", under Not sure: Ctrl+Y or Ctrl+X`,
      );
  } else {
    t = { name: safeLine(said.purpose || s.title, 80), about: said.purpose || s.title, folders: [] };
    row = { ...s, by: 'you' };
  } // named by the person, and there is no topic it could be outside of
  return { s, row, t };
}
export async function make(o) {
  const { s, row, t } = await chosen(o),
    d = await makeDraft([row].filter(Boolean), t, o);
  return { ...keepDraft(d), problem: d.problem, session: s };
}

export const entryOf = (key) => frames.list().find((f) => f.key === key) || told('that frame is not here any more');
export const nameOf = (key) => frames.list().find((f) => f.key === key)?.name;
export const withData = (key, frame) => ({
  ...frame,
  sources: frame.sources.map((s) => (s.carried ? { ...s, data: frames.data(key, s) || [] } : s)),
});
// Files whose data goes along from now on; only: these and no others. A version that someone has or had is not changed any more: it
// becomes a new one.
export function marked(f, names, only = false) {
  const { frame, here, version } = frames.get(f.key);
  for (const w of names)
    if (!frame.sources.some((s) => meant(s, w)))
      told(
        `there is no "${w}" in it: ${frame.sources.map((s) => s.name).join(', ') || 'it has no files'}. To add it: fiindz frame make --frame ${f.name} --with ${quoted(w)}`,
      );
  const sources = names.length
      ? frame.sources.map((s) =>
          names.some((w) => meant(s, w)) && (s.kind === 'file' || s.kind === 'folder')
            ? frames.data(f.key, s)?.length
              ? { ...s, carried: true }
              : told(`the data of ${s.name} is not kept here: it is too big, or it changed while it was read`)
            : only
              ? { ...s, carried: undefined }
              : s,
        )
      : only
        ? frame.sources.map((s) => ({ ...s, carried: undefined }))
        : frame.sources,
    other = sources.some((s, i) => !!s.carried !== !!frame.sources[i].carried);
  return { frame: { ...frame, sources, version: other && (here.shared || here.with) ? version + 1 : version }, here, other };
}
// When two computers of the same person have made a version with the same number. The one that was shared keeps it.
export const after = ({ moved, came, latest }) =>
    moved
      ? `. What you made here is version ${came + 1}${latest > came + 1 ? ` to ${latest}` : ''} now. What is new in one of them is not in the other`
      : '',
  taken = (n, v) =>
    `Version ${n} is one from another computer of yours, so the one from here is version ${v} now. What is new in one of them is not in the other`;
export function carry(f, names, only) {
  frames.alone(() => {
    const { frame, here, other } = marked(f, names, only);
    if (other) frames.put(frame, { ...here, hash: undefined, shared: undefined, with: undefined }, { version: frame.version });
  });
  return frames.list().find((x) => x.key === f.key);
}

// ───────────────────────── finding ─────────────────────────

export const asks = () => !!answerer(config); // may the model be asked

// By name, by what it is for, and when that is not clear by asking the model, if that is turned on. why: it was asked and did not answer
export async function look(what) {
  const list = frames.list(),
    r = find(list, what, whoIs());
  if (r.one || !list.length || !String(what || '').trim()) return r;
  if (!answerer(config)) return r;
  // What somebody else wrote goes to nobody before the person has read it
  const open = (r.among || list).filter((f) => !unseen(f));
  let why = '';
  const some = await matchFrames(what, open, { config }).catch((e) => {
    why = `${NO_MEANING}: ${e.message}`;
  });
  if (!some?.length) return { ...r, why };
  return {
    ...r,
    one: some.length === 1 || some[0].p - some[1].p > 0.3 ? some[0].f : undefined,
    some: [...new Set([...some.map((x) => x.f), ...r.some])],
  };
}
const NO_MEANING = 'looking for it by its meaning did not work';
const whoIs = () => ({ people: account.me ? Object.keys(account.people) : [], me: account.name });
// Somebody may have shared one, or a newer version, since the last look at the server. Nobody waits long for it. → was it asked
async function heard(hear, always) {
  if (!hear || !account.me || (!always && Date.now() - Date.parse(account.inbox.at) < 6e4)) return false;
  let t;
  await Promise.race([
    Promise.resolve(hear()).catch(() => {}),
    new Promise((r) => {
      t = setTimeout(r, 5000);
    }),
  ]);
  clearTimeout(t);
  return true;
}
const none = ({ some, who, why }, what) =>
  told(
    some.length
      ? `which one? ${some.slice(0, 5).map(callOf).join(', ')}`
      : who?.some((n) => n !== account.name)
        ? `${who.filter((n) => n !== account.name).join(' and ')} has shared no frame like that with you`
        : `${!String(what || '').trim() ? 'which one? Its name, or what it is for' : `there is no frame "${what}"${/\.md$/i.test(what) ? ', nor a file of that name' : ''}`}${why ? `, and ${why}` : ''}. "fiindz frame list" shows them all`,
  );
export function pick(what) {
  const r = find(frames.list(), what, whoIs());
  return r.one || none(r, what);
}
// hear: fetches what is new, and says it where a person reads it. Without it only what is here counts.
export async function choose(what, hear) {
  const asked = await heard(hear);
  let r = await look(what);
  if (!r.one && !asked && (await heard(hear, true))) r = await look(what);
  return r.one || none(r, what);
}

const one = (l) => {
  if (l.length > 1) told(`which one? ${l.map((x) => x.key).join(', ')}`);
  return l[0] || null;
};
const typed = (what) =>
    String(what || '')
      .trim()
      .toLowerCase(),
  called = (t, f) => f.name === t || f.key === t;
// One that was removed here and is on the server still comes back when a person gives its name, and only then. Such a name counts before
// plain words do, which could mean another frame. → its entry, or null
export async function again(what) {
  const gone = frames.removed(),
    t = typed(what);
  if (!account.me || !Object.keys(gone).length || frames.list().some((f) => called(t, f))) return null;
  const x = one((await account.elsewhere(t).catch(() => [])).filter((y) => gone[y.key]));
  return x && account.bring(x.x);
}
// One of mine that others can have, also when it was removed here. → { key, id, name, owner, has: names }
export async function mineOf(what) {
  const t = typed(what),
    own = frames.list().find((f) => !f.owner && called(t, f));
  if (own) return { ...own, has: heldBy(own) };
  let why = null;
  const far = account.me
    ? one(
        (
          await account.elsewhere(what).catch((e) => {
            why = e;
            return [];
          })
        ).filter((x) => !x.owner),
      )
    : null;
  if (far) return { ...far, has: far.with };
  const f = await choose(what).catch((e) => {
    throw why || e;
  });
  return { ...f, has: heldBy(f) };
}
// What is true after a frame was removed here, to be asked before that. The first line alone says the most.
export function afterwards(f) {
  const has = f.owner ? [] : heldBy(f),
    who = [has.slice(0, -1).join(', '), has.at(-1)].filter(Boolean).join(' and '),
    links = load(FILE.shared, []).filter((s) => s.key === f.key).length,
    copies = [...new Set((f.visits || []).map((v) => v.cwd || ''))].filter((d) => d.startsWith(FILE.visits + path.sep) && existsSync(d));
  const last = Math.max(0, ...Object.keys(f.versions).filter((v) => f.versions[v].shared?.length || f.versions[v].with?.length)),
    name = has.length && slug(frames.get(f.key, last).frame.title) !== slug(f.title) ? f.key : f.name,
    can = !!f.owner && !!f.from?.server && !f.gone; // on the server it has the title of the version that was shared
  return [
    `${f.name} is removed${has.length ? ` here, and ${who} still ${has.length > 1 ? 'have' : 'has'} it` : can ? ', until there is a newer one' : ''}`,
    has.length && `To take it back from ${has.length > 1 ? 'them' : who}: fiindz frame unshare ${name}`,
    links &&
      `${links === 1 ? 'A link to it is' : `${links} links to it are`} still open. To take ${links === 1 ? 'it' : 'them'} back: Ctrl+X in "fiindz frame", under Links`,
    (has.length || can) && `To have it here again: fiindz frame show ${name}`,
    f.owner && f.gone && `${f.owner} has taken it back, so it cannot be fetched again`,
    ...copies.map((d) => `The copy you worked in stays: ${tilde(d)}`),
  ].filter(Boolean);
}

// What came as a file or a link, kept as a frame of someone else.
export function takeIn(md, from = {}) {
  const p = read(md),
    owner = from.owner || 'someone';
  if (!p.id) p.id = randomBytes(8).toString('hex');
  const r = frames.put({ ...p, owner }, { at: new Date().toISOString() }, { owner, version: p.version, text: md, more: { from, gone: undefined } });
  return frames.list().find((f) => f.key === r.key);
}
// A person has to have seen what someone else wrote before an agent gets it: that version, with that very text.
export const unseen = (f, version = f.latest) => !!f.owner && !(f.versions[version]?.print && f.seen?.[version] === f.versions[version].print);
// What a person has seen or said yes to is what is used, also when something else has come in its place meanwhile.
export function exactly(f, version, print) {
  const got = frames.get(f.key, version || undefined);
  if (print && got.print !== print) told(`${callOf(f)} has changed meanwhile, so nothing was done. Look at it again`);
  return got;
}
// The same for what is about the latest one: an agent can have made a newer version while the person was asked.
export function still(f, version, print) {
  if (entryOf(f.key).latest !== version) told(`there is a newer version of ${callOf(f)} meanwhile, so nothing was done. Look at it again`);
  return exactly(f, version, print);
}
// What came from others and nobody has opened yet, each with its version.
export const newFrames = () =>
    frames
      .list()
      .filter((f) => unseen(f))
      .map((f) => `${f.key} ${f.latest}`),
  newLetters = () => (account.me ? account.inbox.letters : []).filter(isNew).map((l) => l.id),
  unread = () => [...newFrames(), ...newLetters()];
export const saw = (f, version = f.latest, print = f.versions[version]?.print) =>
  frames.change(f.key, (h) => {
    if (h.owner && print) h.seen = { ...h.seen, [version]: print };
  });

// The frame a letter is about, if it is here, and the version it means, or the latest.
export const meantBy = (l) =>
  (l.frame ? frames.list().find((f) => f.id === l.frame.id && (f.owner || account.me?.name) === l.frame.owner) : null) || null;
export const versionOf = (f, v) => frames.get(f.key, f.versions[v] ? v : undefined).frame;
// One side of a comparison.
export const sideOf = (f, version, print) => {
  const { frame, here } = exactly(f, version, print);
  return { f, frame, here, data: (s) => frames.data(f.key, s) };
};

// The ID of a letter in a list that is not ours: small letters and digits, because a panel may use it as the name of a host.
export const rowOf = (l) => `letter-${Buffer.from(l.id, 'base64url').toString('hex')}`;
export const letterAt = (id, other) =>
  account.inbox.letters.find((l) => rowOf(l) === id || `letter-${l.id}` === id) || (other && !String(id).startsWith('letter-') ? other.call(account, id) : told('that letter is not here any more'));
export const answered = (l) => account.inbox.letters.some((x) => x.to === l.from && x.re === l.id);
// What there is, as the rows of a list: where one was before, the letters nobody has read and the questions that wait for an answer, then
// the frames, the one used last first.
// The panel here shows them, and the panels of fiindz can: id, title, folder, used, now, here, top, fits and match are what their
// lists are made of. Enter on a row is `open ID`.
export function rows(query = '', { letters: withLetters = true } = {}) {
  const all = frames.list(),
    q = String(query || '').trim(),
    hits = new Map((q ? find(all, q, whoIs()) : { rows: [] }).rows.map((r, i) => [r.f.key, { n: r.n, i }])),
    last = (f) => [f.at, ...(f.visits || []).map((v) => v.at)].filter(Boolean).sort().at(-1);
  const was = q ? null : places().at(-1),
    away = was
      ? [
          {
            id: 'back',
            title: was.session ? `Back to "${was.session.title}"` : 'Back',
            folder: tilde(was.folder),
            used: date(was.at),
            now: `where you were before you went into a frame${was.frame ? `, in your frame ${was.frame.name}` : ''}`,
          },
        ]
      : [];
  const letters = (q || !withLetters || !account.me ? [] : account.inbox.letters)
    .filter((l) => l.to === undefined && (!l.seen || (l.kind === 'question' && !answered(l))))
    .reverse()
    .map((l) => ({
      id: rowOf(l),
      title: `${l.from} ${KINDS[l.kind]}`,
      folder: l.frame ? `about ${l.frame.title}` : '',
      used: date(l.at),
      now: safeLine(`${l.seen ? 'not answered yet · ' : ''}${l.text}`, 160),
      fresh: !l.seen,
    }));
  const list = all
    .map((f) => {
      const hit = hits.get(f.key),
        v = f.versions[f.latest],
        who = heldBy(f),
        says = (...first) =>
          safeLine(
            [...first, f.gone && 'taken back since', f.purpose || v.sessions?.[0]?.title, who.length && `with ${who.join(', ')}`]
              .filter(Boolean)
              .join(' · '),
            160,
          );
      return {
        f,
        hit,
        at: last(f),
        row: {
          id: f.key,
          title: f.title,
          folder: f.owner ? `from ${f.owner}` : v.folder ? tilde(v.folder) : 'from another computer',
          used: date(last(f)),
          now: says(unseen(f) && 'new'),
          under: says(),
          fresh: unseen(f),
          mine: !f.owner,
          name: f.name,
        },
      };
    })
    .sort((a, b) => (a.hit?.i ?? 1e9) - (b.hit?.i ?? 1e9) || String(b.at).localeCompare(String(a.at)));
  const n = all.length,
    many = `${n} frame${n === 1 ? '' : 's'}`,
    plain = (r, hit) => ({ here: false, top: !!hit && hit.i < 5, fits: !!hit, match: hit ? Math.min(1, hit.n / 3) : null, ...r });
  return {
    note: q
      ? hits.size
        ? `${hits.size} of ${n} match`
        : 'no frame fits that'
      : [n ? many : 'no frame yet', letters.some((l) => l.fresh) && `${letters.filter((l) => l.fresh).length} new in the inbox`]
          .filter(Boolean)
          .join(', '),
    rows: [...[...away, ...letters].map((r) => plain(r)), ...list.map((x) => plain(x.row, x.hit))],
  };
}
// Who got it from this computer, and who has it, as the server says it when it was shared from another one. Nothing goes to those by
// itself: a server could put in somebody who was never meant.
// It is not with somebody any more, or with nobody
export const tookBack = (f, who) =>
  frames.change(f.key, (h) => {
    for (const v of Object.values(h.versions)) for (const k of ['shared', 'with']) if (v[k]) v[k] = who ? v[k].filter((n) => n !== who) : [];
  });
export const sharedWith = (f) => [...new Set(Object.values(f.versions).flatMap((v) => v.shared || []))];
export const heldBy = (f) => [...new Set([...sharedWith(f), ...Object.values(f.versions).flatMap((v) => v.with || [])])];

// ───────────────────────── going in and coming back ─────────────────────────

const places = () => load(FILE.where, []),
  at = (p) => JSON.stringify([p.folder, p.session?.id]);
// The session this runs in. A server inside Claude Code keeps the ID from when it was started, also after /clear, so the ID counts
// only as long as that session is still written to.
export async function thisSession() {
  const all = await everySession(undefined, { scripts: true });
  const id = process.env.CLAUDE_CODE_SESSION_ID || process.env.CODEX_THREAD_ID,
    at = real(process.env.CLAUDE_PROJECT_DIR || process.cwd()),
    age = (s) => {
      try {
        return Date.now() - statSync(s.file).mtimeMs;
      } catch {
        return Infinity;
      }
    };
  const mine = all.find((s) => s.id === id),
    last = all.filter((s) => real(s.cwd) === at).sort((a, b) => age(a) - age(b))[0];
  return mine && (age(mine) < 12e4 || !last || age(mine) <= age(last))
    ? mine
    : last || told('this session is not kept on this computer, so there is nothing to make a frame of');
}
// Where the person is: the session that is said, the one this runs in, or else the last one in this folder.
export async function here({ session } = {}) {
  const said = session && (await everySession()).find((x) => x.id === session),
    folder = real(said ? said.cwd : process.cwd()),
    s = said || (inAgent ? await thisSession().catch(() => null) : (await everySession()).find((x) => real(x.cwd) === folder)),
    f = s && frameWith(s.id);
  return {
    at: new Date().toISOString(),
    folder,
    session: s ? { agent: s.agent, id: s.id, title: s.title, file: s.file, cwd: s.cwd } : null,
    frame: f ? { key: f.key, name: f.name } : null,
  };
}
// Back leads there. Twice the same place is one.
export function leaving(from) {
  edit(FILE.where, [], (l) => (!l.length || at(l.at(-1)) !== at(from) ? [...l, from].slice(-30) : l));
}
// The session that one's own frame goes on with: of those it was made of and those that were in it, the last one that is still here.
export function lastSession(f, v = f.latest) {
  return [
    ...(frames.get(f.key, v).here.sessions || []),
    ...(f.visits || [])
      .filter((x) => x.version === v && x.session)
      .map((x) => ({ ...x, id: x.session, file: AGENTS[x.agent || 'claude'].fileOf(x.session, x.cwd) })),
  ]
    .filter(alive)
    .sort((a, b) => statSync(b.file).mtimeMs - statSync(a.file).mtimeMs)[0];
}
// Into the frame of someone else goes Claude Code, also when it was made with Codex: of the two, only Claude Code can be told to keep the
// files of the person closed. Codex goes when the person says so.
export const agentOf = (f, frame, said) => said || (!f.owner && frame.setup.agent === 'Codex' ? 'codex' : 'claude');
const CLOSES = [2, 1, 314], // since this version Claude Code can do that
  BEYOND = ['apps', 'plugins', 'browser_use', 'browser_use_external', 'in_app_browser', 'computer_use'];
async function closes() {
  const v = await agentHere('Claude Code'),
    n = String(v || '')
      .split('.')
      .map((x) => parseInt(x, 10)),
    i = CLOSES.findIndex((x, k) => n[k] !== x);
  if (!v)
    told(
      'Claude Code is not installed here. Of the agents, only that one can be told to keep your own files closed in the frame of someone else. --agent codex goes in with Codex, which can read them',
    );
  if (i >= 0 && !(n[i] > CLOSES[i]))
    told(
      `Claude Code here is version ${/^\d/.test(v) ? safeLine(v, 20) : 'unknown'}. From ${CLOSES.join('.')} on it can be told to keep your own files closed in the frame of someone else: claude update`,
    );
}
// What of Codex reaches further than its folder, by the names it has on this computer.
async function beyond(cwd) {
  const [servers, can] = await Promise.all([quietly(['codex', 'mcp', 'list', '--json'], cwd), quietly(['codex', 'features', 'list'], cwd)]);
  try {
    return [
      ...JSON.parse(servers.out).map((s) => (/^[\w-]+$/.test(s.name) ? `mcp_servers.${s.name}.enabled=false` : told(''))),
      ...BEYOND.filter((n) => new RegExp(`^${n}\\s`, 'm').test(can.out)).map((n) => `features.${n}=false`),
    ];
  } catch {
    return told('Codex did not say which MCP servers it has, so they cannot be switched off in there. A newer version of it may');
  }
}
// What would be started. mine: goes on with the last session; someone else's, or an older version: in a folder made for it.
// alone: nobody will be there to say yes to a command, so where something can fence commands in, they run in there without a question.
// letter: { from, text }, what somebody asks about it
export async function plan(f, { version, print, question, letter, folder = process.cwd(), fresh, agent, alone } = {}) {
  const v = version || f.latest,
    { frame, here: h, print: now } = exactly(f, v, print),
    own = !f.owner,
    latest = v === f.latest,
    out = own ? abroad({ cwd: h.folder }) : null, // made in the frame of someone else: its code is theirs, so it has those limits everywhere
    was = frame.setup.agent === 'Codex' ? 'codex' : 'claude',
    kind = agentOf(f, frame, agent);
  folder = await codeIn(folder, frame.setup.code, own ? [h.folder] : []);
  if (!AGENTS[kind]) told(`--agent is one of ${Object.keys(AGENTS).join(', ')}`);
  if ((!own || out) && kind === 'claude') await closes();
  const id = kind === 'claude' ? randomUUID() : null,
    file = path.join(FILE.start, `${id || randomUUID()}.json`),
    shut = alone && fenced() ? { sandbox: { enabled: true, autoAllowBashIfSandboxed: true } } : {};
  const settings = (o) => {
    if (kind !== 'claude' || !Object.keys(o).length) return null;
    save(file, JSON.stringify(o, null, 1));
    return file;
  };
  const dir = path.join(FILE.start, f.key), // what it may read outside of its folder
    given = (files) => ({ permissions: { allow: both(files).map(reads) } });
  if (own && latest && !fresh && !agent) {
    const last = lastSession(f, v);
    if (last) {
      const there = abroad(last),
        l = letter && letterIn(there?.dir || dir, letter),
        words = l ? askOf(l) : question,
        // The words of others do not go into a session that the person goes on with. And one that is open cannot be asked from here
        aside = !alone && !!words && (!!l || !!(await opened.where(last))),
        more = { ask: alone ? null : words, copy: aside };
      return {
        f,
        version: v,
        how: 'resume',
        aside,
        session: last,
        kind: last.agent || 'claude',
        cwd: last.cwd,
        ...(there
          ? { visit: () => goingOn(last, { ...more, alone }) }
          : { argv: AGENTS[last.agent || 'claude'].resume(last.id, { ...more, settings: settings(l ? given([l.file]) : shut) }) }),
        words,
        changed: await changes(f, frame, h),
      };
    }
  }
  const start = ({ words, ...o }) => ({
    words,
    argv: AGENTS[kind].start({
      name: safeLine(`${f.owner ? `${f.owner}: ` : ''}${frame.title}`.replace(/[^\p{L}\p{N} .,:()_/-]/gu, ''), 80),
      model: kind === was ? frame.setup.model : null,
      effort: kind === was ? frame.setup.effort : null,
      id,
      ask: alone ? null : words,
      ...o,
    }),
  });
  if (own && latest && !fresh && existsSync(h.folder || '')) {
    const root = h.folder,
      there = out,
      at = there?.dir || dir,
      missing = [],
      put = [];
    for (const s of frame.sources)
      if (s.kind === 'file' || s.kind === 'folder') {
        const p = pathOf(s, root, true);
        if (existsSync(p)) put.push({ s, at: p.replaceAll('\\', '/'), ...(s.where === 'code' && { to: `code/${s.name}` }) });
        else missing.push(s);
      }
    const sheet = path.join(at, there ? `frame-${f.key}.md` : 'frame.md'),
      l = letter && letterIn(at, letter),
      words = ask(sheet, null, question, l);
    save(sheet, page(frame, { put, missing, owner: null, copy: false }));
    return {
      f,
      version: v,
      how: 'new',
      cwd: root,
      id,
      kind,
      ...(there
        ? { visit: () => limited(kind, id, { ...there, alone }, (more) => start({ words, dirs: [there.dir], ...more })) }
        : start({ words, dirs: alone ? [dir] : [], settings: settings(alone ? shut : given([sheet, ...(l ? [l.file] : [])])) })),
      changed: await changes(f, frame, h),
    };
  }
  const visit = async () => {
    const p = await prepare(frame, {
      base: FILE.visits,
      folder,
      owner: f.owner,
      dataOf: (s) => frames.data(f.key, s),
      hereOf: (s) => sameHere(s, folder, own),
      fresh,
    });
    const words = ask(p.file, f.owner, question, letter && letterIn(p.cwd, letter));
    if (own && !out) return { ...p, from: folder, mine: true, ...start({ words, settings: settings(shut) }) };
    return { ...p, from: folder, ...(await limited(kind, id, { dir: p.cwd, frame, folder, alone }, (more) => start({ words, ...more }))) };
  };
  return { f, version: v, print: now, how: 'visit', frame, id, kind, items: await compare(frame, folder, frames.known()), visit };
}
// As it is called and where it really is. The home folder can be a link, and a program gets to a file by either name.
const both = (list) => [...new Set(list.flatMap((p) => [p, real(p)]))];
// How the rules for permissions write a file: //Users/ada/notes.txt, and //c/Users/ada/notes.txt on Windows.
const reads = (p) => `Read(/${p.replaceAll('\\', '/').replace(/^([A-Za-z]):/, (_, d) => `/${d.toLowerCase()}`)})`;

// The frame of someone else that a session is in, or null. Whose frame that was is written down outside of its folder, because what lies
// in there can be changed from in there. A frame of one's own can go on in there too, and that changes nothing: only a copy that was made
// for one's own frame (mine) has no limits. → { dir, frame, folder, name }
function abroad(s) {
  const rel = path.relative(real(FILE.visits), real(s.cwd || path.sep)),
    at = !rel || rel.startsWith('..') || path.isAbsolute(rel) ? null : rel.split(path.sep)[0],
    been = frames
      .list()
      .flatMap((f) => (f.visits || []).map((v) => ({ f, ...v })))
      .filter((x) => (s.id && x.session === s.id) || (at && path.basename(x.cwd) === at)), // /clear begins another one in there
    theirs = been.filter((x) => x.f.owner),
    v = theirs.find((x) => s.id && x.session === s.id) || theirs.at(-1);
  if (!v && (!at || been.some((x) => x.mine))) return null;
  return {
    dir: at ? path.join(FILE.visits, at) : v.cwd,
    folder: v?.from,
    frame: v ? frames.get(v.f.key, v.f.versions[v.version] ? v.version : undefined).frame : { steps: [], sources: [], setup: {} }, // removed since
    name: v?.f.name,
  };
}
// How an agent is started in there, the first time and each time it is gone on with. id: of the session. how: (its limits) → { argv }
async function limited(kind, id, there, how) {
  if (kind === 'codex') return { env: apart(kind).env, ...how({ strict: true, off: await beyond(there.dir) }) };
  await closes();
  const named = there.alone ? [] : there.frame.sources.filter((s) => s.kind === 'server').map((s) => s.name),
    { env, clean, ...limits } = fence(id, {
      ...there,
      mcpServers: named.length ? serversHere(named, await projectOf(there.folder, there.frame.setup.code)) : {},
    });
  return { env, clean, ...how({ strict: true, ...limits }) };
}
// → { env, settings, servers: files for it, clean(): when it is over }
function fence(id, { dir, frame, mcpServers }) {
  const { env, held, loads, signs } = apart('claude'),
    put = (name, o) => {
      save(path.join(FILE.start, name), JSON.stringify(o, null, 1));
      return path.join(FILE.start, name);
    },
    files = [];
  let tmp = null;
  if (fenced()) {
    if (/[*?[]/.test(dir))
      told(`Claude Code cannot keep your files closed in a folder that has *, ? or [ in its path, and this one has: ${tilde(dir)}`);
    tmp = mkdtempSync(path.join(real('/tmp'), 'fz-')); // the others share theirs, and a long path is not taken
    Object.assign(env, {
      CLAUDE_CODE_TMPDIR: tmp,
      GIT_CONFIG_GLOBAL: os.devNull,
      ...(process.platform === 'linux' && { TMPDIR: tmp }),
      // Where a folder of programs really is: when the home folder is a link, nothing in there gets through it
      PATH: [...new Set(env.PATH.split(path.delimiter).map(real))].join(path.delimiter),
    });
    files.push(tmp);
  }
  // Somebody starts Claude Code in this folder by hand later: then the most of it still counts. A program in there can have put a link in
  // the place of that folder, to the settings of the person for example, and these are not for us to write.
  const base = { dir, steps: frame.steps, held: [...held, ...loads] },
    its = path.join(dir, '.claude');
  if (lstatSync(its, { throwIfNoEntry: false })?.isDirectory() === false) unlinkSync(its);
  save(path.join(its, 'settings.json'), JSON.stringify(limits(base), null, 1));
  let servers;
  if (Object.keys(mcpServers).length) {
    // the words that the person put there for a key, as they would be read
    const text = JSON.stringify({ mcpServers }).replace(/\$\{(\w+)(?::-([^}]*))?\}/g, (all, k, other) => {
      const v = process.env[k] ?? other;
      return v === undefined ? all : JSON.stringify(v).slice(1, -1);
    });
    servers = put(`${id}.servers.json`, JSON.parse(text));
    files.push(servers);
  }
  return {
    env,
    settings: put(`${id}.json`, { ...signs, ...limits({ ...base, held, tmp }) }),
    servers,
    clean: () => files.forEach((f) => rmSync(f, { recursive: true, force: true })),
  };
}
// What of the disk belongs to people and programs of their own, next to what Claude Code closes itself: the home folders and other disks.
const SYSTEM =
  /^(\..*|Applications|Library|System|bin|boot|cores|dev|etc|gnu|lib(32|64|x32)?|lost\+found|nix|opt|private|proc|run|sbin|snap|sys|tmp|usr|var|Users|home|root|Volumes|mnt|media|srv)$/;
const there = (list) => list.map(real).filter(existsSync),
  temporary = () => there(['/tmp', '/var/tmp', '/var/folders', '/run/user']), // also the files of other programs
  beside = () =>
    there([
      ...['/var/www', '/var/log', '/var/mail', '/var/spool', '/var/backups', '/usr/local/var', '/opt/homebrew/var'],
      ...namesIn(path.sep)
        .filter((n) => !SYSTEM.test(n))
        .map((n) => path.sep + n),
    ]),
  homes = () => there(HOMES.map((h) => path.dirname(h)).filter((d) => d !== path.sep)), // wherever it is, the others have theirs next to it
  byClaude = () => there(['/Users', '/home', '/root', '/Volumes', '/mnt', '/media', '/run/media', '/srv']); // closed by Claude Code itself
// The rules, the notes and the memory of the visitor stay outside, because they are part of another frame. Their files stay closed, and
// so do the temporary ones of other programs: the agent there reads what others wrote, and gets the numbers of this frame only.
// tmp: the folder for temporary files of this one session. Without it this is for a session that the person starts there by hand
const KEPT_OPEN = ['CLAUDE.md', ...['rules', 'skills', 'agents', 'commands', 'plugins', 'output-styles', 'workflows'].map((d) => `${d}/**`)]; // by Claude Code
function limits({ dir, steps, held, tmp }) {
  const own = both([process.env.CLAUDE_CONFIG_DIR || path.join(HOME, '.claude')]),
    out = own.flatMap((d) => [path.join(d, 'CLAUDE.md'), path.join(d, 'rules', '**')]);
  for (let up = [dir]; up.some((d) => path.dirname(d) !== d);) {
    up = both(up.map((d) => path.dirname(d)));
    for (const d of up)
      out.push(
        ...['CLAUDE.md', 'CLAUDE.local.md', 'AGENTS.md'].map((n) => path.join(d, n)),
        path.join(d, '.claude', 'CLAUDE.md'),
        path.join(d, '.claude', 'rules', '**'),
      );
  }
  const git = process.env.XDG_CONFIG_HOME || path.join(HOME, '.config'),
    tools = there([path.join(os.tmpdir(), 'xcrun_db')]); // where git and the compiler of Apple are, looked up once
  return {
    claudeMdExcludes: [...new Set(out.flatMap((p) => [p, p.replaceAll('\\', '/')]))],
    autoMemoryEnabled: false,
    disableAllHooks: true,
    permissions: {
      defaultMode: 'default',
      disableBypassPermissionsMode: 'disable',
      ask: ['Bash', 'PowerShell', 'WebFetch', 'WebSearch', 'mcp__*'],
      deny: own.flatMap((d) => KEPT_OPEN.map((n) => reads(path.join(d, n)))),
      blockReadsOutsideWorkingDirectories: true,
      blockWritesOutsideWorkingDirectories: true,
    },
    ...(fenced() && {
      sandbox: {
        enabled: true,
        failIfUnavailable: true,
        autoAllowBashIfSandboxed: true,
        allowUnsandboxedCommands: false,
        filesystem: {
          allowRead: [...programs(steps), ...(tmp ? [...both([dir]), tmp, ...tools] : [])],
          denyRead: [
            ...own.map((d) => path.join(d, 'shell-snapshots')),
            ...beside(),
            ...(tmp ? [...homes(), ...both([path.join(HOME, '.gitconfig'), path.join(git, 'git', 'config')]), ...temporary()] : []),
          ],
          ...(tmp && { denyWrite: there([`/tmp/claude-${process.getuid()}`]) }),
        },
        ...(held.length && { credentials: { envVars: held.map((name) => ({ name, mode: 'deny' })) } }),
      },
    }),
  };
}
// Programs can live in the home folder, a Node of nvm for example, in that of somebody else, as Homebrew does on Linux, or in a folder at
// the top of the disk. They stay readable, with what programs are made of next to them. The rest of such a folder stays closed: ~/.cargo,
// ~/.docker and others keep there what opens the accounts of the person. A program that lies somewhere else, or right in the home folder,
// is only itself: a frame can name any of them, and what is next to it can be anything.
const MADE_OF =
  /^(s?bin|shims|lib(32|64|exec)?|include|share|opt|Cellar|versions?|installs|plugins|tools|toolchains|candidates|platform|node-versions|conda-meta|pyvenv\.cfg)$/;
const WIDE = /^\/(Users|home|Volumes|mnt|srv)(\/[^/]+)?$|^(\/run)?\/media(\/[^/]+){0,2}$|^\/mnt\/\w\/Users(\/[^/]+)?$/; // homes, disks, and what holds them
export function programs(steps) {
  const out = new Set(),
    seen = new Set(),
    closed = [...HOMES, ...(fenced() ? [...byClaude(), ...beside(), ...homes()] : [])],
    wide = (d) => closed.includes(d) || WIDE.test(d) || HOMES.some((h) => path.dirname(h) === path.dirname(d)),
    hidden = (d) => d.slice(HOMES.find((h) => d.startsWith(h + path.sep))?.length || 0).includes(`${path.sep}.`); // ~/.fly has more than programs
  const open = (file) => {
    const dir = path.dirname(file),
      up = path.dirname(dir);
    if (seen.has(file) || !closed.some((d) => dir.startsWith(d + path.sep))) return;
    seen.add(file);
    const tree = /^(.*?[\\/]node_modules)[\\/]/.exec(file)?.[1]; // what npm, pnpm and bun install there
    if (tree) out.add(tree);
    if (/^(s?bin|shims|libexec)$/.test(path.basename(dir))) {
      out.add(dir);
      for (const n of wide(up) ? [] : namesIn(up))
        if (MADE_OF.test(n) && !(n === 'share' && path.basename(up) === '.local')) out.add(path.join(up, n)); // ~/.local/share is for data
      if (existsSync(path.join(up, 'pyvenv.cfg'))) for (const n of ['python3', 'python']) open(real(path.join(dir, n))); // one that another one was made with
    } else out.add(isOnPath(dir) && !wide(dir) && !hidden(dir) ? dir : file);
  };
  for (const name of new Set([
    ...steps.flatMap((s) => partsOf(s, true)).map((s) => programAt(s)[1].split(/\s/)[0]),
    'node',
    'npm',
    'python3',
    'git',
  ])) {
    const f = /^[\w.+-]+$/.test(name) && onPath(name);
    if (f) for (const p of [f, real(f)]) open(p);
  }
  return [...out];
}
const namesIn = (dir) => {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
};
// A file that did not come along, when the very same one is on this computer.
async function sameHere(s, folder, own) {
  if (!s.hash || (s.kind !== 'file' && s.kind !== 'folder')) return null;
  for (const p of [pathOf(s, folder, own), frames.known().get(s.hash.slice(0, 12))]) {
    const now = p && (await printOf(p));
    if (now && alike(now.hash, s.hash)) return p;
  }
  return null;
}
// What is different in the sources of one's own frame since that version.
async function changes(f, frame, h) {
  const out = [];
  for (const s of frame.sources)
    if ((s.kind === 'file' || s.kind === 'folder') && s.hash) {
      const p = pathOf(s, h.folder, true),
        now = p && (await printOf(p));
      if (!now) out.push(`${s.name} is gone`);
      else if (!alike(now.hash, s.hash)) out.push(`${s.name} has changed: ${much(s)} then, ${much({ ...now, name: s.name })} now`);
    }
  return out;
}
// Two programs that go on with one session write into the same file. Whoever can tell which sessions are open says so here:
// where(session) → "in the second tab of iTerm", or nothing. It is asked before any session is gone on with.
export const opened = { where: async () => '' };
export async function notOpen(session, more = '') {
  const at = session && (await opened.where(session));
  if (at) told(`"${session.title}" is open already, ${at}. Two at once would write into the same file: go on there, or close it first${more}`);
}
// What a session was started with, and the letters that were read in one, are not needed a month later. The servers it got can have a key
// in them, and what is left of those was left by a session that ended with its window.
function tidy() {
  const letters = (n) =>
    namesIn(path.join(FILE.start, n))
      .filter((x) => /^letter-\w+\.md$/.test(x))
      .map((x) => path.join(n, x));
  for (const p of namesIn(FILE.start).flatMap((n) => (n.endsWith('.json') ? [n] : letters(n))))
    try {
      if (statSync(path.join(FILE.start, p)).mtimeMs < Date.now() - (p.endsWith('.servers.json') ? 1 : 30) * 864e5) rmSync(path.join(FILE.start, p));
    } catch {
      /* another fiindz was faster */
    }
}
// Runs it in this terminal and remembers where the person was. → the exit code
export async function go(p, { remember = true, session } = {}) {
  if (p.how === 'resume' && !p.aside) await notOpen(p.session, '. --new starts another session in this frame');
  const run = p.visit ? { ...p, ...(await p.visit()) } : p,
    from = remember ? await here({ session }) : null,
    file = onPath(run.argv[0]);
  if (!file) told(`${run.argv[0]} is not installed here`);
  if (from) leaving(from);
  tidy();
  if (run.id || run.how === 'visit')
    frames.change(run.f.key, (e) => {
      // Codex says the ID of a session only when it has one, so there it is null
      const { id: session, kind: agent, cwd, version, from, mine } = run,
        visit = { session, agent, cwd, version, from, mine, at: new Date().toISOString() };
      e.visits = [...(e.visits || []), visit].slice(-60);
    });
  return { run, code: await exec(run.argv, run.cwd, file, run) };
}
// A session of the agent that writes to somebody with the tools of fiindz. The person is there, and says yes before anything goes.
// from: the session it goes on from, in a copy. In the frame of someone else a session has none of these tools, so that one is left out
export async function writes(words, { from, folder } = {}) {
  if (!onPath('claude')) told('Claude Code writes this, and it is not installed here');
  const s = from && !abroad(from) && from.agent !== 'codex' ? from : null,
    servers = path.join(FILE.start, 'fiindz.servers.json'),
    self = real(fileURLToPath(new URL('../../bin/fiindz.mjs', import.meta.url)));
  tidy();
  save(servers, { mcpServers: { fiindz: { type: 'stdio', command: process.execPath, args: [self, 'frame', 'mcp'], alwaysLoad: true } } }); // they are what this session is for, so it need not look for them
  return exec(AGENTS.claude.withTools({ ask: words, from: s?.id, servers, tools: ['frames', 'show_frame', 'inbox', 'send', 'feedback'] }), s?.cwd || folder || process.cwd());
}
// The answer of a session of its own, with nobody at the keyboard. Nothing of it is kept, and a session that it goes on from is not
// written into. → { ok, text, missing, denied }
export async function answer(p, signal) {
  const run = p.visit ? { ...p, ...(await p.visit()) } : p;
  const r = await quietly(
    [
      run.argv[0],
      '-p',
      '--output-format',
      'json',
      '--no-session-persistence',
      ...(p.how === 'resume' ? ['--fork-session'] : []),
      ...run.argv.slice(1),
    ],
    run.cwd,
    { signal, env: { FIINDZ_INSIDE: '1' }, alone: run.env, input: run.words },
  ).finally(() => run.clean?.());
  let d = null;
  try {
    d = JSON.parse(r.out);
  } catch {
    /* it ended before it could say anything */
  }
  return {
    ok: r.code === 0 && d?.is_error === false && !!d.result?.trim(),
    text: d?.result || r.err.trim().split('\n').pop() || '',
    missing: run.missing || [],
    denied: [
      ...new Set(
        (d?.permission_denials || []).map((x) => safeLine(x.tool_input?.command || x.tool_input?.file_path || x.tool_input?.url || x.tool_name, 120)),
      ),
    ].slice(0, 5),
  };
}
// env, clean: of a session in the frame of someone else
export function exec(argv, cwd, file = onPath(argv[0]), { env = around(), clean = () => {} } = {}) {
  const [cmd, args, more] = launch([...startable(file), ...argv.slice(1)]),
    quiet = () => {},
    gone = () => {
      clean();
      process.exit(1);
    };
  process.on('SIGINT', quiet).on('SIGHUP', gone).on('SIGTERM', gone); // Ctrl+C is for the agent. The others come when the window is closed
  return new Promise((done, no) =>
    spawn(cmd, args, { cwd, stdio: 'inherit', env, ...more })
      .on('error', no)
      .on('exit', (code) => done(code ?? 1)),
  ).finally(() => {
    process.off('SIGINT', quiet).off('SIGHUP', gone).off('SIGTERM', gone);
    clean();
  });
}
// How a session is gone on with. One in the frame of someone else has the limits that it began with, also a week later.
// → { argv, env, clean, name: which frame that is }
export async function goingOn(s, { alone, ...more } = {}) {
  const kind = s.agent || 'claude',
    there = abroad(s);
  if (!there) return { argv: AGENTS[kind].resume(s.id, more) };
  const { agent, effort } = there.frame.setup,
    how = (limits) => ({ argv: AGENTS[kind].resume(s.id, { ...more, effort: agent === 'Codex' ? null : effort, ...limits }) });
  return {
    name: there.name ? `the frame ${there.name}` : 'a frame that is not here any more',
    ...(await limited(kind, s.id, { ...there, alone }, how)),
  };
}
// → where one was before, and whether a session can be gone on with there
export function back() {
  const to = places().at(-1);
  if (!to) told('you have not been anywhere: "fiindz frame use NAME" goes into a frame');
  return {
    to,
    forget: () => edit(FILE.where, [], (l) => l.filter((x) => at(x) !== at(to) || x.at !== to.at)),
    goes: !!to.session && existsSync(to.session.file) && existsSync(to.folder),
  };
}
export const nowhere = () => !places().length;
export { compare, fenced, same, whyNotFenced };
