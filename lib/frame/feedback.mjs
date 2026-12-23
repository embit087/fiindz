// Feedback on something that somebody shares: a frame, a file or an address, or their server. The agent of the one who has used it
// writes it, because it knows what was done with it and what came back. It comes in parts and not as one text, so whoever gets it sees at
// a glance whether it worked. What is shown to a person and what an agent reads are made of the same parts, and of nothing else.
import { safe, safeLine } from './text.mjs';

export const WORKED = { yes: 'It worked', partly: 'It worked in part', no: 'It did not work' };
export const LISTS = { did: 'What it was used for', wrong: 'What did not work', needs: 'What would help' };
const MOST = { said: 400, line: 800, lines: 12 },
  INK = { yes: 'good', partly: 'start', no: 'bad' },
  KINDS = ['frame', 'file', 'address', 'server'];

// What came from an agent or from somebody else. → its parts, or null when it is none
export function useOf(raw) {
  if (!raw || typeof raw !== 'object' || !Object.hasOwn(WORKED, raw.worked)) return null;
  const name = safeLine(raw.about?.name, 200),
    said = safeLine(raw.said, MOST.said),
    list = (l) => (Array.isArray(l) ? l : []).slice(0, MOST.lines).map((x) => safe(x, MOST.line).trim()).filter(Boolean);
  if (!name || !said || !KINDS.includes(raw.about.kind)) return null;
  return { about: { kind: raw.about.kind, name }, worked: raw.worked, said, ...Object.fromEntries(Object.keys(LISTS).map((k) => [k, list(raw[k])])) };
}
// It is never cut without a word. → what is too long, or ''
export function tooLong(raw) {
  if (String(raw.said || '').trim().length > MOST.said) return `the summary has more than ${MOST.said} characters: what does not fit belongs in one of the lists`;
  for (const [k, title] of Object.entries(LISTS)) {
    if ((raw[k] || []).length > MOST.lines) return `"${title}" has more than ${MOST.lines} points`;
    if ((raw[k] || []).some((x) => String(x).trim().length > MOST.line)) return `a point of "${title}" has more than ${MOST.line} characters`;
  }
  return '';
}
// As one text: for a terminal, for an agent, and for a fiindz from before there was feedback
export const asWords = (u) =>
  [
    `${u.about.name}: ${WORKED[u.worked].toLowerCase()}\n${u.said}`,
    ...Object.entries(LISTS)
      .filter(([k]) => u[k].length)
      .map(([k, title]) => `${title}:\n${u[k].map((x) => `- ${x.replaceAll('\n', '\n  ')}`).join('\n')}`),
  ].join('\n\n');
// As the page beside a list shows it
export const useBlocks = (u) => [
  { title: u.about.name, lines: [WORKED[u.worked]], ink: INK[u.worked] },
  { title: '', lines: [u.said], kind: 'said' },
  ...Object.entries(LISTS)
    .filter(([k]) => u[k].length)
    .map(([k, title]) => ({ title, lines: u[k], list: true })),
];
