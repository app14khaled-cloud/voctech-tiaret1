/* nexus_db_engine.js — V29.0 FINAL_MASTER: IndexedDB v2 + Audit Log + CSV Parser + Stats */
(function(){
  'use strict';
  const DB_NAME = 'nexus_sovereign_db_v2';
  const DB_VER = 2;
  const STORE = 'records';
  const AUDIT = 'audit_log';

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
        if (!db.objectStoreNames.contains(AUDIT)) {
          db.createObjectStore(AUDIT, { keyPath: 'id', autoIncrement: true });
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

  async function logEvent(action, detail) {
    try {
      const db = await openDB();
      const tx = db.transaction(AUDIT, 'readwrite');
      tx.objectStore(AUDIT).add({ action: String(action), detail: String(detail || ''), ts: new Date().toISOString() });
    } catch {}
  }

  async function getAuditLog(limit = 50) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const r = db.transaction(AUDIT, 'readonly').objectStore(AUDIT).getAll();
      r.onsuccess = () => resolve((r.result || []).slice(-limit).reverse());
      r.onerror = () => reject(r.error);
    });
  }

  async function addRecord(rec) {
    const db = await openDB();
    const item = {
      title: String(rec.title || '').trim(),
      category: String(rec.category || 'عام').trim(),
      details: String(rec.details || '').trim(),
      normKey: normAr(rec.title || ''),
      createdAt: rec.createdAt || new Date().toISOString()
    };
    return new Promise((resolve, reject) => {
      const r = db.transaction(STORE, 'readwrite').objectStore(STORE).add(item);
      r.onsuccess = () => {
        logEvent('ADD', item.title);
        resolve({ ...item, id: r.result });
      };
      r.onerror = () => reject(r.error);
    });
  }

  async function updateRecord(id, patch) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const st = tx.objectStore(STORE);
      const gr = st.get(Number(id));
      gr.onsuccess = () => {
        const cur = gr.result;
        if (!cur) return reject(new Error('not_found'));
        const next = {
          ...cur,
          title: patch.title !== undefined ? String(patch.title).trim() : cur.title,
          category: patch.category !== undefined ? String(patch.category).trim() : cur.category,
          details: patch.details !== undefined ? String(patch.details).trim() : cur.details,
          updatedAt: new Date().toISOString()
        };
        next.normKey = normAr(next.title);
        const pr = st.put(next);
        pr.onsuccess = () => { logEvent('UPDATE', `#${id} ${next.title}`); resolve(next); };
        pr.onerror = () => reject(pr.error);
      };
      gr.onerror = () => reject(gr.error);
    });
  }

  async function getAll() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const r = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
      r.onsuccess = () => resolve(r.result || []);
      r.onerror = () => reject(r.error);
    });
  }

  async function remove(id) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const r = db.transaction(STORE, 'readwrite').objectStore(STORE).delete(Number(id));
      r.onsuccess = () => { logEvent('DELETE', `#${id}`); resolve(true); };
      r.onerror = () => reject(r.error);
    });
  }

  async function clearAll() {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const r = db.transaction(STORE, 'readwrite').objectStore(STORE).clear();
      r.onsuccess = () => { logEvent('CLEAR_ALL', 'records cleared'); resolve(true); };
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
      tx.oncomplete = () => { logEvent('IMPORT', `${count} records`); resolve(count); };
      tx.onerror = () => reject(tx.error);
    });
  }

  function parseCSV(text) {
    const lines = String(text || '').replace(/\r/g, '').split('\n').filter(l => l.trim());
    if (!lines.length) return [];
    const splitRow = line => {
      const out = []; let cur = '', inQ = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') { if (inQ && line[i+1] === '"') { cur += '"'; i++; } else inQ = !inQ; }
        else if (ch === ',' && !inQ) { out.push(cur.trim()); cur = ''; }
        else cur += ch;
      }
      out.push(cur.trim());
      return out;
    };
    const head = splitRow(lines[0]).map(h => h.toLowerCase());
    const iT = Math.max(head.indexOf('title'), 0);
    const iC = head.indexOf('category');
    const iD = head.indexOf('details');
    return lines.slice(1).map(l => {
      const cols = splitRow(l);
      return { title: cols[iT] || '', category: iC >= 0 ? (cols[iC] || 'مستورد') : 'مستورد', details: iD >= 0 ? (cols[iD] || '') : '' };
    }).filter(r => r.title);
  }

  async function importCSV(text) {
    return bulkImport(parseCSV(text));
  }

  async function getStats() {
    const rows = await getAll();
    const byCat = {};
    const normMap = new Map();
    for (const r of rows) {
      byCat[r.category || 'عام'] = (byCat[r.category || 'عام'] || 0) + 1;
      const k = r.normKey || normAr(r.title);
      if (k) normMap.set(k, (normMap.get(k) || 0) + 1);
    }
    let dupGroups = 0;
    normMap.forEach(c => { if (c > 1) dupGroups++; });
    return { total: rows.length, categories: Object.keys(byCat).length, byCat, dupGroups };
  }

  function toCSV(rows) {
    const esc = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    return ['id,title,category,details,createdAt']
      .concat(rows.map(r => [r.id, r.title, r.category, r.details, r.createdAt].map(esc).join(',')))
      .join('\n');
  }

  window.NexusDB = { normAr, addRecord, updateRecord, getAll, remove, clearAll, bulkImport, importCSV, parseCSV, getStats, getAuditLog, toCSV };
})();
