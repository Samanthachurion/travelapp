// Trip Itinerary: opening hours, day links and coordinate refresh (Phase 1, design: docs/design/trips-and-days/).
// A plain script that defines one global, Hours (also works in Node for tests; the Google parts need a browser).
//
//   Hours.fetchFor(stops, { tripId, onProgress, signal, force }) -> Promise<{ hours: Map, failed: [id], skipped: [id], placeIds: Map, offline, reason? }>
//   Hours.fromOsm(text)                -> periods | null
//   Hours.dayLinks(stops, hotel, opts) -> [url, ...]
//   Hours.refreshStale(stops, { tripId, signal }) -> Promise<{ updated: [stop], failed: [id] }>
//   Hours.reset(tripId?)               -> forget this session's lookups and counts (tests; "start over")
//
// Rules this file keeps (docs/decisions.md 2026-12-05, Google's Places policies):
// - Google hours live in memory only (a Map). Nothing here touches localStorage or any other storage.
// - Hours are asked for only when the traveler taps "Plan my days" / "Check opening hours": the UI calls fetchFor.
// - At most 60 Google lookups per trip per page session (LIMIT), counted when the call is made.
// - Only a place ID is kept for good; coordinates from Google are looked up again at 25 days (Google's limit is 30) (refreshStale).
// - Hours shape: Map stopId -> { periods, weekdayDescriptions, fetched, source }, periods like Places (New):
//   [{ open: { day, hour, minute }, close?: { day, hour, minute } }], day 0 = Sunday, place local time.
//   A period with no close means open 24 hours. No entry = "Hours unknown".

const Hours = (() => {
  const LIMIT = 60;                          // Google lookups per trip per page session
  const STALE_MS = 25 * 24 * 60 * 60 * 1000; // Google allows 30 days; refresh at 25 so an open trip never passes 30
  const PARALLEL = 4;                        // lookups in flight at once
  const MAX_MATCH_KM = 0.5;                  // a text match farther than this from the saved point is not the same place
  // Google Maps URLs: up to 3 waypoints when the link opens in a mobile browser, 9 otherwise
  // (https://developers.google.com/maps/documentation/urls/get-started). The safe number is the default.
  const MAX_WAYPOINTS = { mobile: 3, other: 9 };

  const used = new Map();   // "tripId" or "tripId:refresh" -> lookups made this page session
  const cache = new Map();  // stopId -> hours entry, this page session only (memory, never saved)

  const usedFor = (key) => used.get(key) || 0;
  const online = () => typeof navigator === "undefined" || navigator.onLine !== false;
  const finite = (n) => typeof n === "number" && Number.isFinite(n);
  const validPoint = (s) => !!s && finite(s.lat) && finite(s.lng) && Math.abs(s.lat) <= 90 && Math.abs(s.lng) <= 180;
  // Place IDs come from saved data, which is untrusted: only a plain ID shape goes into a link or a request.
  const cleanId = (id) => (typeof id === "string" && /^[A-Za-z0-9_-]{10,300}$/.test(id) ? id : "");

  function km(a, b) {
    const R = 6371, rad = Math.PI / 180;
    const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  // ---------- OpenStreetMap opening_hours ----------
  // Handles: "Mo-Fr 09:00-17:00", "Mo,We,Fr ...", wrapped ranges ("Sa-Mo"), several ranges ("09:00-12:00,14:00-18:00"),
  // "off" / "closed", "24/7", later rules overriding earlier ones, and overnight ranges ("22:00-02:00").
  // Public/school holiday parts (PH, SH) are ignored: they change a few days a year and the app already says
  // holidays aren't included. Months, weeks, dates, sunrise/sunset, "+", comments, "||" and anything else give null.
  const DAYS = ["su", "mo", "tu", "we", "th", "fr", "sa"];
  const TIME = "\\d{1,2}:\\d{2}";
  const RANGE = `${TIME}\\s*-\\s*${TIME}`;
  const RULE = new RegExp(`^(.*?)\\s*(off|closed|${RANGE}(?:\\s*,\\s*${RANGE})*)$`, "i");

  const minutes = (hhmm) => {
    const [h, m] = hhmm.split(":").map(Number);
    if (!(h >= 0 && h <= 24 && m >= 0 && m <= 59) || (h === 24 && m !== 0)) return NaN;
    return h * 60 + m;
  };

  // "Mo-Fr,Su" -> [1,2,3,4,5,0]; "" -> all days; null if unsupported; [] if only holiday parts
  function parseDays(text) {
    if (!text) return [0, 1, 2, 3, 4, 5, 6];
    const out = new Set();
    let sawHoliday = false;
    for (const raw of text.split(",")) {
      const tok = raw.trim().toLowerCase();
      if (tok === "ph" || tok === "sh") { sawHoliday = true; continue; }
      const m = /^(mo|tu|we|th|fr|sa|su)(?:\s*-\s*(mo|tu|we|th|fr|sa|su))?$/.exec(tok);
      if (!m) return null;
      let d = DAYS.indexOf(m[1]);
      const end = DAYS.indexOf(m[2] || m[1]);
      out.add(d);
      while (d !== end) { d = (d + 1) % 7; out.add(d); }
    }
    return out.size || sawHoliday ? [...out] : null;
  }

  function fromOsm(text) {
    if (typeof text !== "string" || !text.trim() || text.length > 500) return null;
    const week = Array(7).fill(null); // per weekday: null = no rule yet, [] = closed, else [[startMin, endMin], ...]
    let any = false;
    for (const rule of text.split(";").map((r) => r.trim()).filter(Boolean)) {
      if (/^24\/7$/i.test(rule)) { week.fill([[0, 1440]]); any = true; continue; }
      const m = RULE.exec(rule);
      if (!m) return null;
      const days = parseDays(m[1].trim());
      if (!days) return null;
      if (!days.length) continue; // a holiday-only rule
      let ranges;
      if (/^(off|closed)$/i.test(m[2])) ranges = [];
      else {
        ranges = [];
        for (const r of m[2].split(",")) {
          const [a, b] = r.split("-").map((x) => minutes(x.trim()));
          if (Number.isNaN(a) || Number.isNaN(b) || a === b) return null;
          ranges.push([a, b > a ? b : b + 1440]); // an end before the start runs past midnight
        }
      }
      for (const d of days) week[d] = ranges;
      any = true;
    }
    if (!any) return null;
    if (week.every((r) => r && r.length === 1 && r[0][0] === 0 && r[0][1] === 1440)) {
      return [{ open: { day: 0, hour: 0, minute: 0 } }]; // open all day, every day
    }
    const point = (day, min) => ({ day: (day + Math.floor(min / 1440)) % 7, hour: Math.floor((min % 1440) / 60), minute: min % 60 });
    const periods = [];
    week.forEach((ranges, day) => (ranges || []).forEach(([a, b]) => periods.push({ open: point(day, a), close: point(day, b) })));
    return periods.length ? periods : null;
  }

  // ---------- Google opening hours (Places (New), Maps JavaScript library already loaded by the app) ----------
  const googleReady = () => typeof google !== "undefined" && !!google.maps?.importLibrary;

  // Keeps only the plain numbers we use, so nothing else from Google's object is held on to.
  function cleanPeriods(oh) {
    const pt = (p) => ({ day: p.day, hour: p.hour || 0, minute: p.minute || 0 });
    const ok = (p) => p && finite(p.day) && p.day >= 0 && p.day <= 6;
    return (oh?.periods || []).filter((p) => ok(p.open)).map((p) => (ok(p.close) ? { open: pt(p.open), close: pt(p.close) } : { open: pt(p.open) }));
  }

  function entryFromGoogle(oh) {
    const periods = cleanPeriods(oh);
    if (!periods.length) return null;
    return { periods, weekdayDescriptions: (oh.weekdayDescriptions || []).map(String), fetched: Date.now(), source: "google" };
  }

  const lang = () => (typeof document !== "undefined" && document.documentElement.lang) || "en";

  // One paid Place Details call: field mask is only regularOpeningHours (Enterprise SKU).
  async function detailsHours(Place, placeId) {
    const place = new Place({ id: placeId, requestedLanguage: lang() });
    await place.fetchFields({ fields: ["regularOpeningHours"] });
    return entryFromGoogle(place.regularOpeningHours);
  }

  // Old stops have no place ID: one Text Search (id + regularOpeningHours, Enterprise SKU) by name and address.
  // A match more than 500 m from the saved point is a different place, so it is ignored (hours stay unknown).
  async function textHours(Place, stop) {
    const query = [stop.name, stop.formatted || stop.address].filter(Boolean).join(", ");
    const { places } = await Place.searchByText({ textQuery: query, maxResultCount: 1, language: lang(), fields: ["id", "location", "regularOpeningHours"] });
    const p = places && places[0];
    if (!p || !p.location) return { placeId: "", entry: null };
    const here = { lat: p.location.lat(), lng: p.location.lng() };
    if (validPoint(stop) && km(stop, here) > MAX_MATCH_KM) return { placeId: "", entry: null };
    return { placeId: cleanId(p.id), entry: entryFromGoogle(p.regularOpeningHours) };
  }

  // Runs fn over items, a few at a time. Stops starting new ones when the signal aborts.
  async function pool(items, signal, fn) {
    let next = 0;
    const worker = async () => { while (next < items.length && !signal?.aborted) await fn(items[next++]); };
    await Promise.all(Array.from({ length: Math.min(PARALLEL, items.length) }, worker));
  }

  async function fetchFor(stops, { tripId = "trip", onProgress, signal, force = false } = {}) {
    const hours = new Map(), failed = [], skipped = [], placeIds = new Map();
    const result = { hours, failed, skipped, placeIds, offline: false, aborted: false };
    const todo = [];
    for (const s of Array.isArray(stops) ? stops : []) {
      if (!s || typeof s.id !== "string") continue;
      // Asked already this page session (even if Google had no hours): not paid for twice. A failure is not remembered.
      if (!force && cache.has(s.id)) { if (cache.get(s.id)) hours.set(s.id, cache.get(s.id)); continue; }
      // Free OpenStreetMap hours need no lookup at all.
      const osm = !cleanId(s.placeId) && s.osmHours ? fromOsm(s.osmHours) : null;
      if (osm) {
        const entry = { periods: osm, weekdayDescriptions: [String(s.osmHours)], fetched: Date.now(), source: "osm" };
        cache.set(s.id, entry); hours.set(s.id, entry);
      } else if (s.source !== "osm" && s.source !== "user") todo.push(s); // Google (or an old stop that may be on Google)
    }
    if (!todo.length) return result;
    if (!googleReady()) { result.reason = "nokey"; skipped.push(...todo.map((s) => s.id)); return result; }
    if (!online()) { result.offline = true; failed.push(...todo.map((s) => s.id)); return result; }

    const room = Math.max(0, LIMIT - usedFor(tripId));
    const run = todo.slice(0, room);
    skipped.push(...todo.slice(room).map((s) => s.id)); // over the 60 cap: left as "Hours unknown"
    if (skipped.length) result.reason = "cap";
    const total = run.length;
    let done = 0;
    const tick = () => { done++; try { onProgress && onProgress({ done, total }); } catch { /* the UI's problem */ } };
    if (total) { try { onProgress && onProgress({ done: 0, total }); } catch {} }

    let Place;
    try { ({ Place } = await google.maps.importLibrary("places")); }
    catch { failed.push(...run.map((s) => s.id)); return result; } // Places library not available for this key

    await pool(run, signal, async (s) => {
      if (usedFor(tripId) >= LIMIT) { skipped.push(s.id); result.reason = "cap"; return tick(); } // two runs at once can't pass the cap
      used.set(tripId, usedFor(tripId) + 1); // counted when the call is made, so retries can't pass the cap
      try {
        const id = cleanId(s.placeId);
        let entry;
        if (id) entry = await detailsHours(Place, id);
        else {
          const r = await textHours(Place, s);
          entry = r.entry;
          if (r.placeId) placeIds.set(s.id, r.placeId); // the UI may save it with the stop (place IDs may be stored)
        }
        cache.set(s.id, entry); // null = Google has no hours for this place
        if (entry) hours.set(s.id, entry);
      } catch {
        failed.push(s.id);
        if (!online()) result.offline = true;
      }
      tick();
    });
    if (signal?.aborted) {
      result.aborted = true;
      const seen = new Set([...hours.keys(), ...failed]);
      skipped.push(...run.filter((s) => !seen.has(s.id) && !skipped.includes(s.id)).map((s) => s.id));
    }
    return result;
  }

  // ---------- Coordinates older than 30 days ----------
  const isStale = (s, now) => s && s.source === "google" && !!cleanId(s.placeId) && now - (finite(s.located) ? s.located : finite(s.added) ? s.added : 0) > STALE_MS;

  // Looks the location, address and its parts up again from the place ID (the same fields the first lookup asked for). Never deletes anything: a stop that
  // can't be refreshed stays as it is. Returns copies; the caller saves them (Store.saveStops).
  async function refreshStale(stops, { tripId = "trip", signal } = {}) {
    const updated = [], failed = [];
    const now = Date.now();
    const key = tripId + ":refresh";
    const stale = (Array.isArray(stops) ? stops : []).filter((s) => isStale(s, now)).slice(0, Math.max(0, LIMIT - usedFor(key)));
    if (!stale.length || !googleReady() || !online()) return { updated, failed };
    let Place;
    try { ({ Place } = await google.maps.importLibrary("places")); } catch { return { updated, failed }; }
    await pool(stale, signal, async (s) => {
      used.set(key, usedFor(key) + 1);
      try {
        const place = new Place({ id: cleanId(s.placeId) });
        await place.fetchFields({ fields: ["location", "formattedAddress", "addressComponents"] }); // same fields as the first lookup
        const lat = place.location?.lat(), lng = place.location?.lng();
        if (!validPoint({ lat, lng })) throw new Error("no location");
        const comps = Array.isArray(place.addressComponents) ? place.addressComponents : [];
        const part = (t) => comps.find((c) => c.types?.includes(t))?.longText;
        const country = comps.find((c) => c.types?.includes("country"))?.shortText;
        const area = part("neighborhood") || part("sublocality_level_1") || part("sublocality");
        // city is never rewritten: it decides the grouping and the planned days
        const fresh = { lat, lng, located: Date.now() };
        if (typeof place.formattedAddress === "string" && place.formattedAddress) fresh.formatted = place.formattedAddress;
        if (typeof country === "string" && /^[A-Za-z]{2}$/.test(country)) fresh.country = country.toUpperCase();
        if (typeof area === "string" && area) fresh.area = area;
        updated.push({ ...s, ...fresh, fresh });
      } catch { failed.push(s.id); }
    });
    return { updated, failed };
  }

  // ---------- Open this day in Google Maps ----------
  // Free (no key, no billing). Walking route: hotel, stops in order, hotel again if there is a hotel.
  // Place IDs are used for a link only when every point in it has one (the lists must line up).
  function dayLinks(stops, hotel, { maxWaypoints = MAX_WAYPOINTS.mobile } = {}) {
    const list = (Array.isArray(stops) ? stops : []).filter(validPoint);
    if (!list.length) return [];
    const ll = (p) => `${+p.lat.toFixed(6)},${+p.lng.toFixed(6)}`;
    if (list.length === 1 && !validPoint(hotel)) { // one stop and no hotel: a place link
      const id = cleanId(list[0].placeId);
      return [`https://www.google.com/maps/search/?api=1&query=${ll(list[0])}` + (id ? `&query_place_id=${id}` : "")];
    }
    const pts = validPoint(hotel) ? [hotel, ...list, hotel] : list;
    const per = Math.max(1, Math.floor(maxWaypoints)) + 1; // legs per link
    const links = [];
    for (let i = 0; i < pts.length - 1; ) {
      const j = Math.min(i + per, pts.length - 1);
      links.push(routeLink(pts.slice(i, j + 1), ll));
      i = j; // the next link starts where this one stopped, so the walk is continuous
    }
    return links;
  }

  function routeLink(pts, ll) {
    const first = pts[0], last = pts[pts.length - 1], mid = pts.slice(1, -1);
    let url = `https://www.google.com/maps/dir/?api=1&travelmode=walking&origin=${ll(first)}&destination=${ll(last)}`;
    if (mid.length) url += `&waypoints=${encodeURIComponent(mid.map(ll).join("|"))}`;
    if (pts.every((p) => cleanId(p.placeId))) {
      url += `&origin_place_id=${cleanId(first.placeId)}&destination_place_id=${cleanId(last.placeId)}`;
      if (mid.length) url += `&waypoint_place_ids=${encodeURIComponent(mid.map((p) => cleanId(p.placeId)).join("|"))}`;
    }
    return url;
  }

  function reset(tripId) {
    if (tripId === undefined) { used.clear(); cache.clear(); return; }
    used.delete(tripId); used.delete(tripId + ":refresh");
  }

  return { fetchFor, fromOsm, dayLinks, refreshStale, reset, LIMIT, STALE_MS, MAX_WAYPOINTS };
})();

if (typeof module !== "undefined") module.exports = Hours;
