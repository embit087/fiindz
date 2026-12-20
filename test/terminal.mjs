// A command in a terminal that nobody sees, on a Mac and on Linux. steps: what has to be on the screen, and the keys that are typed then, or a
// function that gives them. The last one has none. → what was on the screen at each step, and how many steps did not come
import { spawn } from 'node:child_process';

export function inTerminal(line, steps, env, seconds = 40) {
  const terminal = process.platform === 'darwin' ? `script -q /dev/null ${line}` : `script -qec '${line}' /dev/null`, left = [...steps], said = [];
  const child = spawn('/bin/sh', ['-c', `"${process.execPath}" -e 'process.stdin.pipe(process.stdout)' | ${terminal}`], { detached: true, env: { ...env, TERM: 'xterm' } });
  const late = setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* it has ended */ } }, seconds * 1000);
  let out = '', busy = false;
  child.stdin.on('error', () => {});
  child.stdout.on('data', async (d) => {
    out += d; if (busy || !left[0]?.[0].test(out)) return;
    busy = true; const [, next] = left.shift(), keys = typeof next === 'function' ? await next() : next; said.push(out); out = ''; busy = false;
    if (keys) child.stdin.write(keys); else child.stdin.end();
  });
  return new Promise((done) => child.on('close', () => { clearTimeout(late); done({ said: [...said, out], left: left.length }); }));
}
