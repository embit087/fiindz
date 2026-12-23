// A question that fiindz asks inside Claude Code or Codex, and all of what it is about. Claude Code shows three lines of it and knows no
// key for the rest. What does not fit there would be sent, or read, without anybody having seen it. So it stands on a page of its own as
// well, which opens in the browser while the question waits. Without a browser it is a command in another terminal.
import { spawn } from 'node:child_process';
import { chmodSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as win from '../win.mjs';
import { besidePage } from './beside.mjs';
import { launch } from './start.mjs';
import { safe } from './text.mjs';

const LINES = 3, // what Claude Code shows of a question
  WIDE = 76; // letters in a line of a small window
// A letter of Chinese takes the place of two
const wide = (s) => [...s].reduce((n, c) => n + (c.codePointAt(0) > 0x10ff ? 2 : 1), 0),
  high = (t) => t.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(wide(l) / WIDE)), 0);
export const CUTS = /^claude-code/i; // the programs that show only the beginning

// q: ask: the question, in a line. look: what to look at first. body: all of it. end: what Accept does. more: whether end says anything
// that the question does not: then it is never left out. blocks: the body as a page shows it
export const whole = (q) => `${[q.ask, ...(q.look || [])].join('\n')}\n\n${q.body}\n\n${q.end}`;
// → the question in a few lines, or null when it does not fit into them
export function brief(q) {
  const t = [q.ask, ...(q.look || []), ...q.body.split('\n').filter((l) => l.trim())].join('\n');
  return [`${t}\n${q.end}`, ...(q.more ? [] : [t])].find((x) => high(x) <= LINES) || null;
}
export const pointed = (q, opened) =>
  [
    q.ask,
    opened ? 'All of it is on the page that has just opened.' : 'All of it, in another terminal: fiindz frame asked',
    ...(q.look?.length ? [q.look.join(' ')] : []),
    `${q.body}\n\n${q.end}`,
  ].join('\n');

const pageOf = (q, agent) =>
  besidePage(
    [
      { title: `${agent} asks you`, lines: [q.ask], kind: 'said', ink: 'accent' },
      ...(q.look?.length ? [{ title: 'Look at this first', lines: q.look, ink: 'start' }] : []),
      ...(q.blocks || [{ title: '', lines: [q.body] }]),
      ...(q.box ? [{ title: `If you tick “${q.box.title}”`, lines: [q.box.all] }] : []),
      { title: '', lines: [q.end, `You answer in ${agent}. This page is only for reading.`], ink: 'faint' },
    ],
    q.ask,
  );
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
};
const waiting = (dir) => {
  let names = [];
  try {
    names = readdirSync(dir);
  } catch {
    /* nothing was asked yet */
  }
  for (const n of names) if (!alive(parseInt(n, 10))) rmSync(path.join(dir, n), { force: true });
  return names.filter((n) => alive(parseInt(n, 10)));
};
let n = 0;
// → { file, away }: the page, and what takes it away once there is an answer
export function lay(dir, q, agent) {
  waiting(dir);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  chmodSync(dir, 0o700);
  const at = path.join(dir, `${process.pid}-${++n}`),
    put = (kind, t) => writeFileSync(`${at}.${kind}`, t, { mode: 0o600 });
  put('html', pageOf(q, agent));
  put('txt', `${whole(q)}${q.box ? `\n\n${q.box.title}: ${q.box.all}` : ''}\n`);
  return { file: `${at}.html`, away: () => ['html', 'txt'].forEach((k) => rmSync(`${at}.${k}`, { force: true })) };
}
export const laid = (dir) =>
  waiting(dir)
    .filter((f) => f.endsWith('.txt'))
    .map((f) => safe(readFileSync(path.join(dir, f), 'utf8'), 20000).trimEnd());

// A program that ends at once has said whether it went well, and one that stays is the browser itself.
const starts = ([file, args, more = {}]) =>
  new Promise((done) => {
    const c = spawn(file, args, { stdio: 'ignore', detached: true, ...more });
    c.on('error', () => done(false));
    c.on('exit', (code) => done(code === 0));
    setTimeout(() => done(true), 5000).unref();
    c.unref();
  });
// BROWSER is what other programs go by too: a program, or none. → whether it is on the screen of whoever sits here
export async function opens(page, browser) {
  const own = process.env.BROWSER,
    url = pathToFileURL(page).href;
  if (own === 'none' || process.env.SSH_CONNECTION || process.env.SSH_TTY) return false;
  if (own) {
    const [file, args, more] = launch([own, url]);
    if (await starts([file, args, { ...more, windowsHide: /\.(cmd|bat)$/i.test(own) }])) return true; // hidden is the shell of a script, and not a browser
  }
  if (process.platform === 'darwin') return starts(['/usr/bin/open', [...(browser ? ['-a', browser] : []), page]]);
  if (win.WINDOWS)
    return win.open([url], browser).then(
      () => true,
      () => false,
    );
  if (!process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) return false;
  return starts([browser || 'xdg-open', [url]]);
}
