// node brand/build.mjs → the logo files, all from the one drawing below.
// The idea: the two i's are two eyes. Letters are one 20 wide stroke; an eye is 34 across, so the two nearly touch.
import { writeFileSync } from 'node:fs';
const RED = '#DA2C1B', IVORY = '#FFF6E6', INK = '#1B1210', SUN = '#FFC928';
const to = (f, s) => writeFileSync(new URL(f, import.meta.url), s.replace(/\n\s+/g, '\n') + '\n');
const eye = (cx, cy, r, ring, look = [5, 3]) => `${ring ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${INK}"/>` : ''}<circle cx="${cx}" cy="${cy}" r="${ring ? r - 4.5 : r}" fill="#fff"/>
  <g class="pupil"><circle cx="${cx + look[0]}" cy="${cy + look[1]}" r="${r * 0.45}" fill="${INK}"/></g>`;
export const letters = `<path fill="none" stroke="currentColor" stroke-width="20" d="M18 100V40a22 22 0 0 1 22-22h8M0 52h46M70 100V42M106 100V42M144 100V42M144 74a22 22 0 0 1 44 0v26M252 100V8"/>
  <circle cx="233" cy="71" r="19" fill="none" stroke="currentColor" stroke-width="20"/>
  <path fill="currentColor" d="M276 42h48v17l-23 21h23v20h-49V83l23-21h-22z"/>`;
export const wordmark = (color, ring) => `<g color="${color}">${letters}</g>${eye(70, 20, 17, ring, ring ? [3, 2] : [5, 3])}${eye(106, 20, 17, ring, ring ? [3, 2] : [5, 3])}`;
const look = `<style>
  @keyframes look{0%,18%,100%{transform:none}24%,46%{transform:translateX(-10px)}52%,70%{transform:translate(-5px,-8px)}76%{transform:none}}
  .pupil{animation:look 7s ease-in-out infinite}@media(prefers-reduced-motion:reduce){.pupil{animation:none}}</style>`;
const svg = (w, h, box, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${box}" role="img" aria-label="fiindz">${body}</svg>`;
const mark = `<rect width="128" height="128" rx="30" fill="${RED}"/><g fill="${IVORY}"><path d="M32 74h22v54H32zM74 74h22v54H74z"/></g>${eye(43, 45, 20)}${eye(85, 45, 20)}`;

to('wordmark-on-red.svg', svg(648, 200, '0 0 324 100', wordmark(IVORY, false)));
to('wordmark-on-light.svg', svg(648, 200, '0 0 324 100', wordmark(INK, true)));
to('icon.svg', svg(128, 128, '0 0 128 128', mark));
to('../site/icon.svg', svg(128, 128, '0 0 128 128', mark));
to('banner.svg', svg(1200, 380, '0 0 1200 380', `${look}<rect width="1200" height="380" rx="28" fill="${RED}"/><g transform="translate(276 90) scale(2)">${wordmark(IVORY, false)}</g>`));
console.log('wrote brand/*.svg and site/icon.svg');
