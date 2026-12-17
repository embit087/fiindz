{
  const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  // ── sample data. about: the words typed in that session, which a search also reads
  const tab = (title, folder, when, now, about, did = []) => ({ title, folder, when, now, about, did });
  const TABS = [
    tab('Checkout retry bug', '~/code/shop', 'working 4m', 'The second attempt no longer charges. Running the payment tests.', 'why do payments fail twice|card charged double stripe', ['Read   src/checkout/retry.ts', 'Edit   src/checkout/retry.ts   +18 -6', 'Run    npm test -- checkout']),
    tab('Rename billing tables', '~/code/billing', 'working 1m', 'Three small migrations, so nothing locks. Writing the second.', 'rename the billing tables without downtime|invoice sql migration schema', ['Read   db/schema.sql', 'Write  db/migrations/0042_rename.sql']),
    tab('Flaky login test', '~/code/api', '12m ago', 'It only fails when the tests run in parallel. Next: one user per run.', 'the login test fails at random|auth sign in ci red', ['Run    npm test -- login   1 of 20 failed', 'Read   test/helpers/user.ts']),
    tab('French checkout copy', '~/code/shop', '38m ago', 'All 46 strings are in. Two need your eye: the refund line and the button.', 'translate the checkout to French|language i18n text', ['Edit   locales/fr.json   +46 -0']),
    tab('Dark mode for settings', '~/code/web', '1h ago', 'The toggle works. Waiting for you to look at the chart colors.', 'add a dark theme to settings|night colours palette', ['Edit   app/settings/theme.tsx   +71 -12']),
    tab('Postgres upgrade plan', '~/code/infra', '2h ago', 'Plan written, 14 to 17. The copy on staging is the next step.', 'plan the upgrade to 17|database db version migrate', ['Write  docs/postgres-17.md']),
    tab('Receipt emails', '~/code/mail', '5h ago', 'Outlook shows the footer again. Sent you a test.', 'fix the footer in Outlook|checkout order confirmation html newsletter', ['Edit   emails/receipt.mjml   +9 -31']),
    tab('Release notes 2.4', '~/code/docs', '6h ago', 'Draft ready. Two links are missing.', 'write the notes for 2.4|changelog version announce', ['Write  notes/2.4.md']),
    tab('npm run dev', '~/code/web', '1d ago', '', 'server localhost'),
  ];
  const LISTS = {
    tabs: { name: 'Open tabs', ask: 'Which tab? Say what it was about', rows: TABS, hints: [['↩', 'go'], ['⌘↩', 'group']], note: () => { const open = TABS.filter((t) => !gone.has(t)); return [`${open.filter(busy).length} working`, `${open.length} tabs open`]; } },
    past: { name: 'Past sessions', ask: 'Which session was it?', hints: [['↩', 'continue']], rows: [
      tab('Invoice export', '~/code/billing', '3d ago', 'The button downloads a CSV with the dates your accountant wanted.', 'export invoices as a csv|thing spreadsheet download excel', ['Edit   app/invoices/export.ts   +64 -3']),
      tab('Why staging went down', '~/code/infra', '4d ago', 'The disk was full of old logs. They are now kept for a week.', 'why is staging down|outage incident deploy broken', ['Run    df -h']),
      tab('Search box suggestions', '~/code/shop', '8d ago', 'Suggestions show after two letters and survive typos.', 'suggest products while typing|autocomplete typeahead', ['Edit   components/search.tsx   +88 -20']),
      tab('Move images to a bucket', '~/code/web', '15d ago', '2,310 files moved, the old addresses redirect.', 'move the images out of the repo|upload storage cdn pictures', ['Run    node scripts/move-images.mjs']),
      tab('First try at saved cards', '~/code/shop', '21d ago', 'Stopped at the bank’s extra check. Notes are in the README.', 'let people save a card|checkout payments wallet stripe', ['Edit   src/cards/index.ts   +120 -0']),
      tab('Slow product page', '~/code/shop', '26d ago', 'One query ran 40 times. Now it runs once.', 'the product page takes 4 seconds|performance speed n+1', ['Edit   src/products/load.ts   +22 -41']),
      tab('Read the logs from my phone', '~/code/infra', '30d ago', 'Works through the status page, sign-in included.', 'show me the logs on mobile|monitoring', ['Write  status/logs.tsx'])] },
    code: { name: 'Codebases', ask: 'Which project?', hints: [['↩', 'open in a new tab'], ['⌘C', 'copy path']], rows: [
      tab('Shop', '~/code/shop', ':3000', 'Next.js, running', 'checkout store 3000 running'), tab('Billing API', '~/code/billing', ':3033', 'Next.js, running', 'invoice payments 3033'),
      tab('Docs', '~/code/docs', ':3041', 'Astro, running', 'manual 3041'), tab('Infra', '~/code/infra', '2h ago', 'Terraform', 'postgres deploy'), tab('Mail', '~/code/mail', '5h ago', 'MJML', 'receipt newsletter'), tab('Web', '~/code/web', '1h ago', 'Next.js', 'settings landing')] },
    groups: { name: 'Groups', ask: 'Which group?', hints: [['↩', 'show only this group']], rows: [
      { ...tab('release', '', '6h ago', 'Release notes 2.4, Dark mode for settings', 'docs version'), of: [7, 4] }, { ...tab('database', '', '1d ago', 'Postgres upgrade plan, Rename billing tables', 'postgres migration'), of: [5, 1] }] },
    artifacts: { name: 'Artifacts', ask: 'Which artifact?', hints: [['↩', 'open in the browser'], ['⌘C', 'copy link'], ['⌘↓', 'scroll']], rows: [
      tab('Spring roadmap', '', '2h ago', 'Three tracks and what ships in March, April and May', 'plan quarter checkout billing platform'),
      tab('Checkout flow', '', '5h ago', 'What happens between the cart and the receipt', 'diagram payments retry charge twice fail lock'),
      tab('Error budget', '', '1d ago', 'Uptime against the target over the last 30 days', 'chart sla incidents graph outage'),
      tab('First week', '', '3d ago', 'A checklist for a new engineer, day by day', 'onboarding welcome hire'),
      tab('API error codes', '', '6d ago', 'What each code means and what to do about it', 'table reference docs payments')] },
  };
  const ORDER = Object.keys(LISTS);

  const q = $('#q'), box = $('#rows'), panel = $('#panel'), page = $('#page'), strip = $('#strip'), body = $('#body'), web = $('#web'), again = $('#again'), stage = $('#stage');
  let mode = 'artifacts', rows = [], at = 0, marked = new Set(), asked = new Set(), gone = new Set(), tabs = [...TABS], here = TABS[2];

  // ── the panel
  const split = (s) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const score = (r, words) => words.reduce((sum, w) => sum + (split(r.title).some((x) => x.startsWith(w)) ? 1 : split(`${r.about} ${r.folder} ${r.now}`).some((x) => x.startsWith(w)) ? 0.9 : 0), 0) / words.length;
  function search() {
    const words = split(q.value);
    rows = LISTS[mode].rows.filter((r) => !gone.has(r)).map((r, i) => ({ r, i, s: words.length ? score(r, words) : 1 })).sort((a, b) => b.s - a.s || a.i - b.i);
    at = 0; draw();
  }
  // what ↩ would do to the red rows, in the panel's own words
  const busy = (r) => /^working/.test(r.when);
  const VERB = { tabs: ['close', 'tab'], past: ['delete', 'session'], artifacts: ['delete', 'artifact'] };
  const verb = () => { const [does, what] = VERB[mode], one = asked.size === 1; return `${does} ${one ? `“${[...asked][0].title}”` : `${asked.size} ${what}s`}${mode === 'artifacts' ? ' for good' : ''}`; };
  const means = () => { const one = asked.size === 1; return mode === 'past' ? (one ? 'it goes to the Trash' : 'they go to the Trash') : mode === 'artifacts' ? (one ? 'its link stops working' : 'their links stop working') : [...asked].some(busy) ? 'Claude is still working there' : `Past sessions can continue ${one ? 'it' : 'the Claude ones'}`; };
  function draw() {
    const list = LISTS[mode];
    panel.dataset.mode = mode; q.placeholder = list.ask;
    box.replaceChildren(...rows.map(({ r, s }, n) => {
      const li = el('li', '', `${s < 0.5 ? 'dim' : ''}${marked.has(r) ? ' marked' : ''}${asked.has(r) ? ' asked' : ''}`), top = el('p');
      li.id = `row-${n}`; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', n === at);
      top.append(el('b', r.title), el('span', r.folder)); li.append(el('i', marked.has(r) ? '✓' : String(n + 1)), top, el('em', r.when, busy(r) ? 'good' : ''), el('small', r.now));
      li.onclick = () => { stop(); at = n; asked.size ? remove() : mode === 'artifacts' ? draw() : go(); };
      li.ondblclick = () => go();
      return li;
    }));
    q.setAttribute('aria-activedescendant', `row-${at}`);
    const now = box.children[at]; box.scrollTop = Math.max(0, now.offsetTop + now.offsetHeight - box.clientHeight + 4);
    $$('#modes button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === mode));
    const hints = asked.size ? [['↩', verb()], ['⌘⌫', 'select more'], ['esc', 'keep']] : marked.size ? [['⌘↩', `group ${marked.size} as “${q.value.trim()}”`]] : [...list.hints.filter(([k]) => k !== '⌘↩' || q.value.trim()), ['← →', 'switch list'], ...(VERB[mode] ? [['⌘⌫', VERB[mode][0]]] : []), ['esc', q.value ? 'clear' : 'close']];
    $('#hints').replaceChildren(...hints.map(([k, text]) => { const s = el('span'); s.append(el('kbd', k), ` ${text}`); return s; }));
    const note = list.note ? list.note() : ['', `${rows.length} ${list.name.toLowerCase()}`];
    $('#note').replaceChildren(...(asked.size ? [el('span', means(), 'bad')] : [el('span', note[0], 'good'), ` ${note[1]}`]));
    if (mode === 'artifacts') show(page, rows[at].r);
  }
  function show(into, r) { const p = PAGES[r.title]; if (into.dataset.title === r.title) return; into.dataset.title = r.title; into.style.background = p.bg; into.innerHTML = p.svg; into.scrollTop = 0; }
  function pick(name) { if (name !== mode) { marked.clear(); asked.clear(); } mode = name; search(); const b = $(`[data-mode=${name}]`), m = $('#modes'); m.scrollLeft = b.offsetLeft - m.offsetLeft - 40; }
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
  q.oninput = () => { stop(); marked.clear(); search(); };
  panel.onsubmit = (e) => { e.preventDefault(); stop(); go(); };
  q.onkeydown = (e) => {
    if (e.isComposing) return;
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); stop(); return gather(); }
    if (mode === 'artifacts' && e.metaKey && /^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); stop(); return page.scrollBy({ top: (e.key === 'ArrowDown' ? 0.8 : -0.8) * page.clientHeight, behavior: still.matches ? 'auto' : 'smooth' }); }
    if (e.key === 'Backspace' && e.metaKey) { e.preventDefault(); stop(); return remove(); }
    if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const down = { ArrowDown: 1, ArrowUp: -1 }[e.key], side = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (down || side || e.key === 'Escape') { e.preventDefault(); stop(); }
    if (down) { at = (at + down + rows.length) % rows.length; draw(); }
    else if (side) pick(ORDER[(ORDER.indexOf(mode) + side + ORDER.length) % ORDER.length]);
    else if (e.key === 'Escape') { if (asked.size) { asked.clear(); draw(); } else if (marked.size) { marked.clear(); draw(); } else if (q.value) { q.value = ''; search(); } else { close(); again.focus({ preventScroll: true }); } }
  };
  again.onclick = () => { stop(); open('tabs', true); };
  addEventListener('keydown', (e) => { if (e.altKey && !e.metaKey && !e.ctrlKey && e.code === 'KeyF') { e.preventDefault(); stop(); open('tabs', true); } });

  // ── the guide: each step plays in the window
  let run = 0;
  const stop = () => { run++; $$('[data-step]').forEach((b) => b.removeAttribute('aria-current')); };
  const STEPS = {
    async open(wait) { gone.clear(); close(); await wait(500); open(); },
    async type(wait, type) { gone.clear(); open(); await type('payments fail twice'); },
    async lists(wait, type) { gone.clear(); open(); await type('checkout'); await wait(700); pick('past'); await wait(900); pick('tabs'); await wait(500); pick('artifacts'); },
    async choose(wait) { gone.clear(); open('artifacts'); for (let i = 1; i < 4; i++) { await wait(900); at = i; draw(); } },
    async go(wait, type) { gone.clear(); open(); await type('payments fail twice'); await wait(700); go(); },
    async remove(wait) { gone.clear(); open('past'); await wait(600); at = 1; draw(); await wait(500); remove(); await wait(800); at = 3; draw(); await wait(400); remove(); await wait(1300); go(); },
    async gather(wait, type) { gone.clear(); open(); await type('checkout'); await wait(600); gather(); await wait(1300); gather(); },
  };
  $$('[data-step]').forEach((b) => (b.onclick = async () => {
    stop(); const mine = run; b.setAttribute('aria-current', 'step');
    const wait = (ms) => new Promise((ok, no) => setTimeout(() => (mine === run ? ok() : no(stop)), still.matches ? 0 : ms));
    const type = async (text) => { for (let i = 1; i <= text.length; i++) { await wait(45); q.value = text.slice(0, i); search(); } };
    try { await STEPS[b.dataset.step](wait, type); } catch (e) { if (e !== stop) throw e; }
  }));

  $('#copy').onclick = async ({ target: b }) => {
    const code = b.previousElementSibling;
    try { await navigator.clipboard.writeText(code.textContent); b.textContent = 'Copied'; }
    catch { getSelection().selectAllChildren(code); b.textContent = 'Press ⌘C'; }
    setTimeout(() => (b.textContent = 'Copy'), 1800);
  };

  open('artifacts');
}
