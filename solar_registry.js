/* منظومة النجوم ثلاثية الأبعاد — سجل الكواكب V10.9 (Zero-Trust) */
window.SOLAR_REGISTRY_VERSION = '10.9.0';
window.SOLAR_CONFIG = {
  ownerEmailHint: '',
  shortDomain: '24.khaled.dz',
  firebaseProjectId: 'voctech-tiaret',
  blackHoleSeconds: 120,
  maxFailedAttempts: 3,
  privacyMode: 'STRICT_ZERO_LEAK'
};
window.SOLAR_BODIES = [
  {
    id: 'sun',
    nameAr: 'الشمس — النواة السيادية',
    file: 'sun_core.html',
    ownerOnly: true,
    delegable: false,
    lockMode: 'TRIPLE_AND', // WebAuthn + Private Password + TOTP
    color: '#ffae33',
    glow: '#ff5e00',
    radius: 40,
    orbit: 0,
    speed: 0,
    angle: 0,
    voiceAliases: ['الشمس', 'شمس', 'النواة', 'نواة']
  },
  {
    id: 'gamma',
    nameAr: 'كوكب غاما الماسي V10.9 Γ',
    file: 'planet_gamma.html',
    ownerOnly: false,
    delegable: true,
    lockMode: 'FLEX_OR', // WebAuthn OR TOTP OR Limited Guest Key (read-only)
    color: '#2dd4bf',
    glow: '#0d9488',
    radius: 22,
    orbit: 150,
    speed: 0.0042,
    angle: 0.7,
    voiceAliases: ['غاما', 'كوكب غاما', 'جاما', 'قمة']
  },
  {
    id: 'beta',
    nameAr: 'كوكب بيطا β',
    file: 'planet_beta.html?v=10.9',
    ownerOnly: false,
    delegable: true,
    lockMode: 'FLEX_OR',
    color: '#a78bfa',
    glow: '#7c3aed',
    radius: 20,
    orbit: 195,
    speed: 0.0034,
    angle: 4.9,
    voiceAliases: ['بيطا', 'كوكب بيطا', 'بيتا', 'بؤبؤ']
  },
  {
    id: 'shield',
    nameAr: 'كوكب الدرع',
    file: 'planet_shield.html',
    ownerOnly: true,
    delegable: false,
    lockMode: 'OWNER_OR', // Owner-only: WebAuthn OR TOTP
    color: '#60a5fa',
    glow: '#2563eb',
    radius: 19,
    orbit: 235,
    speed: 0.0029,
    angle: 3.1,
    voiceAliases: ['الدرع', 'درع', 'كوكب الدرع', 'الحماية', 'حماية']
  }
];
