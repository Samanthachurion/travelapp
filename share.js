// Trip Itinerary: "Share trip" links (docs/decisions.md 2026-11-29 "Travel buddies get a link to a copy of the trip", built 2026-12-14).
// A link carries a copy of one trip in the address's hash: https://<site>/#share=<payload>. Browsers never send the hash to a
// server (not to Netlify, and sw.js never sees it), and opening the link makes the reader's OWN copy (Store.importTrip): a
// snapshot, not a live trip. Nothing here touches storage or the network.
//   Share.link(trip)     -> Promise<string>  the whole link
//   Share.read(payload)  -> Promise<{ ok: true, trip } | { ok: false, reason: "damaged" | "newer" | "browser" }>
//                           payload is the text after "#share=". trip is a plain record for Store.importTrip: its stops have
//                           the made-up ids "s0", "s1", ... and its budget's stop items use them ("stop:s3").
//   Share.pack(trip)     -> the object the link carries (version 1)       Share.check(obj) -> the trip, or null
//   Share.MAX_STOPS      500
// Payload: "z." + base64url(deflate-raw(JSON)), or "j." + base64url(JSON) where the browser has no CompressionStream.
// The link is untrusted: check() accepts only the shape pack() writes (types, lengths, ranges, counts) and drops unknown
// keys. Store.importTrip then cleans it again exactly like a trip read from storage.
//
// What a link carries is listed here, not what it leaves out (decisions.md 2026-12-09): the trip's name, dates, start and end
// city, city order, days (days per city, day trips), places to stay and budget; each stop's place and plan fields (STOP_KEYS).
// Not carried: ids and times (the copy gets new ones), interests and hidden ideas (one person's taste), the To do list,
// dismissed suggestions, sync fields. located is carried for Google stops on purpose: Google allows their coordinates for 30
// days, and the copy must refresh on the same clock as the original (hours.js isStale), not start a new one.

const Share = (() => {
  const VERSION = 1;
  const MAX_STOPS = 500;
  const MAX_PAYLOAD = 400000;          // characters after "#share=" (a 500-stop trip at every limit, compressed, is far below)
  const MAX_JSON = 1500000;            // characters once inflated: a crafted tiny link can't unpack into a huge one
  const MAX_BUDGET = 120000;           // characters of budget JSON (1,000 items, store.js's cap, fit) (store.js cleans it field by field afterwards)

  // ---- checks (strict: the right type, length and range, or the link is refused) ----
  const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const str = (max, min = 1) => (v) => typeof v === "string" && v.length >= min && v.length <= max;
  const isDate = (d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) &&
    new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8))).toISOString().slice(0, 10) === d;
  const isTime = (t) => typeof t === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
  const isLat = (v) => Number.isFinite(v) && v >= -90 && v <= 90;
  const isLng = (v) => Number.isFinite(v) && v >= -180 && v <= 180;
  const isCity = str(120);
  const isPlaceId = (v) => typeof v === "string" && /^[A-Za-z0-9_-]{1,300}$/.test(v);
  const isCountry = (v) => typeof v === "string" && /^[A-Z]{2}$/.test(v);
  const isMs = (v) => Number.isSafeInteger(v) && v >= 0 && v <= Date.now() + 86400000;

  // Each carried stop field and its check. name, city, lat and lng are required.
  const STOP_KEYS = {
    name: str(200, 0), city: str(120, 0), lat: isLat, lng: isLng,
    note: str(1000, 0), address: str(300, 0), formatted: str(300, 0), country: isCountry, area: str(120),
    placeId: isPlaceId, source: str(20), wikidata: (v) => typeof v === "string" && /^Q[1-9]\d{0,12}$/.test(v), located: isMs,
    day: isDate, time: isTime, keepDay: (v) => v === true, must: (v) => v === true,
    ticket: (v) => ["museum", "church", "monument", "park"].includes(v),
  };
  const STOP_NEEDS = ["name", "city", "lat", "lng"];
  const STAY_KEYS = { name: str(80), city: isCity, lat: isLat, lng: isLng, formatted: str(300, 0), placeId: isPlaceId,
    source: str(20), country: isCountry, located: isMs };
  const DAY_KEYS = { date: isDate, city: isCity, type: (v) => v === "dayTrip" || v === "overnight", host: isCity,
    eachWayMin: (v) => Number.isInteger(v) && v >= 0 && v <= 1440 };

  // Copies the listed keys that pass; null if a listed key is there but fails, or a needed one is missing. Unknown keys are dropped.
  function pick(src, keys, needs) {
    if (!isObj(src)) return null;
    const out = {};
    for (const [k, ok] of Object.entries(keys)) {
      if (!Object.hasOwn(src, k)) continue;
      if (!ok(src[k])) return null;
      out[k] = src[k];
    }
    return needs.every((k) => k in out) ? out : null;
  }
  const list = (v, max) => Array.isArray(v) && v.length <= max;

  function check(o) {
    if (!isObj(o) || o.v !== VERSION || !str(80, 0)(o.name)) return null;
    if (!list(o.stops, MAX_STOPS) || !o.stops.length) return null;
    const trip = { name: o.name };
    for (const k of ["startDate", "endDate"]) if (Object.hasOwn(o, k)) { if (!isDate(o[k])) return null; trip[k] = o[k]; }
    if (trip.startDate && trip.endDate && trip.startDate > trip.endDate) return null;
    for (const k of ["startCity", "endCity"]) if (Object.hasOwn(o, k)) { if (!isCity(o[k])) return null; trip[k] = o[k]; }
    if (Object.hasOwn(o, "cityOrder")) {
      if (!list(o.cityOrder, 60) || !o.cityOrder.every(isCity)) return null;
      trip.cityOrder = o.cityOrder.slice();
    }
    const many = (k, max, keys, needs) => {
      if (!Object.hasOwn(o, k)) return true;
      if (!list(o[k], max)) return false;
      const out = o[k].map((x) => pick(x, keys, needs));
      if (out.includes(null)) return false;
      trip[k] = out;
      return true;
    };
    if (!many("days", 400, DAY_KEYS, ["date", "city"]) || !many("stays", 100, STAY_KEYS, ["name", "city", "lat", "lng"])) return null;
    if (!many("stops", MAX_STOPS, STOP_KEYS, STOP_NEEDS)) return null;
    if (trip.stops.some((s) => s.time && !s.day)) return null;
    trip.stops = trip.stops.map((s, i) => ({ ...s, id: "s" + i }));
    if (Object.hasOwn(o, "budget")) {
      if (!isObj(o.budget) || JSON.stringify(o.budget).length > MAX_BUDGET) return null;
      trip.budget = o.budget;     // store.js cleanBudget checks every field; stop items use "stop:s<i>"
    }
    return trip;
  }

  // ---- what a link carries ----
  // Text is cut to the limits check() allows and an optional field that still fails is left out, so a link this code makes
  // always opens (a note of 3,000 characters is cut to 1,000; Store itself has no limit there).
  const MAX = { name: 200, city: 120, note: 1000, address: 300, formatted: 300, area: 120, host: 120, source: 20 };
  const round6 = (x) => Math.round(x * 1e6) / 1e6;     // about 10 cm; shorter link
  function fit(src, keys, needs, max = MAX) {
    const out = {};
    for (const [k, ok] of Object.entries(keys)) {
      let v = src?.[k];
      if (v === undefined || v === null || v === "" && !needs.includes(k)) continue;
      if (typeof v === "string" && max[k]) v = v.slice(0, max[k]);
      if (k === "lat" || k === "lng") v = Number.isFinite(v) ? round6(v) : v;
      if (ok(v)) out[k] = v;
    }
    return needs.every((k) => k in out) ? out : null;
  }
  function packStop(s) {
    const out = fit(s, STOP_KEYS, STOP_NEEDS);
    if (!out) return null;
    if (out.address === out.formatted) delete out.address;      // most stops: the same text twice; the copy reads formatted
    if (s.source === "google" && !out.located && isMs(s.added)) out.located = s.added;  // the clock hours.js counts from
    if (s.source !== "google") delete out.located;
    if (out.time && !out.day) delete out.time;
    return out;
  }
  function pack(trip) {
    const stops = (Array.isArray(trip.stops) ? trip.stops : []).slice().sort((a, b) => (a.added ?? 0) - (b.added ?? 0))
      .map((s) => [s, packStop(s)]).filter(([, p]) => p);
    const o = { v: VERSION, name: typeof trip.name === "string" ? trip.name.slice(0, 80) : "" };
    for (const k of ["startDate", "endDate"]) if (isDate(trip[k])) o[k] = trip[k];
    if (o.startDate && o.endDate && o.startDate > o.endDate) { delete o.startDate; delete o.endDate; }
    for (const k of ["startCity", "endCity"]) if (isCity(trip[k])) o[k] = trip[k];
    const order = Array.isArray(trip.cityOrder) ? trip.cityOrder.filter(isCity).slice(0, 60) : [];
    if (order.length) o.cityOrder = order;
    const many = (k, max, keys, needs) => {
      const l = (Array.isArray(trip[k]) ? trip[k] : []).map((x) => fit(x, keys, needs, { ...MAX, name: 80 })).filter(Boolean).slice(0, max);
      if (l.length) o[k] = l;
    };
    many("days", 400, DAY_KEYS, ["date", "city"]);
    many("stays", 100, STAY_KEYS, ["name", "city", "lat", "lng"]);
    if (isObj(trip.budget)) {
      const idx = new Map(stops.map(([s], i) => [s.id, i])), items = {};
      for (const [k, it] of Object.entries(isObj(trip.budget.items) ? trip.budget.items : {})) {
        if (!k.startsWith("stop:")) items[k] = it;
        else if (idx.has(k.slice(5))) items["stop:s" + idx.get(k.slice(5))] = it;   // a stop's item follows the stop's new id
      }
      const b = { ...trip.budget, items };
      if (JSON.stringify(b).length <= MAX_BUDGET) o.budget = b;
    }
    o.stops = stops.map(([, p]) => p);
    return o;
  }

  // ---- text <-> link ----
  function b64url(bytes) {
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function unb64url(text) {
    if (!/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) throw new Error("bad");
    const bin = atob(text.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((text.length + 3) % 4));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  }
  const canZip = () => { try { new CompressionStream("deflate-raw"); return true; } catch { return false; } };
  const canUnzip = () => { try { new DecompressionStream("deflate-raw"); return true; } catch { return false; } };

  async function deflate(bytes) {
    const out = new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw")));
    return new Uint8Array(await out.arrayBuffer());
  }
  // Inflates at most MAX_JSON bytes, then stops reading.
  async function inflate(bytes) {
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
    const parts = [];
    let n = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      n += value.length;
      if (n > MAX_JSON) { reader.cancel().catch(() => {}); throw new Error("too big"); }
      parts.push(value);
    }
    const all = new Uint8Array(n);
    let at = 0;
    for (const p of parts) { all.set(p, at); at += p.length; }
    return all;
  }

  async function encode(trip) {
    const o = pack(trip);
    if (!check(o)) throw new Error("unshareable");     // no stops, or more than MAX_STOPS: app.js says so before it gets here
    const bytes = new TextEncoder().encode(JSON.stringify(o));
    return canZip() ? "z." + b64url(await deflate(bytes)) : "j." + b64url(bytes);
  }

  // The site's own address (the folder the page is in), never the query: ?trip= is this device's id, not the reader's.
  const base = () => location.origin + location.pathname.replace(/[^/]*$/, "");
  async function link(trip) { return base() + "#share=" + await encode(trip); }

  async function read(payload) {
    const text = typeof payload === "string" ? payload : "";
    if (text.length < 3 || text.length > MAX_PAYLOAD) return { ok: false, reason: "damaged" };
    const kind = text.slice(0, 2);
    if (kind !== "z." && kind !== "j.") return { ok: false, reason: "damaged" };
    if (kind === "z." && !canUnzip()) return { ok: false, reason: "browser" };
    let obj;
    try {
      let bytes = unb64url(text.slice(2));
      if (kind === "z.") bytes = await inflate(bytes);
      else if (bytes.length > MAX_JSON) return { ok: false, reason: "damaged" };
      obj = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    } catch { return { ok: false, reason: "damaged" }; }
    if (isObj(obj) && Number.isInteger(obj.v) && obj.v > VERSION) return { ok: false, reason: "newer" };
    const trip = check(obj);
    return trip ? { ok: true, trip } : { ok: false, reason: "damaged" };
  }

  return { link, read, pack, check, encode, MAX_STOPS, VERSION };
})();

if (typeof module !== "undefined") module.exports = Share;
