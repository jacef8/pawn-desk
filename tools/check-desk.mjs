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
  await page.fill("#q","RRA");
  await page.locator("[data-pick]").first().click({timeout:3000});
  ok(await page.inputValue("#makerName")==="Rock River Arms" && await page.locator('[data-type="0"]').isDisabled(),"maker alone requires a model");
  await page.fill("#makerModel","Example");
  await page.click('[data-type="0"]');
  await page.waitForSelector("#searchVariant:enabled",{timeout:6000});
  ok(await page.locator("#suggested").count()===0 && await page.locator("#logDeal").count()===0, "no unverified offer on failed lookup");
  ok(await page.locator("#freshPill").isHidden(),"no category estimate badge without pricing");
  await page.click("#editMaker",{timeout:3000});
  ok(await page.inputValue("#makerModel")==="Example","edit restores the failed model");
  await page.click("#clearItem");
  await page.fill("#q", "KitchenAid");
  await page.waitForSelector("[data-pick]", { timeout: 5000 });
  const first = await page.locator("[data-pick]").first().innerText();
  ok(/kitchenaid|stand mixer/i.test(first), "KitchenAid search shows the mixer — " + first.split("\n")[0]);
  await page.locator("[data-pick]").first().click();
  const box = await page.inputValue("#q");
  ok(!/^aid\b/i.test(box), "the search box is not rewritten as Aid — " + box);
  ok(/kitchenaid|stand mixer/i.test(box), "picking replaces the box with the item name — " + box);
  ok(/Model \/ Variant/.test(await page.locator('label[for="model"]').innerText()),
     "a mixer still labels the field Model / Variant");
  await page.click('[data-cond="good"]');
  await page.click('[data-comp="complete"]');
  const offer = await page.locator("#suggested").innerText();
  ok(/\$\d+/.test(offer), "the offer is on screen — " + offer);
  ok(await page.locator('[data-cond="like"]').count() === 1, "Like New is on the page");
  ok(await page.locator('[data-comp="missing"]').count() === 1, "Missing accessories is on the page");
  ok(await page.locator("#logDeal").count() === 1, "one Log Deal button");
  ok(await page.locator("details.math:not([open])").count() === 3, "math stays folded");
  ok(/Pick item/.test(await page.locator(".stepLbl").nth(0).innerText()), "step 1 is Pick item");
  ok(/Tap condition/.test(await page.locator(".stepLbl").nth(1).innerText()), "step 2 is condition");
  ok(/Offer/.test(await page.locator(".stepLbl").nth(2).innerText()), "step 3 is the offer");
  const ticker = await page.locator("#sysline").innerText();
  ok(/Gold \$/.test(ticker) && /buying \d+% of melt/.test(ticker) && /Silver \$/.test(ticker) && /build /.test(ticker),
     "the header ticker carries gold, melt, silver and the build — " + ticker);
  ok(/LAMAR'S/i.test(await page.locator(".eyebrow").innerText()), "the header still says Lamar's");
  const estimateBanner = await page.locator("#srcBanner").innerText();
  ok(/General category estimate/.test(estimateBanner) && /Click below to pull real eBay sold prices/.test(estimateBanner),
     "a catalog mixer is marked as a general category estimate — " + estimateBanner);
  const estimatePill = await page.locator("#freshPill").innerText();
  ok(estimatePill === "Category est.", "a catalog mixer pills as Category est. — " + estimatePill);
  ok(!/Old range/i.test(await page.locator(".itemCard").innerText()), "a catalog card does not say Old range");
  ok(await page.locator("#searchVariant").innerText() === "Search", "the live check is the loud button on an estimate");
  const receipt = await page.locator("#offerReceipt").textContent();
  ok(/general category estimate|custom resale|eBay sold/.test(receipt), "the offer card says where the number came from — " + receipt);
  ok(/Good.*Complete/s.test(await page.innerText(".offerFactors")), "the receipt updates with condition — " + receipt);
  await page.click('[data-mode="buy"]');
  ok(await page.locator("#offerReceipt").isHidden(), "full calculation stays inside the calculation");
  const factors = await page.innerText(".offerFactors");
  ok(!/[%$]/.test(factors) && /Accessories/.test(factors), "summary keeps only condition and accessories");
  ok(!/Loan rate|Buy rate|Minimum margin|Target multiple|Buy limited by|Rate per 30 days|Charge limits/i.test(await page.textContent("#offerCard")), "internal rules are off the counter");
  const buyReceipt = await page.locator("#offerReceipt").textContent();
  ok(/Pawn loan/.test(buyReceipt) && /Buy outright/.test(buyReceipt), "both amounts available for comparison — " + buyReceipt);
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
  ok(/eBay sold comps/.test(banner) && /Dec 23, 2026/.test(banner), "a harvest row names eBay sold comps and the date — " + banner);
  ok(!/starter/i.test(banner), "a harvest banner does not say starter — " + banner);
  const freshPill = await page.locator("#freshPill").innerText();
  ok(freshPill === "Dec 23 comps", "a harvest row pills as Dec 23 comps — " + freshPill);
  ok(!/Old range/i.test(await page.locator("body").innerText()), "the fresh Price screen does not say Old range");
  ok(await page.locator("#liveBtn").innerText() === "Refresh price", "fresh comps mute the lookup button");
  ok(!/Already fresh/.test(await page.locator(".itemCard").innerText()), "fresh comps do not repeat a second already-fresh sentence");
  const receipt = await page.locator("#offerReceipt").textContent();
  ok(/eBay sold/.test(receipt) && /Dec 23, 2026/.test(receipt), "fresh receipt names the sold prices and the date — " + receipt);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: ART + "/desk-price-fresh.png", fullPage: false });
  await page.screenshot({ path: ART + "/desk-price-leupold-fresh.png", fullPage: false });
  await page.fill("#model", "VX-3HD");
  await page.waitForTimeout(200);
  ok(await page.locator("#searchVariant").innerText() === "Search", "typing a model makes the live check loud again");
  ok(errs.length === 0, "no errors on the fresh comps screen — " + (errs[0] || "none"));
  await page.close();
}

console.log("\n  Browning A5 stale pill");
{
  const { page, errs } = await open({ width: 1280, height: 800 });
  await page.fill("#q", "Browning A5");
  await page.waitForSelector("[data-pick]", { timeout: 5000 });
  await page.locator("[data-pick]").first().click();
  await page.click('[data-cond="good"]');
  await page.click('[data-comp="complete"]');
  const name = await page.locator("#pickedName").innerText();
  ok(/Browning A5/.test(name), "Browning A5 is the picked item — " + name);
  const pill = await page.locator("#freshPill").innerText();
  ok(pill === "Sep 19 · needs check", "Browning A5 pills Sep 19 · needs check — " + pill);
  ok(!/Old range/i.test(await page.locator("body").innerText()), "Browning A5 does not say Old range");
  const pillFit = await page.evaluate(() => {
    const el = document.querySelector("#freshPill");
    const nameEl = document.querySelector("#pickedName");
    if (!el || !nameEl) return { ok: false, why: "missing pill or name" };
    const r = el.getBoundingClientRect();
    const n = nameEl.getBoundingClientRect();
    return {
      ok: r.right <= window.innerWidth + 1 && r.left >= 0 && r.height <= 36 && n.right <= r.left + 1,
      why: Math.round(r.left) + "-" + Math.round(r.right) + " h" + Math.round(r.height) + " nameRight " + Math.round(n.right)
    };
  });
  ok(pillFit.ok, "Browning A5 pill stays on one line beside the name — " + pillFit.why);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: ART + "/desk-price-browning-a5.png", fullPage: false });
  ok(errs.length === 0, "no errors on the Browning A5 screen — " + (errs[0] || "none"));
  await page.close();
}

console.log("\n  firearm comps");
{
  const { page, errs } = await open({ width: 1280, height: 800 });
  await page.fill("#q", "Ruger 10/22");
  await page.waitForSelector("[data-pick]", { timeout: 5000 });
  await page.locator("[data-pick]").first().click();
  await page.click('[data-cond="good"]');
  await page.click('[data-comp="complete"]');
  const name = await page.locator("#pickedName").innerText();
  ok(/10\/22/.test(name), "Ruger 10/22 is the picked item — " + name);
  ok(await page.locator("#liveBtn").count() === 0, "a firearm does not offer the eBay comps button");
  const banner = await page.locator("#srcBanner").innerText();
  ok(/GunWatcher range/.test(banner) && /Sep 19, 2026/.test(banner) && /over 45d old/.test(banner),
     "the firearm banner names the GunWatcher range and the save date — " + banner);
  const gunPill = await page.locator("#freshPill").innerText();
  ok(gunPill === "Sep 19 · needs check", "an old gun row pills the save date and asks for a check — " + gunPill);
  ok(!/Old range/i.test(await page.locator("body").innerText()), "the firearm Price screen does not say Old range");
  ok(!/starter/i.test(banner), "the firearm banner does not say starter — " + banner);
  ok(!/Click below to pull real eBay sold prices/.test(banner),
     "the firearm banner does not tell the clerk to pull eBay sold prices — " + banner);
  const gunReceipt = await page.locator("#offerReceipt").textContent();
  ok(/Sep 19, 2026 GunWatcher range/.test(gunReceipt) && /\$215–\$300/.test(gunReceipt),
     "the firearm receipt names the GunWatcher date and range — " + gunReceipt);
  ok(/TrueGunValue/.test(banner) && /GunBroker/.test(banner) && /GunWatcher/.test(banner),
     "the firearm banner names TrueGunValue, GunBroker and GunWatcher — " + banner);
  const card = await page.locator(".itemCard").innerText();
  ok(!/buttons above/i.test(card), "the firearm card does not point at buttons that are above — " + card);
  ok(/TrueGunValue is the used sold average/.test(card), "the firearm card says TrueGunValue is the used sold average");
  ok(await page.locator('label[for="model"]').innerText() === "Caliber / Variant optional"
     || /Caliber \/ Variant/.test(await page.locator('label[for="model"]').innerText()),
     "a firearm labels the field Caliber / Variant");
  ok(await page.locator("#model").getAttribute("placeholder") === "e.g. 30-06 Gen 2, 12 ga, 9mm",
     "the firearm placeholder names gauges and calibers");
  ok(await page.locator("#trueGunValueBtn").count() === 1, "TrueGunValue is on the firearm card");
  ok(await page.locator("#gunBrokerBtn").count() === 1, "GunBroker is on the firearm card");
  ok(await page.locator("#gunWatcherBtn").count() === 1, "GunWatcher is on the firearm card");
  const tgv = page.locator("#trueGunValueBtn");
  const gb = page.locator("#gunBrokerBtn");
  const gw = page.locator("#gunWatcherBtn");
  const tgvTarget = await tgv.count() ? await tgv.getAttribute("target") : "";
  const gbTarget = await gb.count() ? await gb.getAttribute("target") : "";
  const gwTarget = await gw.count() ? await gw.getAttribute("target") : "";
  ok(tgvTarget === "_blank" && gbTarget === "_blank" && gwTarget === "_blank", "all three gun buttons open a new tab");
  const tgvRel = (await tgv.count() ? await tgv.getAttribute("rel") : "") || "";
  const gbRel = (await gb.count() ? await gb.getAttribute("rel") : "") || "";
  const gwRel = (await gw.count() ? await gw.getAttribute("rel") : "") || "";
  ok(/noopener/.test(tgvRel) && /noreferrer/.test(tgvRel), "TrueGunValue uses noopener noreferrer");
  ok(/noopener/.test(gbRel) && /noreferrer/.test(gbRel), "GunBroker uses noopener noreferrer");
  ok(/noopener/.test(gwRel) && /noreferrer/.test(gwRel), "GunWatcher uses noopener noreferrer");
  const tgvHref = (await tgv.count() ? await tgv.getAttribute("href") : "") || "";
  const gbHref = (await gb.count() ? await gb.getAttribute("href") : "") || "";
  const gwHref = (await gw.count() ? await gw.getAttribute("href") : "") || "";
  ok(/truegunvalue\.com\/rifle\//.test(tgvHref) && /price-historical-value/.test(tgvHref),
     "TrueGunValue href is a rifle price page — " + tgvHref);
  ok(/Ruger-10-22/i.test(tgvHref), "TrueGunValue href names the 10/22 with a hyphen — " + tgvHref);
  ok(!!tgvHref && !/10\/22/.test(tgvHref) && !/10%2F22/i.test(tgvHref),
     "TrueGunValue href has no slash in the model — " + tgvHref);
  ok(/gunbroker\.com/.test(gbHref) && /completed/i.test(gbHref), "GunBroker href is a completed-auction search — " + gbHref);
  ok(/Ruger/i.test(decodeURIComponent(gbHref)), "GunBroker href includes the item name — " + gbHref);
  ok(/gunwatcher\.com/.test(gwHref), "GunWatcher href is a GunWatcher search — " + gwHref);
  const tgvBox = await tgv.count() ? await tgv.boundingBox() : null;
  const gbBox = await gb.count() ? await gb.boundingBox() : null;
  const gwBox = await gw.count() ? await gw.boundingBox() : null;
  ok(tgvBox && gbBox && gwBox && Math.abs(tgvBox.y - gbBox.y) < 4 && Math.abs(gbBox.y - gwBox.y) < 4,
     "TrueGunValue, GunBroker and GunWatcher sit side by side");
  ok(tgvBox && gbBox && gwBox && tgvBox.x < gbBox.x && gbBox.x < gwBox.x,
     "TrueGunValue is the left-hand gun button");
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
      pageScroll: document.documentElement.scrollHeight - document.documentElement.clientHeight,
      side: document.documentElement.scrollWidth - document.documentElement.clientWidth
    };
  });
  ok(fit.missing.length === 0, "firearm Price controls sit in 1280×800 — " + (fit.missing.join(", ") || "all visible"));
  ok(fit.pageScroll <= 1, "firearm Price does not scroll the page — extra " + fit.pageScroll + "px");
  ok(fit.side <= 1, "firearm Price has no side-scroll — extra " + fit.side + "px");
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: ART + "/desk-price-ruger-1022.png", fullPage: false });
  await page.fill("#model", "Takedown");
  await page.waitForTimeout(200);
  const tgvHref2 = (await page.locator("#trueGunValueBtn").count() ? await page.locator("#trueGunValueBtn").getAttribute("href") : "") || "";
  const gbHref2 = (await page.locator("#gunBrokerBtn").count() ? await page.locator("#gunBrokerBtn").getAttribute("href") : "") || "";
  const gwHref2 = (await page.locator("#gunWatcherBtn").count() ? await page.locator("#gunWatcherBtn").getAttribute("href") : "") || "";
  ok(/Takedown/i.test(tgvHref2), "typing a model updates the TrueGunValue search — " + tgvHref2);
  ok(/Ruger-10-22-Takedown/i.test(tgvHref2), "TrueGunValue Takedown stays a hyphenated rifle path — " + tgvHref2);
  ok(/Takedown/i.test(decodeURIComponent(gbHref2)), "typing a model updates the GunBroker search — " + gbHref2);
  ok(/Takedown/i.test(decodeURIComponent(gwHref2.replace(/\+/g, " "))), "typing a model updates the GunWatcher search — " + gwHref2);
  ok(errs.length === 0, "no errors on the firearm screen — " + (errs[0] || "none"));
  await page.close();
}

console.log("\n  fresh DeWalt harvest row");
{
  const { page, errs } = await open({ width: 1280, height: 800 });
  await page.fill("#q", "DeWalt DWE4011");
  await page.waitForSelector("[data-pick]", { timeout: 5000 });
  await page.locator("[data-pick]").first().click();
  await page.click('[data-cond="good"]');
  await page.click('[data-comp="complete"]');
  const banner = await page.locator("#srcBanner").innerText();
  ok(/eBay sold comps/.test(banner) && /Dec 23, 2026/.test(banner),
     "a Dec 23 DeWalt row names eBay sold comps and the date — " + banner);
  const receipt = await page.locator("#offerReceipt").textContent();
  ok(/Dec 23, 2026 eBay sold comps/.test(receipt), "the DeWalt receipt names the harvest date — " + receipt);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: ART + "/desk-price-dewalt-fresh.png", fullPage: false });
  ok(errs.length === 0, "no errors on the DeWalt screen — " + (errs[0] || "none"));
  await page.close();
}

console.log("\n  other eBay-blind items");
{
  const { page, errs } = await open({ width: 1280, height: 800 });
  await page.fill("#q", "Television");
  await page.waitForSelector("[data-pick]", { timeout: 5000 });
  await page.locator("[data-pick]").first().click();
  const banner = await page.locator("#srcBanner").innerText();
  ok(!/Click below to pull real eBay sold prices/.test(banner),
     "a TV banner does not tell the clerk to pull eBay sold prices — " + banner);
  ok(await page.locator("#liveBtn").count() === 0, "a TV does not offer the eBay comps button");
  ok(await page.locator("#gunBrokerBtn").count() === 0, "a TV does not offer GunBroker");
  ok(await page.locator("#trueGunValueBtn").count() === 0, "a TV does not offer TrueGunValue");
  const card = await page.locator(".itemCard").innerText();
  ok(/Custom Resale/.test(banner + card), "a TV tells the clerk to type the resale");
  ok(errs.length === 0, "no errors on the TV screen — " + (errs[0] || "none"));
  await page.close();
}

console.log("\n  phone firearm comps");
{
  const { page, errs } = await open({ width: 390, height: 844 });
  await page.fill("#q", "Ruger 10/22");
  await page.waitForSelector("[data-pick]", { timeout: 5000 });
  await page.locator("[data-pick]").first().click();
  await page.click('[data-cond="good"]');
  await page.click('[data-comp="complete"]');
  ok(await page.locator("#trueGunValueBtn").count() === 1, "phone firearm card has TrueGunValue");
  ok(await page.locator("#gunBrokerBtn").count() === 1, "phone firearm card has GunBroker");
  ok(await page.locator("#gunWatcherBtn").count() === 1, "phone firearm card has GunWatcher");
  const phoneFit = await page.evaluate(() => ({
    side: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    tgv: !!document.querySelector("#trueGunValueBtn"),
    overflow: [...document.querySelectorAll(".gunPair .btn")].some((el) => {
      const r = el.getBoundingClientRect();
      return r.right > document.documentElement.clientWidth + 1 || r.left < -1;
    })
  }));
  ok(phoneFit.side <= 1, "phone firearm Price has no side-scroll — extra " + phoneFit.side + "px");
  ok(!phoneFit.overflow, "phone gun buttons stay inside 390px");
  await page.waitForSelector("#searchVariant:enabled");
  await page.locator("#trueGunValueBtn").scrollIntoViewIfNeeded();
  await page.screenshot({ path: ART + "/phone-price-ruger-1022.png", fullPage: false });
  ok(errs.length === 0, "no errors on the phone firearm screen — " + (errs[0] || "none"));
  await page.close();
}

console.log("\n  phone price screen");
{
  const { page, errs } = await open({ width: 390, height: 844 });
  await page.fill("#q","RRA");
  await page.locator("[data-pick]").first().click({timeout:3000});
  ok(await page.inputValue("#makerName")==="Rock River Arms" && await page.locator('[data-type="0"]').isDisabled(),"maker alone requires a model");
  await page.fill("#makerModel","Example");
  await page.click('[data-type="0"]');
  await page.waitForSelector("#searchVariant:enabled",{timeout:6000});
  ok(await page.locator("#suggested").count()===0 && await page.locator("#logDeal").count()===0, "no unverified offer on failed lookup");
  ok(await page.locator("#freshPill").isHidden(),"no category estimate badge without pricing");
  await page.click("#editMaker",{timeout:3000});
  ok(await page.inputValue("#makerModel")==="Example","edit restores the failed model");
  await page.click("#clearItem");
  await page.fill("#q", "KitchenAid");
  await page.waitForSelector("[data-pick]");
  await page.locator("[data-pick]").first().click();
  await page.click('[data-cond="good"]');
  await page.click('[data-comp="complete"]');
  ok(await page.locator("#suggested").count() === 1, "phone shows the offer");
  ok(await page.locator(".dock").isVisible(), "phone uses the bottom bar");
  ok(await page.locator("#suggested").innerText() !== "", "phone keeps the suggested offer on screen");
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
  const size = page.viewportSize();
  for (const viewport of [size,{width:390,height:844}]) {
    await page.setViewportSize(viewport);
    for (const metal of ["silver","gold"]) {
      const tab=page.locator("[data-metal="+metal+"]");
      await tab.click();
      const readable=(button,selector)=>button.evaluate((b,s)=>{
        const value=b.querySelector(s);
        return b.getAttribute("aria-pressed")==="true" && !!value.innerText.trim() &&
          getComputedStyle(value).color==="rgb(255, 253, 246)" &&
          getComputedStyle(b).backgroundColor==="rgb(32, 70, 50)" && value.offsetHeight>0;
      },selector);
      ok(await readable(tab,".spotNums"),metal+" selected spot contrast "+viewport.width);
      for (const tile of await page.locator("[data-karat]").all()) {
        await tile.click();
        ok(await readable(tile,".meltG") && /\/g buy/.test(await tile.innerText()),"selected "+await tile.getAttribute("data-karat")+" value "+viewport.width);
      }
    }
  }
  await page.setViewportSize(size);
  await page.click('[data-karat="14K"]');
  await page.evaluate(()=>document.querySelector(".goldWrap").scrollIntoView());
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

console.log("\n  live TrueGunValue on a Browning A5");
{
  const { createServer } = await import("node:http");
  const requests = [];
  const stub = createServer((req, res) => {
    const u = new URL(req.url, "http://127.0.0.1");
    const cors = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "content-type,x-pawn-token",
      "access-control-allow-methods": "GET,POST,OPTIONS"
    };
    if (req.method === "OPTIONS") { res.writeHead(204, cors); res.end(); return; }
    const send = (code, obj) => {
      res.writeHead(code, { "content-type": "application/json", ...cors });
      res.end(JSON.stringify(obj));
    };
    if (u.pathname === "/limits") return send(200, { ok: true, gunComps: true, gunSource: "firecrawl", ebay: { sold: true } });
    if (u.pathname === "/ebay") {
      requests.push("ebay");
      return send(200,{ok:true,basis:"sold",comps:[90,100,110,120].map(price=>({price,title:"Kobalt SM1816LW miter saw"}))});
    }
    if (u.pathname === "/gun-comps") {
      requests.push(u.searchParams.get("refresh") || "normal");
      const variant = String(u.searchParams.get("variant") || "");
      const twelve = /12/.test(variant);
      return send(200, {
        ok: true, source: "truegunvalue", via: "firecrawl",
        url: "https://truegunvalue.com/shotgun/Browning-A5/price-historical-value",
        usedAvg: 1081.98, soldCount: 2389, suggested: twelve ? 1115 : 1081.98,
        filterMatched: twelve ? 5 : 0, filteredMedian: twelve ? 1115 : 0,
        filteredRange: twelve ? { lo: 705, hi: 1625 } : null,
        variant, variantNorm: twelve ? "12 gauge" : "",
        recentSales: [
          { title: "12 GAUGE Used Browning 12g A5 magnum", price: 1115, condition: "Used", soldDate: "12/24/2026", caliber: "12 GAUGE" },
          { title: "12 GAUGE Browning Light Twelve A5", price: 1425, marketplace: "Example Auctions", condition: "Used", soldDate: "12/24/2026", caliber: "12 GAUGE" }
        ]
      });
    }
    send(404, { ok: false });
  });
  await new Promise((r) => stub.listen(0, "127.0.0.1", r));
  const port = stub.address().port;
  const { page, errs } = await open({ width: 1280, height: 800 });
  await page.evaluate((p) => {
    localStorage.setItem("pawndesk_server", "http://127.0.0.1:" + p);
    localStorage.setItem("pawndesk_token", "t");
  }, port);
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector("#q");
  await page.fill("#q", "Browning A5");
  await page.waitForSelector("[data-pick]", { timeout: 5000 });
  await page.locator("[data-pick]").first().click();
  await page.waitForFunction(() => /Live TrueGunValue/.test((document.getElementById("freshPill") || {}).textContent || ""), { timeout: 8000 });
  const pill = await page.locator("#freshPill").innerText();
  ok(pill === "Live TrueGunValue", "Browning A5 pills Live TrueGunValue — " + pill);
  ok(!/Old range/i.test(pill), "the live firearm pill is never Old range");
  const banner = await page.locator("#srcBanner").innerText();
  ok(/Live TrueGunValue/.test(banner) && /\$1,081.98 used avg/.test(banner) && /2,389 sold/.test(banner),
     "the live banner names TrueGunValue, the used avg and the sold count — " + banner);
  const receipt = await page.locator("#offerReceipt").textContent();
  ok(/Live TrueGunValue/.test(receipt), "the offer receipt names Live TrueGunValue — " + receipt);
  await page.click('[data-tab="setup"]');
  await page.click("#itemRules summary",{timeout:3000});
  ok(/Minimum margin/.test(await page.innerText("#itemRules")) && /Charge limits/.test(await page.innerText("#itemRules")), "Setup holds item pricing rules");
  await page.click('[data-tab="price"]');
  await page.click("#terms summary");
  ok(/Day 30/.test(await page.innerText("#terms")) && await page.isHidden("#comparables ul"), "terms expand independently");
  await page.click("#comparables summary");
  const math = await page.locator("#comparables").innerText();
  ok(math.includes("Reported by TrueGunValue") && math.includes("Sold on Example Auctions"), "reporting source is distinct from sale venue");
  ok(/12 GAUGE Used Browning/.test(math) && /\$1,115/.test(math), "recent sold comps sit in the details — " + math.slice(0, 180));
  ok(await page.innerText("#offerCard .anticipated strong") === "$1,082", "anticipated resale rounds the live estimate");
  const before = requests.length;
  await page.fill("#model", "30");
  await page.waitForTimeout(900);
  await page.keyboard.type("-06");
  await page.waitForTimeout(900);
  ok(await page.inputValue("#model") === "30-06", "typing continues after a pause");
  ok(requests.length === before, "pausing while typing sends no request");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.type("1");
  ok(await page.inputValue("#model") === "30-016", "mid-string edits keep the caret");
  ok(await page.locator("#srcBanner").isHidden(), "pending variant hides previous pricing");
  await page.keyboard.press("Enter");
  await page.waitForSelector("#srcBanner.variantAlert");
  ok(/Overall model average/.test(await page.innerText("#srcBanner")), "Enter warns on insufficient matches");
  ok((await page.innerText("#offerCard .anticipated")).includes("Overall model average"), "resale labels the fallback");
  await page.click("#clearVariant");
  await page.waitForSelector("#searchVariant:enabled");
  ok(await page.inputValue("#model") === "", "clear resets variant");
  await page.fill("#model", "12 ga");
  await page.click("#searchVariant");
  await page.waitForTimeout(800);
  await page.waitForFunction(() => /12 GAUGE/.test((document.getElementById("srcBanner") || {}).innerText || ""), { timeout: 8000 });
  const filtered = await page.locator("#srcBanner").innerText();
  ok(/12 GAUGE/.test(filtered) && /recent sales/.test(filtered), "typing 12 ga filters the live banner — " + filtered);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: ART + "/desk-price-browning-a5-live.png", fullPage: false });
  ok(errs.length === 0, "no errors on the live Browning A5 screen — " + (errs[0] || "none"));
  await page.close();

  const phone = await open({ width: 390, height: 844 });
  await phone.page.evaluate((p) => {
    localStorage.setItem("pawndesk_server", "http://127.0.0.1:" + p);
    localStorage.setItem("pawndesk_token", "t");
  }, port);
  await phone.page.reload({ waitUntil: "networkidle" });
  await phone.page.waitForSelector("#q");
  await phone.page.fill("#q", "Browning A5");
  await phone.page.waitForSelector("[data-pick]", { timeout: 5000 });
  await phone.page.locator("[data-pick]").first().click();
  await phone.page.waitForFunction(() => /Live TrueGunValue/.test((document.getElementById("freshPill") || {}).textContent || ""), { timeout: 8000 });
  ok(/Caliber \/ Variant/.test(await phone.page.locator('label[for="model"]').innerText()),
     "phone firearm card labels Caliber / Variant");
  ok((await phone.page.locator("#freshPill").innerText()) === "Live TrueGunValue", "phone pills Live TrueGunValue");
  await phone.page.screenshot({ path: ART + "/phone-price-browning-a5-live.png", fullPage: false });
  ok(phone.errs.length === 0, "no errors on the phone live Browning A5 screen — " + (phone.errs[0] || "none"));
  ok(await phone.page.innerText("#offerCard .anticipated strong") === "$1,082", "phone shows anticipated resale");
  await phone.page.click("#refreshGun");
  await phone.page.waitForSelector("#searchVariant:enabled");
  ok(requests.at(-1)==="1", "Refresh bypasses the saved result");
  await phone.page.click("#clearItem");
  await phone.page.fill("#q","Kobalt chop saw");
  await phone.page.locator("[data-pick]").first().click({timeout:5000});
  await phone.page.fill("#model","SM1816LW");
  await phone.page.press("#model","Enter");
  await phone.page.waitForSelector("[data-variant]",{timeout:5000});
  ok((await phone.page.innerText(".itemCard")).includes("4 matching sales"), "Enter submits exact eBay model");
  await phone.page.click("#comparables summary");
  ok((await phone.page.innerText("#comparables")).includes("Sold on eBay"), "eBay sales name the marketplace");
  const count = requests.length;
  await phone.page.click("[data-variant]");
  await phone.page.waitForSelector("#searchVariant:enabled");
  ok(requests.length>count,"quick selection starts another lookup");
  ok(await phone.page.evaluate(()=>document.documentElement.scrollWidth<=390),"controls fit a phone");
  await phone.page.click("#clearItem");
  await phone.page.fill("#q","Primary Arms ar 15");
  await phone.page.locator("[data-pick]").first().click();
  ok(await phone.page.inputValue("#makerName")==="Primary Arms" && (await phone.page.innerText("#makerHelp")).includes("optic"),"ambiguous platform query prompts for item identification");
  await phone.page.click("#clearItem");
  await phone.page.fill("#q","AR-15");
  await phone.page.locator("[data-pick]").first().click();
  await phone.page.selectOption("#arDirectory",{label:"Palmetto State Armory"},{timeout:3000});
  ok(await phone.page.inputValue("#makerName")==="Palmetto State Armory" && await phone.page.locator("#arDirectory option").count()>60,"AR directory selects a maker on mobile");
  await phone.page.click("#clearItem");
  await phone.page.fill("#q","Primary Arms");
  await phone.page.locator("[data-pick]").first().click();
  await phone.page.fill("#makerModel","Example optic");
  await phone.page.click('[data-type="3"]');
  await phone.page.waitForSelector("#searchVariant:enabled",{timeout:5000});
  ok(await phone.page.locator("#liveBtn").count()===1 && await phone.page.locator("#refreshGun").count()===0,"optics use the eBay lookup");
  await phone.page.close();
  stub.close();
}

await browser.close();
console.log(fails ? `\n  ${fails} FAILED\n` : "\n  all passed\n");
process.exit(fails ? 1 : 0);
