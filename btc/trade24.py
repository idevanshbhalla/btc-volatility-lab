import json
import numpy as np
from btc.account import account_value, holdings, rebalance, report
from btc.coins import API, BAR, COINS, recent, utc_now
from btc.db import query
from btc.download import get
from btc.portfolio import BRAINS, MAX_LOSS, MIN_CHANGE, NO_STOP, PAUSE_DAYS, decide, load_brains, rules
from btc.signals import prepare

LIVE = {"coins_equal": "equal", "coins_trend": "trend"}  # account name: rule


def quotes():
    symbols = json.dumps([f"{c.upper()}USDT" for c in COINS], separators=(",", ":"))
    rows = get(API + "ticker/bookTicker", symbols=symbols).json()
    return {r["symbol"][:-4].lower(): {"buy": float(r["askPrice"]), "sell": float(r["bidPrice"])} for r in rows}


if __name__ == "__main__":
    t = recent()
    d, now = prepare(t), utc_now()
    if now - d.times[-1] >= BAR:
        raise SystemExit(f"The newest candle ended at {d.times[-1]}. Nothing was traded.")
    prices, simple, failed = quotes(), rules(t, d), []
    for name in [*LIVE, *(["agent"] if BRAINS.exists() else [])]:
        try:
            done = query("SELECT COUNT(*) AS n FROM equity WHERE strategy = ? AND time >= ?",
                         (name, d.times[-1].strftime("%Y-%m-%dT%H:%M:%S")))["n"][0]
            if done:
                print(name, "already decided for this candle")
                continue
            cash, units = holdings(name)
            value = account_value(cash, units, prices)
            held = np.array([units.get(c, 0) * prices[c]["sell"] / value for c in COINS])
            if name == "agent":
                target = decide(load_brains(), d.x[-1], held, d.ok[-1], d.vol[-1])
            else:
                target = simple[LIVE[name]][-1]
            wanted = {c: float(w) for c, w in zip(COINS, target) if w > 0}
            reason = "wants " + (", ".join(f"{c} {w:.0%}" for c, w in wanted.items() if w >= 0.01) or "only cash")
            value, trades = rebalance(name, wanted, prices, reason, now.strftime("%Y-%m-%dT%H:%M:%S"),
                                      min_trade=MIN_CHANGE, pause_days=PAUSE_DAYS,
                                      max_loss=1.0 if LIVE.get(name) in NO_STOP else MAX_LOSS)
            print(f"{name}: {reason}. {len(trades)} trades, ${value:,.2f}")
        except Exception as error:
            failed.append(name)
            print(f"FAILED {name}: {type(error).__name__}: {error}")
    print(report().to_string(index=False))
    if failed:
        raise SystemExit("failed: " + ", ".join(failed))