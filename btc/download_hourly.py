import time
import pandas as pd
import requests
from btc.config import RAW

URL = "https://www.bitstamp.net/api/v2/ohlc/btcusd/"
PATH = RAW / "btc_hourly.csv"
FIRST_HOUR = pd.Timestamp("2011-08-19", tz="UTC")
HOUR = 3600


def one_page(start):
    for wait in (0, 5, 20, 60):
        time.sleep(wait)
        try:
            reply = requests.get(URL, timeout=30, params={"step": HOUR, "limit": 1000, "start": start})
            if reply.status_code == 200:
                return reply.json()["data"]["ohlc"]
        except requests.RequestException:
            pass
        print("   Bitstamp is busy, trying again")
    raise RuntimeError("Bitstamp kept refusing. Run this again later; it continues where it stopped.")


def download():
    this_hour = int(time.time()) // HOUR * HOUR
    start = int(FIRST_HOUR.timestamp())
    if PATH.exists():
        start = int(pd.read_csv(PATH)["timestamp"].iloc[-1]) + HOUR
    while start < this_hour:
        page = pd.DataFrame(one_page(start)).astype(float)
        page["timestamp"] = page["timestamp"].astype("int64")
        page = page[(page["timestamp"] >= start) & (page["timestamp"] < this_hour)]
        page = page.sort_values("timestamp")[["timestamp", "open", "high", "low", "close", "volume"]]
        if page.empty:
            break
        page.to_csv(PATH, mode="a", header=not PATH.exists(), index=False)
        start = int(page["timestamp"].iloc[-1]) + HOUR
        print("saved up to", pd.to_datetime(start - HOUR, unit="s"))
        time.sleep(0.3)


def check():
    h = pd.read_csv(PATH)
    h.index = pd.to_datetime(h["timestamp"], unit="s")
    missing = len(pd.date_range(h.index[0], h.index[-1], freq="h")) - h.index.nunique()
    print(f"{len(h)} hours, {h.index[0]} to {h.index[-1]}")
    print("repeated hours:", int(h.index.duplicated().sum()), " missing hours:", missing)


if __name__ == "__main__":
    download()
    check()