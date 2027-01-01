import sys
import pandas as pd
import requests
from btc.account import holdings, live_prices, rebalance, report
from btc.db import query
from btc.features import load_features
from btc.strategies import add_forecast, shares
from btc.update_prices import update_bitcoin, update_vix
from btc.versions import load_versions

DAY = pd.Timedelta(days=1)


def update_data():
    print("new days added:", update_bitcoin())
    try:
        update_vix()
    except requests.RequestException as error:
        print("VIX not updated, the last known value will be used:", error)


def check_prices(f, now):
    yesterday = now.normalize() - DAY
    if f.index[-1] != yesterday:
        raise SystemExit(f"Prices end on {f.index[-1].date()}, but {yesterday.date()} is needed. Nothing was traded.")


def wanted_share(f, version):
    share = shares(version.strategy, f, version.settings).iloc[-1]
    if pd.isna(share):
        raise ValueError("no decision, because a number it needs is missing")
    return min(float(share), version.settings["max_share"])


def traded_today(name, now):
    return query("SELECT COUNT(*) AS n FROM equity WHERE strategy = ? AND time >= ?",
                 (name, now.strftime("%Y-%m-%d")))["n"][0] > 0


def trade_all(f, versions, prices, now, preview=False):
    failed = []
    for version in versions.itertuples():
        try:
            share = wanted_share(f, version)
            line = f"{version.name:<14}version {version.version} wants {share:.0%} in Bitcoin"
            if preview:
                print(line)
            elif traded_today(version.name, now):
                print(f"{line}, already done today")
            else:
                rules = {key: version.settings[key] for key in ("min_trade", "max_loss", "pause_days")}
                value, trades = rebalance(version.name, {"btc": share}, prices,
                                          f"version {version.version} wants {share:.0%} in Bitcoin",
                                          now.strftime("%Y-%m-%dT%H:%M:%S"), **rules)
                done = "; ".join(f"{'bought' if t['units'] > 0 else 'sold'} {abs(t['units']):.4f}, {t['reason']}"
                                 for t in trades)
                print(f"{line}. {done or 'no trade needed'}. Account: ${value:,.2f}")
        except Exception as error:
            failed.append(version.name)
            print(f"FAILED {version.name}: {type(error).__name__}: {error}")
    return failed


def unmanaged(live_names):
    names = query("SELECT DISTINCT strategy FROM trades")["strategy"]
    return [name for name in names if name not in live_names and holdings(name)[1]]


if __name__ == "__main__":
    versions = load_versions()
    versions = versions[versions["status"] == "live"]
    if versions.empty:
        raise SystemExit("No version is live. Choose one with: btc.versions live <number>")
    update_data()
    now = pd.Timestamp.now(tz="UTC").tz_localize(None)
    f = load_features()
    check_prices(f, now)
    f = add_forecast(f)
    prices = live_prices(["btc"])
    print(f"{now:%Y-%m-%d %H:%M} UTC, Bitcoin ${prices['btc']['buy']:,.0f}")
    failed = trade_all(f, versions, prices, now, preview="preview" in sys.argv)
    for name in unmanaged(set(versions["name"])):
        print(f"NOTE {name} still holds Bitcoin but has no live version, so nothing was done")
    print(report().to_string(index=False))
    if failed:
        raise SystemExit("failed: " + ", ".join(failed))