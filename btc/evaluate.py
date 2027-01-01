import sys
import numpy as np
from btc.config import TEST_START, HOLDOUT_START, GAP_DAYS
import pandas as pd
from btc.db import save, query

def test_window():
    if "holdout" in sys.argv:
        return pd.Timestamp(HOLDOUT_START), pd.Timestamp("2100-01-01")
    return pd.Timestamp(TEST_START), pd.Timestamp(HOLDOUT_START)

def walk_forward(f, target, step_days=90):
    start, end = test_window()
    known = f[f[target].notna()]
    while start < min(end, known.index[-1] + pd.Timedelta(days=1)):
        stop = min(start + pd.Timedelta(days = step_days), end)
        train = known[known.index <= start - pd.Timedelta(days=GAP_DAYS)]
        test = known[(known.index >= start) & (known.index < stop)]
        yield train, test
        start = stop

def store(model, target, dates, actual, q50, q10=None, q90=None):
    df = pd.DataFrame({"date" : pd.DatetimeIndex(dates).strftime("%Y-%m-%d"),
                       "q50" : np.asarray(q50, float), "actual" : np.asarray(actual, float)})
    df["q10"] = np.nan if q10 is None else np.asarray(q10, float)
    df["q90"] = np.nan if q90 is None else np.asarray(q90, float)
    df["model"], df["target"] = model, target
    save(df, "backtest")
    print(f"{model:<18}{target:<9}{len(df)} test days saved")

def pinball(actual, predicted, q):
    miss = actual - predicted
    return np.maximum(q * miss, (q - 1) * miss).mean()

def score(df):
    miss = df["actual"] - df["q50"]
    out = {"days": len(df), "MAE": miss.abs().mean()}
    moved = df[df["q50"] != 0]
    if (df["actual"] < 0).any() and len(moved):
        out["direction %"] = (np.sign(moved["q50"]) == np.sign(moved["actual"])).mean() * 100
    if df["q10"].notna().all():
        out["pinball"] = np.mean([pinball(df["actual"], df[c], q)
                                  for c, q in (("q10", .1), ("q50", .5), ("q90", .9))])
        out["inside %"] = df["actual"].between(df["q10"], df["q90"]).mean() * 100
        out["width"] = (df["q90"] - df["q10"]).mean()
    return pd.Series(out)

def leaderboard(target):
    start, end = test_window()
    df = query("SELECT * FROM backtest WHERE target = ? AND date >= ? AND date < ?",
               (target, str(start.date()), str(end.date())))
    shared = df.groupby("date")["model"].nunique()
    df = df[df["date"].isin(shared[shared == df["model"].nunique()].index)]
    table = pd.DataFrame({m: score(g) for m, g in df.groupby("model")}).T
    return table.sort_values("pinball" if "pinball" in table else "MAE")

if __name__ == "__main__":
    pd.set_option("display.width", 120)
    for target in query("SELECT DISTINCT target FROM backtest ORDER BY target")["target"]:
        print(f"\n=== {target} ===")
        print(leaderboard(target).round(4).to_string())

