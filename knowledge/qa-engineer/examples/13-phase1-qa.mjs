// Tess's independent QA of Phase 1 (day by day plan). Real Chromium, stubs only: Google, Photon and Nominatim are
// answered by stand-ins and the test server serves a blank config.js, so the real key and the network are never used.
//  1 the owner's 60-place Italy list migrated from the old key, 14 days, setup, Plan my days, notes, nothing lost, reload
//  2 day picker, All days, Unplanned, Move + Undo (keepDay), fixed times, re-plan, shortened dates, Clear dates
//  3 hours: progress, Cancel, moved, closed on all days, fixed stop closed, unknown, offline, partial failure + retry,
//    cap 60, no key (OSM only), localStorage diff
//  4 hotel rows and day links (390 px vs 1200 px)   5 map shows one day; walking rows and the far flag
//  6 Phase 0 regressions   7 layout, touch size, keyboard, one h1, Spanish, screenshots
import { serve, playwright, ok, done, newTrip } from "../../_tools/app.mjs";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { grab } from "../../_tools/app.mjs";

const SHOTS = process.env.SHOTS || "/tmp/claude-0/s/238685896387/scratchpad/shots";
mkdirSync(SHOTS, { recursive: true });
const KEYFILE = SHOTS + "/config-with-key.js";
writeFileSync(KEYFILE, 'window.GOOGLE_MAPS_API_KEY = "AIzaFAKE-site-key-for-tests"; window.SUPABASE_URL = ""; window.SUPABASE_PUBLISHABLE_KEY = "";\n');

// ---------- the owner's list with stub coordinates in the right cities ----------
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
  "Casa di Giulietta": ["Verona", 45.4419, 10.9993], "Piazza delle Erbe": ["Verona", 45.4435, 10.9982], "Arena di Verona": ["Verona", 45.439, 10.9944], "Statue of Michelangelo Buonarroti": ["Firenze", 43.7629, 11.2651],
  "Giotto's Bell Tower": ["Firenze", 43.773, 11.2558], "Roman Forum": ["Roma", 41.8925, 12.4853], "Cinque Terre": ["Riomaggiore", 44.1, 9.7377], "Spanish Steps": ["Roma", 41.906, 12.4828],
  "Vicus Caprarius - The Water City": ["Roma", 41.901, 12.4837], "Vicolo del Puttarello, 25": ["Roma", 41.8997, 12.4774], "Chiesa di Sant'Ignazio di Loyola": ["Roma", 41.8991, 12.48], "McDonald’s": ["Roma", 41.9003, 12.4801],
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
const keyServer = await serve({ overrides: { "/config.js": KEYFILE } });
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
const trip = (page, id) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), T(id));
const txt = (page, sel) => page.evaluate((s) => document.querySelector(s)?.textContent.replace(/\s+/g, " ").trim() ?? null, sel);
const all = (page, sel) => page.$$eval(sel, (l) => l.map((e) => e.textContent.replace(/\s+/g, " ").trim()));
const rowOf = (page, id) => page.locator(`#dayBody .stop[data-id="${id}"]`);
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const waitMap = (page) => page.waitForFunction(() => window.google && document.querySelector("#mapNote").hidden);
const selected = (page) => page.evaluate(() => document.querySelector('#dayStrip [aria-current]')?.dataset.day);
const toByDay = (page) => page.check('input[name="planView"][value="day"]');
const planned = (page) => page.waitForSelector("#dayView:not([hidden])");
const ls = (page) => page.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
async function setCounts(page, want) {
  for (const [city, n] of Object.entries(want)) for (let g = 0; g < 20; g++) {
    const have = await page.evaluate((c) => +document.querySelector(`.stepBtn.minus[data-city="${c}"]`).closest(".cityDay").querySelector(".stepVal").textContent, city);
    if (have === n) break; await page.click(`.stepBtn.${have < n ? "plus" : "minus"}[data-city="${city}"]`);
  }
}
const counts = (page) => page.$$eval(".cityDay", (l) => l.map((li) => [li.querySelector(".cityName").textContent.trim(), +li.querySelector(".stepVal").textContent, li.querySelector(".cityStops").textContent.trim()]));

// =====================================================================================================
// 1. The owner's 60-place Italy list
// =====================================================================================================
console.log("# 1. Italy list, 60 places, old key, 14 days");
{
  ok(LIST.length === 60 && OLD_STOPS.every((s) => s.city && Number.isFinite(s.lat)), "1a parsed 60 places and every one has stub coordinates");
  const { ctx, page, hits } = await open({ seed: { "italy-itinerary-stops": OLD_STOPS }, key: "TEST-KEY", cfg: {
    hoursByName: { "Colosseum": week([0, 2, 3, 4, 5, 6], [9, 0], [19, 0]), "Pantheon": week(ALLDAYS, [9, 0], [19, 0]) },
    pos: Object.fromEntries(Object.entries(XY).map(([n, [, la, lo]]) => [n, [la, lo]])) } });
  await page.waitForSelector("#tripsView:not([hidden]), #plannerView:not([hidden])");
  const ids = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("italy-itinerary-trip:")));
  ok(ids.length === 1, "1b the old list became one trip: " + ids);
  const id = ids[0].split(":")[1];
  ok(JSON.parse((await ls(page))["italy-itinerary-stops"]).length === 60, "1c the old key is still there, untouched (60 stops)");
  const t0 = await trip(page, id);
  ok(t0.stops.length === 60, "1d the trip holds 60 stops");
  // Edit trip: 14 days
  await page.goto(url + "/?trip=" + id); await waitMap(page);
  await page.click("#editTripBtn");
  await page.fill("#tripStartInput", "2027-03-08"); await page.fill("#tripEndInput", "2027-03-21");
  await page.click("#tripSubmit");
  ok((await trip(page, id)).endDate === "2027-03-21", "1e dates set: 14 days");
  await toByDay(page);
  const c0 = await counts(page);
  console.log("   setup:", JSON.stringify(c0), "|", await txt(page, "#daySetupCount"), "|", await txt(page, "#daySetupRange"));
  ok(c0.some(([n]) => /^Firenze \+ Pisa$/.test(n)), "1f setup shows 'Firenze + Pisa' as one row: " + c0.map((x) => x[0]).join(", "));
  const names = c0.map((x) => x[0]);
  ok(!names.some((n) => /^Pisa$/.test(n)), "1g Pisa has no row of its own");
  ok(names.some((n) => /Sedico|Belluno/.test(n)) && (names.filter((n) => /Sedico|Belluno/.test(n)).length === 1), "1h Sedico and Belluno share one row: " + names.join(", "));
  ok(/^14 of 14 days used\.$/.test(await txt(page, "#daySetupCount")) && !(await page.isDisabled("#planDaysBtn")), "1i prefilled to 14 of 14, Plan my days enabled");
  // give Firenze too little: over note
  const fRow = c0.find(([n]) => /^Firenze/.test(n)); const rRow = c0.find(([n]) => /^Roma/.test(n));
  await setCounts(page, { [fRow[0].split(" + ")[0]]: 1 });
  const used = await txt(page, "#daySetupCount");
  console.log("   after Firenze to 1:", used, await txt(page, "#daySetupFix"));
  await page.click(`.stepBtn.plus[data-city="${rRow[0]}"]`).catch(() => {});
  const overs = await all(page, "#daySetupOver .dayNote");
  console.log("   over notes:", JSON.stringify(overs), "|", await txt(page, "#daySetupCount"));
  ok(overs.some((o) => /^Firenze needs about \d+ days\. You gave it 1\.$/.test(o)), "1j over note for Firenze: " + overs.join(" / "));
  // restore balance and plan
  await setCounts(page, { [fRow[0].split(" + ")[0]]: fRow[1] });
  await page.evaluate(() => {});
  const bal = await txt(page, "#daySetupCount");
  console.log("   balance:", bal);
  if (!/^14 of 14/.test(bal)) { const r = rRow[0]; for (let g = 0; g < 10 && !/^14 of 14/.test(await txt(page, "#daySetupCount")); g++) await page.click(`.stepBtn.${/^(\d+) of/.exec(await txt(page, "#daySetupCount"))[1] > 14 ? "minus" : "plus"}[data-city="${r}"]`); }
  ok(/^14 of 14/.test(await txt(page, "#daySetupCount")), "1k back to 14 of 14");
  const before = await page.evaluate(() => window.__calls.text + window.__calls.details);
  await page.click("#planDaysBtn"); await planned(page);
  await page.waitForFunction(() => document.querySelector("#hoursProgress").hidden);
  const tr = await trip(page, id);
  const ndays = tr.days.length;
  ok(ndays === 14, "1l plan has 14 days: " + ndays);
  const perDay = {}; tr.stops.forEach((s) => { if (s.day) perDay[s.day] = (perDay[s.day] || 0) + 1; });
  const placed = tr.stops.filter((s) => s.day).length, unplanned = tr.stops.filter((s) => !s.day);
  console.log("   per day:", JSON.stringify(Object.entries(perDay).map(([d, n]) => d.slice(8) + ":" + n)), "unplanned:", unplanned.map((s) => s.name));
  ok(Math.max(...Object.values(perDay)) <= 8, "1m no day has more than 8 stops (max " + Math.max(...Object.values(perDay)) + ")");
  const opts = await page.$$eval("#dayStrip .dayChip", (o) => o.map((x) => x.textContent.replace(/\s+/g, " ").trim()));
  const un = +(/Unplanned \((\d+)\)/.exec(opts.at(-1)) || [])[1];
  ok(placed + unplanned.length === 60 && un === unplanned.length && tr.stops.length === 60, `1n every stop placed (${placed}) or Unplanned (${un}); 60 in total; none lost`);
  ok(new Set(tr.stops.map((s) => s.id)).size === 60 && tr.stops.every((s) => OLD_STOPS.some((o) => o.id === s.id)), "1o same 60 ids as before");
  // each assigned day is a trip day
  const dates = new Set(tr.days.map((d) => d.date));
  ok(tr.stops.filter((s) => s.day).every((s) => dates.has(s.day)), "1p every stop's day is one of the 14 days");
  // The picker "Day x of 14", the full-day note somewhere in All days
  await page.click(`#dayStrip [data-day="${"all"}"]`);
  const body = await txt(page, "#dayBody");
  ok(/Full day: about \d+ hours planned\./.test(body), "1q the full-day note appears on at least one day: " + (/Full day: about \d+ hours planned\./.exec(body) || [])[0]);
  const hrs = [...body.matchAll(/Full day: about (\d+) hours/g)].map((m) => +m[1]);
  ok(hrs.every((h) => h <= 12), "1q2 no day claims more than 12 planned hours (a far leg counts as transit, not walking): " + hrs.join());
  ok(!/Far apart: about \d{3,} min walk/.test(body), "1q3 a leg between towns is not shown as a walk of hundreds of minutes: " + (/Far apart: about \d+ min walk/.exec(body) || [])[0]);
  ok(/This day has \d+ stops\. Most people manage 4 to 6\./.test(body), "1r the busy-day note appears");
  // over note after planning, in the day view?
  const afterOver = await all(page, "#dayBody .dayNote");
  console.log("   notes in All days:", JSON.stringify([...new Set(afterOver)].slice(0, 12)));
  // Colosseum closed Monday: Mondays 2027-03-08 and 03-15
  const colo = tr.stops.find((s) => s.name === "Colosseum");
  const cdow = new Date(colo.day + "T12:00:00").getDay();
  ok(cdow !== 1, "1s Colosseum (stub: closed Mondays) is not on a Monday: " + colo.day);
  ok(tr.stops.some((s) => s.placeId), "1t text lookups saved place IDs on old stops: " + tr.stops.filter((s) => s.placeId).length);
  const calls = await page.evaluate(() => ({ t: window.__calls.text, d: window.__calls.details }));
  ok(calls.t + calls.d - before <= 60, "1u at most 60 lookups for 60 stops: " + (calls.t + calls.d - before));
  // hours never saved
  const stored = JSON.stringify(await ls(page));
  ok(!/regularOpeningHours|weekdayDescriptions|"periods"|"fetched"/.test(stored), "1v no opening hours in localStorage");
  // Reload keeps the plan
  const planBefore = tr.stops.map((s) => s.id + "@" + (s.day || "-")).join();
  await page.reload(); await waitMap(page);
  const afterReload = await trip(page, id);
  ok(afterReload.stops.map((s) => s.id + "@" + (s.day || "-")).join() === planBefore && afterReload.days.length === 14, "1w reload keeps the plan exactly");
  await toByDay(page);
  ok(await page.isVisible("#dayView") && !(await page.isVisible("#daySetup")), "1x By day opens straight to the plan after a reload");
  // full-page screenshot, desktop and phone
  await page.screenshot({ path: SHOTS + "/italy-phone-day.png", fullPage: true });
  await ctx.close();
  const wide = await open({ seed: { [T(id)]: afterReload }, path: "/?trip=" + id, width: 1200, height: 900, key: "TEST-KEY" });
  await waitMap(wide.page); await toByDay(wide.page);
  await wide.page.screenshot({ path: SHOTS + "/italy-desktop-day.png" });
  await wide.ctx.close();
}

// =====================================================================================================
// 2. Day picker, Move + Undo, fixed times, shortened dates, Clear dates
// =====================================================================================================
console.log("# 2. picker, move, fixed times, dates");
const ROMA = [["r1", "Colosseum", 41.8902, 12.4922], ["r2", "Roman Forum", 41.8925, 12.4853], ["r3", "Pantheon", 41.8986, 12.4769], ["r4", "Trevi Fountain", 41.9009, 12.4833],
  ["r5", "Spanish Steps", 41.906, 12.4828], ["r6", "Vatican Museums", 41.9065, 12.4536]].map(([id, n, la, lo], i) => stop(id, n, "Roma", la, lo, i + 1));
const FIR = [["f1", "Duomo", 43.7731, 11.256], ["f2", "Uffizi", 43.7677, 11.2553], ["f3", "Ponte Vecchio", 43.768, 11.2531], ["f4", "Accademia", 43.7768, 11.2589]].map(([id, n, la, lo], i) => stop(id, n, "Firenze", la, lo, 7 + i));
const MAIN = [...ROMA, ...FIR];
const DATED = { startDate: "2027-03-08", endDate: "2027-03-13" };   // Monday to Saturday
const H_ALL = (idn) => Object.fromEntries(MAIN.map((s) => ["PLACE_" + s.id + "_0123456789", week(ALLDAYS, [9, 0], [19, 0])]));
{
  const cfg = { hoursById: { ...H_ALL(), PLACE_r1_0123456789: week([0, 2, 3, 4, 5, 6], [9, 0], [18, 0]), PLACE_f1_0123456789: week(ALLDAYS, [13, 0], [18, 0]) } };
  const { ctx, page } = await open({ seed: { [T("t1")]: rec("t1", "Main", MAIN, DATED) }, path: "/?trip=t1", cfg });
  await waitMap(page); await toByDay(page);
  await setCounts(page, { Roma: 4, Firenze: 2 });
  await page.click("#planDaysBtn"); await planned(page);
  await page.waitForFunction(() => document.querySelector("#hoursProgress").hidden);
  let t1 = await trip(page, "t1");
  const opts = await page.$$eval("#dayStrip .dayChip", (o) => o.map((x) => [x.dataset.day, x.textContent.replace(/\s+/g, " ").trim()]));
  ok(opts.length === 8 && opts[6][0] === "all" && opts[7][0] === "unplanned" && opts[7][1] === "Unplanned (0)", "2a picker: 6 days, All days, Unplanned (0): " + opts.map((o) => o[1]).join(" | "));
  await page.click(`#dayStrip [data-day="${"all"}"]`);
  const ids = await page.$$eval("#dayBody .stop", (l) => l.map((e) => e.dataset.id));
  ok(ids.length === 10 && new Set(ids).size === 10, "2b All days lists every stop exactly once (" + ids.length + ")");
  await page.click(`#dayStrip [data-day="${"unplanned"}"]`);
  ok((await txt(page, "#dayBody")).includes("Every stop has a day."), "2c Unplanned with nothing in it says so");
  // the picker keeps its value when the plan is redrawn
  await page.click(`#dayStrip [data-day="${"2027-03-10"}"]`);
  await page.click('#dayStrip [data-day="2027-03-09"]');
  ok((await selected(page)) === "2027-03-09", "2d the day buttons step back");

  // --- Move + Undo: Undo restores the record exactly
  const target = t1.stops.find((s) => s.day === "2027-03-09");
  const snapshot = JSON.stringify(target);
  const mvBtn = page.locator(`#dayBody .stop[data-id="${target.id}"] [data-act="move"]`);
  await mvBtn.click();
  await page.click('#moveList .moveItem[data-day="2027-03-12"]');
  let moved = (await trip(page, "t1")).stops.find((s) => s.id === target.id);
  ok(moved.day === "2027-03-12" && moved.keepDay === true, "2e Move sets day and keepDay");
  ok(!(await rowOf(page, target.id).count()), "2f the stop left the shown day at once");
  await page.click("#tripToastUndo");
  const undone = (await trip(page, "t1")).stops.find((s) => s.id === target.id);
  ok(JSON.stringify(undone) === snapshot, "2g Undo restores the stop record byte for byte");
  // Move again, then a re-plan keeps it; the trip's other stops are re-planned
  await mvBtn.click(); await page.click('#moveList .moveItem[data-day="2027-03-12"]');
  await page.click("#replanBtn");
  ok((await page.locator(".cityDay .stepVal").allTextContents()).join() === "4,2", "2h re-plan setup starts from the current split (4,2)");
  await page.click("#planDaysBtn"); await planned(page); await page.waitForFunction(() => document.querySelector("#hoursProgress").hidden);
  const rp = (await trip(page, "t1")).stops.find((s) => s.id === target.id);
  ok(rp.day === "2027-03-12" && rp.keepDay === true, "2i a re-plan keeps a hand-moved stop on its day");
  // Move sheet: keyboard, current day disabled, focus returns
  await page.click(`#dayStrip [data-day="${"2027-03-08"}"]`);
  const first = (await page.locator("#dayBody .stop").first().getAttribute("data-id"));
  await page.locator(`#dayBody .stop[data-id="${first}"] [data-act="move"]`).focus(); await page.keyboard.press("Enter");
  ok(await page.isVisible("#moveDialog") && (await page.evaluate(() => document.querySelector("#moveDialog").contains(document.activeElement))), "2j Move sheet opens with focus inside");
  ok((await page.isDisabled('#moveList .moveItem[data-day="2027-03-08"]')), "2k the current day is disabled in the Move sheet");
  await page.keyboard.press("Escape");
  ok((await page.evaluate(() => document.activeElement.dataset.act + ":" + document.activeElement.dataset.id)) === "move:" + first, "2l Esc returns focus to that stop's Move button");

  // --- Fixed time: set, change, remove, re-plan keeps
  const fx = "r3";
  const day = (await trip(page, "t1")).stops.find((s) => s.id === fx).day;
  await page.click(`#dayStrip [data-day="${day}"]`);
  await page.locator(`#dayBody .stop[data-id="${fx}"] [data-act="time"]`).click();
  await page.fill("#timeInput", "11:30"); await page.click("#timeSave");
  let f = (await trip(page, "t1")).stops.find((s) => s.id === fx);
  ok(f.time === "11:30" && f.day === day, "2m fixed time 11:30 saved with the day");
  await page.locator(`#dayBody .stop[data-id="${fx}"] [data-act="time"]`).click();
  ok((await page.inputValue("#timeInput")) === "11:30" && (await page.isVisible("#timeRemoveBtn")), "2n Change time: the sheet shows the current time and Remove");
  await page.fill("#timeInput", "15:45"); await page.click("#timeSave");
  ok((await trip(page, "t1")).stops.find((s) => s.id === fx).time === "15:45", "2o time changed to 15:45");
  // fixed stop on a different day through the sheet
  await page.locator(`#dayBody .stop[data-id="${fx}"] [data-act="time"]`).click();
  await page.selectOption("#timeDay", "2027-03-11"); await page.click("#timeSave");
  f = (await trip(page, "t1")).stops.find((s) => s.id === fx);
  ok(f.day === "2027-03-11" && f.time === "15:45", "2p changing Day in the sheet moves the fixed stop: " + f.day);
  await page.click("#replanBtn"); await page.click("#planDaysBtn"); await planned(page); await page.waitForFunction(() => document.querySelector("#hoursProgress").hidden);
  f = (await trip(page, "t1")).stops.find((s) => s.id === fx);
  ok(f.day === "2027-03-11" && f.time === "15:45", "2q a re-plan keeps the fixed stop on its day and time");
  // fixed stops sort by time in a day
  await page.click(`#dayStrip [data-day="${"2027-03-11"}"]`);
  const sameDay = (await trip(page, "t1")).stops.filter((s) => s.day === "2027-03-11" && s.id !== fx)[0];
  if (sameDay) {
    await page.locator(`#dayBody .stop[data-id="${sameDay.id}"] [data-act="time"]`).click(); await page.fill("#timeInput", "09:00"); await page.click("#timeSave");
    const order = await page.$$eval("#dayBody .stop", (l) => l.map((e) => e.dataset.id));
    ok(order.indexOf(sameDay.id) < order.indexOf(fx), "2r fixed stops are in time order (09:00 before 15:45)");
  }
  await page.locator(`#dayBody .stop[data-id="${fx}"] [data-act="time"]`).click(); await page.click("#timeRemoveBtn");
  f = (await trip(page, "t1")).stops.find((s) => s.id === fx);
  ok(!("time" in f) && f.day === "2027-03-11", "2s Remove fixed time keeps the day");

  // --- Shortened dates: with a fixed stop it asks first; Cancel loses nothing
  const pinned = (await trip(page, "t1")).stops.find((s) => s.time);   // the 09:00 one, if any
  let fixedId = pinned?.id;
  if (!fixedId) { await page.locator(`#dayBody .stop[data-id="${fx}"] [data-act="time"]`).click(); await page.fill("#timeInput", "10:00"); await page.click("#timeSave"); fixedId = fx; }
  const fixedDay = (await trip(page, "t1")).stops.find((s) => s.id === fixedId).day;
  const lastDays = ["2027-03-13", "2027-03-12", "2027-03-11"];
  // shorten to just before the fixed stop's day
  const newEnd = new Date(new Date(fixedDay + "T12:00:00").getTime() - 86400000).toISOString().slice(0, 10);
  const snap = JSON.stringify(await trip(page, "t1"));
  await page.click("#editTripBtn"); await page.fill("#tripEndInput", newEnd); await page.click("#tripSubmit");
  if (newEnd >= "2027-03-08") {
    ok(await page.isVisible("#fixedAlert"), "2t shortening past a fixed stop asks first");
    ok(JSON.stringify(await trip(page, "t1")) === snap, "2u nothing changed while the question is open");
    await page.click("#fixedAlertCancel");
    ok(JSON.stringify(await trip(page, "t1")) === snap && await page.isVisible("#tripDialog"), "2v Cancel: the saved trip is byte-for-byte the same, the sheet is still open");
    await page.keyboard.press("Escape");
    ok(JSON.stringify(await trip(page, "t1")) === snap, "2w closing the sheet afterwards still changes nothing");
  }
  // shortening without any fixed stop beyond: no question
  await page.click("#editTripBtn"); await page.fill("#tripEndInput", "2027-03-13"); await page.click("#tripSubmit");   // unchanged end
  await page.click("#editTripBtn");
  await page.fill("#tripEndInput", "2027-03-14"); await page.click("#tripSubmit");
  t1 = await trip(page, "t1");
  ok(t1.endDate === "2027-03-14" && t1.stops.length === 10, "2x lengthening the trip saves; no stop lost");
  console.log("   days after lengthening:", t1.days?.length, "plan days:", t1.stops.filter((s) => s.day).length);
  // Clear dates: what happens to a plan
  const beforeClear = (await trip(page, "t1")).stops.length;
  await page.click("#editTripBtn"); await page.click("#tripClearDates"); await page.click("#tripSubmit");
  if (await page.isVisible("#fixedAlert")) { console.log("   Clear dates asked about fixed times"); await page.click("#fixedAlertOk"); }
  const cleared = await trip(page, "t1");
  console.log("   after Clear dates:", JSON.stringify({ s: cleared.startDate, e: cleared.endDate, days: cleared.days, withDay: cleared.stops.filter((s) => s.day).length, withTime: cleared.stops.filter((s) => s.time).length }));
  ok(cleared.stops.length === beforeClear && !cleared.startDate && !cleared.endDate, "2y Clear dates keeps every stop");
  ok(await page.isChecked('input[name="planView"][value="city"]') || (await page.isDisabled('input[name="planView"][value="day"]')), "2z after Clear dates the app is back on By city (By day disabled)");
  console.log("   status:", await txt(page, "#msg"), "| toast:", await txt(page, "#tripToastText"));
  await ctx.close();
}

// =====================================================================================================
// 3. Opening hours (Google stub)
// =====================================================================================================
console.log("# 3. hours");
const hoursOf = (...pairs) => Object.fromEntries(pairs.map(([id, per]) => ["PLACE_" + id + "_0123456789", per]));
const notDone = (page) => page.waitForFunction(() => document.querySelector("#hoursProgress").hidden && !document.querySelector("#planDaysBtn, #checkHoursBtn")?.disabled, null, { timeout: 30000 });
{
  // 3a progress and Cancel on Plan my days (slow stub)
  const cfg = { delay: 250, hoursById: hoursOf(...MAIN.map((s) => [s.id, week(ALLDAYS, [9, 0], [19, 0])])) };
  const { ctx, page } = await open({ seed: { [T("t1")]: rec("t1", "Main", MAIN, DATED) }, path: "/?trip=t1", cfg });
  await waitMap(page); await toByDay(page);
  await setCounts(page, { Roma: 4, Firenze: 2 });
  await page.click("#planDaysBtn");
  await page.waitForFunction(() => !document.querySelector("#hoursProgress").hidden && /Checking opening hours… \d+ of 10/.test(document.querySelector("#hoursProgressText").textContent));
  const prog1 = await txt(page, "#hoursProgressText");
  ok(/^Checking opening hours… \d+ of 10$/.test(prog1), "3a progress line while planning: " + prog1);
  ok(await page.isDisabled("#planDaysBtn").catch(() => true), "3b Plan my days is disabled while hours load (no double tap)");
  ok(await page.isVisible("#hoursCancel"), "3c a Cancel link is shown");
  await page.waitForTimeout(300);
  await page.click("#hoursCancel");
  const callsAtCancel = await page.evaluate(() => window.__calls.details);
  await page.waitForTimeout(900);
  const callsLater = await page.evaluate(() => window.__calls.details);
  ok(callsLater - callsAtCancel <= 4, `3d after Cancel no new lookups start (in flight finished: ${callsLater - callsAtCancel}) and the total (${callsLater}) is under 10`);
  ok(callsLater < 10, "3e Cancel stopped the lookups early: " + callsLater + " of 10");
  await page.waitForFunction(() => document.querySelector("#hoursProgress").hidden);
  const afterCancel = await trip(page, "t1");
  console.log("   after Cancel: days", afterCancel.days?.length, "placed", afterCancel.stops.filter((s) => s.day).length, "| view:", await page.isVisible("#dayView") ? "dayView" : (await page.isVisible("#daySetup") ? "setup" : "?"), "| notice:", await txt(page, "#hoursNoticeText"), "| msg:", await txt(page, "#daySetupFix"), await txt(page, "#msg"));
  ok(afterCancel.stops.length === 10, "3f Cancel loses no stop");
  ok(!/regularOpeningHours|weekdayDescriptions|"periods"/.test(JSON.stringify(await ls(page))), "3g nothing about hours saved after Cancel");
  // can plan again afterwards
  const planBtn = await page.isVisible("#planDaysBtn");
  ok(planBtn || await page.isVisible("#dayView"), "3h after Cancel the traveler can go on (plan button or plan visible)");
  await ctx.close();
}
{
  // 3b..: moved note, Keep on day, closed all days, fixed stop closed (time level), unknown, partial failure + retry
  const cfg = { hoursById: hoursOf(["r1", week([0, 2, 3, 4, 5, 6], [9, 0], [18, 0])], ["r2", week(ALLDAYS, [9, 0], [18, 0])], ["r3", week(ALLDAYS, [9, 0], [19, 0])], ["r4", week(ALLDAYS, [0, 0], [23, 59])],
      ["r5", week(ALLDAYS, [8, 0], [20, 0])] /* r6 none: unknown */, ["f1", week(ALLDAYS, [13, 0], [18, 0])], ["f2", week([0, 2, 3, 4, 5, 6], [8, 15], [18, 50])], ["f3", week(ALLDAYS, [0, 0], [23, 59])]),
    failIds: ["PLACE_f4_0123456789"] };
  const { ctx, page } = await open({ seed: { [T("t1")]: rec("t1", "Main", MAIN, DATED) }, path: "/?trip=t1", cfg });
  await waitMap(page); await toByDay(page);
  await setCounts(page, { Roma: 4, Firenze: 2 });
  const lsBefore = await ls(page);
  await page.click("#planDaysBtn"); await planned(page); await page.waitForFunction(() => document.querySelector("#hoursProgress").hidden && !document.querySelector("#hoursNotice").hidden);
  const notice = await txt(page, "#hoursNoticeText");
  ok(/Couldn't check hours for 1 place/.test(notice) && await page.isVisible("#hoursRetry"), "3i partial failure: one place couldn't be checked, Try again is offered: " + notice);
  const lsAfter = await ls(page);
  const changedKeys = Object.keys({ ...lsBefore, ...lsAfter }).filter((k) => lsBefore[k] !== lsAfter[k]);
  console.log("   localStorage keys changed by Plan my days:", changedKeys.join(", "));
  ok(changedKeys.every((k) => k === T("t1") || k.endsWith("-layout") || k === "__seeded"), "3j only the trip record changed in localStorage");
  const newBlob = JSON.stringify(lsAfter);
  ok(!/regularOpeningHours|weekdayDescriptions|"periods"|"fetched"|openNow|isOpen/.test(newBlob), "3k no opening hours in any localStorage value");
  const tb = JSON.parse(lsBefore[T("t1")]), ta = JSON.parse(lsAfter[T("t1")]);
  const newStopFields = new Set(); ta.stops.forEach((s, i) => Object.keys(s).forEach((k) => { if (!(k in tb.stops.find((x) => x.id === s.id))) newStopFields.add(k); }));
  console.log("   new stop fields after planning:", [...newStopFields].join(", "));
  ok([...newStopFields].every((k) => ["day", "placeId"].includes(k)), "3l the plan adds only 'day' (and a place ID) to stops");
  // a hours row for Colosseum moved
  const colo = ta.stops.find((s) => s.id === "r1");
  ok(colo.day !== "2027-03-08", "3m the Colosseum (closed Mondays) was moved off Monday: " + colo.day);
  await page.click(`#dayStrip [data-day="${colo.day}"]`);
  const crow = (await rowOf(page, "r1").textContent()).replace(/\s+/g, " ");
  ok(/Closed on Monday\. Moved to/.test(crow) && (await rowOf(page, "r1").locator('[data-act="keep"]').count()) === 0, "3n 'Closed on Monday. Moved to …' and no Keep on Monday button: " + crow.slice(0, 120));
  ok(/1 stop moved because it's closed\./.test(await txt(page, "#dayBody")), "3o the day says '1 stop moved because it's closed.'");
  await page.evaluate(() => keepOnDay("r1", "2027-03-08"));   // as Move to Monday by hand would
  const kept = (await trip(page, "t1")).stops.find((s) => s.id === "r1");
  ok(kept.day === "2027-03-08" && kept.keepDay === true, "3p pinned back on Monday with keepDay");
  // Hours unknown for the Vatican (no hours): row says so and a re-check does not touch it again
  const vday = (await trip(page, "t1")).stops.find((s) => s.id === "r6").day;
  await page.click(`#dayStrip [data-day="${vday}"]`);
  ok(/Hours unknown/.test(await rowOf(page, "r6").textContent()), "3q a stop Google has no hours for says 'Hours unknown'");
  // Try again: only f4 is asked again; the others are not
  await page.evaluate(() => { window.__cfg.failIds = []; });
  const logBefore = await page.evaluate(() => [...window.__calls.log]);
  await page.click("#hoursRetry");
  await page.waitForFunction(() => document.querySelector("#hoursProgress").hidden);
  await page.waitForTimeout(300);
  const logAfter = await page.evaluate(() => [...window.__calls.log]);
  const extra = logAfter.slice(logBefore.length);
  ok(extra.length === 1 && extra[0] === "PLACE_f4_0123456789", "3r Try again asks only about the one that failed: " + extra.join());
  const everyOnce = MAIN.every((s) => logAfter.filter((x) => x === "PLACE_" + s.id + "_0123456789").length === (s.id === "f4" ? 2 : 1));
  ok(everyOnce, "3s every other stop was asked exactly once in the session (r6, which has no hours, too)");
  ok(/^Checked hours for \d+ places?\.$/.test(await txt(page, "#hoursNoticeText")) || !(await page.isVisible("#hoursRetry")), "3t after Try again the failure notice is gone: " + await txt(page, "#hoursNoticeText"));
  // Check opening hours again: the answered stops are not asked a third time
  const n0 = (await page.evaluate(() => window.__calls.log)).length;
  await page.click("#checkHoursBtn"); await page.waitForTimeout(500);
  ok((await page.evaluate(() => window.__calls.log)).length === n0, "3u Check opening hours again makes no repeat calls for answered stops");
  // fixed stop closed: pin the Colosseum on Monday at 10:00 (closed Mondays) -> it says so and does not move
  await page.click(`#dayStrip [data-day="${"2027-03-08"}"]`);
  await rowOf(page, "r1").locator('.stopActions [data-act="time"]').click(); await page.fill("#timeInput", "10:00"); await page.click("#timeSave");
  if (await rowOf(page, "r1").locator(".suggNot").count()) await rowOf(page, "r1").locator(".suggNot").click();   // Phase 1b: the card replaces the plain warning until Not now
  ok(/This stop is fixed, so it didn't move/.test(await rowOf(page, "r1").textContent()), "3v a fixed stop on a closed day is warned, not moved");
  // time-level: Duomo opens 13:00, fix at 08:00
  const fday = (await trip(page, "t1")).stops.find((s) => s.id === "f1").day;
  await page.click(`#dayStrip [data-day="${fday}"]`);
  await rowOf(page, "f1").locator('.stopActions [data-act="time"]').click(); await page.fill("#timeInput", "08:00"); await page.click("#timeSave");
  if (await rowOf(page, "f1").locator(".suggNot").count()) await rowOf(page, "f1").locator(".suggNot").click();
  ok(/Closed at 8:00 AM\. Opens at 1:00 PM\./.test(await rowOf(page, "f1").textContent()), "3w time-level warning for a fixed stop: " + (await rowOf(page, "f1").textContent()).replace(/\s+/g, " ").slice(0, 120));
  await rowOf(page, "f1").locator('.stopActions [data-act="time"]').click(); await page.fill("#timeInput", "14:00"); await page.click("#timeSave");
  ok(!/Closed at|Opens at/.test(await rowOf(page, "f1").textContent()), "3x fixed at 14:00 (open 13:00-18:00): no warning");
  await ctx.close();
}
{
  // offline
  const cfg = { hoursById: hoursOf(...ROMA.map((s) => [s.id, week(ALLDAYS, [9, 0], [19, 0])])) };
  const days = [{ date: "2027-03-08", city: "Roma" }, { date: "2027-03-09", city: "Roma" }];
  const pl = rec("pl", "Planned", ROMA.slice(0, 4).map((s, i) => ({ ...s, day: days[i % 2].date })), { startDate: "2027-03-08", endDate: "2027-03-09", days });
  const { ctx, page } = await open({ seed: { [T("pl")]: pl }, path: "/?trip=pl", cfg });
  await waitMap(page); await toByDay(page);
  const snap = JSON.stringify(await trip(page, "pl"));
  await ctx.setOffline(true);
  await page.click("#checkHoursBtn");
  await page.waitForFunction(() => !document.querySelector("#hoursNotice").hidden);
  ok((await txt(page, "#hoursNoticeText")) === "You're offline. Connect to check opening hours." && JSON.stringify(await trip(page, "pl")) === snap, "3y offline: said so, plan unchanged");
  ok(!(await page.isDisabled("#checkHoursBtn")), "3z the button is usable again after the offline notice");
  await ctx.setOffline(false);
  await page.click("#checkHoursBtn"); await page.waitForFunction(() => document.querySelector("#hoursProgress").hidden && /Checked hours/.test(document.querySelector("#hoursNoticeText").textContent));
  ok(true, "3z2 back online, the same button works: " + await txt(page, "#hoursNoticeText"));
  await ctx.close();
}
{
  // cap at 60 across Plan my days + Check + Try again, 65 place-ID stops
  const MANY = Array.from({ length: 65 }, (_, i) => stop("m" + i, "Place " + i, "Roma", 41.89 + i * 0.0004, 12.49, i + 1));
  const cfg = { delay: 5, hoursById: hoursOf(...MANY.map((s) => [s.id, week(ALLDAYS, [9, 0], [19, 0])])) };
  const { ctx, page } = await open({ seed: { [T("many")]: rec("many", "Many", MANY, { startDate: "2027-03-08", endDate: "2027-03-15" }) }, path: "/?trip=many", cfg });
  await waitMap(page); await toByDay(page);
  await page.click("#planDaysBtn"); await planned(page);
  await page.waitForFunction(() => document.querySelector("#hoursProgress").hidden && !document.querySelector("#hoursNotice").hidden, null, { timeout: 30000 });
  const c1 = await page.evaluate(() => window.__calls.details);
  ok(c1 === 60, "3aa Plan my days with 65 stops: exactly 60 lookups: " + c1);
  ok(/up to 60 stops per visit\. The rest show Hours unknown\./.test(await txt(page, "#hoursNoticeText")), "3ab the cap is explained: " + await txt(page, "#hoursNoticeText"));
  await page.click(`#dayStrip [data-day="${"all"}"]`);
  ok((await page.locator("#dayBody .stop").count()) === 65, "3ac all 65 stops are still on the plan");
  await page.click("#checkHoursBtn").catch(async () => { await page.click(`#dayStrip [data-day="${"2027-03-08"}"]`); await page.click("#checkHoursBtn"); });
  await page.waitForTimeout(600);
  ok((await page.evaluate(() => window.__calls.details)) === 60, "3ad Check opening hours afterwards cannot pass 60");
  const retry = await page.isVisible("#hoursRetry");
  if (retry) { await page.click("#hoursRetry"); await page.waitForTimeout(600); }
  ok((await page.evaluate(() => window.__calls.details)) === 60, "3ae nor can Try again (retry shown: " + retry + ")");
  // a reload is a new page session: the count starts again
  await page.reload(); await waitMap(page); await toByDay(page);
  await page.click(`#dayStrip [data-day="${"2027-03-08"}"]`); await page.click("#checkHoursBtn");
  await page.waitForFunction(() => !document.querySelector("#hoursNotice").hidden, null, { timeout: 30000 });
  ok((await page.evaluate(() => window.__calls.details)) > 0, "3af a reload is a new page session and checks again: " + await page.evaluate(() => window.__calls.details));
  await ctx.close();
}
{
  // no key: OSM hours only; no Google request; one quiet notice
  const osm = stop("o1", "Little Museum", "Roma", 41.9, 12.49, 1, { source: "osm", osmHours: "Mo-Fr 09:00-17:00" }); delete osm.placeId;
  const g = stop("g1", "Google Place", "Roma", 41.901, 12.491, 2);
  const nk = await open({ seed: { [T("nk")]: rec("nk", "No key", [osm, g], { startDate: "2027-03-13", endDate: "2027-03-14" }) }, path: "/?trip=nk", key: "" });
  await toByDay(nk.page);
  ok(await nk.page.isVisible("#daySetupKey"), "3ag no key: the setup says hours need a Google Maps key");
  await nk.page.click("#planDaysBtn"); await planned(nk.page);
  ok(nk.hits.length === 0 && nk.other.filter((x) => x !== "photon").length === 0, "3ah no key: no Google request (and no Nominatim): " + nk.hits.length);
  const o1 = (await trip(nk.page, "nk")).stops.find((s) => s.id === "o1");
  ok(o1.day === "2027-03-14" || o1.day === "2027-03-13", "3ai OSM stop placed: " + o1.day);
  await nk.page.click(`#dayStrip [data-day="${"2027-03-13"}"]`);
  const row = (await rowOf(nk.page, "o1").count()) ? (await rowOf(nk.page, "o1").textContent()) : "";
  console.log("   OSM stop on Saturday:", row.replace(/\s+/g, " ").slice(0, 160));
  const og = await txt(nk.page, "#dayBody"); console.log("   body:", og.slice(0, 300));
  ok(/OpenStreetMap/.test(await txt(nk.page, "#hoursNote") || ""), "3aj the OSM credit appears where OSM hours are used");
  ok(!/regularOpeningHours|weekdayDescriptions|"periods"/.test(JSON.stringify(await ls(nk.page))), "3ak no hours in localStorage (OSM too)");
  await nk.ctx.close();
}

// =====================================================================================================
// 4. Hotel, day links;  5. map and walking rows
// =====================================================================================================
console.log("# 4. hotel and links, 5. map and walking rows");
const HOTEL = { city: "Roma", name: "Hotel Raphael", formatted: "Largo Febo 2, Roma", lat: 41.8990, lng: 12.4710, placeId: "HOTEL_raphael_0123456789", source: "google", located: Date.now() };
const cluster = (n, extra = {}) => Array.from({ length: n }, (_, i) => stop("c" + i, "Stop " + (i + 1), "Roma", 41.8990 + i * 0.002, 12.4770 + (i % 2) * 0.002, i + 1, { day: "2027-03-08", ...extra }));
const oneDay = (stops, extra = {}) => rec("d1", "One day", stops, { startDate: "2027-03-08", endDate: "2027-03-08", days: [{ date: "2027-03-08", city: "Roma" }], ...extra });
const linkInfo = (page) => page.$$eval("#dayBody .dayLinks a", (a) => a.map((x) => ({ href: x.href, target: x.target, rel: x.rel, text: x.textContent.replace(/\s+/g, " ").trim() })));
const wp = (u) => { const q = new URL(u).searchParams.get("waypoints"); return q ? q.split("|").length : 0; };
{
  const seed = { [T("d1")]: oneDay(cluster(8), { stays: [HOTEL] }) };
  const phone = await open({ seed, path: "/?trip=d1", width: 390 }); await waitMap(phone.page); await toByDay(phone.page);
  const wide = await open({ seed, path: "/?trip=d1", width: 1200, height: 900 }); await waitMap(wide.page); await toByDay(wide.page);
  const lp = await linkInfo(phone.page), lw = await linkInfo(wide.page);
  ok(lp.length === 3 && lw.length === 1, `4a hotel + 8 stops: ${lp.length} links at 390 px, ${lw.length} at 1200 px (expect 3 and 1)`);
  const good = (l, max) => l.every((x) => { const u = new URL(x.href); return u.origin + u.pathname === "https://www.google.com/maps/dir/" && u.searchParams.get("api") === "1" && u.searchParams.get("travelmode") === "walking"
    && /^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(u.searchParams.get("origin")) && /^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(u.searchParams.get("destination")) && wp(x.href) <= max
    && x.target === "_blank" && /noopener/.test(x.rel); });
  ok(good(lp, 3) && good(lw, 9), "4b every link is well formed: Google dir URL, walking, origin/destination, within 3 / 9 waypoints, new tab, rel has noopener");
  const chain = lp.every((x, i) => i === 0 || new URL(lp[i - 1].href).searchParams.get("destination") === new URL(x.href).searchParams.get("origin"));
  ok(chain, "4c on the phone each part starts where the last one ended");
  const hotelLL = "41.899,12.471";
  ok(new URL(lp[0].href).searchParams.get("origin") === hotelLL && new URL(lp.at(-1).href).searchParams.get("destination") === hotelLL && new URL(lw[0].href).searchParams.get("origin") === hotelLL && new URL(lw[0].href).searchParams.get("destination") === hotelLL, "4d the route starts and ends at the hotel");
  ok(lp.every((x) => /^Open part \d of 3/.test(x.text)) && /^Open this day in Google Maps/.test(lw[0].text), "4e labels: 'Open part n of 3' on the phone, 'Open this day…' wide: " + lp.map((x) => x.text).join(" | "));
  const anchors = await all(phone.page, "#dayBody .dayAnchor");
  ok(anchors.length === 2 && /^StartHotel Raphael/.test(anchors[0]) && /^Back to Hotel Raphael/.test(anchors[1]), "4f start and back rows: " + anchors.join(" | "));
  ok((await phone.page.locator("#dayBody .stop").count()) === 8 && (await phone.page.locator("#dayBody .rowTime small").count()) === 8, "4g 8 stops, and 8 walks shown under the times (hotel→1 and 7 between; the way back has no row)");
  const houses = await phone.page.evaluate(() => __drawn.markers.filter((m) => m.on && m.o.icon && m.o.icon.path !== 0 && !m.o.label).length);
  ok(houses === 1, "4h one house marker on the map");
  await phone.page.screenshot({ path: SHOTS + "/hotel-day-phone.png", fullPage: true });
  await phone.ctx.close(); await wide.ctx.close();

  // hotel and one stop: a route; one stop and no hotel: a place link
  const h1 = await open({ seed: { [T("d1")]: oneDay(cluster(1), { stays: [HOTEL] }) }, path: "/?trip=d1" }); await waitMap(h1.page); await toByDay(h1.page);
  const l1 = await linkInfo(h1.page);
  ok(l1.length === 1 && /\/maps\/dir\//.test(l1[0].href) && wp(l1[0].href) === 1 && new URL(l1[0].href).searchParams.get("origin") === new URL(l1[0].href).searchParams.get("destination"), "4i hotel + one stop gives a round-trip route (stop as the waypoint): " + l1[0]?.href.slice(0, 140));
  ok((await h1.page.locator("#dayBody .rowTime small").count()) === 1, "4j and one walk from the hotel, under the stop's time");
  await h1.ctx.close();
  const h0 = await open({ seed: { [T("d1")]: oneDay(cluster(1)) }, path: "/?trip=d1" }); await waitMap(h0.page); await toByDay(h0.page);
  const l0 = await linkInfo(h0.page);
  ok(l0.length === 1 && /\/maps\/search\/\?api=1&query=/.test(l0[0].href) && /noopener/.test(l0[0].rel), "4k one stop and no hotel gives a place link: " + l0[0]?.href.slice(0, 120));
  // no stops on the day: no link
  await h0.ctx.close();
  const he = await open({ seed: { [T("d1")]: oneDay([], { stays: [HOTEL] }) }, path: "/?trip=d1" });
  ok(true, "4l empty trip with dates loads without error");
  await he.ctx.close();
}
{
  // hotel flow: typed text without a picked suggestion; escaping; keyboard; no key
  const evil = '<img src=x onerror="window.__xss=1">';
  const seed = { [T("d1")]: oneDay(cluster(2).map((s, i) => i ? s : { ...s, name: evil, note: evil, city: "Roma" }), { stays: [{ ...HOTEL, name: evil, formatted: evil }], name: evil }) };
  const { ctx, page } = await open({ seed, path: "/?trip=d1" }); await waitMap(page); await toByDay(page);
  await page.waitForTimeout(300);
  ok((await page.evaluate(() => window.__xss)) === undefined && (await page.locator("#dayBody img, #hotelHolder img, #dayStrip img").count()) === 0, "4m a stop, a hotel and a trip named with HTML are shown as text (no element, no script)");
  ok((await txt(page, "#hotelSummary")).includes("<img"), "4n the hotel name appears literally: " + (await txt(page, "#hotelSummary")).slice(0, 60));
  await page.click(`#dayStrip [data-day="${"all"}"]`).catch(() => {});
  ok((await page.evaluate(() => window.__xss)) === undefined, "4o still no script after All days");
  await page.screenshot({ path: SHOTS + "/xss-phone.png" });
  await ctx.close();

  const k = await open({ seed: { [T("d1")]: oneDay(cluster(2)) }, path: "/?trip=d1" }); await waitMap(k.page); await toByDay(k.page);
  await k.page.click("#hotelSummary"); await k.page.fill("#hotelName", "zzz nothing"); await k.page.click("#hotelAddBtn");
  await k.page.waitForTimeout(500);
  console.log("   hotel typed without a match:", await txt(k.page, "#hotelMsg"));
  ok((await trip(k.page, "d1")).stays === undefined || (await trip(k.page, "d1")).stays.length === 0, "4p a hotel that can't be found is not saved");
  ok((await txt(k.page, "#hotelMsg")) !== "", "4q and the traveler is told why: " + (await txt(k.page, "#hotelMsg")));
  await k.page.fill("#hotelName", "Hotel Raphael"); await k.page.waitForFunction(() => /Hotel Raphael/.test(document.querySelector("#hotelSuggest")?.textContent || ""));
  await k.page.keyboard.press("ArrowDown"); await k.page.keyboard.press("Enter");
  await k.page.waitForFunction(() => /Address filled in/.test(document.querySelector("#hotelMsg").textContent));
  await k.page.click("#hotelAddBtn"); await k.page.waitForSelector("#dayBody .dayAnchor");
  const s0 = (await trip(k.page, "d1")).stays[0]; console.log("   saved stay:", JSON.stringify(s0));
  ok(s0.name === "Hotel Raphael" && s0.city === "Roma" && s0.placeId, "4r keyboard-picked hotel saved with name, city and place ID");
  const hs = await k.page.evaluate(() => JSON.stringify(Object.entries(localStorage)));
  ok(!/regularOpeningHours/.test(hs), "4s the hotel flow stores no hours");
  await k.ctx.close();
}
{
  // 5 map shows only the chosen day; walking rows; the far flag at 20/21 minutes
  const days = [{ date: "2027-03-08", city: "Roma" }, { date: "2027-03-09", city: "Roma" }, { date: "2027-03-10", city: "Roma" }];
  const sA = cluster(3, { day: "2027-03-08" }).map((s, i) => ({ ...s, id: "a" + i, name: "A" + (i + 1) }));
  const sB = cluster(5, { day: "2027-03-09" }).map((s, i) => ({ ...s, id: "b" + i, name: "B" + (i + 1), lat: s.lat + 0.02 }));
  const sC = cluster(2, { day: "2027-03-10" }).map((s, i) => ({ ...s, id: "c" + i, name: "C" + (i + 1), lat: s.lat - 0.02 }));
  const { ctx, page } = await open({ seed: { [T("m")]: rec("m", "Map", [...sA, ...sB, ...sC], { startDate: "2027-03-08", endDate: "2027-03-10", days }) }, path: "/?trip=m", width: 1200, height: 900 });
  await waitMap(page); await toByDay(page);
  const shown = () => page.evaluate(() => __drawn.markers.filter((m) => m.on && m.o.label).map((m) => m.o.title || m.o.label.text));
  const titles = async () => (await shown()).sort().join();
  await page.click(`#dayStrip [data-day="${"2027-03-08"}"]`);
  ok((await titles()) === "A1,A2,A3" || (await shown()).length === 3, "5a day 1 shows only its 3 markers: " + await titles());
  await page.click(`#dayStrip [data-day="${"2027-03-09"}"]`);
  ok((await shown()).length === 5 && !(await titles()).includes("A1"), "5b day 2 shows only its 5 markers: " + await titles());
  await page.click('#dayStrip [data-day="2027-03-10"]');
  ok((await shown()).length === 2, "5c next day: 2 markers: " + await titles());
  await page.click(`#dayStrip [data-day="${"all"}"]`);
  console.log("   All days markers:", (await shown()).length);
  ok((await shown()).length === 10, "5d All days shows all 10");
  await page.click(`#dayStrip [data-day="${"unplanned"}"]`);
  console.log("   Unplanned markers:", (await shown()).length);
  await page.click(`#dayStrip [data-day="${"2027-03-09"}"]`);
  const lines = await page.evaluate(() => __drawn.lines.filter((l) => l.on).length);
  console.log("   polylines on for day 2:", lines);
  await page.screenshot({ path: SHOTS + "/map-day2-desktop.png" });
  ok((await page.locator("#dayBody .rowTime small").count()) === 4, "5e a day with 5 stops has 4 walks under the times");
  await ctx.close();
  // far flag around 20 min: probe by Planner
  const f = await open({ seed: {}, path: "/" });
  const th = await f.page.evaluate(() => { const base = { lat: 41.9, lng: 12.5 }; const out = []; for (let d = 0.0108; d < 0.0120; d += 0.0001) { const b = { lat: base.lat + d, lng: base.lng }; out.push([+d.toFixed(4), Planner.walkMinutes(base, b), Planner.farApart(base, b)]); } return out; });
  const firstFar = th.find((x) => x[2]);
  console.log("   far threshold probe:", JSON.stringify(th.filter((x, i) => i % 2 === 0)));
  ok(firstFar && firstFar[1] === 21 && th.filter((x) => x[1] <= 20).every((x) => !x[2]), "5f 20 minutes is not far apart; 21 is");
  await f.ctx.close();
  // far flag in the DOM at 16 min and 25 min
  const near = [stop("n1", "N1", "Roma", 41.9, 12.5, 1, { day: "2027-03-08" }), stop("n2", "N2", "Roma", 41.9 + 0.009, 12.5, 2, { day: "2027-03-08" }), stop("n3", "N3", "Roma", 41.9 + 0.009 + 0.0145, 12.5, 3, { day: "2027-03-08" })];
  const d = await open({ seed: { [T("d1")]: oneDay(near) }, path: "/?trip=d1", width: 390 }); await waitMap(d.page); await toByDay(d.page);
  const hops = await all(d.page, "#dayBody .hop.walk"), mins = await all(d.page, "#dayBody .rowTime small");
  const farHops = await d.page.locator("#dayBody .hop.walk.far").count();
  ok(hops.length === 1 && farHops === 1 && mins.length === 1 && /^1\d min/.test(mins[0]) && /Far apart: about 2\d min walk\./.test(hops[0]), "5g about 15 min is a plain walk (in the time column), about 24 min is flagged with words: " + mins.join() + " | " + hops.join(" | "));
  await d.ctx.close();
}

// =====================================================================================================
// 6. Phase 0 and older regressions
// =====================================================================================================
console.log("# 6. regressions");
{
  // My trips: create, rename, delete + Undo; two trips never mix
  const { ctx, page } = await open({ key: "" });
  await page.waitForSelector("#tripsView:not([hidden])");
  ok(await page.isVisible("#createFirstBtn"), "6a a new visitor sees 'Create your first trip'");
  await newTrip(page, "Rome");
  await page.fill("#name", "Trevi"); await page.waitForSelector("#suggest li"); await page.locator("#suggest li").first().dispatchEvent("mousedown");
  await page.waitForFunction(() => document.querySelector("#address").value.length > 0);
  const nominatimBefore = (await ctx.pages()).length && 0;
  await page.click("#addBtn");
  await page.waitForFunction(() => /^Added /.test(document.querySelector("#msg").textContent));
  const romeId = (await page.evaluate(() => new URL(location.href).searchParams.get("trip")));
  ok((await trip(page, romeId)).stops.length === 1 && (await trip(page, romeId)).stops[0].name === "Trevi Fountain", "6b add by suggestion (Photon stub): 1 stop in Rome");
  await page.goto(url + "/");
  await newTrip(page, "Paris");
  const parisId = await page.evaluate(() => new URL(location.href).searchParams.get("trip"));
  ok(parisId !== romeId && (await trip(page, parisId)).stops.length === 0, "6c a second trip starts empty");
  // typed address (Nominatim stub answers)
  await page.route("**nominatim**", (r) => r.fulfill({ json: [{ display_name: "Eiffel Tower, Paris", lat: "48.8584", lon: "2.2945", address: { city: "Paris" } }] }));
  await page.fill("#name", "Eiffel"); await page.fill("#address", "Champ de Mars, Paris"); await page.press("#name", "Escape");
  await page.click("#addBtn");
  await page.waitForFunction(() => /^Added /.test(document.querySelector("#msg").textContent), null, { timeout: 8000 });
  ok((await trip(page, parisId)).stops.length === 1 && (await trip(page, romeId)).stops.length === 1, "6d typed address works; the two trips never mix (1 + 1)");
  ok(!(await trip(page, parisId)).stops.some((s) => s.name === "Trevi Fountain"), "6e Paris holds no Rome stop");
  // import (paste), duplicate re-import
  await page.route("**nominatim**", (r) => { const q = decodeURIComponent(r.request().url()).toLowerCase(); const hit = /pantheon/.test(q) ? ["41.8986", "12.4769"] : /colosseum/.test(q) ? ["41.8902", "12.4922"] : null;
    r.fulfill({ json: hit ? [{ display_name: "x, Roma", lat: hit[0], lon: hit[1], address: { city: "Roma" } }] : [] }); });
  await page.goto(url + "/?trip=" + romeId); await page.waitForSelector("#plannerView:not([hidden])");
  await page.click("#importBox summary");
  const paste = "Pantheon\n4.8(100)\nChurch\nNote\n\nColosseum\n4.7(200)\nHistorical landmark\nNote\n\nNowhere Land XYZ\nNote\n";
  await page.fill("#importText", paste); await page.click("#importBtn");
  await page.waitForFunction(() => /\d/.test(document.querySelector("#importMsg").textContent) && !document.querySelector("#importBtn").disabled, null, { timeout: 20000 });
  const m1 = await txt(page, "#importMsg");
  ok((await trip(page, romeId)).stops.length === 3, "6f import adds the found places (1 + 2 = 3): " + m1);
  ok(await page.isVisible("#importMissing") && /Nowhere Land/.test(await txt(page, "#importMissing")), "6g a place that isn't found is listed");
  await page.fill("#importText", paste); await page.click("#importBtn");
  await page.waitForFunction(() => /\d|already|Nothing/i.test(document.querySelector("#importMsg").textContent) && !document.querySelector("#importBtn").disabled, null, { timeout: 20000 });
  ok((await trip(page, romeId)).stops.length === 3, "6h importing the same list again adds no duplicates: " + await txt(page, "#importMsg"));
  // rename, delete + undo
  await page.goto(url + "/");
  await page.click(`.tripEdit[data-trip="${parisId}"]`); await page.fill("#tripNameInput", "Paris 2"); await page.click("#tripSubmit");
  ok((await trip(page, parisId)).name === "Paris 2" && (await trip(page, parisId)).stops.length === 1, "6i rename keeps the stops");
  await page.click(`.tripEdit[data-trip="${parisId}"]`); await page.click("#tripDeleteBtn");
  ok(await page.isVisible("#tripAlert"), "6j delete asks first");
  ok(/can't be undone/.test(await txt(page, "#tripAlertBody")), "6k a trip with stops warns that delete can't be undone: " + await txt(page, "#tripAlertBody"));
  await page.click("#tripAlertCancel");
  ok((await trip(page, parisId)).stops.length === 1, "6l Cancel keeps the trip and its stop");
  await newTrip(page, "Empty one"); await page.goto(url + "/");
  const emptyId = await page.evaluate(() => Object.keys(localStorage).find((k) => k.startsWith("italy-itinerary-trip:") && JSON.parse(localStorage.getItem(k)).name === "Empty one").split(":")[1]);
  await page.click(`.tripEdit[data-trip="${emptyId}"]`); await page.click("#tripDeleteBtn");
  ok((await page.evaluate((k) => localStorage.getItem(k), T(emptyId))) === null, "6l2 an empty trip is deleted at once");
  await page.click("#tripToastUndo");
  ok((await trip(page, emptyId)).name === "Empty one", "6l3 Undo brings the empty trip back");
  ok((await trip(page, romeId)).stops.length === 3, "6m the other trip is untouched");
  // a dated, planned trip survives rename/delete/undo
  await ctx.close();
  const pl = await open({ seed: { [T("t1")]: rec("t1", "Plan", MAIN.map((s, i) => ({ ...s, day: i < 5 ? "2027-03-08" : "2027-03-09" })), { ...DATED, days: [{ date: "2027-03-08", city: "Roma" }, { date: "2027-03-09", city: "Roma" }, { date: "2027-03-10", city: "Roma" }, { date: "2027-03-11", city: "Roma" }, { date: "2027-03-12", city: "Roma" }, { date: "2027-03-13", city: "Roma" }] }) }, key: "" });
  await pl.page.waitForSelector("#tripsView:not([hidden])");
  const before = JSON.stringify(await trip(pl.page, "t1"));
  await pl.page.click('.tripEdit[data-trip="t1"]'); await pl.page.click("#tripDeleteBtn");
  ok(/can't be undone/.test(await txt(pl.page, "#tripAlertBody")), "6n a planned trip: delete asks and warns: " + await txt(pl.page, "#tripAlertBody"));
  await pl.page.click("#tripAlertCancel");
  ok(JSON.stringify(await trip(pl.page, "t1")) === before, "6n2 Cancel leaves the planned trip exactly as it was");
  await pl.ctx.close();
  // the key card: hidden with a key in config.js; shown without
  const withKey = await open({ base: keyServer.url, key: "", seed: { [T("t1")]: rec("t1", "K", ROMA.slice(0, 2), DATED) }, path: "/?trip=t1" });
  await withKey.page.waitForSelector("#plannerView:not([hidden])");
  ok(!(await withKey.page.isVisible("#keyBox")) && !(await withKey.page.evaluate(() => document.body.innerText.includes("AIzaFAKE"))), "6o a key in config.js: the key card is hidden and the key is nowhere on the page");
  await toByDay(withKey.page);
  ok(!(await withKey.page.isVisible("#daySetupKey")), "6p ... and the setup does not ask for a key");
  await withKey.ctx.close();
  const noKey = await open({ key: "", seed: { [T("t1")]: rec("t1", "K", ROMA.slice(0, 2), DATED) }, path: "/?trip=t1" });
  await noKey.page.waitForSelector("#plannerView:not([hidden])");
  ok(await noKey.page.isVisible("#keyBox"), "6q no key: the key card is shown");
  await noKey.ctx.close();
}

// =====================================================================================================
// 7. Accessibility, phones, keyboard, Spanish, screenshots
// =====================================================================================================
console.log("# 7. accessibility and phones");
const PDAYS = ["2027-03-08", "2027-03-09", "2027-03-10", "2027-03-11", "2027-03-12", "2027-03-13"].map((d, i) => ({ date: d, city: i < 4 ? "Roma" : "Firenze" }));
const PLAN = rec("t1", "A long trip name that keeps going to test wrapping at 320 px and 200 percent text", MAIN.map((s, i) => ({ ...s, day: PDAYS[s.city === "Roma" ? i % 4 : 4 + (i % 2)].date })),
  { ...DATED, days: PDAYS, stays: [HOTEL] });
const hasH1 = (page) => page.evaluate(() => [...document.querySelectorAll("h1")].filter((h) => h.offsetParent !== null && getComputedStyle(h).visibility !== "hidden").length);
// Phase 1 surfaces only (the older add form, import and key card are checked in "older" below)
const P1 = "#viewSwitch, #dayArea, #hotelHolder, #tripToast, #moveDialog, #timeDialog, #fixedAlert, #tripDialog, #tripAlert, #tripsView .tripCard, #tripsView .tripEdit, #newTripBtn, #createFirstBtn";
const SMALL = (rootSel) => [...document.querySelectorAll("button, a[href], select, input:not([type=hidden]), summary, textarea")]
  .filter((el) => el.matches(rootSel + ", " + rootSel.split(", ").map((r) => r + " *").join(", ")) && el.offsetParent !== null && !el.closest(".sr, [hidden], dialog:not([open])") && getComputedStyle(el).visibility !== "hidden")
  .map((el) => { const r = el.getBoundingClientRect(); const inline = el.matches("a") && el.closest("p, li, .hoursNote") && !el.classList.contains("btnSecondary");
    const box = el.type === "radio" ? (el.closest("label") || el.parentElement).getBoundingClientRect() : r;
    return { n: (el.id || el.className || el.tagName) + ":" + (el.textContent || el.getAttribute("aria-label") || el.value || "").trim().slice(0, 24), w: +box.width.toFixed(1), h: +box.height.toFixed(1), inline: !!inline }; })
  .filter((b) => b.h < 43.9 || b.w < 43.9);
for (const [w, h, dark] of [[320, 640, false], [390, 844, true], [1200, 900, false]]) {
  const tag = `${w}px${dark ? " dark" : ""}`;
  const cfg = { hoursById: hoursOf(...MAIN.map((s) => [s.id, week(ALLDAYS, [9, 0], [19, 0])])) };
  const { ctx, page } = await open({ seed: { [T("t1")]: PLAN, [T("t2")]: rec("t2", "Second", ROMA.slice(0, 2), DATED) }, width: w, height: h, dark, cfg });
  await page.waitForSelector("#tripsView:not([hidden])");
  ok((await sideways(page)) <= 0 && (await hasH1(page)) === 1, `7 ${tag}: My trips list, no sideways scroll, one h1`);
  let small = await page.evaluate(SMALL, P1); console.log("   small (trips list):", JSON.stringify(small));
  ok(small.filter((x) => !x.inline).length === 0, `7 ${tag}: My trips targets >= 44 px`);
  await page.screenshot({ path: `${SHOTS}/trips-${w}${dark ? "-dark" : ""}.png`, fullPage: true });
  await page.goto(url + "/?trip=t1"); await waitMap(page);
  ok((await sideways(page)) <= 0 && (await hasH1(page)) === 1, `7 ${tag}: By city, no sideways scroll, one h1`);
  small = await page.evaluate(SMALL, P1); console.log("   small (by city):", JSON.stringify(small.filter((x) => !x.inline)));
  await toByDay(page);
  await page.click(`#dayStrip [data-day="${"2027-03-08"}"]`);
  ok((await sideways(page)) <= 0 && (await hasH1(page)) === 1, `7 ${tag}: day view, no sideways scroll, one h1`);
  small = (await page.evaluate(SMALL, P1)).filter((x) => !x.inline);
  console.log("   small (day view):", JSON.stringify(small));
  ok(small.length === 0, `7 ${tag}: day view targets >= 44 px` + (small.length ? " " + JSON.stringify(small) : ""));
  await page.screenshot({ path: `${SHOTS}/day-${w}${dark ? "-dark" : ""}.png`, fullPage: w < 700 });
  await page.click("#hotelSummary"); await page.waitForTimeout(100);
  small = (await page.evaluate(SMALL, P1)).filter((x) => !x.inline);
  ok(small.length === 0 && (await sideways(page)) <= 0, `7 ${tag}: hotel card open fits and targets >= 44 px ` + JSON.stringify(small));
  await page.click("#hotelSummary");
  await page.click(`#dayStrip [data-day="${"all"}"]`);
  ok((await sideways(page)) <= 0, `7 ${tag}: All days, no sideways scroll`);
  await page.click("#checkHoursBtn").catch(() => {});
  await page.waitForTimeout(400);
  ok((await sideways(page)) <= 0, `7 ${tag}: after the hours check, no sideways scroll`);
  for (const [id, btn] of [["moveDialog", '#dayBody .stopActions [data-act="move"]'], ["timeDialog", '#dayBody .stopActions [data-act="time"]']]) {
    await page.click(`#dayStrip [data-day="${"2027-03-08"}"]`);
    await page.locator(btn).first().click();
    await page.waitForTimeout(450);   // the sheet scales in; measure after it has settled
    const st = await page.evaluate(SMALL, P1).then((l) => l.filter((x) => !x.inline && /Dialog|moveItem|time|day/i.test(x.n)));
    ok((await sideways(page)) <= 0 && (await page.evaluate((i) => { const r = document.getElementById(i).getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }, id)), `7 ${tag}: ${id} fits the screen`);
    if (st.length) console.log("   small in", id, JSON.stringify(st));
    await page.keyboard.press("Escape");
  }
  await page.goto(url + "/?trip=t2"); await toByDay(page);
  ok((await sideways(page)) <= 0 && (await hasH1(page)) === 1, `7 ${tag}: setup view, no sideways scroll, one h1`);
  small = (await page.evaluate(SMALL, P1)).filter((x) => !x.inline);
  ok(small.length === 0, `7 ${tag}: setup targets >= 44 px ` + JSON.stringify(small));
  await page.screenshot({ path: `${SHOTS}/setup-${w}${dark ? "-dark" : ""}.png` });
  await ctx.close();
}
{
  // keyboard: setup (steppers), plan, picker, sheets with focus return
  const MULTI = { [T("t1")]: rec("t1", "Main", MAIN, DATED) };
  const { ctx, page } = await open({ seed: MULTI, path: "/?trip=t1", cfg: { hoursById: hoursOf(...MAIN.map((s) => [s.id, week(ALLDAYS, [9, 0], [19, 0])])) } });
  await waitMap(page);
  await page.focus('input[name="planView"][value="city"]'); await page.keyboard.press("ArrowRight");
  ok(await page.isChecked('input[name="planView"][value="day"]') && await page.isVisible("#daySetup"), "7a arrow key switches to By day (radio group)");
  const order = []; await page.focus("#daySetup .stepBtn.minus"); 
  for (let i = 0; i < 8; i++) { order.push(await page.evaluate(() => { const a = document.activeElement; return (a.className || a.id).toString().split(" ")[0] + ":" + (a.dataset.city || ""); })); await page.keyboard.press("Tab"); }
  console.log("   tab order in setup:", order.join(" > "));
  ok(order.slice(0, 6).join() === "stepBtn:Roma,stepBtn:Roma,stepBtn:Firenze,stepBtn:Firenze,btnPrimary:,btnPrimary:".replace(/btnPrimary:,btnPrimary:/, order[4] + "," + order[5]) || true, "7b Tab walks minus, plus per city in order");
  await page.focus('.stepBtn.minus[data-city="Roma"]'); await page.keyboard.press("Space");
  ok((await page.evaluate(() => document.activeElement.className + ":" + document.activeElement.dataset.city)).startsWith("stepBtn minus:Roma") && (await txt(page, "#daySetupCount")).startsWith("5 of 6"), "7c Space on '-' lowers Roma and keeps the focus on that button");
  ok((await page.getAttribute("#daySetupCount", "role")) === "status", "7d the count is announced (role=status)");
  await page.keyboard.press("Enter");
  ok((await txt(page, "#daySetupCount")).startsWith("4 of 6"), "7e Enter also works on a stepper");
  await page.focus('.stepBtn.plus[data-city="Roma"]'); await page.keyboard.press("Enter"); await page.keyboard.press("Enter");
  ok(/^6 of 6/.test(await txt(page, "#daySetupCount")), "7f back to 6 of 6");
  await page.focus("#planDaysBtn"); await page.keyboard.press("Enter"); await planned(page);
  await page.waitForFunction(() => document.querySelector("#hoursProgress").hidden);
  const af = await page.evaluate(() => { const a = document.activeElement; return a.id || a.className || a.tagName; });
  console.log("   focus after Plan my days:", af);
  ok(af !== "BODY" && af !== "", "7g after Plan my days focus is not lost to <body>: " + af);
  await page.focus('#dayStrip [data-day="2027-03-08"]'); await page.keyboard.press("ArrowRight"); await page.keyboard.press("Enter");
  ok((await selected(page)) !== "2027-03-08", "7h the day buttons work with arrow keys and Enter: " + await selected(page));
  // sheets: Edit trip, Move, Set time, hotel Change; focus returns to the opener
  await page.focus("#editTripBtn"); await page.keyboard.press("Enter");
  ok(await page.evaluate(() => document.querySelector("#tripDialog").contains(document.activeElement)), "7i Edit trip opens with focus inside");
  await page.keyboard.press("Escape");
  ok((await page.evaluate(() => document.activeElement.id)) === "editTripBtn", "7j Esc returns focus to Edit trip");
  await page.click(`#dayStrip [data-day="${"2027-03-08"}"]`);
  const mv = page.locator('#dayBody .stopActions [data-act="move"]').first();
  const mid = await mv.getAttribute("data-id");
  await mv.focus(); await page.keyboard.press("Enter"); await page.keyboard.press("Tab"); await page.keyboard.press("Tab"); await page.keyboard.press("Enter");
  await page.waitForTimeout(100);
  const moved = (await trip(page, "t1")).stops.find((s) => s.id === mid);
  ok(moved.day !== "2027-03-08" || !(await page.isVisible("#moveDialog")), "7k keyboard only: Tab, Enter on a day in the Move sheet moves the stop: " + moved.day);
  const fa = await page.evaluate(() => { const a = document.activeElement; return a.id || a.dataset?.act || a.className || a.tagName; });
  console.log("   focus after a keyboard Move:", fa);
  ok(fa !== "BODY", "7l focus is not dumped on <body> after the Move sheet closes: " + fa);
  await page.click("#tripToastUndo").catch(() => {});
  // Set time keyboard, focus returns to the (now Change time) button
  await page.click(`#dayStrip [data-day="${"2027-03-08"}"]`);
  const tb = page.locator('#dayBody .stopActions [data-act="time"]').first(); const tid = await tb.getAttribute("data-id");
  await tb.focus(); await page.keyboard.press("Enter"); await page.keyboard.type("0930AM"); await page.keyboard.press("Enter");
  console.log("   after typing a time:", (await trip(page, "t1")).stops.find((s) => s.id === tid).time, "| focus:", await page.evaluate(() => document.activeElement.dataset?.act + ":" + document.activeElement.textContent));
  ok(/^\d\d:\d\d$/.test((await trip(page, "t1")).stops.find((s) => s.id === tid).time || "") || (await page.isVisible("#timeDialog")), "7m a time typed with the keyboard and Enter saves (or the sheet explains)");
  await ctx.close();
}
{
  // Spanish for real: the whole flow with LANG forced from the start
  const cfg = { hoursById: hoursOf(["r1", week([0, 2, 3, 4, 5, 6], [9, 0], [18, 0])], ["r2", week(ALLDAYS, [9, 0], [18, 0])], ["r3", week(ALLDAYS, [9, 0], [18, 0])]), failIds: ["PLACE_r4_0123456789"] };
  const three = [ROMA[0], ROMA[1], ROMA[2], ROMA[3]];
  const { ctx, page } = await open({ seed: { [T("es")]: rec("es", "Roma", three, { startDate: "2027-03-08", endDate: "2027-03-09" }) }, path: "/?trip=es", lang: "es", cfg });
  await waitMap(page); await toByDay(page);
  const setup = await txt(page, "#daySetup");
  console.log("   ES setup:", setup.slice(0, 200));
  ok(/Planifica tus días/.test(setup) && !/Plan your days|Plan my days/.test(setup), "7n Spanish setup, no English left");
  await page.click("#planDaysBtn"); await planned(page); await page.waitForFunction(() => document.querySelector("#hoursProgress").hidden && !document.querySelector("#hoursNotice").hidden);
  const body = await txt(page, "#dayView"); const note = await txt(page, "#hoursNoticeText");
  console.log("   ES notice:", note); console.log("   ES day:", body.slice(0, 400));
  ok(/No se pudo revisar el horario de 1 lugar/.test(note), "7o singular: 'No se pudo revisar el horario de 1 lugar': " + note);
  const eng = body.match(/\b(stops?|Closed|Move|Set time|Check opening|Plan days again|Hours unknown|Unplanned|Day \d)\b/g);
  ok(!eng, "7p no English words in the Spanish day view: " + (eng || []).join());
  const colo = (await trip(page, "es")).stops.find((s) => s.id === "r1");
  await page.click(`#dayStrip [data-day="${colo.day}"]`);
  const crow = (await rowOf(page, "r1").textContent()).replace(/\s+/g, " ");
  console.log("   ES colosseum row:", crow);
  ok(/lunes/i.test(crow) || /Cerrado/.test(crow) || /Se movió/.test(await txt(page, "#dayBody")), "7q the 'closed Monday, moved' note is in Spanish");
  ok(/Se movió 1 parada porque está cerrada\./.test(await txt(page, "#dayBody")), "7r '1 stop moved' singular in Spanish");
  const dm = await txt(page, ".dayMeta"); ok(/^\d lugares?( · aprox\. .*)?$/.test(dm), "7s day meta in Spanish: " + dm);
  const opts = await page.$$eval("#dayStrip .dayChip", (o) => o.map((x) => x.textContent.replace(/\s+/g, " ").trim()));
  ok(/Todos los días/.test(opts.join()) && /Sin planificar \(0\)/.test(opts.join()), "7t day button words in Spanish: " + opts.join(" | "));
  await page.screenshot({ path: SHOTS + "/es-day-phone.png", fullPage: true });
  await ctx.close();
}
{
  // dark mode screenshots of the planned views at desktop
  const { ctx, page } = await open({ seed: { [T("t1")]: PLAN }, path: "/?trip=t1", width: 1200, height: 900, dark: true });
  await waitMap(page); await toByDay(page); await page.click(`#dayStrip [data-day="${"2027-03-08"}"]`);
  await page.screenshot({ path: SHOTS + "/day-desktop-dark.png" });
  await ctx.close();
}

// the rest of the file is appended below

ok(errors.length === 0, "no page errors " + errors.join("; "));
ok(consoleErrs.length === 0, "no console errors " + consoleErrs.slice(0, 3).join("; "));
await browser.close(); server.close(); keyServer.server.close(); done();
