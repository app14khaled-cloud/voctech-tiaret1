# دليل نشر خادم Firebase الحقيقي لمشروع `voctech-tiaret`

## محتويات الحزمة
- `firebase.json` و`.firebaserc`: مربوطان مباشرةً بمشروع `voctech-tiaret`.
- `firestore.rules`: قواعد Zero-Trust تمنع أي تعديل مباشر على `login_logs` و`audit_log` و`rate_limits`.
- `functions/index.js`: دوال سحابية (`Cloud Functions v2`) تفرض الصلاحيات وتحديد المعدل وتسجيل الدخول من **الخادم نفسه**:
  1. `recordLogin` — يسجّل الدخول بتوقيت الخادم (`serverTimestamp`).
  2. `agentQuery` — يستقبل الاستعلامات مع فحص الدور و`rate_limit` ومطابقة القوانين العربية.
  3. `adminSetUserRole` — مخصّصة للمشرف الأعلى (`app14khaled@gmail.com`) وتلغي جلسات الحساب فوراً عند تعطيله (`revokeRefreshTokens`).
  4. `adminListLogs` — تعرض آخر 50 سجلاً من `login_logs` أو `audit_log`.

## خطوات النشر (على حاسوبك أو Termux مع Node.js 20)
```bash
npm install -g firebase-tools
firebase login
cd functions && npm install && cd ..
firebase deploy --only firestore:rules,functions
```

## ملاحظة مهمة حول خطة Firebase
- نشر **`firestore.rules`** يعمل على الخطة المجانية (**Spark**).
- نشر **`Cloud Functions`** يتطلب ترقية المشروع إلى خطة **Blaze** (تبقى مجانية ضمن الحصّة الشهرية الأولى حسب استخدامك).
