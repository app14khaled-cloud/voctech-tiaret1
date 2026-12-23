"""Documented citation schema: every knowledge chunk carries provenance."""
from dataclasses import dataclass, asdict
import time
from typing import Dict, Any


@dataclass
class CitedChunk:
    doc_id: str
    text: str
    source: str
    reliability: str  # official | secondary | user_verified
    score: float
    url: str = ""
    indexed_at: float = 0.0

    def __post_init__(self):
        if self.indexed_at == 0.0:
            self.indexed_at = round(time.time(), 3)

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)
