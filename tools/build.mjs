import { build, context } from 'esbuild'; import { cpSync, mkdirSync, rmSync, watch } from 'node:fs';
const dev = process.argv.includes('--dev'), opt = { entryPoints: ['src/main.ts'], bundle: true, format: 'esm', target: 'es2022', minify: !dev, sourcemap: dev, legalComments: 'eof', outfile: 'dist/app.js' };
rmSync('dist', { recursive: true, force: true }); mkdirSync('dist'); const copy = () => { cpSync('index.html', 'dist/index.html'); cpSync('assets', 'dist/assets', { recursive: true }); }; copy();
if (dev) { const c = await context(opt); await c.watch(); watch('index.html', copy); const s = await c.serve({ servedir: 'dist', port: 5173 }); console.log(`http://localhost:${s.port} で動いています。止めるときは Ctrl+C`); } else await build(opt);
