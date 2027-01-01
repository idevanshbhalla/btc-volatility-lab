"""Write web/data.json, the snapshot the website reads.

Run from the project folder:  uv run --offline python export_web.py
It only reads the database.
"""
import json
import os
import sqlite3
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import statsmodels.api as sm

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))

from btc.account import FEE, MAX_LOSS, MIN_TRADE, START_CASH  # noqa: E402
from btc.collect_news import FEEDS  # noqa: E402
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


def live_days():
    """Forecasts saved before the day was over, for days that have finished."""
    return read("""SELECT r.made_for AS day, r.low_pct, r.mid_pct, r.high_pct, p.high, p.low, p.close
                   FROM range_forecasts r JOIN prices p ON p.date = r.made_for
                   WHERE r.model = 'harx' ORDER BY r.made_for""")


def agent():
    """The virtual accounts and their newest trades, exactly as saved by btc/account.py."""
    trades = read("SELECT time, strategy, coin, units, price, fee, reason FROM trades ORDER BY id DESC")
    newest = read("""SELECT strategy, time, value FROM equity e
                     WHERE time = (SELECT MAX(time) FROM equity x WHERE x.strategy = e.strategy)
                     ORDER BY value DESC""")
    versions = read("SELECT name, strategy, settings, status FROM strategy_versions ORDER BY status = 'live', version")
    chosen = {v.name: v for v in versions.itertuples()}  # the live version of each name, or else its newest one
    accounts = []
    for r in newest.itertuples():
        own = trades[trades["strategy"] == r.strategy]
        units = own.groupby("coin")["units"].sum()
        cash = START_CASH - float((own["units"] * own["price"] + own["fee"]).sum())
        version = chosen.get(r.strategy)
        accounts.append({"id": r.strategy, "strategy": version.strategy if version else r.strategy,
                         "settings": json.loads(version.settings) if version else {},
                         "invested": round(max(0.0, 1 - cash / r.value), 3), "time": r.time, "value": round(r.value, 2),
                         "trades": len(own), "fees": round(float(own["fee"].sum()), 2),
                         "holds": {c: round(float(n), 6) for c, n in units.items() if n > 1e-9}})
    last = read("""SELECT strategy, substr(time, 1, 10) AS day, value, MAX(time) AS newest FROM equity
                   GROUP BY strategy, day ORDER BY day""")  # the last value of each day
    history = {name: [[r.day, round(r.value, 2)] for r in rows.itertuples()] for name, rows in last.groupby("strategy")}
    return {"start": START_CASH, "fee": FEE, "maxLoss": MAX_LOSS, "minTrade": MIN_TRADE, "accounts": accounts,
            "history": history, "stops": read("SELECT time, strategy, value FROM stops ORDER BY time DESC").to_dict("records"),
            "trades": trades.head(300).to_dict("records")}


def scores():
    """Test results of every strategy version. Versions of the strategy "agent" are its practice runs."""
    found = read("""SELECT v.name, v.strategy, r.sharpe AS score, r.profit_pct AS profit, r.worst_fall_pct AS worst
                    FROM strategy_results r JOIN strategy_versions v ON v.version = r.version
                    WHERE r.period = 'test' ORDER BY v.version""")
    return found.round({"score": 3, "profit": 1, "worst": 1}).to_dict("records")


def news():
    """How many headlines are saved from each source."""
    saved = read("SELECT source, COUNT(*) AS n, MAX(published) AS newest FROM news GROUP BY source").set_index("source")
    return [{"id": name, "saved": int(saved["n"].get(name, 0)), "newest": saved["newest"].get(name)} for name in FEEDS]


def daily(data_up_to, sources):
    """Which of the daily jobs are done for today. server/daily.sh sets BTC_SERVER, so the page knows who started them."""
    now = pd.Timestamp.now("UTC")
    today = now.strftime("%Y-%m-%d")
    newest = max((s["newest"] for s in sources if s["newest"]), default="")
    return {"time": now.strftime("%Y-%m-%dT%H:%M:%S"), "server": os.environ.get("BTC_SERVER") == "1", "jobs": {
        "prices": data_up_to == (now - DAY).strftime("%Y-%m-%d"),
        "trades": bool(read("SELECT MAX(time) AS t FROM equity")["t"].fillna("")[0][:10] == today),
        "forecast": bool(read("SELECT MAX(made_for) AS d FROM range_forecasts")["d"].fillna("")[0] == today),
        "news": newest >= (now - DAY).strftime("%Y-%m-%dT%H:%M:%S"),
        "website": True}}


def main():
    f = load_features()
    backtest = read("SELECT * FROM backtest")
    prices = read("SELECT date, close FROM prices ORDER BY date").set_index("date")["close"]
    harx = backtest[(backtest["model"] == "harx") & (backtest["target"] == "y_range")].sort_values("date")

    days = []
    for r in harx.itertuples():
        day = (pd.Timestamp(r.date) + DAY).strftime("%Y-%m-%d")  # the day the forecast is for
        days.append([day, *(round(float(percent(v)), 2) for v in (r.q10, r.q50, r.q90, r.actual)), round(prices[day])])

    live = [[r.day, *(round(float(v), 2) for v in (r.low_pct, r.mid_pct, r.high_pct, (r.high / r.low - 1) * 100)),
             round(r.close)] for r in live_days().itertuples()]
    days = sorted({d[0]: d for d in days + live}.values())  # a live forecast replaces a tested one

    periods = {"test": backtest[(backtest["date"] >= TEST_START) & (backtest["date"] < HOLDOUT_START)],
               "final": backtest[backtest["date"] >= HOLDOUT_START]}
    low, mid, high = percent(next_forecast(f))
    actual = pd.Series([d[4] for d in days], index=pd.to_datetime([d[0] for d in days]))
    sources, up_to = news(), f.index[-1].strftime("%Y-%m-%d")
    data = {
        "dataUpTo": up_to,
        "lastClose": round(float(f["close"].iloc[-1])),
        "next": {"date": (f.index[-1] + DAY).strftime("%Y-%m-%d"),
                 "low": round(float(low), 2), "mid": round(float(mid), 2), "high": round(float(high), 2)},
        "finalFrom": (pd.Timestamp(HOLDOUT_START) + DAY).strftime("%Y-%m-%d"),
        "liveFrom": read("SELECT MIN(made_for) AS d FROM range_forecasts")["d"][0],
        "days": days,
        "range": {k: table(v[v["target"] == "y_range"]) for k, v in periods.items()},
        "direction": {k: table(v[v["target"] == "y_ret_1"]) for k, v in periods.items()},
        "weekday": [round(float(actual[actual.index.day_of_week == d].median()), 2) for d in range(7)],
        "agent": agent(),
        "scores": scores(),
        "news": sources,
        "daily": daily(up_to, sources),
    }
    OUT.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    print(f"{OUT.name}: {len(days)} days, {days[0][0]} to {days[-1][0]}, next {data['next']}")


if __name__ == "__main__":
    main()
