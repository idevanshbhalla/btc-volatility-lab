import pandas as pd
import pytest
from btc import db
from btc.account import holdings, rebalance
from btc.live import check_prices, trade_all, unmanaged
from btc.versions import add_version, load_versions, set_status

NOW = pd.Timestamp("2030-06-10 00:10")
PRICES = {"btc": {"buy": 100.0, "sell": 100.0}}


@pytest.fixture(autouse=True)
def empty_database(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "DB_PATH", tmp_path / "test.db")


@pytest.fixture
def f():
    days = pd.date_range(end="2030-06-09", periods=200)
    return pd.DataFrame({"close": range(1, 201), "forecast": float("nan")}, index=days)


def go_live(name, strategy, **settings):
    set_status(add_version(name, strategy, settings), "live")


def live_versions():
    table = load_versions()
    return table[table["status"] == "live"]


def test_the_wanted_share_is_bought(f):
    go_live("half", "trend", max_share=0.5)
    assert trade_all(f, live_versions(), PRICES, NOW) == []
    cash, units = holdings("half")
    assert units["btc"] * 100 == pytest.approx(5_000)


def test_it_trades_once_a_day(f):
    go_live("mine", "hold")
    trade_all(f, live_versions(), PRICES, NOW)
    go_live("mine", "hold", max_share=0.0)
    trade_all(f, live_versions(), PRICES, NOW + pd.Timedelta(hours=5))
    assert holdings("mine")[1]
    trade_all(f, live_versions(), PRICES, NOW + pd.Timedelta(days=1))
    assert not holdings("mine")[1]


def test_preview_does_not_trade(f):
    go_live("mine", "hold")
    trade_all(f, live_versions(), PRICES, NOW, preview=True)
    assert not holdings("mine")[1]


def test_one_failure_does_not_stop_the_others(f):
    go_live("broken", "calm")
    go_live("mine", "hold")
    assert trade_all(f, live_versions(), PRICES, NOW) == ["broken"]
    assert holdings("mine")[1]


def test_old_prices_are_refused(f):
    check_prices(f, NOW)
    with pytest.raises(SystemExit):
        check_prices(f, NOW + pd.Timedelta(days=1))


def test_the_pause_ends_on_the_right_day():
    def day(date, price):
        rebalance("t", {"btc": 1.0}, {"btc": {"buy": price, "sell": price}}, "in", date, pause_days=30)
        return bool(holdings("t")[1])

    assert day("2030-01-01T00:10:09", 100.0)
    assert not day("2030-01-02T00:10:09", 70.0)
    assert not day("2030-01-31T00:10:05", 70.0)
    assert day("2030-02-01T00:10:05", 70.0)
    assert day("2030-02-02T00:10:05", 60.0)


def test_coins_without_a_live_version_are_reported(f):
    go_live("mine", "hold")
    trade_all(f, live_versions(), PRICES, NOW)
    assert unmanaged(set()) == ["mine"]
    assert unmanaged({"mine"}) == []