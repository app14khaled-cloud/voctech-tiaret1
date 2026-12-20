const MAX_HOURS = 40;
let records = JSON.parse(localStorage.getItem('voctech_v81_records') || 'null') || [
  { inst: 'مؤسسة تكوين خاصة 01', dept: 'تكوين حضوري', name: 'مؤطر 01', hours: 18, link: '' },
  { inst: 'مؤسسة تكوين خاصة 02', dept: 'التمهين', name: 'مؤطر 02', hours: 42, link: '' }
];

function render() {
  const q = (document.getElementById('searchInput')?.value || '').trim().toLowerCase();
  const tbody = document.getElementById('rowsBody');
  if (!tbody) return;
  const filtered = records.filter(r =>
    r.inst.toLowerCase().includes(q) || r.name.toLowerCase().includes(q) || r.dept.toLowerCase().includes(q)
  );
  tbody.innerHTML = filtered.map((r, i) => {
    const over = Number(r.hours) > MAX_HOURS;
    return `<tr>
      <td>${i + 1}</td>
      <td>${r.inst}</td>
      <td>${r.dept}</td>
      <td>${r.name}</td>
      <td>${r.hours}</td>
      <td class="${over ? 'badge-warn' : 'badge-ok'}">${over ? 'تجاوز 40 سا' : 'مطابق'}</td>
      <td>${r.link ? `<a href="${r.link}" target="_blank">رابط</a>` : '-'}</td>
    </tr>`;
  }).join('');
  document.getElementById('kpiCount').textContent = records.length;
  document.getElementById('kpiTotalHours').textContent = records.reduce((s, r) => s + Number(r.hours || 0), 0);
  document.getElementById('kpiOver').textContent = records.filter(r => Number(r.hours) > MAX_HOURS).length;
}

function addRecord() {
  const inst = document.getElementById('instInput').value.trim();
  const dept = document.getElementById('deptInput').value.trim() || 'التمهين';
  const name = document.getElementById('nameInput').value.trim();
  const hours = Number(document.getElementById('hoursInput').value || 0);
  const link = document.getElementById('linkInput').value.trim();
  if (!inst || !name) return;
  records.push({ inst, dept, name, hours, link });
  localStorage.setItem('voctech_v81_records', JSON.stringify(records));
  render();
}

function exportJson() {
  const blob = new Blob([JSON.stringify(records, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'voctech-v81-export.json';
  a.click();
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('searchInput')?.addEventListener('input', render);
  render();
});
