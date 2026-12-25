window.SOLAR_REGISTRY = [
  {
    id: 'sun',
    name: 'الشمس — القيادة',
    shortLabel: '☀ الشمس (مركز القيادة)',
    file: './sun_core.html',
    shieldFile: './sun_core.html',
    shieldLabel: 'درع DEFCON + لورنز',
    version: '4.0',
    storagePrefix: 'sun_',
    r: 46, orbit: 0, speed: 0, ang: 0, tilt: 0,
    c1: '#fffbeb', c2: '#f59e0b', c3: '#7c2d12',
    sym: '☀', ring: false, cls: 'sun',
    orbitColor: 'rgba(251,191,36,0.35)'
  },
  {
    id: 'gamma',
    name: 'كوكب غاما Γ',
    shortLabel: '🌍 غاما Γ (الدرع + التكوين)',
    file: './planet_gamma.html',
    shieldFile: './gamma_shield.html',
    shieldLabel: 'درع الغلاف الجوي (3 طبقات)',
    version: '3.0',
    storagePrefix: 'g_',
    r: 23, orbit: 175, speed: 0.0052, ang: 0.7, tilt: 0.14,
    c1: '#7dd3fc', c2: '#0284c7', c3: '#062c44',
    sym: 'Γ', ring: true, hasMoon: true, earthLike: true, cls: 'gam',
    orbitColor: 'rgba(56,189,248,0.36)'
  },
  {
    id: 'shield',
    name: 'كوكب الدرع',
    shortLabel: '🛡️ كوكب الدرع (الخزنة)',
    file: './planet_shield.html',
    shieldFile: './planet_shield.html',
    shieldLabel: 'AES-256-GCM + فاحص الروابط',
    version: '1.0',
    storagePrefix: 'shield_',
    r: 18, orbit: 268, speed: 0.0034, ang: 3.1, tilt: -0.18,
    c1: '#a7f3d0', c2: '#059669', c3: '#022c22',
    sym: '🛡', ring: false, hasMoon: false, cls: 'shd',
    orbitColor: 'rgba(52,211,153,0.32)'
  }
];
