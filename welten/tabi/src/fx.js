// GPU-animated particle fields that live around the camera: rain, falling leaves/petals, dust motes, steam, fireflies.
import * as THREE from 'three';
import { U } from './mats.js';
import { rng } from './util.js';

// Field of quads wrapped into a box around the camera; motion is computed in the vertex shader.
export function particleField({ count = 2000, box = [30, 20, 30], kind = 'motes', map = null, color = '#ffffff', size = 0.05, intensity = 1, fall = 0.3, drift = 0.3, spin = 1, blending = THREE.AdditiveBlending, opacity = 1, atlas = 1, seed = 1, lit = false }) {
  const R = rng(seed);
  const base = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index; g.attributes.position = base.attributes.position; g.attributes.uv = base.attributes.uv;
  const off = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) { off[i * 4] = R() * box[0]; off[i * 4 + 1] = R() * box[1]; off[i * 4 + 2] = R() * box[2]; off[i * 4 + 3] = R(); }
  g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4));
  g.instanceCount = count;
  const u = {
    uTime: U.uTime, uWind: U.uWind, uBox: { value: new THREE.Vector3(...box) }, uCam: { value: new THREE.Vector3() }, uSize: { value: size }, uFall: { value: fall }, uDrift: { value: drift }, uSpin: { value: spin },
    uMap: { value: map }, uCol: { value: new THREE.Color(color).multiplyScalar(intensity) }, uOpacity: { value: opacity }, uAtlas: { value: atlas }, uFade: { value: 1 },
    uLight: { value: new THREE.Color(1, 1, 1) },
  };
  const KIND = { rain: 0, leaf: 1, motes: 2, snow: 3 }[kind] ?? 2;
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute vec4 aOff; uniform float uTime, uWind, uSize, uFall, uDrift, uSpin, uAtlas; uniform vec3 uBox, uCam;
      varying vec2 vUv; varying float vA; varying float vSeed;
      void main(){
        float s = aOff.w; vSeed = s;
        vec3 p = aOff.xyz;
        float t = uTime;
        ${KIND === 0 ? 'p.y -= t * uFall * (0.85 + s * 0.3); p.x += t * uDrift * uWind;' : ''}
        ${KIND === 1 ? 'p.y -= t * uFall * (0.7 + s * 0.6); p.x += t * uDrift * uWind + sin(t * 0.7 + s * 30.0) * 0.8; p.z += cos(t * 0.5 + s * 20.0) * 0.6;' : ''}
        ${KIND === 2 ? 'p += vec3(sin(t * 0.13 + s * 40.0), sin(t * 0.17 + s * 23.0) * 0.6 + t * uFall, cos(t * 0.11 + s * 31.0)) * uDrift;' : ''}
        ${KIND === 3 ? 'p.y -= t * uFall * (0.8 + s * 0.4); p.x += sin(t * 0.6 + s * 20.0) * 0.4;' : ''}
        // wrap into a box centred on the camera
        vec3 c0 = uCam - uBox * 0.5;
        p = c0 + mod(p - c0, uBox);
        vec3 rel = p - uCam;
        vA = 1.0 - smoothstep(0.32, 0.5, max(abs(rel.x) / uBox.x, max(abs(rel.y) / uBox.y, abs(rel.z) / uBox.z)));
        vec2 q = position.xy;
        vec3 wp;
        ${KIND === 0 ? `
          // rain streak: camera-facing horizontally, stretched vertically
          vec3 toC = normalize(vec3(uCam.x - p.x, 0.0, uCam.z - p.z));
          vec3 rt = normalize(cross(vec3(0.0, 1.0, 0.0), toC));
          wp = p + rt * q.x * uSize + vec3(uDrift * uWind * 0.08, 1.0, 0.0) * q.y * uSize * 28.0;
          vA *= smoothstep(0.3, 2.0, length(rel));` : `
          // tumbling quad
          float a1 = t * uSpin * (0.5 + s) + s * 60.0, a2 = t * uSpin * 0.7 * (0.3 + s) + s * 17.0;
          vec3 ax = vec3(cos(a1), sin(a1) * cos(a2), sin(a1) * sin(a2));
          vec3 ay = normalize(cross(ax, vec3(sin(a2), cos(a2), 0.3)));
          ${KIND === 2 ? `vec3 cr = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); vec3 cu = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); ax = cr; ay = cu;` : ''}
          float sz = uSize * (0.6 + s * 0.8);
          wp = p + (ax * q.x + ay * q.y) * sz;
          vA *= smoothstep(0.2, 1.2, length(rel));`}
        vUv = uv;
        if (uAtlas > 1.0) vUv.x = (uv.x + floor(s * uAtlas)) / uAtlas;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uMap; uniform vec3 uCol, uLight; uniform float uOpacity, uFade; varying vec2 vUv; varying float vA; varying float vSeed;
      void main(){
        vec4 c = vec4(1.0);
        ${map ? 'c = texture2D(uMap, vUv); if (c.a < 0.05) discard;' : KIND === 0 ? 'float x = abs(vUv.x - 0.5) * 2.0; c.a = (1.0 - x) * smoothstep(0.0, 0.5, vUv.y) * smoothstep(1.0, 0.6, vUv.y);' : 'float d = length(vUv - 0.5) * 2.0; c.a = smoothstep(1.0, 0.0, d); c.a *= c.a;'}
        gl_FragColor = vec4(c.rgb * uCol * ${lit ? 'uLight' : 'vec3(1.0)'}, c.a * vA * uOpacity * uFade);
      }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5;
  mesh.userData.update = (cam) => { u.uCam.value.copy(cam.position); };
  mesh.userData.u = u;
  return mesh;
}

// billboard sprites with custom per-sprite size/colour (glows around lamps, light shafts, steam puffs)
export function glowSprites(list, map, { additive = true, depthTest = true, fog = true } = {}) {
  const grp = new THREE.Group();
  for (const s of list) {
    const m = new THREE.SpriteMaterial({ map, color: new THREE.Color(s.color || '#fff').multiplyScalar(s.i ?? 1), transparent: true, depthWrite: false, depthTest, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, opacity: s.o ?? 1, fog });
    const sp = new THREE.Sprite(m); sp.position.set(s.x, s.y, s.z); sp.scale.set(s.s, s.sy || s.s, 1); grp.add(sp);
  }
  return grp;
}

// light shafts: soft additive quads hanging along the sun direction. list: {x,y,z,w,h,spin}
export function shafts(list, map, color, intensity, sunDir) {
  const g = new THREE.PlaneGeometry(1, 1); g.translate(0, -0.5, 0);
  const m = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(color).multiplyScalar(intensity), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: true });
  const mesh = new THREE.InstancedMesh(g, m, list.length);
  const o = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0), d = sunDir.clone().normalize();
  list.forEach((s, i) => {
    o.position.set(s.x, s.y, s.z); o.quaternion.setFromUnitVectors(up, d); o.rotateY(s.spin || 0);
    o.scale.set(s.w, s.h, 1); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
  });
  mesh.renderOrder = 4; mesh.userData.noRefl = true; mesh.frustumCulled = false;
  return mesh;
}
