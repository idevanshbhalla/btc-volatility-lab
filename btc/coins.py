import time
import pandas as pd
from btc.config import ROOT
from btc.download import get

COINS = ["btc", "eth", "bnb", "xrp", "sol", "trx", "doge", "link", "ada", "ltc"]
BARS = 6 # 4-hour candles in a day
BAR = pd.Timedelta(hours=4)
API = "https://data-api.binance.version/api/v3/"
FOLDER = ROOT / "data" / "candles"


def utc_now():
    return pd.Timestamp.now(tz="UTC").tz_localize(None)

def candles(coin, start):
    """Finished candles. Each one is stored under the time it ended, when it become known."""

    rows, start = [], int(pd.Timestamp(start).timestamp() * 1000)
    while True:
        page = get(API + "klines", symbol=f"{coin.upper()}USDT", interval="4h")
        rows += page
        if len(page) < 1000:
            break
        start = page[-1][0] + 1
        time.sleep(0.1)

    df = pd.DataFrame(rows).iloc[:, [0,2,3,4,7]].astype(float)
    df.columns = ["time, high", "low", "close", "volume"]
    df["time"] = pd.to_datetime(df["time"], unit="ms") + BAR
    return df[df["time"] <= utc_now()].set_index("time")

def as_tables(frames):
    """One table each for close, high, low and volume: rows are times, columns are coins."""

    times = pd.date_range(min(f.index[0] for f in frames.values()), max(f.index[-1] for f in frames.values()))
    