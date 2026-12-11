// Trip sync with the account (Supabase table public.trips; supabase/migrations/20261210120000_trips.sql).
// Signed in, the same trips show on every device: each trip is one row; per trip the newer change wins (its
// "updated" time; a deletion counts with its time). Nothing here runs unless sign-in is set up and someone is
// signed in. Signed out, or offline, the app works as before; changes are uploaded when the device is back.
// Decision: docs/decisions.md (2026-12-10: Trips sync to the account).
//
// Trust: everything from the account is checked by Store.applyRemote exactly like a trip read from storage, before
// the page sees it, and app.js shows trips with esc() / textContent. Row Level Security in the database (not this
// file) is what keeps one account's trips from another. Only Store touches localStorage.
// Words: i18n.js, keys authSync*. They go into the page with textContent.

const Sync = (() => {
  const ID = /^[a-z0-9-]{1,40}$/;
  const PUSH_WAIT = 1500;        // ms after the last change before uploading it
  const POLL = 60000;            // ms between checks for other devices' changes while the page is visible
  const MIN_GAP = 10000;         // ms: focus and visibility checks closer together than this are skipped
  const CHUNK = 40;              // trips per download request

  // ---- the merge (pure, tested by knowledge/supabase-auth-engineer/examples/06-trip-sync.mjs) ----
  // local, remote: arrays of { id, updated, deleted } (local entries may also carry readOnly or unreadable).
  // first: this device's first sync with this account. Its deletion marks are ignored (they were made before the
  // account knew the trips), and a trip whose id is already in the account with another time is a different trip
  // made on another device (every device names its first trip "first"): it gets a new id, so both are kept.
  // Returns ids to: pull (download and save here), push (upload), drop (deleted elsewhere: remove here), rename.
  function plan(local, remote, { first = false } = {}) {
    const L = new Map(local.map((x) => [x.id, x])), R = new Map(remote.map((x) => [x.id, x]));
    const out = { pull: [], push: [], drop: [], rename: [] };
    for (const id of new Set([...L.keys(), ...R.keys()])) {
      let l = L.get(id);
      const r = R.get(id);
      if (l?.unreadable) continue;                       // never overwrite text we can't read
      if (first && l?.deleted) l = undefined;
      if (first && l && r && l.updated !== r.updated) { out.rename.push(id); l = undefined; }
      if (l && !r) { if (!l.deleted && !l.readOnly) out.push.push(id); continue; }
      if (!l) { if (r && !r.deleted) out.pull.push(id); continue; }
      if (r.updated > l.updated) { if (!r.deleted) out.pull.push(id); else if (!l.deleted) out.drop.push(id); }
      else if (l.updated > r.updated && !(l.deleted && r.deleted) && !l.readOnly) out.push.push(id);
    }
    return out;
  }

  // A row from the account, checked before anything uses it. null when it isn't one.
  function cleanRow(row) {
    if (!row || typeof row !== "object" || !ID.test(String(row.id)) || !Number.isSafeInteger(row.updated) || row.updated < 0 ||
      typeof row.deleted !== "boolean") return null;
    return { id: row.id, updated: row.updated, deleted: row.deleted };
  }

  // The row to upload for one trip: the record, or a deletion with only the id (the account keeps no content).
  // updated is the sync time from Store.tripState (the later of the trip's updated and restored).
  function rowFor(id, state, record) {
    if (!state || !Number.isSafeInteger(state.updated)) return null;
    if (state.deleted) return { id, data: { id }, updated: state.updated, deleted: true };
    if (record && record.id === id) return { id, data: record, updated: state.updated, deleted: false };
    return null;
  }

  const api = { plan, cleanRow, rowFor };
  if (typeof window === "undefined" || typeof document === "undefined") return api;   // node tests: the pure part only

  // ---- the browser part ----
  let uid = null;              // the signed-in user being synced, or null
  let first = false;           // this device hasn't finished a first sync with that account
  let running = null;          // the sync in progress (a promise), so two never overlap
  let again = false;           // something asked for a sync while one was running
  let pushTimer = 0, pollTimer = 0, lastRun = 0, status = "";
  const pending = new Set();   // trip ids changed here and not yet uploaded

  const auth = () => window.ItineraryAuth;
  const db = () => auth()?.client || null;
  const online = () => navigator.onLine !== false;
  const visible = () => document.visibilityState !== "hidden";

  // The line in the account sheet: synced, syncing, offline, failed, full, otherAccount ("" hides it).
  // The element has role="status": it is announced, so it changes only when the state really changes.
  function say(next) {
    if (next === status) return;
    status = next;
    const el = document.getElementById("authSync");
    if (!el) return;
    el.hidden = !next;
    el.textContent = next ? t("authSync_" + next) : "";
  }

  // The database's limits: too many trips (54000) or a check such as the 512 KB size (23514).
  const limitError = (e) => ["54000", "23514"].includes(String(e?.code || ""));
  const offlineError = (e) => !online() || e?.status === 0 || e instanceof TypeError || /fetch|network/i.test(String(e?.message || ""));

  async function download(ids) {
    const rows = [];
    for (let i = 0; i < ids.length; i += CHUNK) {
      const { data, error } = await db().from("trips").select("id, data, updated, deleted").in("id", ids.slice(i, i + CHUNK));
      if (error) throw error;
      if (Array.isArray(data)) rows.push(...data);
    }
    return rows;
  }

  // Uploads one trip as it is on this device right now. The database ignores it if the account has a newer one.
  async function upload(id) {
    const state = Store.tripState(id);
    const row = rowFor(id, state, state && !state.deleted ? Store.exportTrip(id) : null);
    if (!row) return;
    const { error } = await db().from("trips").upsert({ user_id: uid, ...row }, { onConflict: "user_id,id" });
    if (error) throw error;
  }

  async function syncAll() {
    const who = uid;
    const { data, error } = await db().from("trips").select("id, updated, deleted");
    if (error) throw error;
    const remote = (Array.isArray(data) ? data : []).map(cleanRow).filter(Boolean);
    const p = plan(Store.syncStates(), remote, { first });
    const push = new Set([...p.push, ...pending]);
    for (const id of p.rename) { const next = Store.reIdTrip(id); if (next) push.add(next); }
    const byId = new Map(remote.map((r) => [r.id, r]));
    for (const row of p.pull.length ? await download(p.pull) : []) {
      const r = cleanRow(row);
      if (!r || r.deleted || who !== uid) continue;
      const now = Store.tripState(r.id);                 // changed here while we were downloading: keep ours, upload it
      if (now && !now.unreadable && now.updated >= r.updated) { push.add(r.id); continue; }
      // The record must be this trip, with the row's time; otherwise skip it (and never download it again and again).
      if (!row.data || typeof row.data !== "object" || Array.isArray(row.data) || row.data.id !== r.id || Store.syncStamp(row.data) !== r.updated) continue;
      Store.applyRemote(row.data);
    }
    for (const id of p.drop) {
      const now = Store.tripState(id);
      if (now && !now.deleted && !now.unreadable && now.updated < (byId.get(id)?.updated ?? 0)) Store.removeRemote(id, byId.get(id).updated);
    }
    await uploadAll(push);
    if (first && who === uid) { Store.saveSyncDone(uid); first = false; }
  }

  // Uploads each trip. One the database refuses (over 512 KB, or past the account's 100 trips) doesn't stop the others;
  // it stays pending and the first refusal is thrown at the end. No network: stop at once.
  async function uploadAll(ids) {
    const who = uid;
    let refused = null;
    for (const id of ids) {
      if (who !== uid) return;
      try { await upload(id); pending.delete(id); }
      catch (e) { if (offlineError(e)) throw e; refused ??= e; }
    }
    if (refused) throw refused;
  }

  const uploadPending = () => uploadAll([...pending]);

  // Runs one job at a time; a request made meanwhile runs once more afterwards (as a full sync).
  function run(job) {
    if (!uid || !db() || status === "otherAccount") return;
    if (running) { again = true; return; }
    if (!online()) return say("offline");
    if (status !== "synced" || pending.size) say("syncing");   // a quiet background check keeps saying Trips synced
    lastRun = Date.now();
    running = (async () => {
      try { await job(); if (uid) say(pending.size ? "syncing" : "synced"); }
      catch (e) { if (uid) say(offlineError(e) ? "offline" : limitError(e) ? "full" : "failed"); }
      finally {
        running = null;
        if (again && uid) { again = false; run(syncAll); }
      }
    })();
  }

  function start(id) {
    stop();
    const owner = Store.loadSyncOwner();
    uid = id;
    if (owner && owner !== id) return say("otherAccount");   // these trips are another account's: never upload them here
    if (!owner) {
      // Claim the device before anything is sent or downloaded, so an interrupted first sync can't leave its trips
      // with no owner (and open to the next account). If that can't be saved, don't sync at all.
      if (!Store.saveSyncOwner(id)) { uid = null; return say("failed"); }
      Store.clearDeletedMarks();   // marks made before this account knew the trips mean nothing to it
    }
    first = Store.loadSyncDone() !== id;   // the first-sync rules hold until one sync has finished
    run(syncAll);
    pollTimer = setInterval(() => { if (visible()) run(syncAll); }, POLL);
  }

  function stop() {
    uid = null; first = false; again = false; pending.clear();
    clearTimeout(pushTimer); clearInterval(pollTimer);
    say("");
  }

  const soon = () => { if (uid && visible() && Date.now() - lastRun > MIN_GAP) run(syncAll); };

  // Signing out leaves the trips on this device (auth.js signs out of this browser only).
  auth()?.onChange?.((a) => {
    const id = a.user?.id || null;
    if (id === uid) return;
    if (id && a.client) start(id); else stop();
  });
  Store.onLocalTripChange(({ id }) => {
    if (!uid || status === "otherAccount") return;
    pending.add(id);
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => (online() ? run(uploadPending) : say("offline")), PUSH_WAIT);
  });
  document.addEventListener("visibilitychange", soon);
  window.addEventListener("focus", soon);
  window.addEventListener("online", () => { if (uid) run(syncAll); });
  window.addEventListener("offline", () => { if (uid && status !== "otherAccount") say("offline"); });

  return { ...api, get status() { return status; }, now: () => run(syncAll) };
})();
