// Making a frame of sessions. Every word that could go into it is a row to look at, and marked from the start is only what the
// model is sure about: the title, the recap, the commands and the names of files are asked about like the lines a person typed.
import path from 'node:path';
import { AGENTS, knew } from './agents.mjs';
import { fold, printed } from './frames.mjs';
import { tidy } from './pack.mjs';
import { programOf, setupOf, stepSaid } from './setup.mjs';
import { sortLines } from './sort.mjs';
import { linkOf, localOnly, much, nameOf, ONE, printOf, SECRET } from './sources.mjs';
import { clean, look, real, tidied, tilde, untilde } from './text.mjs';

const can = (x) => (x.kind === 'file' || x.kind === 'folder') && x.size > 0 && x.size <= ONE; // its data can go along
// Two sentences about the same thing: one has no word that the other does not have, apart from the little ones and one or two. "Tax is included"
// and "tax is not included" are such a pair, and then the later one holds. "Refunds are counted" and "refunds of a marketplace are counted
// the month after" are none.
const LITTLE = new Set(
    'a an the is are was were be do does don doesn t to of in on at by for from with and or not no never but it its that this all always only'.split(
      ' ',
    ),
  ),
  big = (s) =>
    new Set(
      fold(s)
        .split(/[^\p{L}\p{N}]+/u)
        .filter((w) => w && !LITTLE.has(w)),
    );
export const sameMatter = (a, b) => {
  const [x, y] = [big(a), big(b)].sort((p, q) => p.size - q.size);
  return x.size > 1 && y.size - x.size <= Math.min(2, x.size - 1) && [...x].every((w) => y.has(w));
};
const short = (s, n = 70) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

// A source by its name, the last part of it, or the file itself; 'all' is every one of them.
export const meant = (s, w) =>
  w === 'all' ||
  s.name === w ||
  s.name === nameOf(path.resolve(untilde(w))) ||
  s.name.split('/').pop() === w ||
  w.startsWith(`${s.name} `) ||
  (!!s.path && s.path === real(path.resolve(untilde(w))));
// picked: sessions, the first one is the main one. said: what the person (or their agent, for them) says is in it:
// { title, purpose, result, prompt, decided: [], steps: [], from: [names of files, folders, links], along: [those whose data goes along],
//   not: [parts of what is to be left out], whole: what is said is all there is, so it takes the place of the version before }
// was: the frame that gets a new version, here: what this computer knows about that one (aboutOf). Without a session (picked is empty)
// the new version is the one before and what is said.
// → { rows, setup, sources, problem, stay: what their agent names although the person has taken it out, ... }
export async function draft(picked, topic, { config, said = {}, was = null, here = null, listed = [] }) {
  const { purpose = '', title = '', along = [], from = [], not = [], whole = false } = said,
    before = { decided: whole && said.decided?.length ? [] : was?.decided || [], steps: whole && said.steps?.length ? [] : was?.steps || [] };
  const { out = [], instead = [] } = here || {},
    main = picked[0] || { title: was.title, recap: '', lines: [], cwd: here.folder },
    isOut = (field, text) => out.includes(markOf(field, text)),
    k = picked.length ? await knew(main) : { full: [], last: '' },
    of = picked.length
      ? await setupOf(main, k, AGENTS[main.agent].name)
      : { setup: was.setup, sources: [], hidden: was.unnamed, steps: [], checks: [] },
    { setup } = of,
    rows = [],
    lines = [],
    stay = [];
  let problem = '',
    rest = [];
  for (const s of picked.slice(1)) {
    const more = await setupOf(s, await knew(s), AGENTS[s.agent].name);
    of.hidden += more.hidden;
    for (const x of more.sources) if (!of.sources.some((y) => y.name === x.name)) of.sources.push(x);
    for (const c of more.steps) if (!of.steps.includes(c)) of.steps.unshift(c);
  }
  // What is in the list of data of this project and did not come up in the session is offered, and only that
  const base = setup.code?.root,
    offers = listed
      .filter((x) => x.there && !of.sources.some((y) => y.name === x.name || (x.path && y.path === x.path)))
      .map(({ kind, name, path: p, hash = null, size = 0, rows: n = null }) => {
        const inside = base && p?.startsWith(base + path.sep);
        return { kind, name: inside ? path.relative(base, p).replaceAll('\\', '/') : name, path: p, where: inside ? 'code' : 'own', hash, size, rows: n, n: 0 };
      });
  for (const w of [...along, ...from])
    if (w !== 'all' && !of.sources.some((x) => meant(x, w))) {
      const i = offers.findIndex((x) => meant(x, w));
      if (i >= 0) {
        of.sources.push(...offers.splice(i, 1));
        continue;
      }
      // named by the person, although the session did not show it
      const link = /^https?:\/\//i.test(w) && linkOf(w);
      if (link) {
        of.sources.push({ kind: 'link', name: link, where: 'own', hash: null, size: 0, rows: null, n: 1 });
        continue;
      }
      const p = real(path.resolve(untilde(w))),
        now = await printOf(p);
      if (!now || SECRET.test(p))
        throw new Error(
          now
            ? `${tilde(p)} looks like something that opens an account, so it goes nowhere`
            : `there is no "${w}" among what the session used: ${of.sources.map((x) => x.name).join(', ') || 'nothing is named'}`,
        );
      of.sources.push({ kind: now.kind, name: nameOf(p), path: p, where: 'own', hash: now.hash, size: now.size, rows: now.rows, n: 1 });
    }
  // What was put into the version before by hand is in this one too, although the session does not show it. A file that is not there any more
  // is the one that was kept then
  const stayed = new Set();
  for (const { carried, data, ...x } of whole && from.length ? [] : was?.sources || []) {
    if (of.sources.some((y) => y.name === x.name)) continue;
    const p = x.kind === 'file' || x.kind === 'folder' ? real(path.resolve(setup.code?.root || main.cwd, untilde(x.name))) : null,
      now = p && (await printOf(p)),
      s = now?.kind === x.kind ? { ...x, path: p, hash: now.hash, size: now.size, rows: now.rows } : x;
    stayed.add(s);
    of.sources.push(s);
  }
  let cwd = main.cwd;
  const told = [];
  for (const s of said.steps || []) {
    const r = stepSaid(s, { cwd, root: setup.code?.root || main.cwd, sources: of.sources });
    cwd = r.cwd;
    if (whole && isOut('step', r.step)) stay.push({ field: 'step', text: r.step });
    else if (r.step && !told.includes(r.step)) told.push(r.step);
  }
  const recap = main.recap || clean(k.last).slice(0, 600),
    asked = [main.title, recap, ...of.sources.map((x) => `${x.kind} ${x.name}`), ...of.steps, ...setup.skills.map((x) => `skill ${x.name}`)];
  for (const s of picked) {
    const r = await sortLines([...s.lines, ...(s === main ? asked : [])], s.title, topic, { config });
    problem ||= r.problem;
    r.lines.slice(0, s.lines.length).forEach((l, i) => lines.push({ ...l, session: s, full: s === main ? k.full[i] || l.text : l.text }));
    if (s === main) rest = r.lines.slice(s.lines.length);
  }
  const head = (text, note) => rows.push({ kind: 'head', text, note }),
    info = (text, bad) => rows.push({ kind: 'info', text, bad }),
    text = (field, value, hint, offer) => {
      rows.push({ kind: 'text', field, value, hint, offer });
      return rows.at(-1);
    },
    // offer: what would be in it when the person says nothing. Once they have taken it out, it does not come back by itself, unless they
    // name it. Their agent can name it as well, because it remembers it, and that brings nothing back.
    line = (field, text, { on, named = false, why = '', ...more }) => {
      const gone = isOut(field, text),
        back = named && !(gone && whole);
      if (gone && named && whole) stay.push({ field, text });
      rows.push({
        kind: 'line',
        field,
        text,
        ...more,
        named: back,
        out: gone && !back,
        on: back || (on && !gone),
        offer: on || gone ? text : '',
        why: gone && !back ? 'left out the last time' : why,
      });
      return rows.at(-1);
    };
  // A mail or a page that was pasted in is no decision, and it may hold the words of other people.
  const held = (l, but) => {
      const x = look(l.text).filter((x) => x.what !== but);
      return l.text.length >= 400 ? 'long: pasted in?' : x.length ? `${x[0].what} in it` : '';
    },
    why = (l) =>
      l.refused
        ? 'the model does not read it'
        : l.p === null
          ? held(l)
          : !l.ok
            ? l.other > 0.2
              ? 'not for others?'
              : 'about something else?'
            : held(l),
    known = (l, but) => ((l.ok || (l.p === null && main.by === 'you')) && !held(l, but) ? l.text : '');
  const nothing = { text: '', p: null },
    first = lines.find((l) => l.session === main && l.ok),
    [name = nothing, came = nothing, ...others] = rest,
    named = others.splice(0, of.sources.length),
    steps = others.splice(0, of.steps.length);
  const kept = (field) => was?.[field] || '', // what was written by hand into the version before is not lost
    recent = known(came, 'an amount of money'), // a result is often one. It is among what the person looks at before it is shared
    stood = isOut('result', recent) ? '' : recent,
    own = kept('result') && !here?.recap, // a person has written it, or their agent for them, so the next recap does not take its place
    asks = first && !held(first) ? first.full : '';
  head('Title');
  text('title', title || kept('title') || known(name), 'a name for it');
  head('What it is for', 'in plain words: this is how it is found again');
  text('purpose', purpose || kept('purpose') || (problem ? '' : topic.about) || '', 'say it in a line');
  head(
    'What should come out',
    said.result || !stood
      ? 'the result, so that the other person can tell when they are there'
      : own
        ? `it stays as it was written. The session ends with: ${short(stood, 90)}`
        : 'from the recap of the session, so read it',
  );
  text(
    'result',
    said.result || (own ? kept('result') : stood || kept('result')),
    came.text && !recent ? 'say it in a line or two. The recap of the session is left out, it may not be for others' : 'say it in a line or two',
    recent,
  );
  head('Prompt', 'the first thing their agent is asked');
  // Something long can be a mail that was pasted in, and then it is not the question of this person
  const prompt = text(
    'prompt',
    said.prompt || kept('prompt') || (isOut('prompt', asks) ? '' : asks),
    first && held(first)
      ? `what you typed first is left out (${held(first)}): Ctrl+P on it below takes it, or write one here`
      : 'choose a line below with Ctrl+P, or write it here',
    asks,
  );
  for (const s of picked) {
    const own = lines.filter((l) => l.session === s);
    if (!own.length) continue;
    head(
      picked.length > 1 ? `Decided on the way: ${s.title}` : 'Decided on the way',
      problem ? `${problem}, so nothing is marked: look at each line` : 'what you typed',
    );
    for (const l of own) {
      line('decided', l.text, {
        full: l.full,
        named: said.decided?.includes(l.text),
        on: (l !== first && l.ok && l.needed && !held(l)) || before.decided.includes(l.text),
        bad: l.refused || (l.p !== null && !l.ok) || !!held(l),
        why: why(l),
      });
      if (l === first && prompt.value === l.full) prompt.from = rows.at(-1);
    }
  }
  for (const d of said.decided || [])
    if (!rows.some((r) => r.field === 'decided' && r.text === d)) line('decided', d, { named: true, on: true, why: 'added by hand' });
  const fresh = rows.filter((r) => r.field === 'decided' && r.on && !before.decided.includes(r.text)); // only what is new takes a place
  for (const d of before.decided)
    if (!rows.some((r) => r.field === 'decided' && r.text === d) && !fresh.some((r) => sameMatter(r.text, d)))
      line('decided', d, { on: true, why: 'from the version before' });
  const all = inOrder(
    before.steps,
    of.steps.map((c, i) => ({
      text: c,
      sure: steps[i].ok && !held(steps[i]) && !isOut('step', c) && !instead.includes(markOf('step', c)),
      bad: steps[i].p !== null && !steps[i].ok,
      why: instead.includes(markOf('step', c)) ? 'another one has taken its place' : why(steps[i]),
    })),
    told,
  );
  if (all.length) {
    head('How it was done', 'the programs that ran, with their last options');
    for (const { text, instead, ...s } of all) Object.assign(line('step', text, s), instead ? { on: false, offer: '', instead: text } : {});
  }
  const checked = was?.checks || [];
  if (of.checks.length || checked.length) {
    head('How to tell it worked', 'commands that ran in the session; they never run by themselves');
    of.checks.forEach((c, i) => line('check', c, { on: !i || checked.includes(c) }));
    const now = of.checks.slice(0, 1).filter((c) => !checked.includes(c));
    for (const c of checked)
      if (!of.checks.includes(c) && !now.some((x) => programOf(x) === programOf(c) && only(checked, c)))
        line('check', c, { on: true, why: 'from the version before' });
  }
  const about = (x) =>
    [x.kind !== 'file' && (x.kind === 'server' ? 'MCP server' : x.kind), much(x), x.later && 'changed after the session', localOnly(x) && 'only this computer reaches it']
      .filter(Boolean)
      .join(', ');
  if (of.sources.length || offers.length) {
    head('Where the data came from', 'Space: its name, then the file itself, then nothing');
    of.sources.forEach((x, i) => {
      const l = { ...(named[i] || { p: null }), text: x.name },
        before = was?.sources.find((y) => y.name === x.name),
        go = along.some((w) => meant(x, w)) && can(x);
      line('source', x.name, {
        source: x,
        named: go || from.some((w) => meant(x, w)) || (/link|server/.test(x.kind) && along.some((w) => w !== 'all' && meant(x, w))), // of these there is only the name
        on: (l.ok && !held(l)) || !!before,
        along: go || (!!before?.carried && can(x)),
        can: can(x),
        bad: l.p !== null && !l.ok,
        note: about(x),
        why: stayed.has(x) ? 'from the version before' : why(l),
      });
    });
    for (const x of offers) line('source', x.name, { source: x, on: false, along: false, can: can(x), note: about(x), why: 'in the data of this project' });
  }
  const { code } = setup,
    rules = setup.rules.filter((r) => r.where !== 'code');
  head('Setup', 'what they need to have too');
  info([[setup.agent, setup.version].filter(Boolean).join(' '), setup.model, setup.effort && `effort ${setup.effort}`].filter(Boolean).join(', '));
  if (code) {
    info(
      `${code.repo || code.folder}${code.commit ? ` at ${code.commit.slice(0, 8)}` : ', which had no version yet'}${code.branch && code.branch !== 'HEAD' ? ` (${code.branch})` : ''}`,
    );
    if (!code.repo) info('This code has no address others can reach.', true);
    else if (code.commit && !code.pushed) info('That version is not pushed, so others cannot get it yet.', true);
    if (code.dirty)
      info(`${code.dirty} files were changed and not committed when it started. Others do not have them, except those that go along above.`, true);
  }
  // What the version before had and this session did not use is still what the result needs
  const had = { skills: was?.setup.skills || [], rules: (was?.setup.rules || []).filter((r) => r.text) };
  setup.skills.forEach((t, i) =>
    line('skill', `skill ${t.name}`, {
      skill: t,
      on: !!others[i]?.ok || had.skills.some((x) => x.name === t.name),
      bad: !!others[i] && others[i].p !== null && !others[i].ok,
      why: others[i] ? why(others[i]) : 'from the version before',
    }),
  );
  for (const t of had.skills)
    if (!setup.skills.some((x) => x.name === t.name)) line('skill', `skill ${t.name}`, { skill: t, on: true, why: 'from the version before' });
  rules.push(...had.rules.filter((r) => !rules.some((x) => x.path === r.path)));
  if (rules.length) {
    head('Rules that are not in the code', 'mark one to send its text along');
    rules.forEach((r) =>
      line('rule', `${r.path}   ${r.size < 1024 ? `${r.size} bytes` : `${(r.size / 1024).toFixed(1)} KB`}`, {
        rule: r,
        on: had.rules.some((x) => x.path === r.path),
        why: !setup.rules.includes(r)
          ? 'from the version before'
          : r.where === 'notes'
            ? 'notes of the agent'
            : r.where === 'own'
              ? 'your own rules'
              : 'not committed',
      }),
    );
  }
  for (const w of not) {
    const hit = rows.filter((r) => r.kind === 'line' && r.on && !r.named && fold(r.text).includes(fold(w)));
    if (!hit.length) throw new Error(`no decision, step or file in it says "${w}"`);
    for (const r of hit) r.on = false;
  }
  return { rows, setup, sources: [...of.sources, ...offers], offers, hidden: of.hidden, picked, problem, stay, was, here, named: main.title };
}
const only = (list, c) => list.filter((x) => programOf(x) === programOf(c)).length === 1;
// The steps of the version before in their order, then what is new. A newer call of the same program takes the place of the one before, when
// there was only one. What ran before a step that is there already comes before it. Said steps come in the order in which they are said.
// ran: [{ text, sure, ... }]. → [{ text, on, named, instead: another one has taken its place, ... }]
export function inOrder(before, ran, told) {
  const all = before.map((text) => ({ text, on: true, why: 'from the version before' })),
    at = (c) => all.findIndex((x) => x.text === c),
    twin = (c, but) => {
      const l = all.filter((x) => x.on && !but.includes(x.text) && programOf(x.text) === programOf(c));
      return l.length === 1 ? all.indexOf(l[0]) : -1;
    },
    texts = ran.map((r) => r.text);
  const placed = ran.filter(({ text, sure, ...r }) => {
    const n = at(text) >= 0 ? at(text) : sure && only(before, text) ? twin(text, [...texts, ...told]) : -1;
    if (n >= 0) all[n] = { ...r, text, on: true };
    return n >= 0;
  });
  ran.forEach((r, i) => {
    if (placed.includes(r)) return;
    const { sure, ...s } = r,
      next = texts
        .slice(i + 1)
        .map(at)
        .find((n) => n >= 0);
    all.splice(next ?? all.length, 0, { ...s, on: sure });
  });
  let last = null;
  for (const text of told) {
    const row = { text, on: true, named: true, why: 'added by hand' },
      n = at(text),
      old = n < 0 ? twin(text, told) : -1;
    if (n >= 0) Object.assign(all[n], { on: true, named: true });
    else if (old >= 0) all.splice(old, 1, row, ...(texts.includes(all[old].text) ? [{ ...all[old], on: false, instead: true }] : []));
    else all.splice(last ? at(last) + 1 : all.length, 0, row);
    last = text;
  }
  const places = all.flatMap((x, i) => (x.named ? [i] : [])),
    rows = told.map((t) => all[at(t)]);
  places.forEach((n, i) => (all[n] = rows[i]));
  return all;
}

// What is marked, as a frame. The rest is only counted.
export function frameOf({ rows, setup, sources, offers = [], hidden, picked, was }) {
  const field = (f) => rows.find((r) => r.field === f)?.value.trim() || '',
    on = (f) => rows.filter((r) => r.field === f && r.on),
    carried = on('rule').map((r) => r.rule),
    taken = new Map(on('source').map((r) => [r.source, r])),
    own = new Set(rows.filter((r) => r.field === 'title').map((r) => r.value.trim()));
  return tidy({
    title: field('title') || short(field('purpose').split('\n')[0]) || 'no title',
    purpose: field('purpose'),
    result: field('result'),
    prompt: field('prompt'),
    decided: on('decided').map((r) => r.text),
    steps: on('step').map((r) => r.text),
    checks: on('check').map((r) => r.text),
    sources: sources.filter((s) => taken.has(s)).map((s) => ({ ...s, ...(taken.get(s).along ? { carried: true } : {}) })),
    unnamed: sources.filter((s) => !taken.has(s) && !offers.includes(s)).length + hidden,
    sessions: picked.length
      ? picked.map((s) => ({ title: own.has(s.title) ? s.title : '', agent: s.agent, at: String(s.at || '').slice(0, 10) || null }))
      : was.sessions,
    setup: {
      ...setup,
      skills: on('skill').map((r) => r.skill),
      rules: [...setup.rules.map((r) => (carried.includes(r) ? r : (({ text, ...x }) => x)(r))), ...carried.filter((r) => !setup.rules.includes(r))],
    },
  });
}
// The same sentence with another dot or capital is the same.
const markOf = (field, text) => {
  const t = tidied(text);
  return printed(
    `${field}\n${
      field === 'decided'
        ? fold(t)
            .replace(/[^\p{L}\p{N}]+/gu, ' ')
            .trim()
        : t
    }`,
  );
};
// What stays on this computer about it. Of what the person took out only a fingerprint, because it can be something private. It holds for
// all versions that come, also for those of another session, until the person names it again.
export const aboutOf = ({ picked, setup, sources: all, offers = [], rows, here }) => {
  const sources = all.filter((s) => !offers.includes(s) || rows.some((r) => r.source === s && r.on));
  const marks = (some) => some.map((r) => markOf(r.field, r.text ?? r.value)),
    now = marks(rows.filter((r) => (r.kind === 'line' ? r.on : r.kind === 'text' && r.value))),
    off = rows.filter((r) => r.offer).map((r) => markOf(r.field, r.offer)),
    result = rows.find((r) => r.field === 'result'),
    open = (all) => [...new Set(all)].filter((m) => !now.includes(m));
  return {
    folder: setup.code?.root || picked[0]?.cwd || here.folder,
    sessions: picked.length ? picked.map(({ agent, id, file, cwd, title, at }) => ({ agent, id, file, cwd, title, at })) : here.sessions,
    files: sources.filter((s) => s.path && s.hash).map((s) => [s.path, s.hash]),
    left: sources.map((s) => s.name),
    recap: !!result?.value && result.value === result.offer, // nobody has written the result: it is the recap of the session
    out: open([...(here?.out || []), ...off]),
    instead: open([...(here?.instead || []), ...rows.filter((r) => r.instead).map((r) => markOf(r.field, r.instead))]),
  };
};
// Claude or another window has made a version while this one was open: late, as Frames.get gives it. What is new in either of them is in this
// one, and what was taken out in either of them is not. → { frame, about }
export function together({ was }, frame, about, late) {
  const key = (x) => x.name ?? x.path ?? x,
    like = (x, y) => x.hash === y.hash && !!x.carried === !!y.carried && !!x.text === !!y.text,
    list = (of) => {
      const [old, mine, its] = [was, frame, late.frame].map((f) => new Map((f ? of(f) : []).map((x) => [key(x), x])));
      return [
        ...[...mine]
          .filter(([k]) => !old.has(k) || its.has(k))
          .map(([k, x]) => (old.has(k) && typeof x === 'object' && like(x, old.get(k)) ? { ...its.get(k), path: x.path } : x)),
        ...[...its].filter(([k]) => !old.has(k) && !mine.has(k)).map(([, x]) => x),
      ];
    },
    written = !late.here.recap && late.frame.result !== (was?.result || ''), // a result that somebody wrote counts before a recap
    texts = ['title', 'purpose', 'result', 'prompt'].map((k) => [
      k,
      frame[k] === (was?.[k] || '') || (k === 'result' && about.recap && written) ? late.frame[k] : frame[k],
    ]),
    more = (a, b, of) => [...a, ...(b || []).filter((x) => !a.some((y) => of(y) === of(x)))],
    there = late.here,
    both = {
      ...frame,
      ...Object.fromEntries(texts),
      decided: list((f) => f.decided),
      steps: list((f) => f.steps),
      checks: list((f) => f.checks),
      sources: list((f) => f.sources),
      sessions: more(frame.sessions, late.frame.sessions, JSON.stringify),
      unnamed: Math.max(frame.unnamed, late.frame.unnamed),
      setup: { ...frame.setup, skills: list((f) => f.setup.skills), rules: list((f) => f.setup.rules) },
    },
    now = [
      ...both.decided.map((x) => markOf('decided', x)),
      ...both.steps.map((x) => markOf('step', x)),
      ...both.checks.map((x) => markOf('check', x)),
      ...both.sources.map((x) => markOf('source', x.name)),
      ...both.setup.skills.map((x) => markOf('skill', `skill ${x.name}`)),
      ...['result', 'prompt'].map((k) => markOf(k, both[k])),
    ],
    marks = (k) => more(about[k], there[k], String).filter((m) => !now.includes(m));
  return {
    frame: both,
    about: {
      ...about,
      sessions: more(about.sessions, there.sessions, (s) => s.id),
      files: more(about.files, there.files, ([p]) => p),
      left: more(about.left, there.left, String),
      recap: both.result === frame.result ? about.recap : !!there.recap,
      out: marks('out'),
      instead: marks('instead'),
    },
  };
}
