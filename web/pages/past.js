import { shareInside } from "../data.js";
import { barKey, bars, dayTable, icon, longDate, monthName, percent } from "../parts.js";

const WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const narrow = matchMedia("(max-width: 52rem)");
let onlyMisses = false;

const shade = (share) => (share < 70 ? "low" : share > 90 ? "high" : "near");

// Wide screens show months across the top. Phones show years across the top, so each cell stays easy to tap.
function monthGrid(months, chosen) {
  const years = [...new Set([...months.keys()].map((m) => m.slice(0, 4)))].reverse().map((y) => [y, y]);
  const names = MONTHS.map((name, i) => [String(i + 1).padStart(2, "0"), name]);
  const [across, down] = narrow.matches ? [years, names] : [names, years];
  const cell = (key) => {
    const days = months.get(key);
    if (!days) return "<td></td>";
    const share = Math.round(shareInside(days));
    return `<td><a class="shade-${shade(share)}" href="#past/${key}"${key === chosen ? ' aria-current="true"' : ""} aria-label="${monthName(key)}, ${share}% inside">${share}</a></td>`;
  };
  return `
    <table class="months">
      <caption class="sr">Share of days inside the forecast range, for every month. Choose a month to see its days.</caption>
      <thead><tr><td></td>${across.map(([, name]) => `<th scope="col">${name}</th>`).join("")}</tr></thead>
      <tbody>${down.map(([id, name]) => `
        <tr><th scope="row">${name}</th>${across.map(([other]) => cell(narrow.matches ? `${other}-${id}` : `${id}-${other}`)).join("")}</tr>`).join("")}
      </tbody>
    </table>`;
}

export default {
  id: "past",

  render(main, data, detail) {
    const months = Map.groupBy
      ? Map.groupBy(data.days, (d) => d.date.slice(0, 7))
      : data.days.reduce((map, d) => map.set(d.date.slice(0, 7), [...(map.get(d.date.slice(0, 7)) ?? []), d]), new Map());
    const keys = [...months.keys()];
    const first = data.days[0].date;
    const last = data.days.at(-1).date;
    const marked = data.byDate.has(detail) ? detail : "";
    const wanted = detail.slice(0, 7);
    const month = months.has(wanted) ? wanted : keys.at(-1);
    const index = keys.indexOf(month);
    const days = months.get(month);
    if (marked && data.byDate.get(marked).inside) onlyMisses = false;
    const listed = (onlyMisses ? days.filter((d) => !d.inside) : days).slice().reverse();
    const misses = days.filter((d) => !d.inside).length;
    const surprises = data.days.filter((d) => d.actual > d.high).sort((a, b) => b.actual - a.actual).slice(0, 5);
    const step = (key, text, path) => key
      ? `<a class="step" href="#past/${key}" aria-label="${text}, ${monthName(key)}">${icon(path)}</a>`
      : `<span class="step off">${icon(path)}</span>`;

    main.innerHTML = `
      <div class="title-row">
        <div><h2>Look up any past day</h2>
        <p class="lead">Each forecast uses only what was known before that day. Pick any day to see how it did.</p></div>
        <form class="find">
          <label for="day">Go to a day</label>
          <div><input id="day" type="date" min="${first}" max="${last}" value="${marked || last}" required><button class="button" type="submit">Show</button></div>
          <p class="error" id="day-error" role="alert"></p>
        </form>
      </div>

      <section class="slab" aria-labelledby="month">
        <div class="panel-head">
          <div class="stepper">${step(keys[index - 1], "Earlier month", '<path d="m14.5 6-6 6 6 6"/>')}
            <h3 id="month">${monthName(month)}</h3>
            ${step(keys[index + 1], "Later month", '<path d="m9.5 6 6 6-6 6"/>')}</div>
          ${barKey}
          <label class="check"><input type="checkbox" id="misses"${onlyMisses ? " checked" : ""}> Only show misses (${misses})</label>
        </div>
        ${listed.length
          ? dayTable(listed, { caption: `Forecast range and actual move for each day of ${monthName(month)}`, marked })
          : `<p class="empty">No misses in ${monthName(month)}. All ${days.length} days stayed inside the forecast.</p>`}
      </section>

      <section aria-labelledby="every">
        <h3 id="every">Every month</h3>
        <p>The number is how many days out of 100 landed inside the forecast. Choose a month to open it.</p>
        <div class="slab">${monthGrid(months, month)}
          <ul class="key">
            <li><i class="box shade-low"></i>Below 70, too many misses</li>
            <li><i class="box shade-near"></i>Close to the target of 80</li>
            <li><i class="box shade-high"></i>Above 90, range wider than needed</li>
          </ul></div>
      </section>

      <div class="two">
        <section aria-labelledby="surprises">
          <h3 id="surprises">Biggest surprises</h3>
          <p>Sudden shocks are the forecast’s weak spot. These are the five wildest days it missed.</p>
          <ol class="slab surprises">${surprises.map((d) => `
            <li><a href="#past/${d.date}">${longDate(d.date)}</a><span>moved <strong>${percent(d.actual)}</strong>, forecast up to ${percent(d.high)}</span></li>`).join("")}
          </ol>
        </section>
        <section aria-labelledby="week">
          <h3 id="week">Weekends are quieter</h3>
          <p>The typical move on each day of the week, from its lowest to its highest price.</p>
          <div class="slab">${bars(data.weekday.map((value, i) => ({ name: WEEK[i], value, text: percent(value), strong: i > 4 })), { max: 5, label: "Typical move by day of the week" })}</div>
        </section>
      </div>`;

    main.querySelector("#misses").addEventListener("change", (event) => {
      onlyMisses = event.target.checked;
      this.render(main, data, month);
      main.querySelector("#misses").focus();
    });
    const form = main.querySelector(".find");
    form.noValidate = true;
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const value = form.elements.day.value;
      if (data.byDate.has(value)) {
        if (location.hash === `#past/${value}`) this.render(main, data, value);
        else location.hash = `past/${value}`;
      } else {
        main.querySelector("#day-error").textContent = `Choose a day from ${longDate(first)} to ${longDate(last)}.`;
      }
    });
    if (detail) {
      const target = marked ? main.querySelector("#marked") : main.querySelector("#month");
      target?.scrollIntoView(marked ? { block: "center", behavior: "instant" } : { block: "nearest" });
    }
  },
};
