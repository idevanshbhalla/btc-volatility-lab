import { shareInside } from "../data.js";
import { bars, icon, longDate } from "../parts.js";

const MODELS = {
  harx: ["HARX, used on this site", "Recent ranges, trading volume, stock market fear and the day of the week"],
  xgboost: ["XGBoost", "Hundreds of small decision trees"],
  har: ["HAR", "Recent ranges only"],
  lstm: ["LSTM", "A neural network"],
  same_as_today: ["Same as today", "The simple guess every model has to beat"],
  garch: ["GARCH", "A classic model for changing risk"],
  arima: ["ARIMA", "A classic model for trends"],
  sarima: ["SARIMA", "ARIMA with a weekly pattern"],
};
const PERIODS = { final: "Final year", test: "2021 to 2025" };
const COUNT = ["None", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
const inWords = (n) => COUNT[n] ?? n;
let period = "final";

export default {
  id: "accuracy",
  title: "Accuracy",
  icon: icon('<circle cx="12" cy="12" r="8.5"/><path d="m8 12.3 2.8 2.7L16 9.5"/>'),

  render(main, data) {
    const years = Object.groupBy
      ? Object.groupBy(data.days, (d) => d.date.slice(0, 4))
      : data.days.reduce((all, d) => ({ ...all, [d.date.slice(0, 4)]: [...(all[d.date.slice(0, 4)] ?? []), d] }), {});
    const models = data.range[period].filter((m) => MODELS[m.model]);
    const baseline = models.find((m) => m.model === "same_as_today");
    const best = models[0];
    const better = Math.round(100 * (1 - best.mae / baseline.mae));
    const direction = data.direction[period].filter((m) => m.direction !== null).sort((a, b) => b.direction - a.direction);

    const close = Object.values(years).filter((days) => Math.abs(shareInside(days) - 80) <= 3).length;

    main.innerHTML = `
      <h1>It was right ${Math.round(shareInside(data.days))} times out of 100</h1>
      <p class="lead">The forecast gives a range that should hold 80 days out of 100. Too few inside means it is overconfident. Too many means the range is too wide to be useful.</p>

      <section aria-labelledby="years">
        <h2 id="years">${inWords(close)} of ${inWords(Object.keys(years).length).toString().toLowerCase()} years landed within 3 points of the target</h2>
        <p>The line marks the target of 80%.</p>
        <div class="panel">${bars(Object.entries(years).map(([year, days]) => {
          const share = shareInside(days);
          return { name: year, value: share, text: `${share.toFixed(1)}%`, strong: true };
        }), { max: 100, target: 80, label: "Share of days inside the forecast, by year" })}</div>
      </section>

      <div class="title-row">
        <div><h2>${MODELS[best.model][0].split(",")[0]} beat the simple guess by ${better}%</h2>
        <p>Average miss when forecasting the size of the next day’s move. Shorter is better.</p></div>
        <div class="switch" role="group" aria-label="Test period">${Object.entries(PERIODS).map(([id, name]) =>
          `<button type="button" data-period="${id}" aria-pressed="${id === period}">${name}</button>`).join("")}</div>
      </div>
      <section class="panel" aria-label="Model comparison">
        ${bars(models.map((m) => ({
          name: MODELS[m.model][0], note: MODELS[m.model][1], value: m.mae * 100, strong: m.model === best.model,
          text: `${(m.mae * 100).toFixed(2)} points<small>${m.inside.toFixed(1)}% inside</small>`,
        })), { max: 2.3, label: "Average miss by model" })}
      </section>
      <p class="small">${period === "final"
        ? `The final year starts on ${longDate(data.finalFrom)} and was kept locked until the other models were finished. HARX was added after that, and was chosen using 2021 to 2025 only.`
        : "These years were used to compare and improve the models, so the final year is the stricter test."}</p>

      <section aria-labelledby="direction">
        <h2 id="direction">No model could tell up from down</h2>
        <p>${period === "final" ? "These are the final year’s results." : "These are the 2021 to 2025 results."} A coin flip is right 50% of the time, marked by the line. None of the models did clearly better, so this project does not predict direction.</p>
        <div class="panel">${bars(direction.map((m) => ({
          name: MODELS[m.model][0], value: m.direction, text: `${m.direction.toFixed(1)}%`,
        })), { max: 100, target: 50, label: "Share of days with the right direction, by model" })}</div>
      </section>`;

    main.querySelectorAll("[data-period]").forEach((button) => button.addEventListener("click", () => {
      period = button.dataset.period;
      this.render(main, data);
      main.querySelector(`[data-period="${period}"]`).focus({ preventScroll: true });
    }));
  },
};
