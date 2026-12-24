#!/usr/bin/env python3
"""
تيارت PROGRES ERP — V2.2 · أداة بناء الحزمة المحلية الموثّقة (دون أي حشو أو تلاعب)
---------------------------------------------------------------------------------
الهدف:
  1. دمج مجلد ملفاتك الحقيقية (PDF المراسيم، ملفات CSV من takwin.dz، أو نموذج ذكاء اصطناعي محلي)
     مع حزمة تيارت PROGRES ERP V2.2 في أرشيف ZIP مسطّح أو منظّم متوافق مع WinRAR.
  2. (اختياري) سحب لقطات HTML حقيقية من الصفحات العامة الموثّقة فقط (rnfc.dz و kafaa.work).
  3. توليد ملف manifest_sha256.json يحتوي على البصمة الحقيقية والحجم الفعلي لكل ملف.
  لا يضيف هذا السكربت أي بايتات وهمية أو ملفات مكررة مطلقاً.
"""

import hashlib
import json
import os
import sys
import urllib.request
import zipfile
from datetime import datetime, timezone
from pathlib import Path

VERIFIED_PUBLIC_URLS = {
    "rnfc_secteurs_fr.html": "https://rnfc.dz/fr/secteurs",
    "rnfc_qualifiante_fr.html": "https://rnfc.dz/fr/explore?type=qualifiante",
    "rnfc_ep_fr.html": "https://rnfc.dz/fr/explore?type=Enseignement%20professionnel",
    "kafaa_wilayas_ar.html": "https://kafaa.work/ar/tawjih/wilayas",
}


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest().upper()


def fetch_public_snapshots(target_dir: Path) -> list[Path]:
    target_dir.mkdir(parents=True, exist_ok=True)
    saved = []
    headers = {"User-Agent": "Mozilla/5.0 (Tiaret-PROGRES-ERP-V2.2)"}
    for filename, url in VERIFIED_PUBLIC_URLS.items():
        dest = target_dir / filename
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=20) as resp:
                data = resp.read()
            dest.write_bytes(data)
            saved.append(dest)
            print(f"[✓] تم حفظ اللقطة: {filename} ({len(data):,} بايت)")
        except Exception as exc:
            print(f"[!] تعذّر الوصول إلى {url}: {exc}")
    return saved


def build_verified_pack(
    base_zip: Path,
    extra_dir: Path | None,
    output_zip: Path,
    flat: bool = True,
    fetch_web: bool = False,
) -> None:
    if not base_zip.exists():
        raise FileNotFoundError(f"الحزمة الأساسية غير موجودة: {base_zip}")

    extra_files: list[Path] = []
    if extra_dir and extra_dir.exists():
        for p in sorted(extra_dir.rglob("*")):
            if p.is_file():
                extra_files.append(p)

    snapshot_dir = output_zip.parent / "_snapshots_tmp"
    if fetch_web:
        extra_files.extend(fetch_public_snapshots(snapshot_dir))

    manifest_entries = []
    seen_names = set()
    total_raw = 0

    def unique_arcname(name: str) -> str:
        clean = name.replace("\\", "/").lstrip("/")
        if flat:
            clean = clean.replace("/", "__")
        stem, suffix = os.path.splitext(clean)
        cand = clean
        idx = 2
        while cand in seen_names:
            cand = f"{stem}_{idx}{suffix}"
            idx += 1
        seen_names.add(cand)
        return cand

    with zipfile.ZipFile(output_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zout:
        # 1. Include all verified files from base V2.2 zip
        with zipfile.ZipFile(base_zip, "r") as zin:
            for info in zin.infolist():
                if info.is_dir():
                    continue
                data = zin.read(info.filename)
                arc = unique_arcname(info.filename)
                zout.writestr(arc, data)
                total_raw += len(data)
                manifest_entries.append({
                    "file": arc,
                    "bytes": len(data),
                    "sha256": hashlib.sha256(data).hexdigest().upper(),
                    "source": base_zip.name,
                })

        # 2. Include real local heavy files (PDFs, CSVs, GGUF models, etc.)
        for p in extra_files:
            rel = str(p.relative_to(extra_dir)) if extra_dir and p.is_relative_to(extra_dir) else p.name
            arc = unique_arcname(rel)
            data_size = p.stat().st_size
            zout.write(p, arcname=arc)
            total_raw += data_size
            manifest_entries.append({
                "file": arc,
                "bytes": data_size,
                "sha256": sha256_file(p),
                "source": "local_asset" if extra_dir and p.is_relative_to(extra_dir) else "web_snapshot",
            })

        # 3. Write real SHA-256 verification manifest
        manifest = {
            "app": "TIARET PROGRES ERP V2.2",
            "createdAt": datetime.now(timezone.utc).isoformat(),
            "flat": flat,
            "fileCount": len(manifest_entries),
            "totalRawBytes": total_raw,
            "totalRawMB": round(total_raw / (1024 * 1024), 2),
            "files": manifest_entries,
        }
        zout.writestr("manifest_sha256.json", json.dumps(manifest, ensure_ascii=False, indent=2).encode("utf-8"))

    # Cleanup temporary snapshot folder
    if snapshot_dir.exists():
        for p in snapshot_dir.iterdir():
            p.unlink(missing_ok=True)
        snapshot_dir.rmdir()

    # Strict CRC verification
    with zipfile.ZipFile(output_zip, "r") as zchk:
        bad = zchk.testzip()
        if bad is not None:
            raise RuntimeError(f"فشل فحص CRC للملف: {bad}")

    zip_mb = output_zip.stat().st_size / (1024 * 1024)
    print(
        f"\n[✓] اكتمل البناء بنجاح: {output_zip}\n"
        f"    عدد الملفات: {len(manifest_entries) + 1}\n"
        f"    الحجم الأصلي الحقيقي: {total_raw / (1024 * 1024):.2f} MB\n"
        f"    الحجم المضغوط (WinRAR/ZIP): {zip_mb:.2f} MB\n"
        f"    فحص CRC: سليم"
    )


if __name__ == "__main__":
    base = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("TIARET_PROGRES_ERP_V2_2_ALL_80_FLAT.zip")
    extra = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("./my_real_assets")
    out = Path(sys.argv[3]) if len(sys.argv) > 3 else Path("TIARET_PROGRES_ERP_VERIFIED_BUNDLE.zip")
    fetch = "--fetch-web" in sys.argv
    build_verified_pack(base, extra if extra.exists() else None, out, flat=True, fetch_web=fetch)
