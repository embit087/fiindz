// Which sessions, and which lines in them, belong to a topic. A frame goes to other people, so everything is out until
// something says it is in:
//   1. what the person said about it
//   2. its folders: nothing of it happened in the folders of the topic → out, and nothing of it is sent anywhere
//   3. the model that was chosen (../ask.mjs), asked both ways round: does it belong, and is it about something else
// Without an answer, or with one that is not clear, it is "not sure", and what is not sure never goes into a frame.
import path from 'node:path';
import { decide, inParts, parts, SERVICES } from '../ask.mjs';
import { aiForFrames, aiOff, askedOf, decider } from '../config.mjs';
import { edit, hash, load, real, save, tilde, untilde, veil } from './text.mjs';

// How sure it has to be, measured. Of a session: of each of the two answers for "in", of both together, and of both for "out". Of a line:
// that it belongs, is private, is needed. A decision that is missing costs the result, a line too many costs nothing. A service can have its own.
const LIMITS = { in: 0.8, both: 0.8, out: 0.35, line: 0.6, private: 0.2, needed: 0.15 },
  limitsOf = (config) => ({ ...LIMITS, ...SERVICES[askedOf(config)]?.limits });

// ───────────────────────── the question ─────────────────────────

// Nothing goes to anybody until the person has turned it on, also for frames. → who is asked, or null
export const answerer = (config) => {
  const who = aiForFrames(config) ? decider(config) : null;
  return who?.key ? who : null;
};
export const noKey = (config) => aiForFrames(config) && !answerer(config);
export const whyNot = (config) =>
  aiOff(config) ? 'AI is off' : noKey(config) ? `no ${decider(config).name} key` : 'AI is not on for frames yet (fiindz --ai on)';

// questions: { name: 'a question with yes or no' } → { name: how sure it is of yes, null when it did not answer }
async function yesOrNo(text, questions, who, tries) {
  const list = Object.entries(questions).map(([name, ask]) => ({ name, ask })),
    { answers, tokens } = await decide(who, text, list, { tries, base: process.env.OPENAI_BASE_URL || undefined });
  return { answers: Object.fromEntries(list.map(({ name }) => [name, answers.get(name) ?? null])), tokens };
}

const at = (folder) => veil(tilde(folder)),
  clip = (said, n) => {
    const s = veil(said);
    return s.length > n ? `${s.slice(0, n - 1)}…` : s;
  };
const about = (topic) => `Topic: ${topic.name}\nWhat belongs to it: ${topic.about}${topic.not ? `\nWhat does not belong to it: ${topic.not}` : ''}`;
// What is asked about: the title, the folders, the latest recap, and how it began and went on.
export function describe(s) {
  const worked = Object.entries(s.places)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([d, n]) => `${at(d)} (${n})`),
    lines = s.lines.length > 16 ? [...s.lines.slice(0, 6), '…', ...s.lines.slice(-10)] : s.lines;
  return [
    `Title: ${clip(s.title, 200)}`,
    `Started in the folder ${at(s.cwd)}`,
    worked.length && `Worked in: ${worked.join(', ')}`,
    s.recap && `Where it stood: ${clip(s.recap, 400)}`,
    'The person typed, oldest first:',
    ...lines.map((l) => `- ${clip(l, 240)}`),
  ]
    .filter(Boolean)
    .join('\n');
}

const within = (p, dir) => p === dir || p.startsWith(dir.endsWith(path.sep) ? dir : dir + path.sep);
// Something of it happened in the folders of the topic. A topic without folders asks about every session.
// from: where somebody was when they went into a frame. The copy they worked in there does not say to which topic it belongs.
export function near(s, topic) {
  const folders = (topic.folders || []).map((f) => path.normalize(untilde(f))).flatMap((f) => [f, real(f)]);
  return !folders.length || [s.cwd, real(s.cwd), s.from, ...Object.keys(s.places)].some((p) => p && folders.some((f) => within(p, f)));
}

// yes: it belongs. other: it is about something else. The two have to agree.
export const judge = (yes, other, at = LIMITS) => {
  if (yes === null || other === null) return 'ask';
  const both = (yes + 1 - other) / 2;
  return yes >= at.in && 1 - other >= at.in && both >= at.both ? 'in' : both <= at.out ? 'out' : 'ask';
};

// ───────────────────────── sessions ─────────────────────────

// → the same sessions with { state: 'in' | 'ask' | 'out', by: 'you' | 'folder' | 'model' | '', p }, and what stood in the way
export async function sortSessions(all, topic, { config, cacheFile, mineFile, progress = () => {}, ask = true }) {
  const cache = load(cacheFile, {}),
    mine = load(mineFile, {})[topic.name] || {},
    who = answerer(config),
    model = SERVICES[askedOf(config)]?.model, // also with AI off: what it said before stays true
    limits = limitsOf(config),
    next = {};
  const rows = all.map((s) => {
    if (s.id in mine) return { ...s, state: mine[s.id] ? 'in' : 'out', by: 'you' };
    if (!near(s, topic)) return { ...s, state: 'out', by: 'folder' };
    const text = describe(s),
      id = hash(`${model}\n${about(topic)}\n${text}`),
      old = cache[id];
    if (old) next[id] = old;
    return old ? { ...s, state: judge(...old, limits), by: 'model', p: (old[0] + 1 - old[1]) / 2 } : { ...s, state: 'ask', by: '', text, key: id };
  });
  const open = rows.filter((r) => r.text);
  let i = 0,
    done = 0,
    tokens = 0,
    problem = open.length && !who ? whyNot(config) : '';
  if (ask && who)
    await Promise.all(
      Array.from({ length: 12 }, async () => {
        while (i < open.length && !problem) {
          const r = open[i++];
          try {
            const { answers, tokens: t } = await yesOrNo(
              `${about(topic)}\n\nA session of a person with a coding agent:\n${r.text}`,
              {
                belongs: 'Does the work in this session belong to the topic? Judge by what was worked on, not by the folder it started in.',
                other: 'Is this session mainly about something that does not belong to the topic?',
              },
              who,
              5, // hundreds of sessions at once can be more than it takes in a second
            );
            tokens += t;
            if (answers.belongs !== null && answers.other !== null) {
              next[r.key] = [answers.belongs, answers.other];
              r.p = (answers.belongs + 1 - answers.other) / 2;
              r.by = 'model';
              r.state = judge(answers.belongs, answers.other, limits);
            }
          } catch (e) {
            if (!e.refused) problem ||= e.message; // this one it does not read: nobody has said that it belongs
          }
          progress(++done, open.length);
          if (done % 50 === 0) save(cacheFile, { ...cache, ...next }); // what is answered stays, also when it is closed now
        }
      }),
    );
  if (done) save(cacheFile, { ...cache, ...next });
  return { rows: rows.map(({ text, key: k, ...r }) => r), asked: done, tokens, problem };
}
// The person's word on one session: true, false, or null to ask again.
export function say(mineFile, topic, id, word) {
  edit(mineFile, {}, (all) => {
    const mine = (all[topic.name] = { ...all[topic.name] });
    if (word === null) delete mine[id];
    else mine[id] = word;
  });
}

// ───────────────────────── lines ─────────────────────────

// The same for what was typed in a session: does a line belong, and would someone who does the work again have to know it.
// → [{ text, ok: shown to others without a second look, needed, p }]
export async function sortLines(lines, title, topic, { config }) {
  const who = answerer(config),
    limits = limitsOf(config),
    out = lines.map((text) => ({ text, ok: false, needed: false, p: null }));
  if (!who || !lines.length) return { lines: out, tokens: 0, problem: lines.length ? whyNot(config) : '' };
  let tokens = 0,
    problem = '';
  // the line itself is in the question: asked by its number alone, a line was taken for its neighbour
  const ask = (l, n) => {
    const line = `Line ${n}, "${clip(l, 300).replaceAll('"', "'")}"`;
    return {
      [`belongs${n}`]: `${line}: is it about work that belongs to the topic?`,
      [`private${n}`]: `${line}: is this line itself about the private life of someone, or a confidence that the people who work on the topic should not read?`,
      [`needed${n}`]: `${line}: does it say what the result has to be like: a decision, a rule, a correction or a requirement that someone who does this work again must know?`,
    };
  };
  const some = parts(
    who,
    out,
    (x) => clip(x.text, 500),
    (x) => Object.values(ask(x.text, 99)).join('\n'),
    60,
  );
  await inParts(some, async (part) => {
    try {
      const { answers, tokens: t } = await yesOrNo(
        `${about(topic)}\n\nA person worked on this with a coding agent: ${clip(title, 200)}\nWhat they typed, in order:\n${part.map((x, i) => `${i + 1}. ${clip(x.text, 500)}`).join('\n')}`,
        Object.assign({}, ...part.map((x, i) => ask(x.text, i + 1))),
        who,
      );
      tokens += t;
      part.forEach((x, i) => {
        const [b, o, n] = ['belongs', 'private', 'needed'].map((q) => answers[`${q}${i + 1}`]);
        Object.assign(x, {
          ok: b !== null && o !== null && b >= limits.line && o <= limits.private,
          needed: n !== null && n >= limits.needed,
          p: b,
          other: o,
          need: n,
        });
      });
    } catch (e) {
      if ((e.tooLong || e.refused) && part.length > 1) throw e; // it is cut in two and asked again
      if (e.refused)
        part[0].refused = true; // the others are answered
      else problem ||= e.message;
    }
    return [];
  });
  return { lines: out, tokens, problem };
}

// ───────────────────────── frames ─────────────────────────

// Which frame someone means who says it in plain words. Only their titles and what they are for are sent. → [{ f, p }], the best first
export async function matchFrames(what, list, { config }) {
  const who = answerer(config),
    some = list.slice(0, 40);
  if (!who || !some.length) return [];
  const { answers } = await yesOrNo(
    `A frame is a way to get to a result, with its own data and definitions. A person keeps these:\n${some.map((f, i) => `${i + 1}. ${f.owner ? `${f.owner}: ` : ''}${clip(f.title, 120)}${f.purpose ? `. What it is for: ${clip(f.purpose, 240)}` : ''}`).join('\n')}\n\nThe person says: ${clip(what, 300)}`,
    Object.fromEntries(
      some.map((f, i) => [`frame${i}`, `Frame ${i + 1}, "${clip(f.title, 120).replaceAll('"', "'")}": is it the one the person wants?`]),
    ),
    who,
    2, // somebody waits for it
  );
  return some
    .map((f, i) => ({ f, p: answers[`frame${i}`] ?? 0 }))
    .filter((x) => x.p >= 0.5)
    .sort((a, b) => b.p - a.p);
}
