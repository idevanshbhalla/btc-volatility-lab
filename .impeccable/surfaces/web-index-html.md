---
version: 1
slug: "web-index-html"
primary_target: "web/index.html"
related_targets: []
---

# BTC Forecast dashboard

Scope: whole site (four pages in one shell). Mode: Persuade for interviewers, built as an easy dashboard. Audience: anyone, no finance knowledge. Job: understand the next-day forecast and judge how often it is right. Constraints: static files, real data only, easy to add pages later.

## Direction contract

- **THESIS:** A Bitcoin forecast that reads like a weather app: how far the price will move, in plain words, with every past forecast marked inside or outside. Refuses the dark price-chart crypto dashboard.
- **OWN-WORLD:** Deep blue side menu (#123a63), pale sky ground (#e3eff8), white panels, one blue range bar with a navy tick for what happened and an orange tick when it missed. Hanken Grotesk throughout.
- **STORY:** The visitor reads tomorrow's range, sees that recent days mostly landed inside it, checks any past day, then sees how the models compare and what they cannot do.
- **FIRST VIEWPORT:** Side menu left; date, one very large range and its dollar value top left; recent days as rows of range bars in a white panel below. Primary action: open a past day from a row or the "Check past days" button.
- **FORM:** Weather app, user-picked grounded card in the safer re-roll (round 1). Reference seed:25e3c1a43f53c594.
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
