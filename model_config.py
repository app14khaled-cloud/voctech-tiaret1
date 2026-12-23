from dataclasses import dataclass


@dataclass
class OmegaModelConfig:
    vocab_size: int = 8192
    d_model: int = 384
    n_layers: int = 6
    n_heads: int = 6
    d_ff: int = 1536
    ctx_len: int = 512
    dropout: float = 0.1

    def estimate_params(self) -> int:
        emb = (self.vocab_size + self.ctx_len) * self.d_model
        per_layer = (4 * self.d_model * self.d_model) + (2 * self.d_model * self.d_ff) + (4 * self.d_model)
        head = self.d_model * self.vocab_size
        return emb + self.n_layers * per_layer + head
