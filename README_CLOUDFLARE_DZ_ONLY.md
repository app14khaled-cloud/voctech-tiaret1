# تفعيل منع أي عنوان IP خارج الجزائر (DZ Only) وحماية السحابة

> **حقيقة تقنية مهمة:** استضافة **GitHub Pages** (`github.io`) استضافة ثابتة **لا تملك جدار حماية ولا تستطيع منع عناوين IP**. الحجب الحقيقي يتم على **حافة الشبكة (Network Edge)** عبر **Cloudflare** قبل أن يصل أي زائر إلى ملفات الموقع.

## 1. حجب كل عنوان IP خارج الجزائر (Cloudflare WAF — مجاني)
1. اربط نطاقاً خاصاً بمستودع GitHub Pages ومرّره عبر **Cloudflare** (تفعيل السحابة البرتقالية `Proxied`).
2. افتح **Security → WAF → Custom rules → Create rule**.
3. سمِّ القاعدة: `Allow Algeria Only`.
4. الصق التعبير التالي في **Expression**:
```
(ip.src.country ne "DZ")
```
5. اختر الإجراء (**Action**): **`Block`**.
6. احفظ وفعّل (**Deploy**).

> **تنبيه:** هذه القاعدة تمنع جميع عناوين IP خارج الجزائر فوراً على مستوى الخادم (`HTTP 403`)، كما تمنع السحب الآلي للواجهة. (مستخدمو VPN بخادم داخل الجزائر لا يمكن كشفهم إلا عبر قوائم سمعة IP متقدمة).

## 2. حماية السحابة (Firebase — `voctech-tiaret`)
1. انشر ملف **`firestore.rules`** المرفق داخل **Firebase Console → Firestore → Rules → Publish**.
2. فعّل **Firebase App Check** (باستخدام `reCAPTCHA Enterprise` أو `reCAPTCHA v3`) لربط طلبات Firestore بمتصفح الموقع الرسمي فقط.
3. قيّد **Web API Key** داخل **Google Cloud Console → Credentials → HTTP referrers** ليقبل فقط:
   - `https://app14khaled-cloud.github.io/*`
   - أو نطاقك الخاص المربوط بـ Cloudflare.

## 3. ما تم تفعيله فعلياً داخل واجهة `V2.5`
- **Content-Security-Policy (CSP):** يمنع تحميل سكربتات خارجية غير مصرح بها، ويقصر الاتصالات على Firebase Auth/Firestore فقط.
- **Referrer-Policy (`no-referrer`):** يمنع تسريب عنوان الصفحة.
- **قفل تلقائي فعلي (30 ثانية):** يمنع محاولات فك التشفير (`AES-256-GCM`) أو تسجيل الدخول السحابي بعد `3` محاولات فاشلة متتالية.
- **كشف تلاعب `SHA-256d` + رصد أنماط `XSS/SQLi`** داخل مركز **`🛡 الرصد السيبراني`**.
