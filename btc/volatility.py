import numpy as np
import pandas as pd
import statsmodels.api as sm
from arch import arch_model
from btc.evaluate import walk_forward, store
from btc.features import load_features

def har_inputs(f):
    size = np.log(f["range_1d"].clip(lower=1e-4))
    x = pd.DataFrame({"day" : size, "week" : size.rolling(7).mean(), "month": size.rolling(30).mean()})
    return  sm.add_constant(x)

def har(f):
    x = har_inputs(f)
    dates, actual, same, low, mid, high = [], [], [], [], [], []
    for train, test in walk_forward(f, "y_range"):
        rows = train.index[29:]
        y = np.log(train.loc[rows, "y_range"].clip(lower=1e-4))
        fitted = sm.OLS(y, x.loc[rows]).fit()
        centre = fitted.predict(x.loc[test.index])
        error = fitted.resid.quantile([0.1, 0.5, 0.9]).values
        dates += list(test.index)
        actual += list(test["y_range"])
        same += list(test["range_1d"])
        low += list(np.exp(centre + error[0]))
        mid += list(np.exp(centre + error[1]))
        high += list(np.exp(centre + error[2]))
    store("har", "y_range", dates, actual, mid, low, high)
    return dates, actual, same

def same_as_today(f):
    dates, actual, mid, low, high = [], [], [], [], []
    growth = np.log(f["y_range"] / f["range_1d"])
    for train, test in walk_forward(f, "y_range"):
        low_step, high_step = growth[train.index].quantile([0.1, 0.9])
        dates += list(test.index)
        actual += list(test["y_range"])
        mid += list(test["range_1d"])
        low += list(test["range_1d"] * np.exp(low_step))
        high += list(test["range_1d"] * np.exp(high_step))
    store("same_as_today", "y_range", dates, actual, mid, low, high)

def garch(f):
    returns = f["ret_1d"].dropna() * 100
    dates, actual, low, mid, high = [], [], [], [], []
    for train, test in walk_forward(f, "y_ret_1"):
        model = arch_model(returns[:test.index[-1]], mean="Constant", vol="GARCH", p=1, q=1, dist="t")
        fitted = model.fit(last_obs=train.index[-1] + pd.Timedelta(days=1), disp="off")
        forecast = fitted.forecast(horizon=1, start=test.index[0])
        sigma = np.sqrt(forecast.variance["h.1"].loc[test.index])
        centre = forecast.mean["h.1"].loc[test.index]
        edge = model.distribution.ppf([0.1, 0.9], fitted.params[-1:])
        dates += list(test.index)
        actual += list(test["y_ret_1"])
        mid += list(centre / 100)
        low += list((centre + edge[0] * sigma) / 100)
        high += list((centre + edge[1] * sigma) / 100)
    store("garch", "y_ret_1", dates, actual, mid, low, high)

if __name__ == "__main__":
    f = load_features()
    same_as_today(f)
    har(f)
    garch(f)

