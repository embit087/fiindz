// The inbox: what goes back and forth between two people and their agents, as conversations. The panel shows it as a list, a page says all
// of one, and whoever is told that something new is there is told once.
import { KINDS } from './account.mjs';
import { offered } from './data.mjs';
import { useBlocks, WORKED } from './feedback.mjs';
import { edit, load, safeLine } from './text.mjs';
import { date } from './words.mjs';

const EVERY = 30000, // ms: how often a terminal that waits asks the server
  EARLIER = 20; // letters of a conversation on its page
export const isNew = (l) => l.to === undefined && !l.seen && !l.shown; // shown: it was on the page in the panel. An agent still asks before it reads it
export const withWhom = (l) => l.to ?? l.from;

// What it answers, and what that one answered, up to the first. Two letters of somebody can name each other.
export function rootOf(l, letters) {
  const been = [];
  for (let x = l; ; ) {
    been.push(x);
    const before = x.re && letters.find((y) => y.id === x.re && withWhom(y) === withWhom(l)),
      ring = before ? been.findIndex((y) => y.id === before.id) : -1;
    if (!before) return x;
    if (ring >= 0) return been.slice(ring).reduce((a, b) => (b.id < a.id ? b : a)); // the same one, from wherever it is asked
    x = before;
  }
}
// → [{ root, last, letters: the oldest first, fresh: how many are new }], the newest conversation first
export function talks(letters) {
  const all = new Map();
  for (const l of letters) {
    const root = rootOf(l, letters);
    if (!all.has(root.id)) all.set(root.id, { root, letters: [] });
    all.get(root.id).letters.push(l);
  }
  const at = (l) => String(l.at || '');
  return [...all.values()]
    .map((t) => {
      t.letters.sort((a, b) => at(a).localeCompare(at(b)));
      return { ...t, last: t.letters.at(-1), fresh: t.letters.filter(isNew).length };
    })
    .sort((a, b) => at(b.last).localeCompare(at(a.last)));
}
export const talkOf = (l, letters) => talks(letters).find((t) => t.letters.some((x) => x.id === l.id)); // the inbox can have been read again meanwhile

// Of somebody's own server they said "the server of ada", and Ada reads "your server"
const about = (l) => (l.use?.about.kind === 'server' && l.to === undefined ? 'your server' : l.use?.about.name || l.frame?.title || '');
// What it says, in a line
export const inShort = (l) => safeLine(l.use ? `${WORKED[l.use.worked]}. ${l.use.said}` : l.text, 200);
// → { title: who does what, folder: about what, now }
export function headOf(t, more = '') {
  const { root, last, letters, fresh } = t,
    who = withWhom(last),
    topic = about(root) || about(last),
    mine = last.to !== undefined,
    waits = mine && last.re === null && root.kind !== 'note' && root.kind !== 'result';
  return {
    title: mine && letters.length === 1 ? `you to ${who}` : who,
    folder: safeLine([root.kind === 'feedback' ? 'feedback' : KINDS[root.kind], topic && (root.kind === 'feedback' ? `on ${topic}` : `about ${topic}`)].filter(Boolean).join(' '), 200),
    now: safeLine([fresh ? 'new' : waits ? 'not answered yet' : mine ? 'you answered' : more, inShort(last)].filter(Boolean).join(' · '), 260),
  };
}
const by = (l) => (l.by !== 'agent' ? '' : l.alone ? 'their agent, by itself' : 'their agent'),
  byYou = (l) => (l.by !== 'agent' ? '' : l.alone ? 'your agent, by itself' : 'your agent');
// The whole conversation, the newest first. note: what is said about the newest
export function talkBlocks(t, note = '') {
  const said = (l) => (l.use ? useBlocks({ ...l.use, about: { ...l.use.about, name: about(l) } }) : [{ title: '', lines: [l.text] }]),
    head = (l) => [l.to === undefined ? `${l.from} ${KINDS[l.kind]}` : l.kind === 'feedback' ? 'you give feedback' : 'you', `${date(l.at)} ago`, l.to === undefined ? by(l) : byYou(l), l.frame && !l.use && `about ${l.frame.title}, version ${l.frame.version}`].filter(Boolean).join(', '),
    list = [...t.letters].reverse(),
    blocks = list.slice(0, EARLIER).flatMap((l, i) => [{ title: '', lines: [head(l)], kind: 'head', ink: isNew(l) ? 'start' : 'faint' }, ...said(l), ...(i || !note ? [] : [{ title: '', lines: [note], ink: 'start' }])]);
  if (list.length > EARLIER) blocks.push({ title: '', lines: [`and ${list.length - EARLIER} before these`], ink: 'faint' });
  return blocks;
}

// ───────────────────────── what it can be about ─────────────────────────

// What the person was given by others. → [{ kind, name, owner, words: how it can be called, frame }]
export async function givenTo(account, frames) {
  const data = await offered(account).catch(() => Object.assign([], { keys: [] })),
    of = (x) => ({ kind: x.url ? 'address' : 'file', name: x.name, owner: x.owner, words: [x.name, x.id, x.url || '', x.get || '', `${x.owner}/${x.name}`] }),
    { owner } = (await account.ask('GET', '/v1/data').catch(() => null)) || {}; // it says who runs it, also when nothing is open
  return [
    ...frames
      .list()
      .filter((f) => f.owner && f.owner !== 'someone')
      .map((f) => ({ kind: 'frame', name: f.title, owner: f.owner, words: [f.name, f.key, f.title, `${f.owner}/${f.name}`], frame: f })),
    ...data.map(of),
    ...(owner && owner !== account.name && account.person(owner) ? [{ kind: 'server', name: `the server of ${owner}`, owner, words: ['server', `${owner}/server`, `the server of ${owner}`] }] : []),
  ];
}
// → those that are meant: by one of their names, or else by a part of it
export function meant(given, text) {
  const t = String(text || '').trim().toLowerCase(),
    names = (x) => x.words.filter(Boolean).map((w) => w.toLowerCase()),
    whole = given.filter((x) => names(x).includes(t));
  return !t ? given : whole.length ? whole : given.filter((x) => names(x).some((w) => w.includes(t) || (x.kind === 'address' && w.length > 8 && t.startsWith(w.replace(/\*$/, '')))));
}

// ───────────────────────── somebody is told ─────────────────────────

// Who tells (the panel, a terminal, the tab of the server) says each letter once, also after it was started again, and also when two of
// them run.
// → [{ id, from, title, text }]
export function untold(FILE, account, teller) {
  const { letters } = account.me ? account.inbox : { letters: [] },
    ids = letters.filter((l) => l.to === undefined).map((l) => l.id);
  let was = load(FILE.told, {})[teller];
  if (was?.length === ids.length && was.every((id) => ids.includes(id))) return [];
  edit(FILE.told, {}, (all) => {
    was = all[teller] || [];
    all[teller] = ids;
  });
  return letters
    .filter((l) => isNew(l) && !was.includes(l.id))
    .map((l) => ({ id: l.id, from: l.from, title: `${l.from} ${KINDS[l.kind]}`, about: about(l) || about(rootOf(l, letters)), text: inShort(l) }));
}
// Asks the server whether something waits, and fetches it only then. → as above
export async function look(FILE, account, teller) {
  account.load();
  if (!account.me) return [];
  if (await account.waits().catch(() => false)) await account.news({ quiet: true }).catch(() => {});
  return untold(FILE, account, teller);
}
// Stays, and says what comes
export async function watch(FILE, account, teller, tell, { every = EVERY, signal } = {}) {
  while (!signal?.aborted) {
    for (const l of await look(FILE, account, teller)) tell(l);
    await new Promise((r) => {
      const t = setTimeout(done, every);
      function done() {
        clearTimeout(t);
        signal?.removeEventListener('abort', done);
        r();
      }
      signal?.addEventListener('abort', done);
    });
  }
}
