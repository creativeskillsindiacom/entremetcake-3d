import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { instance } from './models.js';

// Small procedural pastry ingredients and decorations.
// MeshStandardMaterial only: physical extras (clearcoat, sheen, transmission)
// multiply shader variants and slow the first load a lot.
const PHYS = ['clearcoat', 'clearcoatRoughness', 'transmission', 'thickness', 'sheen', 'sheenColor', 'sheenRoughness'];
const mat = (color, o = {}) => {
  const opts = { color, roughness: 0.35, ...o };
  PHYS.forEach((k) => delete opts[k]);
  return new THREE.MeshStandardMaterial(opts);
};

function noisy(geo, amt, seed = 1) {
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 7 + seed) * Math.sin(v.y * 6.3 + seed * 2) * Math.sin(v.z * 7.7 + seed * 3);
    v.multiplyScalar(1 + n * amt);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function berry(color, r, bumps, seed) {
  // drupelet berry: a core plus small spheres, merged into one mesh
  const base = new THREE.Color(color);
  const tint = (geo, k) => {
    const c = base.clone().offsetHSL(0, 0, k);
    const n = geo.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    return geo;
  };
  const geos = [tint(new THREE.SphereGeometry(r * 0.85, 16, 12).scale(1, 1.15, 1), -0.12)];
  let s = seed;
  for (let i = 0; i < bumps; i++) {
    const y = 1 - (i / (bumps - 1)) * 2;
    const rad = Math.sqrt(1 - y * y);
    const rr = (s = (s * 9301 + 49297) % 233280) / 233280;
    const th = i * 2.399 + rr;
    const size = r * (0.2 + rr * 0.06);
    geos.push(tint(new THREE.SphereGeometry(size, 9, 7).translate(Math.cos(th) * rad * r * 0.88, y * r, Math.sin(th) * rad * r * 0.88), (rr - 0.5) * 0.12));
  }
  const m = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38 }));
  const g = new THREE.Group(); g.add(m); return g;
}

let rosette = null;
// A piped chantilly rosette: a lathe cone whose radius ripples with 8 star-tip
// ridges that twist as they rise. Unit size; callers scale it.
export function rosetteGeometry() {
  if (rosette) return rosette;
  const pts = [];
  for (let i = 0; i <= 28; i++) {
    const t = i / 28;
    const r = 0.36 * Math.pow(1 - t, 0.9) * (0.75 + 0.35 * Math.sin(Math.PI * Math.min(1, t * 1.6))) + 0.002;
    pts.push(new THREE.Vector2(r, t * 0.42));
  }
  const g = new THREE.LatheGeometry(pts, 48);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const th = Math.atan2(x, z);
    const k = 1 + 0.18 * Math.cos(8 * th + y * 16);
    p.setXYZ(i, x * k, y, z * k);
  }
  g.computeVertexNormals();
  rosette = g;
  return g;
}

function sphereFruit(color, r, o = {}) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), mat(color, { roughness: 0.2, clearcoat: 1, ...o }));
  const g = new THREE.Group(); g.add(m); return g;
}

const builders = {
  raspberry: () => berry('#c8193c', 0.32, 34, 3),
  blackcurrant: () => {
    const g = sphereFruit('#1c0a24', 0.24, { roughness: 0.15 });
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.06, 6), mat('#3d2a1a'));
    tip.position.y = 0.25; g.add(tip); return g;
  },
  blueberry: () => {
    const g = sphereFruit('#3b4a7a', 0.26, { roughness: 0.82 });
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.02, 6, 10), mat('#1a2450'));
    crown.position.y = 0.25; crown.rotation.x = Math.PI / 2; g.add(crown); return g;
  },
  cherry: () => {
    const g = sphereFruit('#7a0618', 0.3, { roughness: 0.08 });
    g.children[0].scale.set(1, 0.92, 1);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.6, 6), mat('#4b6b2a'));
    stem.position.set(0.08, 0.5, 0); stem.rotation.z = -0.3; g.add(stem); return g;
  },
  strawberry: () => {
    const pts = [];
    for (let i = 0; i <= 18; i++) { const t = i / 18; pts.push(new THREE.Vector2(Math.sin(Math.PI * Math.pow(t, 0.8)) * 0.34 * (0.4 + 0.6 * t) + 0.001, t * 0.7 - 0.35)); }
    const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 24), mat('#d81b35', { roughness: 0.22 }));
    const g = new THREE.Group(); g.add(body);
    // achenes (seeds) dotted over the skin
    const seeds = [];
    for (let i = 0; i < 46; i++) {
      const t = 0.08 + (i / 46) * 0.82;
      const r = Math.sin(Math.PI * Math.pow(t, 0.8)) * 0.34 * (0.4 + 0.6 * t);
      const th = i * 2.399;
      seeds.push(new THREE.SphereGeometry(0.014, 5, 4).scale(1, 1.4, 1)
        .translate(Math.sin(th) * (r + 0.004), t * 0.7 - 0.35, Math.cos(th) * (r + 0.004)));
    }
    g.add(new THREE.Mesh(mergeGeometries(seeds), mat('#f2d04a', { roughness: 0.5 })));
    for (let i = 0; i < 6; i++) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.25, 4), mat('#2f8a2f'));
      const a = (i / 6) * Math.PI * 2;
      leaf.position.set(Math.cos(a) * 0.12, 0.36, Math.sin(a) * 0.12);
      leaf.rotation.set(Math.sin(a) * 1.3, 0, -Math.cos(a) * 1.3);
      g.add(leaf);
    }
    return g;
  },
  pistachio: () => {
    const m = new THREE.Mesh(noisy(new THREE.SphereGeometry(0.22, 14, 10), 0.08, 4), mat('#7fa83a', { roughness: 0.6 }));
    m.scale.set(1.5, 0.7, 0.9);
    const g = new THREE.Group(); g.add(m); return g;
  },
  hazelnut: () => {
    const pts = [];
    for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new THREE.Vector2(Math.sin(Math.PI * t) * 0.3 * (1 - t * 0.35) + 0.001, t * 0.62 - 0.31)); }
    const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), mat('#a0642c', { roughness: 0.35, clearcoat: 0.8 }));
    const g = new THREE.Group(); g.add(m); return g;
  },
  mango: () => {
    const geo = new THREE.BoxGeometry(0.42, 0.42, 0.42, 3, 3, 3);
    const m = new THREE.Mesh(noisy(geo, 0.04, 2), mat('#ffa514', { roughness: 0.15, clearcoat: 1, transmission: 0.15 }));
    const g = new THREE.Group(); g.add(m); return g;
  },
  passion: () => {
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat('#5a1e3c', { side: THREE.DoubleSide, roughness: 0.5 }));
    shell.rotation.x = Math.PI;
    const pulp = new THREE.Mesh(new THREE.CircleGeometry(0.32, 24), mat('#f4b400', { roughness: 0.1, clearcoat: 1 }));
    pulp.rotation.x = -Math.PI / 2; pulp.position.y = -0.02;
    const g = new THREE.Group(); g.add(shell, pulp);
    for (let i = 0; i < 10; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 4), mat('#1a1006'));
      const a = i * 2.4, r = 0.05 + (i % 4) * 0.06;
      s.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); g.add(s);
    }
    return g;
  },
  lemon: () => {
    // a lemon wheel
    const g = new THREE.Group();
    const rind = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.08, 32), mat('#f5d21a'));
    const flesh = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.085, 32), mat('#fff0a0', { roughness: 0.2, transmission: 0.2 }));
    g.add(rind, flesh);
    for (let i = 0; i < 8; i++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.09, 0.012), mat('#fffbe0'));
      s.rotation.y = (i / 8) * Math.PI; s.position.y = 0.001; g.add(s);
    }
    g.rotation.x = Math.PI / 2.4;
    return g;
  },
  flower: () => {
    const g = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), mat('#8e5cc8', { roughness: 0.5, side: THREE.DoubleSide }));
      p.scale.set(1, 0.25, 0.6);
      const a = (i / 5) * Math.PI * 2;
      p.position.set(Math.cos(a) * 0.16, 0, Math.sin(a) * 0.16);
      p.rotation.y = -a;
      g.add(p);
    }
    const c = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), mat('#ffd23a'));
    c.position.y = 0.04; g.add(c);
    return g;
  },
  macaron: () => {
    const g = new THREE.Group();
    const shellM = mat('#e88aa0', { roughness: 0.5 });
    [0.14, -0.14].forEach((y, i) => {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.4, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), shellM);
      s.scale.set(1, 0.34, 1); s.position.y = y; if (i) s.rotation.x = Math.PI; g.add(s);
      // the ruffled "foot" where each shell meets the filling
      const foot = new THREE.TorusGeometry(0.37, 0.035, 6, 40);
      const fp = foot.attributes.position;
      for (let k = 0; k < fp.count; k++) fp.setZ(k, fp.getZ(k) * (1 + 0.5 * Math.sin(k * 3.1)));
      foot.computeVertexNormals();
      const fm = new THREE.Mesh(foot, shellM);
      fm.rotation.x = Math.PI / 2; fm.position.y = y * 0.72; g.add(fm);
    });
    const fill = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.14, 28), mat('#fff4ec', { roughness: 0.6 }));
    g.add(fill);
    return g;
  },
  mint: () => {
    const g = new THREE.Group();
    const leaf = (len, rot) => {
      const s = new THREE.Shape();
      s.moveTo(0, 0);
      s.bezierCurveTo(0.18, len * 0.25, 0.16, len * 0.75, 0, len);
      s.bezierCurveTo(-0.16, len * 0.75, -0.18, len * 0.25, 0, 0);
      const geo = new THREE.ShapeGeometry(s, 10);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i);
        // fold along the midrib, curl at the tip, tiny serration bumps
        p.setZ(i, Math.abs(x) * 0.6 - (y / len) * (y / len) * 0.12 + 0.01 * Math.sin(y * 60));
      }
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, mat('#2f8f3a', { roughness: 0.45, side: THREE.DoubleSide }));
      m.rotation.set(-1.1, rot, 0);
      g.add(m);
    };
    leaf(0.62, 0); leaf(0.5, 2.1); leaf(0.44, -2.1);
    return g;
  },
  caramel: () => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 16), mat('#b8641a', { roughness: 0.05, clearcoat: 1, transmission: 0.25, thickness: 0.3 }));
    m.scale.set(1, 0.55, 1);
    const g = new THREE.Group(); g.add(m); return g;
  },
  shard: () => {
    const s = new THREE.Shape();
    s.moveTo(-0.3, -0.35); s.lineTo(0.25, -0.4); s.lineTo(0.35, 0.1); s.lineTo(0.05, 0.45); s.lineTo(-0.32, 0.2); s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1 });
    geo.center();
    const m = new THREE.Mesh(geo, mat('#2a140b', { roughness: 0.25, clearcoat: 0.6 }));
    const g = new THREE.Group(); g.add(m); return g;
  },
  gold: () => {
    const geo = new THREE.CircleGeometry(0.28, 9);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 13 + i) * 0.03);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#e8c25a', metalness: 1, roughness: 0.22, side: THREE.DoubleSide }));
    const g = new THREE.Group(); g.add(m); return g;
  },
  // chocolate curl: a thin ribbon rolled into a loose spiral
  curl: () => {
    const pts = [];
    for (let i = 0; i <= 60; i++) {
      const t = i / 60, a = t * Math.PI * 5;
      pts.push(new THREE.Vector3(Math.cos(a) * 0.12, (t - 0.5) * 0.7, Math.sin(a) * 0.12));
    }
    const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.035, 6, false);
    geo.scale(1, 1, 0.45);
    const m = new THREE.Mesh(geo, mat('#3a1c0f', { roughness: 0.32 }));
    m.rotation.z = 1.2;
    const g = new THREE.Group(); g.add(m); return g;
  },
  // flaky sea salt: hollow pyramid crystals
  salt: () => {
    const g = new THREE.Group();
    const m = mat('#f6f4ef', { roughness: 0.25 });
    for (let i = 0; i < 5; i++) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.13 - i * 0.012, 0.09, 4, 1, true), m);
      c.position.set(Math.sin(i * 2.4) * 0.12, (i % 2) * 0.04, Math.cos(i * 2.4) * 0.12);
      c.rotation.set(Math.PI + (i % 3) * 0.2, i * 0.7, 0.2 * i);
      g.add(c);
    }
    return g;
  },
  // praline / nougatine shard: amber caramel glass with nut pieces set in it
  praline: () => {
    const s = new THREE.Shape();
    s.moveTo(-0.32, -0.22); s.lineTo(0.3, -0.3); s.lineTo(0.36, 0.12); s.lineTo(-0.04, 0.34); s.lineTo(-0.34, 0.12); s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 });
    geo.center();
    const g = new THREE.Group();
    g.add(new THREE.Mesh(geo, mat('#b5651d', { roughness: 0.12, transparent: true, opacity: 0.92 })));
    for (let i = 0; i < 7; i++) {
      const n = new THREE.Mesh(new THREE.DodecahedronGeometry(0.035 + (i % 3) * 0.01, 0), mat('#d9b27c', { roughness: 0.6 }));
      n.position.set(Math.sin(i * 2.1) * 0.2, Math.cos(i * 1.7) * 0.17, 0.03);
      g.add(n);
    }
    return g;
  },
  // yuzu: small knobbly citrus with a leaf
  yuzu: () => {
    const geo = new THREE.SphereGeometry(0.3, 40, 28);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const k = 1 + 0.035 * Math.sin(x * 60) * Math.sin(y * 55) * Math.sin(z * 58) + 0.06 * Math.sin(y * 4);
      p.setXYZ(i, x * k, y * k * 0.9, z * k);
    }
    geo.computeVertexNormals();
    const g = new THREE.Group();
    g.add(new THREE.Mesh(geo, mat('#f2b51c', { roughness: 0.55 })));
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), mat('#2f7a30', { roughness: 0.4 }));
    leaf.scale.set(1, 0.18, 0.5); leaf.position.set(0.08, 0.29, 0); leaf.rotation.z = -0.5;
    g.add(leaf);
    return g;
  },
  // coconut chunk: white flesh with a brown shell edge
  coconut: () => {
    const g = new THREE.Group();
    const flesh = new THREE.Mesh(noisy(new THREE.BoxGeometry(0.42, 0.26, 0.3, 4, 3, 3), 0.06, 3), mat('#f7f3ea', { roughness: 0.75 }));
    const shell = new THREE.Mesh(noisy(new THREE.BoxGeometry(0.44, 0.06, 0.32, 4, 1, 3), 0.08, 5), mat('#5a3a22', { roughness: 0.9 }));
    shell.position.y = -0.15;
    g.add(flesh, shell);
    return g;
  },
  // matcha: a fresh tea leaf, darker and glossier than mint
  matcha: () => {
    const s = new THREE.Shape();
    const len = 0.7;
    s.moveTo(0, 0);
    s.bezierCurveTo(0.2, len * 0.2, 0.17, len * 0.8, 0, len);
    s.bezierCurveTo(-0.17, len * 0.8, -0.2, len * 0.2, 0, 0);
    const geo = new THREE.ShapeGeometry(s, 12);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i);
      p.setZ(i, Math.abs(x) * 0.5 + Math.sin(y * 9) * 0.02);
    }
    geo.computeVertexNormals();
    geo.translate(0, -len / 2, 0);
    const g = new THREE.Group();
    g.add(new THREE.Mesh(geo, mat('#3f6b1f', { roughness: 0.3, side: THREE.DoubleSide })));
    return g;
  },
  // a matcha macaron (green shells)
  matchaMacaron: () => {
    const g = builders.macaron();
    g.traverse((o) => { if (o.isMesh && o.material.color.getHex() !== new THREE.Color('#fff4ec').getHex()) o.material.color.set('#8fae4a'); });
    return g;
  },
  cocoa: () => {
    const m = new THREE.Mesh(noisy(new THREE.SphereGeometry(0.25, 16, 12), 0.05, 6), mat('#4a2414', { roughness: 0.5 }));
    m.scale.set(1.4, 0.75, 0.9);
    const g = new THREE.Group(); g.add(m); return g;
  },
};

export function makeIngredient(type) {
  // a scanned model listed in public/models/manifest.json wins over the procedural one
  const scanned = instance('ingredients', type);
  const g = scanned || (builders[type] || builders.raspberry)();
  g.userData.type = type;
  return g;
}
