// The frames on this computer. Each has a folder with every version of it, as the file that others would get; the data behind
// it, kept by fingerprint, so that an older version can be had again as it was; and here.json, with what stays here: where its
// sessions, its folder and its files are, who it came from and who has it. removed.json says what is not wanted here any more.
import { copyFileSync, existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { read, tooMuch, WHO, write } from './pack.mjs';
import { ALL, digest, filesIn, ONE, print } from './sources.mjs';
import { alone, edit, load, save } from './text.mjs';

const OLD = 10, // versions of a frame of someone else
  KEY = /^(?:[a-z][a-z0-9-]{1,23}\.)?[0-9a-f]{16}$/;
export const printed = (text) => digest(text).slice(0, 32);
export const fold = (s) =>
  String(s || '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();
export const slug = (title, n = 50) =>
  String(title || '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .slice(0, n)
    .replace(/^-+|-+$/g, '') || 'frame';
// The same frame but for the number and the day of the version.
const same = (a, b) =>
  [a, b].map((p) => write({ ...p, version: 0, made: 'x', sources: p.sources.map(({ data, ...s }) => s) })).reduce((x, y) => x === y);

export class Frames {
  constructor(dir) {
    this.dir = dir;
  }
  at(key, ...p) {
    if (!KEY.test(key)) throw new Error('this is not the name of a frame');
    return path.join(this.dir, key, ...p);
  }
  here(key) {
    return load(this.at(key, 'here.json'), null);
  }
  keep(key, here) {
    save(this.at(key, 'here.json'), JSON.stringify(here, null, 1));
    return here;
  }
  // While nobody else changes a frame here: a person in a terminal and Claude can each make a version of the same one.
  alone(f) {
    return alone(this.dir, f);
  }
  change(key, f) {
    return this.alone(() => {
      const h = this.here(key);
      if (h) {
        f(h);
        this.keep(key, h);
      }
      return h;
    });
  }

  // Newest first. name is what one types: monthly-revenue, and ada/monthly-revenue for that of someone else.
  list() {
    const all = (existsSync(this.dir) ? readdirSync(this.dir) : [])
        .filter((k) => KEY.test(k))
        .map((key) => ({ key, ...this.here(key) }))
        .filter((f) => f.latest),
      taken = new Map();
    for (const f of all) {
      f.name = `${f.owner ? `${f.owner}/` : ''}${slug(f.title)}`;
      taken.set(f.name, (taken.get(f.name) || 0) + 1);
    }
    for (const f of all) {
      if (taken.get(f.name) > 1) f.name += `-${f.id.slice(0, 4)}`;
      f.at = f.versions[f.latest]?.at;
    }
    return all.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  }
  // → { frame, here: what stays on this computer about that version, entry, print: what the text is, because a file or a link brings its
  // own number, and the same one can come again with another text }
  get(key, version) {
    const entry = this.here(key);
    if (!entry) throw new Error('that frame is not here');
    const v = version || entry.latest,
      file = this.at(key, `${+v}.md`);
    if (!entry.versions[v] || !existsSync(file)) throw new Error(`there is no version ${v}: ${Object.keys(entry.versions).join(', ')}`);
    const text = readFileSync(file, 'utf8');
    return {
      key,
      file,
      entry,
      version: +v,
      print: printed(text),
      frame: { ...read(text), id: entry.id, owner: entry.owner, version: +v },
      here: entry.versions[v],
    };
  }
  // A new version, or the one there is when nothing is different. about: what stays here.
  put(frame, about, how = {}) {
    if (how.owner && !WHO.test(how.owner)) throw new Error('that is no name');
    const much = !how.owner && !how.text && tooMuch(frame);
    if (much) throw new Error(`${much}. Leave something out, or make a second frame`);
    if (!how.owner) this.holdAll(frame);
    return this.alone(() => this.keepVersion(frame, about, how));
  }
  keepVersion(frame, about, { owner = null, version = null, text = null, more = {} }) {
    const key = owner ? `${owner}.${frame.id}` : frame.id,
      entry = this.here(key) || { id: frame.id, owner, latest: 0, versions: {}, visits: [] },
      was = entry.latest ? this.get(key) : null;
    const v = version ?? (was && same(was.frame, { ...frame, owner }) ? entry.latest : entry.latest + 1),
      made = about.at || entry.versions[v]?.at || new Date().toISOString(); // the same version again is as old as it was, and the same people have it
    text ||= write({
      ...frame,
      owner,
      version: v,
      made: v === entry.latest && was ? was.frame.made : made.slice(0, 10),
      sources: frame.sources.map(({ data, ...s }) => s),
    });
    save(this.at(key, `${v}.md`), text);
    Object.assign(entry, more, {
      ...(v >= entry.latest && {
        title: frame.title,
        purpose: frame.purpose,
        words: [...frame.decided, ...frame.sources.map((s) => s.name), frame.result].join('\n').slice(0, 4000),
        latest: v,
      }),
      versions: { ...entry.versions, [v]: { ...entry.versions[v], ...about, at: made, print: printed(text) } },
    });
    const been = new Set((entry.visits || []).map((x) => x.version)),
      gone = owner
        ? Object.keys(entry.versions)
            .map(Number)
            .sort((a, b) => b - a)
            .slice(OLD)
            .filter((n) => n !== v && !been.has(n))
        : [];
    for (const n of gone) {
      delete entry.versions[n];
      delete entry.seen?.[n];
    }
    this.keep(key, entry);
    for (const n of gone) rmSync(this.at(key, `${n}.md`), { force: true });
    return { key, version: v, isNew: v !== was?.version };
  }
  isSame(key, version, frame) {
    const was = this.get(key, version).frame;
    return same(was, { ...frame, owner: was.owner });
  }
  // The number n belongs to another text, which a second computer of the same person has shared. What was made here goes up by one, so that
  // no number ever stands for two texts.
  makeRoom(key, n) {
    this.change(key, (e) => {
      const up = (v) => (+v >= n ? +v + 1 : +v),
        some = Object.keys(e.versions)
          .map(Number)
          .filter((v) => v >= n);
      for (const v of some.sort((a, b) => b - a)) copyFileSync(this.at(key, `${v}.md`), this.at(key, `${v + 1}.md`));
      Object.assign(e, {
        latest: up(e.latest),
        versions: Object.fromEntries(Object.entries(e.versions).map(([v, x]) => [up(v), x])),
        visits: (e.visits || []).map((x) => ({ ...x, version: up(x.version) })),
      });
    });
  }
  // The bytes of its sources as they are now, under their fingerprint. This can take a while, so it comes before `alone`.
  holdAll(frame) {
    for (const s of frame.sources) if (s.path) this.hold(frame.id, s);
  }
  hold(key, s) {
    const files = s.kind === 'folder' ? filesIn(s.path) : s.kind === 'file' ? [{ rel: '', path: s.path }] : null;
    if (!files || !s.hash || s.size > ALL || existsSync(this.at(key, 'data', `${s.hash}.json`))) return;
    const list = [];
    for (const f of files) {
      let b;
      try {
        b = readFileSync(f.path);
      } catch {
        return;
      }
      if (b.length > ONE) return;
      const own = digest(b);
      if (!existsSync(this.at(key, 'data', own))) save(this.at(key, 'data', own), b);
      list.push({ rel: f.rel, file: own });
    }
    if (s.kind === 'file' && print(readFileSync(this.at(key, 'data', list[0].file)), s.path).hash !== s.hash) return; // it changed while it was read
    save(this.at(key, 'data', `${s.hash}.json`), list);
  }
  // → [{ rel, bytes }] of a source as it was then, or null
  data(key, s) {
    if (s.data?.length) return s.data;
    const list = s.hash && load(this.at(key, 'data', `${s.hash}.json`), null);
    try {
      return list && list.map((f) => ({ rel: f.rel, bytes: readFileSync(this.at(key, 'data', path.basename(f.file))) }));
    } catch {
      return null;
    }
  }
  // The file for others: with the data of the sources that go along.
  pack(key, version, owner) {
    const { frame } = this.get(key, version);
    return write({
      ...frame,
      owner: owner || frame.owner,
      sources: frame.sources.map((s) => (s.carried ? { ...s, data: this.data(key, s) || [] } : s)),
    });
  }
  // How many bytes there are here of somebody else.
  sizeOf(owner) {
    let n = 0;
    for (const key of existsSync(this.dir) ? readdirSync(this.dir) : [])
      if (KEY.test(key) && key.startsWith(`${owner}.`)) for (const f of readdirSync(this.at(key))) n += statSync(this.at(key, f)).size;
    return n;
  }
  // What was removed here stays away, until there is a newer version or somebody asks for it: the highest version that was here, by key.
  // The server is not told, so another computer of the same person keeps it.
  removed() {
    return { ...load(path.join(this.dir, 'removed.json'), {}) };
  }
  drop(key) {
    this.alone(() => {
      const n = this.here(key)?.latest || 0;
      edit(path.join(this.dir, 'removed.json'), {}, (all) => {
        if (n > (all[key] || 0)) all[key] = n;
      });
      rmSync(this.at(key), { recursive: true, force: true, maxRetries: 5 });
    });
  }
  // Every fingerprint that is known to be in a file here. → Map of its first 12 letters to the path
  known() {
    const out = new Map();
    for (const f of this.list())
      if (!f.owner) for (const v of Object.values(f.versions)) for (const [p, h] of v.files || []) if (existsSync(p)) out.set(h.slice(0, 12), p);
    return out;
  }
}

// ───────────────────────── finding one ─────────────────────────

const SMALL = new Set(
  'a an the of for in on to and or is are was what which how do does did my our your we i it its with from by as at be me that this these those show give use frame frames one ones s'.split(
    ' ',
  ),
);
const words = (s) =>
  fold(s)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w && !SMALL.has(w))
    .flatMap((w) =>
      /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7a3]/.test(w) && w.length > 2 ? Array.from({ length: w.length - 1 }, (_, i) => w.slice(i, i + 2)) : [w],
    );
const close = (a, b) => {
  if (a === b) return 1;
  const n = Math.min(a.length, b.length);
  if (n < 4) return 0;
  let i = 0;
  while (i < n && a[i] === b[i]) i++;
  return i >= Math.max(4, Math.max(a.length, b.length) - 3) ? 0.8 : 0;
}; // month, monthly, months
// By its name, else by what it is for, in plain words. → { one } when it is clear, else { some: the best first }, and rows with how
// well each fits: 1 when every word is in it somewhere, 3 when they are in its title or what it is for. people: names that are known.
// Who names a person means one of theirs and never another one, "mine" is one of your own.
export function find(list, what, { people = [], me = null } = {}) {
  const t = String(what || '').trim(),
    low = fold(t),
    exact = list.filter((f) => f.name === t.toLowerCase() || f.key === low || (low.length >= 4 && f.id.startsWith(low) && /^[0-9a-f]+$/.test(low)));
  if (exact.length === 1) return { one: exact[0], some: exact, rows: [{ f: exact[0], n: 3 }] };
  const said = [...new Set(words(t))],
    whom = [...new Set([...people, ...list.map((f) => f.owner), me])]
      .filter((n) => n && words(n).every((w) => said.includes(w)))
      .filter((n, _, all) => !all.some((m) => m !== n && words(m).length > words(n).length && words(n).every((w) => words(m).includes(w)))),
    named = new Set(whom.flatMap(words)),
    own_ = /\b(my|mine)\b/.test(low),
    ask = said.filter((w) => !named.has(w) && w !== 'mine');
  if (whom.length || own_) list = list.filter((f) => (f.owner ? whom.includes(f.owner) : own_ || whom.includes(me)));
  if (!ask.length) {
    const rows = said.length || own_ ? list.map((f) => ({ f, n: 1 })) : [];
    return { one: rows.length === 1 ? rows[0].f : undefined, some: rows.map((r) => r.f), rows, who: whom, among: list };
  }
  const near = (w, text) => Math.max(0, ...text.map((x) => close(w, x))),
    rows = list
      .map((f) => {
        const [title, purpose, rest] = [f.title, f.purpose, f.words].map(words);
        return { f, n: ask.reduce((n, w) => n + Math.max(3 * near(w, title), 3 * near(w, purpose), near(w, rest)), 0) / ask.length };
      })
      .filter((r) => r.n >= 0.6)
      .sort((a, b) => b.n - a.n);
  return {
    one: rows.length && rows[0].n >= 1 && rows[0].n >= 1.5 * (rows[1]?.n || 0) ? rows[0].f : undefined,
    some: rows.map((r) => r.f),
    rows,
    who: whom,
    among: list,
  };
}
