import pandas as pd
import pytest
import requests
from btc import account, db, update_prices
from btc.db import query, save

TODAY = pd.Timestamp.now(tz="UTC").tz_localize(None).normalize()
DAYS = pd.date_range(TODAY - pd.Timedelta(days=40), TODAY)  # the last one is not finished yet


class Reply:
    def __init__(self, data):
        self.data = data

    def json(self):
        return self.data


def seconds(day):
    return int(day.timestamp())


def coinbase_reply(days):
    return Reply([[seconds(d), 90, 110, 100, 105, 400] for d in reversed(days)])


def bitstamp_reply(days):
    return Reply({"data": {"ohlc": [{"timestamp": str(seconds(d)), "open": "100", "high": "111", "low": "91",
                                     "close": "106", "volume": "100"} for d in days]}})


def answers(monkeypatch, bitstamp, coinbase):
    def get(url, **params):
        answer = bitstamp if "bitstamp" in url else coinbase
        if isinstance(answer, Exception):
            raise answer
        return answer
    monkeypatch.setattr(update_prices, "get", get)
    monkeypatch.setattr(account, "get", get)


@pytest.fixture(autouse=True)
def old_days(tmp_path, monkeypatch):
    """A database that stops three days ago, with a Bitstamp volume of 100 each day."""
    monkeypatch.setattr(db, "DB_PATH", tmp_path / "test.db")
    dates = [f"{d:%Y-%m-%d}" for d in DAYS[:-3]]
    save(pd.DataFrame({"date": dates, "open": 1.0, "high": 1.0, "low": 1.0, "close": 1.0, "source": "bitstamp"}), "prices")
    save(pd.DataFrame({"series": "volume", "obs_date": dates, "available_date": dates, "value": 100.0}), "observations")


def test_bitstamp_is_used_when_it_works(monkeypatch):
    answers(monkeypatch, bitstamp_reply(DAYS), coinbase_reply(DAYS))
    assert update_prices.update_bitcoin() == 2
    new = query("SELECT * FROM prices ORDER BY date DESC LIMIT 2")
    assert list(new["source"]) == ["bitstamp", "bitstamp"] and list(new["close"]) == [106, 106]


@pytest.mark.parametrize("problem", [requests.ConnectionError("blocked"), bitstamp_reply(DAYS[:-4])])
def test_coinbase_helps_when_bitstamp_fails_or_misses_days(monkeypatch, problem):
    answers(monkeypatch, problem, coinbase_reply(DAYS))
    assert update_prices.update_bitcoin() == 2
    prices = query("SELECT * FROM prices ORDER BY date")
    assert list(prices["source"].tail(3)) == ["bitstamp", "coinbase", "coinbase"]
    assert list(prices[["open", "high", "low", "close"]].iloc[-1]) == [100, 110, 90, 105]
    assert prices["date"].iloc[-1] == f"{TODAY - pd.Timedelta(days=1):%Y-%m-%d}"  # today is not finished
    volume = query("SELECT * FROM observations WHERE series = 'volume' ORDER BY obs_date")
    assert volume["value"].tail(2).tolist() == pytest.approx([100, 100])  # 400 brought to Bitstamp's size


def test_nothing_is_saved_when_both_fail(monkeypatch):
    answers(monkeypatch, requests.ConnectionError("blocked"), coinbase_reply(DAYS[:-2]))
    with pytest.raises(RuntimeError):
        update_prices.update_bitcoin()
    assert len(query("SELECT * FROM prices")) == len(DAYS) - 3


def test_live_price_falls_back_to_coinbase(monkeypatch):
    answers(monkeypatch, requests.ConnectionError("blocked"), Reply({"ask": "101.5", "bid": "101.0"}))
    assert account.live_prices(["btc"]) == {"btc": {"buy": 101.5, "sell": 101.0}}
