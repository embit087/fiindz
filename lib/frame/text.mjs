// Text that leaves the computer: without credentials, and what else in it a person should look at first. And small files.
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const hash = (s) => createHash('sha256').update(String(s).replace(/\r\n/g, '\n').trim()).digest('hex').slice(0, 12);
// On Windows a file that another program looks at just now, such as a virus scanner, cannot be read or replaced for a moment.
const WINDOWS = process.platform === 'win32',
  BUSY = new Set(['EPERM', 'EACCES', 'EBUSY']),
  nap = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
export function patiently(f) {
  for (let n = 0; ; n++)
    try {
      return f();
    } catch (e) {
      if (!WINDOWS || n >= 40 || !BUSY.has(e.code)) throw e;
      nap(25);
    }
}
export const load = (file, other) => {
  try {
    return JSON.parse(patiently(() => readFileSync(file, 'utf8')).replace(/^\uFEFF/, ''));
  } catch {
    return other;
  }
};
// The caches and frames hold what people typed, so only their owner can read them.
export function save(file, data) {
  mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.${randomBytes(3).toString('hex')}.tmp`;
  writeFileSync(tmp, typeof data === 'string' || data instanceof Uint8Array ? data : JSON.stringify(data), { mode: 0o600 });
  patiently(() => renameSync(tmp, file));
}
// A panel, a terminal and Claude can change the same thing at the same time. f reads it, changes it and writes it while nobody else does:
// that is what the file NAME.lock says, with the number of the program in it. One that was left behind by a program that was stopped does
// not count.
const held = new Set(),
  LEFT = 10000,
  PATIENCE = 15000;
const runs = (pid) => {
  try {
    return process.kill(pid, 0);
  } catch (e) {
    return e.code !== 'ESRCH';
  }
};
const holder = (lock) => +readFileSync(lock, 'utf8'),
  leftBy = (lock) => {
    const pid = holder(lock);
    return Date.now() - statSync(lock).mtimeMs > LEFT || (pid && !runs(pid)) ? pid : null;
  };
// The program that had it can end while it is looked for, and the next one can have the file by then. So it is taken away only when it is
// still that of the program that is known to have ended, and by one alone: NAME.lock.left says so.
function clear(lock) {
  const mine = `${lock}.left`,
    pid = leftBy(lock);
  if (pid === null) return;
  try {
    writeFileSync(mine, String(process.pid), { flag: 'wx', mode: 0o600 });
  } catch (e) {
    if (e.code === 'EEXIST' && Date.now() - statSync(mine).mtimeMs > LEFT) rmSync(mine, { force: true });
    return;
  }
  try {
    if (holder(lock) === pid && leftBy(lock) === pid) rmSync(lock, { force: true });
  } finally {
    patiently(() => rmSync(mine, { force: true }));
  }
}
export function alone(name, f) {
  if (held.has(name)) return f();
  const lock = `${name}.lock`,
    end = Date.now() + PATIENCE;
  mkdirSync(path.dirname(lock), { recursive: true, mode: 0o700 });
  for (;;) {
    try {
      writeFileSync(lock, String(process.pid), { flag: 'wx', mode: 0o600 });
      break;
    } catch (e) {
      if (e.code !== 'EEXIST' && !(WINDOWS && BUSY.has(e.code))) throw e;
    }
    try {
      clear(lock);
    } catch {
      /* it is free again */
    }
    if (Date.now() > end) throw new Error('another fiindz is busy with the same thing: try again in a moment');
    nap(5);
  }
  held.add(name);
  try {
    return f();
  } finally {
    held.delete(name);
    patiently(() => {
      try {
        if (holder(lock) !== process.pid) return; // it took too long, and another one has it now
      } catch (e) {
        if (e.code === 'ENOENT') return;
        throw e;
      }
      rmSync(lock, { force: true });
    });
  }
}
// f changes what is in the file now, or gives what is to be in it. → that
export const edit = (file, other, f) =>
  alone(file, () => {
    const was = load(file, other),
      now = f(was) ?? was;
    save(file, JSON.stringify(now, null, 1));
    return now;
  });

// A folder can be a link to another one, and git gives the other one.
export const real = (p) => {
  try {
    return realpathSync.native(p);
  } catch {
    const up = path.dirname(p);
    return up === p ? p : path.join(real(up), path.basename(p));
  }
};

// What comes from someone else: nothing in it may move the cursor, turn the reading direction around or be there without being seen.
const UNSEEN = /\x1b\[[0-9;?]*[ -/]*[@-~]|(?![\n\t\ufe0f])[\p{Cc}\p{Cf}\p{Co}\p{Cs}\p{Default_Ignorable_Code_Point}\u2028\u2029]/gu;
export const safe = (s, n = 400) =>
  String(s ?? '')
    .replace(UNSEEN, '')
    .slice(0, n)
    .replace(/[\ud800-\udbff]$/, '');
export const safeLine = (s, n) =>
  safe(
    String(s ?? '')
      .replace(/\s+/g, ' ')
      .trim(),
    n,
  );
// Many empty lines are one, so that nothing stands far below what looks like the end.
export const dense = (s) => String(s ?? '').replace(/\n[^\S\n]*(\n[^\S\n]*)+\n/g, '\n\n');
export const unseen = (s) =>
  (
    String(s)
      .replace(/^\uFEFF/, '')
      .replace(/\r/g, '')
      .match(UNSEEN) || []
  ).length; // an Excel file begins with one of them, and that is fine

// ───────────────────────── credentials ─────────────────────────

// Is it made by a machine? There the letters, the capitals and the digits change places again and again. In a name they do not:
// monthly-revenue-by-region-2026-10, MonthlyRevenue2026.
const kind = (c) => (c >= '0' && c <= '9' ? 1 : c >= 'a' && c <= 'z' ? 2 : c >= 'A' && c <= 'Z' ? 3 : 0);
const turns = (s) => {
  let n = 0;
  for (let i = 1; i < s.length; i++) {
    const a = kind(s[i - 1]),
      b = kind(s[i]);
    if (a && b && a !== b && !(a === 3 && b === 2)) n++;
  }
  return n;
};
const jumble = (s) =>
  turns(s) >= s.length / 5 ||
  s
    .split(/[^A-Za-z0-9]+/)
    .some((x) => x.length >= 16 && turns(x) >= (x.length < 24 ? x.length / 4 : /[a-z]/.test(x) && /[A-Z]/.test(x) ? x.length / 5.5 : 3));

// What opens something, by a shape that nothing else has.
const KEYS = [
  [/\b(?:A[KS]IA[A-Z0-9]{16}\b|AIza[\w-]{30,}|ya29\.[\w-]{16,}|SG\.[\w-]{16,}\.[\w-]{16,}|eyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]*)/g, '[key]'],
  [/\b(?:(?:npm|hf|gsk|r8)_|xai-)(?=[\w-]*[\dA-Z])[\w-]{16,}/g, '[key]'],
  [/\b(?:(?:gh[oprsu]|whsec|(?:sk|pk|rk)_(?:live|test|prod))_|github_pat_|glpat-|xox[a-z]-)(?=[\w-]*[\dA-Z])[\w-]{10,}/g, '[key]'],
  [/\bsk-(?:ant|proj|svcacct|admin)-[\w-]{10,}/g, '[key]'],
  [/\bsk[-_][\w-]{16,}/g, (t) => (jumble(t) ? '[key]' : t)], // sk-learn-pipeline-2026-10 is a name
  [/\bhttps:\/\/(?:hooks\.slack\.com|discord(?:app)?\.com\/api\/webhooks|[\w-]+\.webhook\.office\.com)\/[^\s"'<>]+/g, '[key]'], // who has it can write there
  [/\b(Bearer|Basic)(\s+)([\w.~+/=-]{8,})/gi, (t, how, s, v) => (v.length > 19 || /[\d._~+/=]|[a-z][A-Z]/.test(v) ? `${how}${s}[key]` : t)], // basic knowledge is none
  [/\b([a-z][a-z0-9+.-]{0,20}:\/\/)([^\s/@:]{0,200}):([^\s/@]+)@/gi, (t, at, user, v) => (NOTHING.test(v) ? t : `${at}[hidden]@`)],
];
// What stands in the place of one and opens nothing: the name of a variable, what a command gives, something to fill in, a type.
const NOTHING =
  /^\\?["'“]?(?:\$(?:(?:[A-Z_][A-Z\d_]*|[A-Za-z_]+)(?![\w!@#%^*?-])|\{[^}\n]*\}|\(|env:\w)|`|%[A-Za-z_]\w*%|<[^<>\n]{1,80}>|\{\{?[^{}\n]{0,80}\}|\[[^[\]\n]{0,80}\]|[{[(](?:\s|$)|[*•.…x]{3,}(?!\w)|(?:process\.env|import\.meta|os\.(?:environ|getenv)|getenv)\b|(?:[Ss]tring|str|[Nn]umber|int|[Bb]oolean|bool|bytes|any|unknown|null|nil|undefined|[Tt]rue|[Ff]alse|[Nn]one|required|[Oo]ptional)(?![\w-]))/;
const ONE_VALUE = /\\"[^"\\\n]+\\"|"[^"\n]+"|'[^'\n]+'|\\?["'“「]?[^\s"',，。」”]+/y; // also one with spaces in it
// Hides what stands after find. but(value, what was found): is it none?
const after =
  (find, but = () => false) =>
  (s) => {
    let out = '',
      from = 0;
    for (const m of s.matchAll(find)) {
      const at = (ONE_VALUE.lastIndex = m.index + m[0].length),
        [value] = ONE_VALUE.exec(s) || [];
      if (at < from || !value || NOTHING.test(s.slice(at, at + 100)) || but(value, m[0])) continue;
      out += `${s.slice(from, at)}[hidden]`;
      from = at + value.length;
    }
    return out + s.slice(from);
  };
const PASS = 'passwor[dt]|passwd|kennwort|passcode|passphrase|pwd',
  NAMED = `(?:${PASS}|secret|token|[-_]pass|(?:api|access|account|secret|private|auth|signing|encryption|master)[-_ ]?key)`,
  bare = (v) => v.replace(/^\\?["'“]|\\?["']$/g, ''),
  count = (v, name) => /token\W*$/i.test(name) && /^\d{1,7}$/.test(bare(v)), // --max-token 500
  mixed = (v) => /\d/.test(v) && /[^\d.,:;/%()]/.test(bare(v)),
  // the options of programs that take a password without saying so. One line at most, and not all of a long one
  of = (programs, option) => new RegExp(`(?<![\\w-])(?:${programs})\\s(?:[^\\n]{0,300}?\\s)??${option}`, 'g');
const SAID = [
  // in an address first, because the rest of the address stays
  [
    /([?&](?:sig|signature|(?:\w+_)?token|api[-_]?key|auth|password|pwd|(?:\w+_)?secret|x-(?:amz|goog)-(?:signature|credential|security-token))=)(?!\[)[^&\s"'#]+/gi,
    '$1[hidden]',
  ],
  [/([?&](?:key|code|sid|session|ticket)=)(?!\[)[^&\s"'#]{16,}/gi, '$1[hidden]'],
  after(new RegExp(`(?:${NAMED}|(?<![a-z\\d])pw)(?:\\\\?["'])?\\s*(?:=|:|：)\\s*`, 'gi'), count),
  after(/(?<![\w-])pass\s*(?:=|:)\s*/gi, (v) => !mixed(v)), // tests pass: 124
  after(new RegExp(`${NAMED}\\s+(?:is|was)\\s+`, 'gi'), (v) => !/\d/.test(v)),
  after(new RegExp(`\\b(?:${PASS}|pw)\\s+`, 'gi'), (v) => v.length < 5 || !mixed(v) || !/[a-z]/i.test(v) || /^[~./]/.test(v)), // pwd is a program, too
  after(/(?:密碼|密码|金鑰|密钥|確認碼|驗證碼|パスワード|暗証番号)\s*(?:=|:|：|(?:是|為|为|は)(?=\s*["'「]?[!-~]{3}))\s*/g),
  after(
    new RegExp(`\\s--?[\\w-]{0,30}?(?:${NAMED.replace('[-_]pass', 'pass')}|pw)\\s+`, 'gi'),
    (v, name) =>
      count(v, name) ||
      /^["']?(?:-|(?:flag|option|argument|parameter|switch|value|is|and|or|to|from|in|for|with|as|on|if|when|which|that|so)(?!\w))/i.test(v),
  ),
  after(/\bauthorization["']?\s*[:=]\s*["']?(?:(?:bearer|basic|token|digest|api-?key)\s+)?/gi, (v, name) =>
    /(?:bearer|basic|token|digest|key)\s+$/i.test(name)
      ? /^(?:is|was|and|or|in|for|with|from|to|of|that|which)$/i.test(v)
      : !/\d/.test(v) && v.length < 16,
  ),
  after(of('curl|wget|https?|xh', `(?:-u|--user|--proxy-user)[\\s=]+["']?[^\\s"':]{1,80}:`)),
  after(of('curl', `(?:-b|--cookie)[\\s=]+(?=["']?[\\w.%$-]+=)`)),
  after(of('mysql\\w*|mariadb[\\w-]*', '-p(?=[^\\s-])')),
  after(of('sshpass|mongo\\w*|cqlsh|login', '-p\\s*(?=[^\\s-])')),
  after(of('redis-cli', '-a\\s+')),
  after(of('openssl', '-k\\s+')),
  after(of('smbclient', `-U\\s+["']?[^\\s%"']+%`)),
  [/\b((?:set-)?cookie:\s*)(?=[\w.%$-]+=)[^"'\n]+/gi, '$1[hidden]'],
  [/\b(PIN\s*(?:=|:|\s(?:is|was)\s)\s*)\d{4,8}\b/gi, '$1[hidden]'],
  after(/(?<![A-Za-z\d-])key["']?\s*[:=]\s*/gi, (v) => bare(v).length < 8 || turns(bare(v)) < bare(v).length / 4),
  after(
    /(?<![\w-])(?!(?:\w+_)?(?:SORT|PRIMARY|FOREIGN|PARTITION|GROUP|CACHE|INDEX|JOIN|UNIQUE|PUBLIC)_KEY=)[A-Z][A-Z\d_]*_(?:KEY|PASS|PW|AUTH|SALT|PIN|CREDENTIALS?)=/g,
  ),
];
// What may be one: long, and no name.
const IDS = [
  [/\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/gi, '[id]'],
  [/(?<![\w+/])[A-Za-z0-9+/]{40}(?![\w+/])/g, (t) => (/[+/]/.test(t) && /\d/.test(t) && turns(t) >= 10 ? '[id]' : t)],
  [/(?<![A-Za-z0-9+_-])(?=[A-Za-z0-9+_-]*\d)(?=[A-Za-z0-9+_-]*[A-Za-z])[A-Za-z0-9+_-]{28,}={0,2}/g, (t) => (jumble(t) ? '[id]' : t)],
  [
    /(?<![A-Za-z0-9+-])(?:[a-z]{1,12}[_-]){0,2}([A-Za-z0-9]{16,27})(?![A-Za-z0-9+_-])/g,
    (t, x) => (turns(x) >= x.length / (/^[\da-f]+$/.test(x) ? 4 : 3) ? '[id]' : t),
  ], // shop_9f8e7d6c5b4a39f8
];
// A pattern cannot look through a word of several MB in one go. So a long text is looked at in pieces that end where a line or at least
// a word does.
const PIECE = 1 << 16;
function pieces(s) {
  const out = [];
  for (let i = 0; i < s.length; i += out.at(-1).length) {
    const part = s.slice(i, i + PIECE),
      n = i + PIECE < s.length && (part.lastIndexOf('\n') + 1 || part.search(/[\s"',;&<>(){}|][^\s"',;&<>(){}|]*$/) + 1);
    out.push(n ? part.slice(0, n) : part);
  }
  return out;
}
// A private key has many lines, so it is taken out of the whole text.
const PRIVATE_KEY = /-----BEGIN [A-Z ]{0,40}PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]{0,40}PRIVATE KEY-----|$)/g;
const without = (patterns) => (s) =>
  pieces(String(s ?? '').replace(PRIVATE_KEY, '[key]'))
    .map((t) => patterns.reduce((x, p) => (typeof p === 'function' ? p(x) : x.replace(...p)), t))
    .join('');
export const hideKeys = without(KEYS);
export const hide = without([...KEYS, ...SAID, ...IDS]);
export const isKey = (s) => hideKeys(s) !== String(s ?? '');

// May a frame say what a variable stands for? Not when its name says that it opens something, and not when that could be a password:
// PW=…, P=hunter2horse, P=${1:-hunter2horse}. A place, a number, a date, some words, an address and a file are none.
const OPENING =
    /(?:KEY|TOKEN|SECRET|PASS(?:WOR[DT]|WD|PHRASE|CODE)?|AUTH|CREDENTIAL|CRED|COOKIE|SESSION|BEARER)S?$|(?:^|_)(?:PW|PWD|PAT|PIN|OTP|DSN|JWT|TOK)$/i,
  SORTS = /^key$|^(?:SORT|PRIMARY|FOREIGN|PARTITION|GROUP|CACHE|INDEX|JOIN|UNIQUE|PUBLIC)_KEY$/, // node report.mjs key=region
  WORD = String.raw`(?:\p{L}+|\d+|\p{L}\d{1,3}|\d{1,4}\p{L}{1,2})`,
  WORDS = new RegExp(String.raw`^[-_.:+/]*(?:${WORD}(?:[-_.:;+,=/|&()<>% ]+|$))*$`, 'u'),
  PLACE = new RegExp(
    [
      String.raw`^(?:~|\.{0,2}[\\/]|[A-Za-z]:[\\/]|[a-z][a-z\d+.-]*://|[{[<])`,
      String.raw`^(?:\.?${WORD}(?:[-_.]${WORD})*/)+[\p{L}\d_.*?@+-]*(?:/[\p{L}\d_.*?@+-]*)*$`, // data/q3a/orders2026
      String.raw`^[\p{L}\d_*?{},.@+()[\] /-]+\.[A-Za-z]\w{0,4}$`, // orders2026q3.csv, ada@example.com
      String.raw`\$\(|` + '`' + String.raw`|\s\S+\s`, // what a command gives, and several words
    ].join('|'),
    'u',
  );
export function tells(name, word) {
  const bare = word.slice(0, 1000).replace(/["']/g, ''), // no password is longer than that
    others = [...bare.matchAll(/\$\{\w+:?[-=+?]([^{}]*)\}/g)], // what it is when nothing was said
    v = bare.replace(/\$(?:\{[^{}]*\}|\w+|[!?$#@*-])/g, 'x');
  return (
    (!OPENING.test(name) || SORTS.test(name)) &&
    others.every(([, other]) => tells('', other)) &&
    (PLACE.test(v) || WORDS.test(v.replaceAll('\\', '')))
  );
}

// ───────────────────────── places ─────────────────────────

// The home folder, as it is called and where it really is. With some systems, and at a company or a university, it is a link. The longer
// name is first: /home/ada can be a part of the other one, /var/home/ada.
export const HOMES = [os.homedir(), real(os.homedir())]
  .map((h) => h.replace(/(?<=.)[\\/]+$/, ''))
  .filter((h, i, all) => h.length > 3 && all.indexOf(h) === i)
  .sort((a, b) => b.length - a.length);
// It is `~` everywhere, so a frame does not say who made it. Windows has many ways to write one place: C:\Users\ada, c:/Users/ada,
// /c/Users/ada in Git Bash, /mnt/c/Users/ada in WSL, and C:\\Users\\ada inside the quotes of a program.
const literally = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
  SLASH = '[\\\\/]{1,4}',
  AT_HOME = HOMES.map((h) => {
    const [, drive, rest = h] = /^([A-Za-z]):(.*)$/.exec(h) || [],
      words = rest.split(/[\\/]+/).filter(Boolean),
      each = words.map((w) => `(?:${literally(w).replaceAll(' ', '\\\\? ')}|${literally(encodeURI(w.toWellFormed()))})`);
    return new RegExp(
      `${drive ? `(?:${drive}:|(?:/(?:mnt|cygdrive))?/${drive}(?=/))` : ''}${SLASH}${each.join(SLASH)}(?![\\p{L}\\p{N}_-]|\\.[\\p{L}\\p{N}])`,
      drive || process.platform === 'darwin' ? 'giu' : 'gu',
    );
  });
export const tilde = (s) => AT_HOME.reduce((t, h) => t.replace(h, '~'), String(s ?? ''));
// One word of a command, for sh, zsh, bash and fish. Between '…' a \ means something to fish and nothing to the others, so it stands
// between "…", where it means the same to all of them.
export const word = (s) => `'${s.replace(/[\\']+/g, (m) => (m.includes('\\') ? `'"${m.replaceAll('\\', '\\\\')}"'` : m.replaceAll("'", "'\\''")))}'`;
// A name inside a command. A ~ only means the home folder outside of quotes.
export function quoted(p) {
  if (/^[\w./~-]+$/.test(p)) return p;
  const [, home = '', rest] = /^(~\/)?([\s\S]*)$/.exec(p);
  return home + (/[$`"\\!]/.test(rest) ? word(rest) : `"${rest}"`);
}
export const untilde = (p) => (/^~(?=$|[\\/])/.test(p) ? os.homedir() + p.slice(1) : p);
// A place as a command says it → as this system says it. On Windows, Claude Code works in Git Bash, where C:\code is /c/code.
export function placeOf(said) {
  const p = untilde(said.replace(/^(?:\$(?:env:)?(?:HOME|USERPROFILE)|\$\{(?:env:)?(?:HOME|USERPROFILE)\}|%USERPROFILE%)(?=$|[\\/])/, '~'));
  return process.platform !== 'win32'
    ? p
    : p.replace(/^\/(?:(?:mnt|cygdrive)\/)?([a-z])(?=$|\/)\/?/i, '$1:/').replace(/^[a-z]:/, (d) => d.toUpperCase());
}

// What a person typed, on one line or as it was: no tags, no pasted pictures, no credentials.
export const clean = (s, lines = false) =>
  tidied(
    String(s ?? '')
      .replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, ' ')
      .replace(/<\/?[a-z][\w-]*(?:\s[^<>]*)?>/gi, ' ')
      .replace(/\[(?:Image|Pasted text|Request interrupted)[^\]]*\]|\(turn off recaps in \/config\)/g, ' ')
      .replace(lines ? /[^\S\n]+/g : /\s+/g, ' ')
      .replace(/ ?\n ?/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim(),
  );
// The home folder first: the name of a person can look like something that a machine made, and then nobody would know the folder again.
export const tidied = (s) => hide(tilde(s));

// What may be private although it is no credential. It is shown before a frame is shared, the person decides.
const PRIVATE = [
  [
    'what may be a password',
    'what may be passwords',
    /\b(?:password|passphrase|passcode|pw)\s+(?:is|was)\s+(?!\[|["'“]?(?:the|a|an|not?|never|now|in|on|at|too|also|only|always|required|needed|optional|missing|wrong|right|correct|empty|set|used|asked|changed|reset|shown|sent|read|stored|kept|hidden|taken|given|from|for|to|of|by|with|and|or|that|this|it|what|where|when|checked|encrypted|hashed|said|typed|long|short|weak|strong|known|valid|invalid|still|gone)\b)["'“]?[^\s"'”,.]+/gi,
  ],
  [
    'a bank account or a card',
    'bank accounts or cards',
    /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?\b(?<=\d[\dA-Z ]{6,})|\b(?:\d{4}[ -]){3}\d{4}\b/g,
  ],
  ['an e-mail address', 'e-mail addresses', /(?<![\w.+-])(?!git@)[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63})*\.[a-z]{2,63}\b/gi],
  ['an address inside a network', 'addresses inside a network', /\b(?:10|192\.168|172\.(?:1[6-9]|2\d|3[01]))(?:\.\d{1,3}){2,3}\b/g],
  ['a phone number', 'phone numbers', /(?<![\w.-])\+\d[\d ()-]{8,}\d\b/g],
  [
    'an amount of money',
    'amounts of money',
    /\$(?=\d[\d.,]*\d)[\d.,]*\d|[€£¥]\s?\d[\d.,]*|\b(?:USD|EUR|GBP|CHF|JPY|NTD|TWD|NT\$?)\s?\d[\d.,]*|(?<![\w.,])\d[\d.,]*\s?(?:[€£¥]|(?:USD|EUR|GBP|CHF|JPY|NTD|TWD)\b|[元円圓])/g, // $1 belongs to a command
  ],
];
// Taken out of what a model is asked. Only an amount of money stays, because a decision can be about one.
export const veil = without(PRIVATE.slice(0, -1).map(([what, , find]) => [find, `[${what}]`]));
export const look = (s) => {
  const parts = pieces(String(s));
  return PRIVATE.flatMap(([what, many, find]) => parts.flatMap((t) => [...t.matchAll(find)].map(([text]) => ({ what, many, text }))));
};

// → whether it is in the clipboard now
export const copy = (text) => {
  for (const [cmd, ...a] of process.platform === 'darwin'
    ? [['pbcopy']]
    : process.platform === 'win32'
      ? [['clip']]
      : [['wl-copy'], ['xclip', '-selection', 'clipboard']])
    if (spawnSync(cmd, a, { input: text }).status === 0) return true;
  return false;
};
