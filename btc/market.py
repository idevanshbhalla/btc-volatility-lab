import numpy as np
import pandas as pd
from btc.account import FEE, MAX_INVESTED, MAX_LOSS, MIN_TRADE, START_CASH


class Market:
    """Replays past days one at a time, with the same rules as the live account."""

    def __init__(self, close, max_share=MAX_INVESTED, min_trade=MIN_TRADE, max_loss=MAX_LOSS, pause_days=0):
        self.days = close.index
        self.close = close.to_numpy(float)
        self.max_share, self.min_trade = max_share, min_trade
        self.max_loss, self.pause_days = max_loss, pause_days
        self.reset()

    def reset(self):
        self.i = 0
        self.cash, self.units = START_CASH, 0.0
        self.peak, self.rest_until = START_CASH, 0
        self.trades, self.fees, self.stops = 0, 0.0, 0
        return self.days[0]

    @property
    def value(self):
        return self.cash + self.units * self.close[self.i]

    def safe(self, share):
        if self.i == self.rest_until:
            self.peak = self.value
        if self.i >= self.rest_until and self.value < self.peak * (1 - self.max_loss):
            self.stops += 1
            self.rest_until = self.i + (self.pause_days or len(self.days))
        return 0 if self.i < self.rest_until else min(share, self.max_share)

    def trade(self, share):
        if not 0 <= share <= 1:
            raise ValueError(f"the share must be between 0 and 1, not {share}")
        share = self.safe(share)
        value, price = self.value, self.close[self.i]
        held = self.units * price
        change = share * value - held
        closing = held > 0 and share == 0
        if closing or abs(change) >= self.min_trade * value:
            if change > 0:
                change = min(change, self.cash / (1 + FEE))
            fee = abs(change) * FEE
            self.units = 0.0 if closing else self.units + change / price
            self.cash -= change + fee
            self.fees += fee
            self.trades += 1
        self.peak = max(self.peak, self.value)

    def step(self, share):
        before = self.value
        self.trade(share)
        self.i += 1
        reward = np.log(self.value / before)
        done = self.i == len(self.days) - 1
        return self.days[self.i], reward, done


def play(market, choose):
    day, done = market.reset(), False
    values = {day: market.value}
    while not done:
        day, _, done = market.step(choose(day))
        values[day] = market.value
    return pd.Series(values)