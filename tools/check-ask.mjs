/* One question on the screen.
 *
 * Asked for repeatedly and not actually built until now. "One page at a
 * time" was four PAGES, and the first still carried six questions in a
 * scrolling card - brand, tier, platform, kit, model, specs. A form wearing
 * a pager. This suite holds the real thing: one question, big answers,
 * answering moves on by itself, and the specifics are questions in the run
 * rather than fields buried under it. */
import {createRequire} from "node:module";
import {execSync} from "node:child_process";

/* Same resolution the other suites use: playwright lives in the global
   root here, not beside the repo. */
const req = createRequire(import.meta.url);
let chromium = null;
const tries = [process.env.PW_MODULE, "playwright"];
try { tries.push(execSync("npm root -g", {encoding:"utf8"}).trim() + "/playwright"); } catch (e) {}
for (const m of tries.filter(Boolean)) { try { ({chromium} = req(m)); break; } catch (e) {} }
if (!chromium) { console.error("playwright not found - set PW_MODULE."); process.exit(2); }

const BASE = process.env.PD_BASE || "http://127.0.0.1:8099";
const EXE  = process.env.PW_CHROME || "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome";

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log("  ok    " + m); } else { fail++; console.log("  FAIL  " + m); } };

/* THE CLOCK IS PINNED, 20 DEC. These assertions drive a Sega Saturn whose
   price row is dated 29 Sep. Once a row is old enough the desk asks what the
   thing is worth instead of trusting it, which is right, and it left this
   suite red on the calendar alone: same code, green on 5 Nov, red on 20 Dec.
   The weekly harvest will not push past a red suite, so it has to be a test
   of the code and not of the date. */
const pinClock = (p) => p.clock.setFixedTime(new Date("2026-11-05T15:00:00Z"));
const browser = await chromium.launch({ executablePath: EXE });
const page = await browser.newPage({ viewport: { width: 900, height: 1100 } }); await pinClock(page);
const errs = [];
page.on("pageerror", e => errs.push(String(e)));
await page.goto(BASE + "/index.html", { waitUntil: "networkidle" });

const start = (itemId) => page.evaluate((id) => {
  const c = CATALOG.find(x => x.items.some(i => i.id === id));
  st.flow = "ask"; st.mode = "item"; st.catId = c.id; st.itemId = id; st.picked = true;
  st.askAt = 0; st.brand = "mid"; st.brandTyped = ""; st.specSel = {};
  st.condSet = false; st.completeSet = false; st.complete = true; st.market = null;
  render();
}, itemId);

const read = () => page.evaluate(() => {
  const c = document.getElementById("askCard");
  if (!c) return null;
  /* Once every question is answered the card stops being a question and
     becomes the answer - no .askQ at all - so the walk has to be able to
     see that rather than falling over on it. */
  const qEl = c.querySelector(".askQ");
  return { where: c.querySelector(".askWhere").textContent.trim(),
    /* the queue itself, for rules about what the run CONTAINS rather than
       about where a particular walk happened to stop */
    queue: askQueue(calcItem()).map(z => z.id),
    finished: !qEl && !!c.querySelector(".askDone"),
    q: qEl ? qEl.textContent.trim() : "",
    opts: [...c.querySelectorAll(".askOpt .askT")].map(t => t.textContent.trim()),
    dots: c.querySelectorAll(".askDots i").length,
    done: c.querySelectorAll(".askDots i.done").length,
    /* Question one carries no backward MOVE at all now - it carries a live
       "Pick another" that leaves the run, because a dead Back there was
       reported as broken and fairly so. */
    backOff: !c.querySelector('[data-askmove="-1"]'),
    outBtn: !!c.querySelector("[data-askout]"),
    /* The last card no longer carries a forward MOVE at all - it carries a
       live "See the detail" instead of a dead button labelled Next. */
    nextOff: !c.querySelector('[data-askmove="1"]'),
    doneBtn: (c.querySelector('[data-askdone]') || {}).textContent,
    cards: document.querySelectorAll("#view > .card, #view .colQ > .card").length };
});

console.log("\none question at a time\n");

await start("t1");
let r = await read();
ok(!!r, "the run renders at all");
/* SEVEN, not eight. The drill's specs already ask what came with it, so
   the aisle's "is it all there" no longer fires for it — being asked both
   is what let the same missing battery be priced twice. The completeness
   question itself is still checked, below, on an item that still has it. */
ok(/^1 of 7/.test(r.where), "a cordless drill asks seven questions — " + r.where);
ok(/make/i.test(r.q), "it opens on the make — " + r.q);
ok(r.backOff && r.outBtn,
   "  question one offers a way out of the run, not a backward step");
ok(r.dots === 7, "  a dot for every question, got " + r.dots);

/* the whole point: answering moves on */
await page.click(".askOpt");
r = await read();
ok(/^2 of 7/.test(r.where), "answering moves to the next by itself — " + r.where);
ok(r.done >= 1, "  and the one behind is marked done, got " + r.done);
ok(!r.backOff, "  a real Back appears once there is something behind you");

/* the specifics ARE the questions, not fields under them */
const seen = [];
await start("t1");
/* Not every question is a row of buttons - "Which one is it?" and the
   price are typed - so a question with nothing to tap is stepped past with
   Next rather than ending the walk. */
const seenOpts = [];
for (let i = 0; i < 9; i++) {
  const s = await read(); if (!s) break;
  seen.push(s.q); seenOpts.push((s.opts||[]).join(" "));
  const b = await page.$(".askOpt");
  if (b && s.opts.length) { await b.click(); }
  else { const n = await page.$('[data-askmove="1"]:not([disabled])'); if (!n) break; await n.click(); }
  await page.waitForTimeout(120);
}
const all = (seen.join(" | ") + " || " + seenOpts.join(" ")).toLowerCase();
/* HOW MANY BATTERIES, NOT WHAT VOLTAGE. This matched "battery|platform"
   against the question TITLES, and the title it was catching was "Battery
   platform" - 18/20V against 12V, which is a fact about the model and is
   answered by the record now, so it is no longer asked. The question this
   assertion is actually about is "What came with it?", whose options are
   two batteries, one battery, or tool only - and that one still has to be
   asked, because it is about the box in front of you. So it is matched on
   the options, where the meaning lives, rather than on a title. */
ok(/batteries/.test(all),
   "how many batteries is still a question in the run — " + seen.join(" | "));
ok(!/battery platform/.test(seen.join(" | ").toLowerCase()),
   "  and the voltage is not, because the model settles that");
ok(/tool only|came with it|batter/.test(all),
   "  so is what came with it — which for this item IS the completeness question");
/* Was matched on the WALK - whether stepping through landed on the price
   card. It no longer does for this item, and that is the tool improving:
   the walker taps the first option on the model card, which pins a measured
   row, which answers the price - and advancing now skips a question that is
   already answered instead of parking on it. The rule was never "the walk
   visits it": it is that the price is a question IN the run rather than a
   separate page, so that is what is checked, on the queue itself. */
ok(r.queue && r.queue.includes("worth"),
   "  and the price is a question in the run, not a separate page \u2014 " + (r.queue||[]).join(" > "));

/* a simpler item asks fewer - the queue is built from the item */
await start("e1");
r = await read();
const n = Number((r.where.match(/of (\d+)/) || [])[1]);
ok(n >= 2, "a TV builds its own queue, " + n + " questions");

/* the dots are navigation, not decoration */
await start("t1");
await page.evaluate(() => { document.querySelectorAll(".askDots i")[3].click(); });
r = await read();
ok(/^4 of/.test(r.where), "tapping a dot jumps to that question — " + r.where);

/* nothing else on screen to scroll past */
ok(r.cards <= 5, "the run is the screen, not one card among many — " + r.cards + " cards");

/* The make is usually written on the thing that was picked.
   "DeWalt 20V drill kit" came off the price list and the make question
   opened with Ryobi / Ridgid lit, because st.brand defaults to "mid" and
   nothing read the name. Mid against top is 40% of the price - not a
   question left unanswered, an answer given wrongly. */
console.log("\n  the make is read off the name");
{
  const r = await page.evaluate(() => {
    const pick = (bookName, typed) => {
      const c = CATALOG.find(x => x.items.some(i => i.id === "t1"));
      st.flow="ask"; st.mode="item"; st.catId=c.id; st.itemId="t1"; st.picked=true; st.askAt=0;
      st.brand="mid"; st.brandTyped=typed||""; st.bookName=bookName||"";
      /* The model is part of which item this is, and the make is read off
         it - so a model left behind by an earlier block reads as that
         block's make. It leaked "DeWalt" into a Ryobi and priced it top
         tier. Now that a measured model can be tapped, this has to be
         cleared like everything else. */
      st.model=""; st.detail="";
      st.specSel={}; st.market=null; st.brandSet=false;
    st.mpPin=null; st.mpNone=false; st.brandQ="";
      /* A fresh item means no pinned model row and no make left in the
         search box from the block before - both are now tappable, so an
         earlier block can leave them set. */
      st.mpPin=null; st.mpNone=false; st.brandQ="";
      if (typed) { const h = brandLookup(st.catId, typed); if (h) st.brand = h.tier; }
      render();
      const x = calcItem();
      const lit = [...document.querySelectorAll(".askOpt")].find(b => b.classList.contains("on"));
      return {tier:x.brandTier, named:x.namedBrand||null, mult:x.brandMult,
              lit: lit ? lit.querySelector(".askT").textContent.trim() : null,
              hint: (document.querySelector("#askCard .cardHint")||{}).textContent||""};
    };
    return {dewalt: pick("DeWalt 20V drill kit"), ryobi: pick("Ryobi One+ drill kit"),
            blank: pick("Cordless drill"), typed: pick("DeWalt 20V drill kit", "Harbor Freight")};
  });
  ok(r.dewalt.tier === "hi" && r.dewalt.mult === 1.4,
     "a DeWalt off the price list prices as top tier, not standard — " + r.dewalt.tier + " x" + r.dewalt.mult);
  ok(/DeWalt/.test(r.dewalt.lit || "") && /read off the name/.test(r.dewalt.hint),
     "  the right tier is lit and says where it came from");
  ok(r.ryobi.tier === "mid" && /Ryobi/.test(r.ryobi.named || ""),
     "a Ryobi reads as standard — " + r.ryobi.tier);
  ok(r.blank.lit === null,
     "a name with no make in it lights NOTHING — a default is not an answer somebody gave");
  ok(/standard tier until you say/.test(r.blank.hint),
     "  and says the price is using standard until told");
  ok(r.typed.tier === "lo" && r.typed.mult < 1,
     "a make typed by hand beats the one read off the name — " + r.typed.tier);
}

/* Typing "Sony Laptop" lit "Apple / Samsung flagship" and explained
   nothing. The TIER was right - the buttons are named after their
   examples and Sony keeps company with Apple - but on the screen it read
   as the desk calling a Sony an Apple, with no line anywhere saying where
   that came from. Whatever the desk knows the make to be, it has to say
   the make out loud.
   And the make can arrive three ways: written in the catalog row, typed
   into the brand box, or sitting in the model picked off the list. The
   third was not being read at all, so "DeWalt 20V drill kit" - the make
   is the first word of it - still priced as a standard brand. */
console.log("\n  whatever make the desk knows, it says out loud");
{
  const r = await page.evaluate(() => {
    const look = (catId, itemId, typed, model) => {
      const c = CATALOG.find(x => x.id === catId);
      st.flow="ask"; st.mode="item"; st.catId=catId; st.itemId=itemId; st.picked=true; st.askAt=0;
      st.brand="mid"; st.brandTyped=typed||""; st.model=model||""; st.bookName="";
      st.specSel={}; st.market=null; st.brandSet=false;
    st.mpPin=null; st.mpNone=false; st.brandQ="";
      /* A fresh item means no pinned model row and no make left in the
         search box from the block before - both are now tappable, so an
         earlier block can leave them set. */
      st.mpPin=null; st.mpNone=false; st.brandQ="";
      if (typed) { const h = brandLookup(catId, typed); if (h) st.brand = h.tier; }
      render();
      const x = calcItem();
      const lit = [...document.querySelectorAll(".askOpt")].find(b => b.classList.contains("on"));
      return {tier:x.brandTier, mult:x.brandMult,
              lit: lit ? lit.querySelector(".askT").textContent.trim() : null,
              sub: lit && lit.querySelector(".askS") ? lit.querySelector(".askS").textContent.trim() : "",
              hint: (document.querySelector("#askCard .cardHint")||{}).textContent||""};
    };
    return {sony:  look("elec", "e2", "Sony"),
            model: look("tools", "t1", "", "DeWalt 20V drill kit"),
            none:  look("elec", "e2", "")};
  });
  ok(r.sony.lit === "Sony",
     'a Sony laptop lights a button that says SONY, not somebody else\'s name — got ' + JSON.stringify(r.sony.lit));
  ok(/Apple/.test(r.sony.sub),
     "  with the tier it sits in underneath, so the tap is still obvious — " + r.sony.sub);
  ok(/Sony/.test(r.sony.hint) && /read off the name/.test(r.sony.hint),
     "  and a line saying where the make came from — " + r.sony.hint);
  ok(r.sony.tier === "hi", "  the tier itself was never wrong — " + r.sony.tier);
  ok(r.model.tier === "hi" && r.model.mult === 1.4,
     "the make in the MODEL is read too: DeWalt 20V drill kit prices as top tier — " + r.model.tier + " x" + r.model.mult);
  ok(r.model.lit === "DeWalt", "  and that button says DeWalt — got " + JSON.stringify(r.model.lit));
  ok(r.none.lit === null && /standard tier until you say/.test(r.none.hint),
     "a laptop with no make anywhere still lights nothing");
}

/* A tier tapped by hand has to beat the one read off the name, and go on
   beating it. It did not: namedBrand was recomputed on every render and
   won outright, so on a DeWalt row the tap moved the button and left the
   price where it was. */
console.log("\n  a tap overrules what was read off the name");
{
  const r = await page.evaluate(() => {
    const c = CATALOG.find(x => x.items.some(i => i.id === "t1"));
    st.flow="ask"; st.mode="item"; st.catId=c.id; st.itemId="t1"; st.picked=true; st.askAt=0;
    st.brand="mid"; st.brandTyped=""; st.model="DeWalt 20V drill kit"; st.bookName="";
    st.specSel={}; st.market=null; st.brandSet=false;
    st.mpPin=null; st.mpNone=false; st.brandQ="";
    render();
    const before = calcItem().brandMult;
    document.querySelector('[data-ask="brand"][data-askv="lo"]').click();
    st.askAt = 0; render();
    const x = calcItem();
    const lit = [...document.querySelectorAll(".askOpt")].find(b => b.classList.contains("on"));
    return {before, after: x.brandMult, tier: x.brandTier,
            lit: lit ? lit.querySelector(".askT").textContent.trim() : null};
  });
  ok(r.before === 1.4, "reads DeWalt off the model first — x" + r.before);
  ok(r.after < r.before && r.tier === "lo",
     "tapping the budget tier actually moves the PRICE, not just the button — x" + r.before + " → x" + r.after);
  ok(/Harbor Freight/.test(r.lit || ""), "  and the budget button is the lit one — " + r.lit);
}

/* brandSet is what makes a tap stick, so it has to be cleared when the
   next thing is put on the counter - otherwise one override silences the
   name-reading for every item after it. */
console.log("\n  the override does not follow you to the next item");
{
  const r = await page.evaluate(() => {
    const c = CATALOG.find(x => x.items.some(i => i.id === "t1"));
    st.flow="ask"; st.mode="item"; st.catId=c.id; st.itemId="t1"; st.picked=true;
    st.brand="mid"; st.brandTyped=""; st.model="DeWalt 20V drill kit"; st.brandSet=false;
    st.specSel={}; st.market=null; st.askAt=0; render();
    document.querySelector('[data-ask="brand"][data-askv="lo"]').click();
    const stuck = st.brandSet;
    startOver();
    return {stuck, after: st.brandSet};
  });
  ok(r.stuck === true, "the tap is remembered while that item is on the counter");
  ok(r.after === false, "  and forgotten when the next one is — got " + r.after);
}

/* THE SWEEP. Every make on every book, read back out of a sentence.
   The one-word scan could not see a make whose name is two words - 82 of
   them - and stopped at the first word it knew on five more, so a Fender
   Squier priced as a Fender and a Grand Seiko lost its premium. Nothing
   may read to a tier that is not its own. */
console.log("\n  every make on the books reads to its own tier");
{
  const r = await page.evaluate(() => {
    const wrong = [], blind = [];
    for (const catId of Object.keys(BRANDBOOK))
      for (const tier of ["hi","mid","lo"])
        for (const nm of BRANDBOOK[catId][tier]) {
          st.catId = catId; st.itemId = "__none__";
          const h = brandFromName(catId, nm + " 1234 thing");
          if (!h) blind.push(catId + " " + nm);
          else if (h.tier !== tier) wrong.push(catId + " " + nm + " -> " + h.name + " " + h.tier);
        }
    return {wrong, blind, total: Object.keys(BRANDBOOK).length};
  });
  ok(r.wrong.length === 0,
     "no make reads as a DIFFERENT tier than its own — " + (r.wrong.slice(0,4).join(" | ") || "none"));
  ok(r.blind.length === 0,
     "no make on the books is invisible to the reader — " + (r.blind.slice(0,6).join(" | ") || "none"));
}

/* An item's own brand list belongs to that item's category. It was applied
   whatever category was asked about, so the last thing priced decided which
   book answered: after a Harbor Freight generator, "black & decker drill"
   was handed the DeWalt row at +40%. The same search has to give the same
   answer whatever came before it. */
console.log("\n  one search, one answer, whatever came before it");
{
  const r = await page.evaluate(() => {
    const run = (q) => { st.catId = "tools"; st.itemId = "t1";
                         return brandInText("tools", q); };
    const clean = run("DeWalt 20V drill kit");
    /* park on an item that carries its own brand list, in another category */
    st.catId = "power"; st.itemId = "p7";
    const after = brandInText("tools", "DeWalt 20V drill kit");
    return {clean: clean && clean.name, after: after && after.name};
  });
  ok(r.clean === "DeWalt", "reads DeWalt from the tools book — " + r.clean);
  ok(r.after === "DeWalt",
     "  and still does while parked on a generator — got " + r.after);
}

/* Two-letter makes were unreachable: the three-character floor guarded the
   CONTAINMENT match and was applied to every match, so LG, GE, HK, FN, CZ
   and DC were on the books and could not be looked up. An LG set the book
   calls top tier read as no maker at all. */
console.log("\n  the two-letter makes are reachable");
{
  const r = await page.evaluate(() => {
    const out = {};
    for (const [cat, nm] of [["elec","LG"],["appl","GE"],["guns","CZ"],["guns","FN"],["guns","HK"]]) {
      st.catId = cat; st.itemId = "__none__";
      const h = brandLookup(cat, nm);
      out[nm] = h ? h.name + ":" + h.tier : null;
    }
    st.catId = "tools"; st.itemId = "__none__";
    out.junk = brandLookup("tools", "zz");
    return out;
  });
  ok(r.LG && r.GE && r.CZ && r.FN && r.HK,
     "LG, GE, CZ, FN and HK all look up — " + JSON.stringify(r));
  ok(r.junk === null, "  and a two-letter non-make still finds nothing");
}

/* The measured rows are named tools and the maker is most of what one is
   worth, but nothing compared it to the make that was typed. "milwaukee
   drill" put the DeWalt row on top and the Milwaukee row third - $65-110
   offered for a tool the desk's own row prices at $150-220. */
console.log("\n  a measured row may not carry somebody else's make");
{
  const r = await page.evaluate(() => {
    const first = (q) => { const {rows} = omniRows(q);
      const m = rows.find(x => x.kind === "mp"); return m ? m.mp[2] : null; };
    return {mil: first("milwaukee drill"), dew: first("dewalt drill"),
            bnd: first("black & decker drill"), plain: first("drill kit")};
  });
  ok(/Milwaukee/.test(r.mil || ""), '"milwaukee drill" offers the Milwaukee row — ' + r.mil);
  ok(/DeWalt/.test(r.dew || ""),    '"dewalt drill" still offers the DeWalt row — ' + r.dew);
  ok(r.bnd === null,
     '"black & decker drill" is offered no named row at all rather than a DeWalt — ' + r.bnd);
  ok(r.plain !== null, "  a search naming no make still reaches them — " + r.plain);
}

/* A word the parser already placed is not a word the entry has to carry.
   Built from the raw query, "55" and "inch" counted as unmatched, so the
   TV row was called a miss and "not on the lists" went above it - on the
   commonest thing in the shop, taking the make down with it. */
console.log("\n  a size the desk understood is not a different item");
{
  const r = await page.evaluate(() => {
    const kinds = (q) => omniRows(q).rows.map(x => x.kind);
    return {tv: kinds("samsung 55 inch tv"), bare: kinds("samsung tv"),
            pods: kinds("apple airpods pro"),
            miss: kinds("zzz nonesuch widget 9000")};
  });
  ok(r.tv[0] === "item", '"samsung 55 inch tv" leads with the TV row — ' + r.tv.join(","));
  ok(r.bare[0] === "item", "  as it always did without the size — " + r.bare.join(","));
  /* This asked for something the desk had never heard of, and AirPods Pro
     was the example - until the electronics harvest priced it off ten real
     sales. A model the desk now KNOWS is the right answer to lead with, so
     the example moved to something still genuinely absent. */
  ok(r.pods[0] === "mp",
     "  a model the desk has since measured leads with that row — " + r.pods.join(","));
  ok(r.miss[0] === "own",
     "  and a real miss is still offered as one, not forced onto a row — " + r.miss.join(","));
}

/* THE DESK MUST ANSWER - BUT ONLY ONCE IT HAS BEEN ASKED.

   This test used to assert the opposite, and it was right at the time. The
   desk computed a resale value from its own price book, refused to show any
   of it, and said "No resale value yet"; on an unconnected tablet the tool
   never answered at all. The fix was to show the built-in figure with an
   estimate label on it.

   The label was not enough. A Samsung tablet with no model named came back
   "pay up to $40, resells for $168" in mint green, with the caveat under it
   in small orange - and a Galaxy Tab runs from a Tab A7 Lite at about $45
   to a Tab S9 Ultra ten times that. The counter read the number, not the
   caveat, which is what numbers are for.

   So the contract is now: no figure until the run has been made - make,
   model, the specs that move the price, what it sells for, and the shape.
   The stranding this test was written to prevent is still prevented,
   because the strip never goes blank and always says what is outstanding,
   and because "what does it sell for" can be answered by typing a number
   with no service at all. What is gone is the desk answering a question
   nobody finished asking. */
console.log("\n  no figure until the run has been made");
{
  const r = await page.evaluate(() => {
    const c = CATALOG.find(x => x.items.some(i => i.id === "e2"));
    st.flow="ask"; st.mode="item"; st.catId=c.id; st.itemId="e2"; st.picked=true;
    st.brandTyped="Microsoft"; st.brandSet=false; st.market=null; st.specSel={};
    st.model=""; st.detail=""; st.mpNone=false; st.condSet=false; st.completeSet = false; st.askAt=0;
    render();
    const half = {ready: priceReady(calcItem()),
                  pin: (document.getElementById("pin")||{}).innerText || "",
                  ticket: (document.getElementById("ticket")||{}).innerText || ""};
    /* Now finish it, the way a counter with no signal would: the model off
       the label, the specs, the price typed by hand, the shape. */
    st.model="Surface Pro 7"; st.condSet=true; st.completeSet = true;
    (SPEC_CHOICES[st.itemId]||[]).forEach((g,gi)=>{
      st.specSel[st.itemId+":"+gi]=specBase(g); });
    st.market={kind:"hand", key:mkKey(), mid:300};
    render();
    const x = calcItem();
    return {half, ready: priceReady(x), resale: x.resale, target: x.target,
            pin: (document.getElementById("pin")||{}).innerText || "",
            ticket: (document.getElementById("ticket")||{}).innerText || ""};
  });
  ok(r.half.ready === false, "half-run, the desk is not ready to price");
  ok(!/\$\d/.test(r.half.pin), "  the numbers strip quotes no figure");
  ok(!/No resale value yet/.test(r.half.pin) && /still needs/i.test(r.half.pin),
     "  but it does not go blank - it names what is outstanding: "
     + r.half.pin.replace(/\s+/g," ").slice(0,80));
  ok(!/\$\d/.test(r.half.ticket) && /still needs/i.test(r.half.ticket),
     "  and the loan card quotes none either");

  ok(r.ready === true, "run finished - with no service, by hand - the desk prices it");
  ok(r.resale > 0 && r.target > 0,
     "  resale " + Math.round(r.resale) + ", loan " + r.target);
  ok(/\$/.test(r.pin), "  and the numbers strip says the money");
  ok(/\$/.test(r.ticket) && !/Hold off/.test(r.ticket),
     "  as does the loan card, without telling the counter to come back later");
}

/* WHICH ONE IS IT. The model is the thing on the page that moves money
   most - it is what the sold-price lookup searches on, what the measured
   rows are matched against, and where the make is read from - and the run
   walked straight past it to the price. It existed only as an optional
   fold on the old whole-page layout. */
console.log("\n  the run asks which one it is");
{
  const r = await page.evaluate(() => {
    const c = CATALOG.find(x => x.items.some(i => i.id === "g1"));
    st.flow="ask"; st.mode="item"; st.catId=c.id; st.itemId="g1"; st.picked=true;
    st.brandTyped=""; st.brandSet=false; st.model=""; st.detail=""; st.specSel={}; st.market=null;
    const q = askQueue(calcItem());
    const at = q.findIndex(z => z.id === "model");
    st.askAt = at; render();
    const box = document.getElementById("modelIn");
    const det = document.getElementById("detailIn");
    return {at, titles: q.map(z => z.title), hasBox: !!box, hasDet: !!det,
            answered: q[at].answered,
            skips: !!document.querySelector('[data-askmove="1"]:not([disabled])')};
  });
  ok(r.at >= 0, "the model is a question in the run — " + r.titles.join(" | "));
  ok(r.at === 1, "  and it comes straight after the make, got position " + (r.at + 1));
  /* THE DETAIL BOX IS NOT ON THIS CARD ANY MORE.
     A catch-all "anything else" in front of the specific questions asks for
     free text before it asks the thing you actually reach for - on a TV,
     the screen size. It is its own step now, after every question that has
     a real answer and before the price lookup that reads it. */
  ok(r.hasBox, "  with a box for the model");
  ok(!r.hasDet, "  and NOT the anything-else box, which is its own step now");
  ok(r.answered === false, "  it counts as unanswered while the box is empty");
  ok(r.skips, "  and can be walked past — nothing is required");
}

/* WHERE "ANYTHING ELSE" SITS, AND WHY IT IS NOT LAST.
   Two constraints pull opposite ways. It must come AFTER every question
   with a real answer, because a catch-all in front of "what size screen"
   asks for free text instead of the thing you reach for. And it must come
   BEFORE the sold-price step, because what is typed there goes into the
   search - past that point it is read too late to change what the lookup
   does. So: after the last specific, immediately before the price. */
{
  const r = await page.evaluate(async () => {
    const q = askQueue(calcItem());
    const ids = q.map(z => z.id);
    const iExtra = ids.indexOf("extra"), iWorth = ids.indexOf("worth");
    const iModel = ids.indexOf("model");
    const spec = ids.map((id, i) => id.startsWith("spec:") ? i : -1).filter(i => i >= 0);
    st.askAt = iExtra; render();
    /* THE ORDER UNDER BOTH MODES, because the sold-price step moves. With
       a service it stays third, fetching in the background while the taps
       happen; without one nothing fetches and it goes last, so the counter
       answers the taps first and leaves the app once. Reading one mode
       would let the other drift. */
    /* ON AN ITEM THE SERVICE CAN ACTUALLY PRICE. This block is set up on
       g1, a shotgun, and the two modes below are about WHERE THE LOOKUP
       SITS WHEN IT FIRES - which on a firearm it never does, because eBay
       does not sell guns. Reading the with-a-service rule off a gun was
       asserting the old bug: it passed only while the gate asked "is there
       a service?" instead of "will it answer for this?". The blind aisles
       get their own assertions further down; these two are about the item
       that fetches. */
    const under = on => { const save = CAP.sample, sc = st.catId, si = st.itemId;
      st.catId = "elec"; st.itemId = "e2";
      CAP.sample = on ? {json: () => {}, limits: () => {}} : null;
      const a = askQueue(calcItem()).map(z => z.id);
      CAP.sample = save; st.catId = sc; st.itemId = si; return a; };
    const autoIds = under(true), manIds = under(false);
    return {ids, iExtra, iWorth, iModel, autoIds, manIds,
            lastSpec: spec.length ? Math.max(...spec) : -1,
            det: !!document.getElementById("detailIn"),
            answered: q[iExtra] && q[iExtra].answered,
            optional: !!(q[iExtra] && q[iExtra].optional),
            /* It is step 8 now, so there is no card after it to skip TO -
               what matters is that the run is never gated on it and there
               is always a live way onward. */
            onward: !!document.querySelector('.askNav .brassBtn:not([disabled])')};
  });
  ok(r.iExtra > 0, "anything-else is its own question — " + r.ids.join(" > "));
  ok(r.iExtra > r.iModel, "  after the model");
  ok(r.lastSpec < 0 || r.iExtra > r.lastSpec, "  after every specific question");
  /* It used to have to come before the price step, because what is typed
     there fed the sold-price search. That constraint is gone: the price
     step moved up to sit beside the model, and the automatic lookup fires
     when the item is PICKED, earlier than either. What is typed here now
     reaches the link-out buttons and the ticket, both of which re-read it.
     The Osmo measurement makes that the better half of the trade anyway -
     extra words narrow a search until it finds a different product. */
  ok(r.iExtra > r.iWorth, "  and after the price step, which no longer depends on it");
  ok(r.det, "  its card carries the box");
  /* Was a flat "right after the model". True with a service and only then:
     that position exists so the automatic lookup, which fires when the item
     is picked, has already run by the time the counter arrives. With no
     service nothing fires and third is the step that throws him into a
     browser tab mid-run, so it goes last. Both are asserted; checking one
     would let the other move unnoticed. */
  {
    const ai = r.autoIds.indexOf("worth"), am = r.autoIds.indexOf("model");
    ok(ai > r.autoIds.indexOf("cond"),
       "  with a service the price step still comes after the item questions — " + r.autoIds.join(" > "));
    const mi = r.manIds.indexOf("worth"), mc = r.manIds.indexOf("cond");
    ok(mi > mc,
       "  without one it comes after the condition, so the taps are done first — " + r.manIds.join(" > "));
    ok(mi === r.manIds.length - 1 || mi === r.manIds.length - 2,
       "  and is the last thing asked bar the optional box");
    ok(r.manIds.length === r.autoIds.length && r.manIds.every(id => r.autoIds.includes(id)),
       "  nothing added or lost by the move, only reordered");
  }

  /* THE CASE NEITHER MODE ABOVE COVERED, and the one he hit. Reported with
     a Browning on the glass: "this question is still being asked before the
     other relevant questions" - sold price at 3 of 8, ahead of caliber,
     optics, completeness and condition.

     It only reproduces WITH A SERVICE CONFIGURED, which is why it looked
     fixed from this container: both modes above use an item eBay can
     price, and on a desk with no token everything already went last. His
     desk has a token. The old gate asked "is there a service?" and stopped
     there.

     But eBay does not sell firearms. priceFind bails on ebayBlind before it
     fetches anything, and the card three lines under the question said so
     on his screen - "So this one is yours to look up". The desk knew
     nothing would fetch and still put the step third to fetch in the
     background. That is the whole guns aisle, the whole rolling aisle, and
     every EBAY_CANNOT_ITEM - mowers, fridges, treadmills, outboards.

     Asserted per aisle rather than as one rule, because "the service is
     configured" and "the service will answer for THIS" are the two things
     that got conflated and a single assertion would let them merge again. */
  {
    const r2 = await page.evaluate(() => {
      const save = CAP.sample, savedCat = st.catId, savedItem = st.itemId;
      CAP.sample = {json: () => {}, limits: () => {}};   /* his desk */
      const at = (cat, item) => {
        st.mode = "item"; st.catId = cat; st.itemId = item; st.picked = true;
        st.brandSet = false; st.model = "";
        const ids = askQueue(calcItem()).map(z => z.id);
        return {ids, worth: ids.indexOf("worth"), n: ids.length,
                blind: !!ebayBlind(calcItem()),
                lookBlind: !!lookBlind(calcItem())};
      };
      const out = {gun: at("guns", "g10"), quad: at("rolling", "r1"),
                   laptop: at("elec", "e2")};
      /* the same gun with the service switched off */
      CAP.sample = null;
      out.noSvc = at("guns", "g10");
      CAP.sample = {json: () => {}, limits: () => {}};
      CAP.sample = save; st.catId = savedCat; st.itemId = savedItem;
      st.picked = true; render();
      return out;
    });
    /* THE RULE IS UNCHANGED. THE FACT UNDER IT MOVED, 5 Oct 2026.
       This block used to assert that the price step goes LAST on a gun
       and on a quad, because priceFind bailed on ebayBlind before it
       fetched anything and the counter was always the one doing the
       looking. That was true when it was written.

       It stopped being true when the counter sent a Ruger with Look up
       greyed out and a TCL that would not finish. ebayBlind was being
       read as "there is no way to price this", and findPasses has always
       had other passes - four for a firearm, none of them the eBay call.
       The eBay pass is what cannot answer a gun, so the eBay pass is now
       what gets dropped, and the lookup fetches GunWatcher and guns.com
       in the background like any other item.

       So the rule - "automatic and it stays third, fetching while the
       taps happen; by hand and it goes last" - now sends a gun to third,
       and that is the rule working rather than the rule breaking. The
       assertion follows the predicate the code actually uses, lookBlind,
       and the "goes last" half is still held by the no-service case in
       the block above, which is where it now lives. */
    ok(r2.gun.blind, "  eBay is still blind to a firearm");
    ok(!r2.gun.lookBlind,
       "  but the lookup is not — GunWatcher and guns.com answer for it");
    ok(r2.gun.ids.indexOf("worth") > r2.gun.ids.indexOf("cond"),
       `  so the gun looks up after the item questions — ${r2.gun.worth + 1} of ${r2.gun.n}`);
    ok(r2.quad.blind && !r2.quad.lookBlind,
       `  and a quad the same — eBay blind, lookup not — ${r2.quad.worth + 1} of ${r2.quad.n}`);
    /* AND THE HALF THAT MUST STILL BITE. If every item everywhere became
       reachable, the "goes last" branch would be dead and this section
       would be proving nothing. With no service nothing fetches, whatever
       the item, and the step goes last - which is the rule's other half
       and the one the counter hits on an unconnected phone. */
    ok(r2.noSvc.worth >= r2.noSvc.n - 2,
       `  with no service at all it still goes last — ${r2.noSvc.worth + 1} of ${r2.noSvc.n}`);
    /* The other half, which must NOT move: where the lookup really does
       fire, third is right and the whole argument for it still holds. */
    ok(!r2.laptop.blind, "  eBay can price a laptop");
    ok(r2.laptop.ids.indexOf("worth") > r2.laptop.ids.indexOf("cond"),
       `  so that one looks up after the item questions — ${r2.laptop.worth + 1} of ${r2.laptop.n}`);
  }

  /* THE END OF THE RUN IS NOT A DEAD BUTTON.
     The last card used to carry a DISABLED button still labelled "Next":
     answer the final question and the only thing shaped like a way forward
     stops responding, with more page below it and nothing saying so. It
     reads as broken rather than finished. */
  const fin = await page.evaluate(() => {
    const q = askQueue(calcItem());
    st.askAt = q.length - 1; render();
    const c = document.getElementById("askCard");
    /* the finish is a live button whichever of its three shapes it takes:
       log the deal, jump to the gap, or point at the options above */
    const b = c.querySelector(".askNav button[data-askdone], .askNav button[data-askgo]");
    return {move: !!c.querySelector('[data-askmove="1"]'),
            done: !!b,
            label: b ? b.textContent : "",
            dead: !!c.querySelector('[data-askmove="1"][disabled]')};
  });
  ok(!fin.dead, "the last card carries no dead Next button");
  ok(!!fin.done, "  it carries a live finish instead");
  ok(fin.label.length > 0, "  that says something — \"" + fin.label.trim() + "\"");

  /* AND IT HAS TO SAY THE RIGHT SOMETHING.
     "See the detail" was my guess at what follows the last question and it
     was wrong twice: nobody knows which detail, and on the desk the card it
     scrolled to is already on screen, so the click had no visible effect.
     A button with no visible effect is a broken button whatever it does
     inside. What follows the last question is not a place, it is the next
     ACTION - the run has a gap in it, or it is done and wants logging. */
  const lbl = await page.evaluate(() => {
    const read = () => {
      const q = askQueue(calcItem());
      st.askAt = q.length - 1; render();
      const b = document.querySelector(".askNav .brassBtn[data-askdone],.askNav .brassBtn[data-askgo]");
      const g = document.querySelector(".askGap");
      return b ? {t:b.textContent.trim(), k:b.dataset.askdone || "go",
                  named:g ? (g.textContent || "").replace(/^\s*Still to answer:\s*/i, "").trim() : ""} : null;
    };
    const out = {};
    st.mode = "item"; st.catId = "tools"; st.itemId = "t1"; st.picked = true;
    st.brandSet = true; st.model = "DCD791";

    /* a gap earlier in the run */
    st.market = {kind:"found", key:mkKey(), mid:30, lo:13, hi:35, n:21, sold:21, basis:"sold", comps:[]};
    st.condSet = false; st.completeSet = false; render();
    out.gap = read();

    /* nothing left at all */
    st.market = {kind:"hand", key:mkKey(), mid:100}; st.condSet = true; st.completeSet = true; render();
    out.done = read();
    return out;
  });
  /* Was "Still to answer: What does one sell for used?" - a question printed
     on a button, which reads as something to answer there rather than
     somewhere to go. It is "Next -> ..." now. The rule was never the prefix:
     the button must NAME the gap and jump to it, so that is what is checked,
     and it is checked by the destination appearing in the label rather than
     by any wording of my own. */
  /* THE RULE HELD, THE PLACE MOVED, 5 Oct 2026.
     "the button must NAME the gap and jump to it" is right and is still
     what is checked. What changed is where the name is printed. On the
     button it ran to "Next → What does one sell for used", 203px of the
     390 on his phone, and that label was what shoved the progress dots
     around - the complaint that started this. The nav buttons are a
     fixed width now, so a long label could only be cut to "Next → Whic…",
     which names nothing.
     So the name went back to its own line above the nav, which is where
     it was before somebody put it on a button; the objection then was
     that a question printed on a BUTTON reads as something to answer
     there, and as a line of text it does not. The button still jumps.
     Both halves asserted, separately, so neither can quietly go. */
  ok(lbl.gap && lbl.gap.k === "go",
     "a gap earlier in the run is jumped to — \"" + (lbl.gap||{}).t + "\"");
  ok(lbl.gap && lbl.gap.named && lbl.gap.named.length > 3,
     "  and named, above the nav rather than on the button — \"" + ((lbl.gap||{}).named||"") + "\"");
  ok(lbl.done && /write the ticket/i.test(lbl.done.t) && lbl.done.k === "log",
     "  and a finished run offers the thing you actually do next — \"" + (lbl.done||{}).t + "\"");
  ok(!/see the detail/i.test(JSON.stringify(lbl)),
     "  and neither of them says \"see the detail\"");

  /* NOTHING LIT UNTIL SOMEBODY SAYS SO.
     st.cond defaults to "good" because the arithmetic needs something, so
     Good came up already highlighted and read as a choice that had been
     made - "it looks like good is selected, but it actually is not until I
     click it". Condition runs +30% to -55%, the widest lever on the page,
     and the screen was showing an answer nobody gave. The make above
     already followed this rule; condition did not. */
  const condLit = await page.evaluate(() => {
    st.market = {kind:"found", key:mkKey(), mid:30, lo:13, hi:35, n:21, sold:21, basis:"sold", comps:[]};
    st.condSet = false; st.completeSet = false; st.cond = "good"; render();
    const q = askQueue(calcItem());
    st.askAt = q.findIndex(z => z.id === "cond"); render();
    const before = [...document.querySelectorAll("#askCard .askOpt.on")].length;
    const opt = document.querySelector("#askCard .askOpt");
    opt.click();
    const after = [...document.querySelectorAll("#askCard .askOpt.on")].length;
    return {before, after, condSet: !!st.condSet};
  });
  ok(condLit.before === 0,
     "no condition is lit before one is chosen — got " + condLit.before + " lit");
  ok(condLit.condSet === true && condLit.after >= 0,
     "  and choosing one records it");

  /* AND THE SAME DEAD BUTTON AT THE OTHER END.
     Back was disabled on question one because there is no earlier
     question. True, and useless: what the counter wants there is the way
     OUT - he has picked the wrong thing off the search box and needs to
     pick again. Reported as "the back button doesnt work on page 1", and
     it did not, in the only sense that matters to somebody holding an
     item. Same disease as the dead "Next" on the last card. */
  const one = await page.evaluate(() => {
    st.askAt = 0; render();
    const nav = document.querySelector(".askNav");
    const out = nav.querySelector("[data-askout]");
    return {dead: !!nav.querySelector('[data-askmove="-1"][disabled]'),
            out: !!out, label: out ? out.textContent.trim() : ""};
  });
  ok(!one.dead, "question one carries no dead Back button");
  ok(one.out, "  it carries a live way out instead");
  /* Matched /another|pick/, i.e. the words "Pick another". The rule is
     that the button SAYS WHAT IT DOES, and the wording moved: "Pick
     another" reads as "choose a different one from this list", which on
     the Which-of-these card is a different action entirely - and the
     rail's button for the identical thing was already called "Start
     over". Two names for one action is why "how do i back out back to the
     beginning?" got asked twice. One name now, asserted as the name. */
  ok(/start over/i.test(one.label), "  that says what it does — \"" + one.label + "\"");
  ok(!/pick another/i.test(one.label),
     "    and not a second name for what the X and the rail already call Start over");

  const left = await page.evaluate(async () => {
    document.querySelector("[data-askout]").click();
    await new Promise(z => setTimeout(z, 120));
    return {picked: st.picked, omni: !!document.getElementById("omniIn"),
            ask: !!document.getElementById("askCard")};
  });
  ok(left.picked === false && left.omni && !left.ask,
     "  and it really goes back to the search box — " + JSON.stringify(left));
  /* that click left the run entirely; put the page back where it was found */
  await page.evaluate(() => {
    st.mode = "item"; st.picked = true; render();
    st.askAt = askQueue(calcItem()).findIndex(z => z.id === "model"); render();
  });

  /* A QUESTION THAT CANNOT MOVE THE NUMBER IS NOT A QUESTION.
     calcItem takes a hand-typed resale AS IT STANDS: cond is forced to 1,
     and brandMult and spec.mult are not in that branch at all. The counter
     has the thing in his hands and priced THIS one, so the wear and the
     screen size are already inside his figure - applying them again would
     price them twice. That much is deliberate.
     What was not deliberate: the run kept asking. Screen size, age, and
     then "what shape is it in?" on the very last card, every answer thrown
     away - and on exactly the items the desk had already failed to price,
     so the counter had just done the research himself. */
  const hand = await page.evaluate(() => {
    const before = askQueue(calcItem()).map(z => z.id);
    /* exactly what the Save button does */
    st.editing = false;
    st.market = {kind:"hand", key:mkKey(), mid:125};
    render();
    const after = askQueue(calcItem()).map(z => z.id);
    const x = calcItem();
    return {before, after, kind: x.market && x.market.kind, checked: x.checked};
  }).catch(() => null);

  if (hand && hand.kind === "hand") {
    ok(!hand.after.some(id => id.startsWith("spec:")),
       "once the price is typed by hand the spec questions go — " + hand.after.join(" > "));
    ok(!hand.after.includes("cond"),
       "  and so does the condition question, which calcItem forces to 1");
    ok(hand.after.includes("complete") === hand.before.includes("complete"),
       "  but completeness stays, because completeMult IS applied to a hand-set figure");
    ok(hand.after.includes("worth"), "  and the price step itself is still there");
  } else {
    ok(false, "could not set a hand-typed price to test with — got " + (hand && hand.kind));
  }
  ok(r.answered === true && r.optional === true && r.onward,
     "  and it never blocks — optional, self-answered, always a way onward");
  /* this block walked the run to the extra step; the next one types into the
     model box, so put it back where it found it. */
  await page.evaluate(() => {
    st.askAt = askQueue(calcItem()).findIndex(z => z.id === "model"); render();
  });
}
{
  const r = await page.evaluate(async () => {
    const box = document.getElementById("modelIn");
    box.focus(); box.value = "870 Wingmaster";
    box.dispatchEvent(new Event("input", {bubbles:true}));
    await new Promise(z => setTimeout(z, 60));
    return {model: st.model, stillFocused: document.activeElement === document.getElementById("modelIn"),
            answered: askQueue(calcItem()).find(z => z.id === "model").answered};
  });
  ok(r.model === "870 Wingmaster", "typing in it reaches the desk — " + r.model);
  ok(r.stillFocused, "  and does not throw the cursor out of the box on every letter");
  ok(r.answered === true, "  the question reads as answered once something is in it");

  /* AND THE BUTTON HAS TO SAY SO.
     Its label is decided when the card is drawn, and typing deliberately
     does not redraw the card - that was fixed so the cursor stops being
     thrown out of the box mid-word. The label froze with it: a typed-in
     model still offered "Skip", which reads as "this did not register".
     The click was always correct; only the word was wrong. */
  const nav = await page.evaluate(() => {
    const b = document.querySelector('[data-askmove="1"]');
    const at = Number(st.askAt) || 0;
    const dot = document.querySelectorAll(".askDots i")[at];
    return {label: (b ? b.textContent : "").trim(),
            dotDone: !!(dot && dot.classList.contains("done")),
            cursorHeld: document.activeElement === document.getElementById("modelIn")};
  });
  ok(/^Next/.test(nav.label), "  and the way forward says Next, not Skip — got \"" + nav.label + "\"");
  ok(nav.dotDone, "  and its dot is filled in");
  ok(nav.cursorHeld, "  without the repaint stealing the cursor back out of the box");

  /* clearing it puts the word back */
  const back = await page.evaluate(async () => {
    const box = document.getElementById("modelIn");
    box.focus(); box.value = "";
    box.dispatchEvent(new Event("input", {bubbles:true}));
    await new Promise(z => setTimeout(z, 60));
    const b = document.querySelector('[data-askmove="1"]');
    return {label: (b ? b.textContent : "").trim(), model: st.model};
  });
  ok(back.model === "" && /^Skip/.test(back.label),
     "  emptying the box puts Skip back — got \"" + back.label + "\"");
}

/* Back and Skip sit side by side. brassBtn carries no vertical padding at
   all and relies on its surroundings for a height; in the run nothing gave
   it one, so Skip came out squat beside Back. */
console.log("\n  Back and Skip are the same shape");
{
  const r = await page.evaluate(() => {
    st.askAt = 0; render();
    /* Whichever pair the card is carrying. On question one the left one is
       the way OUT of the run rather than a backward step, and on the last
       card the right one is the finish - they still have to match. */
    const nav = document.querySelector(".askNav");
    const back = nav.querySelector('[data-askmove="-1"], [data-askout]');
    const next = nav.querySelector('[data-askmove="1"], [data-askdone]');
    const a = back.getBoundingClientRect(), b = next.getBoundingClientRect();
    return {back: Math.round(a.height), next: Math.round(b.height),
            aligned: Math.abs((a.top + a.height/2) - (b.top + b.height/2)) < 2};
  });
  ok(Math.abs(r.back - r.next) <= 1,
     "they are the same height — Back " + r.back + "px, Skip " + r.next + "px");
  ok(r.back >= 36, "  and both are big enough to hit with a thumb");
  ok(r.aligned, "  and sit on the same line");
}

/* TYPE THREE LETTERS, TAP THE NAME, NEVER SPELL IT. The make question was
   three tier buttons - answering it meant knowing which tier a Ryobi sits
   in - and the model under it was raw text, where "stil ms271" finds
   nothing. The desk holds 423 makes and 179 measured models and was asking
   the counter to remember them. */
console.log("\n  the make and the model are picked, not spelled");
{
  const r = await page.evaluate(() => {
    const c = CATALOG.find(y => y.items.some(i => i.id === "p1"));
    st.flow="ask"; st.mode="item"; st.catId=c.id; st.itemId="p1"; st.picked=true;
    st.brandTyped=""; st.brandQ=""; st.brandSet=false; st.model=""; st.detail="";
    st.mpPin=null; st.mpNone=false; st.market=null; st.specSel={}; st.askAt=0;
    render();
    const empty = document.querySelectorAll("[data-brandpick]").length;
    st.brandQ = "sti"; render();
    const hits = [...document.querySelectorAll("[data-brandpick]")]
      .map(b => b.dataset.brandpick + "/" + b.dataset.brandtier);
    /* tap it, the way a thumb would */
    document.querySelector('[data-brandpick="Stihl"]').click();
    const afterBrand = {name: st.brandTyped, tier: st.brand, set: st.brandSet,
                        at: st.askAt};
    const q = askQueue(calcItem());
    st.askAt = q.findIndex(z => z.id === "model"); render();
    const models = [...document.querySelectorAll("[data-modelpick]")]
      .map(b => b.querySelector(".askT").textContent.trim());
    document.querySelector("[data-modelpick]").click();
    return {empty, hits, afterBrand, models, model: st.model,
            pinned: !!st.mpPin, movedOn: st.askAt};
  });
  ok(r.empty === 0, "an empty box lists nothing — ten makes in book order is not a shortlist");
  ok(r.hits.length > 0 && r.hits.some(h => /^Stihl\//.test(h)),
     '  three letters finds it — "sti" gives ' + r.hits.join(", "));
  ok(r.afterBrand.name === "Stihl" && r.afterBrand.tier === "hi" && r.afterBrand.set === true,
     "  one tap sets the spelling AND the tier — " + r.afterBrand.name + "/" + r.afterBrand.tier);
  ok(r.afterBrand.at > 0, "  and moves on, the same as tapping a tier");
  /* This asked for five and got eight until 25 Sep, when the chainsaw rows
     built out of eBay asking prices came out of the book - a saw search
     returns bars, chains and carburettors, so those five "measured" Stihls
     were measured off parts. Three are left and they are real. The
     assertion that matters is the every(), not the count: what is offered
     belongs to the make that was picked. */
  ok(r.models.length >= 3 && r.models.every(m => /^Stihl/.test(m)),
     "the models offered are that make's, measured — " + r.models.length + " of them");
  ok(/^Stihl/.test(r.model) && r.pinned,
     "  tapping one spells it the way the sold-price search expects — " + r.model);
}

/* The details box invited "42in deck" one step before the buttons asked for
   the deck. Typed twice, or wondered which one counted. */
console.log("\n  the free-text box stops asking for what the buttons ask");
{
  const r = await page.evaluate(() => {
    const c = CATALOG.find(y => y.items.some(i => i.id === "p5"));
    st.flow="ask"; st.mode="item"; st.catId=c.id; st.itemId="p5"; st.picked=true;
    st.brandTyped=""; st.brandQ=""; st.model=""; st.detail=""; st.mpPin=null;
    st.mpNone=false; st.market=null; st.specSel={}; st.askAt=0;
    const q = askQueue(calcItem());
    st.askAt = q.findIndex(z => z.id === "model"); render();
    return {covered: specCovered(), line: coveredLine(),
            ph: (document.getElementById("detailIn")||{}).placeholder || ""};
  });
  ok(r.covered.indexOf("deck") >= 0 && r.covered.indexOf("hours") >= 0,
     "a riding mower asks deck and hours as buttons — " + r.covered.join(", "));
  ok(/deck/i.test(r.line) && /hours/i.test(r.line) && /asked next/.test(r.line),
     "  so the model step says they are coming — " + r.line);
  /* THIS LINE PASSED ON NOTHING FOR MONTHS. It read the placeholder on the
     MODEL step, where there is no detailIn at all, so r.ph was "" and
     !/deck/ was true of the empty string. A green tick that could not go
     red - the third time in this project - and it is exactly why the real
     fault survived to be reported from the counter.
     The box lives on the ANYTHING-ELSE card. That is where it is read now. */
  ok(!/deck/i.test(r.ph), "  and the model step offers no box to type them in — " + (r.ph || "(empty)"));

  const e = await page.evaluate(() => {
    const out = {};
    const at = (cat, item) => {
      st.flow="ask"; st.mode="item"; st.catId=cat; st.itemId=item; st.picked=true;
      st.brandTyped=""; st.brandQ=""; st.model="X"; st.detail=""; st.mpPin=null;
      st.mpNone=false; st.market=null; st.specSel={};
      const q = askQueue(calcItem());
      st.askAt = q.findIndex(z => z.id === "extra"); render();
      const el = document.getElementById("detailIn");
      return {ph: el ? el.placeholder || "" : "(no box)",
              covered: specCovered(),
              iWorth: q.findIndex(z => z.id === "worth"),
              iExtra: q.findIndex(z => z.id === "extra"), n: q.length};
    };
    out.mower  = at("power", "p5");
    out.rifle  = at("guns",  "g10");
    out.shot   = at("guns",  "g1");
    out.laptop = at("elec",  "e2");
    return out;
  });
  ok(e.mower.ph === "" ,
     `  ON THE CARD THAT HAS THE BOX, a riding mower offers nothing — "${e.mower.ph}"`);
  /* "ALSO THIS PAGE, SHOULDNT IT COME BEFORE THE PAGE ASKING FOR PRICE?"
     The order was already right - price 7, anything-else 8. What read
     backwards was this box still offering "caliber & barrel" on the last
     card, two screens after the caliber picker had asked for it. A card
     asking for the caliber after the price card looks like a card in the
     wrong place, and it was the box lying about what the card was for. */
  ok(!/caliber/i.test(e.rifle.ph),
     `  and a rifle does not ask for the caliber it picked at step 3 — "${e.rifle.ph}"`);
  ok(!/barrel|gauge/i.test(e.shot.ph),
     `  nor a shotgun for its gauge or barrel — "${e.shot.ph}"`);
  /* THE OTHER HALF, and the one that caught me. The first version matched
     substrings, so a laptop's "size / year / storage" was emptied because
     the Age group's label is inside stor-AGE. A filter that eats hints it
     should leave alone is worse than no filter: it takes away the only
     guidance on a box people are meant to walk past. */
  ok(/storage|year/i.test(e.laptop.ph),
     `  but a laptop KEEPS its hint — "age" inside "storage" is not the Age question — "${e.laptop.ph}"`);

  /* And the order he asked about, stated outright so it cannot drift. */
  for (const k of ["rifle", "shot", "mower"])
    ok(e[k].iWorth >= 0 && e[k].iExtra === e[k].iWorth + 1,
       `  the price step comes BEFORE anything-else — ${k}: ${e[k].iWorth + 1} then ${e[k].iExtra + 1} of ${e[k].n}`);
}

/* REPORTED FROM THE COUNTER: "the default answers for all the steps should
   not be highlighted already, because that appears that it has already been
   selected. So if you hit the next button, it's really a skip button and
   that answer was not actually selected, throwing things off."
   The condition question was fixed for this once already. The specs and the
   completeness question were not, and completeness was the worse of the two
   because it ALSO counted itself answered. */
console.log("\n  nothing is lit until somebody picks it");
{
  const r = await page.evaluate(() => {
    const out = {};
    /* t4, the pancake compressor, not the drill: the drill's own specs now
       cover completeness, so the aisle's question is correctly absent from
       its run. The BEHAVIOUR under test — opens unhighlighted, does not
       count itself answered, tapping lights exactly one — is unchanged and
       still has to hold wherever the question does appear. */
    const c = CATALOG.find(y => y.items.some(i => i.id === "t4"));
    st.flow="ask"; st.mode="item"; st.catId=c.id; st.itemId="t4"; st.picked=true;
    st.specSel={}; st.complete=true; st.completeSet=false; st.condSet=false;
    st.cond="good"; st.brandSet=false; st.brandTyped=""; st.model="C2002";
    st.market={kind:"found", key:mkKey(), mid:100, lo:80, hi:120, n:20, sold:20, basis:"sold", comps:[]};
    const q = askQueue(calcItem());
    const look = (id) => {
      const i = q.findIndex(z => z.id === id);
      if (i < 0) return null;
      st.askAt = i; render();
      const card = document.getElementById("askCard");
      const opts = [...card.querySelectorAll(".askOpts .askOpt")];
      return {n: opts.length, lit: opts.filter(b => b.classList.contains("on")).length,
              answered: q[i].answered};
    };
    out.spec = look((q.find(z => /^spec:/.test(z.id)) || {}).id);
    out.comp = look("complete");
    out.cond = look("cond");
    /* and picking one DOES light it */
    const i = q.findIndex(z => z.id === "complete");
    if (i >= 0) { st.askAt = i; render();
      const b = document.querySelector("#askCard .askOpts .askOpt");
      if (b) b.click();
      /* answering moves the run on by itself, so come back to the card that
         was answered before counting what is lit on it */
      st.askAt = i; render();
      const card = document.getElementById("askCard");
      out.after = card ? [...card.querySelectorAll(".askOpts .askOpt")]
        .filter(b2 => b2.classList.contains("on")).length : -1;
      out.nowAnswered = askQueue(calcItem()).find(z => z.id === "complete").answered; }
    return out;
  });
  ok(r.spec && r.spec.n > 1 && r.spec.lit === 0,
     "a spec card opens with none of its " + ((r.spec||{}).n) + " choices highlighted");
  ok(r.comp && r.comp.lit === 0, "  \"is it all there\" opens with neither answer highlighted");
  ok(r.comp && r.comp.answered === false,
     "  and does NOT count itself answered, so Next reads Skip rather than agreement");
  ok(r.cond && r.cond.lit === 0, "  the condition card is still clean too");
  ok(r.after === 1, "  and tapping one lights exactly that one \u2014 got " + r.after);
  ok(r.nowAnswered === true, "  and only then is the question answered");
}

/* REPORTED FROM THE COUNTER: "when step eight, which is the final step, is
   answered, it needs to have some sort of conclusion. Right now it just sits
   there and all the information is on the right sidebar, almost appearing
   like it's still waiting on me to answer a question." */
console.log("\n  the run ends in an answer, on the card that asked the last question");
{
  const r = await page.evaluate(() => {
    const c = CATALOG.find(y => y.items.some(i => i.id === "t1"));
    st.flow="ask"; st.mode="item"; st.catId=c.id; st.itemId="t1"; st.picked=true;
    st.specSel={}; st.complete=true; st.completeSet=false; st.condSet=false;
    st.brandSet=true; st.model="DCD791";
    st.market={kind:"found", key:mkKey(), mid:100, lo:80, hi:120, n:20, sold:20, basis:"sold", comps:[]};
    let q = askQueue(calcItem());
    st.askAt = q.length - 1; render();
    const before = !!document.querySelector("#askCard .askDone");
    /* answer everything that is still open */
    (SPEC_CHOICES[st.itemId]||[]).forEach((g,gi)=>{ st.specSel[st.itemId+":"+gi]=0; });
    st.completeSet = true; st.condSet = true;
    q = askQueue(calcItem()); st.askAt = q.length - 1; render();
    const card = document.getElementById("askCard");
    const done = card.querySelector(".askDone");
    return {before, after: !!done,
      cells: done ? [...done.querySelectorAll(".adDeal .d")].map(e => e.textContent.trim()) : [],
      keys:  done ? [...done.querySelectorAll(".adDeal .k")].map(e => e.textContent.trim()) : [],
      why:   done ? (done.querySelector(".adWhy")||{}).textContent || "" : "",
      railWhy: (document.querySelector(".rail .oWhy")||{}).textContent || "",
      open:  askQueue(calcItem()).filter(z => !z.answered).length};
  });
  ok(r.open === 0, "everything is answered");
  ok(r.before === false, "  with a question still open the card carries no verdict");
  ok(r.after === true, "  answered, the card itself carries one");
  ok(r.cells.length === 2 && r.cells.every(v => /^\$[\d,]+$/.test(v)),
     "  the two decisions, both money \u2014 " + r.cells.join(" / "));
  ok(/buy it outright/i.test(r.keys.join(" ")) && /pawn loan/i.test(r.keys.join(" ")),
     "  named by the kind of deal \u2014 " + r.keys.join(" | "));
  /* The card said "Lend anywhere in $25-$60, never above the top" while the
     rail beside it printed Go low $25 / Go high $60 and its own "never above
     the top" - the duplication reported from the counter. The card drops it
     only where the rail is there to carry it; on a phone there is no rail,
     so the sentence stays and this would otherwise have shipped a window
     stated NOWHERE on the surface that buys in the field. Asserted across
     the screen rather than in one element. */
  ok(/never above the top/i.test(r.why + " " + (r.railWhy || "")),
     "  and the window is stated, on the card or the rail beside it");
}

/* REPORTED FROM THE COUNTER: "there's this window that I may want to lend
   within, how do I input the actual decision so that I can log that number
   with the deal? None of them are a manual entry." */
console.log("\n  the number actually agreed can be typed, and it is what gets logged");
{
  const r = await page.evaluate(() => {
    const out = {};
    const x0 = calcItem();
    out.suggested = Math.round(x0.target);
    out.emptyLogs = struckAmt(x0).amt;
    out.emptyTyped = struckAmt(x0).typed;
    st.itemTab = "pawn"; render();
    const box = document.querySelector(".struck");
    out.hasBox = !!box;
    const inp = box && box.querySelector(".struckIn");
    out.hasInput = !!inp;
    if (inp) { inp.value = "77"; inp.dispatchEvent(new Event("input", {bubbles:true})); }
    const x1 = calcItem();
    out.typedAmt = struckAmt(x1).amt;
    out.typedFlag = struckAmt(x1).typed;
    out.note = box ? (box.querySelector(".struckNote")||{}).textContent || "" : "";
    /* the two boxes on screen stay in step */
    out.mirrored = [...document.querySelectorAll(".struckIn")].map(e => e.value);
    /* BOUGHT INSTEAD OF LENT, FROM THE TILE THAT NOW OWNS IT.
       This used to click a Lent/Bought pill inside the log strip. That
       pill was a second copy of the decision the two big tiles make, in a
       second state that could disagree with them - and the log is what the
       shop's price book is built out of, so a disagreement there is not
       cosmetic. One field now, st.struckKind, written by the tiles. What
       this checks is unchanged: press "buy", and the log records a straight
       buy rather than a loan. */
    /* The deal tiles live on the answer card, which is the Item tab. The
       block above selected Pawn to read the log strip, so without this the
       tile is null, the click never happens, and the kind stays "loan" -
       which is exactly how this failed. */
    st.itemTab = "item"; render();
    const bb = document.querySelector('#askCard .adDeal[data-ideal="buy"]');
    if (bb) bb.click();
    out.kind = struckAmt(calcItem()).kind;
    /* The strip follows the deal it is recording, so a BUY is on the Sale
       tab and a loan is on Pawn. Selecting Pawn here read the loan copy
       and the buy note was never going to be in it. */
    st.itemTab = "sale"; render();
    const b2 = document.querySelector(".struck");
    out.buyNote = b2 ? (b2.querySelector(".struckNote")||{}).textContent || "" : "";
    return out;
  });
  ok(r.hasBox && r.hasInput, "the conclusion carries a box to type it in");
  ok(r.emptyTyped === false && r.emptyLogs === r.suggested,
     "  left empty it logs the suggested " + r.emptyLogs);
  ok(r.typedFlag === true && r.typedAmt === 77,
     "  typed, it logs what was typed \u2014 got " + r.typedAmt);
  ok(/\$77/.test(r.note) && /gets it back for/i.test(r.note),
     "  and the screen says what that means before it is saved \u2014 " + r.note.slice(0, 90));
  ok(r.mirrored.every(v => v === "77"),
     "  every copy of the box on screen shows the same number \u2014 " + r.mirrored.join(", "));
  ok(r.kind === "buy" && /bought outright/i.test(r.buyNote),
     "  and it can record a straight buy instead of a loan");
}

/* REPORTED FROM THE COUNTER, with a photograph: typed "microsoft surface
   book", and the make step said NOTHING PICKED YET. "The tool may not know
   this specific model, but it should understand Microsoft as a brand."
   It did know. Three separate things were hiding it:
     - "surface book" matched nothing, so the word "book" sent it to COMIC
       BOOKS and the counter took the "not on the lists" route;
     - that route parked the item in whatever aisle was open, which is guns
       by default - so the make was being looked up in the FIREARMS book,
       where Microsoft is quite reasonably absent;
     - and the one line that did read the words read only the TIER off them
       and then blanked the make, on both the phone and the desk. */
console.log("\n  the make the counter typed is not thrown away");
{
  const r = await page.evaluate(async () => {
    const out = {};
    /* the desk knows all of this already - none of it is new knowledge */
    out.reads = !!brandFromName("elec", "microsoft surface book");
    out.notAGun = !brandFromName("guns", "microsoft surface book");
    out.guess = guessCat("microsoft surface book");
    /* the search finds the machine now, rather than a long box of comics */
    const find = async (q) => {
      st.mode = "item"; st.picked = false; st.bookName = ""; st.needKind = false; render();
      const inp = document.getElementById("omniIn");
      inp.value = q; inp.dispatchEvent(new Event("input", {bubbles:true}));
      await new Promise(z => setTimeout(z, 350));
      return [...document.querySelectorAll("[data-omni]")].map(e => e.innerText.replace(/\s+/g, " "));
    };
    out.book = (await find("surface book"))[0] || "";
    out.pro  = (await find("surface pro"))[0] || "";
    /* and the route that was actually taken */
    const rows = await find("microsoft surface book");
    out.rows = rows.length;
    const own = [...document.querySelectorAll("[data-omni]")]
      .find(e => /not on the lists/i.test(e.innerText));
    own.click();
    await new Promise(z => setTimeout(z, 250));
    out.cat = st.catId; out.item = st.itemId; out.needKind = st.needKind;
    out.brand = st.brandTyped; out.tier = st.brand; out.set = st.brandSet;
    out.kept = st.bookName;
    out.dedupe = [dedupeMake("Microsoft", "laptop"),
                  dedupeMake("Microsoft", "microsoft surface book"),
                  dedupeMake("", "surface book")];
    const q = askQueue(calcItem());
    const bi = q.findIndex(z => z.id === "brand");
    st.askAt = bi; render();
    const card = document.getElementById("askCard");
    out.says = card ? card.innerText.replace(/\s+/g, " ").slice(0, 120) : "";
    return out;
  });
  const dedupe = r.dedupe || [];
  ok(r.reads && r.notAGun,
     "the desk reads Microsoft out of those words for electronics, and not for guns");
  ok(r.guess === "elec", "  so the aisle can be read off them too \u2014 got " + r.guess);
  ok(/Surface Book/i.test(r.book) && /Laptop/i.test(r.book),
     '  "surface book" finds a laptop, not a long box of comics \u2014 ' + r.book.slice(0, 48));
  ok(/Surface Pro/i.test(r.pro) && /Tablet/i.test(r.pro),
     '  "surface pro" finds a tablet, not a gas grill \u2014 ' + r.pro.slice(0, 48));
  ok(r.cat === "elec" && r.item === "cust-elec",
     "  and the not-on-the-lists route no longer files it under guns \u2014 " + r.item);
  ok(r.needKind === false, "  it does not have to stop and ask, either");
  ok(r.brand === "Microsoft" && r.set === true,
     "  the make is written down, not just used \u2014 " + JSON.stringify(r.brand) + " set=" + r.set);
  ok(/Microsoft/.test(r.says) && !/Nothing picked yet/i.test(r.says),
     "  so the make step names it instead of claiming ignorance \u2014 " + r.says.slice(0, 80));
  ok(r.kept === "microsoft surface book",
     "  and the counter's own words are still what the card is called \u2014 " + JSON.stringify(r.kept));
  /* "no measured price for Microsoft microsoft surface book" - the make
     prefixed to a name it was read out of. */
  ok(dedupe.join("|") === "microsoft laptop|microsoft surface book|surface book",
     "  and a make already in the name is not said twice \u2014 " + dedupe.join(" / "));
}

/* When the words say nothing, the desk has to ASK - and it was asking in a
   card that neither the phone nor the desk draws in the one-question run,
   so it asked nobody and filed the thing under guns. */
console.log("\n  and when the words say nothing, the run asks");
{
  const r = await page.evaluate(async () => {
    st.mode = "item"; st.picked = false; st.bookName = ""; st.needKind = false;
    st.catId = "guns"; render();
    const inp = document.getElementById("omniIn");
    inp.value = "blue thingamajig"; inp.dispatchEvent(new Event("input", {bubbles:true}));
    await new Promise(z => setTimeout(z, 350));
    [...document.querySelectorAll("[data-omni]")]
      .find(e => /not on the lists/i.test(e.innerText)).click();
    await new Promise(z => setTimeout(z, 250));
    const card = document.getElementById("askCard");
    const before = {needKind: st.needKind, cat: st.catId,
      q: card ? card.querySelector(".askQ").textContent.trim() : "(no card at all)",
      opts: card ? card.querySelectorAll(".askOpt").length : -1,
      lit: card ? card.querySelectorAll(".askOpt.on").length : -1,
      priced: priceReady(calcItem())};
    const pick = card && card.querySelector('[data-askv="elec"]');
    if (pick) pick.click();
    await new Promise(z => setTimeout(z, 250));
    return {before, after: {needKind: st.needKind, cat: st.catId, item: st.itemId, kept: st.bookName}};
  });
  ok(/what kind of thing/i.test(r.before.q),
     "the run asks it, on the card the counter is already looking at \u2014 " + JSON.stringify(r.before.q));
  ok(r.before.opts === 11 && r.before.lit === 0,
     "  every aisle offered, none of them lit \u2014 " + r.before.opts + " options, " + r.before.lit + " lit");
  ok(r.before.priced === false, "  and nothing is priced until it is answered");
  ok(r.after.cat === "elec" && r.after.item === "cust-elec" && r.after.needKind === false,
     "  answering moves it to that aisle \u2014 " + r.after.item);
  ok(r.after.kept === "blue thingamajig",
     "  keeping what was typed \u2014 " + JSON.stringify(r.after.kept));
}

/* REPORTED FROM THE COUNTER: "after I'm done with step 8, it needs to go
   away and move the deal details into the top section." Five condition
   buttons with one of them lit, sitting above the answer they produced, is
   a form still asking after it has been filled in. */
console.log("\n  the answered question gives up the card to its answer");
{
  const r = await page.evaluate(() => {
    const out = {};
    const c = CATALOG.find(y => y.items.some(i => i.id === "t1"));
    st.flow="ask"; st.mode="item"; st.catId=c.id; st.itemId="t1"; st.picked=true;
    st.brandSet=true; st.brandTyped="DeWalt"; st.model="DCD791"; st.mpNone=false;
    st.market={kind:"found", key:mkKey(), mid:50, lo:40, hi:60, n:20, sold:20, basis:"sold", comps:[]};
    (SPEC_CHOICES[st.itemId]||[]).forEach((g,gi)=>{ st.specSel[st.itemId+":"+gi]=0; });
    st.completeSet=true; st.complete=true; st.condSet=false; st.askEdit=false;
    /* The condition is question 7 since the counter asked for 7 and 8 to
       swap; "Anything else?" is 8 and is a notepad, which the answer card
       carries rather than standing in front of. */
    const q = askQueue(calcItem());
    out.order = q.map(z => z.id);
    st.askAt = q.findIndex(z => z.id === "cond"); render();
    st.itemTab = "item"; render();
    const c1 = document.getElementById("askCard");
    out.before = {q: (c1.querySelector(".askQ")||{}).textContent,
                  conds: c1.querySelectorAll('[data-ask="cond"]').length,
                  answer: !!c1.querySelector(".askDone")};
    /* answer it */
    (c1.querySelector('[data-ask="cond"][data-askv="good"]')||c1.querySelector('[data-ask="cond"]')).click();
    /* BACK TO ITEM. An earlier block in this file selects the Pawn tab to
       find the log strip, and st.itemTab persists - so this block, which
       is about the ANSWER card, rendered the Pawn tab and read null. Set
       the tab you mean rather than inheriting the last one. */
    st.itemTab = "item"; render();
    const c2 = document.getElementById("askCard");
    out.after = {q: !!c2.querySelector(".askQ"),
                 conds: c2.querySelectorAll('[data-ask="cond"]').length,
                 answer: !!c2.querySelector(".askDone"),
                 named: (c2.querySelector(".adWhat")||{}).textContent || "",
                 note: !!c2.querySelector(".adNote #detailIn"),
                 deals: [...c2.querySelectorAll(".adDeal")].map(e => ({
                   k: e.querySelector(".k").textContent.trim(),
                   d: e.querySelector(".d").textContent.trim(),
                   px: Math.round(parseFloat(getComputedStyle(e.querySelector(".d")).fontSize))})),
                 whyPx: Math.round(parseFloat(getComputedStyle(c2.querySelector(".adWhy")).fontSize)),
                 why: c2.querySelector(".adWhy").textContent,
                 /* REPOINTED, NOT DROPPED. "Still here" used to mean "in
                    the answer card", and the answer card is now the Item
                    tab - the strip is 297px and moving it is what made
                    that tab fit at his display scaling. The rule it holds
                    is that the run still ends with somewhere to write the
                    deal down, so it is checked where that somewhere is. */
                 struck: (()=>{ const was=st.itemTab; st.itemTab="pawn"; render();
                   const got=!!document.querySelector(".struck");
                   st.itemTab=was; render(); return got; })()};
    /* and it is not a trap: the question it replaced is one tap away.
       Guarded, so that a build where the answer card never appears reports
       a failure rather than throwing and taking the suite with it. */
    const ed = c2.querySelector(".askNav .ghostBtn[data-askgo]");
    out.edit = {q:"", conds:-1, fwd:""};
    if (ed) {
      ed.click();
      const c3 = document.getElementById("askCard");
      out.edit = {q: (c3.querySelector(".askQ")||{}).textContent || "",
                  conds: c3.querySelectorAll('[data-ask="cond"]').length,
                  fwd: (c3.querySelector(".askNav .brassBtn")||{}).textContent || ""};
      const fwd = c3.querySelector('[data-askmove="1"]');
      if (fwd) fwd.click();
    }
    out.backAgain = !!document.getElementById("askCard").querySelector(".askDone");
    /* a dot still reaches any question, and clears the edit flag with it */
    /* the DOTS specifically - "Change an answer" is a data-askgo too now */
    document.querySelectorAll("#askCard .askDots [data-askgo]")[0].click();
    out.dot = (document.getElementById("askCard").querySelector(".askQ")||{}).textContent;
    return out;
  });
  /* Was "the last two are cond then extra". The rule he asked for is that
     the condition comes BEFORE the notepad and the notepad is last - 7 and
     8 swapped. Both still hold; with no service the sold-price step now
     sits between them, so adjacency is not the rule and never was. */
  ok(r.order[r.order.length - 1] === "extra",
     "the notepad is last \u2014 " + r.order.join(" > "));
  ok(r.order.indexOf("cond") < r.order.indexOf("extra"),
     "  and the condition comes before it, which is the swap he asked for");
  ok(r.before.conds === 5 && !r.before.answer,
     "unanswered, the card is the question \u2014 " + JSON.stringify(r.before.q));
  ok(r.after.q === false && r.after.conds === 0 && r.after.answer === true,
     "  answered, the question is gone and the answer has the card");
  ok(/Cordless drill/.test(r.after.named) && /Good/.test(r.after.named),
     "  which names what it is and what shape \u2014 " + JSON.stringify(r.after.named));
  /* REPORTED FROM THE COUNTER: "the pawn price and buy now price should be
     the most visible numbers so I don't get confused on what number is
     what." They were three identical tiles, one of which - resale - was not
     a decision at all but the thing the other two are built from. */
  ok(r.after.deals.length === 2, "  two decisions, not three lookalike tiles \u2014 " +
     r.after.deals.map(d => d.k).join(" / "));
  ok(/pawn loan/i.test(r.after.deals[0].k) && /buy it outright/i.test(r.after.deals[1].k),
     "  labelled by the kind of deal, loan first on the desk");
  ok(r.after.deals.every(d => d.px >= 34) && r.after.whyPx <= 15,
     "  and they dwarf the evidence line \u2014 " + r.after.deals[0].px + "px against " + r.after.whyPx + "px");
  ok(/resells for/i.test(r.after.why),
     "  resale is still said, as what the two are built from");
  /* "He pays back by day 30" was a third tile here AND the first rung of the
     ladder on the rail, same typeface, four inches apart. */
  ok(!r.after.deals.some(d => /pays back/i.test(d.k)),
     "  and the repayment is not repeated at this size \u2014 the rail owns it");
  ok(r.after.struck, "  the box for what you actually did is still here");
  ok(r.after.note,
     "  and \"Anything else?\" rides in the answer rather than standing in front of it");
  ok(/shape is it in/i.test(r.edit.q) && r.edit.conds === 5,
     "  \"Change an answer\" reopens the question it replaced, not the one before it \u2014 " + JSON.stringify(r.edit.q));
  ok(/next/i.test(r.edit.fwd),
     "  with the ordinary way forward from it \u2014 " + JSON.stringify(r.edit.fwd.trim()));
  ok(r.backAgain === true, "  which returns to the answer");
  ok(/what make/i.test(r.dot), "  and the dots still reach any question \u2014 " + JSON.stringify(r.dot));
}

/* REPORTED FROM THE COUNTER: "the big blue section on the right sidebar can
   go away because it's redundant of the new middle section, and then fill
   that right side with something else useful." */
console.log("\n  the rail stops repeating the middle column");
{
  /* The rail is a desk-width layout and this suite runs at 900px, where
     there is no rail at all - so this one gets its own window. */
  const wide = await browser.newPage({ viewport: { width: 1440, height: 900 } }); await pinClock(wide);
  await wide.goto(BASE + "/index.html", { waitUntil: "networkidle" });
  const r = await wide.evaluate(() => {
    const look = () => {
      const rail = document.querySelector(".rail");
      return rail ? {hero: !!rail.querySelector(".deskHero"),
                     big: !!rail.querySelector(".heroBig"),
                     kill: !!rail.querySelector(".killCard"),
                     acts: rail.querySelectorAll(".acts .act").length,
                     /* the rung ladder became the chosen deal's panel -
                        same job, said per month instead of per rung */
                     ladder: !!rail.querySelector(".dealRows"),
                     cushion: /cushion/i.test(rail.innerText),
                     text: rail.innerText.replace(/\s+/g, " ")} : null;
    };
    const c = CATALOG.find(y => y.items.some(i => i.id === "t1"));
    st.flow="ask"; st.mode="item"; st.catId=c.id; st.itemId="t1"; st.picked=true;
    st.brandSet=true; st.brandTyped="DeWalt"; st.model="DCD791"; st.mpNone=false;
    st.market=null; st.specSel={}; st.completeSet=false; st.condSet=false; st.askEdit=false;
    render();
    const mid = priceReady(calcItem());
    const unfinished = look();
    st.market={kind:"found", key:mkKey(), mid:50, lo:40, hi:60, n:20, sold:20, basis:"sold", comps:[]};
    (SPEC_CHOICES[st.itemId]||[]).forEach((g,gi)=>{ st.specSel[st.itemId+":"+gi]=0; });
    st.completeSet=true; st.condSet=true; st.cond="good"; render();
    return {mid, unfinished, finished: look(), ready: priceReady(calcItem())};
  });
  await wide.close();
  if (!r.unfinished || !r.finished) { fail++; console.log("  FAIL  no rail drew at all at 1440px"); }
  /* Mid-run there is no offer anywhere, on purpose - pinHTML holds the rail
     to a bare "still needs ..." strip until the run is finished, which is
     also why the hero branch inside railHTML was unreachable and came out. */
  ok(r.mid === false && !r.unfinished.hero && !r.unfinished.big
     && /no price yet/i.test(r.unfinished.text),
     "mid-run the rail names what is missing and quotes nothing \u2014 " +
     r.unfinished.text.slice(0, 60));
  ok(r.ready && r.finished && !r.finished.hero && !r.finished.big,
     "  finished, the big blue block is gone");
  ok(r.finished.acts === 3,
     "  the three actions stay, because they are actions and not numbers \u2014 " + r.finished.acts);
  ok(r.finished.ladder && r.finished.cushion,
     "  so does the repayment the middle does not name, and the cushion");
  ok(r.finished.kill && /what kills it/i.test(r.finished.text),
     "  and the space goes to what kills one of these \u2014 " +
     (r.finished.text.match(/WHAT KILLS IT[^A-Z]*[^.]*\./i) || [""])[0].slice(0, 70));
}

/* REPORTED FROM THE COUNTER: "when I'm typing in the top text box then
   select something from the drop down or hit enter, it should no longer let
   me type in that text box - it should complete the typing unless I click
   back into it."
   Two good behaviours collided. render() restores focus to the search box
   so a keystroke is never lost mid-word, and a pick goes through render().
   And a document-wide handler put ANY letter typed on the item page into
   the search bar - so even after the focus was released, the next keystroke
   handed it straight back. Both had to change, which is why the first fix
   looked right in the state and still failed at the keyboard. */
console.log("\n  picking something ends the typing");
{
  const pg = await browser.newPage({ viewport: { width: 1400, height: 900 } }); await pinClock(pg);
  const perrs = [];
  pg.on("pageerror", (e) => perrs.push(String(e)));
  await pg.goto(BASE + "/index.html", { waitUntil: "networkidle" });

  const val = () => pg.evaluate(() => document.getElementById("omniIn").value);

  /* picked by clicking a row */
  await pg.click("#omniIn");
  await pg.type("#omniIn", "dewalt dcd791", { delay: 8 });
  await pg.waitForTimeout(350);
  await pg.click("[data-omni]");
  await pg.waitForTimeout(300);
  const after = await pg.evaluate(() => ({
    focus: document.activeElement.id || document.activeElement.tagName,
    listHidden: (document.getElementById("omniList") || {}).hidden,
    picked: st.picked }));
  const before = await val();
  await pg.keyboard.type("zzz");
  const afterTyping = await val();

  ok(after.picked === true, "a row click prices the item");
  ok(after.focus !== "omniIn", "  and the box gives up the focus \u2014 " + after.focus);
  ok(after.listHidden === true, "  the list closes with it");
  ok(afterTyping === before,
     "  and stray typing no longer lands in it \u2014 " + JSON.stringify(afterTyping.slice(-24)));

  /* clicking back in still works, and selects so the next item types over */
  await pg.click("#omniIn");
  await pg.keyboard.type("ipad");
  ok((await val()) === "ipad",
     "  clicking back in works, and types over the last one \u2014 " + JSON.stringify(await val()));

  /* picked with the keyboard */
  await pg.evaluate(() => { st.picked = false; st.omniDone = ""; render(); });
  await pg.click("#omniIn");
  await pg.evaluate(() => { const i = document.getElementById("omniIn");
    i.value = ""; i.dispatchEvent(new Event("input", { bubbles: true })); });
  await pg.type("#omniIn", "playstation 5", { delay: 8 });
  await pg.waitForTimeout(350);
  await pg.keyboard.press("Enter"); await pg.waitForTimeout(100);
  await pg.keyboard.press("Enter"); await pg.waitForTimeout(300);
  const kBefore = await val();
  await pg.keyboard.type("qqq");
  ok((await val()) === kBefore && await pg.evaluate(() => st.picked),
     "  Enter behaves the same as a click \u2014 " + JSON.stringify(kBefore.slice(0, 26)));

  /* but on an empty screen, typing anywhere still reaches the box - that
     feature is the whole front page and must survive the fix */
  await pg.evaluate(() => { st.picked = false; st.omniDone = ""; st.omniQ = ""; render();
    const i = document.getElementById("omniIn"); i.value = ""; i.blur(); document.body.focus(); });
  await pg.keyboard.type("sti");
  await pg.waitForTimeout(150);
  ok((await val()) === "sti",
     "  and on the start page typing anywhere still reaches it \u2014 " + JSON.stringify(await val()));
  ok(!perrs.length, "  no page errors" + (perrs.length ? ": " + perrs[0] : ""));
  await pg.close();
}

/* REPORTED FROM THE COUNTER, a photograph of the phone with "this doesn't
   make sense" under it. Three things were wrong on one card.

   It told the counter to "tap a sold-price button above" and there was no
   such button anywhere on the screen. Those links live in the comps card,
   which the desk draws beside this question and the phone does not draw at
   all - so the one instruction this card exists to give named something
   that did not exist, and on a phone there was no way to look a price up.
   The same fault as "See the detail", and as eighteen aisles being told to
   price locally with four eBay buttons.

   And it called the thing "microsoft xbox game console - current gen": the
   make and model the counter typed, glued to the name of the shelf it
   landed on, in lower case. Two names for one object. */
console.log("\n  the price question carries the links it tells you to open");
{
  const check = async (w, h, tag) => {
    const pg = await browser.newPage({ viewport: { width: w, height: h } }); await pinClock(pg);
    const perrs = []; pg.on("pageerror", (e) => perrs.push(String(e)));
    await pg.goto(BASE + "/index.html", { waitUntil: "networkidle" });
    const r = await pg.evaluate(() => {
      const c = CATALOG.find(y => y.items.some(i => i.id === "e5"));
      st.mode="item"; st.catId=c.id; st.itemId="e5"; st.picked=true;
      st.brandSet=true; st.brandTyped="Microsoft"; st.model="Xbox";
      st.mpNone=false; st.market=null; st.condSet=true; st.cond="good";
      const q = askQueue(calcItem());
      st.askAt = q.findIndex(z => z.id === "worth"); render();
      const card = document.getElementById("askCard");
      return {rail: deskRail(),
              inCard: card ? card.querySelectorAll("[data-compsite]").length : 0,
              onPage: document.querySelectorAll("[data-compsite]").length,
              wired: !!(document.querySelector("[data-compsite]") || {}).onclick,
              text: card ? card.innerText.replace(/\s+/g, " ") : ""};
    });
    await pg.close();
    return {...r, perrs, tag};
  };
  const phone = await check(412, 915, "phone");
  const rail  = await check(1440, 900, "desk rail");

  ok(phone.inCard >= 2,
     "on a phone the sold-price links are in the question itself \u2014 " + phone.inCard);
  ok(phone.wired, "  and they are wired, not just drawn");
  ok(!/button above/i.test(phone.text),
     "  and it no longer points at a button that is not there");
  ok(/open one/i.test(phone.text),
     "  it points at what is on the screen \u2014 " +
     (phone.text.match(/Open one[^.]{0,52}/i) || [""])[0]);
  /* the desk already has them beside the question; a second set here is
     exactly the duplication the counter keeps having to point out */
  ok(rail.rail === true && rail.inCard === 0 && rail.onPage >= 2,
     "  on a desk rail they stay in the card beside it, not both \u2014 in card " +
     rail.inCard + ", on page " + rail.onPage);

  ok(/no measured price for Microsoft Xbox\./i.test(phone.text),
     "  and the thing is called ONE name, the one that was typed \u2014 " +
     (phone.text.match(/no measured price for [^.]{0,40}\./i) || [""])[0]);
  ok(!/xbox game console/i.test(phone.text),
     "  not the typed name glued to the shelf name");
  ok(!phone.perrs.length && !rail.perrs.length,
     "  no page errors" + (phone.perrs[0] || rail.perrs[0] || ""));
}

/* "ALSO VERY WORDY." Said of the price question, and said before of the
   evidence panel, the rail and the answer card. It is the standing
   complaint about this tool and it comes back every time I explain
   something on screen instead of showing it.
   That card was 129 words and 604px for ONE question on a phone - a
   paragraph restating the heading, a second paragraph restating the
   paragraph, and link labels that said "sold" three times between the name
   and the subtitle. 65 words now. This holds the line: it is a budget, not
   a target, and a rewrite that needs more words than this needs a reason. */
console.log("\n  the price question stays short enough to read at a counter");
{
  const pg = await browser.newPage({ viewport: { width: 412, height: 915 } }); await pinClock(pg);
  await pg.goto(BASE + "/phone.html", { waitUntil: "networkidle" });
  const r = await pg.evaluate(() => {
    const at = (mkt) => {
      const c = CATALOG.find(y => y.items.some(i => i.id === "h4"));
      st.mode="item"; st.catId=c.id; st.itemId="h4"; st.picked=true;
      st.brandSet=true; st.brandTyped="Moultrie"; st.model="Edge"; st.mpNone=false;
      st.condSet=true; st.cond="good"; st.market=mkt;
      const q = askQueue(calcItem()); st.askAt = q.findIndex(z => z.id === "worth"); render();
      const card = document.getElementById("askCard");
      return {words: card.innerText.split(/\s+/).filter(Boolean).length,
              px: Math.round(card.getBoundingClientRect().height),
              text: card.innerText.replace(/\s+/g, " ")};
    };
    return {blank: at(null),
            priced: at({kind:"list", key:mkKey(), conf:"m", mid:55, lo:44, hi:67,
                        name:"Moultrie Edge", date:"2026-09-24",
                        note:"29 listings, asking prices - no sold data",
                        src:"https://www.ebay.com/sch/i.html?_nkw=x"})};
  });
  await pg.close();
  ok(r.blank.words <= 80,
     "asking for a price costs " + r.blank.words + " words on a phone (budget 80)");
  ok(r.blank.px <= 560,
     "  and " + r.blank.px + "px of screen (budget 560)");
  ok(r.priced.words <= 60,
     "  a priced one costs " + r.priced.words + " words (budget 60)");
  /* short is only worth having if it still says the thing that matters */
  ok(/not sales|real sales/i.test(r.priced.text),
     "  and still says whether anybody paid \u2014 " +
     (r.priced.text.match(/\d+ (asking prices, not sales|real sales)/i) || [""])[0]);
  ok(/ceiling/i.test(r.priced.text),
     "  and what that means for the figure");
}

/* "This seems to be a recurring issue where your suggested item is
   selected but then the next question still asks me for a brand/make.
   Also why are some of the dots that correspond to a question, are
   already filled?" - a Sega Saturn picked off the search box, opening on
   "What make is it?" with three dots filled that he had not touched. */
console.log("\n  a measured item does not ask for the make, and a filled dot means somebody said so");
{
  const pg = await browser.newPage({viewport:{width:390, height:844}}); await pinClock(pg);
  const perr = []; pg.on("pageerror", e => perr.push(String(e)));
  await pg.goto(BASE + "/phone.html", {waitUntil:"networkidle"});
  await pg.waitForTimeout(1000);
  const r = await pg.evaluate(() => {
    omniPick(omniRows("sega saturn").rows[0]);
    const x = calcItem();
    /* THE JUSTIFICATION, ASSERTED. The make question comes out because the
       tier cannot reach a measured price - if that ever stops being true
       this goes red and the question has to come back. */
    const byTier = {};
    const keepB = st.brand, keepS = st.brandSet;
    for (const b of ["hi","mid","lo"]) { st.brand = b; st.brandSet = true; byTier[b] = Math.round(calcItem().buy); }
    st.brand = keepB; st.brandSet = keepS;
    return {
      checked: !!x.checked,
      marketName: x.market && x.market.name,
      brandRead: st.brandTyped,
      tierOfSega: (typeof brandLookup === "function") ? brandLookup("elec", "Sega") : null,
      ids: askQueue(x).map(z => z.id),
      opensOn: (askQueue(x)[st.askAt]||{}).id,
      /* Read what the COUNTER sees on that card, not the queue item's
         hint field - when the make is known the card prints a different
         line entirely and the hint is never rendered, which is how the
         first version of this assertion came back empty. */
      brandHint: (() => { const keep = st.askAt;
        st.askAt = askQueue(x).findIndex(z => z.id === "brand"); render();
        const t = (document.getElementById("askCard")||{innerText:""}).innerText;
        st.askAt = keep; render(); return t.replace(/\s+/g," "); })(),
      byTier,
      dots: [...document.querySelectorAll(".askDots i")].map(i => ({c: i.className.trim(), t: i.title}))
    };
  });
  await pg.close();
  ok(r.checked && r.marketName === "Sega Saturn",
     `  the Saturn arrives with its measured row — ${r.marketName}`);
  ok(r.byTier.hi === r.byTier.mid && r.byTier.mid === r.byTier.lo,
     `  and the make tier cannot move that price — hi $${r.byTier.hi}, mid $${r.byTier.mid}, lo $${r.byTier.lo}`);
  /* NOT REMOVED - SETTLED. Taking it out of the queue would take it out of
     the dots, and the make is part of what chooses the measured row in the
     first place, so a misread one would be beyond reach. It stays, ticked,
     and the run opens past it. */
  ok(r.ids.includes("brand"),
     "  the make question is still there to correct - " + r.ids.join(", "));
  ok(r.opensOn === "spec:0",
     "  but the run does not open on it - opens on " + r.opensOn);
  ok(/What make is it/i.test(r.brandHint||""),
     "  the make card is reachable and renders");
  ok(/not part of that arithmetic/i.test(r.brandHint||""),
     '  and says the tap will not move the number - "' +
     (() => { const t = r.brandHint||"", i = t.search(/not part of that arithmetic/i);
              return i < 0 ? "MISSING" : t.slice(Math.max(0, i - 55), i + 46).trim(); })() + '"');
  /* Out of the run is not out of the record: the make was read and kept. */
  ok(r.brandRead === "Sega" && r.tierOfSega && r.tierOfSega.name === "Sega",
     `  the make is still read and now places — "${r.brandRead}" → ${r.tierOfSega && r.tierOfSega.tier}`);
  /* The dots. A solid one has to mean the counter answered; the three the
     desk filled in wear a ring instead. The guard is the count: an empty
     dot list would satisfy every "none of them" test below it. */
  ok(r.dots.length === r.ids.length && r.dots.length > 0,
     `  a dot per question and no more — ${r.dots.length} dots, ${r.ids.length} questions`);
  const auto = r.dots.filter(d => /\bauto\b/.test(d.c));
  const done = r.dots.filter(d => /\bdone\b/.test(d.c));
  ok(auto.length === 4 && done.length === 0,
     `  nothing he answered, so nothing solid — ${auto.length} filled in for him, ${done.length} answered`);
  /* .every() on an empty list is true, so this passed on the reverted
     build where there were no auto dots at all. The length is the guard. */
  ok(auto.length === 4 && auto.every(d => /filled in for you/.test(d.t)),
     `  and each of those says so when you hold it \u2014 ${auto.length} of them`);
  /* Answering one has to turn its ring solid, or the distinction is
     decoration. */
  const after = await (async () => {
    const pg2 = await browser.newPage({viewport:{width:390, height:844}}); await pinClock(pg2);
    await pg2.goto(BASE + "/phone.html", {waitUntil:"networkidle"});
    await pg2.waitForTimeout(900);
    const out = await pg2.evaluate(() => {
      omniPick(omniRows("sega saturn").rows[0]);
      st.condSet = true; st.cond = "rough"; render();
      const d = [...document.querySelectorAll(".askDots i")];
      const i = d.findIndex(z => /shape/i.test(z.title));
      return {i, cls: i >= 0 ? d[i].className.trim() : "NO COND DOT"};
    });
    await pg2.close(); return out;
  })();
  ok(/\bdone\b/.test(after.cls) && !/\bauto\b/.test(after.cls),
     `  and an answer he gives goes solid — "${after.cls}"`);
  ok(perr.length === 0, "  no page errors" + (perr.length ? ": " + perr[0] : ""));
}

/* The finished desk used to stretch one quote across steps 7 and 8, with
   Log it and Log this deal both on screen. A novice needs the item, the
   condition, and one place to write the deal down. */
console.log("\n  kitchen aid on the desk, and a finished quote a novice can follow");
{
  const pg = await browser.newPage({viewport:{width:1280, height:800}}); await pinClock(pg);
  const perr = []; pg.on("pageerror", e => perr.push(String(e)));
  await pg.goto(BASE + "/index.html", {waitUntil:"networkidle"});
  await pg.waitForTimeout(600);
  const typed = await pg.evaluate(() => {
    startOver();
    const inp = document.getElementById("omniIn");
    st.omniQ = "kitchen aid";
    if (inp) { inp.value = "kitchen aid"; inp.dispatchEvent(new Event("input")); }
    omniShow();
    const rows = [...document.querySelectorAll("#omniList .omniRow")].map(b => b.innerText.replace(/\s+/g, " ").trim());
    return {rows, firstMixer: rows.findIndex(t => /Stand mixer/i.test(t))};
  });
  ok(typed.firstMixer >= 0, "kitchen aid lists the stand mixer — " + typed.rows.slice(0, 4).join(" | "));
  await pg.evaluate(() => {
    const R = omniRows("kitchen aid");
    const row = (R.rows || []).find(x => /Stand mixer/i.test(x.name || ""));
    if (row) omniPick(row);
  });
  await pg.waitForTimeout(200);
  const picked = await pg.evaluate(() => ({
    input: (document.getElementById("omniIn") || {}).value,
    model: st.model, brand: st.brandTyped,
    pricing: typeof pricingWhat === "function" ? pricingWhat(calcItem()) : "",
    query: compQuery(calcItem()),
    banner: (document.getElementById("itemBanner") || {}).innerText || "",
    steps: (document.querySelector(".stepStrip") || {}).innerText || ""
  }));
  ok(!/^Aid\b/.test(picked.input) && /Stand mixer/.test(picked.input),
     `  picking it replaces the box — "${picked.input}"`);
  ok(!picked.model, `  model is not Aid — "${picked.model}"`);
  ok(/KitchenAid/i.test(picked.pricing) && /mixer/i.test(picked.pricing),
     `  Pricing is the mixer — "${picked.pricing}"`);
  ok(/kitchenaid/i.test(picked.query) && /mixer/i.test(picked.query),
     `  SoldComps would search the mixer — "${picked.query}"`);
  ok(/Item/.test(picked.steps) && /Condition/.test(picked.steps) && /Offer/.test(picked.steps),
     "  the desk shows three steps — " + picked.steps.replace(/\s+/g, " "));
  ok(/Stand mixer|KitchenAid/i.test(picked.banner),
     "  and a banner names the chosen item — " + picked.banner.replace(/\s+/g, " "));

  const done = await pg.evaluate(() => {
    const x = calcItem();
    st.cond = "good"; st.condSet = true; st.complete = true; st.completeSet = true;
    st.brandSet = true; st.mpNone = true;
    (SPEC_CHOICES[st.itemId] || []).forEach((g, gi) => { st.specSel[st.itemId + ":" + gi] = specBase(g); });
    st.market = {kind:"found", key:mkKey(), mid:120, lo:80, hi:160, n:12, sold:12,
                 note:"12 sold", conf:"h", date:"2026-12-20", basis:"sold"};
    st.worthNone = false;
    const q = askQueue(calcItem());
    st.askAt = Math.max(0, q.length - 1); st.askEdit = false; st.itemTab = "pawn";
    render();
    const text = document.body.innerText;
    return {
      finished: runFinished(calcItem()),
      logs: document.querySelectorAll("#logDeal").length,
      logIt: [...document.querySelectorAll("button")].filter(b => /^Log it$/i.test(b.textContent.trim())).length,
      step7: /7\s*[·.]\s*Pawn loan/i.test(text),
      step8: /8\s*[·.]\s*After the money/i.test(text),
      math: /How the math works|cushion, fee/i.test(text),
      clock: /Day 30 and day 60/i.test(text),
      pawn: /Pawn loan/i.test(text),
      buy: /Buy it outright|Buy outright/i.test(text)
    };
  });
  ok(done.finished, "  answering the mixer finishes the run");
  ok(done.logs === 1, `  one Log this deal button — ${done.logs}`);
  ok(done.logIt === 0, `  and no second Log it — ${done.logIt}`);
  ok(!done.step7 && !done.step8, "  the finished screen is not numbered 7 and 8");
  ok(done.math && done.clock, "  math and the day-30/60 clock are still reachable");
  const named = await pg.evaluate(() => {
    st.itemTab = "item"; render();
    const text = document.body.innerText;
    return {pawn: /Pawn loan/i.test(text), buy: /Buy it outright|Buy outright/i.test(text),
            snippet: text.replace(/\s+/g, " ").slice(0, 240)};
  });
  ok(named.pawn && named.buy, "  pawn loan and buy outright are both named — " + named.snippet);
  ok(perr.length === 0, "  no page errors" + (perr.length ? ": " + perr[0] : ""));
  await pg.close();
}

ok(!errs.length, "no page errors" + (errs.length ? ": " + errs[0] : ""));
await browser.close();
console.log(`\n  ${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
