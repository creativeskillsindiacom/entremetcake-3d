import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

// Drop-in 3D models (photo-scanned or hand-modelled cakes, ingredients...).
//
// public/models/manifest.json lists what exists, so we never probe for files:
//   {
//     "cakes":       { "raspberry-pistachio": "raspberry-pistachio.glb" },
//     "cuts":        { "raspberry-pistachio": "raspberry-pistachio_cut.glb" },
//     "ingredients": { "raspberry": "raspberry.glb" }
//   }
// Keys are flavour ids (src/flavors.js) and ingredient types
// (src/ingredients.js). Anything not listed keeps its procedural version.
//
// A "cut" model is the same cake with a slice taken out: meshes named *_cake
// form the cake, and the slice's meshes sit under a node named
// "slice_pivot", already placed beside the cake. The slice is rigged so it can
// slide from inside the gap (cut = 0) to that authored spot (cut = 1).

const BASE = `${import.meta.env.BASE_URL}models/`;
const registry = { cakes: {}, cuts: {}, ingredients: {} };
const xforms = {};          // whole-cake normalisation, reused by its cut model
let manifest = null;

// Cakes are turned so the slice gap faces +z, matching the procedural cake's
// slice (and so the story callouts land on the cut faces). This is the gap
// direction measured on the supplied models; each cut model is re-measured
// on load and its whole model follows the same turn.
export const MODEL_GAP_ANGLE = THREE.MathUtils.degToRad(-11.2); // measured on all 9 supplied cut models

function makeLoader() {
  const loader = new GLTFLoader();
  const draco = new DRACOLoader();
  draco.setDecoderPath(`${import.meta.env.BASE_URL}draco/`);
  loader.setDRACOLoader(draco);
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader;
}

function prepMaterials(root, { shadows }) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = shadows;
    o.receiveShadow = shadows;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach((m) => {
      if (m.map) m.map.colorSpace = THREE.SRGBColorSpace;
      if (m.emissiveMap) m.emissiveMap.colorSpace = THREE.SRGBColorSpace;
      // transmission makes three render the whole scene an extra time each
      // frame; with nine cakes on screen that's too costly, so jellies and
      // glazes keep their colour and gloss but drop the see-through pass
      if (m.transmission > 0) {
        m.transmission = 0;
        m.thickness = 0;
      }
    });
  });
}

// Wrap a loaded scene: wrap (scale) > orient (turn about y) > root.
// Cakes: centred on x/z, sitting on y = 0, footprint radius = size.
// Ingredients: centred, largest dimension = size.
function normalize(root, { size, fit, fixed }) {
  root.updateMatrixWorld(true);
  let offset, s;
  if (fixed) {
    ({ offset, s } = fixed);
  } else {
    const box = new THREE.Box3().setFromObject(root);
    const dim = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const measure = fit === 'footprint' ? Math.max(dim.x, dim.z) / 2 : Math.max(dim.x, dim.y, dim.z);
    s = measure > 0 ? size / measure : 1;
    offset = new THREE.Vector3(center.x, fit === 'footprint' ? box.min.y : center.y, center.z);
  }
  root.position.sub(offset);
  const orient = new THREE.Group();
  orient.name = '__orient';
  orient.add(root);
  const wrap = new THREE.Group();
  wrap.add(orient);
  wrap.scale.setScalar(s);
  return { wrap, orient, xform: { offset, s } };
}

// all vertex positions of the given meshes, in `frame`'s local space
function points(meshes, frame) {
  frame.updateMatrixWorld(true);
  const inv = frame.matrixWorld.clone().invert();
  const out = [];
  const v = new THREE.Vector3();
  meshes.forEach((m) => {
    const pos = m.geometry.attributes.position;
    const mat = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
    const step = Math.max(1, Math.floor(pos.count / 4000)); // a sample is plenty
    for (let i = 0; i < pos.count; i += step) out.push(v.fromBufferAttribute(pos, i).applyMatrix4(mat).clone());
  });
  return out;
}
const angleOf = (x, z) => Math.atan2(x, z);

// 2D convex hull (monotone chain), points as [x, z]
function convexHull(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q); }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}
// step along the hull from i until at least `dist` away
function walk(hull, i, step, dist) {
  const n = hull.length, p = hull[i];
  for (let k = 1; k < n; k++) {
    const q = hull[(i + step * k + n * k) % n];
    if (Math.hypot(q[0] - p[0], q[1] - p[1]) >= dist) return q;
  }
  return hull[(i + step + n) % n];
}

// Rig a cut model's slice. Measures, in the model's own space:
//  - the gap: the widest empty angular range in the cake's outer ring
//  - the slice tip (apex) and the direction it points (tip -> centroid)
// Home pose (cut = 0): slice turned to point down the gap, tip on the axis.
function rigCut(root) {
  const pivot = root.getObjectByName('slice_pivot');
  if (!pivot) return null;
  const cakeMeshes = [];
  root.traverse((o) => { if (o.isMesh && /_cake$/.test(o.name)) cakeMeshes.push(o); });
  const sliceMeshes = [];
  pivot.traverse((o) => { if (o.isMesh) sliceMeshes.push(o); });
  if (!cakeMeshes.length || !sliceMeshes.length) return null;

  // gap direction
  const cp = points(cakeMeshes, root);
  const maxR = cp.reduce((m, p) => Math.max(m, Math.hypot(p.x, p.z)), 0);
  const angles = cp.filter((p) => Math.hypot(p.x, p.z) > maxR * 0.6).map((p) => angleOf(p.x, p.z)).sort((a, b) => a - b);
  let best = 0, gap = 0;
  for (let i = 0; i < angles.length; i++) {
    const a = angles[i], b = i + 1 < angles.length ? angles[i + 1] : angles[0] + Math.PI * 2;
    if (b - a > best) { best = b - a; gap = (a + b) / 2; }
  }

  // slice tip and direction: on the slice's footprint (convex hull in x/z)
  // the tip is the sharpest corner — about the slice angle (~40°) — while the
  // rim corners are ~90° and the arc ~180°
  const sp = points(sliceMeshes, root);
  const c = sp.reduce((acc, p) => acc.add(p), new THREE.Vector3()).multiplyScalar(1 / sp.length);
  const hull = convexHull(sp.map((p) => [p.x, p.z]));
  let apex2 = hull[0], sharpest = Infinity;
  const span = Math.max(...hull.map(([x, z]) => Math.hypot(x - c.x, z - c.z))) * 0.15;
  hull.forEach((p, i) => {
    // measure the corner over neighbours a little way off, so tiny hull
    // wiggles from crumbs don't count as corners
    const prev = walk(hull, i, -1, span), next = walk(hull, i, 1, span);
    const a1 = Math.atan2(prev[1] - p[1], prev[0] - p[0]), a2 = Math.atan2(next[1] - p[1], next[0] - p[0]);
    let ang = Math.abs(a1 - a2); if (ang > Math.PI) ang = Math.PI * 2 - ang;
    if (ang < sharpest) { sharpest = ang; apex2 = p; }
  });
  const tipY = sp.reduce((m, p) => m + p.y, 0) / sp.length;
  const apex = new THREE.Vector3(apex2[0], tipY, apex2[1]);
  const dir = angleOf(c.x - apex.x, c.z - apex.z);

  // slip a rig group in above the pivot (identity at rest)
  const rig = new THREE.Group();
  rig.name = '__slice_rig';
  pivot.parent.add(rig);
  rig.add(pivot);
  rig.userData.apex = [apex.x, apex.y, apex.z];
  rig.userData.delta = Math.atan2(Math.sin(gap - dir), Math.cos(gap - dir));
  rig.userData.lift = maxR * 0.12;
  rig.matrixAutoUpdate = false;
  return { gap, gapWidth: best, rig };
}

const tmp = { m: new THREE.Matrix4(), r: new THREE.Matrix4(), t: new THREE.Matrix4() };
// e = 0: slice home in its gap; e = 1: at its authored spot beside the cake
export function poseSlice(model, e) {
  const rig = model.userData.rig || (model.userData.rig = model.getObjectByName('__slice_rig'));
  if (!rig) return;
  const [ax, ay, az] = rig.userData.apex;
  const k = 1 - e;
  const { m, r, t } = tmp;
  // translate the tip to the axis (scaled by k), after turning about the tip
  m.makeTranslation(-ax * k, Math.sin(Math.PI * e) * rig.userData.lift, -az * k);
  m.multiply(t.makeTranslation(ax, ay, az));
  m.multiply(r.makeRotationY(rig.userData.delta * k));
  m.multiply(t.makeTranslation(-ax, -ay, -az));
  rig.matrix.copy(m);
  rig.matrixWorldNeedsUpdate = true;
}

async function readManifest() {
  if (manifest) return manifest;
  try {
    const res = await fetch(`${BASE}manifest.json`, { cache: 'no-cache' });
    if (!res.ok || !(res.headers.get('content-type') || '').includes('json')) return (manifest = {});
    manifest = await res.json();
  } catch {
    manifest = {};
  }
  return manifest;
}

// Load the given kinds of model. Whole cakes (and ingredients) load during
// the preloader; cut cakes can load afterwards in the background.
export async function loadModels(kinds = ['cakes', 'ingredients'], onProgress) {
  const man = await readManifest();
  const jobs = [];
  for (const kind of kinds) {
    for (const [key, file] of Object.entries(man[kind] || {})) jobs.push({ kind, key, file });
  }
  if (!jobs.length) return registry;
  const loader = makeLoader();
  let done = 0;
  await Promise.all(jobs.map(async ({ kind, key, file }) => {
    try {
      const gltf = await loader.loadAsync(BASE + file);
      const root = gltf.scene || gltf.scenes[0];
      if (kind === 'ingredients') {
        prepMaterials(root, { shadows: false });
        registry.ingredients[key] = normalize(root, { size: 0.7, fit: 'max' }).wrap;
      } else if (kind === 'cakes') {
        prepMaterials(root, { shadows: true });
        // footprint radius 1.1 = the gold board, so the cake itself is ~1
        const n = normalize(root, { size: 1.1, fit: 'footprint' });
        n.orient.rotation.y = -MODEL_GAP_ANGLE;
        xforms[key] = n.xform;
        registry.cakes[key] = n.wrap;
      } else if (kind === 'cuts') {
        prepMaterials(root, { shadows: true });
        const rig = rigCut(root);
        const n = normalize(root, { size: 1.1, fit: 'footprint', fixed: xforms[key] });
        const gap = rig ? rig.gap : MODEL_GAP_ANGLE;
        n.orient.rotation.y = -gap;
        if (rig && Math.abs(Math.atan2(Math.sin(gap - MODEL_GAP_ANGLE), Math.cos(gap - MODEL_GAP_ANGLE))) > 0.09) {
          console.warn(`[models] ${file}: slice gap at ${THREE.MathUtils.radToDeg(gap).toFixed(1)}°, MODEL_GAP_ANGLE is ${THREE.MathUtils.radToDeg(MODEL_GAP_ANGLE).toFixed(1)}°`);
        }
        n.wrap.userData.gap = gap;
        n.wrap.userData.gapWidth = rig ? rig.gapWidth : 0;
        registry.cuts[key] = n.wrap;
      }
    } catch (err) {
      console.warn(`[models] could not load ${file}; keeping the procedural version`, err);
    }
    onProgress && onProgress(++done / jobs.length);
  }));
  return registry;
}

// A fresh copy with its own materials, so each instance can fade on its own.
export function instance(kind, key) {
  const src = registry[kind][key];
  if (!src) return null;
  const copy = src.clone(true);
  copy.traverse((o) => {
    if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
  });
  return copy;
}

export const hasModel = (kind, key) => Boolean(registry[kind][key]);
export const modelInfo = (kind, key) => registry[kind][key]?.userData;
