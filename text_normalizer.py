import re


def normalize_text(text: str) -> str:
    s = str(text or "").strip().lower()
    s = re.sub(r"[\u064b-\u065f\u0670\u0640]", "", s)
    s = s.replace("أ", "ا").replace("إ", "ا").replace("آ", "ا").replace("ة", "ه").replace("ى", "ي")
    return re.sub(r"\s+", " ", s)
