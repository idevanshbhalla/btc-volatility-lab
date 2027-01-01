import { shareInside } from "../data.js";
import { barKey, dayTable, fullDate, icon, longDate, money, percent, singleBar } from "../parts.js";

const WEATHER = {
  calm: { text: "A calmer day than usual.", icon: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6 19 19M19 5l-1.4 1.4M6.4 17.6 5 19"/>' },
  normal: { text: "A normal day.", icon: '<circle cx="8.5" cy="7.5" r="3.5"/><path d="M8.5 1.5v.5M2.5 7.5H3M4.3 3.3l.3.3M12.7 3.3l-.3.3"/><path d="M8.5 20.5h8.7a3.8 3.8 0 0 0 .4-7.6 5.3 5.3 0 0 0-10.2 1.3 3.2 3.2 0 0 0 1.1 6.3Z"/>' },
  stormy: { text: "A wilder day than usual.", icon: '<path d="M7 15.5a4 4 0 0 1-.3-8 5.8 5.8 0 0 1 11.1 1.3 3.4 3.4 0 0 1-.3 6.7"/><path d="m13 11-3 5h4l-3 5"/>' },
};

export default {
  id: "forecast",
  title: "Forecast",
  icon: icon('<path d="M4 15h16M9 10v10M4 6h7"/><circle cx="17" cy="6" r="2"/>'),

  render(main, data) {
    const { next, days, lastClose } = data;
    const kind = next.mid < data.calmBelow ? "calm" : next.mid > data.stormyAbove ? "stormy" : "normal";
    const today = new Date().toISOString().slice(0, 10);

    main.innerHTML = `
      <section class="today">
        <div>
          <h1>${fullDate(next.date)}</h1>
          <p class="lead">Bitcoin’s price is expected to move between</p>
          <p class="big">${percent(next.low)} <span>and</span> ${percent(next.high)}</p>
          ${singleBar(next)}
          <p class="lead">from its lowest to its highest point of the day. That is about
            ${money((lastClose * next.low) / 100, 10)} to ${money((lastClose * next.high) / 100, 10)}.</p>
          ${next.date < today ? `<p class="notice">This is the newest forecast in the project’s data, which ends on ${longDate(data.dataUpTo)}. It does not update every day yet.</p>` : ""}
        </div>
        <div class="facts">
          <p class="sky">${icon(WEATHER[kind].icon)}${WEATHER[kind].text}</p>
          <p><strong>Right ${Math.round(shareInside(days))} times out of 100.</strong> Checked on ${days.length.toLocaleString("en-US")} past days.</p>
          <p><strong>It does not say up or down.</strong> Only how big the move may be.</p>
          <a class="button" href="#past">Check past days</a>
        </div>
      </section>
      <section class="panel" aria-labelledby="recent">
        <div class="panel-head"><h2 id="recent">Recent days</h2>${barKey}</div>
        ${dayTable(days.slice(-8).reverse(), { caption: "Forecast range and actual move for the last eight days", link: true })}
      </section>`;
  },
};
