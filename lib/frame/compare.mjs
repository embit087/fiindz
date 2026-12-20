// Two frames side by side: two people ask the same and get two results. Which difference can be the reason, and which cannot?
//   [{ what, name, can: 'yes' | 'maybe' | 'no', note }], the likely ones first
import { fold } from './frames.mjs';
import { ASKS, git, programOf } from './setup.mjs';
import { partsOf, programAt, settings } from './shell.mjs';
import { alike, much } from './sources.mjs';

const key = (s) =>
    fold(s)
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim(),
  list = (l, n = 3) => (l.length > n ? `${l.slice(0, n).join(', ')} and ${l.length - n} more` : l.join(', '));
// The numbers in a text, whatever the thousands look like: 29,606.34 and 29.606,34 and 29606.34 are one.
export const numbers = (s) => [
  ...new Set(
    [
      ...String(s || '')
        .replace(/\b\d{4}-\d\d(-\d\d)?\b/g, ' ')
        .matchAll(/\d[\d.,'\u00a0\u202f]*\d|\d/g),
    ].map(([n]) => {
      const t = n.replace(/['\u00a0\u202f]/g, ''),
        end = /[.,](\d{1,2})$/.exec(t);
      return Number(`${(end ? t.slice(0, -end[0].length) : t).replace(/[.,]/g, '')}.${end ? end[1] : 0}`);
    }),
  ),
];
// Do two texts say the same result? What counts is the number each of them begins with: that both speak of 127 orders says nothing.
// Where one names the number of the other as well, to check it or to deny it, only a person can tell.
export function outcome(a, b) {
  const x = String(a || '').trim(),
    y = String(b || '').trim();
  if (!x || !y) return 'unknown';
  if (key(x) === key(y)) return 'same';
  const [m, n] = [x, y].map((t) => numbers(t).filter((v) => !Number.isInteger(v) || (v > 31 && !(v > 1900 && v < 2100)))),
    first = (l) => l.find((v) => !Number.isInteger(v)) ?? l[0]; // a day and a year are no result
  const is = (v, w) => v === w || (Number.isInteger(v) !== Number.isInteger(w) && Math.abs(v - w) < 1); // 29,606 for 29,606.34
  if (!m.length || !n.length) return 'unknown';
  if (is(first(m), first(n))) return 'same';
  return n.some((v) => is(v, first(m))) || m.some((v) => is(v, first(n))) ? 'unknown' : 'different';
}

// A command as its program, its options and its other words: node report.mjs, { --date: [paid] }, [orders.csv]. What is set for it counts as an
// option, however that is said: MONTH=11 node report.mjs, export MONTH=11 && node report.mjs. name: what a file is called in the other frame,
// because the same file can have two names
function callOf(step, name = (w) => w) {
  const c = step.replace(/(^|\s)\.\/(?=\w)/g, '$1'),
    bare = (w) => w.replace(/["']/g, ''),
    parts = partsOf(c),
    dirs = parts.filter((p) => /^(?:cd|pushd|Set-Location)\s/.test(p)),
    rest = parts.filter((p) => !dirs.includes(p) && !settings(p)),
    [given, call] = rest.length === 1 ? programAt(rest[0]) : [[], c],
    sets = [...parts, ...given].flatMap((p) => settings(p) || []).map((x) => [x.name, [name(bare(x.text.slice(x.name.length + 1)))]]),
    prog = programOf(c),
    itself = prog.split(' '),
    o = new Map([...dirs.map((d) => ['cd', [bare(d.replace(/^\S+\s+/, ''))]]), ...sets]),
    words = [];
  let last = null;
  for (const w of (call.match(/(?:"[^"]*"|'[^']*'|[^\s"'])+/g) || []).map(bare)) {
    const [, k, v] = /^(--?[^=\s-][^=\s]*)(?:=([\s\S]*))?$/.exec(w) || [];
    if (itself.includes(w)) itself.splice(itself.indexOf(w), 1);
    else if (k) o.set(k, [...(o.get(k) || []), v ? name(v) : '']);
    else if (last) o.get(last).splice(-1, 1, name(w));
    else words.push(name(w));
    last = k && v === undefined && o.has(k) ? k : null;
  }
  const shown = rest.length === 1 ? partsOf(rest[0], true).map((p) => (ASKS.test(p) ? p.split(/\s/)[0] : programOf(p))) : [step];
  return { step, prog, shown: shown.join(' | '), o, words, all: JSON.stringify([prog, [...o].sort(([x], [y]) => (x < y ? -1 : 1)), words]) };
}
// What is different in two calls of one program
function callsApart(x, y) {
  const said = (l) => (l ? l.join(' ') || 'given' : 'not given'),
    pairs = [...new Set([...x.o.keys(), ...y.o.keys()])].map((k) => [`${k} `, said(x.o.get(k)), said(y.o.get(k))]),
    other =
      x.words.length === y.words.length
        ? x.words.map((w, i) => ['', w, y.words[i]])
        : [['', x.words.join(' ') || 'nothing', y.words.join(' ') || 'nothing']];
  return [...pairs, ...other].filter(([, v, w]) => v !== w).map(([k, v, w]) => `${k}${v} / ${w}`);
}

// a, b: { frame, who, folder, data(source) }. who: 'yours' or the name of the owner
export async function between(a, b) {
  const rows = [],
    add = (what, name, can, note) => rows.push({ what, name, can, note }),
    [A, B] = [a.frame, b.frame],
    one = (x) => (x.who === 'yours' ? 'yours' : `${x.who}'s`);

  const left = [...B.sources],
    names = []; // [what it is called in b, what it is called in a]
  for (const s of A.sources) {
    const i =
        [
          (t) => t.kind === s.kind && s.hash && alike(s.hash, t.hash),
          (t) => t.kind === s.kind && t.name === s.name,
          (t) => t.kind === s.kind && t.name.split('/').pop() === s.name.split('/').pop(),
        ]
          .map((f) => left.findIndex(f))
          .find((n) => n >= 0) ?? -1,
      t = i < 0 ? null : left.splice(i, 1)[0],
      what = s.kind === 'link' || s.kind === 'server' ? s.kind : 'data';
    if (t && t.name !== s.name) names.push([t.name, s.name]);
    if (!t) add(what, s.name, 'yes', `only in ${one(a)}`);
    else if (s.hash && alike(s.hash, t.hash)) add(what, s.name, 'no', `the same${s.name === t.name ? '' : `, as ${t.name} in ${one(b)}`}`);
    else if (what === 'link') add(what, s.name, 'maybe', 'the same address, but it can say something else on another day');
    else if (what === 'server') add(what, s.name, 'maybe', 'the same name; what it answers depends on who asks, and when');
    else if (!s.hash || !t.hash) add(what, s.name, 'maybe', 'one of them was too big for a fingerprint');
    else add(what, s.name, 'yes', `${much(s)} in ${one(a)}, ${much(t)} in ${one(b)}${apart(a, s, b, t, one)}`);
  }
  for (const t of left) add(t.kind === 'link' || t.kind === 'server' ? t.kind : 'data', t.name, 'yes', `only in ${one(b)}`);
  for (const [x, y] of [
    [a, b],
    [b, a],
  ])
    if (x.frame.unnamed) add('data', `${x.frame.unnamed} not named`, 'maybe', `in ${one(x)}: ask what they are`);

  const said = new Set(B.decided.map(key));
  for (const d of A.decided)
    if (said.delete(key(d))) add('definition', d, 'no', 'in both');
    else add('definition', d, 'yes', `only in ${one(a)}`);
  for (const d of B.decided) if (said.has(key(d))) add('definition', d, 'yes', `only in ${one(b)}`);

  // the very same call first, then one of the same program
  const there = B.steps.map((c) =>
      callOf(c, (w) => names.find(([n]) => w === n || w.startsWith(`${n}/`))?.reduce((from, to) => to + w.slice(from.length)) ?? w),
    ),
    mine = A.steps.map((c) => callOf(c)),
    pairs = new Map();
  for (const k of ['all', 'prog'])
    for (const x of mine) {
      const i = pairs.has(x) ? -1 : there.findIndex((y) => y[k] === x[k]);
      if (i >= 0) pairs.set(x, there.splice(i, 1)[0]);
    }
  for (const x of mine) {
    const y = pairs.get(x),
      not = y && callsApart(x, y);
    if (!y) add('step', x.step, 'yes', `only in ${one(a)}`);
    else add('step', x.shown, not.length ? 'yes' : 'no', not.join(', ') || 'called the same way');
  }
  for (const y of there) add('step', y.step, 'yes', `only in ${one(b)}`);

  const c = A.setup.code,
    d = B.setup.code,
    short = (x) => x?.commit?.slice(0, 8) || 'no version';
  if (c || d) {
    if (!c || !d || (c.repo || c.folder) !== (d.repo || d.folder))
      add('code', c?.repo || c?.folder || 'no code', 'yes', `${d?.repo || d?.folder || 'no code'} in ${one(b)}`);
    else if (c.commit === d.commit) add('code', `${c.repo || c.folder} at ${short(c)}`, 'no', 'the same version');
    else {
      let files = null;
      for (const f of [a.folder, b.folder, process.cwd()])
        if (files === null && f && c.commit && d.commit) {
          const t = await git(f, 'diff-tree', '-r', '--name-only', '--ignore-submodules=all', c.commit, d.commit, '--');
          if (t !== null) files = t.split('\n').filter(Boolean);
        }
      const ran = [...A.steps, ...B.steps].join(' '),
        hit = files?.filter((f) => ran.includes(f) || ran.includes(f.split('/').pop()));
      add(
        'code',
        `${c.repo || c.folder} at ${short(c)}`,
        !files || hit.length ? 'yes' : 'maybe',
        `${short(d)} in ${one(b)}: ${!files ? 'both versions are not here, so there is no telling what is different' : hit.length ? `${list(hit)} ${hit.length > 1 ? 'are' : 'is'} different` : files.length ? `${files.length} file${files.length > 1 ? 's' : ''} different, none of those that ran` : 'no file is different'}`,
      );
    }
    for (const [x, y] of [
      [c, a],
      [d, b],
    ])
      if (x?.dirty) add('code', `${x.dirty} changed file${x.dirty > 1 ? 's' : ''}`, 'maybe', `not committed in ${one(y)}`);
  }
  const rules = [...B.setup.rules];
  for (const r of A.setup.rules) {
    const i = rules.findIndex((x) => x.path === r.path),
      x = i < 0 ? null : rules.splice(i, 1)[0];
    if (!x) add('rule', r.path, 'yes', `only in ${one(a)}`);
    else if (alike(r.hash, x.hash)) add('rule', r.path, 'no', 'the same');
    else add('rule', r.path, 'yes', 'the two say something else');
  }
  for (const x of rules) add('rule', x.path, 'yes', `only in ${one(b)}`);
  for (const s of A.setup.skills) if (!B.setup.skills.some((x) => x.name === s.name)) add('skill', s.name, 'maybe', `only in ${one(a)}`);
  for (const s of B.setup.skills) if (!A.setup.skills.some((x) => x.name === s.name)) add('skill', s.name, 'maybe', `only in ${one(b)}`);
  const agent = (s) => [s.agent, s.model, s.effort && `effort ${s.effort}`].filter(Boolean).join(', ');
  add(
    'agent',
    agent(A.setup),
    agent(A.setup) === agent(B.setup) ? 'no' : 'maybe',
    agent(A.setup) === agent(B.setup) ? 'the same' : `${agent(B.setup)} in ${one(b)}. Rarely the reason when a program does the counting`,
  );

  const order = ['yes', 'maybe', 'no'],
    kinds = ['data', 'definition', 'step', 'code', 'rule', 'link', 'server', 'skill', 'agent'];
  return {
    rows: rows.sort((x, y) => order.indexOf(x.can) - order.indexOf(y.can) || kinds.indexOf(x.what) - kinds.indexOf(y.what)),
    results: outcome(A.result, B.result),
  };
}
// How far two tables are apart, when both are here to look at.
function apart(a, s, b, t, one) {
  const [x, y] = [a.data?.(s), b.data?.(t)].map((d) =>
    d?.length === 1 ? Buffer.from(d[0].bytes).toString('utf8').split(/\r?\n/).filter(Boolean) : null,
  );
  if (!x || !y || x.some((l) => l.includes('\0'))) return '';
  const [p, q] = [new Set(x), new Set(y)],
    only = (m, n, who) => {
      const k = [...m].filter((l) => !n.has(l)).length;
      return k && `${k} only in ${one(who)}`;
    };
  return `: ${[only(p, q, a), only(q, p, b)].filter(Boolean).join(', ') || 'every row of one is in the other'}`;
}
