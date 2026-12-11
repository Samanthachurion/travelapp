// Trip Itinerary: "Ideas" from Wikidata and Wikipedia (design: docs/design/ideas/data.md, travel.md, ux.md).
// A plain script that defines one global, Ideas (also works in Node for tests; fetch and localStorage are read when used,
// so a test can stub them). Load photos.js first: Ideas reuses its name matching, text cleaning and picture lookup.
//
//   Ideas.INTERESTS                       -> [{ key, classes:[Q...] }]   Chiara's 11 interests (the class lists are the shipped ones)
//   Ideas.forCity(place, { signal, lang })-> Promise<{ status, items, fetchedAt, source }>
//        place = { city, lat, lng, radiusKm }; the city name is never sent. status: "ok" | "stale" | "offline" | "limited" | "failed" | "aborted"
//   Ideas.cached(place)                   -> { status, items, fetchedAt, source } | undefined   sync, from the cache ("stale" = older than 14 days)
//   Ideas.rank(items, ctx)                -> [{ ...item, score, reason }]   pure; EVERY idea above the floors, best first (no cap); ctx = { interests, stops, hidden }
//   Ideas.capFor(days)                    -> min(8, 2+2*days), at least 4: the usual number to show, for the UI to apply
//   Ideas.toStop(item, city)              -> { name, lat, lng, city, wikidata, source: "wikidata" }
//   Ideas.reset(clearStorage?) / Ideas.flush()
//
// item = { id:"wd:Q123", qid, name, lat, lng, kinds:[interest keys], type (one interest key, "" when unknown), sitelinks (number | null),
//          views60 (number | null: English Wikipedia views over 60 days), desc (string | null: English one-line description), mustSee, visitMin, bookAhead, wiki (https URL we build), photo (Photos shape | null),
//          fame (0..1), title (English article), aliases:[...], bookKey (string | null) }
//
// Rules this file keeps:
// - Wikimedia gets the city centre rounded to 2 decimals, a radius and shipped class ids. Never a name, an interest or anything of the trip.
// - Everything from Wikimedia is untrusted: plain text only (Photos._plain), length-capped; a Q id must match /^Q[1-9]\d{0,12}$/;
//   every URL is built here on a fixed host; numbers and coordinates are range-checked; a body over 2 MB is dropped.
// - At most 1 SPARQL request at a time and 2 other requests; each is aborted after 20 s; a 429 pauses everything for Retry-After.
// - A failure is never cached. Without SPARQL we fall back to a Wikipedia geosearch (worse ranking, no new host).

const Ideas = (() => {
  const KEY = "itinerary-ideas-v1";
  const QV = 3;                                  // bump when the query or the class lists change: old cache entries are then ignored
  const WDQS = "https://query.wikidata.org/sparql"; // moves to query-next.wikidata.org in the 2026-2027 migration: change here and in _headers together
  const WIKI = "https://en.wikipedia.org/w/api.php";
  const WIKI_PAGE = "https://en.wikipedia.org/wiki/";
  const LANGS = ["en", "es", "it"];
  const TIMEOUT_MS = 20000, MAX_BYTES = 2 * 1024 * 1024, DEFAULT_PAUSE_MS = 60000, SLOW_MS = 8000;
  const TTL_FOUND = 14 * 864e5, TTL_NONE = 3 * 864e5, TTL_GEO = 864e5, KEEP_MS = 60 * 864e5;
  const CITY_CAP = 24, CACHE_CHARS = 400000, ROW_CAP = 80, SPARQL_LIMIT = 120, MIN_SITELINKS = 12, QUERY_MIN_SL = 20, MAX_ROUNDS = 4, GET_MAX = 6000;
  const FLOOR_CITY = 0.5, FLOOR_NEAR = 0.4, MUST_SEE = 0.75, CHAPEL_FLOOR = 0.6, NEAR_M = 500;

  // ---------- the 11 interests ----------
  // Root classes checked by Chiara on 2026-12-09 (travel.md section 1), plus Q108325 chapel (a church subclass; the tiny-chapel rule needs it).
  // The query follows "instance of" then "subclass of" UPWARDS from each candidate (wdt:P31/wdt:P279* ?root), so no subclass list is shipped:
  // a direct-P31 list missed the Pantheon, St Peter's Basilica and the Spanish Steps, and expanding downwards from the roots times out.
  const INTERESTS = Object.freeze([
    ["history", "Q839954 Q109607 Q1081138 Q4989906"],
    ["art", "Q33506 Q207694"],
    ["churches", "Q16970 Q2977 Q163687 Q124936 Q120560 Q44613 Q108325"],
    ["castles", "Q23413 Q16560 Q57821"],
    ["squares", "Q174782 Q483453 Q12280"],
    ["parks", "Q22698 Q1107656"],
    ["nature", "Q8502 Q23442 Q23397 Q34038"],
    ["stage", "Q24354 Q153562 Q1060829"],
    ["towers", "Q12518 Q11303"],
    ["quarters", "Q123705 Q330284"],
    ["kids", "Q43501 Q2281788 Q194195"],
  ].map(([key, q]) => Object.freeze({ key, classes: Object.freeze(q.split(" ")) })));
  const KEYS = new Set(INTERESTS.map((i) => i.key));
  // Never a place to visit, tested on the item's own "instance of" (a closure here was too slow): street, road, railway station, metro station, destroyed building, and cities
  // (the query would return "Rome" itself as a neighbourhood): city, comune of Italy, capital, big city, town, village.
  const EXCLUDE = Object.freeze(["Q79007", "Q34442", "Q55488", "Q928830", "Q19860854", "Q515", "Q747074", "Q5119", "Q1549591", "Q3957", "Q532"]);
  // Which interest names the type word on a card when a place has several (first in this list wins).
  const TYPE_ORDER = ["churches", "history", "castles", "squares", "art", "towers", "parks", "stage", "quarters", "nature", "kids"]; // the closure is loose (the Colosseum also matches art and stage), so history comes early
  const KIND_MIN = { churches: 30, squares: 30, art: 120, castles: 120, parks: 120, towers: 90, quarters: 90, stage: 90, nature: 120, kids: 180, history: 60 };

  // Book ahead (travel.md section 4, dated 2026-12-09): the card shows only a flag; the sentence lives in strings.md under bookKey.
  // A place matches when its English article title is one of `en` (and the Q id agrees when we know it). A wrong id here
  // means a missed flag, never a wrong one. Q ids other than the Colosseum are NOT verified: check them (see the handoff).
  const BOOK_AHEAD = Object.freeze([
    { key: "colosseum", qid: "Q10285", en: ["Colosseum"] },
    { key: "vatican", qid: null, en: ["Vatican Museums"] },
    { key: "uffizi", qid: null, en: ["Uffizi Gallery", "Uffizi"], site: "https://tickets.uffizi.it/" },
    { key: "pisa", qid: null, en: ["Leaning Tower of Pisa", "Tower of Pisa"] },
    { key: "borghese", qid: null, en: ["Galleria Borghese"] },
    { key: "dome", qid: null, en: ["Brunelleschi's Dome", "Dome of Florence Cathedral"] },
    { key: "accademia", qid: null, en: ["Galleria dell'Accademia"] },
  ].map((e) => Object.freeze(e)));

  // A place inside a bigger sight is not suggested next to it (travel.md section 4, "Inside, or containing"). English article titles.
  const CONTAINS = Object.freeze([
    ["Vatican Museums", ["Sistine Chapel", "Raphael Rooms", "Pinacoteca Vaticana", "Gallery of Maps", "Apostolic Palace"], 900],
    ["Galleria dell'Accademia", ["David (Michelangelo)", "Michelangelo's David", "David"], 300],
    ["Florence Cathedral", ["Brunelleschi's Dome", "Dome of Florence Cathedral"], 300],
    ["Capitoline Museums", ["Palazzo Nuovo", "Palazzo dei Conservatori"], 300],
    ["Santa Maria in Cosmedin", ["Mouth of Truth", "Bocca della Verità"], 150],
  ]);

  // ---------- small helpers ----------
  const now = () => Date.now();
  const finite = (n) => typeof n === "number" && Number.isFinite(n);
  const online = () => typeof navigator === "undefined" || navigator.onLine !== false;
  const store = () => { try { return globalThis.localStorage || null; } catch { return null; } };
  const QID = /^Q[1-9]\d{0,12}$/;
  const hasLL = (p) => !!p && finite(p.lat) && finite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;
  const photos = () => {
    if (typeof Photos !== "undefined") return Photos;
    try { return typeof require === "function" ? require("./photos.js") : null; } catch { return null; }
  };
  const planner = () => {
    if (typeof Planner !== "undefined") return Planner;
    try { return typeof require === "function" ? require("./planner.js") : null; } catch { return null; }
  };
  // Plain text for textContent or esc(): tags, entities and control characters gone, capped.
  function text(s, max) {
    const P = photos();
    if (P?._plain) return P._plain(s, max);
    const t = String(s ?? "").replace(/[<>\u0000-\u001f\u007f-\u009f]/g, " ").replace(/\s+/g, " ").trim();
    return t.length > max ? t.slice(0, max - 1) + "…" : t;
  }
  const norm = (s) => { const P = photos(); return P?._norm ? P._norm(s) : String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); };
  // 0..1 how much of `name` is in `title` (Photos' rule: a translation scores low on purpose)
  const score = (title, name) => { const P = photos(); return P?._score ? P._score(title, name) : (norm(title) === norm(name) ? 1 : 0); };
  function dist(a, b) {                           // metres, haversine
    const R = 6371000, rad = Math.PI / 180, dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  const r2 = (n) => (Math.round(n * 100) / 100).toFixed(2);
  const r4 = (n) => Math.round(n * 1e4) / 1e4;
  const langOf = (l) => { const x = String(l || "en").slice(0, 2).toLowerCase(); return LANGS.includes(x) ? x : "en"; };
  const err = (code) => Object.assign(new Error(code), { code });
  const pagesOf = (d) => (Array.isArray(d?.query?.pages) ? d.query.pages : []);

  // ---------- fame ----------
  // Chiara's formula (travel.md section 2) without the UNESCO term: "UNESCO is never set directly" on a monument (data.md 9), so U = 0
  // and fame is divided by 0.85 to keep the 0.70 / 0.50 / 0.40 thresholds meaning what she meant.
  function fameOf(it) {
    const S = it.sitelinks, V = it.views60;
    const s = finite(S) && S >= 1 ? Math.min(1, Math.log10(S) / 2.3) : null;
    const v = finite(V) && V >= 0 ? Math.min(1, Math.log10(1 + V / 60) / 3.5) : null; // V = average views a day
    if (s !== null && v !== null) return (0.45 * v + 0.4 * s) / 0.85;
    if (s !== null) return s;                     // page views failed: sitelinks only
    if (v !== null) return 0.8 * v;               // geosearch fallback: no sitelinks known, views alone count for less
    return 0;
  }
  const typeOf = (kinds) => TYPE_ORDER.find((k) => kinds.includes(k)) || "";
  function visitMinOf(it) {
    const P = planner();
    let min = 0;
    for (const n of [it.name, it.title]) {
      const v = P?.visitMinutes ? P.visitMinutes({ name: n }) : 60;
      if (finite(v) && v !== 60) { min = v; break; }   // 60 is Planner's "unknown"
    }
    if (!min) min = KIND_MIN[it.type] || 60;
    return Math.max(30, Math.round(min / 30) * 30);
  }
  function bookOf(it) {
    const names = [it.title, it.name].map(norm);
    for (const b of BOOK_AHEAD) {
      if (b.qid && b.qid !== it.qid) continue;
      if (b.en.some((t) => names.includes(norm(t)))) return b.key;
    }
    return null;
  }
  const wikiUrl = (title) => WIKI_PAGE + encodeURIComponent(title.replace(/ /g, "_")).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());

  // ---------- rows (what is stored) and items (what the app gets) ----------
  // row = { q:"Q123", n:name, t:English title, a:[aliases], la, ln, v:views60|null, s:sitelinks|null, k:[kinds], f:Commons file|null, d:English short description|null (optional) }
  const okStr = (s, n) => typeof s === "string" && s.length > 0 && s.length <= n && !/[<>\u0000-\u001f]/.test(s);
  function rowOk(r) {
    return !!r && typeof r === "object" && QID.test(r.q) && okStr(r.n, 120) && okStr(r.t, 120) && hasLL({ lat: r.la, lng: r.ln }) &&
      Array.isArray(r.a) && r.a.length <= 4 && r.a.every((x) => okStr(x, 120)) && (r.v === null || (finite(r.v) && r.v >= 0 && r.v <= 1e9)) &&
      (r.s === null || (finite(r.s) && r.s >= 0 && r.s <= 1e4)) && Array.isArray(r.k) && r.k.length <= 11 && r.k.every((k) => KEYS.has(k)) &&
      (r.f === null || (typeof r.f === "string" && r.f.length <= 200 && !/[<>|\u0000-\u001f]/.test(r.f))) &&
      (r.d === undefined || r.d === null || okStr(r.d, 140));
  }
  const built = new WeakMap();
  function toItem(r) {
    let it = built.get(r);
    if (!it) {
      const base = { id: "wd:" + r.q, qid: r.q, name: r.n, title: r.t, aliases: r.a.slice(), lat: r.la, lng: r.ln, kinds: r.k.slice(), type: typeOf(r.k),
        sitelinks: r.s, views60: r.v, desc: r.d || null };
      base.fame = fameOf(base);
      base.mustSee = base.fame >= MUST_SEE;
      base.visitMin = visitMinOf(base);
      base.bookKey = bookOf(base);
      base.bookAhead = !!base.bookKey;
      base.wiki = wikiUrl(r.t);
      it = Object.freeze(base);
      built.set(r, it);
    }
    return { ...it, photo: (r.f && photos()?.cachedFile?.(r.f)) || null };
  }

  // ---------- cache (one key, like photos.js) ----------
  const mem = new Map();           // cityKey -> { t, src: "w" | "g", rows }
  const flights = new Map();       // cityKey -> a request in progress
  let loaded = false, dirty = false, saveTimer = null, pausedUntil = 0, sparqlTail = Promise.resolve(), slots = 2;
  const slotWaiters = [];

  function cityKey(place, lang) {
    return `${r2(place.lat)},${r2(place.lng)}|r${radiusOf(place)}|${langOf(lang)}|q${QV}`;
  }
  const CITY_KEY = /^-?\d{1,3}\.\d{2},-?\d{1,3}\.\d{2}\|r\d{1,2}\|(?:en|es|it)\|q\d{1,4}$/;   // what cityKey makes; anything else in storage ("__proto__") is skipped
  const radiusOf = (place) => Math.min(15, Math.max(3, Math.round(finite(place?.radiusKm) ? place.radiusKm : 5)));

  function load() {
    if (loaded) return;
    loaded = true;
    try {
      const raw = store()?.getItem(KEY);
      const data = raw ? JSON.parse(raw) : null;
      if (!data || data.v !== 1 || !data.cities || typeof data.cities !== "object") return;
      const t0 = now();
      for (const [k, e] of Object.entries(data.cities)) {
        if (!CITY_KEY.test(k) || !e || !finite(e.t) || e.t > t0 + 864e5 || t0 - e.t > KEEP_MS || !Array.isArray(e.rows)) continue;
        mem.set(k, { t: e.t, src: e.src === "g" ? "g" : "w", rows: e.rows.filter(rowOk).slice(0, ROW_CAP) });
      }
    } catch { /* unreadable storage or bad JSON: start empty */ }
  }
  function flush() {
    clearTimeout(saveTimer); saveTimer = null;
    if (!dirty) return;
    const ls = store();
    if (!ls) return;
    let size = 0;                                  // about 400,000 characters at most: the oldest cities go first
    const newest = [...mem.entries()].sort((x, y) => y[1].t - x[1].t).slice(0, CITY_CAP).filter(([k, e]) => (size += JSON.stringify(e).length + k.length + 6) <= CACHE_CHARS);
    for (const share of [1, 0.5, 0.2]) {       // full or blocked storage: try a smaller copy, never lose the memory copy
      try {
        const cities = {};
        for (const [k, e] of newest.slice(0, Math.ceil(newest.length * share))) cities[k] = e;
        ls.setItem(KEY, JSON.stringify({ v: 1, cities }));
        dirty = false;
        return;
      } catch { /* try smaller */ }
    }
  }
  function put(key, src, rows) {
    mem.set(key, { t: now(), src, rows });
    if (mem.size > CITY_CAP) for (const [k] of [...mem.entries()].sort((a, b) => a[1].t - b[1].t).slice(0, mem.size - CITY_CAP)) mem.delete(k);
    dirty = true;
    if (!saveTimer) { saveTimer = setTimeout(flush, 400); saveTimer?.unref?.(); }
  }
  if (typeof document !== "undefined" && document.addEventListener) {
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
  }
  const ttlOf = (e) => (e.src === "g" ? TTL_GEO : e.rows.length ? TTL_FOUND : TTL_NONE);
  const freshE = (e) => !!e && now() - e.t < ttlOf(e);
  const view = (e, status) => ({ status, items: e ? e.rows.map(toItem) : [], fetchedAt: e ? e.t : 0, source: e?.src === "g" ? "geosearch" : "wikidata" });

  // ---------- network ----------
  function retryMs(res) {
    const h = String(res.headers?.get?.("retry-after") ?? "").trim();
    let ms = /^\d+$/.test(h) ? +h * 1000 : h ? Date.parse(h) - now() : DEFAULT_PAUSE_MS;
    if (!finite(ms)) ms = DEFAULT_PAUSE_MS;
    return Math.min(600000, Math.max(5000, ms));
  }
  // GET (or form POST) -> parsed JSON. No custom headers (they would add a CORS preflight), no cookies.
  async function http(url, init, sig) {
    if (now() < pausedUntil) throw err("limited");
    if (sig?.aborted) throw err("aborted");
    const ctl = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; ctl.abort(); }, TIMEOUT_MS);
    const onAbort = () => ctl.abort();
    sig?.addEventListener?.("abort", onAbort, { once: true });
    try {
      const res = await fetch(url, { ...init, signal: ctl.signal, credentials: "omit", mode: "cors" });
      if (res.status === 429) { pausedUntil = now() + retryMs(res); throw err("limited"); }
      if (!res.ok) throw err("http");
      if (Number(res.headers?.get?.("content-length")) > MAX_BYTES) throw err("big");
      const body = typeof res.text === "function" ? await res.text() : JSON.stringify(await res.json());
      if (body.length > MAX_BYTES) throw err("big");
      return JSON.parse(body);
    } catch (e) {
      if (e?.code) throw e;
      throw err(sig?.aborted ? "aborted" : timedOut ? "timeout" : "network");
    } finally { clearTimeout(timer); sig?.removeEventListener?.("abort", onAbort); }
  }
  // One SPARQL request at a time (the expensive, fragile one).
  function inSparqlQueue(fn) {
    const run = sparqlTail.then(fn, fn);
    sparqlTail = run.then(() => {}, () => {});
    return run;
  }
  // At most 2 Wikipedia / Commons requests in flight.
  async function gated(fn) {
    while (slots <= 0) await new Promise((r) => slotWaiters.push(r));
    slots--;
    try { return await fn(); } finally { slots++; slotWaiters.shift()?.(); }
  }
  async function wikiApi(params, sig) {
    const qs = new URLSearchParams({ action: "query", format: "json", formatversion: "2", origin: "*", ...params });
    const d = await gated(() => http(`${WIKI}?${qs}`, { method: "GET" }, sig));
    if (d?.error) {
      if (/ratelimit/i.test(String(d.error.code))) pausedUntil = now() + DEFAULT_PAUSE_MS;
      throw err("api");
    }
    return d;
  }

  // ---------- SPARQL ----------
  // Built from numbers (toFixed), a clamped radius, shipped class ids and a language code from a fixed list: no typed text goes in.
  function buildQuery(c) {
    const vals = INTERESTS.flatMap((i) => i.classes.map((q) => `("${i.key}" wd:${q})`)).join(" ");
    const ex = EXCLUDE.map((q) => "wd:" + q).join(" ");
    const labels = c.lang === "en" ? "en" : `${c.lang},en`;
    return `SELECT ?item ?itemLabel ?coord ?sl ?title ?lit ?les ?chapel
       (GROUP_CONCAT(DISTINCT ?key; separator=" ") AS ?keys)
WHERE {
  SERVICE wikibase:around {
    ?item wdt:P625 ?coord .
    bd:serviceParam wikibase:center "Point(${c.lng.toFixed(2)} ${c.lat.toFixed(2)})"^^geo:wktLiteral ;
                    wikibase:radius "${c.r}" .
  }
  ?item wikibase:sitelinks ?sl .
  FILTER(?sl >= ${QUERY_MIN_SL})
  ?art schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?title .
  VALUES (?key ?root) { ${vals} }
  ?item wdt:P31/wdt:P279* ?root .
  FILTER NOT EXISTS { VALUES ?ex { ${ex} } ?item wdt:P31 ?ex }
  FILTER NOT EXISTS { ?item wdt:P576 ?gone . FILTER(?gone < NOW()) }
  BIND(EXISTS { ?item wdt:P31 wd:Q108325 } AS ?chapel)
  OPTIONAL { ?item rdfs:label ?lit . FILTER(LANG(?lit) = "it") }
  OPTIONAL { ?item rdfs:label ?les . FILTER(LANG(?les) = "es") }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "${labels}" . }
}
GROUP BY ?item ?itemLabel ?coord ?sl ?title ?lit ?les ?chapel
ORDER BY DESC(?sl)
LIMIT ${SPARQL_LIMIT}`;
  }
  async function runSparql(query, sig) {
    const form = new URLSearchParams({ query, format: "json" }).toString();
    const get = `${WDQS}?${form}`;
    if (get.length <= GET_MAX) return http(get, { method: "GET" }, sig);
    return http(WDQS, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: form }, sig);
  }
  const POINT = /^Point\((-?\d{1,3}(?:\.\d+)?(?:[eE][-+]?\d+)?) (-?\d{1,3}(?:\.\d+)?(?:[eE][-+]?\d+)?)\)$/;
  const ENTITY = /^https?:\/\/www\.wikidata\.org\/entity\/(Q[1-9]\d{0,12})$/;
  // SPARQL JSON -> candidates, each checked. WKT is longitude first; a row outside the search circle is a swapped or bad coordinate.
  function candidatesFrom(json, c) {
    const out = [], seen = new Set();
    const bindings = Array.isArray(json?.results?.bindings) ? json.results.bindings.slice(0, SPARQL_LIMIT * 2) : [];
    for (const b of bindings) {
      const q = ENTITY.exec(String(b?.item?.value ?? ""))?.[1];
      const pt = POINT.exec(String(b?.coord?.value ?? ""));
      if (!q || !pt || seen.has(q)) continue;
      const lng = +pt[1], lat = +pt[2], sl = Number(b?.sl?.value);
      if (!hasLL({ lat, lng }) || !finite(sl) || sl < 0 || sl > 1e4 || dist({ lat: c.lat, lng: c.lng }, { lat, lng }) > c.r * 1250 + 1000) continue;
      const kinds = new Set(String(b?.keys?.value ?? "").split(" ").filter((k) => KEYS.has(k)));
      const title = text(b?.title?.value, 120);
      if (!kinds.size || !title || title.includes("|")) continue;
      let label = text(b?.itemLabel?.value, 120);
      if (!label || QID.test(label)) label = title;       // the label service answers with the Q id when it has no label
      const aliases = [...new Map([title, text(b?.lit?.value, 120), text(b?.les?.value, 120)].filter((x) => x && x !== label).map((x) => [norm(x), x])).values()];
      seen.add(q);
      out.push({ q, n: label, t: title, a: aliases, la: r4(lat), ln: r4(lng), s: Math.round(sl), k: [...kinds], chapel: b?.chapel?.value === "true" && kinds.size === 1 && kinds.has("churches") });
    }
    return out;
  }

  // ---------- Wikipedia: page views and picture file for up to 80 titles ----------
  const viewsOf = (pv) => {
    const days = pv && typeof pv === "object" ? Object.values(pv).filter((x) => finite(x) && x >= 0) : [];
    return days.length ? Math.min(1e9, Math.round(days.reduce((a, b) => a + b, 0) * 60 / days.length)) : 0; // null days are not counted
  };
  async function wikiEnrich(titles, sig, extra = {}) {
    const pages = new Map(), alias = new Map();
    async function pull(base) {                   // follows "continue" for at most MAX_ROUNDS requests
      let cont = {};
      for (let round = 0; round < MAX_ROUNDS; round++) {
        const d = await wikiApi({ prop: "pageviews|pageimages|pageprops", ppprop: "wikibase-shortdesc", piprop: "name", pilicense: "free", pilimit: "max", pvipdays: "60", ...base, ...cont }, sig);
        for (const n of [...(d?.query?.normalized || []), ...(d?.query?.redirects || [])]) if (typeof n?.from === "string" && typeof n?.to === "string") alias.set(n.from, n.to);
        for (const p of pagesOf(d)) {
          if (typeof p?.title !== "string") continue;
          const prev = pages.get(p.title) || {};
          pages.set(p.title, { ...prev, ...p, pageviews: { ...(prev.pageviews || {}), ...(p.pageviews || {}) }, pageprops: { ...(prev.pageprops || {}), ...(p.pageprops || {}) } });
        }
        if (base.generator && d && typeof d === "object" && "batchcomplete" in d) return;   // the first batch of a list is enough: never page on to results 51-200
        const next = d?.continue;
        if (!next || typeof next !== "object") return;
        // only "continue" / "...continue" keys: an answer can't swap our own parameters (origin, titles, generator, ggscoord)
        cont = Object.fromEntries(Object.entries(next).filter(([k, v]) => (/^[a-z]*continue$/.test(k) && typeof v === "string" && v.length <= 1000) || (/^g(?:sr|gs)offset$/.test(k) && Number.isInteger(v) && v >= 0 && v <= 500)).map(([k, v]) => [k, String(v)]));
      }
    }
    if (extra.generator) await pull(extra);
    else for (let i = 0; i < titles.length; i += 50) await pull({ ...extra, titles: titles.slice(i, i + 50).join("|"), redirects: "1" });
    const find = (t) => { let x = t; for (let k = 0; k < 3 && alias.has(x) && alias.get(x) !== x; k++) x = alias.get(x); return pages.get(x); };
    return { pages, find };
  }
  const descOf = (p) => text(p?.pageprops?.["wikibase-shortdesc"], 140) || null;   // Wikipedia's one-line description (English)
  const fileOf = (p) => (typeof p?.pageimage === "string" && /^[^\u0000-\u001f<>|]{3,200}$/.test(p.pageimage) ? p.pageimage : null);

  // ---------- fallback: geosearch around the centre (no classes, no sitelinks) ----------
  const KIND_WORDS = [
    [/\b(church|cathedral|basilica|abbey|monastery|duomo|chapel)\b/i, "churches"], [/\b(castle|palace|fortress|fort|citadel|villa)\b/i, "castles"],
    [/\b(museum|gallery)\b/i, "art"], [/\b(tower|skyscraper)\b/i, "towers"], [/\b(square|piazza|fountain|bridge)\b/i, "squares"],
    [/\b(park|garden|gardens|green ?space)\b/i, "parks"], [/\b(theatre|theater|opera|concert hall)\b/i, "stage"], [/\b(market|neighbou?rhood)\b/i, "quarters"],
    [/\b(zoo|aquarium|amusement park)\b/i, "kids"], [/\b(mountain|island|lake|waterfall|hill)\b/i, "nature"],
    [/\b(archaeological|ancient|ruins?|monument|historic|temple|arch|amphitheat\w+|forum|catacombs?|mausoleum|obelisk|column|baths?|circus|building complex|complex of buildings)\b/i, "history"],
  ];
  const GONE = /\(\d{3,4}\s*[–-]\s*\d{3,4}\)|\b(demolished|destroyed)\b/i;   // "Royal palace in Paris (1564–1883)": no longer there to visit ("Former Roman temple" still is)
  const NOT_A_SIGHT = /\b(street|road|avenue|boulevard|railway station|metro station|subway station|train station|bus station|district|municipality|frazione|comune|hotel|restaurant|hospital|school)\b/i;
  // Two Wikipedia lists around the centre (rounded to 2 decimals, no names sent), joined: the MOST LINKED pages inside the radius (a dense city's
  // nearest 50 are streets and embassies), and the 50 nearest (the "near your stop" ideas). Only pages whose own coordinates are inside the radius.
  async function geoRows(c, sig) {
    const props = { prop: "coordinates|pageprops|pageimages|pageviews", ppprop: "wikibase_item|wikibase-shortdesc", colimit: "max" };
    const km = Math.min(10, Math.max(1, c.r));
    const [pop, near] = await Promise.all([
      wikiEnrich([], sig, { generator: "search", gsrsearch: `nearcoord:${km}km,${r2(c.lat)},${r2(c.lng)}`, gsrsort: "incoming_links_desc", gsrlimit: "50", gsrnamespace: "0", ...props }).catch((e) => { if (e.code === "aborted" || e.code === "limited") throw e; return null; }),
      wikiEnrich([], sig, { generator: "geosearch", ggscoord: `${r2(c.lat)}|${r2(c.lng)}`, ggsradius: String(Math.min(10000, c.r * 1000)), ggslimit: "50", ggsnamespace: "0", ...props }).catch((e) => { if (e.code === "aborted" || e.code === "limited") throw e; return null; }),
    ]);
    if (!pop && !near) throw err("network");
    const rows = [], seen = new Set();
    for (const p of [...(pop ? pop.pages.values() : []), ...(near ? near.pages.values() : [])]) {
      const q = p.pageprops?.wikibase_item, co = p.coordinates?.[0], desc = text(p.pageprops?.["wikibase-shortdesc"], 140), title = text(p.title, 120);
      if (!QID.test(q) || seen.has(q) || !title || title.includes("|") || !co || !hasLL({ lat: co.lat, lng: co.lon }) || NOT_A_SIGHT.test(desc) || GONE.test(desc)) continue;
      if (dist({ lat: c.lat, lng: c.lng }, { lat: co.lat, lng: co.lon }) > c.r * 1250 + 1000) continue;   // same margin as the Wikidata rows
      const kinds = KIND_WORDS.filter(([re]) => re.test(desc)).map(([, k]) => k);
      if (!kinds.length) continue;                       // without classes, only places whose description says what they are
      seen.add(q);
      rows.push({ q, n: title, t: title, a: [], la: r4(co.lat), ln: r4(co.lon), v: viewsOf(p.pageviews), s: null, k: [...new Set(kinds)], f: fileOf(p), d: desc || null });
    }
    return rows;
  }

  // ---------- one city ----------
  async function fetchCity(c, sig) {
    let cands = null, answered = false;
    const sctl = new AbortController(), onAbort = () => sctl.abort();      // the SPARQL request can be dropped without dropping the whole city
    sig.addEventListener?.("abort", onAbort, { once: true });
    const sparql = inSparqlQueue(async () => {
      if (sctl.signal.aborted) throw err("aborted");
      const json = await runSparql(buildQuery(c), sctl.signal);
      if (!Array.isArray(json?.results?.bindings)) throw err("http");   // an error body ({"error":..}) is not "no places here"
      answered = true;
      return candidatesFrom(json, c);
    }).then((v) => ({ v }), (e) => ({ e }));
    let timer, geoP;
    const geo = () => (geoP ??= geoRows(c, sig));                  // the two Wikipedia lists are asked once per city, whichever path needs them
    try {
      let first = await Promise.race([sparql, new Promise((r) => { timer = setTimeout(() => r(null), SLOW_MS); })]);
      if (!first) {                                                  // Wikidata is slow: show the Wikipedia list now instead of waiting up to 20 s
        let rows = [];
        try { rows = finishRows(await geo()); } catch (e) { if (e.code === "aborted" || e.code === "limited") throw e; }
        if (rows.length) { sctl.abort(); return withPhotos({ src: "g", rows, partial: false }, sig); }
        first = await sparql;
      }
      if (first.e) { if (first.e.code === "aborted" || first.e.code === "limited") throw first.e; } else cands = first.v;   // any other error: geosearch below
    } finally { clearTimeout(timer); sig.removeEventListener?.("abort", onAbort); if (!answered) sctl.abort(); }
    if (!cands || !cands.length) {                                 // no answer, or an answer with nothing usable: the geosearch tries
      const rows = finishRows(await geo());
      if (rows.length) return withPhotos({ src: "g", rows, partial: false }, sig);
      if (!answered) throw err("empty");                          // both failed: a failure (Retry), never cached as "nothing here"
      return { src: "w", rows: [], partial: false };               // Wikidata answered and the area really is empty
    }
    const top = cands.slice(0, ROW_CAP);
    let partial = false, got = null;
    try { got = await wikiEnrich(top.map((r) => r.t), sig); } catch (e) { if (e.code === "aborted") throw e; partial = true; }
    const rows = top.map((r) => {
      const p = got?.find(r.t);
      return { ...r, v: got ? viewsOf(p?.pageviews) : null, f: got ? fileOf(p) : null, d: got ? descOf(p) : null };
    });
    const kept = finishRows(rows);
    if (!kept.length) {                                          // Wikidata's places all fell under the fame floor: the geosearch may still know some
      try { const g = finishRows(await geo()); if (g.length) return withPhotos({ src: "g", rows: g, partial: false }, sig); } catch (e) { if (e.code === "aborted") throw e; }
    }
    return withPhotos({ src: "w", rows: kept, partial }, sig);   // partial: no page views, so it is shown but not cached
  }
  // Pictures for the best 24 (one Commons request); a failure only means no picture.
  async function withPhotos(res, sig) {
    const P = photos();
    if (P?.fromFiles) { try { await P.fromFiles(res.rows.slice(0, 24).map((r) => r.f).filter(Boolean), { signal: sig }); } catch { /* no pictures */ } }
    return res;
  }
  // Fame floor for "near a stop", then the tiny-chapel rule, best first. The temporary `chapel` flag is not stored.
  function finishRows(rows) {
    return rows.map((r) => ({ r, fame: fameOf({ sitelinks: r.s, views60: r.v }) }))
      .filter(({ r, fame }) => fame >= FLOOR_NEAR && !(r.chapel && fame < CHAPEL_FLOOR))
      .sort((a, b) => b.fame - a.fame || (b.r.s ?? 0) - (a.r.s ?? 0)).slice(0, ROW_CAP)
      .map(({ r }) => ({ q: r.q, n: r.n, t: r.t, a: r.a, la: r.la, ln: r.ln, v: r.v, s: r.s, k: r.k, f: r.f, d: r.d ?? null }));
  }

  // ---------- public: forCity, cached ----------
  const langGuess = () => langOf(typeof document !== "undefined" && document.documentElement?.lang);
  const usableEntry = (e) => (e && now() - e.t <= KEEP_MS ? e : undefined);

  function cached(place, opts = {}) {
    try {
      load();
      if (!hasLL(place)) return undefined;
      const e = usableEntry(mem.get(cityKey(place, opts.lang || langGuess())));
      return e ? view(e, freshE(e) ? "ok" : "stale") : undefined;
    } catch { return undefined; }
  }

  async function forCity(place, opts = {}) {
    try {
      load();
      if (!hasLL(place)) return view(undefined, "failed");
      if (opts.signal?.aborted) return view(undefined, "aborted");
      const lang = langOf(opts.lang || langGuess());
      const key = cityKey(place, lang), old = usableEntry(mem.get(key));
      if (freshE(old)) return view(old, "ok");
      if (!online()) return view(old, "offline");
      if (now() < pausedUntil) return view(old, "limited");
      let f = flights.get(key);
      if (!f) {
        const ctl = new AbortController();
        const c = { lat: Math.round(place.lat * 100) / 100, lng: Math.round(place.lng * 100) / 100, r: radiusOf(place), lang };
        f = { ctl, live: 0 };
        f.promise = fetchCity(c, ctl.signal).then((res) => {
          if (res.partial) return view({ t: now(), src: res.src, rows: res.rows }, "ok");   // no page views: shown, never cached
          put(key, res.src, res.rows);
          return view(mem.get(key), "ok");
        }).finally(() => flights.delete(key));
        flights.set(key, f);
      }
      f.live++;
      let onAbort;
      const gone = new Promise((resolve) => {
        onAbort = () => { f.live--; if (f.live <= 0) f.ctl.abort(); resolve("aborted"); };
        opts.signal?.addEventListener?.("abort", onAbort, { once: true });
      });
      try {
        const res = await Promise.race([f.promise, gone]);
        return res === "aborted" ? view(undefined, "aborted") : res;
      } catch (x) {
        if (x?.code === "aborted") return view(undefined, "aborted");
        if (x?.code === "limited") return view(old, "limited");
        return view(old, old ? "stale" : "failed");              // nothing is cached on a failure
      } finally { opts.signal?.removeEventListener?.("abort", onAbort); }
    } catch { return view(undefined, "failed"); }
  }

  // ---------- rank (pure) ----------
  const capFor = (days) => Math.max(4, Math.min(8, 2 + 2 * (finite(days) && days > 0 ? Math.floor(days) : 1)));
  const ADDRESS = /\d/, STREET = /\b(via|vicolo|viale|calle|street|st|rue|road|rd|avenue|av|strada|corso|lungotevere|vicus|largo)\b/i;
  const sameName = (it, stopName) => {
    const names = [it.name, it.title, ...(it.aliases || [])].filter(Boolean);
    return names.some((n) => score(n, stopName) >= 0.66 || score(stopName, n) >= 0.8);
  };
  const named = (it, title) => [it.title, it.name, ...(it.aliases || [])].some((n) => n && norm(n) === norm(title));
  const looselyNamed = (title, stopName) => score(title, stopName) >= 0.66 || score(stopName, title) >= 0.66;

  // Is this idea already one of the traveler's saved stops (same id, same name near it, address-style stop on the spot, or inside / containing)?
  function saved(it, stops) {
    for (const s of stops) {
      if (typeof s.wikidata === "string" && s.wikidata === it.qid) return true;
      const d = dist(it, s), name = typeof s.name === "string" ? s.name : "";
      if (!name) continue;
      if (d <= 150 && sameName(it, name)) return true;
      if (d <= 40 && !s.wikidata && ADDRESS.test(name) && STREET.test(name)) return true;
      for (const [box, parts, within] of CONTAINS) {
        if (d <= within && named(it, box) && parts.some((p) => looselyNamed(p, name))) return true;   // a saved "David" hides the Accademia
        if (d <= within && parts.some((p) => named(it, p)) && looselyNamed(box, name)) return true;   // a saved Vatican Museums hides its Sistine Chapel
      }
    }
    return false;
  }
  const tok = (it) => new Set([it.name, it.title, ...(it.aliases || [])].flatMap((n) => norm(n).split(" ")).filter((w) => w.length > 3));

  function rank(items, ctx) {
    ctx = ctx && typeof ctx === "object" ? ctx : {};
    const interests = new Set((Array.isArray(ctx.interests) ? ctx.interests : []).filter((k) => KEYS.has(k)));
    const stops = (Array.isArray(ctx.stops) ? ctx.stops : []).filter(hasLL);
    const hidden = new Set(Array.isArray(ctx.hidden) ? ctx.hidden : []);
    const pool = (Array.isArray(items) ? items : []).filter((it) => it && QID.test(it.qid) && hasLL(it) && Array.isArray(it.kinds) && !hidden.has(it.id) && !saved(it, stops));
    let list = [];
    for (const it of pool) {
      const fame = finite(it.fame) ? it.fame : fameOf(it);
      let best = null;
      for (const s of stops) { const d = dist(it, s); if (!best || d < best.metres) best = { stop: s, metres: d }; }
      const near = !!best && best.metres <= NEAR_M;
      if (finite(it.sitelinks) && it.sitelinks < MIN_SITELINKS) continue;
      if (fame < (near ? FLOOR_NEAR : FLOOR_CITY)) continue;
      const interest = it.kinds.find((k) => interests.has(k));
      const mustSee = fame >= MUST_SEE;
      const reason = near
        ? { code: "near", stopId: best.stop.id, stopName: String(best.stop.name ?? ""), metres: Math.max(50, Math.round(best.metres / 50) * 50) }
        : mustSee || !interest ? { code: "famous" } : { code: "interest", interest };
      if (interest && reason.code !== "interest") reason.interest = interest;   // the second small phrase on the card
      list.push({ ...it, fame, mustSee, score: fame + 0.1 * (interest ? 1 : 0) + 0.05 * (near ? 1 : 0), reason });
    }
    // Two entries for one place (within 60 m, a shared word, a shared kind): keep the better known. A part goes when its whole is also here.
    list.sort((a, b) => b.fame - a.fame);
    const kept = [];
    for (const it of list) {
      const t = tok(it);
      const twin = kept.some((k) => dist(it, k) <= 60 && [...tok(k)].some((w) => t.has(w)) && k.kinds.some((x) => it.kinds.includes(x)));
      const inside = CONTAINS.some(([box, parts, within]) => parts.some((p) => named(it, p)) && list.some((o) => o !== it && named(o, box) && dist(o, it) <= within));
      if (!twin && !inside) kept.push(it);
    }
    list = kept.sort((a, b) => (b.mustSee - a.mustSee) || (b.score - a.score) || ((b.sitelinks ?? 0) - (a.sitelinks ?? 0)) || (a.qid < b.qid ? -1 : 1));
    // Both sources visible in the first 3 (one "near", one "top"), without moving a lesser tier above a must-see.
    if (list.length > 3) {
      const first = list.slice(0, 3), wantNear = !first.some((x) => x.reason.code === "near");
      const i = list.findIndex((x, k) => k >= 3 && (x.reason.code === "near") === wantNear && x.mustSee === list[2].mustSee);
      if (i > 0 && (wantNear || first.every((x) => x.reason.code === "near"))) list.splice(2, 0, list.splice(i, 1)[0]);
    }
    return list;                                   // everything above the floors; the UI shows 3, then 3 more per tap (capFor is the usual cap)
  }

  function toStop(item, city) {
    if (!item || !QID.test(item.qid) || !hasLL(item)) return null;
    return { name: text(item.name, 120), lat: item.lat, lng: item.lng, city: text(city, 100), wikidata: item.qid, source: "wikidata" };
  }

  function reset(clearStorage) {
    mem.clear(); flights.clear(); clearTimeout(saveTimer);
    saveTimer = null; loaded = false; dirty = false; pausedUntil = 0; sparqlTail = Promise.resolve(); slots = 2; slotWaiters.length = 0;
    if (clearStorage) try { store()?.removeItem(KEY); } catch { /* ignore */ }
  }

  return { INTERESTS, BOOK_AHEAD, EXCLUDE, capFor, forCity, cached, rank, toStop, reset, flush, fame: fameOf, cityKey,
    _query: (place, lang) => buildQuery({ lat: Math.round(place.lat * 100) / 100, lng: Math.round(place.lng * 100) / 100, r: radiusOf(place), lang: langOf(lang) }),
    _url: (place, lang) => `${WDQS}?${new URLSearchParams({ query: Ideas._query(place, lang), format: "json" })}`, _candidates: candidatesFrom, KEY };
})();

if (typeof module !== "undefined" && module.exports) module.exports = Ideas;
