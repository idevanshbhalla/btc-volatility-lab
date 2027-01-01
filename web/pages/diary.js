// The trade diary: how the value of each account changed, and every trade with its reason.
import { nameOf } from "./story.js";
import { dateTime, dollars, longDate, safe, shortDate, signed } from "../parts.js";

const FIRST = 10; // how many entries show before "Show more"
let only = "", all = false;

/** One line chart for each account, all on the same scale. The dashed line is the starting money. */
function valueLines(accounts, history, start) {
  const days = [...new Set(accounts.flatMap((a) => history[a.id].map(([day]) => day)))].sort();
  const values = accounts.flatMap((a) => history[a.id].map(([, value]) => value)).concat(start);
  const low = Math.min(...values), high = Math.max(...values), room = Math.max((high - low) * 0.08, start * 0.002);
  const x = (day) => (1000 * days.indexOf(day)) / (days.length - 1), y = (value) => 100 - (100 * (value - low + room)) / (high - low + 2 * room);
  const html = accounts.map((a) => {
    const line = history[a.id].map(([day, value], i) => `${i ? "L" : "M"}${x(day).toFixed(1)} ${y(value).toFixed(2)}`).join("");
    const last = history[a.id].at(-1);
    return `
      <li data-id="${safe(a.id)}"><span class="lines-name">${nameOf(a.id)}</span>
        <span class="lines-plot" aria-hidden="true"><svg viewBox="0 0 1000 100" preserveAspectRatio="none">
          <path class="from" d="M0 ${y(start).toFixed(2)}H1000"/><path class="line" d="${line}"/></svg><i></i></span>
        <span class="lines-value"><strong>${dollars(last[1])}</strong><small>${signed((last[1] / start - 1) * 100)}</small></span></li>`;
  }).join("");
  return { days, html };
}

function followMouse(list, head, days, accounts, history, start) {
  const plots = [...list.querySelectorAll("li")], resting = head.textContent;
  const show = (day) => {
    head.textContent = day ? longDate(day) : resting;
    list.classList.toggle("reading", Boolean(day));
    if (day) list.style.setProperty("--at", `${(100 * days.indexOf(day)) / (days.length - 1)}%`);
    plots.forEach((plot, i) => {
      const value = (day ? history[accounts[i].id].findLast(([d]) => d <= day) : history[accounts[i].id].at(-1))?.[1];
      plot.querySelector("strong").textContent = value === undefined ? "Not open yet" : dollars(value);
      plot.querySelector("small").textContent = value === undefined ? "" : signed((value / start - 1) * 100);
    });
  };
  list.addEventListener("pointermove", (event) => {
    const box = plots[0].querySelector(".lines-plot").getBoundingClientRect(), part = (event.clientX - box.left) / box.width;
    show(part < -0.02 || part > 1.02 ? null : days[Math.round(Math.min(1, Math.max(0, part)) * (days.length - 1))]);
  });
  list.addEventListener("pointerleave", () => show(null));
}

export default {
  id: "diary",

  render(main, data) {
    const { start, accounts, trades, stops = [], history = {} } = data.agent;
    const drawn = accounts.filter((a) => history[a.id]?.length > 1);
    const entries = [...trades, ...stops.map((s) => ({ ...s, stop: true }))].sort((a, b) => b.time.localeCompare(a.time));
    const active = accounts.filter((a) => entries.some((e) => e.strategy === a.id));
    if (!active.some((a) => a.id === only)) only = "";
    const listed = entries.filter((e) => !only || e.strategy === only), shown = all ? listed : listed.slice(0, FIRST);

    // How the price moved after a trade. Only shown once a later day has closed.
    const since = (t) => (t.coin === "btc" && data.dataUpTo > t.time.slice(0, 10)
      ? `<span class="since"><strong>${signed((data.lastClose / t.price - 1) * 100)}</strong><small>Bitcoin since then</small></span>` : "");
    const row = (e) => (e.stop
      ? `<li><div><strong>Safety stop</strong> at ${dollars(e.value)}<small>${nameOf(e.strategy)}, ${dateTime(e.time)}. The account fell too far from its best value and sold everything.</small></div></li>`
      : `<li><div><strong>${e.units > 0 ? "Bought" : "Sold"} ${Math.abs(e.units).toFixed(4)} ${safe(e.coin.toUpperCase())}</strong> at ${dollars(e.price)}, fee ${dollars(e.fee)}
          <small>${nameOf(e.strategy)}, ${dateTime(e.time)}. Reason: ${safe(e.reason)}.</small></div>${since(e)}</li>`);
    const chart = drawn.length ? valueLines(drawn, history, start) : null;

    main.innerHTML = `
      <h2>Trade diary</h2>
      <p class="lead">What every account did, when and why. Nothing is removed, including the bad trades.</p>

      <section aria-labelledby="values">
        <h3 id="values">Value of each account</h3>
        ${chart ? `
        <p>Every account started with the same virtual money, marked by the dashed line. All lines use the same scale.</p>
        <div class="slab"><p class="lines-day" id="lines-day">${shortDate(chart.days[0])} to ${longDate(chart.days.at(-1))}</p><ul class="lines">${chart.html}</ul></div>`
    : `<p>The lines start after the second daily run, because one day is only a dot.</p>`}
      </section>

      <section aria-labelledby="entries">
        <div class="title-row"><h3 id="entries">Every trade</h3>
          ${active.length > 1 ? `<div class="switch" role="group" aria-label="Show trades of">${[["", "All"], ...active.map((a) => [a.id, nameOf(a.id)])].map(([id, name]) =>
    `<button type="button" data-only="${safe(id)}" aria-pressed="${id === only}">${name}</button>`).join("")}</div>` : ""}</div>
        ${shown.length ? `<ol class="slab trades diary">${shown.map(row).join("")}</ol>` : `<p>No account has traded yet.</p>`}
        ${listed.length > shown.length ? `<p><button class="button" type="button" id="more">Show all ${listed.length}</button></p>` : ""}
        ${accounts.some((a) => !active.includes(a) && a.strategy !== "cash") ? `<p>${accounts.filter((a) => !active.includes(a) && a.strategy !== "cash").map((a) => `${nameOf(a.id)} has not traded yet.`).join(" ")} Waiting in cash is also a decision.</p>` : ""}
      </section>`;

    if (chart) followMouse(main.querySelector(".lines"), main.querySelector("#lines-day"), chart.days, drawn, history, start);
    main.querySelectorAll("[data-only]").forEach((button) => button.addEventListener("click", () => {
      only = button.dataset.only; all = false; this.render(main, data);
      main.querySelector(`[data-only="${CSS.escape(only)}"]`).focus({ preventScroll: true });
    }));
    main.querySelector("#more")?.addEventListener("click", () => {
      all = true; this.render(main, data);
      const next = main.querySelectorAll(".diary > li")[FIRST]; next.tabIndex = -1; next.focus({ preventScroll: true });
    });
  },
};
