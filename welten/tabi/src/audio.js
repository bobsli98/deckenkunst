// Procedural soundscapes (WebAudio, no samples). Each scene has its own ambience; they crossfade on scene change.
// No music – only the sounds of the places: birds, crows, temple bells, wind in bamboo, water, shishi-odoshi,
// crickets, rail clatter, crossing bells, station chimes, izakaya murmur, rain and city.
import { clamp } from './util.js';
import { rainBuffer, umbrellaBuffer, crowdBuffer, phraseBuffer, laughBuffer } from './audiobufs.js';

const R = Math.random;
const rr = (a, b) => a + (b - a) * R();

export class Audio {
  constructor() { this.ac = null; this.muted = false; this.scape = null; this.vol = 0.8; }
  start(ctx) {
    if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC && !ctx) return;
    const ac = this.ac = ctx || new AC();
    // bus -> gentle compressor -> master volume -> brickwall-ish limiter -> speakers
    this.master = ac.createGain(); this.master.gain.value = 0;
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -4; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.2;
    this.master.connect(lim); lim.connect(ac.destination);
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -20; comp.knee.value = 10; comp.ratio.value = 2.5; comp.attack.value = 0.02; comp.release.value = 0.4;
    this.bus = ac.createGain(); this.bus.connect(comp); comp.connect(this.master);
    this.cache = {};
    this.master.gain.linearRampToValueAtTime(this.muted ? 0 : this.vol, ac.currentTime + 2);
    // reverbs: a short room and a long hall
    this.hall = this.makeVerb(4.2, 2.4); this.room = this.makeVerb(1.1, 3.5);
    // noise buffers: white, pink, brown
    const len = ac.sampleRate * 6;
    const mk = (fn) => { const b = ac.createBuffer(2, len, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); fn(d); } return b; };
    this.white = mk((d) => { for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1; });
    this.pink = mk((d) => { let b0 = 0, b1 = 0, b2 = 0; for (let i = 0; i < d.length; i++) { const w = R() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; } });
    this.brown = mk((d) => { let l = 0; for (let i = 0; i < d.length; i++) { l = (l + 0.02 * (R() * 2 - 1)) / 1.02; d[i] = l * 3.2; } });
  }
  makeVerb(sec, decay) {
    const ac = this.ac, n = Math.floor(ac.sampleRate * sec), ir = ac.createBuffer(2, n, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); for (let i = 0; i < n; i++) q[i] = (R() * 2 - 1) * Math.pow(1 - i / n, decay); }
    const cv = ac.createConvolver(); cv.buffer = ir; const g = ac.createGain(); g.gain.value = 1; cv.connect(g); g.connect(this.bus);
    return cv;
  }
  buf(key, fn) { return this.cache[key] || (this.cache[key] = fn(this.ac)); }
  setVolume(v) { this.vol = clamp(v, 0, 1.6); if (this.ac && !this.muted) this.master.gain.setTargetAtTime(this.vol, this.ac.currentTime, 0.2); }
  setMuted(m) { this.muted = m; if (this.ac) this.master.gain.setTargetAtTime(m ? 0 : this.vol, this.ac.currentTime, 0.3); }
  play(name) {
    if (!this.ac) return;
    if (this.scape) this.scape.stop(2.5);
    const S = SCAPES[name]; this.scape = S ? new Scape(this, S) : null;
  }
  update(dt, info) { if (this.scape && this.ac) this.scape.tick(dt, info); }
  fadeOut(sec) { if (this.scape) this.scape.out.gain.setTargetAtTime(0, this.ac.currentTime, sec / 3); }
}

// A running soundscape: owns an output gain, continuous layers and a list of timed events.
class Scape {
  constructor(A, def) {
    this.A = A; this.ac = A.ac; this.def = def;
    const ac = this.ac;
    this.out = ac.createGain(); this.out.gain.value = 0; this.out.gain.setTargetAtTime(def.gain ?? 1, ac.currentTime, 1.2);
    this.out.connect(A.bus);
    this.hallSend = ac.createGain(); this.hallSend.gain.value = def.hall ?? 0.3; this.out.connect(this.hallSend); this.hallSend.connect(A.hall);
    this.roomSend = ac.createGain(); this.roomSend.gain.value = def.room ?? 0; this.out.connect(this.roomSend); this.roomSend.connect(A.room);
    this.nodes = []; this.timers = {}; this.t = 0; this.stepAcc = 0; this.state = {};
    def.init && def.init(this);
  }
  stop(sec) {
    const ac = this.ac; this.out.gain.cancelScheduledValues(ac.currentTime); this.out.gain.setTargetAtTime(0, ac.currentTime, sec / 3);
    const nodes = this.nodes, out = this.out, hs = this.hallSend, rs = this.roomSend;
    setTimeout(() => { for (const n of nodes) { try { n.stop(); } catch (e) { /* */ } } try { out.disconnect(); hs.disconnect(); rs.disconnect(); } catch (e) { /* */ } }, sec * 1000 + 1500);
    this.dead = true;
  }
  tick(dt, info) {
    if (this.dead) return;
    this.t += dt;
    const d = this.def;
    d.update && d.update(this, dt, info);
    for (const [k, ev] of Object.entries(d.events || {})) {
      if (this.timers[k] === undefined) this.timers[k] = rr(ev.first?.[0] ?? 2, ev.first?.[1] ?? ev.every[1]);
      this.timers[k] -= dt;
      if (this.timers[k] <= 0) { this.timers[k] = rr(ev.every[0], ev.every[1]); if (!ev.when || ev.when(this, info)) ev.fn(this, info); }
    }
    // footsteps
    if (d.steps && info.speed > 0.15) {
      this.stepAcc += dt * (1.55 + info.speed * 0.25) * clamp(info.speed / 1.0, 0.4, 1.2);
      if (this.stepAcc >= 1) { this.stepAcc -= 1; d.steps(this, info); }
    }
  }
  // ---- building blocks ----
  noise(buf = 'pink', type = 'bandpass', freq = 800, q = 0.7, gain = 0.1, pan = 0) {
    const ac = this.ac, s = ac.createBufferSource(); s.buffer = this.A[buf]; s.loop = true; s.playbackRate.value = rr(0.9, 1.1);
    const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ac.createGain(); g.gain.value = gain;
    s.connect(f); f.connect(g); this.panTo(g, pan); s.start(0, rr(0, 5)); this.nodes.push(s);
    return { s, f, g };
  }
  // a looping synthesised texture (see audiobufs.js), optionally filtered
  loop(buffer, gain, { filter = null, freq = 1000, q = 0.7, rate = 1, offset = null } = {}) {
    const ac = this.ac, s = ac.createBufferSource(); s.buffer = buffer; s.loop = true; s.playbackRate.value = rate;
    const g = ac.createGain(); g.gain.value = gain; let f = null;
    if (filter) { f = ac.createBiquadFilter(); f.type = filter; f.frequency.value = freq; f.Q.value = q; s.connect(f); f.connect(g); } else s.connect(g);
    g.connect(this.out); s.start(0, offset ?? rr(0, buffer.duration)); this.nodes.push(s);
    return { s, g, f };
  }
  // play a synthesised one-shot (voice, laugh) with an optional filter chain
  shot(buffer, vol, pan = 0, { rate = 1, filters = [], t = this.ac.currentTime } = {}) {
    const ac = this.ac, s = ac.createBufferSource(); s.buffer = buffer; s.playbackRate.value = rate;
    const g = ac.createGain(); g.gain.value = vol; let n = s;
    for (const [type, freq, q] of filters) { const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q ?? 0.7; n.connect(f); n = f; }
    n.connect(g); this.panTo(g, pan); s.start(t);
    return { s, g };
  }
  osc(type, freq, gain, pan = 0) {
    const ac = this.ac, o = ac.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = ac.createGain(); g.gain.value = gain; o.connect(g); this.panTo(g, pan); o.start(); this.nodes.push(o);
    return { o, g };
  }
  panTo(node, pan, dest = this.out) {
    if (pan && this.ac.createStereoPanner) { const p = this.ac.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); node.connect(p); p.connect(dest); return p; }
    node.connect(dest); return node;
  }
  env(g, t, a, peak, dec, hold = 0) {
    g.gain.value = 0; // silent until the envelope starts (the default of 1 would let a sub-sample start through)
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a);
    if (hold) g.gain.setValueAtTime(peak, t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + dec);
  }
  // one-shot tone with optional glide
  tone(f0, f1, dur, vol, type = 'sine', pan = 0, t = this.ac.currentTime, attack = 0.01, dest) {
    const ac = this.ac, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    this.env(g, t, attack, vol, Math.max(0.01, dur - attack));
    o.connect(g); this.panTo(g, pan, dest || this.out); o.start(t); o.stop(t + dur + 0.05);
    return { o, g };
  }
  // filtered noise burst
  burst(freq, q, dur, vol, pan = 0, t = this.ac.currentTime, type = 'bandpass', buf = 'white', attack = 0.003) {
    const ac = this.ac, s = ac.createBufferSource(); s.buffer = this.A[buf];
    const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ac.createGain(); this.env(g, t, attack, vol, dur);
    s.connect(f); f.connect(g); this.panTo(g, pan); s.start(t, rr(0, 5)); s.stop(t + attack + dur + 0.05);
    return { s, f, g };
  }
  // inharmonic bell (bonshō / suzu / wind chime)
  bell(f, vol, dur, pan = 0, partials = [[1, 1], [2.0, 0.5], [2.76, 0.35], [5.4, 0.18], [8.9, 0.08]], t = this.ac.currentTime, beat = 0.7) {
    const ac = this.ac;
    for (const [m, a] of partials) {
      const o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain();
      o.frequency.value = f * m; o2.frequency.value = f * m + beat * m;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * a, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur / Math.sqrt(m));
      o.connect(g); o2.connect(g); this.panTo(g, pan); o.start(t); o2.start(t); o.stop(t + dur + 0.1); o2.stop(t + dur + 0.1);
    }
  }
  // hollow wooden knock (bamboo, shishi-odoshi, clappers)
  knock(f, vol, pan = 0, t = this.ac.currentTime, dec = 0.18) {
    this.tone(f, f * 0.92, dec, vol, 'sine', pan, t, 0.002);
    this.tone(f * 2.4, f * 2.2, dec * 0.4, vol * 0.4, 'triangle', pan, t, 0.001);
    this.burst(f * 3, 2, 0.02, vol * 0.6, pan, t, 'bandpass');
  }
  // bird calls
  chirp(pan = rr(-0.8, 0.8), vol = 0.05) {
    const t = this.ac.currentTime, n = 2 + Math.floor(R() * 5), base = rr(2800, 5200), kind = Math.floor(R() * 3);
    for (let i = 0; i < n; i++) {
      const tt = t + i * rr(0.07, 0.16), f = base * rr(0.85, 1.15);
      if (kind === 0) this.tone(f, f * rr(1.2, 1.5), rr(0.04, 0.09), vol, 'sine', pan, tt, 0.005);
      else if (kind === 1) this.tone(f * 1.3, f * 0.8, rr(0.05, 0.12), vol, 'sine', pan, tt, 0.005);
      else { this.tone(f, f * 1.05, 0.03, vol, 'sine', pan, tt, 0.003); }
    }
  }
  // the Japanese bush warbler: a long rising "hoooo" then a quick "ho-ke-kyo"
  uguisu(pan = rr(-0.7, 0.7), vol = 0.07) {
    const t = this.ac.currentTime;
    this.tone(1250, 1350, 1.3, vol * 0.8, 'sine', pan, t, 0.25);
    this.tone(1900, 2700, 0.16, vol, 'sine', pan, t + 1.45, 0.01);
    this.tone(2900, 2500, 0.12, vol, 'sine', pan, t + 1.65, 0.005);
    this.tone(3200, 1900, 0.32, vol * 0.9, 'sine', pan, t + 1.82, 0.01);
  }
  // brown-eared bulbul (hiyodori): loud, shrill "piii-yo" with a harsh edge
  hiyodori(pan = rr(-0.9, 0.9), vol = 0.05) {
    const ac = this.ac, t = ac.currentTime, n = 1 + Math.floor(R() * 2);
    for (let i = 0; i < n; i++) {
      const tt = t + i * rr(0.7, 0.9), o = ac.createOscillator(), m = ac.createOscillator(), mg = ac.createGain(), g = ac.createGain();
      o.frequency.setValueAtTime(rr(3300, 3700), tt); o.frequency.linearRampToValueAtTime(rr(3900, 4200), tt + 0.12); o.frequency.exponentialRampToValueAtTime(rr(2300, 2600), tt + 0.42);
      m.frequency.value = rr(60, 90); mg.gain.value = 260; m.connect(mg); mg.connect(o.frequency);
      this.env(g, tt, 0.02, vol, 0.42, 0.02);
      o.connect(g); this.panTo(g, pan); o.start(tt); m.start(tt); o.stop(tt + 0.5); m.stop(tt + 0.5);
    }
  }
  // great tit (shijūkara): "tsu-pii, tsu-pii, tsu-pii"
  shijukara(pan = rr(-0.9, 0.9), vol = 0.035) {
    const t = this.ac.currentTime, n = 2 + Math.floor(R() * 3), a = rr(4800, 5400), b = rr(3000, 3400);
    for (let i = 0; i < n; i++) { const tt = t + i * 0.36; this.tone(a, a * 0.95, 0.06, vol, 'sine', pan, tt, 0.004); this.tone(b * 1.04, b, 0.13, vol * 0.9, 'sine', pan, tt + 0.09, 0.005); }
  }
  crow(pan = rr(-0.9, 0.9), vol = 0.05) {
    const ac = this.ac, t = ac.currentTime, n = 1 + Math.floor(R() * 3);
    for (let i = 0; i < n; i++) {
      const tt = t + i * rr(0.45, 0.6), o = ac.createOscillator(), f = ac.createBiquadFilter(), f2 = ac.createBiquadFilter(), g = ac.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(rr(520, 600), tt); o.frequency.linearRampToValueAtTime(rr(380, 440), tt + 0.35);
      f.type = 'bandpass'; f.frequency.value = 1300; f.Q.value = 3; f2.type = 'bandpass'; f2.frequency.value = 2300; f2.Q.value = 4;
      this.env(g, tt, 0.03, vol, 0.33);
      o.connect(f); o.connect(f2); f.connect(g); f2.connect(g); this.panTo(g, pan); o.start(tt); o.stop(tt + 0.45);
    }
  }
}

// gravel / stone / wood / wet footsteps
function step(S, kind) {
  const t = S.ac.currentTime, p = rr(-0.15, 0.15);
  if (kind === 'gravel') { for (let i = 0; i < 6; i++) S.burst(rr(2500, 6000), 1.2, rr(0.02, 0.05), 0.022, p, t + i * rr(0.008, 0.02)); S.burst(400, 1, 0.06, 0.02, p, t, 'lowpass'); }
  if (kind === 'stone') { S.burst(180, 1, 0.07, 0.05, p, t, 'lowpass'); S.burst(3000, 1, 0.03, 0.008, p, t); }
  if (kind === 'wood') { S.knock(rr(150, 190), 0.03, p, t, 0.1); }
  if (kind === 'wet') { S.burst(200, 1, 0.07, 0.04, p, t, 'lowpass'); S.burst(rr(2500, 4000), 0.8, rr(0.08, 0.14), 0.014, p, t, 'bandpass', 'white', 0.02); }
  if (kind === 'floor') { S.burst(140, 1, 0.08, 0.04, p, t, 'lowpass'); }
}

// black kite (tonbi) circling high up: a long whistled "piiii" falling into a trill "hyororo"
function tonbi(S, pan = rr(-0.6, 0.6), vol = 0.035) {
  const ac = S.ac, t = ac.currentTime;
  S.tone(2300, 2550, 0.7, vol, 'sine', pan, t, 0.12);
  const o = ac.createOscillator(), g = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain();
  o.frequency.setValueAtTime(2450, t + 0.8); o.frequency.exponentialRampToValueAtTime(1500, t + 2.0);
  l.frequency.value = 11; lg.gain.value = 180; l.connect(lg); lg.connect(o.frequency);
  S.env(g, t + 0.8, 0.03, vol * 0.85, 1.2, 0.1);
  o.connect(g); S.panTo(g, pan); o.start(t + 0.8); l.start(t + 0.8); o.stop(t + 2.2); l.stop(t + 2.2);
}
// a duck: two or three nasal quacks
function quack(S, pan = rr(-0.7, 0.7), vol = 0.03) {
  const ac = S.ac, t = ac.currentTime, n = 1 + Math.floor(R() * 3);
  for (let i = 0; i < n; i++) {
    const tt = t + i * rr(0.18, 0.3), o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(rr(330, 380), tt); o.frequency.linearRampToValueAtTime(rr(260, 300), tt + 0.14);
    f.type = 'bandpass'; f.frequency.value = 1150; f.Q.value = 2.5; S.env(g, tt, 0.01, vol, 0.14);
    o.connect(f); f.connect(g); S.panTo(g, pan); o.start(tt); o.stop(tt + 0.2);
  }
}

// black-tailed gull (umineko): a nasal, cat-like "myaa", often repeated
function gull(S, pan = rr(-0.8, 0.8), vol = 0.03) {
  const ac = S.ac, t = ac.currentTime, n = 1 + Math.floor(R() * 4), f0 = rr(1050, 1350);
  for (let i = 0; i < n; i++) {
    const tt = t + i * rr(0.32, 0.5), o = ac.createOscillator(), f1 = ac.createBiquadFilter(), f2 = ac.createBiquadFilter(), g = ac.createGain(), d = rr(0.25, 0.4);
    o.type = 'sawtooth'; o.frequency.setValueAtTime(f0 * 0.9, tt); o.frequency.linearRampToValueAtTime(f0 * 1.12, tt + 0.06); o.frequency.exponentialRampToValueAtTime(f0 * 0.68, tt + d);
    f1.type = 'bandpass'; f1.frequency.value = 1900; f1.Q.value = 3; f2.type = 'bandpass'; f2.frequency.value = 3300; f2.Q.value = 5;
    S.env(g, tt, 0.025, vol * (i ? 0.85 : 1), d);
    o.connect(f1); o.connect(f2); f1.connect(g); f2.connect(g); S.panTo(g, pan); o.start(tt); o.stop(tt + d + 0.1);
  }
}
// a slow marine diesel: a sawtooth thud train through a low-pass, pulsing at the firing rate; returns its output gain
function diesel(S, f = 42, rate = 6.5) {
  const ac = S.ac, o = ac.createOscillator(), lp = ac.createBiquadFilter(), am = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain(), g = ac.createGain();
  o.type = 'sawtooth'; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = 230; lp.Q.value = 2;
  am.gain.value = 0.5; lfo.type = 'square'; lfo.frequency.value = rate; lg.gain.value = 0.5; lfo.connect(lg); lg.connect(am.gain);
  g.gain.value = 0; o.connect(lp); lp.connect(am); am.connect(g); g.connect(S.out); o.start(); lfo.start(); S.nodes.push(o, lfo);
  return { g, o, lfo };
}

const SCAPES = {
  // ---------- 0: Lake at dawn, Fuji mirrored ----------
  fuji: {
    hall: 0.45, gain: 3.6,
    init(S) {
      S.lap = S.noise('pink', 'bandpass', 520, 0.8, 0.0);
      S.lap2 = S.noise('white', 'bandpass', 1800, 0.6, 0.0, 0.3);
      S.air = S.noise('pink', 'lowpass', 300, 0.5, 0.02);
    },
    update(S, dt, info) {
      const ac = S.ac, near = info.near?.water ?? 0.5, w = Math.max(0, Math.sin(S.t * 0.9) * Math.sin(S.t * 0.37 + 1));
      S.lap.g.gain.setTargetAtTime((0.006 + near * 0.02) * (0.5 + w), ac.currentTime, 0.25);
      S.lap2.g.gain.setTargetAtTime((0.002 + near * 0.006) * (0.4 + w), ac.currentTime, 0.25);
    },
    events: {
      plip: { every: [0.6, 2.4], fn: (S, info) => { const t = S.ac.currentTime, v = 0.01 + (info.near?.water ?? 0.5) * 0.03, p = rr(-0.7, 0.7); S.burst(rr(250, 420), 1.2, rr(0.12, 0.25), v, p, t, 'lowpass', 'pink', 0.03); if (R() < 0.4) S.tone(rr(700, 1100), rr(1300, 1900), 0.05, v * 0.4, 'sine', p, t + 0.05, 0.004); } },
      tonbi: { every: [18, 35], first: [5, 10], fn: (S) => tonbi(S) },
      birds: { every: [4, 11], fn: (S) => S.chirp(undefined, 0.025) },
      shijukara: { every: [20, 40], fn: (S) => S.shijukara(undefined, 0.022) },
      quack: { every: [9, 20], first: [12, 20], fn: (S) => quack(S) },
      crow: { every: [30, 60], fn: (S) => S.crow(undefined, 0.02) },
      oar: { every: [1.75, 1.85], when: (S, info) => (info.near?.rower || 0) > 0.05, fn: (S, info) => { const t = S.ac.currentTime, v = 0.03 * info.near.rower; S.burst(900, 0.8, 0.35, v, -0.5, t, 'bandpass', 'white', 0.04); S.knock(150, v * 0.5, -0.5, t + 0.05, 0.08); } },
      creak: { every: [5, 11], when: (S, info) => !!info.wood, fn: (S) => S.tone(rr(180, 260), rr(220, 300), rr(0.3, 0.6), 0.006, 'sawtooth', rr(-0.3, 0.3), undefined, 0.15) },
      bell: { every: [80, 120], first: [25, 40], fn: (S) => S.bell(rr(64, 70), 0.035, 16, rr(-0.6, 0.6), [[1, 1], [2.02, 0.5], [2.98, 0.3], [4.1, 0.25], [5.4, 0.12]], undefined, 0.45) },
    },
    steps: (S, info) => step(S, info.wood ? 'wood' : 'gravel'),
  },
  // ---------- Cherry-blossom canal, spring morning ----------
  sakura: {
    hall: 0.3, gain: 3.0,
    init(S) {
      const A = S.A;
      S.flow = S.noise('pink', 'bandpass', 650, 0.7, 0.0);
      S.flow2 = S.noise('white', 'bandpass', 2400, 0.5, 0.0, 0.25);
      S.wind = S.noise('pink', 'lowpass', 420, 0.5, 0.02);
      S.leaves = S.noise('pink', 'bandpass', 3400, 0.6, 0.004, -0.3);
      S.crowdFar = S.loop(A.buf('crowd2', (ac) => crowdBuffer(ac, { voices: 14, seed: 8, sec: 17 })), 0.0, { filter: 'lowpass', freq: 1500 });
      S.crowdNear = S.loop(A.buf('crowd1', (ac) => crowdBuffer(ac, { voices: 10, seed: 3 })), 0.0, { filter: 'lowpass', freq: 3200 });
      S.rumble = S.noise('brown', 'lowpass', 160, 0.7, 0.0);
      S.rail = S.noise('white', 'bandpass', 1300, 1.2, 0.0);
    },
    update(S, dt, info) {
      const ac = S.ac, n = info.near || {}, g = 0.5 + 0.5 * Math.sin(S.t * 0.11) * Math.sin(S.t * 0.047 + 2), now = ac.currentTime;
      S.gust = g;
      S.flow.g.gain.setTargetAtTime(0.012 + 0.004 * Math.sin(S.t * 0.7), now, 0.4);
      S.flow2.g.gain.setTargetAtTime(0.003, now, 0.4);
      S.wind.g.gain.setTargetAtTime(0.012 + g * 0.03, now, 0.5);
      S.leaves.g.gain.setTargetAtTime(0.002 + g * 0.012, now, 0.4);
      S.crowdFar.g.gain.setTargetAtTime(0.018 + 0.01 * (n.stall || 0), now, 0.8);
      S.crowdNear.g.gain.setTargetAtTime(0.09 * (n.picnic || 0) ** 1.5, now, 0.6);
      const tr = n.train || 0;
      S.rumble.g.gain.setTargetAtTime(tr * 0.05, now, 0.6);
      S.rail.g.gain.setTargetAtTime(tr * 0.012, now, 0.4);
    },
    events: {
      uguisu: { every: [12, 26], first: [3, 7], fn: (S) => S.uguisu() },
      hiyodori: { every: [14, 30], fn: (S) => S.hiyodori(undefined, 0.03) },
      sparrows: { every: [1.5, 5], fn: (S) => { const t = S.ac.currentTime, p = rr(-0.8, 0.8), n = 2 + Math.floor(R() * 4); for (let i = 0; i < n; i++) S.tone(rr(3800, 4600), rr(3000, 3600), 0.05, 0.012, 'sine', p, t + i * rr(0.09, 0.16), 0.005); } },
      shijukara: { every: [18, 36], fn: (S) => S.shijukara(undefined, 0.022) },
      crow: { every: [35, 70], first: [40, 60], fn: (S) => S.crow(undefined, 0.02) },
      laugh: { every: [3, 7], when: (S, info) => (info.near?.picnic || 0) > 0.3, fn: (S, info) => { const t = S.ac.currentTime, v = 0.03 * info.near.picnic, p = rr(-0.5, 0.2), f = rr(380, 620), n = 3 + Math.floor(R() * 4); for (let i = 0; i < n; i++) { const tt = t + i * rr(0.12, 0.17); S.tone(f * rr(1.0, 1.08), f * 0.9, 0.09, v, 'triangle', p, tt, 0.01); S.burst(f * 3, 2, 0.08, v * 0.25, p, tt, 'bandpass'); } } },
      cheers: { every: [25, 45], first: [8, 14], when: (S, info) => (info.near?.picnic || 0) > 0.4, fn: (S, info) => { const t = S.ac.currentTime; for (let i = 0; i < 4; i++) S.bell(rr(1800, 2600), 0.012 * info.near.picnic, 0.25, rr(-0.4, 0.2), [[1, 1], [2.4, 0.4]], t + i * rr(0.02, 0.06), 3); } },
      bicycle: { every: [40, 80], first: [20, 35], fn: (S) => { const t = S.ac.currentTime, p = rr(-0.6, 0.6); S.bell(rr(2900, 3100), 0.02, 0.7, p, [[1, 1], [1.52, 0.5], [2.7, 0.3]], t, 6); S.bell(rr(2900, 3100), 0.016, 0.7, p, [[1, 1], [1.52, 0.5], [2.7, 0.3]], t + 0.18, 6); } },
      clack: { every: [0.55, 0.75], when: (S, info) => (info.near?.train || 0) > 0.1, fn: (S, info) => { const t = S.ac.currentTime, v = 0.03 * info.near.train; S.knock(rr(90, 110), v, 0, t, 0.08); S.knock(rr(90, 110), v * 0.8, 0, t + 0.12, 0.08); } },
      plip: { every: [2, 6], fn: (S) => { const t = S.ac.currentTime, p = rr(-0.6, 0.6); S.burst(rr(300, 500), 1.2, rr(0.1, 0.2), 0.012, p, t, 'lowpass', 'pink', 0.02); } },
      quack: { every: [20, 40], first: [10, 20], fn: (S) => quack(S, undefined, 0.022) },
      bell: { every: [70, 110], first: [45, 60], fn: (S) => S.bell(rr(70, 78), 0.03, 14, rr(-0.6, 0.6), [[1, 1], [2.02, 0.5], [2.98, 0.3], [4.1, 0.25], [5.4, 0.12]], undefined, 0.45) },
    },
    steps: (S, info) => step(S, info.wood ? 'wood' : 'stone'),
  },
  // ---------- Snowy onsen at night ----------
  onsen: {
    hall: 0.5, gain: 3.2,
    init(S) {
      S.pour = S.noise('white', 'bandpass', 1500, 0.6, 0.0, 0.3);
      S.pour2 = S.noise('pink', 'bandpass', 420, 0.8, 0.0, 0.3);
      S.wind = S.noise('pink', 'lowpass', 280, 0.5, 0.02);
      S.river = S.noise('pink', 'bandpass', 900, 0.4, 0.006, -0.2);
    },
    update(S, dt, info) {
      const ac = S.ac, n = info.near || {}, b = n.bath || 0, now = ac.currentTime, w = 0.5 + 0.5 * Math.sin(S.t * 0.07) * Math.sin(S.t * 0.031 + 1);
      S.pour.g.gain.setTargetAtTime(0.003 + b * b * 0.03 * (0.9 + 0.1 * Math.sin(S.t * 3.1)), now, 0.3);
      S.pour2.g.gain.setTargetAtTime(0.002 + b * b * 0.025, now, 0.3);
      S.wind.g.gain.setTargetAtTime(0.01 + w * 0.03, now, 0.8);
      S.river.g.gain.setTargetAtTime(0.004 + b * 0.008, now, 1);
    },
    events: {
      owl: { every: [22, 40], first: [6, 12], fn: (S) => { const t = S.ac.currentTime, p = rr(-0.8, 0.8); S.tone(380, 360, 0.35, 0.03, 'sine', p, t, 0.08); S.tone(400, 380, 0.25, 0.02, 'sine', p, t + 0.7, 0.06); S.tone(390, 360, 0.6, 0.03, 'sine', p, t + 1.15, 0.12); } },
      slide: { every: [25, 55], first: [15, 30], fn: (S) => { const t = S.ac.currentTime, p = rr(-0.7, 0.7); S.burst(900, 0.6, 0.6, 0.012, p, t, 'bandpass', 'pink', 0.25); S.burst(120, 0.7, 0.35, 0.05, p, t + 0.55, 'lowpass', 'brown', 0.02); } },
      drip: { every: [1, 3], when: (S, info) => (info.near?.bath || 0) > 0.3, fn: (S, info) => { const t = S.ac.currentTime, v = 0.012 * info.near.bath; S.tone(rr(900, 1500), rr(1600, 2400), 0.05, v, 'sine', rr(-0.6, 0.6), t, 0.004); } },
      splash: { every: [14, 26], when: (S, info) => (info.near?.bath || 0) > 0.5, fn: (S, info) => { const t = S.ac.currentTime; for (let i = 0; i < 3; i++) S.burst(rr(600, 1200), 0.8, rr(0.2, 0.4), 0.012 * info.near.bath, 0.3, t + i * rr(0.15, 0.3), 'bandpass', 'white', 0.03); } },
      creak: { every: [4, 9], when: (S, info) => !!info.wood, fn: (S) => S.tone(rr(160, 240), rr(200, 280), rr(0.3, 0.6), 0.006, 'sawtooth', rr(-0.3, 0.3), undefined, 0.15) },
      chime: { every: [18, 32], when: (S, info) => (info.near?.inn || 0) > 0.2, fn: (S, info) => { const t = S.ac.currentTime; for (let i = 0; i < 3; i++) S.bell(rr(1900, 2300), 0.01 * info.near.inn, 2.2, -0.5, [[1, 1], [2.76, 0.4]], t + i * rr(0.25, 0.6), 4); } },
      geta: { every: [30, 60], first: [10, 20], fn: (S) => { const t = S.ac.currentTime, p = rr(-0.7, 0.7); for (let i = 0; i < 6; i++) S.knock(rr(600, 750), 0.012 * (1 - i / 8), p, t + i * 0.42, 0.06); } },
      bell: { every: [55, 80], first: [30, 40], fn: (S) => S.bell(rr(56, 62), 0.04, 18, rr(-0.5, 0.5), [[1, 1], [2.02, 0.5], [2.98, 0.3], [4.1, 0.25], [5.4, 0.12]], undefined, 0.6) },
    },
    steps: (S, info) => { if (info.wood) return step(S, 'wood'); const t = S.ac.currentTime, p = rr(-0.15, 0.15); S.burst(rr(1800, 2600), 1.5, 0.12, 0.016, p, t, 'bandpass', 'white', 0.04); S.burst(260, 1, 0.1, 0.03, p, t, 'lowpass', 'pink', 0.02); },
  },
  // ---------- 1: Torii path on the mountain, morning ----------
  torii: {
    hall: 0.35, gain: 2.4,
    init(S) {
      S.wind = S.noise('pink', 'lowpass', 500, 0.5, 0.05);
      S.leaves = S.noise('pink', 'bandpass', 3200, 0.6, 0.012, 0.3);
      S.stream = S.noise('white', 'bandpass', 2200, 0.4, 0.0);
    },
    update(S, dt, info) {
      const g = 0.5 + 0.5 * Math.sin(S.t * 0.13) * Math.sin(S.t * 0.071 + 1);
      S.wind.g.gain.setTargetAtTime(0.03 + g * 0.05, S.ac.currentTime, 0.5);
      S.leaves.g.gain.setTargetAtTime(0.006 + g * 0.02, S.ac.currentTime, 0.5);
      S.stream.g.gain.setTargetAtTime((info.near?.water || 0) * 0.02, S.ac.currentTime, 1);
    },
    events: {
      birds: { every: [1.5, 6], fn: (S) => S.chirp(undefined, 0.045) },
      hiyodori: { every: [9, 22], first: [3, 6], fn: (S) => S.hiyodori(undefined, 0.035) },
      shijukara: { every: [12, 25], fn: (S) => S.shijukara(undefined, 0.03) },
      uguisu: { every: [14, 30], first: [4, 8], fn: (S) => S.uguisu() },
      crow: { every: [18, 40], fn: (S) => S.crow(undefined, 0.035) },
      bell: { every: [45, 70], first: [20, 30], fn: (S) => S.bell(rr(68, 76), 0.12, 14, rr(-0.5, 0.5), [[1, 1], [2.02, 0.5], [2.98, 0.3], [4.1, 0.25], [5.4, 0.12]], undefined, 0.5) },
      suzu: { every: [6, 10], when: (S, info) => (info.near?.shrine || 0) > 0.5, fn: (S) => { const t = S.ac.currentTime; for (let i = 0; i < 14; i++) S.bell(rr(2400, 3200), 0.012, 0.5, 0.2, [[1, 1], [2.7, 0.4]], t + i * rr(0.03, 0.08), 3); } },
    },
    steps: (S) => step(S, 'stone'),
  },
  // ---------- 2: Bamboo grove ----------
  bamboo: {
    hall: 0.25, gain: 3.4,
    init(S) {
      S.wind = S.noise('pink', 'lowpass', 400, 0.5, 0.04);
      S.rustle = S.noise('pink', 'bandpass', 2600, 0.5, 0.03);
      S.rustle2 = S.noise('white', 'highpass', 5500, 0.5, 0.008, 0.4);
      S.cicada = S.noise('white', 'bandpass', 4300, 6, 0, -0.6);
    },
    update(S, dt) {
      const ac = S.ac, g = Math.pow(0.5 + 0.5 * Math.sin(S.t * 0.09) * Math.sin(S.t * 0.23 + 2), 1.5);
      S.gust = g;
      S.wind.g.gain.setTargetAtTime(0.02 + g * 0.06, ac.currentTime, 0.4);
      S.rustle.g.gain.setTargetAtTime(0.008 + g * 0.05, ac.currentTime, 0.3);
      S.rustle.f.frequency.setTargetAtTime(2000 + g * 1500, ac.currentTime, 0.5);
      S.rustle2.g.gain.setTargetAtTime(0.002 + g * 0.012, ac.currentTime, 0.3);
      // higurashi-like cicada waves now and then
      const c = Math.max(0, Math.sin(S.t * 0.05 + 2)) ** 3;
      S.cicada.g.gain.setTargetAtTime(c * 0.012 * (0.6 + 0.4 * Math.sin(S.t * 9)), ac.currentTime, 0.05);
    },
    events: {
      knock: { every: [0.4, 3], fn: (S) => { if (R() > 0.2 + (S.gust || 0) * 0.8) return; const t = S.ac.currentTime, p = rr(-0.9, 0.9), f = rr(260, 520); const n = 1 + Math.floor(R() * 4); for (let i = 0; i < n; i++) S.knock(f * rr(0.95, 1.05), 0.03 * rr(0.5, 1), p, t + i * rr(0.08, 0.25), 0.22); } },
      creak: { every: [5, 14], fn: (S) => { const t = S.ac.currentTime; const { o, g } = S.tone(rr(90, 140), rr(110, 170), rr(0.6, 1.2), 0.008, 'sawtooth', rr(-0.8, 0.8), t, 0.2); } },
      birds: { every: [3, 9], fn: (S) => S.chirp(undefined, 0.035) },
      shijukara: { every: [15, 30], fn: (S) => S.shijukara(undefined, 0.025) },
      uguisu: { every: [25, 45], fn: (S) => S.uguisu(undefined, 0.05) },
    },
    steps: (S) => step(S, 'gravel'),
  },
  // ---------- 3: Garden with pond, shishi-odoshi, autumn afternoon ----------
  garden: {
    hall: 0.3, gain: 3.8,
    init(S) {
      S.water = S.noise('white', 'bandpass', 2600, 0.6, 0.012, 0.3);
      S.water2 = S.noise('pink', 'bandpass', 900, 0.8, 0.012, 0.3);
      S.wind = S.noise('pink', 'lowpass', 450, 0.5, 0.025);
      S.cricketG = S.ac.createGain(); S.cricketG.gain.value = 0; S.cricketG.connect(S.out);
    },
    update(S, dt, info) {
      const ac = S.ac, w = 0.7 + 0.3 * Math.sin(S.t * 1.7) * Math.sin(S.t * 0.6);
      const near = info.near?.water ?? 0.5;
      S.water.g.gain.setTargetAtTime(0.006 + near * 0.02 * w, ac.currentTime, 0.2);
      S.water2.g.gain.setTargetAtTime(0.004 + near * 0.014 * w, ac.currentTime, 0.2);
    },
    events: {
      // bamboo arm fills, tips, strikes the stone
      shishi: { every: [16, 22], first: [6, 9], fn: (S) => { const t = S.ac.currentTime; S.burst(1800, 1, 0.5, 0.012, -0.2, t, 'bandpass', 'white', 0.1); S.knock(rr(420, 470), 0.11, -0.2, t + 0.5, 0.35); S.knock(330, 0.04, -0.2, t + 0.62, 0.2); S.burst(2500, 0.8, 0.8, 0.01, -0.2, t + 0.55, 'bandpass', 'white', 0.05); } },
      // bell cricket (suzumushi): "riiin"
      suzumushi: { every: [2.5, 6], fn: (S) => { const t = S.ac.currentTime, p = rr(-0.9, 0.9), f = rr(4300, 4700); const n = 2 + Math.floor(R() * 3); for (let i = 0; i < n; i++) { const tt = t + i * rr(0.5, 0.8); const { o, g } = S.tone(f, f, 0.38, 0.012, 'sine', p, tt, 0.02); const l = S.ac.createOscillator(), lg = S.ac.createGain(); l.frequency.value = 45; lg.gain.value = 0.006; l.connect(lg); lg.connect(g.gain); l.start(tt); l.stop(tt + 0.45); } } },
      birds: { every: [3, 8], fn: (S) => S.chirp(undefined, 0.03) },
      crow: { every: [20, 40], fn: (S) => S.crow(undefined, 0.03) },
      koi: { every: [8, 16], fn: (S) => { const t = S.ac.currentTime; S.burst(700, 1, 0.15, 0.015, rr(-0.5, 0.5), t, 'bandpass', 'white', 0.01); S.tone(900, 1500, 0.08, 0.008, 'sine', 0, t + 0.02, 0.005); } },
      bell: { every: [60, 90], first: [30, 50], fn: (S) => S.bell(rr(80, 90), 0.08, 12, 0.6, undefined, undefined, 0.6) },
    },
    steps: (S, info) => step(S, info.wood ? 'wood' : 'gravel'),
  },
  // ---------- 4: Local train at dusk ----------
  train: {
    hall: 0.04, room: 0.25, gain: 2.2,
    init(S) {
      S.rumble = S.noise('brown', 'lowpass', 160, 0.7, 0.12);
      S.hiss = S.noise('pink', 'bandpass', 900, 0.4, 0.03);
      S.motor = S.osc('sawtooth', 300, 0); S.motorF = S.ac.createBiquadFilter(); S.motorF.type = 'bandpass'; S.motorF.Q.value = 6; S.motorF.frequency.value = 600;
      S.motor.g.disconnect(); S.motor.o.disconnect(); S.motor.o.connect(S.motorF); S.motorF.connect(S.motor.g); S.motor.g.connect(S.out);
      S.motor2 = S.osc('sine', 600, 0); S.clack = 0; S.wheelPhase = 0; S.cross = -1;
      S.ac2 = S.noise('pink', 'bandpass', 3000, 0.4, 0.006);
    },
    update(S, dt, info) {
      const ac = S.ac, v = info.trainSpeed ?? 15, acc = info.trainAcc ?? 0, k = clamp(v / 22, 0, 1);
      S.rumble.g.gain.setTargetAtTime(0.03 + k * 0.12, ac.currentTime, 0.3);
      S.rumble.f.frequency.setTargetAtTime(90 + k * 120, ac.currentTime, 0.3);
      S.hiss.g.gain.setTargetAtTime(0.004 + k * 0.03, ac.currentTime, 0.3);
      // inverter whine while accelerating / braking
      const whine = clamp(Math.abs(acc) / 0.8, 0, 1) * (v > 0.3 ? 1 : 0);
      const f = 180 + v * 42;
      S.motor.o.frequency.setTargetAtTime(f, ac.currentTime, 0.1); S.motorF.frequency.setTargetAtTime(f * 2, ac.currentTime, 0.1);
      S.motor.g.gain.setTargetAtTime(whine * 0.008, ac.currentTime, 0.3);
      S.motor2.o.frequency.setTargetAtTime(f * 1.5, ac.currentTime, 0.1); S.motor2.g.gain.setTargetAtTime(whine * 0.006, ac.currentTime, 0.3);
      // rail joints: two bogies pass each joint – "ta-tan ... ta-tan"
      S.wheelPhase += v * dt;
      if (S.wheelPhase > 25 && v > 0.5) {
        S.wheelPhase -= 25;
        const t = ac.currentTime, gap = 2.1 / Math.max(v, 1), gap2 = 13.8 / Math.max(v, 1), vol = 0.035 + k * 0.05;
        for (const tt of [t, t + gap, t + gap2, t + gap2 + gap]) if (tt - t < 3) { S.burst(rr(140, 200), 1.2, 0.09, vol, 0, tt, 'lowpass', 'white', 0.002); S.burst(rr(1500, 2500), 2, 0.03, vol * 0.25, 0, tt, 'bandpass'); }
      }
      // level crossing bells, doppler-ish as they pass
      if (info.crossing != null) {
        const d = info.crossing; // signed distance in metres (negative = ahead)
        if (Math.abs(d) < 120) {
          S.crossT = (S.crossT || 0) - dt;
          if (S.crossT <= 0) {
            S.crossT = 0.42;
            const vol = 0.05 * clamp(1 - Math.abs(d) / 120, 0, 1) ** 1.5, shift = d < 0 ? 1.03 : 0.95;
            S.alt = !S.alt; S.bell((S.alt ? 760 : 680) * shift, vol, 0.5, 0.7, [[1, 1], [2.4, 0.3]], ac.currentTime, 2);
          }
        }
      }
    },
    events: {
      creak: { every: [3, 8], fn: (S) => S.tone(rr(500, 900), rr(450, 950), rr(0.2, 0.5), 0.004, 'triangle', rr(-0.5, 0.5), undefined, 0.1) },
    },
    // station: a short departure melody and the door chime, triggered by the scene
    station(S, what) {
      const t = S.ac.currentTime;
      if (what === 'chime') { S.tone(1318, 1318, 0.5, 0.05, 'sine', 0, t, 0.005); S.tone(1046, 1046, 0.9, 0.05, 'sine', 0, t + 0.42, 0.005); }
      if (what === 'melody') {
        const N = [659, 784, 880, 988, 1175, 988, 880, 784, 880, 988, 784, 659, 587, 659, 784, 659];
        N.forEach((f, i) => { const tt = t + i * 0.24; S.bell(f, 0.03, 0.9, 0.5, [[1, 1], [2, 0.3], [3, 0.08]], tt, 0); S.tone(f / 2, f / 2, 0.3, 0.012, 'triangle', 0.5, tt, 0.01); });
      }
      if (what === 'doors') { S.burst(600, 0.7, 1.2, 0.05, 0, t, 'bandpass', 'pink', 0.2); S.knock(90, 0.06, 0, t + 1.3, 0.2); }
      if (what === 'announce') { // the conductor on the PA: "tsugi wa ... yūnagi desu"
        const b1 = S.A.buf('ann1', (ac) => phraseBuffer(ac, { morae: 12, f0: 125, female: false, rate: 8, seed: 71 }));
        const b2 = S.A.buf('ann2', (ac) => phraseBuffer(ac, { morae: 9, f0: 120, female: false, rate: 7.5, seed: 72 }));
        const pa = [['highpass', 450, 0.7], ['lowpass', 3200, 0.7], ['peaking', 1800, 1]];
        S.shot(b1, 0.07, 0, { filters: pa, t }); S.shot(b2, 0.07, 0, { filters: pa, t: t + b1.duration + 0.5 });
      }
    },
  },
  // ---------- 5: Izakaya alley, evening ----------
  alley: {
    hall: 0.05, room: 0.35, gain: 1.9,
    init(S) {
      const A = S.A;
      S.hum = S.noise('brown', 'lowpass', 120, 0.7, 0.03);
      S.crowdNear = S.loop(A.buf('crowd1', (ac) => crowdBuffer(ac, { voices: 10, seed: 3 })), 0.12, { filter: 'lowpass', freq: 3800 });
      S.crowdFar = S.loop(A.buf('crowd2', (ac) => crowdBuffer(ac, { voices: 14, seed: 8, sec: 17 })), 0.1, { filter: 'lowpass', freq: 1400 });
      S.sizzle = S.noise('white', 'highpass', 4000, 0.5, 0.0, 0.4);
      S.fan = S.noise('pink', 'bandpass', 300, 2, 0.008, -0.5);
    },
    update(S, dt, info) {
      const ac = S.ac, crowd = info.near?.crowd ?? 0.6;
      S.crowdNear.g.gain.setTargetAtTime(0.05 + crowd * 0.12, ac.currentTime, 0.6);
      const sz = info.near?.grill ?? 0;
      S.sizzle.g.gain.setTargetAtTime(sz * 0.012 * (0.7 + 0.3 * Math.sin(S.t * 13)), ac.currentTime, 0.05);
    },
    events: {
      clink: { every: [0.8, 3.5], fn: (S) => { const t = S.ac.currentTime, p = rr(-0.8, 0.8), f = rr(2500, 4200); S.bell(f, 0.012, 0.6, p, [[1, 1], [2.3, 0.5], [3.9, 0.2]], t, 4); if (R() < 0.5) S.bell(f * rr(0.9, 1.1), 0.01, 0.5, p, [[1, 1], [2.6, 0.4]], t + rr(0.05, 0.15), 3); } },
      laugh: { every: [5, 12], fn: (S) => { const k = Math.floor(R() * 6); const b = S.A.buf('laugh' + k, (ac) => laughBuffer(ac, { seed: 20 + k, female: k % 2 === 0 })); S.shot(b, rr(0.02, 0.045), rr(-0.8, 0.8), { rate: rr(0.95, 1.05), filters: [['lowpass', 3500]] }); } },
      // "irasshaimase!" – a cook calling out to passers-by
      call: { every: [18, 40], first: [6, 12], fn: (S) => { const k = Math.floor(R() * 3); const b = S.A.buf('call' + k, (ac) => phraseBuffer(ac, { morae: 7, f0: 150 + k * 15, female: false, rate: 7, seed: 40 + k, rising: true })); S.shot(b, 0.05, rr(-0.6, 0.6), { filters: [['lowpass', 4000]] }); } },
      kanpai: { every: [30, 60], first: [15, 30], fn: (S) => { const t = S.ac.currentTime, p = rr(-0.7, 0.7); for (let i = 0; i < 4; i++) { const b = S.A.buf('kp' + i, (ac) => phraseBuffer(ac, { morae: 4, f0: i % 2 ? 210 : 130, female: !!(i % 2), rate: 6, seed: 60 + i, rising: true })); S.shot(b, 0.025, p + rr(-0.2, 0.2), { t: t + rr(0, 0.15), filters: [['lowpass', 3200]] }); } for (let i = 0; i < 4; i++) S.bell(rr(2600, 4000), 0.012, 0.6, p, [[1, 1], [2.3, 0.5], [3.9, 0.2]], t + 0.9 + i * rr(0.02, 0.07), 4); } },
      dish: { every: [3, 8], fn: (S) => { const t = S.ac.currentTime; S.burst(rr(1500, 3000), 3, 0.08, 0.02, rr(-0.6, 0.6), t); } },
      bike: { every: [20, 40], fn: (S) => { const t = S.ac.currentTime; S.bell(2200, 0.02, 0.6, rr(-0.6, 0.6), [[1, 1], [2.1, 0.5]], t, 30); S.bell(2200, 0.02, 0.6, 0, [[1, 1], [2.1, 0.5]], t + 0.12, 30); } },
    },
    steps: (S) => step(S, 'floor'),
    // a train crossing the elevated tracks overhead (triggered by the scene, a few seconds before it appears)
    station(S, what) {
      if (what !== 'train') return;
      const t = S.ac.currentTime;
      S.burst(150, 0.7, 10, 0.16, 0, t, 'lowpass', 'brown', 4);
      S.burst(900, 0.6, 9, 0.025, 0, t, 'bandpass', 'pink', 4);
      for (let i = 0; i < 26; i++) { const tt = t + 3 + i * 0.22 + (i % 2) * 0.09; S.burst(rr(160, 220), 1, 0.09, 0.07, 0, tt, 'lowpass', 'white', 0.003); }
    },
  },
  // ---------- 6: Neon street in the rain ----------
  neon: {
    hall: 0.16, room: 0.1, gain: 2.6,
    init(S) {
      const A = S.A;
      S.rain = S.loop(A.buf('rain', (ac) => rainBuffer(ac, {})), 0.3);
      S.rainFar = S.loop(A.buf('rain', (ac) => rainBuffer(ac, {})), 0.15, { filter: 'lowpass', freq: 1500, rate: 0.7 });
      S.umb = S.loop(A.buf('umb', (ac) => umbrellaBuffer(ac, {})), 0.12, { filter: 'lowpass', freq: 2500 });
      S.crowd = S.loop(A.buf('crowd2', (ac) => crowdBuffer(ac, { voices: 14, seed: 8, sec: 17 })), 0.025, { filter: 'lowpass', freq: 1800 });
      S.city = S.noise('brown', 'lowpass', 140, 0.7, 0.04);
      S.vend = S.osc('sine', 100, 0.0, 0.3);
    },
    update(S, dt, info) {
      const ac = S.ac, r = info.rain ?? 1;
      S.rain.g.gain.setTargetAtTime(0.1 + r * 0.22, ac.currentTime, 0.5);
      S.umb.g.gain.setTargetAtTime(r * 0.12, ac.currentTime, 0.5);
      S.vend.g.gain.setTargetAtTime((info.near?.vending || 0) * 0.008, ac.currentTime, 0.3);
      S.crowd.g.gain.setTargetAtTime(0.04 + (info.near?.crossing || 0) * 0.08, ac.currentTime, 0.8);
    },
    events: {
      // heavy drops from gutters and awnings
      drip: { every: [0.4, 2.0], fn: (S) => { const t = S.ac.currentTime, f = rr(500, 1400), p = rr(-0.9, 0.9); S.tone(f, f * 2.2, 0.05, 0.02, 'sine', p, t, 0.002); S.burst(3000, 1, 0.02, 0.01, p, t); } },
      car: { every: [6, 14], fn: (S) => { const t = S.ac.currentTime, dir = R() < 0.5 ? -1 : 1, ac = S.ac;
        const s = ac.createBufferSource(); s.buffer = S.A.pink; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.5; const g = ac.createGain();
        f.frequency.setValueAtTime(600, t); f.frequency.linearRampToValueAtTime(1800, t + 2); f.frequency.linearRampToValueAtTime(500, t + 4.5);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 2); g.gain.exponentialRampToValueAtTime(0.0001, t + 4.5);
        let out = g; if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.setValueAtTime(-dir * 0.9, t); p.pan.linearRampToValueAtTime(dir * 0.9, t + 4.5); g.connect(p); out = p; }
        s.connect(f); f.connect(g); out.connect(S.out); s.start(t, rr(0, 3)); s.stop(t + 5); } },
      // pedestrian crossing signal: "piyo-piyo"
      piyo: { every: [1.2, 1.4], when: (S, info) => (info.near?.crossing || 0) > 0.3, fn: (S, info) => { const t = S.ac.currentTime, v = 0.03 * info.near.crossing; S.tone(2900, 2400, 0.09, v, 'sine', 0.3, t, 0.005); S.tone(2600, 2100, 0.12, v, 'sine', 0.3, t + 0.16, 0.005); } },
      thunder: { every: [70, 120], first: [40, 70], fn: (S) => { const t = S.ac.currentTime; S.burst(90, 0.7, 6, 0.16, rr(-0.5, 0.5), t, 'lowpass', 'brown', 0.6); S.burst(300, 0.5, 2.5, 0.05, 0, t + 0.2, 'lowpass', 'brown', 0.05); } },
      chime: { every: [25, 50], when: (S, info) => (info.near?.konbini || 0) > 0.4, fn: (S) => { const t = S.ac.currentTime; [988, 784, 587, 784, 880, 1175].forEach((f, i) => S.tone(f, f, 0.35, 0.02, 'sine', -0.4, t + i * 0.2, 0.005)); } },
      horn: { every: [30, 60], fn: (S) => { const t = S.ac.currentTime; S.tone(420, 410, 0.35, 0.012, 'square', rr(-0.8, 0.8), t, 0.02); } },
    },
    steps: (S) => step(S, 'wet'),
  },
  // ---------- Fishing harbour in the morning ----------
  harbor: {
    hall: 0.32, gain: 3.0,
    init(S) {
      const A = S.A;
      S.surf = S.noise('pink', 'lowpass', 520, 0.5, 0.0, -0.4);
      S.surf2 = S.noise('white', 'bandpass', 1400, 0.4, 0.0, -0.5);
      S.lap = S.noise('pink', 'bandpass', 460, 0.8, 0.0, 0.3);
      S.wind = S.noise('pink', 'lowpass', 340, 0.5, 0.018);
      S.market = S.loop(A.buf('crowd1', (ac) => crowdBuffer(ac, { voices: 10, seed: 3 })), 0.0, { filter: 'lowpass', freq: 2600 });
      S.eng = diesel(S, 40, 6.2);
      S.idle = diesel(S, 52, 8.5); // another boat idling at the quay
    },
    update(S, dt, info) {
      const ac = S.ac, n = info.near || {}, now = ac.currentTime;
      const sw = Math.max(0, Math.sin(S.t * 0.95)) ** 1.5, sw2 = Math.max(0, Math.sin(S.t * 0.95 + 2.4)) ** 2;
      const surf = n.surf ?? 0.2;
      S.surf.g.gain.setTargetAtTime((0.008 + surf * 0.05) * (0.35 + 0.65 * sw), now, 0.25);
      S.surf2.g.gain.setTargetAtTime((0.002 + surf * 0.02) * (0.2 + 0.8 * sw2), now, 0.2);
      S.lap.g.gain.setTargetAtTime(0.004 + (n.water || 0) * 0.012 * (0.5 + 0.5 * Math.sin(S.t * 1.7)), now, 0.3);
      S.market.g.gain.setTargetAtTime(0.09 * (n.market || 0) ** 1.2, now, 0.6);
      const b = n.boat || 0;
      S.eng.g.gain.setTargetAtTime(0.05 * b * b, now, 0.5);
      S.eng.o.frequency.setTargetAtTime(38 + b * 6, now, 1);
      S.idle.g.gain.setTargetAtTime(0.012 * Math.max(0, 1 - (n.surf || 0) * 1.2) * (n.water || 0.3), now, 0.6);
    },
    events: {
      gull: { every: [1.5, 5], first: [1, 3], fn: (S) => gull(S, undefined, rr(0.012, 0.03)) },
      gullNear: { every: [7, 16], first: [4, 8], fn: (S) => gull(S, rr(-0.5, 0.5), 0.045) },
      tonbi: { every: [30, 60], first: [15, 30], fn: (S) => tonbi(S, undefined, 0.025) },
      crow: { every: [40, 80], fn: (S) => S.crow(undefined, 0.018) },
      // the hand-bell that opens a round of the auction, and the auctioneer's calls
      bell: { every: [22, 40], first: [3, 6], when: (S, info) => (info.near?.market || 0) > 0.25, fn: (S, info) => { const t = S.ac.currentTime, v = 0.025 * info.near.market; for (let i = 0; i < 9; i++) S.bell(rr(1750, 1850), v, 0.5, -0.3, [[1, 1], [2.3, 0.5], [3.9, 0.25]], t + i * rr(0.11, 0.14), 5); } },
      call: { every: [3, 7], when: (S, info) => (info.near?.market || 0) > 0.3, fn: (S, info) => { const k = Math.floor(R() * 3); const b = S.A.buf('seri' + k, (ac) => phraseBuffer(ac, { morae: 8 + k * 2, f0: 135 + k * 12, female: false, rate: 10, seed: 90 + k, rising: k === 1 })); S.shot(b, 0.045 * info.near.market, rr(-0.5, 0.1), { filters: [['lowpass', 3600]] }); } },
      beep: { every: [25, 45], when: (S, info) => (info.near?.market || 0) > 0.3, fn: (S, info) => { const t = S.ac.currentTime; for (let i = 0; i < 4; i++) S.tone(1900, 1900, 0.16, 0.008 * info.near.market, 'square', 0.4, t + i * 0.5, 0.005); } },
      // crates set down, ice shovelled
      crate: { every: [2, 6], when: (S, info) => (info.near?.market || 0) > 0.2, fn: (S, info) => { const t = S.ac.currentTime, p = rr(-0.6, 0.4); S.knock(rr(180, 260), 0.03 * info.near.market, p, t, 0.08); S.burst(rr(1200, 2600), 1.5, 0.05, 0.012 * info.near.market, p, t + 0.01); } },
      ice: { every: [9, 18], when: (S, info) => (info.near?.market || 0) > 0.3, fn: (S, info) => { const t = S.ac.currentTime; for (let i = 0; i < 12; i++) S.burst(rr(3000, 7000), 2, 0.03, 0.01 * info.near.market, 0.2, t + i * rr(0.02, 0.05)); } },
      // halyards and fittings knocking on the masts in the breeze
      clank: { every: [2.5, 7], fn: (S, info) => { const t = S.ac.currentTime, p = rr(0.2, 0.9), v = 0.006 + (info.near?.water || 0) * 0.008; S.bell(rr(900, 1500), v, 0.35, p, [[1, 1], [2.6, 0.4], [4.1, 0.2]], t, 8); } },
      slap: { every: [0.8, 2.6], fn: (S, info) => { const t = S.ac.currentTime, v = 0.006 + (info.near?.water || 0) * 0.02; S.burst(rr(220, 380), 1.2, rr(0.12, 0.25), v, rr(-0.7, 0.7), t, 'lowpass', 'pink', 0.03); } },
      horn: { every: [90, 140], first: [50, 80], fn: (S) => { const t = S.ac.currentTime; S.tone(98, 96, 2.4, 0.02, 'sawtooth', rr(-0.6, 0.6), t, 0.3); S.tone(147, 145, 2.4, 0.008, 'sawtooth', 0, t, 0.3); } },
    },
    steps: (S) => step(S, 'stone'),
  },
  // ---------- Hydrangea path to a temple in the June rain ----------
  ajisai: {
    hall: 0.3, room: 0.08, gain: 2.8,
    init(S) {
      const A = S.A;
      S.rain = S.loop(A.buf('rain', (ac) => rainBuffer(ac, {})), 0.2, { filter: 'lowpass', freq: 5200 });
      S.rainFar = S.loop(A.buf('rain', (ac) => rainBuffer(ac, {})), 0.12, { filter: 'lowpass', freq: 1200, rate: 0.75 });
      S.leaves = S.noise('pink', 'bandpass', 2600, 0.5, 0.01, 0.2);   // rain on leaves all around
      S.umb = S.loop(A.buf('umb', (ac) => umbrellaBuffer(ac, {})), 0.0, { filter: 'lowpass', freq: 2200 });
      S.trickle = S.noise('white', 'bandpass', 2200, 1.4, 0.0, 0.35);
      S.trickle2 = S.noise('pink', 'bandpass', 700, 1.0, 0.0, 0.35);
      S.wind = S.noise('pink', 'lowpass', 300, 0.5, 0.012);
    },
    update(S, dt, info) {
      const ac = S.ac, n = info.near || {}, now = ac.currentTime, r = info.rain ?? 1;
      S.rain.g.gain.setTargetAtTime(0.08 + r * 0.12, now, 0.6);
      S.rainFar.g.gain.setTargetAtTime(0.06 + 0.06 * (n.top || 0), now, 0.8);
      S.leaves.g.gain.setTargetAtTime(0.006 + 0.006 * Math.sin(S.t * 0.13) ** 2, now, 0.6);
      S.umb.g.gain.setTargetAtTime(0.04 * r, now, 0.6);  // the walkers' umbrellas passing by
      const b = n.basin || 0;
      S.trickle.g.gain.setTargetAtTime(0.006 * b * b * (0.85 + 0.15 * Math.sin(S.t * 3.1)), now, 0.2);
      S.trickle2.g.gain.setTargetAtTime(0.008 * b * b, now, 0.3);
      S.wind.g.gain.setTargetAtTime(0.008 + 0.012 * (n.top || 0), now, 1);
    },
    events: {
      // fat drops from eaves, leaves and umbrella ribs
      drip: { every: [0.25, 1.4], fn: (S) => { const t = S.ac.currentTime, f = rr(600, 1600), p = rr(-0.9, 0.9); S.tone(f, f * 2.4, 0.04, 0.016, 'sine', p, t, 0.002); S.burst(3200, 1, 0.02, 0.008, p, t); } },
      plop: { every: [1.2, 4], when: (S, info) => (info.near?.pond || 0) > 0.1, fn: (S, info) => { const t = S.ac.currentTime, f = rr(380, 700), p = rr(-0.6, 0.6); S.tone(f, f * 1.8, 0.07, 0.02 * info.near.pond, 'sine', p, t, 0.003); } },
      // tree frogs (amagaeru) calling in the rain: "kerokero kerokero"
      frog: { every: [3, 8], first: [1, 3], when: (S, info) => (info.near?.pond || 0) > 0.05, fn: (S, info) => {
        const t = S.ac.currentTime, v = 0.03 * Math.min(1, info.near.pond * 1.6), p = rr(-0.7, 0.7), f = rr(1400, 1900), n = 4 + Math.floor(R() * 8), gap = rr(0.1, 0.14);
        for (let i = 0; i < n; i++) { const tt = t + i * gap + (i % 2) * 0.02; S.burst(f, 6, 0.045, v, p, tt, 'bandpass', 'white', 0.004); S.tone(f * 0.5, f * 0.45, 0.04, v * 0.3, 'square', p, tt, 0.003); }
      } },
      frogFar: { every: [5, 12], first: [6, 10], fn: (S) => { const t = S.ac.currentTime, p = rr(-0.9, 0.9), f = rr(1300, 1800), n = 3 + Math.floor(R() * 6); for (let i = 0; i < n; i++) S.burst(f, 6, 0.04, 0.008, p, t + i * 0.12, 'bandpass', 'white', 0.004); } },
      // the temple bell, struck now and then, and the hand bell (rin) inside the hall
      bell: { every: [80, 120], first: [70, 85], fn: (S) => S.bell(rr(72, 76), 0.034, 15, rr(-0.4, 0.4), [[1, 1], [2.02, 0.5], [2.98, 0.3], [4.1, 0.25], [5.4, 0.12]], undefined, 0.45) },
      rin: { every: [14, 28], first: [4, 8], when: (S, info) => (info.near?.hall || 0) > 0.35, fn: (S, info) => S.bell(rr(1280, 1320), 0.02 * info.near.hall, 5, -0.4, [[1, 1], [2.71, 0.45], [5.1, 0.2]], undefined, 3) },
      // a ladle knocking the stone basin
      ladle: { every: [12, 24], when: (S, info) => (info.near?.basin || 0) > 0.4, fn: (S, info) => { const t = S.ac.currentTime; S.knock(rr(520, 640), 0.02 * info.near.basin, 0.3, t, 0.05); } },
      hiyodori: { every: [16, 34], first: [8, 14], fn: (S) => S.hiyodori(undefined, 0.022) },
      crow: { every: [40, 80], first: [25, 40], fn: (S) => S.crow(undefined, 0.016) },
      thunder: { every: [90, 160], first: [150, 200], fn: (S) => { const t = S.ac.currentTime; S.burst(80, 0.7, 6, 0.08, rr(-0.5, 0.5), t, 'lowpass', 'brown', 1.2); } },
    },
    steps: (S, info) => step(S, info.stairs ? 'stone' : 'wet'),
  },
  // ---------- Summer festival by the river, with fireworks ----------
  matsuri: {
    hall: 0.28, room: 0.06, gain: 2.8,
    init(S) {
      const A = S.A;
      S.crowdFar = S.loop(A.buf('crowd2', (ac) => crowdBuffer(ac, { voices: 14, seed: 8, sec: 17 })), 0.0, { filter: 'lowpass', freq: 2200 });
      S.crowdNear = S.loop(A.buf('crowd1', (ac) => crowdBuffer(ac, { voices: 10, seed: 3 })), 0.0, { filter: 'lowpass', freq: 3400 });
      S.gen = S.osc('triangle', 120, 0.0, 0.5);        // the stalls' generators
      S.sizzle = S.noise('white', 'bandpass', 5200, 0.8, 0.0, 0.3);
      S.water = S.noise('pink', 'bandpass', 480, 0.8, 0.0, -0.1);
      S.hiss = S.noise('white', 'highpass', 2600, 0.5, 0.0, 0.5);   // the waterfall of sparks
      S.react = 0;
    },
    update(S, dt, info) {
      const ac = S.ac, n = info.near || {}, now = ac.currentTime;
      S.react = Math.max(0, S.react - dt * 0.6);
      S.crowdFar.g.gain.setTargetAtTime(0.02 + 0.05 * Math.max(n.stalls || 0, n.yagura || 0) + 0.035 * (n.river || 0) * (1 + S.react), now, 0.5);
      S.crowdNear.g.gain.setTargetAtTime(0.075 * (n.stalls || 0) ** 1.2 + 0.03 * (n.river || 0) * S.react, now, 0.4);
      S.gen.g.gain.setTargetAtTime(0.0035 * (n.stalls || 0), now, 0.5);
      S.sizzle.g.gain.setTargetAtTime(0.0035 * (n.stalls || 0) * (0.7 + 0.3 * Math.sin(S.t * 0.9)), now, 0.4);
      S.water.g.gain.setTargetAtTime(0.012 * (n.river || 0) * (0.75 + 0.25 * Math.sin(S.t * 1.3)), now, 0.4);
      S.hiss.g.gain.setTargetAtTime(0.012 * (n.niagara || 0), now, 0.5);
    },
    events: {
      // the drum on the tower: don, (ka), don, doko-don – and the little gong that keeps time
      taiko: { every: [3.8, 3.8], first: [0.5, 1], when: (S, info) => (info.near?.yagura || 0) > 0.05, fn: (S, info) => {
        const t = S.ac.currentTime, v = 0.1 * info.near.yagura ** 1.2, b = 0.475;
        const don = (tt, k = 1) => { S.tone(70, 50, 0.55, v * k, 'sine', 0.1, tt, 0.004); S.burst(150, 0.8, 0.18, v * 0.5 * k, 0.1, tt, 'lowpass', 'brown', 0.002); };
        const ka = (tt) => S.knock(rr(820, 900), v * 0.35, 0.1, tt, 0.05);
        don(t); ka(t + b); don(t + 2 * b); ka(t + 3 * b); don(t + 4 * b, 0.8); don(t + 4.5 * b, 0.7); don(t + 5 * b); ka(t + 6 * b); don(t + 7 * b, 0.9);
        for (let i = 0; i < 8; i++) { S.bell(rr(2450, 2550), 0.012 * info.near.yagura, 0.2, 0.15, [[1, 1], [2.7, 0.4], [4.2, 0.2]], t + i * b, 6); if (i % 2) S.bell(rr(2450, 2550), 0.007 * info.near.yagura, 0.12, 0.15, [[1, 1], [2.7, 0.4]], t + i * b + b / 2, 6); }
      } },
      // a bamboo flute over the drum: short phrases in a five-note scale
      fue: { every: [7.6, 7.6], first: [1.5, 2], when: (S, info) => (info.near?.yagura || 0) > 0.15, fn: (S, info) => {
        const t = S.ac.currentTime, v = 0.02 * info.near.yagura, sc = [587, 659, 784, 880, 988, 1175, 1319], b = 0.475;
        let k = Math.floor(R() * 4) + 2, tt = t;
        for (let i = 0; i < 8; i++) { const d = R() < 0.3 ? 2 * b : b, f = sc[k]; S.tone(f * 1.01, f, d * 0.95, v, 'sine', 0.05, tt, 0.04); S.tone(f * 2, f * 2, d * 0.9, v * 0.12, 'sine', 0.05, tt, 0.06); S.burst(f * 2.2, 4, d * 0.8, v * 0.1, 0.05, tt, 'bandpass', 'white', 0.05); tt += d; k = clamp(k + Math.floor(R() * 5) - 2, 0, sc.length - 1); if (tt - t > 7) break; }
      } },
      call: { every: [3, 7], when: (S, info) => (info.near?.stalls || 0) > 0.3, fn: (S, info) => { const k = Math.floor(R() * 4); const b = S.A.buf('yatai' + k, (ac) => phraseBuffer(ac, { morae: 6 + k * 2, f0: 150 + k * 18, female: k === 3, rate: 9, seed: 120 + k, rising: k % 2 === 0 })); S.shot(b, 0.045 * info.near.stalls, rr(-0.7, 0.7), { filters: [['lowpass', 3800]] }); } },
      laugh: { every: [5, 11], when: (S, info) => (info.near?.stalls || 0) + (info.near?.river || 0) > 0.3, fn: (S) => { const k = Math.floor(R() * 2); const b = S.A.buf('mlaugh' + k, (ac) => laughBuffer(ac, { seed: 30 + k, female: k === 0 })); S.shot(b, 0.03, rr(-0.8, 0.8), { filters: [['lowpass', 3500]] }); } },
      // evening cicadas (higurashi) near the shrine trees: a falling "kana-kana-kana"
      higurashi: { every: [9, 18], first: [1, 3], when: (S, info) => (info.near?.shrine || 0) > 0.15 && !info.fire, fn: (S, info) => {
        const t = S.ac.currentTime, v = 0.012 * info.near.shrine, p = rr(-0.8, 0.8), n = 10 + Math.floor(R() * 8), f0 = rr(4600, 5200);
        for (let i = 0; i < n; i++) { const f = f0 * (1 - i * 0.012); S.tone(f, f * 0.96, 0.11, v * (1 - i / (n + 4)), 'sine', p, t + i * 0.14, 0.01); S.tone(f * 0.5, f * 0.48, 0.1, v * 0.4 * (1 - i / (n + 4)), 'triangle', p, t + i * 0.14, 0.01); }
      } },
      // bell crickets in the grass of the embankment
      suzumushi: { every: [0.9, 2.6], when: (S, info) => (info.near?.river || 0) > 0.2, fn: (S, info) => { const t = S.ac.currentTime, v = 0.006 * info.near.river, p = rr(-0.9, 0.9), f = rr(4050, 4250); for (let i = 0; i < 2 + Math.floor(R() * 2); i++) S.tone(f, f, 0.32, v, 'sine', p, t + i * 0.42, 0.02); } },
      boatBell: { every: [40, 70], when: (S, info) => (info.near?.river || 0) > 0.5, fn: (S) => S.bell(rr(1500, 1600), 0.008, 1.2, -0.5, [[1, 1], [2.4, 0.4]], undefined, 4) },
    },
    // fireworks, sent by the scene when the sound arrives
    station(S, w) {
      if (!w || typeof w !== 'object') return;
      const t = S.ac.currentTime, v = w.v ?? 1, p = w.pan ?? 0;
      if (w.k === 'launch') {
        S.burst(160, 1, 0.12, 0.05 * v, p, t, 'lowpass', 'brown', 0.002);
        if (w.whistle) S.tone(900, 2700, 2.0, 0.006 * v, 'sine', p, t + 0.08, 0.5);
      } else if (w.k === 'boom' || w.k === 'salute') {
        const sm = w.size === 'small' ? 0.55 : 1;
        if (w.k === 'salute') S.burst(1600, 0.5, 0.18, 0.12 * v, p, t, 'bandpass', 'white', 0.001);
        S.burst(52, 0.7, 2.6 * sm, 0.24 * v * sm, p, t, 'lowpass', 'brown', 0.003);
        S.burst(240, 0.6, 0.55 * sm, 0.09 * v * sm, p, t, 'lowpass', 'pink', 0.002);
        S.burst(70, 0.7, 2.6 * sm, 0.06 * v * sm, -p * 0.5, t + rr(0.45, 0.7), 'lowpass', 'brown', 0.06);   // the echo from the town
        if (sm === 1) S.react = Math.min(1.5, S.react + 0.5);
      } else if (w.k === 'crackle') {
        for (let i = 0; i < 50; i++) S.burst(rr(1500, 5200), 1.5, 0.014, 0.03 * v, clamp(p + rr(-0.35, 0.35), -1, 1), t + rr(0, 1.7) ** 1.3, 'bandpass', 'white', 0.001);
      }
    },
    steps: (S, info) => step(S, (info.near?.river || 0) > 0.6 ? 'stone' : 'gravel'),
  },
};
