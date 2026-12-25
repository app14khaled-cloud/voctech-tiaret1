import torch.nn as nn
import torch.nn.functional as F
from .model_config import OmegaModelConfig
from .embeddings import OmegaEmbeddings
from .normalization import OmegaRMSNorm
from .attention import CausalMultiHeadAttention


class OmegaBlock(nn.Module):
    def __init__(self, cfg: OmegaModelConfig):
        super().__init__()
        self.ln1 = OmegaRMSNorm(cfg.d_model)
        self.attn = CausalMultiHeadAttention(cfg.d_model, cfg.n_heads, cfg.ctx_len, cfg.dropout)
        self.ln2 = OmegaRMSNorm(cfg.d_model)
        self.ff = nn.Sequential(
            nn.Linear(cfg.d_model, cfg.d_ff),
            nn.GELU(),
            nn.Linear(cfg.d_ff, cfg.d_model),
            nn.Dropout(cfg.dropout),
        )

    def forward(self, x):
        x = x + self.attn(self.ln1(x))
        x = x + self.ff(self.ln2(x))
        return x


class OmegaTransformer(nn.Module):
    def __init__(self, cfg: OmegaModelConfig):
        super().__init__()
        self.cfg = cfg
        self.emb = OmegaEmbeddings(cfg.vocab_size, cfg.d_model, cfg.ctx_len, cfg.dropout)
        self.blocks = nn.ModuleList([OmegaBlock(cfg) for _ in range(cfg.n_layers)])
        self.ln_f = OmegaRMSNorm(cfg.d_model)
        self.head = nn.Linear(cfg.d_model, cfg.vocab_size, bias=False)

    def forward(self, idx, targets=None):
        x = self.emb(idx)
        for blk in self.blocks:
            x = blk(x)
        logits = self.head(self.ln_f(x))
        loss = None
        if targets is not None:
            loss = F.cross_entropy(logits.view(-1, logits.size(-1)), targets.view(-1))
        return logits, loss
