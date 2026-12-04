// HDR post chain: bloom (dual filter), sun shafts, ACES tonemap, per-scene grade, vignette, slight lens fringe, grain, fade.
import * as THREE from 'three';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const mk = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: 'precision highp float; varying vec2 vUv;\n' + frag, uniforms, depthTest: false, depthWrite: false, ...extra });

export class Post {
  constructor(renderer, samples) {
    this.r = renderer; this.samples = samples;
    this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null); this.quad.frustumCulled = false; this.scene.add(this.quad);
    this.mips = []; this.main = null; this.rays = null;
    this.mDown = mk(`
      uniform sampler2D tex; uniform vec2 px; uniform float first, thresh;
      vec3 pre(vec3 c) { if (first < 0.5) return c; if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0); c = clamp(c, vec3(0.0), vec3(80.0)); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); float w = max(l - thresh, 0.0) / max(l, 1e-4); return c * (w + 0.03); }
      void main() {
        vec3 a = pre(texture2D(tex, vUv + px * vec2(-1.0, -1.0)).rgb), b = pre(texture2D(tex, vUv + px * vec2(1.0, -1.0)).rgb);
        vec3 c = pre(texture2D(tex, vUv + px * vec2(-1.0, 1.0)).rgb), d = pre(texture2D(tex, vUv + px * vec2(1.0, 1.0)).rgb);
        vec3 e = pre(texture2D(tex, vUv).rgb);
        gl_FragColor = vec4((a + b + c + d) * 0.2 + e * 0.2, 1.0);
      }`, { tex: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 }, thresh: { value: 1 } });
    this.mUp = mk(`
      uniform sampler2D tex; uniform vec2 px;
      void main() {
        vec3 s = texture2D(tex, vUv + px * vec2(-1.0, -1.0)).rgb + texture2D(tex, vUv + px * vec2(1.0, -1.0)).rgb + texture2D(tex, vUv + px * vec2(-1.0, 1.0)).rgb + texture2D(tex, vUv + px * vec2(1.0, 1.0)).rgb;
        s += 2.0 * (texture2D(tex, vUv + px * vec2(-1.0, 0.0)).rgb + texture2D(tex, vUv + px * vec2(1.0, 0.0)).rgb + texture2D(tex, vUv + px * vec2(0.0, 1.0)).rgb + texture2D(tex, vUv + px * vec2(0.0, -1.0)).rgb);
        s += 4.0 * texture2D(tex, vUv).rgb;
        gl_FragColor = vec4(s / 16.0, 1.0);
      }`, { tex: { value: null }, px: { value: new THREE.Vector2() } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.mRays = mk(`
      uniform sampler2D tex; uniform vec2 sun; uniform float aspect;
      void main() {
        vec2 d = (sun - vUv);
        float len = length(d * vec2(aspect, 1.0));
        vec2 stp = d / 40.0 * min(1.0, 0.9 / max(len, 1e-3));
        vec2 uv = vUv; vec3 acc = vec3(0.0); float w = 1.0, tw = 0.0;
        float jit = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        uv += stp * jit;
        for (int i = 0; i < 40; i++) {
          vec3 c = texture2D(tex, uv).rgb;
          acc += min(c, vec3(8.0)) * w; tw += w; w *= 0.965; uv += stp;
        }
        gl_FragColor = vec4(acc / tw, 1.0);
      }`, { tex: { value: null }, sun: { value: new THREE.Vector2() }, aspect: { value: 1 } });
    this.mFinal = mk(`
      uniform sampler2D tScene, tBloom, tRays, tAO; uniform float aoK, exposure, bloom, rays, time, fade, sat, contrast, fringe, vign, grain;
      uniform vec3 tint, lift, shTint, hiTint; uniform vec2 res;
      vec3 RRTAndODTFit(vec3 v) { vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
      vec3 aces(vec3 c) {
        const mat3 I = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
        const mat3 O = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
        return clamp(O * RRTAndODTFit(I * c), 0.0, 1.0);
      }
      void main() {
        vec2 q = vUv - 0.5;
        vec3 c;
        if (fringe > 0.0) {
          vec2 o = q * dot(q, q) * fringe * 0.012;
          c = vec3(texture2D(tScene, vUv - o).r, texture2D(tScene, vUv).g, texture2D(tScene, vUv + o).b);
        } else c = texture2D(tScene, vUv).rgb;
        if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0);
        if (aoK > 8.0) { gl_FragColor = vec4(vec3(texture2D(tAO, vUv).r), 1.0); return; } // ?ao=9 shows the occlusion buffer
        if (aoK > 0.0) { float o = texture2D(tAO, vUv).r; c *= mix(1.0, o, aoK * (1.0 - smoothstep(0.2, 1.2, dot(c, vec3(0.2126, 0.7152, 0.0722))))); } // lamps and neon stay lit
        vec3 b = texture2D(tBloom, vUv).rgb;
        c += b * bloom + texture2D(tRays, vUv).rgb * rays;
        c *= exposure;
        c = aces(c * 1.05);
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, sat);
        // split toning: painted shadows are cool and coloured, lights warm
        { float mx = max(c.r, max(c.g, c.b)), cs = (mx - min(c.r, min(c.g, c.b))) / max(mx, 1e-4);
          c *= mix(mix(shTint, hiTint, smoothstep(0.03, 0.75, l)), vec3(1.0), cs * 0.85); } // split tone greys, leave vivid colours alone
        c = (c - 0.5) * contrast + 0.5;
        c = max(c, 0.0) * tint + lift * (1.0 - c);
        c = pow(max(c, 0.0), vec3(1.0 / 2.2));
        c *= 1.0 - dot(q, q) * vign;
        float g = fract(sin(dot(gl_FragCoord.xy + time * 61.0, vec2(12.9898, 78.233))) * 43758.5453);
        c += (g - 0.5) / 120.0 * grain;
        c *= fade;
        gl_FragColor = vec4(c, 1.0);
      }`, { tScene: { value: null }, tBloom: { value: null }, tRays: { value: null }, tAO: { value: null }, aoK: { value: 0 }, exposure: { value: 1 }, bloom: { value: 0.5 }, rays: { value: 0 }, time: { value: 0 }, fade: { value: 1 },
      sat: { value: 1.1 }, contrast: { value: 1.03 }, fringe: { value: 1 }, vign: { value: 0.4 }, tint: { value: new THREE.Vector3(1, 1, 1) }, lift: { value: new THREE.Vector3(0, 0, 0) }, res: { value: new THREE.Vector2() }, grain: { value: 1 }, shTint: { value: new THREE.Vector3(1, 1, 1) }, hiTint: { value: new THREE.Vector3(1, 1, 1) } });
    // painterly pass: smooth Kuwahara (four sectors, blended by their variance) gives flat brushy patches,
    // a soft dark line where colours change (like a gouache wash pooling at its edge), and paper grain.
    // screen-space ambient occlusion (half resolution, depth only): contact shadows under people, rocks, eaves
    this.mAO = mk(`
      uniform sampler2D tDepth; uniform mat4 projInv; uniform vec2 px, rScale; uniform float radius, strength, maxDist;
      vec3 vpos(vec2 uv, float d) { vec4 p = projInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
      // always reconstruct at full-resolution texel centres: a half-res pixel centre sits on a texel border, and rounding
      // there can pick the same texel for a point and its neighbour (degenerate normals, lines across flat floors and water)
      vec2 snap(vec2 uv) { return (floor(uv / px) + 0.5) * px; }
      vec3 vpos(vec2 uv) { uv = snap(uv); return vpos(uv, texture2D(tDepth, uv).r); }
      void main() {
        vec2 uv0 = snap(vUv);
        float d = texture2D(tDepth, uv0).r;
        if (d >= 0.99999) { gl_FragColor = vec4(1.0, 1e4, 0.0, 1.0); return; }
        vec3 p = vpos(uv0, d);
        // normal from the flatter of the two neighbours on each axis (no halos across silhouettes)
        vec3 l = vpos(uv0 - vec2(px.x, 0.0)), r = vpos(uv0 + vec2(px.x, 0.0)), b = vpos(uv0 - vec2(0.0, px.y)), t = vpos(uv0 + vec2(0.0, px.y));
        vec3 dx = abs(r.z - p.z) < abs(p.z - l.z) ? r - p : p - l, dy = abs(t.z - p.z) < abs(p.z - b.z) ? t - p : p - b;
        vec3 n = normalize(cross(dx, dy));
        float z = -p.z, fade = 1.0 - smoothstep(maxDist * 0.55, maxDist, z);
        if (fade <= 0.0) { gl_FragColor = vec4(1.0, z, 0.0, 1.0); return; }
        vec2 rs = min(rScale * radius / z, vec2(0.15));
        float ang = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        float sum = 0.0, r2 = radius * radius;
        for (int i = 0; i < 12; i++) {
          float fi = (float(i) + 0.5) / 12.0, a = ang + float(i) * 2.39996;
          vec2 uv = uv0 + vec2(cos(a), sin(a)) * rs * fi;
          vec3 v = vpos(uv) - p; float vv = dot(v, v);
          // angle bias: near-coplanar samples (depth quantisation on long flat floors and water) never occlude
          float c = max(dot(v, n) * inversesqrt(vv + 1e-6) - 0.25, 0.0) / (1.0 + vv / r2);
          sum += c * (1.0 - smoothstep(r2, r2 * 4.0, vv));
        }
        float ao = clamp(1.0 - strength * sum / 12.0 * 1.6, 0.0, 1.0);
        gl_FragColor = vec4(mix(1.0, ao, fade), z, 0.0, 1.0);
      }`, { tDepth: { value: null }, projInv: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() }, rScale: { value: new THREE.Vector2() }, radius: { value: 0.7 }, strength: { value: 1.2 }, maxDist: { value: 80 } });
    this.mAOBlur = mk(`
      uniform sampler2D tex; uniform vec2 dir;
      void main() {
        vec2 c = texture2D(tex, vUv).rg; float s = c.r * 0.2, w = 0.2, tol = 0.04 * c.g + 0.05;
        for (int i = 1; i <= 4; i++) {
          float k = 0.2 * exp(-float(i * i) / 8.0);
          vec2 a = texture2D(tex, vUv + dir * float(i)).rg, b = texture2D(tex, vUv - dir * float(i)).rg;
          float wa = k * max(0.0, 1.0 - abs(a.g - c.g) / tol), wb = k * max(0.0, 1.0 - abs(b.g - c.g) / tol);
          s += a.r * wa + b.r * wb; w += wa + wb;
        }
        gl_FragColor = vec4(s / w, c.g, 0.0, 1.0);
      }`, { tex: { value: null }, dir: { value: new THREE.Vector2() } });
    this.mPaint = mk(`
      uniform sampler2D tex; uniform vec2 px; uniform float spread, paint, ink, paper, time, fade;
      float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
      vec3 sec(vec2 dir, inout float var) {
        vec3 m = vec3(0.0), m2 = vec3(0.0);
        for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) {
          vec3 c = texture2D(tex, vUv + vec2(float(i) * dir.x, float(j) * dir.y) * px * spread).rgb;
          m += c; m2 += c * c;
        }
        m /= 16.0; vec3 v = abs(m2 / 16.0 - m * m); var = v.r + v.g + v.b;
        return m;
      }
      void main() {
        vec3 src = texture2D(tex, vUv).rgb;
        float v0, v1, v2, v3;
        vec3 a = sec(vec2(-1.0, -1.0), v0), b = sec(vec2(1.0, -1.0), v1), c = sec(vec2(-1.0, 1.0), v2), d = sec(vec2(1.0, 1.0), v3);
        float w0 = 1.0 / (1e-5 + pow(v0 * 40.0, 4.0)), w1 = 1.0 / (1e-5 + pow(v1 * 40.0, 4.0)), w2 = 1.0 / (1e-5 + pow(v2 * 40.0, 4.0)), w3 = 1.0 / (1e-5 + pow(v3 * 40.0, 4.0));
        vec3 k = (a * w0 + b * w1 + c * w2 + d * w3) / (w0 + w1 + w2 + w3);
        vec3 col = mix(src, k, paint);
        float lk = dot(col, vec3(0.3, 0.59, 0.11));
        col = mix(vec3(lk), col, 1.0 + 0.18 * paint);
        col = mix(col, col * col * (3.0 - 2.0 * col), 0.35 * paint);
        // edge pooling from the luminance gradient of the source
        float l = dot(src, vec3(0.3, 0.59, 0.11));
        vec2 e = px * spread * 1.2;
        float gx = dot(texture2D(tex, vUv + vec2(e.x, 0.0)).rgb - texture2D(tex, vUv - vec2(e.x, 0.0)).rgb, vec3(0.3, 0.59, 0.11));
        float gy = dot(texture2D(tex, vUv + vec2(0.0, e.y)).rgb - texture2D(tex, vUv - vec2(0.0, e.y)).rgb, vec3(0.3, 0.59, 0.11));
        float edge = smoothstep(0.05, 0.35, length(vec2(gx, gy)));
        col *= 1.0 - edge * ink * (0.35 + 0.65 * (1.0 - l));
        // paper: large soft blotches and fine fibres, stronger in the light areas (pigment is thin there)
        vec2 pp = gl_FragCoord.xy;
        float blot = n2(pp * 0.006) * 0.6 + n2(pp * 0.02) * 0.4;
        float fib = n2(pp * vec2(0.35, 0.08)) * 0.5 + n2(pp * 0.5) * 0.5;
        float lum = dot(col, vec3(0.3, 0.59, 0.11));
        col *= 1.0 + ((blot - 0.5) * 0.07 + (fib - 0.5) * 0.045) * paper * (0.4 + lum);
        float g = h21(pp + fract(time) * 91.0);
        col += (g - 0.5) / 160.0;
        gl_FragColor = vec4(col, 1.0);
      }`, { tex: { value: null }, px: { value: new THREE.Vector2() }, spread: { value: 1.3 }, paint: { value: 1 }, ink: { value: 0.35 }, paper: { value: 1 }, time: { value: 0 }, fade: { value: 1 } });
  }
  setSize(w, h) {
    w = Math.max(8, Math.floor(w)); h = Math.max(8, Math.floor(h));
    if (this.main && this.main.width === w && this.main.height === h) return false;
    this.dispose();
    const opt = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    this.main = new THREE.WebGLRenderTarget(w, h, { ...opt, depthBuffer: true, samples: this.samples });
    this.main.depthTexture = new THREE.DepthTexture(w, h); this.main.depthTexture.type = THREE.FloatType;
    const ao = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    this.aoA = new THREE.WebGLRenderTarget(w >> 1, h >> 1, ao); this.aoB = new THREE.WebGLRenderTarget(w >> 1, h >> 1, ao);
    let mw = w >> 1, mh = h >> 1;
    for (let i = 0; i < 6 && mw > 4 && mh > 4; i++) { this.mips.push(new THREE.WebGLRenderTarget(mw, mh, opt)); mw >>= 1; mh >>= 1; }
    this.pre = new THREE.WebGLRenderTarget(this.mips[1].width, this.mips[1].height, opt);
    this.rays = new THREE.WebGLRenderTarget(this.mips[1].width, this.mips[1].height, opt);
    this.ldr = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    return true;
  }
  dispose() {
    if (this.main) this.main.dispose();
    for (const m of this.mips) m.dispose(); this.mips = [];
    if (this.rays) { this.rays.dispose(); this.pre.dispose(); this.ldr.dispose(); }
    if (this.aoA) { this.main.depthTexture && this.main.depthTexture.dispose(); this.aoA.dispose(); this.aoB.dispose(); this.aoA = null; }
  }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  render(o) {
    const r = this.r;
    const ac = r.autoClear; r.autoClear = false;
    let src = this.main;
    for (let i = 0; i < this.mips.length; i++) {
      const m = this.mDown.uniforms;
      m.tex.value = src.texture; m.px.value.set(1 / src.width, 1 / src.height); m.first.value = i === 0 ? 1 : 0; m.thresh.value = o.thresh ?? 1;
      this.pass(this.mDown, this.mips[i]);
      if (i === 1 && o.rays > 0.001) {
        m.tex.value = this.mips[0].texture; m.px.value.set(1 / this.mips[0].width, 1 / this.mips[0].height); m.first.value = 0;
        this.pass(this.mDown, this.pre);
      }
      src = this.mips[i];
    }
    for (let i = this.mips.length - 1; i > 0; i--) {
      const m = this.mUp.uniforms;
      m.tex.value = this.mips[i].texture; m.px.value.set(1 / this.mips[i].width, 1 / this.mips[i].height);
      this.pass(this.mUp, this.mips[i - 1]);
    }
    const f = this.mFinal.uniforms;
    if (o.rays > 0.001) {
      const m = this.mRays.uniforms;
      m.tex.value = this.pre.texture; m.sun.value.copy(o.sunUV); m.aspect.value = this.main.width / this.main.height;
      this.pass(this.mRays, this.rays);
    }
    const aoK = o.ao > 0 && o.cam && this.main.depthTexture ? o.ao : 0;
    if (aoK > 0) {
      const a = this.mAO.uniforms, A = this.aoA, P = o.cam.projectionMatrix.elements;
      a.tDepth.value = this.main.depthTexture; a.projInv.value.copy(o.cam.projectionMatrixInverse);
      a.px.value.set(1 / this.main.width, 1 / this.main.height); a.rScale.value.set(P[0] * 0.5, P[5] * 0.5);
      a.radius.value = o.aoRadius ?? 0.7; a.strength.value = o.aoStrength ?? 2.4; a.maxDist.value = o.aoDist ?? 80;
      this.pass(this.mAO, A);
      const bl = this.mAOBlur.uniforms;
      bl.tex.value = A.texture; bl.dir.value.set(1 / A.width, 0); this.pass(this.mAOBlur, this.aoB);
      bl.tex.value = this.aoB.texture; bl.dir.value.set(0, 1 / A.height); this.pass(this.mAOBlur, A);
    }
    f.aoK.value = aoK; f.tAO.value = aoK > 0 ? this.aoA.texture : null;
    f.tScene.value = this.main.texture; f.tBloom.value = this.mips[0].texture; f.tRays.value = this.rays.texture;
    f.exposure.value = o.exposure; f.bloom.value = o.bloom; f.rays.value = o.rays > 0.001 ? o.rays : 0; f.time.value = o.time % 100; f.fade.value = o.fade;
    f.sat.value = o.sat ?? 1.1; f.contrast.value = o.contrast ?? 1.03; f.vign.value = o.vign ?? 0.4; f.fringe.value = o.fringe ?? 1;
    f.shTint.value.set(...(o.shTint || [0.92, 0.96, 1.12])); f.hiTint.value.set(...(o.hiTint || [1.05, 1.0, 0.93]));
    f.tint.value.set(...(o.tint || [1, 1, 1])); f.lift.value.set(...(o.lift || [0, 0, 0]));
    const paint = o.paint ?? 0;
    f.grain.value = paint > 0 ? 0 : 1;
    if (paint > 0) {
      this.pass(this.mFinal, this.ldr);
      const p = this.mPaint.uniforms;
      p.tex.value = this.ldr.texture; p.px.value.set(1 / this.ldr.width, 1 / this.ldr.height);
      p.spread.value = (o.spread ?? 1.0) * 2.2 * Math.max(0.5, this.ldr.height / 1080); p.paint.value = paint; p.ink.value = o.ink ?? 0.35; p.paper.value = o.paper ?? 1; p.time.value = o.time % 100;
      this.pass(this.mPaint, null);
    } else this.pass(this.mFinal, null);
    r.autoClear = ac;
  }
}
