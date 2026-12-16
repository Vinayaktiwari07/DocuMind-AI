// Sites supplies authentication. Every query is scoped to the authenticated owner.
const json = (body, status = 200) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const fail = (detail, status = 400) => json({ detail }, status);
export default {
  async fetch(req, env) {
    const url = new URL(req.url),
      path = url.pathname;
    if (!path.startsWith('/api/')) return env.ASSETS.fetch(req);
    const owner = req.headers.get('oai-authenticated-user-id');
    if (!owner) return fail('Open the private site while signed in.', 401);
    if (req.method !== 'GET' && req.headers.get('x-documind') !== '1')
      return fail('Missing client header.', 403);
    if (path === '/api/session')
      return json({ user: { name: 'Workspace owner', role: 'Admin' }, cloud: true });
    const db = env.DB,
      bucket = env.BUCKET;
    if (path === '/api/docs' && req.method === 'GET') {
      const rows = await db.prepare('SELECT metadata FROM records WHERE owner=?').bind(owner).all();
      return json(rows.results.map((r) => JSON.parse(r.metadata)));
    }
    const id = path.match(/^\/api\/docs\/(sample-[0-7]|[a-f0-9-]{36})$/)?.[1];
    if (!id) return fail('Not found.', 404);
    const old = await db
      .prepare('SELECT version,blobkey FROM records WHERE owner=? AND id=?')
      .bind(owner, id)
      .first();
    const conflict = () => fail('The record changed. Reopen it before saving.', 409);
    if (req.method === 'GET') {
      const file = old && (await bucket.get(old.blobkey));
      return file
        ? new Response(file.body, {
            headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
          })
        : fail('Record not found.', 404);
    }
    if (req.method === 'DELETE') {
      if (!old || +url.searchParams.get('version') !== old.version) return conflict();
      const del = await db
        .prepare('DELETE FROM records WHERE owner=? AND id=? AND version=?')
        .bind(owner, id, old.version)
        .run();
      if (!del.meta.changes) return conflict();
      await bucket.delete(old.blobkey);
      return json({});
    }
    if (req.method !== 'PUT') return fail('Method not allowed.', 405);
    if (+req.headers.get('content-length') > 16777216) return fail('Record exceeds 16 MB.', 413);
    const doc = await req.json();
    if (
      doc.id !== id ||
      !doc.title?.trim() ||
      !Array.isArray(doc.pages) ||
      !doc.pages.length ||
      doc.pages.length > 8 ||
      !doc.pages.every(
        (p) =>
          typeof p.text === 'string' &&
          p.text.length <= 50000 &&
          (p.image.startsWith('data:image/jpeg;base64,') || p.image === '/samples/' + id + '.jpg'),
      ) ||
      !['review', 'verified'].includes(doc.state)
    )
      return fail('Check the record details.');
    if ((old?.version || 0) !== doc.version) return conflict();
    doc.version++;
    doc.updated = new Date().toISOString();
    doc.by = 'Workspace owner';
    doc.sample = id.startsWith('sample-');
    const { pages, ...summary } = doc;
    summary.text = pages.map((p) => p.text).join('\n');
    summary.count = pages.length;
    summary.confidence = Math.round(pages.reduce((s, p) => s + p.confidence, 0) / pages.length);
    const key = 'records/' + crypto.randomUUID() + '.json';
    const data = JSON.stringify(doc);
    if (data.length > 16777216) return fail('Record exceeds 16 MB.', 413);
    await bucket.put(key, data);
    try {
      const sql = old
        ? db
            .prepare(
              'UPDATE records SET version=?,blobkey=?,metadata=? WHERE owner=? AND id=? AND version=?',
            )
            .bind(doc.version, key, JSON.stringify(summary), owner, id, old.version)
        : db
            .prepare('INSERT OR IGNORE INTO records(owner,id,version,blobkey,metadata) VALUES(?,?,?,?,?)')
            .bind(owner, id, 1, key, JSON.stringify(summary));
      const result = await sql.run();
      if (!result.meta.changes) {
        await bucket.delete(key);
        return conflict();
      }
    } catch (e) {
      await bucket.delete(key);
      throw e;
    }
    if (old) await bucket.delete(old.blobkey);
    return json(summary);
  },
};
