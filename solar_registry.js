/* =====================================================================
   سجل المنظومة الشمسية المستقل — solar_registry.js
   كل جِرم مستقل تماماً في: الملف، التصميم، الخوارزمية، الحماية، التخزين.
   لتطوير غاما مثلاً: استبدل ملف planet_gamma.html وحده دون مس الشمس أو الدرع.
   ===================================================================== */
window.SOLAR_REGISTRY = [
  {
    id: 'sun',
    name: 'الشمس — القيادة',
    shortLabel: '☀ الشمس (القيادة والأمن)',
    file: './sun_core.html',
    version: '1.0',
    storagePrefix: 'sun_',
    r: 44, orbit: 0, speed: 0, ang: 0, tilt: 0,
    c1: '#fff7ed', c2: '#f59e0b', c3: '#7c2d12',
    sym: '☀', ring: false, cls: 'sun',
    orbitColor: 'rgba(251,191,36,0.35)'
  },
  {
    id: 'gamma',
    name: 'كوكب غاما Γ',
    shortLabel: '🪐 كوكب غاما Γ (التكوين)',
    file: './planet_gamma.html',
    version: '2.0',
    storagePrefix: 'g_',
    r: 22, orbit: 175, speed: 0.0055, ang: 0.6, tilt: 0.14,
    c1: '#bae6fd', c2: '#0284c7', c3: '#082f49',
    sym: 'Γ', ring: true, cls: 'gam',
    orbitColor: 'rgba(56,189,248,0.34)'
  },
  {
    id: 'shield',
    name: 'كوكب الدرع',
    shortLabel: '🛡️ كوكب الدرع (الخزنة)',
    file: './planet_shield.html',
    version: '1.0',
    storagePrefix: 'shield_',
    r: 18, orbit: 265, speed: 0.0036, ang: 3.1, tilt: -0.18,
    c1: '#a7f3d0', c2: '#059669', c3: '#022c22',
    sym: '🛡', ring: false, cls: 'shd',
    orbitColor: 'rgba(52,211,153,0.30)'
  }
];
