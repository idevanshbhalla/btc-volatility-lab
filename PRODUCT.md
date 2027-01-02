# Product

## Platform

web

## Stack

delegated: static HTML, CSS and JavaScript with a JSON data snapshot, because GitHub Pages hosts it free and it needs no build step or server.

## Users

Primary: interviewers and hiring managers for data science, machine learning and AI roles, opening a link for about a minute to judge the work. Secondary: the project's author, checking results.

## Product Purpose

Forecast how far Bitcoin's price will move the next day (the daily high-low range) and show honestly how good those forecasts are. Success means an interviewer understands the problem, the method and the evidence within a minute, and can look up any past day.

## Positioning

It forecasts the size of the move, not the direction, and it shows the days it got wrong. Direction was tested and came out close to a coin flip.

## Operating Context

Opened from a CV, a portfolio or a GitHub link, on a laptop or a phone, often during or just before an interview.

## Capabilities and Constraints

- Static website on GitHub Pages. No backend, login, live prices on the page, chat agent or real trading.
- All figures come from the project's own database and code. The site shows a dated snapshot and must say which date it covers.
- Virtual (paper) trading works for simple accounts, such as cash, buy and hold and trend following. Each starts with $10,000 of virtual money. The accounts section shows them from the `trades` and `equity` tables.
- The learning agent and the news filter are not built yet and must not be presented as working. The automatic daily run on GitHub Actions counts as working only after its first successful run. Their status is the `progress` list in `web/pages/story.js`. The daily run and the agent switch to "Built" by themselves when `data.json` shows that they run.
- The daily run, news trays, practice exam and trade diary only show what is in the database. Empty places (rods, trays, the agent's stand) mean "not done yet". Never fill them with examples.
- Terms: on screen, "range" is how far the day's high was above its low, in percent. Model scores (MAE) use the log of high divided by low. The 80% band is the forecast's 10% and 90% points.
- Not investment advice.

- Confirmed by the author: it must be an easy dashboard that anyone can understand, and easy to extend with new features later.

## Evidence on Hand

- `data/btc.db`: 6,007 daily prices and walk-forward forecasts for 1 January 2021 to 26 December 2025, plus a locked final year.
- 2021-2025 range error (MAE): HARX 0.0154, XGBoost 0.0162, HAR 0.0167, LSTM 0.0180, same as today 0.0218.
- Locked year range error: HARX 0.0124, XGBoost 0.0127, HAR 0.0134, LSTM 0.0137, same as today 0.0168. HARX was added after the other models had been scored on that year.
- 8 automated tests, including a leak test.
- No testimonials, users, customers or real trading profits exist. Do not invent any.

## Product Principles

1. Show the misses as clearly as the hits.
2. Every number must be traceable to the project's database.
3. Say what the forecast cannot do.
4. Plain words first, technical terms second.

## Accessibility & Inclusion

Keyboard access for every control, visible focus, WCAG AA contrast, reduced motion respected, and no meaning carried by colour alone.
