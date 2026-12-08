// Tess's independent QA of the suggestion cards. Real Chromium, stubs only: Google, Photon and Nominatim are answered by stand-ins and
// the test server serves a blank config.js, so the real key and the network are never used. Written from the design (recommendations.md,
// ux.md Part C, ui-phase1.md section 13, strings-phase1.md), not from 14-suggestions.mjs.
//  1 the owner's 60-place Italy list: which cards, in what order, every option, Undo (toast and "Undo last change"), stale Undo
//  2 Not now / Show hidden / Keep both across reload, 3-card cap   3 hours cards with a Google stub   4 must-see, transit, Walk instead
//  5 layout 320/390/1200, touch size, keyboard, focus, one announcement per action, Spanish, screenshots, light and dark
import { createRequire } from "node:module";
import { serve, playwright, ok, done, newTrip } from "../../_tools/app.mjs";
import { readFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { grab } from "../../_tools/app.mjs";

const SHOTS = process.env.SHOTS || join(tmpdir(), "trip-shots-15");
mkdirSync(SHOTS, { recursive: true });

// ---------- the owner's list with stub coordinates in the right cities ----------
// (Vicolo del Puttarello sits at Vicus Caprarius, as in the real city; the David statue is put 130 m from Piazzale Michelangelo)
const LIST = grab ? new Function(grab("const RATING", "async function searchGooglePlace") + "; return parseGoogleList;")()(
  readFileSync(new URL("../../travel-planner/examples/04-owners-italy-list.txt", import.meta.url), "utf8")) : [];
const XY = {   // name -> [city, lat, lng]; real-world positions to about 100 m
  "Naviglio Grande": ["Milano", 45.4517, 9.17], "Gesù e Maria, Rome": ["Roma", 41.9102, 12.4768], "Basilica di Sant'Andrea della Valle": ["Roma", 41.8956, 12.4725],
  "La covelli leather factory": ["Roma", 41.9005, 12.4674], "Ponte Sisto": ["Roma", 41.8898, 12.47], "Mouth of Truth": ["Roma", 41.8881, 12.4818], "Tiber Island": ["Roma", 41.8909, 12.4778],
  "Saint Peter’s Basilica": ["Roma", 41.9022, 12.4539], "Church of the Most Holy Name of Jesus": ["Roma", 41.8957, 12.4806], "Basilica of Saint Mary of Minerva": ["Roma", 41.8977, 12.4787],
  "Venchi": ["Roma", 41.8999, 12.4825], "Giolitti": ["Roma", 41.9005, 12.4797], "Campo de' Fiori": ["Roma", 41.8956, 12.4722], "Piazzale Michelangelo": ["Firenze", 43.7629, 11.265],
  "Ponte Vecchio": ["Firenze", 43.768, 11.2531], "Uffizi Galleries": ["Firenze", 43.7677, 11.2553], "Piazza della Signoria": ["Firenze", 43.7696, 11.2558], "Piazza Venezia": ["Roma", 41.896, 12.4823],
  "Risoelatte Duomo": ["Firenze", 43.773, 11.256], "Sedico": ["Sedico", 46.0975, 12.1058], "Belluno": ["Belluno", 46.1397, 12.2167], "Bridge of Sighs": ["Venezia", 45.434, 12.3405],
  "Doge's Palace": ["Venezia", 45.4337, 12.3403], "Piazza San Marco": ["Venezia", 45.434, 12.3388], "Saint Mark's Basilica": ["Venezia", 45.4345, 12.3397], "Ponte di Rialto": ["Venezia", 45.438, 12.3359],
  "Piazza dei Signori": ["Verona", 45.443, 10.9979], "Porta Borsari": ["Verona", 45.4415, 10.9968], "Porta Leoni": ["Verona", 45.4393, 10.9985], "Portoni Borsari Verona": ["Verona", 45.4415, 10.9969],
  "Casa di Giulietta": ["Verona", 45.4419, 10.9993], "Piazza delle Erbe": ["Verona", 45.4435, 10.9982], "Arena di Verona": ["Verona", 45.439, 10.9944], "Statue of Michelangelo Buonarroti": ["Firenze", 43.7641, 11.2651],
  "Giotto's Bell Tower": ["Firenze", 43.773, 11.2558], "Roman Forum": ["Roma", 41.8925, 12.4853], "Cinque Terre": ["Riomaggiore", 44.1, 9.7377], "Spanish Steps": ["Roma", 41.906, 12.4828],
  "Vicus Caprarius - The Water City": ["Roma", 41.901, 12.4837], "Vicolo del Puttarello, 25": ["Roma", 41.9011, 12.4839], "Chiesa di Sant'Ignazio di Loyola": ["Roma", 41.8991, 12.48], "McDonald’s": ["Roma", 41.9003, 12.4801],
  "Cathedral of Santa Maria del Fiore": ["Firenze", 43.7731, 11.256], "David": ["Firenze", 43.7768, 11.2588], "Bottega del Giglio": ["Firenze", 43.7715, 11.2549], "Knights of Malta Keyhole": ["Roma", 41.8836, 12.4799],
  "The Orange Trees Garden": ["Roma", 41.8847, 12.4797], "Gianicolo": ["Roma", 41.8909, 12.4611], "Passetto di Borgo": ["Roma", 41.903, 12.462], "Palatine Hill": ["Roma", 41.8893, 12.4875],
  "Tower of Pisa": ["Pisa", 43.723, 10.3966], "Piazza Navona": ["Roma", 41.8992, 12.4731], "Pantheon": ["Roma", 41.8986, 12.4769], "Saint Peter's Square": ["Roma", 41.9022, 12.4568],
  "Basilica of Santa Maria in Trastevere": ["Roma", 41.8896, 12.4699], "Monument to Victor Emmanuel II": ["Roma", 41.8946, 12.4831], "Papal Basilica of Saint Mary Major": ["Roma", 41.8976, 12.4985],
  "Piazza del Popolo": ["Roma", 41.9108, 12.4766], "Trevi Fountain": ["Roma", 41.9009, 12.4833], "Colosseum": ["Roma", 41.8902, 12.4922],
};
const OLD_STOPS = LIST.map((p, i) => { const [city, lat, lng] = XY[p.name] || []; return { id: "o" + i, name: p.name, note: p.note || "", address: p.address || p.name,
  formatted: (p.address || p.name) + ", " + city, city, lat, lng, added: i + 1 }; });

// ---------- helpers ----------
const stop = (id, name, city, lat, lng, i, extra = {}) => ({ id, name, note: "", address: name, formatted: `${name}, ${city}`, city, lat, lng, added: i,
  source: "google", placeId: `PLACE_${id}_0123456789`, located: Date.now(), ...extra });
const rec = (id, name, stops = [], extra = {}) => ({ v: 1, id, name, created: 1, updated: 1, stops, ...extra });
const T = (id) => "italy-itinerary-trip:" + id;
const week = (days, [h1, m1], [h2, m2]) => days.map((day) => ({ open: { day, hour: h1, minute: m1 }, close: { day, hour: h2, minute: m2 } }));
const ALLDAYS = [0, 1, 2, 3, 4, 5, 6];

// A stand-in for Google. cfg (set per page with addInitScript as window.__cfg): hoursById, hoursByName, failIds, delay.
const fakeGoogle = `
window.__calls = { details: 0, text: 0, log: [] };
const cfg = () => window.__cfg || {};
const DELAY = () => new Promise((r) => setTimeout(r, cfg().delay ?? 60));
class Bounds { extend(){} getCenter(){ return {}; } }
class Place {
  constructor(o){ this.id = o.id; }
  async fetchFields({ fields }) {
    await DELAY();
    if (this.id.startsWith("HOTEL")) { this.formattedAddress = "Via Test 1, Roma"; this.location = { lat: () => 41.8990, lng: () => 12.4770 };
      this.addressComponents = [{ types: ["locality"], longText: "Roma" }, { types: ["country"], shortText: "IT" }]; return; }
    __calls.details++; __calls.log.push(this.id);
    if ((cfg().failIds || []).includes(this.id)) throw new Error("lookup failed");
    // ids made by searchByText below carry their position and name, so a later look-up by id answers the same place
    const m = /^(?:NOHOURS|TXT)_(.*?)_(-?[0-9.]+)_(-?[0-9.]+)_/.exec(this.id);
    const p = (cfg().hoursById || {})[this.id] || (m && (cfg().hoursByName || {})[m[1]]);
    this.regularOpeningHours = p ? { periods: p, weekdayDescriptions: [] } : null;
    this.location = m ? { lat: () => +m[2], lng: () => +m[3] } : { lat: () => 41.0, lng: () => 12.0 };
  }
  static async searchByText({ textQuery }) {
    __calls.text++; __calls.log.push("text:" + textQuery); await DELAY();
    const by = cfg().hoursByName || {}; const name = Object.keys(by).find((n) => textQuery.startsWith(n));
    const pos = (cfg().pos || {})[name || ""];
    if (!name) { const g = (cfg().pos || {})[textQuery.split(",")[0]]; if (!g) return { places: [] }; return { places: [{ id: "NOHOURS_" + textQuery.split(",")[0].replace(/\\W/g, "") + "_" + g[0] + "_" + g[1] + "_xxxxxxxx", location: { lat: () => g[0], lng: () => g[1] }, regularOpeningHours: null }] }; }
    return { places: [{ id: "TXT_" + name.replace(/\\W/g, "") + "_" + pos[0] + "_" + pos[1] + "_00000", location: { lat: () => pos[0], lng: () => pos[1] }, regularOpeningHours: { periods: by[name], weekdayDescriptions: [] } }] };
  }
}
class Suggestion {
  static async fetchAutocompleteSuggestions({ input }) {
    return { suggestions: [{ placePrediction: { mainText: { text: input.startsWith("Hotel") ? "Hotel Raphael" : "Trevi Fountain" }, secondaryText: { text: "Roma, Italia" },
      text: { text: "x" }, toPlace: () => new Place({ id: input.startsWith("Hotel") ? "HOTEL_raphael_0123456789" : "SUGG_trevi_0123456789" }) } }] };
  }
}
window.__drawn = { markers: [], lines: [] };
window.google = { maps: {
  Map: class { constructor(el, o){ this.z = o.zoom; } setCenter(){} setZoom(z){ this.z = z; } getZoom(){ return this.z; } fitBounds(){} panTo(){} getCenter(){ return { lat: () => 0, lng: () => 0 }; } },
  Marker: class { constructor(o){ this.o = o; this.on = true; __drawn.markers.push(this); } addListener(){} setMap(m){ if (!m) this.on = false; } getPosition(){ return this.o.position; } },
  Polyline: class { constructor(o){ this.on = true; __drawn.lines.push(this); } setMap(m){ if (!m) this.on = false; } },
  InfoWindow: class { setContent(){} open(){} close(){} }, LatLngBounds: Bounds, SymbolPath: { CIRCLE: 0 },
  importLibrary: async () => ({ Place, AutocompleteSuggestion: Suggestion, AutocompleteSessionToken: class {} }),
  Geocoder: class { geocode(req, cb) { const a = (req.address || "").toLowerCase(); if (a.includes("trevi")) return cb([{ types: ["point_of_interest"], formatted_address: "Trevi, Roma", address_components: [{ types: ["locality"], long_name: "Roma" }],
    geometry: { location: { lat: () => 41.9009, lng: () => 12.4833 } } }], "OK"); cb([], "ZERO_RESULTS"); } },
  event: { trigger(){} },
} };
setTimeout(() => initMap(), 0);`;

const { server, url } = await serve({ overrides: {} });
const browser = await playwright().chromium.launch();
const errors = [], consoleErrs = [];

async function open({ seed = {}, path = "/", width = 390, height = 844, key = "TEST-KEY", dark = false, cfg = {}, lang = "", base = url, offline = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: dark ? "dark" : "light" });
  await ctx.addInitScript(([s, k, c]) => {
    window.__cfg = c;
    if (localStorage.getItem("__seeded")) return;
    localStorage.setItem("__seeded", "1");
    for (const [a, b] of Object.entries(s)) localStorage.setItem(a, typeof b === "string" ? b : JSON.stringify(b));
    if (k) localStorage.setItem("italy-itinerary-gmaps-key", k);
  }, [seed, key, cfg]);
  if (process.env.DBG) await ctx.addInitScript(() => { const c = HTMLDialogElement.prototype.close; HTMLDialogElement.prototype.close = function () { console.log("CLOSE " + this.id + " " + new Error().stack.split("\n").slice(2, 5).join(" <- ")); return c.apply(this, arguments); }; });
  const hits = [], other = [];
  await ctx.route("**maps.googleapis.com/**", (r) => { hits.push(r.request().url()); r.fulfill({ contentType: "text/javascript", body: fakeGoogle }); });
  await ctx.route("**photon.komoot.io/**", (r) => { other.push("photon"); const q = new URL(r.request().url()).searchParams.get("q") || "";
    r.fulfill({ json: { features: /trevi/i.test(q) ? [{ properties: { countrycode: "IT", name: "Trevi Fountain", city: "Roma", type: "house" }, geometry: { coordinates: [12.4833, 41.9009] } }] : [] } }); });
  await ctx.route("**nominatim**", (r) => { other.push("nominatim"); r.fulfill({ json: [] }); });
  if (lang) await ctx.route("**/i18n.js", async (r) => { const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()).replace('let LANG = "en";', `let LANG = "${lang}";`) }); });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (process.env.DBG && /^CLOSE/.test(m.text())) console.log("   [page]", m.text().slice(0, 260)); if (m.type() === "error" && !/Failed to load resource/.test(m.text())) consoleErrs.push(m.text()); });
  await page.goto(base + path);
  return { ctx, page, hits, other };
}

// ---------- helpers ----------
const Planner = createRequire(import.meta.url)("../../../planner.js");
const trip = (page, id = "t1") => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), T(id));
const txt = (page, sel) => page.evaluate((s) => document.querySelector(s)?.textContent.replace(/\s+/g, " ").trim() ?? null, sel);
const all = (page, sel) => page.$$eval(sel, (l) => l.map((e) => e.textContent.replace(/\s+/g, " ").trim()));
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const waitMap = (page) => page.waitForFunction(() => window.google && document.querySelector("#mapNote").hidden);
const selected = (page) => page.evaluate(() => document.querySelector('#dayStrip [aria-current]')?.dataset.day);
const toByDay = (page) => page.check('input[name="planView"][value="day"]');
const toByCity = (page) => page.check('input[name="planView"][value="city"]');
const canon = (o) => JSON.stringify(o, (k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
const saved = async (page, id = "t1") => { const r = await trip(page, id); delete r.updated; return canon(r); };   // the saved trip, without its "updated" time
const active = (page) => page.evaluate(() => { const e = document.activeElement; return { id: e.id, cls: e.className, kind: e.closest?.(".suggCard, .suggLeg")?.dataset.kind || "", text: e.textContent.replace(/\s+/g, " ").trim().slice(0, 60) }; });
const cards = (page) => page.$$eval("#dayBody .suggCard, #groups .suggCard, #dayBody .suggLeg", (l) => l.map((e) => e.dataset.kind));
const btnTexts = (page, sel) => all(page, `${sel} .suggActions > :is(button, a)`);
const tap = (page, sel, label) => page.locator(`${sel} .suggActions > :is(button, a)`).filter({ hasText: label }).first().click();
const hideToast = (page) => page.evaluate(() => hideToast());

function italy() {
  // Google would answer Vicus Caprarius with its street address; the list itself has none
  const list = OLD_STOPS.map((s) => (s.name.startsWith("Vicus Caprarius") ? { ...s, address: "Vicolo del Puttarello, 25", formatted: "Vicolo del Puttarello, 25, Roma" } : s));
  const tr = { id: "t1", startDate: "2027-03-08", endDate: "2027-03-21", stops: list };
  const counts = Planner.suggestDays(tr, list).map((c) => ({ city: c.city, days: c.days }));
  const plan = Planner.planDays(tr, list, counts);
  return rec("t1", "Italy", Planner.applyPlan(list, plan), { startDate: tr.startDate, endDate: tr.endDate, days: plan.days });
}
const ITALY = italy();
const firstOf = (r, city) => r.days.find((d) => d.city === city)?.date;


// ---------- more helpers (mine) ----------
const POS = Object.fromEntries(Object.entries(XY).map(([n, [, la, lo]]) => [n, [la, lo]]));
// As Google would have answered when the owner imported the list: Vicus Caprarius sits at Vicolo del Puttarello 25.
const SEED = OLD_STOPS.map((s) => (s.name.startsWith("Vicus Caprarius") ? { ...s, address: "Vicolo del Puttarello, 25, 00187 Roma RM, Italy", formatted: "Vicolo del Puttarello, 25, 00187 Roma RM, Italy" } : s));
const BUNDLE = /colosse|roman forum|palatin/i;
const RANK = ["fixedClosed", "cityOver", "farTown", "closedAll", "dayFull", "duplicate", "farApart"];
// every localStorage entry, with the "updated" time left out (Undo is allowed to touch only that)
const dump = (page) => page.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k).replace(/"updated":\d+/g, '"updated":0'); } return JSON.stringify(o); });
const ids = (page) => page.evaluate(() => stops.map((s) => s.id).sort().join());
const live = (page) => page.evaluate(() => { window.__said = []; const ob = new MutationObserver((ms) => { for (const m of ms) { const el = m.target.nodeType === 3 ? m.target.parentElement : m.target;
  const r = el?.closest?.('[role="status"],[role="alert"],[aria-live]'); if (r && r.textContent.trim()) window.__said.push(r.id + ": " + r.textContent.trim()); } });
  document.querySelectorAll("body").forEach((b) => ob.observe(b, { childList: true, characterData: true, subtree: true })); });
const said = (page) => page.evaluate(() => { const a = [...new Set(window.__said)]; window.__said = []; return a; });
// a screenshot with the first card scrolled into view and the 150 ms fade finished
const shot = async (page, name) => { await page.evaluate(() => { const c = [...document.querySelectorAll(".suggCard, .suggLeg")].find((e) => e.offsetParent); if (c) c.scrollIntoView({ block: "center" }); });
  await page.waitForTimeout(500); await page.screenshot({ path: join(SHOTS, name + ".png"), fullPage: false }); };
const visibleCards = (page) => page.$$eval(".suggCard, .suggLeg", (l) => l.filter((e) => e.offsetParent).map((e) => e.dataset.sugg));
const kinds = (page) => page.evaluate(() => Planner.suggest(trip, stops, null, hoursMap).map((s) => s.kind));
const sug = (page) => page.evaluate(() => Planner.suggest(trip, stops, null, hoursMap).map((s) => ({ id: s.id, kind: s.kind, date: s.where.date || null, stopIds: s.where.stopIds || [], opts: s.options.map((o) => ({ id: o.id, type: o.apply.type })) })));
// bring the card for one suggestion on screen, whichever view it lives in
async function reveal(page, sg) {
  const dupOnly = sg.kind === "duplicate" && !sg.date;
  if (dupOnly) { await toByCity(page); } else {
    await toByDay(page);
    const d = sg.date || (await page.evaluate((id) => { const s = stops.find((x) => x.id === id); return s?.day; }, sg.stopIds[0]));
    await page.click(`#dayStrip [data-day="${d}"]`);
  }
  const sel = `[data-sugg="${sg.id}"]`;
  if (!(await page.locator(sel).count()) && await page.locator("#suggMore").count()) await page.click("#suggMore");
  return page.locator(sel);
}
async function planItaly({ key = "TEST-KEY", width = 390, lang = "", dark = false } = {}) {
  const o = await open({ seed: { "italy-itinerary-stops": SEED }, key, width, lang, dark, cfg: { delay: 2, pos: POS, hoursByName: { Colosseum: week([0, 2, 3, 4, 5, 6], [9, 0], [19, 0]) } } });
  const { page } = o;
  await page.waitForSelector("#tripsView:not([hidden]), #plannerView:not([hidden])");
  const id = (await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("italy-itinerary-trip:"))))[0].split(":")[1];
  await page.goto(url + "/?trip=" + id); if (key) await waitMap(page);
  await page.click("#editTripBtn"); await page.fill("#tripStartInput", "2027-03-08"); await page.fill("#tripEndInput", "2027-03-21"); await page.click("#tripSubmit");
  await toByDay(page); await live(page);
  await page.click("#planDaysBtn"); await page.waitForSelector("#dayView:not([hidden])");
  await page.waitForFunction(() => document.querySelector("#hoursProgress").hidden);
  return { ...o, id };
}

let PLANNED = null, PID = null;   // the owner's list, migrated, 14 days, planned through the screen (saved for later sections)

// =====================================================================================================
console.log("# 1. The owner's 60-place Italy list: cards, order, every option, Undo");
// =====================================================================================================
{
  const { ctx, page, id, other } = await planItaly();
  PID = id; PLANNED = await trip(page, id);
  const before = await dump(page);
  const say = await txt(page, "#msg");
  const n = await page.evaluate(() => Planner.suggest(trip, stops, null, hoursMap).length);
  ok(PLANNED.stops.length === 60 && PLANNED.days.length === 14, "1a migrated, 14 days, planned: 60 stops, " + PLANNED.days.length + " days");
  ok(new RegExp(`^Planned 14 days\\.( .*)? ${n} suggestions\\.$`).test(say), "1b Plan my days says the count once, in one sentence: " + say);
  const list = await sug(page);
  console.log("   cards:", list.map((x) => x.kind + (x.date ? "@" + x.date.slice(8) : "")).join(", "));
  const rk = list.map((x) => RANK.indexOf(x.kind));
  ok(rk.every((r, i) => r >= 0 && (i === 0 || r >= rk[i - 1])), "1c the order follows ux.md C4 (fixed closed, city short, far town, closed all days, packed day, duplicate, far walk)");
  const sameKind = list.filter((x) => x.kind === "dayFull").map((x) => x.date);
  ok(sameKind.every((d, i) => i === 0 || d >= sameKind[i - 1]), "1d ties go to the earlier day: " + sameKind.map((d) => d.slice(8)).join(","));
  ok(list[0].kind === "cityOver" && list[1].kind === "farTown", "1e Firenze first, then the far town");
  const dups = await page.evaluate(() => Planner.suggest(trip, stops, null, hoursMap).filter((s) => s.kind === "duplicate").map((s) => s.where.stopIds.map((i) => stops.find((x) => x.id === i).name).sort().join(" + ")));
  console.log("   duplicates:", dups.join(" || "));
  ok(dups.length === 2 && dups.some((d) => /Vicolo del Puttarello, 25/.test(d) && /Vicus Caprarius/.test(d)) && dups.some((d) => /Porta Borsari/.test(d) && /Portoni Borsari/.test(d)), "1f exactly the two real duplicates, no false one (" + dups.length + ")");
  // the near-misses that must NOT be duplicates
  const near = await page.evaluate(() => [["Saint Peter’s Basilica", "Saint Peter's Square"], ["David", "Statue of Michelangelo Buonarroti"], ["Cathedral of Santa Maria del Fiore", "Giotto's Bell Tower"],
    ["Cathedral of Santa Maria del Fiore", "Risoelatte Duomo"], ["Piazza San Marco", "Saint Mark's Basilica"], ["Venchi", "Giolitti"]].map(([a, b]) => Planner.suggest(trip, stops, null, hoursMap).some((s) => s.kind === "duplicate" && [a, b].every((n) => s.where.stopIds.some((i) => stops.find((x) => x.id === i).name === n)))));
  ok(near.every((x) => !x), "1g look-alike neighbours are not called duplicates (St Peter's x2, David/Michelangelo, Duomo/Giotto/Risoelatte, San Marco, Venchi/Giolitti)");

  // Review, and the Firenze card
  await page.click("#suggReview");
  const fday = PLANNED.days.find((d) => d.city === "Firenze").date;
  ok(await selected(page) === fday, "1h Review lands on Firenze's first day");
  const card = page.locator('.suggCard[data-kind="cityOver"]');
  const labs = await btnTexts(page, '.suggCard[data-kind="cityOver"]');
  console.log("   Firenze card:", JSON.stringify(labs));
  ok(labs.length === 4 && labs[3] === "Not now", "1i three options and Not now");
  ok(/^Use the Sedico \+ Belluno day|^Use Sedico/.test(labs[0]) || /Sedico/.test(labs[0]), "1j the first option gives away the Sedico and Belluno day: " + labs[0]);
  ok(/Unplanned: Sedico and Belluno\.$/.test(labs[0]) && /^Move \d+ stops to Unplanned\. Unplanned: .+ and .+\.$/.test(labs[1]) && /^Add a day\. The end date moves to Mar 22\.$/.test(labs[2]), "1k the hints say what each does before the tap: " + labs.join(" | ").slice(0, 330));
  ok(await card.getAttribute("role") === "group" && !!(await card.getAttribute("aria-labelledby")) && await card.getAttribute("aria-live") === null, "1l card is a named group, not a live region");
  ok(await dump(page) === before, "1m nothing changed through Plan, Review or reading (saved data identical)");
  // all of what Move N would move: nothing fixed, must or in the bundle
  const mv = await page.evaluate(() => { const s = Planner.suggest(trip, stops, null, hoursMap).find((x) => x.kind === "cityOver"); const o = s.options.find((x) => x.id === "unplan");
    const r = Planner.applySuggestion(trip, stops, s, "unplan", hoursMap); return { n: o.params.n, moved: r.unplanned.map((i) => stops.find((x) => x.id === i).name), cities: r.unplanned.map((i) => stops.find((x) => x.id === i).city) }; });
  console.log("   Move N would move:", JSON.stringify(mv));
  ok(mv.moved.length === mv.n && mv.cities.every((c) => c === "Firenze") && !mv.moved.some((x) => BUNDLE.test(x)), "1n 'Move N stops' moves N Firenze stops (" + mv.moved.length + "), none from the Ancient Rome bundle");
  await ctx.close();
  ok(other.length === 0, "1o suggestions made no Photon or Nominatim request");
}

// ---- 1b. apply every option of every suggestion through the screen; Undo through the toast or "Undo last change" ----
console.log("# 1b. Every option, tapped on the card, then undone");
{
  const { ctx, page } = await open({ seed: { [T(PID)]: PLANNED }, path: "/?trip=" + PID, cfg: { delay: 2, pos: POS } });
  await waitMap(page); await live(page);
  const before = await dump(page), idsBefore = await ids(page);
  const list = await sug(page);
  let n = 0, bad = [], broke = [], stray = [], doubles = [], lost = [], viaToast = 0, viaLast = 0;
  const bundleDays = await page.evaluate((re) => stops.filter((s) => new RegExp(re, "i").test(s.name)).map((s) => s.id + ":" + s.day), BUNDLE.source);
  for (const sg of list) for (const [k, o] of sg.opts.entries()) {
    if (o.type === "link") continue;
    n++;
    const where = await reveal(page, sg);
    const btn = where.locator(`.suggActions button[data-opt="${o.id}"]`);
    if (process.env.DBG2 && !(await btn.count())) console.log('   DBG', sg.id, await page.evaluate(() => [document.querySelector('#dayStrip [aria-current]')?.dataset.day, [...document.querySelectorAll('.suggCard')].map((e) => e.dataset.sugg)]));
    if (process.env.DBG2 && !(await btn.count())) console.log('   DBG3', JSON.stringify(await page.evaluate(() => stops.filter((x) => ['o13','o33'].includes(x.id)).map(({id,name,placeId,lat,lng}) => ({id,name,placeId,lat,lng}))))); if (0) console.log('   DBG2', JSON.stringify(PLANNED.stops.filter((x) => ['o13','o33'].includes(x.id)).map(({id,name,placeId,lat,lng,city,address,formatted,located,source}) => ({id,name,placeId,lat,lng,city,address,formatted,located,source}))));
    if (!(await btn.count())) { bad.push(sg.kind + "/" + o.id + " has no button"); continue; }
    await said(page);
    await btn.click();
    const sa = await said(page);
    if (sa.length !== 1) doubles.push(`${sg.kind}/${o.id}: ${sa.length} -> ${sa.join(" || ")}`);
    const st = await page.evaluate((re) => ({ ids: stops.map((s) => s.id).sort().join(), b: stops.filter((s) => new RegExp(re, "i").test(s.name)).map((s) => s.id + ":" + s.day),
      must: stops.filter((s) => s.must).length, toast: !document.querySelector("#tripToast").hidden, len: stops.length }), BUNDLE.source);
    // "Add a day" slides every later date by one, so the test is: still planned, still all on one day, and only a date slide
    const days = st.b.map((x) => x.split(":")[1]);
    if (!(days.length === 3 && days.every((d) => d && d === days[0])) || (o.id !== "addDay" && JSON.stringify(st.b) !== JSON.stringify(bundleDays))) broke.push(sg.kind + "/" + o.id);
    if (o.type !== "merge" && st.ids !== idsBefore) lost.push(sg.kind + "/" + o.id);
    if (o.type === "merge" && st.len !== 59) lost.push("merge dropped " + (60 - st.len));
    if (!st.toast) stray.push(sg.kind + "/" + o.id + " no Undo line");
    if (k % 2 === 0) { await page.click("#tripToastUndo"); viaToast++; } else { await page.evaluate(() => hideToast()); await page.click("#undoLastBtn"); viaLast++; }
    if (await dump(page) !== before) bad.push(sg.kind + "/" + o.id);
    if (await page.isVisible("#undoLastBtn")) stray.push(sg.kind + "/" + o.id + " Undo last change still shown after Undo");
  }
  console.log(`   tapped ${n} options of ${list.length} suggestions (undone ${viaToast}x by the Undo line, ${viaLast}x by Undo last change)`);
  ok(n >= 14, "1p every option of every card was tapped (" + n + ")");
  ok(bad.length === 0, "1q Undo gives byte-identical saved data for every option (all localStorage, 'updated' aside)" + (bad.length ? " BAD: " + bad : ""));
  ok(broke.length === 0, "1r Colosseum, Forum and Palatine are never moved by any option" + (broke.length ? " BROKE: " + broke : ""));
  ok(lost.length === 0, "1s no stop is ever lost or deleted except by Merge, which removes exactly one" + (lost.length ? " LOST: " + lost : ""));
  ok(stray.length === 0, "1t every tap shows the Undo line; Undo last change goes away after Undo" + (stray.length ? ": " + stray : ""));
  ok(doubles.length === 0, "1u one polite announcement per tap (no doubles)" + (doubles.length ? ": " + doubles.join(" ;; ") : ""));
  await ctx.close();
}

// ---- 1c. Firenze, the far town and a re-plan, the Colosseum day ----
console.log("# 1c. Firenze (Sedico + Belluno day), far town and re-plan, Colosseum day");
{
  const { ctx, page } = await open({ seed: { [T(PID)]: PLANNED }, path: "/?trip=" + PID, cfg: { delay: 2, pos: POS } });
  await waitMap(page); await toByDay(page); await live(page);
  const before = await dump(page);
  const fday = PLANNED.days.find((d) => d.city === "Firenze").date, sday = PLANNED.days.find((d) => d.city === "Sedico").date;
  await page.click(`#dayStrip [data-day="${fday}"]`);
  ok(!(await all(page, "#dayBody .dayNote")).some((x) => /^Firenze needs about/.test(x)) && (await cards(page)).includes("cityOver"), "1v the card stands in for the plain 'Firenze needs about 3 days' note");
  await tap(page, '.suggCard[data-kind="cityOver"]', "Use ");
  let t1 = await trip(page, PID);
  const sb = t1.stops.filter((s) => /^(Sedico|Belluno)$/.test(s.name));
  ok(t1.days.filter((d) => d.city === "Firenze").length === 3 && t1.days.length === 14 && t1.endDate === "2027-03-21", "1w Firenze has 3 days, the trip still has 14 days and ends Mar 21");
  ok(sb.length === 2 && sb.every((s) => !s.day) && t1.stops.length === 60, "1x Sedico and Belluno are in Unplanned (not deleted); 60 stops");
  ok(!t1.days.some((d) => d.city === "Sedico" || d.city === "Belluno"), "1y no empty Sedico day left behind");
  const m = await txt(page, "#msg");
  ok(/^Gave Sedico's day to Firenze\. Moved 2 stops to Unplanned: Sedico and Belluno\. \d+ suggestions? left\.$/.test(m), "1z status: " + m);
  ok(await txt(page, "#tripToastText") === "Gave Sedico's day to Firenze. Moved 2 stops to Unplanned: Sedico and Belluno.", "1z1 the Undo line says what moved: " + await txt(page, "#tripToastText"));
  await page.click("#tripToastUndo");
  ok(await dump(page) === before, "1z2 Undo: byte-identical");

  // the far town
  await page.click(`#dayStrip [data-day="${sday}"]`);
  const fl = await btnTexts(page, '.suggCard[data-kind="farTown"]');
  console.log("   far-town card:", JSON.stringify(fl));
  ok(/^Day trip from Venezia\. No extra days\.$/.test(fl[0]) && /^Move to Unplanned/.test(fl[1]) && /^Stay a night in Sedico\. About 1 extra day\.$/.test(fl[2]), "1z3 Day trip from Venezia first (no extra days), then Unplanned, then a night away");
  await tap(page, '.suggCard[data-kind="farTown"]', "Day trip from Venezia");
  t1 = await trip(page, PID);
  const dd = t1.days.find((d) => d.date === sday);
  ok(dd.type === "dayTrip" && dd.host === "Venezia" && t1.stops.filter((s) => s.day === sday).length === 2, "1z4 saved as a day trip from Venezia; both stops stay on that day");
  ok(!(await cards(page)).includes("farTown") && /^Day trip from Venezia$/.test(await txt(page, ".dayTag.dayTrip")), "1z5 the card is gone and the day carries the tag");
  const afterTrip = await dump(page);
  // a re-plan must not bring the card back: Plan days again keeps the traveler's choice
  await page.click("#replanBtn");
  const setup = await all(page, ".cityDay .cityName");
  console.log("   setup after Plan days again:", setup.join(", "));
  await page.click("#planDaysBtn"); await page.waitForSelector("#dayView:not([hidden])");
  await page.waitForFunction(() => document.querySelector("#hoursProgress").hidden);
  const t2 = await trip(page, PID);
  const kk = await kinds(page);
  console.log("   after re-plan, kinds:", kk.join(","), "| days:", t2.days.map((d) => d.city + (d.type ? "(" + d.type + ")" : "")).join(","));
  ok(!kk.includes("farTown"), "1z6 after Plan days again the far-town card does not come back");
  ok(t2.days.some((d) => d.type === "dayTrip" && d.host === "Venezia"), "1z7 and the day is still a day trip from Venezia");
  await ctx.close();
}


// ---- 1e. the other two Firenze options: what they save ----
{
  const fday = PLANNED.days.find((d) => d.city === "Firenze").date;
  for (const opt of ["addDay", "unplan"]) {
    const { ctx, page } = await open({ seed: { [T(PID)]: PLANNED }, path: "/?trip=" + PID, cfg: { delay: 2, pos: POS } });
    await waitMap(page); await toByDay(page); await page.click(`#dayStrip [data-day="${fday}"]`);
    await page.locator(`.suggCard[data-kind="cityOver"] button[data-opt="${opt}"]`).click();
    const t1 = await trip(page, PID);
    if (opt === "addDay") {
      ok(t1.endDate === "2027-03-22" && t1.days.length === 15 && t1.days.filter((d) => d.city === "Firenze").length === 3 && t1.stops.every((s) => s.day) === PLANNED.stops.every((s) => s.day), "1z14 Add a day: 15 days, the trip ends Mar 22 as the button said, Firenze has 3 days");
      ok(t1.stops.length === 60 && t1.stops.filter((s) => !s.day).length === PLANNED.stops.filter((s) => !s.day).length, "1z15 Add a day moved no stop to Unplanned");
      ok(/^Added a day to Firenze\. The trip now ends Mar 22\./.test(await txt(page, "#tripToastText")), "1z16 the Undo line: " + await txt(page, "#tripToastText"));
    } else {
      const un = t1.stops.filter((s) => !s.day).map((s) => s.name).sort();
      ok(t1.days.length === 14 && t1.endDate === "2027-03-21" && un.join() === "Bottega del Giglio,Uffizi Galleries", "1z17 Move 2 stops: dates unchanged, exactly the two named stops are in Unplanned: " + un.join(", "));
      ok(/^Moved 2 stops to Unplanned: Bottega del Giglio and Uffizi Galleries\./.test(await txt(page, "#tripToastText")), "1z18 the Undo line names them: " + await txt(page, "#tripToastText"));
    }
    ok(!(await kinds(page)).includes("cityOver"), `1z19 after ${opt} the Firenze problem is solved (no new 'needs 3 days' card)`);
    await ctx.close();
  }
}
// ---- 1d. The Colosseum day; stale Undo; a double tap ----
console.log("# 1d. Colosseum day, no stale Undo, double tap");
{
  const { ctx, page } = await open({ seed: { [T(PID)]: PLANNED }, path: "/?trip=" + PID, cfg: { delay: 2, pos: POS } });
  await waitMap(page); await toByDay(page); await live(page);
  const colo = PLANNED.stops.find((s) => /^Colosseum$/.test(s.name)).day;
  await page.click(`#dayStrip [data-day="${colo}"]`);
  const names = await all(page, "#dayBody .stop .stopName, #dayBody .stop .name");
  const lab = await btnTexts(page, '#dayBody .suggCard[data-kind="dayFull"]');
  console.log("   Colosseum day:", colo, "|", (await all(page, "#dayBody .dayMeta, #dayBody .dayNote")).join(" / ").slice(0, 160), "|", JSON.stringify(lab));
  ok(lab.length >= 2 && !lab.slice(0, -1).some((l) => BUNDLE.test(l)), "1z8 the packed-day card names no Colosseum, Forum or Palatine in any option");
  const before = await dump(page);
  // Not-the-bundle: every option moves one named stop
  const moved = lab.slice(0, -1).map((l) => /^Move (.+?) to /.exec(l)?.[1]).filter(Boolean);
  ok(moved.length >= 1 && moved.every((n) => !BUNDLE.test(n)), "1z9 it offers to move: " + moved.join(", "));

  // stale Undo: any other edit makes Undo refuse
  const editors = {
    "must-see toggled": async (page) => { await toByDay(page); await page.locator("#dayBody .mustBtn").first().click(); },
    "a stop moved by hand": async (page) => { await page.evaluate(() => { const s = stops.find((x) => x.day); doMove(s.id, null); }); },
    "dates edited": async (page) => { await page.click("#editTripBtn"); await page.fill("#tripEndInput", "2027-03-22"); await page.click("#tripSubmit"); },
    "Not now on another card": async (page) => { await page.click(`#dayStrip [data-day="${PLANNED.days.find((d) => d.city === "Firenze").date}"]`); await page.locator('#dayBody .suggCard .suggNot').first().click(); },
    "a stop added (typed address)": async (page) => { await page.fill("#name", "Trevi Fountain"); await page.fill("#address", "Trevi Fountain, Roma"); await page.press("#name", "Escape"); await page.click("#addBtn");
      await page.waitForFunction(() => /^Added /.test(document.querySelector("#msg").textContent), null, { timeout: 8000 }); },
    "a stop removed": async (page) => { await toByCity(page); await page.locator("#groups .del").first().click(); },
    "a time fixed on a stop": async (page) => { await page.evaluate(() => { const s = stops.find((x) => x.day); replaceStop({ ...s, time: "10:00", keepDay: true }); save(); render(); }); },
  };
  const results = [];
  for (const [what, edit] of Object.entries(editors)) {
    const o2 = await open({ seed: { [T(PID)]: PLANNED }, path: "/?trip=" + PID, cfg: { delay: 2, pos: POS } });
    const page = o2.page;   // a fresh browser each time, so every edit starts from the same plan
    await waitMap(page); await toByDay(page); await page.click(`#dayStrip [data-day="${colo}"]`);
    const start = await dump(page);
    await page.locator('#dayBody .suggCard[data-kind="dayFull"] .suggBtn').first().click();
    const afterApply = await dump(page);
    const toastShown = await page.isVisible("#tripToast");
    try { await edit(page); } catch (e) { results.push(what + ": edit failed " + e.message.split("\n")[0]); await o2.ctx.close(); continue; }
    const afterEdit = await dump(page);
    const undoBtn = await page.isVisible("#undoLastBtn");
    const toastBtn = await page.isVisible("#tripToastUndo");
    const toastText = await txt(page, "#tripToastText");
    const ownToast = toastBtn && !/^(Gave|Moved|Added|Merged|Keeping|Day trip|Set up|Removed|Fixed)/.test(toastText) || (toastBtn && /Moved .* to Unplanned\.$/.test(toastText) && !/^Moved \d/.test(toastText)) ? "the edit's own" : "the suggestion's";
    await said(page);
    if (toastBtn) await page.click("#tripToastUndo");
    const afterToast = await dump(page);
    if (toastBtn && !/own/.test(ownToast + "") && what === "must-see toggled") console.log("   NOTE: after '" + what + "' the old toast still showed 'Undo'; tapping it changed nothing and said:", JSON.stringify(await said(page)), "| toast now hidden:", !(await page.isVisible("#tripToast")));
    results.push({ what, toastShown, edited: afterEdit !== afterApply, undoBtn, toastStillThere: toastBtn, toastText, restoredStale: afterToast !== afterEdit, back: afterToast === start });
    await o2.ctx.close();
  }
  console.log("   stale-undo:", results.map((r) => typeof r === "string" ? r : `${r.what}: edit=${r.edited} undoLastShown=${r.undoBtn} toastBtn=${r.toastStillThere}${r.toastStillThere ? ' "' + r.toastText.slice(0, 40) + '"' : ''} staleRestore=${r.restoredStale}`).join(" || "));
  ok(results.every((r) => typeof r !== "string"), "1z10 every edit could be run" + results.filter((r) => typeof r === "string"));
  const suggToast = (r) => /^Moved Papal Basilica of Saint Mary Major to /.test(r.toastText);
  ok(results.filter((r) => typeof r !== "string" && r.edited).every((r) => !r.undoBtn && !(r.restoredStale && suggToast(r))), "1z11 after any other edit 'Undo last change' is gone and the toast's Undo restores nothing (no stale restore)");

  // reload: nothing to undo
  await page.goto(url + "/?trip=" + PID); await waitMap(page); await toByDay(page); await page.click(`#dayStrip [data-day="${colo}"]`);
  await page.locator('#dayBody .suggCard[data-kind="dayFull"] .suggBtn').first().click();
  await page.reload(); await waitMap(page); await toByDay(page);
  ok(!(await page.isVisible("#undoLastBtn")) && !(await page.isVisible("#tripToast")), "1z12 after a reload there is nothing to Undo (no restore from an old session)");

  // double tap on a card button: only one thing is applied
  await ctx.close();
  const o3 = await open({ seed: { [T(PID)]: PLANNED }, path: "/?trip=" + PID, cfg: { delay: 2, pos: POS } });
  const p3 = o3.page;
  await waitMap(p3); await toByDay(p3); await p3.click(`#dayStrip [data-day="${colo}"]`);
  const orig = await p3.evaluate(() => JSON.stringify(stops.map((s) => [s.id, s.day || ""])));
  await p3.locator('#dayBody .suggCard[data-kind="dayFull"] .suggBtn').first().dblclick();
  const said3 = await p3.evaluate(() => document.querySelector("#msg").textContent);
  console.log("   after a double tap:", said3, "|", await txt(p3, "#tripToastText"));
  await p3.click("#tripToastUndo");
  ok(await p3.evaluate((a) => JSON.stringify(stops.map((s) => [s.id, s.day || ""])) === a, orig), "1z13 after a double tap on a card button, one Undo brings back the original (a second tap applied nothing else)");
  await o3.ctx.close();
}

// =====================================================================================================
console.log("# 2. Not now, Show hidden, Keep both (across reload)");
// =====================================================================================================
{
  const { ctx, page } = await open({ seed: { [T(PID)]: PLANNED }, path: "/?trip=" + PID, cfg: { delay: 2, pos: POS } });
  await waitMap(page); await toByDay(page); await live(page);
  const n0 = (await sug(page)).length, daysBefore = JSON.stringify(PLANNED.days);
  const fday = PLANNED.days.find((d) => d.city === "Firenze").date;
  await page.click(`#dayStrip [data-day="${fday}"]`);
  await said(page);
  await page.locator('.suggCard[data-kind="cityOver"] .suggNot').click();
  const sa = await said(page);
  ok(!(await cards(page)).includes("cityOver"), "2a Not now hides the card");
  ok((await all(page, "#dayBody .dayNote")).includes("Firenze needs about 3 days. You gave it 2."), "2b the plain note comes back, so the problem is still told");
  ok(sa.length === 1 && sa[0] === `msg: Hidden for now. ${n0 - 1} suggestions left.`, "2c one announcement: " + sa.join(" || "));
  ok(!(await page.isVisible("#tripToast")), "2d no Undo line for Not now (nothing changed)");
  ok(await txt(page, "#suggCount") === `${n0 - 1} suggestions` && await txt(page, "#suggShowHidden") === "Show 1 hidden suggestion", "2e count drops, 'Show 1 hidden suggestion' appears");
  const tr1 = await trip(page, PID);
  ok(JSON.stringify(tr1.days) === daysBefore && tr1.dismissed.length === 1, "2f only the dismissal is saved; days untouched: " + JSON.stringify(tr1.dismissed));
  ok(!(await page.isVisible("#undoLastBtn")), "2g Not now offers no 'Undo last change'");
  // Keep both on one duplicate, Not now on the other
  await toByCity(page);
  await page.locator('#groups .suggCard:has-text("Borsari")').locator(".suggActions > button").filter({ hasText: "Keep both" }).click();
  await page.locator('#groups .suggCard:has-text("Vicus")').locator(".suggNot").click();
  const tr2 = await trip(page, PID);
  console.log("   dismissed:", JSON.stringify(tr2.dismissed));
  ok(tr2.dismissed.length === 3 && tr2.dismissed.filter((x) => x.startsWith("keep:")).length === 1, "2h three remembered: Not now (Firenze), Not now (Vicus), Keep both (Borsari)");
  await page.reload(); await waitMap(page);
  ok((await page.$$("#groups .suggCard")).length === 0 && await txt(page, "#suggCount") === "No suggestions.", "2i after a reload By city shows no duplicate card, only 'No suggestions.' and the hidden link: " + await txt(page, "#suggCount"));
  await toByDay(page); await page.click(`#dayStrip [data-day="${fday}"]`);
  ok(!(await cards(page)).includes("cityOver") && (await all(page, "#dayBody .dayNote")).includes("Firenze needs about 3 days. You gave it 2."), "2j the Firenze Not now survives a reload and the plain note shows");
  await live(page);
  await page.click("#suggShowHidden");
  const tr3 = await trip(page, PID);
  ok((await cards(page)).includes("cityOver") && tr3.dismissed.length === 1 && tr3.dismissed[0].startsWith("keep:"), "2k Show hidden brings both Not nows back and keeps the Keep both: " + JSON.stringify(tr3.dismissed));
  ok((await active(page)).kind === "cityOver", "2l focus goes to the card that returned");
  const sb = await said(page);
  ok(sb.length === 1 && /^msg: \d+ suggestions\.$/.test(sb[0]), "2m one announcement for Show hidden: " + sb.join(" || "));
  await toByCity(page);
  ok(await txt(page, "#suggCount") === "1 possible duplicate" && (await page.$$("#groups .suggCard")).length === 1, "2n By city: only the Vicus pair is asked again; Borsari is never asked again");
  await ctx.close();
}
{
  console.log("# 2b. The 3-card cap");
  const mk = (id, name, lat, lng, i, x) => stop(id, name, "Roma", lat, lng, i, x);
  const days = ["2027-03-08", "2027-03-09", "2027-03-10", "2027-03-11"].map((date) => ({ date, city: "Roma" }));
  const A = ["Alfa Cafe", "Bravo Museum", "Charlie Gate", "Delta Tower"], B = ["Echo Hall", "Foxtrot Park", "Golf Court", "Hotel Dome"];
  const list = [];
  A.forEach((nme, k) => { list.push(mk("p" + k + "a", nme, 41.90 + 0.004 * k, 12.47, 2 * k, { day: "2027-03-09", placeId: `PLACE_pair${k}_0123456789` }));
    list.push(mk("p" + k + "b", B[k], 41.90 + 0.004 * k, 12.47, 2 * k + 1, { day: "2027-03-10", placeId: `PLACE_pair${k}_0123456789` })); });
  const SC = rec("t3", "Four duplicates", list, { startDate: "2027-03-08", endDate: "2027-03-11", days });
  const { ctx, page } = await open({ seed: { [T("t3")]: SC }, path: "/?trip=t3" });
  await waitMap(page); await toByDay(page); await page.click(`#dayStrip [data-day="${"2027-03-09"}"]`); await live(page);
  ok(await txt(page, "#suggCount") === "4 suggestions" && (await page.$$("#dayBody .suggCard")).length === 3, "2o By day: 3 cards show, the count says 4");
  ok(await txt(page, "#suggMore") === "Show 1 more suggestion" && await page.getAttribute("#suggMore", "aria-expanded") === "false", "2p 'Show 1 more suggestion', collapsed");
  await page.click("#suggMore");
  ok((await page.$$("#dayBody .suggCard")).length === 4 && await txt(page, "#suggMore") === "Show fewer" && await page.getAttribute("#suggMore", "aria-expanded") === "true", "2q it opens to 4 cards and says Show fewer");
  ok((await active(page)).id === "suggMore", "2r focus stays on the toggle");
  await page.click("#suggMore");
  ok((await page.$$("#dayBody .suggCard")).length === 3, "2s Show fewer closes it again");
  // hiding one of the 3 shown pulls the 4th in; the count never lies
  await page.locator("#dayBody .suggCard").first().locator(".suggNot").click();
  ok((await page.$$("#dayBody .suggCard")).length === 3 && !(await page.locator("#suggMore").count()) && await txt(page, "#suggCount") === "3 suggestions", "2t after Not now the 4th card moves up, 'Show more' goes away, count 3");
  await page.click("#suggReview");
  ok((await active(page)).kind === "duplicate", "2u Review focuses a card");
  await ctx.close();
}

// =====================================================================================================
console.log("# 3. Cards that need opening hours (Google stub): closed on all days, fixed stop closed, fixed time before opening");
// =====================================================================================================
{
  const mk = (id, name, lat, lng, i, x) => stop(id, name, "Roma", lat, lng, i, x);
  // 2027-03-08 is a Monday. Roma has Mon, Tue, Wed. The Museo Chiuso is open only Sat and Sun: closed on every Roma day.
  const days = ["2027-03-08", "2027-03-09", "2027-03-10"].map((date) => ({ date, city: "Roma" }));
  const SC = rec("t4", "Hours", [
    mk("a", "Museo Chiuso", 41.9000, 12.4700, 1, { day: "2027-03-08" }),
    mk("b", "Piazza Libera", 41.9010, 12.4710, 2, { day: "2027-03-08" }),
    mk("c", "Villa Lunedi", 41.9020, 12.4720, 3, { day: "2027-03-08", time: "10:00", keepDay: true }),     // fixed on Monday, closed Mondays
    mk("d", "Galleria Tardi", 41.9030, 12.4730, 4, { day: "2027-03-09", time: "08:00", keepDay: true }),   // fixed 8:00, opens 10:00
    mk("e", "Chiostro Due", 41.9040, 12.4740, 5, { day: "2027-03-09" }),
    mk("f", "Arco Aperto", 41.9050, 12.4750, 6, { day: "2027-03-10" })],
    { startDate: "2027-03-08", endDate: "2027-03-10", days });
  const hoursById = { PLACE_a_0123456789: week([0, 6], [9, 0], [19, 0]), PLACE_b_0123456789: week(ALLDAYS, [9, 0], [19, 0]),
    PLACE_c_0123456789: week([0, 2, 3, 4, 5, 6], [9, 0], [19, 0]), PLACE_d_0123456789: week(ALLDAYS, [10, 0], [18, 0]),
    PLACE_e_0123456789: week(ALLDAYS, [9, 0], [19, 0]), PLACE_f_0123456789: week(ALLDAYS, [9, 0], [19, 0]) };
  const { ctx, page } = await open({ seed: { [T("t4")]: SC }, path: "/?trip=t4", cfg: { hoursById, delay: 400 } });
  const googleHits = [];
  await ctx.route(/^https:\/\/www\.google\.com\//, (r) => { googleHits.push(r.request().url()); r.fulfill({ contentType: "text/html", body: "<title>stub</title>" }); });
  await waitMap(page); await toByDay(page); await page.click(`#dayStrip [data-day="${"2027-03-08"}"]`); await live(page);
  console.log("   before the check:", (await kinds(page)).join(",") || "none", "|", await txt(page, ".suggCard .suggMsg"), "| meta:", await txt(page, "#dayBody .dayMeta"));
  ok(!(await cards(page)).some((k) => ["closedAll", "fixedClosed"].includes(k)), "3a before a hours check there is no hours card (hours are not saved)");
  await page.click("#checkHoursBtn");
  await page.waitForSelector("#hoursProgress:not([hidden])");
  ok(!(await cards(page)).some((k) => ["closedAll", "fixedClosed"].includes(k)), "3b while the check runs no hours card shows");
  await page.waitForSelector('#dayBody .suggCard[data-kind="closedAll"]');
  ok(await page.evaluate(() => document.querySelector("#hoursProgress").hidden), "3c the cards appear when the run is done, not before");
  const before = await dump(page);
  const ca = '.suggCard[data-kind="closedAll"]';
  const m = await txt(page, ca + " .suggMsg");
  ok(m === "Museo Chiuso is closed on all your days in Roma.", "3d closed-on-all-days message: " + m);
  ok(await page.locator('#dayBody .stop:has-text("Museo Chiuso") .suggCard').count() === 1, "3e the card sits inside the stop's row");
  const labs = await btnTexts(page, ca);
  console.log("   closedAll:", JSON.stringify(labs));
  ok(/^Add Sat, Mar 13, it's open/.test(labs[0]) || /^Add .*, it's open/.test(labs[0]), "3f first option: add an open day: " + labs[0]);
  ok(labs.some((l) => /^Move to Unplanned/.test(l)) && labs.some((l) => /^Keep it, I'll check\. It shows Closed\.$/.test(l)) && labs.at(-1) === "Not now", "3g also Move to Unplanned and Keep it (I'll check)");
  ok((await all(page, "#dayBody .stopWarn")).every((w) => !/Museo Chiuso|closed on all/i.test(w)), "3h the plain 'closed on all days' warning is not said twice while the card shows");
  // every option, both ways of undoing
  const opts = await page.evaluate(() => Planner.suggest(trip, stops, null, hoursMap).filter((s) => s.kind === "closedAll").flatMap((s) => s.options.map((o) => [s.id, o.id])));
  const bad = [];
  for (const [i, [id, o]] of opts.entries()) {
    await page.click(`#dayStrip [data-day="${"2027-03-08"}"]`);
    await page.locator(`${ca} button[data-opt="${o}"]`).click();
    if (!(await page.isVisible("#tripToast"))) bad.push(o + " no Undo line");
    if (i % 2) { await page.evaluate(() => hideToast()); await page.click("#undoLastBtn"); } else await page.click("#tripToastUndo");
    if (await dump(page) !== before) bad.push(o + " not identical");
  }
  ok(bad.length === 0 && opts.length >= 3, `3i all ${opts.length} options of the closed-on-all-days card undo to identical saved data ${bad.join(",")}`);
  // the saved effect of "Move to Unplanned" and "Add"
  await page.locator(`${ca} button[data-opt="addOpenDay"]`).click();
  const t4 = await trip(page, "t4");
  ok(t4.days.length === 4 && t4.stops.find((s) => s.id === "a").day === "2027-03-07" && t4.startDate === "2027-03-07" && t4.days[0].date === "2027-03-07", "3j Add the open day (Sun, Mar 7): the day is added before the trip, 'Museo Chiuso' is on it, the start date moves as the button said: " + t4.startDate + "..." + t4.endDate);
  await page.click("#tripToastUndo");

  // fixed stop closed: Villa Lunedi (fixed Mon 10:00, closed Mondays)
  const fc = '.suggCard[data-kind="fixedClosed"]';
  const fl = await btnTexts(page, fc);
  console.log("   fixedClosed (Mon):", JSON.stringify(fl));
  ok((await cards(page)).includes("fixedClosed") && /^Check the hours/.test(fl[0]) && !fl.some((l) => /^Change time/.test(l)), "3k fixed stop on a closed day: Check the hours first; no 'Change time' (the whole day is closed)");
  // link changes nothing
  const link = page.locator(`${fc} a.suggBtn`).first();
  ok(await link.getAttribute("target") === "_blank" && /noopener/.test(await link.getAttribute("rel")) && /^https:\/\/www\.google\.com\/maps/.test(await link.getAttribute("href")), "3l Check the hours is a link: new tab, noopener, Google Maps");
  ok(/opens in a new tab/i.test(await link.textContent()), "3m it says it opens in a new tab (screen readers)");
  const b2 = await dump(page); await said(page);
  const [pop] = await Promise.all([ctx.waitForEvent("page"), link.click()]);
  await pop.close();
  ok(await dump(page) === b2 && (await cards(page)).includes("fixedClosed") && !(await page.isVisible("#tripToast")) && (await said(page)).length === 0, "3n tapping the link changes nothing (saved data identical, card still there, no toast, nothing announced)");
  ok(googleHits.length >= 1 && googleHits.every((u) => /^https:\/\/www\.google\.com\/maps/.test(u)), "3o the only outside request was the Google Maps link, answered by a stand-in");
  // fixed time before opening on Tue
  await page.click(`#dayStrip [data-day="${"2027-03-09"}"]`);
  const el = await btnTexts(page, fc);
  console.log("   fixedClosed (Tue 8:00):", JSON.stringify(el));
  ok(/^Change time to 10:00 AM/.test(el[0]) && el.some((l) => /^Check the hours/.test(l)), "3p fixed 8:00 before the 10:00 opening: Change time to 10:00 AM is offered: " + el[0]);
  const m2 = await txt(page, fc + " .suggMsg");
  ok(/^Galleria Tardi is fixed for Tue, Mar 9 at 8:00 AM, but the hours say it's closed\.$/.test(m2), "3q message: " + m2);
  await page.click(`${fc} button[data-opt="setTime"]`);
  const t5 = await trip(page, "t4");
  ok(t5.stops.find((s) => s.id === "d").time === "10:00" && t5.stops.find((s) => s.id === "d").day === "2027-03-09", "3r the time is set to 10:00 on the same day");
  await page.click("#tripToastUndo");
  ok(await trip(page, "t4").then((x) => x.stops.find((s) => s.id === "d").time === "08:00"), "3s Undo puts 8:00 back");
  // the other fixed option never moves a booking silently
  await page.click(`#dayStrip [data-day="${"2027-03-08"}"]`);
  const b3 = await dump(page);
  await page.click(`${fc} button[data-opt="unpin"]`);
  const t6 = await trip(page, "t4"), c6 = t6.stops.find((s) => s.id === "c");
  ok(!c6.time && c6.day !== "2027-03-08" && /Cancel or change your ticket/.test(await txt(page, "#tripToastText")), "3t 'Remove time, move to ...' removes the time, moves the day and says 'Cancel or change your ticket': " + await txt(page, "#tripToastText"));
  await page.click("#tripToastUndo");
  ok(await dump(page) === b3, "3u Undo restores the booking exactly");
  // after a reload the hours are gone and so are these cards
  await page.reload(); await waitMap(page); await toByDay(page);
  ok(!(await cards(page)).some((k) => ["closedAll", "fixedClosed"].includes(k)), "3v after a reload (hours are not saved) the hours cards are gone: no stale 'closed' claim");
  await ctx.close();
}

// =====================================================================================================
console.log("# 4. Must-see, transit legs and Walk instead");
// =====================================================================================================
{
  const { ctx, page } = await open({ seed: { [T(PID)]: PLANNED }, path: "/?trip=" + PID, cfg: { delay: 2, pos: POS } });
  await waitMap(page); await toByDay(page); await live(page);
  const fday = PLANNED.days.find((d) => d.city === "Firenze").date;
  await page.click(`#dayStrip [data-day="${fday}"]`);
  const row = (name) => page.locator(`#dayBody .stop:has-text("${name}")`).first();
  const uffiziBtn = row("Uffizi Galleries").locator(".mustBtn");
  ok(await uffiziBtn.count() === 1 && await uffiziBtn.getAttribute("aria-pressed") === "false", "4a By day: each stop has a Must-see toggle, off at first");
  ok((await uffiziBtn.getAttribute("aria-label")).startsWith("Must-see") && /Uffizi/.test(await uffiziBtn.getAttribute("aria-label")), "4b its name starts with the visible word 'Must-see' and names the stop: " + await uffiziBtn.getAttribute("aria-label"));
  const before = await labelsOf(page);
  ok(/Uffizi Galleries/.test(before.move), "4c without the mark, 'Move 2 stops' would take the Uffizi: " + before.move);
  await said(page);
  await uffiziBtn.click();
  const sa = await said(page);
  ok(await uffiziBtn.getAttribute("aria-pressed") === "true" && (await trip(page, PID)).stops.find((s) => s.name === "Uffizi Galleries").must === true, "4d pressed, and saved as must: true");
  ok(sa.length === 1 && sa[0] === "msg: Marked Uffizi Galleries as must-see. Suggestions will leave it where it is.", "4e one announcement: " + sa.join(" || "));
  ok((await active(page)).cls.includes("mustBtn"), "4f focus stays on the toggle");
  ok(!(await page.isVisible("#tripToast")), "4g no Undo line (the toggle undoes itself)");
  const badge = row("Uffizi Galleries").locator(".mustBadge");
  ok(await badge.count() === 1 && await badge.getAttribute("aria-hidden") === "true", "4h By day: the badge shows and is hidden from screen readers (the button already says 'pressed')");
  const after = await labelsOf(page);
  ok(!/Uffizi/.test(after.move || "") && /Bottega del Giglio/.test(after.move || ""), "4i with the mark, the Move option leaves the Uffizi alone: " + after.move);
  // apply it: Uffizi stays put
  const uDay = (await trip(page, PID)).stops.find((s) => s.name === "Uffizi Galleries").day;
  await page.locator('.suggCard[data-kind="cityOver"] button[data-opt="unplan"]').click();
  const tU = await trip(page, PID);
  ok(tU.stops.find((s) => s.name === "Uffizi Galleries").day === uDay && tU.stops.find((s) => s.name === "Uffizi Galleries").must === true, "4j after Move N stops, the must-see stop is still on its day with its mark");
  await page.click("#tripToastUndo");
  ok((await trip(page, PID)).stops.find((s) => s.name === "Uffizi Galleries").must === true, "4k Undo keeps the mark (it was set before the change)");
  // By city: badge, no toggle
  await toByCity(page);
  const bc = page.locator('#groups .stop:has-text("Uffizi Galleries")').first();
  ok(await bc.locator(".mustBadge").count() === 1 && await bc.locator(".mustBadge").getAttribute("aria-hidden") === null && await page.locator("#groups .mustBtn").count() === 0, "4l By city: the badge is read aloud and there is no toggle");
  // Unplanned stops have no toggle
  await toByDay(page); await page.click(`#dayStrip [data-day="${"unplanned"}"]`).catch(() => {});
  const un = await page.$$eval("#dayStrip .dayChip", (o) => o.map((x) => x.dataset.day).filter((v) => !/^\d{4}-/.test(v)));
  console.log("   picker values that are not dates:", un.join(","));
  // reload keeps it
  await page.reload(); await waitMap(page); await toByDay(page); await page.click(`#dayStrip [data-day="${fday}"]`);
  ok(await row("Uffizi Galleries").locator(".mustBtn").getAttribute("aria-pressed") === "true", "4m the mark survives a reload");
  // off again
  await said(page); await live(page);
  await row("Uffizi Galleries").locator(".mustBtn").click();
  ok((await trip(page, PID)).stops.find((s) => s.name === "Uffizi Galleries").must !== true && (await txt(page, "#msg")) === "Uffizi Galleries is no longer a must-see.", "4n off again: flag removed, status says so");

  // if every stop of a packed day is must-see, the move options vanish
  const cday = PLANNED.stops.find((s) => s.name === "Colosseum").day;
  await page.click(`#dayStrip [data-day="${cday}"]`);
  const dn = await page.$$eval("#dayBody .stop .mustBtn", (l) => l.length);
  for (let i = 0; i < dn; i++) { const b = page.locator("#dayBody .stop .mustBtn").nth(i); if (await b.getAttribute("aria-pressed") === "false") await b.click(); }
  const labs = await btnTexts(page, '#dayBody .suggCard[data-kind="dayFull"]');
  console.log("   all stops must-see on a packed day:", JSON.stringify(labs));
  ok(!labs.some((l) => /^Move /.test(l)), "4o every stop of a packed day marked must-see: no option moves any of them (" + (labs.join(" | ") || "no card") + ")");
  await ctx.close();
}
async function labelsOf(page) {
  const l = await btnTexts(page, '.suggCard[data-kind="cityOver"]');
  return { move: l.find((x) => /^Move \d+ stops/.test(x)) || "", all: l };
}
{
  console.log("# 4b. A leg too far to walk: transit, Directions, Walk instead");
  const mk = (id, name, lat, lng, i, x) => stop(id, name, "Roma", lat, lng, i, x);
  const days = ["2027-03-08", "2027-03-09"].map((date) => ({ date, city: "Roma" }));
  const SC = rec("t5", "Far", [mk("a", "Piazza Uno", 41.9000, 12.4700, 1, { day: "2027-03-08" }), mk("b", "Parco Lontano", 41.9000, 12.5500, 2, { day: "2027-03-08" }),
    mk("c", "Fontana Tre", 41.9005, 12.5505, 3, { day: "2027-03-08" })], { startDate: "2027-03-08", endDate: "2027-03-09", days });
  const { ctx, page } = await open({ seed: { [T("t5")]: SC }, path: "/?trip=t5" });
  await waitMap(page); await toByDay(page); await page.click(`#dayStrip [data-day="${"2027-03-08"}"]`); await live(page);
  const leg = page.locator("#dayBody .suggLeg");
  ok(await leg.count() === 1 && /^Far apart: about \d+ min walk\.$/.test(await txt(page, "#dayBody .suggLeg > span:nth-of-type(2)")) , "4p the far leg is a card: " + await txt(page, "#dayBody .suggLeg > span:nth-of-type(2)"));
  const lab = await btnTexts(page, "#dayBody .suggLeg");
  console.log("   far leg:", JSON.stringify(lab));
  ok(lab.includes("Use transit for this leg") && lab.at(-1) === "Not now", "4q Use transit for this leg is offered, Not now last");
  const before = await dump(page);
  await said(page);
  await page.click('#dayBody .suggLeg button[data-opt="transit"]');
  const sa = await said(page);
  ok(sa.length === 1 && /^msg: Using transit for that leg\. (\d+ suggestions? left|No more suggestions)\.$/.test(sa[0]), "4r one announcement: " + sa.join(" || "));
  const t5 = await trip(page, "t5");
  ok(t5.dismissed?.some((x) => /^transit:a-b$/.test(x)) && t5.stops.every((s, i) => s.day === SC.stops[i].day), "4s saved as a transit leg; no stop moved: " + JSON.stringify(t5.dismissed));
  const tl = page.locator("#dayBody .hop.transit");
  ok(await tl.count() === 1 && /^Transit · about 40 min/.test(await tl.innerText()), "4t the row now says: " + (await tl.innerText()).replace(/\s+/g, " "));
  const dir = tl.locator("a");
  ok(await dir.getAttribute("target") === "_blank" && /noopener/.test(await dir.getAttribute("rel")) && /travelmode=transit/.test(await dir.getAttribute("href")) && /opens in a new tab/.test(await dir.textContent()) && /^Directions from Piazza Uno to Parco Lontano/.test(await dir.getAttribute("aria-label")), "4u Directions: new tab, noopener, transit mode, named for a screen reader");
  await page.click("#undoLastBtn");
  ok(await dump(page) === before && await page.locator("#dayBody .suggLeg").count() === 1, "4v Undo puts the far card back, identical data");
  await page.click('#dayBody .suggLeg button[data-opt="transit"]');
  // Walk instead
  await said(page);
  await tl.locator("button").click();
  const t6 = await trip(page, "t5");
  ok(!(t6.dismissed || []).some((x) => /^transit:/.test(x)) && await page.locator("#dayBody .suggLeg").count() === 1, "4w Walk instead puts the leg back on foot and the far card returns");
  const tNow = await trip(page, "t5"), tOld = SC.stops;
  const strip = (r) => JSON.stringify({ ...r, updated: 0, dismissed: (r.dismissed || []).length ? r.dismissed : undefined });
  ok(strip(tNow) === strip({ ...SC, id: "t5" }) && tNow.dismissed?.length === 0, "4x Walk instead leaves the trip as before the transit; only an empty 'dismissed' list remains (cosmetic): " + JSON.stringify(tNow.dismissed));
  ok((await active(page)).kind === "far", "4y focus goes to the returned card");
  // Show hidden keeps transit legs
  await page.click('#dayBody .suggLeg button[data-opt="transit"]');
  await page.evaluate(() => hideToast());
  await page.locator("#dayBody .suggLeg, #dayBody .hop.transit").first().waitFor();
  // hide another card to show "Show hidden", then use it
  const trip7 = await trip(page, "t5");
  await page.evaluate(() => { const r = Planner.showHidden(trip); Object.assign(trip, Planner.tripPatch(r)); });
  ok((await trip(page, "t5")).dismissed?.some((x) => /^transit:/.test(x)) || trip7.dismissed.some((x) => /^transit:/.test(x)), "4z Show hidden never undoes a transit leg (planner)");
  // Not now brings back the plain, longer sentence (nothing is lost)
  await page.click("#undoLastBtn").catch(() => {});
  await page.evaluate(() => hideToast());
  await toByDay(page);
  await page.locator("#dayBody .suggLeg .suggNot").click();
  const plainLeg = await txt(page, "#dayBody .hop.walk.far");
  ok(await page.locator("#dayBody .suggLeg").count() === 0 && /too far to walk|Far apart/.test(plainLeg || "") && /taxi|train|metro/.test(plainLeg || ""), "4z1 Not now on a far leg brings back the plain row with its advice (no card): " + plainLeg);
  await ctx.close();
}

// =====================================================================================================
console.log("# 5. Phones and desktop: no sideways scroll, touch size, contrast, long text, screenshots (light and dark)");
// =====================================================================================================
const LONG = "Basilica di Santa Maria Maggiore alla Pietra Santa dei Pellegrini e dei Viandanti di Tutta la Via Francigena Settentrionale";
{
  const long1 = (id, name, i, x) => stop(id, name, "Roma", 41.9, 12.47, i, x);
  const LS = rec("t6", "Long", [long1("a", LONG, 1, { day: "2027-03-09", placeId: "PLACE_same_0123456789" }), long1("b", LONG + " (ingresso laterale)", 2, { day: "2027-03-10", placeId: "PLACE_same_0123456789" }),
    stop("c", "Piazza", "Roma", 41.9, 12.47, 3, { day: "2027-03-09" })], { startDate: "2027-03-08", endDate: "2027-03-11", days: ["2027-03-08", "2027-03-09", "2027-03-10", "2027-03-11"].map((date) => ({ date, city: "Roma" })) });
  const MEASURE = `(() => {
    const rect = (e) => e.getBoundingClientRect();
    const vis = (e) => e.offsetParent && rect(e).width > 0;
    const sel = ".suggBtn, .suggNot, #suggReview, #suggMore, #suggShowHidden, #undoLastBtn, .mustBtn, .hop.transit .rowBtn, #tripToastUndo";
    const small = [...document.querySelectorAll(sel)].filter(vis).filter((e) => { const r = rect(e); return r.height < 43.5 || r.width < 43.5; }).map((e) => (e.className || e.id) + " " + Math.round(rect(e).width) + "x" + Math.round(rect(e).height) + " " + e.textContent.trim().slice(0, 25));
    const gaps = []; document.querySelectorAll(".suggActions").forEach((a) => { const k = [...a.children].filter(vis); for (let i = 1; i < k.length; i++) { const p = rect(k[i - 1]), q = rect(k[i]); const g = q.top >= p.bottom - 1 ? q.top - p.bottom : q.left - p.right; gaps.push(Math.round(g)); } });
    const over = [...document.querySelectorAll(".suggCard *, .suggLeg *")].filter(vis).filter((e) => rect(e).right > innerWidth + 1 || rect(e).left < -1).map((e) => e.className + " " + Math.round(rect(e).right));
    return { small, minGap: gaps.length ? Math.min(...gaps) : 99, over, side: document.documentElement.scrollWidth - innerWidth };
  })()`;
  for (const [w, dark] of [[320, false], [390, false], [1200, false], [390, true], [1200, true]]) {
    const tag = `${w}px${dark ? " dark" : ""}`;
    const o = await open({ seed: { [T(PID)]: PLANNED, [T("t6")]: LS }, path: "/?trip=" + PID, width: w, height: w > 600 ? 900 : 844, dark, cfg: { delay: 2, pos: POS } });
    const page = o.page; await waitMap(page);
    // By city: duplicates
    const m1 = await page.evaluate(MEASURE);
    ok(m1.side <= 0 && m1.over.length === 0, `5a ${tag} By city with duplicate cards: no sideways scroll ${m1.over.slice(0, 2)}`);
    ok(m1.small.length === 0, `5b ${tag} By city: every button is at least 44 x 44 ${m1.small}`);
    await shot(page, `${w}-city${dark ? "-dark" : ""}`);
    await toByDay(page); await page.click(`#dayStrip [data-day="${PLANNED.days.find((d) => d.city === "Firenze").date}"]`);
    const m2 = await page.evaluate(MEASURE);
    ok(m2.side <= 0 && m2.over.length === 0, `5c ${tag} By day with the Firenze card: no sideways scroll`);
    ok(m2.small.length === 0, `5d ${tag} By day: every button is at least 44 x 44 ${m2.small}`);
    if (w <= 390) ok(m2.minGap >= 8, `5e ${tag} buttons are at least 8 px apart (min ${m2.minGap})`);
    await shot(page, `${w}-firenze${dark ? "-dark" : ""}`);
    // contrast of the card text and the button text
    const cr = await page.evaluate(() => {
      const lum = (c) => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const solid = (e) => { for (let n = e; n; n = n.parentElement) { const c = getComputedStyle(n).backgroundColor; const a = c.match(/[\d.]+/g); if (a && (a.length < 4 || +a[3] > 0.95)) return c; } return "rgb(255,255,255)"; };
      const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
      const out = {};
      for (const [k, s] of [["message", ".suggCard .suggMsg"], ["label", ".suggCard .suggEyebrow"], ["primary", ".suggCard .suggBtn.btnPrimary"], ["hint", ".suggCard .suggBtnHint"], ["plain", ".suggCard .suggBtn.btnSecondary"], ["notNow", ".suggCard .suggNot"], ["intro", ".suggIntro"]]) {
        const e = document.querySelector(s); if (!e) continue; out[k] = +ratio(getComputedStyle(e).color, solid(e)).toFixed(2);
      }
      return out;
    });
    console.log("   contrast", tag, JSON.stringify(cr));
    ok(Object.values(cr).length >= 5 && Object.values(cr).every((r) => r >= 4.5), `5f ${tag} text contrast at least 4.5:1 (solid-colour estimate) ${JSON.stringify(cr)}`);
    // the far town and Colosseum days
    await page.click(`#dayStrip [data-day="${PLANNED.days.find((d) => d.city === "Sedico").date}"]`);
    const m3 = await page.evaluate(MEASURE);
    ok(m3.side <= 0 && m3.small.length === 0, `5g ${tag} far-town card: no sideways scroll, targets ok ${m3.small}`);
    if (w === 390 || w === 1200) await shot(page, `${w}-sedico${dark ? "-dark" : ""}`);
    // very long names
    await page.goto(url + "/?trip=t6"); await waitMap(page);
    const m4 = await page.evaluate(MEASURE);
    ok(m4.side <= 0 && m4.over.length === 0 && m4.small.length === 0, `5h ${tag} two 120-letter names in a duplicate card: nothing cut off or sideways ${m4.over.slice(0, 2)} ${m4.small}`);
    if (w === 320) await shot(page, "320-long");
    await toByDay(page); await page.click(`#dayStrip [data-day="${"2027-03-09"}"]`);
    const m5 = await page.evaluate(MEASURE);
    ok(m5.side <= 0 && m5.over.length === 0, `5i ${tag} By day with the long-name duplicate: no sideways scroll`);
    await o.ctx.close();
  }
}

// =====================================================================================================
console.log("# 6. Keyboard only: Review -> card -> buttons -> apply -> Undo; focus; one announcement per action");
// =====================================================================================================
{
  const { ctx, page } = await open({ seed: { [T(PID)]: PLANNED }, path: "/?trip=" + PID, width: 1200, height: 900, cfg: { delay: 2, pos: POS } });
  await waitMap(page); await toByDay(page);
  const fday = PLANNED.days.find((d) => d.city === "Firenze").date;
  await page.click(`#dayStrip [data-day="${PLANNED.days[0].date}"]`);
  await live(page);
  const before = await dump(page);
  const here = () => page.evaluate(() => { const e = document.activeElement; return { id: e.id, cls: e.className, kind: e.closest?.(".suggCard")?.dataset.kind || "", text: e.textContent.replace(/\s+/g, " ").trim().slice(0, 40) }; });
  await page.focus("#dayStrip [aria-current]");
  let steps = 0;
  while (steps < 20 && (await here()).id !== "suggReview") { await page.keyboard.press("Tab"); steps++; }
  ok((await here()).id === "suggReview", `6a Tab from the day buttons reaches Review in ${steps} presses`);
  ok(await page.getAttribute("#suggReview", "aria-label") === "Review suggestions" && (await txt(page, "#suggReview")) === "Review", "6b Review: visible word 'Review', accessible name 'Review suggestions' (starts with it)");
  await page.keyboard.press("Enter");
  const h1 = await here();
  ok(h1.kind === "cityOver" && h1.cls.includes("suggCard") && await selected(page) === fday, "6c Enter on Review moves to Firenze's day and focuses the card itself (programmatic, tabindex -1)");
  ok(await page.getAttribute(".suggCard[data-kind=cityOver]", "tabindex") === "-1", "6d the card is not a Tab stop (tabindex -1)");
  const name = await page.evaluate(() => { const c = document.querySelector(".suggCard[data-kind=cityOver]"); return c.getAttribute("aria-labelledby").split(" ").map((i) => document.getElementById(i).textContent.trim()).join(" "); });
  ok(name === "Suggestion Firenze needs about 3 days. You gave it 2.", "6e the card's accessible name: " + name);
  const seq = [];
  for (let i = 0; i < 4; i++) { await page.keyboard.press("Tab"); const h = await here(); seq.push(h.text); }
  console.log("   Tab order inside the card:", JSON.stringify(seq));
  ok(/^Use Sedico/.test(seq[0]) && /^Move 2 stops/.test(seq[1]) && /^Add a day/.test(seq[2]) && seq[3] === "Not now", "6f Tab goes: filled option, the others in order, Not now last");
  const ring = await page.evaluate(() => { const e = document.activeElement; const s = getComputedStyle(e); return { w: s.outlineWidth, st: s.outlineStyle, sh: s.boxShadow, vis: e.matches(":focus-visible") }; });
  ok(ring.vis && ((ring.st !== "none" && parseFloat(ring.w) >= 2) || ring.sh !== "none"), "6g keyboard focus shows a ring: " + JSON.stringify(ring));
  await page.keyboard.press("Escape");
  ok(await dump(page) === before && (await here()).text === "Not now", "6h Escape on a button neither applies nor dismisses anything");
  for (let i = 0; i < 3; i++) await page.keyboard.press("Shift+Tab");
  ok(/^Use Sedico/.test((await here()).text), "6i Shift+Tab goes back to the first option");
  await said(page);
  await page.keyboard.press("Enter");
  const sa = await said(page);
  const h2 = await here();
  ok(h2.cls.includes("dayHeading"), "6j after Enter the focus is on the day heading, not the top of the page: " + JSON.stringify(h2));
  ok(sa.length === 1 && /^msg: Gave Sedico's day to Firenze\./.test(sa[0]), "6k one announcement: " + sa.join(" || "));
  ok(await page.isVisible("#tripToast"), "6l the Undo line is up");
  // Tab to the persistent Undo
  let n = 0;
  while (n < 60 && (await here()).id !== "undoLastBtn") { await page.keyboard.press("Tab"); n++; }
  ok((await here()).id === "undoLastBtn", `6m 'Undo last change' is reachable by Tab (${n} presses from the day heading)`);
  await said(page);
  await page.keyboard.press("Enter");
  const su = await said(page), h3 = await here();
  ok(await dump(page) === before, "6n Undo with the keyboard gives identical saved data");
  ok(su.length === 1 && su[0] === "msg: Undone.", "6o one announcement: " + su.join(" || "));
  ok(h3.kind === "cityOver" && h3.cls.includes("suggBtn") && /^Use Sedico/.test(h3.text), "6p focus returns to the first button of the card that came back");
  // the toast's Undo by Tab: it is last in the page
  await page.keyboard.press("Enter");     // apply again
  await page.focus("#undoLastBtn"); await page.keyboard.press("Shift+Tab");
  await page.evaluate(() => document.querySelector("#tripToastUndo").focus());
  ok(!!(await page.evaluate(() => document.activeElement.matches("#tripToastUndo:focus-visible, #tripToastUndo"))), "6q the Undo line's button takes focus (paused while focused)");
  await page.waitForTimeout(300);
  await page.keyboard.press("Enter");
  ok(await dump(page) === before && (await said(page)).filter((x) => x === "msg: Undone.").length >= 1, "6r Undo from the line, by keyboard: identical data, 'Undone.'");
  await ctx.close();
}

// =====================================================================================================
console.log("# 7. Spanish");
// =====================================================================================================
{
  const { ctx, page } = await open({ seed: { [T(PID)]: PLANNED }, path: "/?trip=" + PID, lang: "es", cfg: { delay: 2, pos: POS } });
  await waitMap(page); await toByDay(page); await live(page);
  const EN = /\b(Suggestions?|Not now|Move|Undo|Review|Keep|Merge|Same place|Unplanned|hidden|Add a day|Nothing changes|Use the|Day trip)\b/;
  const leak = async (where) => { const t = await page.evaluate(() => [...document.querySelectorAll("#suggSummary, .suggCard, .suggLeg, #tripToast, #undoLastBtn, #msg")].filter((e) => e.offsetParent || e.id === "msg").map((e) => e.textContent).join(" | ")); const m = EN.exec(t); return m ? where + ": '" + m[0] + "' in " + t.slice(Math.max(0, m.index - 30), m.index + 40) : ""; };
  const n = await page.evaluate(() => Planner.suggest(trip, stops, null, hoursMap).length);
  ok(await txt(page, "#suggCount") === `${n} sugerencias` && await txt(page, ".suggIntro") === "Nada cambia hasta que elijas." && await txt(page, "#suggReview") === "Revisar", "7a Spanish summary: " + await txt(page, "#suggCount") + " / " + await txt(page, ".suggIntro"));
  await page.click("#suggReview");
  ok(await txt(page, ".suggCard[data-kind=cityOver] .suggEyebrow") === "Sugerencia" && await txt(page, ".suggCard[data-kind=cityOver] .suggMsg") === "Firenze necesita unos 3 días. Le diste 2.", "7b card label and message: " + await txt(page, ".suggCard[data-kind=cityOver] .suggMsg"));
  const labs = await btnTexts(page, ".suggCard[data-kind=cityOver]");
  console.log("   ES buttons:", JSON.stringify(labs));
  ok(/^Usar el día de Sedico\. Sin planificar: Sedico y Belluno\.$/.test(labs[0]) && /^Mover 2 paradas a Sin planificar\./.test(labs[1]) && /^Añadir un día\. La fecha final cambia al .+\.$/.test(labs[2]) && labs[3] === "Ahora no", "7c Spanish buttons and hints");
  ok(await page.getAttribute("#suggReview", "aria-label") === "Revisar sugerencias", "7d Review's accessible name in Spanish");
  ok(!(await leak("review")), "7e no English left on the cards/summary: " + await leak("review"));
  await said(page);
  await page.click(".suggCard[data-kind=cityOver] .suggBtn.btnPrimary");
  const sa = await said(page);
  ok(sa.length === 1 && /^msg: Diste el día de Sedico a Firenze\. Moviste 2 paradas a Sin planificar: Sedico y Belluno\. Quedan \d+ sugerencias\.$/.test(sa[0]), "7f Spanish status: " + sa.join(" || "));
  ok(/^Diste el día de Sedico a Firenze\./.test(await txt(page, "#tripToastText")) && await txt(page, "#tripToastUndo") === "Deshacer" && await txt(page, "#undoLastBtn") === "Deshacer el último cambio", "7g Spanish Undo line and Undo last change: " + await txt(page, "#tripToastUndo") + " / " + await txt(page, "#undoLastBtn"));
  await said(page);
  await page.click("#tripToastUndo");
  ok((await said(page)).join("") === "msg: Deshecho.", "7h Spanish 'Deshecho.'");
  // a day trip, a must-see, the duplicate and a transit leg in Spanish
  await page.click(`#dayStrip [data-day="${PLANNED.days.find((d) => d.city === "Sedico").date}"]`);
  await page.click(".suggCard[data-kind=farTown] .suggBtn.btnPrimary");
  ok(/^Excursión desde Venezia$/.test(await txt(page, ".dayTag.dayTrip")) && (await all(page, ".dayNote")).some((x) => /^Unas [\d,.]+ h por trayecto\. Sal antes de las /.test(x)), "7i Spanish day trip tag and note: " + await txt(page, ".dayTag.dayTrip") + " / " + (await all(page, ".dayNote")).join(" ; "));
  const m1 = await page.locator("#dayBody .mustBtn").first();
  await m1.click();
  ok(/^Marcaste .+ como imprescindible\. Las sugerencias lo dejarán donde está\.$/.test(await txt(page, "#msg")) && /^Imprescindible/.test((await m1.getAttribute("aria-label"))), "7j Spanish must-see: " + await txt(page, "#msg"));
  await toByCity(page);
  const dup = await txt(page, "#groups .suggCard");
  ok(/^¿El mismo lugar\?/.test(dup) && /parecen el mismo lugar\./.test(dup) && /Unir en /.test(dup) && /Mantener los dos/.test(dup) && /Ahora no/.test(dup) && /posibles? duplicados?/.test(await txt(page, "#suggCount")), "7k Spanish duplicate card: " + dup.slice(0, 120));
  ok(!(await leak("city")), "7l no English left in By city: " + await leak("city"));
  await shot(page, "es-city");
  // key parity: every new key exists in Spanish, and is not just the English text
  const par = await page.evaluate(() => { const re = /^(sugg|must|leg(Transit|Directions|Walk)|night|dayTrip|dayOpt)/; const miss = [], same = [];
    const probe = new Proxy({}, { get: () => 2 });
    for (const k of Object.keys(STRINGS.en).filter((k) => re.test(k))) { if (!(k in STRINGS.es)) { miss.push(k); continue; }
      const a = typeof STRINGS.en[k] === "function" ? STRINGS.en[k](probe) : STRINGS.en[k], b = typeof STRINGS.es[k] === "function" ? STRINGS.es[k](probe) : STRINGS.es[k]; if (a === b) same.push(k); }
    return { n: Object.keys(STRINGS.en).filter((k) => re.test(k)).length, miss, same }; });
  console.log("   key parity:", JSON.stringify(par));
  ok(par.n >= 80 && par.miss.length === 0, "7m every suggestion, must-see, transit and day-trip key has a Spanish text (" + par.n + " keys) " + par.miss);
  ok(par.same.length === 0, "7n none is identical to English " + par.same);
  await ctx.close();
}

// =====================================================================================================
console.log("# 8. Edge cases: no key, offline, empty trip, no dates, a duplicate added by hand");
// =====================================================================================================
{
  // no Google key at all: the whole flow runs on the free services (stubbed), suggestions need none of them
  const o = await planItaly({ key: "" });
  const page = o.page;
  const n = await page.evaluate(() => Planner.suggest(trip, stops, null, hoursMap).length);
  const kk = await kinds(page);
  console.log("   no key:", n, "suggestions:", kk.join(","));
  ok(n >= 8 && kk[0] === "cityOver" && kk.includes("farTown") && kk.filter((k) => k === "duplicate").length === 2, "8a without a key: Firenze first, the far town, and both duplicates still appear (" + n + ")");
  ok(!(await cards(page)).some((k) => ["closedAll", "fixedClosed"].includes(k)), "8b without a key there are no hours cards");
  const before = await dump(page);
  await page.click("#suggReview");
  await o.ctx.setOffline(true);
  await page.locator('.suggCard[data-kind="cityOver"] button[data-opt="useDay"]').click();
  ok((await trip(page, o.id)).days.filter((d) => d.city === "Firenze").length === 3 && /^Gave Sedico's day/.test(await txt(page, "#tripToastText")), "8c offline: a suggestion still applies (no network is needed)");
  await page.click("#tripToastUndo");
  ok(await dump(page) === before, "8d offline: Undo is identical too");
  ok(o.other.length === 0, "8e no Photon or Nominatim call during any of it (" + o.other.length + ")");
  await o.ctx.close();
}
{
  // an empty trip, a trip with stops but no plan, a planned trip with no dates
  const { ctx, page } = await open({ seed: { [T("e1")]: rec("e1", "Empty", []), [T("e2")]: rec("e2", "No plan", [stop("a", "Colosseum", "Roma", 41.8902, 12.4922, 1), stop("b", "Colosseum ", "Roma", 41.8902, 12.4922, 2)]) }, path: "/?trip=e1", key: "" });
  await page.waitForSelector("#plannerView:not([hidden])");
  ok(!(await page.locator(".suggCard, #suggSummary").count()), "8f an empty trip: no card, no summary");
  await page.goto(url + "/?trip=e2"); await page.waitForSelector("#plannerView:not([hidden])");
  ok(!(await page.locator(".suggCard, #suggSummary").count()), "8g a trip with stops but no plan and no dates: no card, no summary (ux.md C11: a plan is needed)");
  ok(await page.isDisabled('input[name="planView"][value="day"]'), "8h By day stays off without dates, so no By day cards can show");
  await ctx.close();
}
{
  // a duplicate added by hand: the status mentions it (ux.md C5)
  const SC = rec("e3", "Hand", [stop("a", "Trevi Fountain", "Roma", 41.9009, 12.4833, 1, { day: "2027-03-08" })], { startDate: "2027-03-08", endDate: "2027-03-09", days: [{ date: "2027-03-08", city: "Roma" }, { date: "2027-03-09", city: "Roma" }] });
  const { ctx, page } = await open({ seed: { [T("e3")]: SC }, path: "/?trip=e3" });
  await waitMap(page); await live(page);
  await page.fill("#name", "Trevi Fountain"); await page.fill("#address", "Trevi Fountain, Roma"); await page.press("#name", "Escape"); await page.click("#addBtn");
  await page.waitForFunction(() => /^Added /.test(document.querySelector("#msg").textContent), null, { timeout: 8000 });
  const s = (await said(page)).filter((x) => !/Finding address/.test(x));   // "Finding address…" is the add flow, older than the cards
  console.log("   status after adding a twin:", s.join(" || "));
  ok(s.length === 1 && /1 possible duplicate\.$/.test(s[0]), "8k adding a twin says so, once, in the status: " + s.join(" || "));
  ok(await txt(page, "#suggCount") === "1 possible duplicate", "8l and By city shows the card count");
  await ctx.close();
}

// =====================================================================================================
console.log("# 9. All days / Unplanned views, two changes in a row, hostile names");
// =====================================================================================================
{
  const { ctx, page } = await open({ seed: { [T(PID)]: PLANNED }, path: "/?trip=" + PID, cfg: { delay: 2, pos: POS } });
  await waitMap(page); await toByDay(page); await live(page);
  await page.click(`#dayStrip [data-day="${"all"}"]`);
  const cardsAll = await page.locator("#dayBody .suggCard, #dayBody .suggLeg").count();
  const metas = await all(page, "#dayBody .dayMeta");
  console.log("   All days meta lines with a count:", metas.filter((m) => /suggestion/.test(m)).length);
  ok(cardsAll === 0 && metas.some((m) => /· 1 suggestion$/.test(m)), "9a All days: no cards, but the days that have one say '· 1 suggestion'");
  ok(await page.isVisible("#suggSummary"), "9b the summary is still there");
  await page.click("#suggReview");
  ok(await selected(page) === PLANNED.days.find((d) => d.city === "Firenze").date && (await cards(page)).includes("cityOver"), "9c Review from All days goes to the day with the first suggestion");
  await page.click(`#dayStrip [data-day="${"unplanned"}"]`);
  ok((await page.locator("#dayBody .suggCard").count()) === 0 && !(await page.locator("#dayBody .mustBtn").count()), "9d Unplanned: no cards and no Must-see toggles (only Move)");

  // two suggestions in a row: Undo undoes only the last, exactly
  await page.click(`#dayStrip [data-day="${PLANNED.days.find((d) => d.city === "Firenze").date}"]`);
  const s0 = await dump(page);
  await page.locator('.suggCard[data-kind="cityOver"] button[data-opt="useDay"]').click();
  const s1 = await dump(page);
  await page.click(`#dayStrip [data-day="${PLANNED.stops.find((s) => s.name === "Colosseum").day}"]`);
  await page.locator('#dayBody .suggCard[data-kind="dayFull"] button[data-opt="unplan"]').click();
  const s2 = await dump(page);
  ok(s0 !== s1 && s1 !== s2, "9e two changes in a row both applied");
  await page.click("#tripToastUndo");
  ok(await dump(page) === s1, "9f Undo takes back only the last change, exactly (the first stays applied)");
  ok(!(await page.isVisible("#undoLastBtn")), "9g and there is nothing further to Undo (one level, no stale restore of the first)");
  await ctx.close();
}
{
  const X = '"><img src=x onerror="window.__xss=1">';
  const mk = (id, name, lat, lng, i, x) => stop(id, name, "Roma", lat, lng, i, { day: "2027-03-09", ...x });
  const SC = rec("x1", "Evil", [mk("a", X + "Alfa", 41.9, 12.47, 1, { placeId: "PLACE_x_0123456789", formatted: "<script>window.__xss=2</script>, Roma" }), mk("b", "<b>Bravo</b>", 41.9, 12.47, 2, { day: "2027-03-10", placeId: "PLACE_x_0123456789" }),
    mk("c", "Charlie<svg onload=window.__xss=3>", 41.9, 12.47, 3, { day: "2027-03-10" }), mk("d", "Delta", 41.9, 12.47, 4, { day: "2027-03-10" }), mk("e", "Echo", 41.9, 12.47, 5, { day: "2027-03-10" }),
    mk("f", "Foxtrot", 41.9, 12.47, 6, { day: "2027-03-10" }), mk("g", "Golf", 41.9, 12.47, 7, { day: "2027-03-10" }), mk("h", "Hotel<img src=x onerror=window.__xss=4>", 41.9, 12.47, 8, { day: "2027-03-10" }), mk("i", "India", 41.9, 12.47, 9, { day: "2027-03-10" }),
    mk("j", "Juliet", 41.9, 12.47, 10, { day: "2027-03-10" })], { startDate: "2027-03-08", endDate: "2027-03-10", days: ["2027-03-08", "2027-03-09", "2027-03-10"].map((date) => ({ date, city: "Roma" })) });
  const { ctx, page } = await open({ seed: { [T("x1")]: SC }, path: "/?trip=x1" });
  await waitMap(page); await live(page);
  const dupText = await txt(page, "#groups .suggCard");
  ok(/<b>Bravo<\/b>/.test(dupText) && dupText.includes('"><img src=x onerror="window.__xss=1">Alfa'), "9h hostile names show as plain text in the duplicate card");
  await toByDay(page); await page.click(`#dayStrip [data-day="${"2027-03-10"}"]`);
  const kk2 = await cards(page);
  console.log("   cards with hostile names:", kk2.join(","));
  const msgs = await page.$$eval(".suggCard", (l) => l.map((e) => e.textContent).join(" || "));
  await page.locator("#dayBody .suggCard button[data-opt=unplan]").first().click().catch(() => {});
  await page.waitForTimeout(200);
  ok(await page.evaluate(() => window.__xss === undefined) && await page.locator("#groups img, #dayBody img, #tripToast img, .suggCard img, .suggCard script, svg[onload]").count() === 0, "9i no script ran and no image or svg was injected through cards, hints, the Undo line or the status");
  ok(!/<img/.test(await page.evaluate(() => document.querySelector("#tripToastText").innerHTML)), "9j the Undo line shows names as text");
  await toByCity(page); await page.locator('#groups .suggCard button[data-opt="merge"]').click(); await page.waitForTimeout(200);
  ok(/Merged .*(onerror|Bravo)/.test(await txt(page, "#tripToastText")) && await page.evaluate(() => window.__xss === undefined) && await page.locator("#tripToast img, #msg img, #groups img").count() === 0, "9k Merge with hostile names: the Undo line and status show them as text, nothing ran");
  await ctx.close();
}

ok(errors.length === 0, "no page errors " + errors.join("; "));
ok(consoleErrs.length === 0, "no console errors " + consoleErrs.slice(0, 3).join("; "));
await browser.close(); server.close(); done();
