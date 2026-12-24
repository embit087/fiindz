// The servers this computer knows: those that run on it, and those it has talked to. Nobody else is asked and no network is searched:
// the server of somebody else comes with their invitation.
import path from 'node:path';
import { call, reachable } from './account.mjs';
import { nameOf } from './sources.mjs';
import { edit, load, quoted, untilde } from './text.mjs';

const full = (p) => path.normalize(untilde(p));
const START = ['serve', '4620', '0.0.0.0', '--data', full('~/frames')];
// The words after `fiindz frame`, as one types them. A folder is ~/frames on every system, because no shell takes the \ of Windows for another
export const typed = (words) => ['fiindz', 'frame', ...words.map(nameOf).map((w) => (/^[\w./:@-]+$/.test(w) ? w : quoted(w)))].join(' ');
export const SERVE = typed(START);
// One that listens everywhere is asked on this computer
export const near = (url) => url.replace('//0.0.0.0', '//127.0.0.1').replace('//[::]', '//[::1]');
export const onlyHere = (url) => /\/\/(localhost|127\.|\[::1\])/.test(url);
const hello = (url) => call(url, 'GET', '/v1/hello', { wait: 3000 }).catch(() => null);

// A server says that it runs, so that the other windows can say what comes next. s: { url, data, more, first }, with more for its
// other options, and first for the invitation of the first account, which opens nothing once somebody is there.
// → what to call when it stops. One with a folder is remembered, because it can be started again with all that is in there.
export function note(FILE, id, s) {
  const keep = (f) => {
    try {
      edit(FILE.serving, {}, f);
    } catch {
      /* it serves all the same */
    }
  };
  keep((all) => {
    for (const [k, x] of Object.entries(all)) if (x.url === s.url && !x.data) delete all[k]; // one that was stopped before it could say so
    all[id] = s;
  });
  return () =>
    keep((all) => {
      if (all[id]?.first !== s.first) return; // it was started again meanwhile
      if (s.data) for (const k of ['first', 'pid']) delete all[id][k];
      else delete all[id];
    });
}
const again = ({ url, data, more = [] }) => {
  const { port, hostname } = new URL(url);
  return ['serve', port, hostname.replace(/^\[|\]$/g, ''), '--data', full(data), ...more];
};
// → [{ id, url, data, answers, empty, first, again }] of this computer. What the file says is asked: one that was stopped can be in there
async function ofHere(FILE) {
  const all = await Promise.all(
    Object.entries(load(FILE.serving, {})).map(async ([id, s]) => {
      const h = await hello(near(s.url)),
        answers = h?.id === id;
      return {
        id,
        url: reachable(s.url),
        data: s.data,
        answers,
        empty: answers && !!h.empty,
        first: answers && h.empty ? s.first : undefined,
        pid: answers ? s.pid : undefined,
        again: s.data ? again(s) : null,
      };
    }),
  );
  return all.filter((s) => s.answers || s.again);
}
// Stops one of this computer, as Ctrl+C in its tab does. It is asked who it is first, so the number is not that of another program by now.
// → whether it is off
export async function stop(FILE, { id }) {
  const s = (await ofHere(FILE)).find((x) => x.id === id && x.answers && x.pid);
  if (!s) return false;
  process.kill(s.pid, 'SIGTERM');
  for (let i = 0; i < 40; i++) {
    if ((await hello(near(s.url)))?.id !== id) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return false;
}
export const running = async (FILE) => (await ofHere(FILE)).filter((s) => s.answers);
// → [{ url, here, answers, me, data, empty, first, again }], those of this computer first
export async function servers(FILE, me) {
  const here = await ofHere(FILE),
    known = Object.entries(load(FILE.servers, {})).filter(([id]) => !here.some((s) => s.id === id));
  return [
    ...here.map((s) => ({ ...s, here: true, me: me?.id === s.id ? me.name : null })),
    ...(await Promise.all(
      known.map(async ([id, url]) => ({ id, url, here: false, answers: (await hello(url))?.id === id, me: me?.id === id ? me.name : null })),
    )),
  ];
}

// How far somebody is on the way to sharing, and what comes next. people: the names they have added.
// → { at, url, here, live, now: in a few words, says: in full, then: what else to know, words: the command that comes next, or null when
// it is not one command, does: what that does }
export async function ahead(FILE, me, people = []) {
  const all = await ofHere(FILE),
    is = (at, s, more) => ({ at, url: s?.url || null, here: s?.here ?? !!s, live: !!s?.answers, id: s?.id, pid: s?.pid, data: s?.data || null, words: null, does: '', then: [], ...more });
  const off = (s, whose) =>
    is('stopped', s, {
      now: 'your server is off',
      says: `Your server does not run now. ${whose}It keeps its things in ${s.data}, so all of it is there when it starts again.`,
      words: s.again,
      does: 'start it again',
      then: ['It runs in a tab that stays open, until you stop it with Ctrl+C.'],
    });
  if (me) {
    const mine = all.find((s) => s.id === me.id),
      answers = (await hello(me.server))?.id === me.id,
      { host } = new URL(me.server),
      s = { url: me.server, answers, here: !!mine, again: mine?.again, id: me.id, pid: answers ? mine?.pid : undefined, data: mine?.data };
    if (!answers && mine?.answers)
      return is('moved', mine, {
        now: 'your server has another address now',
        says: `Your server runs on ${mine.url} now, and you know it as ${me.server}. This computer can have another address in this network.`,
        then: [
          `${typed(['logout'])}, and then ${typed(['login', mine.url, '--moved', me.server])}.`,
          'Everybody else who has an account there does the same.',
        ],
      });
    if (!answers && mine?.again) return off(mine, `You are ${me.name} there. `);
    if (!answers)
      return is('away', s, {
        now: `${host} does not answer`,
        says: `You are ${me.name} on ${me.server}, and it does not answer. Does it run, and are you in its network?`,
        then: ['What came before is still here. What you share waits until it answers.'],
      });
    const local = onlyHere(me.server)
      ? [`Only this computer reaches that server. For somebody on another one it has to run with 0.0.0.0, as in ${SERVE}.`]
      : [];
    if (people.length)
      return is('ready', s, {
        now: `you are ${me.name}, with ${people.join(', ')}`,
        says: `You are ${me.name} on ${me.server}. One more person needs a link of their own:`,
        words: ['invite'],
        does: 'invite somebody else',
        then: local,
      });
    return is('alone', s, {
      now: `you are ${me.name}, and nobody else is there yet`,
      says: `You are ${me.name} on ${me.server}, and have not added anybody yet. This makes a link for one person:`,
      words: ['invite'],
      does: 'invite somebody',
      then: [
        `Send them the link. They paste it into the search of their panel, in the list Frames, or type ${typed(['join'])} with it, in quotes. Then you can share with them.`,
        ...local,
        `Somebody who has an account there already: ${typed(['people', 'add', 'NAME'])}.`,
      ],
    });
  }
  const runs = all.filter((s) => s.answers),
    s = runs.find((x) => x.first) || runs[0],
    stopped = all.find((x) => !x.answers);
  if (s?.first)
    return is('first', s, {
      now: 'your server runs, but has no account yet',
      says: `Your server runs on ${s.url}, and nobody has an account there yet. The first one is yours:`,
      words: ['join'],
      does: 'make your account',
      then: ['It asks for a name and a passphrase. After that you invite the others.'],
    });
  if (s)
    return is('login', s, {
      now: 'your server runs, and you are not logged in',
      says: `Your server runs on ${s.url}, and there are accounts on it, but you are not logged in here:`,
      words: ['login', s.url],
      does: 'log in',
      then: [`You have none there? Somebody who has one types ${typed(['invite'])}, and you type ${typed(['join'])} with that link.`],
    });
  if (stopped) return off(stopped, '');
  return is('none', null, {
    now: 'needs a server, which this computer can be',
    says: 'A person needs an account on the same server as you, and no server runs on this computer. This starts one:',
    words: START,
    does: 'start a server',
    then: [
      'It runs in a tab that stays open, and others in your network reach it. Nobody gets an account there without an invitation, and what you share is locked before it leaves.',
      `Somebody has a server already? Then ask them for an invitation, and type ${typed(['join'])} with it.`,
    ],
  });
}
