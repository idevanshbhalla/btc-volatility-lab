import json
import sys
import pandas as pd
from btc.db import connect, query
from btc.strategies import ACCOUNT_SETTINGS, check

STATUSES = ("testing", "live", "off")
STARTERS = [("cash", {}), ("hold", {"max_loss": 1.0}), ("trend", {}), ("calm", {}), ("trend_calm", {})]


def load_versions():
    table = query("SELECT * FROM strategy_versions ORDER BY version")
    table["settings"] = table["settings"].map(json.loads)
    return table


def add_version(name, strategy, changes, made_by="me", note=""):
    blocked = set(changes) & set(ACCOUNT_SETTINGS)
    if made_by != "me" and blocked:
        raise ValueError(f"only you can change {', '.join(sorted(blocked))}")
    table = load_versions()
    earlier = table[table["name"] == name]
    start = {}
    if len(earlier):
        last = earlier.iloc[-1]
        if last["strategy"] != strategy:
            raise ValueError(f"{name} already uses {last['strategy']}, choose another name")
        start = last["settings"]
    settings = check(strategy, start | changes)
    if settings == start:
        return int(last["version"])
    con = connect()
    with con:
        row = con.execute("""
            INSERT INTO strategy_versions (name, strategy, settings, made_by, made_at, status, note)
            VALUES (?, ?, ?, ?, ?, 'testing', ?)""",
            (name, strategy, json.dumps(settings), made_by,
             pd.Timestamp.now(tz="UTC").strftime("%Y-%m-%dT%H:%M:%S"), note))
    con.close()
    return row.lastrowid


def set_status(version, status):
    if status not in STATUSES:
        raise ValueError(f"the status must be one of {', '.join(STATUSES)}")
    con = connect()
    with con:
        found = con.execute("SELECT name FROM strategy_versions WHERE version = ?", (version,)).fetchone()
        if not found:
            raise ValueError(f"there is no version {version}")
        if status == "live":
            con.execute("UPDATE strategy_versions SET status = 'off' WHERE name = ? AND status = 'live'", found)
        con.execute("UPDATE strategy_versions SET status = ? WHERE version = ?", (status, version))
    con.close()


if __name__ == "__main__":
    if not len(load_versions()):
        for name, changes in STARTERS:
            add_version(name, name, changes, note="starting version")
    command = sys.argv[1:]
    if command and command[0] == "add":
        name, strategy, *pairs = command[1:]
        changes = {key: json.loads(value) for key, value in (pair.split("=", 1) for pair in pairs)}
        print("saved as version", add_version(name, strategy, changes))
    elif command and command[0] in STATUSES:
        set_status(int(command[1]), command[0])
    table = load_versions()
    table["settings"] = table["settings"].map(json.dumps)
    print(table[["version", "name", "strategy", "status", "made_by", "settings"]].to_string(index=False))