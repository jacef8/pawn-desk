/* Boot. One app for the desk and the phone. */

import { loadPrices } from "./api.js";
import { buildIndex } from "./search.js";
import { state, render, setTab, bootMetals, bootLimits } from "./ui.js";

export const APP_BUILD = "1225.0750";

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
  bootLimits();
  watchUpdates();
}

/* A PWA left open on the counter never navigates, so the browser never
   rechecks sw.js. Build 1224.0445 stayed on screen after 1224.0450 was
   live for that reason. updateViaCache none, a no-store read of sw.js,
   and a reload when a newer worker takes over. */
async function watchUpdates() {
  if (!("serviceWorker" in navigator)) return;
  if (!(location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) return;
  let refreshing = false;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController || refreshing) return;
    refreshing = true;
    location.reload();
  });
  try {
    const reg = await navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" });
    const bump = () => { reg.update().catch(() => {}); checkPublishedBuild(); };
    bump();
    document.addEventListener("visibilitychange", () => { if (!document.hidden) bump(); });
    setInterval(bump, 60000);
  } catch (e) {}
}

async function checkPublishedBuild() {
  try {
    const r = await fetch("./sw.js", { cache: "no-store" });
    if (!r.ok) return;
    const m = (await r.text()).match(/pawndesk-(\d{8})(\d{4})/);
    if (!m) return;
    const pub = m[1].slice(4, 6) + m[1].slice(6, 8) + "." + m[2];
    if (!pub || pub === APP_BUILD) return;
    if (window.caches) {
      for (const k of await caches.keys()) await caches.delete(k);
    }
    const regs = await navigator.serviceWorker.getRegistrations();
    for (const reg of regs) await reg.update();
  } catch (e) {}
}

boot();
