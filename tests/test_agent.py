import numpy as np
import pandas as pd
import pytest
import torch
from btc.agent import Policy
from btc.portfolio import COST, MAX_COIN, gate, rules, simulate, votes
from btc.signals import prepare


def fake():
    random = np.random.default_rng(3)
    times = pd.date_range("2022-01-01", periods=6000, freq="1h")
    close = pd.DataFrame(100 * np.exp(np.cumsum(random.normal(0, 0.005, (6000, 3)), axis=0)),
                         index=times, columns=["btc", "eth", "sol"])
    volume = pd.DataFrame(random.uniform(1, 2, close.shape), index=times, columns=close.columns)
    return {"close": close, "high": close * 1.01, "low": close * 0.99, "volume": volume}


def test_signals_and_rules_never_use_the_future():
    t, changed = fake(), fake()
    for table in changed.values():
        table.iloc[5500:] *= 3
    a, b = prepare(t), prepare(changed)
    assert a.ok[5400].all()
    np.testing.assert_allclose(a.x[:5500], b.x[:5500])
    first, second = rules(t, a), rules(changed, b)
    for name in first:
        np.testing.assert_allclose(first[name][:5500], second[name][:5500], err_msg=name)


def test_holding_bitcoin_pays_one_fee():
    d = prepare(fake())
    rows = np.arange(5000, 5100)
    values = simulate(lambda i, held: np.array([1.0, 0, 0]), d, rows, max_loss=1.0)
    assert values.iloc[-1] == pytest.approx((1 - COST) * d.growth[5000:5099, 0].prod())


def test_live_and_training_brains_agree_and_respect_the_limits():
    d = prepare(fake())
    policy, held = Policy(d.x.shape[2]), np.array([0.2, 0.1, 0.0])
    brain = {key: v.numpy() for key, v in policy.state_dict().items()}
    live = votes([brain], d.x[-1], held, d.ok[-1], d.vol[-1])[0]
    with torch.no_grad():
        trained = policy(torch.tensor(d.x[-1:], dtype=torch.float32), torch.tensor(held[None], dtype=torch.float32),
                         torch.tensor(d.ok[-1:]), torch.tensor(d.vol[-1:], dtype=torch.float32))[0].numpy()
    np.testing.assert_allclose(live, trained, atol=1e-5)
    assert live.min() >= 0 and live.max() <= MAX_COIN + 1e-9 and live.sum() <= 1 + 1e-9


def test_the_gate_needs_a_good_reason():
    choices = np.zeros((10, 3))
    choices[:, 0] = 0.3   # all agree
    choices[:5, 1] = 0.3  # only half agree
    choices[:, 2] = 0.3   # all agree, but this coin traded 2 hours ago
    new, _, why = gate(choices, np.zeros(3), np.array([100, 100, 2]))
    np.testing.assert_allclose(new, [0.3, 0, 0])
    assert list(why) == ["go", "brains disagree", "traded too recently"]
