// Camera clearance check: for each scene, how close does the camera get to any surface along its flight?
// usage: [DIST=…] [S0=first N=end] [STEP=0.5] [TH=0.35] node tools/clip.mjs  → prints runs of frames closer than TH (m)
import { createRequire } from 'module';
import path from 'path';
const req = createRequire(import.meta.url);
let pw; try { pw = req('playwright'); } catch (e) { pw = req('/opt/node-tools/node_modules/playwright'); }
const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 320, height: 180 } });
await p.goto('file://' + path.resolve(process.env.DIST || 'dist/index.html') + `?autostart&freeze&ui=0&noadapt&nofs&scene=1&seed=${process.env.SEED || 1234}`);
await p.waitForFunction(() => window.__stats && window.__stats.frame > 1, null, { timeout: 300000 });
const N = +(process.env.N || 12), S0 = +(process.env.S0 || 0), step = +(process.env.STEP || 0.5), thresh = +(process.env.TH || 0.35), all = !!process.env.ALL;
for (let sc = S0; sc < N; sc++) {
  const t0 = Date.now();
  const res = await p.evaluate((o) => window.__probe(o), { scene: sc, step, thresh, all });
  const bad = res.filter((r) => r.min < thresh);
  const runs = []; for (const r of bad) { const l = runs[runs.length - 1]; if (l && r.t - l.t1 <= step * 2.01) { l.t1 = r.t; if (r.min < l.r.min) l.r = r; } else runs.push({ t0: r.t, t1: r.t, r }); }
  const overall = Math.min(...res.map((r) => r.min));
  console.log(`scene ${sc}: ${res.length} samples, nearest ${overall.toFixed(2)} m, ${runs.length} close runs (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  for (const u of runs) console.log(`  t ${u.t0}–${u.t1}  min ${u.r.min} m  close px ${u.r.close}  cam ${u.r.cam}  hit ${JSON.stringify(u.r.hit || null)}`);
}
await b.close();
