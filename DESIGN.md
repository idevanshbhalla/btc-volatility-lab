---
name: BTC Forecast
description: A Bitcoin forecast that reads like a weather app.
colors:
  deep: "#123a63"
  sky: "#e3eff8"
  panel: "#ffffff"
  ink: "#10263d"
  soft: "#3d5a76"
  line: "#d3e1ed"
  track: "#e3eff8"
  range: "#3b86d1"
  action: "#2369b8"
  action-dark: "#1a5396"
  miss: "#d9580d"
  miss-text: "#a93f00"
  on-deep: "#cfe2f4"
  bar-quiet: "#6f97be"
  switch-track: "#c9dff1"
typography:
  display:
    fontFamily: "Hanken Grotesk, Segoe UI, system-ui, sans-serif"
    fontSize: "clamp(3.25rem, 7vw, 5.75rem)"
    fontWeight: 700
    lineHeight: 1.08
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "Hanken Grotesk, Segoe UI, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Hanken Grotesk, Segoe UI, system-ui, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 700
    lineHeight: 1.25
  lead:
    fontFamily: "Hanken Grotesk, Segoe UI, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 400
    lineHeight: 1.45
  body:
    fontFamily: "Hanken Grotesk, Segoe UI, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: "tabular-nums"
  label:
    fontFamily: "Hanken Grotesk, Segoe UI, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  bar: "6px"
  control: "8px"
  switch: "10px"
  panel: "14px"
spacing:
  grid-gap: "2rem"
  section: "3rem"
components:
  button:
    backgroundColor: "{colors.action}"
    textColor: "{colors.panel}"
    rounded: "{rounded.control}"
    padding: "0 1.125rem"
    height: "2.75rem"
  button-hover:
    backgroundColor: "{colors.action-dark}"
  button-active:
    backgroundColor: "{colors.deep}"
  panel:
    backgroundColor: "{colors.panel}"
    rounded: "{rounded.panel}"
    padding: "1.25rem 1.75rem"
  menu-link:
    textColor: "{colors.on-deep}"
    rounded: "{rounded.control}"
    padding: "0 0.875rem"
    height: "3rem"
  menu-link-current:
    backgroundColor: "{colors.action}"
    textColor: "{colors.panel}"
  switch:
    backgroundColor: "{colors.switch-track}"
    rounded: "{rounded.switch}"
    padding: "4px"
  switch-selected:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
  range-bar:
    backgroundColor: "{colors.track}"
    rounded: "{rounded.bar}"
    height: "0.75rem"
---

# Design System: BTC Forecast

## Overview

**Creative North Star: "The Weather App"**

The site shows a Bitcoin forecast the way a weather app shows tomorrow: one big answer, plain words, then the recent days underneath. A deep blue menu sits beside a pale sky page, and the evidence sits in white panels.

One picture explains everything: a blue bar for the forecast range, with a small upright mark for what really happened. Learn it once and every page makes sense. It is not a dark trading screen full of price charts.

**Key Characteristics:**
- One large answer first, evidence below it
- The same range bar on every page that shows days
- Light, flat and calm, with one font
- Headings that say the finding in plain words

**Adding a page.** Create `web/pages/<name>.js`, then import it and add it to `PAGES` in `web/app.js`. The menu link appears by itself. Build the page from the pieces under Components:

```js
import { icon } from "../parts.js";

export default {
  id: "news",        // the address: #news
  title: "News",     // the menu text
  icon: icon('<path d="M4 6h16M4 12h16M4 18h10"/>'),
  render(main, data, detail) {
    main.innerHTML = `
      <h1>Say the main finding here</h1>
      <p class="lead">One or two plain sentences.</p>
      <section aria-labelledby="first">
        <h2 id="first">Say the next finding</h2>
        <p>How to read what is below.</p>
        <div class="panel">...</div>
      </section>`;
  },
};
```

## Colors

Blues carry the whole site. Orange appears only when a forecast missed. The variables live at the top of `web/styles.css`.

### Primary
- **Forecast Blue** (`--range`, #3b86d1): the forecast range on a bar. Nothing else.
- **Deep Navy** (`--deep`, #123a63): the mark for what actually happened, when it was inside the range. Also the side menu and the outline around a selected day or month.
- **Action Blue** (`--action`, #2369b8): things you can click, the current menu item, keyboard focus, and the highlighted plain bars. Hover is `--action-dark` (#1a5396).

### Secondary
- **Miss Orange** (`--miss`, #d9580d): the mark for a day that landed outside the range. For words, use the darker `--miss-text` (#a93f00), which is easier to read. Form errors use it too.

### Neutral
- **Pale Sky** (`--sky`, #e3eff8): the page background. `--track` is the same colour, used for the empty part of a bar inside a white panel.
- **White** (`--panel`, #ffffff): panels.
- **Ink** (`--ink`, #10263d): main text. **Soft Ink** (`--soft`, #3d5a76): intro text, notes, keys.
- **Hairline** (`--line`, #d3e1ed): lines between rows.
- **Menu Text** (`--on-deep`, #cfe2f4): text on the navy menu.
- **Quiet Bar** (#6f97be): plain bars that are not highlighted. **Switch Track** (#c9dff1): the switch background. These two have no variable yet.

### Named Rules
**The Three Meanings Rule.** On a bar, blue is the forecast, navy is the actual move, orange is a miss. Never swap them or use orange as decoration.

**The Say It Too Rule.** Colour never works alone. A miss also says "Outside", and every bar has its number in text.

## Typography

**Font:** Hanken Grotesk for everything, stored in `web/fonts/` (weights 400 to 700), with Segoe UI as the fallback. Numbers are all the same width, so columns line up.

### Hierarchy
- **Display** (`.big`, 700, 3.25 to 5.75rem): the one big answer on the Forecast page. At most one per page.
- **Headline** (`h1`, 700, 1.875rem): one per page.
- **Title** (`h2`, 700, 1.375rem): each section.
- **Lead** (`.lead`, 400, 1.25rem, 1.125rem on phones): the sentence under the `h1`. Up to 62 characters a line.
- **Body** (400, 1.0625rem): everything else. Up to 65 characters a line.
- **Label** (400 or 600, 0.9375rem): keys and table headings. Bar scales and `<small>` notes use 0.875rem.

## Layout

The menu is a fixed 15.5rem column on the left. The page fills the rest, up to 78rem. Sections are 3rem apart, and a panel sits 1rem below its heading. The CSS adds these gaps, so new sections need no spacing of their own.

- **`.title-row`**: heading on the left, a control on the right.
- **`.two`**: two equal sections side by side, 2rem apart.
- **Below 68rem**: the menu moves to the top and scrolls sideways.
- **Below 52rem**: columns stack, and each day table row becomes a small block with its bar at full width.
- **Below 30rem**: menu text and the big answer get smaller.

## Elevation & Depth

Flat, with no drop shadows. Depth comes from white panels on the pale sky. The marks on bars have a 2px white ring (`0 0 0 2px #fff`) so they stand out from the blue.

## Shapes

Soft corners that grow with size: bars 6px, buttons, inputs and menu links 8px, the switch 10px, panels 14px. Table rows are split by 1px lines, not boxes. Icons are simple outlines on a 24 by 24 grid with rounded 2px strokes, drawn through `icon()`.

## Components

The functions below come from `web/parts.js`. The rest are CSS classes.

### Day table (signature piece)
`dayTable(days, { caption, link, marked })` draws one row per day: date, bar, forecast, actual, and Inside or Outside. Each day needs `date`, `low`, `high`, `actual` and `inside`. Always write a `caption`; screen readers use it. `link: true` turns dates into links to that day. `marked` outlines one date. Put it in a panel with the key.

### Single bar
`singleBar({ low, high })` draws one thicker bar (1.25rem) with its scale, for a forecast that has no result yet. It has a white track, so place it on the pale sky, not in a panel. Write the numbers in text beside it.

### Plain bars
`bars(items, { max, target, label })` compares simple values. Each item has `name`, `value` and `text`, plus an optional `note` (small text under the name) and `strong: true` (Action Blue, for the ones that matter). `target` draws one thin line across all bars; explain that line in the sentence above.

### Key
`barKey` is the ready-made key for day tables. For other colours, write `<ul class="key">` with a small `<i class="box ...">` in each item.

### Panel
`<div class="panel">` is the white box for a table, bars or a list. Use `.panel-head` inside it for a heading with the key on the right. Keep ordinary text on the sky background, and do not put panels inside panels.

### Switch
`<div class="switch" role="group" aria-label="...">` holds two or so short choices that change the same view. Each is a `<button type="button">`; set `aria-pressed="true"` on the chosen one, which turns white. After redrawing, put focus back on the button that was pressed. See `web/pages/accuracy.js`.

### Button
`class="button"` on a link or a button. Action Blue with white text, 2.75rem tall, darker on hover, navy while pressed. There is only one style, so use it for the main action and plain links for the rest.

### Inputs
White, 2.75rem tall, 8px corners, 1px border (#6d8ba7), with a visible label above. Errors go in `<p class="error" role="alert">` and say how to fix the problem.

### Menu
Pale text on navy. Hover lightens the row; the current page is Action Blue with bold white text.

### Shared states
Keyboard focus is a 3px outline with a 3px gap, in Action Blue, or white on the navy menu. Colour changes take 150ms. All motion stops for people who ask for reduced motion.

## Do's and Don'ts

### Do:
- **Do** reuse the day table whenever a forecast is compared with what happened.
- **Do** write headings as findings, such as "No model could tell up from down".
- **Do** show misses as clearly as hits.
- **Do** make buttons, inputs and switches at least 2.75rem (44px) tall.
- **Do** use the colour variables instead of typing new colour codes.

### Don't:
- **Don't** use orange for anything except misses and errors.
- **Don't** use Forecast Blue for buttons or links; that is Action Blue.
- **Don't** show a bar without its number in text.
- **Don't** add drop shadows, a second font or a dark price-chart look.
