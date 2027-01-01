import html
import re
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime
import pandas as pd
from btc.db import connect, query
from btc.download import get

FEEDS = {
    "cointelegraph": "https://cointelegraph.com/rss",
    "decrypt": "https://decrypt.co/feed",
    "fed" : "https://www.federalreserve.gov/feeds/press_all.xml"
}

def clean(text):
    text = html.unescape(re.sub(r"<[^>]+>", " ", text or ""))
    return " ".join(text.split())

def read_feed(source, xml):
    rows = []
    for item in ET.fromstring(xml).iter("item"):
        url = clean(item.findtext("link")).split("?")[0]
        title = clean(item.findtext("title"))
        published = item.findtext("pubDate")
        if url and title and published:
            time = pd.Timestamp(parsedate_to_datetime(published.strip())).tz_convert("UTC")

            rows.append((url, time.strftime("%Y-%m-%dT%H:%M:%S"), source, title,
                         clean(item.findtext("description"))[:500]))
            
    if not rows:
        raise ValueError("the feed has no headlines")
    return rows

def save_new(rows):
    con = connect()
    with con:
        before = con.total_changes
        con.executemany("""
            INSERT OR IGNORE INTO news (url, published, source, title, summary)
            VALUES (?, ?, ?, ?, ?)""", rows)
        added = con.total_changes - before
    con.close()
    return added


def collect():
    failed = []
    for source, url in FEEDS.items():
        try:
            rows = read_feed(source, get(url).content)
            print(f"{source:<14}{len(rows)} headlines read, {save_new(rows)} new")
        except Exception as error:
            failed.append(source)
            print(f"FAILED {source}: {type(error).__name__}: {str(error)[:150]}")
    return failed


if __name__ == "__main__":
    failed = collect()
    print(query("""
        SELECT source, COUNT(*) AS saved, MIN(published) AS oldest, MAX(published) AS newest
        FROM news GROUP BY source""").to_string(index=False))
    print(query("SELECT published, source, substr(title, 1, 70) AS title "
                "FROM news ORDER BY published DESC LIMIT 5").to_string(index=False))
    print("failed:", ", ".join(failed) or "none")