# حزمة تيارت OS الشاملة (V160 — All-in-One)

تجمع هذه الحزمة كل مكونات النظام في مكان واحد:
1. **واجهة PWA الكاملة (`index.html`)** — تعمل محلياً وعبر GitHub Pages بكل البيانات الحقيقية مدمجة داخلياً (`183` عرضاً، `30` مؤسسة، `678` تخصص RNFC، `24` شعبة، `11` قانوناً، `5` مراسيم).
2. **محرك النماذج العصبية الحقيقية (`llm_kit/`)**:
   - `dataset_tiaret_sft.jsonl`: **374** مثال تدريب حقيقي جاهز لتدريب `Qwen2.5`.
   - `train_lora_colab.py`: شيفرة تدريب حقيقية بتقنية **QLoRA 4-bit** على **Google Colab**.
   - `Modelfile` و `server_ollama_fastapi.py`: خادم **Ollama + FastAPI + RAG عربي** متصل مباشرة بواجهة **V160**.
   - `DEPLOY_COLAB_AR.md`: خطوات التشغيل والتدريب.
3. **خلفية Firebase (`backend/firebase/`)**: قواعد `firestore.rules` + Cloud Functions v2.
4. **النواة التحليلية (`agent_core/` + `algorithms-engine.js` + `omega-guard.js`)**.
