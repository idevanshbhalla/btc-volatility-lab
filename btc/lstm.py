import numpy as np
import torch
from torch import nn

from btc.boosting import scale
from btc.config import QUANTILES
from btc.evaluate import walk_forward, store
from btc.features import load_features, feature_names

WINDOW = 30
torch.set_num_threads(4)

class RangeLSTM(nn.Module):
    def __init__(self, n_features, hidden=32):
        super().__init__()
        self.lstm = nn.LSTM(n_features, hidden, batch_first=True)
        self.drop = nn.Dropout(0.2)
        self.out = nn.Linear(hidden, len(QUANTILES))

    def forward(self, x):
        steps, _ = self.lstm(x)
        return self.out(self.drop(steps[:, -1]))


def pinball_loss(predicted, actual):
    q = torch.tensor(QUANTILES)
    miss = actual[:, None] - predicted
    return torch.maximum(q * miss, (q - 1) * miss).mean()


def windows(table, positions):
    return torch.stack([table[p - WINDOW + 1: p + 1] for p in positions])


def train_model(x, y, epochs=60, patience=8):
    cut = int(len(x) * 0.85)
    x_fit, y_fit, x_val, y_val = x[:cut - 7], y[:cut - 7], x[cut:], y[cut:]
    model = RangeLSTM(x.shape[2])
    optimiser = torch.optim.AdamW(model.parameters(), lr=1e-3, weight_decay=1e-3)
    best, best_state, waited = float("inf"), None, 0
    for epoch in range(epochs):
        model.train()
        for batch in torch.randperm(len(x_fit)).split(64):
            optimiser.zero_grad()
            loss = pinball_loss(model(x_fit[batch]), y_fit[batch])
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimiser.step()
        model.eval()
        with torch.no_grad():
            val = pinball_loss(model(x_val), y_val).item()
        if val < best:
            best, waited = val, 0
            best_state = {k: v.clone() for k, v in model.state_dict().items()}
        else:
            waited += 1
            if waited == patience:
                break
    model.load_state_dict(best_state)
    return model.eval()


def backtest(f, target="y_range"):
    torch.manual_seed(42)
    names, size = feature_names(f), scale(f, target)
    dates, actual, bands = [], [], []
    for train, test in walk_forward(f, target, step_days=365):
        mean, std = train[names].mean(), train[names].std()
        table = torch.tensor(((f[names] - mean) / std).clip(-5, 5).values, dtype=torch.float32)
        train_at = f.index.get_indexer(train.index)[WINDOW:]
        test_at = f.index.get_indexer(test.index)
        y = torch.tensor((f[target] / size).values[train_at], dtype=torch.float32)
        model = train_model(windows(table, train_at), y)
        with torch.no_grad():
            raw = model(windows(table, test_at)).numpy()
        bands.append(np.sort(raw, axis=1) * size[test.index].values[:, None])
        dates += list(test.index)
        actual += list(test[target])
        print("trained up to", train.index[-1].date())
    bands = np.vstack(bands)
    store("lstm", target, dates, actual, bands[:, 1], bands[:, 0], bands[:, 2])


if __name__ == "__main__":
    backtest(load_features())