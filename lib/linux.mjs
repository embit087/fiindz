// On Linux everything is read from /proc, so neither lsof nor ps has to be installed. As with lsof, only your own processes
// can be matched to a port.
import { readdirSync, readFileSync, readlinkSync } from 'node:fs';

export const LINUX = process.platform === 'linux';
const read = (file) => { try { return readFileSync(file, 'utf8'); } catch { return ''; } };
const link = (file) => { try { return readlinkSync(file); } catch { return null; } };
const pids = () => readdirSync('/proc').filter((n) => /^\d+$/.test(n)).map(Number);

// 0100007F:0BB8 → 127.0.0.1. Each group of four bytes is written backwards. Every address at once is *, as lsof writes it.
function address(hex) {
  if (/^0+$/.test(hex)) return '*';
  const bytes = hex.match(/.{8}/g).flatMap((g) => g.match(/../g).reverse().map((b) => parseInt(b, 16)));
  if (bytes.length === 4) return bytes.join('.');
  if (bytes.slice(0, 10).every((b) => !b) && bytes[10] === 255) return bytes.slice(12).join('.'); // ::ffff:127.0.0.1
  if (bytes.slice(0, 15).every((b) => !b) && bytes[15] === 1) return '[::1]';
  return `[${bytes.reduce((s, b, i) => s + (i % 2 ? b.toString(16).padStart(2, '0') : `${i ? ':' : ''}${b.toString(16)}`), '')}]`;
}

export function listening(only) {
  const sockets = new Map(), procs = new Map();
  for (const line of [...read('/proc/net/tcp').split('\n').slice(1), ...read('/proc/net/tcp6').split('\n').slice(1)]) {
    const [, local, , state, , , , , , inode] = line.trim().split(/\s+/);
    if (state !== '0A') continue; // listening
    const [host, hex] = local.split(':'), port = parseInt(hex, 16);
    if (!only || port === only) sockets.set(`socket:[${inode}]`, { host: address(host), port });
  }
  if (!sockets.size) return [];
  for (const pid of pids()) {
    let open = [];
    try { open = readdirSync(`/proc/${pid}/fd`); } catch { continue; } // another user's
    for (const fd of open) {
      const s = sockets.get(link(`/proc/${pid}/fd/${fd}`));
      if (!s) continue;
      const p = procs.get(pid) || { pid, cmd: read(`/proc/${pid}/comm`).trim(), ports: new Set(), hosts: new Map() };
      p.ports.add(s.port); p.hosts.set(s.port, (p.hosts.get(s.port) || new Set()).add(s.host)); procs.set(pid, p);
    }
  }
  return [...procs.values()].map((p) => ({ ...p, ports: [...p.ports].sort((a, b) => a - b) }));
}

export const cwdOf = (pid) => link(`/proc/${pid}/cwd`)?.replace(/ \(deleted\)$/, ''); // Linux says it so when the folder is gone
export const commandOf = (pid) => read(`/proc/${pid}/cmdline`).split('\0').join(' ').trim();

// when it began, in ticks since the computer did
export const startOf = (pid) => { const stat = read(`/proc/${pid}/stat`); return stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19] || ''; };

// what `ps -A` would say
export function processes(list = pids()) {
  const all = new Map();
  for (const pid of list) {
    const stat = read(`/proc/${pid}/stat`), end = stat.lastIndexOf(')'); if (end < 0) continue; // ended meanwhile
    const [state, ppid, , , tty] = stat.slice(end + 2).split(' '), name = stat.slice(stat.indexOf('(') + 1, end);
    const uid = Number(read(`/proc/${pid}/status`).match(/^Uid:\s+(\d+)/m)?.[1]);
    all.set(pid, { pid, ppid: Number(ppid), uid, state, name, cmd: commandOf(pid) || `[${name}]`, tty: tty === '0' ? null : (link(`/proc/${pid}/fd/0`) || '').replace(/^\/dev\//, '') || null });
  }
  return all;
}
