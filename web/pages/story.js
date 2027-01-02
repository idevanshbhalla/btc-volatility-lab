// The words that go with the 3D scenes.
import { dateTime, dollars, fullDate, longDate, money, percent, plainTable, safe, shortDate, signed } from "../parts.js";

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
// The daily run and the agent change by themselves, because the data shows when they start working.
const progress = ({ server, runs, trading }) => [
  ["Virtual accounts", "Built", "Trade at live prices, pay fees and keep a record of every trade."],
  ["Simple strategies", "Built", "Clear rules, tested on past prices. They set the score the agent has to beat."],
  ["News collector", "Built", "Saves crypto and US central bank headlines."],
  ["Automatic daily run", server ? "Built" : "Next", "Does the daily work without anyone pressing a button."],
  ["Learning agent", trading ? "Built" : runs || server ? "In progress" : "Later", "Practises on past prices first, then trades its own virtual account."],
  ["News filter", "Later", "Tests whether headlines lead to better decisions."],
];

// The daily jobs, in the order server/daily.sh does them. The ids match "jobs" in export_web.py.
const JOBS = [
  ["prices", "Prices", "Saves yesterday’s final prices and the other market numbers."],
  ["trades", "Trades", "Each account checks its safety stop, then buys, sells or waits."],
  ["forecast", "Forecast", "Works out how far the price may move today."],
  ["news", "News", "Saves new headlines from three free sources."],
  ["website", "Website", "Publishes the new numbers on this page."],
];
export const START_HOUR = 17 / 60; // 00:17 UTC, as in .github/workflows/daily.yml
export const jobList = (data) => JOBS.map(([id, name, text]) => ({ id, name, text, done: Boolean(data.daily?.jobs[id]) }));

// Free news sources. The ids match the feeds in btc/collect_news.py.
const SOURCES = { cointelegraph: "Cointelegraph", decrypt: "Decrypt", fed: "US central bank" };
export const newsList = (data) => (data.news ?? []).map((n) => ({ ...n, name: SOURCES[n.id] ?? safe(capital(n.id)) }));
/** How many headlines one sheet of paper stands for, so the piles always fit their trays. */
export const perSheet = (data) => {
  const most = Math.max(1, ...newsList(data).map((n) => n.saved));
  return [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((n) => most / n <= 60) ?? Math.ceil(most / 60);
};

const RUNS = 10; // how many separate practice runs the agent makes
export const examOf = (data) => {
  const scores = [...(data.scores ?? [])].sort((a, b) => b.score - a.score), runs = scores.filter((s) => s.strategy === "agent").map((s) => s.score);
  const rules = scores.filter((s) => !["agent", "cash"].includes(s.strategy));
  return { rules, best: rules[0], runs: runs.slice(0, RUNS), places: RUNS, bar: rules[0]?.score ?? 1 };
};

const share = (value) => `${+(value * 100).toFixed(2)}%`;
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
export const nameOf = (id) => NAMES[id] ?? safe(capital(id.replaceAll("_", " ")));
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
    server: { server: data.daily?.server ? `<strong>Server</strong> last run ${data.daily.time.slice(11, 16)} UTC` : "<strong>Server</strong> not switched on yet" },
    news: {
      ...Object.fromEntries(newsList(data).map((n) => [n.id, `<strong>${n.name}</strong> ${n.saved.toLocaleString("en-US")}`])),
      useful: "<strong>Useful</strong> none yet",
    },
    practice: examOf(data).best ? { bar: `<strong>Gold bar</strong> ${examOf(data).bar.toFixed(2)}, the score to beat` } : {},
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
    <h3>${trades.length > 1 ? "Newest trades" : "First trade"}</h3>
    <ol class="slab trades">${trades.slice(0, 3).map((t) => `
      <li><strong>${t.units > 0 ? "Bought" : "Sold"} ${Math.abs(t.units).toFixed(4)} ${safe(t.coin.toUpperCase())}</strong> at ${dollars(t.price)}, fee ${dollars(t.fee)}
      <small>${nameOf(t.strategy)}, ${dateTime(t.time)}. Reason: ${safe(t.reason)}.</small></li>`).join("")}
    </ol>
    <p class="actions"><a class="button" href="#diary">Open the trade diary</a></p>` : ""}`);

  const jobs = jobList(data), server = Boolean(data.daily?.server), updated = data.daily ? dateTime(data.daily.time) : "";
  put("day", `
    <h2>A full day’s work in five jobs</h2>
    <p class="lead">${server ? "A computer in the cloud starts by itself at about 00:17 UTC every day, soon after the day’s last price is known. Nobody has to press a button."
    : "Soon a computer in the cloud will start these jobs at about 00:17 UTC every day. Until it is switched on, a person starts them."}</p>
    <ol class="slab progress">${jobs.map((j) => `
      <li${j.done ? ' class="done"' : ""}><strong>${j.name}</strong><em>${j.done ? "Done" : "Waiting"}</em><small>${j.text}</small></li>`).join("")}
    </ol>
    ${updated ? `<p>${server ? "Last run" : "Last update"}: ${updated}. <span class="in-3d">A lit lamp means the job was done for that day. The clock shows the time now in UTC, and its orange mark is the planned start time.</span></p>` : ""}`);

  const news = newsList(data), saved = news.reduce((sum, n) => sum + n.saved, 0), sheet = perSheet(data);
  put("news", `
    <h2>It saves the news before it trusts it</h2>
    <p class="lead">${saved ? `${saved.toLocaleString("en-US")} headlines saved so far, from ${news.filter((n) => n.saved).length === 1 ? "one free source" : `${word(news.filter((n) => n.saved).length).toLowerCase()} free sources`}.` : "The collector is ready, but no headlines are saved yet."} They do not change any trade today.</p>
    ${news.length ? `<div class="slab">${plainTable(["Source", "Headlines", "Newest"], news.map((n) => [n.name, n.saved.toLocaleString("en-US"), n.newest ? shortDate(n.newest.slice(0, 10)) : "None yet"]), { caption: "Headlines saved from each source" })}</div>` : ""}
    <p class="in-3d">${saved ? `Each sheet of paper stands for ${sheet === 1 ? "one headline" : `${sheet} headlines`}. ` : ""}The tray with the magnifying glass is for headlines that turn out to help.</p>
    <h3>How news can earn its place</h3>
    <ol class="steps-list">
      <li>Collect headlines for a few months, each with the time it came out.</li>
      <li>Let a language model mark which ones are about Bitcoin, and whether they sound good or bad.</li>
      <li>Test the agent with and without them, on days it has never seen. News stays only if it helps after fees.</li>
    </ol>`);

  const exam = examOf(data), passed = exam.runs.filter((score) => score > exam.bar).length;
  put("practice", `
    <h2>${exam.runs.length ? `${word(passed)} of ${word(exam.runs.length).toLowerCase()} practice runs passed` : "Ten practice runs, one bar to beat"}</h2>
    <p class="lead">One good run can be luck, so the agent will learn from scratch ten times. It only gets its own ${startText} account if it also beats the best simple strategy on days it has never seen.</p>
    ${exam.rules.length ? `
    <h3>The scores to beat</h3>
    <div class="slab">${plainTable(["Strategy", "Score", "Result", "Worst fall"], exam.rules.map((r) => [
      nameOf(r.name), r.score.toFixed(2), `${r.profit > 0 ? "+" : ""}${Math.round(r.profit)}%`, `${Math.round(r.worst)}%`.replace("-", "−"),
    ]), { caption: "Test scores of the simple strategies" })}</div>
    <p>These are tests on past prices from 2021 to 2025, after fees. The score is the gain compared with how wildly the account moved, so a steady gain scores better than a lucky jump. Experts call it the Sharpe ratio.</p>` : ""}
    <p class="in-3d">${exam.runs.length ? "Each ball is one practice run. Light balls passed the gold bar and dark ones did not." : "Each empty rod waits for one practice run. A ball above the gold bar will mean that the run passed."}</p>
    <p class="actions"><a class="button" href="#diary">See every trade so far</a></p>`);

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
    <ul class="slab progress">${progress({ server: data.daily?.server, runs: examOf(data).runs.length, trading }).map(([name, status, text]) => `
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
