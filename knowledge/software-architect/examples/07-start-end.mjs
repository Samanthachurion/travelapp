// Tests the start and end city in the REAL planner.js (ux.md Part D: trip.startCity, trip.endCity) in Node.
// No browser, no network. The owner's Italy trip (59 places) in its cities, with rough stand-in coordinates placed in
// the right towns (as 04-planner.mjs); Sedico and Belluno at their real places (as 05-suggestions.mjs).
import { createRequire } from "node:module";
import { ok, done, ROOT } from "../../_tools/app.mjs";

const Planner = createRequire(import.meta.url)(ROOT + "planner.js");
const J = (x) => JSON.stringify(x);
let n = 0;
const stop = (name, city, lat, lng, extra = {}) => ({ id: "s" + ++n, name, city, lat, lng, added: n, ...extra });
// count stops spread in a small square around a centre (about 150 m apart), named "<city> 1..count".
const many = (city, [lat, lng], count) => Array.from({ length: count }, (_, i) =>
  stop(`${city} sight ${i + 1}`, city, +(lat + ((i % 5) - 2) * 0.0013).toFixed(4), +(lng + (Math.floor(i / 5) - 2) * 0.0018).toFixed(4)));

// The order they were added in the owner's list: Milano first, Roma and Firenze mixed through it.
const ITALY = [...many("Milano", [45.464, 9.19], 2), ...many("Roma", [41.9, 12.48], 30), ...many("Firenze", [43.77, 11.255], 12),
  stop("Sedico", "Sedico", 46.11, 12.10), stop("Belluno", "Belluno", 46.14, 12.22), ...many("Venezia", [45.437, 12.335], 5),
  ...many("Verona", [45.441, 10.995], 7), stop("Cinque Terre", "Riomaggiore", 44.1, 9.73), stop("Tower of Pisa", "Pisa", 43.723, 10.396),
  stop("Lleva una carta a san antonio", "Padova", 45.401, 11.881)];
ok(ITALY.length === 61, "the owner's trip: 61 places in 11 towns (59 from the list, plus Sedico and Belluno as two)");
const dates = { startDate: "2027-03-09", endDate: "2027-03-23" };   // 15 days
const order = (trip) => Planner.cityOrder(trip, ITALY).map((g) => g.city);
const rows = (trip) => Planner.suggestDays(trip, ITALY);

// ---- neither: today's order (from the first place added) ----
{ const o = Planner.cityOrder(dates, ITALY);
  ok(o[0].city === "Milano" && o.every((g) => !g.start && !g.end), `no start or end: today's order, ${o.map((g) => g.city).join(" > ")}`);
  ok(J(rows(dates).map((r) => r.city)) === J(o.map((g) => g.city)), "the setup rows follow the same order"); }

// ---- Milano to Roma ----
const mr = { ...dates, startCity: "Milano", endCity: "Roma" };
{ const o = Planner.cityOrder(mr, ITALY);
  console.log("  Milano to Roma: " + o.map((g) => g.cities.join("+")).join(" > "));
  ok(o[0].city === "Milano" && o[0].start && o.at(-1).city === "Roma" && o.at(-1).end, "start Milano, end Roma: Milano first, Roma last");
  // The shortest straight-line path between the two ends (nearest-next, untangled): the Belluno area from Verona on
  // the way to Venezia, then across to Cinque Terre and down through Firenze. Plain nearest-next doubled back
  // (Milano > Sedico > Venezia > Verona > Riomaggiore, 985 km against 952).
  ok(J(o.map((g) => g.city)) === J(["Milano", "Verona", "Sedico", "Venezia", "Riomaggiore", "Firenze", "Roma"]),
    "in between: Verona, the Belluno area, Venezia (with Padova), Cinque Terre, Firenze (with Pisa); no doubling back");
  ok(o.find((g) => g.city === "Firenze").cities.join() === "Firenze,Pisa" && o.find((g) => g.city === "Venezia").cities.join() === "Venezia,Padova" &&
    o.find((g) => g.city === "Sedico").cities.join() === "Sedico,Belluno",
    "satellite towns stay with their base (Pisa with Firenze, Padova with Venezia); Sedico and Belluno stay one place");
  const sd = rows(mr);
  ok(sd[0].city === "Milano" && sd.at(-1).city === "Roma" && sd.reduce((t, r) => t + r.days, 0) === 15, "suggestDays: same order, the 15 days shared out");
  const plan = Planner.planDays(mr, ITALY, sd);
  ok(plan.days[0].city === "Milano" && plan.days.at(-1).city === "Roma" && plan.days.length === 15, "planDays: day 1 in Milano, the last day in Roma");
  ok(Object.keys(plan.assign).length === ITALY.length && plan.orderConflicts.length === 0, "every place gets a day; no conflicts");
  ok(plan.load[plan.days[0].date] <= Planner.RULES.halfDayMin + 60, "the first (arrival) day in Milano is a short day");
  // A setup list made in another order (before the cities were chosen) still plans Milano first and Roma last.
  const old = Planner.planDays(mr, ITALY, rows(dates));
  ok(old.days[0].city === "Milano" && old.days.at(-1).city === "Roma", "a days-per-city list in the old order still follows start and end");
  ok(!Planner.orderStale({ ...mr, days: plan.days }, ITALY), "orderStale: false for a plan that fits");
  ok(Planner.orderStale({ ...dates, days: plan.days, startCity: "Roma" }, ITALY) && Planner.orderStale({ ...dates, days: plan.days, endCity: "Venezia" }, ITALY),
    "orderStale: true when the plan doesn't start in the start city or end in the end city");
  ok(!Planner.orderStale(mr, ITALY) && !Planner.orderStale({ ...mr, days: [] }, ITALY), "orderStale: false without a plan"); }

// ---- a name in another form, a name with no stops, a satellite town ----
ok(order({ startCity: "MILANO", endCity: "Venezia" })[0] === "Milano", "startCity matched with case and accents aside (MILANO)");
ok(Planner.matchCity({}, ITALY, "Milan") === null, "Milan (another spelling, no stops under it) is not guessed: the selects offer the trip's own names");
ok(Planner.matchCity(mr, ITALY, "milano") === "Milano" && Planner.matchCity(mr, ITALY, "Belluno") === "Sedico" && Planner.matchCity(mr, ITALY, "Napoli") === null,
  "matchCity: milano is Milano; Belluno is in the Sedico area group; Napoli has no places (null)");
ok(J(order({ startCity: "Napoli", endCity: "Torino" })) === J(order({})), "a start or end with no places now is ignored (today's order)");
ok(order({ startCity: "Pisa" })[0] === "Firenze", "start in Pisa (a satellite town): its base, Firenze, comes first");

// ---- end only ----
{ const o = order({ endCity: "Roma" });
  ok(o.at(-1) === "Roma" && o.length === 7 && o[0] === "Sedico", `end only: Roma last (${o.join(" > ")})`);
  const o2 = order({ startCity: "Venezia" });
  ok(o2[0] === "Venezia" && o2.length === 7 && o2.at(-1) === "Roma", `start only: Venezia first, then nearest-next (${o2.join(" > ")})`); }

// ---- round trip: Milano to Milano ----
{ const rt = { ...dates, startCity: "Milano", endCity: "Milano" };
  const o = Planner.cityOrder(rt, ITALY);
  console.log("  round trip from Milano: " + o.map((g) => g.city).join(" > "));
  ok(o[0].city === "Milano" && o[0].start && o[0].end && o.filter((g) => g.start || g.end).length === 1, "round trip: Milano first, one group marked start and end");
  ok(o.at(-1).city === "Verona", "round trip: the city nearest Milano (Verona) is last, so the way back is short");
  const plan = Planner.planDays(rt, ITALY, rows(rt));
  ok(plan.days[0].city === "Milano" && plan.days.at(-1).city === "Verona" && plan.days.filter((d) => d.city === "Milano").length >= 1 &&
    plan.days.findLastIndex((d) => d.city === "Milano") < plan.days.findIndex((d) => d.city !== "Milano"), "round trip plan: Milano's days are one block, at the start");
  ok(!Planner.orderStale({ ...rt, days: plan.days }, ITALY), "round trip: a fitting plan is not stale"); }

// ---- fixed times never move; a conflict with the order is reported ----
{ const fixed = ITALY.map((s) => (s.name === "Roma sight 1" ? { ...s, day: "2027-03-10", time: "10:00" } : s));
  const plan = Planner.planDays(mr, fixed, rows(mr));
  const c = plan.orderConflicts;
  ok(plan.assign[fixed.find((s) => s.name === "Roma sight 1").id] === "2027-03-10", "a Roma stop fixed on day 2 stays on day 2");
  ok(c.length === 1 && c[0].stopId === fixed.find((s) => s.name === "Roma sight 1").id && c[0].date === "2027-03-10" && c[0].city === "Roma" &&
    c[0].dayCity === plan.days[1].city && c[0].dayCity !== "Roma" && c[0].fixed === true, `orderConflicts names it: Roma stop on ${c[0]?.date}, a ${c[0]?.dayCity} day`);
  ok(plan.days[0].city === "Milano" && plan.days.at(-1).city === "Roma", "the order is still Milano first, Roma last");
  const keep = ITALY.map((s) => (s.name === "Firenze sight 1" ? { ...s, day: "2027-03-22", keepDay: true } : s));
  const p2 = Planner.planDays(mr, keep, rows(mr));
  ok(p2.orderConflicts.length === 1 && p2.orderConflicts[0].fixed === false && p2.assign[keep.find((s) => s.name === "Firenze sight 1").id] === "2027-03-22",
    "a 'Keep on this day' stop on a Roma day stays and is reported (fixed: false)");
  const ok2 = ITALY.map((s) => (s.name === "Milano sight 1" ? { ...s, day: "2027-03-09", time: "18:00" } : s));
  ok(Planner.planDays(mr, ok2, rows(mr)).orderConflicts.length === 0, "a Milano stop fixed on day 1 (a Milano day) is no conflict"); }

// ---- a two-city trip and a one-city trip ----
{ const two = [stop("A", "Roma", 41.9, 12.48), stop("B", "Firenze", 43.77, 11.255)];
  ok(Planner.cityOrder({ startCity: "Firenze" }, two).map((g) => g.city).join() === "Firenze,Roma", "two cities, start Firenze: Firenze, Roma");
  ok(Planner.cityOrder({ endCity: "Firenze" }, two).map((g) => g.city).join() === "Roma,Firenze", "two cities, end Firenze: Roma, Firenze");
  ok(Planner.cityOrder({ startCity: "Roma", endCity: "Roma" }, [two[0]]).map((g) => g.city).join() === "Roma", "one city, round trip: just that city");
  ok(Planner.cityOrder({ startCity: "Roma" }, []).length === 0 && !Planner.orderStale({ startCity: "Roma" }, []), "no stops: nothing to order, never stale"); }

done();
