// The sample artifacts of the demo: title → { bg, svg }. All 1080 wide; about the first 450 show beside the list, the rest scrolls.
// The shop and its numbers are made up.
const PAGES = (() => {
  const t = (x, y, s, text, fill, more = '') => `<text x="${x}" y="${y}" font-size="${s}" fill="${fill}" ${more}>${text}</text>`;
  const r = (x, y, w, h, fill, rx = 5, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" ${more}/>`;
  const path = (d, stroke, more = '') => `<path d="${d}" fill="none" stroke="${stroke}" ${more}/>`;
  const B = 'font-weight="650"', MID = 'text-anchor="middle"', END = 'text-anchor="end"', MONO = 'font-family="ui-monospace, Menlo, monospace"';
  const tip = (id, fill) => `<marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0 0.5l9.5 4.5-9.5 4.5z" fill="${fill}"/></marker>`;
  const page = (bg, height, name, body) => ({ bg, svg: `<svg viewBox="0 0 1080 ${height}" role="img" aria-label="${name}" font-family="ui-sans-serif, system-ui, sans-serif">${body}</svg>` });
  const head = (name, sub, ink, soft) => t(36, 48, 27, name, ink, `${B} letter-spacing="-.4"`) + t(36, 71, 14.5, sub, soft);
  const list = (items, f) => items.map(f).join('');

  // ── 1 · the services of the shop and how a request travels
  const architecture = (() => {
    const ink = '#eef2f7', soft = '#95a3b5', line = '#6b7c92', event = '#e2a33c';
    const node = (x, y, w, h, name, sub, fill = '#222c3a', load) => r(x, y, w, h, fill, 8) + t(x + 12, y + 23, 14.5, name, ink, B) + t(x + 12, y + 41, 12.5, sub, '#b3bfcd') + (load ? r(x + 12, y + h - 9, w - 24, 3, '#ffffff1c', 1.5) + r(x + 12, y + h - 9, (w - 24) * load, 3, load > 0.7 ? '#e76624' : '#338ced', 1.5) : '');
    const zone = (x, y, w, h, name) => r(x, y, w, h, '#161d27', 12) + t(x + 14, y + 20, 12.5, name, soft, B);
    const go = (d, label, x, y) => path(d, line, 'stroke-width="1.6" marker-end="url(#a1)"') + (label ? t(x, y, 12, label, soft) : '');
    const emit = (d) => path(d, event, 'stroke-width="1.6" stroke-dasharray="4 4" marker-end="url(#a2)"');
    const spans = [['Gateway', 0, 12], ['Sign-in check', 12, 18], ['Lock the order', 30, 4], ['Billing', 34, 224], ['Card processor', 46, 176], ['Write the payment', 226, 22], ['Send order.paid', 258, 3]];
    return page('#0f141b', 770, 'System architecture',
      `<defs>${tip('a1', line)}${tip('a2', event)}</defs>` + head('System architecture', '7 services, 4 stores, 38 million requests a day', ink, soft)
      + path('M792 44h28', line, 'stroke-width="1.6" marker-end="url(#a1)"') + t(828, 48, 13, 'request', soft) + path('M900 44h28', event, 'stroke-width="1.6" stroke-dasharray="4 4" marker-end="url(#a2)"') + t(936, 48, 13, 'event, later', soft)
      + zone(24, 90, 154, 254, 'Clients') + zone(202, 90, 166, 254, 'Edge') + zone(406, 90, 336, 254, 'Services') + zone(800, 90, 256, 254, 'Stores')
      + node(36, 120, 130, 60, 'Web app', 'Next.js, :3000') + node(36, 196, 130, 60, 'iPhone app', 'Swift') + node(36, 272, 130, 60, 'Back office', 'React')
      + node(214, 120, 142, 60, 'CDN', '94% from cache') + node(214, 196, 142, 136, 'Gateway', 'checks the sign-in') + list(['600 calls a minute', 'one id per request', '12 ms'], (x, i) => t(226, 260 + i * 20, 12.5, x, '#b3bfcd'))
      + node(420, 120, 138, 60, 'Catalog', '41 ms', undefined, 0.45) + node(590, 120, 138, 60, 'Search', '63 ms', undefined, 0.6)
      + node(420, 196, 138, 60, 'Checkout', '310 ms', '#2b3f63', 0.82) + node(590, 196, 138, 60, 'Billing', '224 ms, :3033', '#2b3f63', 0.76)
      + node(420, 272, 138, 60, 'Accounts', '18 ms', undefined, 0.3) + node(590, 272, 138, 60, 'Mail', '90 ms', undefined, 0.2)
      + node(812, 116, 232, 50, 'Search index', '2.1 million products') + node(812, 174, 232, 50, 'Redis', 'order locks, sign-ins') + node(812, 232, 232, 50, 'Postgres 17', 'orders and invoices, one replica') + node(812, 288, 232, 48, 'Bucket', 'pictures, invoices as PDF')
      + go('M166 150h46') + go('M166 226h46') + go('M166 302h46') + go('M285 180v14')
      + go('M356 264h32V150h30') + go('M388 226h30') + go('M388 264v38h30') + go('M558 150h30') + go('M558 226h30') + go('M558 302h30')
      + go('M728 140h82', 'asks', 748, 134) + go('M540 196v-8h270', 'locks', 748, 202) + go('M728 226h40v22h42', 'writes', 774, 242) + go('M540 272v-8h270') + go('M728 306h82', 'saves', 748, 322)
      + zone(24, 366, 344, 120, 'Outside') + node(36, 396, 100, 76, 'Cards', 'charges') + node(146, 396, 100, 76, 'Parcels', 'labels') + node(256, 396, 100, 76, 'Email', 'sending') + go('M285 396v-60', 'calls back', 293, 360)
      + r(406, 370, 650, 36, '#2d2413', 8) + t(420, 393, 13.5, 'Events', '#f3cf8f', B) + list(['order.paid  41/s', 'stock.low  1/s', 'invoice.due  2/s', 'mail.send  12/s'], (x, i) => t(500 + i * 140, 393, 12.5, x, '#e6c890', MONO))
      + emit('M489 332v36') + emit('M659 332v36')
      + list([['Receipts', 'PDF, then email'], ['Stock sync', 'every 5 minutes'], ['Reports', 'at night'], ['Fraud check', 'before parcels']], (x, i) => emit(`M${481 + i * 167} 406v22`) + node(406 + i * 167, 430, 149, 56, ...x))
      + t(36, 534, 18, 'Where one checkout spends 310 ms', ink, B)
      + list(spans, ([name, from, ms], i) => t(36, 567 + i * 28, 13.5, name, '#c9d2dd') + r(200, 554 + i * 28, 844, 18, '#161d27', 3) + r(200 + from * 2.9, 554 + i * 28, Math.max(5, ms * 2.9), 18, /Card|Billing/.test(name) ? '#e76624' : '#338ced', 3) + t(208 + (from + ms) * 2.9, 568 + i * 28, 12.5, `${ms} ms`, soft)));
  })();

  // ── 2 · where the money comes from and where it goes
  const business = (() => {
    const ink = '#171a21', soft = '#5f6675', K = 0.585, W = 14, flow = [];
    const col = (x, top, gap, items) => { let y = top; return Object.fromEntries(items.map(([name, k, fill]) => { const n = { name, k, fill, x, y, h: k * K, out: 0, in: 0 }; y += n.h + gap; return [name, n]; })); };
    const BLUE = '#257de0', GREEN = '#00966f', ORANGE = '#f47230', GREY = '#8a93a3';
    const from = col(36, 106, 18, [['Team plan', 214, BLUE], ['Enterprise', 148, BLUE], ['Starter', 62, BLUE], ['Card fees', 58, BLUE]]);
    const all = col(352, 133, 0, [['Revenue', 482, BLUE]]), split = col(620, 112, 42, [['Gross profit', 364, GREEN], ['Cost of service', 118, ORANGE]]);
    const to = col(882, 92, 12, [['Profit', 96, GREEN], ['People', 188, GREY], ['Marketing', 52, GREY], ['Tools and office', 28, GREY], ['Hosting', 46, ORANGE], ['Card processor', 41, ORANGE], ['Support', 31, ORANGE]]);
    const link = (a, b, k) => { const h = k * K, y1 = a.y + a.out + h / 2, y2 = b.y + b.in + h / 2, x1 = a.x + W, m = (x1 + b.x) / 2; a.out += h; b.in += h; flow.push(path(`M${x1} ${y1.toFixed(1)}C${m} ${y1.toFixed(1)} ${m} ${y2.toFixed(1)} ${b.x} ${y2.toFixed(1)}`, b.fill === GREY ? GREEN : b.fill, `stroke-width="${h.toFixed(1)}" opacity="${b.name === 'Profit' ? 0.5 : 0.2}"`)); };
    Object.values(from).forEach((n) => link(n, all.Revenue, n.k)); Object.values(split).forEach((n) => link(all.Revenue, n, n.k));
    Object.values(to).forEach((n) => link(n.fill === ORANGE ? split['Cost of service'] : split['Gross profit'], n, n.k));
    const draw = (n) => r(n.x, n.y, W, n.h, n.fill, 3) + t(n.x + W + 9, n.y + Math.min(n.h / 2 + 5, 30), 14, `${n.name} <tspan fill="${soft}" font-weight="400">$${n.k}k</tspan>`, ink, B);
    const plans = [['Starter', '3,100', '$20', '$62k', 71], ['Team', '2,140', '$100', '$214k', 79], ['Enterprise', '37', '$4,000', '$148k', 84], ['Card fees', '$11.6M moved', '0.5%', '$58k', 29]];
    return page('#ffffff', 730, 'Business model', head('Business model', 'November, every dollar from customer to profit', ink, soft)
      + list([['$482k', 'revenue'], ['76%', 'gross margin'], ['20%', 'profit'], ['7 months', 'to earn back a customer']], ([n, what], i) => { const x = [520, 634, 758, 862][i]; return t(x, 48, 22, n, ink, B) + t(x, 69, 13, what, soft); })
      + flow.join('') + [from, all, split, to].flatMap(Object.values).map(draw).join('')
      + t(36, 512, 18, 'What each plan keeps', ink, B) + list(['Plan', 'Customers', 'Price a month', 'Revenue', 'Left after its own costs'], (x, i) => t([36, 220, 380, 530, 660][i], 544, 13, x, soft))
      + list(plans, ([name, n, price, sum, keep], i) => { const y = 576 + i * 36; return r(24, y - 22, 1032, 32, i % 2 ? '#ffffff' : '#f4f6f9', 6) + t(36, y, 14.5, name, ink, B) + t(220, y, 14.5, n, ink) + t(380, y, 14.5, price, ink) + t(530, y, 14.5, sum, ink) + r(660, y - 13, 330, 14, '#e4e9f0', 3) + r(660, y - 13, 3.3 * keep, 14, GREEN, 3) + t(1000, y, 14, `${keep}%`, ink); }));
  })();

  // ── 3 · folders by size, darker where the code changes most
  const codebase = (() => {
    const ink = '#171a21', soft = '#5f6675', RAMP = ['#cce3fd', '#b6d5f8', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e'];
    const shade = (n) => Math.min(7, Math.floor(n / 6));
    const tree = { // folder: [file or folder, lines in hundreds, changes in 30 days]
      components: [['forms', 38, 9], ['table', 31, 4], ['search', 26, 22], ['chart', 22, 3], ['menu', 17, 2], ['icons', 14, 0]],
      'src/catalog': [['load.ts', 41, 14], ['filters', 34, 8], ['prices.ts', 26, 19], ['stock.ts', 20, 5]],
      tests: [['checkout', 44, 36], ['billing', 33, 25], ['login', 21, 17], ['helpers', 18, 12]],
      'src/billing': [['invoices', 39, 31], ['tax.ts', 27, 6], ['export.ts', 19, 28], ['refunds', 12, 10]],
      'src/checkout': [['retry.ts', 32, 47], ['cart', 28, 20], ['lock.ts', 14, 41], ['cards', 10, 26]],
      'src/accounts': [['login', 29, 15], ['roles.ts', 19, 3], ['sessions', 14, 7]],
      db: [['migrations', 33, 24], ['schema.sql', 16, 18]],
      emails: [['receipt', 18, 30], ['welcome', 13, 1]],
    };
    const sum = (items) => items.reduce((n, x) => n + x[1], 0), out = [];
    function lay(items, x, y, w, h, put) { // squarified: rows along the short side
      items = [...items].sort((a, b) => b[1] - a[1]); let total = sum(items);
      while (items.length) {
        const side = Math.min(w, h), area = (w * h) / total, worst = (n) => { const row = items.slice(0, n), s = sum(row) * area; return Math.max(...row.map((i) => Math.max((side * side * i[1] * area) / (s * s), (s * s) / (side * side * i[1] * area)))); };
        let n = 1; while (n < items.length && worst(n + 1) <= worst(n)) n++;
        const row = items.splice(0, n), s = sum(row), deep = (s * area) / side; let p = 0;
        row.forEach((i) => { const len = (side * i[1]) / s; w >= h ? put(i, x, y + p, deep, len) : put(i, x + p, y, len, deep); p += len; });
        if (w >= h) { x += deep; w -= deep; } else { y += deep; h -= deep; } total -= s;
      }
    }
    lay(Object.entries(tree).map(([name, files]) => [name, sum(files), files]), 36, 92, 716, 372, ([name, lines, files], x, y, w, h) => {
      out.push(r(x + 2, y + 2, w - 4, h - 4, '#eef1f5', 6) + t(x + 10, y + 19, 12.5, `${name} <tspan fill="${soft}" font-weight="400">${(lines / 10).toFixed(1)}k</tspan>`, ink, B));
      lay(files, x + 5, y + 26, w - 10, h - 31, ([file, , n], a, b, c, d) => { const s = shade(n); out.push(r(a + 1, b + 1, c - 2, d - 2, RAMP[s], 3) + (c > file.length * 6.4 + 10 && d > 16 ? t(a + 8, b + 15, 12, file, s > 3 ? '#ffffff' : '#12305c') : '')); });
    });
    const most = Object.entries(tree).flatMap(([f, files]) => files.map(([name, , n]) => [`${f.replace('src/', '')}/${name}`, n])).sort((a, b) => b[1] - a[1]).slice(0, 9);
    const names = ['checkout', 'billing', 'catalog', 'accounts', 'components', 'emails', 'db'], uses = [[0, 14, 6, 9, 21, 0, 4], [0, 0, 2, 7, 12, 8, 19], [0, 0, 0, 3, 26, 0, 11], [0, 0, 0, 0, 9, 5, 7], [0, 0, 0, 1, 0, 0, 0], [0, 3, 0, 2, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0]];
    return page('#ffffff', 800, 'Codebase map', head('Codebase map', '74,000 lines, darker where the last 30 days changed more', ink, soft)
      + t(770, 48, 13, '0', soft, END) + list(RAMP, (c, i) => r(778 + i * 26, 38, 25, 12, c, 2)) + t(992, 48, 13, '47 changes', soft) + out.join('')
      + t(778, 110, 15, 'Changed most', ink, B) + list(most, ([name, n], i) => t(778, 140 + i * 37, 13, name, ink, MONO) + t(1044, 140 + i * 37, 13, n, soft, END) + r(778, 147 + i * 37, 266, 6, '#eef1f5', 3) + r(778, 147 + i * 37, 266 * n / 47, 6, '#257de0', 3))
      + t(36, 512, 18, 'Who imports whom', ink, B) + t(36, 534, 13.5, 'Row uses column. Nothing points back at checkout, so it is safe to move first.', soft)
      + list(names, (n, i) => t(200 + i * 122 + 56, 566, 13, n, soft, MID) + t(36, 596 + i * 28, 13.5, n, ink, MONO) + list(uses[i], (u, j) => r(200 + j * 122, 578 + i * 28, 118, 24, u ? RAMP[Math.min(6, Math.ceil(u / 5))] : '#f4f6f9', 3) + (u ? t(259 + j * 122, 595 + i * 28, 12.5, u, u > 15 ? '#ffffff' : '#12305c', MID) : ''))));
  })();

  // ── 4 · one payment, step by step, with a card that does not answer
  const sequence = (() => {
    const ink = '#1a1d24', soft = '#626a79', X = { Browser: 100, Shop: 280, Redis: 460, Billing: 640, Cards: 830, Mail: 990 }, STEP = 31, y0 = 154, BAD = '#c9302c', GOOD = '#0a7d3c';
    const steps = [['Browser', 'Shop', 'POST /pay, key 8f2a'], ['Shop', 'Redis', 'lock order 1042'], ['Redis', 'Shop', 'locked for 30 s', 1], ['Shop', 'Billing', 'charge $84.00'], ['Billing', 'Cards', 'attempt 1'], ['Cards', 'Billing', 'no answer in 10 s', 1, BAD], ['Billing', 'Billing', 'save it, wait 2 s'], ['Billing', 'Cards', 'attempt 2, same key'], ['Cards', 'Billing', 'paid, once', 1, GOOD], ['Billing', 'Shop', 'receipt 77120', 1], ['Shop', 'Redis', 'unlock'], ['Shop', 'Mail', 'order.paid'], ['Shop', 'Browser', 'thank you, 12.4 s', 1]];
    const at = (i) => y0 + i * STEP, bar = (who, a, b) => r(X[who] - 5, at(a) - 5, 10, (b - a) * STEP + 10, '#cfd8e6', 3);
    const codes = [['402', 'Card declined', 'ask for another card'], ['409', 'Already charged', 'show the first receipt'], ['422', 'Field missing', 'the reply names it'], ['423', 'Order is locked', 'wait, then read it again'], ['429', 'Too many calls', 'slow down, see the header'], ['503', 'Back in a minute', 'retry, at most 3 times']];
    return page('#ffffff', 730, 'Checkout sequence', `<defs>${tip('s1', '#4b5566')}${tip('s2', BAD)}${tip('s3', GOOD)}</defs>` + head('Checkout sequence', 'One payment, a card that does not answer, and no second charge', ink, soft)
      + r(556, at(4) - 19, 350, STEP * 4 + 37, '#fff6e6', 8) + r(556, at(4) - 19, 8, STEP * 4 + 37, '#fff6e6', 0) + t(890, at(6) - 2, 13, 'Again, at most', '#8a5a00', `${B} ${END}`) + t(890, at(6) + 15, 13, '3 times', '#8a5a00', `${B} ${END}`)
      + list(Object.entries(X), ([name, x]) => path(`M${x} 122V${at(12) + 14}`, '#c5ccd8', 'stroke-width="1.5" stroke-dasharray="3 5"') + r(x - 58, 90, 116, 34, '#1f2937', 8) + t(x, 112, 14, name, '#ffffff', `${B} ${MID}`))
      + bar('Browser', 0, 12) + bar('Shop', 0, 12) + bar('Redis', 1, 2) + bar('Billing', 3, 9) + bar('Cards', 4, 5) + bar('Cards', 7, 8)
      + list(steps, ([a, b, text, back, tone], i) => {
        const y = at(i), dir = Math.sign(X[b] - X[a]), c = tone || '#4b5566', mark = `stroke-width="1.7" marker-end="url(#${tone === BAD ? 's2' : tone === GOOD ? 's3' : 's1'})" ${back ? 'stroke-dasharray="5 4"' : ''}`;
        const num = (x) => `<circle cx="${x}" cy="${y}" r="9" fill="${c}"/>` + t(x, y + 4, 11, i + 1, '#ffffff', `${B} ${MID}`);
        if (a === b) return path(`M${X[a] + 5} ${y - 6}h30v13h-28`, c, mark) + num(X[a] - 16) + t(X[a] + 44, y + 5, 13, text, ink);
        return path(`M${X[a] + 5 * dir} ${y}H${X[b] - 6 * dir}`, c, mark) + num(X[a] + 18 * dir) + t(X[a] + (dir > 0 ? 34 : -34), y - 6, 13, text, tone || ink, dir > 0 ? '' : END);
      })
      + t(36, 606, 18, 'What the shop says back', ink, B)
      + list(codes, ([n, name, what], i) => { const x = 36 + (i % 3) * 340, y = 624 + Math.floor(i / 3) * 46; return r(x, y, 328, 38, '#f3f5f8', 6) + t(x + 12, y + 24, 14, n, '#b4540a', `${B} ${MONO}`) + t(x + 50, y + 24, 13.5, name, ink, B) + t(x + 316, y + 24, 12, what, soft, END); }));
  })();

  // ── 5 · the tables behind an invoice
  const model = (() => {
    const ink = '#1b1e26', soft = '#6a7180', W = 206, ROW = 23, link = '#7b8699';
    const tables = {
      customers: [36, 94, 'id', 'email text', 'country char(2)', 'created_at time'], orders: [304, 94, 'id', 'customer_id', 'state text', 'total_cents int', 'placed_at time'],
      invoices: [572, 94, 'id', 'order_id', 'number text', 'due_on date', 'paid_at time'], payments: [840, 94, 'id', 'invoice_id', 'provider_ref text', 'state text', 'amount_cents int'],
      addresses: [36, 304, 'id', 'customer_id', 'line text', 'city text', 'zip text'], order_items: [304, 304, 'order_id', 'sku text', 'quantity int', 'price_cents int'],
      refunds: [572, 304, 'id', 'payment_id', 'amount_cents int', 'reason text', 'by text'], attempts: [840, 304, 'id', 'payment_id', 'try_no int', 'error_code text', 'at time'],
    };
    const was = { payments: 'was txn', attempts: 'was txn_log', invoices: 'was bill' }, y = (name, i) => tables[name][1] + 34 + i * ROW + 12;
    const card = (name) => { const [x, top, ...cols] = tables[name], hot = was[name]; return r(x, top, W, 40 + cols.length * ROW, '#ffffff', 8) + `<path d="M${x} ${top + 30}v-22q0-8 8-8h${W - 16}q8 0 8 8v22z" fill="${hot ? '#f2a600' : '#2d3a52'}"/>` + t(x + 12, top + 20, 14, name, hot ? '#231800' : '#ffffff', `${B} ${MONO}`) + (hot ? t(x + W - 10, top + 20, 12, hot, '#4a3500', END) : '')
      + list(cols, (c, i) => { const [col, type] = c.split(' '), key = col === 'id' ? 'key' : /_id$/.test(col) ? 'link' : ''; return t(x + 12, y(name, i) + 4, 13, col, ink, `${MONO} ${key ? B : ''}`) + t(x + W - 12, y(name, i) + 4, 12, type || key, key ? '#1b64be' : soft, END); }); };
    const many = (x, y1) => path(`M${x - 10} ${y1}l10-6M${x - 10} ${y1}h10M${x - 10} ${y1}l10 6`, link, 'stroke-width="1.6"'), one = (x, y1) => path(`M${x + 6} ${y1 - 5}v10`, link, 'stroke-width="1.6"');
    const side = (a, b) => { const x1 = tables[a][0] + W, x2 = tables[b][0], m = (x1 + x2) / 2; return path(`M${x1} ${y(a, 0)}H${m}V${y(b, 1)}H${x2 - 10}`, link, 'stroke-width="1.6"') + one(x1, y(a, 0)) + many(x2, y(b, 1)); };
    const down = (x, from, to) => path(`M${x} ${from}V${to - 10}M${x - 5} ${from + 6}h10M${x} ${to - 10}l-6 10M${x} ${to - 10}v10M${x} ${to - 10}l6 10`, link, 'stroke-width="1.6"');
    const plan = [['0042', 'New names as views', 'Old code keeps working', 'done'], ['0043', 'Write to both names', 'One release, then compare', 'now'], ['0044', 'Drop the old names', 'After a quiet week', 'next']];
    return page('#eceff3', 660, 'Billing data model', head('Billing data model', '8 tables, 3 of them get a new name without downtime', ink, soft)
      + r(882, 36, 14, 14, '#f2a600', 3) + t(902, 48, 13.5, 'renamed this week', soft)
      + side('customers', 'orders') + side('orders', 'invoices') + side('invoices', 'payments') + down(139, 226, 304) + down(407, 249, 304) + down(990, 249, 304)
      + path('M890 249v28H700v17M885 255h10M700 294l-6 10M700 294v10M700 294l6 10', link, 'stroke-width="1.6"') + Object.keys(tables).map(card).join('')
      + t(36, 512, 18, 'The order of the renames', ink, B)
      + list(plan, ([n, name, why, state], i) => { const x = 36 + i * 340; return r(x, 530, 328, 92, '#ffffff', 8) + t(x + 14, 556, 13, n, '#1b64be', `${B} ${MONO}`) + t(x + 314, 556, 13, state, state === 'done' ? '#0a7d3c' : state === 'now' ? '#9a5b00' : soft, `${B} ${END}`) + t(x + 14, 582, 15, name, ink, B) + t(x + 14, 604, 13.5, why, soft) + (i < 2 ? path(`M${x + 329} 576h9`, link, 'stroke-width="2"') : ''); }));
  })();

  // ── 6 · thirty days of uptime
  const reliability = (() => {
    const ink = '#eef2f5', soft = '#94a1ad', X = 64, Y = 168, DAY = 14.6, H = 250, down = { 9: 14, 17: 5, 23: 11 }, services = ['Gateway', 'Checkout', 'Billing', 'Catalog', 'Accounts', 'Mail'];
    const HEAT = ['#1c2a35', '#1f4468', '#2370cd', '#6aabf1', '#f0b45c', '#ec4647'];
    let left = 43; const pts = [[0, 43]]; for (let d = 1; d <= 29; d++) { if (down[d]) { pts.push([d, left]); left -= down[d]; } pts.push([d, left]); }
    const at = ([d, m]) => `${(X + d * DAY).toFixed(1)} ${(Y + H - (m / 45) * H).toFixed(1)}`, line = `M${pts.map(at).join('L')}`;
    const heat = (s, d) => { const bad = { 9: [2, 5, 5, 1, 1, 1], 17: [1, 2, 1, 1, 1, 4], 23: [5, 4, 2, 4, 3, 1] }[d]; return bad ? bad[s] : (s * 7 + d * 5 + (s * d) % 4) % 11 === 0 ? 2 : (s + d * 3) % 5 === 0 ? 1 : 0; };
    const events = [['27 Nov', 'Checkout and billing', 'A deploy without its migration', '14 min', 'Migrations now run first'], ['5 Dec', 'Mail', 'The sender refused our address', '5 min', 'A second sender stands by'], ['11 Dec', 'Everything', 'The certificate ran out', '11 min', 'Renews itself, warns at 14 days']];
    return page('#10171d', 690, 'Reliability', head('Reliability', '18 November to 17 December, against a target of 99.90%', ink, soft)
      + list([['99.93%', 'uptime'], ['13 min', 'left of 43'], ['3', 'incidents'], ['212 ms', 'for 95% of requests']], ([n, what], i) => { const x = [546, 670, 788, 880][i]; return t(x, 48, 22, n, ink, B) + t(x, 69, 13, what, soft); })
      + t(36, 124, 15, 'Minutes we may still be down', ink, B) + list([0, 15, 30, 45], (m) => r(X, Y + H - (m / 45) * H, 29 * DAY, 1, '#22303b', 0) + t(X - 8, Y + H - (m / 45) * H + 4, 12.5, m, soft, END))
      + `<path d="${line}L${at([29, 0])}L${at([0, 0])}Z" fill="#338ced" opacity=".14"/>` + path(line, '#519ced', 'stroke-width="2.2" stroke-linejoin="round"')
      + list([[9, 43, 'Deploy, 14 min'], [17, 29, 'Mail, 5 min'], [23, 24, 'Certificate, 11 min']], ([d, m, text]) => `<circle cx="${at([d, m]).split(' ')[0]}" cy="${at([d, m]).split(' ')[1]}" r="4.5" fill="#f0b45c"/>` + t(+at([d, m]).split(' ')[0] + 8, +at([d, m]).split(' ')[1] - 7, 13, text, '#dfe6ec'))
      + t(X, Y + H + 22, 12.5, '18 Nov', soft) + t(X + 29 * DAY, Y + H + 22, 12.5, '17 Dec', soft, END)
      + t(560, 124, 15, 'Errors by service and day', ink, B) + t(856, 124, 12.5, 'none', soft, END) + list(HEAT, (c, i) => r(864 + i * 20, 114, 19, 12, c, 2)) + t(992, 124, 12.5, 'over 5%', soft)
      + list(services, (s, i) => t(560, 162 + i * 27, 13.5, s, '#c8d1d9') + list([...Array(30).keys()], (d) => r(640 + d * 13.5, 146 + i * 27, 12, 23, HEAT[heat(i, d)], 2)))
      + t(560, 342, 15, 'Requests an hour, in thousands', ink, B) + list([...Array(48).keys()], (h) => { const v = 14 + 46 * Math.max(0, Math.sin(((h % 24) - 5) / 24 * Math.PI * 1.15)) + (h * 7 % 5); return r(560 + h * 10.1, 418 - v, 8, v, '#338ced', 2); }) + t(560, 440, 12.5, 'yesterday', soft) + t(802, 440, 12.5, 'today', soft)
      + t(36, 506, 18, 'What happened, and what changed', ink, B)
      + list(events, ([day, who, why, min, fix], i) => { const y = 524 + i * 44; return r(24, y, 1032, 38, '#18222b', 6) + t(36, y + 24, 13.5, day, soft) + t(108, y + 24, 14, who, ink, B) + t(290, y + 24, 13.5, why, '#c8d1d9') + t(640, y + 24, 14, min, '#f0b45c', B) + t(720, y + 24, 13.5, fix, '#c8d1d9'); }));
  })();

  // ── 7 · thirteen weeks, five tracks
  const roadmap = (() => {
    const ink = '#1a1d26', soft = '#626a7a', X = 150, WK = 69, ROW = 29, Y = 136, tracks = { Checkout: ['#257de0', 3], Billing: ['#00805f', 3], Platform: ['#b8480f', 3], Mobile: ['#6a4ce2', 2], Docs: ['#5b6475', 1] };
    const work = [[0, 0, 2.6, 'Retry fix', 1], [1, 2.9, 3, 'Saved cards'], [2, 6, 5, 'Pay in parts'], [3, 0, 3.4, 'Rename the tables', 0.6], [4, 3.8, 3.6, 'Invoice export'], [5, 7.8, 4.4, 'Tax for 12 countries'], [6, 0.6, 2.8, 'Postgres 17', 0.3], [7, 3.8, 5, 'One sign-in for everything'], [8, 9.2, 3.4, 'Second region'], [9, 2.9, 4.2, 'Apple Pay'], [10, 9, 3.9, 'Offline cart'], [11, 5.6, 6.6, 'New developer guide']];
    const place = (i) => Y + i * ROW, ends = (i) => [X + (work[i][1] + work[i][2]) * WK, X + work[i][1] * WK], colours = Object.values(tracks).flatMap(([c, n]) => Array(n).fill(c)); let row = 0;
    const wait = (a, b) => { const [x1] = ends(a), [, x2] = ends(b), y1 = place(a) + 13, y2 = place(b) + (b > a ? 1 : 25), x = x2 + 12; return path(`M${x1} ${y1}H${x}V${y2}`, '#9098a8', 'stroke-width="1.5" marker-end="url(#r1)"'); };
    const risks = [['Tax rules may change in April', 'Ship 4 countries first'], ['One person knows the sign-in code', 'Pair from week 4'], ['Second region doubles hosting', 'Decide on 1 May']];
    return page('#ffffff', 690, 'Spring roadmap', `<defs>${tip('r1', '#9098a8')}</defs>` + head('Spring roadmap', '13 weeks, 12 pieces of work, 3 dates we promised', ink, soft)
      + list([...Array(13).keys()], (w) => r(X + w * WK, 112, WK - 2, 374, w % 2 ? '#f8f9fb' : '#f1f3f7', 0) + t(X + w * WK + 8, 128, 12, `w${w + 10}`, soft)) + list(['March', 'April', 'May'], (m, i) => t(X + [0, 4.3, 8.6][i] * WK + 8, 104, 14, m, ink, B))
      + list(Object.entries(tracks), ([name, [c, n]]) => { const y = place(row); row += n; return r(36, y, 100, n * ROW - 4, c, 6, 'opacity=".12"') + t(48, y + 18, 14, name, ink, B); })
      + wait(0, 1) + wait(3, 4) + wait(6, 7) + wait(7, 10) + wait(4, 5)
      + list(work, ([i, from, len, name, done]) => { const x = X + from * WK, y = place(i), w = len * WK - 4; return r(x, y + 1, w, 24, colours[i], 5) + (done ? r(x, y + 21, w * done, 4, '#ffffff', 0, 'opacity=".65"') : '') + t(x + 10, y + 17.5, 13, name, '#ffffff', 'font-weight="600"'); })
      + path(`M${X + 2.6 * WK} 112V486`, '#ec4647', 'stroke-width="2"') + r(X + 2.6 * WK - 24, 94, 48, 18, '#d13334', 5) + t(X + 2.6 * WK, 107.5, 12, 'today', '#ffffff', `${B} ${MID}`)
      + list([[5.9, 'Cards live'], [7.5, 'Export live'], [12.2, 'Tax live']], ([w, name]) => `<path d="M${X + w * WK} 496l8 8-8 8-8-8z" fill="${ink}"/>` + t(X + w * WK + 14, 509, 13, name, ink, w > 12 ? `${B} ${END} transform="translate(-28)"` : B)) + t(48, 509, 14, 'Promised', ink, B)
      + t(36, 562, 18, 'What could go wrong', ink, B) + list(risks, ([a, b], i) => { const x = 36 + i * 340; return r(x, 580, 328, 70, '#f3f5f8', 8) + t(x + 14, 607, 14, a, ink, B) + t(x + 14, 631, 13.5, b, soft); }));
  })();

  // ── what the session in the demo makes from three of the others
  const exportsPage = (() => {
    const ink = '#171a21', soft = '#646c7b', blue = '#1f66d0', pill = (x, y, w, text, on) => r(x, y, w, 30, on ? '#171a21' : '#ffffff', 15) + t(x + w / 2, y + 20, 13, text, on ? '#ffffff' : ink, `${MID} font-weight="550"`);
    const paid = [['INV-2291', 'Northwind Bikes', '30 Nov', 'Card', '1,240.00'], ['INV-2288', 'Atelier Müller', '30 Nov', 'Transfer', '8,415.50'], ['INV-2284', 'Harbour Coffee', '29 Nov', 'Card', '312.00'], ['INV-2279', 'Casa Verde', '29 Nov', 'Card', '2,064.20'], ['INV-2275', 'Polar Books', '28 Nov', 'Transfer', '946.00'], ['INV-2270', 'Studio Ito', '28 Nov', 'Card', '5,180.00'], ['INV-2266', 'Lumen Dental', '27 Nov', 'Transfer', '3,702.75'], ['INV-2261', 'Fjord Supply', '27 Nov', 'Card', '728.40'], ['INV-2257', 'Rosa &amp; Sons', '26 Nov', 'Card', '1,995.00'], ['INV-2250', 'Kite School', '25 Nov', 'Transfer', '410.00']];
    const weeks = [38, 52, 47, 61, 58, 73, 66, 81, 77, 90, 84, 96];
    return page('#f3f4f7', 640, 'Invoice exports', r(0, 0, 190, 640, '#171c26', 0) + r(24, 26, 24, 24, '#ffb51f', 6) + t(58, 44, 16, 'Shop', '#ffffff', B)
      + list(['Orders', 'Products', 'Customers', 'Invoices', 'Exports', 'Settings'], (x, i) => (x === 'Exports' ? r(14, 74 + i * 38, 162, 32, '#2a3242', 7) : '') + t(30, 95 + i * 38, 14, x, x === 'Exports' ? '#ffffff' : '#9aa5b6', x === 'Exports' ? B : ''))
      + t(222, 50, 25, 'Exports', ink, `${B} letter-spacing="-.3"`) + t(222, 73, 14, 'Every paid invoice, by the day the money arrived', soft)
      + r(892, 30, 156, 40, blue, 9) + t(970, 55, 14.5, 'Download CSV', '#ffffff', `${B} ${MID}`)
      + pill(222, 94, 104, 'November', true) + pill(334, 94, 104, 'December') + pill(446, 94, 112, 'This quarter') + pill(566, 94, 108, 'Pick dates')
      + r(222, 140, 560, 342, '#ffffff', 12) + list(['Invoice', 'Customer', 'Paid on', 'How', 'Amount'], (x, i) => t([240, 340, 514, 594, 764][i], 166, 12.5, x, soft, i === 4 ? END : ''))
      + list(paid, ([n, who, day, how, sum], i) => { const y = 197 + i * 29.5; return (i % 2 ? '' : r(230, y - 19, 544, 28, '#f6f7fa', 6)) + t(240, y, 13, n, blue, MONO) + t(340, y, 13.5, who, ink) + t(514, y, 13.5, day, ink) + t(594, y, 13.5, how, soft) + t(764, y, 13.5, sum, ink, `${END} font-variant-numeric="tabular-nums"`); })
      + r(800, 140, 248, 150, '#ffffff', 12) + t(820, 168, 13, 'Paid in November', soft) + t(820, 206, 30, '$482,310.45', ink, `${B} letter-spacing="-.5"`) + t(820, 232, 13.5, '1,204 invoices, rounded once', soft) + r(820, 250, 208, 8, '#e3e8f0', 4) + r(820, 250, 179, 8, '#00966f', 4) + t(820, 277, 12.5, '86% paid within 14 days', soft)
      + r(800, 306, 248, 176, '#ffffff', 12) + t(820, 334, 13, 'Paid each week, in thousands', soft) + list(weeks, (v, i) => r(820 + i * 17.6, 456 - v, 14, v, i === 11 ? blue : '#a9c6ef', 3)) + t(820, 473, 12, 'September', soft) + t(1028, 473, 12, 'now', soft, END)
      + t(222, 522, 16, 'Earlier exports', ink, B) + list([['October 2026', '1,131 rows', 'sent to accounts'], ['September 2026', '1,078 rows', 'sent to accounts'], ['August 2026', '1,102 rows', 'downloaded']], ([a, b, c], i) => r(222 + i * 279, 538, 268, 64, '#ffffff', 10) + t(238 + i * 279, 564, 14, a, ink, B) + t(238 + i * 279, 586, 13, `${b}, ${c}`, soft)));
  })();

  return { 'Invoice exports': exportsPage, 'System architecture': architecture, 'Business model': business, 'Codebase map': codebase, 'Checkout sequence': sequence, 'Billing data model': model, Reliability: reliability, 'Spring roadmap': roadmap };
})();
