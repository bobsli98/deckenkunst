import esbuild from 'esbuild'; import fs from 'fs';
const minify = !process.argv.includes('--dev');
const m = await esbuild.build({ entryPoints: ['src/main.js'], bundle: true, write: false, format: 'iife', minify, target: 'es2020', legalComments: 'none' });
const js = m.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = fs.readFileSync('src/index.html', 'utf8').replace('/*__BUNDLE__*/', () => js);
const out = process.env.OUT || 'dist'; // OUT=dist2 builds a second copy without touching dist/ or tabi.html
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(out + '/index.html', html);
if (!process.env.OUT && !process.argv.includes('--dev')) fs.copyFileSync('dist/index.html', 'tabi.html');
console.log('built', (html.length / 1024).toFixed(0) + ' KB');
