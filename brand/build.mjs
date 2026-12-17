// node brand/build.mjs → the logo files, all from the one drawing below.
// The idea: you searched, and the two i's are the match. Letters: Martian Mono (OFL), weight 620, on its 700 unit grid.
import { writeFileSync } from 'node:fs';
const MATCH = '#FFB51F', INK = '#14171A', LIGHT = '#E9ECEF';
const F = 'M394 0H246V-478H113V-611H246V-655Q246-756 304-811Q363-866 469-866Q570-866 629-817Q687-769 693-679H555Q543-709 522-723Q501-738 470-738Q433-738 413-716Q394-694 394-652V-611H621V-478H394Z';
const I = 'M130-611H458V-133H639V0H130V-133H311V-478H130ZM376-688Q330-688 304-712Q279-736 279-780Q279-824 304-848Q330-872 376-872Q423-872 448-848Q474-824 474-780Q474-736 448-712Q423-688 376-688Z';
const N = 'M95 0V-611H243V-558H278Q299-592 335-610Q371-629 417-629Q479-629 523-600Q567-572 590-518Q614-465 614-390V0H467V-353Q467-421 438-456Q410-491 355-491Q299-491 271-456Q243-421 243-353V0Z';
const D = 'M290 16Q215 16 161-23Q106-63 76-135Q45-207 45-305Q45-404 76-476Q106-548 161-588Q215-627 290-627Q336-627 374-607Q412-588 430-554H465V-848H613V0H465V-57H430Q412-24 374-4Q336 16 290 16ZM331-117Q399-117 436-166Q474-216 474-306Q474-395 436-444Q399-494 331-494Q264-494 226-444Q189-395 189-305Q189-216 226-166Q264-117 331-117Z';
const Z = 'M108-611H592V-373L218-146V-131H592V0H108V-238L482-464V-480H108Z';
const at = (x, d) => `<path transform="translate(${x})" d="${d}"/>`;
export const box = '105 -1000 3995 1128';
export const word = (color) => `<g fill="${color}">${at(0, F)}${at(2100, N)}${at(2800, D)}${at(3500, Z)}</g><path fill="${MATCH}" d="M748-1000h1366v1128H748z"/><g fill="${INK}">${at(700, I)}${at(1400, I)}</g>`;
const svg = (w, h, view, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${view}" role="img" aria-label="fiindz">${body}</svg>\n`;
const mark = `<rect width="128" height="128" rx="26" fill="${MATCH}"/><g fill="${INK}" transform="translate(-45.5 98) scale(.0763)">${at(700, I)}${at(1400, I)}</g>`;
const to = (file, text) => writeFileSync(new URL(file, import.meta.url), text);

to('wordmark-on-dark.svg', svg(708, 200, box, word(LIGHT)));
to('wordmark-on-light.svg', svg(708, 200, box, word(INK)));
to('icon.svg', svg(128, 128, '0 0 128 128', mark));
to('../site/icon.svg', svg(128, 128, '0 0 128 128', mark));
to('banner.svg', svg(1200, 340, '0 0 1200 340', `<rect width="1200" height="340" rx="20" fill="#1A1D23"/><svg x="300" y="85" width="600" height="170" viewBox="${box}">${word(LIGHT)}</svg>`));
console.log('wrote brand/*.svg and site/icon.svg');
