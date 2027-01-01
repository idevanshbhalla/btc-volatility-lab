import sys
import time
import requests
import pandas as pd
from btc.config import RAW

FRED = "https://fred.stlouisfed.org/graph/fredgraph.csv?id="
FILES = {
    "Bitstamp_BTCUSD_d.csv": "https://www.cryptodatadownload.com/cdd/Bitstamp_BTCUSD_d.csv",
    "coinmetrics.csv": "https://community-api.coinmetrics.io/v4/timeseries/asset-metrics"
        "?assets=btc&metrics=FlowInExNtv,FlowOutExNtv,SplyCur,CapMVRVCur"
        "&frequency=1d&start_time=2016-10-01&page_size=10000&format=csv",
    "VIX_History.csv": "https://cdn.cboe.com/api/global/us_indices/daily_prices/VIX_History.csv",
    "NASDAQCOM.csv": FRED + "NASDAQCOM",
    "DTWEXBGS.csv": FRED + "DTWEXBGS",
    "DFII10.csv": FRED + "DFII10",
    "CPIAUCNS.csv": FRED + "CPIAUCNS",
    "cpi_release_dates.txt": "https://alfred.stlouisfed.org/release/downloaddates?rid=10&ff=txt",
    "All_Daily_Policy_Data.csv": "https://www.policyuncertainty.com/media/All_Daily_Policy_Data.csv",
    "data_gpr_daily_recent.xls": "https://www.matteoiacoviello.com/gpr_files/data_gpr_daily_recent.xls",
}
HEADERS = {"User-Agent": "Mozilla/5.0 (student project)"}


def get(url, **params):
    reply = requests.get(url, params=params or None, headers=HEADERS, timeout=60)
    reply.raise_for_status()
    return reply


def download_files():
    for name, url in FILES.items():
        try:
            (RAW / name).write_bytes(get(url).content)
            print("ok    ", name)
        except requests.RequestException as error:
            print("FAILED", name, error)
        time.sleep(2)


def download_gold():
    url = "https://query1.finance.yahoo.com/v8/finance/chart/GC=F"
    start = int(pd.Timestamp("2016-10-01").timestamp())
    end = int(pd.Timestamp.now().timestamp())
    result = get(url, period1=start, period2=end, interval="1d").json()["chart"]["result"][0]
    gold = pd.DataFrame({
        "date": pd.to_datetime(result["timestamp"], unit="s").strftime("%Y-%m-%d"),
        "close": result["indicators"]["quote"][0]["close"],
    }).dropna().drop_duplicates("date", keep="last")
    gold.to_csv(RAW / "gold.csv", index=False)
    print("ok     gold.csv", len(gold))


def download_wikipedia():
    yesterday = (pd.Timestamp.now(tz="UTC") - pd.Timedelta(days=1)).strftime("%Y%m%d")
    url = ("https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/"
           f"en.wikipedia/all-access/user/Bitcoin/daily/20161001/{yesterday}")
    items = get(url).json()["items"]
    wiki = pd.DataFrame({
        "date": [f"{i['timestamp'][:4]}-{i['timestamp'][4:6]}-{i['timestamp'][6:8]}" for i in items],
        "views": [i["views"] for i in items],
    })
    wiki.to_csv(RAW / "wikipedia.csv", index=False)
    print("ok     wikipedia.csv", len(wiki))


def gdelt_timeline(mode, start, end):
    params = {"query": "bitcoin sourcelang:english", "mode": mode, "format": "json",
              "startdatetime": f"{start:%Y%m%d}000000", "enddatetime": f"{end:%Y%m%d}235959"}
    for wait in (10, 60, 180, 300):
        time.sleep(wait)
        reply = requests.get("https://api.gdeltproject.org/api/v2/doc/doc",
                             params=params, headers=HEADERS, timeout=90)
        if reply.status_code == 200 and reply.text.startswith("{"):
            points = reply.json()["timeline"][0]["data"]
            return {p["date"][:8]: p["value"] for p in points}
        print("   GDELT is busy, waiting longer")
    raise RuntimeError("GDELT kept refusing. Try again in an hour; finished years are saved.")


def download_gdelt(first_year=2017):
    today = pd.Timestamp.now().normalize()
    for year in range(first_year, today.year + 1):
        path = RAW / f"gdelt_{year}.csv"
        if path.exists() and year < today.year:
            continue
        start, end = pd.Timestamp(year, 1, 1), min(pd.Timestamp(year, 12, 31), today)
        counts = gdelt_timeline("timelinevolraw", start, end)
        tones = gdelt_timeline("timelinetone", start, end)
        frame = pd.DataFrame({"count": counts, "tone": tones}).rename_axis("date")
        frame.to_csv(path)
        print("ok    ", path.name, len(frame))


if __name__ == "__main__":
    RAW.mkdir(parents=True, exist_ok=True)
    if "gdelt" in sys.argv:
        download_gdelt()
    else:
        download_files()
        download_gold()
        download_wikipedia()
