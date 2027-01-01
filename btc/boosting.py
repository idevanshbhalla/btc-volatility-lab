import sys
import numpy as np
import pandas as pd
import xgboost as xgb

from btc.config import QUANTILES
from btc.evaluate import walk_forward, store, leaderboard
from btc.features import load_features, feature_names, GROUPS

SETTINGS = dict(objective="reg:quantileerror", quantile_alpha=np.array(QUANTILES), n_estimators=150, learning_rate=0.03, max_depth=3, min_child_weight=20, subsample=0.7, colsample_bytree=0.7, reg_lambda=5.0, random_state=42, n_jobs=4)

def scale(f, target):
    if target == "y_range":
        return f["range_1d"].rolling(7, min_periods=1).mean().clip(lower=1e-4)
    return f["vol_30d"] * (np.sqrt(7) if target == "y_ret_7" else 1.0)


def fit(train, target, names, size):
    model = xgb.XGBRegressor(**SETTINGS)
    model.fit(train[names], train[target] / size[train.index])
    return model


def predict(model, rows, names, size):
    raw = np.sort(model.predict(rows[names]), axis=1)
    return raw * size[rows.index].values[:, None]


def backtest(f, target, names, label):
    size = scale(f, target)
    dates, actual, bands = [], [], []
    for train, test in walk_forward(f, target):
        model = fit(train, target, names, size)
        dates += list(test.index)
        actual += list(test[target])
        bands.append(predict(model, test, names, size))
    bands = np.vstack(bands)
    store(label, target, dates, actual, bands[:, 1], bands[:, 0], bands[:, 2])


def ablation(f, target):
    for group in GROUPS:
        kept = [g for g in GROUPS if g != group]
        backtest(f, target, feature_names(f, kept), f"xgb_no_{group}")


def importance(f, target):
    import shap
    names = feature_names(f)
    train = f[f[target].notna()]
    model = fit(train, target, names, scale(f, target))
    values = shap.TreeExplainer(model).shap_values(train[names].tail(1000))
    size = np.abs(np.asarray(values))
    axes = tuple(i for i, n in enumerate(size.shape) if n != len(names))
    return pd.Series(size.mean(axis=axes), index=names).sort_values(ascending=False)


if __name__ == "__main__":
    f = load_features()
    for target in ("y_ret_1", "y_ret_7", "y_range"):
        backtest(f, target, feature_names(f), "xgboost")
    if "ablation" in sys.argv:
        ablation(f, "y_range")
        print(leaderboard("y_range").round(5).to_string())