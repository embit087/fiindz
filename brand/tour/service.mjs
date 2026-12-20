// Stands in for `fiindz tty --serve` while recording: the same messages, with the sample data of the site.
import { existsSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
const { TABS, LISTS, MADE, tab, by, rank } = new Function(readFileSync(new URL('../../site/data.js', import.meta.url), 'utf8') + '\nreturn { TABS, LISTS, MADE, tab, by, rank };')();
const at = (file) => `${process.env.TOUR_DIR}/${file}`, pages = LISTS.artifacts.rows.map((r) => r.title);
if (existsSync(at('made'))) { // after the session that started from three picks
  TABS.push({ ...tab(MADE.title, '~/code/shop', '1m ago', 'It runs at localhost:3000/exports. 12 tests pass.', 'export page for accountants|invoices'), did: [''] });
  LISTS.artifacts.rows.unshift(by(MADE.title, tab(MADE.title, '', 'now', MADE.about, MADE.words)));
}
const say = (m) => console.log(JSON.stringify(m)), front = TABS.find((t) => t.title === readFileSync(at('front'), 'utf8'));
const id = (mode, r) => `${mode}-${LISTS[mode].rows.indexOf(r)}`, gone = new Set(), groups = {};
const row = (mode, q) => ({ r, s }, n) => ({ id: id(mode, r), title: r.title, folder: r.folder, used: r.when.replace('working ', ''), now: r.now, here: r === front, top: !!q && s > 0 && n < 5, fits: s >= 0.9, live: r.when.startsWith(':'), open: false, session: !!r.did.length, match: null, from: r.from && { title: r.from, open: TABS.some((t) => t.title === r.from) } });
const title = (x) => LISTS.artifacts.rows[+x.split('-')[1]].title, groupRow = ([name, ids]) => ({ id: `group:${name}`, title: name, folder: '', used: 'now', now: `${ids.length} artifacts · ${ids.map(title).join(' · ')}`, here: false, top: false, fits: false, group: true, open: false, session: false, match: null });
const NOTE = { past: 'past sessions', code: 'codebases', groups: 'groups', artifacts: 'artifacts' };
function rows(query, q, mode, group) {
  q = q.trim();
  const all = LISTS[mode].rows.filter((r) => !gone.has(id(mode, r)) && (!group || groups[group].includes(id(mode, r)))), list = rank(all.filter((r) => q || r !== front), q), hits = list.filter((x) => x.s > 0).length;
  say({ type: 'rows', id: query, final: true, ranked: false, traced: true, count: mode === 'tabs' && !q ? TABS.length : undefined, note: q ? `${hits} of ${all.length} match` : group ? `${all.length} artifacts in “${group}”` : NOTE[mode] && `${all.length} ${NOTE[mode]}`, rows: [...(mode === 'artifacts' && !group ? Object.entries(groups).filter(([n]) => n.startsWith(q)).map(groupRow) : []), ...list.map(row(mode, q))] });
}
rows(0, '', 'tabs');
const busy = TABS.filter((t) => t.when.startsWith('working'));
say({ type: 'working', tabs: Object.fromEntries(busy.map((t) => [id('tabs', t), t.when.replace('working ', '')])), total: busy.length, outside: 0 });
for await (const line of createInterface({ input: process.stdin })) {
  const m = JSON.parse(line);
  if (m.preview?.startsWith('group:')) say({ type: 'page', page: m.preview, state: 'group', note: groups[m.preview.slice(6)].map(title).join('\n') });
  else if (m.preview) say({ type: 'page', page: m.preview, state: 'ready', dir: at(`pages/${LISTS.artifacts.rows[+m.preview.split('-')[1]].title}`), rev: 1, note: '' });
  else if (m.remove) { m.remove.forEach((x) => gone.add(x)); say({ type: 'removed', ids: m.remove, note: `${m.remove.length} sessions moved to the Trash` }); }
  else if (m.group) { groups[m.name] = m.group; say({ type: 'grouped', group: m.name }); }
  else if (m.go || m.split || m.start) { say({ type: 'went' }); process.exit(0); }
  else if ('q' in m) rows(m.id, m.q, m.mode, m.in);
}
