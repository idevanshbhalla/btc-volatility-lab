import time
import pandas as pd
from btc.config import ROOT
from btc.download import get

COINS = ["btc", "eth", "bnb", "xrp", "sol", "trx", "doge", "link", "ada", "ltc"]
BARS = 24  # candles in a day
BAR = pd.Timedelta(hours=1)
API = "https://data-api.binance.vision/api/v3/"
FOLDER = ROOT / "data" / "candles"


def utc_now():
    return pd.Timestamp.now(tz="UTC").tz_localize(None)


def candles(coin, start, unfinished=False):
    """Hourly prices. Each candle is stored under the time it ended, when it became known."""
    rows, start = [], int(pd.Timestamp(start).timestamp() * 1000)
    while True:
        page = get(API + "klines", symbol=f"{coin.upper()}USDT", interval="1h",
                   startTime=start, limit=1000).json()
        rows += page
        if len(page) < 1000:
            break
        start = page[-1][0] + 1
        time.sleep(0.1)
    df = pd.DataFrame(rows, columns=range(12)).iloc[:, [0, 2, 3, 4, 7]].astype(float)
    df.columns = ["time", "high", "low", "close", "volume"]
    df["time"] = pd.to_datetime(df["time"], unit="ms") + BAR
    return (df if unfinished else df[df["time"] <= utc_now()]).set_index("time")


def as_tables(frames):
    """One table each for close, high, low and volume: rows are times, columns are coins."""
    times = pd.date_range(min(f.index[0] for f in frames.values()),
                          max(f.index[-1] for f in frames.values()), freq="1h")
    t = {name: pd.DataFrame({c: f[name] for c, f in frames.items()}).reindex(times)
         for name in ("close", "high", "low", "volume")}
    t["close"] = t["close"].ffill(limit=48)  # the exchange was closed for some hours in its early years
    for name in ("high", "low"):
        t[name] = t[name].fillna(t["close"])
    t["volume"] = t["volume"].fillna(0.0).where(t["close"].notna())
    return t


def recent(days=400):
    return as_tables({c: candles(c, utc_now() - pd.Timedelta(days=days)) for c in COINS})


def history():
    return as_tables({c: pd.read_csv(FOLDER / f"{c}.csv", index_col="time", parse_dates=True) for c in COINS})


if __name__ == "__main__":
    FOLDER.mkdir(parents=True, exist_ok=True)
    for coin in COINS:
        df = candles(coin, "2017-08-01")
        df.to_csv(FOLDER / f"{coin}.csv")
        print(f"{coin:<5}{len(df)} hours, {df.index[0]} to {df.index[-1]}", flush=True)
