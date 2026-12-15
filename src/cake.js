import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeIngredient } from './ingredients.js';
import { instance, poseSlice } from './models.js';

// A real entremet, as patisseries make them: one low, wide cake (20 cm across,
// about 6 cm tall) with dead-straight sides and a small rounded top edge — or
// a dome for some flavours — finished in a flawless mirror glaze (no drips)
// or a velvet spray. A collar of crumbs, chopped nuts or pearls is pressed
// round the base, decor sits in a tight crescent on top, and it stands on a
// thin gold board. One slice (the wedge) can slide out to show the layers.
//
// Scale: 1 unit = 10 cm, so the cake has radius 1.
export const CAKE_R = 1;
const SHAPES = {
  drum: { h: 0.6, corner: 0.05 },
  dome: { h: 0.82, side: 0.14 },
};
export const CAKE_H = SHAPES.drum.h;
const SEG = 112;
export const WEDGE = 0.8;            // slice angle in radians
export const SECTION_ASPECT = 0.7;   // height / radius of the cross-section texture

// Layer layout as fractions (radius 0..1, height 0..1), shared with the
// cross-section texture. Bottom to top: crisp base, crunch, a jelly insert, a
// crémeux insert, all wrapped in mousse.
export const LAYERS = {
  innerR: 0.975,           // base + crunch run almost to the edge
  base: [0.0, 0.13],       // sablé / dacquoise
  crunch: [0.13, 0.2],     // feuilletine / praline
  insert: [0.3, 0.45],     // fruit jelly / confit
  insert2: [0.52, 0.66],   // crémeux
  insertR: 0.8,
};

const half = WEDGE / 2;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const inSlice = (phi) => Math.abs(wrap(phi)) < half;

// ---------- profiles ----------
function profile(shape) {
  const R = CAKE_R;
  const pts = [new THREE.Vector2(0.0001, 0), new THREE.Vector2(R, 0)];
  if (shape === 'dome') {
    const { h, side } = SHAPES.dome;
    pts.push(new THREE.Vector2(R, side));
    for (let i = 1; i <= 24; i++) {
      const a = (i / 24) * Math.PI / 2;
      pts.push(new THREE.Vector2(Math.max(0.0001, R * Math.cos(a)), side + (h - side) * Math.sin(a)));
    }
  } else {
    const { h, corner } = SHAPES.drum;
    pts.push(new THREE.Vector2(R, h - corner));
    for (let i = 1; i <= 8; i++) {
      const a = (i / 8) * Math.PI / 2;
      pts.push(new THREE.Vector2(R - corner + Math.cos(a) * corner, h - corner + Math.sin(a) * corner));
    }
    pts.push(new THREE.Vector2(0.0001, h));
  }
  return pts;
}
const heightOf = (shape) => SHAPES[shape].h;
// top surface height at radius r (for sitting decor on the cake)
function surfaceY(shape, r) {
  if (shape === 'dome') {
    const { h, side } = SHAPES.dome;
    return side + (h - side) * Math.sqrt(Math.max(0, 1 - (r / CAKE_R) ** 2));
  }
  return SHAPES.drum.h;
}

// ---------- shared geometry (cached) ----------
const cache = {};
function cached(key, make) { return cache[key] || (cache[key] = make()); }

function sectorGeo(shape, start, len) {
  return cached(`lathe:${shape}:${start.toFixed(3)}:${len.toFixed(3)}`, () => {
    const g = new THREE.LatheGeometry(profile(shape), Math.max(8, Math.round(SEG * len / (Math.PI * 2))), start, len);
    // lathe UVs run 0..1 across each sector; use the absolute angle so the
    // body and the slice share one continuous glaze (seam at the back)
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, (start + uv.getX(i) * len) / (Math.PI * 2) + 0.5);
    return g;
  });
}

function cutFaceGeo(shape) {
  return cached(`face:${shape}`, () => {
    const h = heightOf(shape);
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    profile(shape).slice(1).forEach((v) => s.lineTo(v.x, v.y));
    s.lineTo(0, h);
    s.closePath();
    const g = new THREE.ShapeGeometry(s, 16);
    const pos = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / CAKE_R, pos.getY(i) / h);
    return g;
  });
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
  m.position.y = -0.033;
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
      normalMap: tex.glazeNormal, normalScale: new THREE.Vector2(0.3, 0.3),
      roughness: 0.04, metalness: 0,
      clearcoat: 0.6, clearcoatRoughness: 0.03,
      clearcoatNormalMap: tex.glazeNormal, clearcoatNormalScale: new THREE.Vector2(0.2, 0.2),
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
const goldMaterial = () => new THREE.MeshStandardMaterial({ color: '#e0bd6a', metalness: 1, roughness: 0.28, envMapIntensity: 1.6 });

// ---------- decor: real-world sizes and how each item sits on the cake ----------
// s = scale for the ingredient builder; lift = how far its centre sits above
// the surface; pose = how it rests (upright shards, macarons on their edge...)
const DECOR_SCALE = 1.45; // decor reads small at hero distance; real pieces are bold
const DECOR = {
  raspberry: { s: 0.3, lift: 0.1 },
  strawberry: { s: 0.3, lift: 0.07, pose: 'side' },
  blueberry: { s: 0.22, lift: 0.055 },
  blackcurrant: { s: 0.2, lift: 0.045 },
  cherry: { s: 0.32, lift: 0.09 },
  hazelnut: { s: 0.26, lift: 0.06, pose: 'side' },
  pistachio: { s: 0.22, lift: 0.03 },
  mango: { s: 0.26, lift: 0.055 },
  passion: { s: 0.32, lift: 0.06 },
  lemon: { s: 0.36, lift: 0.13 },
  macaron: { s: 0.36, lift: 0.14, pose: 'edge' },
  matchaMacaron: { s: 0.36, lift: 0.14, pose: 'edge' },
  mint: { s: 0.34, lift: 0.03, pose: 'flat' },
  flower: { s: 0.36, lift: 0.025, pose: 'flat' },
  gold: { s: 0.22, lift: 0.012, pose: 'flat' },
  shard: { s: 0.5, lift: 0.17, pose: 'upright' },
  praline: { s: 0.46, lift: 0.14, pose: 'upright' },
  curl: { s: 0.42, lift: 0.05, pose: 'side' },
  caramel: { s: 0.3, lift: 0.04 },
  cocoa: { s: 0.26, lift: 0.05, pose: 'side' },
};

// ---------- the cake ----------
export function createCake(f, tex, { decor = true } = {}) {
  const shape = f.shape || 'drum';
  const H = heightOf(shape);
  const glaze = glazeMaterial(f, tex);
  const section = new THREE.MeshStandardMaterial({
    map: tex.section, normalMap: tex.sectionNormal, normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.82, side: THREE.DoubleSide, envMapIntensity: 0.6,
  });
  const goldMat = goldMaterial();
  const collarMat = new THREE.MeshStandardMaterial({
    color: f.collar.color,
    roughness: f.collar.kind === 'pearl' ? (f.collar.metal ? 0.25 : 0.3) : 0.75,
    metalness: f.collar.metal ? 1 : 0,
    envMapIntensity: f.collar.metal ? 1.5 : 0.7,
  });

  const inner = new THREE.Group();
  inner.position.y = -H / 2;
  const body = new THREE.Group();
  const wedge = new THREE.Group();
  const cutFaces = [];

  // thin gold cake board + soft contact shadow (they stay put when the slice moves)
  const board = new THREE.Mesh(new THREE.CylinderGeometry(CAKE_R * 1.1, CAKE_R * 1.1, 0.03, 112), goldMat);
  board.position.y = -0.016;
  inner.add(contactShadow(), board);

  // glazed body + slice, with the cut faces hidden until it opens
  body.add(new THREE.Mesh(sectorGeo(shape, half, Math.PI * 2 - WEDGE), glaze));
  wedge.add(new THREE.Mesh(sectorGeo(shape, -half, WEDGE), glaze));
  [[body, half], [body, -half], [wedge, -half], [wedge, half]].forEach(([g, phi]) => {
    const m = new THREE.Mesh(cutFaceGeo(shape), section);
    m.rotation.y = phi - Math.PI / 2;
    m.visible = false;
    cutFaces.push(m);
    g.add(m);
  });

  // geometry bins merged per material at the end: [where][key] -> geos
  const bins = { body: {}, wedge: {} };
  const bin = (phi, key, geo) => {
    const w = inSlice(phi) ? 'wedge' : 'body';
    (bins[w][key] || (bins[w][key] = [])).push(geo);
  };
  const place = (obj, phi) => (inSlice(phi) ? wedge : body).add(obj);

  // collar: crumbs / chopped nuts / pearls pressed round the bottom edge
  let seed = 7 + f.id.length * 131;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const collarH = 0.13;
  const count = 900;
  for (let i = 0; i < count; i++) {
    const phi = (i / count) * Math.PI * 2 + rnd() * 0.02;
    const y = 0.012 + Math.pow(rnd(), 1.6) * collarH;       // denser at the very bottom
    const size = f.collar.kind === 'pearl' ? 0.012 + rnd() * 0.01 : 0.013 + rnd() * 0.02;
    let g;
    if (f.collar.kind === 'pearl') g = new THREE.SphereGeometry(size, 7, 5);
    else if (f.collar.kind === 'flake') g = new THREE.BoxGeometry(size * 2.2, size * 0.5, size * 1.6);
    else g = new THREE.DodecahedronGeometry(size, 0).scale(1 + rnd() * 0.6, 0.6 + rnd() * 0.5, 1 + rnd() * 0.4);
    g.rotateX(rnd() * 6).rotateY(rnd() * 6)
      .translate(0, y, CAKE_R + size * 0.55)
      .rotateY(phi);
    bin(phi, 'collar', g);
  }

  // decor: a tight crescent towards the back of the top, real-world sizes
  if (decor && f.decor) {
    const items = f.decor.flatMap(([type, n]) => Array.from({ length: n }, () => type))
      // big pieces first so small ones tuck around them
      .sort((a, b) => (DECOR[b]?.s || 0.3) - (DECOR[a]?.s || 0.3));
    const center = Math.PI + 0.35, span = 1.9;
    items.forEach((type, k) => {
      const d = DECOR[type] || { s: 0.3, lift: 0.06 };
      const t = items.length > 1 ? ((k * 0.618) % 1) : 0.5;      // spread evenly but not in order
      const phi = center - span / 2 + t * span + (rnd() - 0.5) * 0.12;
      const r = (shape === 'dome' ? 0.5 : 0.62) + (k % 3 - 1) * 0.1 + (rnd() - 0.5) * 0.05;
      const m = makeIngredient(type);
      m.scale.setScalar(d.s * DECOR_SCALE);
      m.position.set(Math.sin(phi) * r, surfaceY(shape, r) + d.lift * DECOR_SCALE, Math.cos(phi) * r);
      const yaw = rnd() * Math.PI * 2;
      if (d.pose === 'upright') m.rotation.set(0, phi + Math.PI / 2 + (rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.35);
      else if (d.pose === 'edge') m.rotation.set(0, phi, Math.PI / 2 - 0.35);
      else if (d.pose === 'flat') m.rotation.set(-Math.PI / 2 + (rnd() - 0.5) * 0.3, 0, yaw);
      else if (d.pose === 'side') m.rotation.set(Math.PI / 2, yaw, 0);
      else m.rotation.set((rnd() - 0.5) * 0.4, yaw, (rnd() - 0.5) * 0.4);
      // on a dome, lean decor with the slope
      if (shape === 'dome') m.rotation.x += -0.35 * (r / CAKE_R) * Math.cos(phi - Math.PI);
      place(m, phi);
    });
  }

  // merge the binned bits into a handful of meshes
  const matFor = { collar: collarMat };
  ['body', 'wedge'].forEach((w) => {
    Object.entries(bins[w]).forEach(([key, geos]) => {
      const m = new THREE.Mesh(mergeGeometries(geos), matFor[key]);
      (w === 'body' ? body : wedge).add(m);
      geos.forEach((g) => g.dispose());
    });
  });

  inner.add(body, wedge);

  // a supplied model (public/models/manifest.json) replaces the procedural
  // cake and its board; its "cut" twin takes over when the slice opens (see
  // attachCutModel). Without a cut twin the procedural layers show instead.
  const model = decor ? instance('cakes', f.id) : null;
  // callouts are placed on the procedural cake; squash their height to the
  // supplied model's real height so they land on it (measured before the
  // model is parented, so only its own transform counts)
  if (model) model.updateMatrixWorld(true);
  const shell = model && (model.getObjectByName('glaze_shell') || model);
  const yScale = model ? new THREE.Box3().setFromObject(shell).max.y / H : 1;
  if (model) {
    inner.add(model);
    body.visible = wedge.visible = false;
    board.visible = false;
  }

  const group = new THREE.Group();
  group.add(inner);
  group.userData.mesh = inner;
  group.userData.wedge = wedge;
  group.userData.faces = cutFaces;
  group.userData.model = model;
  group.userData.cutModel = null;
  group.userData.flavor = f;
  group.userData.yScale = yScale;
  group.userData.body = body;
  group.userData.board = board;
  group.userData.glaze = glaze;
  group.userData.cut = 0;
  group.userData.mats = [];
  group.traverse((o) => {
    if (o.isMesh) {
      const isShadowCard = o.material.userData && o.material.userData.keepTransparent;
      o.castShadow = !isShadowCard && o !== board;
      o.receiveShadow = !isShadowCard;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
        if (!group.userData.mats.includes(m)) group.userData.mats.push(m);
      });
    }
  });
  if (decor) attachCutModel(group);
  return group;
}

// Give a cake its cut model, if one has loaded (cut models load in the
// background after the page appears, so this runs again then).
export function attachCutModel(cake) {
  const ud = cake.userData;
  if (!ud.model || ud.cutModel) return false;
  const cm = instance('cuts', ud.flavor.id);
  if (!cm) return false;
  cm.visible = false;
  const casting = ud.model.getObjectByProperty('isMesh', true)?.castShadow ?? true;
  cm.traverse((o) => { if (o.isMesh) o.castShadow = casting; });
  ud.mesh.add(cm);
  ud.cutModel = cm;
  cm.traverse((o) => {
    if (o.isMesh) {
      (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
        if (!ud.mats.includes(m)) ud.mats.push(m);
      });
    }
  });
  // re-apply the current cut and opacity to the new parts
  const t = ud.cut;
  ud.cut = -1;
  setCut(cake, t);
  if (ud.opacity !== undefined) setCakeOpacity(cake, ud.opacity, true);
  return true;
}

// slide the slice out of the cake (0 = whole, 1 = fully out)
export function setCut(cake, t) {
  if (Math.abs(cake.userData.cut - t) < 0.0005) return;
  cake.userData.cut = t;
  const open = t > 0.002;
  const e = t * t * (3 - 2 * t);
  const ud = cake.userData;
  if (ud.cutModel) {
    // supplied models: swap to the cut twin and slide its own slice out
    ud.model.visible = !open;
    ud.cutModel.visible = open;
    ud.body.visible = ud.wedge.visible = false;
    if (open) poseSlice(ud.cutModel, e);
    return;
  }
  ud.faces.forEach((m) => (m.visible = open));
  if (ud.model) {
    ud.model.visible = !open;
    ud.body.visible = ud.wedge.visible = open;
    ud.board.visible = open;
  }
  const w = ud.wedge;
  // lift the slice and carry it clear of the open face it was cut from
  w.position.set(-0.95 * e, 0.14 * Math.sin(Math.PI * Math.min(1, t * 1.2)) + 0.04 * e, 0.9 * e);
  w.rotation.set(0.06 * e, -0.5 * e, 0.03 * e);
}

export function setCakeOpacity(cake, o, force = false) {
  if (!force && cake.userData.opacity === o) return;
  cake.userData.opacity = o;
  cake.visible = o > 0.01;
  const tr = o < 0.985;
  cake.userData.mats.forEach((m) => {
    if (m.userData.baseOpacity === undefined) {
      m.userData.baseOpacity = m.opacity;
      m.userData.baseTransparent = m.transparent;
    }
    m.opacity = o * m.userData.baseOpacity;
    if (m.userData.keepTransparent) return;
    const want = tr || m.userData.baseTransparent;
    if (m.transparent !== want) { m.transparent = want; m.needsUpdate = true; }
    m.depthWrite = !tr;
  });
}

// Point on the body's cut face (radius and height fractions), in the cake's
// inner local space — used for story callouts.
export function cutPoint(rf, hf) {
  const phi = -half - 0.002; // the face that turns toward the camera in the story
  const r = rf * CAKE_R;
  return new THREE.Vector3(Math.sin(phi) * r, hf * CAKE_H, Math.cos(phi) * r);
}
export function surfacePoint(phi, rf, hf) {
  return new THREE.Vector3(Math.sin(phi) * rf * CAKE_R, hf * CAKE_H, Math.cos(phi) * rf * CAKE_R);
}
