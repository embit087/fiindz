// npm test: the command as a new user meets it, in an empty home folder
import { execFile, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const WINDOWS = process.platform === 'win32';
const home = (WINDOWS ? realpathSync.native : String)(mkdtempSync(path.join(tmpdir(), 'fiindz-'))), bin = fileURLToPath(new URL('../bin/fiindz.mjs', import.meta.url)); // Windows may write this folder C:\Users\RUNNER~1\…
after(() => rmSync(home, { recursive: true, force: true, maxRetries: 5 }));
const project = (name, file, text) => { const dir = path.join(home, 'code', name); mkdirSync(dir, { recursive: true }); writeFileSync(path.join(dir, file), text); return dir; };
const shop = project('shop', 'package.json', JSON.stringify({ name: 'shop', scripts: { dev: 'next dev -p 45671' }, dependencies: { next: '16' } }));
project('muller-api', 'package.json', JSON.stringify({ name: 'muller-api', scripts: { dev: 'PORT=45672 node server.js' } }));
const { SystemRoot, TEMP } = process.env, env = { ...(WINDOWS ? { USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), SystemRoot, TEMP, PATH: `${SystemRoot}\\System32;${SystemRoot}` } : { HOME: home, PATH: '/usr/bin:/bin:/usr/sbin:/sbin' }), OPENAI_API_KEY: 'not-a-key' };
const run = (...args) => new Promise((done) => execFile(process.execPath, [bin, ...args], { env }, (e, out, err) => done({ code: e?.code ?? 0, out, err })));

test('a port, a URL and a name lead to the project', async () => {
  for (const what of ['45671', 'http://localhost:45671/cart?x=1', 'shop']) assert.equal(JSON.parse((await run('--json', what)).out)[0].path, shop, what);
  assert.match((await run('mueller')).out, /muller-api/);
});
test('AI is off, also when a key is there, until it is turned on', async () => {
  assert.match((await run('--doctor')).out, /AI +off/);
  assert.equal((await run('--ai', 'on')).code, 2, 'asks first, so it needs a terminal');
  await run('--ai', 'on', '--yes');
  assert.match((await run('--doctor')).out, /AI +on/);
  await run('--ai', 'off');
  assert.equal(JSON.parse(readFileSync(path.join(home, '.config/fiindz/config.json'), 'utf8')).ai, false);
});
test('settings with a mistake in them are said, and not written over', async () => {
  const file = path.join(home, '.config/fiindz/config.json'), before = readFileSync(file, 'utf8'), bad = `${before.trim().slice(0, -1)}, }`; writeFileSync(file, bad);
  const found = await run('--json', '45671'); assert.equal(JSON.parse(found.out)[0].path, shop); assert.match(found.err, /config\.json cannot be read: .*\. fiindz goes on without it/);
  for (const args of [['--ai', 'on', '--yes'], ['--ai', 'off'], ['--alias', shop, 'The shop']]) { const r = await run(...args); assert.equal(r.code, 2, args.join(' ')); assert.match(r.err, /Nothing is changed in it/); assert.equal(readFileSync(file, 'utf8'), bad); }
  writeFileSync(file, before); assert.equal((await run('--alias', shop, 'The shop')).code, 0); assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), { ...JSON.parse(before), aliases: { [shop]: 'The shop' } });
  await run('--alias', shop); assert.equal(readFileSync(file, 'utf8'), before);
});
test('without Claude Code it says so', async () => {
  const past = await run('past', 'anything');
  assert.equal(past.code, 1); assert.match(past.out, /no Claude Code sessions/);
  assert.match((await run('artifacts')).err, /claude is not installed|sign in to Claude Code first/); // it also looks in /usr/local/bin
});

// Made-up sessions, with what Claude Code writes down when one of them makes or changes an artifact. A link has the id of the
// artifact as it is, or shorter, in base 58.
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz', uuid = (c) => `${String(c).repeat(8)}-0000-4000-8000-${String(c).repeat(12)}`;
const link = (n) => { let left = BigInt(`0x${uuid(n).replaceAll('-', '')}`), id = ''; for (; left; left /= 58n) id = B58[left % 58n] + id; return `https://claude.ai/artifact/${id}`; };
const write = (file, text) => { const to = path.join(home, file); mkdirSync(path.dirname(to), { recursive: true }); writeFileSync(to, text, { mode: 0o755 }); return to; };
const talk = (name, title, ...calls) => {
  const row = (m, role, content) => ({ type: role, cwd: shop, entrypoint: 'cli', timestamp: new Date(Date.UTC(2026, 10, 3, 9 + 'abcd'.indexOf(name[0]), m)).toISOString(), message: { role, content } });
  const rows = calls.flatMap(([tool, input, answer, is_error], i) => [row(2 * i + 1, 'assistant', [{ type: 'tool_use', id: `toolu_${name[0]}${i}`, name: tool, input }]), row(2 * i + 2, 'user', [{ tool_use_id: `toolu_${name[0]}${i}`, type: 'tool_result', content: [{ type: 'text', text: answer }], is_error }])]);
  write(`.claude/projects/${shop.replace(/[^A-Za-z0-9]/g, '-')}/${name}.jsonl`, [...(title ? [row(0, 'user', title)] : []), ...rows].map((x) => `${JSON.stringify(x)}\n`).join(''));
};
const makeUp = () => {
  talk(uuid('a'), 'Plan the spring roadmap', ['Artifact', { file_path: 'x.html', url: link(4) }, `That did not work: ${link(4)}`, true], ['Artifact', { file_path: 'x.html' }, `Published x.html at ${link(1)}`], ['Artifact', { action: 'list' }, `1. ${link(4)}`]);
  talk(uuid('b'), 'Change the roadmap', ['mcp__claude-artifacts__edit_version', { slug: uuid(1) }, `{"url":"${link(1)}"}`], ['mcp__claude_ai_Claude_Docs__update', { ref: {} }, `saved https://claude.ai/code/artifact/${uuid(3)}`]);
  talk(uuid('d'), 'Correct the roadmap', ['mcp__claude-artifacts__edit_version', { slug: uuid(1) }, `{"url":"${link(1)}"}`]);
  talk(uuid('c'), 'Explain how the invoices are numbered');
  talk(`${uuid('c')}/subagents/agent-1`, '', ['mcp__claude-artifacts__publish_version', { title: 'Billing' }, `{"url":"${link(2)}"}`]); // made by an agent this session has started
  const items = [[4, 'Not from here'], [1, 'Roadmap'], [2, 'Billing'], [3, 'Notes']].map(([n, title], i) => ({ id: link(n).split('/').pop(), title, url: link(n), kind: 'web page', updatedAt: `2026-11-0${9 - i}T09:00:00Z` }));
  write('.cache/fiindz/artifacts/list.json', JSON.stringify({ at: Date.now(), items, pages: {} })); // this new, so claude is not asked for it
};
test('an artifact leads back to the session that made it', async () => {
  makeUp();
  const by = async (...args) => { const r = await run(...args); return [r.code, JSON.parse(r.out).map((x) => [x.title, x.made, x.folder])]; };
  assert.deepEqual(await by('past', link(1), '--json'), [0, [['Plan the spring roadmap', true, shop], ['Correct the roadmap', false, shop], ['Change the roadmap', false, shop]]], 'the one that made it, then the latest change first');
  assert.deepEqual(await by('--json', `https://claude.ai/code/artifact/${uuid(2)}`), [0, [['Explain how the invoices are numbered', true, shop]]], 'the link alone, and an agent made it');
  assert.equal((await run('--path', link(1))).out.trim(), shop);
  assert.match((await run(link(1))).out, /the first one made this artifact, the others changed it/);
  assert.match((await run(link(3))).out, /Change the roadmap[^]*this session changed the artifact; the one that made it is gone/);
  assert.deepEqual(await by(link(4), '--json'), [1, []], 'a call that failed, and a list that has the link, are no sign of it');
  const none = await run('past', link(4)); assert.equal(none.code, 1); assert.match(none.out, /no session on this computer made this artifact/);
  const all = JSON.parse((await run('artifacts', '--json')).out);
  assert.deepEqual(all.map((x) => [x.title, x.session?.title, x.session?.made]), [['Not from here', undefined, undefined], ['Roadmap', 'Plan the spring roadmap', true], ['Billing', 'Explain how the invoices are numbered', true], ['Notes', 'Change the roadmap', false]]);
  assert.ok(all[1].session.resume.endsWith(`claude --resume ${uuid('a')}`), all[1].session.resume);
  assert.equal(JSON.parse((await run('artifacts', link(2), '--json')).out)[0].title, 'Billing');
});
test('Ctrl-R in the artifacts goes on with that session', { skip: WINDOWS && 'done in Windows Terminal, test/windows', timeout: 60000 }, async (t) => {
  makeUp(); write('stubs/claude', '#!/bin/sh\necho "claude in $PWD: $*"\n');
  const start = `"${process.execPath}" "${bin}" artifacts`, terminal = process.platform === 'darwin' ? `script -q /dev/null ${start}` : `script -qec '${start}' /dev/null`; // a terminal nobody sees
  const child = spawn('/bin/sh', ['-c', `cat | ${terminal}`], { detached: true, env: { ...env, TERM: 'xterm', PATH: `${home}/stubs:${env.PATH}` } }); let out = '';
  t.after(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* it has ended */ } });
  const steps = [[/Ctrl-R its session/, '\x12'], [/no session on this computer made this artifact/, '\x1b[B\x12'], [/claude in/]];
  child.stdout.on('data', (d) => { out += d; if (!steps[0]?.[0].test(out)) return; const [, keys] = steps.shift(); if (keys) child.stdin.write(keys); else child.stdin.end(); });
  await new Promise((done) => child.on('close', done));
  assert.ok(out.includes(`claude in ${realpathSync(shop)}: --resume ${uuid('a')}`) || out.includes(`claude in ${shop}: --resume ${uuid('a')}`), out);
});
test('the panel goes on with that session in a new tab', { skip: process.platform !== 'darwin' && 'macOS: what Windows does is in test/windows', timeout: 60000 }, async (t) => {
  makeUp(); write('stubs/osascript', '#!/bin/sh\ncase "$4" in *NSPerformService*) printf "%s\\n" "$5" "$6" > "$HOME/tab.txt"; echo tab;; *) echo null;; esac\n');
  const child = spawn(process.execPath, [bin, 'tty', '--serve'], { env: { ...env, PATH: `${home}/stubs:${env.PATH}` } }), said = []; let rest = '', more = () => {}; t.after(() => child.kill());
  child.stdout.on('data', (d) => { const lines = (rest + d).split('\n'); rest = lines.pop(); said.push(...lines.map((l) => JSON.parse(l))); more(); });
  const until = (what) => new Promise((done) => { more = () => { const hit = said.find(what); if (hit) done(hit); }; more(); }), send = (m) => child.stdin.write(`${JSON.stringify(m)}\n`);
  send({ id: 1, q: '', mode: 'artifacts' });
  const { rows } = await until((m) => m.type === 'rows' && m.id === 1 && m.traced);
  assert.deepEqual(rows.map((r) => [r.title, r.from?.title]), [['Not from here', undefined], ['Roadmap', 'Plan the spring roadmap'], ['Billing', 'Explain how the invoices are numbered'], ['Notes', 'Change the roadmap']]);
  send({ id: 2, q: link(1), mode: 'past' });
  const found = await until((m) => m.type === 'rows' && m.id === 2); assert.deepEqual([found.note, found.rows[0].title, found.rows[0].top], ['the first one made this artifact, the others changed it', 'Plan the spring roadmap', true]);
  send({ go: rows[0].id, mode: 'artifacts', back: true }); assert.equal((await until((m) => m.type === 'gone')).note, 'could not continue that session'); assert.ok(!existsSync(path.join(home, 'tab.txt')));
  send({ go: rows[1].id, mode: 'artifacts', back: true }); await until((m) => m.type === 'went'); child.stdin.end();
  assert.equal(readFileSync(path.join(home, 'tab.txt'), 'utf8'), `${shop}\ncd ${shop} && claude --resume ${uuid('a')}\n`);
});

test('a server that runs is found by its port, listed and stopped', { timeout: 60000 }, async (t) => {
  const child = spawn(process.execPath, ['-e', "require('http').createServer((q, r) => r.end('ok')).listen(45673, '127.0.0.1', () => console.log('up'))"], { cwd: shop });
  t.after(() => child.kill());
  const port = '45673', ended = new Promise((done) => child.once('exit', done));
  await new Promise((up) => child.stdout.once('data', up));
  const [row] = JSON.parse((await run('--json', port)).out);
  assert.deepEqual([row?.path, row?.running, row?.pid], [realpathSync(shop), true, child.pid]);
  assert.match((await run('--ls')).out, new RegExp(port));
  await run('--kill', `:${port}`, '--yes'); await ended;
  assert.deepEqual(JSON.parse((await run('--json', port)).out), []);
});
test('the version is the one in package.json', async () => {
  assert.equal((await run('--version')).out.trim(), JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version);
});
test('a new session gets what was picked, and the folders it may read', async () => {
  const { startFrom } = await import('../lib/scope.mjs'), page = path.join(home, 'pages/a1/index.html');
  const { folder, file, args } = startFrom([
    { kind: 'artifact', title: "It's the plan", url: 'https://claude.ai/artifact/x', about: 'A plan', page }, { kind: 'artifact', title: 'No copy', url: 'https://claude.ai/artifact/y' },
    { kind: 'codebase', title: 'shop', dir: shop }, { kind: 'codebase', title: 'shop', dir: shop }, { kind: 'codebase', title: 'api', dir: path.join(home, 'code/muller-api') },
    { kind: 'session', title: 'Invoice export', dir: path.join(shop, 'src'), file: '/x/1.jsonl', prompts: ['export a csv'], recap: 'It works.' },
  ], { home, dir: path.join(home, 'scopes'), more: ['--model', 'opus'] });
  const text = readFileSync(file, 'utf8');
  assert.equal(folder, shop);
  assert.deepEqual(args.slice(args.indexOf('--add-dir') + 1), [path.dirname(file), path.join(home, 'code/muller-api'), path.dirname(page)], 'not the folder itself, nor one inside it');
  assert.deepEqual(args.slice(2, 6), ['--name', "It's the plan + No copy + shop + 2 more", '--model', 'opus']);
  assert.match(args[1], /scope\.md/);
  for (const part of ['https://claude.ai/artifact/x', 'No copy here', 'export a csv', 'It works.', '(this session runs here)']) assert.ok(text.includes(part), part);
  assert.equal(text.split('**shop**').length, 2, 'the same thing only once');
});
