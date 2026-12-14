// Share trip (share.js, Store.importTrip; docs/decisions.md 2026-11-29 "Travel buddies get a link to a copy", built 2026-12-14).
// A 57-stop Italy trip shaped like the owner's (long Italian names, full Google addresses, place ids, notes, days, budget) is
// shared from one browser and opened in a fresh one. Checks: the link (length, format), the share sheet, the clipboard and
// the copy-by-hand field; Add makes a NEW trip with the same plan and new ids, twice gives two trips, Not now saves nothing;
// broken, crafted, oversize and newer links are refused and save nothing; hostile names stay text; Spanish; 320 px.
// No network: every request outside the test server is refused, and the service worker is blocked (stubs below).
import { deflateRawSync } from "node:zlib";
import { serve, playwright, ok, done } from "../../_tools/app.mjs";

// ---- a 57-stop trip like the owner's Italy list ----
const PLACES = [
  ["Roma", "RM", "00184", 41.89, 12.48, [["Colosseo", "Piazza del Colosseo, 1"], ["Foro Romano", "Via della Salara Vecchia, 5/6"], ["Palatino", "Via di San Gregorio, 30"], ["Pantheon", "Piazza della Rotonda"], ["Fontana di Trevi", "Piazza di Trevi"], ["Piazza Navona", "Piazza Navona"], ["Basilica di San Pietro", "Piazza San Pietro"], ["Musei Vaticani", "Viale Vaticano"], ["Castel Sant'Angelo", "Lungotevere Castello, 50"], ["Galleria Borghese", "Piazzale Scipione Borghese, 5"], ["Basilica di Santa Maria Maggiore", "Piazza di Santa Maria Maggiore, 42"], ["Basilica di Santa Maria in Trastevere", "Piazza di Santa Maria in Trastevere"], ["Scalinata di Trinità dei Monti", "Piazza di Spagna"], ["Campo de' Fiori", "Piazza Campo de' Fiori"]]],
  ["Firenze", "FI", "50122", 43.77, 11.255, [["Cattedrale di Santa Maria del Fiore", "Piazza del Duomo"], ["Galleria degli Uffizi", "Piazzale degli Uffizi, 6"], ["Galleria dell'Accademia di Firenze", "Via Ricasoli, 58/60"], ["Ponte Vecchio", "Ponte Vecchio"], ["Palazzo Pitti", "Piazza de' Pitti, 1"], ["Giardino di Boboli", "Piazza de' Pitti, 1"], ["Piazzale Michelangelo", "Piazzale Michelangelo"], ["Basilica di Santa Croce di Firenze", "Piazza di Santa Croce, 16"], ["Mercato Centrale Firenze", "Piazza del Mercato Centrale, Via dell'Ariento"], ["Basilica di San Miniato al Monte", "Via delle Porte Sante, 34"], ["Palazzo Vecchio", "Piazza della Signoria"]]],
  ["Pisa", "PI", "56126", 43.72, 10.40, [["Torre di Pisa", "Piazza del Duomo"], ["Battistero di San Giovanni", "Piazza del Duomo"], ["Piazza dei Cavalieri", "Piazza dei Cavalieri"]]],
  ["Verona", "VR", "37121", 45.44, 10.99, [["Arena di Verona", "Piazza Bra, 1"], ["Casa di Giulietta", "Via Cappello, 23"], ["Piazza delle Erbe", "Piazza delle Erbe"], ["Castelvecchio", "Corso Castelvecchio, 2"], ["Ponte Pietra", "Ponte Pietra"], ["Basilica di San Zeno Maggiore", "Piazza San Zeno, 2"], ["Giardino Giusti", "Via Giardino Giusti, 2"]]],
  ["Venezia", "VE", "30124", 45.437, 12.335, [["Basilica di San Marco", "Piazza San Marco, 328"], ["Palazzo Ducale", "Piazza San Marco, 1"], ["Ponte di Rialto", "Sestiere San Polo"], ["Gallerie dell'Accademia di Venezia", "Campo della Carità, 1050"], ["Basilica di Santa Maria della Salute", "Dorsoduro, 1"], ["Peggy Guggenheim Collection", "Dorsoduro, 701-704"], ["Libreria Acqua Alta", "Calle Lunga Santa Maria Formosa, 5176b"], ["Campanile di San Marco", "Piazza San Marco"], ["Burano", "Burano"]]],
  ["Belluno", "BL", "32100", 46.14, 12.217, [["Piazza dei Martiri", "Piazza dei Martiri"], ["Duomo di Belluno", "Piazza Duomo"], ["Lago di Santa Croce", "Farra d'Alpago"], ["Parco Nazionale Dolomiti Bellunesi", "Via Rizzarda, 21, Feltre"], ["Villa Patt", "Via Villa Patt, Sedico"]]],
  ["Cinque Terre", "SP", "19017", 44.12, 9.71, [["Riomaggiore", "Via Colombo, Riomaggiore"], ["Manarola", "Via Renato Birolli, Manarola"], ["Corniglia", "Largo Taragio, Corniglia"], ["Vernazza", "Piazza Guglielmo Marconi, Vernazza"], ["Monterosso al Mare", "Via Fegina, Monterosso al Mare"], ["Sentiero Azzurro", "Sentiero Azzurro, Vernazza"], ["Via dell'Amore", "Via dell'Amore, Riomaggiore"], ["Castello Doria", "Via Castello, Vernazza"]]],
];
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";
let seed = 7;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const placeId = () => "ChIJ" + Array.from({ length: 23 }, () => B64[Math.floor(rnd() * 64)]).join("");
const NOTES = ["Tickets booked for 10:00, bring the QR code", "Go at sunset, the light on the river is best", "Closed on Mondays", "", "", "Book the skip the line entry a month ahead", ""];
function italyTrip() {
  const stops = [];
  for (const [city, prov, cap, lat, lng, list] of PLACES) for (const [name, street] of list) {
    const i = stops.length, formatted = `${street}, ${cap} ${city} ${prov}, Italia`;
    stops.push({ id: "x" + (1000 + i).toString(36) + "abcd", name, note: NOTES[i % NOTES.length], address: i % 3 ? formatted : name, formatted, city,
      country: "IT", lat: lat + rnd() * 0.03, lng: lng + rnd() * 0.03, placeId: placeId(), source: "google", located: 1765000000000 + i,
      added: 1764900000000 + i * 1000, ...(i % 5 === 0 ? { wikidata: "Q" + (10000 + i * 37) } : {}), ...(i % 9 === 0 ? { ticket: "museum" } : {}),
      ...(i % 2 ? { area: "Centro Storico" } : {}), cityWas: city });
  }
  const days = [];
  let d = Date.UTC(2027, 4, 3);
  for (const [city, n] of [["Roma", 4], ["Firenze", 3], ["Pisa", 1], ["Cinque Terre", 2], ["Verona", 1], ["Venezia", 3], ["Belluno", 2]]) {
    for (let k = 0; k < n; k++, d += 86400000) days.push({ date: new Date(d).toISOString().slice(0, 10), city });
  }
  stops.forEach((s, j) => { const day = days.find((x) => x.city === s.city); if (day && j % 2) s.day = day.date; });
  Object.assign(stops[0], { day: days[0].date, time: "10:00", must: true });
  const items = { "stay:Roma": { amount: 140, currency: "EUR", qty: 4 }, "food:Firenze": { amount: 45, currency: "EUR" },
    "leg:Roma>Firenze": { amount: 39.9, currency: "EUR" }, "other:1": { amount: 60, currency: "EUR", label: "Travel insurance" },
    ["stop:" + stops[0].id]: { amount: 18, currency: "EUR" }, ["stop:" + stops[7].id]: { amount: 20, currency: "EUR" }, "stop:gone": { amount: 5, currency: "EUR" } };
  return { v: 1, id: "italy", name: "Italia con le amiche, maggio 2027", created: 1, updated: 2, startDate: days[0].date, endDate: days[days.length - 1].date,
    cityOrder: ["Roma", "Firenze", "Pisa", "Cinque Terre", "Verona", "Venezia", "Belluno"], interests: ["art", "history"], hiddenIdeas: ["wd:Q1"],
    todos: [{ id: "a1", text: "Passports", group: "mine", done: false, created: 1 }], dismissed: ["keep:" + stops[0].id + "-" + stops[1].id],
    days, budget: { travelers: 3, rooms: 2, style: "mid", homeCurrency: "USD", localCurrency: "EUR", rates: { EUR: 0.92 }, rateDate: "2026-12-01", rateManual: {}, items },
    stays: [{ city: "Roma", name: "Hotel Santa Maria Trastevere", formatted: "Vicolo del Piede, 2, 00153 Roma RM, Italia", lat: 41.889, lng: 12.469, placeId: placeId(), source: "google", located: 1765000000000 }],
    stops };
}
const TRIP = italyTrip();

// Hand-made links: "j." + base64url(JSON), and "z." + base64url(deflate-raw)
const b64url = (buf) => Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const jLink = (obj) => "j." + b64url(JSON.stringify(obj));
const zLink = (text) => "z." + b64url(deflateRawSync(Buffer.from(text)));
const okStop = (name, extra = {}) => ({ name, city: "Roma", lat: 41.9, lng: 12.5, ...extra });
const small = (extra = {}, stops = [okStop("Colosseo")]) => ({ v: 1, name: "Small", stops, ...extra });

const { server, url } = await serve();
const browser = await playwright().chromium.launch();
const errors = [];

// clip: "ok" (writeText works), "fail" (it throws). share: undefined (no share sheet), or "ok" / "abort" / "deny".
async function context({ seed = {}, lang = "", width = 390, clip = "ok", share } = {}) {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width, height: 800 } });
  await ctx.addInitScript(({ seed, lang, clip, share }) => {
    if (!sessionStorage.getItem("__seeded")) {
      sessionStorage.setItem("__seeded", "1");
      localStorage.setItem("italy-itinerary-layout", "2");
      if (lang) localStorage.setItem("italy-itinerary-lang", lang);
      for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, JSON.stringify(v));
    }
    window.__copied = []; window.__shared = [];
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t) => {
      if (clip === "fail") throw new DOMException("no", "NotAllowedError");
      window.__copied.push(t);
    } } });
    Object.defineProperty(Navigator.prototype, "share", { configurable: true, value: share ? async function (d) {
      window.__shared.push(d);
      if (share === "abort") throw new DOMException("closed", "AbortError");
      if (share === "deny") throw new DOMException("no", "NotAllowedError");
    } : undefined });
  }, { seed, lang, clip, share });
  await ctx.route((u) => !u.href.startsWith(url), (r) => r.abort());
  return ctx;
}
async function page(ctx) {
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  return p;
}
const tripKeys = (p) => p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("italy-itinerary-trip:")));
const noScroll = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const SEED = { "italy-itinerary-trip:italy": TRIP };

// 1. Sending: the button, the link, the clipboard
let ctx = await context({ seed: SEED });
let P = await page(ctx);
await P.goto(url + "/?trip=italy");
await P.waitForSelector("#plannerView:not([hidden])");
const btn = P.locator("#shareTripBtn");
const box = await btn.boundingBox();
ok(await btn.isVisible() && box.width >= 44 && box.height >= 44, `1a Share trip in the trip bar, ${box.width}x${box.height} px`);
ok((await btn.getAttribute("aria-label")) === null && (await btn.textContent()).trim() === "Share trip", "1b its name is Share trip");
await btn.click();
await P.waitForFunction(() => window.__copied.length === 1);
const link = (await P.evaluate(() => window.__copied[0]));
ok(link.startsWith(url + "/#share=z."), "1c the link is <site>/#share=z.<compressed>, no ?trip=");
ok(link.length < 8000, `1d a 57-stop trip makes a ${link.length}-character link (under 8,000)`);
ok((await P.textContent("#tripToastText")) === "Link copied. Anyone with the link gets their own copy of this trip." && await P.isHidden("#tripToastUndo"),
  "1e the toast says Link copied, with no Undo button");
ok((await P.textContent("#pageStatus")).startsWith("Link copied"), "1f and screen readers hear it");
const payload = link.split("#share=")[1];
const packed = await P.evaluate(() => Share.pack(Store.loadTrip("italy")));
ok(!["interests", "hiddenIdeas", "todos", "dismissed", "id", "created", "updated"].some((k) => k in packed) &&
  packed.stops.every((s) => !("id" in s) && !("added" in s) && !("cityWas" in s)) && packed.v === 1,
  "1g the link carries no ids, times, interests, hidden ideas, To do or dismissed suggestions; v: 1");
ok(packed.stops.filter((s) => "address" in s).length === 0 || packed.stops.every((s) => s.address !== s.formatted), "1h an address equal to formatted is sent once");
// The card on My trips shares the same trip
await P.goto(url + "/");
await P.waitForSelector("#tripsView:not([hidden]) .tripShare");
const cardBox = await P.locator(".tripShare").boundingBox();
ok(cardBox.width >= 44 && cardBox.height >= 44 && (await P.getAttribute(".tripShare", "aria-label")) === "Share Italia con le amiche, maggio 2027",
  "1i each trip card has a 44 px Share button named for its trip");
await P.click(".tripShare");
await P.waitForFunction(() => window.__copied.length === 1);
ok((await P.evaluate(() => window.__copied[0])) === link, "1j the card makes the same link");
await ctx.close();

// 2. The share sheet (phones), a closed sheet, and the copy-by-hand field
ctx = await context({ seed: SEED, share: "ok" });
P = await page(ctx);
await P.goto(url + "/?trip=italy"); await P.waitForSelector("#plannerView:not([hidden])");
await P.click("#shareTripBtn");
await P.waitForFunction(() => window.__shared.length === 1);
const sh = await P.evaluate(() => window.__shared[0]);
ok(sh.url === link && sh.title === TRIP.name && sh.text.includes("open the link to get your own copy"), "2a navigator.share gets the title, text and link");
ok(await P.evaluate(() => window.__copied.length === 0) && await P.isHidden("#tripToast"), "2b nothing copied, no toast, when the sheet shared it");
await ctx.close();
ctx = await context({ seed: SEED, share: "abort" });
P = await page(ctx);
await P.goto(url + "/?trip=italy"); await P.waitForSelector("#plannerView:not([hidden])");
await P.click("#shareTripBtn");
await P.waitForFunction(() => window.__shared.length === 1);
await P.waitForTimeout(200);
ok(await P.isHidden("#tripToast") && !(await P.evaluate(() => $("shareOut").open)) && await P.evaluate(() => window.__copied.length === 0),
  "2c closing the share sheet (AbortError) is not an error: no message, no copy");
await ctx.close();
ctx = await context({ seed: SEED, share: "deny", clip: "fail" });
P = await page(ctx);
await P.goto(url + "/?trip=italy"); await P.waitForSelector("#plannerView:not([hidden])");
await P.click("#shareTripBtn");
await P.waitForSelector("#shareOut[open]");
const field = await P.evaluate(() => ({ v: $("shareOutLink").value, ro: $("shareOutLink").readOnly, focus: document.activeElement === $("shareOutLink"),
  sel: $("shareOutLink").selectionEnd - $("shareOutLink").selectionStart }));
ok(field.v === link && field.ro && field.focus && field.sel === link.length, "2d share and clipboard both fail: the link shows in a read-only field, selected");
await P.click("#shareOutDone");
ok(await P.evaluate(() => document.activeElement === $("shareTripBtn")), "2e Done closes it and focus goes back to Share trip");
await ctx.close();

// 3. Opening the link in a fresh browser: Add
ctx = await context();
P = await page(ctx);
await P.goto(url + "/#share=" + payload);
await P.waitForSelector("#shareIn[open]");
ok((await P.textContent("#shareInTitle")) === "Italia con le amiche, maggio 2027 was shared with you" &&
  (await P.textContent("#shareInBody")) === "57 places in 7 cities.", "3a the prompt: <name> was shared with you, 57 places in 7 cities");
ok((await tripKeys(P)).length === 0, "3b nothing is saved before Add");
await P.reload();
await P.waitForSelector("#shareIn[open]");
ok((await P.evaluate(() => location.hash)).startsWith("#share=z."), "3b2 a reload while it asks keeps the link and asks again");
await P.evaluate(() => { window.__local = []; Store.onLocalTripChange((e) => window.__local.push(e)); });
await P.click("#shareInAdd");
await P.waitForSelector("#plannerView:not([hidden])");
const newId = await P.evaluate(() => new URLSearchParams(location.search).get("trip"));
ok(newId && newId !== "italy" && (await P.evaluate(() => location.hash)) === "", "3c Add opens the new trip (?trip=<new id>) and the hash is gone");
ok((await P.textContent("#tripName")) === TRIP.name, "3d the trip page shows its name");
const got = await P.evaluate((id) => JSON.parse(localStorage.getItem("italy-itinerary-trip:" + id)), newId);
const byName = (l) => [...l].sort((a, b) => (a.name < b.name ? -1 : 1));
const A = byName(TRIP.stops), Bs = byName(got.stops);
ok(got.stops.length === 57 && A.every((s, i) => s.name === Bs[i].name && s.city === Bs[i].city && s.formatted === Bs[i].formatted &&
  (s.address || "") === (Bs[i].address || Bs[i].formatted) && s.placeId === Bs[i].placeId && (s.day || null) === (Bs[i].day || null) &&
  (s.note || "") === (Bs[i].note || "") && Math.abs(s.lat - Bs[i].lat) < 1e-6 && Math.abs(s.lng - Bs[i].lng) < 1e-6 && s.located === Bs[i].located &&
  (s.wikidata || null) === (Bs[i].wikidata || null) && (s.ticket || null) === (Bs[i].ticket || null)), "3e the 57 stops match: name, city, address, place, day, note, location");
const ids = new Set(TRIP.stops.map((s) => s.id));
ok(got.stops.every((s) => !ids.has(s.id)) && new Set(got.stops.map((s) => s.id)).size === 57, "3f every stop has a new id, each different");
ok(got.stops.map((s) => s.name).join("|") === TRIP.stops.map((s) => s.name).join("|") && got.stops.every((s, i) => i === 0 || s.added > got.stops[i - 1].added),
  "3g stops keep the original's order (added rises), so the plan starts where hers does");
ok(JSON.stringify(got.days) === JSON.stringify(TRIP.days) && got.startDate === TRIP.startDate && got.endDate === TRIP.endDate &&
  JSON.stringify(got.cityOrder) === JSON.stringify(TRIP.cityOrder), "3h days, dates and city order match");
const s0 = got.stops.find((s) => s.name === "Colosseo"), s7 = got.stops.find((s) => s.name === "Musei Vaticani");
ok(got.budget.travelers === 3 && got.budget.rooms === 2 && got.budget.items["stay:Roma"].qty === 4 && got.budget.items["other:1"].label === "Travel insurance" &&
  got.budget.items["stop:" + s0.id]?.amount === 18 && got.budget.items["stop:" + s7.id]?.amount === 20 &&
  !Object.keys(got.budget.items).some((k) => k === "stop:gone" || k === "stop:" + TRIP.stops[0].id), "3i budget matches; a stop's price follows its new id");
ok(s0.time === "10:00" && s0.must === true && got.stays?.[0]?.name === "Hotel Santa Maria Trastevere", "3j fixed time, must-see and the place to stay come along");
ok(!["interests", "hiddenIdeas", "todos", "dismissed"].some((k) => k in got) && got.v === 1, "3k her interests, hidden ideas, To do and dismissed cards stay hers");
ok((await P.evaluate(() => window.__local)).some((e) => e.id === newId && !e.deleted),
  "3l the new trip is reported to sync like any trip made here (signed in, it uploads)");
// The same link again: a second, separate trip
await P.goto(url + "/#share=" + payload);
await P.waitForSelector("#shareIn[open]");
await P.click("#shareInAdd");
await P.waitForSelector("#plannerView:not([hidden])");
ok((await tripKeys(P)).length === 2, "3m opening it again and Add gives a second trip; nothing is overwritten");
await ctx.close();

// 4. Not now, Escape, a damaged link, crafted links
ctx = await context();
P = await page(ctx);
await P.goto(url + "/#share=" + payload);
await P.waitForSelector("#shareIn[open]");
await P.click("#shareInLater");
ok(!(await P.evaluate(() => $("shareIn").open)) && (await tripKeys(P)).length === 0 && (await P.evaluate(() => location.hash)) === "", "4a Not now: nothing saved, hash removed");
await P.reload(); await P.waitForSelector("#tripsView:not([hidden])"); await P.waitForTimeout(200);
ok(!(await P.evaluate(() => $("shareIn").open)), "4b a reload doesn't ask again");
await P.goto(url + "/#share=" + payload);          // the hash changes in the same page: hashchange
await P.waitForSelector("#shareIn[open]");
await P.keyboard.press("Escape");
await P.waitForTimeout(100);
ok((await tripKeys(P)).length === 0 && (await P.evaluate(() => location.hash)) === "", "4c Escape is Not now (nothing saved, hash removed)");

const refused = async (pl, label, text = "This share link is damaged or incomplete. Ask for the link again.") => {
  await P.goto(url + "/");
  const before = (await tripKeys(P)).length;
  await P.goto(url + "/#share=" + pl);
  await P.waitForSelector("#pageNotice:not([hidden])");
  const shown = await P.textContent("#pageNotice p");
  ok(shown === text && !(await P.evaluate(() => $("shareIn").open)) && (await tripKeys(P)).length === before && (await P.evaluate(() => location.hash)) === "", label + (shown === text ? "" : ` (shown: ${shown})`));
  await P.click("#noticeDismiss");
};
await refused(payload.slice(0, Math.floor(payload.length / 2)), "4d a link cut in half: the damaged message, nothing saved");
await refused("z.!!!!", "4e characters that aren't base64url: refused");
await refused("j." + b64url("{not json"), "4f text that isn't JSON: refused");
await refused("x." + payload.slice(2), "4g an unknown format: refused");
await refused(jLink(small({}, Array.from({ length: 501 }, (_, i) => okStop("S" + i)))), "4h 501 stops: refused");
await refused(jLink(small({}, [okStop("Far", { lat: 91 })])), "4i lat 91: refused");
await refused(jLink(small({}, [okStop("Far", { lng: -180.5 })])), "4j lng -180.5: refused");
await refused(jLink(small({ startDate: "2027-02-30" })), "4k a date that doesn't exist: refused");
await refused(jLink(small({}, [okStop("x".repeat(201))])), "4l a stop name over 200 characters: refused");
await refused(jLink(small({}, [okStop("Rome", { lat: "41.9" })])), "4m a number sent as text: refused");
await refused(jLink(small({ stops: "nope" })), "4n stops that aren't a list: refused");
await refused(jLink({ ...small(), v: undefined }), "4o no version: refused");
await refused(jLink(small({ budget: { travelers: 2, items: Object.fromEntries(Array.from({ length: 3000 }, (_, i) => ["stay:C" + i, { amount: 1, currency: "EUR" }])) } })), "4p a budget over its size limit: refused");
await refused(zLink(" ".repeat(3000000)), "4q a small link that unpacks into 3 MB: refused (stops reading at 1.5 MB)");
await refused(jLink({ ...small(), v: 2 }), "4r a link from a newer version says so", "This share link was made with a newer version of the app. Reload the page, then open the link again.");
// Unknown keys are dropped, the rest is kept
await P.goto(url + "/");
await P.goto(url + "/#share=" + jLink(small({ evil: 1, todos: [{ id: "a", text: "x" }] }, [okStop("Colosseo", { evil: "<b>", id: "fixed", __proto__x: 1 })])));
await P.waitForSelector("#shareIn[open]");
await P.click("#shareInAdd");
await P.waitForSelector("#plannerView:not([hidden])");
const small1 = await P.evaluate(() => JSON.parse(localStorage.getItem("italy-itinerary-trip:" + new URLSearchParams(location.search).get("trip"))));
ok(!("evil" in small1) && !("todos" in small1) && !("evil" in small1.stops[0]) && small1.stops[0].id !== "fixed" && small1.stops[0].name === "Colosseo",
  "4s unknown keys (and keys the link never carries, like todos or a stop id) are dropped");
await ctx.close();

// 5. Hostile names render as text
const EVIL = `"><img src=x onerror=window.__x=1>`;
ctx = await context();
P = await page(ctx);
await P.goto(url + "/#share=" + jLink(small({ name: EVIL.slice(0, 80) }, [okStop(EVIL, { note: EVIL, formatted: EVIL }), okStop("B", { city: EVIL, lat: 45, lng: 9 })])));
await P.waitForSelector("#shareIn[open]");
ok((await P.textContent("#shareInTitle")).startsWith(EVIL) && (await P.locator("#shareIn img").count()) === 0, "5a the prompt shows the name as text");
await P.click("#shareInAdd");
await P.waitForSelector("#plannerView:not([hidden])");
await P.waitForTimeout(300);
ok((await P.textContent("#tripName")) === EVIL && (await P.locator("img[src=x]").count()) === 0 && !(await P.evaluate(() => window.__x)),
  "5b the trip page shows it as text, no img, nothing ran");
await P.goto(url + "/"); await P.waitForSelector("#tripsView:not([hidden]) .tripShare");
ok((await P.locator("img[src=x]").count()) === 0 && !(await P.evaluate(() => window.__x)), "5c My trips too");
await ctx.close();

// 6. Spanish
ctx = await context({ seed: SEED, lang: "es" });
P = await page(ctx);
await P.goto(url + "/?trip=italy"); await P.waitForSelector("#plannerView:not([hidden])");
ok((await P.textContent("#shareTripBtn")).trim() === "Compartir viaje", "6a Compartir viaje");
await P.click("#shareTripBtn");
await P.waitForFunction(() => window.__copied.length === 1);
ok((await P.textContent("#tripToastText")) === "Enlace copiado. Quien tenga el enlace recibe su propia copia de este viaje.", "6b Enlace copiado");
await P.goto(url + "/#share=" + payload);
await P.waitForSelector("#shareIn[open]");
ok((await P.textContent("#shareInTitle")) === "Te compartieron «Italia con le amiche, maggio 2027»" && (await P.textContent("#shareInBody")) === "57 lugares en 7 ciudades." &&
  (await P.textContent("#shareInAdd")) === "Añadir a Mis viajes" && (await P.textContent("#shareInLater")) === "Ahora no", "6c the prompt in Spanish");
await P.click("#shareInLater");
await refused("z.!!!!", "6d the damaged message in Spanish", "Este enlace para compartir está dañado o incompleto. Pide el enlace de nuevo.");
await ctx.close();

// 7. 320 px: nothing wider than the screen; the title keeps room
ctx = await context({ seed: SEED, width: 320 });
P = await page(ctx);
await P.goto(url + "/?trip=italy"); await P.waitForSelector("#plannerView:not([hidden])");
const t320 = await P.evaluate(() => ({ title: $("tripName").getBoundingClientRect().width, share: $("shareTripBtn").getBoundingClientRect() }));
ok(await noScroll(P) && t320.share.right <= 320 && t320.share.width >= 44, "7a trip page at 320 px: no sideways scroll, Share trip 44 px");
// Share sits under Edit trip, so the name keeps the width it had before the button (120 px for this name at 320 px)
ok(t320.title >= 115, `7e the trip name keeps its width: ${Math.round(t320.title)} px`);
await P.goto(url + "/"); await P.waitForSelector("#tripsView:not([hidden]) .tripShare");
ok(await noScroll(P), "7b My trips at 320 px: no sideways scroll");
await P.goto(url + "/#share=" + payload); await P.waitForSelector("#shareIn[open]");
ok(await noScroll(P) && await P.evaluate(() => $("shareIn").getBoundingClientRect().right <= 320), "7c the prompt fits at 320 px");
await P.click("#shareInLater");
// the copy-by-hand field at 320 px
await ctx.close();
ctx = await context({ seed: SEED, width: 320, clip: "fail" });
P = await page(ctx);
await P.goto(url + "/?trip=italy"); await P.waitForSelector("#plannerView:not([hidden])");
await P.click("#shareTripBtn"); await P.waitForSelector("#shareOut[open]");
ok(await noScroll(P) && await P.evaluate(() => $("shareOutLink").getBoundingClientRect().right <= 320), "7d the link field fits at 320 px");
await ctx.close();

// 8. An empty trip has no Share button
ctx = await context({ seed: { "italy-itinerary-trip:e": { v: 1, id: "e", name: "Empty", created: 1, updated: 1, stops: [] } } });
P = await page(ctx);
await P.goto(url + "/?trip=e"); await P.waitForSelector("#plannerView:not([hidden])");
ok(await P.isHidden("#shareTripBtn"), "8a no Share trip on a trip with no places");
await P.goto(url + "/"); await P.waitForSelector("#tripsView:not([hidden]) .tripCard");
ok((await P.locator(".tripShare").count()) === 0, "8b nor on its card");
await ctx.close();

ok(errors.length === 0, "9 no page errors" + (errors.length ? ": " + errors.join("; ") : ""));
console.log(`link length for the 57-stop trip: ${link.length} characters`);
await browser.close();
server.close();
done();
