#!/usr/bin/env node
/* Layout: no side-scroll, header stays put, Price and Gold fit the counter.
 *
 *   python3 -m http.server 8099
 *   node tools/check-layout.mjs
 *
 * Jace on Windows Edge: "the app seems to be floating in space needing not
 * only vertical scrolling but side scrolling as well." Then a screenshot of
 * a priced Galaxy Watch with the search field gone and "What's on the
 * counter?" sliding into the gap above a sticky header that sat at top:12px.
 */
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import { mkdirSync } from "node:fs";

const req = createRequire(import.meta.url);
let chromium = null;
const tries = [process.env.PW_MODULE, "playwright"];
try { tries.push(execSync("npm root -g", { encoding: "utf8" }).trim() + "/playwright"); } catch (e) {}
for (const m of tries.filter(Boolean)) { try { ({ chromium } = req(m)); break; } catch (e) {} }
if (!chromium) { console.error("playwright not found"); process.exit(2); }

const BASE = process.env.PD_BASE || "http://127.0.0.1:8099";
const EXE = process.env.PW_CHROME || "/usr/local/bin/chrome";
const ART = process.env.PD_ART || "/opt/cursor/artifacts";
mkdirSync(ART, { recursive: true });

let fails = 0;
const ok = (c, m) => { console.log((c ? "  ok    " : "  FAIL  ") + m); if (!c) fails++; };

const browser = await chromium.launch({ executablePath: EXE, args: ["--no-sandbox"] });

const VIEWS = [
  [900, 720], [1024, 768], [1280, 720], [1280, 800], [1440, 900], [390, 844]
];
const TABS = ["price", "gold", "log", "setup"];

async function open(viewport) {
  const page = await browser.newPage({ viewport });
  const errs = [];
  page.on("pageerror", (e) => errs.push(String(e)));
  await page.goto(BASE + "/index.html", { waitUntil: "networkidle" });
  await page.waitForSelector("#q", { timeout: 10000 });
  return { page, errs };
}

async function clickTab(page, tab) {
  const desk = page.locator(`.rail [data-tab="${tab}"]`);
  if (await desk.isVisible()) await desk.click();
  else await page.locator(`.dock [data-tab="${tab}"]`).click();
  await page.waitForTimeout(80);
}

async function measure(page) {
  return page.evaluate(() => {
    const de = document.documentElement;
    const body = document.body;
    const bar = document.querySelector(".bar");
    const view = document.getElementById("view");
    const br = bar.getBoundingClientRect();
    const vr = view.getBoundingClientRect();
    /* Rects still exist for overflow:hidden children. Peeking is what
       actually paints in the strip above the header. */
    const peek = [];
    const xs = [Math.round(br.left + 24), Math.round((br.left + br.right) / 2), Math.round(br.right - 24)];
    const ys = [];
    for (let y = 1; y < Math.max(1, br.top); y += 2) ys.push(y);
    ys.push(Math.max(1, Math.round(br.top / 2) || 1));
    for (const y of ys) {
      for (const x of xs) {
        const el = document.elementFromPoint(x, y);
        if (el && view.contains(el)) {
          peek.push((el.id || String(el.className) || el.tagName).toString().slice(0, 40) + "@" + y);
        }
      }
    }
    const wide = [];
    document.querySelectorAll("body *").forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width > 1 && (r.right > de.clientWidth + 1 || r.left < -1)) {
        wide.push((el.id || String(el.className) || el.tagName).toString().slice(0, 40)
          + "@" + Math.round(r.left) + "-" + Math.round(r.right));
      }
    });
    return {
      deSW: de.scrollWidth, deCW: de.clientWidth,
      bSW: body.scrollWidth, bCW: body.clientWidth,
      deSH: de.scrollHeight, deCH: de.clientHeight,
      barTop: Math.round(br.top),
      barBottom: Math.round(br.bottom),
      viewTop: Math.round(vr.top),
      peek: [...new Set(peek)].slice(0, 8),
      wide: wide.slice(0, 8),
      pageScrollX: window.scrollX,
      pageScrollY: window.scrollY
    };
  });
}

console.log("\n  no side-scroll, header anchored, every tab");
{
  const { page, errs } = await open({ width: 1280, height: 800 });
  await page.fill("#q", "KitchenAid");
  await page.waitForSelector("[data-pick]");
  await page.locator("[data-pick]").first().click();
  await page.click('[data-cond="good"]');
  await page.click('[data-comp="complete"]');

  for (const [w, h] of VIEWS) {
    await page.setViewportSize({ width: w, height: h });
    for (const tab of TABS) {
      await clickTab(page, tab);
      const m = await measure(page);
      const tag = `${w}x${h} ${tab}`;
      ok(m.deSW <= m.deCW, `${tag} documentElement has no side-scroll — ${m.deSW}/${m.deCW}`);
      ok(m.bSW <= m.bCW, `${tag} body has no side-scroll — ${m.bSW}/${m.bCW}`);
      ok(m.wide.length === 0, `${tag} nothing paints past the window — ${m.wide.join(", ") || "none"}`);
      ok(m.barTop <= 8, `${tag} header sits at the top of the window — top ${m.barTop}`);
      ok(m.viewTop >= m.barBottom - 1, `${tag} workspace starts below the header — view ${m.viewTop} bar ${m.barBottom}`);

      await page.evaluate(() => {
        const view = document.getElementById("view");
        window.scrollTo(0, 80);
        if (view) view.scrollTop = 80;
      });
      const scrolled = await measure(page);
      ok(scrolled.peek.length === 0, `${tag} scrolled content does not peek above the header — ${scrolled.peek.join(", ") || "none"}`);
      ok(scrolled.barTop <= 8, `${tag} header stays put after scroll — top ${scrolled.barTop}`);
      await page.evaluate(() => {
        const view = document.getElementById("view");
        window.scrollTo(0, 0);
        if (view) view.scrollTop = 0;
      });
    }
  }
  ok(errs.length === 0, "no page errors during the layout pass — " + (errs[0] || "none"));
  await page.close();
}

console.log("\n  Price and Gold fit 1280x720 and 1280x800");
for (const [w, h] of [[1280, 720], [1280, 800]]) {
  const { page, errs } = await open({ width: w, height: h });
  await page.fill("#q", "KitchenAid");
  await page.waitForSelector("[data-pick]");
  await page.locator("[data-pick]").first().click();
  await page.click('[data-cond="good"]');
  await page.click('[data-comp="complete"]');
  const price = await page.evaluate(() => {
    const need = ["#q", "#liveBtn", '[data-cond="good"]', '[data-comp="complete"]', ".tapGrid.three", "#suggested", "#logDeal"];
    const missing = [];
    for (const s of need) {
      const el = document.querySelector(s);
      if (!el) { missing.push(s + " missing"); continue; }
      const r = el.getBoundingClientRect();
      if (r.bottom > window.innerHeight + 1 || r.top < 0) missing.push(s + " @" + Math.round(r.top) + "-" + Math.round(r.bottom));
    }
    const view = document.getElementById("view");
    return {
      missing,
      viewScroll: view ? view.scrollHeight - view.clientHeight : 0,
      pageScroll: document.documentElement.scrollHeight - document.documentElement.clientHeight
    };
  });
  ok(price.missing.length === 0, `${w}x${h} Price core controls sit in the window — ${price.missing.join(", ") || "all visible"}`);
  ok(price.pageScroll <= 1, `${w}x${h} Price does not scroll the page — extra ${price.pageScroll}px`);
  await page.screenshot({ path: `${ART}/layout-price-${w}x${h}.png` });

  await clickTab(page, "gold");
  await page.waitForSelector("#logGold");
  const gold = await page.evaluate(() => {
    const need = ["#weight", "#goldOffer", "#logGold", '[data-karat="14K"]'];
    const missing = [];
    for (const s of need) {
      const el = document.querySelector(s);
      if (!el) { missing.push(s + " missing"); continue; }
      const r = el.getBoundingClientRect();
      if (r.bottom > window.innerHeight + 1 || r.top < 0) missing.push(s + " @" + Math.round(r.top) + "-" + Math.round(r.bottom));
    }
    return {
      missing,
      pageScroll: document.documentElement.scrollHeight - document.documentElement.clientHeight
    };
  });
  ok(gold.missing.length === 0, `${w}x${h} Gold weight, offer and Log Deal sit in the window — ${gold.missing.join(", ") || "all visible"}`);
  ok(gold.pageScroll <= 1, `${w}x${h} Gold does not scroll the page — extra ${gold.pageScroll}px`);
  await page.screenshot({ path: `${ART}/layout-gold-${w}x${h}.png` });
  ok(errs.length === 0, `${w}x${h} no page errors — ` + (errs[0] || "none"));
  await page.close();
}

console.log("\n  firearm Price keeps three gun buttons in the window");
for (const [w, h] of [[1280, 720], [1280, 800], [390, 844]]) {
  const { page, errs } = await open({ width: w, height: h });
  await page.fill("#q", "Ruger 10/22");
  await page.waitForSelector("[data-pick]");
  await page.locator("[data-pick]").first().click();
  await page.click('[data-cond="good"]');
  await page.click('[data-comp="complete"]');
  const gun = await page.evaluate(() => {
    const need = ["#trueGunValueBtn", "#gunBrokerBtn", "#gunWatcherBtn"];
    const missing = [];
    for (const s of need) {
      const el = document.querySelector(s);
      if (!el) { missing.push(s + " missing"); continue; }
      const r = el.getBoundingClientRect();
      if (r.right > window.innerWidth + 1 || r.left < -1) missing.push(s + " x " + Math.round(r.left) + "-" + Math.round(r.right));
    }
    return {
      missing,
      side: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      pageScroll: document.documentElement.scrollHeight - document.documentElement.clientHeight
    };
  });
  ok(gun.missing.length === 0, `${w}x${h} gun buttons stay in the window — ${gun.missing.join(", ") || "all visible"}`);
  ok(gun.side <= 1, `${w}x${h} firearm Price has no side-scroll — extra ${gun.side}px`);
  const gunPill = await page.locator("#freshPill").innerText();
  ok(gunPill === "Sep 19 · needs check", `${w}x${h} firearm pill is Sep 19 · needs check — ${gunPill}`);
  const pillBox = await page.locator("#freshPill").boundingBox();
  ok(pillBox && pillBox.height <= 36 && pillBox.x + pillBox.width <= w + 1,
     `${w}x${h} firearm pill stays on one line inside the window`);
  if (w >= 1280) {
    const fit = await page.evaluate(() => {
      const need = ["#q", "#trueGunValueBtn", "#gunBrokerBtn", "#gunWatcherBtn", '[data-cond="good"]', "#suggested", "#logDeal"];
      const missing = [];
      for (const s of need) {
        const el = document.querySelector(s);
        if (!el) { missing.push(s + " missing"); continue; }
        const r = el.getBoundingClientRect();
        if (r.bottom > window.innerHeight + 1 || r.top < 0) missing.push(s + " @" + Math.round(r.top) + "-" + Math.round(r.bottom));
      }
      return {
        missing,
        pageScroll: document.documentElement.scrollHeight - document.documentElement.clientHeight
      };
    });
    ok(fit.missing.length === 0, `${w}x${h} firearm Price controls sit in the window — ${fit.missing.join(", ") || "all visible"}`);
    ok(fit.pageScroll <= 1, `${w}x${h} firearm Price does not scroll the page — extra ${fit.pageScroll}px`);
  }
  if (await page.locator("#trueGunValueBtn").count()) {
    await page.locator("#trueGunValueBtn").scrollIntoViewIfNeeded();
  }
  await page.screenshot({ path: `${ART}/layout-firearm-${w}x${h}.png` });
  ok(errs.length === 0, `${w}x${h} no firearm page errors — ` + (errs[0] || "none"));
  await page.close();
}

console.log("\n  offer card is the quote, not a second worksheet");
{
  const { page, errs } = await open({ width: 1280, height: 800 });
  await page.evaluate(async () => {
    const ui = await import("/js/ui.js");
    ui.state.q = "galaxy watch ultra";
    ui.state.sel = {
      kind: "live", id: "live", name: "galaxy watch ultra", catId: "tools", catLabel: "Tools",
      itemId: "", ref: "", lo: 150, hi: 229, value: 0, liq: "normal",
      date: "2026-12-24", url: "", note: "55 live comps", live: true, liveMid: 180, n: 55,
      cond: "good", complete: "complete", customResale: 0, model: ""
    };
    ui.state.live = { n: 55, lo: 150, hi: 229, mid: 180, basis: "sold" };
    ui.state.lookupMsg = "Sold prices landed.";
    ui.render();
  });
  await page.waitForSelector("#suggested");
  const offer = await page.locator("#offerCard").innerText();
  const item = await page.locator(".itemCard").innerText();
  ok(/Safe range:/.test(offer), "offer card names a safe range — " + offer.split("\n").slice(0, 6).join(" | "));
  ok(!/Loan on \$/.test(offer) && !/Buy on \$/.test(offer), "the duplicate loan/buy line under the receipt is gone");
  ok(!/35% of resale/.test(offer), "the offer card does not quote the buy percent on a loan");
  const banner = await page.locator("#srcBanner").innerText();
  ok(/Live eBay sold comps/.test(banner) && /55 recent sales/.test(banner) && /\$150–\$229/.test(banner),
     "live banner names the sold comps, count and range — " + banner);
  const livePill = await page.locator("#freshPill").innerText();
  ok(livePill === "Live comps", "live comps pill as Live comps — " + livePill);
  ok(!/Old range/i.test(item), "live item card does not say Old range");
  const receipt = await page.locator("#offerReceipt").innerText();
  ok(/55 live eBay sold listings/.test(receipt) && /\$180/.test(receipt), "receipt still names the comps and the resale — " + receipt);
  ok(/Good/.test(receipt) && /Complete/.test(receipt), "receipt still names condition — " + receipt);
  const pct = await page.evaluate(async () => {
    const ui = await import("/js/ui.js");
    const { quote } = await import("/js/pricing.js");
    const q = quote(ui.state.sel, ui.state.rates);
    return { ltv: q.ltv, buyPct: q.buyPct, loan: q.loan };
  });
  ok(new RegExp(pct.ltv + "%").test(receipt), "receipt percent matches the loan math — " + pct.ltv + "% in " + receipt);
  ok(await page.locator("#actual").count() === 1, "Actual $ is still on the card");
  ok(await page.locator("#ticket").count() === 1, "Ticket # is still on the card");
  ok(await page.locator(".logMore").count() === 1, "custom amount and ticket sit in one compact row");
  ok(!/Used resale/.test(item), "left card does not repeat the resale range above the banner");
  ok(!/Already fresh/.test(item), "left card does not add a second fresh-comps sentence");
  ok(!/Sold prices landed/.test(item), "left card does not repeat that sold prices landed");
  ok(!/55 live comps/.test(item), "left card does not repeat the live count under the range");
  await page.screenshot({ path: ART + "/layout-price-galaxy-1280x800.png" });
  await page.locator(".logMore summary").click();
  const actualBox = await page.locator("#actual").boundingBox();
  const offerBox = await page.locator("#suggested").boundingBox();
  ok(actualBox && offerBox && actualBox.y > offerBox.y, "custom amount sits below the offer");
  ok(errs.length === 0, "no errors on the decluttered offer — " + (errs[0] || "none"));
  await page.close();
}

await browser.close();
console.log(fails ? `\n  ${fails} FAILED\n` : "\n  all passed\n");
process.exit(fails ? 1 : 0);
