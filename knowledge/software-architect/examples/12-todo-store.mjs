// The To do list's saved fields (store.js: trip.todos, trip.todoHidden) and todo.js's pure part, in Node. No browser, no network.
// Hostile inputs: wrong types, huge lists, repeated ids, "__proto__", control characters, unknown fields. Also: the old code
// (store.js before this change, from git) keeps the new fields when it saves, the size stays inside the account's 512 KB per
// trip, sync uploads them as they are, and book-ahead suggestions come only from the sourced tables.
// Decision: docs/decisions.md 2026-12-10 "To do list".
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { ok, done, ROOT } from "../../_tools/app.mjs";

const require = createRequire(import.meta.url);
const Todo = require(ROOT + "todo.js"), Budget = require(ROOT + "budget.js"), Ideas = require(ROOT + "ideas.js");
const J = (x) => JSON.stringify(x);
const KEY = (id) => "italy-itinerary-trip:" + id;

function storeFrom(src) {
  const m = new Map();
  const ls = { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
  const S = vm.runInContext(src + "\n;Store", vm.createContext({ localStorage: ls, window: {} }));
  return { S, m, put: (id, extra = {}, raw) => m.set(KEY(id), raw ?? J({ v: 1, id, name: "Trip", created: 1, updated: 1, stops: [], ...extra })),
    stored: (id) => JSON.parse(m.get(KEY(id))) };
}
const { S: Store, put, stored } = storeFrom(readFileSync(ROOT + "store.js", "utf8"));
const item = (id, extra = {}) => ({ id, text: "Item " + id, group: "mine", done: false, created: 1, ...extra });

// ---- old trips: nothing new appears ----
{ put("old");
  const t = Store.loadTrip("old");
  ok(!("todos" in t) && !("todoHidden" in t), "a trip saved before To do loads with no todos and no todoHidden");
  ok(Store.saveStops(t, []).ok && !("todos" in stored("old")) && stored("old").v === 1, "saving it adds neither; still v: 1"); }

// ---- todos on load ----
{ const load = (todos) => { put("t", { todos }); return Store.loadTrip("t").todos; };
  ok(J(load([item("a1", { done: true, from: "gen:bank" })])) === J([{ id: "a1", text: "Item a1", group: "mine", done: true, created: 1, from: "gen:bank" }]),
    "a good item is kept as it is");
  const got = load([
    item("b1", { group: "packing" }), item("b1", { text: "repeat id" }), item("BAD"), item("x".repeat(25)), { ...item("c1"), id: 5 },
    item("d1", { text: "" }), item("d2", { text: "  \n\t " }), item("d3", { text: 42 }), null, "text", ["x"],
    item("e1", { group: "someday", done: "yes", created: -5, from: "wd:Q1", extra: "<b>x</b>", __proto__: { polluted: 1 } }),
    item("f1", { text: "a\u0000b\nc d" + " ".repeat(10) }), item("g1", { text: "y".repeat(5000) }), item("h1", { text: "😀".repeat(150) }),
  ]);
  ok(J(got.map((x) => x.id)) === J(["b1", "e1", "f1", "g1", "h1"]), "bad ids, repeated ids, empty or non-text items and non-objects are left out: " + got.map((x) => x.id));
  const e1 = got.find((x) => x.id === "e1");
  ok(J(e1) === J({ id: "e1", text: "Item e1", group: "mine", done: false, created: 0 }),
    "unknown group -> mine, done not true -> false, bad created -> 0, a bad from and unknown fields dropped");
  ok(got.find((x) => x.id === "f1").text === "a b c d", "control characters and line separators become spaces, ends trimmed");
  ok(got.find((x) => x.id === "g1").text.length === 200, "text is cut to 200 characters");
  const h = got.find((x) => x.id === "h1").text;
  ok(h.length <= 200 && !/[\uD800-\uDBFF]$/.test(h) && J(h) === `"${h}"`, "a cut never leaves half an emoji");
  ok(({}).polluted === undefined, "nothing polluted");
  for (const bad of ["list", 3, { 0: item("z1"), length: 1 }, null]) {
    put("t", { todos: bad });
    ok(!("todos" in Store.loadTrip("t")), `todos ${J(bad)}: not a list, absent`);
  }
  ok(!("todos" in (put("t", { todos: [] }), Store.loadTrip("t"))), "an empty list reads as absent");
  const many = Array.from({ length: 400 }, (_, i) => item("i" + i));
  const kept = load(many);
  ok(kept.length === 200 && kept[0].id === "i0" && kept[199].id === "i199" && Store.TODO_MAX === 200 && Todo.MAX === Store.TODO_MAX,
    "over 200: the first 200 kept, in order (store.js and todo.js agree on the cap)");
  const t0 = Date.now(), huge = load([...Array.from({ length: 200000 }, () => null), ...many]);
  ok(huge === undefined && Date.now() - t0 < 2000, `a 200,000-entry list starting with junk: only the first 2,000 entries are read, none good, absent (${Date.now() - t0} ms)`); }

// ---- todoHidden on load ----
{ const load = (todoHidden) => { put("h", { todoHidden }); return Store.loadTrip("h").todoHidden; };
  ok(J(load(["gen:bank", "book:colosseum", "gen:bank", "x:y", "gen:", "GEN:bank", "book:colosseum ", 7, null, "__proto__"])) ===
    J(["gen:bank", "book:colosseum"]), "known shapes kept once each; anything else left out");
  ok(load(Array.from({ length: 300 }, (_, i) => "gen:n" + i)).length === 100, "the newest 100 kept"); }

// ---- the same rules on the way in (updateTrip) ----
{ put("u", { name: "Roma", budget: { travelers: 2, items: {} }, interests: ["art"] });
  const t = Store.loadTrip("u");
  ok(Store.updateTrip(t, { todos: [item("a1"), item("a1"), { ...item("b1"), evil: 1 }] }).ok && J(stored("u").todos.map((x) => x.id)) === J(["a1", "b1"]) &&
    stored("u").todos.every((x) => Object.keys(x).join() === "id,text,group,done,created"), "updateTrip cleans the list (repeat and unknown field gone)");
  ok(Store.updateTrip(t, { todos: "x" }).ok && stored("u").todos.length === 2, "a value that is not a list is ignored");
  ok(Store.updateTrip(t, { todoHidden: ["gen:bank"] }).ok && J(stored("u").todoHidden) === J(["gen:bank"]), "todoHidden saved");
  ok(Store.updateTrip(t, { todos: [] }).ok && !("todos" in stored("u")) && Store.updateTrip(t, { todoHidden: null }).ok && !("todoHidden" in stored("u")),
    "an empty list or null clears");
  ok(stored("u").name === "Roma" && stored("u").budget.travelers === 2 && J(stored("u").interests) === J(["art"]) && stored("u").v === 1,
    "other fields untouched; still v: 1"); }

// ---- old code (store.js at HEAD, before this change) keeps the field ----
{ let oldSrc = null;
  try { oldSrc = execFileSync("git", ["-C", ROOT, "show", "HEAD:store.js"], { encoding: "utf8" }); } catch { /* not a git checkout */ }
  if (oldSrc && !oldSrc.includes("todoHidden")) {
    const old = storeFrom(oldSrc), list = [item("a1", { from: "gen:bank" }), item("b1", { done: true })];
    old.put("o", { todos: list, todoHidden: ["gen:pack-id"] });
    const t = old.S.loadTrip("o");
    ok(J(t.todos) === J(list), "old code loads the trip with todos as they are");
    ok(old.S.saveStops(t, [{ id: "s1", name: "Colosseo", city: "Roma", lat: 41.89, lng: 12.49, added: 1 }]).ok &&
      old.S.updateTrip(t, { name: "Rome", todos: [] }).ok, "old code saves stops and a rename (and its updateTrip ignores todos)");
    ok(J(old.stored("o").todos) === J(list) && J(old.stored("o").todoHidden) === J(["gen:pack-id"]) && old.stored("o").v === 1,
      "the todos survive old code's saves: the format stays v: 1");
  } else console.log("SKIP old-code check: HEAD store.js not available or already has the field"); }

// ---- size: a full list stays inside the account's 512 KB per trip ----
{ const worst = Array.from({ length: 200 }, (_, i) => ({ id: Store.newId() + i, text: "語".repeat(200), group: "packing", done: true,
    created: Date.now(), from: "book:" + "a".repeat(30) }));
  put("big", { todos: worst, todoHidden: Array.from({ length: 100 }, (_, i) => "gen:" + "n".repeat(26) + i) });
  const bytes = Buffer.byteLength(J({ todos: Store.loadTrip("big").todos, todoHidden: Store.loadTrip("big").todoHidden }));
  ok(bytes < 160 * 1024, `200 items of 200 three-byte characters plus 100 hidden ids: ${(bytes / 1024).toFixed(0)} KB; with the migration's "about 300 KB" for every other list at its cap, still under 512 KB`);
  const plain = Buffer.byteLength(J(Array.from({ length: 200 }, (_, i) => ({ id: Store.newId(), text: "Book the train from Roma to Firenze", group: "mine", done: false, created: Date.now() }))));
  ok(plain < 30 * 1024, `200 ordinary items: ${(plain / 1024).toFixed(0)} KB`); }

// ---- sync: the record uploaded and the record received keep the fields, cleaned ----
{ put("s", { todos: [item("a1", { from: "book:uffizi" }), { ...item("b1"), x: 1 }], todoHidden: ["gen:bank"] });
  const rec = Store.exportTrip("s");
  ok(J(rec.todos.map((x) => x.id)) === J(["a1", "b1"]) && !("x" in rec.todos[1]) && J(rec.todoHidden) === J(["gen:bank"]),
    "exportTrip (what sync uploads) carries todos and todoHidden, cleaned");
  ok(Store.applyRemote({ ...rec, id: "r", todos: [...rec.todos, item("c1", { text: "<img src=x onerror=alert(1)>" }), { id: "zz" }] }).ok &&
    stored("r").todos.length === 3 && stored("r").todos[2].text === "<img src=x onerror=alert(1)>",
    "applyRemote (what sync downloads) cleans them as on load; markup stays plain text (the page escapes it)"); }

// ---- todo.js: suggestions ----
const opts = { book: Ideas.BOOK_AHEAD, sights: Budget.TABLE.sights };
const s = (name, lat, lng, extra = {}) => ({ id: name, name, city: "X", lat, lng, added: 1, ...extra });
{ const trip = { stops: [s("Colosseo", 41.8902, 12.4922), s("Roman Forum", 41.8925, 12.4853), s("Musei Vaticani", 41.9065, 12.4536),
    s("Galleria degli Uffizi", 43.7678, 11.2553), s("Galleria Borghese", 41.9142, 12.4921), s("Cenacolo Vinciano", 45.4659, 9.1709),
    s("Pantheon", 41.8986, 12.4769), s("Louvre", 48.8606, 2.3376), s("Colosseum Pizza", 40.7, -74.0)] };
  const keys = Todo.bookKeysFor(trip.stops, opts).map((x) => x.key + "=" + x.stop.name);
  ok(J(keys) === J(["colosseum=Colosseo", "vatican=Musei Vaticani", "uffizi=Galleria degli Uffizi", "borghese=Galleria Borghese"]),
    "book ahead: Colosseum once (Forum is the same ticket), Vatican, Uffizi by budget.js names near the sight, Borghese by English name: " + keys.join(", "));
  ok(!keys.some((k) => /lastSupper|pantheon|louvre|Cenacolo|Pantheon|Louvre/.test(k)),
    "no rule invented: Last Supper, Pantheon and Louvre have prices but no sourced book-ahead entry, so nothing");
  ok(!keys.some((k) => /Pizza/.test(k)), "a 'Colosseum' far from the sight is not the Colosseum");
  ok(Todo.bookKeysFor([s("Somewhere", 1, 1, { wikidata: "Q10285" })], opts)[0]?.key === "colosseum", "a stop with the Colosseum's Wikidata id matches");
  ok(Todo.bookKeysFor(trip.stops, { book: [], sights: Budget.TABLE.sights }).length === 0, "without ideas.js's table: no book-ahead suggestions at all");
  const all = Todo.suggestions(trip, opts);
  ok(all.length === 4 + Todo.GENERIC.length && all.every((x) => /^(gen|book):[a-z0-9-]{1,30}$/.test(x.id)), `${all.length} suggestions, every id in the shape store.js keeps`);
  const t2 = { ...trip, todos: [item("k1", { from: "gen:bank" })], todoHidden: ["book:vatican", "gen:pack-id"] };
  const left = Todo.pending(t2, opts).map((x) => x.id);
  ok(!left.includes("gen:bank") && !left.includes("book:vatican") && !left.includes("gen:pack-id") && left.length === all.length - 3,
    "pending leaves out what was kept and what was removed (removed never comes back)");
  ok(Todo.pending({ stops: [] }, opts).length === Todo.GENERIC.length, "a trip with no stops gets the generic starter list only"); }

// ---- todo.js: progress and days to go ----
ok(J(Todo.progress([{ done: true }, { done: false }, { done: true }])) === J({ done: 2, total: 3 }) && J(Todo.progress(undefined)) === J({ done: 0, total: 0 }), "progress counts");
ok(Todo.daysToGo("2027-03-03", "2026-12-09") === 84 && Todo.daysToGo("2026-12-09", "2026-12-09") === 0 && Todo.daysToGo("2026-12-01", "2026-12-09") === -8 &&
  Todo.daysToGo(undefined, "2026-12-09") === null && Todo.daysToGo("2027-03-31", "2027-03-27") === 4, "days to go (84 for Mar 3 from Dec 9; across a clock change too)");

done();
