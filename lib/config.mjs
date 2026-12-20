// Where fiindz keeps its things, its settings, and the one switch for AI, with who is asked and the key: the commands, the panel and
// the frames all go by what is here.
import { chmodSync, existsSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SERVICES } from './ask.mjs';
import { alone, patiently } from './frame/text.mjs';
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
  let mode = 0o600;
  mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  try { file = realpathSync(file); mode = statSync(file).mode & 0o777; } catch {} // a link stays one, and who may read it stays the same
  const tmp = `${file}.${process.pid}.tmp`;
  try { writeFileSync(tmp, typeof data === 'string' ? data : JSON.stringify(data, null, 2), { mode }); chmodSync(tmp, mode); patiently(() => renameSync(tmp, file)); }
  catch (e) { rmSync(tmp, { force: true }); throw e; }
}

// What is in the file. wrong: why it cannot be read
export function settings() {
  try {
    const c = existsSync(CONFIG_FILE) ? JSON.parse(noMark(readFileSync(CONFIG_FILE, 'utf8')).trim() || '{}') : {};
    if (!c || typeof c !== 'object' || Array.isArray(c)) throw new Error('it has to be one { }');
    return { c };
  } catch (e) { return { c: {}, wrong: `${tilde(CONFIG_FILE)} cannot be read: ${e.message}${/escape/i.test(e.message) ? '; every \\ in a path is written twice' : ''}` }; }
}
// Changes some of it, or what a function makes of what is in it now. Two fiindz at once wait for each other. A file that cannot be read stays as it is.
export async function keep(change) {
  alone(CONFIG_FILE, () => {
    const { c, wrong } = settings();
    if (wrong) throw new Error(`${wrong}. Nothing is changed in it`);
    writeJSONAtomic(CONFIG_FILE, `${JSON.stringify({ ...c, ...(typeof change === 'function' ? change(c) : change) }, null, 2)}\n`);
  });
}

// Who is asked: "ai" in the settings is one of SERVICES, or true for OpenAI. fiindz --ai gemini, jev or openai sets it; a key alone never does.
// Before 0.17 there was only OpenAI, and such a fiindz takes a name for off. "aiWith" says who it was the last time, also while it is off.
export const askedOf = (cfg) => String((typeof cfg.ai === 'string' && cfg.ai) || cfg.aiWith || 'openai').toLowerCase();
export const aiOn = (cfg) => (cfg.ai === true || typeof cfg.ai === 'string') && !!SERVICES[askedOf(cfg)];
// Nothing goes to anybody until the person has turned it on (fiindz --ai on), also when a key is there.
export const aiOff = (cfg) => process.env.FIINDZ_AI === '0' || !aiOn(cfg);
// The frames came later and send more than what people had said yes to: they wait for a yes of their own, to the same command.
export const aiForFrames = (cfg) => !aiOff(cfg) && cfg.aiFrames === true;

// Where the key is looked for: in the variable that is only for fiindz, in the file named in the settings (read at run time, never
// copied anywhere), then in the variable that other programs use too.
export const KEYS = {
  openai: ['FIINDZ_OPENAI_API_KEY', 'openaiKeyFile', 'OPENAI_API_KEY'],
  gemini: ['FIINDZ_GEMINI_API_KEY', 'geminiKeyFile', 'GEMINI_API_KEY'],
  jev: ['FIINDZ_JEV_API_KEY', 'jevKeyFile', 'TYPESAFE_API_KEY'],
};
// With anything else in it, such as a second line, the error of the request would show all of it.
const only = (text) => { const key = text.trim(); return !key || /^[\x21-\x7e]+$/.test(key) ? key : null; };
export function keyFor(cfg, id = askedOf(cfg)) {
  const [own, named, shared] = KEYS[id] || KEYS.openai;
  let problem = null;
  const from = (text, source) => { const key = only(text); if (key === null) problem ||= `${source} has to hold the key and nothing else`; return key ? { key, source, problem: null } : null; };
  const file = cfg[named] && expand(String(cfg[named])), read = () => { try { return readFileSync(file, 'utf8'); } catch { problem ||= `cannot read ${named} ${tilde(file)}`; return ''; } };
  return from(process.env[own] || '', `env ${own}`) || (file && from(read(), tilde(file))) || from(process.env[shared] || '', `env ${shared}`) || { key: '', source: null, problem };
}
// Who decides about tabs, projects and frames: { id, name, model, key }, or null while AI is off. Without a key its key is ''.
// For this OpenAI may have a key of its own ("decisionsKeyFile").
export function decider(cfg, warn = () => {}) {
  if (aiOff(cfg)) return null;
  const id = askedOf(cfg), { name, model } = SERVICES[id];
  let key = '';
  if (id === 'openai' && !process.env.FIINDZ_OPENAI_API_KEY && cfg.decisionsKeyFile) {
    try { key = only(readFileSync(expand(String(cfg.decisionsKeyFile)), 'utf8')); if (key === null) warn('decisionsKeyFile has to hold the key and nothing else'); }
    catch { warn(`cannot read decisionsKeyFile ${cfg.decisionsKeyFile}`); }
  }
  return { id, name, model, key: key || keyFor(cfg, id).key };
}
