{
  const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  const ORDER = Object.keys(LISTS);

  const q = $('#q'), box = $('#rows'), panel = $('#panel'), page = $('#page'), strip = $('#strip'), body = $('#body'), web = $('#web'), again = $('#again'), stage = $('#stage');
  let mode = 'artifacts', rows = [], at = 0, marked = new Set(), asked = new Set(), gone = new Set(), tabs = [...TABS], here = TABS[2];

  // ── the panel
  function search() {
    const asks = !!q.value.trim();
    rows = rank(LISTS[mode].rows.filter((r) => !gone.has(r) && (asks || mode !== 'tabs' || r !== here)), q.value); // the tab you are in only shows up in a search
    at = 0; draw();
  }
  // what ↩ would do to the red rows, in the panel's own words
  const busy = (r) => /^working/.test(r.when);
  const VERB = { tabs: ['close', 'tab'], past: ['delete', 'session'], artifacts: ['delete', 'artifact'] };
  const verb = () => { const [does, what] = VERB[mode], one = asked.size === 1; return `${does} ${one ? `“${[...asked][0].title}”` : `${asked.size} ${what}s`}${mode === 'artifacts' ? ' for good' : ''}`; };
  const means = () => { const one = asked.size === 1; return mode === 'past' ? (one ? 'it goes to the Trash' : 'they go to the Trash') : mode === 'artifacts' ? (one ? 'its link stops working' : 'their links stop working') : [...asked].some(busy) ? 'Claude is still working there' : `Past sessions can continue ${one ? 'it' : 'the Claude ones'}`; };
  function draw() {
    const list = LISTS[mode], hits = rows.filter((x) => x.s).length;
    panel.dataset.mode = mode; q.placeholder = list.ask;
    box.replaceChildren(...rows.map(({ r, s }, n) => {
      const li = el('li', '', `${hits && !s ? 'dim' : hits && n < 5 ? 'top' : ''}${marked.has(r) ? ' marked' : ''}${asked.has(r) ? ' asked' : ''}`), top = el('p');
      li.id = `row-${n}`; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', n === at);
      top.append(el('b', r.title), el('span', mode === 'tabs' && r === here ? 'this tab' : r.folder)); li.append(el('i', marked.has(r) ? '✓' : String(n + 1)), top, el('em', r.when, busy(r) ? 'good' : ''), el('small', r.now));
      li.onclick = () => { stop(); at = n; asked.size ? remove() : mode === 'artifacts' ? draw() : go(); };
      li.ondblclick = () => go();
      return li;
    }));
    q.setAttribute('aria-activedescendant', `row-${at}`);
    const now = box.children[at]; box.scrollTop = Math.max(0, now.offsetTop + now.offsetHeight - box.clientHeight + 4);
    $$('#modes button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === mode));
    const hints = asked.size ? [['↩', verb()], ['⌘⌫', 'select more'], ['esc', 'keep']] : marked.size ? [['⌘↩', `group ${marked.size} as “${q.value.trim()}”`]] : [...list.hints.filter(([k]) => k !== '⌘↩' || q.value.trim()), ['← →', 'switch list'], ...(VERB[mode] ? [['⌘⌫', VERB[mode][0]]] : []), ['esc', q.value ? 'clear' : 'close']];
    $('#hints').replaceChildren(...hints.map(([k, text]) => { const s = el('span'); s.append(el('kbd', k), ` ${text}`); return s; }));
    const tabsOpen = TABS.filter((t) => !gone.has(t)), count = q.value.trim() ? `${hits} of ${rows.length} match` : mode === 'tabs' ? `${tabsOpen.length} tabs open` : `${rows.length} ${list.name.toLowerCase()}`;
    const note = [mode === 'tabs' ? `${tabsOpen.filter(busy).length} working` : '', count];
    $('#note').replaceChildren(...(asked.size ? [el('span', means(), 'bad')] : [el('span', note[0], 'good'), ` ${note[1]}`]));
    if (mode === 'artifacts') { show(page, rows[at].r); $('#title').textContent = rows[at].r.title; }
  }
  function show(into, r) { const p = PAGES[r.title]; if (into.dataset.title === r.title) return; into.dataset.title = r.title; into.style.background = p.bg; into.innerHTML = p.svg; into.scrollTop = 0; }
  function pick(name) { if (name !== mode) { marked.clear(); asked.clear(); } mode = name; search(); const b = $(`#modes [data-mode=${name}]`), m = $('#modes'); m.scrollLeft = b.offsetLeft - m.offsetLeft - 40; }
  $('#modes').append(...ORDER.map((n) => { const b = el('button', LISTS[n].name); b.type = 'button'; b.dataset.mode = n; b.onclick = () => { stop(); pick(n); }; return b; }));

  // ── the Terminal window behind it
  function terminal() {
    strip.replaceChildren(...tabs.map((t) => el('span', t.title, t === here ? 'on' : '')));
    const t = here, p = (text, cls) => el('p', text, cls);
    if (t.empty) return body.replaceChildren(p(`${t.folder} $ `, 'you caret'));
    body.replaceChildren(...(t.resumed ? [p(`${t.folder} $ claude --resume 7c1e0b52`, 'you')] : []), p(`> ${t.about.split('|')[0]}`, 'you'), ...t.did.map((d) => p(d, 'did')), ...(t.now ? [p(t.now)] : []), p('> ', 'you caret'));
  }
  const isOpen = () => !panel.hidden;
  function close(note) { panel.hidden = true; again.hidden = false; stage.classList.add('bare'); if (note) body.setAttribute('aria-label', note); }
  function open(name = 'tabs', focus) {
    panel.hidden = false; again.hidden = true; web.hidden = true; stage.classList.remove('bare'); marked.clear(); asked.clear(); tabs = TABS.filter((t) => !gone.has(t)); if (!tabs.includes(here)) here = tabs[Math.min(2, tabs.length - 1)];
    terminal(); q.value = ''; mode = name; pick(name); if (focus) q.focus({ preventScroll: true });
  }
  function remove() { // ⌘⌫ picks rows, ↩ does it, esc keeps them
    if (!VERB[mode] || !rows.length) return;
    const r = rows[at].r; asked.has(r) ? asked.delete(r) : asked.add(r); draw();
  }
  function go() {
    if (asked.size) {
      if (rows.length - asked.size < 1) { asked.clear(); return draw(); } // the demo keeps one
      asked.forEach((r) => gone.add(r)); asked.clear(); tabs = TABS.filter((t) => !gone.has(t)); if (!tabs.includes(here)) here = tabs[0]; terminal(); return search();
    }
    const r = rows[at].r;
    if (mode === 'tabs') here = r;
    if (mode === 'past') { here = { ...r, resumed: true }; tabs = [...tabs, here]; }
    if (mode === 'code') { here = { ...r, title: r.folder.split('/').pop(), empty: true }; tabs = [...tabs, here]; }
    if (mode === 'groups') { tabs = r.of.map((i) => TABS[i]).filter((t) => !gone.has(t)); if (!tabs.length) tabs = [TABS[r.of[0]]]; here = tabs[0]; }
    terminal();
    if (mode === 'artifacts') { web.hidden = false; show(web, r); strip.replaceChildren(el('span', `${r.title}, in your browser`, 'on')); }
    close(`${r.title}`);
  }
  function gather() {
    const name = q.value.trim(); if (mode !== 'tabs' || !name) return;
    if (!marked.size) { rows.filter((x) => x.s >= 0.9).forEach((x) => marked.add(x.r)); return draw(); }
    const of = [...marked].map((t) => TABS.indexOf(t)), g = LISTS.groups.rows;
    if (!g.some((x) => x.title === name)) g.unshift({ ...tab(name, '', 'now', [...marked].map((t) => t.title).join(', '), ''), of });
    tabs = of.map((i) => TABS[i]); here = tabs[0]; terminal(); close(name);
  }

  // ── keys, as in the real panel where a browser allows it
  const press = (step) => $$('[data-step]').forEach((b) => b.toggleAttribute('aria-current', b.dataset.step === step));
  q.oninput = () => { stop(); press('type'); marked.clear(); search(); };
  panel.onsubmit = (e) => { e.preventDefault(); stop(); press('go'); go(); if (panel.hidden) again.focus({ preventScroll: true }); };
  q.onkeydown = (e) => {
    if (e.isComposing) return;
    const { key } = e, down = { ArrowDown: 1, ArrowUp: -1 }[key], side = { ArrowRight: 1, ArrowLeft: -1 }[key], cmd = e.metaKey || e.ctrlKey;
    const does = (step, f) => { e.preventDefault(); stop(); press(step); f(); };
    if (cmd && key === 'Enter') return does('gather', () => { gather(); if (panel.hidden) again.focus({ preventScroll: true }); });
    if (cmd && key === 'Backspace') return does('remove', remove);
    if (cmd && down && mode === 'artifacts') return does('choose', () => page.scrollBy({ top: down * 0.8 * page.clientHeight, behavior: still.matches ? 'auto' : 'smooth' }));
    if (e.altKey || cmd || e.shiftKey) return;
    if (down) does('choose', () => { at = (at + down + rows.length) % rows.length; draw(); });
    else if (side) does('lists', () => pick(ORDER[(ORDER.indexOf(mode) + side + ORDER.length) % ORDER.length]));
    else if (key === 'Escape') does('', () => {
      if (asked.size) asked.clear(); else if (marked.size) marked.clear(); else if (q.value) { q.value = ''; return search(); } else { close(); return again.focus({ preventScroll: true }); }
      draw();
    });
  };
  again.onclick = () => { stop(); press('open'); open('tabs', true); };

  // ── watching or driving. The recording plays; any key, or a click in the window, hands the panel over.
  const tour = $('#tour'), live = $('#live'), pause = $('#pause'), say = $('#say'), phone = matchMedia('(max-width: 760px)'), TAKE = matchMedia('(hover: none)').matches ? 'Tap the window to take over.' : 'Press any key to take over.', LIST_OF = { lists: 'artifacts', choose: 'artifacts', remove: 'past' };
  let run = 0, recorded = !phone.matches, driving = !recorded;
  const stop = () => { run++; press(''); if (!recorded) { pause.textContent = 'Play'; say.textContent = 'The keys work here as in the app.'; } };
  const part = () => CHAPTERS.findLastIndex(([, start]) => tour.currentTime >= start - 0.02);
  let wanted; // the step asked for before the recording was there
  function watch(from) {
    driving = false; live.inert = true; tour.hidden = false;
    wanted = from; if (!tour.src) return;
    if (from) tour.currentTime = CHAPTERS.find(([name]) => name === from)[1];
    tour.play().catch(() => {}); say.textContent = TAKE;
  }
  function drive(list = 'tabs') { driving = true; live.inert = false; tour.pause(); tour.hidden = true; press(''); open(list, true); pause.textContent = 'Watch'; say.textContent = 'The keys work here as in the app.'; }
  tour.onplay = () => { pause.textContent = 'Pause'; tick(); };
  tour.onpause = () => { if (!driving) pause.textContent = 'Play'; };
  tour.onclick = () => drive(LIST_OF[CHAPTERS[part()]?.[0]]);
  tour.onerror = () => { if (recorded) { recorded = false; driving = true; live.inert = false; tour.hidden = true; play(); } };
  function tick() {
    if (driving) return;
    const n = part(), [name, start] = CHAPTERS[n] ?? CHAPTERS[0], end = CHAPTERS[n + 1]?.[1] ?? tour.duration;
    press(name); $(`[data-step=${name}]`).style.setProperty('--done', Math.min(1, (tour.currentTime - start) / (end - start) || 0));
    if (!tour.paused) requestAnimationFrame(tick);
  }
  pause.onclick = () => { if (!recorded) return pause.textContent === 'Pause' ? stop() : play(); driving ? watch() : tour.paused ? tour.play() : tour.pause(); };
  addEventListener('keydown', (e) => {
    const { key, target } = e, cmd = e.metaKey || e.ctrlKey, control = target.closest?.('a, button');
    if (e.altKey && !cmd && e.code === 'KeyF') { e.preventDefault(); stop(); driving ? open('tabs', true) : drive(); return press('open'); }
    if (driving || e.isComposing || e.altKey) return;
    if (key === ' ' && !control) { e.preventDefault(); return tour.paused ? tour.play() : tour.pause(); }
    const typed = key.length === 1 && key !== ' ' && !cmd, steers = /^Arrow/.test(key) || (key === 'Enter' && (cmd || !control)) || (key === 'Backspace' && cmd);
    if (!typed && !steers) return;
    drive(typed ? 'tabs' : LIST_OF[CHAPTERS[part()]?.[0]]); // a typed letter lands in the search box, which has the keyboard from here on
    if (key === 'Enter' && !cmd) { e.preventDefault(); panel.requestSubmit(); } else if (steers) q.onkeydown(e);
  });

  // ── without the recording (a phone, or it did not load) the same steps play in the live panel
  const STEPS = {
    async open(wait) { close(); await wait(700); open(); },
    async type(wait, type) { open(); await type('payments fail twice'); },
    async lists(wait, type) { open(); await type('checkout'); await wait(700); pick('past'); await wait(900); pick('tabs'); await wait(500); pick('artifacts'); },
    async choose(wait) { open('artifacts'); for (let i = 1; i < 4; i++) { await wait(900); at = i; draw(); } },
    async go(wait, type) { open(); await type('payments fail twice'); await wait(700); go(); },
    async gather(wait, type) { open(); await type('checkout'); await wait(600); gather(); await wait(1300); gather(); },
    async remove(wait) { open('past'); await wait(600); at = 1; draw(); await wait(500); remove(); await wait(800); at = 3; draw(); await wait(400); remove(); await wait(1300); go(); },
  };
  async function play(from) {
    stop(); const mine = run, names = Object.keys(STEPS);
    pause.textContent = 'Pause'; say.textContent = TAKE;
    const wait = (ms) => new Promise((ok, no) => setTimeout(() => (mine === run ? ok() : no(stop)), ms));
    const type = async (text) => { for (let i = 1; i <= text.length; i++) { await wait(60); q.value = text.slice(0, i); search(); } };
    try {
      for (let i = Math.max(0, names.indexOf(from)); ; i = (i + 1) % names.length) {
        const b = $(`[data-step=${names[i]}]`), row = b.parentElement; gone.clear(); press(names[i]); b.style.setProperty('--done', 1); row.scrollTo({ left: b.offsetLeft - row.offsetLeft - 16, behavior: 'smooth' });
        await STEPS[names[i]](wait, type); await wait(1700);
      }
    } catch (e) { if (e !== stop) throw e; }
  }
  panel.addEventListener('pointerdown', () => { if (!recorded) stop(); });
  $$('[data-step]').forEach((b) => (b.onclick = () => (recorded ? watch(b.dataset.step) : play(b.dataset.step))));

  $('#copy').onclick = async ({ target: b }) => {
    const code = b.previousElementSibling;
    try { await navigator.clipboard.writeText(code.textContent); b.textContent = 'Copied'; }
    catch { getSelection().selectAllChildren(code); b.textContent = 'Press ⌘C'; }
    setTimeout(() => (b.textContent = 'Copy'), 1800);
  };

  open('artifacts');
  if (recorded) {
    live.inert = true; tour.hidden = false; say.textContent = TAKE; pause.textContent = 'Play';
    // loaded whole: a host that cannot send a part of a file could not jump to a step, and Safari would not play it at all
    const ready = fetch('tour.mp4').then((r) => (r.ok ? r.blob() : Promise.reject())).then((b) => URL.createObjectURL(b)).catch(() => 'tour.mp4').then((src) => { tour.src = src; });
    if (!still.matches) ready.then(() => { if (!driving && tour.paused) watch(wanted); });
  }
  else if (!still.matches) play(); else stop();
}
