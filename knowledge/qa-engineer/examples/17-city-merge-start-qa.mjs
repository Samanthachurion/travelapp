// Tess's independent QA of two changes together (docs/decisions.md 2026-12-07). Real Chromium, stubs only: Google, Photon and
// Nominatim are answered by stand-ins and the test server serves a blank config.js, so the real key and the network are never used.
//  A. Same city in two languages (Roma and Rome are one city)      B. Starting and ending city
//  1 the owner's 60-place list imported with mixed names (Google stub says Rome/Florence/Venice/Milan, Photon stub says
//    Roma/Firenze/Venezia/Milano): one group per city in By city, setup, plan and suggestions; nothing lost; reload stable
//  2 a plan made before the change (hotel, fixed time, Not now dismissals, start/end named in English) survives the rename
//  3 two tabs: no ping-pong of writes
//  4 must stay separate: Sedico/Belluno, Pisa/Livorno, Firenze/Fiesole, Paris FR/Paris TX (and Rome GA)
//  5 the owner's trip Milano to Roma: sheet, setup line, tags, Plan my days, change after planning, Not now, round trip,
//    "(no places now)", a fixed stop in the way, Any clears
//  6 Spanish   7 320 / 390 / 1200 wide, light and dark, long names   8 keyboard and focus in the sheet
// Screenshots go to $SHOTS (default: the system temp folder). What a stub can't show: real search accuracy, real Google
// answers (which city name Google gives for a place), real billing, the live site.
import { createRequire } from "node:module";
import { serve, playwright, ok, done, grab, newTrip, ROOT } from "../../_tools/app.mjs";
import { readFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SHOTS = process.env.SHOTS || join(tmpdir(), "tess-17");
mkdirSync(SHOTS, { recursive: true });
const Planner = createRequire(import.meta.url)(ROOT + "planner.js");
const I18N = readFileSync(ROOT + "i18n.js", "utf8");
const T = (id) => "italy-itinerary-trip:" + id;

// ---------- the owner's list, with stub coordinates in the right cities (the table lives in 13-phase1-qa.mjs) ----------
const LIST = new Function(grab("const RATING", "async function searchGooglePlace") + "; return parseGoogleList;")()(
  readFileSync(new URL("../../travel-planner/examples/04-owners-italy-list.txt", import.meta.url), "utf8"));
const XY = new Function("return " + /const XY = (\{[\s\S]*?\n\});/.exec(readFileSync(new URL("./13-phase1-qa.mjs", import.meta.url), "utf8"))[1])();
const EN = { Roma: "Rome", Firenze: "Florence", Venezia: "Venice", Milano: "Milan" };   // what Google answers in English
const spot = (name) => XY[Object.keys(XY).filter((n) => name.startsWith(n)).sort((a, b) => b.length - a.length)[0]];
const key = (s) => Planner.cityKey(s);
const EN2IT = (c) => Object.keys(EN).find((k) => EN[k] === c) || c;
ok(LIST.length === 60 && LIST.every((p) => spot(p.name)), "0 the owner's list: 60 places, each with a stub position");

// Google answers the even places with English city names; the odd ones are "not found" there and fall to Photon (Italian names).
const GOOGLE_NAMES = LIST.filter((_, i) => i % 2 === 0).map((p) => p.name);
const fakeGoogle = `
const cfg = () => window.__cfg || {};
const find = (q) => Object.keys(cfg().xy).filter((n) => q.startsWith(n)).sort((a, b) => b.length - a.length)[0];
class Bounds { extend(){} getCenter(){ return {}; } }
class Place { constructor(o){ this.id = o.id; } async fetchFields(){} }
Place.searchByText = async ({ textQuery }) => {
  const n = find(textQuery);
  if (!n || !cfg().googleNames.includes(n)) return { places: [] };
  const [city, lat, lng] = cfg().xy[n];
  return { places: [{ id: "G_" + n.replace(/\\W/g, "") + "_0123456789", formattedAddress: n + ", " + (cfg().en[city] || city) + ", Italy", location: { lat: () => lat, lng: () => lng },
    addressComponents: [{ types: ["locality"], longText: cfg().en[city] || city }, { types: ["country"], shortText: "IT" }] }] };
};
window.google = { maps: {
  Map: class { setCenter(){} setZoom(){} getZoom(){ return 5; } fitBounds(){} panTo(){} getCenter(){ return { lat: () => 0, lng: () => 0 }; } },
  Marker: class { addListener(){} setMap(){} getPosition(){ return {}; } }, Polyline: class { setMap(){} },
  InfoWindow: class { setContent(){} open(){} close(){} }, LatLngBounds: Bounds, SymbolPath: { CIRCLE: 0 },
  importLibrary: async () => ({ Place, AutocompleteSuggestion: { fetchAutocompleteSuggestions: async () => ({ suggestions: [] }) }, AutocompleteSessionToken: class {} }),
  Geocoder: class { geocode(r, cb) { cb([], "ZERO_RESULTS"); } }, event: { trigger(){} } } };
setTimeout(() => initMap(), 0);`;

const { server, url } = await serve();
const browser = await playwright().chromium.launch();
const errors = [];
const consoleErrs = [];

// A browser context: stubs for every outside service, optional Spanish, optional seeded localStorage, optional Google stub (with a key).
async function ctxFor({ seed = {}, lang = "en", size = { width: 390, height: 844 }, scheme = "light", google = false } = {}) {
  const ctx = await browser.newContext({ viewport: size, colorScheme: scheme });
  await ctx.addInitScript(([s, g, c]) => {
    window.__cfg = c; window.__writes = 0;
    const set = Storage.prototype.setItem;                                  // counts writes of trips (for the two-tab check)
    Storage.prototype.setItem = function (k, v) { if (String(k).startsWith("italy-itinerary-trip:")) window.__writes++; return set.call(this, k, v); };
    if (!localStorage.getItem("__seeded")) {
      localStorage.setItem("__seeded", "1");
      localStorage.setItem("italy-itinerary-layout", "2");
      for (const [k, v] of Object.entries(s)) localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
      if (g) localStorage.setItem("italy-itinerary-gmaps-key", "TEST-KEY");
    }
    window.__writes = 0;                                                      // the seeding above is not the app's writing
  }, [seed, google, { xy: XY, en: EN, googleNames: GOOGLE_NAMES }]);
  if (lang === "es") await ctx.route("**/i18n.js", (r) => r.fulfill({ contentType: "text/javascript", body: I18N.replace('let LANG = "en";', 'let LANG = "es";') }));
  await ctx.route("**maps.googleapis.com/**", (r) => (google ? r.fulfill({ contentType: "text/javascript", body: fakeGoogle }) : r.abort()));
  await ctx.route("**photon.komoot.io/**", (r) => {
    const q = new URL(r.request().url()).searchParams.get("q") || "";
    const n = Object.keys(XY).filter((x) => q.startsWith(x)).sort((a, b) => b.length - a.length)[0];
    r.fulfill({ json: { features: n ? [{ properties: { countrycode: "IT", name: n, city: XY[n][0], type: "house", country: "Italia" }, geometry: { coordinates: [XY[n][2], XY[n][1]] } }] : [] } });
  });
  await ctx.route("**nominatim**", (r) => r.fulfill({ json: [] }));
  return ctx;
}
const watch = (page) => {
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) consoleErrs.push(m.text()); });
  return page;
};
const stored = (page, id) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), T(id));
const dumpTrips = (page) => page.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i);
  if (k.startsWith("italy-itinerary-trip:")) o[k] = localStorage.getItem(k).replace(/"updated":\d+/g, '"updated":0'); } return JSON.stringify(o); });
const open = async (page, id) => { await page.goto(url + "/?trip=" + id); await page.waitForSelector("#plannerView:not([hidden])"); };
const heads = (page) => page.locator("#groups .cityName").allTextContents().then((a) => a.map((x) => x.trim()));
const rowsOf = (page) => page.locator(".cityDay .cityName").allTextContents().then((a) => a.map((x) => x.replace(/\s+/g, " ").trim()));
const goDay = (page) => page.check('input[name="planView"][value="day"]');
const goCity = (page) => page.check('input[name="planView"][value="city"]');
const focusId = (page) => page.evaluate(() => document.activeElement?.id || document.activeElement?.className || "");
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const pick = async (page, a, b) => { await page.selectOption("#tripStartCity", a); await page.selectOption("#tripEndCity", b); };
const saveSheet = async (page) => { await page.click("#tripSubmit"); await page.waitForSelector("#tripDialog", { state: "hidden" }); };
const sug = (page) => page.evaluate(() => Planner.suggest(trip, stops, null, hoursMap).map((s) => ({ id: s.id, kind: s.kind, city: s.where.city || null })));
const stop = (id, name, city, lat, lng, i, extra = {}) => ({ id, name, note: "", address: name, formatted: `${name}, ${city}`, city, lat, lng, added: i, ...extra });
const rec = (id, stops, extra = {}) => ({ v: 1, id, name: "Trip " + id, created: 1, updated: 1, stops, ...extra });
const DATES = { startDate: "2027-03-08", endDate: "2027-03-21" };              // 14 days

// =====================================================================================================
console.log("# 1. The owner's 60 places, imported with mixed names (Google stub + Photon stub)");
// =====================================================================================================
const ctxA = await ctxFor({ google: true });
const A = watch(await ctxA.newPage());
await A.goto(url + "/");
await A.waitForSelector("#tripsView:not([hidden])");
await newTrip(A, "Italy");
const ID = await A.evaluate(() => trip.id);
await A.waitForFunction(() => window.google && document.querySelector("#mapNote").hidden);
await A.click("#importBox summary");
await A.fill("#importText", readFileSync(new URL("../../travel-planner/examples/04-owners-italy-list.txt", import.meta.url), "utf8"));
await A.click("#importBtn");
await A.waitForFunction(() => /Added \d+/.test(document.getElementById("importMsg").textContent) && !document.getElementById("importBtn").disabled, null, { timeout: 180000 });
const imp = await A.textContent("#importMsg");
ok(/Added 60 places?/.test(imp.replace(/\s+/g, " ")) || /Added 60/.test(imp), "1a imported all 60: " + imp);
const t0 = await stored(A, ID);
const orig = t0.stops.map((s) => s.cityWas || s.city);                           // the name each service gave (first name kept)
const g0 = Planner.sameCityGroups(t0.stops);
const heads0 = await heads(A);
console.log("   groups:", heads0.join(", "));
ok(t0.stops.length === 60 && new Set(t0.stops.map((s) => s.id)).size === 60 && JSON.stringify(t0.stops.map((s) => s.name).sort()) === JSON.stringify(LIST.map((p) => p.name).sort()), "1b nothing lost: 60 stops, 60 different ids, every name present");
const mixedNow = new Set(t0.stops.map((s) => s.city));
ok(heads0.length === 9 && new Set(heads0.map(key)).size === 9, "1c By city: one group per city (9), no city twice: " + heads0.length);
ok(["Roma|Rome", "Firenze|Florence", "Venezia|Venice", "Milano|Milan"].every((p) => heads0.filter((h) => new RegExp("^(" + p + ")$").test(h)).length === 1), "1d Roma/Rome, Firenze/Florence, Venezia/Venice, Milano/Milan each appear exactly once");
ok(mixedNow.size === 9 && [...mixedNow].every((c) => heads0.includes(c)), "1e saved with one name per city: " + [...mixedNow].join(", "));
ok(t0.stops.some((s) => s.cityWas) && t0.stops.every((s) => !s.cityWas || s.cityWas !== s.city) && JSON.stringify(orig.filter((c) => /^(Rome|Florence|Venice|Milan)$/.test(c)).length > 0), "1f renamed stops keep their first name in cityWas");
ok(new RegExp("60 stops in 9 cities").test((await A.textContent("#summary")).replace(/\s+/g, " ")), "1g summary: " + (await A.textContent("#summary")));
ok(g0.length === 9, "1h and the planner agrees: " + g0.length + " groups");
// ids are the same after a reload; the page writes nothing when it opens an already converged trip
const before = await dumpTrips(A);
await A.reload(); await A.waitForSelector("#plannerView:not([hidden])");
ok((await A.evaluate(() => window.__writes)) === 0 && (await dumpTrips(A)) === before && JSON.stringify(await heads(A)) === JSON.stringify(heads0), "1i reload is stable: same groups, the trip is not written again");
// dates, setup, plan
await A.click("#editTripBtn"); await A.fill("#tripStartInput", DATES.startDate); await A.fill("#tripEndInput", DATES.endDate); await saveSheet(A);
await goDay(A);
await A.waitForSelector("#daySetup:not([hidden])");
const rows0 = (await rowsOf(A)).map((r) => r.replace(/ (Start|End).*$/, ""));
const rowCities = rows0.flatMap((r) => r.split(" + "));                         // Sedico + Belluno and Firenze + Pisa share days (15 km rule)
ok(rows0.length === 7 && rowCities.length === 9 && new Set(rowCities.map(key)).size === 9 && rowCities.every((r) => heads0.includes(r)), "1j the setup: 7 rows covering the 9 cities once each (towns near a base share its row): " + rows0.join(", "));
await A.click("#planDaysBtn"); await A.waitForSelector("#dayView:not([hidden])");
const t1 = await stored(A, ID);
ok(t1.days.length === 14 && t1.days.every((d) => heads0.includes(d.city)) && t1.stops.every((s) => s.day) && new Set(t1.days.map((d) => d.city)).size === 7, "1k Plan my days: 14 days, each in one of the 7 rows' main cities, every stop has a day: " + [...new Set(t1.days.map((d) => d.city))].join(", "));
const cards = await sug(A);
ok(cards.every((c) => !c.city || heads0.includes(c.city)), "1l suggestions name only the 9 cities: " + [...new Set(cards.map((c) => c.city).filter(Boolean))].join(", ") + " (" + cards.length + " cards)");
ok(JSON.stringify(Planner.sameCityGroups(t1.stops, t1).map((g) => g.city).sort()) === JSON.stringify([...heads0].sort()), "1m the plan and By city name the same cities");
console.log("   a Google-stub caveat: real Google may name a place's city differently; this proves the merge, not Google's answers.");

// =====================================================================================================
console.log("# 2. A plan made before the change survives the rename");
// =====================================================================================================
// The trip as an older version saved it: some stops, days and the hotel under the English name; a fixed time; Not now ids.
function oldTrip(id, englishShare, extra = {}) {
  const base = LIST.map((p, i) => { const [c, lat, lng] = spot(p.name); return stop("o" + i, p.name, c, lat, lng, i + 1, { country: "IT" }); });
  const base0 = { ...rec(id, base, DATES) };
  const colos = base.find((s) => s.name === "Colosseum"); colos.time = "10:00"; colos.keepDay = true;
  const counts = Planner.suggestDays(base0, base);
  const plan = Planner.planDays(base0, base, counts);
  const planned = Planner.applyPlan(base, plan);
  const swap = (c, n) => (EN[c] && n % englishShare === 0 ? EN[c] : c);
  const days = plan.days.map((d, n) => ({ ...d, city: swap(d.city, n + 1) }));
  const stops = planned.map((s, i) => ({ ...s, city: swap(s.city, i + 1) }));
  const first = Planner.suggest({ ...base0, days: plan.days }, planned, null, undefined).map((s) => s.id);
  return { all: first, rec: rec(id, stops, { ...DATES, days, stays: [{ city: "Rome", name: "Hotel Test", formatted: "Via Test 1, Rome", lat: 41.899, lng: 12.477, source: "osm", located: 1 }],
    dismissed: first.concat(["over:Rome:3:4"]), ...extra }), plan, base };
}
const OLD = oldTrip("old", 3);                       // one name in three is English: Italian is the majority
const OLDEN = oldTrip("olden", 1);                   // every Roma / Firenze / Venezia / Milano stop is English: English is the group name
const SE = { ...oldTrip("oldse", 3).rec, startCity: "Rome", endCity: "Florence", dismissed: [] };
console.log("   baseline cards:", OLD.all.length, "(all hidden with Not now in the old trip)");
ok(OLD.all.length > 0, "2a the old trip has suggestion cards to hide (" + OLD.all.length + ")");
{
  const ctx = await ctxFor({ seed: { [T("old")]: OLD.rec, [T("olden")]: OLDEN.rec, [T("oldse")]: SE } });
  const P = watch(await ctx.newPage());
  await open(P, "old");
  const r = await stored(P, "old");
  const names = new Set(r.stops.map((s) => s.city));
  ok(r.stops.length === 60 && new Set(r.stops.map((s) => s.id)).size === 60 && JSON.stringify(r.stops.map((s) => s.id).sort()) === JSON.stringify(OLD.rec.stops.map((s) => s.id).sort()), "2b nothing lost, same 60 ids");
  ok(names.size === 9 && !names.has("Rome") && !names.has("Florence") && !names.has("Venice") && !names.has("Milan"), "2c one name per city, Italian (the majority): " + [...names].join(", "));
  ok(JSON.stringify(r.days.map((d) => d.date)) === JSON.stringify(OLD.rec.days.map((d) => d.date)) && r.days.every((d, i) => key(d.city) === key(EN2IT(OLD.rec.days[i].city))) && r.days.every((d) => names.has(d.city)), "2d the plan: same days on the same dates, each city under one name");
  ok(r.stops.every((s, i) => s.day === OLD.rec.stops[i].day) && r.stops.find((s) => s.name === "Colosseum").time === "10:00" && r.stops.find((s) => s.name === "Colosseum").keepDay === true, "2e every stop keeps its day; the Colosseum keeps its fixed time and Keep on this day");
  ok(r.stays.length === 1 && r.stays[0].name === "Hotel Test" && r.stays[0].city === "Roma", "2f the hotel follows (Rome becomes Roma), name and place kept: " + r.stays[0].city);
  ok(r.dismissed.length === OLD.rec.dismissed.length, "2g the Not now list is untouched (" + r.dismissed.length + " ids)");
  const back = await sug(P);
  ok(back.length === 0, "2h the cards stay hidden after the rename (Italian names win, so the ids still match): " + back.length + " visible");
  ok(r.stops.filter((s) => s.cityWas).length > 0 && r.stops.filter((s) => s.cityWas).every((s) => EN[s.city] === s.cityWas), "2i renamed stops keep cityWas (the English name)");
  const w1 = await P.evaluate(() => window.__writes);
  await P.reload(); await P.waitForSelector("#plannerView:not([hidden])");
  ok(w1 === 1 && (await P.evaluate(() => window.__writes)) === 0, "2j one write when it was opened (" + w1 + "), none on the next open");
  // English majority: the group is "Rome", so a hidden id that names "Roma" can come back once. Say which.
  await open(P, "olden");
  const e = await stored(P, "olden");
  const enNames = new Set(e.stops.map((s) => s.city));
  const again = await sug(P);
  console.log("   English-majority trip: group names:", [...enNames].join(", "));
  console.log("   cards back after the rename:", again.length, again.map((c) => c.id.split(":").slice(0, 3).join(":")).join(" | ") || "(none)");
  ok([...enNames].filter((c) => /^(Rome|Florence|Venice|Milan)$/.test(c)).length === 4 && e.stops.length === 60, "2k English majority: the groups are named Rome, Florence, Venice, Milan; 60 stops");
  ok(again.every((c) => /^(over|town|full|far|fixed|dup):/.test(c.id) && [...enNames].some((n) => c.id.includes(":" + n + ":") || c.id.includes(":" + n))), "2l only cards whose id names the old city come back: " + again.length + " (documented in decisions.md, 'reappear once')");
  if (again.length) {
    await goDay(P);
    const id0 = again[0].id;
    const dayOf = await P.evaluate((i) => Planner.suggest(trip, stops, null, hoursMap).find((s) => s.id === i).where.date || stops.find((s) => s.id === i.split(":")[1])?.day || "", id0);
    if (dayOf && await P.locator("#daySelect").count()) await P.selectOption("#daySelect", dayOf).catch(() => {});
    const btn = P.locator(`[data-sugg="${id0}"] .suggNot`);
    if (await btn.count()) { await btn.first().click(); await P.waitForTimeout(300);
      ok(!(await sug(P)).some((c) => c.id === id0), "2m Not now on a returned card hides it again (and it stays hidden after reload)");
      await P.reload(); await P.waitForSelector("#plannerView:not([hidden])");
      ok(!(await sug(P)).some((c) => c.id === id0), "2n still hidden after reload"); }
    else console.log("   (card for " + id0 + " is shown in By city or under 'more'; hiding it is covered by 15-suggestions-qa)");
  }
  // start and end saved in English follow the groups' names
  await open(P, "oldse");
  const s = await stored(P, "oldse");
  ok(s.startCity === "Roma" && s.endCity === "Firenze", "2o startCity 'Rome' and endCity 'Florence' saved in English are renamed to the groups: " + s.startCity + ", " + s.endCity);
  await P.click("#editTripBtn");
  ok((await P.inputValue("#tripStartCity")) === "Roma" && (await P.inputValue("#tripEndCity")) === "Firenze" && !(await P.locator("#tripStartCity option[data-gone]").count()), "2p the sheet opens on Roma and Firenze (no '(no places now)')");
  await P.click("#tripCancel");
  await ctx.close();
}

// =====================================================================================================
console.log("# 3. Two tabs: no ping-pong");
// =====================================================================================================
{
  const ctx = await ctxFor({ seed: { [T("old")]: OLD.rec } });
  const X = watch(await ctx.newPage()), Y = watch(await ctx.newPage());
  await Promise.all([open(X, "old"), open(Y, "old")]);
  await X.waitForTimeout(1500);
  const w = async () => [await X.evaluate(() => window.__writes), await Y.evaluate(() => window.__writes)];
  const w1 = await w(); await X.waitForTimeout(2000); const w2 = await w(); const d1 = await dumpTrips(X); await Y.waitForTimeout(1000);
  ok(w1[0] + w1[1] <= 2 && JSON.stringify(w1) === JSON.stringify(w2) && d1 === await dumpTrips(Y), `3a both tabs opened together: ${w1[0]} + ${w1[1]} writes, then none for 2 s (no ping-pong)`);
  // a new Rome stop in tab X reaches tab Y, which writes nothing
  const wy = (await w())[1], wx = (await w())[0];
  await X.evaluate(() => { addStopTo(trip.id, { id: "new1", name: "Trastevere", note: "", address: "Trastevere", formatted: "Trastevere, Rome", city: "Rome", lat: 41.8893, lng: 12.4663, added: 99999, country: "IT" }); render(); });
  await Y.waitForTimeout(1500);
  const w3 = await w();
  const yStops = await Y.evaluate(() => stops.length);
  const x = await stored(X, "old");
  ok(x.stops.length === 61 && x.stops.find((s) => s.id === "new1").city === "Roma" && x.stops.find((s) => s.id === "new1").cityWas === "Rome", "3b a new 'Rome' stop joins Roma, saved as Roma with cityWas Rome");
  ok(yStops === 61 && w3[1] - wy === 0 && w3[0] - wx <= 2, `3c the other tab sees 61 stops and writes nothing (X +${w3[0] - wx}, Y +${w3[1] - wy})`);
  await X.waitForTimeout(2000);
  ok(JSON.stringify(await w()) === JSON.stringify(w3), "3d and nothing keeps writing afterwards");
  await ctx.close();
}

// =====================================================================================================
console.log("# 4. Must stay separate");
// =====================================================================================================
{
  const S = (id, list, extra = {}) => rec(id, list.map(([n, c, lat, lng, country], i) => stop(id + i, n, c, lat, lng, i + 1, country ? { country } : {})), extra);
  const FIRENZE = Object.entries(XY).filter(([, v]) => v[0] === "Firenze").map(([n, v]) => [n, "Firenze", v[1], v[2], "IT"]);
  const SEP = {
    sed: S("sed", [["Sedico", "Sedico", 46.0975, 12.1058, "IT"], ["Sedico church", "Sedico", 46.0981, 12.1049, "IT"], ["Belluno", "Belluno", 46.1397, 12.2167, "IT"], ["Piazza dei Martiri", "Belluno", 46.1393, 12.2161, "IT"]]),
    pis: S("pis", [["Tower of Pisa", "Pisa", 43.723, 10.3966, "IT"], ["Piazza dei Cavalieri", "Pisa", 43.7208, 10.4003, "IT"], ["Livorno Terrazza Mascagni", "Livorno", 43.5415, 10.3025, "IT"], ["Mercato Centrale", "Livorno", 43.5497, 10.3123, "IT"]]),
    fie: S("fie", [["Duomo", "Firenze", 43.7731, 11.256, "IT"], ["Uffizi", "Firenze", 43.7677, 11.2553, "IT"], ["Ponte Vecchio", "Firenze", 43.768, 11.2531, "IT"], ["Piazzale Michelangelo", "Firenze", 43.7629, 11.265, "IT"],
      ["Teatro Romano di Fiesole", "Fiesole", 43.8068, 11.2937, "IT"], ["Piazza Mino", "Fiesole", 43.8063, 11.2927, "IT"]]),
    fie2: S("fie2", [...FIRENZE, ["Teatro Romano di Fiesole", "Fiesole", 43.8068, 11.2937, "IT"]]),         // the owner's Firenze stops, one Fiesole stop
    par: S("par", [["Eiffel Tower", "Paris", 48.8584, 2.2945, "FR"], ["Louvre", "Paris", 48.8606, 2.3376, "FR"], ["Notre-Dame", "Paris", 48.853, 2.3499, "FR"],
      ["Paris Junior College", "Paris", 33.6609, -95.5555, "US"], ["Love Civic Center", "Paris", 33.6584, -95.5531, "US"], ["Roma Termini", "Roma", 41.9009, 12.5016, "IT"], ["Rome GA Floyd County", "Rome", 34.257, -85.165, "US"]]),
    old: S("old2", [["Eiffel Tower", "Paris", 48.8584, 2.2945], ["Louvre", "Paris", 48.8606, 2.3376], ["Paris Junior College", "Paris", 33.6609, -95.5555]]),   // saved before countries existed
  };
  const ctx = await ctxFor({ seed: Object.fromEntries(Object.entries(SEP).map(([k, v]) => [T(k === "old" ? "old2" : k), v])) });
  const P = watch(await ctx.newPage());
  const seen = async (id) => { await open(P, id); return heads(P); };
  const h = { sed: await seen("sed"), pis: await seen("pis"), fie: await seen("fie"), fie2: await seen("fie2"), par: await seen("par"), old2: await seen("old2") };
  console.log("   ", JSON.stringify(h));
  ok(JSON.stringify(h.sed) === JSON.stringify(["Sedico", "Belluno"]), "4a Sedico and Belluno stay two cities");
  ok(JSON.stringify(h.pis) === JSON.stringify(["Pisa", "Livorno"]), "4b Pisa and Livorno stay two cities");
  ok(JSON.stringify(h.fie) === JSON.stringify(["Firenze", "Fiesole"]), "4c Firenze and Fiesole stay two cities");
  const gF = Planner.sameCityGroups(SEP.fie2.stops);
  const km = (a, b) => Planner.RULES && (() => { const R = 6371, r = Math.PI / 180, dl = (b.lat - a.lat) * r, dn = (b.lng - a.lng) * r;
    return 2 * R * Math.asin(Math.sqrt(Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dn / 2) ** 2)); })();
  console.log("   Firenze centre to the Fiesole stop (owner's Firenze stops):", gF.length === 2 ? km(gF[0], gF[1]).toFixed(2) + " km (merge at 4 km or less)" : "MERGED");
  ok(JSON.stringify(h.fie2) === JSON.stringify(["Firenze", "Fiesole"]), "4d the owner's Firenze stops plus one Fiesole stop: still two cities");
  ok(JSON.stringify([...h.par].sort()) === JSON.stringify(["Paris", "Paris (US)", "Roma", "Rome"]), "4e Paris FR and Paris TX apart ('Paris (US)'); Roma IT and Rome GA apart: " + h.par.join(", "));
  const p = await stored(P, "par");
  ok(p.stops.filter((s) => s.city === "Paris (US)").length === 2 && p.stops.filter((s) => s.city === "Paris").length === 3 && p.stops.find((s) => s.name === "Paris Junior College").cityWas === "Paris", "4f saved as 'Paris (US)' with cityWas 'Paris'; the French stops keep 'Paris'");
  await open(P, "par");
  ok((await P.evaluate(() => window.__writes)) === 0 && JSON.stringify(await heads(P)) === JSON.stringify(h.par), "4g reopening is stable: no new write, the same names ('Paris (US)' is not renamed again)");
  ok(JSON.stringify(h.old2) === JSON.stringify(["Paris", "Paris (2)"]), "4h old data with no country: two Parises 8,000 km apart are 'Paris' and 'Paris (2)': " + h.old2.join(", "));
  // Vatican: a different country code, 1.5 km from the Roma stops (observation, not a rule in the decision)
  const vat = Planner.sameCityGroups([stop("v1", "Colosseum", "Roma", 41.8902, 12.4922, 1, { country: "IT" }), stop("v2", "Saint Peter's Square", "Vatican City", 41.9022, 12.4568, 2, { country: "VA" })]);
  console.log("   observation: 'Vatican City' (country VA) next to Roma (IT) groups as:", vat.length === 1 ? "one city" : "two cities (" + vat.map((g) => g.city).join(", ") + ")");
  await ctx.close();
}

// =====================================================================================================
console.log("# 5. Start Milano, end Roma on the owner's trip");
// =====================================================================================================
const nameOf = (c) => heads0.find((h) => key(h).slice(0, 3) === key(c).slice(0, 3));          // the name this trip uses (Milan or Milano)
const MI = nameOf("Milano"), RO = nameOf("Roma"), VR = nameOf("Verona");
console.log("   this trip names them:", MI, RO, VR);
{
  const P = A;
  const planned1 = t1.days.map((d) => d.city);
  await open(P, ID);
  await P.click("#editTripBtn");
  const opts = await P.locator("#tripStartCity option").allTextContents();
  ok(opts.length === 10 && opts[0] === "Any" && JSON.stringify(opts.slice(1)) === JSON.stringify([...heads0].sort((a, b) => a.localeCompare(b))), "5a the sheet lists Any and the 9 cities once each, A to Z: " + opts.join(", "));
  await pick(P, MI, RO);
  ok((await P.textContent("#tripCitiesLive")) === `Your trip starts in ${MI} and ends in ${RO}.`, "5b live line: " + (await P.textContent("#tripCitiesLive")));
  await saveSheet(P);
  const t = await stored(P, ID);
  ok(t.startCity === MI && t.endCity === RO && JSON.stringify(t.days) === JSON.stringify(t1.days) && t.stops.length === 60, "5c Save writes both; the saved plan is untouched");
  const hh = await heads(P);
  ok(hh[0] === MI && hh.at(-1) === RO && hh.length === 9, "5d By city: Milano first, Roma last: " + hh.join(" > "));
  ok(/Your trip starts in .* and ends in .*/.test(await P.textContent("#msg")), "5e page status: " + (await P.textContent("#msg")));
  await goDay(P);
  const stale = await P.evaluate(() => Planner.orderStale(trip, stops));
  ok((await P.isVisible("#dayStaleNote")) === stale, `5f the 'days don't follow' notice shows exactly when the planner says the plan is stale (${stale}; the plan before ended in ${planned1.at(-1)})`);
  if (!stale) { await P.click("#editTripBtn"); await pick(P, MI, VR); await saveSheet(P); await P.click("#editTripBtn"); await pick(P, MI, RO); await saveSheet(P); }
  // Plan days again: setup with the new order
  if (await P.isVisible("#dayStaleNote")) await P.click("#dayStalePlan"); else await P.click("#replanBtn");
  await P.waitForSelector("#daySetup:not([hidden])");
  const rs = await rowsOf(P);
  ok(/Start$/.test(rs[0]) && /End$/.test(rs.at(-1)) && rs[0].startsWith(MI) && rs.at(-1).startsWith(RO) && rs.length === 7, "5g setup rows (7: Sedico + Belluno and Firenze + Pisa share rows): Milano Start first, Roma End last: " + rs.join(" | "));
  ok((await P.textContent("#daySetupEndsText")) === `Starts in ${MI}. Ends in ${RO}.`, "5h setup line: " + (await P.textContent("#daySetupEndsText")));
  ok((await P.locator(".cityTag").count()) === 2, "5i exactly two tags (Start, End)");
  await P.screenshot({ path: join(SHOTS, "17-setup-390.png") });
  await P.click("#planDaysBtn"); await P.waitForSelector("#dayView:not([hidden])");
  const t2 = await stored(P, ID);
  ok(t2.days.length === 14 && t2.days[0].city === MI && t2.days.at(-1).city === RO && t2.stops.every((s) => s.day) && await P.isHidden("#dayStaleNote"), "5j Plan my days: day 1 in Milano, day 14 in Roma, every stop planned: " + t2.days.map((d) => d.city.slice(0, 3)).join(">"));
  ok(new Set(t2.days.map((d) => d.city)).size === 7, "5k the 14 days cover all 7 rows (" + new Set(t2.days.map((d) => d.city)).size + ")");
  // change the start after planning: notice, nothing reshuffled, Not now, comes back, Plan days again
  await P.click("#editTripBtn"); await pick(P, VR, RO); await saveSheet(P);
  const t3 = await stored(P, ID);
  ok(t3.startCity === VR && JSON.stringify(t3.days) === JSON.stringify(t2.days) && JSON.stringify(t3.stops.map((s) => s.day)) === JSON.stringify(t2.stops.map((s) => s.day)), "5l change the start to Verona after planning: every day and every stop's day exactly as before");
  ok(await P.isVisible("#dayStaleNote") && (await P.textContent("#dayStaleNote p")).startsWith("Your days don't follow your starting and ending cities yet."), "5m the notice shows");
  await P.click("#dayStaleLater");
  ok(await P.isHidden("#dayStaleNote") && JSON.stringify((await stored(P, ID)).days) === JSON.stringify(t2.days), "5n Not now hides it and changes nothing");
  await P.reload(); await P.waitForSelector("#plannerView:not([hidden])"); await goDay(P);
  ok(await P.isVisible("#dayStaleNote"), "5o it is back when the trip is opened again");
  await P.click("#dayStalePlan"); await P.waitForSelector("#daySetup:not([hidden])");
  ok(JSON.stringify((await stored(P, ID)).days) === JSON.stringify(t2.days), "5p nothing saved before Plan my days");
  await P.click("#planDaysBtn"); await P.waitForSelector("#dayView:not([hidden])");
  const t4 = await stored(P, ID);
  ok(t4.days[0].city === VR && t4.days.at(-1).city === RO && await P.isHidden("#dayStaleNote"), "5q Plan my days: day 1 in Verona, last day in Roma, notice gone");
  // round trip
  await P.click("#editTripBtn"); await pick(P, MI, MI);
  ok((await P.textContent("#tripCitiesLive")) === `Round trip: your trip starts and ends in ${MI}.`, "5r round-trip sentence");
  await saveSheet(P);
  await P.click("#dayStalePlan"); await P.waitForSelector("#daySetup:not([hidden])");
  ok((await P.textContent("#daySetupEndsText")) === `Starts and ends in ${MI}.` && (await rowsOf(P)).filter((r) => /Start|End/.test(r)).length === 1, "5s round trip: 'Starts and ends in Milano', one tag");
  await P.click("#planDaysBtn"); await P.waitForSelector("#dayView:not([hidden])");
  const t5 = await stored(P, ID);
  const blocks = t5.days.map((d) => d.city).filter((c, i, a) => i === 0 || a[i - 1] !== c);
  ok(t5.days[0].city === MI && blocks.filter((c) => c === MI).length === 1 && t5.days.at(-1).city !== MI, "5t round trip plans Milano first, in one block, and not last: " + blocks.map((c) => c.slice(0, 4)).join(">"));
  // a fixed stop in the way
  const pairs = await P.evaluate(() => { const cs = Planner.cityOrder(trip, stops).map((g) => g.city); const out = [];
    const c = stops.find((s) => s.name === "Colosseum"); c.time = "10:00"; c.keepDay = true; save();
    for (const a of cs) for (const b of cs) { if (a === b) continue; const tr = { ...trip, startCity: a, endCity: b }; const pl = Planner.planDays(tr, stops, Planner.suggestDays(tr, stops));
      if (pl.orderConflicts.length) out.push([a, b, pl.orderConflicts[0].date]); } return out; });
  ok(pairs.length > 0, "5w there is a start and end pair that gives the Colosseum's fixed date to another city (" + pairs.length + " of 72)");
  let shown = null;                                                // the setup's own day counts decide what conflicts: try pairs until it names one
  for (const [a, b] of [...pairs].sort((x, y) => (y[0] === MI) - (x[0] === MI)).slice(0, 10)) {
    await P.click("#editTripBtn"); await pick(P, a, b); await saveSheet(P);
    await goDay(P); if (await P.isVisible("#dayStaleNote")) await P.click("#dayStalePlan"); else await P.click("#replanBtn");
    await P.waitForSelector("#daySetup:not([hidden])");
    const conf = (await P.locator("#daySetupConflict .notice").allTextContents()).map((x) => x.replace(/\s+/g, " ").trim());
    if (conf.length) { shown = { a, b, conf }; break; }
    await P.click("#planDaysBtn", { timeout: 3000 }).catch(() => {}); await P.waitForSelector("#dayView:not([hidden]), #daySetup:not([hidden])");
  }
  ok(!!shown && shown.conf.some((x) => x.includes("Colosseum is fixed on ") && x.includes("which no longer fits the order. Change the starting or ending city, or move the fixed time.")), `5x the fixed stop is named before planning (${shown?.a} > ${shown?.b}): ` + JSON.stringify(shown?.conf[0]));
  if (shown) {
    ok((await P.getAttribute("#daySetupConflict .notice", "role")) === "status", "5xa the conflict notice is role=status");
    const col0 = (await stored(P, ID)).stops.find((s) => s.name === "Colosseum");
    while (!(await P.isEnabled("#planDaysBtn"))) await P.locator(".stepBtn.plus:not(:disabled)").first().click();
    await P.click("#planDaysBtn"); await P.waitForSelector("#dayView:not([hidden])");
    const col1 = (await stored(P, ID)).stops.find((s) => s.name === "Colosseum");
    ok(col1.time === "10:00" && col1.keepDay === true && col1.day === col0.day, "5y Plan my days keeps the Colosseum on its date and time (" + col1.day + ")");
  }

  // Pisa shares Firenze's days (15 km rule). What does choosing it as the start do? (observation)
  await P.click("#editTripBtn"); await P.selectOption("#tripStartCity", "Pisa");
  const pisaLive = await P.textContent("#tripCitiesLive"); await saveSheet(P);
  await goCity(P); const pisaHeads = await heads(P);
  await P.click("#editTripBtn"); const pisaAgain = await P.inputValue("#tripStartCity"); await P.click("#tripCancel");
  await goDay(P); if (await P.isVisible("#dayStaleNote")) await P.click("#dayStalePlan"); else await P.click("#replanBtn");
  await P.waitForSelector("#daySetup:not([hidden])");
  const pisaSetup = await P.evaluate(() => [document.getElementById("daySetupEndsText")?.textContent, [...document.querySelectorAll(".cityDay .cityName")].map((e) => e.textContent.replace(/\s+/g, " ").trim())].join(" | "));
  console.log("   observation: setup says:", pisaSetup);
  console.log("   observation: start Pisa -> live line:", pisaLive, "| By city first:", pisaHeads[0], "| sheet reopens on:", pisaAgain, "| saved:", (await stored(P, ID)).startCity);
  ok(pisaLive.startsWith("Your trip starts in Pisa") && ["Pisa", "Firenze"].includes(pisaHeads[0]), "5ua Pisa as the start is accepted; By city puts " + pisaHeads[0] + " first (Pisa travels with Firenze)");
  // "(no places now)": remove the only Riomaggiore stop (Cinque Terre) while it is the start
  await P.click("#editTripBtn"); await P.selectOption("#tripStartCity", nameOf("Riomaggiore")); await saveSheet(P);
  await goCity(P);
  await P.locator('[data-del]').evaluateAll((l, id) => { const el = l.find((e) => e.dataset.del === id); el && el.click(); }, (await stored(P, ID)).stops.find((s) => s.name === "Cinque Terre").id);
  await P.waitForFunction(() => !stops.some((s) => s.name === "Cinque Terre"));
  await P.click("#editTripBtn");
  ok((await P.locator("#tripStartCity option:checked").textContent()) === "Riomaggiore (no places now)" && /Riomaggiore has no places now/.test(await P.textContent("#tripCitiesHint")), "5u a start city with no places now: 'Riomaggiore (no places now)' and the hint");
  await saveSheet(P);
  ok((await stored(P, ID)).startCity === "Riomaggiore" && (await stored(P, ID)).stops.length === 59, "5v Save keeps it; 59 stops left");
  await goDay(P);
  await P.click("#editTripBtn"); await P.selectOption("#tripStartCity", MI); await P.selectOption("#tripEndCity", RO); await saveSheet(P);
  // Any clears
  await P.click("#editTripBtn"); await pick(P, "", "");
  ok((await P.textContent("#tripCitiesLive")) === "The app picks the order of your cities.", "5z both Any: the live line says the app picks");
  const planBefore = JSON.stringify((await stored(P, ID)).days);
  await saveSheet(P);
  const tz = await stored(P, ID);
  ok(!("startCity" in tz) && !("endCity" in tz) && JSON.stringify(tz.days) === planBefore && await P.isHidden("#dayStaleNote"), "5za Any clears both fields; the plan stays; no notice");
  ok(new Set((await heads(P)).map(key)).size === (await heads(P)).length, "5zb By city after clearing: still one group per city");
}
const FINAL = await A.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.startsWith("italy-itinerary-trip:"))));

// =====================================================================================================
console.log("# 6. Spanish");
// =====================================================================================================
{
  const planned = { ...JSON.parse(FINAL[T(ID)]) };
  const seed = { [T(ID)]: { ...planned, startCity: MI, endCity: RO } };
  const ctx = await ctxFor({ seed, lang: "es" });
  const P = watch(await ctx.newPage());
  await open(P, ID);
  const hes = await heads(P);
ok(new Set(hes.map(key)).size === hes.length && hes.length === 8, "6a one group per city in Spanish too (8: Cinque Terre was removed in section 5): " + hes.join(", "));
  await P.click("#editTripBtn"); await P.selectOption("#tripEndCity", ""); await P.selectOption("#tripEndCity", RO);   // the live line speaks after a change
  ok((await P.textContent('label[for="tripStartCity"]')) === "Ciudad de inicio" && (await P.locator("#tripStartCity option").first().textContent()) === "Cualquiera" && (await P.textContent("#tripCitiesLive")) === `Tu viaje empieza en ${MI} y termina en ${RO}.`, "6b Spanish labels and live line: " + (await P.textContent('label[for="tripStartCity"]')) + " | " + (await P.textContent("#tripCitiesLive")));
  await P.selectOption("#tripEndCity", MI);
  ok((await P.textContent("#tripCitiesLive")) === `Viaje de ida y vuelta: empieza y termina en ${MI}.`, "6c Spanish round trip");
  await P.selectOption("#tripEndCity", RO);
  await saveSheet(P); await goDay(P);
  await P.evaluate(() => { trip.startCity = "Verona"; save(); render(); });
  const noteEs = await P.isVisible("#dayStaleNote") ? await P.textContent("#dayStaleNote p") : "";
  ok(noteEs.startsWith("Tus días aún no siguen tus ciudades de inicio y de fin.") || (await P.evaluate(() => !Planner.orderStale(trip, stops))), "6d Spanish stale notice (when stale): " + noteEs.slice(0, 60));
  await P.click("#editTripBtn");
  const gone = await P.evaluate(() => { const o = document.createElement("option"); return typeof t === "function" ? t("tripCityNoPlaces", { city: "Pisa" }) : ""; });
  ok(gone === "Pisa (sin lugares por ahora)", "6e Spanish '(no places now)': " + gone);
  await P.click("#tripCancel");
  await ctx.close();
}

// =====================================================================================================
console.log("# 7. Sizes, light and dark, long names");
// =====================================================================================================
{
  const planned = JSON.parse(FINAL[T(ID)]);
  const long = "Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogoch";
  const LONG = rec("lng", [stop("l1", "Station", long, 53.2208, -4.2025, 1, { country: "GB" }), stop("l2", "Bridge", long, 53.2225, -4.2019, 2, { country: "GB" }), stop("l3", "Duomo", "Milano", 45.4642, 9.19, 3, { country: "IT" }), stop("l4", "Colosseum", "Roma", 41.8902, 12.4922, 4, { country: "IT" })],
    { ...DATES, name: "A very long trip name that keeps going and going to see how the heading wraps on a small screen", startCity: long, endCity: "Roma" });
  for (const [w, h] of [[320, 640], [390, 844], [1200, 800]]) {
    for (const scheme of ["light", "dark"]) {
      const ctx = await ctxFor({ seed: { [T(ID)]: { ...planned, startCity: MI, endCity: RO }, [T("lng")]: LONG }, size: { width: w, height: h }, scheme });
      const P = watch(await ctx.newPage());
      await open(P, ID);
      const tag = `${w}px ${scheme}`;
      ok((await sideways(P)) <= 1, `7a ${tag}: By city, no sideways scroll`);
      await P.screenshot({ path: join(SHOTS, `17-bycity-${w}-${scheme}.png`) });
      await P.click("#editTripBtn");
      const sh = await P.evaluate(() => { const s = document.getElementById("tripDialog"); const q = (i) => document.getElementById(i);
        return { over: s.scrollWidth > s.clientWidth + 1, h: [q("tripStartCity").offsetHeight, q("tripEndCity").offsetHeight], w: [q("tripStartCity").offsetWidth, q("tripEndCity").offsetWidth] }; });
      ok(!sh.over && (await sideways(P)) <= 1 && sh.h.every((x) => x >= 44) && sh.w[0] === sh.w[1], `7b ${tag}: sheet fits, selects at least 44px tall and equal width (${sh.w[0]}x${sh.h[0]})`);
      await P.screenshot({ path: join(SHOTS, `17-sheet-${w}-${scheme}.png`) });
      await P.click("#tripCancel");
      await goDay(P);
      await P.evaluate(() => { trip.startCity = "Verona"; save(); render(); });         // makes the plan stale: notice shows
      const st = await P.evaluate(() => ({ btns: [...document.querySelectorAll("#dayStaleNote button")].map((b) => b.getBoundingClientRect().height), vis: !document.getElementById("dayStaleNote").hidden }));
      ok(st.vis && st.btns.length === 2 && st.btns.every((x) => x >= 44) && (await sideways(P)) <= 1, `7c ${tag}: stale notice, both buttons at least 44px, no sideways scroll`);
      await P.screenshot({ path: join(SHOTS, `17-stale-${w}-${scheme}.png`) });
      await P.click("#dayStalePlan"); await P.waitForSelector("#daySetup:not([hidden])");
      const su = await P.evaluate(() => ({ btn: document.getElementById("daySetupEndsBtn").getBoundingClientRect().height, tags: [...document.querySelectorAll(".cityTag")].map((t) => { const r = t.getBoundingClientRect(); return r.right <= innerWidth + .5 && r.left >= 0; }) }));
      ok((await sideways(P)) <= 1 && su.btn >= 44 && su.tags.length === 2 && su.tags.every(Boolean), `7d ${tag}: setup, Change at least 44px, both tags on screen, no sideways scroll`);
      await P.screenshot({ path: join(SHOTS, `17-setup-${w}-${scheme}.png`), fullPage: true });
      if (w === 320 || scheme === "dark") {
        await open(P, "lng");
        const hs = await heads(P);
        const side = await sideways(P);
        ok(hs.includes(long), `7e ${tag}: a 58-letter city name and a long trip name show in full in By city`);
        if (side > 1) console.log(`   KNOWN, same at HEAD before these changes: ${tag}, By city scrolls sideways ${side}px with an unbroken 58-letter city name (.cityName has no wrap)`);
        await P.click("#editTripBtn"); await P.selectOption("#tripEndCity", ""); await P.selectOption("#tripEndCity", "Roma");
        const lo = await P.evaluate(() => ({ over: document.getElementById("tripDialog").scrollWidth > document.getElementById("tripDialog").clientWidth + 1, live: document.getElementById("tripCitiesLive").textContent }));
        ok(!lo.over && lo.live.includes(long), `7f ${tag}: the sheet with a long start city: the sheet itself does not scroll sideways and the live line names it`);
        await P.click("#tripCancel"); await goDay(P);
        await P.waitForSelector("#daySetup:not([hidden]), #dayView:not([hidden])");
        ok((await sideways(P)) <= 1, `7g ${tag}: the long names in the day setup or day view, no sideways scroll`);
        await P.screenshot({ path: join(SHOTS, `17-long-${w}-${scheme}.png`) });
      }
      await ctx.close();
    }
  }
}

// =====================================================================================================
console.log("# 8. Keyboard and focus in the sheet");
// =====================================================================================================
{
  const planned = JSON.parse(FINAL[T(ID)]);
  const ctx = await ctxFor({ seed: { [T(ID)]: { ...planned, startCity: MI, endCity: RO } } });
  const P = watch(await ctx.newPage());
  await open(P, ID);
  await P.focus("#editTripBtn"); await P.keyboard.press("Enter");
  await P.waitForSelector("#tripDialog[open]");
  const first = await focusId(P);
  ok(first !== "editTripBtn" && (await P.evaluate(() => document.getElementById("tripDialog").contains(document.activeElement))), "8a Enter on Edit trip opens the sheet and focus moves into it: " + first);
  const seen = new Set(), leaked = [];
  for (let i = 0; i < 14; i++) { await P.keyboard.press("Tab"); seen.add(await focusId(P)); if (!(await P.evaluate(() => document.getElementById("tripDialog").contains(document.activeElement)))) leaked.push(i + 1); }
ok(leaked.length === 0, "8b Tab never leaves the sheet (14 presses)" + (leaked.length ? ", left at press " + leaked.join() : ""));
  ok(seen.has("tripStartCity") && seen.has("tripEndCity") && seen.has("tripSubmit") && seen.has("tripCancel"), "8c Tab reaches both selects, Cancel and Save, and wraps: " + [...seen].join(","));
  await P.focus("#tripStartCity");
  await P.keyboard.type(VR.slice(0, 3));                                                        // a native select: typing picks
  ok((await P.inputValue("#tripStartCity")) === VR && (await P.textContent("#tripCitiesLive")).startsWith(`Your trip starts in ${VR}`), "8d typing on the select picks it and the live line follows");
  await P.keyboard.press("Shift+Tab"); await P.keyboard.press("Tab");
  ok((await focusId(P)) === "tripStartCity", "8e Shift+Tab and Tab move one control each");
  const ring = await P.evaluate(() => { const out = []; for (const i of ["tripStartCity", "tripEndCity", "tripSubmit", "tripCancel"]) { document.getElementById(i).focus(); const c = getComputedStyle(document.getElementById(i)); out.push(c.outlineStyle !== "none" && parseFloat(c.outlineWidth) >= 2 || c.boxShadow !== "none"); } return out; });
  ok(ring.every(Boolean), "8f a visible focus ring on both selects, Save and Cancel");
  await P.keyboard.press("Escape");
  await P.waitForSelector("#tripDialog", { state: "hidden" });
  ok((await focusId(P)) === "editTripBtn" && (await stored(P, ID)).startCity === MI, "8g Esc closes, focus returns to Edit trip, nothing was saved");
  await goDay(P);
  await P.evaluate(() => { trip.startCity = "Verona"; save(); render(); });
  await P.focus("#dayStaleLater");
  await P.keyboard.press("Enter");
  ok(await P.isHidden("#dayStaleNote") && (await P.evaluate(() => document.activeElement !== document.body)), "8h Not now by keyboard: hides the notice and focus is not lost to the page body: " + (await focusId(P)));
  await P.click("#editTripBtn");
  await P.focus("#tripNameInput"); await P.selectOption("#tripEndCity", "Roma").catch(() => {});
  await P.press("#tripNameInput", "Enter");
  await P.waitForSelector("#tripDialog", { state: "hidden" });
  ok((await focusId(P)) === "editTripBtn", "8i Enter in the name field saves and closes; focus back on Edit trip");
  await ctx.close();
}

await A.screenshot({ path: join(SHOTS, "17-owner-trip-390.png") }).catch(() => {});
ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.join("; ") : ""));
ok(consoleErrs.length === 0, "no console errors" + (consoleErrs.length ? ": " + consoleErrs.slice(0, 3).join("; ") : ""));
console.log("screenshots in", SHOTS);
await browser.close(); server.close();
done();
