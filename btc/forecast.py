import numpy as np
import pandas as pd
import statsmodels.api as sm
from btc.config import QUANTILES
from btc.db import connect, query
from btc.features import load_features
from btc.harx import harx_inputs

DAY = pd.Timedelta(days=1)


def check_fresh(last_day, last_vix, now):
    yesterday = now.normalize() - DAY
    if last_day != yesterday:
        raise SystemExit(f"Prices end on {last_day.date()}, but {yesterday.date()} is needed. "
                         "Run update_prices first.")
    if yesterday - last_vix > 7 * DAY:
        raise SystemExit(f"The newest VIX value is from {last_vix.date()}. Run update_prices first.")


def next_range(f):
    x = harx_inputs(f)
    known = f.index[f["y_range"].notna()][29:]
    y = np.log(f.loc[known, "y_range"].clip(lower=1e-4))
    fitted = sm.OLS(y, x.loc[known]).fit()
    centre = fitted.predict(x.iloc[[-1]]).values[0]
    error = fitted.resid.quantile(QUANTILES).values
    return np.expm1(np.exp(centre + error)) * 100


def save_once(row):
    con = connect()
    with con:
        added = con.execute("""
            INSERT OR IGNORE INTO range_forecasts
                (made_for, model, made_at, last_close, low_pct, mid_pct, high_pct)
            VALUES (?, ?, ?, ?, ?, ?, ?)""", row).rowcount
    con.close()
    return added == 1


def make_forecast():
    now = pd.Timestamp.now(tz="UTC").tz_localize(None)
    f = load_features()
    last_vix = query("SELECT MAX(obs_date) AS d FROM observations WHERE series = 'vix'")["d"][0]
    check_fresh(f.index[-1], pd.Timestamp(last_vix), now)
    made_for = (f.index[-1] + DAY).strftime("%Y-%m-%d")
    low, mid, high = (float(v) for v in next_range(f))
    is_new = save_once((made_for, "harx", now.isoformat(timespec="seconds"),
                        float(f["close"].iloc[-1]), low, mid, high))
    return made_for, is_new


def track_record():
    return query("""
        SELECT r.made_for, substr(r.made_at, 12, 5) AS saved_utc,
               r.low_pct, r.mid_pct, r.high_pct,
               (p.high / p.low - 1) * 100 AS actual_pct
        FROM range_forecasts r LEFT JOIN prices p ON p.date = r.made_for
        WHERE r.model = 'harx'
        ORDER BY r.made_for""")


if __name__ == "__main__":
    made_for, is_new = make_forecast()
    print(f"{made_for}:", "forecast saved" if is_new else "already saved, the first forecast is kept")
    record = track_record()
    print(record.tail(10).round(2).to_string(index=False))
    done = record.dropna(subset=["actual_pct"])
    if len(done):
        inside = done["actual_pct"].between(done["low_pct"], done["high_pct"])
        print(f"inside the range: {inside.sum()} of {len(done)} finished days")