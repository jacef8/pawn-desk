/* Boot. The app is called Scout. It was the Pawn Desk until Jan 1 2027, and stored names and the
   web address still say pawn-desk so nobody loses their log or has to add the icon again. */

import { loadPrices } from "./api.js";
import { importPhotoHistory } from "./storage.js";
import { syncLessons } from "./learn.js";
import { lookUpName } from "./scan.js";
import { buildIndex } from "./search.js";
import { state, render, setTab, bootMetals, bootLimits } from "./ui.js?v=0101.1900";

export const APP_BUILD = "0101.1900";

function tabFromHash() {
  const h = String(location.hash || "").replace(/^#/, "");
  if (h === "gold" || h === "log" || h === "setup") return h;
  return "price";
}

async function boot() {
  const buildEl = document.getElementById("build");
  if (buildEl) buildEl.textContent = APP_BUILD;
  state.tab = tabFromHash();
  state.build = APP_BUILD;
  state.prices = await loadPrices();
  state.index = buildIndex(state.prices);
  const incoming=new URLSearchParams(location.search);
  /* The old Scout page hands over one name this way. */
  const handed=(incoming.get("scout")||"").trim().slice(0,160);
  document.querySelectorAll("[data-tab]").forEach((b) => {
    b.onclick = () => setTab(b.dataset.tab);
  });
  window.addEventListener("hashchange", () => {
    state.tab = tabFromHash();
    render();
  });
  render();
  if(handed){history.replaceState(null,"",location.pathname+location.hash);lookUpName(handed);}
  bootMetals();
  bootLimits();
  syncLessons().catch(()=>{});
  watchUpdates();
  if(incoming.get("from")==="scout")receiveScoutItems();
}

/* The old Scout page opens this one and hands over its saved items once. */
const SCOUT="https://lamars-scout-production.up.railway.app";
function receiveScoutItems(){
  history.replaceState(null,"",location.pathname+location.hash);
  window.addEventListener("message",e=>{
    if(e.origin!==SCOUT || e.source!==window.opener || !e.data?.scoutItems)return;
    try{
      const n=importPhotoHistory({version:1,items:e.data.scoutItems});
      state.photoImportMsg=n+(n===1?" item":" items")+" brought in.";
      e.source.postMessage({pawnDesk:"saved",count:n},SCOUT);
    }catch{state.photoImportMsg="Could not bring in those items. Nothing was changed.";}
    setTab("price");
  });
  window.opener?.postMessage({pawnDesk:"ready"},SCOUT);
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
      for (const k of await caches.keys()) if (k.startsWith("pawndesk-") && k!==m[0]) await caches.delete(k);
    }
    const regs = await navigator.serviceWorker.getRegistrations();
    for (const reg of regs) if (reg.scope===new URL("./",location.href).href) await reg.update();
  } catch (e) {}
}

boot();
