// What more than one page needs: a path as this system writes it, a page of the panel, and the commands that one click copies.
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
  const all = [...document.querySelectorAll('[data-run]')], label = () => all.forEach((b) => { b.textContent = `${SYSTEMS[System.name].run} ${b.dataset.run}`; });
  for (const b of all) b.onclick = async () => {
    const said = b.textContent; try { await navigator.clipboard.writeText(said); b.textContent = 'Copied'; setTimeout(() => { if (b.textContent === 'Copied') b.textContent = said; }, 1400); } catch { getSelection().selectAllChildren(b); }
  };
  System.onchange(label); label();
}
