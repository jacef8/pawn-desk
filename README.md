# Scout

Pricing for Lamar's pawn shop: take a photo or type a name, see what it sells for, and get what
to pay or lend. Called the Pawn Desk until Jan 1 2027; the web address still says `pawn-desk`.

**https://jacef8.github.io/pawn-desk/**

Working on it? Start with **`RELEASES.md`** (what changed and by whom), then `CLAUDE.md` (the rules).

Moving it to another computer or another account? **`HANDOVER.md`** is the
list of everything that is *not* in this repository and therefore does not
come with a clone — the accounts, the Railway variables, and the things
that live only on the device at the counter.

## Layout

See "Where things are" in `CLAUDE.md`.

## Growing the price list

`prices.json` is fetched fresh on every load and falls back to the copy baked
into `app.js`, so the list grows without touching the code. Rows it holds are
matched from what the counter types: by a hand-written pattern where there is
one, otherwise by the row's own name, which needs a model number matched
exactly (`ms391`, `dcd771`) so a bulk row cannot answer for something it is
not.

    PAWN_SERVER=... PAWN_TOKEN=... node tools/harvest.js --ref p1 --limit 5
    PAWN_SERVER=... PAWN_TOKEN=... node tools/harvest.js --ref p1 --limit 5 --go
    node tools/harvest.js --merge

It is resumable, it never pays for the same target twice, and `--merge` keeps
a `.bak` and refuses to write a file the app would reject.

## When changing things

- **`sw.js` caches everything.** Bump `C` at the top on every change or phones
  keep serving the old copy.
- Keep the repo public and named `pawn-desk`; the URLs above depend on it.
