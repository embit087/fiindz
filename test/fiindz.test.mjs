// npm test: the command as a new user meets it, in an empty home folder
import { execFile, execFileSync, spawn } from 'node:child_process';
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { unquoted } from '../lib/win.mjs';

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
test('a running server in a folder with a name that is not English, where no language is set', async () => {
  const dir = project('北 garden, Müller', 'package.json', '{"name":"garden"}'), server = spawn(process.execPath, ['-e', "require('http').createServer((q, r) => r.end()).listen(45673, '127.0.0.1', () => console.log('on'))", '北'], { cwd: dir, env, stdio: ['ignore', 'pipe', 'ignore'] });
  try { await new Promise((on) => server.stdout.once('data', on)); const [found] = JSON.parse((await run('--json', '45673')).out); assert.deepEqual([found.path, found.running], [realpathSync(dir), true]); } finally { server.kill(); }
});
test('AI is off, also when a key is there, until it is turned on', async () => {
  assert.match((await run('--doctor')).out, /AI +off/);
  assert.equal((await run('--ai', 'on')).code, 2, 'asks first, so it needs a terminal');
  await run('--ai', 'on', '--yes');
  assert.match((await run('--doctor')).out, /AI +on/);
  const file = path.join(home, '.config/fiindz/config.json'), kept = () => JSON.parse(readFileSync(file, 'utf8'));
  writeFileSync(file, JSON.stringify({ ...kept(), aiFrames: undefined })); // turned on before there were frames: asked again for those
  const old = await run('--ai'); assert.match(old.out, /AI is on, with OpenAI, but not for frames yet[\s\S]*making a frame/); assert.equal((await run('--ai', 'on')).code, 2); assert.equal(kept().aiFrames, undefined);
  assert.match((await run('--doctor')).out, /not for frames yet/);
  await run('--ai', 'on', '--yes'); assert.deepEqual([kept().ai, kept().aiFrames], [true, true]); assert.doesNotMatch((await run('--ai')).out, /not for frames/);
  await run('--ai', 'off'); assert.equal(kept().ai, false);
});
test('an update of fiindz does not change the panel of a Mac, and --doctor says so', { skip: process.platform !== 'darwin' && 'the panel of Windows is made again by itself, and Linux has none' }, async () => {
  const at = fileURLToPath(new URL('../panel/', import.meta.url)), says = async () => (await run('--doctor')).out.match(/^panel +(.*)$/m)?.[1], app = path.join(home, 'Applications/Fiindz Panel.app/Contents');
  const line = readFileSync(`${at}install.sh`, 'utf8').match(/^made=.*$/m)[0], made = execFileSync('/bin/bash', ['-c', `here=$1; ${line}\necho "$made"`, '-', at], { encoding: 'utf8' }).trim(); assert.match(made, /^[0-9a-f]{16}$/);
  assert.equal(await says(), 'off (fiindz --panel on)'); mkdirSync(app, { recursive: true });
  writeFileSync(path.join(app, 'Info.plist'), '<key>FiindzScript</key><string>x</string>'); assert.equal(await says(), 'on, but older than this fiindz: fiindz --panel on makes it again');
  writeFileSync(path.join(app, 'Info.plist'), `<key>FiindzMade</key><string>${made}</string>`); assert.equal(await says(), 'on · Option+F'); rmSync(path.join(home, 'Applications'), { recursive: true });
});
test('words in single quotes are one, also where the shell does not know them', () => {
  const cmd = (...words) => unquoted(words, true);
  assert.deepEqual(cmd('frame', 'use', "'the", 'tax', "office'", '--new'), ['frame', 'use', 'the tax office', '--new']);
  assert.deepEqual(cmd("'http://pc:4620/i#a_-'", "'#1,#3'"), ['http://pc:4620/i#a_-', '#1,#3']);
  assert.deepEqual(cmd('send', 'ada', "'What", "is", "Ben''s", "number?'"), ['send', 'ada', "What is Ben's number?"]);
  assert.deepEqual(cmd("don't", "'open", 'end', "'"), ["don't", 'open end ']); assert.deepEqual(cmd("'left", 'open'), ["'left", 'open']);
  assert.deepEqual(unquoted(["'a", "b'"], false), ["'a", "b'"]);
});
test('settings with a mistake in them are said, and not written over', async () => {
  const file = path.join(home, '.config/fiindz/config.json'), before = readFileSync(file, 'utf8'), bad = `${before.trim().slice(0, -1)}, }`; writeFileSync(file, bad);
  const found = await run('--json', '45671'); assert.equal(JSON.parse(found.out)[0].path, shop); assert.match(found.err, /config\.json cannot be read: .*\. fiindz goes on without it/);
  for (const args of [['--ai', 'on', '--yes'], ['--ai', 'off'], ['--alias', shop, 'The shop']]) { const r = await run(...args); assert.equal(r.code, 2, args.join(' ')); assert.match(r.err, /Nothing is changed in it/); assert.equal(readFileSync(file, 'utf8'), bad); }
  writeFileSync(file, before); assert.equal((await run('--alias', shop, 'The shop')).code, 0); assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), { ...JSON.parse(before), aliases: { [shop]: 'The shop' } });
  await run('--alias', shop); assert.equal(readFileSync(file, 'utf8'), before);
});
test('settings that are a link, or that only you may read, stay that', { skip: WINDOWS && 'not on Windows' }, async () => {
  const file = path.join(home, '.config/fiindz/config.json'), real = path.join(home, 'dotfiles.json'); renameSync(file, real); chmodSync(real, 0o600); symlinkSync(real, file);
  await run('--alias', shop, 'The shop'); assert.deepEqual([lstatSync(file).isSymbolicLink(), statSync(real).mode & 0o777, JSON.parse(readFileSync(real, 'utf8')).aliases], [true, 0o600, { [shop]: 'The shop' }]);
  await run('--alias', shop); rmSync(file); renameSync(real, file);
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
const talk = ([name, hour, { via = 'cli', dir = shop, cwd = shop } = {}], title, ...calls) => {
  const row = (m, role, content) => ({ type: role, cwd, entrypoint: via, timestamp: new Date(Date.UTC(2026, 10, 3, hour, m)).toISOString(), message: { role, content } });
  const rows = calls.flatMap(([tool, input, answer, is_error], i) => [row(2 * i + 1, 'assistant', [{ type: 'tool_use', id: `toolu_${name[0]}${i}`, name: tool, input }]), row(2 * i + 2, 'user', [{ tool_use_id: `toolu_${name[0]}${i}`, type: 'tool_result', content: [{ type: 'text', text: answer }], is_error }])]);
  write(`.claude/projects/${dir.replace(/[^A-Za-z0-9]/g, '-')}/${name}.jsonl`, [...(title ? [row(0, 'user', title)] : []), ...rows].map((x) => `${JSON.stringify(x)}\n`).join(''));
};
const publish = (n) => ['Artifact', { file_path: 'x.html' }, `Published x.html at ${link(n)}`], change = (n) => ['mcp__claude-artifacts__edit_version', { slug: uuid(n) }, `{"url":"${link(n)}"}`];
const makeUp = (at = Date.now()) => { // at: when claude.ai was asked for the list; one this new is not asked for again
  talk([uuid('a'), 9], 'Plan the spring roadmap', ['Artifact', { file_path: 'x.html', url: link(4) }, `That did not work: ${link(4)}`, true], publish(1), ['Artifact', { action: 'list' }, `1. ${link(4)}`]);
  talk([uuid('b'), 10], 'Change the roadmap', change(1), publish(1), ['mcp__claude_ai_Claude_Docs__update', { ref: {} }, `saved https://claude.ai/code/artifact/${uuid(3)}`]);
  talk([uuid('d'), 12], 'Correct the roadmap', change(1)); talk([`${uuid('d')}/subagents/agent-2`, 8], '', change(1)); // the agent was there before
  talk([uuid('e'), 13, { via: 'sdk-cli' }], 'Write the report of the night', publish(5)); // claude -p, from a script
  talk([uuid('f'), 14, { dir: 'gone' }], 'Count the stock', publish(6)); // started in a folder that is not written down
  talk([uuid('c'), 11, { cwd: shop.replace(/^[A-Z]:/, (d) => d.toLowerCase()) }], 'Explain how the invoices are numbered'); // started by VS Code, which says c: for C:
  talk([`${uuid('c')}/subagents/agent-1`, 11], '', ['mcp__claude-artifacts__publish_version', { title: 'Billing' }, `{"url":"${link(2)}"}`]); // made by an agent this session has started
  const items = [[4, 'Not from here'], [1, 'Roadmap'], [2, 'Billing'], [3, 'Notes']].map(([n, title], i) => ({ id: link(n).split('/').pop(), title, url: link(n), kind: 'web page', updatedAt: `2026-11-0${9 - i}T09:00:00Z` }));
  write('.cache/fiindz/artifacts/list.json', JSON.stringify({ at, items, pages: {} }));
};
test('an artifact leads back to the session that made it', async () => {
  makeUp();
  const by = async (...args) => { const r = await run(...args); return [r.code, JSON.parse(r.out).map((x) => [x.title, x.made, x.folder])]; };
  assert.deepEqual(await by('past', link(1), '--json'), [0, [['Plan the spring roadmap', true, shop], ['Correct the roadmap', false, shop], ['Change the roadmap', false, shop]]], 'the one that made it, then the latest change first');
  assert.deepEqual(await by('--json', `https://claude.ai/code/artifact/${uuid(2)}`), [0, [['Explain how the invoices are numbered', true, shop]]], 'the link alone, and an agent made it');
  assert.equal((await run('--path', link(1))).out.trim(), shop);
  for (const [n, why] of [[4, /no session on this computer made this artifact/], [6, /the folder of "Count the stock" is not recorded/]]) { const r = await run('--path', link(n)); assert.deepEqual([r.code, r.out], [1, ''], 'nothing that cd would take for a folder'); assert.match(r.err, why); }
  assert.match((await run(link(1))).out, /the first one made this artifact, the others changed it/);
  assert.match((await run(link(3))).out, /Change the roadmap[^]*this session changed the artifact; the one that made it is gone/);
  assert.deepEqual(await by(link(4), '--json'), [1, []], 'a call that failed, and a list that has the link, are no sign of it');
  const none = await run('past', link(4)); assert.equal(none.code, 1); assert.match(none.out, /no session on this computer made this artifact/);
  const all = JSON.parse((await run('artifacts', '--json')).out);
  assert.deepEqual(all.map((x) => [x.title, x.session?.title, x.session?.made]), [['Not from here', undefined, undefined], ['Roadmap', 'Plan the spring roadmap', true], ['Billing', 'Explain how the invoices are numbered', true], ['Notes', 'Change the roadmap', false]]);
  assert.ok(all[1].session.resume.endsWith(`claude --resume ${uuid('a')}`), all[1].session.resume);
  const shut = path.join(home, '.claude/projects/-shut'); mkdirSync(shut); chmodSync(shut, 0); // a folder that may not be read does not hide the others
  try { assert.equal(JSON.parse((await run('artifacts', link(2), '--json')).out)[0].session.title, 'Explain how the invoices are numbered'); } finally { chmodSync(shut, 0o755); rmSync(shut, { recursive: true }); }
});
test('in a narrow window the help is broken between words, and no word is lost, also in its tables', { skip: WINDOWS && 'the terminal there is tested in test/windows' }, async () => {
  const inWindow = (columns, args) => { const start = `/bin/sh -c "stty cols ${columns}; '${process.execPath}' '${bin}' ${args}"`; return new Promise((done) => execFile('/bin/sh', ['-c', process.platform === 'darwin' ? `script -q /dev/null ${start} < /dev/null` : `script -qec '${start.replaceAll("'", `'\\''`)}' /dev/null < /dev/null`], { env: { ...env, TERM: 'xterm', NO_COLOR: '1' } }, (e, out) => done(out.replaceAll('\r', '').replace(/^(\^D)?[\b]*/, '')))); };
  const words = (text) => text.replace(/[│┌┐└┘├┤┬┴┼─]/g, ' ').split(/\s+/).filter(Boolean).join(' '); // the lines of a table are not words
  for (const args of ['--help', '--ai']) {
    const all = (await run(args)).out;
    for (const columns of [80, 120]) { const out = await inWindow(columns, args), widest = Math.max(...out.split('\n').map((l) => l.length)); assert.equal(words(out), words(all)); assert.ok(widest < columns && widest > columns * 0.8, `${args}: ${widest} of ${columns}`); }
  }
  // In Chinese a line is broken between two characters: every character has to be there, in its order, and fit.
  const wide = (l) => [...l].reduce((n, ch) => n + (/[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]/.test(ch) ? 2 : 1), 0);
  const chars = (text) => text.replace(/[│┌┐└┘├┤┬┴┼─\s]/g, ''), zh = (await run('--help', '--zhtw')).out;
  assert.match(zh, /工作階段/);
  for (const columns of [80, 120]) { const out = await inWindow(columns, '--help --zhtw'), widest = Math.max(...out.split('\n').map(wide)); assert.equal(chars(out), chars(zh)); assert.ok(widest < columns && widest > columns * 0.8, `--zhtw: ${widest} of ${columns}`); }
});
test('the help says the same in both languages, and on Windows every word that is different there is found', async () => {
  const { HELP } = await import('../lib/help.mjs'), at = (heads) => HELP.en.sections.findIndex((s) => s.heads[0] === heads);
  const when = at('When'), options = at('Option'), first = (h) => h.sections.map((s, i) => (i === when ? [] : s.rows.map(([a]) => a).slice(0, i === options ? -1 : undefined)));
  assert.deepEqual(first(HELP.zh), first(HELP.en)); // what is typed is the same; the When column is words, and the last option points at the other language
  for (const [lang, h] of Object.entries(HELP)) { const text = [h.intro, h.how, ...h.sections.flatMap((s) => [s.title, ...s.heads, ...s.rows.flat()])].join('\n'); for (const [a] of h.windows) assert.ok(text.includes(a), `${lang}: ${a}`); }
});
test('Ctrl-R in the artifacts goes on with that session, and does not hide a question', { skip: WINDOWS && 'done in Windows Terminal, test/windows', timeout: 60000 }, async (t) => {
  makeUp(); write('stubs/claude', '#!/bin/sh\necho "claude in $PWD: $*"\n');
  const start = `"${process.execPath}" "${bin}" artifacts`, terminal = process.platform === 'darwin' ? `script -q /dev/null ${start}` : `script -qec '${start}' /dev/null`, said = []; // a terminal nobody sees
  const child = spawn('/bin/sh', ['-c', `"${process.execPath}" -e 'process.stdin.pipe(process.stdout)' | ${terminal}`], { detached: true, env: { ...env, TERM: 'xterm', PATH: `${home}/stubs:${env.PATH}` } }); let out = '';
  const end = () => { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* it has ended */ } }, late = setTimeout(end, 45000); t.after(() => { clearTimeout(late); end(); }); // then what was on the screen is said below
  const steps = [[/Ctrl-R its session/, '\x18'], [/for good, on claude/, '\x12\x1b[B'], [/for good, on claude/, '\x1b'], [/Ctrl-R its session/, '\x1b[A\x12'], [/no session on this computer made this artifact/, '\x1b[B\x12'], [/claude in/]]; // Ctrl-X, then Ctrl-R and down: Enter would still delete, so it still has to say that
  child.stdout.on('data', (d) => { out += d; if (!steps[0]?.[0].test(out)) return; const [, keys] = steps.shift(); said.push(out); if (keys) { out = ''; child.stdin.write(keys); } else child.stdin.end(); });
  await new Promise((done) => child.on('close', done));
  assert.equal(said.length, 6, `${said.length} steps, then: ${out}`); assert.ok(!said[2].includes('reading the sessions'), said[2]);
  assert.ok(out.includes(`claude in ${realpathSync(shop)}: --resume ${uuid('a')}`) || out.includes(`claude in ${shop}: --resume ${uuid('a')}`), out);
});
// Terminal with two tabs: in one Claude goes on with session b, in the other is a shell. Session e is open in another app.
const onMac = { skip: process.platform !== 'darwin' && 'macOS: what Windows does is in test/windows', timeout: 60000 }, inTerminal = { ...env, PATH: `${home}/stubs:${env.PATH}` };
const madeUpTerminal = (wait = 0, front = true) => {
  const windows = { id: [7, 8], shown: [true, true], bounds: [{ x: 0 }, { x: 9 }], tty: [['/dev/ttys901'], ['/dev/ttys902']], title: [[''], ['']], mini: [false, false], front: [front, false] };
  write('stubs/osascript', `#!/bin/sh\ncase "$4" in *CGWindowList*) echo '${JSON.stringify(windows)}';; *"return 'ok'"*) echo ok;; *NSPerformService*) printf "%s\\n" "$5" "$6" > "$HOME/tab.txt"; echo tab;; *) echo null;; esac\n`);
  write('stubs/ps', `#!/bin/sh\ncase "$*" in *pid=,ppid=,tty=,stat=*) printf '%s\\n' '901 1 ttys901 S+ claude' '902 1 ttys902 S+ zsh';; *pid=,tty=,comm=*) sleep ${wait}; printf '%s\\n' '901 ttys901 claude' '903 ?? claude';; *) exec /bin/ps "$@";; esac\n`);
  for (const [pid, id, name] of [[901, 'b', 'Change the roadmap'], [903, 'e', 'Write the report of the night']]) write(`.claude/sessions/${pid}.json`, JSON.stringify({ sessionId: uuid(id), name, cwd: shop, kind: 'interactive', entrypoint: 'cli', status: 'idle' }));
  write('.cache/fiindz/groups.json', '[{"name":"spring","ids":[7]},{"name":"other","ids":[8]}]');
};
const service = (t, extra = {}) => {
  const child = spawn(process.execPath, [bin, 'tty', '--serve'], { env: { ...inTerminal, ...extra } }), said = []; let rest = '', err = '', more = () => {}; t.after(() => child.kill());
  child.stdout.on('data', (d) => { const lines = (rest + d).split('\n'); rest = lines.pop(); said.push(...lines.map((l) => JSON.parse(l))); more(); }); child.stderr.on('data', (d) => { err += d; });
  const ended = new Promise((done) => child.on('close', done)), until = (what) => Promise.race([new Promise((done) => { more = () => { const hit = said.find(what); if (hit) done(hit); }; more(); }), ended.then((code) => { throw new Error(`it stopped with ${code}: ${err}`); })]);
  return { until, said, rows: (id, so = () => true) => until((m) => m.type === 'rows' && m.id === id && so(m)), send: (m) => child.stdin.write(`${JSON.stringify(m)}\n`), end: () => { child.stdin.end(); return ended; } };
};
test('the link of an artifact finds the open tab and the group it was made in', onMac, async () => {
  makeUp(); madeUpTerminal(); const ask = async (...args) => JSON.parse(await new Promise((done) => execFile(process.execPath, [bin, ...args, '--json'], { env: inTerminal }, (e, out) => done(out))));
  assert.deepEqual((await ask('tty', link(1))).map((x) => [x.title, x.fits]), [['Change the roadmap', true], ['', false]]); assert.deepEqual((await ask('tty', link(2))).map((x) => x.fits), [false, false]);
  assert.deepEqual((await ask('group', link(1))).map((x) => [x.name, x.fits]), [['spring', true], ['other', false]]);
});
test('what is wrong with the artifacts is said in their list, and not in the one that is on the screen by then', onMac, async (t) => {
  makeUp(); madeUpTerminal(); const list = path.join(home, '.cache/fiindz/artifacts'); rmSync(list, { recursive: true, force: true }); write('stubs/claude', '#!/bin/sh\nsleep 1\necho "Please run /login" >&2\nexit 1\n');
  const { send, rows, until, said, end } = service(t), wrong = () => said.filter((m) => m.type === 'error').map((m) => m.note);
  send({ id: 1, q: '', mode: 'artifacts' }); send({ id: 2, q: '', mode: 'groups' }); await rows(2); await new Promise((done) => setTimeout(done, 2500)); assert.deepEqual(wrong(), []);
  send({ id: 3, q: '', mode: 'artifacts' }); await until((m) => m.type === 'error'); assert.deepEqual(wrong(), ['sign in to Claude Code first: claude, then /login']); await end(); makeUp();
});
test('the panel takes a link in every list, also while the sessions are still being read', onMac, async (t) => {
  makeUp(0); madeUpTerminal(2); write('stubs/claude', `#!/bin/sh\nexec "${process.execPath}" "${fileURLToPath(new URL('windows/claude.mjs', import.meta.url))}" "$@"\n`); // its list of artifacts is there first
  const { send, rows, until, end } = service(t);
  send({ id: 1, q: link(1), mode: 'artifacts' }); await rows(1, (m) => !m.traced); await rows(1, (m) => m.traced);
  for (const [id, mode, n, title, note] of [[2, undefined, 1, 'Change the roadmap', '1 of 2 match'], [3, 'groups', 1, 'spring', '1 of 2 match'], [4, 'code', 1, 'shop', '1 match'], [5, 'code', 4, undefined, 'no codebase made this artifact'], [6, 'past', 5, 'Write the report of the night', 'the session that made this artifact']]) {
    send({ id, q: link(n), mode }); const m = await rows(id, (x) => x.final); assert.deepEqual([m.rows[0]?.title, m.note], [title, note], `${mode} ${n}`);
  }
  send({ remove: [uuid('e')], mode: 'past' }); assert.match((await until((m) => m.type === 'removed')).why, /it is open; close its tab first/); // one of claude -p, which only a link finds
  assert.equal(await end(), 0);
});
test('half an emoji in a title does not reach the panel, where Swift would refuse the whole list', onMac, async (t) => {
  makeUp(); madeUpTerminal(); write('.claude/sessions/901.json', JSON.stringify({ sessionId: uuid('b'), name: 'Change the roadmap \ud83d', cwd: shop, kind: 'interactive', entrypoint: 'cli', status: 'idle' }));
  const { send, rows, end } = service(t); send({ id: 1, q: 'roadmap' }); assert.equal((await rows(1, (m) => m.final)).rows[0].title, 'Change the roadmap \ufffd'); await end();
});
test('the panel goes on with that session in a new tab', onMac, async (t) => {
  makeUp(); madeUpTerminal();
  const { send, rows: answer, until, end } = service(t);
  send({ id: 1, q: '', mode: 'artifacts' });
  const { rows } = await answer(1, (m) => m.traced);
  assert.deepEqual(rows.map((r) => [r.title, r.from?.title]), [['Not from here', undefined], ['Roadmap', 'Plan the spring roadmap'], ['Billing', 'Explain how the invoices are numbered'], ['Notes', 'Change the roadmap']]);
  send({ id: 2, q: link(1), mode: 'past' });
  const found = await answer(2); assert.deepEqual([found.note, found.rows[0].title, found.rows[0].top], ['the first one made this artifact, the others changed it', 'Plan the spring roadmap', true]);
  send({ go: rows[0].id, mode: 'artifacts', back: true }); assert.equal((await until((m) => m.type === 'gone')).note, 'could not continue that session'); assert.ok(!existsSync(path.join(home, 'tab.txt')));
  send({ go: rows[1].id, mode: 'artifacts', back: true }); await until((m) => m.type === 'went'); await end();
  assert.equal(readFileSync(path.join(home, 'tab.txt'), 'utf8'), `${shop}\ncd ${shop} && claude --resume ${uuid('a')}\n`);
});

test('the server is a row of the frames when the panel says that it can show it there', onMac, async (t) => {
  makeUp(); madeUpTerminal();
  const { send, rows, until, end } = service(t, { FIINDZ_PANEL_HAS: 'inbox,server' });
  send({ id: 1, q: '', mode: 'frames' }); const { rows: [first] } = await rows(1); assert.deepEqual([first.id, first.list], ['sharing', 'server']);
  send({ preview: 'sharing', mode: 'frames' }); assert.equal((await until((m) => m.type === 'page' && m.page === 'sharing')).state, 'ready');
  send({ id: 2, q: '', mode: first.list }); assert.equal((await rows(2)).rows[0].id, 'server'); assert.equal(await end(), 0);
});

// The list itself is in test/frame/list.test.mjs. Here: that the panel reaches it, and that what its keys start arrives in a tab.
test('the panel has the frames too, and goes to the open tab or starts fiindz in a new one', onMac, async (t) => {
  makeUp(); madeUpTerminal(); rmSync(path.join(home, 'tab.txt'), { force: true }); const tab = () => readFileSync(path.join(home, 'tab.txt'), 'utf8').split('\n');
  const { send, rows, until, end, said } = service(t), page = (id) => until((m) => m.type === 'page' && m.page === id), went = (n) => until(() => said.filter((m) => m.type === 'went').length === n);
  send({ id: 1, q: '', mode: 'frames' }); let m = await rows(1); assert.deepEqual([m.rows, m.final], [[], true]); assert.equal(m.note, 'no frame yet'); assert.match(m.about, /⌘M makes one/);
  send({ make: '', mode: 'frames' }); await went(1); // of the session in the tab in front
  assert.equal(tab()[0], shop); assert.match(tab()[1], new RegExp(`^cd \\S+ && .* frame make ${uuid('b')}$`));
  await new Promise((done) => execFile('/bin/sh', ['-c', tab()[1]], { env: inTerminal }, done)); // what is typed there works
  send({ id: 2, q: '', mode: 'frames' }); m = await rows(2); assert.deepEqual([m.about, ...m.rows.map((r) => [r.kind, r.title, r.mine])], [undefined, ['frame', 'Change the roadmap', true]]);
  const [{ id }] = m.rows; send({ preview: id, mode: 'frames' }); m = await page(id); assert.equal(m.state, 'ready'); assert.match(readFileSync(path.join(m.dir, 'index.html'), 'utf8'), /Change the roadmap/);
  rmSync(path.join(home, 'tab.txt')); send({ go: id, mode: 'frames' }); await went(2); assert.ok(!existsSync(path.join(home, 'tab.txt')), 'its session is open in the tab in front, so no second one is started');
  send({ share: id }); await went(3); assert.match(tab()[1], / frame share change-the-roadmap$/);
  send({ id: 4, q: '', mode: 'server' }); const { rows: [first, ...none] } = await rows(4); assert.deepEqual([first.id, first.does, none], ['server', 'start a server', []]); send({ preview: 'server', mode: 'server' }); assert.equal((await page('server')).state, 'ready');
  send({ act: 'invite', mode: 'server' }); assert.match((await until((x) => x.type === 'failed')).note, /no account here yet/);
  assert.equal(first.asks, true); send({ asks: 'server', mode: 'server' }); const asks = await until((x) => x.type === 'asks'); assert.deepEqual([asks.page, asks.title, asks.does, asks.blocks.length, typeof asks.sure], ['server', 'Start a server on this computer?', 'start a server', 3, 'string']);
  send({ go: 'server', mode: 'server', sure: 'something else' }); await until((x) => x.type === 'gone' && /what it opens has changed since/.test(x.note));
  send({ go: 'server', mode: 'server' }); await went(4); assert.match(tab()[1], / frame serve 4620 0\.0\.0\.0 --data \S+\/frames$/);
  send({ make: 'ttys902', mode: 'tabs' }); await until((x) => x.type === 'gone' && x.note === 'there is no Claude session in this tab');
  send({ remove: [id], mode: 'frames' }); assert.deepEqual((await until((x) => x.type === 'removed')).ids, [id]);
  send({ id: 5, q: 'anything', mode: 'frames' }); assert.deepEqual((await rows(5)).rows, []);
  const { dir } = m; assert.equal(await end(), 0); assert.ok(!existsSync(dir), 'the pages go with the panel');
});
test('opened from another app, the panel takes the tab that was used last for the one the person is in', onMac, async (t) => {
  makeUp(); madeUpTerminal(0, false); rmSync(path.join(home, 'tab.txt'), { force: true });
  const { send, rows, until, end } = service(t);
  send({ id: 1, q: '', mode: 'frames' }); await rows(1); send({ make: '', mode: 'frames' }); await until((m) => m.type === 'went');
  assert.match(readFileSync(path.join(home, 'tab.txt'), 'utf8'), new RegExp(`^${shop}\\ncd \\S+ && .* frame make ${uuid('b')}\\n$`)); await end();
});
test('a session that was in a frame goes on through fiindz, which gives it the limits it had there', onMac, async (t) => {
  makeUp(); madeUpTerminal(); rmSync(path.join(home, 'tab.txt'), { force: true });
  const there = path.join(realpathSync(home), '.config/fiindz/frames/visits/ben-x-v1'), dir = `.claude/projects/${there.replace(/[^A-Za-z0-9]/g, '-')}`; mkdirSync(there, { recursive: true }); t.after(() => rmSync(path.join(home, dir), { recursive: true }));
  write(`${dir}/${uuid('9')}.jsonl`, `${JSON.stringify({ type: 'user', cwd: there, entrypoint: 'cli', timestamp: new Date().toISOString(), message: { role: 'user', content: 'What was sold in the frame of Ben?' } })}\n`);
  const { send, rows, until, end } = service(t);
  send({ id: 1, q: 'sold in the frame', mode: 'past' }); const { rows: [row] } = await rows(1, (m) => m.final); assert.match(row.title, /What was sold/);
  send({ go: row.id, mode: 'past' }); await until((m) => m.type === 'went'); await end();
  assert.match(readFileSync(path.join(home, 'tab.txt'), 'utf8'), new RegExp(`^${there}\\ncd \\S+ && .* frame resume ${uuid('9')}\\n$`));
});

test('--active lists the projects with changed files, and not the others', async () => {
  const now = project('now', 'package.json', '{"name":"now"}'), old = project('old', 'package.json', '{"name":"old"}'), list = async (since, ...more) => (await run('--active', since, path.dirname(now), ...more)).out, names = (out) => JSON.parse(out).codebases.map((c) => path.basename(c.path));
  utimesSync(path.join(old, 'package.json'), new Date('2020-01-01'), new Date('2020-01-01'));
  const day = names(await list('1d', '--json')); assert.ok(day.includes('now') && !day.includes('old'), String(day)); assert.ok(names(await list('2019-12-01', '--json')).includes('old'));
  assert.ok((await list('1d', '--path')).split('\n').includes(realpathSync(now))); assert.equal((await run('--active', 'soon')).code, 2);
});
test('busy: the sessions that Claude works in now', { skip: WINDOWS && 'done in Windows Terminal, test/windows' }, async (t) => {
  rmSync(path.join(home, '.claude/sessions'), { recursive: true, force: true }); // those of the tests before this one: a program with the number 901 can be there
  const claude = path.join(home, 'claude'); symlinkSync(process.execPath, claude); const [works, waits] = [1, 2].map(() => spawn(claude, ['-e', 'setInterval(() => {}, 1000)'])), file = (p) => path.join(home, `.claude/sessions/${p.pid}.json`);
  t.after(() => [works, waits].forEach((p) => { p.kill(); rmSync(file(p), { force: true }); }));
  for (const [p, name, status] of [[works, 'Fix the laces', 'busy'], [waits, 'Change the roadmap', 'idle']]) write(`.claude/sessions/${p.pid}.json`, JSON.stringify({ sessionId: uuid('c'), name, cwd: shop, kind: 'interactive', entrypoint: 'cli', status, statusUpdatedAt: Date.now() - 65000 }));
  const { open, working } = JSON.parse((await run('busy', '--json')).out); assert.deepEqual([open, working.map((s) => [s.pid, s.title, s.cwd])], [2, [[works.pid, 'Fix the laces', shop]]]);
  const { out } = await run('busy'); assert.match(out, /Fix the laces .* [6-9]\ds/); /* 65 at first, and a slow computer needs a while to say it */ assert.match(out, /1 of 2 open Claude sessions working/); assert.doesNotMatch(out, /roadmap/);
});
test('a server that runs is found by its port, listed and stopped', { timeout: 60000 }, async (t) => {
  const child = spawn(process.execPath, ['-e', "require('http').createServer((q, r) => r.end('ok')).listen(45673, '127.0.0.1', () => console.log('up'))"], { cwd: shop });
  t.after(() => child.kill());
  const port = '45673', ended = new Promise((done) => child.once('exit', done));
  await new Promise((up) => child.stdout.once('data', up));
  const [row] = JSON.parse((await run('--json', port)).out);
  assert.deepEqual([row?.path, row?.running, row?.pid], [realpathSync(shop), true, child.pid]);
  assert.match((await run('--ls')).out, new RegExp(port));
  for (const [span, rows] of [['45600-45700', [[45673, realpathSync(shop), child.pid]]], ['45674-45700', []]]) assert.deepEqual(JSON.parse((await run('--dev', span, '--json')).out).filter((r) => r.path.startsWith(realpathSync(home))).map((r) => [r.port, r.path, r.pid]), rows, span);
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
