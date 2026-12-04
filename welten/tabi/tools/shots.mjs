// Screenshots in headless Chromium (software WebGL).
// usage: node tools/shots.mjs outPrefix 'JSON array of {scene, t, name}' [w h] [query]
import { createRequire } from 'module';
import path from 'path'; import fs from 'fs';
const req = createRequire(import.meta.url);
let pw; try { pw = req('playwright'); } catch (e) { pw = req('/opt/node-tools/node_modules/playwright'); }
const [prefix, statesJson = '[{}]', w = '960', h = '540', query = ''] = process.argv.slice(2);
const states = JSON.parse(statesJson);
const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-vsync'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } });
const logs = [];
p.on('console', (m) => { const t = m.text(); if (!/GPU stall|Automatic fallback|swiftshader/i.test(t)) logs.push(m.type() + ': ' + t.slice(0, 500)); });
p.on('pageerror', (e) => logs.push('PAGEERROR: ' + e.message));
const s0 = states[0].scene ?? 0;
await p.goto('file://' + path.resolve(process.env.DIST || 'dist/index.html') + `?autostart&freeze&ui=0&noadapt&nofs&scene=${s0 + 1}&t=${states[0].t ?? 0}&seed=${process.env.SEED || 1234}&${query}`);
await p.waitForFunction(() => window.__stats && window.__stats.frame > 1, null, { timeout: 300000 });
for (let i = 0; i < states.length; i++) {
  const st = states[i];
  const t0 = Date.now();
  await p.evaluate((o) => { window.__showRefl = o.showRefl; window.__set(o); }, st);
  const f0 = await p.evaluate(() => window.__stats.frame);
  await p.waitForFunction((f) => window.__stats.frame > f + 2, f0, { timeout: 300000 });
  await p.evaluate(() => { window.__shot = null; window.__wantShot = true; });
  await p.waitForFunction(() => window.__shot, null, { timeout: 300000 });
  const data = await p.evaluate(() => window.__shot);
  const name = `${prefix}${st.name ?? `${st.scene ?? 0}_${st.t ?? 0}`}.png`;
  fs.writeFileSync(name, Buffer.from(data.split(',')[1], 'base64'));
  console.log(name, ((Date.now() - t0) / 1000).toFixed(1) + 's');
}
console.log([...new Set(logs)].slice(0, 25).join('\n'));
await b.close();
