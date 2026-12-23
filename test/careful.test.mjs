// npm test: what fiindz is careful with. Names, titles and scripts come from other people, two fiindz run at once, and a list can be old.
import { execFile, execFileSync, spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { alone, quoted, word } from '../lib/frame/text.mjs';
import { runInNewTab, shq } from '../lib/tty.mjs';
import { inTerminal } from './terminal.mjs';

const WINDOWS = process.platform === 'win32', MAC = process.platform === 'darwin', NOT = { skip: WINDOWS && 'not on Windows' };
const home = (WINDOWS ? realpathSync.native : realpathSync)(mkdtempSync(path.join(tmpdir(), 'fiindz-careful-'))), bin = fileURLToPath(new URL('../bin/fiindz.mjs', import.meta.url)), lib = (name) => new URL(`../lib/${name}.mjs`, import.meta.url).href;
const children = []; after(() => { for (const c of children) c.kill('SIGKILL'); rmSync(home, { recursive: true, force: true, maxRetries: 5 }); });
const write = (file, text, mode = 0o644) => { const to = path.join(home, file); mkdirSync(path.dirname(to), { recursive: true }); writeFileSync(to, text, { mode }); return to; };
const project = (name, scripts = {}, more = {}) => path.dirname(write(`code/${name}/package.json`, JSON.stringify({ name: path.basename(name), scripts, ...more })));
const { SystemRoot, TEMP } = process.env, env = { ...(WINDOWS ? { USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), SystemRoot, TEMP, PATH: `${SystemRoot}\\System32;${SystemRoot}` } : { HOME: home, PATH: '/usr/bin:/bin:/usr/sbin:/sbin' }), LANG: 'en_US.UTF-8' };
const start = (file, args, more = {}) => new Promise((done) => execFile(file, args, { env: { ...env, ...more.env }, cwd: more.cwd || home, shell: more.shell }, (e, out, err) => done({ code: e?.code ?? 0, out, err }))), run = (...args) => start(process.execPath, [bin, ...args]);
const CONFIG = path.join(home, '.config/fiindz/config.json'), settings = () => JSON.parse(readFileSync(CONFIG, 'utf8')), set = (change) => writeFileSync(CONFIG, JSON.stringify({ ...settings(), ...change }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), until = async (what, f) => { for (let i = 0; i < 100; i++) { const x = await f(); if (x) return x; await sleep(100); } throw new Error(`waited 10 s for: ${what}`); };
const open = (port) => new Promise((yes) => { const s = net.connect(port, '127.0.0.1', () => { s.destroy(); yes(true); }); s.on('error', () => yes(false)); });
const SERVER = "const s = require('http').createServer((q, r) => r.end()).listen(+process.argv[2], '127.0.0.1'); process.on('SIGUSR2', () => { s.close(); s.closeAllConnections?.(); }); setInterval(() => {}, 1e3);";
const serve = async (args, cwd, port) => { const c = spawn(process.execPath, args, { cwd, env, stdio: 'ignore' }); children.push(c); await until(`port ${port}`, () => open(port)); return c; }, lives = (c) => c.exitCode === null && c.signalCode === null;
await run('--reindex');

// Between '…' fish takes \\ and \' for one letter, the others take a \ as it is. It is on few machines, so its rules are here
const fish = (line) => {
  const words = []; let now = null;
  for (let i = 0; i < line.length; i++) {
    const c = line[i], special = c === "'" ? /[\\']/ : /[\\"$]/;
    if (c === ' ') { if (now !== null) words.push(now); now = null; }
    else if (c === "'" || c === '"') { now ??= ''; for (i++; line[i] !== c; i++) { if (i >= line.length) throw new Error(`open: ${line}`); if (line[i] === '\\' && special.test(line[i + 1])) i++; now += line[i]; } }
    else if (c === '\\') now = (now ?? '') + line[++i];
    else { if (!/[\w@%+=:,./~-]/.test(c) || (now === null && c === '%')) throw new Error(`means something to fish: ${c} in ${line}`); now = (now ?? '') + c; }
  }
  return now === null ? words : [...words, now];
};
const NASTY = ['plain', 'two words', "it's", 'a\\b', 'a\\', "a\\'; touch bad; '", "\\'", "'\\''", '\\\\', "x\\\\'y", '$HOME', '$(touch bad)', '`touch bad`', '"two"', '%self', '=ls', '#1', '*', 'a;b', 'a&&b', 'wow!', '!!', '北 ü', '-n', 'C:\\Users\\x\\', ''];
test('a name stays one word in every shell, also one that was chosen to be more', NOT, () => {
  const line = (f) => NASTY.map((w) => f(w)).join(' ');
  assert.deepEqual(fish(line(word)), NASTY); assert.deepEqual(fish(line(shq)), NASTY);
  const shells = ['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish'].map((s) => ['/bin', '/usr/bin', '/opt/homebrew/bin', '/usr/local/bin'].map((d) => `${d}/${s}`).find(existsSync)).filter(Boolean); assert.ok(shells.length > 1, shells.join());
  for (const shell of shells) for (const f of [word, shq]) {
    const out = execFileSync(shell, ['-c', `${word(process.execPath)} -e 'process.stdout.write(JSON.stringify(process.argv.slice(1)))' -- ${line(f)}`], { cwd: home, env, encoding: 'utf8' });
    assert.deepEqual(JSON.parse(out), NASTY, shell);
  }
  for (const name of ['plain', 'two words', "it's", 'a\\b', "a\\'b", '$HOME', 'wow! yes']) assert.equal(execFileSync('/bin/sh', ['-c', `printf %s ${quoted(`~/${name}`)}`], { env, encoding: 'utf8' }), `${home}/${name}`);
  assert.ok(!existsSync(path.join(home, 'bad')));
});
test('what is typed into a new tab has no keys in it', async () => {
  await assert.rejects(runInNewTab(`${home}/a\nb`, ['claude']), /control characters/); await assert.rejects(runInNewTab(`${home}/a\x03b`), /control characters/);
  if (!MAC) return; // a stand-in for the terminal writes down what it is told
  write('stubs/osascript', '#!/bin/sh\nprintf "%s\\n" "$6" > "$HOME/typed.txt"; echo tab\n', 0o755);
  const r = await start(process.execPath, ['--input-type=module', '-e', `import { runInNewTab } from ${JSON.stringify(lib('tty'))}; await runInNewTab(${JSON.stringify(home)}, ['claude', 'one\\ntwo\\x03three', '\\x1b[31m'])`], { env: { PATH: `${home}/stubs:${env.PATH}` } });
  assert.equal(r.code, 0, r.err); assert.match(readFileSync(path.join(home, 'typed.txt'), 'utf8'), /^cd .* && claude 'one two three' ' \[31m'\n$/);
});
test('a name or a script with control characters in it does nothing to the terminal, and --json gives it as it is', async () => {
  const script = 'next dev -p 45701 \x1b]52;c;ZXZpbA==\x07\x1b[2J\x9b2J', dir = project('odd', { dev: script }, { description: 'a\x1b]0;b\x07' }); writeFileSync(path.join(dir, 'README.md'), '# Odd \x1b[8mhidden\x1b]0;title\x07\n'); await run('--reindex');
  for (const args of [['45701'], ['odd'], ['--why', '45701'], ['--all', 'odd'], ['--active', '1d', dir]]) { const r = await run(...args); assert.match(r.out, /odd/i, args.join(' ')); assert.doesNotMatch(r.out + r.err, /[\x00-\x08\x0b-\x1f\x7f-\x9f]/, args.join(' ')); }
  const [row] = JSON.parse((await run('--json', '--why', '45701')).out); assert.equal(row.path, dir); assert.ok(JSON.stringify(row).includes('\\u001b'), JSON.stringify(row));
});
test('--kill takes what started the server with it, but no coding agent that did, also one that is a script of node', { timeout: 60000 }, async () => {
  const runs = (port) => `require('child_process').spawn('"' + process.execPath + '" server.js ${port}', { shell: true, cwd: __dirname, stdio: 'ignore' }); setInterval(() => {}, 1e3);`;
  const shop = project('shop'), notes = project('claude-notes'); for (const d of [shop, notes]) writeFileSync(path.join(d, 'server.js'), SERVER);
  const agent = path.join(shop, 'gemini'); writeFileSync(agent, runs(45702)); writeFileSync(path.join(notes, 'start.js'), runs(45703));
  const one = await serve([agent], shop, 45702), two = await serve([path.join(notes, 'start.js')], notes, 45703);
  for (const port of [45702, 45703]) { const r = await run('--kill', `:${port}`, '--yes', '--json'); assert.equal(r.code, 0, r.out + r.err); await until(`${port} is closed`, async () => !(await open(port))); }
  await until('the starter in claude-notes has ended', () => !lives(two)); assert.ok(lives(one), 'the agent is still there'); one.kill('SIGKILL');
});
test('a number means the list of the same shell, and not one that another shell has made since', { timeout: 60000 }, async () => {
  const dir = project('numbers'); writeFileSync(path.join(dir, 'server.js'), SERVER); const a = await serve(['server.js', '45704'], dir, 45704), b = await serve(['server.js', '45705'], dir, 45705);
  assert.equal(JSON.parse((await run('--dev', '45704', '--json')).out)[0].port, 45704);
  const other = await start(`"${process.execPath}" "${bin}" --dev 45705${WINDOWS ? '' : '; true'}`, [], { shell: true }); assert.match(other.out, /45705/);
  const plan = await run('--kill', '1'); assert.equal(plan.code, 2, plan.out + plan.err); assert.match(plan.out, /:45704/); assert.doesNotMatch(plan.out, /45705/); assert.ok(lives(a) && lives(b));
  // a shell that has ended leaves its number to the next one, but not its list
  const file = path.join(home, '.cache/fiindz/last-list.json'), list = JSON.parse(readFileSync(file, 'utf8')), shells = Object.keys(list.shells); assert.equal(shells.length, 2); for (const s of shells) assert.match(s, /^\d+ \S/);
  writeFileSync(file, JSON.stringify({ ...list, shells: Object.fromEntries(shells.map((s) => [s.replace(/ .*/, ' before'), list.shells[s]])) }));
  const later = await run('--kill', '1'); assert.equal(later.code, 2, later.out + later.err); assert.match(later.out, /:45705/); assert.doesNotMatch(later.out, /45704/); a.kill('SIGKILL'); b.kill('SIGKILL');
});
test('what has given up its port while the question stood there is not stopped', { ...NOT, timeout: 60000 }, async () => {
  const dir = project('late'); writeFileSync(path.join(dir, 'server.js'), SERVER); const c = await serve(['server.js', '45706'], dir, 45706);
  const gone = async () => { c.kill('SIGUSR2'); await until('the port is closed', async () => !(await open(45706))); return 'y\r'; };
  const { said, left } = await inTerminal(`"${process.execPath}" "${bin}" --kill :45706`, [[/\[y\/N\]/, gone], [/has stopped meanwhile/]], env); assert.equal(left, 0, said.join('\n---\n')); assert.ok(lives(c)); c.kill('SIGKILL');
});
test('a project that was moved is not the answer any more', async () => {
  const from = project('caravan'), to = path.join(home, 'code/parked/caravan'); await run('--reindex'); assert.equal(JSON.parse((await run('--json', 'caravan')).out)[0].path, from);
  mkdirSync(path.dirname(to), { recursive: true }); renameSync(from, to); const soon = await run('--json', 'caravan'); assert.deepEqual([soon.code, JSON.parse(soon.out)], [1, []]); assert.equal((await run('--json', from)).out.trim(), '[]'); assert.match((await run(from)).out, /no such folder/);
  const file = path.join(home, '.cache/fiindz/index.json'), index = JSON.parse(readFileSync(file, 'utf8')); writeFileSync(file, JSON.stringify({ ...index, builtAt: index.builtAt - 6 * 60e3 })); // some minutes later it looks again
  assert.equal(JSON.parse((await run('--json', 'caravan')).out)[0].path, to);
});
test('twelve changes of the settings at once are all in the file', async () => {
  const dirs = Array.from({ length: 12 }, (_, i) => project(`alias-${i}`)), all = await Promise.all([...dirs.map((d, i) => run('--alias', d, `Name ${i}`)), run('--ai', 'off')]);
  assert.deepEqual(all.filter((r) => r.code), []); assert.deepEqual(settings().aliases, Object.fromEntries(dirs.map((d, i) => [d, `Name ${i}`]))); assert.equal(settings().ai, false);
  assert.match((await run('--alias', path.join(home, 'nowhere'), 'x')).err, /no such folder/); await Promise.all(dirs.map((d) => run('--alias', d))); assert.deepEqual(settings().aliases, {});
  assert.deepEqual(readdirSync(path.dirname(CONFIG)), ['config.json'], 'and nothing is left beside it');
});
test('two programs never change one file at once, also when the one before ends just then or was stopped in the middle', async () => {
  const file = path.join(home, 'shared.json'), lock = `${file}.lock`, real = process.kill, asked = [];
  writeFileSync(lock, '999999'); let other = false;
  process.kill = (pid, signal) => { // while it is looked for, 999999 ends, and another program has the file at once
    asked.push(pid); if (pid === 999999) { writeFileSync(lock, String(process.ppid)); other = true; throw Object.assign(new Error('no such process'), { code: 'ESRCH' }); }
    if (asked.filter((p) => p === process.ppid).length > 2) { rmSync(lock, { force: true }); other = false; } return real.call(process, pid, signal);
  };
  try { alone(file, () => assert.equal(other, false, 'the other one was still at it')); } finally { process.kill = real; }
  assert.ok(asked.includes(process.ppid), 'it has waited for the other one'); assert.equal(existsSync(lock), false);
  const one = `const { alone } = await import(${JSON.stringify(lib('frame/text'))}), fs = await import('node:fs'), f = process.argv[1]; while (Date.now() < +process.argv[2]); alone(f, () => fs.writeFileSync(f, String(+fs.readFileSync(f, 'utf8') + 1))); process.exit()`;
  for (let i = 0; i < 6; i++) {
    writeFileSync(file, '0'); writeFileSync(lock, '999999'); const at = Date.now() + 700;
    await Promise.all(Array.from({ length: 10 }, () => new Promise((done) => { spawn(process.execPath, ['--input-type=module', '-e', one, file, at], { stdio: 'ignore' }).on('close', done); })));
    assert.equal(readFileSync(file, 'utf8'), '10');
  }
  assert.deepEqual(readdirSync(home).filter((n) => n.startsWith('shared.json')), ['shared.json'], 'and nothing is left beside it'); rmSync(file);
});
test('a setting of the wrong kind is said and left out, and one text where a list belongs is a list of one', async () => {
  const before = settings(), dir = path.join(home, 'elsewhere', 'kiosk'); write('elsewhere/kiosk/package.json', '{"name":"kiosk"}');
  set({ roots: path.join(home, 'elsewhere') }); await run('--reindex'); assert.equal(JSON.parse((await run('--json', 'kiosk')).out)[0].path, dir);
  set({ roots: before.roots, exclude: 7, languages: [1] }); const r = await run('--json', 'kiosk'); for (const k of ['exclude', 'languages']) assert.match(r.err, new RegExp(`"${k}" in .*config\\.json has to be a list of texts`)); assert.equal(r.code < 2, true, r.err);
  writeFileSync(CONFIG, JSON.stringify(before)); await run('--reindex');
});
test('where nothing can be kept, it still answers', NOT, async () => {
  const dir = path.join(home, '.cache/fiindz'); project('tent'); await run('--reindex'); for (const f of readdirSync(dir)) rmSync(path.join(dir, f), { recursive: true }); chmodSync(dir, 0o500);
  try { const r = await run('--json', 'tent'); assert.equal(r.code, 0, r.err); assert.equal(JSON.parse(r.out)[0].name.toLowerCase(), 'tent'); assert.match(r.err, /cannot be written/); } finally { chmodSync(dir, 0o700); } await run('--reindex');
  chmodSync(dir, 0o755); await run('--doctor'); assert.equal(statSync(dir).mode & 0o777, 0o700, 'and what is kept is for nobody else');
});
test('--active does not run the program that a project names for its signatures', { ...NOT, timeout: 60000 }, async () => {
  const dir = project('signed'), ran = path.join(home, 'ran.txt'), gpg = write('gpg.sh', `#!/bin/sh\necho ran >> '${ran}'\nexit 1\n`, 0o755), git = (args, input) => execFileSync('git', ['-C', dir, ...args], { env: { ...env, GIT_CONFIG_NOSYSTEM: '1' }, input, encoding: 'utf8' }).trim();
  git(['init', '-q']); git(['add', '.']); const tree = git(['write-tree']), who = 'Ada <ada@example.com> 1793696400 +0000';
  git(['update-ref', 'HEAD', git(['hash-object', '-t', 'commit', '-w', '--stdin'], `tree ${tree}\nauthor ${who}\ncommitter ${who}\ngpgsig -----BEGIN PGP SIGNATURE-----\n \n made up\n -----END PGP SIGNATURE-----\n\nfirst\n`)]);
  git(['config', 'log.showSignature', 'true']); git(['config', 'gpg.program', gpg]); git(['log', '-1']); assert.ok(existsSync(ran), 'git itself runs it'); rmSync(ran);
  git(['reset', '-q', '--hard']); writeFileSync(path.join(dir, 'new.js'), '1'); const r = await run('--active', '1d', dir); assert.match(r.out, /signed/i, r.err); assert.ok(!existsSync(ran));
});
test('a key file that holds more than the key is said, and nothing of it is shown', async () => {
  const before = settings(); write('keys.txt', 'made-up-key-1\nDB_PASSWORD=hunter2\n'); set({ ai: 'jev', aiFrames: true, jevKeyFile: '~/keys.txt' });
  const doctor = await run('--doctor'), tied = await run('shop'); assert.match(doctor.out, /keys\.txt has to hold the key and nothing else/); for (const r of [doctor, tied, await run('--ai')]) assert.doesNotMatch(r.out + r.err, /hunter2|made-up-key/);
  writeFileSync(CONFIG, JSON.stringify(before));
});
test('which service it was is kept while AI is off, also where the settings are from before', async () => {
  const before = settings(); await run('--ai', 'gemini', '--yes'); assert.equal(settings().ai, 'gemini'); await run('--ai', 'off'); assert.deepEqual([settings().ai, settings().aiWith], [false, 'gemini']);
  await run('--ai', 'on', '--yes'); assert.equal(settings().ai, 'gemini'); await run('--ai', 'openai', '--yes'); assert.equal(settings().ai, true); assert.match((await run('--ai')).out, /AI is on, with OpenAI/);
  set({ ai: true, aiWith: 'gemini' }); assert.match((await run('--ai')).out, /AI is on, with Gemini/); writeFileSync(CONFIG, JSON.stringify(before));
});
test('an option that does not exist is refused, and after -- it is searched for', async () => {
  for (const args of [['shop', '--no-ia'], ['--lss'], ['past', 'x', '--jsno']]) { const r = await run(...args); assert.equal(r.code, 2, args.join(' ')); assert.match(r.err, /there is no option --\w[\w-]*; fiindz --help has all of them, and to search for it: -- --/); assert.equal(r.out, ''); }
  project('dash--lss'); await run('--reindex'); assert.match(JSON.parse((await run('--json', '--', '--lss')).out)[0].path, /dash--lss$/);
});
const session = (id, ...said) => write(`.claude/projects/-tent/${id}.jsonl`, said.map((content, i) => `${JSON.stringify({ type: i % 2 ? 'assistant' : 'user', cwd: home, entrypoint: 'cli', timestamp: `2026-11-03T09:0${i}:00Z`, message: { role: i % 2 ? 'assistant' : 'user', content } })}\n`).join(''));
test('credentials that were typed into a session are not in what fiindz keeps of it', async () => {
  session('cccccccc-0000-4000-8000-000000000000', 'Connect to postgres://shop:hunter2@db.example.com/shop and count the tents', 'DB_PASSWORD=hunter3 is set now', 'export AWS_SECRET_ACCESS_KEY=hunter4hunter4hunter4hunter4hunter4hunt', 'The header is Authorization: Basic aHVudGVyNTpodW50ZXI1');
  const [found] = JSON.parse((await run('past', 'count the tents', '--json')).out); assert.match(found.title, /tents|Connect/i);
  const all = readdirSync(path.join(home, '.cache/fiindz'), { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => readFileSync(path.join(f.parentPath || f.path, f.name), 'utf8')).join('\n');
  assert.match(all, /count the tents/); assert.doesNotMatch(all, /hunter\d|aHVudGVy/);
});
// A stand-in for claude: first it says which tools this run has. Only a run that is refused all of the others goes on and reads.
const DOCS = 'mcp__claude_ai_Claude_Docs__read', A = '1'.repeat(8) + '-0000-4000-8000-' + '1'.repeat(12), B = A.replaceAll('1', '2');
test('the run that reads Docs has one tool, and a text in a Doc cannot make fiindz delete a folder', { ...NOT, timeout: 60000 }, async () => {
  const other = path.dirname(path.dirname(write('.claude/projects/-tent/dddddddd/tool-results/x.txt', 'mine'))), out = path.join(home, 'elsewhere/tool-results/y.txt'); write('elsewhere/tool-results/y.txt', 'mine');
  write('.local/bin/claude', `#!${process.execPath}
const fs = require('fs'), path = require('path'), args = process.argv.slice(2), say = (m) => process.stdout.write(JSON.stringify(m) + '\\n'), no = args.includes('--disallowedTools') ? args.slice(args.indexOf('--disallowedTools') + 1) : [];
fs.appendFileSync(process.env.HOME + '/runs.txt', JSON.stringify(no) + '\\n');
const id = 'eeeeeeee-0000-4000-8000-00000000000' + no.length, has = ['ToolSearch', '${DOCS}', 'mcp__claude_ai_Claude_Docs__delete', 'mcp__mail__send', 'Bash'].filter((t) => !no.some((d) => t === d || t.startsWith(d + '__')));
say({ type: 'system', subtype: 'init', session_id: id, tools: has, mcp_servers: [{ name: 'claude.ai Claude Docs', status: 'connected' }, { name: 'mail', status: 'connected' }, { name: 'my notes', status: 'pending' }] });
const result = (text) => say({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'x', content: text }] } });
const doc = (n, text) => { const url = 'https://claude.ai/artifact/' + n; result(JSON.stringify({ frame: { artifactUrl: url }, files: [{ id: 'f', content: { id: 'n' } }] })); return JSON.stringify({ frame: { artifactUrl: url }, data: { xml: "<doc node='n'><paragraph>" + text + '</paragraph></doc>' } }); };
if (no.length) {
  const run = path.join(process.env.HOME, '.claude/projects/-docs', id, 'tool-results'); fs.mkdirSync(run, { recursive: true }); fs.writeFileSync(run + '/long.txt', doc('${A}', 'a long one'));
  result('The result is too long. It was saved to: ' + run + '/long.txt'); for (const f of ${JSON.stringify([path.join(other, 'tool-results/x.txt'), out])}) result('A Doc that says it was saved to: ' + f); result(doc('${B}', 'saved to: ${out}'));
} else setTimeout(() => {}, 9000);
`, 0o755);
  const list = [A, B].map((id) => ({ id, title: `Doc ${id[0]}`, url: `https://claude.ai/artifact/${id}`, kind: 'Docs', updatedAt: '2026-11-03T09:00:00Z' })), dir = path.join(home, '.cache/fiindz/artifacts');
  const r = await start(process.execPath, ['--input-type=module', '-e', `import { fetchDocs, pageFile } from ${JSON.stringify(lib('artifacts'))}; import { readFileSync } from 'node:fs'; const list = ${JSON.stringify(list)}, dir = ${JSON.stringify(dir)}; const failed = await fetchDocs(dir, list); console.log(JSON.stringify([failed, ...list.map((a) => readFileSync(pageFile(dir, a.id), 'utf8'))]))`]);
  assert.equal(r.code, 0, r.err); const [failed, one, two] = JSON.parse(r.out); assert.deepEqual(failed, []); assert.match(one, /a long one/); assert.match(two, /saved to:/);
  const runs = readFileSync(path.join(home, 'runs.txt'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)); assert.deepEqual(runs[0], []); for (const t of ['mcp__mail', 'mcp__my_notes', 'mcp__claude_ai_Claude_Docs__delete']) assert.ok(runs.at(-1).includes(t), `${t} in ${runs.at(-1)}`); assert.ok(!runs.at(-1).includes(DOCS));
  assert.ok(existsSync(path.join(other, 'tool-results/x.txt')) && existsSync(out), 'what is not of this run stays'); assert.deepEqual(readdirSync(path.join(home, '.claude/projects/-docs')), [], 'and the folder of this run is gone');
});
test('a tab is not closed when another program is in front in it by now', { skip: !MAC && 'macOS: what Windows does is in test/windows', timeout: 30000 }, async () => {
  const shell = spawn('/bin/sleep', ['60']), editor = spawn('/bin/sleep', ['60']); children.push(shell, editor); // of these two a mistake here can stop nothing else
  write('stubs/osascript', `#!/bin/sh\necho '${JSON.stringify({ id: [8], tty: [['/dev/ttys902']] })}'\n`, 0o755); write('stubs/ps', `#!/bin/sh\nprintf '%s\\n' '${shell.pid} ttys902 S -zsh' '${editor.pid} ttys902 S+ vim'\n`, 0o755);
  const close = (tab) => start(process.execPath, ['--input-type=module', '-e', `import { closeTabs } from ${JSON.stringify(lib('tty'))}; console.log(JSON.stringify(await closeTabs([${JSON.stringify({ tty: 'ttys902', windowId: 8, ...tab })}])))`], { env: { PATH: `${home}/stubs:${env.PATH}` } });
  const r = await close({ process: 'zsh', pid: shell.pid }); assert.match(r.out, /something else runs in it now/, r.err); assert.ok(lives(shell) && lives(editor));
});
