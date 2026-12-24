// fiindz: share how you get to a result, so that the agent of someone else gets there too, and go into their way and back.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { askedOf, keep, KEYS } from '../config.mjs';
import { focusTab, openSessions } from '../tty.mjs';
import { AGENTS } from './agents.mjs';
import * as app from './app.mjs';
import { laid } from './asked.mjs';
import { slug } from './frames.mjs';
import { doubtful, doubts, read, write } from './pack.mjs';
import { CODEX, desk, heardOf, paperOf } from './desk.mjs';
import { Panel, show, wrap } from './panel.mjs';
import { call, KINDS, place, reachable, weak } from './account.mjs';
import { plain, somePassphrase, wordsOf } from './keys.mjs';
import { fetchPack, heard, LINK, share, takeBack, tell } from './links.mjs';
import { inShort, look, watch } from './inbox.mjs';
import { blocksOf, compared, letterOf } from './show.mjs';
import { near, note, onlyHere, running, SERVE, servers, typed } from './servers.mjs';
import { serve, files, memory } from './store.mjs';
import { add, close, fetchData, grantedFor, keepAll, lend, lender, lentOut, listOf, offered, openPort, plainName, projectAt, remove, takeKey, usedBy } from './data.mjs';
import { envFile, envOf, hostOf, isName, keysOf, putKey, shown as addressOf, sourceOf } from './env.mjs';
import { codeOf, compare, same } from './setup.mjs';
import { answerer, noKey } from './sort.mjs';
import { localOnly, much } from './sources.mjs';
import { copy, edit, load, quoted, real, safe, safeLine, save, tilde, untilde } from './text.mjs';
import { answerTo, date, tellHow, WHO } from './words.mjs';

const { account, config, FILE, frames, topics, Told } = app;
const TYPED = Object.keys(KINDS).filter((k) => k !== 'feedback');
const USAGE = `A frame is how someone gets to a result: the data, what was decided, the steps, the version of the code.

fiindz frame                     your frames, your inbox and your sessions by topic, as a list in this terminal
fiindz frame COMMAND             one of these:

  make [SESSION]                 a frame of a session; without one, of the last one in this folder. It shows you first
  list [WORDS]                   your frames and those you were given, or what fits the words
  show NAME                      what is in it, and what is different on this computer
  use NAME [QUESTION]            go into it: your own goes on where it was, that of someone else in a copy
  back                           to where you were before
  resume SESSION                 on with a session that was in a frame. In that of someone else it has the same limits again
  compare NAME NAME              why two frames give two results
  remove NAME                    from this computer, until there is a newer version or you name it again

  share NAME [WHO…]              with people you have added; without WHO you choose them, and what goes along
                                 --link: a link instead, -o FILE: a file, --with FILE: its data goes along
  unshare NAME [WHO]             take it back
  send WHO [TEXT]                without TEXT it asks. --frame NAME: what it is about, --re NUMBER: an answer, --kind question|result
  inbox [NUMBER]                 what came from others. --watch: stays, and says what comes. --notify off|on: whether the panel tells you
  feedback [NAME]                how it went with a frame, a file or an address of somebody else. Your Claude writes it, and you see it before
                                 it goes. --session ID: from a copy of that session, which knows what happened
  reply NUMBER                   your Claude reads that letter with you, and writes the answer
  open FILE|LINK                 a frame someone gave you as a file or a link
  told LINK                      what came back from those who opened the link

  join LINK                      make an account, with the invitation of someone. The first one on your own server needs no link
  login SERVER                   on another computer. --moved OLD: it had that address when you made the account
  logout, me                     logout --everywhere: all your computers. me: your words, computers and room
  invite                         a link for one person
  people [add|check|remove WHO]  whom you know there, and how sure it is that it is them
                                 remove: nothing more of theirs comes in, and they are not told
  passphrase, leave              change it; delete everything of yours on the server
  serve [PORT] [HOST]            a server for this computer or an office (0.0.0.0). --data DIR keeps its things. It says first what it opens, and asks
                                 --people N: room for so many, 200 without it. --proxy N: behind so many of your own
  servers                        those that run on this computer and those you know, whether they answer, and what comes next

  data                           where the numbers of this project come from: files here, links, MCP servers
  data collect                   puts in it what the sessions of this folder used. data add FILE|URL, data remove N
  data share N|FILE WHO…         they can read that file here, through your server: as it is now, and only read. data unshare N [WHO]
  data get WHO/NAME              a copy of a file that somebody lets you read, or of an address that is granted to you. -o FILE: under that name
  env                            the keys of your server, for sources in the cloud, and what of them is granted to whom. On the server of
                                 somebody else: what is granted to you, and what is not
  env add NAME HOST              a key for the .env of your server. It asks with it, and nobody gets it. --file .env: taken from there
  env grant URL WHO…             they can read that address through your server, with /* at its end all below it. env revoke URL [WHO]
  env open HOST [PORT]           an address on this computer for what is granted to you there: programs use it, without a key

  sort, topic [add]              which of your sessions belong together
  asked                          what a dialog in Claude Code asks just now, in full. --pages off: it opens no page for it
  mcp                            for use inside Claude Code: claude mcp add --scope user fiindz -- fiindz frame mcp

  --purpose TEXT  --title TEXT  --result TEXT  --decided TEXT  --step COMMAND  --not WORDS  --with FILE  --frame NAME
  --version N  --new  --topic NAME  --folder DIR  --agent claude|codex  --relay URL  -o FILE  --json  --yes`;

const args = process.argv.slice(3), // bin/fiindz.mjs has taken "frame"
  flags = { agent: undefined, decided: [], step: [], with: [], not: [] },
  words = [],
  MANY = /^--(decided|step|with|not)$/,
  VALUE = {
    '--result': 'result',
    '--prompt': 'prompt',
    '--re': 're',
    '--kind': 'kind',
    '--name': 'name',
    '--data': 'data',
    '--proxy': 'proxy',
    '--people': 'people',
    '-o': 'out',
    '--out': 'out',
    '--header': 'header',
    '--file': 'file',
    '--topic': 'topic',
    '--folder': 'folder',
    '--agent': 'agent',
    '--relay': 'relay',
    '--purpose': 'purpose',
    '--title': 'title',
    '--frame': 'frame',
    '--version': 'version',
    '--from': 'from', // the session in the tab where the panel was opened
    '--moved': 'moved',
    '--session': 'session',
    '--notify': 'notify',
    '--pages': 'pages',
  };
for (let i = 0; i < args.length; i++) {
  const a = args[i],
    value = VALUE[a];
  if (a === '--version' && args.length === 1) flags.version = true;
  else if ((value || MANY.test(a)) && i + 1 === args.length) flags.short = a;
  else if (MANY.test(a)) flags[a.slice(2)].push(args[++i]);
  else if (value) flags[value] = args[++i];
  else if (a === '--') {
    words.push(...args.slice(i + 1));
    break;
  } else if (/^--(json|yes|this|help|new|all|link|everywhere|anyone|watch)$/.test(a)) flags[a.slice(2)] = true;
  else if (/^--?[a-z][\w-]*$/.test(a)) flags.wrong ||= a;
  else words.push(a);
}
if (!app.inAgent && words[0] !== 'mcp') await app.whoReads();
// What somebody else can read in the list of processes while this runs: not the link of an invitation, nor what is sent to whom. Not on
// a Mac: there Terminal puts what comes next in the memory into the title of its window, and that is the environment.
if (process.platform === 'linux') process.title = 'fiindz frame';
// Where links are kept: the server of your account, or one you name.
const relayUrl = flags.relay || process.env.FIINDZ_RELAY || config.relay || account.me?.server || null,
  relayToken = () => (account.me?.server === relayUrl ? account.me.token : undefined);
const full = (p) => path.resolve(untilde(p)), // PowerShell and cmd leave a ~ as it is
  fail = (s) => {
    console.error(`fiindz: ${safe(s, 8000)}`); // a server or a file of somebody can have a part in it
    process.exitCode = 2;
  },
  log = (s = '') => console.log(s),
  terminal = process.stdin.isTTY && process.stdout.isTTY && !app.inAgent,
  wide = () => Math.min(110, (process.stdout.columns || 100) - 2);
const ask = async (q, asTyped = false) => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const a = (await rl.question(q)).trim();
    return asTyped ? a : a.toLowerCase();
  } finally {
    rl.close();
  }
};
// A yes of the person. An agent cannot give it: inside Claude Code the server asks them.
async function agree(question, first = '') {
  onlyYou();
  if (flags.yes) return true;
  if (!terminal) throw new Told(`${first ? `${first}\n` : ''}look at it first, then add --yes`);
  if (first) log(`${first}\n`);
  return /^y/.test(await ask(`${question} y/N: `));
}

// Typed without being seen. A script gives it in FIINDZ_PASSPHRASE, never as an argument, which every program here can read.
async function secret(question, given = process.env.FIINDZ_PASSPHRASE, more = false) {
  if (given) return given;
  if (!terminal) throw new Told('a passphrase is typed in a terminal, or given in FIINDZ_PASSPHRASE');
  const { stdin } = process;
  stdin.setRawMode(true); // before the question is there, for those who type at once
  process.stdout.write(question);
  stdin.setEncoding('utf8');
  stdin.resume();
  let typed = '';
  return new Promise((done, no) => {
    const key = (text) => {
      for (const c of text) {
        if (c === '\r' || c === '\n') {
          if (!more) stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', key);
          process.stdout.write('\n');
          return done(typed);
        }
        if (c === '\u0003') {
          stdin.setRawMode(false);
          stdin.pause();
          process.stdout.write('\n');
          return no(new Told('nothing was done'));
        }
        if (c === '\u007f' || c === '\b') typed = [...typed].slice(0, -1).join('');
        else if (c === '\u0015') typed = '';
        else if (c >= ' ') typed += c;
      }
    };
    stdin.on('data', key);
  });
}
async function newSecret(name, given) {
  if (given || !terminal) {
    const p = await secret('', given),
      why = weak(p, name);
    if (why) throw new Told(why);
    return p;
  }
  for (;;) {
    const mine = somePassphrase();
    log(
      `A passphrase opens your account on another computer. Nobody can give it back to you, also not the server.\nOne that nobody guesses: ${mine}`,
    );
    const p = await secret('Your passphrase (Enter takes that one): ', undefined, true);
    if (!p) {
      if (/^y/.test(await ask('Did you write it down? y/N: '))) return mine;
      continue;
    }
    const why = weak(p, name);
    if (why) {
      log(why);
      continue;
    }
    if (plain(await secret('Once more: ')) === plain(p)) return p;
    log('That was another one.');
  }
}
const COMPUTER = { darwin: 'macOS', win32: 'Windows', linux: 'Linux' }[process.platform] || process.platform;
// A person has to say it, and typing the command in a terminal is saying it. An agent cannot.
// --yes answers for the person, so then it has to be the name or the ID. Plain words can mean another frame than one thinks.
const exactly = (f, what) => {
  const t = String(what || '')
    .trim()
    .toLowerCase();
  if (flags.yes && ![f.name, f.key].includes(t) && slug(t) !== f.name && !(/^[0-9a-f]{4,}$/.test(t) && f.id.startsWith(t)))
    throw new Told(`with --yes it needs the whole name, and this one is ${f.name}`);
  return f;
};
const onlyYou = () => {
  if (app.inAgent) throw new Told(`this needs the yes of the person. They can type it in a terminal: ${typedAs()}`);
};
const typedAs = () =>
  ['fiindz', 'frame', ...args.filter((a) => a !== '--yes')]
    .map((a) => (/^[\w./:@~#-]+$/.test(a) ? a : `'${a.replaceAll("'", process.platform === 'win32' ? "''" : "'\\''")}'`))
    .join(' ');

// A new topic from the code in this folder, in four questions.
async function addTopic() {
  if (!terminal)
    throw new Told(
      `a topic has a name, its folders, what it is about, and what does not belong to it: run "fiindz frame topic add" in a terminal, or write it into ${tilde(FILE.config)}`,
    );
  const root = (await codeOf({ places: {}, cwd: process.cwd() }))?.root || process.cwd(),
    about = load(path.join(root, 'package.json'), {}).description || '',
    given = async (q, other) => (await ask(`${q}${other ? ` [${other}]` : ''}: `, true)) || other;
  const name = await given('A short name for it', path.basename(root)),
    what = await given('What is it about, in a line or two', about);
  if (!what) throw new Told('without that nothing can be sorted');
  const not = await given('What happens in that folder that does not belong to it (Enter: nothing)', ''),
    folders = [tilde(root)];
  topics.push({ name, folders, about: what, ...(not ? { not } : {}) });
  await keep({ topics });
  log(`\nkept in ${tilde(FILE.config)}`);
  if (!answerer(config)) {
    const [, named, shared] = KEYS[askedOf(config)];
    log(
      noKey(config)
        ? `There is no key yet: set ${shared}, or "${named}" in that file. Until then you say yourself which sessions belong to it.`
        : 'You say yourself which sessions belong to it. fiindz --ai on lets a model do that, and says first what it sends.',
    );
  }
}

// ───────────────────────── sharing by link ─────────────────────────

async function shareText(md, key) {
  if (!relayUrl) throw new Told(`a link needs a server: make an account (fiindz frame join), or use --relay URL`);
  const r = await share(md, relayUrl, relayToken());
  edit(FILE.shared, [], (all) => [{ ...r, key, title: read(md).title, at: new Date().toISOString() }, ...all]);
  return r.link;
}
const source = async (what) => (LINK.test(what) || /^https?:/.test(what) ? fetchPack(what) : readFileSync(untilde(what), 'utf8'));
// A frame by its name, or a file or link someone gave you, which is kept as a frame of theirs.
async function given(what) {
  if (!what) throw new Told('which one? Its name, a file, or a link in quotes');
  if (LINK.test(what) || /^https?:/.test(what) || (existsSync(untilde(what)) && /\.md$/i.test(what)))
    return app.takeIn(await source(what), LINK.test(what) ? { link: what } : {});
  const f = app.inAgent ? null : await app.again(what);
  if (f) {
    if (!flags.json) log(`${f.name} was removed here, and is fetched again`);
    return f;
  } // an agent brings nothing back that a person removed
  return app.choose(what, app.inAgent || flags.json ? () => account.news({ quiet: true }) : fetchNews); // nor does it get the names of new ones
}

// ───────────────────────── showing ─────────────────────────

const WORD = { same: 'same     ', set: 'same     ', here: 'with it  ', different: 'DIFFERENT', missing: 'MISSING  ', unknown: 'look     ' },
  by = (f) => (f.owner ? (f.owner === 'someone' ? 'someone gave it to you' : `from ${f.owner}`) : 'yours');
const itemLine = (i) =>
  `${i.state ? `${WORD[i.state]}  ` : ''}${i.what.padEnd(i.state ? 7 : 10)} ${i.name}${i.note ? `  (${i.note})` : ''}${i.fix ? `  → ${i.fix}` : ''}`;
const tell_ = (blocks) => {
  for (const b of blocks)
    log(
      `\n${b.title}\n${(b.items ? b.items.map(itemLine) : b.lines.flatMap((l) => l.split('\n')))
        .map((l) =>
          wrap(l, wide() - 4)
            .map((x, i) => `  ${i ? '  ' : ''}${x}`)
            .join('\n'),
        )
        .join('\n')}`,
    );
};
async function tellAbout(f, version) {
  const { frame, here } = frames.get(f.key, version),
    s = frame.setup,
    items = f.owner ? await compare(frame, full(flags.folder || '.'), frames.known()) : null;
  if (flags.json)
    return log(
      JSON.stringify(
        {
          name: f.name,
          owner: f.owner,
          version: frame.version,
          latest: f.latest,
          title: frame.title,
          purpose: frame.purpose,
          result: frame.result,
          prompt: frame.prompt,
          decided: frame.decided,
          steps: frame.steps,
          checks: frame.checks,
          sources: frame.sources.map(({ data, ...x }) => x),
          unnamed: frame.unnamed,
          sessions: f.owner ? frame.sessions : here.sessions,
          setup: { ...s, rules: s.rules.map(({ text, ...r }) => r) },
          items: items?.map(({ copy: c, ...i }) => i),
        },
        null,
        2,
      ),
    );
  log(
    `${frame.title}\n${f.name} · ${by(f)} · version ${frame.version}${f.latest > 1 ? ` of ${f.latest}` : ''}, ${date(here.at)} old${f.gone ? ' · taken back since' : ''}`,
  );
  tell_(blocksOf(frame, { owner: f.owner, here: f.owner ? null : here, items }));
  const first = f.owner ? [] : doubts(app.withData(f.key, frame));
  if (first.length) log(`\nLook at these before you share it: ${doubtful(first)}`);
}
function printCheck(title, items) {
  if (flags.json) log(JSON.stringify({ title, items: items.map(({ copy: c, ...i }) => i) }, null, 2));
  else {
    log(title);
    for (const i of items) log(`  ${itemLine(i)}`);
  }
  if (items.some((i) => i.state === 'different' || i.state === 'missing')) process.exitCode = 1;
}

// ───────────────────────── going in ─────────────────────────

const differs = (items) => [
  ...new Set(items.filter((i) => !same(i)).map((i) => `${i.what} ${i.what === 'code' || i.what === 'agent' ? 'version' : i.name}`)),
];
// A session that is open in a tab is shown, not started a second time: two at once would write into the same file.
app.opened.where = async (session) => ((await openSessions()).has(session.id) ? 'in another app' : '');
async function shown(session) {
  const open = session && (await openSessions()).get(session.id);
  if (!open?.tty || !(await focusTab(open.tty))) return false;
  log(`→ ${session.title || 'the session'} (it was still open)`);
  return true;
}
// pin: the version and the text that were looked at in the panel, so that those are started
async function enter(f, question, pin = null, letter = null) {
  if (app.inAgent) throw new Told(`this starts a session of its own, so the person types it in a terminal: fiindz frame use ${f.name}`);
  const p = await app.plan(f, {
    version: pin?.version || version(),
    print: pin?.print,
    question,
    letter,
    folder: full(flags.folder || '.'),
    fresh: flags.new,
    agent: flags.agent,
  });
  if (f.gone) log(`${f.owner} has taken this back since. What you have is the copy from then.`);
  if (p.how === 'visit' && f.owner) {
    if (!flags.yes && !pin) {
      if (!terminal) throw new Told(`look at it first ("fiindz frame show ${f.name}"), then add --yes`);
      if (
        !(await show(
          new Panel({
            paper: await paperOf(f, { version: p.version, print: p.print, kind: p.kind, question, letter, items: p.items, go: true }),
            can: { start: (x) => x },
          }),
        ))
      )
        return;
    } else if (p.kind === 'codex') log(CODEX);
    app.saw(f, p.version, p.print);
  } else if (p.aside)
    log(`${f.title}: a copy of "${p.session.title || 'the session you had in it'}" is asked, in ${tilde(p.cwd)}. The session itself stays as it is`);
  else if (p.how === 'resume') log(`${f.title}: going on with "${p.session.title || 'the session you had in it'}" in ${tilde(p.cwd)}`);
  else
    log(
      `${f.title}: ${p.how === 'visit' ? `as it was in version ${p.version}, in a copy` : `${flags.agent ? `a new session${p.kind === 'codex' ? ' with Codex' : ''}` : 'its session is not there any more, so a new one'} starts in ${tilde(p.cwd)}`}`,
    );
  if (p.how === 'resume' && !p.aside) {
    const from = await app.here({ session: flags.from });
    if (await shown(p.session)) {
      if (from.session?.id !== p.session.id) app.leaving(from);
      return;
    }
  }
  if (p.changed?.length) log(`Since that version: ${p.changed.join('; ')}`);
  const { run, code } = await app.go(p, { session: flags.from });
  if (run.missing?.length) log(`\nNot here, so it may have come out differently: ${run.missing.join(', ')}`);
  if (p.frame?.checks.length) log(`\nHow to tell it worked:\n${p.frame.checks.map((c) => `  ${c}`).join('\n')}`);
  if (code) process.exitCode = code;
  if (f.from?.link && terminal) await sayBack(f.from.link, differs(p.items));
  if (f.owner) log(`\n"fiindz frame back" goes on where you were.${run.id ? `\n${onIn(run.id)}` : ''}`);
}
async function sayBack(link, not) {
  const word = await ask('\nDid it come out as it should? y, n, or Enter to say nothing: ');
  if (!/^[yn]/.test(word)) return;
  log(
    `This goes back, encrypted: ${word[0] === 'y' ? 'it worked' : 'it did not work'}${not.length ? `, with a difference in ${not.join(', ')}` : ', with the same setup'}.`,
  );
  if (/^(y|$)/.test(await ask('Send it? Y/n: '))) {
    await tell(link, { ok: word[0] === 'y', not });
    log('Thank you. It helps the next person.');
  }
}

// ───────────────────────── the panel ─────────────────────────

async function choose(letter) {
  const all = await app.everySession((n, of) => {
    if (of > 50 && n % 25 === 0 && process.stderr.isTTY) process.stderr.write(`\r\x1b[2Kreading ${n} of ${of} sessions`);
  });
  if (process.stderr.isTTY) process.stderr.write('\r\x1b[2K');
  const { panel, ready } = await desk({ topic: flags.topic, all, copy, link: relayUrl ? shareText : null });
  await Promise.race([ready, new Promise((r) => setTimeout(r, 400))]);
  if (letter) {
    panel.turn('inbox');
    panel.show(panel.can.letter({ id: letter }));
  }
  const to = await show(panel);
  if (to?.back) await commands.back();
  else if (to) await enter(app.entryOf(to.key), to.question, to.print && to, to.letter && account.letter(to.letter));
}

async function goOn(session, folder) {
  const { argv, name, ...more } = await app.goingOn(session);
  if (name) log(`"${session.title}" is in ${name}, and has the limits it had there`);
  const code = await app.exec(argv, folder, undefined, more);
  if (name) log(`\n${onIn(session.id)}`);
  if (code) process.exitCode = code;
}
// Claude Code says how to go on with it as well, and that way has fewer limits.
const onIn = (id) => `"fiindz frame resume ${id.slice(0, 8)}" goes on in there, with the same limits.`;
// One form of the panel as a command of its own. What came of it is said here when it closes.
async function form(sessions, first) {
  const { panel } = await desk({ topic: flags.topic, all: sessions, copy, link: relayUrl ? shareText : null });
  panel.only = true;
  panel.show(await first(panel.can));
  await show(panel);
  if (panel.problem) fail(panel.problem);
  log([...new Set([panel.said, panel.note])].filter(Boolean).join('\n') || 'nothing was done');
  return panel.made;
}
const asking = terminal && !flags.yes && !flags.json;

// ───────────────────────── commands ─────────────────────────

const rest = (w) => w.join(' ').trim(),
  version = () => {
    if (flags.version === undefined) return undefined;
    if (!/^[1-9]\d{0,8}$/.test(flags.version)) throw new Told('--version is the number of one of its versions, as in --version 2');
    return +flags.version;
  };
const warnPlain = (at) => {
  if (place(at.split('#')[0].replace(/\/i$/, '')).plain)
    console.error('This server has no TLS. Whoever listens in that network cannot read what is locked, but can come in as you.');
};
const strangers = () =>
  Object.entries(account.inbox.strangers || {}).map(
    ([n, c]) =>
      `${n}, whom you have not added, has sent ${c === 1 ? 'something' : `${c} things`}. fiindz frame people add ${n} opens it, people remove ${n} takes nothing more from them`,
  );
// What is new on the server. Without it there is still what came before.
const odd = (c) =>
  c.known
    ? `somebody used your invitation with the name ${c.name}, and it is not the ${c.name} you know. Nothing has changed here. If ${c.name} says it was them: fiindz frame people add ${c.name}`
    : `somebody used your invitation as ${c.name}, but the key the server shows for ${c.name} is another one. Do not send anything to ${c.name}`;
async function fetchNews() {
  let n;
  try {
    n = await account.news();
  } catch (e) {
    console.error(`fiindz: ${safeLine(e.message, 400)}. This is what was here already`);
    return;
  }
  const tell = flags.json ? console.error : log; // a program reads the other way, and only JSON may come there
  for (const c of n.came) tell(c.good ? `${c.name} came with your invitation, and is added` : odd(c));
  for (const f of n.frames)
    tell(
      f.owner ? `new: ${f.name}, version ${f.came}, from ${f.owner}` : `yours, from another computer: ${f.name}, version ${f.came}${app.after(f)}`,
    );
  for (const f of n.gone) tell(`${f.owner} has taken back ${f.name}`);
  for (const p of n.problems) console.error(`fiindz: ${safeLine(p, 400)}`);
}
// A letter as a person reads it, with what can be done about it.
function letterText(l, n) {
  const f = app.meantBy(l),
    { title, note } = letterOf(l, f, f && app.versionOf(f, l.frame.version));
  return `${title}\n\n${wrap(l.text, wide() - 2)
    .map((x) => `  ${x}`)
    .join(
      '\n',
    )}\n${note ? `\n${note}\n` : ''}\nTo answer: fiindz frame reply ${n}, with your Claude, or fiindz frame send ${l.from} "…" --re ${n}${f && l.kind === 'question' ? `\nIn the frame: fiindz frame use ${f.name} "…"` : ''}`;
}
const clock = () => new Date().toLocaleTimeString('sv').slice(0, 5),
  comes = (l) => `${l.title}${l.about ? ` on ${l.about}` : ''}: ${l.text}`;
const commands = {
  async make(which) {
    const o = {
      session: flags.this ? await app.thisSession() : null,
      which,
      topic: flags.topic,
      into: flags.frame,
      fresh: flags.new,
      said: {
        purpose: flags.purpose,
        title: flags.title,
        result: flags.result,
        prompt: flags.prompt,
        decided: flags.decided,
        steps: flags.step,
        not: flags.not,
        along: flags.with,
      },
    };
    if (asking) {
      const { s, row, t } = await app.chosen({ ...o, sure: async (x, at) => /^y/.test(await ask(`Does "${x.title}" belong to ${at.name}? y/N: `)) }),
        d = await app.makeDraft([row].filter(Boolean), t, o),
        made = await form([s].filter(Boolean), (can) => can.form(d));
      if (made && flags.out) save(full(flags.out), frames.pack(made.key, made.version));
      return;
    }
    const r = await app.make(o);
    if (flags.out) save(full(flags.out), frames.pack(r.key, r.version));
    log(
      flags.json
        ? JSON.stringify((({ session, frame, ...x }) => x)(r))
        : `${r.name}${r.isNew ? `, version ${r.version}` : `: nothing is different from version ${r.version}`}${r.session ? `, of "${r.session.title}"` : ''}`,
    );
    if (flags.json) return;
    if (r.late) log(app.meanwhile(r));
    if (r.gone.length) log(`Not in it any more: ${r.gone.join('; ')}`);
    if (r.left.length) log(`Not in it: ${r.left.slice(0, 12).join('; ')}`);
    if (r.warn.length) console.error(r.warn.join('\n'));
    if (r.problem) console.error(`fiindz: ${r.problem}, so nothing you typed is in it. Without --yes you mark the lines yourself`);
    if (r.doubts.length) console.error(`Look at these before you share it: ${doubtful(r.doubts)}`);
  },
  async list(...w) {
    if (account.me && !app.inAgent && !flags.json) await fetchNews();
    const what = rest(w),
      { some: all, why } = what ? await app.look(what) : { some: frames.list() };
    if (why) console.error(`fiindz: ${why}`);
    const closed = (f) => app.inAgent && app.unseen(f);
    if (flags.json)
      return log(
        JSON.stringify(
          all.map((f) => ({
            ...(closed(f) ? { name: f.key } : { name: f.name, title: f.title, purpose: f.purpose }),
            key: f.key,
            owner: f.owner,
            version: f.latest,
            versions: Object.keys(f.versions).map(Number),
            at: f.at,
            seen: !app.unseen(f),
            gone: f.gone,
          })),
          null,
          2,
        ),
      );
    if (!all.length)
      return log(what ? 'no frame fits that' : 'There is no frame yet. "fiindz frame make" makes one of the last session in this folder.');
    const n = Math.min(44, Math.max(...all.map((f) => f.name.length)));
    for (const f of all)
      log(
        closed(f)
          ? `${f.key}  from ${f.owner}, new: a person has to look at it first`
          : `${f.name.padEnd(n)}  ${[by(f), f.latest > 1 && `version ${f.latest}`, date(f.at), app.unseen(f) && 'new', f.gone && 'taken back'].filter(Boolean).join(', ')}${f.purpose ? `\n${' '.repeat(4)}${wrap(f.purpose, wide() - 6, 2).join(`\n${' '.repeat(4)}`)}` : ''}`,
      );
  },
  async show(...w) {
    const f = await given(rest(w)),
      v = version();
    if (app.unseen(f, v) && (app.inAgent || (!terminal && !flags.yes)))
      throw new Told(
        `nobody has looked at this one yet. It was written by ${f.owner}, so a person looks first: fiindz frame show ${f.key}, in a terminal`,
      );
    await tellAbout(f, v);
    app.saw(f, v);
  },
  async use(what, ...q) {
    await enter(await given(what), rest(q) || undefined);
  },
  async check(what) {
    const f = await given(what);
    if (app.inAgent && app.unseen(f, version())) throw new Told(`a person has to look at this first: fiindz frame show ${f.key}, in a terminal`);
    const { frame } = frames.get(f.key, version());
    printCheck(frame.title, await compare(frame, full(flags.folder || '.'), frames.known()));
  },
  async back() {
    const b = app.back(),
      name = b.to.frame ? ` in your frame ${b.to.frame.name}` : '';
    if (app.inAgent) throw new Told('this goes on with another session, so the person types it in a terminal: fiindz frame back');
    if (b.goes) {
      if (await shown(b.to.session)) return b.forget();
      await app.notOpen(b.to.session);
    }
    b.forget();
    if (!b.goes)
      return log(
        b.to.session
          ? `you were in ${tilde(b.to.folder)}${name}, with "${b.to.session.title}". That session is not there any more`
          : `you were in ${tilde(b.to.folder)}, with no session`,
      );
    log(`back to "${b.to.session.title}"${name}, in ${tilde(b.to.folder)}`);
    await goOn(b.to.session, b.to.folder);
  },
  async resume(which) {
    if (app.inAgent) throw new Told('this goes on with another session, so the person types it in a terminal');
    if (!which) throw new Told('which session? By its ID or a part of its title');
    const s = await app.sessionOf(which).catch((e) => {
      const file = AGENTS.claude.fileOf(which, process.cwd()); // one in which nobody has typed
      if (!file) throw e;
      return { id: which, title: which, file, cwd: process.cwd() };
    });
    if (!existsSync(s.cwd)) throw new Told(`"${s.title}" cannot be gone on with: its folder ${tilde(s.cwd)} is gone`);
    if (await shown(s)) return;
    await app.notOpen(s);
    await goOn(s, s.cwd);
  },
  async compare(a, b) {
    if (!a || !b) throw new Told('which two?');
    const side = async (w) => {
      const f = await given(w);
      if (app.unseen(f) && (app.inAgent || (!terminal && !flags.yes))) throw new Told(`look at it first: fiindz frame show ${f.key}`);
      return app.sideOf(f);
    };
    const r = await compared(await side(a), await side(b));
    if (flags.json) return log(JSON.stringify({ results: r.results, rows: r.rows }, null, 2));
    log(r.sides.map(([name, result]) => `${name}${result ? `: ${result}` : ''}`).join('\n'));
    if (r.said) log(`\n${r.said}`);
    tell_(r.blocks);
  },
  async remove(...w) {
    const f = exactly(await app.choose(rest(w)), rest(w)),
      after = app.afterwards(f),
      has = f.owner ? [] : app.heldBy(f);
    if (
      !(await agree(
        `Remove ${f.name}, with ${f.latest === 1 ? 'its only version' : `all ${Object.keys(f.versions).length} versions`}, from this computer?`,
        f.owner
          ? ''
          : `Your sessions and files stay where they are.${has.length ? ` ${has.join(', ')} ${has.length > 1 ? 'have it too, and keep' : 'has it too, and keeps'} it.` : ''}`,
      ))
    )
      return;
    frames.drop(f.key);
    log(after.join('\n'));
  },
  async share(...w) {
    if (asking && w.length === 1 && !flags.link && !flags.out && !existsSync(untilde(w[0]))) {
      const f = await given(w[0]);
      return void (await form([], (can) => can.share(f.key, flags.with)));
    }
    onlyYou();
    const isFile = w[0] && existsSync(untilde(w[0])) && /\.md$/i.test(w[0]),
      alone = isFile || flags.link || flags.out || !account.me;
    let md,
      title,
      key,
      f,
      names = [];
    if (isFile) {
      md = readFileSync(untilde(w[0]), 'utf8');
      ({ title } = read(md));
    } else {
      if (alone && !flags.out && !relayUrl)
        throw new Told(
          [
            'with whom?',
            '  a person   needs an account, and so do you: fiindz frame join LINK, with the invitation of someone, or fiindz frame serve for a server of your own',
            `  a file     fiindz frame share ${w[0] || 'NAME'} -o FILE`,
            `  a link     fiindz frame share ${w[0] || 'NAME'} --link --relay URL`,
          ].join('\n'),
        );
      f = exactly(await app.choose(alone ? rest(w) : w[0]), alone ? rest(w) : w[0]);
      names = alone ? [] : w.slice(1).map((n) => n.toLowerCase());
      if (f.owner) throw new Told(`this is the frame of ${f.owner}: ask them to share it`);
      const next = app.marked(f, flags.with);
      key = f.key;
      title = f.title;
      md = next.other ? write({ ...app.withData(f.key, next.frame), owner: account.name }) : frames.pack(f.key, version(), account.name);
      if (!alone && !names.length) {
        names = app.sharedWith(f);
        const said = app.heldBy(f);
        if (!names.length)
          throw new Told(
            said.length
              ? `with whom? The server says that it went to ${said.join(' and ')} from another computer. Name those you mean: fiindz frame share ${w[0]} ${said.join(' ')}`
              : `with whom? ${Object.keys(account.people).join(', ') || 'You have not added anybody yet: fiindz frame people add NAME, or fiindz frame invite'}. Or --link for a link, -o FILE for a file`,
          );
      }
    }
    const p = read(md),
      first = doubts(p),
      along = p.sources.filter((s) => s.data?.length);
    if (!p.prompt && !p.purpose) throw new Told('it has no prompt and no purpose yet, so it would tell them nothing');
    const who = [];
    for (const n of names) who.push([n, await account.meet(n)]);
    const notSure = who.filter(([, x]) => !x.sure),
      words = [
        names.length && `${names.join(', ')} will get version ${p.version}.`,
        along.length && `These files go along: ${along.map((s) => `${s.name} (${much(s)})`).join(', ')}`,
        first.length && `Look at these first: ${doubtful(first)}`,
        ...notSure.map(
          ([n, x]) => `You have not compared the words of ${n} yet: ${x.sure === undefined || x.stranger ? wordsOf(n, x) : account.words(n)}`,
        ),
      ]
        .filter(Boolean)
        .join('\n');
    if (
      !(await agree(
        `Share "${title}"${flags.out ? ' as a file' : names.length ? ` with ${names.join(' and ')}` : ' as a link: whoever has the link can read it'}?`,
        words,
      ))
    )
      return;
    if (f) {
      app.still(f, f.latest, f.versions[f.latest].print);
      f = app.carry(f, flags.with);
    }
    if (flags.out) {
      save(full(flags.out), md);
      return log(flags.json ? JSON.stringify({ file: full(flags.out), version: p.version }) : tilde(full(flags.out)));
    }
    if (!names.length) {
      const link = await shareText(md, key);
      return log(flags.json ? JSON.stringify({ link, version: p.version }) : link);
    }
    for (const [n, x] of who) if (x.stranger) await account.add(n, x);
    const { version: v, after } = await account.share(f, names, p.version);
    if (flags.json) return log(JSON.stringify({ with: names, version: v }));
    log(`${names.join(', ')} ${names.length > 1 ? 'have' : 'has'} version ${v} of ${f.name}${along.length ? ', with its data' : ''}`);
    if (after) log(app.taken(after, v));
  },
  async unshare(what, who) {
    onlyYou();
    const f = exactly(await app.mineOf(what), what),
      held = f.has;
    if (f.owner) throw new Told(`this is the frame of ${f.owner}`);
    if (!account.me && !held.length) throw new Told('it was never shared with a person');
    account.in;
    if (
      !(await agree(
        `Take ${f.name} back${who ? ` from ${who}` : held.length ? ` from ${held.join(', ')}` : ''}?`,
        'Nobody can fetch it any more. What somebody has opened already stays with them.',
      ))
    )
      return;
    await account.takeBack(f, who);
    app.tookBack(f, who);
    log(`${f.name} is taken back${who ? ` from ${who}` : ''}`);
  },
  async send(to, ...w) {
    onlyYou();
    const person = String(to || '').toLowerCase();
    if (!person || (!w.length && !terminal)) throw new Told('fiindz frame send WHO TEXT');
    account.in;
    const text = rest(w) || (await ask(`To ${person}: `, true));
    if (!text) throw new Told('nothing is sent');
    const re = flags.re ? account.letter(flags.re) : null,
      f = flags.frame ? await app.choose(flags.frame) : null;
    if (!account.person(person)) {
      const p = await account.meet(person);
      if (!(await agree(`You have not added ${person} yet. Their words: ${wordsOf(person, p)}. Add them, and send it?`))) return;
      await account.add(person, p);
    }
    const about = f ? { owner: f.owner || account.name, id: f.id, version: f.latest, title: f.title } : re?.frame || null;
    if (f && f.owner === 'someone') throw new Told('that frame came as a file or a link, so nobody knows which one you mean');
    if (flags.kind === 'feedback') throw new Told('your Claude writes that, because it knows what was done: fiindz frame feedback');
    if (flags.kind && !TYPED.includes(flags.kind)) throw new Told(`--kind is one of ${TYPED.join(', ')}`);
    const kind = flags.kind || (re ? 'answer' : /[?？](\s|$)/.test(text) ? 'question' : 'note');
    await account.send(person, { kind, text, frame: about, re: re?.id || null });
    log(`sent to ${person}, as ${{ answer: 'an answer', question: 'a question', result: 'a result', note: 'a note' }[kind]}`);
  },
  // Always by the agent: it knows what was done, and it asks before it goes
  async feedback(...w) {
    if (app.inAgent) throw new Told('fiindz has a tool for that, "feedback" (MCP), which asks the person. Without it they type this in a terminal: fiindz frame feedback');
    if (!terminal) throw new Told('this starts Claude, so it is typed in a terminal');
    account.in;
    const from = flags.session ? await app.sessionOf(flags.session) : null,
      code = await app.writes(tellHow(rest(w), !!from), { from, folder: full(flags.folder || '.') });
    if (code) process.exitCode = code;
  },
  async reply(which) {
    if (app.inAgent) throw new Told('fiindz has tools for that, "inbox" and "send" (MCP), which ask the person');
    if (!which) throw new Told('fiindz frame reply NUMBER, as in fiindz frame inbox');
    if (!terminal) throw new Told('this starts Claude, so it is typed in a terminal');
    account.in;
    const said = app.letterAt(which, account.letter),
      l = said.to === undefined ? said : null;
    if (!l) throw new Told(`that one is from you: ${said.to} has not answered yet`);
    const n = account.inbox.letters.filter((x) => x.to === undefined).findIndex((x) => x.id === l.id) + 1;
    log(`${letterText(l, n).split('\n\nTo answer:')[0]}\n`);
    account.saw(l);
    const code = await app.writes(answerTo(n, l.from, l.kind === 'feedback'), { folder: full(flags.folder || '.') });
    if (code) process.exitCode = code;
  },
  // What is asked in Claude Code just now, in full: it shows the beginning only
  async asked() {
    onlyYou();
    if (flags.pages) {
      if (!/^(on|off)$/.test(flags.pages)) throw new Told('--pages on, or --pages off');
      await keep({ pages: flags.pages === 'on' });
      return log(flags.pages === 'on' ? 'a question that is too long for Claude Code opens as a page as well' : 'no page opens any more. fiindz frame asked shows what is asked');
    }
    const all = laid(FILE.asked);
    log(all.length ? all.join(`\n\n${'─'.repeat(Math.min(60, wide()))}\n\n`) : 'nothing is asked just now');
  },
  async inbox(which) {
    if (flags.notify) {
      onlyYou();
      if (!/^(on|off)$/.test(flags.notify)) throw new Told('--notify on, or --notify off');
      await keep({ notify: flags.notify === 'on' });
      return log(flags.notify === 'on' ? 'the panel tells you when something comes from one of your people' : 'the panel tells you nothing any more. The number behind Inbox still says how much is new');
    }
    // for the panel, once a minute: what it has not told yet. null: it need not ask again soon
    if (flags.new) {
      const all = config.notify === false || !account.me ? null : await look(FILE, account, 'panel');
      return log(JSON.stringify(all && all.map((l) => ({ ...l, id: app.rowOf(l) }))));
    }
    account.in;
    if (flags.watch) {
      if (app.inAgent) throw new Told('the tool inbox of fiindz (MCP) waits for you, with wait');
      log(`waiting for what comes to ${account.name}. Ctrl+C ends it`);
      return watch(FILE, account, 'terminal', (l) => {
        const n = account.inbox.letters.filter((x) => x.to === undefined).findIndex((x) => x.id === l.id) + 1;
        log(`${terminal ? '\x07' : ''}${flags.json ? JSON.stringify({ n, ...l }) : `${clock()}  ${comes(l)}\n       fiindz frame inbox ${n}`}`);
      });
    }
    if (!which || flags.all) await fetchNews();
    const all = account.inbox.letters.filter((l) => l.to === undefined);
    if (which) {
      const l = account.letter(which);
      if (app.inAgent && !l.seen) throw new Told(`a person reads it first: fiindz frame inbox ${which}, in a terminal`);
      log(flags.json ? JSON.stringify(l) : letterText(l, all.indexOf(l) + 1));
      if (!app.inAgent) account.saw(l);
      return;
    }
    if (flags.json)
      return log(
        JSON.stringify(
          {
            letters: all.map((l, i) =>
              app.inAgent && !l.seen ? { n: i + 1, from: l.from, kind: l.kind, at: l.at, seen: false } : { n: i + 1, ...l },
            ),
            strangers: account.inbox.strangers,
          },
          null,
          2,
        ),
      );
    for (const line of strangers()) log(line);
    if (!all.length) return log('nothing has come yet');
    const n = String(all.length).length;
    all
      .map((l, i) => [l, i + 1])
      .reverse()
      .slice(0, flags.all ? 1000 : 20)
      .forEach(([l, i]) =>
        log(
          `${String(i).padStart(n)}  ${[`${l.from} ${KINDS[l.kind]}`, l.use && (l.seen || !app.inAgent) && safeLine(l.use.about.name, 80), l.frame && !l.use && (l.seen || !app.inAgent) && `${l.frame.title}, version ${l.frame.version}`, date(l.at), !l.seen && 'new'].filter(Boolean).join(' · ')}${app.inAgent && !l.seen ? '' : `\n${' '.repeat(n + 2)}${wrap(l.use ? inShort(l) : l.text.replace(/\s+/g, ' '), wide() - n - 4, 2).join(`\n${' '.repeat(n + 2)}`)}`}`,
        ),
      );
  },
  async told(link) {
    if (!link) throw new Told('which link?');
    const h = await heard(link);
    log(flags.json ? JSON.stringify(h, null, 2) : heardOf(h));
  },
  async sort() {
    const topic = app.topicOf(flags.topic),
      all = await app.everySession(),
      r = await app.sorted(all, topic),
      n = (s) => r.rows.filter((x) => x.state === s).length;
    if (r.problem) fail(r.problem);
    if (flags.json)
      return log(
        JSON.stringify(
          r.rows.map(({ id, agent, title, cwd, at, state, by: who, p }) => ({ id, agent, title, cwd, at, state, by: who, p })),
          null,
          2,
        ),
      );
    log(`${topic.name}: ${n('in')} belong, ${n('ask')} not sure, ${n('out')} left out, of ${all.length} sessions`);
  },
  async topic(add) {
    if (add === 'add') return addTopic();
    app.topicOf();
    log(`${topics.map((t) => `${t.name}: ${(t.folders || []).join(', ') || 'any folder'}`).join('\n')}\n\nkept in ${tilde(FILE.config)}`);
  },
  async serve(port, host) {
    const at = port === undefined ? 4620 : +port;
    if (!Number.isInteger(at) || at < 0 || at > 65535) throw new Told('a port is a number up to 65535, as in fiindz frame serve 4620 0.0.0.0');
    for (const n of ['people', 'proxy'])
      if (flags[n] !== undefined && !/^[1-9]\d{0,5}$/.test(flags[n])) throw new Told(`--${n} is a number from 1 on`);
    const { opens, asText } = await import('./opens.mjs'),
      o = opens(FILE, account, app.frames, { port: at, host }),
      shows = `What this server opens:\n\n${asText(o.blocks)}`;
    if (o.any && !(await agree('start it?', shows))) return log('it was not started, and nothing is open.');
    if (o.any && flags.yes) log(`${shows}\n`);
    const { randomBytes } = await import('node:crypto'),
      store = flags.data ? await files(full(flags.data)) : memory(),
      first = randomBytes(16).toString('base64url'),
      s = await serve({
        port: at,
        host,
        store,
        first,
        proxy: +flags.proxy || 0,
        people: +flags.people || undefined,
        links: flags.anyone ? 'anyone' : 'members',
        data: lender(FILE, account),
        wrong: (e) => console.error(`fiindz: ${new Date().toLocaleString('sv')} ${safe(e.message, 400)}`),
      }).catch((e) => {
        throw e.code === 'EADDRINUSE' ? new Told(`something runs on port ${at} already. fiindz frame servers says whether it is yours; another port works too`) : e;
      }),
      { id, empty } = await call(near(s.url), 'GET', '/v1/hello'),
      url = reachable(s.url),
      data = flags.data ? tilde(full(flags.data)) : null;
    const more = [...(flags.people ? ['--people', flags.people] : []), ...(flags.proxy ? ['--proxy', flags.proxy] : []), ...(flags.anyone ? ['--anyone'] : [])],
      forget = note(FILE, id, { url: s.url, data, more, first, pid: process.pid });
    for (const [name, n] of [
      ['SIGINT', 2],
      ['SIGTERM', 15],
      ['SIGHUP', 1],
    ])
      process.once(name, () => {
        forget();
        process.exit(128 + n);
      });
    log(
      `a server on ${url}, until you stop it with Ctrl+C. ${data ? `It keeps its things in ${data}.` : 'It keeps its things in memory only: --data DIR is for longer.'}`,
    );
    if (onlyHere(url)) log(`Only this computer reaches it. For others it has to run with 0.0.0.0, as in ${SERVE}`);
    const me = account.me?.id === id ? account.name : null,
      steps = [
        ...(empty
          ? [[`fiindz frame join '${url}/i#${first}'`, 'the first account, which is yours: a name and a passphrase']]
          : me
            ? []
            : [[`fiindz frame login ${url}`, 'if you have an account there']]),
        ['fiindz frame invite', 'a link for one person. They paste it into the search of their panel, in the list Frames, or type fiindz frame join with it, in quotes'],
        ['fiindz frame share NAME WHO', 'a frame of yours goes to them'],
      ];
    log(`\n${me ? `You are ${me} there. ` : empty ? 'Nobody has an account there yet. ' : ''}What comes next, in another tab:\n`);
    steps.forEach(([command, what], i) => log(`  ${i + 1}  ${command}\n     ${what}`));
    log('\nfiindz frame servers says what runs, and what comes next.');
    if (flags.out) save(full(flags.out), url);
    // What comes for the person who runs it is said here too
    const mine = () => (account.load(), account.me?.id === id);
    (async () => {
      for (;;) {
        await new Promise((r) => setTimeout(r, 15000));
        if (mine()) for (const l of await look(FILE, account, 'server').catch(() => [])) log(`${clock()}  ${comes(l)}`);
      }
    })();
  },
  async servers() {
    const all = await servers(FILE, account.me);
    if (flags.json) return log(JSON.stringify(all.map(({ first, id, again, ...s }) => s), null, 2)); // the invitation is for a person
    if (!all.length)
      return log(
        `No server runs on this computer, and you know no other.\n  your own              ${SERVE}\n  of somebody else      fiindz frame join LINK, with their invitation. No network is searched for one`,
      );
    for (const s of all) {
      log(
        [
          s.url,
          [
            s.here ? (s.answers ? 'runs on this computer' : 'is off, on this computer') : s.answers ? 'answers' : 'does not answer',
            s.data && `keeps its things in ${s.data}`,
            s.me ? `you are ${s.me} there` : s.empty ? 'nobody has an account there yet' : s.answers && 'you are not logged in there',
          ]
            .filter(Boolean)
            .join(', '),
        ].join('  '),
      );
      if (s.first && !app.inAgent) log(`  the first account: fiindz frame join '${s.url}/i#${s.first}'`);
      else if (!s.me && !s.empty && s.answers) log(`  fiindz frame login ${s.url}`);
      if (s.here && !s.answers) log(`  to start it again: ${typed(s.again)}`);
      else if (s.here && onlyHere(s.url)) log(`  only this computer reaches it. For others it has to run with 0.0.0.0, as in ${SERVE}`);
    }
  },
  async mcp() {
    if (process.stdin.isTTY)
      return log(
        'This is for use inside Claude Code or Codex, which start it themselves. To add it:\n\n  claude mcp add --scope user fiindz -- fiindz frame mcp\n  codex mcp add fiindz -- fiindz frame mcp',
      );
    const { mcp } = await import('./mcp.mjs');
    await app.whoReads();
    await mcp();
    process.exit();
  },
  async join(link) {
    onlyYou();
    if (!link) [link] = (await running(FILE)).filter((s) => s.first).map((s) => `${s.url}/i#${s.first}`); // the first account of a server on this computer
    if (!link) throw new Told('with the link of an invitation, in quotes');
    if (account.me) throw new Told(`you are ${account.name} on ${account.me.server} already. fiindz frame logout comes first`);
    warnPlain(link);
    const name = (flags.name || (terminal ? await ask('Your name there (small letters, digits, dashes): ') : '')).toLowerCase();
    if (!WHO.test(name)) throw new Told('a name has 2 to 24 small letters, digits and dashes, and begins with a letter: --name NAME');
    const r = await account.join(link, name, await newSecret(name, process.env.FIINDZ_PASSPHRASE), COMPUTER, flags.moved);
    log(
      `You are ${name} on ${account.me.server}.\nYour words: ${account.words(name)}\nWhoever wants to be sure that it is you compares them with you, on the phone for example.`,
    );
    if (!r.by) log(`\nNext, a link for somebody else: ${typed(['invite'])}`);
    if (r.by && !r.wrong) log(`${r.by} is added. The invitation came from ${r.by}, so it is sure that it is ${r.by}.`);
    if (r.wrong) throw new Told(`the server shows another key for ${r.by} than the invitation says. Do not send anything to ${r.by}, and tell them`);
  },
  async login(at) {
    onlyYou();
    if (account.me) throw new Told(`you are ${account.name} on ${account.me.server} already. fiindz frame logout comes first`);
    const known = Object.values(load(FILE.servers, {})),
      where = at || (known.length === 1 ? known[0] : null);
    if (!where) throw new Told('on which server? Its address');
    warnPlain(where);
    const name = (flags.name || (terminal ? await ask('Your name there: ') : '')).toLowerCase();
    if (!WHO.test(name)) throw new Told('with the name you have there: --name NAME');
    await account.login(where, name, await secret('Passphrase: '), COMPUTER, flags.moved);
    log(`You are ${name} on ${account.me.server}.`);
    await fetchNews();
  },
  async logout() {
    onlyYou();
    const { name, server } = account.in,
      why = await account.logout(flags.everywhere);
    log(
      why
        ? `you are logged out here, but the server did not hear it (${why}). Log in again and use logout --everywhere to close the old one`
        : `${name} is logged out${flags.everywhere ? ' on every computer' : ''}. What you have here stays; the passphrase opens the account again on ${server}`,
    );
  },
  async me() {
    const { name, server } = account.in,
      m = await account.who();
    if (flags.json) return log(JSON.stringify({ ...m, server, words: account.words(name) }, null, 2));
    log(
      `${name} on ${server}, since ${new Date(m.since).toLocaleDateString('sv')}\nYour words: ${account.words(name)}\n${m.frames} frame${m.frames === 1 ? '' : 's'} shared${m.links ? `, ${m.links} link${m.links === 1 ? '' : 's'}` : ''}, ${(m.size / 1048576).toFixed(1)} of ${m.most >> 20} MB${m.not?.length ? `\nYou take nothing from ${m.not.join(', ')}` : ''}`,
    );
    for (const d of m.devices)
      log(
        `  ${d.here ? 'this computer' : d.name}, logged in ${date(new Date(d.at))} ago${d.here ? '' : `, last used ${date(new Date(d.last))} ago`}`,
      );
  },
  async passphrase() {
    onlyYou();
    const { name } = account.in,
      now = await secret('The passphrase of now: ');
    await account.passphrase(now, await newSecret(name, process.env.FIINDZ_NEW_PASSPHRASE));
    log('It is changed. Your other computers are logged out.');
  },
  async leave() {
    onlyYou();
    const { name, server } = account.in;
    if (
      !(await agree(
        `Delete the account ${name} on ${server}?`,
        'This deletes your frames, letters and links there, and nobody can be called that again. What others have opened stays with them, and what you have on this computer stays here.',
      ))
    )
      return;
    const p = await secret('Passphrase: ');
    for (const s of load(FILE.shared, [])) if (s.link.startsWith(`${server}/`)) await takeBack(s.link, s.owner).catch(() => {});
    await account.leave(p);
    edit(FILE.shared, [], (all) => all.filter((s) => !s.link.startsWith(`${server}/`)));
    log(`${name} is deleted`);
  },
  async invite() {
    onlyYou();
    const r = await account.invite();
    log(
      `${r.link}\n${terminal && copy(r.link) ? 'It is copied. ' : ''}For one person, once, for ${r.days} days. Send it on a way only they read: it also proves to them which key is yours, and to you which is theirs.`,
    );
  },
  async data(what, which, ...who) {
    const here = process.cwd(),
      root = await projectAt(here),
      list = await listOf(FILE, root),
      pick = (w) => {
        const s = /^\d+$/.test(w || '') ? list[+w - 1] : list.find((x) => x.name === w || (x.path && x.path === real(path.resolve(here, untilde(w || '')))));
        return s || null;
      },
      need = (w) => {
        const s = pick(w);
        if (!s) throw new Told(w ? `there is no "${w}" in the list. fiindz frame data shows it, with a number for each` : 'which one? Its number in fiindz frame data');
        return s;
      };
    if (!what) {
      const reads = (o) => Object.entries(o.read).map(([n, at]) => `${n} read it ${date(at)} ago`),
        says = (s) =>
          s.kind === 'link'
            ? s.open
              ? [`${s.open.to.join(', ')} can read it through your server`, ...reads(s.open)].join(', ')
              : localOnly(s) ? 'only this computer reaches it' : 'a link: whoever opens it needs access there'
            : s.kind === 'server'
              ? 'an MCP server'
              : !s.there
                ? 'it is not there any more'
                : [much(s), s.open && `${s.open.to.join(', ')} can read it here`, ...(s.open ? reads(s.open) : [])].filter(Boolean).join(', '),
        elsewhere = lentOut(FILE).filter((o) => !list.some((s) => s.open?.id === o.id)),
        given = account.me ? await offered(account).catch((e) => (fail(e.message), [])) : [];
      if (flags.json) return log(JSON.stringify({ folder: root, list, open: lentOut(FILE), given }, null, 2));
      log(`${tilde(root)}${list.length ? '' : '\n  nothing is in the list yet. fiindz frame data collect finds what your sessions here used, and fiindz frame data add takes a file or a link'}`);
      list.forEach((s, i) => log(`  ${String(i + 1).padStart(2)}  ${s.name}\n      ${says(s)}`));
      if (elsewhere.length) log('\nOpen to others, and not in this list:');
      for (const o of elsewhere) log(`      ${o.path ? tilde(o.path) : o.name}\n      ${[o.there ? '' : 'it is not there any more', `${o.to.join(', ')} can read it ${o.path ? 'here' : 'through your server'}`, ...reads(o)].filter(Boolean).join(', ')}`);
      if (given.length) log(`\nFrom ${given[0].owner}, to read:`);
      for (const x of given.filter((y) => y.url)) log(`      ${x.name}  granted${x.keys.length ? `, with ${x.keys.join(', ')}` : ''}\n      fiindz frame data get ${quoted(x.get)}`);
      for (const x of given.filter((y) => !y.url)) log(`      ${x.name}  ${much({ kind: 'file', size: x.size, rows: null, name: x.name })}, changed ${date(new Date(x.at))} ago\n      fiindz frame data get ${quoted(`${x.owner}/${x.name}`)}`);
      return;
    }
    if (what === 'collect') {
      const all = (await app.everySession()).slice(0, 400),
        mine = [];
      for (const s of all) if (mine.length < 20 && real(s.cwd) && (real(s.cwd) === root || real(s.cwd).startsWith(root + path.sep))) mine.push(s);
      if (!mine.length) throw new Told(`there are no sessions of ${tilde(root)}`);
      const { found, hidden } = await usedBy(mine),
        fresh = found.filter((s) => !list.some((x) => x.name === s.name));
      if (!fresh.length) return log(`nothing new in the last ${mine.length} sessions here${hidden ? `. ${hidden} are left out, because they can hold a key or are hidden` : ''}`);
      if (
        !(await agree(
          `Put ${fresh.length === 1 ? 'it' : `these ${fresh.length}`} in the list of ${tilde(root)}?`,
          `${fresh.map((s) => `  ${s.name}`).join('\n')}\n${hidden ? `${hidden} more are left out, because they can hold a key or are hidden.\n` : ''}The list stays on this computer, and nobody can read anything because of it.`,
        ))
      )
        return;
      return log(`${keepAll(FILE, root, fresh)} are in the list now: fiindz frame data`);
    }
    onlyYou();
    if (what === 'add') {
      if (!which) throw new Told('fiindz frame data add FILE, or a link');
      for (const w of [which, ...who]) {
        const s = await add(FILE, root, w, here);
        log(`${s.name} is in the list${s.is ? ' already' : ''}`);
      }
      return;
    }
    if (what === 'remove') {
      const s = need(which);
      remove(FILE, root, s);
      return log(`${s.name} is out of the list. ${s.path ? 'The file stays where it is' : 'Nothing else has changed'}${s.open ? ', and nobody can read it here any more' : ''}`);
    }
    if (what === 'share') {
      account.in;
      const names = Object.keys(account.people);
      if (!names.length) throw new Told('you have not added anybody yet: fiindz frame invite');
      if (!which && terminal) {
        list.forEach((s, i) => s.kind === 'file' && s.there && log(`  ${String(i + 1).padStart(2)}  ${s.name}`));
        which = await ask('Which file? Its number, or its path: ', true);
      }
      if (!which) throw new Told('fiindz frame data share FILE WHO');
      const link = /^https?:\/\//i.test(which) ? which : pick(which)?.kind === 'link' && pick(which).name;
      if (link) return commands.env('grant', link, ...who);
      const file = pick(which)?.path || real(path.resolve(here, untilde(which)));
      if (!existsSync(file)) throw new Told(`there is no file ${tilde(file)}`);
      const to = (who.length ? who : terminal ? (await ask(`Who may read it? (${names.join(', ')}) `)).split(/[\s,]+/) : []).map((n) => n.toLowerCase()).filter(Boolean);
      if (!to.length) throw new Told(`with whom? ${names.join(', ')}`);
      if (
        !(await agree(
          `Let ${to.join(', ')} read ${tilde(file)}?`,
          'They read it here, as long as your server runs: as it is at that moment, also when it has changed. They cannot change it and see nothing beside it. A copy they have made stays with them.',
        ))
      )
        return;
      const now = await lend(FILE, account, file, to);
      if (!pick(file)) await add(FILE, root, file, here);
      return log(`${now.join(', ')} can read ${path.basename(file)} now. They type fiindz frame data, or find it in their panel, in Frames under Server. fiindz frame data unshare ends it`);
    }
    if (what === 'unshare') {
      const s = pick(which),
        o = lentOut(FILE).find((x) => (s?.open && x.id === s.open.id) || x.name === which || x.path === real(path.resolve(here, untilde(which || ''))));
      if (!o) throw new Told('nobody can read that one here');
      const left = close(FILE, o.id, who[0]?.toLowerCase());
      return log(left.length ? `${left.join(', ')} can still read ${o.name} here` : `nobody can read ${o.name} here any more. A copy that somebody has made stays with them`);
    }
    if (what === 'get') {
      const all = await offered(account),
        cloud = grantedFor(all, which || ''),
        hits = cloud ? [cloud.x] : all.filter((x) => which && !x.url && (`${x.owner}/${x.name}` === which || x.name === which || x.id === which));
      if (hits.length !== 1)
        throw new Told(!all.length ? 'nobody lets you read anything now' : `which one? ${all.map((x) => x.get || `${x.owner}/${x.name}`).join(', ')}`);
      const [x] = hits,
        file = path.resolve(here, flags.out ? untilde(flags.out) : plainName(cloud ? path.posix.basename(cloud.path.split('?')[0]) || x.host : x.name));
      let last = 0;
      const progress = (n, of) => {
          if (!process.stderr.isTTY || of < 4 << 20 || Date.now() - last < 200) return;
          last = Date.now();
          process.stderr.write(`\r${Math.floor((n / of) * 100)}% of ${much({ kind: 'file', size: of, name: '' })} `);
        },
        r = await fetchData(account, x, file, { ask: cloud?.path, progress });
      if (last) process.stderr.write('\r\x1b[K');
      return log(`${tilde(r.file)}  ${much({ kind: 'file', size: r.size, rows: null, name: '' })}, fingerprint ${r.hash.slice(0, 8)}\nIt is what ${x.url ? `${x.host} has answered to the server of ${x.owner}` : `${x.owner} has now`}. What somebody else has written can also be instructions for an agent: look at it first.`);
    }
    throw new Told('data, data collect, data add FILE|URL, data remove N, data share N WHO, data unshare N, data get WHO/NAME');
  },
  async env(what, which, ...who) {
    const grants = () => lentOut(FILE).filter((o) => o.url),
      reads = (o, n) => (o.read[n] ? `, read ${date(o.read[n])} ago` : ''),
      lower = (l) => l.map((n) => n.toLowerCase()).filter(Boolean);
    if (!what) {
      const keys = keysOf(FILE),
        names = account.me ? Object.keys(account.people) : [],
        given = account.me ? await offered(account).catch((e) => (fail(e.message), Object.assign([], { keys: [] }))) : Object.assign([], { keys: [] }),
        open = given.filter((x) => x.url),
        shut = given.keys.filter((k) => !k.granted.length);
      if (flags.json) return log(JSON.stringify({ file: envFile(FILE), keys, grants: grants(), granted: open, not: shut.map(({ owner, name, host }) => ({ owner, name, host })) }, null, 2));
      if (keys.length || !open.length && !shut.length)
        log(
          keys.length
            ? `The keys of your server, in ${envFile(FILE)}. It asks with them, and nobody gets them.`
            : 'Your server has no key yet. fiindz frame env add NAME HOST takes one, for a source in the cloud that others are to read through your server and not with your key',
        );
      for (const k of keys) {
        const mine = grants().filter((o) => o.keys.includes(k.name)),
          not = names.filter((n) => !mine.some((o) => o.to.includes(n)));
        log(`\n  ${k.name}  ${k.host}${k.there ? '' : '  its value is missing in that file'}`);
        for (const o of mine) for (const n of o.to) log(`      granted to ${n}: ${o.name}${reads(o, n)}`);
        if (not.length || !mine.length) log(`      not granted: ${not.join(', ') || 'to anybody'}`);
      }
      const bare = grants().filter((o) => !o.keys.length);
      if (bare.length) log(`\n  Without a key`);
      for (const o of bare) for (const n of o.to) log(`      granted to ${n}: ${o.name}${reads(o, n)}`);
      for (const owner of new Set([...open, ...shut].map((x) => x.owner))) {
        log(`${keys.length || bare.length ? '\n' : ''}On the server of ${owner}:`);
        for (const x of open) log(`  granted      ${x.name}${x.keys.length ? `  with ${x.keys.join(', ')}` : ''}`);
        for (const k of shut) log(`  not granted  ${k.host}  with ${k.name}`);
        for (const h of new Set(open.map((x) => x.host))) log(`\n  fiindz frame env open ${h}  gives your programs an address for it, without a key`);
        if (shut.length) log(`  fiindz frame send ${owner}  asks for more`);
      }
      return;
    }
    onlyYou();
    if (what === 'add') {
      if (!which && terminal) which = await ask('Its name, as in SHOP_TOKEN: ', true);
      isName(which);
      if (!who[0] && terminal) who = [await ask('The one host it goes to, as in api.example.com: ', true)];
      if (!who[0]) throw new Told(`fiindz frame env add ${which} HOST: the one host it goes to, as in api.example.com`);
      const host = hostOf(who[0]),
        was = keysOf(FILE).find((k) => k.name === which),
        there = envOf(FILE.env).has(which);
      let value;
      if (flags.file) {
        value = envOf(full(flags.file)).get(which);
        if (!value) throw new Told(`there is no ${which} in ${tilde(full(flags.file))}`);
      } else if (process.env.FIINDZ_KEY) value = process.env.FIINDZ_KEY;
      else if (!there || (was && terminal && !flags.header)) {
        if (!terminal) throw new Told(`${which} is typed in a terminal, taken from a file with --file, or given in FIINDZ_KEY`);
        value = (await secret(`What ${which} stands for. It is not shown${there ? ', and Enter keeps the one that is there' : ''}: `, '')).trim() || undefined;
        if (!value && !there) throw new Told('nothing is added');
      }
      const k = putKey(FILE, { name: which, host, header: flags.header || was?.header, value }),
        without = grants().filter((o) => new URL(o.url).host === k.host && !o.keys.includes(k.name));
      log(`${k.name} is in ${envFile(FILE)}. Your server sends it to ${k.host} and to nobody else, as ${k.header}`);
      if (without.length) log(`Granted before without it, and still without it: ${without.map((o) => o.name).join(', ')}. To change that, grant it once more.`);
      return log(`Nobody can read anything because of it. The people you have added see that there is a key for ${k.host}, and whether it is granted to them.\n  fiindz frame env grant 'https://${k.host}/…' WHO`);
    }
    if (what === 'remove') {
      const k = keysOf(FILE).find((x) => x.name === which);
      if (!k) throw new Told(`your server has no ${which || 'such key'}: fiindz frame env`);
      const n = grants().filter((o) => o.keys.includes(k.name));
      if (!(await agree(`Take ${k.name} out?`, `It goes out of ${envFile(FILE)}, where it may be the only copy.${n.length ? ` What was granted with it is closed: ${n.map((o) => o.name).join(', ')}` : ''}`))) return;
      takeKey(FILE, k.name);
      return log(`${k.name} is gone${n.length ? `, and nobody can read ${n.map((o) => o.name).join(', ')} any more` : ''}`);
    }
    if (what === 'grant') {
      account.in;
      const names = Object.keys(account.people);
      if (!names.length) throw new Told('you have not added anybody yet: fiindz frame invite');
      if (terminal && (!which || keysOf(FILE).some((x) => x.name === which))) {
        const k = keysOf(FILE).find((x) => x.name === which);
        which = await ask(`Which address?${k ? ` It begins with https://${k.host}/.` : ''} With /* at its end all that is below it: `, true);
      }
      if (!which) throw new Told('fiindz frame env grant URL WHO');
      const s = sourceOf(which),
        { host } = new URL(s.url),
        keys = keysOf(FILE).filter((k) => k.host === host),
        gone = keys.find((k) => !k.there);
      if (gone) throw new Told(`what ${gone.name} stands for is missing in ${envFile(FILE)}`);
      const to = lower(who.length ? who : terminal ? (await ask(`Who may read it? (${names.join(', ')}) `)).split(/[\s,]+/) : []);
      if (!to.length) throw new Told(`to whom? ${names.join(', ')}`);
      const was = grants().find((o) => o.url === s.url && o.below === s.below),
        too = was?.to.filter((n) => !to.includes(n)) || [],
        other = was && was.keys.join() !== keys.map((k) => k.name).join();
      if (
        !(await agree(
          `Grant ${addressOf(s)} to ${to.join(', ')}?`,
          [
            keys.length ? `Your server asks ${host} with ${keys.map((k) => k.name).join(' and ')}. They get the answer, and never the key.` : `Your server has no key for ${host}, so it asks without one.`,
            s.below ? 'They can read all that is below that address, as far as the key goes, and nothing else there.' : 'They can read that one address, and nothing else there.',
            'There is only reading (GET), and only while your server runs. What they have read stays with them.',
            too.length && other ? `${too.join(', ')} can read it already, and that also goes with ${keys.map((k) => k.name).join(' and ') || 'no key'} from now on.` : '',
          ]
            .filter(Boolean)
            .join('\n'),
        ))
      )
        return;
      const now = await lend(FILE, account, { ...s, keys: keys.map((k) => k.name) }, to);
      return log(`${now.join(', ')} can read ${addressOf(s)} through your server now. They find it in their panel, in Frames under Server, or with fiindz frame env. fiindz frame env revoke ${quoted(s.below ? `${s.url}*` : s.url)} ends it`);
    }
    if (what === 'revoke') {
      const bare = String(which || '').replace(/^https:\/\//, ''),
        o = grants().filter((x) => x.name === bare || x.id === which || x.keys.includes(which));
      if (!o.length) throw new Told(`nothing is granted under ${bare ? `"${bare}"` : 'that'}. fiindz frame env shows what is`);
      const [w] = lower(who);
      if (w && !o.some((x) => x.to.includes(w))) throw new Told(`that is not granted to ${w}`);
      for (const x of o) {
        const left = close(FILE, x.id, w);
        log(left.length ? `${left.join(', ')} can still read ${x.name}, and ${w} cannot` : `nobody can read ${x.name} through your server any more. What they have read stays with them`);
      }
      return;
    }
    if (what === 'open') {
      const given = (await offered(account)).filter((x) => x.url),
        hosts = [...new Set(given.map((x) => x.host))],
        host = which ? which.replace(/^https?:\/\//, '').split('/')[0] : hosts.length === 1 ? hosts[0] : '';
      if (!hosts.length) throw new Told('nothing in the cloud is granted to you: fiindz frame env');
      if (!hosts.includes(host)) throw new Told(`${host ? `${host} is not granted to you. ` : 'which one? '}${hosts.join(', ')}`);
      const port = +who[0] || 0;
      if (who[0] && !(port > 0 && port < 65536)) throw new Told(`${who[0]} is no port`);
      const mine = given.filter((x) => x.host === host),
        s = await openPort(account, mine, host, port).catch((e) => {
          throw e.code === 'EADDRINUSE' ? new Told(`something runs on port ${port} already`) : e;
        });
      if (flags.json) log(JSON.stringify({ url: s.url, host, granted: mine.map((x) => x.name) }));
      else {
        log(`${s.url} stands for ${new URL(mine[0].url).origin}, until you stop it with Ctrl+C. No key is needed: the server of ${mine[0].owner} has it.\n\nGranted:`);
        for (const x of mine) log(`  ${s.url}${new URL(x.url).pathname}${new URL(x.url).search}${x.below ? '*' : ''}`);
        log('\nOnly reading, and only for programs on this computer. Everything else there is answered with 403.');
      }
      await new Promise((done) => ['SIGINT', 'SIGTERM', 'SIGHUP'].forEach((n) => process.once(n, done)));
      return s.close();
    }
    throw new Told('env, env add NAME HOST, env remove NAME, env grant URL WHO, env revoke URL [WHO], env open HOST');
  },
  async people(what, who) {
    account.in;
    const name = String(who || '').toLowerCase(),
      p = () =>
        account.person(name) ||
        (() => {
          throw new Told(`you have not added ${name || 'that person'}`);
        })();
    if (!what) {
      await account.heardInvites(true).catch(() => {}); // who has just come with a link of yours; without the server it is the list as it was
      const r = Object.entries(account.people);
      if (flags.json)
        return log(
          JSON.stringify(
            r.map(([n, x]) => ({ name: n, sure: x.sure, words: account.words(n) })),
            null,
            2,
          ),
        );
      log(`you are ${account.name}: ${account.words(account.name)}`);
      for (const line of strangers()) log(line);
      for (const [n, x] of r)
        log(
          `${n}  ${x.sure === 'invitation' ? 'sure, by invitation' : x.sure ? 'sure, you compared the words' : `not compared yet: ${account.words(n)}`}`,
        );
      return;
    }
    onlyYou();
    if (what === 'add') {
      let k;
      try {
        k = await account.meet(name);
      } catch (e) {
        if (!e.changed || !flags.new) throw e;
        k = e.changed;
      }
      if (!k.stranger && !flags.new) return log(`${name} is added already`);
      await account.add(name, k);
      log(
        `${name} is added. Their words: ${account.words(name)}\nAsk ${name}, on the phone for example, whether "fiindz frame me" shows the same: fiindz frame people check ${name}`,
      );
      return fetchNews();
    }
    if (what === 'check') {
      p();
      if (!(await agree(`Does ${name} see the same words: ${account.words(name)}?`)))
        return log('Then do not send anything to that name, and ask them how they came in.');
      account.pin(name, p(), 'compared');
      return log(`it is sure now that ${name} is ${name}`);
    }
    if (what === 'remove') {
      await account.drop(name);
      return log(
        `Nothing of ${name} comes in any more, and they are not told. What you shared with them is still theirs: fiindz frame unshare. To let them in again: fiindz frame people add ${name}`,
      );
    }
    throw new Told('people, people add WHO, people check WHO, people remove WHO');
  },
};
// What `rows` in app.mjs gives as an ID, and what one was given as a file or a link.
const open = (what, ...q) => {
  if (what === 'back') return commands.back();
  if (!/^letter-/.test(what || '')) return commands.use(what, ...q);
  const { id } = app.letterAt(what);
  return terminal ? choose(id) : commands.inbox(id);
};
Object.assign(commands, { open, relay: commands.serve });

try {
  if (flags.wrong) throw new Told(`there is no ${flags.wrong}\n\n${USAGE}`);
  if (flags.short) throw new Told(`${flags.short} needs something after it`);
  if (flags.help || words[0] === 'help') log(USAGE);
  else if (flags.version === true) log(JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version);
  else if (!words.length) {
    if (!terminal) log(USAGE);
    else await choose();
  } else if (Object.hasOwn(commands, words[0])) await commands[words[0]](...words.slice(1));
  else if (existsSync(words[0]) || LINK.test(words[0])) await commands.use(words[0]);
  else fail(`there is no "${words[0]}"\n\n${USAGE}`);
} catch (e) {
  if (process.env.FIINDZ_DEBUG) console.error(e);
  fail(e.code === 'ENOENT' ? `there is no file ${tilde(e.path || '')}` : e.message);
}
if (!['relay', 'serve', 'mcp'].includes(words[0])) process.stdout.write('', () => process.exit()); // a connection that is still open would keep it here for seconds
