// Sky dome: gradient, sun with halo, drifting fbm clouds, stars. Values are HDR (before tonemapping).
import * as THREE from 'three';
import { U } from './mats.js';

export class Sky {
  constructor() {
    this.u = {
      top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, bot: { value: new THREE.Color() },
      sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, sunSize: { value: 0.9995 }, halo: { value: 0.5 },
      cloud: { value: 0.4 }, cloudCol: { value: new THREE.Color() }, cloudLit: { value: new THREE.Color() }, cloudH: { value: 1 },
      stars: { value: 0 }, haze: { value: 0.35 }, uTime: U.uTime,
      cum: { value: 0 }, cumH: { value: 0.12 }, cumCol: { value: new THREE.Color() }, cumLit: { value: new THREE.Color() }, cumSeed: { value: 0 },
    };
    const m = new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: /* glsl */`
        uniform vec3 top, hor, bot, sunDir, sunCol, cloudCol, cloudLit, cumCol, cumLit; uniform float sunSize, halo, cloud, cloudH, stars, haze, uTime, cum, cumH, cumSeed;
        varying vec3 vDir;
        float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
        float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * n2(p); p = p * 2.07 + 13.1; a *= 0.5; } return s; }
        void main(){
          vec3 d = normalize(vDir);
          float y = d.y;
          vec3 c = y > 0.0 ? mix(hor, top, pow(clamp(y, 0.0, 1.0), 0.55)) : mix(hor, bot, pow(clamp(-y * 3.0, 0.0, 1.0), 0.6));
          // horizon haze band
          c = mix(c, hor * 1.05, exp(-abs(y) * 18.0) * haze);
          float sd = dot(d, normalize(sunDir));
          c += sunCol * (pow(max(sd, 0.0), 8.0) * 0.25 * halo + pow(max(sd, 0.0), 64.0) * 0.6 * halo);
          c += sunCol * smoothstep(sunSize, sunSize + 0.0004, sd) * 18.0;
          // clouds on a flat layer
          if (y > 0.0 && cloud > 0.001) {
            vec2 uv = d.xz / (y + 0.12) * 0.6 * cloudH + vec2(uTime * 0.004, uTime * 0.0015);
            float f = fbm(uv * 1.3);
            float cov = smoothstep(1.0 - cloud, 1.0 - cloud + 0.35, f);
            float lit = clamp(fbm(uv * 1.3 + normalize(sunDir).xz * 0.06) - f + 0.55, 0.0, 1.0);
            vec3 cc = mix(cloudCol, cloudLit, lit) + sunCol * pow(max(sd, 0.0), 6.0) * 0.6 * (1.0 - cov * 0.5);
            c = mix(c, cc, cov * smoothstep(0.0, 0.12, y));
          }
          // painted cumulus banks on the horizon: billowing tops with crisp edges, lit rims toward the sun
          if (cum > 0.001 && y > -0.02) {
            float az = atan(d.x, d.z) + uTime * 0.0008 + cumSeed;
            float prof = cumH * (fbm(vec2(az * 1.6, cumSeed)) * 1.7 - 0.45);
            float bil = (fbm(vec2(az * 11.0, y * 9.0 + cumSeed)) - 0.5) * 0.07 + (n2(vec2(az * 38.0, y * 30.0)) - 0.5) * 0.012;
            float edge = prof + bil;
            float m = smoothstep(edge + 0.003, edge - 0.003, y) * cum;
            if (m > 0.0) {
              float depth = clamp((edge - y) / max(cumH * 0.6, 0.02), 0.0, 1.0);
              vec2 sh = normalize(sunDir.xz + 1e-4), dh = normalize(d.xz + 1e-4);
              float toward = max(dot(sh, dh), 0.0);
              float puff = fbm(vec2(az * 22.0, y * 26.0 + cumSeed * 3.0));
              vec3 cc = mix(cumLit, cumCol, smoothstep(0.0, 0.9, depth + (puff - 0.5) * 0.5));
              cc += sunCol * (1.0 - smoothstep(0.0, 0.18, depth)) * (0.25 + 0.75 * pow(toward, 3.0)) * 0.35;
              cc = mix(cc, hor * 1.02, exp(-max(y, 0.0) * 40.0) * 0.55);
              c = mix(c, cc, m);
            }
          }
          if (stars > 0.0 && y > 0.0) {
            vec2 sp = d.xz / (y + 0.3) * 160.0; vec2 cell = floor(sp); float h = h21(cell);
            float tw = 0.6 + 0.4 * sin(uTime * (1.0 + h * 3.0) + h * 40.0);
            c += vec3(0.9, 0.95, 1.1) * step(0.996, h) * smoothstep(0.5, 0.0, length(fract(sp) - 0.5)) * stars * tw * smoothstep(0.0, 0.3, y);
          }
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), m);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -10;
  }
  set(e) {
    const u = this.u;
    u.top.value.set(e.top); u.hor.value.set(e.hor); u.bot.value.set(e.bot || e.hor);
    u.sunDir.value.copy(e.sunDir); u.sunCol.value.set(e.sunCol || '#fff').multiplyScalar(e.sunGlow ?? 1); u.sunSize.value = e.sunSize ?? 0.9996; u.halo.value = e.halo ?? 0.6;
    u.cloud.value = e.cloud ?? 0.4; u.cloudCol.value.set(e.cloudCol || '#8090a0'); u.cloudLit.value.set(e.cloudLit || '#ffffff'); u.cloudH.value = e.cloudH ?? 1;
    u.stars.value = e.stars ?? 0; u.haze.value = e.haze ?? 0.35;
    u.cum.value = e.cum ?? 0; u.cumH.value = e.cumH ?? 0.12; u.cumCol.value.set(e.cumCol || '#b8a8b8'); u.cumLit.value.set(e.cumLit || '#fff4e8'); u.cumSeed.value = e.cumSeed ?? 1.3;
    if (e.skyMul) { u.top.value.multiplyScalar(e.skyMul); u.hor.value.multiplyScalar(e.skyMul); u.bot.value.multiplyScalar(e.skyMul); u.cloudCol.value.multiplyScalar(e.skyMul); u.cloudLit.value.multiplyScalar(e.skyMul); u.cumCol.value.multiplyScalar(e.skyMul); u.cumLit.value.multiplyScalar(e.skyMul); }
  }
}
