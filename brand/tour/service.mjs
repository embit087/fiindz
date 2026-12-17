// Stands in for `fiindz tty --serve` while recording: the same messages, with the sample data of the site.
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
const { TABS, LISTS, rank } = new Function(readFileSync(new URL('../../site/data.js', import.meta.url), 'utf8') + '\nreturn { TABS, LISTS, rank };')();
const say = (m) => console.log(JSON.stringify(m)), front = TABS.find((t) => t.title === readFileSync(process.env.TOUR_DIR + '/front', 'utf8'));
const id = (mode, r) => `${mode}-${LISTS[mode].rows.indexOf(r)}`, gone = new Set();
const row = (mode, q, hits) => ({ r, s }, n) => ({ id: id(mode, r), title: r.title, folder: r.folder, used: r.when.replace('working ', ''), now: r.now, here: r === front, top: !!q && s > 0 && n < 5, fits: s >= 0.9, live: r.when.startsWith(':'), open: false, session: !!r.did.length, match: null });
const NOTE = { past: 'past sessions', code: 'codebases', groups: 'groups', artifacts: 'artifacts' };
function rows(query, q, mode) {
  q = q.trim();
  const all = LISTS[mode].rows.filter((r) => !gone.has(id(mode, r))), list = rank(all.filter((r) => q || r !== front), q), hits = list.filter((x) => x.s > 0).length;
  say({ type: 'rows', id: query, final: true, ranked: false, count: mode === 'tabs' && !q ? TABS.length : undefined, note: q ? `${hits} of ${all.length} match` : NOTE[mode] && `${all.length} ${NOTE[mode]}`, rows: list.map(row(mode, q)) });
}
rows(0, '', 'tabs');
const busy = TABS.filter((t) => t.when.startsWith('working'));
say({ type: 'working', tabs: Object.fromEntries(busy.map((t) => [id('tabs', t), t.when.replace('working ', '')])), total: busy.length, outside: 0 });
for await (const line of createInterface({ input: process.stdin })) {
  const m = JSON.parse(line);
  if (m.preview) { const r = LISTS.artifacts.rows[+m.preview.split('-')[1]]; say({ type: 'page', page: m.preview, state: 'ready', dir: `${process.env.TOUR_DIR}/pages/${LISTS.artifacts.rows.indexOf(r)}`, rev: 1, note: '' }); }
  else if (m.remove) { m.remove.forEach((x) => gone.add(x)); say({ type: 'removed', ids: m.remove, note: `${m.remove.length} sessions moved to the Trash` }); }
  else if (m.go || m.split) { say({ type: 'went' }); process.exit(0); }
  else if ('q' in m) rows(m.id, m.q, m.mode);
}
