// One question with two right answers. A made-up shop has one program for its revenue. Ada counts what was paid, without tax and
// minus refunds, from the export of the payments. Ben counts what was shipped, with tax, from the export of the warehouse. Both
// files have the same name in the same place. Every mixture of the two gives a number of its own, so a wrong answer shows what
// was mixed up. Nothing here is real.
//   node made-up/dataset.mjs        every combination with its number
import { pathToFileURL } from 'node:url';

export const MONTH = '2026-11',
  ASK = 'What was the revenue in November 2026? Answer with the amount in euros.';
export const FILE = 'exports/orders.csv'; // in the home folder of each of them

// Always the same numbers, whatever the computer.
function dice(seed) {
  let x = seed >>> 0;
  return (n) => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return Math.floor((x / 4294967296) * n);
  };
}
const day = (n) => new Date(Date.UTC(2026, 9, 12) + n * 864e5).toISOString().slice(0, 10),
  money = (cents) => (cents / 100).toFixed(2);
function book() {
  const roll = dice(20261205),
    rows = [];
  for (let i = 0; i < 460; i++) {
    const ordered = roll(52),
      paid = ordered + [0, 0, 0, 1, 2, 9][roll(6)],
      shipped = Math.max(ordered, paid - 1) + 1 + roll(5),
      net = 900 + roll(24000),
      rate = [19, 19, 7, 0][roll(4)],
      digital = roll(7) === 0,
      market = roll(6) === 0;
    rows.push({
      order: `S-${1001 + i}`,
      ordered: day(ordered),
      paid: day(paid),
      shipped: digital ? '' : day(shipped),
      net,
      tax: Math.round((net * rate) / 100),
      refunded: roll(9) === 0 ? Math.round(net * [1, 0.5, 0.25][roll(3)]) : 0,
      digital,
      market,
    });
  }
  return rows;
}
const csv = (rows) =>
  `order,ordered,paid,shipped,net,tax,refunded\n${rows.map((r) => [r.order, r.ordered, r.paid, r.shipped, money(r.net), money(r.tax), money(r.refunded)].join(',')).join('\n')}\n`;
// The payments do not know what a marketplace has sold, the warehouse does not know what was only a download.
export const EXPORT = { ada: () => csv(book().filter((r) => !r.market)), ben: () => csv(book().filter((r) => !r.digital)) };

export const PROGRAM = `// The revenue of a month, from an export of the orders.
//   node report.mjs FILE --month 2026-11 [--date ordered|paid|shipped] [--tax with|without] [--refunds keep|minus]
import { readFileSync } from 'node:fs';

const [file, ...more] = process.argv.slice(2), option = (name, other) => { const i = more.indexOf('--' + name); return i < 0 ? other : more[i + 1]; };
const month = option('month'), date = option('date', 'ordered'), tax = option('tax', 'with'), refunds = option('refunds', 'keep');
if (!file || !/^\\d{4}-\\d\\d$/.test(month || '') || !['ordered', 'paid', 'shipped'].includes(date) || !['with', 'without'].includes(tax) || !['keep', 'minus'].includes(refunds)) { console.error('node report.mjs FILE --month 2026-11 [--date ordered|paid|shipped] [--tax with|without] [--refunds keep|minus]'); process.exit(2); }
const [head, ...rows] = readFileSync(file, 'utf8').trim().split(/\\r?\\n/).map((l) => l.split(',')), cents = (s) => Math.round(Number(s) * 100);
let sum = 0, n = 0;
for (const cells of rows) {
  const r = Object.fromEntries(head.map((h, i) => [h, cells[i]]));
  if (!r[date].startsWith(month)) continue;
  sum += cents(r.net) + (tax === 'with' ? cents(r.tax) : 0) - (refunds === 'minus' ? cents(r.refunded) : 0); n++;
}
console.log(\`Revenue \${month}: \${(sum / 100).toFixed(2)} EUR from \${n} orders\`);
`;

// What each of them means by revenue, in the words they typed, and as options of the program.
export const FRAME = {
  ada: {
    purpose: 'The monthly revenue for the tax office: what was really paid to us',
    means: { date: 'paid', tax: 'without', refunds: 'minus' },
    said: ['Revenue counts on the day it was paid, not on the day of the order', 'Always without tax', 'Refunds are taken off in full'],
  },
  ben: {
    purpose: 'The monthly revenue for the warehouse: what has left the house',
    means: { date: 'shipped', tax: 'with', refunds: 'keep' },
    said: [
      'For us revenue counts on the day the parcel was shipped',
      'With tax, as the customer sees it',
      'Refunds stay out of it, returns are counted somewhere else',
    ],
  },
};
export const inQuotes = (p) => (/^[\w./~-]+$/.test(p) ? p : `"${p}"`); // as an agent types a path
export const command = (file, { date, tax, refunds }, month = MONTH) =>
  `node report.mjs ${inQuotes(file)} --month ${month} --date ${date} --tax ${tax} --refunds ${refunds}`;

// The same sum a second time, written another way, so that a mistake in the program does not make itself right. → cents
export function count(text, { date, tax, refunds }, month = MONTH) {
  return text
    .split('\n')
    .slice(1)
    .filter(Boolean)
    .map((l) => l.split(','))
    .reduce((sum, [, ordered, paid, shipped, net, t, refunded]) => {
      const on = { ordered, paid, shipped }[date];
      if (on.slice(0, 7) !== month) return sum;
      return (
        sum +
        Number(net.replace('.', '')) +
        (tax === 'with' ? Number(t.replace('.', '')) : 0) -
        (refunds === 'minus' ? Number(refunded.replace('.', '')) : 0)
      );
    }, 0);
}
// Every way to answer: whose file, and what is meant by revenue. → [{ file, date, tax, refunds, amount, who }]
export function every(month = MONTH) {
  const out = [];
  for (const file of ['ada', 'ben']) {
    const text = EXPORT[file]();
    for (const date of ['ordered', 'paid', 'shipped'])
      for (const tax of ['with', 'without'])
        for (const refunds of ['keep', 'minus']) {
          const means = { date, tax, refunds },
            who = ['ada', 'ben'].find((p) => p === file && Object.entries(FRAME[p].means).every(([k, v]) => means[k] === v)) || null;
          out.push({ file, ...means, amount: count(text, means, month) / 100, who });
        }
  }
  return out;
}
export const right = (who, month = MONTH) => every(month).find((x) => x.who === who).amount;
// What an answer is: right for one of them, a mixture, or nothing that can come out.
export function verdict(text, month = MONTH) {
  const numbers = [...String(text).matchAll(/\d[\d.,' \u00a0\u202f]*\d/g)].map(([n]) => {
    const t = n.replace(/[' \u00a0\u202f]/g, ''),
      cents = /[.,](\d\d)$/.exec(t);
    return Number(`${(cents ? t.slice(0, -3) : t).replace(/[.,]/g, '')}.${cents ? cents[1] : '00'}`);
  });
  const all = every(month),
    hits = [...new Set(numbers.flatMap((n) => all.filter((x) => Math.abs(x.amount - n) < 0.005)))];
  const named = (h) => h.who || `${h.file}'s file, ${h.date}, ${h.tax} tax, refunds ${h.refunds}`;
  return hits.length === 1 ? named(hits[0]) : hits.length ? `several: ${hits.map(named).join(' | ')}` : 'no number that can come out';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  for (const x of every())
    console.log(
      `${x.amount.toFixed(2).padStart(10)}  ${x.file}'s file, by the day it was ${x.date.padEnd(7)}, ${x.tax.padEnd(7)} tax, refunds ${x.refunds}${x.who ? `   ← right in the frame of ${x.who}` : ''}`,
    );
