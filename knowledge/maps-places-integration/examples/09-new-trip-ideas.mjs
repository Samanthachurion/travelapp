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
// Titles and order are the REAL top of generator=search nearcoord:5km,48.86,2.29 sorted by incoming_links (fetched 2026-12-11); descriptions, Q ids,
// coordinates and views are written by hand. The nearest-50 list is the real kind of answer: streets, embassies, a telescope.
const POP = [["Paris", "Capital of France", 48.8566, 2.3522], ["Louvre", "Art museum in Paris, France", 48.8606, 2.3376], ["French Third Republic", "Government of France 1870-1940", 48.85, 2.35],
  ["European Space Agency", "Space agency", 48.8467, 2.3004], ["National Assembly (France)", "Lower house of the French Parliament", 48.8611, 2.3184], ["Eiffel Tower", "Wrought-iron lattice tower in Paris, France", 48.8584, 2.2945],
  ["Notre-Dame de Paris", "Cathedral in Paris, France", 48.853, 2.3499], ["Académie Française", "French learned society", 48.8575, 2.3375], ["Centre Pompidou", "Modern art museum in Paris", 48.8607, 2.3522],
  ["Arc de Triomphe", "Triumphal arch in Paris, France", 48.8738, 2.295], ["Musée d'Orsay", "Art museum in Paris, France", 48.86, 2.3266], ["Liberation of Paris", "1944 battle", 48.85, 2.35],
  ["Palais Garnier", "Opera house in Paris", 48.872, 2.3316], ["Montmartre", "Hill in Paris", 48.8867, 2.3431], ["Panthéon", "Mausoleum in Paris", 48.8462, 2.3464], ["Sorbonne University", "University in Paris", 48.8486, 2.3431],
  ["Les Invalides", "Complex of buildings in Paris", 48.8555, 2.3126], ["Place de la Concorde", "Public square in Paris", 48.8656, 2.3212], ["Hermès", "French luxury goods manufacturer", 48.8686, 2.3197],
  ["Stade Roland Garros", "Tennis stadium in Paris", 48.8467, 2.2496], ["Paris 16th arrondissement", "District in Paris", 48.8637, 2.2769]]
  .map(([t, d, la, lo], i) => pg(t, d, la, lo, 4000 - i * 100, "Q" + (500 + i)));
const NEAR = [["Great Paris Exhibition Telescope", "Former telescope", 48.8591, 2.2913], ["Jardins du Trocadéro", "Gardens in Paris", 48.8616, 2.2893], ["Pont d'Iéna", "Bridge in Paris", 48.8613, 2.2928],
  ["Rue Cler", "Street in Paris", 48.8571, 2.3059], ["École Militaire", "School in Paris", 48.8548, 2.3063], ["Champ de Mars", "Public greenspace in Paris", 48.8556, 2.2986], ["Musée du quai Branly – Jacques Chirac", "Museum in Paris, France", 48.8611, 2.2978]]
  .map(([t, d, la, lo], i) => pg(t, d, la, lo, 1500 - i * 100, "Q" + (700 + i)));
const FAR = pg("Far away castle", "Castle in Normandy", 49.5, 1.0, 9000, "Q900");     // outside the radius: dropped
for (const mode of ["wikidata-500", "wikidata-empty", "wikidata-error-body", "wikidata-slow", "everything-fails"]) {
  const { page, errors } = await open(1280, 800);
  await page.route("**query.wikidata.org/**", (r) => mode === "wikidata-slow" ? null : r.fulfill(mode === "wikidata-500" ? { status: 500, body: "java.util.concurrent.TimeoutException" } : { json: mode === "wikidata-empty" ? { results: { bindings: [] } } : { error: "timeout" } }));
  await page.route("**en.wikipedia.org/**", (r) => mode === "everything-fails" ? r.fulfill({ status: 503, body: "down" }) : r.fulfill({ json: { batchcomplete: true, query: { pages: (() => { const g = new URL(r.request().url()).searchParams.get("generator"); return g === "search" ? [...POP, FAR] : g === "geosearch" ? NEAR : []; })() } } }));
  await page.route("**nominatim**", (r) => r.fulfill({ json: [{ display_name: "Eiffel Tower, Paris", lat: 48.8584, lon: 2.2945, address: { city: "Paris" } }] }));
  await page.goto(url + "/"); await newTrip(page);
  await page.fill("#name", "Eiffel Tower"); await page.press("#name", "Escape"); await page.fill("#address", "Eiffel Tower, Paris"); await page.click("#addBtn");
  await page.waitForSelector("#groups .group", { timeout: 15000 });
  await page.waitForSelector("#groups .ideasBlock .ideaList li:not(.ideaSkel), #groups .ideasBlock .ideasMsg", { timeout: mode === "wikidata-slow" ? 20000 : 8000 });
  const txt = await page.textContent("#groups .ideasBlock");
  if (mode === "everything-fails") {
    ok(await page.locator('#groups [data-idea="retry"]').count() === 1 && !/Nothing to suggest/.test(txt), "Paris, " + mode + ": Retry shown, not 'Nothing to suggest'");
  } else {
    ok(await page.locator("#groups .ideasBlock .ideaList li:not(.ideaSkel)").count() > 0, "Paris, " + mode + ": ideas come from the geosearch fallback");
    ok(!/Nothing to suggest/.test(txt), "Paris, " + mode + ": no 'Nothing to suggest'");
    
    const all = await page.textContent("#groups .ideasBlock");
    ok(/Louvre/.test(all) || /Notre-Dame/.test(all) || /Orsay/.test(all) || /Arc de Triomphe/.test(all), "Paris, " + mode + ": big sights (Louvre, Notre-Dame, Orsay, Arc de Triomphe) are among the ideas");
    ok(!/Hermès|Space Agency|Far away|Sorbonne|Telescope/.test(all), "Paris, " + mode + ": companies, agencies, far-away places and a telescope are not ideas");
    ok((await page.evaluate(() => localStorage.getItem("itinerary-ideas-v1") || "")).indexOf('"rows":[]') < 0, "Paris, " + mode + ": no empty result cached");
  }
  ok(errors.length === 0, "Paris, " + mode + ": no page errors " + errors.join("; "));
  await page.context().close();
}
await browser.close(); server.close(); done();
