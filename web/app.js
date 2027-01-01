import { loadData } from "./data.js";
import { longDate } from "./parts.js";
import { examOf, fillStory, jobList, newsList, onDesk, perSheet, pinText, START_HOUR } from "./pages/story.js";
import diary from "./pages/diary.js";
import past from "./pages/past.js";
import accuracy from "./pages/accuracy.js";
import method from "./pages/method.js";

const byId = (id) => document.getElementById(id);
const scenes = [...document.querySelectorAll(".scene")];
const bar = document.querySelector("header"), links = [...bar.querySelectorAll('nav a[href^="#"]')];
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

// Where every part of the page starts. Measured when the layout changes, not while scrolling.
const spots = { stops: [], record: 0, links: [] };
function measure() {
  const view = document.documentElement.clientHeight;
  spots.stops = scenes.map((s) => ({ from: s.offsetTop + (Math.min(s.offsetHeight, view) - view) / 2, to: s.offsetTop + Math.max(0, s.offsetHeight - view) }));
  spots.record = byId("record").offsetTop;
  spots.links = links.map((link) => ({ link, top: byId(link.hash.slice(1)).getBoundingClientRect().top + scrollY - view * 0.4 }));
  onScroll();
}

/** Turns the scroll position into a place in the story: 0 is the first scene, 1.5 is between the second and the third. */
function placeInStory() {
  const { stops } = spots, y = scrollY;
  for (let i = 0; i < stops.length; i++) {
    if (y <= stops[i].to) return i === 0 || y >= stops[i].from ? i : i - 1 + (y - stops[i - 1].to) / (stops[i].from - stops[i - 1].to);
  }
  return stops.length - 1;
}

// The bar at the top: see-through at the very top, then orange, then dark over the record. It marks the current part.
let stage = null, current = null;
function onScroll() {
  bar.classList.toggle("solid", scrollY > 8);
  bar.classList.toggle("dark", scrollY > spots.record - bar.offsetHeight - 2);
  const now = spots.links.findLast(({ top }) => scrollY >= top)?.link ?? null;
  if (now !== current) {
    current?.removeAttribute("aria-current"); now?.setAttribute("aria-current", "true"); current = now;
    if (now) now.parentElement.scrollLeft = now.offsetLeft - now.parentElement.offsetLeft - 8;
  }
  stage?.go(placeInStory());
  stage?.run(!document.hidden && scrollY < spots.record);
}

async function startStage(data) {
  const { createStage } = await import("./scene/stage.js");
  await Promise.all(["800 40px Archivo", "500 40px Archivo"].map((font) => document.fonts.load(font)));
  const pins = byId("pins"), pin = (html) => { const el = document.createElement("p"); el.innerHTML = html; pins.append(el); return el; };
  const text = pinText(data);
  const all = (texts) => Object.fromEntries(Object.entries(texts).map(([id, html]) => [id, pin(html)]));
  const labels = { tube: pin(""), accounts: all(text.accounts), day: all(text.server), news: all(text.news), practice: all(text.practice) };
  let picked = data.shown.length, scene = null;
  const pick = (index) => {
    picked = Math.max(0, Math.min(data.shown.length, index));
    labels.tube.innerHTML = text.day(picked);
    byId("day-read").innerHTML = text.day(picked);
    byId("day-back").disabled = picked === 0;
    byId("day-on").disabled = picked === data.shown.length;
    scene?.pick(picked);
  };
  pick(picked);
  scene = await createStage(byId("stage"), { days: data.shown, next: data.next, share: data.share, accounts: onDesk(data.agent.accounts),
    jobs: jobList(data), startHour: START_HOUR, news: newsList(data), perSheet: perSheet(data), exam: examOf(data) }, { onPick: pick, labels, still });
  stage = scene;
  byId("day-back").addEventListener("click", () => pick(picked - 1));
  byId("day-on").addEventListener("click", () => pick(picked + 1));
  byId("day-steps").hidden = false;

  onScroll();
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
  for (const page of [diary, past, accuracy, method]) page.render(byId(page.id), data, "");
  byId("stamp").textContent = `Price history up to ${longDate(data.dataUpTo)}.`;
  new ResizeObserver(measure).observe(document.body);
  addEventListener("resize", measure);
  addEventListener("scroll", onScroll, { passive: true });
  document.addEventListener("visibilitychange", onScroll);
  measure();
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
