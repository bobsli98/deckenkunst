import esbuild from 'esbuild'; import fs from 'fs';
const minify = !process.argv.includes('--dev');
const m = await esbuild.build({ entryPoints: ['src/main.js'], bundle: true, write: false, format: 'iife', minify, target: 'es2020', legalComments: 'none' });
const js = m.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = fs.readFileSync('src/index.html', 'utf8').replace('/*__BUNDLE__*/', () => js);
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/index.html', html);
if (!process.argv.includes('--dev')) fs.copyFileSync('dist/index.html', 'tabi.html');
console.log('built', (html.length / 1024).toFixed(0) + ' KB');
