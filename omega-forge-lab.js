/* =====================================================================
 * OMEGA FORGE LAB — Integrated into VOCTECH V130 Digital Sovereignty OS
 * Real local Web Crypto API lab:
 *  - ECDSA P-256 Digital Signatures (non-exportable session private key)
 *  - SHA-256 Merkle Tree & Root calculation
 *  - Local Hash Chain tamper-evident log (+ JSON export)
 *  - Live AES-256-GCM Tamper Test + SHA-256 device benchmark
 * Zero network calls. Zero API keys. Hidden pre-login via data-v121-lock.
 * ===================================================================== */
(function () {
  "use strict";

  const te = new TextEncoder();
  const td = new TextDecoder();

  const state = {
    keyPair: null,
    lastSig: null,
    lastRoot: null,
    chain: [],
    mounted: false
  };

  const toHex = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");

  async function sha256(bytes) {
    const c = globalThis.crypto;
    if (!c || !c.subtle) throw new Error("Web Crypto غير متاح في هذه البيئة.");
    return new Uint8Array(await c.subtle.digest("SHA-256", bytes));
  }

  async function makeMerkleLevels(lines) {
    if (!Array.isArray(lines) || lines.length < 2) {
      throw new Error("أدخل سطرين على الأقل لحساب شجرة ميركل.");
    }
    let level = await Promise.all(lines.map((line) => sha256(te.encode(String(line)))));
    const levels = [level.map(toHex)];
    while (level.length > 1) {
      const next = [];
      for (let i = 0; i < level.length; i += 2) {
        const right = level[i + 1] || level[i];
        const pair = new Uint8Array(level[i].length + right.length);
        pair.set(level[i], 0);
        pair.set(right, level[i].length);
        next.push(await sha256(pair));
      }
      level = next;
      levels.push(level.map(toHex));
    }
    return levels;
  }

  async function buildHashChain(lines) {
    if (!Array.isArray(lines) || !lines.length) {
      throw new Error("أدخل حدثاً واحداً على الأقل.");
    }
    let prev = "0".repeat(64);
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      const data = String(lines[i]);
      const payload = JSON.stringify({ index: i, previousHash: prev, data });
      const hash = toHex(await sha256(te.encode(payload)));
      out.push({ index: i, previousHash: prev, data, hash });
      prev = hash;
    }
    return out;
  }

  async function verifyHashChain(chainArr) {
    if (!Array.isArray(chainArr) || !chainArr.length) {
      return { ok: false, reason: "لا توجد سلسلة للفحص." };
    }
    let prev = "0".repeat(64);
    for (let i = 0; i < chainArr.length; i++) {
      const b = chainArr[i];
      if (!b || b.index !== i || b.previousHash !== prev) {
        return { ok: false, index: i, reason: `انقطاع في الربط عند الكتلة ${i}.` };
      }
      const expected = toHex(await sha256(te.encode(JSON.stringify({ index: b.index, previousHash: b.previousHash, data: b.data }))));
      if (expected !== b.hash) {
        return { ok: false, index: i, reason: `تم اكتشاف تغيير في محتوى الكتلة ${i}.` };
      }
      prev = b.hash;
    }
    return { ok: true, count: chainArr.length };
  }

  async function runTamperTest(sampleText, pass) {
    const p = String(pass || "");
    if (p.length < 12) {
      throw new Error("أدخل عبارة مرور من 12 محرفاً على الأقل لتنفيذ اختبار العبث.");
    }
    const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
    const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
    const mat = await globalThis.crypto.subtle.importKey("raw", te.encode(p), "PBKDF2", false, ["deriveKey"]);
    const key = await globalThis.crypto.subtle.deriveKey(
      { name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" },
      mat,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
    const aad = te.encode("OMEGA-FORGE-VAULT:V130");
    const cipherBuf = await globalThis.crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: aad },
      key,
      te.encode(String(sampleText || "بيانات اختبار سيادية"))
    );
    const validPlain = td.decode(await globalThis.crypto.subtle.decrypt(
      { name: "AES-GCM", iv, additionalData: aad },
      key,
      cipherBuf
    ));
    const altered = new Uint8Array(cipherBuf).slice();
    altered[altered.length - 1] ^= 1;
    let rejected = false;
    try {
      await globalThis.crypto.subtle.decrypt(
        { name: "AES-GCM", iv, additionalData: aad },
        key,
        altered
      );
    } catch (_) {
      rejected = true;
    }
    return { ok: rejected, validRoundtrip: validPlain.length > 0 };
  }

  function downloadJson(filename, obj) {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  }

  function setOut(el, text, cls) {
    if (!el) return;
    el.textContent = text;
    el.className = "omega-forge-out" + (cls ? " " + cls : "");
  }

  function mountInsideConsole() {
    if (state.mounted || typeof document === "undefined") return;
    const shell = document.querySelector("#omega-security-console .omega-shell");
    if (!shell || shell.querySelector(".omega-forge-section")) return;
    state.mounted = true;

    const section = document.createElement("section");
    section.className = "omega-forge-section";
    section.setAttribute("dir", "rtl");

    section.innerHTML = [
      '<div class="omega-forge-banner">',
      '  <h3>Ω مختبر OMEGA FORGE للتوثيق وسلامة البيانات (V130)</h3>',
      '  <span class="omega-forge-badge">Web Crypto محلي 100% · صفر إرسال</span>',
      '</div>',
      '<div class="omega-forge-tabs">',
      '  <button type="button" class="omega-forge-tab is-active" data-tab="sig">✍️ التوقيع الرقمي ECDSA</button>',
      '  <button type="button" class="omega-forge-tab" data-tab="merkle">🌳 شجرة ميركل SHA-256</button>',
      '  <button type="button" class="omega-forge-tab" data-tab="chain">⛓️ سلسلة السلامة</button>',
      '  <button type="button" class="omega-forge-tab" data-tab="test">🧪 اختبار العبث والأداء</button>',
      '</div>',

      '<div class="omega-forge-pane is-active" data-pane="sig">',
      '  <label for="of-msg">نص الوثيقة أو المحضر المراد توقيعه</label>',
      '  <textarea id="of-msg">أقرّ بصحة هذه الوثيقة ومحتواها الرسمي.</textarea>',
      '  <div class="omega-forge-actions">',
      '    <button type="button" id="of-gen-keys">توليد مفاتيح الجلسة</button>',
      '    <button type="button" class="alt" id="of-sign">توقيع</button>',
      '    <button type="button" class="alt" id="of-verify">تحقق من التوقيع</button>',
      '  </div>',
      '  <div class="omega-forge-out" id="of-key-out">لم تُولّد مفاتيح بعد.</div>',
      '  <div class="omega-forge-out" id="of-sig-out">لا يوجد توقيع بعد.</div>',
      '  <p class="omega-forge-note">المفتاح الخاص ECDSA P-256 غير قابل للتصدير ويبقى داخل هذه الجلسة فقط. إعادة تحميل الصفحة تنهي الجلسة.</p>',
      '</div>',

      '<div class="omega-forge-pane" data-pane="merkle">',
      '  <label for="of-merkle-in">سجل رسمي في كل سطر</label>',
      '  <textarea id="of-merkle-in">سجل المؤسسة: 1401\nسجل المؤسسة: 1404\nسجل المؤسسة: 1418\nسجل المؤسسة: 1424</textarea>',
      '  <div class="omega-forge-actions">',
      '    <button type="button" id="of-merkle-run">حساب الجذر (Merkle Root)</button>',
      '    <button type="button" class="alt" id="of-merkle-copy">نسخ الجذر</button>',
      '  </div>',
      '  <div class="omega-forge-out" id="of-merkle-out">أدخل سطرين على الأقل.</div>',
      '  <p class="omega-forge-note">أي تغيير لحرف واحد في أي سطر يغيّر جذر ميركل بالكامل، ما يتيح كشف أي تعديل في المجموعة.</p>',
      '</div>',

      '<div class="omega-forge-pane" data-pane="chain">',
      '  <label for="of-chain-in">حدث إداري في كل سطر</label>',
      '  <textarea id="of-chain-in">إنشاء سجل أولي\nمراجعة العروض الرسمية\nاعتماد النسخة</textarea>',
      '  <div class="omega-forge-actions">',
      '    <button type="button" id="of-chain-build">بناء السلسلة</button>',
      '    <button type="button" class="alt" id="of-chain-check">فحص السلامة</button>',
      '    <button type="button" class="alt" id="of-chain-export">تصدير JSON</button>',
      '    <button type="button" class="alt" id="of-chain-clear">مسح</button>',
      '  </div>',
      '  <div class="omega-forge-out" id="of-chain-out">لم تُبنَ سلسلة بعد.</div>',
      '  <p class="omega-forge-note">تكشف السلسلة أي تعديل داخل الكتل الحالية، لكنها لا تمنع مهاجماً يسيطر على الجهاز من إعادة بنائها؛ يُنصح بحفظ بصمة الجذر خارج الجهاز.</p>',
      '</div>',

      '<div class="omega-forge-pane" data-pane="test">',
      '  <label for="of-tamper-pass">عبارة مرور اختبارية (12 محرفاً على الأقل)</label>',
      '  <input type="password" id="of-tamper-pass" placeholder="عبارة مرور اختبارية طويلة" autocomplete="new-password">',
      '  <div class="omega-forge-actions">',
      '    <button type="button" id="of-tamper-run">تنفيذ اختبار العبث AES-GCM</button>',
      '    <button type="button" class="alt" id="of-bench-run">قياس سرعة SHA-256</button>',
      '  </div>',
      '  <div class="omega-forge-stats">',
      '    <div class="omega-forge-stat"><b id="of-rate">—</b><span>هاش/ثانية</span></div>',
      '    <div class="omega-forge-stat"><b id="of-total">—</b><span>الإجمالي</span></div>',
      '    <div class="omega-forge-stat"><b id="of-time">—</b><span>مللي ثانية</span></div>',
      '  </div>',
      '  <div class="omega-forge-out" id="of-test-out">جاهز للاختبار المحلي.</div>',
      '</div>'
    ].join("\n");

    shell.appendChild(section);

    // Tabs switching
    const tabs = section.querySelectorAll(".omega-forge-tab");
    const panes = section.querySelectorAll(".omega-forge-pane");
    tabs.forEach((btn) => {
      btn.onclick = () => {
        const target = btn.getAttribute("data-tab");
        tabs.forEach((t) => t.classList.toggle("is-active", t === btn));
        panes.forEach((p) => p.classList.toggle("is-active", p.getAttribute("data-pane") === target));
      };
    });

    const $ = (id) => section.querySelector("#" + id);

    // 1. ECDSA P-256
    $("of-gen-keys").onclick = async () => {
      try {
        state.keyPair = await crypto.subtle.generateKey(
          { name: "ECDSA", namedCurve: "P-256" },
          false,
          ["sign", "verify"]
        );
        state.lastSig = null;
        const pub = await crypto.subtle.exportKey("spki", state.keyPair.publicKey);
        setOut($("of-key-out"), "تم توليد مفاتيح الجلسة بنجاح.\nالمفتاح العام SPKI HEX:\n" + toHex(pub), "good");
        setOut($("of-sig-out"), "لا يوجد توقيع بعد.", "");
      } catch (e) {
        setOut($("of-key-out"), e.message || "تعذر توليد المفاتيح.", "bad");
      }
    };

    $("of-sign").onclick = async () => {
      try {
        if (!state.keyPair) throw new Error("ولّد مفاتيح الجلسة أولاً.");
        state.lastSig = await crypto.subtle.sign(
          { name: "ECDSA", hash: "SHA-256" },
          state.keyPair.privateKey,
          te.encode($("of-msg").value)
        );
        setOut($("of-sig-out"), "التوقيع الرقمي HEX:\n" + toHex(state.lastSig), "good");
      } catch (e) {
        setOut($("of-sig-out"), e.message || "تعذر التوقيع.", "bad");
      }
    };

    $("of-verify").onclick = async () => {
      try {
        if (!state.keyPair || !state.lastSig) throw new Error("لا يوجد توقيع للتحقق منه.");
        const ok = await crypto.subtle.verify(
          { name: "ECDSA", hash: "SHA-256" },
          state.keyPair.publicKey,
          state.lastSig,
          te.encode($("of-msg").value)
        );
        setOut($("of-sig-out"), ok ? "✓ التوقيع صحيح والنص مطابق تماماً." : "✗ التوقيع غير صحيح؛ النص تغير أو لا يطابق.", ok ? "good" : "bad");
      } catch (e) {
        setOut($("of-sig-out"), e.message || "تعذر التحقق.", "bad");
      }
    };

    // 2. Merkle Tree
    $("of-merkle-run").onclick = async () => {
      try {
        const lines = $("of-merkle-in").value.split(/\r?\n/).filter((x) => x.trim());
        const levels = await makeMerkleLevels(lines);
        state.lastRoot = levels[levels.length - 1][0];
        const report = levels.map((lvl, idx) => {
          const title = idx === 0 ? "الأوراق:" : (idx === levels.length - 1 ? "الجذر:" : `المستوى ${idx}:`);
          return title + "\n" + lvl.join("\n");
        }).join("\n\n");
        setOut($("of-merkle-out"), report + "\n\nMERKLE ROOT:\n" + state.lastRoot, "good");
      } catch (e) {
        setOut($("of-merkle-out"), e.message || "خطأ في حساب شجرة ميركل.", "bad");
      }
    };

    $("of-merkle-copy").onclick = async () => {
      if (!state.lastRoot) return setOut($("of-merkle-out"), "احسب الجذر أولاً.", "bad");
      try {
        await navigator.clipboard.writeText(state.lastRoot);
        setOut($("of-merkle-out"), "تم نسخ جذر ميركل:\n" + state.lastRoot, "good");
      } catch (_) {
        setOut($("of-merkle-out"), "تعذر النسخ تلقائياً؛ انسخه يدوياً:\n" + state.lastRoot, "bad");
      }
    };

    // 3. Hash Chain
    $("of-chain-build").onclick = async () => {
      try {
        const lines = $("of-chain-in").value.split(/\r?\n/).filter((x) => x.trim());
        state.chain = await buildHashChain(lines);
        const text = state.chain.map((b) => `BLOCK ${b.index}\nDATA: ${b.data}\nPREV: ${b.previousHash}\nHASH: ${b.hash}`).join("\n\n");
        setOut($("of-chain-out"), text, "good");
      } catch (e) {
        setOut($("of-chain-out"), e.message || "خطأ في بناء السلسلة.", "bad");
      }
    };

    $("of-chain-check").onclick = async () => {
      const res = await verifyHashChain(state.chain);
      if (res.ok) {
        setOut($("of-chain-out"), `✓ السلسلة سليمة بالكامل: ${res.count} كتل مترابطة.`, "good");
      } else {
        setOut($("of-chain-out"), `✗ فشل التحقق: ${res.reason}`, "bad");
      }
    };

    $("of-chain-export").onclick = () => {
      if (!state.chain.length) return setOut($("of-chain-out"), "ابنِ السلسلة أولاً قبل التصدير.", "bad");
      downloadJson("omega-hash-chain-v129.json", { format: "OMEGA-HASH-CHAIN", version: 1, createdAt: new Date().toISOString(), blocks: state.chain });
      setOut($("of-chain-out"), `تم تصدير ${state.chain.length} كتل إلى ملف JSON محلي.`, "good");
    };

    $("of-chain-clear").onclick = () => {
      state.chain = [];
      setOut($("of-chain-out"), "تم مسح السلسلة من الذاكرة.", "");
    };

    // 4. Tamper Test & Benchmark
    $("of-tamper-run").onclick = async () => {
      const btn = $("of-tamper-run");
      btn.disabled = true;
      try {
        const res = await runTamperTest("OMEGA-V130-INTEGRITY-CHECK", $("of-tamper-pass").value);
        if (res.ok && res.validRoundtrip) {
          setOut($("of-test-out"), "✓ نجح اختبار العبث: تم فك التشفير السليم، ثم رفض AES-256-GCM النص بعد تعديل بايت واحد.", "good");
        } else {
          setOut($("of-test-out"), "تحذير: لم تنجح نتيجة اختبار العبث.", "bad");
        }
      } catch (e) {
        setOut($("of-test-out"), e.message || "تعذر تنفيذ الاختبار.", "bad");
      } finally {
        btn.disabled = false;
      }
    };

    $("of-bench-run").onclick = async () => {
      const btn = $("of-bench-run");
      btn.disabled = true;
      let n = 0;
      const start = performance.now();
      try {
        while (performance.now() - start < 1400) {
          await sha256(te.encode("omega-v129-bench-" + n));
          n++;
          if (n % 40 === 0) await new Promise((r) => setTimeout(r, 0));
        }
        const ms = performance.now() - start;
        $("of-rate").textContent = Math.round(n / (ms / 1000)).toLocaleString();
        $("of-total").textContent = n.toLocaleString();
        $("of-time").textContent = String(Math.round(ms));
        setOut($("of-test-out"), "انتهى قياس SHA-256 المحلي على جهازك بنجاح.", "good");
      } catch (e) {
        setOut($("of-test-out"), e.message || "تعذر تنفيذ القياس.", "bad");
      } finally {
        btn.disabled = false;
      }
    };
  }

  function init() {
    mountInsideConsole();
    if (!state.mounted && typeof MutationObserver !== "undefined" && document.body) {
      const obs = new MutationObserver(() => {
        if (!state.mounted) mountInsideConsole();
        if (state.mounted) obs.disconnect();
      });
      obs.observe(document.body, { childList: true, subtree: true });
    }
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", init);
    } else {
      init();
    }
  }

  const api = {
    makeMerkleLevels,
    buildHashChain,
    verifyHashChain,
    runTamperTest,
    mountInsideConsole
  };
  if (typeof window !== "undefined") window.omegaForgeLab = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
