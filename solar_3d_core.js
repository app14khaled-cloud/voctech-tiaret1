/* Star System 3D — Shared Core Engine V17.0-GENESIS (NASA/JPL-Inspired Patterns)
 * - CCSDS 133.0-B-2 6-byte primary packet header builder
 * - FDIR (Fault Detection, Isolation, and Recovery) state evaluator
 * - JPL/NASA "Power of Ten" safety-critical review checklist
 * - Shared utilities: escHtml, calcEntropy, sha256Hex
 * - Lightweight 3D orbital & hex-shield canvas engine (mobile-friendly, zero external deps)
 */
(function (global) {
  'use strict';

  function escHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function calcEntropy(bytes) {
    if (!bytes || !bytes.length) return 0;
    const freq = new Uint32Array(256);
    const step = bytes.length > 4000000 ? Math.ceil(bytes.length / 4000000) : 1;
    let total = 0;
    for (let i = 0; i < bytes.length; i += step) { freq[bytes[i]]++; total++; }
    let e = 0;
    for (let i = 0; i < 256; i++) {
      if (freq[i]) { const p = freq[i] / total; e -= p * Math.log2(p); }
    }
    return e;
  }

  async function sha256Hex(input) {
    const data = input instanceof Uint8Array
      ? input
      : new TextEncoder().encode(String(input ?? ''));
    const buf = await global.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf)).map(function (b) {
      return b.toString(16).padStart(2, '0');
    }).join('');
  }

  /**
   * Build a real 6-byte CCSDS Space Packet Primary Header (CCSDS 133.0-B-2).
   * Returns hex string + decoded fields for telemetry inspection.
   */
  function buildCCSDSHeader(apid, seqCount, payloadLen, isCommand) {
    const ver = 0; // 3 bits: 000 = CCSDS v1
    const type = isCommand ? 1 : 0; // 1 bit: 0 = TM, 1 = TC
    const secHdr = 0; // 1 bit
    const safeApid = (apid >>> 0) & 0x07FF; // 11 bits
    const seqFlags = 0x3; // 11 = unsegmented packet
    const safeSeq = (seqCount >>> 0) & 0x3FFF; // 14 bits
    const dataLenField = Math.max(0, (payloadLen | 0) - 1) & 0xFFFF;

    const w0 = (ver << 13) | (type << 12) | (secHdr << 11) | safeApid;
    const w1 = (seqFlags << 14) | safeSeq;
    const w2 = dataLenField;
    const bytes = [
      (w0 >>> 8) & 0xFF, w0 & 0xFF,
      (w1 >>> 8) & 0xFF, w1 & 0xFF,
      (w2 >>> 8) & 0xFF, w2 & 0xFF
    ];
    return {
      standard: 'CCSDS 133.0-B-2',
      hex: bytes.map(function (b) { return b.toString(16).padStart(2, '0').toUpperCase(); }).join(' '),
      bytes: bytes,
      fields: { version: ver, type: type ? 'TC' : 'TM', apid: safeApid, seqCount: safeSeq, dataLenField: dataLenField }
    };
  }

  /**
   * Spacecraft-style FDIR (Fault Detection, Isolation, and Recovery) evaluator.
   */

  /**
   * Real CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF) used in CCSDS telemetry integrity checks.
   */
  function crc16Ccitt(bytes) {
    let crc = 0xFFFF;
    const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
    for (let i = 0; i < arr.length; i++) {
      crc ^= (arr[i] << 8);
      for (let b = 0; b < 8; b++) {
        crc = (crc & 0x8000) ? (((crc << 1) ^ 0x1021) & 0xFFFF) : ((crc << 1) & 0xFFFF);
      }
    }
    return crc & 0xFFFF;
  }

  function buildCCSDSFrame(apid, seqCount, payloadBytes, isCommand) {
    const p = payloadBytes instanceof Uint8Array ? payloadBytes : new TextEncoder().encode(String(payloadBytes ?? ''));
    const hdr = buildCCSDSHeader(apid, seqCount, p.length + 2, isCommand);
    const frameNoCrc = new Uint8Array(hdr.bytes.length + p.length);
    frameNoCrc.set(hdr.bytes, 0);
    frameNoCrc.set(p, hdr.bytes.length);
    const crc = crc16Ccitt(frameNoCrc);
    const fullFrame = new Uint8Array(frameNoCrc.length + 2);
    fullFrame.set(frameNoCrc, 0);
    fullFrame[frameNoCrc.length] = (crc >> 8) & 0xFF;
    fullFrame[frameNoCrc.length + 1] = crc & 0xFF;
    return {
      standard: 'CCSDS 133.0-B-2 + CRC-16/CCITT-FALSE',
      headerHex: hdr.hex,
      hex: hdr.hex,
      crc: crc,
      crcHex: crc.toString(16).padStart(4, '0').toUpperCase(),
      bytes: fullFrame,
      totalBytes: fullFrame.length,
      fields: hdr.fields
    };
  }

  function evaluateFDIR(nodes) {
    const list = Array.isArray(nodes) ? nodes : [];
    if (!list.length) {
      return { mode: 'NOMINAL', healthAvg: 100, faulted: [], action: 'لا توجد عقد مسجّلة للمراقبة.' };
    }
    const faulted = list.filter(function (n) { return (n.health ?? 100) < 60; });
    const critical = list.filter(function (n) { return (n.health ?? 100) < 35; });
    const avg = Math.round(list.reduce(function (s, n) { return s + (n.health ?? 100); }, 0) / list.length);
    if (critical.length > 0) {
      return {
        mode: 'SAFE_MODE',
        healthAvg: avg,
        faulted: faulted.map(function (n) { return n.name; }),
        action: 'عزل العقد الحرجة فوراً وتفعيل الاستعادة من النسخة الاحتياطية.'
      };
    }
    if (faulted.length > 0) {
      return {
        mode: 'CAUTION',
        healthAvg: avg,
        faulted: faulted.map(function (n) { return n.name; }),
        action: 'توجيه المراقبة إلى العقد المتأثرة وتجهيز خطة استعادة تلقائية.'
      };
    }
    return {
      mode: 'NOMINAL',
      healthAvg: avg,
      faulted: [],
      action: 'جميع الأنظمة الفرعية ضمن النطاق التشغيلي الاسمي.'
    };
  }

  const NASA_POWER_OF_10 = [
    'تجنب تدفق التحكم المعقد (لا goto أو عودية غير محدودة).',
    'تحديد حد أعلى ثابت لكل حلقة تكرار.',
    'تجنب تخصيص الذاكرة الديناميكي غير المقيّد بعد الإقلاع.',
    'إبقاء كل دالة قصيرة ومركّزة على وظيفة واحدة.',
    'زيادة التحققات والـ Assertions داخل المسارات الحرجة.',
    'حصر نطاق المتغيرات في أضيق مدى ممكن.',
    'التحقق الصارم من القيم المُرجَعة ومعاملات الدوال.',
    'تقليل استخدام الماكرو والشفرة غير الواضحة.',
    'حصر التعامل بالمؤشرات والمراجع غير المباشرة.',
    'التشغيل بأقصى تحذيرات المترجم والفحص الثابت (0 أخطاء).'
  ];

  /**
   * Lightweight 3D orbital / hexagonal shield canvas widget (zero dependencies).
   */
  function mountOrbital3D(canvasEl, opts) {
    if (!canvasEl || !canvasEl.getContext) return null;
    const cfg = Object.assign({
      coreColor: '#fbbf24',
      ringColor: '#38bdf8',
      accentColor: '#34d399',
      hexShield: false,
      label: 'CORE 3D',
      nodes: [
        { name: 'SYS-1', health: 100 },
        { name: 'SYS-2', health: 100 },
        { name: 'SYS-3', health: 100 },
        { name: 'SYS-4', health: 100 }
      ]
    }, opts || {});

    const ctx = canvasEl.getContext('2d');
    let angle = 0;
    let rafId = 0;

    function resize() {
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      const w = Math.max(260, canvasEl.clientWidth || 560);
      const h = Math.max(190, canvasEl.clientHeight || 220);
      canvasEl.width = w * dpr;
      canvasEl.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w: w, h: h };
    }

    function hexPath(cx, cy, r, rot) {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = rot + (Math.PI / 3) * i;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
    }

    function draw() {
      const size = resize();
      const cx = size.w / 2;
      const cy = size.h / 2;
      const baseR = Math.min(size.w, size.h) * 0.19;
      angle += 0.012;

      ctx.fillStyle = '#020617';
      ctx.fillRect(0, 0, size.w, size.h);

      // Subtle starfield
      for (let i = 0; i < 32; i++) {
        const sx = ((i * 97 + 13) % 100) / 100 * size.w;
        const sy = ((i * 53 + 29) % 100) / 100 * size.h;
        ctx.fillStyle = 'rgba(226,232,240,' + (0.18 + ((i % 4) * 0.12)) + ')';
        ctx.fillRect(sx, sy, 1.5, 1.5);
      }

      // Orbital rings (pseudo-3D tilted ellipses)
      for (let r = 1; r <= 2; r++) {
        const rx = baseR * (1.8 + r * 0.85);
        const ry = rx * (0.34 + r * 0.08);
        ctx.strokeStyle = r === 1 ? cfg.ringColor : cfg.accentColor;
        ctx.globalAlpha = r === 1 ? 0.42 : 0.25;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, r === 1 ? -0.18 : 0.22, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Optional rotating hexagonal shield dome
      if (cfg.hexShield) {
        ctx.strokeStyle = cfg.accentColor;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 1.6;
        hexPath(cx, cy, baseR * 2.15, angle * 0.35);
        ctx.stroke();
        ctx.globalAlpha = 0.25;
        hexPath(cx, cy, baseR * 2.55, -angle * 0.22);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Orbiting telemetry nodes
      cfg.nodes.forEach(function (n, idx) {
        const a = angle * (idx % 2 === 0 ? 1 : -0.75) + (idx * Math.PI * 2 / cfg.nodes.length);
        const rx = baseR * (idx % 2 === 0 ? 2.65 : 1.9);
        const ry = rx * 0.38;
        const x = cx + Math.cos(a) * rx;
        const y = cy + Math.sin(a) * ry;
        const col = (n.health ?? 100) < 60 ? '#fb7185' : cfg.accentColor;

        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.22;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x, y); ctx.stroke();
        ctx.globalAlpha = 1;

        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(x, y, 5.5, 0, Math.PI * 2); ctx.fill();
        ctx.font = 'bold 10px monospace';
        ctx.fillStyle = '#e2e8f0';
        ctx.textAlign = 'center';
        ctx.fillText(n.name, x, y - 9);
      });

      // Glowing 3D core sphere
      const g = ctx.createRadialGradient(cx - baseR * 0.25, cy - baseR * 0.25, baseR * 0.1, cx, cy, baseR * 1.45);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.28, cfg.coreColor);
      g.addColorStop(1, 'rgba(2,6,23,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, baseR * 1.45, 0, Math.PI * 2); ctx.fill();

      ctx.font = 'bold 10px monospace';
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.fillText(cfg.label, cx, cy + baseR * 1.15);

      rafId = global.requestAnimationFrame(draw);
    }

    rafId = global.requestAnimationFrame(draw);
    return { stop: function () { if (rafId) global.cancelAnimationFrame(rafId); } };
  }

  global.SolarCore = {
    version: 'V29.0 FINAL_MASTER',
    escHtml: escHtml,
    calcEntropy: calcEntropy,
    sha256Hex: sha256Hex,
    buildCCSDSHeader: buildCCSDSHeader,
    crc16Ccitt: crc16Ccitt,
    buildCCSDSFrame: buildCCSDSFrame,
    evaluateFDIR: evaluateFDIR,
    NASA_POWER_OF_10: NASA_POWER_OF_10,
    mountOrbital3D: mountOrbital3D
  };
})(typeof window !== 'undefined' ? window : globalThis);
