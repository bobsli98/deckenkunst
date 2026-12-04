import esbuild from 'esbuild'; import fs from 'fs';
const m = await esbuild.build({ entryPoints: ['tools/lineup/main.js'], bundle: true, write: false, format: 'iife', target: 'es2020' });
fs.writeFileSync('dist/lineup.html', `<!DOCTYPE html><html><body style="margin:0;overflow:hidden"><script>${m.outputFiles[0].text}</script></body></html>`);
