import * as THREE from 'three';
import { studioEnvironment, addStudioLights, enableShadows } from './studio.js';
import { FLAVORS, DEFAULT_FLAVOR } from './flavors.js';
import { createCake, setCakeOpacity, setCut } from './cake.js';
import { makeCakeTextures } from './textures.js';
import { makeRings } from './rings.js';
import { makeChipField } from './bits.js';
import { makeIngredient } from './ingredients.js';

const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const ease = (t) => t * t * (3 - 2 * t);

// Shared values written by the DOM (scroll, carousel) and read every frame.
export const state = {
  mode: 'preload',      // 'preload' | 'burst' | 'site'
  load: 0,              // 0..1 preloader progress
  burst: 0,             // 0..1 preloader exit
  intro: 0,             // 0..1 hero cakes fly-in
  active: DEFAULT_FLAVOR,
  drag: 0,              // fractional carousel offset while dragging
  heroOut: 0,           // hero scrolled away 0..1
  story: 0,             // story progress 0..1
  storyOut: 0,          // cake leaving after the story 0..1
  storm: 0,             // storm section 0..1
  zoom: 0,              // click-to-zoom target 0/1 (also opens the slice)
  pointer: new THREE.Vector2(),
  visible: true,
};

// Story poses for the active cake, one per chapter.
// 01 glaze (whole), 02 mousse, 03 insert, 04 base (slice out).
const STORY_POSES = [
  { x: 1.4, y: -0.05, z: 1.2, rx: 0.6, ry: -0.5, rz: -0.1, s: 1.25 },
  { x: 1.35, y: -0.15, z: 0.4, rx: 0.42, ry: -0.65, rz: 0.04, s: 1.0 },
  { x: 1.35, y: -0.1, z: 0.7, rx: 0.3, ry: -0.55, rz: -0.03, s: 1.0 },
  { x: 1.35, y: 0.0, z: 0.6, rx: 0.32, ry: -0.7, rz: 0.05, s: 1.0 },
];

export class Experience {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    enableShadows(this.renderer);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    this.camera.position.set(0, 0, 10);
    this.clock = new THREE.Timer();
    this.hooks = [];
    this.bags = []; // the cakes (name kept for the shared carousel/story code)
    this.ingredients = [];

    // product-photography studio: softbox reflections + soft key shadows
    this.scene.environment = studioEnvironment(this.renderer);
    this.key = addStudioLights(this.scene, { shadowSize: 2048, extent: 8 });

    this.rings = makeRings();
    this.scene.add(this.rings.mesh);

    this.chips = makeChipField(150);
    this.scene.add(this.chips.group);

    // preloader: a bare mousse cake that gets glazed as assets load
    const f0 = FLAVORS[DEFAULT_FLAVOR];
    this.heroChip = createCake(f0, makeCakeTextures(f0), { decor: false });
    const gm = this.heroChip.userData.glaze;
    gm.map = null; gm.needsUpdate = true;
    this.preGlaze = { from: new THREE.Color('#f4ecdd'), to: new THREE.Color(f0.glaze) };
    this.scene.add(this.heroChip);

    this.bagGroup = new THREE.Group();
    this.scene.add(this.bagGroup);
    this.ingGroup = new THREE.Group();
    this.scene.add(this.ingGroup);

    this.tmpM = new THREE.Matrix4();
    this.tmpQ = new THREE.Quaternion();
    this.tmpE = new THREE.Euler();
    this.tmpV = new THREE.Vector3();
    this.tmpS = new THREE.Vector3();

    this.resize = this.resize.bind(this);
    this.lastW = 0;
    window.addEventListener('resize', this.resize);
    this.resize(true);
    this.renderer.setAnimationLoop(() => this.tick());
  }

  // Ignore height-only changes on touch devices (mobile URL bar) so scroll
  // timelines don't jump.
  resize(force) {
    const w = window.innerWidth, h = window.innerHeight;
    const touch = matchMedia('(pointer: coarse)').matches;
    if (force !== true && touch && w === this.lastW) return;
    this.lastW = w;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    const narrow = Math.min(1, w / h / 1.6);
    this.camera.fov = 30 / Math.max(0.55, narrow);
    this.camera.updateProjectionMatrix();
    this.rings.uniforms.uAspect.value = w / h;
    this.aspect = w / h;
  }

  setBags(textures) {
    textures.forEach((tex, i) => {
      const cake = createCake(FLAVORS[i], tex);
      cake.userData.pose = { x: 0, y: -6, z: 0, rx: 0, ry: 0, rz: 0, s: 1, o: 0, cut: 0 };
      this.bags.push(cake);
      this.bagGroup.add(cake);
    });
  }

  // A field of the active flavour's ingredients spread over the whole
  // viewport: jittered grid cells (so it covers every side, not one), kept out
  // of the cake's centre column, at several depths for parallax.
  setIngredients() {
    this.ingGroup.clear();
    const PER = 18;
    this.ingredients = FLAVORS.map((f, fi) => {
      let seed = 1013 + fi * 7919;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const cols = 6, rows = 3;
      const cells = [];
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push([c, r]);
      return Array.from({ length: PER }, (_, k) => {
        const type = f.ingredients[k % f.ingredients.length];
        const m = makeIngredient(type);
        const [c, r] = cells[k % cells.length];
        let nx = ((c + 0.15 + rnd() * 0.7) / cols) * 2 - 1;
        const ny = ((r + 0.15 + rnd() * 0.7) / rows) * 2 - 1;
        // keep the centre column clear for the cake and title
        if (Math.abs(nx) < 0.3) nx = Math.sign(nx || 1) * (0.3 + rnd() * 0.12);
        const depth = rnd();
        m.userData = {
          ...m.userData, k, nx, ny,
          z: -2.6 + depth * 3.4,                  // far (small, slow) .. near (big, fast)
          size: (0.3 + depth * 0.24) * (type === 'gold' || type === 'salt' ? 0.8 : 1),
          phase: rnd() * Math.PI * 2,
          spin: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.9),
          rate: 3 + rnd() * 5,                    // staggered pop-in
          depth,
        };
        m.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
        m.scale.setScalar(0);
        m.visible = false;
        this.ingGroup.add(m);
        return m;
      });
    });
  }

  theme(index, instant = false) {
    const f = FLAVORS[index];
    this.rings.setColors(f.color, f.deep, instant);
  }

  onFrame(fn) { this.hooks.push(fn); }

  arcPose(offset) {
    const a = offset * 0.38;
    const R = 7.0;
    const center = Math.max(0, 1 - Math.abs(offset));
    return {
      x: Math.sin(a) * R,
      y: -(1 - Math.cos(a)) * R * 0.3 + 0.3 + center * 0.05,
      z: -(1 - Math.cos(a)) * R * 0.75 + center * 0.4,
      rx: 0.4 - center * 0.06,
      ry: -a * 0.9 - 0.35,
      rz: -a * 0.12,
      s: 0.66 + 0.34 * center,
      o: smooth(4.2, 3.3, Math.abs(offset)),
      cut: 0,
    };
  }

  storyPose(t) {
    const n = STORY_POSES.length;
    const x = clamp01(t) * n;
    const c = Math.min(n - 1, Math.floor(x));
    const lt = x - c;
    const a = STORY_POSES[c];
    const b = STORY_POSES[Math.min(n - 1, c + 1)];
    const m = c < n - 1 ? ease(smooth(0.65, 1, lt)) : 0;
    const p = {};
    for (const k in a) p[k] = a[k] + (b[k] - a[k]) * m;
    p.ry += m * Math.PI * 2; // a full turn between chapters
    p.ry += t * 0.15;
    p.o = 1;
    // the slice slides out as chapter 2 begins
    p.cut = smooth(0.17, 0.27, t);
    p.x *= Math.min(1, this.aspect / 1.6) * (this.aspect < 1 ? 0 : 1);
    if (this.aspect < 1) { p.y -= 0.9; p.s *= 0.9; }
    return p;
  }

  // inner-local point -> screen px
  project(cake, local) {
    const v = this.tmpV.copy(local);
    v.y *= cake.userData.yScale || 1;
    cake.userData.mesh.localToWorld(v);
    v.project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight, z: v.z };
  }

  tick() {
    this.clock.update();
    const dt = Math.min(0.05, this.clock.getDelta());
    const t = this.clock.getElapsed();
    this.rings.update(dt);
    const N = this.bags.length;

    if (!state.visible) { this.hooks.forEach((h) => h(dt, t)); return; }

    // ---------- background ----------
    const preloadW = state.mode === 'site' ? 0 : 1 - state.burst;
    this.rings.uniforms.uRings.value = (1 - state.heroOut) * (1 - preloadW * 0.4);
    this.rings.uniforms.uDim.value = preloadW * 0.35 + state.storyOut * 0.25;

    // ---------- preloader cake being glazed ----------
    const hc = this.heroChip;
    hc.visible = state.mode !== 'site';
    if (hc.visible) {
      const g = smooth(0.15, 0.95, state.load);
      const gm = hc.userData.glaze;
      gm.color.copy(this.preGlaze.from).lerp(this.preGlaze.to, g);
      gm.roughness = 0.85 - g * 0.78;
      gm.clearcoat = g;
      hc.rotation.set(0.55 + Math.sin(t * 0.7) * 0.08, t * 0.9, Math.sin(t * 0.8) * 0.06);
      const b = state.burst;
      hc.scale.setScalar(1.0 + b * b * 5);
      hc.position.set(0, -0.05 + b * 0.4, b * b * 6);
      setCut(hc, smooth(0.96, 1, state.load) * (1 - b));
    }

    // ---------- cakes ----------
    // only the centre cake casts shadows: the side cakes would double the
    // shadow-map work for detail nobody sees
    if (this.shadowFor !== state.active) {
      this.shadowFor = state.active;
      this.bags.forEach((cake, i) => cake.traverse((o) => {
        if (o.isMesh && o.receiveShadow) o.castShadow = i === state.active && o !== cake.userData.board;
      }));
    }
    const activeF = state.active + state.drag;
    const intro = state.intro;
    this.bags.forEach((cake, i) => {
      let off = i - activeF;
      off = ((off % N) + N + N / 2) % N - N / 2;
      const target = this.arcPose(off);
      const isActive = i === state.active;
      const stag = clamp01(intro * 1.6 - Math.abs(off) * 0.12);
      const e = ease(stag);
      target.y += (1 - e) * -5;
      target.rz += (1 - e) * off * 0.4;
      target.o *= e > 0 ? 1 : 0;

      // idle life: the center cake turns slowly on its board
      if (Math.abs(off) < 0.5) {
        target.y += Math.sin(t * 1.2) * 0.05;
        target.ry += Math.sin(t * 0.35) * 0.6 + state.pointer.x * 0.4;
        target.rx += -state.pointer.y * 0.12;
        target.s *= 1 + state.zoom * 0.35;
        target.z += state.zoom * 1.2;
        target.cut = state.zoom;
      } else {
        target.ry += Math.sin(t * 0.4 + i) * 0.1;
      }

      const ho = ease(state.heroOut);
      if (isActive) {
        const sp = this.storyPose(state.story);
        for (const k in target) target[k] = target[k] + (sp[k] - target[k]) * ho;
        const so = ease(state.storyOut);
        target.y += so * 5; target.rz += so * 0.8; target.x -= so * 1.2;
        target.o *= 1 - smooth(0.6, 1, state.storyOut);
      } else {
        target.y += ho * 4 + Math.abs(off) * ho;
        target.o *= 1 - smooth(0, 0.6, state.heroOut);
      }

      const p = cake.userData.pose;
      const k = state.dragging ? 14 : 7;
      for (const key in target) p[key] = damp(p[key], target[key], k, dt);
      cake.position.set(p.x, p.y, p.z);
      cake.rotation.set(p.rx, p.ry, p.rz);
      cake.scale.setScalar(p.s);
      setCut(cake, clamp01(p.cut));
      setCakeOpacity(cake, state.mode === 'site' ? p.o : 0);
      cake.renderOrder = Math.round(10 - Math.abs(off));
    });

    // ---------- flavour ingredient field (full viewport) ----------
    const fieldVis = state.mode === 'site' ? intro * (1 - state.zoom * 0.5) * (1 - smooth(0.2, 0.9, state.storyOut)) : 0;
    const camZ = this.camera.position.z;
    const halfTan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.ingredients.forEach((list, fi) => {
      const on = fi === state.active ? fieldVis : 0;
      list.forEach((m) => {
        const u = m.userData;
        const target = on * u.size;
        const s = damp(m.scale.x, target, target > m.scale.x ? u.rate : 6, dt);
        m.scale.setScalar(s);
        m.visible = s > 0.004;
        if (!m.visible) return;
        // place on the visible frustum at this depth, then float and parallax
        const halfH = halfTan * (camZ - u.z);
        const halfW = halfH * this.camera.aspect;
        const drift = state.story * 2.2 * (0.6 + u.depth);         // rises as the story scrolls
        let y = u.ny * halfH * 0.82 + Math.sin(t * 0.6 + u.phase) * 0.12 + drift;
        y = ((y + halfH) % (2 * halfH) + 2 * halfH) % (2 * halfH) - halfH;
        m.position.set(
          u.nx * halfW * 0.9 + Math.sin(t * 0.35 + u.phase) * 0.1 - state.pointer.x * 0.25 * (0.3 + u.depth),
          y - state.pointer.y * 0.15 * (0.3 + u.depth),
          u.z,
        );
        m.rotation.x += u.spin.x * dt;
        m.rotation.y += u.spin.y * dt;
        m.rotation.z += u.spin.z * dt * 0.5;
      });
    });

    // ---------- shards / gold / berries ----------
    const storyVis = 0; // the flavour ingredient field floats through the story instead
    const stormW = state.storm;
    const { data, meshes } = this.chips;
    for (let i = 0; i < data.length; i++) {
      const d = data[i];
      const pos = this.tmpV;
      let scale = 0;
      this.tmpE.set(d.rot.x + t * d.spin.x * 0.5, d.rot.y + t * d.spin.y * 0.5, d.rot.z + t * d.spin.z * 0.3);
      if (preloadW > 0.001) {
        const a = d.phase + t * d.orbitS * (1 + state.load * 0.8);
        const r = d.orbitR * (1 + state.burst * 3);
        pos.set(Math.cos(a) * r * 1.3, Math.sin(a) * r * 0.55 + Math.sin(t + d.phase) * 0.3, d.base.z * 0.6 - 2 + state.burst * 6);
        scale = d.scale * (0.85 + state.load * 0.3);
        this.tmpE.set(t * d.spin.x * 2, t * d.spin.y * 2, t * d.spin.z);
      } else if (stormW > 0.001 && stormW < 0.999) {
        const p = clamp01(stormW * 1.8 - d.delay * 0.8);
        pos.set(9 - p * 18, d.stormY + Math.sin(p * 6 + d.phase) * 0.6 - (p - 0.5) * 2, d.stormZ);
        scale = d.scale * 1.3 * (p > 0 && p < 1 ? 1 : 0);
        this.tmpE.set(d.rot.x + p * 12 * d.spin.x, d.rot.y + p * 10, d.rot.z + p * 8 * d.spin.z);
      } else if (i < 38) {
        pos.copy(d.base);
        pos.y += Math.sin(t * 0.5 + d.phase) * 0.25 - state.story * 3 * (0.5 + d.seed);
        pos.y = ((pos.y + 4.5) % 9 + 9) % 9 - 4.5;
        scale = d.scale * storyVis;
      }
      this.tmpQ.setFromEuler(this.tmpE);
      this.tmpS.setScalar(scale);
      this.tmpM.compose(pos, this.tmpQ, this.tmpS);
      meshes[d.mesh].setMatrixAt(d.slot, this.tmpM);
    }
    meshes.forEach((m) => (m.instanceMatrix.needsUpdate = true));

    // ---------- camera ----------
    const cz = 10 - state.zoom * 0.4 - ease(state.heroOut) * 0.4;
    this.camera.position.x = damp(this.camera.position.x, state.pointer.x * 0.15 * (1 - state.zoom), 3, dt);
    this.camera.position.y = damp(this.camera.position.y, state.pointer.y * 0.1, 3, dt);
    this.camera.position.z = damp(this.camera.position.z, cz, 4, dt);
    this.camera.lookAt(0, 0, 0);

    this.hooks.forEach((h) => h(dt, t));
    this.renderer.render(this.scene, this.camera);
  }

  // Cut-out product renders straight from the 3D cakes, for the shop and the
  // vitrine. One offscreen renderer does every pass, then is thrown away.
  async renderAllThumbs(textures, ingTypes, { onlyCut = false } = {}) {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setPixelRatio(1);
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1.05;
    r.setClearColor(0x000000, 0);
    enableShadows(r);
    const sc = new THREE.Scene();
    sc.environment = studioEnvironment(r);
    addStudioLights(sc, { shadowSize: 1024, extent: 2.6 });
    const yieldFrame = () => new Promise((res) => setTimeout(res, 0));

    const cakes = async (cut) => {
      const w = 640, h = 560;
      r.setSize(w, h, false);
      const cam = new THREE.PerspectiveCamera(26, w / h, 0.1, 50);
      cam.position.set(cut ? 0.3 : 0, cut ? 2.5 : 2.2, cut ? 5.6 : 4.6);
      cam.lookAt(cut ? 0.3 : 0, -0.1, cut ? 0.25 : 0);
      const out = [];
      for (let i = 0; i < textures.length; i++) {
        const cake = createCake(FLAVORS[i], textures[i]);
        cake.rotation.y = cut ? -0.6 : -0.5;
        if (cut) setCut(cake, 1);
        sc.add(cake);
        r.render(sc, cam);
        out.push(r.domElement.toDataURL('image/webp', 0.9));
        sc.remove(cake);
        await yieldFrame();
      }
      return out;
    };

    if (onlyCut) {
      // re-render just the sliced views (once the cut models have loaded)
      const cutThumbs = await cakes(true);
      r.dispose();
      r.forceContextLoss();
      return { cutThumbs };
    }
    const thumbs = await cakes(false);
    const cutThumbs = await cakes(true);

    r.setSize(256, 256, false);
    const icam = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
    icam.position.set(0, 0, 2.2);
    const ingThumbs = {};
    for (const t of ingTypes) {
      const m = makeIngredient(t);
      m.rotation.set(0.5, 0.6, 0.2);
      sc.add(m);
      r.render(sc, icam);
      ingThumbs[t] = r.domElement.toDataURL('image/webp', 0.9);
      sc.remove(m);
    }
    r.dispose();
    r.forceContextLoss();
    return { thumbs, cutThumbs, ingThumbs };
  }
}
