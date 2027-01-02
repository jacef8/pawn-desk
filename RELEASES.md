# Release notes

**Two AIs work on this app: Claude and an OpenAI one. Read the top entries before you
change anything, and add an entry with every release.** Newest first.

Each entry says: what changed for Jace, which files, rules that now hold, how it was
tested, and what is still open. The engine behind the photos lives in `jacef8/Lamars-Scout`;
a release that touches it gets its entry here too, with that repo's commit.

Template:

    ## MMDD.HHMM: one line (who)
    What changed / Files / Rules now / Tested / Still open

---

## 0101.2303: Personal buy limits without a selling price (OpenAI)

**What changed** — Open Set your buy limit and choose Use for this item.
For a single identified model, you can also remember it on this device.
Remove limit restores the previous suggestion.

**Rules** — A personal maximum can veto a purchase. It cannot prove resale,
turn an unverified price into a BUY, set a loan amount or change a category rate.
Remembered amounts match category, brand, model, size, variant, condition and
completeness. Category rates still need a selling basis. Logging still needs a valuation.

**Files** — js/scan.js, js/storage.js, styles.css, tools/test-photo-ui.py,
js/app.js, index.html, sw.js and RELEASES.md.

**Tests** — Chrome fixtures for retail-only pricing, a $55 maximum, loan mode,
new scans, condition changes and removal. Also checked a simulated B100 boat
seat at 1280px. No live photo provider or physical phone testing.

## 0101.1900: one app called Scout (Claude)

**What changed**
- The app is called **Scout**. The Pawn Desk name is off every screen. Tabs: Price, Metals,
  Deal Log, Setup. The separate Scout tab is gone.
- One Price screen for everything. A photo, a barcode, a typed name or a pick from the price
  list all open the same item screen, for **buying and for pawn loans**.
- New logo: a magnifying glass over the store's pines, sun and water, in the Lamar's colors.

**Files**
- `js/find.js` (new): first screen, search list, maker form for guns and optics not on the list.
- `js/scan.js`: the item screen. `pickRow` (price list), `lookUpName` (typed), `unlisted`
  (maker form) and `startPhotos` all end in `openItem`. `work(p)` decides the price, the offer
  and the verdict. `state.mode` is `buy` or `loan`.
- `js/ui.js`: frame, Metals, Deal Log, Setup only. The old Price screen was deleted from it.
- `js/deal.js`: `decideLoan`, `loanWhy`. `js/photo.js`: `namedSales` for names with no model.
- `js/search.js`: `brandIn`. `scout-logo.svg` and the icons. `sw.js` caches the new files.

**Rules now**
- Buying and lending use the rates in Setup, set by type of item. Nothing has its own rule.
- Order of evidence: price typed by hand, gun sales, enough recent sales, saved price with
  sales behind it, a few sales, saved price, asking prices, then a rough guess for the kind of
  item. Only the strong ones may say BUY or LOAN. The rest say CHECK FIRST.
- **Lookups cost money.** A pick from the list with a price under 45 days old looks nothing up.
  An older one checks eBay by itself. Stores and other sites wait for a tap, because the search
  service allows 250 a month. A photo or "Look up" runs everything.
- Guns never go to eBay. Caliber or version is `p.variant`.
- Names on the device did not change (`pawnDeskDeals`, `pawndesk_*`), nor did the web address,
  the `pawndesk-` cache prefix or the server. Renaming any of them loses his log or breaks
  updates on phones already using it.

**Tested**: `tools/test-photo-ui.py` and the seven weekly suites, all with made-up data.

**Still open**
- `sourceBanner`, `offerReceipt`, `pillLabel`, `pillKind` and `selectionFromHit` in
  `js/pricing.js` are only used by `unit-desk.mjs` now.
- `check-desk`, `check-layout` and the five old-screen suites in `tools/` test screens that no
  longer exist. Not a gate.
- No real photo has been read by both AIs yet: Claude's account was out of credit on Jan 1.

## 0101.1730: one pay rule (Claude)
Scout had paid up to half of resale whatever the item. Jace: both must use the rates set by type
of item. `offer()` in `js/deal.js` now gives the same buy and loan as `quote()` in `js/pricing.js`;
`tools/check-photo-type.mjs` proves it over every item type. `scoutPays` and `scoutBuys` are
ignored if still stored.

## 0101.1700: the correction box (Claude)
"About this one" became "Fix what Scout got wrong", folded to one line, open when there is no
price or type. Engine `d6e62c8`: a beat-up box no longer marks down the item inside.

## 0101.1531: retail ceiling (OpenAI, d81ace1)
`retailCheck` in `js/deal.js`: with no resale price, new store prices can rule a buy out but never
approve one.

## fe9fddd: weekly price update checks (Claude, no build change)
Seven suites gate the Monday update. The list and the reasons are in `tools/pipeline-rules.md`.
