import * as THREE from 'three';

// A product-photography studio, used as the environment map: a dark cyclorama
// with large softboxes. Glossy glaze then shows crisp, rectangular highlights
// (like a real cake shot) instead of the flat grey wash of a generic room.
function studioScene() {
  const scene = new THREE.Scene();

  // dark, warm cyclorama with a soft gradient from floor to ceiling
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(20, 48, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vP;
        void main(){
          float h = vP.y * 0.5 + 0.5;
          vec3 floorC = vec3(0.035, 0.03, 0.028);
          vec3 wallC  = vec3(0.09, 0.08, 0.075);
          vec3 c = mix(floorC, wallC, smoothstep(0.25, 0.7, h));
          gl_FragColor = vec4(c, 1.0);
        }`,
    }),
  );
  scene.add(sky);

  const box = (w, h, intensity, pos, look, color = '#ffffff') => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }),
    );
    m.position.copy(pos);
    m.lookAt(look);
    scene.add(m);
  };
  const o = new THREE.Vector3(0, 0, 0);
  // big key softbox: upper front-left
  box(7, 5, 7, new THREE.Vector3(-6, 7, 8), o, '#fff7ee');
  // strip lights left and right (long vertical reflections on the sides)
  box(1.4, 9, 4.2, new THREE.Vector3(-10, 2, -1), o);
  box(1.4, 9, 3.2, new THREE.Vector3(10, 2, 1), o, '#fff1e2');
  // overhead scrim for a soft sheen on the tops
  box(10, 10, 2.6, new THREE.Vector3(0, 12, 0), o);
  // warm bounce card low front
  box(8, 2.5, 1.6, new THREE.Vector3(0, -3, 9), o, '#ffd9b8');
  return scene;
}

export function studioEnvironment(renderer) {
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(studioScene(), 0.02).texture;
  pm.dispose();
  return tex;
}

// Matching direct lights. The key casts soft shadows (decor onto the glaze,
// decor onto the glaze, cake onto its board).
export function addStudioLights(scene, { shadowSize = 2048, extent = 8 } = {}) {
  const key = new THREE.DirectionalLight('#fff4e6', 2.8);
  key.position.set(-4, 8, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(shadowSize, shadowSize);
  key.shadow.camera.left = -extent; key.shadow.camera.right = extent;
  key.shadow.camera.top = extent * 0.6; key.shadow.camera.bottom = -extent * 0.6;
  key.shadow.camera.near = 1; key.shadow.camera.far = 30;
  key.shadow.bias = -0.0012;
  key.shadow.normalBias = 0.05;
  key.shadow.radius = 6;
  const rim = new THREE.DirectionalLight('#ffe2c4', 1.3);
  rim.position.set(6, 4, -6);
  const fill = new THREE.HemisphereLight('#fff6ec', '#6a5040', 0.9);
  scene.add(key, key.target, rim, fill);
  return key;
}

export function enableShadows(renderer) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
}
