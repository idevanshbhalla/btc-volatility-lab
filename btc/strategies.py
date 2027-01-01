from typing import NamedTuple
import numpy as np
import pandas as pd
import statsmodels.api as sm
from btc.account import MAX_INVESTED, MAX_LOSS, MIN_TRADE
from btc.config import GAP_DAYS
from btc.harx import harx_inputs

PRACTICE_START = "2018-01-01"


class Setting(NamedTuple):
    default: object
    lowest: float
    highest: float
    meaning: str


ACCOUNT_SETTINGS = {
    "max_share": Setting(MAX_INVESTED, 0.0, MAX_INVESTED, "largest part of the account in Bitcoin"),
    "min_trade": Setting(MIN_TRADE, 0.01, 0.5, "changes smaller than this are skipped"),
    "max_loss": Setting(MAX_LOSS, 0.05, 1.0, "fall from the best value that sells everything, 1 = never"),
    "pause_days": Setting(0, 0, 365, "days to wait after that before trading again, 0 = forever"),
}
LOOKBACKS = Setting([30, 90, 180], 2, 300, "compare the price with this many days ago")
DAILY_RISK = Setting(0.02, 0.002, 0.1, "daily swing of the account to aim for")

STRATEGIES = {}


def strategy(**settings):
    def add(function):
        STRATEGIES[function.__name__] = (function, settings)
        return function
    return add


@strategy()
def cash(f):
    return pd.Series(0.0, index=f.index)


@strategy()
def hold(f):
    return pd.Series(1.0, index=f.index)


@strategy(lookbacks=LOOKBACKS)
def trend(f, lookbacks):
    return sum((f["close"] > f["close"].shift(n)).astype(float) for n in lookbacks) / len(lookbacks)


@strategy(daily_risk=DAILY_RISK)
def calm(f, daily_risk):
    daily_swing = f["forecast"] / np.sqrt(4 * np.log(2))
    return (daily_risk / daily_swing).clip(upper=1)


@strategy(lookbacks=LOOKBACKS, daily_risk=DAILY_RISK)
def trend_calm(f, lookbacks, daily_risk):
    return trend(f, lookbacks) * calm(f, daily_risk)

@strategy(days=Setting(20, 2, 300, "buy when the price is the highest of this many days"))
def breakout(f, days):
    return (f["close"] >= f["close"].rolling(days).max()).astype(float)

def settings_of(name):
    if name not in STRATEGIES:
        raise ValueError(f"there is no strategy called {name}, choose from {', '.join(STRATEGIES)}")
    return STRATEGIES[name][1] | ACCOUNT_SETTINGS


def check(name, settings):
    allowed = settings_of(name)
    for key, value in settings.items():
        if key not in allowed:
            raise ValueError(f"{name} has no setting called {key}, choose from {', '.join(allowed)}")
        default, lowest, highest, _ = allowed[key]
        if isinstance(value, list) != isinstance(default, list) or value == []:
            raise ValueError(f"{key} should look like {default}")
        whole = isinstance(default, int) or isinstance(default, list)
        for v in value if isinstance(value, list) else [value]:
            if type(v) not in ((int,) if whole else (int, float)) or not lowest <= v <= highest:
                raise ValueError(f"{key} must be {'whole numbers ' if whole else ''}"
                                 f"from {lowest} to {highest}, not {v}")
    return {key: s.default for key, s in allowed.items()} | settings


def shares(name, f, settings):
    function, own = STRATEGIES[name]
    return function(f, **{key: settings[key] for key in own})


def add_forecast(f, step_days=90):
    x = harx_inputs(f)
    y = np.log(f["y_range"].clip(lower=1e-4))
    parts = []
    for start in pd.date_range(PRACTICE_START, f.index[-1], freq=f"{step_days}D"):
        known = f.index[(f.index <= start - pd.Timedelta(days=GAP_DAYS)) & y.notna()][29:]
        days = f.index[(f.index >= start) & (f.index < start + pd.Timedelta(days=step_days))]
        fitted = sm.OLS(y.loc[known], x.loc[known]).fit()
        parts.append(np.exp(fitted.predict(x.loc[days])))
    return f.assign(forecast=pd.concat(parts))