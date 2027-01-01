import { icon, longDate } from "../parts.js";

export default {
  id: "how",
  title: "How it works",
  icon: icon('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V15h5.2v.8c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z"/>'),

  render(main, data) {
    main.innerHTML = `
      <h1>How it works</h1>
      <p class="lead">Nobody can reliably say whether Bitcoin goes up or down tomorrow. But wild days tend to follow wild days, so the size of the move can be forecast.</p>

      <section aria-labelledby="inputs">
        <h2 id="inputs">What the forecast looks at</h2>
        <p>The forecast on this site comes from a small model called HARX. It uses four kinds of information.</p>
        <dl class="panel terms">
          <div><dt>Recent moves</dt><dd>How far the price moved today, over the last 7 days and over the last 30 days. This matters most.</dd></div>
          <div><dt>Trading volume</dt><dd>Whether more Bitcoin is being traded than usual.</dd></div>
          <div><dt>Stock market fear</dt><dd>The VIX index, which rises when investors are nervous.</dd></div>
          <div><dt>Day of the week</dt><dd>Saturdays and Sundays are usually quieter.</dd></div>
        </dl>
      </section>

      <section aria-labelledby="test">
        <h2 id="test">How it was tested</h2>
        <p>The model is only tested on days it has never seen, in the same order they really happened.</p>
        <figure class="panel">
          <div class="timeline" role="img" aria-label="Learn from older days, skip 7 days, forecast the next 90 days, then repeat. The final year stays locked until the end.">
            ${[38, 50, 62].map((end) => `<div><i class="learn" style="width:${end}%"></i><i class="gap"></i><i class="test"></i></div>`).join("")}
            <div><i class="learn" style="width:78%"></i><i class="gap"></i><i class="final"></i></div>
          </div>
          <ul class="key"><li><i class="box learn"></i>Learn from older days</li><li><i class="box gap"></i>Skip 7 days</li><li><i class="box test"></i>Forecast 90 days</li><li><i class="box final"></i>Locked final year</li></ul>
        </figure>
        <p>The gap stops answers from leaking into the lesson. Every number is also stored with the date it became public, so the model never uses information from the future.</p>
        <p>The final year was kept locked until the other models were finished. HARX was added after that, and was chosen using 2021 to 2025 only.</p>
      </section>

      <section aria-labelledby="limits">
        <h2 id="limits">What it cannot do</h2>
        <ul class="plain">
          <li>It does not say whether the price will rise or fall.</li>
          <li>It can be surprised. About 19 days out of 100 land outside the range.</li>
          <li>It is not live. The data ends on ${longDate(data.dataUpTo)}.</li>
          <li>It is a research project, not investment advice.</li>
        </ul>
      </section>

      <section aria-labelledby="words">
        <h2 id="words">Words used here</h2>
        <dl class="panel terms">
          <div><dt>Move</dt><dd>How far the day’s highest price was above its lowest price, in percent.</dd></div>
          <div><dt>Inside</dt><dd>The real move landed within the forecast range.</dd></div>
          <div><dt>Average miss</dt><dd>The usual distance between the middle of the forecast and the real move. Measured as mean absolute error on the log of high divided by low, shown times 100.</dd></div>
          <div><dt>HARX</dt><dd>The model used on this site. It combines recent daily, weekly and monthly moves with a few outside numbers.</dd></div>
          <div><dt>Model</dt><dd>A set of rules, learned from past data, that turns today’s numbers into a forecast.</dd></div>
        </dl>
      </section>`;
  },
};
