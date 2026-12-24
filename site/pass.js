// The first screen: one card on its way from you to Ada, and between you the server. The card is drawn twice, clear below the wall and
// locked inside of it, at the same place. So what is behind the edge of the wall is locked, to the pixel. The mouse moves it, a finger
// drags it or taps, and the arrow keys do. By itself it goes there and back twice, and then waits half way in.
{
  const $ = (s) => document.querySelector(s), pass = $('#pass'), wall = $('.wall'), tells = $('#tells'), cards = [...document.querySelectorAll('[data-card]')], [clear, shut] = cards, who = [...document.querySelectorAll('.who li')];
  const still = matchMedia('(prefers-reduced-motion: reduce)'), BARS = [34, 48, 41, 62, 55, 74, 66, 58, 82, 71, 100], TEXT = { t: 'Revenue, November', n: '$482,310', d: 'with tax, on the day it was paid' }, SAME = 'the same number for Ada';
  const SAYS = ['The data, what was decided, and the commands. All in one card.', 'The server passes it on, locked. It has no key.', 'Ada opens it on her computer, and gets the same number.'];
  const CODE = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789+/', any = () => CODE[Math.floor(Math.random() * CODE.length)];
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  for (const c of cards) { const bars = el('div', 'bars'); bars.append(...BARS.map((h) => { const b = el('i'); b.style.height = `${h}%`; return b; })); c.append(el('p', 't', TEXT.t), el('p', 'n', TEXT.n), bars, el('p', 'd', TEXT.d)); }

  // ── locked: other letters and other bars, a few of them new with every step of the way
  const lines = ['t', 'n', 'd'].map((k) => ({ e: shut.querySelector(`.${k}`), now: [...TEXT[k]].map(any) })), noise = [...shut.querySelectorAll('i')]; let last = -1;
  function scramble(all) {
    for (const l of lines) { l.now = l.now.map((c) => (all || Math.random() < 0.22 ? any() : c)); l.e.textContent = l.now.join(''); }
    for (const b of noise) if (all || Math.random() < 0.3) b.style.height = `${18 + Math.random() * 82}%`;
  }

  // ── where it is: 0 with you, 1 with Ada. It follows its goal like something on a spring
  let at = 0.27, speed = 0, goal = at, far = [1, 1], down = false, side = -1, been = false, before = 0, frame = 0, seen = false, trip = null, trips = 0, later, held = null;
  const measure = () => { const p = pass.getBoundingClientRect(), w = wall.getBoundingClientRect(); down = w.width > p.width * 0.9;
    // the middle of the room on both sides of the wall. On a phone a name stands above and below
    const mid = clear.offsetTop, NAME = 24; far = down ? [mid - (NAME + w.top - p.top) / 2, (w.bottom - p.top + p.height - NAME) / 2 - mid] : Array(2).fill((p.width + w.width) / 4); draw(true);
  };
  function draw(all) {
    const move = (at - 0.5) * 2 * far[at < 0.5 ? 0 : 1], lean = still.matches || down ? 0 : Math.max(-3, Math.min(3, speed * 1.5)), step = Math.floor(at * 70);
    for (const c of cards) c.style.transform = `translate(-50%, -50%) translate${down ? 'Y' : 'X'}(${move.toFixed(2)}px) rotate(${lean.toFixed(3)}deg)`;
    if (all || step !== last) { last = step; scramble(all); }
    const now = at < 0.24 ? 0 : at > 0.76 ? 2 : 1; if (now === 2 !== been && now !== 1) { been = now === 2; const d = clear.querySelector('.d'); d.textContent = been ? SAME : TEXT.d; clear.classList.toggle('same', been); }
    if (now === side) return; side = now;
    who.forEach((x, i) => x.classList.toggle('on', i === now)); tells.textContent = SAYS[now]; tells.getAnimations().forEach((a) => a.cancel()); if (!still.matches) tells.animate([{ opacity: 0, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.7,.2,1)' });
    pass.setAttribute('aria-valuetext', SAYS[now]);
  }
  const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
  function tick(t) {
    const dt = Math.min(0.032, (t - before) / 1000 || 0.016); before = t; frame = 0;
    if (trip) { const x = (t - (trip.since ??= t)) / trip.lasts; goal = trip.from + (trip.to - trip.from) * ease(Math.min(1, x)); if (x >= 1) { const { then } = trip; trip = null; later = setTimeout(then, 1500); } }
    if (still.matches) { at = goal; speed = 0; } else for (let i = 0; i < 2; i++) { speed += ((goal - at) * 150 - speed * 21) * dt / 2; at += speed * dt / 2; }
    const rests = !trip && Math.abs(goal - at) < 0.0004 && Math.abs(speed) < 0.002; if (rests) { at = goal; speed = 0; pass.setAttribute('aria-valuenow', Math.round(at * 100)); }
    draw(); if (!rests && seen) go();
  }
  const go = () => { if (!frame) frame = requestAnimationFrame(tick); };
  const to = (x) => { goal = Math.max(0, Math.min(1, x)); go(); };

  // ── by itself
  const travel = (x, lasts, then) => { trip = { from: goal, to: x, lasts, then }; before = performance.now(); go(); };
  const next = () => { if (!seen || held || still.matches) return; if (trips >= 4) { travel(0.27, 1500, () => {}); return; } trips++; travel(goal > 0.5 ? 0 : 1, 3400, next); };
  const mine = () => { clearTimeout(later); trip = null; };
  const alone = (ms) => { clearTimeout(later); later = setTimeout(() => { trips = 2; next(); }, ms); };

  // ── by hand
  const place = (e) => { const p = pass.getBoundingClientRect(); const by = down ? e.clientY - p.top - p.height / 2 : e.clientX - p.left - p.width / 2; return (by / far[by < 0 ? 0 : 1] + 1) / 2; };
  pass.addEventListener('pointermove', (e) => { if (held) to(held.at + place(e) - held.from); else if (e.pointerType === 'mouse') { mine(); to(place(e)); } });
  pass.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') return; mine(); held = { from: place(e), at, y: e.clientY, x: e.clientX }; });
  const drop = (e) => { // a tap sends it to the other side; after a drag it goes to the side that is nearer
    if (!held) return; const tap = e.type === 'pointerup' && Math.hypot(e.clientX - held.x, e.clientY - held.y) < 8, there = held.at > 0.5; held = null; to(tap ? (there ? 0 : 1) : at + speed * 0.25 > 0.5 ? 1 : 0); alone(6000);
  };
  pass.addEventListener('pointerup', drop); pass.addEventListener('pointercancel', drop);
  pass.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'mouse') return; to(at > 0.5 ? 1 : 0); alone(4000); });
  pass.addEventListener('keydown', (e) => { const by = { ArrowRight: 0.25, ArrowDown: 0.25, ArrowLeft: -0.25, ArrowUp: -0.25, Home: -1, End: 1 }[e.key]; if (!by || e.metaKey || e.ctrlKey || e.altKey) return; e.preventDefault(); mine(); to(goal + by); });

  new ResizeObserver(measure).observe(pass);
  new IntersectionObserver(([x]) => { seen = x.isIntersecting; if (seen) { before = performance.now(); go(); if (!trip && !still.matches) { clearTimeout(later); later = setTimeout(() => { if (trips) return next(); trips = 1; travel(0, 1300, next); }, 1400); } } else mine(); }, { threshold: 0.35 }).observe(pass);
}
