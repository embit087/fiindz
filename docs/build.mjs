// npm run docs → site/docs/*.html: the guide (GUIDE.md, one page for each title) and the reference (MANUAL.md, one page for
// each section). Only the markdown these two files use is understood: headings, lists, tables, code, pictures, links.
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const out = new URL('../site/docs/', import.meta.url), read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const slug = (s) => s.toLowerCase().replace(/`/g, '').replace(/[^\p{L}\p{N} -]/gu, '').trim().replace(/ /g, '-');

// ── the pages
const GROUPS = { Windows: 'Reference', 'Finding a terminal tab': 'Terminal', 'Continuing a past session': 'Terminal', Usage: 'Terminal', 'Stopping servers': 'Terminal', 'Opening tabs': 'Terminal', 'Active codebases': 'Terminal',
  'Option+F panel': 'In depth', 'Tabs in their own window': 'In depth', 'Groups: one window at a time': 'In depth', Artifacts: 'In depth', 'Frames, and sharing them': 'In depth', 'How it decides': 'In depth',
  'What leaves your computer': 'Reference', 'What works with what': 'Reference', Files: 'Reference' };
const NAMES = { Windows: 'On Windows', Usage: 'All commands', 'Option+F panel': 'The panel', 'Groups: one window at a time': 'Groups of tabs', Files: 'Files and settings' };
const pages = [];
const here = (text) => text.replace(/\]\((?:GUIDE|MANUAL)\.md#/g, '](#').replaceAll('](../site/docs/img/', '](img/'); // on GitHub they are two files, and the pictures are in the site
for (const m of here(read('GUIDE.md')).matchAll(/<!-- ([^·]+) · (\S+) -->\n# (.+)\n([\s\S]*?)(?=\n<!-- |$)/g)) pages.push({ group: m[1], id: m[2], title: m[3], text: m[4] });
const manual = here(read('MANUAL.md')).split(/\n(?=## )/).slice(1).map((s) => { const [head, ...rest] = s.split('\n'), name = head.slice(3); return { group: GROUPS[name], id: slug(name), title: NAMES[name] || name, text: rest.join('\n').replace(/^### /gm, '## ') }; });
for (const g of new Set(Object.values(GROUPS))) pages.push(...Object.keys(GROUPS).filter((n) => GROUPS[n] === g).map((n) => manual.find((p) => p.id === slug(n))));
if (pages.some((p) => !p?.group) || manual.some((p) => !p.group)) throw new Error('a section of MANUAL.md has no place in GROUPS');
for (const p of pages) p.heads = [...p.text.replace(/^```[\s\S]*?^```/gm, '').matchAll(/^## (.+)$/gm)].map((m) => ({ title: m[1], id: slug(m[1]) }));
const to = (href) => { // #a-title leads to the page or the heading with that title
  if (!href.startsWith('#')) return href.startsWith('../') ? `https://github.com/embit087/fiindz/blob/main/${href.slice(3)}` : href;
  const id = href.slice(1), page = pages.find((p) => p.id === id); if (page) return `${id}.html`;
  const holder = pages.find((p) => p.heads.some((h) => h.id === id)); if (!holder) throw new Error(`nothing is called ${href}`); return `${holder.id}.html#${id}`;
};

// ── markdown
// A key, such as `⌘M`, `↩`, `esc` or `Ctrl+Enter`, is shown as a key and not as code: the symbols are too small in a code font.
const KEY = /^(?:[⌘⌥⇧⌃]*(?:[A-Z0-9]|↩|⌫|⌦|⇥|↑|↓|←|→|⎋)|esc|(?:Ctrl|Alt|Shift|Win)(?:\+(?:[A-Z0-9]|Enter|Backspace|Delete|Tab|Space|Esc|↑|↓|←|→))*)$/;
const inline = (s) => s.split(/(`[^`]+`)/).map((part) => !(part.startsWith('`') && part.length > 1) ? esc(part) : KEY.test(part.slice(1, -1)) ? `<kbd>${esc(part.slice(1, -1))}</kbd>` : `<code${part.length < 34 ? ' class="one"' : ''}>${esc(part.slice(1, -1))}</code>`).join('')
  .replace(/\[((?:[^\]]|<code.*?<\/code>)+)\]\(([^)]+)\)/g, (_, text, href) => `<a href="${to(href)}">${text}</a>`).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
function html(text) {
  const lines = text.split('\n'), o = []; let i = 0;
  const list = (depth) => { // "- " or "1. ", and one more level two spaces in
    const pad = ' '.repeat(depth), tag = /^\s*\d+\. /.test(lines[i]) ? 'ol' : 'ul', items = [];
    while (i < lines.length && new RegExp(`^${pad}(- |\\d+\\. )`).test(lines[i])) { let body = inline(lines[i++].slice(depth).replace(/^(- |\d+\. )/, '')); if (new RegExp(`^${pad}  +(- |\\d+\\. )`).test(lines[i] || '')) body += list(depth + 2); items.push(`<li>${body}</li>`); }
    return `<${tag}>${items.join('')}</${tag}>`;
  };
  while (i < lines.length) {
    const l = lines[i]; let m;
    if (!l.trim()) { i++; continue; }
    if (l.startsWith('```')) { const code = [], sh = l === '```sh' ? ' class="sh"' : ''; while (!lines[++i].startsWith('```')) code.push(lines[i]); i++; o.push(`<pre tabindex="0"${sh}><code>${esc(code.join('\n'))}</code></pre>`); }
    else if ((m = l.match(/^(##+) (.+)$/))) { o.push(`<h${m[1].length} id="${slug(m[2])}"><a href="#${slug(m[2])}">${inline(m[2])}</a></h${m[1].length}>`); i++; }
    else if ((m = l.match(/^!\[(.*)\]\((.+)\)$/))) { o.push(`<img src="${m[2]}" alt="${esc(m[1])}" loading="lazy">`); i++; }
    else if (l.startsWith('|')) {
      const rows = []; while (lines[i]?.startsWith('|')) rows.push(lines[i++].replace(/^\||\|\s*$/g, '').split(/(?<!\\)\|/).map((c) => inline(c.trim())));
      o.push(`<div class="table"><table><thead><tr>${rows[0].map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.slice(2).map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
    } else if (/^(- |\d+\. )/.test(l)) o.push(list(0));
    else { const p = []; while (i < lines.length && lines[i].trim() && !/^(```|##|\||- |\d+\. |!\[)/.test(lines[i])) p.push(lines[i++]); if (!p.length) p.push(lines[i++]); o.push(`<p>${inline(p.join(' '))}</p>`); }
  }
  return o.join('\n');
}

// ── the files
const home = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8'), logo = home.match(/<a class="logo"[\s\S]*?<\/a>/)[0].replace('href="#"', 'href="../index.html"');
const plain = (s) => s.replace(/<pre[\s\S]*?<\/pre>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&(amp|lt|gt|quot);/g, (_, n) => ({ amp: '&', lt: '<', gt: '>', quot: '"' })[n]).replace(/\s+/g, ' ').trim();
for (const f of readdirSync(out)) if (f.endsWith('.html')) rmSync(new URL(f, out));
const groups = [...new Set(pages.map((p) => p.group))], index = [];
pages.forEach((p, n) => {
  const body = html(p.text), about = plain(body).slice(0, 150).replace(/\s\S*$/, ''), before = pages[n - 1], after = pages[n + 1];
  index.push({ t: p.title, g: p.group, u: `${p.id}.html`, x: plain(body.split(/<h2/)[0]) }, ...body.split(/(?=<h2 id=)/).slice(1).map((s) => ({ t: plain(s.match(/<h2.*?<\/h2>/)[0]), g: p.title, u: `${p.id}.html#${s.match(/id="([^"]+)"/)[1]}`, x: plain(s.replace(/<h2.*?<\/h2>/, '')) })));
  writeFileSync(new URL(`${p.id}.html`, out), `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.title)} · fiindz</title>
<meta name="description" content="${esc(about)}">
<meta name="color-scheme" content="light dark">
<link rel="canonical" href="https://fiindz.com/docs/${p.id}">
<link rel="icon" href="../icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="docs.css">
</head>
<body>
<a class="skip" href="#text">Skip to the text</a>
<header>${logo}<div class="systems" role="group" aria-label="Keys of your system"><button type="button" data-system-is="mac">macOS</button><button type="button" data-system-is="windows">Windows</button></div><nav aria-label="Site"><a href="what-is-fiindz.html" aria-current="true">Manual</a><a href="https://github.com/embit087/fiindz">GitHub</a></nav></header>
<div class="frame">
<aside>
<label class="find"><input id="find" type="search" placeholder="Search" aria-label="Search the manual" autocomplete="off" spellcheck="false"><kbd>⌘K</kbd></label>
<div id="hits" hidden></div>
<details class="toc" open><summary>All pages</summary>
<nav aria-label="Manual">${groups.map((g) => `<h2>${g}</h2><ul>${pages.filter((x) => x.group === g).map((x) => `<li><a href="${x.id}.html"${x === p ? ' aria-current="page"' : ''}>${esc(x.title)}</a>${x === p && x.heads.length ? `<ul>${x.heads.map((h) => `<li><a href="#${h.id}">${inline(h.title)}</a></li>`).join('')}</ul>` : ''}</li>`).join('')}</ul>`).join('\n')}</nav>
</details>
</aside>
<main id="text"${['install', 'windows'].includes(p.id) ? ' data-as-it-is' : ''}>
<h1>${esc(p.title)}</h1>
${body}
<nav class="next" aria-label="More">${before ? `<a href="${before.id}.html"><small>Previous</small>${esc(before.title)}</a>` : '<span></span>'}${after ? `<a href="${after.id}.html"><small>Next</small>${esc(after.title)}</a>` : ''}</nav>
</main>
</div>
<script src="../system.js"></script>
<script src="index.js"></script>
<script src="docs.js"></script>
</body>
</html>
`);
});
// a phone draws ↩ as a blue emoji unless the page asks for the text form
for (const f of readdirSync(out)) if (f.endsWith('.html')) { const u = new URL(f, out); writeFileSync(u, readFileSync(u, 'utf8').replace(/[↩↗✳](?!\uFE0E)/g, '$&\uFE0E')); }
writeFileSync(new URL('index.js', out), `const INDEX = ${JSON.stringify(index)};\n`);
console.log(`${pages.length} pages in site/docs, ${index.length} places to find`);
