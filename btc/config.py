from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw"
DB_PATH = ROOT / "data" / "btc.db"
BTC_CSV = ROOT / "Bitcoin Historical Data.csv"
MODELS = ROOT / "models"

FIRST_DAY = "2017-03-01"
TEST_START = "2021-01-01"
HOLDOUT_START = "2025-12-27"
GAP_DAYS = 7
QUANTILES = [0.1, 0.5, 0.9]
