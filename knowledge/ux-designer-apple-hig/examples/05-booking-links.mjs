// Booking links: GetYourGuide affiliate (docs/decisions.md 2026-12-11; app.js "Booking links", i18n.js gyg*, style.css ".gygLink", config.js GYG_PARTNER_ID).
// Real Chromium; the test server serves a blank config.js (no key, no partner ID) and nothing leaves the machine.
// Run: node knowledge/ux-designer-apple-hig/examples/05-booking-links.mjs
//  1 By city, English: a "Tickets and tours" link on a museum, a church and a sight with no type; none on a park, a restaurant, a cafe or a hotel
//  2 the link is a real link: https www.getyourguide.com/s/, q = "<name> <city>", target _blank, rel sponsored noopener noreferrer,
//    a name that says it opens GetYourGuide in a new tab, 44 px high; the disclosure line sits next to it
//  3 partner_id: absent with no ID; present for a valid one; absent for bad ones (too short, too long, symbols, markup); config.js ships empty
//  4 encoding: accents, an apostrophe (Saint Peter's), an ampersand and a long name survive the round trip; no raw space or apostrophe in the address
//  5 By day shows it too; a read-only trip (newer format) too; Budget: the price sheet of a ticket line has it, with the disclosure
//  6 Spanish: words and disclosure in Spanish, "tú"
//  7 320, 390 and 1280 px: no sideways scroll in By city, By day and Budget, English and Spanish
//  8 nothing is fetched from GetYourGuide (the page never calls it), no page errors
import { serve, playwright, ok, done, ROOT } from "../../_tools/app.mjs";
import { readFileSync } from "node:fs";

const { server, url } = await serve();
const browser = await playwright().chromium.launch();
const errors = [], hits = [];
const stop = (id, name, city, lat, lng, extra = {}) => ({ id, name, note: "", address: name, formatted: `${name}, ${city}`, city, lat, lng, added: 1, country: "IT", ...extra });
const STOPS = [
  stop("m", "Galleria Uffizi", "Firenze", 43.7678, 11.2553, { ticket: "museum" }),
  stop("c", "Duomo di Firenze", "Firenze", 43.7731, 11.256, { ticket: "church" }),
  stop("u", "Saint Peter's Basilica", "Firenze", 43.7700, 11.2500),
  stop("p", "Giardino di Boboli", "Firenze", 43.7627, 11.2481, { ticket: "park" }),
  stop("r", "Trattoria da Enzo", "Firenze", 43.771, 11.25),
  stop("f", "Café Gilli", "Firenze", 43.7712, 11.2543),
  stop("h", "Hotel Cavour", "Firenze", 43.7716, 11.2545),
];
const BUDGET = { travelers: 2, rooms: 1, style: "mid", homeCurrency: "USD", localCurrency: "EUR", rates: { EUR: 1 }, rateDate: "2026-12-03", rateManual: { EUR: true }, items: {} };
const TRIP = { v: 1, id: "t1", name: "Toscana", created: 1, updated: 1, startDate: "2027-03-08", endDate: "2027-03-09", stops: STOPS, budget: BUDGET };
const BOOKABLE = ["m", "c", "u"], NOT = ["p", "r", "f", "h"];

async function open({ locale = "en-US", trip = TRIP, width = 390, height = 844, partner } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, locale });
  await ctx.addInitScript(([tr, id]) => {
    if (id !== undefined) window.GYG_PARTNER_ID = id;
    if (localStorage.getItem("__seeded")) return;
    localStorage.setItem("__seeded", "1");
    localStorage.setItem("italy-itinerary-trip:t1", JSON.stringify(tr));
    localStorage.setItem("italy-itinerary-layout", "2");
    localStorage.setItem("italy-itinerary-tips", JSON.stringify(["city", "day", "budget", "todo", "trips"]));
  }, [trip, partner]);
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => { if (/getyourguide/.test(r.request().url())) hits.push(r.request().url()); r.fulfill({ json: [] }); });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url + "/?trip=t1");
  await page.waitForSelector("#plannerView:not([hidden])");
  return { ctx, page };
}
const goView = async (page, v) => { await page.locator(`.seg:has(input[value="${v}"])`).click(); await page.waitForFunction((x) => document.querySelector(`input[name=planView][value=${x}]`).checked, v); };
const links = (page) => page.$$eval("#plannerView a.gygLink", (a) => a.map((x) => ({ href: x.href, target: x.target, rel: x.rel, label: x.getAttribute("aria-label"), text: x.innerText.trim(), h: x.getBoundingClientRect().height, row: x.closest("li.stop")?.dataset.id })));
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

// ---------- 3 (first: the file itself) ----------
ok(/^window\.GYG_PARTNER_ID = "";$/m.test(readFileSync(ROOT + "config.js", "utf8")), "3 config.js ships window.GYG_PARTNER_ID = \"\" (public value, empty until the owner adds hers)");

// ---------- 1, 2 ----------
{
  const { ctx, page } = await open();
  const L = await links(page);
  ok(JSON.stringify(L.map((l) => l.row).sort()) === JSON.stringify([...BOOKABLE].sort()), "1 By city: links on " + L.map((l) => l.row));
  ok(NOT.every((id) => !L.some((l) => l.row === id)), "1 none on a park, a restaurant, a cafe or a hotel");
  const u = L.find((l) => l.row === "m"), x = new URL(u.href);
  ok(x.origin === "https://www.getyourguide.com" && x.pathname === "/s/", "2 goes to https://www.getyourguide.com/s/ (" + x.origin + x.pathname + ")");
  ok(x.searchParams.get("q") === "Galleria Uffizi Firenze", "2 q is name and city: " + x.searchParams.get("q"));
  ok(!x.searchParams.has("partner_id"), "3 no partner ID configured: the link has no partner_id");
  ok(u.target === "_blank" && u.rel.split(" ").sort().join() === "noopener,noreferrer,sponsored", "2 target _blank, rel " + u.rel);
  ok(/GetYourGuide/.test(u.label) && /new tab/.test(u.label) && /Uffizi/.test(u.label), "2 accessible name: " + u.label);
  ok(u.text.replace(/\s+/g, " ") === "Tickets and tours ↗" && u.h >= 44, `2 text "${u.text}", ${Math.round(u.h)} px high`);
  const note = await page.locator('li.stop[data-id="m"] .gygNote').innerText();
  ok(note === "Booking links go to GetYourGuide. If you book, we may earn a commission at no extra cost to you.", "2 disclosure next to it: " + note);
  const order = await page.evaluate(() => [...document.querySelector('li.stop[data-id="m"] .rowMore').children].map((e) => e.className || e.tagName));
  ok(order.indexOf("gygNote") === order.indexOf("gygRow") + 1, "2 the link and its line sit together in the row (" + order + ")");
  ok(await page.evaluate(() => !!document.querySelector('li.stop[data-id="m"] .gygLink').closest(".rowMore")), "2 inside the row's expanded part, never on the collapsed line");
  // keyboard: reachable by Tab from the row's toggle
  await page.locator('li.stop[data-id="m"] .rowToggle').focus();
  let reached = false;
  for (let i = 0; i < 6 && !reached; i++) { await page.keyboard.press("Tab"); reached = await page.evaluate(() => document.activeElement?.classList.contains("gygLink")); }
  ok(reached, "2 the link is reachable with Tab");
  // 5 By day and Budget
  await goView(page, "day");
  await page.click("#planDaysBtn");
  await page.waitForSelector("#dayBody li.stop");
  const D = await links(page);
  ok(D.length >= 1 && D.every((l) => l.rel.includes("sponsored")), "5 By day shows links too (" + D.length + ")");
  await goView(page, "budget");
  await page.evaluate(() => document.querySelectorAll("details.budSightsCity, details.budFree").forEach((d) => (d.open = true)));
  const key = "stop:m";
  if (await page.locator(`#budgetBody button[data-act="edit"][data-key="${key}"]`).count()) {
    await page.locator(`#budgetBody button[data-act="edit"][data-key="${key}"]`).first().click();
    await page.waitForSelector("#budEditLinks a");
    const sheet = await page.$$eval("#budEditLinks a.gygLink, #budEditLinks a[href*=getyourguide]", (a) => a.map((x) => ({ rel: x.rel, t: x.target })));
    ok(sheet.length === 1 && sheet[0].rel.includes("sponsored") && sheet[0].t === "_blank", "5 Budget: the price sheet of " + key + " has the link");
    ok(/Booking links go to GetYourGuide/.test(await page.locator("#budEditLinks").innerText()), "5 Budget: with the disclosure");
  } else ok(false, "5 Budget: no ticket line found to open");
  await ctx.close();
}

// ---------- 3 partner ID ----------
for (const [id, want] of [["AB12CD3", true], ["abcd", true], ["A".repeat(20), true], ["abc", false], ["A".repeat(21), false], ["AB 12", false],
  ["AB12&x=1", false], ["<b>AB12</b>", false], ["AB12-CD", false], ["", false], [null, false]]) {
  const { ctx, page } = await open({ partner: id });
  const x = new URL((await links(page))[0].href);
  const got = x.searchParams.get("partner_id");
  ok(want ? got === id : got === null && x.searchParams.get("q") === "Galleria Uffizi Firenze" && [...x.searchParams.keys()].join() === "q",
    `3 partner ID ${JSON.stringify(id)}: ${want ? "partner_id=" + got : "link has only q (no partner_id)"}`);
  await ctx.close();
}

// ---------- 4 encoding ----------
{
  const odd = [
    stop("a", "Saint Peter's Basilica", "Città del Vaticano", 41.9, 12.45, { ticket: "church" }),
    stop("b", "Sagrada Família", "Barcelona", 41.4036, 2.1744, { ticket: "monument" }),
    stop("d", "Torre & Museo \"Ñandú\" <b>x</b>", "São Paulo", -23.55, -46.63, { ticket: "museum" }),
    stop("e", "Zürich Opera", "Zürich", 47.36, 8.54),
    stop("g", "東京タワー", "東京", 35.6586, 139.7454, { ticket: "monument" }),
    stop("i", "Roma Colosseo", "Roma", 41.89, 12.49, { ticket: "monument" }),
  ];
  const { ctx, page } = await open({ trip: { ...TRIP, stops: odd }, partner: "AB12CD3" });
  const L = await links(page), by = (id) => L.find((l) => l.row === id);
  const q = (id) => new URL(by(id).href).searchParams.get("q");
  ok(q("a") === "Saint Peter's Basilica Città del Vaticano", "4 apostrophe and accent: " + q("a"));
  ok(q("b") === "Sagrada Família Barcelona" && q("e") === "Zürich Opera", "4 accents: " + q("b") + " | " + q("e"));
  ok(q("d") === 'Torre & Museo "Ñandú" <b>x</b> São Paulo', "4 & quote < > survive the round trip");
  ok(q("g") === "東京タワー", "4 Japanese; the name already holds the city, so it is not repeated: " + q("g"));
  ok(q("i") === "Roma Colosseo" || q("i") === "Roma Colosseo Città del Vaticano", "4 the Roma stop (its city group may be named by the app): " + q("i"));
  ok(L.every((l) => !/[ '"<>]/.test(l.href)) && by("a").href.includes("Peter%27s") && by("b").href.includes("Fam%C3%ADlia"), "4 the address has no raw space, quote or bracket: " + by("a").href);
  ok(L.every((l) => new URL(l.href).searchParams.get("partner_id") === "AB12CD3" && [...new URL(l.href).searchParams.keys()].join() === "q,partner_id"), "4 only q and partner_id, always");
  ok(await page.evaluate(() => !document.querySelector("#groups b, #groups script")), "4 hostile text in a name did not become markup");
  ok(L.every((l) => /Torre|Saint|Sagrada|Zürich|東京|Roma/.test(l.label)), "4 each accessible name carries the place name");
  await ctx.close();
}

// ---------- 5 read-only ----------
{
  const { ctx, page } = await open({ trip: { ...TRIP, v: 99 } });
  const ro = await page.evaluate(() => !document.querySelector("#plannerView .stopActions, #plannerView .del"));
  const L = await links(page);
  ok(L.length === 3, `5 a trip made by newer code (read-only: ${ro}) still shows ${L.length} links`);
  await ctx.close();
}

// ---------- 6 Spanish ----------
{
  const { ctx, page } = await open({ locale: "es-MX", partner: "AB12CD3" });
  const L = await links(page);
  ok(L.length === 3 && L.every((l) => l.text.replace(/\s+/g, " ") === "Entradas y tours ↗"), "6 es: " + L.map((l) => l.text));
  ok(/GetYourGuide/.test(L[0].label) && /pestaña nueva/.test(L[0].label), "6 es: accessible name: " + L[0].label);
  const note = await page.locator("li.stop .gygNote").first().innerText();
  ok(note === "Los enlaces de reserva van a GetYourGuide. Si reservas, podemos ganar una comisión sin costo adicional para ti.", "6 es: disclosure: " + note);
  ok(!/\b(Tickets|Booking|commission|you)\b/.test(note), "6 es: no English left in the line");
  await ctx.close();
}

// ---------- 7 widths ----------
for (const w of [320, 390, 1280]) for (const loc of ["en-US", "es-MX"]) {
  const long = STOPS.map((s) => (s.id === "m" ? { ...s, name: "Galleria degli Uffizi e Corridoio Vasariano con una denominación extraordinariamente larga" } : s));
  const { ctx, page } = await open({ locale: loc, width: w, height: w === 1280 ? 800 : 700, trip: { ...TRIP, stops: long } });
  const bad = [];
  for (const v of ["city", "day", "budget"]) {
    if (v !== "city") await goView(page, v);
    if (v === "budget") await page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
    if ((await sideways(page)) > 0) bad.push(v + " +" + (await sideways(page)));
  }
  ok(bad.length === 0, `7 ${loc} ${w} px: no sideways scroll in By city, By day, Budget ${bad}`);
  await ctx.close();
}

// ---------- 8 ----------
ok(hits.length === 0, "8 the page never calls GetYourGuide (" + hits.length + " requests)");
ok(errors.length === 0, "8 no page errors" + (errors.length ? ": " + errors.join(" | ") : ""));
await browser.close(); server.close();
done();
