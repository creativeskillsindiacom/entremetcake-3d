import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { state } from './scene.js';
import { FLAVORS } from './flavors.js';
import { cutPoint, surfacePoint, WEDGE } from './cake.js';

const WORDS = ['GLAZE', 'MOUSSE', 'HEART', 'BASE'];

// Callouts per chapter. p = point in the cake's local space (see cake.js),
// b/s = label + line (functions get the active flavor).
const COLLAR = { pearl: 'Pearls pressed round the base', chop: 'Chopped nuts round the base', flake: 'Toasted coconut round the base' };

const HOTSPOTS = [
  [
    { p: surfacePoint(-1.2, 0.35, 1.0), side: 'left', b: () => 'MIRROR GLAZE', s: (f) => (f.finish === 'mirror' ? 'Poured over the frozen cake' : 'Velvet-sprayed at −18°C') },
    { p: surfacePoint(Math.PI + 0.35, 0.7, 1.15), side: 'right', b: () => 'HAND-PLACED DECOR', s: (f) => f.decor.map(([t]) => t).filter((t, i, a) => a.indexOf(t) === i).join(' · ') },
    { p: surfacePoint(1.5, 1.02, 0.1), side: 'right', b: () => 'THE COLLAR', s: (f) => COLLAR[f.collar.kind] },
  ],
  [
    { p: cutPoint(0.88, 0.78), side: 'left', b: () => 'MOUSSE', s: (f) => f.mousseName },
    { p: cutPoint(0.99, 0.99), side: 'right', b: () => 'GLAZE SHELL', s: () => 'A millimetre of shine' },
    { p: cutPoint(0.95, 0.35), side: 'left', b: () => 'SET IN A MOULD', s: () => 'Sharp edges, no seams' },
  ],
  [
    { p: cutPoint(0.45, 0.38), side: 'left', b: () => 'INSERT · JELLY', s: (f) => f.insertName },
    { p: cutPoint(0.5, 0.59), side: 'right', b: () => 'INSERT · CRÉMEUX', s: (f) => f.insert2Name || 'Silky crémeux' },
    { p: cutPoint(0.2, 0.5), side: 'left', b: () => 'SERVED COLD', s: () => 'Best at 4–8°C' },
  ],
  [
    { p: cutPoint(0.45, 0.165), side: 'left', b: () => 'CRUNCH', s: (f) => f.crunchName },
    { p: cutPoint(0.55, 0.07), side: 'right', b: () => 'BASE', s: (f) => f.baseName },
    { p: cutPoint(0.9, 0.02), side: 'left', b: () => 'BUILT UPSIDE DOWN', s: () => 'Base goes in last, sits first' },
  ],
];

export function createStory(exp, lenis) {
  const section = document.querySelector('.story');
  const chapters = [...section.querySelectorAll('.chapter')];
  const railBtns = [...section.querySelectorAll('.cr-btn')];
  const cur = section.querySelector('.cb-cur');
  const fill = section.querySelector('.cb-track i');
  const backdrop = section.querySelector('.story-backdrop');
  const copy = section.querySelector('.story-copy');
  const layer = section.querySelector('.hotspots');
  let chapter = -1;

  // build hotspot DOM
  const spots = HOTSPOTS.map((list) => list.map((h) => {
    const el = document.createElement('div');
    el.className = 'hs';
    el.innerHTML = `<i class="hs-line"></i><i class="hs-dot"></i><div class="hs-card"><b></b><span></span></div>`;
    layer.appendChild(el);
    return { ...h, el, v: h.p, line: el.querySelector('.hs-line'), card: el.querySelector('.hs-card'), a: 0 };
  }));

  let labelFor = -1;
  function refreshLabels() {
    if (labelFor === state.active) return;
    labelFor = state.active;
    const f = FLAVORS[state.active];
    spots.flat().forEach((h) => {
      h.card.querySelector('b').textContent = h.b(f);
      h.card.querySelector('span').textContent = h.s(f);
      h.cw = 0;
    });
  }
  refreshLabels();

  gsap.set(chapters, { autoAlpha: 0, y: 40 });
  gsap.set(copy, { autoAlpha: 0 });

  function setChapter(c) {
    if (c === chapter) return;
    const prev = chapter;
    chapter = c;
    cur.textContent = String(c + 1).padStart(2, '0');
    railBtns.forEach((b, i) => b.classList.toggle('is-on', i === c));
    chapters.forEach((el, i) => el.classList.toggle('is-on', i === c));
    if (prev >= 0) gsap.to(chapters[prev], { autoAlpha: 0, y: c > prev ? -40 : 40, duration: 0.45, ease: 'power2.in', overwrite: true });
    gsap.fromTo(chapters[c], { autoAlpha: 0, y: c > prev ? 50 : -50 }, { autoAlpha: 1, y: 0, duration: 0.8, delay: prev >= 0 ? 0.25 : 0, ease: 'expo.out', overwrite: true });
    gsap.fromTo(chapters[c].querySelectorAll('h2, .lede'), { clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 -20% 0)', duration: 0.9, delay: 0.3, stagger: 0.1, ease: 'expo.out' });
    backdrop.textContent = WORDS[c];
    gsap.fromTo(backdrop, { autoAlpha: 0, xPercent: 6 }, { autoAlpha: 1, xPercent: 0, duration: 1, ease: 'expo.out' });
  }
  setChapter(0);

  railBtns.forEach((b, i) => b.addEventListener('click', () => {
    const top = section.offsetTop;
    const span = section.offsetHeight - innerHeight;
    lenis.scrollTo(top + span * ((i + 0.35) / 4), { duration: 1.4 });
  }));

  ScrollTrigger.create({
    trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true,
    onUpdate: (s) => {
      state.heroOut = s.progress;
      gsap.set(copy, { autoAlpha: gsap.utils.clamp(0, 1, (s.progress - 0.6) / 0.35) });
    },
  });
  ScrollTrigger.create({
    trigger: section, start: 'top top', end: 'bottom bottom',
    onUpdate: (s) => {
      state.story = s.progress;
      fill.style.width = `${Math.max(0.06, s.progress) * 100}%`;
      setChapter(Math.min(3, Math.floor(s.progress * 4)));
    },
  });

  // place hotspots on the active bag each frame
  exp.onFrame(() => {
    const bag = exp.bags[state.active];
    if (!bag) return;
    const vis = state.mode === 'site' ? gsap.utils.clamp(0, 1, (state.heroOut - 0.85) / 0.15) * (1 - Math.min(1, state.storyOut * 3)) : 0;
    const local = (state.story * 4) % 1;
    const inChapter = gsap.utils.clamp(0, 1, Math.min(local / 0.08, (0.65 - local) / 0.08));
    refreshLabels();
    const on = chapters[Math.max(0, chapter)];
    const copyRight = Math.max(on.querySelector('h2').getBoundingClientRect().right, on.querySelector('.lede').getBoundingClientRect().right);
    const mobile = innerWidth < 760;
    spots.forEach((list, c) => list.forEach((h, k) => {
      const target = c === chapter ? vis * inChapter : 0;
      h.a += (target - h.a) * 0.15;
      if (h.a < 0.01) { if (h.el.style.opacity !== '0') h.el.style.opacity = '0'; return; }
      const s = exp.project(bag, h.v);
      h.el.style.opacity = h.a.toFixed(3);
      h.el.style.transform = `translate(${s.x}px, ${s.y}px)`;
      const len = mobile ? 0 : 70;
      const cw = h.cw || (h.cw = h.card.offsetWidth || 220);
      let side = h.side;
      // never run under the chapter rail or over the chapter copy
      if (side === 'right' && s.x + len + cw + 8 > innerWidth - 175) side = 'left';
      if (side === 'left' && s.x - len - cw - 8 < copyRight + 16) side = 'right';
      const dir = side === 'left' ? -1 : 1;
      const dy = (k - 1) * 64; // stack the three cards vertically
      const ax = dir * len, ay = dy;
      h.line.style.width = `${Math.hypot(ax, ay)}px`;
      h.line.style.transform = `rotate(${Math.atan2(ay, ax)}rad)`;
      h.card.style.left = side === 'left' ? 'auto' : `${len + 8}px`;
      h.card.style.right = side === 'left' ? `${len + 8}px` : 'auto';
      h.card.style.top = `${dy}px`;
    }));
  });
}

export function createStorm() {
  ScrollTrigger.create({
    trigger: '.storm', start: 'top bottom', end: 'top 20%',
    onUpdate: (s) => { state.storyOut = s.progress; },
  });
  ScrollTrigger.create({
    trigger: '.storm', start: 'top 70%', end: 'bottom bottom',
    onUpdate: (s) => { state.storm = s.progress; },
  });
  gsap.from('.storm-title span', {
    yPercent: 60, autoAlpha: 0, stagger: 0.12, ease: 'expo.out', duration: 1.2,
    scrollTrigger: { trigger: '.storm', start: 'top 40%' },
  });
  // stop rendering WebGL once the opaque shop covers the canvas
  ScrollTrigger.create({
    trigger: '.wall', start: 'top top',
    onEnter: () => { state.visible = false; },
    onLeaveBack: () => { state.visible = true; },
  });
}
