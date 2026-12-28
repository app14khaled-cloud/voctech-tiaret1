#!/usr/bin/env python3
"""
tiaret_analytics_engine.py — محرّك Python الحقيقي لتحليل عروض التكوين المهني بولاية تيارت
يعمل محلياً بدون إنترنت باستخدام المكتبات القياسية (ويمكن توسيعه بـ pandas / matplotlib / scipy إن كانت مثبّتة).
"""
import csv
import math
import statistics
import sys
from collections import Counter
from pathlib import Path


def parse_offers_csv(csv_path: str, wilaya_filter: str = "تيارت"):
    rows = []
    with open(csv_path, "r", encoding="utf-8-sig", newline="") as f:
        # تخطّي أسطر الترويسة إن وجدت قبل رأس الجدول
        sample_lines = []
        pos = f.tell()
        for _ in range(6):
            line = f.readline()
            if not line:
                break
            sample_lines.append(line)
        f.seek(pos)
        header_idx = 0
        for i, line in enumerate(sample_lines):
            if "الولاية" in line or "wilaya" in line.lower() or "رمز" in line:
                header_idx = i
                break
        for _ in range(header_idx):
            f.readline()
        reader = csv.DictReader(f)
        for r in reader:
            rows.append(r)

    tiaret = [r for r in rows if any(wilaya_filter in str(v) for v in r.values())]
    return rows, tiaret


def descriptive_stats(values):
    nums = [float(x) for x in values]
    n = len(nums)
    if n == 0:
        return {}
    mean = statistics.fmean(nums)
    med = statistics.median(nums)
    sd = statistics.stdev(nums) if n > 1 else 0.0
    var = sd ** 2
    s_nums = sorted(nums)
    q1 = s_nums[n // 4]
    q3 = s_nums[(3 * n) // 4]
    return {
        "N": n,
        "mean": round(mean, 3),
        "median": round(med, 3),
        "std_dev": round(sd, 3),
        "variance": round(var, 3),
        "min": min(nums),
        "max": max(nums),
        "Q1": q1,
        "Q3": q3,
        "IQR": round(q3 - q1, 3),
    }


def linear_regression(xs, ys):
    n = min(len(xs), len(ys))
    if n < 2:
        return None
    mx = sum(xs[:n]) / n
    my = sum(ys[:n]) / n
    num = sum((xs[i] - mx) * (ys[i] - my) for i in range(n))
    den_x = sum((xs[i] - mx) ** 2 for i in range(n))
    den_y = sum((ys[i] - my) ** 2 for i in range(n))
    if den_x == 0 or den_y == 0:
        return None
    slope = num / den_x
    intercept = my - slope * mx
    r = num / math.sqrt(den_x * den_y)
    return {"slope": round(slope, 4), "intercept": round(intercept, 4), "r": round(r, 4), "r2": round(r * r, 4)}


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("الاستخدام: python3 tiaret_analytics_engine.py offers_public_XXXX.csv")
        sys.exit(0)
    path = Path(sys.argv[1])
    all_rows, tiaret_rows = parse_offers_csv(str(path))
    print(f"الإجمالي الوطني: {len(all_rows)} | عروض ولاية تيارت: {len(tiaret_rows)}")
    inst_counts = Counter()
    for r in tiaret_rows:
        for k, v in r.items():
            if v and ("مؤسسة" in str(k) or "etab" in str(k).lower() or "inst" in str(k).lower()):
                inst_counts[str(v).strip()[:45]] += 1
                break
    print("إحصاءات المؤسسات (SPSS-style):", descriptive_stats(list(inst_counts.values())))
