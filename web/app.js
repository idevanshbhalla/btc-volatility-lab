import { loadData } from "./data.js";
import { longDate } from "./parts.js";
import { fillStory, pinText } from "./pages/story.js";
import past from "./pages/past.js";
import accuracy from "./pages/accuracy.js";
import method from "./pages/method.js";

const byId = (id) => document.getElementById(id);
const scenes = [...document.querySelectorAll(".scene")];
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Turns the scroll position into a place in the story: 0 is the first scene, 1.5 is between the second and the third. */
function placeInStory() {
  const view = innerHeight, y = scrollY;
  const stops = scenes.map((s) => ({ from: s.offsetTop + (Math.min(s.offsetHeight, view) - view) / 2, to: s.offsetTop + Math.max(0, s.offsetHeight - view) }));
  for (let i = 0; i < stops.length; i++) {
    if (y <= stops[i].to) return i === 0 || y >= stops[i].from ? i : i - 1 + (y - stops[i - 1].to) / (stops[i].from - stops[i - 1].to);
  }
  return stops.length - 1;
}

async function startStage(data) {
  const { createStage } = await import("./scene/stage.js");
  await Promise.all(["800 40px Archivo", "500 40px Archivo"].map((font) => document.fonts.load(font)));
  const pins = byId("pins"), pin = (html) => { const el = document.createElement("p"); el.innerHTML = html; el.hidden = true; pins.append(el); return el; };
  const text = pinText(data);
  const labels = { day: pin(""), accounts: Object.fromEntries(Object.entries(text.accounts).map(([id, html]) => [id, pin(html)])) };
  let picked = data.shown.length;
  const pick = (index) => {
    picked = Math.max(0, Math.min(data.shown.length, index));
    labels.day.innerHTML = text.day(picked);
    byId("day-read").innerHTML = text.day(picked);
    byId("day-back").disabled = picked === 0;
    byId("day-on").disabled = picked === data.shown.length;
    stage.pick(picked);
  };
  const stage = createStage(byId("stage"), { days: data.shown, next: data.next, share: data.share, accounts: data.agent.accounts }, { onPick: pick, labels, still });
  pick(picked);
  byId("day-back").addEventListener("click", () => pick(picked - 1));
  byId("day-on").addEventListener("click", () => pick(picked + 1));
  byId("day-steps").hidden = false;

  const follow = () => stage.go(placeInStory());
  const check = () => stage.run(!document.hidden && byId("record").getBoundingClientRect().top > 0);
  addEventListener("scroll", () => { follow(); check(); }, { passive: true });
  addEventListener("resize", follow);
  document.addEventListener("visibilitychange", check);
  follow(); check();
  document.body.classList.add("ready");
}

function openAddress(data, first) {
  const [id, detail] = location.hash.slice(1).split("/");
  if (id === "past" && detail) past.render(byId("past"), data, detail);
  else if (first && id) byId(id)?.scrollIntoView();
}

try {
  const data = await loadData();
  fillStory(data);
  for (const page of [past, accuracy, method]) page.render(byId(page.id), data, "");
  byId("stamp").textContent = `Data up to ${longDate(data.dataUpTo)}.`;
  openAddress(data, true);
  addEventListener("hashchange", () => openAddress(data, false));
  matchMedia("(max-width: 52rem)").addEventListener("change", () => past.render(byId("past"), data, ""));
  startStage(data).catch((error) => { console.warn("The 3D scene could not start, so the page shows without it.", error); document.body.classList.add("flat"); });
} catch (error) {
  console.error(error);
  byId("top").querySelector(".words").innerHTML = `
    <h1>The forecasts did not load</h1>
    <p class="lead">Check your internet connection, then try again.</p>
    <p class="actions"><button class="button" type="button">Try again</button></p>`;
  byId("top").querySelector("button").addEventListener("click", () => location.reload());
  document.body.classList.add("flat", "empty");
}
