import { longDate } from "../parts.js";

export default {
  id: "method",

  render(main, data) {
    main.innerHTML = `
      <h2>How it works</h2>
      <p class="lead">Nobody can reliably say whether Bitcoin goes up or down tomorrow. But wild days tend to follow wild days, so the size of the move can be forecast.</p>

      <section aria-labelledby="inputs">
        <h3 id="inputs">What the forecast looks at</h3>
        <p>The forecast on this site comes from a small model called HARX. It uses four kinds of information.</p>
        <dl class="slab terms">
          <div><dt>Recent moves</dt><dd>How far the price moved today, over the last 7 days and over the last 30 days. This matters most.</dd></div>
          <div><dt>Trading volume</dt><dd>Whether more Bitcoin is being traded than usual.</dd></div>
          <div><dt>Stock market fear</dt><dd>The VIX index, which rises when investors are nervous.</dd></div>
          <div><dt>Day of the week</dt><dd>Saturdays and Sundays are usually quieter.</dd></div>
        </dl>
      </section>

      <section aria-labelledby="test">
        <h3 id="test">How it was tested</h3>
        <p>The model is only tested on days it has never seen, in the same order they really happened.</p>
        <figure class="slab">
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
        <h3 id="limits">What it cannot do</h3>
        <ul class="plain">
          <li>It does not say whether the price will rise or fall.</li>
          <li>It can be surprised. About ${100 - Math.round(data.share)} days out of 100 land outside the range.</li>
          <li>It does not update by itself yet. The price history ends on ${longDate(data.dataUpTo)}.</li>
          <li>It is a research project, not investment advice.</li>
        </ul>
      </section>

      <section aria-labelledby="words">
        <h3 id="words">Words used here</h3>
        <dl class="slab terms">
          <div><dt>Move</dt><dd>How far the day’s highest price was above its lowest price, in percent.</dd></div>
          <div><dt>Inside</dt><dd>The real move landed within the forecast range.</dd></div>
          <div><dt>Average miss</dt><dd>The usual distance between the middle of the forecast and the real move. Measured as mean absolute error on the log of high divided by low, shown times 100.</dd></div>
          <div><dt>HARX</dt><dd>The model used on this site. It combines recent daily, weekly and monthly moves with a few outside numbers.</dd></div>
          <div><dt>Model</dt><dd>A set of rules, learned from past data, that turns today’s numbers into a forecast.</dd></div>
        </dl>
      </section>`;
  },
};
