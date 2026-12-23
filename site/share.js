// The three computers on top of the page: what two people and their server have after each step, from site/server.js. It goes on by
// itself until somebody takes over: a click on a step, ← → or 1 to 9. And what the demo below needs as well: a page of the panel.
const pathIn = (p) => (System.name === 'windows' ? p.replaceAll('/', '\\') : p); // as in the app
// what is in a frame, as the app writes it (lib/frame/beside.mjs)
function sheet(blocks) {
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = String(text).replace(/[↩↗✳]/g, '$&\uFE0E'); if (cls) e.className = cls; return e; };
  const all = el('div', '', 'sheet');
  for (const b of blocks) {
    const s = el('section', '', [b.kind, b.ink].filter(Boolean).join(' ')), ul = el('ul'); if (b.title) s.append(el('h2', System.keys(b.title)));
    for (const i of b.items || []) { const li = el('li', `${i.what} ${pathIn(i.name)}`, i.state); if (i.note) li.append(el('small', ` ${pathIn(i.note)}`)); if (i.fix) li.append(el('br'), el('small', i.fix)); ul.append(li); }
    if (b.list) ul.append(...b.lines.map((l) => el('li', System.keys(l))));
    s.append(...(ul.children.length ? [ul] : b.lines.map((l) => el('p', System.keys(l))))); all.append(s);
  }
  return all;
}
{
  const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)], LASTS = 6000; // ms for each step
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
  const still = matchMedia('(prefers-reduced-motion: reduce)'), first = $('.first'), hold = $('#hold'), what = $('#what'), had = { ben: new Set(), ada: new Set(), disk: new Set() };
  let at = 0, later, runs = !still.matches, seen = true;
  const fresh = (of, list) => { const was = new Set(had[of]); had[of] = new Set(list.map((x) => x.id)); return (x) => was.size > 0 && !was.has(x.id); };

  function computer(who, s) {
    const box = $(`#${who} .in`), hint = $(`#${who} .hint`), ask = $(`#${who} .q`), of = s[who];
    ask.textContent = of.q || (of.compare ? 'why two results?' : of.asks || 'Who? Or paste an invitation'); ask.classList.toggle('typed', !!(of.q || of.compare));
    if (of.compare) { hint.replaceChildren(el('kbd', 'esc'), ' back to the list'); box.replaceChildren(sheet(COMPARED['ada mine'].page)); box.scrollTop = 0; return; }
    const isNew = fresh(who, of.rows), ul = el('ul');
    ul.append(...of.rows.map((r, i) => {
      const li = el('li', '', [i === of.on && 'on', isNew(r) && 'new'].filter(Boolean).join(' ')), top = el('p');
      top.append(el('b', r.title), el('span', r.folder)); li.append(el('i', String(i + 1)), top, el('em', r.when, r.when === 'on' ? 'good' : ''), el('small', pathIn(r.now))); return li;
    }));
    box.replaceChildren(ul); const now = ul.children[of.on]; box.scrollTop = Math.max(0, now.offsetTop + now.offsetHeight * 1.6 - box.clientHeight);
    const does = of.rows[of.on].does; hint.replaceChildren(...(does ? [el('kbd', System.keys('↩').replace('↩', '↩\uFE0E')), ` ${does}`] : [el('kbd', '← →'), ' switch list']));
  }
  function server(s) {
    const list = [...(s.through ? [{ ...s.through, id: `through ${at}`, cls: 'through' }] : []), ...s.disk], isNew = fresh('disk', list);
    $('#disk').replaceChildren(...list.map((d) => { const li = el('li', '', [d.cls, isNew(d) && 'new'].filter(Boolean).join(' ')); li.append(el('b', d.what), el('small', d.note)); if (d.locked) li.append(el('code', d.locked)); return li; }));
    $('#server').classList.toggle('quiet', !!s.quiet); $('#kept').textContent = s.quiet ? 'Nothing goes through it now.' : 'All that is on its disk.';
  }
  function draw(n = at) {
    at = (n + SHARED.length) % SHARED.length; const s = SHARED[at];
    computer('ben', s); computer('ada', s); server(s); what.textContent = s.says;
    $$('#steps button').forEach((b, i) => { b.toggleAttribute('aria-current', i === at); b.classList.toggle('full', !runs); if (i === at && b.parentElement.scrollWidth > b.parentElement.clientWidth) b.parentElement.scrollTo({ left: b.offsetLeft - b.parentElement.offsetLeft - 16, behavior: 'smooth' }); });
    first.classList.toggle('runs', runs && seen); hold.textContent = runs ? 'Pause' : 'Play';
    clearTimeout(later); if (runs && seen) later = setTimeout(() => draw(at + 1), LASTS);
  }
  const take = (n) => { runs = false; draw(n); };
  $('#steps').append(...SHARED.map((s, i) => { const b = el('button'); b.type = 'button'; b.append(el('kbd', String(i + 1)), s.name); b.onclick = () => take(i); return b; }));
  hold.onclick = () => { runs = !runs; draw(runs ? at + 1 : at); };
  addEventListener('keydown', (e) => {
    if (!seen || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    const side = { ArrowRight: 1, ArrowLeft: -1 }[e.key], n = +e.key;
    if (side) { e.preventDefault(); take(at + side); } else if (n >= 1 && n <= SHARED.length) take(n - 1);
  });
  new IntersectionObserver(([x]) => { const now = x.isIntersecting; if (now === seen) return; seen = now; draw(); }, { rootMargin: '-45% 0px' }).observe(first);
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearTimeout(later); else draw(); });
  System.onchange(() => draw()); addEventListener('DOMContentLoaded', () => draw()); document.documentElement.style.setProperty('--lasts', `${LASTS}ms`);
}
