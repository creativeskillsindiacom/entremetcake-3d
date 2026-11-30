import gsap from 'gsap';
import { FLAVORS, CAKE_PRICE, CAKE_SIZE } from './flavors.js';
import { tick, crunch } from './sound.js';

// The Vitrine: cakes on a glass shelf. Drag the shelf or the wheel to browse,
// run the cursor through cakes to make them wobble, tap one to spin it and
// reveal the sliced side.
export function createRack({ thumbs, backThumbs, onTaste }) {
  const N = FLAVORS.length;
  const viewport = document.querySelector('.rack-viewport');
  const track = document.querySelector('.rack-track');
  const ticks = document.querySelector('.rw-ticks');
  const ruler = document.querySelector('.rw-ruler');
  const count = document.querySelector('.rw-count');
  document.querySelector('.rack-count').textContent = String(N).padStart(2, '0');

  const hangs = FLAVORS.map((f, i) => {
    const el = document.createElement('div');
    el.className = 'hang';
    el.style.setProperty('--fc', f.color);
    el.innerHTML = `
      <div class="swing">
        <div class="spinner">
          <img class="front" src="${thumbs[i]}" alt="${f.name} entremet" draggable="false" />
          <img class="back" src="${backThumbs[i]}" alt="${f.name}, sliced" draggable="false" />
        </div>
        <span class="tag">${String(i + 1).padStart(2, '0')}</span>
        <i class="stand"></i>
      </div>
      <div class="meta">
        <span class="mono">${String(i + 1).padStart(2, '0')} / ${String(N).padStart(2, '0')}</span>
        <h3>${f.lines.join('<br>')}</h3>
        <p class="rk-price mono">${CAKE_SIZE} · $${CAKE_PRICE}</p>
        <a class="taste" href="#flavors">TASTE IT →</a>
      </div>`;
    track.appendChild(el);
    el.querySelector('.taste').addEventListener('click', (e) => { e.preventDefault(); onTaste(i); });
    return { el, swing: el.querySelector('.swing'), spinner: el.querySelector('.spinner'), ang: 0, vel: 0, spin: 0 };
  });

  // ruler ticks: 10 per flavor
  const TICK = 22, PER = 10;
  for (let k = -PER * 2; k < N * PER + PER * 2; k++) {
    const t = document.createElement('i');
    if (k % PER === 0 && k >= 0 && k < N * PER) {
      t.className = 'major';
      t.innerHTML = `<b>${String(k / PER + 1).padStart(2, '0')}</b>`;
    }
    ticks.appendChild(t);
  }

  const itemW = () => hangs[0].el.offsetWidth;
  let pos = 2; // in item units (float)
  let vel = 0;
  let dragging = null;
  let active = -1;
  let snapTween = null;

  function apply() {
    const w = itemW();
    track.style.transform = `translate3d(${-pos * w}px,0,0)`;
    ticks.style.transform = `translate3d(${-(pos * PER + PER * 2) * TICK}px,0,0)`;
    const a = Math.max(0, Math.min(N - 1, Math.round(pos)));
    if (a !== active) {
      active = a;
      hangs.forEach((h, i) => h.el.classList.toggle('is-active', i === a));
      count.textContent = `${String(a + 1).padStart(2, '0')} / ${String(N).padStart(2, '0')}`;
      tick();
    }
  }

  function snap() {
    const target = Math.max(0, Math.min(N - 1, Math.round(pos + vel * 8)));
    snapTween = gsap.to({ p: pos }, {
      p: target, duration: 0.9, ease: 'expo.out',
      onUpdate() { pos = this.targets()[0].p; },
    });
    vel = 0;
  }

  function startDrag(e, scale) {
    snapTween?.kill();
    dragging = { x: e.clientX, pos, scale, last: e.clientX, moved: false, t: performance.now() };
  }
  viewport.addEventListener('pointerdown', (e) => { startDrag(e, -1 / itemW()); });
  ruler.addEventListener('pointerdown', (e) => { ruler.setPointerCapture(e.pointerId); startDrag(e, -1 / (TICK * PER)); });
  window.addEventListener('pointermove', (e) => {
    if (dragging) {
      const dx = e.clientX - dragging.x;
      if (Math.abs(dx) > 5) { dragging.moved = true; viewport.classList.add('dragging'); }
      const next = dragging.pos + dx * dragging.scale;
      // rubber band at the ends
      const lo = -0.4, hi = N - 0.6;
      const np = next < lo ? lo + (next - lo) * 0.3 : next > hi ? hi + (next - hi) * 0.3 : next;
      vel = np - pos;
      // the track's motion makes bags swing
      hangs.forEach((h) => (h.vel += vel * 2.2));
      pos = np;
      dragging.last = e.clientX;
    } else if (e.pointerType === 'mouse') {
      // brush through bags
      const mvx = e.movementX || 0;
      hangs.forEach((h) => {
        const r = h.spinner.getBoundingClientRect();
        if (e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom) h.vel += mvx * 0.004;
      });
    }
  });
  const end = (e) => {
    if (!dragging) return;
    const wasMoved = dragging.moved;
    dragging = null;
    viewport.classList.remove('dragging');
    if (wasMoved) { snap(); return; }
    // tap: spin the bag on its hook, or bring it to the center
    const hit = hangs.findIndex((h) => h.el.contains(e.target));
    if (hit >= 0 && !e.target.closest('.taste')) {
      if (hit === active) {
        h_spin(hangs[hit]);
      } else {
        vel = 0;
        snapTween = gsap.to({ p: pos }, { p: hit, duration: 0.9, ease: 'expo.out', onUpdate() { pos = this.targets()[0].p; } });
      }
    }
  };
  function h_spin(h) {
    h.spin += 360;
    gsap.to(h.spinner, { rotateY: h.spin, duration: 1.4, ease: 'power3.out' });
    crunch(0.5);
  }
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);

  // physics: pendulum swing per bag
  gsap.ticker.add((time, dms) => {
    const dt = Math.min(0.05, dms / 1000);
    hangs.forEach((h) => {
      h.vel += (-h.ang * 60 - h.vel * 4.5) * dt;
      h.ang += h.vel * dt * 10;
      h.ang = Math.max(-0.22, Math.min(0.22, h.ang));
      // mousse wobble: lean plus a little squash
      h.swing.style.transform = `rotate(${h.ang}rad) scale(${1 + Math.abs(h.ang) * 0.25}, ${1 - Math.abs(h.ang) * 0.25})`;
    });
    apply();
  });

  gsap.from('.hang', {
    y: -60, autoAlpha: 0, rotate: -10, duration: 1.2, stagger: 0.06, ease: 'elastic.out(1, 0.5)',
    scrollTrigger: { trigger: '.rack', start: 'top 60%' },
  });
  gsap.from('.rack-bgword', { xPercent: -8, ease: 'none', scrollTrigger: { trigger: '.rack', start: 'top bottom', end: 'bottom top', scrub: true } });
  window.addEventListener('resize', apply);
  apply();
}
