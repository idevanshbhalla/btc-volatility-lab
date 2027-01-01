import sqlite3
import pandas as pd
from btc.config import DB_PATH

SCHEMA = """

CREATE TABLE IF NOT EXISTS prices (
    date TEXT PRIMARY KEY,
    open REAL NOT NULL,
    high REAL NOT NULL,
    low REAL NOT NULL,
    close REAL NOT NULL,
    source TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS observations (
    series TEXT not null,
    obs_date TEXT not null,
    available_date TEXT NOT NULL,
    value REAL NOT NULL,
    PRIMARY KEY (series, obs_date)
);

CREATE TABLE IF NOT EXISTS backtest (
    model TEXT NOT NULL,
    target TEXT NOT NULL,
    date TEXT NOT NULL,
    q10 REAL,
    q50 REAL NOT NULL,
    q90 REAL,
    actual REAL NOT NULL,
    PRIMARY KEY (model, target, date)
);

CREATE TABLE IF NOT EXISTS forecasts (
    made_for TEXT NOT NULL,
    model TEXT NOT NULL,
    made_at TEXT NOT NULL,
    last_close REAL NOT NULL,
    low_price REAL NOT NULL,
    mid_price REAL NOT NULL,
    high_price REAL NOT NULL,
    PRIMARY KEY (made_for, model)
);


CREATE TABLE IF NOT EXISTS news (
    url TEXT PRIMARY KEY,
    published TEXT NOT NULL,
    source TEXT NOT NULL,
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    tone REAL
);

CREATE TABLE IF NOT EXISTS range_forecasts (
    made_for TEXT NOT NULL,
    model TEXT NOT NULL,
    made_at TEXT NOT NULL,
    last_close REAL NOT NULL,
    low_pct REAL NOT NULL,
    mid_pct REAL NOT NULL,
    high_pct REAL NOT NULL,
    PRIMARY KEY (made_for, model)
);

CREATE TABLE IF NOT EXISTS trades (
    id INTEGER PRIMARY KEY,
    time TEXT NOT NULL,
    strategy TEXT NOT NULL,
    coin TEXT NOT NULL,
    units REAL NOT NULL,
    price REAL NOT NULL,
    fee REAL NOT NULL,
    reason TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS equity (
    time TEXT NOT NULL,
    strategy TEXT NOT NULL,
    value REAL NOT NULL,
    PRIMARY KEY (time, strategy)
);

CREATE TABLE IF NOT EXISTS strategy_versions (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    strategy TEXT NOT NULL,
    settings TEXT NOT NULL,
    made_by TEXT NOT NULL,
    made_at TEXT NOT NULL,
    status TEXT NOT NULL,
    note TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS strategy_results (
    version INTEGER NOT NULL,
    period TEXT NOT NULL,
    profit_pct REAL NOT NULL,
    worst_fall_pct REAL NOT NULL,
    sharpe REAL NOT NULL,
    trades INTEGER NOT NULL,
    fees REAL NOT NULL,
    stops INTEGER NOT NULL,
    PRIMARY KEY (version, period)
);

CREATE TABLE IF NOT EXISTS stops (
    time TEXT NOT NULL,
    strategy TEXT NOT NULL,
    value REAL NOT NULL,
    PRIMARY KEY (time, strategy)
);

"""

def connect():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(DB_PATH)
    con.executescript(SCHEMA)
    return con


def save(df, table):
    cols = ", ".join(df.columns)
    marks = ", ".join("?" for _ in df.columns)
    rows = df.astype(object).where(df.notna(), None).values.tolist()
    con = connect()
    with con:
        con.executemany(f"INSERT OR REPLACE INTO {table} ({cols}) VALUES ({marks})", rows)
    con.close()
    return len(rows)


def query(sql, params=()):
    con = connect()
    df = pd.read_sql_query(sql, con, params=params)
    con.close()
    return df

