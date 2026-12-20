// What was typed into a shell, as far as a frame needs it: which commands there are, where each of them runs, and what the variables in
// them stand for. This is no shell. What it does not understand stays as it is.
import path from 'node:path';
import { placeOf, tells } from './text.mjs';

const SCRIPT = String.raw`<<-?\s*(['"]?)(\w+)\1[\s\S]*?\n\s*\2(?=\s|$)`; // the text of a <<EOF
export const SCRIPTS = new RegExp(SCRIPT, 'g');
// A word with quotes in it, or with what $( … ) gives, and MONTH=2026-11
const WORD = String.raw`(?:"(?:[^"\\]|\\[\s\S])*"|'[^']*'|\$\((?:[^()]|\([^()]*\))*\)|\\[\s\S]|[^\s"'\\;&|<>()])*`,
  SET = String.raw`[A-Za-z_]\w*=${WORD}(?=$|[\s;&|)])`;

// What was typed, cut up where no quote is open, with what stands between the commands: cd code && node a.mjs → ['cd code', '&&', 'node a.mjs'].
// Without comments, and without the text of a <<EOF.
const SIGN = /^(?:&&|\|\|?|;;?|[\n()])$/,
  BEFORE = /^(?:\s*(?:do|then|else|if|elif|while|until|!|\{|time)\s)*\s*$/; // a bracket after one of these has commands in it
function cutUp(text, pipes) {
  const t = String(text || '').replace(SCRIPTS, '<<'),
    out = [''],
    brackets = []; // of each that is open: are there commands in it, or does it belong to a word, as in $(date)?
  let quote = '';
  for (let i = 0; i < t.length; i++) {
    const c = t[i],
      free = !quote && !brackets.includes(false),
      cut = free && (/^(?:&&|\|\||;;?|\n)/.exec(t.slice(i, i + 2))?.[0] || (pipes && c === '|' && c));
    if (cut) {
      out.push(cut, '');
      i += cut.length - 1;
    } else if (!quote && c === '#' && (i === 0 || /[\s;&|(]/.test(t[i - 1]))) {
      while (i + 1 < t.length && t[i + 1] !== '\n') i++;
    } else if (c === '\\' && quote !== "'") {
      const next = t[++i] ?? '',
        on = next === '\n' && !quote; // the line goes on
      out[out.length - 1] = on ? `${out.at(-1).trimEnd()} ` : out.at(-1) + c + next;
      while (on && /[^\S\n]/.test(t[i + 1] ?? '')) i++;
    } else if (!quote && c === '(' && brackets.push(free && BEFORE.test(out.at(-1))) && brackets.at(-1)) out.push('(', '');
    else if (!quote && c === ')' && brackets.pop()) out.push(')', '');
    else {
      if (quote ? c === quote : c === '"' || c === "'") quote = quote ? '' : c;
      out[out.length - 1] += c;
      if (free && c === '&' && out.at(-1).trim() !== '&' && !/[<>]&$/.test(out.at(-1)) && t[i + 1] !== '>') out.push(''); // node serve.mjs & node a.mjs
    }
  }
  return out.map((p) => (p === '\n' ? p : p.trim())).filter(Boolean);
}
// Only the commands. With groups also the brackets around them, because what is said in there only counts up to the end of them.
export const partsOf = (text, pipes = false, groups = false) => cutUp(text, pipes).filter((p) => !SIGN.test(p) || (groups && /[()]/.test(p)));
// (cd code && node report.mjs) → cd code && node report.mjs, when the brackets are around all of it
export function unbracketed(text) {
  if (!/^\([^]*\)$/.test(text)) return text;
  const parts = partsOf(text, false, true);
  let open = 0;
  const first = parts.findIndex((p) => (open += p === '(' ? 1 : p === ')' ? -1 : 0) === 0);
  return parts[0] === '(' && first === parts.length - 1 ? text.slice(1, -1).trim() : text;
}
// The commands and the brackets, but a loop is one command, and so is a function: what varies in there means nothing without it.
export const FUNCTION = /^(?:function\s+[\w-]+|[\w-]+\s*\(\))\s*(?:\(\)\s*)?(?:\{|$)/;
export function wholesOf(text) {
  const out = [];
  let open = 0;
  for (const p of cutUp(text)) {
    const sign = SIGN.test(p),
      last = out.at(-1);
    if (!open) {
      if (!sign || /[()]/.test(p)) out.push(p);
    } else if (/^[;\n]$/.test(p)) out[out.length - 1] += /(?:^|[\s;(])(?:do|then|else|\{)$|[;(&|]$/.test(last) ? '' : ';';
    else out[out.length - 1] += /^(?:\)|;;)$/.test(p) || last.endsWith('(') ? p : ` ${p}`;
    if (sign) continue;
    if (/^(?:(?:do|then|else|\{)\s+)*(?:for|while|until|select)\s/.test(p)) open++;
    else if (FUNCTION.test(p) && !/\s\}$/.test(p)) open++;
    else if (open && /^(?:(?:do|then|else)\s+)*\{(?:\s|$)/.test(p)) open++;
    else if (open && /^(?:done\b|\})/.test(p)) open--;
  }
  return out;
}

// What can stand before a program: variables for it, and what changes nothing in what it does.
const GIVEN = new RegExp(`^${SET}\\s+`),
  AROUND =
    /^(?:do|then|else|if|elif|!|&|\{|time|nohup|command|exec|env|nice(?:\s+-n\s*-?\d+)?|caffeinate(?:\s+-\w+)*|g?timeout(?:\s+(?:-k|-s|--signal|--kill-after)\s+\S+|\s+-\S+)*\s+[\d.]+[smhd]?|perl\s+-e\s+'[^']*\bexec\b[^']*')\s+/;
// MONTH=11 timeout 60 node report.mjs → [['MONTH=11'], 'node report.mjs']
export function programAt(command) {
  const given = [];
  for (let rest = command.trim(); ;) {
    const [set] = GIVEN.exec(rest) || [],
      [before] = (!set && AROUND.exec(rest)) || [];
    if (!set && !before) return [given, rest];
    if (set) given.push(set.trim());
    rest = rest.slice((set || before).length);
  }
}
// A command that only sets something: export MONTH=2026-11, or $env:MONTH = '2026-11' in PowerShell → [{ name, text, all: true }]. One without
// export is for the shell itself, and not for all programs after it. null: it is something else
const SETS = new RegExp(`^(export\\s+)?((?:${SET}\\s*)+)$`),
  ONE_SET = new RegExp(SET, 'g');
export function settings(command) {
  const [, name, value] = /^\$env:(\w+)\s*=\s*("[^"]*"|'[^']*')$/i.exec(command) || [],
    [, all, sets] = name ? [, true, `${name}=${value}`] : SETS.exec(command) || [];
  return sets ? sets.match(ONE_SET).map((text) => ({ name: text.slice(0, text.indexOf('=')), text, all: !!all })) : null;
}

// A command without what may not be said of the things that are set in it: PW=[hidden] node report.mjs. In quotes nothing is set, but for
// what stands in a $( … ) in there.
const SETTING = new RegExp(`(?<=^|[\\s;&|(])([A-Za-z_]\\w*)=(${WORD})|"(?:[^"\\\\]|\\\\[\\s\\S])*"|'[^']*'|\\\\[\\s\\S]`, 'g'),
  GIVES = /\$\(((?:[^()]|\([^()]*\))*)\)/g;
export const discreet = (command) =>
  command.replace(SETTING, (all, name, word) =>
    name && !tells(name, word) ? `${name}=[hidden]` : all[0] === "'" ? all : all.replace(GIVES, (_, inner) => `$(${discreet(inner)})`),
  );

// The folder that a command goes to, when that is all it does. root: of the code
export function goesTo(part, dir, root) {
  const [, quote, said] = /^(?:cd(?:\s+\/d)?|pushd|Set-Location)\s+(["']?)([^"']+?)\1$/.exec(part.trim()) || [],
    to = said && placeOf(quote ? said : said.replace(/\\([ ()&;])/g, '$1'));
  if (!to) return null;
  if (/\$\(git rev-parse --show-toplevel\)/.test(to)) return root || dir;
  return /[$`]/.test(to) ? dir || null : path.resolve(dir || '.', to); // nobody can say what is in a variable
}

// W=~/exports; node report.mjs $W/orders.csv → W=~/exports; node report.mjs ~/exports/orders.csv. In a frame each step stands alone, and a file
// is only found by its name. Only where it is sure what a variable stands for, not behind a question and not where a loop changes it, and
// only what may be said.
// ps: it was typed into PowerShell. comments: do they stay? cwd: where it began. root: of the code. unsure: gets the names of those that are not
const LOOSE = new RegExp(String.raw`${SCRIPT}|'[^']*'|\\[\s\S]|\$\{(\w+)\}|\$(\w+)|"|&&|\|\|?|[;\n()&]|#[^\n]*|[^'"\\$|;\n()&#<]+|[\s\S]`, 'y'),
  INSIDE = /()()\\[\s\S]|\$\{(\w+)\}|\$(\w+)|"|[^"\\$]+|[\s\S]/y,
  LOOSE_PS = /()()'[^']*'|`[\s\S]|\$\{(\w+)\}|\$(\w+)(?!:)|"|&&|\|\|?|[;\n()&]|#[^\n]*|[^'"`$|;\n()&#]+|[\s\S]/y,
  INSIDE_PS = /()()`[\s\S]|\$\{(\w+)\}|\$(\w+)(?!:)|"|[^"`$]+|[\s\S]/y;
const FIRST = /[^\S\n]*((?:(?:do|then|else|elif|if|while|until|!|\{|time)\s+)*)([^\s;&|()"'<>]*)/y,
  SAYS = new RegExp(String.raw`[^\S\n]*(?:(?:do|then|else|\{)\s+)?(?:(?:export|local|readonly|declare)\s+)?((?:${SET}[^\S\n]*)+)(?=$|[;&|\n)])`, 'y'),
  SAYS_PS = /[^\S\n]*\$(\w+)\s*=\s*("[^"`]*"|'[^']*')[^\S\n]*(?=$|[;\n)])/y,
  // These get a value that nobody can say: for m in …, read -r m, unset m, n+=1, list=( … )
  TAKES =
    /[^\S\n]*(?:(?:do|then|else|\{|while|until|if)\s+)*(?:(?:for|select|unset|let|printf\s+-v)\s+(\w+)|(?:IFS=\S*\s+)?(?:read|mapfile|readarray)\s+([\w -]+)|(\w+)(?:\+\+|--|[-+*\/%]=|=\())/y,
  GOES = /[^\S\n]*(?:cd|pushd|popd|Set-Location)\b/y,
  REST = /[^\s"'\\$|;&()#<>]*/y;
const EACH = new RegExp(`([A-Za-z_]\\w*)=(${WORD})`, 'g'),
  WORDS = /"((?:[^"\\]|\\[\s\S])*)"|'([^']*)'|\\([\s\S])|([^"'\\]+)/g,
  LOOPS = /^(?:for|select|while|until)$/,
  ASKING = /^(?:\[\[?|test|[ef]?grep|rg|command|which|type|hash|pgrep|diff|cmp|ls|curl)$/,
  at = (re, t, i) => ((re.lastIndex = i), re.exec(t));
// What a variable stands for. null: it cannot be said, or not without quotes of its own
function valueOf(word, get, ps) {
  const known = (s) => s.replace(/\$(?:\{(\w+)\}|(\w+))/g, (all, a, b) => get(a || b) ?? all);
  const s = ps
    ? word[0] === '"'
      ? known(word.slice(1, -1))
      : word.slice(1, -1)
    : word.replace(WORDS, (_, a, b, c, d) => (a !== undefined ? known(a.replace(/\\(["\\$`])/g, '$1')) : (b ?? c ?? known(d))));
  return /\$(?![A-Za-z_{])|[`"'\n]/.test(s) || (!ps && s.includes('\\')) ? null : s;
}
export function spelledOut(text, { ps = false, comments = true, cwd = '', root = '', unsure = new Set() } = {}) {
  const t = String(text || '')
      .replace(/\$\(git rev-parse --show-toplevel\)/g, (s) => root.replaceAll('\\', '/') || s)
      .replace(/\$\(pwd\)/g, '$PWD'),
    times = new Map(), // how often each of them gets a value
    outside = [], // what counts again at the end of a bracket
    blocks = [], // the loops, the branches and the functions that it is in
    within = new Map(); // M → D, when D=$M/in: what D stands for is another one when M changes
  for (const [, name] of t.matchAll(/(?:^|[\s;&|($])([A-Za-z_]\w*)\s?\+?=/g)) times.set(name, (times.get(name) || 0) + 1);
  let vars = new Map(cwd && [['PWD', cwd.replaceAll('\\', '/')]]),
    later = null, // what they stand for after the command that says so, from there on
    maybe = '', // does this command run? Not always behind [ -f a.csv ] && or ||
    set = [], // in this line, maybe
    asks = false,
    loops = 0,
    quoted = false,
    begins = true,
    out = '';
  const lost = (names) => {
    for (const n of names.filter(Boolean)) {
      vars.delete(n);
      unsure.add(n);
    }
  };
  for (let i = 0; i < t.length;) {
    if (later && i >= later.at) {
      for (const [n, v] of later.news) {
        for (const d of within.get(n) || []) vars.set(d, null);
        within.delete(n);
        vars.set(n, v);
        for (const [, m] of v?.matchAll(/\$\{?(\w+)/g) || []) within.set(m, (within.get(m) || new Set()).add(n));
      }
      later = null;
    }
    if (begins) {
      begins = false;
      const [, words, first] = at(FIRST, t, i);
      for (const w of [...(words ? words.split(/\s+/) : []), first])
        if (/^(?:if|case|for|select|while|until)$/.test(w)) loops += LOOPS.test(blocks[blocks.push(w) - 1]);
        else if (/^(?:fi|esac|done)$/.test(w)) loops -= LOOPS.test(blocks.pop());
      if (words[0] === '{' && /\(\)\s*$/.test(out.slice(-9))) blocks.push('{');
      else if (first === '}' && blocks.at(-1) === '{') blocks.pop();
      asks = ASKING.test(first) || words.includes('!');
      const says = at(ps ? SAYS_PS : SAYS, t, i);
      if (says) {
        const news = new Map(),
          branch = blocks.length > loops || maybe === '||';
        for (const [, name, word] of ps ? [says] : says[1].matchAll(EACH))
          news.set(name, branch || loops || !tells(name, word) ? null : valueOf(word, (n) => (news.has(n) ? news.get(n) : vars.get(n)), ps));
        if (branch) for (const n of news.keys()) unsure.add(n);
        else if (maybe) set.push(...news.keys());
        later = { at: i + says[0].length, news };
        if (ps) {
          out += says[0];
          i = later.at;
          continue;
        }
      }
      const [, one, more = '', two] = at(TAKES, t, i) || [];
      lost([one, two, ...more.split(/\s+/)]);
      if (at(GOES, t, i)) vars.delete('PWD');
    }
    let [s, , , a, b] = at(ps ? (quoted ? INSIDE_PS : LOOSE_PS) : quoted ? INSIDE : LOOSE, t, i);
    i += s.length;
    const value = (a || b) && (!loops || times.get(a || b) === 1) ? vars.get(a || b) : null;
    if (value && quoted) s = value;
    else if (value && !/[;&|<>()#]/.test(value)) {
      s = value;
      if (/\s/.test(value) && /^(?:[~./$]|[A-Za-z]:)/.test(value)) {
        const [rest] = at(REST, t, i); // a place with a space in it: the rest of it goes into the quotes, too
        s = `"${value}${rest}"`;
        i += rest.length;
      }
    } else if (s === '"') quoted = !quoted;
    else if (!quoted && s[0] === '#') {
      if (out && !/[\s;&|(]/.test(out.at(-1))) {
        i -= s.length - 1; // it is in the middle of a word
        s = '#';
      } else if (!comments) s = '';
    } else if (!quoted && /^(?:&&|\|\|?|[;\n()&])$/.test(s)) {
      begins = true;
      if (s === '(') [maybe, set] = ['', outside.push([new Map(vars), maybe, set]) && []];
      else if (s === ')') [vars, maybe, set] = outside.pop() || [vars, maybe, set];
      else if (s === '&&') maybe ||= asks ? s : '';
      else if (s !== '|') {
        lost(set);
        [maybe, set] = [s === '||' ? s : '', []];
      }
    }
    out += s;
  }
  return out;
}
// The variables that a command asks the shell for, but for those that get their value in it
export function asked(command) {
  const names = new Set();
  let quoted = false;
  for (let i = 0; i < command.length;) {
    const [s, , , a, b] = at(quoted ? INSIDE : LOOSE, command, i);
    i += s.length;
    if (s === '"') quoted = !quoted;
    const name = a || b || (s === '$' && /^\{(\w+)/.exec(command.slice(i, i + 80))?.[1]); // ${MONTH:-11}
    if (name) names.add(name);
  }
  for (const [, one, more = ''] of command.matchAll(/\b(?:for|select)\s+(\w+)|\bread\s+([\w -]+)/g))
    for (const n of [one, ...more.split(/\s+/)]) names.delete(n);
  return names;
}
