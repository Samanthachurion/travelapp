// Trip Itinerary: everything the app saves in this browser (localStorage).
// app.js never touches localStorage directly; it calls Store.
// The keys still start with "italy-itinerary-" from when the app covered Italy only. Never rename them:
// renaming would hide every trip people already saved.
//
// "My trips" (design: docs/design/trips-and-days/data-model.md). One key per trip, "italy-itinerary-trip:<id>",
// and no index key: the list of trips is every key with that prefix. Every function here never throws.
//   Store.migrate({ nameFor })     -> { ok:true, ran, made:[ids] } | { ok:false, reason }
//   Store.listTrips()              -> [{ id, name, created, updated, stops, startDate, endDate }], newest first
//   Store.loadTrip(id)             -> checked trip + readOnly, or null
//   Store.createTrip(name)         -> { ok, reason?, trip }   (trip is returned even when it couldn't be saved)
//   Store.saveStops(trip, stops, patch?) -> { ok } | { ok:false, reason }   (patch as updateTrip, in the same write:
//                                     one city name per city renames stops, days and stays together)
//   Store.updateTrip(trip, patch)  -> { ok } | { ok:false, reason }   (only name, startDate, endDate, days, stays, dismissed,
//                                     startCity, endCity, cityOrder, budget, interests, hiddenIdeas, todos, todoHidden; each checked: a bad value
//                                     is ignored, null clears it)
// Stops may carry the Phase 1 fields day, time, keepDay, must, placeId, source, located, country, area, osmHours
// (phase1-contract.md), cityWas (decisions.md 2026-12-07), ticket (budget.js) and wikidata (Ideas). Trips may carry startCity,
// endCity, cityOrder, budget (cleanBudget below), interests and hiddenIdeas (Ideas, docs/design/ideas/), todos and todoHidden (To do, todo.js).
// Each is checked on load and save; a bad value drops that field, never the stop.
//   Store.importTrip(record)       -> { ok, reason?, id }   a shared trip (share.js) saved as a NEW trip: new trip and stop ids
//   Store.deleteTrip(id)           -> boolean
//   Store.restoreTrip(trip)        -> { ok } | { ok:false, reason }
//   Store.loadTripsNotice() / Store.saveTripsNotice(seen), Store.onTripsChanged(fn), Store.newId()
// Sync with the account (sync.js; decisions.md 2026-12-10). Nothing here talks to the network.
//   Store.onLocalTripChange(fn)    fn({ id, deleted }) after this tab's own trip writes and deletes (not for sync's)
//   Store.syncStates()             -> [{ id, updated, deleted, readOnly?, unreadable? }]: every trip, and every deletion mark
//   Store.tripState(id)            -> one entry as above, or null. updated here is the sync time: the later of the trip's
//                                     updated and restored (Undo sets restored, so the list order stays as it was)
//   Store.syncStamp(record)        -> that sync time for a record from the account, or null if it isn't a valid trip
//   Store.exportTrip(id)           -> the checked record to upload, or null (missing, unreadable or made by newer code)
//   Store.applyRemote(record)      -> { ok } | { ok:false, reason }   (checked as on load, then written; onTripsChanged fires)
//   Store.removeRemote(id, at)     -> boolean   (deleted on another device; onTripsChanged fires)
//   Store.reIdTrip(id)             -> the new id, or null   (keeps both when two devices made different trips with one id)
//   Store.clearDeletedMarks(), Store.loadSyncOwner() / Store.saveSyncOwner(userId) (set when the first sync starts),
//   Store.loadSyncDone() / Store.saveSyncDone(userId) (set when that first sync finished)
// deleteTrip leaves a deletion mark (id -> time) so a signed-in device can tell the others; any later write of the id clears it.
// reason: "full" (storage full), "unavailable" (blocked or private mode), "newer" (trip made by newer code,
// read-only), "unreadable" (migrate only: the old list can't be parsed), "bad" (a trip without a valid id).
// A trip write that finds storage full first drops the photo and idea caches (CACHE_KEYS) and tries once more.

const Store = (() => {
  const KEYS = Object.freeze({
    // Layout 1 (before "My trips"): one list. Read only by migrate(); never written or deleted,
    // so a rollback still finds it.
    stops: "italy-itinerary-stops",          // array of { id, name, note, address, formatted, city, lat, lng, added }
    googleKey: "italy-itinerary-gmaps-key",  // the Google Maps key typed into the app
    // Left behind by a reverted "My trips" feature and may still exist in some browsers.
    // Read once by migrate(); never written or deleted here.
    oldTrips: "italy-itinerary-trips",
    // Layout 2: one key per trip. The colon keeps "italy-itinerary-trips" and "-trips-notice" out of the list.
    tripPrefix: "italy-itinerary-trip:",     // + id -> one trip record { v, id, name, created, updated, stops, ... }
    layout: "italy-itinerary-layout",        // "2" once the migration finished
    tripsNotice: "italy-itinerary-trips-notice", // "1" once "Got it" was tapped on the "We saved your stops as..." notice
    // Agent Console voice (voice.js). Only choices are saved, never any text.
    voiceOn: "italy-itinerary-voice-on",     // "1" when read-aloud is on; off by default
    voiceName: "italy-itinerary-voice-name", // name of the chosen speech voice ("" = browser default)
    micOk: "italy-itinerary-mic-ok",         // "1" once the dictation privacy sheet was accepted
    mapFolded: "italy-itinerary-map-folded", // "1" when she folded the phone map strip away (per device, not per trip)
    ownerDevice: "italy-itinerary-owner-device", // "1" once the owner signed in on this device: the header Sign in shows here (auth.js)
    lang: "italy-itinerary-lang",            // "en" or "es": the language she chose (per device, never synced)
    tips: "italy-itinerary-tips",            // JSON list of the first-use tips she tapped "Got it" on, e.g. ["trips","city"] (per device, never synced)
    // Sync (sync.js). Not under tripPrefix, so neither shows up as a trip.
    deletedTrips: "italy-itinerary-trips-deleted", // { tripId: ms } trips deleted on this device, newest 1,000
    syncOwner: "italy-itinerary-sync-owner",       // the account this device's trips belong to, set as its first sync starts
    syncDone: "italy-itinerary-sync-done",         // that account's id once its first sync finished
  });

  const VERSION = 1;                 // trip format version this code understands (data-model.md 4.3)
  const ID = /^[a-z0-9-]{1,40}$/;    // trip ids; also the key suffix and the ?trip= value
  const PATCHABLE = ["name", "startDate", "endDate", "days", "stays", "dismissed", "startCity", "endCity", "cityOrder", "budget",
    "interests", "hiddenIdeas", "todos", "todoHidden"];

  // ---- small helpers ----

  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const tripKey = (id) => KEYS.tripPrefix + id;
  const why = (e) => (e && (e.name === "QuotaExceededError" || e.name === "NS_ERROR_DOM_QUOTA_REACHED" || e.code === 22)
    ? "full" : "unavailable");
  const name80 = (s) => (typeof s === "string" ? s.slice(0, 80) : "");

  // null = missing key, undefined = unreadable JSON or blocked storage.
  function read(key) {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return undefined; }
  }

  // Caches other files keep in this origin, owned there: they can be fetched again, a trip can't.
  const CACHE_KEYS = Object.freeze([
    "itinerary-photos-v1",   // photos.js (Photos.KEY)
    "itinerary-ideas-v1",    // ideas.js (Ideas.KEY)
  ]);

  // A trip write that finds storage full drops the caches and tries once more (decisions.md 2026-12-09).
  // Their owners keep a copy in memory and write a smaller one later, shrinking themselves if room is short.
  function write(key, value) {
    const text = JSON.stringify(value);
    try { localStorage.setItem(key, text); return { ok: true }; }
    catch (e) {
      const reason = why(e);
      if (reason !== "full" || !key.startsWith(KEYS.tripPrefix)) return { ok: false, reason };
      try {
        for (const k of CACHE_KEYS) localStorage.removeItem(k);
        localStorage.setItem(key, text);
        return { ok: true };
      } catch (e2) { return { ok: false, reason: why(e2) }; }
    }
  }

  // ---- checking what is read (it is untrusted) ----

  const isStop = (s) => !!s && typeof s === "object" && typeof s.name === "string" && typeof s.city === "string" &&
    Number.isFinite(s.lat) && Number.isFinite(s.lng) && Math.abs(s.lat) <= 90 && Math.abs(s.lng) <= 180;

  // Phase 1 fields (phase1-contract.md). A real calendar date "YYYY-MM-DD" ("2027-02-30" is not) and "HH:MM".
  const isDate = (d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) &&
    new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8))).toISOString().slice(0, 10) === d;
  const isTime = (t) => typeof t === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
  const str = (max) => (v) => typeof v === "string" && v.length > 0 && v.length <= max;
  // A Wikidata item id, "Q" and a number with no leading zero (Ideas; docs/design/ideas/data.md 6.3).
  const isQid = (v) => typeof v === "string" && /^Q[1-9]\d{0,12}$/.test(v);
  // Optional stop fields: a value of the wrong shape is dropped, never the whole stop. (time needs day.)
  // source: where the place was found, "google", "osm", "user" or "wikidata" (an idea added as a stop). Any short string is kept,
  // so a value from newer code survives an older tab; hours.js treats an unknown source like "google".
  // wikidata: the stop's Wikidata item ("Q10285"), set when an idea is added, so Ideas can tell it is already saved.
  const STOP_FIELDS = { day: isDate, keepDay: (v) => v === true, placeId: str(1000), source: str(20), wikidata: isQid,
    located: Number.isFinite, must: (v) => v === true, country: (v) => typeof v === "string" && /^[A-Z]{2}$/.test(v), area: str(120), osmHours: str(255),
    cityWas: str(120),     // cityWas: the stop's city before one-city-one-name renamed it (Planner.unifyCities); never shown
    ticket: (v) => ["museum", "church", "monument", "park"].includes(v) };  // ticket: the Budget's ticket type (budget.js)

  function cleanFields(s) {
    const out = { ...s };
    for (const [k, ok] of Object.entries(STOP_FIELDS)) if (k in out && !ok(out[k])) delete out[k];
    if ("time" in out && !(isTime(out.time) && isDate(out.day))) delete out.time;
    return out;
  }

  // Bad stops are dropped in memory only. Unknown fields are kept, so data from newer code survives a save.
  const cleanStops = (list) => (Array.isArray(list) ? list.filter(isStop) : []).map((s, i) => ({
    ...cleanFields(s), id: typeof s.id === "string" && s.id ? s.id : "s" + i, added: Number.isFinite(s.added) ? s.added : i }));

  // Trip days: [{ date, city, type?, host?, eachWayMin? }] (type "dayTrip" with host and eachWayMin, or "overnight";
  // a bad type drops the three, a bad host or eachWayMin drops only itself).
  // stays (hotels): [{ city, name, formatted, lat, lng, placeId?, source, located }].
  const cleanDay = (d) => {
    const out = { ...d };
    if ("type" in out && !["dayTrip", "overnight"].includes(out.type)) { delete out.type; delete out.host; delete out.eachWayMin; }
    if ("host" in out && !str(120)(out.host)) delete out.host;
    if ("eachWayMin" in out && !(Number.isInteger(out.eachWayMin) && out.eachWayMin >= 0 && out.eachWayMin <= 1440)) delete out.eachWayMin;
    return out;
  };
  const cleanDays = (list) => (Array.isArray(list) ? list : [])
    .filter((d) => d && typeof d === "object" && isDate(d.date) && typeof d.city === "string")
    .map(cleanDay);
  // Suggestions hidden with "Not now", "keep:<a>-<b>" pairs and "transit:<a>-<b>" legs (planner.js): short strings,
  // the newest 200 kept. Only ever compared, never shown.
  const cleanDismissed = (list) => (Array.isArray(list) ? list : []).filter(str(300)).slice(-200);
  const cleanStays = (list) => (Array.isArray(list) ? list : [])
    .filter((x) => isStop({ ...x, name: typeof x?.name === "string" ? x.name : "" }))
    .map((x) => cleanFields({ ...x, name: name80(x.name), formatted: typeof x.formatted === "string" ? x.formatted : "" }));

  // startCity, endCity: where the trip starts and ends, a city name (planner.js matches it to a group by the
  // same-city rule; a name that matches no group is ignored there, not here).
  const isCityName = str(120);
  // cityOrder: the traveler's own order of the planner's rows, row names (planner.js). Bad names left out, each name
  // once, at most 60; an empty list is no list (the automatic order).
  const cleanCityOrder = (list) => [...new Set((Array.isArray(list) ? list : []).filter(isCityName))].slice(0, 60);

  // interests (Ideas, docs/design/ideas/travel.md section 1): absent = never asked (the app asks once), [] = skipped,
  // else known keys, each once, in the order given. Unknown keys (from newer code too) are left out.
  const INTERESTS = Object.freeze(["history", "art", "churches", "castles", "squares", "parks", "nature", "stage", "towers", "quarters", "kids"]);
  const cleanInterests = (list) => [...new Set((Array.isArray(list) ? list : []).filter((k) => INTERESTS.includes(k)))];
  // hiddenIdeas: ideas hidden with "Not for me", ids "wd:Q123". Newest last; each once (its newest place), the newest 500 kept.
  // Only the last part of a huge list is read, so a crafted one costs little.
  const IDEA_ID = /^wd:Q[1-9]\d{0,12}$/, HIDDEN_MAX = 500;
  function cleanHiddenIdeas(list) {
    const src = Array.isArray(list) ? list : [], seen = new Set(), out = [];
    for (let i = src.length - 1; i >= 0 && out.length < HIDDEN_MAX; i--) {
      const x = src[i];
      if (typeof x === "string" && IDEA_ID.test(x) && !seen.has(x)) { seen.add(x); out.push(x); }
    }
    return out.reverse();
  }

  // todos (the To do tab, todo.js; decisions.md 2026-12-10 "To do list"): [{ id, text, group, done, created, from? }], oldest first.
  // text: 1-200 characters, control characters made spaces; group one of TODO_GROUPS; done true or false; created ms; from: the
  // suggestion it came from ("gen:insurance", "book:colosseum"). Bad items and repeated ids left out, unknown fields dropped, the
  // first 200 kept: at most about 150 KB even in three-byte characters, so a trip stays inside the account's 512 KB next to the
  // other lists at their caps (12-todo-store.mjs measures it). Only the first part of a huge list is read.
  const TODO_GROUPS = Object.freeze(["book", "month", "week", "packing", "mine"]);
  const TODO_MAX = 200, TODO_TEXT = 200, TODO_ID = /^[a-z0-9]{1,24}$/, TODO_FROM = /^(?:gen|book):[a-z0-9-]{1,30}$/;
  const todoText = (v) => (typeof v === "string" ? v.slice(0, TODO_TEXT * 4).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, " ").trim().slice(0, TODO_TEXT).replace(/[\uD800-\uDBFF]$/, "").trim() : "");
  function cleanTodos(list) {
    const src = Array.isArray(list) ? list : [], seen = new Set(), out = [];
    for (let i = 0; i < src.length && out.length < TODO_MAX && i < TODO_MAX * 10; i++) {
      const x = src[i];
      if (!x || typeof x !== "object" || Array.isArray(x) || typeof x.id !== "string" || !TODO_ID.test(x.id) || seen.has(x.id)) continue;
      const text = todoText(x.text);
      if (!text) continue;
      seen.add(x.id);
      const item = { id: x.id, text, group: TODO_GROUPS.includes(x.group) ? x.group : "mine", done: x.done === true,
        created: Number.isSafeInteger(x.created) && x.created >= 0 ? x.created : 0 };
      if (typeof x.from === "string" && TODO_FROM.test(x.from)) item.from = x.from;
      out.push(item);
    }
    return out;
  }
  // todoHidden: suggestions she removed, so they never come back (like hiddenIdeas). Ids as todo.from; each once, the newest 100.
  const cleanTodoHidden = (list) => [...new Set((Array.isArray(list) ? list : []).slice(-1000).filter((x) => typeof x === "string" && TODO_FROM.test(x)))].slice(-100);

  // budget (docs/design/budget/ux.md section 11, budget.js): { travelers 1-20, rooms 1..travelers, style, homeCurrency,
  // localCurrency (code or null), rates { CODE: unitsPerUSD }, rateDate, rateManual { CODE: true }, items { key: item } }.
  // Each bad entry is fixed or left out by itself, never the whole budget: travelers 2, rooms ceil(travelers / 2),
  // style "mid", home "USD" when theirs is bad. Items: key as budget.js (at most 160 characters), amount 0 to 1e9 and a
  // currency code; qty 0-60 only on stay, food and local; label (cut to 40) only on other; at most 30 other and 1,000
  // items. Up to 8 unknown fields of booleans or finite numbers are kept (paid: true in v2). Rates: 1e-4 to 1e7 per USD. Lookups are own keys only, and every
  // key is a code or has a prefix, so "__proto__" and friends never match.
  const CODE = /^[A-Z]{3}$/;
  const BUDGET_KEY = /^(?:(?:stay|food|local):.{1,120}|stop:.{1,100}|leg:.+>.+|other:[1-9]\d{0,5})$/s;
  const plain = (v) => v === true || v === false || Number.isFinite(v);   // no strings: keeps a crafted budget small
  function extras(src, out, known) {
    let n = 0;
    for (const [k, v] of Object.entries(src)) {   // never "constructor", "toString", "valueOf", ... (Object.prototype names)
      if (!known.includes(k) && /^[a-zA-Z]{1,20}$/.test(k) && !(k in Object.prototype) && plain(v) && n++ < 8) out[k] = v;
    }
    return out;
  }
  function cleanItem(k, it) {
    if (!it || typeof it !== "object" || Array.isArray(it) || !Number.isFinite(it.amount) || it.amount < 0 || it.amount > 1e9 ||
      !CODE.test(it.currency)) return null;
    const out = extras(it, { amount: it.amount, currency: it.currency }, ["amount", "currency", "qty", "label"]);
    if (/^(stay|food|local):/.test(k) && Number.isInteger(it.qty) && it.qty >= 0 && it.qty <= 60) out.qty = it.qty;
    if (k.startsWith("other:") && typeof it.label === "string" && it.label.trim()) out.label = it.label.trim().slice(0, 40);
    return out;
  }
  const codeMap = (o, ok) => Object.fromEntries((o && typeof o === "object" && !Array.isArray(o) ? Object.entries(o) : [])
    .filter(([k, v]) => CODE.test(k) && k !== "USD" && ok(v)).slice(0, 200));
  function cleanBudget(b) {
    if (!b || typeof b !== "object" || Array.isArray(b)) return null;
    const travelers = Number.isInteger(b.travelers) && b.travelers >= 1 && b.travelers <= 20 ? b.travelers : 2;
    const out = extras(b, { travelers,
      rooms: Number.isInteger(b.rooms) && b.rooms >= 1 && b.rooms <= travelers ? b.rooms : Math.ceil(travelers / 2),
      style: ["budget", "mid", "comfort"].includes(b.style) ? b.style : "mid",
      homeCurrency: CODE.test(b.homeCurrency) ? b.homeCurrency : "USD",
      localCurrency: CODE.test(b.localCurrency) ? b.localCurrency : null,
      rates: codeMap(b.rates, (v) => Number.isFinite(v) && v >= 1e-4 && v <= 1e7),   // units per USD, as budget.js okRate
      rateManual: codeMap(b.rateManual, (v) => v === true) },
    ["travelers", "rooms", "style", "homeCurrency", "localCurrency", "rates", "rateDate", "rateManual", "items"]);
    if (isDate(b.rateDate)) out.rateDate = b.rateDate;
    const items = {};
    let count = 0, others = 0;
    for (const [k, it] of b.items && typeof b.items === "object" && !Array.isArray(b.items) ? Object.entries(b.items) : []) {
      if (count >= 1000 || k.length > 160 || !BUDGET_KEY.test(k)) continue;
      if (k.startsWith("other:") && others >= 30) continue;
      const item = cleanItem(k, it);
      if (!item) continue;
      items[k] = item; count++;
      if (k.startsWith("other:")) others++;
    }
    out.items = items;
    return out;
  }

  // On read, a bad date or list is left out of the trip in memory (the stored text changes at the next save).
  function cleanTripFields(t) {
    const out = { ...t };
    for (const k of ["startDate", "endDate"]) if (k in out && !isDate(out[k])) delete out[k];
    for (const k of ["startCity", "endCity"]) if (k in out && !isCityName(out[k])) delete out[k];
    if ("cityOrder" in out) { out.cityOrder = cleanCityOrder(out.cityOrder); if (!out.cityOrder.length) delete out.cityOrder; }
    for (const [k, clean] of [["days", cleanDays], ["stays", cleanStays], ["dismissed", cleanDismissed]]) if (k in out) out[k] = clean(out[k]);
    if ("budget" in out) { out.budget = cleanBudget(out.budget); if (!out.budget) delete out.budget; }
    if ("interests" in out) { if (Array.isArray(out.interests)) out.interests = cleanInterests(out.interests); else delete out.interests; }
    if ("hiddenIdeas" in out) { out.hiddenIdeas = cleanHiddenIdeas(out.hiddenIdeas); if (!out.hiddenIdeas.length) delete out.hiddenIdeas; }
    for (const [k, clean] of [["todos", cleanTodos], ["todoHidden", cleanTodoHidden]]) if (k in out) { out[k] = clean(out[k]); if (!out[k].length) delete out[k]; }
    // restored: when Undo brought the trip back (ms). Only sync reads it (decisions.md 2026-12-10).
    if ("restored" in out && !(Number.isSafeInteger(out.restored) && out.restored >= 0)) delete out.restored;
    return out;
  }

  function cleanTrip(t, id) {
    if (!t || typeof t !== "object" || Array.isArray(t) || t.id !== id) return null;
    return { ...cleanTripFields(t), name: name80(t.name),
      created: Number.isFinite(t.created) ? t.created : 0, updated: Number.isFinite(t.updated) ? t.updated : 0,
      stops: cleanStops(t.stops), readOnly: Number.isFinite(t.v) && t.v > VERSION };
  }

  const validTrip = (trip) => !!trip && typeof trip === "object" && ID.test(String(trip.id));

  // ---- who hears about changes ----
  const localFns = [], changedFns = [];
  const tell = (fns, e) => fns.forEach((fn) => { try { fn(e); } catch { /* a listener's error never breaks a save */ } });
  const local = (r, id, deleted = false) => { if (r.ok) { unmark(id); tell(localFns, { id, deleted }); } return r; };

  // ---- deletion marks: { id: ms }, the newest 1,000 ----
  const MARKS_MAX = 1000;
  function loadMarks() {
    const m = read(KEYS.deletedTrips), out = {};
    if (m && typeof m === "object" && !Array.isArray(m)) {
      for (const [id, at] of Object.entries(m)) if (ID.test(id) && Number.isSafeInteger(at) && at >= 0) out[id] = at;
    }
    return out;
  }
  function saveMarks(m) {
    const list = Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, MARKS_MAX);
    try { localStorage.setItem(KEYS.deletedTrips, JSON.stringify(Object.fromEntries(list))); } catch { /* the merge copes without it */ }
  }
  function mark(id, at) { const m = loadMarks(); m[id] = at; saveMarks(m); }
  function unmark(id) { const m = loadMarks(); if (id in m) { delete m[id]; saveMarks(m); } }

  // ---- trips ----

  function loadTrip(id) {
    return typeof id === "string" && ID.test(id) ? cleanTrip(read(tripKey(id)), id) : null;
  }

  function listTrips() {
    const out = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || !k.startsWith(KEYS.tripPrefix)) continue;
        const t = loadTrip(k.slice(KEYS.tripPrefix.length));
        if (t) out.push(t);      // unreadable records are left out, never deleted
      }
    } catch { /* blocked storage: show what we have (nothing) */ }
    return out.sort((a, b) => b.updated - a.updated)
      .map(({ id, name, created, updated, stops, startDate, endDate }) => ({ id, name, created, updated, stops, startDate, endDate }));
  }

  function createTrip(name) {
    const now = Date.now();
    const trip = { v: VERSION, id: newId(), name: name80(String(name ?? "")), created: now, updated: now, stops: [] };
    return { ...local(write(tripKey(trip.id), trip), trip.id), trip };
  }

  // Reads the stored record fresh, changes only the fields in patch, sets updated, writes.
  // So a stop save in one tab keeps a rename made in another. If the key is gone (deleted in
  // another tab a moment ago), the trip in hand is written again so the edit isn't lost.
  function putTrip(trip, patch) {
    if (!validTrip(trip)) return { ok: false, reason: "bad" };
    if (trip.readOnly) return { ok: false, reason: "newer" };
    const fresh = read(tripKey(trip.id));
    const ok = fresh && typeof fresh === "object" && !Array.isArray(fresh) && fresh.id === trip.id;
    if (ok && Number.isFinite(fresh.v) && fresh.v > VERSION) return { ok: false, reason: "newer" };
    const base = ok ? fresh : { ...trip };
    delete base.readOnly;
    return local(write(tripKey(trip.id), { ...base, ...patch, v: VERSION, updated: Date.now() }), trip.id);
  }

  // saveStops(trip, stops, patch?) saves a trip's stops, and the trip fields in patch (as updateTrip) in the same write.
  // The optional fields are checked on the way in too, so a bad day or time never reaches storage.
  function saveStops(trip, stops, patch) {
    return putTrip(trip, { ...cleanPatch(patch),
      stops: (Array.isArray(stops) ? stops : []).map((s) => (s && typeof s === "object" ? cleanFields(s) : s)) });
  }

  // budget: an object (cleaned as cleanBudget, bad entries fixed or left out), or null to clear; anything else is ignored.
  // name is cut to 80. Dates: a valid "YYYY-MM-DD", or null / "" to clear; anything else is ignored.
  // days, stays and dismissed: a list (bad entries left out), or null to clear; anything else is ignored.
  // startCity, endCity: a name up to 120 characters, or null / "" to clear; anything else is ignored.
  // cityOrder: a list of names (bad ones left out, each once, at most 60), or null (or a list with none left) to clear.
  // interests: a list of keys (unknown ones and repeats left out; [] is saved and means "skipped"), or null to clear
  // ("never asked", the question shows again); anything else is ignored.
  // hiddenIdeas: the whole list, newest last (bad ids and repeats left out, the newest 500 kept), or null (or a list with
  // none left) to clear; anything else is ignored. Hide: [...(trip.hiddenIdeas || []), id]; bring back: filter it out.
  // todos, todoHidden: the whole list (cleaned as on load; todos keeps the first 200), or null (or a list with none left) to clear.
  function updateTrip(trip, patch) {
    return putTrip(trip, cleanPatch(patch));
  }

  function cleanPatch(patch) {
    const p = {};
    if (patch && typeof patch === "object") for (const k of PATCHABLE) if (k in patch) p[k] = patch[k];
    if ("name" in p) p.name = name80(String(p.name ?? ""));
    for (const k of ["startDate", "endDate"]) if (k in p) {
      if (p[k] === null || p[k] === "") p[k] = undefined;   // undefined is left out by JSON.stringify: cleared
      else if (!isDate(p[k])) delete p[k];
    }
    for (const k of ["startCity", "endCity"]) if (k in p) {
      if (p[k] === null || p[k] === "") p[k] = undefined;
      else if (!isCityName(p[k])) delete p[k];
    }
    for (const [k, clean] of [["days", cleanDays], ["stays", cleanStays], ["dismissed", cleanDismissed]]) if (k in p) {
      if (p[k] === null) p[k] = undefined;
      else if (Array.isArray(p[k])) p[k] = clean(p[k]);
      else delete p[k];
    }
    if ("cityOrder" in p) {
      if (p.cityOrder === null) p.cityOrder = undefined;
      else if (Array.isArray(p.cityOrder)) { const list = cleanCityOrder(p.cityOrder); p.cityOrder = list.length ? list : undefined; }
      else delete p.cityOrder;
    }
    if ("interests" in p) {
      if (p.interests === null) p.interests = undefined;
      else if (Array.isArray(p.interests)) p.interests = cleanInterests(p.interests);
      else delete p.interests;
    }
    if ("hiddenIdeas" in p) {
      if (p.hiddenIdeas === null) p.hiddenIdeas = undefined;
      else if (Array.isArray(p.hiddenIdeas)) { const list = cleanHiddenIdeas(p.hiddenIdeas); p.hiddenIdeas = list.length ? list : undefined; }
      else delete p.hiddenIdeas;
    }
    for (const [k, clean] of [["todos", cleanTodos], ["todoHidden", cleanTodoHidden]]) if (k in p) {
      if (p[k] === null) p[k] = undefined;
      else if (Array.isArray(p[k])) { const list = clean(p[k]); p[k] = list.length ? list : undefined; }
      else delete p[k];
    }
    if ("budget" in p) {
      if (p.budget === null) p.budget = undefined;
      else if (p.budget && typeof p.budget === "object" && !Array.isArray(p.budget)) p.budget = cleanBudget(p.budget);
      else delete p.budget;
    }
    return p;
  }

  // A trip from a share link (share.js) becomes a NEW trip: a new trip id that no key uses, new stop ids (a budget item
  // "stop:<old id>" moves to the new id; one for a stop not in the trip is left out), added times in the link's order (the
  // planner starts from the earliest), and the same checks as a trip read from storage. Only PATCHABLE trip fields are read.
  // Never overwrites anything. Signed in, sync.js uploads it like any new trip (onLocalTripChange).
  function importTrip(record) {
    if (!record || typeof record !== "object" || Array.isArray(record)) return { ok: false, reason: "bad" };
    const used = new Set();
    const fresh = () => { let id; do id = newId(); while (used.has(id)); used.add(id); return id; };
    let id;
    try { do id = fresh(); while (localStorage.getItem(tripKey(id)) !== null); } catch { return { ok: false, reason: "unavailable" }; }
    const now = Date.now(), ids = new Map(), list = cleanStops(record.stops);
    const stops = list.map((s, i) => { const n = fresh(); ids.set(s.id, n); return { ...s, id: n, added: now - list.length + i }; });
    const patch = cleanPatch({ ...record, budget: moveStopItems(record.budget, ids) });
    const trip = cleanTripFields({ ...patch, v: VERSION, id, name: name80(String(record.name ?? "")), created: now, updated: now, stops });
    return { ...local(write(tripKey(id), trip), id), id };
  }
  function moveStopItems(b, ids) {
    if (!b || typeof b !== "object" || Array.isArray(b) || !b.items || typeof b.items !== "object" || Array.isArray(b.items)) return b;
    const items = Object.create(null);     // a link's "__proto__" key stays a plain key (cleanBudget drops it), never a prototype
    for (const [k, it] of Object.entries(b.items)) {
      if (!k.startsWith("stop:")) items[k] = it;
      else if (ids.has(k.slice(5))) items["stop:" + ids.get(k.slice(5))] = it;
    }
    return { ...b, items };
  }

  // Deleting a missing trip counts as done. false only when storage is blocked (or the id is bad).
  // A trip that was there leaves a deletion mark, so a signed-in device removes it from the account too.
  function deleteTrip(id) {
    if (typeof id !== "string" || !ID.test(id)) return false;
    try {
      const had = localStorage.getItem(tripKey(id)) !== null;
      localStorage.removeItem(tripKey(id));
      if (had) { mark(id, Date.now()); tell(localFns, { id, deleted: true }); }
      return true;
    } catch { return false; }
  }

  // Undo after delete: writes the trip kept by the Undo toast back under the same id and name.
  // updated stays (the list keeps its order); restored = now makes the restore newer than the deletion for sync,
  // or a signed-in device would delete it again.
  function restoreTrip(trip) {
    if (!validTrip(trip)) return { ok: false, reason: "bad" };
    const { readOnly, ...record } = trip;
    return local(write(tripKey(trip.id), { ...record, restored: Date.now() }), trip.id);
  }

  // Another tab changed storage (the event never fires in the tab that wrote), or sync wrote a trip from the account.
  // fn({ id, deleted }) for a trip key, fn({ id: null }) when storage was cleared.
  function onTripsChanged(fn) {
    if (typeof fn !== "function") return;
    changedFns.push(fn);
    if (changedFns.length > 1 || typeof window === "undefined" || typeof window.addEventListener !== "function") return;
    window.addEventListener("storage", (e) => {
      try { if (e.storageArea && e.storageArea !== localStorage) return; } catch { return; }
      if (e.key === null) tell(changedFns, { id: null });
      else if (typeof e.key === "string" && e.key.startsWith(KEYS.tripPrefix)) {
        tell(changedFns, { id: e.key.slice(KEYS.tripPrefix.length), deleted: e.newValue === null });
      }
    });
  }

  // This tab's own trip writes and deletes (app.js), so sync.js can upload them. Not called for sync's own writes.
  function onLocalTripChange(fn) { if (typeof fn === "function") localFns.push(fn); }

  // ---- sync with the account (sync.js). Everything from the account is untrusted, exactly like storage. ----

  // A trip's sync time: the later of its last change and its last Undo.
  const stamp = (t) => Math.max(t.updated, Number.isSafeInteger(t.restored) ? t.restored : 0);
  function syncStamp(record) {
    const t = validTrip(record) ? cleanTrip(record, record.id) : null;
    return t ? stamp(t) : null;
  }

  // A trip's state for the merge. unreadable: the key holds text we can't read; sync leaves it alone (never overwritten).
  function tripState(id) {
    if (typeof id !== "string" || !ID.test(id)) return null;
    const raw = read(tripKey(id));
    if (raw === null) { const at = loadMarks()[id]; return at === undefined ? null : { id, updated: at, deleted: true }; }
    const t = cleanTrip(raw, id);
    if (!t) return { id, updated: 0, deleted: false, unreadable: true };
    return { id, updated: stamp(t), deleted: false, ...(t.readOnly ? { readOnly: true } : {}) };
  }

  function syncStates() {
    const ids = new Set(Object.keys(loadMarks()));
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(KEYS.tripPrefix) && ID.test(k.slice(KEYS.tripPrefix.length))) ids.add(k.slice(KEYS.tripPrefix.length));
      }
    } catch { return []; }
    return [...ids].map(tripState).filter(Boolean);
  }

  // The record to upload: checked as on load. null for trips made by newer code (this code can't vouch for them).
  function exportTrip(id) {
    const t = loadTrip(id);
    if (!t || t.readOnly) return null;
    const { readOnly, ...record } = t;
    return record;
  }

  // A trip from the account: checked exactly as a trip read from storage, then written. Never fires onLocalTripChange.
  function applyRemote(record) {
    if (!validTrip(record)) return { ok: false, reason: "bad" };
    const t = cleanTrip(record, record.id);
    if (!t) return { ok: false, reason: "bad" };
    const { readOnly, ...clean } = t;
    const r = write(tripKey(clean.id), clean);
    if (r.ok) { unmark(clean.id); tell(changedFns, { id: clean.id, deleted: false }); }
    return r;
  }

  // Deleted on another device at time at (ms). The mark keeps this device from uploading it again.
  function removeRemote(id, at) {
    if (typeof id !== "string" || !ID.test(id)) return false;
    try { localStorage.removeItem(tripKey(id)); } catch { return false; }
    mark(id, Number.isSafeInteger(at) && at >= 0 ? at : Date.now());
    tell(changedFns, { id, deleted: true });
    return true;
  }

  // Gives a trip a new id (the same trip, same times), then removes the old key. No deletion mark: nothing was deleted.
  function reIdTrip(id) {
    if (typeof id !== "string" || !ID.test(id)) return null;
    const raw = read(tripKey(id));
    if (!raw || typeof raw !== "object" || Array.isArray(raw) || raw.id !== id) return null;
    const next = newId();
    if (!write(tripKey(next), { ...raw, id: next }).ok) return null;
    try { localStorage.removeItem(tripKey(id)); } catch { /* both copies stay; nothing is lost */ }
    tell(changedFns, { id, deleted: true });
    tell(changedFns, { id: next, deleted: false });
    return next;
  }

  function clearDeletedMarks() { try { localStorage.removeItem(KEYS.deletedTrips); } catch { /* nothing to clear */ } }

  // The account this device's trips belong to (a Supabase user id), so another account never receives them.
  const USER_ID = /^[0-9a-f-]{36}$/i;
  function loadSyncOwner() {
    try { const v = localStorage.getItem(KEYS.syncOwner) || ""; return USER_ID.test(v) ? v : ""; } catch { return ""; }
  }
  function saveSyncOwner(id) {
    if (!USER_ID.test(String(id))) return false;
    try { localStorage.setItem(KEYS.syncOwner, id); return true; } catch { return false; }
  }
  function loadSyncDone() {
    try { const v = localStorage.getItem(KEYS.syncDone) || ""; return USER_ID.test(v) ? v : ""; } catch { return ""; }
  }
  function saveSyncDone(id) {
    if (!USER_ID.test(String(id))) return false;
    try { localStorage.setItem(KEYS.syncDone, id); return true; } catch { return false; }
  }

  // ---- migration: layout 1 (one list) to layout 2 (one key per trip) ----
  // Deletes nothing. Safe to run any number of times and in two tabs at once: migrated trips get fixed ids
  // ("first", "old1", ...) and are written only if their key doesn't exist yet. The "2" marker is set only
  // after every write succeeded, so a failure (full, blocked) is retried on the next load.
  function migrate({ nameFor = () => "" } = {}) {
    let layout;
    try { layout = localStorage.getItem(KEYS.layout); } catch { return { ok: false, reason: "unavailable" }; }
    if (layout === "2") return { ok: true, ran: false, made: [] };

    const raw = read(KEYS.stops);
    if (raw === undefined) return { ok: false, reason: "unreadable" };  // text left untouched; retried next load
    const firstStops = cleanStops(raw);
    const made = [];

    const legacy = (id, name, stops, extra) => {
      if (!stops.length) return { ok: true };
      try { if (localStorage.getItem(tripKey(id)) !== null) return { ok: true }; }
      catch { return { ok: false, reason: "unavailable" }; }
      const now = Date.now();
      const r = write(tripKey(id), { v: VERSION, id, name, created: now, updated: now, stops, ...extra });
      if (r.ok) made.push(id);
      return r;
    };

    let name = "";
    try { name = name80(String(nameFor(firstStops) ?? "")); } catch { /* the list shows a fallback name */ }
    let r = legacy("first", name, firstStops, {});
    if (!r.ok) return r;

    // The reverted feature's key: its shape is unconfirmed, so read only name and stops, defensively.
    const old = read(KEYS.oldTrips);
    const oldList = Array.isArray(old) ? old : Array.isArray(old?.trips) ? old.trips : [];
    const sig = (s) => `${s.name}|${s.lat}|${s.lng}`;
    const seen = new Set(firstStops.map(sig));
    for (const [i, t] of oldList.entries()) {
      const stops = cleanStops(t?.stops);
      if (stops.every((s) => seen.has(sig(s)))) continue;   // nothing new in it (or no valid stops)
      r = legacy("old" + (i + 1), name80(t?.name), stops, { importedFrom: KEYS.oldTrips });
      if (!r.ok) return r;
    }

    try { localStorage.setItem(KEYS.layout, "2"); } catch (e) { return { ok: false, reason: why(e) }; }
    return { ok: true, ran: true, made };
  }

  // ---- Google key and flags ----

  function loadGoogleKey() {
    try { return (localStorage.getItem(KEYS.googleKey) || "").trim(); } catch { return ""; }
  }

  function saveGoogleKey(key) {
    try { localStorage.setItem(KEYS.googleKey, key); return true; } catch { return false; }
  }

  function loadFlag(key) {
    try { return localStorage.getItem(key) === "1"; } catch { return false; }
  }

  function saveFlag(key, on) {
    try { localStorage.setItem(key, on ? "1" : "0"); return true; } catch { return false; }
  }

  const loadOwnerDevice = () => loadFlag(KEYS.ownerDevice);
  const saveOwnerDevice = () => saveFlag(KEYS.ownerDevice, true);
  const loadVoiceOn = () => loadFlag(KEYS.voiceOn);
  const saveVoiceOn = (on) => saveFlag(KEYS.voiceOn, on);
  const loadMicOk = () => loadFlag(KEYS.micOk);
  const saveMicOk = (ok) => saveFlag(KEYS.micOk, ok);
  const loadMapFolded = () => loadFlag(KEYS.mapFolded);
  const saveMapFolded = (on) => saveFlag(KEYS.mapFolded, on);
  const loadTripsNotice = () => loadFlag(KEYS.tripsNotice);
  const saveTripsNotice = (seen) => saveFlag(KEYS.tripsNotice, seen);

  // The chosen language, "en" or "es", or null when she has not chosen (i18n.js then follows the phone).
  const LANGS = Object.freeze(["en", "es"]);
  function loadLang() {
    try { const v = localStorage.getItem(KEYS.lang); return LANGS.includes(v) ? v : null; } catch { return null; }
  }
  function saveLang(code) {
    if (!LANGS.includes(code)) return false;
    try { localStorage.setItem(KEYS.lang, code); return true; } catch { return false; }
  }

  // First-use tips (app.js "Tips"): the ids she dismissed. Only known ids are kept, so a hand-edited value can't add anything odd.
  const TIPS = Object.freeze(["trips", "city", "day", "budget", "todo"]);
  function loadTipsSeen() {
    try {
      const v = JSON.parse(localStorage.getItem(KEYS.tips) || "[]");
      return Array.isArray(v) ? TIPS.filter((id) => v.includes(id)) : [];
    } catch { return []; }
  }
  function saveTipSeen(id) {
    if (!TIPS.includes(id)) return false;
    try { localStorage.setItem(KEYS.tips, JSON.stringify(TIPS.filter((x) => x === id || loadTipsSeen().includes(x)))); return true; } catch { return false; }
  }
  function resetTips() {
    try { localStorage.removeItem(KEYS.tips); return true; } catch { return false; }
  }

  function loadVoiceName() {
    try { return localStorage.getItem(KEYS.voiceName) || ""; } catch { return ""; }
  }

  function saveVoiceName(name) {
    try { localStorage.setItem(KEYS.voiceName, String(name || "")); return true; } catch { return false; }
  }

  return { KEYS, newId, INTERESTS, TODO_GROUPS, TODO_MAX, TODO_TEXT,
    migrate, listTrips, loadTrip, createTrip, importTrip, saveStops, updateTrip, deleteTrip, restoreTrip,
    loadTripsNotice, saveTripsNotice, onTripsChanged,
    onLocalTripChange, syncStates, tripState, syncStamp, exportTrip, applyRemote, removeRemote, reIdTrip, clearDeletedMarks,
    loadSyncOwner, saveSyncOwner, loadSyncDone, saveSyncDone,
    loadGoogleKey, saveGoogleKey,
    loadMapFolded, saveMapFolded, loadTipsSeen, saveTipSeen, resetTips, TIPS, loadOwnerDevice, saveOwnerDevice, loadLang, saveLang, LANGS, loadVoiceOn, saveVoiceOn, loadVoiceName, saveVoiceName, loadMicOk, saveMicOk };
})();
