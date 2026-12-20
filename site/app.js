// The demo: a recording of the panel, and under it a working copy with made up tabs. Any key takes over.
{
  const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const keys = System.keys, path = (p) => (System.name === 'windows' ? p.replaceAll('/', '\\') : p); // in the demo as in the app
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = String(text).replace(/[↩↗✳]/g, '$&\uFE0E'); if (cls) e.className = cls; return e; };
  const still = matchMedia('(prefers-reduced-motion: reduce)'), ORDER = Object.keys(LISTS);
  const q = $('#q'), box = $('#rows'), panel = $('#panel'), page = $('#page'), strip = $('#strip'), body = $('#body'), web = $('#web'), again = $('#again'), madeBy = $('#maker'), stage = $('#stage'), chip = $('#chip'), float = $('#float');
  let mode = 'artifacts', rows = [], at = 0, here = TABS.find((t) => t.win === 2), marked = new Set(), asked = new Set(), gone = new Set();
  let scope = [];    // what a new session will start from: [{ r, mode }]
  let group = null;  // the group of artifacts on screen
  let only = null;   // a group of tabs in a window of its own: { title, tabs }
  const small = matchMedia('(max-width: 760px), (max-height: 480px)'); // the layout for a phone, as in style.css
  const artGroups = [], busy = (r) => /^working/.test(r.when), tabsOpen = () => TABS.filter((t) => !gone.has(t)), byTitle = (t) => TABS.find((x) => x.title === t);

  // ── the keys that were pressed, large, for a moment
  let fade;
  function strike(pressed, what, words) {
    const caps = words ? [el('kbd', pressed, 'words')] : keys(pressed).split(/[ +]/).map((k) => el('kbd', k));
    float.replaceChildren(...caps, el('span', what)); clearTimeout(fade); float.hidden = false;
    if (!words && !still.matches) caps.forEach((k, i) => k.animate([{ transform: 'translateY(-5px)' }, { transform: 'translateY(2px)', offset: 0.5 }, { transform: 'none' }], { duration: 200, delay: i * 70, fill: 'backwards' }));
    fade = setTimeout(() => { float.hidden = true; }, 1700);
  }

  // ── the panel
  function search() {
    const asks = !!q.value.trim(), all = mode === 'artifacts' ? (group ? LISTS.artifacts.rows.filter((r) => group.of.includes(r)) : LISTS.artifacts.rows) : LISTS[mode].rows;
    rows = rank(all.filter((r) => !gone.has(r) && (asks || mode !== 'tabs' || r !== here)), q.value); // the tab you are in only shows up in a search
    if (mode === 'artifacts' && !group) rows = [...rank(artGroups, q.value).filter((x) => x.s || !asks), ...rows];
    at = 0; draw();
  }
  // what ↩ would do to the red rows, in the panel's own words
  const VERB = { tabs: ['close', 'tab'], past: ['delete', 'session'], artifacts: ['delete', 'artifact'] };
  const verb = () => { const [does, what] = VERB[mode], one = asked.size === 1; return `${does} ${one ? `“${[...asked][0].title}”` : `${asked.size} ${what}s`}${mode === 'artifacts' ? ' for good' : ''}`; };
  const means = () => { const one = asked.size === 1; return mode === 'past' ? keys(one ? 'it goes to the Trash' : 'they go to the Trash') : mode === 'artifacts' ? (one ? 'its link stops working' : 'their links stop working') : [...asked].some(busy) ? 'Claude is still working there' : `Past sessions can continue ${one ? 'it' : 'the Claude ones'}`; };
  const inScope = () => [['artifact', scope.filter((x) => x.mode === 'artifacts' && !x.r.of)], ['codebase', scope.filter((x) => x.mode === 'code')], ['session', scope.filter((x) => x.mode === 'tabs' || x.mode === 'past')], ['group', scope.filter((x) => x.r.of)]].filter(([, l]) => l.length).map(([n, l]) => `${l.length} ${n}${l.length > 1 ? 's' : ''}`).join(', ');
  function hints() {
    const name = q.value.trim(), list = LISTS[mode], n = scope.length;
    if (n) return [['↩', `start Claude with ${n === 1 ? 'this' : `these ${n}`}`], ['⌘S', 'add or drop'], ['← →', 'switch list'], ['esc', name ? 'clear search' : 'drop all']];
    if (asked.size) return [['↩', verb()], ['⌘⌫', 'select more'], ['esc', 'keep']];
    if (marked.size) return [['⌘↩', `group ${marked.size} as “${name}”`], ['esc', 'clear']];
    if (mode === 'artifacts' && rows[at]?.r.of) return [['↩', 'show the group'], ['⌘S', 'start from'], ['← →', 'switch list'], ['esc', name ? 'clear' : 'close']];
    return [...list.hints.filter(([k]) => k !== '⌘↩' || name), ...(VERB[mode] ? [['⌘⌫', VERB[mode][0]]] : []), ['⌘S', 'start from'], ['← →', 'switch list'], ['esc', name ? 'clear' : group ? 'all artifacts' : 'close']];
  }
  function draw() {
    const list = LISTS[mode], hits = rows.filter((x) => x.s).length, name = q.value.trim();
    panel.dataset.mode = mode; q.placeholder = group ? 'Which one in this group?' : small.matches ? `${list.ask.split('?')[0]}?` : list.ask; chip.hidden = !group; chip.textContent = group?.title || '';
    box.replaceChildren(...rows.map(({ r, s }, n) => {
      const added = scope.some((x) => x.r === r), li = el('li', '', [hits && !s ? 'dim' : hits && n < 5 ? 'top' : '', marked.has(r) && 'marked', asked.has(r) && 'asked', added && 'picked', r.of && 'folder'].filter(Boolean).join(' ')), top = el('p');
      li.id = `row-${n}`; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', n === at);
      top.append(el('b', r.title), el('span', mode === 'tabs' && r === here ? 'this tab' : path(r.folder))); li.append(el('i', added ? '+' : marked.has(r) ? '✓' : String(n + 1)), top, el('em', r.when, busy(r) ? 'good' : ''), el('small', r.now));
      li.onclick = () => { stop(); at = n; scope.length ? pick() : asked.size ? remove() : mode === 'artifacts' ? draw() : go(); };
      li.ondblclick = () => go();
      return li;
    }));
    q.setAttribute('aria-activedescendant', `row-${at}`);
    const now = box.children[at]; if (now) box.scrollTop = Math.max(0, now.offsetTop + now.offsetHeight - box.clientHeight + 4);
    $$('#modes button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === mode));
    $('#hints').replaceChildren(...hints().map(([k, text]) => { const s = el('span'); s.append(el('kbd', keys(k)), ` ${text}`); return s; }));
    const working = mode === 'tabs' ? tabsOpen().filter(busy).length : 0, count = name ? `${hits} of ${rows.length} match` : mode === 'tabs' ? `${tabsOpen().length} tabs open` : group ? `${rows.length} artifacts in “${group.title}”` : `${rows.filter((x) => !x.r.of || mode === 'groups').length} ${list.name.toLowerCase()}`;
    $('#note').replaceChildren(...(scope.length ? [el('span', inScope(), 'pick')] : asked.size ? [el('span', means(), 'bad')] : [el('span', working ? `${working} working` : '', 'good'), ` ${count}`]));
    if (mode === 'artifacts' && rows[at]) { show(page, rows[at].r); $('#title').textContent = rows[at].r.title; }
    const m = maker(); madeBy.hidden = !m; if (m) madeBy.replaceChildren(el('kbd', keys('⌘R')), ` ${back()}`);
  }
  // the session that made the artifact on screen: an open tab, or a past session
  const maker = () => { const title = mode === 'artifacts' && rows[at]?.r.from, open = title && tabsOpen().find((t) => t.title === title), r = open || (title && LISTS.past.rows.find((x) => x.title === title && !gone.has(x))); return r ? { r, open: !!open } : null; };
  const back = () => { const m = maker(); return m && `${m.open ? 'go to' : 'continue'} “${m.r.title}”`; };
  function goBack() { // ⌘R
    const m = maker(); if (!m || scope.length) return;
    m.open ? (here = m.r) : newTab({ ...m.r, resumed: true }); terminal(); close();
  }
  function show(into, r) {
    const p = PAGES[r.title] || { bg: '#2b3038', svg: '' }; if (into.dataset.title === r.title && !r.of) return;
    into.dataset.title = r.title; into.style.background = p.bg; into.innerHTML = p.svg; into.scrollTop = 0;
    if (r.of) into.replaceChildren(...r.of.map((x) => el('p', x.title || x, 'member')));
  }
  function list(name) { if (name !== mode) { marked.clear(); asked.clear(); } mode = name; group = null; search(); const b = $(`#modes [data-mode=${name}]`), m = $('#modes'); m.scrollLeft = b.offsetLeft - m.offsetLeft - 40; }
  $('#modes').append(...ORDER.map((n) => { const b = el('button'); b.append(el('span', LISTS[n].name, 'long'), el('span', LISTS[n].short || LISTS[n].name, 'short')); b.setAttribute('aria-label', LISTS[n].name); b.type = 'button'; b.dataset.mode = n; b.onclick = () => { stop(); list(n); }; return b; }));

  // ── the Terminal window behind it
  function terminal() {
    const wins = [...new Set(tabsOpen().map((t) => t.win))].sort(), tabs = only ? only.tabs : tabsOpen().filter((t) => t.win === here.win), t = here, p = (text, cls) => el('p', text, cls);
    strip.replaceChildren(el('span', only ? `“${only.title}”` : `Window ${wins.indexOf(here.win) + 1} of ${wins.length}`, 'win'), ...tabs.map((x) => el('span', x.title, x === here ? 'on' : '')));
    body.classList.toggle('stream', !!t.picks);
    if (t.picks) { body.replaceChildren(...CLAUDE.at(t.ms, t.picks).map(([cls, text]) => p(text, cls))); body.scrollTop = body.scrollHeight; return; }
    const prompt = System.name === 'windows' ? `PS ${path(t.folder)}> ` : `${t.folder} $ `;
    if (t.empty) return body.replaceChildren(p(prompt, 'you caret'));
    body.replaceChildren(...(t.resumed ? [p(`${prompt}claude --resume 7c1e0b52`, 'you')] : []), p(`> ${t.about.split('|')[0]}`, 'you'), ...t.did.map((d) => p(d, 'did')), ...(t.now ? [p(t.now)] : []), p('> ', 'you caret'));
  }
  function close() { panel.hidden = true; again.hidden = false; stage.classList.add('bare'); }
  function open(name = 'tabs', focus) {
    panel.hidden = false; again.hidden = true; web.hidden = true; stage.classList.remove('bare'); marked.clear(); asked.clear(); scope = []; only = null;
    if (!tabsOpen().includes(here)) here = tabsOpen()[0];
    q.value = ''; mode = name; list(name); terminal(); if (focus) q.focus({ preventScroll: true });
  }
  const newTab = (t) => { here = { did: [], about: '', now: '', win: here.win, when: 'now', ...t }; TABS.unshift(here); };
  function pick() { // ⌘S, in any list
    const r = rows[at]?.r; if (!r || asked.size) return;
    const i = scope.findIndex((x) => x.r === r); i < 0 ? scope.push({ r, mode }) : scope.splice(i, 1); marked.clear(); draw();
  }
  function start() {
    const picks = scope.map((x) => x.r), code = scope.find((x) => x.mode === 'code'), old = TABS.findIndex((t) => t.picks); if (old >= 0) TABS.splice(old, 1);
    newTab({ title: MADE.title, folder: code?.r.folder || '~/code/shop', when: 'working 0m', now: 'Claude is building it.', about: 'export page for accountants', picks, ms: still.matches ? CLAUDE.long : 0 });
    const t = here, began = performance.now(); terminal(); close();
    const beat = () => {
      if (!TABS.includes(t)) return;
      t.ms = still.matches ? CLAUDE.long : performance.now() - began; if (here === t && web.hidden) terminal();
      if (t.ms < CLAUDE.long) return setTimeout(beat, 60);
      t.when = 'now'; t.now = 'It runs at localhost:3000/exports. 12 tests pass.';
      if (!LISTS.artifacts.rows.some((r) => r.title === MADE.title)) LISTS.artifacts.rows.unshift(by(MADE.title, tab(MADE.title, '', 'now', MADE.about, MADE.words)));
      if (here === t && panel.hidden) setTimeout(() => { if (here === t && panel.hidden) { web.hidden = false; show(web, MADE); strip.replaceChildren(el('span', 'localhost:3000/exports', 'on')); } }, 500);
    };
    beat();
  }
  function remove() { // ⌘⌫ picks rows, ↩ does it, esc keeps them
    const r = rows[at]?.r; if (!VERB[mode] || !r || r.of || scope.length) return;
    asked.has(r) ? asked.delete(r) : asked.add(r); draw();
  }
  function go() {
    if (scope.length) return start();
    if (asked.size) {
      if (rows.length - asked.size < 1) { asked.clear(); return draw(); } // the demo keeps one
      asked.forEach((r) => gone.add(r)); asked.clear(); if (gone.has(here)) here = tabsOpen()[0]; terminal(); return search();
    }
    const r = rows[at]?.r; if (!r) return;
    if (mode === 'artifacts' && r.of) { group = r; q.value = ''; return search(); }
    if (mode === 'tabs') here = r;
    if (mode === 'past') newTab({ ...r, resumed: true });
    if (mode === 'code') newTab({ ...r, title: r.folder.split('/').pop(), empty: true });
    if (mode === 'groups') { only = { title: r.title, tabs: r.of.map(byTitle).filter((t) => t && !gone.has(t)) }; here = only.tabs[0] || (only = null, here); }
    terminal();
    if (mode === 'artifacts') { web.hidden = false; show(web, r); strip.replaceChildren(el('span', `${r.title}, in your browser`, 'on')); }
    close();
  }
  function gather() { // ⌘↩ marks what matches, and once more makes the group
    const name = q.value.trim(); if (!['tabs', 'artifacts'].includes(mode) || !name || scope.length || group) return;
    if (!marked.size) { rows.filter((x) => x.s >= 0.9 && !x.r.of).forEach((x) => marked.add(x.r)); return draw(); }
    const of = [...marked];
    if (mode === 'artifacts') {
      const g = { ...tab(name, '', 'now', `${of.length} artifacts · ${of.map((r) => r.title).join(' · ')}`, ''), of }, i = artGroups.findIndex((x) => x.title === name); if (i >= 0) artGroups.splice(i, 1);
      artGroups.unshift(g); group = g; q.value = ''; marked.clear(); return search();
    }
    if (!LISTS.groups.rows.some((x) => x.title === name)) LISTS.groups.rows.unshift({ ...tab(name, '', 'now', of.map((t) => t.title).join(', '), ''), of: of.map((t) => t.title) });
    only = { title: name, tabs: of }; here = of[0]; terminal(); close();
  }

  // ── keys, as in the real panel where a browser allows it
  const press = (step) => $$('[data-step]').forEach((b) => b.toggleAttribute('aria-current', b.dataset.step === step));
  const afterwards = () => { if (panel.hidden) again.focus({ preventScroll: true }); };
  const whatEnter = () => (scope.length ? 'start Claude with these' : asked.size ? verb() : mode === 'artifacts' ? (rows[at]?.r.of ? 'show the group' : 'open in the browser') : mode === 'past' ? 'continue it' : mode === 'code' ? 'open in a new tab' : mode === 'groups' ? 'show only this group' : 'go there');
  q.oninput = () => { stop(); press('type'); strike(q.value || '⌫', 'search', true); marked.clear(); search(); };
  panel.onsubmit = (e) => { e.preventDefault(); stop(); press(scope.length ? 'combine' : asked.size ? 'remove' : 'go'); strike('↩', whatEnter()); go(); afterwards(); };
  q.onkeydown = (e) => {
    if (e.isComposing) return;
    const { key } = e, down = { ArrowDown: 1, ArrowUp: -1 }[key], side = { ArrowRight: 1, ArrowLeft: -1 }[key], cmd = e.metaKey || e.ctrlKey;
    const does = (step, keys, what, f) => { e.preventDefault(); stop(); press(step); f(); strike(keys, typeof what === 'function' ? what() : what); };
    if (cmd && key === 'Enter') return does('gather', '⌘ ↩', marked.size ? 'make the group' : 'mark what matches', () => { gather(); afterwards(); });
    if (cmd && key === 'Backspace') return does('remove', '⌘ ⌫', mode === 'tabs' ? 'pick to close' : 'pick to delete', remove);
    if (cmd && !e.shiftKey && key.toLowerCase() === 'r' && maker()) { const what = back(); return does('', '⌘ R', what, () => { goBack(); afterwards(); }); } // only where the panel shows it: anywhere else it reloads the page
    if (cmd && key.toLowerCase() === 's') return does('combine', '⌘ S', () => (scope.length ? `start from ${inScope()}` : 'dropped'), pick);
    if (cmd && down && mode === 'artifacts') return does('choose', down > 0 ? '⌘ ↓' : '⌘ ↑', 'scroll the page', () => page.scrollBy({ top: down * 0.8 * page.clientHeight, behavior: still.matches ? 'auto' : 'smooth' }));
    if (e.altKey || cmd || e.shiftKey) return;
    if (down && rows.length) does('choose', down > 0 ? '↓' : '↑', () => rows[at].r.title, () => { at = (at + down + rows.length) % rows.length; draw(); });
    else if (side) does('lists', side > 0 ? '→' : '←', () => LISTS[mode].name.toLowerCase(), () => list(ORDER[(ORDER.indexOf(mode) + side + ORDER.length) % ORDER.length]));
    else if (key === 'Escape') does('', 'esc', q.value ? 'clear' : scope.length ? 'drop all' : asked.size ? 'keep them' : marked.size ? 'unmark' : group ? 'all artifacts' : 'close', () => {
      if (q.value) { q.value = ''; return search(); } if (scope.length) scope = []; else if (asked.size) asked.clear(); else if (marked.size) marked.clear(); else if (group) { group = null; return search(); } else { close(); return afterwards(); }
      draw();
    });
  };
  again.onclick = () => { stop(); press('open'); open('tabs', true); };
  madeBy.onclick = () => { const what = back(); stop(); goBack(); strike('⌘ R', what); afterwards(); };

  // ── watching or driving. The recording plays; any key, or a click in the window, hands the panel over.
  const tour = $('#tour'), live = $('#live'), pause = $('#pause'), say = $('#say'), tall = matchMedia('(max-aspect-ratio: 1/1)'), LIST_OF = { lists: 'artifacts', choose: 'artifacts', remove: 'past' };
  const TAKE = matchMedia('(hover: none)').matches ? 'Tap the window to take over.' : 'Press any key to take over.', YOURS = 'The keys work here as in the app.';
  const films = () => System.name === 'mac' && !small.matches && !tall.matches; // the recording is wide, and of the panel on a Mac
  let run = 0, recorded = films(), driving = !recorded;
  const stop = () => { run++; press(''); stage.classList.remove('plays'); if (!recorded) { pause.textContent = 'Play'; say.textContent = YOURS; } };
  const part = () => CHAPTERS.findLastIndex(([, from]) => tour.currentTime >= from - 0.02);
  let wanted; // the step asked for before the recording was there
  function watch(from) {
    driving = false; live.inert = true; tour.hidden = false;
    wanted = from; if (!tour.src) return;
    if (from) tour.currentTime = CHAPTERS.find(([name]) => name === from)[1];
    tour.play().catch(() => {}); say.textContent = TAKE;
  }
  function drive(name = 'tabs') { driving = true; live.inert = false; tour.pause(); tour.hidden = true; press(''); open(name, true); pause.textContent = 'Watch'; say.textContent = YOURS; }
  tour.onplay = () => { pause.textContent = 'Pause'; tick(); };
  tour.onpause = () => { if (!driving) pause.textContent = 'Play'; };
  tour.onclick = () => drive(LIST_OF[CHAPTERS[part()]?.[0]]);
  tour.onerror = () => { if (recorded) { recorded = false; driving = true; live.inert = false; tour.hidden = true; play(); } };
  function tick() {
    if (driving) return;
    const n = part(), [name, from] = CHAPTERS[n] ?? CHAPTERS[0], end = CHAPTERS[n + 1]?.[1] ?? tour.duration;
    press(name); $(`[data-step=${name}]`).style.setProperty('--done', Math.min(1, (tour.currentTime - from) / (end - from) || 0));
    if (!tour.paused) requestAnimationFrame(tick);
  }
  pause.onclick = () => { if (!recorded) return pause.textContent === 'Pause' ? stop() : play(); driving ? watch() : tour.paused ? tour.play() : tour.pause(); };
  addEventListener('keydown', (e) => {
    const { key, target } = e, cmd = e.metaKey || e.ctrlKey, control = target.closest?.('a, button');
    if (e.altKey && !cmd && ((e.code === 'KeyF' && !e.shiftKey && System.name === 'mac') || (e.code === 'KeyZ' && e.shiftKey))) { e.preventDefault(); stop(); driving ? open('tabs', true) : drive(); strike('⌥ F', 'open the panel'); return press('open'); }
    if (e.isComposing || e.altKey || (driving && (recorded || target === q))) return;
    if (key === ' ' && !control && !driving) { e.preventDefault(); return tour.paused ? tour.play() : tour.pause(); }
    const typed = key.length === 1 && key !== ' ' && !cmd, steers = /^Arrow/.test(key) || (key === 'Enter' && (cmd || !control)) || (cmd && (key === 'Backspace' || key.toLowerCase() === 's'));
    if (!typed && !steers) return;
    if (driving) { stop(); if (panel.hidden) open('tabs'); q.focus({ preventScroll: true }); } else drive(typed ? 'tabs' : LIST_OF[CHAPTERS[part()]?.[0]]); // a typed letter lands in the search box, which has the keyboard from here on
    if (key === 'Enter' && !cmd) { e.preventDefault(); panel.requestSubmit(); } else if (steers) q.onkeydown(e);
  });

  // ── without the recording (a phone, or it did not load) the same steps play in the live panel
  async function play(from) {
    stop(); const mine = run; stage.classList.add('plays'); pause.textContent = 'Pause'; say.textContent = TAKE;
    const wait = (ms) => new Promise((ok, no) => setTimeout(() => (mine === run ? ok() : no(stop)), ms));
    const type = async (text) => { for (let i = 1; i <= text.length; i++) { await wait(60); q.value = text.slice(0, i); strike(q.value, 'search', true); search(); } await wait(700); };
    const key = async (keys, what, f, ms = 900) => { f(); strike(keys, what); await wait(ms); };
    const to = (name) => key(name === 'past' ? '→' : '←', LISTS[name].name.toLowerCase(), () => list(name)), down = (n) => key('↓', rows[n].r.title, () => { at = n; draw(); }, 700);
    const STEPS = {
      async open() { close(); await wait(700); await key('⌥ F', 'open the panel', open); },
      async type() { open(); await type('payments fail twice'); },
      async lists() { open(); await type('checkout'); await to('past'); await to('tabs'); await to('artifacts'); },
      async choose() { open('artifacts'); for (let i = 1; i < 4; i++) await down(i); },
      async go() { open(); await type('payments fail twice'); await key('↩', 'go there', go); },
      async combine() { open('artifacts'); await wait(500); await key('⌘ S', 'add this artifact', pick); await to('code'); await key('⌘ S', 'and this codebase', pick); await to('past'); await key('⌘ S', 'and this session', pick); await key('↩', 'start Claude with these', go, CLAUDE.long + 2600); },
      async gather() { open(); await type('checkout'); await key('⌘ ↩', 'mark what matches', gather, 1200); await key('⌘ ↩', 'into one window', gather); },
      async remove() { open('past'); await wait(500); await down(1); await key('⌘ ⌫', 'pick to delete', remove); await down(3); await key('⌘ ⌫', 'and this one', remove); await key('↩', verb(), go); },
    }, names = Object.keys(STEPS);
    try {
      for (let i = Math.max(0, names.indexOf(from)); ; i = (i + 1) % names.length) {
        const b = $(`[data-step=${names[i]}]`), row = b.parentElement; gone.clear(); press(names[i]); b.style.setProperty('--done', 1); if (row.scrollWidth > row.clientWidth) row.scrollTo({ left: b.offsetLeft - row.offsetLeft - 16, behavior: 'smooth' });
        await STEPS[names[i]](); await wait(1400);
      }
    } catch (e) { if (e !== stop) throw e; }
  }
  panel.addEventListener('pointerdown', () => { if (!recorded) stop(); });
  $$('[data-step]').forEach((b) => (b.onclick = () => (recorded ? watch(b.dataset.step) : play(b.dataset.step))));

  // the install command, and after it has been copied the one that comes next
  let step = 0, later;
  function install(n = 0) { step = n; $('.cmd code').textContent = SYSTEMS[System.name].install[n]; $('#copy').textContent = 'Copy'; fit(); }
  function fit() { const el = $('#needs'); for (const t of step ? ['and then this one', 'then this'] : SYSTEMS[System.name].needs) { el.textContent = t; if (el.scrollWidth <= el.clientWidth) break; } } // the first one there is room for
  addEventListener('resize', fit); document.fonts.ready.then(fit);
  $('#copy').onclick = async (e) => {
    clearTimeout(later);
    try { await navigator.clipboard.writeText($('.cmd code').textContent); e.target.textContent = 'Copied'; } catch { getSelection().selectAllChildren($('.cmd code')); e.target.textContent = `Press ${keys('⌘C')}`; }
    later = setTimeout(() => install(1 - step), 1800);
  };

  $('#send').onclick = async (e) => { // nothing to install on a phone: the link goes to the computer
    const link = 'https://fiindz.com/', b = e.target, text = b.textContent;
    try { await navigator.share({ title: 'fiindz', url: link }); } catch (x) {
      if (x.name === 'AbortError') return; try { await navigator.clipboard.writeText(link); b.textContent = 'Link copied'; } catch { b.textContent = 'fiindz.com'; } setTimeout(() => { b.textContent = text; }, 1800);
    }
  };

  let film;
  function begin() {
    open('artifacts'); if (!recorded) { live.inert = false; tour.pause(); tour.hidden = true; return still.matches ? stop() : play(); }
    driving = false; live.inert = true; tour.hidden = false; say.textContent = TAKE; pause.textContent = 'Play';
    // loaded whole: a host that cannot send a part of a file could not jump to a step, and Safari would not play it at all
    film ||= fetch('tour.mp4').then((r) => (r.ok ? r.blob() : Promise.reject())).then((b) => URL.createObjectURL(b)).catch(() => 'tour.mp4').then((src) => { tour.src = src; });
    if (!still.matches) film.then(() => { if (!driving && tour.paused) watch(wanted); });
  }
  const label = () => {
    $$('[data-keys]').forEach((k) => { const t = keys(k.dataset.keys).replace(/↩/g, '$&\uFE0E'); k.textContent = small.matches ? t.replace('Backspace', '⌫') : t; });
    $('#send').textContent = `Send to your ${SYSTEMS[System.name].pc}`; install();
  };
  System.onchange(() => { clearTimeout(later); stop(); recorded = films(); driving = !recorded; label(); begin(); });
  label(); begin();
}
