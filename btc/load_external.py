import re
import numpy as np
import pandas as pd
from btc.config import RAW
from btc.db import save, query

DAY = pd.Timedelta(days=1)

def tidy(series, dates, values, available):
    df = pd.DataFrame({"obs_date": pd.to_datetime(dates).values,
                       "available_date": pd.to_datetime(available).values,
                       "value": pd.to_numeric(pd.Series(values), errors="coerce").values})
    df.insert(0, "series", series)
    return df.dropna().drop_duplicates("obs_date", keep="last")

def next_weekday(dates):
    return pd.to_datetime(dates) + pd.offsets.BDay(1)


def next_tuesday(dates):
    dates = pd.to_datetime(dates)
    return dates + pd.to_timedelta(8 - dates.dt.day_of_week, unit="D")

def volume():
    df = pd.read_csv(RAW / "Bitstamp_BTCUSD_d.csv", skiprows=1, parse_dates=["date"])
    btc, usd = df["Volume BTC"], df["Volume USD"]
    swapped = btc > usd
    return tidy("volume", df["date"], np.where(swapped, usd, btc), df["date"])

def onchain():
    df = pd.read_csv(RAW / "coinmetrics.csv")
    day = pd.to_datetime(df["time"].str[:10])
    flow = (df["FlowInExNtv"] - df["FlowOutExNtv"]) / df["SplyCur"] * 100
    return pd.concat([tidy("netflow", day, flow, day + DAY),
                      tidy("mvrv", day, df["CapMVRVCur"], day + DAY)])

def gold():
    df = pd.read_csv(RAW / "gold.csv", parse_dates=["date"])
    return tidy("gold", df["date"], df["close"], df["date"])


def vix():
    df = pd.read_csv(RAW / "VIX_History.csv")
    day = pd.to_datetime(df["DATE"], format="%m/%d/%Y")
    return tidy("vix", day, df["CLOSE"], day)

def fred(name, series, lag):
    df = pd.read_csv(RAW / f"{name}.csv", parse_dates=["observation_date"])
    return tidy(series, df["observation_date"], df[name], lag(df["observation_date"]))

def cpi():
    df = pd.read_csv(RAW / "CPIAUCNS.csv", parse_dates=["observation_date"])
    level = df.set_index("observation_date")["CPIAUCNS"]
    yearly = (level / level.shift(12) - 1) * 100

    text = (RAW / "cpi_release_dates.txt").read_text()
    releases = pd.Series(pd.to_datetime(re.findall(r"^\d{4}-\d{2}-\d{2}", text, re.M)))
    last_in_month = releases.groupby(releases.dt.to_period("M")).max()

    published = (yearly.index.to_period("M") + 1).map(last_in_month)
    return tidy("cpi_yoy", yearly.index, yearly.values, published)

def policy_uncertainty():
    df = pd.read_csv(RAW / "All_Daily_Policy_Data.csv")
    day = pd.to_datetime(df[["year", "month", "day"]])
    return tidy("policy", day, df["daily_policy_index"], day + DAY)


def geopolitical_risk():
    df = pd.read_excel(RAW / "data_gpr_daily_recent.xls")
    return tidy("geopolitical", df["date"], df["GPRD"], df["date"] + 7 * DAY)


def wikipedia():
    df = pd.read_csv(RAW / "wikipedia.csv", parse_dates=["date"])
    return tidy("wiki", df["date"], df["views"], df["date"] + DAY)

def news():
    files = sorted(RAW.glob("news_*.csv")) or sorted(RAW.glob("gdelt_*.csv"))
    if not files:
        print("no news files yet, skipping the two news parameters")
        return pd.DataFrame()
    df = pd.concat([pd.read_csv(f, dtype={"date": str}) for f in files])
    day = pd.to_datetime(df["date"], format="%Y%m%d")
    return pd.concat([tidy("news_count", day, df["count"] + 1, day + DAY),
                      tidy("news_tone", day, df["tone"], day + DAY)])

def load_all():
    parts = [volume(), onchain(), gold(), vix(),
             fred("NASDAQCOM", "nasdaq", lambda d: d),
             fred("DTWEXBGS", "dollar", next_tuesday),
             fred("DFII10", "real_rate", next_weekday),
             cpi(), policy_uncertainty(), geopolitical_risk(), wikipedia(), news()]
    df = pd.concat([p for p in parts if len(p)])
    today = pd.Timestamp.now(tz="UTC").tz_localize(None).normalize()
    df = df[(df["obs_date"] >= "2015-10-01") & (df["obs_date"] < today)]
    assert (df["available_date"] >= df["obs_date"]).all(), "a value is available before it happened"
    for col in ("obs_date", "available_date"):
        df[col] = df[col].dt.strftime("%Y-%m-%d")
    return df

if __name__ == "__main__":
    print("rows saved:", save(load_all(), "observations"))
    print(query("""
        SELECT series, COUNT(*) AS n, MIN(obs_date) AS first, MAX(obs_date) AS last,
               ROUND(AVG(julianday(available_date) - julianday(obs_date)), 1) AS lag_days
        FROM observations GROUP BY series ORDER BY series"""))

