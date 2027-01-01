import pytest

from btc import collect_news, db
from btc.collect_news import read_feed, save_new

FEED = b"""<rss><channel><item>
<title><![CDATA[Exchange hacked &amp; paused]]></title>
<link>https://example.com/a?utm_source=rss</link>
<pubDate>Thu, 31 Dec 2026 20:00:00 -0500</pubDate>
<description><![CDATA[<p>Big <b>loss</b></p>]]></description>
</item></channel></rss>"""


@pytest.fixture(autouse=True)
def empty_database(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "DB_PATH", tmp_path / "test.db")


def test_headline_is_cleaned_and_time_is_utc():
    assert read_feed("test", FEED) == [("https://example.com/a", "2027-01-01T01:00:00",
                                        "test", "Exchange hacked & paused", "Big loss")]


def test_same_headline_is_saved_once():
    rows = read_feed("test", FEED)
    assert save_new(rows) == 1
    assert save_new(rows) == 0


def test_one_broken_feed_does_not_stop_the_others(monkeypatch):
    class Reply:
        def __init__(self, content):
            self.content = content
    monkeypatch.setattr(collect_news, "FEEDS", {"bad": "bad", "good": "good"})
    monkeypatch.setattr(collect_news, "get",
                        lambda url: Reply(FEED if url == "good" else b"<html>busy"))
    assert collect_news.collect() == ["bad"]
    assert len(db.query("SELECT * FROM news")) == 1