import pytest

from btc import db
from btc.account import FEE, holdings, rebalance


def at(**coins):
    return {coin: {"buy": price, "sell": price} for coin, price in coins.items()}


@pytest.fixture(autouse=True)
def empty_database(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "DB_PATH", tmp_path / "test.db")


def test_buying_and_selling_costs_two_fees():
    rebalance("t", {"btc": 1.0}, at(btc=100.0), "in", "2030-01-01")
    value, _ = rebalance("t", {}, at(btc=100.0), "out", "2030-01-02")
    assert value == pytest.approx(10_000 / (1 + FEE) * (1 - FEE))


def test_several_coins_never_spend_more_than_the_cash():
    rebalance("t", {"btc": 0.5, "eth": 0.5}, at(btc=100.0, eth=10.0), "in", "2030-01-01")
    cash, units = holdings("t")
    assert set(units) == {"btc", "eth"}
    assert cash >= -1e-6


def test_borrowing_is_refused():
    with pytest.raises(ValueError):
        rebalance("t", {"btc": 0.8, "eth": 0.5}, at(btc=100.0, eth=10.0), "too much")


def test_small_changes_are_ignored():
    rebalance("t", {"btc": 0.50}, at(btc=100.0), "in", "2030-01-01")
    assert rebalance("t", {"btc": 0.52}, at(btc=100.0), "tiny", "2030-01-02")[1] == []


def test_safety_stop_sells_and_stays_out():
    rebalance("t", {"btc": 1.0}, at(btc=100.0), "in", "2030-01-01")
    rebalance("t", {"btc": 1.0}, at(btc=70.0), "keep", "2030-01-02")
    assert holdings("t")[1] == {}
    rebalance("t", {"btc": 1.0}, at(btc=200.0), "again", "2030-01-03")
    assert holdings("t")[1] == {}