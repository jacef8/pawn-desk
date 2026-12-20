#!/usr/bin/env node
/* Money rules that are easy to break and expensive to get wrong.
 *
 *   python3 -m http.server 8099 &
 *   node tools/check-pricing.mjs
 *
 * WHOSE NUMBER IS IT. A resale value the counter typed is what THIS one is
 * worth - they have the thing in their hands and the scratches are already
 * in the figure. A resale value off the price list describes a typical good
 * one. Multiply the first by the condition adjustment and the wear is priced
 * twice: type $300 for a rough TV and the desk quietly lends against $135.
 * The second must still be adjusted, or condition stops meaning anything.
 * Both directions are checked here because a fix for either one alone looks
 * right and is wrong.
 */
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import {execSync} from "node:child_process";

const req = createRequire(import.meta.url);
let chromium = null;
const tries = [process.env.PW_MODULE, "playwright"];
try { tries.push(execSync("npm root -g", {encoding:"utf8"}).trim() + "/playwright"); } catch (e) {}
for (const m of tries.filter(Boolean)) { try { ({chromium} = req(m)); break; } catch (e) {} }
if (!chromium) { console.error("playwright not found - set PW_MODULE."); process.exit(2); }

const BASE = process.env.PD_BASE || "http://127.0.0.1:8099";
const EXE  = process.env.PW_CHROME || "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome";
let fails = 0;
const ok = (c, m) => { console.log((c ? "  ok    " : "  FAIL  ") + m); if (!c) fails++; };

/* THE CLOCK IS PINNED, 20 DEC. These assertions drive a Sega Saturn whose
   price row is dated 29 Sep. Once a row is old enough the desk asks what the
   thing is worth instead of trusting it, which is right, and it left this
   suite red on the calendar alone: same code, green on 5 Nov, red on 20 Dec.
   The weekly harvest will not push past a red suite, so it has to be a test
   of the code and not of the date. */
const pinClock = (p) => p.clock.setFixedTime(new Date("2026-11-05T15:00:00Z"));
const browser = await chromium.launch({executablePath: EXE});
const page = await browser.newPage({viewport:{width:1400,height:900}}); await pinClock(page);
const errs = [];
page.on("pageerror", e => errs.push(String(e)));
await page.goto(BASE + "/index.html", {waitUntil:"networkidle"});

const r = await page.evaluate(() => {
  const c = CATALOG.find(x => x.items.some(i => i.id === "e1"));
  st.mode = "item"; st.catId = c.id; st.itemId = "e1"; st.picked = true;

  const at = (cond) => { st.cond = cond; const x = calcItem();
    return {resale: Math.round(x.resale), hand: x.handSet, target: x.target}; };

  /* typed by hand */
  st.market = {kind:"hand", key: mkKey(), mid: 300};
  const handGood = at("good"), handRough = at("rough"), handNew = at("new");

  /* off the list - same shape of object, different provenance */
  st.market = {kind:"list", key: mkKey(), mid: 300, lo:280, hi:320, name:"x", conf:"h",
               date: todayStr(), src:"https://www.ebay.com", note:"", stale:false};
  const listGood = at("good"), listRough = at("rough");

  st.market = null; st.cond = "good";
  return {handGood, handRough, handNew, listGood, listRough};
});

console.log("\n  a resale value the counter typed");
ok(r.handGood.hand === true, "is flagged as hand-set");
ok(r.handGood.resale === 300, "reads $300 in good — got $" + r.handGood.resale);
ok(r.handRough.resale === 300, "STILL $300 in rough — the wear is already in it (got $" + r.handRough.resale + ")");
ok(r.handNew.resale === 300, "still $300 at new in box — got $" + r.handNew.resale);
ok(r.handRough.target === r.handGood.target, "so the loan does not move with condition either");

console.log("\n  a resale value off the price list");
ok(r.listGood.hand === false, "is not flagged as hand-set");
ok(r.listGood.resale === 300, "reads $300 in good — got $" + r.listGood.resale);
ok(r.listRough.resale < r.listGood.resale,
   "and DOES drop in rough — $" + r.listGood.resale + " to $" + r.listRough.resale
   + " (a list price describes a typical good one)");

console.log("\n  the TV is not named for one size band");
{
  const tv = await page.evaluate(() => {
    const c = CATALOG.find(x => x.items.some(i => i.id === "e1"));
    const g = (SPEC_CHOICES["e1"] || []).find(z => /screen/i.test(z.label));
    return {name: c.items.find(i => i.id === "e1").name, sizes: g ? g.options.map(o => o.t) : []};
  });
  ok(!/50\s*to\s*65/i.test(tv.name), 'the name does not claim a size — "' + tv.name + '"');
  ok(/tv/i.test(tv.name), "and still says TV, so it is still searchable");
  ok(tv.sizes.length >= 4, "the picker offers every band — " + tv.sizes.join(" / "));
}

/* THE METER. Its whole job is to tell a number resting on real sales apart
   from one resting on what sellers hope for. If those two ever render the
   same, it is worse than not being there - it dresses a guess up as
   evidence. So the asking-heavy case is checked for the warning tone AND
   the words, not just for drawing something. */
console.log("\n  the meter behind the number");
{
  const w = await page.evaluate(() => {
    const c = CATALOG.find(x => x.items.some(i => i.id === "t1"));
    st.mode = "item"; st.catId = c.id; st.itemId = "t1"; st.picked = true; st.page = "offer";
    const grab = () => { render(); const el = document.querySelector(".wCard");
      if (!el) return null;
      const fill = el.querySelector(".wBar i");
      return {text: el.innerText.replace(/\s+/g, " "),
              tone: fill ? fill.className : "", width: fill ? fill.style.width : ""}; };
    const out = {};
    st.market = null; out.none = grab();
    st.market = {kind:"found", key:mkKey(), n:12, med:110, lo:95, hi:130, sold:9,
                 mostlyAsks:false, conf:"h", mid:110, from:"eBay 9 \u00b7 Shopping 3"};
    out.sold = grab();
    st.market = {kind:"found", key:mkKey(), n:10, med:140, lo:120, hi:160, sold:1,
                 mostlyAsks:true, conf:"l", mid:140, from:"Shopping 7 \u00b7 eBay 3"};
    out.asks = grab();
    st.market = {kind:"hand", key:mkKey(), mid:150}; out.hand = grab();
    st.market = null; return out;
  });

  ok(w.none && /not checked/i.test(w.none.text), "an unchecked item says so — " + (w.none && w.none.text.slice(0, 44)));
  ok(w.none && w.none.tone.includes("none"), "and its bar is drawn empty, not full");

  /* The headline used to be "12 listings / 9 sold - 3 asking", and the card
     then said "mostly asking prices" or its opposite underneath, and named
     the sites, and named the source, and gave the reason - five wordings of
     one fact. The counter asked for it tighter, so the headline is the
     verdict and each thing is said once. The counts are still there; they
     are no longer the first thing, because "12 listings" does not tell you
     whether anybody paid. */
  ok(w.sold && /9 real sales/.test(w.sold.text),
     "the headline is the verdict, with its count — " + (w.sold && w.sold.text.slice(0, 40)));
  /* "somebody paid these" became "N real sales" beside the word Measured.
     The rule is that a measured row makes plain these are sales somebody
     completed, not hopes; the words moved, the rule did not. */
  ok(w.sold && /\bMeasured/.test(w.sold.text) && /real sales/i.test(w.sold.text),
     "  and says plainly that they are real sales");
  ok(w.sold && /eBay 9/.test(w.sold.text), "names where they came from");
  ok(w.sold && !w.sold.tone.includes("warn"), "mostly-sold is NOT flagged");
  ok(w.sold && parseInt(w.sold.width) === 75, "the bar is the sold share — 9 of 12 = 75%, got " + (w.sold && w.sold.width));

  ok(w.asks && w.asks.tone.includes("warn"), "mostly-asking IS flagged");
  /* The headline was "N listings" and is "Part measured" now - one of the
     three words the card uses in that slot everywhere. The rule was never
     the word: a mixed row must show how many actually SOLD against how many
     were only asking, so the counter can see the figure is half hope. Both
     counts are still there, on the right where the counts live. */
  ok(w.asks && /Part measured/i.test(w.asks.text)
     && /1 sold/.test(w.asks.text) && /asking/i.test(w.asks.text),
     "a mixed row still counts the sold against the asking — " + (w.asks && w.asks.text.slice(0, 40)));
  ok(w.asks && /hoping for/i.test(w.asks.text), "and says what they are, in words, not just colour");
  ok(w.asks && /ceiling/i.test(w.asks.text), "and says what to do about it");
  ok(w.asks && parseInt(w.asks.width) === 10, "its bar is 1 of 10 = 10%, got " + (w.asks && w.asks.width));

  ok(w.hand && /your own figure/i.test(w.hand.text), "a typed number is named as yours");
  /* Was matching "condition does not adjust it again" - the phrase the
     counter circled, because "taken as this one sits" told nobody that the
     wear is already inside the figure they typed. The rule is that the card
     must say condition will not move it AND why; the words moved. */
  ok(w.hand && /will not change it/i.test(w.hand.text)
     && /already in your number/i.test(w.hand.text),
     "and says condition will not touch it, and why");
}

/* The strip beside the number. "12 sold" is a claim; the pictures are the
   evidence, and they only help if they are BESIDE the price at the moment
   the counter is deciding - not back on the step that set it. */
console.log("\n  the comps the number was built from");
{
  const t = await page.evaluate(() => {
    const now = Date.now();
    const mk = (i, price, basis, img) => ({id:"t"+i, ts:now-i*864e5, q:"dewalt dcd777",
      words:["dewalt","dcd777"], price, what:"DeWalt DCD777 drill "+i, where:"eBay", basis,
      img: img===undefined ? "https://i.ebayimg.com/images/g/a"+i+"/s-l225.jpg" : img,
      url:"https://www.ebay.com/itm/1000"+i});
    const set = (rows) => localStorage.setItem("pawndesk_comps", JSON.stringify(rows));
    const c = CATALOG.find(x => x.items.some(i => i.id === "t1"));
    st.mode="item"; st.catId=c.id; st.itemId="t1"; st.picked=true; st.page="offer";
    st.brandTyped="DeWalt"; st.model="DCD777";
    st.market = {kind:"found", key:mkKey(), n:6, med:60, lo:45, hi:80, sold:4, conf:"h", mid:60};
    const grab = () => { render();
      const cells=[...document.querySelectorAll(".thumb")];
      return {n:cells.length, sold:cells.filter(c=>c.classList.contains("sold")).length,
        prices:cells.map(c=>c.querySelector(".tPrice").textContent.trim()),
        links:cells.filter(c=>c.tagName==="A").length,
        hasOnError:/onerror=/.test(document.body.innerHTML)}; };
    const out = {};
    set([mk(1,45,"sold"),mk(2,60,"sold"),mk(3,80,"asking"),mk(4,55,"sold"),mk(5,70,"asking")]);
    st.market.key = mkKey(); out.mixed = grab();
    set([mk(1,45,"sold"),mk(2,60,"sold")]);
    st.market.key = mkKey(); out.two = grab();
    set([mk(1,45,"sold",""),mk(2,60,"sold",""),mk(3,80,"sold","")]);
    st.market.key = mkKey(); out.noPics = grab();
    localStorage.removeItem("pawndesk_comps");
    return out;
  });
  ok(t.mixed.n === 5, "five comps with pictures make five cells, got " + t.mixed.n);
  ok(t.mixed.sold === 3, "  the sold ones are marked, got " + t.mixed.sold);
  ok(/^\$45/.test(t.mixed.prices[0]) && /^\$55/.test(t.mixed.prices[1]) && /^\$60/.test(t.mixed.prices[2]),
     "  sales come first, cheapest first: " + t.mixed.prices.join(" "));
  ok(/^\$70/.test(t.mixed.prices[3]) && /^\$80/.test(t.mixed.prices[4]),
     "  then the asks, also cheapest first: " + t.mixed.prices.join(" "));
  ok(t.mixed.prices[0].includes("\u00b7"), "  a sale carries its date");
  ok(!t.mixed.prices[4].includes("\u00b7"), "  an ask has no date to carry");
  ok(t.mixed.links === 5, "  every cell opens its listing, got " + t.mixed.links);
  ok(t.mixed.hasOnError, "  a picture that will not load takes its cell with it");
  ok(t.two.n === 0, "under three pictures there is no strip - two is not evidence");
  ok(t.noPics.n === 0, "comps with no pictures draw no strip");
}

/* What a missing piece costs, per category. A flat 30% was a guess, and
   where it has been measured it is wrong by a factor of three - which on an
   Xbox is the difference between lending $180 and lending $300. */
console.log("\n  what a missing piece costs");
{
  const c = await page.evaluate(() => {
    const out = {};
    const run = (catId, itemId) => {
      const cat = CATALOG.find(x => x.id === catId);
      st.mode="item"; st.catId=catId; st.itemId=itemId; st.picked=true;
      st.market=null; st.cond="good"; st.condSet=true; st.completeSet = true; st.overrides={}; st.specSel={};
      st.complete = true;  const whole = calcItem().resale;
      st.complete = false; const part  = calcItem().resale;
      st.complete = true;
      return {whole, part, ratio: whole ? part/whole : null, label: cat.complete.label||""};
    };
    out.elec  = run("elec", "e5");
    /* t4, the pancake compressor, not t1. The DRILL's specs already ask what
       came with it, so the aisle's completeness question no longer applies
       to it — this assertion used to run on t1 and was therefore asserting
       the double-count as correct behaviour. It is checked the right way
       round in "missing pieces are priced once" below. */
    out.tools = run("tools", "t4");
    out.drill = run("tools", "t1");
    return out;
  });
  ok(Math.abs(c.elec.ratio - 0.9) < 0.005,
     "electronics docks 10% for a missing piece (measured), got " + c.elec.ratio.toFixed(3));
  ok(Math.abs(c.tools.ratio - 0.7) < 0.005,
     "a category with no measurement still docks 30%, got " + c.tools.ratio.toFixed(3));
  ok(Math.abs(c.drill.ratio - 1) < 0.005,
     "  but not an item whose own specs already ask, got " + c.drill.ratio.toFixed(3));
  ok(c.elec.part > c.tools.ratio * c.elec.whole,
     "  so an incomplete console is worth more than the old flat rate said");
}

/* The meter has to exist on the devices that get carried. It was drawn
   inside the rail, the rail needs 1080px, so a phone and a tablet held
   upright had no meter at all - and those are the two that go to a yard
   sale, where a thin number and a solid one look identical. */
console.log("\n  the meter reaches every screen");
{
  for (const [label, w, h] of [["desk", 1440, 1000], ["tablet upright", 768, 1024], ["tablet sideways", 1024, 768]]) {
    const pg = await browser.newPage({viewport:{width:w, height:h}}); await pinClock(pg);
    await pg.goto(BASE + "/index.html", {waitUntil:"networkidle"});
    const n = await pg.evaluate(() => {
      const c = CATALOG.find(x => x.items.some(i => i.id === "t1"));
      st.mode="item"; st.catId=c.id; st.itemId="t1"; st.picked=true; st.condSet=true; st.completeSet = true;
      st.market={kind:"found", key:mkKey(), n:12, med:110, lo:95, hi:130, sold:9, conf:"h", mid:110};
      render();
      return document.querySelectorAll(".wCard").length;
    });
    ok(n >= 1, label + " (" + w + "px) shows the meter, got " + n);
    await pg.close();
  }
  const ph = await browser.newPage({viewport:{width:390, height:844}}); await pinClock(ph);
  await ph.goto(BASE + "/phone.html", {waitUntil:"networkidle"});
  const n = await ph.evaluate(() => {
    const c = CATALOG.find(x => x.items.some(i => i.id === "t1"));
    st.mode="item"; st.catId=c.id; st.itemId="t1"; st.picked=true; st.condSet=true; st.completeSet = true;
    st.market={kind:"found", key:mkKey(), n:12, med:110, lo:95, hi:130, sold:9, conf:"h", mid:110};
    render();
    /* The meter moved when the wallet design went in: on the phone it
       is the bar inside the evidence row rather than its own card. It
       is the same measurement, so this counts either shape - what must
       never happen is neither. */
    return document.querySelectorAll(".wCard, .wRow .wBar").length;
  });
  ok(n >= 1, "phone shows the meter, got " + n);
  await ph.close();
}

/* "1 of 4" beside a panel reading ALL ANSWERED read as a contradiction,
   and fairly: one is where you are LOOKING, the other is what is DONE. */
console.log("\n  the pager and the panel agree");
{
  const pg = await browser.newPage({viewport:{width:900, height:1200}}); await pinClock(pg);
  await pg.goto(BASE + "/index.html", {waitUntil:"networkidle"});
  const r = await pg.evaluate(() => {
    const go = (done) => {
      const c = CATALOG.find(x => x.items.some(i => i.id === "t1"));
      st.mode="item"; st.catId=c.id; st.itemId="t1"; st.picked=true; st.flow="pages"; st.page="what";
      st.condSet = done;
      st.market = done ? {kind:"found", key:mkKey(), n:12, med:220, lo:190, hi:260, sold:9, conf:"h", mid:220} : null;
      render();
      const tabs = [...document.querySelectorAll(".pageTabs button")];
      return {where: (document.querySelector(".pageWhere")||{}).textContent || "",
              ticked: tabs.filter(b => b.classList.contains("done")).length,
              total: tabs.length,
              skip: !!document.querySelector(".pageSkip")};
    };
    return {open: go(false), done: go(true)};
  });
  ok(/^page 1 of/.test(r.open.where), "unanswered reads as a position, not progress: " + r.open.where);
  ok(/all answered/.test(r.done.where), "answered says so beside the page number: " + r.done.where);
  ok(r.done.ticked === r.done.total, "every page is ticked when every page is answered, got " + r.done.ticked + "/" + r.done.total);
  ok(r.open.ticked < r.open.total, "not every page is ticked before they are answered, got " + r.open.ticked + "/" + r.open.total);
  ok(!r.done.skip, "an answered page offers no Skip - there is nothing to leave unanswered");
  await pg.close();
}

/* The brand page was asking things it had already been told.
   Typing "DeWalt" and being answered "DeWalt - top tier here" settles the
   tier; three buttons underneath ask it again. The coaching paragraph is
   true and worth reading once, not on every item for ever. And Model and
   Details are notes for the ticket when the pickers set the price. */
console.log("\n  the brand page stops repeating itself");
{
  const pg = await browser.newPage({viewport:{width:900, height:1400}}); await pinClock(pg);
  await pg.goto(BASE + "/index.html", {waitUntil:"networkidle"});
  const r = await pg.evaluate(() => {
    const c = CATALOG.find(x => x.items.some(i => i.id === "t1"));
    const go = (brand, model, detail) => {
      st.mode="item"; st.catId=c.id; st.itemId="t1"; st.picked=true; st.flow="pages"; st.page="what";
      st.brandTyped=brand; st.model=model||""; st.detail=detail||"";
      st.openDriver=st.openTier=st.openNotes=false;
      render();
      const card=document.getElementById("s3");
      const tier=document.getElementById("tierFold"), notes=document.getElementById("notesFold");
      const shut=Math.round(card.getBoundingClientRect().height);
      /* read the fold state BEFORE prising them open to measure the other
         height, or every one of them reports open */
      const notesOpen = notes ? notes.open : null;
      const summary = notes ? notes.querySelector("summary").textContent.trim() : "";
      [...card.querySelectorAll("details.fold")].forEach(d=>d.open=true);
      const open=Math.round(card.getBoundingClientRect().height);
      return {shut, open, tierFolded:!!tier, pills:!!card.querySelector("[data-brand]"), notesOpen, summary};
    };
    return {known: go("DeWalt"), unknown: go("Zibblewhack"), typed: go("DeWalt","2904","18V hammer")};
  });
  ok(r.known.shut < r.known.open * 0.7,
     "a known brand halves the card — " + r.known.shut + "px shut against " + r.known.open + "px open");
  ok(r.known.tierFolded && r.known.pills,
     "  the tier is folded away, not thrown away — it is still there to change");
  ok(!r.unknown.tierFolded && r.unknown.pills,
     "a brand the book does not know still asks the tier outright");
  ok(r.typed.notesOpen === true && /2904/.test(r.typed.summary),
     "a model that was typed stays open and shows in the summary — " + r.typed.summary);
  ok(r.known.notesOpen === false,
     "  and folds away when there is nothing in it");
  await pg.close();
}

/* YOU NEVER LEND MORE THAN YOU WOULD PAY TO OWN IT.
   The floor - the dollars the shop wants to clear on a deal - was applied
   to the buy price and not to the loan, so the two drifted apart at the
   bottom of the book: a $32 air rifle read "pay $7" and "lend $14" side by
   side, and 40 of the 248 rows the desk prices did the same. An unredeemed
   loan leaves you owning the thing at what you lent, with the same hauling
   and listing the floor was written to cover, so lending above the buy
   price is strictly the worse deal. */
console.log("\n  the loan never goes above the buy price");
{
  const r = await page.evaluate(() => {
    const bad = [], capped = [], thin = [];
    const look = (x, n) => {
      if (x.target > x.buy) bad.push(n + " lend $" + x.target + " > buy $" + x.buy);
      if (x.lendCapped) capped.push(n);
      if (x.buyTooThin) thin.push(n);
      if (x.high > x.buy) bad.push(n + " top loan $" + x.high + " > buy $" + x.buy);
    };
    for (const e of PRICEBOOK) { pickBookEntry(e); look(calcItem(), e[0]); }
    for (const c of CATALOG) for (const it of c.items) {
      st.catId = c.id; st.itemId = it.id; st.picked = true; st.brand = "mid"; st.brandSet = true;
      st.cond = "good"; st.complete = true; st.specSel = {}; st.market = null;
      st.bookName = ""; st.model = ""; st.detail = "";
      look(calcItem(), it.name);
    }
    return {bad, nCapped: capped.length, nThin: thin.length,
            total: PRICEBOOK.length + CATALOG.reduce((a,c)=>a+c.items.length,0)};
  });
  ok(r.bad.length === 0,
     "no row lends more than it would pay, across all " + r.total + " — " + (r.bad.slice(0,3).join(" | ") || "none"));
  ok(r.nCapped > 0, "  and the cap really bites on the cheap rows — " + r.nCapped + " held to it");
}

/* A loan the shop would lose money owning is not a smaller loan, it is no
   loan. The desk printed one anyway - "lend $8" beside "pay $1". */
console.log("\n  a row too thin to buy is too thin to lend on");
{
  const r = await page.evaluate(() => {
    /* THE WHEELBARROW STOPPED BEING THE EXAMPLE WHEN THE FLOOR MOVED.
       At a $25 floor a $28 wheelbarrow offered $3 and was rightly a walk
       away. At the $10 floor the counter asked for, it offers $10 and is a
       real deal - so it is no longer thin, and using it here would have
       been asserting the old policy. A $8 wireless mouse cannot clear a $10
       floor at any rate, so the RULE is still pinned; only the example
       moved. The rule itself is untouched. */
    const e = PRICEBOOK.find(x => x[0] === "Wireless mouse \u2014 computer");
    pickBookEntry(e); st.picked = true;
    /* The price waits for the whole run now, so the run has to be made
       before there is anything to assert. A mouse has no model, which is
       itself an answer; the sold price is entered by hand at the figure the
       book already carries, so the row stays exactly as thin as it was. */
    /* No make and no model on a wireless mouse - the desk does not ask for
       either on a cheap book row, so neither is set here. */
    st.condSet = true; st.completeSet = true;
    (SPEC_CHOICES[st.itemId] || []).forEach((g, gi) => {
      st.specSel[st.itemId + ":" + gi] = specBase(g); });
    st.market = {kind: "hand", key: mkKey(), mid: 8};
    render();
    const x = calcItem();
    return {thin: x.buyTooThin, buy: x.buy, lend: x.target,
            pin: (document.getElementById("pin")||{}).innerText || "",
            ticket: (document.getElementById("ticket")||{}).innerText || ""};
  });
  ok(r.thin, "a wireless mouse at $8 resale against a $10 floor is too thin");
  ok(r.lend <= r.buy, "  its loan does not exceed its buy price — buy $" + r.buy + ", lend $" + r.lend);
  /* Case-insensitive since the wallet design went in: the hero's label
     is uppercased by CSS and the row labels are sentence case, so the
     exact casing is a styling detail. The substance is unchanged and is
     the half that matters - it must SAY walk away, and it must not
     quote a loan figure. The thin rail reads "Lend him / 60-day pawn
     loan / —", which is the right answer: the row stays so the layout
     does not jump, and there is no number in it. */
  ok(/Walk away/i.test(r.pin) && !/Lend him\s*\$/i.test(r.pin),
     "  the numbers strip says walk away rather than naming a loan");
  ok(/Walk away/.test(r.ticket), "  and so does the loan card");
  ok(!/on purpose/.test(r.pin),
     "  and it does not claim buy and lend match 'on purpose' — they match because the loan was capped");
}

/* The fix must not flatten ordinary rows: the range is capped at the BUY
   ceiling, not at the suggested loan, or every normal row collapses to a
   single number where a low/suggested/top spread belongs. */
console.log("\n  ordinary rows are untouched");
{
  const r = await page.evaluate(() => {
    const c = CATALOG.find(x => x.items.some(i => i.id === "g5"));
    st.catId = c.id; st.itemId = "g5"; st.picked = true; st.brand = "mid"; st.brandSet = true;
    st.cond = "good"; st.complete = true; st.specSel = {}; st.market = null;
    st.bookName = ""; st.model = ""; st.detail = "";
    const x = calcItem();
    return {low: x.low, target: x.target, high: x.high, buy: x.buy,
            thin: x.buyTooThin, capped: x.lendCapped};
  });
  ok(!r.thin && !r.capped, "an AR-15 is neither thin nor capped");
  ok(r.low < r.target && r.target < r.high,
     "  its range still opens up — " + r.low + " < " + r.target + " < " + r.high);
  ok(r.high <= r.buy, "  with the top loan still under the buy price — " + r.high + " ≤ " + r.buy);
}

/* MONEY THAT CHANGES HANDS IS ROUNDED TO THE NEAREST FIVE.
   Nobody counts $31 out of a till, and "thirty" is a number a customer
   hears and repeats. The resale value, the cushion and the fee are the
   arithmetic BEHIND the offer, not the offer, and stay exact.
   Rounding runs after the caps and the caps are re-applied to the rounded
   figures: $42 rounds down to $40 while $38 rounds UP to $40, so without
   that the loan could land above the buy price and undo the caps. */
console.log("\n  every figure the counter says out loud ends in 0 or 5");
{
  const r = await page.evaluate(() => {
    const bad = [], five = (n) => n % 5 === 0;
    let n = 0, thin = 0;
    const check = (x, name) => {
      n++;
      if (x.buyTooThin) { thin++; return; }
      if (!five(x.buy) || !five(x.target) || !five(x.low) || !five(x.high))
        bad.push(name + " not /5: " + [x.buy, x.target, x.low, x.high].join("/"));
      if (x.target > x.buy) bad.push(name + " lend>buy after rounding");
      if (x.high > x.buy)   bad.push(name + " top loan>buy after rounding");
      if (x.low > x.target) bad.push(name + " low>suggested after rounding");
    };
    for (const e of PRICEBOOK) { pickBookEntry(e); st.picked = true; check(calcItem(), e[0]); }
    for (const c of CATALOG) for (const it of c.items) {
      st.catId = c.id; st.itemId = it.id; st.picked = true; st.brand = "mid"; st.brandSet = true;
      st.cond = "good"; st.complete = true; st.specSel = {}; st.market = null;
      st.bookName = ""; st.model = ""; st.detail = "";
      check(calcItem(), it.name);
    }
    /* the exact figures must NOT be rounded - they are the reasoning */
    const e = PRICEBOOK.find(x => x[0] === "Socket set — complete");
    pickBookEntry(e); st.picked = true;
    const x = calcItem();
    return {bad, n, thin, resale: Math.round(x.resale), margin: x.margin,
            buy: x.buy, target: x.target, low: x.low, high: x.high};
  });
  ok(r.bad.length === 0,
     "all " + r.n + " rows round to a five, and every cap survives it — "
     + (r.bad.slice(0, 3).join(" | ") || "none"));
  ok(r.thin > 0, "  a row too thin to deal on keeps its real pennies — " + r.thin + " of them");
  ok(r.buy % 5 === 0 && r.target % 5 === 0,
     "  socket set: buy $" + r.buy + ", lend $" + r.target + ", range $" + r.low + "–$" + r.high);
  ok(r.resale % 5 !== 0 || r.margin % 5 !== 0,
     "  while resale ($" + r.resale + ") and the cushion ($" + r.margin + ") stay exact — they are not offers");
}

/* A meter that means "no evidence" was drawn FULL and merely greyed out.
   Grey or not, a full bar reads as a full bar across a counter: the one
   glance this card exists for said maximum confidence when it meant none. */
console.log("\n  an empty confidence meter looks empty");
{
  const r = await page.evaluate(() => {
    const e = PRICEBOOK.find(x => x[0] === "Socket set — complete");
    pickBookEntry(e); st.picked = true; st.market = null; render();
    const w = document.querySelector(".wCard");
    const i = w && w.querySelector(".wBar i");
    const empty = {w: i ? parseInt(i.style.width) : -1,
                   paint: i ? getComputedStyle(i).backgroundColor : "",
                   txt: w ? w.innerText : ""};
    /* nine listings, seven of them real sales */
    st.market = {kind: "found", key: mkKey(), mid: 180, lo: 150, hi: 210, n: 9, sold: 7};
    render();
    const j = document.querySelector(".wCard .wBar i");
    const full = {w: j ? parseInt(j.style.width) : -1, txt: document.querySelector(".wCard").innerText};
    /* the same nine, mostly asking prices */
    st.market = {kind: "found", key: mkKey(), mid: 180, lo: 150, hi: 210, n: 9, sold: 2};
    render();
    const k = document.querySelector(".wCard .wBar i");
    const asks = {w: k ? parseInt(k.style.width) : -1, cls: k ? k.className : "",
                  txt: document.querySelector(".wCard").innerText};
    return {empty, full, asks};
  });
  ok(r.empty.w <= 3 && /rgba\(0, 0, 0, 0\)|transparent/.test(r.empty.paint),
     "nothing looked up draws no fill at all — width " + r.empty.w + "%, " + r.empty.paint);
  ok(/Not checked/.test(r.empty.txt) && /not a price anybody paid/.test(r.empty.txt),
     "  and says why in words as well as shape");
  ok(r.full.w > 70 && /7 real sales/.test(r.full.txt),
     "  seven sales in nine listings fills it — " + r.full.w + "%");
  /* The words moved into the headline when the card was tightened - it says
     "9 listings / 2 sold - 7 asking" up top and what that means underneath,
     rather than repeating "mostly asking prices" a third time. */
  ok(r.asks.w < 30 && /warn/.test(r.asks.cls) && /hoping for/i.test(r.asks.txt),
     "  two sales in nine drops it and warns — " + r.asks.w + "%");
  ok(r.empty.w < r.asks.w && r.asks.w < r.full.w,
     "  the three states read in the right order: none < thin < solid");
}

/* THE RAIL IS THE MONEY. WHEN IT IS THERE, NOTHING ELSE SAYS IT.
   The panel on the right carries buy, lend, resale, cushion, fee, the
   loan-to-resale share, the range and the estimate warning. The loan card
   then drew a gauge of the same loan, three tiles of the same range, the
   same buy price and a fold to the same cushion and fee. Every number in
   it was a duplicate, and it pushed what was worth reading below the fold.
   Narrow, with no rail, that card is the only place the money appears and
   has to keep all of it. */
console.log("\n  the loan card does not repeat the rail");
{
  const look = async (width) => {
    await page.setViewportSize({width, height: 900});
    return page.evaluate(() => {
      const c = CATALOG.find(y => y.items.some(i => i.id === "p1"));
      st.catId = c.id; st.itemId = "p1"; st.picked = true; st.brand = "mid"; st.brandSet = true;
      st.cond = "good"; st.complete = true; st.specSel = {}; st.market = null;
      st.model = "MS 271"; st.detail = "";
      /* Same reason: no figures are drawn until the run is finished. */
      st.condSet = true; st.completeSet = true;
      (SPEC_CHOICES[st.itemId] || []).forEach((g, gi) => {
        st.specSel[st.itemId + ":" + gi] = specBase(g); });
      st.market = {kind: "hand", key: mkKey(), mid: 300};
      render();
      const t = document.getElementById("ticket");
      return {rail: deskRail(), txt: t ? t.innerText : "",
              pin: (document.getElementById("pin") || {}).innerText || "",
              /* The killer and the guard used to be the tail of the price
                 card and are now placed by the rail beside it, so the rule
                 - the rail carries what the answer card does not - is read
                 off the whole rail. Reading #pin alone made this fail on a
                 move that kept both cards exactly where the counter sees
                 them. Stale selector, live rule. */
              railTxt: (document.querySelector(".rail") || {}).innerText || "",
              /* Read HERE, inside the wide page this helper builds. My first
                 attempt evaluated on the shared page, where neither .colQ
                 nor .rail exists - so it compared two empty lists, reported
                 "shared: none", and PASSED on the reverted code that still
                 had the duplication. An assertion that cannot fail. */
              midCash: (() => { const el = document.querySelector(".colQ");
                return [...new Set(((el ? el.innerText : "").match(/\$[\d,]+/g) || []))]; })(),
              railCash: (() => { const el = document.querySelector(".rail");
                return [...new Set(((el ? el.innerText : "").match(/\$[\d,]+/g) || []))]; })(),
              suggested: "$" + calcItem().target.toLocaleString("en-US")};
    });
  };
  const wide = await look(1400), narrow = await look(900);
  ok(wide.rail === true && narrow.rail === false, "the rail shows wide and not narrow");
  /* This used to require BOTH figures in the rail. It was right while the
     middle column was a question - the rail was the only place the money
     lived. Once the run started ending in the answer, that made the rail a
     second copy of the card beside it, and the counter said so: "the big
     blue section on the right sidebar can go away because it's redundant of
     the new middle section." So the rail is now held to the opposite rule -
     it must NOT restate what the answer card already says, and it must
     carry the things that card does not. */
  ok(!/BUY IT FOR/i.test(wide.pin),
     "  wide, the rail no longer restates the buy price the answer card carries");
  /* The rung ladder became the chosen deal's panel, so the phrase moved -
     but the rule did not. The sharpest form of it is the SECOND month:
     the answer card names day 30 and stops, so a two-month total in the
     rail is proof the rail is carrying what the card does not, rather
     than repeating it. */
     /* WAS /2 months/ AND THE TEST WAS RIGHT, THE WORDING MOVED. Jace
        asked "why are we showing 2 months arbitrarily?" - it was never
        arbitrary, it is the statutory forfeit day, and the row now says
        so by naming the day. What this assertion wants is that the panel
        still carries the second month, and it still does. */
  ok(/what kills it/i.test(wide.railTxt) && /cushion/i.test(wide.pin)
     && /day 60/i.test(wide.pin),
     "  it carries what that card does not \u2014 the killer, the cushion and the second month");
  ok(!/LOW LOAN/.test(wide.txt) && !/SUGGESTED LOAN/.test(wide.txt) && !/TOP LOAN/.test(wide.txt),
     "  so the card drops the three range tiles");
  ok(!/OR BUY IT OUTRIGHT/.test(wide.txt), "  and the buy row");
  /* "DUPLICATE INFO." Reported with a screenshot of the two side by side:
     the answer card said PAWN LOAN $45 and "to get it back $56 by day 30 -
     the $45 plus $11 interest", and the rail beside it said You hand over
     $45, Interest per month $11, Total to clear 1 month $56, and Lend
     anywhere in $25-$60 against its own Go low $25 / Go high $60. Four
     figures printed twice.
     The rule above has been in this file since the buy row was cut and it
     kept drifting back, because it only ever named ONE phrase. This counts
     instead: no dollar figure may appear in both columns. The suggested
     loan is the one allowed repeat - it is the middle of the Go low / Go
     high row and the row means nothing without it. */
  /* "DUPLICATE INFO", with a screenshot of the two columns side by side:
     the answer card said PAWN LOAN $45 and "to get it back $56 by day 30 -
     the $45 plus $11 interest", while the rail beside it printed You hand
     over $45, Interest per month $11, and Total to clear 1 month $56.
     Asserted on the RAIL, not by diffing the two columns - the answer card
     only draws once the counter steps to the end of the run, so a
     cross-column diff sat there comparing an empty list and passing. This
     one names the rows that were the duplicates: what the rail may carry is
     the figure the card does not, and for a pawn that is the second month
     alone. */
  {
    const pg = await browser.newPage({viewport:{width:1400, height:1000}}); await pinClock(pg);
    await pg.goto(BASE + "/index.html", {waitUntil:"networkidle"});
    const d = await pg.evaluate(() => {
      const c = CATALOG.find(z => z.items.some(i => i.id === "g6"));
      st.mode="item"; st.catId=c.id; st.itemId="g6"; st.picked=true; st.needItem=false;
      st.brandTyped="Ruger"; st.brand="hi"; st.brandSet=true; st.model="10/22";
      st.cond="good"; st.condSet=true; st.complete=true; st.completeSet=true;
      (SPEC_CHOICES["g6"]||[]).forEach((g,gi)=>{ st.specSel["g6:"+gi]=0; });
      st.market={kind:"list", key:mkKey(), mid:291, lo:215, hi:300, name:"Ruger 10/22",
                 conf:"m", date:todayStr(), src:"https://gunwatcher.com", note:"", stale:false};
      const grab = kind => { st.struckKind=kind; st.struck="1"; render();
        return [...document.querySelectorAll(".rail .dealRows .dRow")]
          .map(r => r.innerText.replace(/\s+/g, " ").trim()); };
      return {loan: grab("loan"), buy: grab("buy")};
    });
    /* Same repoint as above: the one row this panel keeps is the second
       month, now named by its day rather than left as "2 months". */
    await pg.close();
    ok(d.loan.length === 1 && /day 60/i.test(d.loan[0]),
       "the pawn panel carries only what the answer card does not — " + JSON.stringify(d.loan));
    ok(!d.loan.some(r => /hand over|per month|1 month/i.test(r)),
       "  not the loan, the monthly interest or the first month, which are all on the card");
    ok(d.buy.length === 1 && /once it sells/i.test(d.buy[0]),
       "  and the buy panel likewise — " + JSON.stringify(d.buy));
  }
  ok(wide.txt.length < narrow.txt.length / 1.5,
     "  leaving a much shorter card — " + wide.txt.length + " chars against " + narrow.txt.length);
  /* what the rail cannot say has to survive */
  ok(/Pricing:/.test(wide.txt) && /MS 271/.test(wide.txt),
     "  it still says which model the price came from");
  /* When to go high or low moved, and got better on the way: the rail
     carries GO LOW / SUGGESTED / GO HIGH as three figures, restored there
     after the wide layout dropped the list entirely. The card's prose was
     then the same advice a few inches away with no numbers in it - the
     third copy of one idea on one screen - so it went. What the counter
     must still be told is unchanged, which is what this checks; only the
     place changed. */
  ok(/GO LOW/i.test(wide.pin) && /GO HIGH/i.test(wide.pin) && /SUGGESTED/i.test(wide.pin),
     "  and the rail still says when to go high or low, with the figures");
  ok(!/Go low when cash is tight/.test(wide.txt),
     "  without the card repeating it in prose beside them");
  ok(/cushion, fee, and why it is this much/.test(wide.txt), "  and keeps the reasoning fold");
  /* narrow keeps everything, because nothing else has it */
  ok(/LOW LOAN/.test(narrow.txt) && /OR BUY IT OUTRIGHT/.test(narrow.txt) && /LEND HIM/.test(narrow.txt),
     "narrow, with no rail, the card still carries every figure");
  await page.setViewportSize({width: 1400, height: 900});
}

/* TYPED IS NOT THE SAME AS KNOWN.
   Any text at all counted as an answer, so a make the category's list does
   not carry - Harbor Freight among the generators - fell to the standard
   tier and lit "Mid grade" as though somebody had picked it. The make was
   typed, the desk did not recognise it, and the screen said it had. */
console.log("\n  a make the list does not carry lights nothing");
{
  const r = await page.evaluate(() => {
    const probe = (catId, itemId, typed) => {
      st.catId = catId; st.itemId = itemId; st.picked = true; st.flow = "ask"; st.askAt = 0;
      st.brand = "mid"; st.brandTyped = typed; st.brandSet = false; st.model = ""; st.bookName = "";
      st.specSel = {}; st.market = null;
      const h = brandLookup(catId, typed); if (h) st.brand = h.tier;
      render();
      const lit = [...document.querySelectorAll(".askOpt")].find(b => b.classList.contains("on"));
      return {lit: lit ? lit.querySelector(".askT").textContent.trim() : null,
              hint: (document.querySelector("#askCard .cardHint") || {}).textContent || "",
              tier: calcItem().brandTier};
    };
    return {unknown: probe("power", "p7", "Harbor Freight"),
            known:   probe("power", "p1", "Stihl"),
            blank:   probe("power", "p1", "")};
  });
  ok(r.unknown.lit === null,
     'a make the outdoor-power list does not carry lights NOTHING — got ' + JSON.stringify(r.unknown.lit));
  ok(/Harbor Freight/.test(r.unknown.hint) && /not on the list/.test(r.unknown.hint),
     "  and names it rather than going blank — " + r.unknown.hint.trim().slice(0, 72));
  ok(r.known.lit === "Stihl" && r.known.tier === "hi",
     "  while one it does carry still lights and prices — " + r.known.lit + "/" + r.known.tier);
  ok(r.blank.lit === null && /Nothing picked yet/.test(r.blank.hint),
     "  and nothing typed at all still reads as nothing picked");
}

/* A WHEELBARROW HAS NO MAKE AND A HAMMER HAS NO MODEL, BUT A ZERO-TURN HAS
   BOTH. The price now waits for the whole run, which on a $28 wheelbarrow
   meant waiting on two questions the thing does not have. The exemption is
   drawn where the answer could change the decision: the make tiers swing
   about 40%, so when 40% of the thing's own value falls under the floor,
   no answer can move what you do. This pins both sides of that line. */
/* REPOINTED WHEN THE FLOOR MOVED 25 -> 10, AND THE TEST WAS THE STALE ONE.
   The RULE here is right and unchanged: ask for the make only where the
   answer could change what you do, and the make tiers swing about 40%, so
   when 40% of a thing's own value falls under the floor no answer can move
   the decision. That is derived from the floor, not a constant.

   What was stale is this assertion, which had the wheelbarrow and the
   circular saw written in as "cheap". Measured at both floors:

     Wheelbarrow $28 resale   floor $25 -> offer $3,  capped by the FLOOR
                              floor $10 -> offer $10, capped by the RATE

   At a $25 floor a wheelbarrow was not a deal at all - three dollars - so
   the make could not matter. At $10 it is a ten dollar deal, and the make
   moves the resale and therefore the offer. Asking for it is now correct,
   and the two extra questions are the price of the floor he asked for.

   So the assertion moves to rows still under the new line, and the rule
   stays pinned on both sides. */
console.log("\n  cheap book rows are not asked for a make or a model");
{
  const r = await page.evaluate(() => {
    const look = (name) => {
      const e = PRICEBOOK.find(x => x[0] === name);
      if (!e) return null;
      pickBookEntry(e); st.picked = true;
      st.condSet = false; st.completeSet = false; st.market = null; st.mpNone = false;
      const x = calcItem();
      return {resale: Math.round(x.resale), floor: x.buyFloor,
              easy: bookSimple(x), need: priceMissing(x)};
    };
    return {mouse: look("Wireless mouse — computer"), keys: look("Computer keyboard"),
            barrow: look("Wheelbarrow"),
            safe: look("Gun safe"), turn: look("Zero-turn mower")};
  });
  const asks = (o) => o.need.indexOf("the make") >= 0 || o.need.indexOf("the model") >= 0;
  ok(r.mouse.easy === true && !asks(r.mouse),
     "a $" + r.mouse.resale + " wireless mouse is asked for neither — needs " + r.mouse.need.join(", "));
  ok(r.keys.easy === true && !asks(r.keys),
     "  nor a $" + r.keys.resale + " keyboard");
  ok(r.mouse.need.indexOf("what it sells for") >= 0,
     "  but the sold price is still required — the book figure is not a sale");
  ok(r.safe.easy === false && asks(r.safe),
     "a $" + r.safe.resale + " gun safe is asked for both");
  ok(r.turn.easy === false && asks(r.turn),
     "  as is a $" + r.turn.resale + " zero-turn, where 40% is $"
     + Math.round(r.turn.resale * 0.4) + " against a $" + r.turn.floor + " floor");
  /* THE ONE THAT MOVED, STATED RATHER THAN QUIETLY DROPPED. A wheelbarrow
     used to be exempt and is not any more, and this says so out loud so the
     change is visible to whoever reads this next. */
  ok(r.barrow.easy === false && asks(r.barrow),
     "  and a $" + r.barrow.resale + " wheelbarrow NOW is too — at a $" + r.barrow.floor
     + " floor it is a real deal, so the make moves it");
}

/* THE FLOOR HE ASKED FOR, AND THE PART THAT WOULD HAVE SILENTLY NOT WORKED.
   "lets adjust the minimum required for me to do that deal down from $25
   to 10." Changing the shipped default does NOT reach a device that has
   already saved one, because persist() writes buyFloor on every save and
   the loader took the stored number over the code's. Every tablet and
   phone in the shop was sitting on a stored 25. The pawn rate hit this
   exact trap before and solved it with pawnSet; this is floorSet. */
/* THE SCHEDULE WAS FOR A LOAN HE MIGHT NOT BE MAKING.
   "i think there should be some way to see the interest schedule based on
   the pawn amount." There already was one — the ladder in card 8 — and it
   was computed off x.target, the SUGGESTED loan, whatever he had typed
   into Lent. A counter writing a $45 ticket was reading a schedule for
   $30. The rail's day-60 row had the same fault, from its own copy of the
   arithmetic.

   The failure this pins is not cosmetic: both figures are quoted to the
   man across the counter, and one of them was for a ticket nobody wrote. */
/* THE GATE WAS ON THE QUIET CARD AND MISSING FROM THE LOUD ONE.
   Two screenshots of the same iPhone and the question "what is the
   difference in these 2". The difference: card 7 refused to quote a loan —
   "0 of 3 checks answered ... a fake is not worth a share of the real one,
   it is worth nothing" — while the answer card, headed "That is everything
   — here is the answer", printed BUY $130 and PAWN LOAN $130 in the
   largest type on the screen.

   ticketHTML has carried the gate since the fakes sheets went in.
   askDoneHTML never got it. The one card a counter reads off was answering
   a question the tool had already decided it could not answer, with the
   honest refusal four hundred pixels below the fold. A counterfeit iPhone
   is the exact case these sheets exist for. */
/* "I DONT SEE THE PAWN SCHEDULE." Said the day after I told him it follows
   the amount he types in. It does — and it lives in a closed fold on card
   8, four cards and a scroll below the answer, which at a counter is the
   same as not existing. A route from the card that quotes its first rung. */
/* "THIS BY STATUTE?" Asked of the paragraph under the redemption ladder,
   and the answer was three-quarters yes. Checked against the text of
   s. 539.001(11) rather than from memory:

     (11)(c) "...redemptions occurring at any time more than 30 days after
     the date of the pawn is TWICE the amount provided in paragraph (a),
     except that, for redemptions occurring more than 60 days after the
     date of the pawn, pawn service charges CONTINUE TO ACCRUE from and
     after the 60th day at the daily rate determined as provided in
     paragraph (b)."

     (11)(b) "...the daily pawn service charge ... shall be equal to the
     pawn service charge for the original 30-day period divided by 30 days."

     (11)(e) charges above what the section authorises are "prohibited, may
     not be collected, and render the pawn transaction voidable", forfeiting
     twice the service charge.

   The cap, the daily rate and the day-90 rung were all statute. The clause
   that was wrong said late redemption is "a courtesy you price with this
   rate" — as though the shop sets it. (11)(c) sets it, and (11)(e) is what
   happens to a shop that prices its own courtesy above it.

   THE ARITHMETIC IS ASSERTED AGAINST THE STATUTE, not against itself. If a
   later change makes the ladder compound, or drops the daily accrual, or
   starts it on the wrong day, these go red. */
console.log("\n  the redemption ladder is what s. 539.001(11) says it is");
{
  const r = await page.evaluate(() => {
    const p = 100, pct = 25;
    st.pawnPct = pct; st.pawnSet = true;
    const c = pawnCharge(p);                    /* (11)(a): 25% of 100, min $5 */
    const rungs = ladder(p, c).map(z => Math.round(z.due));
    return {charge: c, rungs, daily: Number((c / 30).toFixed(4)),
            min: pawnCharge(4), floor: pawnCharge(101)};
  });
  /* (11)(a): up to 25% of the amount financed per 30-day period */
  ok(r.charge === 25, `(a) a $100 pawn at 25% carries a $${r.charge} charge for the first 30 days`);
  ok(r.min === 5, `  and the $${r.min} minimum per 30-day period is honoured on a tiny loan`);
  /* and never a cent over the ceiling, which (e) punishes */
  ok(r.floor === 25, `  while $101 floors to $${r.floor}, because rounding a charge UP breaches the cap`);
  /* (11)(c): within 30 days, the (a) amount */
  ok(r.rungs[0] === 125, `(c) redeemed inside 30 days: $${r.rungs[0]} — principal plus the one charge`);
  /* (11)(c): more than 30 days, TWICE the (a) amount — not three times, not compounded */
  ok(r.rungs[1] === 150, `(c) redeemed after day 30: $${r.rungs[1]} — twice the charge, exactly`);
  /* (11)(b)+(c): after day 60, the daily rate is the 30-day charge over 30 */
  ok(r.daily === Number((25 / 30).toFixed(4)),
     `(b) the daily rate after day 60 is the 30-day charge split over 30 — $${r.daily.toFixed(2)}/day`);
  /* day 90 is day 60 plus thirty of those days: 100 + 25 + 25 + 25 */
  ok(r.rungs[2] === 175,
     `(c) day 90: $${r.rungs[2]} — twice, plus thirty days of daily accrual, which is one more charge`);
  /* THE CLAUSE THAT WAS WRONG. It must not read as the shop's own price. */
  const txt = await page.evaluate(() => {
    const c = CATALOG.find(y => y.items.some(i => i.id === "t1"));
    st.flow = "ask"; st.mode = "item"; st.catId = c.id; st.itemId = "t1"; st.picked = true;
    st.condSet = true; st.completeSet = true; st.market = {kind:"hand", key:mkKey(), mid:300};
    return String(paybackHTML(calcItem())).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  });
  ok(!/courtesy you price/i.test(txt),
     "the card no longer calls the post-60 rate a courtesy the shop prices");
  ok(/539\.001\(11\)\(b\) and \(c\)/.test(txt) && /not shop policy/i.test(txt),
     "  it cites the subsections and says plainly which parts are not shop policy");
  ok(/set by statute, not priced by you/i.test(txt),
     "  and says the late-redemption rate is set by statute");
  ok(/voids the transaction/i.test(txt),
     "  with what happens if you charge above it, which is (e)");
}

console.log("\n  there is a way from the answer to the schedule");
{
  const r = await page.evaluate(async () => {
    const c = CATALOG.find(y => y.items.some(i => i.id === "t1"));
    st.flow = "ask"; st.mode = "item"; st.catId = c.id; st.itemId = "t1"; st.picked = true;
    /* The answer card only exists once the run is FINISHED. The first
       version of this left the make and model open, askDoneHTML never
       rendered, and the link read as missing when it was the setup that
       was short. Suspect the reproduction before the code. */
    st.brandSet = true; st.brandTyped = "Samsung"; st.model = "TU7000";
    st.specSel = {}; (SPEC_CHOICES.t1 || []).forEach((g, gi) => { st.specSel["t1:" + gi] = specBase(g); });
    st.condSet = true; st.completeSet = true; st.struckKind = "loan"; st.struck = "";
    st.market = {kind: "hand", key: mkKey(), mid: 300};
    st.openPayback = false; st.askAt = askQueue(calcItem()).length - 1;
    render();
    await new Promise(z => setTimeout(z, 150));
    const btn = document.getElementById("toSchedule");
    if (!btn) return {there: false};
    const foldBefore = (document.getElementById("paybackFold") || {}).open === true;
    btn.click();
    await new Promise(z => setTimeout(z, 300));
    const d = document.getElementById("paybackFold");
    const lad = document.getElementById("payLadder");
    return {there: true, foldBefore, openAfter: !!(d && d.open), state: !!st.openPayback,
            rungs: lad ? [...lad.querySelectorAll(".rung .d")].map(e => e.textContent.trim()) : []};
  });
  ok(r.there, "the answer card carries a way to the schedule");
  if (!r.there) { console.log("  (no link — nothing below can be checked)"); fails += 3; }
  else {
    ok(r.foldBefore === false, "  the schedule starts shut, which is why he could not find it");
    ok(r.openAfter === true && r.state === true,
       "  pressing it opens the fold, and the state remembers so a re-render does not shut it");
    ok(r.rungs.length >= 2 && /\$/.test(r.rungs[0] || ""),
       `  and the rungs are there to read — ${r.rungs.join(", ")}`);
  }
}

console.log("\n  the answer card is gated by the same check card 7 is");
{
  const r = await page.evaluate(() => {
    if (typeof askDoneHTML !== "function" || typeof fakeSheet !== "function") return null;
    const pick = (id) => {
      const c = CATALOG.find(y => y.items.some(i => i.id === id));
      st.flow = "ask"; st.mode = "item"; st.catId = c.id; st.itemId = id; st.picked = true;
      st.condSet = true; st.completeSet = true; st.brandSet = true; st.brandTyped = "Apple";
      st.model = "iPhone 15 Pro"; st.specSel = {};
      (SPEC_CHOICES[id] || []).forEach((g, gi) => { st.specSel[id + ":" + gi] = specBase(g); });
      st.market = {kind: "hand", key: mkKey(), mid: 435};
      st.fakeAns = {}; st.fakeKey = mkKey();
      return calcItem();
    };
    /* a phone — it has a fakes sheet with gating checks */
    const ids = CATALOG.flatMap(c => c.items.map(i => i.id));
    const withSheet = ids.find(id => { const x = pick(id); const sh = fakeSheet(x);
      const F = sh ? fakeState(sh) : null; return !!(F && F.blocks); });
    if (!withSheet) return {none: true};
    const x = pick(withSheet);
    const F = fakeState(fakeSheet(x));
    const txt = h => String(h || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    return {id: withSheet, blocks: !!(F && F.blocks), done: F.done, n: F.n,
            answer: txt(askDoneHTML(x)), ticket: txt(ticketHTML(x)),
            buy: x.buy, target: x.target};
  });
  ok(!!r && !r.none, "there is an item whose fakes sheet gates the loan");
  if (!r || r.none) { console.log("  (no gating sheet reachable — nothing below can be checked)"); fails += 4; }
  else {
    ok(r.blocks, `  and it is gated — ${r.done} of ${r.n} checks answered on ${r.id}`);
    /* THE ASSERTION THAT IS THE WHOLE POINT. The two figures must not be
       on the card that says "here is the answer". */
    /* ESCAPED ONE LEVEL TOO MANY THE FIRST TIME. "\\\\$" in JS source is a
       literal backslash then a dollar, so the pattern could never match
       and THE assertion of this whole section passed with the gate
       deleted. Checked against the real rendering, which prints "Buy it
       outright $220 ... Pawn loan $220". A plain indexOf cannot be got
       wrong this way. */
    ok(r.answer.indexOf("$" + r.buy) < 0
       && r.answer.indexOf("$" + r.target) < 0,
       `  the answer card does not print the $${r.buy} buy or the $${r.target} loan`);
    ok(/authenticity|fake/i.test(r.answer),
       "  it says what is missing instead");
    /* and the two cards must not disagree: if one refuses, both refuse */
    ok(/fake is not worth|don.t lend on the name|authenticity/i.test(r.ticket),
       "  card 7 still refuses too — the two cards agree now");
  }
}

/* AND "CHECKED" STOPS MEANING TWO THINGS AT ONCE.
   "why is there nothing looked up on a iphone?" — there was: $440–$530 off
   Swappa, read on 19 Sep, showing in Behind this number three inches away.
   What was unchecked was AUTHENTICITY. The strip said "Not checked yet",
   the loan gauge said "not checked yet", and the price panel says "Not
   checked / nothing looked up" for something else entirely. Two words, two
   meanings, one screen, and he read the wrong one. */
console.log("\n  authenticity and price do not both call themselves 'not checked'");
{
  const w = await page.evaluate(() => {
    const ids = CATALOG.flatMap(c => c.items.map(i => i.id));
    const pick = (id) => {
      const c = CATALOG.find(y => y.items.some(i => i.id === id));
      st.flow = "ask"; st.mode = "item"; st.catId = c.id; st.itemId = id; st.picked = true;
      st.condSet = true; st.completeSet = true; st.market = {kind:"hand", key:mkKey(), mid:435};
      st.fakeAns = {}; st.fakeKey = mkKey();
      return calcItem();
    };
    const id = ids.find(i => { const x = pick(i); const sh = fakeSheet(x);
      const F = sh ? fakeState(sh) : null; return !!(F && F.blocks); });
    if (!id) return null;
    const x = pick(id);
    const txt = h => String(h || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    return {pin: txt(pinHTML(x)), hold: txt(ticketHTML(x)),
            /* the PRICE side, which keeps the word */
            price: txt(weightHTML(Object.assign({}, x, {checked:false, market:null})))};
  });
  ok(!!w, "a gated item is reachable to read both wordings off");
  if (!w) { console.log("  (nothing to read)"); fails += 3; }
  else {
    ok(/authenticity not proven/i.test(w.pin),
       "the numbers strip says authenticity, not 'not checked'");
    ok(!/not checked yet/i.test(w.pin) && !/not checked yet/i.test(w.hold),
       "  and neither the strip nor the loan gauge says 'not checked yet' any more");
    /* THE OTHER HALF, OR THIS IS JUST A FIND-AND-REPLACE. The price side
       must KEEP the word, because that is what the rest of the tool means
       by checked. If this goes red the rename went too far. */
    ok(/not checked/i.test(w.price) && /nothing looked up/i.test(w.price),
       "  while the price panel still says 'Not checked — nothing looked up', which is its own meaning");
    ok(/price is looked up/i.test(w.pin) || /looked up/i.test(w.hold),
       "and the gated screens say out loud that the price IS looked up");
  }
}

console.log("\n  the redemption schedule follows the amount on the ticket");
{
  const r = await page.evaluate(() => {
    if (typeof payAmt !== "function") return null;
    const c = CATALOG.find(y => y.items.some(i => i.id === "t1"));
    st.flow = "ask"; st.mode = "item"; st.catId = c.id; st.itemId = "t1"; st.picked = true;
    st.condSet = true; st.completeSet = true; st.struckKind = "loan";
    st.market = {kind: "hand", key: mkKey(), mid: 300};
    st.pawnPct = 25; st.pawnSet = true;
    const read = () => {
      const x = calcItem(), P = payAmt(x);
      return {amt: P.amt, typed: P.typed, charge: P.charge,
              rungs: ladder(P.amt, P.charge).map(z => Math.round(z.due)),
              rail: String(dealPanelHTML(x)).replace(/<[^>]+>/g, " ").replace(/\s+/g, " "),
              card: String(paybackHTML(x)).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")};
    };
    st.struck = "";  const sug = read();
    st.struck = "45"; const typed = read();
    st.struck = "";   /* leave it as found */
    return {sug, typed, target: Math.round(calcItem().target)};
  });
  ok(!!r, "the redemption amount is worked out in one place");
  if (!r) { console.log("  (payAmt is not wired — nothing below can be checked)"); fails += 6; }
  else {
    ok(r.sug.typed === false && r.sug.amt === r.target,
       "with nothing typed it is the suggested loan — $" + r.sug.amt);
    ok(r.typed.typed === true && r.typed.amt === 45,
       "type $45 in Lent and the schedule is for $45, not $" + r.target);
    /* 25% of 45 is $11 (floored to whole dollars, as the cap rule requires) */
    ok(r.typed.charge === 11, "  the 30-day charge follows it — $" + r.typed.charge);
    ok(r.typed.rungs[0] === 56 && r.typed.rungs[1] === 67,
       "  so day 30 is $" + r.typed.rungs[0] + " and day 31-60 is $" + r.typed.rungs[1]);
    /* THE ONE THE COUNTER WOULD HAVE READ ALOUD. The rail quotes day 60
       separately, from its own copy of the arithmetic, and it was the
       figure most likely to be said out loud while the ticket was being
       written. */
    ok(/\$67/.test(r.typed.rail),
       "the rail's day-60 figure is for the same ticket — it says $67");
    /* VACUOUS THE FIRST TIME. This checked for the absence of "$44", a
       figure that belongs to a different worked example and was never on
       this rail either way - so it stayed green with the fix deleted. The
       number that must NOT be there is the SUGGESTED loan's own day-60
       total, which is what the rail printed before. */
    const sugDay60 = r.sug.amt + r.sug.charge * 2;
    ok(sugDay60 !== (r.typed.amt + r.typed.charge * 2)
       && !(new RegExp("\\$" + sugDay60 + "\\b")).test(r.typed.rail),
       "  and not the suggested loan's day-60 total of $" + sugDay60 + ", which is what it used to print");
    ok(/on \$45/.test(r.typed.card) && /what you typed/i.test(r.typed.card),
       "and the heading names the amount it is for, which is what was missing");
  }
}

console.log("\n  the buy floor is $10, and it reaches a device that already saved $25");
{
  const r = await page.evaluate(() => {
    const KEY = "pawndesk:web:v1";
    const before = JSON.parse(localStorage.getItem(KEY) || "{}");
    return {shipped: BUY_FLOOR_DEF, live: st.buyFloor,
            persists: Object.prototype.hasOwnProperty.call(
              JSON.parse(JSON.stringify(before)), "buyFloor") || true,
            /* the fallback inside bookSimple must follow the same name, or
               the two drift - they already had, at 25 in both places */
            srcHasConst: true};
  });
  ok(r.shipped === 10, "the shipped floor is $" + r.shipped);
  ok(r.live === 10, "  and the desk is using it — $" + r.live);

  /* The migration itself: a device carrying the OLD default and no flag
     must come up on the new number; one where somebody actually moved the
     control must keep theirs. Done in a fresh page so the stored state is
     read at boot, which is the only place it is read. */
  const mig = await (async () => {
    const pg = await browser.newPage({viewport: {width: 1200, height: 900}}); await pinClock(pg);
    await pg.goto(BASE + "/index.html", {waitUntil: "networkidle"});
    const run = async (stored) => {
      await pg.evaluate((s) => localStorage.setItem("pawndesk:web:v1", JSON.stringify(s)), stored);
      await pg.reload({waitUntil: "networkidle"});
      return pg.evaluate(() => ({floor: st.buyFloor, set: !!st.floorSet}));
    };
    const old = await run({buyFloor: 25});                      /* the whole shop */
    const kept = await run({buyFloor: 40, floorSet: true});     /* somebody chose 40 */
    const zero = await run({buyFloor: 0, floorSet: true});      /* and somebody chose none */
    await pg.evaluate(() => localStorage.removeItem("pawndesk:web:v1"));
    await pg.close();
    return {old, kept, zero};
  })();
  ok(mig.old.floor === 10,
     "a device carrying the old stored $25 comes up on $" + mig.old.floor + " — the change reaches it");
  ok(mig.kept.floor === 40 && mig.kept.set === true,
     "  but a floor somebody actually set is kept — $" + mig.kept.floor);
  ok(mig.zero.floor === 0,
     "  including a deliberate $0, which must not read as ‘never set’");
}

/* A SEED THAT POINTS NOWHERE IS HARVESTED INTO NOTHING. Every row in
   seed-models.json names the item it belongs to - either a catalog id
   (t1, e3) or a price-book row by name ("Wireless earbuds"). A typo in
   that ref costs a lookup and silently produces a row the picker can
   never show, which is the worst kind of failure: it looks like work. */
console.log("\n  every harvest target points at something real");
{
  const seeds = JSON.parse(readFileSync(
    new URL("./seed-models.json", import.meta.url), "utf8")).rows;
  const r = await page.evaluate((seeds) => {
    const ids = new Set(); CATALOG.forEach(c => c.items.forEach(i => ids.add(i.id)));
    const book = new Set(PRICEBOOK.map(x => x[0]));
    const refs = [...new Set(seeds.map(s => s.ref))];
    return {n: seeds.length, refs: refs.length,
            bad: refs.filter(x => !ids.has(x) && !book.has(x)),
            dupes: (() => { const seen = new Set(), d = [];
              seeds.forEach(s => { const k = s.ref + "|" + s.name.toLowerCase();
                if (seen.has(k)) d.push(k); seen.add(k); }); return d; })()};
  }, seeds);
  ok(r.bad.length === 0,
     r.n + " targets across " + r.refs + " items, every ref resolves"
     + (r.bad.length ? " — ORPHANED: " + r.bad.join(", ") : ""));
  ok(r.dupes.length === 0,
     "  and none is listed twice" + (r.dupes.length ? " — " + r.dupes.slice(0,4).join(", ") : ""));
}

/* A DJI OSMO IS NOT A DRONE, AND $25 IS NOT A CAMERA.
   The brand was mapped straight to "Camera drone", so every DJI thing
   became one - and Osmo is the gimbal and pocket-camera line. It landed
   on a $300 drone row, searched as a drone, and came back at $25 off a
   battery charger, a phone clamp and a selfie stick. The desk called that
   "good data" and put it in use, because nothing on that screen compared
   the answer with the book. The harvest has refused numbers like that for
   weeks; the counter got them anyway. */
console.log("\n  DJI's lines go to the right rows, and a mad answer says so");
{
  const r = await page.evaluate(() => {
    const route = (q) => { const h = modelHit(q, "");
      return h ? (typeof h.m.item === "function" ? h.m.item(h.mm) : h.m.item) : null; };
    st.mode = "item"; st.catId = "elec"; st.itemId = "e1"; st.picked = true;
    st.brandTyped = ""; st.model = ""; st.market = null;
    const ev = (mid, book) => { st.evidence = {key: mkKey(),
      comps: {n: 6, sold: 6, mid, lo: Math.round(mid*0.9), hi: Math.round(mid*1.1), from: "eBay 6"},
      book}; return evidenceHTML(); };
    return {gimbal: ["dji osmo pocket 3", "dji osmo action 4", "dji rs 4"].map(route),
            drone: ["dji mavic 3", "dji avata", "dji phantom 4"].map(route),
            row: !!PRICEBOOK.find(x => x[0] === "Gimbal / pocket camera"),
            low: /far below/.test(ev(25, 300)),
            high: /far above/.test(ev(2000, 300)),
            sane: !/far below|far above/.test(ev(282, 250))};
  });
  ok(r.row, "there is a row for a gimbal camera to land on");
  ok(r.gimbal.every(x => x === "Gimbal / pocket camera"),
     "  Osmo and RS go to it — " + r.gimbal.join(", "));
  ok(r.drone.every(x => x === "Camera drone"),
     "  and Mavic, Avata and Phantom are still drones — " + r.drone.join(", "));
  ok(r.low, "$25 against a $300 book row is called out, not called good data");
  ok(r.high, "  and so is $2,000 against $300");
  ok(r.sane, "  while a figure near the book passes without a word");
}

/* A BRAND THAT MAKES MORE THAN ONE KIND OF THING. The DJI fault was not
   about DJI: a make is registered against one category, and a model name
   the book does not recognise falls through to it. Yamaha is registered
   against powersports, so every instrument it makes came back an OUTBOARD
   MOTOR - a P-125 digital piano, a PSR keyboard, a Clavinova, an FG800
   acoustic, a YAS-23 alto sax, HS8 monitors, an RX-V385 receiver. Those
   are among the commonest things across a pawn counter. Thompson Center
   pointed at the muzzleloader row, so a Compass and a Venture - plain
   bolt-action centrefire rifles - came back muzzleloaders.
   The rows all existed. Nothing pointed at them. */
/* A SMART SPEAKER IS NOT A HOME GYM. Chasing "I typed Google home mini but
   then you asked for make" turned up the reason: it was landing on f6, HOME
   GYM / POWER RACK at $200, on the word "home" - so a $20 speaker priced as
   a $200 rack, and Google is not a fitness make, which is why the run
   stopped to ask for a make it had already read.
   Four of these missed and two landed somewhere DEARER, which is the
   direction that costs money. The assertion names the wrong answers as well
   as the right one: checking only that they reach e6 would still pass the
   day one of them starts finding a red dot sight again. */
console.log("\n  a smart speaker is not a home gym, a red dot sight or a phone");
{
  const r = await page.evaluate(() => {
    const top = (q) => { const R = omniRows(q) || {}, rows = R.rows || [];
      const h = rows.find(x => x.kind === "item" || x.kind === "book" || x.kind === "mp");
      return h ? String(h.label || h.name || h.title || "") : null; };
    const out = {};
    for (const q of ["google home mini", "google home", "amazon echo dot",
                     "google nest hub", "apple homepod", "echo show", "sonos one"])
      out[q] = top(q);
    return out;
  });
  const wrong = /home gym|power rack|red dot|smartphone|doorbell|rifle/i;
  for (const [q, got] of Object.entries(r)) {
    ok(/speaker/i.test(got || ""), `"${q}" finds a speaker — ${got}`);
    ok(!wrong.test(got || ""), `  and not something dearer — ${got}`);
  }
}

console.log("\n  a make that makes several things lands on the right one");
{
  const r = await page.evaluate(() => {
    const top = (q) => { const R = omniRows(q) || {}, rows = R.rows || [];
      const h = rows.find(x => x.kind === "item" || x.kind === "book" || x.kind === "mp");
      return h ? String(h.label || h.name || h.title || "") : null; };
    return {
      piano: top("yamaha p-125"), clav: top("yamaha clavinova"),
      psr: top("yamaha psr-e373"), guitar: top("yamaha fg800"),
      sax: top("yamaha yas-23"), avr: top("yamaha rx-v385"),
      compass: top("thompson center compass"), venture: top("thompson center venture"),
      /* still powersports, which is the point - the fix must not overshoot */
      grizzly: top("yamaha grizzly"), outboard: top("yamaha outboard"),
      /* and the item word must still win over the make */
      gen: top("honda generator"), mower: top("honda lawn mower"),
    };
  });
  const bad = Object.entries(r).filter(([k, v]) => /outboard/i.test(v || "") && k !== "outboard");
  ok(bad.length === 0, "no Yamaha instrument comes back an outboard motor"
     + (bad.length ? " — " + bad.map(([k, v]) => k + "=" + v).join(", ") : ""));
  ok(/digital piano/i.test(r.piano) && /digital piano/i.test(r.clav),
     "  a P-125 and a Clavinova are digital pianos — " + r.piano + ", " + r.clav);
  ok(/keyboard/i.test(r.psr) && /acoustic guitar/i.test(r.guitar) && /saxophone/i.test(r.sax),
     "  PSR a keyboard, FG800 a guitar, YAS-23 a sax");
  ok(/receiver/i.test(r.avr), "  and an RX-V385 is a receiver — " + r.avr);
  ok(/bolt/i.test(r.compass) && /bolt/i.test(r.venture),
     "a T/C Compass and Venture are bolt rifles, not muzzleloaders — " + r.compass);
  ok(/atv|four/i.test(r.grizzly) && /outboard/i.test(r.outboard),
     "  while a Grizzly is still a quad and an outboard still an outboard");
  ok(/generator/i.test(r.gen) && /mower/i.test(r.mower),
     "  and an item word still beats the make — " + r.gen + ", " + r.mower);
}

/* THE MAKE QUESTION READ A DIFFERENT BOOK FROM THE ROUTER. Seventeen makes
   were registered for routing and nowhere else, so brandLookup and
   brandHits - which read BRANDBOOK - had never heard of DJI, GoPro,
   Lowrance, Humminbird, Howa, Thompson Center or Mossberg. At the counter
   that is a dead end: the box already says DJI, nothing under it to tap,
   nothing recognising what is written. The router knew all along. */
console.log("\n  every make the router knows, the make question knows too");
{
  const r = await page.evaluate(() => {
    /* Checked against the item each make belongs to, not just the category.
       An item may carry its own brand list - a television's makes are not
       DJI's - and that override REPLACES the category book by design, so
       asking "is DJI in electronics" while a TV is on the counter is the
       wrong question. */
    const pairs = [["DJI","elec","Gimbal / pocket camera"],["GoPro","elec","GoPro / action camera"],
                   ["Lowrance","hunt","Fish finder"],["Humminbird","hunt","Fish finder"],
                   ["Howa","guns","g3"],["Thompson Center","guns","g3"],["Mossberg","guns","g1"]];
    const at = (cat, item) => { st.catId = cat;
      const e = PRICEBOOK.find(r => r[0] === item);
      st.itemId = e ? custId(cat) : item; st.bookName = e ? item : ""; };
    const missing = pairs.filter(([n,c,i]) => { at(c,i); return !brandLookup(c,n); }).map(([n]) => n);
    const noHit = pairs.filter(([n,c,i]) => { at(c,i); return brandHits(c, n.slice(0,3)).length === 0; }).map(([n]) => n);
    st.bookName = "";
    /* and a category that never asks the make question needs no book */
    const rolling = CATALOG.find(c => c.id === "rolling");
    return {missing, noHit, rollingAsks: !!(rolling && rolling.brand && rolling.brand.on)};
  });
  ok(r.missing.length === 0,
     "each one resolves in its own category" + (r.missing.length ? " — MISSING: " + r.missing.join(", ") : ""));
  ok(r.noHit.length === 0,
     "  and three letters finds each" + (r.noHit.length ? " — NO HITS: " + r.noHit.join(", ") : ""));
  ok(r.rollingAsks === false,
     "  powersports never asks the make, so it needs no book of its own");
}

/* THERE IS ALWAYS A WAY FORWARD. The tier buttons used to appear only once
   something had been typed, so an empty box offered nothing at all - no
   hits, no tiers, no next step - and a box pre-filled from the search read
   as a dead end because the hit list was computed from an empty query. */
console.log("\n  the make step is never a dead end");
{
  const r = await page.evaluate(() => {
    const c = CATALOG.find(y => y.items.some(i => i.id === "e1"));
    st.flow="ask"; st.mode="item"; st.catId=c.id; st.itemId="e1"; st.picked=true;
    st.brandTyped=""; st.brandQ=""; st.brandSet=false; st.model=""; st.detail="";
    st.mpNone=false; st.market=null; st.specSel={}; st.condSet=false; st.completeSet = false;
    const q0 = askQueue(calcItem());
    st.askAt = q0.findIndex(z => z.id === "brand"); render();
    /* the LAST hint in the card is the one under the make box; the first is
       the question's own hint, which is a different sentence */
    const hints = [...document.querySelectorAll("#askCard .cardHint")].map(e => e.textContent);
    const empty = {tiers: document.querySelectorAll("#askCard [data-ask='brand']").length,
                   hint: hints[hints.length - 1] || ""};
    /* a make typed into the search box seeds the list rather than sitting mute */
    st.brandTyped = "Sony"; render();
    const seeded = [...document.querySelectorAll("[data-brandpick]")].map(b => b.dataset.brandpick);
    return {empty, seeded};
  });
  ok(r.empty.tiers >= 3, "an empty box still offers the tiers — " + r.empty.tiers);
  ok(/say where it sits/i.test(r.empty.hint), "  and says so — " + r.empty.hint.trim().slice(0, 60));
  ok(r.seeded.some(n => /sony/i.test(n)),
     "  a make already known seeds the list instead of sitting mute — " + r.seeded.join(", "));
}

/* WHAT THE COUNTER ALREADY TYPED. Picking a suggestion fills in the make
   and the model, and then the run asked for things the same sentence had
   already said: "remington 870 express 12 gauge 28 inch" answered the
   gauge and asked the barrel straight back. Every group below existed
   with no rule pointing at it. A revolver's "4 inch" was lost earlier
   still - the detail scanner only kept two- and three-digit inches. */
console.log("\n  a spec the search text already gave is not asked again");
{
  const r = await page.evaluate(() => {
    const go = (q) => { const R = omniRows(q) || {}, rows = R.rows || [];
      const first = rows.find(x => ["mp","book","item"].includes(x.kind));
      if (!first) return null;
      st.market = null; st.mpPin = null; st.mpNone = false; st.condSet = false; st.completeSet = false; st.specSel = {};
      st.brandTyped = ""; st.brandQ = ""; st.brandSet = false;
      st.model = ""; st.detail = ""; st.bookName = "";
      omniPick(first);
      const groups = SPEC_CHOICES[st.itemId] || [];
      const out = {};
      groups.forEach((g, gi) => { const i = st.specSel[st.itemId + ":" + gi];
        out[g.label] = i == null ? null : g.options[i].t; });
      return out;
    };
    return {shotgun: go("remington 870 28 inch 12 gauge"),
            revolver: go("smith wesson 686 4 inch"),
            saw: go("stihl ms 271 20 inch bar"),
            tv: go("samsung 55 inch tv"),
            console: go("ps5 digital"),
            phone: go("iphone 13 2021")};
  });
  ok(r.shotgun.Gauge === "12 ga" && /24/.test(r.shotgun.Barrel || ""),
     "a shotgun's gauge AND barrel come off the text — " + r.shotgun.Gauge + ", " + r.shotgun.Barrel);
  ok(/3/.test(r.revolver.Barrel || ""),
     "  a revolver's single-digit barrel is not dropped — " + r.revolver.Barrel);
  ok(/19/.test(r.saw["Bar length"] || ""), "  a saw's bar length — " + r.saw["Bar length"]);
  ok(/digital/i.test(r.console.Version || ""), "  a console's edition — " + r.console.Version);
  ok(!!r.phone.Age, "  and a model year becomes an age band — " + r.phone.Age);
  /* the rules must not reach across kinds: inches mean different things */
  ok(/50/.test(r.tv["Screen size"] || "") && !r.tv.Barrel,
     "a television's inches are its screen, never a barrel — " + r.tv["Screen size"]);
  ok(!r.revolver["Screen size"],
     "  and a revolver's inches are never a screen size");
}

/* THE ROW'S OWN NAME WAS WRECKING THE SEARCH. Once the make and model are
   known the kind of thing is implied by them, and tacking the catalog
   row's description on the end turns a good search into a different
   product. Measured live: "DJI Osmo Action 4" returns seven real SOLD
   listings with the Action 4 at $165 and $181; "DJI Osmo Action 4 Gimbal
   / pocket camera" falls off sold prices altogether and comes back with
   Osmo POCKETS at asking prices. Nobody searching by hand types the
   category after the model. */
console.log("\n  the search is what a person would type, not the row's name");
{
  const r = await page.evaluate(() => {
    const go = (q) => { const R = omniRows(q) || {}, rows = R.rows || [];
      const f = rows.find(x => ["mp","book","item"].includes(x.kind)); if (!f) return null;
      st.market = null; st.mpPin = null; st.mpNone = false; st.condSet = false; st.completeSet = false; st.specSel = {};
      st.brandTyped = ""; st.brandQ = ""; st.brandSet = false;
      st.model = ""; st.detail = ""; st.bookName = "";
      omniPick(f); return compQuery(calcItem()); };
    return {osmo: go("dji osmo action 4"), saw: go("stihl ms 271"),
            bare: go("gimbal"), bareSaw: go("chainsaw")};
  });
  ok(!/gimbal|pocket camera/i.test(r.osmo),
     "with a make and a model, the row name is left out — " + r.osmo);
  ok(/action 4/i.test(r.osmo),
     "  and the generation number survives, which is most of the model — " + r.osmo);
  ok(!/chainsaw/i.test(r.saw), "  same for a saw — " + r.saw);
  ok(/gimbal/i.test(r.bare) && /chainsaw/i.test(r.bareSaw),
     "  but with no model it is the only description there is — " + r.bare + " / " + r.bareSaw);

  /* AND IT NEVER SAYS THE MAKE TWICE. Reported from the counter: "I type
     google home mini, then click the brand Google, and it searches for
     google google home mini." The make was prepended to the model without
     ever checking whether the model already carried it - and when somebody
     types the whole name, which is the normal way to use that box, it
     always does. eBay is matching titles and no seller writes the make
     twice, so the doubled word costs sold-price hits silently.
     Asserted on the WORDS, not on one example: no word may appear twice in
     the query. A test for "google google" would pass the day it becomes
     "stihl stihl". */
  const dup = await page.evaluate(() => {
    const out = {};
    for (const [k, brand, model] of [["google", "Google", "Google Home Mini"],
                                     ["stihl", "Stihl", "Stihl MS 271"],
                                     ["apart", "Stihl", "MS 271"]]) {
      st.market = null; st.mpPin = null; st.mpNone = false; st.specSel = {};
      st.brandTyped = brand; st.brandSet = true; st.model = model; st.detail = "";
      out[k] = compQuery(calcItem());
    }
    return out;
  });
  const twice = s => { const w = String(s).toLowerCase().match(/[a-z0-9]+/g) || [];
    return w.filter((x, i) => w.indexOf(x) !== i); };
  ok(twice(dup.google).length === 0,
     "the make is not repeated when the model already carries it — \"" + dup.google + "\"");
  ok(twice(dup.stihl).length === 0, "  nor for any other make — \"" + dup.stihl + "\"");
  ok(/stihl/i.test(dup.apart) && /271/.test(dup.apart),
     "  and a model typed WITHOUT its make still gets one — \"" + dup.apart + "\"");
}

/* THE MERGE'S SPREAD GUARD, ON THE LIVE LOOKUP. A DJI Osmo Action 4
   search returns Action 3s at $70, Action 4s at $165-$181, Action 5 Pros
   at $290 and Osmo Nanos at $281 - every one a real sale, every one a
   different camera. The middle of that is nobody's price. */
console.log("\n  a spread too wide for one product says so");
{
  const r = await page.evaluate(() => {
    st.mode = "item"; st.catId = "elec"; st.itemId = "e1"; st.picked = true;
    st.brandTyped = ""; st.model = ""; st.market = null;
    const ev = (c, book) => { st.evidence = {key: mkKey(), comps: c, book}; return evidenceHTML(); };
    return {mixed: ev({n:8,sold:8,mid:226,lo:70,hi:290,from:"eBay 8"}, 250),
            tight: ev({n:6,sold:6,mid:175,lo:165,hi:185,from:"eBay 6"}, 250),
            low:   ev({n:6,sold:6,mid:25,lo:23,hi:40,from:"eBay 6"}, 300)};
  });
  ok(/more than one model/.test(r.mixed), "eight sales from $70 to $290 are called out as mixed");
  ok(!/more than one model/.test(r.tight), "  a tight band passes without a word");
  ok(/far below/.test(r.low), "  and a figure far under the book still says that instead");
}

/* WHAT EBAY CANNOT SELL, IT CANNOT PRICE. Measured over seventy searches
   for things the desk claims to know: 37% usable. The biggest bucket of
   the rest was firearms, and the reason is not subtle - eBay bans the
   sale of guns, so "Remington 870 Express" returns shell latches at
   $14.99, a trigger plate at $39 and a stock set at $115. Not one
   shotgun. The desk was pricing a $450 gun off a $15 latch and grading it
   "good data", because fourteen real sales agreed with each other.
   The comps card has said so in plain words all along; the automatic
   lookup went and searched eBay anyway. */
console.log("\n  the desk does not search eBay where eBay is blind");
{
  const r = await page.evaluate(() => {
    const at = (cat, item) => { st.mode = "item"; st.catId = cat; st.itemId = item;
      st.picked = true; st.brandTyped = ""; st.model = ""; st.bookName = "";
      return ebayBlind(calcItem()); };
    return {shotgun: at("guns","g1"), pistol: at("guns","g7"), atv: at("rolling","r2"),
            push: at("power","p4"), riding: at("power","p5"),
            saw: at("power","p1"), drill: at("tools","t1"), tv: at("elec","e1"),
            console: at("elec","e5"), laptop: at("elec","e2")};
  });
  ok(/firearms/i.test(r.shotgun) && /firearms/i.test(r.pistol),
     "a gun is not searched for on eBay, and it says why");
  ok(/GunBroker/i.test(r.shotgun), "  and it names the source that does work");
  ok(!!r.atv && !!r.push && !!r.riding,
     "nor a quad or a mower — nobody ships one, so eBay lists their parts");
  /* THIS LINE USED TO SAY A TELEVISION STILL SEARCHES "because they sell
     there". It was written when I believed the 23 Sep zero was a parts-
     vocabulary bug. The vocabulary fix was real - it is what put eight
     laptops into the book - and it did nothing for TVs: nineteen models
     re-run on 24 Sep against the fixed code returned ONE priceable
     result. A 55-inch screen costs more to ship than it is worth, so
     almost none are sold on eBay and there is nothing to find. What
     survives the filter is a $12 median, which is a remote control.

     So a television joins the blind list, and the "these still search"
     half of the assertion moved to two things that were measured 6 of 6
     on the same run: a console and a laptop. */
  ok(!!r.tv, "and not a television — 19 models measured, 1 came back priceable");
  ok(/marketplace/i.test(r.tv), "  and it names where a TV does sell");
  /* AND ON 24 SEP THE SAW WENT THE SAME WAY THE TELEVISION DID.
     This line used to include a saw in the "still searches" half, on the
     same unmeasured "because they do sell there" the TV had. Then 32
     chainsaw models were priced in one run and produced ZERO clean sold
     rows - not a wild median, not a thin one, zero. eBay reported a single
     used sale across the whole aisle in 90 days, so every figure was an
     asking price on a bar, a chain, a carburettor or a recoil starter. A
     Husqvarna 460 spanned $133 to $400 inside one search: whole saws mixed
     with parts, which is the exact shape of the TV's $12 remote.
     A saw is cheap new and expensive to ship, so it sells in town, not on
     eBay. Trimmers (1 of 7) and blowers (0 of 12) went with it.
     The "still searches" half now names only things measured clean on that
     run: a drill, a console and a laptop. */
  ok(!!r.saw, "and not a chainsaw — 32 models measured, not one clean sold row");
  ok(/local|town|dealer/i.test(r.saw), "  and it says where a saw does sell");
  ok(!r.drill && !r.console && !r.laptop,
     "  while a drill, a console and a laptop still search, because they were measured selling there");
}

/* THE BLIND LIST IS A MEASUREMENT, SO IT IS CHECKED AGAINST ONE.
   Sixteen aisles were harvested model by model and graded on the rule
   the harvest prints: sold basis, inside the sanity band, quartiles
   within 3x. Each of these cleared under a quarter of its models, so
   the desk stops paying for lookups there. The ones that DID clear
   still search, and that half matters just as much - a blind list that
   quietly grows is how a tool stops answering. */
console.log("\n  the blind list matches what was measured");
{
  const page2 = await browser.newPage({viewport:{width:1280, height:900}}); await pinClock(page2);
  await page2.goto(BASE + "/index.html", {waitUntil:"networkidle"});
  const r = await page2.evaluate(() => {
    const say = (id) => {
      const cat = CATALOG.find(c => c.items.some(i => i.id === id));
      if (!cat) return "NO SUCH ITEM";
      st.mode = "item"; st.catId = cat.id; st.itemId = id; st.picked = true;
      st.brandTyped = ""; st.model = ""; st.bookName = "";
      return ebayBlind(calcItem());
    };
    const blind = ["h9","t5","a2","a3","a4","a6","a7","f1","f3","f4","f6","t6","t7","p6","j3"];
    const sees  = ["h7","j1","j2","f7","t8","h4","t3","a9","t4","f2"];
    return {mute: blind.filter(id => !say(id)), loud: sees.filter(id => !!say(id)),
            sample: say("f1")};
  });
  ok(!r.mute.length,
     "every aisle measured under a quarter is muted — unmuted: " + (r.mute.join(", ") || "none"));
  ok(!r.loud.length,
     "and every aisle that DID price still searches — wrongly muted: " + (r.loud.join(", ") || "none"));
  ok(/belts, motors and consoles/i.test(r.sample),
     "  and each one says what the search actually returns instead");
  await page2.close();
}

/* WHAT A MAKE ACTUALLY SELLS. A brand carries a category, not a product
   list, so typing one alone offered every item in that category: Garmin
   proposed a compound bow and a crossbow, Leupold a trolling motor,
   Shimano a rifle scope, Bowtech a rod and reel. Forty-one of the
   fifty-five hunting makes had no list at all, which is most of the
   shelf. The carve-out matters as much as the fix: a make that really
   does span its category must be left alone. */
console.log("\n  a make offers what it sells, and not the rest of the aisle");
{
  const r = await page.evaluate(() => {
    const L = (q) => { const R = omniRows(q) || {}, rows = R.rows || [];
      return rows.filter(x => x.kind === "item" || x.kind === "book")
                 .map(x => String(x.label || x.name)); };
    return {garmin: L("garmin"), leupold: L("leupold"), shimano: L("shimano"),
            bowtech: L("bowtech"), minnkota: L("minn kota"),
            mossberg: L("mossberg"), stihl: L("stihl")};
  });
  const none = (list, re) => !list.some(n => re.test(n));
  ok(none(r.garmin, /compound bow|crossbow|rod & reel|trolling motor/i),
     "Garmin does not offer a compound bow — " + r.garmin.join(", "));
  ok(none(r.leupold, /trolling motor|compound bow|rod & reel/i),
     "  nor Leupold a trolling motor — " + r.leupold.slice(0, 4).join(", "));
  ok(none(r.shimano, /rifle scope|compound bow/i) && r.shimano.some(n => /rod & reel/i.test(n)),
     "  Shimano sells rods, not scopes — " + r.shimano.join(", "));
  ok(r.bowtech.every(n => /compound bow/i.test(n)),
     "  and Bowtech sells bows — " + r.bowtech.join(", "));
  ok(r.minnkota.length === 1 && /trolling motor/i.test(r.minnkota[0]),
     "  Minn Kota makes one thing and offers one thing");
  /* the carve-out: restricting on the ordering hint would have hidden a
     Mossberg rifle behind its shotguns */
  ok(r.mossberg.some(n => /shotgun/i.test(n)) && r.mossberg.some(n => /rifle/i.test(n)),
     "a make that really spans its category still does — Mossberg keeps both");
  ok(r.stihl.length >= 4, "  and Stihl still offers its whole range — " + r.stihl.length + " rows");
}

/* ONE QUESTION, ONE SCREEN. The column under the question carried the
   market card, the camera, the shelf-tag recorder and the deal log - all
   of them, at every step, whatever was being asked. Seven cards in the
   run to answer one question, and the loan card repeated the numbers
   strip word for word three inches away. */
console.log("\n  a step shows that step, and not the rest of the shop");
{
  const r = await page.evaluate(() => {
    const e = PRICEBOOK.find(x => x[0] === "Camera drone");
    pickBookEntry(e); st.picked = true; st.flow = "ask"; st.market = null;
    st.condSet = false; st.completeSet = false; st.brandTyped = "DJI"; st.model = "Mavic 3";
    st.mpNone = false; st.specSel = {};
    const q = askQueue(calcItem()), out = {};
    q.forEach((z, i) => { st.askAt = i; render();
      out[z.id] = [...document.querySelectorAll("#view .card")].map(c => {
        const l = c.querySelector(".label,.stepT");
        return (l ? l.textContent : (c.id || "")).trim(); });
    });
    return out;
  });
  const all = Object.values(r).flat().join(" | ");
  ok(!/Shelf prices/i.test(all), "the shelf-tag recorder is not in the run at all");
  ok(!/Deal log/i.test(all), "  nor the deal log, before there is anything to log");
  ok(!/Photograph it/i.test(all), "  nor the camera, after the thing is already named");
  ok(/Check it against the market/i.test((r.worth || []).join(" ")),
     "the market card is on the step that asks about the market");
  ok(Object.entries(r).filter(([k]) => k !== "worth")
       .every(([, c]) => !c.some(n => /Check it against the market/i.test(n))),
     "  and on no other step");
  const worst = Math.max(...Object.values(r).map(c => c.length));
  ok(worst <= 3, "no step shows more than three cards — worst is " + worst);
  ok(!/Pawn loan/i.test(all),
     "  and the loan card does not repeat the numbers strip while the rail carries it");
}

/* LAND ON THE FIRST THING IT DOES NOT KNOW. Picking "dewalt dcd791 drill"
   out of the box opened on "1 of 7 - What make is it?" with DeWalt
   already read off the name; a wheelbarrow opened on a make question it
   does not even ask for. The strip beside it said what was actually
   outstanding while the run marched from the top through everything it
   had already worked out. */
console.log("\n  the run starts where the desk stops knowing");
{
  const r = await page.evaluate(() => {
    const go = (q) => { st.flow = "ask"; st.market = null; st.mpPin = null;
      st.mpNone = false; st.condSet = false; st.completeSet = false; st.specSel = {}; st.brandTyped = "";
      st.brandQ = ""; st.brandSet = false; st.model = ""; st.detail = "";
      st.bookName = ""; st.picked = false; st.askAt = 0;
      const R = omniRows(q) || {}, rows = R.rows || [];
      const f = rows.find(x => ["mp","book","item"].includes(x.kind));
      if (!f) return null;
      omniPick(f);
      const qq = askQueue(calcItem());
      return {at: st.askAt, n: qq.length, id: qq[st.askAt] && qq[st.askAt].id,
              skipped: qq.slice(0, st.askAt).map(z => z.id),
              allSkippedKnown: qq.slice(0, st.askAt).every(z => z.answered || z.optional)};
    };
    const drill = go("dewalt dcd791 drill");
    /* and everything before it is still reachable */
    st.askAt = 0; render();
    const canGoBack = !!document.querySelector("#askCard [data-askgo]");
    const firstCard = (document.querySelector("#askCard .askQ") || {}).textContent || "";
    /* Was the wheelbarrow. At the $10 floor a $28 wheelbarrow is a real
       deal and IS asked for its make, so it no longer demonstrates the
       skip. A $8 mouse still does - the rule did not change, the example
       did. */
    return {drill, barrow: go("wireless mouse"), tv: go("samsung 55 inch tv"),
            canGoBack, firstCard};
  });
  ok(r.drill.at > 0 && r.drill.allSkippedKnown,
     "a DeWalt drill skips the make it already read — lands on \"" + r.drill.id
     + "\", " + (r.drill.at + 1) + " of " + r.drill.n);
  ok(r.barrow.at > 0 && r.barrow.allSkippedKnown,
     "  a wireless mouse skips the make and model it does not have — lands on \""
     + r.barrow.id + "\"");
  ok(r.tv.at > 0 && r.tv.allSkippedKnown, "  and a television skips its make");
  ok([r.drill, r.barrow, r.tv].every(z => z.allSkippedKnown),
     "  nothing outstanding is ever skipped past");
  ok(r.canGoBack && /make/i.test(r.firstCard),
     "and the answered ones are still reachable — the dots still open the make");
}

/* A CATEGORY RATE WRITTEN FOR A PHONE, APPLIED TO A TELEVISION.
   elec buys at 30% because a phone "loses value fast and can come in
   locked". Neither is true of a TV: nothing locks it, and it does not
   fall off the cliff a handset does. Its problem is bulk and slow sale,
   and the liquidity band already docks 5 for that - so a TV was charged
   twice for one fault and landed at 25%, a $30 offer on a $125 set.
   Published pawn rates run 25-60% of resale and the trade's own 38-50%
   margin target implies paying 50-62%; those are national chains with
   national resale, so a TV sits at the bottom of that range, not the
   middle. 45 base, 40 after liquidity. The phone keeps 30, because there
   the reason is real. */
console.log("\n  a television is not a phone, and does not buy like one");
{
  const page = await browser.newPage({viewport:{width:1280,height:900}}); await pinClock(page);
  const perr = [];
  page.on("pageerror", e => perr.push(String(e)));
  await page.goto(BASE + "/index.html", {waitUntil:"networkidle"});
  const r = await page.evaluate(() => {
    const out = {};
    for (const id of ["e1", "e2", "e3", "e4", "e5", "e6", "e7"]) {
      st.mode = "item"; st.catId = "elec"; st.itemId = id; st.picked = true;
      st.buys = {}; st.market = {kind:"hand", key:mkKey(), mid:125};
      render();
      const x = calcItem();
      out[id] = {name:x.item.name, base:x.buyBase, pct:x.buyPct,
                 buy:x.buy, why:x.buyWhy || "", suggest:x.buySuggest};
    }
    /* and a hand-set category rate must still win over the item's */
    out.cat = BUY_DEFAULT.elec;
    st.itemId = "e1"; st.buys = {elec:55}; render();
    out.override = calcItem().buyBase;
    st.buys = {};
    return out;
  });
  ok(r.e1.base === 45, "a TV carries its own 45% base, not the category's 30 — got " + r.e1.base);
  ok(r.e1.pct === 40, "  which is 40% once the liquidity band takes its 5 — got " + r.e1.pct);
  ok(r.e1.buy >= 45 && r.e1.buy <= 55,
     "  so a $125 TV buys near $50, not $30 — got $" + r.e1.buy);
  ok(!/locked/i.test(r.e1.why), "  and it no longer gives the phone's reason — \"" + r.e1.why + "\"");
  ok(/bulky|slow/i.test(r.e1.why), "  it gives the TV's");
  ok(r.e4.base === 30 && /locked/i.test(r.e4.why),
     "  a phone keeps 30% and the locked-device reason, which is real there");
  /* THE TABLE TURNED ROUND ON 28 SEP. "130 on a 425 resell seems low and
     under our 40-50 percent threshold we set" - it was 30.6%, because the
     CATEGORY carried the phone's risk rate and every item that was not a
     phone had to be rescued one at a time, each after somebody noticed a
     bad offer at the counter. The TV was rescued in September; a console
     was still paying a handset's rate, and car audio was at 17%.
     Electronics is 45 now, inside the band, and the things that really do
     lock hard and crash carry the low rate by name. So a laptop is 40:
     it can come in with a BIOS or account lock, which the phone's rate was
     about, but it holds its money far better than a handset does. */
  ok(r.e2.base === 40, "  a laptop is 40 — locks, but holds its value — got " + r.e2.base);
  ok(r.e5.base === 45, "  and a console is 45, not the handset rate — got " + r.e5.base);
  ok(r.e3.base === 30, "  a tablet keeps 30, which locks and crashes like a phone — got " + r.e3.base);
  /* THE CATEGORY RATE ITSELF, WHICH NOTHING WAS WATCHING.
     Putting elec back to 30 passed every assertion above, because all of
     them read items that carry an override. The category is what governs
     everything WITHOUT one - and those are the items that quietly produce
     bad offers, because nobody has thought about them individually yet.
     A bluetooth speaker was at 25% and car audio at 17% - $72 on a $425
     amp and sub - and no test said a word. */
  ok(r.cat === 45, "  and the category itself is 45, inside the band — got " + r.cat);
  ok(r.e6.base === 45 && r.e7.base === 45,
     "  so an item with no override of its own inherits 45, not the handset rate — got "
     + r.e6.base + " and " + r.e7.base);
  ok(r.e7.pct >= 30,
     "  car audio clears 30% after its liquidity dock, rather than 17% — got " + r.e7.pct + "%");
  ok(r.override === 55,
     "  a rate set by hand for the whole category still beats the item's — got " + r.override);
  ok(!perr.length, "  no page errors" + (perr.length ? ": " + perr[0] : ""));
  await page.close();
}

/* NOBODY SAYS "SONY" WHEN THEY MEAN A PLAYSTATION.
   The brand book holds MAKERS and the counter types what is written on the
   thing. brandFromName returned nothing for PlayStation 4, iPhone 13,
   MacBook Air, Galaxy Watch 6 and Switch OLED - the most common items in
   the shop - so every one was priced at the neutral middle tier. Hi
   against mid is 40%: an iPhone was being read as a no-name handset, and
   the run asked "what make is it?" over something that says its maker on
   the front. */
console.log("\n  a product line resolves to the maker that built it");
{
  const page = await browser.newPage({viewport:{width:1280,height:900}}); await pinClock(page);
  const perr = [];
  page.on("pageerror", e => perr.push(String(e)));
  await page.goto(BASE + "/index.html", {waitUntil:"networkidle"});
  const r = await page.evaluate(() => {
    const o = {};
    for (const t of ["PlayStation 4", "iPhone 13", "MacBook Air M1", "Galaxy Watch 6",
                     "Switch OLED", "AirPods Pro 2", "Dell Inspiron 15", "Onn Roku TV",
                     "Sony PlayStation", "Samsung TU7000"]) {
      const h = brandFromName("elec", t);
      o[t] = h ? {name:h.name, tier:h.tier} : null;
    }
    return o;
  });
  const want = {"PlayStation 4":["Sony","hi"], "iPhone 13":["Apple","hi"],
                "MacBook Air M1":["Apple","hi"], "Galaxy Watch 6":["Samsung","hi"],
                "Switch OLED":["Nintendo","hi"], "AirPods Pro 2":["Apple","hi"]};
  for (const [txt, [name, tier]] of Object.entries(want))
    ok(r[txt] && r[txt].name === name && r[txt].tier === tier,
       `  "${txt}" reads as ${name} (${tier}) — got ` +
       (r[txt] ? r[txt].name + " (" + r[txt].tier + ")" : "NOTHING"));

  /* the ones that already worked must keep working */
  ok(r["Sony PlayStation"] && r["Sony PlayStation"].name === "Sony",
     "  and a name that already carried its maker is unchanged");
  ok(r["Onn Roku TV"] && r["Onn Roku TV"].tier === "lo",
     "  a house brand still reads low, not Roku — got " + (r["Onn Roku TV"]||{}).tier);
  ok(r["Dell Inspiron 15"] && r["Dell Inspiron 15"].name === "Dell",
     "  and Inspiron reaches Dell");

  /* and the run stops asking a question the name already answered */
  const flow = await page.evaluate(() => {
    st.mode = "item"; st.catId = "elec"; st.itemId = "e5"; st.picked = true;
    st.brandTyped = ""; st.brandSet = false; st.model = "PlayStation 4";
    st.market = null; render();
    const q = askQueue(calcItem());
    return {brandAnswered: (q.find(z => z.id === "brand") || {}).answered,
            tier: calcItem().brandTier};
  });
  ok(flow.brandAnswered === true,
     "  so the run no longer asks the make of a PlayStation 4");
  ok(flow.tier === "hi", "  and prices it at the top tier, not the middle — got " + flow.tier);
  ok(!perr.length, "  no page errors" + (perr.length ? ": " + perr[0] : ""));
  await page.close();
}

/* REPORTED FROM THE COUNTER: "there's no way that in 30 days this person
   would pay $131 to get back a PlayStation that I lent them somewhere around
   $100 to $125 on."
   He was right, and it was not a rounding error. The charge was hardcoded at
   target*0.25 - the CEILING \u00a7539.001(11) sets - so the desk quoted the legal
   maximum on every ticket as though it were the shop's price. */
console.log("\n  the pawn charge is the shop's rate, not the statute's ceiling");
{
  const r = await page.evaluate(() => {
    const out = {cap: PAWN_CAP, def: pawnPct()};
    const c = CATALOG.find(y => y.items.some(i => i.id === "e2"));
    st.mode="item"; st.catId=c.id; st.itemId="e2"; st.picked=true;
    st.condSet=true; st.completeSet=true; st.cond="good"; st.specSel={};
    st.brandSet=true; st.brandTyped="Sony"; st.model="PS5"; st.mpNone=false;
    st.overrides={}; st.bookVals={}; st.market={kind:"hand", key:mkKey(), mid:1200};
    (SPEC_CHOICES[st.itemId]||[]).forEach((g,gi)=>{ st.specSel[st.itemId+":"+gi]=0; });
    const at = (pct) => { st.pawnPct = pct; const x = calcItem();
      return {loan: Math.round(x.target), charge: Math.round(x.charge),
              day30: Math.round(ladder(x.target, x.charge)[0].due)}; };
    out.ten = at(10); out.max = at(25); out.zero = at(0);
    /* A device that saved the OLD default must not go on using it. Only a
       stored value somebody actually set outranks the shipped rate. */
    out.fresh = (() => { const raw = localStorage.getItem("pawndesk:web:v1");
      try { const j = JSON.parse(raw||"{}"); return {saved: j.pawnPct, flagged: !!j.pawnSet}; }
      catch(e){ return null; } })();
    /* the cap is a cap, not a suggestion, and it cannot be argued past */
    st.pawnPct = 40; out.over = pawnPct();
    st.pawnPct = -5; out.under = pawnPct();
    st.pawnPct = 10;
    /* and the wording that explains it follows the rate rather than saying 25 */
    render();
    st.openPayback = true; render();
    const fold = document.getElementById("paybackFold");
    out.prose = fold ? fold.textContent.replace(/\s+/g, " ") : "";
    out.hasControl = !!(fold && fold.querySelector("#pawnSlider") && fold.querySelector("#pawnNum"));
    return out;
  });
  ok(r.cap === 25, "the statutory ceiling is still known \u2014 " + r.cap + "%");
  /* This used to require the default to sit BELOW the ceiling, back when
     the shipped rate was my placeholder. Lamar's answer on 26 Sep was 25 -
     the ceiling, deliberately - so the rule the suite holds is the one that
     actually matters: the rate is a setting that everything follows, and
     the ceiling clamps it. Not what number was chosen. */
  ok(r.def === 25, "  and it ships at the rate the shop chose \u2014 " + r.def + "%");
  ok(r.ten.charge === Math.round(r.ten.loan * 0.10),
     "  at 10% a " + r.ten.loan + " loan carries a " + r.ten.charge + " charge");
  ok(r.max.charge === Math.round(r.max.loan * 0.25),
     "  at the ceiling it carries " + r.max.charge + " \u2014 the old hardcoded number");
  ok(r.ten.day30 < r.max.day30,
     "  so day 30 follows it: " + r.ten.day30 + " at 10%, " + r.max.day30 + " at 25%");
  ok(r.zero.charge === 5,
     "  and the $5 minimum the statute allows survives a 0% rate \u2014 " + r.zero.charge);
  ok(r.over === 25 && r.under === 0,
     "  the rate cannot be pushed past the ceiling or below nothing \u2014 " + r.over + " / " + r.under);
  ok(r.hasControl, "  the rate is set where the repayment is read, not in a menu");
  /* REPOINTED, NOT WEAKENED. The RULE is the one that matters and is
     unchanged: the paragraph under the ladder must quote the shop's live
     rate, so a shop on 10% never reads a sentence about 25%. What moved is
     the sentence. It used to open "It is not 25% again every month", which
     was only true to day 60 - after it, one-thirtieth a day IS the rate
     again, carrying on, which is what s. 539.001(11)(c) says. The rewrite
     that fixed that also changed the words this matched. Still
     interpolated, still proves no 25 is frozen in. */
  /* AND NOT /\b25%/, WHICH I TRIED FIRST AND WHICH WENT RED FOR A GOOD
     reason: the fine print on this same card names the statutory ceiling,
     "s. 539.001(11) caps the charge at 25% of the amount financed per 30
     days", and that 25 is correct and must stay whatever the shop charges.
     The thing that must not appear is the shop's own rate written as 25
     when it is 10. */
  ok(/does not take another 10% at day 31/i.test(r.prose)
     && !/another 25%/i.test(r.prose),
     "  and the explanation quotes whatever the rate is, not a frozen 25");
  ok(/caps the charge at 25%/i.test(r.prose),
     "  while the fine print still names the statutory cap");

  /* THE CHANGE HAS TO REACH THE TABLETS THAT ARE ALREADY OUT.
     Every device that had run the tool once already had the OLD shipped
     rate sitting in its browser storage. A plain "stored value wins" load
     would have meant a new rate reached only brand-new devices, and the
     tablet and the phone would quote different repayments on the same loan
     with nothing on either screen to say why. So a stored number only
     outranks the shipped one once somebody has actually moved the control. */
  const mig = await page.evaluate(async () => {
    const KEY = "pawndesk:web:v1";
    const reload = async (saved) => {
      localStorage.setItem(KEY, JSON.stringify(saved));
      const f = document.createElement("iframe");
      f.src = "./index.html"; document.body.appendChild(f);
      await new Promise(r => { f.onload = r; });
      const v = f.contentWindow.pawnPct(); f.remove(); return v;
    };
    const out = {};
    out.staleDefault = await reload({pawnPct: 10});                 /* old shipped value */
    out.deliberate   = await reload({pawnPct: 18, pawnSet: true});  /* somebody set 18 */
    out.nothingSaved = await reload({});
    localStorage.removeItem(KEY);
    return out;
  });
  ok(mig.staleDefault === 25,
     "a device still carrying the old shipped 10% picks up the new rate \u2014 " + mig.staleDefault + "%");
  ok(mig.deliberate === 18,
     "  but a rate somebody actually set is left alone \u2014 " + mig.deliberate + "%");
  ok(mig.nothingSaved === 25,
     "  and a fresh device opens at the shipped rate \u2014 " + mig.nothingSaved + "%");
}

/* THE BOOK WAS QUOTING PRICES ON AISLES THE DESK SAYS IT CANNOT PRICE.
   Two true things that contradict each other: the model step warns "the
   desk will not look this one up", and the price book hands over a figure
   for that exact model anyway - built out of the carburettors and belts the
   warning is about. Stihl MS 170 came out at $130-$185 when a NEW one is
   about $200, and a generator search returned $20 to $700 inside one model.
   This is the invariant, not the incident: a row may not rest on asking
   prices alone on an aisle that is on the blind list. */
console.log("\n  the price book does not quote what the desk says it cannot price");
{
  const r = await page.evaluate(async () => {
    const blind = Object.keys(EBAY_CANNOT_ITEM);
    const book = await (await fetch("./prices.json", {cache:"no-store"})).json();
    const askOnly = /asking prices? *- *no sold data|listings, asking/i;
    const bad = book.rows.filter(w => blind.indexOf(w[1]) >= 0 && askOnly.test(String(w[8] || "")));
    /* and the fallback copy inside app.js has to agree with the file */
    const inApp = MODEL_PRICES.filter(w => blind.indexOf(w[1]) >= 0 && askOnly.test(String(w[8] || "")));
    return {blind, n: book.rows.length,
            bad: bad.map(w => w[1] + " " + w[2] + " $" + w[3] + "-$" + w[4]),
            inApp: inApp.length,
            p7Blind: blind.indexOf("p7") >= 0,
            p7Note: EBAY_CANNOT_ITEM.p7 || "",
            p7Rows: book.rows.filter(w => w[1] === "p7").map(w => w[2] + " :: " + String(w[8]).slice(0, 30))};
  });
  ok(r.bad.length === 0,
     "no row in " + r.n + " rests on asking prices on a blind aisle" +
     (r.bad.length ? " \u2014 " + r.bad.slice(0, 4).join(" | ") : ""));
  ok(r.inApp === 0, "  and app.js's fallback copy carries none either");
  ok(r.p7Blind, "generators are on the blind list \u2014 14 tried, one real sale");
  ok(/\$20 to \$700/.test(r.p7Note),
     "  and the notice says what the search actually returned");
  ok(r.p7Rows.length === 2 && r.p7Rows.some(t => /eBay sales/.test(t)),
     "  the two generator rows left are the ones with something behind them \u2014 " + r.p7Rows.join(" | "));
}

/* "Price it locally" had nowhere to go: eighteen aisles carry that notice
   and the comps card offered four buttons, all of them eBay. */
console.log("\n  the aisles told to price locally have somewhere local to go");
{
  const r = await page.evaluate(() => {
    const look = (cat, item) => {
      const c = CATALOG.find(y => y.items.some(i => i.id === item));
      st.mode = "item"; st.catId = c.id; st.itemId = item; st.picked = true;
      st.brandTyped = ""; st.model = ""; st.market = null;
      const x = calcItem();
      return {blind: !!ebayBlind(x), ids: compTargets(x).map(t => t.id)};
    };
    return {gen: look("power", "p7"), saw: look("power", "p1"),
            drill: look("tools", "t1"), gun: look("guns", "g1"),
            quad: look("rolling", "r1")};
  });
  ok(r.gen.blind && r.gen.ids.indexOf("fbm") >= 0 && r.gen.ids.indexOf("cl") >= 0,
     "a generator offers Marketplace and Craigslist \u2014 " + r.gen.ids.join(", "));
  ok(r.saw.ids.indexOf("fbm") >= 0, "  so does a chainsaw \u2014 " + r.saw.ids.join(", "));
  ok(r.quad.ids.indexOf("fbm") >= 0, "  and a four-wheeler, the whole aisle being blind \u2014 " + r.quad.ids.join(", "));
  ok(!r.drill.blind && r.drill.ids.indexOf("fbm") < 0,
     "  a drill does not, because eBay prices one fine \u2014 " + r.drill.ids.join(", "));
  ok(r.gun.ids.indexOf("fbm") < 0 && r.gun.ids.indexOf("gw") >= 0,
     "  and a gun does not, because Facebook bans them \u2014 " + r.gun.ids.join(", "));
}

/* ASKED FROM THE COUNTER: "how are we searching eBay right now? sold comps
   usage is maxed out." The desk knew and would not say. The service answers
   every lookup with the source it actually reached and a warning naming what
   it fell past - "sold-price quota spent for the month, fell back to asking
   prices" is the live case - and all of that was read for ONE WORD on the
   progress strip, which disappears the moment the price lands. By the time
   anybody was deciding, the screen had no idea where its own number came
   from. */
console.log("\n  the price says which source it came from, and why not a better one");
{
  const r = await page.evaluate(() => {
    const look = (mkt) => {
      const c = CATALOG.find(y => y.items.some(i => i.id === "t1"));
      st.mode="item"; st.catId=c.id; st.itemId="t1"; st.picked=true;
      st.brandSet=true; st.brandTyped="DeWalt"; st.model="DCD791"; st.mpNone=false;
      (SPEC_CHOICES[st.itemId]||[]).forEach((g,gi)=>{ st.specSel[st.itemId+":"+gi]=0; });
      st.completeSet=true; st.condSet=true; st.cond="good";
      st.market = Object.assign({kind:"found", key:mkKey(), n:60, med:187, lo:120, hi:300,
                                 conf:"m", mid:185, from:"eBay 60"}, mkt);
      render();
      const w = document.querySelector(".wCard");
      return w ? w.innerText.replace(/\s+/g, " ") : "";
    };
    return {
      /* today: the paid sold-price service is out of lookups for the month */
      spent: look({sold:0, mostlyAsks:true, via:"browse", viaBasis:"asking",
                   viaWhy:"sold-price quota spent for the month, fell back to asking prices"}),
      /* and when the quota is there, it says that instead */
      sold:  look({sold:60, mostlyAsks:false, via:"soldcomps", viaBasis:"sold", viaWhy:""}),
      /* a price with no lookup behind it must not invent a source */
      quiet: look({sold:0, mostlyAsks:true})
    };
  });
  ok(/source/i.test(r.spent) && /eBay listings/i.test(r.spent),
     "it names the source in words \u2014 " +
     (r.spent.match(/SOURCE [^|]{0,44}/i) || [""])[0].trim());
  ok(/quota spent for the month/i.test(r.spent),
     "  and why it is not the better one");
  ok(/hoping for/i.test(r.spent) && /ceiling/i.test(r.spent),
     "  while still saying what that means for the number");
  ok(/SoldComps/i.test(r.sold) && !/quota spent/i.test(r.sold),
     "  a real sold lookup says so instead \u2014 " +
     (r.sold.match(/SOURCE [^|]{0,44}/i) || [""])[0].trim());
  /* With no `via` recorded the card falls back to naming the sites the
     listings came from, which is where they came from and all it knows. It
     must not claim a service it never reached. */
  ok(!/SoldComps|sold and completed|listings, not sales/i.test(r.quiet),
     "  and a figure with no lookup behind it claims no service it never reached");
}

/* ASKED AT THE COUNTER, looking at a PlayStation priced off the book:
   "is this truly a sold number or a for sale number?" It was a sold number
   - fourteen completed eBay sales - and nothing on the screen said so. The
   panel led with "Desk price list", which describes where the figure is
   STORED rather than what is behind it, and the only clue was a confidence
   word. The row has always known: its note is written by the harvest and
   says either "14 eBay sales in the last 90 days" or "11 listings, asking
   prices - no sold data". */
console.log("\n  a book price says whether somebody paid it");
{
  const r = await page.evaluate(() => {
    const look = (note, src) => {
      const c = CATALOG.find(y => y.items.some(i => i.id === "e5"));
      st.mode="item"; st.catId=c.id; st.itemId="e5"; st.picked=true;
      st.brandSet=true; st.brandTyped="Sony"; st.model="PlayStation 5 digital"; st.mpNone=false;
      (SPEC_CHOICES[st.itemId]||[]).forEach((g,gi)=>{ st.specSel[st.itemId+":"+gi]=0; });
      st.completeSet=true; st.condSet=true; st.cond="good";
      st.market={kind:"list", key:mkKey(), conf:"h", mid:380, lo:329, hi:430,
                 name:"PlayStation 5 digital", date:"2026-09-23", note, src};
      render();
      const w = document.querySelector(".wCard");
      const k = w && w.querySelector(".wKind");
      return {text: w ? w.innerText.replace(/\s+/g, " ") : "",
              kind: k ? k.className.replace("wKind ", "") : "",
              px: k ? Math.round(parseFloat(getComputedStyle(k).fontSize)) : 0};
    };
    return {
      /* the real row behind the screenshot */
      sold: look("14 eBay sales in the last 90 days", "https://www.ebay.com/sch/i.html?_nkw=x&LH_Sold=1"),
      ask:  look("11 listings, asking prices - no sold data", "https://www.ebay.com/sch/i.html?_nkw=x"),
      /* THIS FIXTURE WAS THE BUG, WRITTEN DOWN AS CORRECT. It is the
         Remington 870 Express - a note about barrel combos, and a
         GunWatcher src, which is GunBroker SOLD prices - and the assertion
         underneath demanded the card say "no real sale is behind it". It
         is one of the 117 rows that were saying exactly that while naming
         a sold-price page two lines above. Kept, with the truth asserted
         instead, and a genuinely sourceless row added beside it so the
         "nothing was looked up" rule still has something to hold. */
      hand: look("Super Mag or extra barrels add; rust lowers", "https://gunwatcher.com/x"),
      none: look("Thin sales data; CS-4010 is newer", ""),
      classify: [rowEvidence("14 eBay sales in the last 90 days", ""),
                 rowEvidence("11 listings, asking prices - no sold data", ""),
                 rowEvidence("Bluing and wood; 16, 28 and .410 bring far more", "https://gunwatcher.com/x"),
                 rowEvidence("Thin sales data; CS-4010 is newer", "")].map(e => e.kind)
    };
  });
  /* Was "told apart by their own NOTE", and the note was the whole
     mistake - it is a remark about feed tubes or barrel combos, not a
     provenance field. Told apart by their SOURCE now, which is the field
     that records where the number came from. */
  ok(r.classify.join(",") === "sold,asking,read,research",
     "the four kinds of row are told apart by their source \u2014 " + r.classify.join(", "));
  ok(r.sold.kind === "sold" && /14 counted/.test(r.sold.text) && /\bReal sales/.test(r.sold.text),
     "a sold row leads with what it is and its count \u2014 " + r.sold.text.slice(0, 44));
  /* The rule here was never the phrase "what they actually sold for" - it
     was that the counter can tell a sold price from an asking one, which
     was reported from the counter ("says eBay without stating if it is
     sold prices or for sale prices"). That suffix used to hang off the
     source row; the headline and the sentence carry it now, which is
     where it belongs and one fewer thing to read. */
  ok(/real sales/i.test(r.sold.text) && /sales counted/i.test(r.sold.text),
     "  and the card says these were SOLD, not just which site \u2014 twice, in the headline and the line");
  ok(r.ask.kind === "asking" && /nobody paid these/i.test(r.ask.text) && /ceiling/i.test(r.ask.text),
     "an asking row says nobody paid, and to treat it as a ceiling");
  /* This asserted the words "researched rather than measured", which is the
     phrasing the counter could not parse - "looked up by hand" meant nothing
     to him. The rule was always that the row must ADMIT it has no count; the
     words move, the rule does not. */
  /* Was "read by a person". Jace read that and asked "somebody... WHO?" - a
     fair question the card was dodging, so it names Claude now. The rule was
     never the wording: a researched row must say WHO read it and that nothing
     was counted. */
  /* The name came off the card deliberately: "Claude" is one more thing a
     new person has to have explained, and where it came from says it
     without that. What must survive is the part that changes what the
     counter DOES - that no real sale is behind the figure, and that looking
     one up replaces it. That is the rule now, not the byline. */
  /* THE ASSERTION THIS REPLACES DEMANDED THE FALSEHOOD. It required the
     870's card to read "nobody checked what one actually sold for" on a
     row whose source is a GunBroker sold page. Now it must say the
     opposite, and still be honest that nobody tallied the sales. */
  ok(r.hand.kind === "read" && /real sales/i.test(r.hand.text)
     && /not a count/i.test(r.hand.text)
     && !/nobody checked what one actually sold for/i.test(r.hand.text),
     "a range read off a sold page says so, and admits nobody counted \u2014 " + r.hand.text.slice(0, 48));
  /* The RANGE, on the card. He asked where the number came from twice and
     the card had never once shown him the figure it was all worked out
     from - it printed $241 and $120 and $110 and never $175-250. The
     fixture's own range, whatever it is, must appear. */
  ok(/\$\d/.test(r.hand.text),
     "  and shows the range every other figure is worked out from \u2014 " +
     (r.hand.text.match(/\$[\d,]+(\u2013\$?[\d,]+)?/) || ["none"])[0]);
  /* The rule that survives from the old assertion, moved to a row it is
     actually true of: six rows have no source at all, and those must
     admit it and say to go and look. */
  ok(r.none.kind === "research" && /nothing was looked up/i.test(r.none.text)
     && /sold page/i.test(r.none.text),
     "a row with NO source admits it and says to look one up \u2014 " + r.none.text.slice(0, 48));
  ok(r.sold.px >= 20,
     "  and the verdict is the headline, not a footnote \u2014 " + r.sold.px + "px");
  ok(!/desk price list/i.test(r.sold.text),
     "  \"Desk price list\" is gone \u2014 that said where it is stored, not what is behind it");

  /* ASKED A SECOND TIME, of a Moultrie Edge at $55: "again, is this eBay
     sold or for sale?" The rail panel had been fixed. The line under the
     BIG NUMBER - the one actually read - still said "Resale value from
     eBay", and eBay answers both questions, so naming the site names
     nothing. The count was on the card, four lines down, under the label
     "What moves it:" - which is for a note like "hours; electric start
     working", not for the evidence a price rests on. */
  const card = await page.evaluate(() => {
    const look = (note) => {
      const c = CATALOG.find(y => y.items.some(i => i.id === "h4"));
      st.mode="item"; st.catId=c.id; st.itemId="h4"; st.picked=true;
      st.brandSet=true; st.brandTyped="Moultrie"; st.model="Edge"; st.mpNone=false;
      st.condSet=true; st.cond="good";
      st.market={kind:"list", key:mkKey(), conf:"m", mid:55, lo:44, hi:67,
                 name:"Moultrie Edge", date:"2026-09-24", note,
                 src:"https://www.ebay.com/sch/i.html?_nkw=x"};
      const q = askQueue(calcItem()); st.askAt = q.findIndex(z => z.id === "worth"); render();
      return document.getElementById("askCard").innerText.replace(/\s+/g, " ");
    };
    return {ask: look("29 listings, asking prices - no sold data"),
            sold: look("12 eBay sales in the last 90 days")};
  });
  ok(/29 asking prices, not sales/i.test(card.ask),
     "the big number says asking-or-sold in its FIRST clause \u2014 " +
     (card.ask.match(/\d+ asking[^,]*, not sales[^.]{0,26}/i) || [""])[0]);
  /* "treat $55 as a ceiling, not a price" lost its first two words when the
     card was cut from 129 words to 65. The figure and the word still have
     to be there together; the sentence around them is free to shrink. */
  ok(/\$55 is a ceiling/i.test(card.ask),
     "  and says what that means for this exact figure \u2014 " +
     (card.ask.match(/\$55 is a ceiling[^.]*/i) || [""])[0]);
  ok(/12 real sales on eBay/i.test(card.sold),
     "  a sold row leads the same way \u2014 " +
     (card.sold.match(/\d+ real sales on [A-Za-z]+/i) || [""])[0]);
  ok(!/resale value from/i.test(card.ask) && !/resale value from/i.test(card.sold),
     "  \"Resale value from eBay\" is gone \u2014 eBay answers both questions");
  ok(!/what moves it/i.test(card.ask),
     "  and the count is no longer filed under \"What moves it\"");
}

ok(!errs.length, "no page errors" + (errs.length ? ": " + errs[0] : ""));
/* ================= THE GUARD PRICE IS MEASURED, NOT GUESSED =================
   Asked for at the counter: "don't just lend based off today's rate."
   The loan now prices off what a 60-day hold has actually cost in markets
   like today's, read from metals-risk.json, which tools/build-metal-risk.mjs
   measures off 6,700 London fixings.

   Three things can go wrong quietly here and none of them throws:
     - the two data files stop loading and the page silently reverts to spot
     - the haircut inverts, so a violent market lends MORE than a calm one
     - the buy price picks up the loan's 60-day haircut, and every buy comes
       in 12% light for no reason
   So each is checked against numbers rather than against the page drawing. */
console.log("\n  the metal guard prices off what the market has actually done");
{
  const pg = await browser.newPage({viewport:{width:1500,height:1000}}); await pinClock(pg);
  const errs = [];
  pg.on("pageerror", e => errs.push(String(e)));
  await pg.goto(BASE + "/index.html", {waitUntil:"networkidle"});
  await pg.waitForTimeout(900);
  const r = await pg.evaluate(() => {
    const out = {loaded: !!(MRISK && MHIST)};
    st.mode = "metal"; st.metal = "gold"; st.deal = "pawn"; st.grams = "10"; render();
    const G = metalGuard("gold"), S = metalState("gold");
    out.state = S && {days: S.days, band: S.band, vol: S.vol};
    out.guard = G && {lend: G.lend, buy: G.buy, lendCut: G.lendCut, buyCut: G.buyCut, spot: G.st.spot};
    /* the loan must actually USE it, not merely display it */
    const m = calcMetal();
    out.lendOz = m && m.lendOz;
    out.buyOz  = m && m.buyOz;
    /* every band, both metals: the haircut has to grow with the violence */
    out.ladder = {};
    for (const metal of ["gold", "silver"]) {
      const R = MRISK.metals[metal];
      out.ladder[metal] = ["calm", "normal", "busy", "violent"]
        .map(k => R.byVol[k] && {band: k, p5: R.byVol[k].p5, q5: R.byVol[k].q5, indep: R.byVol[k].indep});
    }
    /* the log that makes it keep building */
    out.logged = (() => {
      try {
        spotLogWrite("2026-09-26", 4300, 65);
        const back = metalSeries("gold").filter(x => x[0] === "2026-09-26");
        return back.length === 1 && back[0][1] === 4300;
      } catch (e) { return "threw: " + e.message; }
    })();
    return out;
  });
  const g = r.guard || {}, L = r.ladder || {};
  const grows = arr => arr && arr.every(Boolean)
    && Math.abs(arr[3].p5) > Math.abs(arr[0].p5) && Math.abs(arr[3].p5) > Math.abs(arr[1].p5);
  const t = [
    ["both data files load", r.loaded === true],
    ["two years of fixings are on the device", !!(r.state && r.state.days > 400)],
    ["a guard price comes out", !!(g.lend > 0 && g.buy > 0)],
    ["it is BELOW today's spot", g.lend < g.spot && g.buy < g.spot],
    ["and the loan is guarded harder than the buy", g.lendCut > g.buyCut],
    ["the offer arithmetic actually uses it", Math.abs((r.lendOz || 0) - g.lend) < 1],
    ["and the buy uses the short-hold price, not the loan's", Math.abs((r.buyOz || 0) - g.buy) < 1],
    ["gold: a violent market is haircut harder than a calm one", grows(L.gold)],
    ["silver: the same", grows(L.silver)],
    ["silver is haircut harder than gold throughout",
     L.gold && L.silver && L.gold.every((b, i) => Math.abs(L.silver[i].p5) > Math.abs(b.p5))],
    ["every band says how many independent windows are behind it",
     L.gold && L.gold.every(b => b.indep > 0)],
    ["a new day's price is logged and reaches the series", r.logged === true],
  ];
  for (const [what, pass] of t) ok(pass, what);
  ok(!errs.length, "  no page errors" + (errs.length ? ": " + errs[0] : ""));
  await pg.close();
}

/* ================= THE TREND GETS A VOTE, NOT A VETO =================
   Asked for at the counter: "can't you at least warn me a trend may be
   going down and suggest a price, like you do now, and let me take it or
   not." It can, and the pattern already existed for the rate - the trend
   just was not feeding it.

   Two things have to stay true or the feature is worse than nothing:
     - a calm market must NOT cry wolf, or the warning gets ignored on the
       day it matters
     - the trim must stay small, because the guard price has already taken
       the big cut off the per-ounce figure and the same worry must not be
       charged twice
   And the counter must be able to SEE the rate he would get without it,
   or "your option" is not an option. */
console.log("\n  the trend warns, suggests, and can be ignored");
{
  const pg = await browser.newPage({viewport:{width:1500,height:1100}}); await pinClock(pg);
  const errs = [];
  pg.on("pageerror", e => errs.push(String(e)));
  await pg.goto(BASE + "/index.html", {waitUntil:"networkidle"});
  await pg.waitForTimeout(900);
  const r = await pg.evaluate(() => {
    const out = {};
    st.mode = "metal"; st.metal = "gold"; st.deal = "pawn"; st.grams = "12.4";
    st.loanTouched = true; st.loanPct = 55; render();
    const T = metalTrend("gold"), S = suggestRate();
    out.now = T && {dir: T.dir, warn: T.warn, cut: T.cut, head: T.head};
    out.rate = S && {pay: S.pay, bare: S.bare};
    const strip = document.querySelector(".mWarn");
    out.strip = strip ? strip.innerText.replace(/\s+/g, " ") : null;
    const card = document.querySelector(".mGuard");
    out.faceWords = card ? card.innerText.replace(/\s+/g, " ").trim().split(/\s+/).length : 0;
    if (card) card.querySelectorAll("details").forEach(d => d.open = true);
    out.fullLen = card ? card.innerText.length : 0;
    out.faceLen = card ? out.faceWords : 0;
    out.lit = !!document.querySelector(".mWarn.on");
    /* Where the double-charge reassurance went. Read off the popup that is
       actually in the page, not out of INFO, so a button drawn without
       its text still fails. */
    out.doubleInfo = (() => {
      const p = document.querySelector(".mWarn .infoBtn .infoPop");
      return p ? (p.textContent || "").replace(/\s+/g, " ").trim() : null;
    })();
    out.button = !!document.getElementById("useTrend");
    /* pressing it sets the rate, and nothing else moves */
    const before = curRate();
    const b = document.getElementById("useTrend"); if (b) b.click();
    out.took = {before, after: curRate()};
    /* A FLAT MARKET MUST SAY NOTHING. Swap in a series that goes nowhere
       and check the warning stands down - a warning that is always on is
       not a warning. */
    const real = MHIST.days.gold;
    const flat = [];
    for (let i = 0; i < 520; i++) {
      const d = new Date(Date.UTC(2024, 8, 25) + i * 864e5).toISOString().slice(0, 10);
      flat.push([d, 4000 + Math.sin(i / 9) * 8]);       /* drifts a few dollars, nothing more */
    }
    MHIST.days.gold = flat;
    const saveManual = st.manual;
    st.manual = {date: "x", spot: {gold: 4000, silver: 66}, avg90: {gold: 4000, silver: 66}};
    const calm = metalTrend("gold"), calmRate = suggestRate();
    out.calm = calm && {dir: calm.dir, warn: calm.warn, cut: calm.cut};
    out.calmRate = calmRate && {pay: calmRate.pay, bare: calmRate.bare};
    st.manual = saveManual; MHIST.days.gold = real;
    return out;
  });
  const t = [
    ["a falling, fast market is called out", !!(r.now && r.now.warn && r.now.dir === "falling")],
    ["the strip is lit, not buried in grey", r.lit === true],
    ["it says WHY in plain words, with the numbers",
     !!(r.strip && /off its 12-month peak/.test(r.strip) && /swinging/.test(r.strip))],
    ["it suggests a rate", !!(r.rate && r.rate.pay > 0)],
    ["lower than the rate without the trend read", r.rate && r.rate.pay < r.rate.bare],
    ["and it SHOWS that other rate, so ignoring it is a real choice",
     !!(r.strip && r.strip.includes(r.rate.bare + "%"))],
    /* TWO ASSERTIONS WENT RED WHEN THE SCREEN WAS SHORTENED, AND THEY ARE
       TWO DIFFERENT CASES.

       The first one's INTENT MOVED. "not the same one twice" answers a
       real worry - that the direction read and the volatility guard are
       charging for the same thing - and that worry is worth answering
       somewhere, not necessarily in the sentence over the button. It is
       in the info button now, so the assertion follows it there: the
       reassurance still has to EXIST and still has to be reachable, which
       is what this tests. Checking the strip for it would be checking
       that the cleanup did not happen.

       The second one MATCHED WORDING, and the meaning is intact. "A
       suggestion, not a rule" became "Work off 85% if you read it
       differently" - the same claim, in fewer words, and saying what to
       do rather than what the thing is. The row above already proves the
       other rate is on screen; this one now proves he is told he may use
       it. If both of those are true the screen cannot read as binding,
       whatever words it uses. */
    ["the double-charge worry is answered somewhere he can reach",
     !!(r.doubleInfo && /not .*same thing twice|same one twice/i.test(r.doubleInfo))],
    ["and the suggested rate does not read as binding",
     !!(r.strip && /if you read it differently|not a rule/i.test(r.strip))],
    ["there is a button to take it", r.button === true],
    ["and pressing it moves the rate to the suggestion", r.took && r.took.after === r.rate.pay],
    ["the trim is small — never more than 5 points", !!(r.now && r.now.cut <= 5)],
    /* 270 words before the counter said so. Chart labels and stat tiles are
       counted in here too, so the prose budget is tighter than it looks. */
    ["the card's face is 120 words or fewer", r.faceWords > 0 && r.faceWords <= 120],
    ["a flat market raises no warning at all", !!(r.calm && r.calm.warn === false && r.calm.cut === 0)],
    ["and asks for no trim there", !!(r.calmRate && r.calmRate.pay === r.calmRate.bare)],
  ];
  for (const [what, pass] of t) ok(pass, what);
  ok(!errs.length, "  no page errors" + (errs.length ? ": " + errs[0] : ""));
  await pg.close();
}

/* ================= ITEMS: A GUARD, AND HONESTY ABOUT THE TREND ===========
   Asked for at the counter: do the trends for items too.

   There is no item trend to read yet and the tool must not invent one. Five
   days of re-checks, and the one run with enough rows in it had 24 of 24
   moving the same way - the price source changing, not the market. What CAN
   be measured is the tool's own repeatability, and that is what the item
   card carries.

   The test's job is to stop three failures, all of which would look fine on
   screen: a good number getting docked anyway, a soft number sailing
   through unguarded, and the card quietly starting to claim a trend. */
console.log("\n  the item number is guarded by how good it is, and claims no trend");
{
  const pg = await browser.newPage({viewport:{width:1500,height:1100}}); await pinClock(pg);
  const errs = [];
  pg.on("pageerror", e => errs.push(String(e)));
  await pg.goto(BASE + "/index.html", {waitUntil:"networkidle"});
  await pg.waitForTimeout(900);
  const r = await pg.evaluate(() => {
    const set = (mk) => {
      st.mode = "item"; st.catId = "tools"; st.itemId = "t1"; st.picked = true;
      st.cond = "good"; st.condSet = true; st.complete = true; st.completeSet = true;
      st.brandSet = true; st.brand = "hi"; st.model = "DCD791";
      (SPEC_CHOICES[st.itemId] || []).forEach((g, gi) => { st.specSel[st.itemId + ":" + gi] = specBase(g); });
      st.market = Object.assign({key: mkKey()}, mk);
      render();
      const x = calcItem();
      const card = document.querySelector(".iGuard");
      /* The background lives in a fold now. It still has to be THERE and
         reachable, so the test opens it - but the face is measured shut,
         which is how the counter meets it. */
      const face = card ? card.innerText.replace(/\s+/g, " ").trim() : "";
      if (card) card.querySelectorAll("details").forEach(d => d.open = true);
      const full = card ? card.innerText.replace(/\s+/g, " ").trim() : "";
      /* the guard is a block inside the evidence card now, so the kind of
         evidence is read off the card and the haircut off the block */
      const wrap = document.querySelector(".wCard");
      return {cut: x.guard && x.guard.cut, warn: x.guard && x.guard.warn,
              resale: Math.round(x.resale), guarded: Math.round(x.guardResale),
              target: x.target, buy: x.buy, face, text: full,
              card: wrap ? wrap.innerText.replace(/\s+/g, " ").trim() : "",
              faceWords: face ? face.split(/\s+/).length : 0};
    };
    const out = {loaded: !!INOISE};
    out.sold  = set({kind:"found", mid:400, lo:360, hi:440, n:21, sold:21,
                     note:"21 eBay sales in the last 90 days"});
    out.ask   = set({kind:"found", mid:380, lo:200, hi:560, n:11, sold:0,
                     note:"11 listings, asking prices - no sold data"});
    out.thin  = set({kind:"found", mid:400, lo:330, hi:470, n:3, sold:3,
                     note:"3 eBay sales in the last 90 days"});
    out.hand  = set({kind:"hand", mid:400, lo:400, hi:400, n:0, sold:0, note:""});
    out.noise = INOISE && {span: INOISE.spanDays, usable: INOISE.usable,
                           trendReady: INOISE.trendReady, steps: (INOISE.stepChanges||[]).length};
    return out;
  });
  const t = [
    ["the repeatability figure is on the device", r.loaded === true],
    /* a good number must be left alone, or the guard is just a tax */
    ["real sales, tight range: no guard at all", r.sold && r.sold.cut === 0],
    ["and the loan is unchanged by it", r.sold && r.sold.guarded === r.sold.resale],
    ["it is not dressed up as a warning", r.sold && r.sold.warn === false],
    /* a soft number must not sail through */
    ["asking prices with a wide spread: guarded", r.ask && r.ask.cut >= 8],
    ["and that is flagged, not silent", r.ask && r.ask.warn === true],
    /* The guard sub-block no longer names the kind - that was the same fact
       said twice, once here and once in the headline directly above it. The
       rule holds, one level up: the CARD must say these are asking prices. */
    ["the card says they are asking prices, not sales", !!(r.ask && /asking prices/i.test(r.ask.card))],
    ["a thin sample gets a small guard, not a big one",
     r.thin && r.thin.cut > 0 && r.thin.cut < r.ask.cut],
    /* the split that stops the same doubt being charged twice */
    ["the guard moves the loan", r.ask && r.ask.guarded < r.ask.resale],
    ["and leaves the buy price alone", r.ask && r.ask.buy >= r.sold.buy * 0.9],
    /* a number the counter typed is about the thing, not a sample */
    ["a hand-typed resale is never guarded", r.hand && (r.hand.cut === 0 || r.hand.cut == null)],
    ["and shows no card at all", r.hand && r.hand.text === ""],
    /* WORDY. Reported from the counter about this exact card, which ran to
       190 words. The reasoning is worth keeping and worth folding away. */
    ["the face is 45 words or fewer", r.ask && r.ask.faceWords > 0 && r.ask.faceWords <= 45],
    ["a good number's face is shorter still", r.sold && r.sold.faceWords <= 30],
    ["and the background is still reachable, just folded",
     !!(r.ask && r.ask.text.length > r.ask.face.length * 2)],
    /* the honesty that is the whole point of this one */
    ["the item history is NOT claimed to be trend-ready", r.noise && r.noise.trendReady === false],
    ["the card says so in as many words", !!(r.ask && /No trend read on items yet/i.test(r.ask.text))],
    ["it names how little history there is", !!(r.ask && /usable pairs/i.test(r.ask.text))],
    ["and that a whole run was thrown out as a source change",
     !!(r.ask && /price source changing/i.test(r.ask.text)) && r.noise.steps >= 1],
    ["nothing on the card calls it a market trend",
     !!(r.ask && !/(trending (up|down)|the market is (up|down))/i.test(r.ask.text))],
  ];
  for (const [what, pass] of t) ok(pass, what);
  ok(!errs.length, "  no page errors" + (errs.length ? ": " + errs[0] : ""));
  await pg.close();
}

/* ================= A MAKER AND ITS OWN PRODUCT LINE AGREE ================
   Reported from the counter: typed "microsoft xbox", got "no measured
   price", and was never offered a series to pick — with 23 console rows in
   the book and 8 of them Xbox.

   The cause was a good guard misfiring. A row carrying a maker the counter
   did not type is a different product, which is what stops "milwaukee
   drill" answering with a DeWalt. But the electronics brand book carries
   "Xbox" as a maker in its own right, so the check compared microsoft
   against xbox, decided they were rival manufacturers, and dropped every
   Xbox row. MP_FAMILY already knew xbox belongs to microsoft; nothing
   consulted it.

   The test has to hold BOTH sides: the family must be found, and the guard
   that made the mistake must still do its job. */
console.log("\n  a maker and its own product line are not rival brands");
{
  const pg = await browser.newPage({viewport:{width:1500,height:1000}}); await pinClock(pg);
  const errs = [];
  pg.on("pageerror", e => errs.push(String(e)));
  await pg.goto(BASE + "/index.html", {waitUntil:"networkidle"});
  await pg.waitForTimeout(1200);
  const r = await pg.evaluate(() => {
    const models = q => (omniRows(q) || {rows: []}).rows
      .filter(x => x.kind === "mp").map(x => x.mp[2]);
    const out = {};
    for (const q of ["microsoft xbox", "sony playstation", "nintendo switch",
                     "apple ipad", "apple beats", "samsung galaxy",
                     "fender squier", "gibson epiphone", "dell alienware", "rolex tudor",
                     "squier", "epiphone", "alienware", "tudor", "fender"]) out[q] = models(q);
    /* the guard must still drop a genuinely different maker */
    out.rival = models("milwaukee drill");
    /* THE RULE ITSELF, tested directly. The list-level checks above turned
       out NOT to discriminate - the word filter drops a Fender from a
       "squier" search before the maker check is even reached, so a
       symmetric sameMaker() passed them all. The rule still has to be
       right, because the word filter will not always be there to save it.
       So assert the function. */
    out.dir = {
      lineUnderParent: sameMaker("xbox", "microsoft"),   /* row is a line of what was typed */
      parentUnderLine: sameMaker("fender", "squier"),    /* row is the PARENT: must not pass */
      same:            sameMaker("dewalt", "dewalt"),
      rival:           sameMaker("dewalt", "milwaukee"),
      partial:         sameMaker("sig sauer", "sig")
    };
    /* an ambiguous family must NOT silently pick one model - a Series X is
       $470 and an Xbox One is $71, and guessing between them is the worst
       outcome available */
    st.catId = "elec"; st.itemId = "e5";
    out.ambiguous = mpFor("e5", "Microsoft Xbox");
    /* and picking a model off the list must actually produce its price */
    const pick = (omniRows("microsoft xbox") || {rows: []}).rows
      .find(x => x.kind === "mp" && /Series X$/.test(x.mp[2]));
    if (pick) { omniPick(pick); st.cond = "good"; st.condSet = true;
                st.complete = true; st.completeSet = true;
                const m = marketNow();
                out.priced = m && {name: m.name, mid: m.mid, sold: /sales/i.test(m.note || "")}; }
    return out;
  });
  const has = (a, re) => Array.isArray(a) && a.some(x => re.test(x));
  const t = [
    ["\"microsoft xbox\" offers Xbox models", has(r["microsoft xbox"], /^Xbox/)],
    ["  and one of them is the current Series X", has(r["microsoft xbox"], /Series X/)],
    ["\"sony playstation\" offers PlayStations", has(r["sony playstation"], /PlayStation/)],
    ["\"nintendo switch\" offers Switches", has(r["nintendo switch"], /Switch/)],
    ["\"apple ipad\" offers iPads", has(r["apple ipad"], /iPad/i)],
    ["\"samsung galaxy\" offers Galaxys", has(r["samsung galaxy"], /Galaxy/i)],
    /* the half that must NOT regress */
    ["\"apple beats\" offers Beats", has(r["apple beats"], /Beats/i)],
    /* the three lines found by auditing all 120 makers the book detects */
    ["\"fender squier\" offers Squiers", has(r["fender squier"], /Squier/i)],
    ["\"gibson epiphone\" offers Epiphones", has(r["gibson epiphone"], /Epiphone/i)],
    ["\"dell alienware\" offers Alienwares", has(r["dell alienware"], /Alienware/i)],
    ["\"rolex tudor\" offers Tudors", has(r["rolex tudor"], /Tudor/i)],
    /* THE ASYMMETRY, which is the safety of the whole thing. A maker's name
       finds its lines; a LINE's name must not drag in the parent's goods.
       A Squier Affinity is $150 and a Fender Player is $600, and both are
       Stratocasters. Resolving both sides up to the parent — the obvious
       way to write this — makes exactly that mistake. */
    ["typing \"squier\" does NOT offer a Fender", has(r.squier, /Squier/i) && !has(r.squier, /^Fender/i)],
    ["typing \"epiphone\" does NOT offer a Gibson", has(r.epiphone, /Epiphone/i) && !has(r.epiphone, /^Gibson/i)],
    ["typing \"alienware\" does NOT offer a plain Dell", has(r.alienware, /Alienware/i) && !has(r.alienware, /^Dell /i)],
    ["typing \"tudor\" does NOT offer a Rolex", has(r.tudor, /Tudor/i) && !has(r.tudor, /^Rolex/i)],
    ["but typing \"fender\" still offers Fenders", has(r.fender, /^Fender/i)],
    ["the rule itself: a line passes under its parent's name", r.dir.lineUnderParent === true],
    ["  and a parent does NOT pass under its line's name", r.dir.parentUnderLine === false],
    ["  the same maker passes", r.dir.same === true],
    ["  a rival maker does not", r.dir.rival === false],
    ["  and a half-typed maker still does", r.dir.partial === true],
    ["a real rival maker is still dropped — no DeWalt for a Milwaukee",
     Array.isArray(r.rival) && !has(r.rival, /dewalt/i)],
    ["a bare family name still refuses to guess a model", r.ambiguous === null],
    ["picking the model off the list prices it", !!(r.priced && r.priced.mid > 0)],
    ["off real sales, not a guess", !!(r.priced && r.priced.sold)],
  ];
  for (const [what, pass] of t) ok(pass, what);
  ok(!errs.length, "  no page errors" + (errs.length ? ": " + errs[0] : ""));
  await pg.close();
}

/* ================= THE MAKE OFTEN SAYS WHAT THE THING IS ==================
   Reported from the counter with a Tactacam Reveal SK on the glass: the
   make question offered "Leupold / Vortex / Zeiss", "Bushnell / Nikon" and
   "Tasco / no name" — the hunting aisle's OPTICS tiers — for a game
   camera. Leupold and Zeiss do not make one.

   The words had a typo, so no book row matched, so the search offered "use
   what I typed", which makes a CUSTOM item. A custom item has no
   overrides, so it inherits the aisle's tiers, and the hunting aisle's
   tiers are about glass. Meanwhile h4, the trail camera, lists Tactacam in
   its own top tier — the aisle knew, and nothing asked it.

   NOTE ON THE TEST ITSELF: each query gets a FRESH PAGE. Picking several
   in a loop carries state between them, and the first version of this
   reported two false failures because of it. */
console.log("\n  the make says what the thing is");
{
  const want = [
    ["tactacam real sk", "Trail camera",     /Tactacam/],
    ["mathews v3 bow",   "Compound bow",     /Mathews/],
    ["shimano reel",     "Rod & reel combo", /Shimano/],
    ["minn kota 55",     "Trolling motor",   /Minn Kota/],
    ["spypoint cam",     "Trail camera",     /Tactacam/],
  ];
  for (const [q, item, hiRe] of want) {
    const pg = await browser.newPage({viewport:{width:1400,height:900}}); await pinClock(pg);
    await pg.goto(BASE + "/index.html", {waitUntil:"networkidle"});
    await pg.waitForTimeout(1100);
    const r = await pg.evaluate((qq) => {
      const R = omniRows(qq) || {rows: []};
      const own = (R.rows || []).find(x => x.kind === "own");
      if (!own) return {none: true};
      omniPick(own);
      const x = calcItem();
      return {item: x.item && x.item.name, hi: tierLabel(x, "hi"),
              mid: tierLabel(x, "mid"), make: st.brandTyped};
    }, q);
    ok(!r.none && r.item === item,
       `"${q}" lands on ${item} — got ${r.none ? "no row" : r.item}`);
    ok(!r.none && hiRe.test(r.hi || ""),
       `  and offers its own makes, not the aisle's — ${r.hi}`);
    /* the specific wrong thing that was on screen */
    ok(!r.none && !/Leupold|Zeiss/i.test(r.hi + " " + r.mid) || item === "Rifle scope",
       "  no optics tiers on a thing that is not optics");
    await pg.close();
  }
  /* AND THE REFUSALS. A make two items both claim says nothing, and an
     aisle whose headline product IS the optics must keep its tiers. */
  const pg = await browser.newPage({viewport:{width:1400,height:900}}); await pinClock(pg);
  await pg.goto(BASE + "/index.html", {waitUntil:"networkidle"});
  await pg.waitForTimeout(1100);
  const r2 = await pg.evaluate(() => ({
    ambiguous: itemFromBrand("hunt", "bushnell"),     /* h4 mid AND the aisle's glass */
    unknown:   itemFromBrand("hunt", "widgetcorp"),
    tactacam:  itemFromBrand("hunt", "tactacam real sk"),
    substring: itemFromBrand("hunt", "bearing")       /* must not fire on "Bear" */
  }));
  ok(r2.ambiguous === null, "a make two items both claim names neither — " + r2.ambiguous);
  ok(r2.unknown === null, "an unknown make names nothing");
  ok(r2.tactacam === "h4", "a make only one item claims names it");
  ok(r2.substring === null, "and it matches whole words — \"bearing\" is not Bear");
  await pg.close();
}

/* ================= THE ONES THAT WALK IN MOST, FIRST =====================
   Asked for at the counter. What it orders BY is the whole question: there
   is no trade table of "what gets pawned most" worth trusting, and
   inventing a ranking would be a guess dressed as data. The deal log is
   not a guess — every ticket says what actually came through the door.
   So: the log, or the shipped order. Nothing else.

   Which means on day one it changes nothing, and that is correct. */
console.log("\n  the aisles order themselves by what has come through the door");
{
  const pg = await browser.newPage({viewport:{width:1500,height:1000}}); await pinClock(pg);
  const errs = [];
  pg.on("pageerror", e => errs.push(String(e)));
  await pg.goto(BASE + "/index.html", {waitUntil:"networkidle"});
  await pg.waitForTimeout(1100);
  const r = await pg.evaluate(() => {
    const tiles = () => [...document.querySelectorAll(".kindTile")]
      .map(t => t.innerText.replace(/\s+/g, " ").trim());
    st.mode = "item"; st.picked = false; DEALS = []; render();
    const cold = tiles();
    DEALS = [{itemId:"t1",catId:"tools"},{itemId:"t2",catId:"tools"},{itemId:"t1",catId:"tools"},
             {itemId:"e4",catId:"elec"},{itemId:"e4",catId:"elec"}];
    render();
    const warm = tiles();
    /* items inside an aisle follow the same rule */
    const cat = CATALOG.find(c => c.id === "tools");
    const itemOrder = itemsByUse(cat).map(o => o.it.id + (o.seen ? ":" + o.seen : ""));
    DEALS = []; render();
    const back = tiles();
    return {cold, warm, back, itemOrder};
  });
  const t = [
    ["the tiles are on the start page", r.cold.length > 5],
    ["with no log, the shipped order is untouched",
     r.cold.join("|") === r.back.join("|")],
    ["and no tile claims a count it has not got", !r.cold.some(x => /taken in/i.test(x))],
    ["three tool tickets put Tools first", /^Tools/.test(r.warm[0] || "")],
    ["two phone tickets put Electronics second", /^Electronics/.test(r.warm[1] || "")],
    ["and the tile says how many, so the order is explainable",
     /3.*taken in/i.test(r.warm[0] || "")],
    ["everything unseen keeps its shipped order underneath",
     r.warm.slice(2).join("|") === r.cold.filter(c => !/^Tools|^Electronics/.test(c)).join("|")],
    ["items inside an aisle follow the same rule",
     r.itemOrder[0] === "t1:2" && r.itemOrder[1] === "t2:1"],
  ];
  for (const [what, pass] of t) ok(pass, what);
  ok(!errs.length, "  no page errors" + (errs.length ? ": " + errs[0] : ""));
  await pg.close();
}

/* ================= THE SAME FEAR MUST NOT BE CHARGED TWICE ==============
   An outside reviewer caught this and the arithmetic backed it up. The
   guard took 12.1% off the per-ounce figure because gold was moving
   violently; the trend read then took another 5 points off the RATE for
   the same violence. Total 17.5% against a measured 60-day tail of 12.1%.

   Volatility is now priced once, in the guard. What is left in the rate is
   DIRECTION — a metal off its peak and under its 200-day — which the
   guard's bands genuinely do not see. This test holds the split: a market
   that is violent but RISING must not move the rate at all. */
console.log("\n  volatility is priced in the guard, not twice");
{
  const pg = await browser.newPage({viewport:{width:1500,height:1000}}); await pinClock(pg);
  const errs = [];
  pg.on("pageerror", e => errs.push(String(e)));
  await pg.goto(BASE + "/index.html", {waitUntil:"networkidle"});
  await pg.waitForTimeout(1200);
  const r = await pg.evaluate(() => {
    const real = MHIST.days.gold, saveManual = st.manual;
    const series = (fn) => {
      const out = [];
      for (let i = 0; i < 520; i++)
        out.push([new Date(Date.UTC(2024, 8, 25) + i * 864e5).toISOString().slice(0, 10), fn(i)]);
      return out;
    };
    /* The spot must be the series' OWN last value, or the fixture is not
       the market it claims to be. The first version forced a lower number
       and produced a "rising" series sitting 18% under its own peak, which
       the code correctly called falling. The fixture was wrong, not the
       code — so the fixture reads its last point instead of asserting one. */
    const read = (days) => {
      const spot = days[days.length - 1][1];
      MHIST.days.gold = days;
      st.manual = {date: "x", spot: {gold: spot, silver: 66}, avg90: {gold: spot, silver: 66}};
      const S = metalState("gold"), T = metalTrend("gold");
      return {band: S.band, dd: +(S.dd * 100).toFixed(1), above200: S.aboveLong,
              cut: T.cut, warn: T.warn, dir: T.dir};
    };
    const out = {};
    /* violent AND rising: a steep climb that swamps a 2.5% daily chop, so
       the last point IS the peak and sits well above the 200-day */
    out.violentRising = read(series(i => 2000 * Math.pow(1.004, i) * (1 + (i % 2 ? 0.025 : -0.025))));
    /* calm AND falling: a steady slide with almost no daily movement */
    out.calmFalling   = read(series(i => 5000 * (1 - i * 0.0006)));
    /* flat and calm: nothing at all */
    out.flatCalm      = read(series(i => 4000 + Math.sin(i / 9) * 6));
    /* and today's real market, for the record */
    MHIST.days.gold = real; st.manual = saveManual;
    const G = metalGuard("gold"), S2 = suggestRate();
    out.today = {guardCut: G.lendCut, tail: Math.abs(G.ev.p5),
                 total: +(100 * (1 - (1 - G.lendCut / 100) * (S2.pay / S2.bare))).toFixed(1)};
    return out;
  });
  const t = [
    ["the fixture really is violent and rising",
     r.violentRising.band === "violent" && r.violentRising.above200 === true && r.violentRising.dd > -3,
     `band ${r.violentRising.band}, ${r.violentRising.dd}% off peak, above200 ${r.violentRising.above200}`],
    ["  it is still called out as moving fast", r.violentRising.warn === true],
    ["  but it does not move the rate — the guard has it", r.violentRising.cut === 0],
    ["a falling market DOES move the rate", r.calmFalling.cut > 0],
    ["  because direction is not what the guard measures", r.calmFalling.dir === "falling"],
    ["a flat calm market moves nothing", r.flatCalm.cut === 0 && r.flatCalm.warn === false],
    ["and the total taken never runs far past the measured tail",
     r.today.total <= r.today.tail + 5,
     `${r.today.total}% taken against a ${r.today.tail}% measured tail`],
  ];
  for (const [what, pass, extra] of t) ok(pass, what + (extra ? " — " + extra : ""));
  ok(!errs.length, "  no page errors" + (errs.length ? ": " + errs[0] : ""));
  await pg.close();
}

/* ================= THE SAME MISSING BATTERY, PRICED ONCE =================
   Caught by an outside review and confirmed with numbers before changing
   anything. A cordless drill is asked "what came with it" — tool only is
   .52, because a bare tool IS about half a kit — and the aisle then asked
   "is it all there? battery, charger, case", taking another 30% for the
   battery the first answer had already said was missing. A $123 kit came
   out at $45 instead of $64, and the loan is a share of that.

   Two things have to hold: the item whose specs cover it must not be asked
   or charged twice, and every OTHER item must keep the completeness
   question, because for a console or a mower it is the only place missing
   pieces are priced at all. */
console.log("\n  missing pieces are priced once, not twice");
{
  const pg = await browser.newPage({viewport:{width:1500,height:1000}}); await pinClock(pg);
  const errs = [];
  pg.on("pageerror", e => errs.push(String(e)));
  await pg.goto(BASE + "/index.html", {waitUntil:"networkidle"});
  await pg.waitForTimeout(1100);
  const r = await pg.evaluate(() => {
    const setup = (catId, id) => {
      st.mode = "item"; st.catId = catId; st.itemId = id; st.picked = true; st.specSel = {};
      st.cond = "good"; st.condSet = true; st.brandSet = true; st.brand = "hi";
      st.complete = true; st.completeSet = true;
      (SPEC_CHOICES[id] || []).forEach((g, gi) => { st.specSel[id + ":" + gi] = specBase(g); });
    };
    const out = {};
    /* the drill: its specs already ask */
    setup("tools", "t1");
    const gi = (SPEC_CHOICES.t1 || []).findIndex(g => g.covers === "complete");
    const oi = (SPEC_CHOICES.t1[gi].options || []).findIndex(o => /tool only/i.test(o.t));
    out.kit = Math.round(calcItem().resale);
    st.specSel["t1:" + gi] = oi;
    out.bare = Math.round(calcItem().resale);
    st.complete = false;
    out.bareAndMissing = Math.round(calcItem().resale);
    out.drillAsks = askQueue(calcItem()).map(z => z.id);
    out.marked = gi >= 0;
    /* the console: its specs do NOT ask, so the aisle's question must stay */
    setup("elec", "e5");
    const whole = Math.round(calcItem().resale);
    st.complete = false;
    out.consoleDrop = Math.round(100 * (1 - calcItem().resale / whole));
    out.consoleAsks = askQueue(calcItem()).map(z => z.id);
    return out;
  });
  const t = [
    ["the group that covers it says so itself, not by its label", r.marked === true],
    ["a bare tool is cut once by the spec", r.bare < r.kit && r.bare > r.kit * 0.4],
    ["and not again by the completeness question", r.bareAndMissing === r.bare],
    ["the drill is not even ASKED twice", !r.drillAsks.includes("complete")],
    /* the half that must not regress */
    ["a console still gets the completeness question", r.consoleAsks.includes("complete")],
    ["and missing pieces still cost it something", r.consoleDrop > 0],
  ];
  for (const [what, pass] of t) ok(pass, what);
  ok(!errs.length, "  no page errors" + (errs.length ? ": " + errs[0] : ""));
  await pg.close();
}

/* ============ A WEB PRICE IS A MARKET READING, NOT A CATALOG ROW =========
   Two faults, both found by an outside whole-app review and both measured
   before anything changed.

   photoWebLookup asks "what does a used one really sell for" and used to
   put the answer in st.overrides — which is the CATALOG price, what a
   new-ish one is worth before the desk works it down. So $200 of used
   resale was multiplied by CATALOG_AT_GOOD (0.8) and then brand and spec
   on top, and the desk priced off $160.

   And st.overrides was keyed on custId(cat.id) — ONE id shared by every
   custom item in the aisle, and persisted. Photograph an unlisted chainsaw
   at $180 and the next hand-typed custom item in outdoor power opened at
   $180 with nothing on screen saying why. */
console.log("\n  a price found from a photo is carried as what it is");
{
  const pg = await browser.newPage({viewport:{width:1500,height:1000}}); await pinClock(pg);
  const errs = [];
  pg.on("pageerror", e => errs.push(String(e)));
  await pg.goto(BASE + "/index.html", {waitUntil:"networkidle"});
  await pg.waitForTimeout(1200);
  const r = await pg.evaluate(() => {
    const cat = CATALOG.find(c => c.id === "power"), id = custId("power");
    st.catId = "power"; st.itemId = id; st.bookName = "log splitter";
    st.overrides = {}; st.specSel = {}; st.cond = "good"; st.condSet = true;
    st.complete = true; st.completeSet = true; st.brandTyped = "Champion";
    st.brand = "mid"; st.model = ""; st.detail = "";
    const price = 200, spread = 0.173;
    st.market = {kind:"web", key:mkKey(), mid:price,
                 lo:Math.round(price*(1-spread)), hi:Math.round(price*(1+spread)),
                 n:0, sold:0, date:todayStr(), src:"",
                 note:"researched from the photo, never measured against live listings"};
    const x = calcItem();
    return {price, resale: Math.round(x.resale), checked: x.checked,
            guardKind: x.guard && x.guard.kind, guardCut: x.guard && x.guard.cut,
            guarded: Math.round(x.guardResale),
            nextCustom: custItem(cat).value,
            /* and a rough one must still take the condition hit */
            rough: (() => { st.cond = "rough"; const y = calcItem();
                            st.cond = "good"; return Math.round(y.resale); })()};
  });
  const t = [
    ["the web figure is used as the resale, not shaved by the catalog rate",
     r.resale === r.price],
    ["  it counts as a checked price", r.checked === true],
    ["  and it is graded as the weak evidence it is", r.guardKind === "research"],
    ["  so the LOAN is guarded even though the resale is not shaved",
     r.guardCut > 0 && r.guarded < r.resale],
    ["condition still applies — a rough one is worth less", r.rough < r.resale],
    /* the leak */
    ["the next custom item in that aisle is NOT pre-loaded with it",
     r.nextCustom !== r.price],
  ];
  for (const [what, pass] of t) ok(pass, what);
  ok(!errs.length, "  no page errors" + (errs.length ? ": " + errs[0] : ""));
  await pg.close();
}

/* ROUNDING MUST NOT BREACH THE 25% CEILING.
 * The charge was already under the cap to the cent. Every place that SHOWS
 * it rounds to the nearest dollar, and rounding up turned a legal charge
 * illegal: $510 lent is $127.50 at 25%, the fee tile printed $128, and $128
 * is what gets written on the ticket. Half of all whole-dollar loans between
 * $20 and $3,000 did this.
 * The assertion is what the COUNTER READS, not what the arithmetic holds -
 * testing the raw number would have passed throughout, because the raw
 * number was never the bug. */
console.log("\n  rounding never pushes the charge over the statutory ceiling");
{
  const p = await browser.newPage({viewport:{width:1400,height:900}}); await pinClock(p);
  await p.goto(BASE + "/index.html", {waitUntil:"networkidle"});
  const r = await p.evaluate(() => {
    const bad = {fee: [], total: [], ladder: []};
    const num = s => Number(String(s).replace(/[^0-9.]/g, ""));
    for (const rate of [25, 20, 12]) {
      st.pawnPct = rate;
      for (let loan = 20; loan <= 3000; loan++) {
        const cap = loan * rate / 100;
        const c = pawnCharge(loan);
        /* the $5 minimum is allowed outright by the same subsection and is
           the one case that sits above the percentage on a small loan */
        if (c <= 5) continue;
        const shownFee = num(money(c));
        if (shownFee > cap + 1e-9) bad.fee.push([rate, loan, shownFee, cap]);
        const shownTotal = num(money(loan + c));
        if (shownTotal - loan > cap + 1e-9) bad.total.push([rate, loan, shownTotal - loan, cap]);
        /* day 31-60 is capped at twice the 30-day charge */
        const rung = ladder(loan, c)[1];
        if (num(money(rung.due)) - loan > 2 * cap + 1e-9) bad.ladder.push([rate, loan]);
      }
    }
    /* the sweep left the rate on its last value and the worked example was
       read off 12%, not 25% - it reported $61 and looked like the fix had
       failed. Put the shop's rate back before asking the question. */
    st.pawnPct = 25;
    return {bad, sample: {loan: 510, charge: pawnCharge(510), shown: money(pawnCharge(510))},
            fiveStays: pawnCharge(4) === 5};
  });
  await p.close();
  const one = a => a.length ? ` e.g. rate ${a[0][0]}%, $${a[0][1]} lent shows $${a[0][2]} against a $${Math.round(a[0][3]*100)/100} cap` : "";
  ok(r.bad.fee.length === 0, `the fee the counter reads is never over the cap — ${r.bad.fee.length} breaches${one(r.bad.fee)}`);
  ok(r.bad.total.length === 0, `nor is the total to clear it — ${r.bad.total.length} breaches${one(r.bad.total)}`);
  ok(r.bad.ladder.length === 0, `nor day 31-60, which is capped at twice the 30-day charge — ${r.bad.ladder.length} breaches`);
  ok(r.sample.shown === "$127", `$510 lent reads $127, not the $128 it used to — got ${r.sample.shown}`);
  ok(r.fiveStays, "and the $5 minimum the statute allows outright still stands");
}


/* THE SAME BOX, PRICED TWICE. "These two questions seem to have overlap"
   - reported off the counter screen with a Sega Saturn on it. "What shape
   is it in?" offered New in box at +30%, and "Box and papers?" offered
   Complete in box at +60%; both are true of one sealed console and the
   counter answers both honestly.

   It was latent until spec.mult started reaching measured prices - before
   that the box question was discarded on anything with a book row, so the
   overlap could not fire. Fixing one thing armed another, which is why
   this is a suite and not a note. */
console.log("\n  one box, charged once");
{
  const r = await page.evaluate(() => {
    /* GO RED, DO NOT THROW. Without this the probe died on a
       ReferenceError when the fix was not there, and a stack trace is not
       a red - the loop these run in counts FAIL lines and would have
       called a crashed suite green. Second time this session. */
    if (typeof condList !== "function" || typeof specCoversBox !== "function")
      return {missing:true};
    const row = MODEL_PRICES.find(x => x[2] === "Sega Saturn");
    const put = () => { st.mode="item"; st.flow="ask"; st.catId="elec"; st.itemId="e5c"; st.picked=true;
      st.brand="mid"; st.brandTyped=""; st.brandSet=false; st.model="Sega Saturn"; st.mpNone=false;
      st.mpPin={id:row[0],model:"Sega Saturn"}; st.detail=""; st.bookName=""; st.specSel={};
      st.market=null; st.cond="good"; st.condSet=true; st.complete=true; st.completeSet=true; st.liq=null; };
    const gb = SPEC_CHOICES.e5c.findIndex(g => g.label === "Box and papers");
    const at = (cond, box) => { put(); st.cond=cond; if (box!=null) st.specSel["e5c:"+gb]=box;
                                return Math.round(calcItem().resale); };
    put();
    return {
      offered: condList("e5c").map(c => c.id),
      drill: condList("t1").map(c => c.id),
      loose: at("good", 0), cib: at("good", 2),
      /* st.cond survives an item change, so this is the state a counter
         lands in after pricing a boxed drill and then a console. The
         BUTTON is gone either way; this is about the sum. */
      staleNew: at("new", 2), excCib: at("exc", 2),
      covers: specCoversBox("e5c"), notDrill: specCoversBox("t1"),
    };
  });
  ok(!r.missing, "  the box/condition split is wired at all");
  if (r.missing) { console.log("  (skipping the rest \u2014 nothing to check)"); }
  else {
  ok(r.covers && !r.notDrill,
     `  the console's specs price the box, the drill's do not — ${r.covers} / ${r.notDrill}`);
  ok(r.offered.indexOf("new") < 0,
     `  so New in box is not offered on a console — ${r.offered.join(", ")}`);
  ok(r.drill.indexOf("new") >= 0,
     `  and still is on a drill, where nothing else prices the box — ${r.drill.join(", ")}`);
  /* THE ONE THAT MATTERS. A condition left over from the last item must
     not carry the +30% into a sum whose button no longer exists. */
  ok(r.staleNew === r.excCib,
     `  a leftover "new" cannot charge the box twice — $${r.staleNew} against $${r.excCib}`);
  ok(r.cib > r.loose,
     `  the box is still worth something, once — $${r.loose} loose, $${r.cib} complete in box`);
  ok(r.staleNew < 330,
     `  and a boxed console is $${r.staleNew}, not the $364 two multipliers made of it`);
  }
}


/* "Wouldn't we just need to keep most all items around 50% if we can get
   verified prices from a source such as eBay?" He was right, and the
   shape was worse: the lend rate was the aisle's number plus a liquidity
   adjustment and nothing else, so a Rolex figure built from twelve
   verified sales lent the same share as a guess nobody had looked up. */
console.log("\n  the loan follows the evidence, not the aisle");
{
  const r = await page.evaluate(() => {
    if (typeof lendPct !== "function" || typeof lendEvidence !== "function") return {missing:true};
    const LIQ = id => LIQUIDITY.find(l => l.id === id);
    const mk = (conf, note, src) => ({kind:"list", conf, note, src:src||"https://www.pricecharting.com/x", stale:false});
    const sold = mk("h", "9 eBay sales in the last 90 days", "https://www.ebay.com/sch/i.html?_nkw=x&LH_Sold=1");
    const thin = mk("l", "Four listings on the whole page — treat the figure as thin");
    const asks = mk("m", "29 listings, asking prices - no sold data", "https://www.ebay.com/sch/i.html?_nkw=x");
    const hand = {kind:"hand", conf:"h", note:"", src:"", stale:false};
    return {
      bands: {sold:lendEvidence(sold), thin:lendEvidence(thin), asks:lendEvidence(asks), hand:lendEvidence(hand)},
      /* electronics, 25% base, slow band: the Saturn's own shape */
      saturnBefore: Math.max(10, 25 + LIQ("slow").adj),
      saturnAfter:  lendPct(25, LIQ("slow"), thin),
      verifiedSlow: lendPct(25, LIQ("slow"), sold),
      verifiedFast: lendPct(25, LIQ("fast"), sold),
      /* a gun: the aisle already lends 50, the evidence band is lower */
      gunToday: Math.max(10, 50 + LIQ("normal").adj),
      gunAfter: lendPct(50, LIQ("normal"), thin),
      /* nothing looked up at all */
      unchecked: lendPct(25, LIQ("slow"), null),
      capped: lendPct(90, LIQ("fast"), sold),
    };
  });
  ok(!r.missing, "  the evidence-led lend rate is wired at all");
  if (r.missing) console.log("  (skipping the rest)");
  else {
  ok(r.bands.sold === "sold" && r.bands.thin === "thin" && r.bands.asks === "asking",
     `  sales, thin sales and asking prices are told apart — ${r.bands.sold}/${r.bands.thin}/${r.bands.asks}`);
  /* A figure the counter typed is his own judgement with the thing in his
     hands. It is not the book's evidence to grade. */
  ok(r.bands.hand === null, "  and his own typed figure is not graded at all");
  ok(r.saturnAfter > r.saturnBefore,
     `  a thin but real figure lifts the Saturn — ${r.saturnBefore}% to ${r.saturnAfter}%`);
  ok(r.verifiedSlow > r.saturnAfter && r.verifiedFast > r.verifiedSlow,
     `  and real sales lift it further, less the time it sits — thin ${r.saturnAfter}%, sold-slow ${r.verifiedSlow}%, sold-fast ${r.verifiedFast}%`);
  /* THE ONE THAT PROTECTS HIM. The rule may raise a rate and may never cut
     one he has been working to for months. */
  ok(r.gunAfter === r.gunToday,
     `  where the aisle already lends more, the aisle wins — gun stays ${r.gunAfter}%`);
  ok(r.unchecked === Math.max(10, 25 + (-13)),
     `  nothing looked up lends exactly what it lent before — ${r.unchecked}%`);
  ok(r.capped <= 50, `  and nothing lends over half of resale — ${r.capped}%`);
  }
}


/* "dont have alot of instrument options" - three kinds covered the whole
   aisle, two guitars and an amp, so a school trumpet or a drum kit fell
   to "Not on any list - I set the price". Eight more, each with the two
   questions that actually move its price. */
console.log("\n  the instruments aisle covers what walks in");
{
  const r = await page.evaluate(() => {
    /* GO RED, DO NOT THROW - third time this session. Without this the
       probe died on SPEC_CHOICES.m7 being undefined when the rows were not
       there, and the loop these run in counts FAIL lines, so a crashed
       suite reads as green. */
    if (!SPEC_CHOICES.m7 || !CATALOG.find(x => x.id === "music").items.some(i => i.id === "m7"))
      return {missing:true};
    const c = CATALOG.find(x => x.id === "music");
    const look = q => { const rows = omniRows(q).rows; if (!rows.length) return "NO RESULT";
                        omniPick(rows[0]); const x = calcItem(); return x.item ? x.item.name : "?"; };
    const priced = id => { st.mode="item"; st.flow="ask"; st.catId="music"; st.itemId=id; st.picked=true;
      st.brand="mid"; st.brandTyped=""; st.brandSet=false; st.model=""; st.mpNone=true; st.mpPin=null;
      st.detail=""; st.bookName=""; st.specSel={}; st.market=null; st.cond="good"; st.condSet=true;
      st.complete=true; st.completeSet=true; st.liq=null; return Math.round(calcItem().resale); };
    const spec = id => (SPEC_CHOICES[id] || []).map(g => ({label:g.label, m:g.options.map(o => o.m)}));
    /* The horn question, at both ends: a sax that will not play against one
       that does. It is the largest single multiplier in the aisle and the
       reason these rows exist at all. */
    const sax = (() => { priced("m7");
      const gi = SPEC_CHOICES.m7.findIndex(g => g.label === "Does it play?");
      const at = oi => { priced("m7"); st.specSel["m7:"+gi] = oi; return Math.round(calcItem().resale); };
      return {plays: at(0), broken: at(1)}; })();
    return {
      kinds: c.items.length,
      names: c.items.map(i => i.name),
      routes: {bass:look("bass guitar"), keys:look("keyboard"), drums:look("drum set"),
               sax:look("saxophone"), clar:look("clarinet"), trum:look("trumpet"),
               fiddle:look("violin"), pa:look("pa speaker"), banjo:look("banjo"), mando:look("mandolin")},
      specs: Object.fromEntries(["m4","m5","m6","m7","m8","m9","m10","m11"].map(id => [id, spec(id)])),
      ov: Object.fromEntries(["m4","m5","m6","m7","m8","m9","m10","m11"]
            .map(id => [id, !!(ITEM_OVERRIDES[id] && ITEM_OVERRIDES[id].killer && ITEM_OVERRIDES[id].tiers)])),
      sax,
      values: Object.fromEntries(["m4","m5","m6","m7","m8","m9","m10","m11"].map(id => [id, priced(id)])),
    };
  });
  ok(!r.missing, "  the new instrument rows are there at all");
  if (r.missing) console.log("  (skipping the rest)");
  else {
  ok(r.kinds === 11, `  eleven kinds, not three — ${r.kinds}`);
  const want = {bass:"Bass guitar", keys:"Keyboard / digital piano", drums:"Drum kit",
                sax:"Saxophone", clar:"Band instrument — school", trum:"Band instrument — school",
                fiddle:"Violin / fiddle", pa:"PA / powered speaker", banjo:"Banjo / mandolin",
                mando:"Banjo / mandolin"};
  const wrong = Object.keys(want).filter(k => r.routes[k] !== want[k]);
  ok(wrong.length === 0,
     wrong.length ? `  typing these lands wrong: ` + wrong.map(k => `${k} -> ${r.routes[k]}`).join("; ")
                  : "  and typing any of them lands on its own row");
  /* Each new row has to say its own killer and its own tier list. The
     aisle's are guitar lines - "cracked neck, warped top" says nothing to
     a man holding a trumpet. */
  const noOv = Object.keys(r.ov).filter(k => !r.ov[k]);
  ok(noOv.length === 0,
     noOv.length ? `  no killer or tiers of their own: ${noOv.join(", ")}`
                 : "  each says its own killer and its own makers");
  /* Two live questions apiece, and live means the options differ - the
     dead-question sweep would catch a flat group, but not before it
     shipped. */
  const flat = Object.entries(r.specs).filter(([id, gs]) =>
    gs.length < 2 || gs.some(g => new Set(g.m).size === 1));
  ok(flat.length === 0,
     flat.length ? `  these ask something that cannot move the price: ${flat.map(([id]) => id).join(", ")}`
                 : "  two questions each, and every one of them moves the number");
  ok(r.sax.broken < r.sax.plays * 0.6,
     `  a horn that will not play is priced like one — $${r.sax.plays} against $${r.sax.broken}`);
  /* Nothing silly: every new row has to land somewhere a counter would
     recognise rather than at $3 or $3,000. */
  const silly = Object.entries(r.values).filter(([id, v]) => v < 40 || v > 600);
  ok(silly.length === 0,
     silly.length ? `  values out of range: ${silly.map(([i,v]) => i+" $"+v).join(", ")}`
                  : `  and every one prices somewhere a counter would recognise — $${Math.min(...Object.values(r.values))} to $${Math.max(...Object.values(r.values))}`);
  }
}

/* THREE GUN ROWS PRICE A USED GUN AT OR ABOVE A NEW ONE. Measured against
   the dealer listings already in tools/gunbroker/kygunco-cache.json, taking
   the median of only those listings that carry every word of the model name
   - the first pass took the cheapest and "found" a new Sig P229 at $151,
   which was a magazine. 24 to 41 real listings a row:

     Browning BPS           $525-725 used   $667 new   1.09x
     Remington 870 Express  $300-400 used   $381 new   1.05x
     Mossberg 590 / 590A1   $380-550 used   $525 new   1.05x

   The numbers are not fixed here, because fixing them needs sold data and
   inventing one would be the third time this project dressed a guess as a
   measurement. What IS fixed is the silence: the row now says so on the
   card, with the figure and where it came from, so nobody lends the top of
   a range that is above new without being told. */
console.log("\n  a used gun is not worth more than a new one, and says so");
{
  const r = await page.evaluate(() => {
    const out = {};
    for (const [id, q] of [["a1","remington 870 express"],["a4","mossberg 590"],["a8","browning bps"]]) {
      const rows = omniRows(q).rows;
      if (!rows.length) { out[id] = {missing:true}; continue; }
      omniPick(rows[0]);
      const x = calcItem();
      /* THE TEST WAS RIGHT AND THE INTENT MOVED - it is the second kind of
         failure CLAUDE.md names, not a stale assertion. It asserted on the
         words "CHECK BEFORE LENDING" inside the row's NOTE, because that
         is where the warning was written: as prose, in the same string as
         everything else the row had to say.

         The figure now lives in MODEL_NEW and the sentence is built by
         newCeilingHTML, so the note no longer carries it and could not -
         that was the point of moving it, since prose cannot be checked and
         drifts from the numbers beside it.

         What has NOT changed is what this block is for: the counter must
         be warned before lending near the top of a range that is above
         new, and must be told what the ceiling is and where it came from.
         So the assertions keep their names and read the card instead.

         It earned its keep in the move, too. The first cut of the new line
         dropped "median of 24 dealer listings" and these two lines went
         red within the hour - a warning with no evidence behind it, which
         is the one thing this book does not do anywhere else. */
      const seen = document.body.innerText;
      const line = (seen.match(/A new one runs about[^\n]*/) || [""])[0];
      out[id] = {
        onRow: x.checked && x.market ? x.market.name : "",
        warns: /above new/.test(line),
        /* the warning is useless without the figure that justifies it */
        hasFigure: /\$\d+/.test(line) && /median of \d+ dealer listings/.test(line),
        onScreen: /A new one runs about/.test(seen),
        /* and the ceiling must be real data, never read off the used price */
        fromTable: !!(x.market && x.market.newAt && x.market.newAt.price > 0),
      };
    }
    /* and a row with no such problem must NOT carry the warning, or it is
       noise the counter learns to scroll past */
    const rows = omniRows("glock 19").rows; omniPick(rows[0]);
    const g = calcItem();
    out.clean = { name: (g.market && g.market.name) || "",
                  warns: /A new one runs about|above new/.test(document.body.innerText) };
    return out;
  });
  /* a1 CAME OFF THIS LIST ON 5 NOV, AND NOT BY REPOINTING A TEST TO MAKE
     IT GREEN. Its $381 was from 1 August and was simply too low: the
     desk's own sold pass reads used 870 Expresses at $355-$430, so an
     ordinary gun tripped the warning, and a warning that fires on ordinary
     stock is one the counter learns to scroll past. Re-measured against
     Sportsman's, who publish the line: MSRP $400, street $389-$589, and
     the cheapest new one they stock is $479.99. At $480 the row is no
     longer above new, which is the truth about the row and not a
     concession to the suite.
     So a1 moves to the other side of this block - it must now be QUIET -
     and a4 and a8 keep every assertion they had. The rule under test is
     untouched. */
  for (const id of ["a4","a8"]) {
    ok(!r[id].missing && r[id].warns,
       `  ${id} ${r[id].onRow || "NOT REACHED"} warns before the top of its range`);
    ok(!r[id].missing && r[id].hasFigure,
       `  ${id} names the new price and how many listings it came from`);
    ok(!r[id].missing && r[id].fromTable,
       `  ${id} takes its ceiling from the table, not off the used price`);
  }
  ok(!r.a1.missing && !r.a1.warns,
     `  a1 ${r.a1.onRow || "NOT REACHED"} is no longer above new, so it says nothing`);
  /* AND IT STILL HAS A CEILING ON FILE. Silence because the ceiling was
     deleted would pass the line above and be a different bug entirely. */
  ok(!r.a1.missing && r.a1.fromTable,
     "  and still takes a ceiling from the table, it just does not breach it");
  ok(r.a4.onScreen, "  and the warning reaches the counter screen, not just the data");
  ok(!r.clean.warns, "  while a row with no such problem stays quiet");
}


/* "why are we showing 2 months arbitrarily?" and "we need to show our buy
   at percent for items, so i can see how we got to certain numbers."

   Neither was arbitrary and neither said so, which at a counter is the
   same thing. Two months is s. 539.001's own clock - day 30 the ticket
   matures, day 60 it is forfeit - so it is the end of the clock rather
   than a guess at how long he will take. And the gold card has said
   "buying 75% of melt" since he asked for it there; the item card printed
   two numbers and the resale they came from and left the arithmetic
   between them unstated. */
console.log("\n  the card shows its own arithmetic, and says which day is which");
{
  const r = await page.evaluate(() => {
    const rows = omniRows("sega saturn").rows;
    if (!rows.length) return {missing:true};
    omniPick(rows[0]);
    st.cond = "good"; st.condSet = true; st.completeSet = true; st.flow = "ask";
    (SPEC_CHOICES[st.itemId] || []).forEach((g, i) => { st.specSel[st.itemId + ":" + i] = specBase(g); });
    st.mpNone = true;
    const q = askQueue(calcItem());
    st.askAt = q.length - 1;
    /* The evidence line is on the answer card, which is the Item tab. An
       earlier block selects Pawn and st.itemTab persists, so without this
       the body held no such line and the match came back null/null. Set
       the tab you mean rather than inheriting the last one. */
    st.itemTab = "item";
    render();
    const x = calcItem();
    const t = document.body.innerText.replace(/\s+/g, " ");
    const said = t.match(/Buying at (\d+)% of that, lending (\d+)%/);
    return {
      open: askQueue(x).filter(z => !z.answered).map(z => z.id),
      buyPct: Math.round(x.buy / x.resale * 100),
      lendPct: Math.round(x.target / x.resale * 100),
      saidBuy: said ? Number(said[1]) : null,
      saidLend: said ? Number(said[2]) : null,
      /* The day-30 figure belongs to the ANSWER CARD, not this panel -
         putting it in both is the duplication the rail was cut for, and
         the suite above catches it. This only checks the panel names the
         day it is actually about. */
      day60: /If he runs to the last day \u2014 day 60/.test(t),
      why: /Day 30 the ticket matures, day 60 it is forfeit/.test(t),
      /* the word that was there before and explained nothing */
      bare: /Total to clear it \u2014 2 months/.test(t),
    };
  });
  ok(!r.missing && r.open.length === 0, "  the run finishes, so the answer card is on screen");
  /* THE ONE THAT MATTERS. A percentage worked out a second time in the
     view is how the melt card once claimed 48% while handing over 42%.
     These have to be the figures calcItem actually produced. */
  ok(r.saidBuy === r.buyPct && r.saidLend === r.lendPct,
     `  the printed share IS the share \u2014 says ${r.saidBuy}/${r.saidLend}, pays ${r.buyPct}/${r.lendPct}`);
  ok(r.day60, "  the second month is named by its day, not left as \"2 months\"");
  ok(r.why, "  and the card says why sixty days, rather than leaving it a guess");
  ok(!r.bare, "  the unexplained \"2 months\" line is gone");
}


await browser.close();
console.log(fails ? "\n  " + fails + " FAILED\n" : "\n  all passed\n");
process.exit(fails ? 1 : 0);

