import { build } from 'esbuild';
import { copyFileSync as cp, readFileSync, writeFileSync, existsSync } from 'node:fs';
const target = '../static/';
for (const [base, files] of [
  ['tesseract.js/dist', ['worker.min.js', 'worker.min.js.LICENSE.txt']],
  ['tesseract.js-core', ['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js']],
  ['pdfjs-dist/build', ['pdf.min.mjs', 'pdf.worker.min.mjs']],
]) {
  for (const fn of files) cp('node_modules/' + base + '/' + fn, target + 'ocr/' + fn);
}
const licenses = [];
for (const lib of [
  'react',
  'react-dom',
  'scheduler',
  'lucide-react',
  'pdf-lib',
  'pdfjs-dist',
  'tesseract.js',
  'tesseract.js-core',
  'pako',
  '@pdf-lib/standard-fonts',
  '@pdf-lib/upng',
  'tslib',
  'wasm-feature-detect',
  'zlibjs',
  'idb-keyval',
  'regenerator-runtime',
]) {
  for (const name of ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'LICENSE.MIT', 'CopyrightNotice.txt']) {
    const file = 'node_modules/' + lib + '/' + name;
    if (existsSync(file)) {
      licenses.push(lib + '\n' + readFileSync(file, 'utf8'));
      break;
    }
  }
}
writeFileSync(target + 'licenses.txt', licenses.join('\n\n'));
await build({
  entryPoints: ['src/main.jsx'],
  bundle: true,
  external: ['/fonts/*'],
  minify: true,
  format: 'esm',
  target: 'es2022',
  outfile: target + 'client.js',
  define: { 'process.env.NODE_ENV': '"production"' },
  legalComments: 'inline',
});
