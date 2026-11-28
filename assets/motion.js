'use strict';
// Motion layer. Decorative only: skipped entirely for reduced motion, and every page works without it.
// Adds .motion (and .motion-fine on mouse or trackpad devices) to <html> for assets/motion.css.
(() => {
  const root = document.documentElement;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || root.classList.contains('motion-ready')) return;
  root.classList.add('motion-ready');
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  root.classList.add('motion');
  if (fine) root.classList.add('motion-fine');
  const SVG = 'http://www.w3.org/2000/svg';

  // n = words in the headline. Time O(n), auxiliary space O(n). Trade-off: one span pair per word so each
  // word can rise on its own; the heading keeps its full text as its accessible name.
  function splitHeadline(h1) {
    const label = [...h1.childNodes].map(n => n.nodeName === 'BR' ? ' ' : n.textContent).join('');
    h1.setAttribute('aria-label', label.replace(/\s+/g, ' ').trim());
    let i = 0;
    const stack = [h1];
    while (stack.length) {
      const node = stack.pop();
      for (const child of [...node.childNodes]) {
        if (child.nodeType === 1 && child.tagName !== 'BR') { stack.push(child); continue; }
        if (child.nodeType !== 3 || !child.textContent.trim()) continue;
        const frag = document.createDocumentFragment();
        for (const part of child.textContent.split(/(\s+)/)) {
          if (!part) continue;
          if (/^\s+$/.test(part)) { frag.append(part); continue; }
          const outer = document.createElement('span'), inner = document.createElement('span');
          outer.className = 'w'; outer.setAttribute('aria-hidden', 'true');
          inner.textContent = part; inner.style.setProperty('--i', i++);
          outer.append(inner); frag.append(outer);
        }
        child.replaceWith(frag);
      }
    }
    h1.classList.add('words');
  }

  // n = threads drawn (fixed: 21 warp + 9 weft). Time O(n), auxiliary space O(n). Trade-off: plain SVG
  // strokes animated by CSS keyframes, so no script runs per frame once the threads are in place.
  function weave(picture) {
    const wrap = document.createElement('span');
    wrap.className = 'loom-wrap';
    picture.replaceWith(wrap); wrap.append(picture);
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', 'loom'); svg.setAttribute('viewBox', '0 0 100 56');
    svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true');
    const add = (tag, attrs) => {
      const el = document.createElementNS(SVG, tag);
      for (const k in attrs) el.setAttribute(k, attrs[k]);
      svg.append(el); return el;
    };
    for (let x = 0, k = 0; x <= 100; x += 5, k++)
      add('line', {x1: x, y1: 0, x2: x, y2: 56, pathLength: 1, style: `--d:${1.1 + k * 0.035}s`});
    for (let y = 6, k = 0; y < 56; y += 6, k++)
      add('path', {d: k % 2 ? `M100 ${y}H0` : `M0 ${y}H100`, pathLength: 1, style: `--d:${1.7 + k * 0.12}s`});
    add('rect', {class: 'shuttle', x: 0, y: 52.6, width: 4, height: 1.6, rx: 0.8});
    wrap.append(svg);
    picture.closest('figure').classList.add('woven');
  }

  // n = 1 pointer event. Time O(1), auxiliary space O(1). Trade-off: at most one layout read and one style
  // write per frame per element, so the position stays right after scrolling. Mouse only: touch and pen skip it.
  // Edge cases: zero-size element (no write), pointer leaving mid-frame (frame cancelled, effect reset).
  function follow(el, write) {
    let frame = 0, last = null;
    el.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      last = e;
      if (!frame) frame = requestAnimationFrame(() => {
        frame = 0;
        const box = el.getBoundingClientRect();
        if (box.width && box.height) write(el, (last.clientX - box.left) / box.width, (last.clientY - box.top) / box.height);
      });
    });
    el.addEventListener('pointerleave', () => { cancelAnimationFrame(frame); frame = 0; write(el, null, null); });
  }

  const hero = document.querySelector('.hero');
  const h1 = hero && hero.querySelector('h1');
  if (h1) splitHeadline(h1);
  const picture = hero && hero.querySelector('figure picture');
  if (picture) weave(picture);

  if (!fine) return;
  if (hero) follow(hero, (el, x, y) => {
    if (x === null) { el.style.setProperty('--glow', 0); return; }
    el.style.setProperty('--px', (x * 100).toFixed(1) + '%');
    el.style.setProperty('--py', (y * 100).toFixed(1) + '%');
    el.style.setProperty('--glow', 1);
  });
  for (const card of document.querySelectorAll('.families > a')) follow(card, (el, x, y) => {
    el.style.setProperty('--rx', x === null ? '0deg' : ((0.5 - y) * 7).toFixed(2) + 'deg');
    el.style.setProperty('--ry', x === null ? '0deg' : ((x - 0.5) * 9).toFixed(2) + 'deg');
  });
  for (const btn of document.querySelectorAll('.btn')) follow(btn, (el, x, y) => {
    el.style.setProperty('--mx', x === null ? '0px' : ((x - 0.5) * 10).toFixed(1) + 'px');
    el.style.setProperty('--my', x === null ? '0px' : ((y - 0.5) * 8).toFixed(1) + 'px');
  });
})();
