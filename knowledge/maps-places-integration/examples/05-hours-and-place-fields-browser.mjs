// Browser test with a stand-in Google (no real key, no network): new stops carry placeId/source/located/country/area,
// and Hours.fetchFor() keeps its rules: field mask, 60-per-trip cap, progress, partial failure, offline, nothing saved.
// Also: Photon and Nominatim stops carry source "osm" and their opening_hours text. Cost lines are printed for the report.
import { serve, playwright, newTrip, ok, done } from "../../_tools/app.mjs";

const fakeGoogle = `
window.__calls = [];
const loc = (lat, lng) => ({ lat: () => lat, lng: () => lng });
const comps = (city, area, cc) => [
  { types: ["locality", "political"], longText: city, long_name: city },
  { types: ["sublocality_level_1", "sublocality"], longText: area, long_name: area },
  { types: ["country", "political"], longText: "Italy", long_name: "Italy", shortText: cc, short_name: cc }];
const DB = {
  ChIJTREVI000001: { formattedAddress: "Piazza di Trevi, Roma", location: loc(41.9009, 12.4833), addressComponents: comps("Roma", "Trevi", "IT") },
  ChIJPANTHEON001: { formattedAddress: "Piazza della Rotonda, Roma", location: loc(41.8986, 12.4769), addressComponents: comps("Roma", "Pantheon", "IT") },
};
const HOURS = { periods: [{ open: { day: 1, hour: 9, minute: 0 }, close: { day: 1, hour: 17, minute: 30 }, extra: "dropped" }], weekdayDescriptions: ["Monday: 9:00 AM - 5:30 PM"] };
class Place {
  constructor(o) { this.id = o && o.id; }
  async fetchFields({ fields }) {
    __calls.push({ kind: "fetchFields", id: this.id, fields });
    if (/FAIL/.test(this.id)) throw new Error("boom");
    if (/GONE/.test(this.id)) { this.regularOpeningHours = null; return { place: this }; }
    Object.assign(this, DB[this.id] || { location: loc(10.5, 20.5) });
    if (fields.includes("regularOpeningHours")) this.regularOpeningHours = HOURS;
    return { place: this };
  }
  static async searchByText(req) {
    __calls.push({ kind: "searchByText", fields: req.fields, q: req.textQuery });
    const id = /pantheon/i.test(req.textQuery) ? "ChIJPANTHEON001" : /colosseo/i.test(req.textQuery) ? "ChIJCOLOSSEO001" : null;
    if (!id) return { places: [] };
    const base = DB[id] || { formattedAddress: "Colosseo, Roma", location: loc(41.8902, 12.4922), addressComponents: comps("Roma", "Celio", "IT") };
    return { places: [{ id, displayName: "x", ...base, regularOpeningHours: HOURS }] };
  }
}
class Token {}
const AutocompleteSuggestion = { fetchAutocompleteSuggestions: async ({ input }) => ({ suggestions: /trevi/i.test(input) ? [{ placePrediction: {
  mainText: { text: "Fontana di Trevi" }, secondaryText: { text: "Roma, Italy" }, text: { text: "Fontana di Trevi, Roma" }, toPlace: () => new Place({ id: "ChIJTREVI000001" }) } }] : [] }) };
class Bounds { extend() {} getCenter() { return {}; } }
window.google = { maps: {
  Map: class { constructor(el, o) { this.z = o.zoom; } setCenter() {} setZoom(z) { this.z = z; } getZoom() { return this.z; } fitBounds() {} panTo() {} getCenter() { return { lat: () => 41.9, lng: () => 12.5 }; } },
  Marker: class { constructor(o) { this.o = o; } addListener() {} setMap() {} getPosition() { return this.o.position; } },
  Polyline: class { setMap() {} }, InfoWindow: class { setContent() {} open() {} }, LatLngBounds: Bounds, SymbolPath: { CIRCLE: 0 },
  importLibrary: async () => ({ Place, AutocompleteSuggestion, AutocompleteSessionToken: Token }),
  Geocoder: class { geocode(req, cb) {
    __calls.push({ kind: "geocode" });
    if (!/colosseo/i.test(req.address)) return cb([], "ZERO_RESULTS");
    cb([{ types: ["point_of_interest"], place_id: "ChIJCOLOSSEO001", formatted_address: "Piazza del Colosseo, Roma",
      address_components: comps("Roma", "Celio", "IT"), geometry: { location: loc(41.8902, 12.4922) } }], "OK"); } },
} };
setTimeout(() => initMap(), 0);`;

const stopsOf = (page) => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("italy-itinerary-trip:"))
  .flatMap((k) => JSON.parse(localStorage.getItem(k)).stops));
const storageDump = (page) => page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()));
const { server, url } = await serve();
const browser = await playwright().chromium.launch();
const errors = [];

// ============ With a (stand-in) Google key ============
{
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem("italy-itinerary-gmaps-key", "TEST-KEY"));
  await page.route("**maps.googleapis.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: fakeGoogle }));
  await page.route("**photon.komoot.io/**", (r) => r.abort());
  await page.route("**nominatim**", (r) => r.abort());
  await page.goto(url + "/");
  await newTrip(page);
  await page.waitForFunction(() => window.__calls && document.querySelector("#mapNote").hidden);

  // 1. pick a suggestion
  await page.fill("#name", "trevi");
  await page.waitForSelector("#suggest li");
  await page.click("#suggest li");
  await page.waitForFunction(() => document.querySelector("#address").value.includes("Piazza di Trevi"));
  await page.click("#addBtn");
  await page.waitForFunction(() => document.querySelector("#msg").textContent.includes("Fontana di Trevi"));
  let stop = (await stopsOf(page)).find((s) => s.name === "Fontana di Trevi");
  ok(stop?.placeId === "ChIJTREVI000001" && stop.source === "google" && Number.isFinite(stop.located) && Date.now() - stop.located < 60000,
    "picked suggestion saves placeId, source google, located now");
  ok(stop.country === "IT" && stop.area === "Trevi" && stop.city === "Roma", "country code and neighborhood saved (area from sublocality_level_1)");
  const fc = await page.evaluate(() => __calls.filter((c) => c.kind === "fetchFields"));
  ok(fc.length === 1 && fc[0].fields.includes("id") && !fc[0].fields.includes("regularOpeningHours"), "choose(): one fetchFields, includes id, no hours field (cost unchanged: 1 Pro call)");
  ok(!(await page.evaluate(() => __calls.some((c) => c.kind === "geocode" || c.kind === "searchByText"))), "picked suggestion: no second lookup");

  // 2. typed address (Geocoder)
  await page.fill("#name", "Colosseo"); await page.press("#name", "Escape");
  await page.fill("#address", "colosseo"); await page.click("#addBtn");
  await page.waitForFunction(() => document.querySelector("#msg").textContent.includes("Colosseo"));
  stop = (await stopsOf(page)).find((s) => s.name === "Colosseo");
  ok(stop?.placeId === "ChIJCOLOSSEO001" && stop.source === "google" && stop.area === "Celio" && stop.country === "IT" && Number.isFinite(stop.located),
    "typed address (Geocoder) saves place_id, source, located, country, area");

  // 3. list import (Text Search)
  await page.click("#importBox summary");
  await page.fill("#importText", "Pantheon\n4.7(100)\nTemple\nNote\n");
  await page.click("#importBtn");
  await page.waitForFunction(() => /1/.test(document.querySelector("#importMsg").textContent) && !document.querySelector("#importBtn").disabled);
  stop = (await stopsOf(page)).find((s) => s.name === "Pantheon");
  ok(stop?.placeId === "ChIJPANTHEON001" && stop.source === "google" && Number.isFinite(stop.located) && stop.area === "Pantheon", "list import saves placeId, source, located, area");
  const sb = await page.evaluate(() => __calls.filter((c) => c.kind === "searchByText"));
  ok(sb.length === 1 && sb[0].fields.includes("id") && !sb[0].fields.includes("regularOpeningHours"), "list import: one Text Search per place, id added, no hours field");

  // 4. Hours.fetchFor
  if (await page.evaluate(() => typeof Hours === "undefined")) await page.addScriptTag({ url: url + "/hours.js" }); // index.html loads it now
  const before = await storageDump(page);
  await page.evaluate(() => { __calls.length = 0; });
  const res = await page.evaluate(async () => {
    Hours.reset();
    const stops = Array.from({ length: 65 }, (_, i) => ({ id: "s" + i, name: "n" + i, lat: 41.9, lng: 12.5, source: "google", placeId: (i === 3 ? "ChIJFAIL000000" + i : i === 4 ? "ChIJGONE000000" + i : "ChIJplace0000" + i) }));
    const progress = [];
    const r = await Hours.fetchFor(stops, { tripId: "tripA", onProgress: (p) => progress.push(p.done + "/" + p.total) });
    const again = await Hours.fetchFor(stops, { tripId: "tripA" });
    const other = await Hours.fetchFor(stops.slice(0, 2), { tripId: "tripB" });
    const e = r.hours.get("s0");
    return { n: r.hours.size, failed: r.failed, skipped: r.skipped, progress, e, calls: __calls.filter((c) => c.kind === "fetchFields"),
      againHours: again.hours.size, againCalls: __calls.filter((c) => c.kind === "fetchFields").length, againSkipped: again.skipped.length, otherHours: other.hours.size, reason: r.reason };
  });
  ok(res.calls.length >= 60 && res.againCalls === 60, "cap: 65 stops -> exactly 60 Google lookups, and a second plan makes none (" + res.againCalls + ")");
  ok(res.skipped.length === 5 && res.reason === "cap", "the 5 over the cap are reported as skipped");
  ok(res.calls.every((c) => c.fields.length === 1 && c.fields[0] === "regularOpeningHours"), "field mask is only regularOpeningHours");
  ok(res.failed.join() === "s3" && !res.hours?.s3, "a failing lookup is reported in failed, the others still work");
  ok(res.n === 58, "58 stops got hours (60 looked up, 1 failed, 1 place without hours)");
  ok(res.progress[0] === "0/60" && res.progress.at(-1) === "60/60" && res.progress.length === 61, "progress reports 0/60 up to 60/60");
  ok(res.e && res.e.periods.length === 1 && res.e.periods[0].open.day === 1 && res.e.periods[0].close.minute === 30 && !("extra" in res.e.periods[0]) &&
    res.e.weekdayDescriptions[0].startsWith("Monday") && Number.isFinite(res.e.fetched), "entry has plain periods, weekdayDescriptions and fetched");
  ok(res.againHours === 58 && res.againSkipped === 6, "second plan reuses this session's answers (free, also \"no hours\"); only the failed stop and the 5 over the cap are left, and the cap holds");
  ok(res.otherHours === 2, "another trip has its own budget of 60");
  ok((await storageDump(page)) === before, "nothing was written to localStorage by fetchFor");
  ok(!(await page.evaluate(() => JSON.stringify(Object.entries(localStorage)).includes("regularOpeningHours"))) && !(await page.evaluate(() => document.cookie)), "no hours in localStorage or cookies");

  // 5. old stop with no place ID: one Text Search by name and address, place ID handed back for saving
  const old = await page.evaluate(async () => {
    Hours.reset(); __calls.length = 0;
    const r = await Hours.fetchFor([
      { id: "o1", name: "Pantheon", formatted: "Piazza della Rotonda, Roma", lat: 41.8986, lng: 12.4769 },
      { id: "o2", name: "Pantheon", formatted: "Somewhere far", lat: 48.0, lng: 2.0 },
      { id: "o3", name: "Nothing", formatted: "", lat: 41.9, lng: 12.5 }], { tripId: "old" });
    return { ids: [...r.placeIds], hours: [...r.hours.keys()], calls: __calls.map((c) => c.kind), failed: r.failed };
  });
  ok(old.calls.join() === "searchByText,searchByText,searchByText" && old.hours.join() === "o1" && old.ids.join() === "o1,ChIJPANTHEON001" && !old.failed.length,
    "old stop: one Text Search each; a match 500 m+ from the saved point is ignored; no match means Hours unknown, not failed");

  // 6. offline
  await ctx.setOffline(true);
  const off = await page.evaluate(async () => { Hours.reset(); __calls.length = 0;
    const r = await Hours.fetchFor([{ id: "x1", name: "a", lat: 1, lng: 1, source: "google", placeId: "ChIJplace0000x1" }], { tripId: "off" });
    return { offline: r.offline, failed: r.failed, calls: __calls.length }; });
  await ctx.setOffline(false);
  ok(off.offline && off.failed.join() === "x1" && off.calls === 0, "offline: reported as offline, no Google call made");

  // 7. abort
  const ab = await page.evaluate(async () => { Hours.reset(); __calls.length = 0;
    const c = new AbortController(); c.abort();
    const r = await Hours.fetchFor([{ id: "z1", name: "a", lat: 1, lng: 1, source: "google", placeId: "ChIJplace0000z1" }], { tripId: "ab", signal: c.signal });
    return { aborted: r.aborted, calls: __calls.length }; });
  ok(ab.aborted && ab.calls === 0, "an aborted run makes no more calls");

  // 8. refreshStale
  const rs = await page.evaluate(async () => { Hours.reset(); __calls.length = 0;
    const day = 864e5, now = Date.now();
    const r = await Hours.refreshStale([
      { id: "a", name: "old google", lat: 1, lng: 2, source: "google", placeId: "ChIJTREVI000001", located: now - 31 * day },
      { id: "b", name: "fresh google", lat: 1, lng: 2, source: "google", placeId: "ChIJTREVI000001", located: now - 2 * day },
      { id: "c", name: "old osm", lat: 1, lng: 2, source: "osm", located: now - 90 * day },
      { id: "d", name: "old, no located, added long ago", lat: 1, lng: 2, source: "google", placeId: "ChIJPANTHEON001", added: now - 60 * day },
      { id: "e", name: "old failing", lat: 1, lng: 2, source: "google", placeId: "ChIJFAIL0000000", located: now - 40 * day },
      { id: "f", name: "old, no place id", lat: 1, lng: 2, source: "google", located: now - 40 * day }], { tripId: "r" });
    return { updated: r.updated.map((s) => [s.id, s.lat, s.lng, now - s.located < 60000, s.name]), failed: r.failed, calls: __calls.map((c) => [c.kind, c.fields.join()]) };
  });
  ok(rs.updated.map((u) => u[0]).join() === "a,d" && rs.failed.join() === "e", "refreshStale: only Google stops older than 25 days with a place ID; failures reported, nothing deleted");
  ok(rs.updated[0][1] === 41.9009 && rs.updated[0][2] === 12.4833 && rs.updated[0][3] && rs.updated[0][4] === "old google", "refreshed stop gets the new coordinates and a new located; its name is kept");
  ok(rs.calls.length === 3 && rs.calls.every((c) => c[0] === "fetchFields" && c[1] === "location,formattedAddress,addressComponents"), "refresh: one call per stale stop, field mask is location and the address (the first lookup's fields, no hours)");
  await ctx.close();
}

// ============ No key: free searches ============
{
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  let nominatimUrl = "";
  await page.route("**maps.googleapis.com/**", (r) => r.abort());
  await page.route("**photon.komoot.io/**", (r) => r.fulfill({ json: { features: [
    { geometry: { coordinates: [12.4769, 41.8986] }, properties: { countrycode: "IT", country: "Italia", name: "Pantheon", city: "Roma", district: "Municipio I", type: "house", extra: { opening_hours: "Mo-Sa 09:00-19:00; Su off" } } },
    { geometry: { coordinates: [12.49, 41.89] }, properties: { countrycode: "IT", country: "Italia", name: "Colosseo", city: "Roma", type: "house" } }] } }));
  await page.route("**nominatim**", (r) => { nominatimUrl = r.request().url(); r.fulfill({ json: [{ display_name: "Torre, Pisa", lat: "43.72", lon: "10.39",
    address: { city: "Pisa", suburb: "Duomo", country_code: "it" }, extratags: { opening_hours: "Tu-Su 10:00-18:00" } }] }); });
  await page.goto(url + "/");
  await newTrip(page, "Free");
  await page.fill("#name", "panth");
  await page.waitForSelector("#suggest li");
  await page.click("#suggest li");
  await page.waitForFunction(() => document.querySelector("#address").value.includes("Pantheon"));
  await page.click("#addBtn");
  await page.waitForFunction(() => document.querySelector("#msg").textContent.includes("Pantheon"));
  let stop = (await stopsOf(page)).find((s) => s.name === "Pantheon");
  ok(stop?.source === "osm" && !stop.placeId && stop.country === "IT" && stop.area === "Municipio I" && stop.osmHours === "Mo-Sa 09:00-19:00; Su off" && Number.isFinite(stop.located),
    "Photon stop: source osm, no placeId, country, area (district) and osmHours saved");
  await page.fill("#name", "Torre"); await page.press("#name", "Escape");
  await page.fill("#address", "Torre di Pisa"); await page.click("#addBtn");
  await page.waitForFunction(() => document.querySelector("#msg").textContent.includes("Torre"));
  stop = (await stopsOf(page)).find((s) => s.name === "Torre");
  ok(new URL(nominatimUrl).searchParams.get("extratags") === "1", "Nominatim request asks for extratags=1 (same single request)");
  ok(stop?.source === "osm" && stop.country === "IT" && stop.area === "Duomo" && stop.osmHours === "Tu-Su 10:00-18:00", "Nominatim stop: source osm, country, area (suburb), osmHours saved");
  if (await page.evaluate(() => typeof Hours === "undefined")) await page.addScriptTag({ url: url + "/hours.js" }); // index.html loads it now
  const h = await page.evaluate(async () => { const r = await Hours.fetchFor(JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith("italy-itinerary-trip:")))).stops, { tripId: "free" });
    return { n: r.hours.size, src: [...r.hours.values()].map((e) => e.source).join(), reason: r.reason, failed: r.failed.length, skipped: r.skipped.length }; });
  ok(h.n === 2 && h.src === "osm,osm" && !h.failed && !h.skipped, "no key: fetchFor gives OSM hours for stops that have them, with no Google call");
  await page.close();
}

ok(errors.length === 0, "no page errors " + errors.join("; "));
await browser.close(); server.close(); done();
