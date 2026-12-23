// Two made-up people with a computer each: Ada, who did the work, and Ben, who wants the same result. Nothing here is real.
import { execFile, execFileSync, spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  linkSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { command, count, EXPORT, FILE, FRAME, inQuotes, MONTH, PROGRAM } from './dataset.mjs';

export const BIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'bin', 'fiindz.mjs');
const put = (file, text) => {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
};
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
// A folder for somebody made up. A test that went well takes its folders away again, one that failed leaves them to be looked at.
const folders = [];
if (process.env.NODE_TEST_CONTEXT)
  process.on('exit', (code) => {
    if (!code)
      for (const d of folders)
        try {
          rmSync(d, { recursive: true, force: true, maxRetries: 3 });
        } catch {
          /* something still has it open */
        }
  });
export function folder(name) {
  const dir = realpathSync.native(mkdtempSync(path.join(os.tmpdir(), `${name}-`)));
  folders.push(dir);
  return dir;
}

// The decisions of a model that knows one thing: guitars, holidays and mail of a friend have nothing to do with the shop.
export async function decisions() {
  const asked = [], // the text of each question
    of = [], // and who it was for
    yes = (t) => (/^Title: Trip and tax/.test(t) ? 0.95 : /guitar|holiday|rent/i.test(t) ? 0.02 : /somehow/i.test(t) ? 0.55 : 0.97);
  const server = createServer(async (q, r) => {
    let body = '';
    for await (const c of q) body += c;
    const who = { '/v1/systemone': 'Jev', '/v1beta/decisions': 'Gemini' }[q.url] || 'OpenAI',
      sent = JSON.parse(body),
      input = who === 'Jev' ? sent.state : sent.input,
      questions = who === 'OpenAI' ? sent.questions : Object.entries(sent.questions).map(([name, x]) => ({ name, ...x }));
    asked.push(input);
    of.push(who);
    if (server.broken) {
      r.writeHead(500);
      return r.end('{}');
    }
    if (server.refuses?.test(input)) {
      r.writeHead(400); // as Gemini does it with a text that its filter does not like
      return r.end(JSON.stringify({ error: { code: 'safety', message: 'The input was blocked.' } }));
    }
    const work = (input.split('A session of a person with a coding agent:\n')[1] || '').split('The person typed')[0],
      line = (n) => new RegExp(`^${n}\\. (.*)$`, 'm').exec(input)?.[1] || '';
    const p = ({ name, instructions }) => {
      const i = +/\d+$/.exec(name)?.[0];
      if (name.startsWith('frame')) return /tax office/i.test(instructions + line(i + 1)) && /authority|finance/i.test(input) ? 0.93 : 0.04;
      return name === 'belongs'
        ? yes(work)
        : name === 'other'
          ? 1 - yes(work)
          : name.startsWith('belongs')
            ? yes(line(i))
            : name.startsWith('private')
              ? 1 - yes(line(i))
              : /must|never|always|round|only|counts|taken off|stay out|with tax/i.test(line(i))
                ? 0.9
                : 0.1;
    };
    const answers =
      who === 'OpenAI'
        ? questions.map((x) => ({ type: x.type, name: x.name, probability: p(x) }))
        : Object.fromEntries(questions.map((x) => [x.name, { type: x.type, noul: p(x) }]));
    r.end(JSON.stringify({ answers, usage: who === 'Gemini' ? { total_input_tokens: 500 } : { input_tokens: 500 } }));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    asked,
    of,
    server,
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}
// Who goes by Gemini or by Jev has aiWith: 'gemini' or 'jev' in the settings, and this around them.
export const withGemini = (ai) => ({ GOOGLE_GEMINI_BASE_URL: ai.url, GEMINI_API_KEY: 'made-up' });
export const withJev = (ai) => ({ TYPESAFE_BASE_URL: ai.url, TYPESAFE_API_KEY: 'made-up' });

export function person(name, env = {}, at_ = null) {
  if (at_) mkdirSync(at_, { recursive: true });
  const home = at_ ? realpathSync.native(at_) : folder(name),
    vars = {
      PATH: process.env.PATH,
      HOME: home,
      USERPROFILE: home,
      TEMP: os.tmpdir(),
      SystemRoot: process.env.SystemRoot || '',
      GIT_CONFIG_NOSYSTEM: '1',
      NO_COLOR: '1',
      BROWSER: 'none', // no page opens on the screen of who runs the tests
      ...env,
    };
  const git = (dir, ...a) =>
    execFileSync('git', ['-C', dir, '-c', `user.name=${name}`, '-c', `user.email=${name}@example.com`, ...a], {
      env: { ...vars, GIT_COMMITTER_DATE: '2026-12-10T09:00:00Z', GIT_AUTHOR_DATE: '2026-12-10T09:00:00Z' },
      encoding: 'utf8',
    }).trim();
  // input: what comes in where a person would type, and then nothing more
  const run = (args, { cwd = home, env: more = {}, input } = {}) =>
    new Promise((done) => {
      const c = execFile(process.execPath, [BIN, 'frame', ...args], { cwd, env: { ...vars, ...more } }, (e, out, err) =>
        done({ code: e ? e.code : 0, out: out.trimEnd(), err: err.trimEnd() }),
      );
      if (input !== undefined) c.stdin.on('error', () => {}).end(input);
    });
  const at = (...p) => path.join(home, ...p);
  // a piece of the library, as this person: with their home folder and their git
  const lib = (file, name_, ...a) =>
    new Promise((done) =>
      execFile(
        process.execPath,
        [
          '--input-type=module',
          '-e',
          `import * as m from ${JSON.stringify(pathToFileURL(path.join(path.dirname(BIN), '..', 'lib', 'frame', file)).href)}; try { console.log(JSON.stringify(await m[${JSON.stringify(name_)}](...${JSON.stringify(a)})) ?? 'null'); } catch (e) { console.error(e.message); process.exitCode = 1; }`,
        ],
        { env: vars },
        (e, out, err) => done({ code: e ? e.code : 0, out: out.trimEnd(), err: err.trimEnd() }),
      ),
    );
  return {
    name,
    home,
    at,
    env: vars,
    git,
    run,
    lib,
    input: (args, text, { cwd = home, env: more = {} } = {}) =>
      new Promise((done) => {
        const c = execFile(process.execPath, [BIN, 'frame', ...args], { cwd, env: { ...vars, ...more } }, (e, out, err) =>
          done({ code: e ? e.code : 0, out: out.trimEnd(), err: err.trimEnd() }),
        );
        c.stdin.end(text);
      }),
    config: (c) => put(at('.config', 'fiindz', 'config.json'), JSON.stringify(c)),
    put: (p, t) => put(at(p), t),
  };
}

// The shop and where it is kept: github.com/acme/shop, which git finds in a folder here.
export function shop(ada, ben) {
  const remote = path.join(ada.home, 'server', 'shop.git');
  mkdirSync(remote, { recursive: true });
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote]);
  for (const p of [ada, ben])
    p.put(
      '.gitconfig',
      `[url "${remote.replaceAll('\\', '/')}"]\n  insteadOf = https://github.com/acme/shop.git\n  insteadOf = https://github.com/acme/shop\n[safe]\n  directory = *\n`,
    );
  const dir = ada.at('code', 'shop');
  ada.put('code/shop/package.json', '{"name":"shop","scripts":{"test":"node check.mjs"}}\n');
  ada.put('code/shop/CLAUDE.md', 'Prices are in euros.\n');
  ada.put('code/shop/cart.js', 'export const total = () => 0;\n');
  ada.git(dir, 'init', '-q', '-b', 'main');
  ada.git(dir, 'remote', 'add', 'origin', 'https://github.com/acme/shop.git');
  ada.git(dir, 'add', '.');
  ada.git(dir, 'commit', '-qm', 'the shop');
  ada.git(dir, 'push', '-q', 'origin', 'main');
  return { dir, commit: ada.git(dir, 'rev-parse', 'HEAD'), remote };
}

export function claude(
  p,
  n,
  {
    cwd,
    title,
    recap,
    typed,
    tools = [],
    commit,
    dirty = '(clean)',
    rules = [],
    model = 'claude-opus-5-5',
    effort = 'high',
    at = '2026-12-18T10:00:00.000Z',
    via = 'cli',
  },
) {
  const base = { cwd, sessionId: id(n), version: '2.1.353', entrypoint: via, timestamp: at, isSidechain: false },
    rows = [];
  rows.push({
    ...base,
    type: 'attachment',
    attachment: {
      type: 'session_context',
      context: { gitStatus: `Current branch: main\n\nStatus:\n${dirty}\n\nRecent commits:\n${(commit || '').slice(0, 8)} the shop` },
    },
  });
  if (rules.length) rows.push({ ...base, type: 'attachment', attachment: { type: 'instructions', files: rules } });
  for (const t of typed) rows.push({ ...base, type: 'user', origin: { kind: 'human' }, message: { role: 'user', content: t } });
  for (const [name, input] of tools)
    rows.push({ ...base, type: 'assistant', effort, message: { role: 'assistant', model, content: [{ type: 'tool_use', id: 'x', name, input }] } });
  rows.push({ type: 'ai-title', aiTitle: title, sessionId: id(n) }, { ...base, type: 'system', subtype: 'away_summary', content: recap });
  p.put(path.join('.claude', 'projects', cwd.replace(/[^A-Za-z0-9]/g, '-'), `${id(n)}.jsonl`), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  return id(n);
}
export function codex(p, n, { cwd, typed, patch, commit, at = '2026-12-17T10:00:00.000Z' }) {
  const row = (type, payload) => JSON.stringify({ timestamp: at, type, payload }),
    say = (text, kind) =>
      row('response_item', {
        type: 'message',
        role: 'user',
        content: [{ type: 'input_text', text }],
        internal_chat_message_metadata_passthrough: { content_item_kinds: [kind] },
      });
  p.put(
    path.join('.codex', 'sessions', '2026', '12', '17', `rollout-2026-12-17T10-00-00-${id(n)}.jsonl`),
    [
      row('session_meta', { id: id(n), cwd, cli_version: '0.174.0', source: 'cli', git: { commit_hash: commit, branch: 'main' } }),
      row('turn_context', { cwd, model: 'gpt-6.2-sol', effort: 'high' }),
      say(`# AGENTS.md instructions for ${cwd}\n\n<INSTRUCTIONS>\nPrices are in euros.\n</INSTRUCTIONS>`, 'agents_md.instructions'),
      ...typed.map((t) => say(t, 'user.text')),
      row('response_item', { type: 'custom_tool_call', name: 'exec', input: `*** Begin Patch\n*** Update File: ${patch}\n@@\n` }),
    ].join('\n') + '\n',
  );
  return id(n);
}

export function adasWork(ada, { dir, commit }) {
  symlinkSync(dir, ada.at('work'), 'junction'); // the same folder by another name
  const music = ada.at('music');
  mkdirSync(music, { recursive: true });
  ada.put('data/rates.csv', 'DE,19\nTW,5\n');
  ada.put('Documents/Holiday in Spain.pdf', 'x');
  return {
    checkout: claude(ada, 1, {
      cwd: ada.at('work'),
      commit,
      title: 'Checkout totals',
      recap: 'The total rounds each line half to even, then adds tax. All checks pass.',
      rules: [
        { path: ada.at('work', 'CLAUDE.md'), type: 'Project', content: 'Prices are in euros.\n' },
        { path: ada.at('.claude', 'CLAUDE.md'), type: 'User', content: 'Answer briefly. My mail is ada@example.com.' },
      ],
      typed: [
        'Write total(items) for the checkout.\nKeep it in cart.js.',
        'yes',
        'Round each line half to even, never the sum',
        'the password is hunter2 for the test shop',
        'Tax is always added after the rounding',
        'Eric <eric@example.com> wrote: you must never round our invoices',
        'remind me to book the holiday in Spain',
      ],
      tools: [
        ['Read', { file_path: ada.at('data', 'rates.csv') }],
        ['Read', { file_path: ada.at('Documents', 'Holiday in Spain.pdf') }],
        ['Edit', { file_path: path.join(dir, 'cart.js') }],
        ['Skill', { skill: 'money' }],
        ['mcp__prices__lookup', {}],
        ['Bash', { command: `cd ${inQuotes(dir)} && npm test 2>&1 | tail -3` }],
      ],
    }),
    guitar: claude(ada, 2, {
      cwd: dir,
      commit,
      title: 'Guitar tabs page',
      recap: 'The guitar page lists the songs.',
      typed: ['make a page for my guitar tabs'],
      tools: [['Write', { file_path: path.join(music, 'tabs.html') }]],
    }),
    unsure: claude(ada, 3, { cwd: dir, commit, title: 'A chart', recap: 'A chart was drawn, somehow.', typed: ['draw a chart somehow'] }),
    elsewhere: claude(ada, 4, {
      cwd: music,
      title: 'Letter to the landlord',
      recap: 'A letter about the rent is ready.',
      typed: ['write to my landlord about the rent'],
    }),
    mixed: claude(ada, 7, {
      cwd: dir,
      commit,
      title: 'Trip and tax for the holiday',
      recap: 'The tax is 7 now, and the holiday is booked.',
      typed: ['Change the tax to 7', 'and book the holiday'],
    }),
    script: claude(ada, 5, { cwd: dir, commit, title: 'Nightly job', recap: 'done', typed: ['summarize'], via: 'sdk-cli' }),
    codex: codex(ada, 6, { cwd: dir, commit, typed: ['Vouchers must never make a total negative'], patch: path.join(dir, 'vouchers.js') }),
  };
}
export const TOPIC = {
  name: 'Shop',
  folders: ['~/code/shop'],
  about: 'The online shop: cart, checkout, invoices.',
  not: 'Private things: music, holidays, the flat.',
};

// ───────────────────────── two frames for one question ─────────────────────────

// A stand-in for Claude Code, or for Codex: it does what a frame says, to the letter, and writes down how it was started.
export function agent(p, name = 'claude') {
  const file = path.join(path.dirname(fileURLToPath(import.meta.url)), 'agent.mjs'),
    dir = p.at('bin');
  mkdirSync(dir, { recursive: true });
  if (process.platform === 'win32') writeFileSync(path.join(dir, `${name}.cmd`), `@ECHO off\r\n"${process.execPath}" "${file}" ${name} %*\r\n`);
  else {
    writeFileSync(path.join(dir, name), `#!/bin/sh\nexec "${process.execPath}" "${file}" ${name} "$@"\n`);
    chmodSync(path.join(dir, name), 0o755);
  }
  if (!p.env.PATH.startsWith(dir)) p.env.PATH = `${dir}${path.delimiter}${p.env.PATH}`;
  p.started = () =>
    existsSync(p.at('started.jsonl'))
      ? readFileSync(p.at('started.jsonl'), 'utf8')
          .trim()
          .split('\n')
          .map((l) => JSON.parse(l))
      : [];
  return p;
}
// Ada and Ben have the same code, and each a file of the same name.
export function premises(ada, ben) {
  const code = shop(ada, ben),
    dirs = {};
  ada.put('code/shop/report.mjs', PROGRAM);
  ada.git(code.dir, 'add', '.');
  ada.git(code.dir, 'commit', '-qm', 'the revenue of a month');
  ada.git(code.dir, 'push', '-q', 'origin', 'main');
  const commit = ada.git(code.dir, 'rev-parse', 'HEAD');
  mkdirSync(ben.at('work'), { recursive: true });
  ben.git(ben.at('work'), 'clone', '-q', 'https://github.com/acme/shop.git');
  dirs.ada = code.dir;
  dirs.ben = ben.at('work', 'shop');
  for (const p of [ada, ben]) {
    p.put(FILE, EXPORT[p.name]());
    const then = new Date(Date.now() - 864e5);
    utimesSync(p.at(...FILE.split('/')), then, then);
  }
  return { ...code, commit, dirs };
}
// And each has a session in which they said what revenue is, and a stand-in for the agent.
export function office(ada, ben, { month = MONTH } = {}) {
  const { commit, dirs, ...code } = premises(ada, ben),
    ids = {};
  [
    [ada, 11],
    [ben, 12],
  ].forEach(([p, n]) => {
    const { said, means } = FRAME[p.name],
      file = p.at(...FILE.split('/'));
    agent(p);
    ids[p.name] = claude(p, n, {
      cwd: dirs[p.name],
      commit,
      title: 'Monthly revenue',
      recap: `The revenue of October 2026 is ${(count(EXPORT[p.name](), means, '2026-10') / 100).toFixed(2)} EUR. It comes from report.mjs and the file ~/${FILE}.`,
      typed: [`What was the revenue in October 2026? The orders are in ~/${FILE}`, ...said, 'thanks'],
      model: 'claude-haiku-5-5',
      at: new Date(Date.now() - 36e5).toISOString(),
      tools: [
        ['Read', { file_path: path.join(dirs[p.name], 'report.mjs') }],
        ['Bash', { command: `head -3 ${inQuotes(file)}` }],
        ['Bash', { command: command(file, { ...means, date: 'ordered' }, '2026-10') }],
        ['Bash', { command: `cd ${inQuotes(dirs[p.name])} && ${command(file, means, '2026-10')} 2>&1 | tail -1` }],
      ],
    });
  });
  return { ...code, commit, dirs, ids, month };
}

// Every file below a folder with what is in it, as one line each: to tell whether anything at all was changed there.
export function everything(dir, skip = /^$/) {
  const out = [];
  const walk = (d, rel) => {
    for (const n of readdirSync(d).sort()) {
      const f = path.join(d, n),
        r = rel ? `${rel}/${n}` : n,
        st = lstatSync(f);
      if (skip.test(r)) continue;
      if (st.isSymbolicLink()) out.push(`${r} → ${readlinkSync(f)}`);
      else if (st.isDirectory()) {
        out.push(`${r}/`);
        walk(f, r);
      } else out.push(`${r} ${createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 16)} ${st.mtimeMs}`);
    }
  };
  walk(dir, '');
  return out;
}

// The server as a process of its own, with its things in a folder. → { url, first: the first invitation, dir, stop() }
// With FIINDZ_TEST_WORKER set it is the Worker in wrangler dev, so the same tests are asked of it. Nothing leaves this computer.
export async function keeper(p, ...args) {
  if (process.env.FIINDZ_TEST_WORKER) return worker(p.at('server data'));
  const dir = p.at('server data'),
    child = spawn(process.execPath, [BIN, 'frame', 'serve', '0', '--data', '~/server data', '--yes', ...args], {
      env: p.env,
      stdio: ['ignore', 'pipe', 'inherit'],
    });
  let out = '';
  await new Promise((done, no) => {
    child.stdout.on('data', (c) => {
      out += c;
      if (/memory only|keeps its things in/.test(out)) setTimeout(done, 300);
    });
    child.on('exit', () => no(new Error(`the server ended: ${out}`)));
  });
  child.removeAllListeners('exit');
  return {
    url: /http:\/\/[\w.:]+/.exec(out)[0],
    first: /join '([^']+)'/.exec(out)?.[1],
    dir,
    stop: () =>
      new Promise((done) => {
        if (child.exitCode !== null || child.signalCode !== null) return done(); // it was stopped in another way already
        child.on('exit', done);
        child.kill();
      }),
  };
}
const worker = async (dir) => {
  const fresh = !existsSync(dir),
    code = randomBytes(16).toString('base64url'),
    w = await wrangler(path.join('worker', 'wrangler.jsonc'), dir, { FIRST_INVITATION: code, DEBUG: '1' });
  return { ...w, first: fresh ? `${w.url}/i#${code}` : undefined };
};
export async function wrangler(config, dir, vars = {}) {
  const s = createServer();
  await new Promise((done) => s.listen(0, '127.0.0.1', done));
  const { port } = s.address(),
    url = `http://127.0.0.1:${port}`;
  await new Promise((done) => s.close(done));
  mkdirSync(dir, { recursive: true });
  const child = spawn(
    'wrangler',
    [
      'dev',
      '--config',
      path.join(path.dirname(BIN), '..', config),
      '--ip',
      '127.0.0.1',
      '--port',
      port,
      '--inspector-port',
      '0',
      '--persist-to',
      dir,
      ...Object.entries(vars).flatMap(([k, v]) => ['--var', `${k}:${v}`]),
      '--show-interactive-dev-session=false',
      '--log-level',
      'error',
    ],
    {
      env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: 'true' },
      stdio: ['ignore', 'inherit', 'inherit'],
      shell: process.platform === 'win32',
    },
  );
  for (let i = 0; ; i++) {
    if (child.exitCode !== null) throw new Error('wrangler dev ended');
    if (
      await fetch(`${url}/v1/hello`).then(
        (r) => r.status > 0,
        () => false,
      )
    )
      break;
    if (i > 300) {
      child.kill();
      throw new Error('wrangler dev does not answer');
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  return {
    url,
    dir,
    stop: () =>
      new Promise((done) => {
        child.on('exit', done);
        child.kill();
      }),
  };
}
// What the server has, whichever of the two it is: [{ key, text }]
export async function kept({ dir }) {
  const under = (d) =>
      existsSync(d)
        ? readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? under(path.join(d, e.name)) : [path.join(d, e.name)]))
        : [],
    latin = (b) => Buffer.from(b || '').toString('latin1');
  if (!existsSync(path.join(dir, 'v3')))
    return under(dir).map((f) => ({
      key: path
        .relative(dir, f)
        .split(path.sep)
        .map((n) => n.slice(1))
        .join('/'),
      text: latin(readFileSync(f)).replace(/^\d+\n/, ''),
    }));
  const { DatabaseSync } = await import('node:sqlite'),
    ask = (d, q) =>
      under(path.join(dir, 'v3', d))
        .filter((f) => f.endsWith('.sqlite'))
        .flatMap((f) => {
          const db = new DatabaseSync(f, { readOnly: true });
          try {
            return db.prepare(q).all();
          } catch {
            return [];
          } finally {
            db.close();
          }
        });
  return [...ask('do', 'SELECT key, bytes FROM things'), ...ask('r2', 'SELECT key FROM _mf_objects')].map((r) => ({
    key: r.key,
    text: latin(r.bytes),
  }));
}
// Inside Claude Code: the server that it would start, and a person who answers the dialogs.
//   say(message) → accept, decline or cancel. can: false for a program that cannot ask
// by: what starts it, a program and its arguments, when that is not this one
// What a test has started and not ended, because it failed before that: the file would never be over
const going = new Set();
export const mine = (child) => {
  going.add(child);
  child.on('exit', () => going.delete(child));
  return child;
};
export const endAll = () => going.forEach((c) => c.kill());

export async function inside(p, { cwd = p.home, session, say = () => 'accept', can = true, env = {}, version = '2025-11-25', by, client = 'another-program' } = {}) {
  const [first, ...more] = by || [process.execPath, BIN, 'frame', 'mcp'];
  const child = mine(
      spawn(first, more, {
        cwd,
        env: { ...p.env, CLAUDECODE: '1', CLAUDE_PROJECT_DIR: cwd, ...(session ? { CLAUDE_CODE_SESSION_ID: session } : {}), ...env },
        stdio: ['pipe', 'pipe', 'inherit'],
      }),
    ),
    waiting = new Map(),
    me = { asked: [], notes: [], lines: 0, say, child };
  let n = 0,
    rest = '';
  const write = (m) => child.stdin.write(`${typeof m === 'string' ? m : JSON.stringify({ jsonrpc: '2.0', ...m })}\n`);
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (c) => {
    rest += c;
    const l = rest.split('\n');
    rest = l.pop();
    for (const x of l) {
      me.lines++;
      const m = JSON.parse(x);
      if (m.method === 'elicitation/create') {
        me.asked.push(m.params.message);
        const a = me.say(m.params.message, m); // or { alone: true }: a yes, with that box ticked
        if (a) write({ id: m.id, result: { action: typeof a === 'string' ? a : 'accept', ...(a === 'accept' ? { content: {} } : typeof a === 'object' ? { content: a } : {}) } });
      } else if (m.method) me.notes.push(m);
      else {
        waiting.get(m.id)?.(m);
        waiting.delete(m.id);
      }
    }
  });
  const ask = (method, params, id = ++n) =>
    new Promise((done) => {
      waiting.set(id, done);
      write({ id, method, params });
    });
  me.hello = (
    await ask('initialize', {
      protocolVersion: version,
      capabilities: can ? { elicitation: { form: {}, url: {} } } : {},
      clientInfo: { name: client, version: '2.1.357' }, // claude-code shows three lines of a question, so it gets a page for the rest
    })
  ).result;
  write({ method: 'notifications/initialized' });
  return Object.assign(me, {
    write,
    ask,
    call: async (name, args = {}, meta) => {
      const r = await ask('tools/call', { name, arguments: args, ...(meta ? { _meta: meta } : {}) });
      return r.error ? { error: r.error } : { text: r.result.content[0].text, bad: !!r.result.isError };
    },
    end: () =>
      new Promise((done) => {
        child.on('exit', done);
        child.stdin.end();
      }),
  });
}
// A program with the name of Claude Code that runs a command as an agent does, through a shell, and without what says so in the
// environment. What comes out is as if the person had typed it. → [program, arguments] that run it
// made: the home is made up and nobody's, and fiindz is to look who is above it all the same
export function asAgent(p, args, { name = 'claude', made = true } = {}) {
  const win = process.platform === 'win32',
    file = p.at('as', win ? `${name}.exe` : name),
    bash = 'C:\\Program Files\\Git\\bin\\bash.exe', // Claude Code runs its commands with that one when it is there
    line = [process.execPath, BIN, 'frame', ...args].map((w) => `'${w.replaceAll("'", "'\\''")}'`).join(' '),
    more = `${line}; exit $?`, // there is always something after the command, so the shell stays
    shell = !win ? ['/bin/sh', '-c', more] : existsSync(bash) ? [bash, '-c', more] : ['powershell.exe', '-NoProfile', '-Command', `& ${line}`];
  if (!existsSync(file)) {
    mkdirSync(path.dirname(file), { recursive: true });
    if (!win) symlinkSync(process.execPath, file);
    else
      try {
        linkSync(process.execPath, file);
      } catch {
        copyFileSync(process.execPath, file);
      }
  }
  return [
    file,
    '-e',
    `process.title = ${JSON.stringify(name)}; // on Linux Node gives itself another name
for (const k of Object.keys(process.env)) if (/^(CLAUDE|CODEX)/.test(k)) delete process.env[k];
const [cmd, ...more] = ${JSON.stringify(shell)};
process.exitCode = require('node:child_process').spawnSync(cmd, more, { stdio: 'inherit', env: { ...process.env, ${made ? "FIINDZ_ABOVE: '1'" : ''} } }).status;`,
  ];
}
export const PASS = { ada: 'amber river seven kites', ben: 'basil ocean nine drums', carl: 'cedar storm five lamps' };
