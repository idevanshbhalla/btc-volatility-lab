from types import SimpleNamespace
import numpy as np
import pandas as pd
from btc.coins import BARS


def ratio(table, short, long):
    return np.log(table.rolling(short * BARS).mean() / table.rolling(long * BARS).mean()).clip(-2, 2)


def signals(t):
    close = t["close"]
    price = np.log(close)
    swing = price.diff().ewm(halflife=20 * BARS, min_periods=60 * BARS).std()
    out = {}
    for days in (1, 7, 30, 90, 180):  # momentum, measured against the coin's normal swing
        n = days * BARS
        out[f"move_{days}d"] = (price.diff(n) / (swing * np.sqrt(n))).clip(-3, 3)
    out["fall"] = ((price - price.rolling(90 * BARS).max()) / (swing * np.sqrt(90 * BARS))).clip(-3, 0)
    out["swing_change"] = np.log(swing / swing.rolling(90 * BARS).mean()).clip(-2, 2)
    out["range_change"] = ratio(np.log(t["high"] / t["low"]), 3, 30)
    out["volume_change"] = ratio(t["volume"], 7, 30)
    out["strength"] = out["move_30d"].rank(axis=1, pct=True) - 0.5  # compared with the other coins
    out["btc_move"] = pd.DataFrame({c: out["move_30d"]["btc"] for c in close})
    return out, swing * np.sqrt(365 * BARS)


def prepare(t):
    found, vol = signals(t)
    x = np.stack([s.to_numpy(float) for s in found.values()], axis=2)
    vol = vol.to_numpy(float)
    ok = np.isfinite(x).all(axis=2) & np.isfinite(vol)
    growth = (t["close"].shift(-1) / t["close"]).fillna(1.0).to_numpy()  # only for scoring, never shown
EXTRAS = ["vix", "nasdaq_5d", "dollar_5d", "gold_5d", "real_rate_20d", "days_to_fed",
          "netflow_7d", "mvrv", "wiki_ratio", "policy_7d", "geopolitical_7d", "news_ratio", "news_tone_7d"]


def ratio(table, short, long):
    return np.log(table.rolling(short * BARS).mean() / table.rolling(long * BARS).mean()).clip(-2, 2)


def signals(t):
    close = t["close"]
    price = np.log(close)
    swing = price.diff().ewm(halflife=20 * BARS, min_periods=60 * BARS).std()
    out = {}
    for days in (1, 7, 30, 90, 180):  # momentum, measured against the coin's normal swing
        n = days * BARS
        out[f"move_{days}d"] = (price.diff(n) / (swing * np.sqrt(n))).clip(-3, 3)
    out["fall"] = ((price - price.rolling(90 * BARS).max()) / (swing * np.sqrt(90 * BARS))).clip(-3, 0)
    out["swing_change"] = np.log(swing / swing.rolling(90 * BARS).mean()).clip(-2, 2)
    out["range_change"] = ratio(np.log(t["high"] / t["low"]), 3, 30)
    out["volume_change"] = ratio(t["volume"], 7, 30)
    out["strength"] = out["move_30d"].rank(axis=1, pct=True) - 0.5  # compared with the other coins
    out["btc_move"] = pd.DataFrame({c: out["move_30d"]["btc"] for c in close})
    return out, swing * np.sqrt(365 * BARS)


def extras(times):
    """Daily numbers, compared with their own past year. 0 means normal or missing."""
    if not EXTRAS:
        return None
    from btc.features import load_features
    f = load_features()[EXTRAS]
    year = f.rolling(365, min_periods=180)
    z = ((f - year.mean()) / year.std()).clip(-3, 3)
    z.index = (z.index + pd.Timedelta(days=1)).as_unit(times.unit)  # known once the day is over
    return z.reindex(times, method="ffill", limit=72).fillna(0.0)


def prepare(t, extra=None):
    found, vol = signals(t)
    x = np.stack([s.to_numpy(float) for s in found.values()], axis=2)
    vol = vol.to_numpy(float)
    ok = np.isfinite(x).all(axis=2) & np.isfinite(vol)
    x, names = np.where(ok[:, :, None], x, 0.0), list(found)
    if extra is not None:  # the same market-wide numbers for every coin
        x = np.concatenate([x, np.repeat(extra.to_numpy(float)[:, None, :], x.shape[1], axis=1)], axis=2)
        names += list(extra)
    growth = (t["close"].shift(-1) / t["close"]).fillna(1.0).to_numpy()  # only for scoring, never shown
    return SimpleNamespace(times=t["close"].index, names=names, ok=ok, growth=growth,
                           x=x, vol=np.where(ok, vol, 0.0))
