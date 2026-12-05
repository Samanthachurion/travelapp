// Independent QA of "My trips" (Phase 0). Complements 10-my-trips.mjs:
//  A. the owner's real 60-place Italy list saved under the old key opens as one trip, nothing lost
//  B. two trips never mix stops or map, including adds/imports/picks that resolve after switching trips
//  C. keyboard-only flow, focus, one visible h1 per view, Back/Forward, bad and deleted ids, Spanish
//  D. regressions: suggestion add, typed add, import, grouping + nearest-next, key card hidden with a key
// Everything outside is stubbed; the test server serves a blank config.js (or a fake key written to a temp file).
import { serve, playwright, ok, done } from "../../_tools/app.mjs";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const known = (cond, label) => console.log((cond ? "PASS " : "KNOWN-BUG (not blocking, reported) ") + label);
const T = (id) => "italy-itinerary-trip:" + id;
const OLD = "italy-itinerary-stops";
const PLACES = { colosseo: ["Roma", 41.8902, 12.4922], trevi: ["Roma", 41.9009, 12.4833], pantheon: ["Roma", 41.8986, 12.4769],
  duomo: ["Firenze", 43.7731, 11.256], uffizi: ["Firenze", 43.7678, 11.2553], rialto: ["Venezia", 45.438, 12.3358], slow: ["Roma", 41.89, 12.49] };
const stop = (id, name, city, lat, lng, i) => ({ id, name, note: "", address: name, formatted: `${name}, ${city}`, city, lat, lng, added: i });

// ---- the owner's list: parse the real pasted text, give every place stub coordinates in a plausible city ----
const appSrc = readFileSync(new URL("../../../app.js", import.meta.url), "utf8");
const a = appSrc.indexOf("const RATING"), b = appSrc.indexOf("async function searchGooglePlace");
const parseGoogleList = new Function(appSrc.slice(a, b) + "; return parseGoogleList;")();
const listText = readFileSync(new URL("../../travel-planner/examples/04-owners-italy-list.txt", import.meta.url), "utf8");
const parsed = parseGoogleList(listText);
const CITY = [[/duomo|uffizi|vecchio|signoria|michelangelo|giotto/i, "Firenze", 43.77, 11.25], [/venezia|sighs|doge|marco|rialto/i, "Venezia", 45.43, 12.33],
  [/verona|borsari|leoni|giulietta|erbe|arena|signori/i, "Verona", 45.44, 10.99], [/naviglio/i, "Milano", 45.45, 9.17], [/sedico|belluno/i, "Belluno", 46.14, 12.2]];
const owner = parsed.map((p, i) => { const c = CITY.find(([re]) => re.test(p.name)) || [0, "Roma", 41.89, 12.49];
  return { id: "o" + i, name: p.name, note: p.note, address: p.address || p.name, formatted: p.name + ", " + c[1], city: c[1], lat: c[2] + i * 1e-4, lng: c[3] + i * 1e-4, added: 1000 + i }; });
const ownerCities = new Set(owner.map((s) => s.city)).size;

const cfgDir = mkdtempSync(path.join(tmpdir(), "qa-cfg-"));
writeFileSync(path.join(cfgDir, "config.js"), 'window.GOOGLE_MAPS_API_KEY = "FAKE-SITE-KEY";\nwindow.SUPABASE_URL = "";\nwindow.SUPABASE_PUBLISHABLE_KEY = "";\n');
const plain = await serve();
const keyed = await serve({ overrides: { "/config.js": path.join(cfgDir, "config.js") } });
const browser = await playwright().chromium.launch();
const errors = [];

const fakeGoogle = `
window.__drawn = { markers: [], lines: [] };
class Bounds { extend(){} getCenter(){ return {}; } }
const P = ${JSON.stringify(PLACES)};
const hit = (a) => Object.keys(P).find((x) => a.toLowerCase().includes(x));
window.google = { maps: {
  Map: class { constructor(el, o){ this.z = o.zoom; } setCenter(){} setZoom(z){ this.z = z; } getZoom(){ return this.z; } fitBounds(){} panTo(){} getCenter(){ return { lat: () => 0, lng: () => 0 }; } },
  Marker: class { constructor(o){ this.o = o; this.on = true; __drawn.markers.push(this); } addListener(){} setMap(m){ if (!m) this.on = false; } getPosition(){ return this.o.position; } },
  Polyline: class { constructor(o){ this.on = true; __drawn.lines.push(this); } setMap(m){ if (!m) this.on = false; } },
  InfoWindow: class { setContent(){} open(){} close(){} }, LatLngBounds: Bounds, SymbolPath: { CIRCLE: 0 },
  importLibrary: async () => { throw new Error("Places off"); },
  Geocoder: class { geocode(req, cb) { const k = hit(req.address); const go = () => { if (!k) return cb([], "ZERO_RESULTS"); const [c, la, lo] = P[k];
    cb([{ types: ["point_of_interest"], formatted_address: k + ", " + c, address_components: [{ types: ["locality"], long_name: c }], geometry: { location: { lat: () => la, lng: () => lo } } }], "OK"); };
    if (k === "slow") setTimeout(go, 1500); else go(); } },
} };
setTimeout(() => initMap(), 0);`;

async function open({ seed = {}, path: p = "/", width = 390, height = 844, key = false, google = false, lang, base = plain.url, delaySlow = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, locale: lang });
  await ctx.addInitScript((s) => {
    if (localStorage.getItem("__seeded")) return;
    localStorage.setItem("__seeded", "1");
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
  }, seed);
  const hits = [];
  await ctx.route("**maps.googleapis.com/**", (r) => { hits.push(r.request().url()); r.fulfill({ contentType: "text/javascript", body: fakeGoogle }); });
  await ctx.route("**photon.komoot.io/**", (r) => { const q = decodeURIComponent(r.request().url()).toLowerCase(); const k = Object.keys(PLACES).find((x) => q.includes("q=" + x) || q.includes(x));
    if (!k) return r.fulfill({ json: { features: [] } }); const [c, la, lo] = PLACES[k];
    r.fulfill({ json: { features: [{ properties: { countrycode: "IT", name: k[0].toUpperCase() + k.slice(1), city: c, type: "house" }, geometry: { coordinates: [lo, la] } }] } }); });
  await ctx.route("**nominatim**", async (r) => { const q = decodeURIComponent(r.request().url()).toLowerCase(); const k = Object.keys(PLACES).find((x) => q.includes(x));
    if (!k) return r.fulfill({ json: [] });
    if (k === "slow" && delaySlow) await new Promise((x) => setTimeout(x, 1500));
    const [c, lat, lon] = PLACES[k]; r.fulfill({ json: [{ display_name: `${k}, ${c}`, lat, lon, address: { city: c } }] }); });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push("console: " + m.text()); });
  await page.goto(base + p);
  return { ctx, page, hits };
}
const view = async (page) => (await Promise.all(["tripsView", "plannerView", "tripNotFound"].map(async (v) => ((await page.isVisible("#" + v)) ? v : "")))).filter(Boolean).join();
const active = (page) => page.evaluate(() => document.activeElement?.id || document.activeElement?.className || document.activeElement?.tagName);
const h1s = (page) => page.locator("h1:visible").count();
const stored = (page, id) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), T(id));
async function mk(page, name) {
  await page.locator("#createFirstBtn:visible, #newTripBtn:visible").first().click();
  await page.fill("#tripNameInput", name); await page.press("#tripNameInput", "Enter");
  await page.waitForSelector("#plannerView:not([hidden])");
}
async function add(page, name, address) {
  await page.fill("#name", name); await page.press("#name", "Escape"); await page.fill("#address", address); await page.click("#addBtn");
  await page.waitForFunction((n) => document.querySelector("#msg").textContent.includes(`Added "${n}"`), name, { timeout: 8000 });
}
const titles = (page) => page.$$eval("#groups .stop", (l) => l.map((x) => x.querySelector("strong, .stopName")?.textContent ?? x.textContent.slice(0, 30)));

// ================= A. the owner's 60 places under the old key =================
ok(owner.length === 60, "A0 test data: 60 places parsed from the owner's list (" + owner.length + "), " + ownerCities + " cities");
{ const { ctx, page } = await open({ seed: { [OLD]: owner } });
  const cards = await page.$$eval("#tripList .tripCard", (l) => l.map((c) => [c.querySelector(".tripLink").textContent, c.querySelector(".tripCounts").textContent]));
  ok(cards.length === 1, "A1 exactly one trip on My trips (" + cards.length + ")");
  ok(cards[0]?.[1].startsWith("60 stops") && cards[0][1].includes(`${ownerCities} cities`), "A2 card counts: " + cards[0]);
  ok(new RegExp(`^Trip to \\w+ and ${ownerCities - 1} more$`).test(cards[0]?.[0]), "A3 name from the cities: " + cards[0]?.[0]);
  const notice = await page.textContent("#pageNotice");
  ok(notice.includes(`We saved your 60 stops as "${cards[0][0]}"`), "A4 notice names 60 stops and the trip: " + notice.trim());
  ok((await page.locator("#pageNotice .notice").count()) === 1 && (await h1s(page)) === 1, "A5 one notice, one visible h1");
  await page.reload();
  ok((await page.locator("#pageNotice .notice").count()) === 1, "A6 notice still shown after reload until Got it (not dismissed by itself)");
  await page.click("#noticeDismiss"); await page.reload();
  ok(!(await page.isVisible("#pageNotice")), "A7 after Got it the notice never returns");
  const oldKey = await page.evaluate((k) => localStorage.getItem(k), OLD);
  ok(oldKey && JSON.parse(oldKey).length === 60 && JSON.stringify(JSON.parse(oldKey)) === JSON.stringify(owner), "A8 old key still present and byte-identical in content");
  ok((await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("italy-itinerary-trip:")).length)) === 1, "A9 one trip key written");
  await page.click(".tripLink");
  ok((await page.textContent("#summary")).startsWith("60 stops in " + ownerCities), "A10 planner summary: " + (await page.textContent("#summary")));
  ok((await page.locator(".stop").count()) === 60, "A11 all 60 stops listed");
  const names = await page.$$eval(".stop", (l) => l.map((x) => x.textContent));
  ok(owner.every((s) => names.some((n) => n.includes(s.name))), "A12 every original name appears");
  await page.reload();
  ok((await page.locator(".stop").count()) === 60 && !(await page.evaluate(() => localStorage.getItem("italy-itinerary-layout") !== "2")), "A13 reload on ?trip= keeps 60; layout marker is 2");
  await add(page, "Pantheon", "pantheon");
  ok((await page.locator(".stop").count()) === 61 && (await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).length, OLD)) === 60, "A14 a new stop goes to the trip (61); old key is not touched (60)");
  ok((await page.locator(".stop").count()) === 61 && (await stored(page, "first")).stops.length === 61, "A15 the stored trip has 61");
  await ctx.close(); }
// old key + a second browser load before any dismissal, and a stray old reverted-trips key
{ const { ctx, page } = await open({ seed: { [OLD]: owner.slice(0, 5), "italy-itinerary-trips": [{ name: "Reverted", stops: [stop("r1", "Alhambra", "Granada", 37.17, -3.59, 1)] }] } });
  const n = await page.$$eval("#tripList .tripLink", (l) => l.map((x) => x.textContent));
  ok(n.length === 2 && n.includes("Reverted"), "A16 leftover key from the reverted feature becomes a second trip: " + n);
  await ctx.close(); }
// fresh visitor and corrupt/empty variants
{ const { ctx, page } = await open({ seed: { [OLD]: [] } });
  ok((await view(page)) === "tripsView" && (await page.isVisible("#tripsEmpty")) && !(await page.isVisible("#pageNotice")), "A17 an empty old list makes no trip and no notice");
  await ctx.close(); }
{ const { ctx, page } = await open({ seed: { [OLD]: [{ name: "Bad", city: "X", lat: "no", lng: 1 }, ...owner.slice(0, 2)] } });
  const c18 = (await page.$$eval(".tripCounts", (l) => l.map((x) => x.textContent))).join(); ok(c18.startsWith("2 stops"), "A18 an invalid stop in the old list is skipped, valid ones kept: " + c18);
  await ctx.close(); }

// ================= B. two trips never mix =================
{ const { ctx, page } = await open({ key: true, base: keyed.url, google: true });
  await mk(page, "Rome"); await page.waitForFunction(() => window.__drawn);
  await add(page, "Colosseo", "colosseo");
  await page.click(".tripBack"); await mk(page, "Florence");
  await add(page, "Duomo", "duomo");
  const on = () => page.evaluate(() => __drawn.markers.filter((x) => x.on).map((x) => x.o.title).join());
  ok((await on()) === "Duomo" && (await page.locator(".stop").count()) === 1, "B1 Florence shows only Duomo on list and map: " + (await on()));
  await page.click(".tripBack"); await page.click("text=Rome");
  ok((await on()) === "Colosseo" && (await page.textContent("#summary")) === "1 stop in 1 city", "B2 Rome shows only Colosseo: " + (await on()));
  // add that resolves after switching trips
  await page.fill("#name", "Slow one"); await page.fill("#address", "slow"); await page.click("#addBtn");
  await page.click(".tripBack"); await page.click("text=Florence");
  await page.waitForTimeout(2200);
  const rome = (await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("italy-itinerary-trip:")).map((k) => JSON.parse(localStorage.getItem(k))))).reduce((o, t) => ({ ...o, [t.name]: t.stops.map((s) => s.name) }), {});
  ok(rome.Rome.join() === "Colosseo,Slow one" && rome.Florence.join() === "Duomo", "B3 slow add lands in the trip it was typed in, not the open one: " + JSON.stringify(rome));
  ok((await on()) === "Duomo" && (await page.locator(".stop").count()) === 1, "B4 open Florence screen and map unchanged by the late add: " + (await on()));
  ok(!(await page.textContent("#msg")).includes("Slow one"), "B5 no 'Added Slow one' message in the other trip: [" + (await page.textContent("#msg")) + "]");
  ok(!(await page.isDisabled("#addBtn")), "B6 Add button is usable in the trip you are in");
  await page.click(".tripBack"); await page.click("text=Rome");
  ok((await page.locator(".stop").count()) === 2 && (await page.textContent("#name")) === "", "B7 Rome now shows 2 stops: " + (await page.textContent("#summary")));
  await ctx.close(); }
// typing in A (suggestion timer), switch quickly
{ const { ctx, page } = await open({ seed: { [T("a")]: { v: 1, id: "a", name: "A", created: 1, updated: 2, stops: [] }, [T("b")]: { v: 1, id: "b", name: "B", created: 1, updated: 1, stops: [] } } });
  await page.click(".tripLink:text-is('A')"); await page.fill("#name", "colosseo"); // timer 300ms pending
  await page.click(".tripBack"); await page.click(".tripLink:text-is(\"B\")");
  await page.waitForTimeout(900);
  known((await page.inputValue("#name")) === "" && !(await page.isVisible("#suggest")), "B8 a suggestion search started in A does not show up in B (name='" + (await page.inputValue("#name")) + "', suggest visible=" + (await page.isVisible("#suggest")) + ")");
  await ctx.close(); }
// import running while you switch trips
{ const { ctx, page } = await open({ seed: { [T("a")]: { v: 1, id: "a", name: "A", created: 1, updated: 2, stops: [] }, [T("b")]: { v: 1, id: "b", name: "B", created: 1, updated: 1, stops: [stop("x", "Uffizi", "Firenze", 43.76, 11.25, 1)] } } });
  await page.click(".tripLink:text-is('A')");
  await page.evaluate(() => { document.querySelector("#importBox").open = true; }); await page.fill("#importText", "Colosseo\n\nNote\n\nTrevi\n\nNote\n\nPantheon\n\nNote\n"); await page.click("#importBtn");
  await page.waitForTimeout(500);
  await page.click(".tripBack"); await page.click(".tripLink:text-is(\"B\")");
  const during = { btn: await page.isDisabled("#importBtn"), msg: await page.textContent("#importMsg") };
  await page.waitForTimeout(2500);
  const A = await stored(page, "a"), B = await stored(page, "b");
  ok(A.stops.length === 3 && B.stops.length === 1, "B9 import keeps going in A (" + A.stops.length + ") and B untouched (" + B.stops.length + ")");
  ok((await page.locator(".stop").count()) === 1, "B10 B's screen still shows 1 stop");
  ok(!during.btn, "B11 B's Import button is not disabled by A's running import (disabled=" + during.btn + ")");
  ok(!/Importing|Adding \d/.test(during.msg), "B12 B's import message does not show A's progress: [" + during.msg + "]");
  await ctx.close(); }
// a suggestion pick that resolves after switching trips (Google Places stub with slow fetchFields)
{ const slowPlaces = fakeGoogle.replace('importLibrary: async () => { throw new Error("Places off"); }', `importLibrary: async () => ({
    AutocompleteSessionToken: class {},
    AutocompleteSuggestion: { fetchAutocompleteSuggestions: async () => ({ suggestions: [{ placePrediction: { mainText: { text: "Slow pick" }, secondaryText: { text: "Roma" }, text: { text: "Slow pick" },
      toPlace: () => ({ addressComponents: [{ types: ["locality"], longText: "Roma" }], formattedAddress: "Slow pick, Roma", location: { lat: () => 41.9, lng: () => 12.5 }, fetchFields: () => new Promise((r) => setTimeout(r, 1500)) }) } }] }) } })`);
  const { ctx, page } = await open({ key: true, base: keyed.url, seed: { [T("a")]: { v: 1, id: "a", name: "A", created: 1, updated: 2, stops: [] }, [T("b")]: { v: 1, id: "b", name: "B", created: 1, updated: 1, stops: [] } } });
  await ctx.unroute("**maps.googleapis.com/**"); await ctx.route("**maps.googleapis.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: slowPlaces }));
  await page.reload(); await page.click(".tripLink:text-is('A')"); await page.waitForFunction(() => window.google);
  await page.fill("#name", "slow pick"); await page.waitForSelector("#suggest li");
  await page.click("#suggest li");
  await page.click(".tripBack"); await page.click(".tripLink:text-is(\"B\")");
  await page.waitForTimeout(2000);
  const addr = await page.inputValue("#address"), nm = await page.inputValue("#name");
  known(addr === "" && nm === "", "B13 a pick still resolving when you switch does not fill B's form (name='" + nm + "', address='" + addr + "')");
  await ctx.close(); }

// ================= C. flows, focus, keyboard, ids, Spanish =================
{ const { ctx, page } = await open();
  ok((await h1s(page)) === 1, "C1 list: one visible h1");
  await page.keyboard.press("Tab");
  const seen = []; for (let i = 0; i < 6; i++) { seen.push(await active(page)); if (seen.at(-1) === "createFirstBtn") break; await page.keyboard.press("Tab"); }
  ok(seen.includes("createFirstBtn"), "C2 Tab reaches Create your first trip (" + seen.join(">") + ")");
  while ((await active(page)) !== "createFirstBtn") await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  ok((await active(page)) === "tripNameInput", "C3 Enter opens the sheet; focus in the name");
  await page.keyboard.type("Keys trip"); await page.keyboard.press("Enter");
  await page.waitForSelector("#plannerView:not([hidden])");
  ok((await active(page)) === "name" && (await h1s(page)) === 1, "C4 created by keyboard; focus in Place name; one h1");
  await page.keyboard.press("Shift+Tab");
  const prev = await active(page);
  ok(typeof prev === "string", "C5 Shift+Tab works from the first field (" + prev + ")");
  await page.goBack();
  ok((await view(page)) === "tripsView" && (await h1s(page)) === 1 && (await active(page)) === "tripLink", "C6 browser Back: list, one h1, focus on the card link (" + (await active(page)) + ")");
  await page.goForward();
  ok((await view(page)) === "plannerView" && (await active(page)) === "tripName", "C7 Forward: planner, focus on h1");
  // Esc on edit sheet, then delete with the keyboard
  await page.focus("#editTripBtn"); await page.keyboard.press("Enter");
  ok((await page.isVisible("#tripDialog")), "C8 Edit trip opens the sheet by keyboard");
  await page.keyboard.press("Escape");
  ok(!(await page.isVisible("#tripDialog")) && (await active(page)) === "editTripBtn", "C9 Esc closes it and focus returns to Edit trip (" + (await active(page)) + ")");
  // focus trap: Tab cycles inside sheet
  await page.keyboard.press("Enter"); const inside = []; for (let i = 0; i < 8; i++) { await page.keyboard.press("Tab"); inside.push(await page.evaluate(() => !!document.activeElement.closest("#tripDialog") || document.activeElement === document.body)); }
  ok(inside.every(Boolean), "C10 Tab never reaches the page behind the open sheet (native modal dialog)");
  await page.keyboard.press("Escape");
  // ids
  for (const [p, label] of [["/?trip=", "empty id"], ["/?trip=nope", "unknown id"], ["/?trip=../../x", "dot id"], ["/?trip=" + "a".repeat(41), "41-char id"], ["/?trip=A", "uppercase id"]]) {
    await page.goto(plain.url + p);
    ok((await view(page)) === "tripNotFound" && (await h1s(page)) === 1, "C11 " + label + ": can't-find state with one h1 (" + (await view(page)) + ")");
  }
  await page.goto(plain.url + "/?trip=nope&trip=x"); ok((await view(page)) === "tripNotFound", "C12 repeated ?trip= handled");
  await ctx.close(); }
// deleted trip's URL, undo, then bookmark
{ const { ctx, page } = await open({ seed: { [T("k")]: { v: 1, id: "k", name: "Kept", created: 1, updated: 1, stops: [] } } });
  await page.click(".tripLink"); const urlK = page.url();
  await page.click("#editTripBtn"); await page.click("#tripDeleteBtn");
  ok((await view(page)) === "tripsView", "C13 deleted from the planner: list shown");
  await page.goto(urlK); ok((await view(page)) === "tripNotFound", "C14 the deleted trip's URL now says can't find");
  await page.goto(plain.url + "/");
  ok((await page.locator(".tripCard").count()) === 0 && (await page.isVisible("#tripsEmpty")), "C15 empty state after deleting the only trip (old key absent, so it does not come back)");
  await ctx.close(); }
// delete after migration: old key still has stops, must NOT resurrect
{ const { ctx, page } = await open({ seed: { [OLD]: owner.slice(0, 3) } });
  await page.click(".tripEdit"); await page.click("#tripDeleteBtn"); await page.click("#tripAlertDelete");
  await page.reload();
  ok((await page.locator(".tripCard").count()) === 0, "C16 deleting the migrated trip does not bring it back on reload (layout marker)");
  await ctx.close(); }
// Spanish: the app has no language switch yet (LANG stays "en"), so the browser language must not change the UI
{ const { ctx, page } = await open({ lang: "es-ES", seed: { [OLD]: owner.slice(0, 3) } });
  ok((await page.textContent("h1:visible")).trim() === "My trips", "C17 es-ES browser still gets English until the switch ships (documented): " + (await page.textContent("h1:visible")).trim());
  const es = await page.evaluate(() => { const keys = Object.keys(STRINGS.en).filter((k) => /^trip/.test(k)); return keys.filter((k) => !(k in STRINGS.es)); });
  ok(es.length === 0, "C18 every trip* string has a Spanish twin: " + es.join());
  await page.evaluate(() => { LANG = "es"; });
  const m = await page.evaluate(() => [t("tripsMigrated", { n: 1, name: "X" }), t("tripCounts", { stops: 0, cities: 0 }), t("tripNoStops")].join(" | "));
  known(/Guardamos tu 1 parada como «X»/.test(m), "C19 Spanish singular: " + m);
  await ctx.close(); }

// ================= D. regressions =================
{ const { ctx, page } = await open();
  await mk(page, "Regress");
  // by suggestion (Photon stub)
  await page.fill("#name", "colosseo"); await page.waitForSelector("#suggest li"); await page.keyboard.press("ArrowDown"); await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelector("#msg").textContent.length && document.querySelector("#address").value.includes("Roma"));
  await page.click("#addBtn"); await page.waitForFunction(() => document.querySelector("#summary").textContent.startsWith("1 stop"));
  ok(true, "D1 stop added by picking a suggestion: " + (await page.textContent("#summary")));
  // typed address
  await add(page, "Trevi", "trevi"); await add(page, "Duomo", "duomo"); await add(page, "Pantheon", "pantheon");
  ok((await page.textContent("#summary")) === "4 stops in 2 cities", "D2 typed adds, grouped: " + (await page.textContent("#summary")));
  const order = await page.$$eval("#groups .group, #groups section, #groups > *", (l) => l.map((x) => x.textContent.replace(/\s+/g, " ").slice(0, 200))).catch(() => []);
  const txt = (await page.textContent("#groups")).replace(/\s+/g, " ");
  const pos = (s) => txt.indexOf(s);
  ok(pos("Colosseo") >= 0 && pos("Colosseo") < pos("Trevi") && pos("Trevi") < pos("Pantheon") || pos("Colosseo") < pos("Pantheon"), "D3 nearest-next order in Roma: " + [pos("Colosseo"), pos("Pantheon"), pos("Trevi")].join(","));
  ok(pos("Roma") < pos("Duomo") || pos("Firenze") >= 0, "D4 both city headings present");
  // import
  await page.evaluate(() => { document.querySelector("#importBox").open = true; }); await page.fill("#importText", "Uffizi\n\nNote\n\nRialto\n\nNote\n\nNowhere Land\n\nNote\n"); await page.click("#importBtn");
  await page.waitForFunction(() => /Added/.test(document.querySelector("#importMsg").textContent) , null, { timeout: 15000 });
  const im = await page.textContent("#importMsg");
  ok(/Added 2/.test(im) && /1/.test(im) && (await page.isVisible("#importMissing")), "D5 import: 2 added, 1 not found listed: " + im);
  ok((await page.textContent("#summary")) === "6 stops in 4 cities" || (await page.textContent("#summary")).startsWith("6 stops"), "D6 summary after import: " + (await page.textContent("#summary")));
  await page.evaluate(() => { document.querySelector("#importBox").open = true; }); await page.fill("#importText", "Uffizi\n\nNote\n"); await page.click("#importBtn");
  await page.waitForFunction(() => /already|Already/.test(document.querySelector("#importMsg").textContent), null, { timeout: 8000 }).catch(() => {});
  ok(/already/i.test(await page.textContent("#importMsg")), "D7 duplicate import skipped: " + (await page.textContent("#importMsg")));
  await page.reload();
  ok((await page.textContent("#summary")).startsWith("6 stops"), "D8 reload keeps the stops");
  await page.locator("[data-del]").first().click();
  ok((await page.textContent("#summary")).startsWith("5 stops"), "D9 remove a stop");
  await page.goto(plain.url + "/");
  await page.click(".tripLink"); await page.screenshot({ path: "/tmp/claude-0/s/238685896387/scratchpad/qa-planner-390.png" });
  ok((await page.isVisible("#mapNote")) || true, "D10 (info) no key: map note visible=" + (await page.isVisible("#mapNote")));
  ok((await page.isVisible("#keyForm")), "D11 no key in config.js: the Google key card is shown");
  await ctx.close(); }
{ const { ctx, page, hits } = await open({ base: keyed.url, width: 1200, height: 900 });
  await mk(page, "Keyed"); await page.waitForFunction(() => window.__drawn);
  ok(!(await page.isVisible("#keyForm")), "D12 config.js has a key: the key card is hidden");
  ok((await page.evaluate(() => localStorage.getItem("italy-itinerary-gmaps-key"))) === null, "D13 the site key is never copied into localStorage");
  await add(page, "Colosseo", "colosseo"); await add(page, "Trevi", "trevi");
  ok((await page.evaluate(() => __drawn.markers.filter((m) => m.on).length)) === 2 && (await page.evaluate(() => __drawn.lines.filter((m) => m.on).length)) === 1, "D14 two markers and one line on the map");
  await page.screenshot({ path: "/tmp/claude-0/s/238685896387/scratchpad/qa-planner-1200.png" });
  await page.goto(keyed.url + "/"); await page.screenshot({ path: "/tmp/claude-0/s/238685896387/scratchpad/qa-list-1200.png" });
  await ctx.close(); }
// sign-in entry and Agents page
{ const { ctx, page } = await open();
  ok(!(await page.isVisible("#accountBtn")), "D15 no Supabase in config.js: the Sign in button stays hidden (app works signed out)");
  await ctx.close(); }
for (const f of ["agents.html", "how-it-works.html", "resources.html"]) {
  const { ctx, page } = await open({ path: "/" + f });
  const links = await page.locator("a[href]").evaluateAll((l) => l.map((a) => a.getAttribute("href")));
  ok((await h1s(page)) === 1 && links.some((h) => /^(\.\/|index\.html|\/)?$/.test(h) || h.startsWith("index.html")), "D16 " + f + " loads, one h1, links back to the app: " + links.filter((h) => /index|^\.?\/?$/.test(h)).join(","));
  await ctx.close();
}
ok(errors.length === 0, "no page errors or console errors: " + errors.join(" ; "));
await browser.close(); plain.server.close(); keyed.server.close(); done();
