#!/usr/bin/env node
/* DOES THE LIVE APP STILL OPEN AND SHOW THE NEW PRICES?
 *
 *   python3 -m http.server 8099 &
 *   node tools/check-live.mjs
 *
 * Took over on 1 Jan 2027 from check-pricing, check-screens, check-lookup,
 * check-wizard and check-ask, which drove the old app.js screens. The rows
 * it looks for come out of prices.json on the day, so a price update
 * cannot break it. Every outside address is blocked: nothing is looked up
 * and nothing is spent, even with a token in the environment.
 */
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { ebayBlindReason, isFirearm } from "../js/catalog.js";
import { bookRows } from "../js/search.js";

const req = createRequire(import.meta.url);
let chromium = null;
const tries = [process.env.PW_MODULE, "playwright"];
try { tries.push(execSync("npm root -g", { encoding: "utf8" }).trim() + "/playwright"); } catch (e) {}
for (const m of tries.filter(Boolean)) { try { ({ chromium } = req(m)); break; } catch (e) {} }
if (!chromium) { console.error("playwright not found"); process.exit(2); }
const BASE = process.env.PD_BASE || "http://127.0.0.1:8099";
const find = () => { try { for (const d of readdirSync("/opt/pw-browsers")) for (const s of ["chrome-linux64", "chrome-linux"]) {
  const p = `/opt/pw-browsers/${d}/${s}/chrome`; if (/^chromium-/.test(d) && existsSync(p)) return p; } } catch (e) {} };
const EXE = process.env.PW_CHROME || find();

let fails = 0;
const ok = (c, m) => { console.log((c ? "  ok    " : "  FAIL  ") + m); if (!c) fails++; };
const book = JSON.parse(readFileSync(new URL("../prices.json", import.meta.url), "utf8"));
const rows = bookRows(book);
const once = rows.filter((r) => rows.filter((x) => x.name.toLowerCase().includes(r.name.toLowerCase())).length === 1);
const newest = once.filter((r) => r.n >= 4 && r.lo >= 60 && !ebayBlindReason(r.catId, r.itemId, r.name))
  .sort((a, b) => b.date.localeCompare(a.date))[0];
const gun = once.find((r) => isFirearm(r));

const browser = await chromium.launch({ executablePath: EXE, args: ["--no-sandbox"] });
async function open(width, height, breakBook) {
  const page = await browser.newPage({ viewport: { width, height }, serviceWorkers: "block" });
  page.setDefaultTimeout(10000);
  const errs = [];
  page.on("pageerror", (e) => errs.push(String(e)));
  await page.route(/^https:/, (r) => r.abort());
  if (breakBook) await page.route("**/prices.json", (r) => r.fulfill({ status: 500, body: "" }));
  await page.goto(BASE + "/index.html", { waitUntil: "load" });
  await page.waitForSelector("#q");
  return { page, errs };
}
async function pick(page, row) {
  await page.fill("#q", row.name);
  await page.locator("[data-pick]").filter({ hasText: row.name }).first().click();
  await page.click('[data-cond="good"]');
  await page.click('[data-comp="complete"]');
}
const dollars = (t) => Number((String(t).match(/\$([\d,]+)/) || [0, "0"])[1].replace(/,/g, ""));
const step = async (what, fn) => { try { await fn(); } catch (e) { ok(false, what + " — " + String(e.message || e).split("\n")[0]); } };

for (const [label, w, h] of [["counter", 1280, 800], ["tablet", 820, 1180], ["phone", 390, 844]]) {
  console.log(`\n  ${label}`);
  await step(label, async () => {
    const { page, errs } = await open(w, h);
    const seen = new Set();
    for (const tab of ["price", "gold", "scout", "log", "setup"]) {
      await page.locator(`[data-tab="${tab}"]:visible`).first().click();
      await page.waitForTimeout(150);
      const text = (await page.locator("#view").innerText()).trim();
      ok(text.length > 20 && !seen.has(text), `the ${tab} screen draws itself`);
      seen.add(text);
      ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "  and does not scroll sideways");
    }
    ok(errs.length === 0, "no errors on any screen" + (errs[0] ? " — " + errs[0] : ""));
    await page.close();
  });
}

console.log("\n  a price from the book reaches the counter");
ok(!!newest && !!gun, "the book has an eBay-priced item and a gun to try");
if (newest) await step("book price", async () => {
  const { page, errs } = await open(1280, 800);
  await pick(page, newest);
  const banner = await page.locator("#srcBanner").innerText(), receipt = await page.locator("#offerReceipt").textContent();
  ok(banner.includes("eBay sold") && banner.includes(newest.date.slice(0, 4)), `${newest.name} says it is eBay sold prices, with the date`);
  ok(receipt.includes("$" + newest.lo) && receipt.includes(String(newest.hi)), `  and shows the book's own $${newest.lo}–$${newest.hi}`);
  const offer = dollars(await page.locator("#suggested").innerText());
  ok(offer > 0 && offer < newest.hi, `  with an offer under what it sells for — $${offer}`);
  ok(errs.length === 0, "  and no errors" + (errs[0] ? " — " + errs[0] : ""));
  await page.close();
});
if (gun) await step("gun", async () => {
  const { page } = await open(1280, 800);
  await pick(page, gun);
  ok(await page.locator("#liveBtn").count() === 0, `${gun.name} has no eBay button`);
  ok(!/eBay sold/.test(await page.locator("#srcBanner").innerText()), "  and does not claim an eBay price");
  await page.close();
});

console.log("\n  and still does when the price file will not load");
if (newest) await step("offline copy", async () => {
  const { page } = await open(390, 844, true);
  await pick(page, newest);
  ok((await page.locator("#offerReceipt").textContent()).includes("$" + newest.lo), `${newest.name} comes from the offline copy`);
  await page.close();
});

await browser.close();
console.log(fails ? `\n  ${fails} FAILED\n` : "\n  all passed\n");
process.exit(fails ? 1 : 0);
