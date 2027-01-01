import numpy as np
import pandas as pd
from btc.config import HOLDOUT_START, TEST_START
from btc.db import save
from btc.features import load_features
from btc.market import Market, play
from btc.strategies import ACCOUNT_SETTINGS, PRACTICE_START, add_forecast, shares
from btc.versions import load_versions

PERIODS = {"practice": (PRACTICE_START, TEST_START), "test": (TEST_START, HOLDOUT_START)}


def run(f, strategy, settings, period):
    start, end = PERIODS[period]
    days = f.index[(f.index >= start) & (f.index < end)]
    market = Market(f.loc[days, "close"], **{key: settings[key] for key in ACCOUNT_SETTINGS})
    values = play(market, shares(strategy, f, settings).get)
    daily = np.log(values).diff().dropna()
    return {"profit_pct": (values.iloc[-1] / values.iloc[0] - 1) * 100,
            "worst_fall_pct": (values / values.cummax() - 1).min() * 100,
            "sharpe": daily.mean() / daily.std() * np.sqrt(365) if daily.std() > 0 else 0.0,
            "trades": market.trades, "fees": market.fees, "stops": market.stops}


if __name__ == "__main__":
    f = add_forecast(load_features())
    versions = load_versions()
    versions = versions[versions["status"] != "off"]
    if versions.empty:
        raise SystemExit("There are no versions yet. Run btc.versions first.")
    for period, (start, end) in PERIODS.items():
        table = pd.DataFrame([{"version": v.version, "period": period, **run(f, v.strategy, v.settings, period)}
                              for v in versions.itertuples()])
        save(table, "strategy_results")
        table.insert(1, "name", versions["name"].values)
        print(f"\n=== {period} years, {start} to {end} ===")
        print(table.drop(columns="period").sort_values("sharpe", ascending=False).round(2).to_string(index=False))
    print(f"\n{len(load_versions())} versions tried so far. The more you try, the more likely the best one is luck.")