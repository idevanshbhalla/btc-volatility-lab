import time
import pandas as pd
import requests
from transformers import pipeline
from btc.config import MODELS, RAW

URL = "https://hn.algolia.com/api/v1/search_by_date"

def month_of_stories(start):
    end = start + pd.offsets.MonthBegin(1)
    reply = requests.get(URL, timeout=60, params={
        "query": "bitcoin", "tags": "story", "restrictSearchableAttributes": "title",
        "hitsPerPage": 1000,
        "numericFilters": f"created_at_i>={int(start.timestamp())},created_at_i<{int(end.timestamp())}"})
    reply.raise_for_status()
    found = reply.json()
    if found["nbHits"] > len(found["hits"]):
        raise RuntimeError(f"{start:%Y-%m} has more stories than one request can return")
    return [{"date": h["created_at"][:10], "title": h["title"]} for h in found["hits"]]

def year_of_stories(year):
    rows = []
    for start in pd.date_range(f"{year}-01-01", f"{year}-12-01", freq="MS", tz="UTC"):
        if start <= pd.Timestamp.now(tz="UTC"):
            rows += month_of_stories(start)
            time.sleep(1)
    return pd.DataFrame(rows)

def daily_table(stories, judge, year):
    scores = judge(stories["title"].tolist(), batch_size=32, truncation=True)
    by_label = [{s["label"]: s["score"] for s in one} for one in scores]
    stories["tone"] = [s["positive"] - s["negative"] for s in by_label]
    daily = stories.groupby("date")["tone"].agg(["size", "mean"])
    daily.columns = ["count", "tone"]
    daily.index = pd.to_datetime(daily.index)
    last = min(pd.Timestamp(year, 12, 31), pd.Timestamp.now().normalize())
    daily = daily.reindex(pd.date_range(f"{year}-01-01", last, name="date"))
    daily["count"] = daily["count"].fillna(0).astype(int)
    return daily.round(4)

if __name__ == "__main__":
    judge = pipeline("text-classification", model=str(MODELS / "finbert"), top_k = None)
    this_year = pd.Timestamp.now().year
    for year in range(2017, this_year + 1):
        path = RAW / f"news_{year}.csv"
        if path.exists() and year < this_year:
            continue
        stories = year_of_stories(year)
        daily_table(stories, judge, year).to_csv(path, date_format="%Y%m%d")
        print("ok    ", path.name, len(stories), "headlines", flush=True)