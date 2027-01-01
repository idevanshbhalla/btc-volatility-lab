import warnings
import numpy as np
from statsmodels.tsa.arima.model import ARIMA
from btc.config import QUANTILES
from btc.evaluate import walk_forward, store
from btc.features import load_features

warnings.filterwarnings("ignore")
LOW, MID, HIGH = QUANTILES

# THE NAIVE MODEL
def naive(f, target):
    days = 1 if target == "y_ret_1" else 7
    dates, actual, low, high = [], [], [], []
    past = f["ret_1d"] if days ==1 else f["ret_7d"]
    for train, test in walk_forward(f, target):
        window = past[past.index < test.index[0]].tail(365)
        dates += list(test.index)
        actual += list(test[target])
        low += [window.quantile(LOW)] * len(test)
        high += [window.quantile(HIGH)] * len(test)

    store("naive", target, dates, actual, np.zeros(len(dates)), low, high)

def arima(f, name, order, seasonal=(0,0,0,0)):
    returns = f["ret_1d"].asfreq("D") * 100
    dates, actual, low, mid, high = [], [], [], [], []
    for train, test in walk_forward(f, "y_ret_1"):
        fitted = ARIMA(returns[:train.index[-1]], order=order, seasonal_order=seasonal).fit()
        known = returns[:test.index[-1] + returns.index.freq]
        updated = fitted.apply(known)
        first, last = test.index[0] + returns.index.freq, test.index[-1] + returns.index.freq
        forecast = updated.get_prediction(first, last)
        band = forecast.conf_int(alpha=0.2) / 100
        dates += list(test.index)
        actual += list(test["y_ret_1"])
        mid += list(forecast.predicted_mean / 100)
        low += list(band.iloc[:, 0])
        high += list(band.iloc[:, 1])
    store(name, "y_ret_1", dates, actual, mid, low, high)


if __name__ == "__main__":
    f = load_features()
    naive(f, "y_ret_1")
    naive(f, "y_ret_7")
    arima(f, "arima", (1, 0, 1))
    arima(f, "sarima", (1, 0, 1), (1, 0, 1, 7))
