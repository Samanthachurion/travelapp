// Tests the REAL planner.js (Phase 1 day-by-day plan, docs/design/trips-and-days/phase1-contract.md) in Node.
// No browser, no network. Coordinates are rough stand-ins placed in the right cities, not real lookups.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { ok, done, ROOT } from "../../_tools/app.mjs";

const SRC = readFileSync(ROOT + "planner.js", "utf8");
const Planner = createRequire(import.meta.url)(ROOT + "planner.js");
const LIST = readFileSync(ROOT + "knowledge/travel-planner/examples/04-owners-italy-list.txt", "utf8");

// Opening hours in the Places (New) shape: open on the given weekdays (0 = Sunday), from..to.
const hoursOn = (days, [oh, om] = [9, 0], [ch, cm] = [18, 0]) => ({ fetched: "2026-12-05",
  periods: days.map((day) => ({ open: { day, hour: oh, minute: om }, close: { day, hour: ch, minute: cm } })) });
const wd = (date) => new Date(date + "T00:00:00Z").getUTCDay();
const byId = (stops) => Object.fromEntries(stops.map((s) => [s.id, s]));
let n = 0;
const stop = (name, city, lat, lng, extra = {}) => ({ id: "s" + ++n, name, city, lat, lng, added: n, ...extra });

// ---- the basics ----
ok(Planner.tripDates({ startDate: "2027-03-08", endDate: "2027-03-10" }).join() === "2027-03-08,2027-03-09,2027-03-10", "tripDates: every date from start to end");
ok(Planner.tripDates({ startDate: "2028-02-28", endDate: "2028-03-01" }).length === 3 && Planner.tripDates({ startDate: "2027-03-28", endDate: "2027-03-29" }).length === 2, "tripDates: leap day and a clock change don't add or lose a day");
ok([{}, { startDate: "2027-03-10" }, { startDate: "2027-03-10", endDate: "2027-03-09" }, { startDate: "2027-02-30", endDate: "2027-03-02" }, null]
  .every((t) => Planner.tripDates(t).length === 0), "tripDates: empty without two valid dates in order");
const a = { lat: 41.9, lng: 12.5 }, b1 = { lat: 41.9 + 1 / 111.2, lng: 12.5 }, b2 = { lat: 41.9 + 2 / 111.2, lng: 12.5 };
ok(Planner.walkMinutes(a, b1) === 16 && Planner.walkMinutes(a, a) === 0 && Planner.walkMinutes(a, {}) === 0, "walkMinutes: 1 km is about 16 min (x1.3 at 4.8 km/h); missing coordinates give 0");
const b13 = { lat: 41.9 + 1.3 / 111.2, lng: 12.5 };
ok(!Planner.farApart(a, b1) && Planner.farApart(a, b13) && Planner.walkMinutes(a, b13) === 21 && Planner.farApart(a, b2), "farApart: 16 min is fine; over 20 min (1.3 km, 21 min) is far apart");
const v = (name) => Planner.visitMinutes({ name });
ok(v("Colosseum") === 120 && v("Roman Forum") === 60 && v("Palatine Hill") === 60 && v("Saint Peter’s Basilica") === 90 &&
  v("Saint Peter's Square") === 30 && v("Cathedral of Santa Maria del Fiore") === 60 && v("Tower of Pisa") === 120 &&
  v("Cinque Terre") === 360 && v("McDonald’s") === 30 && v("Trattoria da Mario") === 30 && v("Catedral Metropolitana") === 30 &&
  v("Uffizi Galleries") === 240 && v("Senso-ji") === 60, "visitMinutes: the reviewed table (Colosseum 2 h, St Peter's 1.5 h, meals 30 min, Cinque Terre a whole day)");

// ---- isOpenOn / isOpenAt ----
const uffizi = hoursOn([0, 2, 3, 4, 5, 6], [8, 15], [18, 30]);          // closed Mondays
ok(Planner.isOpenOn(uffizi, "2027-03-08") === false && Planner.isOpenOn(uffizi, "2027-03-09") === true, "isOpenOn: Uffizi closed Monday, open Tuesday");
ok([undefined, null, {}, { periods: [] }, { periods: [{ open: { day: 9 } }] }].every((e) => Planner.isOpenOn(e, "2027-03-08") === null) && Planner.isOpenOn(uffizi, "2027-3-8") === null, "isOpenOn: no or unreadable hours, or a bad date, is unknown (null)");
ok(Planner.isOpenOn({ periods: [{ open: { day: 0, hour: 0, minute: 0 } }] }, "2027-03-08") === true, "isOpenOn: a period with no close is open 24 hours");
ok(Planner.isOpenAt(uffizi, "2027-03-09", "10:00") === true && Planner.isOpenAt(uffizi, "2027-03-09", "07:00") === false &&
  Planner.isOpenAt(uffizi, "2027-03-09", "18:30") === false && Planner.isOpenAt(uffizi, "2027-03-08", "10:00") === false, "isOpenAt: open 8:15-18:30 Tue, closed before, at closing time and on Monday");
const late = { periods: [{ open: { day: 6, hour: 22, minute: 0 }, close: { day: 0, hour: 2, minute: 0 } }] };
ok(Planner.isOpenAt(late, "2027-03-14", "01:00") === true && Planner.isOpenAt(late, "2027-03-13", "23:00") === true && Planner.isOpenAt(late, "2027-03-14", "03:00") === false, "isOpenAt: Saturday night to Sunday 2:00 wraps the week");
ok(Planner.isOpenAt(undefined, "2027-03-09", "10:00") === null && Planner.isOpenAt(uffizi, "2027-03-09", "25:00") === null && Planner.isOpenAt(uffizi, "bad", "10:00") === null, "isOpenAt: unknown hours, a bad time or a bad date is null");

// ---- the owner's Italy list ----
// [name as in the owner's list, city, lat, lng]. Each name is checked against the list file.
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
ok(ITALY.every(([name]) => LIST.includes(name)), `Italy: all ${ITALY.length} test places are names from the owner's list`);

const trip = { startDate: "2027-03-08", endDate: "2027-03-21" };   // Mon 8 to Sun 21 March: 14 days
const italy = ITALY.map(([name, city, lat, lng]) => stop(name, city, lat, lng));
const id = (name) => italy.find((s) => s.name === name).id;
italy.find((s) => s.name === "Colosseum").day = "2027-03-18";   // a Rome day (Rome is 17-21 March)
italy.find((s) => s.name === "Colosseum").time = "10:00";            // a booked slot
const sugg = Planner.suggestDays(trip, italy);
const cities = new Set(italy.map((s) => s.city));
const groupOf = (city) => sugg.find((g) => g.cities.includes(city));
ok(sugg.reduce((t, c) => t + c.days, 0) === 14 && sugg.every((c) => c.days >= 1) && [...cities].every(groupOf) && sugg.reduce((t, c) => t + c.cities.length, 0) === cities.size, "Italy: days per group add up to the 14 trip days, at least 1 each; every city in exactly one group");
ok(groupOf("Pisa").city === "Firenze" && groupOf("Padova").city === "Venezia" && groupOf("Riomaggiore").cities.join() === "Riomaggiore" && groupOf("Sedico").cities.join() === "Sedico",
  "Italy: Pisa shares Florence's days and Padova Venice's; Cinque Terre and Sedico (far) keep their own");
ok(sugg[0].city === "Milano" && sugg.reduce((t, c) => t + c.stops, 0) === italy.length && sugg.find((c) => c.city === "Roma").days === Math.max(...sugg.map((c) => c.days)), "Italy: cities in travel order from the first saved place; Rome gets the most days");
const noDates = Planner.suggestDays({}, italy);
ok(noDates.find((c) => c.city === "Roma").days >= Math.ceil(noDates.find((c) => c.city === "Roma").stops / 5), "Italy without dates: suggests what the stops need (about one day per 5)");

const hours = new Map([[id("Uffizi Galleries"), uffizi]]);
const plan = Planner.planDays(trip, italy, sugg, hours);
const daysOf = (city) => plan.days.filter((d) => d.city === (groupOf(city)?.city ?? city)).map((d) => d.date);
const countOn = (d) => Object.values(plan.assign).filter((x) => x === d).length;
ok(plan.days.length === 14 && plan.unplanned.length === 0 && Object.keys(plan.assign).length === italy.length, "Italy: every place gets a day, none dropped");
ok(italy.every((s) => s.time || daysOf(s.city).includes(plan.assign[s.id])), "Italy: each place is on a day of its own group (its city, or the base it is a day trip from)");
ok(sugg.map((g) => g.city).every((c) => { const ix = plan.days.map((d, i) => (d.city === c ? i : -1)).filter((i) => i >= 0); return ix.at(-1) - ix[0] === ix.length - 1; }), "Italy: each group's days are in one block (no zig-zag between cities)");
const colDay = plan.assign[id("Colosseum")];
ok(plan.assign[id("Roman Forum")] === colDay && plan.assign[id("Palatine Hill")] === colDay, "Italy: the Forum and the Palatine share the Colosseum's booked day (one ticket, one area)");
const ct = plan.assign[id("Cinque Terre")];
ok(countOn(ct) === 1 && plan.load[ct] >= 360, `Italy: Cinque Terre is a whole day on its own (${plan.load[ct]} min)`);
ok(Object.keys(plan.load).length === 14 && plan.days.every((d) => Number.isInteger(plan.load[d.date]) && plan.load[d.date] > 0), "Italy: plan.load gives the minutes for every day");
const fo = plan.over.find((o) => o.city === "Firenze");
ok(fo && fo.given === 2 && fo.needed > fo.given && plan.over.every((o) => o.needed > o.given), `Italy: plan.over says Florence needs more days than it has (${JSON.stringify(plan.over)})`);
ok(plan.days.every((d, i) => countOn(d.date) <= Planner.RULES.maxStops), "Italy: no day over 8 stops");
ok(plan.assign[id("Colosseum")] === "2027-03-18", "Italy: the Colosseum stays on its booked day");
ok(wd(plan.assign[id("Uffizi Galleries")]) !== 1, "Italy: the Uffizi is not planned on a Monday");
// Rome has 32 places in the 5 days the trip leaves it: over budget, so nothing is dropped and the load follows
// the budget: arrival and departure days (half days) carry fewer places than the full days.
const rd = daysOf("Roma").map(countOn);
ok(Math.max(rd[0], rd.at(-1)) < Math.min(...rd.slice(1, -1)), `Italy: Rome's half days (arrival, departure) carry less than its full days (${rd.join(" ")})`);
const romaDays = daysOf("Roma").map((d) => Planner.dayStops({ ...trip, days: plan.days }, Planner.applyPlan(italy, plan), d));
ok(romaDays.flat().length === italy.filter((s) => s.city === "Roma").length, "Italy: dayStops lists every Rome stop once across Rome's days");
const vatican = [id("Saint Peter’s Basilica"), id("Saint Peter's Square"), id("Passetto di Borgo")].map((x) => plan.assign[x]);
ok(new Set(vatican).size === 1, "Italy: the Vatican area stops (St Peter's, the square, Passetto) share one day");

// Determinism: the same plan from a shuffled copy, run twice, and the inputs are not changed.
const before = JSON.stringify(italy);
const again = Planner.planDays(trip, [...italy].reverse(), sugg, hours);
ok(JSON.stringify(again) === JSON.stringify(plan) && JSON.stringify(Planner.planDays(trip, italy, sugg, hours)) === JSON.stringify(plan), "determinism: same input (in any order) gives the same plan");
ok(JSON.stringify(italy) === before, "pure: planDays does not change the stops it is given");
ok(!/document\.|window\.|fetch\(|localStorage|XMLHttpRequest|Date\.now|Math\.random/.test(SRC), "pure: planner.js uses no DOM, network, storage, clock or randomness");

// ---- a one-city client trip with a hotel ----
{ const t = { startDate: "2027-03-09", endDate: "2027-03-10", stays: [{ city: "Milano", name: "Hotel", lat: 45.4642, lng: 9.19, source: "user" }] };
  const st = [stop("Client office", "Milano", 45.48, 9.2, { day: "2027-03-09", time: "09:00" }),
    stop("Pinacoteca di Brera", "Milano", 45.472, 9.188), stop("Duomo di Milano", "Milano", 45.4641, 9.1919),
    stop("Navigli", "Milano", 45.452, 9.175), stop("Galleria Vittorio Emanuele II", "Milano", 45.4656, 9.19)];
  const s = Planner.suggestDays(t, st);
  ok(s.length === 1 && s[0].city === "Milano" && s[0].days === 2 && s[0].stops === 5, "client trip: one city gets both days");
  const p = Planner.planDays(t, st, s);
  ok(p.unplanned.length === 0 && p.assign[st[0].id] === "2027-03-09" && p.days.every((d) => d.city === "Milano"), "client trip: all planned, the meeting on its day");
  const day2 = Planner.dayStops({ ...t, days: p.days }, Planner.applyPlan(st, p), "2027-03-10");
  ok(day2.length > 0 && day2.every((x) => x.city === "Milano"), "client trip: the second day has the free stops");
  const free = Planner.dayStops({ ...t, days: p.days }, st.slice(1).map((x) => ({ ...x, day: "2027-03-09" })), "2027-03-09");
  ok(free[0].name === "Duomo di Milano", "client trip: with no fixed time the day starts at the stop nearest the hotel");
  const both = Planner.dayStops({ ...t, days: p.days }, st.map((x) => ({ ...x, day: "2027-03-09" })), "2027-03-09");
  ok(both[0].name === "Client office" && both[1].name === "Pinacoteca di Brera", "client trip: a 9:00 meeting comes first, then the stop nearest the meeting"); }

// ---- fixed-time stops ----
{ const t = { startDate: "2027-03-09", endDate: "2027-03-10" };
  const st = [stop("Trevi Fountain", "Roma", 41.9009, 12.4833), stop("Pantheon", "Roma", 41.8986, 12.4769),
    stop("Piazza Navona", "Roma", 41.8992, 12.4731),
    stop("Vatican Museums", "Roma", 41.9065, 12.4536, { day: "2027-03-10", time: "16:00" }),
    stop("Colosseum", "Roma", 41.8902, 12.4922, { day: "2027-03-10", time: "09:30" }),
    stop("Spanish Steps", "Roma", 41.906, 12.4823, { day: "2027-03-10", keepDay: true })];
  const p = Planner.planDays(t, st, [{ city: "Roma", days: 2 }]);
  ok(p.assign[st[3].id] === "2027-03-10" && p.assign[st[4].id] === "2027-03-10" && p.assign[st[5].id] === "2027-03-10", "fixed time and keepDay: never move days");
  const day = Planner.dayStops({ ...t, days: p.days }, st.map((x) => ({ ...x, day: "2027-03-10" })), "2027-03-10").map((x) => x.name);
  ok(day[0] === "Colosseum" && day.indexOf("Colosseum") < day.indexOf("Vatican Museums") && day.length === 6 && day.slice(1, 3).join() === "Trevi Fountain,Spanish Steps",
  `dayStops: fixed stops in time order, the others nearest-next around them (${day.join(", ")})`);
  const sun = hoursOn([1, 2, 3, 4, 5, 6]);       // the Vatican Museums: closed Sunday
  const tSun = { startDate: "2027-03-13", endDate: "2027-03-14" };
  const vs = [{ ...st[3], day: "2027-03-14" }, { ...st[0], day: "2027-03-14", keepDay: true }, st[1]];
  const ps = Planner.planDays(tSun, vs, [{ city: "Roma", days: 2 }], new Map([[vs[0].id, sun], [vs[1].id, sun]]));
  ok(ps.assign[vs[0].id] === "2027-03-14" && ps.fixedClosed.join() === vs[0].id && ps.moved.length === 0, "fixed time on a closed day: stays, listed in fixedClosed, not moved");
  ok(ps.assign[vs[1].id] === "2027-03-14" && !ps.closedAll.includes(vs[1].id), "keepDay on a closed day: stays where the traveler kept it");
  ok(Planner.isOpenAt(sun, "2027-03-10", "16:00") === true && Planner.isOpenAt(sun, "2027-03-10", "19:00") === false, "isOpenAt checks a fixed time against the hours"); }

// ---- a Monday-closed museum moves to Tuesday; closed on all days ----
{ const t = { startDate: "2027-03-08", endDate: "2027-03-10" };       // Mon, Tue, Wed
  const st = [stop("Uffizi Gallery", "Firenze", 43.7678, 11.2553), stop("Piazza della Signoria", "Firenze", 43.7696, 11.2558),
    stop("Ponte Vecchio", "Firenze", 43.768, 11.2531), stop("Palazzo Pitti", "Firenze", 43.7652, 11.25),
    stop("Duomo", "Firenze", 43.7731, 11.256), stop("Galleria dell'Accademia", "Firenze", 43.7768, 11.2586),
    stop("Santa Croce", "Firenze", 43.7686, 11.2623), stop("Piazzale Michelangelo", "Firenze", 43.7629, 11.265),
    stop("Sunday market", "Firenze", 43.776, 11.253)];
  const noHours = Planner.planDays(t, st, [{ city: "Firenze", days: 3 }]);
  ok(noHours.assign[st[0].id] === "2027-03-08" && noHours.moved.length === 0, "without hours: the Uffizi lands on Monday by distance (hours unknown never block)");
  const h = new Map([[st[0].id, uffizi], [st[8].id, hoursOn([0])]]);
  const p = Planner.planDays(t, st, [{ city: "Firenze", days: 3 }], h);
  const m = p.moved.find((x) => x.id === st[0].id);
  ok(p.assign[st[0].id] === "2027-03-09" && m && m.from === "2027-03-08" && m.to === "2027-03-09" && m.closedDays.join() === "1", "Monday-closed Uffizi moves to Tuesday; moved says from, to and closedDays [1]");
  ok(p.closedAll.join() === st[8].id && p.unplanned.length === 0 && t.startDate === "2027-03-08", "closed on every trip day (Sunday-only market): kept on a day, listed in closedAll"); }

// ---- dates shortened after planning ----
{ const t5 = { startDate: "2027-03-08", endDate: "2027-03-12" };
  const st = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => stop("Stop " + i, "Roma", 41.89 + i * 0.002, 12.48 + (i % 3) * 0.003));
  const p5 = Planner.planDays(t5, st, [{ city: "Roma", days: 5 }]);
  const planned = Planner.applyPlan(st, p5);
  const lastDay = planned.filter((s) => s.day === "2027-03-12");
  planned[planned.indexOf(lastDay[0])] = { ...lastDay[0], time: "11:00" };   // a fixed time on the day that goes away
  if (lastDay[1]) planned[planned.indexOf(lastDay[1])] = { ...lastDay[1], keepDay: true };
  const t3 = { startDate: "2027-03-08", endDate: "2027-03-10", days: p5.days };
  ok(Planner.unplannedStops(t3, planned).length === planned.filter((s) => s.day > "2027-03-10").length, "shortened: stops on removed days count as unplanned before re-planning");
  const p3 = Planner.planDays(t3, planned, [{ city: "Roma", days: 3 }]);
  ok(p3.days.length === 3 && p3.fixedLost.join() === lastDay[0].id && p3.unplanned.includes(lastDay[0].id) && !(lastDay[0].id in p3.assign), "shortened: the fixed-time stop on a removed day is unplanned and listed in fixedLost");
  ok(!lastDay[1] || (p3.unplanned.includes(lastDay[1].id) && !p3.fixedLost.includes(lastDay[1].id)), "shortened: a keepDay stop on a removed day is unplanned, not fixedLost");
  ok(Object.values(p3.assign).every((d) => d <= "2027-03-10") && Object.keys(p3.assign).length + p3.unplanned.length === st.length, "shortened: the other stops are re-planned into the 3 days, none dropped");
  const after = Planner.applyPlan(planned, p3);
  const fixed = after.find((s) => s.id === lastDay[0].id);
  ok(fixed.day === "2027-03-12" && fixed.time === "11:00", "shortened: applyPlan clears nothing on the fixed stop (the UI asks first)"); }

// ---- more stops than the days can hold ----
{ const t = { startDate: "2027-03-09", endDate: "2027-03-09" };
  const st = Array.from({ length: 20 }, (_, i) => stop("Museo " + i, "Roma", 41.89 + i * 0.001, 12.48));
  ok(Planner.suggestDays({}, st)[0].days >= 4 && Planner.suggestDays(t, st)[0].days === 1, "too many stops: suggests more days without dates; trimmed to the 1-day trip");
  const p = Planner.planDays(t, st, Planner.suggestDays(t, st));
  ok(p.unplanned.length === 0 && Object.values(p.assign).every((d) => d === "2027-03-09"), "too many stops: none dropped, all on the one day (the UI warns)"); }

// ---- reviewed rules: stop caps, cutting at a gap, transit legs, one area, whole-day trips ----
{ // 15 small stops in a Mon-Wed trip: half days hold at most 5, the full day at most 8; all placed.
  const t = { startDate: "2027-03-08", endDate: "2027-03-10" };
  const st = Array.from({ length: 15 }, (_, i) => stop("Fontana " + i, "Roma", 41.9 + i * 0.0015, 12.48));
  const p = Planner.planDays(t, st, [{ city: "Roma", days: 3 }]);
  const c = p.days.map((d) => Object.values(p.assign).filter((x) => x === d.date).length);
  ok(c[0] <= 5 && c[1] <= 8 && c[2] <= 5 && c.reduce((x, y) => x + y) === 15 && p.over.length === 0, `stop caps: half days at most 5, full day at most 8 (${c.join(" ")})`);
  // 18 stops: by budget alone the split is about 4 | 10 | 4; the cap passes boundary stops on: 5 | 8 | 5.
  const eighteen = Array.from({ length: 18 }, (_, i) => stop("Fontana " + i, "Roma", 41.9 + i * 0.0015, 12.48));
  const p18 = Planner.planDays(t, eighteen, [{ city: "Roma", days: 3 }]);
  const c18 = p18.days.map((d) => Object.values(p18.assign).filter((x) => x === d.date).length);
  const order = p18.days.map((d) => eighteen.filter((x) => p18.assign[x.id] === d.date).map((x) => +x.name.split(" ")[1]));
  ok(c18.join() === "5,8,5" && order.flat().join() === [...Array(18).keys()].join() && p18.over.length === 0, `stop caps: 18 stops become 5 | 8 | 5, each day still one stretch of the route (${c18.join(" ")})`);
  const many = Array.from({ length: 22 }, (_, i) => stop("Fontana " + i, "Roma", 41.9 + i * 0.0015, 12.48));
  const pm = Planner.planDays(t, many, [{ city: "Roma", days: 3 }]);
  ok(pm.unplanned.length === 0 && Object.keys(pm.assign).length === 22 && pm.over[0]?.city === "Roma" && pm.over[0].needed >= 4, `over the caps: still all placed, and over says Rome needs ${pm.over[0]?.needed} days`); }
{ // Two clusters 5 + 3, two half days: the proportional point (4 | 4) moves to the gap (5 | 3).
  const t = { startDate: "2027-03-09", endDate: "2027-03-10" };
  const st = [0, 1, 2, 3, 4].map((i) => stop("Spot A" + i, "Roma", 41.9 + i * 0.001, 12.48))
    .concat([0, 1, 2].map((i) => stop("Spot B" + i, "Roma", 41.93 + i * 0.001, 12.48)));
  const p = Planner.planDays(t, st, [{ city: "Roma", days: 2 }]);
  ok(st.slice(0, 5).every((s) => p.assign[s.id] === "2027-03-09") && st.slice(5).every((s) => p.assign[s.id] === "2027-03-10"), "cut at the largest gap: each cluster gets its own day");
  const far = [stop("Duomo di Milano", "Milano", 45.4641, 9.1919), stop("Abbazia di Chiaravalle", "Milano", 45.4166, 9.2365)];
  const pf = Planner.planDays({ startDate: "2027-03-09", endDate: "2027-03-09" }, far, null);
  ok(pf.load["2027-03-09"] === 30 + 10 + 60 + 10 + Planner.RULES.transitMin, `a leg over 20 min on foot costs ${Planner.RULES.transitMin} min of transit (day load ${pf.load["2027-03-09"]})`); }
{ const st = [stop("Sedico", "Sedico", 46.11, 12.1), stop("Piazza dei Martiri", "Belluno", 46.14, 12.217), stop("Duomo di Belluno", "Belluno", 46.141, 12.216)];
  const g = Planner.suggestDays({}, st);
  ok(g.length === 1 && g[0].city === "Belluno" && g[0].cities.join() === "Belluno,Sedico" && g[0].stops === 3, "one area: Sedico and Belluno (about 10 km) share days, named after the bigger");
  const ct = [stop("Cinque Terre", "Riomaggiore", 44.1, 9.73)];
  const p = Planner.planDays({ startDate: "2027-03-09", endDate: "2027-03-09" }, ct, null);
  ok(p.over.length === 0 && p.load["2027-03-09"] === 370, "a one-day trip (Cinque Terre) gets a whole day's budget, not a half day"); }

// ---- edge cases ----
{ const st = [stop("A", "Roma", 41.9, 12.48), stop("B", "Napoli", 40.85, 14.27)];
  const none = Planner.planDays({}, st, null);
  ok(none.days.length === 0 && none.unplanned.length === 2, "no dates: nothing planned, every stop unplanned");
  const p = Planner.planDays({ startDate: "2027-03-09", endDate: "2027-03-10" }, st, { Roma: 2, Napoli: 0 });
  ok(p.days.every((d) => d.city === "Roma") && p.unplanned.join() === st[1].id, "a city given 0 days: its stops are unplanned; { city: days } form works");
  const one = Planner.suggestDays({ startDate: "2027-03-09", endDate: "2027-03-09" }, st);
  ok(one.reduce((t, c) => t + c.days, 0) === 1, "more cities than days: totals still match the trip length");
  ok(Planner.planDays({ startDate: "2027-03-09", endDate: "2027-03-09" }, [], null).days.length === 0 &&
    Planner.dayStops({}, [{ id: "x", name: "bad", city: "Roma", lat: "x", lng: 1, day: "2027-03-09" }], "2027-03-09").length === 0, "no stops or bad stops: empty results, no crash"); }

// ---- snapshot: the Italy plan is byte for byte what planner.js gave before day marks were kept (2026-12-06) ----
{ const { createHash } = await import("node:crypto");
  // orderConflicts (start and end city, 2026-12-07) is a new, empty list here; the hash is of everything else.
  const h = (x) => createHash("sha256").update(JSON.stringify((({ orderConflicts, ...r }) => r)(x))).digest("hex").slice(0, 16);
  ok(JSON.stringify(plan.orderConflicts) === "[]", "the Italy plan has no order conflicts");
  const replan = Planner.planDays({ ...trip, days: plan.days }, Planner.applyPlan(italy, plan), sugg, hours);
  ok(h(plan) === "47a967886115b186" && h(replan) === "47a967886115b186", "snapshot: Italy plan and its re-plan are unchanged for a trip with no day marks"); }

// ---- Plan my days keeps day trip / overnight marks (orchestrator, 2026-12-06) ----
{ const t = { startDate: "2027-03-08", endDate: "2027-03-12" };
  const st = [0, 1, 2, 3, 4, 5].map((i) => stop("Campo " + i, "Venezia", 45.437 + i * 0.002, 12.335))
    .concat([stop("Sedico", "Sedico", 46.11, 12.1), stop("Belluno", "Belluno", 46.14, 12.22)]);
  const p = Planner.planDays(t, st, { Venezia: 4, Belluno: 1 });
  const bd = p.days.find((d) => d.city !== "Venezia");
  const marked = { ...t, days: p.days.map((d) => (d === bd ? { ...d, type: "dayTrip", host: "Venezia", eachWayMin: 120 } : d)) };
  const strip = (x) => JSON.stringify({ ...x, days: x.days.map(({ type, host, eachWayMin, ...d }) => d) });
  const again = Planner.planDays(marked, st, { Venezia: 4, Belluno: 1 });
  const kept = again.days.find((d) => d.date === bd.date);
  ok(kept.type === "dayTrip" && kept.host === "Venezia" && kept.eachWayMin === 120 && again.days.filter((d) => d.type).length === 1,
    "marks: a re-plan keeps the Belluno day's day-trip mark (type, host, eachWayMin) on its date");
  ok(strip(again) === JSON.stringify(p), "marks: apart from the mark, the re-plan is the same as without it");
  const night = Planner.planDays({ ...t, days: p.days.map((d) => (d === bd ? { ...d, type: "overnight", host: "x", eachWayMin: 5 } : d)) }, st, { Venezia: 4, Belluno: 1 });
  ok(JSON.stringify(night.days.find((d) => d.date === bd.date)) === JSON.stringify({ date: bd.date, city: bd.city, type: "overnight" }), "marks: overnight is kept as type only");
  const moved = Planner.planDays(marked, st, [{ city: "Belluno", days: 1 }, { city: "Venezia", days: 4 }]);
  ok(moved.days[0].city === bd.city && moved.days[0].type === "dayTrip" && moved.days[0].date !== bd.date && moved.days.filter((d) => d.type).length === 1,
    "marks: when the town's day moves to another date, the mark goes with it");
  const gone = Planner.planDays(marked, st, { Venezia: 5, Belluno: 0 });
  ok(gone.days.every((d) => !d.type), "marks: a town given no day loses its mark (nothing to mark)");
  const bad = Planner.planDays({ ...t, days: [{ ...bd, type: "party" }, { ...bd, type: "dayTrip", host: "", eachWayMin: -1 }, null] }, st, { Venezia: 4, Belluno: 1 });
  ok(JSON.stringify(bad.days.find((d) => d.date === bd.date)) === JSON.stringify({ date: bd.date, city: bd.city, type: "dayTrip" }), "marks: a bad type is ignored; a bad host or eachWayMin is left out (as store.js cleans them)"); }

done();
