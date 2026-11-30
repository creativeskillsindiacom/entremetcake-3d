import gsap from 'gsap';
import { FLAVORS, PIECE_PRICE } from './flavors.js';
import { crunch, tick } from './sound.js';

// The Wall (one tall card per entremet) + Build-a-Box (pick 3 petits gâteaux).
export function createShop({ thumbs, ingThumbs }) {
  const N = FLAVORS.length;
  const picks = []; // flavor indices in tray order
  const basketDots = [...document.querySelectorAll('.basket .dots i')];
  const basketBtn = document.querySelector('.basket');
  const basketCount = document.querySelector('.basket-count');

  // ---------- The Wall ----------
  const grid = document.querySelector('.wall-grid');
  FLAVORS.forEach((f, i) => {
    const card = document.createElement('article');
    card.className = 'card';
    card.style.setProperty('--fc', f.color);
    card.style.setProperty('--fd', f.deep);
    card.style.setProperty('--fi', f.ink === '#ffffff' ? '#fff8ec' : '#2a1a00');
    card.innerHTML = `
      <div class="dash"></div>
      <h3>${f.lines.join('<br>')}</h3>
      <div class="bag-wrap">
        <img class="ing" src="${ingThumbs[f.ingredients[0]]}" alt="" />
        <img class="bag" src="${thumbs[i]}" alt="${f.name} entremet" />
      </div>
      <p class="price mono">$${PIECE_PRICE.toFixed(2)} EACH</p>
      <button class="add" aria-label="Add ${f.name} to your box">+</button>`;
    grid.appendChild(card);

    // tilt
    card.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      card.classList.add('tilting');
      card.style.setProperty('--ty', `${(x - 0.5) * 16}deg`);
      card.style.setProperty('--tx', `${(0.5 - y) * 12}deg`);
      card.style.setProperty('--gx', `${x * 100}%`);
      card.style.setProperty('--gy', `${y * 100}%`);
    });
    card.addEventListener('pointerleave', () => {
      card.classList.remove('tilting', 'pressed');
      card.style.setProperty('--tx', '0deg');
      card.style.setProperty('--ty', '0deg');
    });
    card.addEventListener('pointerdown', () => card.classList.add('pressed'));
    card.addEventListener('pointerup', () => card.classList.remove('pressed'));
    // tap the cake: it wobbles like set mousse
    const bagImg = card.querySelector('img.bag');
    bagImg.addEventListener('click', () => {
      bagImg.classList.remove('poke'); void bagImg.offsetWidth; bagImg.classList.add('poke');
      crunch(0.8);
    });
    const add = card.querySelector('.add');
    add.addEventListener('click', (e) => {
      e.stopPropagation();
      if (addPick(i, bagImg)) {
        add.textContent = '✓'; add.classList.add('ok');
        setTimeout(() => { add.textContent = '+'; add.classList.remove('ok'); }, 1100);
      }
    });
  });

  gsap.from('.card', {
    y: 80, autoAlpha: 0, rotateX: -12, duration: 1, stagger: 0.06, ease: 'expo.out',
    scrollTrigger: { trigger: '.wall-grid', start: 'top 85%' },
  });
  gsap.from('.wall-title', { yPercent: 30, autoAlpha: 0, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: '.wall', start: 'top 70%' } });

  // ---------- Build-a-Box ----------
  const boxGrid = document.querySelector('.box-grid');
  const slots = [...document.querySelectorAll('.slot')];
  const tray = document.querySelector('.tray');
  const trayN = document.querySelector('.tray-n');
  const cta = document.querySelector('.box-cta');
  const tiles = FLAVORS.map((f, i) => {
    const el = document.createElement('div');
    el.className = 'pick';
    el.style.setProperty('--fc', f.color);
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    el.setAttribute('aria-label', `Add ${f.name}`);
    el.innerHTML = `<span class="lbl">${f.lines.join('<br>')}</span><div class="tile"><img src="${thumbs[i]}" alt="" /><span class="cnt">+</span></div>`;
    boxGrid.appendChild(el);
    return el;
  });

  function render() {
    tiles.forEach((el, i) => {
      const n = picks.filter((p) => p === i).length;
      el.classList.toggle('sel', n > 0);
      el.querySelector('.cnt').textContent = n ? n : '+';
    });
    slots.forEach((s, k) => {
      const i = picks[k];
      const has = i !== undefined;
      if (s.dataset.f === String(i)) return;
      s.dataset.f = has ? i : '';
      s.classList.toggle('filled', has);
      s.innerHTML = has ? `<img src="${thumbs[i]}" alt="${FLAVORS[i].name}" /><button class="x" aria-label="Remove ${FLAVORS[i].name}">✕</button>` : '';
      if (has) {
        s.querySelector('.x').addEventListener('click', () => removePick(k));
        gsap.from(s.querySelector('img'), { y: -120, rotate: -20, scale: 0.6, autoAlpha: 0, duration: 0.8, ease: 'back.out(1.6)' });
        gsap.from(s.querySelector('.x'), { scale: 0, duration: 0.5, delay: 0.3, ease: 'back.out(2)' });
      }
    });
    trayN.textContent = picks.length;
    cta.disabled = picks.length < 3;
    cta.classList.remove('done');
    cta.querySelector('span').textContent = 'ADD TO BASKET';
    basketDots.forEach((d, k) => d.classList.toggle('on', k < picks.length));
    basketCount.textContent = `${picks.length} items`;
  }

  function flyFrom(srcEl, i, toEl) {
    if (!srcEl) return;
    const a = srcEl.getBoundingClientRect();
    const b = toEl.getBoundingClientRect();
    const img = document.createElement('img');
    img.src = thumbs[i];
    img.className = 'fly';
    Object.assign(img.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px` });
    document.body.appendChild(img);
    gsap.to(img, {
      x: b.left + b.width / 2 - a.left - a.width / 2, y: b.top + b.height / 2 - a.top - a.height / 2,
      scale: Math.max(0.15, (b.width * 0.8) / a.width), rotate: 20, duration: 0.75, ease: 'power3.inOut',
      onComplete: () => img.remove(),
    });
  }

  function addPick(i, fromEl) {
    if (picks.length >= 3) {
      gsap.fromTo(tray, { x: -10 }, { x: 0, duration: 0.5, ease: 'elastic.out(1, 0.3)' });
      return false;
    }
    picks.push(i);
    const trayVisible = tray.getBoundingClientRect().top < innerHeight && tray.getBoundingClientRect().bottom > 0;
    flyFrom(fromEl, i, trayVisible ? slots[picks.length - 1] : basketBtn);
    basketBtn.classList.remove('bump'); void basketBtn.offsetWidth; basketBtn.classList.add('bump');
    crunch(0.6);
    setTimeout(render, trayVisible ? 350 : 0);
    return true;
  }
  function removePick(k) {
    picks.splice(k, 1);
    slots.forEach((s) => (s.dataset.f = '-'));
    tick();
    render();
  }

  // tap or drag a tile into the tray
  tiles.forEach((el, i) => {
    let d = null;
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); addPick(i, el.querySelector('img')); } });
    el.addEventListener('pointerdown', (e) => {
      d = { x: e.clientX, y: e.clientY, ghost: null };
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (!d) return;
      if (!d.ghost && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) {
        d.ghost = document.createElement('img');
        d.ghost.src = thumbs[i];
        d.ghost.className = 'drag-ghost';
        document.body.appendChild(d.ghost);
      }
      if (d.ghost) {
        d.ghost.style.left = `${e.clientX}px`;
        d.ghost.style.top = `${e.clientY}px`;
        const r = tray.getBoundingClientRect();
        const over = e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom;
        slots.forEach((s, k) => s.classList.toggle('hot', over && k === picks.length));
      }
    });
    const end = (e) => {
      if (!d) return;
      if (d.ghost) {
        const r = tray.getBoundingClientRect();
        const over = e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom;
        if (over) addPick(i, d.ghost);
        d.ghost.remove();
        slots.forEach((s) => s.classList.remove('hot'));
      } else if (e.type === 'pointerup') {
        addPick(i, el.querySelector('img'));
      }
      d = null;
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  });

  cta.addEventListener('click', () => {
    if (picks.length < 3) return;
    cta.classList.add('done');
    cta.querySelector('span').textContent = 'IN YOUR BASKET ✓';
    crunch(1);
    basketBtn.classList.remove('bump'); void basketBtn.offsetWidth; basketBtn.classList.add('bump');
    gsap.fromTo('.slot img', { y: 0 }, { y: -30, yoyo: true, repeat: 1, duration: 0.25, stagger: 0.06, ease: 'power2.out' });
  });

  render();
}
