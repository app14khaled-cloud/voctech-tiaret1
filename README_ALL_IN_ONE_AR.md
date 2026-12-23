# تيارت OS V153 — الحزمة الموحّدة الكاملة

تجمع هذه الحزمة **كل الطبقات الثلاث** في مكان واحد جاهز للرفع والتشغيل:

## 1. الواجهة الأمامية (جذر الحزمة — جاهزة لـ GitHub Pages)
- **`index.html`** + **`omega-codex-v2.css`** + **`sw.js`** (`tiaret-os-v153`) — `13` قسماً متكاملاً.
- **`laws-library.json`** + **`laws-module.js`** (`OMEGA LEGAL MIND V1` الآمن).
- **`omega-guard.js`** (حوكمة المتصفّح + `RBAC` + `Rate Limit` + سلسلة تدقيق `SHA-256`).
- **`data/`** (`183` عرضاً لتيارت + `678` تخصصاً في `RNFC` + `11` قانوناً من الجريدة الرسمية).

## 2. الخادم السحابي (`backend/firebase/`)
- **`firestore.rules`** (Zero-Trust) و**`functions/index.js`** (`Cloud Functions v2`: `recordLogin`, `agentQuery`, `adminSetUserRole`, `adminListLogs`).
- مربوط مسبقاً بمشروع **`voctech-tiaret`**. راجع `backend/firebase/DEPLOY_AR.md`.

## 3. نواة الوكيل الذكي (`agent_core/`)
- **`tiaret_agent_core.py`**: استرجاع عربي (`TF-IDF`) + تخطيط + أدوات بصلاحيات `RBAC` + سلسلة تدقيق `SHA-256`.
- **`llm_loop.py`**: حلقة استدعاء أدوات (`ReAct`) متصلة بأي نموذج لغوي عبر متغيّر البيئة `GEMINI_API_KEY` فقط (دون أي مفاتيح مدمجة).

## اختبار سريع
```bash
python3 agent_core/tiaret_agent_core.py
```
