// Trip Itinerary: the Budget (docs/design/budget/ux.md, section 11; prices from defaults.md, Chiara).
// Pure: no DOM, no network, no storage, no clock, like Planner. Estimates come from the shipped table below (no price
// APIs, decisions.md 2026-12-07 "Budget"). trip.budget is checked in store.js; this file reads it defensively too.
//
//   Budget.TABLE                          the shipped defaults (USD), with version and checked dates
//   Budget.compute(trip, stops, table?)   -> the whole budget (shape at compute() below); the view only draws it
//   Budget.defaults(stops, table?)        -> { travelers: 2, rooms: 1, style: "mid", homeCurrency: "USD", localCurrency }
//   Budget.roomsFor(travelers)            -> ceil(travelers / 2), the suggested rooms
//   Budget.mainCountry(stops)             -> "IT" (the country with most stops; Vatican City counts as Italy) or null
//   Budget.localCurrencyFor(stops, table?) -> "EUR" or null (the table has no currency for that country)
//   Budget.key.stay(city) / food(city) / local(city) / stop(id) / leg(from, to) / other(n); Budget.validKey(key)
//   Budget.parseKey(key)                  -> { kind, city? , id?, from?, to?, n? } or null
//   Budget.setItem(budget, key, item)     -> a new budget with that item (cleaned), or null when the item is bad
//   Budget.removeItem(budget, key)        -> a new budget without it ("Use the estimate", "Remove this cost")
//   Budget.nextOtherKey(budget)           -> "other:<n>" or null at 30 other costs
//   Budget.neededCodes(budget)            -> codes to ask Frankfurter for (not USD, not ones set by hand)
//   Budget.frankfurterUrl(budget)         -> the one rates request URL, or null (nothing to ask: make no call)
//   Budget.ratesFromFrankfurter(json)     -> { rates: { CODE: unitsPerUSD }, date } | null
//   Budget.ticketFromTypes(types), Budget.ticketFromOsm(key, value) -> "museum" | "church" | "monument" | "park" | null
//                                         (for stop.ticket when a place is picked; no extra call)
//   Budget.ticketFromDesc(desc)           -> the same four types from an English Wikipedia short description, or null (not saved on
//                                         the stop; app.js passes it to compute for a stop that has no stop.ticket)
//   Budget.mergeRates(budget, fetched)    -> a new budget with the rates and date; codes in rateManual are kept
//   Budget.pairRate(budget, from, to)     -> units of `to` for 1 `from` ("1 EUR = 1.08 USD"), or null
//   Budget.setPairRate(budget, from, to, value) -> { ok, budget } | { ok: false, reason: "bad" | "needUsdRate" }
//   Budget.useEcbRate(budget, code)       -> a new budget with that code's manual flag cleared
//   Budget.roundAbout(amount, code, budget) -> "about" rounding for display only (10, or 1,000 where 1 USD >= 50 units)
//   Budget.LIMITS                         same numbers as store.js
// Item keys (amount is always the UNIT price): "stay:<city>" per room per night, "food:<city>" and "local:<city>"
// per person per day, "stop:<id>" and "leg:<from>><to>" per person, "other:<n>" for the whole group.
// <city> is a city row's main city (Planner.cityOrder); a row finds its items under any of its cities.

const Budget = (() => {
  const P = typeof Planner !== "undefined" ? Planner : require("./planner.js");

  const LIMITS = Object.freeze({ travelers: 20, qty: 60, amount: 1e9, label: 40, other: 30, key: 160, items: 1000, city: 120 });
  const STYLES = Object.freeze(["budget", "mid", "comfort"]);
  const CODE = /^[A-Z]{3}$/;
  // A sane rate: units of a currency per USD between 1e-4 and 1e7 (store.js checks the same). Out of range is dropped.
  const okRate = (v) => Number.isFinite(v) && v >= 1e-4 && v <= 1e7;
  const TICKETS = Object.freeze(["museum", "church", "monument", "park"]);   // stop.ticket (store.js checks it too)

  // ---- the shipped table (defaults.md; all amounts USD unless a sight says otherwise) ----
  const bmc = (budget, mid, comfort) => ({ budget, mid, comfort });
  const tier = (hotel, food, local, railKm) => ({ hotel: bmc(...hotel), food: bmc(...food), local: bmc(...local), railKm });
  const c = (tier, currency, extra = {}) => ({ tier, currency, ...extra });
  const TABLE = {
    version: 1,
    reviewed: "2026-12-07",          // Chiara's table; review the tiers each January and the sights every six months
    source: "docs/design/budget/defaults.md",
    currency: "USD",
    fallbackTier: 3,                 // any country not listed: "World average, not specific to this country."
    single: 0.75,                    // one traveler pays about 75 percent of a double room
    range: 0.2,                      // the likely range: estimates plus or minus 20 percent
    // Units per USD used ONLY to turn a shipped sight price (EUR) into other currencies while no fetched or typed rate exists
    // (first visit offline), so seven Italian sights don't drop out of a USD total. Never used for her prices, and never
    // to show USD estimates in EUR (ux.md 6: no invented euro figures). Frankfurter v2, checked live.
    refRates: { date: "2026-12-07", rates: { EUR: 0.92307 } },
    tiers: {                         // hotel per room per night (double); food and local per person per day
      1: tier([15, 40, 100], [10, 20, 45], [3, 6, 15], 0.02),
      2: tier([30, 65, 150], [18, 35, 70], [4, 8, 20], 0.04),
      3: tier([60, 110, 230], [30, 55, 110], [5, 10, 25], 0.09),
      4: tier([120, 190, 340], [40, 75, 145], [6, 12, 30], 0.13),
      5: tier([150, 270, 500], [55, 100, 200], [8, 15, 35], 0.18),
    },
    // Trains and buses between city rows: straight km x railFactor x the tier's railKm (mid), times the style
    // factor, at least minUSD a person. Over maxKm straight there is no estimate ("probably a flight").
    legs: { railFactor: 1.25, style: bmc(0.8, 1, 1.5), minUSD: 2, maxKm: 700 },
    // Countries: tier, ISO 4217 currency (added by Vittorio, factual), tax = tourist tax USD per person per night,
    // and per-field overrides of the tier (Italy's walkable cities: local transport).
    countries: {
      IN: c(1, "INR"), VN: c(1, "VND"), EG: c(1, "EGP"), KH: c(1, "KHR"),
      TH: c(2, "THB"), MX: c(2, "MXN"), TR: c(2, "TRY"), MA: c(2, "MAD"), MY: c(2, "MYR"), ID: c(2, "IDR"),
      PH: c(2, "PHP"), PE: c(2, "PEN"), CO: c(2, "COP"), BR: c(2, "BRL"), AR: c(2, "ARS"), ZA: c(2, "ZAR"),
      PL: c(2, "PLN"), HU: c(2, "HUF", { tax: 2 }), CN: c(2, "CNY"),
      ES: c(3, "EUR", { tax: 2 }), PT: c(3, "EUR", { tax: 4 }), GR: c(3, "EUR", { tax: 4 }), HR: c(3, "EUR", { tax: 2 }),
      CZ: c(3, "CZK", { tax: 2 }), JP: c(3, "JPY", { tax: 2 }), KR: c(3, "KRW"), TW: c(3, "TWD"), HK: c(3, "HKD"),
      SA: c(3, "SAR"),
      FR: c(4, "EUR", { tax: 3 }), IT: c(4, "EUR", { tax: 5, local: bmc(3, 5, 11) }), DE: c(4, "EUR", { tax: 3 }),
      AT: c(4, "EUR", { tax: 3 }), NL: c(4, "EUR", { tax: 8 }), BE: c(4, "EUR"), GB: c(4, "GBP"), IE: c(4, "EUR"),
      CA: c(4, "CAD"), US: c(4, "USD"), AU: c(4, "AUD"), AE: c(4, "AED"), SE: c(4, "SEK"), NZ: c(4, "NZD"),
      CH: c(5, "CHF", { tax: 3 }), NO: c(5, "NOK"), DK: c(5, "DKK"), IS: c(5, "ISK"), SG: c(5, "SGD"),
    },
    // Sight tickets by type, adult visitor price per person, by tier 1-5. Churches, parks and squares are free.
    tickets: { museum: [4, 8, 13, 18, 25], monument: [6, 12, 15, 20, 28], church: [0, 0, 0, 0, 0], park: [0, 0, 0, 0, 0] },
    // Ticket type of a stop (stop.ticket, set by app.js when the place is picked, from types the search already returns;
    // Marco, apis.md section 4). The first type that matches wins, in this order: a museum inside a church is a museum, and
    // a church that is also a landmark stays free. Anything else: no price (Chiara: do not guess).
    ticketTypes: [
      ["museum", ["museum", "art_gallery", "art_museum", "history_museum"], ["tourism:museum", "tourism:gallery"]],
      ["church", ["church", "place_of_worship", "hindu_temple", "mosque", "synagogue", "buddhist_temple", "shinto_shrine"],
        ["amenity:place_of_worship", "building:church", "building:cathedral", "building:chapel", "building:mosque",
          "building:synagogue", "building:temple", "building:shrine"]],
      ["monument", ["monument", "castle", "historical_landmark", "historical_place", "cultural_landmark"],
        ["historic:monument", "historic:castle", "historic:ruins", "historic:archaeological_site", "historic:fort",
          "historic:tower", "man_made:tower"]],
      ["park", ["park", "national_park", "state_park", "garden", "plaza", "fountain", "hiking_area", "sculpture"],
        ["leisure:park", "leisure:garden", "leisure:nature_reserve", "place:square", "highway:pedestrian", "tourism:viewpoint",
          "tourism:artwork", "amenity:fountain"]],
    ],
    // The same four types from an English Wikipedia short description (Photos.cachedInfo(stop).desc), for a stop that was not
    // picked from the search (a pasted list, a typed address). Whole words, plural allowed. Per phrase (cut at a comma, "and",
    // "or" or a preposition such as "in" or "of") the LAST matching word is the head noun ("Cathedral square" is a square, "Museum
    // in a former church" a museum); phrases that start with a place word ("in front of the basilica") are skipped. When the
    // phrases name different types the answer is none: a wrong paid type is worse than no price. Bare "temple" is not listed
    // (a Roman temple is not a place of worship now); a word in noWordBefore does not count after those words ("car park").
    ticketWords: {
      museum: ["museum", "gallery", "galleries"],
      church: ["church", "basilica", "cathedral", "chapel", "abbey", "monastery", "mosque", "synagogue", "hindu temple",
        "buddhist temple", "shinto temple", "taoist temple", "sikh temple", "jain temple"],
      monument: ["amphitheatre", "amphitheater", "arena", "castle", "fortress", "palace", "tower", "ruins", "ruin",
        "archaeological site", "archeological site", "mausoleum", "catacomb"],
      park: ["gate", "square", "piazza", "fountain", "bridge", "park", "garden", "street", "statue"],
    },
    noWordBefore: { park: ["car", "theme", "amusement", "water", "safari", "zoological", "botanical", "beer", "wildlife", "archaeological", "archeological"] },
    // Well-known paid sights with a source (defaults.md section 5). A stop matches by name (whole words, no accents or
    // case) AND within km of the sight. bundle: one ticket for all matching stops (Colosseum, Forum and Palatine).
    sights: [
      { id: "colosseum", names: ["colosseum", "colosseo", "coliseo", "colisee", "roman forum", "foro romano", "palatine", "palatino"],
        lat: 41.8902, lng: 12.4922, km: 1.5, price: 18, currency: "EUR", bundle: true, checked: "2026-12-07",
        url: "https://colosseo.it", source: "https://www.artvisitguide.com/colosseum-tickets-guide/" },
      { id: "vaticanMuseums", names: ["musei vaticani", "vatican museums", "vatican museum", "sistine chapel", "cappella sistina", "capilla sixtina"],
        lat: 41.9065, lng: 12.4536, km: 1, price: 25, currency: "EUR", bundle: true, checked: "2026-12-07",
        url: "https://www.museivaticani.va", source: "https://www.artvisitguide.com/vatican-museums-tickets-guide/" },
      { id: "pantheon", names: ["pantheon"], lat: 41.8986, lng: 12.4769, km: 1, price: 7, currency: "EUR", checked: "2026-12-07",
        url: "https://cultura.gov.it", source: "knowledge/travel-planner/docs/pantheon.md" },
      { id: "uffizi", names: ["uffizi"], lat: 43.7678, lng: 11.2553, km: 1, price: 25, currency: "EUR", checked: "2026-12-07",
        url: "https://www.uffizi.it/en/pages/tickets-fares", source: "https://www.uffizi.it/en/pages/tickets-fares" },
      { id: "dogesPalace", names: ["doges palace", "doge s palace", "palazzo ducale", "palacio ducal"], lat: 45.4337, lng: 12.3404, km: 1,
        price: 35, currency: "EUR", checked: "2026-12-07", url: "https://palazzoducale.visitmuve.it/en/visitor-information/",
        source: "https://www.finestresullarte.info/en/museums/venice-museum-tickets-rise-doge-s-palace-becomes-a-35-euro-bloodletting" },
      { id: "lastSupper", names: ["last supper", "cenacolo", "cenacolo vinciano", "ultima cena", "la ultima cena"], lat: 45.4659, lng: 9.1709, km: 1,
        price: 15, currency: "EUR", checked: "2026-12-07", url: "https://cenacolovinciano.org/en/",
        source: "https://www.artvisitguide.com/last-supper-milan-tickets-guide/" },
      { id: "pisaTower", names: ["leaning tower", "tower of pisa", "torre di pisa", "torre pendente", "torre de pisa"], lat: 43.7230, lng: 10.3966, km: 1,
        price: 20, currency: "EUR", checked: "2026-12-07", url: "https://www.opapisa.it",
        source: "https://www.artvisitguide.com/leaning-tower-of-pisa-tickets-guide/" },
      { id: "louvre", names: ["louvre", "musee du louvre"], lat: 48.8606, lng: 2.3376, km: 1, price: 32, currency: "EUR", checked: "2026-12-07",
        url: "https://www.louvre.fr", source: "https://www.euronews.com/2025/11/28/louvre-to-hike-ticket-prices-for-non-eu-visitors-by-45-next-year" },
      { id: "acropolis", names: ["acropolis", "akropolis", "acropoli", "acropolis of athens"], lat: 37.9715, lng: 23.7257, km: 1.5,
        price: 30, currency: "EUR", checked: "2026-12-07", url: "https://hhticket.gr", source: "defaults.md section 5 (news, Jan 2026)" },
      { id: "towerOfLondon", names: ["tower of london"], lat: 51.5081, lng: -0.0759, km: 1, price: 37, currency: "GBP", checked: "2026-12-07",
        url: "https://www.hrp.org.uk/tower-of-london/visit/tickets-and-prices/", source: "https://www.hrp.org.uk/tower-of-london/visit/tickets-and-prices/" },
    ],
  };
  const freeze = (o) => { if (o && typeof o === "object") { Object.values(o).forEach(freeze); Object.freeze(o); } return o; };
  freeze(TABLE);

  // ---- small helpers ----
  const own = (o, k) => !!o && typeof o === "object" && Object.prototype.hasOwnProperty.call(o, k);
  const isObj = (o) => !!o && typeof o === "object" && !Array.isArray(o);
  const intIn = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null);
  const roomsFor = (n) => Math.max(1, Math.ceil(n / 2));
  const norm = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[’'`]/g, " ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  function km(a, b) { // haversine, as Planner and app.js
    const R = 6371, rad = Math.PI / 180, dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  // Vatican City counts as Italy (Planner.RULES.enclaves).
  const land = (code) => (own(P.RULES.enclaves, code) ? P.RULES.enclaves[code].in : code);
  const countryOf = (s) => (typeof s?.country === "string" && /^[A-Z]{2}$/.test(s.country) ? land(s.country) : null);
  function most(list) {
    const n = new Map();
    for (const x of list) if (x) n.set(x, (n.get(x) || 0) + 1);
    let best = null;
    for (const [k, v] of n) if (best === null || v > n.get(best)) best = k;
    return best;
  }

  // ---- keys ----
  const key = Object.freeze({
    stay: (city) => "stay:" + city, food: (city) => "food:" + city, local: (city) => "local:" + city,
    stop: (id) => "stop:" + id, leg: (from, to) => `leg:${from}>${to}`, other: (n) => "other:" + n,
  });
  const CITY_KEY = /^(stay|food|local):(.+)$/s;
  function parseKey(k) {
    if (typeof k !== "string" || !k.length || k.length > LIMITS.key) return null;
    let m = CITY_KEY.exec(k);
    if (m) return m[2].length <= LIMITS.city ? { kind: m[1], city: m[2] } : null;
    if ((m = /^stop:(.{1,100})$/s.exec(k))) return { kind: "stop", id: m[1] };
    if ((m = /^other:([1-9]\d{0,5})$/.exec(k))) return { kind: "other", n: +m[1] };
    if (k.startsWith("leg:")) {
      const rest = k.slice(4), i = rest.indexOf(">");
      return i > 0 && i < rest.length - 1 ? { kind: "leg", from: rest.slice(0, i), to: rest.slice(i + 1) } : null;
    }
    return null;
  }
  const validKey = (k) => parseKey(k) !== null;

  // ---- reading trip.budget (store.js has already checked it; this only guards against odd input) ----
  function settings(trip, stops, table) {
    const b = isObj(trip?.budget) ? trip.budget : null;
    const travelers = intIn(b?.travelers, 1, LIMITS.travelers) ?? 2;
    const rates = new Map([["USD", 1]]);
    if (isObj(b?.rates)) for (const [code, v] of Object.entries(b.rates)) if (CODE.test(code) && okRate(v)) rates.set(code, v);
    rates.set("USD", 1);
    const items = new Map();
    if (isObj(b?.items)) for (const [k, it] of Object.entries(b.items)) {
      if (validKey(k) && isObj(it) && Number.isFinite(it.amount) && it.amount >= 0 && CODE.test(it.currency)) items.set(k, it);
    }
    return {
      asked: !!b, travelers, rooms: intIn(b?.rooms, 1, travelers) ?? roomsFor(travelers),
      style: STYLES.includes(b?.style) ? b.style : "mid",
      homeCurrency: CODE.test(b?.homeCurrency) ? b.homeCurrency : "USD",
      localCurrency: b && b.localCurrency === null ? null : CODE.test(b?.localCurrency) ? b.localCurrency : localCurrencyFor(stops, table),
      rates, items,
    };
  }

  function mainCountry(stops) {
    return most((Array.isArray(stops) ? stops : []).map(countryOf));
  }
  function localCurrencyFor(stops, table = TABLE) {
    const c = mainCountry(stops);
    return c && own(table.countries, c) && CODE.test(table.countries[c].currency) ? table.countries[c].currency : null;
  }
  const defaults = (stops, table = TABLE) =>
    ({ travelers: 2, rooms: 1, style: "mid", homeCurrency: "USD", localCurrency: localCurrencyFor(stops, table) });

  // ---- nights and days per city row: the plan, else the suggested split (with or without dates) ----
  function rowIndex(rows, name) {
    if (typeof name !== "string") return -1;
    const i = rows.findIndex((r) => r.cities.includes(name));
    return i >= 0 ? i : rows.findIndex((r) => r.cities.some((c) => P.cityKey(c) === P.cityKey(name)));
  }
  function counts(trip, stops, rows) {
    const dates = P.tripDates(trip), inTrip = new Set(dates), last = dates[dates.length - 1];
    const out = rows.map(() => ({ days: 0, nights: 0 }));
    const planned = (Array.isArray(trip?.days) ? trip.days : []).filter((d) => d && typeof d.city === "string" && inTrip.has(d.date));
    if (planned.length) {
      // As the day view: each day is in its city; the night after it is in that city's hotel, or the host's on a day
      // trip. The trip's last day has no night (the way home).
      for (const d of planned) {
        const i = rowIndex(rows, d.city);
        if (i >= 0) out[i].days++;
        if (d.date === last) continue;
        const h = d.type === "dayTrip" ? rowIndex(rows, d.host) : -1, j = h >= 0 ? h : i;
        if (j >= 0) out[j].nights++;
      }
      return { source: "plan", out };
    }
    const sug = P.suggestDays(trip, stops);
    for (const s of sug) { const i = rowIndex(rows, s.city); if (i >= 0) { out[i].days += s.days; out[i].nights += s.days; } }
    for (let i = out.length - 1; i >= 0; i--) if (out[i].nights > 0) { out[i].nights--; break; }
    return { source: dates.length ? "dates" : "guess", out };
  }

  // ---- estimates (USD unless a sight is priced in its own currency) ----
  const countryRow = (table, code) => (code && own(table.countries, code) ? table.countries[code] : null);
  function level(table, code) {
    const row = countryRow(table, code), t = row && own(table.tiers, row.tier) ? row.tier : table.fallbackTier;
    return { country: row ? code : null, tier: t, world: !row, prices: table.tiers[t], row };
  }
  const pick = (lv, field, style) => (lv.row && isObj(lv.row[field]) ? lv.row[field][style] : lv.prices[field][style]);

  function ticketFor(table, lv, stop, taken) {
    const name = ` ${norm(stop.name)} `;
    for (const s of table.sights) {
      if (!s.names.some((n) => name.includes(` ${n} `)) || km(stop, s) > s.km) continue;
      if (s.bundle && taken.has(s.id)) return { free: true, sight: s.id, included: true };
      taken.add(s.id);
      return { amount: s.price, currency: s.currency, sight: s.id };
    }
    const type = TICKETS.includes(stop.ticket) ? stop.ticket : null;
    if (!type) return { free: true, unknown: true };
    const price = table.tickets[type][lv.tier - 1];
    return price > 0 ? { amount: price, currency: "USD", type } : { free: true, type };
  }

  // ---- money ----
  const rateOf = (rates, code) => (code === "USD" ? 1 : rates.get(code) ?? null);
  // fromRates may hold more than rates (the table's reference rate for a shipped sight price); the target side never does.
  function convert(amount, from, to, rates, fromRates = rates) {
    if (from === to) return amount;
    const a = rateOf(fromRates, from), b = rateOf(rates, to);
    return a && b ? amount / a * b : null;
  }
  const add = (sum, totals) => { for (const k of Object.keys(sum)) sum[k] = sum[k] + (totals[k] ?? 0); return sum; };
  const zero = (codes) => Object.fromEntries(codes.map((k) => [k, 0]));

  // Budget.compute(trip, stops, table?) -> {
  //   asked, travelers, rooms, style, homeCurrency, localCurrency, country, source: "plan" | "dates" | "guess", tripDays,
  //   codes: [local, home, "USD"] (each once), main, second: the currencies to show (main: local when it has a rate, else
  //     USD; second: home when it differs and has a rate, else null),
  //   lines: [{ key, kind, cat, city, name?, stopId?, sight?, type? (ticket type), from?, to?, km?, label?, tag: "estimate" | "yours" | "none",
  //     reason?: "flight" | "noRate", unit: { amount, currency } | null, estimate: { amount, currency } | null,
  //     qty, qtyPlan, qtyGuess, per: travelers | rooms | 1, taxUSD?, totals: { CODE: whole units | null } }],
  //   cities: [{ city, cities, country, tier, world, keys: [line keys], free: [stop ids], totals, estimated }],
  //   between: { keys, totals }, others: { keys, totals },
  //   categories: { stay, transport, tickets, food, other } (totals each),
  //   total, low, high, perPerson, perDay (null without dates): { CODE: whole units },
  //   estimated (any estimate in the total), yours, counted ("Your prices: yours of counted lines"),
  //   leftOut: { CODE: lines left out of that currency's total (no price, or no rate) } }
  // A total in a currency is the sum of the rounded line totals in that currency.
  function compute(trip, stops, table = TABLE) {
    const st = settings(trip, stops, table), { travelers, rooms, style, rates, items } = st;
    const codes = [...new Set([st.localCurrency, st.homeCurrency, "USD"].filter(Boolean))];
    const has = (code) => rateOf(rates, code) !== null;
    const main = st.localCurrency && has(st.localCurrency) ? st.localCurrency : st.localCurrency ? "USD" : has(st.homeCurrency) ? st.homeCurrency : "USD";
    const second = st.homeCurrency !== main && has(st.homeCurrency) ? st.homeCurrency : null;
    const byId = new Map((Array.isArray(stops) ? stops : []).filter((s) => s && typeof s.id === "string").map((s) => [s.id, s]));
    const tripCountry = mainCountry(stops);
    const rows = P.cityOrder(trip, stops).map((r) => {
      const list = r.stops.map((id) => byId.get(id)).filter(Boolean);
      return { ...r, list, country: most(list.map(countryOf)) || tripCountry };
    });
    const { source, out: qty } = counts(trip, stops, rows);
    const lines = [];
    const estRates = new Map([...Object.entries(table.refRates?.rates ?? {}), ...rates]);  // fetched and typed rates win
    const find = (kind, names) => { for (const n of names) { const k = key[kind](n); if (items.has(k)) return k; } return null; };

    function line(base, estimate, per, q) {
      const k = base.key, it = items.get(k);
      const qPlan = q, qOwn = it && Number.isInteger(it.qty) && "qtyPlan" in base ? it.qty : null;
      const quantity = qOwn ?? q;
      const unit = it ? { amount: it.amount, currency: it.currency } : estimate && !estimate.none ? estimate : null;
      const tag = it ? "yours" : unit ? "estimate" : "none";
      const totals = Object.fromEntries(codes.map((code) => {
        if (!unit) return [code, null];
        const v = convert(unit.amount * quantity * per, unit.currency, code, rates, it ? rates : estRates);
        return [code, v === null ? null : Math.round(v)];
      }));
      const l = { ...base, tag, unit, estimate: estimate && !estimate.none ? { amount: estimate.amount, currency: estimate.currency } : null,
        qty: quantity, per, totals };
      if ("qtyPlan" in base) { l.qtyPlan = qPlan; l.qtyGuess = source === "guess" && qOwn === null; }
      if (tag === "none" && estimate?.reason) l.reason = estimate.reason;
      lines.push(l);
      return l;
    }

    const cities = rows.map((r, i) => {
      const lv = level(table, r.country), names = [r.city, ...r.cities.filter((c) => c !== r.city)];
      const tax = Number.isFinite(lv.row?.tax) ? lv.row.tax : 0;
      const room = pick(lv, "hotel", style) * (travelers === 1 ? table.single : 1) + tax * travelers / rooms;
      const keys = [], free = [];
      const city = (kind) => ({ key: find(kind, names) || key[kind](r.city), kind, city: r.city });
      keys.push(line({ ...city("stay"), cat: "stay", qtyPlan: 0, taxUSD: tax }, { amount: room, currency: "USD" }, rooms, qty[i].nights).key);
      keys.push(line({ ...city("food"), cat: "food", qtyPlan: 0 }, { amount: pick(lv, "food", style), currency: "USD" }, travelers, qty[i].days).key);
      keys.push(line({ ...city("local"), cat: "transport", qtyPlan: 0 }, { amount: pick(lv, "local", style), currency: "USD" }, travelers, qty[i].days).key);
      const taken = new Set();
      for (const s of r.list) {
        const k = key.stop(s.id), tk = ticketFor(table, level(table, countryOf(s) || r.country), s, taken);
        if (tk.free && !items.has(k)) { free.push(s.id); continue; }
        const extra = { ...(tk.sight ? { sight: tk.sight } : {}), ...(tk.type ? { type: tk.type } : {}) };
        keys.push(line({ key: k, kind: "stop", cat: "tickets", city: r.city, stopId: s.id, name: s.name, ...extra },
          tk.free ? null : { amount: tk.amount, currency: tk.currency }, travelers, 1).key);
      }
      return { city: r.city, cities: r.cities.slice(), country: lv.country, tier: lv.tier, world: lv.world, keys, free };
    });

    // Legs between consecutive rows, in the current order. A leg she priced stays with its pair (another order: orphan).
    const between = { keys: [] };
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1], b = rows[i], d = km(a, b), lv = level(table, a.country), L = table.legs;
      let k = null;
      for (const x of [a.city, ...a.cities]) for (const y of [b.city, ...b.cities]) if (!k && items.has(key.leg(x, y))) k = key.leg(x, y);
      const est = d > L.maxKm ? { none: true, reason: "flight" }
        : { amount: Math.max(L.minUSD, d * L.railFactor * lv.prices.railKm * L.style[style]), currency: "USD" };
      between.keys.push(line({ key: k || key.leg(a.city, b.city), kind: "leg", cat: "transport", city: null, from: a.city, to: b.city,
        ...(a.country ? { fromCc: a.country } : {}), ...(b.country ? { toCc: b.country } : {}), km: Math.round(d) }, est, travelers, 1).key);
    }

    // Other costs: whole group, always hers, in number order; at most 30 (store.js).
    const others = { keys: [] };
    const otherKeys = [...items.keys()].filter((k) => parseKey(k)?.kind === "other").sort((x, y) => parseKey(x).n - parseKey(y).n);
    for (const k of otherKeys.slice(0, LIMITS.other)) {
      const it = items.get(k), label = typeof it.label === "string" ? it.label : "";
      others.keys.push(line({ key: k, kind: "other", cat: "other", city: null, label }, null, 1, 1).key);
    }

    // Sums.
    const byKey = new Map(lines.map((l) => [l.key, l]));
    const sum = (keys) => keys.reduce((s, k) => add(s, byKey.get(k).totals), zero(codes));
    const anyEstimate = (keys) => keys.some((k) => byKey.get(k).tag === "estimate");
    for (const g of [...cities, between, others]) { g.totals = sum(g.keys); g.estimated = anyEstimate(g.keys); }
    const cats = ["stay", "transport", "tickets", "food", "other"];
    const categories = Object.fromEntries(cats.map((cat) => [cat, sum(lines.filter((l) => l.cat === cat).map((l) => l.key))]));
    const total = sum(lines.map((l) => l.key));
    const part = (tag) => lines.filter((l) => l.tag === tag).reduce((s, l) => add(s, l.totals), zero(codes));
    const est = part("estimate"), mine = part("yours");
    const each = (f) => Object.fromEntries(codes.map((code) => [code, f(code)]));
    const tripDays = P.tripDates(trip).length;
    return {
      asked: st.asked, travelers, rooms, style, homeCurrency: st.homeCurrency, localCurrency: st.localCurrency,
      country: tripCountry, source, tripDays, codes, main, second,
      lines, cities, between, others, categories, total,
      low: each((code) => mine[code] + Math.round(est[code] * (1 - table.range))),
      high: each((code) => mine[code] + Math.round(est[code] * (1 + table.range))),
      perPerson: each((code) => Math.round(total[code] / travelers)),
      perDay: tripDays ? each((code) => Math.round(total[code] / tripDays)) : null,
      estimated: lines.some((l) => l.tag === "estimate"),
      yours: lines.filter((l) => l.tag === "yours").length,
      counted: lines.filter((l) => l.tag === "yours" || (l.tag === "estimate" && l.unit.amount > 0)).length,
      leftOut: each((code) => lines.filter((l) => l.totals[code] === null).length),
    };
  }

  // "about" rounding, for display only (Chiara, defaults.md section 7): to 10, or to 1,000 where 1 USD buys 50 or more.
  function roundAbout(amount, code, budget) {
    const r = code === "USD" ? 1 : Number(isObj(budget?.rates) && own(budget.rates, code) ? budget.rates[code] : NaN);
    const step = Number.isFinite(r) && r >= 50 ? 1000 : 10;
    return Math.round(amount / step) * step;
  }

  // ---- a stop's ticket type, from what the search already returned (no extra call) ----
  // Google: placePrediction.types / Place types / Text Search types. OSM: Photon osm_key + osm_value, Nominatim class + type.
  const ticketFromTypes = (types, table = TABLE) => {
    const list = Array.isArray(types) ? types.filter((x) => typeof x === "string") : [];
    return table.ticketTypes.find(([, g]) => list.some((x) => g.includes(x)))?.[0] ?? null;
  };
  const ticketFromOsm = (k, v, table = TABLE) =>
    (typeof k === "string" && typeof v === "string" ? table.ticketTypes.find(([, , o]) => o.includes(`${k}:${v}`))?.[0] ?? null : null);

  // ---- a stop's ticket type, from its Wikipedia short description (English; anything unclear is null) ----
  const SPLIT = /[,;:()\u2013\u2014\u2015]|\s-\s|&|\/|\b(?:and|or|then|later|now)\b/;
  // Words that end the head phrase, and words that start a phrase about somewhere else.
  const PREP = new Set(("in at near on by of next opposite beside behind from within inside across along overlooking above around " +
    "for with built located founded dedicated housing containing named between under over towards toward outside").split(" "));
  const wordsOf = (x) => x.replace(/[^a-z]+/g, " ").trim().split(" ").filter(Boolean);
  function ticketFromDesc(desc, table = TABLE) {
    if (typeof desc !== "string" || !desc.trim()) return null;
    const text = desc.slice(0, 300).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const found = new Set();
    for (const seg of text.split(SPLIT)) {
      let w = wordsOf(seg);
      if (!w.length || PREP.has(w[0])) continue;
      const cut = w.findIndex((x, i) => i > 0 && PREP.has(x));
      if (cut > 0) w = w.slice(0, cut);
      const phrase = ` ${w.join(" ")} `;
      let best = null;
      for (const type of TICKETS) {
        for (const term of table.ticketWords[type] || []) {
          const re = new RegExp(` ${term}(?:s|es)? `, "g");
          for (let m; (m = re.exec(phrase));) {
            re.lastIndex = m.index + 1;              // overlapping, so "park park" cannot hide a second hit
            const before = phrase.slice(0, m.index).trim().split(" ").pop();
            if ((table.noWordBefore[type] || []).includes(before)) continue;
            if (!best || m.index > best.at) best = { at: m.index, type };
          }
        }
      }
      if (best) found.add(best.type);
    }
    return found.size === 1 ? [...found][0] : null;
  }

  // ---- changing items (the view saves the result with Store.updateTrip(trip, { budget })) ----
  function cleanItem(k, it) {
    const p = parseKey(k);
    if (!p || !isObj(it) || !Number.isFinite(it.amount) || it.amount < 0 || it.amount > LIMITS.amount || !CODE.test(it.currency)) return null;
    const out = { amount: it.amount, currency: it.currency };
    if (["stay", "food", "local"].includes(p.kind) && intIn(it.qty, 0, LIMITS.qty) !== null) out.qty = it.qty;
    if (p.kind === "other" && typeof it.label === "string" && it.label.trim()) out.label = it.label.trim().slice(0, LIMITS.label);
    return out;
  }
  const itemsOf = (budget) => (isObj(budget?.items) ? budget.items : {});
  function setItem(budget, k, it) {
    const item = cleanItem(k, it);
    if (!item || !isObj(budget)) return null;
    return { ...budget, items: { ...itemsOf(budget), [k]: item } };
  }
  function removeItem(budget, k) {
    if (!isObj(budget)) return budget;
    const items = { ...itemsOf(budget) };
    delete items[k];
    return { ...budget, items };
  }
  function nextOtherKey(budget) {
    const ns = Object.keys(itemsOf(budget)).map(parseKey).filter((p) => p?.kind === "other").map((p) => p.n);
    return ns.length >= LIMITS.other ? null : key.other(ns.length ? Math.max(...ns) + 1 : 1);
  }

  // ---- exchange rates: rates[code] = units of code for 1 USD; USD itself is never stored ----
  const manual = (budget, code) => isObj(budget?.rateManual) && budget.rateManual[code] === true && own(budget.rateManual, code);
  function neededCodes(budget) {
    const list = [budget?.localCurrency, budget?.homeCurrency, ...Object.values(itemsOf(budget)).map((x) => x?.currency)];
    return [...new Set(list.filter((x) => typeof x === "string" && CODE.test(x) && x !== "USD" && !manual(budget, x)))].sort();
  }

  // Frankfurter v2 (central bank reference rates, https://frankfurter.dev; apis.md section 1, checked live 2026-12-07):
  //   GET https://api.frankfurter.dev/v2/rates?base=USD&quotes=EUR,JPY
  //   -> [{ "date": "2026-12-07", "base": "USD", "quote": "EUR", "rate": 0.92307 }, ...] (1 USD = rate units of quote)
  // frankfurterUrl(budget) -> that URL for neededCodes(), or null when there is nothing to ask (no call then).
  // ratesFromFrankfurter(json) -> { rates: { CODE: unitsPerUSD }, date } or null. Only rows with base "USD", a 3-letter
  // uppercase quote other than USD and a finite rate above 0 are kept; a code missing from the answer stays missing.
  function frankfurterUrl(budget) {
    const codes = neededCodes(budget);
    return codes.length ? "https://api.frankfurter.dev/v2/rates?base=USD&quotes=" + codes.join(",") : null;
  }
  function ratesFromFrankfurter(json) {
    if (!Array.isArray(json)) return null;
    const rates = Object.create(null), dates = [];
    for (const x of json) {
      if (!isObj(x) || x.base !== "USD" || !CODE.test(x.quote) || x.quote === "USD" || !okRate(x.rate)) continue;
      if (x.quote in rates) continue;
      rates[x.quote] = x.rate;
      if (typeof x.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x.date)) dates.push(x.date);
    }
    const codes = Object.keys(rates).sort();
    return codes.length ? { rates: Object.fromEntries(codes.map((k) => [k, rates[k]])), date: dates.sort().pop() ?? null } : null;
  }

  function mergeRates(budget, fetched) {
    if (!isObj(budget) || !isObj(fetched?.rates)) return budget;
    const rates = { ...(isObj(budget.rates) ? budget.rates : {}) };
    for (const [code, v] of Object.entries(fetched.rates)) if (CODE.test(code) && code !== "USD" && okRate(v) && !manual(budget, code)) rates[code] = v;
    return { ...budget, rates, ...(typeof fetched.date === "string" ? { rateDate: fetched.date } : {}) };
  }

  const rateIn = (budget, code) => (code === "USD" ? 1 : isObj(budget?.rates) && own(budget.rates, code) && budget.rates[code] > 0 ? budget.rates[code] : null);
  function pairRate(budget, from, to) {
    const a = rateIn(budget, from), b = rateIn(budget, to);
    return a && b ? b / a : null;
  }
  // Her own "1 {from} = value {to}" (ux.md 6): sets rates[from] (or rates[to] when from is USD) and flags it manual.
  // When neither side is USD and `to` has no rate yet, the pair can't be pinned: reason "needUsdRate" (the sheet then asks
  // "1 USD equals ___ {to}" first, through setPairRate(budget, "USD", to, value)).
  function setPairRate(budget, from, to, value) {
    if (!isObj(budget) || !CODE.test(from) || !CODE.test(to) || from === to || !(Number.isFinite(value) && value > 0 && value < 1e9)) return { ok: false, reason: "bad" };
    if (from !== "USD" && !rateIn(budget, to)) return { ok: false, reason: "needUsdRate" };
    const code = from === "USD" ? to : from, perUsd = from === "USD" ? value : rateIn(budget, to) / value;
    if (!okRate(perUsd)) return { ok: false, reason: "bad" };
    return { ok: true, budget: { ...budget, rates: { ...(isObj(budget.rates) ? budget.rates : {}), [code]: perUsd },
      rateManual: { ...(isObj(budget.rateManual) ? budget.rateManual : {}), [code]: true } } };
  }
  function useEcbRate(budget, code) {
    if (!isObj(budget) || !isObj(budget.rateManual)) return budget;
    const rateManual = { ...budget.rateManual };
    delete rateManual[code];
    return { ...budget, rateManual };
  }

  return Object.freeze({ TABLE, LIMITS, STYLES, key, parseKey, validKey, compute, defaults, roomsFor, mainCountry, localCurrencyFor,
    setItem, removeItem, nextOtherKey, neededCodes, frankfurterUrl, ratesFromFrankfurter, ticketFromTypes, ticketFromOsm, ticketFromDesc, TICKETS, mergeRates, pairRate, setPairRate, useEcbRate, roundAbout });
})();

if (typeof module !== "undefined") module.exports = Budget;
