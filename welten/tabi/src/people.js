// People: stylised but specific Japanese figures – suits, school uniforms, yukata, miko, cooks, rickshaw runners –
// with faces, hair styles, masks, glasses, bags, and small idle motions (drinking, talking, phone, dozing, sweeping).
// Built at a canonical 1.7 m and scaled. Facing +z, origin on the floor between the feet.
import * as THREE from 'three';
import { Builder, boxB, cylB, mergeGeometries } from './util.js';

const TAU = Math.PI * 2;
const col = (c) => new THREE.Color(c);
const shade = (c, k) => col(c).multiplyScalar(k);
const keep = { keepColor: true };

// ---------------------------------------------------------------- outfits
const SKIN = ['#e3bea0', '#dcb193', '#d0a283', '#c49276', '#b78467'];
const HAIR_DARK = ['#120f0d', '#16120f', '#1c1612', '#221a14', '#2a1e16'];
const HAIR_DYED = ['#4a3020', '#5a3a24', '#6a4a30', '#3a2a20'];

export function outfit(R, kind) {
  const P = (a) => R.pick(a);
  const dark = P(HAIR_DARK), maybe = (p) => R() < p;
  const o = { kind, fem: false, skin: P(SKIN), hair: maybe(0.18) ? P(HAIR_DYED) : dark, hairKind: 'short', lowerType: 'pants', hem: 0.05, details: [], acc: {}, shoes: 'loafer', shoeCol: '#141210', w: 1, h: R.range(1.64, 1.8) };
  const fem = () => { o.fem = true; o.w = 0.9; o.h = R.range(1.52, 1.66); o.hairKind = P(['long', 'long', 'bob', 'pony', 'bun', 'side']); };
  const male = () => { o.hairKind = P(['short', 'short', 'side', 'side', 'buzz']); };
  switch (kind) {
    case 'suit': male(); o.top = P(['#1e2026', '#22252c', '#2a2c33', '#262420', '#30343c']); o.lower = o.top; o.hem = 0.14;
      o.details.push('shirtV', 'lapels', 'tie:' + P(['#7a1e24', '#1e2a5a', '#3a3a40', '#5a4a1a', '#2a4a3a'])); o.collar = '#f2f0ea';
      if (maybe(0.35)) o.acc.briefcase = P(['#1a1612', '#2a1e14']); if (maybe(0.3)) o.acc.glasses = '#1a1a1a'; break;
    case 'office': fem(); o.top = P(['#e8e4dc', '#d8ccb8', '#2a2c33', '#5a5a62', '#c8b8c8']); o.lower = P(['#22242a', '#3a3a40', '#4a3a30', '#2a2a3a']); o.lowerType = 'skirt';
      o.legs = P(['#2a2220', o.skin, '#3a2e28']); o.shoes = 'pumps'; o.hem = 0.02; if (maybe(0.5)) o.details.push('cardigan'); o.acc.shoulderBag = P(['#3a2418', '#1a1a1a', '#8a6a4a', '#c8b8a0']); break;
    case 'trench': (maybe(0.5) ? fem : male)(); o.top = P(['#b8a07a', '#a89070', '#8a7a64', '#3a3632', '#6a6458']); o.lower = P(['#1c1d22', '#2a2a30', '#3a3632']); o.hem = 0.5;
      o.details.push('belt', 'buttons:' + shade(o.top, 0.6).getHexString(), 'collarUp'); if (maybe(0.4)) o.acc.scarf = P(['#7a2a2a', '#c8b8a0', '#3a4a6a', '#5a5a5a']); if (o.fem) { o.lowerType = maybe(0.5) ? 'skirt' : 'pants'; o.legs = '#2a2220'; o.shoes = 'boots'; } break;
    case 'coat': (maybe(0.5) ? fem : male)(); o.top = P(['#1e2028', '#2a2a30', '#6a5a4a', '#5a4a3a', '#3a3a44', '#7a6a5a', '#4a2a2e']); o.lower = P(['#1c1d22', '#2a2a30', '#3a3530']); o.hem = 0.42;
      o.details.push('buttons:' + shade(o.top, 0.5).getHexString()); if (maybe(0.5)) o.acc.scarf = P(['#8a2a2a', '#d8d0c0', '#2a3a5a', '#6a6a6a', '#c8a040']); if (maybe(0.15)) o.acc.hat = 'beanie';
      if (o.fem) { o.lowerType = maybe(0.6) ? 'skirt' : 'pants'; o.legs = '#2a2220'; o.shoes = 'boots'; } break;
    case 'casual': (maybe(0.4) ? fem : male)(); o.top = P(['#4a5a3a', '#2a3a5a', '#b88a3a', '#8a3a2a', '#3a3a3a', '#d8d0c0', '#6a7a8a']); o.lower = P(['#2e3a52', '#283246', '#1e2228', '#6a6050']);
      o.hem = 0.08; o.shoes = 'sneaker'; o.shoeCol = P(['#e8e8e4', '#2a2a2a', '#c8c0b0']); o.details.push('zip'); if (maybe(0.3)) o.acc.hat = 'cap'; if (maybe(0.45)) o.acc.backpack = P(['#1a1a1a', '#3a4a3a', '#6a2a2a', '#2a3a5a']);
      if (maybe(0.2)) o.acc.headphones = P(['#1a1a1a', '#e8e8e8']); break;
    case 'hoodie': (maybe(0.35) ? fem : male)(); o.top = P(['#7a7a7e', '#1e1e22', '#d8d0c0', '#2a3a5a', '#5a3a4a']); o.lower = P(['#1e1e22', '#2e3a52', '#3a3a40']); o.hem = 0.06; o.shoes = 'sneaker'; o.shoeCol = P(['#e8e8e4', '#1a1a1a']);
      o.details.push('hood', 'pocket'); if (maybe(0.35)) o.acc.backpack = P(['#1a1a1a', '#3a3a3a', '#8a6a3a']); if (maybe(0.25)) o.acc.headphones = '#1a1a1a'; break;
    case 'sailor': fem(); o.h = R.range(1.5, 1.62); o.hair = dark; o.top = '#1d2440'; o.lower = '#1d2440'; o.lowerType = 'pleats'; o.legs = o.skin; o.socks = P(['#f0eee8', '#1d2440']); o.shoes = 'loafer'; o.shoeCol = '#2a1a14';
      o.details.push('sailor:' + P(['#b8202a', '#1d2440', '#c8a030'])); o.acc.schoolBag = '#1a1612'; break;
    case 'gakuran': male(); o.h = R.range(1.6, 1.74); o.hair = dark; o.top = '#16161c'; o.lower = '#16161c'; o.hem = 0.1; o.details.push('standCollar', 'buttons:c8a040'); o.acc.schoolBag = maybe(0.5) ? '#1a1612' : null; break;
    case 'yukata': (maybe(0.65) ? fem : male)(); o.top = P(['#2a3a6a', '#e8e4f0', '#3a2a4a', '#f0e0e8', '#1e2a3a', '#e8dcc0', '#3a4a3a']); o.lower = o.top; o.lowerType = 'robe';
      o.obi = P(['#d8a030', '#c83a50', '#e8b8c8', '#3a6a8a', '#e8d8a0', '#8a2a2a']); o.wide = true; o.shoes = 'geta'; o.details.push('eri:' + shade(o.top, 0.8).getHexString()); if (o.fem) o.hairKind = 'updo'; break;
    case 'kimono': fem(); o.top = P(['#8a2a3a', '#2a4a6a', '#c89a5a', '#5a2a4a', '#3a5a4a', '#d8b8c0']); o.lower = o.top; o.lowerType = 'robe'; o.obi = P(['#d8b060', '#e8d8b0', '#c8a040']); o.obiBow = 'taiko';
      o.wide = true; o.shoes = 'zori'; o.details.push('eri:f2efe8'); o.hairKind = 'updo'; break;
    case 'miko': fem(); o.top = '#f4f1ea'; o.lower = '#c8281e'; o.lowerType = 'hakama'; o.wide = true; o.shoes = 'zori'; o.details.push('eri:f4f1ea'); o.hairKind = 'low'; o.hair = dark; break;
    case 'samue': male(); o.top = P(['#2a3040', '#3a3028', '#4a4a4a']); o.lower = o.top; o.hem = 0.12; o.hairKind = 'shaved'; o.shoes = 'zori'; o.details.push('wrap'); o.h = R.range(1.62, 1.74); break;
    case 'cook': male(); o.top = '#efebe2'; o.lower = '#26282e'; o.hem = 0.1; o.details.push('wrap', 'apron:' + R.pick(['1d2a4a', '2a2a2a', 'efebe2'])); o.acc.hat = R() < 0.5 ? 'headband' : 'cookcap'; o.hairKind = 'short'; break;
    case 'shafu': male(); o.top = '#17171b'; o.lower = '#17171b'; o.hem = 0.1; o.lowerType = 'tights'; o.details.push('wrap', 'happi'); o.shoes = 'tabi'; o.shoeCol = '#1a1a1c'; o.acc.hat = R() < 0.4 ? 'kasa' : 'headband'; o.h = R.range(1.66, 1.78); break;
    case 'elder': (maybe(0.5) ? fem : male)(); o.h = R.range(1.48, 1.62); o.hair = P(['#bdb8b0', '#d8d4cc', '#8a8680', '#a8a49c']); o.hairKind = o.fem ? 'bun' : P(['short', 'buzz', 'bald']);
      o.top = P(['#c8b8a0', '#6a6a4a', '#8a8a8a', '#5a4a3a', '#a89a8a']); o.lower = P(['#4a4a4a', '#5a4a3a', '#3a3a40']); o.details.push('cardigan', 'buttons:' + shade(o.top, 0.6).getHexString());
      if (R() < 0.5) o.acc.hat = o.fem ? 'bucket' : 'flatcap'; if (R() < 0.5) o.acc.glasses = '#3a3028'; o.lowerType = o.fem ? 'skirt' : 'pants'; o.legs = '#5a4a40'; break;
    default: return outfit(R, 'coat');
  }
  o.sleeve = o.top;
  if (!['sailor', 'gakuran', 'miko', 'kimono', 'yukata', 'samue', 'cook', 'shafu'].includes(kind)) {
    if (R() < 0.2) o.acc.mask = '#f2f2f0';
    if (!o.acc.glasses && R() < 0.12) o.acc.glasses = '#1a1a1a';
  }
  return o;
}

// ---------------------------------------------------------------- arms
// a1: shoulder pitch (negative = forward), a2: elbow bend, inw: turn inward, abd: away from the body
const ARM = {
  down: [0, -0.15, 0, 0.09], umbrella: [-0.35, -1.45, 0.15, 0.09], phone: [-0.12, -1.6, 0.5, 0.05], pocket: [0.12, -0.35, 0, 0.13],
  counter: [-0.5, -1.05, 0.4, 0.05], lap: [-0.25, -1.05, 0.32, 0.06], pray: [-0.3, -1.95, 0.95, 0], hold: [-0.55, -0.75, 0.55, 0.02],
  bag: [0.04, -0.08, 0, 0.13], photo: [-1.15, -0.75, 0.42, 0.12], book: [-0.3, -1.4, 0.45, 0.05],
};

function armGeo(o, side, mode, stride) {
  const [a1, a2, inw, abd] = ARM[mode] || ARM.down;
  const a = new Builder(), L1 = 0.3, L2 = 0.27, sl = o.sleeve;
  a.add(new THREE.SphereGeometry(0.054, 8, 6), sl, [0, -0.03, 0], [0, 0, 0], [1, 1.1, 1]);
  a.add(cylB(0.05, 0.062, L1, 8), sl, [0, -L1, 0]);
  const f = new Builder();
  f.add(cylB(0.041, 0.05, L2, 8), sl, [0, -L2, 0]);
  if (o.wide) f.add(boxB(0.035, 0.36, 0.24), sl, [0, -0.38, -0.07]);
  const hand = mode !== 'pocket';
  if (hand) {
    f.add(cylB(0.034, 0.036, 0.03, 8), o.skin, [0, -L2 - 0.025, 0]);
    f.add(boxB(0.032, 0.085, 0.07), o.skin, [0, -L2 - 0.1, 0.004], [0, 0, 0], [1, 1, 1]);
    f.add(new THREE.SphereGeometry(0.022, 6, 5), o.skin, [0, -L2 - 0.055, 0.035]); // thumb
  }
  // things held
  if (mode === 'photo' && side === 1) { f.add(boxB(0.075, 0.14, 0.01), '#1a1a1e', [0.02, -L2 - 0.12, 0.03], [0, 0, 0.4]); }
  if (mode === 'phone') { f.add(boxB(0.068, 0.135, 0.01), '#1a1a1e', [0, -L2 - 0.15, 0.04]); f.add(boxB(0.058, 0.115, 0.004), '#a8c8e8', [0, -L2 - 0.14, 0.047]); }
  if (mode === 'counter' && side === 1 && o.drink) {
    const gl = new Builder(); gl.add(cylB(0.038, 0.034, 0.13, 10), o.drink, [0, 0, 0]); gl.add(cylB(0.039, 0.038, 0.025, 10), '#f4f0e6', [0, 0.13, 0]);
    const g = gl.build(); g.rotateX(Math.PI / 2 + 0.15); f.add(g, '#fff', [0, -L2 - 0.09, 0.03], [0, 0, 0], [1, 1, 1], keep);
  }
  if (mode === 'book') f.add(boxB(0.12, 0.17, 0.02), side > 0 ? '#e8e2d4' : '#8a3a2a', [-side * 0.05, -L2 - 0.17, 0.04]);
  if (mode === 'bag' && o.acc.briefcase) { f.add(boxB(0.09, 0.3, 0.4), o.acc.briefcase, [0, -L2 - 0.4, 0]); f.add(boxB(0.02, 0.05, 0.12), '#2a2a2a', [0, -L2 - 0.12, 0]); }
  const fg = f.build(); fg.rotateX(a2); fg.translate(0, -L1, 0);
  a.add(fg, '#fff', [0, 0, 0], [0, 0, 0], [1, 1, 1], keep);
  const g = a.build();
  const swing = mode === 'down' || mode === 'bag' ? stride * side * -0.35 : 0;
  g.rotateX(a1 + swing); g.rotateY(-side * inw); g.rotateZ(side * abd);
  return g;
}

// ---------------------------------------------------------------- head (origin at the neck pivot)
function headGeo(R, o) {
  const b = new Builder(), hy = 0.16, sk = o.skin, hc = o.hair;
  b.add(new THREE.SphereGeometry(0.095, 14, 10), sk, [0, hy, 0.012], [0, 0, 0], [0.86, 1.1, 0.98]);
  // jaw / chin so the face is not a ball
  b.add(new THREE.SphereGeometry(0.06, 8, 5), sk, [0, hy - 0.06, 0.04], [0, 0, 0], [1.05, 0.8, 0.9]);
  for (const sd of [-1, 1]) {
    b.add(new THREE.SphereGeometry(0.024, 6, 4), shade(sk, 0.92), [sd * 0.082, hy - 0.005, 0.0], [0, 0, 0], [0.45, 1, 0.75]);
    b.add(new THREE.SphereGeometry(0.0105, 6, 4), '#17110e', [sd * 0.031, hy + 0.006, 0.096], [0, 0, 0], [1.35, 0.85, 0.5]);
    b.add(new THREE.SphereGeometry(0.004, 4, 2), '#f2ece4', [sd * 0.031 + 0.004, hy + 0.009, 0.1]);
    b.add(boxB(0.03, 0.006, 0.008), shade(hc, 1.0), [sd * 0.032, hy + 0.03, 0.094], [0, 0, -sd * 0.12]);
  }
  b.add(new THREE.SphereGeometry(0.014, 5, 3), shade(sk, 0.9), [0, hy - 0.022, 0.104], [0, 0, 0], [0.75, 1.0, 0.85]);
  if (!o.acc.mask) b.add(boxB(0.024, 0.005, 0.006), o.fem ? '#a8504c' : shade(sk, 0.7), [0, hy - 0.055, 0.094]);
  // hair
  const k = o.hairKind;
  const cap = (c = hc, sc = [0.93, 1.08, 1.04]) => b.add(new THREE.SphereGeometry(0.104, 12, 8, 0, TAU, 0, Math.PI * 0.62), c, [0, hy + 0.012, -0.008], [-0.55, 0, 0], sc);
  const fringe = (rz = 0) => b.add(new THREE.SphereGeometry(0.1, 10, 5, 0, TAU, 0, Math.PI * 0.5), hc, [0, hy + 0.035, 0.012], [0.22, 0, rz], [0.93, 0.9, 1.02]);
  if (k === 'shaved') b.add(new THREE.SphereGeometry(0.0965, 14, 10, 0, TAU, 0, Math.PI * 0.55), shade(sk, 0.82), [0, hy + 0.01, 0.006], [-0.4, 0, 0], [0.87, 1.1, 0.99]);
  else if (k === 'bald') { b.add(new THREE.SphereGeometry(0.098, 14, 8, 0, TAU, Math.PI * 0.45, Math.PI * 0.25), hc, [0, hy, 0.004], [-0.3, 0, 0], [0.88, 1.1, 1.0]); }
  else if (k === 'buzz') b.add(new THREE.SphereGeometry(0.099, 14, 10, 0, TAU, 0, Math.PI * 0.6), hc, [0, hy + 0.01, -0.002], [-0.5, 0, 0], [0.9, 1.08, 1.01]);
  else {
    cap(); fringe(k === 'side' ? 0.25 : 0);
    if (k === 'side') b.add(new THREE.SphereGeometry(0.06, 8, 6), hc, [-0.045, hy + 0.075, 0.03], [0, 0, 0.4], [1.2, 0.55, 1.2]);
    if (k === 'bob') b.add(cylB(0.1, 0.112, 0.13, 14), hc, [0, hy - 0.11, -0.014], [0, 0, 0], [1, 1, 0.92]);
    if (k === 'long') { b.add(cylB(0.1, 0.112, 0.16, 14), hc, [0, hy - 0.13, -0.014], [0, 0, 0], [1, 1, 0.9]); b.add(cylB(0.1, 0.12, 0.3, 12), hc, [0, hy - 0.34, -0.045], [0.08, 0, 0], [1, 1, 0.55]); }
    if (k === 'pony') { b.add(new THREE.SphereGeometry(0.03, 8, 6), hc, [0, hy + 0.05, -0.105]); b.add(cylB(0.028, 0.04, 0.22, 8), hc, [0, hy - 0.17, -0.12], [0.12, 0, 0]); }
    if (k === 'low') { b.add(cylB(0.03, 0.035, 0.34, 8), hc, [0, hy - 0.36, -0.1], [0.05, 0, 0]); b.add(boxB(0.05, 0.025, 0.02), '#f4f1ea', [0, hy - 0.04, -0.1]); }
    if (k === 'bun') b.add(new THREE.SphereGeometry(0.048, 10, 8), hc, [0, hy + 0.1, -0.06]);
    if (k === 'updo') { b.add(new THREE.SphereGeometry(0.055, 10, 8), hc, [0, hy + 0.07, -0.085], [0, 0, 0], [1.2, 0.9, 0.9]); b.add(cylB(0.004, 0.004, 0.14, 4), '#c8a040', [-0.06, hy + 0.08, -0.09], [0, 0, 1.2]); b.add(new THREE.SphereGeometry(0.014, 5, 3), R.pick(['#c8283a', '#e8b0c0', '#f0e0a0']), [0.05, hy + 0.11, -0.09]); }
  }
  // hats and bands
  const hat = o.acc.hat;
  if (hat === 'beanie') { b.add(new THREE.SphereGeometry(0.11, 14, 8, 0, TAU, 0, Math.PI * 0.5), o.acc.hatCol || '#2a2a30', [0, hy + 0.035, -0.004], [-0.15, 0, 0], [0.93, 1.05, 1.02]); b.add(new THREE.TorusGeometry(0.1, 0.014, 6, 16), o.acc.hatCol || '#2a2a30', [0, hy + 0.04, -0.004], [Math.PI / 2 - 0.15, 0, 0], [0.95, 1.02, 1]); }
  if (hat === 'cap') { const c = R.pick(['#1a1a1e', '#2a3a5a', '#d8d0c0', '#6a2a2a']); b.add(new THREE.SphereGeometry(0.106, 14, 8, 0, TAU, 0, Math.PI * 0.5), c, [0, hy + 0.03, 0], [-0.1, 0, 0], [0.95, 0.95, 1.02]); b.add(new THREE.CylinderGeometry(0.075, 0.075, 0.008, 12, 1, false, -Math.PI / 2, Math.PI), c, [0, hy + 0.04, 0.085], [0.12, 0, 0], [1, 1, 1.1]); }
  if (hat === 'bucket') { const c = R.pick(['#c8b8a0', '#6a6a5a', '#e0d8d0']); b.add(cylB(0.09, 0.105, 0.08, 14), c, [0, hy + 0.06, 0]); b.add(cylB(0.15, 0.15, 0.008, 16), c, [0, hy + 0.055, 0]); }
  if (hat === 'flatcap') { const c = R.pick(['#5a4a3a', '#4a4a4a', '#6a5a40']); b.add(new THREE.SphereGeometry(0.108, 14, 8, 0, TAU, 0, Math.PI * 0.42), c, [0, hy + 0.04, 0.01], [0.05, 0, 0], [1.0, 0.75, 1.1]); b.add(boxB(0.14, 0.008, 0.06), c, [0, hy + 0.06, 0.11], [0.15, 0, 0]); }
  if (hat === 'kasa') { const g = new THREE.ConeGeometry(0.3, 0.13, 18, 1, true); b.add(g, '#c8a868', [0, hy + 0.14, 0]); b.add(new THREE.ConeGeometry(0.295, 0.125, 18, 1, false), '#a8884a', [0, hy + 0.137, 0], [Math.PI, 0, 0], [1, 0.1, 1]); }
  if (hat === 'headband') b.add(new THREE.TorusGeometry(0.1, 0.012, 5, 18), '#f2efe8', [0, hy + 0.045, 0.006], [Math.PI / 2 + 0.12, 0, 0], [0.9, 1.02, 1]);
  if (hat === 'cookcap') b.add(cylB(0.095, 0.095, 0.09, 14), '#f4f2ec', [0, hy + 0.06, 0.004], [-0.1, 0, 0], [0.92, 1, 1.02]);
  // face accessories
  if (o.acc.mask) b.add(new THREE.SphereGeometry(0.098, 12, 6, 0.15, Math.PI - 0.3, Math.PI * 0.5, Math.PI * 0.3), o.acc.mask, [0, hy - 0.002, 0.016], [0, 0, 0], [0.9, 1.15, 1.04]);
  if (o.acc.glasses) {
    for (const sd of [-1, 1]) { b.add(new THREE.TorusGeometry(0.021, 0.0035, 4, 14), o.acc.glasses, [sd * 0.032, hy + 0.006, 0.104], [0, 0, 0], [1.1, 0.85, 1]); b.add(boxB(0.004, 0.004, 0.09), o.acc.glasses, [sd * 0.074, hy + 0.01, 0.055]); }
    b.add(boxB(0.02, 0.004, 0.004), o.acc.glasses, [0, hy + 0.012, 0.106]);
  }
  if (o.acc.headphones) { const c = o.acc.headphones; b.add(new THREE.TorusGeometry(0.1, 0.01, 5, 16, Math.PI), c, [0, hy + 0.01, -0.005], [0, 0, 0], [0.98, 1.15, 1]); for (const sd of [-1, 1]) b.add(cylB(0.035, 0.035, 0.025, 12), c, [sd * 0.083, hy + 0.0, 0], [0, 0, sd * Math.PI / 2]); }
  return b.build();
}

// ---------------------------------------------------------------- the whole figure
// opts: outfit (object or kind name), pose: 'stand' | stride number | 'sit', arms: [left, right], split: null | 'right' | 'arms', tool: 'broom' | 'rake' | null
export function personParts(R, opts = {}) {
  let o = typeof opts.outfit === 'string' ? outfit(R, opts.outfit) : opts.outfit || outfit(R, 'coat');
  o = { ...o, acc: { ...o.acc, ...(opts.acc || {}) }, ...(opts.drink ? { drink: opts.drink } : {}) };
  const sit = opts.pose === 'sit', stride = typeof opts.pose === 'number' ? opts.pose : 0;
  const arms = opts.arms || (sit ? ['lap', 'lap'] : ['down', 'down']);
  const B = new Builder(), w = o.w, s = (opts.h ?? o.h) / 1.7;
  const hipY = sit ? 0.47 : 0.86, top = hipY + 0.6;
  const robe = o.lowerType === 'robe' || o.lowerType === 'hakama';
  const legCol = o.lowerType === 'skirt' || o.lowerType === 'pleats' ? o.legs || o.skin : o.lower;

  // ---- feet
  const foot = (x, z, yRot = 0) => {
    const sh = o.shoes, sc = o.shoeCol;
    if (sh === 'geta' || sh === 'zori') {
      b2(boxB(0.085, 0.07, 0.2), '#f2efe8', [x, sh === 'geta' ? 0.06 : 0.02, z + 0.04]);
      b2(boxB(0.1, sh === 'geta' ? 0.025 : 0.02, 0.24), sh === 'geta' ? '#b08a5a' : '#c8b898', [x, sh === 'geta' ? 0.035 : 0, z + 0.04]);
      if (sh === 'geta') for (const dz of [-0.05, 0.1]) b2(boxB(0.09, 0.035, 0.025), '#8a6a44', [x, 0, z + dz]);
      b2(boxB(0.012, 0.03, 0.06), sh === 'geta' ? '#c83a3a' : '#3a2a4a', [x, sh === 'geta' ? 0.1 : 0.06, z + 0.11]);
    } else if (sh === 'sneaker') {
      b2(boxB(0.1, 0.03, 0.27), '#f2f0ea', [x, 0, z + 0.05]); b2(boxB(0.09, 0.06, 0.24), sc, [x, 0.025, z + 0.04]);
      b2(new THREE.SphereGeometry(0.05, 8, 6), sc, [x, 0.04, z + 0.15], [0, 0, 0], [0.9, 0.7, 0.9]);
    } else if (sh === 'boots') {
      b2(cylB(0.055, 0.058, 0.3, 8), sc, [x, 0, z]); b2(boxB(0.085, 0.07, 0.24), sc, [x, 0, z + 0.05]);
    } else if (sh === 'tabi') {
      b2(cylB(0.05, 0.052, 0.18, 8), sc, [x, 0, z]); b2(boxB(0.085, 0.07, 0.23), sc, [x, 0, z + 0.05]); b2(boxB(0.088, 0.018, 0.24), '#3a3a3a', [x, 0, z + 0.05]);
    } else {
      b2(boxB(0.085, 0.065, 0.24), sc, [x, 0, z + 0.04]); b2(new THREE.SphereGeometry(0.045, 8, 6), sc, [x, 0.035, z + 0.14], [0, 0, 0], [0.95, 0.75, 1]);
      if (sh === 'pumps') b2(boxB(0.02, 0.05, 0.02), sc, [x, 0, z - 0.07]);
    }
  };
  // legs are built in a sub-builder so they can swing at the hip
  let LB = null; const b2 = (g, c, p, r, sc) => (LB || B).add(g, c, p, r, sc);
  for (const side of [-1, 1]) {
    const x = side * 0.09 * w;
    if (sit) {
      LB = B;
      b2(cylB(0.075, 0.068, 0.44, 8), o.lower === legCol || robe ? o.lower : legCol, [x, hipY, -0.02], [Math.PI / 2, 0, 0]);
      b2(cylB(0.055, 0.065, hipY - 0.04, 8), robe ? o.lower : legCol, [x, 0.04, 0.42]);
      if (o.socks) b2(cylB(0.058, 0.06, 0.3, 8), o.socks, [x, 0.04, 0.42]);
      foot(x, 0.38);
      LB = null;
    } else {
      LB = new Builder();
      if (!robe) {
        LB.add(cylB(0.056, 0.078, hipY - 0.04, 8), legCol, [0, 0.04, 0]);
        if (o.lowerType === 'tights') LB.add(cylB(0.05, 0.068, 0.25, 8), legCol, [0, 0.04, 0]);
        if (o.socks) LB.add(cylB(0.06, 0.062, 0.34, 8), o.socks, [0, 0.03, 0]);
      }
      foot(0, robe ? stride * side * 0.05 : 0);
      const lg = LB.build(); LB = null;
      if (!robe) { lg.translate(0, -hipY, 0); lg.rotateX(-stride * side * 0.32); lg.translate(0, hipY, 0); }
      B.add(lg, '#fff', [x, 0, 0], [0, 0, 0], [1, 1, 1], keep);
    }
  }

  // ---- lower garment over the hips
  if (o.lowerType === 'skirt' || o.lowerType === 'pleats') {
    const len = o.kind === 'elder' ? 0.5 : o.lowerType === 'pleats' ? 0.36 : 0.42;
    const g = new THREE.CylinderGeometry(0.17, 0.25, len, o.lowerType === 'pleats' ? 28 : 14, 1, true);
    if (o.lowerType === 'pleats') { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + (Math.round(a * 14 / Math.PI) % 2 ? 0.05 : -0.02) * (0.5 - p.getY(i) / len); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } g.computeVertexNormals(); }
    g.translate(0, -len / 2, 0);
    if (sit) B.add(g, o.lower, [0, hipY + 0.03, -0.02], [-1.4, 0, 0], [w, 1, 0.75]);
    else B.add(g, o.lower, [0, hipY + 0.02, 0], [0, 0, 0], [w, 1, 0.75]);
    if (!sit) B.add(new THREE.CircleGeometry(0.25, 14).rotateX(Math.PI / 2), o.lower, [0, hipY + 0.02 - len, 0], [0, 0, 0], [w, 1, 0.75]);
  }
  if (robe && !sit) {
    const hak = o.lowerType === 'hakama', pts = hak ? [[0.18, 0], [0.2, -0.3], [0.25, -0.6], [0.28, -0.8]] : [[0.17, 0], [0.18, -0.25], [0.175, -0.55], [0.16, -0.78]];
    const g = new THREE.LatheGeometry(pts.reverse().map(([r, y]) => new THREE.Vector2(r, y)), 16); g.scale(w, 1, 0.78);
    B.add(g, o.lower, [0, hipY + 0.02, stride * 0.015]);
    // the overlapping front edge of the robe
    if (!hak) B.add(boxB(0.012, 0.8, 0.01), shade(o.lower, 0.72), [0.04, hipY - 0.78, 0.135], [0, 0, 0.04]);
  }

  // ---- torso: hip – waist – chest – shoulders – neck (a coat continues below the hip)
  const hem = robe ? 0.02 : o.hem, F = o.fem;
  const prof = [[0.001, -hem], [hem > 0.2 ? 0.215 + hem * 0.05 : 0.18, -hem], [0.175, 0], [F ? 0.14 : 0.155, 0.17], [F ? 0.17 : 0.18, 0.36], [0.2, 0.5], [0.13, 0.57], [0.052, 0.6], [0.001, 0.6]];
  const torso = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 12); torso.scale(w, 1, 0.64);
  B.add(torso, o.top, [0, hipY, 0]);
  const frontZ = (y) => { for (let i = 1; i < prof.length; i++) { const [r0, y0] = prof[i - 1], [r1, y1] = prof[i]; if (y >= y0 && y <= y1) return (r0 + (r1 - r0) * (y - y0) / (y1 - y0 || 1)) * 0.64; } return 0.1; };
  const fz = (y) => frontZ(y - hipY) + 0.004;
  for (const d of o.details) {
    const [name, arg] = d.split(':'); const c = arg ? (arg[0] === '#' ? arg : '#' + arg) : null;
    if (name === 'shirtV') { const sh = new THREE.Shape(); sh.moveTo(-0.055, 0); sh.lineTo(0.055, 0); sh.lineTo(0, -0.2); sh.lineTo(-0.055, 0); B.add(new THREE.ShapeGeometry(sh), '#f2f0ea', [0, top - 0.04, fz(top - 0.1) + 0.012], [-0.25, 0, 0]); }
    if (name === 'tie') { B.add(boxB(0.032, 0.32, 0.008), c, [0, top - 0.37, fz(top - 0.2) + 0.016], [-0.12, 0, 0]); B.add(boxB(0.028, 0.03, 0.02), c, [0, top - 0.07, fz(top - 0.06) + 0.008]); }
    if (name === 'lapels') for (const sd of [-1, 1]) B.add(boxB(0.035, 0.24, 0.012), shade(o.top, 0.8), [sd * 0.045, top - 0.27, fz(top - 0.15) + 0.014], [-0.2, 0, sd * 0.32]);
    if (name === 'buttons') for (let i = 0; i < 4; i++) { const y = top - 0.18 - i * 0.12; if (y < hipY - hem + 0.05) break; B.add(new THREE.SphereGeometry(0.012, 6, 4), c, [o.kind === 'gakuran' || o.kind === 'elder' ? 0 : 0.035, y, fz(y) + 0.004], [0, 0, 0], [1, 1, 0.5]); }
    if (name === 'belt') { B.add(cylB(0.165, 0.165, 0.045, 16), shade(o.top, 0.85), [0, hipY + 0.12, 0], [0, 0, 0], [w * 1.02, 1, 0.68]); B.add(boxB(0.05, 0.05, 0.01), '#6a5a3a', [0, hipY + 0.12, fz(hipY + 0.14) + 0.012]); }
    if (name === 'collarUp') B.add(cylB(0.085, 0.1, 0.09, 12, true), o.top, [0, top - 0.04, -0.005], [0, 0, 0], [1.05, 1, 0.85]);
    if (name === 'cardigan') B.add(boxB(0.02, 0.5, 0.008), shade(o.top, 0.7), [0, hipY - 0.0, fz(hipY + 0.3) + 0.006], [-0.03, 0, 0]);
    if (name === 'zip') B.add(boxB(0.008, 0.48, 0.006), shade(o.top, 0.6), [0, hipY - 0.05, fz(hipY + 0.3) + 0.006]);
    if (name === 'hood') { const g = new THREE.TorusGeometry(0.095, 0.05, 7, 14, Math.PI); B.add(g, shade(o.top, 0.95), [0, top - 0.04, -0.035], [Math.PI / 2 + 0.35, 0, Math.PI], [w, 1.2, 1]); }
    if (name === 'pocket') B.add(boxB(0.2, 0.11, 0.015), shade(o.top, 0.88), [0, hipY + 0.02, fz(hipY + 0.07) + 0.002]);
    if (name === 'standCollar') B.add(cylB(0.065, 0.07, 0.06, 12), o.top, [0, top - 0.02, 0]);
    if (name === 'sailor') {
      const back = -frontZ(0.5) - 0.006;
      B.add(boxB(0.3 * w, 0.2, 0.012), '#1d2440', [0, top - 0.2, back + 0.01], [0.32, 0, 0]);
      for (const dy of [0.02, 0.04]) B.add(boxB(0.3 * w - dy * 2, 0.008, 0.014), '#f0eee8', [0, top - 0.2 + dy * 1.6, back + 0.008 + dy * 0.5], [0.32, 0, 0]);
      for (const sd of [-1, 1]) B.add(boxB(0.012, 0.26, 0.014), '#f0eee8', [sd * 0.065, top - 0.27, fz(top - 0.14) + 0.006], [-0.2, 0, sd * 0.42]);
      B.add(new THREE.SphereGeometry(0.03, 8, 6), c, [0, top - 0.22, fz(top - 0.22) + 0.02], [0, 0, 0], [1.3, 0.8, 0.6]);
      for (const sd of [-1, 1]) B.add(boxB(0.035, 0.12, 0.01), c, [sd * 0.015, top - 0.34, fz(top - 0.28) + 0.018], [-0.1, 0, sd * 0.2]);
    }
    if (name === 'eri') for (const sd of [-1, 1]) B.add(boxB(0.03, 0.3, 0.012), c, [sd * 0.05, top - 0.3, fz(top - 0.15) + 0.008], [-0.18, 0, sd * 0.45]);
    if (name === 'wrap') for (const sd of [-1, 1]) B.add(boxB(0.025, 0.3, 0.01), shade(o.top, 0.8), [sd * 0.05, top - 0.31, fz(top - 0.15) + 0.008], [-0.18, 0, sd * 0.45]);
    if (name === 'happi') { for (const sd of [-1, 1]) B.add(boxB(0.04, 0.5, 0.012), '#e8e4da', [sd * 0.075, hipY - 0.08, fz(hipY + 0.2) + 0.006], [-0.04, 0, sd * 0.12]); B.add(boxB(0.24 * w, 0.24, 0.01), '#e8e4da', [0, top - 0.42, -frontZ(0.3) - 0.004]); B.add(boxB(0.15 * w, 0.15, 0.012), '#17171b', [0, top - 0.37, -frontZ(0.3) - 0.008]); }
    if (name === 'apron') { B.add(boxB(0.3 * w, 0.55, 0.012), c, [0, hipY - 0.42, fz(hipY) + 0.01], [-0.04, 0, 0]); B.add(cylB(0.16, 0.16, 0.03, 14), c, [0, hipY + 0.12, 0], [0, 0, 0], [w * 1.03, 1, 0.68]); }
  }
  if (o.obi) {
    B.add(cylB(0.175, 0.175, 0.2, 16), o.obi, [0, hipY + 0.06, 0], [0, 0, 0], [w * 1.02, 1, 0.68]);
    B.add(cylB(0.177, 0.177, 0.015, 16), shade(o.obi, 0.6), [0, hipY + 0.15, 0], [0, 0, 0], [w * 1.03, 1, 0.69]);
    const back = -0.175 * 0.68;
    if (o.obiBow === 'taiko') B.add(boxB(0.3 * w, 0.26, 0.09), o.obi, [0, hipY - 0.02, back - 0.04]);
    else for (const sd of [-1, 1]) B.add(boxB(0.15, 0.12, 0.04), o.obi, [sd * 0.08, hipY + 0.1, back - 0.03], [0, sd * 0.3, sd * 0.35]);
  }

  // ---- shoulder-hung things
  const A = o.acc;
  if (A.scarf) { B.add(new THREE.TorusGeometry(0.075, 0.035, 7, 14), A.scarf, [0, top - 0.02, 0.0], [Math.PI / 2, 0, 0], [w, 1, 0.85]); B.add(boxB(0.07, 0.28, 0.025), A.scarf, [0.05, top - 0.3, fz(top - 0.15) + 0.03], [-0.15, 0, 0.05]); }
  else if (o.collar) B.add(new THREE.TorusGeometry(0.068, 0.018, 6, 14), o.collar, [0, top - 0.012, 0.003], [Math.PI / 2, 0, 0], [1, 1, 0.85]);
  if (A.backpack && !sit) { const bz = -frontZ(0.36) - 0.06; B.add(boxB(0.28 * w, 0.38, 0.13), A.backpack, [0, hipY + 0.08, bz]); B.add(boxB(0.24 * w, 0.14, 0.035), shade(A.backpack, 0.8), [0, hipY + 0.1, bz - 0.075]); for (const sd of [-1, 1]) B.add(boxB(0.035, 0.32, 0.012), shade(A.backpack, 0.7), [sd * 0.08, top - 0.32, fz(top - 0.15) + 0.008], [-0.1, 0, 0]); }
  if (A.shoulderBag || A.schoolBag) { const c = A.shoulderBag || A.schoolBag, sd = -1; B.add(boxB(0.08, 0.24, A.schoolBag ? 0.36 : 0.28), c, [sd * (0.25 * w), hipY - 0.12, 0.0]); B.add(boxB(0.025, 0.52, 0.01), shade(c, 0.8), [sd * 0.2 * w, hipY + 0.06, fz(hipY + 0.35) + 0.01], [0, 0, sd * 0.1]); }

  // ---- neck
  B.add(cylB(0.042, 0.048, 0.1, 8), o.skin, [0, top - 0.03, 0.005]);

  // ---- arms
  const shoulderY = top - 0.075, SX = 0.182 * w;
  const tool = opts.tool;
  const armsB = new Builder();
  const pivotArms = new THREE.Vector3(0, shoulderY, 0);
  for (const side of [-1, 1]) {
    const g = armGeo(o, side, arms[side < 0 ? 0 : 1], stride);
    const sep = opts.split === 'arms' || (opts.split === 'right' && side === 1);
    if (sep) armsB.add(g, '#fff', opts.split === 'arms' ? [side * SX, 0, 0] : [0, 0, 0], [0, 0, 0], [1, 1, 1], keep);
    else B.add(g, '#fff', [side * SX, shoulderY, 0], [0, 0, 0], [1, 1, 1], keep);
  }
  if (tool) {
    const T = new Builder(), handY = -0.42, handZ = 0.36;
    if (tool === 'broom') { T.add(cylB(0.014, 0.014, 1.25, 6), '#c8a860', [0, -0.15, 0]); const h = new THREE.ConeGeometry(0.13, 0.5, 10, 1, false); h.rotateX(Math.PI); T.add(h, '#a8904a', [0, 1.2, 0], [0, 0, 0], [1, 1, 0.45]); }
    if (tool === 'rake') { T.add(cylB(0.014, 0.014, 1.75, 6), '#b89a6a', [0, -0.15, 0]); T.add(boxB(0.55, 0.04, 0.05), '#9a7a4a', [0, 1.58, 0]); for (let i = 0; i < 8; i++) T.add(boxB(0.022, 0.025, 0.1), '#9a7a4a', [-0.245 + i * 0.07, 1.58, 0.06]); }
    const tg = T.build(); tg.rotateX(tool === 'rake' ? 2.45 : 2.65); tg.translate(0.03, handY, handZ);
    (opts.split === 'arms' ? armsB : B).add(tg, '#fff', opts.split === 'arms' ? [0, 0, 0] : [0, shoulderY, 0], [0, 0, 0], [1, 1, 1], keep);
  }

  // ---- head
  const neck = new THREE.Vector3(0, top + 0.03, 0.004);
  const head = headGeo(R, o);
  const body = B.build();
  const parts = { body, head, arm: armsB.empty ? null : armsB.build(), neck: neck.multiplyScalar(s), shoulder: (opts.split === 'right' ? new THREE.Vector3(SX, shoulderY, 0) : pivotArms).multiplyScalar(s), hip: new THREE.Vector3(0, hipY * s, 0), outfit: o };
  for (const k of ['body', 'head', 'arm']) if (parts[k]) parts[k].scale(s, s, s);
  return parts;
}

export function personGeo(R, opts = {}) {
  const p = personParts(R, { ...opts, split: null });
  const h = p.head.clone(); if (opts.headPitch) h.rotateX(opts.headPitch); h.translate(p.neck.x, p.neck.y, p.neck.z);
  const g = mergeGeometries([p.body, h]); g.computeBoundingSphere(); return g;
}

// ---------------------------------------------------------------- crowds with idle motion
// Members share a few variants; every variant is three instanced meshes (body, head, optional arm part)
// whose matrices are recomposed each frame from a small behaviour function.
const _r = new THREE.Matrix4(), _r2 = new THREE.Matrix4();
const _o = new THREE.Object3D(), _m = new THREE.Matrix4(), _h = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
const wob = (t, a, b) => Math.sin(t * a) * 0.6 + Math.sin(t * b + 1.7) * 0.4;
const pulse = (u, a, b) => (u < a || u > b ? 0 : Math.sin(((u - a) / (b - a)) * Math.PI) ** 2);

export const BEHAVE = {
  idle: (t, m) => ({ yaw: 0.35 * wob(t * 0.13 + m.ph, 1, 2.3), pitch: 0.06 * wob(t * 0.2 + m.ph, 1, 1.9) }),
  look: (t, m) => ({ yaw: 0.6 * wob(t * 0.08 + m.ph, 1, 1.7), pitch: -0.08 }),
  talk: (t, m) => { const on = Math.sin(t * 0.25 + m.ph) > -0.2; return { yaw: (on ? m.side * 0.65 : 0.1 * wob(t, 0.3, 0.7)), pitch: on ? 0.05 * Math.sin(t * 6.5 + m.ph) + 0.03 : 0.05, roll: on ? 0.06 * m.side : 0, arm: on ? -0.12 - 0.1 * Math.sin(t * 2.2 + m.ph) : 0 }; },
  drink: (t, m) => { const u = ((t + m.ph * 3) % m.per) / m.per, d = pulse(u, 0.0, 0.16); return { yaw: 0.25 * wob(t * 0.1 + m.ph, 1, 2), pitch: 0.12 - 0.42 * d, arm: -1.05 * d }; },
  phone: (t, m) => ({ yaw: 0.06 * wob(t * 0.3 + m.ph, 1, 2), pitch: 0.48 + 0.04 * wob(t * 0.25 + m.ph, 1, 2.1), arm: 0.04 * Math.sin(t * 0.7 + m.ph) }),
  sleep: (t, m) => { const nod = pulse(((t + m.ph * 5) % 11) / 11, 0.55, 0.62); return { pitch: 0.42 + 0.06 * Math.sin(t * 0.35 + m.ph) - 0.3 * nod, roll: 0.22 * m.side, yaw: 0.1 * m.side }; },
  read: (t, m) => ({ pitch: 0.4, yaw: 0.05 * Math.sin(t * 0.5 + m.ph) }),
  pray: (t, m) => { const u = ((t + m.ph * 4) % 14) / 14, bow = pulse(u, 0.1, 0.32); return { lean: 0.55 * bow, pitch: 0.25 + 0.2 * bow }; },
  sweep: (t, m) => { const sw = Math.sin(t * 1.5 + m.ph); return { armY: 0.45 * sw, lean: 0.12, yaw: 0.15 * sw, pitch: 0.25 }; },
  rake: (t, m) => { const sw = Math.sin(t * 0.8 + m.ph); return { arm: 0.22 * sw, lean: 0.08 + 0.05 * sw, pitch: 0.35 }; },
  fan: (t, m) => ({ arm: 0.18 * Math.sin(t * 7 + m.ph) - 0.1, armY: 0.1 * Math.sin(t * 3.5), pitch: 0.38 + 0.05 * Math.sin(t * 0.5), yaw: 0.15 * Math.sin(t * 0.3 + m.ph), lean: 0.06 }),
  wait: (t, m) => ({ yaw: 0.3 * wob(t * 0.1 + m.ph, 1, 2.6), pitch: 0.02, lean: 0.015 * Math.sin(t * 0.4 + m.ph) }),
  // festival drummer: both arms (split 'arms') raised and brought down on the beat
  drum: (t, m) => { const b = (t * 1.05 + m.ph) % 1, hit = b < 0.18 ? b / 0.18 : 1 - (b - 0.18) / 0.82; return { arm: -0.25 - 0.75 * hit, lean: 0.06 + 0.04 * hit, pitch: 0.2, yaw: 0.05 * Math.sin(t * 0.5) }; },
};

export class Crowd {
  constructor(variants, material, { shadow = true } = {}) { this.variants = variants; this.mat = material; this.shadow = shadow; this.members = []; this.group = new THREE.Group(); this.meshes = []; }
  add(vi, p, beh = 'idle', extra = {}) { this.members.push({ vi, x: p.x, y: p.y ?? 0, z: p.z, ry: p.ry ?? 0, s: p.s ?? 1, beh, ph: Math.random() * 100, per: 9 + Math.random() * 9, side: Math.random() < 0.5 ? -1 : 1, ...extra }); return this; }
  finish() {
    this.variants.forEach((v, i) => {
      const n = this.members.filter((m) => m.vi === i).length; if (!n) { this.meshes.push(null); return; }
      const mk = (g) => { if (!g) return null; const m = new THREE.InstancedMesh(g, this.mat, n); m.castShadow = this.shadow; m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); return m; };
      this.meshes.push({ body: mk(v.body), head: mk(v.head), arm: mk(v.arm) });
    });
    this.update(0);
    return this.group;
  }
  // cam + maxD: members farther away than maxD are not drawn this frame
  update(t, cam = null, maxD = 1e9) {
    const cnt = this.meshes.map(() => 0);
    for (const m of this.members) {
      const v = this.variants[m.vi], ms = this.meshes[m.vi]; if (!ms) continue;
      if (cam && Math.abs(m.x - cam.position.x) + Math.abs(m.z - cam.position.z) > maxD) continue;
      const a = (BEHAVE[m.beh] || BEHAVE.idle)(t, m), i = cnt[m.vi]++;
      // body: optional lean forward about the hip
      _e.set(0, m.ry, 0, 'YXZ'); _q.setFromEuler(_e); _v.set(m.s, m.s, m.s);
      _m.compose(_o.position.set(m.x, m.y, m.z), _q, _v);
      if (a.lean) { _h.makeTranslation(v.hip.x, v.hip.y, v.hip.z).multiply(_r.makeRotationX(a.lean)).multiply(_r2.makeTranslation(-v.hip.x, -v.hip.y, -v.hip.z)); _m.multiply(_h); }
      ms.body.setMatrixAt(i, _m);
      _e.set(a.pitch || 0, a.yaw || 0, a.roll || 0, 'YXZ'); _q.setFromEuler(_e);
      _h.compose(v.neck, _q, _one); ms.head.setMatrixAt(i, _o.matrix.multiplyMatrices(_m, _h));
      if (ms.arm) { _e.set(a.arm || 0, a.armY || 0, 0, 'YXZ'); _q.setFromEuler(_e); _h.compose(v.shoulder, _q, _one); ms.arm.setMatrixAt(i, _o.matrix.multiplyMatrices(_m, _h)); }
    }
    this.meshes.forEach((ms, i) => { if (!ms) return; for (const k of ['body', 'head', 'arm']) if (ms[k]) { ms[k].count = cnt[i]; ms[k].instanceMatrix.needsUpdate = true; } });
  }
}
