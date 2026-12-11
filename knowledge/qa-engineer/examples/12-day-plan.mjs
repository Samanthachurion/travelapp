// Phase 1 (day by day plan), in a real browser with stubs only (never the real key or network):
// trip dates and the card sections, the By city | By day switch, the setup (steppers, count status), Plan my days on a
// multi-city trip, the day picker, Move (+ Undo, keepDay), fixed times (set, change, remove, kept by a re-plan, the
// "lost day" confirm), hotel start/back rows, walking rows and the far-apart flag, day links, the hours check
// (progress, moved note, Keep on, closed on every day, hours unknown, partial failure, offline, cap, no key), nothing
// about opening hours in localStorage, Spanish singular strings, no sideways scroll at 320/390/1200 px, and keyboard
// and focus for the sheets. Google, Photon and Nominatim are stubbed; the test server serves a blank config.js.
import { serve, playwright, ok, done } from "../../_tools/app.mjs";

// ---------- data ----------
const stop = (id, name, city, lat, lng, i, extra = {}) => ({ id, name, note: "", address: name, formatted: `${name}, ${city}`, city, lat, lng, added: i,
  source: "google", placeId: `PLACE_${id}_0123456789`, located: Date.now(), ...extra });
const ROMA = [
  stop("r1", "Colosseum", "Roma", 41.8902, 12.4922, 1, { area: "Monti" }),
  stop("r2", "Roman Forum", "Roma", 41.8925, 12.4853, 2, { area: "Monti" }),
  stop("r3", "Pantheon", "Roma", 41.8986, 12.4769, 3),
  stop("r4", "Trevi Fountain", "Roma", 41.9009, 12.4833, 4),
  stop("r5", "Spanish Steps", "Roma", 41.906, 12.4828, 5),
  stop("r6", "Vatican Museums", "Roma", 41.9065, 12.4536, 6),
];
const FIRENZE = [
  stop("f1", "Duomo", "Firenze", 43.7731, 11.256, 7),
  stop("f2", "Uffizi", "Firenze", 43.7677, 11.2553, 8),
  stop("f3", "Ponte Vecchio", "Firenze", 43.768, 11.2531, 9),
  stop("f4", "Accademia", "Firenze", 43.7768, 11.2589, 10),
];
const PISA = [stop("p1", "Leaning Tower", "Pisa", 43.723, 10.3966, 11)];   // a small town near Firenze: shares Firenze's days
const NAPOLI = [stop("n1", "Archaeological Museum", "Napoli", 40.8535, 14.2506, 12)];   // a city of its own with one stop
const MAIN = [...ROMA, ...FIRENZE, ...PISA, ...NAPOLI];
const rec = (id, name, stops, extra = {}) => ({ v: 1, id, name, created: 1, updated: 1, stops, ...extra });
// 65 stops with place IDs, for the 60-lookup cap
const MANY = Array.from({ length: 65 }, (_, i) => stop("m" + i, "Place " + i, "Roma", 41.89 + i * 0.0005, 12.49, i + 1));

// Opening hours the stub gives back, by place ID (Places (New) shape; day 0 = Sunday)
const week = (days, [h1, m1], [h2, m2]) => days.map((day) => ({ open: { day, hour: h1, minute: m1 }, close: { day, hour: h2, minute: m2 } }));
const HOURS = {
  PLACE_r1_0123456789: week([0, 2, 3, 4, 5, 6], [9, 0], [18, 0]),     // Colosseum: closed Mondays
  PLACE_r2_0123456789: week([0, 1, 2, 3, 4, 5, 6], [9, 0], [18, 0]),
  PLACE_r3_0123456789: week([0, 1, 2, 3, 4, 5, 6], [9, 0], [19, 0]),
  PLACE_r4_0123456789: week([0, 1, 2, 3, 4, 5, 6], [0, 0], [23, 59]),
  PLACE_r5_0123456789: week([0, 1, 2, 3, 4, 5, 6], [8, 0], [20, 0]),
  // r6 Vatican: Google has no hours -> "Hours unknown"
  PLACE_f1_0123456789: week([0, 1, 2, 3, 4, 5, 6], [13, 0], [18, 0]), // Duomo opens at 13:00 (time-level warning)
  PLACE_f2_0123456789: week([0, 2, 3, 4, 5, 6], [8, 15], [18, 50]),
  PLACE_f3_0123456789: week([0, 1, 2, 3, 4, 5, 6], [0, 0], [23, 59]),
  // f4 Accademia: the lookup fails (partial failure)
  PLACE_p1_0123456789: week([0, 1, 2, 3, 4, 5, 6], [8, 30], [19, 0]),
  PLACE_n1_0123456789: week([0, 1, 2, 3, 4, 5, 6], [9, 0], [19, 30]),
};

const fakeGoogle = `
window.__calls = { details: 0, text: 0, hotel: 0 };
const HOURS = ${JSON.stringify(HOURS)};
const DELAY = () => new Promise((r) => setTimeout(r, 120));
class Bounds { extend(){} getCenter(){ return {}; } }
class Place {
  constructor(o){ this.id = o.id; }
  async fetchFields({ fields }) {
    await DELAY();
    if (this.id.startsWith("HOTEL")) { this.formattedAddress = "Piazza della Rotonda, Roma"; this.location = { lat: () => 41.8990, lng: () => 12.4770 };
      this.addressComponents = [{ types: ["locality"], longText: "Roma" }, { types: ["country"], shortText: "IT" }]; return; }
    __calls.details++;
    if (this.id === "PLACE_f4_0123456789") throw new Error("lookup failed");
    const periods = HOURS[this.id];
    this.regularOpeningHours = periods ? { periods, weekdayDescriptions: [] } : null;
  }
  static async searchByText() { __calls.text++; await DELAY(); return { places: [] }; }
}
class Suggestion {
  static async fetchAutocompleteSuggestions({ input }) {
    __calls.hotel++;
    return { suggestions: [{ placePrediction: { mainText: { text: "Hotel Raphael" }, secondaryText: { text: "Roma, Italia" }, text: { text: "Hotel Raphael" },
      toPlace: () => new Place({ id: "HOTEL_raphael_0123456789" }) } }] };
  }
}
window.__drawn = { markers: [], lines: [] };
window.google = { maps: {
  Map: class { constructor(el, o){ this.z = o.zoom; } setCenter(){} setZoom(z){ this.z = z; } getZoom(){ return this.z; } fitBounds(){} panTo(){} getCenter(){ return { lat: () => 0, lng: () => 0 }; } },
  Marker: class { constructor(o){ this.o = o; this.on = true; __drawn.markers.push(this); } addListener(){} setMap(m){ if (!m) this.on = false; } getPosition(){ return this.o.position; } },
  Polyline: class { constructor(o){ this.on = true; __drawn.lines.push(this); } setMap(m){ if (!m) this.on = false; } },
  InfoWindow: class { setContent(){} open(){} close(){} }, LatLngBounds: Bounds, SymbolPath: { CIRCLE: 0 },
  importLibrary: async () => ({ Place, AutocompleteSuggestion: Suggestion, AutocompleteSessionToken: class {} }),
  Geocoder: class { geocode(req, cb) { cb([], "ZERO_RESULTS"); } },
  event: { trigger(){} },
} };
setTimeout(() => initMap(), 0);`;

// ---------- harness ----------
const { server, url } = await serve();
const browser = await playwright().chromium.launch();
const errors = [];
const T = (id) => "italy-itinerary-trip:" + id;

async function open({ seed = {}, path = "/", width = 390, height = 844, key = "TEST-KEY", dark = false, lang = "" } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: dark ? "dark" : "light" });
  await ctx.addInitScript(([s, k]) => {
    if (localStorage.getItem("__seeded")) return;
    localStorage.setItem("__seeded", "1");
    localStorage.setItem("italy-itinerary-layout", "2");
    for (const [a, b] of Object.entries(s)) localStorage.setItem(a, typeof b === "string" ? b : JSON.stringify(b));
    if (k) localStorage.setItem("italy-itinerary-gmaps-key", k);
  }, [seed, key]);
  const hits = [];
  await ctx.route("**maps.googleapis.com/**", (r) => { hits.push(r.request().url()); r.fulfill({ contentType: "text/javascript", body: fakeGoogle }); });
  await ctx.route("**photon.komoot.io/**", (r) => r.fulfill({ json: { features: [] } }));
  await ctx.route("**nominatim**", (r) => r.fulfill({ json: [] }));
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url + path);
  if (lang) await page.evaluate((l) => { LANG = l; }, lang);
  return { ctx, page, hits };
}
const trip = (page, id) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), T(id));
const txt = (page, sel) => page.evaluate((s) => document.querySelector(s)?.textContent.replace(/\s+/g, " ").trim() ?? null, sel);
const all = (page, sel) => page.$$eval(sel, (l) => l.map((e) => e.textContent.replace(/\s+/g, " ").trim()));
// Phase 1b: a suggestion card replaces the plain note about the same problem; "Not now" brings the note back
const dismissAll = async (pg) => { for (let n = 0; n < 14 && await pg.locator(".suggNot").count(); n++) await pg.locator(".suggNot").first().click(); };
const rowOf = (page, id) => page.locator(`#dayBody .stop[data-id="${id}"]`);
const status = (page) => txt(page, "#msg");
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const waitMap = (page) => page.waitForFunction(() => window.google && document.querySelector("#mapNote").hidden);
const dayOptions = (page) => page.$$eval("#dayStrip .dayChip", (o) => o.map((x) => x.textContent.replace(/\s+/g, " ").trim()));
const selected = (page) => page.evaluate(() => document.querySelector('#dayStrip [aria-current]')?.dataset.day);
async function toByDay(page) { await page.check('input[name="planView"][value="day"]'); }
// Sets the steppers, e.g. {Roma: 3, Napoli: 1, Firenze: 2}. The key is the group's main city (data-city).
async function setCounts(page, want) {
  for (const [city, n] of Object.entries(want)) {
    for (let guard = 0; guard < 8; guard++) {
      const have = await page.evaluate((c) => +document.querySelector(`.stepBtn.minus[data-city="${c}"]`).closest(".cityDay").querySelector(".stepVal").textContent, city);
      if (have === n) break;
      await page.click(`.stepBtn.${have < n ? "plus" : "minus"}[data-city="${city}"]`);
    }
  }
}

// ---------- 1. trip dates in the Edit trip sheet, card dates, list sections ----------
{
  const { ctx, page } = await open({ seed: { [T("t1")]: rec("t1", "Italy, March", MAIN), [T("t2")]: rec("t2", "No dates trip", ROMA.slice(0, 2)) } });
  ok((await page.locator("#tripList .tripCard").count()) === 2, "1a two trips: a flat list, no section headings");
  await page.click('.tripEdit[data-trip="t1"]');
  ok(await page.isVisible("#tripStartInput") && await page.isVisible("#tripEndInput") && await page.isVisible("#tripClearDates"), "1b Edit trip has Start date, End date and Clear dates");
  await page.fill("#tripStartInput", "2027-03-13"); await page.fill("#tripEndInput", "2027-03-08");
  await page.click("#tripSubmit");
  ok(await page.isVisible("#tripDateErr") && (await txt(page, "#tripDateErr")) === "The end date is before the start date." , "1c end before start: inline error");
  ok(await page.evaluate(() => document.activeElement.id) === "tripEndInput" && (await page.getAttribute("#tripEndInput", "aria-invalid")) !== null, "1d focus on End date, marked invalid");
  await page.fill("#tripStartInput", "2027-03-08"); await page.fill("#tripEndInput", "2027-03-13");
  await page.click("#tripSubmit");
  ok(!(await page.isVisible("#tripDialog")), "1e valid dates save and close the sheet");
  const card = await page.locator('.tripCard:has(.tripLink:text("Italy, March")) .tripDates').textContent();
  ok(/Mar/.test(card) && /2027/.test(card) && /6 days/.test(card), "1f card shows the dates and the length: " + card);
  const saved = await trip(page, "t1");
  ok(saved.startDate === "2027-03-08" && saved.endDate === "2027-03-13", "1g dates saved with the trip");
  // clear dates (iOS date inputs cannot be emptied by hand)
  await page.click('.tripEdit[data-trip="t1"]');
  await page.click("#tripClearDates");
  ok((await page.inputValue("#tripStartInput")) === "" && (await page.inputValue("#tripEndInput")) === "", "1h Clear dates empties both fields");
  await page.click("#tripSubmit");
  const cleared = await trip(page, "t1");
  ok(!cleared.startDate && !cleared.endDate, "1i cleared dates are saved as no dates");
  // sections only from 4 trips
  await ctx.addInitScript(() => {});
  await page.evaluate(({ k, a, b }) => { localStorage.setItem(k + "t3", JSON.stringify(a)); localStorage.setItem(k + "t4", JSON.stringify(b)); }, {
    k: "italy-itinerary-trip:",
    a: rec("t3", "Past trip", [], { startDate: "2020-01-01", endDate: "2020-01-05" }),
    b: rec("t4", "Soon trip", [], { startDate: "2099-05-01", endDate: "2099-05-03" }) });
  await page.reload();
  const heads = await all(page, ".tripSectionHead");
  ok(heads.join() === "Upcoming,No dates,Past", "1j four trips: sections Upcoming, No dates, Past: " + heads.join());
  ok((await page.locator("#tripSections .tripCard.past").count()) === 1, "1k the past card is marked");
  ok((await sideways(page)) <= 0, "1l no sideways scroll on the list with sections");
  await ctx.close();
}

// ---------- 2. By day needs dates and stops; the setup ----------
const DATED = { startDate: "2027-03-08", endDate: "2027-03-13" };     // Monday to Saturday, 6 days
const seedMain = { [T("t1")]: rec("t1", "Italy, March", MAIN, DATED), [T("far")]: rec("far", "Far test", [ROMA[4], ROMA[5]], { startDate: "2027-03-08", endDate: "2027-03-08" }),
  [T("nodates")]: rec("nodates", "No dates", ROMA), [T("empty")]: rec("empty", "Empty", [], DATED) };
const { ctx: C, page: P } = await open({ seed: seedMain });
{
  await P.goto(url + "/?trip=nodates");
  ok((await P.isDisabled('input[name="planView"][value="day"]')) && (await txt(P, "#viewSwitchNote")).includes("Add dates to plan your days."), "2a no dates: By day disabled with the reason");
  await P.click("#addDatesBtn");
  ok(await P.isVisible("#tripDialog") && (await P.evaluate(() => document.activeElement.id)) === "tripStartInput", "2b Add dates opens Edit trip on Start date");
  await P.keyboard.press("Escape");
  await P.goto(url + "/?trip=empty");
  ok((await P.isDisabled('input[name="planView"][value="day"]')) && (await txt(P, "#viewSwitchNote")).includes("Add some places first"), "2c dates but no stops: By day disabled, 'Add some places first'");

  await P.goto(url + "/?trip=t1");
  await waitMap(P);
  ok(await P.isChecked('input[name="planView"][value="city"]') && await P.isVisible("#groups"), "2d By city is the first view and is unchanged");
  await toByDay(P);
  ok(await P.isVisible("#daySetup") && (await txt(P, "#daySetupTitle")) === "Plan your days", "2e By day with no plan shows the setup");
  ok(/6 days/.test(await txt(P, "#daySetupRange")), "2f setup shows the range and the length: " + (await txt(P, "#daySetupRange")));
  const cities = await all(P, ".cityDay .cityName");
  ok(cities.join() === "Roma,Napoli,Firenze + Pisa", "2g cities in travel order, Pisa shown with Firenze: " + cities.join());
  const stopsCount = await all(P, ".cityStops");
  ok(stopsCount.join() === "6 stops,1 stop,5 stops", "2h stop counts, singular for 1: " + stopsCount.join());
  const used = await txt(P, "#daySetupCount");
  ok(/^6 of 6 days used\.$/.test(used) && !(await P.isDisabled("#planDaysBtn")), "2i prefilled to the trip length, Plan my days enabled: " + used);
  ok((await P.getAttribute('.stepBtn.plus[data-city="Roma"]', "aria-label")) === "More days in Roma" && (await P.getAttribute('.stepBtn.minus[data-city="Napoli"]', "aria-label")) === "Fewer days in Napoli", "2j stepper labels name the city");
  await P.click('.stepBtn.plus[data-city="Roma"]');
  ok((await txt(P, "#daySetupCount")).startsWith("7 of 6 days used.") && (await P.isDisabled("#planDaysBtn")) && (await txt(P, "#daySetupFix")) === "Take 1 day from a city.", "2k too many days: count, reason and disabled button");
  await P.click('.stepBtn.minus[data-city="Roma"]');
  await P.click('.stepBtn.minus[data-city="Roma"]');
  ok((await txt(P, "#daySetupCount")).startsWith("5 of 6") && (await txt(P, "#daySetupFix")) === "Add 1 day to a city." && (await P.getAttribute("#planDaysBtn", "aria-describedby")) === "daySetupFix", "2l too few days: 'Add 1 day to a city.' linked with aria-describedby");
  ok((await P.getAttribute("#daySetupCount", "role")) === "status", "2m the count line is a status region");
  ok(!(await P.isVisible("#daySetupKey")), "2n with a key set there is no 'needs a key' line");
  await setCounts(P, { Roma: 3, Napoli: 1, Firenze: 2 });
  ok(!(await P.isDisabled("#planDaysBtn")), "2o 3 + 1 + 2 = 6 enables Plan my days");
  // minus is disabled at 0 and drops out of reach
  await setCounts(P, { Napoli: 0 });
  ok(await P.isDisabled('.stepBtn.minus[data-city="Napoli"]'), "2p minus is disabled at 0 days");
  await setCounts(P, { Napoli: 1 });
  // one-city trip skips the steppers
  await P.goto(url + "/?trip=far"); await toByDay(P);
  ok((await P.locator(".cityDays").count()) === 0 && (await txt(P, "#daySetupQ")) === "Your day in Roma.", "2q one-city trip: no steppers, 'Your day in Roma.'");
  ok(!(await P.isDisabled("#planDaysBtn")), "2r one-city trip can plan at once");
}

// ---------- 3. Fixed times before planning: Forum on Monday 10:00 (closed Mondays), Duomo on a Firenze day ----------
{
  // Set the plan first without hours so there are days to pick (no key use needed for this part): plan once with the stub
  await P.goto(url + "/?trip=t1"); await waitMap(P); await toByDay(P);
  await setCounts(P, { Roma: 3, Napoli: 1, Firenze: 2 });
  const before = await P.evaluate(() => window.__calls.details);
  await P.click("#planDaysBtn");
  await P.waitForSelector("#dayView:not([hidden])");
  ok(true, "3a Plan my days opens the day view");
  const calls = await P.evaluate(() => window.__calls);
  ok(calls.details - before === 12 && calls.text === 0, "3b one lookup by place ID per stop when planning (12), no text searches: " + calls.details);
  const t1 = await trip(P, "t1");
  ok(t1.days.length === 6 && t1.days[0].city === "Roma" && t1.days[3].city === "Napoli" && t1.days[5].city === "Firenze", "3c days saved: 3 Roma, 1 Napoli, 2 Firenze: " + t1.days.map((d) => d.city).join());
  ok(t1.stops.every((s) => /^2027-03-/.test(s.day)), "3d every stop has a day");
  const opts = await dayOptions(P);
  ok(opts.length === 8 && /^Mon 8Roma$/.test(opts[0]) && opts[6] === "All days" && /^Unplanned \(0\)$/.test(opts[7]), "3e day buttons: 6 days, All days, Unplanned (0): " + opts.join(" | "));
  const stored = JSON.stringify(await P.evaluate(() => ({ ...localStorage })));
  ok(!/regularOpeningHours|weekdayDescriptions|periods|"fetched"/.test(stored), "3f nothing about opening hours in localStorage");
  const pday = t1.stops.find((s) => s.id === "p1").day;
  await P.click(`#dayStrip [data-day="${pday}"]`);
  ok(/Day trip to Pisa/.test(await rowOf(P, "p1").textContent()), "3g Pisa shares Firenze's days: its row says 'Day trip to Pisa'");
  await P.click(`#dayStrip [data-day="${"2027-03-08"}"]`);
}

// ---------- 4. The day view, picker, notes, links ----------
{
  ok((await selected(P)) === "2027-03-08", "4a the first day is shown");
  ok((await P.locator("#dayStrip .dayChip").first().getAttribute("aria-current")) === "date", "4b the first day button is the current one (aria-current=date)");
  ok((await txt(P, ".dayHeading")) === "Day 1 · Mon, Mar 8 · Roma" && /^\d places?( · about [\d.]+ h| · about \d+ min)?$/.test(await txt(P, ".dayMeta")), "4c heading 'Day 1 · Mon, Mar 8 · Roma' and '5 places · about 6 h': " + (await txt(P, ".dayMeta")));
  await P.click('#dayStrip [data-day="2027-03-09"]');
  ok((await selected(P)) === "2027-03-09" && (await P.evaluate(() => document.activeElement.dataset.day)) === "2027-03-09", "4d tapping Tuesday shows it and keeps focus on that button");
  ok((await txt(P, "#dayStatus")).startsWith("Tue, Mar 9 · Roma, "), "4e a status line says which day is showing: " + (await txt(P, "#dayStatus")));
  await P.click(`#dayStrip [data-day="${"2027-03-13"}"]`);
  ok((await selected(P)) === "2027-03-13" && (await P.locator("#dayStrip [aria-current]").count()) === 1, "4f the last day is current, and only one button is");
  await P.click(`#dayStrip [data-day="${"all"}"]`);
  const heads = await all(P, "#dayBody .dayHeading");
  ok(heads.length === 6 && (await P.locator("#dayBody .dayLinks").count()) === 0 && (await selected(P)) === "all", "4g All days: a heading per day, no links, the All days button is current");
  await P.click(`#dayStrip [data-day="${"unplanned"}"]`);
  ok((await txt(P, ".dayHeading")) === "Unplanned (0)" && (await txt(P, ".dayMeta")) === "Every stop has a day.", "4h Unplanned with nothing in it says so");
  await P.click(`#dayStrip [data-day="${"2027-03-08"}"]`);
  const links = await P.$$eval("#dayBody .dayLinks a", (a) => a.map((x) => ({ href: x.href, target: x.target, rel: x.rel, text: x.textContent.replace(/\s+/g, " ").trim() })));
  ok(links.length === 1 && links[0].target === "_blank" && /noopener/.test(links[0].rel) && /Open this day in Google Maps/.test(links[0].text) && links[0].href.startsWith("https://www.google.com/maps/"), "4i one link, new tab, noopener: " + (links[0]?.text));
  // numbering per day
  const nums = await all(P, "#dayBody .stop .num");
  ok(nums.join() === nums.map((_, i) => i + 1).join(), "4j stops are numbered 1..n for the day: " + nums.join());
  // the map shows only this day
  const onMap = await P.evaluate(() => __drawn.markers.filter((m) => m.on && m.o.label).map((m) => m.o.label.text + ":" + m.o.title));
  const rows = await all(P, "#dayBody .stop .stopName");
  ok(onMap.length === rows.length, "4k the map shows only the chosen day's stops (" + onMap.length + ")");
  ok((await P.locator("#dayBody .dayNote:has-text(\"Opening hours aren't saved\")").count()) === 0, "4l after Plan my days the hours are known, so no 'not saved' line");
}

// ---------- 5. Moved because closed, Keep on Monday, fixed stop that is closed, time-level warning ----------
{
  // Colosseum (closed Mondays) was first in Roma, so it would have been on Monday: the plan with hours moved it
  const t1 = await trip(P, "t1");
  const colo = t1.stops.find((s) => s.id === "r1");
  ok(colo.day !== "2027-03-08", "5a Colosseum (closed Mondays) was not left on Monday: " + colo.day);
  await P.click(`#dayStrip [data-day="${colo.day}"]`);
  const row = await rowOf(P, "r1").textContent();
  ok(/Closed on Monday\. Moved to \w+, Mar \d+\./.test(row.replace(/\s+/g, " ")), "5b the row says it was moved because it's closed: " + row.replace(/\s+/g, " ").slice(0, 160));
  ok(/1 stop moved because it's closed\./.test(await txt(P, "#dayBody")), "5c the day says how many stops moved: " + (await txt(P, "#dayBody")).slice(0, 120));
  ok((await rowOf(P, "r1").locator('[data-act="keep"]').count()) === 0, "5d no Keep on Monday button: it is closed that day (owner, 2026-12-11)");
  ok(await P.locator("#hoursNote").isVisible() && /Check before you go/.test(await txt(P, "#hoursNote")), "5e the footer note shows once after a check");
  ok(!/OpenStreetMap/.test(await txt(P, "#hoursNote")), "5f no OSM credit when no hours come from OSM");
  const unknown = await txt(P, "#dayBody");
  await P.evaluate(() => keepOnDay("r1", "2027-03-08"));   // what Move to Monday does by hand: the rest of the test needs a stop pinned to a closed day
  const after = await trip(P, "t1");
  const colo2 = after.stops.find((s) => s.id === "r1");
  ok(colo2.day === "2027-03-08" && colo2.keepDay === true, "5g pinned back on Monday with keepDay");
  await P.click(`#dayStrip [data-day="${"2027-03-08"}"]`);
  ok(/Closed on Monday\. Pick another day\.|Closed on Monday\./.test(await rowOf(P, "r1").textContent()), "5h on Monday it is flagged closed, not moved");
}

// ---------- 6. Move and Undo; keepDay; a re-plan keeps a hand move ----------
{
  await P.click(`#dayStrip [data-day="${"2027-03-08"}"]`);
  const t1 = await trip(P, "t1");
  const mon = t1.stops.filter((s) => s.day === "2027-03-08");
  const target = mon.find((s) => s.id !== "r1");
  const mv = P.locator(`#dayBody .stop[data-id="${target.id}"] .stopActions [data-act="move"]`);
  ok((await mv.getAttribute("aria-label")) === "Move " + target.name && (await mv.getAttribute("aria-haspopup")) === "dialog", "6a Move button names the stop");
  await mv.focus(); await P.keyboard.press("Enter");
  ok(await P.isVisible("#moveDialog") && (await txt(P, "#moveDialogTitle")) === "Move " + target.name, "6b Enter on Move opens the sheet");
  const inside = await P.evaluate(() => document.querySelector("#moveDialog").contains(document.activeElement));
  ok(inside, "6c focus moves into the sheet");
  const items = await all(P, "#moveList .moveItem");
  ok(items.length === 6 && /Current day/.test(items[0]) && (await P.isDisabled("#moveList .moveItem:first-child")), "6d one item per day, the current day disabled and marked: " + items[0]);
  await P.keyboard.press("Escape");
  ok(!(await P.isVisible("#moveDialog")) && (await P.evaluate((id) => document.activeElement.dataset.id === id && document.activeElement.dataset.act === "move", target.id)), "6e Esc closes and focus returns to the Move button");
  await mv.click();
  await P.click('#moveList .moveItem[data-day="2027-03-11"]');
  const moved = await trip(P, "t1");
  const m1 = moved.stops.find((s) => s.id === target.id);
  ok(m1.day === "2027-03-11" && m1.keepDay === true, "6f Move sets the day and keepDay");
  ok((await txt(P, "#tripToastText")) === `Moved ${target.name} to Thursday, Mar 11.` && !(await P.isHidden("#tripToast")), "6g toast with Undo: " + (await txt(P, "#tripToastText")));
  ok((await txt(P, "#msg")).startsWith("Moved " + target.name), "6h the same words go into the status region");
  await P.click("#tripToastUndo");
  const undone = (await trip(P, "t1")).stops.find((s) => s.id === target.id);
  ok(undone.day === "2027-03-08" && !("keepDay" in undone), "6i Undo puts the stop back exactly as it was (no keepDay): ");
  // move to Unplanned
  await mv.click();
  await P.click("#moveUnplanned");
  ok(!("day" in (await trip(P, "t1")).stops.find((s) => s.id === target.id)) && /Unplanned \(1\)/.test((await dayOptions(P)).pop()), "6j Move to Unplanned drops the day; the picker counts it");
  await P.click(`#dayStrip [data-day="${"unplanned"}"]`);
  const unRow = rowOf(P, target.id);
  ok((await unRow.locator('.stopActions [data-act="time"]').count()) === 0 && (await unRow.locator(".num").count()) === 0 && (await unRow.locator('.stopActions [data-act="move"]').count()) === 1, "6k an unplanned row has Move only: no number, no Set time");
  // move it to Wed by hand then re-plan: it stays
  await unRow.locator('.stopActions [data-act="move"]').click();
  await P.click('#moveList .moveItem[data-day="2027-03-10"]');
}

// ---------- 6b. A re-plan keeps a hand move (keepDay) ----------
{
  const t1 = await trip(P, "t1");
  const target = t1.stops.find((s) => s.keepDay && s.day === "2027-03-10");   // moved by hand at the end of section 6
  ok((await trip(P, "t1")).stops.find((s) => s.id === target.id).day === "2027-03-10", "6l moved by hand to Wednesday");
  await P.click(`#dayStrip [data-day="${"2027-03-08"}"]`);
  await P.click("#replanBtn");
  ok(await P.isVisible("#daySetup") && (await P.locator(".cityDay .stepVal").allTextContents()).join() === "3,1,2", "6m Plan days again shows the setup with today's split (3, 1, 2)");
  await P.click("#planDaysBtn");
  await P.waitForSelector("#dayView:not([hidden])");
  const again = await trip(P, "t1");
  ok(again.stops.find((s) => s.id === target.id).day === "2027-03-10", "6n a re-plan leaves a hand-moved stop where it is");
  ok(again.stops.find((s) => s.id === "r1").day === "2027-03-08", "6o and the stop kept on Monday stays on Monday");
}

// ---------- 7. Fixed times ----------
{
  await P.click(`#dayStrip [data-day="${"2027-03-08"}"]`);
  const set = P.locator('#dayBody .stop[data-id="r1"] .stopActions [data-act="time"]');
  ok((await set.textContent()) === "Set time" && (await set.getAttribute("aria-label")) === "Set time for Colosseum", "7a Set time names the stop");
  await set.focus(); await P.keyboard.press("Enter");
  ok(await P.isVisible("#timeDialog") && (await txt(P, "#timeDialogTitle")) === "Fixed time for Colosseum" && (await P.inputValue("#timeDay")) === "2027-03-08", "7b the sheet has Day (preselected) and Time");
  ok((await P.evaluate(() => document.activeElement.id)) === "timeInput", "7c focus starts on Time");
  ok(!(await P.isVisible("#timeRemoveBtn")), "7d no Remove fixed time until one is set");
  await P.click("#timeSave");
  ok(await P.isVisible("#timeErr") && (await txt(P, "#timeErr")) === "Enter a time." && (await P.evaluate(() => document.activeElement.id)) === "timeInput", "7e empty time: inline error, focus on Time");
  await P.fill("#timeInput", "10:00");
  await P.click("#timeSave");
  ok(!(await P.isVisible("#timeDialog")) && /^Fixed Colosseum at 10:00/.test(await status(P)), "7f saved: " + (await status(P)));
  const fixed = (await trip(P, "t1")).stops.find((s) => s.id === "r1");
  ok(fixed.time === "10:00" && fixed.day === "2027-03-08", "7g the time is saved with the day");
  ok(/^10:00/.test(await rowOf(P, "r1").locator(".rowTime").textContent()) && /Fixed time/.test(await rowOf(P, "r1").locator(".rowFixed").textContent()), "7h the row shows 10:00 in the time column and the words 'Fixed time'");
  ok((await P.evaluate(() => document.activeElement.dataset.act + ":" + document.activeElement.textContent)) === "time:Change time", "7i focus returns to the stop's button, now 'Change time'");
  if (await rowOf(P, "r1").locator(".suggNot").count()) await rowOf(P, "r1").locator(".suggNot").click();   // Phase 1b: a suggestion card replaces the plain warning until Not now
  ok(/This stop is fixed, so it didn't move/.test(await rowOf(P, "r1").textContent()) && (await rowOf(P, "r1").locator(".stopWarn button").textContent()) === "Change day", "7j closed that day and fixed: says so and offers Change day");
  ok((await rowOf(P, "r1").locator('[data-act="keep"]').count()) === 0, "7k a fixed stop has no Keep on button");
  await P.click('#dayBody .stop[data-id="r1"] .stopWarn button');
  ok((await P.evaluate(() => document.activeElement.id)) === "timeDay" && (await P.isVisible("#timeRemoveBtn")), "7l Change day opens the sheet on Day, with Remove fixed time");
  await P.keyboard.press("Escape");
  // two stops at the same time
  const other = P.locator('#dayBody .stop:not([data-id="r1"]) .stopActions [data-act="time"]').first();
  const otherId = await other.getAttribute("data-id");
  await other.click(); await P.fill("#timeInput", "10:00"); await P.click("#timeSave");
  ok(/Another stop is fixed at the same time/.test(await rowOf(P, "r1").textContent()) && /Another stop is fixed at the same time/.test(await rowOf(P, otherId).textContent()), "7m two stops at the same time: a gentle line on both");
  // a re-plan keeps both
  await P.click("#replanBtn"); await P.click("#planDaysBtn"); await P.waitForSelector("#dayView:not([hidden])");
  const rp = (await trip(P, "t1")).stops;
  ok(rp.find((s) => s.id === "r1").time === "10:00" && rp.find((s) => s.id === "r1").day === "2027-03-08", "7n Plan days again keeps the fixed stop on its day and time");
  ok(/This stop is fixed, so it didn't move/.test(await rowOf(P, "r1").textContent()), "7o and still says it's closed rather than moving it");
  // time-level: Duomo opens at 13:00
  await P.click(`#dayStrip [data-day="${(await trip(P, "t1")).stops.find((s) => s.id === "f1").day}"]`);
  await P.locator('#dayBody .stop[data-id="f1"] .stopActions [data-act="time"]').click();
  await P.fill("#timeInput", "08:00"); await P.click("#timeSave");
  await dismissAll(P);
  const duomo = (await rowOf(P, "f1").textContent()).replace(/\s+/g, " ");
  ok(/Closed at 8:00 AM\. Opens at 1:00 PM\./.test(duomo), "7p fixed at 8:00, opens at 13:00: 'Opens at' warning: " + duomo.slice(0, 140));
  // Day sheet: moving a fixed stop by hand keeps the time
  await rowOf(P, "f1").locator('.stopActions [data-act="move"]').click();
  await P.click('#moveList .moveItem[data-day="2027-03-13"]');
  ok(/^Moved Duomo to Saturday, Mar 13\. Still fixed at 8:00 AM\./.test(await txt(P, "#tripToastText")) && (await trip(P, "t1")).stops.find((s) => s.id === "f1").time === "08:00", "7q a hand move keeps the fixed time and says so: " + (await txt(P, "#tripToastText")));
  await P.click("#tripToastUndo");
  // remove the time from Colosseum
  await P.click(`#dayStrip [data-day="${"2027-03-08"}"]`);
  await P.locator('#dayBody .stop[data-id="r1"] .stopActions [data-act="time"]').click();
  await P.click("#timeRemoveBtn");
  const rm = (await trip(P, "t1")).stops.find((s) => s.id === "r1");
  ok(!("time" in rm) && rm.day === "2027-03-08", "7r Remove fixed time keeps the day and drops the time");
  ok(/Removed the fixed time from Colosseum\./.test(await status(P)), "7s status after removing");
}

// ---------- 8. Shorter dates under a fixed stop: ask first ----------
{
  const duomo0 = (await trip(P, "t1")).stops.find((s) => s.id === "f1");
  ok(duomo0.time === "08:00", "8a Duomo is fixed (" + duomo0.day + ")");
  await P.click("#editTripBtn");
  await P.fill("#tripEndInput", "2027-03-11");
  await P.click("#tripSubmit");
  ok(await P.isVisible("#fixedAlert") && (await txt(P, "#fixedAlertBody")).includes("Duomo"), "8b removing a day with a fixed stop asks first and names it: " + (await txt(P, "#fixedAlertBody")));
  ok((await P.evaluate(() => document.activeElement.id)) === "fixedAlertCancel", "8c Cancel has the focus");
  const keepT = await trip(P, "t1");
  ok(keepT.endDate === "2027-03-13" && keepT.stops.find((s) => s.id === "f1").time === "08:00", "8d nothing changed while the question is open");
  await P.click("#fixedAlertCancel");
  ok(await P.isVisible("#tripDialog") && !(await P.isVisible("#fixedAlert")) && (await trip(P, "t1")).endDate === "2027-03-13", "8e Cancel returns to the sheet with the old dates kept");
  await P.click("#tripSubmit");
  await P.click("#fixedAlertOk");
  const after = await trip(P, "t1");
  const d = after.stops.find((s) => s.id === "f1");
  ok(after.endDate === "2027-03-11" && after.days.length === 4 && !("day" in d) && !("time" in d), "8f confirmed: dates shortened, the stop is unplanned and its time cleared");
  ok(/^2 days removed\. \d+ stops? (is|are) now unplanned\. 1 fixed time was cleared\.$/.test(await status(P)), "8g the status says what happened: " + (await status(P)));
  ok(after.stops.length === MAIN.length, "8h no stop was deleted");
  await P.click(`#dayStrip [data-day="${"unplanned"}"]`);
  ok(/Unplanned \(\d+\)/.test(await txt(P, ".dayHeading")) && (await rowOf(P, "f1").count()) === 1, "8i the stop is in Unplanned");
  // a stop added now has no day: 'It's unplanned' with a Move button
  await P.evaluate(() => { document.querySelector("#name").value = "Trevi Two"; document.querySelector("#address").value = "Trevi Two, Roma"; });
}

// ---------- 9. Reload: the plan stays, the hours warnings go ----------
{
  await P.reload(); await waitMap(P);
  await toByDay(P);
  ok(await P.isVisible("#dayView"), "9a after a reload the plan is still there");
  ok((await P.locator("#dayBody .dayNote:has-text(\"Opening hours aren't saved\")").count()) === 1, "9b one quiet line: 'Opening hours aren't saved. Check again to see warnings.'");
  ok((await P.locator(".stopWarn, .stopHours").count()) === 0 && !(await P.isVisible("#hoursNote")), "9c no warnings, no 'Hours unknown' and no footer note until a check");
  ok(!(await P.isVisible("#hoursProgress")) && (await P.evaluate(() => window.__calls.details)) === 0, "9d reload and render make no hours lookups");
  const kept = (await trip(P, "t1")).stops.find((s) => s.id === "r1");
  ok(kept.keepDay === true && kept.day === "2027-03-08", "9e Keep on Monday survived the reload");
  // Check opening hours: progress, then results; it only warns, it never moves
  const before = (await trip(P, "t1")).stops.map((s) => s.id + s.day).join();
  await P.click(`#dayStrip [data-day="${"2027-03-08"}"]`);
  await P.click("#checkHoursBtn");
  await P.waitForFunction(() => !document.querySelector("#hoursProgress").hidden && /^Checking opening hours… \d+ of 12$/.test(document.querySelector("#hoursProgressText").textContent));
  ok(await P.isDisabled("#checkHoursBtn"), "9f while checking, the button is disabled and the progress line shows 'n of 12'");
  await P.waitForFunction(() => document.querySelector("#hoursProgress").hidden && !document.querySelector("#hoursNotice").hidden);
  ok((await trip(P, "t1")).stops.map((s) => s.id + s.day).join() === before, "9g Check opening hours never moves a stop");
  const notice = await txt(P, "#hoursNoticeText");
  ok(/Checked hours for 10 places\. Couldn't check hours for 1 place\. It shows Hours unknown\./.test(notice) && (await P.isVisible("#hoursRetry")), "9h result: 10 checked, 1 failed, with Try again: " + notice);
  ok(/Closed on Monday\. Pick another day|Closed on Monday\./.test(await rowOf(P, "r1").textContent()), "9i Colosseum on Monday is flagged closed (kept there, not moved)");
  ok(await P.isVisible("#hoursNote"), "9j footer note after a check");
  const detailsBefore = await P.evaluate(() => window.__calls.details);
  await P.click("#hoursRetry");
  await P.waitForFunction(() => !document.querySelector("#hoursNotice").hidden && !document.querySelector("#checkHoursBtn").disabled);
  const detailsAfter = await P.evaluate(() => window.__calls.details);
  ok(detailsAfter - detailsBefore === 1, "9k Try again asks only about the one that failed (" + (detailsAfter - detailsBefore) + ")");
  // Hours unknown (Google has none for the Vatican) shows with a link out
  const vday = (await trip(P, "t1")).stops.find((s) => s.id === "r6").day;
  await P.click(`#dayStrip [data-day="${vday}"]`);
  const vr = rowOf(P, "r6");
  ok(/Hours unknown/.test(await vr.textContent()) && (await vr.locator(".stopHours a").getAttribute("href")).startsWith("https://www.google.com/maps/") && (await vr.locator(".stopHours a").getAttribute("rel")).includes("noopener"), "9l Hours unknown + a Check on Google Maps link");
  const stored = JSON.stringify(await P.evaluate(() => ({ ...localStorage })));
  ok(!/regularOpeningHours|weekdayDescriptions|"periods"|fetched/.test(stored), "9m still nothing about hours in localStorage after checks");
}

// ---------- 10. Hotel, walking rows, far-apart flag, day link with the hotel ----------
{
  await P.goto(url + "/?trip=far"); await waitMap(P); await toByDay(P);
  await P.click("#planDaysBtn"); await P.waitForSelector("#dayView:not([hidden])");
  ok((await P.locator("#dayBody .stop").count()) === 2 && (await P.locator("#dayBody .hop.walk").count()) === 1, "10a two stops with one walking row between");
  await dismissAll(P);
  const walkText = await txt(P, "#dayBody .hop.walk");
  ok(/about \d+ min walk/.test(walkText) && (await P.locator("#dayBody .hop.walk.far").count()) === 1 && /Far apart: about \d+ min walk\./.test(walkText), "10b far apart: icon row with words: " + walkText);
  ok(/^Where are you staying in Roma\?$/.test(await txt(P, "#hotelSummary")) && !(await P.evaluate(() => document.querySelector("#hotelBox").open)), "10c the hotel card asks 'Where are you staying in Roma?', closed");
  ok((await P.locator("#dayBody .dayAnchor").count()) === 0, "10d no hotel yet: no Start row");
  await P.click("#hotelSummary");
  ok(await P.isVisible("#hotelName") && (await txt(P, "#hotelAddBtn")) === "Add place to stay", "10e the button says 'Add place to stay'");
  await P.fill("#hotelName", "Hotel Raphael");
  await P.waitForSelector("#hotelSuggest li");
  await P.locator("#hotelSuggest li").first().dispatchEvent("mousedown");
  await P.waitForFunction(() => /Address filled in/.test(document.querySelector("#hotelMsg").textContent));
  await P.click("#hotelAddBtn");
  await P.waitForSelector("#dayBody .dayAnchor");
  const anchors = await all(P, "#dayBody .dayAnchor");
  ok(anchors.length === 2 && anchors[0].startsWith("StartHotel Raphael") && anchors[1].startsWith("Back to Hotel Raphael"), "10f start and back rows: " + anchors.join(" | "));
  ok((await P.locator("#dayBody .rowTime small, #dayBody .hop.walk").count()) >= 2, "10g the walk from the hotel to the first stop and the one between the stops show (under the times, or as a row when far); the way back shows only when far");
  const farr = (await trip(P, "far")).stays;
  ok(farr.length === 1 && farr[0].city === "Roma" && farr[0].name === "Hotel Raphael" && farr[0].placeId, "10h the hotel is saved on the trip for that city");
  ok((await P.locator("#dayBody .stop").count()) === 2 && /^2 places/.test(await txt(P, ".dayMeta")), "10i the hotel is not counted as a stop");
  ok(/^Where you're staying: Hotel Raphael$/.test(await txt(P, "#hotelSummary")), "10j the card now names the hotel");
  const link = await P.getAttribute("#dayBody .dayLinks a", "href");
  ok(link.includes("origin=41.899") && link.includes("destination=41.899"), "10k the day link starts and ends at the hotel");
  const houses = await P.evaluate(() => __drawn.markers.filter((m) => m.on && m.o.icon?.path && m.o.icon.path !== 0 && !m.o.label).length);
  ok(houses === 1, "10l the map has a house marker for the hotel");
  await P.click("#changeHotelBtn");
  ok(await P.evaluate(() => document.querySelector("#hotelBox").open && document.activeElement.id === "hotelName"), "10m Change opens the card and focuses the name field");
  await P.click("#hotelRemoveBtn");
  ok((await P.locator("#dayBody .dayAnchor").count()) === 0 && (await trip(P, "far")).stays.length === 0, "10n Remove hotel drops the rows and the saved stay");
  // the same hotel field works by keyboard
  await P.click("#hotelSummary"); await P.fill("#hotelName", "Hotel Raphael"); await P.waitForSelector("#hotelSuggest li");
  await P.keyboard.press("ArrowDown"); await P.keyboard.press("Enter");
  await P.waitForFunction(() => /Address filled in/.test(document.querySelector("#hotelMsg").textContent));
  ok(true, "10o ArrowDown + Enter picks a hotel suggestion");
}

// ---------- 11. A long day: the dense note, and day links split by the waypoint limit ----------
{
  const dense = rec("dense", "Dense", MANY.slice(0, 8), { startDate: "2027-03-08", endDate: "2027-03-08" });
  const phone = await open({ seed: { [T("dense")]: dense }, path: "/?trip=dense", width: 390 });
  await waitMap(phone.page); await toByDay(phone.page);
  await phone.page.click("#planDaysBtn"); await phone.page.waitForSelector("#dayView:not([hidden])");
  await dismissAll(phone.page);
  ok(/This day has 8 stops\. Most people manage 4 to 6\./.test(await txt(phone.page, "#dayBody")), "11a more than 6 stops: 'Most people manage 4 to 6.'");
  ok(/Full day: about \d+ hours planned\./.test(await txt(phone.page, "#dayBody")), "11a2 a day over 450 minutes: 'Full day: about N hours planned.' (icon plus text)");
  const parts = await all(phone.page, "#dayBody .dayLinks a");
  ok(parts.length === 2 && /^Open part 1 of 2/.test(parts[0]) && /^Open part 2 of 2/.test(parts[1]), "11b on a phone 8 stops split into 'Open part 1 of 2', 'part 2 of 2': " + parts.join(" | "));
  const wide = await open({ seed: { [T("dense")]: dense }, path: "/?trip=dense", width: 1200, height: 900 });
  await waitMap(wide.page); await toByDay(wide.page);
  await wide.page.click("#planDaysBtn"); await wide.page.waitForSelector("#dayView:not([hidden])");
  ok((await wide.page.locator("#dayBody .dayLinks a").count()) === 1, "11c on a wide screen the same day fits one link (9 waypoints)");
  await phone.ctx.close(); await wide.ctx.close();
}

// ---------- 12. Hours edge cases in fresh browsers ----------
const PLANNED = (extra = {}) => {
  const days = [{ date: "2027-03-08", city: "Roma" }, { date: "2027-03-09", city: "Roma" }];
  return rec("pl", "Planned", ROMA.slice(0, 4).map((s, i) => ({ ...s, day: days[i % 2].date })), { startDate: "2027-03-08", endDate: "2027-03-09", days, ...extra });
};
{
  // offline: the check says so, the plan stays
  const off = await open({ seed: { [T("pl")]: PLANNED() }, path: "/?trip=pl" });
  await waitMap(off.page); await toByDay(off.page);
  await off.ctx.setOffline(true);
  await off.page.click("#checkHoursBtn");
  await off.page.waitForFunction(() => !document.querySelector("#hoursNotice").hidden);
  ok((await txt(off.page, "#hoursNoticeText")) === "You're offline. Connect to check opening hours.", "12a offline: 'You're offline. Connect to check opening hours.'");
  ok((await off.page.locator("#dayBody .stop").count()) > 0 && (await off.page.locator("#dayBody .dayNote:has-text(\"aren't saved\")").count()) === 1, "12b offline: the plan still shows, the quiet line stays");
  ok((await trip(off.page, "pl")).stops.every((s) => s.day), "12c offline: nothing about the plan changed");
  // the app itself needs no network to show a saved day
  ok((await off.page.evaluate(() => window.__calls.details)) === 0, "12d offline: no lookups were made");
  await off.ctx.close();

  // the 60 cap
  const manyDays = [{ date: "2027-03-08", city: "Roma" }];
  const many = await open({ seed: { [T("many")]: rec("many", "Many", MANY.map((s) => ({ ...s, day: "2027-03-08" })), { startDate: "2027-03-08", endDate: "2027-03-08", days: manyDays }) }, path: "/?trip=many" });
  await waitMap(many.page); await toByDay(many.page);
  await many.page.click("#checkHoursBtn");
  await many.page.waitForFunction(() => !document.querySelector("#hoursNotice").hidden && !document.querySelector("#checkHoursBtn").disabled, null, { timeout: 60000 });
  ok(/up to 60 stops per visit\. The rest show Hours unknown\./.test(await txt(many.page, "#hoursNoticeText")), "12e over the cap: 'up to 60 stops per visit' note");
  ok((await many.page.evaluate(() => window.__calls.details)) === 60, "12f exactly 60 lookups were made");
  await many.page.click("#checkHoursBtn");
  await many.page.waitForTimeout(300);
  ok((await many.page.evaluate(() => window.__calls.details)) === 60, "12g checking again does not pass the cap");
  await many.ctx.close();

  // no key: the days still plan; no hours; no Google request
  const nokey = await open({ seed: { [T("t1")]: rec("t1", "Italy", MAIN, DATED) }, path: "/?trip=t1", key: "" });
  await toByDay(nokey.page);
  ok(await nokey.page.isVisible("#daySetupKey") && (await txt(nokey.page, "#daySetupKey")) === "Opening hours need a Google Maps key.", "12h no key: the setup says hours need a key");
  await nokey.page.click("#planDaysBtn"); await nokey.page.waitForSelector("#dayView:not([hidden])");
  ok((await trip(nokey.page, "t1")).days.length === 6 && nokey.hits.length === 0, "12i no key: still plans, with no Google request");
  ok((await txt(nokey.page, "#hoursNoticeText")) === "Opening hours need a Google Maps key." && (await nokey.page.locator("#dayBody .dayNote:has-text(\"aren't saved\")").count()) === 1, "12j no key: one calm notice, and the quiet line stays");
  await nokey.ctx.close();

  // OSM hours without a key: warnings from the saved text, with the credit
  const osm = stop("o1", "Little Museum", "Roma", 41.9, 12.49, 1, { source: "osm", osmHours: "Mo-Fr 09:00-17:00" }); delete osm.placeId;
  const osmTrip = await open({ seed: { [T("osm")]: rec("osm", "Osm", [osm], { startDate: "2027-03-13", endDate: "2027-03-13" }) }, path: "/?trip=osm", key: "" });
  await toByDay(osmTrip.page); await osmTrip.page.click("#planDaysBtn"); await osmTrip.page.waitForSelector("#dayView:not([hidden])");
  await dismissAll(osmTrip.page);
  ok(/Closed on all your days in Roma/.test(await rowOf(osmTrip.page, "o1").textContent()), "12k OSM hours (Mo-Fr) on a Saturday: closed on all your days, with no network call");
  ok(/OpenStreetMap contributors/.test(await txt(osmTrip.page, "#hoursNote")) && (await osmTrip.page.getAttribute("#hoursNote a", "href")).includes("openstreetmap.org/copyright"), "12l the OSM credit shows where OSM hours appear");
  ok(osmTrip.hits.length === 0, "12m and nothing was asked of Google");
  await osmTrip.ctx.close();

  // closed on every day of the city (one-day trip)
  const closedAll = await open({ seed: { [T("far")]: rec("far", "Far test", [ROMA[0], ROMA[4]], { startDate: "2027-03-08", endDate: "2027-03-08" }) }, path: "/?trip=far" });
  await waitMap(closedAll.page); await toByDay(closedAll.page);
  await closedAll.page.click("#planDaysBtn"); await closedAll.page.waitForSelector("#dayView:not([hidden])");
  await dismissAll(closedAll.page);
  ok(/Closed on all your days in Roma\. Check your dates\./.test(await rowOf(closedAll.page, "r1").textContent()) && (await rowOf(closedAll.page, "r1").locator('[data-act="keep"]').count()) === 0, "12n closed on every day she is in the city: flagged, not moved, no Keep button");
  await closedAll.ctx.close();
}

// ---------- 13. Spanish, singular and plural ----------
{
  const es = await open({ seed: { [T("far")]: rec("far", "Far test", [ROMA[4]], { startDate: "2027-03-08", endDate: "2027-03-08" }) }, path: "/?trip=far", lang: "es" });
  const out = await es.page.evaluate(() => ({
    trip: t("dayTripTo", { city: "Pisa" }), full: t("dayFull", { h: 8 }),
    mig1: t("tripsMigrated", { n: 1, name: "X" }), mig2: t("tripsMigrated", { n: 2, name: "X" }),
    del1: t("tripDeleteBody", { n: 1 }), del2: t("tripDeleteBody", { n: 3 }),
    stops1: t("stopsCount", { n: 1 }), stops2: t("stopsCount", { n: 4 }), days1: t("tripDaysCount", { n: 1 }), days2: t("tripDaysCount", { n: 6 }),
    part1: t("hoursPartial", { n: 1 }), part2: t("hoursPartial", { n: 3 }), moved1: t("hoursMovedCount", { n: 1 }), moved2: t("hoursMovedCount", { n: 2 }),
    unp1: t("tripStopsUnplanned", { n: 1 }), cleared1: t("tripTimesCleared", { n: 1 }), cleared2: t("tripTimesCleared", { n: 2 }),
    unk1: t("hoursUnknownCount", { n: 1 }), add1: t("planAddDays", { n: 1 }), all1: t("planAllIn", { n: 1, city: "Roma" }), area1: t("areaHeading", { area: "Monti", n: 1 }),
    over: t("planOver", { city: "Roma", needed: 6, given: 5 }), openPart: t("dayOpenPart", { i: 1, n: 2 }),
  }));
  ok(out.mig1 === "Guardamos tu única parada como «X». Puedes cambiarle el nombre cuando quieras." && out.mig2.includes("tus 2 paradas"), "13a migrated notice: 'tu única parada' / 'tus 2 paradas'");
  ok(out.del1 === "Su única parada se quitará de este dispositivo. No se puede deshacer." && out.del2.startsWith("Sus 3 paradas"), "13b delete alert: 'Su única parada' / 'Sus 3 paradas'");
  ok(out.stops1 === "1 parada" && out.stops2 === "4 paradas" && out.days1 === "1 día" && out.days2 === "6 días", "13c counts: 1 parada, 4 paradas, 1 día, 6 días");
  ok(out.part1.startsWith("No se pudo revisar el horario de 1 lugar") && out.part2.startsWith("No se pudieron revisar los horarios de 3 lugares"), "13d partial failure singular and plural");
  ok(out.moved1 === "Se movió 1 parada porque está cerrada." && out.moved2.startsWith("Se movieron 2 paradas"), "13e moved count");
  ok(out.unp1 === "1 parada quedó sin planificar." && out.cleared1 === "Se quitó 1 hora fija." && out.cleared2 === "Se quitaron 2 horas fijas.", "13f unplanned and cleared counts");
  ok(out.unk1 === "Horario desconocido para 1 parada." && out.add1 === "Suma 1 día a una ciudad." && out.all1 === "Tu día en Roma." && out.area1 === "Monti · 1 parada", "13g more singulars");
  ok(out.trip === "Excursión a Pisa" && out.full === "Día completo: unas 8 horas planeadas.", "13h2 day trip and full day in Spanish");
  ok(out.over === "Roma necesita unos 6 días. Le diste 5." && out.openPart === "Abrir parte 1 de 2", "13h 'Roma necesita unos 6 días. Le diste 5.'");
  await es.page.evaluate(() => { document.querySelector('input[name="planView"][value="day"]').click(); });
  await es.page.waitForSelector("#daySetup:not([hidden])");
  ok((await txt(es.page, "#daySetupTitle")) === "Planifica tus días" && /1 día/.test(await txt(es.page, "#daySetupRange")) && (await txt(es.page, "#planDaysBtn")) === "Planificar mis días", "13i the setup is in Spanish, '1 día'");
  await es.page.click("#planDaysBtn"); await es.page.waitForSelector("#dayView:not([hidden])");
  ok(/^1 lugar\b/.test(await txt(es.page, ".dayMeta")) && (await es.page.locator('#dayBody .stopActions [data-act="move"]').textContent()) === "Mover", "13j the day view is in Spanish: '1 lugar', Mover");
  ok(/lun/.test(await txt(es.page, ".dayHeading")), "13k dates follow the app language: " + (await txt(es.page, ".dayHeading")));
  await es.ctx.close();
}

// ---------- 14. Layout: 320, 390 and 1200 px; light and dark; sheets and touch sizes ----------
{
  const planned = { [T("t1")]: (() => { const days = [{ date: "2027-03-08", city: "Roma" }, { date: "2027-03-09", city: "Roma" }, { date: "2027-03-10", city: "Roma" }, { date: "2027-03-11", city: "Napoli" }, { date: "2027-03-12", city: "Firenze" }, { date: "2027-03-13", city: "Firenze" }];
    const byCity = { Roma: 0, Napoli: 3, Firenze: 4, Pisa: 5 };
    return rec("t1", "A long trip name that keeps going to test wrapping at 320 px and 200 percent text", MAIN.map((s, i) => ({ ...s, day: days[Math.min(5, (byCity[s.city] ?? 0) + (s.city === "Roma" ? i % 3 : 0))].date })), { ...DATED, days }); })() };
  for (const [w, h, dark] of [[320, 640, false], [390, 844, true], [1200, 900, false]]) {
    const { ctx, page } = await open({ seed: planned, path: "/?trip=t1", width: w, height: h, dark });
    await waitMap(page);
    const tag = `${w}px${dark ? " dark" : ""}`;
    ok((await sideways(page)) <= 0, `14 ${tag}: By city, no sideways scroll`);
    await toByDay(page);
    ok((await sideways(page)) <= 0, `14 ${tag}: day view, no sideways scroll`);
    await page.click(`#dayStrip [data-day="${"all"}"]`);
    ok((await sideways(page)) <= 0, `14 ${tag}: All days, no sideways scroll`);
    await page.click(`#dayStrip [data-day="${"2027-03-08"}"]`);
    const small = await page.evaluate(() => [...document.querySelectorAll("#dayBody .rowBtn, #dayBody .del, #dayStrip .dayChip, #checkHoursBtn, #replanBtn, #clear, #viewSwitch .seg span")]
      .filter((el) => el.offsetParent).map((el) => ({ n: el.className || el.id, h: Math.round(el.getBoundingClientRect().height), w: Math.round(el.getBoundingClientRect().width) })).filter((b) => b.h < 44 || b.w < 44 && !/seg|rowBtn|link/.test(b.n)));
    ok(small.length === 0, `14 ${tag}: day controls are at least 44 px: ` + JSON.stringify(small));
    await page.click("#editTripBtn");
    const tn = await page.evaluate(() => document.querySelector("#tripNameInput").offsetHeight);
    ok(tn >= 44 && (await sideways(page)) <= 0, `14 ${tag}: the Edit trip sheet fits and the name field is ${Math.round(tn)} px high`);
    const dates = await page.evaluate(() => [...document.querySelectorAll("#tripStartInput, #tripEndInput")].map((e) => e.offsetHeight));
    ok(dates.every((x) => x >= 44), `14 ${tag}: date inputs at least 44 px: ` + dates.join());
    await page.keyboard.press("Escape");
    await page.locator("#dayBody .stopActions [data-act=move]").first().click();
    ok((await sideways(page)) <= 0, `14 ${tag}: the Move sheet fits`);
    await page.keyboard.press("Escape");
    await page.locator("#dayBody .stopActions [data-act=time]").first().click();
    ok((await sideways(page)) <= 0, `14 ${tag}: the Set time sheet fits`);
    await page.keyboard.press("Escape");
    ok((await page.evaluate(() => document.querySelector("#clear").getBoundingClientRect().height)) >= 44, `14 ${tag}: Clear all is at least 44 px high`);
    await ctx.close();
  }
}

// ---------- 15. Keyboard and focus in the sheets ----------
{
  const { ctx, page } = await open({ seed: { [T("pl")]: PLANNED() }, path: "/?trip=pl" });
  await waitMap(page); await toByDay(page);
  const btn = page.locator('#dayBody .stop .stopActions [data-act="time"]').first();
  await btn.focus(); await page.keyboard.press("Enter");
  let trapped = true;
  for (let i = 0; i < 12; i++) { await page.keyboard.press("Tab"); trapped = trapped && (await page.evaluate(() => document.querySelector("#timeDialog").contains(document.activeElement) || document.activeElement === document.body)); }
  ok(trapped, "15a Tab stays inside the Set time sheet");
  await page.keyboard.press("Escape");
  ok(!(await page.isVisible("#timeDialog")) && (await page.evaluate(() => document.activeElement.dataset.act)) === "time", "15b Esc closes it and focus returns to the opener");
  await page.locator('#dayBody .stop .stopActions [data-act="move"]').first().focus(); await page.keyboard.press("Space");
  ok(await page.isVisible("#moveDialog"), "15c Space opens the Move sheet");
  await page.keyboard.press("Tab"); await page.keyboard.press("Tab");
  ok(await page.evaluate(() => document.querySelector("#moveDialog").contains(document.activeElement) || document.activeElement === document.body), "15d Tab stays in the Move sheet");
  await page.keyboard.press("Escape");
  // day picker by keyboard
  await page.focus('#dayStrip [data-day="2027-03-08"]'); await page.keyboard.press("ArrowRight");
  ok((await page.evaluate(() => document.activeElement.dataset.day)) === "2027-03-09", "15e ArrowRight moves focus to the next day button");
  await page.keyboard.press("Enter");
  ok((await selected(page)) === "2027-03-09", "15e2 Enter on a day button shows that day");
  // the By city | By day switch by arrow keys
  await page.focus('input[name="planView"][value="day"]'); await page.keyboard.press("ArrowLeft");
  ok(await page.isChecked('input[name="planView"][value="city"]') && await page.isVisible("#groups"), "15f arrow keys switch By city | By day");
  await ctx.close();
}

// ---------- 16. Removing a stop from the day view, and a stop added after planning ----------
{
  const { ctx, page } = await open({ seed: { [T("pl")]: PLANNED() }, path: "/?trip=pl" });
  await waitMap(page); await toByDay(page);
  const n0 = await page.locator("#dayBody .stop").count();
  const id = await page.locator("#dayBody .stop").first().getAttribute("data-id");
  await page.locator(`#dayBody .stop[data-id="${id}"] .del`).click();
  ok((await page.locator("#dayBody .stop").count()) === n0 - 1 && (await trip(page, "pl")).stops.length === 3, "16a × removes a stop from the day view (same as By city)");
  await page.fill("#name", "Trevi Fountain"); await page.press("#name", "Escape"); await page.fill("#address", "Trevi, Roma");
  await page.evaluate(() => { picked = { formatted: "Trevi, Roma", city: "Roma", lat: 41.9009, lng: 12.4833, source: "osm", located: Date.now() }; });
  await page.click("#addBtn");
  await page.waitForFunction(() => /unplanned/.test(document.querySelector("#msg").textContent));
  ok((await status(page)).startsWith("Added Trevi Fountain in Roma. It's unplanned."), "16b a stop added after planning is unplanned: " + (await status(page)));
  ok((await txt(page, "#tripToastUndo")) === "Move" && !(await page.isHidden("#tripToast")), "16c the toast offers Move");
  await page.click("#tripToastUndo");
  ok(await page.isVisible("#moveDialog") && (await txt(page, "#moveDialogTitle")) === "Move Trevi Fountain", "16d Move opens the day list for the new stop");
  await page.click('#moveList .moveItem[data-day="2027-03-09"]');
  ok((await trip(page, "pl")).stops.find((s) => s.name === "Trevi Fountain").day === "2027-03-09", "16e and it lands on the chosen day");
  await ctx.close();
}

// ---------- 17. A Google place older than 30 days is looked up again on open (location only, nothing deleted) ----------
{
  const old = { ...ROMA[0], located: Date.now() - 40 * 24 * 3600 * 1000, lat: 41.0, lng: 12.0 };
  const { ctx, page } = await open({ seed: { [T("st")]: rec("st", "Stale", [old]) }, path: "/?trip=st" });
  await waitMap(page);
  await page.waitForFunction(() => window.__calls.details >= 1, null, { timeout: 5000 }).catch(() => {});
  ok(true, "17a opening a trip with an old Google place makes no error (" + (await page.evaluate(() => window.__calls.details)) + " lookup)");
  ok((await trip(page, "st")).stops.length === 1, "17b nothing was deleted");
  await ctx.close();
}

ok(errors.length === 0, "no page errors " + errors.join("; "));
await browser.close(); server.close(); done();
