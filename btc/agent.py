from concurrent.futures import ProcessPoolExecutor
from functools import partial
from types import SimpleNamespace
import numpy as np
import pandas as pd
import torch
from torch import nn
from btc.coins import BARS, history
from btc.portfolio import COST, limit, save_brains
from btc.signals import extras, prepare

SEEDS = range(10)
WORKERS = 4  # brains that learn at the same time, each on one core
FEAR = 3.0  # how much losses hurt compared with gains
UNSEEN = pd.Timedelta(days=67)  # the newest days stay unseen, for the weekly contest


class Policy(nn.Module):
    def __init__(self, inputs):
        super().__init__()
        self.body = nn.Sequential(nn.Linear(inputs + 1, 32), nn.Tanh(), nn.Linear(32, 16), nn.Tanh())
        self.coin, self.cash = nn.Linear(16, 1), nn.Linear(16, 1)

    def forward(self, x, held, ok, vol):
        h = self.body(torch.cat([x, held[..., None]], -1))
        coin = self.coin(h)[..., 0].masked_fill(~ok, -1e9)
        points = torch.cat([self.cash(h.mean(-2)), coin], -1)
        return limit(torch.softmax(points, -1)[..., 1:], vol)


def learn(d, rows, seed, updates=400, batch=128, steps=5 * BARS):
    torch.manual_seed(seed)
    x, vol, growth = (torch.as_tensor(a, dtype=torch.float32) for a in (d.x, d.vol, d.growth))
    ok = torch.tensor(d.ok)
    policy = Policy(x.shape[2])
    optimizer = torch.optim.AdamW(policy.parameters(), lr=1e-3, weight_decay=1e-2)
    for _ in range(updates):
        start = int(rows[0]) + torch.randint(0, len(rows) - steps, (batch,))  # 128 random 5-day periods
        held = torch.rand(batch, x.shape[1]) * ok[start]
        held = held / held.sum(-1, keepdim=True).clamp(min=1.0)
        rewards = []
        for s in range(steps):
            i = start + s
            new = policy(x[i], held, ok[i], vol[i])
            after = new * growth[i]
            total = 1 - new.sum(-1) + after.sum(-1)
            rewards.append(torch.log(total) + torch.log1p(-COST * (new - held).abs().sum(-1)))
            held = after / total[:, None]
        reward = torch.stack(rewards)
        loss = -1000 * (reward.mean() - FEAR * reward.clamp(max=0).pow(2).mean())
        optimizer.zero_grad()
        loss.backward()
        nn.utils.clip_grad_norm_(policy.parameters(), 1.0)
        optimizer.step()
    return {key: v.detach().numpy().copy() for key, v in policy.state_dict().items()}


def learn_all(d, rows, text="brain"):
    """Ten brains. A network this small is much faster on one core, so several can learn side by side."""
    small = SimpleNamespace(ok=d.ok, **{k: getattr(d, k).astype("float32") for k in ("x", "vol", "growth")})
    brains = []
    with ProcessPoolExecutor(WORKERS, initializer=torch.set_num_threads, initargs=(1,)) as pool:
        for brain in pool.map(partial(learn, small, rows), SEEDS):
            brains.append(brain)
            print(f"{text} {len(brains)} of {len(SEEDS)} is ready", flush=True)
    return brains


def usable(d, before):
    return np.flatnonzero(d.ok.any(axis=1) & (d.times < pd.Timestamp(before)))


if __name__ == "__main__":
    t = history()
    d = prepare(t, extras(t["close"].index))
    save_brains(learn_all(d, usable(d, d.times[-1] - UNSEEN)))
    print("saved in data/agent.npz")
