import numpy as np
import pandas as pd
from btc.account import FEE
from btc.coins import BARS
from btc.config import ROOT

COST = FEE + 0.0005   # fee plus a small price gap
MAX_COIN = 0.35       # most of the account in one coin
RISK = 0.30           # largest expected yearly swing of the account
MIN_CHANGE = 0.02     # smaller changes are skipped
MAX_LOSS, PAUSE_DAYS = 0.25, 30
NO_STOP = {"hold_btc", "equal"}  # comparisons only
GATE_CHANGE, AGREE, WAIT_HOURS = 0.05, 0.8, 24  # what a trade of the agent needs
BRAINS = ROOT / "data" / "agent.npz"


# ---------- risk limits and simple rules ----------

def limit(w, vol):
    """Hard risk limits. Works for numpy and torch."""
    w = w.clip(max=MAX_COIN)
    scale = (RISK / ((w * vol).sum(-1) + 1e-9)).clip(max=1.0)
    return w * scale[..., None]


def share(raw):
    return raw / np.maximum(raw.sum(axis=1, keepdims=True), 1e-9)


def markowitz(t, days=90):
    """Best return for the risk, recalculated every Monday."""
    moves = t["close"].pct_change(fill_method=None)
    w = pd.DataFrame(np.nan, index=moves.index, columns=moves.columns)
    for day in moves.index[(moves.index.dayofweek == 0) & (moves.index.hour == 0)]:
        past = moves.loc[:day].tail(days * BARS).dropna(axis=1)
        w.loc[day] = 0.0
        if len(past) == days * BARS and past.shape[1]:
            cov = past.cov().to_numpy()
            cov = 0.5 * cov + 0.5 * np.diag(np.diag(cov))  # shrinkage: trust the links between coins less
            best = np.linalg.solve(cov, past.mean().to_numpy()).clip(min=0)
            if best.sum() > 0:
                w.loc[day, past.columns] = best / best.sum()
    return w.ffill().fillna(0.0).to_numpy()


def rules(t, d):
    parity = share(np.where(d.ok, 1 / np.where(d.ok, d.vol, 1.0), 0.0))  # calmer coins get more
    up = np.mean([d.x[:, :, d.names.index(f"move_{n}d")] > 0 for n in (30, 90, 180)], axis=0)
    btc = np.zeros(d.ok.shape)
    btc[:, 0] = d.ok[:, 0]
    return {"hold_btc": btc, "equal": share(d.ok.astype(float)), "risk_parity": limit(parity, d.vol),
            "trend": limit(parity * up, d.vol), "markowitz": limit(markowitz(t), d.vol)}


# ---------- practice account ----------

def simulate(choose, d, rows, cost=COST, max_loss=MAX_LOSS):
    """Trades one account through the chosen hours. choose(i, held) returns the wanted share of each coin."""
    held = np.zeros(d.ok.shape[1])
    value = peak = 1.0
    rest, values, trades = 0, [], 0
    for n, i in enumerate(rows):
        values.append(value)
        if n == rest:
            peak = value
        if n >= rest and value < peak * (1 - max_loss):
            rest = n + PAUSE_DAYS * BARS
        target = choose(i, held) if n >= rest else np.zeros_like(held)
        new = np.where((abs(target - held) >= MIN_CHANGE) | (target == 0), target, held)
        new = new / max(new.sum(), 1.0)
        trades += int((abs(new - held) > 1e-6).sum())
        after = new * d.growth[i]
        total = 1 - new.sum() + after.sum()
        value *= (1 - cost * abs(new - held).sum()) * total
        held, peak = after / total, max(peak, value)
    out = pd.Series(values, index=d.times[rows])
    out.attrs["trades_a_month"] = trades / (len(rows) / (30 * BARS))
    return out


def score(values):
    r = np.log(values).diff().dropna()
    days = values.resample("1D").last().pct_change().dropna()
    return {"sharpe": r.mean() / r.std() * np.sqrt(365 * BARS) if r.std() > 0 else 0.0,
            "profit_pct": (values.iloc[-1] - 1) * 100,
            "worst_fall_pct": (values / values.cummax() - 1).min() * 100,
            "bad_day_pct": days[days <= days.quantile(0.05)].mean() * 100,
            "trades_a_month": values.attrs.get("trades_a_month", 0.0)}


# ---------- the agent's brains and its gate ----------

def votes(brains, x, held, ok, vol):
    """One row of wanted shares for each brain. It needs only numpy."""
    choices = []
    for b in brains:
        h = np.column_stack([x, held])
        h = np.tanh(h @ b["body.0.weight"].T + b["body.0.bias"])
        h = np.tanh(h @ b["body.2.weight"].T + b["body.2.bias"])
        coin = np.where(ok, (h @ b["coin.weight"].T + b["coin.bias"])[:, 0], -1e9)
        cash = h.mean(axis=0) @ b["cash.weight"].T + b["cash.bias"]
        points = np.concatenate([cash, coin])
        e = np.exp(points - points.max())
        choices.append(limit((e / e.sum())[1:], vol))
    return np.array(choices)


def gate(choices, held, hours):
    """Lets a trade through only with a good reason. hours = time since each coin last traded."""
    target = choices.mean(axis=0)
    target = np.where(target < 0.01, 0.0, target)
    change = target - held
    agree = (np.sign(choices - held) == np.sign(change)).mean(axis=0)
    closing = (target == 0) & (held > 0)
    why = np.select([(abs(change) < GATE_CHANGE) & ~closing, agree < AGREE, (change > 0) & (hours < WAIT_HOURS)],
                    ["change too small", "brains disagree", "traded too recently"], default="go")
    new = np.where(why == "go", target, held)
    kept = np.minimum(new, held)
    buys, room = new - kept, max(1 - kept.sum(), 0.0)
    if buys.sum() > room:
        buys = buys * room / buys.sum()
    return kept + buys, agree, why


class Trader:
    """The agent behind its gate, as used in the exam."""

    def __init__(self, ask):
        self.ask, self.last = ask, None

    def __call__(self, i, held):
        if self.last is None:
            self.last = np.full(len(held), -10**6)
        target, _, _ = gate(self.ask(i, held), held, (i - self.last) * 24 / BARS)
        self.last[target != held] = i
        return target


def save_brains(brains):
    np.savez(BRAINS, **{f"{n}_{key}": v for n, b in enumerate(brains) for key, v in b.items()})


def load_brains():
    brains = {}
    with np.load(BRAINS) as saved:
        for name in saved.files:
            n, key = name.split("_", 1)
            brains.setdefault(n, {})[key] = saved[name]
    return list(brains.values())
