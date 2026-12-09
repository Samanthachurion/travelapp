// Tests the saved fields the Ideas feature adds (store.js), in Node: trip.interests, trip.hiddenIdeas, stop.wikidata and
// stop.source "wikidata". Hostile and edge inputs: wrong types, huge arrays, "__proto__", Q ids with leading zeros.
// No browser, no network. Design: docs/design/ideas/ (data.md 6.3 and 7.1, travel.md 1, ux.md 1.1 and 2);
// decision: docs/decisions.md 2026-12-09 "Ideas: saved fields".
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { ok, done, ROOT } from "../../_tools/app.mjs";

const Planner = createRequire(import.meta.url)(ROOT + "planner.js");
const J = (x) => JSON.stringify(x);
const m = new Map();
const ls = { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => (m.has(k) ? m.get(k) : null),
  setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
const ctx = vm.createContext({ localStorage: ls, window: {} });
const Store = vm.runInContext(readFileSync(ROOT + "store.js", "utf8") + "\n;Store", ctx);
const KEY = (id) => "italy-itinerary-trip:" + id;
const put = (id, extra = {}, raw) => m.set(KEY(id), raw ?? J({ v: 1, id, name: "Trip", created: 1, updated: 1, stops: [], ...extra }));
const stored = (id) => JSON.parse(m.get(KEY(id)));
let n = 0;
const stop = (name, extra = {}) => ({ id: "s" + ++n, name, city: "Roma", lat: 41.9 + n / 1000, lng: 12.49, added: n, ...extra });

// ---- the interest keys are Chiara's eleven (travel.md section 1) ----
{ const table = readFileSync(ROOT + "docs/design/ideas/travel.md", "utf8").split("## 1. Interest list")[1].split("\n## ")[0];
  const keys = [...table.matchAll(/^\| `([a-z]+)` \|/gm)].map((x) => x[1]);
  ok(J(Store.INTERESTS) === J(keys) && keys.length === 11 && Object.isFrozen(Store.INTERESTS),
    `Store.INTERESTS is the eleven keys of travel.md, in its order, frozen (${keys.join(", ")})`); }

// ---- old trips are untouched ----
{ const old = { v: 1, id: "old", name: "Italy", created: 1, updated: 1, stops: [stop("Colosseo", { source: "google", placeId: "P1" })] };
  put("old", {}, J(old));
  const t = Store.loadTrip("old");
  ok(!("interests" in t) && !("hiddenIdeas" in t) && !("wikidata" in t.stops[0]), "a trip saved before Ideas loads with no new fields (interests absent = never asked)");
  ok(Store.saveStops(t, t.stops).ok && !("interests" in stored("old")) && !("hiddenIdeas" in stored("old")) && stored("old").v === 1,
    "saving it adds no new fields; still v: 1"); }

// ---- trip.interests on load ----
{ const load = (interests) => { put("i", { interests }); return Store.loadTrip("i").interests; };
  ok(J(load([])) === "[]", "[] is kept: the owner skipped (the card is not shown again)");
  ok(J(load(["art", "history"])) === J(["art", "history"]), "known keys are kept in the order given");
  ok(J(load(["art", "art", "food", "__proto__", "constructor", "toString", 1, null, {}, ["history"], "History", " history", "history", "kids"])) ===
    J(["art", "history", "kids"]), "unknown keys, other types, wrong case, spaces, nested arrays and repeats are left out");
  ok(J(load(["food"])) === "[]", "a list with only unknown keys (newer code) reads as skipped, not as never asked");
  for (const bad of ["history", 3, true, { 0: "art", length: 1 }, { art: true }, null]) {
    put("i", { interests: bad });
    ok(!("interests" in Store.loadTrip("i")), `interests ${J(bad)}: not a list, read as never asked`);
  }
  const huge = Array.from({ length: 200000 }, (_, i) => (i % 2 ? "art" : "x" + i));
  ok(J(load(huge)) === J(["art"]), "a 200,000-entry list cleans to one key"); }

// ---- trip.hiddenIdeas on load ----
{ const load = (hiddenIdeas) => { put("h", { hiddenIdeas }); return Store.loadTrip("h").hiddenIdeas; };
  ok(J(load(["wd:Q10285", "wd:Q1", "wd:Q1234567890123"])) === J(["wd:Q10285", "wd:Q1", "wd:Q1234567890123"]), "good ids are kept, 1 to 13 digits");
  ok(J(load(["wd:Q0", "wd:Q01", "wd:Q007", "wd:Q12345678901234", "Q42", "wd:q42", "WD:Q42", "wd:Q42 ", " wd:Q42", "wd:Q4\n2", "wd:Q42x",
    "wd:", "wd:Q", "wd:Q-1", "wd:Q4.2", "wd:Q١٢", 42, null, {}, ["wd:Q42"], "__proto__"])) === undefined,
    "bad ids (leading zeros, Q0, 14 digits, no prefix, case, spaces, other digits, other types, nested) are left out; none left: absent");
  ok(J(load(["wd:Q1", "wd:Q2", "wd:Q1", "wd:Q3", "wd:Q2"])) === J(["wd:Q1", "wd:Q3", "wd:Q2"]), "a repeat keeps its newest place (newest last)");
  const many = Array.from({ length: 600 }, (_, i) => "wd:Q" + (i + 1));
  const got = load(many);
  ok(got.length === 500 && got[0] === "wd:Q101" && got[499] === "wd:Q600", "over 500: the newest 500 kept, oldest dropped, order kept");
  const t0 = Date.now(), big = load([...Array.from({ length: 300000 }, () => "wd:Q7"), ...many]);
  ok(big.length === 500 && big[499] === "wd:Q600" && Date.now() - t0 < 2000, `a 300,600-entry list: 500 kept, read in ${Date.now() - t0} ms`);
  for (const bad of ["wd:Q1", { 0: "wd:Q1" }, 5, null, []]) {
    put("h", { hiddenIdeas: bad });
    ok(!("hiddenIdeas" in Store.loadTrip("h")), `hiddenIdeas ${J(bad)}: absent`);
  } }

// ---- stop.wikidata and stop.source on load ----
{ const goods = ["Q42", "Q1", "Q1234567890123"];
  const bads = ["Q042", "Q0", "Q00", "q42", "Q", "Q-1", "Q4.2", "wd:Q42", " Q42", "Q42 ", "Q12345678901234", "", 42, true, null, ["Q42"], { toString: () => "Q42" }];
  put("w", { stops: [...goods.map((w) => stop("Good", { wikidata: w })), ...bads.map((w) => stop("Bad", { wikidata: w }))] });
  const st = Store.loadTrip("w").stops;
  ok(st.length === goods.length + bads.length, "no stop is dropped for a bad wikidata");
  ok(J(st.slice(0, 3).map((s) => s.wikidata)) === J(goods), "Q ids with 1 to 13 digits and no leading zero are kept");
  ok(st.slice(3).every((s) => !("wikidata" in s)), "leading zeros, Q0, lower case, the wd: prefix, spaces, 14 digits, numbers, [\"Q42\"] (would pass a bare regex) are dropped");
  put("src", { stops: [stop("Idea", { source: "wikidata", wikidata: "Q10285" }), stop("Future", { source: "satellite" }), stop("Long", { source: "x".repeat(21) }),
    stop("Num", { source: 7 })] });
  const s2 = Store.loadTrip("src").stops;
  ok(s2[0].source === "wikidata" && s2[0].wikidata === "Q10285", 'source "wikidata" is kept with its id');
  ok(s2[1].source === "satellite" && !("source" in s2[2]) && !("source" in s2[3]),
    "any short source string is kept (newer code survives an older tab); over 20 characters or not a string: dropped"); }

// ---- the same rules on the way in: updateTrip and saveStops ----
{ put("u", { name: "Roma", budget: { travelers: 2, items: {} }, stops: [stop("Colosseo")] });
  const t = Store.loadTrip("u");
  ok(Store.updateTrip(t, { interests: ["art", "food", "art", "history"] }).ok && J(stored("u").interests) === J(["art", "history"]) && stored("u").v === 1,
    "updateTrip(trip, { interests }) cleans and saves, like budget; still v: 1");
  ok(Store.updateTrip(t, { interests: [] }).ok && J(stored("u").interests) === "[]", "updateTrip(trip, { interests: [] }) saves Skip");
  ok(Store.updateTrip(t, { interests: "art" }).ok && J(stored("u").interests) === "[]", "a value that is not a list is ignored (the saved one stays)");
  ok(Store.updateTrip(t, { interests: null }).ok && !("interests" in stored("u")), "null clears: back to never asked (the question shows again)");
  ok(Store.updateTrip(t, { hiddenIdeas: ["wd:Q10285"] }).ok && Store.updateTrip(Store.loadTrip("u"), { hiddenIdeas: [...Store.loadTrip("u").hiddenIdeas, "wd:Q1", "wd:Q01"] }).ok &&
    J(stored("u").hiddenIdeas) === J(["wd:Q10285", "wd:Q1"]), "hide: the whole list with the new id last; a bad id is left out");
  const back = Store.loadTrip("u").hiddenIdeas.filter((x) => x !== "wd:Q10285");
  ok(Store.updateTrip(t, { hiddenIdeas: back }).ok && J(stored("u").hiddenIdeas) === J(["wd:Q1"]), "bring back: the list without it");
  ok(Store.updateTrip(t, { hiddenIdeas: [] }).ok && !("hiddenIdeas" in stored("u")), "an empty list clears (absent when empty)");
  ok(Store.updateTrip(t, { hiddenIdeas: Array.from({ length: 700 }, (_, i) => "wd:Q" + (i + 1)) }).ok && stored("u").hiddenIdeas.length === 500 &&
    stored("u").hiddenIdeas[0] === "wd:Q201", "over 500 on the way in: the newest 500 saved");
  ok(Store.updateTrip(t, { hiddenIdeas: "wd:Q5" }).ok && stored("u").hiddenIdeas.length === 500 && Store.updateTrip(t, { hiddenIdeas: null }).ok &&
    !("hiddenIdeas" in stored("u")), "not a list: ignored; null clears");
  ok(stored("u").name === "Roma" && stored("u").budget.travelers === 2 && stored("u").stops.length === 1, "other trip fields are untouched");
  ok(Store.saveStops(t, [stop("Pantheon", { source: "wikidata", wikidata: "Q99309" }), stop("Bad", { wikidata: "Q099" })],
    { interests: ["kids", "zoo"], hiddenIdeas: ["wd:Q2"] }).ok &&
    stored("u").stops[0].wikidata === "Q99309" && stored("u").stops[0].source === "wikidata" && !("wikidata" in stored("u").stops[1]) &&
    J(stored("u").interests) === J(["kids"]) && J(stored("u").hiddenIdeas) === J(["wd:Q2"]),
    "saveStops(trip, stops, { interests, hiddenIdeas }): stops and both fields in one write, each cleaned"); }

// ---- a newer tab's values survive an older tab's save ----
{ put("f", { interests: ["art", "food"], stops: [stop("Duomo", { source: "photo", wikidata: "Q18068" })] });
  const t = Store.loadTrip("f");
  ok(J(t.interests) === J(["art"]), "in memory, an unknown interest is left out...");
  ok(Store.saveStops(t, t.stops).ok && J(stored("f").interests) === J(["art", "food"]) && stored("f").stops[0].source === "photo",
    "...but a stops save writes only what it changes, so the stored list keeps it"); }

// ---- prototype pollution and a newer format ----
{ put("p", {}, '{"v":1,"id":"p","name":"","stops":[],"interests":["__proto__","art"],"hiddenIdeas":["__proto__","wd:Q1"],"__proto__":{"polluted":1}}');
  const t = Store.loadTrip("p");
  ok(J(t.interests) === J(["art"]) && J(t.hiddenIdeas) === J(["wd:Q1"]) && ({}).polluted === undefined && vm.runInContext("({}).polluted", ctx) === undefined,
    "\"__proto__\" in the lists or as a key: left out, nothing polluted");
  const patch = JSON.parse('{"__proto__":{"interests":["art"]},"hiddenIdeas":["wd:Q3"]}');
  ok(Store.updateTrip(t, patch).ok && J(stored("p").interests) === J(["__proto__", "art"]) && J(stored("p").hiddenIdeas) === J(["wd:Q3"]),
    "a patch's own \"__proto__\" key is not a field: interests untouched, hiddenIdeas saved");
  put("v2", { v: 2 });
  const r = Store.updateTrip(Store.loadTrip("v2"), { interests: ["art"] });
  ok(!r.ok && r.reason === "newer" && !("interests" in stored("v2")), "a trip from newer code is read-only: nothing written"); }

// ---- the merge paths keep stop.wikidata ----
{ const c = stop("Colosseo", { lat: 41.8902, lng: 12.4922, placeId: "PC" });
  const d = stop("Colosseo - Parco archeologico", { lat: 41.8903, lng: 12.4923, source: "wikidata", wikidata: "Q10285" });
  const s = Planner.suggest({}, [c, d]).find((x) => x.kind === "duplicate");
  const merge = s?.options.find((o) => o.id === "merge");
  const r = merge && Planner.applySuggestion({}, [c, d], s, "merge");
  ok(merge?.apply.keep === c.id && r?.ok && r.stops.length === 1 && r.stops[0].wikidata === "Q10285" && r.stops[0].placeId === "PC",
    "merge: the kept stop (with the place id) takes the other's Wikidata id, so the idea does not come back");
  const e = { ...d, id: "s-e", wikidata: "Q1" }, c2 = { ...c, id: "s-c", wikidata: "Q10285" };
  const s2 = Planner.suggest({}, [c2, e]).find((x) => x.kind === "duplicate");
  ok(Planner.applySuggestion({}, [c2, e], s2, "merge").stops[0].wikidata === "Q10285", "...and keeps its own when it has one");
  const u = Planner.unifyCities({}, [stop("Trevi", { wikidata: "Q186579" }), stop("Pantheon", { city: "Rome", lat: 41.8986, lng: 12.4769, wikidata: "Q99309" }),
    stop("Navona", { lat: 41.8992, lng: 12.4731 })]);
  ok(u.stops.every((x) => x.city === "Roma") && u.stops[1].wikidata === "Q99309", "one-city-one-name renames keep wikidata"); }

// ---- storage full: a trip save drops the photo and idea caches and tries once more ----
{ const mm = new Map(), LIMIT = 200000;   // a small origin quota, counted in characters like Chromium (keys plus values)
  const used = () => [...mm].reduce((a, [k, v]) => a + k.length + v.length, 0);
  const full = () => Object.assign(new Error("full"), { name: "QuotaExceededError", code: 22 });
  const store = { get length() { return mm.size; }, key: (i) => [...mm.keys()][i] ?? null, getItem: (k) => (mm.has(k) ? mm.get(k) : null),
    setItem: (k, v) => { v = String(v); if (used() - (mm.has(k) ? k.length + mm.get(k).length : 0) + k.length + v.length > LIMIT) throw full(); mm.set(k, v); },
    removeItem: (k) => mm.delete(k) };
  const S = vm.runInContext(readFileSync(ROOT + "store.js", "utf8") + "\n;Store", vm.createContext({ localStorage: store, window: {} }));
  const src = (f) => readFileSync(ROOT + f, "utf8").match(/const KEY = "([^"]+)"/)[1];
  ok(src("photos.js") === "itinerary-photos-v1" && src("ideas.js") === "itinerary-ideas-v1", "the cache keys store.js drops are the ones photos.js and ideas.js use");
  const fill = () => { mm.set("itinerary-photos-v1", "p".repeat(90000)); mm.set("itinerary-ideas-v1", "i".repeat(80000)); };
  mm.set("italy-itinerary-trip:big", J({ v: 1, id: "big", name: "Trip", created: 1, updated: 1, stops: [] })); fill();
  mm.set("italy-itinerary-voice-name", "x");
  const t = S.loadTrip("big"), many = Array.from({ length: 120 }, (_, i) => stop("Place " + i, { note: "n".repeat(200), wikidata: "Q" + (i + 1) }));
  const r = S.saveStops(t, many);
  ok(r.ok && S.loadTrip("big").stops.length === 120 && !mm.has("itinerary-photos-v1") && !mm.has("itinerary-ideas-v1") && mm.get("italy-itinerary-voice-name") === "x",
    `storage full: the trip is saved after both caches are dropped; other keys stay (${used()} of ${LIMIT} characters used)`);
  mm.set("itinerary-photos-v1", "p".repeat(50000)); mm.set("itinerary-ideas-v1", "i".repeat(50000));
  ok(S.updateTrip(S.loadTrip("big"), { interests: ["art"] }).ok && mm.has("itinerary-photos-v1") && mm.has("itinerary-ideas-v1"),
    "a save that fits leaves the caches alone");
  mm.clear(); mm.set("filler", "f".repeat(LIMIT - 100));
  const c = S.createTrip("New");
  ok(!c.ok && c.reason === "full" && mm.has("filler"), "full with no cache to drop: { ok:false, reason:\"full\" } after one retry, nothing else removed");
  mm.clear(); fill(); mm.set("filler", "f".repeat(LIMIT - 170000 - 60));
  ok(!S.saveVoiceName("a".repeat(500)) && mm.has("itinerary-photos-v1"), "a write that is not a trip never drops the caches"); }

// ---- size ----
{ const worst = J({ interests: Store.INTERESTS, hiddenIdeas: Array.from({ length: 500 }, (_, i) => "wd:Q" + (1234567890123 - i)) }).length;
  ok(worst < 11000, `size: the largest interests and hiddenIdeas a trip can hold is ${worst} characters`); }

done();
