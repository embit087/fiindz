// A test machine that waits for work: runs cmd.ps1 of the branch windows-cmd when it changes, and pushes what it wrote to out/.
import { execFileSync, spawn } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
const name = process.argv[2], url = `https://x-access-token:${process.env.TOKEN}@github.com/${process.env.REPO}`;
const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const job = 'C:\\job', out = 'C:\\out', env = { ...process.env }; delete env.TOKEN;
rmSync(job, { recursive: true, force: true }); mkdirSync(job); git(job, 'init', '-q'); git(job, 'config', 'core.autocrlf', 'false'); git(job, 'config', 'core.longpaths', 'true');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const push = (msg) => {
  rmSync(`${out}\\.git`, { recursive: true, force: true }); git(out, 'init', '-q'); git(out, 'config', 'user.name', 'dev'); git(out, 'config', 'user.email', 'dev@users.noreply.github.com'); git(out, 'config', 'core.autocrlf', 'false'); git(out, 'config', 'core.safecrlf', 'false');
  git(out, 'add', '-A'); git(out, 'commit', '-q', '--allow-empty', '-m', msg); git(out, 'push', '-q', '-f', url, `HEAD:refs/heads/windows-out-${name}`);
};
let last = '', idle = Date.now();
for (;;) {
  try {
    const sha = git(job, 'ls-remote', url, 'refs/heads/windows-cmd').split('\t')[0];
    if (sha && sha !== last) {
      last = sha; idle = Date.now();
      git(job, 'fetch', '-q', '--depth', '1', url, 'windows-cmd'); git(job, 'checkout', '-q', '-f', 'FETCH_HEAD'); git(job, 'clean', '-fdq');
      const only = existsSync(`${job}\\only.txt`) ? readFileSync(`${job}\\only.txt`, 'utf8').trim() : '';
      if (only && only !== name) continue;
      rmSync(out, { recursive: true, force: true }); mkdirSync(out);
      const log = createWriteStream(`${out}\\log.txt`), limit = Number(existsSync(`${job}\\limit.txt`) ? readFileSync(`${job}\\limit.txt`, 'utf8') : 240) * 1000;
      const child = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', `${job}\\cmd.ps1`], { cwd: job, env: { ...env, OUT: out, MACHINE: name }, stdio: ['ignore', 'pipe', 'pipe'] });
      child.stdout.pipe(log, { end: false }); child.stderr.pipe(log, { end: false });
      const code = await new Promise((r) => { const t = setTimeout(() => { try { execFileSync('taskkill', ['/T', '/F', '/PID', String(child.pid)]); } catch {} r('TIMEOUT'); }, limit); child.on('exit', (c) => { clearTimeout(t); setTimeout(() => r(c), 300); }); });
      log.write(`\n[exit ${code}]\n`); log.end(); await sleep(200);
      console.log(new Date().toISOString(), sha.slice(0, 8), code);
      push(sha);
    }
  } catch (e) { console.log(String(e.message).replaceAll(process.env.TOKEN, '***').slice(0, 500)); await sleep(3000); }
  if (Date.now() - idle > 100 * 60e3) break;
  await sleep(1500);
}
