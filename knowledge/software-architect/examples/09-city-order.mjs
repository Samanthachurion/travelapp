// Tests the traveler's own city order and the long-leg flag in the REAL planner.js and store.js, in Node. No browser,
// no network. Design: docs/design/trips-and-days/ux.md Part E (E4 rules, E8 API); decision: docs/decisions.md
// 2026-12-07 "Cities in your own order". The owner's Italy trip as in 07-start-end.mjs.
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { ok, done, ROOT } from "../../_tools/app.mjs";

const Planner = createRequire(import.meta.url)(ROOT + "planner.js");
const J = (x) => JSON.stringify(x);
let n = 0;
const stop = (name, city, lat, lng, extra = {}) => ({ id: "s" + ++n, name, city, lat, lng, added: n, ...extra });
const many = (city, [lat, lng], count) => Array.from({ length: count }, (_, i) =>
  stop(`${city} sight ${i + 1}`, city, +(lat + ((i % 5) - 2) * 0.0013).toFixed(4), +(lng + (Math.floor(i / 5) - 2) * 0.0018).toFixed(4)));
const ITALY = [...many("Milano", [45.464, 9.19], 2), ...many("Roma", [41.9, 12.48], 30), ...many("Firenze", [43.77, 11.255], 12),
  stop("Sedico", "Sedico", 46.11, 12.10), stop("Belluno", "Belluno", 46.14, 12.22), ...many("Venezia", [45.437, 12.335], 5),
  ...many("Verona", [45.441, 10.995], 7), stop("Cinque Terre", "Riomaggiore", 44.1, 9.73), stop("Tower of Pisa", "Pisa", 43.723, 10.396),
  stop("Lleva una carta a san antonio", "Padova", 45.401, 11.881)];
const dates = { startDate: "2027-03-09", endDate: "2027-03-23" };
const mr = { ...dates, startCity: "Milano", endCity: "Roma" };
const order = (trip, stops = ITALY) => Planner.cityOrder(trip, stops).map((g) => g.city);
const AUTO = ["Milano", "Verona", "Sedico", "Venezia", "Riomaggiore", "Firenze", "Roma"];

// ---- RULES ----
ok(Planner.RULES.longLegKm === 250 && Planner.RULES.wholeDayLegKm === 120 && Planner.RULES.maxCityOrder === 60 && Planner.RULES.cityNameMax === 120,
  "RULES: long leg 250 km, 120 km into or out of a whole-day row; at most 60 names of 120 characters");

// ---- no manual order: as before ----
ok(J(order(mr)) === J(AUTO) && J(order({ ...mr, cityOrder: [] })) === J(AUTO), "no cityOrder (or an empty one): the automatic order");

// ---- flow A: Firenze up, past Cinque Terre ----
const up = Planner.moveCity(mr, ITALY, "Firenze", "up");
ok(up.blocked === null && up.position === 5 && up.count === 7 && J(up.names) === J(["Milano", "Verona", "Sedico", "Venezia", "Firenze", "Riomaggiore", "Roma"]),
  `moveCity Firenze up: position 5 of 7, names ${up.names?.join(" > ")}`);
const mine = { ...mr, cityOrder: up.names };
ok(J(order(mine)) === J(up.names), "cityOrder() follows the saved order");
ok(Planner.moveCity(mr, ITALY, "Pisa", "up").position === 5, "a row is found by any of its cities (Pisa moves the Firenze row)");
{ const sd = Planner.suggestDays(mine, ITALY), plan = Planner.planDays(mine, ITALY, sd);
  const seq = plan.days.map((d) => d.city).filter((c, i, a) => a.indexOf(c) === i);
  ok(J(sd.map((r) => r.city)) === J(up.names) && J(seq) === J(up.names), "suggestDays and planDays follow her order");
  const old = Planner.planDays(mine, ITALY, Planner.suggestDays(mr, ITALY));
  ok(J(old.days.map((d) => d.city).filter((c, i, a) => a.indexOf(c) === i)) === J(up.names), "a days-per-city list in the old order still plans in her order");
  // orderStale: a plan in the automatic order is stale once she reorders; a plan in her order is not.
  const autoPlan = Planner.planDays(mr, ITALY, Planner.suggestDays(mr, ITALY));
  ok(!Planner.orderStale({ ...mr, days: autoPlan.days }, ITALY) && Planner.orderStale({ ...mine, days: autoPlan.days }, ITALY),
    "orderStale: true once the middle differs from her order (start and end unchanged)");
  ok(!Planner.orderStale({ ...mine, days: plan.days }, ITALY), "orderStale: false for a plan made in her order");
  const short = plan.days.filter((d) => d.city !== "Venezia");
  ok(!Planner.orderStale({ ...mine, days: short }, ITALY), "orderStale: a row with no days is skipped");
  ok(!Planner.orderStale({ ...mr, days: plan.days }, ITALY), "orderStale after Reset (no cityOrder): only the ends are checked, as when a start city is cleared"); }

// ---- pins and edges ----
{ const m = (trip, name, dir) => { const r = Planner.moveCity(trip, ITALY, name, dir); return `${r.blocked}:${r.position}/${r.count}:${r.names === null}`; };
  ok(m(mr, "Verona", "up") === "start:2/7:true", "Verona can't go above Milano (the start): blocked start, nothing to save");
  ok(m(mr, "Firenze", "down") === "end:6/7:true", "Firenze can't go below Roma (the end): blocked end");
  ok(m(mr, "Milano", "down") === "start:1/7:true" && m(mr, "Roma", "up") === "end:7/7:true", "the start and end rows themselves never move");
  ok(m({}, "Milano", "up") === "edge:1/7:true" && m({}, "Roma", "down") === "edge:7/7:true", "no start or end: first up and last down are edges");
  ok(m(mr, "Napoli", "up") === "edge:0/7:true" && m(mr, "Verona", "sideways") === "edge:2/7:true", "an unknown row or direction: edge, nothing moves");
  // Start first and end last always win over the saved order.
  ok(J(order({ ...mr, cityOrder: ["Roma", "Firenze", "Milano", "Verona"] })) === J(["Milano", "Firenze", "Verona", "Sedico", "Venezia", "Riomaggiore", "Roma"]),
    "a saved order listing Roma first and Milano third: Milano still first and Roma last; Firenze, Verona in her order, the rest after the row before them");
  const sc = Planner.setCityOrder(mr, ITALY, ["Roma", "Firenze", "Milano", "Verona"]);
  ok(J(sc.cityOrder) === J(["Milano", "Firenze", "Verona", "Sedico", "Venezia", "Riomaggiore", "Roma"]), "setCityOrder: the cleaned order, pins in place, every row once"); }

// ---- round trip: only the start is pinned ----
{ const rt = { ...dates, startCity: "Milano", endCity: "Milano" };
  const auto = order(rt);
  ok(auto[0] === "Milano" && auto.at(-1) === "Verona", "round trip, automatic: Verona (nearest) last");
  const r = Planner.moveCity(rt, ITALY, "Verona", "up");
  ok(r.blocked === null && r.position === 6 && r.names.at(-1) !== "Verona", "round trip: the last row can move up (the app's guess, not a pin)");
  ok(Planner.moveCity(rt, ITALY, "Verona", "down").blocked === "edge", "…and down from last is an edge, not 'end'");
  const o = Planner.cityOrder({ ...rt, cityOrder: r.names }, ITALY);
  ok(o[0].start && o[0].end && J(o.map((g) => g.city)) === J(r.names), "round trip with her order: the start row keeps start and end; her order holds"); }

// ---- a new row, a gone row, merged rows, a renamed main city ----
{ const napoli = [stop("Pompeii", "Napoli", 40.85, 14.27), stop("Spaccanapoli", "Napoli", 40.849, 14.256), stop("Castel dell'Ovo", "Napoli", 40.828, 14.248)];
  const withNapoli = [...ITALY, ...napoli];
  const autoN = order(mr, withNapoli);
  const at = autoN.indexOf("Napoli"), before = autoN[at - 1];
  const got = order(mine, withNapoli);
  ok(got[got.indexOf(before) + 1] === "Napoli" && J(got.filter((c) => c !== "Napoli")) === J(up.names),
    `a new row (Napoli) goes right after the row before it in the automatic order (${before}); her order is kept: ${got.join(" > ")}`);
  // A partial list (the app always saves every row, but old or hand-made data may not): unlisted rows follow the row
  // before them in the automatic order (Milano > Verona > Venezia > Sedico > ...), so they trail Verona, and Milano is last.
  const partial = order({ ...dates, cityOrder: ["Verona", "Milano"] });
  ok(partial[0] === "Verona" && partial.at(-1) === "Milano" && partial[1] === "Venezia", `no start, a partial list: ${partial.join(" > ")}`);
  // Venezia's stops deleted: the row drops out; its name stays saved; Undo brings it back in place.
  const noVen = ITALY.filter((s) => s.city !== "Venezia" && s.city !== "Padova");
  ok(J(order(mine, noVen)) === J(up.names.filter((c) => c !== "Venezia")), "a row with no stops now drops out of the order");
  const moved = Planner.moveCity(mine, noVen, "Verona", "down");
  ok(J(moved.names) === J(["Milano", "Sedico", "Venezia", "Verona", "Firenze", "Riomaggiore", "Roma"]),
    `a move while Venezia is empty keeps its name, after the name before it in the saved order (Sedico): ${moved.names.join(" > ")}`);
  ok(J(order({ ...mine, cityOrder: moved.names })) === J(moved.names), "Undo of the delete: Venezia is back in that place");
  // Two saved names that are one row now (rows merged): the earlier place wins.
  const merged = order({ ...mr, cityOrder: ["Milano", "Belluno", "Verona", "Sedico", "Venezia", "Riomaggiore", "Firenze", "Roma"] });
  ok(J(merged) === J(["Milano", "Sedico", "Verona", "Venezia", "Riomaggiore", "Firenze", "Roma"]), "two names of one row (Belluno, then Sedico): the earlier place wins");
  // The row's main city changes (Belluno gets more stops than Sedico): the row keeps its place through its other name.
  const bel = [...ITALY, stop("Duomo di Belluno", "Belluno", 46.1405, 12.2165), stop("Piazza dei Martiri", "Belluno", 46.1395, 12.2175)];
  const swapped = Planner.cityOrder({ ...mr, cityOrder: ["Milano", "Sedico", "Verona", "Venezia", "Riomaggiore", "Firenze", "Roma"] }, bel);
  ok(swapped[1].city === "Belluno" && swapped[1].cities.join() === "Belluno,Sedico" && swapped[2].city === "Verona", "a row whose main city became Belluno keeps the place saved as Sedico");
  // unifyCities renames entries and keeps each once.
  const u = Planner.unifyCities({ cityOrder: ["Rome", "Firenze", "Roma"] }, [stop("Colosseum", "Roma", 41.8902, 12.4922), stop("Trevi", "Rome", 41.9009, 12.4833), stop("Pantheon", "Roma", 41.8986, 12.4769)]);
  ok(u.changed && J(u.cityOrder) === J(["Roma", "Firenze"]), "unify: Rome in the saved order becomes Roma, kept once; Firenze (no stops) left as it is");
  ok(!("cityOrder" in Planner.unifyCities({ cityOrder: ["Roma"] }, [stop("Colosseum", "Roma", 41.8902, 12.4922)])), "unify: an order that needs no rename is not in the result"); }

// ---- E2.C: the start changes after she ordered by hand ----
{ const t = { ...mine, startCity: "Venezia" };
  ok(J(order(t)) === J(["Venezia", "Milano", "Verona", "Sedico", "Firenze", "Riomaggiore", "Roma"]), "new start Venezia goes first; the old start Milano heads the middle; the rest keeps her order");
  ok(J(order({ ...mine, endCity: null })) === J(up.names), "end cleared (Any): the rows keep her order"); }

// ---- setCityOrder, resetCityOrder ----
{ ok(J(Planner.setCityOrder(mr, ITALY, [])) === J({ cityOrder: null }) && J(Planner.setCityOrder(mr, ITALY, [7, "", "x".repeat(121)])) === J({ cityOrder: null }),
    "setCityOrder with no usable name: { cityOrder: null }");
  ok(J(Planner.resetCityOrder(mine)) === J({ cityOrder: null }), "resetCityOrder: { cityOrder: null }");
  const many60 = Array.from({ length: 70 }, (_, i) => "Town " + i);
  const r = Planner.setCityOrder({ cityOrder: many60 }, ITALY, ["Roma", "Milano"]);
  ok(r.cityOrder.length === 60 && r.cityOrder.slice(-7).join() === "Roma,Milano,Verona,Venezia,Sedico,Firenze,Riomaggiore" && r.cityOrder.at(-8) === "Town 52",
    "at most 60 names: every row kept; names with no row (here saved before them) cut from the end");
  ok(AUTO.every((c) => r.cityOrder.includes(c)), "…and every current row is in it"); }

// ---- long legs ----
{ const legs = Planner.longLegs(mr, ITALY);
  ok(J(legs.map((l) => [l.from, l.to, l.reason])) === J([["Venezia", "Riomaggiore", "far"], ["Riomaggiore", "Firenze", "wholeDay"]]),
    `automatic order: ${legs.map((l) => `${l.from} > ${l.to} ${l.km} km ${l.reason}`).join("; ")}`);
  ok(legs[0].km > 250 && legs[0].km < 260 && legs[0].fromAt.lat === 45.437 && legs[0].toAt.lat === 44.1 && Number.isFinite(legs[1].toAt.lng), "km and the row centres (fromAt, toAt)");
  const mineLegs = Planner.longLegs(mine, ITALY);
  ok(J(mineLegs.map((l) => [l.from, l.to, l.reason])) === J([["Firenze", "Riomaggiore", "wholeDay"], ["Riomaggiore", "Roma", "far"]]),
    `her order: ${mineLegs.map((l) => `${l.from} > ${l.to} ${l.km} km ${l.reason}`).join("; ")}`);
  ok(Planner.longLegs({ ...dates, startCity: "Roma", endCity: "Roma" }, ITALY).every((l) => !(l.from !== "Roma" && l.to === "Roma")), "round trip: no leg back to the start");
  // A row with a day marked "day trip" or "night away" counts as whole-day: Firenze > Roma is about 230 km.
  const marked = { ...mr, days: [{ date: "2027-03-22", city: "Roma", type: "overnight" }] };
  ok(!Planner.longLegs(mr, ITALY).some((l) => l.to === "Roma") && Planner.longLegs(marked, ITALY).some((l) => l.from === "Firenze" && l.to === "Roma" && l.reason === "wholeDay"),
    "a row with a night away counts as whole-day (Firenze > Roma, about 230 km)");
  ok(Planner.longLegs({}, []).length === 0 && Planner.longLegs({}, [ITALY[0]]).length === 0, "no stops, or one row: no legs"); }

// ---- store.js: cityOrder checked like startCity ----
{ const m = new Map();
  const ls = { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  const Store = vm.runInContext(readFileSync(ROOT + "store.js", "utf8") + "\n;Store", vm.createContext({ localStorage: ls, window: {} }));
  m.set("italy-itinerary-trip:t1", J({ v: 1, id: "t1", name: "Italy", stops: ITALY.slice(0, 3) }));
  const t = Store.loadTrip("t1");
  ok(Store.updateTrip(t, { cityOrder: up.names }).ok && J(Store.loadTrip("t1").cityOrder) === J(up.names) && JSON.parse(m.get("italy-itinerary-trip:t1")).v === 1,
    "saved and read back; format stays v: 1");
  ok(Store.updateTrip(t, { cityOrder: ["Roma", 7, "", "x".repeat(121), "Roma", "Milano", null] }).ok && J(Store.loadTrip("t1").cityOrder) === J(["Roma", "Milano"]),
    "bad names left out, each name once");
  ok(Store.updateTrip(t, { cityOrder: Array.from({ length: 75 }, (_, i) => "T" + i) }).ok && Store.loadTrip("t1").cityOrder.length === 60, "at most 60");
  ok(Store.updateTrip(t, { cityOrder: "Roma" }).ok && Store.loadTrip("t1").cityOrder.length === 60, "not a list: ignored");
  ok(Store.updateTrip(t, { cityOrder: null }).ok && !("cityOrder" in Store.loadTrip("t1")), "null clears it");
  ok(Store.updateTrip(t, { cityOrder: ["Roma"] }).ok && Store.updateTrip(t, { cityOrder: [3] }).ok && !("cityOrder" in Store.loadTrip("t1")), "a list with no good name clears it");
  ok(Store.saveStops(t, ITALY.slice(0, 3), { cityOrder: ["Firenze", "Roma"] }).ok && J(Store.loadTrip("t1").cityOrder) === J(["Firenze", "Roma"]) &&
    Store.loadTrip("t1").stops.length === 3, "saveStops with a cityOrder patch: one write (unify)");
  m.set("italy-itinerary-trip:t2", J({ v: 1, id: "t2", name: "", stops: ITALY.slice(0, 2), cityOrder: { evil: 1 } }));
  m.set("italy-itinerary-trip:t3", J({ v: 1, id: "t3", name: "", stops: ITALY.slice(0, 2), cityOrder: ["Roma", { x: 1 }, "<img>"] }));
  ok(!("cityOrder" in Store.loadTrip("t2")) && Store.loadTrip("t2").stops.length === 2 && J(Store.loadTrip("t3").cityOrder) === J(["Roma", "<img>"]),
    "on read: a cityOrder of the wrong type is left out, bad names dropped, stops kept (names are data: the UI escapes them)"); }

done();
