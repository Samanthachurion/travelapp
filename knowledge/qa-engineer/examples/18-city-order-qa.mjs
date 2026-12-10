// Tess's independent QA of "city order by hand + long-leg warning" (docs/design/trips-and-days/ux.md Part E, strings-phase1.md
// section 16, docs/decisions.md 2026-12-07 "Cities in your own order" and "Vatican City is part of Roma"). Real Chromium; Google,
// Photon, Nominatim and the Google Maps link target are answered by stand-ins, and the test server serves a blank config.js,
// so no real key and no network are used.  Same pattern as 17-city-merge-start-qa.mjs.
//  1 owner's Italy trip (Milano > Roma, 14 days): arrows, pins, blocked presses, rows that move together, focus, saved, reload
//  2 a plan already exists: nothing reshuffles, status sentence once, By day notice, Plan days again follows her order
//  3 Reset to suggested order + 8 s Undo (pauses on hover and focus), focus targets
//  4 long-leg notes: By city and By day, rounding, link (transit only), they change with the order; the map agrees with the list
//  5 a new city added or imported while cityOrder is set     6 start/end changed after ordering, Any, round trip
//  7 read-only trip, 0 or 1 movable rows, no dates, bad saved data     8 two tabs
//  9 old trips with no cityOrder behave as before (compared with $BASE, default HEAD, built with git archive)
// 10 Vatican City joins Roma (Photon "va", Google VA, Nominatim va); Monaco, San Marino and Fiumicino stay apart
// 11 sizes 160/320/390/640/1200, light and dark, contrast, keyboard only, escaping    12 Spanish    13 Japan
// Screenshots go to $SHOTS (default: the system temp folder). What a stub can't show: real search accuracy, which city name
// Google really gives a place, real train lines and the real Google Maps page behind the link, real billing, the live site,
// VoiceOver (a screen reader), and how a real thumb drags a page.
import { createRequire } from "node:module";
import { serve, playwright, ok, done, ROOT } from "../../_tools/app.mjs";
import { readFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import http from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SHOTS = process.env.SHOTS || join(tmpdir(), "tess-18");
mkdirSync(SHOTS, { recursive: true });
const Planner = createRequire(import.meta.url)(ROOT + "planner.js");
const I18N = readFileSync(ROOT + "i18n.js", "utf8");
const T = (id) => "italy-itinerary-trip:" + id;
const J = (x) => JSON.stringify(x);

// ---------- data: the owner's trip, with real positions (to about 100 m) ----------
let n = 0;
const stop = (name, city, lat, lng, extra = {}) => ({ id: "s" + ++n, name, note: "", address: name, formatted: `${name}, ${city}`, city, lat, lng, added: n, country: "IT", ...extra });
const ITALY = [stop("Duomo", "Milano", 45.4642, 9.19), stop("Navigli", "Milano", 45.4517, 9.17),
  stop("Arena", "Verona", 45.439, 10.9944), stop("Casa di Giulietta", "Verona", 45.4419, 10.9993), stop("Piazza delle Erbe", "Verona", 45.4435, 10.9982),
  stop("Sedico", "Sedico", 46.0975, 12.1058), stop("Belluno", "Belluno", 46.1397, 12.2167),
  stop("Piazza San Marco", "Venezia", 45.434, 12.3388), stop("Ponte di Rialto", "Venezia", 45.438, 12.3359), stop("Palazzo Ducale", "Venezia", 45.4337, 12.3403),
  stop("Cinque Terre", "Riomaggiore", 44.1, 9.7377),
  stop("Duomo di Firenze", "Firenze", 43.7731, 11.256), stop("Uffizi", "Firenze", 43.7677, 11.2553), stop("Ponte Vecchio", "Firenze", 43.768, 11.2531), stop("Tower of Pisa", "Pisa", 43.723, 10.3966),
  stop("Colosseum", "Roma", 41.8902, 12.4922), stop("Trevi Fountain", "Roma", 41.9009, 12.4833), stop("Pantheon", "Roma", 41.8986, 12.4769),
  stop("Piazza Navona", "Roma", 41.8992, 12.4731), stop("Spanish Steps", "Roma", 41.906, 12.4828), stop("Roman Forum", "Roma", 41.8925, 12.4853)];
const DATES = { startDate: "2027-03-08", endDate: "2027-03-21" };              // 14 days, as in the owner's trip
const rec = (id, stops, extra = {}) => ({ v: 1, id, name: "Trip " + id, created: 1, updated: 1, stops, ...extra });
const OWN = (extra = {}, list = ITALY) => rec("own", list.map((s) => ({ ...s })), { ...DATES, startCity: "Milano", endCity: "Roma", ...extra });
const trOf = (r) => ({ ...r, stops: undefined });
const AUTO = ["Milano", "Verona", "Sedico", "Venezia", "Riomaggiore", "Firenze", "Roma"];            // the app's order (rows by main city)
const HEADS_AUTO = ["Milano", "Verona", "Sedico", "Belluno", "Venezia", "Riomaggiore", "Firenze", "Pisa", "Roma"];
const UP = Planner.moveCity(trOf(OWN()), ITALY, "Firenze", "up");                                  // the oracle: Firenze above Cinque Terre
const HER = UP.names;                                                                              // Milano Verona Sedico Venezia Firenze Riomaggiore Roma
const rowsOf = (tr, list = ITALY) => Planner.cityOrder(tr, list);
const km = (a, b) => { const R = 6371, r = Math.PI / 180, dl = (b.lat - a.lat) * r, dn = (b.lng - a.lng) * r;
  return 2 * R * Math.asin(Math.sqrt(Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dn / 2) ** 2)); };
// a plan made in the app (the planner), as an older version of the page would have saved it
function planned(r, list = ITALY) {
  const tr = trOf(r), plan = Planner.planDays(tr, list, Planner.suggestDays(tr, list)), st = Planner.applyPlan(list.map((s) => ({ ...s })), plan);
  return { ...r, stops: st, days: plan.days };
}
const seqOf = (days) => days.map((d) => d.city).filter((c, i, a) => i === 0 || a[i - 1] !== c);

// ---------- the stand-in services ----------
const PLACES = {                                   // query starts with the name -> [city, lat, lng, country code, country]
  "Siena Duomo": ["Siena", 43.3186, 11.3288, "IT", "Italia"], "Napoli Centro": ["Napoli", 40.8518, 14.2681, "IT", "Italia"],
  "Bologna Piazza Maggiore": ["Bologna", 44.4939, 11.3426, "IT", "Italia"], "Torino Mole": ["Torino", 45.069, 7.6929, "IT", "Italia"],
  "Roma Termini": ["Roma", 41.9009, 12.5016, "IT", "Italia"], "Caracalla Baths": ["Roma", 41.8789, 12.4925, "IT", "Italia"], "Via Appia Antica": ["Roma", 41.8559, 12.5167, "IT", "Italia"],
  "Saint Peter's Square": ["Vatican City", 41.9022, 12.4568, "va", "Vaticano"], "Sistine Chapel": ["Vatican City", 41.9029, 12.4545, "va", "Vaticano"],
  "Vatican Museums": ["Vatican City", 41.9065, 12.4536, "va", "Vaticano"], "Vatican Gardens": ["Vatican City", 41.9033, 12.4515, "va", "Vaticano"],
  "Casino de Monte-Carlo": ["Monaco", 43.7396, 7.4276, "mc", "Monaco"], "Beausoleil Market": ["Beausoleil", 43.742, 7.423, "fr", "France"],
  "Rocca Guaita": ["City of San Marino", 43.9424, 12.4478, "sm", "San Marino"], "Rimini Arco": ["Rimini", 44.0602, 12.5686, "IT", "Italia"],
  "Genova Porto Antico": ["Genova", 44.4108, 8.9266, "IT", "Italia"],
  "Fiumicino Airport": ["Fiumicino", 41.7999, 12.2462, "IT", "Italia"],
};
const LISTTEXT = (names) => "Add a place\n\n\n" + names.map((x) => `${x}\n4.5(100)\nAttraction\n\n\nNote\n\n\n`).join("");
const fakeGoogle = `
const cfg = () => window.__cfg || {};
const find = (q) => Object.keys(cfg().places).filter((n) => q.startsWith(n)).sort((a, b) => b.length - a.length)[0];
window.__markers = [];
class Bounds { extend(){} getCenter(){ return {}; } }
class Place { constructor(o){ this.id = o.id; } async fetchFields(){} }
Place.searchByText = async ({ textQuery }) => {
  const n = find(textQuery); if (!n) return { places: [] };
  const [city, lat, lng, cc] = cfg().places[n];
  return { places: [{ id: "G_" + n.replace(/\\W/g, "") + "_0123456789", formattedAddress: n + ", " + city, location: { lat: () => lat, lng: () => lng },
    addressComponents: [{ types: ["locality"], longText: city }, { types: ["country"], shortText: cc.toUpperCase() }] }] };
};
window.google = { maps: {
  Map: class { setCenter(){} setZoom(){} getZoom(){ return 5; } fitBounds(){} panTo(){} getCenter(){ return { lat: () => 0, lng: () => 0 }; } },
  Marker: class { constructor(o){ this.o = o; this.on = true; __markers.push(this); } addListener(){} setMap(m){ if (!m) this.on = false; } getPosition(){ return this.o.position; } },
  Polyline: class { setMap(){} }, InfoWindow: class { setContent(){} open(){} close(){} }, LatLngBounds: Bounds, SymbolPath: { CIRCLE: 0 },
  importLibrary: async () => ({ Place, AutocompleteSuggestion: { fetchAutocompleteSuggestions: async () => ({ suggestions: [] }) }, AutocompleteSessionToken: class {} }),
  Geocoder: class { geocode(r, cb) { const n = find(r.address); if (!n) return cb([], "ZERO_RESULTS"); const [city, lat, lng, cc] = cfg().places[n];
    cb([{ types: ["point_of_interest"], formatted_address: n + ", " + city, address_components: [{ types: ["locality"], long_name: city }, { types: ["country"], short_name: cc.toUpperCase() }],
      geometry: { location: { lat: () => lat, lng: () => lng } } }], "OK"); } }, event: { trigger(){} } } };
setTimeout(() => initMap(), 0);`;

const { server, url } = await serve();
const browser = await playwright().chromium.launch();
const errors = [], consoleErrs = [], links = [];

async function ctxFor({ seed = {}, lang = "en", size = { width: 390, height: 844 }, scheme = "light", google = false, base = null, extra = {} } = {}) {
  const ctx = await browser.newContext({ viewport: size, colorScheme: scheme, ...extra });
  const PRE = "italy-itinerary-trip:";                                      // a seeded trip takes its id from its key
  seed = Object.fromEntries(Object.entries(seed).map(([k, v]) => [k, k.startsWith(PRE) && v && typeof v === "object" ? { ...v, id: k.slice(PRE.length) } : v]));
  await ctx.addInitScript(([s, g, c]) => {
    window.__cfg = c; window.__writes = 0;
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (String(k).startsWith("italy-itinerary-trip:")) window.__writes++; return set.call(this, k, v); };
    if (!localStorage.getItem("__seeded")) {
      localStorage.setItem("__seeded", "1");
      localStorage.setItem("italy-itinerary-layout", "2");
      for (const [k, v] of Object.entries(s)) localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
      if (g) localStorage.setItem("italy-itinerary-gmaps-key", "TEST-KEY");
    }
    window.__writes = 0;
  }, [seed, google, { places: PLACES }]);
  if (lang === "es") await ctx.route("**/i18n.js", (r) => r.fulfill({ contentType: "text/javascript", body: I18N.replace('let LANG = "en";', 'let LANG = "es";') }));
  await ctx.route("**maps.googleapis.com/**", (r) => (google ? r.fulfill({ contentType: "text/javascript", body: fakeGoogle }) : r.abort()));
  // The base build (git archive) serves the real photos.js and ideas.js: never let it ask Wikimedia for real.
  await ctx.route(/^https:\/\/(query\.wikidata\.org|[a-z]+\.wikipedia\.org|commons\.wikimedia\.org)\//, (r) => r.abort());
  await ctx.route("**photon.komoot.io/**", (r) => {
    const q = new URL(r.request().url()).searchParams.get("q") || "";
    const k = Object.keys(PLACES).filter((x) => q.startsWith(x)).sort((a, b) => b.length - a.length)[0];
    r.fulfill({ json: { features: k ? [{ properties: { countrycode: PLACES[k][3], name: k, city: PLACES[k][0], type: "house", country: PLACES[k][4] }, geometry: { coordinates: [PLACES[k][2], PLACES[k][1]] } }] : [] } });
  });
  await ctx.route("**nominatim**", (r) => {
    const q = new URL(r.request().url()).searchParams.get("q") || "";
    const k = Object.keys(PLACES).filter((x) => q.startsWith(x)).sort((a, b) => b.length - a.length)[0];
    r.fulfill({ json: k ? [{ display_name: k + ", " + PLACES[k][0], lat: String(PLACES[k][1]), lon: String(PLACES[k][2]), address: { city: PLACES[k][0], country_code: PLACES[k][3].toLowerCase() } }] : [] });
  });
  await ctx.route("**://www.google.com/**", (r) => { links.push(r.request().url()); r.fulfill({ contentType: "text/html", body: "<p>stand-in for Google Maps</p>" }); });
  return ctx;
}
const watch = (page) => {
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) consoleErrs.push(m.text()); });
  return page;
};

// ---------- helpers ----------
const stored = (page, id) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), T(id));
const open = async (page, id, base = url) => { await page.goto(base + "/?trip=" + id); await page.waitForSelector("#plannerView:not([hidden])"); };
const heads = (page) => page.locator("#groups .cityName").allTextContents().then((a) => a.map((x) => x.trim()));
const setupRows = (page) => page.locator(".cityDay .cityName").allTextContents().then((a) => a.map((x) => x.replace(/\s+/g, " ").trim()));
const goDay = (page) => page.check('input[name="planView"][value="day"]');
const goCity = (page) => page.check('input[name="planView"][value="city"]');
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const cssq = (s) => String(s).replace(/["\\]/g, "\\$&");
const btn = (page, city, dir) => page.locator(`.orderBtn[data-dir="${dir}"][data-city="${cssq(city)}"]`);
const labels = (page) => page.locator(".orderBtn").evaluateAll((l) => l.map((b) => b.getAttribute("aria-label")));
const status = (page) => page.evaluate(() => document.getElementById("pageStatus").textContent.replace(/\u00a0/g, " ").trim());
const act = (page) => page.evaluate(() => { const a = document.activeElement; return a ? { id: a.id, city: a.dataset?.city || null, dir: a.dataset?.dir || null } : null; });
const writes = (page) => page.evaluate(() => window.__writes);
const saved = async (page, id) => (await stored(page, id)).cityOrder ?? null;
const compact = (s) => String(s).replace(/\s+/g, " ").trim();
const disabledArrows = (page) => page.locator(".orderBtn").evaluateAll((l) => l.filter((b) => b.getAttribute("aria-disabled") === "true").map((b) => b.dataset.city + ":" + b.dataset.dir));
const addStop = async (page, name) => {
  await page.fill("#name", name); await page.press("#name", "Escape"); await page.fill("#address", name); await page.click("#addBtn");
  await page.waitForFunction((x) => document.getElementById("msg").textContent.includes(x), name);
  return compact(await page.textContent("#msg"));
};
const doImport = async (page, names) => {
  await page.evaluate(() => { document.getElementById("importBox").open = true; document.getElementById("importMsg").textContent = ""; });
  await page.fill("#importText", LISTTEXT(names)); await page.click("#importBtn");
  await page.waitForFunction(() => /Added \d+|Añadiste|Añadidos|\d+ lugar/i.test(document.getElementById("importMsg").textContent) && !document.getElementById("importBtn").disabled, null, { timeout: 60000 });
  return compact(await page.textContent("#importMsg"));
};
const legsOn = (page, sel = "#groups") => page.evaluate((s) => [...document.querySelectorAll(s + " .legNote")].map((el) => {
  const nameOf = (e) => e?.querySelector?.(".cityName")?.textContent.trim() ?? null;
  const a = el.querySelector("a.legLink");
  return { prev: nameOf(el.previousElementSibling), next: nameOf(el.nextElementSibling), title: el.querySelector(".legTitle")?.textContent, detail: el.querySelector(".legDetail")?.textContent,
    href: a?.getAttribute("href"), target: a?.target, rel: a?.rel, label: a?.getAttribute("aria-label"), linkText: a?.textContent.replace(/\s+/g, " ").trim(), icon: !!el.querySelector(".ico-train[aria-hidden='true']") };
}), sel);
// the legs the planner says (the oracle), as "from>to km-rounded"
const legSig = (tr, list = ITALY) => Planner.longLegs(tr, list).map((l) => `${l.from}>${l.to} ${Math.round(l.km / 10) * 10}`);
const pageLegSig = async (page, sel = "#groups") => (await legsOn(page, sel)).map((l) => { const m = /^(.*) to (.*) · about ([\d,.\s]+) km/.exec(l.detail || ""); return m ? `${m[1]}>${m[2]} ${m[3].replace(/[,\s]/g, "")}` : "?"; });
// each city counts from 1 (owner, 2026-12-09); returns the number of stops when every city runs 1..k
const numbersOk = (page) => page.evaluate(() => { const gs = [...document.querySelectorAll("#groups .group")].map((g) => [...g.querySelectorAll(".stop .stopName")].map((e) => parseInt(e.textContent, 10))); return gs.every((nn) => nn.every((v, i) => v === i + 1)) && gs.flat().length; });
const stopNames = (page) => page.locator("#groups .stopName").allTextContents().then((a) => a.map((x) => x.trim().replace(/^\d+\. /, "")));

// ======================================================================================================
console.log("# 1. The owner's trip, By city, 390 px: arrows, pins, blocked presses, rows that move together, focus, saved, reload");
// ======================================================================================================
let t0;
{
  const ctx = await ctxFor({ seed: { [T("own")]: OWN() } });
  const P = watch(await ctx.newPage());
  await open(P, "own"); await goCity(P);
  ok(J(await heads(P)) === J(HEADS_AUTO), "1a no manual order: the app's order, Milano first and Roma last: " + (await heads(P)).join(" > "));
  ok(await P.isVisible("#orderState") && compact(await P.textContent("#orderState")) === "Cities are in the app's suggested order. Use the arrows to change it." && !(await P.locator("#orderResetBtn").count()),
    "1b the quiet line says 'suggested order', and there is no Reset yet");
  ok(J(await P.locator(".cityTag").allTextContents()) === J(["Start", "End"]), "1c tags: Start on Milano, End on Roma");
  const notes = await P.locator(".orderNote").allTextContents();
  ok(J(notes) === J(["Stays first. Change it in Edit trip.", "Moves with Sedico", "Moves with Firenze", "Stays last. Change it in Edit trip."]), "1d small notes: Stays first, Moves with Sedico, Moves with Firenze, Stays last: " + J(notes));
  const want = [["Verona", 2], ["Sedico and Belluno", 3], ["Venezia", 4], ["Riomaggiore", 5], ["Firenze and Pisa", 6]].flatMap(([nm, i]) => [`Move ${nm} up, ${i} of 7`, `Move ${nm} down, ${i} of 7`]);
  ok(J(await labels(P)) === J(want), "1e aria-labels 'Move X up, i of n' on the 5 movable rows only (row names, i of 7 rows): " + (await labels(P)).slice(0, 4).join(" | ") + " ...");
  ok(J(await disabledArrows(P)) === J(["Verona:up", "Firenze:down"]), "1f only Verona up and Firenze down are aria-disabled: " + J(await disabledArrows(P)));
  const geo = await P.evaluate(() => { const b = [...document.querySelectorAll(".orderBtn")]; const r = b.map((x) => x.getBoundingClientRect());
    return { tag: [...new Set(b.map((x) => x.tagName + ":" + x.type))], dis: b.some((x) => x.hasAttribute("disabled")), min: Math.min(...r.map((x) => Math.min(x.width, x.height))), max: Math.max(...r.map((x) => Math.max(x.width, x.height))),
      gap: r[1].left - r[0].right, sameRow: Math.abs(r[1].top - r[0].top) < 1 }; });
  ok(geo.tag.join() === "BUTTON:button" && !geo.dis && geo.min >= 43.5 && geo.max <= 44.5 && geo.gap >= 7.5 && geo.gap <= 8.5, `1g arrows are <button type=button>, never disabled, 44x44 px, 8 px apart (gap ${geo.gap})`);
  ok((await P.locator('.group:has(.cityName[data-city="Milano"]) .orderBtn, .group:has(.cityName[data-city="Roma"]) .orderBtn, .group:has(.cityName[data-city="Belluno"]) .orderBtn, .group:has(.cityName[data-city="Pisa"]) .orderBtn').count()) === 0, "1h Milano, Roma, Belluno and Pisa headers have no arrows");
  ok(J(await P.locator("#pageStatus").evaluate((e) => [e.getAttribute("role"), e.getAttribute("aria-live")])) === J(["status", "polite"]), "1i the status line is role=status, polite, and was in the page before it was filled");
  t0 = await writes(P);

  // blocked presses: say why, save nothing, focus stays
  await btn(P, "Verona", "up").click({ force: true });
  ok((await status(P)) === "Verona can't go above Milano. It's your starting city." && (await writes(P)) === t0 && (await saved(P, "own")) === null && J(await heads(P)) === J(HEADS_AUTO) && (await act(P)).city === "Verona",
    "1j Verona up (blocked): 'Verona can't go above Milano. It's your starting city.', nothing saved, order and focus unchanged");
  await btn(P, "Firenze", "down").click({ force: true });
  ok((await status(P)) === "Firenze can't go below Roma. It's your ending city." && (await writes(P)) === t0 && (await saved(P, "own")) === null && (await act(P)).city === "Firenze" && (await act(P)).dir === "down",
    "1k Firenze down (blocked): 'Firenze can't go below Roma. It's your ending city.', nothing saved, focus on the same button");
  await btn(P, "Verona", "up").click({ force: true }); await btn(P, "Verona", "up").click({ force: true });
  ok((await status(P)) === "Verona can't go above Milano. It's your starting city." && (await writes(P)) === t0, "1l the same blocked press twice still announces (status text is refreshed) and still saves nothing");

  // Firenze + Pisa up: the owner's fix
  await btn(P, "Firenze", "up").click({ force: true });
  const h1 = await heads(P);
  ok(J(h1) === J(["Milano", "Verona", "Sedico", "Belluno", "Venezia", "Firenze", "Pisa", "Riomaggiore", "Roma"]), "1m Firenze up: the Firenze + Pisa row swaps with Cinque Terre (Pisa stays right after Firenze): " + h1.join(" > "));
  ok((await status(P)) === "Moved Firenze and Pisa up. Now in position 5 of 7." && (await writes(P)) === t0 + 1, "1n status 'Moved Firenze and Pisa up. Now in position 5 of 7.' and exactly one write: " + (await status(P)));
  ok(J(await saved(P, "own")) === J(HER), "1o cityOrder saved as the planner says: " + J(await saved(P, "own")));
  const a1 = await act(P);
  ok(a1.city === "Firenze" && a1.dir === "up" && (await P.getAttribute(":focus", "aria-label")) === "Move Firenze and Pisa up, 5 of 7", "1p focus is back on the same button (Firenze, up), now labelled '... 5 of 7'");
  ok(compact(await P.textContent("#orderState")) === "Cities are in your order." && (await P.textContent("#orderResetBtn")).trim() === "Reset to suggested order" && (await P.locator("#orderUndoBtn").count()) === 0, "1q the line now says 'Cities are in your order.' with the Reset button");
  const inView = await P.evaluate(() => { const r = document.activeElement.getBoundingClientRect(); return r.top >= -1 && r.bottom <= innerHeight + 1; });   // block: "nearest" leaves it flush with the edge (a pixel or less clipped)
  const nums = await numbersOk(P);
  ok(inView && nums === 21, "1r the focused arrow is on screen, and the stop numbers run from 1 in each city, in the new order (inView " + inView + ", numbers " + nums + ")");
  // keyboard: Enter, then Space, repeat on the same button
  await P.keyboard.press("Enter");
  ok((await status(P)) === "Moved Firenze and Pisa up. Now in position 4 of 7." && !(await status(P)).includes("days") && (await act(P)).city === "Firenze", "1s Enter on the focused arrow moves it again (4 of 7); focus stays; no plan so no 'days' sentence");
  await P.keyboard.press("Space"); await P.keyboard.press("Space");
  ok(J(await heads(P)) === J(["Milano", "Firenze", "Pisa", "Verona", "Sedico", "Belluno", "Venezia", "Riomaggiore", "Roma"]) && (await status(P)) === "Moved Firenze and Pisa up. Now in position 2 of 7.", "1t Space twice: Firenze + Pisa are 2 of 7, right under Milano");
  const w2 = await writes(P);
  await P.keyboard.press("Enter");
  ok((await status(P)) === "Firenze can't go above Milano. It's your starting city." && (await writes(P)) === w2 && (await act(P)).city === "Firenze", "1u one more up is blocked by the start city (says so, saves nothing)");
  // Sedico + Belluno move together
  await btn(P, "Sedico", "down").click({ force: true });
  const h2 = await heads(P);
  ok(J(h2) === J(["Milano", "Firenze", "Pisa", "Verona", "Venezia", "Sedico", "Belluno", "Riomaggiore", "Roma"]) && (await status(P)) === "Moved Sedico and Belluno down. Now in position 5 of 7.",
    "1v Sedico down: Sedico and Belluno move as one row (5 of 7): " + h2.join(" > "));
  const ord = await saved(P, "own");
  ok(ord[0] === "Milano" && ord.at(-1) === "Roma", "1w the saved order keeps Milano first and Roma last: " + ord.join(" > "));
  await P.reload(); await P.waitForSelector("#plannerView:not([hidden])"); await goCity(P);
  ok(J(await heads(P)) === J(h2) && J(await saved(P, "own")) === J(ord) && (await writes(P)) === 0 && compact(await P.textContent("#orderState")) === "Cities are in your order.", "1x reload: same order, same saved cityOrder, and opening the trip writes nothing");
  ok(J(Planner.cityOrder({ ...trOf(OWN()), cityOrder: ord }, ITALY).map((g) => g.city)) === J(ord.filter((c) => ord.includes(c))) , "1y the planner reads the saved order back as saved");
  await ctx.close();
}

// ======================================================================================================
console.log("# 2. A plan already exists: nothing reshuffles; the status sentence once; the By day notice; Plan days again follows her order");
// ======================================================================================================
{
  const PL = planned(OWN());
  const ctx = await ctxFor({ seed: { [T("own")]: PL } });
  const P = watch(await ctx.newPage());
  await open(P, "own");
  ok(await P.isHidden("#dayStaleNote") && J(seqOf(PL.days.map((d) => ({ city: Planner.matchCity(trOf(PL), PL.stops, d.city) })))) === J(AUTO), "2a the plan was made in the app's order and shows no notice: " + seqOf(PL.days).join(">"));
  await goCity(P);
  await btn(P, "Firenze", "up").click({ force: true });
  const s1 = await status(P);
  const after = await stored(P, "own");
  ok(J(after.days) === J(PL.days) && J(after.stops.map((s) => [s.id, s.day, s.time ?? null])) === J(PL.stops.map((s) => [s.id, s.day, s.time ?? null])), "2b nothing in the plan moved: every day and every stop's day is as before");
  ok(s1 === "Moved Firenze and Pisa up. Now in position 5 of 7. Your days keep the old order until you plan them again.", "2c status carries the extra sentence the first time: " + s1);
  await btn(P, "Firenze", "up").click({ force: true });
  ok((await status(P)) === "Moved Firenze and Pisa up. Now in position 4 of 7.", "2d the second move does not repeat it: " + (await status(P)));
  await goDay(P);
  ok(await P.isVisible("#dayStaleNote"), "2e By day: the 'Plan days again' notice shows");
  const nt = compact(await P.textContent("#dayStaleNote p"));
  ok(nt === "Your days don't follow your city order yet. Plan the days again to fix that. Fixed times stay on their days.", "2f notice words (changed by the spec): " + nt);
  ok((await P.textContent("#dayStalePlan")).trim() === "Plan days again" && (await P.isVisible("#dayStaleLater")), "2g buttons: Plan days again and Not now");
  await P.click("#dayStaleLater");
  ok(await P.isHidden("#dayStaleNote") && J((await stored(P, "own")).days) === J(PL.days), "2h Not now hides it and changes nothing");
  await P.reload(); await P.waitForSelector("#plannerView:not([hidden])"); await goDay(P);
  ok(await P.isVisible("#dayStaleNote"), "2i it is back when the trip is opened again");
  await P.click("#dayStalePlan"); await P.waitForSelector("#daySetup:not([hidden])");
  const rs = await setupRows(P), cur = (await saved(P, "own"));
  const rowNames = rs.map((r) => r.replace(/ (Start|End)$/, "").split(" + ")[0]);
  ok(J(rowNames) === J(cur) && /Start$/.test(rs[0]) && /End$/.test(rs.at(-1)), "2j the setup rows follow her order, Start first and End last: " + rs.join(" | "));
  ok(compact(await P.textContent("#daySetupEndsText")) === "Starts in Milano. Ends in Roma. Cities are in your order." && (await P.locator("#daySetupRound").count()) === 0, "2k setup line: 'Starts in Milano. Ends in Roma. Cities are in your order.': " + compact(await P.textContent("#daySetupEndsText")));
  ok((await P.textContent("#daySetupOrderBtn")).trim() === "Change order" && (await P.getAttribute("#daySetupOrderBtn", "aria-label")) === "Change the order of cities" && "Change the order of cities".startsWith("Change order".slice(0, 6)), "2l the 'Change order' button, with its aria-label");
  ok(J((await stored(P, "own")).days) === J(PL.days), "2m nothing saved while the setup is open");
  await P.click("#daySetupOrderBtn");
  ok(await P.isVisible("#groups") && (await act(P)).id === "orderState", "2n Change order goes to By city and focuses the state line: " + J(await act(P)));
  await goDay(P); await P.click("#dayStalePlan").catch(async () => { await P.click("#replanBtn"); });
  await P.waitForSelector("#daySetup:not([hidden])");
  await P.click("#planDaysBtn"); await P.waitForSelector("#dayView:not([hidden])");
  const t2 = await stored(P, "own");
  const days = t2.days.map((d) => d.city);
  ok(J(seqOf(t2.days)) === J(cur.filter((c) => days.includes(c))) && t2.days.length === 14 && t2.days[0].city === "Milano" && t2.days.at(-1).city === "Roma" && t2.stops.every((s) => s.day), "2o Plan my days follows her order: " + seqOf(t2.days).join(">") + "; 14 days, every stop has a day");
  ok(await P.isHidden("#dayStaleNote") && !Planner.orderStale({ ...trOf(t2) }, t2.stops), "2p the notice is gone and the planner agrees the plan is in order");
  // Reset after planning: by decision no notice and no extra sentence (accepted for v1)
  await goCity(P); await P.click("#orderResetBtn");
  ok((await status(P)) === "Back to the suggested order." && !(await status(P)).includes("days"), "2q Reset after planning: 'Back to the suggested order.' with no 'plan again' sentence (accepted for v1 by decision): " + (await status(P)));
  await goDay(P);
  ok(await P.isHidden("#dayStaleNote"), "2r and By day shows no notice after Reset (accepted for v1 by decision; the plan stays in her old order)");
  await ctx.close();
}

// ======================================================================================================
console.log("# 3. Reset to suggested order, the 8 s Undo (pauses on hover and focus), focus targets");
// ======================================================================================================
{
  const ctx = await ctxFor({ seed: { [T("own")]: OWN({ cityOrder: HER }) } });
  const P = watch(await ctx.newPage());
  await open(P, "own"); await goCity(P);
  ok(J((await heads(P)).filter((x) => x !== "Belluno" && x !== "Pisa")) === J(["Milano", "Verona", "Sedico", "Venezia", "Firenze", "Riomaggiore", "Roma"]), "3a seeded with her order (Firenze above Cinque Terre)");
  await P.click("#orderResetBtn");
  ok(J(await heads(P)) === J(HEADS_AUTO) && (await saved(P, "own")) === null, "3b Reset: the app's order is back at once and cityOrder is gone from storage");
  ok(compact(await P.textContent("#orderState")) === "Back to the suggested order." && (await P.textContent("#orderUndoBtn")).trim() === "Undo" && (await status(P)) === "Back to the suggested order.", "3c the line says 'Back to the suggested order.' with Undo; the status says the same");
  ok((await act(P)).id === "orderState" && (await P.getAttribute("#orderState", "tabindex")) === "-1", "3d focus goes to the suggested-order line (tabindex -1)");
  await P.waitForTimeout(9500);
  ok((await P.locator("#orderUndoBtn").count()) === 1, "3e focus is on the line, so the 8 s timer waits: Undo still there after 9.5 s");
  await P.keyboard.press("Tab"); ok((await act(P)).id === "orderUndoBtn", "3f Tab reaches Undo");
  await P.waitForTimeout(1000);
  await P.keyboard.press("Tab"); await P.keyboard.press("Tab");
  const outside = await P.evaluate(() => !document.activeElement.closest(".orderBar"));
  await P.waitForTimeout(7000);
  const still = await P.locator("#orderUndoBtn").count();
  await P.waitForTimeout(2000);
  ok(outside && still === 1 && (await P.locator("#orderUndoBtn").count()) === 0 && compact(await P.textContent("#orderState")) === "Cities are in the app's suggested order. Use the arrows to change it.",
    `3g focus left the bar: Undo stays for 8 s (still there at 7 s) and then the line returns to 'suggested order' with no Undo`);
  // hover pause
  await btn(P, "Firenze", "up").click({ force: true });
  await P.click("#orderResetBtn");
  await P.evaluate(() => document.activeElement.blur());
  await P.hover("#orderUndoBtn");
  await P.waitForTimeout(9500);
  ok((await P.locator("#orderUndoBtn").count()) === 1, "3h hovering Undo keeps it past 8 s (9.5 s)");
  await P.mouse.move(2, 2);
  await P.waitForTimeout(7000);
  const still2 = await P.locator("#orderUndoBtn").count();
  await P.waitForTimeout(2000);
  ok(still2 === 1 && (await P.locator("#orderUndoBtn").count()) === 0, "3i pointer away: it goes 8 s later (there at 7 s, gone at 9 s)");
  // Undo
  await btn(P, "Firenze", "up").click({ force: true });
  const before = await saved(P, "own");
  await P.click("#orderResetBtn"); await P.click("#orderUndoBtn");
  ok(J(await saved(P, "own")) === J(before) && J((await heads(P)).filter((x) => x !== "Belluno" && x !== "Pisa").slice(4, 6)) === J(["Firenze", "Riomaggiore"]), "3j Undo brings her order back (saved as before)");
  ok((await act(P)).id === "orderResetBtn" && (await status(P)) === "Your city order is back." && (await P.locator("#orderUndoBtn").count()) === 0, "3k focus returns to Reset; status 'Your city order is back.'; the Undo line is gone");
  // a move clears a pending Undo
  await P.click("#orderResetBtn");
  await btn(P, "Sedico", "down").click({ force: true });
  ok((await P.locator("#orderUndoBtn").count()) === 0 && compact(await P.textContent("#orderState")) === "Cities are in your order.", "3l moving a row while the Undo line shows replaces it (no stale Undo that would erase the new move)");
  // switching to another trip never offers this Undo
  await P.click("#orderResetBtn");
  const other = await P.evaluate(() => { const o = JSON.parse(localStorage.getItem("italy-itinerary-trip:own")); o.id = "two"; o.name = "Trip two"; localStorage.setItem("italy-itinerary-trip:two", JSON.stringify(o)); return true; });
  await open(P, "two"); await goCity(P);
  ok(other && (await P.locator("#orderUndoBtn").count()) === 0, "3m another trip never shows the Undo of this one");
  await ctx.close();
}

// ======================================================================================================
console.log("# 4. Long-leg notes: By city and By day, rounding, link, they change with the order; the map agrees with the list");
// ======================================================================================================
const dayLegs = (page) => page.evaluate(() => [...document.querySelectorAll("#dayView .legNote")].map((el) => ({ head: el.closest(".dayBlock").querySelector(".dayHeading").textContent.trim(),
  detail: el.querySelector(".legDetail").textContent, before: el.previousElementSibling?.className || "" })));
const markersOk = async (page) => { const m = await page.evaluate(() => __markers.filter((x) => x.on).map((x) => x.o.label.text + ":" + x.o.title)); const names = await stopNames(page);
  const per = await page.evaluate(() => [...document.querySelectorAll("#groups .group")].map((g) => g.querySelectorAll(".stop .stopName").length));
  const want = []; let k = 0; for (const c of per) for (let i = 1; i <= c; i++) want.push(`${i}:${names[k++]}`);   // pins count from 1 in each city, as the list
  return k === names.length && J(m) === J(want); };
{
  const ctx = await ctxFor({ seed: { [T("own")]: OWN() }, google: true });
  const P = watch(await ctx.newPage());
  await open(P, "own"); await P.waitForFunction(() => window.google && document.querySelector("#mapNote").hidden); await goCity(P);
  ok(J(await pageLegSig(P)) === J(["Venezia>Riomaggiore 250", "Riomaggiore>Firenze 130"]) && J(await pageLegSig(P)) === J(legSig(trOf(OWN()))), "4a two notes, matching the planner: " + (await pageLegSig(P)).join(" | "));
  const L = await legsOn(P);
  ok(L[0].prev === "Venezia" && L[0].next === "Riomaggiore" && L[1].prev === "Riomaggiore" && L[1].next === "Firenze", "4b each note sits between the two rows' blocks (never inside one)");
  const vc = ITALY.filter((s) => s.city === "Venezia"), centre = { lat: vc.reduce((a, s) => a + s.lat, 0) / 3, lng: vc.reduce((a, s) => a + s.lng, 0) / 3 };
  const real = km(centre, { lat: 44.1, lng: 9.7377 });
  ok(L[0].title === "Long travel day, check train times" && L[0].detail === "Venezia to Riomaggiore · about 250 km in a straight line." && Math.abs(real - 253) < 3 && L[1].detail === "Riomaggiore to Firenze · about 130 km in a straight line.",
    `4c texts; km rounded to 10 (my own haversine says ${real.toFixed(1)}, shown 250); 127 shows 130`);
  const re = /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&travelmode=transit&origin=-?\d+(\.\d+)?,-?\d+(\.\d+)?&destination=-?\d+(\.\d+)?,-?\d+(\.\d+)?$/;
  ok(L.every((l) => re.test(l.href) && !/driving|walking|bicycling/.test(l.href) && l.target === "_blank" && /noopener/.test(l.rel)), "4d the link is Google Maps dir, travelmode=transit (never driving), centre to centre, target=_blank rel=noopener: " + L[0].href);
  ok(L.every((l) => l.linkText === "Check routes on Google Maps ↗" && l.label === `Check routes on Google Maps, ${l.detail.split(" to ")[0]} to ${l.detail.split(" to ")[1].split(" ·")[0]} (opens in a new tab)` && l.label.startsWith("Check routes on Google Maps") && l.icon), "4e visible text, accessible name (starts with the visible words) and an aria-hidden train icon");
  const [pop] = await Promise.all([ctx.waitForEvent("page"), P.click(".legLink >> nth=0")]);
  await pop.waitForLoadState().catch(() => {});
  ok(pop.url() === L[0].href && (await P.locator("#plannerView").isVisible()), "4f the link opens in a new tab (stood in for), the app tab stays");
  await pop.close();
  ok(await markersOk(P), "4g the map markers are numbered as the list, from 1 in each city");
  await btn(P, "Firenze", "up").click();
  ok(J(await pageLegSig(P)) === J(["Firenze>Riomaggiore 130", "Riomaggiore>Roma 330"]) && J(await pageLegSig(P)) === J(legSig({ ...trOf(OWN()), cityOrder: HER })), "4h Firenze up: the notes change with the order: " + (await pageLegSig(P)).join(" | "));
  ok(await markersOk(P), "4i and the map markers follow the new order");
  ok(!(await P.locator('.group:has(.cityName[data-city="Roma"]) + .legNote').count()), "4j no note after the last row (no wrap-around from Roma to Milano)");
  await ctx.close();
  // By day
  for (const [label, rc] of [["the app's order", OWN()], ["her order", OWN({ cityOrder: HER })]]) {
    const PL = planned(rc), tr = trOf(PL);
    const c2 = await ctxFor({ seed: { [T("own")]: PL } });
    const Q = watch(await c2.newPage());
    await open(Q, "own"); await goDay(Q); await Q.click(`#dayStrip [data-day="${"all"}"]`);
    const dl = await dayLegs(Q);
    const exp = []; PL.days.forEach((d, i) => { if (!i) return; const a = Planner.matchCity(tr, PL.stops, PL.days[i - 1].city), b = Planner.matchCity(tr, PL.stops, d.city);
      const l = a !== b && Planner.longLegs(tr, PL.stops).find((x) => x.from === a && x.to === b); if (l) exp.push({ d: d.city, s: `${l.from} to ${l.to} · about ${Math.round(l.km / 10) * 10} km in a straight line.` }); });
    ok(exp.length === 2 && dl.length === 2 && dl.every((x, i) => x.detail === exp[i].s && x.head.includes(exp[i].d)), `4k By day (${label}): the note is on the first day of the next row only: ` + dl.map((x) => x.head.slice(0, 22) + " <- " + x.detail.split(" · ")[0]).join(" | "));
    ok(dl.every((x) => /dayMeta/.test(x.before)), "4l the note sits right under the day heading and its line");
    const same = (await legsOn(Q, "#dayView"));
    ok(same.every((l) => re.test(l.href) && l.title === "Long travel day, check train times" && l.label.startsWith("Check routes on Google Maps")), "4m By day: same words and the same transit link as By city");
    if (label === "her order") await Q.screenshot({ path: join(SHOTS, "18-byday-legs-390.png"), fullPage: true });
    await c2.close();
  }
  { // the plan is out of date (her order differs): only legs that are still long legs and still between consecutive days show
    const PL = planned(OWN()), mine = { ...PL, cityOrder: HER };
    const c3 = await ctxFor({ seed: { [T("own")]: mine } });
    const Q = watch(await c3.newPage()); await open(Q, "own"); await goDay(Q); await Q.click(`#dayStrip [data-day="${"all"}"]`);
    const dl = await dayLegs(Q), tr = trOf(mine);
    const exp = []; PL.days.forEach((d, i) => { if (!i) return; const a = Planner.matchCity(tr, PL.stops, PL.days[i - 1].city), b = Planner.matchCity(tr, PL.stops, d.city);
      if (a !== b && Planner.longLegs(tr, PL.stops).some((x) => x.from === a && x.to === b)) exp.push(d.city); });
    ok(await Q.isVisible("#dayStaleNote") && dl.length === exp.length, `4n stale plan (notice showing): ${dl.length} note(s), the planner says ${exp.length} still apply; they correct themselves on Plan my days`);
    await c3.close();
  }
}

// ======================================================================================================
console.log("# 5. A new city added or imported while cityOrder is set");
// ======================================================================================================
{
  const SIENA = stop("Bologna Piazza Maggiore", "Bologna", 44.4939, 11.3426);
  const auto = Planner.cityOrder(trOf(OWN()), [...ITALY, SIENA]).map((r) => r.city), i = auto.indexOf("Bologna"), prev = auto[i - 1];
  const wantOrder = HER.slice(); wantOrder.splice(HER.indexOf(prev) + 1, 0, "Bologna");
  const ctx = await ctxFor({ seed: { [T("own")]: OWN({ cityOrder: HER }) } });
  const P = watch(await ctx.newPage());
  await open(P, "own"); await goCity(P);
  const msg = await addStop(P, "Bologna Piazza Maggiore");
  ok(msg.includes("Bologna was added to your city order.") && msg.startsWith('Added "Bologna Piazza Maggiore" in Bologna.'), "5a one new city: the add status says so: " + msg);
  const so = await saved(P, "own");
  ok(J(so) === J(wantOrder) && J(so.filter((c) => c !== "Bologna")) === J(HER), `5b Bologna goes right after ${prev} (the app's order), and the rest of her order is kept: ` + so.join(" > "));
  ok(J((await heads(P)).filter((x) => !["Belluno", "Pisa"].includes(x))) === J(so) && / of 8$/.test((await labels(P))[0]), "5c By city shows it there and the arrows now say 'of 8'");
  const w = await writes(P);
  const msg2 = await addStop(P, "Roma Termini");
  ok(!msg2.includes("city order") && J(await saved(P, "own")) === J(so) && (await writes(P)) - w <= 2, "5d a stop in an existing city: no 'city order' sentence, order unchanged: " + msg2);
  const imp1 = await doImport(P, ["Torino Mole"]);
  const sTorino = await saved(P, "own");
  ok(imp1.includes("Torino was added to your city order.") && sTorino.includes("Torino"), "5e import with one new city: " + imp1);
  const imp2 = await doImport(P, ["Napoli Centro", "Genova Porto Antico", "Caracalla Baths"]);
  const so2 = await saved(P, "own");
  ok(imp2.includes("2 new cities were added to your city order. Check it in By city.") && so2.includes("Napoli") && so2.includes("Genova") && J(so2.filter((c) => !["Napoli", "Genova"].includes(c))) === J(sTorino),
    "5f import with two new cities (and one old): " + imp2);
  ok(so2[0] === "Milano" && so2.at(-1) === "Roma", "5g Milano still first and Roma still last: " + so2.join(" > "));
  await P.reload(); await P.waitForSelector("#plannerView:not([hidden])");
  ok(J(await saved(P, "own")) === J(so2), "5h the extended order survives a reload (saved the moment the rows appeared)");
  await ctx.close();
  // with a plan
  const c2 = await ctxFor({ seed: { [T("own")]: planned(OWN({ cityOrder: HER })) } });
  const Q = watch(await c2.newPage()); await open(Q, "own");
  const m3 = await addStop(Q, "Bologna Piazza Maggiore");
  ok(m3.includes("It's unplanned.") && m3.includes("Bologna was added to your city order."), "5i with a plan: both sentences: " + m3);
  await c2.close();
  // no cityOrder: as before
  const c3 = await ctxFor({ seed: { [T("own")]: OWN() } });
  const R = watch(await c3.newPage()); await open(R, "own"); await goCity(R);
  const m4 = await addStop(R, "Bologna Piazza Maggiore");
  const st = await stored(R, "own");
  ok(!m4.includes("city order") && !("cityOrder" in st) && J((await heads(R)).filter((x) => !["Belluno", "Pisa"].includes(x))) === J(Planner.cityOrder(trOf(OWN()), [...ITALY, SIENA]).map((r) => r.city)), "5j no cityOrder: a new city is placed by the app as before, no sentence, nothing saved: " + m4);
  await c3.close();
}

// ======================================================================================================
console.log("# 6. Start/end changed after ordering, Any, round trip");
// ======================================================================================================
{
  const saveSheet = async (page) => { await page.click("#tripSubmit"); await page.waitForSelector("#tripDialog", { state: "hidden" }); };
  const pick = async (page, a, b) => { await page.selectOption("#tripStartCity", a); await page.selectOption("#tripEndCity", b); };
  const names = (page) => heads(page).then((h) => h.filter((x) => !["Belluno", "Pisa"].includes(x)));
  const ctx = await ctxFor({ seed: { [T("own")]: OWN({ cityOrder: HER }), [T("plain")]: OWN({}) } });
  const P = watch(await ctx.newPage());
  await open(P, "own"); await goCity(P);
  await P.click("#editTripBtn");
  ok(await P.isVisible("#tripCitiesKeeps") && compact(await P.textContent("#tripCitiesKeeps")) === "Your own city order is kept. The starting city goes first and the ending city last.", "6a the sheet says her order is kept");
  await pick(P, "Verona", "Roma"); await saveSheet(P);
  let h = await names(P);
  ok(h[0] === "Verona" && h.at(-1) === "Roma" && J(h.slice(1)) === J(["Milano", "Sedico", "Venezia", "Firenze", "Riomaggiore", "Roma"]) && J(h) === J(rowsOf({ ...trOf(OWN({ cityOrder: HER })), startCity: "Verona" }).map((r) => r.city)), "6b start Verona: Verona first, the old start becomes the first of the middle, the rest keeps her order: " + h.join(" > "));
  ok((await labels(P))[0] === "Move Milano up, 2 of 7" && J(await disabledArrows(P)).includes("Milano:up"), "6c Milano is now a movable row (its up arrow unavailable under the start)");
  await P.click("#editTripBtn"); await pick(P, "Verona", "Venezia"); await saveSheet(P);
  h = await names(P);
  ok(h[0] === "Verona" && h.at(-1) === "Venezia" && J(h.slice(1, -1)) === J(["Milano", "Sedico", "Firenze", "Riomaggiore", "Roma"]), "6d end Venezia: it goes last, the others keep her relative order: " + h.join(" > "));
  await P.click("#editTripBtn"); await pick(P, "Verona", ""); await saveSheet(P);
  h = await names(P);
  ok(h[0] === "Verona" && J(h.slice(1)) === J((await saved(P, "own")).filter((c) => c !== "Verona")), "6e end = Any: the end is unpinned and rows keep her order: " + h.join(" > "));
  await P.click("#editTripBtn"); await pick(P, "", ""); await saveSheet(P);
  h = await names(P);
  ok(J(h) === J(await saved(P, "own")) && J(await disabledArrows(P)) === J([`${h[0]}:up`, `${h.at(-1)}:down`]) && (await P.locator(".cityTag").count()) === 0, "6f both Any: her order alone, no tags; first up and last down unavailable: " + h.join(" > "));
  await btn(P, h[0], "up").click({ force: true });
  ok((await status(P)) === `${h[0]} is already first.`, "6g first row up with no start city: '" + (await status(P)) + "'");
  await btn(P, h.at(-1), "down").click({ force: true });
  ok((await status(P)) === `${h.at(-1)} is already last.`, "6h last row down with no end city: '" + (await status(P)) + "'");
  // round trip
  await P.click("#editTripBtn"); await pick(P, "Milano", "Milano"); await saveSheet(P);
  h = await names(P);
  ok(J(await P.locator(".cityTag").allTextContents()) === J(["Start and end"]) && h[0] === "Milano", "6i round trip: one tag, 'Start and end', Milano first");
  const last = h.at(-1);
  ok(!(await disabledArrows(P)).includes(`${last}:up`) && (await disabledArrows(P)).includes(`${last}:down`) && (await P.locator(`.orderBtn[data-city="${cssq(last)}"]`).count()) === 2, `6j round trip pins only the start: the last row (${last}) has arrows, its up arrow works`);
  await btn(P, last, "up").click();
  ok(/^Moved .* up\. Now in position \d of 7\.$/.test(await status(P)) && (await names(P)).at(-1) !== last, "6k and it moves up: " + (await status(P)));
  await goDay(P); await P.click("#replanBtn").catch(() => {}); await P.waitForSelector("#daySetup:not([hidden])");
  ok((await P.locator("#daySetupRound").count()) === 0 && /Starts and ends in Milano\. Cities are in your order\./.test(compact(await P.textContent("#daySetupEndsText"))), "6l setup: with her order the round-trip sentence is left out: " + compact(await P.textContent("#daySetupEndsText")));
  await open(P, "plain"); await goDay(P); await P.click("#editTripBtn"); await pick(P, "Milano", "Milano"); await saveSheet(P);
  await P.waitForSelector("#daySetup:not([hidden])").catch(() => {}); if (await P.isVisible("#dayStaleNote")) await P.click("#dayStalePlan");
  ok(!(await P.isVisible("#tripCitiesKeeps")) && (await P.locator("#daySetupRound").count()) === 1, "6m a trip with no order: setup still has the round-trip note, and the sheet has no 'order is kept' line");
  await ctx.close();
}

// ======================================================================================================
console.log("# 7. Read-only, 0 or 1 movable rows, no dates, bad saved data");
// ======================================================================================================
{
  const pick = (names) => ITALY.filter((s) => names.includes(s.city));
  const ctx = await ctxFor({ seed: { [T("ro")]: OWN({ cityOrder: HER, v: 2 }), [T("three")]: OWN({}, pick(["Milano", "Verona", "Roma"])), [T("four")]: OWN({}, pick(["Milano", "Verona", "Venezia", "Roma"])),
    [T("two")]: OWN({ startCity: undefined, endCity: undefined }, pick(["Verona", "Roma"])), [T("one")]: OWN({ startCity: undefined, endCity: undefined }, pick(["Roma"])),
    [T("nodate")]: OWN({ cityOrder: HER, startDate: undefined, endDate: undefined }),
    [T("junk")]: OWN({ cityOrder: [1, null, "Verona", "Verona", "", "x".repeat(121), {}, "Roma", "Milano"] }), [T("junk2")]: OWN({ cityOrder: "nope" }),
    [T("many")]: OWN({ cityOrder: Array.from({ length: 80 }, (_, i) => "City" + i).concat(["Firenze"]) }) } });
  const P = watch(await ctx.newPage());
  await open(P, "ro"); await goCity(P);
  const none = async () => (await P.locator(".orderBtn, #orderState, #orderResetBtn, .orderNote, .cityTag").count()) === 0;
  ok(await none() && (await P.locator(".legNote").count()) === 2 && J(await pageLegSig(P)) === J(legSig({ ...trOf(OWN()), cityOrder: HER })) && (await writes(P)) === 0, "7a read-only (newer version): no arrows, line or Reset; her saved order shown; legs still shown: " + (await pageLegSig(P)).join(" | "));
  await open(P, "three"); await goCity(P);
  ok(await none() && (await P.locator(".legNote").count()) >= 1, "7b start + end + one row between: nothing to move, so no arrows, no line, no 'Stays first'; the long leg still shows (" + (await pageLegSig(P)).join(" | ") + ")");
  await open(P, "four"); await goCity(P);
  ok((await P.locator(".orderBtn").count()) === 4 && J(await disabledArrows(P)) === J(["Verona:up", "Venezia:down"]), "7c start + end + two rows between: arrows appear (they can swap)");
  await open(P, "two"); await goCity(P);
  ok(J(await disabledArrows(P)) === J(["Verona:up", "Roma:down"]) && (await P.locator(".orderBtn").count()) === 4 && compact(await P.textContent("#orderState")).startsWith("Cities are in the app's"), "7d two rows, no start or end: arrows on both (first only down, second only up)");
  await open(P, "one"); await goCity(P);
  ok(await none(), "7e one city: no controls");
  await open(P, "nodate"); await goCity(P);
  await btn(P, "Firenze", "down").click();
  ok((await status(P)).startsWith("Moved Firenze and Pisa down.") && (await P.locator(".legNote").count()) >= 1, "7f no dates: By city works (move, legs)");
  ok(await P.locator('input[name="planView"][value="day"]').isDisabled() && (await P.locator("#dayView .legNote").count()) === 0, "7g no dates: By day is not offered, so no day-plan note, no error");
  await open(P, "junk"); await goCity(P);
  const hj = (await heads(P)).filter((x) => !["Belluno", "Pisa"].includes(x));
  ok(hj[0] === "Milano" && hj.at(-1) === "Roma" && hj.length === 7, "7h junk entries in cityOrder (numbers, null, empty, 121 chars, duplicates, object) are dropped; the page loads: " + hj.join(" > "));
  await btn(P, "Verona", "down").click();
  const sj = await saved(P, "junk");
  ok(sj.every((c) => typeof c === "string" && c.length > 0 && c.length <= 120) && new Set(sj).size === sj.length && sj.length <= 60, "7i the next move saves a clean list");
  await open(P, "junk2"); await goCity(P);
  ok(J(await heads(P)) === J(HEADS_AUTO), "7j cityOrder that is not a list is ignored (the app's order)");
  await open(P, "many"); await goCity(P);
  await btn(P, "Verona", "down").click({ force: true }).catch(() => {});
  const sm = await saved(P, "many");
  ok((await heads(P)).length === 9 && (!sm || sm.length <= 60), "7k 81 saved names: opens, and a save keeps at most 60 (" + (sm ? sm.length : "no save") + ")");
  await ctx.close();
}

// ======================================================================================================
console.log("# 8. Two tabs");
// ======================================================================================================
{
  const ctx = await ctxFor({ seed: { [T("own")]: OWN() } });
  const X = watch(await ctx.newPage()), Y = watch(await ctx.newPage());
  await Promise.all([open(X, "own"), open(Y, "own")]); await goCity(X); await goCity(Y);
  await btn(X, "Firenze", "up").click();
  await Y.waitForTimeout(1500);
  const hx = await heads(X), hy = await heads(Y);
  ok(J(hx) === J(hy) && J(hy.slice(5, 8)) === J(["Firenze", "Pisa", "Riomaggiore"]), "8a tab Y sees tab X's move");
  const wy = await writes(Y), wx = await writes(X);
  await Y.waitForTimeout(2500);
  ok(wy === 0 && (await writes(Y)) === 0 && (await writes(X)) === wx && wx === 1, `8b no ping-pong: X wrote ${wx}, Y wrote ${wy}, and nothing more in 2.5 s`);
  await btn(Y, "Verona", "down").click();
  await X.waitForTimeout(1500);
  ok(J(await heads(X)) === J(await heads(Y)) && (await writes(X)) === wx, "8c a move in tab Y reaches tab X, which writes nothing");
  await ctx.close();
}

// ======================================================================================================
console.log("# 9. Old trips with no cityOrder behave as before (compared with " + (process.env.BASE || "HEAD") + ", built with git archive)");
// ======================================================================================================
const BASE = process.env.BASE || "HEAD";
const baseDir = mkdtempSync(join(tmpdir(), "tess-base-"));
let baseUrl = null, baseServer = null;
try {
  execFileSync("sh", ["-c", `git -C "${ROOT}" archive ${BASE} | tar -x -C "${baseDir}"`]);
  baseServer = http.createServer(async (req, res) => {
    const p = decodeURIComponent(new URL(req.url, "http://x").pathname); const f = join(baseDir, p.endsWith("/") ? p + "index.html" : p);
    try { const b = p === "/config.js" ? 'window.GOOGLE_MAPS_API_KEY="";window.SUPABASE_URL="";window.SUPABASE_PUBLISHABLE_KEY="";' : await readFile(f);
      res.writeHead(200, { "content-type": { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" }[f.slice(f.lastIndexOf("."))] || "application/octet-stream" }); res.end(b); } catch { res.writeHead(404); res.end(); } });
  await new Promise((r) => baseServer.listen(0, "127.0.0.1", r)); baseUrl = "http://127.0.0.1:" + baseServer.address().port;
} catch (e) { console.log("   (could not build " + BASE + ": " + e.message.split("\n")[0] + "; the comparisons with it are skipped)"); }
const JAPAN = (extra = {}, names = ["Tokyo", "Kanazawa", "Kyoto", "Nara", "Hiroshima", "Osaka"]) => {
  const [T1, K1, KY, NA, HI, OS] = names; const s = (nm, c, la, ln) => stop(nm, c, la, ln, { country: "JP" });
  return rec("jp", [s("Senso-ji", T1, 35.7148, 139.7967), s("Shibuya Crossing", T1, 35.6595, 139.7005), s("Tokyo Tower", T1, 35.6586, 139.7454),
    s("Kenroku-en", K1, 36.5622, 136.6628), s("Omicho Market", K1, 36.5714, 136.6585), s("Fushimi Inari", KY, 34.9671, 135.7727), s("Kinkaku-ji", KY, 35.0394, 135.7292), s("Gion", KY, 35.0037, 135.7756),
    s("Todai-ji", NA, 34.6889, 135.8398), s("Peace Memorial Park", HI, 34.3955, 132.4536), s("Hiroshima Castle", HI, 34.4026, 132.4595),
    s("Osaka Castle", OS, 34.6873, 135.5262), s("Dotonbori", OS, 34.6687, 135.5013), s("Umeda Sky Building", OS, 34.7055, 135.4983)], { ...DATES, startCity: T1, endCity: OS, ...extra });
};
{
  const ctx = await ctxFor({ seed: { [T("own")]: OWN(), [T("nose")]: OWN({ startCity: undefined, endCity: undefined }), [T("jp")]: JAPAN({ startCity: undefined, endCity: undefined }), [T("rome")]: OWN({ startCity: undefined, endCity: undefined }, ITALY.filter((s) => s.city === "Roma")),
    [T("oldplan")]: planned(OWN()) } });
  const P = watch(await ctx.newPage());
  for (const id of ["own", "nose", "jp", "rome"]) {
    await open(P, id); await goCity(P);
    const mine = { heads: await heads(P), stops: await stopNames(P) }, tw = await stored(P, id);
    if (baseUrl) {
      const cb = await ctxFor({ seed: { [T(id)]: tw } }); const B = watch(await cb.newPage()); await open(B, id, baseUrl); await goCity(B);
      ok(J(mine.heads) === J(await heads(B)) && J(mine.stops) === J(await stopNames(B)) && !("cityOrder" in tw), `9a ${id}: By city order of cities and of stops is the same as ${BASE}, nothing new saved`);
      await cb.close();
    }
  }
  await open(P, "oldplan"); await goDay(P);
  const st0 = await stored(P, "oldplan");
  ok((await writes(P)) === 0 && !("cityOrder" in st0) && await P.isHidden("#dayStaleNote"), "9b an old planned trip (start and end set, no cityOrder): opens with no write, no notice, no cityOrder key");
  await goCity(P); await addStop(P, "Bologna Piazza Maggiore"); await addStop(P, "Napoli Centro"); await goDay(P);
  ok(await P.isHidden("#dayStaleNote") && !("cityOrder" in (await stored(P, "oldplan"))), "9c adding two new cities (the app's order shifts): still no 'days don't follow' notice and still no cityOrder key");
  await P.click("#editTripBtn"); await P.selectOption("#tripStartCity", "Verona"); await P.click("#tripSubmit"); await P.waitForSelector("#tripDialog", { state: "hidden" });
  ok(await P.isVisible("#dayStaleNote") && compact(await P.textContent("#dayStaleNote p")).startsWith("Your days don't follow your city order yet."), "9d changing the start city still raises the notice (new words)");
  await ctx.close();
}

// ======================================================================================================
console.log("# 10. Vatican City joins Roma");
// ======================================================================================================
{
  const spread = ["Colosseum", "Caracalla Baths", "Via Appia Antica", "Roma Termini"].map((n, i) => stop(n, "Roma", ...(PLACES[n] ? [PLACES[n][1], PLACES[n][2]] : [41.8902, 12.4922])));
  const pantheon = ITALY.filter((s) => s.name === "Pantheon");
  const ctx = await ctxFor({ seed: { [T("v1")]: rec("v1", ITALY.filter((s) => s.city === "Roma").map((s) => ({ ...s }))), [T("v2")]: rec("v2", spread), [T("v3")]: rec("v3", []), [T("v4")]: rec("v4", pantheon.map((s) => ({ ...s }))),
    [T("v5")]: rec("v5", []), [T("v6")]: rec("v6", []), [T("v7")]: rec("v7", [...spread, stop("Fiumicino Airport", "Fiumicino", 41.7999, 12.2462)]),
    [T("old")]: OWN({ startCity: "Vatican City", cityOrder: ["Verona", "Vatican City", "Milano"] }, [...ITALY.filter((s) => ["Milano", "Verona"].includes(s.city)), ...ITALY.filter((s) => s.city === "Roma").slice(0, 2),
      stop("Saint Peter's Square", "Vatican City", 41.9022, 12.4568, { country: "VA" }), stop("Sistine Chapel", "Vatican City", 41.9029, 12.4545, { country: "VA" })]),
    [T("own")]: OWN({ cityOrder: HER }) } });
  const P = watch(await ctx.newPage());
  await open(P, "v1"); await doImport(P, ["Saint Peter's Square", "Sistine Chapel"]); await goCity(P);
  let s = (await stored(P, "v1")).stops.filter((x) => x.country === "VA");
  ok(J(await heads(P)) === J(["Roma"]) && s.length === 2 && s.every((x) => x.city === "Roma" && x.cityWas === "Vatican City"), "10a Photon countrycode 'va' (lowercase) stops next to Roma stops: one Roma group; saved Roma with cityWas 'Vatican City'; country stays VA");
  await open(P, "v2"); await doImport(P, ["Saint Peter's Square"]); await goCity(P);
  ok(J(await heads(P)) === J(["Roma"]) && Planner.sameCityGroups([...spread, stop("x", "Vatican City", 41.9022, 12.4568, { country: "IT" })]).length === 2, "10b a Roma trip spread south-east (its centre is about 4.5 km from the Vatican) still gets one Roma group (the 4 km rule alone would not)");
  await open(P, "v3"); await doImport(P, ["Saint Peter's Square", "Sistine Chapel", "Vatican Museums"]); await goCity(P);
  s = (await stored(P, "v3")).stops;
  ok(J(await heads(P)) === J(["Vatican City"]) && s.every((x) => x.city === "Vatican City" && !("cityWas" in x)), "10c a trip with only Vatican stops stays 'Vatican City' (nothing renamed)");
  await open(P, "v4"); await doImport(P, ["Saint Peter's Square", "Sistine Chapel", "Vatican Museums"]); await goCity(P);
  ok(J(await heads(P)) === J(["Roma"]) && (await stored(P, "v4")).stops.filter((x) => x.cityWas === "Vatican City").length === 3, "10d one Roma stop and three Vatican ones: the group is still named Roma (the host city keeps its name)");
  await open(P, "v5"); await doImport(P, ["Casino de Monte-Carlo", "Beausoleil Market"]); await goCity(P);
  ok(J((await heads(P)).sort()) === J(["Beausoleil", "Monaco"]), "10e Monaco (MC) and Beausoleil (FR), 0.5 km apart, stay two cities: " + (await heads(P)).join(", "));
  await open(P, "v6"); await doImport(P, ["Rocca Guaita", "Rimini Arco"]); await goCity(P);
  ok(J((await heads(P)).sort()) === J(["City of San Marino", "Rimini"]), "10f San Marino and Rimini stay two cities");
  await open(P, "v7"); await doImport(P, ["Vatican Gardens"]); await goCity(P);
  ok(J((await heads(P)).sort()) === J(["Fiumicino", "Roma"]), "10g Fiumicino (about 20 km away) stays its own town; the Vatican joins Roma: " + (await heads(P)).join(", "));
  await open(P, "old");
  const o = await stored(P, "old");
  ok(o.startCity === "Roma" && !o.cityOrder.includes("Vatican City") && o.cityOrder.includes("Roma") && new Set(o.cityOrder).size === o.cityOrder.length && o.stops.filter((x) => x.cityWas === "Vatican City").length === 2,
    "10h saved start city and cityOrder named 'Vatican City' are renamed Roma in the same write, no duplicate: start " + o.startCity + ", order " + o.cityOrder.join(" > "));
  await open(P, "own"); await goCity(P);
  const m = await addStop(P, "Vatican Museums");
  const so = await stored(P, "own");
  ok(!m.includes("city order") && J(so.cityOrder) === J(HER) && so.stops.at(-1).city === "Roma" && so.stops.at(-1).cityWas === "Vatican City", "10i a Vatican stop added to a trip with her order joins Roma: no new row, no 'city order' sentence, order unchanged: " + m);
  await ctx.close();
  const cg = await ctxFor({ google: true, seed: { [T("g1")]: rec("g1", ITALY.filter((s) => s.city === "Roma").map((s) => ({ ...s }))) } });
  const G = watch(await cg.newPage()); await open(G, "g1"); await G.waitForFunction(() => window.google && document.querySelector("#mapNote").hidden);
  await doImport(G, ["Saint Peter's Square", "Vatican Museums"]); await goCity(G);
  const gs = (await stored(G, "g1")).stops.filter((x) => x.country === "VA");
  ok(J(await heads(G)) === J(["Roma"]) && gs.length === 2 && gs.every((x) => x.source === "google" && x.city === "Roma" && x.cityWas === "Vatican City"), "10j Google (country VA): same result, saved from the Google path");
  await cg.close();
}

// ======================================================================================================
console.log("# 11. Sizes, light and dark, contrast, keyboard only, hostile names");
// ======================================================================================================
const CONTRAST = `(sels) => {
  const cv = document.createElement("canvas"); cv.width = cv.height = 1; const g = cv.getContext("2d", { willReadFrequently: true });
  const rgba = (css) => { g.clearRect(0, 0, 1, 1); g.fillStyle = "#000"; g.fillStyle = css; g.fillRect(0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (top, bot) => { const a = top[3]; return [0, 1, 2].map((i) => top[i] * a + bot[i] * (1 - a)).concat(1); };
  const bg = (el) => { const chain = []; for (let e = el; e; e = e.parentElement) chain.push(rgba(getComputedStyle(e).backgroundColor)); let c = [255, 255, 255, 1]; if (matchMedia("(prefers-color-scheme: dark)").matches) c = rgba(getComputedStyle(document.body).backgroundColor).slice(3)[0] ? rgba(getComputedStyle(document.body).backgroundColor) : [20, 20, 20, 1];
    for (const x of chain.reverse()) c = over(x, c); return c; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  return sels.map(([sel, kind]) => { const el = document.querySelector(sel); if (!el) return [sel, null]; const cs = getComputedStyle(el); const fg = over(rgba(cs.color), bg(el));
    return [sel, +ratio(fg, bg(el)).toFixed(2), kind]; });
}`;
const HOSTILE = { img: "<img src=x onerror=window.__xss=1>", svg: "\"><svg onload=window.__xss=1>" };
{
  const PLH = planned(OWN({ cityOrder: HER }));
  const SIZES = [[160, 700], [320, 640], [390, 844], [640, 800], [1200, 800]];
  for (const [w, h] of SIZES) for (const scheme of ["light", "dark"]) {
    if ((w === 160 || w === 640) && scheme === "dark") continue;
    const ctx = await ctxFor({ seed: { [T("own")]: PLH }, size: { width: w, height: h }, scheme });
    const P = watch(await ctx.newPage()); await open(P, "own"); await goCity(P);
    const tag = `${w}px ${scheme}`;
    const lay = await P.evaluate(() => { const gr = document.getElementById("groups").getBoundingClientRect(); const bad = []; for (const el of document.querySelectorAll(".orderBtns, .orderBtn, .legNote, .orderBar, .cityHead, .orderNote, .legLink, .cityTag, .legText")) { const r = el.getBoundingClientRect(); if (r.right > Math.max(innerWidth, gr.right) + 1 || r.left < -1) bad.push(el.className); }   // at 160 px the card is already wider than the screen at HEAD (the form), so new parts are measured against it
      
      const b = [...document.querySelectorAll(".orderBtn")].map((x) => x.getBoundingClientRect()); const l = [...document.querySelectorAll(".legLink")].map((x) => x.getBoundingClientRect().height);
      const rs = document.querySelector("#orderResetBtn")?.getBoundingClientRect().height;
      return { bad, minBtn: Math.min(...b.map((r) => Math.min(r.width, r.height))), legMin: Math.min(...l), reset: rs, wide: document.documentElement.scrollWidth - innerWidth }; });
    ok(lay.bad.length === 0 && lay.minBtn >= 43.5 && lay.legMin >= 43.5 && lay.reset >= 43.5, `11a ${tag}: arrows 44x44, leg link and Reset at least 44 px high, none of the new parts runs off the screen` + (lay.bad.length ? " (off: " + [...new Set(lay.bad)] + ")" : ""));
    if (w >= 320) ok(lay.wide <= 1, `11b ${tag}: By city has no sideways scroll`);
    else console.log(`   ${tag}: page scrolls sideways by ${lay.wide}px (the add-a-stop form is known to do that at HEAD; checked in 11c)`);
    await P.screenshot({ path: join(SHOTS, `18-bycity-${w}-${scheme}.png`), fullPage: false });
    if (w === 160 || w === 320) { await P.screenshot({ path: join(SHOTS, `18-bycity-${w}-${scheme}-full.png`), fullPage: true }); }
    if (w === 160 && baseUrl) {
      const offenders = (pg) => pg.evaluate(() => { const gr = document.getElementById("groups").getBoundingClientRect(); return [...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().right > innerWidth + 1 && getComputedStyle(e).position !== "fixed" && e.getClientRects().length)
        .map((e) => ({ n: e.tagName.toLowerCase() + (e.id ? "#" + e.id : ""), beyond: !!e.closest("#groups") && e.getBoundingClientRect().right > gr.right + 1 })); });
      const mineO = await offenders(P), mine = [...new Set(mineO.map((x) => x.n))];
      const cb = await ctxFor({ seed: { [T("own")]: OWN() }, size: { width: w, height: h } }); const B = watch(await cb.newPage()); await open(B, "own", baseUrl); await goCity(B);
      const theirs = [...new Set((await offenders(B)).map((x) => x.n))], bw = await sideways(B);
      const added = mineO.filter((x) => !theirs.includes(x.n) && (x.beyond || !x.n)).map((x) => x.n);   // new parts are fine while they stay inside the (already too wide) card
      console.log(`   160 px, ${BASE}: sideways ${bw}px, offenders: ${theirs.join(", ") || "none"}`);
      console.log(`   160 px, working tree: sideways ${lay.wide}px, offenders: ${mine.join(", ") || "none"}`);
      ok(bw > 1 && added.length === 0 && lay.wide <= bw, `11c 160 px: the sideways overflow is already at ${BASE} (${bw}px), the working tree adds no new overflowing element (${added.join(", ") || "none"}) and is not worse (${lay.wide}px): pre-existing, not a blocker`);
      await cb.close();
    }
    if (w === 390 || w === 1200) {
      await P.selectOption && await goDay(P); await P.click(`#dayStrip [data-day="${"all"}"]`).catch(() => {});
      ok((await sideways(P)) <= 1 && (await P.locator("#dayView .legNote").count()) === 2, `11d ${tag}: By day with both notes, no sideways scroll`);
      await P.screenshot({ path: join(SHOTS, `18-byday-${w}-${scheme}.png`) });
      await goCity(P);
    }
    if (w === 390) {
      const c = await P.evaluate(`(${CONTRAST})(${JSON.stringify([[".legTitle"], [".legDetail"], [".legLink"], [".orderState"], [".orderNote"], [".cityTag"], ["#orderResetBtn"], [".orderBtn:not([aria-disabled])"]])})`);
      const bad = c.filter(([, r]) => r !== null && r < 4.5);
      ok(c.every(([, r]) => r !== null) && bad.length === 0, `11e ${tag}: text contrast at least 4.5:1 ` + c.map(([s, r]) => s.replace(":not([aria-disabled])", "") + " " + r).join(", "));
      await P.keyboard.press("Tab");
      const fr = await P.evaluate(() => { document.querySelector('.orderBtn:not([aria-disabled])').focus(); const cs = getComputedStyle(document.activeElement); return { style: cs.outlineStyle, w: parseFloat(cs.outlineWidth), col: cs.outlineColor }; });
      console.log(`   ${tag} focus ring: ${fr.style} ${fr.w}px ${fr.col}`);
    }
    await ctx.close();
  }
  // keyboard only
  const ctx = await ctxFor({ seed: { [T("own")]: PLH } });
  const P = watch(await ctx.newPage()); await open(P, "own"); await goCity(P);
  await P.evaluate(() => { document.activeElement.blur(); window.scrollTo(0, 0); });
  const seen = []; let firstRing = [];
  for (let i = 0; i < 90; i++) { await P.keyboard.press("Tab"); const a = await P.evaluate(() => { const e = document.activeElement; return e.classList.contains("orderBtn") ? { k: e.dataset.city + ":" + e.dataset.dir, vis: e.matches(":focus-visible"), ring: getComputedStyle(e).outlineStyle !== "none" && parseFloat(getComputedStyle(e).outlineWidth) >= 2, dis: e.getAttribute("aria-disabled") } : null; });
    if (a) { if (seen.includes(a.k)) break; seen.push(a.k); firstRing.push(a.vis && a.ring); } }   // stop when Tab wraps round
  const domOrder = await P.locator(".orderBtn").evaluateAll((l) => l.map((e) => e.dataset.city + ":" + e.dataset.dir));
  ok(J(seen) === J(domOrder) && firstRing.every(Boolean), "11f keyboard only: Tab reaches every arrow (the unavailable ones too) once, in list order, each with a visible focus ring: " + seen.length + " arrows" + (J(seen) === J(domOrder) ? "" : " | tabbed " + J(seen) + " | dom " + J(domOrder)) + " | ring " + J(firstRing));
  await btn(P, "Verona", "down").focus(); await P.keyboard.press("Enter");
  ok((await status(P)).startsWith("Moved Verona down.") && (await act(P)).city === "Verona" && (await act(P)).dir === "down", "11g Enter on an arrow moves the row and focus stays on that arrow");
  await ctx.close();
}
{ // hostile names (Bruno): in a row's main city, a satellite town and a far row; By city, By day, arrows, notes, statuses
  const evil = (l) => l.map((s) => s.city === "Sedico" ? { ...s, city: HOSTILE.img } : s.city === "Riomaggiore" ? { ...s, city: HOSTILE.svg } : s.city === "Pisa" ? { ...s, city: "<b>x</b> & 'Pisa'", name: "\"><svg onload=window.__xss=1>" } : s);
  const L = evil(ITALY.map((s) => ({ ...s })));
  const HR = OWN({}, L), plan = planned(HR, L);
  const tr = trOf(HR), mainOf = (n) => Planner.cityOrder(tr, L).find((r) => r.cities.includes(n)).city;
  const ctx = await ctxFor({ seed: { [T("evil")]: plan } });
  const P = watch(await ctx.newPage()); await P.addInitScript(() => { window.__xss = undefined; });
  await open(P, "evil"); await goCity(P);
  const clean = async (where) => { const r = await P.evaluate(() => ({ xss: window.__xss, hooks: document.querySelectorAll("[onerror],[onload]").length, imgs: document.querySelectorAll("#groups img, #dayView img, #daySetup img, #pageStatus *").length, bold: document.querySelectorAll("#groups b:not(.rowTime b), #dayView b:not(.rowTime b)").length }));
    ok(r.xss === undefined && r.hooks === 0 && r.imgs === 0 && r.bold === 0, `11h ${where}: no injected element, no onerror/onload attribute, window.__xss undefined`); };
  await clean("By city");
  const hs = await heads(P);
  ok(hs.includes(HOSTILE.img) && hs.includes(HOSTILE.svg) && hs.includes("<b>x</b> & 'Pisa'"), "11i the hostile city names show as plain text in the headings");
  const lb = await labels(P), ns = await P.locator(".orderNote").allTextContents();
  ok(lb.some((x) => x.includes(HOSTILE.img + " and Belluno")) && lb.some((x) => x.includes(HOSTILE.svg)) && lb.some((x) => x.includes("Firenze and <b>x</b> & 'Pisa'")), "11j arrow aria-labels carry the names as text (attribute stayed closed)");
  ok(ns.includes("Moves with " + HOSTILE.img) && ns.includes("Moves with Firenze"), "11k the 'Moves with' note shows the hostile name as text: " + J(ns.filter((x) => /Moves/.test(x))));
  const legs = await legsOn(P);
  ok(legs.length >= 2 && legs.some((l) => l.detail.includes(HOSTILE.svg)) && legs.every((l) => l.label.includes(l.detail.split(" to ")[0]) && /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&travelmode=transit&origin=[-\d.,]+&destination=[-\d.,]+$/.test(l.href)), "11l the leg notes show the names as text, and the link holds only coordinates (no name in the URL) " + J(legs.map((l) => [l.detail, l.label, l.href])));
  await btn(P, mainOf("Firenze"), "up").click();
  await btn(P, HOSTILE.img, "down").click();
  await btn(P, HOSTILE.svg, "up").click({ force: true });
  const stx = await status(P);
  ok(stx.length > 0 && (await P.evaluate((s) => document.getElementById("pageStatus").textContent.replace(/ /g, " ").trim() === s && !document.getElementById("pageStatus").children.length, stx)), "11m statuses with hostile names are text only: " + stx.slice(0, 80));
  await clean("By city after moves");
  const sv = await saved(P, "evil");
  ok(Array.isArray(sv) && sv.includes(HOSTILE.img) && sv.includes(HOSTILE.svg), "11n moving rows with such names works and saves them as given");
  await goDay(P); await P.click(`#dayStrip [data-day="${"all"}"]`);
  const dl = await dayLegs(P);
  ok(dl.length >= 1 && dl.some((x) => x.detail.includes("<") || x.head.includes("<")), "11o By day: notes and headings show the names: " + dl.length + " note(s)");
  await clean("By day");
  await P.evaluate(() => { document.getElementById("dayStaleNote").hidden || null; }); if (await P.isVisible("#dayStalePlan")) { await P.click("#dayStalePlan"); await P.waitForSelector("#daySetup:not([hidden])"); await clean("the setup"); }
  await P.screenshot({ path: join(SHOTS, "18-hostile-390.png"), fullPage: true });
  await ctx.close();
}

// ======================================================================================================
console.log("# 12. Spanish");
// ======================================================================================================
{
  const ES = (x) => x;
  const ctx = await ctxFor({ seed: { [T("own")]: planned(OWN()), [T("own2")]: OWN({ cityOrder: HER }) }, lang: "es" });
  const P = watch(await ctx.newPage()); await open(P, "own"); await goCity(P);
  ok(compact(await P.textContent("#orderState")) === "Las ciudades están en el orden que sugiere la app. Usa las flechas para cambiarlo.", "12a state line");
  ok(J((await labels(P)).slice(0, 6)) === J(["Mover Verona hacia arriba, 2 de 7", "Mover Verona hacia abajo, 2 de 7", "Mover Sedico y Belluno hacia arriba, 3 de 7", "Mover Sedico y Belluno hacia abajo, 3 de 7", "Mover Venezia hacia arriba, 4 de 7", "Mover Venezia hacia abajo, 4 de 7"]), "12b arrow labels, with 'y' between the cities of a row");
  ok(J(await P.locator(".orderNote").allTextContents()) === J(["Va al inicio. Cámbialo en Editar viaje.", "Se mueve con Sedico", "Se mueve con Firenze", "Va al final. Cámbialo en Editar viaje."]) && J(await P.locator(".cityTag").allTextContents()) === J(["Inicio", "Fin"]), "12c small notes and tags");
  await btn(P, "Verona", "up").click({ force: true });
  ok((await status(P)) === "Verona no puede ir antes de Milano. Es tu ciudad de inicio.", "12d blocked up: " + (await status(P)));
  await btn(P, "Firenze", "down").click({ force: true });
  ok((await status(P)) === "Firenze no puede ir después de Roma. Es tu ciudad de fin.", "12e blocked down: " + (await status(P)));
  await btn(P, "Firenze", "up").click();
  ok((await status(P)) === "Moviste Firenze y Pisa hacia arriba. Ahora está en la posición 5 de 7. Tus días mantienen el orden anterior hasta que los planifiques de nuevo.", "12f move with a plan: " + (await status(P)));
  ok(compact(await P.textContent("#orderState")) === "Las ciudades están en tu orden." && (await P.textContent("#orderResetBtn")).trim() === "Volver al orden sugerido", "12g 'in your order' line and Reset");
  const L = await legsOn(P);
  ok(L[0].title === "Día de viaje largo, revisa los horarios de tren" && L[0].detail === "De Firenze a Riomaggiore · unos 130 km en línea recta." && L[0].linkText === "Ver rutas en Google Maps ↗" && L[0].label === "Ver rutas en Google Maps, de Firenze a Riomaggiore (se abre en una pestaña nueva)", "12h leg note: " + L[0].detail);
  await P.click("#orderResetBtn");
  ok((await status(P)) === "Volviste al orden sugerido." && compact(await P.textContent("#orderState")) === "Volviste al orden sugerido." && (await P.textContent("#orderUndoBtn")).trim() === "Deshacer", "12i Reset and Undo line");
  await P.click("#orderUndoBtn");
  ok((await status(P)).startsWith("Tu orden de ciudades volvió."), "12j Undo (plus the plan sentence, since her order is behind the plan again): " + (await status(P)));
  await goDay(P);
  ok(compact(await P.textContent("#dayStaleNote p")).startsWith("Tus días aún no siguen el orden de tus ciudades. Planifica los días de nuevo para arreglarlo. Las horas fijas se quedan en sus días."), "12k By day notice");
  await P.click("#dayStalePlan"); await P.waitForSelector("#daySetup:not([hidden])");
  ok(/Cambiar orden/.test(await P.textContent("#daySetupOrderBtn")) && (await P.getAttribute("#daySetupOrderBtn", "aria-label")) === "Cambiar el orden de las ciudades" && compact(await P.textContent("#daySetupEndsText")).endsWith("Las ciudades están en tu orden."), "12l setup line and button: " + compact(await P.textContent("#daySetupEndsText")));
  await open(P, "own2"); await goCity(P);
  const m1 = await addStop(P, "Torino Mole");
  ok(m1.includes("Se añadió Torino a tu orden de ciudades."), "12m new city: " + m1);
  const m2 = await doImport(P, ["Napoli Centro", "Genova Porto Antico"]);
  ok(m2.includes("Se añadieron 2 ciudades nuevas a tu orden de ciudades. Revísalo en Por ciudad."), "12n two new cities: " + m2);
  await P.click("#editTripBtn");
  ok(compact(await P.textContent("#tripCitiesKeeps")) === "Se mantiene tu orden de ciudades. La ciudad de inicio va primero y la de fin al final.", "12o sheet line");
  await P.click("#tripCancel");
  await P.screenshot({ path: join(SHOTS, "18-es-390.png"), fullPage: true });
  await ctx.close();
}

// ======================================================================================================
console.log("# 13. A Japan trip (nothing Italy-specific)");
// ======================================================================================================
for (const [label, names] of [["Latin names", ["Tokyo", "Kanazawa", "Kyoto", "Nara", "Hiroshima", "Osaka"]], ["Japanese script", ["東京", "金沢", "京都", "奈良", "広島", "大阪"]]]) {
  const jp = JAPAN({}, names), tr = trOf(jp), rows = Planner.cityOrder(tr, jp.stops);
  const ctx = await ctxFor({ seed: { [T("jp")]: jp } });
  const P = watch(await ctx.newPage()); await open(P, "jp"); await goCity(P);
  const mov = rows.filter((r) => !r.start && !r.end);
  ok(J((await heads(P)).filter((h) => rows.some((r) => r.city === h))) === J(rows.map((r) => r.city)) && (await P.locator(".orderBtn").count()) === mov.length * 2 && rows[0].city === names[0] && rows.at(-1).city === names[5],
    `13a ${label}: ${rows.length} rows, ${names[0]} first and ${names[5]} last, arrows on the ${mov.length} movable ones: ` + rows.map((r) => r.city).join(" > "));
  const L = await legsOn(P), exp = legSig(tr, jp.stops);
  ok(J(await pageLegSig(P)) === J(exp) && exp.length >= 1 && L.every((l) => /travelmode=transit/.test(l.href)), `13b ${label}: long-leg notes match the planner: ` + exp.join(" | "));
  const first = mov[0].city, mv = Planner.moveCity(tr, jp.stops, first, "down");
  await btn(P, first, "down").click();
  ok(J(await saved(P, "jp")) === J(mv.names) && (await status(P)).startsWith(`Moved ${Planner.cityOrder(tr, jp.stops).find((r) => r.cities.includes(first)).cities.join(" and ")} down.`), `13c ${label}: moving ${first} down saves what the planner says: ` + (await status(P)));
  const txt = await P.textContent("#groups");
  ok(!/Ital|Roma|Milano|Firenze/.test(txt), "13d nothing Italian in the Japan trip's page");
  await goDay(P);
  await P.waitForSelector("#daySetup:not([hidden])"); await P.click("#planDaysBtn"); await P.waitForSelector("#dayView:not([hidden])");
  const pj = await stored(P, "jp");
  ok(J(seqOf(pj.days).filter((c) => pj.days.some((d) => d.city === c))) === J((await saved(P, "jp")).filter((c) => pj.days.some((d) => d.city === c))) && pj.days[0].city === names[0] && pj.days.at(-1).city === names[5], `13e ${label}: Plan my days follows her order: ` + seqOf(pj.days).join(">"));
  if (label === "Latin names") await P.screenshot({ path: join(SHOTS, "18-japan-390.png"), fullPage: true });
  await ctx.close();
}
baseServer?.close();

// ---------------------------------------------------------------------------------------------------
ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.join("; ") : ""));
ok(consoleErrs.length === 0, "no console errors" + (consoleErrs.length ? ": " + consoleErrs.slice(0, 3).join("; ") : ""));
console.log("screenshots in", SHOTS);
await browser.close(); server.close();
done();
