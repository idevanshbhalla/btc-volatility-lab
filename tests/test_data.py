import numpy as np
import pandas as pd
import pytest

from btc import features
from btc.config import GAP_DAYS
from btc.db import query
from btc.evaluate import pinball, walk_forward

@pytest.fixture(scope="module")
def raw():
    prices = query("SELECT date, open, high, low, close FROM prices ORDER BY date")
    observations = query("SELECT * FROM observations")
    prices["date"] = pd.to_datetime(prices["date"]).astype("datetime64[ns]")
    for col in ("obs_date", "available_date"):
        observations[col] = pd.to_datetime(observations[col]).astype("datetime64[ns]")
    return prices, observations

def test_prices_have_no_gaps(raw):
    assert (raw[0]["date"].diff().dropna().dt.days == 1).all()

def test_nothing_is_available_before_it_happened(raw):
    assert (raw[1]["available_date"] >= raw[1]["obs_date"]).all()


@pytest.mark.parametrize("day", ["2020-03-12", "2022-11-09", "2025-06-15"])
def test_future_data_cannot_change_past_features(raw, day):
    prices, observations = raw
    day = pd.Timestamp(day)
    full = features.build(prices, observations)
    past = features.build(prices[prices["date"] <= day],
                          observations[observations["available_date"] <= day])
    names = features.feature_names(full)
    pd.testing.assert_series_equal(full.loc[day, names], past.loc[day, names])

def test_features_have_no_blanks(raw):
    f = features.build(*raw)
    assert f[features.feature_names(f)].isna().sum().sum() == 0

def test_training_always_ends_before_testing(raw):
    for train, test in walk_forward(features.build(*raw), "y_ret_7"):
        assert (test.index[0] - train.index[-1]).days >= GAP_DAYS

def test_pinball_punishes_the_right_side():
    actual = np.array([10.0])
    assert pinball(actual, np.array([8.0]), 0.9) > pinball(actual, np.array([12.0]), 0.9)
