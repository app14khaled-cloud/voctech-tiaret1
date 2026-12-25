# حزمة النموذج العصبي الحقيقي لـ تيارت OS (Tiaret LLM Kit V1)

هذه الحزمة تحتوي على كل ما تحتاجه لتشغيل **نموذج لغة عصبي حقيقي** يفهم العربية ويولّد إجابات ومراسلات إدارية ذكية (وليس مجرد كلمات مفتاحية)، بحجم عملي يتراوح بين **2 إلى 5 جيغابايت** على السحابة أو حاسوبك.

## محتويات الحزمة
1. **`dataset_tiaret_sft.jsonl`**: مجموعة بيانات تدريب حقيقية جاهزة (374 مثال سؤال وجواب) مستخرجة مباشرة من بياناتك الحقيقية (183 عرضاً في تيارت، 30 مؤسسة، 24 شعبة RNFC، فجوات التوسع، و16 نصاً ومرسوماً قانونياً).
2. **`train_lora_colab.py`**: شيفرة تدريب حقيقية بتقنية **QLoRA 4-bit** على النموذج المفتوح `Qwen/Qwen2.5-1.5B-Instruct` أو `Qwen/Qwen2.5-3B-Instruct`.
3. **`Modelfile`**: ملف بناء نموذج محلي فوري عبر **Ollama** باسم `tiaret-omega`.
4. **`server_ollama_fastapi.py`**: خادم **FastAPI + RAG عربي** يربط النموذج الحقيقي مباشرة بتطبيق **تيارت OS**.
5. **`requirements.txt`**: المكتبات المطلوبة.
6. **`data/`**: نسخة من بياناتك الحقيقية لتغذية محرك البحث الدلالي (RAG).

## التشغيل السريع عبر Ollama (أسهل طريقة — 3 أوامر)
```bash
ollama pull qwen2.5:3b
ollama create tiaret-omega -f Modelfile
uvicorn server_ollama_fastapi:app --host 0.0.0.0 --port 8000
```

## التدريب المخصص (Fine-Tuning) على Google Colab المجاني
1. ارفع ملفات الحزمة إلى Google Colab (اختر GPU نوع **T4**).
2. نفّذ:
```bash
pip install -r requirements.txt
python train_lora_colab.py --model Qwen/Qwen2.5-1.5B-Instruct --epochs 3
```
3. ستحصل على مجلد `./tiaret_qwen_lora` يحتوي أوزان نموذجك العصبي المدرب على بيانات تيارت.
