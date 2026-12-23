// A frame, a letter and a comparison in words, the same ones on the command line, in the panel and for an agent: what an agent gets
// is what the person has seen. It is made of blocks: { title, lines, list }, list when each line is a thing of its own, or
// { title, items }, with items of { state, what, name, note, fix }.
import { existsSync } from 'node:fs';
import { KINDS } from './account.mjs';
import { between, outcome } from './compare.mjs';
import { useBlocks } from './feedback.mjs';
import { codeLine } from './pack.mjs';
import { much } from './sources.mjs';
import { date } from './words.mjs';

const text = (title, ...lines) => ({ title, lines: lines.filter(Boolean) }),
  each = (title, lines) => ({ title, lines: lines.filter(Boolean), list: true }),
  some = (blocks) => blocks.filter((b) => (b.lines || b.items).length),
  join = (...l) => l.filter(Boolean).join('  ');

// Everything in a frame that an agent would read, and everything that others get. owner: whose it is, when it is not yours. here: what stays here about yours.
// items: what is different on this computer.
export function blocksOf(frame, { owner = null, here = null, items = null } = {}) {
  const s = frame.setup,
    c = s.code,
    rest = here?.left?.filter((n) => !frame.sources.some((x) => x.name === n)) || [];
  return some([
    text('What it is for', frame.purpose),
    { ...text('What came out', frame.result), kind: 'came' },
    text('Prompt', frame.prompt),
    each('Decided', frame.decided),
    { ...each('How it was done', frame.steps), kind: 'code' },
    each('How to tell it worked', frame.checks),
    each('Where the data came from', [
      ...frame.sources.map((x) =>
        join(
          x.name,
          much(x),
          x.kind === 'server' && 'MCP server',
          x.hash && `fingerprint ${x.hash.slice(0, 8)}`,
          x.carried && (owner ? 'comes with it' : 'goes along when you share it'),
          x.later && 'changed after the session',
        ),
      ),
      frame.unnamed && `${frame.unnamed} more, not named to others${rest.length ? `: ${rest.join(', ')}` : ''}`,
    ]),
    ...s.rules.filter((r) => r.text).map((r) => text(`Rules that come with it: ${r.path}`, r.text.trim())),
    items
      ? { title: 'Here and there', items }
      : each('Setup', [
          join(s.agent, s.version, s.model, s.effort && `effort ${s.effort}`),
          c && codeLine(c),
          ...s.rules.filter((r) => !r.text).map((r) => join(`rules ${r.path}`, r.where === 'code' ? 'in the code' : 'only its name and fingerprint')),
          s.skills.length && `skills ${s.skills.map((x) => x.name).join(', ')}`,
        ]),
    each('Your sessions', here?.sessions?.map((x) => join(x.title, x.id.slice(0, 8), date(x.at), !existsSync(x.file) && 'not there any more')) || []),
    here
      ? each('', [])
      : each(
          'Earlier sessions',
          frame.sessions.map((x) => join(x.title || 'a session', x.agent, String(x.at || '').slice(0, 10))),
        ),
  ]);
}
// Two frames, each { f, frame, here, data }: why they give two results. → { results, sides: [name, result], blocks }
export async function compared(x, y) {
  const who = x.f.owner === y.f.owner ? [x.f.name, y.f.name] : [x.f.owner || 'yours', y.f.owner || 'yours'],
    side = (s, i) => ({ frame: s.frame, who: who[i], folder: s.here.folder, data: s.data }),
    r = await between(side(x, 0), side(y, 1)),
    of = (title, can) => ({ title, items: r.rows.filter((z) => z.can === can).map(({ what, name, note }) => ({ what, name, note })) });
  return {
    ...r,
    sides: [x, y].map((s) => [s.f.name, s.frame.result.split('\n')[0].slice(0, 160)]),
    said: { same: 'The two came out the same.', different: 'The two came out differently.' }[r.results] || '',
    blocks: some([of('This can be why', 'yes'), of('This can be why, but look at the rest first', 'maybe'), of('This cannot be why', 'no')]),
  };
}
// A letter between what was written before it and what was answered. said: what letterOf says about it, letters: all there are
export function letterBlocks(l, said, letters) {
  const before = letters.find((x) => x.id === l.re),
    answers = letters.filter((x) => x.to === l.from && x.re === l.id);
  return some([
    { ...text('', said.about), ink: 'faint' },
    ...(before ? [text('You had written', before.text)] : []),
    ...(l.use ? useBlocks(l.use) : [text('', l.text)]),
    { ...text('', said.note), ink: 'start' },
    ...answers.map((x) => text(`You answered ${date(x.at)} ago`, x.text)),
  ]);
}
// l: a letter. f: the frame it is about, if it is here, and the version of it that is meant. → its parts, title: all of them in a line
export function letterOf(l, f, frame) {
  const about = l.frame
      ? f
        ? `about ${f.owner ? `the frame ${f.name}` : `your frame ${f.name}`}, version ${l.frame.version}`
        : `about "${l.frame.title}", version ${l.frame.version}`
      : '',
    same = l.kind === 'result' && frame ? outcome(l.text, frame.result) : null,
    says = KINDS[l.kind],
    by = l.by !== 'agent' ? '' : l.alone ? ` (their agent wrote it by itself, as ${l.from} allowed)` : ` (their agent wrote it, ${l.from} said yes)`,
    when = `${date(l.at)} ago`;
  return {
    says,
    by,
    when,
    about,
    title: [`${l.from} ${says}${by}`, when, about].filter(Boolean).join(', '),
    note:
      same === 'same'
        ? 'That is the number of the frame too.'
        : same === 'different'
          ? `The frame has another number: ${frame.result.split('\n')[0].slice(0, 160)}`
          : '',
  };
}
