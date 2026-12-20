// The programs above this one. An agent that runs a command is among them, also when the command has taken out what Claude Code and
// Codex put into the environment. This is no lock: whatever runs as you can do what you can. But nothing says yes for you by leaving
// out a word.
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as win from '../win.mjs';
import { real } from './text.mjs';

const isAgent = ({ name, cmd = '' }) =>
    /^(claude|codex)\b/i.test(name) || (/^(node|bun)\b/i.test(name) && /[\\/]@?(anthropic-ai|openai|claude-code|codex)[\\/]/i.test(cmd)),
  // how Claude Code starts a command. In its sandbox on Linux nothing more of it can be seen
  isCommand = ({ cmd = '' }) => /^\/proc\/self\/fd\/\d+ |[\\/]shell-snapshots[\\/]snapshot-/.test(cmd),
  isShell = ({ name }) => /^-?([a-z]{0,2}sh|fish|pwsh|powershell|nu)$/i.test(name),
  isRunner = (p) => /^(npm|npx|pnpm|yarn|bunx?)\b/i.test(p?.name || ''); // it starts what it runs with a shell of its own

const onMac = () =>
  new Promise((done) =>
    execFile('/bin/ps', ['-axo', 'pid=,ppid=,comm='], { maxBuffer: 1 << 24, timeout: 4000 }, (e, out) =>
      done(
        new Map(
          [...String(out).matchAll(/^\s*(\d+)\s+(\d+)\s+(.+)$/gm)].map(([, pid, ppid, name]) => [+pid, { ppid: +ppid, name: path.basename(name) }]),
        ),
      ),
    ),
  );
const onLinux = {
  get(pid) {
    try {
      const s = readFileSync(`/proc/${pid}/stat`, 'utf8'),
        end = s.lastIndexOf(')');
      return {
        ppid: +s.slice(end + 2).split(' ')[1],
        name: s.slice(s.indexOf('(') + 1, end),
        cmd: readFileSync(`/proc/${pid}/cmdline`, 'utf8').replaceAll('\0', ' '),
      };
    } catch {
      return undefined;
    }
  },
};
// → { agent: one is above, shell: by a command of it, and not started by the agent itself }. all: the processes by their number
export function chain(all, pid) {
  let p = all.get(pid),
    shell = false;
  for (let n = 0; p && n < 64; n++) {
    if (isCommand(p)) return { agent: true, shell: true };
    if (isAgent(p)) return { agent: true, shell };
    const up = p.ppid !== pid ? all.get(p.ppid) : undefined;
    shell ||= isShell(p) && !isRunner(up);
    p = up;
  }
  return { agent: false, shell: false };
}
// Someone who tries things out with a home that is made up, in the folder for temporary files, has nothing there that is theirs, so it
// does not matter who says yes. A command can choose what the environment says about that folder, so it is not asked.
const madeUp = (folder) => {
  const home = os.userInfo().homedir,
    temporary = (p) =>
      win.WINDOWS
        ? real(p).startsWith(path.join(home, 'AppData', 'Local', 'Temp') + path.sep)
        : /^(\/private)?\/(tmp|var\/(tmp|folders))\//.test(real(p));
  return !process.env.FIINDZ_ABOVE && os.homedir() !== home && temporary(os.homedir()) && temporary(folder);
};
export async function above(folder) {
  try {
    if (madeUp(folder)) return { agent: false, shell: false };
    return chain(process.platform === 'darwin' ? await onMac() : process.platform === 'linux' ? onLinux : await win.processes(), process.ppid);
  } catch (e) {
    const shut = e.code === 'EPERM'; // macOS lets nobody in a sandbox look, and a person does not sit in one
    return { agent: shut, shell: shut };
  }
}
