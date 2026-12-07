// Tests the Budget engine (budget.js), its saved shape (store.js) and city renames (planner.js unifyCities), in Node.
// No browser, no network. Design: docs/design/budget/ux.md section 11 (Wren), defaults.md and italy-estimate.md
// (Chiara), apis.md (Marco); decision: docs/decisions.md 2026-12-07 "Budget".
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { isDeepStrictEqual } from "node:util";
import { ok, done, ROOT } from "../../_tools/app.mjs";

const require = createRequire(import.meta.url);
const Planner = require(ROOT + "planner.js");
const Budget = require(ROOT + "budget.js");
const J = (x) => JSON.stringify(x);
const near = (a, b, pct) => Math.abs(a - b) <= b * pct;

let n = 0;
const stop = (name, city, lat, lng, extra = {}) => ({ id: "s" + ++n, name, city, lat, lng, added: n, country: "IT", ...extra });
// The owner's Italy trip (italy-estimate.md): Milano 1 night, Verona 1, Belluno 2, Venezia 2, Firenze 2 (+ Pisa),
// Cinque Terre 2, Roma 3, home from Roma on day 14.
const ITALY = [
  stop("Cenacolo Vinciano", "Milano", 45.4659, 9.1709), stop("Duomo di Milano", "Milano", 45.4642, 9.1916, { ticket: "church" }),
  stop("Galleria Vittorio Emanuele II", "Milano", 45.4656, 9.19), stop("Castello Sforzesco", "Milano", 45.4705, 9.1793, { ticket: "monument" }),
  stop("Arena di Verona", "Verona", 45.439, 10.9944, { ticket: "monument" }), stop("Piazza delle Erbe", "Verona", 45.4434, 10.9973, { ticket: "park" }),
  stop("Casa di Giulietta", "Verona", 45.4419, 10.9988),
  stop("Piazza dei Martiri", "Belluno", 46.14, 12.22, { ticket: "park" }), stop("Family", "Sedico", 46.11, 12.1),
  stop("Palazzo Ducale", "Venezia", 45.4337, 12.3404), stop("Basilica di San Marco", "Venezia", 45.4345, 12.3397, { ticket: "church" }),
  stop("Ponte di Rialto", "Venezia", 45.438, 12.3359), stop("Gallerie dell'Accademia", "Venezia", 45.4312, 12.3282, { ticket: "museum" }),
  stop("Lleva una carta a san antonio", "Padova", 45.401, 11.881),
  stop("Galleria degli Uffizi", "Firenze", 43.7678, 11.2553), stop("Galleria dell'Accademia", "Firenze", 43.7768, 11.2586, { ticket: "museum" }),
  stop("Ponte Vecchio", "Firenze", 43.768, 11.2531), stop("Piazzale Michelangelo", "Firenze", 43.7629, 11.265, { ticket: "park" }),
  stop("Duomo di Firenze", "Firenze", 43.7731, 11.256, { ticket: "church" }), stop("Torre di Pisa", "Pisa", 43.723, 10.3966),
  stop("Riomaggiore", "Riomaggiore", 44.0997, 9.738), stop("Via dell'Amore", "Riomaggiore", 44.1, 9.73),
  stop("Colosseo", "Roma", 41.8902, 12.4922), stop("Foro Romano", "Roma", 41.8925, 12.4853), stop("Pantheon", "Roma", 41.8986, 12.4769),
  stop("Musei Vaticani", "Vatican City", 41.9065, 12.4536, { country: "VA" }),
  stop("Basilica di San Pietro", "Vatican City", 41.9022, 12.4539, { country: "VA", ticket: "church" }),
  stop("Fontana di Trevi", "Roma", 41.9009, 12.4833), stop("Piazza Navona", "Roma", 41.8992, 12.4731, { ticket: "park" }),
  stop("Scalinata di Trinità dei Monti", "Roma", 41.9059, 12.4823), stop("Giardino degli Aranci", "Roma", 41.8846, 12.4793, { ticket: "park" }),
];
const ORDER = ["Milano", "Verona", "Belluno", "Venezia", "Firenze", "Riomaggiore", "Roma"];
const NIGHTS = [1, 1, 2, 2, 2, 2, 3];
const day = (i) => `2027-04-${String(14 + i).padStart(2, "0")}`;
const DAYS = []; ORDER.forEach((city, k) => { for (let j = 0; j < NIGHTS[k] + (k === 6 ? 1 : 0); j++) DAYS.push({ date: day(DAYS.length), city }); });
const EUR = 1 / 1.12;   // Chiara's rate: 1 EUR = 1.12 USD
const budget = (extra = {}) => ({ travelers: 2, rooms: 1, style: "mid", homeCurrency: "USD", localCurrency: "EUR", rates: { EUR }, items: {}, ...extra });
const ITRIP = { startDate: day(0), endDate: day(13), startCity: "Milano", endCity: "Roma", cityOrder: ORDER, days: DAYS };
const run = (b, trip = ITRIP, stops = ITALY) => Budget.compute({ ...trip, budget: b }, stops);
const line = (r, key) => r.lines.find((l) => l.key === key);

// ---- the table ----
{ const T = Budget.TABLE;
  ok(T.version === 1 && T.reviewed === "2026-12-07" && Object.isFrozen(T.tiers[3].hotel) && Object.keys(T.countries).length === 48,
    "table: version 1, checked 2026-12-07, frozen, 48 countries");
  ok(Object.values(T.countries).every((c) => /^[A-Z]{3}$/.test(c.currency) && c.tier >= 1 && c.tier <= 5), "every country has a tier and an ISO currency");
  ok(T.countries.IT.currency === "EUR" && T.countries.JP.currency === "JPY" && T.countries.GB.currency === "GBP" && T.countries.HR.currency === "EUR",
    "currencies: Italy EUR, Japan JPY, UK GBP, Croatia EUR");
  ok(T.sights.every((s) => s.checked && s.url && s.source && /^[A-Z]{3}$/.test(s.currency)), "every shipped sight has a checked date, a link and a source");
  ok(J(Budget.LIMITS) === J({ travelers: 20, qty: 60, amount: 1e9, label: 40, other: 30, key: 160, items: 1000, city: 120 }), "limits as ux.md 11.8"); }

// ---- rows, nights and days ----
const mid2 = run(budget());
ok(J(mid2.cities.map((c) => c.city)) === J(ORDER), `city rows in the trip's order: ${mid2.cities.map((c) => c.city).join(" > ")}`);
ok(mid2.source === "plan" && J(ORDER.map((c) => line(mid2, "stay:" + c).qty)) === J(NIGHTS) &&
  line(mid2, "food:Roma").qty === 4 && mid2.lines.filter((l) => l.kind === "food").reduce((t, l) => t + l.qty, 0) === 14,
  "from the plan: 13 nights as Chiara's, food for 14 days (Roma 4 days, 3 nights)");
ok(mid2.cities.find((c) => c.city === "Roma").country === "IT" && mid2.country === "IT" && mid2.localCurrency === "EUR",
  "Vatican stops count as Roma, Italy");

// ---- compared with Chiara's Italy estimate (italy-estimate.md; her totals also hold airport transfers and "other") ----
const CHIARA = { budget: [1943, 3221], mid: [3120, 5210], comfort: [5698, 9426] };
for (const style of ["budget", "mid", "comfort"]) for (const t of [1, 2]) {
  const r = run(budget({ style, travelers: t, rooms: 1 })), want = CHIARA[style][t - 1];
  ok(near(r.total.EUR, want, 0.2), `${style}, ${t} traveler${t > 1 ? "s" : ""}: about ${r.total.EUR} EUR vs Chiara's ${want} (${Math.round((r.total.EUR / want - 1) * 100)}%, within 20%)`);
}
{ const c = mid2.categories;
  ok(near(c.stay.EUR, 2050 + 130, 0.15) && near(c.food.EUR, 1820, 0.1), `mid 2: hotels with tax ${c.stay.EUR} EUR (Chiara 2,180), food ${c.food.EUR} (1,820)`);
  ok(c.stay.EUR + c.transport.EUR + c.tickets.EUR + c.food.EUR + c.other.EUR === mid2.total.EUR, "the categories add up to the total");
  ok(mid2.cities.reduce((t, g) => t + g.totals.EUR, 0) + mid2.between.totals.EUR + mid2.others.totals.EUR === mid2.total.EUR, "cities + between + other add up to the total");
  ok(mid2.lines.reduce((t, l) => t + l.totals.EUR, 0) === mid2.total.EUR && mid2.lines.every((l) => Number.isInteger(l.totals.EUR)),
    "the total is the sum of whole-unit line totals"); }
{ const r1 = run(budget({ travelers: 1, rooms: 1 }));
  ok(Math.abs(line(r1, "stay:Roma").unit.amount - (190 * 0.75 + 5)) < 1e-9 && Math.abs(line(mid2, "stay:Roma").unit.amount - (190 + 5 * 2)) < 1e-9,
    "hotel: one traveler pays 75%; city tax x travelers / rooms is added to the room estimate");
  const r3 = run(budget({ travelers: 3, rooms: 2 }));
  ok(Math.abs(line(r3, "stay:Roma").unit.amount - (190 + 5 * 3 / 2)) < 1e-9 && line(r3, "stay:Roma").per === 2 && line(r3, "food:Roma").per === 3,
    "3 travelers in 2 rooms: tax 7.5 a room, hotel x 2 rooms, food x 3 people");
  ok(r1.perPerson.EUR === r1.total.EUR && mid2.perPerson.EUR === Math.round(mid2.total.EUR / 2) && mid2.perDay.EUR === Math.round(mid2.total.EUR / 14),
    "per person and per day"); }

// ---- tickets ----
{ const tickets = mid2.lines.filter((l) => l.kind === "stop");
  const names = tickets.map((l) => l.name);
  ok(J(names) === J(["Cenacolo Vinciano", "Castello Sforzesco", "Arena di Verona", "Palazzo Ducale", "Gallerie dell'Accademia",
    "Galleria degli Uffizi", "Galleria dell'Accademia", "Torre di Pisa", "Colosseo", "Pantheon", "Musei Vaticani"]), `paid tickets: ${names.join(", ")}`);
  ok(line(mid2, "stop:s1").unit.currency === "EUR" && line(mid2, "stop:s1").unit.amount === 15 && line(mid2, "stop:s1").sight === "lastSupper",
    "a well-known sight is priced in its own currency (Last Supper 15 EUR)");
  const roma = mid2.cities.find((c) => c.city === "Roma"), foro = ITALY.find((s) => s.name === "Foro Romano").id;
  ok(roma.free.includes(foro) && roma.free.length === 6, "Colosseum, Forum and Palatine is one ticket (the Forum is folded); 6 free or unknown in Roma");
  ok(line(mid2, "stop:s5").type === "monument" && Math.abs(line(mid2, "stop:s5").unit.amount - 20) < 1e-9, "Arena: a monument in a tier 4 country, 20 USD");
  ok(!line(mid2, "stop:s2") && mid2.cities[0].free.includes("s2"), "a church is free and folded (Duomo di Milano)");
  const paris = Budget.compute({ budget: budget() }, [stop("Palazzo Ducale", "Mantova", 45.1600, 10.7980)]);
  ok(!paris.lines.some((l) => l.kind === "stop"), "a name match far from the sight is not that sight (Palazzo Ducale in Mantova)"); }

// ---- the money rules ----
{ ok(mid2.estimated && mid2.yours === 0 && mid2.counted === mid2.lines.filter((l) => l.unit && l.unit.amount > 0).length, "all estimates: 0 of N lines are hers");
  ok(mid2.low.EUR === Math.round(mid2.total.EUR * 0.8) && mid2.high.EUR === Math.round(mid2.total.EUR * 1.2), "likely range: estimates plus or minus 20%");
  ok(mid2.main === "EUR" && mid2.second === "USD" && J(mid2.codes) === J(["EUR", "USD"]), "shown in EUR first, USD second");
  ok(Budget.roundAbout(1234, "EUR", budget()) === 1230 && Budget.roundAbout(123456, "JPY", { rates: { JPY: 160.79 } }) === 123000,
    "about: to 10, or to 1,000 where 1 USD buys 50 or more"); }

// ---- edited prices win ----
{ let b = Budget.setItem(budget(), "stay:Roma", { amount: 135, currency: "EUR" });
  b = Budget.setItem(b, "stop:s23", { amount: 16, currency: "EUR" });
  b = Budget.setItem(b, "food:Roma", { amount: 40, currency: "USD", qty: 5 });
  const k = Budget.nextOtherKey(b);
  b = Budget.setItem(b, k, { amount: 900, currency: "USD", label: "  Flights  " });
  const r = run(b), roma = line(r, "stay:Roma");
  ok(roma.tag === "yours" && roma.unit.amount === 135 && roma.totals.EUR === 135 * 3 && roma.estimate.currency === "USD",
    "her hotel price: tag yours, 135 EUR x 3 nights x 1 room; the estimate is still given for the sheet");
  ok(line(r, "food:Roma").qty === 5 && line(r, "food:Roma").qtyPlan === 4 && line(r, "food:Roma").totals.USD === 400, "her days (5) win over the plan's 4");
  ok(k === "other:1" && line(r, "other:1").label === "Flights" && line(r, "other:1").totals.USD === 900 && line(r, "other:1").per === 1,
    "an other cost: whole group, label trimmed");
  ok(r.yours === 4 && r.categories.other.USD === 900, "4 of the lines are hers");
  const comfort = run({ ...b, style: "comfort" }), three = run({ ...b, travelers: 3, rooms: 2 });
  ok(line(comfort, "stay:Roma").unit.amount === 135 && line(comfort, "stay:Milano").unit.amount > line(r, "stay:Milano").unit.amount,
    "a new style changes estimates, never her prices");
  ok(line(three, "stop:s23").totals.EUR === 48 && line(three, "stay:Roma").totals.EUR === 135 * 3 * 2, "her per-person price x 3 travelers; her room price x 2 rooms");
  { const est = r.lines.filter((l) => l.tag === "estimate").reduce((t, l) => t + l.totals.USD, 0), own = r.total.USD - est;
    ok(r.low.USD === own + Math.round(est * 0.8) && r.high.USD === own + Math.round(est * 1.2), "range: her prices fixed, only the estimated part moves"); }
  const back = run(Budget.removeItem(b, "stay:Roma"));
  ok(line(back, "stay:Roma").tag === "estimate", "Use the estimate: the item goes, the estimate is back");
  ok(Budget.setItem(b, "stay:Roma", { amount: -1, currency: "EUR" }) === null && Budget.setItem(b, "nope", { amount: 1, currency: "EUR" }) === null,
    "setItem refuses a bad amount or key"); }

// ---- no rate, no estimate ----
{ const r = run(budget({ rates: {} }));
  ok(r.main === "USD" && r.second === null && r.leftOut.USD === 0 && r.leftOut.EUR === r.lines.filter((l) => l.unit.currency === "USD").length,
    "no rate (first visit offline): shown in USD; shipped EUR sight prices use the table's dated reference rate");
  const typed = run(Budget.setItem(budget({ rates: {} }), "stay:Roma", { amount: 135, currency: "EUR" }));
  ok(typed.leftOut.USD === 1 && line(typed, "stay:Roma").totals.USD === null && line(typed, "stay:Roma").totals.EUR === 405,
    "...but a price she typed in EUR is never converted with it: left out of USD until there is a rate");
  const far = [stop("Colosseo", "Roma", 41.8902, 12.4922), stop("Louvre", "Paris", 48.8606, 2.3376, { country: "FR" })];
  const f = Budget.compute({ budget: budget() }, far), leg = f.lines.find((l) => l.kind === "leg");
  ok(leg.tag === "none" && leg.reason === "flight" && leg.km > 700 && leg.totals.EUR === null && f.leftOut.EUR === 1, "over 700 km: no estimate, probably a flight, left out");
  const w = Budget.compute({ budget: budget({ localCurrency: null }) }, [stop("Somewhere", "Lima", -12.04, -77.03, { country: "XX" })]);
  ok(w.cities[0].world && w.cities[0].tier === 3 && J(w.codes) === J(["USD"]) && w.main === "USD", "a country not in the table: world average, tier 3, home currency only"); }

// ---- nights without a plan ----
{ const dated = run(budget(), { ...ITRIP, days: undefined }), guess = run(budget(), { cityOrder: ORDER });
  const nights = (r) => r.lines.filter((l) => l.kind === "stay").reduce((t, l) => t + l.qty, 0);
  const days = (r) => r.lines.filter((l) => l.kind === "food").reduce((t, l) => t + l.qty, 0);
  ok(dated.source === "dates" && days(dated) === 14 && nights(dated) === 13, "dates, no plan: the suggested split, 14 days and 13 nights");
  ok(guess.source === "guess" && nights(guess) === days(guess) - 1 && line(guess, "stay:Roma").qtyGuess === true && guess.perDay === null,
    "no dates: suggested days, one night fewer, marked as a guess, no per day");
  const trip = { startDate: "2027-05-01", endDate: "2027-05-03", days: [{ date: "2027-05-01", city: "Roma" },
    { date: "2027-05-02", city: "Firenze", type: "dayTrip", host: "Roma" }, { date: "2027-05-03", city: "Roma" }] };
  const two = [stop("Colosseo", "Roma", 41.8902, 12.4922), stop("Uffizi", "Firenze", 43.7678, 11.2553)];
  const r = Budget.compute({ ...trip, budget: budget() }, two);
  ok(line(r, "stay:Roma").qty === 2 && line(r, "stay:Firenze").qty === 0 && line(r, "food:Firenze").qty === 1, "a day trip: the night is at the host's hotel"); }

// ---- Japan uses JPY ----
{ const JP = [stop("Senso-ji", "Tokyo", 35.7148, 139.7967, { country: "JP", ticket: "church" }), stop("Tokyo National Museum", "Tokyo", 35.7188, 139.7765, { country: "JP", ticket: "museum" }),
    stop("Meiji Jingu", "Tokyo", 35.6764, 139.6993, { country: "JP" }), stop("Fushimi Inari", "Kyoto", 34.9671, 135.7727, { country: "JP" }),
    stop("Kyoto National Museum", "Kyoto", 34.99, 135.7731, { country: "JP", ticket: "museum" }), stop("Kinkaku-ji", "Kyoto", 35.0394, 135.7292, { country: "JP" })];
  const d = Budget.defaults(JP);
  ok(J(d) === J({ travelers: 2, rooms: 1, style: "mid", homeCurrency: "USD", localCurrency: "JPY" }) && Budget.mainCountry(JP) === "JP", "defaults for Japan: JPY");
  const r = Budget.compute({ budget: { ...d, rates: { JPY: 160.79 }, items: {} } }, JP);
  ok(r.main === "JPY" && r.cities[0].tier === 3 && Math.abs(line(r, "stay:Tokyo").unit.amount - (110 + 2 * 2)) < 1e-9 && r.total.JPY > 50000,
    `Japan: tier 3, tax 2, total about ${Budget.roundAbout(r.total.JPY, "JPY", { rates: { JPY: 160.79 } })} JPY`);
  ok(Budget.frankfurterUrl({ ...d }) === "https://api.frankfurter.dev/v2/rates?base=USD&quotes=JPY" &&
    Budget.frankfurterUrl({ homeCurrency: "USD", localCurrency: "USD" }) === null, "one rates request (USD left out); none when there is nothing to ask"); }

// ---- exchange rates ----
{ const live = [{ date: "2026-12-07", base: "USD", quote: "ARS", rate: 1618.78 }, { date: "2026-12-07", base: "USD", quote: "COP", rate: 3514.12 },
    { date: "2026-12-07", base: "USD", quote: "EUR", rate: 0.92307 }, { date: "2026-12-07", base: "USD", quote: "USD", rate: 1 },
    { date: "2026-12-07", base: "EUR", quote: "GBP", rate: 0.85 }, { base: "USD", quote: "eur", rate: 2 }, { base: "USD", quote: "XYZ", rate: -1 },
    { base: "USD", quote: "ABC", rate: "1.2" }, { base: "USD", quote: "__proto__", rate: 3 }, null, "x"];
  const f = Budget.ratesFromFrankfurter(live);
  ok(J(f) === J({ rates: { ARS: 1618.78, COP: 3514.12, EUR: 0.92307 }, date: "2026-12-07" }), "Frankfurter v2 list: base USD rows only, finite rates above 0, USD left out");
  ok(Budget.ratesFromFrankfurter({ base: "USD", rates: { EUR: 0.9 } }) === null && Budget.ratesFromFrankfurter([]) === null && Budget.ratesFromFrankfurter(null) === null,
    "anything else (the old v1 object, empty, null): no rates");
  let b = budget({ rates: { EUR: 0.9 } });
  const mine = Budget.setPairRate(b, "EUR", "USD", 1.1);
  ok(mine.ok && Math.abs(mine.budget.rates.EUR - 1 / 1.1) < 1e-12 && mine.budget.rateManual.EUR === true && Math.abs(Budget.pairRate(mine.budget, "EUR", "USD") - 1.1) < 1e-12,
    "her rate 1 EUR = 1.10 USD sets rates.EUR and flags it");
  const merged = Budget.mergeRates(mine.budget, f);
  ok(Math.abs(merged.rates.EUR - 1 / 1.1) < 1e-12 && merged.rates.ARS === 1618.78 && merged.rateDate === "2026-12-07", "a fetch never replaces her rate");
  ok(Budget.mergeRates(Budget.useEcbRate(merged, "EUR"), f).rates.EUR === 0.92307 && J(Budget.neededCodes(merged)) === J([]) && J(Budget.neededCodes(Budget.useEcbRate(merged, "EUR"))) === J(["EUR"]),
    "Use the ECB rate clears her flag; the next fetch fills it");
  ok(Budget.ratesFromFrankfurter([{ base: "USD", quote: "VES", rate: 2e7 }, { base: "USD", quote: "XAU", rate: 5e-5 }]) === null &&
    J(Object.keys(Budget.mergeRates(budget(), { rates: { EUR: 0.9, VES: 1e8 } }).rates)) === J(["EUR"]) &&
    Budget.setPairRate(budget(), "EUR", "USD", 1e-9).reason === "bad" && Budget.setPairRate(budget(), "USD", "VES", 5e7).reason === "bad" &&
    Budget.setPairRate(budget({ homeCurrency: "GBP", rates: { GBP: 0.79 } }), "EUR", "GBP", 1e-8).reason === "bad",
    "security F1: rates outside 1e-4..1e7 per USD are refused when fetched, merged or typed (the computed rate too)");
  const gbp = budget({ homeCurrency: "GBP", rates: {} });
  ok(Budget.setPairRate(gbp, "EUR", "GBP", 0.85).reason === "needUsdRate" && Budget.setPairRate(gbp, "USD", "GBP", 0.79).budget.rates.GBP === 0.79 &&
    Budget.setPairRate(gbp, "EUR", "GBP", 0).reason === "bad", "home not USD and no rate: ask 1 USD = ? GBP first"); }

// ---- renames move keys (unifyCities), in one write ----
{ const R = [stop("Colosseo", "Roma", 41.8902, 12.4922), stop("Trevi", "Roma", 41.9009, 12.4833), stop("Pantheon", "Rome", 41.8986, 12.4769),
    stop("Navona", "Roma", 41.8992, 12.4731), stop("Uffizi", "Firenze", 43.7678, 11.2553)];
  const b = budget({ items: { "stay:Rome": { amount: 120, currency: "EUR" }, "food:Rome": { amount: 30, currency: "EUR" }, "food:Roma": { amount: 45, currency: "EUR" },
    "leg:Rome>Firenze": { amount: 20, currency: "EUR" }, "stop:s999": { amount: 9, currency: "EUR" } } });
  const u = Planner.unifyCities({ budget: b }, R);
  ok(u.changed && J(Object.keys(u.budget.items).sort()) === J(["food:Roma", "food:Rome", "leg:Roma>Firenze", "stay:Roma", "stop:s999"].sort()),
    `unifyCities moves stay:Rome and leg:Rome>Firenze to Roma: ${Object.keys(u.budget.items).join(", ")}`);
  ok(u.budget.items["food:Roma"].amount === 45 && u.budget.items["food:Rome"].amount === 30, "both priced: the one under the new name wins; the other is kept, unused");
  ok(Planner.unifyCities({ budget: u.budget }, u.stops).budget === undefined, "nothing left to move: no budget in the patch");
  const r = Budget.compute({ budget: u.budget }, u.stops);
  ok(line(r, "stay:Roma").tag === "yours" && line(r, "leg:Roma>Firenze").tag === "yours" && !r.lines.some((l) => l.key === "stop:s999"),
    "after the rename her prices are found; an orphan stop item is not shown or counted"); }

// ---- orphans: removed stops, cities and reordered legs ----
{ const two = [stop("Colosseo", "Roma", 41.8902, 12.4922), stop("Uffizi", "Firenze", 43.7678, 11.2553)];
  const b = budget({ items: { [`stop:${two[1].id}`]: { amount: 24, currency: "EUR" }, "stay:Firenze": { amount: 150, currency: "EUR" },
    "leg:Roma>Firenze": { amount: 30, currency: "EUR" } } });
  const all = Budget.compute({ budget: b }, two), gone = Budget.compute({ budget: b }, two.slice(0, 1));
  ok(line(all, `stop:${two[1].id}`).tag === "yours" && !gone.lines.some((l) => /Firenze/.test(l.key) || l.stopId === two[1].id) && gone.total.EUR < all.total.EUR,
    "a removed stop or city: its lines go, not counted");
  ok(Object.keys(b.items).length === 3, "...and its items are kept (compute never changes the budget), so Undo brings them back");
  const flipped = Budget.compute({ cityOrder: ["Firenze", "Roma"], budget: b }, two);
  ok(line(flipped, "leg:Firenze>Roma").tag === "estimate" && !line(flipped, "leg:Roma>Firenze") && line(all, "leg:Roma>Firenze").tag === "yours",
    "a new order gives new legs (estimates); her Roma>Firenze price stays saved for when the pair returns"); }

// ---- store.js: checked on read and save, still v: 1 ----
{ const m = new Map();
  const ls = { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  const ctx = vm.createContext({ localStorage: ls, window: {} });
  const Store = vm.runInContext(readFileSync(ROOT + "store.js", "utf8") + "\n;Store", ctx);
  const key = "italy-itinerary-trip:t1";
  m.set(key, J({ v: 1, id: "t1", name: "Italy", stops: ITALY }));
  const t = Store.loadTrip("t1");
  let b = Budget.setItem(budget({ rateDate: "2026-12-07", rateManual: { EUR: true } }), "stay:Roma", { amount: 135, currency: "EUR", qty: 4 });
  b = Budget.setItem(b, "other:1", { amount: 900, currency: "USD", label: "Flights" });
  ok(Store.updateTrip(t, { budget: b }).ok && isDeepStrictEqual(JSON.parse(J(Store.loadTrip("t1").budget)), b) && JSON.parse(m.get(key)).v === 1, "a good budget is saved and read back as it was; v: 1");
  ok(Store.updateTrip(t, { budget: "lots" }).ok && Store.loadTrip("t1").budget && Store.updateTrip(t, { budget: null }).ok && !("budget" in Store.loadTrip("t1")),
    "not an object: ignored; null clears it");
  const others = Object.fromEntries(Array.from({ length: 35 }, (_, i) => [`other:${i + 1}`, { amount: 1, currency: "USD", label: "x" }]));
  const raw = `{"v":1,"id":"t2","name":"","stops":[],"budget":{"travelers":0,"rooms":9,"style":"luxury","homeCurrency":"usd","localCurrency":"<b>",
    "rates":{"EUR":-1,"GBP":"1.2","USD":1,"ABC":2,"__proto__":{"polluted":1},"constructor":3},"rateDate":"2026-02-30","rateManual":{"EUR":"yes","GBP":true},
    "nested":{"a":1},"paidSoFar":12,
    "items":{"__proto__":{"amount":1,"currency":"EUR"},"constructor":{"amount":1,"currency":"EUR"},"stay:Roma":{"amount":135,"currency":"EUR","qty":99,"label":"x","paid":true,"evil":{"a":1}},
    "stop:":{"amount":1,"currency":"EUR"},"stop:s1":{"amount":-5,"currency":"EUR"},"stop:s2":{"amount":5,"currency":"eur"},"stop:s3":{"amount":"5","currency":"EUR"},
    "food:Roma":{"amount":1e12,"currency":"EUR"},"local:Roma":[1],"leg:Roma>":{"amount":1,"currency":"EUR"},"leg:Roma>Firenze":{"amount":30,"currency":"EUR","qty":2},
    "stay:${"x".repeat(121)}":{"amount":1,"currency":"EUR"},"other:0":{"amount":1,"currency":"USD"},"other:99":{"amount":1,"currency":"USD","label":"${"L".repeat(50)}"},
    ${J(others).slice(1, -1)}}}}`;
  m.set("italy-itinerary-trip:t2", raw);
  const got = Store.loadTrip("t2").budget;
  ok(got.travelers === 2 && got.rooms === 1 && got.style === "mid" && got.homeCurrency === "USD" && got.localCurrency === null,
    "bad settings fixed one by one: travelers 2, rooms 1, mid, USD, no local currency");
  ok(J(got.rates) === J({ ABC: 2 }) && !("rateDate" in got) && J(got.rateManual) === J({ GBP: true }) && got.paidSoFar === 12 && !("nested" in got),
    "rates: codes with a number above 0 only, USD and prototype names out; a bad date out; plain unknown fields kept");
  const keys = Object.keys(got.items);
  ok(J(got.items["stay:Roma"]) === J({ amount: 135, currency: "EUR", paid: true }) && J(got.items["leg:Roma>Firenze"]) === J({ amount: 30, currency: "EUR" }),
    "an item keeps amount, currency and plain extras (paid); qty out of range, a label off an other line and objects are dropped");
  ok(!keys.some((k) => ["__proto__", "constructor", "stop:", "stop:s1", "stop:s2", "stop:s3", "food:Roma", "local:Roma", "leg:Roma>", "other:0"].includes(k) || k.length > 160),
    "bad keys and bad items are left out, each on its own");
  ok(keys.filter((k) => k.startsWith("other:")).length === 30 && got.items["other:99"].label.length === 40, "at most 30 other costs; labels cut to 40");
  m.set("italy-itinerary-trip:t5", J({ v: 1, id: "t5", name: "", stops: [], budget: { rates: { EUR: 0.9, VES: 1e8, XAU: 1e-5, JPY: 1e7 },
    note: "x".repeat(200), flag: true, n: 3, items: { "stay:Roma": { amount: 1, currency: "EUR", memo: "long text", paid: true } } } }));
  { const b5 = Store.loadTrip("t5").budget;
    ok(J(b5.rates) === J({ EUR: 0.9, JPY: 1e7 }) && !("note" in b5) && b5.flag === true && b5.n === 3 && J(b5.items["stay:Roma"]) === J({ amount: 1, currency: "EUR", paid: true }),
      "security F1/F2: rates outside 1e-4..1e7 per USD dropped; unknown fields only booleans and numbers, never strings"); }
  ok(({}).polluted === undefined && vm.runInContext("({}).polluted", ctx) === undefined && !("polluted" in got.rates) && !("polluted" in got.items),
    "no prototype pollution");
  ok(Store.updateTrip(Store.loadTrip("t2"), { budget: { ...got, travelers: 3 } }).ok && Store.loadTrip("t2").budget.travelers === 3 &&
    Store.loadTrip("t2").stops.length === 0, "a patch is cleaned the same way and saved");
  const withTicket = Store.loadTrip("t1").stops;
  m.set("italy-itinerary-trip:t3", J({ v: 1, id: "t3", name: "", stops: [{ ...ITALY[0], ticket: "zoo" }, { ...ITALY[1], ticket: "church" }] }));
  ok(withTicket.find((s) => s.id === "s4").ticket === "monument" && !("ticket" in Store.loadTrip("t3").stops[0]) && Store.loadTrip("t3").stops[1].ticket === "church",
    "stop.ticket is kept when it is one of the four types, dropped otherwise");
  // A rename through the store: stops, days and budget keys in one write (as app.js unify()).
  m.set("italy-itinerary-trip:t4", J({ v: 1, id: "t4", name: "", stops: [stop("Colosseo", "Roma", 41.8902, 12.4922), stop("Trevi", "Roma", 41.9009, 12.4833),
    stop("Pantheon", "Rome", 41.8986, 12.4769)], budget: budget({ items: { "stay:Rome": { amount: 120, currency: "EUR" } } }) }));
  const t4 = Store.loadTrip("t4"), u = Planner.unifyCities(t4, t4.stops);
  let writes = 0; const set = ls.setItem; ls.setItem = (k, v) => { writes++; set(k, v); };
  ok(Store.saveStops(t4, u.stops, { budget: u.budget }).ok && writes === 1 && J(Object.keys(Store.loadTrip("t4").budget.items)) === J(["stay:Roma"]) &&
    Store.loadTrip("t4").stops.every((s) => s.city === "Roma"), "rename: stops and budget keys in one write");
  ls.setItem = set;
  // Size: the Italy trip with a fully priced budget stays small.
  const full = Object.fromEntries(mid2.lines.map((l) => [l.key, { amount: 123.45, currency: "EUR", ...(l.kind === "stay" ? { qty: 3 } : {}) }]));
  const bytes = J(budget({ rates: { EUR: 0.92307, GBP: 0.79 }, rateDate: "2026-12-07", items: full })).length, trip = m.get(key).length;
  ok(bytes < 4000, `size: every Italy line priced is ${bytes} bytes (${mid2.lines.length} lines); the trip without it is ${trip} bytes`);
  const worst = J({ items: Object.fromEntries(Array.from({ length: 1000 }, (_, i) => [`leg:${"a".repeat(78)}>${"b".repeat(73)}${i}`, { amount: 123456789.12, currency: "EUR", paid: true }])) }).length;
  ok(worst < 250000, `size: the worst stored budget (1,000 items, longest keys) is about ${Math.round(worst / 1024)} KB`); }

done();
