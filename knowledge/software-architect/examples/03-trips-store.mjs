// Tests the REAL store.js "My trips" API (docs/design/trips-and-days/data-model.md) in Node.
// Each "tab" is its own vm sandbox running store.js, and tabs share one fake localStorage,
// like two browser tabs on the same site. The fake storage can be filled up or blocked.
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { ok, done, ROOT } from "../../_tools/app.mjs";

const SRC = readFileSync(ROOT + "store.js", "utf8");
const STOPS = "italy-itinerary-stops", OLD = "italy-itinerary-trips", LAYOUT = "italy-itinerary-layout";
const T = (id) => "italy-itinerary-trip:" + id;

class FakeStorage { // localStorage with switches: limit (characters) and blocked (private mode)
  constructor() { this.m = new Map(); this.limit = Infinity; this.blocked = false; this.removed = []; }
  check() { if (this.blocked) throw new DOMException("denied", "SecurityError"); }
  get length() { this.check(); return this.m.size; }
  key(i) { this.check(); return [...this.m.keys()][i] ?? null; }
  used() { let n = 0; for (const [k, v] of this.m) n += k.length + v.length; return n; }
  getItem(k) { this.check(); return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) {
    this.check(); v = String(v);
    const before = this.m.has(k) ? k.length + this.m.get(k).length : 0;
    if (this.used() - before + k.length + v.length > this.limit) throw new DOMException("full", "QuotaExceededError");
    this.m.set(k, v);
  }
  removeItem(k) { this.check(); this.removed.push(k); this.m.delete(k); }
}

let clock = 1_700_000_000_000;
// One tab: store.js in its own sandbox, with a controllable clock and a window that records listeners.
function tab(ls) {
  const win = { listeners: {}, addEventListener(n, f) { (this.listeners[n] ||= []).push(f); } };
  const ctx = vm.createContext({ window: win, localStorage: ls });
  vm.runInContext("Date.now = () => __clock();", Object.assign(ctx, { __clock: () => ++clock }));
  const S = vm.runInContext(SRC + "\n;Store", ctx);
  // Fires a storage event as the browser would in this tab when another tab writes.
  S.fire = (key, newValue) => (win.listeners.storage || []).forEach((f) => f({ key, newValue, storageArea: ls }));
  return S;
}
const seed = (obj) => { const ls = new FakeStorage(); for (const [k, v] of Object.entries(obj)) ls.m.set(k, typeof v === "string" ? v : JSON.stringify(v)); return ls; };

const colosseo = { id: "a", name: "Colosseum", city: "Roma", lat: 41.8902, lng: 12.4922, added: 1 };
const trevi = { id: "b", name: "Trevi Fountain", city: "Roma", lat: 41.9009, lng: 12.4833, added: 2 };
const rialto = { id: "c", name: "Ponte di Rialto", city: "Venezia", lat: 45.438, lng: 12.3359, added: 3 };
const nameFor = (stops) => `Trip to ${stops[0]?.city} and ${stops.length - 1} more`;
const allRemoved = [];

// 1. Migration: the list becomes trip "first" with the same stops, ids and order; nothing deleted.
{ const list = [trevi, colosseo, { name: "<b>bad</b>" }, null, { ...rialto, lat: "x" }, { ...rialto, name: 5 }, rialto];
  const ls = seed({ [STOPS]: list }); const before = ls.m.get(STOPS); const S = tab(ls);
  const r = S.migrate({ nameFor });
  const t = S.loadTrip("first");
  ok(r.ok && r.ran && r.made.join() === "first", "migration: returns ran and made: [first]");
  ok(t && t.stops.map((s) => s.id).join() === "b,a,c" && t.v === 1 && !t.readOnly, "migration: same stops, ids and order; bad entries skipped");
  ok(t.name === "Trip to Roma and 2 more", "migration: trip named by app.js's nameFor callback");
  ok(ls.m.get(STOPS) === before && ls.m.get(LAYOUT) === "2", "migration: old list kept byte for byte, layout marked 2");
  allRemoved.push(...ls.removed); }

// 2. Run twice: the marker makes it a no-op; if the marker is lost, fixed ids prevent a duplicate.
{ const ls = seed({ [STOPS]: [colosseo] }); const S = tab(ls); S.migrate({ nameFor });
  ok(S.migrate({ nameFor }).ran === false && S.listTrips().length === 1, "run twice: second run does nothing");
  const t = S.loadTrip("first"); S.saveStops(t, [colosseo, trevi]);
  ls.m.delete(LAYOUT); S.migrate({ nameFor });
  ok(S.listTrips().length === 1 && S.loadTrip("first").stops.length === 2, "marker lost: rerun makes no duplicate and keeps newer edits"); }

// 3. Two tabs migrating: one trip, and tab A's new stop survives tab B's migration.
{ const ls = seed({ [STOPS]: [colosseo] }); const A = tab(ls), B = tab(ls);
  A.migrate({ nameFor }); A.saveStops(A.loadTrip("first"), [colosseo, trevi]);
  ls.m.delete(LAYOUT); B.migrate({ nameFor });
  ok(B.listTrips().length === 1 && B.loadTrip("first").stops.length === 2, "two tabs migrating: one trip, the later edit survives"); }

// 4. Two tabs editing the same trip: rename in B and a stop save in A both survive; delete in B reaches A.
{ const ls = new FakeStorage(); const A = tab(ls), B = tab(ls);
  const { trip } = A.createTrip("Rome"); const inB = B.loadTrip(trip.id);
  B.updateTrip(inB, { name: "Rome, March" }); A.saveStops(trip, [colosseo]);
  const t = A.loadTrip(trip.id);
  ok(t.name === "Rome, March" && t.stops.length === 1, "two tabs editing: rename and stop save both kept");
  const seen = []; A.onTripsChanged((e) => seen.push(e));
  B.deleteTrip(trip.id); A.fire(T(trip.id), null);
  ok(seen.length === 1 && seen[0].id === trip.id && seen[0].deleted === true && A.loadTrip(trip.id) === null, "two tabs: delete in B is reported to A, trip gone");
  A.fire(T("x1"), "{}"); A.fire(null, null); A.fire(OLD, "[]"); A.fire("italy-itinerary-trips-notice", "1");
  ok(seen.length === 3 && seen[1].deleted === false && seen[2].id === null, "onTripsChanged: trip writes and clear reported; other keys ignored"); }

// 5. Quota full during migration: old data kept, no marker, retried and completed after space is freed.
{ const ls = seed({ [STOPS]: [colosseo, trevi, rialto] }); ls.limit = ls.used() + 50; const S = tab(ls);
  const r = S.migrate({ nameFor });
  ok(!r.ok && r.reason === "full" && ls.m.get(LAYOUT) === undefined && ls.m.has(STOPS) && !ls.m.has(T("first")), "quota full in migration: reason full, nothing written, old list kept");
  ls.limit = Infinity; const r2 = S.migrate({ nameFor });
  ok(r2.ran && S.loadTrip("first").stops.length === 3, "quota full in migration: completes on the next load"); }

// 6. Quota full on a normal save: reported, last good copy kept, other trips unaffected.
{ const ls = new FakeStorage(); const S = tab(ls);
  const { trip } = S.createTrip("Big"); S.saveStops(trip, [colosseo]);
  const { trip: small } = S.createTrip("Small");
  ls.limit = ls.used() + 10;
  const r = S.saveStops(trip, [colosseo, trevi, rialto]);
  ok(!r.ok && r.reason === "full" && S.loadTrip(trip.id).stops.length === 1, "quota full on save: reason full, last good copy kept");
  ok(S.updateTrip(small, { name: "Sm" }).ok && S.loadTrip(small.id).name === "Sm", "quota full: a small change to another trip still saves");
  ls.limit = 0; const c = S.createTrip("New");
  ok(!c.ok && c.reason === "full" && c.trip.id && c.trip.name === "New", "quota full: createTrip still returns the trip for in-memory use"); }

// 7. Corrupt data: left untouched, never deleted, never crashes.
{ const ls = seed({ [STOPS]: "{broken" }); const S = tab(ls);
  ok(S.migrate({ nameFor }).reason === "unreadable" && ls.m.get(STOPS) === "{broken" && !ls.m.has(LAYOUT), "corrupt old list: unreadable, untouched, not marked done");
  ls.m.set(T("zz"), "{nope"); ls.m.set(T("yy"), JSON.stringify({ id: "other", stops: [] })); ls.m.set(T("xx"), "[1,2]");
  ls.m.set(T("ww"), JSON.stringify({ id: "ww", name: { evil: 1 }, created: "x", stops: "no" }));
  const list = S.listTrips();
  ok(list.length === 1 && list[0].id === "ww" && list[0].name === "" && list[0].created === 0 && list[0].stops.length === 0, "corrupt trip records skipped; wrong-typed fields made safe");
  ok(ls.m.has(T("zz")) && ls.m.has(T("yy")) && ls.m.has(T("xx")), "corrupt trip records are not deleted");
  ls.m.set(STOPS, JSON.stringify({ not: "a list" })); const r = S.migrate({ nameFor: () => { throw new Error("x"); } });
  ok(r.ok && r.ran && !ls.m.has(T("first")), "old list of the wrong shape: no trip, marked done; a throwing nameFor doesn't crash");
  allRemoved.push(...ls.removed); }

// 8. Bad ids: never used as a key.
{ const ls = seed({ [T("ok-1")]: { id: "ok-1", name: "x", stops: [] } }); const S = tab(ls);
  const bad = ["../x", "", "A", "a b", "x".repeat(41), null, undefined, 5, {}, "ok-1/../y"];
  ok(bad.every((id) => S.loadTrip(id) === null), "bad ids: loadTrip returns null");
  ok(bad.every((id) => S.deleteTrip(id) === false) && ls.removed.length === 0, "bad ids: deleteTrip refuses and removes nothing");
  ok(S.saveStops({ id: "../x" }, []).reason === "bad" && S.restoreTrip(null).reason === "bad" && S.updateTrip(undefined, {}).reason === "bad", "bad trips: save, update and restore say bad, never throw");
  ok(S.loadTrip("ok-1")?.name === "x" && ls.m.size === 1, "a good id still loads; nothing extra written"); }

// 9. Delete the last trip, then undo.
{ const ls = seed({ [STOPS]: [colosseo] }); const S = tab(ls); S.migrate({ nameFor });
  const kept = S.loadTrip("first");
  ok(S.deleteTrip("first") && S.listTrips().length === 0 && S.deleteTrip("first") === true, "delete last trip: list empty; deleting again is fine");
  ok(S.migrate({ nameFor }).ran === false && S.listTrips().length === 0 && ls.m.has(STOPS), "delete last trip: the migrated list does not come back; old key kept");
  ok(S.restoreTrip(kept).ok && S.loadTrip("first")?.name === kept.name && S.loadTrip("first").stops.length === 1, "undo: same id, name and stops");
  ok(!("readOnly" in JSON.parse(ls.m.get(T("first")))), "undo: readOnly is not stored");
  const { trip: empty } = S.createTrip("Empty"); S.deleteTrip(empty.id);
  ok(S.restoreTrip(empty).ok && S.loadTrip(empty.id)?.name === "Empty", "undo works for an empty trip");
  allRemoved.push(...ls.removed); }

// 10. The reverted feature's italy-itinerary-trips: only trips with new stops are imported; the key is kept.
{ const oldVal = JSON.stringify([{ name: "Copy", stops: [colosseo] }, { name: "Summer", stops: [colosseo, rialto] }, "junk", null, { name: 7, stops: [trevi] }]);
  const ls = seed({ [STOPS]: [colosseo], [OLD]: oldVal }); const S = tab(ls); const r = S.migrate({ nameFor });
  ok(r.made.join() === "first,old2,old5", "old trips: Copy skipped, Summer and the nameless one imported");
  const s = S.loadTrip("old2");
  ok(s.name === "Summer" && s.importedFrom === OLD && S.loadTrip("old5").name === "", "old trips: name kept (or empty), marked importedFrom");
  ok(ls.m.get(OLD) === oldVal, "old trips key left exactly as it was");
  ls.m.delete(LAYOUT); S.migrate({ nameFor }); ok(S.listTrips().length === 3, "old trips: a rerun makes no duplicates");
  const ls2 = seed({ [OLD]: { trips: [{ name: "Obj", stops: [rialto] }] } }); const S2 = tab(ls2);
  ok(S2.migrate({ nameFor }).made.join() === "old1", "old trips: the { trips: [...] } shape is read too");
  const ls3 = seed({ [STOPS]: [colosseo], [OLD]: "{broken" }); const S3 = tab(ls3); const r3 = S3.migrate({ nameFor });
  ok(r3.ok && r3.made.join() === "first" && ls3.m.get(OLD) === "{broken", "old trips unreadable: nothing imported, no error, key untouched");
  allRemoved.push(...ls.removed, ...ls2.removed, ...ls3.removed); }

// 11. Blocked storage (private mode): nothing throws, the app can work in memory.
{ const ls = seed({ [STOPS]: [colosseo] }); ls.blocked = true; const S = tab(ls);
  let threw = false, out = {};
  try {
    out = { m: S.migrate({ nameFor }), l: S.listTrips(), t: S.loadTrip("first"), c: S.createTrip("Mem"),
      d: S.deleteTrip("first"), n: S.loadTripsNotice(), sn: S.saveTripsNotice(true) };
    out.s = S.saveStops(out.c.trip, [colosseo]); out.u = S.updateTrip(out.c.trip, { name: "y" }); out.r = S.restoreTrip(out.c.trip);
  } catch { threw = true; }
  ok(!threw, "blocked storage: no function throws");
  ok(out.m.reason === "unavailable" && out.l.length === 0 && out.t === null && out.d === false, "blocked storage: migrate unavailable, empty list, no trip");
  ok(!out.c.ok && out.c.reason === "unavailable" && out.c.trip.name === "Mem" && out.s.reason === "unavailable", "blocked storage: createTrip gives an in-memory trip; saves say unavailable"); }

// 12. A trip written by newer code opens read-only and is never overwritten.
{ const ls = seed({ [T("new1")]: { v: 99, id: "new1", name: "n", stops: [colosseo], future: 1 } }); const S = tab(ls);
  const t = S.loadTrip("new1"); const before = ls.m.get(T("new1"));
  ok(t.readOnly === true && S.saveStops(t, []).reason === "newer" && S.updateTrip(t, { name: "z" }).reason === "newer", "newer format: read-only, saves say newer");
  ok(ls.m.get(T("new1")) === before && S.listTrips()[0].stops.length === 1, "newer format: stored record unchanged, still listed");
  const { trip } = S.createTrip("Mine"); ls.m.set(T(trip.id), JSON.stringify({ ...trip, v: 2 }));
  ok(S.saveStops(trip, [colosseo]).reason === "newer" && JSON.parse(ls.m.get(T(trip.id))).v === 2, "newer code wrote the trip after we opened it: our save refuses"); }

// 13. Unknown fields survive a save; updateTrip changes only allowed fields; names are cut to 80.
{ const ls = seed({ [T("k1")]: { v: 1, id: "k1", name: "k", created: 5, stops: [{ ...colosseo, placeId: "P", day: "2027-03-11" }], stays: [1], later: true } });
  const S = tab(ls); const k = S.loadTrip("k1"); S.saveStops(k, k.stops);
  const back = JSON.parse(ls.m.get(T("k1")));
  ok(back.stays && back.later && back.stops[0].placeId === "P" && back.stops[0].day === "2027-03-11" && back.created === 5, "unknown and Phase 1 fields survive a save");
  S.updateTrip(k, { name: "x".repeat(200), startDate: "2027-03-10", id: "evil", stops: [], v: 50, created: 1 });
  const u = JSON.parse(ls.m.get(T("k1")));
  ok(u.name.length === 80 && u.startDate === "2027-03-10" && u.id === "k1" && u.stops.length === 1 && u.v === 1 && u.created === 5, "updateTrip: only allowed fields change; name cut to 80");
  ok(S.createTrip("y".repeat(100)).trip.name.length === 80 && S.createTrip().trip.name === "", "createTrip: name cut to 80; no name is empty"); }

// 14. List order, notice flag, ids.
{ const ls = new FakeStorage(); const S = tab(ls);
  const a = S.createTrip("A").trip, b = S.createTrip("B").trip; S.saveStops(a, [colosseo]);
  const list = S.listTrips();
  ok(list.map((t) => t.name).join() === "A,B" && list[0].stops.length === 1 && Object.keys(list[0]).sort().join() === "created,endDate,id,name,startDate,stops,updated", "listTrips: newest updated first, with stops");
  ok(S.loadTripsNotice() === false && S.saveTripsNotice(true) && S.loadTripsNotice() === true, "notice flag: off until Got it, then on");
  ok(/^[a-z0-9-]{1,40}$/.test(S.newId()) && S.newId() !== S.newId() && a.id !== b.id, "newId: valid trip id, different each time"); }

// 15. The Google key and the voice flags are unchanged by the trips layout.
{ const ls = seed({ [STOPS]: [colosseo] }); const S = tab(ls);
  ok(S.saveGoogleKey(" k ") && S.loadGoogleKey() === "k" && S.saveVoiceOn(true) && S.loadVoiceOn() && S.saveMicOk(true) && S.loadMicOk(), "Google key and voice flags work as before");
  ok(S.loadStops === undefined && Object.keys(S).every((k) => k !== "saveOldList"), "the old single-list API (loadStops, saveStops(array)) is gone"); }

// 16. An old tab after the deploy keeps writing the single list: not shown in trips, never destroyed.
{ const ls = seed({ [STOPS]: [colosseo] }); const S = tab(ls); S.migrate({ nameFor });
  ls.m.set(STOPS, JSON.stringify([colosseo, rialto]));   // the old app's save
  S.saveStops(S.loadTrip("first"), [colosseo, trevi]); S.migrate({ nameFor });
  ok(S.loadTrip("first").stops.map((s) => s.id).join() === "a,b" && JSON.parse(ls.m.get(STOPS)).length === 2, "old tab after deploy: its edit stays in the old key, the trip is untouched");
  allRemoved.push(...ls.removed); }

// 17. Phase 1 fields: good values survive load and save; a bad value drops that field, never the stop.
{ const good = { ...colosseo, day: "2027-03-10", time: "10:00", keepDay: true, placeId: "ChIJ123", source: "google",
    located: 1_700_000_000_000, country: "IT", area: "Monti", osmHours: "Mo-Su 09:00-19:00", visitMin: 90 };
  const bad = { ...trevi, day: "2027-02-30", time: "10:00", keepDay: "yes", placeId: 7, source: "x".repeat(50),
    located: "now", country: "Italy", area: "", osmHours: { a: 1 } };
  const badTime = { ...rialto, day: "2027-03-12", time: "25:00" };
  const noDayTime = { ...rialto, id: "d", time: "09:30" };
  const ls = seed({ [T("p1")]: { v: 1, id: "p1", name: "P", startDate: "2027-03-10", endDate: "March",
    days: [{ date: "2027-03-10", city: "Roma" }, { date: "10/03/2027", city: "Roma" }, { date: "2027-03-11" }, null, "x"],
    stays: [{ city: "Roma", name: "Hotel Raphael", formatted: "Largo Febo 2", lat: 41.9, lng: 12.47, source: "google", placeId: "H1" },
      { city: "Roma", name: "Nowhere", lat: "x", lng: 1 }, { name: "No city", lat: 1, lng: 1 }],
    stops: [good, bad, badTime, noDayTime] } });
  const S = tab(ls); const t = S.loadTrip("p1");
  const [g, b, bt, nd] = t.stops;
  ok(t.stops.length === 4 && ["day", "time", "keepDay", "placeId", "source", "located", "country", "area", "osmHours", "visitMin"].every((k) => g[k] === good[k]), "phase 1 stop fields: good values load as stored");
  ok(["day", "time", "keepDay", "placeId", "source", "located", "country", "area", "osmHours"].every((k) => !(k in b)) && b.name === "Trevi Fountain" && b.lat === trevi.lat, "phase 1 stop fields: bad values dropped, the stop kept");
  ok(bt.day === "2027-03-12" && !("time" in bt) && !("time" in nd) && !("day" in nd), "a bad time, or a time without a day, is dropped; the day stays");
  ok(t.startDate === "2027-03-10" && !("endDate" in t) && t.days.length === 1 && t.days[0].city === "Roma", "trip dates and days: bad entries left out on load");
  ok(t.stays.length === 1 && t.stays[0].name === "Hotel Raphael" && t.stays[0].placeId === "H1", "stays: a hotel without a city or with bad coordinates is left out");
  ok(S.saveStops(t, [...t.stops, { ...trevi, id: "e", day: "2027-3-1", time: "7:00" }]).ok, "save with the new fields works");
  const back = JSON.parse(ls.m.get(T("p1")));
  ok(back.stops[0].time === "10:00" && back.stops[0].keepDay === true && back.stops[0].placeId === "ChIJ123" && !("day" in back.stops[4]) && !("time" in back.stops[4]), "saveStops: fields survive, bad ones are not written");
  ok(back.endDate === "March" && back.days.length === 5, "saveStops does not rewrite the trip's other fields (only the next update does)");

  S.updateTrip(t, { startDate: "2027-03-11", endDate: "2027-13-01", days: [{ date: "2027-03-11", city: "Roma" }, { date: "bad", city: "Roma" }],
    stays: [{ city: "Roma", name: "Hotel Raphael", lat: 41.9, lng: 12.47, source: "google", located: 5 }, { city: "Roma", lat: 200, lng: 0 }] });
  let u = JSON.parse(ls.m.get(T("p1")));
  ok(u.startDate === "2027-03-11" && u.endDate === "March" && u.days.length === 1 && u.days[0].date === "2027-03-11", "updateTrip: good dates and days saved; a bad date is ignored, bad days left out");
  ok(u.stays.length === 1 && u.stays[0].formatted === "" && u.stays[0].located === 5, "updateTrip: stays checked (bad hotel left out, missing text made empty)");
  S.updateTrip(t, { days: "nope", stays: { a: 1 }, endDate: 5 });
  u = JSON.parse(ls.m.get(T("p1")));
  ok(u.days.length === 1 && u.stays.length === 1 && u.endDate === "March", "updateTrip: days or stays of the wrong type are ignored, not wiped");
  S.updateTrip(t, { startDate: null, endDate: "", days: null, stays: null });
  u = JSON.parse(ls.m.get(T("p1")));
  ok(!("startDate" in u) && !("endDate" in u) && !("days" in u) && !("stays" in u) && u.v === 1 && u.stops.length === 5, "updateTrip: null or empty clears dates, days and stays; format stays v: 1; stops untouched");
  allRemoved.push(...ls.removed); }

ok(!allRemoved.includes(STOPS) && !allRemoved.includes(OLD), "across every case: italy-itinerary-stops and italy-itinerary-trips are never removed");
done();
