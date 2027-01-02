import pandas as pd
import requests
from btc.config import RAW
from btc.db import query, save
from btc.download import FILES, get
from btc.load_external import tidy, vix

BITSTAMP = "https://www.bitstamp.net/api/v2/ohlc/btcusd/"
COINBASE = "https://api.exchange.coinbase.com/products/BTC-USD/candles"
DAY = pd.Timedelta(days=1)


def bitstamp_days(start, today):
    reply = get(BITSTAMP, step=86400, limit=1000, start=int(start.timestamp()))
    return pd.DataFrame(reply.json()["data"]["ohlc"]).astype(float)


def coinbase_days(start, today):
    reply = get(COINBASE, granularity=86400, start=f"{start:%Y-%m-%d}", end=f"{today - DAY:%Y-%m-%d}")
    return pd.DataFrame(reply.json(), columns=["timestamp", "low", "high", "open", "close", "volume"]).astype(float)


def check_days(df, start, today):
    df["date"] = pd.to_datetime(df["timestamp"], unit="s")
    df = df[(df["date"] >= start) & (df["date"] < today)].sort_values("date")
    expected = pd.date_range(start, today - DAY)
    if list(df["date"]) != list(expected):
        raise RuntimeError(f"got {len(df)} days, expected {len(expected)}")
    return df


def finished_days(start, today):
    try:
        return check_days(bitstamp_days(start, today), start, today), "bitstamp"
    except (requests.RequestException, RuntimeError) as error:
        print("Bitstamp did not work, trying Coinbase:", error)
    return check_days(coinbase_days(start, today), start, today), "coinbase"


def like_bitstamp(df):
    """Coinbase trades more coins a day than Bitstamp, so bring its volume to Bitstamp's usual size."""
    saved = query("SELECT obs_date, value FROM observations WHERE series = 'volume'")
    saved = saved.set_index(pd.to_datetime(saved["obs_date"]))["value"]
    size = (df["date"].map(saved) / df["volume"]).median()
    return df.assign(volume=df["volume"] * size)

def save_observations(df):
    df = df.copy()
    for col in ("obs_date", "available_date"):
        df[col] = df[col].dt.strftime("%Y-%m-%d")
    return save(df, "observations")


def update_bitcoin():
    today = pd.Timestamp.now(tz="UTC").tz_localize(None).normalize()
    last = pd.Timestamp(query("SELECT MAX(date) AS d FROM prices")["d"][0])
    df, source = finished_days(last - 30 * DAY, today)
    if source == "coinbase":
        df = like_bitstamp(df)
        df = df[df["date"] > last]  # keep the Bitstamp days that are already saved
    save_observations(tidy("volume", df["date"], df["volume"].values, df["date"]))
    new = df[df["date"] > last].copy()
    new["date"] = new["date"].dt.strftime("%Y-%m-%d")
    new["source"] = source
    return save(new[["date", "open", "high", "low", "close", "source"]], "prices")


def update_vix():
    name = "VIX_History.csv"
    (RAW / name).write_bytes(get(FILES[name]).content)
    df = vix()
    return save_observations(df[df["obs_date"] >= "2015-10-01"])


if __name__ == "__main__":
    print("new days added:", update_bitcoin())
    try:
        update_vix()
    except requests.RequestException as error:
        print("VIX not updated, the last known value will be used:", error)
    print(query("""
        SELECT 'bitcoin price' AS data, MAX(date) AS newest FROM prices
        UNION ALL
        SELECT series, MAX(obs_date) FROM observations
        WHERE series IN ('volume', 'vix') GROUP BY series""").to_string(index=False))