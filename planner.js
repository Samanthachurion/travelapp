// Trip Itinerary: the day-by-day planner (Phase 1, docs/design/trips-and-days/phase1-contract.md).
// Pure: no DOM, no network, no storage, no clock. The same input always gives the same output, so it works
// offline and can be tested in Node. Rules and numbers come from traveler-rules.md and live in RULES.
//   Planner.tripDates(trip)                               -> ["YYYY-MM-DD", ...] ([] without both dates)
//   Planner.suggestDays(trip, stops)                      -> [{ city, cities, days, stops }] in travel order
//                                                            (stops = count; cities = the towns sharing those days)
//   Planner.planDays(trip, stops, daysPerCity, hours?)    -> { days, assign, moved, closedAll, unplanned,
//                                                            fixedClosed, fixedLost, load, over }
//   Planner.dayStops(trip, stops, date)                   -> that day's stops in visiting order
//   Planner.isOpenOn(entry, date)                         -> true | false | null (unknown)
//   Planner.isOpenAt(entry, date, "HH:MM")                -> true | false | null (for fixed-time stops)
//   Planner.walkMinutes(a, b), Planner.farApart(a, b)     -> minutes on foot (estimate), gap over 20 min
//   planDays: load = { date: minutes } (visits + 10 min a stop + walks/transit); over = [{ city, given, needed }]
//   for each group whose places need more days than it has. Every place is still given a day.
//   orderConflicts = [{ stopId, date, city, dayCity, fixed }]: a pinned stop (fixed time or "Keep on this day") kept on
//   a date the city order gives to another group (city: the stop's group, dayCity: the day's).
// Same city (docs/decisions.md 2026-12-07): Planner.cityKey(name), Planner.sameCityGroups(stops, trip?) ->
//   [{ city, names, keys, country, stops, lat, lng }], Planner.unifyCities(trip, stops) -> { changed, stops, days?,
//   stays?, startCity?, endCity?, cityOrder?, budget? } (one name per city; app.js saves it in one write; budget: the
//   trip.budget with its city item keys moved, budget.js).
// Start and end city (ux.md Part D; trip.startCity, trip.endCity name a group by the same-city rule, else ignored):
//   Planner.cityOrder(trip, stops) -> [{ city, cities, start, end, lat, lng, stops: [ids] }] in travel order (suggestDays and planDays follow it)
//   Planner.matchCity(trip, stops, name) -> the group's city, or null when no stops are there now
//   Planner.orderStale(trip, stops) -> true when the saved plan doesn't start / end in those cities, or (with a
//                                      trip.cityOrder) its rows come in another order than cityOrder() gives now
// The traveler's own order (trip.cityOrder: row names; decisions.md 2026-12-07 "Cities in your own order"):
//   cityOrder() follows it (start first and end last still win; a row not listed goes right after the row before it
//   in the automatic order; ux.md E4);
//   Planner.setCityOrder(trip, stops, names), Planner.resetCityOrder(trip) -> { cityOrder } patch for Store.updateTrip;
//   Planner.moveCity(trip, stops, name, "up" | "down") -> { names, position, count, blocked: null | "start" | "end" | "edge" }
//   Planner.longLegs(trip, stops) -> [{ from, to, km, reason: "far" | "wholeDay", fromAt, toAt }] between consecutive rows
// Groups: towns within RULES.areaKm count as one place, and a small town (Pisa) shares the days of a nearby base
// (Florence). A group's `city` is its main city, the value of trip.days[].city; `cities` lists its members.
// Extras for the UI: Planner.applyPlan(stops, plan), Planner.unplannedStops(trip, stops),
// Planner.visitMinutes(stop), Planner.RULES.
// Suggestions (recommendations.md rules A-G, ux.md Part C), read from the saved plan (trip.days, stop.day):
//   Planner.suggest(trip, stops, plan?, hours?, dismissed?) -> [{ id, kind, where: { city?, date?, stopIds? }, severity,
//                                                     params, hidden, options: [{ id, primary?, apply, params, hint? }] }]
//   Planner.hiddenSuggestions(trip, stops, plan?, hours?)    -> the ones hidden with "Not now"
//   Planner.applySuggestion(trip, stops, suggestion, optionId | "notNow", hours?)
//                                       -> { ok, trip, stops, undo: { trip, stops }, unplanned: [id], removed: [id] }
//   Planner.tripPatch(trip), Planner.showHidden(trip), Planner.isTransit(trip, a, b), Planner.setTransit(trip, a, b, on)
// Dates are local calendar strings ("YYYY-MM-DD"); the weekday comes from Date.UTC so a phone's time zone
// never shifts a day. hours: a Map from stop id to { periods } (Places (New) shape, day 0 = Sunday).

const Planner = (() => {
  const RULES = Object.freeze({
    perDay: 5,            // about one day per 5 stops when suggesting days per city
    dayMin: 450,          // a full day: 9:30-18:00 minus 1 h lunch = 7.5 h of visiting and walking
    halfDayMin: 210,      // the trip's first (arrival) and last (departure) day
    travelDayMin: 240,    // the first day in each new city after a train ride
    wholeDayShare: 0.6,   // a one-day group with more load than this share of dayMin keeps a whole day (day trips)
    maxStops: 8, maxStopsHalf: 5, // stops per full day / per shorter day; the plan still places every stop
    stopOverheadMin: 10,  // entry, security, photos, finding the door: added to every stop
    startMin: 570,        // 9:30, the clock dayStops starts from
    lunchAt: 750, lunchMin: 60, // 12:30, one hour
    walkKmh: 4.8, detour: 1.3,  // straight line x 1.3 at 4.8 km/h
    farMin: 20,           // farApart: more than this many minutes on foot ("take a taxi or metro")
    transitMin: 40,       // a leg longer than farMin costs this (bus, metro, regional train) instead of walking
    transitKmh: 40,       // suggestions: straight-line km per hour door to door by regional train or coach
                          // (Venice to the Belluno area, about 78 km: about 2 h each way)
    areaKm: 15,           // cities whose centres are this close count as one place (Sedico and Belluno)
    sameCityKm: 4,        // two names are one city (Roma, Rome) when their stops' centres are this close, same country.
                          // Under the nearest separate towns that matter (Firenze-Fiesole 5 km, Paris-Neuilly 7 km,
                          // Sedico-Belluno 10 km); over the 1-3 km between two halves of one city's sights
    sameNameKm: 50,       // the same name (case and accents aside) is one city within this chain distance
                          // (Paris, France and Paris, Texas stay two)
    // A state that lies wholly inside one city (decisions.md 2026-12-07 "Vatican City is part of Roma"): its stops
    // count as the host country's and join a group of it whose centre is within km; the host city's name is kept.
    // Only states inside a single city belong here: Monaco and San Marino are not, so they stay their own cities.
    // VA: Roma's own limits run at least about 10 km out from the Vatican on every side, so 8 km reaches only Roma.
    enclaves: Object.freeze({ VA: Object.freeze({ in: "IT", km: 8 }) }),
    longLegKm: 250,       // longLegs: a move between rows longer than this, straight line, is a long travel day ("far")
    wholeDayLegKm: 120,   // ...or longer than this into or out of a whole-day or marked (day trip, night away) row
                          // ("wholeDay": Cinque Terre hangs off the fast lines; start-end-review.md §Minimal rule changes)
    maxCityOrder: 60, cityNameMax: 120, // trip.cityOrder: at most 60 names of at most 120 characters (as store.js)
    satelliteKm: 75, satelliteStops: 2, // a town with at most 2 stops and at most halfDayMin of load joins the
                                        // days of the nearest group with more stops within 75 km (Pisa, Florence)
    gapSearch: 2,         // a day boundary may move up to 2 stops to sit at the largest walking gap
    maxDays: 366,         // a guard against bad dates, not a product limit
  });

  const DAY_TYPES = ["dayTrip", "overnight"];   // trip.days[].type: a day trip from a host city, or a night away

  // Visit time by kind of place, guessed from the name (traveler-rules.md §2). Unknown: 1 h. Never guess big.
  // The first row that matches wins, so specific names come before the general words.
  const VISIT = [
    [360, /cinque terre|teotihuac|nikko|machu picchu/i],
    [120, /colosse(um|o)|tower of pisa|torre di pisa|leaning tower/i],
    [90, /peter\W?s basilica|basilica di san pietro|san pietro in vaticano/i],
    [60, /roman forum|foro romano|palatin|santa maria del fiore/i],
    [30, /restaurant|ristorante|trattoria|osteria|pizzeria|mcdonald|starbucks/i], // the lunch hour is already off the budget
    [240, /uffizi|musei vaticani|vatican museum|louvre|prado|antropolog|british museum|metropolitan museum|national museum/i],
    [120, /museum|museo|musée|galler|palace|palazzo|palacio|castle|castello|castillo|doge|accademia/i],
    [90, /market|mercato|mercado|food hall|tower|torre|campanile|bell tower|dome|cupola|tour/i],
    [30, /church|chiesa|basilica|cathedral|catedral|duomo|iglesia|chapel|capilla|shrine|temple|templo|fountain|fontana|fuente|mirador|piazza|piazzale|plaza|square|steps|bridge|ponte|gate|porta|viewpoint|gelat|ice cream|caf[eé]|chocolate|keyhole|statue/i],
  ];

  // ---- dates ----

  const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
  // ms at UTC midnight for a real calendar date, else NaN ("2027-02-30" is NaN).
  function dayMs(s) {
    const m = typeof s === "string" && DATE.exec(s);
    if (!m) return NaN;
    const ms = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    return new Date(ms).toISOString().slice(0, 10) === s ? ms : NaN;
  }
  const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
  const weekday = (s) => { const ms = dayMs(s); return Number.isFinite(ms) ? new Date(ms).getUTCDay() : NaN; };
  const DAY = 86400000;

  function tripDates(trip) {
    const a = dayMs(trip?.startDate), b = dayMs(trip?.endDate);
    if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return [];
    const out = [];
    for (let t = a; t <= b && out.length < RULES.maxDays; t += DAY) out.push(iso(t));
    return out;
  }

  // ---- distance and walking ----

  const hasLL = (p) => !!p && Number.isFinite(p.lat) && Number.isFinite(p.lng);
  function km(a, b) { // haversine, as km() in app.js
    const R = 6371, rad = Math.PI / 180;
    const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  const walkMinutes = (a, b) => (hasLL(a) && hasLL(b) ? Math.round(km(a, b) * RULES.detour / RULES.walkKmh * 60) : 0);
  const farApart = (a, b) => walkMinutes(a, b) > RULES.farMin;
  // The time a leg costs in the plan: on foot, or transit when it is too far to walk.
  const leg = (a, b) => { const w = walkMinutes(a, b); return w > RULES.farMin ? RULES.transitMin : w; };

  // Greedy nearest-next from a point (the idea of nearestOrder() in app.js). Ties keep the earlier item.
  function nearestFrom(pos, items) {
    const left = items.slice(), out = [];
    while (left.length) {
      let best = 0;
      if (pos) left.forEach((p, i) => { if (km(pos, p) < km(pos, left[best])) best = i; });
      pos = left.splice(best, 1)[0];
      out.push(pos);
    }
    return out;
  }

  function visitMinutes(stop) {
    if (Number.isFinite(stop?.visitMin) && stop.visitMin > 0) return stop.visitMin; // a later per-stop setting
    const name = String(stop?.name ?? "");
    for (const [min, re] of VISIT) if (re.test(name)) return min;
    return 60;
  }
  const stopLoad = (s) => visitMinutes(s) + RULES.stopOverheadMin;

  // ---- the stops the planner can use ----

  const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
  const timeMin = (s) => (TIME.test(s) ? +s.slice(0, 2) * 60 + +s.slice(3) : NaN);
  const usable = (stops) => (Array.isArray(stops) ? stops : [])
    .filter((s) => s && typeof s.id === "string" && typeof s.city === "string" && hasLL(s))
    .sort((a, b) => (a.added ?? 0) - (b.added ?? 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  // Pinned: a fixed time or "Keep on this day". The planner never moves these to another day.
  const pinned = (s) => (s.keepDay === true || TIME.test(s.time)) && Number.isFinite(dayMs(s.day));

  // ---- same city (docs/decisions.md 2026-12-07): Roma and Rome, Bogotá and Bogota are one city ----

  // The name compared: no accents, no case, no punctuation, and no " (US)" / " (2)" that sameCityGroups adds.
  const cityKey = (name) => String(name ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/\s*\((?:[a-z]{2}|\d+)\)\s*$/, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const land = (c) => enclaveOf(c)?.in ?? c;                     // Vatican City (VA) counts as Italy
  const sameLand = (a, b) => !a || !b || land(a) === land(b);           // an unknown country matches any
  const countryOf = (s) => (typeof s?.country === "string" && /^[A-Z]{2}$/.test(s.country) ? s.country : "");
  const enclaveOf = (c) => (Object.prototype.hasOwnProperty.call(RULES.enclaves, c) ? RULES.enclaves[c] : null);

  // Stops grouped into cities, in the order added: [{ city, names, keys, country, stops, lat, lng }].
  // 1. The same name (cityKey) and country, each stop within sameNameKm of one already in.
  // 2. Different names whose centres are within sameCityKm, same country (Roma and Rome). An enclave's stops (Vatican
  //    City, RULES.enclaves) count as the host country's and join within the enclave's own km.
  // city: the name most of its stops use (an enclave's stops count only when the group has no others, so Roma stays
  // Roma); ties: a name in trip.days or trip.stays, then the first added. Two groups
  // with one name (Paris in France and in Texas) get " (US)" (the country) or " (2)" on the later one.
  function sameCityGroups(stops, trip) {
    const list = (Array.isArray(stops) ? stops : []).filter((s) => s && typeof s.city === "string" && hasLL(s))
      .map((s, i) => [s, i]).sort((a, b) => (a[0].added ?? 0) - (b[0].added ?? 0) || a[1] - b[1]).map(([s]) => s);
    const centre = (g) => Object.assign(g, { lat: g.stops.reduce((t, s) => t + s.lat, 0) / g.stops.length,
      lng: g.stops.reduce((t, s) => t + s.lng, 0) / g.stops.length });
    const atoms = [];
    for (const s of list) {
      const key = cityKey(s.city), c = countryOf(s);
      const a = atoms.find((x) => x.key === key && sameLand(x.country, c) && x.stops.some((t) => km(t, s) <= RULES.sameNameKm));
      if (a) { a.stops.push(s); a.country ||= c; } else atoms.push({ key, country: c, stops: [s] });
    }
    const groups = [];
    // The join distance: an enclave's own km when one side is only enclave stops so far, else sameCityKm.
    const reach = (x, a) => Math.max(RULES.sameCityKm, (a.enclave || x.enclave)?.km ?? 0);
    for (const a of atoms) {
      centre(a);
      a.enclave = enclaveOf(a.country);
      const g = groups.find((x) => sameLand(x.country, a.country) && km(x, a) <= reach(x, a));
      if (g) {
        g.stops = g.stops.concat(a.stops).sort((x, y) => list.indexOf(x) - list.indexOf(y));
        if (!g.country || (g.enclave && !a.enclave)) g.country = a.country || g.country;  // Roma's IT, not the Vatican's VA
        g.enclave = g.enclave && a.enclave;
        centre(g);
      } else groups.push(centre({ country: a.country, enclave: a.enclave, stops: a.stops.slice() }));
    }
    const planned = new Set([...(Array.isArray(trip?.days) ? trip.days : []), ...(Array.isArray(trip?.stays) ? trip.stays : [])]
      .map((d) => d?.city).filter((c) => typeof c === "string"));
    const seen = [];
    for (const g of groups) {
      const count = new Map(), own = g.stops.filter((s) => !enclaveOf(countryOf(s)));
      for (const s of own.length ? own : g.stops) count.set(s.city, (count.get(s.city) || 0) + 1);
      const most = Math.max(...count.values());
      const tied = [...count.keys()].filter((n) => count.get(n) === most);   // in first-added order
      let city = tied.find((n) => planned.has(n)) ?? tied[0];
      const twins = seen.filter((x) => cityKey(x.city) === cityKey(city));
      if (twins.length) {
        const base = city.replace(/\s*\((?:[A-Za-z]{2}|\d+)\)\s*$/, "");
        const tag = g.country && !twins.some((x) => x.country === g.country) ? g.country : String(twins.length + 1);
        city = `${base} (${tag})`;
      }
      g.city = city;
      g.names = [...new Set(g.stops.map((s) => s.city))];
      g.keys = new Set(g.names.map(cityKey));
      seen.push(g);
    }
    return groups;
  }

  // One name per city in the stored data: stops, trip.days (city and a day trip's host) and trip.stays renamed to
  // their group's name, and startCity / endCity when they name a group. Nothing is removed and no day moves; a renamed
  // stop keeps its first name in cityWas.
  // -> { changed, stops, days?, stays?, startCity?, endCity?, cityOrder? } (each only when the trip has it; cityOrder
  // only when a name in it changed). Input is not changed.
  function unifyCities(trip, stops) {
    const groups = sameCityGroups(stops, trip);
    const groupOf = new Map();
    for (const g of groups) for (const s of g.stops) groupOf.set(s, g);
    let changed = false;
    const outStops = (Array.isArray(stops) ? stops : []).map((s) => {
      const g = groupOf.get(s);
      if (!g || g.city === s.city) return s;
      changed = true;
      return { ...s, city: g.city, ...(typeof s.cityWas === "string" ? {} : { cityWas: s.city }) };
    });
    // A day names a city: the group with that exact name, else the one with that name in another form.
    const named = (name) => groups.find((g) => g.city === name) || groups.find((g) => g.names.includes(name)) ||
      groups.find((g) => g.keys.has(cityKey(name)));
    const rename = (name, pt) => {
      if (typeof name !== "string") return name;
      let g = named(name);
      if (pt && hasLL(pt)) {                                 // a hotel: the group it is in by the same rule
        const near = groups.filter((x) => (x.keys.has(cityKey(name)) || km(x, pt) <= RULES.sameCityKm) && sameLand(x.country, countryOf(pt)));
        g = near.sort((x, y) => km(x, pt) - km(y, pt))[0] || g;
      }
      return g ? g.city : name;
    };
    const out = { changed, stops: outStops };
    if (Array.isArray(trip?.days)) out.days = trip.days.map((d) => {
      if (!d || typeof d !== "object") return d;
      const n = { ...d, city: rename(d.city) };
      if (typeof d.host === "string") n.host = rename(d.host);
      if (n.city !== d.city || n.host !== d.host) out.changed = true;
      return n.city !== d.city || n.host !== d.host ? n : d;
    });
    for (const k of ["startCity", "endCity"]) if (typeof trip?.[k] === "string") {
      out[k] = rename(trip[k]);
      if (out[k] !== trip[k]) out.changed = true;
    }
    // The traveler's city order: each name renamed; a name listed twice after renaming (Rome and Roma) is kept once.
    if (Array.isArray(trip?.cityOrder)) {
      const list = [...new Set(trip.cityOrder.map((n) => rename(n)))];
      if (list.length !== trip.cityOrder.length || list.some((n, i) => n !== trip.cityOrder[i])) { out.cityOrder = list; out.changed = true; }
    }
    // Budget items (budget.js): "stay:", "food:", "local:" + city and "leg:<from>><to>" follow the new names. When the new
    // key is already taken (she priced both Rome and Roma), the one under the new name wins and the other stays where it
    // is, unused (an orphan, never deleted).
    const items = trip?.budget?.items;
    if (items && typeof items === "object" && !Array.isArray(items)) {
      const moved = (k) => {
        const m = /^(stay|food|local):(.+)$/s.exec(k);
        if (m) { const n = rename(m[2]); return n !== m[2] ? `${m[1]}:${n}` : k; }
        if (!k.startsWith("leg:")) return k;
        const rest = k.slice(4);
        for (let i = rest.indexOf(">"); i > 0; i = rest.indexOf(">", i + 1)) {
          const a = rest.slice(0, i), b = rest.slice(i + 1);
          if (!b) break;
          const na = rename(a), nb = rename(b);
          if (na !== a || nb !== b) return `leg:${na}>${nb}`;
        }
        return k;
      };
      const next = {};
      const moves = Object.keys(items).map((k) => [k, moved(k)]);
      for (const [k, n] of moves) if (n === k) next[k] = items[k];
      let any = false;
      for (const [k, n] of moves) if (n !== k) {
        if (Object.prototype.hasOwnProperty.call(next, n)) next[k] = items[k]; else { next[n] = items[k]; any = true; }
      }
      if (any) { out.budget = { ...trip.budget, items: next }; out.changed = true; }
    }
    if (Array.isArray(trip?.stays)) out.stays = trip.stays.map((x) => {
      if (!x || typeof x !== "object") return x;
      const city = rename(x.city, x);
      if (city === x.city) return x;
      out.changed = true;
      return { ...x, city };
    });
    return out;
  }

  // Groups that share days, in travel order. Start as organize() in app.js (one group per city, in the order
  // added), then: cities within areaKm are one place; a small town near a bigger group joins its days.
  // A group is named after its city with the most stops (ties: the first added); cities lists every member.
  function cityGroups(list, trip) {
    const centre = (g) => Object.assign(g, { lat: g.stops.reduce((t, s) => t + s.lat, 0) / g.stops.length,
      lng: g.stops.reduce((t, s) => t + s.lng, 0) / g.stops.length });
    let groups = [];
    for (const { city, stops } of sameCityGroups(list, trip)) {
      const g = { cities: [{ city, n: stops.length }], stops };
      centre(g);
      const near = groups.find((h) => km(h, g) <= RULES.areaKm);
      if (near) { near.cities.push(...g.cities); near.stops = near.stops.concat(stops); centre(near); } else groups.push(g);
    }
    const small = (g) => g.stops.length <= RULES.satelliteStops && g.stops.reduce((t, s) => t + stopLoad(s), 0) <= RULES.halfDayMin;
    // A host is a base city (more stops than a satellite), never another day trip: Pisa is about as near to
    // Riomaggiore (Cinque Terre) as to Florence in a straight line, and it belongs with Florence.
    const hosts = groups.filter((g) => g.stops.length > RULES.satelliteStops);
    const joins = groups.filter(small).map((g) => {
      const host = hosts.reduce((b, h) => (!b || km(g, h) < km(g, b) ? h : b), null);
      return host && km(g, host) <= RULES.satelliteKm ? [g, host] : null;
    }).filter(Boolean);
    for (const [g, host] of joins) { host.satellites = (host.satellites || []).concat(g); groups = groups.filter((x) => x !== g); }
    for (const g of groups) {
      const main = g.cities.reduce((b, c) => (c.n > b.n ? c : b));
      g.city = main.city;
      g.cities = [main.city, ...g.cities.map((c) => c.city).filter((c) => c !== main.city)];
      g.base = g.cities.slice();                           // the group's own cities, before any satellite town joins
      for (const sat of g.satellites || []) { g.stops = g.stops.concat(sat.stops); g.cities.push(...sat.cities.map((c) => c.city)); }
      delete g.satellites;
    }
    return manualOrder(travelOrder(groups, list, trip), trip);
  }

  // ---- start and end city (ux.md Part D) ----

  // The group a start or end city names (by the same-city rule), or null: a name with no stops now is ignored.
  const groupNamed = (groups, name) => (typeof name !== "string" || !name ? null :
    groups.find((g) => g.cities.includes(name)) || groups.find((g) => g.cities.some((c) => cityKey(c) === cityKey(name))) || null);
  const pathKm = (p) => p.reduce((t, g, i) => t + (i ? km(p[i - 1], g) : 0), 0);
  const shortest = (paths) => paths.reduce((b, p) => (!b || pathKm(p) < pathKm(b) - 1e-9 ? p : b), null);

  // The start and end groups; a round trip (start = end) ends at the group nearest the start, whose days are first.
  function ends(groups, trip) {
    const s = groupNamed(groups, trip?.startCity);
    let e = groupNamed(groups, trip?.endCity);
    const round = !!s && s === e;
    if (round) e = groups.length > 1 ? nearestFrom(s, groups.filter((g) => g !== s))[0] : null;
    return { s, e, round };
  }

  // 2-opt: reverse any stretch between the fixed ends that makes the path shorter, until none does. Greedy
  // nearest-next alone doubles back once both ends are fixed (Milano > Sedico > Venezia > Verona on the way to Roma).
  function untangle(p, fixStart, fixEnd) {
    const lo = fixStart ? 1 : 0, hi = p.length - (fixEnd ? 2 : 1);
    for (let better = true; better;) {
      better = false;
      for (let i = lo; i < hi; i++) for (let k = i + 1; k <= hi; k++) {
        const q = [...p.slice(0, i), ...p.slice(i, k + 1).reverse(), ...p.slice(k + 1)];
        if (pathKm(q) < pathKm(p) - 1e-6) { p = q; better = true; }
      }
    }
    return p;
  }

  // Groups in travel order (the host centre stays the city's own centre). Neither city: from the group holding the
  // first stop added, nearest-next (as before). With a start and/or end: nearest-next forward from the start and back
  // from the end (without a start, from every group), each untangled; the shortest wins.
  function travelOrder(groups, list, trip) {
    if (!groups.length) return [];
    const { s, e } = ends(groups, trip);
    if (!s && !e) {
      const first = groups.find((g) => g.stops.includes(list[0])) || groups[0];
      return [first, ...nearestFrom(first, groups.filter((g) => g !== first))];
    }
    const mid = groups.filter((g) => g !== s && g !== e), tail = e ? [e] : [];
    const tries = s ? [[s, ...nearestFrom(s, mid), ...tail]]
      : mid.map((x) => [x, ...nearestFrom(x, mid.filter((y) => y !== x)), e]);
    if (e) tries.push([...(s ? [s] : []), ...nearestFrom(e, mid).reverse(), e]);
    return shortest(tries.map((p) => untangle(p, !!s, !!e)));
  }

  // ---- the traveler's own city order (trip.cityOrder, row names) ----

  // The rows trip.cityOrder names, in its order, each once. A name with no row now is skipped, not removed, so an
  // Undo that brings its stops back also brings back its place.
  function listedGroups(groups, trip) {
    const out = [];
    for (const n of Array.isArray(trip?.cityOrder) ? trip.cityOrder : []) {
      const g = groupNamed(groups, n);
      if (g && !out.includes(g)) out.push(g);
    }
    return out;
  }

  // The traveler's order wins over the automatic one (ux.md E4): the start row first and the end row last (a round
  // trip pins only the start: its last row is the app's guess), the listed rows in her order between them, and each
  // row she hasn't listed (a city added later) right after the row before it in the automatic order, or at the start
  // of the middle when that row is the start or there is none.
  function manualOrder(order, trip) {
    const listed = listedGroups(order, trip);
    if (!listed.length) return order;
    const { s, e, round } = ends(order, trip), end = round ? null : e;
    const mid = listed.filter((g) => g !== s && g !== end);
    order.forEach((g, i) => {
      if (g === s || g === end || mid.includes(g)) return;
      mid.splice(i && mid.includes(order[i - 1]) ? mid.indexOf(order[i - 1]) + 1 : 0, 0, g);
    });
    return [...(s ? [s] : []), ...mid, ...(end ? [end] : [])];
  }

  const orderName = (n) => typeof n === "string" && n.length > 0 && n.length <= RULES.cityNameMax;

  // The patch to save ({ cityOrder }, for Store.updateTrip) for the order names asks for: every current row by its
  // main city, in the order cityOrder() then gives (pins kept, rows not named placed by the rule above), each once.
  // Names with no row now (from names or the saved order) stay, after the name before them, so a row whose stops come
  // back (Undo) takes its place again. At most 60: names with no row go first. No usable name: { cityOrder: null }.
  function setCityOrder(trip, stops, names) {
    const want = [...new Set((Array.isArray(names) ? names : []).filter(orderName))];
    if (!want.length) return { cityOrder: null };
    const rows = cityGroups(usable(stops), { ...trip, cityOrder: want }), next = rows.map((g) => g.city), kept = new Set();
    for (const list of [want, Array.isArray(trip?.cityOrder) ? trip.cityOrder.filter(orderName) : []]) {
      let after = -1;
      for (const n of list) {
        const g = groupNamed(rows, n);
        if (g) after = next.indexOf(g.city);
        else if (!next.some((x) => cityKey(x) === cityKey(n))) { next.splice(++after, 0, n); kept.add(n); }
      }
    }
    for (let i = next.length - 1; i >= 0 && next.length > RULES.maxCityOrder; i--) if (kept.has(next[i])) next.splice(i, 1);
    return { cityOrder: next.slice(0, RULES.maxCityOrder) };
  }
  const resetCityOrder = () => ({ cityOrder: null });

  // One step up or down for the row named (any city in it). -> { names, position, count, blocked }: names is the
  // order to save (setCityOrder's list) or null when nothing moved; position (1-based, 0 = no such row) and count are
  // in rows after the move. blocked: null, "start" (the start row, or a move above it), "end" (the end row, or a move
  // below it), or "edge" (already first or last, an unknown name or direction).
  function moveCity(trip, stops, name, dir) {
    const rows = cityGroups(usable(stops), trip), { s, e, round } = ends(rows, trip), end = round ? null : e;
    const g = groupNamed(rows, name), i = rows.indexOf(g), j = dir === "up" ? i - 1 : dir === "down" ? i + 1 : i;
    const stay = (blocked) => ({ names: null, position: i + 1, count: rows.length, blocked });
    if (!g) return stay("edge");
    if (g === s || rows[j] === s) return stay("start");
    if (g === end || rows[j] === end) return stay("end");
    if (j === i || j < 0 || j >= rows.length) return stay("edge");
    const order = rows.map((x) => x.city);
    [order[i], order[j]] = [order[j], order[i]];
    return { names: setCityOrder(trip, stops, order).cityOrder, position: j + 1, count: rows.length, blocked: null };
  }

  // The trip's city groups in travel order, for the setup, By city and Budget: [{ city, cities, start, end, lat, lng, stops }]
  // (lat, lng: the row's own centre, before satellite towns join; stops: ids of every stop in the row, satellites too).
  // A round trip marks one group with both start and end.
  function cityOrder(trip, stops) {
    const groups = cityGroups(usable(stops), trip), { s, round } = ends(groups, trip);
    const e = round ? s : groupNamed(groups, trip?.endCity);
    return groups.map((g) => ({ city: g.city, cities: g.cities.slice(), start: g === s, end: g === e,
      lat: g.lat, lng: g.lng, stops: g.stops.map((x) => x.id) }));
  }

  // The group's main city a start or end name stands for now, or null (no stops there now: "Milano (no places now)").
  const matchCity = (trip, stops, name) => groupNamed(cityGroups(usable(stops), trip), name)?.city ?? null;

  // True when a saved plan doesn't begin in the start city's group or end in the end city's (ux.md D2.B).
  // A round trip only checks the start: the end city's days are at the start.
  function orderStale(trip, stops) {
    const ok = new Set(tripDates(trip));
    const days = (Array.isArray(trip?.days) ? trip.days : []).filter((d) => d && typeof d.city === "string" && ok.has(d.date));
    if (!days.length) return false;
    const groups = cityGroups(usable(stops), trip), { s, round } = ends(groups, trip);
    const e = round ? null : groupNamed(groups, trip?.endCity);
    if ((!!s && groupNamed(groups, days[0].city) !== s) || (!!e && groupNamed(groups, days[days.length - 1].city) !== e)) return true;
    // With the traveler's own order, the middle too (ux.md E8): the rows with days must first appear in trip.days in
    // the order cityOrder() gives now. Without one, only the ends count (as before): the automatic order is a draft
    // that shifts as places are added, and clearing a start city or Reset flags nothing.
    if (!listedGroups(groups, trip).length) return false;
    const seq = [];
    for (const d of days) { const g = groupNamed(groups, d.city); if (g && !seq.includes(g)) seq.push(g); }
    return groups.filter((g) => seq.includes(g)).some((g, i) => g !== seq[i]);
  }

  // Moves between rows (in the current order) that make a long travel day:
  // [{ from, to, km, reason, fromAt: { lat, lng }, toAt: { lat, lng } }], from / to the rows' main cities, km the
  // straight line between the rows' own centres (fromAt, toAt; one decimal, the UI rounds). reason "far": over
  // RULES.longLegKm; "wholeDay": over RULES.wholeDayLegKm into or out of a row that is a whole day by itself (one
  // day's worth of visits, over wholeDayShare of it: Cinque Terre) or has a day marked day trip or night away.
  // No leg from the last row back to the first (a round trip's way home).
  function longLegs(trip, stops) {
    const rows = cityGroups(usable(stops), trip);
    const marked = new Set((Array.isArray(trip?.days) ? trip.days : []).filter((d) => d && DAY_TYPES.includes(d.type))
      .map((d) => groupNamed(rows, d.city)).filter(Boolean));
    const whole = (g) => marked.has(g) || (groupLoad(g) > RULES.wholeDayShare * RULES.dayMin && groupLoad(g) <= RULES.dayMin &&
      g.stops.length <= RULES.perDay);
    const at = (g) => ({ lat: +g.lat.toFixed(5), lng: +g.lng.toFixed(5) });
    const out = [];
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1], b = rows[i], d = km(a, b);
      const reason = d > RULES.longLegKm ? "far" : d > RULES.wholeDayLegKm && (whole(a) || whole(b)) ? "wholeDay" : null;
      if (reason) out.push({ from: a.city, to: b.city, km: Math.round(d * 10) / 10, reason, fromAt: at(a), toAt: at(b) });
    }
    return out;
  }
  const groupLoad = (g) => g.stops.reduce((t, s) => t + stopLoad(s), 0);

  // ---- days per city ----

  function suggestDays(trip, stops) {
    const groups = cityGroups(usable(stops), trip);
    const out = groups.map((g) => ({ city: g.city, cities: g.cities, stops: g.stops.length,
      days: Math.max(1, Math.ceil(g.stops.length / RULES.perDay), Math.ceil(groupLoad(g) / RULES.dayMin)) }));
    const n = tripDates(trip).length;
    if (!n || !out.length) return out;                     // no dates: what the stops need ("suggested")
    const sum = () => out.reduce((t, c) => t + c.days, 0);
    while (sum() > n) {
      // Take a day from the city that stays least busy; a city drops to 0 only when there are more cities than days.
      let pick = -1, best = Infinity;
      out.forEach((c, i) => { if (c.days > 1 && c.stops / (c.days - 1) <= best) { best = c.stops / (c.days - 1); pick = i; } });
      if (pick < 0) out.forEach((c, i) => { if (c.days > 0 && c.stops <= best) { best = c.stops; pick = i; } });
      out[pick].days--;
    }
    while (sum() < n) {
      let pick = 0;
      out.forEach((c, i) => { if (c.stops / c.days > out[pick].stops / out[pick].days) pick = i; });
      out[pick].days++;
    }
    return out;
  }

  // ---- opening hours ----

  const entryOf = (hours, id) => (hours && typeof hours.get === "function" ? hours.get(id) : undefined);
  const validPeriods = (entry) => (Array.isArray(entry?.periods) ? entry.periods : [])
    .filter((p) => Number.isInteger(p?.open?.day) && p.open.day >= 0 && p.open.day <= 6);

  // Open at some point on that date's weekday (place local time). No hours or an unreadable date: null.
  function isOpenOn(entry, date) {
    const periods = validPeriods(entry), wd = weekday(date);
    if (!periods.length || !Number.isFinite(wd)) return null;
    if (periods.some((p) => !p.close)) return true;        // a period with no close: open 24 hours
    return periods.some((p) => p.open.day === wd);
  }

  // Open at that time on that date (place local time). Minutes are counted from Sunday 00:00 over one week;
  // a period that closes after Saturday midnight wraps round to the next Sunday.
  function isOpenAt(entry, date, time) {
    const periods = validPeriods(entry), wd = weekday(date), t = timeMin(time);
    if (!periods.length || !Number.isFinite(wd) || !Number.isFinite(t)) return null;
    if (periods.some((p) => !p.close)) return true;
    const WEEK = 7 * 1440, at = wd * 1440 + t;
    const mins = (x) => (Number.isInteger(x?.day) ? x.day * 1440 + (x.hour || 0) * 60 + (x.minute || 0) : NaN);
    return periods.some((p) => {
      const a = mins(p.open); let b = mins(p.close);
      if (!Number.isFinite(b)) return false;
      if (b <= a) b += WEEK;
      return (at >= a && at < b) || (at + WEEK >= a && at + WEEK < b);
    });
  }

  // ---- the plan ----

  // Days per group. daysPerCity: suggestDays()'s list (possibly edited), or { city: days }; an entry for any
  // member city counts for its group. Missing: suggestDays(). Groups come in the order the list names them, or in
  // travel order when the trip has a start or end city.
  function groupCounts(trip, groups, stops, daysPerCity) {
    const entries = Array.isArray(daysPerCity) ? daysPerCity.filter((c) => c && typeof c.city === "string")
      : daysPerCity && typeof daysPerCity === "object" ? Object.entries(daysPerCity).map(([city, days]) => ({ city, days }))
      : suggestDays(trip, stops);
    const days = (n) => (Number.isInteger(n) && n > 0 ? n : 0);
    const out = [];
    for (const e of entries) {
      const g = groups.find((x) => x.cities.includes(e.city));
      if (!g) continue;
      const have = out.find((o) => o.group === g);
      if (have) have.days += days(e.days); else out.push({ group: g, days: days(e.days) });
    }
    // A start or end city, or the traveler's own order, fixes the order, whatever order the list has (a setup made
    // before they were chosen).
    const { s, e } = ends(groups, trip);
    if (!Array.isArray(daysPerCity) || s || e || listedGroups(groups, trip).length) out.sort((x, y) => groups.indexOf(x.group) - groups.indexOf(y.group));
    return out.concat(groups.filter((g) => !out.some((o) => o.group === g)).map((g) => ({ group: g, days: 0 })));
  }

  // A day's budget: half on the trip's first and last day, a travel day on the first day in each new city,
  // a whole day for a group that is a one-day trip with a full day of load (Cinque Terre).
  function budget(days, i, wholeDay) {
    if (wholeDay) return RULES.dayMin;
    if (i === 0 || i === days.length - 1) return RULES.halfDayMin;
    return days[i - 1].city !== days[i].city ? RULES.travelDayMin : RULES.dayMin;
  }

  // Cuts route (with load[]) into caps.length contiguous days. Returns the chunk sizes.
  // 1. proportional to each day's free budget; 2. each boundary moves (up to gapSearch stops) to the largest
  // walking gap; 3. a day over its stop cap passes a boundary stop on toward the nearest day with room.
  function cutRoute(route, load, caps, maxCount, pinnedCount) {
    const n = route.length, K = caps.length, capSum = caps.reduce((t, c) => t + c, 0);
    const total = load.reduce((t, w) => t + w, 0) || 1;
    const size = new Array(K).fill(0);
    let before = 0;
    route.forEach((s, i) => {
      const mid = (before + load[i] / 2) / total;       // where this stop sits along the route, 0..1
      before += load[i];
      let k = 0, edge = caps[0] / capSum;
      while (mid > edge && k < K - 1) edge += caps[++k] / capSum;
      size[k]++;
    });
    // Boundaries as route indexes: day k is route[b[k] .. b[k+1]).
    const b = [0];
    size.forEach((z, k) => b.push(b[k] + z));
    for (let k = 1; k < K; k++) {
      let best = b[k], bestGap = -1;
      for (let c = Math.max(b[k - 1], b[k] - RULES.gapSearch, 1); c <= Math.min(b[k + 1], b[k] + RULES.gapSearch, n - 1); c++) {
        const gap = walkMinutes(route[c - 1], route[c]);
        if (gap > bestGap || (gap === bestGap && Math.abs(c - b[k]) < Math.abs(best - b[k]))) { best = c; bestGap = gap; }
      }
      if (bestGap >= 0) b[k] = best;
    }
    for (let k = 0; k < K; k++) size[k] = b[k + 1] - b[k];
    const count = (k) => size[k] + pinnedCount[k];
    for (;;) {
      const k = size.findIndex((z, i) => z > 0 && count(i) > maxCount[i]);
      if (k < 0) break;
      let j = -1;
      for (let d = 1; d < K && j < 0; d++) {
        if (k + d < K && count(k + d) < maxCount[k + d]) j = k + d;
        else if (k - d >= 0 && count(k - d) < maxCount[k - d]) j = k - d;
      }
      if (j < 0) break;                                   // every day is full: the plan reports it in over
      size[k]--; size[j]++;                               // days between k and j each pass one stop on: same count
    }
    return size;
  }

  // One group on its days (idx = day indexes): the nearest-next route of its free stops, each day's budget and stop
  // cap, and whether it needs more days. all = every stop of the group (for the whole-day rule). Changes nothing.
  function measure(trip, days, city, free, all, idx, used, pinCount) {
    const hotel = stayFor(trip, city);
    const route = !free.length ? [] : hotel ? nearestFrom(hotel, free) : [free[0], ...nearestFrom(free[0], free.slice(1))];
    const load = route.map((s, i) => stopLoad(s) + leg(i ? route[i - 1] : hotel, s));
    const whole = idx.length === 1 && all.reduce((t, s) => t + stopLoad(s), 0) > RULES.wholeDayShare * RULES.dayMin;
    const budgets = idx.map((i) => budget(days, i, whole));
    const need = load.reduce((t, w) => t + w, 0) + idx.reduce((t, i) => t + used[i], 0);
    const have = budgets.reduce((t, x) => t + x, 0);
    const pinsHere = idx.reduce((t, i) => t + pinCount[i], 0);
    const maxCount = budgets.map((x) => (x < RULES.dayMin ? RULES.maxStopsHalf : RULES.maxStops));
    const extraMin = need - have, extraStops = route.length + pinsHere - maxCount.reduce((t, x) => t + x, 0);
    const over = route.length && (extraMin > 0 || extraStops > 0) ? { city, given: idx.length,
      needed: idx.length + Math.max(1, Math.ceil(extraMin / RULES.dayMin), Math.ceil(extraStops / RULES.maxStops)) } : null;
    return { route, load, budgets, maxCount, over };
  }

  // Cuts a measured route into its days and writes out.assign; with hours, a stop closed on its day goes to the
  // nearest open day of the same group (out.moved), or stays and is listed in out.closedAll.
  function fill(m, idx, days, used, pinCount, hours, out) {
    let caps = idx.map((i, k) => Math.max(0, m.budgets[k] - used[i]));
    if (!caps.some((c) => c > 0)) caps = idx.map(() => 1);  // pins fill every day: share the rest evenly
    const size = cutRoute(m.route, m.load, caps, m.maxCount, idx.map((i) => pinCount[i]));
    let at = 0;
    size.forEach((z, k) => { for (const s of m.route.slice(at, at + z)) out.assign[s.id] = days[idx[k]].date; at += z; });
    // 4. With hours: a stop closed on its day goes to the nearest open day of the same group.
    for (const s of m.route) {
      const entry = entryOf(hours, s.id), from = out.assign[s.id];
      if (isOpenOn(entry, from) !== false) continue;
      const groupDates = idx.map((i) => days[i].date);
      const here = groupDates.indexOf(from);
      const to = groupDates.map((d, j) => [d, Math.abs(j - here), j]).sort((x, y) => x[1] - y[1] || x[2] - y[2])
        .find(([d]) => isOpenOn(entry, d) === true)?.[0];
      if (to) {
        out.assign[s.id] = to;
        out.moved.push({ id: s.id, from, to, closedDays: [0, 1, 2, 3, 4, 5, 6].filter((wd) => !validPeriods(entry).some((p) => p.open.day === wd)) });
      } else out.closedAll.push(s.id);
    }
  }

  function planDays(trip, stops, daysPerCity, hours) {
    const list = usable(stops), dates = tripDates(trip);
    const plan = { days: [], assign: Object.create(null), moved: [], closedAll: [], unplanned: [], fixedClosed: [],
      fixedLost: [], load: Object.create(null), over: [], orderConflicts: [] };
    const lost = (s) => { plan.unplanned.push(s.id); if (TIME.test(s.time)) plan.fixedLost.push(s.id); };
    if (!dates.length) { list.forEach((s) => (pinned(s) ? lost(s) : plan.unplanned.push(s.id))); return plan; }

    // 1. Lay the groups over the dates in order. Spare dates go to the last group with days.
    const groups = cityGroups(list, trip);
    const counts = groupCounts(trip, groups, list, daysPerCity);
    const groupOf = [];                                    // day index -> group
    for (const c of counts) for (let k = 0; k < c.days && plan.days.length < dates.length; k++) {
      groupOf.push(c.group); plan.days.push({ date: dates[plan.days.length], city: c.group.city });
    }
    const lastGroup = groupOf.length ? groupOf[groupOf.length - 1] : counts[0]?.group;
    while (plan.days.length < dates.length && lastGroup) {
      groupOf.push(lastGroup); plan.days.push({ date: dates[plan.days.length], city: lastGroup.city });
    }
    const dayIndex = new Map(plan.days.map((d, i) => [d.date, i]));

    // 2. Pinned stops stay on their day (any city), even when closed: fixed-time ones closed that day are
    // reported in fixedClosed. A pinned day outside the trip makes the stop unplanned; a fixed-time one is also
    // listed in fixedLost, and nothing is cleared here (the UI asks the traveler first).
    const used = plan.days.map(() => 0), pinCount = plan.days.map(() => 0);
    for (const s of list) {
      if (!pinned(s)) continue;
      if (!dayIndex.has(s.day)) { lost(s); continue; }
      const i = dayIndex.get(s.day);
      plan.assign[s.id] = s.day; used[i] += stopLoad(s); pinCount[i]++;
      // Kept on its date even when the order gives that date to another city: said so for the setup (ux.md D6).
      if (!groupOf[i].stops.includes(s)) {
        plan.orderConflicts.push({ stopId: s.id, date: s.day, city: groups.find((g) => g.stops.includes(s))?.city ?? s.city,
          dayCity: plan.days[i].city, fixed: TIME.test(s.time) });
      }
      if (TIME.test(s.time) && isOpenOn(entryOf(hours, s.id), s.day) === false) plan.fixedClosed.push(s.id);
    }

    // 3. Per group: nearest-next route (from the hotel when there is one), cut into the group's days.
    for (const g of groups) {
      const idx = plan.days.map((d, i) => (groupOf[i] === g ? i : -1)).filter((i) => i >= 0);
      const m = measure(trip, plan.days, g.city, g.stops.filter((s) => !pinned(s)), g.stops, idx, used, pinCount);
      if (m.over) plan.over.push(m.over);                   // "Roma needs about 7 days; it has 6"
      if (!m.route.length) continue;
      if (!idx.length) { plan.unplanned.push(...m.route.map((s) => s.id)); continue; }
      fill(m, idx, plan.days, used, pinCount, hours, plan);
    }

    // 5. Minutes per day (visits, overhead and legs in nearest-next order from the hotel), for the UI's "full day".
    plan.days.forEach((d, i) => {
      const here = list.filter((s) => plan.assign[s.id] === d.date), hotel = stayFor(trip, d.city);
      const order = hotel ? nearestFrom(hotel, here) : here.length ? [here[0], ...nearestFrom(here[0], here.slice(1))] : [];
      plan.load[d.date] = order.reduce((t, s, k) => t + stopLoad(s) + leg(k ? order[k - 1] : hotel, s), 0);
    });

    // 6. A day the traveler marked (day trip, night away) keeps its mark while its group still has a day.
    keepMarks(trip, groups, groupOf, plan.days);
    return plan;
  }

  // The mark goes to the same date if the group still has it, else to the group's first unmarked day. Only checked
  // values are copied (as store.js cleans them), so a re-plan never writes a mark the store would drop.
  function keepMarks(trip, groups, groupOf, days) {
    for (const d of Array.isArray(trip?.days) ? trip.days : []) {
      if (!d || typeof d.city !== "string" || !DAY_TYPES.includes(d.type)) continue;
      const g = groups.find((x) => x.cities.includes(d.city));
      const idx = days.map((x, i) => (g && groupOf[i] === g && !x.type ? i : -1)).filter((i) => i >= 0);
      if (!idx.length) continue;
      const i = idx.find((j) => days[j].date === d.date) ?? idx[0], mark = { type: d.type };
      if (d.type === "dayTrip" && typeof d.host === "string" && d.host.length > 0 && d.host.length <= 120) mark.host = d.host;
      if (d.type === "dayTrip" && Number.isInteger(d.eachWayMin) && d.eachWayMin >= 0 && d.eachWayMin <= 1440) mark.eachWayMin = d.eachWayMin;
      days[i] = { ...days[i], ...mark };
    }
  }

  // The hotel for a city (trip.stays, one per city in v1), or null.
  function stayFor(trip, city) {
    const st = Array.isArray(trip?.stays) ? trip.stays.find((x) => x && x.city === city && hasLL(x)) : null;
    return st || null;
  }

  // The stops with the plan written in: day set from assign; others lose day, except pinned stops,
  // which keep their day and time so they come back if the dates grow again.
  function applyPlan(stops, plan) {
    const assign = plan?.assign || {};
    return (Array.isArray(stops) ? stops : []).map((s) => {
      if (!s || typeof s !== "object") return s;
      if (typeof s.id === "string" && Object.prototype.hasOwnProperty.call(assign, s.id)) return { ...s, day: assign[s.id] };
      if (pinned(s) || !("day" in s)) return s;
      const { day, ...rest } = s;
      return rest;
    });
  }

  // Ids of stops on no planned day: no day, or a day that is not in trip.days within the trip's dates.
  function unplannedStops(trip, stops) {
    const dates = new Set(tripDates(trip));
    const planned = new Set((Array.isArray(trip?.days) ? trip.days : []).map((d) => d?.date).filter((d) => dates.has(d)));
    return usable(stops).filter((s) => !planned.has(s.day)).map((s) => s.id);
  }

  // ---- one day ----

  // Fixed-time stops in time order; the rest nearest-next from the hotel (or the first stop), fitted around
  // the fixed times on a rough clock from 9:30 with a lunch hour.
  function dayStops(trip, stops, date) {
    const today = usable(stops).filter((s) => s.day === date);
    const timed = today.filter((s) => TIME.test(s.time)).sort((a, b) => timeMin(a.time) - timeMin(b.time));
    const rest = today.filter((s) => !TIME.test(s.time));
    const city = (Array.isArray(trip?.days) ? trip.days : []).find((d) => d?.date === date)?.city;
    let pos = stayFor(trip, city), clock = RULES.startMin, lunched = false;
    const out = [];
    const go = (s) => {
      clock = Math.max(clock + leg(pos, s), TIME.test(s.time) ? timeMin(s.time) : 0) + stopLoad(s);
      if (!lunched && clock > RULES.lunchAt) { clock += RULES.lunchMin; lunched = true; }
      pos = s; out.push(s);
    };
    while (rest.length || timed.length) {
      const next = rest.length ? nearestFrom(pos, rest)[0] : null;
      const fixed = timed[0];
      if (fixed && (!next || clock + leg(pos, next) + stopLoad(next) + leg(next, fixed) > timeMin(fixed.time))) {
        go(timed.shift());
      } else { rest.splice(rest.indexOf(next), 1); go(next); }
    }
    return out;
  }

  // ---- suggestions: what to do when the plan has a problem (recommendations.md, ux.md Part C) ----
  // They read the saved plan (trip.days and each stop's day), never act on their own, and every option is a plain
  // description that applySuggestion() carries out. Ids are problem signatures: "Not now" hides a card until that
  // problem changes. trip.dismissed also holds "keep:<a>-<b>" (Keep both, forever) and "transit:<a>-<b>" (a leg taken
  // by transit); "Show hidden" clears only the plain ids.

  const RANK = ["fixedClosed", "cityOver", "farTown", "closedAll", "dayFull", "duplicate", "farApart"]; // ux.md C4
  const SEVERITY = { fixedClosed: "high", cityOver: "high", farTown: "medium", closedAll: "medium", dayFull: "medium",
    duplicate: "low", farApart: "low" };
  const MAX_DISMISSED = 200;
  const CHAIN = /mcdonald|starbucks|burger king|\bkfc\b|subway|domino'?s|pizza hut|dunkin|five guys/i;
  const SHOP = /\bshop|\bstore\b|boutique|outlet|bottega|negozio|tienda|leather|souvenir|\bmall\b/i;
  // One ticket or one walk: these stay together on a day (Colosseum + Forum + Palatine).
  const BUNDLES = [/colosse(um|o)|roman forum|foro romano|palatin/i, /musei vaticani|vatican museum|sistine|cappella sistina/i];
  const FILLER = new Set(("porta portoni portone vicolo via viale piazza piazzale calle corso strada the of and di del della " +
    "delle dei degli da de la le il lo gli el los las saint san santa sant santo chiesa church basilica museum museo").split(" "));
  const ADDRESS = /^(via|vicolo|viale|calle|corso|strada|rue|avenida|avenue)\b/i;

  const copy = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
  const sig = (list) => hash(list.map((s) => s.id).sort().join(","));
  const plusDays = (date, n) => iso(dayMs(date) + n * DAY);
  const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  const dismissedOf = (trip) => (Array.isArray(trip?.dismissed) ? trip.dismissed.filter((x) => typeof x === "string") : []);
  const pairKey = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  const movable = (s, day) => !pinned(s) && s.must !== true && !BUNDLES.some((re) => re.test(s.name) && day.some((o) => o !== s && re.test(o.name)));
  const names = (list) => list.map((s) => s.name);

  // The saved plan, read once: days, the stops on each day, groups and their blocks of days, loads and budgets.
  function context(trip, stops) {
    const list = usable(stops), dates = tripDates(trip);
    const days = Array.isArray(trip?.days) ? trip.days.filter((d) => d && typeof d.city === "string") : [];
    const aligned = dates.length > 0 && days.length === dates.length && days.every((d, i) => d.date === dates[i]);
    const groups = cityGroups(list, trip);
    const key = (city) => groups.find((g) => g.cities.includes(city))?.city ?? city;
    const on = days.map((d) => list.filter((s) => s.day === d.date));
    const used = on.map((l) => l.filter(pinned).reduce((t, s) => t + stopLoad(s), 0));
    const pinCount = on.map((l) => l.filter(pinned).length);
    const block = (k) => days.map((d, i) => (key(d.city) === k ? i : -1)).filter((i) => i >= 0);
    const loadOf = (l, i) => {
      const order = dayStops(trip, l, days[i].date), hotel = stayFor(trip, days[i].city);
      return order.reduce((t, s, k) => t + stopLoad(s) + leg(k ? order[k - 1] : hotel, s), 0);
    };
    const budgetAt = (i) => { const b = block(key(days[i].city));
      return budget(days, i, b.length === 1 && on[i].reduce((t, s) => t + stopLoad(s), 0) > RULES.wholeDayShare * RULES.dayMin); };
    const capAt = (i) => (budgetAt(i) < RULES.dayMin ? RULES.maxStopsHalf : RULES.maxStops);
    // The group on its days as saved (stops moved to Unplanned stay out). drop: ids to leave out (what if).
    const measureGroup = (k, drop = new Set(), idx = block(k), d = days) => {
      const dd = new Set(idx.map((i) => d[i].date)), all = list.filter((s) => dd.has(s.day) && !drop.has(s.id));
      return measure(trip, d, k, all.filter((s) => !pinned(s)), all, idx, used, pinCount);
    };
    return { trip, list, dates, days, aligned, groups, key, on, block, loadOf, budgetAt, capAt, measureGroup,
      over: groups.map((g) => measureGroup(g.city).over).filter(Boolean) };
  }

  // Not part of its day's cluster: a stop outside the base cities of the day's group (a satellite town such as the
  // Tower of Pisa on a Firenze day, or a booked stop from another city), or any stop on a day held by a town (marked
  // day trip or overnight, or a small group's only day: Sedico and Belluno). Town stops are why that day exists.
  function townStop(cx, s) {
    const day = cx.days.find((d) => d.date === s.day);
    if (!day) return false;
    const g = cx.groups.find((x) => x.city === cx.key(day.city));
    if (!g || DAY_TYPES.includes(day.type) || !g.base.includes(s.city)) return true;
    return g.stops.length <= RULES.satelliteStops && cx.block(g.city).length === 1;
  }

  // Lowest priority first (recommendations.md rule 8): duplicates, chain food, shops, then the stop farthest from
  // its day's other stops, then the shortest visit. Only stops a suggestion may move (no fixed, must-see or bundle).
  // Town stops are left out of "farthest" (on both sides): they are why that day trip exists.
  function byPriority(cx, cands, dupDrop) {
    const tier = (s) => (dupDrop.has(s.id) ? 0 : CHAIN.test(s.name) ? 1 : SHOP.test(s.name) ? 2 : 3);
    const spread = (s) => {
      if (townStop(cx, s)) return 0;
      const o = cx.list.filter((x) => x !== s && x.day === s.day && !townStop(cx, x));
      return o.length ? km(s, { lat: o.reduce((t, x) => t + x.lat, 0) / o.length, lng: o.reduce((t, x) => t + x.lng, 0) / o.length }) : 0;
    };
    return cands.map((s) => [s, tier(s), spread(s), visitMinutes(s)])
      .sort((a, b) => a[1] - b[1] || b[2] - a[2] || a[3] - b[3] || (a[0].id < b[0].id ? -1 : 1)).map((x) => x[0]);
  }

  // "Add a day" after a block: allowed when no booked stop sits on a later day (their dates would move).
  function addDayOption(cx, k, extra = {}) {
    const b = cx.block(k), last = b[b.length - 1];
    if (cx.on.slice(last + 1).some((l) => l.some(pinned))) return null;
    const endDate = plusDays(cx.dates[cx.dates.length - 1], 1);
    return { id: "addDay", apply: { type: "addDay", city: k, after: last }, params: { city: k, endDate },
      hint: { costDays: 1, endDate }, ...extra };
  }

  // A. A city needs more days than it has.
  function cityOver(cx, dupDrop) {
    return cx.over.filter((o) => o.needed > o.given).map((o) => {
      const k = o.city, b = cx.block(k), opts = [];
      // 1. A touching day of another group that can spare it (most slack, then fewest stops lost, then earlier).
      const donors = [b[0] - 1, b[b.length - 1] + 1].filter((j) => j >= 0 && j < cx.days.length).map((j) => {
        const dk = cx.key(cx.days[j].city), db = cx.block(dk), here = cx.on[j];
        if (dk === k || cx.days[j].type || here.some(pinned)) return null;
        const lone = db.length === 1 && here.length <= RULES.satelliteStops && here.every((s) => s.must !== true) &&
          here.reduce((t, s) => t + stopLoad(s), 0) <= RULES.halfDayMin;
        if (lone) return { j, dk, slack: 1, lost: here };
        if (db.length < 2) return null;
        const hyp = cx.days.map((d, i) => (i === j ? { ...d, city: k } : d));
        if (cx.measureGroup(dk, new Set(), db.filter((i) => i !== j), hyp).over) return null;
        const need = Math.max(1, Math.ceil(cx.measureGroup(dk).load.reduce((t, w) => t + w, 0) / RULES.dayMin));
        return { j, dk, slack: db.length - need, lost: [] };
      }).filter(Boolean).sort((x, y) => y.slack - x.slack || x.lost.length - y.lost.length || x.j - y.j);
      const d = donors[0];
      if (d) {
        const g = cx.groups.find((x) => x.city === d.dk);
        opts.push({ id: "useDay", apply: { type: "giveDay", date: cx.days[d.j].date, to: k, from: d.lost.length ? null : d.dk,
          unplan: d.lost.map((s) => s.id) }, params: { donor: d.dk, donorCities: g ? g.cities : [d.dk], date: cx.days[d.j].date,
          city: k, n: d.lost.length }, hint: { costDays: 0, unplanned: names(d.lost) } });
      }
      // 3. Move the fewest low-priority stops that bring the city within its days.
      const cands = byPriority(cx, b.flatMap((i) => cx.on[i].filter((s) => movable(s, cx.on[i]))), dupDrop);
      const drop = new Set(), out = [];
      for (const s of cands) { if (!cx.measureGroup(k, drop).over) break; drop.add(s.id); out.push(s); }
      if (out.length && !cx.measureGroup(k, drop).over) {
        opts.push({ id: "unplan", apply: { type: "unplan", stopIds: out.map((s) => s.id), resplit: k },
          params: { city: k, n: out.length }, hint: { unplanned: names(out) } });
      }
      // 2b. Add a day (the end date moves): last, because it changes the dates.
      const add = addDayOption(cx, k);
      if (add) opts.push(add);
      const g = cx.groups.find((x) => x.city === k);
      return { id: `over:${k}:${o.given}:${o.needed}`, kind: "cityOver", where: { city: k, date: cx.days[b[0]].date },
        params: { city: k, cities: g ? g.cities : [k], needed: o.needed, given: o.given }, options: opts };
    });
  }

  // B. A day over its time budget or its stop cap.
  function dayFull(cx, dupDrop) {
    const out = [];
    cx.days.forEach((d, i) => {
      const here = cx.on[i], min = cx.loadOf(cx.list, i), budgetMin = cx.budgetAt(i);
      if (!here.length || (min <= budgetMin && here.length <= cx.capAt(i))) return;
      const k = cx.key(d.city), opts = [];
      // 1. The boundary stop to the day before (else after) in the same city, if it has room.
      const order = dayStops(cx.trip, cx.list, d.date);
      for (const j of [i - 1, i + 1]) {
        if (j < 0 || j >= cx.days.length || cx.key(cx.days[j].city) !== k) continue;
        const s = (j < i ? order : order.slice().reverse()).find((x) => movable(x, here));
        if (!s) continue;
        const hyp = cx.list.map((x) => (x === s ? { ...x, day: cx.days[j].date } : x));
        if (cx.loadOf(hyp, j) > cx.budgetAt(j) || cx.on[j].length + 1 > cx.capAt(j)) continue;
        opts.push({ id: "moveToDay", apply: { type: "moveStop", stopId: s.id, to: cx.days[j].date },
          params: { stop: s.name, stopId: s.id, day: cx.days[j].date } });
        break;
      }
      // 2. The lowest priority stop to Unplanned.
      const low = byPriority(cx, here.filter((s) => movable(s, here)), dupDrop)[0];
      if (low) opts.push({ id: "unplan", apply: { type: "unplan", stopIds: [low.id] }, params: { stop: low.name, stopId: low.id },
        hint: { unplanned: [low.name] } });
      // 3. The whole city is short of days: add one.
      const add = cx.over.some((o) => o.city === k && o.needed > o.given) ? addDayOption(cx, k) : null;
      if (add) opts.push(add);
      out.push({ id: `full:${d.date}:${sig(here)}`, kind: "dayFull", where: { city: k, date: d.date },
        params: { date: d.date, city: k, min, hours: Math.round(min / 30) / 2, n: here.length, budget: budgetMin }, options: opts });
    });
    return out;
  }

  // C. A small town far from every base holds a whole day (Sedico and Belluno from Venice).
  function farTown(cx) {
    const out = [];
    for (const g of cx.groups) {
      const b = cx.block(g.city);
      if (b.length !== 1) continue;
      const i = b[0], here = cx.on[i], day = cx.days[i];
      const load = here.reduce((t, s) => t + stopLoad(s), 0);
      // The trip's first or last day is where the traveler arrives or leaves anyway (Milan as the arrival city).
      if (i === 0 || i === cx.days.length - 1 || day.type || !here.length || here.length > RULES.satelliteStops || load > RULES.halfDayMin ||
        here.some((s) => cx.key(s.city) !== g.city)) continue;
      const host = cx.groups.filter((h) => h !== g && h.stops.length > RULES.satelliteStops && cx.block(h.city).length)
        .reduce((best, h) => (!best || km(g, h) < km(g, best) ? h : best), null);
      if (!host || km(g, host) <= RULES.satelliteKm) continue;
      const dist = km(g, host), eachWayMin = Math.max(30, Math.round(dist / RULES.transitKmh * 2) * 30);
      const hb = cx.block(host.city), opts = [];
      const fixed = here.some(pinned), keepsAll = here.every((s) => !pinned(s) && s.must !== true);
      // 1. A day trip from the host: the day sits next to the host's days (moved there if no booked stop shifts).
      let move = null;
      if (i !== hb[hb.length - 1] + 1 && i !== hb[0] - 1) {
        const to = i > hb[hb.length - 1] ? hb[hb.length - 1] + 1 : hb[hb.length - 1];
        const lo = Math.min(i, to), hi = Math.max(i, to);
        move = cx.on.slice(lo, hi + 1).some((l) => l.some(pinned)) ? false : { from: i, to };
      }
      if (move !== false && !fixed) {
        opts.push({ id: "dayTrip", apply: { type: "markDay", date: day.date, dayType: "dayTrip", host: host.city, eachWayMin, move },
          params: { town: g.city, host: host.city, h: eachWayMin / 60 }, hint: { costDays: 0 } });
      }
      // 4. The town to Unplanned, which frees the day for a touching city that is short (else the host, else a neighbour).
      const touching = [i - 1, i + 1].filter((j) => j >= 0 && j < cx.days.length).map((j) => cx.key(cx.days[j].city));
      const short = cx.over.filter((o) => touching.includes(o.city) && o.needed > o.given).sort((x, y) => (y.needed - y.given) - (x.needed - x.given))[0];
      const to = short ? short.city : touching.includes(host.city) ? host.city : touching[0];
      const free = to && keepsAll ? { id: "unplan", apply: { type: "freeDay", date: day.date, to, stopIds: here.map((s) => s.id), moveTo: null },
        params: { town: g.city, to }, hint: { unplanned: names(here), frees: short ? short.city : undefined } } : null;
      // 2. A night in the town.
      const night = { id: "overnight", apply: { type: "markDay", date: day.date, dayType: "overnight", move: null },
        params: { town: g.city }, hint: { costDays: 1 } };
      // 3. Both legs fit into a host day.
      const join = !to || !keepsAll ? null : hb.find((j) => cx.loadOf(cx.list, j) + load + 2 * eachWayMin <= cx.budgetAt(j) &&
        cx.on[j].length + here.length <= cx.capAt(j));
      const joinOpt = join === undefined || join === null ? null : { id: "joinHost",
        apply: { type: "freeDay", date: day.date, to, stopIds: here.map((s) => s.id), moveTo: cx.days[join].date },
        params: { host: host.city, day: cx.days[join].date }, hint: { costDays: 0, frees: short ? short.city : undefined } };
      const order = short ? [opts[0], free, night, joinOpt] : [opts[0], night, joinOpt, free];
      out.push({ id: `town:${day.date}:${sig(here)}:${host.city}`, kind: "farTown", where: { city: g.city, date: day.date },
        params: { town: g.city, towns: g.cities, host: host.city, h: eachWayMin / 60, eachWayMin, km: Math.round(dist) },
        options: order.filter(Boolean).slice(0, 3) });
    }
    return out;
  }

  // D. A stop closed on every day its city has.
  function closedAll(cx, hours) {
    const out = [];
    for (const s of cx.list) {
      const entry = entryOf(hours, s.id), i = cx.days.findIndex((d) => d.date === s.day);
      if (i < 0 || pinned(s) || !validPeriods(entry).length) continue;
      const k = cx.key(cx.days[i].city), b = cx.block(k), dates = b.map((j) => cx.days[j].date);
      if (!dates.every((d) => isOpenOn(entry, d) === false)) continue;
      const opts = [], last = b[b.length - 1];
      const after = plusDays(cx.days[last].date, 1), before = plusDays(cx.dates[0], -1);
      if (isOpenOn(entry, after) === true && !cx.on.slice(last + 1).some((l) => l.some(pinned))) {
        const endDate = plusDays(cx.dates[cx.dates.length - 1], 1);
        opts.push({ id: "addOpenDay", apply: { type: "addDay", city: k, after: last, stopId: s.id },
          params: { date: after, stop: s.name, city: k }, hint: { costDays: 1, endDate } });
      } else if (b[0] === 0 && isOpenOn(entry, before) === true) {
        opts.push({ id: "addOpenDay", apply: { type: "addDay", city: k, before: true, stopId: s.id },
          params: { date: before, stop: s.name, city: k }, hint: { costDays: 1, startDate: before } });
      }
      if (s.must !== true) opts.push({ id: "unplan", apply: { type: "unplan", stopIds: [s.id] }, params: { stop: s.name }, hint: { unplanned: [s.name] } });
      const id = `closed:${s.id}:${hash(dates.join(","))}`;
      opts.push({ id: "keep", apply: { type: "dismiss", ids: [id] }, params: { stop: s.name } });
      out.push({ id, kind: "closedAll", where: { city: k, date: s.day, stopIds: [s.id] }, params: { stop: s.name, stopId: s.id, city: k }, options: opts });
    }
    return out;
  }

  // The bookable time on that day nearest to the booked one: opening time, or closing minus visit minus 30.
  function nearestOpenTime(entry, date, time, visit) {
    const wd = weekday(date), t = timeMin(time);
    let best = null;
    for (const p of validPeriods(entry)) {
      if (p.open.day !== wd || !p.close) continue;
      const a = (p.open.hour || 0) * 60 + (p.open.minute || 0);
      const z = p.close.day === wd ? (p.close.hour || 0) * 60 + (p.close.minute || 0) : 1440;
      if (z <= a) continue;
      const c = Math.min(Math.max(t, a), Math.max(a, Math.floor((z - visit - 30) / 5) * 5));
      if (best === null || Math.abs(c - t) < Math.abs(best - t)) best = c;
    }
    return best === null || best === t || best >= 1440 ? null : hhmm(best);
  }

  // E. A booked stop on a closed day, or outside the hours.
  function fixedClosed(cx, hours) {
    const out = [];
    for (const s of cx.list) {
      const i = cx.days.findIndex((d) => d.date === s.day);
      if (i < 0 || !TIME.test(s.time)) continue;
      const entry = entryOf(hours, s.id), closedDay = isOpenOn(entry, s.day) === false;
      if (!closedDay && isOpenAt(entry, s.day, s.time) !== false) continue;
      const opts = [], k = cx.key(cx.days[i].city);
      const time = closedDay ? null : nearestOpenTime(entry, s.day, s.time, visitMinutes(s));
      if (time) opts.push({ id: "setTime", apply: { type: "setTime", stopId: s.id, time }, params: { stop: s.name, time } });
      opts.push({ id: "checkHours", apply: { type: "link", stopId: s.id }, params: { stop: s.name, stopId: s.id } });
      if (closedDay) {
        const b = cx.block(k), to = b.map((j) => [j, Math.abs(j - i)]).sort((x, y) => x[1] - y[1] || x[0] - y[0])
          .map(([j]) => cx.days[j].date).find((d) => isOpenOn(entry, d) === true);
        if (to) opts.push({ id: "unpin", apply: { type: "unpin", stopId: s.id, to }, params: { stop: s.name, day: to }, hint: { ticket: true } });
      }
      out.push({ id: `fixed:${s.id}:${s.day}:${s.time}`, kind: "fixedClosed", where: { city: k, date: s.day, stopIds: [s.id] },
        params: { stop: s.name, stopId: s.id, date: s.day, time: s.time, closedDay }, options: opts });
    }
    return out;
  }

  // F. Two stops in a row too far apart to walk (same city; a satellite town's leg is a train anyway).
  function farLegs(cx, hidden) {
    const out = [];
    cx.days.forEach((d, i) => {
      const order = dayStops(cx.trip, cx.list, d.date), here = cx.on[i], k = cx.key(d.city);
      for (let n = 1; n < order.length; n++) {
        const a = order[n - 1], b = order[n], min = walkMinutes(a, b);
        if (min <= RULES.farMin || a.city !== b.city || hidden.has(`transit:${a.id}-${b.id}`)) continue;
        const mean = (s) => here.filter((x) => x !== s).reduce((t, x) => t + km(s, x), 0);
        const far = mean(a) > mean(b) ? a : b, opts = [];
        if (movable(far, here)) {
          const best = cx.block(k).filter((j) => j !== i).map((j) => [j, Math.min(Infinity, ...cx.on[j].map((x) => walkMinutes(far, x)))])
            .filter(([j, w]) => w <= 15 && cx.on[j].length + 1 <= cx.capAt(j) &&
              cx.loadOf(cx.list.map((x) => (x === far ? { ...x, day: cx.days[j].date } : x)), j) <= cx.budgetAt(j))
            .sort((x, y) => x[1] - y[1] || x[0] - y[0])[0];
          if (best) opts.push({ id: "moveToDay", apply: { type: "moveStop", stopId: far.id, to: cx.days[best[0]].date },
            params: { stop: far.name, stopId: far.id, day: cx.days[best[0]].date } });
        }
        opts.push({ id: "transit", apply: { type: "transit", from: a.id, to: b.id }, params: { min: RULES.transitMin } });
        out.push({ id: `far:${a.id}-${b.id}`, kind: "farApart", where: { city: k, date: d.date, stopIds: [a.id, b.id] },
          params: { min, a: a.name, b: b.name }, options: opts });
      }
    });
    return out;
  }

  // G. Likely duplicates: the same place id, or under 50 m apart with a shared main word or an address-style name
  // whose street is in the other's address.
  const norm = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[’'`]/g, "")
    .replace(/[^a-z0-9]+/g, " ").trim();
  const mainWords = (s) => new Set(norm(s.name).split(" ").filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !FILLER.has(w) && w !== norm(s.city)));
  const addressLike = (name) => ADDRESS.test(name.trim()) || /\d+\s*$/.test(name.trim());
  const inAddress = (a, b) => { // a's name is an address held by b's address
    const street = norm(a.name.replace(/[\s,]*\d+[a-z]?\s*$/i, ""));
    return addressLike(a.name) && street.length >= 5 && ` ${norm(`${b.formatted ?? ""} ${b.address ?? ""}`)} `.includes(` ${street} `);
  };
  function sameP(a, b) {
    if (typeof a.placeId === "string" && a.placeId && a.placeId === b.placeId) return true;
    if (km(a, b) * 1000 >= 50) return false;
    const wa = mainWords(a);
    return [...mainWords(b)].some((w) => wa.has(w)) || inAddress(a, b) || inAddress(b, a);
  }
  // The stop kept by a merge: booked first, then the one with a place id, a real name (not an address), must-see.
  const keepScore = (s) => [pinned(s) ? 1 : 0, s.placeId ? 1 : 0, addressLike(s.name) ? 0 : 1, s.must === true ? 1 : 0];
  function duplicates(cx, hidden) {
    const out = [], L = cx.list;
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j], pair = pairKey(a.id, b.id);
      if (hidden.has(`keep:${pair}`) || !sameP(a, b)) continue;
      const sa = keepScore(a), sb = keepScore(b), d = sa.findIndex((x, n) => x !== sb[n]);
      const [keep, drop] = d >= 0 && sb[d] > sa[d] ? [b, a] : [a, b];
      const opts = [];
      if (!(pinned(a) && pinned(b))) opts.push({ id: "merge", apply: { type: "merge", keep: keep.id, drop: drop.id },
        params: { name: keep.name, keep: keep.name, drop: drop.name } });
      opts.push({ id: "keepBoth", apply: { type: "keepBoth", pair }, params: {} });
      out.push({ id: `dup:${pair}`, kind: "duplicate", where: { stopIds: [a.id, b.id] },
        params: { a: a.name, b: b.name, bothFixed: pinned(a) && pinned(b) }, options: opts, drop: drop.id });
    }
    return out;
  }

  // Every suggestion for the saved plan, hidden ones included (flag hidden), in ux.md C4 order.
  function allSuggestions(trip, stops, hours, dismissed) {
    if (!trip || typeof trip !== "object") return [];
    const hidden = new Set(dismissedOf(trip).concat(Array.isArray(dismissed) ? dismissed.filter((x) => typeof x === "string") : []));
    const cx = context(trip, stops);
    const dups = duplicates(cx, hidden);
    const dupDrop = new Set(dups.filter((g) => !hidden.has(g.id)).map((g) => g.drop));
    const list = dups.map(({ drop, ...g }) => g);
    if (cx.aligned) list.push(...fixedClosed(cx, hours), ...cityOver(cx, dupDrop), ...farTown(cx), ...closedAll(cx, hours),
      ...dayFull(cx, dupDrop), ...farLegs(cx, hidden));
    return list.map((s) => ({ ...s, severity: SEVERITY[s.kind], hidden: hidden.has(s.id),
      options: s.options.map((o, n) => (n === 0 ? { ...o, primary: true } : o)) }))
      .sort((x, y) => RANK.indexOf(x.kind) - RANK.indexOf(y.kind) || (x.where.date || "").localeCompare(y.where.date || "") ||
        (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
  }

  // plan is accepted for the agreed signature and may be null: suggestions read the saved plan (trip.days and each
  // stop's day), which is what the traveler sees. hours as in planDays; dismissed: extra ids to hide.
  const suggest = (trip, stops, plan, hours, dismissed) => allSuggestions(trip, stops, hours, dismissed).filter((s) => !s.hidden);
  const hiddenSuggestions = (trip, stops, plan, hours) => allSuggestions(trip, stops, hours).filter((s) => s.hidden);

  // ---- applying one option (pure: new trip and stops, plus the snapshot for Undo) ----

  function addDismissed(t, ids) {
    const list = dismissedOf(t).filter((x) => !ids.includes(x)).concat(ids);
    t.dismissed = list.slice(-MAX_DISMISSED);
  }

  // Re-cuts one group's free stops over its days, as planDays would (booked stops stay where they are).
  function resplit(t, list, city, hours) {
    const u = usable(list), days = t.days;
    const cities = new Set([city, ...(cityGroups(u, t).find((g) => g.cities.includes(city))?.cities || [])]);
    const idx = days.map((d, i) => (cities.has(d.city) ? i : -1)).filter((i) => i >= 0);
    if (!idx.length) return;
    const dd = new Set(idx.map((i) => days[i].date)), on = days.map((d) => u.filter((s) => s.day === d.date && pinned(s)));
    const used = on.map((l) => l.reduce((x, s) => x + stopLoad(s), 0)), pinCount = on.map((l) => l.length);
    const all = u.filter((s) => dd.has(s.day)), free = all.filter((s) => !pinned(s));
    const m = measure(t, days, city, free, all, idx, used, pinCount);
    if (!m.route.length) return;
    const out = { assign: Object.create(null), moved: [], closedAll: [] };
    fill(m, idx, days, used, pinCount, hours, out);
    for (const s of free) s.day = out.assign[s.id];
  }

  const unplanStop = (s, done) => { if (s && !pinned(s)) { delete s.day; delete s.keepDay; done.unplanned.push(s.id); } };
  const mapDays = (list, map) => { for (const s of list) if (s && map.has(s.day)) s.day = map.get(s.day); };

  // Gives day `date` to group `to`; a donor that keeps other days first takes its stops back onto them.
  function giveDay(t, list, { date, to, from }, hours) {
    const i = t.days.findIndex((d) => d.date === date);
    if (i < 0) return false;
    if (from) {
      const near = [i - 1, i + 1].find((j) => t.days[j] && t.days[j].city === from);
      if (near === undefined) return false;
      for (const s of list) if (s && s.day === date && !pinned(s)) s.day = t.days[near].date;
    }
    t.days[i] = { date, city: to };
    resplit(t, list, to, hours);
    if (from) resplit(t, list, from, hours);
    return true;
  }

  function run(t, list, a, hours, done) {
    const byId = (id) => list.find((s) => s && s.id === id);
    switch (a.type) {
      case "giveDay":
        for (const id of a.unplan || []) unplanStop(byId(id), done);
        return giveDay(t, list, a, hours);
      case "freeDay":
        for (const id of a.stopIds || []) { const s = byId(id); if (a.moveTo && s && !pinned(s)) s.day = a.moveTo; else unplanStop(s, done); }
        return giveDay(t, list, { date: a.date, to: a.to }, hours);
      case "addDay": {
        let date;
        if (a.before) {
          date = plusDays(t.startDate, -1);
          t.startDate = date; t.days.unshift({ date, city: a.city });
        } else {
          const k = a.after;
          if (!Number.isInteger(k) || !t.days[k]) return false;
          date = plusDays(t.days[k].date, 1);
          const map = new Map(t.days.slice(k + 1).map((d) => [d.date, plusDays(d.date, 1)]));
          mapDays(list, map);
          t.days = [...t.days.slice(0, k + 1), { date, city: a.city }, ...t.days.slice(k + 1).map((d) => ({ ...d, date: map.get(d.date) }))];
          t.endDate = plusDays(t.endDate, 1);
        }
        if (a.stopId) { const s = byId(a.stopId); if (!s || pinned(s)) return false; s.day = date; } else resplit(t, list, a.city, hours);
        return true;
      }
      case "unplan":
        for (const id of a.stopIds || []) unplanStop(byId(id), done);
        if (a.resplit) resplit(t, list, a.resplit, hours);
        return true;
      case "moveStop": { const s = byId(a.stopId); if (!s || pinned(s) || !t.days.some((d) => d.date === a.to)) return false; s.day = a.to; return true; }
      case "markDay": {
        let i = t.days.findIndex((d) => d.date === a.date);
        if (i < 0 || !DAY_TYPES.includes(a.dayType)) return false;
        if (a.move) {
          const ok = (n) => Number.isInteger(n) && n >= 0 && n < t.days.length;
          if (!ok(a.move.from) || !ok(a.move.to)) return false; // a stale or forged move changes nothing
          const dates = t.days.map((d) => d.date), moved = t.days.slice(), [day] = moved.splice(a.move.from, 1);
          moved.splice(a.move.to, 0, day);
          mapDays(list, new Map(moved.map((d, n) => [d.date, dates[n]])));
          t.days = moved.map((d, n) => ({ ...d, date: dates[n] }));
          i = a.move.to;
        }
        const { type, host, eachWayMin, ...rest } = t.days[i];
        t.days[i] = a.dayType === "dayTrip" ? { ...rest, type: "dayTrip", host: a.host, eachWayMin: a.eachWayMin } : { ...rest, type: "overnight" };
        return true;
      }
      case "setTime": { const s = byId(a.stopId); if (!s || !TIME.test(a.time)) return false; s.time = a.time; return true; }
      case "unpin": {
        const s = byId(a.stopId);
        if (!s || !t.days.some((d) => d.date === a.to)) return false;
        delete s.time; delete s.keepDay; s.day = a.to;
        return true;
      }
      case "merge": {
        const k = byId(a.keep), d = byId(a.drop);
        if (!k || !d || k === d || (pinned(d) && pinned(k))) return false;
        if (!(typeof k.note === "string" && k.note.trim()) && typeof d.note === "string" && d.note.trim()) k.note = d.note;
        if (!TIME.test(k.time) && TIME.test(d.time)) { k.time = d.time; k.day = d.day; }
        if (k.keepDay !== true && d.keepDay === true && !("day" in k)) { k.keepDay = true; k.day = d.day; }
        if (!Number.isFinite(k.visitMin) && Number.isFinite(d.visitMin)) k.visitMin = d.visitMin;
        if (d.must === true) k.must = true;
        if (!k.wikidata && d.wikidata) k.wikidata = d.wikidata;   // Ideas match saved stops by it ("Duomo di Milano" = "Milan Cathedral")
        list.splice(list.indexOf(d), 1);
        done.removed.push(d.id);
        return true;
      }
      default: return runTripOnly(t, a);
    }
  }
  // Options that only touch the trip's remembered lists (no plan needed).
  function runTripOnly(t, a) {
    if (a.type === "dismiss") { addDismissed(t, (a.ids || []).filter((x) => typeof x === "string")); return true; }
    if (a.type === "keepBoth") { addDismissed(t, [`keep:${a.pair}`]); return true; }
    if (a.type === "transit") { addDismissed(t, [`transit:${a.from}-${a.to}`]); return true; }
    return a.type === "link" || a.type === "merge";   // link: the UI opens it; nothing changes
  }

  // A booked stop keeps its day and time, unless the chosen option is about that very stop (E: new time, unpin).
  function bookingsKept(before, after, a) {
    const own = (a.type === "setTime" || a.type === "unpin") ? a.stopId : a.type === "merge" ? a.drop : null;
    return usable(before).filter(pinned).every((s) => {
      if (s.id === own) return true;
      const n = after.find((x) => x && x.id === s.id);
      return n && n.day === s.day && n.time === s.time && n.keepDay === s.keepDay;
    });
  }

  // Returns { ok, trip, stops, undo: { trip, stops }, unplanned: [ids], removed: [ids] }. The inputs are never changed.
  // optionId "notNow" hides the suggestion. ok:false: nothing changed (a stale card, or it would move a booking).
  function applySuggestion(trip, stops, suggestion, optionId, hours) {
    const undo = { trip: copy(trip), stops: copy(Array.isArray(stops) ? stops : []) };
    const fail = { ok: false, trip: copy(trip), stops: copy(undo.stops), undo, unplanned: [], removed: [] };
    if (!trip || typeof trip !== "object" || !suggestion || typeof suggestion.id !== "string") return fail;
    const t = copy(trip), list = copy(undo.stops), done = { unplanned: [], removed: [] };
    if (Array.isArray(t.days)) t.days = t.days.filter((d) => d && typeof d.city === "string");
    let a;
    if (optionId === "notNow") a = { type: "dismiss", ids: [suggestion.id] };
    else a = (Array.isArray(suggestion.options) ? suggestion.options : []).find((o) => o && o.id === optionId)?.apply;
    if (!a || typeof a !== "object") return fail;
    const needsDays = !["dismiss", "keepBoth", "transit", "link", "merge"].includes(a.type);
    if (needsDays && !Array.isArray(t.days)) return fail;
    const okRun = needsDays ? run(t, list, a, hours, done) : (a.type !== "merge" || run({ ...t, days: [] }, list, a, hours, done)) && runTripOnly(t, a);
    if (!okRun || !bookingsKept(stops, list, a)) return fail;
    return { ok: true, trip: t, stops: list, undo, ...done };
  }

  // ---- small helpers for the UI ----

  // The trip fields an applied suggestion (or its Undo) may change, ready for Store.updateTrip; null clears.
  const tripPatch = (trip) => ({ startDate: trip?.startDate ?? null, endDate: trip?.endDate ?? null,
    days: Array.isArray(trip?.days) ? trip.days : null, dismissed: Array.isArray(trip?.dismissed) ? trip.dismissed : null });
  // "Show hidden": forgets every "Not now", keeps "Keep both" pairs and transit legs.
  const showHidden = (trip) => ({ ...trip, dismissed: dismissedOf(trip).filter((x) => /^(keep|transit):/.test(x)) });
  // Rule F, button 3 and "Walk instead": the leg from stop a to stop b (in visiting order) is taken by transit.
  const isTransit = (trip, a, b) => dismissedOf(trip).includes(`transit:${a}-${b}`);
  const setTransit = (trip, a, b, on) => { const t = { ...trip, dismissed: dismissedOf(trip).filter((x) => x !== `transit:${a}-${b}`) };
    if (on) addDismissed(t, [`transit:${a}-${b}`]); return t; };

  return Object.freeze({ RULES, cityKey, sameCityGroups, unifyCities, cityOrder, setCityOrder, resetCityOrder, moveCity, longLegs,
    matchCity, orderStale, tripDates, suggestDays, planDays, dayStops, isOpenOn, isOpenAt, walkMinutes, farApart,
    applyPlan, unplannedStops, visitMinutes,
    suggest, hiddenSuggestions, applySuggestion, tripPatch, showHidden, isTransit, setTransit });
})();

if (typeof module !== "undefined") module.exports = Planner;
