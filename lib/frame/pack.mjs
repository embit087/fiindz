// A frame is how someone gets to a result: what it is for, where the data came from, the steps, what was decided, the rules and
// the version of the code. A pack is the copy of a frame that others get. Both are the same thing, one Markdown file: a person
// can read and change it, and any agent can be given it without this program. The words are read back from the sections; what
// only a program needs is in a block at the end.
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { partsOf, settings, unbracketed } from './shell.mjs';
import { agentName, ID, WHO } from './words.mjs';
import { ALL, alike, much, ONE, print, SECRET } from './sources.mjs';
import { hide, look, safe, safeLine, tidied, unseen } from './text.mjs';

export const FORMAT = 2;
const fence = (s) => '`'.repeat(Math.max(3, ...[...String(s).matchAll(/`{3,}/g)].map((m) => m[0].length + 1)));
const block = (s, kind = 'text') => {
  const f = fence(s);
  return `${f}${kind}\n${s}\n${f}`;
};
const oneLine = (s) => String(s).replace(/\s+/g, ' ').trim();
// Text with headings or fences of its own is put in a fence, so that nobody takes a part of it for a part of the frame.
export const prose = (s, kind) => (/^(?:#|`{3})/m.test(s || '') ? block(s, kind) : s);
// Commands stand in one block, each on its line. One that has several lines has a block of its own that says so. Where there are several, one
// that goes to another folder or sets something stands in brackets: then each of them begins as the first one does, also when all are pasted
// at once.
const WHOLE = 'sh (one step)',
  changes = (first) => /^cd\s/.test(first) || settings(first);
export function commands(list) {
  const out = [];
  let lines = [];
  for (const c of [...list.map((x) => (list.length > 1 && changes(partsOf(x)[0] || '') ? `(${x}${x.includes('\n') ? '\n' : ''})` : x)), null])
    if (c !== null && !c.includes('\n')) lines.push(c);
    else {
      if (lines.length) out.push(block(lines.join('\n'), 'sh'));
      if (c !== null) out.push(block(c, WHOLE));
      lines = [];
    }
  return out.join('\n\n');
}

// How much there can be in a frame: of a list how many, and how long each. What is longer is never cut without a word, so whoever makes
// one is told.
const HOLDS = {
  title: 160,
  purpose: 2000,
  result: 8000,
  prompt: 60000,
  rule: 60000,
  decided: [200, 2000],
  steps: [100, 4000],
  checks: [10, 1000],
  sources: [100, 2000],
};
export function tooMuch(p) {
  const n = (x) => x.toLocaleString('en'),
    long = (what, text, most) => text?.length > most && `${what} has ${n(text.length)} characters, and a frame holds ${n(most)}`,
    many = (what, list, [most, each]) =>
      list.length > most
        ? `there are ${n(list.length)} ${what}, and a frame holds ${n(most)}`
        : list.map((x) => long(`one of the ${what} ("${x.slice(0, 40).trim()}…")`, x, each)).find(Boolean);
  return (
    long('the title', p.title, HOLDS.title) ||
    long('what it is for', p.purpose, HOLDS.purpose) ||
    long('the result', p.result, HOLDS.result) ||
    long('the prompt', p.prompt, HOLDS.prompt) ||
    many('decisions', p.decided, HOLDS.decided) ||
    many('steps', p.steps, HOLDS.steps) ||
    many('checks', p.checks, HOLDS.checks) ||
    many(
      'files, links and servers',
      p.sources.map((s) => s.name),
      HOLDS.sources,
    ) ||
    p.setup.rules.map((r) => long(r.path, r.text, HOLDS.rule)).find(Boolean) ||
    ''
  );
}
const KIND = { file: 'File', folder: 'Folder', link: 'Link', server: 'MCP server' };

// ───────────────────────── writing ─────────────────────────

// Bytes as they are. Only text that comes back the same is written as text.
const body = (bytes) => {
  const t = bytes.toString('utf8');
  return !/\r|^\uFEFF/.test(t) && !unseen(t) && Buffer.from(t).equals(bytes)
    ? block(t, 'text')
    : block(
        bytes
          .toString('base64')
          .replace(/.{1,120}/g, '$&\n')
          .trimEnd(),
        'base64',
      );
};
const line = (s) =>
  `- ${KIND[s.kind]}: ${s.name}${[much(s) && ` (${much(s)})`, s.hash && `, fingerprint ${s.hash.slice(0, 8)}`, s.where === 'code' && ', in the folder of the code but not in that version', s.n > 1 && s.kind === 'server' && `, used ${s.n} times`, s.later && ', changed after that session', s.carried && ', comes with this file'].filter(Boolean).join('')}`;

export const codeLine = (c) =>
  `${c.repo || c.folder}${c.commit ? ` at ${c.commit.slice(0, 8)}` : ''}${c.branch && c.branch !== 'HEAD' ? ` (${c.branch})` : ''}${c.dirty ? `, with ${c.dirty} changed files that were not committed` : ''}${c.pushed === false ? ', a version that was not pushed' : ''}`;

// frame: { id, version, made, owner, title, purpose, result, prompt, decided: [], steps: [], checks: [], sources: [], unnamed, sessions: [], setup }
// sources that go along have { carried: true, data: [{ rel, bytes }] }: one entry for a file, all of them for a folder.
export function write(p, now = new Date()) {
  const s = p.setup,
    { code } = s,
    part = (h, t) => (t ? `## ${h}\n\n${t}\n` : ''),
    list = (all, f) => all.map(f).join('\n'),
    rules = s.rules.filter((r) => r.text),
    along = p.sources.filter((x) => x.carried && x.data?.length);
  const setup = [
    `- Agent: ${[s.agent, s.version].filter(Boolean).join(' ')}${s.model ? `, ${s.model}` : ''}${s.effort ? `, effort ${s.effort}` : ''}`,
    code && `- Code: ${codeLine(code)}`,
    ...s.rules.map(
      (r) =>
        `- Rules: ${r.path}${r.text ? ', see below' : r.where === 'code' ? ', in the code' : r.where === 'notes' ? ', notes of the agent, not in here' : ', not in here'}`,
    ),
    ...s.skills.map((x) => `- Skill: ${x.name}${x.where === 'code' ? ', in the code' : ''}`),
  ]
    .filter(Boolean)
    .join('\n');
  const machine = {
    pack: FORMAT,
    id: p.id,
    version: p.version,
    made: p.made || now.toISOString().slice(0, 10),
    ...(p.owner ? { owner: p.owner } : {}),
    sources: p.sources.map((x) => ({
      kind: x.kind,
      name: x.name,
      where: x.where,
      hash: x.hash || null,
      size: x.size || 0,
      rows: x.rows ?? null,
      n: x.n || 0,
      ...(x.later ? { later: true } : {}),
      ...(x.carried ? { carried: true } : {}),
    })),
    ...(p.unnamed ? { unnamed: p.unnamed } : {}),
    sessions: p.sessions.map((x) => ({ title: x.title || '', agent: agentName(x.agent), at: x.at || null })),
    setup: {
      agent: s.agent,
      version: s.version || null,
      model: s.model || null,
      effort: s.effort || null,
      code: code
        ? {
            repo: code.repo || null,
            folder: code.repo ? '' : code.folder,
            branch: code.branch || null,
            commit: code.commit || null,
            dirty: code.dirty || 0,
            pushed: code.pushed !== false,
          }
        : null,
      rules: s.rules.map((r) => ({ path: r.path, hash: r.hash, size: r.size, where: r.where, ...(r.text ? { carried: true } : {}) })),
      skills: s.skills.map((x) => ({ name: x.name, n: x.n || 0, where: x.where })),
    },
  };
  return [
    `# ${oneLine(p.title)}\n`,
    `${p.owner ? `${p.owner} did this with a coding agent.` : 'Someone did this with a coding agent.'} This file holds what another agent needs to get to the same result.\nOpen it with \`fiindz frame use FILE\`, or give the file to your agent.\n`,
    part('What it is for', prose(p.purpose)),
    part('What should come out', prose(p.result)),
    part('Prompt', p.prompt ? block(p.prompt) : ''),
    part(
      'Decided on the way',
      list(p.decided, (d) => `- ${oneLine(d)}`),
    ),
    part('How it was done', commands(p.steps)),
    part('How to tell it worked', commands(p.checks)),
    part(
      'Where the data came from',
      [...p.sources.map(line), p.unnamed && `- ${p.unnamed} more that ${p.unnamed === 1 ? 'is' : 'are'} not named here`].filter(Boolean).join('\n'),
    ),
    part('Setup', setup),
    part(
      'Earlier sessions',
      list(p.sessions, (x) => `- ${oneLine(x.title || 'a session')} (${agentName(x.agent)}, ${String(x.at || '').slice(0, 10)})`),
    ),
    rules.length
      ? part(
          'Rules that are not in the code',
          list(rules, (r) => `### ${r.path}\n\n${block(r.text, 'markdown')}\n`),
        )
      : '',
    along.length
      ? part(
          'Data that comes with it',
          along.flatMap((x) => x.data.map((d) => `### ${x.name}${d.rel ? `/${d.rel}` : ''}\n\n${body(Buffer.from(d.bytes))}\n`)).join('\n'),
        )
      : '',
    part('For fiindz', block(JSON.stringify(machine, null, 1), 'json')),
  ]
    .filter(Boolean)
    .join('\n');
}

// ───────────────────────── reading ─────────────────────────

const MOST = 40 << 20,
  LINES = 1e6,
  room = (n) => Math.min(MOST, Math.max(4 << 20, 50 * n));
// Packed for the way, and unpacked. A few KB can unpack to what fills a disk, so there is a limit to how much it grows. It is the same
// for who sends it: nobody can share what others would not take.
export function packed(text) {
  const b = Buffer.from(text),
    out = deflateRawSync(b);
  if (b.length > room(out.length)) throw new Error('it has the same thing in it thousands of times, and nobody takes that: leave the data out');
  return out;
}
export function unpacked(bytes) {
  try {
    return inflateRawSync(bytes, { maxOutputLength: room(bytes.length) }).toString('utf8');
  } catch (e) {
    throw new Error(e.code === 'ERR_BUFFER_TOO_LARGE' ? 'it is far bigger than any frame has to be' : 'it cannot be unpacked');
  }
}
const word = (s, re, n = 200) => {
    const t = safe(s, n);
    return t && re.test(t) ? t : null;
  },
  number = (n, most = 1e15) => (Number.isFinite(+n) && +n > 0 ? Math.min(Math.round(+n), most) : 0);
const NAME = /^[\p{L}\p{N}][\p{L}\p{N} .:@()_/-]*$/u,
  PLACE = /^(?![\\\s]|\/[\\/])[^\n]+$/u, // two slashes lead to another computer
  HASH = /^[0-9a-f]{12,64}$/,
  DAY = /^\d{4}-\d\d-\d\d/,
  several = (a, f, n = 200) => (Array.isArray(a) ? a.slice(0, n).map(f).filter(Boolean) : []);
export { ID, WHO };

// The parts of a Markdown text below headings of one kind; a heading inside a fence is none. → [[heading, lines]]
function parts(lines, mark) {
  const out = [];
  let end = null;
  for (const l of lines) {
    const f = /^`{3,}/.exec(l)?.[0];
    if (end ? l.trimEnd() === end : f) end = end ? null : f;
    else if (!end && l.startsWith(mark)) {
      out.push([l.slice(mark.length).trim(), []]);
      continue;
    }
    out.at(-1)?.[1].push(l);
  }
  return out;
}
// What is in the first fence, or all of it when there is none.
function unblock(lines = []) {
  const a = lines.findIndex((l) => /^`{3,}/.test(l));
  if (a < 0) return { text: lines.join('\n').trim(), kind: '' };
  const [, f, kind] = /^(`{3,})(\S*)/.exec(lines[a]),
    b = lines.findIndex((l, i) => i > a && l.trimEnd() === f);
  return { text: lines.slice(a + 1, b < 0 ? lines.length : b).join('\n'), kind };
}

// The commands of a part: one on each line of a block, or all of the block when it says so. Without a block each line is one.
function commandsIn(lines = []) {
  const out = [];
  let end = null,
    whole = false,
    now = [];
  const close = () => {
    out.push(...(whole ? [now.join('\n')] : now));
    end = null;
    now = [];
  };
  for (const l of lines) {
    const [, f, kind] = /^(`{3,})(.*)$/.exec(l) || [];
    if (end === null && f) {
      now = [];
      end = f;
      whole = kind.trim() === WHOLE;
    } else if (end !== null && l.trimEnd() === end) close();
    else if (end !== null) now.push(l);
  }
  if (end !== null) close();
  return lines.some((l) => /^`{3,}/.test(l)) ? out : lines;
}

export function read(source) {
  const md = String(source ?? '');
  if (md.length > MOST) throw new Error(`this is too big for a pack (${Math.round(md.length / 1048576)} MB)`);
  for (let i = md.indexOf('\n'), n = 0; i >= 0; i = md.indexOf('\n', i + 1))
    if (++n > LINES) throw new Error('this has more than a million lines: leave a file out');
  const lines = md.split(/\r?\n/),
    all = parts(lines, '## '),
    part = new Map(all.map(([k, v]) => [k.slice(0, 80), v])),
    told = (k, n) => {
      const t = (part.get(k) || []).join('\n').trim(),
        [, f, inside] = /^(`{3,})\S*\n([\s\S]*)\n\1$/.exec(t) || []; // all of it is in one fence
      return safe(f && !inside.split('\n').includes(f) ? inside : t, n);
    },
    items = (k, [most, n]) =>
      (part.get(k) || [])
        .filter((l) => /^- /.test(l))
        .slice(0, most)
        .map((l) => safeLine(l.slice(2), n))
        .filter(Boolean),
    ran = (k, [most, n]) =>
      commandsIn(part.get(k))
        .slice(0, most)
        .map((c) => unbracketed(c.includes('\n') ? safe(c, n + 3).trim() : safeLine(c, n + 2)).slice(0, n))
        .filter(Boolean);
  let m = null;
  try {
    m = JSON.parse(unblock(part.get('For fiindz')).text);
  } catch {
    /* said below */
  }
  if (!(m?.pack >= 1 && m.pack <= FORMAT) || !m.setup)
    throw new Error(m?.pack > FORMAT ? 'this frame was made by a newer fiindz than yours: fiindz --update' : 'this is not a pack');
  const s = m.setup,
    c = s.code,
    texts = new Map(parts(part.get('Rules that are not in the code') || [], '### ').map(([k, v]) => [k, safe(unblock(v).text, HOLDS.rule)]));
  const rules = several(s.rules, (r) => {
    const p = word(r?.path, PLACE, HOLDS.sources[1]);
    return (
      p && {
        path: p,
        hash: word(r.hash, HASH),
        size: number(r.size),
        where: word(r.where, /^(code|own|notes|not committed)$/) || 'own',
        ...(r.carried && texts.has(p) ? { text: texts.get(p) } : {}),
      }
    );
  });
  const named = (x) => {
    const n = word(x?.name, NAME, 100);
    return n && { name: n, n: number(x.n, 99999), where: safe(x.where, 20) };
  };
  const given =
    m.pack === 1
      ? [
          ...several(s.files, (f) => ({ kind: 'file', name: f?.path, hash: f?.hash, size: f?.size, where: 'own' })),
          ...several(s.servers, (x) => ({ kind: 'server', name: x?.name, n: x?.n, where: x?.where })),
        ]
      : several(m.sources, (x) => x, HOLDS.sources[0]);
  const bytes = new Map();
  let taken = 0;
  for (const [k, v] of parts(part.get('Data that comes with it') || [], '### ')) {
    const { text: t, kind } = unblock(v),
      b = kind === 'base64' ? Buffer.from(t, 'base64') : Buffer.from(t);
    if (b.length <= ONE && (taken += b.length) <= ALL) bytes.set(k, b);
  }
  const sources = given
    .map((x) => {
      const kind = word(x?.kind, /^(file|folder|link|server)$/),
        name =
          kind &&
          (kind === 'link'
            ? word(x.name, /^https?:\/\/[^\s"'<>\\^`{|}]+$/i, HOLDS.sources[1])
            : word(x.name, kind === 'server' ? NAME : PLACE, HOLDS.sources[1]));
      if (!name || (kind !== 'link' && SECRET.test(name))) return null;
      const out = {
        kind,
        name,
        where: x.where === 'code' ? 'code' : kind === 'server' ? safe(x.where, 20) || 'own' : 'own',
        hash: word(x.hash, HASH),
        size: number(x.size),
        rows: x.rows === null || x.rows === undefined ? null : number(x.rows),
        n: number(x.n, 99999),
        ...(x.later === true ? { later: true } : {}),
      };
      if (!x.carried) return out;
      const data =
        kind === 'file'
          ? bytes.has(name)
            ? [{ rel: '', bytes: bytes.get(name) }]
            : []
          : [...bytes].filter(([k]) => k.startsWith(`${name}/`)).map(([k, b]) => ({ rel: k.slice(name.length + 1), bytes: b }));
      return {
        ...out,
        carried: true,
        data,
        ...(data.length && kind === 'file' && out.hash && !alike(print(data[0].bytes, name).hash, out.hash) ? { altered: true } : {}),
      };
    })
    .filter(Boolean);
  return {
    id: word(m.id, ID),
    version: number(m.version, 9999) || 1,
    made: word(m.made, DAY, 10),
    owner: word(m.owner, WHO),
    title: safeLine(/^# (.+)$/m.exec(md.slice(0, 2000))?.[1] || 'no title', HOLDS.title),
    purpose: told('What it is for', HOLDS.purpose),
    result: told('What should come out', HOLDS.result),
    prompt: safe(unblock(part.get('Prompt')).text, HOLDS.prompt),
    decided: items('Decided on the way', HOLDS.decided),
    steps: ran('How it was done', HOLDS.steps),
    checks: ran('How to tell it worked', HOLDS.checks),
    sources,
    unnamed: number(m.pack === 1 ? s.unnamed : m.unnamed, 999),
    sessions: several(m.sessions, (x) => ({ title: safeLine(x?.title, 160), agent: agentName(safe(x?.agent, 40)), at: word(x?.at, DAY, 30) })),
    setup: {
      agent: agentName(safe(s.agent, 40)),
      version: word(s.version, /^\d[\w.-]*$/),
      model: word(s.model, /^[\w.:/[\]-]+$/),
      effort: word(s.effort, /^\w{1,12}$/),
      rules,
      skills: several(s.skills, named),
      code: c && {
        repo: word(c.repo, /^[\w.-]+\.[a-z]{2,}\/[\w./~-]+$/i),
        folder: safeLine(c.folder, 80),
        branch: word(c.branch, /^[\w][\w./-]*$/),
        commit: word(c.commit, /^([0-9a-f]{40}|[0-9a-f]{64})$/), // all of it: a branch can be called like a part
        dirty: number(c.dirty, 9999),
        pushed: c.pushed !== false,
      },
    },
  };
}

// ───────────────────────── before it goes out ─────────────────────────

// → what to look at before others get it: credentials in the words are hidden already, this is what a pattern can only suspect.
// Data goes along as it is, so there it says how much of it there is. [{ where, what, n }]
export function doubts(p) {
  const words = [
    ['Title', p.title],
    ['What it is for', p.purpose],
    ['What should come out', p.result],
    ['Prompt', p.prompt],
    ...p.decided.map((d) => ['Decided on the way', d]),
    ...p.steps.map((c) => ['How it was done', c]),
    ...p.checks.map((c) => ['How to tell it worked', c]),
    ...p.setup.rules.filter((r) => r.text).map((r) => [r.path, r.text]),
  ];
  const seen = new Set(),
    out = words
      .flatMap(([where, t]) => look(t).map((x) => ({ where, what: `${x.what} (${x.text})`, n: 1 })))
      .filter((x) => !seen.has(x.what) && seen.add(x.what));
  for (const s of p.sources) {
    if (s.kind === 'link' && hide(s.name) !== s.name)
      out.push({ where: s.name, what: 'a long ID, and some pages open for everybody who has it,', n: 1 });
    if (s.data?.length) {
      const found = new Map(),
        add = (one, many, n = 1) => found.set(one, { many, n: (found.get(one)?.n || 0) + n });
      for (const d of s.data) {
        const t = Buffer.from(d.bytes).toString('utf8');
        for (const x of look(t)) add(x.what, x.many);
        if (hide(t) !== t) add('something like a key or a long id', 'things like a key or a long id');
        if (!t.includes('\0') && unseen(t)) add('a character that cannot be seen', 'characters that cannot be seen', unseen(t));
      }
      for (const [one, { many, n }] of found) out.push({ where: s.name, what: n > 1 ? `${n} ${many}` : one, n });
    }
  }
  return out;
}
export const doubtful = (all, most = 8) =>
  all
    .slice(0, most)
    .map((d) => `${d.what} in ${d.where}`)
    .join(', ') + (all.length > most ? `, and ${all.length - most} more` : '');
export const tidy = (p) => ({
  ...p,
  title: tidied(p.title),
  purpose: tidied(p.purpose),
  result: tidied(p.result),
  prompt: tidied(p.prompt),
  decided: p.decided.map(tidied),
  steps: p.steps.map(tidied),
  checks: p.checks.map(tidied),
  setup: { ...p.setup, rules: p.setup.rules.map((r) => (r.text ? { ...r, text: tidied(r.text) } : r)) },
});
