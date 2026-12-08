// Renders each soundscape offline to shots/audio_<name>.wav.  usage: node tools/audio.mjs [sec] [names...]
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path';
const req = createRequire(import.meta.url);
let pw; try { pw = req('playwright'); } catch (e) { pw = req('/opt/node-tools/node_modules/playwright'); }
const esbuild = req('esbuild');
const [sec = '60', ...names] = process.argv.slice(2);
const js = esbuild.buildSync({ entryPoints: ['tools/audiotest.js'], bundle: true, write: false, format: 'iife' }).outputFiles[0].text;
fs.mkdirSync('shots', { recursive: true });
fs.writeFileSync('shots/_audio.html', '<!doctype html><script>' + js + '</script>');
// per scene: info over time (approximating what the scene reports) and scripted events
const INFO = {
  fuji: ['(t) => ({ speed: t < 30 ? 0.8 : 0, wood: t > 30, near: { water: 0.8, rower: t > 20 && t < 40 ? 0.6 : 0 } })', []],
  sakura: ['(t) => ({ speed: 0.8, wood: t > 50, near: { water: 0.6, picnic: t > 10 && t < 30 ? 1 : 0, stall: t > 30 && t < 40 ? 1 : 0, train: t > 40 && t < 50 ? Math.sin((t - 40) / 10 * Math.PI) : 0 } })', []],
  onsen: ['(t) => ({ speed: t < 40 ? 0.6 : 0, wood: t > 15 && t < 30, near: { bath: t > 30 ? 1 : 0, inn: t < 15 ? 1 : 0 } })', []],
  torii: ['(t) => ({ speed: 1.1, near: { shrine: t > 20 && t < 35 ? 1 : 0, water: 0 } })', []],
  bamboo: ['(t) => ({ speed: 0.9 })', []],
  garden: ['(t) => ({ speed: t < 20 || t > 45 ? 0.8 : 0, near: { water: 0.6 } })', []],
  train: ['(t) => ({ speed: 0, trainSpeed: t < 25 ? 20 : t < 35 ? 20 - (t - 25) * 2 : t < 45 ? 0 : Math.min(20, (t - 45) * 1.5), trainAcc: t < 25 ? 0 : t < 35 ? -2 : t < 45 ? 0 : 1.5, crossing: t > 8 && t < 22 ? (t - 15) * 15 : null })', [{ t: 35.5, what: 'chime' }, { t: 36.5, what: 'doors' }, { t: 38, what: 'announce' }, { t: 41, what: 'melody' }, { t: 44, what: 'doors' }]],
  alley: ['(t) => ({ speed: 0.8, near: { crowd: 0.8, grill: t > 20 && t < 35 ? 1 : 0.1 } })', [{ t: 40, what: 'train' }]],
  neon: ['(t) => ({ speed: 1, rain: 1, near: { crossing: t > 20 && t < 35 ? 1 : 0, konbini: t > 5 && t < 15 ? 1 : 0, vending: t > 40 && t < 45 ? 1 : 0 } })', []],
  harbor: ['(t) => ({ speed: 0.8, near: { market: t > 10 && t < 30 ? 1 : 0, water: 0.6, boat: t > 35 && t < 50 ? 1 : 0, surf: t > 50 ? 1 : 0.2 } })', []],
  ajisai: ['(t) => ({ speed: 0.8, rain: 1, stairs: t > 50, near: { basin: t > 10 && t < 22 ? 1 : 0, hall: t > 18 && t < 30 ? 0.8 : 0, pond: t > 28 && t < 45 ? 1 : 0, top: t > 52 ? 1 : 0 } })', []],
  matsuri: ['(t) => ({ speed: t < 30 ? 0.8 : 0.2, fire: t > 30, near: { shrine: t < 8 ? 1 : 0, stalls: t > 6 && t < 18 ? 1 : 0, yagura: t > 16 && t < 30 ? 1 : 0, river: t > 30 ? 1 : 0, niagara: t > 50 ? 1 : 0 } })', [{ t: 36, what: { k: 'launch', v: 1, pan: 0.1, whistle: true } }, { t: 38.6, what: { k: 'boom', v: 1, pan: 0.1 } }, { t: 41, what: { k: 'launch', v: 1, pan: -0.3 } }, { t: 43.5, what: { k: 'salute', v: 0.9, pan: -0.3 } }, { t: 45, what: { k: 'boom', v: 1.4, pan: 0.2 } }, { t: 46, what: { k: 'crackle', v: 1, pan: 0.2 } }, { t: 48, what: { k: 'boom', v: 0.6, pan: -0.4, size: 'small' } }, { t: 48.4, what: { k: 'boom', v: 0.6, pan: 0.3, size: 'small' } }, { t: 48.9, what: { k: 'boom', v: 0.6, pan: 0, size: 'small' } }, { t: 52, what: { k: 'boom', v: 1.6, pan: 0 } }]],
};
const b = await pw.chromium.launch();
const p = await b.newPage();
p.on('pageerror', (e) => console.log('PAGEERROR', e.message)); p.on('console', (m) => console.log(m.type(), m.text()));
await p.goto('file://' + path.resolve('shots/_audio.html'));
if (names[0] === 'buf') { // node tools/audio.mjs 0 buf crowdBuffer '{"voices":10}'
  const data = await p.evaluate(([k, o]) => window.dumpBuf(k, o), [names[1], JSON.parse(names[2] || '{}')]);
  fs.writeFileSync(`shots/buf_${names[1]}.wav`, Buffer.from(data, 'base64')); await b.close(); process.exit(0);
}
for (const n of names.length ? names : Object.keys(INFO)) {
  const t0 = Date.now();
  const data = await p.evaluate(([n, s, i, e]) => window.renderScape(n, s, i, e), [n, +sec, INFO[n][0], INFO[n][1]]);
  fs.writeFileSync(`shots/audio_${n}.wav`, Buffer.from(data, 'base64'));
  console.log(n, ((Date.now() - t0) / 1000).toFixed(1) + 's');
}
await b.close();
