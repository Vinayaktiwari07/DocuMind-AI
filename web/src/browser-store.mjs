// This module is used only by the separate login-free demo and standalone edition.
// No API, auth credentials, telemetry, external storage or server writes.
import { summary } from './engine.mjs';
let db;
async function open() {
  if (db) return db;
  return new Promise((ok, fail) => {
    const req = indexedDB.open('documind-browser-archive-v1', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('records', { keyPath: 'id' });
    req.onsuccess = () => {
      db = req.result;
      ok(db);
    };
    req.onerror = () => fail(Error('Allow browser storage to use the archive, or run the Windows app.'));
  });
}
export async function api(route, data, method = 'GET') {
  if (route === 'session') return { user: { name: 'Demo user', role: 'Admin' }, cloud: true };
  const db = await open(),
    id = route.split('/')[1]?.split('?')[0];
  return new Promise((ok, fail) => {
    const tx = db.transaction('records', method === 'GET' ? 'readonly' : 'readwrite');
    const store = tx.objectStore('records');
    let result;
    tx.oncomplete = () => ok(result);
    tx.onabort = () =>
      fail(Error('Unable to save the record. Check your browser storage or reopen this record.'));
    const req = id ? store.get(id) : store.getAll();
    req.onsuccess = () => {
      if (!id) {
        result = req.result.map(summary);
        return;
      }
      const old = req.result;
      if (method === 'GET') {
        if (!old) {
          fail(Error('This record no longer exists. Reload the page.'));
          return;
        }
        result = old;
        return;
      }
      if (method === 'DELETE') {
        if (!old || old.version !== Number(route.split('version=')[1])) {
          tx.abort();
          return;
        }
        store.delete(id);
        result = {};
        return;
      }
      if (method === 'PUT') {
        if ((old?.version || 0) !== data.version) {
          tx.abort();
          return;
        }
        const doc = { ...data, version: data.version + 1, updated: new Date().toISOString() };
        store.put(doc);
        result = summary(doc);
        return;
      }
      tx.abort();
    };
  });
}
