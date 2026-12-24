"""
OMEGA CORE V0.2 Semantic Vector Search (Pure NumPy, zero external DB required).
Uses hybrid Word + Character N-gram (3..5) TF-IDF vectors with L2 normalization
and Cosine Similarity so Arabic/Darija/French morphological variants match cleanly.
Can be swapped later for PostgreSQL + pgvector without changing the interface.
"""
from __future__ import annotations
import math
import re
from collections import Counter
from typing import Dict, List, Tuple
import numpy as np

from language_engine.text_normalizer import normalize_text
from knowledge.citations import CitedChunk


def _strip_ar_prefixes(tok: str) -> str:
    for p in ("وال", "بال", "كال", "فال", "لل", "ال", "و"):
        if tok.startswith(p) and len(tok) - len(p) >= 3:
            return tok[len(p):]
    return tok


def extract_features(text: str) -> List[str]:
    norm = normalize_text(text)
    words = [w for w in re.split(r"[^\w\u0600-\u06ff]+", norm) if len(w) >= 2]
    feats: List[str] = []
    for w in words:
        st = _strip_ar_prefixes(w)
        feats.append(f"w:{w}")
        if st != w:
            feats.append(f"s:{st}")
        padded = f"<{st}>"
        for n in (3, 4, 5):
            if len(padded) >= n:
                for i in range(len(padded) - n + 1):
                    feats.append(f"c:{padded[i:i+n]}")
    return feats


class SemanticVectorIndex:
    def __init__(self):
        self.docs: List[Dict] = []
        self.vocab: Dict[str, int] = {}
        self.idf: np.ndarray | None = None
        self.matrix: np.ndarray | None = None

    def add_document(self, doc_id: str, text: str, source: str, reliability: str = "official", url: str = "") -> None:
        self.docs.append({
            "doc_id": doc_id,
            "text": text,
            "source": source,
            "reliability": reliability,
            "url": url,
            "feats": extract_features(text),
        })

    def build(self) -> int:
        if not self.docs:
            self.matrix = np.zeros((0, 0), dtype=np.float32)
            return 0
        df = Counter()
        vocab: Dict[str, int] = {}
        for d in self.docs:
            uniq = set(d["feats"])
            for feat in uniq:
                df[feat] += 1
                if feat not in vocab:
                    vocab[feat] = len(vocab)
        n_docs = len(self.docs)
        n_feats = len(vocab)
        idf = np.zeros(n_feats, dtype=np.float32)
        for feat, idx in vocab.items():
            idf[idx] = math.log((n_docs + 1.0) / (df[feat] + 1.0)) + 1.0

        mat = np.zeros((n_docs, n_feats), dtype=np.float32)
        for r, d in enumerate(self.docs):
            counts = Counter(d["feats"])
            for feat, c in counts.items():
                col = vocab[feat]
                mat[r, col] = (1.0 + math.log(c)) * idf[col]
            norm = float(np.linalg.norm(mat[r]))
            if norm > 0:
                mat[r] /= norm

        self.vocab = vocab
        self.idf = idf
        self.matrix = mat
        return n_docs

    def search(self, query: str, top_k: int = 5, min_score: float = 0.08) -> List[CitedChunk]:
        if self.matrix is None or len(self.docs) == 0 or self.idf is None:
            return []
        q_feats = extract_features(query)
        if not q_feats:
            return []
        q_vec = np.zeros(len(self.vocab), dtype=np.float32)
        counts = Counter(q_feats)
        for feat, c in counts.items():
            col = self.vocab.get(feat)
            if col is not None:
                q_vec[col] = (1.0 + math.log(c)) * self.idf[col]
        q_norm = float(np.linalg.norm(q_vec))
        if q_norm == 0:
            return []
        q_vec /= q_norm

        scores = self.matrix @ q_vec
        order = np.argsort(-scores)
        results: List[CitedChunk] = []
        for idx in order[:top_k]:
            sc = float(scores[idx])
            if sc < min_score:
                continue
            d = self.docs[int(idx)]
            results.append(CitedChunk(
                doc_id=d["doc_id"],
                text=d["text"],
                source=d["source"],
                reliability=d["reliability"],
                score=round(sc, 4),
                url=d["url"],
            ))
        return results
