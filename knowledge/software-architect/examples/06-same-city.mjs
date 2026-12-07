// Tests the same-city rule in the REAL planner.js (Planner.sameCityGroups, Planner.unifyCities) and the one-write save
// in store.js, in Node. No browser, no network. Decision: docs/decisions.md, 2026-12-07 "One city, one name".
// Coordinates are real (OpenStreetMap, rounded to about 100 m), so the distances the rule hinges on are the real ones.
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { ok, done, ROOT } from "../../_tools/app.mjs";

const Planner = createRequire(import.meta.url)(ROOT + "planner.js");
const J = (x) => JSON.stringify(x);
let n = 0;
const stop = (name, city, lat, lng, extra = {}) => ({ id: "s" + ++n, name, city, lat, lng, added: n, ...extra });
const groups = (stops, trip) => Planner.sameCityGroups(stops, trip);
const names = (stops, trip) => groups(stops, trip).map((g) => g.city).join(" | ");
const km = (a, b) => { const r = Math.PI / 180, h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)); };

// ---- the rule's numbers ----
ok(Planner.RULES.sameCityKm === 4 && Planner.RULES.sameNameKm === 50, "rule: different names within 4 km (centres), the same name within 50 km");
ok(["Bogotá", "BOGOTA", " bogota "].every((x) => Planner.cityKey(x) === "bogota") && Planner.cityKey("München") === "munchen" &&
  Planner.cityKey("Paris (US)") === "paris" && Planner.cityKey("Saint-Denis") === "saint denis", "cityKey: no accents, case, punctuation or added (US) tag");

// ---- Roma and Rome, with a plan and a hotel ----
const ROMA = [stop("Colosseum", "Roma", 41.8902, 12.4922), stop("Pantheon", "Roma", 41.8986, 12.4769),
  stop("Trevi Fountain", "Rome", 41.9009, 12.4833, { day: "2027-03-09" }), stop("Piazza Navona", "Roma", 41.8992, 12.4731),
  stop("Saint Peter's Basilica", "Rome", 41.9022, 12.4539, { day: "2027-03-08", time: "10:00" }), stop("Spanish Steps", "Roma", 41.9060, 12.4828)];
const romeTrip = { id: "t1", startDate: "2027-03-08", endDate: "2027-03-10",
  days: [{ date: "2027-03-08", city: "Rome" }, { date: "2027-03-09", city: "Roma" }, { date: "2027-03-10", city: "Rome" }],
  stays: [{ city: "Rome", name: "Hotel near Termini", formatted: "Via Marsala, Rome", lat: 41.9010, lng: 12.5016, source: "osm", located: 1 }] };
{ const g = groups(ROMA, romeTrip);
  ok(g.length === 1 && g[0].city === "Roma" && g[0].stops.length === 6 && g[0].names.join() === "Roma,Rome", "Roma (4 stops) and Rome (2) are one group, named Roma (most stops)");
  const u = Planner.unifyCities(romeTrip, ROMA);
  ok(u.changed && u.stops.every((s) => s.city === "Roma") && u.stops.filter((s) => s.cityWas === "Rome").length === 2 && u.stops.length === 6,
    "unify: the 2 Rome stops are saved as Roma (cityWas keeps Rome); none removed");
  ok(u.stops[2].day === "2027-03-09" && u.stops[4].day === "2027-03-08" && u.stops[4].time === "10:00", "unify: days and a fixed time stay as they were");
  ok(J(u.days.map((d) => [d.date, d.city])) === J([["2027-03-08", "Roma"], ["2027-03-09", "Roma"], ["2027-03-10", "Roma"]]), "unify: every planned day kept, each named Roma");
  ok(u.stays.length === 1 && u.stays[0].city === "Roma" && u.stays[0].name === "Hotel near Termini", "unify: the hotel follows (Roma)");
  ok(ROMA[2].city === "Rome" && romeTrip.days[0].city === "Rome", "unify: does not change its input");
  const again = Planner.unifyCities({ ...romeTrip, days: u.days, stays: u.stays }, u.stops);
  ok(!again.changed, "unify: a second run changes nothing (safe on every open)");
  const t2 = { ...romeTrip, days: u.days, stays: u.stays };
  const sd = Planner.suggestDays(t2, u.stops);
  ok(sd.length === 1 && sd[0].city === "Roma" && sd[0].cities.join() === "Roma", "setup (suggestDays): one row, Roma");
  const plan = Planner.planDays(t2, u.stops, sd);
  ok(plan.days.every((d) => d.city === "Roma") && Object.keys(plan.assign).length === 6 && plan.assign[u.stops[4].id] === "2027-03-08", "planning works: 3 Roma days, every stop placed, the fixed stop on its day");
  // Not yet unified (a read-only trip from newer code is shown but never saved): the planner still sees one group.
  ok(Planner.suggestDays(romeTrip, ROMA).length === 1, "raw data (not unified): the planner still makes one Roma group"); }

// Ties: the name the plan already uses, then the first added.
{ const a = stop("Pantheon", "Roma", 41.8986, 12.4769), b = stop("Trevi", "Rome", 41.9009, 12.4833);
  ok(names([a, b]) === "Roma", "tie, no plan: the first added name (Roma)");
  ok(names([a, b], { days: [{ date: "2027-03-08", city: "Rome" }] }) === "Rome", "tie: the name already in trip.days wins (Rome)");
  ok(names([a, b], { stays: [{ city: "Rome", lat: 41.9, lng: 12.5 }] }) === "Rome", "tie: the name already in trip.stays wins (Rome)"); }

// A new stop: it joins the existing group and is saved with its name (app.js addStopTo runs unify after adding).
{ const base = ROMA.map((s) => ({ ...s, city: "Roma" }));
  const added = stop("Trevi again", "Rome", 41.9009, 12.4833);
  const u = Planner.unifyCities({}, [...base, added]);
  ok(u.stops.at(-1).city === "Roma" && u.stops.slice(0, -1).every((s, i) => s === base[i]), "a new Rome stop in a Roma trip is saved as Roma; the others are untouched");
  const lower = Planner.unifyCities({}, [...base, stop("Forum", "roma", 41.8925, 12.4853)]);
  ok(lower.stops.at(-1).city === "Roma", "a lower-case roma is Roma too"); }

// ---- Firenze and Florence; München and Munich (a 3 km gap between the two sets of sights) ----
{ const fi = [stop("Duomo", "Firenze", 43.7731, 11.2560), stop("Uffizi", "Firenze", 43.7678, 11.2553), stop("Ponte Vecchio", "Florence", 43.7680, 11.2531),
    stop("Accademia", "Florence", 43.7768, 11.2586), stop("Piazzale Michelangelo", "Firenze", 43.7629, 11.2650)];
  ok(names(fi) === "Firenze", "Firenze (3) and Florence (2): one group, Firenze");
  const mu = [stop("Marienplatz", "München", 48.1374, 11.5755), stop("Frauenkirche", "München", 48.1386, 11.5736), stop("Nymphenburg Palace", "München", 48.1583, 11.5033),
    stop("Hofbräuhaus", "Munich", 48.1376, 11.5797), stop("English Garden", "Munich", 48.1642, 11.6056)];
  const g = groups(mu);
  ok(g.length === 1 && g[0].city === "München", `München and Munich: one group (centres ${km(groups(mu.slice(0, 3))[0], groups(mu.slice(3))[0]).toFixed(1)} km apart)`); }

// ---- nearby towns stay separate cities ----
{ const pisa = stop("Tower of Pisa", "Pisa", 43.7230, 10.3966), liv = stop("Terrazza Mascagni", "Livorno", 43.5485, 10.3106);
  ok(names([pisa, liv]) === "Pisa | Livorno", `Pisa and Livorno (${km(pisa, liv).toFixed(0)} km) stay two cities`);
  const sed = stop("Sedico", "Sedico", 46.11, 12.10), bel = stop("Belluno", "Belluno", 46.14, 12.22);
  ok(names([sed, bel]) === "Sedico | Belluno", `Sedico and Belluno (${km(sed, bel).toFixed(0)} km) stay two cities`);
  const sd = Planner.suggestDays({}, [sed, bel]);
  ok(sd.length === 1 && sd[0].cities.join() === "Sedico,Belluno", "…and still share their days in the plan (the 15 km area rule)");
  const u = Planner.unifyCities({}, [sed, bel]);
  ok(!u.changed, "unify leaves Sedico and Belluno alone");
  const fi = [stop("Duomo", "Firenze", 43.7731, 11.2560), stop("Uffizi", "Firenze", 43.7678, 11.2553), stop("Piazzale Michelangelo", "Firenze", 43.7629, 11.2650)];
  ok(names([...fi, stop("Teatro Romano", "Fiesole", 43.8075, 11.2930)]) === "Firenze | Fiesole", "Fiesole (about 5 km above Florence) stays its own town");
  const pa = [stop("Eiffel Tower", "Paris", 48.8584, 2.2945, { country: "FR" }), stop("Louvre", "Paris", 48.8606, 2.3376, { country: "FR" }), stop("Notre-Dame", "Paris", 48.8530, 2.3499, { country: "FR" })];
  ok(names([...pa, stop("Pavillon", "Neuilly-sur-Seine", 48.8846, 2.2697, { country: "FR" })]) === "Paris | Neuilly-sur-Seine", "Neuilly-sur-Seine (next to Paris) stays its own town"); }

// ---- the same name, two cities: Paris, France and Paris, Texas ----
{ const fr = [stop("Eiffel Tower", "Paris", 48.8584, 2.2945, { country: "FR" }), stop("Louvre", "Paris", 48.8606, 2.3376, { country: "FR" })];
  const tx = [stop("Eiffel Tower replica", "Paris", 33.6609, -95.5555, { country: "US" }), stop("Love Civic Center", "Paris", 33.6625, -95.5480)];
  ok(names([...fr, ...tx]) === "Paris | Paris (US)", "Paris FR and Paris TX are two groups; the later one is shown as Paris (US)");
  const u = Planner.unifyCities({}, [...fr, ...tx]);
  ok(u.stops.slice(0, 2).every((s) => s.city === "Paris") && u.stops.slice(2).every((s) => s.city === "Paris (US)" && s.cityWas === "Paris"),
    "unify: the Texas stops (one without a country) are saved as Paris (US)");
  ok(!Planner.unifyCities({}, u.stops).changed && names(u.stops) === "Paris | Paris (US)", "…and stay that way (Paris (US) is still matched by name)");
  ok(Planner.suggestDays({}, u.stops).length === 2, "the planner keeps them apart too");
  const noCountry = [stop("A", "Paris", 48.8584, 2.2945), stop("B", "Paris", 33.6609, -95.5555)];
  ok(names(noCountry) === "Paris | Paris (2)", "no country known: still two (7,900 km apart), the later one Paris (2)"); }

// ---- accents ----
{ const b = [stop("Plaza de Bolívar", "Bogotá", 4.5981, -74.0760), stop("Monserrate", "Bogota", 4.6058, -74.0559), stop("Museo del Oro", "Bogotá", 4.6018, -74.0721)];
  ok(names(b) === "Bogotá", "Bogotá and Bogota: one group, Bogotá");
  ok(groups([stop("Old town", "Córdoba", 37.8790, -4.7794, { country: "ES" }), stop("Centro", "Cordoba", -31.4167, -64.1833, { country: "AR" })]).length === 2,
    "Córdoba (Spain) and Cordoba (Argentina): the same name in two countries stays two"); }

// ---- Vatican City is part of Roma (RULES.enclaves; decisions.md 2026-12-07 "Vatican City is part of Roma") ----
{ ok(Planner.RULES.enclaves.VA.in === "IT" && Planner.RULES.enclaves.VA.km === 8 && Object.keys(Planner.RULES.enclaves).join() === "VA",
    "enclaves: only Vatican City (VA, inside Roma, 8 km); Monaco and San Marino are not in the table");
  const va = () => [stop("Saint Peter's Basilica", "Vatican City", 41.9022, 12.4539, { country: "VA" }),
    stop("Vatican Museums", "Vatican City", 41.9065, 12.4536, { country: "VA" }), stop("Sistine Chapel", "Città del Vaticano", 41.9029, 12.4545, { country: "VA" })];
  const ro = () => [stop("Colosseum", "Roma", 41.8902, 12.4922, { country: "IT" }), stop("Pantheon", "Roma", 41.8986, 12.4769, { country: "IT" })];
  const v = va(), r = ro();
  const g = groups([...v, ...r]);
  ok(g.length === 1 && g[0].city === "Roma" && g[0].country === "IT" && g[0].names.join() === "Vatican City,Città del Vaticano,Roma",
    "3 Vatican stops (added first) and 2 Roma stops: one group, named Roma (the host city's name, though Vatican has more stops)");
  const u = Planner.unifyCities({}, [...v, ...r]);
  ok(u.changed && u.stops.every((s) => s.city === "Roma") && u.stops.slice(0, 3).map((s) => s.cityWas).join() === "Vatican City,Vatican City,Città del Vaticano" &&
    u.stops.every((s, i) => s.country === [...v, ...r][i].country), "unify: the Vatican stops are saved as Roma, cityWas keeps their name, country VA kept");
  ok(!Planner.unifyCities({}, u.stops).changed && names(u.stops) === "Roma", "…and stay Roma (a second run changes nothing)");
  ok(Planner.suggestDays({}, [...v, ...r]).length === 1, "the planner makes one Roma row");
  ok(names(va()) === "Vatican City", "a trip with only Vatican stops: Vatican City");
  // Roma stops spread south and east (Termini, Colosseum, Caracalla, Via Appia): their centre is about 4.5 km from the
  // Vatican's, over the 4 km two names normally get, under the Vatican's 8 km.
  const south = [stop("Termini", "Roma", 41.9010, 12.5016, { country: "IT" }), stop("Colosseum", "Roma", 41.8902, 12.4922, { country: "IT" }),
    stop("Baths of Caracalla", "Roma", 41.8794, 12.4925, { country: "IT" }), stop("Catacombs of San Callisto", "Roma", 41.8590, 12.5106, { country: "IT" })];
  const gs = groups(south)[0], gv = groups(va())[0];
  ok(km(gs, gv) > 4 && km(gs, gv) < 8 && names([...south, ...va()]) === "Roma", `Roma stops centred ${km(gs, gv).toFixed(1)} km away: still one Roma`);
  ok(names([...ro(), stop("Leonardo da Vinci airport", "Fiumicino", 41.8003, 12.2389, { country: "IT" }), ...va()]) === "Roma | Fiumicino",
    "Fiumicino (about 20 km out) stays its own town");
  ok(names([...ro(), stop("St Peter's", "Roma", 41.9022, 12.4539, { country: "VA" })]) === "Roma", "a Vatican stop a geocoder called Roma (country VA): Roma");
  ok(names([stop("Vatican", "Vatican City", 41.9022, 12.4539), ...ro()]) === "Roma",
    "no country on the Vatican stop: the plain rule (centres 2.3 km apart) makes one group, Roma (most stops), as before");
  // Monaco and San Marino are not inside one city: they stay their own.
  const mc = [stop("Casino de Monte-Carlo", "Monaco", 43.7396, 7.4277, { country: "MC" }), stop("Prince's Palace", "Monaco", 43.7314, 7.4197, { country: "MC" })];
  const fr = [stop("Beausoleil market", "Beausoleil", 43.7432, 7.4239, { country: "FR" })];
  ok(names([...mc, ...fr]) === "Monaco | Beausoleil", "Monaco (MC) stays apart from Beausoleil (FR), 0.5 km across the border");
  const sm = [stop("Guaita Tower", "San Marino", 43.9336, 12.4507, { country: "SM" }), stop("Palazzo Pubblico", "San Marino", 43.9363, 12.4466, { country: "SM" })];
  ok(names([...sm, stop("Arch of Augustus", "Rimini", 44.0594, 12.5683, { country: "IT" })]) === "San Marino | Rimini", "San Marino stays apart from Rimini");
  // A Roma trip with a plan and a start city: the Vatican name in them follows to Roma.
  const t = Planner.unifyCities({ days: [{ date: "2027-03-08", city: "Vatican City" }], startCity: "Città del Vaticano" }, [...v, ...r]);
  ok(t.days[0].city === "Roma" && t.startCity === "Roma", "a day and a start city named Vatican City / Città del Vaticano become Roma"); }

// ---- empty and bad input ----
ok(groups([]).length === 0 && groups(null).length === 0 && groups([{ city: "X" }, null, { city: 3, lat: 1, lng: 1 }]).length === 0, "no stops, or none usable: no groups");
ok(!Planner.unifyCities(null, []).changed && !Planner.unifyCities({}, null).changed, "unify with nothing: no change");
{ const u = Planner.unifyCities({ days: [{ date: "2027-03-08", city: "Milano" }], startCity: "Milan" }, [stop("Duomo", "Milano", 45.4642, 9.1900)]);
  ok(!u.changed && u.days[0].city === "Milano" && u.startCity === "Milan", "a name no group uses (Milan, typed by hand) is left as it is"); }

// ---- store.js: stops, days and hotels in one write; still v: 1 ----
{ const m = new Map(); let writes = 0;
  const ls = { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { writes++; m.set(k, String(v)); }, removeItem: (k) => m.delete(k) };
  const Store = vm.runInContext(readFileSync(ROOT + "store.js", "utf8") + "\n;Store", vm.createContext({ localStorage: ls, window: {} }));
  m.set("italy-itinerary-trip:t1", J({ v: 1, id: "t1", name: "Italy", ...romeTrip, stops: ROMA, dismissed: ["keep:s1-s2"] }));
  const t = Store.loadTrip("t1"), u = Planner.unifyCities(t, t.stops);
  writes = 0;
  ok(Store.saveStops(t, u.stops, { days: u.days, stays: u.stays }).ok && writes === 1, "Store.saveStops(trip, stops, { days, stays }): one write");
  const back = Store.loadTrip("t1"), raw = JSON.parse(m.get("italy-itinerary-trip:t1"));
  ok(raw.v === 1 && back.stops.length === 6 && back.stops.every((s) => s.city === "Roma") && back.days.length === 3 && back.days.every((d) => d.city === "Roma") &&
    back.stays[0].city === "Roma" && back.name === "Italy" && back.dismissed.join() === "keep:s1-s2" && back.stops[1].cityWas === undefined && back.stops[2].cityWas === "Rome",
  "saved: every stop, day and the hotel as Roma, the name and dismissed kept, cityWas kept, format v: 1");
  ok(Store.saveStops(back, back.stops).ok && Store.loadTrip("t1").days.length === 3, "saveStops without a patch leaves the days alone (as before)");
  ok(Store.updateTrip(back, { startCity: "Milano", endCity: "Roma" }).ok && Store.loadTrip("t1").startCity === "Milano" && Store.loadTrip("t1").endCity === "Roma", "startCity / endCity saved");
  ok(Store.updateTrip(back, { startCity: 42, endCity: "x".repeat(121) }).ok && Store.loadTrip("t1").startCity === "Milano" && Store.loadTrip("t1").endCity === "Roma", "a bad startCity / endCity is ignored");
  ok(Store.updateTrip(back, { endCity: null }).ok && !("endCity" in Store.loadTrip("t1")) && Store.loadTrip("t1").startCity === "Milano", "null clears endCity");
  m.set("italy-itinerary-trip:t2", J({ v: 1, id: "t2", name: "", stops: [{ id: "x", name: "X", city: "Roma", lat: 41.9, lng: 12.5, cityWas: 7 }], startCity: { evil: 1 } }));
  ok(!("startCity" in Store.loadTrip("t2")) && !("cityWas" in Store.loadTrip("t2").stops[0]) && Store.loadTrip("t2").stops.length === 1, "a stored startCity or cityWas of the wrong type is left out on read (the stop stays)"); }

done();
