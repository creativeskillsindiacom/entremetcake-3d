import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeIngredient, rosetteGeometry } from './ingredients.js';
import { instance } from './models.js';

// A three-tier entremet (9", 7" and 5" tiers) on a gold presentation board.
// Every tier is a glazed, rounded-edge drum on its own thin gold board, with
// glaze drips, piped chantilly on the ledges and decor on top. One slice
// (the wedge) runs through all three tiers and can slide out to show the
// layers on the cut faces.
export const TIERS = [
  { r: 1.0, h: 0.52 },
  { r: 0.78, h: 0.46 },
  { r: 0.56, h: 0.42 },
];
const BOARD = 0.022;      // thin gold board under each upper tier
const CORNER = 0.095;
const SEG = 96;
export const WEDGE = 0.8; // slice angle in radians

// stack the tiers
let y = 0;
TIERS.forEach((t, i) => {
  if (i > 0) y += BOARD;
  t.y0 = y;
  y += t.h;
});
export const CAKE_R = TIERS[0].r;
export const CAKE_H = y;              // total height of the stack
export const SECTION_ASPECT = 0.8;    // height / radius of the cross-section texture

// Layer layout per tier as fractions (radius 0..1, height 0..1), shared with
// the cross-section texture.
export const LAYERS = {
  innerR: 0.9,             // mousse wraps the sides beyond this
  base: [0.0, 0.17],       // sponge / dacquoise
  crunch: [0.17, 0.26],    // feuilletine / praline
  insert: [0.4, 0.68],     // crémeux / confit
  insertR: 0.6,
};

const half = WEDGE / 2;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const inSlice = (phi) => Math.abs(wrap(phi)) < half;

// ---------- shared geometry (cached per size) ----------
function profile(r, h) {
  const pts = [new THREE.Vector2(0.0001, 0), new THREE.Vector2(r, 0), new THREE.Vector2(r, h - CORNER)];
  for (let i = 1; i <= 8; i++) {
    const a = (i / 8) * Math.PI / 2;
    pts.push(new THREE.Vector2(r - CORNER + Math.cos(a) * CORNER, h - CORNER + Math.sin(a) * CORNER));
  }
  pts.push(new THREE.Vector2(0.0001, h));
  return pts;
}

const cache = {};
function cached(key, make) { return cache[key] || (cache[key] = make()); }

function sectorGeo(r, h, start, len) {
  return cached(`lathe:${r}:${h}:${start.toFixed(3)}:${len.toFixed(3)}`, () => {
    const g = new THREE.LatheGeometry(profile(r, h), Math.max(8, Math.round(SEG * len / (Math.PI * 2))), start, len);
    // lathe UVs run 0..1 across each sector; use the absolute angle instead
    const uv = g.attributes.uv;
    // (the texture seam sits at the back, phi = pi)
    for (let i = 0; i < uv.count; i++) uv.setX(i, (start + uv.getX(i) * len) / (Math.PI * 2) + 0.5);
    return g;
  });
}

function cutFaceGeo(r, h) {
  return cached(`face:${r}:${h}`, () => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    profile(r, h).slice(1).forEach((v) => s.lineTo(v.x, v.y));
    s.lineTo(0, h);
    s.closePath();
    const g = new THREE.ShapeGeometry(s, 12);
    const pos = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / r, pos.getY(i) / h);
    return g;
  });
}

function boardGeo(r, start, len) {
  return cached(`board:${r}:${start.toFixed(3)}:${len.toFixed(3)}`, () =>
    new THREE.CylinderGeometry(r, r, BOARD, Math.max(8, Math.round(SEG * len / (Math.PI * 2))), 1, false, start, len));
}

let shadowTex = null;
function contactShadow() {
  if (!shadowTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(128, 128, 20, 128, 128, 128);
    g.addColorStop(0, 'rgba(0,0,0,0.55)');
    g.addColorStop(0.5, 'rgba(0,0,0,0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    shadowTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 2.8),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
  );
  m.material.userData.keepTransparent = true;
  m.rotation.x = -Math.PI / 2;
  m.position.y = -0.063;
  m.renderOrder = -1;
  return m;
}

// ---------- materials ----------
export function glazeMaterial(f, tex) {
  if (f.finish === 'mirror') {
    // mirror glaze: near-perfect gloss with a faint pour waviness, so the
    // studio softboxes reflect as long, slightly bent highlights
    return new THREE.MeshPhysicalMaterial({
      color: '#ffffff', map: tex.glaze,
      normalMap: tex.glazeNormal, normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.045, metalness: 0,
      clearcoat: 0.55, clearcoatRoughness: 0.03,
      clearcoatNormalMap: tex.glazeNormal, clearcoatNormalScale: new THREE.Vector2(0.25, 0.25),
      specularIntensity: 1, envMapIntensity: 1.0,
    });
  }
  // velvet: sprayed cocoa butter, matte with a soft fuzzy sheen at grazing angles
  return new THREE.MeshPhysicalMaterial({
    color: '#ffffff', map: tex.glaze,
    normalMap: tex.glazeNormal, normalScale: new THREE.Vector2(0.22, 0.22),
    roughness: 0.9, metalness: 0,
    sheen: 1, sheenRoughness: 0.35, sheenColor: new THREE.Color(f.glaze).offsetHSL(0, -0.05, 0.18),
    envMapIntensity: 0.55,
  });
}

const gold = () => new THREE.MeshStandardMaterial({ color: '#e0bd6a', metalness: 1, roughness: 0.25, envMapIntensity: 1.6 });

// a drip hanging from y = 0: full at the top, thinning, ending in a bead
function dripGeometry(len, r0) {
  const bead = r0 * 1.05;
  const pts = [
    [0.0001, 0.01], [r0, 0], [r0 * 0.92, -len * 0.25], [r0 * 0.7, -len * 0.6],
    [r0 * 0.62, -len + bead * 1.9], [bead, -len + bead * 0.9], [bead * 0.75, -len + bead * 0.15], [0.0001, -len],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(pts, 10);
}

// a thin bead of glaze round the top edge (an arc matching a sector)
function lipGeometry(r, start, len) {
  return new THREE.TorusGeometry(r - CORNER * 0.28, 0.014, 8, Math.max(8, Math.round(SEG * len / (Math.PI * 2))), len)
    .rotateX(-Math.PI / 2)
    .rotateY(start - Math.PI / 2);
}

// ---------- the cake ----------
export function createCake(f, tex, { decor = true } = {}) {
  const mirror = f.finish === 'mirror';
  const glaze = glazeMaterial(f, tex);
  const section = new THREE.MeshStandardMaterial({
    map: tex.section, normalMap: tex.sectionNormal, normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.82, side: THREE.DoubleSide, envMapIntensity: 0.6,
  });
  const goldMat = gold();
  const cream = new THREE.MeshStandardMaterial({ color: new THREE.Color(f.mousse).lerp(new THREE.Color('#fff8ee'), 0.75), roughness: 0.68, envMapIntensity: 0.7 });

  const inner = new THREE.Group();
  inner.position.y = -CAKE_H / 2;
  const body = new THREE.Group();
  const wedge = new THREE.Group();
  const cutFaces = [];

  // presentation board + soft contact shadow (they stay put when the slice moves)
  const ceramic = new THREE.MeshPhysicalMaterial({ color: '#f4f0ea', roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.1, envMapIntensity: 0.9 });
  const base = new THREE.Mesh(new THREE.LatheGeometry([
    [0.0001, -0.06], [CAKE_R * 1.2, -0.06], [CAKE_R * 1.24, -0.045], [CAKE_R * 1.25, -0.02],
    [CAKE_R * 1.22, -0.004], [CAKE_R * 1.15, 0], [0.0001, 0],
  ].map(([x, y]) => new THREE.Vector2(x, y)), 96), ceramic);
  inner.add(contactShadow(), base);

  // geometry bins merged per material at the end: [where][key] -> geos
  const bins = { body: {}, wedge: {} };
  const bin = (phi, key, geo) => {
    const w = inSlice(phi) ? 'wedge' : 'body';
    (bins[w][key] || (bins[w][key] = [])).push(geo);
  };
  const place = (obj, phi) => (inSlice(phi) ? wedge : body).add(obj);

  TIERS.forEach((t, ti) => {
    // drum + cut faces, split into the body and the slice
    const drumB = new THREE.Mesh(sectorGeo(t.r, t.h, half, Math.PI * 2 - WEDGE), glaze);
    const drumW = new THREE.Mesh(sectorGeo(t.r, t.h, -half, WEDGE), glaze);
    [drumB, drumW].forEach((m) => (m.position.y = t.y0));
    body.add(drumB);
    wedge.add(drumW);
    const faces = [[body, half], [body, -half], [wedge, -half], [wedge, half]];
    faces.forEach(([g, phi]) => {
      const m = new THREE.Mesh(cutFaceGeo(t.r, t.h), section);
      m.rotation.y = phi - Math.PI / 2;
      m.position.y = t.y0;
      m.visible = false;
      cutFaces.push(m);
      g.add(m);
    });

    // thin gold board under the upper tiers
    if (ti > 0) {
      const rb = t.r + 0.025;
      const bb = new THREE.Mesh(boardGeo(rb, half, Math.PI * 2 - WEDGE), goldMat);
      const bw = new THREE.Mesh(boardGeo(rb, -half, WEDGE), goldMat);
      [bb, bw].forEach((m) => (m.position.y = t.y0 - BOARD / 2));
      body.add(bb);
      wedge.add(bw);
    }

    // glaze drips: tapered runs of uneven length ending in a bead (mirror finishes)
    if (mirror) {
      const n = Math.round(34 * t.r);
      for (let i = 0; i < n; i++) {
        const rnd = (k) => Math.abs(Math.sin(i * 12.9898 + ti * 78.233 + k * 37.7)) % 1;
        const phi = (i / n) * Math.PI * 2 + (rnd(1) - 0.5) * 0.12;
        const len = t.h * (0.08 + 0.62 * Math.pow(rnd(2), 2.2));
        bin(phi, 'drip', dripGeometry(len, 0.016 + 0.012 * rnd(3))
          .scale(1, 1, 0.5)
          .translate(0, 0, t.r + 0.003)
          .rotateY(phi)
          .translate(0, t.y0 + t.h - CORNER * 0.55, 0));
      }
      bin(half + 0.01, 'drip', lipGeometry(t.r, half, Math.PI * 2 - WEDGE).translate(0, t.y0 + t.h - CORNER * 0.3, 0));
      bin(0, 'drip', lipGeometry(t.r, -half, WEDGE).translate(0, t.y0 + t.h - CORNER * 0.3, 0));
    }

    // piped chantilly + fruit around the ledge this tier leaves under the next
    const next = TIERS[ti + 1];
    if (decor && next) {
      const ringR = (t.r + next.r) / 2 + 0.01;
      const count = Math.round(22 * ringR);
      const fruit = f.decor.find(([type]) => type !== 'gold')?.[0];
      for (let i = 0; i < count; i++) {
        const phi = (i / count) * Math.PI * 2 + ti * 0.2;
        const top = t.y0 + t.h;
        if (i % 2 === 0 || !fruit) {
          const s = 0.2 + 0.02 * ((i * 7) % 3);
          const g = rosetteGeometry().clone().scale(s, s, s).rotateY(i * 1.3).translate(Math.sin(phi) * ringR, top, Math.cos(phi) * ringR);
          bin(phi, 'rosette', g);
        } else {
          const m = makeIngredient(fruit);
          m.scale.setScalar(fruit === 'macaron' ? 0.14 : 0.13);
          m.position.set(Math.sin(phi) * ringR, top + 0.045, Math.cos(phi) * ringR);
          m.rotation.set(0.2, i * 2.2, 0.1);
          place(m, phi);
        }
      }
    }
  });

  // crown of decor on the top tier
  if (decor && f.decor) {
    const top = TIERS[TIERS.length - 1];
    const ty = top.y0 + top.h;
    const items = f.decor.flatMap(([type, n]) => Array.from({ length: n }, () => type));
    // centrepiece: a big rosette with the first fruit leaning on it
    bin(1.6, 'rosette', rosetteGeometry().clone().scale(0.42, 0.5, 0.42).translate(0, ty, 0));
    items.forEach((type, k) => {
      const phi = k * 2.399 + 0.9;
      const r = 0.18 + 0.2 * Math.sqrt((k + 1) / items.length);
      const m = makeIngredient(type);
      m.position.set(Math.sin(phi) * r, ty + (type === 'gold' ? 0.1 : 0.06), Math.cos(phi) * r);
      m.rotation.set((k * 1.3) % 1, k * 2.1, (k * 0.7) % 0.6);
      m.scale.setScalar(type === 'gold' ? 0.12 : type === 'macaron' ? 0.2 : type === 'mint' ? 0.2 : 0.15);
      place(m, phi);
    });
  }

  // merge the binned bits into a handful of meshes
  const matFor = { drip: glaze, gold: goldMat, rosette: cream };
  ['body', 'wedge'].forEach((w) => {
    Object.entries(bins[w]).forEach(([key, geos]) => {
      const m = new THREE.Mesh(mergeGeometries(geos), matFor[key]);
      (w === 'body' ? body : wedge).add(m);
      geos.forEach((g) => g.dispose());
    });
  });

  inner.add(body, wedge);

  // a scanned model (public/models/manifest.json) replaces the whole cake;
  // the procedural one comes back only when the slice is cut, to show the layers
  const model = decor ? instance('cakes', f.id) : null;
  if (model) {
    inner.add(model);
    body.visible = wedge.visible = false;
  }

  const group = new THREE.Group();
  group.add(inner);
  group.userData.mesh = inner;
  group.userData.wedge = wedge;
  group.userData.faces = cutFaces;
  group.userData.model = model;
  group.userData.body = body;
  group.userData.glaze = glaze;
  group.userData.cut = 0;
  group.userData.mats = [];
  group.traverse((o) => {
    if (o.isMesh) {
      const isShadowCard = o.material.userData && o.material.userData.keepTransparent;
      o.castShadow = !isShadowCard && o !== base;
      o.receiveShadow = !isShadowCard;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
        if (!group.userData.mats.includes(m)) group.userData.mats.push(m);
      });
    }
  });
  return group;
}

// slide the slice out of the cake (0 = whole, 1 = fully out)
export function setCut(cake, t) {
  if (Math.abs(cake.userData.cut - t) < 0.0005) return;
  cake.userData.cut = t;
  const open = t > 0.002;
  cake.userData.faces.forEach((m) => (m.visible = open));
  if (cake.userData.model) {
    cake.userData.model.visible = !open;
    cake.userData.body.visible = cake.userData.wedge.visible = open;
  }
  const w = cake.userData.wedge;
  const e = t * t * (3 - 2 * t);
  // lift the slice and carry it clear of the open face it was cut from
  w.position.set(-0.95 * e, 0.16 * Math.sin(Math.PI * Math.min(1, t * 1.2)) + 0.05 * e, 0.95 * e);
  w.rotation.set(0.06 * e, -0.5 * e, 0.03 * e);
}

export function setCakeOpacity(cake, o) {
  cake.visible = o > 0.01;
  const tr = o < 0.985;
  cake.userData.mats.forEach((m) => {
    m.opacity = o;
    if (m.userData.keepTransparent) return;
    if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; }
    m.depthWrite = !tr;
  });
}

// Point on the body's cut face of a tier (radius and height fractions of that
// tier), in the cake's inner local space — used for story callouts.
export function cutPoint(rf, hf, tier = 0) {
  const t = TIERS[tier];
  const phi = -half - 0.002; // the face that turns toward the camera in the story
  const r = rf * t.r;
  return new THREE.Vector3(Math.sin(phi) * r, t.y0 + hf * t.h, Math.cos(phi) * r);
}
export function surfacePoint(phi, rf, hf, tier = 0) {
  const t = TIERS[tier];
  return new THREE.Vector3(Math.sin(phi) * rf * t.r, t.y0 + hf * t.h, Math.cos(phi) * rf * t.r);
}
