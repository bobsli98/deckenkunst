// Draw calls / triangles / memory per scene at several times (software WebGL; counts, not fps).
// usage: [DIST=…] [S0=first N=end] node tools/perf.mjs [times...]
import { createRequire } from 'module';
import path from 'path';
const req = createRequire(import.meta.url);
let pw; try { pw = req('playwright'); } catch (e) { pw = req('/opt/node-tools/node_modules/playwright'); }
const times = process.argv.slice(2).map(Number); if (!times.length) times.push(20, 100, 180, 260, 295);
const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 640, height: 360 } });
await p.goto('file://' + path.resolve(process.env.DIST || 'dist/index.html') + `?autostart&freeze&ui=0&noadapt&nofs&scene=1&seed=1234`);
await p.waitForFunction(() => window.__stats && window.__stats.frame > 1, null, { timeout: 300000 });
const N = +(process.env.N || 12), S0 = +(process.env.S0 || 0);
for (let sc = S0; sc < N; sc++) for (const t of times) {
  await p.evaluate((o) => window.__set(o), { scene: sc, t });
  const f0 = await p.evaluate(() => window.__stats.frame);
  await p.waitForFunction((f) => window.__stats.frame > f + 2, f0, { timeout: 300000 });
  const s = await p.evaluate(() => ({ ...window.__stats }));
  console.log(`scene ${sc} t ${String(t).padStart(3)}  calls ${String(s.calls).padStart(4)}  tris ${(s.tris / 1e6).toFixed(2)}M  geos ${s.geos}  texs ${s.texs}`);
}
await b.close();
