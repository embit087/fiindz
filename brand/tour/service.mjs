// Stands in for `fiindz tty --serve` while recording: the same messages, with the sample data of the site.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
const { TABS, LISTS, MADE, COMPARED, SHARING, opened, tab, by, rank } = new Function(['frames', 'server', 'data'].map((f) => readFileSync(new URL(`../../site/${f}.js`, import.meta.url), 'utf8')).join('\n') + '\nreturn { TABS, LISTS, MADE, COMPARED, SHARING, opened, tab, by, rank };')();
const at = (file) => `${process.env.TOUR_DIR}/${file}`, pages = LISTS.artifacts.rows.map((r) => r.title);
if (existsSync(at('made'))) { // after the session that started from three picks
  TABS.push({ ...tab(MADE.title, '~/code/shop', '1m ago', 'It runs at localhost:3000/exports. 12 tests pass.', 'export page for accountants|invoices'), did: [''] });
  LISTS.artifacts.rows.unshift(by(MADE.title, tab(MADE.title, '', 'now', MADE.about, MADE.words)));
}
if (existsSync(at('in'))) TABS.unshift(opened(LISTS.frames.rows[0])); // after going into the frame of ada
const say = (m) => console.log(JSON.stringify(m)), front = TABS.find((t) => t.title === readFileSync(at('front'), 'utf8'));
const id = (mode, r) => `${mode}-${LISTS[mode].rows.indexOf(r)}`, gone = new Set(), groups = {};
const row = (mode, q) => ({ r, s }, n) => ({ id: id(mode, r), title: r.title, folder: r.folder, used: r.when.replace('working ', ''), now: r.now, here: r === front, top: !!q && s > 0 && n < 5, fits: s >= 0.9, live: r.when.startsWith(':') || (mode === 'inbox' && /^new /.test(r.now)), ...(mode === 'inbox' && { kind: 'letter', does: r.does }), open: false, session: !!r.did.length, match: null, from: r.from && { title: r.from, open: TABS.some((t) => t.title === r.from) } });
const title = (x) => LISTS.artifacts.rows[+x.split('-')[1]].title, groupRow = ([name, ids]) => ({ id: `group:${name}`, title: name, folder: '', used: 'now', now: `${ids.length} artifacts · ${ids.map(title).join(' · ')}`, here: false, top: false, fits: false, group: true, open: false, session: false, match: null });
const NOTE = { past: 'past sessions', code: 'codebases', groups: 'groups', server: 'people and what is shared', inbox: 'conversations, 1 new', artifacts: 'artifacts' };
// the frames: their rows, what stands beside them, and above them the way back while one is in the frame of somebody else
const frame = (r, n) => ({ ...row('frames', '')({ r, s: 0 }, n), used: r.when, here: false, kind: 'frame', mine: r.kind === 'mine' }), one = (x) => LISTS.frames.rows[+x.split('-')[1]];
const away = existsSync(at('away')) && TABS.find((t) => t.title === readFileSync(at('away'), 'utf8')), back = away && { id: 'back', title: `Back to “${away.title}”`, folder: away.folder, used: '1m', now: 'where you were before you went into a frame', here: false, top: false, fits: false, open: false, session: false, match: null, kind: 'back' };
const sharing = { id: SHARING.id, title: SHARING.title, folder: '', used: '', now: SHARING.now, here: false, top: false, fits: false, open: false, session: false, match: null, kind: SHARING.kind, list: 'server', does: SHARING.does };
const beside = (id, page, rev, more) => say({ type: 'page', page: id, state: 'ready', dir: at(`pages/${page}`), rev, ...more });
const fresh = () => say({ type: 'news', count: existsSync(at('looked')) ? 0 : 1, inbox: existsSync(at('read')) ? 0 : 1 }); // what nobody has looked at yet
function rows(query, q, mode, group) {
  q = q.trim();
  if (mode === 'frames') { writeFileSync(at('looked'), ''); fresh(); const all = LISTS.frames.rows.filter((r) => !gone.has(id(mode, r))); return say({ type: 'rows', id: query, final: true, ranked: false, note: `${all.length} frames`, rows: [...(back ? [back] : []), sharing, ...all.map(frame)] }); }
  if (mode === 'inbox') { writeFileSync(at('read'), ''); fresh(); }
  const all = LISTS[mode].rows.filter((r) => !gone.has(id(mode, r)) && (!group || groups[group].includes(id(mode, r)))), list = rank(all.filter((r) => q || r !== front), q), hits = list.filter((x) => x.s > 0).length;
  say({ type: 'rows', id: query, final: true, ranked: false, traced: true, count: mode === 'tabs' && !q ? TABS.length : undefined, note: q ? `${hits} of ${all.length} match` : group ? `${all.length} artifacts in “${group}”` : NOTE[mode] && `${all.length} ${NOTE[mode]}`, rows: [...(mode === 'artifacts' && !group ? Object.entries(groups).filter(([n]) => n.startsWith(q)).map(groupRow) : []), ...list.map(row(mode, q))] });
}
rows(0, '', 'tabs');
fresh();
const busy = TABS.filter((t) => t.when.startsWith('working'));
say({ type: 'working', tabs: Object.fromEntries(busy.map((t) => [id('tabs', t), t.when.replace('working ', '')])), total: busy.length, outside: 0 });
for await (const line of createInterface({ input: process.stdin })) {
  const m = JSON.parse(line);
  if (m.preview?.startsWith('group:')) say({ type: 'page', page: m.preview, state: 'group', note: groups[m.preview.slice(6)].map(title).join('\n') });
  else if (m.compare) { const c = COMPARED[m.compare.map((x) => one(x).id).join(' ')]; beside(m.beside, m.compare.map((x) => one(x).id).join(' '), 2, { title: c.title, note: 'two frames' }); }
  else if (m.preview === 'back' || m.preview === sharing.id) beside(m.preview, m.preview, 1, { note: '' });
  else if (m.preview?.startsWith('server-')) beside(m.preview, LISTS.server.rows[+m.preview.split('-')[1]].id, 1, { note: '' });
  else if (m.preview?.startsWith('inbox-')) { const r = LISTS.inbox.rows[+m.preview.split('-')[1]]; beside(m.preview, r.id, 1, { note: r.note }); }
  else if (m.preview?.startsWith('frames-')) beside(m.preview, one(m.preview).id, 1, { note: one(m.preview).note });
  else if (m.preview) say({ type: 'page', page: m.preview, state: 'ready', dir: at(`pages/${LISTS.artifacts.rows[+m.preview.split('-')[1]].title}`), rev: 1, note: '' });
  else if (m.remove) { m.remove.forEach((x) => gone.add(x)); say({ type: 'removed', ids: m.remove, note: `${m.remove.length} sessions moved to the Trash` }); }
  else if (m.group) { groups[m.name] = m.group; say({ type: 'grouped', group: m.name }); }
  else if (m.go || m.split || m.start || m.share) { say({ type: 'went' }); process.exit(0); }
  else if ('q' in m) rows(m.id, m.q, m.mode, m.in);
}
