import gsap from 'gsap';
import { FLAVORS, CAKE_PRICE, CAKE_SIZE } from './flavors.js';
import { state } from './scene.js';
import { crunch, tick } from './sound.js';

export function applyTheme(i) {
  const f = FLAVORS[i];
  const r = document.documentElement.style;
  r.setProperty('--c', f.color);
  r.setProperty('--deep', f.deep);
  r.setProperty('--glow', f.glow);
  r.setProperty('--ink', '#ffffff');
  r.setProperty('--accent', f.accent);
  document.querySelector('meta[name=theme-color]').setAttribute('content', f.deep);
}

export function createHero(exp) {
  const N = FLAVORS.length;
  const section = document.querySelector('.hero');
  const stage = section.querySelector('.hero-stage');
  const title = section.querySelector('.hero-title');
  const num = section.querySelector('.hero-num');
  const tag = section.querySelector('.hero-tag');
  const apBtn = section.querySelector('.autoplay');
  const apRing = apBtn.querySelector('svg');
  const prog = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  prog.setAttribute('cx', 20); prog.setAttribute('cy', 20); prog.setAttribute('r', 18);
  prog.classList.add('prog');
  apRing.appendChild(prog);

  const AUTOPLAY_MS = 5200;
  let autoplay = true;
  let apT = 0;
  let inView = true;
  let hover = false;

  function renderTitle(i, dir = 1) {
    const f = FLAVORS[i];
    title.setAttribute('aria-label', f.name);
    title.innerHTML = f.lines.map((l) => `<span class="ln"><span>${l}</span></span>`).join('');
    gsap.fromTo(title.querySelectorAll('.ln > span'), { yPercent: 110 * dir, rotate: 4 * dir }, { yPercent: 0, rotate: 0, duration: 0.8, stagger: 0.08, ease: 'expo.out' });
    num.textContent = String(i + 1).padStart(2, '0');
    tag.textContent = `${f.tag}  ·  ${CAKE_SIZE}  ·  $${CAKE_PRICE}`;
    gsap.fromTo(tag, { autoAlpha: 0, y: 10 }, { autoAlpha: 0.85, y: 0, duration: 0.8, delay: 0.15, ease: 'expo.out' });
    gsap.fromTo(num, { autoAlpha: 0, x: 30 * dir }, { autoAlpha: 1, x: 0, duration: 0.7, ease: 'expo.out' });
  }

  function go(i, dir = 1, instant = false) {
    i = ((i % N) + N) % N;
    if (i === state.active && !instant) return;
    state.active = i;
    state.zoom = 0;
    applyTheme(i);
    exp.theme(i, instant);
    renderTitle(i, dir);
    apT = 0;
    tick();
  }

  section.querySelector('.prev').addEventListener('click', () => go(state.active - 1, -1));
  section.querySelector('.next').addEventListener('click', () => go(state.active + 1, 1));
  window.addEventListener('keydown', (e) => {
    if (!inView || state.mode !== 'site') return;
    if (e.key === 'ArrowLeft') go(state.active - 1, -1);
    if (e.key === 'ArrowRight') go(state.active + 1, 1);
  });

  function setAutoplay(on) {
    autoplay = on;
    apBtn.setAttribute('aria-pressed', on);
    apT = 0;
  }
  apBtn.addEventListener('click', () => setAutoplay(!autoplay));

  // drag / swipe to browse, click to zoom
  let down = null;
  stage.addEventListener('pointerdown', (e) => {
    down = { x: e.clientX, y: e.clientY, moved: false, id: e.pointerId };
  });
  window.addEventListener('pointermove', (e) => {
    state.pointer.set((e.clientX / innerWidth) * 2 - 1, -((e.clientY / innerHeight) * 2 - 1));
    if (!down || e.pointerId !== down.id) return;
    const dx = e.clientX - down.x;
    if (!down.moved && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(e.clientY - down.y)) {
      down.moved = true;
      state.dragging = true;
      stage.classList.add('dragging');
      stage.setPointerCapture?.(e.pointerId);
    }
    if (down.moved) state.drag = -dx / Math.min(260, innerWidth * 0.25);
  });
  const up = (e) => {
    if (!down || (e && e.pointerId !== down.id)) return;
    if (down.moved) {
      const step = Math.round(state.drag);
      state.dragging = false;
      if (step !== 0) {
        // keep pose continuity: shift active and leave the residual drag to ease back
        const keep = state.drag - step;
        go(state.active + step, Math.sign(step));
        state.drag = keep;
      }
      gsap.to(state, { drag: 0, duration: 0.6, ease: 'expo.out' });
      crunch(0.4);
    } else {
      // click: zoom on the center cake and slide its slice out
      const cx = Math.abs(down.x - innerWidth / 2) < innerWidth * 0.12;
      if (cx) { state.zoom = state.zoom ? 0 : 1; crunch(0.7); }
      else go(state.active + (down.x > innerWidth / 2 ? 1 : -1), down.x > innerWidth / 2 ? 1 : -1);
    }
    stage.classList.remove('dragging');
    down = null;
  };
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  stage.addEventListener('mouseenter', () => (hover = true));
  stage.addEventListener('mouseleave', () => (hover = false));

  // autoplay progress ring
  gsap.ticker.add((time, deltaMs) => {
    const running = autoplay && inView && !hover && !down && state.mode === 'site' && state.intro >= 1 && state.zoom === 0;
    if (running) apT += deltaMs;
    const p = Math.min(1, apT / AUTOPLAY_MS);
    prog.style.strokeDashoffset = 113 * (1 - p);
    if (p >= 1) go(state.active + 1, 1);
  });

  return {
    go,
    setInView(v) { inView = v; },
    intro() {
      gsap.fromTo(state, { intro: 0 }, { intro: 1, duration: 2.0, ease: 'power3.out' });
      gsap.from(['.hint', '.arrow', '.autoplay', '.hero-num'], { autoAlpha: 0, y: 20, duration: 0.9, stagger: 0.08, delay: 0.6, ease: 'expo.out' });
      gsap.from('.topbar > *', { autoAlpha: 0, y: -20, duration: 0.9, stagger: 0.1, delay: 0.2, ease: 'expo.out' });
      renderTitle(state.active, 1);
    },
  };
}
