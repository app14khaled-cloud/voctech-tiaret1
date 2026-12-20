import hashlib
import io
import json
import os
import re
import tempfile
import time
from datetime import datetime, timezone
from urllib.error import HTTPError, URLError
from urllib.parse import urlparse
from urllib.request import Request, urlopen

from pypdf import PdfReader

SOURCES_FILE = "laws_sources.json"
OUT_FILE = "laws_db.json"
MAX_DOWNLOAD_BYTES = 50 * 1024 * 1024
MAX_PAGES = 120
MAX_TEXT_CHARS = 180_000
ARTICLE_RE = re.compile(
    r"(?:^|\n)\s*((?:المادة|المادّة|مادة|Art(?:icle)?\.?)\s*\d+[^\n:]*)",
    re.IGNORECASE
)


def split_articles(text: str):
    txt = (text or "").replace("\r", "")
    matches = list(ARTICLE_RE.finditer(txt))
    if not matches:
        return []
    arts = []
    for i, match in enumerate(matches):
        start = match.start()
        end = matches[i + 1].start() if i + 1 < len(matches) else len(txt)
        heading = match.group(1).strip()
        num_match = re.search(r"\d+", heading)
        num = num_match.group(0) if num_match else str(i + 1)
        arts.append({"num": num, "heading": heading, "body": txt[start:end].strip()})
    return arts[:350]


def validate_source_url(url: str):
    parsed = urlparse(url)
    host = (parsed.hostname or "").lower()
    if parsed.scheme != "https" or not (host == "joradp.dz" or host.endswith(".joradp.dz")):
        raise ValueError("مصدر غير مسموح: يجب أن يكون رابط HTTPS من نطاق joradp.dz")


def download_pdf(url: str) -> bytes:
    validate_source_url(url)
    request = Request(
        url,
        headers={"User-Agent": "Mozilla/5.0 (compatible; VoctechTiaretLawSync/2.0)", "Accept": "application/pdf"}
    )
    last_error = None
    for attempt in range(3):
        try:
            with urlopen(request, timeout=45) as response:
                content_length = response.headers.get("Content-Length")
                if content_length and int(content_length) > MAX_DOWNLOAD_BYTES:
                    raise ValueError(f"حجم PDF يتجاوز {MAX_DOWNLOAD_BYTES} بايت")
                data = response.read(MAX_DOWNLOAD_BYTES + 1)
            if len(data) > MAX_DOWNLOAD_BYTES:
                raise ValueError(f"حجم PDF يتجاوز {MAX_DOWNLOAD_BYTES} بايت")
            if not data.startswith(b"%PDF-"):
                raise ValueError("استجابة المصدر ليست ملف PDF صالحاً")
            return data
        except (HTTPError, URLError, TimeoutError, OSError, ValueError) as exc:
            last_error = exc
            if isinstance(exc, ValueError) and "يتجاوز" in str(exc):
                break
            if attempt < 2:
                time.sleep(2 ** attempt)
    raise RuntimeError(f"فشل تنزيل المصدر بعد المحاولات: {last_error}")


def extract_pdf(url: str):
    data = download_pdf(url)
    reader = PdfReader(io.BytesIO(data))
    page_count = len(reader.pages)
    pages = []
    for page in reader.pages[:MAX_PAGES]:
        pages.append(page.extract_text() or "")
    full_text = "\n".join(pages)
    return {
        "fullText": full_text[:MAX_TEXT_CHARS],
        "articles": split_articles(full_text),
        "pageCount": page_count,
        "downloadedBytes": len(data),
        "sha256": hashlib.sha256(data).hexdigest(),
        "truncated": len(full_text) > MAX_TEXT_CHARS or page_count > MAX_PAGES,
    }


def main():
    if not os.path.exists(SOURCES_FILE):
        print("No laws_sources.json found.")
        return

    with open(SOURCES_FILE, "r", encoding="utf-8") as file:
        sources = json.load(file)

    if not isinstance(sources, list):
        raise ValueError("laws_sources.json must contain a JSON array.")

    docs = []
    failed = []
    today = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    for source in sources:
        url = str(source.get("url", "")).strip()
        if not url:
            continue
        try:
            print(f"Fetching {source.get('ref')} -> {url}")
            extracted = extract_pdf(url)
            docs.append({
                "id": source.get("id") or source.get("ref"),
                "ref": source.get("ref", ""),
                "title": source.get("title", ""),
                "sourceUrl": url,
                **extracted,
                "savedAt": today,
            })
            print(
                f"  OK: {extracted['pageCount']} pages, "
                f"{len(extracted['fullText'])} extracted chars, "
                f"{len(extracted['articles'])} articles"
            )
        except Exception as exc:
            failed.append({"ref": source.get("ref", ""), "url": url, "error": str(exc)[:300]})
            print(f"  WARN failed {url}: {exc}")

    # Preserve the last successful indexed copy for sources that temporarily fail.
    if failed and os.path.exists(OUT_FILE):
        try:
            with open(OUT_FILE, "r", encoding="utf-8") as file:
                previous = json.load(file)
            previous_docs = {
                str(doc.get("id") or doc.get("ref")): doc
                for doc in previous.get("docs", [])
                if isinstance(doc, dict)
            }
            successful_ids = {str(doc.get("id") or doc.get("ref")) for doc in docs}
            for failed_source in failed:
                ref = str(failed_source.get("ref", ""))
                matching_id = next(
                    (str(source.get("id") or source.get("ref")) for source in sources
                     if str(source.get("ref", "")) == ref),
                    ref
                )
                old_doc = previous_docs.get(matching_id)
                if old_doc and matching_id not in successful_ids:
                    preserved = dict(old_doc)
                    preserved["syncStatus"] = "stale"
                    preserved["lastFailedSyncAt"] = today
                    preserved["lastSyncError"] = failed_source.get("error", "")
                    docs.append(preserved)
        except Exception as exc:
            print(f"WARN: could not merge previous index: {exc}")

    if not docs:
        print("No documents were downloaded successfully; preserving the previous laws_db.json.")
        return

    payload = {
        "updatedAt": today,
        "count": len(docs),
        "freshCount": sum(1 for doc in docs if doc.get("syncStatus") != "stale"),
        "staleCount": sum(1 for doc in docs if doc.get("syncStatus") == "stale"),
        "failedCount": len(failed),
        "failedSources": failed,
        "docs": docs,
        "notice": "النص مستخرج آلياً من ملفات PDF؛ يجب مراجعة المصدر الرسمي، وقد لا يظهر النص في الصفحات المصورة. قد تبقى نسخة سابقة لبعض المصادر عند فشل التنزيل.",
    }

    directory = os.path.dirname(os.path.abspath(OUT_FILE))
    fd, temp_path = tempfile.mkstemp(prefix="laws_db_", suffix=".tmp", dir=directory)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as file:
            json.dump(payload, file, ensure_ascii=False)
        os.replace(temp_path, OUT_FILE)
    finally:
        if os.path.exists(temp_path):
            os.remove(temp_path)

    print(f"Wrote {OUT_FILE}: {len(docs)} documents, {len(failed)} failed sources.")


if __name__ == "__main__":
    main()
