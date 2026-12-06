// Tests the REAL planner.js suggestions (Planner.suggest / applySuggestion; recommendations.md rules A-G, ux.md Part C)
// and the new stored fields in store.js, in Node. No browser, no network.
// The owner's Italy list is the one in 04-planner.mjs, with Belluno added and real coordinates (checked 2026-12-06 on
// OpenStreetMap, rounded) for the places the rules hinge on: Sedico, Belluno, the two duplicate pairs and their
// look-alikes (Trevi, Porta Leoni, St Peter's Basilica and Square).
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { ok, done, ROOT } from "../../_tools/app.mjs";

const Planner = createRequire(import.meta.url)(ROOT + "planner.js");
const LIST = readFileSync(ROOT + "knowledge/travel-planner/examples/04-owners-italy-list.txt", "utf8");
const J = (x) => JSON.stringify(x);
let n = 0;
const stop = (name, city, lat, lng, extra = {}) => ({ id: "s" + ++n, name, city, lat, lng, added: n, ...extra });
const hoursOn = (days, [oh, om] = [9, 0], [ch, cm] = [18, 0]) => ({ periods: days.map((day) => ({ open: { day, hour: oh, minute: om }, close: { day, hour: ch, minute: cm } })) });
const kinds = (list) => list.map((s) => s.kind);
const opt = (s, id) => s?.options.find((o) => o.id === id);
const SCENARIOS = [];   // every case below is also run through "every option applies and undoes" at the end

// ---- Sedico and Belluno: one area ----
const km = (a, b) => { const r = Math.PI / 180, h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)); };
const SEDICO = { lat: 46.11, lng: 12.1 }, BELLUNO = { lat: 46.14, lng: 12.22 };
ok(km(SEDICO, BELLUNO) > 9 && km(SEDICO, BELLUNO) < 11 && km(SEDICO, BELLUNO) < Planner.RULES.areaKm, `Sedico-Belluno is ${km(SEDICO, BELLUNO).toFixed(1)} km in a straight line (12 km by road): inside the 15 km area rule`);
{ const g = Planner.suggestDays({}, [stop("Sedico", "Sedico", 46.11, 12.1), stop("Belluno", "Belluno", 46.14, 12.22)]);
  ok(g.length === 1 && g[0].cities.join() === "Sedico,Belluno", "Sedico and Belluno at real coordinates are one group (one day, never two)"); }

// ---- the owner's Italy list ----
const ROMA = [41.9, 12.48], FI = [43.77, 11.255], VE = [45.437, 12.335], VR = [45.441, 10.995], MI = [45.46, 9.18];
const near = ([la, ln], dla, dln) => [+(la + dla).toFixed(4), +(ln + dln).toFixed(4)];
const ITALY = [
  ["Naviglio Grande", "Milano", ...near(MI, -0.008, -0.005)],
  ["Gesù e Maria, Rome", "Roma", ...near(ROMA, 0.008, 0.0)], ["Basilica di Sant'Andrea della Valle", "Roma", ...near(ROMA, -0.004, -0.007)],
  ["La covelli leather factory", "Firenze", ...near(FI, 0.003, 0.002)], ["Ponte Sisto", "Roma", ...near(ROMA, -0.007, -0.01)],
  ["Mouth of Truth", "Roma", ...near(ROMA, -0.012, 0.001)], ["Tiber Island", "Roma", ...near(ROMA, -0.009, -0.003)],
  ["Saint Peter’s Basilica", "Roma", ...near(ROMA, 0.002, -0.026)], ["Church of the Most Holy Name of Jesus", "Roma", ...near(ROMA, -0.004, -0.0)],
  ["Basilica of Saint Mary of Minerva", "Roma", ...near(ROMA, -0.002, -0.003)], ["Venchi", "Roma", ...near(ROMA, 0.001, 0.001)],
  ["Giolitti", "Roma", ...near(ROMA, 0.001, -0.002)], ["Campo de' Fiori", "Roma", ...near(ROMA, -0.005, -0.008)],
  ["Piazzale Michelangelo", "Firenze", ...near(FI, -0.008, 0.01)], ["Ponte Vecchio", "Firenze", ...near(FI, -0.002, -0.002)],
  ["Uffizi Galleries", "Firenze", ...near(FI, -0.001, 0.0)], ["Piazza della Signoria", "Firenze", ...near(FI, 0.0, 0.0)],
  ["Piazza Venezia", "Roma", ...near(ROMA, -0.004, 0.003)], ["Risoelatte Duomo", "Milano", ...near(MI, 0.004, 0.01)],
  ["Sedico", "Sedico", 46.11, 12.1],
  ["Bridge of Sighs", "Venezia", ...near(VE, -0.003, 0.006)], ["Doge's Palace", "Venezia", ...near(VE, -0.003, 0.005)],
  ["Piazza San Marco", "Venezia", ...near(VE, -0.003, 0.003)], ["Saint Mark's Basilica", "Venezia", ...near(VE, -0.003, 0.004)],
  ["Ponte di Rialto", "Venezia", ...near(VE, 0.001, 0.0)],
  ["Piazza dei Signori", "Verona", ...near(VR, 0.002, 0.003)], ["Porta Borsari", "Verona", ...near(VR, 0.0, -0.003)],
  ["Porta Leoni", "Verona", ...near(VR, -0.002, 0.004)], ["Portoni Borsari Verona", "Verona", ...near(VR, -0.003, -0.002)],
  ["Casa di Giulietta", "Verona", ...near(VR, -0.001, 0.003)], ["Piazza delle Erbe", "Verona", ...near(VR, 0.001, 0.002)],
  ["Arena di Verona", "Verona", ...near(VR, -0.002, 0.0)],
  ["Statue of Michelangelo Buonarroti", "Firenze", ...near(FI, -0.001, 0.001)], ["Giotto's Bell Tower", "Firenze", ...near(FI, 0.003, 0.001)],
  ["Roman Forum", "Roma", ...near(ROMA, -0.007, 0.006)], ["Cinque Terre", "Riomaggiore", 44.1, 9.73],
  ["Spanish Steps", "Roma", ...near(ROMA, 0.006, 0.003)], ["Vicus Caprarius - The Water City", "Roma", ...near(ROMA, 0.001, 0.003)],
  ["Vicolo del Puttarello, 25", "Roma", ...near(ROMA, 0.001, 0.0035)], ["Chiesa di Sant'Ignazio di Loyola", "Roma", ...near(ROMA, -0.001, -0.0)],
  ["McDonald’s", "Roma", ...near(ROMA, 0.005, 0.003)],
  ["Cathedral of Santa Maria del Fiore", "Firenze", ...near(FI, 0.003, 0.0)], ["David", "Firenze", ...near(FI, 0.007, 0.003)],
  ["Bottega del Giglio", "Firenze", ...near(FI, 0.002, -0.003)],
  ["Knights of Malta Keyhole", "Roma", ...near(ROMA, -0.017, -0.002)], ["The Orange Trees Garden", "Roma", ...near(ROMA, -0.016, -0.003)],
  ["Gianicolo", "Roma", ...near(ROMA, -0.008, -0.018)], ["Passetto di Borgo", "Roma", ...near(ROMA, 0.003, -0.02)],
  ["Palatine Hill", "Roma", ...near(ROMA, -0.011, 0.006)], ["Tower of Pisa", "Pisa", 43.723, 10.396],
  ["Piazza Navona", "Roma", ...near(ROMA, -0.001, -0.007)], ["Pantheon", "Roma", ...near(ROMA, -0.001, -0.003)],
  ["Saint Peter's Square", "Roma", ...near(ROMA, 0.002, -0.023)], ["Basilica of Santa Maria in Trastevere", "Roma", ...near(ROMA, -0.011, -0.01)],
  ["Lleva una carta a san antonio", "Padova", 45.401, 11.881], ["Monument to Victor Emmanuel II", "Roma", ...near(ROMA, -0.005, 0.004)],
  ["Papal Basilica of Saint Mary Major", "Roma", ...near(ROMA, -0.002, 0.018)], ["Piazza del Popolo", "Roma", ...near(ROMA, 0.011, -0.004)],
  ["Trevi Fountain", "Roma", ...near(ROMA, 0.001, 0.003)], ["Colosseum", "Roma", ...near(ROMA, -0.01, 0.012)],
];
const REAL = { // name -> [lat, lng, extra]
  "Sedico": [46.11, 12.1], "Belluno": [46.14, 12.22],
  "Vicus Caprarius - The Water City": [41.9011, 12.484, { placeId: "ChIJvicus", formatted: "Vicolo del Puttarello, 25, 00187 Roma RM, Italy" }],
  "Vicolo del Puttarello, 25": [41.9012, 12.4842, { formatted: "Vicolo del Puttarello, 25, 00187 Roma RM, Italy" }],
  "Trevi Fountain": [41.9009, 12.4833, { formatted: "Piazza di Trevi, 00187 Roma RM, Italy" }],
  "Porta Borsari": [45.4425, 10.9961], "Portoni Borsari Verona": [45.44255, 10.99625], "Porta Leoni": [45.4404, 11.0003],
  "Saint Peter’s Basilica": [41.9022, 12.4539], "Saint Peter's Square": [41.9022, 12.4572],
};
ITALY.splice(ITALY.findIndex(([nm]) => nm === "Sedico") + 1, 0, ["Belluno", "Belluno", 46.14, 12.22]);
ok(ITALY.every(([name]) => LIST.includes(name)), `Italy: all ${ITALY.length} places are names from the owner's list (Belluno included)`);
const italy = ITALY.map(([name, city, lat, lng]) => (REAL[name] ? stop(name, city, REAL[name][0], REAL[name][1], REAL[name][2]) : stop(name, city, lat, lng)));
const id = (name) => italy.find((s) => s.name === name).id;
Object.assign(italy.find((s) => s.name === "Colosseum"), { day: "2027-03-18", time: "10:00" });   // a booked slot (Thursday)
const trip0 = { id: "italy", startDate: "2027-03-08", endDate: "2027-03-21" };
const plan = Planner.planDays(trip0, italy, Planner.suggestDays(trip0, italy));
const trip = { ...trip0, days: plan.days }, stops = Planner.applyPlan(italy, plan);
const before = J({ trip, stops });
const sugg = Planner.suggest(trip, stops, plan);
SCENARIOS.push(["Italy", trip, stops]);
const order = ["fixedClosed", "cityOver", "farTown", "closedAll", "dayFull", "duplicate", "farApart"];
ok(kinds(sugg).every((k, i, a) => !i || order.indexOf(a[i - 1]) <= order.indexOf(k)), `Italy: suggestions come in Wren's rank order (${[...new Set(kinds(sugg))].join(", ")})`);
ok(sugg.every((s) => s.id && s.kind && s.severity && s.where && s.options.length >= 1 && s.options.length <= 3 && s.options[0].primary === true &&
  s.options.slice(1).every((o) => !o.primary) && s.options.every((o) => o.id && o.apply && typeof o.apply.type === "string")),
  "shape: { id, kind, where, severity, options: 1 to 3, the first primary, each with an apply description }");
ok(J(JSON.parse(J(sugg))) === J(sugg), "shape: suggestions are plain data (survive JSON)");

// A. Firenze is short of days: "Use Belluno's day" first.
const fo = sugg.find((s) => s.kind === "cityOver" && s.where.city === "Firenze");
ok(fo && fo.params.needed === 3 && fo.params.given === 2 && fo.where.date === plan.days.find((d) => d.city === "Firenze").date, "A: Firenze needs about 3 days and has 2; the card sits on Firenze's first day");
const use = opt(fo, "useDay");
ok(use && use.primary && use.params.donorCities.join() === "Sedico,Belluno" && use.hint.unplanned.join() === "Sedico,Belluno" && use.hint.costDays === 0,
  "A: button 1 gives the Belluno-area day to Firenze; its hint names Sedico and Belluno for Unplanned");
ok(!opt(fo, "addDay"), "A: 'Add a day' is not offered: it would move the booked Colosseum day (a later day)");
const un = opt(fo, "unplan");
ok(un && fo.options.indexOf(un) === 1 && un.hint.unplanned.length === un.apply.stopIds.length && un.apply.stopIds.every((x) => italy.find((s) => s.id === x).city !== "Roma"),
  `A: button 2 moves the ${un?.hint.unplanned.length} lowest-priority Firenze stops (${un?.hint.unplanned.join(", ")}), shops first`);
ok(!un.hint.unplanned.includes("Tower of Pisa"), "A: the Tower of Pisa is not picked as 'farthest': Pisa is why that day trip exists");
{ const r = Planner.applySuggestion(trip, stops, fo, "useDay");
  const fDays = r.trip.days.filter((d) => d.city === "Firenze").map((d) => d.date);
  const moved = r.stops.filter((s) => J(s) !== J(stops.find((x) => x.id === s.id)));
  ok(r.ok && fDays.length === 3 && r.unplanned.join() === [id("Sedico"), id("Belluno")].join() && !("day" in r.stops.find((s) => s.name === "Sedico")),
    "A applied: Firenze has 3 days, Sedico and Belluno are Unplanned (and reported)");
  ok(moved.every((s) => ["Firenze", "Pisa", "Sedico", "Belluno"].includes(s.city)) && r.trip.days.filter((d) => d.city !== "Firenze").every((d) => trip.days.some((x) => J(x) === J(d))),
    "A applied: only Firenze's days are re-split; every other day and stop is untouched");
  ok(!Planner.suggest(r.trip, r.stops).some((s) => s.kind === "cityOver" && s.where.city === "Firenze"), "A applied: Firenze is no longer short of days");
  ok(J(r.undo) === before, "A: the undo snapshot is the plan exactly as it was"); }

// C. The Belluno area is a far town: a day trip from Venezia, about 2 h each way.
const town = sugg.find((s) => s.kind === "farTown");
ok(sugg.filter((s) => s.kind === "farTown").length === 1 && town.params.towns.join() === "Sedico,Belluno" && town.params.host === "Venezia" && town.params.h === 2,
  `C: one far-town card, the Belluno area from Venezia, about ${town?.params.h} h each way (${town?.params.km} km); Milan's arrival day is not one`);
ok(J(town.options.map((o) => o.id)) === J(["dayTrip", "unplan", "overnight"]) && opt(town, "unplan").hint.frees === "Firenze" && opt(town, "overnight").hint.costDays === 1,
  "C: day trip first; with Firenze short, 'Move to Unplanned' second and it frees the day for Firenze; overnight costs about 1 day; no 'Add to Venezia's day'");
{ const r = Planner.applySuggestion(trip, stops, town, "dayTrip");
  const d = r.trip.days.find((x) => x.date === town.where.date);
  ok(r.ok && d.type === "dayTrip" && d.host === "Venezia" && d.eachWayMin === 120 && J(r.stops) === J(stops), "C applied: the day is a day trip from Venezia (stops unchanged, the day was already next to Venezia)");
  ok(!Planner.suggest(r.trip, r.stops).some((s) => s.kind === "farTown"), "C applied: the card does not come back for a day the traveler marked");
  const o = Planner.applySuggestion(trip, stops, town, "overnight");
  ok(o.ok && o.trip.days.find((x) => x.date === town.where.date).type === "overnight", "C: 'Stay a night' marks the day overnight");
  // Plan my days again: the mark stays on the town's day, so the card stays gone.
  for (const [label, x] of [["day trip", r], ["overnight", o]]) {
    const p2 = Planner.planDays(x.trip, x.stops, Planner.suggestDays(x.trip, x.stops));
    const t2 = { ...x.trip, days: p2.days }, s2 = Planner.applyPlan(x.stops, p2);
    const d2 = p2.days.find((dd) => dd.type);
    ok(d2 && d2.city === town.where.city && d2.type === x.trip.days.find((dd) => dd.type).type && p2.days.filter((dd) => dd.type).length === 1 &&
      !Planner.suggest(t2, s2).some((s) => s.kind === "farTown"), `C, then Plan my days: the ${label} mark is kept and the far-town card does not come back`);
  } }
// C skips the trip's first and last day (confirmed): the traveler arrives or leaves there anyway.
{ const ve = [0, 1, 2].map((i) => stop("Campo " + i, "Venezia", 45.437 + i * 0.002, 12.335)), bl = [stop("Sedico", "Sedico", 46.11, 12.1), stop("Belluno", "Belluno", 46.14, 12.22)];
  const at = (cities) => { const days = cities.map((city, i) => ({ date: `2027-03-${String(8 + i).padStart(2, "0")}`, city }));
    const t = { startDate: days[0].date, endDate: days.at(-1).date, days };
    const st = [...ve.map((s) => ({ ...s, day: days.find((d) => d.city === "Venezia").date })), ...bl.map((s) => ({ ...s, day: days.find((d) => d.city === "Sedico").date }))];
    return Planner.suggest(t, st).filter((s) => s.kind === "farTown").length; };
  ok(at(["Venezia", "Sedico", "Venezia"]) === 1 && at(["Venezia", "Venezia", "Sedico"]) === 0 && at(["Sedico", "Venezia", "Venezia"]) === 0,
    "C: the Belluno-area day mid-trip gets the card; as the trip's first or last day it does not"); }
// Rule 8: a satellite town's stop is never the 'farthest' one on a packed day, and does not pull the day's centre.
{ const fi = [["Piazza della Signoria", 43.7696, 11.2558], ["Ponte Vecchio", 43.768, 11.2531], ["Duomo", 43.7731, 11.256], ["Santa Croce", 43.7686, 11.2623],
    ["Mercato Centrale", 43.7764, 11.2531], ["Uffizi", 43.7678, 11.2553], ["Palazzo Pitti", 43.7652, 11.25], ["Piazzale Michelangelo", 43.7629, 11.265]].map(([nm, la, ln]) => stop(nm, "Firenze", la, ln, { day: "2027-03-09" }));
  const pisa = stop("Tower of Pisa", "Pisa", 43.723, 10.396, { day: "2027-03-09" });
  const t = { startDate: "2027-03-08", endDate: "2027-03-10", days: ["Firenze", "Firenze", "Firenze"].map((city, i) => ({ date: `2027-03-${String(8 + i).padStart(2, "0")}`, city })) };
  const full = Planner.suggest(t, [...fi, pisa]).find((s) => s.kind === "dayFull");
  ok(full && opt(full, "unplan")?.params.stop === "Piazzale Michelangelo", `rule 8: on a packed Firenze day the farthest Florence stop goes, not the Tower of Pisa (${opt(full, "unplan")?.params.stop})`); }

// B. The Colosseum day is packed; the Ancient Rome bundle and the booking never move.
const colDay = sugg.find((s) => s.kind === "dayFull" && s.where.date === "2027-03-18");
const ancient = [id("Colosseum"), id("Roman Forum"), id("Palatine Hill")];
ok(colDay && colDay.params.hours >= 9 && colDay.options.every((o) => !ancient.includes(o.apply.stopId) && !(o.apply.stopIds || []).some((x) => ancient.includes(x))),
  `B: the Colosseum day is packed (about ${colDay?.params.hours} h); no option touches Colosseum, Forum or Palatine`);
ok(opt(colDay, "unplan")?.params.stop === "Tiber Island" || opt(colDay, "moveToDay"), `B: the stop to move is a non-Ancient-Rome one (${colDay?.options.map((o) => o.params.stop).join(", ")})`);
{ const mustStops = stops.map((s) => (s.day === "2027-03-18" ? { ...s, must: true } : s));
  const c = Planner.suggest(trip, mustStops).find((s) => s.kind === "dayFull" && s.where.date === "2027-03-18");
  ok(c && c.options.length === 0 || !c?.options.some((o) => o.id === "unplan" || o.id === "moveToDay"), "B: when every stop of the day is must-see, nothing offers to move one"); }
const r17 = sugg.find((s) => s.kind === "dayFull" && s.where.date === "2027-03-17");
{ const r = Planner.applySuggestion(trip, stops, r17, "moveToDay");
  const m = r.stops.find((s) => s.id === r17.options[0].apply.stopId);
  ok(r17.options[0].id === "moveToDay" && r.ok && m.day === "2027-03-16" && r.stops.filter((s) => s.day !== stops.find((x) => x.id === s.id).day).length === 1,
    `B: a packed Rome day passes its first stop (${m?.name}) to the day before, which has room; nothing else moves`); }

// G. The two duplicates, and the look-alikes that are not.
const dups = sugg.filter((s) => s.kind === "duplicate");
const pairOf = (s) => s.where.stopIds.map((x) => italy.find((y) => y.id === x).name).sort().join(" = ");
ok(J(dups.map(pairOf).sort()) === J(["Porta Borsari = Portoni Borsari Verona", "Vicolo del Puttarello, 25 = Vicus Caprarius - The Water City"]),
  `G: exactly the two duplicates are found (${dups.map(pairOf).join("; ")}); not St Peter's Basilica/Square, not Porta Borsari/Leoni, not Trevi`);
const vicus = dups.find((s) => pairOf(s).includes("Vicus"));
ok(opt(vicus, "merge").params.name === "Vicus Caprarius - The Water City" && vicus.options[0].id === "merge" && opt(vicus, "keepBoth"),
  "G: merge keeps Vicus Caprarius (it has the place id; the address-style name loses); Keep both is offered");
{ const st = stops.map((s) => (s.name === "Vicolo del Puttarello, 25" ? { ...s, note: "Ticket at the door", visitMin: 45 } : s));
  const r = Planner.applySuggestion(trip, st, vicus, "merge");
  const kept = r.stops.find((s) => s.name.startsWith("Vicus"));
  ok(r.ok && r.stops.length === st.length - 1 && r.removed.join() === id("Vicolo del Puttarello, 25") && kept.note === "Ticket at the door" && kept.visitMin === 45,
    "G merge: the other stop leaves the trip; its note and visit time are copied to the one kept");
  const kb = Planner.applySuggestion(trip, stops, vicus, "keepBoth");
  ok(kb.ok && !Planner.suggest(kb.trip, kb.stops).some((s) => s.id === vicus.id) && !Planner.suggest(Planner.showHidden(kb.trip), kb.stops).some((s) => s.id === vicus.id) &&
    Planner.hiddenSuggestions(kb.trip, kb.stops).every((s) => s.id !== vicus.id), "G Keep both: never asked again, even after 'Show hidden'"); }
{ const a = stop("Uffizi", "Firenze", 43.7678, 11.2553, { placeId: "P1", day: "2027-03-09", time: "09:00" }), b = stop("Galleria degli Uffizi", "Firenze", 43.768, 11.2556, { placeId: "P1", day: "2027-03-09", time: "15:00" });
  const g = Planner.suggest({}, [a, b]);
  ok(g.length === 1 && g[0].kind === "duplicate" && J(g[0].options.map((o) => o.id)) === J(["keepBoth"]) && g[0].params.bothFixed, "G: same place id, both with a fixed time: only 'Keep both'");
  const c = stop("Colosseo", "Roma", 41.8902, 12.4922, { placeId: "PC" }), d = stop("Colosseo - Parco archeologico", "Roma", 41.8903, 12.4923, { day: "2027-03-09", time: "10:00" });
  const t = { startDate: "2027-03-09", endDate: "2027-03-09", days: [{ date: "2027-03-09", city: "Roma" }] };
  const gd = Planner.suggest(t, [c, d]).find((s) => s.kind === "duplicate");
  ok(gd && opt(gd, "merge").apply.keep === d.id, "G: a booked stop wins the merge, even over one with a place id");
  SCENARIOS.push(["fixed duplicate", t, [c, d]], ["no dates", {}, [a, b]]); }

// "Not now" hides a card until that problem changes; "Show hidden" brings it back.
{ const r = Planner.applySuggestion(trip, stops, fo, "notNow");
  ok(r.ok && r.trip.dismissed.join() === fo.id && J(r.stops) === J(stops) && !Planner.suggest(r.trip, r.stops).some((s) => s.id === fo.id), "Not now: hides the card and changes no stop");
  ok(Planner.hiddenSuggestions(r.trip, r.stops).map((s) => s.id).join() === fo.id, "Not now: hiddenSuggestions lists it (for 'Show 1 hidden suggestion')");
  ok(Planner.suggest(Planner.showHidden(r.trip), r.stops).some((s) => s.id === fo.id), "Show hidden: the card comes back");
  ok(Planner.suggest(trip, stops, plan, undefined, [fo.id]).every((s) => s.id !== fo.id), "suggest(..., dismissed): extra ids are hidden too");
  const fd = plan.days.find((d) => d.city === "Firenze").date;
  const more = stops.concat(["Palazzo Pitti", "Galleria dell'Accademia", "Basilica di Santa Croce", "Giardino di Boboli"].map((nm, i) => stop(nm, "Firenze", 43.765 + i * 0.003, 11.25, { day: fd })));
  const changed = Planner.suggest(r.trip, more).find((s) => s.kind === "cityOver" && s.where.city === "Firenze");
  ok(changed && changed.params.needed > fo.params.needed && changed.id !== fo.id, `Not now: when the problem changes (Firenze now needs ${changed?.params.needed}), the card comes back with a new id`);
  const moved = stops.map((s) => (s.name === "Ponte di Rialto" ? { ...s, day: plan.days.find((d) => d.city === "Venezia").date } : s));
  ok(!Planner.suggest(r.trip, moved).some((s) => s.id === fo.id || (s.kind === "cityOver" && s.where.city === "Firenze")), "Not now: a change elsewhere in the plan does not bring it back"); }

// ---- E. a booked stop outside its hours ----
{ const col = stops.find((s) => s.name === "Colosseum");
  const late = new Map([[col.id, hoursOn([0, 1, 2, 3, 4, 5, 6], [10, 30], [19, 0])]]);
  const e = Planner.suggest(trip, stops, plan, late).find((s) => s.kind === "fixedClosed");
  ok(e && Planner.suggest(trip, stops, plan, late)[0].id === e.id, "E: a booking problem ranks first");
  ok(J(e.options.map((o) => o.id)) === J(["setTime", "checkHours"]) && opt(e, "setTime").params.time === "10:30", "E: booked 10:00, opens 10:30: 'Change time to 10:30' first, then 'Check the hours'");
  const r = Planner.applySuggestion(trip, stops, e, "setTime", late);
  ok(r.ok && r.stops.find((s) => s.id === col.id).time === "10:30" && r.stops.find((s) => s.id === col.id).day === "2027-03-18", "E applied: same day, new time");
  const chk = Planner.applySuggestion(trip, stops, e, "checkHours", late);
  ok(chk.ok && J({ trip: chk.trip, stops: chk.stops }) === before, "E: 'Check the hours' changes nothing (the UI opens the link)");
  const thuClosed = new Map([[col.id, hoursOn([0, 1, 2, 3, 5, 6])]]);
  const e2 = Planner.suggest(trip, stops, plan, thuClosed).find((s) => s.kind === "fixedClosed");
  ok(J(e2.options.map((o) => o.id)) === J(["checkHours", "unpin"]) && opt(e2, "unpin").apply.to === "2027-03-17" && opt(e2, "unpin").hint.ticket,
    "E: closed on the booked Thursday: 'Check the hours' first, 'Unpin and move to Wed' (nearest open day; ties go earlier) last, with the ticket hint");
  const u = Planner.applySuggestion(trip, stops, e2, "unpin", thuClosed);
  const cu = u.stops.find((s) => s.id === col.id);
  ok(u.ok && cu.day === "2027-03-17" && !("time" in cu), "E unpin: the time is cleared and the stop moves to the nearest open day");
  SCENARIOS.push(["Italy, late opening", trip, stops, late], ["Italy, closed Thursday", trip, stops, thuClosed]); }

// ---- D. closed on every day the city has ----
{ const t0 = { startDate: "2027-03-08", endDate: "2027-03-10" };   // Mon, Tue, Wed
  const st = [stop("Museo Nacional de Antropología", "Ciudad de México", 19.426, -99.1863), stop("Bosque de Chapultepec", "Ciudad de México", 19.4204, -99.1819),
    stop("Teotihuacan", "San Juan Teotihuacán", 19.6925, -98.8438), stop("Palacio de Bellas Artes", "Ciudad de México", 19.4352, -99.1412),
    stop("Zócalo", "Ciudad de México", 19.4326, -99.1332), stop("Templo Mayor", "Ciudad de México", 19.4347, -99.1312)];
  const p = Planner.planDays(t0, st, { "Ciudad de México": 1, "San Juan Teotihuacán": 2 });
  const t = { ...t0, days: p.days }, ps = Planner.applyPlan(st, p);
  const h = new Map([[st[0].id, hoursOn([2, 3, 4, 5, 6, 0])]]);       // the museum: closed Mondays, and the city has only Monday
  const d = Planner.suggest(t, ps, p, h).find((s) => s.kind === "closedAll");
  ok(d && d.params.stop === st[0].name && J(d.options.map((o) => o.id)) === J(["addOpenDay", "unplan", "keep"]) && opt(d, "addOpenDay").params.date === "2027-03-09",
    "D: closed every day you are in Mexico City: 'Add Tue 9, it's open', 'Move to Unplanned', 'Keep it, I'll check'");
  const r = Planner.applySuggestion(t, ps, d, "addOpenDay", h);
  ok(r.ok && r.trip.endDate === "2027-03-11" && r.trip.days.map((x) => x.city).join() === "Ciudad de México,Ciudad de México,San Juan Teotihuacán,San Juan Teotihuacán" &&
    r.stops.find((s) => s.id === st[0].id).day === "2027-03-09" && r.stops.filter((s) => s.city !== "Ciudad de México").every((s) => s.day > "2027-03-09"),
    "D applied: a day is added after Mexico City, the later days shift by one, the end date moves, the museum is on the new Tuesday");
  const k = Planner.applySuggestion(t, ps, d, "keep", h);
  ok(k.ok && !Planner.suggest(k.trip, k.stops, null, h).some((s) => s.kind === "closedAll"), "D 'Keep it, I'll check' hides the card");
  ok(!Planner.suggest(t, ps, p).some((s) => s.kind === "closedAll" || s.kind === "fixedClosed"), "D and E need hours: without them, no card");
  SCENARIOS.push(["Mexico City", t, ps, h]); }

// ---- F. far apart, and A with a donor that has a spare day ----
{ const t0 = { startDate: "2027-03-08", endDate: "2027-03-11" };
  const st = [stop("Trevi Fountain", "Roma", 41.9009, 12.4833), stop("Pantheon", "Roma", 41.8986, 12.4769), stop("Piazza Navona", "Roma", 41.8992, 12.4731),
    stop("Piazza di Spagna", "Roma", 41.9058, 12.4823), stop("Basilica di San Paolo fuori le Mura", "Roma", 41.8587, 12.4768),
    stop("Musei Capitolini", "Roma", 41.8929, 12.4826), stop("Ostia Antica", "Roma", 41.7556, 12.2919)];
  const days = [{ date: "2027-03-08", city: "Roma" }, { date: "2027-03-09", city: "Roma" }, { date: "2027-03-10", city: "Roma" }, { date: "2027-03-11", city: "Roma" }];
  const t = { ...t0, days };
  const ps = st.map((s, i) => ({ ...s, day: i === 4 ? "2027-03-09" : i < 4 ? "2027-03-09" : i === 5 ? "2027-03-10" : "2027-03-11" }));
  const f = Planner.suggest(t, ps).filter((s) => s.kind === "farApart");
  const sp = f.find((s) => s.where.stopIds.includes(st[4].id));
  ok(sp && sp.params.min > 20 && opt(sp, "transit"), `F: San Paolo is a ${sp?.params.min} min walk from its neighbour: a far-apart card with 'Take transit'`);
  const r = Planner.applySuggestion(t, ps, sp, "transit");
  ok(r.ok && Planner.isTransit(r.trip, ...sp.where.stopIds) && !Planner.suggest(r.trip, r.stops).some((s) => s.id === sp.id) &&
    Planner.suggest(Planner.showHidden(r.trip), r.stops).every((s) => s.id !== sp.id), "F transit: the leg is marked transit and the card goes (also after 'Show hidden')");
  const w = Planner.setTransit(r.trip, ...sp.where.stopIds, false);
  ok(!Planner.isTransit(w, ...sp.where.stopIds) && Planner.suggest(w, r.stops).some((s) => s.id === sp.id), "F 'Walk instead': the leg is a walk again and the card is back");
  SCENARIOS.push(["Rome far apart", t, ps]);
  // A with a spare-day donor: Venice has 3 days for 3 stops, Florence 1 day for 14.
  const ve = [0, 1, 2].map((i) => stop("Campo " + i, "Venezia", 45.437 + i * 0.002, 12.335));
  const fi = Array.from({ length: 14 }, (_, i) => stop("Chiesa " + i, "Firenze", 43.77 + (i % 5) * 0.002, 11.25 + Math.floor(i / 5) * 0.003));
  const t2 = { startDate: "2027-03-08", endDate: "2027-03-12", days: ["Venezia", "Venezia", "Venezia", "Firenze", "Firenze"].map((city, i) => ({ date: `2027-03-${String(8 + i).padStart(2, "0")}`, city })) };
  const p2 = Planner.planDays(t2, [...ve, ...fi], { Venezia: 3, Firenze: 2 });
  const s2 = Planner.applyPlan([...ve, ...fi], p2);
  const a = Planner.suggest(t2, s2).find((s) => s.kind === "cityOver");
  ok(a && a.where.city === "Firenze" && opt(a, "useDay")?.params.donor === "Venezia" && opt(a, "useDay").hint.unplanned.length === 0 && opt(a, "addDay")?.params.endDate === "2027-03-13",
    "A: Venezia can spare a day (no stop lost); 'Add a day' offered with the new end date (no booking after Firenze)");
  const g = Planner.applySuggestion(t2, s2, a, "useDay");
  ok(g.ok && g.trip.days.map((d) => d.city).join() === "Venezia,Venezia,Firenze,Firenze,Firenze" && g.unplanned.length === 0 &&
    ve.every((v) => ["2027-03-08", "2027-03-09"].includes(g.stops.find((s) => s.id === v.id).day)), "A applied: Venezia's stops fit its 2 days, Firenze gets 3");
  const ad = Planner.applySuggestion(t2, s2, a, "addDay");
  ok(ad.ok && ad.trip.endDate === "2027-03-13" && ad.trip.days.length === 6 && ad.trip.days.at(-1).city === "Firenze", "A 'Add a day': the trip ends one day later and Firenze has 3 days");
  SCENARIOS.push(["Venice donor", t2, s2]); }

// ---- every option of every card applies, and Undo gives back identical data ----
{ let count = 0, bad = [];
  for (const [label, t, st, h] of SCENARIOS) {
    const inJ = J({ t, st });
    const all = Planner.suggest(t, st, null, h).concat(Planner.hiddenSuggestions(t, st, null, h));
    for (const s of all) for (const oid of [...s.options.map((o) => o.id), "notNow"]) {
      const r = Planner.applySuggestion(t, st, s, oid, h);
      count++;
      const booked = st.filter((x) => /^\d\d:\d\d$/.test(x.time) || x.keepDay);
      const own = s.options.find((o) => o.id === oid)?.apply;
      const kept = booked.every((b) => [own?.stopId, own?.drop].includes(b.id) || J([b.day, b.time]) === J([r.stops.find((x) => x.id === b.id)?.day, r.stops.find((x) => x.id === b.id)?.time]));
      if (!r.ok || J({ t: r.undo.trip, st: r.undo.stops }) !== inJ || J({ t, st }) !== inJ || !kept || (r.trip.days && r.trip.days.length !== Planner.tripDates(r.trip).length))
        bad.push(`${label}: ${s.id} / ${oid}`);
    }
  }
  ok(count > 40 && bad.length === 0, `all ${count} options (and Not now) apply, keep every booking, keep one day per date, and undo to identical data${bad.length ? ": " + bad.join("; ") : ""}`); }
ok(!Planner.applySuggestion(trip, stops, { id: "x", options: [] }, "nope").ok && !Planner.applySuggestion(trip, stops, fo, "missing").ok && !Planner.applySuggestion(null, stops, fo, "useDay").ok,
  "applySuggestion: an unknown option or a bad suggestion changes nothing (ok: false)");
{ const shifting = { ...fo, options: [{ id: "x", apply: { type: "addDay", city: "Firenze", after: 5 } }] };   // would shift the booked Colosseum
  const r = Planner.applySuggestion(trip, stops, shifting, "x");
  ok(!r.ok && J({ trip: r.trip, stops: r.stops }) === before, "applySuggestion refuses anything that would move a booked stop (a stale or forged card)"); }

// ---- determinism and purity ----
ok(J(Planner.suggest(trip, stops, plan)) === J(sugg) && J(Planner.suggest(trip, [...stops].reverse(), null)) === J(sugg), "determinism: same input, in any order, gives the same suggestions");
ok(J({ trip, stops }) === before, "pure: suggest and applySuggestion never change their inputs");
ok(Planner.suggest(null, stops).length === 0 && Planner.suggest({}, []).length === 0 && Planner.suggest({ startDate: "2027-03-08", endDate: "2027-03-21" }, italy).every((s) => s.kind === "duplicate"),
  "no trip, no stops, or no saved plan: only duplicates (the other rules need a finished plan)");
ok(J(Planner.tripPatch({ startDate: "2027-03-08" })) === J({ startDate: "2027-03-08", endDate: null, days: null, dismissed: null }), "tripPatch: what Store.updateTrip needs, null clears");

// ---- store.js: the new fields are checked as untrusted ----
{ const m = new Map(), ls = { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  const Store = vm.runInContext(readFileSync(ROOT + "store.js", "utf8") + "\n;Store", vm.createContext({ localStorage: ls, window: {} }));
  m.set("italy-itinerary-trip:t1", J({ v: 1, id: "t1", name: "T", stops: [{ id: "a", name: "A", city: "Roma", lat: 41.9, lng: 12.5, must: true }, { id: "b", name: "B", city: "Roma", lat: 41.9, lng: 12.5, must: "yes" }],
    days: [{ date: "2027-03-08", city: "Belluno", type: "dayTrip", host: "Venezia", eachWayMin: 120 }, { date: "2027-03-09", city: "X", type: "party", host: "Y" }, { date: "2027-03-10", city: "Z", type: "overnight", eachWayMin: -5 }],
    dismissed: ["over:Firenze:2:3", 5, "", "keep:a-b"] }));
  const t = Store.loadTrip("t1");
  ok(t.stops[0].must === true && !("must" in t.stops[1]), "store: must: true is kept; any other value is dropped (the stop stays)");
  ok(J(t.days) === J([{ date: "2027-03-08", city: "Belluno", type: "dayTrip", host: "Venezia", eachWayMin: 120 }, { date: "2027-03-09", city: "X" }, { date: "2027-03-10", city: "Z", type: "overnight" }]),
    "store: day type dayTrip/overnight with host and eachWayMin are checked; bad values are dropped");
  ok(J(t.dismissed) === J(["over:Firenze:2:3", "keep:a-b"]), "store: dismissed keeps only non-empty strings");
  ok(Store.updateTrip(t, { dismissed: Array.from({ length: 250 }, (_, i) => "x" + i) }).ok && Store.loadTrip("t1").dismissed.length === 200 && Store.loadTrip("t1").dismissed[0] === "x50",
    "store: dismissed is capped at the newest 200");
  ok(Store.updateTrip(t, { dismissed: null }).ok && !("dismissed" in Store.loadTrip("t1")) && JSON.parse(m.get("italy-itinerary-trip:t1")).v === 1, "store: null clears dismissed; the format stays v: 1"); }

done();
