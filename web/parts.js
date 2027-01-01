// Small pieces shared by the pages.

const asDate = (iso) => new Date(`${iso}T00:00:00Z`);
const format = (options) => {
  const f = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...options });
  return (iso) => f.format(asDate(iso)).replace(",", "");
};

export const shortDate = format({ weekday: "short", day: "numeric", month: "short" });
export const longDate = format({ day: "numeric", month: "long", year: "numeric" });
export const fullDate = format({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
export const monthName = (month) => format({ month: "long", year: "numeric" })(`${month}-01`);

export const percent = (value) => `${value.toFixed(1)}%`;
export const money = (value, step = 1) => `$${(Math.round(value / step) * step).toLocaleString("en-US")}`;

export const dollars = (value) => `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const signed = (value) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value).toFixed(2)}%`;
export const safe = (text) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** A saved UTC time such as 2027-01-01T14:07:12, in words. */
export const dateTime = (iso) => `${longDate(iso.slice(0, 10))}, ${iso.slice(11, 16)} UTC`;

export const icon = (paths) =>
  `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;

function roundUp(value) {
  const step = value <= 12 ? 12 : value <= 15 ? 3 : value <= 30 ? 6 : 12;
  return Math.ceil(value / step) * step;
}

const scaleMarks = (top) =>
  [0, 1, 2, 3].map((i) => `<span style="left:${(100 * i) / 3}%">${(top * i) / 3}%</span>`).join("");

/** The main table: one row per day, with the forecast range as a bar and the real move as a tick. */
export function dayTable(days, { caption, link = false, marked = "" } = {}) {
  const top = roundUp(Math.max(...days.map((d) => Math.max(d.high, d.actual))));
  const at = (value) => `${((100 * value) / top).toFixed(2)}%`;

  const rows = days.map((d) => {
    const name = link
      ? `<a href="#past/${d.date}">${shortDate(d.date)}</a>`
      : shortDate(d.date);
    return `
      <tr role="row"${d.date === marked ? ' class="marked" id="marked"' : ""}>
        <th role="rowheader" scope="row">${name}</th>
        <td role="cell" class="bar-cell" aria-hidden="true"><div class="bar">
          <i class="range" style="left:${at(d.low)};width:${at(d.high - d.low)}"></i>
          <i class="tick${d.inside ? "" : " miss"}" style="left:${at(d.actual)}"></i></div></td>
        <td role="cell" class="num" data-label="Forecast">${percent(d.low)} to ${percent(d.high)}</td>
        <td role="cell" class="num" data-label="Actual">${percent(d.actual)}</td>
        <td role="cell" class="result${d.inside ? "" : " miss"}">${d.inside ? "Inside" : "Outside"}</td>
      </tr>`;
  }).join("");

  return `
    <table class="days" role="table">
      <caption class="sr">${caption}</caption>
      <thead role="rowgroup"><tr role="row">
        <th role="columnheader" scope="col">Day</th>
        <th role="columnheader" scope="col" class="bar-cell"><div class="scale" aria-hidden="true">${scaleMarks(top)}</div><span class="sr">Range bar</span></th>
        <th role="columnheader" scope="col" class="num">Forecast</th>
        <th role="columnheader" scope="col" class="num">Actual</th>
        <th role="columnheader" scope="col" class="result">Result</th>
      </tr></thead>
      <tbody role="rowgroup">${rows}</tbody>
    </table>`;
}

export const barKey = `
  <ul class="key">
    <li><i class="range"></i>Forecast</li>
    <li><i class="tick"></i>Actual, inside</li>
    <li><i class="tick miss"></i>Actual, outside</li>
  </ul>`;

/** A simple table: `head` is the column names, each row is a list of texts, `words` lists the columns that hold words, `notes` has a line to show under each row. */
export function plainTable(head, rows, { caption, words = [], notes = [] }) {
  const kind = (i) => (words.includes(i) ? ' class="words"' : "");
  return `
    <table class="simple" role="table">
      <caption class="sr">${caption}</caption>
      <thead role="rowgroup"><tr role="row">${head.map((name, i) => `<th role="columnheader" scope="col"${kind(i)}>${name}</th>`).join("")}</tr></thead>
      <tbody role="rowgroup">${rows.map(([first, ...rest], r) => `
        <tr role="row"><th role="rowheader" scope="row">${first}</th>${rest.map((text, i) =>
          `<td role="cell" data-label="${head[i + 1]}"${kind(i + 1)}>${text}</td>`).join("")}</tr>${notes[r] ? `
        <tr role="row" class="note"><td role="cell" colspan="${head.length}">${notes[r]}</td></tr>` : ""}`).join("")}
      </tbody>
    </table>`;
}

/** Plain horizontal bars: [{ name, note, value, text, strong }]. `target` draws one line across them all. */
export function bars(items, { max, target, label }) {
  const line = target === undefined ? "" : `<i class="target" style="left:${(100 * target) / max}%"></i>`;
  return `
    <ul class="bars${items.some((item) => item.note) ? " noted" : ""}" aria-label="${label}">${items.map((item) => `
      <li class="${item.strong ? "strong" : ""}">
        <span class="bars-name">${item.name}${item.note ? `<small>${item.note}</small>` : ""}</span>
        <span class="bars-track" aria-hidden="true"><i style="width:${(100 * item.value) / max}%"></i>${line}</span>
        <span class="bars-value">${item.text}</span>
      </li>`).join("")}
    </ul>`;
}
