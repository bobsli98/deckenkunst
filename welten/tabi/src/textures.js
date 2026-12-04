// Canvas textures: leaves, signs with Japanese text, lanterns, noren, paper screens, windows, paving.
import * as THREE from 'three';
import { rng } from './util.js';

export const GOTHIC = '"Yu Gothic","YuGothic","Hiragino Kaku Gothic ProN","Hiragino Sans","Meiryo","Noto Sans CJK JP","Noto Sans JP","IPAGothic",sans-serif';
export const MINCHO = '"Yu Mincho","YuMincho","Hiragino Mincho ProN","MS Mincho","Noto Serif CJK JP","Noto Serif JP","IPAMincho","IPAGothic",serif';

export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
export function toTex(c, { srgb = true, repeat = false, aniso = 4, mips = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = aniso; t.generateMipmaps = mips;
  if (!mips) t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// vertical text, one glyph per row; returns nothing, draws centred in box
export function vtext(ctx, str, cx, y0, y1, size, font = GOTHIC, weight = 'bold') {
  const chars = [...str], n = chars.length, step = Math.min(size * 1.08, (y1 - y0) / n);
  const fs = Math.min(size, step * 0.95);
  ctx.font = `${weight} ${fs}px ${font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const total = step * n, start = (y0 + y1) / 2 - total / 2 + step / 2;
  chars.forEach((ch, i) => {
    if ('ーー〜'.includes(ch)) { ctx.save(); ctx.translate(cx, start + i * step); ctx.rotate(Math.PI / 2); ctx.fillText(ch, 0, 0); ctx.restore(); }
    else ctx.fillText(ch, cx, start + i * step);
  });
}
export function htext(ctx, str, cx, cy, w, size, font = GOTHIC, weight = 'bold') {
  let fs = size; ctx.font = `${weight} ${fs}px ${font}`;
  const m = ctx.measureText(str).width; if (m > w) { fs *= w / m; ctx.font = `${weight} ${fs}px ${font}`; }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(str, cx, cy);
}

// ---------- foliage ----------
function leafShape(ctx, x, y, len, wid, ang, col) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.fillStyle = col;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(len * 0.35, -wid, len, 0); ctx.quadraticCurveTo(len * 0.35, wid, 0, 0); ctx.fill(); ctx.restore();
}
// bamboo leaf spray: a twig with narrow lanceolate leaves
export function bambooLeafTex(seed = 1) {
  const R = rng(seed), [c, x] = canvas(256, 256);
  for (let k = 0; k < 7; k++) {
    const bx = R.range(20, 236), by = R.range(20, 236), base = R.range(0, Math.PI * 2);
    x.strokeStyle = 'rgba(90,110,50,1)'; x.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) {
      const a = base + R.range(-0.9, 0.9), l = R.range(40, 75);
      const g = Math.floor(R.range(95, 150)), r = Math.floor(g * R.range(0.55, 0.75)), b = Math.floor(g * R.range(0.25, 0.4));
      leafShape(x, bx, by, l, l * 0.1, a, `rgb(${r},${g},${b})`);
    }
  }
  return toTex(c);
}
// rounded foliage clump (broadleaf / cedar) with many small leaves
export function clumpTex(seed, palette, kind = 'broad') {
  const R = rng(seed), [c, x] = canvas(256, 256);
  const N = kind === 'needle' ? 1400 : 700;
  // a dense, darker core so the clump reads as a mass of leaves (and survives mipmapping) instead of scattered dots
  const core = new THREE.Color(palette[0]).multiplyScalar(0.62);
  x.fillStyle = `rgb(${(core.r * 255) | 0},${(core.g * 255) | 0},${(core.b * 255) | 0})`;
  for (let i = 0; i < 16; i++) {
    const a = R() * Math.PI * 2, rr = Math.sqrt(R()) * 62, px = 128 + Math.cos(a) * rr, py = 128 + Math.sin(a) * rr * 0.85;
    x.beginPath(); if (kind === 'needle') x.ellipse(px, py, R.range(28, 46), R.range(14, 24), 0, 0, 7); else x.arc(px, py, R.range(24, 44), 0, 7); x.fill();
  }
  for (let i = 0; i < N; i++) {
    const a = R() * Math.PI * 2, rr = Math.sqrt(R()) * 118;
    const px = 128 + Math.cos(a) * rr, py = 128 + Math.sin(a) * rr * 0.92;
    const col = R.pick(palette), shade = 0.75 + (1 - rr / 118) * 0.25 + (py < 128 ? 0.12 : -0.08);
    const cc = new THREE.Color(col).multiplyScalar(shade);
    const css = `rgb(${(cc.r * 255) | 0},${(cc.g * 255) | 0},${(cc.b * 255) | 0})`;
    if (kind === 'needle') { x.strokeStyle = css; x.lineWidth = 1.6; x.beginPath(); const l = R.range(6, 12), aa = R.range(-1.2, 1.2) - Math.PI / 2; x.moveTo(px, py); x.lineTo(px + Math.cos(aa) * l, py + Math.sin(aa) * l); x.stroke(); }
    else leafShape(x, px, py, R.range(10, 18), R.range(3, 6), R() * Math.PI * 2, css);
  }
  return toTex(c);
}
// japanese maple leaf sprite (5–7 pointed)
export function mapleTex(colors) {
  const [c, x] = canvas(512, 128);
  colors.forEach((col, k) => {
    x.save(); x.translate(64 + k * 128, 70); x.fillStyle = col;
    x.beginPath();
    const n = 7;
    for (let i = 0; i <= n * 2; i++) {
      const a = -Math.PI / 2 + (i / (n * 2)) * Math.PI * 2 * 0.86 - Math.PI * 0.86;
      const rr = i % 2 === 0 ? 52 - Math.abs(i - n) * 3.5 : 20;
      x.lineTo(Math.cos(a + Math.PI * 0.07) * rr, Math.sin(a + Math.PI * 0.07) * rr);
    }
    x.closePath(); x.fill();
    x.strokeStyle = 'rgba(80,20,10,0.6)'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, 50); x.stroke();
    x.restore();
  });
  return toTex(c);
}
// maple foliage clump made of many star leaves
export function mapleClumpTex(seed, palette) {
  const R = rng(seed), [c, x] = canvas(256, 256);
  for (let i = 0; i < 520; i++) {
    const a = R() * Math.PI * 2, rr = Math.sqrt(R()) * 116, px = 128 + Math.cos(a) * rr, py = 128 + Math.sin(a) * rr * 0.85;
    const cc = new THREE.Color(R.pick(palette)).multiplyScalar(0.8 + (py < 128 ? 0.2 : 0) + R() * 0.15);
    x.fillStyle = `rgb(${(cc.r * 255) | 0},${(cc.g * 255) | 0},${(cc.b * 255) | 0})`;
    x.save(); x.translate(px, py); x.rotate(R() * 6.28); x.beginPath();
    const s = R.range(5, 9);
    for (let k = 0; k < 10; k++) { const aa = (k / 10) * Math.PI * 2, r2 = k % 2 ? s * 0.45 : s; x.lineTo(Math.cos(aa) * r2, Math.sin(aa) * r2); }
    x.fill(); x.restore();
  }
  return toTex(c);
}
export function grassTex(seed = 3) {
  const R = rng(seed), [c, x] = canvas(128, 128);
  for (let i = 0; i < 60; i++) {
    const bx = R.range(8, 120), h = R.range(50, 120), lean = R.range(-25, 25), g = (R.range(90, 150)) | 0;
    x.strokeStyle = `rgb(${(g * 0.6) | 0},${g},${(g * 0.35) | 0})`; x.lineWidth = R.range(1.5, 3);
    x.beginPath(); x.moveTo(bx, 128); x.quadraticCurveTo(bx + lean * 0.3, 128 - h * 0.6, bx + lean, 128 - h); x.stroke();
  }
  return toTex(c);
}
export function fernTex(seed = 4) {
  const R = rng(seed), [c, x] = canvas(256, 256);
  for (let f = 0; f < 6; f++) {
    const ang = -Math.PI / 2 + R.range(-1.1, 1.1), len = R.range(90, 125);
    for (let i = 0; i < 26; i++) {
      const t = i / 26, px = 128 + Math.cos(ang) * len * t, py = 250 + Math.sin(ang) * len * t, l = (1 - t) * 26 + 4;
      for (const sd of [-1, 1]) leafShape(x, px, py, l, 3, ang + sd * 1.25, `rgb(${(60 + R() * 20) | 0},${(105 + R() * 30) | 0},${(40 + R() * 15) | 0})`);
    }
  }
  return toTex(c);
}

// ---------- paper, wood, stone ----------
export function shojiTex(cols = 4, rows = 6, warm = true) {
  const [c, x] = canvas(256, 384);
  const g = x.createLinearGradient(0, 0, 0, 384); g.addColorStop(0, warm ? '#fff3d8' : '#f3f1ea'); g.addColorStop(1, warm ? '#f6dcaa' : '#e7e3d8');
  x.fillStyle = g; x.fillRect(0, 0, 256, 384);
  for (let i = 0; i < 400; i++) { x.fillStyle = `rgba(160,130,90,${Math.random() * 0.05})`; x.fillRect(Math.random() * 256, Math.random() * 384, 2 + Math.random() * 8, 1); }
  x.fillStyle = '#3b2a1c';
  for (let i = 0; i <= cols; i++) x.fillRect(i * (256 / cols) - 3, 0, 6, 384);
  for (let j = 0; j <= rows; j++) x.fillRect(0, j * (384 / rows) - 3, 256, 6);
  return toTex(c);
}
export function pavingTex(seed = 5, base = [150, 146, 138]) {
  const R = rng(seed), S = 512, [c, x] = canvas(S, S);
  x.fillStyle = 'rgb(70,66,60)'; x.fillRect(0, 0, S, S);
  // irregular stone slabs laid in rows
  let y = 0;
  while (y < S) {
    const h = R.range(60, 110); let xx = -R.range(0, 60);
    while (xx < S) {
      const w = R.range(70, 160), k = R.range(0.8, 1.1);
      x.fillStyle = `rgb(${(base[0] * k) | 0},${(base[1] * k) | 0},${(base[2] * k) | 0})`;
      x.beginPath(); const j = () => R.range(-3, 3);
      x.moveTo(xx + 3 + j(), y + 3 + j()); x.lineTo(xx + w - 3 + j(), y + 3 + j()); x.lineTo(xx + w - 3 + j(), y + h - 3 + j()); x.lineTo(xx + 3 + j(), y + h - 3 + j()); x.fill();
      for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(${R() < 0.5 ? '255,255,255' : '0,0,0'},${R() * 0.06})`; x.fillRect(xx + R() * w, y + R() * h, R.range(2, 10), R.range(2, 10)); }
      xx += w;
    }
    y += h;
  }
  // wrap seam fix: copy top rows to bottom area loosely (acceptable seam)
  return toTex(c, { repeat: true });
}
export function woodTex(seed = 6, col = [120, 84, 52]) {
  const R = rng(seed), [c, x] = canvas(256, 256);
  x.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    const yy = R() * 256, k = R.range(0.75, 1.2);
    x.strokeStyle = `rgba(${(col[0] * k * 0.8) | 0},${(col[1] * k * 0.8) | 0},${(col[2] * k * 0.8) | 0},0.5)`; x.lineWidth = R.range(0.5, 2.5);
    x.beginPath(); x.moveTo(0, yy); for (let xx = 0; xx <= 256; xx += 16) x.lineTo(xx, yy + Math.sin(xx * 0.03 + i) * 3); x.stroke();
  }
  return toTex(c, { repeat: true });
}

// ---------- signs & lanterns ----------
export function chochinTex(text, { bg = '#c8281e', fg = '#1a0d08', font = MINCHO } = {}) {
  const [c, x] = canvas(256, 256);
  x.fillStyle = bg; x.fillRect(0, 0, 256, 256);
  // ribs
  for (let i = 0; i < 18; i++) { x.fillStyle = 'rgba(0,0,0,0.12)'; x.fillRect(0, i * 14.2, 256, 2); }
  const g = x.createLinearGradient(0, 0, 256, 0); g.addColorStop(0, 'rgba(0,0,0,0.35)'); g.addColorStop(0.5, 'rgba(255,230,180,0.15)'); g.addColorStop(1, 'rgba(0,0,0,0.35)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  x.fillStyle = fg;
  // text on front (u 0.25) and back (u 0.75)
  for (const cx of [64, 192]) vtext(x, text, cx, 40, 216, 64, font, '900');
  x.fillStyle = '#111'; x.fillRect(0, 0, 256, 14); x.fillRect(0, 242, 256, 14);
  return toTex(c);
}
export function norenTex(text, { bg = '#1d2a4a', fg = '#efe8dc', panels = 3, font = GOTHIC } = {}) {
  const [c, x] = canvas(384, 256);
  x.fillStyle = bg; x.fillRect(0, 0, 384, 256);
  for (let i = 0; i < 300; i++) { x.fillStyle = `rgba(255,255,255,${Math.random() * 0.03})`; x.fillRect(Math.random() * 384, Math.random() * 256, 1, 6); }
  x.fillStyle = fg;
  const chars = [...text];
  const pw = 384 / panels;
  chars.slice(0, panels).forEach((ch, i) => htext(x, ch, pw * (i + 0.5), 150, pw * 0.8, 96, font, '900'));
  // slits between panels (alpha via separate canvas)
  return toTex(c);
}
export function norenAlpha(panels = 3) {
  const [c, x] = canvas(384, 256);
  x.fillStyle = '#fff'; x.fillRect(0, 0, 384, 256);
  x.fillStyle = '#000'; const pw = 384 / panels;
  for (let i = 1; i < panels; i++) x.fillRect(i * pw - 4, 60, 8, 196);
  return toTex(c, { srgb: false });
}
// vertical or horizontal shop sign; returns texture. glow signs: dark background, bright text
export function signTex(text, { w = 128, h = 512, bg = '#f2efe6', fg = '#b0141c', border = null, font = GOTHIC, vertical = true, sub = null, weight = '900' } = {}) {
  const [c, x] = canvas(w, h);
  x.fillStyle = bg; x.fillRect(0, 0, w, h);
  if (border) { x.strokeStyle = border; x.lineWidth = Math.max(4, w * 0.05); x.strokeRect(x.lineWidth / 2 + 3, x.lineWidth / 2 + 3, w - x.lineWidth - 6, h - x.lineWidth - 6); }
  x.fillStyle = fg;
  if (vertical) vtext(x, text, w / 2, h * 0.06, sub ? h * 0.8 : h * 0.94, w * 0.72, font, weight);
  else htext(x, text, w / 2, sub ? h * 0.42 : h / 2, w * 0.88, h * 0.62, font, weight);
  if (sub) { x.globalAlpha = 0.8; if (vertical) htext(x, sub, w / 2, h * 0.9, w * 0.85, w * 0.22, font, 'bold'); else htext(x, sub, w / 2, h * 0.8, w * 0.8, h * 0.18, font, 'bold'); x.globalAlpha = 1; }
  return toTex(c);
}
// a neon sign: transparent bg, glowing strokes (used as emissive with alpha)
export function neonTex(text, { w = 512, h = 128, color = '#ff3a7a', vertical = false, font = GOTHIC, frame = true } = {}) {
  const [c, x] = canvas(w, h);
  x.fillStyle = 'rgba(8,6,12,0.88)'; x.fillRect(0, 0, w, h);
  const draw = (blur, alpha, lw) => {
    x.save(); x.shadowColor = color; x.shadowBlur = blur; x.globalAlpha = alpha; x.fillStyle = color; x.strokeStyle = color; x.lineWidth = lw;
    if (frame) { const m = Math.min(w, h) * 0.08; x.strokeRect(m, m, w - 2 * m, h - 2 * m); }
    if (vertical) vtext(x, text, w / 2, h * 0.08, h * 0.92, w * 0.66, font, '900');
    else htext(x, text, w / 2, h / 2, w * 0.84, h * 0.66, font, '900');
    x.restore();
  };
  draw(Math.min(w, h) * 0.18, 0.9, 4); draw(4, 1, 3);
  x.globalCompositeOperation = 'lighter'; x.fillStyle = 'rgba(255,255,255,0.35)';
  x.save(); x.globalAlpha = 0.5; x.fillStyle = '#fff';
  if (vertical) vtext(x, text, w / 2, h * 0.08, h * 0.92, w * 0.66, font, '900'); else htext(x, text, w / 2, h / 2, w * 0.84, h * 0.66, font, '900');
  x.restore();
  return toTex(c);
}
// building facade windows atlas (emissive), cols x rows windows
export function windowsTex(seed, { cols = 6, rows = 8, lit = 0.55, warm = true } = {}) {
  const R = rng(seed), [c, x] = canvas(256, 512);
  x.fillStyle = '#000'; x.fillRect(0, 0, 256, 512);
  const cw = 256 / cols, rh = 512 / rows;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    if (!R.chance(lit)) { x.fillStyle = 'rgb(8,9,12)'; x.fillRect(i * cw + cw * 0.12, j * rh + rh * 0.18, cw * 0.76, rh * 0.62); continue; }
    const t = R();
    const col = warm && t < 0.55 ? `rgb(${(200 + R() * 55) | 0},${(150 + R() * 60) | 0},${(80 + R() * 50) | 0})` : t < 0.85 ? `rgb(${(170 + R() * 60) | 0},${(200 + R() * 40) | 0},${(225 + R() * 30) | 0})` : `rgb(${(80 + R() * 60) | 0},${(160 + R() * 80) | 0},${(140 + R() * 80) | 0})`;
    const k = R.range(0.25, 1);
    x.globalAlpha = k; x.fillStyle = col; x.fillRect(i * cw + cw * 0.12, j * rh + rh * 0.18, cw * 0.76, rh * 0.62);
    // blinds
    if (R.chance(0.5)) { x.globalAlpha = k * 0.5; x.fillStyle = '#000'; for (let b = 0; b < 6; b++) x.fillRect(i * cw + cw * 0.12, j * rh + rh * 0.18 + b * rh * 0.1, cw * 0.76, rh * 0.03); }
    x.globalAlpha = 1;
  }
  return toTex(c);
}
// colourful poster / advert
export function posterTex(seed, title, { w = 256, h = 192, font = GOTHIC } = {}) {
  // a print ad: light paper, a soft picture block (sky, sea, mountains or food colours), a bold title and lines of small text
  const R = rng(seed), [c, x] = canvas(w, h);
  const pal = R.pick([['#f4efe4', '#7aa6c8', '#e8c8a0'], ['#f6f2ea', '#e89a7a', '#f4d8b0'], ['#eef0ea', '#8ab88a', '#d8e4c0'], ['#f8f4ec', '#c8a0c0', '#f0dce4'], ['#f2eee6', '#5a7a9a', '#c8d8e4']]);
  x.fillStyle = pal[0]; x.fillRect(0, 0, w, h);
  const left = R() < 0.5, iw = w * 0.48;
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, pal[2]); g.addColorStop(1, pal[1]);
  x.fillStyle = g; x.fillRect(left ? 0 : w - iw, 0, iw, h);
  x.fillStyle = 'rgba(255,255,255,0.35)'; for (let i = 0; i < 3; i++) { x.beginPath(); x.ellipse((left ? 0 : w - iw) + R() * iw, h * R.range(0.5, 0.9), R.range(20, 50), R.range(8, 20), 0, 0, 7); x.fill(); }
  const tx = left ? iw + (w - iw) / 2 : (w - iw) / 2;
  x.fillStyle = R() < 0.5 ? '#b0201a' : '#1a2a4a';
  htext(x, title, tx, h * 0.3, (w - iw) * 0.88, h * 0.2, font, '900');
  x.fillStyle = 'rgba(40,40,50,0.55)'; for (let i = 0; i < 4; i++) x.fillRect(tx - (w - iw) * 0.38, h * (0.55 + i * 0.09), (w - iw) * R.range(0.5, 0.76), h * 0.03);
  return toTex(c);
}
// soft round glow sprite
export function glowTex() {
  const [c, x] = canvas(128, 128);
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,255,255,0.55)'); g.addColorStop(0.5, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return toTex(c, { srgb: false });
}
// vertical gradient for light shafts / steam
export function shaftTex() {
  const [c, x] = canvas(64, 256);
  const img = x.createImageData(64, 256);
  for (let j = 0; j < 256; j++) for (let i = 0; i < 64; i++) {
    const u = i / 63, v = j / 255, a = Math.pow(Math.sin(u * Math.PI), 2) * Math.pow(1 - v, 0.6) * Math.min(1, v * 6);
    const k = (j * 64 + i) * 4; img.data[k] = img.data[k + 1] = img.data[k + 2] = 255; img.data[k + 3] = a * 255;
  }
  x.putImageData(img, 0, 0);
  return toTex(c, { srgb: false });
}
export function smokeTex(seed = 9) {
  const R = rng(seed), [c, x] = canvas(128, 128);
  for (let i = 0; i < 40; i++) {
    const px = 64 + R.gauss() * 18, py = 64 + R.gauss() * 18, r = R.range(12, 30);
    const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  }
  return toTex(c, { srgb: false });
}
// torii pillar inscription (black text on vermilion)
export function toriiTextTex(seed) {
  const R = rng(seed), [c, x] = canvas(64, 512);
  x.fillStyle = '#d2401c'; x.fillRect(0, 0, 64, 512);
  x.fillStyle = '#16100c';
  const names = ['奉納', '奉納'], who = ['株式会社', '有限会社', '山田', '佐藤', '鈴木', '高橋', '田中', '伊藤', '渡辺', '中村', '小林', '加藤'];
  vtext(x, names[0], 32, 40, 140, 40, MINCHO, '900');
  vtext(x, R.pick(who) + R.pick(['商店', '一同', '工業', '家', '建設', '酒造']), 32, 170, 470, 34, MINCHO, '900');
  return toTex(c);
}

export function petalTex(colors = ['#f6c6d2', '#f9d8e0', '#f3b5c6', '#fbe6ea']) {
  const [c, x] = canvas(256, 64);
  colors.forEach((col, k) => {
    x.save(); x.translate(32 + k * 64, 32); x.fillStyle = col;
    x.beginPath(); x.moveTo(0, -22); x.bezierCurveTo(18, -16, 16, 14, 0, 24); x.bezierCurveTo(-16, 14, -18, -16, 0, -22); x.fill();
    x.fillStyle = 'rgba(0,0,0,0.0)'; x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.moveTo(-5, -24); x.lineTo(0, -15); x.lineTo(5, -24); x.fill();
    x.restore();
  });
  return toTex(c);
}

// bamboo culm: green with node rings; v repeats per node
export function culmTex(seed = 11) {
  const R = rng(seed), [c, x] = canvas(64, 256);
  const g = x.createLinearGradient(0, 0, 64, 0);
  g.addColorStop(0, '#3e5a22'); g.addColorStop(0.35, '#7d9a46'); g.addColorStop(0.55, '#93ad58'); g.addColorStop(1, '#40601f');
  x.fillStyle = g; x.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(${R() < 0.5 ? '230,240,200' : '40,60,20'},${R() * 0.08})`; x.fillRect(R() * 64, R() * 256, 1 + R() * 2, 20 + R() * 80); }
  // node ring
  x.fillStyle = 'rgba(210,215,170,0.9)'; x.fillRect(0, 244, 64, 5);
  x.fillStyle = 'rgba(50,60,25,0.8)'; x.fillRect(0, 249, 64, 4);
  x.fillStyle = 'rgba(255,255,230,0.25)'; x.fillRect(0, 230, 64, 14);
  return toTex(c, { repeat: true });
}
// brushwood fence (shibagaki): dense vertical twigs
export function brushTex(seed = 12) {
  // brushwood fence: bundled twigs, ragged top edge (alpha), two tying bands
  const R = rng(seed), [c, x] = canvas(256, 128);
  x.fillStyle = '#4a3a26'; x.fillRect(0, 22, 256, 106);
  for (let i = 0; i < 900; i++) {
    const px = R() * 256, k = R.range(0.6, 1.35), top = R.range(0, 26);
    x.strokeStyle = `rgb(${(132 * k) | 0},${(104 * k) | 0},${(70 * k) | 0})`; x.lineWidth = R.range(0.8, 2.6);
    x.beginPath(); x.moveTo(px, 128); x.lineTo(px + R.range(-7, 7), top); x.stroke();
  }
  for (let i = 0; i < 60; i++) { const px = R() * 256; x.strokeStyle = 'rgba(70,55,35,0.9)'; x.lineWidth = 1; x.beginPath(); x.moveTo(px, 30); x.lineTo(px + R.range(-14, 14), R.range(0, 14)); x.stroke(); }
  for (const y of [44, 96]) { x.fillStyle = '#2b1e12'; x.fillRect(0, y, 256, 6); x.fillStyle = 'rgba(200,170,110,0.45)'; x.fillRect(0, y, 256, 2); }
  return toTex(c, { repeat: true });
}

// train seat moquette: woven teal with a small repeating motif
export function moquetteTex(seed = 21, base = '#2c7686') {
  const R = rng(seed), [c, x] = canvas(256, 256);
  x.fillStyle = base; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) { const px = R() * 256, py = R() * 256, k = R.range(-1, 1); x.fillStyle = k > 0 ? `rgba(255,255,255,${k * 0.08})` : `rgba(0,0,0,${-k * 0.14})`; x.fillRect(px, py, R.range(1, 3), 1); }
  for (let gy = 0; gy < 8; gy++) for (let gx = 0; gx < 8; gx++) {
    const cx = gx * 32 + (gy % 2) * 16 + 16, cy = gy * 32 + 16;
    x.fillStyle = 'rgba(10,40,50,0.45)'; x.beginPath(); x.moveTo(cx, cy - 6); x.lineTo(cx + 6, cy); x.lineTo(cx, cy + 6); x.lineTo(cx - 6, cy); x.fill();
    x.fillStyle = 'rgba(200,230,230,0.25)'; x.fillRect(cx - 1, cy - 1, 2, 2);
  }
  return toTex(c, { repeat: true });
}
// speckled vinyl floor
export function vinylTex(seed = 22, base = [150, 144, 132]) {
  const R = rng(seed), [c, x] = canvas(256, 256);
  x.fillStyle = `rgb(${base})`; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) { const k = R.range(0.6, 1.3); x.fillStyle = `rgba(${(base[0] * k) | 0},${(base[1] * k) | 0},${(base[2] * k) | 0},0.7)`; x.fillRect(R() * 256, R() * 256, R.range(1, 2.5), R.range(1, 2.5)); }
  for (let i = 0; i < 40; i++) { const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); x.save(); x.translate(R() * 256, R() * 256); x.scale(R.range(20, 60), R.range(10, 30)); x.fillStyle = `rgba(80,70,60,${R.range(0.02, 0.06)})`; x.beginPath(); x.arc(0, 0, 1, 0, 7); x.fill(); x.restore(); }
  return toTex(c, { repeat: true });
}

// orange LED passenger display (scrolls via texture offset)
export function ledTex(text) {
  const [c, x] = canvas(1024, 64);
  x.fillStyle = '#050403'; x.fillRect(0, 0, 1024, 64);
  x.fillStyle = '#ff8a1a'; x.font = `bold 44px ${GOTHIC}`; x.textBaseline = 'middle';
  x.fillText(text, 10, 34);
  // dot matrix look
  x.fillStyle = 'rgba(0,0,0,0.45)'; for (let i = 0; i < 1024; i += 3) x.fillRect(i, 0, 1, 64); for (let j = 0; j < 64; j += 3) x.fillRect(0, j, 1024, 1);
  const t = toTex(c, { repeat: true }); return t;
}
// station name board (ekimeihyō)
export function stationSignTex(name, kana, roman, prev, next) {
  const [c, x] = canvas(1024, 384);
  x.fillStyle = '#f7f6f2'; x.fillRect(0, 0, 1024, 384);
  x.fillStyle = '#1c1c1c'; htext(x, name, 512, 120, 600, 150, GOTHIC, '900');
  x.fillStyle = '#333'; htext(x, kana, 512, 215, 400, 44, GOTHIC, 'bold');
  x.fillStyle = '#1b6e3c'; x.fillRect(0, 250, 1024, 54);
  x.fillStyle = '#fff'; htext(x, roman, 512, 278, 500, 38, 'sans-serif', 'bold');
  x.fillStyle = '#333'; x.font = `bold 34px ${GOTHIC}`; x.textAlign = 'left'; x.fillText('← ' + prev, 30, 345); x.textAlign = 'right'; x.fillText(next + ' →', 994, 345);
  return toTex(c);
}

// izakaya back wall: shelves with bottles, menu strips (emissive warm interior)
export function shelfTex(seed) {
  const R = rng(seed), [c, x] = canvas(512, 256);
  const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#7a5030'); g.addColorStop(1, '#3a2414');
  x.fillStyle = g; x.fillRect(0, 0, 512, 256);
  // hanging menu strips (tanzaku)
  const menu = ['焼鳥', 'つくね', 'ねぎま', '枝豆', '冷奴', 'ビール', '日本酒', '焼酎', '唐揚', 'おでん', '刺身', 'もつ煮', 'ハイボール', '梅酒'];
  for (let i = 0; i < 12; i++) { const px = 8 + i * 42; x.fillStyle = R.chance(0.2) ? '#f6e27a' : '#f4ecd8'; x.fillRect(px, 6, 34, 104); x.fillStyle = '#1a1210'; vtext(x, R.pick(menu), px + 17, 12, 82, 22, MINCHO, '900'); x.fillStyle = '#b0201a'; x.font = 'bold 14px sans-serif'; x.textAlign = 'center'; x.fillText(`${R.int(3, 9)}00`, px + 17, 102); }
  // shelves with bottles
  for (const sy of [150, 210]) {
    x.fillStyle = '#2a1a10'; x.fillRect(0, sy + 34, 512, 6);
    for (let bx = 4; bx < 508; bx += R.range(12, 22)) {
      const h = R.range(22, 36), w = R.range(8, 12), col = R.pick(['#2a6a3a', '#6a3a1a', '#e8e0c8', '#3a4a8a', '#b8902a', '#7a1a1a']);
      x.fillStyle = col; x.fillRect(bx, sy + 34 - h, w, h); x.fillRect(bx + w * 0.3, sy + 34 - h - 8, w * 0.4, 8);
      x.fillStyle = 'rgba(255,255,255,0.35)'; x.fillRect(bx + 1, sy + 34 - h + 2, 2, h - 4);
      if (R.chance(0.5)) { x.fillStyle = '#f4ecd8'; x.fillRect(bx + 1, sy + 34 - h * 0.6, w - 2, h * 0.3); }
    }
  }
  return toTex(c);
}
