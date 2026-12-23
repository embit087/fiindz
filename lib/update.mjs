// Is there a newer fiindz, and how does it get here? GitHub is asked for the latest release, and only when somebody types it (--update,
// --doctor) or has turned it on (--update daily). It is told nothing: it sees the address of the network and the name fiindz.
import { execFile, spawn } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { CACHE_DIR, readJSON, writeJSONAtomic } from './config.mjs';
import { WINDOWS } from './win.mjs';

const REPO = 'embit087/fiindz', SEEN = path.join(CACHE_DIR, 'update.json'), DAY = 24 * 3600e3;
const run = promisify(execFile);

// "v0.18.0" or "0.18.0" → [0, 18, 0], or null. What comes from outside goes into a command, so nothing else counts as a version.
export const numbers = (v) => /^v?(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/.exec(String(v ?? ''))?.slice(1).map(Number) || null;
export const newer = (a, b) => { const [x, y] = [numbers(a), numbers(b)], i = x?.findIndex((n, at) => n !== y?.[at]); return !!x && !!y && i >= 0 && x[i] > y[i]; };
export const notes = (version) => `https://github.com/${REPO}/releases/tag/v${version}`;

// → "0.18.0", the latest release. It is kept, so that --update daily has something to say without asking again
export async function latest({ wait = 8000 } = {}) {
  let r;
  try { r = await fetch(`${process.env.FIINDZ_RELEASES || 'https://api.github.com'}/repos/${REPO}/releases/latest`, { headers: { 'user-agent': 'fiindz', accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(wait) }); }
  catch { throw new Error('GitHub does not answer'); }
  if (!r.ok) throw new Error(r.status === 403 || r.status === 429 ? 'GitHub has been asked too often from this network: try again in an hour' : `GitHub answered HTTP ${r.status}`);
  const is = numbers((await r.json().catch(() => null))?.tag_name);
  if (!is) throw new Error('GitHub did not say which version is the latest');
  const version = is.join('.');
  try { writeJSONAtomic(SEEN, { at: Date.now(), version }); } catch { /* it is only asked once more */ }
  return version;
}
// For who has turned it on: once a day GitHub is asked, and in between what it said then counts. → a version newer than this one, or null
export async function daily(cfg, here, { wait = 1500 } = {}) {
  if (cfg.updates !== true) return null;
  let { at = 0, version } = readJSON(SEEN, {}) || {};
  if (!(Date.now() - at < DAY)) {
    version = await latest({ wait }).catch(() => version);
    try { writeJSONAtomic(SEEN, { at: Date.now(), version }); } catch { /* no harm */ } // without a network not with every command
  }
  return newer(version, here) ? version : null;
}

// How this fiindz got here: 'folder' it runs from a clone, so git brings what is new. 'npm' the install line of the README put it where the
// npm of this shell puts things. 'other' somewhere else: another package manager, or the npm of another Node.
export async function cameBy(self) {
  const root = path.resolve(path.dirname(realpathSync(self)), '..');
  if (existsSync(path.join(root, '.git'))) return { how: 'folder', root };
  try {
    const { stdout } = await npm(['root', '-g']);
    if (realpathSync(path.join(stdout.trim(), 'fiindz')) === root) return { how: 'npm', root };
  } catch { /* no npm here, or fiindz is not where it puts things */ }
  return { how: 'other', root };
}
// Windows starts npm.cmd only through cmd. Nothing in these words means anything to it.
const words = (args) => (WINDOWS ? [process.env.ComSpec || 'cmd.exe', ['/d', '/c', 'npm.cmd', ...args]] : ['npm', args]);
const npm = (args) => run(...words(args), { timeout: 30000, windowsHide: true });
const source = (version) => (WINDOWS ? ['install', '-g', '--allow-remote=all', `https://github.com/${REPO}/tarball/v${version}`] : ['install', '-g', '--allow-git=all', `github:${REPO}#v${version}`]);
export const installLine = (version) => [WINDOWS ? 'npm.cmd' : 'npm', ...source(version)].join(' ');
// → the code it ends with
export const install = (version) => new Promise((done) => {
  const [file, args] = words(source(version));
  spawn(file, args, { stdio: 'inherit' }).on('error', () => done(127)).on('close', (code) => done(code ?? 1));
});
