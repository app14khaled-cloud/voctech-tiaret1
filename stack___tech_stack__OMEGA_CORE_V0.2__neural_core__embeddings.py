import torch
import torch.nn as nn


class OmegaEmbeddings(nn.Module):
    def __init__(self, vocab_size: int, d_model: int, ctx_len: int, dropout: float = 0.1):
        super().__init__()
        self.tok = nn.Embedding(vocab_size, d_model)
        self.pos = nn.Embedding(ctx_len, d_model)
        self.drop = nn.Dropout(dropout)

    def forward(self, idx):
        B, T = idx.shape
        pos = torch.arange(0, T, dtype=torch.long, device=idx.device)
        return self.drop(self.tok(idx) + self.pos(pos))
