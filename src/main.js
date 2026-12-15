import '@fontsource-variable/archivo/wdth.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/600.css';
import '@fontsource/jetbrains-mono/700.css';
import '@fontsource/jetbrains-mono/800.css';
import '@fontsource/pacifico/400.css';
import './style.css';

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { FLAVORS, DEFAULT_FLAVOR } from './flavors.js';
import { Experience, state } from './scene.js';
import { loadCakeTextures } from './textures.js';
import { loadModels } from './models.js';
import { attachCutModel } from './cake.js';
import { createPreloader } from './preloader.js';
import { createHero, applyTheme } from './hero.js';
import { createStory, createStorm } from './story.js';
import { createShop } from './shop.js';
import { createRack } from './rack.js';
import { setSound, crunch } from './sound.js';

gsap.registerPlugin(ScrollTrigger);
history.scrollRestoration = 'manual';
window.scrollTo(0, 0);

// stable viewport height (ignore mobile URL-bar resizes)
let lastW = innerWidth;
const setVh = () => document.documentElement.style.setProperty('--vh', `${innerHeight / 100}px`);
setVh();
addEventListener('resize', () => { if (innerWidth !== lastW) { lastW = innerWidth; setVh(); } });
ScrollTrigger.config({ ignoreMobileResize: true });

// smooth scroll, stopped until the preloader is done
const lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add((time) => lenis.raf(time * 1000));
gsap.ticker.lagSmoothing(0);
lenis.stop();

const preloader = createPreloader();
state.active = DEFAULT_FLAVOR;
applyTheme(DEFAULT_FLAVOR);

let exp;
try {
  exp = new Experience(document.getElementById('webgl'));
} catch (err) {
  document.getElementById('preloader').innerHTML = '<div class="no-webgl"><p class="mono">THIS EXPERIENCE NEEDS WEBGL</p><p>Try reloading, or open it in Chrome, Edge, Safari or Firefox.</p></div>';
  throw err;
}
exp.theme(DEFAULT_FLAVOR, true);
window.__exp = exp; // handy for debugging

async function boot() {
  const total = FLAVORS.length + 4;
  let done = 0;
  const step = () => preloader.set(++done / total);

  await Promise.race([
    Promise.all([
      document.fonts.load('900 64px "Archivo Variable"'),
      document.fonts.load('30px Pacifico'),
      document.fonts.load('700 26px "JetBrains Mono"'),
      document.fonts.load('600 16px Inter'),
    ]),
    new Promise((r) => setTimeout(r, 2500)),
  ]);
  step();

  // optional scanned models first, so cakes and ingredients can use them
  await loadModels();
  const textures = await loadCakeTextures(FLAVORS, exp.renderer, step);
  exp.setBags(textures);
  exp.setIngredients();
  step();

  // compile shaders before the reveal (in parallel where the GPU allows) so
  // the first frames don't stutter
  await exp.renderer.compileAsync(exp.scene, exp.camera);
  step();

  const ingTypes = [...new Set(FLAVORS.flatMap((f) => f.ingredients))];
  const { thumbs, cutThumbs: backThumbs, ingThumbs } = await exp.renderAllThumbs(textures, ingTypes);
  step();

  const hero = createHero(exp);
  createStory(exp, lenis);
  createStorm();
  createShop({ thumbs, ingThumbs });
  createRack({
    thumbs, backThumbs,
    onTaste: (i) => {
      lenis.scrollTo(0, { duration: 1.6 });
      setTimeout(() => hero.go(i, 1), 700);
    },
  });
  setupChrome(hero);

  await preloader.finish();
  document.body.classList.remove('is-loading');
  lenis.start();
  hero.intro();
  ScrollTrigger.refresh();

  // the sliced ("cut") models are big, so they load after the page appears;
  // until then a slice opens on the procedural layers
  loadModels(['cuts']).then(async () => {
    const attached = exp.bags.map((cake) => attachCutModel(cake));
    if (!attached.some(Boolean)) return;
    const { cutThumbs } = await exp.renderAllThumbs(textures, [], { onlyCut: true });
    document.querySelectorAll('.hang img.back').forEach((img, i) => { if (cutThumbs[i]) img.src = cutThumbs[i]; });
  });
}

function setupChrome(hero) {
  // nav: active pill follows the section in view
  const nav = document.querySelector('.pill-nav');
  const ind = nav.querySelector('.pill-ind');
  const links = [...nav.querySelectorAll('a')];
  const sub = document.querySelector('.brand-sub');
  const moveInd = (a) => {
    links.forEach((l) => l.classList.toggle('is-active', l === a));
    ind.style.width = `${a.offsetWidth}px`;
    ind.style.transform = `translateX(${a.offsetLeft}px)`;
  };
  moveInd(links[0]);
  addEventListener('resize', () => moveInd(nav.querySelector('a.is-active')));
  links.forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    lenis.scrollTo(document.getElementById(a.dataset.sec), { duration: 1.6 });
  }));
  document.querySelectorAll('a[href^="#"]:not(.pill-nav a):not(.taste)').forEach((a) => a.addEventListener('click', (e) => {
    const t = document.querySelector(a.getAttribute('href'));
    if (t) { e.preventDefault(); lenis.scrollTo(t, { duration: 1.6 }); }
  }));

  const navFor = { flavors: 'flavors', inside: 'inside', storm: 'inside', shop: 'shop', box: 'shop', range: 'range', qa: 'qa', join: 'join' };
  document.querySelectorAll('main > section').forEach((sec) => {
    const key = sec.id || sec.classList[0];
    ScrollTrigger.create({
      trigger: sec, start: 'top 50%', end: 'bottom 50%',
      onToggle: (s) => {
        if (!s.isActive) return;
        const link = links.find((l) => l.dataset.sec === navFor[key]);
        if (link) moveInd(link);
        sub.textContent = sec.dataset.sub || '';
      },
    });
    // header color flips when a light section sits under it
    ScrollTrigger.create({
      trigger: sec, start: 'top 60px', end: 'bottom 60px',
      onToggle: (s) => { if (s.isActive) document.body.dataset.header = sec.dataset.theme; },
    });
  });
  ScrollTrigger.create({ trigger: '.hero', start: 'top top', end: 'bottom 30%', onToggle: (s) => hero.setInView(s.isActive) });

  // sound
  const sbtn = document.querySelector('.sound');
  sbtn.addEventListener('click', () => {
    const on = sbtn.getAttribute('aria-pressed') !== 'true';
    sbtn.setAttribute('aria-pressed', on);
    sbtn.querySelector('.sound-txt').textContent = on ? 'ON' : 'OFF';
    setSound(on);
  });

  // basket → jump to the box
  document.querySelector('.basket').addEventListener('click', () => lenis.scrollTo('.box', { duration: 1.6 }));

  // join (concept only: nothing is sent anywhere)
  const form = document.querySelector('.join-form');
  const msg = document.querySelector('.join-msg');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = form.querySelector('input').value.trim();
    if (!/^\S+@\S+\.\S+$/.test(v)) { msg.textContent = 'THAT EMAIL LOOKS HALF-BAKED'; return; }
    msg.textContent = "YOU'RE ON THE LIST — CONCEPT ONLY, NOTHING WAS SENT";
    form.reset();
    crunch(1);
  });

  // reveal headings in the light sections
  gsap.utils.toArray('.rack-title, .qa-title, .join-title, .box-title').forEach((el) => {
    gsap.from(el, { yPercent: 25, autoAlpha: 0, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 85%' } });
  });
}

boot().catch((err) => {
  console.error(err);
  document.body.classList.remove('is-loading');
  lenis.start();
});
