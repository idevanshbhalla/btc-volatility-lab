import sys
import numpy as np
import pandas as pd
from btc.agent import SEEDS, learn, usable
from btc.coins import BARS, history
from btc.config import GAP_DAYS
from btc.portfolio import COST, MAX_LOSS, NO_STOP, decide, rules, score, simulate
from btc.signals import prepare


def chance_better(a, b, tries=2000, block=20 * BARS):
    """Shuffles 20-day blocks: how often does a still beat b for the same risk?"""
    a, b = (np.log(v).diff().dropna() for v in (a, b))
    gap = (a / a.std() - b / b.std()).to_numpy()
    total = np.concatenate([[0], gap.cumsum()])
    start = np.random.default_rng(0).integers(0, len(gap) - block, (tries, len(gap) // block))
    return ((total[start + block] - total[start]).sum(axis=1) > 0).mean()


if __name__ == "__main__":
    years = [2026] if "final" in sys.argv else [2022, 2023, 2024, 2025]
    t = history()
    d = prepare(t)
    brains = {}
    for year in years:
        known = usable(d, pd.Timestamp(f"{year}-01-01") - pd.Timedelta(days=GAP_DAYS))
        brains[year] = [learn(d, known, seed) for seed in SEEDS]
        print(f"{year}: ten brains learned from {len(known)} earlier candles", flush=True)
    rows = np.flatnonzero((d.times >= pd.Timestamp(f"{years[0]}-01-01")) &
                          (d.times < pd.Timestamp(f"{years[-1] + 1}-01-01")))

    def agent(seeds, cost=COST):
        return simulate(lambda i, held: decide([brains[d.times[i].year][s] for s in seeds],
                                               d.x[i], held, d.ok[i], d.vol[i]), d, rows, cost)

    values = {name: simulate(lambda i, held, w=w: w[i], d, rows, max_loss=1.0 if name in NO_STOP else MAX_LOSS)
              for name, w in rules(t, d).items()}
    table = pd.DataFrame({name: score(v) for name, v in values.items()}).T
    best = table["sharpe"].idxmax()
    bar = table.loc[best, "sharpe"]
    team = agent(SEEDS)
    table.loc["agent"] = score(team)
    runs = [score(agent([s]))["sharpe"] for s in SEEDS]
    print(table.sort_values("sharpe", ascending=False).round(2).to_string())
    print("the ten runs:", np.round(runs, 2))

    checks = {f"beats the best rule ({best})": table.loc["agent", "sharpe"] > bar,
              "at least 8 of 10 runs beat it": sum(r > bar for r in runs) >= 8,
              "at least 90% sure it is not luck": chance_better(team, values[best]) >= 0.9,
              "makes money with double costs": agent(SEEDS, 2 * COST).iloc[-1] > 1}
    for text, passed in checks.items():
        print("PASS" if passed else "FAIL", text)
    print("RESULT:", "passed" if all(checks.values()) else "not passed")