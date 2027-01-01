import pandas as pd
from btc.config import BTC_CSV
from btc.db import save, query

def clean_btc_csv(path):
    raw = pd.read_csv(path, dtype=str)
    df = pd.DataFrame()
    df["date"] = pd.to_datetime(raw["Date"], format="%d-%m-%Y")
    for new, old in {"open" : "Open", "high" : "High", "low" : "Low", "close" : "Price"}.items():
        df[new] = raw[old].str.replace(",", "").astype(float)
    df = df.sort_values("date").reset_index(drop=True)

    df = df.iloc[:-1].copy()

    df["high"] = df[["open", "high", "low", "close"]].max(axis=1)
    df["low"] = df[["open", "high", "low", "close"]].min(axis=1)
    return df

def check(df):
    assert df["date"].is_unique, "duplicate dates"
    assert (df["date"].diff().dropna().dt.days == 1).all(), "missing days"
    assert (df[["open", "high", "low", "close"]] > 0).all().all(), "price not positive"
    assert (df["high"] >= df["low"]).all(), "high below low"

if __name__ == "__main__":
    prices = clean_btc_csv(BTC_CSV)
    check(prices)
    prices["date"] = prices["date"].dt.strftime("%Y-%m-%d")
    prices["source"] = "csv"
    print("rows saved :", save(prices, "prices"))
    print(query("SELECT MIN(date) AS first, MAX(date) AS last, COUNT(*) AS days FROM prices"))
    