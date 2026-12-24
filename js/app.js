/* Boot. One app for the desk and the phone. */

import { loadPrices } from "./api.js";
import { buildIndex } from "./search.js";
import { state, render, setTab, bootMetals } from "./ui.js";

export const APP_BUILD = "1224.0450";

function tabFromHash() {
  const h = String(location.hash || "").replace(/^#/, "");
  if (h === "gold" || h === "log" || h === "setup" || h === "price") return h;
  return "price";
}

async function boot() {
  const buildEl = document.getElementById("build");
  if (buildEl) buildEl.textContent = APP_BUILD;
  state.tab = tabFromHash();
  state.build = APP_BUILD;
  state.prices = await loadPrices();
  state.index = buildIndex(state.prices);
  document.querySelectorAll("[data-tab]").forEach((b) => {
    b.onclick = () => setTab(b.dataset.tab);
  });
  window.addEventListener("hashchange", () => {
    state.tab = tabFromHash();
    render();
  });
  render();
  bootMetals();
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
}

boot();
