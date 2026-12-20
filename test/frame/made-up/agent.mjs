// A stand-in for Claude Code that needs no account and has no ideas of its own. It reads the frame it is told to read, runs the
// commands under "How it was done" in the folder it was started in, and changes only the month when the question is about another
// one. So the number that comes out shows whether the folder of the frame has everything that is needed. With --resume it goes on
// with a session: it runs the last report of it again. It writes its sessions where Claude Code does, and with -p it answers in JSON.
// As "codex" it is a stand-in for Codex, as far as a frame starts one.
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [, , NAME, ...argv] = process.argv,
  after = (f) => {
    const i = argv.indexOf(f);
    return i < 0 ? null : argv[i + 1];
  },
  cwd = process.cwd(),
  projects = path.join(os.homedir(), '.claude', 'projects');
if (argv[0] === '--version') {
  console.log(NAME === 'codex' ? 'codex-cli 0.178.0' : `${process.env.MADE_UP_VERSION || '2.1.353'} (Claude Code)`);
  process.exit();
}
if (argv.join(' ') === 'mcp list --json') {
  console.log(JSON.stringify([{ name: 'tickets', enabled: true }]));
  process.exit();
}
if (argv.join(' ') === 'features list') {
  console.log('apps      stable  true\nplugins   stable  true\nshell_tool  stable  true');
  process.exit();
}
const given = after('--settings'),
  settings = given ? JSON.parse(given.startsWith('{') ? given : readFileSync(given, 'utf8')) : null,
  alone = argv.includes('-p'),
  kept = !argv.includes('--no-session-persistence');
let said = '';
// What it is to do: in the arguments, or with -p on another way, because every program here can read the arguments. A letter is a file.
const resume = after('--resume'),
  next = NAME === 'codex' ? argv.at(-1) : resume ? argv[argv.indexOf('--resume') + 2] : argv.find((a) => a.startsWith('Read ')),
  words = next && !next.startsWith('--') ? next.trim() : alone ? readFileSync(0, 'utf8') : '',
  letter = words
    .split('Read ')
    .map((w) => /^(.+?letter-\w+\.md)\./.exec(w)?.[1])
    .find(Boolean),
  ask = letter ? readFileSync(letter, 'utf8') : words;
const servers = after('--mcp-config') ? JSON.parse(readFileSync(after('--mcp-config'), 'utf8')) : null;
appendFileSync(
  path.join(os.homedir(), 'started.jsonl'),
  `${JSON.stringify({ name: NAME, argv, words, ask, cwd, settings, servers, inside: process.env.CLAUDECODE || process.env.CLAUDE_CODE_SESSION_ID || null, env: Object.keys(process.env), node: process.env.NODE_OPTIONS })}\n`,
);

const month = (t) => {
  const m = /(January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})/i.exec(t || '');
  return (
    m &&
    `${m[2]}-${String(['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'].indexOf(m[1].toLowerCase()) + 1).padStart(2, '0')}`
  );
};
const bash = 'C:\\Program Files\\Git\\bin\\bash.exe',
  shell = process.platform === 'win32' && existsSync(bash) ? bash : true; // as Claude Code does it on Windows
const run = (commands, ask) => {
  for (const c of commands) {
    const line = month(ask) ? c.replace(/--month \S+/, `--month ${month(ask)}`) : c,
      r = spawnSync(line, { shell, cwd, encoding: 'utf8' });
    const t = (r.stdout + r.stderr).trim();
    if (alone) said += `${t}\n`;
    else console.log(t);
  }
};
if (resume) {
  const file = readdirSync(projects)
    .map((d) => path.join(projects, d, `${resume}.jsonl`))
    .find(existsSync);
  if (!file) {
    console.error(`No conversation found with session ID: ${resume}`);
    process.exit(1);
  }
  const ran = readFileSync(file, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l))
    .flatMap((r) => (Array.isArray(r.message?.content) ? r.message.content : []))
    .filter((b) => b.name === 'Bash' && /report\.mjs/.test(b.input.command))
    .map((b) => b.input.command);
  if (kept)
    appendFileSync(
      file,
      `${JSON.stringify({ cwd, type: 'user', origin: { kind: 'human' }, timestamp: new Date().toISOString(), message: { role: 'user', content: words || 'go on' } })}\n`,
    );
  run(ran.slice(-1), ask);
} else {
  const page = /^Read (.+?frame(?:-[\w.-]+)?\.md) first\./.exec(words)?.[1],
    text = page ? readFileSync(page, 'utf8') : '',
    id = after('--session-id');
  if (id && kept) {
    const dir = path.join(projects, cwd.replace(/[^A-Za-z0-9]/g, '-'));
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      path.join(dir, `${id}.jsonl`),
      `${JSON.stringify({ cwd, sessionId: id, type: 'user', entrypoint: 'cli', origin: { kind: 'human' }, timestamp: new Date().toISOString(), message: { role: 'user', content: words } })}\n`,
    );
  }
  const steps = /## How it was done\n\n```sh\n([\s\S]*?)\n```/.exec(text)?.[1];
  if (steps) run(steps.split('\n'), ask);
  else console.log('there is nothing to run');
}
if (alone)
  console.log(
    JSON.stringify({
      type: 'result',
      subtype: 'success',
      is_error: false,
      result: said.trim(),
      session_id: after('--session-id') || resume,
      permission_denials: [],
    }),
  );
