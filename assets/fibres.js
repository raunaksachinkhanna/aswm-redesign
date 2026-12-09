'use strict';
// Fig. 1, the fibre field (index.html). Short strokes of wool fibre drift along a swirling current, painted in a
// night-sky palette (ultramarine, cobalt, chrome yellow, white) in the spirit of Van Gogh's brushwork. The pointer
// stirs a vortex; "Card the fibres" straightens them into parallel lines, as a carding machine does before spinning.
// Inputs: canvas size, pointer position (or none), card blend k in [0, 1], time. Edge cases: zero-size canvas draws
// nothing; reduced motion paints one still frame and never loops; the loop pauses off screen and in hidden tabs;
// device pixel ratio is capped at 2 so a 4K phone does not draw 4x the pixels. Without JavaScript the section stays
// hidden. Decorative: the canvas is aria-hidden and the button is a real, labelled toggle.

// n = 1. Time O(1), auxiliary space O(1). Flow direction in radians at (x, y), time t (ms), card blend k, pointer
// (px, py) with radius r (px < 0 means no pointer). Trade-off: summed sines instead of Perlin noise: no table, no
// allocation, smooth enough for strokes this short.
function angleAt(x, y, t, k, px, py, r) {
  const swirl = Math.sin(x * 0.0042 + t * 0.00021) * 2.1 + Math.cos(y * 0.0051 - t * 0.00016) * 2.1
    + Math.sin((x + y) * 0.0023 + t * 0.0001) * 1.4;
  let a = swirl * (1 - k) + Math.sin(y * 0.045) * 0.12 * k;
  if (px >= 0 && r > 0) {
    const dx = x - px, dy = y - py, w = Math.exp(-(dx * dx + dy * dy) / (r * r));
    a = a * (1 - w) + (Math.atan2(dy, dx) + Math.PI / 2 + 0.35) * w;
  }
  return a;
}
// n = 1. Time O(1), auxiliary space O(1). Fibres for a w x h CSS-pixel field: about one per 260 px², capped so a
// large monitor stays under 2,400 strokes and a phone gets a few hundred. Invalid or empty sizes give 0.
const countFor = (w, h) => (w > 0 && h > 0 && Number.isFinite(w * h) ? Math.min(2400, Math.max(0, Math.round(w * h / 260))) : 0);

if (typeof module !== 'undefined') module.exports = {angleAt, countFor};

if (typeof document !== 'undefined') {
const section = document.querySelector('.fibres'), canvas = section && section.querySelector('canvas'), button = section && section.querySelector('button');
if (canvas && canvas.getContext) {
  const ctx = canvas.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NIGHT = 'rgba(14,24,72,', INKS = ['#f2b705', '#f6e7a8', '#2f5bb7', '#9db4ff', '#f4f1e8'];
  let w = 0, h = 0, dpr = 1, fibres = [], px = -1, py = -1, k = 0, target = 0, running = false, seen = false, frame = 0;
  // n = fibres. Time O(n), auxiliary space O(n). Reseeds every fibre at a random point with a random life and ink.
  const seed = () => { fibres = Array.from({length: countFor(w, h)}, () => ({x: Math.random() * w, y: Math.random() * h, age: Math.random() * 90, life: 60 + Math.random() * 120, ink: Math.floor(Math.random() * INKS.length)})); };
  // n = 1. Time O(w x h) for the clear, auxiliary space O(1). Matches the backing store to the element's size.
  const size = () => {
    const r = canvas.getBoundingClientRect(); dpr = Math.min(devicePixelRatio || 1, 2); w = r.width; h = r.height;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = NIGHT + '1)'; ctx.fillRect(0, 0, w, h); ctx.lineCap = 'round'; seed();
  };
  // n = fibres. Time O(n), auxiliary space O(1): one path per ink, so five stroke() calls a frame however many
  // fibres. A translucent night wash each frame leaves trails like wet paint.
  const step = t => {
    k += (target - k) * 0.04;
    ctx.fillStyle = NIGHT + (still ? '0.02)' : '0.07)'); ctx.fillRect(0, 0, w, h);
    ctx.lineWidth = 1.7;
    for (let ink = 0; ink < INKS.length; ink++) {
      ctx.strokeStyle = INKS[ink]; ctx.beginPath();
      for (const f of fibres) {
        if (f.ink !== ink) continue;
        const a = angleAt(f.x, f.y, t, k, px, py, 140), nx = f.x + Math.cos(a) * 1.6, ny = f.y + Math.sin(a) * 1.6;
        ctx.moveTo(f.x, f.y); ctx.lineTo(nx, ny); f.x = nx; f.y = ny;
        if (++f.age > f.life || nx < 0 || ny < 0 || nx > w || ny > h) { f.x = Math.random() * w; f.y = Math.random() * h; f.age = 0; }
      }
      ctx.stroke();
    }
  };
  const loop = t => { if (!running) return; step(t); frame = requestAnimationFrame(loop); };
  const start = () => { if (!running && !still && seen && !document.hidden) { running = true; frame = requestAnimationFrame(loop); } };
  const stop = () => { running = false; cancelAnimationFrame(frame); };
  // n = 1. Time O(steps x fibres), auxiliary space O(1). Reduced motion: paint a still picture of the current state.
  const paint = () => { k = target; for (let i = 0; i < 160; i++) step(i * 16); };

  section.hidden = false;
  size();
  if (still) paint();
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; seen ? start() : stop(); }).observe(canvas);
  document.addEventListener('visibilitychange', () => document.hidden ? stop() : start());
  new ResizeObserver(() => { const r = canvas.getBoundingClientRect(); if (Math.abs(r.width - w) > 1 || Math.abs(r.height - h) > 1) { size(); if (still) paint(); } }).observe(canvas);
  canvas.addEventListener('pointermove', e => { const r = canvas.getBoundingClientRect(); px = e.clientX - r.left; py = e.clientY - r.top; });
  canvas.addEventListener('pointerleave', () => { px = py = -1; });
  button.addEventListener('click', () => {
    target = target ? 0 : 1;
    button.setAttribute('aria-pressed', String(target === 1));
    button.textContent = target ? 'Let them swirl' : 'Card the fibres';
    if (still) paint();
  });
}
}
