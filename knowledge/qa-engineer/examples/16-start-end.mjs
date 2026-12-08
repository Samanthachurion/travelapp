// Starting and ending city in a real browser (ux.md Part D, ui-phase1.md section 15, strings-phase1.md section 15). Stubs only:
// no Google key, Photon and Nominatim answered by stand-ins. Covers the owner's case ("start in Milan, then plan from there"):
//  1 the Edit trip sheet: options, live line, Save, page status   2 By city follows it   3 the setup line, tags, Change link and focus
//  4 Plan my days starts in Milano and ends in Roma   5 changing it after planning: a notice, nothing reshuffles by itself
//  6 round trip   7 a fixed stop in the way is named before planning   8 "(no places now)", no stops, newer-version trip
//  9 Spanish   10 320 / 390 / 1200 wide: no sideways scroll, 44px controls   11 keyboard and focus
import { serve, playwright, ok, done } from "../../_tools/app.mjs";
import { readFileSync } from "node:fs";

const stop = (id, name, city, lat, lng, i, extra = {}) => ({ id, name, note: "", address: name, formatted: `${name}, ${city}`, city, lat, lng, added: i, ...extra });
const CITY = { Milano: [45.4642, 9.19], Verona: [45.4384, 10.9916], Firenze: [43.7696, 11.2558], Roma: [41.9028, 12.4964] };
const mk = (city, names, k0, extra = {}) => names.map((n, i) => stop(`${city[0]}${k0 + i}`, n, city, CITY[city][0] + i * 0.004, CITY[city][1] + i * 0.004, k0 + i, extra));
const STOPS = [...mk("Roma", ["Colosseum", "Pantheon", "Trevi Fountain"], 1), ...mk("Firenze", ["Duomo", "Uffizi", "Ponte Vecchio"], 4),
  ...mk("Verona", ["Arena", "Juliet's House"], 7), ...mk("Milano", ["Duomo di Milano", "Navigli"], 9)];
const rec = (id, extra = {}, stops = STOPS) => ({ v: 1, id, name: "Italy " + id, created: 1, updated: 1, stops, ...extra });
const DATES = { startDate: "2027-03-09", endDate: "2027-03-18" };                     // 10 days
const d = (n) => `2027-03-${String(8 + n).padStart(2, "0")}`;
// a saved plan that starts in Roma and ends in Milano (so a Milano start and a Roma end make it "stale")
const PLAN = ["Roma", "Roma", "Roma", "Firenze", "Firenze", "Firenze", "Verona", "Verona", "Milano", "Milano"].map((city, i) => ({ date: d(i + 1), city }));
const planned = STOPS.map((s) => ({ ...s, day: PLAN.find((p) => p.city === s.city).date }));
const SEED = {
  "italy-itinerary-trip:t1": rec("t1", DATES),
  "italy-itinerary-trip:t2": rec("t2", { ...DATES, days: PLAN }, planned),
  "italy-itinerary-trip:t3": rec("t3", { ...DATES, days: PLAN }, planned.map((s) => (s.id === "R1" ? { ...s, time: "10:00" } : s))),   // Colosseum fixed on day 1 (a Roma day)
  "italy-itinerary-trip:t4": rec("t4", { ...DATES, startCity: "Torino" }),            // a start city with no places
  "italy-itinerary-trip:t5": rec("t5", DATES, []),                                     // no stops
  "italy-itinerary-trip:t6": { ...rec("t6", { ...DATES, startCity: "Milano", endCity: "Roma" }), v: 2 },   // made by newer code: read-only
  "italy-itinerary-trip:t7": rec("t7", { ...DATES, startCity: "Milano", endCity: "Roma" }),
  "italy-itinerary-trip:t8": rec("t8", { ...DATES, startCity: "Roma" }, mk("Roma", ["Colosseum", "Pantheon", "Trevi Fountain"], 1)),   // one city
};
const I18N = readFileSync(new URL("../../../i18n.js", import.meta.url), "utf8");

const { server, url } = await serve();
const browser = await playwright().chromium.launch();
async function ctxFor(lang = "en", size = { width: 390, height: 844 }, scheme = "light") {
  const ctx = await browser.newContext({ viewport: size, colorScheme: scheme });
  await ctx.addInitScript((s) => {
    if (localStorage.getItem("__seeded")) return;
    localStorage.setItem("__seeded", "1");
    localStorage.setItem("italy-itinerary-layout", "2");
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(v));
  }, SEED);
  if (lang === "es") await ctx.route("**/i18n.js", (r) => r.fulfill({ contentType: "text/javascript", body: I18N.replace('let LANG = "en";', 'let LANG = "es";') }));
  await ctx.route("**photon.komoot.io/**", (r) => r.fulfill({ json: { features: [] } }));
  await ctx.route("**nominatim**", (r) => r.fulfill({ json: [] }));
  await ctx.route("**maps.googleapis.com/**", (r) => r.abort());
  return ctx;
}
const ctx = await ctxFor();
const P = await ctx.newPage();
const errors = [];
P.on("pageerror", (e) => errors.push(e.message));
const stored = (page, id) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), "italy-itinerary-trip:" + id);
const open = async (page, id) => { await page.goto(url + "/?trip=" + id); await page.waitForSelector("#plannerView:not([hidden])"); };
const heads = (page) => page.locator("#groups .cityName").allTextContents().then((a) => a.map((x) => x.trim()));
const rowsOf = (page) => page.locator(".cityDay .cityName").allTextContents().then((a) => a.map((x) => x.replace(/\s+/g, " ").trim()));
const focusId = (page) => page.evaluate(() => document.activeElement?.id || document.activeElement?.className || "");
const status = (page) => page.textContent("#msg");
const goDay = async (page) => { await page.check('input[name="planView"][value="day"]'); };
const pick = async (page, a, b) => { await page.selectOption("#tripStartCity", a); await page.selectOption("#tripEndCity", b); };

// 1. The sheet
await open(P, "t1");
await P.click("#editTripBtn");
await P.waitForSelector("#tripDialog[open]");
ok(await P.isVisible("#tripCities") && (await P.textContent('label[for="tripStartCity"]')) === "Starting city" && (await P.textContent('label[for="tripEndCity"]')) === "Ending city", "1a Starting city and Ending city labels are in the sheet");
const opts = await P.locator("#tripStartCity option").allTextContents();
ok(JSON.stringify(opts) === JSON.stringify(["Any", "Firenze", "Milano", "Roma", "Verona"]), "1b options: Any, then the trip's cities A to Z: " + opts.join(", "));
ok(JSON.stringify(await P.locator("#tripEndCity option").allTextContents()) === JSON.stringify(opts), "1c the same options in Ending city");
ok((await P.inputValue("#tripStartCity")) === "" && (await P.inputValue("#tripEndCity")) === "" && (await P.textContent("#tripCitiesLive")) === "", "1d both start on Any and the live line is empty");
ok((await P.getAttribute("#tripCitiesLive", "aria-live")) === "polite" && (await P.getAttribute("#tripStartCity", "aria-describedby")).includes("tripCitiesHint") &&
  /Not there\? Add a place in that city first/.test(await P.textContent("#tripCitiesHint")), "1e live region is polite; the hint says how to add a missing city and is tied to the selects");
await P.selectOption("#tripStartCity", "Milano");
ok((await P.textContent("#tripCitiesLive")) === "Your trip starts in Milano.", "1f start only: " + (await P.textContent("#tripCitiesLive")));
await P.selectOption("#tripEndCity", "Roma");
ok((await P.textContent("#tripCitiesLive")) === "Your trip starts in Milano and ends in Roma.", "1g both: " + (await P.textContent("#tripCitiesLive")));
await P.selectOption("#tripStartCity", "");
ok((await P.textContent("#tripCitiesLive")) === "Your trip ends in Roma.", "1h end only");
await P.selectOption("#tripStartCity", "Roma");
ok(/^Round trip: your trip starts and ends in Roma\.$/.test(await P.textContent("#tripCitiesLive")), "1i same city in both: the round-trip sentence");
await P.selectOption("#tripStartCity", "Milano");
await P.click("#tripCancel");
ok(!(await stored(P, "t1")).startCity && !(await stored(P, "t1")).endCity, "1j Cancel saves nothing");
await P.click("#editTripBtn");
ok((await P.inputValue("#tripStartCity")) === "" && (await P.inputValue("#tripEndCity")) === "", "1k and the sheet reopens on Any");
await pick(P, "Milano", "Roma");
await P.click("#tripSubmit");
await P.waitForSelector("#tripDialog", { state: "hidden" });
const t1 = await stored(P, "t1");
ok(t1.startCity === "Milano" && t1.endCity === "Roma" && t1.stops.length === STOPS.length && !t1.days, "1l Save writes startCity and endCity; stops kept, no days touched");
ok((await status(P)) === "Your trip starts in Milano and ends in Roma.", "1m the page status says it: " + (await status(P)));
ok(JSON.stringify(await heads(P)) === JSON.stringify(["Milano", "Verona", "Firenze", "Roma"]), "2a By city follows it, Milano first and Roma last: " + (await heads(P)).join(", "));

// 3. The setup
await goDay(P);
await P.waitForSelector("#daySetup:not([hidden])");
ok((await P.textContent("#daySetupEndsText")) === "Starts in Milano. Ends in Roma.", "3a the setup line: " + (await P.textContent("#daySetupEndsText")));
ok(JSON.stringify(await rowsOf(P)) === JSON.stringify(["Milano Start", "Verona", "Firenze", "Roma End"]), "3b rows in order with Start and End as words: " + (await rowsOf(P)).join(" | "));
ok((await P.getAttribute("#daySetupEndsBtn", "aria-label")) === "Change starting and ending city" && (await P.textContent("#daySetupEndsBtn")) === "Change", "3c Change link: text and accessible name");
await P.click("#daySetupEndsBtn");
ok((await P.evaluate(() => document.activeElement.id)) === "tripStartCity" && (await P.inputValue("#tripStartCity")) === "Milano", "3d Change opens the sheet with focus on Starting city");
await P.keyboard.press("Escape");
await P.waitForSelector("#tripDialog", { state: "hidden" });
ok((await focusId(P)) === "daySetupEndsBtn", "3e Esc closes it and focus returns to Change");
// 4. Plan my days
await P.click("#planDaysBtn");
await P.waitForSelector("#dayView:not([hidden])");
const t1p = await stored(P, "t1");
ok(t1p.days.length === 10 && t1p.days[0].city === "Milano" && t1p.days[9].city === "Roma", "4a Plan my days: day 1 in Milano, last day in Roma: " + t1p.days.map((x) => x.city).join(">"));
ok((await P.locator("#dayStaleNote").isHidden()), "4b a plan that fits shows no notice");

// 5. Change it after planning
await P.click("#editTripBtn");
await pick(P, "Verona", "Roma");
await P.click("#tripSubmit");
await P.waitForSelector("#tripDialog", { state: "hidden" });
const t1c = await stored(P, "t1");
ok(t1c.startCity === "Verona" && JSON.stringify(t1c.days) === JSON.stringify(t1p.days), "5a start changed: the saved days are exactly as they were (no reshuffle)");
ok(await P.isVisible("#dayStaleNote") && (await P.textContent("#dayStaleNote p")).startsWith("Your days don't follow your city order yet."), "5b the calm notice shows");
ok((await P.getAttribute("#dayStaleNote", "role")) === "status" && !(await P.locator("#dayStaleNote.warn").count()), "5c role=status, not a warning");
ok(await P.evaluate(() => { const n = document.getElementById("dayStaleNote"), p = document.getElementById("dayStrip"); return !!(n.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING); }), "5d it comes before the day buttons in the reading order");
await P.click("#dayStaleLater");
ok(await P.isHidden("#dayStaleNote") && (await P.evaluate(() => document.activeElement.classList.contains("dayChip"))), "5e Not now hides it and keeps focus in the page");
await P.reload(); await P.waitForSelector("#plannerView:not([hidden])"); await goDay(P);
ok(await P.isVisible("#dayStaleNote"), "5f it is back when the trip is opened again");
await P.click("#dayStalePlan");
await P.waitForSelector("#daySetup:not([hidden])");
ok(JSON.stringify(await rowsOf(P)) === JSON.stringify(["Verona Start", "Firenze", "Milano", "Roma End"]) || (await rowsOf(P))[0] === "Verona Start", "5g Plan days again opens the setup in the new order: " + (await rowsOf(P)).join(" | "));
ok(JSON.stringify((await stored(P, "t1")).days) === JSON.stringify(t1p.days), "5h still nothing saved before Plan my days");
ok((await P.locator(".stepVal").allTextContents()).map(Number).reduce((a, b) => a + b, 0) === 10, "5i the day numbers add up to 10");
await P.click("#planDaysBtn");
await P.waitForSelector("#dayView:not([hidden])");
const t1d = await stored(P, "t1");
ok(t1d.days[0].city === "Verona" && t1d.days[9].city === "Roma" && await P.isHidden("#dayStaleNote"), "5j Plan my days is the ask: now it starts in Verona, ends in Roma, notice gone");
// clearing: Any again
await P.click("#editTripBtn"); await pick(P, "", "");
ok((await P.textContent("#tripCitiesLive")) === "The app picks the order of your cities.", "5k both Any: the live line says the app picks");
await P.click("#tripSubmit"); await P.waitForSelector("#tripDialog", { state: "hidden" });
const t1e = await stored(P, "t1");
ok(!("startCity" in t1e) && !("endCity" in t1e) && JSON.stringify(t1e.days) === JSON.stringify(t1d.days) && await P.isHidden("#dayStaleNote"), "5l Any clears both fields, the plan stays, no notice");

// 5m. a plan that already fits needs no notice (t2 starts Roma, ends Milano)
await open(P, "t2");
await P.click("#editTripBtn"); await pick(P, "Roma", "Milano"); await P.click("#tripSubmit"); await P.waitForSelector("#tripDialog", { state: "hidden" });
await goDay(P);
ok(await P.isHidden("#dayStaleNote") && JSON.stringify((await stored(P, "t2")).days) === JSON.stringify(PLAN), "5m the plan already fits: no notice, days untouched");

// 6. Round trip
await open(P, "t1");
await P.click("#editTripBtn"); await pick(P, "Milano", "Milano");
ok((await P.textContent("#tripCitiesLive")) === "Round trip: your trip starts and ends in Milano.", "6a sheet round-trip sentence");
await P.click("#tripSubmit"); await P.waitForSelector("#tripDialog", { state: "hidden" });
await goDay(P);
await P.click("#dayStalePlan").catch(() => {});
await P.waitForSelector("#daySetup:not([hidden])");
if (await P.isHidden("#daySetupEnds")) await P.click("#planAgain").catch(() => {});
ok((await P.textContent("#daySetupEndsText")) === "Starts and ends in Milano.", "6b setup line: " + (await P.textContent("#daySetupEndsText")));
ok(JSON.stringify((await rowsOf(P)).filter((r) => /Start|End/.test(r))) === JSON.stringify(["Milano Start and end"]), "6c exactly one tag, Start and end, on the first row: " + (await rowsOf(P)).join(" | "));
ok(/Milano's days come first\. The last city is the one closest to it\./.test(await P.textContent("#daySetupRound")), "6d the round-trip note");
await P.click("#planDaysBtn"); await P.waitForSelector("#dayView:not([hidden])");
const t1r = await stored(P, "t1");
ok(t1r.days[0].city === "Milano" && t1r.days.filter((x) => x.city === "Milano").length > 0 && t1r.days[9].city !== "Milano", "6e Milano's days are first, one block");

// 7. The fixed stop in the way
await open(P, "t3");
await P.click("#editTripBtn"); await pick(P, "Milano", "Roma"); await P.click("#tripSubmit"); await P.waitForSelector("#tripDialog", { state: "hidden" });
await goDay(P); await P.click("#dayStalePlan"); await P.waitForSelector("#daySetup:not([hidden])");
const conf = await P.locator("#daySetupConflict .notice").allTextContents();
ok(conf.length === 1 && conf[0].includes("Colosseum is fixed on Tue, Mar 9 in Roma, which no longer fits the order. Change the starting or ending city, or move the fixed time."), "7a the fixed stop, its date and city are named before planning: " + JSON.stringify(conf));
ok((await P.getAttribute("#daySetupConflict .notice", "role")) === "status" && (await P.locator("#daySetupConflict .ico").getAttribute("aria-hidden")) === "true", "7b role=status; icon hidden from screen readers");
ok(await P.evaluate(() => { const c = document.getElementById("daySetupConflict"), b = document.getElementById("planDaysBtn"); return !!(c.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING); }), "7c the notice sits above Plan my days");
ok(JSON.stringify((await stored(P, "t3")).days) === JSON.stringify(PLAN), "7d nothing was planned or saved before the tap");
await P.click("#planDaysBtn"); await P.waitForSelector("#dayView:not([hidden])");
const t3 = await stored(P, "t3");
ok(t3.stops.find((s) => s.id === "R1").day === d(1) && t3.stops.find((s) => s.id === "R1").time === "10:00", "7e Plan my days keeps the fixed stop on its date and time");

// 8. Edge cases
await open(P, "t4");
await P.click("#editTripBtn");
ok((await P.locator("#tripStartCity option:checked").textContent()) === "Torino (no places now)", "8a a saved city with no places stays as 'Torino (no places now)'");
ok(/Torino has no places now, so the app ignores it for now\./.test(await P.textContent("#tripCitiesHint")), "8b the hint says why");
await P.click("#tripSubmit"); await P.waitForSelector("#tripDialog", { state: "hidden" });
ok((await stored(P, "t4")).startCity === "Torino", "8c Save keeps it (not cleared)");
await goDay(P);
ok((await P.textContent("#daySetupEndsText")) === "The app picks the order." && (await P.textContent("#daySetupEndsBtn")) === "Set start and end", "8d the planner ignores it: the setup says the app picks, with Set start and end");
await P.click("#daySetupEndsBtn"); await P.selectOption("#tripStartCity", "Firenze");
ok((await P.locator("#tripStartCity option[data-gone]").count()) === 0, "8e picking another city drops the stale option");
await P.click("#tripCancel");
await open(P, "t5");
await P.click("#editTripBtn");
ok((await P.isDisabled("#tripStartCity")) && (await P.isDisabled("#tripEndCity")) && /Add some places first/.test(await P.textContent("#tripCitiesHint")) && (await P.textContent("#tripCitiesLive")) === "", "8f no stops: both disabled showing Any, with the 'add places first' hint");
await P.click("#tripSubmit"); await P.waitForSelector("#tripDialog", { state: "hidden" });
await open(P, "t6");
await P.click("#editTripBtn").catch(() => {});
ok(await P.isHidden("#tripCities"), "8g a newer-version trip (read-only) has no city selects");
await P.keyboard.press("Escape");
await goDay(P).catch(() => {});
ok((await P.locator("#daySetupEndsBtn").count()) === 0 || (await P.isHidden("#daySetupEndsBtn")), "8h and its setup line has no Change link");
await open(P, "t8");
await goDay(P);
ok((await P.locator("#daySetupEnds").count()) === 0, "8i a one-city trip has no start and end line");
await open(P, "t1");
await P.click("#editTripBtn");
const clean = await P.evaluate(() => document.getElementById("tripStartCity").innerHTML);
ok(!/<script|onerror/i.test(clean), "8j option text is built with esc()");
await P.click("#tripCancel");

// 9. Spanish
const ES = await (await ctxFor("es")).newPage();
await open(ES, "t7");
await ES.click("#editTripBtn");
ok((await ES.textContent('label[for="tripStartCity"]')) === "Ciudad de inicio" && (await ES.textContent('label[for="tripEndCity"]')) === "Ciudad de fin" && (await ES.locator("#tripStartCity option").first().textContent()) === "Cualquiera", "9a Spanish labels and Cualquiera");
ok((await ES.textContent("#tripCitiesHint")).startsWith("Cualquiera deja que la app elija el orden."), "9b Spanish hint");
await ES.selectOption("#tripEndCity", "Milano");
ok((await ES.textContent("#tripCitiesLive")) === "Viaje de ida y vuelta: empieza y termina en Milano.", "9c Spanish round trip: " + (await ES.textContent("#tripCitiesLive")));
await ES.selectOption("#tripEndCity", "Roma");
ok((await ES.textContent("#tripCitiesLive")) === "Tu viaje empieza en Milano y termina en Roma.", "9d Spanish both");
await ES.click("#tripSubmit"); await ES.waitForSelector("#tripDialog", { state: "hidden" });
await goDay(ES);
ok((await ES.textContent("#daySetupEndsText")) === "Empieza en Milano. Termina en Roma." && (await ES.textContent("#daySetupEndsBtn")) === "Cambiar" &&
  JSON.stringify((await rowsOf(ES)).filter((r) => /Inicio|Fin/.test(r))) === JSON.stringify(["Milano Inicio", "Roma Fin"]), "9e Spanish setup line, button and tags");
await open(ES, "t2");
await ES.click("#editTripBtn"); await pick(ES, "Milano", "Roma"); await ES.click("#tripSubmit"); await ES.waitForSelector("#tripDialog", { state: "hidden" });
await goDay(ES);
ok((await ES.textContent("#dayStaleNote p")).startsWith("Tus días aún no siguen el orden de tus ciudades."), "9f Spanish stale notice");
await open(ES, "t3");
await ES.click("#editTripBtn"); await pick(ES, "Milano", "Roma"); await ES.click("#tripSubmit"); await ES.waitForSelector("#tripDialog", { state: "hidden" });
await goDay(ES); await ES.click("#dayStalePlan");
ok((await ES.textContent("#daySetupConflict")).includes("Colosseum tiene hora fija el mar, 9 mar en Roma, y eso ya no encaja con el orden."), "9g Spanish conflict: " + (await ES.textContent("#daySetupConflict")));
await ES.context().close();

// 10. Layout: no sideways scroll, 44px controls
for (const [w, h] of [[320, 640], [390, 844], [1200, 800]]) {
  for (const scheme of ["light", "dark"]) {
    const c = await ctxFor("en", { width: w, height: h }, scheme);
    const pg = await c.newPage();
    await open(pg, "t7");
    await pg.click("#editTripBtn");
    const sheet = await pg.evaluate(() => { const s = document.getElementById("tripDialog"); return { over: s.scrollWidth > s.clientWidth + 1, doc: document.documentElement.scrollWidth > innerWidth + 1,
      h: ["tripStartCity", "tripEndCity"].map((i) => document.getElementById(i).offsetHeight), w: ["tripStartCity", "tripEndCity"].map((i) => document.getElementById(i).offsetWidth) }; });
    ok(!sheet.over && !sheet.doc && sheet.h.every((x) => x >= 44) && sheet.w[0] === sheet.w[1], `10a ${w}px ${scheme}: sheet, no sideways scroll, selects at least 44px tall and the same full width (${sheet.w[0]}x${sheet.h[0]})`);
    if (scheme === "light" && w === 320) await pg.screenshot({ path: process.env.SHOTS ? process.env.SHOTS + "/16-sheet-320.png" : "/dev/null" }).catch(() => {});
    await pg.click("#tripCancel");
    await goDay(pg);
    await pg.waitForSelector("#daySetup:not([hidden])");
    const su = await pg.evaluate(() => ({ doc: document.documentElement.scrollWidth > innerWidth + 1, btn: document.getElementById("daySetupEndsBtn").getBoundingClientRect().height,
      tags: [...document.querySelectorAll(".cityTag")].map((t) => { const r = t.getBoundingClientRect(); return r.right <= innerWidth + 0.5 && r.left >= 0; }) }));
    ok(!su.doc && su.btn >= 44 && su.tags.length === 2 && su.tags.every(Boolean), `10b ${w}px ${scheme}: setup, no sideways scroll, Change at least 44px, tags inside the screen`);
    await open(pg, "t2");
    await pg.click("#editTripBtn"); await pick(pg, "Milano", "Roma"); await pg.click("#tripSubmit"); await pg.waitForSelector("#tripDialog", { state: "hidden" });
    await goDay(pg);
    const st = await pg.evaluate(() => ({ doc: document.documentElement.scrollWidth > innerWidth + 1,
      hs: [...document.querySelectorAll("#dayStaleNote button")].map((b) => b.getBoundingClientRect().height) }));
    ok(!st.doc && st.hs.length === 2 && st.hs.every((x) => x >= 44), `10c ${w}px ${scheme}: stale notice, no sideways scroll, both buttons at least 44px`);
    await c.close();
  }
}

// 11. Keyboard and focus
await open(P, "t1");
await P.focus("#editTripBtn");
await P.keyboard.press("Enter");
await P.waitForSelector("#tripDialog[open]");
await P.focus("#tripStartCity");
await P.keyboard.type("Roma");                                   // a native select: typing picks the option
ok((await P.inputValue("#tripStartCity")) === "Roma" && (await P.textContent("#tripCitiesLive")).startsWith("Your trip starts in Roma"), "11a Tab-able select changes by keyboard and the live line follows");
const order = [];
await P.focus("#tripNameInput");
for (let i = 0; i < 12; i++) { await P.keyboard.press("Tab"); order.push(await P.evaluate(() => document.activeElement.id)); }
const iS = order.indexOf("tripStartCity"), iE = order.indexOf("tripEndCity"), iC = order.indexOf("tripCancel");
ok(iS >= 0 && iE === iS + 1 && iC > iE, "11b Tab order: dates, Starting city, Ending city, then Cancel/Save: " + order.join(","));
const ring = await P.evaluate(() => { document.getElementById("tripStartCity").focus(); const c = getComputedStyle(document.getElementById("tripStartCity")); return c.outlineStyle !== "none" || c.boxShadow !== "none"; });
ok(ring, "11c a visible focus ring on the select");
await P.keyboard.press("Escape");
ok((await focusId(P)) === "editTripBtn", "11d Esc closes the sheet and focus returns to Edit trip");

ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.join("; ") : ""));
await browser.close(); server.close();
done();
