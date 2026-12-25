# دليل الاستخدام السريع — `tiaret_os_v168_final_master.zip`

1. **للنشر على GitHub Pages (`voctech-tiaret1`):** ارفع محتويات مجلد **`github_pages/` فقط** (لا ترفع `OMEGA_CORE_V0.2/` أو `llm_kit/` أو `backend_firebase/` إلى موقع الويب).
2. **لتفعيل الفحص اليومي لـ RNFC وتكوين:** داخل GitHub افتح تبويب **Actions ← Daily RNFC & Takwin Public Check ← Run workflow**.
3. **لتحديث عروض تكوين فوراً:** داخل الموقع افتح **العروض** واضغط **«اختر ملف CSV»**.
4. **للحماية السحابية الكاملة:** الصق ملف `backend_firebase/firebase/firestore.rules` داخل Firebase Console لمشروع **`voctech-tiaret`**.
5. **لتدريب النموذج العصبي السحابي من الصفر:** ارفع `OMEGA_CORE_V0.2/` إلى **Google Colab (T4 GPU)** وافتح `training_lab/omega_core_v02_cloud_train.ipynb`.
