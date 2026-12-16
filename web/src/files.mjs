import { createWorker } from 'tesseract.js';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { classify, extract, decode, deskew } from './engine.mjs';
const create = (width, height) => Object.assign(document.createElement('canvas'), { width, height });
const path = location.origin + '/ocr/';
export async function scan(file, progress, enhance = true) {
  if (!file || !/\.(jpe?g|png|webp|pdf)$/i.test(file.name))
    throw Error('Choose a JPG, PNG, WebP or PDF file.');
  if (file.size > 16 * 1024 * 1024) throw Error('Choose a file smaller than 16 MB.');
  let pdf = null,
    image = null,
    worker = null,
    amount = 1,
    pageNum = 1;
  progress('Preparing scan', 0);
  try {
    if (/\.pdf$/i.test(file.name)) {
      const reader = await import('/ocr/pdf.min.mjs');
      reader.GlobalWorkerOptions.workerSrc = path + 'pdf.worker.min.mjs';
      pdf = await reader.getDocument({
        data: await file.arrayBuffer(),
        isEvalSupported: false,
        useSystemFonts: true,
      }).promise;
      if (pdf.numPages > 8) throw Error('Split longer PDFs into groups of up to eight pages.');
      amount = pdf.numPages;
    } else {
      image = await createImageBitmap(file);
      if (image.width * image.height > 48e6) throw Error('Please resize this photo below 48 megapixels.');
    }
    worker = await createWorker('eng', 1, {
      workerPath: path + 'worker.min.js',
      corePath: path,
      langPath: path.slice(0, -1),
      gzip: false,
      cacheMethod: 'none',
      workerBlobURL: false,
      logger: (m) => {
        if (m.status === 'recognizing text')
          progress(
            'Reading page ' + pageNum + ' of ' + amount,
            Math.round(((pageNum - 1 + m.progress) * 100) / amount),
          );
      },
    });
    await worker.setParameters({ tessedit_pageseg_mode: '6' });
    const pages = [];
    for (; pageNum <= amount; pageNum++) {
      const sheet = pdf ? await pdf.getPage(pageNum) : null;
      const { width, height } = sheet ? sheet.getViewport({ scale: 1 }) : image;
      const factor = Math.min(
        sheet ? 3.2 : Math.max(1, 1480 / Math.max(width, height)),
        2050 / Math.max(width, height),
      );
      const c = create(Math.ceil(width * factor), Math.ceil(height * factor)),
        ctx = c.getContext('2d');
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, c.width, c.height);
      if (sheet)
        await sheet.render({ canvasContext: ctx, viewport: sheet.getViewport({ scale: factor }) })
          .promise;
      else ctx.drawImage(image, 0, 0, c.width, c.height);
      const { canvas, angle } = enhance ? deskew(c, create) : { canvas: c, angle: 0 };
      const { data } = await worker.recognize(canvas, {}, { text: true, tsv: true });
      const p = decode(data, canvas.width, canvas.height, angle);
      p.image = canvas.toDataURL('image/jpeg', 0.84);
      pages.push(p);
    }
    const text = pages.map((p) => p.text).join('\n'),
      prediction = classify(text);
    if (!text.trim()) throw Error('No printed text detected. Try a brighter, upright scan.');
    const title = file.name
      .replace(/\.[^.]+$/, '')
      .replace(/[_-]+/g, ' ')
      .trim()
      .slice(0, 180);
    return {
      title: title || 'Untitled record',
      id: crypto.randomUUID(),
      kind: prediction.kind,
      filename: file.name,
      pages,
      fields: extract(text),
      state: 'review',
      version: 0,
      prediction,
    };
  } finally {
    if (worker) await worker.terminate();
    if (pdf) await pdf.destroy();
    if (image) image.close();
  }
}
export function download(data, name, type) {
  const url = URL.createObjectURL(new Blob([data], { type })),
    a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function csv(docs) {
  const escape = (v) => {
    const s = String(v ?? '');
    return '"' + (/^\s*[=+\-@]/.test(s) ? "'" : '') + s.replaceAll('"', '""') + '"';
  };
  const rows = [
    [
      'Title',
      'Type',
      'State',
      'Pages',
      'OCR confidence',
      'Reference',
      'Date',
      'Name',
      'Registration',
      'Department',
      'Email',
    ],
    ...docs.map((d) => [
      d.title,
      d.kind,
      d.state,
      d.count,
      d.confidence,
      ...['reference', 'date', 'name', 'registration', 'department', 'email'].map((k) => d.fields[k]),
    ]),
  ];
  download(
    '\ufeff' + rows.map((r) => r.map(escape).join(',')).join('\r\n'),
    'DocuMind-archive.csv',
    'text/csv',
  );
}
// Pair each scan with a visible searchable transcript. Human edits never alter the scan.
export async function pdfExport(doc) {
  const pdf = await PDFDocument.create(),
    font = await pdf.embedFont(StandardFonts.Helvetica),
    bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const safe = (s) => s.replace(/[^\x20-\x7e\xa0-\xff]/g, '?');
  pdf.setTitle(doc.title);
  for (const [i, p] of doc.pages.entries()) {
    const image = await pdf.embedJpg(await (await fetch(p.image)).arrayBuffer());
    const scale = Math.min(595 / image.width, 842 / image.height),
      w = image.width * scale,
      h = image.height * scale;
    pdf.addPage([595, 842]).drawImage(image, { x: (595 - w) / 2, y: (842 - h) / 2, width: w, height: h });
    let page, y;
    function next() {
      page = pdf.addPage([595, 842]);
      page.drawText('DOCUMIND     /     TRANSCRIPT     /     SCAN ' + (i + 1), {
        x: 44,
        y: 790,
        size: 10,
        font: bold,
        color: rgb(0.03, 0.36, 0.28),
      });
      y = 759;
    }
    function line(s, weight = font, size = 11) {
      if (y < 48) next();
      page.drawText(safe(s), { x: 44, y, size, font: weight, color: rgb(0.09, 0.16, 0.18) });
      y -= size + 5;
    }
    next();
    line(doc.title.slice(0, 47), bold, 15);
    line(
      doc.kind +
        '    /    ' +
        doc.state.toUpperCase() +
        '    /    ' +
        (doc.fields.reference || 'No reference').slice(0, 33),
    );
    y -= 14;
    for (let row of p.text.split('\n')) {
      row = safe(row);
      while (row.length) {
        let k = Math.min(row.length, 120);
        while (k > 1 && font.widthOfTextAtSize(row.slice(0, k), 11) > 505) k--;
        if (k < row.length && row.lastIndexOf(' ', k) > 0) k = row.lastIndexOf(' ', k);
        line(row.slice(0, k));
        row = row.slice(k).trimStart();
      }
      y -= 4;
    }
  }
  download(await pdf.save(), doc.title + '.pdf', 'application/pdf');
}
