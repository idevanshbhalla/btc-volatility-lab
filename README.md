# BTC Volatility Lab

How far will Bitcoin's price move tomorrow? This project forecasts the size of the next day's move, not its direction, and shows how often it was right.

**Dashboard:** https://idevanshbhalla.github.io/btc-volatility-lab/

## Results

Average error when forecasting the next day's range (log of high divided by low). Lower is better.

| Model | 2021 to 2025 | Final year | Inside the 80% range, final year |
|---|---|---|---|
| **HARX** | **0.0154** | **0.0124** | 81.6% |
| XGBoost | 0.0162 | 0.0127 | 82.1% |
| HAR | 0.0167 | 0.0134 | 81.9% |
| LSTM | 0.0180 | 0.0137 | 71.7% |
| Same as today | 0.0218 | 0.0168 | 78.8% |

- The final year (from 28 December 2025) was kept locked until the other models were finished. HARX was added after that and was chosen using 2021 to 2025 only.
- No model could predict up or down better than a coin flip in the final year.

## How it is tested

- Models learn from older days, skip 7 days, then forecast the next 90 days. This repeats through time.
- Every input is stored with the date it became public, so nothing from the future is used.

## Folders

| Path | What is inside |
|---|---|
| `btc/` | Data download, features, models and scoring |
| `tests/` | Data and leak tests |
| `web/` | The dashboard: plain HTML, CSS and JavaScript |
| `export_web.py` | Writes `web/data.json` from the local database |

The database, downloaded data and model files are not in this repository.

## Work on the dashboard

Run it:

```
python -m http.server 8123 --directory web
```

Then open http://localhost:8123.

Update its numbers after running the models:

```
uv run --offline python export_web.py
```

Add a page:

1. Copy a file in `web/pages/` and change its `id`, `title`, `icon` and `render`.
2. Import it in `web/app.js` and add it to `PAGES`. The menu updates itself.

`web/parts.js` has ready-made pieces, such as the day table and bar charts. Every push to `main` that changes `web/` publishes the site again.

This is a research project, not investment advice.
