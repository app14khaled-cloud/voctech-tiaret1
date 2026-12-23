# OMEGA CORE V0.2 — جاهز للتدريب السحابي من الصفر (17.1M)

يعالج هذا الإصدار الفجوات الثلاث التي حُدّدت:
1. **البحث الدلالي الموثَّق (`memory/vector_search.py` + `knowledge/citations.py`):** متجهات TF-IDF هجينة (كلمات + character n-grams `3..5`) وتشابه جيب التمام (`Cosine Similarity`) مع إسناد المصدر والرابط والموثوقية.
2. **مسار الصوت ← الاستدلال ← حدود المعرفة (`intelligence/orchestrator.py`):** يفحص حقن التعليمات، يسترجع الأدلة الدلالية، يفصل الحساب الدقيق (Pandas)، ويمتنع عند غياب الدليل مع سجل `SHA-256`.
3. **خط التدريب السحابي من الصفر (`training_lab/trainer.py` + `training_lab/omega_core_v02_cloud_train.ipynb`):** يدرّب نواة `OmegaTransformer` (**17.1M** معاملاً، أوزان عشوائية صفرية) على **Google Colab T4 GPU** مع `Early Stopping` واستكمال الجلسة (`--resume`).
