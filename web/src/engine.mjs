// Shared by the browser, benchmark and tests. No network model calls.
import model from '../../model/classifier.json' with { type: 'json' };
export const kinds = [...model.labels, 'Other'];
export const labels = {
  name: 'Student name',
  registration: 'Registration no.',
  date: 'Document date',
  reference: 'Reference',
  department: 'Department',
  email: 'Email address',
};

export function classify(text) {
  const counts = new Map();
  for (const word of text.toLowerCase().match(/[a-z]{2,}/g) || [])
    counts.set(word, (counts.get(word) || 0) + 1);
  let x = model.terms.map((t, i) => (counts.has(t) ? (1 + Math.log(counts.get(t))) * model.idf[i] : 0));
  const norm = Math.hypot(...x) || 1;
  x = x.map((v) => v / norm);
  const z = model.weights.map((w, i) => w.reduce((a, b, j) => a + b * x[j], model.bias[i]));
  const p = z.map((v) => Math.exp(v - Math.max(...z))),
    s = p.reduce((a, b) => a + b),
    k = z.indexOf(Math.max(...z));
  const keywords = model.terms
    .map((t, j) => [t, x[j] * model.weights[k][j]])
    .filter((a) => a[1] > 0.05)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map((a) => a[0]);
  return {
    kind: p[k] / s < 0.37 ? 'Other' : model.labels[k],
    score: Math.round((100 * p[k]) / s),
    keywords,
  };
}
export function extract(text) {
  const field = (re) => (text.match(re)?.[1] || '').trim().slice(0, 130);
  return {
    name: field(
      /^[ \t]*(?:(?:applicant|student|candidate)(?:'s)?[ \t]+)?name(?: of (?:the )?student)?[ \t]*[:–-][ \t]*([^\n|]+)/im,
    ),
    registration: field(
      /(?:registration|regd?\.?|enrol{1,2}ment|roll|student)\s*(?:no\.?|number|id|#)?\s*[:–-]\s*([a-z0-9][a-z0-9/-]{3,})/i,
    ),
    reference: field(
      /(?:reference|ref\.?|file)\s*(?:no\.?|number|id|#)?\s*[:–-]\s*([a-z0-9][a-z0-9/.-]{2,})/i,
    ),
    date: field(
      /(?:date\s*[:–-]?\s*|^|\b)(\d{1,4}[/.-]\d{1,2}[/.-]\d{1,4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})/im,
    ),
    department: field(/(?:department|dept\.?|school)[ \t]*[:–-][ \t]*([^\n|]+)/i),
    email: field(/([\w.%+-]+@[\w.-]+\.[a-z]{2,})/i),
  };
}
const synonyms = [
  'scholarship grant stipend bursary',
  'examination exams exam test',
  'accommodation hostel housing dormitory',
  'enrolment enrollment registration signup',
  'internship training',
  'schedule timetable',
  'recruitment placement hiring job jobs',
  'bus transport shuttle',
  'library books',
  'certificate certificates certification',
  'applications application petition',
  'notices notice announcement circular',
  'letters letter',
  'forms form',
  'tuition fee fees',
  'laboratory lab',
  'residence hostel',
].map((s) => s.split(' '));
const words = (s) => s.toLowerCase().match(/[a-z0-9]+/g) || [];
const stop = new Set(
  words(
    'search find show list fetch give me get the all any for about a an and on of to from my in by with related records record documents document files file please where is what are has containing whose student students regarding',
  ),
);
export function rank(docs, q, expand = true) {
  let terms = [...new Set(words(q).filter((t) => !stop.has(t)))];
  if (!terms.length) return docs;
  // Weighted BM25 with a discount for controlled vocabulary expansion.
  const corpus = docs.map((d) => {
    const tf = new Map();
    let len = 0;
    for (const [s, w] of [
      [d.title, 4],
      [d.kind, 2],
      [Object.values(d.fields).join(' '), 3],
      [d.text, 1],
    ]) {
      for (const t of words(s)) {
        tf.set(t, (tf.get(t) || 0) + w);
        len++;
      }
    }
    return { d, tf, len, score: 0 };
  });
  const n = docs.length,
    avg = corpus.reduce((s, a) => s + a.len, 0) / n || 1;
  for (const term of terms) {
    const family = expand ? synonyms.filter((a) => a.includes(term)).flat() : [];
    let vals = corpus.map(({ tf }) => {
      let best = tf.get(term) || 0;
      for (const t of family) best = Math.max(best, (tf.get(t) || 0) * 0.46);
      if (!best && term.length >= 4 && !/\d/.test(term))
        for (const [t, w] of tf) if (t.startsWith(term)) best = Math.max(best, w * 0.6);
      return best;
    });
    let df = vals.filter(Boolean).length,
      idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
    corpus.forEach((c, i) => {
      c.score += (idf * vals[i] * 2.2) / (vals[i] + 1.2 * (0.25 + (0.75 * c.len) / avg));
    });
  }
  return corpus
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((c) => c.d);
}
export function deskew(canvas, create) {
  const w = canvas.width,
    h = canvas.height;
  const ratio = Math.min(1, 640 / Math.max(w, h)),
    W = Math.round(w * ratio),
    H = Math.round(h * ratio);
  const small = create(W, H),
    sc = small.getContext('2d');
  sc.drawImage(canvas, 0, 0, W, H);
  const pixel = sc.getImageData(0, 0, W, H).data,
    xs = [],
    ys = [];
  // Sample edges, ignoring outer borders and flat shadows.
  for (let y = 5; y < H - 5; y++)
    for (let x = 5; x < W - 5; x++) {
      const i = (y * W + x) * 4;
      if (
        pixel[i + 1] + 37 < Math.max(pixel[i + 1 + W * 12], pixel[i + 1 - W * 12]) &&
        pixel[i + 1] < 180
      ) {
        xs.push(x);
        ys.push(y);
      }
    }
  let best = 0,
    angle = 0,
    base = 0;
  const hist = new Uint32Array(H + 240);
  function test(a) {
    hist.fill(0);
    const slope = Math.tan((a * Math.PI) / 180);
    for (let j = 0; j < xs.length; j++) hist[Math.round(ys[j] + xs[j] * slope) + 120]++;
    let s = 0;
    for (const v of hist) s += v * v;
    if (!a) base = s;
    if (s > best) {
      angle = a;
      best = s;
    }
  }
  if (xs.length > 60 && xs.length < 60000) {
    for (let a = -7; a <= 7; a += 0.5) test(a);
    const center = angle;
    for (let i = -4; i <= 4; i++) test(center + i / 10);
  }
  if (best < base * 1.035 || Math.abs(angle) < 0.25) angle = 0;
  const rad = (angle * Math.PI) / 180;
  const width = Math.ceil(w * Math.cos(rad) + h * Math.abs(Math.sin(rad))),
    height = Math.ceil(h * Math.cos(rad) + w * Math.abs(Math.sin(rad)));
  const out = create(width, height),
    ctx = out.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate(rad);
  ctx.drawImage(canvas, -w / 2, -h / 2);
  ctx.restore();
  const img = ctx.getImageData(0, 0, width, height),
    d = img.data;
  // Estimate local paper intensity at 32 px spacing, then normalize each neighbourhood.
  const stride = 32,
    nx = Math.ceil(width / stride),
    bg = new Uint8Array(nx * Math.ceil(height / stride));
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = 4 * (y * width + x),
        v = (77 * d[i] + 150 * d[i + 1] + 29 * d[i + 2]) >> 8;
      const j = (y >> 5) * nx + (x >> 5);
      d[i] = v;
      if (v > bg[j]) bg[j] = v;
    }
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = 4 * (y * width + x),
        j = (y >> 5) * nx + (x >> 5);
      const v = (d[i] * 255) / Math.max(100, bg[j]);
      d[i] = d[i + 1] = d[i + 2] = Math.max(0, Math.min(255, (v - 120) * 1.28 + 124));
    }
  ctx.putImageData(img, 0, 0);
  return { canvas: out, angle: +angle.toFixed(1) };
}
export function decode(data, width, height, angle) {
  const boxes = [];
  let total = 0,
    n = 0;
  for (const line of data.tsv.split('\n')) {
    const cols = line.split('\t');
    if (cols[0] !== '5' || !cols[11]?.trim()) continue;
    const [x, y, w, h, c] = cols.slice(6, 11).map(Number);
    if (c < 0) continue;
    total += c;
    n++;
    if (c < 80 && boxes.length < 90)
      boxes.push({
        word: cols[11],
        x: x / width,
        y: y / height,
        w: w / width,
        h: h / height,
        confidence: Math.round(c),
      });
  }
  return { text: data.text.trim(), confidence: n ? Math.round(total / n) : 0, boxes, angle };
}
export function summary(doc) {
  const { pages, ...meta } = doc;
  return {
    ...meta,
    text: pages.map((p) => p.text).join('\n'),
    count: pages.length,
    confidence: Math.round(pages.reduce((v, p) => v + p.confidence, 0) / pages.length),
  };
}
