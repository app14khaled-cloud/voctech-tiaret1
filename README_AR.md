# تيارت PROGRES ERP — V2.2 الحزمة الشاملة (ALL-IN-ONE MASTER)

تضم هذه الحزمة كل مكونات المشروع في ملف واحد منظّم ومتوافق مع WinRAR:

## 1. التطبيق الأساسي للويب (في الجذر مباشرة — 11 ملفاً)
جاهز للرفع المباشر إلى GitHub Pages (الفرع `main`):
- `index.html` + `omega.css` + `omega.js` (تصميم **OMEGA V2** وقواعده العشر كاملة)
- `sw.js` (تحديث Network-First دون عوائق كاش) + `manifest.json` + `version.json`
- الأيقونات: `icon-192.png`، `icon-512.png`، `maskable-512.png`
- `firestore.rules` (قواعد صلاحيات Firebase لمشروع `voctech-tiaret`)
- `README_AR.md`

### البيانات والتشفير المضمّنان في V2.2
- `183` عرضاً لولاية تيارت (لقطة فيفري 2027 بتاريخ `2026-12-21`، استُبعد `POF7A`)
- `35` مؤسسة معتمدة (ملحقة مهدية `ANX-01` فقط)
- `670` تخصصاً نظيفاً (حُذفت رموز `*_CART` وحُذف `THC06Q` لعدم وجوده في `rnfc.dz`)
- `16` قطاعاً و`112` مجالاً موثّقاً
- `PBKDF2-HMAC-SHA256` (`210,000` دورة) + `AES-256-GCM`، سلسلة هاش `SHA-256d`، وتوقيع `ECDSA P-256`

## 2. مجلد `_tech_stack/` (الأدوات والمشاريع المرافقة — اختيارية)
- `_tech_stack/omega_core_v0.2/` — نواة الذكاء الاصطناعي Python (`OMEGA_CORE_V0.2`)
- `_tech_stack/tiaret_llm_kit_v1/` — عدة التدريب والـ Colab
- `_tech_stack/tiaret_firebase_backend_v1/` — حزمة الخلفية لـ Firebase (`voctech-tiaret`)
- `_tech_stack/tiaret_github_sync_action/` — أتمتة GitHub Actions
- `_tech_stack/tiaret_agent_core.py` — نواة الوكيل البرمجي

> **تنبيه عند الرفع إلى GitHub Pages:** ارفع ملفات الجذر الـ `11` فقط لموقع الويب (ولا داعي لرفع مجلد `_tech_stack/` إلا إذا أردت حفظه في المستودع).
