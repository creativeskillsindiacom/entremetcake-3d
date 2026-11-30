import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

// Optional drop-in 3D models (photo-scanned cakes, ingredients...).
//
// public/models/manifest.json lists what exists, so we never probe for files:
//   {
//     "cakes":       { "raspberry-pistachio": "raspberry-pistachio.glb" },
//     "ingredients": { "raspberry": "raspberry.glb", "mint": "mint.glb" }
//   }
// Keys are flavour ids (src/flavors.js) and ingredient types
// (src/ingredients.js). Anything not listed keeps its procedural version.
// .glb / .gltf, optionally Draco or Meshopt compressed.

const BASE = `${import.meta.env.BASE_URL}models/`;
const registry = { cakes: {}, ingredients: {} };

function makeLoader() {
  const loader = new GLTFLoader();
  const draco = new DRACOLoader();
  draco.setDecoderPath(`${import.meta.env.BASE_URL}draco/`);
  loader.setDRACOLoader(draco);
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader;
}

// Center a model on x/z, sit it on y = 0 and scale it so its footprint
// radius (cakes) or its largest dimension (ingredients) matches `size`.
function normalize(root, { size, fit }) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const dim = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const measure = fit === 'footprint' ? Math.max(dim.x, dim.z) / 2 : Math.max(dim.x, dim.y, dim.z);
  const s = measure > 0 ? size / measure : 1;
  const wrap = new THREE.Group();
  root.position.sub(new THREE.Vector3(center.x, fit === 'footprint' ? box.min.y : center.y, center.z));
  wrap.add(root);
  wrap.scale.setScalar(s);
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = false;
      o.receiveShadow = false;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => {
        if (m.map) m.map.colorSpace = THREE.SRGBColorSpace;
        if (m.emissiveMap) m.emissiveMap.colorSpace = THREE.SRGBColorSpace;
      });
    }
  });
  return wrap;
}

export async function loadModels(onProgress) {
  let manifest;
  try {
    const res = await fetch(`${BASE}manifest.json`, { cache: 'no-cache' });
    if (!res.ok || !(res.headers.get('content-type') || '').includes('json')) return registry;
    manifest = await res.json();
  } catch {
    return registry;
  }
  const jobs = [];
  for (const kind of ['cakes', 'ingredients']) {
    for (const [key, file] of Object.entries(manifest[kind] || {})) jobs.push({ kind, key, file });
  }
  if (!jobs.length) return registry;
  const loader = makeLoader();
  let done = 0;
  await Promise.all(jobs.map(async ({ kind, key, file }) => {
    try {
      const gltf = await loader.loadAsync(BASE + file);
      const root = gltf.scene || gltf.scenes[0];
      registry[kind][key] = kind === 'cakes'
        ? normalize(root, { size: 1, fit: 'footprint' })
        : normalize(root, { size: 0.7, fit: 'max' });
    } catch (err) {
      console.warn(`[models] could not load ${file}; keeping the procedural ${kind === 'cakes' ? 'cake' : 'ingredient'}`, err);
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
