// Build both the portable HTML and a static, browser-only public demo.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, cpSync, readdirSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const dir = resolve(process.argv[2] || '../demo-build');
const stat = '../static/';
const b64 = (f) => readFileSync(stat + f).toString('base64');
const inline = (f) =>
  'data:' +
  (f.endsWith('.jpg')
    ? 'image/jpeg'
    : f.endsWith('.ttf')
      ? 'font/ttf'
      : f.endsWith('.svg')
        ? 'image/svg+xml'
        : f.endsWith('.pdf')
          ? 'application/pdf'
          : f.endsWith('.txt')
            ? 'text/plain'
            : f.endsWith('.json')
              ? 'application/json'
              : 'application/octet-stream') +
  ';base64,' +
  b64(f);
const text = (f) => readFileSync(f, 'utf8');
const files = {};
for (const f of readdirSync(stat + 'samples')) files['/samples/' + f] = inline('samples/' + f);
files['/results.json'] = inline('results.json');
files['/licenses.txt'] =
  'data:text/plain;base64,' +
  Buffer.from(
    [
      'licenses.txt',
      'ocr/NOTICE.txt',
      'ocr/LICENSE.txt',
      'fonts/OFL.txt',
      'ocr/worker.min.js.LICENSE.txt',
    ]
      .map((f) => text(stat + f))
      .join('\n'),
  ).toString('base64');
files['/mark.svg'] = inline('mark.svg');
mkdirSync(dir, { recursive: true });
function transform(path, offline) {
  let src = text(path);
  if (path.endsWith('main.jsx')) {
    src =
      src.slice(0, src.indexOf('async function api(')) +
      "import {api} from './browser-store.mjs';\n" +
      src.slice(src.indexOf('function Logo('));
    src = src
      .replaceAll('Private workspace', 'Browser demo')
      .replaceAll('to your private workspace', 'in this browser only')
      .replaceAll(
        'Saved scans and metadata go to this private account.',
        'This no-login demo stores saved records in this browser profile. Avoid personal documents on shared devices. Remove your records or clear site data when done.',
      )
      .replaceAll(
        'Your university records at a glance.',
        'Demo records stay in this browser. Use fictional data only.',
      )
      .replaceAll('Includes fictional university samples', 'Fictional samples · browser storage');
    if (offline)
      src = src
        .replaceAll('fetch(', 'localFetch(')
        .replace('src="/mark.svg"', 'src={assets["/mark.svg"]}')
        .replace('src={p.image}', 'src={assets[p.image]||p.image}')
        .replace(
          'href="/licenses.txt"',
          'download="DocuMind-licences.txt" href={assets["/licenses.txt"]}',
        );
  }
  if (path.endsWith('files.mjs') && offline) {
    src = src
      .replace("import('/ocr/pdf.min.mjs')", "import(assetURL('pdf'))")
      .replace("path + 'pdf.worker.min.mjs'", "assetURL('pdfworker')")
      .replace("createWorker('eng', 1", "createWorker([{code:'eng',data:unpack(payload.eng)}], 1")
      .replace("workerPath: path + 'worker.min.js'", "workerPath: assetURL('worker')")
      .replace('corePath: path,', '')
      .replace('langPath: path.slice(0, -1),', '')
      .replace('fetch(p.image)', 'localFetch(p.image)');
    if (src.includes("createWorker('eng'")) throw Error('OCR transform failed');
  }
  return src;
}
for (const offline of [false, true]) {
  const result = await build({
    entryPoints: ['src/main.jsx'],
    bundle: true,
    minify: true,
    write: false,
    external: ['/fonts/*'],
    format: 'esm',
    target: 'es2022',
    outfile: 'demo.js',
    define: { 'process.env.NODE_ENV': '"production"' },
    legalComments: 'inline',
    plugins: [
      {
        name: 'portable',
        setup(b) {
          b.onLoad({ filter: /(main\.jsx|files\.mjs)$/ }, ({ path }) => ({
            contents: transform(path, offline),
            loader: 'jsx',
          }));
        },
      },
    ],
  });
  let code = result.outputFiles.find((x) => x.path.endsWith('.js')).text;
  let css = result.outputFiles.find((x) => x.path.endsWith('.css')).text;
  let html = text(stat + 'index.html').replace('Records workspace', 'Browser demo');
  if (!offline) {
    cpSync(stat, dir, { recursive: true });
    writeFileSync(dir + '/client.js', code);
    writeFileSync(dir + '/client.css', css);
    writeFileSync(dir + '/index.html', html);
  } else {
    // Worker 6 expects the language code on initialization, but the bytes on load.
    const normalizeLanguage =
      "self.addEventListener('message', e=>{if(e.data.action==='initialize')e.data.payload.langs='eng'});\n";
    const worker = Buffer.from(
      normalizeLanguage +
        text(stat + 'ocr/tesseract-core-lstm.wasm.js') +
        '\n;\n' +
        text(stat + 'ocr/worker.min.js'),
    ).toString('base64');
    const payload = {
      worker,
      eng: b64('ocr/eng.traineddata'),
      pdf: b64('ocr/pdf.min.mjs'),
      pdfworker: b64('ocr/pdf.worker.min.mjs'),
    };
    const boot =
      'const assets=' +
      JSON.stringify(files) +
      ',payload=' +
      JSON.stringify(payload) +
      ';\n' +
      'const localFetch=(path)=>fetch(assets[path]||path),unpack=s=>Uint8Array.from(atob(s),v=>v.charCodeAt(0)), urls={};\n' +
      "const assetURL=k=>urls[k]||(urls[k]=URL.createObjectURL(new Blob([unpack(payload[k])],{type:'application/javascript'})));\n";
    css = css.replace(/\/fonts\/[A-Za-z0-9_]+\.ttf/g, (p) => inline(p.slice(1)));
    html = html
      .replace('<link rel="stylesheet" href="/client.css">', () => '<style>' + css + '</style>')
      .replace('/mark.svg', inline('mark.svg'))
      .replace(
        '<script type="module" src="/client.js"></script>',
        () => '<script type="module">' + boot + code.replace(/<\/script/gi, '<\\/script') + '</script>',
      );
    writeFileSync('../DocuMind-Offline.html', html);
  }
}
