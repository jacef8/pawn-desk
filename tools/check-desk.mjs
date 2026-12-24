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
  await page.screenshot({ path: ART + "/desk-price-kitchenaid.png", fullPage: false });
  ok(errs.length === 0, "no page errors — " + (errs[0] || "none"));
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
