const CAP_HOURS = 40;
const STORAGE_KEY = 'voctech_v90_ferrari_records';
const DEFAULT_RECORDS = [
  { inst: 'مؤسسة تكوين خاصة - الشلف', dept: 'تكوين حضوري', trainer: 'مؤطر 01', hours: 18, proof: 'https://example.local/pv-01' },
  { inst: 'مركز التمهين النموذجي', dept: 'التمهين', trainer: 'مؤطر 02', hours: 44, proof: 'https://example.local/pv-02' },
  { inst: 'خلية الرقمنة والمنصات', dept: 'الرقمنة', trainer: 'تقني سامي', hours: 36, proof: '' }
];

let records = loadRecords();

function loadRecords() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [...DEFAULT_RECORDS];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [...DEFAULT_RECORDS];
  } catch {
    return [...DEFAULT_RECORDS];
  }
}

function saveRecords() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

function addRecord(e) {
  e.preventDefault();
  const inst = document.getElementById('fInst').value.trim();
  const dept = document.getElementById('fDept').value;
  const trainer = document.getElementById('fTrainer').value.trim();
  const hours = Number(document.getElementById('fHours').value || 0);
  const proof = document.getElementById('fProof').value.trim();
  if (!inst || !trainer) return;
  records.unshift({ inst, dept, trainer, hours, proof });
  saveRecords();
  e.target.reset();
  render();
}

function removeRecord(idx) {
  records.splice(idx, 1);
  saveRecords();
  render();
}

function render() {
  const q = (document.getElementById('searchBox')?.value || '').trim().toLowerCase();
  const deptFilter = document.getElementById('deptFilter')?.value || 'ALL';
  const filtered = records.filter(r => {
    const okDept = deptFilter === 'ALL' || r.dept === deptFilter;
    const okText = !q || [r.inst, r.dept, r.trainer].some(v => String(v).toLowerCase().includes(q));
    return okDept && okText;
  });

  const tbody = document.getElementById('rowsBody');
  tbody.innerHTML = filtered.map((r, i) => {
    const over = Number(r.hours) > CAP_HOURS;
    const proofHtml = r.proof ? `<a href="${escapeAttr(r.proof)}" target="_blank" rel="noopener">عرض المحضر</a>` : '—';
    return `<tr>
      <td>${i + 1}</td>
      <td>${escapeHtml(r.inst)}</td>
      <td>${escapeHtml(r.dept)}</td>
      <td>${escapeHtml(r.trainer)}</td>
      <td>${Number(r.hours)}</td>
      <td class="${over ? 'status-warn' : 'status-ok'}">${over ? 'تجاوز 40 سا' : 'مطابق'}</td>
      <td>${proofHtml}</td>
      <td><button class="secondary" onclick="removeRecord(${i})">حذف</button></td>
    </tr>`;
  }).join('');

  const totalHours = records.reduce((acc, r) => acc + Number(r.hours || 0), 0);
  const overCount = records.filter(r => Number(r.hours) > CAP_HOURS).length;
  const avgHours = records.length ? (totalHours / records.length).toFixed(1) : '0.0';

  document.getElementById('kpiCount').textContent = records.length;
  document.getElementById('kpiHours').textContent = totalHours;
  document.getElementById('kpiOver').textContent = overCount;
  document.getElementById('kpiAvg').textContent = avgHours;
}

function exportJSON() {
  downloadFile('voctech-v90-ferrari.json', JSON.stringify(records, null, 2), 'application/json');
}

function exportCSV() {
  const header = ['المؤسسة', 'المصلحة', 'المؤطر', 'الساعات', 'الحالة', 'رابط_التبرير'];
  const lines = [header.join(',')];
  for (const r of records) {
    const status = Number(r.hours) > CAP_HOURS ? 'تجاوز 40 سا' : 'مطابق';
    lines.push([r.inst, r.dept, r.trainer, r.hours, status, r.proof || ''].map(v => `"${String(v).replace(/"/g, '""')}"`).join(','));
  }
  downloadFile('voctech-v90-ferrari.csv', '\uFEFF' + lines.join('\n'), 'text/csv;charset=utf-8');
}

function importCSV(ev) {
  const file = ev.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const lines = String(reader.result || '').split(/\r?\n/).filter(Boolean);
    const rows = lines.slice(1).map(line => {
      const cols = line.split(',').map(c => c.replace(/^"|"$/g, '').trim());
      return {
        inst: cols[0] || 'مؤسسة مستوردة',
        dept: cols[1] || 'التمهين',
        trainer: cols[2] || 'مؤطر',
        hours: Number(cols[3] || 0),
        proof: cols[5] || ''
      };
    }).filter(r => r.inst && r.trainer);
    if (rows.length) {
      records = rows;
      saveRecords();
      render();
    }
  };
  reader.readAsText(file, 'utf-8');
}

function downloadFile(name, content, type) {
  const blob = new Blob([content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}
function escapeAttr(s) { return escapeHtml(s); }

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('recordForm')?.addEventListener('submit', addRecord);
  document.getElementById('searchBox')?.addEventListener('input', render);
  document.getElementById('deptFilter')?.addEventListener('change', render);
  document.getElementById('csvInput')?.addEventListener('change', importCSV);
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
  render();
});
