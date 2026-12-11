// My trips (Phase 0): the trips list, the planner for one trip, create / rename / delete with Undo, the router
// (Back, Forward, reload, bookmarks, unknown ids, other query parameters), migration of an old saved list,
// lazy Google Maps loading, a clean map when switching trips, a newer-format trip, a full storage, another tab
// deleting the open trip, and the layout at 390px and 1200px. Photon, Nominatim and Google are stubbed; the test
// server serves a blank config.js, so no real key or network is ever used.
import { serve, playwright, ok, done } from "../../_tools/app.mjs";

const PLACES = { colosseo: ["Roma", 41.8902, 12.4922], trevi: ["Roma", 41.9009, 12.4833], duomo: ["Firenze", 43.7731, 11.256] };
const fakeGoogle = `
window.__drawn = { markers: [], lines: [] };
class Bounds { extend(){} getCenter(){ return {}; } }
window.google = { maps: {
  Map: class { constructor(el, o){ this.z = o.zoom; } setCenter(){} setZoom(z){ this.z = z; } getZoom(){ return this.z; } fitBounds(){} panTo(){} },
  Marker: class { constructor(o){ this.o = o; this.on = true; __drawn.markers.push(this); } addListener(){} setMap(m){ if (!m) this.on = false; } getPosition(){ return this.o.position; } },
  Polyline: class { constructor(o){ this.on = true; __drawn.lines.push(this); } setMap(m){ if (!m) this.on = false; } },
  InfoWindow: class { setContent(){} open(){} close(){} }, LatLngBounds: Bounds, SymbolPath: { CIRCLE: 0 },
  importLibrary: async () => { throw new Error("Places off in this test"); },
  Geocoder: class { geocode(req, cb) { const P = ${JSON.stringify(PLACES)}; const k = Object.keys(P).find((x) => req.address.toLowerCase().includes(x));
    if (!k) return cb([], "ZERO_RESULTS"); const [c, la, lo] = P[k];
    cb([{ types: ["point_of_interest"], formatted_address: k + ", " + c, address_components: [{ types: ["locality"], long_name: c }], geometry: { location: { lat: () => la, lng: () => lo } } }], "OK"); } },
} };
setTimeout(() => initMap(), 0);`;

const stop = (id, name, city, lat, lng, i) => ({ id, name, note: "", address: name, formatted: `${name}, ${city}`, city, lat, lng, added: i });
const OLD_LIST = [stop("s1", "Colosseum", "Roma", 41.8902, 12.4922, 1), stop("s2", "Trevi", "Roma", 41.9009, 12.4833, 2), stop("s3", "Duomo", "Firenze", 43.7731, 11.256, 3)];
const T = (id) => "italy-itinerary-trip:" + id;
const rec = (id, name, stops = [], extra = {}) => ({ v: 1, id, name, created: 1, updated: 1, stops, ...extra });

const { server, url } = await serve();
const browser = await playwright().chromium.launch();
const errors = [];

// A fresh browser profile. seed: { key: value } written once, before the first page load (not on reloads).
async function open({ seed = {}, path = "/", width = 390, height = 844, key = "", dark = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: dark ? "dark" : "light" });
  await ctx.addInitScript(([s, k]) => {
    if (localStorage.getItem("__seeded")) return;
    localStorage.setItem("__seeded", "1");
    for (const [a, b] of Object.entries(s)) localStorage.setItem(a, typeof b === "string" ? b : JSON.stringify(b));
    if (k) localStorage.setItem("italy-itinerary-gmaps-key", k);
  }, [seed, key]);
  const googleHits = [];
  await ctx.route("**maps.googleapis.com/**", (r) => { googleHits.push(r.request().url()); r.fulfill({ contentType: "text/javascript", body: fakeGoogle }); });
  await ctx.route("**photon.komoot.io/**", (r) => r.fulfill({ json: { features: [] } }));
  await ctx.route("**nominatim**", (r) => { const q = decodeURIComponent(r.request().url()).toLowerCase(); const k = Object.keys(PLACES).find((x) => q.includes(x));
    if (!k) return r.fulfill({ json: [] });
    const [c, lat, lon] = PLACES[k]; r.fulfill({ json: [{ display_name: `${k}, ${c}`, lat, lon, address: { city: c } }] }); });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url + path);
  return { ctx, page, googleHits };
}

const visible = (page, sel) => page.isVisible(sel);
const view = async (page) => (await Promise.all(["tripsView", "plannerView", "tripNotFound"].map(async (v) => ((await page.isVisible("#" + v)) ? v : "")))).filter(Boolean).join();
const focusId = (page) => page.evaluate(() => document.activeElement?.id || document.activeElement?.className || document.activeElement?.tagName);
const search = (page) => page.evaluate(() => location.search);
async function createTrip(page, name) {
  await page.locator("#createFirstBtn:visible, #newTripBtn:visible").first().click();
  await page.fill("#tripNameInput", name);
  await page.press("#tripNameInput", "Enter");
  await page.waitForSelector("#plannerView:not([hidden])");
}
async function addStop(page, name, address) {
  await page.fill("#name", name); await page.press("#name", "Escape"); await page.fill("#address", address); await page.click("#addBtn");
  await page.waitForFunction((n) => document.querySelector("#msg").textContent.includes(`Added "${n}"`), name);
}
const cards = (page) => page.$$eval("#tripList .tripCard", (l) => l.map((c) => ({ name: c.querySelector(".tripLink").textContent, counts: c.querySelector(".tripCounts").textContent, cities: c.querySelector(".tripCities")?.textContent ?? null, cover: c.querySelectorAll(".tripMedia .tripPhoto").length, panel: c.querySelector(".tripNoPhoto")?.textContent ?? "" })));

// ---------- 1. First visit: no trips ----------
{ const { ctx, page, googleHits } = await open();
  ok((await view(page)) === "tripsView", "first visit: the trips list is the home page");
  ok((await page.textContent("h1:visible")) === "My trips" && (await page.locator("h1:visible").count()) === 1, "one h1 on the list: My trips");
  ok(await visible(page, "#tripsEmpty") && !(await visible(page, "#newTripBtn")) && !(await visible(page, "#tripList")), "empty state with one button; header New trip hidden");
  ok((await page.title()) === "My trips · Trip Itinerary", "list page title");
  ok(googleHits.length === 0 && (await page.$$eval("script", (s) => s.every((x) => !/maps\.googleapis/.test(x.src)))), "the Google Maps script is not loaded on the list");
  ok(await page.evaluate(() => /^My Trip Itinerary$/.test(document.querySelector("a.brand").textContent) && document.querySelector("a.brand").getAttribute("href") === "index.html"), "brand is a link to index.html");

  await page.click("#createFirstBtn");
  ok(await visible(page, "#tripDialog") && (await page.textContent("#tripDialogTitle")) === "New trip" && !(await visible(page, "#tripDeleteRow")), "create sheet opens (no Delete row)");
  ok((await focusId(page)) === "tripNameInput", "focus starts in Trip name");
  await page.fill("#tripNameInput", "   "); await page.press("#tripNameInput", "Enter");
  ok((await visible(page, "#tripNameErr")) && (await page.textContent("#tripNameErr")) === "Give your trip a name." && (await focusId(page)) === "tripNameInput" && (await visible(page, "#tripDialog")), "empty name: inline error, focus stays, sheet stays");
  await page.press("#tripNameInput", "Escape");
  ok(!(await visible(page, "#tripDialog")) && (await focusId(page)) === "createFirstBtn", "Esc closes the sheet and focus returns to the button");
  await page.click("#createFirstBtn"); await page.fill("#tripNameInput", "Mexico City, March"); await page.press("#tripNameInput", "Enter");
  await page.waitForSelector("#plannerView:not([hidden])");
  const id = new URLSearchParams(await search(page)).get("trip");
  ok(/^[a-z0-9-]+$/.test(id), "create: the URL is ?trip=<id>");
  ok((await view(page)) === "plannerView" && (await page.textContent("#tripName")) === "Mexico City, March", "create opens the planner with the trip name as the h1");
  ok((await page.title()) === "Mexico City, March · Trip Itinerary", "planner page title");
  ok((await focusId(page)) === "name", "create: the cursor is in Place name");
  ok((await page.textContent("#msg")) === 'Created "Mexico City, March". Add your first place.', "create: status line says what happened");
  ok((await page.textContent("#groups")).includes("No stops yet") && (await page.textContent("#groups")).includes("easy walking order"), "empty planner shows the empty text and the hint");
  ok(googleHits.length === 0, "no key: still no Google request in the planner");

  // ---------- 2. Add a stop, back, forward, reload ----------
  await addStop(page, "Colosseum", "colosseo");
  ok((await page.textContent("#summary")) === "1 stop in 1 city", "stop added to this trip");
  await page.click(".tripBack");
  ok((await view(page)) === "tripsView" && (await search(page)) === "", "My trips link goes to the list without a reload of the query");
  ok((await cards(page))[0].counts === "1 stop · 1 city" && (await cards(page))[0].cities === "Roma" && (await cards(page))[0].cover === 1, "card shows counts, cities and one cover photo or panel");
  ok((await focusId(page)) === "tripLink", "back on the list: focus is on the card just left");
  await page.goBack();
  ok((await view(page)) === "plannerView" && (await page.textContent("#summary")) === "1 stop in 1 city", "browser Back returns to the planner with its stops");
  ok((await focusId(page)) === "tripName", "focus moves to the trip h1 after navigation");
  await page.goForward();
  ok((await view(page)) === "tripsView", "browser Forward returns to the list");
  await page.click(".tripLink");
  await page.reload();
  ok((await view(page)) === "plannerView" && (await page.textContent("#summary")) === "1 stop in 1 city", "reload on ?trip= opens that trip with its stops");
  await page.click("#tripName ~ #editTripBtn, #editTripBtn");

  // ---------- 3. Rename ----------
  ok((await page.inputValue("#tripNameInput")) === "Mexico City, March" && (await page.textContent("#tripDialogTitle")) === "Edit trip" && (await visible(page, "#tripDeleteRow")), "edit sheet: name filled in, Delete trip row shown");
  await page.fill("#tripNameInput", "<img src=x onerror=window.__pwned=1>Mexico"); await page.press("#tripNameInput", "Enter");
  ok((await page.textContent("#tripName")).startsWith("<img") && (await page.locator("#tripName img").count()) === 0, "rename: the h1 shows the name as text (no markup)");
  ok((await focusId(page)) === "editTripBtn", "rename: focus returns to Edit trip");
  await page.click(".tripBack");
  ok((await page.locator("#tripList img").count()) === 0 && (await page.evaluate(() => window.__pwned)) === undefined, "rename: cards never turn a name into markup");
  ok((await page.getAttribute(".tripEdit", "aria-label")).startsWith("Edit <img"), "edit button label includes the trip name");
  await page.click(".tripEdit");
  await page.fill("#tripNameInput", "Mexico City, March"); await page.press("#tripNameInput", "Enter");
  ok((await cards(page))[0].name === "Mexico City, March" && (await page.textContent("#pageStatus")) === 'Renamed to "Mexico City, March".', "rename from the list: card and status update");
  ok((await focusId(page)) === "tripEdit", "rename from the list: focus is on the card's edit button");
  await ctx.close(); }

// ---------- 4. Migration of an old saved list ----------
{ const { ctx, page } = await open({ seed: { "italy-itinerary-stops": OLD_LIST } });
  const c = await cards(page);
  ok(c.length === 1 && c[0].name === "Trip to Roma and 1 more" && c[0].counts === "3 stops · 2 cities" && c[0].cities === "Roma, Firenze" && c[0].cover === 1, "migration: one trip named from the cities: " + JSON.stringify(c));
  ok((await page.textContent("#pageNotice")).includes('We saved your 3 stops as "Trip to Roma and 1 more". Rename it any time.'), "migration notice is shown");
  ok((await page.getAttribute("#pageNotice .notice", "role")) === "status", "notice is role=status");
  await page.click("#noticeDismiss");
  ok(!(await visible(page, "#pageNotice")) && (await focusId(page)) === "tripsTitle", "Got it hides the notice and focus moves to the heading");
  await page.reload();
  ok(!(await visible(page, "#pageNotice")), "the notice stays gone after a reload");
  ok(await page.evaluate(() => JSON.parse(localStorage.getItem("italy-itinerary-stops")).length === 3), "the old list is left in place as a safety copy");
  await page.click(".tripLink");
  ok((await page.textContent("#summary")) === "3 stops in 2 cities" && (await page.locator(".stop").count()) === 3, "opening the migrated trip shows all its stops");
  await ctx.close(); }

// ---------- 5. Several trips, sort order, other query parameters, bad ids ----------
{ const { ctx, page } = await open({ path: "/?foo=1", seed: {
    [T("a")]: rec("a", "Older trip", [stop("x", "Duomo", "Firenze", 43.7731, 11.256, 1)], { updated: 100 }),
    [T("b")]: rec("b", "Newest trip", [], { updated: 300 }),
    [T("c")]: rec("c", "Middle trip", OLD_LIST, { updated: 200 }) } });
  const c = await cards(page);
  ok(c.map((x) => x.name).join() === "Newest trip,Middle trip,Older trip", "list: most recently changed first");
  ok(c[0].counts === "No stops yet" && c[0].cities === null && c[0].cover === 1 && c[0].panel.length === 1, "empty trip card: No stops yet, no cities row, a panel with the name's first letter");
  await page.click("text=Middle trip");
  ok((await search(page)) === "?foo=1&trip=c", "other query parameters are kept: " + (await search(page)));
  await page.click(".tripBack");
  ok((await search(page)) === "?foo=1", "back to the list keeps them too");
  await page.goto(url + "/?trip=nope");
  ok((await view(page)) === "tripNotFound" && (await page.textContent("#tripNotFound h1")) === "We can't find that trip" && (await focusId(page)) !== "tripName", "unknown id: the can't-find state");
  ok((await page.title()) === "We can't find that trip · Trip Itinerary", "can't-find page title");
  await page.click("#tripNotFound a");
  ok((await view(page)) === "tripsView" && (await search(page)) === "", "Go to My trips returns to the list");
  await page.goto(url + "/?trip=%3Cscript%3E"); ok((await view(page)) === "tripNotFound", "a malformed id is just not found");
  await ctx.close(); }

// ---------- 6. Delete ----------
{ const { ctx, page } = await open({ seed: {
    [T("e")]: rec("e", "Client visit", [], { updated: 300 }),
    [T("f")]: rec("f", "Italy <b>x</b>", OLD_LIST, { updated: 200 }),
    [T("g")]: rec("g", "Third", [], { updated: 100 }) } });
  await page.clock.install();
  // empty trip: no alert, Undo toast
  await page.click('.tripEdit[data-trip="e"]'); await page.click("#tripDeleteBtn");
  ok(!(await visible(page, "#tripAlert")) && (await cards(page)).length === 2, "empty trip: deleted at once, no alert");
  ok((await visible(page, "#tripToast")) && (await page.textContent("#tripToastText")) === 'Deleted "Client visit".', "Undo toast shown with the name");
  ok((await page.textContent("#pageStatus")) === 'Deleted "Client visit".', "the deletion is also announced in the status region");
  ok(await page.evaluate(() => document.activeElement.classList.contains("tripLink")), "focus goes to the next card");
  await page.clock.runFor(14000); ok(await visible(page, "#tripToast"), "toast still there at 14 s");
  await page.hover("#tripToast"); await page.clock.runFor(20000); ok(await visible(page, "#tripToast"), "toast waits while the pointer is on it");
  await page.mouse.move(0, 0); await page.clock.runFor(14000); ok(await visible(page, "#tripToast"), "timer restarts after the pointer leaves");
  await page.clock.runFor(2000); ok(!(await visible(page, "#tripToast")), "toast gone after 15 s");
  // undo
  await page.click('.tripEdit[data-trip="g"]'); await page.click("#tripDeleteBtn");
  await page.click("#tripToastUndo");
  const names = (await cards(page)).map((x) => x.name);
  ok(names.join() === "Italy <b>x</b>,Third", "Undo brings the trip back: " + names.join() + " (Client visit stays deleted)");
  ok((await page.textContent("#pageStatus")) === 'Restored "Third".' && !(await visible(page, "#tripToast")), "restored status; toast hidden");
  ok(await page.evaluate(() => localStorage.getItem("italy-itinerary-trip:g") !== null && localStorage.getItem("italy-itinerary-trip:e") === null), "storage matches");
  // trip with stops: alert
  await page.click('.tripEdit[data-trip="f"]'); await page.click("#tripDeleteBtn");
  ok((await visible(page, "#tripAlert")) && (await page.textContent("#tripAlertTitle")) === 'Delete "Italy <b>x</b>"?' && (await page.textContent("#tripAlertBody")) === "Its 3 stops will be removed from this device. This can't be undone.", "trip with stops: alert with the stop count (names as text)");
  ok((await page.locator("#tripAlertTitle b").count()) === 0 && (await focusId(page)) === "tripAlertCancel", "alert: default focus is Cancel; no markup from the name");
  ok((await page.getAttribute("#tripAlert", "role")) === "alertdialog", "alert has role=alertdialog");
  await page.click("#tripAlertCancel");
  ok((await cards(page)).length === 2 && (await focusId(page)) !== "BODY", "Cancel keeps the trip");
  await page.click('.tripEdit[data-trip="f"]'); await page.click("#tripDeleteBtn"); await page.click("#tripAlertDelete");
  ok((await cards(page)).map((x) => x.name).join() === "Third" && !(await visible(page, "#tripToast")), "Delete removes it for good: no Undo toast");
  // delete from the planner goes to the list; last one left shows the empty state
  await page.click(".tripLink"); const before = await page.evaluate(() => history.length);
  await page.click("#editTripBtn"); await page.click("#tripDeleteBtn");
  ok((await view(page)) === "tripsView" && (await search(page)) === "" && (await visible(page, "#tripsEmpty")), "delete in the planner: back to the list, empty state");
  ok((await page.evaluate(() => history.length)) === before, "that used replaceState (no extra history entry)");
  ok((await focusId(page)) === "tripToast" || (await focusId(page)) === "createFirstBtn", "focus goes to Create your first trip: " + (await focusId(page)));
  await page.goBack().catch(() => {});
  await ctx.close(); }

// ---------- 7. Lazy Google Maps and a clean map when switching trips ----------
{ const { ctx, page, googleHits } = await open({ key: "TEST-KEY", seed: {
    [T("r")]: rec("r", "Rome", [stop("a", "Colosseum", "Roma", 41.8902, 12.4922, 1), stop("b", "Trevi", "Roma", 41.9009, 12.4833, 2)], { updated: 200 }),
    [T("f")]: rec("f", "Florence", [stop("c", "Duomo", "Firenze", 43.7731, 11.256, 1)], { updated: 100 }) } });
  ok(googleHits.length === 0, "with a key: the list loads no Google script");
  await page.click("text=Rome"); await page.waitForFunction(() => window.__drawn && document.querySelector("#mapNote").hidden);
  ok(googleHits.length === 1, "the map script loads once the planner opens");
  const on = () => page.evaluate(() => ({ m: __drawn.markers.filter((x) => x.on).map((x) => x.o.title).join(), l: __drawn.lines.filter((x) => x.on).length }));
  ok((await on()).m === "Colosseum,Trevi" && (await on()).l === 1, "Rome's markers and route are drawn");
  await page.click(".tripBack"); await page.click("text=Florence");
  const f = await on();
  ok(f.m === "Duomo" && f.l === 0, "switching trips: Rome's markers and line are gone, only Florence is drawn: " + JSON.stringify(f));
  ok(googleHits.length === 1, "switching trips does not load the script again");
  await page.goBack(); await page.goBack().catch(() => {});
  await page.goto(url + "/"); await ctx.close(); }

// ---------- 8. A trip from a newer version is read-only ----------
{ const { ctx, page } = await open({ path: "/?trip=n", seed: { [T("n")]: rec("n", "From the future", OLD_LIST, { v: 2, extra: "keep" }) } });
  ok((await view(page)) === "plannerView" && (await page.locator(".stop").count()) === 3, "newer-format trip opens and shows its stops");
  ok((await page.textContent("#pageNotice")).includes("made with a newer version"), "newer-version notice shown");
  ok((await page.isDisabled("#addBtn")) && (await page.isDisabled("#editTripBtn")) && (await page.locator(".del").count()) === 0, "adding, renaming and removing are off");
  ok(await page.evaluate(() => JSON.parse(localStorage.getItem("italy-itinerary-trip:n")).v === 2 && JSON.parse(localStorage.getItem("italy-itinerary-trip:n")).extra === "keep"), "nothing was written to it");
  await ctx.close(); }

// ---------- 9. Storage full and unreadable data ----------
{ const { ctx, page } = await open({ path: "/?trip=q", seed: { [T("q")]: rec("q", "Quota", []) } });
  await page.evaluate(() => { Storage.prototype.setItem = function () { throw new DOMException("full", "QuotaExceededError"); }; });
  await addStop(page, "Colosseum", "colosseo");
  ok((await page.getAttribute("#pageNotice .notice", "role")) === "alert" && (await page.textContent("#pageNotice")).includes("Couldn't save."), "save fails: a persistent alert banner");
  ok((await page.textContent("#summary")) === "1 stop in 1 city", "the stop stays on screen");
  await page.click(".tripBack"); ok(await visible(page, "#pageNotice"), "the banner shows on the list too");
  await page.click("#newTripBtn"); await page.fill("#tripNameInput", "X"); await page.press("#tripNameInput", "Enter");
  ok((await visible(page, "#tripDialog")) && (await page.textContent("#tripNameErr")).includes("Couldn't save."), "create with a full storage: error in the sheet, no half-made trip");
  await ctx.close(); }
{ const { ctx, page } = await open({ seed: { "italy-itinerary-stops": "{not json" } });
  ok((await page.textContent("#pageNotice")).includes("We couldn't read your saved trips. Nothing was deleted.") && (await page.textContent("#noticeDismiss")) === "Try again", "unreadable old list: message with Try again");
  ok(await page.evaluate(() => localStorage.getItem("italy-itinerary-stops") === "{not json"), "the unreadable text is left alone");
  await ctx.close(); }

// ---------- 10. Another tab deletes the open trip ----------
{ const { ctx, page } = await open({ path: "/?trip=z", seed: { [T("z")]: rec("z", "Shared", OLD_LIST) } });
  const other = await ctx.newPage(); await other.goto(url + "/");
  ok((await view(other)) === "tripsView" && (await cards(other)).length === 1, "second tab sees the trip");
  await page.evaluate(() => localStorage.removeItem("italy-itinerary-trip:z"));
  await other.waitForFunction(() => document.querySelector("#tripsEmpty") && !document.querySelector("#tripsEmpty").hidden);
  ok(true, "the list in the other tab refreshes when a trip is deleted");
  // the storage event reaches the tabs that did not write: delete from the other tab, watch this one
  await other.goto(url + "/?trip=z");
  await other.evaluate(() => localStorage.setItem("italy-itinerary-trip:z", JSON.stringify({ v: 1, id: "z", name: "Shared", created: 1, updated: 1, stops: [] })));
  await page.waitForFunction(() => document.querySelector("#tripName")?.textContent === "Shared" && !document.querySelector("#plannerView").hidden);
  await other.evaluate(() => localStorage.removeItem("italy-itinerary-trip:z"));
  await page.waitForFunction(() => !document.querySelector("#tripNotFound").hidden);
  ok((await view(page)) === "tripNotFound" && !(await page.isVisible("#plannerView")), "the open trip deleted in another tab: this tab shows the can't-find state");
  await other.close();
  await ctx.close(); }

// ---------- 11. Spanish ----------
{ const { ctx, page } = await open();
  const es = await page.evaluate(() => { LANG = "es"; return [t("tripCounts", { stops: 1, cities: 1 }), t("tripCounts", { stops: 12, cities: 3 }), t("tripNameMore", { city: "Roma", n: 6 }),
    t("tripDeleteTitle", { name: "X" }), t("tripsMigrated", { n: 59, name: "Viaje a Roma" }), t("tripNeedName"), t("tripNewer")]; });
  ok(es.slice(0, 6).join(" | ") === '1 parada · 1 ciudad | 12 paradas · 3 ciudades | Viaje a Roma y 6 más | ¿Eliminar «X»? | Guardamos tus 59 paradas como «Viaje a Roma». Puedes cambiarle el nombre cuando quieras. | Ponle un nombre al viaje.', "Spanish strings: " + es.join(" | "));
  const missing = await page.evaluate(() => Object.keys(STRINGS.en).filter((k) => /^(trip|tripsT|tripsN|tripsE|tripsC|tripsM|tripsG|tripsU)/.test(k) && !(k in STRINGS.es)));
  ok(missing.length === 0, "every trip string exists in Spanish: " + missing.join(","));
  await ctx.close(); }

// ---------- 12. Layout at 390px and 1200px, light and dark ----------
for (const [width, height, dark] of [[390, 844, false], [390, 844, true], [320, 640, false], [1200, 800, false]]) {
  const { ctx, page } = await open({ width, height, dark, seed: {
    [T("a")]: rec("a", "A very long trip name that keeps going and going to see how the card wraps on a narrow phone screen", OLD_LIST, { updated: 3 }),
    [T("b")]: rec("b", "Second", [], { updated: 2 }), [T("c")]: rec("c", "Third", OLD_LIST.slice(0, 1), { updated: 1 }) } });
  const tag = `${width}px${dark ? " dark" : ""}`;
  const noScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  ok(await noScroll(), `${tag}: no sideways scroll on the list`);
  const size = (sel) => page.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return [r.width, r.height]; });
  const [w1, h1] = await size("#newTripBtn"), [w2, h2] = await size(".tripEdit");
  ok(h1 >= 44 && w2 >= 44 && h2 >= 44, `${tag}: New trip and edit buttons are at least 44px (${h1}, ${w2}x${h2})`);
  if (width >= 820) {
    const tops = await page.$$eval(".tripCard", (l) => l.map((c) => Math.round(c.getBoundingClientRect().top)));
    ok(tops.length === 3 && tops[0] === tops[1] && tops[1] === tops[2], `${tag}: cards sit in a grid, side by side`);
  }
  await page.screenshot({ path: `/tmp/qa-trips-list-${width}${dark ? "-dark" : ""}.png` });
  await page.click(".tripLink");
  ok(await noScroll(), `${tag}: no sideways scroll in the planner`);
  const [, hb] = await size(".tripBack"), [, he] = await size("#editTripBtn");
  ok(hb >= 44 && he >= 44, `${tag}: My trips link and Edit trip are at least 44px (${hb}, ${he})`);
  await page.screenshot({ path: `/tmp/qa-trips-planner-${width}${dark ? "-dark" : ""}.png` });
  await page.click("#editTripBtn");
  ok(await noScroll(), `${tag}: no sideways scroll with the sheet open`);
  await page.screenshot({ path: `/tmp/qa-trips-sheet-${width}${dark ? "-dark" : ""}.png` });
  await ctx.close();
}

ok(errors.length === 0, "no page errors " + errors.join("; "));
await browser.close(); server.close(); done();
