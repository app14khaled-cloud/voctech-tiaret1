import io
import json
import os
import re
import urllib.request
from datetime import datetime
from pypdf import PdfReader

SOURCES_FILE = "laws_sources.json"
OUT_FILE = "laws_db.json"

ARTICLE_RE = re.compile(r"(?:^|\n)\s*((?:المادة|المادّة|مادة|Art(?:icle)?\.?)\s*\d+[^\n:]*)", re.IGNORECASE)

def split_articles(text: str):
    txt = (text or "").replace("\r", "")
    matches = list(ARTICLE_RE.finditer(txt))
    if not matches:
        return []
    arts = []
    for i, m in enumerate(matches):
        start = m.start()
        end = matches[i + 1].start() if i + 1 < len(matches) else len(txt)
        heading = m.group(1).strip()
        num_m = re.search(r"\d+", heading)
        num = num_m.group(0) if num_m else str(i + 1)
        arts.append({"num": num, "heading": heading, "body": txt[start:end].strip()})
    return arts[:350]

def fetch_pdf_text(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; VoctechTiaretLawSync/1.0)"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        data = resp.read()
    reader = PdfReader(io.BytesIO(data))
    pages = []
    for page in reader.pages[:120]:
        pages.append(page.extract_text() or "")
    return "\n".join(pages)

def main():
    if not os.path.exists(SOURCES_FILE):
        print("No laws_sources.json found.")
        return
    with open(SOURCES_FILE, "r", encoding="utf-8") as f:
        sources = json.load(f)

    docs = []
    today = datetime.utcnow().strftime("%Y-%m-%d")
    for src in sources:
        url = src.get("url", "").strip()
        if not url:
            continue
        try:
            print(f"Fetching {src.get('ref')} -> {url}")
            full_text = fetch_pdf_text(url)
            articles = split_articles(full_text)
            docs.append({
                "id": src.get("id") or src.get("ref"),
                "ref": src.get("ref", ""),
                "title": src.get("title", ""),
                "sourceUrl": url,
                "fullText": full_text[:180000],
                "articles": articles,
                "savedAt": today
            })
            print(f"  OK: {len(full_text)} chars, {len(articles)} articles")
        except Exception as exc:
            print(f"  WARN failed {url}: {exc}")

    if docs:
        payload = {"updatedAt": today, "count": len(docs), "docs": docs}
        with open(OUT_FILE, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False)
        print(f"Wrote {OUT_FILE} with {len(docs)} documents.")

if __name__ == "__main__":
    main()
