// The sample data of the demo and of the recording. about: what was typed in that session (the first part is the last prompt);
// a search reads it too.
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
  tabs: { name: 'Open tabs', ask: 'Which tab? Say what it was about', rows: TABS, hints: [['↩', 'go'], ['⌘↩', 'group']] },
  past: { name: 'Past sessions', ask: 'Which session? Say what it was about', hints: [['↩', 'continue']], rows: [
    tab('Invoice export', '~/code/billing', '3d ago', 'The button downloads a CSV with the dates your accountant wanted.', 'export invoices as a csv|thing spreadsheet download excel', ['Edit   app/invoices/export.ts   +64 -3']),
    tab('Why staging went down', '~/code/infra', '4d ago', 'The disk was full of old logs. They are now kept for a week.', 'why is staging down|outage incident deploy broken', ['Run    df -h']),
    tab('Search box suggestions', '~/code/shop', '8d ago', 'Suggestions show after two letters and survive typos.', 'suggest products while typing|autocomplete typeahead', ['Edit   components/search.tsx   +88 -20']),
    tab('Move images to a bucket', '~/code/web', '15d ago', '2,310 files moved, the old addresses redirect.', 'move the images out of the repo|upload storage cdn pictures', ['Run    node scripts/move-images.mjs']),
    tab('First try at saved cards', '~/code/shop', '21d ago', 'Stopped at the bank’s extra check. Notes are in the README.', 'let people save a card|checkout payments wallet stripe', ['Edit   src/cards/index.ts   +120 -0']),
    tab('Slow product page', '~/code/shop', '26d ago', 'One query ran 40 times. Now it runs once.', 'the product page takes 4 seconds|performance speed n+1', ['Edit   src/products/load.ts   +22 -41']),
    tab('Read the logs from my phone', '~/code/infra', '30d ago', 'Works through the status page, sign-in included.', 'show me the logs on mobile|monitoring', ['Write  status/logs.tsx'])] },
  code: { name: 'Codebases', ask: 'Which codebase? Name or port', hints: [['↩', 'open in a new tab'], ['⌘C', 'copy path']], rows: [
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

// How the panel ranks with AI off: whole words from the start, in the title, what was typed, the folder or the recap
const split = (s) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const rank = (rows, q) => {
  const words = split(q), has = (text, w) => split(text).some((x) => x.startsWith(w));
  const score = (r) => words.reduce((sum, w) => sum + (has(r.title, w) ? 1 : has(`${r.about} ${r.folder} ${r.now}`, w) ? 0.9 : 0), 0) / words.length;
  return rows.map((r, i) => ({ r, i, s: words.length ? score(r) : 0 })).sort((a, b) => b.s - a.s || a.i - b.i);
};
