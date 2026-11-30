import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Instanced field of pastry bits — chocolate shards, gold leaf and
// raspberries — used by the preloader swirl, the story float and the storm.
function shardGeo(seed) {
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const shape = new THREE.Shape();
  const n = 5 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const d = 0.55 + r() * 0.5;
    const x = Math.cos(a) * d * 1.2, y = Math.sin(a) * d * 0.8;
    i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y);
  }
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 });
  g.center();
  return g;
}

function goldGeo() {
  const shape = new THREE.Shape();
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const d = 0.45 + 0.25 * Math.abs(Math.sin(i * 2.7)) + (i % 3 === 0 ? -0.15 : 0);
    const x = Math.cos(a) * d, y = Math.sin(a) * d * 0.8;
    i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y);
  }
  shape.closePath();
  const g = new THREE.ShapeGeometry(shape, 4);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 9 + p.getY(i) * 6) * 0.06);
  g.computeVertexNormals();
  return g;
}

function berryGeo() {
  const r = 0.55;
  const geos = [new THREE.SphereGeometry(r * 0.85, 12, 9).scale(1, 1.15, 1)];
  for (let i = 0; i < 22; i++) {
    const y = 1 - (i / 21) * 2;
    const rad = Math.sqrt(1 - y * y);
    const th = i * 2.399;
    geos.push(new THREE.SphereGeometry(r * 0.24, 6, 4).translate(Math.cos(th) * rad * r * 0.88, y * r, Math.sin(th) * rad * r * 0.88));
  }
  return mergeGeometries(geos);
}

export function makeChipField(count = 150) {
  const kinds = [
    { geo: shardGeo(7), mat: new THREE.MeshStandardMaterial({ color: '#2a130a', roughness: 0.3, envMapIntensity: 0.6 }), share: 0.5 },
    { geo: goldGeo(), mat: new THREE.MeshStandardMaterial({ color: '#e6bf55', metalness: 1, roughness: 0.25, side: THREE.DoubleSide }), share: 0.3 },
    { geo: berryGeo(), mat: new THREE.MeshStandardMaterial({ color: '#c3173a', roughness: 0.25 }), share: 0.2 },
  ];
  const caps = kinds.map((k) => Math.ceil(count * k.share));
  const meshes = kinds.map((k, i) => {
    const m = new THREE.InstancedMesh(k.geo, k.mat, caps[i]);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false;
    return m;
  });
  const used = [0, 0, 0];
  const data = [];
  for (let i = 0; i < count; i++) {
    // interleave kinds so every subset (story float uses the first ~38) mixes them
    let kind = i % 10 < 5 ? 0 : i % 10 < 8 ? 1 : 2;
    if (used[kind] >= caps[kind]) kind = used.findIndex((u, k) => u < caps[k]);
    const slot = used[kind]++;
    data.push({
      mesh: kind, slot,
      seed: Math.random(),
      base: new THREE.Vector3((Math.random() - 0.5) * 13, (Math.random() - 0.5) * 7, -4 + Math.random() * 6),
      rot: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6),
      spin: new THREE.Vector3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2),
      scale: (kind === 2 ? 0.55 : 1) * (0.16 + Math.random() * 0.2),
      orbitR: 1.8 + Math.random() * 5.5,
      orbitS: 0.4 + Math.random() * 0.9,
      phase: Math.random() * Math.PI * 2,
      delay: Math.random(),
      stormY: (Math.random() - 0.5) * 8,
      stormZ: -5 + Math.random() * 8,
    });
  }
  const group = new THREE.Group();
  meshes.forEach((m) => group.add(m));
  return { group, meshes, data, count };
}
