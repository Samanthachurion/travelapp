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
//   Store.saveStops(trip, stops)   -> { ok } | { ok:false, reason }
//   Store.updateTrip(trip, patch)  -> { ok } | { ok:false, reason }   (only name, startDate, endDate, days, stays)
//   Store.deleteTrip(id)           -> boolean
//   Store.restoreTrip(trip)        -> { ok } | { ok:false, reason }
//   Store.loadTripsNotice() / Store.saveTripsNotice(seen), Store.onTripsChanged(fn), Store.newId()
// reason: "full" (storage full), "unavailable" (blocked or private mode), "newer" (trip made by newer code,
// read-only), "unreadable" (migrate only: the old list can't be parsed), "bad" (a trip without a valid id).
//
// TEMPORARY, until app.js switches to trips: Store.loadStops() and the one-argument Store.saveStops(stopsArray)
// still read and write the single list in "italy-itinerary-stops" and return true/false as before.
// saveStops tells the two apart by its first argument (an array = the old call). Remove both old forms,
// and the array branch, in the change that switches app.js over (data-model.md 3.1).

const Store = (() => {
  const KEYS = Object.freeze({
    // Layout 1 (before "My trips"): one list. Read only by migrate() once app.js has switched; never deleted,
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
  });

  const VERSION = 1;                 // trip format version this code understands (data-model.md 4.3)
  const ID = /^[a-z0-9-]{1,40}$/;    // trip ids; also the key suffix and the ?trip= value
  const PATCHABLE = ["name", "startDate", "endDate", "days", "stays"];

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

  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return { ok: true }; }
    catch (e) { return { ok: false, reason: why(e) }; }
  }

  // ---- checking what is read (it is untrusted) ----

  const isStop = (s) => !!s && typeof s === "object" && typeof s.name === "string" && typeof s.city === "string" &&
    Number.isFinite(s.lat) && Number.isFinite(s.lng) && Math.abs(s.lat) <= 90 && Math.abs(s.lng) <= 180;

  // Bad stops are dropped in memory only. Unknown fields are kept, so data from newer code survives a save.
  const cleanStops = (list) => (Array.isArray(list) ? list.filter(isStop) : []).map((s, i) => ({
    ...s, id: typeof s.id === "string" && s.id ? s.id : "s" + i, added: Number.isFinite(s.added) ? s.added : i }));

  function cleanTrip(t, id) {
    if (!t || typeof t !== "object" || Array.isArray(t) || t.id !== id) return null;
    return { ...t, name: name80(t.name),
      created: Number.isFinite(t.created) ? t.created : 0, updated: Number.isFinite(t.updated) ? t.updated : 0,
      stops: cleanStops(t.stops), readOnly: Number.isFinite(t.v) && t.v > VERSION };
  }

  const validTrip = (trip) => !!trip && typeof trip === "object" && ID.test(String(trip.id));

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
    return { ...write(tripKey(trip.id), trip), trip };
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
    return write(tripKey(trip.id), { ...base, ...patch, v: VERSION, updated: Date.now() });
  }

  // saveStops(trip, stops) saves a trip's stops. saveStops(stopsArray) is the old single-list call (TEMPORARY).
  function saveStops(trip, stops) {
    if (Array.isArray(trip)) return saveOldList(trip);
    return putTrip(trip, { stops: Array.isArray(stops) ? stops : [] });
  }

  function updateTrip(trip, patch) {
    const p = {};
    if (patch && typeof patch === "object") for (const k of PATCHABLE) if (k in patch) p[k] = patch[k];
    if ("name" in p) p.name = name80(String(p.name ?? ""));
    return putTrip(trip, p);
  }

  // Deleting a missing trip counts as done. false only when storage is blocked (or the id is bad).
  function deleteTrip(id) {
    if (typeof id !== "string" || !ID.test(id)) return false;
    try { localStorage.removeItem(tripKey(id)); return true; } catch { return false; }
  }

  // Undo after delete: writes the trip kept by the Undo toast back under the same id and name.
  function restoreTrip(trip) {
    if (!validTrip(trip)) return { ok: false, reason: "bad" };
    const { readOnly, ...record } = trip;
    return write(tripKey(trip.id), record);
  }

  // Another tab changed storage (the event never fires in the tab that wrote).
  // fn({ id, deleted }) for a trip key, fn({ id: null }) when storage was cleared.
  function onTripsChanged(fn) {
    if (typeof window === "undefined" || typeof window.addEventListener !== "function") return;
    window.addEventListener("storage", (e) => {
      try { if (e.storageArea && e.storageArea !== localStorage) return; } catch { return; }
      if (e.key === null) fn({ id: null });
      else if (typeof e.key === "string" && e.key.startsWith(KEYS.tripPrefix)) {
        fn({ id: e.key.slice(KEYS.tripPrefix.length), deleted: e.newValue === null });
      }
    });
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

  // ---- the old single list (TEMPORARY, see the top of this file) ----

  // Unreadable or wrong-shaped data gives an empty list instead of a crash; the saved text is left alone.
  function loadStops() {
    try {
      const data = JSON.parse(localStorage.getItem(KEYS.stops));
      return Array.isArray(data) ? data : [];
    } catch { return []; }
  }

  // Returns false if the browser refused (storage full or blocked); the list stays in memory.
  function saveOldList(stops) {
    try { localStorage.setItem(KEYS.stops, JSON.stringify(stops)); return true; } catch { return false; }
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

  const loadVoiceOn = () => loadFlag(KEYS.voiceOn);
  const saveVoiceOn = (on) => saveFlag(KEYS.voiceOn, on);
  const loadMicOk = () => loadFlag(KEYS.micOk);
  const saveMicOk = (ok) => saveFlag(KEYS.micOk, ok);
  const loadTripsNotice = () => loadFlag(KEYS.tripsNotice);
  const saveTripsNotice = (seen) => saveFlag(KEYS.tripsNotice, seen);

  function loadVoiceName() {
    try { return localStorage.getItem(KEYS.voiceName) || ""; } catch { return ""; }
  }

  function saveVoiceName(name) {
    try { localStorage.setItem(KEYS.voiceName, String(name || "")); return true; } catch { return false; }
  }

  return { KEYS, newId,
    migrate, listTrips, loadTrip, createTrip, saveStops, updateTrip, deleteTrip, restoreTrip,
    loadTripsNotice, saveTripsNotice, onTripsChanged,
    loadStops, loadGoogleKey, saveGoogleKey,
    loadVoiceOn, saveVoiceOn, loadVoiceName, saveVoiceName, loadMicOk, saveMicOk };
})();
