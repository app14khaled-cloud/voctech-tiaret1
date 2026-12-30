from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import json, os, random, sqlite3, tempfile, time, urllib.parse

ROOT = Path(__file__).resolve().parent
STATIC = ROOT / "static"

def clamp(x, lo=0, hi=100): return max(lo, min(hi, int(round(x))))

def infer_constraints(idea, users, offline, sensitivity, budget):
    t = idea.lower()
    flags = {
        "multi_org": any(w in t for w in ["مؤسسة", "مؤسسات", "مراكز", "عدة", "organizations", "multi-tenant"]),
        "documents": any(w in t for w in ["وثائق", "مراسلات", "ملفات", "pdf", "documents", "archive"]),
        "analytics": any(w in t for w in ["تحليل", "إحصاء", "تقارير", "analytics", "reports"]),
        "mobile": any(w in t for w in ["هاتف", "موبايل", "android", "mobile"]),
    }
    return {
        "users": users, "offline": offline, "sensitivity": sensitivity, "budget": budget,
        "flags": flags,
        "assumptions": [
            "لم يتم توفير قياسات حمل فعلية؛ تقدير السعة أولي.",
            "يُفترض وجود اتصال موثوق فقط في النمط السحابي.",
            "درجة الأمان تعكس ضوابط تصميم مقترحة وليست تدقيقاً أمنياً."
        ]
    }

ARCHES = [
    {"id":"local","name":"محلي مستقل","deploy":"جهاز/شبكة داخلية","db":"SQLite","sync":"لا توجد مزامنة افتراضياً","auth":"حسابات محلية + صلاحيات","backup":"نسخ احتياطي مشفر إلى وسيط منفصل","cache":"لا حاجة إلى طبقة cache","cost":95,"offline":98,"scale":42,"complexity":25,"privacy":94},
    {"id":"cloud","name":"سحابي مركزي","deploy":"خادم مركزي مُدار","db":"PostgreSQL","sync":"اتصال مباشر عبر API","auth":"جلسات آمنة + MFA عند الإمكان","backup":"نسخ احتياطي آلي واختبار استعادة","cache":"Redis عند ثبوت الحاجة","cost":48,"offline":25,"scale":94,"complexity":58,"privacy":66},
    {"id":"hybrid","name":"هجين متزامن","deploy":"عميل محلي + خادم مركزي","db":"SQLite محلياً + PostgreSQL مركزياً","sync":"مزامنة مؤجلة مع سجل تعارضات","auth":"هوية مركزية + رمز محلي محدود","backup":"نسخ محلية ومركزية مع تحقق دوري","cache":"تخزين محلي + cache اختياري","cost":70,"offline":91,"scale":85,"complexity":78,"privacy":82},
    {"id":"edge","name":"Edge موزع","deploy":"عقد محلية ضمن شبكة مؤسسات","db":"PostgreSQL لكل عقدة + سجل مزامنة","sync":"مزامنة بين العقد وفق سياسة واضحة","auth":"هوية موحدة ومفاتيح لكل عقدة","backup":"نسخ مستقل لكل عقدة + نسخة مركزية","cache":"تخزين مؤقت على مستوى العقدة","cost":55,"offline":88,"scale":88,"complexity":91,"privacy":85}
]

def score_arch(a, c, weights):
    # Transparent heuristic scores. These are design estimates, not measured production results.
    users = c["users"]
    need_offline = c["offline"]
    sensitivity = c["sensitivity"]
    budget = c["budget"]
    scale_need = {"small":35,"medium":65,"large":95}[users]
    cost_need = {"tight":95,"balanced":65,"flexible":35}[budget]
    offline_need = {"no":15,"sometimes":60,"yes":95}[need_offline]
    privacy_need = {"normal":45,"high":75,"critical":95}[sensitivity]
    perf = clamp(100 - abs(a["scale"] - scale_need)*0.45 - a["complexity"]*0.08)
    off = clamp(100 - abs(a["offline"] - offline_need)*0.65)
    sec = clamp(100 - abs(a["privacy"] - privacy_need)*0.55 + (7 if a["id"] in ("hybrid","edge") else 0))
    cost = clamp(100 - abs(a["cost"] - cost_need)*0.65)
    maintain = clamp(100 - a["complexity"]*0.62 + (8 if a["id"] in ("local","cloud") else 0))
    vals={"performance":perf,"offline":off,"security":sec,"cost":cost,"maintainability":maintain}
    total=sum(vals[k]*weights[k]/100 for k in vals)
    return vals, clamp(total)

def real_microbenchmark():
    # Measures this Python runtime and local SQLite only; it does NOT measure candidate architecture throughput.
    start=time.perf_counter()
    payload={"id":1,"name":"sample","values":list(range(20))} 
    for _ in range(25000): json.dumps(payload)
    json_ms=(time.perf_counter()-start)*1000
    start=time.perf_counter()
    with tempfile.NamedTemporaryFile(suffix=".db") as f:
        con=sqlite3.connect(f.name)
        con.execute("create table t (id integer primary key, value text)")
        con.executemany("insert into t(value) values (?)", [(str(i),) for i in range(1500)])
        con.commit()
        con.execute("select count(*) from t").fetchone()
        con.close()
    sqlite_ms=(time.perf_counter()-start)*1000
    return {"json_25000_ms":round(json_ms,2),"sqlite_1500_insert_select_ms":round(sqlite_ms,2),
            "scope":"قياس بيئة التشغيل الحالية فقط، وليس مقارنة أداء المعماريات."}

def evolve(c, weights, seed=41):
    rng=random.Random(seed)
    population=[]
    for a in ARCHES:
        population.append({"arch":a,"fitness":score_arch(a,c,weights)[1]})
    # Evolutionary exploration: perturb architecture attribute vectors, retaining trace.
    trace=[]
    for generation in range(1,7):
        population.sort(key=lambda x:x["fitness"],reverse=True)
        elites=population[:3]
        nextpop=elites.copy()
        while len(nextpop)<12:
            p1,p2=rng.sample(elites,2)
            child=dict(p1["arch"])
            for key in ["cost","offline","scale","complexity","privacy"]:
                if rng.random()<0.55:
                    child[key]=clamp((p1["arch"][key]+p2["arch"][key])/2+rng.randint(-12,12),10,100)
            child["id"]="explore"
            child["name"]="تصميم مستكشف "+str(generation)+"."+str(len(nextpop)+1)
            vals,fit=score_arch(child,c,weights)
            nextpop.append({"arch":child,"fitness":fit})
        population=nextpop
        trace.append({"generation":generation,"best_score":max(x["fitness"] for x in population),
                      "population":len(population)})
    candidates=[]
    for a in ARCHES:
        vals,fit=score_arch(a,c,weights)
        candidates.append({"id":a["id"],"name":a["name"],"score":fit,"metrics":vals,
            "architecture":{k:a[k] for k in ["deploy","db","sync","auth","backup","cache"]},
            "strengths":strengths(a,c),"risks":risks(a,c)})
    candidates.sort(key=lambda x:x["score"],reverse=True)
    # Pareto frontier across security, cost, offline, scale, maintainability.
    frontier=[]
    for x in candidates:
        dominated=False
        for y in candidates:
            if x is y: continue
            if all(y["metrics"][k]>=x["metrics"][k] for k in x["metrics"]) and any(y["metrics"][k]>x["metrics"][k] for k in x["metrics"]):
                dominated=True; break
        if not dominated: frontier.append(x["id"])
    return candidates,trace,frontier

def strengths(a,c):
    out=[]
    if a["offline"]>=85: out.append("قدرة جيدة على مواصلة العمل عند انقطاع الاتصال.")
    if a["scale"]>=85: out.append("قابلية توسع أعلى نسبياً.")
    if a["cost"]>=85: out.append("تكلفة تشغيل متوقعة منخفضة نسبياً.")
    if a["privacy"]>=85: out.append("سيطرة أكبر على موقع البيانات.")
    if a["complexity"]<40: out.append("بنية أبسط وأسهل في التشغيل.")
    return out or ["توازن نسبي بين خصائص التصميم."]
def risks(a,c):
    out=[]
    if a["complexity"]>=75: out.append("تعقيد التنفيذ والمزامنة أعلى؛ يلزم اختبار تعارضات البيانات.")
    if a["offline"]<50 and c["offline"]!="no": out.append("العمل دون اتصال محدود.")
    if a["scale"]<55 and c["users"]=="large": out.append("قد لا يناسب نمو عدد المستخدمين دون إعادة تصميم.")
    if a["cost"]<55 and c["budget"]=="tight": out.append("قد تتجاوز كلفة التشغيل الميزانية المحدودة.")
    if not out: out.append("تظل الحاجة قائمة لاختبار الاختراق والاستعادة والحمل قبل الإنتاج.")
    return out

def build_blueprint(idea, candidate):
    a=candidate["architecture"]
    return f"""# مخطط هندسي أولي — {candidate['name']}

## الفكرة
{idea}

## المعمارية المقترحة
- النشر: {a['deploy']}
- قاعدة البيانات: {a['db']}
- المزامنة: {a['sync']}
- الهوية والصلاحيات: {a['auth']}
- النسخ الاحتياطي: {a['backup']}
- التخزين المؤقت: {a['cache']}

## مراحل التنفيذ
1. تثبيت المتطلبات الوظيفية وغير الوظيفية.
2. إعداد نموذج بيانات ومخطط صلاحيات.
3. بناء API واختبارات وحدات وتكامل.
4. اختبار الحمل والاستعادة وانقطاع الاتصال.
5. تدقيق أمني مستقل قبل إدخال بيانات حقيقية.

## بوابات القبول
- لا توجد كلمات مرور افتراضية.
- تشفير النقل عند أي اتصال شبكي.
- صلاحيات على مستوى الدور والسجل.
- نسخ احتياطي مع اختبار استعادة موثق.
- سجل تدقيق للعمليات الحساسة.

> هذا مخطط توليدي أولي وليس مشروعاً إنتاجياً جاهزاً.
"""

class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs): super().__init__(*args,directory=str(STATIC),**kwargs)
    def send_json(self,obj,status=200):
        data=json.dumps(obj,ensure_ascii=False).encode()
        self.send_response(status); self.send_header("Content-Type","application/json; charset=utf-8")
        self.send_header("Content-Length",str(len(data))); self.end_headers(); self.wfile.write(data)
    def do_GET(self):
        if self.path=="/api/health":
            return self.send_json({"status":"ok","version":"STELLAR V2"})
        return super().do_GET()
    def do_POST(self):
        if self.path!="/api/evaluate": return self.send_json({"error":"not found"},404)
        try:
            n=int(self.headers.get("Content-Length","0"))
            body=json.loads(self.rfile.read(n))
            idea=str(body.get("idea","")).strip()
            if not idea: return self.send_json({"error":"اكتب وصف الفكرة."},400)
            c=infer_constraints(idea,body.get("users","medium"),body.get("offline","sometimes"),body.get("sensitivity","high"),body.get("budget","balanced"))
            weights=body.get("weights",{"performance":20,"offline":20,"security":25,"cost":15,"maintainability":20})
            if set(weights)!=set(["performance","offline","security","cost","maintainability"]) or sum(weights.values())!=100:
                return self.send_json({"error":"يجب أن تكون الأوزان خمسة ومجموعها 100."},400)
            candidates,trace,frontier=evolve(c,weights)
            self.send_json({"version":"STELLAR V2","idea":idea,"constraints":c,"weights":weights,
                "candidates":candidates,"evolution_trace":trace,"pareto_frontier":frontier,
                "runtime_benchmark":real_microbenchmark(),
                "blueprints":{x["id"]:build_blueprint(idea,x) for x in candidates}})
        except Exception as e: return self.send_json({"error":str(e)},400)

if __name__=="__main__":
    print("EVOLUTION LAB STELLAR V2: http://127.0.0.1:8765")
    ThreadingHTTPServer(("127.0.0.1",8765),Handler).serve_forever()
