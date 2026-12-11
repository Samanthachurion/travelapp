// Map 2 / Map 3 / Home 1 / Home 3 (the owner's choices on the design canvas, 2026-12-10).
// Laptop (above 820 px): the map is fixed on the left (sticky, 420 to 560 px), the list on the right, a "Showing {city}" label, Whole trip,
// and the map follows the city whose heading is at the top of the list. Phone: a 180 px strip between the header and the switch, Hide / Show map
// remembered per device, round Expand button. Budget: no map. Home: big photo cards with a flag pill and a countdown pill; 3 columns on a laptop.
// Google, Photos and Ideas are stubs: nothing leaves the machine. Screenshots go to $SHOTS (default /tmp/layout2).
import { serve, playwright, ok, done } from "../../_tools/app.mjs";
import { mkdirSync } from "node:fs";

const SHOTS = process.env.SHOTS || "/tmp/layout2"; mkdirSync(SHOTS, { recursive: true });
const stop = (id, name, city, lat, lng, i, extra = {}) => ({ id, name, note: "", address: name, formatted: `${name}, ${city}`, city, lat, lng, added: i,
  source: "google", placeId: `PLACE_${id}_0123456789`, located: Date.now(), country: "IT", ...extra });
const MI = [1, 2, 3, 4, 5].map((i) => stop("m" + i, "Milano place " + i, "Milano", 45.46 + i / 100, 9.19 + i / 100, i));
const VR = [stop("v1", "Arena di Verona", "Verona", 45.439, 10.9944, 6), stop("v2", "Casa di Giulietta", "Verona", 45.4419, 10.9982, 7)];
const rec = (id, name, stops, extra = {}) => ({ v: 1, id, name, created: 1, updated: 1, stops, ...extra });
const iso = (days) => { const d = new Date(); d.setDate(d.getDate() + days); const p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const seed = {
  "italy-itinerary-trip:t1": rec("t1", "Italy", [...MI, ...VR], { startDate: iso(84), endDate: iso(86) }),                                    // photo saved for m1
  "italy-itinerary-trip:t2": rec("t2", "Europe tour", [stop("e1", "Eiffel", "Paris", 48.85, 2.29, 1, { country: "FR" }), stop("e2", "Prado", "Madrid", 40.41, -3.69, 2, { country: "ES" }),
    stop("e3", "Colosseo", "Roma", 41.89, 12.49, 3), stop("e4", "Brandenburger Tor", "Berlin", 52.5, 13.37, 4, { country: "DE" }), stop("e5", "Louvre", "Paris", 48.86, 2.33, 5, { country: "FR" })],
    { startDate: iso(-30), endDate: iso(-25) }),                                                                                              // past, 4 countries, a lookup finds a photo
  "italy-itinerary-trip:t3": rec("t3", "No country", [stop("n1", "Somewhere", "Lisboa", 38.7, -9.1, 1, { country: undefined })]),             // no country, no dates, the lookup finds nothing
  "italy-itinerary-trip:t4": rec("t4", "Bad code", [stop("b1", "Odd", "Oslo", 59.9, 10.7, 1, { country: "../../x" })]),                       // a crafted country: no flag
  "italy-itinerary-trip:t5": rec("t5", "Fame", [stop("f1", "Low fame", "Wien", 48.2, 16.37, 1, { wikidata: "Q1", country: "AT" }), stop("f2", "High fame", "Wien", 48.21, 16.38, 2, { wikidata: "Q2", country: "AT" })],
    { startDate: iso(0), endDate: iso(2) }),                                                                                                  // starts today
};

const fakeGoogle = `window.__drawn = { markers: [] }; window.__map = { fits: [], centers: [] };
class Bounds { constructor(){ this.pts = []; } extend(p){ this.pts.push(p); } getCenter(){ return this.pts[0] || {}; } }
window.google = { maps: {
  Map: class { constructor(el, o){ __map.o = { ...o }; } setOptions(o){ __map.o = { ...__map.o, ...o }; } setCenter(c){ __map.centers.push(c); } setZoom(){} getZoom(){ return 12; } fitBounds(b){ __map.fits.push(b.pts.map((p) => p.lat)); } panTo(){} },
  Marker: class { constructor(o){ this.o = o; __drawn.markers.push(this); } addListener(){} setMap(){} getPosition(){ return this.o.position; } getIcon(){ return this.o.icon; } setIcon(i){ this.o.icon = i; } setZIndex(){} },
  Polyline: class { constructor(o){ this.o = o; } setMap(){} },
  InfoWindow: class { setContent(){} open(){} close(){} }, LatLngBounds: Bounds, SymbolPath: { CIRCLE: 0 },
  importLibrary: async () => ({}), Geocoder: class {}, event: { trigger(){} } } };
setTimeout(() => initMap(), 0);`;
// m1 has a photo saved; e1 is found by a lookup (the cover of Europe tour); n1 is found nowhere; f2 is the cover of Fame (higher fame)
const photosStub = `const __P = { m1: { url: "https://upload.wikimedia.org/a.svg", credit: "Jane Doe", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:A.jpg" } };
const __none = new Set(); window.__lookups = [];
const Photos = { cached(s){ return s.id in __P ? __P[s.id] : __none.has(s.id) ? null : undefined; },
  lookup(s){ __lookups.push(s.id); return new Promise((r) => setTimeout(() => {
    if (s.id === "e1" || s.id === "f2") { __P[s.id] = { url: "https://thumb.wikimedia.org/b.svg", credit: "John Roe", license: "CC0", page: "https://commons.wikimedia.org/wiki/File:B.jpg" }; r(__P[s.id]); }
    else { __none.add(s.id); r(null); } }, 100)); },
  cachedInfo(){ return null; }, creditText(p){ return "Photo: " + p.credit + ", " + p.license; }, reset(){}, flush(){} };`;
const ideasStub = `const Ideas = { cached: () => ({ status: "ok", items: [{ qid: "Q1", fame: 0.3 }, { qid: "Q2", fame: 0.9 }] }), forCity: async () => ({ status: "failed", items: [] }), INTERESTS: [], reset(){}, flush(){}, rank: () => [], capFor: () => 4 };`;
const svg = (c) => `<svg xmlns="http://www.w3.org/2000/svg" width="250" height="180"><rect width="250" height="180" fill="${c}"/></svg>`;

const { server, url } = await serve({ openDetails: false });
const browser = await playwright().chromium.launch();
const errors = [], outside = [];
async function open({ width = 390, height = 844, dark = false, path = "/?trip=t1", lang = "", map = true, pre = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: dark ? "dark" : "light", hasTouch: width < 600, isMobile: width < 600 });
  await ctx.addInitScript(([s, l, p]) => { if (!localStorage.getItem("__seeded")) { localStorage.setItem("__seeded", "1"); for (const [a, b] of Object.entries(s)) localStorage.setItem(a, JSON.stringify(b));
    localStorage.setItem("italy-itinerary-gmaps-key", "TEST-KEY"); if (p) for (const [a, b] of Object.entries(p)) localStorage.setItem(a, b); } }, [seed, lang, pre]);
  await ctx.route("**maps.googleapis.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: fakeGoogle }));
  await ctx.route("**/photos.js", (r) => r.fulfill({ contentType: "text/javascript", body: photosStub }));
  await ctx.route("**/ideas.js", (r) => r.fulfill({ contentType: "text/javascript", body: path === "/" ? ideasStub : "const Ideas = undefined;" }));
  await ctx.route("**{upload,thumb}.wikimedia.org/**", (r) => r.fulfill({ contentType: "image/svg+xml", body: svg("#5b8db8") }));
  await ctx.route("**photon.komoot.io/**", (r) => r.fulfill({ json: { features: [] } }));
  await ctx.route("**nominatim**", (r) => r.fulfill({ json: [] }));
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (rq) => { const h = new URL(rq.url()).hostname; if (h !== "localhost" && h !== "127.0.0.1" && !/wikimedia\.org$|googleapis\.com$/.test(h)) outside.push(rq.url()); });
  await page.goto(url + path);
  if (lang) await page.evaluate((l) => { LANG = l; applyText(); route(); }, lang);
  if (map) await page.waitForFunction(() => window.google && document.querySelector("#mapNote").hidden);
  return { ctx, page };
}
const box = (page, sel) => page.locator(sel).first().boundingBox();
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const shown = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); return !!e && e.offsetParent !== null && getComputedStyle(e).visibility !== "hidden"; }, sel);
const shot = (page, name) => page.screenshot({ path: `${SHOTS}/${name}.png` });

// ---------- 1. the trip page: map position per width ----------
for (const dark of [false, true]) for (const [width, height] of [[1280, 800], [1024, 768], [1280, 1000]]) {
  const { ctx, page } = await open({ width, height, dark });
  const tag = `${width}x${height} ${dark ? "dark" : "light"}`;
  const m = await box(page, "#mapWrap"), p = await box(page, ".panel"), h = await box(page, ".tripHead");
  ok(m.x < 1 && m.width >= 419 && m.width <= 561 && Math.abs(m.width - Math.min(560, Math.max(420, width * 0.4))) < 2, `1a ${tag}: map on the left, width ${Math.round(m.width)} (40%, 420 to 560)`);
  ok(p.x >= m.x + m.width - 1 && m.y >= h.y + h.height - 1, `1b ${tag}: the list is right of the map, the map is under the header`);
  ok((await sideways(page)) <= 0, `1c ${tag}: no sideways scroll`);
  const first = await page.evaluate(() => ({ b: document.querySelector("#mapWrap").getBoundingClientRect().bottom, w: innerHeight, v: document.querySelector("#mapWhole").getBoundingClientRect().bottom }));
  ok(Math.abs(first.b - first.w) <= 2 && first.v <= first.w && (await shown(page, "#mapWhole")), `1c2 ${tag}: at scroll 0 the map ends at the window bottom (${Math.round(first.b)} / ${first.w}) and Whole trip is on screen`);
  await page.evaluate(() => window.scrollTo(0, 400)); await page.waitForTimeout(150);
  const m2 = await box(page, "#mapWrap");
  ok(Math.abs(m2.y) < 1 && Math.abs(m2.height - height) < 2, `1d ${tag}: after scrolling the map stays fixed and fills the window (${Math.round(m2.y)} / ${Math.round(m2.height)})`);
  ok(await page.evaluate(() => getComputedStyle(document.querySelector("#mapWrap")).position) === "sticky" && await page.evaluate(() => document.scrollingElement.scrollTop) > 0, `1e ${tag}: the page itself scrolls (sticky, not an inner scroller)`);
  ok((await shown(page, "#mapCity")) && (await shown(page, "#mapWhole")) && (await shown(page, "#mapExpand")) && !(await shown(page, "#mapHide")) && !(await shown(page, "#mapShow")), `1f ${tag}: label, Whole trip and Expand map shown; Hide and Show map are phone only`);
  if (width === 1280 && height === 800) await shot(page, `laptop-map-left-${dark ? "dark" : "light"}`);
  await ctx.close();
}
for (const width of [820, 390, 320]) {
  const { ctx, page } = await open({ width, height: 800 });
  const m = await box(page, "#mapWrap"), sw = await box(page, ".tripTools"), h = await box(page, ".tripBar"), pn = await box(page, ".panel");
  ok(Math.abs(m.height - 180) <= 1 && m.width >= width - 1, `1g ${width}: the strip is ${Math.round(m.height)} px, full width`);
  ok(m.y + m.height <= sw.y + 1 && m.y >= h.y + h.height - 1 && m.y + m.height <= pn.y + 1, `1h ${width}: the strip sits between the header and the switch, above the list (no overlap)`);
  ok((await sideways(page)) <= 0, `1i ${width}: no sideways scroll`);
  const hide = await box(page, "#mapHide"), ex = await box(page, "#mapExpand");
  ok(hide.height >= 44 && hide.y - m.y < 20 && hide.x + hide.width > m.x + m.width - 20 && (await page.textContent("#mapHide")).trim() === "Hide map", `1j ${width}: the Hide pill is at the top right, ${Math.round(hide.height)} px tall`);
  ok(ex.width >= 44 && ex.height >= 44 && Math.abs(ex.width - ex.height) < 2 && ex.y + ex.height > m.y + m.height - 20 && ex.x + ex.width > m.x + m.width - 20 && (await page.getAttribute("#mapExpand", "aria-controls")) === null, `1k ${width}: Expand map is a round ${Math.round(ex.width)} px button at the bottom right`);
  ok(!(await shown(page, "#mapCity")) && !(await shown(page, "#mapWhole")), `1l ${width}: no city label or Whole trip on the strip`);
  if (width === 390) await shot(page, "phone-strip");
  await ctx.close();
}
{ // 200% text at 390: the strip and the list still do not overlap or scroll sideways
  const { ctx, page } = await open({ width: 390, height: 800 });
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  const m = await box(page, "#mapWrap"), pn = await box(page, ".panel");
  ok((await sideways(page)) <= 0 && m.y + m.height <= pn.y + 1, "1m 390 at 200% text: no sideways scroll, no overlap");
  await ctx.close();
}

// ---------- 2. Hide / Show map, remembered per device ----------
{
  const { ctx, page } = await open({ width: 390, height: 800 });
  await page.click("#mapHide");
  const sh = await box(page, "#mapShow");
  ok(!(await shown(page, "#mapWrap")) && sh && sh.height >= 44 && (await page.textContent("#mapShow")).trim() === "Show map", "2a Hide folds the map away and a 44 px Show map appears");
  ok((await page.evaluate(() => document.activeElement.id)) === "mapShow" && (await page.getAttribute("#mapShow", "aria-expanded")) === "false", "2b focus moves to Show map; aria-expanded says closed");
  ok((await page.evaluate(() => localStorage.getItem("italy-itinerary-map-folded"))) === "1", "2c the choice is saved on this device (Store key italy-itinerary-map-folded)");
  ok((await sideways(page)) <= 0 && (await box(page, "#mapShow")).y + sh.height <= (await box(page, ".tripTools")).y + 1, "2d Show map sits above the switch; no sideways scroll");
  await shot(page, "phone-folded");
  await page.reload(); await page.waitForSelector("#groups .group");
  ok(!(await shown(page, "#mapWrap")) && (await shown(page, "#mapShow")), "2e after a reload the map is still folded");
  await page.click("#mapShow");
  ok((await shown(page, "#mapWrap")) && !(await shown(page, "#mapShow")) && (await page.evaluate(() => localStorage.getItem("italy-itinerary-map-folded"))) === "0" && (await page.evaluate(() => document.activeElement.id)) === "mapHide", "2f Show map brings it back, saves 0, focus on Hide");
  await page.click("#mapHide"); await page.check('input[name="planView"][value="budget"]');
  ok(!(await shown(page, "#mapWrap")) && !(await shown(page, "#mapShow")), "2g Budget: no map and no Show map, even when folded");
  await page.check('input[name="planView"][value="city"]');
  ok(await shown(page, "#mapShow"), "2h By city again: Show map is back");
  await ctx.close();
  const l = await open({ width: 1280, height: 800, pre: { "italy-itinerary-map-folded": "1" } });
  ok((await shown(l.page, "#mapWrap")) && !(await shown(l.page, "#mapShow")), "2i a folded phone choice does not hide the laptop map");
  await l.page.check('input[name="planView"][value="budget"]');
  ok(!(await shown(l.page, "#mapWrap")) && (await l.page.evaluate(() => getComputedStyle(document.querySelector(".layout")).gridTemplateColumns.split(" ").length)) === 1, "2j laptop Budget: no map, one column");
  await l.ctx.close();
}

// ---------- 3. the map follows the city; a tapped row lights its pin ----------
{
  const { ctx, page } = await open({ width: 1280, height: 600 });
  await page.waitForTimeout(200);
  ok((await page.textContent("#mapCity")).trim() === "Showing Milano", "3a at the top the label says: Showing Milano (" + (await page.textContent("#mapCity")).trim() + ")");
  const pins = await page.evaluate(() => __drawn.markers.length);
  await page.evaluate(() => document.querySelector('.group[data-follow="Verona"]').scrollIntoView({ block: "start" })); await page.waitForTimeout(300);
  ok((await page.textContent("#mapCity")).trim() === "Showing Verona", "3b scrolled to Verona: Showing Verona");
  const fit = await page.evaluate(() => __map.fits.at(-1));
  ok(fit.length === 2 && fit.every((lat) => lat < 45.45), "3c the map zoomed to Verona's two pins (" + fit.join(",") + ")");
  ok((await page.evaluate(() => __drawn.markers.length)) === pins, "3d following drew no new pins (no new Google calls)");
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300);
  ok((await page.textContent("#mapCity")).trim() === "Showing Milano" && (await page.evaluate(() => __map.fits.at(-1).length)) === 5, "3e back at the top: Milano and its five pins");
  await page.evaluate(() => document.querySelector('.group[data-follow="Verona"]').scrollIntoView({ block: "start" })); await page.waitForTimeout(300);
  await page.click("#mapWhole");
  ok((await page.textContent("#mapCity")).trim() === "Showing the whole trip" && (await page.evaluate(() => __map.fits.at(-1).length)) === 7, "3f Whole trip fits all seven pins and says so");
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300);
  await page.locator("#groups .group").first().locator(".rowToggle").first().click();
  ok(await page.evaluate(() => __drawn.markers.some((m) => m.o.icon.scale === 17)), "3g tapping a row makes its pin bigger on the map");
  await shot(page, "laptop-follow-milano");
  await ctx.close();
  // day view follows the day
  const d = await open({ width: 1280, height: 600 });
  await d.page.check('input[name="planView"][value="day"]'); await d.page.click("#planDaysBtn"); await d.page.waitForSelector("#dayStrip .dayChip");
  const allChip = d.page.locator('#dayStrip .dayChip[data-day="all"]');
  if (await allChip.count()) await allChip.click();
  await d.page.waitForTimeout(300);
  const blocks = await d.page.evaluate(() => [...document.querySelectorAll("#dayBody .dayBlock[data-follow]")].map((e) => e.dataset.follow));
  ok(blocks.length >= 1 && /^Showing /.test(await d.page.textContent("#mapCity")), `3h day view: day blocks carry the city and the label says: ${await d.page.textContent("#mapCity")} (${blocks.join(", ")})`);
  await d.ctx.close();
  // phone: the strip does not follow
  const ph = await open({ width: 390, height: 800 });
  ok(!(await shown(ph.page, "#mapCity")), "3i phone: no label, the strip does not follow");
  await ph.ctx.close();
}

// ---------- 4. Home: photo cards ----------
for (const [width, cols, photoH, tag] of [[390, 1, 190, "phone"], [1280, 3, 230, "laptop"]]) for (const dark of [false, true]) {
  const { ctx, page } = await open({ width, height: 900, dark, path: "/", map: false });
  await page.waitForSelector(".tripCard"); await page.waitForTimeout(500);
  if (cols === 1) ok(!(await page.evaluate(() => __lookups)).includes("e1"), `4 ${tag} ${dark ? "dark" : "light"}: a cover below the fold is not looked up yet (lazy)`);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await page.waitForTimeout(500); await page.evaluate(() => window.scrollTo(0, 0));
  const info = await page.evaluate(() => [...document.querySelectorAll("#tripList .tripCard, #tripSections .tripCard")].map((c) => ({
    name: c.querySelector("h2").textContent, x: Math.round(c.getBoundingClientRect().x), ph: Math.round(c.querySelector(".tripMedia").getBoundingClientRect().height),
    flags: [...c.querySelectorAll(".flagImg")].map((i) => i.getAttribute("src")), flagText: c.querySelector(".flagPill")?.textContent.replace(/\s+/g, " ").trim() ?? null, more: c.querySelector(".flagMore")?.textContent ?? null, name4: c.querySelector(".flagName")?.textContent ?? null, sr: c.querySelector(".flagPill .sr")?.textContent ?? null,
    when: c.querySelector(".whenPill")?.textContent.trim() ?? null, whenClass: c.querySelector(".whenPill")?.className ?? "",
    img: c.querySelector(".tripImg")?.getAttribute("src") ?? null, panel: c.querySelector(".tripNoPhoto")?.textContent ?? null, credit: c.querySelector(".tripCredit")?.textContent.trim() ?? "",
    edit: Math.round(c.querySelector(".tripEdit").getBoundingClientRect().height), dates: c.querySelector(".tripDates")?.textContent ?? null, fontPx: getComputedStyle(c.querySelector("h2")).fontSize, fw: getComputedStyle(c.querySelector("h2")).fontWeight })));
  const by = Object.fromEntries(info.map((i) => [i.name, i]));
  const L = `4 ${tag} ${dark ? "dark" : "light"}`;
  const colsNow = await page.evaluate(() => Math.max(...[...document.querySelectorAll(".tripList")].map((u) => getComputedStyle(u).gridTemplateColumns.split(" ").length)));
  ok(colsNow === cols, `${L}a: ${cols} column(s) of cards (${colsNow})`);
  ok(info.every((i) => Math.abs(i.ph - photoH) <= 1), `${L}b: the cover is ${photoH} px tall`);
  ok(info.every((i) => i.fontPx === "20px" && +i.fw >= 700) && info.every((i) => i.edit >= 44), `${L}c: name 20 px bold; the edit button is at least 44 px`);
  ok(JSON.stringify(by.Italy.flags) === '["vendor/flag-icons/4x3/it.svg"]' && by.Italy.flagText === "Italy", `${L}d: one country: flag and name (${by.Italy.flagText})`);
  ok(by.Italy.when === "In 84 days" && !by.Italy.whenClass.includes("past"), `${L}e: a future trip says: ${by.Italy.when}`);
  ok(by["Europe tour"].when === "Past trip" && by["Europe tour"].whenClass.includes("past"), `${L}f: a past trip says: ${by["Europe tour"].when}`);
  ok(by["Europe tour"].flags.length === 3 && by["Europe tour"].more === "+1" && by["Europe tour"].name4 === "4 countries", `${L}g: four countries: three flags, +1, "4 countries"; screen reader: ${by["Europe tour"].sr}`);
  ok(by["No country"].flags.length === 0 && by["No country"].flagText === null && by["Bad code"].flags.length === 0 && by["Bad code"].flagText === null, `${L}h: no country, or a crafted one: no flag pill`);
  ok(by.Fame.when === "Today", `${L}i: a trip that starts today says: ${by.Fame.when}`);
  ok(by["No country"].when === null, `${L}j: no dates: no countdown`);
  ok(by.Italy.img?.startsWith("https://upload.wikimedia.org/") && /Photo: Jane Doe|Jane Doe/.test(by.Italy.credit), `${L}k: a saved cover photo shows at once, with its credit in the card (${by.Italy.credit})`);
  ok(by["Europe tour"].img?.startsWith("https://thumb.wikimedia.org/") && by["Europe tour"].credit.includes("John Roe"), `${L}l: a cover found by the lookup is swapped in, with its credit (${by["Europe tour"].img} | ${by["Europe tour"].credit} | ${(await page.evaluate(() => __lookups)).join()})`);
  ok(by["No country"].img === null && by["No country"].panel === "Lisboa", `${L}m: no photo: a tinted panel with the city name (${by["No country"].panel})`);
  const lookups = await page.evaluate(() => __lookups);
  ok(lookups.length === new Set(lookups).size && lookups.every((id) => ["e1", "n1", "b1", "f2"].includes(id)) && !lookups.includes("e2") && !lookups.includes("m2"), `${L}n: only cover stops are looked up, once each: ${lookups.join(",")}`);
  ok(by.Fame.img !== null && lookups.includes("f2") && !lookups.includes("f1"), `${L}o: the cover is the stop with the highest saved Ideas fame (f2)`);
  ok((await shown(page, "#tripsPhotosNote")) && (await sideways(page)) <= 0, `${L}p: 'Photos from Wikimedia Commons' is shown; no sideways scroll`);
  ok(await page.evaluate(() => [...document.querySelectorAll(".tripCard .flagImg")].every((i) => i.naturalWidth > 0 || !i.complete)), `${L}q: the vendored flags load`);
  await shot(page, `home-${tag}-${dark ? "dark" : "light"}`);
  await ctx.close();
}
{ // Spanish, and the 320 px phone with 200% text
  const { ctx, page } = await open({ width: 390, height: 900, path: "/", map: false, lang: "es" });
  await page.waitForSelector(".tripCard");
  const txts = await page.evaluate(() => [...document.querySelectorAll(".whenPill, .flagName")].map((e) => e.textContent.trim()));
  ok(txts.includes("En 84 días") && txts.includes("Viaje pasado") && txts.includes("Italia") && txts.includes("Hoy"), "5a Spanish: " + txts.join(" | "));
  await ctx.close();
  const w = await open({ width: 320, height: 900, path: "/", map: false });
  await w.page.waitForSelector(".tripCard");
  await w.page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  ok((await sideways(w.page)) <= 0, "5b 320 px at 200% text: no sideways scroll on the trips list");
  await shot(w.page, "home-320-200pct");
  await w.ctx.close();
}
{ // the flag path is built only from a valid code
  const { ctx, page } = await open({ width: 390, path: "/", map: false });
  const r = await page.evaluate(() => ["IT", "it", "fr", "ITA", "i", "1a", "../x", "it/../../x", "", null, undefined, "it.svg", "I T"].map((c) => flagSrc(c)));
  ok(r[0] === "vendor/flag-icons/4x3/it.svg" && r[1] === r[0] && r[2] === "vendor/flag-icons/4x3/fr.svg" && r.slice(3).every((x) => x === null), "6a flagSrc: only two letters make a path (" + JSON.stringify(r) + ")");
  const bad = await page.evaluate(() => document.querySelector("#tripList").innerHTML.includes("../"));
  ok(!bad, "6b no crafted path reached the page");
  ok(outside.length === 0, "6c no request left the machine except Wikimedia photos and Google (" + outside.join(", ") + ")");
  await ctx.close();
}
ok(errors.length === 0, "no page errors: " + errors.join(" | "));
await browser.close(); server.close();
done();
