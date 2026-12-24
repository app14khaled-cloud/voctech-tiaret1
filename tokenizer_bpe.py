"""
OMEGA-0 Language Engine: Real Byte-Level BPE Tokenizer built from scratch.
Handles Arabic Fusha, Algerian Darija, French, English, digits & administrative terms
with zero out-of-vocabulary failures (byte fallback covers all UTF-8).
"""
from __future__ import annotations
import json
from collections import Counter
from pathlib import Path
from typing import Dict, List, Tuple


class ByteBPETokenizer:
    def __init__(self, vocab_size: int = 512):
        if vocab_size < 259:
            raise ValueError("vocab_size must be >= 259 (256 bytes + 3 special tokens)")
        self.vocab_size = vocab_size
        self.merges: List[Tuple[int, int]] = []
        self.merge_ranks: Dict[Tuple[int, int], int] = {}
        self.special_tokens = {"<PAD>": 256, "<BOS>": 257, "<EOS>": 258}
        self.vocab: Dict[int, bytes] = {i: bytes([i]) for i in range(256)}
        for tok, tid in self.special_tokens.items():
            self.vocab[tid] = tok.encode("utf-8")

    @staticmethod
    def _get_pair_counts(seq: List[int]) -> Counter:
        counts = Counter()
        for i in range(len(seq) - 1):
            counts[(seq[i], seq[i + 1])] += 1
        return counts

    @staticmethod
    def _merge_pair(seq: List[int], pair: Tuple[int, int], new_id: int) -> List[int]:
        out: List[int] = []
        i = 0
        n = len(seq)
        a, b = pair
        while i < n:
            if i + 1 < n and seq[i] == a and seq[i + 1] == b:
                out.append(new_id)
                i += 2
            else:
                out.append(seq[i])
                i += 1
        return out

    def train(self, text: str) -> Dict[str, int]:
        ids = list(text.encode("utf-8"))
        num_merges = self.vocab_size - 259
        next_id = 259
        self.merges = []
        self.merge_ranks = {}
        for step in range(num_merges):
            counts = self._get_pair_counts(ids)
            if not counts:
                break
            best_pair, freq = counts.most_common(1)[0]
            if freq < 2:
                break
            ids = self._merge_pair(ids, best_pair, next_id)
            self.merges.append(best_pair)
            self.merge_ranks[best_pair] = step
            self.vocab[next_id] = self.vocab[best_pair[0]] + self.vocab[best_pair[1]]
            next_id += 1
        return {"raw_bytes": len(text.encode("utf-8")), "compressed_tokens": len(ids), "learned_merges": len(self.merges), "vocab_used": next_id}

    def encode(self, text: str, add_bos: bool = False, add_eos: bool = False) -> List[int]:
        ids = list(text.encode("utf-8"))
        while len(ids) >= 2:
            pairs = [(self.merge_ranks[(ids[i], ids[i + 1])], (ids[i], ids[i + 1])) for i in range(len(ids) - 1) if (ids[i], ids[i + 1]) in self.merge_ranks]
            if not pairs:
                break
            rank, best = min(pairs, key=lambda x: x[0])
            new_id = 259 + rank
            ids = self._merge_pair(ids, best, new_id)
        if add_bos:
            ids = [self.special_tokens["<BOS>"]] + ids
        if add_eos:
            ids = ids + [self.special_tokens["<EOS>"]]
        return ids

    def decode(self, ids: List[int]) -> str:
        raw = bytearray()
        for tid in ids:
            if tid in self.special_tokens.values():
                continue
            raw.extend(self.vocab.get(tid, b""))
        return raw.decode("utf-8", errors="replace")

    def save(self, path: str | Path) -> None:
        p = Path(path)
        payload = {"vocab_size": self.vocab_size, "merges": [list(m) for m in self.merges]}
        p.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

    @classmethod
    def load(cls, path: str | Path) -> "ByteBPETokenizer":
        data = json.loads(Path(path).read_text(encoding="utf-8"))
        tok = cls(vocab_size=data["vocab_size"])
        for step, pair_list in enumerate(data["merges"]):
            pair = (pair_list[0], pair_list[1])
            new_id = 259 + step
            tok.merges.append(pair)
            tok.merge_ranks[pair] = step
            tok.vocab[new_id] = tok.vocab[pair[0]] + tok.vocab[pair[1]]
        return tok
