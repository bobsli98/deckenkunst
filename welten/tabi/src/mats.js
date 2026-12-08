// Shared shader uniforms and a patched MeshStandardMaterial:
//  wind sway, procedural detail noise in world space, a top-down "glow map" for many small lights (lanterns, neon),
//  and an optional planar reflection (water, wet asphalt).
import * as THREE from 'three';

export const U = {
  uTime: { value: 0 },
  uWind: { value: 1 },
  uGlow: { value: null },
  uGlowBox: { value: new THREE.Vector4(0, 0, 1, 1) }, // x0, z0, 1/w, 1/d
  uGlowStr: { value: 0 },
  uGlowH: { value: 3.5 },
  uRefl: { value: null },
  uScreen: { value: new THREE.Vector2(1, 1) },
  uRain: { value: 0 },
};

const NOISE = /* glsl */`
float h31(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(h31(i), h31(i+vec3(1,0,0)), f.x), mix(h31(i+vec3(0,1,0)), h31(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i+vec3(0,0,1)), h31(i+vec3(1,0,1)), f.x), mix(h31(i+vec3(0,1,1)), h31(i+vec3(1,1,1)), f.x), f.y), f.z); }
float fb3(vec3 p){ return vn3(p)*0.55 + vn3(p*2.03)*0.28 + vn3(p*4.1)*0.17; }
`;

// sea swell: a few long directional waves travelling towards +z; x = height, yz = gradient.
// uCalm (cx, cz, half-x, half-z): a sheltered box (harbour) where the swell dies down; uWaveArea (cx, cz, r0, r1): fade out far away
const WAVES = /* glsl */`
uniform float uWaveAmp, uRippleAmt; uniform vec4 uCalm, uWaveArea;
float waveMask(vec2 p){
  float m = 1.0;
  if (uCalm.z > 0.0) { vec2 d = abs(p - uCalm.xy) - uCalm.zw; float sd = max(d.x, d.y); m = mix(0.07, 1.0, smoothstep(-4.0, 14.0, sd)); }
  return m * (1.0 - smoothstep(uWaveArea.z, uWaveArea.w, length(p - uWaveArea.xy)));
}
vec3 swell(vec2 p, float t){
  vec3 r = vec3(0.0);
  vec2 d; float k, ph, a;
  d = normalize(vec2(0.12, 1.0)); k = 6.2832 / 26.0; a = 1.0;  ph = dot(d, p) * k - t * sqrt(9.81 * k);       r += a * vec3(sin(ph), cos(ph) * k * d);
  d = normalize(vec2(-0.35, 1.0)); k = 6.2832 / 15.0; a = 0.45; ph = dot(d, p) * k - t * sqrt(9.81 * k) + 1.3; r += a * vec3(sin(ph), cos(ph) * k * d);
  d = normalize(vec2(0.6, 0.8)); k = 6.2832 / 8.5; a = 0.18;  ph = dot(d, p) * k - t * sqrt(9.81 * k) + 4.1;  r += a * vec3(sin(ph), cos(ph) * k * d);
  d = normalize(vec2(-0.8, 0.6)); k = 6.2832 / 5.2; a = 0.08; ph = dot(d, p) * k - t * sqrt(9.81 * k) + 2.2;  r += a * vec3(sin(ph), cos(ph) * k * d);
  return r * 0.6;
}
`;

/**
 * opts: three MeshStandardMaterial params plus
 *  wind: sway amplitude (0 = none), windH: height that sways fully, windF: frequency
 *  detail: strength of world-space noise on albedo, detailScale
 *  glow: receive the glow map (0..1)
 *  refl: planar reflection strength (0 = none), reflRough, wet: puddle mask strength
 */
export function stdMat(opts = {}) {
  const { wind = 0, windH = 4, windF = 1, detail = 0, detailScale = 1, glow = 0, refl = 0, reflRough = 0.02, wet = 0, rainRipple = 0, waterAlpha = 0, reflBase = 0.35, windows = null, planks = 0, selfLit = 0, waves = 0, ripple = 0, calm = null, waveArea = null, ...p } = opts;
  const WV = waves > 0 || ripple > 0;
  const m = new THREE.MeshStandardMaterial({ vertexColors: p.vertexColors !== undefined ? p.vertexColors : true, roughness: 0.85, metalness: 0, ...p });
  const key = `w${wind > 0 ? 1 : 0}d${detail > 0 ? 1 : 0}g${glow > 0 ? 1 : 0}r${refl > 0 ? 1 : 0}win${windows ? 1 : 0}pl${planks}sl${selfLit}wv${WV ? 1 : 0}`;
  const W = windows ? { cell: [1.25, 3.1], y0: 4.2, lit: 0.45, str: 1.2, warm: 0.6, ...windows } : null;
  m.userData.patch = { wind, windH, windF, detail, detailScale, glow, refl, reflRough, wet, rainRipple };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.uniforms.uWindAmp = { value: wind }; sh.uniforms.uWindH = { value: windH }; sh.uniforms.uWindF = { value: windF };
    sh.uniforms.uDetail = { value: detail }; sh.uniforms.uDetailScale = { value: detailScale }; sh.uniforms.uGlowAmt = { value: glow };
    if (W) { sh.uniforms.uWinCell = { value: new THREE.Vector2(...W.cell) }; sh.uniforms.uWinY0 = { value: W.y0 }; sh.uniforms.uWinLit = { value: W.lit }; sh.uniforms.uWinStr = { value: W.str }; sh.uniforms.uWinWarm = { value: W.warm }; }
    sh.uniforms.uReflAmt = { value: refl }; sh.uniforms.uReflRough = { value: reflRough }; sh.uniforms.uWet = { value: wet }; sh.uniforms.uRipple = { value: rainRipple };
    if (WV) { sh.uniforms.uWaveAmp = { value: waves }; sh.uniforms.uRippleAmt = { value: ripple }; sh.uniforms.uCalm = { value: new THREE.Vector4(...(calm || [0, 0, -1, -1])) }; sh.uniforms.uWaveArea = { value: new THREE.Vector4(...(waveArea || [0, 0, 1e5, 2e5])) }; }
    m.userData.shader = sh;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float uTime, uWind, uWindAmp, uWindH, uWindF; varying vec3 vWPos;
        ${WV ? WAVES : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${wind > 0 ? `{
          vec3 ip = vec3(0.0);
          #ifdef USE_INSTANCING
            ip = instanceMatrix[3].xyz;
          #endif
          float hh = max(position.y, 0.0) / uWindH; float k = hh * hh * uWindAmp * uWind;
          float ph = dot(ip.xz, vec2(0.37, 0.53));
          float sx = sin(uTime * 0.9 * uWindF + ph) * 0.7 + sin(uTime * 2.3 * uWindF + ph * 1.7) * 0.25 + sin(uTime * 5.1 * uWindF + ph * 3.1 + position.x * 3.0) * 0.08;
          float sz = sin(uTime * 0.7 * uWindF + ph * 1.3 + 1.0) * 0.5 + sin(uTime * 1.9 * uWindF + ph * 2.1) * 0.2;
          transformed.x += sx * k; transformed.z += sz * k;
        }` : ''}
        ${WV ? `{ vec2 wq = (modelMatrix * vec4(transformed, 1.0)).xz; transformed.y += swell(wq, uTime).x * waveMask(wq) * uWaveAmp; }` : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 wp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            wp = instanceMatrix * wp;
          #endif
          vWPos = (modelMatrix * wp).xyz; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime, uDetail, uDetailScale, uGlowAmt, uGlowStr, uGlowH, uReflAmt, uReflRough, uWet, uRipple, uRain;
        uniform sampler2D uGlow, uRefl; uniform vec4 uGlowBox; uniform vec2 uScreen; varying vec3 vWPos;
        ${W ? 'uniform vec2 uWinCell; uniform float uWinY0, uWinLit, uWinStr, uWinWarm;' : ''}
        ${NOISE}
        ${WV ? WAVES : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${detail > 0 ? `{ float n = fb3(vWPos * uDetailScale); float n2 = vn3(vWPos * uDetailScale * 7.0);
           diffuseColor.rgb *= 1.0 + (n - 0.5) * uDetail * 1.6 + (n2 - 0.5) * uDetail * 0.5; }` : ''}
        ${planks > 0 ? `{ // vertical boards on walls: joints, per-board tone, long grain
           vec3 fn = normalize(cross(dFdx(vWPos), dFdy(vWPos)));
           if (abs(fn.y) < 0.5) {
             bool az = abs(fn.x) > abs(fn.z); float u = (az ? vWPos.z : vWPos.x) / ${planks.toFixed(3)};
             float id = floor(u), f = fract(u);
             float seam = smoothstep(0.0, 0.06, f) * smoothstep(1.0, 0.94, f);
             float hid = h31(vec3(id, az ? 1.0 : 2.0, floor(vWPos.y / 2.7)));
             float gr = vn3(vec3(id * 3.1 + f * 5.0, vWPos.y * 0.5, 1.0)) * 0.6 + vn3(vec3(id * 7.0 + f * 14.0, vWPos.y * 2.0, 2.0)) * 0.4;
             diffuseColor.rgb *= mix(0.55, 1.0, seam) * (0.8 + 0.32 * hid) * (0.86 + 0.28 * gr);
           } }` : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        ${WV ? `vec3 wavN; {
          float wm = waveMask(vWPos.xz);
          vec2 g = swell(vWPos.xz, uTime).yz * wm * uWaveAmp;
          // fine wind ripples: finite differences of moving noise, stronger out on the open water
          vec3 q = vec3(vWPos.xz * 1.7, uTime * 0.45); float e = 0.07;
          float n0 = fb3(q), nx = fb3(q + vec3(e, 0.0, 0.0)), nz = fb3(q + vec3(0.0, e, 0.0));
          vec3 q2 = vec3(vWPos.xz * 0.45 + vec2(uTime * 0.05, 0.0), uTime * 0.12);
          float m0 = vn3(q2), mx = vn3(q2 + vec3(e, 0.0, 0.0)), mz = vn3(q2 + vec3(0.0, e, 0.0));
          g += (vec2(nx - n0, nz - n0) / e * 0.06 + vec2(mx - m0, mz - m0) / e * 0.05) * uRippleAmt * (0.35 + 0.65 * wm);
          wavN = normalize(vec3(-g.x, 1.0, -g.y));
          normal = normalize((viewMatrix * vec4(wavN, 0.0)).xyz);
        }` : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        float wetMask = 0.0;
        ${wet > 0 ? `{ float pn = fb3(vec3(vWPos.xz * 0.35, 0.0)); wetMask = smoothstep(0.5 - uWet * 0.25, 0.56 - uWet * 0.2, pn);
           roughnessFactor = mix(roughnessFactor, 0.06, wetMask); diffuseColor.rgb *= mix(1.0, 0.55, wetMask); }` : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        ${selfLit > 0 ? `totalEmissiveRadiance += diffuseColor.rgb * diffuseColor.rgb * ${selfLit.toFixed(3)};` : ''}
        ${W ? `{ // procedural facade: floor slabs and a grid of windows, some lit, varying per ~8 m stretch
          vec3 wn = inverseTransformDirection(normal, viewMatrix);
          if (abs(wn.y) < 0.4 && vWPos.y > uWinY0) {
            bool alongZ = abs(wn.x) > abs(wn.z);
            float u = alongZ ? vWPos.z : vWPos.x, side = alongZ ? sign(wn.x) * 3.0 + floor(vWPos.x * 0.25) : sign(wn.z) * 5.0 + floor(vWPos.z * 0.25);
            float blk = floor(u / 8.0);
            float b1 = h31(vec3(blk, side, 1.0)), b2 = h31(vec3(blk, side, 2.0)), b3 = h31(vec3(blk, side, 3.0));
            vec2 cs = uWinCell * vec2(0.8 + b1 * 0.6, 0.9 + b2 * 0.25);
            vec2 q = vec2(u, vWPos.y - uWinY0) / cs; vec2 cell = floor(q), f = fract(q);
            float mx = 0.1 + b3 * 0.12, my = 0.2 + b1 * 0.08;
            float inWin = step(mx, f.x) * step(f.x, 1.0 - mx) * step(my, f.y) * step(f.y, 0.86);
            float mull = step(abs(f.x - 0.5), 0.018) * inWin;
            float slab = step(f.y, 0.07) * (1.0 - inWin);
            float r = h31(vec3(cell + vec2(side * 17.0, 0.0), 4.0));
            float litRatio = uWinLit * (0.5 + b2);
            float lit = step(r, litRatio);
            float warm = step(h31(vec3(blk, side, 6.0)), uWinWarm);
            vec3 wc = mix(vec3(0.8, 0.9, 1.0), vec3(1.0, 0.78, 0.52), warm * step(0.3, h31(vec3(cell, 8.0)))) * mix(0.3, 1.0, h31(vec3(cell, 9.0)));
            // curtains / blinds and a soft gradient inside each pane
            float blind = step(0.6, h31(vec3(cell, 12.0))) * step(0.5, fract(f.y * 9.0));
            wc *= (1.0 - blind * 0.55) * (0.75 + 0.35 * f.y);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.06, 0.08), inWin);
            diffuseColor.rgb *= 1.0 - slab * 0.35;
            roughnessFactor = mix(roughnessFactor, 0.15, inWin);
            // unlit panes faintly pick up the glow of the street so the grid still reads
            totalEmissiveRadiance += (wc * lit * uWinStr * (1.0 - mull) + vec3(0.025, 0.022, 0.035) * (1.0 - lit)) * inWin;
            totalEmissiveRadiance += diffuseColor.rgb * vec3(0.10, 0.08, 0.12) * (1.0 - inWin);
          }
        }` : ''}
        ${glow > 0 ? `{ vec2 gu = (vWPos.xz - uGlowBox.xy) * uGlowBox.zw;
           vec3 gl = texture2D(uGlow, gu).rgb;
           float hf = exp(-max(vWPos.y - uGlowH, 0.0) * 0.35);
           totalEmissiveRadiance += diffuseColor.rgb * gl * hf * uGlowStr * uGlowAmt; }` : ''}`)
      .replace('#include <opaque_fragment>', `
        ${refl > 0 ? `{
          vec2 suv = gl_FragCoord.xy / uScreen;
          vec3 nrm = normal;
          float rip = 0.0;
          ${rainRipple > 0 ? `{ vec2 q = vWPos.xz * 2.2; vec2 cell = floor(q); vec2 f = fract(q) - 0.5;
              float ph = fract(uTime * 0.9 + h31(vec3(cell, 1.0)));
              float r = length(f + (vec2(h31(vec3(cell, 2.0)), h31(vec3(cell, 3.0))) - 0.5) * 0.5);
              rip = sin((r - ph * 0.5) * 60.0) * smoothstep(0.5 * ph + 0.04, 0.5 * ph, r) * (1.0 - ph) * uRain * uRipple; }` : ''}
          vec2 dist = vec2(fb3(vWPos * 3.0 + uTime * 0.3) - 0.5, fb3(vWPos * 3.0 + 7.0 - uTime * 0.25) - 0.5) * uReflRough * 0.35 + rip * 0.015;
          ${WV ? 'dist += vec2(wavN.x, -wavN.z) * 0.35 * min(1.0, 60.0 / max(8.0, length(cameraPosition - vWPos)));' : ''}
          float rough = mix(uReflRough, 0.004, wetMask);
          vec3 rc = vec3(0.0); float tw = 0.0;
          for (int i = 0; i < 7; i++) { float o = (float(i) - 3.0) / 3.0; float w = 1.0 - abs(o) * 0.6;
            rc += texture2D(uRefl, suv + dist + vec2(o * rough * 0.15, o * rough * 1.4)).rgb * w; tw += w; }
          rc /= tw;
          vec3 V = normalize(cameraPosition - vWPos);
          float fres = 0.04 + 0.96 * pow(1.0 - clamp(${WV ? 'dot(V, wavN)' : 'V.y'}, 0.0, 1.0), 5.0);
          float amt = uReflAmt * mix(${reflBase.toFixed(3)} + fres * ${(1 - reflBase).toFixed(3)}, 1.0, wetMask);
          outgoingLight = mix(outgoingLight, rc, clamp(amt, 0.0, 1.0)) + rc * amt * wetMask * 0.15;
          ${waterAlpha > 0 ? `diffuseColor.a = mix(${waterAlpha.toFixed(3)}, 1.0, fres);` : ''}
        }` : ''}
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => key + (wet > 0 ? 'wet' : '') + (rainRipple > 0 ? 'rip' : '') + (waterAlpha > 0 ? 'wa' + waterAlpha : '') + 'rb' + reflBase;
  return m;
}

// depth material for alpha-tested, wind-swayed foliage casting shadows
export function foliageDepth(map, alphaTest = 0.5, wind = 0, windH = 4, windF = 1) {
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest });
  if (wind > 0) {
    d.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U); sh.uniforms.uWindAmp = { value: wind }; sh.uniforms.uWindH = { value: windH }; sh.uniforms.uWindF = { value: windF };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uWind, uWindAmp, uWindH, uWindF;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 ip = vec3(0.0);
          #ifdef USE_INSTANCING
            ip = instanceMatrix[3].xyz;
          #endif
          float hh = max(position.y, 0.0) / uWindH; float k = hh * hh * uWindAmp * uWind; float ph = dot(ip.xz, vec2(0.37, 0.53));
          transformed.x += (sin(uTime * 0.9 * uWindF + ph) * 0.7 + sin(uTime * 2.3 * uWindF + ph * 1.7) * 0.25 + sin(uTime * 5.1 * uWindF + ph * 3.1 + position.x * 3.0) * 0.08) * k;
          transformed.z += (sin(uTime * 0.7 * uWindF + ph * 1.3 + 1.0) * 0.5 + sin(uTime * 1.9 * uWindF + ph * 2.1) * 0.2) * k; }`);
    };
    d.customProgramCacheKey = () => 'fdw';
  }
  return d;
}

// unlit glowing material (neon tubes, lantern paper, windows): colour * intensity, feeds the bloom
export function glowMat(color, intensity = 3, opts = {}) {
  const c = new THREE.Color(color).multiplyScalar(intensity);
  return new THREE.MeshBasicMaterial({ color: c, toneMapped: false, ...opts });
}

// build a glow texture from point lights: [{x, z, r, color:[r,g,b], i}]
export function makeGlowMap(lights, x0, z0, x1, z1, res = 0.25) {
  const nx = Math.ceil((x1 - x0) / res), nz = Math.ceil((z1 - z0) / res);
  const data = new Float32Array(nx * nz * 4);
  for (const L of lights) {
    const r = L.r || 3, ci = (L.x - x0) / res, cj = (L.z - z0) / res, R = Math.ceil((r * 2.2) / res);
    for (let j = Math.max(0, Math.floor(cj - R)); j <= Math.min(nz - 1, Math.ceil(cj + R)); j++) for (let i = Math.max(0, Math.floor(ci - R)); i <= Math.min(nx - 1, Math.ceil(ci + R)); i++) {
      const dx = (i - ci) * res, dz = (j - cj) * res, d2 = (dx * dx + dz * dz) / (r * r);
      const f = (L.i || 1) / (1 + d2 * 4) * Math.exp(-d2 * 0.6);
      const k = (j * nx + i) * 4; data[k] += L.color[0] * f; data[k + 1] += L.color[1] * f; data[k + 2] += L.color[2] * f; data[k + 3] = 1;
    }
  }
  const half = new Uint16Array(data.length);
  for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(Math.min(data[i], 60000));
  const tex = new THREE.DataTexture(half, nx, nz, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return { tex, box: new THREE.Vector4(x0, z0, 1 / (nx * res), 1 / (nz * res)) };
}
