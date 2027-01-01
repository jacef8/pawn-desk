/* EVERY INK IS MEASURED AGAINST THE SURFACE IT LANDS ON, ON THE LIVE PAGE.

   The palette has two brasses on purpose: --accent is a FILL you look at
   and --accent-ink is TEXT you read, because the fill that works as a
   fill fails badly as 13px type on glass. That distinction is only worth
   anything if something checks it, so this does - it reads the tokens out
   of the live page, composites each translucent layer onto the one under
   it exactly as the browser does, and computes the real ratio.

   Glass sits over the ambient field, which is a gradient, so each pair is
   checked against every place that field reaches. A ratio that only holds
   in one corner of the screen is not a ratio.

   One palette: the light one in scout-theme.css, which both halves of the
   app share. Changed 1 Jan 2027, when the dark one went.

     python3 -m http.server 8099 &
     node tools/check-contrast.mjs                                        */
import {createRequire} from "node:module";
import {execSync} from "node:child_process";
const req = createRequire(import.meta.url);
let chromium = null;
const tries = [process.env.PW_MODULE, "playwright"];
try { tries.push(execSync("npm root -g", {encoding:"utf8"}).trim() + "/playwright"); } catch (e) {}
for (const m of tries.filter(Boolean)) { try { ({chromium} = req(m)); break; } catch (e) {} }
if (!chromium) { console.error("playwright not found"); process.exit(2); }

const BASE = process.env.PD_BASE || "http://127.0.0.1:8099";
const EXE  = process.env.PW_CHROME || "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome";

/* [what it is, ink token, the stack it sits on (nearest first), minimum].
   4.5 for body copy, 1.2 for hairlines. These are the tokens the live page
   uses: styles.css with scout-theme.css over it. */
const CARD = ["--housing"], LIFT = ["--housing-hi"], BTN = ["--widget"], WELL = ["--well"];
const PAIRS = [
  ["body text on the page",       "--ink",        [],     4.5],
  ["secondary text on the page",  "--ink-2",      [],     4.5],
  ["hints on the page",           "--ink-3",      [],     4.5],
  ["body text on a card",         "--ink",        CARD,   4.5],
  ["secondary text on a card",    "--ink-2",      CARD,   4.5],
  ["hints on a card",             "--ink-3",      CARD,   4.5],
  ["body text, top of a card",    "--ink",        LIFT,   4.5],
  ["hints, top of a card",        "--ink-3",      LIFT,   4.5],
  ["button text",                 "--ink",        BTN,    4.5],
  ["secondary text on a button",  "--ink-2",      BTN,    4.5],
  ["button text, pressed",        "--ink",        ["--widget-hi"], 4.5],
  ["text in a recessed box",      "--ink",        WELL,   4.5],
  ["hints in a recessed box",     "--ink-3",      WELL,   4.5],
  ["links on a card",             "--accent-ink", CARD,   4.5],
  ["text on the main button",     "--on-accent",  ["--accent"], 4.5],
  ["good verdict on a card",      "--good",       CARD,   4.5],
  ["bad verdict on a card",       "--bad",        CARD,   4.5],
  ["warning on a card",           "--warn-ink",   CARD,   4.5],
  ["warning on its own wash",     "--warn-ink",   ["--warn-wash"], 4.5],
  ["line between rows",           "--line",       CARD,   1.2],
];

const browser = await chromium.launch({executablePath: EXE});
let bad = 0;
{
  const p = await browser.newPage();
  await p.route(/^https:/, (r) => r.abort());
  await p.goto(BASE + "/index.html", {waitUntil: "load"});
  const rows = await p.evaluate((pairs) => {
    const cs = getComputedStyle(document.documentElement);
    /* A name the page does not define used to read as an empty colour and
       get measured as the body ink, which is how this suite came to report
       1:1 on a page that was fine. Now it says the name is missing. */
    const tok = n => { const v = cs.getPropertyValue(n).trim();
                       if (!v) throw new Error("the live page has no colour called " + n); return v; };
    const parse = (c) => {
      const d = document.createElement("span");
      d.style.color = c; document.body.appendChild(d);
      const m = getComputedStyle(d).color.match(/[\d.]+/g); d.remove();
      return [ +m[0], +m[1], +m[2], m[3] === undefined ? 1 : +m[3] ];
    };
    /* src over dst, straight alpha, exactly as the compositor does it */
    const over = (s, d) => {
      const a = s[3];
      return [s[0]*a + d[0]*(1-a), s[1]*a + d[1]*(1-a), s[2]*a + d[2]*(1-a), 1];
    };
    const lum = (c) => {
      const f = (v) => { v /= 255; return v <= .03928 ? v/12.92 : Math.pow((v+.055)/1.055, 2.4); };
      return .2126*f(c[0]) + .7152*f(c[1]) + .0722*f(c[2]);
    };
    const ratio = (a, b) => { const [x,y] = [lum(a), lum(b)].sort((m,n)=>n-m);
                              return (x + .05) / (y + .05); };
    /* The floor is the paper; the field sits on it and is what glass has
       to refract, so each pair is tried at both extremes of the field. */
    const paper = parse(tok("--paper"));
    const floors = [["bare paper", paper]];
    for (const f of ["--field-a","--field-b","--field-c"])
      floors.push([f.replace("--field-","field "), over(parse(tok(f)), paper)]);

    const out = [];
    for (const [what, ink, stack, min] of pairs) {
      const fg = parse(tok(ink));
      let worst = Infinity, where = "";
      for (const [fname, floor] of floors) {
        let bgc = floor;
        for (let i = stack.length - 1; i >= 0; i--) bgc = over(parse(tok(stack[i])), bgc);
        /* a translucent ink is composited onto its own background too */
        const fgc = over(fg, bgc);
        const r = ratio(fgc, bgc);
        if (r < worst) { worst = r; where = fname; }
      }
      out.push({what, ink, min, r: Math.round(worst * 100) / 100, where});
    }
    return out;
  }, PAIRS);

  console.log("── the live page");
  for (const r of rows) {
    const ok = r.r >= r.min;
    if (!ok) bad++;
    console.log(`${ok ? "ok  " : "FAIL"} ${String(r.r).padStart(6)}:1  (need ${r.min})  ${r.what}  [${r.ink} over ${r.where}]`);
  }
  await p.close();
}
await browser.close();
console.log(bad ? `\nFAILED (${bad}) — a colour that cannot be read is a colour that is wrong`
                : "\nevery ink clears the glass it lands on, everywhere the field reaches");
process.exit(bad ? 1 : 0);
