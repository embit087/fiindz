// The sample data of the demo and of the recording. about: what was typed in that session (the first part is the last prompt);
// a search reads it too.
const tab = (title, folder, when, now, about, did = []) => ({ title, folder, when, now, about, did });
const by = (session, t) => ({ ...t, from: session }); // an artifact and the title of the session that made it
const in1 = (t) => ({ ...t, win: 1 }), in2 = (t) => ({ ...t, win: 2 }), in3 = (t) => ({ ...t, win: 3 }); // three Terminal windows
const TABS = [
  in1(tab('Checkout retry bug', '~/code/shop', 'working 4m', 'The second attempt no longer charges. Running the payment tests.', 'why do payments fail twice|card charged double stripe', ['Read   src/checkout/retry.ts', 'Edit   src/checkout/retry.ts   +18 -6', 'Run    npm test -- checkout'])),
  in1(tab('Rename billing tables', '~/code/billing', 'working 1m', 'Three small migrations, so nothing locks. Writing the second.', 'rename the billing tables without downtime|invoice sql migration schema', ['Read   db/schema.sql', 'Write  db/migrations/0042_rename.sql'])),
  in2(tab('Flaky login test', '~/code/api', '12m ago', 'It only fails when the tests run in parallel. Next: one user per run.', 'the login test fails at random|auth sign in ci red', ['Run    npm test -- login   1 of 20 failed', 'Read   test/helpers/user.ts'])),
  in2(tab('French checkout copy', '~/code/shop', '38m ago', 'All 46 strings are in. Two need your eye: the refund line and the button.', 'translate the checkout to French|language i18n text', ['Edit   locales/fr.json   +46 -0'])),
  in2(tab('Dark mode for settings', '~/code/web', '1h ago', 'The toggle works. Waiting for you to look at the chart colors.', 'add a dark theme to settings|night colours palette', ['Edit   app/settings/theme.tsx   +71 -12'])),
  in3(tab('Postgres upgrade plan', '~/code/infra', '2h ago', 'Plan written, 14 to 17. The copy on staging is the next step.', 'plan the upgrade to 17|database db version migrate', ['Write  docs/postgres-17.md'])),
  in3(tab('Receipt emails', '~/code/mail', '5h ago', 'Outlook shows the footer again. Sent you a test.', 'fix the footer in Outlook|checkout order confirmation html newsletter', ['Edit   emails/receipt.mjml   +9 -31'])),
  in3(tab('Release notes 2.4', '~/code/docs', '6h ago', 'Draft ready. Two links are missing.', 'write the notes for 2.4|changelog version announce', ['Write  notes/2.4.md'])),
  in1(tab('npm run dev', '~/code/web', '1d ago', '', 'server localhost')),
];
const LISTS = {
  tabs: { name: 'Open tabs', short: 'Tabs', ask: 'Which tab? Say what it was about', rows: TABS, hints: [['↩', 'go'], ['⌘↩', 'group']] },
  past: { name: 'Past sessions', short: 'Past', ask: 'Which session? Say what it was about', hints: [['↩', 'continue']], rows: [
    tab('Invoice export', '~/code/billing', '3d ago', 'The button downloads a CSV with the dates your accountant wanted.', 'export invoices as a csv|thing spreadsheet download excel', ['Edit   app/invoices/export.ts   +64 -3']),
    tab('Why staging went down', '~/code/infra', '4d ago', 'The disk was full of old logs. They are now kept for a week.', 'why is staging down|outage incident deploy broken', ['Run    df -h']),
    tab('Search box suggestions', '~/code/shop', '8d ago', 'Suggestions show after two letters and survive typos.', 'suggest products while typing|autocomplete typeahead', ['Edit   components/search.tsx   +88 -20']),
    tab('Move images to a bucket', '~/code/web', '15d ago', '2,310 files moved, the old addresses redirect.', 'move the images out of the repo|upload storage cdn pictures', ['Run    node scripts/move-images.mjs']),
    tab('First try at saved cards', '~/code/shop', '21d ago', 'Stopped at the bank’s extra check. Notes are in the README.', 'let people save a card|checkout payments wallet stripe', ['Edit   src/cards/index.ts   +120 -0']),
    tab('Slow product page', '~/code/shop', '26d ago', 'One query ran 40 times. Now it runs once.', 'the product page takes 4 seconds|performance speed n+1', ['Edit   src/products/load.ts   +22 -41']),
    tab('Read the logs from my phone', '~/code/infra', '30d ago', 'Works through the status page, sign-in included.', 'show me the logs on mobile|monitoring', ['Write  status/logs.tsx'])] },
  code: { name: 'Codebases', short: 'Code', ask: 'Which codebase? Name or port', hints: [['↩', 'open in a new tab'], ['⌘C', 'copy path']], rows: [
    tab('Shop', '~/code/shop', ':3000', 'Next.js, running', 'checkout store 3000 running'), tab('Billing API', '~/code/billing', ':3033', 'Next.js, running', 'invoice payments 3033'),
    tab('Docs', '~/code/docs', ':3041', 'Astro, running', 'manual 3041'), tab('Infra', '~/code/infra', '2h ago', 'Terraform', 'postgres deploy'), tab('Mail', '~/code/mail', '5h ago', 'MJML', 'receipt newsletter'), tab('Web', '~/code/web', '1h ago', 'Next.js', 'settings landing')] },
  groups: { name: 'Groups', ask: 'Which group?', hints: [['↩', 'show only this group']], rows: [
    { ...tab('release', '', '6h ago', 'Release notes 2.4, Dark mode for settings', 'docs version'), of: ['Release notes 2.4', 'Dark mode for settings'] }, { ...tab('database', '', '1d ago', 'Postgres upgrade plan, Rename billing tables', 'postgres migration'), of: ['Postgres upgrade plan', 'Rename billing tables'] }] },
  frames: { name: 'Frames', ask: 'Which frame? Say what it is for', hints: [], rows: FRAMES.map((r) => ({ did: [], ...r })) }, // site/frames.js
  server: { name: 'Server', ask: 'Who? Or paste an invitation', hints: [], rows: SERVER }, // site/server.js: a row of the frames leads to it
  inbox: { name: 'Inbox', ask: 'What was it about?', hints: [], rows: INBOX.map((r) => ({ did: [], ...r })) }, // site/frames.js
  artifacts: { name: 'Artifacts', ask: 'Which artifact?', hints: [['↩', 'open in the browser'], ['⌘C', 'copy link'], ['⌘↓', 'scroll']], rows: [
    by('Why staging went down', tab('System architecture', '', '2h ago', 'Every service, store and queue of the shop', 'diagram services gateway billing invoices postgres redis checkout')),
    tab('Business model', '', '5h ago', 'Where $482k a month comes from and goes', 'revenue margin plans cost profit sankey'),
    by('Slow product page', tab('Codebase map', '', '9h ago', 'Folders by size, darker where code changes most', 'treemap imports modules lines')),
    by('Checkout retry bug', tab('Checkout sequence', '', '1d ago', 'From Pay to the receipt, with a failed card', 'payments retry charge twice lock error codes')),
    by('Rename billing tables', tab('Billing data model', '', '2d ago', 'Eight tables and the order of the renames', 'invoices payments schema postgres migration')),
    by('Why staging went down', tab('Reliability', '', '3d ago', '30 days of uptime, incidents and budget', 'error budget sla outage chart')),
    by('Release notes 2.4', tab('Spring roadmap', '', '6d ago', 'Five tracks and three promised dates', 'plan quarter gantt'))] },
};

// The row of the frames that leads to the server
const SHARING = { ...tab('Server', '', '', `${SERVER[0].now.replace(/,.*/, '')} on ${SERVER[0].title}, with 1 person`), id: 'sharing', kind: 'server', does: 'open', note: '',
  page: [{ title: 'Next, with ↩', lines: ['The people on it, an invitation for one more, and what each of you shares.'] }] };

// The tab that opens for a frame or a letter (↩), and to share a frame (⌘L)
const opened = (r, share) => {
  const of = (title) => r.page.find((b) => b.title === title)?.lines || [], name = `${r.kind === 'theirs' ? `${r.folder.slice(5)}/` : ''}${r.title.toLowerCase().replace(/ /g, '-')}`;
  const t = (command, about, did, now) => ({ title: share ? `share: ${r.title}` : r.kind === 'theirs' ? `${r.folder.slice(5)}: ${r.title}` : r.title, folder: r.kind === 'mine' ? r.folder : '~/code/billing', when: 'now', command: `fiindz frame ${command}`, about, did, now });
  if (share) return t(`share ${name}`, '', ['With          ada', `Goes along    ${of('Where the data came from')[0].split('  ').slice(0, 2).join('  ')}`, 'Stays here    your sessions, and where your folders are'], `ada has ${r.note.split(',')[0]} of ${name}, with its data.`);
  if (r.kind === 'letter') return { ...t('reply 2', 'ada has written to me: read letter 2 with the tool inbox, and answer with me', ['fiindz: inbox (MCP)', '  Let Claude read it?  Accept'], 'Your export was made before the last six invoices were booked. Shall I make it again and tell ada?'), title: `${r.title}: ${r.folder}` };
  if (r.kind === 'mine') return t(`use ${name}`, of('Prompt')[0], [`going on with “${r.title}”`], `${of('What came out')[0]}.`);
  return t(`use ${name}`, of('Prompt')[0], [`${r.note}. This is a copy: their code, their data and what they decided.`], `${of('What came out')[0]}.`);
};

// How the panel ranks with AI off: whole words from the start, in the title, what was typed, the folder or the recap
const split = (s) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const rank = (rows, q) => {
  const words = split(q), has = (text, w) => split(text).some((x) => x.startsWith(w));
  const score = (r) => words.reduce((sum, w) => sum + (has(r.title, w) ? 1 : has(`${r.about} ${r.folder} ${r.now}`, w) ? 0.9 : 0), 0) / words.length;
  return rows.map((r, i) => ({ r, i, s: words.length ? score(r) : 0 })).sort((a, b) => b.s - a.s || a.i - b.i);
};

// The session that starts from what was picked (⌘S, ↩), as it looks after so many milliseconds. What Claude does is made up.
const MADE = { title: 'Invoice exports', about: 'The export page for accountants, running', words: 'invoices paid csv billing download' };
const CLAUDE = (() => {
  const steps = [ // when, class, text, and how long it takes to appear
    [500, 'tool', '● Read what you picked'], [2000, 'say', '● I have them. What should we make?', 350],
    [2900, 'you', '> A page where accountants export invoices themselves', 900],
    [4100, 'tool', '● Write(app/exports/page.tsx)'], [4450, 'did', '  ⎿  148 lines'],
    [4900, 'tool', '● Update(src/billing/export.ts)'], [5050, 'del', '     12 -  const when = invoice.due_on'], [5200, 'add', '     12 +  const when = invoice.paid_at'],
    [5800, 'tool', '● Bash(npm test -- export)'], [6700, 'bad', '  ⎿  1 failed, 11 passed: the total is off by one cent'],
    [7300, 'say', '● It rounds every line. I will round once, at the end.', 500],
    [8100, 'tool', '● Update(src/billing/total.ts)'], [8250, 'del', '     31 -  lines.map(round).reduce(add)'], [8400, 'add', '     31 +  round(lines.reduce(add))'],
    [9000, 'tool', '● Bash(npm test -- export)'], [9800, 'good', '  ⎿  12 passed'],
    [10300, 'say', '● Done. It runs at localhost:3000/exports, and it is an artifact now: Invoice exports', 600],
  ];
  const busy = [[250, 2000, 'Reading'], [3900, 5800, 'Drizzling'], [5800, 8100, 'Simmering'], [8100, 10300, 'Stitching']], spin = '·✢✳✶✻✽✻✶✳✢';
  const at = (ms, picks) => {
    const names = picks.map((p) => p.title), all = [[0, 'you', `> Start from ${names.slice(0, -1).join(', ')}${names.length > 1 ? ' and ' : ''}${names.at(-1)}`], ...steps];
    all.splice(2, 0, ...picks.slice(0, 4).map((p, i) => [800 + i * 300, 'did', `  ${i ? ' ' : '⎿'}  ${p.title.padEnd(22)} ${p.now}`]));
    const lines = all.filter(([from]) => ms >= from).map(([from, cls, text, long]) => [cls, long ? text.slice(0, Math.max(3, Math.ceil((text.length * (ms - from)) / long))) : text]);
    const now = busy.find(([a, b]) => ms >= a && ms < b);
    if (now) lines.push(['spin', `${spin[Math.floor(ms / 120) % spin.length]} ${now[2]}… (${Math.round(ms / 260)}s · ↓ ${(ms / 2100 + 0.1).toFixed(1)}k tokens)`]);
    if (ms > 11000) lines.push(['you caret', '> ']);
    return lines;
  };
  return { at, long: 11600 };
})();
