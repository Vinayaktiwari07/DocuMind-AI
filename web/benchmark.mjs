import { readFileSync, writeFileSync } from 'node:fs';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { createWorker } from 'tesseract.js';
import { deskew, decode, extract, classify, summary, rank } from './src/engine.mjs';
const read = (p) => JSON.parse(readFileSync(p)),
  save = (p, d) => writeFileSync(p, JSON.stringify(d, null, 2));
const norm = (s) => s.toLowerCase().replace(/\s+/g, ' ').trim();
function dist(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      let old = row[j];
      row[j] = Math.min(diag + (a[i - 1] === b[j - 1] ? 0 : 1), row[j - 1] + 1, old + 1);
      diag = old;
    }
  }
  return row[b.length];
}
const worker = await createWorker('eng', 1, {
  langPath: '../static/ocr',
  gzip: false,
  cacheMethod: 'none',
});
await worker.setParameters({ tessedit_pageseg_mode: '6' });
const log = [],
  demos = [],
  queries = [];
const examples = read('../examples/expected.json');
async function ocr(c, angle) {
  const { data } = await worker.recognize(c.toBuffer('image/png'), {}, { text: true, tsv: true });
  return decode(data, c.width, c.height, angle);
}
try {
  for (const [mode, rows] of [
    ['samples', examples.slice(0, 8)],
    ['inputs', read('../evaluation/inputs/truth.json')],
  ]) {
    for (const [i, row] of rows.entries()) {
      const demo = mode === 'samples';
      const im = await loadImage((demo ? '../examples/' : '../evaluation/inputs/') + row.file);
      const c = createCanvas(im.width, im.height);
      c.getContext('2d').drawImage(im, 0, 0);
      const raw = demo ? null : await ocr(c, 0);
      const start = performance.now(),
        prep = deskew(c, createCanvas),
        page = await ocr(prep.canvas, prep.angle);
      const fields = extract(page.text),
        pred = classify(page.text);
      const ms = Math.round(performance.now() - start);
      if (demo) {
        const id = 'sample-' + i;
        writeFileSync('../static/samples/' + id + '.jpg', prep.canvas.toBuffer('image/jpeg', 0.84));
        page.image = '/samples/' + id + '.jpg';
        const doc = {
          id,
          title: row.title,
          fields,
          kind: pred.kind,
          prediction: pred,
          pages: [page],
          version: 0,
          updated: new Date(Date.UTC(2026, 10, 28 - i, 10)).toISOString(),
          state: [1, 4, 7].includes(i) ? 'review' : 'verified',
          sample: true,
          filename: row.file,
        };
        save('../static/samples/' + id + '.json', doc);
        demos.push(summary(doc));
      } else {
        const t = norm(row.text),
          p = norm(page.text),
          r = norm(raw.text);
        const hits = Object.entries(row.fields).filter(([k, v]) => norm(v) === norm(fields[k])).length;
        log.push({
          file: row.file,
          quality: row.quality,
          angle: row.angle,
          detected: prep.angle,
          ms,
          truth: row.kind,
          kind: pred.kind,
          chars: t.length,
          words: t.split(' ').length,
          rawErrors: dist(t, r),
          errors: dist(t, p),
          wordErrors: dist(t.split(' '), p.split(' ')),
          fields: Object.keys(row.fields).length,
          found: Object.values(fields).filter(Boolean).length,
          hits,
          text: page.text,
          extracted: fields,
        });
      }
      console.log(row.file, row.angle, prep.angle, pred.kind, page.confidence, ms);
    }
    if (mode === 'samples') save('../static/samples/index.json', demos);
  }
} finally {
  await worker.terminate();
}
for (const [q, i] of [
  ['show the exam timetable', 0],
  ['bursary', 1],
  ['training certificate', 2],
  ['book membership', 3],
  ['research offer', 4],
  ['elective enrolment', 5],
  ['robotics', 6],
  ['accommodation', 7],
  ['NU-2601', 1],
  ['12403102', 2],
  ['library form', 3],
  ['fellowship', 4],
  ['registration circular', 5],
  ['automation workshop', 6],
  ['north housing', 7],
  ['exams', 0],
]) {
  const run = (b) => rank(demos, q, b).findIndex((d) => d.id === 'sample-' + i) + 1;
  queries.push({ query: q, target: i, plain: run(false), expanded: run(true) });
}
const sum = (k) => log.reduce((s, r) => s + r[k], 0),
  pct = (n, d) => +((100 * n) / d).toFixed(2);
const stats = {
  pages: log.length,
  rawCER: pct(sum('rawErrors'), sum('chars')),
  cer: pct(sum('errors'), sum('chars')),
  wer: pct(sum('wordErrors'), sum('words')),
  fieldRecall: pct(sum('hits'), sum('fields')),
  fieldPrecision: pct(sum('hits'), sum('found')),
  hits: sum('hits'),
  expected: sum('fields'),
  found: sum('found'),
  accuracy: pct(log.filter((a) => a.kind === a.truth).length, log.length),
  meanMs: Math.round(sum('ms') / log.length),
  search: queries.filter((a) => a.expanded === 1).length,
  plain: queries.filter((a) => a.plain === 1).length,
  queries: queries.length,
};
save('../evaluation/results.json', { stats, log, queries });
save('../static/results.json', stats);
console.log(stats);
