/* nexus_db_engine.js — محرك قاعدة البيانات الحقيقي داخل المتصفح (IndexedDB) */
(function(){
  'use strict';
  const DB_NAME = 'nexus_sovereign_db_v1';
  const DB_VER = 1;
  const STORE = 'records';

  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const st = db.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
          st.createIndex('category', 'category', { unique: false });
          st.createIndex('normKey', 'normKey', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  function normAr(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/[\u064B-\u065F\u0670]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/\s+/g, ' ')
      .trim();
  }

  async function addRecord(rec) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const item = {
        title: String(rec.title || '').trim(),
        category: String(rec.category || 'عام').trim(),
        details: String(rec.details || '').trim(),
        normKey: normAr(rec.title || ''),
        createdAt: new Date().toISOString()
      };
      const r = tx.objectStore(STORE).add(item);
      r.onsuccess = () => resolve({ ...item, id: r.result });
      r.onerror = () => reject(r.error);
    });
  }

  async function getAll() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const r = tx.objectStore(STORE).getAll();
      r.onsuccess = () => resolve(r.result || []);
      r.onerror = () => reject(r.error);
    });
  }

  async function remove(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const r = tx.objectStore(STORE).delete(Number(id));
      r.onsuccess = () => resolve(true);
      r.onerror = () => reject(r.error);
    });
  }

  async function clearAll() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const r = tx.objectStore(STORE).clear();
      r.onsuccess = () => resolve(true);
      r.onerror = () => reject(r.error);
    });
  }

  async function bulkImport(rows) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const st = tx.objectStore(STORE);
      let count = 0;
      for (const rec of rows) {
        if (!rec || !rec.title) continue;
        st.add({
          title: String(rec.title).trim(),
          category: String(rec.category || 'مستورد').trim(),
          details: String(rec.details || '').trim(),
          normKey: normAr(rec.title),
          createdAt: rec.createdAt || new Date().toISOString()
        });
        count++;
      }
      tx.oncomplete = () => resolve(count);
      tx.onerror = () => reject(tx.error);
    });
  }

  function toCSV(rows) {
    const esc = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    return ['id,title,category,details,createdAt']
      .concat(rows.map(r => [r.id, r.title, r.category, r.details, r.createdAt].map(esc).join(',')))
      .join('\n');
  }

  window.NexusDB = { normAr, addRecord, getAll, remove, clearAll, bulkImport, toCSV };
})();
