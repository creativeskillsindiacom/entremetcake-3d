import * as THREE from 'three';
import { SECTION_ASPECT, LAYERS } from './cake.js';

// Procedural PBR textures for the cakes: marbled glaze colour + wavy normal
// map, and a high-res cross-section (sponge crumb, crunch flakes, aerated
// mousse, glossy insert) with a matching height map for bump.

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}
export function shade(hex, amt) {
  const c = new THREE.Color(hex);
  const hsl = {};
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.min(1, Math.max(0, hsl.l + amt)));
  return '#' + c.getHexString();
}
// sRGB 0..255 for writing straight into canvas pixels (THREE.Color stores
// linear values, which would make every colour too dark and saturated)
const rgb = (hex) => {
  const c = new THREE.Color(hex).convertLinearToSRGB();
  return [c.r * 255, c.g * 255, c.b * 255];
};

// ---------- value noise ----------
function makeNoise(seed) {
  const rand = rng(seed);
  const P = 256;
  const grid = new Float32Array(P * P);
  for (let i = 0; i < grid.length; i++) grid[i] = rand();
  const at = (x, y) => grid[((y & 255) << 8) | (x & 255)];
  const sm = (t) => t * t * (3 - 2 * t);
  const n = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = sm(x - xi), yf = sm(y - yi);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
  };
  const fbm = (x, y, oct = 5) => {
    let v = 0, amp = 0.5, f = 1;
    for (let i = 0; i < oct; i++) { v += amp * n(x * f, y * f); f *= 2.03; amp *= 0.5; }
    return v;
  };
  return { n, fbm };
}

// height field -> tangent-space normal map
function normalFromHeight(h, W, H, strength) {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const l = h[y * W + ((x - 1 + W) % W)], r = h[y * W + ((x + 1) % W)];
      const u = h[((y - 1 + H) % H) * W + x], d = h[((y + 1) % H) * W + x];
      let nx = (l - r) * strength, ny = (u - d) * strength, nz = 1;
      const len = Math.hypot(nx, ny, nz);
      const i = (y * W + x) * 4;
      img.data[i] = (nx / len * 0.5 + 0.5) * 255;
      img.data[i + 1] = (ny / len * 0.5 + 0.5) * 255;
      img.data[i + 2] = (nz / len * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// ---------- glaze ----------
function makeGlaze(f) {
  const S = 384;
  const seed = hashStr(f.id);
  const { fbm } = makeNoise(seed);
  const mirror = f.finish === 'mirror';
  const base = rgb(f.glaze), light = rgb(shade(f.glaze, 0.1)), dark = rgb(shade(f.glaze, -0.09));
  const color = document.createElement('canvas');
  color.width = color.height = S;
  const ctx = color.getContext('2d');
  const img = ctx.createImageData(S, S);
  const height = new Float32Array(S * S);
  const rand = rng(seed ^ 0x55);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S * 4, v = y / S * 4;
      // domain-warped marbling: long soft streaks like poured glaze
      const w = fbm(u * 0.7 + 3.1, v * 0.7);
      const m = fbm(u * 0.9 + w * 2.4, v * 2.2 + w * 1.6);
      const t = mirror ? (m - 0.5) * 1.6 : (m - 0.5) * 0.7;
      const k = Math.max(-1, Math.min(1, t));
      const col = k > 0 ? base.map((b, i) => b + (light[i] - b) * k) : base.map((b, i) => b + (dark[i] - b) * -k);
      let grain = 0;
      if (!mirror) grain = (rand() - 0.5) * 18; // velvet spray speckle
      const i = (y * S + x) * 4;
      img.data[i] = col[0] + grain; img.data[i + 1] = col[1] + grain; img.data[i + 2] = col[2] + grain; img.data[i + 3] = 255;
      // mirror: gentle low-frequency waviness; velvet: fine sprayed grain
      height[y * S + x] = mirror ? fbm(u * 0.8, v * 0.8, 3) : fbm(u * 60, v * 60, 1) * 0.3 + rand() * 0.7;
    }
  }
  ctx.putImageData(img, 0, 0);
  return { color, normal: normalFromHeight(height, S, S, mirror ? 2.2 : 1.6) };
}

// ---------- cross-section ----------
// u = radius (0 axis .. 1 rim), v = height (0 bottom .. 1 top)
export function makeSection(f) {
  const W = 512, H = Math.round(512 * SECTION_ASPECT);
  const seed = hashStr(f.id) ^ 0x1234;
  const { fbm } = makeNoise(seed);
  const L = LAYERS;
  const cInsert2 = rgb(f.insert2 || f.insert);
  const cMousse = rgb(f.mousse), cInsert = rgb(f.insert), cCrunch = rgb(f.crunch), cBase = rgb(f.base), cGlaze = rgb(f.glaze);
  const confit = /confit|compote/i.test(f.insertName);

  // wavy, hand-made layer boundaries
  const wob = (u, k, amp) => (fbm(u * 6 + k, k * 1.7, 3) - 0.5) * amp;
  const color = document.createElement('canvas');
  color.width = W; color.height = H;
  const ctx = color.getContext('2d');
  const img = ctx.createImageData(W, H);
  const height = new Float32Array(W * H);

  for (let py = 0; py < H; py++) {
    const v = 1 - py / H;
    for (let px = 0; px < W; px++) {
      const u = px / W;
      const inner = u < L.innerR + wob(v, 9, 0.02);
      const baseTop = L.base[1] + wob(u, 1, 0.025);
      const crunchTop = L.crunch[1] + wob(u, 2, 0.03);
      const insLo = L.insert[0] + wob(u, 3, 0.025), insHi = L.insert[1] + wob(u, 4, 0.025);
      const insR = L.insertR + wob(v, 5, 0.02);
      const ins2Lo = L.insert2[0] + wob(u, 6, 0.02), ins2Hi = L.insert2[1] + wob(u, 7, 0.02);
      let c, h;
      const tex = fbm(u * 40, v * 32, 4);
      if (u > 0.985 || v > 0.975) {
        // glaze skin
        c = cGlaze; h = 0.55;
      } else if (inner && v < baseTop) {
        // sponge / dacquoise: open crumb with pores
        const pore = fbm(u * 90, v * 70, 2);
        const k = pore < 0.36 ? -0.32 : (tex - 0.5) * 0.25;
        c = cBase.map((x) => x * (1 + k));
        h = pore < 0.36 ? 0.1 : 0.45 + tex * 0.3;
      } else if (inner && v < crunchTop) {
        // feuilletine / praline crunch: packed flakes
        const fl = fbm(u * 120, v * 45, 3);
        const k = (fl - 0.5) * 0.9;
        c = cCrunch.map((x) => x * (1 + k));
        h = 0.3 + fl * 0.7;
      } else if (u < insR && v > insLo && v < insHi) {
        // insert: smooth and glossy, with fruit bits in a confit
        let k = (tex - 0.5) * 0.12;
        if (confit && fbm(u * 55 + 7, v * 55, 2) > 0.66) k -= 0.25;
        c = cInsert.map((x) => x * (1 + k));
        h = 0.62 + k * 0.4;
      } else if (u < insR && v > ins2Lo && v < ins2Hi) {
        // second insert: a dense, silky crémeux
        const k = (tex - 0.5) * 0.06;
        c = cInsert2.map((x) => x * (1 + k));
        h = 0.56 + k * 0.3;
      } else {
        // mousse: soft, aerated, slightly mottled
        const bub = fbm(u * 150, v * 150, 2);
        const k = (fbm(u * 8, v * 8, 3) - 0.5) * 0.08 + (bub > 0.72 ? -0.1 : 0);
        c = cMousse.map((x) => x * (1 + k));
        h = bub > 0.72 ? 0.32 : 0.5 + (tex - 0.5) * 0.1;
      }
      const i = (py * W + px) * 4;
      img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255;
      height[py * W + px] = h;
    }
  }
  ctx.putImageData(img, 0, 0);
  // the soft shine on the insert
  const ig = ctx.createLinearGradient(0, H * (1 - L.insert[1]), 0, H * (1 - L.insert[1]) + 10);
  ig.addColorStop(0, 'rgba(255,255,255,0.22)');
  ig.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = ig;
  ctx.fillRect(0, H * (1 - L.insert[1]), W * L.insertR * 0.95, 10);
  return { color, normal: normalFromHeight(height, W, H, 6) };
}

export async function loadCakeTextures(flavors, renderer, onEach) {
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const out = [];
  for (const f of flavors) {
    out.push(makeCakeTextures(f, aniso));
    onEach && onEach();
    await new Promise((r) => setTimeout(r, 0));
  }
  return out;
}

const cache = new Map();
export function makeCakeTextures(f, aniso = 4) {
  if (cache.has(f.id)) return cache.get(f.id);
  const g = makeGlaze(f);
  const s = makeSection(f);
  const tex = (canvas, srgb, repeat) => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = aniso;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  };
  const out = {
    glaze: tex(g.color, true, true),
    glazeNormal: tex(g.normal, false, true),
    section: tex(s.color, true, false),
    sectionNormal: tex(s.normal, false, false),
  };
  // velvet grain is fine spray: tile it so each speck is a millimetre, not a centimetre
  if (f.finish !== 'mirror') out.glazeNormal.repeat.set(6, 3);
  cache.set(f.id, out);
  return out;
}
