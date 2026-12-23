// What stands beside the list in the panel for a frame, a letter or a comparison: one small page, the same on macOS and on
// Windows. Somebody else may have written the words, so nothing in it can run, load or lead anywhere.
export const GROUND = '#262b38'; // both panels know it too, and show it until the page has been drawn
const INK = '#e4e5e9',
  FAINT = '#9a9ea8',
  ACCENT = '#7dcfd6',
  GOOD = '#8ccc87',
  START = '#ffb51f',
  BAD = '#f28078';
const MONO = 'ui-monospace,"SF Mono","Cascadia Mono",Consolas,monospace';
const STYLE = `
:root{color-scheme:dark}
html{background:${GROUND}}
body{margin:0;padding:36px 44px 72px;color:${INK};font:20px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;overflow-wrap:anywhere;cursor:default}
section+section{margin-top:32px}
h2{margin:0 0 9px;font:500 16px/1.4 ${MONO};color:${FAINT}}
p,ul{margin:0;padding:0;white-space:pre-wrap}
ul{list-style:none}
li{position:relative;padding-left:30px}
li+li{margin-top:7px}
li::before{content:"·";position:absolute;left:8px;color:${FAINT}}
small{font-size:17px;color:${FAINT}}
.came p{font-size:26px;line-height:1.35;font-weight:500;color:${ACCENT}}
.code p,.code li{font:17.5px/1.6 ${MONO}}
i{font-style:normal;white-space:nowrap}
.same li::before,li.same::before,li.set::before,li.here::before{content:"✓";left:4px;color:${GOOD}}
li.different::before{content:"≠";left:5px;color:${START}}
li.missing::before{content:"−";left:6px;color:${BAD}}
li.unknown::before{content:"?";left:6px;color:${FAINT}}
.said p{font-size:24px;line-height:1.4;font-weight:500}
section.head{margin-top:56px}section.head:first-child{margin-top:0}
.head p{font:500 16px/1.4 ${MONO}}
.head+section{margin-top:16px}
.start p{color:${START}}.good p{color:${GOOD}}.bad p{color:${BAD}}.faint p{color:${FAINT}}.accent p{color:${ACCENT}}
::-webkit-scrollbar{width:14px}
::-webkit-scrollbar-thumb{border:4px solid transparent;border-radius:7px;background:#5d6372;background-clip:padding-box}
`.replace(/\n/g, '');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const text = (s) => esc(s).replace(/(^|\s)(-[\w-]+)/g, '$1<i>$2</i>'); // an option stays in one piece: WebKit ends a line between the two - of --tax
const item = (i) =>
  `<li${i.state ? ` class="${esc(i.state)}"` : ''}>${esc(i.what)} ${text(i.name)}${i.note ? ` <small>${text(i.note)}</small>` : ''}${i.fix ? `<br><small>${text(i.fix)}</small>` : ''}</li>`;

// blocks: what show.mjs makes of a frame, a letter and a comparison
// title: for one that stands in a browser by itself, where a line would get too long to read
export function besidePage(blocks, title = '') {
  const body = blocks
    .map((b) => {
      const inside = b.items
        ? `<ul>${b.items.map(item).join('')}</ul>`
        : b.list
          ? `<ul>${b.lines.map((l) => `<li>${text(l)}</li>`).join('')}</ul>`
          : b.lines.map((l) => `<p>${text(l)}</p>`).join('');
      const looks = [b.kind, b.ink].filter(Boolean).join(' ');
      return `<section${looks && ` class="${esc(looks)}"`}>${b.title ? `<h2>${esc(b.title)}</h2>` : ''}${inside}</section>`;
    })
    .join('\n');
  return `<!doctype html>\n<html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">${title && `<title>${esc(title)}</title>`}<style>${STYLE}${title && 'body{max-width:820px;margin:0 auto}'}</style></head><body>\n${body}\n</body></html>\n`;
}
