// What a server on this computer opens to others: the data they can read through it, and the keys in its .env. It is shown before the
// server starts, in the panel as in a terminal, and nothing is open before somebody has said yes to it.
import path from 'node:path';
import { reachable } from './account.mjs';
import { heldBy } from './app.mjs';
import { lentOut } from './data.mjs';
import { envFile, keysOf } from './env.mjs';
import { onlyHere } from './servers.mjs';
import { hash, safeLine, tilde } from './text.mjs';
import { SIGN } from './words.mjs';

const many = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`,
  title = (s) => safeLine(s, 160);

// → { any: is there something to say yes to, blocks: what is shown, sure: what a yes is a yes to. When it is another one by now, it is asked again }
export function opens(FILE, account, frames, { port = 4620, host = '127.0.0.1' } = {}) {
  const url = reachable(`http://${host.includes(':') ? `[${host}]` : host}:${port}`),
    mine = (names) => names.filter((n) => account.me && account.person(n)), // whoever was shut out since reads nothing
    data = lentOut(FILE).map((o) => ({ ...o, to: mine(o.to) })),
    keys = keysOf(FILE),
    held = account.me ? frames.list().filter((f) => !f.owner && heldBy(f).length) : [],
    whom = [...new Set(held.flatMap((f) => heldBy(f)))];
  const blocks = [
    { title: 'Where', lines: [+port ? url : 'on a free port', onlyHere(url) ? 'Only this computer reaches it.' : 'Whoever is in this network reaches it. Only who has an account gets in.'] },
    {
      title: 'Data that others can read',
      ...(data.length
        ? {
            items: data.map((o) => ({
              what: title(o.name),
              name: o.to.join(', ') || 'nobody now',
              note: !o.there ? 'it is not there any more' : o.url ? (o.keys.length ? `with ${o.keys.join(', ')}` : 'without a key') : tilde(path.dirname(o.path)),
              state: o.there && o.to.length ? 'here' : 'missing',
            })),
          }
        : { lines: ['None. Each file and each address is granted on its own, to each person.'] }),
    },
    {
      title: `Keys in its .env`,
      ...(keys.length
        ? {
            items: keys.map((k) => {
              const to = [...new Set(data.filter((o) => o.keys.includes(k.name)).flatMap((o) => o.to))];
              return { what: k.name, name: to.length ? `granted to ${to.join(', ')}` : 'granted to nobody', note: k.there ? k.host : `${k.host}, and its value is missing`, state: to.length && k.there ? 'here' : 'missing' };
            }),
            lines: [`They stay in ${envFile(FILE)}. Your people see the names and the hosts.`],
          }
        : { lines: ['None.'] }),
    },
    ...(held.length ? [{ title: 'Frames', lines: [`${many(held.length, 'frame')} of yours, with ${whom.join(', ')}. The server cannot read ${held.length === 1 ? 'it' : 'them'}.`] }] : []),
  ];
  return { any: data.length + keys.length > 0, blocks, sure: hash(JSON.stringify(blocks)) };
}
// The same for a terminal
export const asText = (blocks) =>
  blocks
    .map((b) => [b.title, ...(b.items || []).map((i) => `  ${SIGN[i.state]} ${[i.what, i.name, i.note].filter(Boolean).join('  ')}`), ...(b.lines || []).map((l) => `  ${l}`)].join('\n'))
    .join('\n\n');
