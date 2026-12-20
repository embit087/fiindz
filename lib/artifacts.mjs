// fiindz artifacts: every artifact in the person's claude.ai account, and a local copy of each page to preview.
//
// There is no public API for this. Claude Code can list and read artifacts, so fiindz asks it: one `claude -p` run with
// only the Artifact tool, signed in as the person is in the terminal. The run may read and nothing else (every
// permission prompt is refused), and it is stopped the moment the results are in, so the model never reads the pages.
//
//   listArtifacts   one run, about 4 s
//   fetchPages      up to BATCH artifacts per run, about 6 s; a page with files of its own takes a second run
//   fetchDocs       Claude Docs keep their text elsewhere: it is read through the Claude Docs connector, about 20 s
//   deleteArtifacts the only one that changes something: Claude Code asks, and fiindz passes on the person's answer
//
// CLAUDE_CODE_ARTIFACT=1 turns the tool on under -p, where it is off by default. The switch is not documented: if a
// Claude Code update drops it, the list kept from before still shows, and the note says why it is not newer.

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { writeJSONAtomic } from './config.mjs';
import { alone } from './frame/text.mjs';
import { trash } from './tty.mjs';
import * as win from './win.mjs';

const HOME = os.homedir(), { WINDOWS } = win;
const BATCH = 8;
const DOC_MAX_AGE = 24 * 3600e3; // edits inside a Doc do not change the date in the list, so its copy is renewed daily
const MAX_FILES = 80, MAX_BYTES = 24 << 20; // of a page's own files; with more than this the largest are left out
const TEXT_CHARS = 40000; // words of a page kept for the search
const WEB = 'web page';

// ───────────────────────── one claude run ─────────────────────────

function claudePath() {
  const dirs = [...(process.env.PATH || '').split(path.delimiter), path.join(HOME, '.local/bin'), '/opt/homebrew/bin', '/usr/local/bin'];
  return dirs.map((d) => path.join(d, 'claude')).find((f) => existsSync(f));
}
// → { start: the program and its first arguments, env, path: how this computer writes a path that claude gives }
async function claudeRun(dir, args, env) {
  if (!WINDOWS) { const bin = claudePath(); return bin ? { start: [bin, ...args], env, path: (p) => p } : null; }
  const c = await win.claudeHere();
  return !c ? null : c.linux ? win.inWsl(c.linux, dir, ['claude', ...args], env) : { start: [...c.start, ...args], env, path: (p) => p };
}

// Runs claude with one prompt and returns the structured results of its tool calls. `enough(results)` ends the run.
// Every permission prompt is refused, unless `answer(request)` is there to answer it. only: the one tool of an MCP server it may have (askOnly).
async function ask(prompt, { dir, args, enough, signal, answer, only, denied = [], timeout = 60000 }) {
  // The person's own sign-in, not an API key that happens to be set, and no trace of the session fiindz was started from
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(ANTHROPIC_|CLAUDECODE$|CLAUDE_(?!CONFIG_DIR))/.test(k)));
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const how = answer ? ['-p', '--input-format', 'stream-json', '--permission-mode', 'default', '--permission-prompt-tool', 'stdio'] : ['-p', prompt, '--permission-mode', 'dontAsk'];
  const claude = await claudeRun(dir, [...how, '--model', 'haiku', '--output-format', 'stream-json', '--verbose', '--no-session-persistence', '--setting-sources', '', ...args], { ...env, CLAUDE_CODE_ARTIFACT: '1' });
  if (!claude) throw new Error('claude is not installed here');
  return new Promise((resolve, reject) => {
    const [file, words, more] = WINDOWS ? win.launch(claude.start) : [claude.start[0], claude.start.slice(1), {}];
    const child = spawn(file, words, { cwd: dir, env: claude.env, stdio: [answer ? 'pipe' : 'ignore', 'pipe', 'pipe'], windowsHide: true, ...more });
    const tell = (m) => child.stdin.write(`${JSON.stringify(m)}\n`);
    child.stdin?.on('error', () => {});
    if (answer) tell({ type: 'user', message: { role: 'user', content: prompt } });
    const results = [];
    let rest = '', err = '', said = '', over = false, session = null;
    const finish = (error) => {
      if (over) return;
      over = true;
      clearTimeout(timer); signal?.removeEventListener('abort', stop);
      if (WINDOWS && child.pid && child.exitCode === null) win.endTree(child.pid); else child.kill();
      if (error) reject(error); else resolve(results);
    };
    const stop = () => finish(Object.assign(new Error('stopped'), { name: 'AbortError' }));
    const timer = setTimeout(() => finish(new Error('claude took too long')), timeout);
    if (signal?.aborted) return stop();
    signal?.addEventListener('abort', stop);
    child.on('error', (e) => finish(e));
    child.stderr.on('data', (d) => { err = (err + d).slice(-400); });
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (d) => {
      const lines = (rest + d).split('\n');
      rest = lines.pop();
      for (const line of lines) {
        let m;
        try { m = JSON.parse(line); } catch { continue; }
        if (m.type === 'system' && m.subtype === 'init') {
          session = m.session_id;
          const more = only ? others(m, only).filter((t) => !denied.includes(t)) : [], left = only && (m.tools || []).some((t) => denied.some((d) => t === d || t.startsWith(`${d}__`)));
          if (more.length || left) return finish(Object.assign(new Error('Claude Code gives this run more than it may have'), { more: left ? [] : more }));
        }
        if (only && m.type === 'assistant' && Array.isArray(m.message?.content) && m.message.content.some((c) => c.type === 'tool_use' && c.name !== only && c.name !== 'ToolSearch')) return finish(new Error('this run wanted another tool'));
        if (m.type === 'result') { said = String(m.result || ''); if (answer) child.stdin.end(); }
        if (m.type === 'control_request' && answer) tell({ type: 'control_response', response: { subtype: 'success', request_id: m.request_id, response: answer(m.request) } });
        if (m.type !== 'user' || !Array.isArray(m.message?.content)) continue;
        for (const c of m.message.content) {
          if (c.type !== 'tool_result') continue;
          const text = typeof c.content === 'string' ? c.content : (c.content || []).map((x) => x.text || '').join('');
          results.push({ data: m.tool_use_result, text, error: !!c.is_error, path: claude.path, session });
        }
        if (enough(results)) return finish();
      }
    });
    child.on('close', () => finish(results.length ? null : new Error(/log ?in|auth|expired|401/i.test(said + err) ? 'sign in to Claude Code first: claude, then /login' : `claude gave no answer${said || err ? `: ${(said || err).replace(/\s+/g, ' ').trim().slice(0, 120)}` : ''}`)));
  });
}
// A run with the person's own MCP servers and settings, for one tool of one of them. It reads what other people wrote, and a setting may allow the
// other tools without a question. So they are forbidden by name: claude says first what there is, and then it is started again without it.
async function askOnly(prompt, only, options) {
  for (let denied = [], round = 1; ; round++) {
    try { return await ask(prompt, { ...options, only, denied, args: [...options.args, ...(denied.length ? ['--disallowedTools', ...denied] : [])] }); }
    catch (e) { if (!e.more?.length || round > 3) throw e; denied = [...denied, ...e.more]; }
  }
}
// Every other server, also one that is still starting, and what the same server can do beside this.
function others({ tools = [], mcp_servers = [] }, only) {
  const own = only.slice(0, only.lastIndexOf('__')), named = (s) => { const n = s.replace(/[^\w-]/g, '_'); return s.startsWith('claude.ai ') ? n.replace(/_+/g, '_').replace(/^_|_$/g, '') : n; };
  const server = (t) => t.split('__').slice(0, 2).join('__'), mcp = tools.filter((t) => t.startsWith('mcp__') && t !== only);
  return [...new Set([...mcp_servers.map((s) => `mcp__${named(s.name)}`).filter((s) => s !== own), ...mcp.map((t) => (t.startsWith(`${own}__`) ? t : server(t)))])];
}
const TOOL = ['--strict-mcp-config', '--tools', 'Artifact'];
const inParallel = (calls) => `Call the Artifact tool with exactly these inputs, all in parallel in one single message:\n${calls.map((c) => JSON.stringify(c)).join('\n')}\nAfter the results answer only: done`;

// ───────────────────────── the cache: ~/.cache/fiindz/artifacts ─────────────────────────

const idOf = (url) => url.split('/').pop(), PLAIN = /^[\w-]+$/; // its pages go into a folder with that name
const pageDir = (dir, id) => path.join(dir, 'pages', id);
export const pageFile = (dir, id) => path.join(pageDir(dir, id), 'index.html');

export function loadArtifacts(dir) {
  try { const c = JSON.parse(readFileSync(path.join(dir, 'list.json'), 'utf8')); if (Array.isArray(c.items)) return { pages: {}, ...c }; } catch {}
  return { at: 0, items: [], pages: {} };
}
function save(dir, cache) {
  writeJSONAtomic(path.join(dir, 'list.json'), JSON.stringify(cache));
}
// What is known about an artifact's page: null when it was never read, or the artifact has changed since.
export function pageOf(dir, cache, a) {
  const p = cache.pages[a.id];
  if (p && a.kind === 'Docs' && !(Date.now() - p.at < DOC_MAX_AGE)) return null;
  return p && p.updatedAt === a.updatedAt && existsSync(pageFile(dir, a.id)) ? p : null;
}
export const canPreview = (a) => a.kind === WEB || a.kind === 'Docs';

export async function listArtifacts(dir, { signal } = {}) {
  const results = await ask(inParallel([{ action: 'list', scope: 'all', limit: 200 }]), { dir, args: TOOL, enough: (r) => r.length > 0, signal });
  const found = results.find((r) => Array.isArray(r.data?.artifacts));
  if (!found) throw new Error(`Claude Code did not list the artifacts: ${results[0].text.replace(/\s+/g, ' ').slice(0, 100)}`);
  const cache = loadArtifacts(dir); // read again: pages may have been added, and artifacts deleted, while this ran
  cache.items = found.data.artifacts.filter((a) => a.url && PLAIN.test(idOf(a.url)) && !cache.gone?.includes(idOf(a.url))).map((a) => ({
    id: idOf(a.url), title: a.title || '(no title)', url: a.url, kind: /^web page/.test(a.listedKind || WEB) ? WEB : a.listedKind, updatedAt: a.updatedAt, openedAt: a.lastViewedAt || null,
  }));
  cache.total = found.data.total ?? cache.items.length;
  cache.at = Date.now();
  const live = new Set(cache.items.map((a) => a.id));
  if (cache.total <= cache.items.length) for (const id of Object.keys(cache.pages)) if (!live.has(id)) { delete cache.pages[id]; rmSync(pageDir(dir, id), { recursive: true, force: true }); }
  save(dir, cache);
  return cache;
}

// ───────────────────────── pages ─────────────────────────

// The order to read in: the same kind together, because pages and Docs are read in different ways.
export const BATCHES = { [WEB]: BATCH, Docs: 12 };
export const fetchAny = (dir, list, opts) => (list[0]?.kind === 'Docs' ? fetchDocs : fetchPages)(dir, list, opts);

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const plain = (s) => s.replace(/&(#x?[\da-f]+|\w+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(Math.min(0x10ffff, parseInt(e.slice(e[1] === 'x' || e[1] === 'X' ? 2 : 1), /^#x/i.test(e) ? 16 : 10) || 32)) : entities[e.toLowerCase()] ?? m)).replace(/\s+/g, ' ').trim();
// What the page says it is (its claude:search line), and its words.
function readPage(html) {
  const tag = (html.match(/<meta\b[^>]*\bname=["']?claude:search["']?[^>]*>/i) || [])[0] || '';
  const about = (tag.match(/\bcontent=("([^"]*)"|'([^']*)')/i) || []).slice(2).find(Boolean) || '';
  const body = html.replace(/<(script|style|svg|head|title)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ');
  const text = plain(body.length > 2_000_000 ? body.slice(0, 2_000_000) : body);
  return { about: plain(about), text: text.slice(0, TEXT_CHARS) };
}

// A published path comes from the artifact: it must stay inside the folder of its page.
function inside(root, rel) {
  const to = path.resolve(root, rel);
  return to.startsWith(root + path.sep) ? to : null;
}

async function keep(dir, a, page, files = []) {
  const root = pageDir(dir, a.id);
  await fs.rm(root, { recursive: true, force: true });
  await fs.mkdir(root, { recursive: true, mode: 0o700 });
  for (const f of files) {
    const to = inside(root, f.path);
    if (!to) continue;
    await fs.mkdir(path.dirname(to), { recursive: true, mode: 0o700 });
    await fs.copyFile(f.from, to);
  }
  if (page.html !== undefined) await fs.writeFile(pageFile(dir, a.id), page.html, { mode: 0o600 });
  const { html, ...meta } = page, cache = loadArtifacts(dir);
  cache.pages[a.id] = { ...meta, updatedAt: a.updatedAt, at: Date.now() };
  save(dir, cache);
}

// claude saves what it reads in its own temporary folder; fiindz has its copy by then.
const TEMP = WINDOWS ? /^([a-z]:|\\\\wsl).*\\scratchpad\\artifact-files\\[0-9a-f-]{36}(?=\\)/i : /^(\/private)?\/(tmp|var)\/.*\/scratchpad\/artifact-files\/[0-9a-f-]{36}(?=\/)/;
async function clean(saved) {
  for (const root of new Set(saved.map((f) => f.match(TEMP)?.[0]).filter(Boolean))) await fs.rm(root, { recursive: true, force: true }).catch(() => {});
}

// Reads the pages of web artifacts. onPage(id) after each one is stored. → ids that could not be read
export async function fetchPages(dir, list, { signal, onPage = () => {} } = {}) {
  const failed = [];
  for (let i = 0; i < list.length; i += BATCH) {
    const batch = list.slice(i, i + BATCH);
    const calls = batch.flatMap((a) => [{ action: 'read', url: a.url, path: 'index.html' }, { action: 'list', scope: 'files', url: a.url }]);
    const results = await ask(inParallel(calls), { dir, args: TOOL, enough: (r) => r.length >= calls.length, signal, timeout: 90000 });
    const of = (key, a) => results.map((r) => r.data?.[key]).find((d) => d?.url && idOf(d.url) === a.id);
    const more = [], temp = savedFiles(results).map((f) => f.from);
    for (const a of batch) {
      const read = of('file_read', a), files = (of('file_list', a)?.files || []).filter((f) => f.path !== 'index.html');
      const copy = read?.saved_to && results[0].path(read.saved_to);
      if (!copy || !existsSync(copy)) { failed.push(a.id); continue; }
      const html = await fs.readFile(copy, 'utf8'), page = { html, ...readPage(html), missing: files.length };
      let bytes = 0;
      const some = files.sort((x, y) => (x.size_bytes || 0) - (y.size_bytes || 0)).filter((f, i) => i < MAX_FILES && (bytes += f.size_bytes || 0) <= MAX_BYTES);
      if (some.length) more.push({ a, page, files: some });
      else { await keep(dir, a, page); onPage(a.id); }
    }
    if (!more.length) { await clean(temp); continue; }
    const got = await ask(inParallel(more.map(({ a, files }) => ({ action: 'read', url: a.url, paths: files.map((f) => f.path) }))),
      { dir, args: TOOL, enough: (r) => r.length >= more.length, signal, timeout: 120000 }).catch((e) => { if (e.name === 'AbortError') throw e; return []; });
    const saved = savedFiles(got);
    for (const { a, page, files } of more) {
      const mine = files.map((f) => ({ path: f.path, from: saved.find((s) => s.url === a.id && s.path === f.path)?.from })).filter((f) => f.from && existsSync(f.from));
      await keep(dir, a, { ...page, missing: page.missing - mine.length }, mine);
      onPage(a.id);
    }
    await clean([...temp, ...saved.map((f) => f.from)]);
  }
  return failed;
}
// Every { path, saved_to } in the results, whatever it is wrapped in.
const savedFiles = (results) => results.flatMap((r) => savedIn(r.data).map((f) => ({ ...f, from: r.path(f.from) })));
function savedIn(data, url = null, out = []) {
  if (!data || typeof data !== 'object') return out;
  const at = typeof data.url === 'string' ? idOf(data.url) : url;
  if (typeof data.saved_to === 'string' && typeof data.path === 'string') out.push({ url: at, path: data.path, from: data.saved_to });
  for (const v of Object.values(data)) if (v && typeof v === 'object') savedIn(v, at, out);
  return out;
}

// ───────────────────────── Docs ─────────────────────────

// A Doc is stored as XML. Only the tags named here become HTML; every other tag is dropped and its text stays.
const TAGS = { bold: 'b', italic: 'i', strike: 's', underline: 'u', code: 'code', codeBlock: 'pre', quote: 'blockquote', blockquote: 'blockquote', table: 'table', row: 'tr', listItem: 'li' };
export function docHTML(title, xmls) {
  const body = xmls.map((xml) => {
    const open = []; // what each open tag became, so that its end tag matches
    return xml.replace(/<(\/?)([A-Za-z][\w-]*)((?:\s+[\w:-]+\s*=\s*(?:'[^']*'|"[^"]*"))*)\s*(\/?)>/g, (_, end, tag, attrs, alone) => {
      if (end) { const t = open.pop(); return t ? `</${t}>` : ''; }
      const at = (name) => (attrs.match(new RegExp(`\\s${name}\\s*=\\s*(?:'([^']*)'|"([^"]*)")`)) || []).slice(1).find((x) => x !== undefined);
      if (tag === 'date') return at('value') || '';
      if (tag === 'mention') return at('name') || '';
      if (tag === 'divider') return '<hr>';
      const t = tag === 'paragraph' ? (/^[1-4]$/.test(at('heading') || '') ? `h${at('heading')}` : 'p') : tag === 'list' ? (at('kind') === 'ordered' ? 'ol' : 'ul') : tag === 'cell' ? (at('header') === 'true' ? 'th' : 'td') : TAGS[tag] || '';
      if (alone) return '';
      open.push(t);
      return t ? `<${t}>` : '';
    });
  }).join('<hr>');
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return `<!DOCTYPE html><meta charset="utf-8"><title>${esc(title)}</title><style>:root{color-scheme:light dark}
body{max-width:760px;margin:0 auto;padding:40px 32px 80px;font:16px/1.65 ${WINDOWS ? '"Segoe UI","Microsoft JhengHei UI"' : '-apple-system,"PingFang TC"'},sans-serif;background:light-dark(#fff,#1d1f24);color:light-dark(#1c1c1c,#e6e6e6)}
h1{font-size:30px;line-height:1.25}h2{font-size:22px;margin-top:1.8em}h3{font-size:18px;margin-top:1.5em}table{border-collapse:collapse;width:100%;margin:1em 0;font-size:14px}
td,th{border:1px solid light-dark(#ddd,#3a3d45);padding:6px 10px;text-align:left;vertical-align:top}td p,th p,li p{margin:0}hr{border:0;border-top:1px solid light-dark(#ddd,#3a3d45);margin:2.5em 0}pre{white-space:pre-wrap}</style>${body}`;
}

// Reads Claude Docs: first which tabs each one has, then the text of every tab. Needs the claude.ai connectors, so the
// person's own MCP servers start too; only the read tool of Claude Docs is left to it.
export async function fetchDocs(dir, list, { signal, onPage = () => {} } = {}) {
  if (!list.length) return [];
  const READ = 'mcp__claude_ai_Claude_Docs__read', parsed = new Map();
  const spilled = new Set(); // a long Doc is not returned but saved in a file of the run, named in the answer
  const value = (r) => {
    if (parsed.has(r)) return parsed.get(r);
    let v = null, text = r.data?.content?.[0]?.text || r.text;
    if (!text.startsWith('{')) {
      const said = r.text.match(WINDOWS ? /saved to:? ((?:[A-Za-z]:|\/)[^\n]+?[\\/]tool-results[\\/][^\s\\/]+\.txt)/ : /saved to:? (\/[^\n]+?\/tool-results\/[^\s/]+\.txt)/)?.[1], file = said && path.resolve(r.path(said)), run = file && path.dirname(path.dirname(file));
      // the folder of this run, which has a name that nobody can have written into a Doc before: it is read, and deleted afterwards
      if (file && r.session && path.basename(run) === r.session && (run.startsWith(path.join(process.env.CLAUDE_CONFIG_DIR || path.join(HOME, '.claude'), 'projects') + path.sep) || (WINDOWS && win.linuxOf(file)))) {
        spilled.add(run); try { text = readFileSync(file, 'utf8'); } catch {}
      }
    }
    if (text.startsWith('{')) { try { v = JSON.parse(text.split('\n\n')[0]); } catch {} }
    parsed.set(r, v);
    return v;
  };
  const read = (results, a) => {
    const all = results.map(value).filter((v) => v?.frame && idOf(v.frame.artifactUrl || v.frame.url || '') === a.id);
    const doc = all.find((v) => v.files);
    if (!doc) return null;
    const order = (f) => String(doc.value?.tabs?.[f.id]?.order ?? '~');
    const tabs = doc.files.filter((f) => f.content?.id).sort((x, y) => (order(x) < order(y) ? -1 : 1)).map((f) => f.content.id);
    return { tabs, text: new Map(all.filter((v) => v.data?.xml).map((v) => [(v.data.xml.match(/^<doc node='([^']+)'/) || [])[1], v.data.xml])) };
  };
  const complete = (results) => list.every((a) => { const d = read(results, a); return d && d.tabs.every((t) => d.text.has(t)); });
  const results = await askOnly(`Use only the Claude Docs read tool (if it is not loaded, load it with ToolSearch "select:${READ}").
Step 1, in one message, in parallel: ${list.map((a) => `read ref {"object":"project","id":"${a.id}"}`).join('; ')}.
Step 2, in one message, in parallel: for every entry of "files" in those results, read ref {"object":"node","id":<its content.id>} with container {"kind":"project","id":<the same project id>}.
Then answer only: done`, READ, { dir, signal, timeout: 120000, enough: complete,
    args: ['--setting-sources', 'user', '--settings', '{"disableAllHooks":true}', '--tools', 'ToolSearch', '--allowedTools', READ] });
  const failed = [];
  for (const a of list) {
    const d = read(results, a), xmls = d?.tabs.map((t) => d.text.get(t)).filter(Boolean) || [];
    if (!xmls.length) { failed.push(a.id); continue; }
    const html = docHTML(a.title, xmls), { text } = readPage(html);
    await keep(dir, a, { html, about: text.startsWith(a.title) ? text.slice(a.title.length).trim().slice(0, 400) : text.slice(0, 400), text, missing: 0 });
    onPage(a.id);
  }
  for (const run of spilled) await fs.rm(run, { recursive: true, force: true }).catch(() => {});
  return failed;
}

// ───────────────────────── delete ─────────────────────────

// Deletes artifacts from claude.ai for good. Claude Code asks for a person's confirmation each time and takes none from
// a setting, so this is only called with what they have just confirmed. The answer is yes for exactly that address and
// no for everything else, also when other people can open it and they were not told so yet (sharedToo).
// The copy fiindz has of the page goes to the Trash, under its title.
// → for each, in order: {} deleted, { shared: 'who can open it' } asked again first, { why }
export async function deleteArtifacts(dir, list, { sharedToo = false } = {}) {
  const out = list.map(() => ({ why: 'not reached' }));
  let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let i; (i = next++) < list.length;) {
      const a = list[i];
      let shared = null, confirmed = false;
      const answer = ({ tool_name, input = {} }) => {
        const asked = tool_name === 'Artifact' && input.action === 'delete' && input.url === a.url && !('path' in input), about = input.__artifactDeleteTarget;
        if (asked && !sharedToo && about?.shareMode !== 'owner') shared = about?.audience || 'other people may have its link';
        confirmed = asked && !shared;
        return confirmed ? { behavior: 'allow', updatedInput: input } : { behavior: 'deny', message: 'not confirmed' };
      };
      try {
        const [r] = await ask(`Call the Artifact tool once with exactly this input: ${JSON.stringify({ action: 'delete', url: a.url })}\nAfter the result answer only: done`, { dir, args: TOOL, enough: (x) => x.length > 0, answer });
        if (shared) out[i] = { shared };
        else if (r.error || !confirmed) out[i] = { why: r.text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160) || 'claude.ai did not delete it' };
        else { out[i] = {}; await forget(dir, a); }
      } catch (e) { out[i] = { why: e.message }; }
    }
  }));
  return out;
}
async function forget(dir, a) {
  const cache = loadArtifacts(dir), copy = pageDir(dir, a.id);
  cache.items = cache.items.filter((x) => x.id !== a.id);
  delete cache.pages[a.id];
  cache.gone = [...(cache.gone || []), a.id].slice(-500); // a list asked for before the deletion still has it
  save(dir, cache);
  if (!existsSync(copy)) return;
  const named = path.join(dir, `${a.title.replace(WINDOWS ? /[/\\:*?"<>|\0-\x1f]+/g : /[/:\0-\x1f]+/g, '-').replace(/^\.+/, '').slice(0, 80)} ${a.id}`);
  try { renameSync(copy, named); await trash(named); } catch {}
}

// ───────────────────────── groups ─────────────────────────

// [{ name, ids }] in ~/.config/fiindz/artifact-groups.json: made by the person, so not in the cache. claude.ai does not
// know them. A name is the search the artifacts were marked with; the same name again adds to that group.
const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
export function loadGroups(file) {
  if (!existsSync(file)) return [];
  let groups;
  try { ({ groups } = JSON.parse(readFileSync(file, 'utf8'))); } catch {}
  if (!Array.isArray(groups)) throw new Error(`cannot read ${file}; repair or remove it`); // never an empty list, which would then be saved over it
  return groups;
}
const changeGroup = (file, name, change) => alone(file, () => {
  const groups = loadGroups(file);
  let g = groups.find((x) => same(x.name, name));
  if (!g) groups.push(g = { name: name.trim(), ids: [] });
  g.ids = change(g.ids);
  writeJSONAtomic(file, `${JSON.stringify({ groups: groups.filter((x) => x.ids.length) }, null, 2)}\n`);
  return g;
});
export const addToGroup = (file, name, ids) => changeGroup(file, name, (old) => [...new Set([...old, ...ids])]);
export const takeFromGroup = (file, name, ids) => changeGroup(file, name, (old) => old.filter((i) => !ids.includes(i))); // none left: no group
export const deleteGroup = (file, name) => changeGroup(file, name, () => []);

// ───────────────────────── for the search ─────────────────────────

// An artifact in the shape the tab search ranks (rankByWords in tty.mjs): title, a recap and lines of text.
export function asTab(dir, cache, a) {
  const p = cache.pages[a.id], lines = (p?.text || '').match(/.{1,300}(?:\s|$)|.{300}/gs) || [];
  return { claude: true, key: a.id, title: a.title, url: a.url, kind: a.kind, cwd: '', recap: p?.about || p?.text?.slice(0, 200) || (canPreview(a) ? 'not read yet' : ''), prompts: lines, usedAt: a.updatedAt };
}
