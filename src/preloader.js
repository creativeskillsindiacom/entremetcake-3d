import gsap from 'gsap';
import { state } from './scene.js';
import { crunch } from './sound.js';

const STATUS = [
  [0, 'TEMPERING CHOCOLATE'],
  [0.2, 'WHIPPING THE MOUSSE'],
  [0.45, 'SETTING THE INSERT'],
  [0.7, 'GLAZING'],
  [0.92, 'CUTTING THE FIRST SLICE'],
];

// Swirl of shards + a cake being glazed while assets load, then a burst reveal.
export function createPreloader() {
  const el = document.getElementById('preloader');
  const num = el.querySelector('.pl-num');
  const bar = el.querySelector('.pl-bar i');
  const status = el.querySelector('.pl-status');
  const shown = { v: 0 };
  let target = 0;
  const start = performance.now();
  const MIN_MS = 2200;

  const ticker = () => {
    // the counter can't run ahead of a minimum cinematic duration
    const timeCap = Math.min(1, (performance.now() - start) / MIN_MS);
    const goal = Math.min(target, timeCap);
    shown.v += (goal - shown.v) * 0.08;
    if (goal - shown.v < 0.002) shown.v = goal;
    state.load = shown.v;
    const pct = Math.round(shown.v * 100);
    num.textContent = String(pct).padStart(3, '0');
    bar.style.transform = `scaleX(${shown.v})`;
    for (let i = STATUS.length - 1; i >= 0; i--) if (shown.v >= STATUS[i][0]) { status.textContent = STATUS[i][1]; break; }
  };
  gsap.ticker.add(ticker);

  return {
    set(p) { target = Math.max(target, p); },
    finish() {
      target = 1;
      return new Promise((resolve) => {
        const wait = () => {
          if (shown.v >= 0.999) {
            gsap.ticker.remove(ticker);
            num.textContent = '100';
            state.mode = 'burst';
            crunch(1);
            const tl = gsap.timeline({ onComplete: () => { state.mode = 'site'; resolve(); } });
            tl.to(el.querySelectorAll('.pl-top, .pl-bottom'), { autoAlpha: 0, y: 20, duration: 0.5, ease: 'power2.in' }, 0)
              .to(el.querySelector('.pl-word'), { scale: 1.4, autoAlpha: 0, duration: 0.9, ease: 'power3.in' }, 0)
              .to(state, { burst: 1, duration: 1.1, ease: 'power3.in' }, 0.1);
          } else requestAnimationFrame(wait);
        };
        wait();
      });
    },
  };
}
