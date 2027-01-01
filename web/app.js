import { loadData } from "./data.js";
import { longDate } from "./parts.js";
import forecast from "./pages/forecast.js";
import past from "./pages/past.js";
import accuracy from "./pages/accuracy.js";
import how from "./pages/how.js";

// To add a page: create pages/<name>.js like the others, import it above, and add it to this list.
const PAGES = [forecast, past, accuracy, how];

const main = document.getElementById("main");
const menu = document.getElementById("menu");
let data;
let shown;

function readAddress() {
  const [id, ...rest] = location.hash.slice(1).split("/");
  const page = PAGES.find((p) => p.id === id) ?? PAGES[0];
  return { page, detail: rest.join("/") };
}

function show() {
  if (location.hash === "#main") return;
  const { page, detail } = readAddress();
  const changed = shown !== page;
  for (const link of menu.children) {
    if (link.dataset.page === page.id) {
      link.setAttribute("aria-current", "page");
      menu.scrollLeft = link.offsetLeft - 20;
    } else link.removeAttribute("aria-current");
  }
  document.title = `${page.title} | BTC Forecast`;
  page.render(main, data, detail);
  if (changed && shown) {
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }
  shown = page;
}

function showError() {
  main.innerHTML = `
    <h1>The forecasts did not load</h1>
    <p class="lead">Check your internet connection, then try again.</p>
    <button class="button" type="button">Try again</button>`;
  main.querySelector("button").addEventListener("click", () => location.reload());
}

menu.innerHTML = PAGES.map((p) => `<a href="#${p.id}" data-page="${p.id}">${p.icon}<span>${p.title}</span></a>`).join("");

try {
  data = await loadData();
  document.getElementById("side-note").textContent = `Data up to ${longDate(data.dataUpTo)}`;
  show();
  window.addEventListener("hashchange", show);
  matchMedia("(max-width: 52rem)").addEventListener("change", show);
} catch (error) {
  console.error(error);
  showError();
} finally {
  main.removeAttribute("aria-busy");
}
