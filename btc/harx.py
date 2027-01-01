import numpy as np
import pandas as pd
import statsmodels.api as sm
from btc.config import QUANTILES
from btc.evaluate import walk_forward, store
from btc.features import load_features


def harx_inputs(f):
    size = np.log(f["range_1d"].clip(lower=1e-4))
    x = pd.DataFrame({"day": size, "week": size.rolling(7).mean(), "month": size.rolling(30).mean(),
                      "vix": f["vix"], "volume_ratio": f["volume_ratio"]})
    for day in range(1, 7):
        x[f"weekday_{day}"] = (f["next_weekday"] == day).astype(float)
    return sm.add_constant(x)


def harx(f):
    x = harx_inputs(f)
    dates, actual, bands = [], [], []
    for train, test in walk_forward(f, "y_range"):
        rows = train.index[29:]
        y = np.log(train.loc[rows, "y_range"].clip(lower=1e-4))
        fitted = sm.OLS(y, x.loc[rows]).fit()
        centre = fitted.predict(x.loc[test.index]).values
        error = fitted.resid.quantile(QUANTILES).values
        dates += list(test.index)
        actual += list(test["y_range"])
        bands.append(np.exp(centre[:, None] + error))
    bands = np.vstack(bands)
    store("harx", "y_range", dates, actual, bands[:, 1], bands[:, 0], bands[:, 2])
    return fitted


if __name__ == "__main__":
    fitted = harx(load_features())
    print(fitted.params.round(3).to_string())