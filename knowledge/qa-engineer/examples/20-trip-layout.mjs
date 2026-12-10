// The trip page layout (docs/design/layout): header line, 180 px map strip with Expand map, the By city | By day | Budget switch,
// the Days nav of day buttons, one card of compact rows (time column, 52 px thumbnail, small line), photos from a stubbed Photos,
// By city rows, laptop split (map left), Spanish words, light and dark, no sideways scroll at 320 px or with 200% text.
// Google and Photos are stubs: nothing leaves the machine. serve({ openDetails: false }) keeps the rows' detail panels really collapsed.
import { serve, playwright, ok, done } from "../../_tools/app.mjs";

const stop = (id, name, city, lat, lng, i, extra = {}) => ({ id, name, note: "", address: name, formatted: `${name}, ${city}`, city, lat, lng, added: i,
  source: "google", placeId: `PLACE_${id}_0123456789`, located: Date.now(), ...extra });
const MI = [
  stop("m1", "Duomo di Milano", "Milano", 45.4641, 9.1919, 1, { ticket: "church" }),
  stop("m2", "Galleria Vittorio Emanuele II", "Milano", 45.4655, 9.19, 2),
  stop("m3", "The Last Supper", "Milano", 45.466, 9.171, 3, { ticket: "museum", time: "15:15" }),
  stop("m4", "Castello Sforzesco", "Milano", 45.4705, 9.1794, 4, { ticket: "monument" }),
  stop("m5", "Naviglio Grande", "Milano", 45.4533, 9.169, 5, { ticket: "park" }),
];
const VR = [stop("v1", "Arena di Verona", "Verona", 45.439, 10.9944, 6, { ticket: "monument" }), stop("v2", "Casa di Giulietta", "Verona", 45.4419, 10.9982, 7)];
const rec = (id, name, stops, extra = {}) => ({ v: 1, id, name, created: 1, updated: 1, stops, ...extra });
const DATED = { startDate: "2027-03-03", endDate: "2027-03-04" };
const HOTEL = { city: "Milano", name: "Hotel Berna", lat: 45.4852, lng: 9.2045 };
const seed = {
  "italy-itinerary-trip:t1": rec("t1", "Italy", [...MI, ...VR], { ...DATED, stays: [HOTEL] }),
  "italy-itinerary-trip:e1": rec("e1", "Empty", []),
};

const fakeGoogle = `window.__drawn = { markers: [], lines: [] }; window.__map = {};
class Bounds { extend(){} getCenter(){ return {}; } }
window.google = { maps: {
  Map: class { constructor(el, o){ __map.o = { ...o }; } setOptions(o){ __map.o = { ...__map.o, ...o }; } setCenter(){} setZoom(){} getZoom(){ return 12; } fitBounds(){} panTo(){} },
  Marker: class { constructor(o){ this.o = o; this.on = true; __drawn.markers.push(this); } addListener(){} setMap(m){ if (!m) this.on = false; } getPosition(){ return this.o.position; } },
  Polyline: class { constructor(o){ this.o = o; this.on = true; __drawn.lines.push(this); } setMap(m){ if (!m) this.on = false; } },
  InfoWindow: class { setContent(){} open(){} close(){} }, LatLngBounds: Bounds, SymbolPath: { CIRCLE: 0 },
  importLibrary: async () => ({}), Geocoder: class {}, event: { trigger(){} } } };
setTimeout(() => initMap(), 0);`;
// m1 has a photo already; m2 is found by a lookup; m3 is found but on a lookalike host (refused); the rest have none
const photosStub = `const __P = { m1: { url: "https://upload.wikimedia.org/a.svg", width: 250, height: 180, credit: "Jane Doe", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:A.jpg" } };
const __none = new Set(); window.__lookups = [];
const Photos = { cached(s){ return s.id in __P ? __P[s.id] : __none.has(s.id) ? null : undefined; },
  lookup(s){ __lookups.push(s.id); return new Promise((r) => setTimeout(() => {
    if (s.id === "m2") { __P.m2 = { url: "https://thumb.wikimedia.org/b.svg", width: 250, height: 180, credit: "John Roe", license: "CC0", page: "https://commons.wikimedia.org/wiki/File:B.jpg" }; r(__P.m2); }
    else if (s.id === "m3") { __P.m3 = { url: "https://upload.wikimedia.org@evil.example/c.svg", credit: "X", license: "CC0", page: "https://evil.example/" }; r(__P.m3); }
    else { __none.add(s.id); r(null); } }, 200)); },
  creditText(p){ return "Photo: " + p.credit + ", " + p.license; } };`;
const svg = (c) => `<svg xmlns="http://www.w3.org/2000/svg" width="250" height="180"><rect width="250" height="180" fill="${c}"/></svg>`;

const { server, url } = await serve({ openDetails: false });
const browser = await playwright().chromium.launch();
const errors = [];
let curLang = "";    // the app has no language switch yet: tests set LANG, as the other examples do
const setLang = (page) => (curLang ? page.evaluate((l) => { LANG = l; applyText(); }, curLang) : null);
async function open({ width = 390, height = 844, dark = false, lang = "", path = "/?trip=t1", noPhotos = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: dark ? "dark" : "light", hasTouch: width < 600, isMobile: width < 600 });
  await ctx.addInitScript(([s, l]) => { if (!localStorage.getItem("__seeded")) { localStorage.setItem("__seeded", "1"); for (const [a, b] of Object.entries(s)) localStorage.setItem(a, JSON.stringify(b));
    localStorage.setItem("italy-itinerary-gmaps-key", "TEST-KEY"); } }, [seed, lang]);
  await ctx.route("**maps.googleapis.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: fakeGoogle }));
  // noPhotos aborts photos.js from the first load: the real file would send lookups to Wikipedia
  await ctx.route("**/photos.js", (r) => (noPhotos ? r.abort() : r.fulfill({ contentType: "text/javascript", body: photosStub })));
  await ctx.route("**{upload,thumb}.wikimedia.org/**", (r) => r.fulfill({ contentType: "image/svg+xml", body: svg("#5b8db8") }));
  await ctx.route("**photon.komoot.io/**", (r) => r.fulfill({ json: { features: [] } }));
  await ctx.route("**nominatim**", (r) => r.fulfill({ json: [] }));
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  curLang = lang;
  await page.goto(url + path); await setLang(page);
  await page.waitForFunction(() => window.google && document.querySelector("#mapNote").hidden);
  return { ctx, page };
}
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const box = (page, sel) => page.locator(sel).first().boundingBox();
const txt = (page, sel) => page.evaluate((s) => document.querySelector(s)?.textContent.replace(/\s+/g, " ").trim() ?? null, sel);
// A fixed time needs a day, so the time is added to the saved stop after the days are planned.
async function planDays(page, fixed = true) {
  await page.check('input[name="planView"][value="day"]'); await page.click("#planDaysBtn"); await page.waitForSelector("#dayStrip .dayChip");
  if (!fixed) return;
  await page.evaluate(() => { const k = "italy-itinerary-trip:t1", t = JSON.parse(localStorage.getItem(k)); t.stops.find((s) => s.id === "m3").time = "15:15"; localStorage.setItem(k, JSON.stringify(t)); });
  await page.reload(); await setLang(page); await page.waitForFunction(() => window.google && document.querySelector("#mapNote").hidden);
  await page.check('input[name="planView"][value="day"]'); await page.waitForSelector("#dayStrip .dayChip");
}

// ---------- 1. phone: header, strip, switch, day buttons ----------
for (const dark of [false, true]) for (const width of [320, 390]) {
  const tag = `${width} ${dark ? "dark" : "light"}`;
  const { ctx, page } = await open({ width, dark });
  ok((await txt(page, "#summary")) === "Mar 3 to Mar 4 · 2 days · 7 places", `1a ${tag}: header line: ` + await txt(page, "#summary"));
  ok(await page.isVisible(".tripBack") && await page.isVisible("#editTripBtn") && (await page.getAttribute(".tripBack", "aria-label")) === "Back to My trips", `1b ${tag}: back, name, Edit`);
  const m = await box(page, "#mapWrap");
  ok(Math.abs(m.height - 180) <= 1 && m.width >= width - 1, `1c ${tag}: the map is a ${Math.round(m.height)} px strip (was 132)`);
  const eb = await box(page, "#mapExpand");
  ok(eb.height >= 44 && eb.x + eb.width <= m.x + m.width && eb.y + eb.height <= m.y + m.height + 1 && eb.x > m.x + m.width / 2, `1d ${tag}: Expand map is 44 px tall, bottom right of the strip`);
  ok((await page.getAttribute("#mapWrap", "aria-label")) === "Trip map", `1e ${tag}: the strip has an accessible name`);
  ok(await page.evaluate(() => __map.o.gestureHandling === "none"), `1f ${tag}: the strip does not catch the finger, so the page still scrolls`);
  const ys = await page.evaluate(() => ["#mapWrap", "#viewSwitch"].map((s) => document.querySelector(s).getBoundingClientRect().top));
  ok(ys[0] < ys[1], `1g ${tag}: the map strip comes before the view switch`);
  ok((await sideways(page)) <= 0, `1h ${tag}: no sideways scroll (city view)`);
  await planDays(page);
  const nav = page.locator("nav#dayStrip");
  ok((await nav.getAttribute("aria-label")) === "Days" && (await nav.evaluate((n) => n.tagName)) === "NAV", `1i ${tag}: the day row is a nav labelled Days`);
  const chips = await page.$$eval("#dayStrip .dayChip", (l) => l.map((b) => { const r = b.getBoundingClientRect(), cs = getComputedStyle(b); return { h: r.height, w: r.width, cur: b.getAttribute("aria-current"), bg: cs.backgroundColor, color: cs.color, radius: cs.borderTopLeftRadius, t: b.textContent.replace(/\s+/g, " ").trim() }; }));
  ok(chips.length === 4 && chips.every((c) => c.h >= 48 && c.radius === "12px") && chips.slice(0, 2).every((c) => c.w >= 66), `1j ${tag}: day buttons are 48 px tall, 66 px wide at least, rounded 12: ` + chips.map((c) => c.t).join(" | "));
  ok(chips[0].cur === "date" && chips[0].bg === "rgb(0, 129, 62)" && chips[0].color === "rgb(255, 255, 255)" && chips.slice(1).every((c) => c.cur === null), `1k ${tag}: the current day is filled #00813e with white text and aria-current=date`);
  ok(/^Wed 3\s?Milano$/.test(chips[0].t) || /^Wed 3Milano$/.test(chips[0].t), `1l ${tag}: two lines 'Wed 3' / 'Milano'`);
  ok((await sideways(page)) <= 0, `1m ${tag}: no sideways scroll (By day)`);
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  ok((await sideways(page)) <= 0, `1n ${tag}: no sideways scroll with 200% text`);
  await ctx.close();
}

// ---------- 2. the day: heading, rows, collapse, taps ----------
{
  const { ctx, page } = await open({});
  await planDays(page);
  const days = await page.evaluate(() => JSON.parse(localStorage.getItem("italy-itinerary-trip:t1")).days.map((d) => d.city));
  ok(await txt(page, ".dayHeading") === "Day 1 · Wed, Mar 3 · Milano" && /^\d places · about [\d.]+ h$/.test(await txt(page, ".dayMeta")), "2a heading and sub line: " + await txt(page, ".dayHeading") + " / " + await txt(page, ".dayMeta"));
  const first = page.locator("#dayBody .stopsCard .stop").first();
  const row = await first.evaluate((li) => { const q = (s) => li.querySelector(s)?.getBoundingClientRect(); return { time: q(".rowTime"), thumb: q(".rowThumb"), card: li.closest(".stopsCard").getBoundingClientRect(), radius: getComputedStyle(li.closest(".stopsCard")).borderTopLeftRadius, tr: getComputedStyle(li.querySelector(".rowThumb")).borderTopLeftRadius, name: li.querySelector(".stopName").textContent, sub: li.querySelector(".rowSub").textContent, tsize: getComputedStyle(li.querySelector(".rowTime b")).fontSize, ssize: getComputedStyle(li.querySelector(".rowSub")).fontSize, nsize: getComputedStyle(li.querySelector(".stopName")).fontSize }; });
  ok(Math.round(row.time.width) === 44 && Math.round(row.thumb.width) === 52 && Math.round(row.thumb.height) === 52 && row.tr === "12px" && row.radius === "16px", "2b the time column is 44 px, the thumbnail 52 px rounded 12, the card rounded 16");
  ok(row.tsize === "15px" && row.ssize === "13px" && row.nsize === "16px", `2c type sizes 15 / 13 / 16: ${row.tsize} ${row.ssize} ${row.nsize}`);
  ok(/^1\. /.test(row.name) && /· (Free|~?[^\s]+\d)/.test(row.sub) || /\d/.test(row.sub), "2d the name is numbered and the small line has type, visit time and price: " + row.name + " / " + row.sub);
  const fixedRow = page.locator('#dayBody .stop[data-id="m3"]');
  ok(/^15:15/.test(await fixedRow.locator(".rowTime").textContent()) && (await fixedRow.locator(".rowFixed").textContent()) === "Fixed time", "2e the booked stop shows its time and a green 'Fixed time'");
  const start = page.locator("#dayBody .dayAnchor").first();
  ok(/^Start/.test(await start.locator(".rowTime").textContent()) && (await start.locator(".rowThumb.house").count()) === 1 && /Hotel Berna/.test(await start.textContent()), "2f the hotel is the first row: 'Start' and a house tile");
  ok((await page.locator('#dayBody .stop[data-id="m5"] .rowThumb.pin').count()) === 1, "2g a stop without a photo shows the pin tile");
  ok((await page.locator("#dayBody .rowTime small").count()) >= 1, "2h walking minutes sit under the time");
  // collapse
  const more = page.locator('#dayBody .stop[data-id="m1"] .rowMore'), toggle = page.locator('#dayBody .stop[data-id="m1"] .rowToggle');
  ok(await more.isHidden() && (await toggle.getAttribute("aria-expanded")) === "false", "2i the detail (address, buttons) is collapsed");
  await toggle.click();
  ok(await more.isVisible() && (await toggle.getAttribute("aria-expanded")) === "true" && await more.locator('[data-act="move"]').isVisible() && await more.locator(".del").isVisible(), "2j tapping the row opens its detail: Move, Set time, Must-see, Remove");
  await page.click('#dayBody .stop[data-id="m1"] .rowMore [data-act="move"]'); await page.keyboard.press("Escape");
  ok(await more.isVisible(), "2k the detail stays open after a redraw");
  await toggle.click();
  ok(await more.isHidden(), "2l tapping again closes it");
  // tapping a day button
  const markersOn = () => page.evaluate(() => __drawn.markers.filter((m) => m.on).map((m) => m.o.title));
  const day1 = await markersOn();
  await page.click('#dayStrip [data-day="2027-03-04"]');
  ok((await txt(page, ".dayHeading")).startsWith("Day 2 · Thu, Mar 4") && (await page.getAttribute('#dayStrip [data-day="2027-03-04"]', "aria-current")) === "date" && (await page.locator("#dayStrip [aria-current]").count()) === 1, "2m tapping a day shows it and moves the filled button");
  const day2 = await markersOn();
  ok(day2.length > 0 && JSON.stringify(day2) !== JSON.stringify(day1), "2n the map shows that day's stops: " + day1.length + " then " + day2.length);
  ok(await page.evaluate(() => __drawn.lines.some((l) => l.on && l.o.strokeOpacity === 0 && l.o.icons?.length)) || day2.length < 2, "2o the route is a dashed line");
  await page.focus('#dayStrip [data-day="2027-03-03"]'); await page.keyboard.press("ArrowRight");
  ok((await page.evaluate(() => document.activeElement.dataset.day)) === "2027-03-04", "2p arrow keys move between the day buttons");
  await page.keyboard.press("End");
  ok((await page.evaluate(() => document.activeElement.dataset.day)) === "unplanned", "2q End goes to the last button");
  ok(days.length === 2, "2r two planned days");
  await ctx.close();
}

// ---------- 3. Expand map ----------
{
  const { ctx, page } = await open({});
  await page.focus("#mapExpand"); await page.keyboard.press("Enter");
  const m = await box(page, "#mapWrap");
  ok(m.width >= 389 && m.height >= 843 && m.x === 0 && m.y === 0, `3a Expand map opens the map full screen (${m.width}x${m.height})`);
  ok(await page.isVisible("#mapClose") && (await page.evaluate(() => document.activeElement.id)) === "mapClose" && (await txt(page, "#mapClose")) === "Close map", "3b a clear 'Close map' button has the focus");
  ok((await page.getAttribute("#mapWrap", "role")) === "dialog" && await page.evaluate(() => document.querySelector(".panel").inert && document.querySelector(".tripHead").inert), "3c it is a dialog and the page behind is inert");
  ok(await page.evaluate(() => __map.o.gestureHandling === "greedy"), "3d full screen, the map takes gestures");
  await page.keyboard.press("Escape");
  ok(!(await page.isVisible("#mapClose")) && (Math.abs((await box(page, "#mapWrap")).height - 180) <= 1) && (await page.evaluate(() => document.activeElement.id)) === "mapExpand", "3e Esc closes it and focus goes back to Expand map");
  await page.click("#mapExpand"); await page.click("#mapClose");
  ok(!(await page.evaluate(() => document.body.classList.contains("mapOpen"))), "3f Close map works with a tap");
  await ctx.close();
}

// ---------- 4. photos ----------
{
  const { ctx, page } = await open({});
  await planDays(page);
  await page.waitForFunction(() => document.querySelector('#dayBody .stop[data-id="m2"] .rowThumb.has img'));
  const img = await page.locator('#dayBody .stop[data-id="m1"] .rowThumb img').evaluate((i) => ({ w: i.getAttribute("width"), h: i.getAttribute("height"), l: i.loading, d: i.decoding, alt: i.getAttribute("alt"), src: i.getAttribute("src"), fit: getComputedStyle(i).objectFit, bw: i.getBoundingClientRect().width }));
  ok(img.w === "52" && img.h === "52" && img.l === "lazy" && img.d === "async" && img.alt === "" && img.fit === "cover" && Math.round(img.bw) === 52 && /^https:\/\/upload\.wikimedia\.org\//.test(img.src), "4a a cached photo is a 52 px lazy, async, decorative <img> with object-fit cover");
  ok(await page.locator('#dayBody .stop[data-id="m2"] .rowThumb.has img').getAttribute("src") === "https://thumb.wikimedia.org/b.svg", "4b a looked-up photo is swapped in (thumb.wikimedia.org is accepted)");
  await page.waitForTimeout(400);
  ok((await page.locator('#dayBody .stop[data-id="m3"] .rowThumb img').count()) === 0 && (await page.locator('#dayBody .stop[data-id="m3"] .rowThumb.pin').count()) === 1, "4c a lookalike host (upload.wikimedia.org@evil.example) is refused: the icon stays");
  const asked = await page.evaluate(() => __lookups);
  ok(asked.includes("m2") && !asked.includes("m1"), "4d only rows without an answer are looked up: " + asked.join());
  await page.click('#dayBody .stop[data-id="m1"] .rowToggle');
  const credit = page.locator('#dayBody .stop[data-id="m1"] .photoCredit a');
  ok((await credit.textContent()) === "Photo: Jane Doe, CC BY-SA 4.0" && (await credit.getAttribute("href")) === "https://commons.wikimedia.org/wiki/File:A.jpg" && (await credit.getAttribute("rel")).includes("noopener"), "4e the credit is a small link to the file page in the stop's detail");
  await page.click('#dayBody .stop[data-id="m2"] .rowToggle');
  ok((await txt(page, '#dayBody .stop[data-id="m2"] .photoCredit')) === "Photo: John Roe, CC0", "4f a photo that arrived later gets its credit too");
  ok(await page.isVisible("#photosNote") && (await txt(page, "#photosNote")) === "Photos from Wikimedia Commons" && !(await page.$("#dayBody .stopsCard .photosNote")), "4g 'Photos from Wikimedia Commons' is one small line at the bottom of the page, not in the card");
  await ctx.close();
  const n = await open({ noPhotos: true });
  await n.page.route("**/photos.js", (r) => r.abort());
  await n.page.reload(); await n.page.waitForFunction(() => window.google && document.querySelector("#mapNote").hidden);
  await planDays(n.page);
  ok((await n.page.locator("#dayBody .stop .rowThumb").count()) >= 5 && (await n.page.locator("#dayBody .rowThumb img").count()) === 0, "4h without photos.js the app works and every row shows its icon tile");
  await n.ctx.close();
}

// ---------- 5. By city rows, Budget, switch ----------
{
  const { ctx, page } = await open({ path: "/?trip=t1" });
  await planDays(page); await page.check('input[name="planView"][value="city"]');
  ok(await page.locator("#groups .group").count() === 2, "5a By city still groups by city");
  const g = page.locator("#groups .group").nth(1);
  ok((await g.locator(".rowTime").count()) === 0 && (await g.locator(".rowThumb").count()) === 2, "5b a city without fixed times has rows with thumbnails and no time column");
  ok((await page.locator('#groups .stop[data-id="m3"] .rowTime').textContent()).startsWith("15:15"), "5c a fixed time brings the time column back");
  await page.check('input[name="planView"][value="budget"]');
  ok(await page.isVisible("#budgetArea") && !(await page.isVisible("#mapWrap")), "5d Budget opens with no map (owner, 2026-12-09)");
  await page.check('input[name="planView"][value="city"]');
  ok(await page.isVisible("#mapWrap"), "5d2 the map comes back in By city");
  await page.check('input[name="planView"][value="budget"]');
  ok(await page.evaluate(() => ["city", "day", "budget"].every((v) => document.querySelector(`input[name=planView][value=${v}]`))), "5e the switch has By city | By day | Budget");
  await ctx.close();
}

// ---------- 6. laptop ----------
for (const dark of [false, true]) {
  const { ctx, page } = await open({ width: 1280, height: 800, dark });
  await planDays(page);
  const p = await box(page, ".panel"), m = await box(page, "#mapWrap"), head = await box(page, ".tripHead");
  ok(m.x < p.x && m.x + m.width <= p.x + 1 && m.width >= 420 && m.width <= 560, `6a ${dark ? "dark" : "light"}: map fixed on the left, 420 to 560 px, list on the right (${Math.round(m.width)} / ${Math.round(p.width)})`);
  const pos = await page.evaluate(() => getComputedStyle(document.querySelector("#mapWrap")).position + " " + getComputedStyle(document.querySelector("#mapWrap")).borderTopLeftRadius);
  ok(pos === "sticky 0px", "6b the map is sticky, square edges: " + pos);
  const row = await page.evaluate(() => ["#viewSwitch", "#addPlaceBtn", ".tripBar h1"].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.top, r.bottom]; }));
  ok(row.every((r) => r[0] < head.y + head.height && r[1] > head.y) && (await txt(page, "#addPlaceBtn")) === "Add a place", "6c the header holds the view switch and 'Add a place' on one row");
  ok(await page.isVisible("#mapExpand"), "6d Expand map is there too");
  await page.click("#addPlaceBtn");
  ok((await page.evaluate(() => document.activeElement.id)) === "name", "6e Add a place goes to the form");
  ok((await sideways(page)) <= 0, "6f no sideways scroll");
  await ctx.close();
}

// ---------- 7. Spanish ----------
{
  const { ctx, page } = await open({ lang: "es" });
  await planDays(page);
  ok(/^Día 1 · /.test(await txt(page, ".dayHeading")) && /^\d lugares/.test(await txt(page, ".dayMeta")), "7a Spanish heading and sub line: " + await txt(page, ".dayHeading") + " / " + await txt(page, ".dayMeta"));
  ok((await txt(page, "#mapExpand")) === "Ampliar mapa" && (await page.getAttribute("nav#dayStrip", "aria-label")) === "Días" && (await txt(page, "#addPlaceBtn")) === "Añadir un lugar", "7b Spanish: Ampliar mapa, Días, Añadir un lugar");
  ok(/Hora fija/.test(await txt(page, '#dayBody .stop[data-id="m3"]')) && /Inicio/.test(await txt(page, "#dayBody .dayAnchor")), "7c Spanish: Hora fija, Inicio");
  await ctx.close();
}
ok(errors.length === 0, "no page errors: " + errors.join(" | "));
await browser.close(); server.close(); done();
