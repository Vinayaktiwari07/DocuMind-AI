import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rank, extract, classify, summary, decode } from './src/engine.mjs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../cloud/worker.mjs';
const read = (p) => JSON.parse(readFileSync('../static/samples/' + p + '.json'));
const samples = read('index');
test('Extract six labeled fields from a typical form', () => {
  const text =
    'Applicant name: Mira Rao\nStudent ID: 12345678\nReference: REG-2026\nDate: 19/08/2026\nDept: Design\nEmail: mira@example.org';
  assert.deepEqual(extract(text), {
    name: 'Mira Rao',
    registration: '12345678',
    reference: 'REG-2026',
    date: '19/08/2026',
    department: 'Design',
    email: 'mira@example.org',
  });
});
test('BM25 query expansion, numeric ID and no hits', () => {
  assert.equal(rank(samples, 'show me bursary')[0].id, 'sample-1');
  assert.equal(rank(samples, '12403102')[0].id, 'sample-2');
  assert.equal(rank(samples, 'xyzblarp').length, 0);
});
test('Classifier can abstain', () => {
  assert.equal(classify('').kind, 'Other');
  assert.equal(classify('certificate of participation awarded to the candidate').kind, 'Certificate');
});
test('Confidence threshold and normalized location', () => {
  let result = decode({ text: 'Hello', tsv: '5\t1\t1\t1\t1\t1\t80\t4\t8\t4\t53\tHello' }, 100, 100, 0);
  assert.equal(result.boxes[0].x, 0.8);
  assert.equal(result.confidence, 53);
});
test('Sample summaries match saved page text', () => {
  for (const doc of samples) assert.equal(summary(read(doc.id)).text, doc.text);
});
test('Hosted API isolates users and checks versions against a local SQLite and bucket adapter', async () => {
  const db = new DatabaseSync(':memory:'),
    bucket = new Map();
  db.exec(readFileSync('../cloud/drizzle/0000_archive.sql', 'utf8'));
  const env = {
    DB: {
      prepare(sql) {
        const s = db.prepare(sql);
        return {
          bind(...args) {
            return {
              all: () => ({ results: s.all(...args) }),
              first: () => s.get(...args),
              run: () => ({ meta: s.run(...args) }),
            };
          },
        };
      },
    },
    BUCKET: {
      get: (k) => bucket.get(k),
      put: (k, body) => bucket.set(k, { body }),
      delete: (k) => bucket.delete(k),
    },
  };
  const send = (name, method = 'GET', route = 'docs/sample-0', data = null) =>
    worker.fetch(
      new Request('https://test.invalid/api/' + route, {
        method,
        headers: { 'oai-authenticated-user-id': name, 'x-documind': '1' },
        body: data && JSON.stringify(data),
      }),
      env,
    );
  assert.equal((await send('')).status, 401);
  const doc = read('sample-0');
  assert.equal((await send('first', 'PUT', 'docs/sample-0', doc)).status, 200);
  assert.equal((await send('second')).status, 404);
  assert.equal((await send('first', 'PUT', 'docs/sample-0', doc)).status, 409);
  assert.equal((await (await send('first')).json()).version, 1);
  assert.equal((await send('first', 'DELETE', 'docs/sample-0?version=1')).status, 200);
  assert.equal(bucket.size, 0);
});
