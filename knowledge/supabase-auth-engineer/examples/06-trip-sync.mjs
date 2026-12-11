// Trip sync (sync.js + the sync part of store.js).
// Part A, no browser: the merge rules (Sync.plan) and the Store functions sync uses, with a fake localStorage.
// Part B, Chromium: two "devices" (browser contexts) signed in to one account, the real app, auth.js, sync.js and
// vendored supabase-js; Supabase is a stand-in (no network) whose trips table acts like the migration (owner only,
// newer wins, deleted rows hold only the id). Covers: trips on the device move to the account on first sign-in,
// two devices' "first" trips both kept, a change on one shows on the other, deletion travels, offline then back,
// hostile data from the account shown as text and bad stops dropped, another account never gets these trips,
// signing out keeps the trips.
import { readFileSync } from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { ROOT, serve, playwright, ok, done } from "../../_tools/app.mjs";

// ---------- Part A: pure merge and Store ----------
function fakeStorage() {
  const m = new Map();
  return { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear() };
}
const ctx = vm.createContext({ localStorage: fakeStorage(), console, Date, JSON, Math });
vm.runInContext(readFileSync(path.join(ROOT, "store.js"), "utf8") + "\nthis.Store = Store;", ctx);
vm.runInContext(readFileSync(path.join(ROOT, "sync.js"), "utf8") + "\nthis.Sync = Sync;", ctx);
const { Store, Sync } = ctx;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const P = (local, remote, first = false) => JSON.parse(JSON.stringify(Sync.plan(local, remote, { first })));
const T = (id, updated, extra = {}) => ({ id, updated, deleted: false, ...extra });
const D = (id, updated) => ({ id, updated, deleted: true });

ok(same(P([T("a", 5)], []), { pull: [], push: ["a"], drop: [], rename: [] }), "merge: a trip only on this device is uploaded");
ok(same(P([], [T("a", 5)]), { pull: ["a"], push: [], drop: [], rename: [] }), "merge: a trip only in the account is downloaded");
ok(same(P([T("a", 5)], [T("a", 9)]).pull, ["a"]) && same(P([T("a", 9)], [T("a", 5)]).push, ["a"]), "merge: per trip, the newer side wins");
ok(same(P([T("a", 5)], [T("a", 5)]), { pull: [], push: [], drop: [], rename: [] }), "merge: same time, nothing to do");
ok(same(P([T("a", 5)], [D("a", 9)]).drop, ["a"]), "merge: deleted elsewhere later: removed here");
ok(same(P([T("a", 9)], [D("a", 5)]).push, ["a"]), "merge: changed here after the deletion elsewhere: this trip wins and goes back up");
ok(same(P([D("a", 9)], [T("a", 5)]).push, ["a"]), "merge: deleted here later: the deletion is uploaded");
ok(same(P([D("a", 5)], [T("a", 9)]).pull, ["a"]), "merge: changed elsewhere after the deletion here: it comes back");
ok(same(P([D("a", 5)], []), { pull: [], push: [], drop: [], rename: [] }) && same(P([], [D("a", 5)]), { pull: [], push: [], drop: [], rename: [] }), "merge: deletions with nothing on the other side do nothing");
ok(same(P([T("a", 5, { unreadable: true })], [T("a", 9)]), { pull: [], push: [], drop: [], rename: [] }), "merge: a trip we can't read is never overwritten");
ok(same(P([T("a", 9, { readOnly: true })], [T("a", 5)]).push, []), "merge: a trip made by newer code is never uploaded by this code");
ok(same(P([T("first", 5)], [T("first", 7)], true), { pull: ["first"], push: [], drop: [], rename: ["first"] }), "first sync: same id, other times: kept as two trips (renamed here, theirs downloaded)");
ok(same(P([T("first", 5)], [D("first", 7)], true).rename, ["first"]), "first sync: another device's deletion of its own 'first' doesn't delete ours");
ok(same(P([D("x", 9)], [T("x", 5)], true), { pull: ["x"], push: [], drop: [], rename: [] }), "first sync: deletion marks made before signing in are ignored");
ok(same(P([T("a", 5)], [T("a", 5)], true).rename, []), "first sync: the same trip (same time) is not renamed");

ok(same(Sync.cleanRow({ id: "a", updated: 5, deleted: false, extra: 1 }), { id: "a", updated: 5, deleted: false }) &&
   [{ id: "A!", updated: 1, deleted: false }, { id: "a", updated: "5", deleted: false }, { id: "a", updated: 1.5, deleted: false },
    { id: "a", updated: 1, deleted: "no" }, null, [1]].every((r) => Sync.cleanRow(r) === null), "rows from the account: bad ids, times or flags are dropped");
ok(same(Sync.rowFor("a", D("a", 7), null), { id: "a", data: { id: "a" }, updated: 7, deleted: true }), "a deletion uploads only the id");

// Store
const r1 = Store.createTrip("Roma");
const heard = [];
Store.onLocalTripChange((e) => heard.push(e));
const changed = [];
Store.onTripsChanged((e) => changed.push(e));
Store.updateTrip(Store.loadTrip(r1.trip.id), { name: "Roma 2" });
ok(heard.length === 1 && heard[0].id === r1.trip.id, "Store: a local write tells sync");
ok(Store.deleteTrip(r1.trip.id) && heard.at(-1).deleted === true && Store.tripState(r1.trip.id)?.deleted === true, "Store: deleting leaves a deletion mark and tells sync");
ok(Store.restoreTrip({ ...r1.trip, updated: 1 }).ok && Store.tripState(r1.trip.id).deleted === false && Store.tripState(r1.trip.id).updated > 1 &&
   Store.loadTrip(r1.trip.id).updated === 1, "Store: Undo makes the trip newer than its deletion for sync (restored), clears the mark, and keeps updated (list order)");
ok(same(Sync.rowFor("a", T("a", 9), { id: "a", updated: 5, restored: 9 }), { id: "a", data: { id: "a", updated: 5, restored: 9 }, updated: 9, deleted: false }), "an upload carries the sync time, the later of updated and restored");
const n = heard.length;
const bad = Store.applyRemote({ v: 1, id: "cloud-1", name: "<img src=x onerror=alert(1)>" + "x".repeat(200), created: 1, updated: 50,
  stops: [{ name: "ok", city: "Roma", lat: 41.9, lng: 12.5 }, { name: "bad", city: "Roma", lat: "41", lng: 12 }], startDate: "2027-02-30", readOnly: false });
const got = Store.loadTrip("cloud-1");
ok(bad.ok && got.stops.length === 1 && got.name.length === 80 && !("startDate" in got) && got.updated === 50, "Store: a trip from the account is checked like one from storage (bad stop and date dropped, name cut)");
ok(heard.length === n && changed.at(-1)?.id === "cloud-1", "Store: sync's own writes don't echo back to sync, but the app hears them");
ok(!Store.applyRemote({ id: "../x", updated: 1 }).ok && !Store.applyRemote([1]).ok && !Store.applyRemote(null).ok, "Store: a record with a bad id is refused");
ok(Store.removeRemote("cloud-1", 60) && Store.loadTrip("cloud-1") === null && Store.tripState("cloud-1").updated === 60, "Store: removeRemote deletes here and remembers when");
const old = Store.createTrip("Mine").trip.id;
const nid = Store.reIdTrip(old);
ok(nid && nid !== old && Store.loadTrip(old) === null && Store.loadTrip(nid)?.name === "Mine" && Store.tripState(old) === null, "Store: reIdTrip keeps the trip under a new id, with no deletion mark");
ctx.localStorage.setItem("italy-itinerary-trip:broken", "{not json");
ok(Store.syncStates().find((s) => s.id === "broken")?.unreadable === true && Store.exportTrip("broken") === null, "Store: an unreadable trip is reported as such and never uploaded");
ok(!Store.saveSyncOwner("not-a-uuid") && Store.saveSyncOwner("11111111-1111-1111-1111-111111111111") && Store.loadSyncOwner() === "11111111-1111-1111-1111-111111111111", "Store: the device's account id is stored only if it looks like one");

// ---------- Part B: two devices in Chromium ----------
const SB = "https://testproj.supabase.co";
const realCsp = readFileSync(new URL("../../security/examples/02-_headers", import.meta.url), "utf8")
  .split("\n").find((l) => l.trim().startsWith("Content-Security-Policy:")).split(": ").slice(1).join(": ").trim();
// The CSP names only the project's own host; the stand-in answers on another host, so it takes that host's place here.
const PROJECT = "https://pwlxdrfeavcdtpvilsbj.supabase.co";
ok(realCsp.includes(PROJECT) && !realCsp.includes("*.supabase.co"), "CSP connect-src names only the project's Supabase host (no *.supabase.co)");
const csp = realCsp.replaceAll(PROJECT, SB);
const { server, url } = await serve({ headers: { "Content-Security-Policy": csp } });
const browser = await playwright().chromium.launch();

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const mkUser = (id, email) => ({ id, email, aud: "authenticated", role: "authenticated", app_metadata: { provider: "email" }, user_metadata: {}, created_at: "2026-12-10T00:00:00Z" });
const ANA = mkUser("11111111-1111-1111-1111-111111111111", "ana@example.com");
const BEN = mkUser("22222222-2222-2222-2222-222222222222", "ben@example.com");
const USERS = { "ana@example.com": ANA, "ben@example.com": BEN };
const session = (u) => { const exp = Math.floor(Date.now() / 1000) + 3600;
  return { access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: u.id, role: "authenticated", aud: "authenticated", exp })}.sig`,
    token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: "r-" + u.id, user: u }; };

// The stand-in table: key user_id|id. Same rules as supabase/migrations/20261210120000_trips.sql.
const table = new Map();
const calls = [];
let failUploads = false;   // the stand-in refuses uploads (an interrupted first sync)
const sub = (req) => { try { return JSON.parse(Buffer.from(req.headers()["authorization"].split(" ")[1].split(".")[1], "base64url")).sub; } catch { return null; } };
function upsertRow(user, row) {
  if (row.user_id !== user || !/^[a-z0-9-]{1,40}$/.test(row.id) || row.data?.id !== row.id) return 403;
  if (row.deleted && JSON.stringify(row.data) !== JSON.stringify({ id: row.id })) return 400;
  const k = user + "|" + row.id, cur = table.get(k);
  if (cur && row.updated <= cur.updated) return 201;      // newer wins, as the trigger does
  table.set(k, { user_id: user, id: row.id, data: row.data, updated: row.updated, deleted: !!row.deleted });
  return 201;
}

async function device(name) {
  const context = await browser.newContext({ serviceWorkers: "block" });
  const page = await context.newPage();
  const log = { errors: [], unknown: [] };
  page.on("pageerror", (e) => log.errors.push(name + ": " + e.message));
  await page.addInitScript(() => { window.__violations = [];
    document.addEventListener("securitypolicyviolation", (e) => window.__violations.push(e.violatedDirective + " " + e.blockedURI)); });
  await page.route("**/config.js", (r) => r.fulfill({ contentType: "text/javascript",
    body: `window.GOOGLE_MAPS_API_KEY = ""; window.SUPABASE_URL = ${JSON.stringify(SB)}; window.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";` }));
  await page.route("**photon.komoot.io/**", (r) => r.fulfill({ json: { features: [] } }));
  await page.route(SB + "/**", async (r) => {
    const req = r.request(), u = new URL(req.url()), body = req.postDataJSON?.() ?? null;
    const json = (status, obj) => r.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" }, body: obj === undefined ? "" : JSON.stringify(obj) });
    if (req.method() === "OPTIONS") return json(200, {});
    calls.push(`${name} ${req.method()} ${u.pathname}${u.search}`);
    if (u.pathname === "/auth/v1/token" && u.searchParams.get("grant_type") === "password")
      return USERS[body.email] && body.password === "right-password-1" ? json(200, session(USERS[body.email])) : json(400, { code: "invalid_credentials" });
    if (u.pathname === "/auth/v1/logout") return r.fulfill({ status: 204, body: "" });
    if (u.pathname === "/rest/v1/profiles") return json(200, { display_name: null, role: "user" });
    if (u.pathname === "/rest/v1/trips") {
      const user = sub(req);
      if (!user) return json(401, { message: "no token" });
      if (req.method() === "GET") {
        const inIds = u.searchParams.get("id")?.match(/^in\.\((.*)\)$/)?.[1].split(",").map((s) => s.replace(/^"|"$/g, ""));
        const cols = u.searchParams.get("select").split(",").map((s) => s.trim());
        const rows = [...table.values()].filter((x) => x.user_id === user && (!inIds || inIds.includes(x.id)))
          .map((x) => Object.fromEntries(cols.map((c) => [c, x[c]])));
        return json(200, rows);
      }
      if (req.method() === "POST") {
        if (failUploads) return json(500, { message: "stand-in: upload failed" });
        for (const row of [].concat(body)) {
          if (JSON.stringify(row.data).length > 524288) return json(400, { code: "23514", message: 'new row violates check constraint "trips_data_size"' });
          const s = upsertRow(user, row); if (s !== 201) return json(s, { message: "refused" });
        }
        return r.fulfill({ status: 201, body: "" });
      }
    }
    log.unknown.push(`${req.method()} ${u.pathname}`);
    return json(404, { message: "not stubbed" });
  });
  await page.goto(url + "/");
  await page.waitForSelector("#accountBtn:visible, #ownerSignInBtn:visible");
  return { context, page, log };
}
async function signIn(page, email) {
  // owner-only Sign in: a fresh device has only the footer "Owner sign in"; a device that signed in before has the header button
  if (!(await page.evaluate(() => document.querySelector("#authDialog").open))) await page.click((await page.isVisible("#accountBtn")) ? "#accountBtn" : "#ownerSignInBtn");
  await page.fill("#authEmail", email); await page.fill("#authPassword", "right-password-1");
  await page.click("#authSubmit");
  await page.waitForFunction(() => document.querySelector("#authMsg").textContent.includes("signed in"));
}
const syncText = (page) => page.evaluate(() => { const el = document.querySelector("#authSync"); return el.hidden ? "" : el.textContent; });
const waitSynced = (page) => page.waitForFunction(() => document.querySelector("#authSync")?.textContent === "Trips synced", null, { timeout: 10000 });
const names = (page) => page.evaluate(() => Store.listTrips().map((x) => x.name).sort());
const row = (id, user = ANA.id) => table.get(user + "|" + id);

// Laptop: two trips made signed out (one is "first", as the old-list migration names it).
const lap = await device("laptop");
await lap.page.evaluate(() => {
  const now = Date.now();
  localStorage.setItem("italy-itinerary-trip:first", JSON.stringify({ v: 1, id: "first", name: "Laptop first", created: now - 9000, updated: now - 9000, stops: [] }));
  const r = Store.createTrip("Rome <b>bold</b>");
  Store.saveStops(r.trip, [{ id: "s1", name: "Colosseo", city: "Roma", lat: 41.89, lng: 12.49, added: 1 }]);
  window.__rome = r.trip.id;
});
const romeId = await lap.page.evaluate(() => window.__rome);
ok(calls.filter((c) => c.includes("/rest/v1/trips")).length === 0, "signed out: no trip leaves the device");
await lap.page.reload(); await lap.page.waitForSelector("#accountBtn:visible, #ownerSignInBtn:visible");
ok(await lap.page.isHidden("#googleBtn"), "email and password only: no Continue with Google button unless config turns it on");
await signIn(lap.page, "ana@example.com");
await waitSynced(lap.page);
ok(row("first")?.data.name === "Laptop first" && row(romeId)?.data.stops.length === 1, "first sign-in: the laptop's trips move to the account");
ok(await lap.page.evaluate(() => Store.loadSyncOwner() + "|" + Store.loadSyncDone()) === ANA.id + "|" + ANA.id, "the laptop now belongs to this account, first sync finished");
ok((await lap.page.textContent("#authDialog [data-i18n=authSavedHere]")).includes("Signing out keeps them on this device"), "account sheet says signing out keeps the trips here");

// Phone: its own, different "first" trip.
const phone = await device("phone");
await phone.page.evaluate(() => {
  const t = Date.now() - 5000;
  localStorage.setItem("italy-itinerary-trip:first", JSON.stringify({ v: 1, id: "first", name: "Phone first", created: t, updated: t, stops: [] }));
});
await phone.page.reload(); await phone.page.waitForSelector("#accountBtn:visible, #ownerSignInBtn:visible");
await signIn(phone.page, "ana@example.com");
await waitSynced(phone.page);
ok(same(await names(phone.page), ["Laptop first", "Phone first", "Rome <b>bold</b>"]), "phone first sign-in: its own trips plus the laptop's, both 'first' trips kept");
ok([...table.values()].filter((x) => x.user_id === ANA.id && !x.deleted).length === 3, "the account now has all three trips");
await phone.page.keyboard.press("Escape");
await phone.page.waitForFunction(() => document.querySelectorAll("#tripsView .tripLink").length >= 3);
ok(await phone.page.evaluate(() => document.querySelector("#tripsView").textContent.includes("Rome <b>bold</b>") && !document.querySelector("#tripsView b")),
  "the home list redraws with the downloaded trips, names as text");

// A change on the phone shows on the laptop.
await phone.page.evaluate((id) => Store.updateTrip(Store.loadTrip(id), { name: "Rome in spring" }), romeId);
await phone.page.waitForTimeout(2200);  // the upload waits 1.5 s after the last change
ok(row(romeId)?.data.name === "Rome in spring", "phone edit uploaded about 1.5 s later");
await lap.page.keyboard.press("Escape");
await lap.page.evaluate(() => Sync.now());
await lap.page.waitForFunction(() => document.querySelector("#tripsView").textContent.includes("Rome in spring"), null, { timeout: 10000 });
ok(true, "laptop picks up the phone's change and redraws the list");

// The open trip redraws too.
await lap.page.goto(url + "/?trip=" + romeId); await lap.page.waitForSelector("#plannerView:not([hidden])");
await phone.page.evaluate((id) => Store.updateTrip(Store.loadTrip(id), { name: "Rome in May" }), romeId);
await phone.page.waitForTimeout(2200);
await lap.page.waitForFunction(() => typeof Sync !== "undefined" && window.ItineraryAuth?.user && Sync.status === "synced");
await lap.page.evaluate(() => Sync.now());
await lap.page.waitForFunction(() => document.querySelector("#tripName").textContent === "Rome in May", null, { timeout: 10000 });
ok(true, "the trip open on the laptop shows the new name");

// Deleting travels.
await lap.page.evaluate((id) => Store.deleteTrip(id), romeId);
await lap.page.waitForTimeout(2200);
ok(row(romeId)?.deleted === true && same(row(romeId).data, { id: romeId }), "delete on the laptop: the account keeps only a deletion mark, no content");
await phone.page.evaluate(() => Sync.now());
await phone.page.waitForFunction((id) => !Store.loadTrip(id), romeId, { timeout: 10000 });
ok(!(await phone.page.evaluate(() => document.querySelector("#tripsView").textContent.includes("Rome in May"))), "the phone removes it too");

// Offline, then back.
await phone.context.setOffline(true);
await phone.page.evaluate(() => { const r = Store.createTrip("Made offline"); window.__off = r.trip.id; });
await phone.page.waitForTimeout(1800);
await phone.page.click("#accountBtn");
ok(await syncText(phone.page) === "Offline, will sync later", "offline: the account sheet says it will sync later; the trip is saved here");
const offId = await phone.page.evaluate(() => window.__off);
ok(!row(offId), "offline: nothing uploaded");
await phone.context.setOffline(false);
await waitSynced(phone.page);
ok(row(offId)?.data.name === "Made offline", "back online: the trip made offline is uploaded");

// A trip the database refuses (over 512 KB) doesn't hold up the others, and the sheet says why.
await phone.page.evaluate(() => {
  const big = Store.createTrip("Huge trip").trip;
  Store.saveStops(big, [{ id: "s1", name: "Long note", note: "x".repeat(600000), city: "Roma", lat: 41.9, lng: 12.5, added: 1 }]);
  window.__big = big.id;
  window.__small = Store.createTrip("Small trip").trip.id;
});
await phone.page.waitForFunction(() => document.querySelector("#authSync")?.textContent.includes("up to 100 trips"), null, { timeout: 10000 });
const [bigId, smallId] = await phone.page.evaluate(() => [window.__big, window.__small]);
ok(!row(bigId) && row(smallId)?.data.name === "Small trip", "a trip over 512 KB is refused, the other trip still uploads");
ok(await phone.page.evaluate((id) => !!Store.loadTrip(id), bigId), "the refused trip stays on the device, and the sheet names the limit");
await phone.page.evaluate((id) => Store.deleteTrip(id), bigId);
await waitSynced(phone.page);
ok(true, "after deleting the big trip, sync is back to Trips synced");

// Hostile data in the account is cleaned before the page sees it.
const evilAt = Date.now();
table.set(ANA.id + "|evil", { user_id: ANA.id, id: "evil", updated: evilAt, deleted: false,
  data: { v: 1, id: "evil", name: "<img src=x onerror=window.__pwned=1>", created: 1, updated: evilAt, stops: [{ name: "<svg onload=window.__pwned=2>", city: "Roma", lat: 41.9, lng: 12.5 }, { name: "x", city: 5, lat: 1, lng: 1 }, "junk"], startDate: "nope" } });
table.set(ANA.id + "|stale-time", { user_id: ANA.id, id: "stale-time", updated: Date.now(), deleted: false, data: { v: 1, id: "stale-time", name: "Time mismatch", created: 1, updated: 5, stops: [] } });
table.set(ANA.id + "|wrong-id", { user_id: ANA.id, id: "wrong-id", updated: Date.now(), deleted: false, data: { v: 1, id: "other", name: "Mismatch", stops: [] } });
await lap.page.goto(url + "/"); await lap.page.waitForSelector("#accountBtn:visible, #ownerSignInBtn:visible");
await lap.page.waitForFunction(() => Store.loadTrip("evil"), null, { timeout: 10000 });
const evil = await lap.page.evaluate(() => Store.loadTrip("evil"));
ok(evil.stops.length === 1 && !("startDate" in evil), "hostile trip: bad stops and date dropped on the way in");
await lap.page.goto(url + "/?trip=evil"); await lap.page.waitForSelector("#plannerView:not([hidden])");
ok(!(await lap.page.evaluate(() => window.__pwned)) && (await lap.page.$$("#plannerView svg[onload], #tripName img")).length === 0, "hostile trip: names shown as text, nothing runs");
ok(!(await lap.page.evaluate(() => Store.loadTrip("wrong-id") || Store.loadTrip("other"))), "a row whose record has another id is ignored");
ok(!(await lap.page.evaluate(() => Store.loadTrip("stale-time"))), "a row whose time doesn't match its record is ignored (no endless re-downloads)");

// Another account on the laptop never receives these trips; signing out keeps them here.
await lap.page.click("#accountBtn"); await lap.page.click("#signOutBtn");
await lap.page.waitForFunction(() => document.querySelector("#authMsg").textContent.includes("signed out"));
ok((await names(lap.page)).includes("Laptop first"), "signed out: the trips stay on the laptop");
const before = calls.length;
await signIn(lap.page, "ben@example.com");
await lap.page.waitForFunction(() => document.querySelector("#authSync")?.textContent.includes("different account"), null, { timeout: 10000 });
await lap.page.waitForTimeout(500);
ok(!calls.slice(before).some((c) => c.includes("/rest/v1/trips")) && ![...table.values()].some((x) => x.user_id === BEN.id), "another account on this device: nothing uploaded or downloaded, and the sheet says why");

// An interrupted first sync: the device is already this account's, so another account still gets nothing.
const tab = await device("tablet");
await tab.page.evaluate(() => { const r = Store.createTrip("Tablet trip"); window.__tab = r.trip.id; });
const tabId = await tab.page.evaluate(() => window.__tab);
failUploads = true;
await signIn(tab.page, "ana@example.com");
await tab.page.waitForFunction(() => document.querySelector("#authSync")?.textContent.startsWith("Couldn't sync"), null, { timeout: 10000 });
ok(await tab.page.evaluate(() => Store.loadSyncOwner() + "|" + Store.loadSyncDone()) === ANA.id + "|" && !row(tabId),
  "interrupted first sync: the device already belongs to the account (claimed before anything was sent), not marked finished");
await tab.page.click("#signOutBtn");
await tab.page.waitForFunction(() => document.querySelector("#authMsg").textContent.includes("signed out"));
const beforeTab = calls.length;
await signIn(tab.page, "ben@example.com");
await tab.page.waitForFunction(() => document.querySelector("#authSync")?.textContent.includes("different account"), null, { timeout: 10000 });
ok(!calls.slice(beforeTab).some((c) => c.includes("/rest/v1/trips")) && ![...table.values()].some((x) => x.user_id === BEN.id),
  "after the interrupted sync, another account on the device still gets nothing");
await tab.page.click("#signOutBtn");
await tab.page.waitForFunction(() => document.querySelector("#authMsg").textContent.includes("signed out"));
failUploads = false;
await signIn(tab.page, "ana@example.com");
await waitSynced(tab.page);
ok(row(tabId)?.data.name === "Tablet trip" && await tab.page.evaluate(() => Store.loadSyncDone()) === ANA.id,
  "signing in again finishes the first sync: the trip is uploaded and the device marked finished");

for (const d of [lap, phone, tab]) {
  ok((await d.page.evaluate(() => window.__violations)).length === 0, "no CSP violations");
  ok(d.log.errors.length === 0 && d.log.unknown.length === 0, "no page errors or unexpected requests " + [...d.log.errors, ...d.log.unknown].join("; "));
  await d.context.close();
}
await browser.close(); server.close(); done();
