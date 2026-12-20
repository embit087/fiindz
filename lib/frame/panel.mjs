// The panel in the terminal: the frames, what came from others, and the sessions a frame is made of. It has three kinds of screens:
// the lists, a paper to read and a form to fill in. It draws them from its state and knows nothing of files or the network: what it
// can do is given to it (can).
import readline from 'node:readline';
import { date, SIGN } from './words.mjs';

// ───────────────────────── ink ─────────────────────────

const INK = {
  text: ['ebebeb', 255],
  faint: ['848790', 245],
  key: ['b8bac0', 250],
  accent: ['7dcfd6', 116],
  good: ['8ccc87', 114],
  bad: ['f28078', 210],
  start: ['ffb51f', 214],
};
const PAPER = { panel: ['1d212d', 235], row: ['3b404d', 239], chip: ['2a3a48', 237] };
const PLAIN = { faint: '2', accent: '36', good: '32', bad: '31', start: '33' };
const rgb = (hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(';');
// depth: 24 all colours, 8 the 256 of older terminals, less the terminal's own
export const inks =
  (depth) =>
  (name, paper = 'panel', bold = false) =>
    `\x1b[0;${bold ? '1;' : ''}${depth >= 24 ? `38;2;${rgb(INK[name][0])};48;2;${rgb(PAPER[paper][0])}` : depth >= 8 ? `38;5;${INK[name][1]};48;5;${PAPER[paper][1]}` : `${PLAIN[name] || '39'}${paper === 'panel' ? '' : ';7'}`}m`;

// How many cells a text takes at most. Chinese, Japanese, Korean and emoji take two. A mark on a letter takes none, but a terminal that
// does not know it gives it one: a line may be shorter than it is thought to be, never longer, because what is too much goes into the
// next one and is drawn over there.
const W2 =
  '\\u1100-\\u115f\\u2329\\u232a\\u2e80-\\ua4cf\\ua960-\\ua97f\\uac00-\\ud7a3\\uf900-\\ufaff\\ufe10-\\ufe19\\ufe30-\\ufe6f\\uff00-\\uff60\\uffe0-\\uffe6\\u{16fe0}-\\u{18dff}\\u{1aff0}-\\u{1b2ff}\\u{1d300}-\\u{1d37f}\\u{1f000}-\\u{1faff}\\u{20000}-\\u{3fffd}\\p{Extended_Pictographic}\\p{Emoji_Presentation}';
const WIDE = new RegExp(`[${W2}]`, 'u'),
  PIECE = new RegExp(`[${W2}]|[^\\s${W2}]+\\s*|\\s+`, 'gu'),
  ROUGH = /[^\u0000-\u02ff\u2010-\u203a\u2190-\u2193\u2212\u2260\u25cb\u25cf\u2713\u3000-\u30ff\u3400-\u9fff\uac00-\ud7a3\uff00-\uffef]/u; // all others can be narrower
export const cells = (s) => {
  let n = 0;
  for (const c of s) n += c >= '\u0300' && WIDE.test(c) ? 2 : 1;
  return n;
};
const likely = (s) => cells(s.replace(/\p{Mn}|\p{Me}/gu, '')); // for the cursor
const cut = (s, n) => {
  let out = '',
    w = 0;
  for (const c of s) {
    w += cells(c);
    if (w > n) break;
    out += c;
  }
  return out;
};
export const fit = (s, n) => (cells(s) <= n ? s : n > 0 ? `${cut(s, n - 1).trimEnd()}…` : '');
// Words stay whole, Chinese breaks anywhere, and a word that is longer than a line has to.
export function wrap(s, n, most = Infinity) {
  const out = [];
  for (const part of String(s).split('\n')) {
    let line = '';
    for (let piece of part.match(PIECE) || []) {
      if (line && cells(line + piece.trimEnd()) > n) {
        out.push(line.trimEnd());
        line = '';
      }
      while (cells(piece.trimEnd()) > n) {
        const a = cut(piece, n);
        out.push(a);
        piece = piece.slice(a.length);
      }
      line += piece;
    }
    out.push(line.trimEnd());
  }
  return out.length > most ? [...out.slice(0, most - 1), fit(`${out[most - 1]} …`, n)] : out;
}

// ───────────────────────── state and keys ─────────────────────────

const NAMES = { frames: 'Frames', inbox: 'Inbox', all: 'Sessions', in: 'Belongs', ask: 'Not sure', out: 'Left out', links: 'Links' },
  SHORT = { ask: 'Unsure', out: 'Out' },
  SESSIONS = ['all', 'in', 'ask', 'out'];
const INKS = { missing: 'bad', different: 'start', same: 'good', here: 'good', set: 'good' },
  ORDER = Object.keys(SIGN),
  READ = 200; // a question stands this long before a key can answer it, so a paste cannot
const fold = (s) =>
    String(s || '')
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase(),
  between = (n, low, high) => Math.max(low, Math.min(high, n));
// The text after this key, or undefined when the key types nothing.
function typing(name, text, key, value) {
  if (name === 'backspace') return [...value].slice(0, -1).join('');
  if (name === 'ctrl+u') return '';
  if (name === 'ctrl+w') return value.replace(/\S+\s*$/, '');
  if (name === 'pasted') return value + text;
  return text && !key.ctrl && !key.meta && !/^[\u0000-\u001f\u007f]/.test(text) ? value + text : undefined;
}

export class Panel {
  screen = 'lists';
  list = 'frames';
  text = '';
  at = 0;
  top = 0;
  marks = { frames: new Set(), sessions: new Set() };
  note = '';
  problem = '';
  busy = '';
  asked = null;
  pasted = null;
  form = null;
  paper = null;
  page = 6;
  found = [];
  clock = Date.now;
  // sessions, letters (null without an account) and links are lists, frames is what `rows` in app.mjs gives. paper: shows this one and nothing else.
  // can: what it does outside of itself. What opens something gives { paper }, { form }, { go } to end with that, or { list, note }.
  constructor({ topic = '', sessions = [], frames = { rows: [] }, letters = null, links = [], paper = null, can = {}, changed = () => {} } = {}) {
    Object.assign(this, { topic, sessions, frames, letters, links, can, changed, only: !!paper });
    if (paper) this.show({ paper });
    else {
      if (!frames.rows.length && !letters?.some((l) => !l.seen)) this.list = this.lists.find((l) => SESSIONS.includes(l));
      this.search('');
    }
  }

  get lists() {
    return ['frames', ...(this.letters ? ['inbox'] : []), ...(this.topic ? ['in', 'ask', 'out'] : ['all']), ...(this.links.length ? ['links'] : [])];
  }
  all(list) {
    return (
      { frames: this.frames.rows, inbox: this.letters, links: this.links, all: this.sessions }[list] || this.sessions.filter((r) => r.state === list)
    );
  }
  get marked() {
    return this.list === 'frames' ? this.marks.frames : ['all', 'in'].includes(this.list) ? this.marks.sessions : null;
  }
  // What the list shows, for the words that are typed. Frames are found by what they are for, everything else by its words.
  search(text = this.text) {
    this.text = text;
    if (this.list === 'frames') {
      this.frames = this.can.frames?.(text) || this.frames;
      this.found = text.trim() ? this.frames.rows.filter((r) => r.fits) : this.frames.rows;
      return;
    }
    const words = fold(text).split(/\s+/).filter(Boolean),
      head = (r) => fold(r.title || r.from),
      named = (r) => words.filter((w) => head(r).includes(w)).length,
      all = this.all(this.list);
    this.found = words.length
      ? all
          .filter((r) => {
            const t = (r.folded ||= fold([r.title, r.from, r.cwd, r.recap, r.about, r.text, ...(r.lines || [])].join('\n')));
            return words.every((w) => t.includes(w));
          })
          .sort((a, b) => named(b) - named(a))
      : [...all];
  }
  refresh() {
    this.search();
    if (!this.lists.includes(this.list)) this.turn('frames');
    if (this.screen === 'lists') this.at = between(this.at, 0, Math.max(0, this.found.length - 1));
    this.changed();
  }
  turn(list) {
    Object.assign(this, { list, at: 0, top: 0, note: '' });
    this.search();
    if (list === 'inbox') this.can.news?.();
    if (list === 'links') this.can.hear?.();
  }

  get length() {
    return this.screen === 'lists' ? this.found.length : this.screen === 'form' ? this.form.rows.length : this.paper.length || 1;
  }
  next(i, step) {
    const n = this.length;
    for (let k = 0; k < n; k++) {
      const j = (((i + k * step) % n) + n) % n;
      if (this.screen !== 'form' || !(/head|info/.test(this.form.rows[j].kind) || this.hidden(j))) return j;
    }
    return 0;
  } // the arrows pass over what cannot be changed
  hidden(i) {
    const { rows } = this.form;
    return rows[i].kind === 'line' && rows.find((r) => r.field === 'prompt')?.from === rows[i];
  } // the line that is the prompt is not shown twice

  async run(busy, work) {
    Object.assign(this, { busy: busy || '…' });
    this.changed();
    let r;
    try {
      r = await work();
    } catch (e) {
      this.problem = e.message;
    }
    this.busy = '';
    if (r) this.show(r);
    this.changed();
  }
  show({ paper = null, form = null, list, note = '', go, at }) {
    if (go) return this.can.start?.(go);
    if (this.screen === 'lists') this.place = this.at;
    Object.assign(this, { paper, form, note, top: 0, at: 0, screen: paper ? 'paper' : form ? 'form' : 'lists' });
    if (form) this.at = this.next(0, 1);
    if (paper || form) return;
    if (this.only) return this.can.close?.();
    if (list && list !== this.list) Object.assign(this, { list, text: '' });
    else this.at = this.place || 0;
    this.search();
    const i = at ? this.found.findIndex((r) => r.id === at) : -1;
    this.at = i >= 0 ? i : between(this.at, 0, Math.max(0, this.found.length - 1));
  }
  // What cannot be taken back is asked first, and the same key is the yes.
  twice(what, text, work) {
    if (this.was?.what === what && this.clock() - this.was.at >= READ) return work();
    this.asked = { what, text, at: this.was?.what === what ? this.was.at : this.clock() };
  }
  act(does, name) {
    const d = does?.find((x) => x.key === name);
    if (!d) return false;
    const q = d.ask?.(),
      work = () => this.run(d.busy, d.run);
    if (d.whole && !this.paper.read) this.problem = 'read it to the end first';
    else if (d.wrong?.()) this.problem = d.wrong();
    else if (q) this.twice(name, q, work);
    else work();
    return true;
  }

  press(text, key = {}) {
    const name =
      this.screen === 'paper' && !this.paper.field && text === ' ' && this.pasted === null ? 'pagedown' : key.ctrl ? `ctrl+${key.name}` : key.name;
    if (name === 'paste-start') {
      this.pasted = '';
      return;
    }
    if (this.pasted !== null) {
      if (name !== 'paste-end') {
        this.pasted += /^(return|enter)$/.test(name) ? '\n' : text || '';
        return;
      }
      text = this.pasted;
      this.pasted = null;
      return this.press(this.paper?.field || this.form?.rows[this.at]?.kind === 'text' ? text : text.replace(/\s+/g, ' '), { name: 'pasted' });
    }
    if (name === 'ctrl+c') return this.can.close?.();
    if (this.busy) return;
    const n = this.length,
      step = { up: -1, down: 1 }[name],
      page = this.screen === 'paper' ? this.page : 6,
      far = { pageup: this.at - page, pagedown: this.at + page, home: 0, end: n - 1 }[name];
    Object.assign(this, { was: this.asked, asked: null, problem: '' });
    if (this.screen === 'paper' && (step || far !== undefined)) this.at = between(step ? this.at + step : far, 0, n - 1);
    else if (step) this.at = this.next(this.at + step, step);
    else if (far !== undefined) this.at = this.next(between(far, 0, n - 1), far < this.at ? 1 : -1);
    else this[`${this.screen}Key`](name, text, key);
    this.changed();
  }

  listsKey(name, text, key) {
    const { list, lists, can, marked } = this,
      row = this.found[this.at],
      frames = list === 'frames',
      sessions = SESSIONS.includes(list),
      here = row?.id === 'back';
    if (name === 'left' || name === 'right') this.turn(lists[(lists.indexOf(list) + (name === 'left' ? -1 : 1) + lists.length) % lists.length]);
    else if (name === 'escape') {
      if (this.text) {
        this.search('');
        this.at = 0;
      } else if (marked?.size) marked.clear();
      else can.close?.();
    } else if (name === 'ctrl+t') can.topic?.();
    else if (name === 'tab') {
      if (!row || here) return;
      if (marked) {
        if (!marked.delete(row.id)) marked.add(row.id);
        this.at = Math.min(this.at + 1, this.found.length - 1);
      } else if (sessions) this.problem = 'say first that it belongs: Ctrl+Y';
    } else if (name === 'return') {
      if (frames && !row && this.text.trim() && can.meaning)
        return void this.run('asking by what they are for…', async () => {
          const rows = await can.meaning(this.text);
          if (rows.length) {
            this.found = rows;
            this.at = 0;
          } else this.problem = 'no frame fits that';
        });
      if (!row) return;
      if (frames && marked.size) {
        const two = marked.size === 2 ? [...marked] : [...new Set([...marked, row.id])];
        if (two.length !== 2) this.problem = 'two can be compared: mark one or two with Tab';
        else this.run('comparing…', () => can.compare(...two));
      } else if (frames) {
        if (row.mine || here) can.start?.(here ? { back: true } : { key: row.id });
        else this.run('looking at what is different here…', () => can.look(row.id));
      } else if (list === 'inbox') this.run('', () => can.letter(row));
      else if (list === 'links') {
        can.copy?.(row.link);
        this.note = 'the link is copied';
      } else if (list === 'ask' || list === 'out') this.problem = 'only what belongs goes into a frame: Ctrl+Y first';
      else {
        const picked = marked.size ? this.sessions.filter((r) => marked.has(r.id) && (r.state || 'in') === 'in') : [row];
        this.run(picked.length > 1 ? `reading ${picked.length} sessions…` : 'reading the session…', () => can.make(picked));
      }
    } else if (name === 'ctrl+o' && frames) {
      if (row && !here) this.run('', () => can.look(row.id));
    } else if (name === 'ctrl+l' && frames) {
      if (row?.mine) this.run('', () => can.share(row.id));
      else if (row && !here) this.problem = `it is the frame ${row.folder}`.replace('frame from', 'frame of');
    } else if (name === 'ctrl+x' && row && !sessions && !here) {
      const [q, work] = {
        frames: [`Remove ${row.name} from this computer, with all of its versions?`, () => can.remove(row.id)],
        inbox: [row.stranger ? `Take nothing more from ${row.from}?` : 'Remove this letter?', () => can.forget(row)],
        links: ['Take it back? Nobody can open the link any more.', () => can.takeBack(row)],
      }[list];
      this.twice(`x ${row.id || row.link}`, `${q} Ctrl+X again`, () =>
        this.run('', async () => {
          const r = await work();
          this.marks.frames.delete(row.id);
          this.refresh();
          return r;
        }),
      );
    } else if ((name === 'ctrl+y' || name === 'ctrl+x') && row && sessions && this.topic) {
      const word = name === 'ctrl+y';
      if (list === (word ? 'in' : 'out')) return;
      Object.assign(row, { state: word ? 'in' : 'out', by: 'you' });
      this.marks.sessions.delete(row.id);
      can.say?.(row.id, word);
      this.refresh();
    } else {
      const t = typing(name, text, key, this.text);
      if (t !== undefined) {
        this.search(t);
        Object.assign(this, { at: 0, top: 0 });
      }
    }
  }

  // form: { title, count, rows, does }, with rows of kind head, info, text (to write in) and line (to mark)
  formKey(name, text, key) {
    const { rows, does } = this.form,
      row = rows[this.at],
      prompt = rows.find((r) => r.field === 'prompt');
    if (name === 'escape') this.show({});
    else if (this.act(does, name)) return;
    else if (row?.kind === 'text') {
      const t = name === 'enter' ? `${row.value}\n` : typing(name, text, key, row.value);
      if (t !== undefined) row.value = t;
    } else if (name === 'ctrl+p' && row?.full && prompt) {
      if (prompt.from) prompt.from.on = true;
      Object.assign(prompt, { value: row.full, from: row });
      row.on = false;
      this.at = rows.indexOf(prompt);
    } else if ((text === ' ' || name === 'tab') && row) {
      if (row.can && row.on && !row.along) row.along = true;
      else {
        row.on = !row.on;
        if (row.can) row.along = false;
      }
      if (name === 'tab') this.at = this.next(this.at + 1, 1);
    } // of a file first the name, then the file itself
  }
  // paper: { chip, title, right, blocks, does, field }, with a field to write in below it. read: its end has been in sight, and ended()
  // is called then. What `does` marks as whole waits for that, because an agent gets all of it
  paperKey(name, text, key) {
    const { does, field } = this.paper;
    if (name === 'escape') return this.show({});
    if (this.act(does, name) || !field) return;
    const t = name === 'enter' ? `${field.value}\n` : typing(name, text, key, field.value);
    if (t !== undefined) field.value = t;
  }

  // ───────────────────────── drawing ─────────────────────────

  // → { lines: for each line its [ink, text, paper, bold] parts, cursor: [line, cell] or null }
  draw(width, height) {
    const W = Math.max(40, width),
      body = Math.max(5, height - 5),
      inner = W - 4;
    // The right part keeps its room, the left one is cut.
    const line = (left = [], right = [], paper = 'panel') => {
      while (right.length > 1 && right.reduce((n, p) => n + cells(p[1]), 0) > inner * 0.7) right = right.slice(0, -1);
      if (right.length === 1) right = [[right[0][0], fit(right[0][1], Math.floor(inner * 0.7)), ...right[0].slice(2)]];
      const taken = right.reduce((n, p) => n + cells(p[1]), 0),
        room = inner - taken - (taken ? 2 : 0),
        l = [];
      let used = 0;
      for (const [ink, t, p, b] of left) {
        const s = fit(t, room - used);
        l.push([ink, s, p || paper, b]);
        used += cells(s);
        if (s !== t) break;
      }
      return [
        ['text', '  ', paper],
        ...l,
        ['text', ' '.repeat(Math.max(0, inner - used - taken)), paper],
        ...right.map(([ink, t, p, b]) => [ink, t, p || paper, b]),
        ['text', '  ', paper],
      ];
    };
    const keys = (...k) => {
      // a hint without room is left out whole, and a question takes the line
      if (this.asked) {
        const [, q, press] = /^([^]*?)( (?:Ctrl\+\w|Enter) again)$/.exec(this.asked.text) || [0, this.asked.text, ''];
        return line([['bad', fit(q, inner - cells(press)) + press]]);
      } // what to press is never cut
      const right = [this.problem ? ['bad', this.problem] : this.busy ? ['accent', this.busy] : ['faint', this.note]],
        left = [];
      let room = inner - Math.min(cells(right[0][1]) + 2, Math.floor(inner * 0.7));
      for (const [a, b] of k.filter(Boolean)) {
        const n = cells(a) + cells(b) + 1;
        if (n > room) break;
        left.push(['key', `${a} `], ['faint', `${b}   `]);
        room -= n + 3;
      }
      return line(left, right);
    };
    const {
        head,
        rows,
        foot,
        cursor,
        below = [],
      } = this[`${this.screen}Draw`]({
        line,
        keys,
        inner,
        body,
        chip: (name, most = 24) => [
          ['accent', ` ${fit(name, most)} `, 'chip', true],
          ['text', ' '],
        ],
      }),
      room = body - below.length;
    // rows: [{ of: the item a line belongs to, line }]; those of the one with the arrows on it are in sight
    if (this.screen === 'paper') this.top = this.at;
    else {
      const a = rows.findIndex((r) => r.of === this.at),
        b = rows.findLastIndex((r) => r.of === this.at);
      this.top = Math.min(this.top, Math.max(0, rows.length - room));
      if (a >= 0 && a < this.top) this.top = a;
      else if (b >= this.top + room) this.top = b - room + 1;
    }
    const at =
      !cursor || this.busy
        ? null
        : cursor.below !== undefined
          ? [3 + room + cursor.below, cursor.cell]
          : cursor.of === undefined
            ? [1, cursor.cell]
            : [3 + rows.findIndex((r) => r.of === cursor.of && !r.head) + cursor.line - this.top, cursor.cell];
    return {
      lines: [line(), head, line(), ...Array.from({ length: room }, (_, i) => rows[this.top + i]?.line || line()), ...below, line(), foot],
      cursor: at && at[0] < 3 + body && at[0] >= 1 ? at : null,
    };
  }

  // The name of the tab meanwhile: “ben: Monthly revenue”, as Claude Code is called in that frame, “share: Monthly revenue”, “ben asks”
  get called() {
    const { chip, title = '' } = this.paper || this.form || {};
    const name = chip ? `${chip}${/^\p{Ll}/u.test(title) ? ' ' : ': '}${title}` : this.form ? 'new frame' : title;
    return name.replace(/\p{Cc}/gu, '') || 'frames';
  }
  // What a row of a list says: [title, beside it, at the right, when, below it]
  says(r) {
    if (this.list === 'frames') return [r.title, r.folder, r.fresh ? 'new' : '', r.used, r.under ?? r.now];
    if (this.list === 'inbox') return [r.title, r.about, r.seen ? r.answered || '' : 'new', date(r.at), r.text];
    if (this.list === 'links') return [r.title, '', '', date(r.at), r.under];
    const why =
      r.by === 'you'
        ? 'you said so'
        : r.by === 'folder'
          ? 'other folder'
          : r.p === undefined
            ? this.list === 'ask'
              ? 'not asked yet'
              : ''
            : this.list === 'out'
              ? `${Math.round((1 - r.p) * 100)}% sure`
              : `maybe, ${Math.round(r.p * 100)}%`;
    return [
      r.title,
      [r.cwd, r.agent === 'codex' && 'Codex'].filter(Boolean).join('  '),
      this.list === 'in' || this.list === 'all' ? '' : why,
      date(r.at),
      r.recap || (r.lines?.at(-1) === r.title ? '' : r.lines?.at(-1)) || '',
    ];
  }
  listsDraw({ line, keys, inner, body, chip }) {
    const { found, list, lists, marked } = this,
      rows = [],
      digits = String(found.length).length,
      about = SESSIONS.includes(list) && this.topic ? chip(this.topic, inner < 92 ? 14 : 24) : [],
      n = marked?.size || 0,
      lead = about.reduce((w, p) => w + cells(p[1]), 0) + 2;
    // The names of the lists as long as there is room, and at least the one it is in.
    const tabs = (names) =>
        names.map(([l, name]) => {
          const s = ` ${name} ${this.all(l).filter((r) => r.id !== 'back').length} `;
          return l === list ? ['text', s, 'row', true] : ['faint', s];
        }),
      wide = (t) => t.reduce((w, p) => w + cells(p[1]), 0),
      room = Math.min(inner - lead - Math.max(20, cells(this.text) + 2) - 2, Math.floor(inner * 0.7));
    const right =
      [lists.map((l) => [l, NAMES[l]]), lists.map((l) => [l, SHORT[l] || NAMES[l]]), [[list, NAMES[list]]]].map(tabs).find((t) => wide(t) <= room) ||
      [];
    found.forEach((r, of) => {
      const on = of === this.at,
        paper = on ? 'row' : 'panel',
        held = marked?.has(r.id),
        sign = (held ? '●' : String(of + 1)).padStart(digits),
        [title, side, why, when, under] = this.says(r);
      rows.push({
        of,
        line: line(
          [
            [held ? 'start' : 'faint', `${sign}  `],
            [on ? 'accent' : 'text', `${title}  `, null, on],
            ['faint', side || ''],
          ],
          [
            [why === 'new' ? 'start' : 'faint', why ? `${why}   ` : ''],
            ['faint', when || ''],
          ],
          paper,
        ),
      });
      if (body < 12) return; // one line each where there is little room
      rows.push(
        {
          of,
          line: line(
            [
              ['faint', ' '.repeat(digits + 2)],
              [on ? 'key' : 'faint', String(under || '').replace(/\s+/g, ' ')],
            ],
            [],
            paper,
          ),
        },
        { line: line() },
      );
    });
    const empty =
      {
        frames: this.text
          ? `no frame has these words${this.can.meaning ? '. Enter asks by what they are for' : ''}`
          : 'no frame yet. → goes to your sessions: Enter there makes a frame of one',
        inbox: 'nothing has come yet',
        links: 'no link yet',
      }[list] || 'nothing here';
    if (!found.length) rows.push({ line: line([['faint', this.text && list !== 'frames' ? 'nothing matches' : empty]]) });
    const row = found[this.at],
      esc = ['Esc', this.text ? 'clear' : n ? 'unmark' : 'close'],
      more = ['←→', 'list'],
      mark = ['Tab', 'mark'];
    return {
      rows,
      cursor: { cell: 2 + lead + likely(this.text) },
      head: line(
        [
          ...about,
          ['accent', '› ', null, true],
          this.text
            ? ['text', this.text]
            : ['faint', `search your ${{ frames: 'frames, by what they are for', inbox: 'letters', links: 'links' }[list] || 'sessions'}`],
        ],
        right,
      ),
      foot:
        list === 'frames'
          ? n
            ? keys(['Enter', 'compare two'], mark, esc)
            : keys(
                row && ['Enter', row.id === 'back' ? 'go back' : row.mine ? 'go on' : 'look'],
                row?.mine && ['Ctrl+O', 'look'],
                row?.mine && ['Ctrl+L', 'share'],
                more,
                esc,
                ...(row && row.id !== 'back' ? [mark, ['Ctrl+X', 'remove']] : []),
              )
          : list === 'inbox'
            ? keys(row && ['Enter', 'read'], more, esc, row && ['Ctrl+X', 'remove'])
            : list === 'links'
              ? keys(['Enter', 'copy link'], ['Ctrl+X', 'take back'], more, esc)
              : list === 'ask'
                ? keys(['Ctrl+Y', 'it belongs'], ['Ctrl+X', 'leave out'], more, esc)
                : list === 'out'
                  ? keys(['Ctrl+Y', 'it belongs'], more, esc)
                  : keys(['Enter', n ? `a frame of these ${n}` : 'make a frame'], mark, list === 'in' && ['Ctrl+X', 'leave out'], more, esc),
    };
  }

  formDraw({ line, keys, inner, body, chip }) {
    const { form } = this,
      rows = [],
      row = form.rows[this.at];
    let cursor = null;
    form.rows.forEach((r, of) => {
      if (this.hidden(of)) return;
      const on = of === this.at,
        paper = on ? 'row' : 'panel';
      if (r.kind === 'head') {
        if (of) rows.push({ line: line() });
        rows.push({
          of: of + 1,
          head: true,
          line: line([
            ['accent', r.text, null, true],
            ['faint', r.note ? `   ${r.note}` : ''],
          ]),
        });
        return;
      }
      if (r.kind === 'info') {
        wrap(r.text, inner - 4).forEach((x) => rows.push({ of: of + 1, head: true, line: line([[r.bad ? 'start' : 'key', `    ${x}`]]) }));
        return;
      }
      if (r.kind === 'text') {
        const t = wrap(r.value || (on ? '' : r.hint || ''), inner - 3, on ? Math.max(4, body - 4) : 4);
        t.forEach((x) => rows.push({ of, line: line([[r.value ? 'text' : 'faint', `  ${x}`]], [], paper) }));
        if (on) cursor = { of, line: t.length - 1, cell: 4 + likely(t.at(-1)) };
        return;
      }
      const why = r.on && r.along ? 'the file itself goes along' : r.why;
      wrap([r.text, r.note].filter(Boolean).join('  '), inner - 6 - (why ? cells(why) + 2 : 0), on ? 6 : 2).forEach((x, i) =>
        rows.push({
          of,
          line: line(
            [
              [r.on ? 'start' : 'faint', i ? '    ' : r.on ? '  ● ' : '  ○ '],
              [r.on ? 'text' : 'faint', x],
            ],
            why && !i ? [[r.on && r.along ? 'start' : r.bad ? 'bad' : 'faint', why]] : [],
            paper,
          ),
        }),
      );
    });
    return {
      rows,
      cursor,
      head: line([...chip(form.chip || this.topic || 'frame'), ['text', form.title, null, true]], [['faint', form.count?.(form.rows) || '']]),
      foot: keys(
        ...(row?.kind === 'text'
          ? [['type', 'to change it']]
          : row?.kind === 'line'
            ? [['Space', !row.on ? 'take in' : row.can && !row.along ? 'the file too' : 'leave out'], row.full && ['Ctrl+P', 'is the prompt']]
            : []),
        ...this.hints(form.does),
        ['Esc', this.only ? 'close' : 'back'],
      ),
    };
  }
  hints(does = []) {
    return does
      .filter((d) => d.says)
      .map((d) => [d.key === 'return' ? 'Enter' : d.key.replace(/^ctrl\+(.)/, (_, c) => `Ctrl+${c.toUpperCase()}`), d.says]);
  }

  paperDraw({ line, keys, inner, body, chip }) {
    const { paper } = this,
      { field } = paper,
      lines = [],
      head = [...(paper.chip ? chip(paper.chip) : []), ['text', paper.title, null, true]],
      right = paper.right ? [paper.right] : [],
      put = (text, first, ink) =>
        wrap(text, inner - cells(first)).forEach((x, i) =>
          lines.push(
            line([
              ['faint', i ? ' '.repeat(cells(first)) : first],
              [ink, x],
            ]),
          ),
        );
    if (head.reduce((n, p) => n + cells(p[1]), 0) + Math.min(cells(right[0]?.[1] || '') + 2, Math.floor(inner * 0.7)) > inner)
      put(paper.title, '', 'text'); // the head has room for a part of it
    for (const b of paper.blocks) {
      if (lines.length) lines.push(line());
      if (b.title) lines.push(line([['accent', b.title, null, true]]));
      for (const l of b.lines || []) put(l, b.list ? '  · ' : b.title ? '  ' : '', b.ink || 'text');
      for (const i of [...(b.items || [])].sort((x, y) => ORDER.indexOf(x.state) - ORDER.indexOf(y.state))) {
        // one line when it fits, else it takes more of them, and what is said about it goes below
        const start = [
            [INKS[i.state] || 'faint', `  ${SIGN[i.state] || '·'} `],
            ['faint', i.what.padEnd(11)],
          ],
          short = 15 + cells(i.name) + cells(i.note || '') + cells(i.fix || '') + 5 <= inner;
        if (short) lines.push(line([...start, ['text', i.name], ['faint', i.note ? `   ${i.note}` : '']], i.fix ? [['key', i.fix]] : []));
        else {
          wrap(i.name, inner - 15).forEach((x, k) => lines.push(line([...(k ? [['faint', ' '.repeat(15)]] : start), ['text', x]])));
          if (i.note) put(i.note, ' '.repeat(15), 'faint');
          if (i.fix) put(i.fix, ' '.repeat(15), 'key');
        }
      }
    }
    const below = [],
      lead = field ? cells(field.label) + 2 : 0;
    let cursor = null;
    if (field) {
      const t = wrap(field.value, inner - lead).slice(-between(body - 4, 1, 5)),
        tail = cells(/ *$/.exec(field.value)[0]);
      below.push(
        line(),
        ...t.map((x, i) =>
          line(
            [['accent', i ? ' '.repeat(lead) : `${field.label}  `, null, true], x || t.length > 1 ? ['text', x] : ['faint', field.hint || '']],
            [],
            'row',
          ),
        ),
      );
      cursor = { below: t.length, cell: Math.min(inner + 1, 2 + lead + likely(t.at(-1)) + (t.at(-1) ? tail : 0)) };
    }
    this.page = Math.max(1, body - below.length - 2);
    paper.length = Math.max(1, lines.length - body + below.length + 1);
    this.at = Math.min(this.at, paper.length - 1);
    const more = paper.length - 1 - this.at;
    if (!more && !paper.read) {
      paper.read = true;
      paper.ended?.();
    }
    return {
      rows: lines.map((l) => ({ line: l })),
      below,
      cursor,
      head: line(head, right),
      foot: keys(
        !paper.read && [field ? 'PgDn' : 'Space', `read on, ${more} more line${more === 1 ? '' : 's'}`],
        ...this.hints(paper.does?.filter((d) => !d.whole || paper.read)),
        paper.read && paper.length > 1 && ['↑↓', 'more'],
        ['Esc', this.only ? 'close' : 'back'],
      ),
    };
  }
}

// After a part that may be narrower than it was counted, the next one is put where it belongs.
export const paint = (drawn, ink) =>
  drawn.lines.map((l) => {
    let out = '',
      at = 1,
      rough = false;
    for (const [name, t, paper, bold] of l)
      if (t) {
        out += `${ink(name, paper, bold)}${rough ? `\x1b[K\x1b[${at}G` : ''}${t}`;
        at += cells(t);
        rough = ROUGH.test(t);
      }
    return `${out}\x1b[0m`;
  });

// ───────────────────────── the terminal ─────────────────────────

// Shows the panel until it is closed. → what `start` gave, or null
export function show(panel, { input = process.stdin, output = process.stdout } = {}) {
  return new Promise((done) => {
    const ink = inks(process.env.NO_COLOR ? 1 : (output.getColorDepth?.() ?? 8));
    let last = [],
      timer = null,
      size = '',
      name = '';
    const draw = () => {
      timer = null;
      const d = panel.draw(output.columns || 80, output.rows || 24),
        lines = paint(d, ink),
        now = `${output.columns} ${output.rows}`;
      let s = '\x1b[?25l';
      if (panel.called !== name) s += `\x1b]2;${(name = panel.called)}\x07`;
      if (now !== size) {
        s += '\x1b[0m\x1b[2J';
        last = [];
        size = now;
      }
      lines.forEach((l, i) => {
        if (l !== last[i]) s += `\x1b[${i + 1};1H${l}`;
      });
      last = lines;
      output.write(s + (d.cursor ? `\x1b[${d.cursor[0] + 1};${d.cursor[1] + 1}H\x1b[?25h` : ''));
    };
    const soon = () => {
        timer ||= setTimeout(draw, 12);
      },
      key = (text, k) => panel.press(text, k || {}),
      leave = () => output.write(`\x1b[?2004l\x1b[0m\x1b[?25h\x1b[?1049l${process.platform === 'win32' ? '' : '\x1b]2;\x07'}`); // on Windows the shell gives the tab its name back
    const end = (value) => {
      clearTimeout(timer);
      timer = 1;
      input.off('keypress', key);
      output.off('resize', soon);
      process.off('exit', leave);
      input.setRawMode?.(false);
      input.pause();
      leave();
      done(value);
    };
    const { start } = panel.can;
    Object.assign(panel, { changed: soon, can: { ...panel.can, close: () => end(null), ...(start ? { start: (p) => end(start(p)) } : {}) } });
    readline.emitKeypressEvents(input, { escapeCodeTimeout: 50 });
    input.setRawMode?.(true);
    input.resume();
    input.on('keypress', key);
    output.on('resize', soon);
    process.on('exit', leave);
    output.write('\x1b[?1049h\x1b[?2004h');
    draw(); // what is pasted comes in one piece, so a line break in it is no Enter
  });
}
