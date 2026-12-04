// Sound textures that are synthesised once into buffers (cheaper and richer than live node graphs):
// rain made of thousands of single droplets, rain pattering on an umbrella, and murmuring voices built
// from a tiny formant synthesiser (Japanese-like morae, no real words).
const TAU = Math.PI * 2;
function mkRng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

// add a mono signal produced by fn(k) (k = sample index from start) into a looping stereo buffer
function addAt(L, R, start, n, pan, fn) {
  const len = L.length, gl = Math.cos((pan + 1) * Math.PI / 4), gr = Math.sin((pan + 1) * Math.PI / 4);
  for (let k = 0; k < n; k++) { const v = fn(k), i = (start + k) % len; L[i] += v * gl; R[i] += v * gr; }
}
function toBuffer(ac, L, R) { const b = ac.createBuffer(2, L.length, ac.sampleRate); b.copyToChannel(L, 0); b.copyToChannel(R, 1); return b; }

// ---------- rain ----------
// countless tiny ticks of drops on hard ground, some bubbly "plips" in puddles and a soft wash underneath
export function rainBuffer(ac, { sec = 9, density = 3200, plips = 18, wash = 0.045, seed = 7 } = {}) {
  const sr = ac.sampleRate, n = Math.floor(sec * sr), L = new Float32Array(n), R = new Float32Array(n), r = mkRng(seed);
  // wash: white noise, gently high-passed and low-passed
  let a = 0, b = 0, c = 0, d = 0;
  for (let i = 0; i < n; i++) { const wl = r() * 2 - 1, wr = r() * 2 - 1; a += (wl - a) * 0.35; b += (wr - b) * 0.35; c += (a - c) * 0.02; d += (b - d) * 0.02; L[i] = (a - c) * wash; R[i] = (b - d) * wash; }
  for (let j = 0; j < density * sec; j++) {
    const st = Math.floor(r() * n), f = 1800 + r() * 7000, dec = (0.0006 + r() * 0.0025) * sr, amp = 0.05 * Math.pow(r(), 2.5) + 0.002, w = TAU * f / sr, ph = r() * TAU;
    addAt(L, R, st, Math.floor(dec * 5), r() * 2 - 1, (k) => amp * Math.exp(-k / dec) * Math.sin(w * k + ph));
  }
  // bubbles: a drop hitting water rings at a rising pitch (Minnaert resonance)
  for (let j = 0; j < plips * sec; j++) {
    const st = Math.floor(r() * n), f0 = 700 + r() * 2200, dec = (0.006 + r() * 0.018) * sr, amp = 0.006 + 0.022 * Math.pow(r(), 3);
    let ph = 0;
    addAt(L, R, st, Math.floor(dec * 5), r() * 1.6 - 0.8, (k) => { ph += TAU * f0 * (1 + 1.8 * k / (dec * 5)) / sr; return amp * Math.exp(-k / dec) * Math.sin(ph); });
  }
  return toBuffer(ac, L, R);
}

// drops landing on a taut umbrella just above the listener: soft low taps
export function umbrellaBuffer(ac, { sec = 7, density = 28, seed = 11 } = {}) {
  const sr = ac.sampleRate, n = Math.floor(sec * sr), L = new Float32Array(n), R = new Float32Array(n), r = mkRng(seed);
  for (let j = 0; j < density * sec; j++) {
    const st = Math.floor(r() * n), f = 260 + r() * 520, dec = (0.008 + r() * 0.02) * sr, amp = 0.04 + 0.12 * Math.pow(r(), 2), w = TAU * f / sr;
    let cl = 0;
    addAt(L, R, st, Math.floor(dec * 5), r() * 0.8 - 0.4, (k) => { cl = k < 40 ? (r() * 2 - 1) * (1 - k / 40) * 0.6 : 0; return amp * Math.exp(-k / dec) * (Math.sin(w * k) + cl); });
  }
  return toBuffer(ac, L, R);
}

// ---------- voices ----------
// Japanese vowels (F1, F2, F3 in Hz) for a male voice; scaled for female voices
const VOW = { a: [800, 1250, 2600], i: [300, 2250, 3000], u: [340, 1350, 2400], e: [480, 1900, 2600], o: [500, 880, 2500] };
const VK = Object.keys(VOW);
const CONS = ['', '', 'k', 't', 's', 'n', 'm', 'h', 'r', 'g', 'd', 'sh', 'ts', 'y', 'w'];

// One speaker: returns an array of {start, dur, f0, vowel, cons, amp, aspirate} morae
function speech(r, { sec, f0, rate = 7.5, phrase = [0.7, 3.2], pause = [0.4, 2.6], start = 0 }) {
  const out = []; let t = start;
  while (t < sec) {
    const plen = phrase[0] + r() * (phrase[1] - phrase[0]), n = Math.max(2, Math.round(plen * rate));
    const accent = Math.floor(r() * Math.min(4, n)); // pitch falls after the accented mora
    for (let i = 0; i < n; i++) {
      const pos = i / n, dur = (1 / rate) * (0.8 + r() * 0.45) * (i === n - 1 ? 1.5 : 1);
      const hi = i <= accent && i > 0 ? 1.12 : i === 0 ? 1.0 : 0.94;
      out.push({ start: t, dur, f0: f0 * hi * (1.12 - 0.25 * pos), vowel: VK[Math.floor(r() * 5)], cons: CONS[Math.floor(r() * CONS.length)], amp: (0.7 + r() * 0.3) * (i === n - 1 ? 0.7 : 1), last: i === n - 1 });
      t += dur;
    }
    t += pause[0] + r() * (pause[1] - pause[0]);
  }
  return out;
}

// render morae into L/R with a buzzy glottal source through three parallel formant resonators
function renderVoice(sr, L, R, morae, { pan = 0, gain = 1, female = false, breath = 0.04, wrap = true }) {
  const len = L.length, fs = female ? 1.17 : 1, gl = Math.cos((pan + 1) * Math.PI / 4) * gain, gr = Math.sin((pan + 1) * Math.PI / 4) * gain;
  let ph = 0, tilt = 0, F = [500, 1500, 2500], env = 0;
  const y1 = [0, 0, 0], y2 = [0, 0, 0], co = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], amps = [1, 0.55, 0.25], bw = [90, 110, 170];
  let nseed = 12345;
  const noise = () => { nseed = (nseed * 1103515245 + 12345) & 0x7fffffff; return nseed / 0x3fffffff - 1; };
  for (const m of morae) {
    const s0 = Math.floor(m.start * sr), n = Math.floor(m.dur * sr), tgt = VOW[m.vowel].map((v) => v * fs);
    const consLen = m.cons ? Math.floor(sr * (m.cons === 's' || m.cons === 'sh' || m.cons === 'ts' || m.cons === 'h' ? 0.06 : 0.025)) : 0;
    const voicedCons = 'nmrgdyw'.includes(m.cons[0] || '_');
    for (let k = 0; k < n; k++) {
      const i = s0 + k; if (!wrap && i >= len) break;
      if ((k & 31) === 0) { // update formants (coarticulation glide) and filter coefficients
        for (let j = 0; j < 3; j++) { F[j] += (tgt[j] - F[j]) * 0.18; const rr = Math.exp(-Math.PI * bw[j] / sr); co[j][0] = 2 * rr * Math.cos(TAU * F[j] / sr); co[j][1] = -rr * rr; co[j][2] = 1 - rr; }
      }
      // amplitude: consonant gap, vowel, release at the end of the mora
      const u = k / n;
      let target = m.amp * (k < consLen ? (voicedCons ? 0.35 : 0.04) : 1) * (m.last ? Math.min(1, (1 - u) * 2.5) : 1);
      env += (target - env) * 0.004;
      const f0 = m.f0 * (1 + 0.015 * Math.sin(i * 0.0007)) * (m.last ? 1 - 0.12 * u : 1);
      ph += f0 / sr; if (ph >= 1) ph -= 1;
      // glottal pulse (falling sawtooth, softened) plus breath
      const src = (1 - 2 * ph);
      tilt += (src - tilt) * 0.25;
      let x = tilt * env + noise() * env * breath;
      // fricatives and bursts: shaped noise during the consonant
      if (k < consLen && !voicedCons) x += noise() * m.amp * (m.cons === 's' || m.cons === 'sh' ? 0.35 : m.cons === 'h' ? 0.2 : 0.5) * (1 - k / consLen);
      let y = 0;
      for (let j = 0; j < 3; j++) { const v = co[j][2] * x + co[j][0] * y1[j] + co[j][1] * y2[j]; y2[j] = y1[j]; y1[j] = v; y += v * amps[j]; }
      // sibilants bypass the vowel filter a little so they stay bright
      if (k < consLen && (m.cons === 's' || m.cons === 'sh' || m.cons === 'ts')) y += (noise() - noise()) * 0.06 * m.amp;
      const idx = i % len; L[idx] += y * gl; R[idx] += y * gr;
    }
  }
}

// a loop of many people talking at once
export function crowdBuffer(ac, { sec = 14, voices = 12, seed = 3, rate = 7.5, spread = 0.9, female = 0.45 } = {}) {
  const sr = ac.sampleRate, n = Math.floor(sec * sr), L = new Float32Array(n), R = new Float32Array(n), r = mkRng(seed);
  for (let v = 0; v < voices; v++) {
    const fem = r() < female, f0 = fem ? 185 + r() * 70 : 95 + r() * 45;
    const m = speech(r, { sec, f0, rate: rate * (0.85 + r() * 0.3), start: r() * 2 });
    renderVoice(sr, L, R, m, { pan: (r() * 2 - 1) * spread, gain: 0.5 + r() * 0.5, female: fem });
  }
  normalize(L, R, 0.5);
  return toBuffer(ac, L, R);
}

// one phrase from one speaker (a call, an announcement)
export function phraseBuffer(ac, { morae = 10, f0 = 210, female = true, rate = 8, seed = 5, rising = false, tail = 0.4 } = {}) {
  const sr = ac.sampleRate, r = mkRng(seed), list = [];
  let t = 0.05;
  for (let i = 0; i < morae; i++) {
    const dur = (1 / rate) * (0.85 + r() * 0.35) * (i === morae - 1 ? 1.8 : 1), pos = i / morae;
    list.push({ start: t, dur, f0: f0 * (rising ? 1 + 0.35 * pos * pos : 1.12 - 0.22 * pos) * (i === 1 || i === 2 ? 1.1 : 1), vowel: VK[Math.floor(r() * 5)], cons: CONS[Math.floor(r() * CONS.length)], amp: 1, last: i === morae - 1 });
    t += dur;
  }
  const n = Math.floor((t + tail) * sr), L = new Float32Array(n), R = new Float32Array(n);
  renderVoice(sr, L, R, list, { female, wrap: false, gain: 1 });
  normalize(L, R, 0.7);
  return toBuffer(ac, L, R);
}

// a short burst of laughter: aspirated "ha-ha-ha" falling in pitch
export function laughBuffer(ac, { seed = 9, female = true } = {}) {
  const sr = ac.sampleRate, r = mkRng(seed), list = [], n0 = 4 + Math.floor(r() * 4), f0 = female ? 260 + r() * 90 : 150 + r() * 50;
  let t = 0.02;
  for (let i = 0; i < n0; i++) { const dur = 0.13 + r() * 0.05; list.push({ start: t, dur, f0: f0 * (1.15 - i * 0.06), vowel: r() < 0.8 ? 'a' : 'e', cons: 'h', amp: 1 - i * 0.08, last: false }); t += dur + 0.02; }
  const n = Math.floor((t + 0.2) * sr), L = new Float32Array(n), R = new Float32Array(n);
  renderVoice(sr, L, R, list, { female, wrap: false, breath: 0.25 });
  normalize(L, R, 0.7);
  return toBuffer(ac, L, R);
}

function normalize(L, R, peak) {
  let m = 0; for (let i = 0; i < L.length; i++) m = Math.max(m, Math.abs(L[i]), Math.abs(R[i]));
  if (m > 0) { const k = peak / m; for (let i = 0; i < L.length; i++) { L[i] *= k; R[i] *= k; } }
}
