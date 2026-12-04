// Records clips frame by frame (deterministic time steps, software WebGL) into shots/video/<clip>/f00000.jpg
// usage: node tools/video.mjs '[{"name":"a","scene":0,"t0":60,"dur":6}]' [fps=24] [w=1280] [h=720]
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs';
const req = createRequire(import.meta.url);
let pw; try { pw = req('playwright'); } catch (e) { pw = req('/opt/node-tools/node_modules/playwright'); }
const [clipsJson, fps = '24', w = '1280', h = '720'] = process.argv.slice(2);
const clips = JSON.parse(clipsJson);
const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-vsync'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } });
p.on('pageerror', (e) => console.log('PAGEERROR', e.message));
for (const c of clips) {
  const dir = `shots/video/${c.name}`; fs.mkdirSync(dir, { recursive: true });
  await p.goto('file://' + path.resolve(process.env.DIST || 'dist/index.html') + `?autostart&freeze&ui=0&noadapt&nofs&q=2&scene=${c.scene + 1}&seed=${c.seed ?? 1234}`);
  await p.waitForFunction(() => window.__stats && window.__stats.frame > 1, null, { timeout: 300000 });
  const n = Math.round(c.dur * +fps), t0 = Date.now();
  for (let i = 0; i < n; i++) {
    const file = `${dir}/f${String(i).padStart(5, '0')}.jpg`;
    if (fs.existsSync(file)) continue;
    const t = c.t0 + i / +fps;
    await p.evaluate((o) => window.__set(o), { scene: c.scene, t, utime: t });
    const f0 = await p.evaluate(() => window.__stats.frame);
    await p.waitForFunction((f) => window.__stats.frame > f + 1, f0, { timeout: 300000 });
    const data = await p.evaluate(() => new Promise((res) => { window.__shot = null; window.__wantShot = true; const k = () => window.__shot ? res(window.__shot) : requestAnimationFrame(k); k(); }));
    fs.writeFileSync(file.replace('.jpg', '.png'), Buffer.from(data.split(',')[1], 'base64'));
    fs.renameSync(file.replace('.jpg', '.png'), file); // png bytes, ffmpeg sniffs the format
    if (i % 24 === 0) console.log(c.name, i, '/', n, ((Date.now() - t0) / 1000 / (i + 1)).toFixed(2) + ' s/frame');
  }
}
await b.close();
