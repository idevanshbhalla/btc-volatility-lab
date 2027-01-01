import pandas as pd
import pytest

from btc import db
from btc.forecast import check_fresh, save_once


def test_first_forecast_is_never_replaced(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "DB_PATH", tmp_path / "test.db")
    first = ("2030-01-01", "harx", "2030-01-01T00:10:00", 50000.0, 2.0, 3.5, 7.0)
    second = ("2030-01-01", "harx", "2030-01-01T20:00:00", 50000.0, 1.0, 9.0, 20.0)
    assert save_once(first) is True
    assert save_once(second) is False
    assert tuple(db.query("SELECT * FROM range_forecasts").iloc[0]) == first


def test_old_data_is_refused():
    now = pd.Timestamp("2030-01-10 01:00")
    check_fresh(pd.Timestamp("2030-01-09"), pd.Timestamp("2030-01-08"), now)
    with pytest.raises(SystemExit):
        check_fresh(pd.Timestamp("2030-01-08"), pd.Timestamp("2030-01-08"), now)
    with pytest.raises(SystemExit):
        check_fresh(pd.Timestamp("2030-01-09"), pd.Timestamp("2030-01-01"), now)