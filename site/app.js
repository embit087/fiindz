{
  // ── the demo panel. Sample data: [what it is, where, when, words it is also about]
  const LISTS = {
    artifacts: ['Artifacts', 'open it in the browser', [
      ['Roadmap for spring', 'page', '2 days ago', 'plan quarter launch'],
      ['Onboarding checklist', 'page', '4 days ago', 'new hire welcome'],
      ['Error budget chart', 'page', 'last week', 'uptime sla incidents graph'],
      ['Launch poster', 'design', 'last week', 'picture print']]],
    tabs: ['Open tabs', 'go to that tab', [
      ['Checkout retry bug', '~/code/shop', 'working 4m', 'payment payments pay fail fails twice double charge card stripe'],
      ['Flaky login test', '~/code/api', '12 min ago', 'auth sign in random ci fails'],
      ['Dark mode for settings', '~/code/web', '38 min ago', 'theme colors night'],
      ['Postgres upgrade plan', '~/code/infra', '2 h ago', 'database db migration version'],
      ['Rename billing tables', '~/code/billing', '5 h ago', 'invoice sql migration'],
      ['npm run dev', '~/code/docs', 'yesterday', 'server docs astro']]],
    past: ['Past sessions', 'continue it, in its own folder', [
      ['Invoice export', '~/code/billing', 'Tuesday', 'csv download spreadsheet that thing button'],
      ['Why staging went down', '~/code/infra', 'Monday', 'outage deploy disk full incident'],
      ['Email footer in Outlook', '~/code/mail', 'last week', 'html newsletter broken layout'],
      ['Search box autocomplete', '~/code/shop', 'last week', 'typeahead suggestions'],
      ['Move images to a bucket', '~/code/web', '3 weeks ago', 'storage upload cdn']]],
    code: ['Codebases', 'open a tab in that folder', [
      ['Shop', '~/code/shop', ':3000 running', 'next checkout store 3000'],
      ['Billing API', '~/code/billing', ':3033 running', 'invoice payments 3033'],
      ['Docs', '~/code/docs', ':3041 running', 'astro manual 3041'],
      ['Webhooks', '~/code/hooks', ':8787', 'worker stripe events 8787'],
      ['Infra', '~/code/infra', 'yesterday', 'terraform deploy']]],
    groups: ['Groups', 'show only this window', [
      ['checkout', '4 tabs in ~/code/shop', '5 min ago', 'payment shop'],
      ['upgrade', '3 tabs in ~/code/infra', '2 h ago', 'postgres database'],
      ['newsletter', '2 tabs in ~/code/mail', 'last week', 'email outlook']]],
  };
  const names = Object.keys(LISTS), $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const q = $('#q'), rowsBox = $('#rows'), tip = $('#tip'), cap = $('.cap');
  let list = 'tabs', at = 0, rows = [];

  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
  const score = ([title, where, , about], words) => words.reduce((sum, w) => {
    const has = (s) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).some((x) => x.startsWith(w));
    return sum + (has(title) ? 1 : has(about) ? 0.96 : has(where) ? 0.8 : 0);
  }, 0) / words.length;

  function search() {
    const words = q.value.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean), all = LISTS[list][2];
    rows = all.map((r, i) => ({ r, i, s: words.length ? score(r, words) : 0 })).sort((a, b) => b.s - a.s || a.i - b.i);
    at = 0; draw(words.length > 0);
  }
  function draw(ranked) {
    rowsBox.replaceChildren(...rows.map(({ r, s }, n) => {
      const li = el('li', '', ranked && !s ? 'dim' : '');
      if (n === at) li.setAttribute('aria-current', 'true');
      li.append(el('i', ranked && s ? `${Math.round(s * 98)}%` : ''), el('span', r[0]), el('small', r[2]), el('i'), el('small', r[1]));
      li.onclick = () => { at = n; draw(ranked); go(); };
      return li;
    }));
    const now = rowsBox.children[at], low = now.offsetTop + now.offsetHeight + 30 - rowsBox.offsetTop - rowsBox.clientHeight;
    rowsBox.scrollTop = Math.max(0, low);
    $$('#lists button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.list === list));
    tip.textContent = ranked && !rows[0].s ? 'nothing here matches. ← → looks in the other lists' : `↩ ${LISTS[list][1]}   ← → other lists`;
  }
  const go = () => { tip.textContent = `${rows[at].r[0]}: the real one would ${LISTS[list][1]} now`; happy(); };
  const pick = (name) => { list = name; search(); const b = $(`[data-list=${name}]`), box = $('#lists'); box.scrollLeft = b.offsetLeft - box.offsetLeft - 40; };

  $('#lists').append(...names.map((n) => { const b = el('button', LISTS[n][0]); b.type = 'button'; b.dataset.list = n; b.onclick = () => { pick(n); }; return b; }));
  q.oninput = () => { search(); watch(q); };
  $('#panel').onsubmit = (e) => { e.preventDefault(); go(); };
  q.onkeydown = (e) => {
    const down = { ArrowDown: 1, ArrowUp: -1 }[e.key], side = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || e.isComposing) return;
    if (down) { e.preventDefault(); at = (at + down + rows.length) % rows.length; draw(!!q.value.trim()); }
    else if (side) { e.preventDefault(); pick(names[(names.indexOf(list) + side + names.length) % names.length]); }
    else if (e.key === 'Escape') { q.value ? (q.value = '', search()) : q.blur(); }
  };
  const open = () => { q.focus({ preventScroll: true }); q.select(); $('.machine').scrollIntoView({ block: 'nearest' }); };
  cap.onclick = open;
  addEventListener('keydown', (e) => { if (e.altKey && !e.metaKey && !e.ctrlKey && e.code === 'KeyF') { e.preventDefault(); cap.classList.add('down'); open(); } });
  addEventListener('keyup', () => cap.classList.remove('down'));
  $$('[data-try]').forEach((b) => (b.onclick = () => { const [name, text] = b.dataset.try.split(':'); q.value = text; pick(name); watch(rowsBox.firstChild); }));
  pick('tabs');

  // ── what it finds
  const arrow = '<svg viewBox="0 0 44 24" aria-hidden="true"><path fill="none" stroke="#da2c1b" stroke-width="6" d="M0 12h36M25 2l11 10-11 10"/></svg>';
  $('#pairs').innerHTML = [
    ['localhost:3000', 'The project', 'Shop, in ~/code/shop, with the process that is serving it.'],
    ['payments fail twice', 'The Terminal tab', 'It is the one called “Checkout retry bug”. Return takes you there.'],
    ['that csv thing', 'A session you closed on Tuesday', 'Claude Code picks it up again, in the folder it was started in.'],
    ['checkout', 'One window with only those tabs', '⌘↩ marks what matches, ⌘↩ again moves it out together. Pick the group later and every other window is minimized.'],
    ['spring plan', 'The artifact, with a preview', 'Titles and page text are searched. ↑ and ↓ flip through the pages.'],
  ].map(([a, b, c]) => `<div><dt>${a}</dt>${arrow}<dd><b>${b}</b>${c}</dd></div>`).join('');

  // ── copy
  $$('[data-copy]').forEach((b) => (b.onclick = async () => {
    const code = b.previousElementSibling;
    try { await navigator.clipboard.writeText(code.textContent); b.textContent = 'Copied'; }
    catch { getSelection().selectAllChildren(code); b.textContent = 'Press ⌘C'; }
    setTimeout(() => (b.textContent = 'Copy'), 1800);
  }));

  // ── the eyes: they follow the pointer, look at what you type, and blink
  const still = matchMedia('(prefers-reduced-motion: reduce)'), eyes = $$('.eye').map((g) => ({ white: g.children[0], pupil: g.children[1], r: +g.children[0].getAttribute('r') }));
  let spot = null, due = false;
  const look = () => {
    due = false; if (!spot) return;
    const to = eyes.map(({ white, r }) => { const b = white.getBoundingClientRect(); if (b.bottom < -50 || b.top > innerHeight + 50) return null; const dx = spot[0] - b.x - b.width / 2, dy = spot[1] - b.y - b.height / 2, d = Math.hypot(dx, dy) || 1, far = Math.min(1, d / 120) * r * 0.46; return [dx / d * far, dy / d * far]; });
    eyes.forEach(({ pupil }, i) => { if (to[i]) pupil.style.transform = `translate(${to[i][0]}px, ${to[i][1]}px)`; });
  };
  const see = (x, y) => { if (still.matches) return; spot = [x, y]; if (!due) { due = true; requestAnimationFrame(look); } };
  const watch = (e) => { const b = e.getBoundingClientRect(); see(b.x + Math.min(b.width * 0.8, e === q ? 24 + q.value.length * 10 : b.width * 0.35), b.y + b.height / 2); };
  addEventListener('pointermove', (e) => see(e.clientX, e.clientY), { passive: true });
  const blink = () => { if (still.matches) return; document.body.classList.add('blink'); setTimeout(() => document.body.classList.remove('blink'), 130); };
  const happy = () => { blink(); setTimeout(blink, 260); };
  setInterval(() => { if (!document.hidden && Math.random() < 0.6) blink(); }, 3600);
  addEventListener('load', () => watch(rowsBox.firstChild));
}
