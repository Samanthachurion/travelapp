// First-use tips (docs/decisions.md 2026-12-11 "First-use tips"; app.js "Tips", store.js Store.loadTipsSeen / saveTipSeen / resetTips,
// style.css ".tip"). Real Chromium; the test server serves a blank config.js, so no key and no network.
// Run: node knowledge/ux-designer-apple-hig/examples/04-first-use-tips.mjs     (SHOTS=/some/folder also saves 390 px screenshots)
//  1 first visit: a tip on My trips (no trips yet) and in each trip view (By city, By day, Budget, To do), in English
//  2 "Got it" hides that tip, is saved on this device only, survives a reload; the other views still show theirs; focus lands somewhere sensible
//  3 "Show tips again" (footer) brings every tip back and says so; the saved list is cleared
//  4 Spanish (phone language es-MX): titles, body and buttons in Spanish
//  5 320 px: no sideways scroll in any view, English and Spanish; the card fits; buttons and the link are 44 px high
//  6 with trips, My trips shows the "Your trips" tip above the list (owner, 2026-12-11); Got it focuses New trip; no tip on a trip opened read-only is not tested here (no such trip in this test)
//  6b delete the last trip (empty trip: no alert) and Undo: the My trips tip follows the list, English and Spanish (renderList ends with renderTips)
//  7 no page errors; every tip's "How it works" link points to how-it-works.html
import { serve, playwright, ok, done } from "../../_tools/app.mjs";
import { mkdirSync } from "node:fs";

const SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const { server, url } = await serve();
const browser = await playwright().chromium.launch();
const errors = [];
const KEY = "italy-itinerary-tips";
const stop = (id, name, city, lat, lng, i) => ({ id, name, note: "", address: name, formatted: `${name}, ${city}`, city, lat, lng, added: i, country: "IT" });
const TRIP = { v: 1, id: "t1", name: "Italia", created: 1, updated: 1, startDate: "2027-03-08", endDate: "2027-03-10",
  stops: [stop("a", "Colosseo", "Roma", 41.8902, 12.4922, 1), stop("b", "Trevi", "Roma", 41.9009, 12.4833, 2), stop("c", "Duomo", "Firenze", 43.7731, 11.256, 3)] };
const EN = { trips: "Start a trip", city: "Add places, we sort them", day: "Plan your days", budget: "Your trip's cost", todo: "Before you go" };
const ES = { trips: "Empieza un viaje", city: "Añade lugares, nosotros los ordenamos", day: "Planifica tus días", budget: "Lo que cuesta tu viaje", todo: "Antes de salir" };
const VIEWS = ["city", "day", "budget", "todo"];

async function open({ locale = "en-US", seed = {}, path = "/", width = 390, height = 844, colorScheme = "light" } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, locale, colorScheme });
  await ctx.addInitScript((s) => {
    if (localStorage.getItem("__seeded")) return;
    localStorage.setItem("__seeded", "1");
    for (const [a, b] of Object.entries(s)) localStorage.setItem(a, typeof b === "string" ? b : JSON.stringify(b));
  }, seed);
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.fulfill({ json: [] }));   // nothing leaves the machine
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url + path);
  await page.waitForLoadState("load");
  return { ctx, page };
}
const withTrip = { "italy-itinerary-trip:t1": TRIP, "italy-itinerary-layout": "2" };
const openTrip = (o = {}) => open({ ...o, seed: { ...withTrip, ...(o.seed || {}) }, path: "/?trip=t1" });
const goView = async (page, v) => { await page.locator(`.seg:has(input[value="${v}"])`).click(); await page.waitForFunction((x) => document.querySelector(`input[name=planView][value=${x}]`).checked, v); };
const tipTitle = (page, sel) => page.locator(`${sel}:not([hidden]) .tipTitle`).first().innerText().catch(() => null);
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const saved = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "[]"), KEY);
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: false }); };

// ---------- 1. first visit ----------
{
  const { ctx, page } = await open();
  ok((await tipTitle(page, "#tipTrips")) === EN.trips, "1 My trips with no trips: the tip is there (" + (await tipTitle(page, "#tipTrips")) + ")");
  const body = await page.locator("#tipTrips .tipBody").innerText();
  ok(/Create your first trip/.test(body) && !/[<>]/.test(body), "1 My trips tip says how to start");
  const order = await page.evaluate(() => [...document.querySelectorAll("#tripsView > *")].filter((e) => !e.hidden).map((e) => e.id));
  ok(order.at(-1) === "tipTrips" && order.includes("tripsEmpty"), "1 the tip sits below the Create your first trip card, so the main action stays first (" + order + ")");
  await shot(page, "01-trips-empty-light");
  await ctx.close();
}
{
  const { ctx, page } = await openTrip();
  for (const v of VIEWS) {
    if (v !== "city") await goView(page, v);
    ok((await tipTitle(page, "#tipTrip")) === EN[v], `1 ${v}: the tip is there (${await tipTitle(page, "#tipTrip")})`);
    const n = await page.locator("#tipTrip .tipBody").innerText();
    ok(n.length > 40 && n.split(/[.:]\s/).length <= 5, `1 ${v}: the text is short (${n.length} characters)`);
    await shot(page, `02-trip-${v}-light`);
  }
  const body = await page.locator("#tipTrip .tipBody").innerText();
  ok(/starter list/.test(body), "1 To do tip talks about the starter list");
  await goView(page, "budget");
  ok(/Green is your price, gray is our estimate/.test(await page.locator("#tipTrip .tipBody").innerText()), "1 Budget tip explains green and gray");
  await ctx.close();
}

// ---------- 2. Got it ----------
{
  const { ctx, page } = await open();
  const btn = page.locator("#tipTrips [data-tip-ok]");
  ok((await btn.innerText()) === "Got it" && (await btn.evaluate((b) => b.tagName)) === "BUTTON", "2 Got it is a real button");
  await btn.focus(); await page.keyboard.press("Enter");
  ok(await page.locator("#tipTrips").isHidden(), "2 Enter on Got it hides the My trips tip");
  ok((await page.evaluate(() => document.activeElement.id)) === "createFirstBtn", "2 focus moves to Create your first trip");
  ok((await page.locator("#pageStatus").innerText()).includes("Show tips again"), "2 a status line says where tips come back");
  ok(JSON.stringify(await saved(page)) === '["trips"]', "2 saved on this device: " + JSON.stringify(await saved(page)));
  await page.reload(); await page.waitForLoadState("load");
  ok(await page.locator("#tipTrips").isHidden(), "2 still hidden after a reload");
  await ctx.close();
}
{
  const { ctx, page } = await openTrip();
  await page.locator("#tipTrip [data-tip-ok]").click();
  ok(await page.locator("#tipTrip").isHidden(), "2 Got it hides the By city tip");
  ok((await page.evaluate(() => document.activeElement.id)) === "yourTripTitle", "2 focus moves to the Your trip heading");
  const layoutShift = await page.evaluate(() => document.querySelector("#groups").getBoundingClientRect().top < 600);
  ok(layoutShift, "2 the list moves up into the space");
  await goView(page, "day");
  ok((await tipTitle(page, "#tipTrip")) === EN.day, "2 the By day tip still shows after By city was dismissed");
  await goView(page, "city");
  ok(await page.locator("#tipTrip").isHidden(), "2 back on By city: still hidden");
  await page.reload(); await page.waitForLoadState("load");
  ok(await page.locator("#tipTrip").isHidden(), "2 By city stays hidden after a reload");
  await goView(page, "day");
  ok((await tipTitle(page, "#tipTrip")) === EN.day, "2 By day still shows after a reload");
  ok(JSON.stringify(await saved(page)) === '["city"]', "2 only city is saved");
  // 3. Show tips again
  const again = page.locator("#showTipsBtn");
  ok((await again.innerText()) === "Show tips again" && (await again.boundingBox()).height >= 43, "3 Show tips again is a 44 px footer button");
  await goView(page, "city");
  await again.click();
  ok((await page.locator("#tipsMsg").innerText()) === "Tips are back.", "3 it says so on screen");
  ok((await tipTitle(page, "#tipTrip")) === EN.city, "3 the By city tip is back");
  ok((await saved(page)).length === 0, "3 the saved list is empty");
  await page.reload(); await page.waitForLoadState("load");
  ok((await tipTitle(page, "#tipTrip")) === EN.city, "3 and stays back after a reload");
  await ctx.close();
}
{
  const { ctx, page } = await open();
  await page.locator("#tipTrips [data-tip-ok]").click();
  await page.locator("#showTipsBtn").click();
  ok((await tipTitle(page, "#tipTrips")) === EN.trips, "3 Show tips again brings back the My trips tip");
  await ctx.close();
}

// ---------- 4. Spanish ----------
{
  const { ctx, page } = await open({ locale: "es-MX" });
  ok((await tipTitle(page, "#tipTrips")) === ES.trips, "4 es: My trips tip (" + (await tipTitle(page, "#tipTrips")) + ")");
  ok((await page.locator("#tipTrips [data-tip-ok]").innerText()) === "Entendido", "4 es: Entendido");
  ok((await page.locator("#tipTrips .tipMore").innerText()) === "Cómo funciona", "4 es: Cómo funciona");
  ok((await page.locator("#showTipsBtn").innerText()) === "Mostrar los consejos otra vez", "4 es: footer button");
  await shot(page, "03-trips-empty-es");
  await ctx.close();
}
{
  const { ctx, page } = await openTrip({ locale: "es-MX" });
  for (const v of VIEWS) {
    if (v !== "city") await goView(page, v);
    const body = await page.locator("#tipTrip .tipBody").innerText();
    ok((await tipTitle(page, "#tipTrip")) === ES[v] && !/\b(Tap|and|the)\b/.test(body), `4 es ${v}: ${ES[v]}`);
  }
  await page.locator("#tipTrip [data-tip-ok]").click();
  ok((await page.locator("#pageStatus").innerText()).includes("Mostrar los consejos"), "4 es: the status line is Spanish");
  await page.locator("#showTipsBtn").click();
  ok((await page.locator("#tipsMsg").innerText()) === "Los consejos han vuelto.", "4 es: Show tips again says so in Spanish");
  await ctx.close();
}

// ---------- 5. 320 px ----------
for (const [loc, T] of [["en-US", EN], ["es-MX", ES]]) {
  const { ctx, page } = await open({ locale: loc, width: 320, height: 640 });
  ok((await sideways(page)) <= 0, `5 ${loc} 320 px My trips: no sideways scroll (${await sideways(page)})`);
  const box = await page.locator("#tipTrips").boundingBox();
  ok(box.x >= 0 && box.x + box.width <= 320, `5 ${loc} the My trips card fits (${Math.round(box.x)}..${Math.round(box.x + box.width)})`);
  await ctx.close();
  const t = await openTrip({ locale: loc, width: 320, height: 640 });
  for (const v of VIEWS) {
    if (v !== "city") await goView(t.page, v);
    const b = await t.page.locator("#tipTrip").boundingBox();
    const heights = await t.page.evaluate(() => [...document.querySelectorAll("#tipTrip button, #tipTrip a")].map((e) => Math.round(e.getBoundingClientRect().height)));
    ok((await sideways(t.page)) <= 0 && b.x >= 0 && b.x + b.width <= 320, `5 ${loc} 320 px ${v}: no sideways scroll, the card fits`);
    ok(heights.length === 2 && heights.every((h) => h >= 44), `5 ${loc} 320 px ${v}: Got it and the link are 44 px (${heights})`);
    ok(b.height < 330, `5 ${loc} 320 px ${v}: the card is ${Math.round(b.height)} px high`);
  }
  await t.ctx.close();
}

// ---------- 6. a trip exists: the "Your trips" tip, above the list ----------
{
  const { ctx, page } = await open({ seed: withTrip });
  ok(await page.locator("#tipTrips").isVisible(), "6 with a trip on the list, My trips shows a tip");
  ok((await page.locator("#tipTrips .tipTitle").textContent()) === "Your trips", "6 its title is Your trips");
  ok(await page.evaluate(() => document.getElementById("tipTrips").nextElementSibling?.id === "tripList"), "6 it sits above the trip list");
  await page.locator("#tipTrips [data-tip-ok]").click();
  ok(await page.locator("#tipTrips").isHidden(), "6 Got it hides it");
  ok(await page.evaluate(() => document.activeElement?.id === "newTripBtn"), "6 focus goes to New trip");
  await page.reload();
  ok(await page.locator("#tipTrips").isHidden(), "6 it stays hidden after a reload");
  await ctx.close();
}

// ---------- 6b. delete the last trip, then Undo: the tip follows the list (English and Spanish) ----------
for (const [locale, have, none, label] of [["en-US", "Your trips", EN.trips, "en"], ["es-MX", "Tus viajes", ES.trips, "es"]]) {
  const { ctx, page } = await open({ seed: { "italy-itinerary-trip:t1": { ...TRIP, stops: [] } }, locale });
  const title = () => page.locator("#tipTrips:not([hidden]) .tipTitle").first().textContent().catch(() => null);
  ok((await title()) === have, `6b ${label}: with one trip the tip says "${have}" (${await title()})`);
  await page.click('.tripEdit[data-trip="t1"]'); await page.click("#tripDeleteBtn");
  await page.waitForSelector("#tripsEmpty:not([hidden])");
  ok((await title()) === none && await page.locator("#tipTrips").isVisible(), `6b ${label}: last trip deleted, the tip now says "${none}" (${await title()})`);
  ok(await page.evaluate(() => document.getElementById("tipTrips").previousElementSibling?.id === "tripsEmpty"), `6b ${label}: and sits below the empty-state card`);
  await page.click("#tripToastUndo");
  await page.waitForSelector("#tripList .tripCard");
  ok((await title()) === have && await page.locator("#tripsEmpty").isHidden(), `6b ${label}: Undo brings the trip back and the tip says "${have}" again (${await title()})`);
  ok(await page.evaluate(() => document.getElementById("tipTrips").nextElementSibling?.id === "tripList"), `6b ${label}: it is above the list again`);
  await ctx.close();
}

// ---------- screenshots: 390 px, dark ----------
if (SHOTS) {
  const a = await open({ colorScheme: "dark" });
  await shot(a.page, "01-trips-empty-dark"); await a.ctx.close();
  const b = await openTrip({ colorScheme: "dark" });
  for (const v of VIEWS) { if (v !== "city") await goView(b.page, v); await shot(b.page, `02-trip-${v}-dark`); }
  await b.ctx.close();
}

// ---------- 7 ----------
{
  const { ctx, page } = await openTrip();
  const links = await page.$$eval("#tipTrip .tipMore", (l) => l.map((a) => a.getAttribute("href")));
  ok(links.length === 1 && links[0] === "how-it-works.html", "7 How it works link: " + links);
  await ctx.close();
}
ok(errors.length === 0, "7 no page errors" + (errors.length ? ": " + errors.join(" | ") : ""));
await browser.close(); server.close();
done();
