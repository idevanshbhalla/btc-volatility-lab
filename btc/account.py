import pandas as pd
from btc.db import query, save
from btc.download import get
import requests

START_CASH = 10_000
FEE = 0.0015  # 0.15% per trade
MIN_TRADE = 0.05
MAX_INVESTED = 1.0
MAX_LOSS = 0.25

def live_prices(coins):
    prices = {}
    for coin in coins:
        try:
            reply = get(f"https://www.bitstamp.net/api/v2/ticker/{coin}usd/").json()
        except requests.RequestException:
            reply = get(f"https://api.exchange.coinbase.com/products/{coin.upper()}-USD/ticker").json()
        prices[coin] = {"buy" : float(reply["ask"]), "sell" : float(reply["bid"])}
    return prices

def holdings(strategy):
    rows = query("""
        SELECT coin, SUM(units) AS units, SUM(units * price + fee) AS spent
        FROM trades WHERE strategy = ? GROUP BY coin""", (strategy,))
    cash = START_CASH - rows["spent"].sum()
    units = {r.coin: r.units for r in rows.itertuples() if r.units > 1e-9}
    return cash, units

def account_value(cash, units, prices):
    return cash + sum(n * prices[coin]["sell"] for coin, n in units.items())

def safety_stop(strategy, value, now, max_loss, pause_days):
    last = query("SELECT MAX(time) AS t FROM stops WHERE strategy = ?", (strategy,))["t"][0]
    peak, since = START_CASH, ""
    if last:
        if not pause_days:
            return "safety stop: this account no longer trades"
        restart = pd.Timestamp(last).normalize() + pd.Timedelta(days=pause_days)
        if pd.Timestamp(now) < restart:
            return f"safety pause until {restart.date()}"
        peak, since = value, str(restart.date())
    best = query("SELECT MAX(value) AS v FROM equity WHERE strategy = ? AND time >= ?", (strategy, since))["v"][0]
    if value < max(peak, best or 0) * (1 - max_loss):
        save(pd.DataFrame([{"time": now, "strategy": strategy, "value": value}]), "stops")
        return f"safety stop: down more than {max_loss:.0%} from the best value"
    return None


def rebalance(strategy, targets, prices, reason, now=None,
              min_trade=MIN_TRADE, max_loss=MAX_LOSS, pause_days=0):
    if any(share < 0 for share in targets.values()) or sum(targets.values()) > MAX_INVESTED + 1e-9:
        raise ValueError(f"{strategy} asked for a position that is not allowed: {targets}")
    now = now or pd.Timestamp.now(tz="UTC").strftime("%Y-%m-%dT%H:%M:%S")
    cash, units = holdings(strategy)
    value = account_value(cash, units, prices)
    stopped = safety_stop(strategy, value, now, max_loss, pause_days)
    if stopped:
        targets = {}

    changes = {}
    for coin in set(units) | set(targets):
        wanted = targets.get(coin, 0) * value
        held = units.get(coin, 0) * prices[coin]["sell"]
        closing = held > 0 and wanted == 0
        if closing or abs(wanted - held) >= min_trade * value:
            changes[coin] = wanted - held
    trades = []
    for coin, change in sorted(changes.items(), key=lambda item: item[1]):
        if change < 0:
            price = prices[coin]["sell"]
            n = -units[coin] if targets.get(coin, 0) == 0 else change / price
        else:
            price = prices[coin]["buy"]
            n = min(change, cash / (1 + FEE)) / price
        fee = abs(n) * price * FEE
        cash -= n * price + fee
        units[coin] = units.get(coin, 0) + n
        trades.append({"time": now, "strategy": strategy, "coin": coin, "units": n,
                       "price": price, "fee": fee, "reason": stopped or reason})
    if trades:
        save(pd.DataFrame(trades), "trades")
    value = account_value(cash, units, prices)
    save(pd.DataFrame([{"time": now, "strategy": strategy, "value": value}]), "equity")
    return value, trades


def report():
    return query("""
        SELECT e.strategy, ROUND(e.value, 2) AS value,
               ROUND((e.value / ? - 1) * 100, 2) AS profit_pct,
               (SELECT COUNT(*) FROM trades t WHERE t.strategy = e.strategy) AS trades,
               (SELECT ROUND(COALESCE(SUM(fee), 0), 2) FROM trades t WHERE t.strategy = e.strategy) AS fees
        FROM equity e
        WHERE e.time = (SELECT MAX(time) FROM equity x WHERE x.strategy = e.strategy)
        ORDER BY e.value DESC""", (START_CASH,))


if __name__ == "__main__":
    print(report().to_string(index=False))