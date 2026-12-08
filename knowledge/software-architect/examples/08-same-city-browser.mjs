// One city, one name, in a real browser (docs/decisions.md 2026-12-07): a trip saved with "Roma" and "Rome" stops shows one
// Roma group in By city and one row in the setup, plans, and is saved with one name (stops, days and the hotel in one
// write). A new "Rome" stop from the free search joins Roma. A read-only trip is grouped but never written. A start city
// puts its group first in By city. No Google key; Photon and Nominatim are stubbed.
import { serve, playwright, ok, done } from "../../_tools/app.mjs";

const stop = (id, name, city, lat, lng, i, extra = {}) => ({ id, name, note: "", address: name, formatted: `${name}, ${city}`, city, lat, lng, added: i, ...extra });
const STOPS = [
  stop("r1", "Colosseum", "Roma", 41.8902, 12.4922, 1), stop("r2", "Pantheon", "Roma", 41.8986, 12.4769, 2),
  stop("r3", "Trevi Fountain", "Rome", 41.9009, 12.4833, 3), stop("r4", "Piazza Navona", "Roma", 41.8992, 12.4731, 4),
  stop("r5", "Spanish Steps", "Rome", 41.906, 12.4828, 5), stop("f1", "Duomo", "Firenze", 43.7731, 11.256, 6),
  stop("f2", "Uffizi", "Florence", 43.7677, 11.2553, 7),
];
const rec = (id, extra = {}) => ({ v: 1, id, name: "Italy " + id, created: 1, updated: 1, stops: STOPS, ...extra });
const DATES = { startDate: "2027-03-08", endDate: "2027-03-11" };
const SEED = {
  "italy-itinerary-trip:t1": rec("t1", DATES),
  "italy-itinerary-trip:t2": rec("t2", { ...DATES, days: [{ date: "2027-03-08", city: "Rome" }, { date: "2027-03-09", city: "Roma" },
    { date: "2027-03-10", city: "Florence" }, { date: "2027-03-11", city: "Firenze" }],
    stays: [{ city: "Rome", name: "Hotel Termini", formatted: "Via Marsala, Rome", lat: 41.901, lng: 12.5016, source: "osm", located: 1 }] }),
  "italy-itinerary-trip:ro": { ...rec("ro"), v: 2 },                     // made by newer code: read-only
  "italy-itinerary-trip:se": rec("se", { startCity: "Florence" }),
};
const PHOTON = { features: [{ geometry: { coordinates: [12.4663, 41.8893] }, properties: { name: "Trastevere", city: "Rome", countrycode: "it", country: "Italy", type: "district" } }] };

const { server, url } = await serve();
const browser = await playwright().chromium.launch();
const ctx = await browser.newContext();
await ctx.addInitScript((s) => {
  if (localStorage.getItem("__seeded")) return;
  localStorage.setItem("__seeded", "1");
  localStorage.setItem("italy-itinerary-layout", "2");
  for (const [k, v] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(v));
}, SEED);
await ctx.route("**photon.komoot.io/**", (r) => r.fulfill({ json: PHOTON }));
await ctx.route("**nominatim**", (r) => r.fulfill({ json: [] }));
await ctx.route("**maps.googleapis.com/**", (r) => r.abort());
const P = await ctx.newPage();
const errors = [];
P.on("pageerror", (e) => errors.push(e.message));
const stored = (id) => P.evaluate((k) => JSON.parse(localStorage.getItem(k)), "italy-itinerary-trip:" + id);
const heads = () => P.locator("#groups .cityName").allTextContents().then((a) => a.map((x) => x.trim()));
const open = async (id) => { await P.goto(url + "/?trip=" + id); await P.waitForSelector("#plannerView:not([hidden])"); };

// 1. By city: one Roma group, one Firenze group; the saved trip converges
await open("t1");
ok(JSON.stringify(await heads()) === JSON.stringify(["Roma", "Firenze"]), "1a By city shows one Roma group and one Firenze group: " + (await heads()).join(", "));
ok(/7 (stops in 2 cities|places)/.test(await P.textContent("#summary")), "1b summary counts the 7 places: " + (await P.textContent("#summary")));
const t1 = await stored("t1");
ok(t1.v === 1 && t1.stops.length === 7 && t1.stops.filter((s) => s.city === "Roma").length === 5 && t1.stops.filter((s) => s.city === "Firenze").length === 2 &&
  t1.stops.find((s) => s.id === "r3").cityWas === "Rome" && t1.stops.find((s) => s.id === "f2").cityWas === "Florence", "1c saved with one name per city, cityWas kept, v: 1, no stop lost");

// 2. The setup shows one Roma row; planning works
await P.check('input[name="planView"][value="day"]');
await P.waitForSelector("#daySetup:not([hidden])");
const rows = (await P.locator(".cityDay .cityName").allTextContents()).map((x) => x.trim());
ok(JSON.stringify(rows) === JSON.stringify(["Roma", "Firenze"]), "2a the setup has one row per city: " + rows.join(", "));
await P.click("#planDaysBtn");
await P.waitForSelector("#dayView:not([hidden])");
const t1p = await stored("t1");
ok(t1p.days.length === 4 && t1p.days.every((d) => ["Roma", "Firenze"].includes(d.city)) && t1p.stops.every((s) => s.day), "2b Plan my days: 4 days, each Roma or Firenze, every stop on a day");

// 3. An existing plan and hotel with both names: renamed in place, nothing lost
await open("t2");
const t2 = await stored("t2");
ok(JSON.stringify(t2.days.map((d) => d.city)) === JSON.stringify(["Roma", "Roma", "Firenze", "Firenze"]) && t2.days.map((d) => d.date).join() === "2027-03-08,2027-03-09,2027-03-10,2027-03-11",
  "3a the plan's days keep their dates and take one name each (Roma, Firenze)");
ok(t2.stays.length === 1 && t2.stays[0].city === "Roma" && t2.stays[0].name === "Hotel Termini", "3b the hotel follows (Roma)");
await P.check('input[name="planView"][value="day"]');
await P.waitForSelector("#dayView:not([hidden])");
ok(await P.locator("#dayBody .dayHeading").count() >= 1 && !(await P.isVisible("#daySetup")), "3c By day shows the existing plan (no setup)");

// 4. A new "Rome" place from the free search joins Roma
await open("t1");
await P.fill("#name", "Trastevere");
await P.waitForSelector("#suggest li");
await P.click("#suggest li");
await P.waitForFunction(() => document.getElementById("address").value.includes("Trastevere"));
await P.click("#addBtn");
await P.waitForFunction(() => /Roma/.test(document.getElementById("msg").textContent) || /not/.test(document.getElementById("msg").textContent));
const added = (await stored("t1")).stops.find((s) => s.name === "Trastevere");
ok(added && added.city === "Roma" && added.cityWas === "Rome", "4a the new stop (Photon said Rome) is saved as Roma");
ok(/Roma/.test(await P.textContent("#msg")) && !/Rome\b/.test(await P.textContent("#msg")), "4b the message names Roma: " + (await P.textContent("#msg")));
await P.check('input[name="planView"][value="city"]');
ok(JSON.stringify(await heads()) === JSON.stringify(["Roma", "Firenze"]), "4c still one Roma group");

// 5. Read-only trip: grouped as one on screen, never written
const before = await P.evaluate(() => localStorage.getItem("italy-itinerary-trip:ro"));
await open("ro");
ok(JSON.stringify(await heads()) === JSON.stringify(["Roma", "Firenze"]), "5a a read-only trip still shows one Roma group");
ok((await P.evaluate(() => localStorage.getItem("italy-itinerary-trip:ro"))) === before, "5b and its saved text is untouched");

// 6. A start city (saved as Florence, another name for the trip's Firenze) puts that group first in By city
await open("se");
ok(JSON.stringify(await heads()) === JSON.stringify(["Firenze", "Roma"]), "6a startCity Florence: Firenze first in By city: " + (await heads()).join(", "));
ok((await stored("se")).startCity === "Firenze", "6b the start city takes the trip's name for it (Firenze)");

// 7. The trips list counts cities the same way
await P.goto(url + "/");
await P.waitForSelector("#tripsView:not([hidden])");
const counts = await P.locator(".tripCounts").allTextContents();
ok(counts.length === 4 && counts.every((c) => /2 cities/.test(c)), "7a every trip card says 2 cities: " + counts.join(" | "));
ok(errors.length === 0, "7b no page errors" + (errors.length ? ": " + errors.join("; ") : ""));

await browser.close();
server.close();
done();
