/* منظومة النجوم ثلاثية الأبعاد — سجل الكواكب والأقمار V18.4 (Zero-Trust) */
window.SOLAR_REGISTRY_VERSION = '18.4.0';
window.SOLAR_CONFIG = {
  ownerEmailHint: '',
  shortDomain: '24.khaled.dz',
  firebaseProjectId: 'voctech-tiaret',
  blackHoleSeconds: 120,
  maxFailedAttempts: 3,
  privacyMode: 'STRICT_ZERO_LEAK',
  defenseShieldVersion: '18.4.0',
  cspCoverage: '8/8'
};
window.SOLAR_BODIES = [
  {
    id: 'sun',
    nameAr: 'الشمس — النواة السيادية V18.4',
    file: 'sun_core.html?v=18.4',
    ownerOnly: true,
    delegable: false,
    lockMode: 'TRIPLE_AND',
    color: '#ffae33',
    glow: '#ff5e00',
    radius: 40,
    orbit: 0,
    speed: 0,
    angle: 0,
    moons: [],
    voiceAliases: ['الشمس', 'شمس', 'النواة', 'نواة']
  },
  {
    id: 'gamma',
    nameAr: 'كوكب غاما الماسي V18.4 Γ',
    file: 'planet_gamma.html?v=18.4',
    ownerOnly: false,
    delegable: true,
    lockMode: 'FLEX_OR',
    color: '#2dd4bf',
    glow: '#0d9488',
    radius: 22,
    orbit: 150,
    speed: 0.0042,
    angle: 0.7,
    moons: [{ id: 'gamma_ai', nameAr: 'قمر Γ-1', file: 'gamma_moon_ai.html?v=18.4' }],
    voiceAliases: ['غاما', 'كوكب غاما', 'جاما', 'قمة']
  },
  {
    id: 'beta',
    nameAr: 'كوكب بيطا الدفاعي V18.4 β',
    file: 'planet_beta.html?v=18.4',
    ownerOnly: false,
    delegable: true,
    lockMode: 'FLEX_OR',
    color: '#a78bfa',
    glow: '#7c3aed',
    radius: 20,
    orbit: 195,
    speed: 0.0034,
    angle: 4.9,
    moons: [{ id: 'beta_fortress', nameAr: 'قمر β-1 القلعة', file: 'planet_beta.html?v=18.4' }],
    voiceAliases: ['بيطا', 'كوكب بيطا', 'بيتا', 'بؤبؤ', 'القلعة']
  },
  {
    id: 'shield',
    nameAr: 'كوكب الدرع V18.4',
    file: 'planet_shield.html?v=18.4',
    ownerOnly: true,
    delegable: false,
    lockMode: 'OWNER_OR',
    color: '#60a5fa',
    glow: '#2563eb',
    radius: 19,
    orbit: 238,
    speed: 0.0029,
    angle: 3.1,
    moons: [{ id: 'shield_sentinel', nameAr: 'قمر D-1 الحارس', file: 'star_ledger.html?v=18.4' }],
    voiceAliases: ['الدرع', 'درع', 'كوكب الدرع', 'الحماية', 'حماية']
  },
  {
    id: 'delta',
    nameAr: 'كوكب دالتا Δ (تحليل التطبيقات)',
    file: 'planet_delta.html?v=18.4',
    ownerOnly: false,
    delegable: true,
    lockMode: 'OPEN_LOCAL',
    color: '#f59e0b',
    glow: '#d97706',
    radius: 21,
    orbit: 278,
    speed: 0.0024,
    angle: 1.9,
    moons: [{ id: 'delta_algo', nameAr: 'قمر Δ-1 الخوارزميات', file: 'planet_delta.html?v=18.4' }],
    voiceAliases: ['دالتا', 'دلتا', 'كوكب دالتا', 'كوكب دلتا', 'خوارزميات', 'تحليل التطبيقات']
  }
];
