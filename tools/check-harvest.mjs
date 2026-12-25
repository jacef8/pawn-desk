#!/usr/bin/env node
/* WHERE THE HARVEST GETS ITS NUMBERS, AND WHETHER THEY ARE SALES.
 *
 * The live screens no longer carry the in-page harvest. The pipeline that
 * writes prices.json is tools/harvest.js, and this suite holds that script
 * to the same four rules the old browser harvest had to keep:
 *
 *   1. it asks /ebay for SoldComps sold prices, and never pays for a
 *      Claude web search
 *   2. asking prices, a thin sample, or a dead service do not fall through
 *      to that search
 *   3. it never asks eBay about a gun or a four-wheeler
 *   4. a missing SoldComps key stops the run and says so
 */
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const HARVEST = join(ROOT, "tools/harvest.js");

let fails = 0;
const ok = (c, m) => { console.log((c ? "  ok    " : "  FAIL  ") + m); if (!c) fails++; };

function startStub(opts) {
  const seen = { ebay: 0, json: 0, limits: 0, queries: [] };
  const srv = createServer((req, res) => {
    const u = new URL(req.url, "http://127.0.0.1");
    const send = (code, obj) => {
      res.writeHead(code, { "content-type": "application/json" });
      res.end(JSON.stringify(obj));
    };
    if (u.pathname === "/limits") {
      seen.limits++;
      const sold = opts.soldcomps !== false;
      return send(200, { ok: true, ebay: { soldSource: sold ? "soldcomps" : "none", sold } });
    }
    if (u.pathname === "/json") {
      seen.json++;
      return send(200, { ok: true, comps: [{ price: 500, basis: "sold" }] });
    }
    if (u.pathname === "/ebay" && req.method === "POST") {
      let raw = "";
      req.on("data", (c) => { raw += c; });
      req.on("end", () => {
        seen.ebay++;
        seen.queries.push(raw);
        if (opts.ebay === "down") { res.writeHead(502); return res.end("no"); }
        if (opts.ebay === "nokey") return send(502, { ok: false, code: "no_soldcomps_key" });
        const n = opts.ebay === "thin" ? 2 : 8;
        const comps = Array.from({ length: n }, (_, i) => ({
          price: 100 + i * 10, fit: "unknown", basis: "sold",
          what: "Sony WH-1000XM4 headphones", title: "Sony WH-1000XM4 headphones"
        }));
        if (opts.ebay === "thin") return send(200, { ok: false, code: "soldcomps_thin", basis: "sold", source: "soldcomps", comps });
        return send(200, {
          ok: true,
          basis: opts.ebay === "asking" ? "asking" : "sold",
          source: "soldcomps", comps, found: n
        });
      });
      return;
    }
    send(404, { ok: false });
  });
  return new Promise((resolve) => {
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      resolve({ srv, seen, url: "http://127.0.0.1:" + port });
    });
  });
}

function runHarvest(server, extra, seedRows) {
  const dir = mkdtempSync(join(tmpdir(), "pdharv-"));
  const seed = join(dir, "seed.json");
  const out = join(dir, "out.json");
  writeFileSync(seed, JSON.stringify({ rows: seedRows }));
  const args = [HARVEST, "--go", "--seed", seed, "--out", out, "--limit", String(seedRows.length), ...(extra || [])];
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, {
      env: { ...process.env, PAWN_SERVER: server, PAWN_TOKEN: "stub" },
      cwd: ROOT
    });
    let stdout = "", stderr = "";
    child.stdout.on("data", (d) => { stdout += d; });
    child.stderr.on("data", (d) => { stderr += d; });
    child.on("close", (code) => {
      let found = {};
      try {
        const parsed = JSON.parse(readFileSync(out, "utf8"));
        found = parsed.found || parsed;
      } catch (e) {}
      rmSync(dir, { recursive: true, force: true });
      resolve({ code, stdout, stderr, found, text: stdout + "\n" + stderr });
    });
  });
}

async function withStub(opts, seedRows, extra) {
  const stub = await startStub(opts);
  try {
    const run = await runHarvest(stub.url, extra, seedRows);
    return { ...run, seen: stub.seen };
  } finally {
    stub.srv.close();
  }
}

console.log("\n  sold prices come from the service, and stop it paying for a search");
{
  const r = await withStub({ ebay: "sold" }, [{ ref: "Headphones — over-ear", name: "Sony WH-1000XM4", alias: "" }]);
  ok(r.seen.ebay >= 1, `  it asked /ebay — ${r.seen.ebay}`);
  ok(r.seen.json === 0, `  and paid for NO search — ${r.seen.json} model calls`);
  const row = Object.values(r.found)[0];
  ok(!!row && row.n >= 4, `  the row is priced off sold prices — n=${row && row.n}`);
  ok(!!row && /^\d{4}-\d{2}-\d{2}$/.test(row.date || ""), `  the row keeps the day it was saved — ${row && row.date}`);
  ok(!!row && /ebay\.com/.test(row.src || ""), `  the row keeps the eBay sold page — ${row && row.src}`);
  ok(!!row && /^[hml]$/.test(row.conf || ""), `  the row keeps h/m/l so Price can name the basis — ${row && row.conf}`);
  const { pillLabel } = await import("../js/pricing.js");
  const harvested = row ? { date: row.date, conf: row.conf, url: row.src, n: row.n, lo: row.lo, hi: row.hi } : null;
  const harvestedPill = harvested ? pillLabel(harvested) : "";
  ok(!!harvestedPill && /comps$/.test(harvestedPill) && !/Old range/i.test(harvestedPill),
     `  a harvested row pills as dated comps — ${harvestedPill}`);
}

console.log("\n  an asking price is not a sale, and search is not the fallback");
{
  const r = await withStub({ ebay: "asking" }, [{ ref: "Headphones — over-ear", name: "Sony WH-1000XM4", alias: "" }]);
  ok(r.seen.ebay >= 1, `  it still asked — ${r.seen.ebay}`);
  ok(r.seen.json === 0, `  got asks, and did NOT pay for a search — ${r.seen.json}`);
  const row = Object.values(r.found)[0];
  ok(!row || !(row.lo > 0), `  the row was not priced off asks — ${row && row.note}`);
}

console.log("\n  too few sold prices is too few");
{
  const r = await withStub({ ebay: "thin" }, [{ ref: "Headphones — over-ear", name: "Sony WH-1000XM4", alias: "" }]);
  ok(r.seen.json === 0, `  two sold prices do not open a search — ${r.seen.json}`);
}

console.log("\n  a service that is not there does not invent a price");
{
  const r = await withStub({ ebay: "down" }, [{ ref: "Headphones — over-ear", name: "Sony WH-1000XM4", alias: "" }]);
  ok(r.seen.json === 0, `  it did not fall through to the search — ${r.seen.json}`);
}

console.log("\n  no SoldComps key stops the harvest");
{
  const r = await withStub({ ebay: "sold", soldcomps: false }, [{ ref: "Headphones — over-ear", name: "Sony WH-1000XM4", alias: "" }]);
  ok(r.seen.ebay === 0, `  no lookup was spent — ${r.seen.ebay}`);
  ok(r.seen.json === 0, `  and no search was paid for — ${r.seen.json}`);
  ok(/SOLDCOMPS_KEY|soldcomps/i.test(r.text), `  and it said why`);
  ok(r.code !== 0, `  and the run stopped — exit ${r.code}`);
}

console.log("\n  it does not ask eBay about a gun");
{
  const r = await withStub({ ebay: "sold" }, [{ ref: "g7", name: "Glock 19", alias: "" }]);
  ok(r.seen.ebay === 0, `  no /ebay call for a semi-auto pistol — ${r.seen.ebay}`);
  ok(r.seen.json === 0, `  and no Claude search either — ${r.seen.json}`);
  const ruger = await withStub({ ebay: "sold" }, [{ ref: "g6", name: "Ruger 10/22", alias: "" }]);
  ok(ruger.seen.ebay === 0, `  no /ebay call for a Ruger 10/22 — ${ruger.seen.ebay}`);
  ok(ruger.seen.json === 0, `  and no Claude search for the 10/22 either — ${ruger.seen.json}`);
  const harvSrc = readFileSync(HARVEST, "utf8");
  ok(!/truegunvalue/i.test(harvSrc), "  harvest.js does not fetch TrueGunValue; that lookup stays a clerk button");
  const q = await withStub({ ebay: "sold" }, [{ ref: "r2", name: "Honda Rancher", alias: "" }]);
  ok(q.seen.ebay === 0, `  nor for a four wheeler — ${q.seen.ebay}`);
  for (const [ref, name] of [["SKS rifle", "SKS"], ["Golf cart", "EZGO TXT"]]) {
    const b = await withStub({ ebay: "sold" }, [{ ref, name, alias: "" }]);
    ok(b.seen.ebay === 0, `  no /ebay call for "${ref}" — ${b.seen.ebay}`);
  }
  const p = await withStub({ ebay: "sold" }, [{ ref: "Headphones — over-ear", name: "Sony WH-1000XM4", alias: "" }]);
  ok(p.seen.ebay >= 1, `  while headphones still go to eBay — ${p.seen.ebay}`);
  const sc = await withStub({ ebay: "sold" }, [{ ref: "h1", name: "Vortex Viper PST Gen II", alias: "" }]);
  ok(sc.seen.ebay >= 1, `  and a scope is not a rifle — ${sc.seen.ebay}`);
}

console.log("\n  the query it sends is the model, not a web search");
{
  const r = await withStub({ ebay: "sold" }, [{ ref: "Headphones — over-ear", name: "Sony WH-1000XM4", alias: "" }]);
  const body = String(r.seen.queries[0] || "");
  ok(/Sony WH-1000XM4/.test(body), `  sent "Sony WH-1000XM4" — ${body.slice(0, 70)}`);
  ok(/"via"\s*:\s*"soldcomps"/.test(body), `  and asked for SoldComps only — ${body.slice(0, 90)}`);
}

console.log(fails ? `\n  ${fails} FAILED\n` : "\n  all passed\n");
process.exit(fails ? 1 : 0);
