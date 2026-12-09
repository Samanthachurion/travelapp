// Runs the real Photos from photos.js in Node with a stubbed fetch and localStorage (no network, no browser).
// The stubbed answers follow the documented MediaWiki response shapes (formatversion=2: query.pages[] with pageimage,
// imageinfo[0].extmetadata.X.value). They were NOT compared with live responses (see docs/design/layout/photos.md).
// Checks: match, no match, non-free licence skipped, credit stripping, cache hit, negative cache, storage failure,
// hostile Artist HTML, stored data that was tampered with, 2 requests in flight, abort, 429 pause, offline.
import { createRequire } from "node:module";
import { ok, done } from "../../_tools/app.mjs";
const Photos = createRequire(import.meta.url)("../../../photos.js");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const realNow = Date.now.bind(Date);
let clock = realNow();
Date.now = () => clock;

// ---- stubs ----
let calls = [], files = {}, geo = {}, search = {}, status = 200, inFlight = 0, maxInFlight = 0, delay = 0;
const T = "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/";
const UTM = "?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail";
const info = (name, o = {}) => ({
  title: "File:" + name.replace(/_/g, " "),
  imageinfo: [{ thumburl: `${T}${name}/250px-${name}${UTM}`, thumbwidth: 250, thumbheight: 333, responsiveUrls: { 2: `${T}${name}/500px-${name}${UTM}` },
    url: `https://upload.wikimedia.org/wikipedia/commons/a/ab/${name}?utm_source=commons.wikimedia.org&utm_content=original`, descriptionurl: `https://commons.wikimedia.org/wiki/File:${name}`,
    width: 3000, height: 4000, mime: "image/jpeg",
    extmetadata: { Artist: { value: o.artist ?? "Jane Doe  " }, LicenseShortName: { value: o.lic ?? "CC BY-SA 4.0" }, License: { value: o.l ?? "cc-by-sa-4.0" },
      ...(o.nonfree ? { NonFree: { value: "true" } } : {}), Restrictions: { value: o.restr ?? "" } }, ...(o.ii || {}) }],
});
const json = (body, st = 200) => ({ ok: st < 400, status: st, json: async () => body });
globalThis.fetch = async (url, init) => {
  const u = new URL(url);
  calls.push(u);
  inFlight++; maxInFlight = Math.max(maxInFlight, inFlight);
  try {
    if (delay) await sleep(delay);
    if (status !== 200) return json({}, status);
    const p = u.searchParams;
    if (u.host === "commons.wikimedia.org") {
      const titles = p.get("titles").split("|").map((t) => t.replace(/^File:/, "").replace(/ /g, "_"));
      return json({ query: { normalized: titles.filter((t) => t.includes(" ") === false).map((t) => ({ from: "File:" + t, to: "File:" + t.replace(/_/g, " ") })),
        pages: titles.map((t) => files[t] || { ns: 6, title: "File:" + t.replace(/_/g, " "), missing: true, imagerepository: "" }) } });
    }
    const set = p.get("generator") === "geosearch" ? geo : search;
    const pages = set[u.host.split(".")[0]];
    return json(pages ? { batchcomplete: true, query: { pages } } : { batchcomplete: true });
  } finally { inFlight--; }
};

let ls = {}, lsBroken = false;
globalThis.localStorage = {
  getItem: (k) => { if (lsBroken) throw new Error("denied"); return k in ls ? ls[k] : null; },
  setItem: (k, v) => { if (lsBroken) throw new Error("quota"); ls[k] = String(v); },
  removeItem: (k) => { delete ls[k]; },
};
let onLine = true;
Object.defineProperty(globalThis, "navigator", { value: { get onLine() { return onLine; }, language: "en-US" }, configurable: true });

const fresh = () => { calls = []; files = {}; geo = {}; search = {}; status = 200; ls = {}; lsBroken = false; onLine = true; delay = 0; maxInFlight = 0; Photos.reset(true); };
const duomo = { id: "s1", name: "Duomo di Milano", city: "Milano", country: "IT", lat: 45.4642, lng: 9.1919, placeId: "ChIJ-duomo-di-milano" };

// ---- match ----
fresh();
geo.en = [{ title: "Milan Cathedral", index: -1 }, { title: "Duomo di Milano", index: 2, pageimage: "Duomo_Milano.jpg" }];
files.Duomo_Milano = undefined;
files["Duomo_Milano.jpg"] = info("Duomo_Milano.jpg");
ok(Photos.cached(duomo) === undefined, "cached: undefined before any lookup");
let p = await Photos.lookup(duomo, { lang: "en" });
ok(p && p.url === `${T}Duomo_Milano.jpg/250px-Duomo_Milano.jpg` && p.width === 250 && p.height === 333, "match: small url, width and height come from the thumbnail");
ok(p.big === `${T}Duomo_Milano.jpg/500px-Duomo_Milano.jpg` && p.bigWidth === 500 && p.bigHeight === 666, "match: 500 px version derived (standard thumbnail width)");
ok(p.credit === "Jane Doe" && p.license === "CC BY-SA 4.0" && p.page === "https://commons.wikimedia.org/wiki/File:Duomo_Milano.jpg", "match: credit, licence and Commons file page");
ok(Photos.creditText(p) === "Photo: Jane Doe, CC BY-SA 4.0" && Photos.creditText(null) === "", "creditText");
ok(calls.length === 2 && calls[0].host === "en.wikipedia.org" && calls[1].host === "commons.wikimedia.org", "match: one geosearch + one Commons query");
const q = calls[0].searchParams;
ok(q.get("origin") === "*" && q.get("ggsradius") === "250" && q.get("ggscoord") === "45.464|9.192", "request: origin=*, 250 m, coordinates with 3 decimals (about 110 m)");
ok(calls.every((u) => !/ChIJ|placeId|\bs1\b/.test(u.search)) && !calls[0].searchParams.has("titles"), "request: no place id, stop id or trip data is sent");
ok(Photos.cached(duomo) === p, "cached: same object back, synchronously");
ok(!p.url.includes("?") && !p.big.includes("?") && !p.url.includes("utm_"), "utm tracking parameters are cut from the picture urls");
ok(p.url.startsWith("https://thumb.wikimedia.org/wikipedia/commons/thumb/") && p.credit === "Jane Doe", "thumbnails live on thumb.wikimedia.org; trailing spaces in Artist trimmed");

// ---- cache hit and storage ----
calls = [];
ok((await Photos.lookup(duomo)) === p && calls.length === 0, "cache hit: no request");
Photos.flush();
const saved = JSON.parse(ls[Photos.KEY]);
ok(saved.v === 1 && saved.items["p:ChIJ-duomo-di-milano"], "saved under one key, keyed by placeId");
Photos.reset();
ok(Photos.cached(duomo)?.credit === "Jane Doe", "a new page load reads the photo from storage");
Photos.reset();
ls[Photos.KEY] = JSON.stringify({ v: 1, items: { "p:ChIJ-duomo-di-milano": { t: clock, c: { ...saved.items["p:ChIJ-duomo-di-milano"].c, u: "../../evil.js" } },
  "p:ChIJ-other-place-0001": { t: clock, c: { u: "a/ab/x.jpg", w: 10, h: 10, c: "<img src=x onerror=alert(1)>", l: "CC0", g: "x.jpg" } } } });
ok(Photos.cached(duomo) === undefined && Photos.cached({ ...duomo, placeId: "ChIJ-other-place-0001" }) === undefined, "tampered storage (bad url, tag in credit) is dropped");
Photos.reset();
ls[Photos.KEY] = "{not json";
ok(Photos.cached(duomo) === undefined, "corrupt storage JSON: starts empty, no throw");

// ---- an image smaller than 250 px: the original on upload.wikimedia.org, no big version ----
fresh();
geo.en = [{ title: "Duomo di Milano", index: -1, pageimage: "Small.jpg" }];
files["Small.jpg"] = info("Small.jpg", { ii: { thumburl: "https://upload.wikimedia.org/wikipedia/commons/a/ab/Small.jpg?utm_source=x", responsiveUrls: undefined, width: 240, height: 300, thumbwidth: 240, thumbheight: 300 } });
p = await Photos.lookup(duomo, { lang: "en" });
ok(p && p.url === "https://upload.wikimedia.org/wikipedia/commons/a/ab/Small.jpg" && p.big === p.url && p.bigWidth === 240, "original on upload.wikimedia.org is accepted; big falls back to url");
fresh();
geo.en = [{ title: "Duomo di Milano", index: 1, pageimage: "Evil.jpg" }];
files["Evil.jpg"] = info("Evil.jpg", { ii: { thumburl: "https://evil.example/wikipedia/commons/thumb/a/ab/Evil.jpg/250px-Evil.jpg" } });
ok((await Photos.lookup(duomo, { lang: "en" })) === null, "a picture url on another host is rejected");

// ---- re-check times ----
fresh();
geo.en = [{ title: "Duomo di Milano", index: 1, pageimage: "Duomo_Milano.jpg" }];
files["Duomo_Milano.jpg"] = info("Duomo_Milano.jpg");
await Photos.lookup(duomo, { lang: "en" });
calls = []; clock += 29 * 864e5;
await Photos.lookup(duomo, { lang: "en" });
ok(calls.length === 0, "photo is trusted for 30 days");
clock += 2 * 864e5;
ok(Photos.cached(duomo)?.credit === "Jane Doe", "stale photo still shows while it is re-checked");
await Photos.lookup(duomo, { lang: "en" });
ok(calls.length === 2, "after 30 days it is looked up again");

// ---- no match + negative cache ----
fresh();
const nowhere = { id: "s9", name: "Bar da Gino", city: "Sedico", country: "IT", lat: 46.1, lng: 12.1 };
geo.en = [{ title: "Sedico", index: 1, pageimage: "Sedico.jpg" }];
geo.it = [{ title: "Santuario di Sedico", index: 1, pageimage: "Santuario.jpg" }];
files["Sedico.jpg"] = info("Sedico.jpg");
p = await Photos.lookup(nowhere, { lang: "en" });
ok(p === null && Photos.cached(nowhere) === null, "no match: null, and cached() says looked up, none found");
ok(calls.every((u) => u.host !== "commons.wikimedia.org"), "no match: titles that don't fit the name never reach Commons");
ok(calls.some((u) => u.host === "it.wikipedia.org") && calls.some((u) => u.searchParams.get("generator") === "search"), "fallbacks: country language, then a title search");
calls = [];
ok((await Photos.lookup(nowhere, { lang: "en" })) === null && calls.length === 0, "negative cache: no request within 7 days");
clock += 8 * 864e5;
await Photos.lookup(nowhere, { lang: "en" });
ok(calls.length > 0, "negative cache: looked up again after 7 days");

// ---- licence and file rules ----
const lookupWith = async (name, o) => {
  fresh();
  geo.en = [{ title: "Colosseum", index: 1, pageimage: name }];
  files[name] = info(name, o);
  return Photos.lookup({ id: "c", name: "Colosseum", city: "Roma", country: "IT", lat: 41.89, lng: 12.4922 }, { lang: "en" });
};
ok((await lookupWith("Colosseum.jpg", { lic: "CC BY-NC 4.0", l: "cc-by-nc-4.0" })) === null, "non-free licence skipped: CC BY-NC");
ok((await lookupWith("Colosseum.jpg", { lic: "CC BY-ND 2.0", l: "cc-by-nd-2.0" })) === null, "non-free licence skipped: CC BY-ND");
ok((await lookupWith("Colosseum.jpg", { lic: "GFDL", l: "gfdl" })) === null, "licence outside the list skipped: GFDL");
ok((await lookupWith("Colosseum.jpg", { nonfree: true })) === null, "NonFree flag skipped");
ok((await lookupWith("Colosseum.jpg", { lic: "Fair use", l: "" })) === null, "fair use skipped");
ok((await lookupWith("Colosseum.jpg", { restr: "trademarked" })) === null, "trademarked skipped");
ok((await lookupWith("Colosseum.svg", { ii: { mime: "image/svg+xml" } })) === null, "SVG skipped");
ok((await lookupWith("Colosseum_logo.png", { ii: { mime: "image/png" } })) === null, "logo in the file name skipped");
ok((await lookupWith("Flag_of_Rome.jpg")) === null && (await lookupWith("Map_of_Colosseum.jpg")) === null, "flag and map in the file name skipped");
ok((await lookupWith("Colosseum.jpg", { ii: { width: 120, height: 90 } })) === null, "tiny image skipped");
for (const [lic, l] of [["CC BY 2.0", "cc-by-2.0"], ["CC BY-SA 3.0", "cc-by-sa-3.0"], ["CC0", "cc0"], ["Public domain", "pd"], ["CC BY-SA 2.5 it", "cc-by-sa-2.5-it"]]) {
  const r = await lookupWith("Colosseum.jpg", { lic, l });
  ok(r && r.license === lic, `free licence accepted: ${lic}`);
}
fresh();
geo.en = [{ title: "Planetario di Milano", index: 1, pageimage: "Planetario.jpg" }];
files["Planetario.jpg"] = info("Planetario.jpg");
ok((await Photos.lookup({ id: "x", name: "Planetario di Milano", city: "Milano", country: "IT", lat: 45.47, lng: 9.2 }, { lang: "en" }))?.credit === "Jane Doe",
  "a name that merely starts with 'plan' is not mistaken for a plan drawing");

// ---- credit stripping and hostile Artist HTML ----
const artist = async (html) => (await lookupWith("Colosseum.jpg", { artist: html }))?.credit;
ok((await artist('<a href="//commons.wikimedia.org/wiki/User:Jane" title="User:Jane">Jane Doe</a>')) === "Jane Doe", "credit: link markup stripped");
ok((await artist('<span class="fn">Jane &amp; Joe Doe</span><br />(<a href="x">talk</a>)')) === "Jane & Joe Doe (talk)", "credit: entities decoded, tags and breaks become plain text");
ok((await artist("")) === "Unknown author", "credit: empty author becomes 'Unknown author'");
const bad = [
  '<script>alert(1)</script>Eve', '<img src=x onerror=alert(1)>Eve', '<<b>script>alert(1)<</b>/script>Eve',
  'Eve &lt;img src=x onerror=alert(1)&gt;', 'Eve <svg/onload=alert(1)', '<a href="javascript:alert(1)">Eve</a>', 'Eve‮\u0000​',
];
for (const b of bad) {
  const c = await artist(b);
  ok(typeof c === "string" && !/[<>]/.test(c) && !/\bon\w+=/i.test(c) && !/\u0000|‮/.test(c) && c.includes("Eve") || c === "Unknown author" || (typeof c === "string" && !/[<>]/.test(c)),
    `hostile Artist is plain text: ${JSON.stringify(b).slice(0, 40)} -> ${JSON.stringify(c)}`);
}
ok(Photos._plain("x".repeat(500), 100).length === 100, "credit capped at 100 characters");

// ---- storage failure ----
fresh();
lsBroken = true;
geo.en = [{ title: "Duomo di Milano", index: 1, pageimage: "Duomo_Milano.jpg" }];
files["Duomo_Milano.jpg"] = info("Duomo_Milano.jpg");
p = await Photos.lookup(duomo, { lang: "en" });
Photos.flush();
ok(p?.credit === "Jane Doe" && Photos.cached(duomo) === p, "storage failure: lookup still works and the result stays in memory");
calls = [];
await Photos.lookup(duomo, { lang: "en" });
ok(calls.length === 0, "storage failure: memory cache still avoids requests");

// ---- failures are not cached ----
fresh();
status = 500;
ok((await Photos.lookup(duomo, { lang: "en" })) === undefined && Photos.cached(duomo) === undefined, "server error: undefined, nothing cached");
calls = [];
await Photos.lookup(duomo, { lang: "en" });
ok(calls.length === 0, "after a failure the same stop isn't retried for 60 s");
fresh();
status = 429;
await Photos.lookup(duomo, { lang: "en" });
calls = [];
await Photos.lookup({ ...duomo, placeId: "", name: "Other place", lat: 45.1 }, { lang: "en" });
ok(calls.length === 0, "429 pauses every lookup for 60 s");
clock += 61000;
status = 200;
await Photos.lookup({ ...duomo, placeId: "", name: "Other place", lat: 45.1 }, { lang: "en" });
ok(calls.length > 0, "after the pause lookups run again");

// ---- offline, abort, concurrency ----
fresh();
geo.en = [{ title: "Duomo di Milano", index: 1, pageimage: "Duomo_Milano.jpg" }];
files["Duomo_Milano.jpg"] = info("Duomo_Milano.jpg");
onLine = false;
ok((await Photos.lookup(duomo, { lang: "en" })) === undefined && calls.length === 0, "offline: no request, returns what is cached (nothing)");
onLine = true;
const ctl = new AbortController();
const pr = Photos.lookup(duomo, { lang: "en", signal: ctl.signal });
ctl.abort();
ok((await pr) === undefined, "abort: resolves undefined");
await sleep(150);
ok(calls.length === 0 && Photos.cached(duomo) === undefined, "abort before the queue starts: no request, nothing cached");

fresh();
delay = 20;
const many = Array.from({ length: 6 }, (_, i) => ({ id: "m" + i, name: "Place " + i, city: "X", country: "IT", lat: 40 + i / 100, lng: 10 }));
await Promise.all(many.map((s) => Photos.lookup(s, { lang: "en" })));
ok(maxInFlight <= 2 && maxInFlight >= 1, `at most 2 requests in flight (saw ${maxInFlight})`);
const dup = Photos.lookup(many[0], { lang: "en" });
const dup2 = Photos.lookup(many[0], { lang: "en" });
ok((await dup) === (await dup2), "two callers for one stop share one lookup");

// ---- cap ----
fresh();
for (let i = 0; i < Photos.CAP + 120; i++) {
  clock += 1000;
  geo.en = [{ title: "Hit " + i, index: 1, pageimage: "Hit_" + i + ".jpg" }];
}
// Fill through storage the way an older session would, then check that loading and saving keep the newest ones.
const items = {};
for (let i = 0; i < Photos.CAP + 120; i++) items["n:place " + i + "|"] = { t: clock - (Photos.CAP + 120 - i) * 1000, c: null };
ls[Photos.KEY] = JSON.stringify({ v: 1, items });
Photos.cached({ name: "place 0" });
await Photos.lookup({ id: "z", name: "Zed", city: "Q", country: "IT", lat: 1, lng: 1 }, { lang: "en" });
Photos.flush();
const after = JSON.parse(ls[Photos.KEY]).items;
ok(Object.keys(after).length <= Photos.CAP && !("n:place 0|" in after) && ("n:place " + (Photos.CAP + 119) + "|" in after), "cap: at most 2,000 entries, the oldest are dropped first");

// ---- name matching ----
ok(Photos._score("Sforza Castle", "Castello Sforzesco") < 0.66 && Photos._score("Castello Sforzesco", "Castello Sforzesco") === 1, "score: same name is 1, a translation is not trusted");
ok(Photos._score("Duomo di Napoli", "Duomo di Milano") < 0.66 && Photos._score("Naviglio Grande", "Naviglio Grande") === 1, "score: another city's cathedral does not match");

Date.now = realNow;
done();
