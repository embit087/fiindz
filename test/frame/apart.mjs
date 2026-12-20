// Ada and Ben on two computers with different systems, and the server on a third one, over the internet. In the other tests all three are
// on the same computer. .github/workflows/apart.yml starts a machine for each of them, and these are their parts:
//   server   starts it with a way in from outside, and writes an invitation for each pair
//   invite   Ada makes an account and invites Ben
//   story    what each of the two does
//   end      waits for everybody, and looks at what the server has
// What they have to give each other goes through the files of the run. To try it on one computer: node test/frame/apart.mjs here
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ASK, command, FILE, FRAME, MONTH, right, verdict } from './made-up/dataset.mjs';
import { everything, keeper, office, PASS, person } from './made-up/world.mjs';

const { SERVER = 'node', PAIR = 'one', WHO = '', APART, GITHUB_REPOSITORY, GITHUB_RUN_ID } = process.env,
  PAIRS = (process.env.PAIRS || PAIR).split(' '),
  OUT = APART || 'out', // what this one gives to the others
  HOME = path.join(APART || os.homedir(), 'made up', WHO || 'server'),
  MINE = /^(\.config|\.cache|started\.jsonl|server data|\.claude\/projects\/.*visits)/, // what fiindz writes itself when somebody goes into a frame
  t0 = Date.now();
const log = (...x) => console.log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(6)} s  ${WHO || 'server'}  ${x.join(' ')}`),
  sleep = (ms) => new Promise((done) => setTimeout(done, ms)),
  ok = (r) => {
    assert.equal(r.code, 0, r.err + r.out);
    return r.out;
  },
  json = (r) => JSON.parse(ok(r)),
  number = (said) => said.split('\n').find((l) => /\d\.\d\d/.test(l)) || said,
  gh = (...a) => execFileSync('gh', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
// Another computer may have to wait for its turn at GitHub, so what it gives can take its time. GitHub answers 1000 questions an hour.
const LATE = [1500, 10];
async function until(what, look, seconds = 420, every = 1.5) {
  for (const end = Date.now() + seconds * 1000; ; await sleep(every * 1000)) {
    const x = await look();
    if (x) return x;
    if (Date.now() > end) throw new Error(`waited ${seconds} s for ${what}`);
  }
}
function give(name, text) {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(path.join(OUT, `${name}.txt`), text);
}
function given(query) {
  try {
    return gh('api', `repos/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}/artifacts?${query}`, '--jq', '.artifacts[].name').split('\n');
  } catch (e) {
    log(`GitHub says: ${String(e.stderr || e.message).trim()}`); // and may say something else the next time
    return [];
  }
}
async function take(name) {
  const file = (dir) => path.join(dir, `${name}.txt`);
  if (APART) return until(name, () => existsSync(file(APART)) && readFileSync(file(APART), 'utf8').trim());
  await until(name, () => given(`name=${name}`).includes(name), ...LATE);
  const dir = mkdtempSync(path.join(os.tmpdir(), 'taken-'));
  gh('run', 'download', GITHUB_RUN_ID, '-R', GITHUB_REPOSITORY, '-n', name, '-D', dir);
  return readFileSync(file(dir), 'utf8').trim();
}
const someone = (who) => person(who, { FIINDZ_AI: '0', FIINDZ_PASSPHRASE: PASS[who] || 'maple stone two lanterns' }, path.join(HOME, who));

// ───────────────────────── the server ─────────────────────────

const WORDS = [
    ...['revenue', 'Revenue', 'tax office', 'warehouse', 'orders.csv', 'report.mjs', 'acme', 'S-1001', '29606.34', '33407.87'],
    ...['less than mine', 'without tax', 'Round to cents', ...Object.values(PASS)],
  ], // of the frames, the data, the letters, and what opens the accounts
  files = (dir) =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : [path.join(dir, e.name)]));
async function server() {
  if (SERVER === 'worker') process.env.FIINDZ_TEST_WORKER = '1';
  const host = someone('host'),
    net = await keeper(host, '--proxy', '1'),
    url = APART ? net.url : await outside(net.url),
    links = {};
  process.on('disconnect', () => net.stop().then(() => process.exit()));
  log(`${SERVER}, on ${url}`);
  ok(await host.run(['join', net.first.replace(net.url, url), '--name', 'host']));
  for (const p of PAIRS) links[p] = ok(await host.run(['invite'])).split('\n')[0];
  give(`links-${SERVER}`, JSON.stringify(links));
  const names = new Set(),
    words = new Set();
  for (;;) {
    let size = 0;
    for (const f of files(net.dir)) {
      let text = '';
      try {
        text = readFileSync(f).toString('latin1');
      } catch {} // it was there a moment ago
      size += text.length;
      for (const n of PAIRS.flatMap((p) => [`ada-${p}`, `ben-${p}`])) if (text.includes(n)) names.add(n);
      for (const w of WORDS) if (text.includes(w)) words.add(w);
    }
    give(`kept-${SERVER}`, JSON.stringify({ size, names: [...names], words: [...words] }));
    await sleep(3000);
  }
}
// A way in from outside for as long as this runs: free, without an account, and nobody promises anything.
async function outside(url) {
  const c = spawn('cloudflared', ['tunnel', '--no-autoupdate', '--url', url], { stdio: ['ignore', 'pipe', 'pipe'] });
  let said = '';
  for (const s of [c.stdout, c.stderr]) s.on('data', (b) => (said += b));
  const there = await until('the tunnel', () => /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(said)?.[0], 60);
  return reached(there);
}
// Its name is new, and does not get to every computer in the same second.
async function reached(link) {
  await until(
    'an answer from outside',
    () =>
      fetch(new URL('/v1/hello', link)).then(
        (r) => r.ok,
        () => false,
      ),
    900,
  );
  return link;
}
async function end() {
  if (!APART) {
    const all = PAIRS.flatMap((p) => [`done-${p}-ada`, `done-${p}-ben`]);
    await until(
      'everybody',
      () => {
        const there = given('per_page=100');
        return all.every((n) => there.includes(n));
      },
      2400,
      15,
    );
  }
  await sleep(5000);
  const { size, names, words } = JSON.parse(readFileSync(path.join(OUT, `kept-${SERVER}.txt`), 'utf8'));
  log(`it keeps ${size} bytes. What can be read in there: ${[...names, ...words].join(', ')}`);
  assert.equal(names.length, 2 * PAIRS.length, 'it knows who is there, so these are the right files');
  assert.deepEqual(words, [], 'and nothing of what they share or write');
}

// ───────────────────────── the two ─────────────────────────

async function invite() {
  const ada = someone('ada');
  ok(await ada.run(['join', await reached(JSON.parse(await take(`links-${SERVER}`))[PAIR]), '--name', `ada-${PAIR}`]));
  give(`invite-${PAIR}`, ok(await ada.run(['invite'])).split('\n')[0]);
  log('has an account, and an invitation for Ben');
}
// The shop, the data and a session of this person. On Windows with the line ends that Git for Windows writes
function work(me, other) {
  const nobody = person(other, {}, path.join(HOME, 'nobody')), // is needed to make them, and does nothing
    o = WHO === 'ada' ? office(me, nobody) : office(nobody, me),
    dir = o.dirs[WHO],
    rules = path.join(dir, 'CLAUDE.md');
  if (process.platform === 'win32') {
    const rc = me.at('.gitconfig');
    writeFileSync(rc, `${readFileSync(rc, 'utf8')}[core]\n  autocrlf = true\n`);
    for (const f of readdirSync(dir)) if (f !== '.git') rmSync(path.join(dir, f), { recursive: true });
    me.git(dir, 'checkout', '-f', 'HEAD', '--', '.');
    assert.match(readFileSync(rules, 'utf8'), /\r\n/);
  }
  const session = me.at('.claude', 'projects', dir.replace(/[^A-Za-z0-9]/g, '-'), `${o.ids[WHO]}.jsonl`),
    rows = readFileSync(session, 'utf8').split('\n'),
    { attachment, ...row } = JSON.parse(rows[0]),
    read = { type: 'instructions', files: [{ path: rules, type: 'Project', content: readFileSync(rules, 'utf8') }] };
  rows.splice(1, 0, JSON.stringify({ ...row, attachment: read }));
  writeFileSync(session, rows.join('\n'));
  return { cwd: dir, commit: o.commit };
}
async function story() {
  const other = WHO === 'ada' ? 'ben' : 'ada',
    friend = `${other}-${PAIR}`,
    theirs = `${friend}/monthly-revenue`,
    me = someone(WHO),
    { commit, ...at } = work(me, other),
    { purpose, means, said } = FRAME[WHO];
  const run = async (...a) => ok(await me.run(a, at)),
    has = async (name) => json(await me.run(['show', name, '--json', '--yes'], at)),
    came = async () => json(await me.run(['inbox', '--json'])).letters,
    letter = (re) => until(`a letter with ${re}`, async () => (await came()).find((l) => re.test(l.text))),
    asked = async (name) => {
      const t = Date.now(),
        answer = await run('use', name, ASK, '--yes');
      log(`in ${name}: ${number(answer)} (${Date.now() - t} ms)`);
      return verdict(answer);
    };
  await run(
    ...['make', '--purpose', purpose, '--prompt', 'Give me the revenue of a month from the export of the orders.'],
    ...said.flatMap((d) => ['--decided', d]),
    ...['--step', command(me.at(...FILE.split('/')), means), '--with', 'orders.csv'],
    ...['--result', `Revenue ${MONTH}: ${right(WHO).toFixed(2)} EUR`, '--yes'],
  );
  log(`${os.platform()} ${os.arch()}, the shop at ${commit.slice(0, 8)}, and a frame`);

  if (WHO === 'ben') await run('join', await reached(await take(`invite-${PAIR}`)), '--name', `ben-${PAIR}`);
  await until(
    `${friend} among the people`,
    async () => {
      await me.run(['inbox']);
      return json(await me.run(['people', '--json'])).some((p) => p.name === friend);
    },
    LATE[0],
  );
  log(await run('share', 'monthly-revenue', friend, '--yes'));
  await until(theirs, async () => (await run('list')).includes(theirs));
  console.log(await run('show', theirs, '--yes'));

  // the number of the other one in their frame, my own in mine, and nothing of mine is touched
  const before = everything(me.home, MINE);
  assert.equal(await asked(theirs), other);
  assert.deepEqual(everything(me.home, MINE), before);
  assert.equal(await asked('monthly-revenue'), WHO);
  assert.match(await run('back'), /^back to/);
  const { rows } = json(await me.run(['compare', 'monthly-revenue', theirs, '--json'], at)),
    can = (what) => [...new Set(rows.filter((x) => x.can === what).map((x) => x.what))];
  log(`what can be the reason: ${can('yes').join(', ')}; what cannot: ${can('no').join(', ')}`);
  assert.deepEqual(can('yes'), ['data', 'definition', 'step'], 'and not the code or the rules, whatever the line ends are');

  if (WHO === 'ada') {
    const q = await letter(/less than mine/);
    assert.equal(q.kind, 'question');
    await run('send', friend, 'I count what was paid, without tax, minus refunds.', '--re', String(q.n));
    await run('make', '--frame', 'monthly-revenue', '--decided', 'Round to cents, never to euros', '--yes');
    log(await run('share', 'monthly-revenue', '--yes'));
    await letter(/^version 2 is here$/);
    const link = (await run('share', 'monthly-revenue', '--link', '--yes')).split('\n').find((l) => l.startsWith('http'));
    await run('send', friend, link);
    await letter(/^it is open$/);
    assert.equal(await run('told', link), 'opened 1 time');
    log(await run('unshare', 'monthly-revenue', friend, '--yes'));
    await letter(/^what I have stays$/);
  } else {
    await run('send', friend, 'Why is it less than mine in November?', '--frame', theirs);
    const a = await letter(/without tax/);
    assert.equal(a.kind, 'answer');
    console.log(await run('inbox', String(a.n)));
    await until('version 2', async () => /version 2/.test(await run('list', 'monthly revenue')) && (await has(theirs)).version === 2);
    const f = await has(theirs);
    assert.deepEqual([f.decided.length, f.steps.length, f.sources.length], [FRAME.ada.said.length + 1, 1, 1], 'all of version 1, and what is new');
    assert.equal(await asked(theirs), 'ada');
    await run('send', friend, 'version 2 is here');
    // a link works for somebody without an account, and the page behind it says nothing about the frame
    const link = (await letter(/^https?:/)).text.trim(),
      page = await fetch(link.split('#')[0], { headers: { accept: 'text/html' } }).then((r) => r.text());
    assert.ok(/fiindz/.test(page) && !/revenue/i.test(page));
    assert.match(ok(await someone('carl').run(['show', link, '--yes'])), /what was really paid to us/);
    await run('send', friend, 'it is open');
    await until('taken back', async () => /taken back/.test(await run('list')));
    assert.equal((await has(theirs)).version, 2);
    await run('send', friend, 'what I have stays');
  }
  log('everything went as it should');
}

// ───────────────────────── all of it on one computer ─────────────────────────

async function here() {
  const env = { ...process.env, APART: realpathSync.native(mkdtempSync(path.join(os.tmpdir(), 'apart-'))) },
    start = (what, who = '') =>
      spawn(process.execPath, [fileURLToPath(import.meta.url), what], { env: { ...env, WHO: who }, stdio: ['ignore', 'inherit', 'inherit', 'ipc'] }),
    over = (c) => new Promise((done) => c.on('exit', done)),
    s = start('server');
  const codes = [
    await over(start('invite', 'ada')),
    ...(await Promise.all(['ada', 'ben'].map((who) => over(start('story', who))))),
    await over(start('end')),
  ];
  s.disconnect();
  assert.deepEqual(codes, [0, 0, 0, 0]);
}

const parts = { server, invite, story, end, here },
  part = parts[process.argv[2]];
if (part) {
  await part();
  if (part !== here) process.exit();
}
