/* =====================================================================
 * GAMMA V130 — Real Cloud AI Engine (Puter.js · Zero API Key · Zero Server)
 * Author: Khaled Tiaret OS (V130)
 * Gives genuine LLM intelligence on static GitHub Pages without exposing
 * any API key in the public repository. Uses Puter's User-Pays model:
 * each user signs in once via a popup if they want Cloud AI, otherwise
 * the app falls back smoothly to the fast local fuzzy engine.
 * ===================================================================== */
(function () {
  "use strict";

  const CFG_KEY = "gamma_v126_ai_cfg";
  const DEFAULT_CFG = {
    mode: "local", // Privacy-first default: cloud requires explicit user configuration
    model: "google/gemini-3.8-flash",
    sendContext: false
  };

  const MODELS = [
    { id: "google/gemini-3.8-flash", label: "Gemini 3.8 Flash (سريع وذكي)" },
    { id: "google/gemini-4-hydrogen", label: "Gemini 4 Hydrogen" },
    { id: "openai/gpt-5.5", label: "OpenAI GPT-5.5" },
    { id: "anthropic/claude-opus-5-5", label: "Claude Opus 5.5" }
  ];

  function loadCfg() {
    try {
      return Object.assign({}, DEFAULT_CFG, JSON.parse(localStorage.getItem(CFG_KEY) || "{}"));
    } catch (_) {
      return Object.assign({}, DEFAULT_CFG);
    }
  }

  function saveCfg(patch) {
    const next = Object.assign(loadCfg(), patch || {});
    try { localStorage.setItem(CFG_KEY, JSON.stringify(next)); } catch (_) {}
    return next;
  }

  let _puterLoading = null;
  function loadPuter() {
    if (hasPuter()) return Promise.resolve(true);
    if (_puterLoading) return _puterLoading;
    _puterLoading = new Promise((resolve) => {
      try {
        const s = document.createElement("script");
        s.src = "https://js.puter.com/v2/";
        s.async = true;
        s.onload = () => resolve(hasPuter());
        s.onerror = () => resolve(false);
        document.head.appendChild(s);
      } catch (_) {
        resolve(false);
      }
    });
    return _puterLoading;
  }

  function hasPuter() {
    return !!(window.puter && window.puter.ai && typeof window.puter.ai.chat === "function");
  }

  function isSignedIn() {
    try {
      return !!(window.puter && window.puter.auth && typeof window.puter.auth.isSignedIn === "function" && window.puter.auth.isSignedIn());
    } catch (_) {
      return false;
    }
  }

  function getLocalAnswer(q) {
    try {
      if (typeof window.v95SovereignAnswer === "function") {
        const res = window.v95SovereignAnswer(q);
        if (res && String(res).trim()) return String(res).trim();
      }
    } catch (_) {}
    return "";
  }

  function buildContext(q, localHit) {
    const lines = [
      "أنت «غاما» (Gamma)، المساعد الإداري الذكي لمديرية التكوين والتعليم المهنيين لولاية تيارت (14) في الجزائر.",
      "أسلوبك: لغة عربية فصحى واضحة ومباشرة وعملية. خاطب المستخدم خالد بصيغة المذكر فقط.",
      "بيانات رسمية معتمدة (دورة فيفري 2027):",
      "- على المستوى الوطني: 12,680 عرضاً مفتوحاً في 58 ولاية و24 شعبة و678 تخصصاً.",
      "- على مستوى ولاية تيارت (14): 183 عرضاً مفتوحاً في 30 مؤسسة تكوينية و101 تخصصاً فريداً (أبرز الشعب: TAG, THC, AGR, INT, BTP, ELE).",
      "- نماذج المراسلات الرسمية المتاحة في النظام: 4 نماذج (استفسار إداري، إشعار بعجز بيداغوجي، مراسلة رسمية عامة، محضر اجتماع وتكليف) بالإضافة إلى محرر المراسلة المسندة قانونياً (V90).",
      "قاعدة صارمة: لا تخترع أرقاماً أو أسماء مؤسسات غير مذكورة في البيانات الرسمية أو في نتيجة البحث المحلي أدناه. إذا طلب المستخدم صياغة رسالة، تحليلاً، خطة، أو شرحاً، فأنجزه باحترافية."
    ];

    if (localHit) {
      lines.push("\n--- نتيجة البحث المحلي الموثوق للسؤال الحالي ---");
      lines.push(localHit.slice(0, 2200));
    }

    try {
      if (window.__v106 && typeof window.__v106.analyze === "function") {
        const mem = window.__v106.analyze();
        if (mem && typeof mem === "object") {
          lines.push("\n--- ملخص ذاكرة القطاع الحية ---");
          lines.push(JSON.stringify(mem).slice(0, 900));
        }
      }
    } catch (_) {}

    return lines.join("\n");
  }

  function extractText(resp) {
    if (!resp) return "";
    if (typeof resp === "string") return resp.trim();
    if (typeof resp.text === "string") return resp.text.trim();
    if (resp.message) {
      const c = resp.message.content;
      if (typeof c === "string") return c.trim();
      if (Array.isArray(c)) {
        return c.map((p) => (typeof p === "string" ? p : (p && p.text) || "")).join("").trim();
      }
    }
    if (Array.isArray(resp.choices) && resp.choices[0]?.message?.content) {
      return String(resp.choices[0].message.content).trim();
    }
    return String(resp).trim();
  }

  async function ask(rawQuery, history) {
    const q = String(rawQuery || "").trim();
    if (!q) return { text: "", source: "empty", model: "" };

    const cfg = loadCfg();
    const localHit = getLocalAnswer(q);

    // Local-only mode explicitly selected
    if (cfg.mode === "local") {
      return {
        text: localHit || `سمعتك يا خالد: «${q}». الوضع الحالي هو (المحلي الفوري)، ولم أجد سجلاً مطابقاً تماماً. فعّل وضع «الذكاء السحابي» للحصول على إجابة ذكية مفتوحة.`,
        source: "local",
        model: "local-v95"
      };
    }

    // Privacy gate: every cloud request requires a fresh, explicit consent.
    // The user must understand that the prompt (and optional context) leaves this device.
    if (cfg.mode === "cloud") {
      const contextNote = cfg.sendContext ? " وقد تُرسل مقتطفات من سياق النظام والذاكرة وسجل المحادثة." : " دون إرسال سجل المحادثة أو سياق النظام.";
      const approved = window.confirm("تنبيه خصوصية GAMMA: هذا الطلب سيُرسل إلى مزود ذكاء اصطناعي خارجي." + contextNote + "\nهل توافق على إرسال نص طلبك الآن؟");
      if (!approved) return { text: localHit || "تم إلغاء الإرسال السحابي حفاظاً على الخصوصية. يمكنك تفعيل الوضع المحلي.", source: "privacy-blocked", model: "local-v95" };
    }

    // Cloud AI via Puter.js (Zero API key, Zero backend)
    if (!hasPuter()) { await loadPuter(); }
    if (!hasPuter()) {
      return {
        text: localHit || `سمعتك يا خالد: «${q}». محرك الذكاء السحابي (Puter AI) غير متصل حالياً أو لم يكتمل تحميله. جرّب لاحقاً أو تحقق من الاتصال بالإنترنت.`,
        source: "local-fallback",
        model: "offline",
        error: "puter_unavailable"
      };
    }

    try {
      const sysPrompt = cfg.sendContext ? buildContext(q, localHit) : "أنت «غاما»، مساعد إداري ذكي يتحدث الفصحى الواضحة ويخاطب خالد بصيغة المذكر.";
      const messages = [{ role: "system", content: sysPrompt }];

      if (cfg.sendContext && Array.isArray(history)) {
        history.slice(-6).forEach((m) => {
          if (!m || !m.text) return;
          messages.push({
            role: m.role === "u" ? "user" : "assistant",
            content: String(m.text).slice(0, 1200)
          });
        });
      }
      messages.push({ role: "user", content: q });

      const resp = await window.puter.ai.chat(messages, {
        model: cfg.model || DEFAULT_CFG.model
      });
      const text = extractText(resp);
      if (text) {
        return {
          text,
          source: "cloud",
          model: cfg.model || DEFAULT_CFG.model
        };
      }
    } catch (err) {
      const msg = (err && (err.message || err.error)) ? String(err.message || err.error) : "cloud_error";
      if (localHit) {
        return {
          text: `${localHit}\n\n(ملاحظة: تعذر الاتصال بالذكاء السحابي حالياً: ${msg} — تم الرد من المحرك المحلي.)`,
          source: "local-fallback",
          model: "local-v95",
          error: msg
        };
      }
      return {
        text: `سمعتك يا خالد: «${q}». لتفعيل الذكاء الحقيقي (دون مفتاح API)، اضغط «تفعيل الذكاء السحابي» أو وافق على نافذة تسجيل الدخول المجانية في Puter عند ظهورها. (السبب: ${msg})`,
        source: "error",
        model: "none",
        error: msg
      };
    }

    return {
      text: localHit || `سمعتك يا خالد: «${q}». لم يصل رد من النموذج السحابي.`,
      source: "local-fallback",
      model: "local-v95"
    };
  }

  async function signIn() {
    if (!hasPuter() || !window.puter.auth || typeof window.puter.auth.signIn !== "function") {
      throw new Error("خدمة Puter غير متوفرة حالياً.");
    }
    return window.puter.auth.signIn();
  }

  window.gammaV130AI = {
    ask,
    buildContext,
    getLocalAnswer,
    getConfig: loadCfg,
    setConfig: saveCfg,
    getModels: () => MODELS.slice(),
    hasPuter,
    loadPuter,
    isSignedIn,
    signIn
  };
})();
