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

## Trading agent (in progress)

The goal is an agent that learns to trade by reinforcement learning, starting with $10,000 of virtual money. No real orders are placed.

- **Working:** virtual accounts that trade at live prices, pay a 0.15% fee, cannot borrow and keep a reason for every trade. Cash and buy and hold run as the comparison.
- **Daily run:** `.github/workflows/daily.yml` starts `server/daily.sh` on GitHub at about 00:17 UTC. It updates prices, trades, makes the forecast, saves news and publishes the website. The database stays in a separate private repository.
- **Not built yet:** the learning agent and the news filter.

## How it is tested

- Models learn from older days, skip 7 days, then forecast the next 90 days. This repeats through time.
- Every input is stored with the date it became public, so nothing from the future is used.

## Folders

| Path | What is inside |
|---|---|
| `btc/` | Data download, features, models and scoring |
| `tests/` | Data and leak tests |
| `web/` | The website: plain HTML, CSS and JavaScript, with a 3D scene made with three.js |
| `export_web.py` | Writes `web/data.json` from the local database |

The database, downloaded data and model files are not in this repository.

## Work on the website

Run it:

```
python -m http.server 8123 --directory web
```

Then open http://localhost:8123.

Update its numbers after running the models:

```
uv run --offline python export_web.py
```

Where to change things:

| To change | Open |
|---|---|
| The words next to the 3D scenes | `web/pages/story.js` |
| What is built so far (Built, In progress, Next, Later) | `PROGRESS` at the top of `web/pages/story.js` |
| Daily jobs, news sources and the practice exam | `JOBS`, `SOURCES` and `RUNS` in `web/pages/story.js`; their 3D models are in `web/scene/workshop.js` |
| Trade diary and value lines | `web/pages/diary.js` |
| Account names and what each strategy does | `NAMES` and `STRATEGIES` at the top of `web/pages/story.js` |
| Past days, accuracy and method | the file of that name in `web/pages/` |
| Camera positions, lights, desk objects, robot movement | `web/scene/stage.js` (camera positions are in `SHOTS`) |
| The robot and coin models | `web/scene/bot.js` |
| Colours and layout | `web/styles.css` |

To add a section to the dark record area, copy a file in `web/pages/`, add a `<section>` with the same `id` and a menu link to `web/index.html`, and add the page to the list in `web/app.js`. `web/parts.js` has ready-made pieces, such as the day table and bar charts. All 3D models are made in code, so there are no model files to manage.

 Every push to `main` that changes `web/` publishes the site again.

This is a research project, not investment advice.
