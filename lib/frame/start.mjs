// Starting another program with words that someone else may have written. No shell ever sees them, with one exception: where only
// the .cmd file of a program is known, cmd has to run it, so whatever it could read as more than a word is taken out.
import { spawn, spawnSync } from 'node:child_process';
import { accessSync, constants, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch as asIs, onPath as inWindows, startable, WINDOWS } from '../win.mjs';
import { isKey, load, real } from './text.mjs';

const runs = (f) => {
  try {
    accessSync(f, constants.X_OK);
    return statSync(f).isFile();
  } catch {
    return false;
  }
};
// What the system starts at sign-in, as it does the panel, has a short PATH. So these folders are looked at too, after it, and what is
// started from here gets them as well: a claude of npm begins with "env node".
const { APPDATA = os.homedir(), PATH = '', Path = '' } = process.env,
  ALSO = [
    path.dirname(process.execPath),
    path.join(os.homedir(), '.local', 'bin'),
    ...(WINDOWS ? [path.join(APPDATA, 'npm')] : ['/opt/homebrew/bin', '/usr/local/bin']),
  ],
  FOLDERS = [...new Set([...(PATH || Path).split(path.delimiter), ...ALSO])].filter(Boolean);
export const around = () => ({
  ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(path|FIINDZ_(NEW_)?PASSPHRASE)$/i.test(k))),
  PATH: FOLDERS.join(path.delimiter),
});
// For the frame of someone else: what the system, the terminal, programs and the agent go by, and nothing else. No list of names that open
// something is ever complete: PGPASSWORD, GEMINI_APIKEY, REDIS_URL, GIT_ASKPASS. Among those that are needed, what opens an account stays
// outside as well, apart from the one that the agent signs in with. The settings of the person do not count in there, so what it needs of
// them is handed over.
// → { env, held, loads, signs }. held: the names of all that stays outside, and of what the agent signs in with. Its commands do not get to
// see those where something can fence them in, also when the person starts it by hand. loads: what comes along only in part, so by hand its
// commands do not get that either. signs: the commands that get a key for the agent, and how the person reads and types
const NEEDED = new RegExp(
    `^(?:${[
      // the person, the language and the folders
      'PATH|HOME|USER|LOGNAME|SHELL|PWD|LANG|LANGUAGE|LC_\\w+|TZ|TZDIR|TMPDIR|TE?MP|XDG_\\w+|LOCALE_ARCHIVE|__CF\\w+',
      // Windows
      'OS|SYSTEM(?:ROOT|DRIVE)|WINDIR|COMSPEC|PATHEXT|USER(?:NAME|PROFILE|DOMAIN\\w*)|HOME(?:DRIVE|PATH)|(?:LOCAL)?APPDATA|ALLUSERSPROFILE|PUBLIC',
      '(?:COMMON)?PROGRAM(?:FILES(?:\\(X86\\))?|W6432|DATA)|COMPUTERNAME|SESSIONNAME|PROCESSOR_\\w+|NUMBER_OF_PROCESSORS|PSMODULEPATH|DRIVERDATA',
      'WSL\\w*|MSYS\\w*|CYGWIN',
      // the terminal
      'TERM\\w*|COLORTERM|COLORFGBG|COLUMNS|LINES|(?:NO|FORCE)_COLOR|CLICOLOR\\w*|LS_?COLORS|EDITOR|VISUAL|PAGER|LESS\\w*|SSH_(?:TTY|CONNECTION)',
      'DISPLAY|WAYLAND_DISPLAY|WINDOWID|TMUX\\w*|STY|VTE_VERSION|CONEMU\\w*|(?:WT|ITERM|KITTY|WEZTERM|ALACRITTY|GHOSTTY|KONSOLE|ZED|WARP)_\\w+',
      // where programs are, and what they are made of
      '\\w+_(?:HOME|ROOT|PATH|DIRS?|BIN|PREFIX)|GO(?:PATH|ROOT|BIN)|CLASSPATH|MANPATH|INFOPATH|RUBYLIB|PERL5LIB|R_LIBS\\w*|VIRTUAL_ENV\\w*',
      '(?:LD|DYLD|NIX|NODE|NVM|FNM|VOLTA|MISE|ASDF|CONDA|GEM|HOMEBREW)_\\w+|PYTHON\\w*|(?:BUN|DENO)_INSTALL|CC|CXX|(?:C|CXX|CPP|LD|MAKE)FLAGS',
      // the way to the network
      '\\w+_PROXY|SSL_CERT_\\w+|\\w+_CA_(?:BUNDLE|CERTS?)',
      // how the agent is to behave, and what it is not to send home
      'BASH_(?!ENV$)\\w+|(?:DISABLE|ENABLE|MAX|MCP)_\\w+|API_TIMEOUT_MS|USE_BUILTIN_RIPGREP|DO_NOT_TRACK',
    ].join('|')})$`,
    'i',
  ),
  OPENS =
    /(^|_)(KEY|KEYS|TOKEN|TOKENS|SECRET|SECRETS|PASS|PASSWORD|PASSWD|PASSPHRASE|PASSCODE|PW|PWD|CREDENTIAL|CREDENTIALS|AUTH|COOKIE|PAT|DSN|SOCKET|LISTEN_ON)(_|$)(?<!^PWD)/i,
  CONNECTS = /(^|[;?&\s])(password|passwd|pwd|accountkey|sharedaccess(key|signature))\s*=\s*[^;&\s]/i, // Server=db;Password=…
  // A proxy comes along, with its password: without it Claude Code gets nowhere. Its commands have the proxy of the sandbox in its place.
  PROXY = /_proxy$/i,
  opens = (k, v) =>
    PROXY.test(k) ? /:\/\/[^/@\s]*:[^/@\s]+@/.test(v) : !/^MAX_\w+_TOKENS$/.test(k) && (OPENS.test(k) || isKey(v) || CONNECTS.test(v)),
  // An editor that wants to look into each program has Node load a file of its own, and BASH_ENV does that for a shell. In there such a file
  // is closed, and then no program runs at all.
  LOADS = /(?<=^|\s)(?:-r|--(?:require|import|(?:experimental-)?loader))(?:=|\s+)(?:"(?:[^"\\]|\\.)*"|\S+)\s*/g,
  bare = (k, v) => (/^NODE_OPTIONS$/i.test(k) ? v.replace(LOADS, '').trim() : v),
  SIGNS_IN = {
    claude: (set) => [
      /^(ANTHROPIC|CLAUDE)_/i,
      ...(set.CLAUDE_CODE_USE_BEDROCK ? [/^AWS_/i] : []),
      ...(set.CLAUDE_CODE_USE_VERTEX ? [/^(GOOGLE|GCLOUD|CLOUDSDK|CLOUD_ML|VERTEX)_/i] : []),
      ...(set.CLAUDE_CODE_USE_FOUNDRY ? [/^AZURE_/i] : []),
    ],
    codex: () => [/^(OPENAI|CODEX)_/i],
  };
const SIGNS = ['apiKeyHelper', 'customHeadersHelper', 'awsAuthRefresh', 'awsCredentialExport', 'gcpAuthRefresh'],
  LIKES = ['model', 'modelSettings', 'effortLevel', 'language', 'theme', 'editorMode', 'axScreenReader'];
export function apart(agent, home = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude')) {
  const set = (agent === 'claude' && load(path.join(home, 'settings.json'), {})) || {},
    all = { ...around(), ...Object.fromEntries(Object.entries(set.env || {}).map(([k, v]) => [k, String(v)])) },
    signsIn = (k) => SIGNS_IN[agent](all).some((r) => r.test(k));
  const names = (which) =>
    Object.entries({ ...process.env, ...set.env })
      .filter(([k, v]) => /^\w+$/.test(k) && which(k, String(v)))
      .map(([k]) => k);
  return {
    env: Object.fromEntries(
      Object.entries(all)
        .filter(([k, v]) => signsIn(k) || PROXY.test(k) || (NEEDED.test(k) && !opens(k, v)))
        .map(([k, v]) => [k, bare(k, v)]),
    ),
    held: names((k, v) => opens(k, v) || !(NEEDED.test(k) || signsIn(k))),
    loads: names((k, v) => bare(k, v) !== v),
    signs: Object.fromEntries([...SIGNS, ...LIKES].filter((k) => set[k] !== undefined).map((k) => [k, set[k]])),
  };
}
export const isOnPath = (dir) => FOLDERS.some((d) => d === dir || real(d) === dir);
export const onPath = (name) => (WINDOWS ? inWindows(name, ALSO) : FOLDERS.map((d) => path.join(d, name)).find(runs) || null);
// Is there something that fences the commands of an agent in? macOS has it, Windows does not, and on Linux it is tried: Ubuntu does not
// let bubblewrap do that, or lets it begin and stops what Claude Code then does inside of it, which is to make one more.
let works;
const installed = () => !!onPath('socat') && !!onPath('bwrap'),
  NOTHING = [
    '--unshare-user',
    '--unshare-pid',
    '--unshare-net',
    '--ro-bind',
    '/',
    '/',
    '--dev',
    '/dev',
    '--proc',
    '/proc',
    'unshare',
    '-Urm',
    'true',
  ];
export const fenced = () =>
  process.platform === 'linux'
    ? (works ??= installed() && spawnSync(onPath('bwrap'), NOTHING, { stdio: 'ignore', timeout: 5000 }).status === 0)
    : process.platform === 'darwin';
export const whyNotFenced = () =>
  process.platform !== 'linux'
    ? 'Windows has no sandbox for it'
    : installed()
      ? 'the system does not let the sandbox start (on Ubuntu that is AppArmor)'
      : 'there is no sandbox for it here (bubblewrap with socat)';
export { startable };
export const launch = ([file, ...args]) => asIs([file, ...(/\.(cmd|bat)$/i.test(file) ? args.map((a) => a.replace(/[%!]/g, "'")) : args)]);

// Without a person at the keyboard, and without what tells a program that it runs inside an agent. → { code, out, err }
const INSIDE = /^(CLAUDECODE$|CLAUDE_CODE_(SESSION|CHILD|ENTRYPOINT|MESSAGING|SSE|EXECPATH)|CLAUDE_(PROJECT|EFFORT|PID|JOB)|CODEX_(THREAD|SANDBOX))/;
// input: what it reads. alone: the environment for it, when it is not that of the person
export function quietly(argv, cwd, { signal, env = {}, alone = around(), input } = {}) {
  const file = onPath(argv[0]);
  if (!file) return Promise.reject(new Error(`${argv[0]} is not installed here`));
  const [cmd, args, more] = launch([...startable(file), ...argv.slice(1)]);
  return new Promise((done, no) => {
    const own = Object.fromEntries(Object.entries(alone).filter(([k]) => !INSIDE.test(k)));
    const c = spawn(cmd, args, { cwd, env: { ...own, ...env }, stdio: [input ? 'pipe' : 'ignore', 'pipe', 'pipe'], signal, ...more });
    c.stdin?.on('error', () => {}).end(input); // it may have ended already
    let out = '',
      err = '';
    c.stdout.setEncoding('utf8').on('data', (d) => {
      out += d;
    });
    c.stderr.setEncoding('utf8').on('data', (d) => {
      err = (err + d).slice(-4000);
    });
    c.on('error', (e) => no(signal?.aborted ? new Error('it was stopped') : e));
    c.on('close', (code) => done({ code, out, err }));
  });
}
