// Regression: on a NEW trip, the first place added makes the interests card and the ideas block appear under its city at once
// (no reload), by search (free Photon path) and by pasted list import, on 390 px and 1280 px, also right after an older trip that
// already showed ideas. The REAL ideas.js runs; Wikidata and Wikipedia are stubbed with page.route (nothing leaves the machine).
import { readFileSync } from "node:fs";
import { serve, playwright, newTrip, ok, done, ROOT } from "../../_tools/app.mjs";
const SPARQL = JSON.parse(readFileSync(new URL("./fixtures/roma-sparql.json", import.meta.url), "utf8"));
const WIKI = JSON.parse(readFileSync(new URL("./fixtures/roma-wiki.json", import.meta.url), "utf8"));
const { server, url } = await serve({ overrides: { "/ideas.js": ROOT + "ideas.js" } });
const browser = await playwright().chromium.launch();
const LIST = "Trevi Fountain\n4.7(532,245)\nFountain\n\n\nPantheon\n4.8(100,000)\nTemple\n";
const stop = (id, name, i) => ({ id, name, note: "", address: name, formatted: name + ", Roma", city: "Roma", lat: 41.9 + i / 1000, lng: 12.48, added: i, source: "osm" });

async function open(w, h) {
  const page = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**photon.komoot.io/**", (r) => r.fulfill({ json: { features: [{ properties: { countrycode: "IT", name: "Trevi Fountain", city: "Roma", type: "house" }, geometry: { coordinates: [12.4833, 41.9009] } }] } }));
  await page.route("**nominatim**", (r) => r.fulfill({ json: [{ display_name: "Trevi Fountain, Roma", lat: 41.9009, lon: 12.4833, address: { city: "Roma" } }] }));
  await page.route("**query.wikidata.org/**", (r) => r.fulfill({ json: SPARQL }));
  await page.route("**en.wikipedia.org/**", (r) => { const want = (new URL(r.request().url()).searchParams.get("titles") || "").split("|");
    r.fulfill({ json: { batchcomplete: true, query: { normalized: [], pages: WIKI.query.pages.filter((p) => want.includes(p.title)) } } }); });
  await page.route("**commons.wikimedia.org/**", (r) => r.fulfill({ json: { query: { pages: [] } } }));
  return { page, errors };
}
const fakeGoogle = `
class Bounds { extend(){} getCenter(){ return {}; } }
window.google = { maps: {
  Map: class { constructor(el, o){ this.z = o.zoom; } setCenter(){} setZoom(z){ this.z = z; } getZoom(){ return this.z; } fitBounds(){} panTo(){} },
  Marker: class { constructor(o){ this.o = o; } addListener(){} setMap(){} getPosition(){ return this.o.position; } },
  Polyline: class { constructor(){} setMap(){} }, InfoWindow: class { setContent(){} open(){} }, LatLngBounds: Bounds, SymbolPath: { CIRCLE: 0 },
  importLibrary: async () => { throw new Error("Places off in this test"); },
  Geocoder: class { geocode(req, cb) { cb([{ types: ["point_of_interest"], formatted_address: "Trevi Fountain, Roma", address_components: [{ types: ["locality"], long_name: "Roma" }],
    geometry: { location: { lat: () => 41.9009, lng: () => 12.4833 } } }], "OK"); } },
} };
setTimeout(() => initMap(), 0);`;
const seen = (page) => page.waitForSelector("#groups .ideasBlock .ideaList li, #groups .ideasBlock .ideasMsg", { timeout: 8000 }).then(() => true, () => false);

for (const [w, h] of [[390, 800], [1280, 800]]) {
  for (const how of ["search", "import", "after-old-trip", "google-key"]) {
    const { page, errors } = await open(w, h);
    const tag = `${w}px ${how}`;
    if (how === "after-old-trip") {   // an older trip that already shows ideas, then a new one
      await page.addInitScript(({ s }) => { if (!localStorage.getItem("seeded")) { localStorage.setItem("seeded", "1");
        localStorage.setItem("italy-itinerary-trip:old1", JSON.stringify({ v: 1, id: "old1", name: "Old", created: 1, updated: 1, stops: s })); } }, { s: [stop("a", "Trevi", 1), stop("b", "Pantheon", 2)] });
    }
    if (how === "google-key") {      // with a (fake) key: Google Geocoder finds the place, the map is drawn
      await page.addInitScript(() => localStorage.setItem("italy-itinerary-gmaps-key", "TEST-KEY"));
      await page.route("**maps.googleapis.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: fakeGoogle }));
    }
    await page.goto(url + "/");
    if (how === "after-old-trip") {
      await page.click(".tripLink");
      ok(await seen(page), tag + ": old trip shows ideas");
      await page.goBack();
    }
    await newTrip(page);
    ok((await page.$$("#groups .ideasBlock, #groups .intCard")).length === 0, tag + ": new empty trip shows no ideas");
    if (how === "import") {
      await page.click("#importBox summary"); await page.fill("#importText", LIST); await page.click("#importBtn");
      await page.waitForFunction(() => /^Added/.test(document.querySelector("#importMsg").textContent), null, { timeout: 30000 });
    } else {
      await page.fill("#name", "Trevi Fountain"); await page.press("#name", "Escape"); await page.fill("#address", "Trevi Fountain, Roma"); await page.click("#addBtn");
      await page.waitForFunction(() => document.querySelector("#msg").textContent.includes("Added"), null, { timeout: 15000 });
    }
    ok(await page.locator("#groups .intCard").count() === 1, tag + ": interests card shown after the first place, no reload");
    ok(await seen(page), tag + ": ideas block drawn under the city");
    ok(await page.locator("#groups .ideasBlock .ideaList li:not(.ideaSkel)").count() > 0, tag + ": idea cards listed (not stuck on loading)");
    ok(errors.length === 0, tag + ": no page errors " + errors.join("; "));
    await page.context().close();
  }
}

// Dense city (Paris, one stop: the Eiffel Tower): Wikidata times out / errors / answers empty, only the Wikipedia geosearch works.
// Before the fix this ended on "Nothing to suggest in Paris right now" (an empty answer taken as "nothing here" and cached).
const days = (n) => Object.fromEntries(Array.from({ length: 60 }, (_, i) => ["2026-10-" + i, n]));
const pg = (title, desc, lat, lon, d, q) => ({ title, coordinates: [{ lat, lon }], pageprops: { wikibase_item: q, "wikibase-shortdesc": desc }, pageviews: days(d) });
const PARIS = [pg("Eiffel Tower", "Wrought-iron lattice tower in Paris, France", 48.8584, 2.2945, 9000, "Q243"), pg("Musée du quai Branly – Jacques Chirac", "Museum in Paris, France", 48.8611, 2.2978, 2500, "Q238143"),
  pg("Musée Rodin", "Museum in Paris", 48.8553, 2.3158, 1800, "Q1085168"), pg("Trocadéro Gardens", "Gardens in Paris", 48.8616, 2.2893, 900, "Q1066138"), pg("Rue Cler", "Street in Paris", 48.8571, 2.3059, 200, "Q1")];
for (const mode of ["wikidata-500", "wikidata-empty", "wikidata-error-body", "everything-fails"]) {
  const { page, errors } = await open(1280, 800);
  await page.route("**query.wikidata.org/**", (r) => r.fulfill(mode === "wikidata-500" ? { status: 500, body: "java.util.concurrent.TimeoutException" } : { json: mode === "wikidata-empty" ? { results: { bindings: [] } } : { error: "timeout" } }));
  await page.route("**en.wikipedia.org/**", (r) => mode === "everything-fails" ? r.fulfill({ status: 503, body: "down" }) : r.fulfill({ json: { batchcomplete: true, query: { pages: new URL(r.request().url()).searchParams.get("generator") === "geosearch" ? PARIS : [] } } }));
  await page.route("**nominatim**", (r) => r.fulfill({ json: [{ display_name: "Eiffel Tower, Paris", lat: 48.8584, lon: 2.2945, address: { city: "Paris" } }] }));
  await page.goto(url + "/"); await newTrip(page);
  await page.fill("#name", "Eiffel Tower"); await page.press("#name", "Escape"); await page.fill("#address", "Eiffel Tower, Paris"); await page.click("#addBtn");
  await page.waitForSelector("#groups .group", { timeout: 15000 });
  await page.waitForSelector("#groups .ideasBlock .ideaList li:not(.ideaSkel), #groups .ideasBlock .ideasMsg", { timeout: 8000 });
  const txt = await page.textContent("#groups .ideasBlock");
  if (mode === "everything-fails") {
    ok(await page.locator('#groups [data-idea="retry"]').count() === 1 && !/Nothing to suggest/.test(txt), "Paris, " + mode + ": Retry shown, not 'Nothing to suggest'");
  } else {
    ok(await page.locator("#groups .ideasBlock .ideaList li:not(.ideaSkel)").count() > 0, "Paris, " + mode + ": ideas come from the geosearch fallback");
    ok(!/Nothing to suggest/.test(txt), "Paris, " + mode + ": no 'Nothing to suggest'");
    ok((await page.evaluate(() => localStorage.getItem("itinerary-ideas-v1") || "")).indexOf('"rows":[]') < 0, "Paris, " + mode + ": no empty result cached");
  }
  ok(errors.length === 0, "Paris, " + mode + ": no page errors " + errors.join("; "));
  await page.context().close();
}
await browser.close(); server.close(); done();
