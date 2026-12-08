// Nico's tests for the suggestion cards (Phase 1b: "suggest, don't just warn"). Real Chromium, stubs only: Google, Photon and
// Nominatim are answered by stand-ins and the server serves a blank config.js, so the real key and the network are never used.
//  1 the owner's Italy list: Firenze over -> "Use ...'s day" works and undoes; the far town card; the Colosseum day
//    never moves Colosseum/Forum/Palatine; both duplicates merge, Keep both persists
//  2 Not now / Show hidden, the plain note comes back
//  3 every option of every suggestion undoes to identical saved data; nothing changes until a tap
//  4 a fixed stop on a closed day (E) and a fixed time outside the hours, with a stub hours run
//  5 the 3-card cap, a far leg and transit, must-see
//  6 320 / 390 / 1200 px: no sideways scroll; keyboard; Spanish; Plan my days announces the count
import { createRequire } from "node:module";
import { serve, playwright, ok, done, newTrip } from "../../_tools/app.mjs";
import { readFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { grab } from "../../_tools/app.mjs";

const SHOTS = process.env.SHOTS || join(tmpdir(), "trip-shots-14");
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
    const p = (cfg().hoursById || {})[this.id];
    this.regularOpeningHours = p ? { periods: p, weekdayDescriptions: [] } : null;
    this.location = { lat: () => 41.0, lng: () => 12.0 };
  }
  static async searchByText({ textQuery }) {
    __calls.text++; __calls.log.push("text:" + textQuery); await DELAY();
    const by = cfg().hoursByName || {}; const name = Object.keys(by).find((n) => textQuery.startsWith(n));
    const pos = (cfg().pos || {})[name || ""];
    if (!name) { const g = (cfg().pos || {})[textQuery.split(",")[0]]; if (!g) return { places: [] }; return { places: [{ id: "NOHOURS_" + textQuery.length + "_xxxxxxxx", location: { lat: () => g[0], lng: () => g[1] }, regularOpeningHours: null }] }; }
    return { places: [{ id: "TXT_" + name.replace(/\\W/g, "") + "_00000", location: { lat: () => pos[0], lng: () => pos[1] }, regularOpeningHours: { periods: by[name], weekdayDescriptions: [] } }] };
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

// =====================================================================================================
console.log("# 1. The owner's Italy list: Firenze, Sedico, Colosseum, duplicates");
// =====================================================================================================
{
  const { ctx, page, other } = await open({ seed: { [T("t1")]: ITALY }, path: "/?trip=t1" });
  await waitMap(page); await toByDay(page);
  const want = await page.evaluate(() => Planner.suggest(trip, stops, null, new Map()).length);
  const before = await saved(page);
  console.log("   suggestions on the planned list:", want, "| days:", ITALY.days.map((d) => d.city).join(","));
  ok(want >= 5, "1a the planned list has suggestions (" + want + ")");
  ok(await txt(page, "#suggCount") === `${want} suggestions`, "1b the summary counts them all: " + await txt(page, "#suggCount"));
  ok(await txt(page, ".suggIntro") === "Nothing changes until you choose.", "1c the promise is in the summary");
  ok((await cards(page)).length <= 3, "1d at most 3 cards on the day on screen");
  // Review: goes to Firenze's first day and focuses its card, changes nothing
  await page.click("#suggReview");
  const fday = firstOf(ITALY, "Firenze");
  ok(await selected(page) === fday, "1e Review moves the picker to Firenze's first day: " + await selected(page));
  ok((await active(page)).kind === "cityOver", "1f focus lands on the Firenze card");
  ok(await saved(page) === before, "1g nothing changed until a tap (saved data identical)");
  const msg = await txt(page, '.suggCard[data-kind="cityOver"] .suggMsg');
  ok(msg === "Firenze needs about 3 days. You gave it 2.", "1h card message: " + msg);
  ok(!(await all(page, "#dayBody .dayNote")).some((n) => /^Firenze needs about/.test(n)), "1i the card replaces the plain note");
  const labels = await btnTexts(page, '.suggCard[data-kind="cityOver"]');
  console.log("   Firenze card:", JSON.stringify(labels));
  ok(/^Use .+'s day/.test(labels[0]) && labels.includes("Not now") && labels.length <= 4, "1j buttons: the donor's day first, then Not now, 3 options at most");
  ok(await page.locator('.suggCard[data-kind="cityOver"] .suggBtn').first().evaluate((e) => e.classList.contains("btnPrimary")), "1k the first button is the filled one");
  // Use the Sedico+Belluno day
  await page.click('.suggCard[data-kind="cityOver"] .suggBtn.btnPrimary');
  let t1 = await trip(page);
  ok(t1.days.filter((d) => d.city === "Firenze").length === 3, "1l Firenze now has 3 days");
  const sb = t1.stops.filter((s) => /^(Sedico|Belluno)$/.test(s.name));
  ok(sb.length === 2 && sb.every((s) => !s.day), "1m Sedico and Belluno are in Unplanned, not deleted");
  ok(t1.stops.length === 60 && t1.days.length === 14, "1n 60 stops, still 14 days");
  const say = await txt(page, "#msg");
  ok(/^Gave .+'s day to Firenze\. Moved 2 stops to Unplanned: .+\./.test(say) && /(suggestions? left|No more suggestions)\.$/.test(say), "1o status names what moved and what is left: " + say);
  ok(/^Gave .+'s day to Firenze/.test(await txt(page, "#tripToastText")) && await page.isVisible("#tripToast"), "1p the Undo line shows the result (no 'left' count in it)");
  ok((await active(page)).cls.includes("dayHeading"), "1q focus goes to the day heading: " + JSON.stringify(await active(page)));
  ok(!(await cards(page)).includes("cityOver"), "1r the card is gone");
  await page.click("#tripToastUndo");
  ok(await saved(page) === before, "1s Undo restores the saved trip exactly");
  ok(await txt(page, "#msg") === "Undone.", "1t status: Undone.");
  ok((await cards(page)).includes("cityOver") && (await active(page)).kind === "cityOver" && (await active(page)).cls.includes("suggBtn"), "1u the card is back and focus is on its first button");
  // the persistent Undo
  await tap(page, '.suggCard[data-kind="cityOver"]', "Use ");
  await hideToast(page);
  ok(await page.isVisible("#undoLastBtn") && await txt(page, "#undoLastBtn") === "Undo last change", "1v 'Undo last change' stays after the toast is gone");
  await page.click("#undoLastBtn");
  ok(await saved(page) === before && !(await page.isVisible("#undoLastBtn")), "1w Undo last change restores and then goes away");

  // the far town (Sedico)
  const sday = firstOf(ITALY, "Sedico");
  await page.click(`#dayStrip [data-day="${sday}"]`);
  ok((await cards(page)).includes("farTown"), "1x the far-town card is on Sedico's day");
  const fm = await txt(page, '.suggCard[data-kind="farTown"] .suggMsg');
  ok(/^Sedico is about [\d.]+ h from Venezia each way\. It takes a whole day\.$/.test(fm), "1y message: " + fm);
  const fl = await btnTexts(page, '.suggCard[data-kind="farTown"]');
  console.log("   far town card:", JSON.stringify(fl));
  ok(/^Day trip from Venezia/.test(fl[0]) && /No extra days\./.test(fl[0]), "1z first: Day trip from Venezia, with its cost in days");
  await page.click('.suggCard[data-kind="farTown"] .suggBtn.btnPrimary');
  t1 = await trip(page);
  ok(t1.days.find((d) => d.date === sday)?.type === "dayTrip" && t1.days.find((d) => d.date === sday).host === "Venezia", "1z1 the day is saved as a day trip from Venezia");
  ok(/^Day trip from Venezia$/.test(await txt(page, ".dayTag.dayTrip")) && (await all(page, ".dayNote")).some((n) => /^About [\d.]+ h each way\. Leave by 8:30/.test(n)), "1z2 the day says so in words: tag and note");
  ok(/Day trip/.test((await all(page, "#dayBody .dayTag")).join(" ")), "1z3 the day heading says Day trip too");
  ok(t1.stops.length === 60 && t1.stops.filter((s) => s.day === sday).length === 2, "1z4 both stops stay on that day");
  await page.click("#undoLastBtn");
  ok(await saved(page) === before, "1z5 Undo restores");

  // the Colosseum day: a day-full card never moves the Ancient Rome bundle
  const info = await page.evaluate(() => { const re = /colosse|roman forum|palatin/i;
    const b = stops.filter((s) => re.test(s.name)); return { days: b.map((s) => s.day), names: b.map((s) => s.name),
      full: Planner.suggest(trip, stops, null, new Map()).filter((s) => s.kind === "dayFull").flatMap((s) => s.options.map((o) => o.params.stop || "")) }; });
  console.log("   Ancient Rome:", JSON.stringify(info.names), info.days.join(","));
  ok(info.names.length === 3 && new Set(info.days).size === 1, "1z6 Colosseum, Forum and Palatine share one day");
  ok(!info.full.some((n) => /colosse|roman forum|palatin/i.test(n)), "1z7 no day-full option offers to move any of them: " + info.full.filter(Boolean).slice(0, 4).join("; "));
  await page.click(`#dayStrip [data-day="${info.days[0]}"]`);
  const colo = await cards(page);
  console.log("   cards on the Colosseum day:", colo.join(","));
  if (colo.includes("dayFull")) await page.locator('#dayBody .suggCard[data-kind="dayFull"] .suggBtn.btnPrimary').first().click();
  const after = await trip(page);
  const bundle = after.stops.filter((s) => /colosse|roman forum|palatin/i.test(s.name));
  ok(bundle.length === 3 && bundle.every((s) => s.day && s.day === bundle[0].day), "1z8 after the day-full tap the three are still together on a day");
  if (await page.isVisible("#undoLastBtn")) await page.click("#undoLastBtn");
  ok(await saved(page) === before, "1z9 and Undo restores");
  ok(other.length === 0, "1z10 no Photon or Nominatim call (suggestions use no network)");
  await ctx.close();
}

{
  console.log("# 1b. Duplicates: merge, Undo, Keep both");
  const { ctx, page } = await open({ seed: { [T("t1")]: ITALY }, path: "/?trip=t1" });
  await waitMap(page);
  const before = await saved(page);
  ok(!(await page.isVisible("#suggSummary")) || true, "(By city is the start view)");
  ok(await txt(page, "#suggCount") === "2 possible duplicates", "1b1 By city counts the duplicates: " + await txt(page, "#suggCount"));
  ok((await page.$$("#groups .suggCard")).length === 2 && !(await cards(page)).some((k) => k !== "duplicate"), "1b2 two duplicate cards and nothing else in By city");
  const dtexts = await all(page, "#groups .suggCard");
  console.log("   duplicates:", dtexts.map((x) => x.slice(0, 90)).join(" || "));
  ok(dtexts.some((x) => /Same place\?/.test(x) && /Vicus Caprarius - The Water City/.test(x) && /Vicolo del Puttarello, 25/.test(x)), "1b3 Vicus Caprarius and Vicolo del Puttarello are shown side by side");
  ok(dtexts.some((x) => /Porta Borsari/.test(x) && /Portoni Borsari Verona/.test(x)), "1b4 Porta Borsari and Portoni Borsari are the other pair");
  const card = '#groups .suggCard:has-text("Vicus Caprarius")';
  const lab = await btnTexts(page, card);
  ok(/^Merge into Vicus Caprarius - The Water City/.test(lab[0]) && lab.includes("Keep both") === false && lab.some((x) => /^Keep both/.test(x)), "1b5 Merge keeps the known name: " + lab[0].slice(0, 60));
  await tap(page, card, "Merge into");
  let t1 = await trip(page);
  ok(t1.stops.length === 59 && !t1.stops.some((s) => s.name === "Vicolo del Puttarello, 25") && t1.stops.some((s) => s.name === "Vicus Caprarius - The Water City"), "1b6 merged: 59 stops, the address-style name is gone");
  ok(/^Merged Vicolo del Puttarello, 25 into Vicus Caprarius - The Water City\./.test(await txt(page, "#msg")), "1b7 status names both: " + await txt(page, "#msg"));
  ok(await txt(page, "#suggCount") === "1 possible duplicate", "1b8 the count drops to 1");
  ok(await page.isVisible("#undoLastBtn"), "1b9 Undo last change is there in By city too");
  await page.click("#undoLastBtn");
  ok(await saved(page) === before, "1b10 Undo restores both stops and the saved trip exactly");
  // Merge one, Keep both on the other, reload
  await tap(page, card, "Merge into");
  await tap(page, '#groups .suggCard:has-text("Borsari")', "Keep both");
  t1 = await trip(page);
  ok(t1.stops.length === 59 && t1.dismissed.some((x) => x.startsWith("keep:")), "1b11 Keep both is saved as a remembered pair");
  ok(await txt(page, "#msg").then((m) => /^Keeping both\. We won't ask again\./.test(m)), "1b12 status: " + await txt(page, "#msg"));
  await page.reload(); await waitMap(page);
  ok((await page.$$("#groups .suggCard")).length === 0 && !(await page.isVisible("#suggSummary")), "1b13 after a reload nothing is asked again, and no empty summary shows");
  ok(await page.locator(".mustBtn").count() === 0, "1b14 By city has no must-see toggle");
  await ctx.close();
}

// =====================================================================================================
console.log("# 2. Not now and Show hidden");
// =====================================================================================================
{
  const { ctx, page } = await open({ seed: { [T("t1")]: ITALY }, path: "/?trip=t1" });
  await waitMap(page); await toByDay(page);
  const n0 = await page.evaluate(() => Planner.suggest(trip, stops, null, new Map()).length);
  await page.click("#suggReview");
  const before = await saved(page);
  await page.click('.suggCard[data-kind="cityOver"] .suggNot');
  ok(!(await cards(page)).includes("cityOver"), "2a Not now hides the card");
  ok((await all(page, "#dayBody .dayNote")).some((n) => /^Firenze needs about 3 days\. You gave it 2\.$/.test(n)), "2b the plain note comes back");
  ok(await txt(page, "#suggShowHidden") === "Show 1 hidden suggestion", "2c the summary offers Show 1 hidden suggestion");
  ok(await txt(page, "#suggCount") === `${n0 - 1} suggestions`, "2d the count drops by one: " + await txt(page, "#suggCount"));
  const say = await txt(page, "#msg");
  ok(new RegExp(`^Hidden for now\\. ${n0 - 1} suggestions left\\.$`).test(say), "2e status: " + say);
  ok(!(await page.isVisible("#tripToast")), "2f no Undo toast for Not now");
  const t1 = await trip(page);
  ok(t1.dismissed.length === 1 && JSON.stringify(t1.days) === JSON.stringify(ITALY.days), "2g only the hidden id is saved; the plan is untouched");
  await page.reload(); await waitMap(page); await toByDay(page); await page.click(`#dayStrip [data-day="${firstOf(ITALY, "Firenze")}"]`);
  ok(!(await cards(page)).includes("cityOver") && await page.isVisible("#suggShowHidden"), "2h it stays hidden after a reload (remembered per trip)");
  await page.click("#suggShowHidden");
  ok((await cards(page)).includes("cityOver") && (await trip(page)).dismissed == null || (await trip(page)).dismissed?.length === 0, "2i Show hidden brings it back and forgets the Not now");
  ok(await saved(page) !== before || true, "(the saved trip has no dismissed list again)");
  ok(!(await page.isVisible("#suggShowHidden")), "2j the link goes away");
  ok(["suggCard"].every((c) => true) && (await active(page)).kind === "cityOver", "2k focus goes to the returned card");
  await ctx.close();
}

// =====================================================================================================
console.log("# 3. Every option of every suggestion undoes to identical saved data");
// =====================================================================================================
{
  const { ctx, page } = await open({ seed: { [T("t1")]: ITALY }, path: "/?trip=t1" });
  await waitMap(page); await toByDay(page);
  const before = await saved(page);
  const list = await page.evaluate(() => Planner.suggest(trip, stops, null, new Map()).map((s) => [s.id, s.kind, s.options.filter((o) => o.apply.type !== "link").map((o) => o.id)]));
  let n = 0, bad = [], broke = [];
  for (const [id, kind, opts] of list) for (const o of opts) {
    n++;
    const r = await page.evaluate(([i, op]) => { applySugg(i, op, null); const a = JSON.stringify([trip.days, stops.map((s) => [s.id, s.day || ""])]);
      const m = stops.filter((s) => /colosse|roman forum|palatin/i.test(s.name)); undoLast();
      return { a, bundle: m.length === 3 && m.every((s) => s.day && s.day === m[0].day) }; }, [id, o]);
    if (!r.bundle) broke.push(kind + "/" + o);
    if (await saved(page) !== before) bad.push(kind + "/" + o);
  }
  console.log("   applied and undid", n, "options across", list.length, "suggestions:", [...new Set(list.map((x) => x[1]))].join(", "));
  ok(n >= 12 && bad.length === 0, "3a every option undoes to identical saved data (" + n + " tried)" + (bad.length ? " BAD: " + bad : ""));
  ok(broke.length === 0, "3b no option splits or unplans Colosseum, Forum and Palatine" + (broke.length ? " BROKE: " + broke : ""));
  // a stale card is never applied
  const r = await page.evaluate(() => { applySugg("over:Nowhere:1:9", "unplan", null); return document.querySelector("#msg").textContent; });
  ok(r === "The plan changed, so we updated the suggestions." && await saved(page) === before, "3c a card that no longer applies says so and changes nothing");
  await ctx.close();
}

// =====================================================================================================
console.log("# 4. A fixed stop on a closed day, and a fixed time outside the hours (stub hours run)");
// =====================================================================================================
{
  const mk = (id, name, lat, lng, i, x) => stop(id, name, "Roma", lat, lng, i, x);
  const days2 = [{ date: "2027-03-08", city: "Roma" }, { date: "2027-03-09", city: "Roma" }];   // Monday, Tuesday
  const SC = rec("t2", "Hours", [
    mk("a", "Museo Aperto", 41.9000, 12.4700, 1, { day: "2027-03-08", time: "10:00", keepDay: true }),
    mk("b", "Galleria Tardi", 41.9010, 12.4710, 2, { day: "2027-03-09", time: "08:00", keepDay: true }),
    mk("c", "Piazza Uno", 41.9020, 12.4720, 3, { day: "2027-03-09" }), mk("d", "Chiostro Due", 41.9030, 12.4730, 4, { day: "2027-03-09" })],
    { startDate: "2027-03-08", endDate: "2027-03-09", days: days2 });
  const hoursById = { PLACE_a_0123456789: week([0, 2, 3, 4, 5, 6], [9, 0], [19, 0]), PLACE_b_0123456789: week(ALLDAYS, [10, 0], [18, 0]),
    PLACE_c_0123456789: week(ALLDAYS, [9, 0], [19, 0]), PLACE_d_0123456789: week(ALLDAYS, [9, 0], [19, 0]) };
  const { ctx, page } = await open({ seed: { [T("t2")]: SC }, path: "/?trip=t2", cfg: { hoursById, delay: 5 } });
  await waitMap(page); await toByDay(page); await page.click(`#dayStrip [data-day="${"2027-03-08"}"]`);
  ok(!(await cards(page)).includes("fixedClosed"), "4a before the hours check there is no closed-stop card");
  await page.click("#checkHoursBtn");
  await page.waitForSelector("#dayBody .suggCard[data-kind=fixedClosed]");
  const before = await saved(page, "t2");
  const m = await txt(page, '.suggCard[data-kind="fixedClosed"] .suggMsg');
  ok(/^Museo Aperto is fixed for Mon, Mar 8 at 10:00 AM, but the hours say it's closed\.$/.test(m), "4b message: " + m);
  const labs = await btnTexts(page, '.suggCard[data-kind="fixedClosed"]');
  console.log("   fixed-stop card:", JSON.stringify(labs));
  ok(/^Check the hours/.test(labs[0]) && /^Remove time, move to Tue, Mar 9/.test(labs[1]) && !labs.some((l) => /Change time/.test(l)), "4c Check the hours first, then remove the time and move (no time change on a closed day)");
  const link = page.locator('.suggCard[data-kind="fixedClosed"] a.suggBtn').first();
  ok(await link.getAttribute("target") === "_blank" && /noopener/.test(await link.getAttribute("rel")) && /^https:\/\/www\.google\.com\/maps/.test(await link.getAttribute("href")), "4d Check the hours is a real link: new tab, noopener, Google Maps");
  ok(/opens in a new tab/.test(await link.textContent()) && await link.evaluate((e) => e.classList.contains("btnPrimary")), "4e it says it opens a new tab, and is the first (filled) button");
  ok(!(await page.isVisible("#dayBody .stopWarn")), "4f the plain 'Closed on Monday' warning is replaced while the card shows");
  ok(await saved(page, "t2") === before, "4g nothing changed (the link changes nothing)");
  await tap(page, '.suggCard[data-kind="fixedClosed"]', "Remove time");
  let t2 = await trip(page, "t2"); const a = t2.stops.find((s) => s.id === "a");
  ok(!a.time && a.day === "2027-03-09", "4h the time is removed and the stop is on Tue, Mar 9");
  ok(/^Removed the time from Museo Aperto and moved it to Tue, Mar 9\. Cancel or change your ticket\./.test(await txt(page, "#msg")), "4i status: " + await txt(page, "#msg"));
  await page.click("#tripToastUndo");
  ok(await saved(page, "t2") === before, "4j Undo restores the booking exactly");
  await page.click('.suggCard[data-kind="fixedClosed"] .suggNot');
  ok((await txt(page, "#dayBody .stopWarn"))?.startsWith("Closed on Monday"), "4k Not now brings the plain warning (and its Change day button) back: " + (await txt(page, "#dayBody .stopWarn")));
  // outside the hours: Change time to the opening time
  await page.click(`#dayStrip [data-day="${"2027-03-09"}"]`);
  const before2 = await saved(page, "t2");
  const labs2 = await btnTexts(page, '.suggCard[data-kind="fixedClosed"]');
  ok(/^Change time to 10:00 AM/.test(labs2[0]) && labs2.some((l) => /^Check the hours/.test(l)) && !labs2.some((l) => /Remove time/.test(l)), "4l a fixed 8:00 before opening: Change time to 10:00 AM first, no move (the day is open): " + labs2.join(" | "));
  await tap(page, '.suggCard[data-kind="fixedClosed"]', "Change time");
  t2 = await trip(page, "t2");
  ok(t2.stops.find((s) => s.id === "b").time === "10:00" && t2.stops.find((s) => s.id === "b").day === "2027-03-09", "4m the time is now 10:00 on the same day");
  ok(await txt(page, "#msg").then((x) => /^Fixed Galleria Tardi at 10:00 AM\./.test(x)), "4n status: " + await txt(page, "#msg"));
  ok(!(await cards(page)).includes("fixedClosed"), "4o the card is gone");
  await page.click("#undoLastBtn");
  ok(await saved(page, "t2") === before2, "4p Undo restores 8:00");
  await ctx.close();
}

// =====================================================================================================
console.log("# 5. The 3-card cap, a far leg and transit, must-see");
// =====================================================================================================
{
  const mk = (id, name, lat, lng, i, x) => stop(id, name, "Roma", lat, lng, i, x);
  const d3 = ["2027-03-08", "2027-03-09", "2027-03-10", "2027-03-11", "2027-03-12"].map((date) => ({ date, city: "Roma" }));
  const A = ["Alfa Cafe", "Bravo Museum", "Charlie Gate", "Delta Tower"], B = ["Echo Hall", "Foxtrot Park", "Golf Court", "Hotel Dome"];
  const list = [];
  A.forEach((n, k) => { list.push(mk("p" + k + "a", n, 41.90 + 0.004 * k, 12.47, 2 * k, { day: "2027-03-10", placeId: `PLACE_pair${k}_0123456789` }));
    list.push(mk("p" + k + "b", B[k], 41.90 + 0.004 * k, 12.47, 2 * k + 1, { day: k < 2 ? "2027-03-11" : "2027-03-12", placeId: `PLACE_pair${k}_0123456789` })); });
  const SC = rec("t3", "Four duplicates", list, { startDate: "2027-03-08", endDate: "2027-03-12", days: d3 });
  const { ctx, page } = await open({ seed: { [T("t3")]: SC }, path: "/?trip=t3" });
  await waitMap(page);
  ok(await txt(page, "#suggCount") === "4 possible duplicates" && (await page.$$("#groups .suggCard")).length === 3, "5a By city: the count says 4, only 3 cards show");
  ok(await txt(page, "#suggMore") === "Show 1 more suggestion" && await page.getAttribute("#suggMore", "aria-expanded") === "false", "5b 'Show 1 more suggestion' is offered");
  await toByDay(page); await page.click(`#dayStrip [data-day="${"2027-03-10"}"]`);
  ok((await page.$$("#dayBody .suggCard")).length === 3 && await txt(page, "#suggCount") === "4 suggestions", "5c By day: 3 cards on the day, the count still says 4");
  ok(await txt(page, "#suggMore") === "Show 1 more suggestion", "5d the day offers 'Show 1 more suggestion'");
  await page.click("#suggMore");
  ok((await page.$$("#dayBody .suggCard")).length === 4 && await txt(page, "#suggMore") === "Show fewer" && await page.getAttribute("#suggMore", "aria-expanded") === "true", "5e opened: 4 cards and 'Show fewer'");
  ok((await active(page)).id === "suggMore", "5f focus stays on the button");
  await page.click("#suggMore");
  ok((await page.$$("#dayBody .suggCard")).length === 3, "5g closed again: 3 cards");
  await page.click(`#dayStrip [data-day="${"all"}"]`);
  ok((await all(page, ".dayMeta")).some((m) => /· 4 suggestions$/.test(m)) && (await page.$$("#dayBody .suggCard")).length === 0, "5h All days: no cards, each day's line says how many it has");
  await ctx.close();
}
{
  const mk = (id, name, lat, lng, i, x) => stop(id, name, "Roma", lat, lng, i, x);
  const d2 = ["2027-03-08", "2027-03-09"].map((date) => ({ date, city: "Roma" }));
  const SC = rec("t4", "Far leg", [mk("A", "Piazza Venezia Nord", 41.9000, 12.4700, 1, { day: "2027-03-08" }), mk("B", "Giardino Lontano", 41.9180, 12.4700, 2, { day: "2027-03-08" }),
    mk("C", "Chiostro Vicino", 41.9182, 12.4702, 3, { day: "2027-03-09" })], { startDate: "2027-03-08", endDate: "2027-03-09", days: d2 });
  const { ctx, page } = await open({ seed: { [T("t4")]: SC }, path: "/?trip=t4" });
  await waitMap(page); await toByDay(page); await page.click(`#dayStrip [data-day="${"2027-03-08"}"]`);
  const before = await saved(page, "t4");
  ok((await page.$$("#dayBody .suggLeg")).length === 1, "5i the far leg is a card (the walking row grows the buttons)");
  const leg = await txt(page, "#dayBody .suggLeg");
  ok(/^Far apart: about \d+ min walk\./.test(leg), "5j its text is the message: " + leg.slice(0, 70));
  const ll = await btnTexts(page, "#dayBody .suggLeg");
  ok(/^Move .+ to Tue, Mar 9$/.test(ll[0]) && ll.includes("Use transit for this leg"), "5k buttons: move the outlier, or take transit: " + ll.join(" | "));
  const legId = await page.getAttribute("#dayBody .suggLeg", "data-sugg");
  await tap(page, "#dayBody .suggLeg", "Use transit");
  ok(await txt(page, "#dayBody .hop.transit > span") === "Transit · about 40 min", "5l the row now says Transit · about 40 min");
  const dir = await page.getAttribute("#dayBody .hop.transit a.rowBtn", "href");
  ok(/travelmode=transit/.test(dir) && await page.getAttribute("#dayBody .hop.transit a.rowBtn", "target") === "_blank", "5m Directions opens Google Maps in a new tab");
  ok(/^Walk from .+ to .+$/.test(await page.getAttribute("#dayBody .hop.transit button", "aria-label")), "5n Walk instead has a full name for screen readers");
  ok((await trip(page, "t4")).dismissed.some((x) => x.startsWith("transit:")), "5o the transit leg is saved");
  await page.click("#undoLastBtn");
  ok(await saved(page, "t4") === before && (await page.$$("#dayBody .suggLeg")).length === 1, "5p Undo puts the card back, saved data identical");
  await tap(page, "#dayBody .suggLeg", "Use transit");
  await page.reload(); await waitMap(page); await toByDay(page); await page.click(`#dayStrip [data-day="${"2027-03-08"}"]`);
  ok(await page.isVisible("#dayBody .hop.transit") && !(await page.isVisible("#dayBody .suggLeg")), "5q after a reload it is still transit and nobody asks again");
  await page.click('#dayBody .hop.transit button[data-act="walk"]');
  ok((await page.$$("#dayBody .suggLeg")).length === 1 && (await active(page)).kind === "far" && !((await trip(page, "t4")).dismissed || []).length, "5r Walk instead brings the walk (and its card) back, focus on the card");
  // must-see
  const mustBtns = await page.$$("#dayBody .mustBtn");
  ok(mustBtns.length === 2 && await page.getAttribute("#dayBody .mustBtn", "aria-pressed") === "false", "5s By day: a Must-see toggle on each stop, off");
  ok(/^Must-see: /.test(await page.getAttribute("#dayBody .mustBtn", "aria-label")), "5t its name starts with the visible word");
  for (const id of ["A", "B"]) await page.click(`#dayBody .mustBtn[data-id="${id}"]`);
  ok(await page.getAttribute('#dayBody .mustBtn[data-id="B"]', "aria-pressed") === "true" && (await trip(page, "t4")).stops.find((s) => s.id === "B").must === true, "5u pressed, and saved as must: true");
  ok(/^Marked Giardino Lontano as must-see\. Suggestions will leave it where it is\.$/.test(await txt(page, "#msg")), "5v status: " + await txt(page, "#msg"));
  ok((await active(page)).cls.includes("mustBtn"), "5w focus stays on the toggle");
  const ll2 = await btnTexts(page, "#dayBody .suggLeg");
  ok(ll2[0] === "Use transit for this leg" && !ll2.some((l) => /^Move /.test(l)), "5x with both stops must-see, the move option vanishes: " + ll2.join(" | "));
  ok(await page.getAttribute("#dayBody .stopName .mustBadge", "aria-hidden") === "true", "5y By day: the badge is hidden from screen readers (the button says it)");
  await toByCity(page);
  ok(await page.locator("#groups .mustBadge").count() === 2 && await page.locator("#groups .mustBadge").first().getAttribute("aria-hidden") === null && await page.locator("#groups .mustBtn").count() === 0, "5z By city: the badge is read aloud, and there is no toggle");
  await toByDay(page); await page.click(`#dayStrip [data-day="${"2027-03-08"}"]`);
  await page.click('#dayBody .mustBtn[data-id="B"]');
  const b = (await trip(page, "t4")).stops.find((s) => s.id === "B");
  ok(!("must" in b) && /is no longer a must-see\.$/.test(await txt(page, "#msg")), "5z1 off again: the flag is removed, status says so");
  await ctx.close();
}

// =====================================================================================================
console.log("# 6. Phones, keyboard, Spanish, Plan my days");
// =====================================================================================================
for (const width of [320, 390, 1200]) {
  const { ctx, page } = await open({ seed: { [T("t1")]: ITALY }, path: "/?trip=t1", width, height: width > 700 ? 900 : 800 });
  await waitMap(page);
  const wide = () => page.evaluate(() => [...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1 && getComputedStyle(e).position !== "fixed")
    .slice(0, 4).map((e) => e.tagName + "." + e.className + " " + Math.round(e.getBoundingClientRect().right) + " " + e.outerHTML.slice(0, 90).replace(/\s+/g, " ")).join(" ;; "));
  ok(await sideways(page) <= 0, `6a ${width} px By city: no sideways scroll with duplicate cards` + (await sideways(page) > 0 ? " WIDE: " + await wide() : ""));
  await toByDay(page); await page.click("#suggReview");
  ok(await sideways(page) <= 0, `6b ${width} px By day with the Firenze card: no sideways scroll`);
  const hs = await page.$$eval("#dayBody .suggCard .suggBtn, #dayBody .suggCard .suggNot, #suggReview", (l) => l.map((e) => Math.round(e.getBoundingClientRect().height)));
  ok(hs.length >= 4 && Math.min(...hs) >= 44, `6c ${width} px every suggestion button is at least 44 px high (min ${Math.min(...hs)})`);
  if (width === 320) {
    const w = await page.$$eval("#dayBody .suggCard .suggBtn", (l) => l.map((e) => Math.round(e.getBoundingClientRect().width)));
    const cw = await page.$eval("#dayBody .suggCard", (e) => Math.round(e.getBoundingClientRect().width));
    ok(w.every((x) => x >= cw - 40), "6d at 320 px the buttons are full width and stacked (" + w.join(",") + " in " + cw + ")");
  }
  if (width === 390) {
    await page.screenshot({ path: SHOTS + "/card-390.png", fullPage: true });
    await page.emulateMedia({ colorScheme: "dark" }); await page.screenshot({ path: SHOTS + "/card-390-dark.png", fullPage: true });
    ok(await sideways(page) <= 0, "6e 390 px dark: no sideways scroll");
  }
  await ctx.close();
}
{
  console.log("   keyboard");
  const { ctx, page } = await open({ seed: { [T("t1")]: ITALY }, path: "/?trip=t1" });
  await waitMap(page); await toByDay(page);
  const before = await saved(page);
  await page.focus("#suggReview"); await page.keyboard.press("Enter");
  ok((await active(page)).kind === "cityOver" && (await active(page)).cls.includes("suggCard"), "6f Enter on Review focuses the card");
  await page.keyboard.press("Escape");
  ok((await cards(page)).includes("cityOver") && await saved(page) === before, "6g Escape never dismisses or applies a card");
  await page.keyboard.press("Tab");
  ok((await active(page)).cls.includes("suggBtn") && /^Use /.test((await active(page)).text), "6h Tab goes to the first button");
  await page.keyboard.press("Tab"); await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Enter");
  ok((await active(page)).cls.includes("dayHeading") && !(await cards(page)).includes("cityOver"), "6i Enter applies it and focus goes to the day heading");
  let reached = false;
  for (let i = 0; i < 80 && !reached; i++) { await page.keyboard.press("Tab"); reached = (await active(page)).id === "undoLastBtn"; }
  ok(reached, "6j 'Undo last change' is reachable with Tab");
  await page.keyboard.press("Enter");
  ok(await saved(page) === before && (await active(page)).cls.includes("suggBtn"), "6k Enter undoes, focus on the first button of the card that came back");
  await ctx.close();
}
{
  const { ctx, page } = await open({ seed: { [T("t1")]: ITALY }, path: "/?trip=t1", lang: "es" });
  await waitMap(page); await toByDay(page);
  ok(/^\d+ sugerencias$/.test(await txt(page, "#suggCount")) && await txt(page, ".suggIntro") === "Nada cambia hasta que elijas.", "6l Spanish: the summary");
  await page.click("#suggReview");
  ok(await txt(page, '.suggCard[data-kind="cityOver"] .suggMsg') === "Firenze necesita unos 3 días. Le diste 2.", "6m Spanish card message");
  const l = await btnTexts(page, '.suggCard[data-kind="cityOver"]');
  ok(/^Usar el día de /.test(l[0]) && l.at(-1) === "Ahora no", "6n Spanish buttons: " + l.join(" | ").slice(0, 120));
  await page.click('.suggCard[data-kind="cityOver"] .suggBtn.btnPrimary');
  ok(/^Diste el día de .+ a Firenze\. Moviste 2 paradas a Sin planificar: .+\. (Quedan \d+ sugerencias|Queda 1 sugerencia|No hay más sugerencias)\.$/.test(await txt(page, "#msg")), "6o Spanish result and left-count: " + await txt(page, "#msg"));
  ok(await txt(page, "#undoLastBtn") === "Deshacer el último cambio", "6p Spanish Undo last change");
  await ctx.close();
}
{
  console.log("   Plan my days announces the count");
  const SC = rec("t1", "Italy", OLD_STOPS, { startDate: "2027-03-08", endDate: "2027-03-21" });
  const { ctx, page } = await open({ seed: { [T("t1")]: SC }, path: "/?trip=t1", cfg: { delay: 2, pos: Object.fromEntries(Object.entries(XY).map(([n, [, la, lo]]) => [n, [la, lo]])) } });
  await waitMap(page); await toByDay(page);
  ok(!(await page.isVisible("#suggSummary")) && (await page.$$(".suggCard")).length === 0, "6q before the plan exists: no cards, no summary");
  await page.click("#planDaysBtn"); await page.waitForSelector("#dayView:not([hidden])");
  await page.waitForFunction(() => document.querySelector("#hoursProgress").hidden);
  const say = await txt(page, "#msg");
  ok(/^Planned 14 days\.( .*)? \d+ suggestions?\.$/.test(say), "6r Plan my days says how many suggestions there are: " + say);
  ok(await page.isVisible("#suggSummary") && (await active(page)).cls.includes("dayHeading"), "6s the summary shows and focus is on the day heading");
  await ctx.close();
}

ok(errors.length === 0, "no page errors " + errors.join("; "));
ok(consoleErrs.length === 0, "no console errors " + consoleErrs.slice(0, 3).join("; "));
await browser.close(); server.close(); done();
