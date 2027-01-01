"""Write web/data.json, the snapshot the website reads.

Run from the project folder:  uv run --offline python export_web.py
It only reads the database.
"""
import json
import sqlite3
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import statsmodels.api as sm

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))

from btc.config import DB_PATH, HOLDOUT_START, QUANTILES, TEST_START  # noqa: E402
from btc.evaluate import score  # noqa: E402
from btc.features import load_features  # noqa: E402
from btc.harx import harx_inputs  # noqa: E402

OUT = ROOT / "web" / "data.json"
DAY = pd.Timedelta(days=1)


def read(sql):
    with sqlite3.connect(f"file:{DB_PATH.as_posix()}?mode=ro", uri=True) as con:
        return pd.read_sql(sql, con)


def percent(log_range):
    """Turn log(high / low) into how far the high is above the low, in percent."""
    return np.expm1(log_range) * 100


def next_forecast(f):
    x = harx_inputs(f)
    days = f.index[f["y_range"].notna()][29:]
    fitted = sm.OLS(np.log(f.loc[days, "y_range"].clip(lower=1e-4)), x.loc[days]).fit()
    steps = fitted.resid.quantile(QUANTILES).values
    return np.exp(fitted.predict(x.iloc[[-1]]).values[0] + steps)


def table(rows):
    shared = rows.groupby("date")["model"].nunique()
    rows = rows[rows["date"].isin(shared[shared == rows["model"].nunique()].index)]
    out = []
    for name, group in rows.groupby("model"):
        s = score(group)
        out.append({"model": name, "days": int(s["days"]), "mae": round(float(s["MAE"]), 6),
                    "inside": round(s["inside %"], 1),
                    "direction": round(s["direction %"], 1) if "direction %" in s else None})
    return sorted(out, key=lambda r: r["mae"])


def main():
    f = load_features()
    backtest = read("SELECT * FROM backtest")
    prices = read("SELECT date, close FROM prices ORDER BY date").set_index("date")["close"]
    harx = backtest[(backtest["model"] == "harx") & (backtest["target"] == "y_range")].sort_values("date")

    days = []
    for r in harx.itertuples():
        day = (pd.Timestamp(r.date) + DAY).strftime("%Y-%m-%d")  # the day the forecast is for
        days.append([day, *(round(float(percent(v)), 2) for v in (r.q10, r.q50, r.q90, r.actual)), round(prices[day])])

    periods = {"test": backtest[(backtest["date"] >= TEST_START) & (backtest["date"] < HOLDOUT_START)],
               "final": backtest[backtest["date"] >= HOLDOUT_START]}
    low, mid, high = percent(next_forecast(f))
    actual = pd.Series([d[4] for d in days], index=pd.to_datetime([d[0] for d in days]))
    data = {
        "dataUpTo": f.index[-1].strftime("%Y-%m-%d"),
        "lastClose": round(float(f["close"].iloc[-1])),
        "next": {"date": (f.index[-1] + DAY).strftime("%Y-%m-%d"),
                 "low": round(float(low), 2), "mid": round(float(mid), 2), "high": round(float(high), 2)},
        "finalFrom": (pd.Timestamp(HOLDOUT_START) + DAY).strftime("%Y-%m-%d"),
        "days": days,
        "range": {k: table(v[v["target"] == "y_range"]) for k, v in periods.items()},
        "direction": {k: table(v[v["target"] == "y_ret_1"]) for k, v in periods.items()},
        "weekday": [round(float(actual[actual.index.dayofweek == d].median()), 2) for d in range(7)],
    }
    OUT.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    print(f"{OUT.name}: {len(days)} days, {days[0][0]} to {days[-1][0]}, next {data['next']}")


if __name__ == "__main__":
    main()
