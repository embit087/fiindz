// The sample artifacts of the demo, drawn small: title → { bg, svg }
const PAGES = (() => {
  const t = (x, y, s, text, fill = '#1c2330', more = '') => `<text x="${x}" y="${y}" font-size="${s}" fill="${fill}" ${more}>${text}</text>`;
  const r = (x, y, w, h, fill, rx = 5) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}"/>`;
  const B = 'font-weight="650"', page = (bg, body) => ({ bg, svg: `<svg viewBox="0 0 720 520" preserveAspectRatio="xMidYMin meet" font-family="ui-sans-serif, system-ui, sans-serif">${body}</svg>` });

  const bar = (x, y, w, fill, name) => r(x, y, w, 34, fill) + t(x + 12, y + 22, 13.5, name, '#fff', 'font-weight="550"');
  const roadmap = page('#ffffff',
    t(44, 70, 31, 'Spring roadmap', '#182033', B) + t(44, 97, 15, 'Three tracks, March to May', '#5d6778')
    + ['March', 'April', 'May'].map((m, i) => r(168 + i * 172, 118, 168, 362, i % 2 ? '#f6f7f9' : '#eff1f5', 0) + t(182 + i * 172, 142, 13.5, m, '#5d6778', B)).join('')
    + ['Checkout', 'Billing', 'Platform'].map((m, i) => t(44, 199 + i * 88, 15, m, '#182033', B)).join('')
    + bar(176, 158, 150, '#2f57c8', 'Retry fix') + bar(270, 197, 196, '#5b7fe0', 'Saved cards')
    + bar(176, 246, 218, '#0d7468', 'New tables') + bar(404, 285, 190, '#3b9a8c', 'Invoice export')
    + bar(250, 334, 130, '#a14a1c', 'Postgres 17') + bar(392, 373, 276, '#c77245', 'One login for everything'));

  const ups = [62, 60, 64, 58, 61, 57, 60, 55, 59, 96, 148, 120, 84, 70, 66, 63, 60, 58, 61, 57, 55, 58, 54, 56, 52, 55, 53, 51, 54, 50];
  const line = ups.map((v, i) => `${i ? 'L' : 'M'}${(44 + i * 21.8).toFixed(1)} ${116 + v}`).join('');
  const budget = page('#0e1621',
    t(44, 68, 27, 'Error budget', '#eef3f8', B) + t(44, 94, 15, 'Last 30 days, all services', '#8fa0b3')
    + t(676, 76, 42, '99.93%', '#eef3f8', `${B} text-anchor="end"`) + t(676, 102, 15, 'target 99.90%', '#8fa0b3', 'text-anchor="end"')
    + [0, 1, 2, 3].map((i) => r(44, 136 + i * 50, 632, 1, '#1e2a39', 0)).join('') + `<path d="M44 218h632" stroke="#f0885c" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round"/>`
    + `<path d="${line}L676.2 312H44Z" fill="#4aa3ff" opacity=".13"/><path d="${line}" fill="none" stroke="#5fb0ff" stroke-width="3" stroke-linejoin="round"/>`
    + t(285, 268, 14, 'Bad deploy, 14 minutes', '#b8c6d6') + t(44, 338, 13.5, '18 Nov', '#8fa0b3') + t(676, 338, 13.5, '17 Dec', '#8fa0b3', 'text-anchor="end"'));

  const box = (x, y, name, sub, fill = '#e9edfb', ink = '#1d2c5e') => r(x, y, 150, 72, fill, 9) + t(x + 75, y + 32, 15.5, name, ink, `${B} text-anchor="middle"`) + t(x + 75, y + 53, 12.5, sub, ink, 'text-anchor="middle" opacity=".75"');
  const arrow = (d) => `<path d="${d}" fill="none" stroke="#7a869c" stroke-width="2.4" marker-end="url(#tip)"/>`;
  const flow = page('#fbfcfe',
    '<defs><marker id="tip" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0l10 5-10 5z" fill="#7a869c"/></marker></defs>'
    + t(44, 68, 29, 'Checkout flow', '#182033', B) + t(44, 95, 15, 'From cart to receipt, with the retry', '#5d6778')
    + arrow('M194 166h76') + arrow('M420 166h76') + arrow('M571 202v60') + arrow('M496 300h-76') + arrow('M345 264v-58') + arrow('M571 336v50')
    + box(44, 130, 'Cart', 'items and total') + box(270, 130, 'Take the lock', 'one per order') + box(496, 130, 'Charge', 'card or wallet')
    + box(496, 264, 'Saved?', 'record the attempt', '#fdf0df', '#6b4310') + box(270, 264, 'Wait 2 s', 'then try again', '#fbe6e1', '#7a2a1a') + box(496, 388, 'Receipt', 'by email', '#dff3ea', '#134d38')
    + t(450, 290, 13, 'no', '#5d6778') + t(582, 364, 13, 'yes', '#5d6778'));

  const item = (y, done, name) => r(44, y, 22, 22, done ? '#1f7a4d' : '#d5ded7', 5) + (done ? `<path d="M49 ${y + 11}l5 5 8-10" fill="none" stroke="#fff" stroke-width="2.6"/>` : '') + t(80, y + 17, 16, name, done ? '#6b786f' : '#1d2a22');
  const list = page('#f1f5f2',
    t(44, 70, 29, 'First week', '#16241b', B) + t(44, 97, 15, 'For a new engineer, in this order', '#5c6b61')
    + t(44, 150, 14, 'Monday', '#5c6b61', B) + item(166, 1, 'Laptop, accounts, hello to everyone') + item(200, 1, 'Run the shop on your own machine')
    + t(44, 264, 14, 'Tuesday', '#5c6b61', B) + item(280, 1, 'Fix one typo and ship it') + item(314, 0, 'Sit next to support for an hour')
    + t(44, 378, 14, 'By Friday', '#5c6b61', B) + item(394, 0, 'Close your first real bug') + item(428, 0, 'Tell us what confused you'));

  const code = (y, n, name, what) => r(44, y, 632, 46, (y - 128) / 50 % 2 ? '#181b26' : '#202432', 6) + t(62, y + 29, 16, n, '#ffb27a', `${B} font-family="ui-monospace, Menlo, monospace"`) + t(140, y + 29, 15.5, name, '#eceef6', B) + t(350, y + 29, 14.5, what, '#a7adc2');
  const codes = page('#14161f',
    t(44, 68, 28, 'API error codes', '#f3f4fa', B) + t(44, 95, 15, 'What each one means and what to do', '#a7adc2')
    + [['402', 'Card declined', 'Ask for another card'], ['409', 'Already charged', 'Show the first receipt'], ['422', 'Field missing', 'The reply names it'], ['423', 'Order is locked', 'Wait, then read it again'], ['429', 'Too many calls', 'Slow down, see the header'], ['503', 'Back in a minute', 'Retry, at most 3 times']].map((x, i) => code(128 + i * 50, ...x)).join(''));

  return { 'Spring roadmap': roadmap, 'Checkout flow': flow, 'Error budget': budget, 'First week': list, 'API error codes': codes };
})();
