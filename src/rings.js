import * as THREE from 'three';

// Full-screen background: flavor-colored concentric rings. A new flavor's
// colors spread outward from the center behind a feathered front.
export function makeRings() {
  const uniforms = {
    uA: { value: new THREE.Color('#c8102e') }, uA2: { value: new THREE.Color('#7d0a1d') },
    uB: { value: new THREE.Color('#c8102e') }, uB2: { value: new THREE.Color('#7d0a1d') },
    uFront: { value: 2 }, uRings: { value: 1 }, uAspect: { value: 1 }, uTime: { value: 0 },
    uDim: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    depthTest: false, depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform vec3 uA, uA2, uB, uB2;
      uniform float uFront, uRings, uAspect, uTime, uDim;
      vec3 field(vec3 c, vec3 d, vec2 p, float r){
        float k = fract(r * 4.2 - 0.15);
        float band = smoothstep(0.0, 0.08, k) * (1.0 - pow(k, 1.6));
        vec3 rings = mix(d, c, 0.35 + 0.65 * band);
        rings = mix(rings, c * 1.08, (1.0 - smoothstep(0.0, 0.32, r)) * 0.5);
        vec3 flatC = mix(c * 0.95, d * 0.85, smoothstep(-0.6, 0.6, p.x * 0.6 + p.y * 0.8));
        vec3 col = mix(flatC, rings, uRings);
        col *= 1.0 - 0.45 * smoothstep(0.35, 1.2, r);
        return col;
      }
      void main(){
        vec2 p = vUv - 0.5; p.x *= uAspect;
        float r = length(p - vec2(0.0, 0.02));
        float edge = 0.09;
        float m = smoothstep(uFront - edge, uFront + edge, r);
        vec3 col = mix(field(uB, uB2, p, r), field(uA, uA2, p, r), m);
        col = mix(col, col * 0.35, uDim);
        // subtle grain
        float n = fract(sin(dot(vUv * 1000.0 + uTime, vec2(12.9898, 78.233))) * 43758.5453);
        col += (n - 0.5) * 0.02;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;


  function setColors(color, deep, instant = false) {
    if (instant) {
      uniforms.uA.value.set(color); uniforms.uA2.value.set(deep);
      uniforms.uB.value.set(color); uniforms.uB2.value.set(deep);
      uniforms.uFront.value = 3;
      return;
    }
    // the current target becomes "previous", the new colors grow from the center
    uniforms.uA.value.copy(uniforms.uB.value); uniforms.uA2.value.copy(uniforms.uB2.value);
    uniforms.uB.value.set(color); uniforms.uB2.value.set(deep);
    uniforms.uFront.value = -0.1;
  }
  function update(dt) {
    if (uniforms.uFront.value < 3) uniforms.uFront.value += dt * 1.6;
    uniforms.uTime.value += dt;
  }
  return { mesh, uniforms, setColors, update };
}
