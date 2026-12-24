#!/usr/bin/env node
/* Playwright pass over the rewritten desk. Needs the static server on 8099.
 *
 *   python3 -m http.server 8099
 *   node tools/check-desk.mjs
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

async function open(viewport) {
  const page = await browser.newPage({ viewport });
  const errs = [];
  page.on("pageerror", (e) => errs.push(String(e)));
  await page.goto(BASE + "/index.html", { waitUntil: "networkidle" });
  await page.waitForSelector("#q", { timeout: 10000 });
  await page.waitForFunction(() => /Gold \$/.test((document.getElementById("sysline") || {}).textContent || ""), { timeout: 12000 }).catch(() => {});
  return { page, errs };
}

console.log("\n  desktop price screen");
{
  const { page, errs } = await open({ width: 1280, height: 800 });
  await page.fill("#q", "KitchenAid");
  await page.waitForSelector("[data-pick]", { timeout: 5000 });
  const first = await page.locator("[data-pick]").first().innerText();
  ok(/kitchenaid|stand mixer/i.test(first), "KitchenAid search shows the mixer — " + first.split("\n")[0]);
  await page.locator("[data-pick]").first().click();
  const box = await page.inputValue("#q");
  ok(!/^aid\b/i.test(box), "the search box is not rewritten as Aid — " + box);
  ok(/kitchenaid|stand mixer/i.test(box), "picking replaces the box with the item name — " + box);
  await page.click('[data-cond="good"]');
  await page.click('[data-comp="complete"]');
  const offer = await page.locator("#suggested").innerText();
  ok(/\$\d+/.test(offer), "the offer is on screen — " + offer);
  ok(await page.locator('[data-cond="like"]').count() === 1, "Like New is on the page");
  ok(await page.locator('[data-comp="missing"]').count() === 1, "Missing accessories is on the page");
  ok(await page.locator("#logDeal").count() === 1, "one Log Deal button");
  ok(await page.locator("text=Show math, comps").count() === 1, "math stays folded");
  ok(/Pick item/.test(await page.locator(".stepLbl").nth(0).innerText()), "step 1 is Pick item");
  ok(/Tap condition/.test(await page.locator(".stepLbl").nth(1).innerText()), "step 2 is condition");
  ok(/Offer/.test(await page.locator(".stepLbl").nth(2).innerText()), "step 3 is the offer");
  const ticker = await page.locator("#sysline").innerText();
  ok(/Gold \$/.test(ticker) && /buying \d+% of melt/.test(ticker) && /Silver \$/.test(ticker) && /build /.test(ticker),
     "the header ticker carries gold, melt, silver and the build — " + ticker);
  ok(/LAMAR'S/i.test(await page.locator(".eyebrow").innerText()), "the header still says Lamar's");
  const estimateBanner = await page.locator("#srcBanner").innerText();
  ok(/Book estimate/.test(estimateBanner) && /Click below to pull real eBay sold prices/.test(estimateBanner),
     "a catalog mixer is marked as an unchecked book estimate — " + estimateBanner);
  ok(await page.locator("#liveBtn").innerText() === "Check Live eBay Comps", "the live check is the loud button on an estimate");
  const receipt = await page.locator("#offerReceipt").innerText();
  ok(/book estimate|used resale|custom resale|eBay sold/.test(receipt), "the offer card says where the number came from — " + receipt);
  ok(/Good · Complete/.test(receipt), "the receipt updates with condition — " + receipt);
  await page.click('[data-mode="buy"]');
  const buyReceipt = await page.locator("#offerReceipt").innerText();
  ok(/Buy Outright/.test(buyReceipt), "Buy Outright rewrites the offer receipt — " + buyReceipt);
  await page.click('[data-mode="loan"]');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: ART + "/desk-price-kitchenaid.png", fullPage: false });
  await page.screenshot({ path: ART + "/desk-price-estimate.png", fullPage: false });
  ok(errs.length === 0, "no page errors — " + (errs[0] || "none"));
  await page.close();
}

console.log("\n  desktop fresh comps");
{
  const { page, errs } = await open({ width: 1280, height: 800 });
  await page.fill("#q", "Leupold VX-3HD");
  await page.waitForSelector("[data-pick]", { timeout: 5000 });
  await page.locator("[data-pick]").first().click();
  await page.click('[data-cond="good"]');
  await page.click('[data-comp="complete"]');
  const banner = await page.locator("#srcBanner").innerText();
  ok(/Fresh eBay comps/.test(banner) && /sold listings/.test(banner), "a harvest row shows fresh comps — " + banner);
  ok(await page.locator("#liveBtn").innerText() === "Re-check eBay comps", "fresh comps mute the lookup button");
  ok(!/Already fresh/.test(await page.locator(".itemCard").innerText()), "fresh comps do not repeat a second already-fresh sentence");
  const receipt = await page.locator("#offerReceipt").innerText();
  ok(/eBay sold/.test(receipt), "fresh receipt names the sold prices — " + receipt);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: ART + "/desk-price-fresh.png", fullPage: false });
  await page.fill("#model", "VX-3HD");
  await page.waitForTimeout(200);
  ok(await page.locator("#liveBtn").innerText() === "Check Live eBay Comps", "typing a model makes the live check loud again");
  ok(errs.length === 0, "no errors on the fresh comps screen — " + (errs[0] || "none"));
  await page.close();
}

console.log("\n  phone price screen");
{
  const { page, errs } = await open({ width: 390, height: 844 });
  await page.fill("#q", "KitchenAid");
  await page.waitForSelector("[data-pick]");
  await page.locator("[data-pick]").first().click();
  await page.click('[data-cond="good"]');
  await page.click('[data-comp="complete"]');
  ok(await page.locator("#suggested").count() === 1, "phone shows the offer");
  ok(await page.locator(".dock").isVisible(), "phone uses the bottom bar");
  ok(await page.locator(".phoneOffer b").innerText() !== "", "phone keeps the suggested offer on screen");
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: ART + "/phone-price-kitchenaid.png", fullPage: false });
  await page.screenshot({ path: ART + "/phone-price.png", fullPage: false });
  ok(errs.length === 0, "no phone page errors — " + (errs[0] || "none"));
  await page.close();
}

console.log("\n  gold and deal log");
{
  const { page, errs } = await open({ width: 1280, height: 800 });
  await page.click('[data-tab="gold"]');
  await page.waitForSelector("[data-karat]");
  await page.click('[data-karat="14K"]');
  await page.fill("#weight", "10");
  await page.waitForTimeout(400);
  ok(await page.locator(".spotWin").count() === 2, "gold and silver each have a spot window");
  const goldText = await page.locator(".goldWrap").innerText();
  ok(!/Buying 72% of melt/.test(goldText), "spot cards no longer repeat the buy percent");
  const spotMeta = await page.locator(".spotMeta").innerText();
  ok(/Live spot · updated \d{1,2}:\d{2} [AP]M/.test(spotMeta),
     "spot time is local, not a raw ISO stamp — " + spotMeta);
  ok(!/gold-api\.com/.test(goldText) && !/T\d{2}:\d{2}:\d{2}/.test(goldText), "raw feed stamp is gone");
  const karatBits = await page.locator('[data-karat="14K"]').innerText();
  ok(/^14K\b/.test(karatBits.trim()) && /\/g buy/.test(karatBits) && !/\bGold\b/.test(karatBits),
     "a karat tile is just the stamp and the buy rate — " + karatBits.replace(/\n/g, " "));
  ok(await page.locator(".meltCard").count() === 1, "the four clipped melt boxes are gone");
  const summary = await page.locator("#goldSummary").innerText();
  ok(/Full melt \$/.test(summary) && /\/g/.test(summary) && /\/dwt/.test(summary),
     "one quiet melt line sits under the offer — " + summary);
  await page.evaluate(() => window.scrollTo(0, 0));
  const goldOffer = await page.locator("#goldOffer").innerText();
  ok(/\$\d+/.test(goldOffer), "gold buy offer is on the page — " + goldOffer);
  const fit = await page.evaluate(() => {
    const wrap = document.querySelector(".goldWrap");
    const last = document.querySelector("#logGold");
    const wr = wrap.getBoundingClientRect();
    const lr = last.getBoundingClientRect();
    return {
      scrollH: document.documentElement.scrollHeight,
      inner: window.innerHeight,
      wrapBottom: Math.round(wr.bottom),
      logBottom: Math.round(lr.bottom),
      overflow: document.documentElement.scrollHeight > window.innerHeight + 1
    };
  });
  ok(!fit.overflow && fit.logBottom <= 800 && fit.wrapBottom <= 800,
     "the whole Gold tab fits in 1280×800 — " + JSON.stringify(fit));
  await page.screenshot({ path: ART + "/desk-gold.png", fullPage: false });
  await page.click("#logGold");
  await page.click('[data-tab="log"]');
  await page.waitForSelector("#logQ");
  ok(await page.locator(".logRow").count() >= 1, "logging gold puts a row on the deal log");
  await page.screenshot({ path: ART + "/desk-deallog.png", fullPage: false });
  await page.click('[data-tab="setup"]');
  await page.waitForSelector("#srvUrl");
  ok(await page.locator("#bakOut").count() === 1, "setup has Export");
  ok(errs.length === 0, "no errors on gold/log/setup — " + (errs[0] || "none"));
  await page.close();
}

console.log("\n  phone.html lands on the same app");
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(BASE + "/phone.html", { waitUntil: "networkidle" });
  await page.waitForSelector("#q", { timeout: 10000 });
  ok(page.url().includes("index.html") || page.url().endsWith("/") || page.url().includes("8099"),
     "phone.html redirected — " + page.url());
  ok(await page.locator("[data-tab='price']").count() >= 1, "the redirected page is the new desk");
  await page.close();
}

console.log("\n  old storage keys still load");
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(BASE + "/index.html", { waitUntil: "networkidle" });
  await page.evaluate(() => {
    localStorage.setItem("pawndesk_server", "https://example.test");
    localStorage.setItem("pawndesk_token", "keep-me");
    localStorage.setItem("pawnDeskDeals", JSON.stringify([{
      _id: "old1", ts: Date.now(), day: "2026-12-01", itemName: "Old drill",
      dealKind: "buy", loan: 40, catLabel: "Tools"
    }]));
    localStorage.setItem("pawndesk:web:v1", JSON.stringify({
      buys: { power: 33 }, buyFloor: 12, floorSet: true, pawnPct: 20, pawnSet: true, buyMult: 2
    }));
  });
  await page.reload({ waitUntil: "networkidle" });
  await page.click('[data-tab="setup"]');
  await page.waitForSelector("#srvUrl");
  ok(await page.inputValue("#srvUrl") === "https://example.test", "saved server URL survived reload");
  ok(await page.inputValue("#buyFloor") === "12", "saved buy floor survived reload");
  await page.click('[data-tab="log"]');
  await page.waitForSelector(".logRow");
  const log = await page.locator(".logList").innerText();
  ok(/Old drill/.test(log), "an old deal log row is still there");
  await page.close();
}

await browser.close();
console.log(fails ? `\n  ${fails} FAILED\n` : "\n  all passed\n");
process.exit(fails ? 1 : 0);
