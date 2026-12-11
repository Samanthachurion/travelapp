// Ticket type from a Wikipedia short description: Photos.cachedInfo (photos.js) + Budget.ticketFromDesc (budget.js) + the app.js rule that
// uses them (ownType / guessType / budgetStops, cut out of app.js, so the shipped code is what runs). Stubbed fetch and localStorage: no network.
//
// The Verona descriptions are REAL: fixtures/verona-shortdesc.json, recorded 2026-12-10 live through the orchestrator (see its _provenance).
// The Commons answer and the page image names are stubbed. The stubbed shape follows the documented MediaWiki response (formatversion=2).
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { ok, done, grab } from "../../_tools/app.mjs";
const req = createRequire(import.meta.url);
const Photos = req("../../../photos.js"), Budget = req("../../../budget.js");

const realNow = Date.now.bind(Date);
let clock = realNow();
Date.now = () => clock;

// ---- 1. the word rules ----
const T = (d) => Budget.ticketFromDesc(d);
const rules = [
  ["House museum in Verona, Italy", "museum"], ["Art gallery", "museum"], ["Museum in a former church", "museum"], ["Museum of fine arts", "museum"],
  ["Roman amphitheatre in Verona, Italy", "monument"], ["Ancient Roman amphitheater", "monument"], ["Medieval castle", "monument"], ["Archaeological site in Greece", "monument"],
  ["Roman mausoleum", "monument"], ["Ruins of a fortress", "monument"], ["Clock tower in Venice", "monument"], ["Palace in Turin", "monument"],
  ["Roman temple, later church", "church"], ["Church in Verona", "church"], ["Gothic cathedral", "church"], ["Hindu temple in Bali", "church"], ["Former abbey", "church"],
  ["City gate", "park"], ["Street", "park"], ["Ancient Roman gate in Verona, northern Italy", "park"], ["Square in front of St Peter's Basilica", "park"], ["Cathedral square in Milan", "park"],
  ["Fountain in Rome", "park"], ["Bridge over the Adige", "park"], ["Public garden", "park"], ["Equestrian statue", "park"], ["Piazza in Florence", "park"],
  ["Roman gate near the arena", "park"], ["Gates of the old city", "park"], ["CHURCHES in Rome", "church"], ["Café Museo", null],
];
for (const [d, want] of rules) ok(T(d) === want, `rule: ${JSON.stringify(d)} -> ${want}`);
for (const d of ["Roman temple", "Medieval house in Verona", "Car park", "Theme park in Florida", "Botanical garden", "Archaeological park in Italy", "Palace and museum",
  "Park and castle", "Italian restaurant", "", "   ", "asdf qwerty", "Parkour gym", "Gateshead", "Museumstrasse", "in front of the basilica", "Hotel in Verona"]) ok(T(d) === null, `unclear -> null: ${JSON.stringify(d)}`);
// hostile values: never throw, never anything outside the four types
const types = new Set([null, "museum", "church", "monument", "park"]);
const hostile = ["<script>alert(1)</script> museum", "<img src=x onerror=alert(1)>", "__proto__", "constructor", "toString", "museum".repeat(100000), "a ".repeat(100000) + "museum",
  "(".repeat(50000), "\u0000‮ museum", "$&$1 museum", "museum\n\nchurch", "[object Object]", "((((a+)+)+)+)+$ park", "ｍｕｓｅｕｍ", "MÜSEUM"];
const t0 = realNow();
for (const d of hostile) { let r; try { r = T(d); } catch (e) { r = "THREW " + e.message; } ok(types.has(r), `hostile ${JSON.stringify(String(d).slice(0, 24))}... -> ${r}`); }
ok(realNow() - t0 < 1000, `hostile values are quick (${realNow() - t0} ms)`);
for (const d of [undefined, null, 5, NaN, {}, [], ["museum"], { toString: () => "museum" }, true, Symbol("x")]) ok(T(d) === null, `not a string -> null: ${typeof d}`);
ok(T("<b>museum</b>") === "museum" && T("Museum, also called church") === null, "markup is only words (the result is a type name, never the text)");
ok(Object.keys(Budget.TABLE.ticketWords).sort().join() === [...Budget.TICKETS].sort().join(), "Budget.TABLE.ticketWords (next to ticketTypes) has exactly the four types");

// ---- 2. photos.js: pageprops in the same request, cache shapes ----
let calls = [], pagesBy = {}, status = 200;
const json = (body, st = 200) => ({ ok: st < 400, status: st, json: async () => body });
const TH = "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/";
const fileInfo = (name) => ({ title: "File:" + name, imageinfo: [{ thumburl: `${TH}${name}/250px-${name}`, thumbwidth: 250, thumbheight: 333, responsiveUrls: { 2: `${TH}${name}/500px-${name}` },
  url: `https://upload.wikimedia.org/wikipedia/commons/a/ab/${name}`, width: 3000, height: 4000, mime: "image/jpeg",
  extmetadata: { Artist: { value: "Jane Doe" }, LicenseShortName: { value: "CC BY-SA 4.0" }, License: { value: "cc-by-sa-4.0" } } }] });
globalThis.fetch = async (url) => {
  const u = new URL(url); calls.push(u);
  if (status !== 200) return json({}, status);
  if (u.host === "commons.wikimedia.org") {
    const names = u.searchParams.get("titles").split("|").map((x) => x.replace(/^File:/, ""));
    return json({ query: { pages: names.map((n) => fileInfo(n.replace(/ /g, "_"))) } });
  }
  const g = u.searchParams.get("generator"), pages = pagesBy[u.host.split(".")[0] + ":" + g] ?? pagesBy[g];
  return json(pages ? { batchcomplete: true, query: { pages } } : { batchcomplete: true });
};
let ls = {};
globalThis.localStorage = { getItem: (k) => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: (k) => { delete ls[k]; } };
Object.defineProperty(globalThis, "navigator", { value: { onLine: true, language: "en-US" }, configurable: true });
const fresh = () => { calls = []; pagesBy = {}; status = 200; ls = {}; Photos.reset(true); };

// The owner's Verona stops (and the Lamberti tower); none has stop.ticket (pasted list / plain geocode). Answers come from the recorded fixture.
const FX = JSON.parse(readFileSync(new URL("./fixtures/verona-shortdesc.json", import.meta.url), "utf8"));
const rec = (lang, asked) => FX[lang].find((x) => x.asked === asked);
const at = { city: "Verona", country: "IT" };
const VERONA = [
  { id: "v1", name: "Porta Borsari", lat: 45.4413, lng: 10.9945, en: "Porta Borsari", want: "park", price: "free" },
  // "Portoni Borsari Verona" against the real title "Porta Borsari, Verona": Photos._score is 0.6667, which passes the 0.66 geosearch
  // threshold, so it gets the gate's article (it is the gate) and shows Free. Decision 2026-12-10: the threshold stays.
  { id: "v2", name: "Portoni Borsari Verona", lat: 45.4413, lng: 10.9945, en: "Porta Borsari", want: "park", price: "free" },
  // "Juliet's House" is missing on en.wikipedia; it.wikipedia has the article but NO short description (only wikibase_item): no type, no price.
  { id: "v3", name: "Casa di Giulietta", lat: 45.4421, lng: 10.9983, it: "Casa di Giulietta", want: null, price: "none" },
  { id: "v4", name: "Porta Leoni", lat: 45.4367, lng: 10.9993, en: "Porta Leoni", want: "park", price: "free" },
  { id: "v5", name: "Arena di Verona", lat: 45.4390, lng: 10.9943, en: "Arena di Verona", want: "monument", price: "paid" },
  { id: "v6", name: "Torre dei Lamberti", lat: 45.4434, lng: 10.9987, en: "Torre dei Lamberti", want: "monument", price: "paid" },
  // A name that really does not fit the article nearby (score 0, below 0.66): the real scoring chooses no article, so no description and no price.
  { id: "v7", name: "Casa Rossa Milano", lat: 45.4413, lng: 10.9945, en: "Porta Borsari", want: null, price: "none" },
].map((s) => ({ ...at, ...s }));
const page = (s, extra = {}) => { const r = rec(s.en ? "en" : "it", s.en || s.it); return { pageid: 1, ns: 0, title: r.title, index: 1, pageimage: "Pic_" + s.id + ".jpg", pageprops: r.pageprops, ...extra }; };

// the request: pageprops asked for in the SAME request as before, same number of requests
fresh();
const v1 = VERONA[0];
pagesBy.geosearch = [page(v1)];
let p = await Photos.lookup(v1, { lang: "en" });
const q = calls[0].searchParams;
ok(calls.length === 2 && calls[0].host === "en.wikipedia.org" && calls[1].host === "commons.wikimedia.org", "same two requests as before (one geosearch, one Commons): 2 calls");
ok(q.get("prop") === "pageimages|coordinates|pageprops" && q.get("ppprop") === "wikibase-shortdesc|wikibase_item", "geosearch asks for pageprops: wikibase-shortdesc and wikibase_item");
ok(p && p.url.endsWith("Pic_v1.jpg/250px-Pic_v1.jpg"), "the photo is the same as before");
ok(JSON.stringify(Photos.cachedInfo(v1)) === JSON.stringify({ desc: "Ancient Roman gate in Verona, northern Italy", qid: "Q1063320" }), "cachedInfo: desc and qid of the chosen article");
ok(Photos.cached(v1) === p, "cached(stop) unchanged: same object, sync");
calls = [];
Photos.cachedInfo(v1); Photos.cached(v1); await Photos.lookup(v1);
ok(calls.length === 0, "cachedInfo and a cache hit make no request");
ok(Photos.cachedInfo({ name: "Nowhere", lat: 1, lng: 1 }) === null && Photos.cachedInfo(null) === null && Photos.cachedInfo({}) === null, "cachedInfo: null for an unknown stop, null, or no name");
Photos.flush();
const saved = JSON.parse(ls[Photos.KEY]);
ok(Object.values(saved.items).every((e) => typeof e.d === "string" && typeof e.q === "string") && saved.v === 1, "saved entry: same key and version, plus d and q (strings)");
Photos.reset(); // memory only, storage kept
ok(Photos.cachedInfo(v1)?.desc === "Ancient Roman gate in Verona, northern Italy" && Photos.cachedInfo(v1).qid === "Q1063320", "after a reload: read back from localStorage");

// by-title path (no coordinates) also asks for pageprops
fresh();
const noPoint = { id: "x", name: "Porta Borsari", city: "Verona", country: "IT" };
pagesBy.search = [page(v1)];
await Photos.lookup(noPoint, { lang: "en" });
ok(calls[0].searchParams.get("generator") === "search" && calls[0].searchParams.get("ppprop") === "wikibase-shortdesc|wikibase_item", "title search asks for pageprops too");
ok(calls.length === 2 && Photos.cachedInfo(noPoint)?.qid === "Q1063320", "title search: still 2 requests, info cached");
ok(calls.every((u) => !/Verona|ChIJ/.test(u.searchParams.get("ppprop") || "")) && [...calls[0].searchParams.keys()].every((k) => !/trip|stop|id$/i.test(k) || k === "pageids"), "nothing new is sent: only the name and city that were already sent");

// hostile descriptions and ids from the network, and a page with no pageprops
fresh();
const hs = { id: "h", name: "Porta Borsari", city: "Verona", lat: 45.4413, lng: 10.9945 };
pagesBy.geosearch = [page(v1, { pageprops: { "wikibase-shortdesc": "<img src=x onerror=alert(1)>Roman <b>gate</b> &lt;script&gt; " + "x".repeat(500), wikibase_item: "Q1" } })];
await Photos.lookup(hs, { lang: "en" });
let inf = Photos.cachedInfo(hs);
ok(inf && inf.desc.length <= 140 && !/[<>]/.test(inf.desc), `hostile desc: plain text, <= 140 chars (${inf?.desc.length}), no angle brackets`);
for (const bad of ["Q0", "q12", "Q12345678901234", "Q1; DROP", "<Q1>", 12, null, "", "Q01"]) {
  fresh(); pagesBy.geosearch = [page(v1, { pageprops: { "wikibase-shortdesc": "Roman gate", wikibase_item: bad } })];
  await Photos.lookup(hs, { lang: "en" });
  ok(Photos.cachedInfo(hs)?.qid === "", `bad Q id ${JSON.stringify(bad)} -> dropped, desc kept`);
}
for (const props of [undefined, {}, { "wikibase-shortdesc": 5 }, { "wikibase-shortdesc": { a: 1 } }, "text"]) {
  fresh(); pagesBy.geosearch = [page(v1, { pageprops: props })];
  p = await Photos.lookup(hs, { lang: "en" });
  ok(p && Photos.cachedInfo(hs) === null, `pageprops ${JSON.stringify(props)} -> photo still found, info null`);
}
// the chosen page: a second, worse-ranked article must not lend its description
fresh();
pagesBy.geosearch = [{ ...page(VERONA[3], { index: 2, pageimage: "Other.jpg", title: "Porta Borsari station" }) }, page(v1, { index: 1 })];
await Photos.lookup(hs, { lang: "en" });
ok(Photos.cachedInfo(hs)?.desc === "Ancient Roman gate in Verona, northern Italy", "the description is the chosen (best matching) article's");
// a match without a usable photo still keeps the description (a negative photo entry can carry info)
fresh();
pagesBy.geosearch = [page(v1)];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url) => { const u = new URL(url); if (u.host === "commons.wikimedia.org") return json({ query: { pages: [{ title: "File:Pic_v1.jpg", missing: true }] } }); return realFetch(url); };
p = await Photos.lookup(hs, { lang: "en" });
globalThis.fetch = realFetch;
ok(p === null && Photos.cachedInfo(hs)?.desc === "Ancient Roman gate in Verona, northern Italy", "no free photo: cached() is null, the description is kept");

// the old cache shape: entries saved before d and q existed
fresh();
const oldEntry = { t: clock - 3 * 864e5, c: { u: "thumb/a/ab/Pic_v1.jpg/250px-Pic_v1.jpg", x: 1, w: 250, h: 333, b: 1, c: "Jane Doe", l: "CC BY-SA 4.0", g: "Pic_v1.jpg" } };
const key = "n:porta borsari|45.441,10.995";
ls[Photos.KEY] = JSON.stringify({ v: 1, items: { [key]: oldEntry, "n:none|1.000,1.000": { t: clock, c: null } } });
ok(Photos.cached(hs)?.credit === "Jane Doe" && Photos.cachedInfo(hs) === null, "old entry: loads, photo shows, cachedInfo is null (no throw)");
ok(Photos.cached({ name: "None", lat: 1, lng: 1 }) === null, "old negative entry: loads");
pagesBy.geosearch = [page(v1)];
calls = [];
p = await Photos.lookup(hs, { lang: "en" });
ok(calls.length === 2 && Photos.cachedInfo(hs)?.desc === "Ancient Roman gate in Verona, northern Italy", "old entry: one normal lookup (2 requests, the same two) adds the description; after that none");
calls = []; await Photos.lookup(hs); ok(calls.length === 0, "then a cache hit: 0 requests");
// the refresh fails: the old photo stays
fresh();
ls[Photos.KEY] = JSON.stringify({ v: 1, items: { [key]: oldEntry } });
status = 500; p = await Photos.lookup(hs, { lang: "en" }); status = 200;
ok(p?.credit === "Jane Doe" && Photos.cachedInfo(hs) === null, "old entry + failing refresh: photo kept, nothing broken");
// tampered storage
for (const bad of [{ d: 5 }, { d: "x".repeat(141) }, { d: "<b>x</b>" }, { d: "ok", q: "Q0" }, { d: "ok\u0000" }, { d: { a: 1 } }]) {
  fresh();
  ls[Photos.KEY] = JSON.stringify({ v: 1, items: { [key]: { ...oldEntry, ...bad } } });
  ok(Photos.cached(hs)?.credit === "Jane Doe" && Photos.cachedInfo(hs) === null, `tampered ${JSON.stringify(bad).slice(0, 30)} -> info ignored, photo kept`);
}
fresh();
ls[Photos.KEY] = JSON.stringify({ v: 1, items: { [key]: { ...oldEntry, d: "Roman gate", q: "Q42" } } });
ok(JSON.stringify(Photos.cachedInfo(hs)) === JSON.stringify({ desc: "Roman gate", qid: "Q42" }), "a good new-shape entry reads back");

// ---- 3. app.js: what the rows and the Budget view use ----
const code = grab("const ownType = ", "function readTickets");
const TICKET_TYPES = { museum: "typeMuseum", church: "typeChurch", monument: "typeMonument", park: "typePark" };
const mkApp = (stops) => vm.runInNewContext(`${code}; ({ ownType, guessType, budgetStops, wantsDesc })`, { stops, TICKET_TYPES, Photos, Budget, Object, console });
fresh();
for (const s of VERONA) {
  pagesBy.geosearch = [page(s)];
  await Photos.lookup(s, { lang: "en" });
}
const app = mkApp(VERONA);
const eff = app.budgetStops();
for (const s of VERONA) ok((eff.find((x) => x.id === s.id).ticket ?? null) === s.want, `${s.name}: type from the description -> ${s.want}`);
ok(VERONA.every((s) => s.ticket === undefined), "the saved stops are not changed (nothing saved)");
const trip = { id: "t", name: "Verona", stops: VERONA };
const B = Budget.compute(trip, eff), freeIds = new Set(B.cities.flatMap((c) => c.free)), paid = new Set(B.lines.filter((l) => l.kind === "stop" && l.unit?.amount > 0).map((l) => l.stopId));
// The By city row shows "Free" only for a stop in c.free that has a known type (readTickets); unknown stops are in c.free too (Budget lists them as "free entry").
const rowFree = (s) => freeIds.has(s.id) && !!app.guessType(s);
for (const s of VERONA) ok(s.price === "free" ? rowFree(s) && !paid.has(s.id) : s.price === "paid" ? paid.has(s.id) && !freeIds.has(s.id) : !paid.has(s.id) && !rowFree(s),
  `${s.name}: ${{ free: "row shows Free", paid: "row has a price", none: "no price in the row (as before)" }[s.price]}`);
const B0 = Budget.compute(trip, VERONA);
ok(!B0.lines.some((l) => l.kind === "stop"), "without the description (HEAD behaviour): no ticket lines, so no price in any row");
ok(JSON.stringify(Budget.compute(trip, app.budgetStops())) === JSON.stringify(B), "the By city rows and the Budget view call the same budgetStops(): the same numbers");
// her choice and the search's choice win
const chosen = [{ ...VERONA[0], ticket: "museum" }, { ...VERONA[4], ticket: "church" }];
const app2 = mkApp(chosen), e2 = app2.budgetStops();
ok(e2[0].ticket === "museum" && e2[1].ticket === "church", "stop.ticket set by the search or by her is never overwritten by the description");
ok(app2.wantsDesc(chosen[0]) === false && app.wantsDesc(VERONA[0]) === false, "a stop that has a type does not ask for the description again");
const unknown = { id: "u", name: "Somewhere", city: "Verona", lat: 45.5, lng: 11 };
ok(mkApp([unknown]).wantsDesc(unknown) === true && mkApp([unknown]).budgetStops()[0] === unknown, "no description: the stop passes through untouched and still wants one");
for (const bad of ["constructor", "__proto__", "toString", "<b>", 5, null, {}]) ok(mkApp([{ ...unknown, ticket: bad }]).ownType({ ticket: bad }) === null, `ticket ${JSON.stringify(bad)} is not a type`);
// the page no longer needs Photos: a stub without cachedInfo (the QA harness) must not break pricing
const noInfo = vm.runInNewContext(`${code}; ({ budgetStops })`, { stops: VERONA, TICKET_TYPES, Photos: { cached: () => null }, Budget, Object, console });
ok(noInfo.budgetStops().length === VERONA.length && noInfo.budgetStops().every((s) => s.ticket === undefined), "Photos without cachedInfo: no throw, no guess");
ok(Object.isFrozen(Photos.cachedInfo(VERONA[0])), "cachedInfo result is frozen");
ok(JSON.stringify(Object.keys(Photos).sort()) === JSON.stringify(["CAP", "KEY", "_freeLicence", "_norm", "_plain", "_score", "_tokens", "cached", "cachedFile", "cachedInfo", "creditText", "flush", "fromFiles", "lookup", "reset"]), "Photos' public API: one new function, cachedInfo");

// ---- 4. the recorded answers ----
fresh();
const byId = Object.fromEntries(VERONA.map((s) => [s.id, s]));
const typeOf = (s) => mkApp(VERONA).budgetStops().find((x) => x.id === s.id).ticket ?? null;
for (const s of VERONA) { pagesBy.geosearch = [page(s)]; await Photos.lookup(s, { lang: "en" }); }
ok(Photos.cachedInfo(byId.v5)?.desc === "Ancient Roman amphitheater in Verona, Italy" && Photos.cachedInfo(byId.v5).qid === "Q641556", "recorded: Arena di Verona -> 'Ancient Roman amphitheater in Verona, Italy', Q641556");
ok(typeOf(byId.v5) === "monument" && typeOf(byId.v6) === "monument", "recorded: Arena and Torre dei Lamberti ('Medieval tower in Verona, Italy') -> monument");
ok(Photos._score("Porta Borsari, Verona", "Portoni Borsari Verona") >= 0.66 && typeOf(byId.v2) === "park", "recorded title 'Porta Borsari, Verona' scores 0.6667 for 'Portoni Borsari Verona': the gate's article is chosen, so Free");
ok(Photos._score("Porta Borsari, Verona", "Casa Rossa Milano") < 0.66 && Photos.cachedInfo(byId.v7) === null && typeOf(byId.v7) === null, "a name that does not match (score below 0.66) chooses no article: no info, no type, no price");
ok(typeOf(byId.v1) === "park" && typeOf(byId.v4) === "park", "recorded: Porta Borsari ('Ancient Roman gate...') and Porta Leoni ('City gate in Verona, Italy') -> park, so Free");
ok(Photos.cachedInfo(byId.v6)?.qid === "Q1819804" && Photos.cachedInfo(byId.v4)?.qid === "Q3908725", "recorded: Q ids kept");
// the it.wikipedia shape: pageprops with only wikibase_item
pagesBy.geosearch = [page(byId.v3)];
let threw = null, r3;
try { r3 = await Photos.lookup(byId.v3, { lang: "en" }); } catch (e) { threw = e; }
ok(!threw && r3 !== undefined, "it.wikipedia page (only wikibase_item): no error, photo lookup works");
ok(JSON.stringify(Photos.cachedInfo(byId.v3)) === JSON.stringify({ desc: "", qid: "Q3661293" }), "it.wikipedia page: qid kept, desc empty");
ok(typeOf(byId.v3) === null && Budget.ticketFromDesc(Photos.cachedInfo(byId.v3).desc) === null, "it.wikipedia page: no description -> null, no ticket, no price");
ok(rec("en", "Juliet's House").missing === true, "recorded: 'Juliet's House' is missing on en.wikipedia");
done();
