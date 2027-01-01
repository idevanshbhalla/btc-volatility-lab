import numpy as np
import pandas as pd
import pytest
from btc import db
from btc.account import FEE, rebalance
from btc.market import Market
from btc.strategies import STRATEGIES, add_forecast, check, shares
from btc.versions import add_version, load_versions, set_status


@pytest.fixture(autouse=True)
def empty_database(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "DB_PATH", tmp_path / "test.db")


def prices(values):
    return pd.Series(values, index=pd.date_range("2018-01-01", periods=len(values)), dtype=float)


def test_a_choice_earns_the_next_days_move():
    _, reward, done = Market(prices([100, 110])).step(1.0)
    assert reward == pytest.approx(np.log(1.1 / (1 + FEE)), abs=1e-5)
    assert done


@pytest.mark.parametrize("pause_days", [0, 5])
def test_practice_matches_the_live_account(pause_days):
    random = np.random.default_rng(1)
    close = prices(100 * np.exp(np.cumsum(random.normal(-0.01, 0.05, 60))))
    wanted = pd.Series(random.choice([0, 0.3, 0.32, 0.7, 1], 60), index=close.index)
    market = Market(close, pause_days=pause_days)
    for day in close.index[:-1]:
        price = {"btc": {"buy": close[day], "sell": close[day]}}
        live, _ = rebalance("t", {"btc": wanted[day]}, price, "test", str(day), pause_days=pause_days)
        market.trade(wanted[day])
        assert market.value == pytest.approx(live)
        market.i += 1
    assert market.stops == 1


def test_a_pause_ends():
    market = Market(prices([100, 70, 70, 70, 70]), pause_days=2)
    held = []
    for _ in range(4):
        market.step(1.0)
        held.append(market.units > 0)
    assert held == [True, False, False, True]


@pytest.mark.parametrize("name", STRATEGIES)
def test_strategies_never_use_the_future(name):
    random = np.random.default_rng(2)
    days = pd.date_range("2017-03-01", "2018-12-31")
    f = pd.DataFrame({"close": 100 * np.exp(np.cumsum(random.normal(0, 0.03, len(days)))),
                      "range_1d": random.uniform(0.01, 0.1, len(days)),
                      "vix": random.normal(3, 0.2, len(days)),
                      "volume_ratio": random.normal(0, 0.3, len(days)),
                      "next_weekday": (days + pd.Timedelta(days=1)).day_of_week}, index=days)
    changed = f.copy()
    changed.loc["2018-10-01":, ["close", "range_1d", "vix", "volume_ratio"]] *= 3
    results = []
    for table in (f, changed):
        table = add_forecast(table.assign(y_range=table["range_1d"].shift(-1)))
        results.append(shares(name, table, check(name, {}))["2018-01-01":"2018-09-30"])
    pd.testing.assert_series_equal(*results)
    assert results[0].between(0, 1).all()


def test_wrong_settings_are_refused():
    for wrong in ({"lookback": [30]}, {"lookbacks": [5000]}, {"lookbacks": 30}, {"max_loss": 2}):
        with pytest.raises(ValueError):
            check("trend", wrong)


def test_a_change_makes_a_new_version():
    first = add_version("mine", "trend", {"max_loss": 0.4})
    second = add_version("mine", "trend", {"lookbacks": [10, 20]}, made_by="agent")
    assert add_version("mine", "trend", {"lookbacks": [10, 20]}) == second
    table = load_versions().set_index("version")
    assert table["settings"][first]["lookbacks"] == [30, 90, 180]
    assert table["settings"][second]["max_loss"] == 0.4


def test_the_agent_cannot_change_the_safety_settings():
    with pytest.raises(ValueError):
        add_version("mine", "trend", {"max_loss": 1.0}, made_by="agent")


def test_only_one_version_of_a_name_is_live():
    first = add_version("mine", "trend", {})
    second = add_version("mine", "trend", {"lookbacks": [10]})
    set_status(first, "live")
    set_status(second, "live")
    assert list(load_versions()["status"]) == ["off", "live"]