// The words that go with the 3D scenes.
import { dateTime, fullDate, longDate, money, percent, plainTable, shortDate } from "../parts.js";

// What each strategy does, in plain words. Add a line here when btc/strategies.py gets a new strategy.
const STRATEGIES = {
  cash: () => "Never invests",
  hold: () => "Bought Bitcoin once and keeps it",
  trend: (s) => `Invests more when the price is higher than ${listed(s.lookbacks)} days ago`,
  calm: () => "Invests less when a big move is expected",
  trend_calm: () => "Follows the trend, but invests less when a big move is expected",
};
// Nicer names for accounts. Any other name is shown with a capital letter and spaces.
const NAMES = { hold: "Buy and hold" };
const ON_DESK = 4; // how many accounts fit next to the text as stacks of coins

// What is built so far. Change the status here as the project moves on: Built, In progress, Next or Later.
const PROGRESS = [
  ["Virtual account", "Built", "Trades at live prices, pays fees and keeps a record of every trade."],
  ["News collector", "In progress", "Saves crypto and US central bank headlines every day, to test later whether news helps."],
  ["Simple strategies", "Built", "Clear rules, tested on past prices. They set the score the agent has to beat."],
  ["Always-on server", "Next", "Checks the price every few hours without anyone pressing a button."],
  ["Learning agent", "Later", "Practises on past prices first, then trades its own virtual account."],
];

const dollars = (value) => `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const signed = (value) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value).toFixed(2)}%`;
const share = (value) => `${+(value * 100).toFixed(2)}%`;
const safe = (text) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const nameOf = (id) => NAMES[id] ?? safe(capital(id.replaceAll("_", " ")));
const listed = (list) => (list?.length ? list.join(", ").replace(/, (\d+)$/, " and $1") : "some");
const about = ({ id, strategy = id, settings = {}, invested }) => {
  const text = STRATEGIES[strategy]?.(settings) ?? "";
  return invested == null || ["cash", "hold"].includes(strategy) ? text : `${text && `${text}. `}Now ${Math.round(invested * 100)}% in Bitcoin`;
};
const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
const word = (n) => WORDS[n] ?? String(n);

/** The accounts that stand on the desk: the highest values, and always the learning agent once it trades. */
export function onDesk(accounts) {
  const ranked = [...accounts].sort((a, b) => (b.id === "agent") - (a.id === "agent") || b.value - a.value).slice(0, ON_DESK);
  return accounts.filter((a) => ranked.includes(a));
}
const put = (id, html) => { document.querySelector(`#${id} .words`).innerHTML = html; };

export function pinText(data) {
  return {
    day: (i) => {
      const d = data.shown[i];
      return d
        ? `<strong>${shortDate(d.date)}</strong> ${percent(d.actual)}, ${d.inside ? "inside" : "outside"} ${percent(d.low)} to ${percent(d.high)}`
        : `<strong>${shortDate(data.next.date)}</strong> ${percent(data.next.low)} to ${percent(data.next.high)}, no result yet`;
    },
    accounts: {
      agent: "<strong>Agent</strong> not trading yet",
      ...Object.fromEntries(onDesk(data.agent.accounts).map((a) => [a.id, `<strong>${nameOf(a.id)}</strong> ${money(a.value)}`])),
    },
  };
}

export function fillStory(data) {
  const { next, lastClose, agent, days } = data;
  const { start, fee, maxLoss, minTrade, accounts, trades } = agent;
  const startText = money(start), right = Math.round(data.share);
  const calls = data.direction.final.filter((m) => m.direction !== null), bestCall = Math.max(...calls.map((m) => m.direction));
  const trading = accounts.some((a) => a.id === "agent");
  const resting = accounts.filter((a) => a.settings?.pause_days > 0 && a.settings.max_loss < 1);
  const pauses = resting.length ? `${resting.map((a) => `${nameOf(a.id)} then waits ${a.settings.pause_days} days and starts again.`).join(" ")} Other accounts stop for good. ` : "It then stops for good. ";
  const old = next.date < new Date().toISOString().slice(0, 10);

  put("forecast", `
    <h2>A move of ${percent(next.low)} to ${percent(next.high)}</h2>
    <p class="lead">That is the forecast for ${fullDate(next.date)}: about ${money((lastClose * next.low) / 100, 10)} to ${money((lastClose * next.high) / 100, 10)} between Bitcoin’s lowest and highest price of the day.</p>
    ${old ? `<p>This is the newest forecast on the site. It does not update every day yet.</p>` : ""}
    <p class="in-3d">Each glass tube is one day’s forecast and its ball is what really happened. These are the last ${data.shown.length} tested days, up to ${longDate(data.shown.at(-1).date)}. The tube with white rims is the new forecast, so it has no ball yet.</p>
    <ul class="balls in-3d"><li><i></i>Landed inside</li><li><i class="out"></i>Landed outside, a miss</li></ul>
    <div class="steps" id="day-steps" hidden>
      <button type="button" id="day-back">Earlier day</button><button type="button" id="day-on">Later day</button>
      <p id="day-read" class="sr" aria-live="polite"></p>
    </div>`);

  put("coin", `
    <h2>Up or down is still a coin toss</h2>
    <p class="lead">${word(calls.length)} models tried to call the next day’s direction in the final test year. The best was right ${bestCall.toFixed(1)}% of the time. A coin is right 50%.</p>
    <p>So the forecast only says how big the move may be, and the agent will start by controlling its risk.</p>`);

  put("hundred", `
    <h2>Right ${right} times out of 100</h2>
    <p class="lead">${days.length.toLocaleString("en-US")} past days were checked. <span class="in-3d">Light balls are days that landed inside the forecast. The ${100 - right} dark ones are misses.</span></p>
    <p>The target is 80. A much higher number would mean the range is too wide to be useful.</p>
    <p class="actions"><a class="button" href="#past">Look up any past day</a></p>`);

  put("accounts", `
    <h2>${trading ? "The agent and its rivals" : accounts.length > 1 ? `${word(accounts.length)} simple accounts to beat` : "The accounts so far"}</h2>
    <p class="lead">Each one started with ${startText} of virtual money. <span class="in-3d">${trading ? "" : "The empty place is for the learning agent."}</span></p>
    ${accounts.length ? `
    <div class="slab">${plainTable(["Account", "Value", "Result", "Fees"], accounts.map((a) => [
      nameOf(a.id), dollars(a.value), signed((a.value / start - 1) * 100), dollars(a.fees),
    ]), { caption: "Value, result and fees of each virtual account", notes: accounts.map(about) })}
    </div>
    <p>Values are from ${dateTime(accounts.map((a) => a.time).sort().at(-1))}. <span class="in-3d">Each coin stands for about $500.${accounts.length > ON_DESK ? ` The desk shows ${word(ON_DESK).toLowerCase()} of the accounts.` : ""}</span></p>` : "<p>No account has been opened yet.</p>"}
    ${trades.length ? `
    <h3>Every trade has a reason</h3>
    <ol class="slab trades">${trades.slice(0, 5).map((t) => `
      <li><strong>${t.units > 0 ? "Bought" : "Sold"} ${Math.abs(t.units).toFixed(4)} ${safe(t.coin.toUpperCase())}</strong> at ${dollars(t.price)}, fee ${dollars(t.fee)}
      <small>${nameOf(t.strategy)}, ${dateTime(t.time)}. Reason: ${safe(t.reason)}.</small></li>`).join("")}
    </ol>` : ""}`);

  put("learning", `
    <h2>How it will learn</h2>
    <p class="lead">This is called reinforcement learning: try something, see the result, adjust.</p>
    <dl class="loop">
      <div><dt>Look</dt><dd>It sees recent prices, the next day’s forecast and what it already holds.</dd></div>
      <div><dt>Decide</dt><dd>It chooses how much of the account to keep in Bitcoin.</dd></div>
      <div><dt>Get a score</dt><dd>Gains raise the score. Fees and large falls lower it.</dd></div>
      <div><dt>Adjust</dt><dd>Choices that scored well become more likely, and poor ones less likely.</dd></div>
    </dl>
    <p>Patterns in old prices often stop working. So it has to beat the simple accounts on days it has never seen, after fees. The result will be shown here either way.</p>
    <h3>What is built so far</h3>
    <ul class="slab progress">${PROGRESS.map(([name, status, text]) => `
      <li${status === "Built" ? ' class="done"' : ""}><strong>${name}</strong><em>${status}</em><small>${text}</small></li>`).join("")}
    </ul>
    <h3>Rules it cannot change</h3>
    <ul class="plain">
      <li>It only uses virtual money and never places a real order.</li>
      <li>It cannot borrow or spend more than the account holds.</li>
      <li>Every trade costs ${share(fee)}, similar to a real exchange.</li>
      <li>Changes smaller than ${share(minTrade)} of the account are skipped, to save fees.</li>
      <li>If an account falls more than ${share(maxLoss)} from its best value, it sells everything. ${pauses}Buy and hold is the exception, because it is the comparison.</li>
      <li>Only a person can change these safety limits.</li>
    </ul>`);
}
