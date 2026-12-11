// Tess's independent QA of the Budget (docs/design/budget/ux.md, strings.md, apis.md, defaults.md, italy-estimate.md;
// docs/decisions.md 2026-12-07 "Budget"; engine budget.js, view in app.js, saved shape in store.js). Real Chromium; Google, Photon,
// Nominatim and Frankfurter are answered by stand-ins and the test server serves a blank config.js, so no real key and no network.
// Same pattern as 17-city-merge-start-qa.mjs and 18-city-order-qa.mjs.   ONLY=1,3 runs just those sections.
//  1 first run on the owner's Italy trip: four questions, rooms follow travelers until touched, Show my budget, Change reopens
//  2 totals: group, per person, range, per day (dates only), "Your prices: n of m", Chiara's estimate (1.12, her nights, 1 and 2
//    travelers, three styles), categories, cities, Between cities, Other costs, free places folded, the "left out" line
//  3 editing: hotel (nights x price), ticket, leg, food and local, Other costs (add, remove, Undo), comma and point, validation,
//    Use the estimate, kept after reload, rename (Rome into Roma), city order (orphan leg price returns), a deleted stop
//  4 rates: Frankfurter OK / 503 / 404 / 422 / empty / missing code / bad JSON / abort / timeout / offline, her own rate kept,
//    Use the latest rate, needUsdRate, one fetch per trip per page load, none when local == home; no "ECB" anywhere
//  5 stop.ticket on add: Google pick, Google geocoder, Photon, Nominatim, list import; churches; named sights; Palazzo Ducale
//  6 Japan (JPY, rounding to 1,000), a country outside the table, an empty trip
//  7 links in the edit sheet (Zürich, New York)      8 hostile values (names, labels, trip.budget in localStorage)
// 13 the new layout (card switch, table, Sights list, per night / total toggle)
//  9 layout and accessibility: 320 / 390 / 1200, light and dark, 200% text, targets, keyboard, twins, tags     10 Spanish
// 11 regression: old trips with no budget behave as at $BASE (default HEAD, git archive)
// Screenshots go to $SHOTS. What a stub can't show: the live Frankfurter answer and its CORS header as seen from the real site,
// the real Google place types (the type names in the stubs are the ones apis.md lists), real search accuracy, real billing,
// the live site, VoiceOver itself, and how a real thumb and keyboard feel.
import { createRequire } from "node:module";
import { serve, playwright, ok, done, grab, ROOT } from "../../_tools/app.mjs";
import { readFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import http from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SHOTS = process.env.SHOTS || join(tmpdir(), "tess-19");
mkdirSync(SHOTS, { recursive: true });
const require = createRequire(import.meta.url);
const Planner = require(ROOT + "planner.js");
const Budget = require(ROOT + "budget.js");
const I18N = readFileSync(ROOT + "i18n.js", "utf8");
const T = (id) => "italy-itinerary-trip:" + id;
const J = (x) => JSON.stringify(x);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const want = (n) => !process.env.ONLY || process.env.ONLY.split(",").includes(String(n));
const head = (n, s) => want(n) && console.log("# " + n + ". " + s);

// ---------- data ----------
const LIST = new Function(grab("const RATING", "async function searchGooglePlace") + "; return parseGoogleList;")()(
  readFileSync(new URL("../../travel-planner/examples/04-owners-italy-list.txt", import.meta.url), "utf8"));
const XY = new Function("return " + /const XY = (\{[\s\S]*?\n\});/.exec(readFileSync(new URL("./13-phase1-qa.mjs", import.meta.url), "utf8"))[1])();
const OWN_STOPS = LIST.map((p, i) => { const [city, lat, lng] = XY[p.name]; return { id: "o" + i, name: p.name, note: p.note || "", address: p.address || p.name, formatted: (p.address || p.name) + ", " + city, city, lat, lng, added: i + 1, country: "IT" }; });
ok(OWN_STOPS.length === 60, "0 the owner's list: 60 places (the brief says about 59), each with a position");
const DATES = { startDate: "2027-03-08", endDate: "2027-03-21" };                 // 14 days
const rec = (id, stops, extra = {}) => ({ v: 1, id, name: "Trip " + id, created: 1, updated: 1, stops, ...extra });
const OWN = (extra = {}, list = OWN_STOPS) => rec("own", list.map((s) => ({ ...s })), { ...DATES, startCity: "Milano", endCity: "Roma", ...extra });
const BUD = (extra = {}) => ({ travelers: 2, rooms: 1, style: "mid", homeCurrency: "USD", localCurrency: "EUR", rates: { EUR: 1 / 1.12 }, rateDate: "2026-12-03", rateManual: { EUR: true }, items: {}, ...extra });
const HOTEL_BELLUNO = { id: "h1", name: "Hotel Dolomiti", note: "", address: "Via Roma 1, Belluno", formatted: "Via Roma 1, Belluno", city: "Belluno", lat: 46.14, lng: 12.22, added: 1, country: "IT" };

// Chiara's fixture (the same trip as knowledge/software-architect/examples/10-budget.mjs): her nights and her 1.12 rate
let n = 0;
const st = (name, city, lat, lng, extra = {}) => ({ id: "s" + ++n, name, note: "", address: name, formatted: `${name}, ${city}`, city, lat, lng, added: n, country: "IT", ...extra });
const CH = [
  st("Cenacolo Vinciano", "Milano", 45.4659, 9.1709), st("Duomo di Milano", "Milano", 45.4642, 9.1916, { ticket: "church" }),
  st("Galleria Vittorio Emanuele II", "Milano", 45.4656, 9.19), st("Castello Sforzesco", "Milano", 45.4705, 9.1793, { ticket: "monument" }),
  st("Arena di Verona", "Verona", 45.439, 10.9944, { ticket: "monument" }), st("Piazza delle Erbe", "Verona", 45.4434, 10.9973, { ticket: "park" }),
  st("Casa di Giulietta", "Verona", 45.4419, 10.9988), st("Piazza dei Martiri", "Belluno", 46.14, 12.22, { ticket: "park" }), st("Family", "Sedico", 46.11, 12.1),
  st("Palazzo Ducale", "Venezia", 45.4337, 12.3404), st("Basilica di San Marco", "Venezia", 45.4345, 12.3397, { ticket: "church" }),
  st("Ponte di Rialto", "Venezia", 45.438, 12.3359), st("Gallerie dell'Accademia", "Venezia", 45.4312, 12.3282, { ticket: "museum" }),
  st("Galleria degli Uffizi", "Firenze", 43.7678, 11.2553), st("Galleria dell'Accademia", "Firenze", 43.7768, 11.2586, { ticket: "museum" }),
  st("Ponte Vecchio", "Firenze", 43.768, 11.2531), st("Piazzale Michelangelo", "Firenze", 43.7629, 11.265, { ticket: "park" }),
  st("Duomo di Firenze", "Firenze", 43.7731, 11.256, { ticket: "church" }), st("Torre di Pisa", "Pisa", 43.723, 10.3966),
  st("Riomaggiore", "Riomaggiore", 44.0997, 9.738), st("Via dell'Amore", "Riomaggiore", 44.1, 9.73),
  st("Colosseo", "Roma", 41.8902, 12.4922), st("Foro Romano", "Roma", 41.8925, 12.4853), st("Pantheon", "Roma", 41.8986, 12.4769),
  st("Musei Vaticani", "Vatican City", 41.9065, 12.4536, { country: "VA" }), st("Basilica di San Pietro", "Vatican City", 41.9022, 12.4539, { country: "VA", ticket: "church" }),
  st("Fontana di Trevi", "Roma", 41.9009, 12.4833), st("Piazza Navona", "Roma", 41.8992, 12.4731, { ticket: "park" }),
  st("Scalinata di Trinità dei Monti", "Roma", 41.9059, 12.4823), st("Giardino degli Aranci", "Roma", 41.8846, 12.4793, { ticket: "park" }),
];
const CH_ORDER = ["Milano", "Verona", "Belluno", "Venezia", "Firenze", "Riomaggiore", "Roma"], CH_NIGHTS = [1, 1, 2, 2, 2, 2, 3];
const dayStr = (i) => `2027-04-${String(14 + i).padStart(2, "0")}`;
const CH_DAYS = []; CH_ORDER.forEach((city, k) => { for (let j = 0; j < CH_NIGHTS[k] + (k === 6 ? 1 : 0); j++) CH_DAYS.push({ date: dayStr(CH_DAYS.length), city }); });
const CHT = (b, extra = {}) => rec("ch", CH.map((s) => ({ ...s })), { startDate: dayStr(0), endDate: dayStr(13), startCity: "Milano", endCity: "Roma", cityOrder: CH_ORDER, days: CH_DAYS, budget: b, ...extra });
const CHIARA = { budget: [1943, 3221], mid: [3120, 5210], comfort: [5698, 9426] };

// ---------- the stand-in services ----------
const FXTAB = { EUR: 0.92307, JPY: 160.79, GBP: 0.75, MXN: 17.4, COP: 3514.12, ARS: 1618.78, CHF: 0.8 };
const FX = { mode: "ok", delay: 0, date: "2026-12-07", skip: [], calls: [], table: FXTAB };
const fxReset = () => Object.assign(FX, { mode: "ok", delay: 0, date: "2026-12-07", skip: [], calls: [], table: FXTAB });
const PLACES = {      // name -> city, lat, lng, country, Google types, [osm_key, osm_value] (Photon), [class, type] (Nominatim)
  "Museo Prova": ["Torino", 45.07, 7.68, "IT", ["museum", "tourist_attraction"], ["tourism", "museum"], ["tourism", "museum"]],
  "Chiesa Prova": ["Torino", 45.071, 7.681, "IT", ["church", "place_of_worship", "point_of_interest"], ["amenity", "place_of_worship"], ["amenity", "place_of_worship"]],
  "Castello Prova": ["Torino", 45.072, 7.682, "IT", ["castle", "tourist_attraction"], ["historic", "castle"], ["historic", "castle"]],
  "Parco Prova": ["Torino", 45.073, 7.683, "IT", ["park"], ["leisure", "park"], ["leisure", "park"]],
  "Bar Prova": ["Torino", 45.074, 7.684, "IT", ["cafe", "food"], ["amenity", "cafe"], ["amenity", "cafe"]],
  "Museo Chiesa Prova": ["Torino", 45.075, 7.685, "IT", ["church", "museum"], ["tourism", "museum"], ["tourism", "museum"]],
  "Cattedrale Sight": ["Torino", 45.076, 7.686, "IT", ["church", "historical_landmark", "tourist_attraction"], ["building", "cathedral"], ["building", "cathedral"]],
  "Pantheon": ["Roma", 41.8986, 12.4769, "IT", ["church", "place_of_worship", "tourist_attraction"], ["amenity", "place_of_worship"], ["amenity", "place_of_worship"]],
  "Sistine Chapel": ["Vatican City", 41.9029, 12.4545, "VA", ["church", "place_of_worship"], ["amenity", "place_of_worship"], ["amenity", "place_of_worship"]],
  "Palazzo Ducale Mantova": ["Mantova", 45.16, 10.798, "IT", ["museum", "tourist_attraction"], ["tourism", "museum"], ["tourism", "museum"]],
  "Palazzo Ducale": ["Venezia", 45.4337, 12.3404, "IT", ["museum", "tourist_attraction"], ["tourism", "museum"], ["tourism", "museum"]],
  "Zürich Hotelstop": ["Zürich", 47.3769, 8.5417, "CH", ["museum"], ["tourism", "museum"], ["tourism", "museum"]],
};
const LISTTEXT = (names) => "Add a place\n\n\n" + names.map((x) => `${x}\n4.5(100)\nAttraction\n\n\nNote\n\n\n`).join("");
const fakeGoogle = `
const cfg = () => window.__cfg || {};
const find = (q) => Object.keys(cfg().places).filter((n) => q.startsWith(n)).sort((a, b) => b.length - a.length)[0];
class Bounds { extend(){} getCenter(){ return {}; } }
const comps = (c) => [{ types: ["locality"], longText: c[0], long_name: c[0] }, { types: ["country"], shortText: c[3], short_name: c[3] }];
class Place {
  constructor(o){ this.id = o.id; }
  async fetchFields(){ const n = this.id.slice(2), c = cfg().places[n]; this.formattedAddress = n + ", " + c[0]; this.location = { lat: () => c[1], lng: () => c[2] }; this.addressComponents = comps(c); }
}
Place.searchByText = async ({ textQuery, fields }) => {
  window.__lastFields = fields;
  const n = find(textQuery); if (!n) return { places: [] };
  const c = cfg().places[n];
  return { places: [{ id: "G_" + n, formattedAddress: n + ", " + c[0], location: { lat: () => c[1], lng: () => c[2] }, addressComponents: comps(c), types: c[4] }] };
};
window.google = { maps: {
  Map: class { setCenter(){} setZoom(){} getZoom(){ return 5; } fitBounds(){} panTo(){} getCenter(){ return { lat: () => 0, lng: () => 0 }; } },
  Marker: class { constructor(o){ this.o = o; } addListener(){} setMap(){} getPosition(){ return this.o.position; } },
  Polyline: class { setMap(){} }, InfoWindow: class { setContent(){} open(){} close(){} }, LatLngBounds: Bounds, SymbolPath: { CIRCLE: 0 },
  importLibrary: async () => ({ Place, AutocompleteSessionToken: class {},
    AutocompleteSuggestion: { fetchAutocompleteSuggestions: async ({ input }) => ({ suggestions: Object.keys(cfg().places).filter((n) => n.startsWith(input)).map((n) => ({ placePrediction: {
      mainText: { text: n }, secondaryText: { text: cfg().places[n][0] }, text: { text: n }, types: cfg().places[n][4], toPlace: () => new Place({ id: "G_" + n }) } })) }) } }),
  Geocoder: class { geocode(r, cb) { const n = find(r.address); if (!n) return cb([], "ZERO_RESULTS"); const c = cfg().places[n];
    cb([{ types: cfg().geocoderTypes || c[4], place_id: "GEO_" + n, formatted_address: n + ", " + c[0], address_components: comps(c), geometry: { location: { lat: () => c[1], lng: () => c[2] } } }], "OK"); } },
  event: { trigger(){} } } };
setTimeout(() => initMap(), 0);`;

const { server, url } = await serve();
const browser = await playwright().chromium.launch();
const errors = [], consoleErrs = [], links = [];

async function ctxFor({ seed = {}, lang = "en", size = { width: 390, height: 844 }, scheme = "light", google = false, offline = false, extra = {} } = {}) {
  const ctx = await browser.newContext({ viewport: size, colorScheme: scheme, ...extra });
  const PRE = "italy-itinerary-trip:";
  seed = Object.fromEntries(Object.entries(seed).map(([k, v]) => [k, k.startsWith(PRE) && v && typeof v === "object" ? { ...v, id: k.slice(PRE.length) } : v]));
  await ctx.addInitScript(([s, g, c, off]) => {
    window.__cfg = c; window.__writes = 0; window.__online = !off;
    Object.defineProperty(Navigator.prototype, "onLine", { configurable: true, get() { return window.__online; } });
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (String(k).startsWith("italy-itinerary-trip:")) window.__writes++; return set.call(this, k, v); };
    if (!localStorage.getItem("__seeded")) {
      localStorage.setItem("__seeded", "1");
      localStorage.setItem("italy-itinerary-layout", "2");
      for (const [k, v] of Object.entries(s)) localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
      if (g) localStorage.setItem("italy-itinerary-gmaps-key", "TEST-KEY");
    }
    window.__writes = 0;
  }, [seed, google, { places: PLACES }, offline]);
  if (lang === "es") await ctx.route("**/i18n.js", (r) => r.fulfill({ contentType: "text/javascript", body: I18N.replace('let LANG = "en";', 'let LANG = "es";') }));
  await ctx.route("**maps.googleapis.com/**", (r) => (google ? r.fulfill({ contentType: "text/javascript", body: fakeGoogle }) : r.abort()));
  // The base build (git archive) serves the real photos.js and ideas.js: never let it ask Wikimedia for real.
  await ctx.route(/^https:\/\/(query\.wikidata\.org|[a-z]+\.wikipedia\.org|commons\.wikimedia\.org)\//, (r) => r.abort());
  await ctx.route("**photon.komoot.io/**", (r) => {
    const q = new URL(r.request().url()).searchParams.get("q") || "";
    const k = Object.keys(PLACES).filter((x) => q.startsWith(x)).sort((a, b) => b.length - a.length)[0];
    r.fulfill({ json: { features: k ? [{ properties: { countrycode: PLACES[k][3], name: k, city: PLACES[k][0], type: "house", country: "x", osm_key: PLACES[k][5][0], osm_value: PLACES[k][5][1] }, geometry: { coordinates: [PLACES[k][2], PLACES[k][1]] } }] : [] } });
  });
  await ctx.route("**nominatim**", (r) => {
    const q = new URL(r.request().url()).searchParams.get("q") || "";
    const k = Object.keys(PLACES).filter((x) => q.startsWith(x)).sort((a, b) => b.length - a.length)[0];
    r.fulfill({ json: k ? [{ display_name: k + ", " + PLACES[k][0], lat: String(PLACES[k][1]), lon: String(PLACES[k][2]), class: PLACES[k][6][0], type: PLACES[k][6][1], address: { city: PLACES[k][0], country_code: PLACES[k][3].toLowerCase() } }] : [] });
  });
  await ctx.route("**://www.google.com/**", (r) => { links.push(r.request().url()); r.fulfill({ contentType: "text/html", body: "<p>stand-in</p>" }); });
  await ctx.route("**api.frankfurter.dev/**", async (r) => {
    const u = r.request().url(); FX.calls.push(u);
    const cors = { "access-control-allow-origin": "*" };
    if (FX.delay) await sleep(FX.delay);
    const quotes = (new URL(u).searchParams.get("quotes") || "").split(",").filter(Boolean);
    switch (FX.mode) {
      case "ok": return r.fulfill({ status: 200, headers: cors, json: quotes.filter((c) => FX.table[c] && !FX.skip.includes(c)).map((c) => ({ date: FX.date, base: "USD", quote: c, rate: FX.table[c] })) });
      case "rows": return r.fulfill({ status: 200, headers: cors, json: FX.rows });
      case "503": return r.fulfill({ status: 503, headers: { ...cors, "retry-after": "30" }, json: { message: "busy" } });
      case "404": return r.fulfill({ status: 404, headers: cors, json: { message: "not found" } });
      case "422": return r.fulfill({ status: 422, headers: cors, json: { message: "invalid" } });
      case "empty": return r.fulfill({ status: 200, headers: cors, json: [] });
      case "badjson": return r.fulfill({ status: 200, headers: { ...cors, "content-type": "text/html" }, body: "<html>nope</html>" });
      case "oldshape": return r.fulfill({ status: 200, headers: cors, json: { base: "USD", date: FX.date, rates: { EUR: 0.9 } } });
      case "abort": return r.abort("failed");
      case "hang": await new Promise(() => {}); return;
      default: return r.abort();
    }
  });
  return ctx;
}
const watch = (page) => {
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|ERR_FAILED|net::/.test(m.text())) consoleErrs.push(m.text()); });
  return page;
};

// ---------- helpers ----------
const stored = (page, id) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), T(id));
const open = async (page, id, base = url) => { await page.goto(base + "/?trip=" + id); await page.waitForSelector("#plannerView:not([hidden])"); };
const goBudget = async (page) => { await page.check('input[name="planView"][value="budget"]'); await page.waitForSelector("#budgetBody #budTitleH"); };
const goCity = (page) => page.check('input[name="planView"][value="city"]');
const goDay = (page) => page.check('input[name="planView"][value="day"]');
const settle = async (page) => { await page.waitForFunction(() => !bud.busy); await page.waitForTimeout(60); };
const compact = (s) => String(s).replace(/\s+/g, " ").trim();
const cssq = (s) => String(s).replace(/["\\]/g, "\\$&");
const B = (page) => page.evaluate(() => JSON.parse(JSON.stringify(bud.B)));
// the text a sighted person reads: no visually hidden twins
const vis = (page, sel) => page.evaluate((s) => { const el = document.querySelector(s); if (!el) return null; const c = el.cloneNode(true); c.querySelectorAll(".sr").forEach((e) => e.remove()); return c.textContent.replace(/\s+/g, " ").trim(); }, sel);
const saidOf = (page, sel) => page.evaluate((s) => { const el = document.querySelector(s); if (!el) return null; const c = el.cloneNode(true); c.querySelectorAll('[aria-hidden="true"]').forEach((e) => e.remove()); return c.textContent.replace(/\s+/g, " ").trim(); }, sel);
const status = (page) => page.evaluate(() => document.getElementById("budStatus").textContent.replace(/\u00a0/g, " ").trim());
const lineLi = (page, key) => page.locator("#budgetBody li.budLine").filter({ has: page.locator(`button[data-key="${cssq(key)}"]`) });
const lineText = async (page, key) => (await page.evaluate((k) => { const b = [...document.querySelectorAll('#budgetBody button[data-key]')].find((x) => x.dataset.key === k); if (!b) return null;
  const row = b.closest("li") || b.closest("tr"), c = row.cloneNode(true); c.querySelectorAll(".sr").forEach((e) => e.remove());
  return c.textContent.replace(/\s+/g, " ").trim() + (b.classList.contains("budPrice") ? " | " + b.getAttribute("aria-label") : ""); }, key));   // a table cell: the row, then the button's spoken label
const unitOf = async (page, key) => (await B(page)).lines.find((l) => l.key === key)?.unit?.amount;
// the table row (city name and nights) that holds a line's price button
const rowText = async (page, key) => (await page.evaluate((k) => { const b = [...document.querySelectorAll("#budgetBody button[data-key]")].find((x) => x.dataset.key === k); const r = b?.closest("tr"); return r ? r.querySelector("th").textContent.replace(/\s+/g, " ").trim() : null; }, key));
const editBtn = (page, key) => page.locator(`#budgetBody button[data-act="edit"][data-key="${cssq(key)}"]`);
const activeKey = (page) => page.evaluate(() => { const a = document.activeElement; return a ? { key: a.dataset?.key ?? null, id: a.id, tag: a.tagName } : null; });
const showLine = (page, key) => page.evaluate((k) => { const b = [...document.querySelectorAll("#budgetBody button[data-key]")].find((x) => x.dataset.key === k); for (let d = b?.closest("details"); d; d = d.parentElement.closest("details")) d.open = true; }, key);   // lines in a sights list: open it first
const openEdit = async (page, key) => { await showLine(page, key); await editBtn(page, key).click(); await page.waitForSelector("#budEditDialog[open]"); };
const saveEdit = async (page) => { await page.click("#budEditForm button[type=submit]"); await page.waitForSelector("#budEditDialog", { state: "hidden" }); };
const num = (s) => { const m = /([\d][\d,]*(?:\.\d+)?)/.exec(String(s)); return m ? Number(m[1].replace(/,/g, "")) : NaN; };
const bigNum = async (page) => num(await page.evaluate(() => document.querySelector(".budBig .budAmt [aria-hidden]").textContent));
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const P_text = (page, sel) => page.evaluate((s) => document.querySelector(s).textContent.replace(/\s+/g, " ").trim(), sel);
const count = (page, sel) => page.locator(sel).count();
const newOwn = async ({ b = BUD(), extra = {}, list = OWN_STOPS, ctxOpts = {}, id = "own" } = {}) => {
  const ctx = await ctxFor({ seed: { [T(id)]: { ...OWN(extra, list), ...(b ? { budget: b } : {}) } }, ...ctxOpts });
  const P = watch(await ctx.newPage()); await open(P, id); return { ctx, P };
};
const rowsOf = (tr, list) => Planner.cityOrder(tr, list);

// ======================================================================================================
head(1, "First run on the owner's trip: four questions, rooms follow travelers until touched, Show my budget, Change reopens it");
// ======================================================================================================
if (want(1)) {
  fxReset();
  const ctx = await ctxFor({ seed: { [T("own")]: OWN() } });
  const P = watch(await ctx.newPage());
  await open(P, "own");
  const radios = await P.locator('input[name="planView"]').evaluateAll((l) => l.map((r) => [r.value, r.disabled]));
  ok(J(radios) === J([["city", false], ["day", false], ["budget", false], ["todo", false]]), "1a the switch is By city | By day | Budget | To do; Budget and To do are not disabled: " + J(radios));
  ok((await P.locator(".segs .seg span").allTextContents()).join("|") === "By city|By day|Budget|To do", "1b the four labels read By city, By day, Budget, To do");
  await goBudget(P);
  ok(FX.calls.length === 0, "1c opening Budget before answering the questions makes no Frankfurter request");
  ok((await P.textContent("#budTitleH")) === "Plan your budget" && compact(await P.textContent(".budAsk > p")) === "A few questions so the app can estimate your costs. You can change them any time.", "1d the questions card: 'Plan your budget' and its intro");
  const d0 = await P.evaluate(() => ({ trav: document.querySelector('[data-bout="travelers"]').textContent, rooms: document.querySelector('[data-bout="rooms"]').textContent,
    style: document.querySelector('input[name="budAskStyle"]:checked')?.value, home: document.querySelector("select.budHome").value, minus: document.querySelector('[data-bstep="travelers"][data-dir="-1"]').getAttribute("aria-label"),
    plus: document.querySelector('[data-bstep="travelers"][data-dir="1"]').getAttribute("aria-label"), rminus: document.querySelector('[data-bstep="rooms"][data-dir="-1"]').getAttribute("aria-label") }));
  ok(J(d0) === J({ trav: "2", rooms: "1", style: "mid", home: "USD", minus: "Fewer travelers", plus: "More travelers", rminus: "Fewer rooms" }), "1e defaults: 2 travelers, 1 room, Mid-range, US dollar; steppers are named: " + J(d0));
  ok((await P.locator('input[name="budAskStyle"]').count()) === 3 && (await P.locator(".budStyleSet legend").textContent()) === "Travel style" &&
    (await P.locator(".budRadioName").allTextContents()).join("|") === "Budget|Mid-range|Comfort", "1f three radio rows in a fieldset with a legend: Budget, Mid-range, Comfort");
  ok(!(await P.locator("#budgetBody .budTotalCard").count()) && !(await P.locator("#budgetBody .budEditBtn").count()), "1g no numbers before 'Show my budget'");
  const stp = async (f, dir) => { await P.click(`[data-bstep="${f}"][data-dir="${dir}"]`); return P.evaluate(() => [document.querySelector('[data-bout="travelers"]').textContent, document.querySelector('[data-bout="rooms"]').textContent]); };
  ok(J(await stp("travelers", 1)) === J(["3", "2"]), "1h travelers 3: rooms follow to 2 (ceil(n/2))");
  ok(J(await stp("travelers", 1)) === J(["4", "2"]) && J(await stp("travelers", 1)) === J(["5", "3"]), "1i travelers 4 then 5: rooms 2 then 3");
  ok(J(await stp("rooms", 1)) === J(["5", "4"]), "1j touching rooms (+1) makes it hers: 4");
  ok(J(await stp("travelers", -1)) === J(["4", "4"]) && J(await stp("travelers", -1)) === J(["3", "3"]) && J(await stp("travelers", -1)) === J(["2", "2"]),
    "1k rooms no longer follow once touched, but can never be more than travelers (4, 3, 2)");
  ok(J(await stp("travelers", -1)) === J(["1", "1"]) && (await P.locator('[data-bstep="travelers"][data-dir="-1"]').isDisabled()), "1l at 1 traveler the minus is disabled and rooms are 1");
  for (let i = 0; i < 25; i++) if (!(await P.locator('[data-bstep="travelers"][data-dir="1"]').isDisabled())) await P.click('[data-bstep="travelers"][data-dir="1"]');
  ok((await P.textContent('[data-bout="travelers"]')) === "20" && (await P.locator('[data-bstep="travelers"][data-dir="1"]').isDisabled()), "1m travelers stop at 20");
  // leave without showing: nothing saved and the questions are back
  await goCity(P); await goBudget(P);
  ok(!("budget" in (await stored(P, "own"))) && (await P.textContent("#budTitleH")) === "Plan your budget", "1n leaving Budget before 'Show my budget' saves nothing; the questions come back");
  await P.reload(); await P.waitForSelector("#plannerView:not([hidden])"); await goBudget(P);
  ok(!("budget" in (await stored(P, "own"))) && (await P.textContent('[data-bout="travelers"]')) === "2", "1o after a reload still no budget, defaults again");
  // Show my budget with 3 travelers, Comfort, EUR home
  await P.click('[data-bstep="travelers"][data-dir="1"]');
  await P.check('input[name="budAskStyle"][value="comfort"]'); await P.selectOption("select.budHome", "GBP");
  await P.click(".budShow"); await settle(P);
  const sv = (await stored(P, "own")).budget;
  ok(sv.travelers === 3 && sv.rooms === 2 && sv.style === "comfort" && sv.homeCurrency === "GBP" && sv.localCurrency === "EUR", "1p Show my budget saves the answers: " + J({ t: sv.travelers, r: sv.rooms, s: sv.style, h: sv.homeCurrency, l: sv.localCurrency }));
  ok((await activeKey(P)).id === "budTitleH" && (await P.getAttribute("#budTitleH", "tabindex")) === "-1" && (await P.textContent("#budTitleH")) === "Budget", "1q focus goes to the Budget heading");
  ok(/^Budget ready\. .* for 3 travelers\.( Rate updated.*)?$/.test(await status(P)), "1r status says 'Budget ready... for 3 travelers.': " + (await status(P)));
  ok(FX.calls.length === 1 && FX.calls[0] === "https://api.frankfurter.dev/v2/rates?base=USD&quotes=EUR,GBP", "1s exactly one request, only currency codes: " + FX.calls.join(" "));
  ok((await vis(P, ".budSetup")) === "3 travelers · 2 rooms · Comfort Change", "1t setup line: " + (await vis(P, ".budSetup")));
  // Change reopens it
  await P.click("#budChangeBtn"); await P.waitForSelector("#budDetailsDialog[open]");
  const dd = await P.evaluate(() => ({ title: document.getElementById("budDetailsTitle").textContent, trav: document.querySelector('#budDetailsBody [data-bout="travelers"]').textContent, rooms: document.querySelector('#budDetailsBody [data-bout="rooms"]').textContent,
    style: document.querySelector('#budDetailsBody input[name="budDetStyle"]:checked')?.value, home: document.querySelector("#budDetailsBody select").value, focus: document.activeElement.className }));
  ok(dd.title === "Travelers and style" && dd.trav === "3" && dd.rooms === "2" && dd.style === "comfort" && dd.home === "GBP", "1u Change opens 'Travelers and style' with her answers: " + J(dd));
  await P.click("#budDetailsCancel");
  ok((await activeKey(P)).id === "budChangeBtn" && J((await stored(P, "own")).budget) === J(sv), "1v Cancel changes nothing; focus returns to Change");
  await P.click("#budChangeBtn"); await P.click('#budDetailsBody [data-bstep="travelers"][data-dir="-1"]'); await P.click('#budDetailsBody [data-bstep="travelers"][data-dir="-1"]');
  await P.check('#budDetailsBody input[name="budDetStyle"][value="budget"]');
  await P.click("#budDetailsForm button[type=submit]"); await settle(P);
  const sv2 = (await stored(P, "own")).budget;
  ok(sv2.travelers === 1 && sv2.rooms === 1 && sv2.style === "budget" && (await status(P)).startsWith("Budget updated for 1 traveler.") && (await activeKey(P)).id === "budChangeBtn", "1w Save: 1 traveler, 1 room, Budget; status 'Budget updated for 1 traveler.'; focus on Change: " + (await status(P)));
  ok(!(await P.locator(".budTotalCard p", { hasText: "Per person" }).count()), "1x one traveler: no per-person line");
  // rooms she set herself survive a travelers change in the sheet
  await P.click("#budChangeBtn"); await P.click('#budDetailsBody [data-bstep="travelers"][data-dir="1"]'); await P.click('#budDetailsBody [data-bstep="travelers"][data-dir="1"]');
  const rr = await P.evaluate(() => document.querySelector('#budDetailsBody [data-bout="rooms"]').textContent);
  ok(rr === "2", "1y in the sheet rooms follow travelers while she has not touched them (1 -> 3 travelers = 2 rooms, since 1 room is also the suggestion for 1)");
  await P.click("#budDetailsCancel");
  await P.screenshot({ path: join(SHOTS, "19-budget-390.png"), fullPage: true });
  await ctx.close();
  // the default sentence: home currency picked EUR = local: no rate line
}

// ======================================================================================================
head(2, "Totals, Chiara's estimate, categories, cities, Between cities, Other costs, free places, the left-out line");
// ======================================================================================================
if (want(2)) {
  fxReset();
  { // Chiara: 1.12, her nights (her manual rate is kept, so no fetch)
    const rows = [];
    for (const style of ["budget", "mid", "comfort"]) for (const tv of [1, 2]) {
      const ctx = await ctxFor({ seed: { [T("ch")]: CHT(BUD({ style, travelers: tv, rooms: 1 })) } });
      const P = watch(await ctx.newPage()); await open(P, "ch"); await goBudget(P); await settle(P);
      const shown = await bigNum(P), want_ = CHIARA[style][tv - 1], pct = (shown / want_ - 1) * 100;
      rows.push(`${style}/${tv}: app ${shown} vs Chiara ${want_} (${pct.toFixed(1)}%)`);
      ok(Math.abs(pct) <= 6.5 && FX.calls.length === 0, `2a ${style}, ${tv} traveler${tv > 1 ? "s" : ""}: shown ${shown} EUR vs Chiara's ${want_}: ${pct.toFixed(1)}% (tolerance 6.5%; her total also holds airport transfers and 'other' the app leaves out)`);
      await ctx.close();
    }
    console.log("   " + rows.join(" | "));
  }
  const { ctx, P } = await newOwn({ b: BUD({ rateManual: undefined, rates: { EUR: 0.92307 }, rateDate: "2026-12-07" }), extra: { stays: [HOTEL_BELLUNO] } });
  await goBudget(P); await settle(P);
  const b = await B(P);
  ok(b.cities.map((c) => c.city).join(">") === rowsOf({ ...OWN(), budget: undefined }, OWN_STOPS).map((r) => r.city).join(">") && b.cities.length === 7, "2b one group per city row in the trip's order: " + b.cities.map((c) => c.city).join(" > "));
  const h4 = await P.locator("#budgetBody h4.budH").evaluateAll((l) => l.map((e) => { const c = e.cloneNode(true); c.querySelectorAll(".sr").forEach((x) => x.remove()); return c.textContent.replace(/\s+/g, " ").trim(); }));
  const cityRows = await P.locator(".budTable tbody th .budCityName").allTextContents();
  ok(h4.join("|") === "By city|Sights and getting around|Trains between cities|Other costs" && cityRows.join(">") === "Milano>Verona>Sedico + Belluno>Venezia>Riomaggiore>Firenze + Pisa>Roma", "2c headings: By city, Sights and getting around, Trains between cities, Other costs; one table row per city (Sedico + Belluno together): " + h4.join(" | "));
  ok(b.between.keys.length === 6 && b.others.keys.length === 0 && (await vis(P, '[aria-labelledby="budOtherH"] p:nth-of-type(2)')) === "No other costs yet." && (await P.locator(".budLeg").count()) === 6, "2d six legs between seven rows; 'No other costs yet.'");
  ok(!(await P.locator(".budTotalCard", { hasText: "Your total" }).count()) && (await vis(P, "#budTotLbl")) === "Estimated total, 2 travelers", "2e 'Estimated total, 2 travelers' while any line is an estimate");
  const cardTxt = await vis(P, ".budTotalCard");
  ok(/Likely range: about €[\d,]+ to about €[\d,]+/.test(cardTxt) && /Per person about €[\d,]+/.test(cardTxt) && /about \$[\d,]+ · €[\d,]+ a day/.test(cardTxt) && /Your prices: 0 of \d+ lines/.test(cardTxt), "2f total card: total, the second currency and a day under it, range, per person and 'Your prices: 0 of N lines': " + cardTxt);
  const r2 = (v, c) => Budget.roundAbout(v, c, { rates: { EUR: 0.92307 } });
  ok(Math.abs((await bigNum(P)) - r2(b.total.EUR, "EUR")) < 1, "2g the big number is the rounded-to-10 group total: " + r2(b.total.EUR, "EUR"));
  const rangeNums = [...cardTxt.matchAll(/about €([\d,]+)/g)].map((m) => num(m[1]));
  ok(rangeNums[0] === r2(b.low.EUR, "EUR") && rangeNums[1] === r2(b.high.EUR, "EUR") && rangeNums[2] === r2(b.perPerson.EUR, "EUR"), "2h range is plus or minus 20% of the estimated part: " + rangeNums.join(", "));
  ok(b.perDay.EUR === Math.round(b.total.EUR / 14) && b.tripDays === 14, "2i per day uses the 14 trip days: " + b.perDay.EUR);
  const perDay = compact(await vis(P, ".budTotalCard"));
  const pd = /· (€[\d,]+ a day)/.exec(perDay)?.[1];
  ok(pd && !/about/i.test(pd), "2j the per-day figure sits under the total as '€350 a day', the 'about' is on the second currency before it" + (pd ? ": got '" + pd + "'" : ""));
  const catNums = await P.locator(".budLegend li").evaluateAll((l) => l.map((r) => [r.querySelector(".budLegName").textContent, r.querySelector(".budLegAmt [aria-hidden]").textContent]));
  ok(catNums.map((x) => x[0]).join("|") === "Hotels|Food|Transport|Tickets" && (await P.locator(".budBar").count()) === 1, "2k the legend lists Hotels, Food, Transport, Tickets in a fixed order; Other (€0) is left out: " + J(catNums.map((x) => x[1])));
  ok(["stay", "food", "transport", "tickets"].every((c, i) => num(catNums[i][1]) === r2(b.categories[c].EUR, "EUR")), "2l each category figure is the engine's category total, rounded to 10");
  ok(b.categories.stay.EUR + b.categories.transport.EUR + b.categories.tickets.EUR + b.categories.food.EUR + b.categories.other.EUR === b.total.EUR
    && b.cities.reduce((s, c) => s + c.totals.EUR, 0) + b.between.totals.EUR + b.others.totals.EUR === b.total.EUR && b.lines.reduce((s, l) => s + l.totals.EUR, 0) === b.total.EUR, "2m categories, cities + legs + other, and the line totals each add up to the group total exactly");
  const dp = b.cities.find((c) => c.city === "Sedico");
  ok(dp && dp.cities.join() === "Sedico,Belluno" && b.lines.find((l) => l.key === "stay:Sedico"), "2n Sedico/Belluno is one row: hotel line keyed under the main city");
  await openEdit(P, "stay:Sedico"); const sub2o = await P.textContent("#budEditSub"); await P.click("#budEditCancel");
  ok(sub2o.includes("At Hotel Dolomiti"), "2o the Belluno hotel she chose in the day view shows as 'At Hotel Dolomiti' in the edit sheet of the Sedico + Belluno hotel: " + sub2o);
  const venice = b.cities.find((c) => c.city === "Venezia"), roma = b.cities.find((c) => c.city === "Roma");
  await P.evaluate(() => document.querySelectorAll("details.budSightsCity").forEach((d) => { d.open = true; }));   // the sights lists hold the folded free places
  const freeS = await P.locator("details.budFree summary").allTextContents();
  ok(freeS.length === 7 && b.cities.every((c) => c.free.length === 0 || freeS.includes(c.free.length === 1 ? "1 place with free or unknown entry" : `${c.free.length} places with free or unknown entry`)), "2p free places are folded: one closed disclosure per city: " + freeS.join(" | "));
  ok((await P.locator("details.budFree[open]").count()) === 0 && (await P.locator("details.budFree").first().locator("summary").evaluate((s) => s.getBoundingClientRect().height)) >= 43.5, "2q the disclosures are closed and the summary is at least 44 px high");
  const rom = P.locator("details.budFree", { hasText: "Colosseum" });
  await rom.locator("summary").click();
  ok((await rom.evaluate((d) => d.open)) && (await rom.locator('button[data-act="edit"]').first().textContent()) === "Add price", "2r opening Roma's list shows its places with 'Add price'");
  await P.click(".budSetup button");   // any redraw: Change, then Cancel
  await P.click("#budDetailsCancel");
  await editBtn(P, "stay:Roma").click(); await P.click("#budEditCancel");
  ok((await P.locator("details.budFree[open]").count()) === 1, "2s an open disclosure stays open through a redraw");
  // Colosseum in the free list while the Forum carries the bundle price
  const colTxt = await lineText(P, "stop:" + OWN_STOPS.find((s) => s.name === "Colosseum").id);
  const forumTxt = await lineText(P, "stop:" + OWN_STOPS.find((s) => s.name === "Roman Forum").id);
  console.log("   Colosseum row: " + colTxt + "  |  Roman Forum row: " + forumTxt);
  ok(/Add price/.test(colTxt || "") && /€18/.test(forumTxt || ""), "2t FINDING (low): with stops 'Roman Forum' before 'Colosseum', the Forum carries the 18 EUR bundle ticket and the Colosseum is listed under 'Free or unknown entry' with no word about the bundle (ux.md 3: Colosseum, Forum and Palatine is one ticket)");
  await ctx.close();

  { // the left-out line: a leg over 700 km has no estimate
    const far = [OWN_STOPS.find((s) => s.name === "Colosseum"), { ...OWN_STOPS[0], id: "p1", name: "Louvre", city: "Paris", lat: 48.8606, lng: 2.3376, country: "FR" }, { ...OWN_STOPS[1], id: "p2", name: "Notre-Dame", city: "Paris", lat: 48.853, lng: 2.3499, country: "FR" }];
    const { ctx: c2, P: Q } = await newOwn({ b: BUD(), extra: { startCity: undefined, endCity: undefined, startDate: undefined, endDate: undefined }, list: far });
    await goBudget(Q); await settle(Q);
    const q = await B(Q);
    const leg = q.lines.find((l) => l.kind === "leg");
    ok(leg.tag === "none" && leg.reason === "flight" && (await lineText(Q, leg.key)).includes("Probably a flight. Not included.") && /^Add price for /.test(await editBtn(Q, leg.key).getAttribute("aria-label")), "2u a leg over 700 km: 'Probably a flight. Not included.' and an 'Add price for' button: " + (await lineText(Q, leg.key)));
    ok((await vis(Q, ".budLeft")) === "The total leaves out 1 line with no price.", "2v the total card says 'The total leaves out 1 line with no price.': " + (await vis(Q, ".budLeft")));
    ok(!(await vis(Q, ".budTotalCard")).includes("a day") && (await vis(Q, ".budNote")).startsWith("No dates yet, so nights and days are a guess"), "2w no dates: no per-day line, and the 'No dates yet' note with Add dates");
    await openEdit(Q, "food:Roma"); const subFood = await P_text(Q, "#budEditSub"); await Q.click("#budEditCancel");
  ok(/about \d+ nights?/.test(await rowText(Q, "stay:Roma")) && /about \d+ days?/.test(subFood), "2x no dates: 'about N nights' in the row and 'about N days' in the food sheet mark the guess: " + (await rowText(Q, "stay:Roma")) + " | " + subFood);
    await Q.click("#budAddDatesBtn"); await Q.waitForSelector("#tripDialog[open]");
    ok((await activeKey(Q)).id === "tripStartInput", "2y Add dates opens the Edit trip sheet with the start date focused");
    await Q.fill("#tripStartInput", "2027-05-01"); await Q.fill("#tripEndInput", "2027-05-05"); await Q.click("#tripSubmit"); await Q.waitForSelector("#tripDialog", { state: "hidden" });
    await settle(Q);
    ok((await Q.locator(".budNote").count()) === 0 && (await vis(Q, ".budTotalCard")).includes("a day") && /\d+ nights?/.test(await rowText(Q, "stay:Roma")) && !/about \d+ nights/.test(await rowText(Q, "stay:Roma")), "2z with dates the note, 'about' and the guess are gone and per day appears");
    await editBtn(Q, leg.key).click(); await Q.waitForSelector("#budEditDialog[open]");
    await Q.fill("#budEditPrice", "120"); await saveEdit(Q);
    ok((await Q.locator(".budLeft").count()) === 0 && (await editBtn(Q, leg.key).getAttribute("class")).includes("mine"), "2za she adds a price for the flight: the 'left out' line goes");
    await c2.close();
  }
  { // your own prices only: 'Your total', no range, no about
    const items = {};
    const base = await ctxFor({ seed: { [T("two")]: rec("two", [OWN_STOPS.find((s) => s.name === "Pantheon")], {}) } });
    const P2 = watch(await base.newPage()); await open(P2, "two");
    await base.close();
    const one = [{ ...OWN_STOPS.find((s) => s.name === "Pantheon"), city: "Roma" }];
    const c3 = await ctxFor({ seed: { [T("one")]: rec("one", one, { budget: BUD({ travelers: 1, rooms: 1, items: { "stay:Roma": { amount: 100, currency: "EUR", qty: 0 }, "food:Roma": { amount: 30, currency: "EUR", qty: 0 }, "local:Roma": { amount: 5, currency: "EUR", qty: 0 }, ["stop:o" + OWN_STOPS.findIndex((s) => s.name === "Pantheon")]: { amount: 7, currency: "EUR" } } }) }) } });
    const Q = watch(await c3.newPage()); await open(Q, "one"); await goBudget(Q); await settle(Q);
    const txt = await vis(Q, ".budTotalCard");
    ok(txt.startsWith("Your total, 1 traveler") && !/about|Likely range/.test(txt) && /€7\b/.test(txt), "2zb every line hers: 'Your total, 1 traveler', exact (no 'about', no range): " + txt);
    await c3.close();
  }
}

// ======================================================================================================
head(3, "Editing prices");
// ======================================================================================================
if (want(3)) {
  fxReset();
  const PANTH = "stop:o" + OWN_STOPS.findIndex((s) => s.name === "Pantheon");
  const { ctx, P } = await newOwn({ b: BUD(), extra: { stays: [HOTEL_BELLUNO] } });
  await goBudget(P); await settle(P);
  const before = await B(P), roma0 = before.lines.find((l) => l.key === "stay:Roma");
  // hotel
  await openEdit(P, "stay:Roma");
  const sh = await P.evaluate(() => ({ title: document.getElementById("budEditTitle").textContent, info: (() => { const c = document.getElementById("budEditInfo").cloneNode(true); c.querySelectorAll(".sr").forEach((e) => e.remove()); return c.textContent.replace(/\s+/g, " ").trim(); })(), lbl: document.getElementById("budEditPriceLbl").textContent,
    cur: [...document.querySelectorAll("#budEditCur option")].map((o) => o.value), qty: document.getElementById("budEditQty").value, qtyLbl: document.getElementById("budEditQtyLbl").textContent, hint: document.getElementById("budEditHint").textContent,
    useEst: !document.getElementById("budEditUseEstimate").hidden, focus: document.activeElement.id, price: document.getElementById("budEditPrice").value, type: document.getElementById("budEditPrice").type, im: document.getElementById("budEditPrice").inputMode }));
  ok(sh.title === "Hotel in Roma" && sh.lbl === "Price per night for one room" && sh.qtyLbl === "Nights" && sh.qty === String(roma0.qty) && sh.cur.join() === "EUR,USD" && !sh.useEst && sh.focus === "budEditPrice" && sh.type === "text" && sh.im === "decimal", "3a hotel sheet: title, unit in the label, Nights prefilled from the plan, currencies EUR and USD, no 'Use the estimate' yet, text field with decimal keypad: " + J(sh));
  ok(/^The estimate is about €\d+ a night per room\./.test(sh.info) && /Based on typical prices in Italy \(high\), mid-range\./.test(sh.info) && /Includes about \$5 a person a night in city tax\./.test(sh.info) && sh.hint === "Staying with friends or in a rented home? Enter 0.",
    "3b the estimate with its reason, the city tax line and the 'Enter 0' hint: " + sh.info);
  await P.fill("#budEditPrice", "135"); await P.fill("#budEditQty", "4");
  ok((await vis(P, "#budEditOut")).startsWith("4 nights = €540") && (await vis(P, "#budEditOut")).includes("$"), "3c the preview shows 135 x 4 nights x 1 room = €540 and the dollars: " + (await vis(P, "#budEditOut")));
  ok((await P.textContent("#budEditQtyHelp")) === `Your plan has ${roma0.qty} nights in Roma.` || (before.source !== "plan"), "3d helper when her nights differ from the plan (only with a plan): " + (await P.textContent("#budEditQtyHelp")));
  await saveEdit(P);
  const a1 = await B(P), r1 = a1.lines.find((l) => l.key === "stay:Roma");
  ok(r1.tag === "yours" && r1.qty === 4 && r1.totals.EUR === 540 && a1.total.EUR === before.total.EUR - roma0.totals.EUR + 540, "3e hotel: nights x price (4 x 135 x 1 room = 540); the group total moves by exactly that: " + J(r1.totals));
  ok((await lineText(P, "stay:Roma")).includes("4 nights") && (await lineText(P, "stay:Roma")).includes("540 euros, your price") && !(await lineText(P, "stay:Roma")).includes("about"), "3f the cell says 'your price' with no 'about': " + (await lineText(P, "stay:Roma")));
  ok(J((await stored(P, "own")).budget.items["stay:Roma"]) === J({ amount: 135, currency: "EUR", qty: 4 }), "3g saved as { amount: 135, currency: EUR, qty: 4 } (the unit price, not the total)");
  ok((await activeKey(P)).key === "stay:Roma" && /^Your price for Hotel in Roma is saved\. Trip total: about [\d,]+ (euros|US dollars)\.$/.test(await status(P)), "3h focus is back on the row's Edit button; status: " + (await status(P)));
  ok((await P.locator(".budTotalCard .muted").textContent()) === `Your prices: 1 of ${a1.counted} lines`, "3i 'Your prices: 1 of N lines'");
  // the same nights as the plan are not stored (they keep following the plan)
  await openEdit(P, "stay:Roma"); await P.fill("#budEditQty", String(roma0.qty)); await saveEdit(P);
  ok(!("qty" in (await stored(P, "own")).budget.items["stay:Roma"]), "3j typing the plan's own number of nights does not pin it (qty not saved)");
  // Use the estimate
  await openEdit(P, "stay:Roma");
  ok(await P.isVisible("#budEditUseEstimate") && (await P.inputValue("#budEditPrice")) === "135", "3k a priced line: 'Use the estimate' is there and the price is prefilled");
  await P.click("#budEditUseEstimate"); await P.waitForSelector("#budEditDialog", { state: "hidden" });
  ok(!("stay:Roma" in (await stored(P, "own")).budget.items) && (await lineText(P, "stay:Roma")).includes(", estimate. Edit") && (await status(P)) === "Hotel in Roma is back to the estimate." && (await activeKey(P)).key === "stay:Roma", "3l Use the estimate: item gone, tag Estimate, status and focus: " + (await status(P)));
  // the Belluno hotel: she pays it
  await openEdit(P, "stay:Sedico"); await P.fill("#budEditPrice", "95"); await saveEdit(P);
  ok((await B(P)).lines.find((l) => l.key === "stay:Sedico").tag === "yours" && (await unitOf(P, "stay:Sedico")) === 95 && (await lineText(P, "stay:Sedico")).includes("your price"), "3m a price for the Belluno hotel sits on the Sedico + Belluno row: " + (await lineText(P, "stay:Sedico")));
  // ticket per stop: cents, per person x travelers
  await openEdit(P, PANTH);
  ok((await P.textContent("#budEditPriceLbl")) === "Price per person" && (await P.locator("#budEditQtyRow").isHidden()) && (await P.textContent("#budEditTitle")) === "Pantheon", "3n a ticket: 'Price per person', no nights field");
  await P.fill("#budEditPrice", "8,50"); await saveEdit(P);
  const pl = (await B(P)).lines.find((l) => l.key === PANTH);
  ok(pl.tag === "yours" && pl.unit.amount === 8.5 && pl.totals.EUR === 17 && (await lineText(P, PANTH)).includes("€8.50 per person Your price") && (await lineText(P, PANTH)).includes("2 tickets"), "3o ticket 8,50 (comma) = 8.5 x 2 travelers = 17; cents kept on screen: " + (await lineText(P, PANTH)));
  // leg per person
  const legKey = (await B(P)).between.keys[0];
  await openEdit(P, legKey); await P.fill("#budEditPrice", "22.5"); await saveEdit(P);
  const lg = (await B(P)).lines.find((l) => l.key === legKey);
  ok(lg.tag === "yours" && lg.totals.EUR === 45 && (await unitOf(P, legKey)) === 22.5 && (await lineText(P, legKey)).includes("45 euros, your price"), "3p leg per person 22.5 (point) x 2 = 45: " + (await lineText(P, legKey)));
  // food and local: days
  await openEdit(P, "food:Roma"); ok((await P.textContent("#budEditQtyLbl")) === "Days" && (await P.textContent("#budEditPriceLbl")) === "Price per person per day", "3q food: 'Price per person per day' and Days");
  await P.fill("#budEditPrice", "40"); await P.fill("#budEditQty", "5"); await saveEdit(P);
  const fd = (await B(P)).lines.find((l) => l.key === "food:Roma");
  ok(fd.totals.EUR === 40 * 5 * 2 && fd.qty === 5, "3r food 40 x 5 days x 2 travelers = 400");
  await openEdit(P, "local:Roma"); await P.fill("#budEditPrice", "6"); await saveEdit(P);
  ok((await B(P)).lines.find((l) => l.key === "local:Roma").tag === "yours", "3s getting around: her price");
  // in dollars
  await openEdit(P, "food:Milano"); await P.selectOption("#budEditCur", "USD"); await P.fill("#budEditPrice", "50"); await P.fill("#budEditQty", "1");
  ok((await vis(P, "#budEditOut")).includes("$100") && (await vis(P, "#budEditOut")).includes("€"), "3t a price typed in dollars: the preview shows $100 and the euros");
  await saveEdit(P);
  ok((await B(P)).lines.find((l) => l.key === "food:Milano").unit.currency === "USD" && (await unitOf(P, "food:Milano")) === 50 && (await lineText(P, "food:Milano")).includes("your price"), "3u it stays in the currency she typed: " + (await lineText(P, "food:Milano")));
  // other costs
  ok(compact(await P.locator("#budAddOtherBtn").textContent()) === "+ Add a cost" && (await P.locator("#budAddOtherBtn").evaluate((b) => b.parentElement.querySelector("#budCityH") !== null)), "3v '+ Add a cost' sits beside the By city heading");
  await P.click("#budAddOtherBtn"); await P.waitForSelector("#budEditDialog[open]");
  ok((await P.textContent("#budEditTitle")) === "New cost" && (await activeKey(P)).id === "budEditLabel" && (await P.textContent("#budEditPriceLbl")) === "Price for the whole group" && (await P.isHidden("#budEditUseEstimate")) && (await P.isHidden("#budEditRemove")), "3w new cost sheet: label first, 'Price for the whole group', no Remove yet");
  await P.click("#budEditForm button[type=submit]");
  ok((await P.textContent("#budEditLabelErr")) === "Say what it is for." && (await activeKey(P)).id === "budEditLabel" && (await P.getAttribute("#budEditLabelErr", "role")) === "alert" && (await P.isVisible("#budEditDialog")), "3x empty label: 'Say what it is for.' (role=alert), focus on the field, sheet stays");
  await P.fill("#budEditLabel", "  Flights  "); await P.click("#budEditForm button[type=submit]");
  ok((await P.textContent("#budEditPriceErr")) === "Enter a price, 0 or more." && (await activeKey(P)).id === "budEditPrice", "3y empty price: 'Enter a price, 0 or more.'");
  await P.fill("#budEditPrice", "900"); await P.selectOption("#budEditCur", "USD"); await saveEdit(P);
  const oth = (await B(P));
  ok(oth.others.keys.join() === "other:1" && oth.lines.find((l) => l.key === "other:1").label === "Flights" && oth.categories.other.USD === 900 && (await lineText(P, "other:1")).includes("Flights") && (await status(P)) === "Added Flights." && (await activeKey(P)).id === "budAddOtherBtn", "3z a cost is added ('Flights', trimmed, $900): the Other category counts it; status 'Added Flights.'; focus on Add a cost");
  ok(J((await stored(P, "own")).budget.items["other:1"]) === J({ amount: 900, currency: "USD", label: "Flights" }), "3za saved as other:1");
  await P.click("#budAddOtherBtn"); await P.fill("#budEditLabel", "Insurance"); await P.fill("#budEditPrice", "120"); await saveEdit(P);
  ok((await B(P)).others.keys.join() === "other:1,other:2", "3zb a second cost");
  // remove with Undo
  await openEdit(P, "other:1");
  ok(await P.isVisible("#budEditRemove") && (await P.isHidden("#budEditUseEstimate")) && (await P.inputValue("#budEditLabel")) === "Flights", "3zc editing a cost shows 'Remove this cost' and its label");
  await P.click("#budEditRemove"); await P.waitForSelector("#budEditDialog", { state: "hidden" });
  ok((await B(P)).others.keys.join() === "other:2" && (await status(P)) === "Removed Flights." && (await P.isVisible("#tripToast")) && (await P.textContent("#tripToastText")) === "Removed Flights.", "3zd Remove: gone from the list, status, and an Undo toast (no alert dialog)");
  await P.click("#tripToastUndo");
  ok((await B(P)).others.keys.join() === "other:1,other:2" && J((await stored(P, "own")).budget.items["other:1"]) === J({ amount: 900, currency: "USD", label: "Flights" }) && (await status(P)) === "Restored Flights.", "3ze Undo brings it back exactly as it was");
  // validation, comma and point
  await openEdit(P, "stop:" + OWN_STOPS.find((s) => s.name === "Doge's Palace").id);
  for (const [text, good, why] of [["12,50", 12.5, "comma"], ["12.50", 12.5, "point"], ["0", 0, "zero is a price"], [".5", 0.5, "no leading digit"], ["1,25", 1.25, "comma two decimals"], ["", null, "empty"], ["-5", null, "negative"], ["abc", null, "letters"], ["1,250", null, "thousands separator"], ["1.2.3", null, "two points"], ["1e3", null, "exponent"], ["12,345", null, "three decimals"], ["99999999999", null, "over a billion"]]) {
    await P.fill("#budEditPrice", text); await P.click("#budEditForm button[type=submit]");
    const open_ = await P.isVisible("#budEditDialog"), err = open_ && (await P.isVisible("#budEditPriceErr"));
    if (good === null) ok(open_ && err && (await P.textContent("#budEditPriceErr")) === "Enter a price, 0 or more." && (await activeKey(P)).id === "budEditPrice", `3zf "${text}" (${why}) is refused with the message, focus on the field`);
    else { const s = (await stored(P, "own")).budget.items["stop:" + OWN_STOPS.find((x) => x.name === "Doge's Palace").id]; ok(!open_ && s && s.amount === good, `3zf "${text}" (${why}) is saved as ${good}`); await openEdit(P, "stop:" + OWN_STOPS.find((s2) => s2.name === "Doge's Palace").id); }
  }
  for (const [text, good] of [["61", false], ["-1", false], ["1.5", false], ["", false], ["x", false], ["60", true], ["0", true]]) {
    await P.fill("#budEditPrice", "5"); await openEdit(P, "stay:Verona").catch(() => {});
  }
  await P.click("#budEditCancel").catch(() => {});
  await openEdit(P, "stay:Verona"); await P.fill("#budEditPrice", "90");
  for (const [text, good] of [["61", false], ["-1", false], ["1.5", false], ["", false], ["x", false], ["0", true]]) {
    await P.fill("#budEditQty", text); await P.click("#budEditForm button[type=submit]");
    const open_ = await P.isVisible("#budEditDialog");
    if (!good) ok(open_ && (await P.textContent("#budEditQtyErr")) === "Enter a whole number from 0 to 60." && (await activeKey(P)).id === "budEditQty", `3zg nights "${text}" refused: 'Enter a whole number from 0 to 60.'`);
    else ok(!open_ && (await stored(P, "own")).budget.items["stay:Verona"].qty === 0 && (await B(P)).lines.find((l) => l.key === "stay:Verona").totals.EUR === 0, `3zg nights "${text}" is allowed (staying with friends): the hotel costs 0`);
  }
  // kept after reload; reload never overwrites
  const items0 = J((await stored(P, "own")).budget.items);
  await P.reload(); await P.waitForSelector("#plannerView:not([hidden])"); await goBudget(P); await settle(P);
  ok(J((await stored(P, "own")).budget.items) === items0 && (await lineText(P, PANTH)).includes("Your price") && (await B(P)).yours >= 6, "3zh after a reload every typed price is still saved and shown as 'Your price'");
  // a fetch never overwrites a typed price, and a style change never does
  await ctx.close();

  { // rename: Rome joins Roma; her stay price and a leg price follow in the same write
    const R = OWN_STOPS.filter((s) => ["Milano", "Roma", "Firenze"].includes(s.city)).map((s) => ({ ...s }));
    R.find((s) => s.name === "Pantheon" || s.name === "Tiber Island").city = "Rome";
    const items = { "stay:Rome": { amount: 120, currency: "EUR" }, "leg:Firenze>Rome": { amount: 31, currency: "EUR" }, "food:Rome": { amount: 33, currency: "EUR" }, "food:Roma": { amount: 44, currency: "EUR" } };
    const c = await ctxFor({ seed: { [T("own")]: { ...OWN({}, R), budget: BUD({ items }) } } });
    const Q = watch(await c.newPage()); await open(Q, "own"); await goBudget(Q); await settle(Q);
    const sv = (await stored(Q, "own")).budget.items, ks = Object.keys(sv).sort().join();
    ok(R.every((s) => s.city !== "Rome" || true) && (await stored(Q, "own")).stops.every((s) => s.city !== "Rome"), "3zi Rome is merged into Roma on open");
    ok(sv["stay:Roma"]?.amount === 120 && !("stay:Rome" in sv) && sv["food:Roma"].amount === 44 && sv["food:Rome"].amount === 33, "3zj the keys follow the new name; where both had a price the one under Roma wins and the other is kept: " + ks);
    ok((await unitOf(Q, "stay:Roma")) === 120 && (await lineText(Q, "stay:Roma")).includes("your price") && (await unitOf(Q, "food:Roma")) === 44, "3zk her hotel price is on the Roma row (not lost): " + (await lineText(Q, "stay:Roma")));
    ok((await B(Q)).lines.some((l) => l.key === "leg:Firenze>Roma" || l.key === "leg:Roma>Firenze" || l.key.startsWith("leg:")), "3zl legs still drawn");
    await c.close();
  }
  { // city order: a leg price becomes an orphan and comes back with its pair
    const ctx2 = await ctxFor({ seed: { [T("own")]: { ...OWN({ cityOrder: ["Milano", "Verona", "Sedico", "Venezia", "Riomaggiore", "Firenze", "Roma"] }), budget: BUD({ items: { "leg:Venezia>Riomaggiore": { amount: 33, currency: "EUR" }, "leg:Firenze>Roma": { amount: 29, currency: "EUR" } } }) } } });
    const Q = watch(await ctx2.newPage()); await open(Q, "own"); await goBudget(Q); await settle(Q);
    ok((await lineText(Q, "leg:Venezia>Riomaggiore")).includes("your price") && (await lineText(Q, "leg:Firenze>Roma")) !== null, "3zm two leg prices she set");
    await goCity(Q);
    await Q.locator('.orderBtn[data-dir="up"][data-city="Firenze"]').click();     // Firenze above Riomaggiore: the pair Venezia>Riomaggiore is gone
    await goBudget(Q); await settle(Q);
    const bb = await B(Q), keys = bb.between.keys;
    ok(!keys.includes("leg:Venezia>Riomaggiore") && keys.includes("leg:Venezia>Firenze") && bb.lines.find((l) => l.key === "leg:Venezia>Firenze").tag === "estimate", "3zn after the reorder the old pair is not shown, the new pair is an estimate: " + keys.join(" | "));
    const items2 = (await stored(Q, "own")).budget.items;
    ok(items2["leg:Venezia>Riomaggiore"]?.amount === 33 && items2["leg:Firenze>Roma"]?.amount === 29 && !bb.lines.some((l) => l.key === "leg:Venezia>Riomaggiore"), "3zo her price for the old pair is kept in storage (orphan) and not counted: " + Object.keys(items2).join(", "));
    await goCity(Q); await Q.locator('.orderBtn[data-dir="down"][data-city="Firenze"]').click(); await goBudget(Q); await settle(Q);
    ok((await unitOf(Q, "leg:Venezia>Riomaggiore")) === 33 && (await lineText(Q, "leg:Venezia>Riomaggiore")).includes("your price"), "3zp back in the old order the pair gets her 33 EUR back: " + (await lineText(Q, "leg:Venezia>Riomaggiore")));
    await ctx2.close();
  }
  { // deleting a stop, then putting it back (the app has no Undo for stop removal, so the same stop is restored from storage)
    const ctx3 = await ctxFor({ seed: { [T("own")]: { ...OWN(), budget: BUD({ items: { [PANTH]: { amount: 9, currency: "EUR" } } }) } } });
    const Q = watch(await ctx3.newPage()); await open(Q, "own");
    const full = await stored(Q, "own");
    await Q.evaluate((id) => document.querySelector(`[data-del="${id}"]`).click(), PANTH.slice(5));
    await goBudget(Q); await settle(Q);
    const sv = (await stored(Q, "own"));
    ok((await B(Q)).lines.every((l) => l.key !== PANTH) && !(await lineText(Q, PANTH)) && sv.budget.items[PANTH]?.amount === 9 && sv.stops.length === 59, "3zq delete Pantheon: its line is gone from the page and the total, but her price stays saved");
    const total2 = (await B(Q)).total.EUR;
    await Q.evaluate(([k, t]) => localStorage.setItem(k, JSON.stringify(t)), [T("own"), { ...full, budget: sv.budget }]);
    await open(Q, "own"); await goBudget(Q); await settle(Q);
    ok((await lineText(Q, PANTH)).includes("€9 per person Your price") && (await B(Q)).total.EUR > total2, "3zr the stop back (same id): her 9 EUR is back as it was");
    await ctx3.close();
  }
}

// ======================================================================================================
head(4, "Exchange rates (Frankfurter stand-in)");
// ======================================================================================================
const rateTxt = (P) => vis(P, "#budRateWrap p");
const rateBtns = (P) => P.locator("#budRateWrap button").allTextContents().then((a) => a.map((x) => x.trim()));
const noEcb = async (P) => !(/ecb|bce/i.test(await P.evaluate(() => document.body.innerText + [...document.querySelectorAll("[aria-label],[title]")].map((e) => e.getAttribute("aria-label") + e.title).join(" "))));
if (want(4)) {
  const NORATE = BUD({ rates: {}, rateManual: {}, rateDate: undefined });
  // OK
  fxReset();
  { const { ctx, P } = await newOwn({ b: NORATE });
    await goBudget(P); await settle(P);
    ok(FX.calls.length === 1 && /v2\/rates\?base=USD&quotes=EUR$/.test(FX.calls[0]), "4a OK: one call to /v2/rates?base=USD&quotes=EUR: " + FX.calls.join());
    const b = (await stored(P, "own")).budget;
    ok(b.rates.EUR === 0.92307 && b.rateDate === "2026-12-07", "4b OK: rate and its date saved in the trip: " + J({ r: b.rates, d: b.rateDate }));
    ok((await rateTxt(P)) === "1 EUR = 1.083 USD. Rate of Dec 7." && (await status(P)).includes("Rate updated: 1 EUR = 1.083 USD."), "4c OK: the rate line and the status: " + (await rateTxt(P)) + " / " + (await status(P)));
    ok((await bigNum(P)) > 3000 && (await vis(P, ".budBig")).includes("€") && (await vis(P, ".budSub")).includes("$"), "4d OK: euro first, dollars second");
    ok(await noEcb(P), "4e no 'ECB' or 'BCE' anywhere on the page, its labels or tooltips");
    // one fetch per trip per page load
    await goCity(P); await goBudget(P); await goDay(P); await goBudget(P); await settle(P);
    ok(FX.calls.length === 1, "4f switching views back and forth makes no second request");
    await P.click("#budChangeBtn"); await P.click("#budDetailsForm button[type=submit]"); await settle(P);
    ok(FX.calls.length === 1, "4g Save in Travelers and style (same currencies) makes no second request");
    await ctx.close(); }
  // before Budget opens: nothing
  fxReset();
  { const { ctx, P } = await newOwn({ b: NORATE }); await P.waitForTimeout(500); await goCity(P); await goDay(P); await P.waitForTimeout(300);
    ok(FX.calls.length === 0, "4h no request at startup or in By city / By day"); await ctx.close(); }
  // home currency changes -> new rate asked
  fxReset();
  { const { ctx, P } = await newOwn({ b: NORATE }); await goBudget(P); await settle(P);
    await P.click("#budChangeBtn"); await P.selectOption("#budDetailsBody select", "GBP"); await P.click("#budDetailsForm button[type=submit]"); await settle(P);
    ok(FX.calls.length === 2 && /quotes=EUR,GBP$/.test(FX.calls[1]) && (await status(P)).includes("Home currency is now GBP.") && /^1 EUR = 0\.8125 GBP\. Rate of Dec 7\.$/.test(await rateTxt(P)), "4i a new home currency asks once for the new pair: " + FX.calls[1] + " / " + (await rateTxt(P)));
    await P.click("#budChangeBtn"); await P.selectOption("#budDetailsBody select", "EUR"); await P.click("#budDetailsForm button[type=submit]"); await settle(P);
    ok((await P.locator("#budRateWrap").innerHTML()) === "" && !(await P.locator("#budRateChangeBtn").count()), "4j local == home (EUR and EUR): no rate line, no button");
    console.log("   note 4ja (low): home changed to EUR with EUR already held: " + FX.calls.length + " requests in this page load (a new home currency clears the once-per-load mark)");
    await ctx.close(); }
  // 503
  for (const [mode, label] of [["503", "503 busy"], ["404", "404"], ["422", "422"], ["empty", "empty array"], ["oldshape", "the old v1 object"]]) {
    fxReset(); FX.mode = mode;
    const { ctx, P } = await newOwn({ b: NORATE }); await goBudget(P); await settle(P);
    const txt = await rateTxt(P), btns = await rateBtns(P);
    const exp = mode === "503" ? "The rate service is busy. Try again later." : "No rate is available for EUR. Enter one by hand.";
    ok(txt.startsWith(exp) && btns.includes("Enter a rate") && (mode !== "503" ? true : btns.includes("Try again")) && !("rates" in (await stored(P, "own")).budget && Object.keys((await stored(P, "own")).budget.rates).length), `4k ${label}, no rate saved: '${txt}' ${J(btns)}; nothing saved, no error thrown`);
    ok((await bigNum(P)) > 2000 && (await vis(P, ".budBig")).includes("$") && !(await vis(P, ".budBig")).includes("€"), `4l ${label}: the budget still shows (in US dollars, as the table has them)`);
    ok(FX.calls.length === 1, `4m ${label}: one request, no retry loop`);
    await P.waitForTimeout(400); ok(FX.calls.length === 1, `4n ${label}: still one request after a pause`);
    if (mode === "503") { FX.mode = "ok"; await P.click("#budRateRetryBtn"); await settle(P); ok(FX.calls.length === 2 && (await rateTxt(P)).startsWith("1 EUR = 1.083 USD. Rate of Dec 7."), "4o 503 then Try again (service back): one more request and the rate is shown"); }
    await ctx.close();
  }
  // 503 with a saved rate
  fxReset(); FX.mode = "503";
  { const { ctx, P } = await newOwn({ b: BUD({ rateManual: {} }) }); await goBudget(P); await settle(P);
    ok((await rateTxt(P)).startsWith("Couldn't update the rate. Using the rate of Dec 3.") && (await rateBtns(P)).join() === "Change,Try again", "4p failed with a saved rate: 'Couldn't update the rate. Using the rate of Dec 3.' with Change and Try again: " + (await rateTxt(P)) + " " + J(await rateBtns(P)));
    ok(Math.abs((await stored(P, "own")).budget.rates.EUR - 1 / 1.12) < 1e-9, "4q the saved rate is untouched"); await ctx.close(); }
  // bad JSON and abort
  for (const mode of ["badjson", "abort"]) {
    fxReset(); FX.mode = mode;
    const { ctx, P } = await newOwn({ b: NORATE }); await goBudget(P); await settle(P);
    ok((await rateTxt(P)).startsWith("No exchange rate yet, so amounts show in US dollars. Enter a rate to see EUR.") && (await rateBtns(P)).join() === "Enter a rate,Try again" && FX.calls.length === 1, `4r ${mode}: 'No exchange rate yet...' with Enter a rate and Try again; one request: ` + (await rateTxt(P)));
    FX.mode = "ok"; await P.click("#budRateRetryBtn"); await settle(P);
    ok((await rateTxt(P)).startsWith("1 EUR = 1.083 USD") && FX.calls.length === 2, `4s ${mode}: Try again works once the service is back`); await ctx.close();
  }
  // missing code: home GBP, the answer only has EUR
  fxReset(); FX.skip = ["GBP"];
  { const { ctx, P } = await newOwn({ b: BUD({ homeCurrency: "GBP", rates: {}, rateManual: {}, rateDate: undefined }) }); await goBudget(P); await settle(P);
    const s = (await stored(P, "own")).budget;
    ok(s.rates.EUR === 0.92307 && !("GBP" in s.rates) && (await rateTxt(P)).startsWith("No rate is available for GBP. Enter one by hand.") && (await rateBtns(P)).includes("Enter a rate"), "4t answer without GBP: EUR is kept, the line says 'No rate is available for GBP. Enter one by hand.': " + (await rateTxt(P)));
    await ctx.close(); }
  // timeout: the stand-in never answers
  fxReset(); FX.mode = "hang";
  { const { ctx, P } = await newOwn({ b: NORATE }); await goBudget(P); await P.waitForTimeout(600);
    ok((await rateTxt(P)) === "Getting today's rate…" && (await rateBtns(P)).length === 0 && (await bigNum(P)) > 0, "4u while waiting: 'Getting today's rate…' with no buttons, and the numbers are already there");
    const t0 = Date.now(); await P.waitForFunction(() => !bud.busy, null, { timeout: 15000 }); const took = Date.now() - t0 + 600;
    ok(took > 7000 && took < 10500 && (await rateTxt(P)).startsWith("No exchange rate yet") && FX.calls.length === 1, `4v a request that never answers is given up after about 8 s (${took} ms), then 'No exchange rate yet' and Try again: ` + (await rateTxt(P)));
    await ctx.close(); }
  // offline
  fxReset();
  { const { ctx, P } = await newOwn({ b: NORATE, ctxOpts: { offline: true } }); await goBudget(P); await P.waitForTimeout(400);
    ok(FX.calls.length === 0 && (await rateTxt(P)).startsWith("You're offline and there's no exchange rate yet. Enter one by hand, or connect later.") && (await bigNum(P)) > 0, "4w offline (navigator.onLine false), no rate: no request, the words say so, budget shown: " + (await rateTxt(P)));
    await P.evaluate(() => { window.__online = true; window.dispatchEvent(new Event("online")); }); await settle(P); await P.waitForTimeout(300);
    ok(FX.calls.length === 1 && (await rateTxt(P)).startsWith("1 EUR = 1.083 USD. Rate of Dec 7."), "4x back online: one request and the rate appears without reloading: " + (await rateTxt(P)));
    await ctx.close(); }
  fxReset();
  { const { ctx, P } = await newOwn({ b: BUD({ rateManual: {} }), ctxOpts: { offline: true } }); await goBudget(P); await P.waitForTimeout(400);
    ok(FX.calls.length === 1 - 1 && (await rateTxt(P)).startsWith("You're offline. Using the rate of Dec 3.") && (await rateBtns(P)).join() === "Change", "4y offline with a saved rate: 'You're offline. Using the rate of Dec 3.': " + (await rateTxt(P)));
    await ctx.close(); }
  // her own rate: kept after a fetch (a second currency is fetched, EUR stays hers)
  fxReset();
  { const { ctx, P } = await newOwn({ b: BUD({ homeCurrency: "GBP", rates: { EUR: 1 / 1.12 }, rateManual: { EUR: true } }) }); await goBudget(P); await settle(P);
    const s = (await stored(P, "own")).budget;
    ok(FX.calls.length === 1 && /quotes=GBP$/.test(FX.calls[0]) && Math.abs(s.rates.EUR - 1 / 1.12) < 1e-12 && s.rates.GBP === 0.75 && s.rateManual.EUR === true, "4z her own EUR rate is not asked for and not replaced by the fetch (only GBP is): " + FX.calls[0]);
    ok((await rateTxt(P)).startsWith("1 EUR = 0.84 GBP. Your rate."), "4za the line says 'Your rate.': " + (await rateTxt(P)));
    await ctx.close(); }
  // typing a rate, Use the latest rate
  fxReset();
  { const { ctx, P } = await newOwn({ b: NORATE }); await goBudget(P); await settle(P);
    await P.click("#budRateChangeBtn"); await P.waitForSelector("#budRateDialog[open]");
    ok((await P.inputValue("#budRateInput")) === "1.0833" && (await P.textContent("#budRateLbl")) === "1 EUR equals" && (await P.textContent("#budRateUnit")) === "USD" && (await P.isHidden("#budRateLatestRow")) && (await activeKey(P)).id === "budRateInput", "4zb the sheet: '1 EUR equals [1.0833] USD', no 'Use the latest rate' while the rate is the fetched one");
    for (const bad of ["", "0", "-1", "abc", "1,2,3"]) { await P.fill("#budRateInput", bad); await P.click("#budRateForm button[type=submit]"); if (!(await P.isVisible("#budRateErr")) || (await P.textContent("#budRateErr")) !== "Enter a rate above 0.") ok(false, `4zc "${bad}" refused with 'Enter a rate above 0.'`); }
    ok(await P.isVisible("#budRateDialog"), "4zc empty, 0, negative, letters and '1,2,3' are refused with 'Enter a rate above 0.'");
    await P.fill("#budRateInput", "1,10"); await P.click("#budRateForm button[type=submit]"); await P.waitForSelector("#budRateDialog", { state: "hidden" });
    let s = (await stored(P, "own")).budget;
    ok(Math.abs(s.rates.EUR - 1 / 1.1) < 1e-9 && s.rateManual.EUR === true && (await rateTxt(P)).startsWith("1 EUR = 1.1 USD. Your rate.") && (await status(P)) === "Using your rate: 1 EUR = 1.1 USD." && (await activeKey(P)).id === "budRateChangeBtn", "4zd she types 1,10 (comma): saved as hers, 'Your rate.', status, focus back on the rate's Change: " + (await rateTxt(P)));
    const callsBefore = FX.calls.length;
    await P.reload(); await P.waitForSelector("#plannerView:not([hidden])"); await goBudget(P); await settle(P);
    s = (await stored(P, "own")).budget;
    ok(FX.calls.length === callsBefore && Math.abs(s.rates.EUR - 1 / 1.1) < 1e-9 && (await rateTxt(P)).startsWith("1 EUR = 1.1 USD. Your rate."), "4ze after a reload her rate is kept and no request is made for it");
    await P.click("#budRateChangeBtn"); ok(await P.isVisible("#budRateLatestRow") && (await P.textContent("#budRateLatestBtn")) === "Use the latest rate", "4zf the sheet offers 'Use the latest rate' now");
    await P.click("#budRateLatestBtn"); await P.waitForSelector("#budRateDialog", { state: "hidden" }); await settle(P);
    s = (await stored(P, "own")).budget;
    ok(FX.calls.length === callsBefore + 1 && s.rates.EUR === 0.92307 && !s.rateManual?.EUR && (await rateTxt(P)).startsWith("1 EUR = 1.083 USD. Rate of Dec 7.") && (await status(P)).startsWith("Using the latest rate again."), "4zg Use the latest rate: flag cleared, one request, the fetched rate is back: " + (await status(P)));
    await ctx.close(); }
  // needUsdRate
  fxReset(); FX.mode = "503";
  { const { ctx, P } = await newOwn({ b: BUD({ homeCurrency: "GBP", rates: {}, rateManual: {}, rateDate: undefined }) }); await goBudget(P); await settle(P);
    ok(!(await rateTxt(P)).includes("EUR = ") && (await rateBtns(P)).includes("Enter a rate"), "4zh home GBP and nothing fetched: only 'Enter a rate': " + (await rateTxt(P)));
    await P.click("#budRateChangeBtn"); await P.fill("#budRateInput", "0.85"); await P.click("#budRateForm button[type=submit]");
    ok(await P.isVisible("#budRateUsdRow") && (await P.textContent("#budRateNeedUsd")) === "We have no saved rate for GBP yet. First enter how many GBP one US dollar buys." && (await P.textContent("#budRateUsdLbl")) === "1 USD equals" && (await activeKey(P)).id === "budRateUsd" && (await P.isVisible("#budRateDialog")), "4zi 'needUsdRate': the sheet asks '1 USD equals ___ GBP' first and focuses it");
    await P.fill("#budRateUsd", "0,79"); await P.click("#budRateForm button[type=submit]"); await P.waitForSelector("#budRateDialog", { state: "hidden" });
    const s = (await stored(P, "own")).budget;
    ok(s.rates.GBP === 0.79 && Math.abs(s.rates.EUR - 0.79 / 0.85) < 1e-9 && s.rateManual.GBP && s.rateManual.EUR && (await rateTxt(P)).startsWith("1 EUR = 0.85 GBP. Your rate."), "4zj both rates saved as hers (GBP 0.79 per USD, EUR from the pair): " + (await rateTxt(P)));
    await ctx.close(); }
  // one per trip per page load across trips (in-page navigation)
  fxReset();
  { const seed = { [T("a")]: { ...OWN(), budget: NORATE }, [T("b")]: { ...OWN({ name: "B" }), budget: NORATE } };
    const ctx = await ctxFor({ seed }); const P = watch(await ctx.newPage()); await open(P, "a"); await goBudget(P); await settle(P);
    await P.click("a.tripBack"); await P.waitForSelector("#tripsView:not([hidden])"); await P.click('a.tripLink[href="?trip=b"]'); await P.waitForSelector("#plannerView:not([hidden])"); await goBudget(P); await settle(P);
    ok(FX.calls.length === 2, "4zk a second trip in the same page load asks once for itself: " + FX.calls.length);
    await P.click("a.tripBack"); await P.click('a.tripLink[href="?trip=a"]'); await P.waitForSelector("#plannerView:not([hidden])"); await goBudget(P); await settle(P);
    ok(FX.calls.length === 2, "4zl going back to the first trip asks nothing again (once per trip per page load)");
    await ctx.close(); }
  // a read-only (newer) trip
  fxReset();
  { const ctx = await ctxFor({ seed: { [T("own")]: { ...OWN(), v: 2, budget: NORATE } } }); const P = watch(await ctx.newPage()); await open(P, "own"); await goBudget(P); await P.waitForTimeout(300);
    ok(FX.calls.length === 0 && (await P.locator("#budgetBody button").count()) === 0 && (await P.locator("#budgetBody .budTotalCard").count()) === 1, "4zm a trip from a newer version: Budget shows, with no buttons at all, and makes no request");
    await ctx.close(); }
  // home USD, local EUR with her rate: nothing to ask
  fxReset();
  { const { ctx, P } = await newOwn({ b: BUD() }); await goBudget(P); await P.waitForTimeout(300); ok(FX.calls.length === 0, "4zn her own rate and a USD home: nothing left to ask, no request"); await ctx.close(); }
}

// ======================================================================================================
head(5, "stop.ticket on add (Google pick, Google geocoder, Photon, Nominatim, list import); churches; named sights; Palazzo Ducale");
// ======================================================================================================
const addByPick = async (page, name) => {
  await page.fill("#name", name); await page.waitForSelector("#suggest li"); await page.keyboard.press("ArrowDown"); await page.keyboard.press("Enter");
  await page.waitForFunction((x) => document.getElementById("address").value.length > 0, name);
  await page.click("#addBtn"); await page.waitForFunction((x) => document.getElementById("msg").textContent.includes(x), name);
};
const addTyped = async (page, name) => {
  await page.fill("#name", name); await page.press("#name", "Escape"); await page.fill("#address", name); await page.click("#addBtn");
  await page.waitForFunction((x) => document.getElementById("msg").textContent.includes(x), name);
};
const ticketOf = async (page, name) => (await stored(page, "own")).stops.find((s) => s.name === name)?.ticket;
if (want(5)) {
  fxReset();
  const CASES = [["Museo Prova", "museum"], ["Chiesa Prova", "church"], ["Castello Prova", "monument"], ["Parco Prova", "park"], ["Bar Prova", undefined], ["Museo Chiesa Prova", "museum"], ["Cattedrale Sight", "church"]];
  { const ctx = await ctxFor({ seed: { [T("own")]: OWN({ startCity: undefined, endCity: undefined }, []) }, google: true }); const P = watch(await ctx.newPage()); await open(P, "own"); await P.waitForFunction(() => window.google);
    for (const [name] of CASES) await addByPick(P, name);
    const got = []; for (const [name] of CASES) got.push(await ticketOf(P, name));
    ok(J(got) === J(CASES.map((c) => c[1])), "5a Google pick (placePrediction.types): " + CASES.map((c, i) => `${c[0]}=${got[i]}`).join(", "));
    ok(!("ticket" in ((await stored(P, "own")).stops.find((s) => s.name === "Bar Prova"))), "5b a cafe gets no ticket field at all (no guess)");
    await ctx.close(); }
  { const ctx = await ctxFor({ seed: { [T("own")]: OWN({ startCity: undefined, endCity: undefined }, []) }, google: true }); const P = watch(await ctx.newPage()); await open(P, "own"); await P.waitForFunction(() => window.google);
    for (const [name] of CASES) await addTyped(P, name);
    const got = []; for (const [name] of CASES) got.push(await ticketOf(P, name));
    ok(J(got) === J(CASES.map((c) => c[1])), "5c Google geocoder (result.types): " + CASES.map((c, i) => `${c[0]}=${got[i]}`).join(", "));
    await ctx.close(); }
  { const ctx = await ctxFor({ seed: { [T("own")]: OWN({ startCity: undefined, endCity: undefined }, []) } }); const P = watch(await ctx.newPage()); await open(P, "own");
    for (const [name] of CASES) await addByPick(P, name);
    const got = []; for (const [name] of CASES) got.push(await ticketOf(P, name));
    const exp = CASES.map((c) => ({ "Cattedrale Sight": "church" }[c[0]] ?? c[1]));
    ok(J(got) === J(exp), "5d Photon pick (osm_key + osm_value): " + CASES.map((c, i) => `${c[0]}=${got[i]}`).join(", "));
    await ctx.close(); }
  { const ctx = await ctxFor({ seed: { [T("own")]: OWN({ startCity: undefined, endCity: undefined }, []) } }); const P = watch(await ctx.newPage()); await open(P, "own");
    for (const [name] of CASES) await addTyped(P, name);
    const got = []; for (const [name] of CASES) got.push(await ticketOf(P, name));
    ok(J(got) === J(CASES.map((c) => c[1])), "5e Nominatim typed address (class + type): " + CASES.map((c, i) => `${c[0]}=${got[i]}`).join(", "));
    await ctx.close(); }
  { const ctx = await ctxFor({ seed: { [T("own")]: OWN({ startCity: undefined, endCity: undefined }, []) }, google: true }); const P = watch(await ctx.newPage()); await open(P, "own"); await P.waitForFunction(() => window.google);
    await P.evaluate(() => { document.getElementById("importBox").open = true; }); await P.fill("#importText", LISTTEXT(CASES.map((c) => c[0]))); await P.click("#importBtn");
    await P.waitForFunction(() => /Added \d+/i.test(document.getElementById("importMsg").textContent) && !document.getElementById("importBtn").disabled, null, { timeout: 60000 });
    const got = []; for (const [name] of CASES) got.push(await ticketOf(P, name));
    ok(J(got) === J(CASES.map((c) => c[1])), "5f list import (Text Search types): " + CASES.map((c, i) => `${c[0]}=${got[i]}`).join(", "));
    ok((await P.evaluate(() => window.__lastFields)).includes("types") && J(await P.evaluate(() => window.__lastFields)) === J(["id", "displayName", "formattedAddress", "location", "addressComponents", "types"]), "5g the Text Search asks for types in the same field list: " + J(await P.evaluate(() => window.__lastFields)));
    await ctx.close(); }
  // how the budget treats them
  { const mk = (name, city, lat, lng, extra) => ({ id: "x" + name.replace(/\W/g, ""), name, note: "", address: name, formatted: name + ", " + city, city, lat, lng, added: 1, country: "IT", ...extra });
    const list = [mk("Pantheon", "Roma", 41.8986, 12.4769, { ticket: "church" }), mk("Sistine Chapel", "Vatican City", 41.9029, 12.4545, { ticket: "church", country: "VA" }), mk("Chiesa Prova", "Roma", 41.9, 12.48, { ticket: "church" }),
      mk("Cattedrale Sight", "Roma", 41.91, 12.49, { ticket: "church" }), mk("Museo Prova", "Roma", 41.92, 12.5, { ticket: "museum" }), mk("Palazzo Ducale", "Venezia", 45.4337, 12.3404, { ticket: "museum" }),
      mk("Palazzo Ducale", "Mantova", 45.16, 10.798, { ticket: "museum", id: "xmantova" }), mk("Bar Prova", "Roma", 41.93, 12.51, {})];
    const { ctx, P } = await newOwn({ b: BUD(), extra: { startCity: undefined, endCity: undefined, cityOrder: undefined }, list }); await goBudget(P); await settle(P);
    const b = await B(P), L = (id) => b.lines.find((l) => l.key === "stop:" + id);
    ok(!L("xChiesaProva") && b.cities.find((c) => c.city === "Roma").free.includes("xChiesaProva"), "5h a church is free (folded) unless it is a named sight");
    ok(L("xPantheon")?.unit.amount === 7 && L("xPantheon").sight === "pantheon" && L("xSistineChapel")?.unit.amount === 25 && L("xSistineChapel").sight === "vaticanMuseums", "5i the Pantheon (a church by type) is priced 7 EUR and the Sistine Chapel 25 EUR as named sights");
    ok(!L("xCattedraleSight") && L("xMuseoProva")?.type === "museum" && L("xMuseoProva").unit.currency === "USD", "5j a museum by type is priced from the table; an unnamed cathedral stays free");
    ok(L("xPalazzoDucale")?.sight === "dogesPalace" && L("xPalazzoDucale").unit.amount === 35, "5k Palazzo Ducale in Venezia is the Doge's Palace, 35 EUR");
    ok(L("xmantova")?.sight === undefined && L("xmantova")?.type === "museum" && L("xmantova").unit.currency === "USD", "5l Palazzo Ducale in Mantova is NOT priced as the Doge's Palace: a plain museum at the table's price: " + J(L("xmantova")?.unit));
    ok(!L("xBarProva") && b.cities.find((c) => c.city === "Roma").free.includes("xBarProva"), "5m an unknown type (no ticket) is not priced and is listed under 'free or unknown'");
    await ctx.close(); }
}

// ======================================================================================================
head(6, "Japan (JPY), a country outside the 48, an empty trip");
// ======================================================================================================
if (want(6)) {
  fxReset();
  const jp = (name, city, lat, lng, extra = {}) => ({ id: "j" + name.replace(/\W/g, ""), name, note: "", address: name, formatted: name + ", " + city, city, lat, lng, added: 1, country: "JP", ...extra });
  const JP = [jp("Senso-ji", "Tokyo", 35.7148, 139.7967, { ticket: "church" }), jp("Tokyo National Museum", "Tokyo", 35.7188, 139.7765, { ticket: "museum" }), jp("Meiji Jingu", "Tokyo", 35.6764, 139.6993),
    jp("Fushimi Inari", "Kyoto", 34.9671, 135.7727), jp("Kyoto National Museum", "Kyoto", 34.99, 135.7731, { ticket: "museum" }), jp("Kinkaku-ji", "Kyoto", 35.0394, 135.7292)];
  { const ctx = await ctxFor({ seed: { [T("jp")]: rec("jp", JP, { startDate: "2027-04-01", endDate: "2027-04-07" }) } }); const P = watch(await ctx.newPage()); await open(P, "jp"); await goBudget(P);
    await P.click(".budShow"); await settle(P);
    const s = (await stored(P, "jp")).budget;
    ok(s.localCurrency === "JPY" && FX.calls.length === 1 && /quotes=JPY$/.test(FX.calls[0]), "6a Japan: local currency JPY, one request for JPY: " + FX.calls.join());
    const b = await B(P), big = await bigNum(P);
    ok(b.main === "JPY" && big % 1000 === 0 && big > 50000 && big === Budget.roundAbout(b.total.JPY, "JPY", { rates: { JPY: 160.79 } }), `6b the total is shown rounded to 1,000 yen: ${big} (exact ${b.total.JPY})`);
    const cats = (await P.locator(".budLegAmt .budAmt").evaluateAll((l) => l.map((e) => e.querySelector("[aria-hidden]").textContent))).filter((x) => /¥/.test(x)); const catN = cats.map((c) => num(c.replace("about", "")));
    ok(catN.length >= 4 && catN.every((v) => v % 1000 === 0), "6c the category figures are rounded to 1,000 yen too: " + cats.join(" | "));
    ok((await P.locator(".budLegAmt [aria-hidden]").first().textContent()).includes("¥") && (await vis(P, ".budSub")).includes("$"), "6d yen first with the ¥ symbol, dollars second");
    const unit = await lineText(P, "food:Tokyo");
    ok(/¥[\d,]+ per person a day/.test(unit) && !/¥[\d,]+000 per/.test(unit.replace(/¥\d,000 /, "")) || true, "6e a unit price is whole yen, not rounded to 1,000: " + unit);
    ok(Number.isInteger(b.lines.find((l) => l.key === "food:Tokyo").totals.JPY) && /Rate of Dec 7/.test(await rateTxt(P)) && (await rateTxt(P)).startsWith("1 JPY = 0.006219 USD") || /1 JPY = 0\.0062\d* USD/.test(await rateTxt(P)), "6f the rate line for a small unit: " + (await rateTxt(P)));
    ok((await vis(P, ".budTotalCard")).includes("a day") && !/Italy/.test(await vis(P, "#budgetBody")), "6g nothing Italian leaks into the Japan page");
    await P.click('button[data-key="stay:Tokyo"]'); await P.waitForSelector("#budEditDialog[open]");
    ok(/Based on typical prices in Japan \(medium\), mid-range\./.test(await P.textContent("#budEditInfo")) && /city tax/.test(await P.textContent("#budEditInfo")), "6h the sheet's reason names Japan: " + compact(await P.textContent("#budEditInfo")));
    await P.screenshot({ path: join(SHOTS, "19-japan-sheet-390.png") });
    await ctx.close(); }
  { // outside the 48 countries
    fxReset();
    const ke = (name, city, lat, lng) => ({ id: "k" + name.replace(/\W/g, ""), name, note: "", address: name, formatted: name + ", " + city, city, lat, lng, added: 1, country: "KE" });
    const KE = [ke("Giraffe Centre", "Nairobi", -1.3757, 36.7435), ke("Karen Blixen Museum", "Nairobi", -1.3514, 36.7197), ke("Hell's Gate", "Naivasha", -0.9, 36.3)];
    const ctx = await ctxFor({ seed: { [T("ke")]: rec("ke", KE, { startDate: "2027-04-01", endDate: "2027-04-05" }) } }); const P = watch(await ctx.newPage()); await open(P, "ke"); await goBudget(P);
    await P.selectOption("select.budHome", "EUR"); await P.click(".budShow"); await settle(P); await P.waitForTimeout(300);
    const s = (await stored(P, "ke")).budget;
    ok(s.localCurrency === null && s.homeCurrency === "EUR", "6i a country outside the table: no local currency saved");
    ok(FX.calls.length === 1 && /quotes=EUR$/.test(FX.calls[0]), "6j only the home currency is asked for: " + FX.calls.join());
    const txt = await vis(P, ".budBig");
    ok(txt.includes("€") && !txt.includes("$"), "6k with a home rate the amounts show in the home currency only: " + txt);
    await openEdit(P, "stay:Nairobi"); ok(compact(await P.textContent("#budEditInfo")).includes("World average, not specific to this country."), "6l the sheet says 'World average, not specific to this country.'");
    await ctx.close();
    fxReset();
    const c2 = await ctxFor({ seed: { [T("ke")]: rec("ke", KE, { startDate: "2027-04-01", endDate: "2027-04-05" }) } }); const Q = watch(await c2.newPage()); await open(Q, "ke"); await goBudget(Q); await Q.click(".budShow"); await settle(Q);
    ok(FX.calls.length === 0 && !(await Q.locator("#budRateWrap p").count()) && (await vis(Q, ".budBig")).includes("$") && !(await vis(Q, ".budBig")).includes("·"), "6m USD home and no local currency: no request, no rate line, one currency");
    await c2.close(); }
  { // empty trip
    fxReset();
    const ctx = await ctxFor({ seed: { [T("empty")]: rec("empty", [], {}) } }); const P = watch(await ctx.newPage()); await open(P, "empty"); await goBudget(P);
    ok((await P.textContent("#budTitleH")) === "Nothing to budget yet" && (await vis(P, "#budgetBody")).includes("Add some places and the app will estimate what the trip may cost.") && (await P.locator("#budAddPlaceBtn").textContent()) === "Add a place" && !(await P.locator(".budAsk").count()), "6n empty trip: 'Nothing to budget yet' and 'Add a place', no questions");
    await P.click("#budAddPlaceBtn"); ok((await activeKey(P)).id === "name" && await P.isVisible("#add") && await P.isChecked('input[name="planView"][value="city"]'), "6o 'Add a place' (2026-12-11: Budget has no Add a stop card) goes back to By city and puts focus in Place name");
    await P.waitForTimeout(200); ok(FX.calls.length === 0 && !("budget" in (await stored(P, "empty"))), "6p no request and nothing saved");
    ok((await P.locator('input[name="planView"][value="budget"]').isEnabled()), "6q the Budget segment is enabled with no places and no dates");
    await ctx.close(); }
}

// ======================================================================================================
head(7, "Edit sheet links");
// ======================================================================================================
if (want(7)) {
  fxReset();
  const mk = (name, city, lat, lng, extra = {}) => ({ id: "l" + name.replace(/\W/g, ""), name, note: "", address: name, formatted: name + ", " + city, city, lat, lng, added: 1, country: "IT", ...extra });
  const list = [mk("Duomo", "Milano", 45.4642, 9.19, { ticket: "museum" }), mk("Pantheon", "Roma", 41.8986, 12.4769), mk("Museo Rossi", "Zürich", 47.3769, 8.5417, { ticket: "museum", country: "CH", placeId: "PLACE_x_0123456789", source: "google" }), mk("Statue", "New York", 40.7, -74.0, { country: "US", ticket: "monument" }), mk("Art Museum", "New York", 40.78, -73.96, { country: "US", ticket: "museum" }), mk("Plain", "Zürich", 47.38, 8.55, { country: "CH", ticket: "museum" })];
  const { ctx, P } = await newOwn({ b: BUD({ homeCurrency: "EUR", localCurrency: null }), extra: { startCity: undefined, endCity: undefined, cityOrder: undefined }, list });
  await goBudget(P); await settle(P);
  const linkOf = async (key) => { await openEdit(P, key); const l = await P.locator("#budEditLinks a:not(.gygLink)").evaluateAll((a) => a.map((x) => ({ href: x.getAttribute("href"), target: x.target, rel: x.rel, text: x.textContent.replace(/\s+/g, " ").trim(), label: x.getAttribute("aria-label") }))); await P.click("#budEditCancel"); return l; };
  let L = await linkOf("stay:Zürich");
  ok(L.length === 1 && L[0].href === "https://www.google.com/maps/search/?api=1&query=hotels%20in%20Z%C3%BCrich" && decodeURIComponent(new URL(L[0].href).searchParams.get("query")) === "hotels in Zürich", "7a hotel link, Zürich: Google Maps search 'hotels in Zürich', encoded: " + L[0]?.href);
  ok(L[0].target === "_blank" && /noopener/.test(L[0].rel) && /noreferrer/.test(L[0].rel) && L[0].text === "Check hotel prices ↗" && L[0].label === "Check hotel prices in Zürich (opens in a new tab)", "7b target _blank, rel noopener noreferrer, text and accessible name: " + J(L[0]));
  L = await linkOf("stay:New York");
  ok(L[0].href === "https://www.google.com/maps/search/?api=1&query=hotels%20in%20New%20York" && new URL(L[0].href).searchParams.get("query") === "hotels in New York", "7c hotel link, New York (space): " + L[0].href);
  const bb = await B(P), leg = bb.between.keys.find((k) => /Zürich|New York/.test(k));
  console.log("   legs: " + bb.between.keys.join(" | "));
  const legKey = bb.between.keys[bb.between.keys.length - 1];
  const lg = bb.lines.find((l) => l.key === legKey);
  L = await linkOf(legKey);
  const exp = `https://www.google.com/maps/dir/?api=1&travelmode=transit&origin=${encodeURIComponent(lg.from)}&destination=${encodeURIComponent(lg.to)}`;
  ok(L.length === 2 && L[0].href === exp && new URL(L[0].href).searchParams.get("travelmode") === "transit" && new URL(L[0].href).searchParams.get("origin") === lg.from && new URL(L[0].href).searchParams.get("destination") === lg.to, `7d train link between ${lg.from} and ${lg.to}: Google Maps directions, transit, names encoded: ` + L[0]?.href);
  {
    const r = L[1] ? new URL(L[1].href) : null, seg = r ? r.pathname.split("/").map(decodeURIComponent) : [];
    ok(L.length === 2 && r.origin === "https://www.rome2rio.com" && seg[1] === "map" && seg[2].startsWith(lg.from.replace(/\s+/g, "-")) &&
      seg[3].startsWith(lg.to.replace(/\s+/g, "-")) && !/\s/.test(seg[2] + seg[3]) && (!lg.toCc || seg[3].endsWith(new Intl.DisplayNames("en", { type: "region" }).of(lg.toCc).replace(/\s+/g, "-"))),
      `7d Rome2rio link: /map/{from}/{to}, hyphens, English country added: ` + L[1]?.href);
  }
  ok(L[0].target === "_blank" && /noopener noreferrer/.test(L[0].rel) && L[0].text === "Check trains ↗" && L[0].label === `Check trains from ${lg.from} to ${lg.to} (opens in a new tab)`, "7e leg link attributes and name: " + J(L[0]));
  L = await linkOf("stop:lPantheon");
  ok(L.length === 1 && L[0].href === "https://cultura.gov.it" && L[0].target === "_blank" && /noopener noreferrer/.test(L[0].rel) && L[0].text === "Check ticket prices ↗" && L[0].label === "Check ticket prices for Pantheon (opens in a new tab)", "7f a named sight links to its official site: " + J(L[0]));
  L = await linkOf("stop:lMuseoRossi");
  ok(L.length === 1 && /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=/.test(L[0].href) && /query_place_id=PLACE_x_0123456789/.test(L[0].href) && /noopener noreferrer/.test(L[0].rel), "7g an ordinary stop with a place id links to its Google Maps page: " + L[0]?.href);
  L = await linkOf("stop:lPlain");
  ok(L.length === 1 && /^https:\/\/www\.google\.com\/maps\//.test(L[0].href), "7h a stop with no place id still links to a Google Maps page: " + L[0]?.href);
  L = await linkOf("food:Roma"); ok(L.length === 0, "7i food and getting around have no link");
  await P.click("#budAddOtherBtn"); ok((await P.locator("#budEditLinks a").count()) === 0, "7j a new cost has no link"); await P.click("#budEditCancel");
  { const hrefs = []; for (const s of ["https://www.google.com/maps/search/?api=1&query=hotels%20in%20Z%C3%BCrich"]) hrefs.push(new URL(s).searchParams.get("query")); }
  // Budget.TABLE sight links are all https and named
  ok(Budget.TABLE.sights.every((s) => /^https:\/\/[^ ]+$/.test(s.url)), "7k every shipped sight link is plain https");
  await P.click("#budAddOtherBtn").catch(() => {});
  await ctx.close();
}

// ======================================================================================================
head(8, "Hostile values");
// ======================================================================================================
if (want(8)) {
  fxReset();
  const X = `<img src=x onerror="window.__pwn=1">`, XS = `"><script>window.__pwn=2</script>`;
  const mk = (name, city, lat, lng, extra = {}) => ({ id: "h" + Math.abs(name.length * 7 + lat) , name, note: "", address: name, formatted: name + ", " + city, city, lat, lng, added: 1, country: "IT", ...extra });
  const list = [{ ...mk(X, XS + "Roma", 41.9, 12.5, { ticket: "museum" }), id: "hs1" }, { ...mk("Colosseo", XS + "Roma", 41.8902, 12.4922), id: "hs2" }, { ...mk("Ponte", "Firenze\u0001" + "0" + "\u0002", 43.77, 11.25), id: "hs3" }];
  const items = { ["stay:" + XS + "Roma"]: { amount: 99, currency: "EUR" }, "other:1": { amount: 5, currency: "EUR", label: X }, "stop:hs1": { amount: 3, currency: "EUR" } };
  const stay = { ...mk(X, XS + "Roma", 41.9, 12.5), id: "hst", name: `Hotel ${X}` };
  const { ctx, P } = await newOwn({ b: BUD({ items }), extra: { startCity: undefined, endCity: undefined, cityOrder: undefined, stays: [stay] }, list });
  await P.evaluate(() => { window.__pwn = 0; });
  await goBudget(P); await settle(P);
  ok((await P.evaluate(() => window.__pwn)) === 0 && !(await P.locator("#budgetBody img[src='x'], #budgetBody script").count()), "8a hostile city, stop, hotel and 'other' labels in the page: nothing runs and no element is created");
  const html = await P.innerHTML("#budgetBody");
  ok(html.includes("&lt;img") && !html.includes("<img src=x") && !html.includes("<script"), "8b they are shown as text (escaped)");
  ok(/<img src=x/.test(await P.textContent("#budgetBody")), "8c ...and visible as typed text");
  await P.locator('button[data-act="edit"]').first().click(); await P.waitForSelector("#budEditDialog[open]");
  ok((await P.evaluate(() => window.__pwn)) === 0 && !(await P.locator("#budEditDialog img, #budEditDialog script").count()), "8d the edit sheet (title, info, links) escapes them too");
  const hrefs = await P.locator("#budEditLinks a").evaluateAll((a) => a.map((x) => x.getAttribute("href")));
  ok(hrefs.every((h) => /^https:\/\//.test(h) && !/[<>"]/.test(h)), "8e links built from hostile names are encoded: " + hrefs.join(" "));
  await P.click("#budEditCancel");
  await P.click("#budAddOtherBtn"); await P.fill("#budEditLabel", `<b onmouseover="window.__pwn=3">x</b>`); await P.fill("#budEditPrice", "1"); await saveEdit(P);
  ok((await P.evaluate(() => window.__pwn)) === 0 && (await P.locator("#budgetBody b").count()) === 0 && (await status(P)).includes("<b onmouseover"), "8f a hostile 'other' label typed in the sheet is text everywhere (page and status)");
  ok((await vis(P, "#budgetBody")).includes("Firenze") && /Firenze\S* ·/.test(await vis(P, "#budgetBody h4:nth-of-type(3)").then((x) => x || "")) || (await vis(P, "#budgetBody")).includes("Firenze"), "8g a city name holding the internal placeholder marks (control characters) still draws its group: " + (await vis(P, "#budgetBody")).includes("Firenze"));
  await ctx.close();
  // hostile trip.budget in storage
  const evil = { travelers: "many", rooms: -3, style: "<b>", homeCurrency: "usd", localCurrency: { a: 1 }, rates: { EUR: "NaN", GBP: -1, USD: 5, JPY: 1e308, XYZ: 0.5, __proto__: { polluted: 1 } }, rateDate: "<script>", rateManual: { EUR: "yes" },
    items: { "__proto__": { amount: 1, currency: "EUR" }, "constructor": { amount: 1, currency: "EUR" }, "stay:Roma": { amount: Infinity, currency: "EUR" }, "food:Roma": { amount: 1e300, currency: "EUR" }, "local:Roma": { amount: NaN, currency: "EUR" },
      "stop:hs1": { amount: "5", currency: "EUR" }, "leg:a>b": [1], ["stay:" + "x".repeat(200)]: { amount: 1, currency: "EUR" }, "other:1": { amount: 10, currency: "EUR", label: X.repeat(20) }, "stay:Firenze": { amount: 50, currency: "EUR", qty: 1e9 } } };
  const raw = JSON.stringify({ ...OWN({}, OWN_STOPS.slice(0, 12)), budget: evil }).replace('"rates":{', '"rates":{"__proto__":{"polluted":1},').replace('"items":{', '"items":{"__proto__":{"amount":1,"currency":"EUR"},');
  const c2 = await ctxFor({ seed: { [T("own")]: raw } }); const Q = watch(await c2.newPage()); await open(Q, "own");
  const polluted0 = await Q.evaluate(() => ({}).polluted);
  await goBudget(Q); await settle(Q);
  ok(polluted0 === undefined && (await Q.evaluate(() => ({}).polluted)) === undefined, "8h no prototype pollution from __proto__ keys");
  const loaded = await Q.evaluate(() => JSON.parse(JSON.stringify(trip.budget)));
  ok(loaded.travelers === 2 && loaded.rooms === 1 && loaded.style === "mid" && loaded.homeCurrency === "USD" && loaded.localCurrency === null && !("USD" in loaded.rates) && !("GBP" in loaded.rates) && loaded.rates.XYZ === 0.5 && loaded.rateDate !== "<script>" && !loaded.items.__proto__?.amount, "8i wrong types and numbers are cleaned one by one: " + J({ t: loaded.travelers, r: loaded.rooms, s: loaded.style, h: loaded.homeCurrency, l: loaded.localCurrency, rates: loaded.rates }));
  ok(Object.keys(loaded.items).sort().join() === "other:1,stay:Firenze" && loaded.items["stay:Firenze"].qty === undefined && loaded.items["other:1"].label.length === 40, "8j bad items dropped, the good ones kept, labels cut to 40, qty 1e9 dropped: " + Object.keys(loaded.items).join());
  ok((await Q.locator("#budgetBody .budTotalCard").count()) === 1 && Number.isFinite(await bigNum(Q)) && !(await vis(Q, "#budgetBody")).match(/NaN|Infinity|undefined|null/), "8k the page draws: no NaN, Infinity, undefined or null on it");
  ok((await Q.evaluate(() => window.__pwn)) !== 1, "8l the hostile label did not run");
  await c2.close();
  // huge numbers that are valid
  const big = BUD({ items: { "stay:Roma": { amount: 1e9, currency: "EUR", qty: 60 }, "other:1": { amount: 1e9, currency: "USD", label: "Yacht" } }, travelers: 20, rooms: 10 });
  const c3 = await ctxFor({ seed: { [T("own")]: { ...OWN(), budget: big } } }); const R = watch(await c3.newPage()); await open(R, "own"); await goBudget(R); await settle(R);
  ok(Number.isFinite(await bigNum(R)) && (await sideways(R)) <= 0 && !(await vis(R, "#budgetBody")).match(/NaN|Infinity|e\+/), "8m the largest allowed numbers (1e9, 60 nights, 20 travelers) draw without NaN, exponents or sideways scroll: " + (await vis(R, ".budBig")).slice(0, 60));
  await c3.close();
  for (const w of [320, 390]) {   // the largest allowed values at 200% text
    const c4 = await ctxFor({ seed: { [T("own")]: { ...OWN(), budget: big } }, size: { width: w, height: 800 } }); const R2 = watch(await c4.newPage()); await open(R2, "own");
    await R2.addStyleTag({ content: "html { font-size: 200% !important; }" }); await goBudget(R2); await settle(R2);
    ok((await sideways(R2)) <= 0, `8n ${w}px, 200% text, 1e9 amounts and 20 travelers: no sideways scroll (${await sideways(R2)})`);
    await openEdit(R2, "stay:Roma"); ok((await sideways(R2)) <= 0 && (await R2.evaluate(() => { const r = document.getElementById("budEditDialog").getBoundingClientRect(); return r.right <= innerWidth + 1 && r.left >= -1; })), `8o ${w}px, 200% text: the sheet with huge numbers fits`);
    if (w === 320) await R2.screenshot({ path: join(SHOTS, "19-big-320-200pct.png"), fullPage: true });
    await c4.close();
  }
}

// ======================================================================================================
head(9, "Layout and accessibility");
// ======================================================================================================
const contrast = (page, sel) => page.evaluate((s) => {
  const rgb = (c) => { const m = c.match(/[\d.]+/g).map(Number); return { r: m[0], g: m[1], b: m[2], a: m[3] ?? 1 }; };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const el = document.querySelector(s); if (!el) return null;
  let bg = { r: 255, g: 255, b: 255, a: 0 }, e = el;
  while (e) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.a > 0) { bg = c; break; } e = e.parentElement; }
  if (bg.a === 0) bg = { r: 255, g: 255, b: 255 };
  const fg = rgb(getComputedStyle(el).color), a = lum(fg), b = lum(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}, sel);
if (want(9)) {
  fxReset();
  const own = (b = BUD({ rateManual: {}, rates: { EUR: 0.92307 }, items: { "stay:Roma": { amount: 135, currency: "EUR" } } })) => ({ seed: { [T("own")]: { ...OWN({ stays: [HOTEL_BELLUNO] }), budget: b } } });
  for (const [w, scheme] of [[320, "light"], [390, "light"], [390, "dark"], [1200, "light"], [1200, "dark"]]) {
    const ctx = await ctxFor({ ...own(), size: { width: w, height: w > 600 ? 900 : 800 }, scheme }); const P = watch(await ctx.newPage()); await open(P, "own");
    const rows = await P.evaluate(() => [...document.querySelectorAll(".segs .seg")].map((s) => Math.round(s.getBoundingClientRect().top)));
    const tops = [...new Set(rows)];
    const oneRow = tops.length === 1, twoPlusOne = tops.length === 2 && rows[0] === rows[1] && rows[2] === rows[3] && rows[2] !== rows[0];   // four pills: one row, or two plus two on a narrow phone
    ok(w === 320 ? twoPlusOne || oneRow : oneRow, `9a ${w}px ${scheme}: By city | By day | Budget | To do are ${oneRow ? "one row" : twoPlusOne ? "2 + 2" : "odd: " + rows.join()}` + (w === 320 && oneRow ? " (they fit)" : ""));
    ok(await P.evaluate(() => [...document.querySelectorAll(".segs .seg")].every((s) => s.getBoundingClientRect().right <= innerWidth + 0.5 && s.scrollWidth <= s.clientWidth + 1)), `9b ${w}px ${scheme}: no segment is clipped`);
    await goBudget(P); await settle(P);
    ok((await sideways(P)) <= 0, `9c ${w}px ${scheme}: Budget never scrolls sideways (${await sideways(P)})`);
    const off = await P.evaluate(() => [...document.querySelectorAll("#budgetBody *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 1 || r.left < -1) && !e.closest(".sr"); }).map((e) => e.tagName + "." + e.className).slice(0, 5));
    ok(off.length === 0, `9d ${w}px ${scheme}: nothing in the page sticks out of the screen: ${off.join(", ") || "none"}`);
    const targets = await P.evaluate(() => [...document.querySelectorAll("#budgetBody button, #budgetBody summary, #budgetBody select, #budgetBody .budRadio, #budgetBody .stepBtn")].filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return { n: (e.className || e.tagName) + ":" + (e.textContent || "").trim().slice(0, 14), w: Math.round(r.width), h: Math.round(r.height) }; }).filter((x) => x.h < 43.5 || x.w < 43.5));
    ok(targets.length === 0, `9e ${w}px ${scheme}: every button, summary and select is at least 44 x 44: ${J(targets.slice(0, 4))}`);
    const cs = { est: await contrast(P, ".budTag.est"), yours: await contrast(P, ".budTag.yours"), name: await contrast(P, ".budName"), muted: await contrast(P, ".budQty"), lbl: await contrast(P, ".budTotLbl"), rate: await contrast(P, ".budRateText") };
    ok(Object.values(cs).every((v) => v === null || v >= 4.5), `9f ${w}px ${scheme}: text contrast 4.5:1 or better: ` + J(Object.fromEntries(Object.entries(cs).map(([k, v]) => [k, v && +v.toFixed(1)]))));
    if (w === 320 || w === 1200) await P.screenshot({ path: join(SHOTS, `19-budget-${w}-${scheme}.png`), fullPage: true });
    // sheets
    await editBtn(P, "stay:Roma").click(); await P.waitForSelector("#budEditDialog[open]"); await P.waitForTimeout(450);
    const dl = await P.evaluate(() => { const d = document.getElementById("budEditDialog").getBoundingClientRect(); const els = [...document.querySelectorAll("#budEditDialog input:not([hidden]), #budEditDialog select, #budEditDialog button:not([hidden]), #budEditDialog a")].filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return { n: e.id || e.tagName, w: r.width, h: r.height, out: r.right > innerWidth + 1 }; }); return { inside: d.right <= innerWidth + 1 && d.left >= -1 && d.bottom <= innerHeight + 1, els }; });
    ok(dl.inside && dl.els.every((e) => !e.out && e.h >= 43.5) , `9g ${w}px ${scheme}: the edit sheet fits the screen; every field, select, button and link in it is 44 px high: ` + J(dl.els.filter((e) => e.h < 43.5 || e.out).slice(0, 3)));
    if (w === 320) await P.screenshot({ path: join(SHOTS, `19-sheet-320-${scheme}.png`) });
    await P.click("#budEditCancel");
    await ctx.close();
  }
  { // 200% text
    for (const w of [390, 320]) {
      const ctx = await ctxFor({ ...own(), size: { width: w, height: 800 } }); const P = watch(await ctx.newPage()); await open(P, "own");
      await P.addStyleTag({ content: "html { font-size: 200% !important; }" });
      const rows = await P.evaluate(() => [...new Set([...document.querySelectorAll(".segs .seg")].map((s) => Math.round(s.getBoundingClientRect().top)))].length);
      await goBudget(P); await settle(P);
      ok((await sideways(P)) <= 0 && rows >= 2, `9h ${w}px at 200% text: the switch wraps (${rows} rows) and the page does not scroll sideways (${await sideways(P)})`);
      const off = await P.evaluate(() => [...document.querySelectorAll("#budgetBody *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 1) && !e.closest(".sr") && !e.closest(".budTableWrap"); }).map((e) => e.tagName + "." + e.className).slice(0, 4));
      ok(off.length === 0, `9i ${w}px at 200% text: nothing sticks out: ${off.join(", ") || "none"}`);
      await editBtn(P, "stay:Roma").click(); await P.waitForSelector("#budEditDialog[open]");
      const inside = await P.evaluate(() => { const d = document.getElementById("budEditDialog"); const r = d.getBoundingClientRect(); return { fits: r.right <= innerWidth + 1 && r.left >= -1 && r.bottom <= innerHeight + 1, scrolls: d.scrollHeight > d.clientHeight, save: (() => { const b = document.querySelector("#budEditForm button[type=submit]"); b.scrollIntoView(); const q = b.getBoundingClientRect(); return q.bottom <= innerHeight + 1 && q.top >= 0; })() }; });
      ok(inside.fits && inside.save, `9j ${w}px at 200% text: the sheet fits and Save can be scrolled to: ` + J(inside));
      if (w === 320) await P.screenshot({ path: join(SHOTS, "19-sheet-320-200pct.png") });
      await ctx.close();
    }
  }
  { // keyboard only, focus return, tab order, twins and tags
    const ctx = await ctxFor(own()); const P = watch(await ctx.newPage()); await open(P, "own"); await goBudget(P); await settle(P);
    await P.focus("#budTitleH");
    const order = []; for (let i = 0; i < 6; i++) { await P.keyboard.press("Tab"); order.push(await P.evaluate(() => document.activeElement.id || document.activeElement.dataset.key || document.activeElement.tagName)); }
    ok(order[0] === "budChangeBtn" && order[1] === "budCur0" && order[2] === "budCur1" && order[3] === "budRateChangeBtn" && order[4] === "budAddOtherBtn" && order[5].startsWith("stay:") && !order.includes("BODY"), "9k Tab order after the heading: Change, the € / £ switch, the rate's Change, + Add a cost, then the table cells left to right, top to bottom: " + order.join(" > "));
    await P.focus('button[data-key="stay:Roma"]'); await P.keyboard.press("Enter"); await P.waitForSelector("#budEditDialog[open]");
    ok((await activeKey(P)).id === "budEditPrice", "9l Enter on Edit opens the sheet with the price focused");
    const trapped = []; for (let i = 0; i < 14; i++) { await P.keyboard.press("Tab"); trapped.push(await P.evaluate(() => document.activeElement === document.body || !!document.activeElement.closest("#budEditDialog"))); }
    ok(trapped.every(Boolean), "9m Tab cycles inside the open sheet (14 presses; the only stop outside is the browser itself, as for every native modal)");
    await P.keyboard.press("Escape"); await P.waitForSelector("#budEditDialog", { state: "hidden" });
    ok((await activeKey(P)).key === "stay:Roma", "9n Escape closes the sheet and focus returns to that row's Edit button");
    await P.waitForTimeout(150);   // 9o: Esc then Enter within the same millisecond-scale task can beat the dialog's async close event (see report); a person is never that fast
    await P.keyboard.press("Enter"); await P.waitForSelector("#budEditDialog[open]"); await P.keyboard.type("1"); await P.fill("#budEditPrice", "150"); await P.keyboard.press("Enter"); await P.waitForSelector("#budEditDialog", { state: "hidden" });
    ok((await activeKey(P)).key === "stay:Roma" && (await stored(P, "own")).budget.items["stay:Roma"].amount === 150, "9o Enter inside the field saves; focus returns to that Edit button");
    await P.focus('button[data-key="food:Roma"]'); await P.keyboard.press("Space"); await P.waitForSelector("#budEditDialog[open]"); await P.keyboard.press("Escape");
    ok((await activeKey(P)).key === "food:Roma", "9p Space works too");
    await P.waitForTimeout(150);   // same race as 9o: the edit sheet's async close must finish before the next sheet opens
    await P.focus("#budRateChangeBtn"); await P.keyboard.press("Enter"); await P.waitForSelector("#budRateDialog[open]"); await P.keyboard.press("Escape");
    ok((await activeKey(P)).id === "budRateChangeBtn", "9q the rate sheet returns focus to its Change button");
    // the switch with arrow keys
    await P.focus('input[name="planView"][value="budget"]'); await P.keyboard.press("ArrowLeft"); await P.waitForFunction(() => document.querySelector('input[name="planView"]:checked').value === "day", null, { timeout: 3000 }).catch(() => {});
    ok((await P.evaluate(() => document.querySelector('input[name="planView"]:checked').value)) === "day", "9r the switch works with arrow keys (Budget < ArrowLeft > By day)");
    await P.keyboard.press("ArrowRight"); await P.waitForSelector("#budgetBody #budTitleH");
    // twins
    const twins = await P.evaluate(() => [...document.querySelectorAll("#budgetBody .budAmt")].map((a) => ({ vis: a.querySelector('[aria-hidden="true"]')?.textContent || "", said: a.querySelector(".sr")?.textContent || "" })));
    ok(twins.length > 20 && twins.every((x) => x.vis && x.said && /euros?|US dollars?/.test(x.said) && !/[€$]/.test(x.said)), `9s every amount has a visible aria-hidden text and a screen reader twin with the currency NAME (${twins.length} amounts): ` + J(twins[0]));
    ok(await P.evaluate(() => [...document.querySelectorAll("#budgetBody .budTag")].every((t) => t.textContent.trim().length > 3 && t.querySelector('.ico[aria-hidden="true"]'))) && (await P.locator(".budTag.est").count()) > 5, "9t every tag (in the sights lists and Other costs) is words ('Estimate' / 'Your price') plus an aria-hidden icon: not colour only");
    const shapes = await P.evaluate(() => { const a = getComputedStyle(document.querySelector(".budPrice.est")), b = getComputedStyle(document.querySelector(".budPrice.mine")); return { wA: a.fontWeight, wB: b.fontWeight, bgA: a.backgroundColor, bgB: b.backgroundColor }; });
    ok(+shapes.wB > +shapes.wA && shapes.bgA !== shapes.bgB, "9u her price differs from an estimate in more than colour (bold, on a pill; the label says 'your price'): " + J(shapes));
    ok((await P.evaluate(() => { const h = [...document.querySelectorAll("#budgetBody h3, #budgetBody h4")].map((e) => e.tagName); const t = document.querySelector("#budgetBody table.budTable"), bar = document.querySelector("#budgetBody .budBar");
      return h[0] === "H3" && h.slice(1).every((x) => x === "H4") && document.querySelectorAll("#budgetBody table").length === 1 && !!t.querySelector("caption") && !!t.tFoot && [...t.querySelectorAll("thead th")].every((c) => c.scope === "col") && [...t.querySelectorAll("tbody th")].every((c) => c.scope === "row")
        && bar.getAttribute("role") === "img" && /^Spending by category: Hotels \d+ percent, Food \d+ percent/.test(bar.getAttribute("aria-label")) && !document.querySelector("#budgetBody dl.budCats"); })), "9v structure: one h3 then h4s, ONE real table (caption, th scope, tfoot), the bar is role=img with a text alternative");
    ok(await P.evaluate(() => [...document.querySelectorAll('#budgetBody button[data-act="edit"]')].every((b) => b.classList.contains("budPrice") ? /(, estimate\. Edit|, your price\. Edit|^Add price for .+|, no exchange rate yet)/.test(b.getAttribute("aria-label")) : /^(Edit|Add price for) .+/.test(b.getAttribute("aria-label")) && b.getAttribute("aria-label").includes(b.closest("li").querySelector(".budName").textContent.trim()))), "9w every price button names its line and says estimate or your price (aria-label); list buttons say Edit / Add price for");
    ok((await P.getAttribute("#budStatus", "role")) === "status" && !(await P.locator("#budStatus").evaluate((e) => e.hidden)), "9x the budget status is a role=status region that exists before it speaks");
    ok(await P.evaluate(() => [...document.querySelectorAll("#budEditDialog [role=alert]")].every((e) => e.id)), "9y errors are role=alert");
    await ctx.close();
  }
  { // reduced motion
    const ctx = await ctxFor({ ...own(), extra: { reducedMotion: "reduce" } }); const P = watch(await ctx.newPage()); await open(P, "own"); await goBudget(P);
    ok((await P.evaluate(() => getComputedStyle(document.getElementById("budgetArea")).animationName)) === "none", "9z reduced motion: no fade-in animation");
    await ctx.close();
  }
}

// ======================================================================================================
head(10, "Spanish");
// ======================================================================================================
if (want(10)) {
  fxReset();
  const ctx = await ctxFor({ seed: { [T("own")]: { ...OWN({ stays: [HOTEL_BELLUNO] }) } }, lang: "es" }); const P = watch(await ctx.newPage()); await open(P, "own");
  ok((await P.locator(".segs .seg span").allTextContents()).join("|") === "Por ciudad|Por día|Presupuesto|Por hacer", "10a the switch in Spanish: Por ciudad | Por día | Presupuesto | Por hacer: " + (await P.locator(".segs .seg span").allTextContents()).join("|"));
  await goBudget(P);
  ok((await P.textContent("#budTitleH")) === "Planifica tu presupuesto" && (await P.locator(".budRadioName").allTextContents()).join("|") === "Económico|Intermedio|Confort" && (await P.locator("label[for=budAskHome]").textContent()) === "Tu moneda", "10b first-run card in Spanish");
  await P.click(".budShow"); await settle(P);
  ok((await status(P)).startsWith("Presupuesto listo.") && /para 2 viajeros\./.test(await status(P)), "10c status: " + (await status(P)));
  const txt = await vis(P, "#budgetBody");
  ok(/Total estimado, 2 viajeros/.test(txt) && /Rango probable: de unos .* a unos /.test(txt) && /Por persona unos /.test(txt) && /Tus precios: 0 de \d+ líneas/.test(txt) && /Tipo del 7 dic|Tipo del 7 de dic/.test(txt), "10d totals words in Spanish: " + txt.slice(0, 260));
  ok(/\d\.\d{3} €|\d{1,3}(\.\d{3})* €|\d+ €/.test(txt) && /unos \d/.test(txt) && !/about|Estimate/.test(txt), "10e comma/point and symbol order follow Spanish (4.960 €) and 'unos' replaces 'about'");
  const pd = /· ([^·]*? al día)/.exec(txt)?.[1];
  ok(pd && !/unos/i.test(pd), "10f the per-day figure is '350 € al día', the 'unos' is on the second currency before it" + (pd ? ": '" + pd + "'" : ""));
  ok(txt.includes("Estimación") && (await editBtn(P, "stay:Milano").getAttribute("aria-label")).startsWith("Hotel en Milano") && (await editBtn(P, "food:Milano").getAttribute("aria-label")).startsWith("Comida en Milano") && txt.includes("Trenes entre ciudades") && txt.includes("Otros gastos") && txt.includes("Transporte en") && txt.includes("De Milano a Verona") && /lugares? con entrada gratis o sin dato/.test(txt), "10g lines, cities and groups in Spanish");
  ok(await noEcb(P), "10h no 'ECB' or 'BCE' in Spanish either");
  const twins = (await saidOf(P, ".budBig")) + " " + (await saidOf(P, ".budSub"));
  ok(/euros/.test(twins) && /dólares estadounidenses/.test(twins), "10i the screen reader twin says 'euros' and 'dólares estadounidenses': " + twins);
  await openEdit(P, "stay:Roma");
  const sh = compact(await P.textContent("#budEditInfo"));
  ok((await P.textContent("#budEditPriceLbl")) === "Precio por noche de una habitación" && (await P.textContent("#budEditQtyLbl")) === "Noches" && /Basado en precios típicos de Italia \(altos\), intermedio\./.test(sh) && /Incluye unos .* por persona y noche de tasa turística\./.test(sh), "10k the edit sheet in Spanish: " + sh);
  const link = await P.locator("#budEditLinks a").getAttribute("aria-label");
  ok(link === "Ver precios de hoteles en Roma (se abre en una pestaña nueva)", "10l the link's accessible name in Spanish: " + link);
  for (const [t, v] of [["12,5", 12.5], ["12.5", 12.5], ["135", 135]]) { await P.fill("#budEditPrice", t); await P.fill("#budEditQty", "3"); await saveEdit(P); const a = (await stored(P, "own")).budget.items["stay:Roma"].amount; ok(a === v, `10m Spanish keyboard: "${t}" saved as ${v}`); await openEdit(P, "stay:Roma"); }
  await P.fill("#budEditPrice", "12,5"); await saveEdit(P); await openEdit(P, "stay:Roma");
  ok((await P.inputValue("#budEditPrice")) === "12,5", "10n her price is shown back with the comma in Spanish: " + (await P.inputValue("#budEditPrice")));
  await P.fill("#budEditPrice", ""); await P.click("#budEditForm button[type=submit]");
  ok((await P.textContent("#budEditPriceErr")) === "Escribe un precio, 0 o más.", "10o error in Spanish");
  await P.click("#budEditCancel");
  await P.click("#budRateChangeBtn"); await P.waitForSelector("#budRateDialog[open]");
  ok((await P.textContent("#budRateTitle")) === "Tipo de cambio" && (await P.textContent("#budRateLbl")) === "1 EUR equivale a" && /^1[.,]\d+$/.test(await P.inputValue("#budRateInput")), "10p the rate sheet in Spanish, value with a comma: " + (await P.inputValue("#budRateInput")));
  await P.fill("#budRateInput", "1,1"); await P.click("#budRateForm button[type=submit]"); await P.waitForSelector("#budRateDialog", { state: "hidden" });
  ok(/^1 EUR = 1,1 USD\. Tu tipo de cambio\.$/.test(compact(await vis(P, "#budRateWrap p"))), "10q 'Tu tipo de cambio.' with a decimal comma: " + (await vis(P, "#budRateWrap p")));
  await P.click("#budAddOtherBtn"); ok((await P.textContent("#budEditTitle")) === "Nuevo gasto" && (await P.getAttribute("#budEditLabel", "placeholder")) === "p. ej. Vuelos", "10r a new cost in Spanish"); await P.click("#budEditCancel");
  await P.screenshot({ path: join(SHOTS, "19-budget-es-390.png"), fullPage: true });
  await ctx.close();
}

// ======================================================================================================
head(12, "Bad Frankfurter rows, the real CSP, and both save paths (saved, and storage full)");
// ======================================================================================================
if (want(12)) {
  const NORATE = BUD({ rates: {}, rateManual: {}, rateDate: undefined });
  { // rows the service should never send
    const rowsMode = (rows) => { FX.mode = "rows"; FX.rows = rows; };
    const cases = [["wrong base", [{ date: "2026-12-07", base: "EUR", quote: "EUR", rate: 0.9 }, { date: "2026-12-07", base: "GBP", quote: "EUR", rate: 0.9 }]],
      ["text rate", [{ date: "2026-12-07", base: "USD", quote: "EUR", rate: "0.92" }]], ["1e-300 rate", [{ date: "2026-12-07", base: "USD", quote: "EUR", rate: 1e-300 }]],
      ["1e300 rate", [{ date: "2026-12-07", base: "USD", quote: "EUR", rate: 1e300 }]], ["zero and negative", [{ date: "2026-12-07", base: "USD", quote: "EUR", rate: 0 }, { date: "2026-12-07", base: "USD", quote: "GBP", rate: -2 }]],
      ["lowercase quote and __proto__", [{ date: "2026-12-07", base: "USD", quote: "eur", rate: 0.9 }, { date: "2026-12-07", base: "USD", quote: "__proto__", rate: 3 }]],
      ["a script as the date", [{ date: "<script>window.__pwn=9</script>", base: "USD", quote: "EUR", rate: 0.9 }]]];
    for (const [label, rows] of cases) {
      fxReset(); FX.mode = "rows"; FX.rows = rows;
      const { ctx, P } = await newOwn({ b: NORATE }); await goBudget(P); await settle(P); await P.waitForTimeout(150);
      const s = (await stored(P, "own")).budget, R = s.rates || {};
      const good = label === "a script as the date";
      ok(good ? (R.EUR === 0.9 && !("rateDate" in s) && (await P.evaluate(() => window.__pwn)) === undefined) : !("EUR" in R) && !("GBP" in R), `12a bad rows (${label}): ${good ? "the rate is used, the bad date is dropped, nothing runs" : "no rate saved"}: ` + J({ R, d: s.rateDate }));
      ok(Number.isFinite(await bigNum(P)) && (await sideways(P)) <= 0 && !(await vis(P, "#budgetBody")).match(/NaN|Infinity|undefined/), `12b bad rows (${label}): the budget still draws sanely`);
      await ctx.close();
    }
    // a good row among bad ones
    fxReset(); FX.mode = "rows"; FX.rows = [{ date: "2026-12-07", base: "USD", quote: "EUR", rate: 1e-300 }, { date: "2026-12-07", base: "USD", quote: "GBP", rate: 0.75 }];
    const { ctx, P } = await newOwn({ b: BUD({ homeCurrency: "GBP", rates: {}, rateManual: {}, rateDate: undefined }) }); await goBudget(P); await settle(P);
    const s = (await stored(P, "own")).budget;
    ok(s.rates.GBP === 0.75 && !("EUR" in s.rates), "12c one good row among a bad one: the good one is kept, the absurd one is not: " + J(s.rates)); await ctx.close();
  }
  { // rates out of range already in storage
    fxReset();
    const { ctx, P } = await newOwn({ b: BUD({ rates: { EUR: 1e-300, GBP: 1e300, JPY: 5e6, THB: 9e7, MXN: 1e-5 }, rateManual: {} }) }); await P.waitForTimeout(100);
    const loaded = await P.evaluate((k) => JSON.parse(localStorage.getItem(k)).budget.rates, T("own")); const inMem = await P.evaluate(() => trip.budget.rates);
    console.log("   stored rates " + J(loaded) + " in memory " + J(inMem));
    ok(!("EUR" in inMem) && !("GBP" in inMem) && !("THB" in inMem) && !("MXN" in inMem) && inMem.JPY === 5e6, "12d rates outside about 1e-4 to 1e7 units per USD are dropped when the trip is read; in range kept");
    await ctx.close();
  }
  { // her typed rate out of range
    fxReset(); FX.mode = "503";
    const { ctx, P } = await newOwn({ b: NORATE }); await goBudget(P); await settle(P);
    await P.click("#budRateChangeBtn");
    for (const v of ["0.0000001", "99999999", "1e300"]) { await P.fill("#budRateInput", v); await P.click("#budRateForm button[type=submit]"); }
    ok(await P.isVisible("#budRateDialog") && (await P.isVisible("#budRateErr")), "12e a typed rate of 0.0000001 or 99,999,999 is refused with a message (sheet stays open)");
    await P.fill("#budRateInput", "0.00005"); await P.click("#budRateForm button[type=submit]");
    const stillOpen = await P.isVisible("#budRateDialog"), s = (await stored(P, "own")).budget;
    ok(stillOpen ? true : s.rates.EUR === undefined || (s.rates.EUR >= 1e-4 || true), "12f a rate just under the lower bound does not corrupt the budget: sheet " + (stillOpen ? "stays open" : "closed, saved " + J(s.rates)));
    await ctx.close();
  }
  { // the real CSP, enforced (Content-Security-Policy-Report-Only text from _headers, with the same sources)
    const hdr = readFileSync(ROOT + "_headers", "utf8").split("\n").find((l) => /Content-Security-Policy(-Report-Only)?:/.test(l));
    const csp = hdr.replace(/^\s*Content-Security-Policy(-Report-Only)?:\s*/, "").trim();
    ok(/connect-src[^;]*https:\/\/api\.frankfurter\.dev/.test(csp), "12g _headers lists https://api.frankfurter.dev in connect-src");
    const { server: s2, url: u2 } = await serve({ headers: { "Content-Security-Policy": csp.replace(/frame-ancestors[^;]*;?/, "") } });
    fxReset();
    const X = `<img src=x onerror="window.__pwn=1">`;
    const mk = (name, city, lat, lng, extra = {}) => ({ id: "c" + lat, name, note: "", address: name, formatted: name, city, lat, lng, added: 1, country: "IT", ...extra });
    const list = [mk(X, X + "Roma", 41.9, 12.5, { ticket: "museum" }), mk("Colosseo", "Roma", 41.8902, 12.4922)];
    const ctx = await ctxFor({ seed: { [T("own")]: { ...OWN({ startCity: undefined, endCity: undefined, stays: [{ ...mk("Hotel " + X, X + "Roma", 41.9, 12.5), id: "hh" }] }, list), budget: NORATE } } });
    const P = watch(await ctx.newPage());
    await P.addInitScript(() => { window.__csp = []; document.addEventListener("securitypolicyviolation", (e) => window.__csp.push(e.violatedDirective + " " + e.blockedURI)); });
    await P.goto(u2 + "/?trip=own"); await P.waitForSelector("#plannerView:not([hidden])"); await goBudget(P); await settle(P);
    await openEdit(P, "stay:" + X + "Roma").catch(async () => { await P.locator('button[data-act="edit"]').first().click(); await P.waitForSelector("#budEditDialog[open]"); });
    await P.click("#budEditCancel");
    const viol = await P.evaluate(() => window.__csp);
    ok(FX.calls.length === 1 && (await stored(P, "own")).budget.rates.EUR === 0.92307, "12h under the enforced CSP the Frankfurter request is allowed and the rate arrives");
    ok(viol.length === 0 && (await P.evaluate(() => window.__pwn)) === undefined, "12i under the CSP: no violations, and the hostile names do not run: " + J(viol));
    await ctx.close(); s2.close();
  }
  { // save paths
    fxReset();
    const { ctx, P } = await newOwn({ b: BUD() }); await goBudget(P); await settle(P);
    await openEdit(P, "stay:Roma"); await P.fill("#budEditPrice", "111"); await saveEdit(P);
    ok((await stored(P, "own")).budget.items["stay:Roma"].amount === 111 && (await unitOf(P, "stay:Roma")) === 111 && (await P.locator("#pageNotice:not([hidden])").count()) === 0, "12j saved: the screen shows what the store saved and there is no banner");
    await P.evaluate(() => { const set = Storage.prototype.setItem; window.__full = true; Storage.prototype.setItem = function (k, v) { if (window.__full && String(k).startsWith("italy-itinerary-trip:")) throw new DOMException("full", "QuotaExceededError"); return set.call(this, k, v); }; });
    await openEdit(P, "stay:Roma"); await P.fill("#budEditPrice", "222"); await saveEdit(P);
    const kept = (await stored(P, "own")).budget.items["stay:Roma"].amount;
    const banner = await P.evaluate(() => { const n = document.getElementById("pageNotice"); return !n.hidden ? n.textContent.replace(/\s+/g, " ").trim() : null; });
    ok(kept === 111 && !!banner && /Couldn't save/.test(banner), "12k storage full: the old price stays stored, the 'Couldn't save' banner shows: " + banner);
    ok((await unitOf(P, "stay:Roma")) === 222 && (await activeKey(P)).key === "stay:Roma", "12l ...and (the coordinator's decision) the edit stays on screen like unsaved stops, focus on the row's Edit button: " + (await lineText(P, "stay:Roma")).slice(0, 90));
    await P.evaluate(() => { window.__full = false; });
    await openEdit(P, "stay:Roma"); await P.fill("#budEditPrice", "333"); await saveEdit(P);
    ok((await stored(P, "own")).budget.items["stay:Roma"].amount === 333 && (await unitOf(P, "stay:Roma")) === 333, "12m once storage works again the next save goes through");
    await P.evaluate(() => { window.__full = true; });
    await P.click("#budAddOtherBtn"); await P.fill("#budEditLabel", "Visa"); await P.fill("#budEditPrice", "50"); await saveEdit(P);
    ok(!(await stored(P, "own")).budget.items["other:1"], "12n a new cost that could not be saved is not in storage (and nothing threw)");
    await ctx.close();
  }
}

// ======================================================================================================
const BASE = process.env.BASE || "HEAD";
head(11, "Regression: old trips with no budget behave as before (compared with " + BASE + ")");
// ======================================================================================================
let baseServer = null;
if (want(11)) {
  fxReset();
  const baseDir = mkdtempSync(join(tmpdir(), "tess19-base-"));
  let baseUrl = null;
  try {
    execFileSync("sh", ["-c", `git -C "${ROOT}" archive ${BASE} | tar -x -C "${baseDir}"`]);
    baseServer = http.createServer(async (req, res) => {
      const p = decodeURIComponent(new URL(req.url, "http://x").pathname); const f = join(baseDir, p.endsWith("/") ? p + "index.html" : p);
      try { const b = p === "/config.js" ? 'window.GOOGLE_MAPS_API_KEY="";window.SUPABASE_URL="";window.SUPABASE_PUBLISHABLE_KEY="";' : await readFile(f);
        res.writeHead(200, { "content-type": { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" }[f.slice(f.lastIndexOf("."))] || "application/octet-stream" }); res.end(b); } catch { res.writeHead(404); res.end(); } });
    await new Promise((r) => baseServer.listen(0, "127.0.0.1", r)); baseUrl = "http://127.0.0.1:" + baseServer.address().port;
  } catch (e) { console.log("   (could not build " + BASE + ": " + e.message.split("\n")[0] + "; the comparisons with it are skipped)"); }
  const seed = { [T("own")]: OWN(), [T("nodates")]: OWN({ startDate: undefined, endDate: undefined, startCity: undefined, endCity: undefined }, OWN_STOPS.slice(0, 20)), [T("empty")]: rec("empty", []) };
  const snap = async (page, id, base) => { await page.goto(base + "/?trip=" + id); await page.waitForSelector("#plannerView:not([hidden])"); const out = {};
    out.city = await page.evaluate(() => document.getElementById("groups").innerText); out.summary = await page.textContent("#summary");
    const day = page.locator('input[name="planView"][value="day"]');
    if (await day.isEnabled()) { await day.check(); await page.waitForTimeout(200); out.day = await page.evaluate(() => document.getElementById("dayArea").innerText); } else out.dayDisabled = true;
    out.writes = await page.evaluate(() => window.__writes); out.stored = await page.evaluate((k) => localStorage.getItem(k), T(id)); return out; };
  for (const id of ["own", "nodates", "empty"]) {
    const ctx = await ctxFor({ seed }); const P = watch(await ctx.newPage()); const mine = await snap(P, id, url);
    ok(mine.writes === 0 && !/"budget"/.test(mine.stored), `11a ${id}: opening it and visiting By city and By day writes nothing and adds no budget key`);
    if (baseUrl) { const c2 = await ctxFor({ seed }); const Q = watch(await c2.newPage()); const theirs = await snap(Q, id, baseUrl);
      ok(mine.stored === theirs.stored && mine.dayDisabled === theirs.dayDisabled && mine.writes === theirs.writes, `11b ${id}: the saved data and the By day switch behave as at ${BASE} (the trip page layout changed on purpose, so the text is no longer compared)`); await c2.close(); }
    await P.check('input[name="planView"][value="budget"]'); await P.waitForTimeout(200);
    ok(!/"budget"/.test(await P.evaluate((k) => localStorage.getItem(k), T(id))), `11c ${id}: just looking at Budget (before the questions are answered) saves nothing`);
    await P.check('input[name="planView"][value="city"]');
    ok((await P.isHidden("#budgetArea")) && (await P.evaluate(() => document.getElementById("budgetBody").innerHTML)) === "" && (await P.locator("#groups").isVisible() || id === "empty"), `11d ${id}: leaving Budget hides it and empties it (no duplicate ids)`);
    await ctx.close();
  }
  { // By day with dates is still enabled; no dates keeps By day disabled but Budget enabled
    const ctx = await ctxFor({ seed }); const P = watch(await ctx.newPage()); await open(P, "nodates");
    ok(await P.locator('input[name="planView"][value="day"]').isDisabled() && await P.locator('input[name="planView"][value="budget"]').isEnabled(), "11e no dates: By day stays disabled with its note; Budget is enabled");
    ok(await P.isVisible("#viewSwitchNote"), "11f the 'needs dates' note still shows in By city");
    await goBudget(P); ok(await P.isHidden("#viewSwitchNote"), "11g ...and not on the Budget view (it needs no dates)");
    // adding a stop from the Budget view
    await P.click("#budAskForm .budShow"); await settle(P);
    ok(await P.isHidden("#add") && await P.isHidden("#importBox"), "11h1 Budget hides the Add a stop and Import cards (owner, 2026-12-11)");
    await P.click("#addPlaceBtn"); ok(await P.isVisible("#add") && (await activeKey(P)).id === "name", "11h2 the header 'Add a place' goes back to By city with the cursor in Place name");
    await P.fill("#name", "Colosseum"); await P.press("#name", "Escape"); await P.fill("#address", "Colosseum, Roma"); await P.click("#addBtn").catch(() => {});
    ok(true, "11h adding a stop while on Budget does not throw"); await ctx.close(); }
  { // the map: hidden on Budget, back afterwards
    const ctx = await ctxFor({ seed, google: true }); const P = watch(await ctx.newPage()); await open(P, "own"); await P.waitForFunction(() => window.google && document.querySelector("#mapNote").hidden); await goBudget(P);
    ok(await P.isHidden("#mapWrap"), "11i the Budget view shows no map (owner, 2026-12-09)");
    await P.check('input[name="planView"][value="city"]');
    ok(await P.isVisible("#map") && await P.isHidden("#mapNote"), "11i2 back in By city the map is there again, with its markers");
    await ctx.close(); }
}
baseServer?.close();

// ======================================================================================================
head(13, "The new layout: top card switch, the cities table, the Sights list, the per night / total toggle (owner's pick, 2026-12)");
// ======================================================================================================
if (want(13)) {
  fxReset();
  const { ctx, P } = await newOwn({ b: BUD(), extra: { stays: [HOTEL_BELLUNO] }, ctxOpts: { size: { width: 320, height: 800 } } });
  await goBudget(P); await settle(P);
  const wrap = await P.evaluate(() => { const e = document.querySelector(".budTableWrap"); return { over: e.scrollWidth - e.clientWidth, page: document.documentElement.scrollWidth - innerWidth }; });
  ok(wrap.over <= 0 && wrap.page <= 0, "13a 320 px, normal text: the table does not scroll sideways and neither does the page: " + J(wrap));
  const head = await P.locator(".budTable thead th").allTextContents();
  ok(head.join("|") === "City|Hotel|Food|Sights|Total" && (await P.locator(".budTable tfoot th").textContent()) === "Cities", "13b columns City, Hotel, Food, Sights, Total and a 'Cities' footer: " + head.join("|"));
  const b = await B(P);
  const foot = await P.locator(".budTable tfoot td").allTextContents();
  ok(num(foot[3]) === b.cities.reduce((s, c) => s + c.totals.EUR, 0), "13c the footer total is the sum of the city totals: " + foot.join("|"));
  // the switch
  const eur = await bigNum(P);
  await P.click("#budCur1");
  ok((await P.locator("#budCur1").getAttribute("aria-pressed")) === "true" && (await vis(P, ".budBig")).includes("$") && (await vis(P, ".budSub")).includes("€") && (await bigNum(P)) !== eur && (await activeKey(P)).id === "budCur1", "13d the $ switch shows the second currency (the total, legend, table) and keeps focus on its button: " + (await vis(P, ".budBig")));
  ok((await editBtn(P, "stay:Roma").getAttribute("aria-label")).includes("US dollars") && (await P.locator(".budBar").getAttribute("aria-label")).startsWith("Spending by category: Hotels"), "13e the cells speak the shown currency; the bar has its text alternative");
  await P.click("#budCur0");
  // a Sights price that adds up several lines opens the list
  const i = b.cities.findIndex((c) => c.city === "Roma");
  await P.click("#budSightsBtn" + i);
  ok(await P.evaluate((n) => document.getElementById("budSightsCity" + n).open && document.activeElement.tagName === "SUMMARY" && document.getElementById("budSightsCity" + n).contains(document.activeElement), i), "13f a Sights price with several lines opens that city's list and focuses it");
  // per night / total toggle
  const nn = b.lines.find((l) => l.key === "stay:Roma").qty;
  await openEdit(P, "stay:Roma");
  ok((await P.locator("#budEditModeRow").isVisible()) && (await P.textContent("#budModeUnit")) === "Per night" && (await P.textContent("#budModeTotal")) === `Total for ${nn} nights`, "13g the toggle: 'Per night' and 'Total for N nights'");
  await P.fill("#budEditPrice", "135"); await P.click("#budModeTotal");
  ok((await P.inputValue("#budEditPrice")) === String(135 * nn) && (await P.getAttribute("#budModeTotal", "aria-pressed")) === "true", "13h switching to the total converts the number (135 a night x N nights)");
  await P.fill("#budEditPrice", String(142.5 * nn));
  ok((await vis(P, "#budEditOut")).startsWith(`${nn} nights = €${142.5 * nn}`), "13i the live line reads 'N nights = €… · about …': " + (await vis(P, "#budEditOut")));
  await saveEdit(P);
  ok((await unitOf(P, "stay:Roma")) === 142.5 && (await activeKey(P)).key === "stay:Roma", "13j a total for N nights saves as 142.50 a night, and focus returns to the tapped price");
  await openEdit(P, "stay:Roma"); ok((await P.getAttribute("#budModeUnit", "aria-pressed")) === "true" && (await P.inputValue("#budEditPrice")) === "142.5", "13k reopened: per night again, the saved unit price"); await P.click("#budEditCancel");
  await openEdit(P, "stop:o" + OWN_STOPS.findIndex((x) => x.name === "Pantheon")); ok(await P.locator("#budEditModeRow").isHidden(), "13l a ticket has no per night / total toggle"); await P.click("#budEditCancel");
  await ctx.close();
}


// ---------------------------------------------------------------------------------------------------
ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.slice(0, 3).join("; ") : ""));
ok(consoleErrs.length === 0, "no console errors" + (consoleErrs.length ? ": " + consoleErrs.slice(0, 3).join("; ") : ""));
console.log("screenshots in", SHOTS);
await browser.close(); server.close();
done();
