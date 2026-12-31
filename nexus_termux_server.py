#!/usr/bin/env python3
# nexus_termux_server.py — V29.0 FINAL_MASTER (Python stdlib + SQLite3 full CRUD & backup)
import json, os, re, sqlite3, sys, secrets
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlparse, parse_qs

DB_PATH = os.environ.get('NEXUS_DB', 'nexus_local.db')
PORT = int(os.environ.get('NEXUS_PORT', '8787'))
API_TOKEN = os.environ.get('NEXUS_TOKEN', '')

def norm_ar(s: str) -> str:
    s = (s or '').lower()
    s = re.sub(r'[\u064B-\u065F\u0670]', '', s)
    s = re.sub(r'[أإآٱ]', 'ا', s).replace('ة', 'ه').replace('ى', 'ي')
    return re.sub(r'\s+', ' ', s).strip()

def init_db(path=DB_PATH):
    con = sqlite3.connect(path)
    con.execute('''CREATE TABLE IF NOT EXISTS records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        category TEXT DEFAULT 'عام',
        details TEXT DEFAULT '',
        norm_key TEXT NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )''')
    con.execute('CREATE INDEX IF NOT EXISTS idx_norm ON records(norm_key)')
    con.commit()
    con.close()

def selftest():
    test_db = '/tmp/nexus_v29_selftest.db'
    if os.path.exists(test_db): os.remove(test_db)
    init_db(test_db)
    con = sqlite3.connect(test_db)
    ids = []
    for t in ['تكوين الإعلام الآلي', 'تكوين الاعلام الالي', 'الأمن السيبراني']:
        cur = con.execute('INSERT INTO records(title,category,details,norm_key) VALUES(?,?,?,?)', (t, 'اختبار', '', norm_ar(t)))
        ids.append(cur.lastrowid)
    con.commit()
    dups = con.execute('SELECT norm_key, COUNT(*) c FROM records GROUP BY norm_key HAVING c > 1').fetchall()
    assert len(dups) == 1 and dups[0][1] == 2, f'dup failed: {dups}'
    found = con.execute('SELECT id FROM records WHERE norm_key LIKE ?', (f'%{norm_ar("الاعلام")}%',)).fetchall()
    assert len(found) == 2, f'search failed: {found}'
    con.execute('DELETE FROM records WHERE id = ?', (ids[-1],))
    con.commit()
    cnt = con.execute('SELECT COUNT(*) FROM records').fetchone()[0]
    assert cnt == 2, f'delete failed: {cnt}'
    con.close()
    os.remove(test_db)
    print('SELFTEST: PASS (SQLite3 CRUD + Arabic norm + search + duplicates + delete)')

class Handler(BaseHTTPRequestHandler):
    def _send(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Access-Control-Allow-Origin', self.headers.get('Origin') or 'null')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, X-Nexus-Token')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.end_headers()
        self.wfile.write(body)

    def _auth(self):
        if not API_TOKEN:
            return True
        return secrets.compare_digest(self.headers.get('X-Nexus-Token', ''), API_TOKEN)

    def do_OPTIONS(self):
        self._send(200, {'ok': True})

    def do_GET(self):
        p = urlparse(self.path)
        if p.path == '/api/health':
            return self._send(200, {'ok': True, 'version': 'V29.0', 'engine': 'nexus_termux_sqlite3', 'auth_required': bool(API_TOKEN)})
        if not self._auth():
            return self._send(401, {'ok': False, 'error': 'unauthorized'})
        con = sqlite3.connect(DB_PATH)
        con.row_factory = sqlite3.Row
        if p.path == '/api/records':
            rows = [dict(r) for r in con.execute('SELECT * FROM records ORDER BY id DESC LIMIT 1000').fetchall()]
            con.close()
            return self._send(200, {'ok': True, 'count': len(rows), 'records': rows})
        if p.path == '/api/backup':
            rows = [dict(r) for r in con.execute('SELECT * FROM records ORDER BY id ASC').fetchall()]
            con.close()
            return self._send(200, {'ok': True, 'version': 'V29.0', 'count': len(rows), 'records': rows})
        if p.path == '/api/duplicates':
            dups = [dict(r) for r in con.execute('SELECT norm_key, COUNT(*) AS count FROM records GROUP BY norm_key HAVING count > 1 ORDER BY count DESC').fetchall()]
            con.close()
            return self._send(200, {'ok': True, 'duplicates': dups})
        if p.path == '/api/search':
            q = norm_ar(parse_qs(p.query).get('q', [''])[0])
            rows = [dict(r) for r in con.execute('SELECT * FROM records WHERE norm_key LIKE ? LIMIT 200', (f'%{q}%',)).fetchall()]
            con.close()
            return self._send(200, {'ok': True, 'query': q, 'results': rows})
        con.close()
        self._send(404, {'ok': False, 'error': 'not_found'})

    def do_POST(self):
        if not self._auth():
            return self._send(401, {'ok': False, 'error': 'unauthorized'})
        p = urlparse(self.path)
        ln = int(self.headers.get('Content-Length', '0'))
        data = json.loads(self.rfile.read(ln).decode('utf-8') or '{}')
        con = sqlite3.connect(DB_PATH)
        if p.path == '/api/records':
            title = str(data.get('title', '')).strip()
            if not title:
                con.close()
                return self._send(400, {'ok': False, 'error': 'title_required'})
            cur = con.execute('INSERT INTO records(title,category,details,norm_key) VALUES(?,?,?,?)',
                              (title, str(data.get('category', 'عام')), str(data.get('details', '')), norm_ar(title)))
            con.commit()
            rid = cur.lastrowid
            con.close()
            return self._send(201, {'ok': True, 'id': rid})
        if p.path == '/api/import':
            rows = data.get('records', [])
            n = 0
            for r in rows:
                t = str(r.get('title', '')).strip()
                if not t: continue
                con.execute('INSERT INTO records(title,category,details,norm_key) VALUES(?,?,?,?)',
                            (t, str(r.get('category', 'مستورد')), str(r.get('details', '')), norm_ar(t)))
                n += 1
            con.commit()
            con.close()
            return self._send(200, {'ok': True, 'imported': n})
        con.close()
        self._send(404, {'ok': False, 'error': 'not_found'})

    def do_DELETE(self):
        if not self._auth():
            return self._send(401, {'ok': False, 'error': 'unauthorized'})
        m = re.match(r'^/api/records/(\d+)$', urlparse(self.path).path)
        if not m:
            return self._send(404, {'ok': False, 'error': 'not_found'})
        rid = int(m.group(1))
        con = sqlite3.connect(DB_PATH)
        cur = con.execute('DELETE FROM records WHERE id = ?', (rid,))
        con.commit()
        deleted = cur.rowcount
        con.close()
        self._send(200, {'ok': True, 'deleted': deleted})

if __name__ == '__main__':
    if '--selftest' in sys.argv:
        selftest()
        sys.exit(0)
    init_db()
    print(f'Nexus Termux SQLite Server V29.0 running on http://127.0.0.1:{PORT}')
    HTTPServer(('127.0.0.1', PORT), Handler).serve_forever()
