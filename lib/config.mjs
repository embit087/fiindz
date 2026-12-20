// Where fiindz keeps its things, its settings, and the one switch for AI, with who is asked and the key: the commands, the panel and
// the frames all go by what is here.
import { chmodSync, existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { SERVICES } from './ask.mjs';
import { tilde } from './tty.mjs';
import { WINDOWS } from './win.mjs';

const HOME = os.homedir();
export const CACHE_DIR = path.join(process.env.XDG_CACHE_HOME || path.join(HOME, '.cache'), 'fiindz');
export const CONFIG_DIR = path.join(process.env.XDG_CONFIG_HOME || path.join(HOME, '.config'), 'fiindz');
export const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json');

export const expand = (p) => (p === '~' ? HOME : p.startsWith('~/') || (WINDOWS && p.startsWith('~\\')) ? path.join(HOME, p.slice(2)) : p);
export const noMark = (text) => (WINDOWS ? text.replace(/^\uFEFF/, '') : text); // Windows PowerShell and old editors put one in front of UTF-8
export function readJSON(file, fallback) { try { return JSON.parse(noMark(readFileSync(file, 'utf8'))); } catch { return fallback; } }
export function writeJSONAtomic(file, data) {
  let mode;
  mkdirSync(path.dirname(file), { recursive: true });
  try { file = realpathSync(file); ({ mode } = statSync(file)); } catch {} // a link stays one, and a file that only you may read too
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, typeof data === 'string' ? data : JSON.stringify(data, null, 2), mode ? { mode } : {});
  if (mode) chmodSync(tmp, mode);
  return fs.rename(tmp, file);
}

// What is in the file. wrong: why it cannot be read
export function settings() {
  try {
    const c = existsSync(CONFIG_FILE) ? JSON.parse(noMark(readFileSync(CONFIG_FILE, 'utf8')).trim() || '{}') : {};
    if (!c || typeof c !== 'object' || Array.isArray(c)) throw new Error('it has to be one { }');
    return { c };
  } catch (e) { return { c: {}, wrong: `${tilde(CONFIG_FILE)} cannot be read: ${e.message}${/escape/i.test(e.message) ? '; every \\ in a path is written twice' : ''}` }; }
}
// Changes some of it. A file that cannot be read stays as it is.
export async function keep(change) {
  const { c, wrong } = settings();
  if (wrong) throw new Error(`${wrong}. Nothing is changed in it`);
  await writeJSONAtomic(CONFIG_FILE, `${JSON.stringify({ ...c, ...change }, null, 2)}\n`);
}

// Who is asked: "aiWith" in the settings, one of SERVICES, set by fiindz --ai gemini, jev or openai. A key alone never changes it.
export const askedOf = (cfg) => String(cfg.aiWith || 'openai').toLowerCase();
// Nothing goes to anybody until the person has turned it on (fiindz --ai on), also when a key is there.
export const aiOff = (cfg) => process.env.FIINDZ_AI === '0' || cfg.ai !== true || !SERVICES[askedOf(cfg)];
// The frames came later and send more than what people had said yes to: they wait for a yes of their own, to the same command.
export const aiForFrames = (cfg) => !aiOff(cfg) && cfg.aiFrames === true;

// Where the key is looked for: in the variable that is only for fiindz, in the file named in the settings (read at run time, never
// copied anywhere), then in the variable that other programs use too.
export const KEYS = {
  openai: ['FIINDZ_OPENAI_API_KEY', 'openaiKeyFile', 'OPENAI_API_KEY'],
  gemini: ['FIINDZ_GEMINI_API_KEY', 'geminiKeyFile', 'GEMINI_API_KEY'],
  jev: ['FIINDZ_JEV_API_KEY', 'jevKeyFile', 'TYPESAFE_API_KEY'],
};
export function keyFor(cfg, id = askedOf(cfg)) {
  const [own, named, shared] = KEYS[id] || KEYS.openai;
  let key = process.env[own] || '', source = key ? `env ${own}` : null, problem = null;
  if (!key && cfg[named]) {
    const file = expand(cfg[named]);
    try { key = readFileSync(file, 'utf8').trim(); source = tilde(file); }
    catch { problem = `cannot read ${named} ${tilde(file)}`; }
  }
  if (!key && process.env[shared]) { key = process.env[shared]; source = `env ${shared}`; }
  return { key, source, problem };
}
// Who decides about tabs, projects and frames: { id, name, model, key }, or null while AI is off. Without a key its key is ''.
// For this OpenAI may have a key of its own ("decisionsKeyFile").
export function decider(cfg, warn = () => {}) {
  if (aiOff(cfg)) return null;
  const id = askedOf(cfg), { name, model } = SERVICES[id];
  let key = '';
  if (id === 'openai' && !process.env.FIINDZ_OPENAI_API_KEY && cfg.decisionsKeyFile) {
    try { key = readFileSync(expand(cfg.decisionsKeyFile), 'utf8').trim(); }
    catch { warn(`cannot read decisionsKeyFile ${cfg.decisionsKeyFile}`); }
  }
  return { id, name, model, key: key || keyFor(cfg, id).key };
}
