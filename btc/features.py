import numpy as np
import pandas as pd
from btc.config import RAW, FIRST_DAY
from btc.db import query

GROUPS = {
    "price" : ["ret_1d", "ret_7d", "vol_7d", "vol_30d", "range_1d", "volume_ratio", "dist_ath", "next_weekday"],
    "macro" : ["gold_5d", "dollar_5d", "nasdaq_5d", "vix", "real_rate_20d", "cpi_yoy", "days_to_fed"],
    "onchain" : ["netflow_7d", "mvrv"],
    "attention" : ["wiki_ratio", "policy_7d", "geopolitical_7d", "news_ratio", "news_tone_7d"]
}

def change(n):
    return lambda s: np.log(s / s.shift(n))

def log_mean(n):
    return lambda s: np.log(s.rolling(n).mean())

def versus_month(s):
    return np.log(s.rolling(7).mean() / s.rolling(30).mean())

EXTERNAL = {
    "volume_ratio" : ('volume', lambda s: np.log(s / s.rolling(30).mean())),
    "gold_5d": ("gold", change(5)),
    "dollar_5d": ("dollar", change(5)),
    "nasdaq_5d": ("nasdaq", change(5)),
    "vix": ("vix", np.log),
    "real_rate_20d": ("real_rate", lambda s: s - s.shift(20)),
    "cpi_yoy": ("cpi_yoy", lambda s: s),
    "netflow_7d": ("netflow", lambda s: s.rolling(7).mean()),
    "mvrv": ("mvrv", np.log),
    "wiki_ratio": ("wiki", versus_month),
    "policy_7d": ("policy", log_mean(7)),
    "geopolitical_7d": ("geopolitical", log_mean(7)),
    "news_ratio": ("news_count", versus_month),
    "news_tone_7d": ("news_tone", lambda s: s.rolling(7).mean())
}

def price_features(prices):
    p = prices.set_index("date")
    log_close = np.log(p["close"])
    f = pd.DataFrame(index=p.index)
    f["close"] = p["close"]
    f["ret_1d"] = log_close.diff()
    f["ret_7d"] = log_close.diff(7)
    f["vol_7d"] = f["ret_1d"].rolling(7).std()
    f["vol_30d"] = f["ret_1d"].rolling(30).std()
    f["range_1d"] = np.log(p["high"] / p["low"])
    f["dist_ath"] = np.log(p["close"] / p["high"].cummax())
    f["next_weekday"] = (f.index + pd.Timedelta(days=1)).day_of_week
    return f

def days_to_fed(days):
    meetings = pd.to_datetime(pd.read_csv(RAW / "fomc_dates.csv")["date"]).sort_values().values
    position = np.searchsorted(meetings, days.values, side="right")
    assert position.max() < len(meetings), "add the next Fed meeting to fomc_dates.csv"
    return (meetings[position] - days.values) / np.timedelta64(1, "D")

def as_of(days, obs, transform):
    obs = obs.sort_values("obs_date")
    values = pd.DataFrame({"available_date": obs["available_date"].values,
                           "x": transform(obs["value"].reset_index(drop=True)).values})
    values = values.dropna().sort_values("available_date", kind="stable")
    joined = pd.merge_asof(pd.DataFrame({"date": days}), values,
                           left_on="date", right_on="available_date", direction="backward")
    return joined["x"].values

def add_targets(f):
    log_close = np.log(f["close"])
    f["y_ret_1"] = log_close.shift(-1) - log_close
    f["y_ret_7"] = log_close.shift(-7) - log_close
    f["y_range"] = f["range_1d"].shift(-1)
    return f

def build(prices, observations):
    f = price_features(prices)
    f["days_to_fed"] = np.nan
    late = f.index >= FIRST_DAY
    f.loc[late, "days_to_fed"] = days_to_fed(f.index[late])
    for name, (series, transform) in EXTERNAL.items():
        obs = observations[observations["series"] == series]
        if len(obs):
            f[name] = as_of(f.index, obs, transform)
    f = add_targets(f)
    return f[f.index >= FIRST_DAY]

def load_features():
    prices = query("SELECT date, open, high, low, close FROM prices ORDER BY date")
    observations = query("SELECT * FROM observations")
    prices["date"] = pd.to_datetime(prices["date"]).astype("datetime64[ns]")
    for col in ("obs_date", "available_date"):
        observations[col] = pd.to_datetime(observations[col]).astype("datetime64[ns]")
    return build(prices, observations)


def feature_names(f, groups=tuple(GROUPS)):
    return [c for g in groups for c in GROUPS[g] if c in f.columns]

if __name__ == "__main__":
    f = load_features()
    names = feature_names(f)
    print(f"{len(f)} days, {len(names)} feature columns, {f.index[0].date()} to {f.index[-1].date()}")
    print("blank values:", int(f[names].isna().sum().sum()))
    print(f[names].tail(1).T.round(4).to_string(header=False))


