// The search of the manual (⌘K), the keys for the reader's system, and on a phone the list of pages starts closed.
{
  // The text has the keys of a Mac. Not in code blocks, and not in what is about one system only.
  const texts = [], walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, (n) => (n.parentElement.closest('pre, script, [data-as-it-is], [data-system-is]') || /^[^.]*, on (a Mac|Windows)\./.test(n.parentElement.closest('li')?.textContent) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT));
  while (walk.nextNode()) if (/[⌘⌥↩⇥]|Option\+F|\besc\b|the Trash/.test(walk.currentNode.data)) texts.push([walk.currentNode, walk.currentNode.data]);
  const write = () => texts.forEach(([node, text]) => { node.data = System.keys(text); }); write(); System.onchange(write);
  const find = document.getElementById('find'), hits = document.getElementById('hits'), toc = document.querySelector('.toc'); let at = 0, list = [];
  if (matchMedia('(max-width: 800px)').matches) toc.open = false;
  const bold = (text, words) => { const f = document.createDocumentFragment(), low = text.toLowerCase(); for (let i = 0; i < text.length;) { const next = words.map((w) => ({ w, n: low.indexOf(w, i) })).filter((x) => x.n >= 0).sort((a, b) => a.n - b.n || b.w.length - a.w.length)[0]; if (!next) { f.append(text.slice(i)); break; } f.append(text.slice(i, next.n)); const m = document.createElement('mark'); m.textContent = text.slice(next.n, next.n + next.w.length); f.append(m); i = next.n + next.w.length; } return f; };
  const go = (n) => { at = (n + list.length) % list.length; list.forEach((a, i) => a.classList.toggle('on', i === at)); list[at]?.scrollIntoView({ block: 'nearest' }); };
  function search() {
    const words = find.value.toLowerCase().split(/\s+/).filter(Boolean); toc.hidden = !!words.length; hits.hidden = !words.length; if (!words.length) return;
    const found = INDEX.map((e) => ({ ...e, t: System.keys(e.t), x: System.keys(e.x) })).map((e) => { const t = e.t.toLowerCase(), all = `${t} ${e.g.toLowerCase()} ${e.x.toLowerCase()}`; return { e, s: words.every((w) => all.includes(w)) ? words.reduce((s, w) => s + (t.includes(w) ? 5 : 0) + (t.startsWith(w) ? 3 : 0) + 1, 0) : 0 }; }).filter((x) => x.s).sort((a, b) => b.s - a.s).slice(0, 12);
    list = found.map(({ e }) => { const a = document.createElement('a'), small = document.createElement('small'), where = Math.max(0, e.x.toLowerCase().indexOf(words[0]) - 40); a.href = e.u; a.append(bold(e.t, words)); small.append(`${e.g} · `, bold(`${where ? '…' : ''}${e.x.slice(where, where + 130)}`, words)); a.append(small); a.onclick = () => { find.value = ''; search(); }; return a; });
    if (list.length) { hits.replaceChildren(...list); go(0); } else { const p = document.createElement('p'); p.textContent = 'Nothing found. Try one word.'; hits.replaceChildren(p); }
  }
  find.oninput = search;
  find.onkeydown = (e) => { if (e.isComposing) return; if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (list.length) go(at + (e.key === 'ArrowDown' ? 1 : -1)); } else if (e.key === 'Enter') { e.preventDefault(); if (!hits.hidden) list[at]?.click(); } else if (e.key === 'Escape') { if (find.value) { find.value = ''; search(); } else find.blur(); } };
  addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); find.focus(); find.select(); } });
}
