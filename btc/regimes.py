import numpy as np
import pandas as pd
from hmmlearn.hmm import GaussianHMM
from btc.features import load_features

NAMES = ["calm", "normal", "stormy"]


def fit_regimes(f):
    raw = pd.DataFrame({"ret": f["ret_1d"], "size": np.log(f["range_1d"].clip(lower=1e-4))})
    x = ((raw - raw.mean()) / raw.std()).values
    models = [GaussianHMM(3, covariance_type="full", n_iter=200, random_state=s).fit(x) for s in range(5)]
    model = max(models, key=lambda m: m.score(x))
    order = np.argsort(model.means_[:, 1])
    return model, x, order


def current_regime(f):
    model, x, order = fit_regimes(f)
    chance = model.predict_proba(x)[-1][order]
    return dict(zip(NAMES, chance.round(3).tolist()))


def summary(f):
    model, x, order = fit_regimes(f)
    state = pd.Series(model.predict(x), index=f.index).map({s: NAMES[i] for i, s in enumerate(order)})
    table = f.groupby(state).agg(days=("ret_1d", "size"), daily_move=("ret_1d", "std"),
                                 avg_range=("range_1d", "mean")).loc[NAMES]
    table["typical_stay_days"] = 1 / (1 - np.diag(model.transmat_)[order])
    return table


if __name__ == "__main__":
    f = load_features()
    print(summary(f).round(3).to_string())
    print("today:", current_regime(f))