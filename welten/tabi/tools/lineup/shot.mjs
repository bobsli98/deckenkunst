// node tools/lineup/shot.mjs out.png 'query' [w h]
import { createRequire } from 'module'; import path from 'path';
const req = createRequire(import.meta.url); let pw; try { pw = req('playwright'); } catch (e) { pw = req('/opt/node-tools/node_modules/playwright'); }
const [out, q = '', w = '1600', h = '700'] = process.argv.slice(2);
const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } }); const errs = [];
p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await p.goto('file://' + path.resolve('dist/lineup.html') + '?' + q);
await p.waitForFunction(() => window.__done || document.title === 'x', null, { timeout: 60000 }).catch(() => {});
await p.screenshot({ path: out }); if (errs.length) console.log(errs.join('\n')); await b.close();
