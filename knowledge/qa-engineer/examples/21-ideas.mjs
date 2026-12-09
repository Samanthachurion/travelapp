// Ideas in By city (docs/design/ideas): the interest card and bar, the ideas block under each city, the idea card, Add and Undo,
// Not for me and Bring back, Show more, every state, the credit line, read-only / By day / Budget (no ideas), Spanish,
// no sideways scroll at 320, 390 and 1280 px and at 200% text, 44 px targets, light and dark.
// Ideas is a stub (a page.route on /ideas.js, like photos in 20-trip-layout.mjs): nothing leaves the machine.
// Persistence of trip.interests / trip.hiddenIdeas needs store.js to know them (Vittorio); those checks print SKIP until it does.
import { readFileSync } from "node:fs";
import { serve, playwright, ok, done, ROOT } from "../../_tools/app.mjs";

const stop = (id, name, city, lat, lng, i, extra = {}) => ({ id, name, note: "", address: name, formatted: `${name}, ${city}`, city, lat, lng, added: i,
  source: "google", placeId: `PLACE_${id}_0123456789`, located: Date.now(), ...extra });
const ROMA = [stop("r1", "Trevi Fountain", "Roma", 41.9009, 12.4833, 1), stop("r2", "Passetto di Borgo", "Roma", 41.9033, 12.4605, 2),
  stop("r3", "Pantheon", "Roma", 41.8986, 12.4769, 3), stop("r4", "Colosseum", "Roma", 41.8902, 12.4922, 4)];
// One stop in each of six more cities, far apart, so the page is tall and blocks far down the page are not near the screen
const OTHERS = [["Firenze", 43.7696, 11.2558], ["Milano", 45.4642, 9.19], ["Verona", 45.4384, 10.9916], ["Napoli", 40.8518, 14.2681], ["Torino", 45.0703, 7.6869], ["Pisa", 43.7228, 10.4017]]
  .map(([c, la, lo], i) => stop("o" + i, `Piazza ${c}`, c, la, lo, 10 + i));
const rec = (id, name, stops, extra = {}) => ({ v: 1, id, name, created: 1, updated: 1, stops, ...extra });
const seed = {
  "italy-itinerary-trip:t1": rec("t1", "Italy", [...ROMA, ...OTHERS]),
  "italy-itinerary-trip:p1": rec("p1", "Planned", ROMA.map((s) => ({ ...s, day: "2027-03-03" })), { startDate: "2027-03-03", endDate: "2027-03-04", days: [{ date: "2027-03-03", city: "Roma" }, { date: "2027-03-04", city: "Roma" }] }),
  "italy-itinerary-trip:r1": rec("r1", "Shared", ROMA, { v: 99 }),    // a newer version: opens read-only
  "italy-itinerary-trip:s1": rec("s1", "Small", ROMA.slice(0, 2)),
  "italy-itinerary-trip:e1": rec("e1", "Empty", []),
};

const KEYS = ["history", "art", "churches", "castles", "squares", "parks", "nature", "stage", "towers", "quarters", "kids"];
const stubSource = `(() => {
const KEYS = ${JSON.stringify(KEYS)};
const IMG = (u) => ({ url: u, width: 250, height: 180, credit: "Jane Doe", license: "CC BY-SA 4.0", page: "https://commons.wikimedia.org/wiki/File:A.jpg" });
const mk = (n, name, extra) => ({ id: "wd:Q" + n, qid: "Q" + n, name, lat: 41.9, lng: 12.48, kinds: [], type: null, visitMin: 60, bookAhead: false, mustSee: false, wiki: "https://en.wikipedia.org/wiki/" + encodeURIComponent(name.replace(/ /g, "_")), photo: null, score: 100 - n % 1000, ...extra });
const ROMA = [
  mk(1001, "Castel Sant'Angelo", { kinds: ["castles", "history"], type: "castles", visitMin: 120, mustSee: true, photo: IMG("https://upload.wikimedia.org/a.svg"), desc: "Mausoleum of Hadrian", near: { metres: 310, stopName: "Passetto di Borgo" } }),
  mk(1002, "Galleria Borghese", { kinds: ["art"], type: "art", visitMin: 120, mustSee: true, bookAhead: true, desc: "Art museum in Villa Borghese" }),
  mk(1003, '<img src=x onerror="window.__pwn=1"> Baths of Caracalla', { kinds: ["history"], type: "history", visitMin: 90, photo: IMG("https://upload.wikimedia.org@evil.example/c.svg") }),
  mk(1004, "Circus Maximus", { kinds: ["history"], type: "history", visitMin: 45 }),
  mk(1005, "Capuchin Crypt", { kinds: ["churches"], type: "churches", visitMin: 30 }),
  mk(1006, "Ara Pacis Museum", { kinds: ["art", "history"], type: "art", visitMin: 60 }),
  mk(1007, "Villa Borghese gardens", { kinds: ["parks"], type: "parks", visitMin: 90 }),
  mk(1008, "Trajan's Markets", { kinds: ["history"], type: "history", visitMin: 60 }),
  mk(1009, "Basilica of San Clemente", { kinds: ["churches", "history"], type: "churches", visitMin: 60 }),
  mk(1010, "Domus Aurea", { kinds: ["history"], type: "history", visitMin: 90 }),
];
const FIRENZE = [mk(2001, "Palazzo Pitti", { kinds: ["castles"], type: "castles", mustSee: true }), mk(2002, "Basilica of Santa Croce", { kinds: ["churches"], type: "churches" })];
const ONE = (c, n) => [mk(n, "Famous place of " + c, { kinds: ["history"], type: "history", mustSee: true })];
const items = (c) => (c === "Roma" ? ROMA : c === "Firenze" ? FIRENZE : ONE(c, 3000 + c.length));
const cache = new Map();
window.__calls = []; window.__inflight = 0; window.__maxInflight = 0;
window.__mode = window.__mode || {};
const wait = (ms, signal) => new Promise((res, rej) => { const t = setTimeout(res, ms); signal?.addEventListener("abort", () => { clearTimeout(t); rej(new DOMException("aborted", "AbortError")); }); });
globalThis.Ideas = {
  INTERESTS: KEYS.map((key) => ({ key })),
  cached(place, o) { return cache.get(place.city); },
  async forCity(place, { signal, lang } = {}) {
    __calls.push({ city: place.city, lat: place.lat, lng: place.lng, radiusKm: place.radiusKm, lang });
    __inflight++; __maxInflight = Math.max(__maxInflight, __inflight);
    try { await wait(window.__delay ?? 120, signal); } catch { return { status: "aborted", items: [], fetchedAt: Date.now() }; } finally { __inflight--; }
    const m = __mode[place.city] || "ok";
    if (m === "failed") return { status: "failed", items: [], fetchedAt: Date.now() };
    if (m === "limited") return { status: "limited", items: [], fetchedAt: Date.now() };
    if (m === "offlineNone") return { status: "offline", items: [], fetchedAt: 0 };
    if (m === "empty") return { status: "ok", items: [], fetchedAt: Date.now() };
    const r = { status: m === "offline" ? "offline" : m === "stale" ? "stale" : "ok", items: items(place.city), fetchedAt: 1700049600000 };
    if (m === "ok") cache.set(place.city, r);
    return r;
  },
  rank(list, { interests = [], stops = [], hidden = [] } = {}) {
    const saved = new Set(stops.map((s) => s.wikidata).filter(Boolean)), hid = new Set(hidden);
    const lift = (i) => (i.kinds.some((k) => interests.includes(k)) ? 1 : 0);
    return list.filter((i) => !saved.has(i.qid) && !hid.has(i.id)).map((i) => {
      const hit = interests.find((k) => i.kinds.includes(k));
      const reason = i.near ? { code: "near", stopName: i.near.stopName, metres: i.near.metres } : i.mustSee ? { code: "famous" } : hit ? { code: "interest", interest: hit } : { code: "famous" };
      return { ...i, reason };
    }).sort((a, b) => (b.mustSee - a.mustSee) || (lift(b) - lift(a)) || (b.score - a.score));
  },
  toStop(item, city) { return { name: item.name, lat: item.lat, lng: item.lng, city, wikidata: item.qid, source: "wikidata" }; },
};
})();`;

const storeReady = readFileSync(ROOT + "store.js", "utf8").includes("hiddenIdeas");
const { server, url } = await serve({ openDetails: false });
const browser = await playwright().chromium.launch();
const errors = [], external = [];

async function open({ trip = "t1", width = 390, height = 844, dark = false, lang = "", mode = {}, delay = 120, reduced = false, geo = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: dark ? "dark" : "light", reducedMotion: reduced ? "reduce" : "no-preference", hasTouch: width < 600, isMobile: width < 600 });
  await ctx.addInitScript(([s, m, d, g]) => {
    window.__mode = m; window.__delay = d;
    if (g) window.google = { maps: { Geocoder: class { constructor() { window.__geo = (window.__geo || 0) + 1; } geocode() { window.__geo += 100; } } } };   // any use of Google counts
    if (!localStorage.getItem("__seeded")) { localStorage.setItem("__seeded", "1"); for (const [a, b] of Object.entries(s)) localStorage.setItem(a, JSON.stringify(b)); }
  }, [seed, mode, delay, geo]);
  await ctx.route("**/ideas.js", (r) => r.fulfill({ contentType: "text/javascript", body: stubSource }));
  await ctx.route("**{upload,thumb}.wikimedia.org/**", (r) => r.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="250" height="180"><rect width="250" height="180" fill="#5b8db8"/></svg>' }));
  ctx.on("request", (r) => { const h = new URL(r.url()).hostname; if (h !== "127.0.0.1" && !/^(upload|thumb)\.wikimedia\.org$/.test(h)) external.push(h); });   // the two image hosts are answered by the stub above
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${url}/?trip=${trip}`);
  await page.waitForSelector(trip === "e1" ? "#plannerView:not([hidden]) #groups" : "#plannerView:not([hidden]) #groups .group");
  if (lang) await page.evaluate((l) => { LANG = l; applyText(); render(); }, lang);
  return { ctx, page };
}
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const txt = (page, sel) => page.evaluate((s) => document.querySelector(s)?.textContent.replace(/\s+/g, " ").trim() ?? null, sel);
const block = (page, city) => page.locator(`.ideasBlock[data-city="${city}"]`);
const names = (page, city) => block(page, city).locator(".ideaCard .stopName").allTextContents();
const calls = (page) => page.evaluate(() => __calls.map((c) => c.city));
const status = (page) => txt(page, "#pageStatus");
const active = (page) => page.evaluate(() => { const a = document.activeElement; return { act: a?.dataset?.idea || null, id: a?.dataset?.id || null, cls: a?.className || "", tag: a?.tagName, inBlock: a?.closest?.(".ideasBlock")?.dataset.city || null }; });
async function ready(page, city) { await page.evaluate((c) => [...document.querySelectorAll(".ideasBlock")].find((b) => b.dataset.city === c)?.scrollIntoView({ block: "center" }), city); await page.waitForSelector(`.ideasBlock[data-city="${city}"] .ideaCard, .ideasBlock[data-city="${city}"] .ideasMsg`, { timeout: 5000 }); }
const saved = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem("italy-itinerary-trip:t1"))[k], key);

// ---------- 1. the interest card: first time ----------
{
  const { ctx, page } = await open({});
  const card = page.locator(".intCard");
  ok(!(await page.evaluate(() => document.activeElement?.closest?.(".intCard"))), "1l the card does not take focus");
  ok((await card.count()) === 1 && (await page.locator(".ideasBar").count()) === 0, "1a a trip with stops and no answer yet shows the question card, not the bar");
  ok(await page.evaluate(() => { const c = document.querySelector(".intCard"), g = document.querySelector("#groups .group"); return !!(c.compareDocumentPosition(g) & Node.DOCUMENT_POSITION_FOLLOWING); }), "1b the card is above the first city");
  ok((await txt(page, ".intTitle")) === "What do you like to see?" && /best-known places always show/.test(await txt(page, ".intBody")), "1c title and sentence");
  const chips = page.locator(".intCard .chip");
  ok((await chips.count()) === 11 && (await page.getAttribute(".intCard .chips", "aria-label")) === "Interests" && (await page.getAttribute(".intCard .chips", "role")) === "group", "1d eleven chips in a group labelled Interests");
  ok((await chips.evaluateAll((l) => l.every((b) => b.getAttribute("aria-pressed") === "false" && b.getBoundingClientRect().height >= 44))), "1e chips are toggle buttons, off, at least 44 px tall");
  ok((await txt(page, ".intCount")) === "Nothing picked. You'll see the best-known places.", "1f the count line says nothing is picked");
  await page.waitForFunction(() => __inflight === 0);
  const n0 = (await calls(page)).join(",");
  await chips.nth(0).click(); await chips.nth(1).click();
  ok((await chips.nth(0).getAttribute("aria-pressed")) === "true" && (await txt(page, ".intCount")) === "2 picked", "1g tapping chips toggles them and counts: " + await txt(page, ".intCount"));
  ok((await chips.nth(0).evaluate((b) => getComputedStyle(b.querySelector(".ico")).display)) !== "none" && (await chips.nth(2).evaluate((b) => getComputedStyle(b.querySelector(".ico")).display)) === "none", "1h a picked chip has a check icon, so it is not colour alone");
  await chips.nth(1).click();
  ok((await txt(page, ".intCount")) === "1 picked", "1i one picked reads '1 picked'");
  ok((await calls(page)).join(",") === n0, "1j picking chips makes no request of its own");
  const acts = await page.$$eval(".intActions button", (l) => l.map((b) => ({ t: b.textContent.trim(), h: b.getBoundingClientRect().height, w: b.getBoundingClientRect().width })));
  ok(acts[0].t === "Done" && acts[1].t === "Skip" && acts.every((a) => a.h >= 44) && acts.every((a) => a.w > 300), "1k Done first, then Skip, 44 px tall; stacked full width at 390 px: " + JSON.stringify(acts));
  await ctx.close();
}

// ---------- 2. Done, Skip, the bar and the sheet ----------
{
  const { ctx, page } = await open({});
  await ready(page, "Roma");
  await page.waitForFunction(() => __inflight === 0);
  const before = await calls(page);
  await page.click('.intCard .chip[data-chip="history"]'); await page.click('.intCard .chip[data-chip="art"]');
  await page.click("#intDone");
  ok((await page.locator(".intCard").count()) === 0 && (await txt(page, ".ideasBarText")) === "Interests: History and ancient sites and Museums and art", "2a Done closes the card and the bar lists the picks: " + await txt(page, ".ideasBarText"));
  ok((await status(page)).startsWith("Interests saved. Ideas updated."), "2b the live line says so");
  const a = await active(page);
  ok(a.cls.includes("ideasHead"), "2c focus moves to the first ideas heading");
  ok(JSON.stringify(await page.evaluate(() => trip.interests)) === '["history","art"]', "2d trip.interests is set in the open trip");
  if (storeReady) ok(JSON.stringify(await saved(page, "interests")) === '["history","art"]', "2e trip.interests is saved");
  else console.log("SKIP 2e trip.interests saved (store.js does not know interests yet)");
  { const after = await calls(page); ok(new Set(after).size === after.length, "2f Done re-ranks on the phone: no city is asked twice (" + before.join(",") + " then " + after.join(",") + ")"); }
  ok((await names(page, "Roma"))[0] === "Castel Sant'Angelo", "2g ranking uses the picks (must-see first, then picked interests): " + (await names(page, "Roma")).join(" | "));
  ok((await page.locator("#ideasChange").getAttribute("aria-label")) === "Change interests" && (await page.locator("#ideasChange").boundingBox()).height >= 44, "2h Change is 44 px and named 'Change interests'");
  // the sheet
  await page.click("#ideasChange");
  const dlg = page.locator("#interestsDialog");
  ok(await dlg.evaluate((d) => d.open) && (await dlg.locator(".chip[aria-pressed=true]").count()) === 2 && (await txt(page, "#interestsDialogTitle")) === "Your interests", "2i Change opens the sheet with the picks ticked");
  await page.keyboard.press("Escape");
  ok(!(await dlg.evaluate((d) => d.open)) && (await txt(page, ".ideasBarText")).includes("History"), "2j Escape closes it with no change");
  await page.click("#ideasChange"); await dlg.locator('.chip[data-chip="churches"]').click();
  ok((await txt(page, "#interestsSheetCount")) === "3 picked", "2k the sheet counts too");
  await page.click("#interestsSave");
  ok((await txt(page, ".ideasBarText")) === "Interests: History and ancient sites, Museums and art and 1 more", "2l three picks: two names and '1 more': " + await txt(page, ".ideasBarText"));
  ok((await active(page)).cls.includes("link") && (await page.evaluate(() => document.activeElement.id)) === "ideasChange", "2m focus is back on Change");
  ok((await status(page)).startsWith("Interests saved."), "2n live line after the sheet");
  await ctx.close();
}
{
  const { ctx, page } = await open({});
  await page.click("#intSkip");
  ok((await txt(page, ".ideasBarText")) === "Showing the best-known places" && (await txt(page, "#ideasChange")) === "Pick interests" && JSON.stringify(await page.evaluate(() => trip.interests)) === "[]", "2o Skip saves an empty list and the bar says so");
  ok((await status(page)).startsWith("Skipped. Showing the best-known places."), "2p live line after Skip");
  await page.reload(); await page.waitForSelector("#groups .group");
  ok((await page.locator(".intCard").count()) === 0 || !storeReady, "2q the card does not come back for this trip" + (storeReady ? "" : " (needs store.js)"));
  await ctx.close();
}

// ---------- 3. the block: loading, one city at a time, lazy ----------
{
  const { ctx, page } = await open({ delay: 700 });
  const first = await page.evaluate(() => document.querySelector(".ideasBlock").dataset.city);
  ok((await block(page, first).locator(".ideaSkel").count()) === 3 && (await block(page, first).getAttribute("aria-busy")) === "true", "3a while loading: three skeleton rows and aria-busy");
  ok((await block(page, first).locator(".ideaSkel").first().getAttribute("aria-hidden")) === null && (await block(page, first).locator("ul.ideaList").getAttribute("aria-hidden")) === "true", "3b the skeleton is hidden from screen readers");
  ok(/^Finding ideas for /.test(await block(page, first).locator(".sr").textContent()), "3c a hidden line says what is loading");
  ok((await status(page)) === "" || !/Finding ideas/.test(await status(page)), "3d first scroll is silent (no live announcement)");
  await page.waitForSelector(`.ideasBlock[data-city="${first}"] .ideaCard`);
  const cities = await page.$$eval(".ideasBlock", (l) => l.map((b) => b.dataset.city));
  const some = await calls(page);
  ok(some.length < cities.length && some[0] === first, `3e only blocks near the screen asked so far (${some.length} of ${cities.length}), the first city first`);
  for (let y = 0; y < 12; y++) { await page.evaluate(() => window.scrollBy(0, 500)); await page.waitForTimeout(100); }      // a thumb scrolls, it does not jump
  await page.waitForFunction((n) => __calls.length === n && __inflight === 0, cities.length, { timeout: 20000 });
  ok(await page.evaluate(() => __maxInflight) === 1, "3f one city at a time: at most 1 request in flight");
  ok(new Set(await calls(page)).size === cities.length, "3g every city asked once");
  const c0 = await page.evaluate(() => __calls[0]);
  ok(c0.lang === "en" && Number.isFinite(c0.lat) && Number.isFinite(c0.lng) && ((c0.radiusKm >= 4 && c0.radiusKm <= 8) || c0.radiusKm === 5), `3h the place has a centre and a radius: ${JSON.stringify(c0)}`);
  const roma = (await page.evaluate(() => __calls.find((c) => c.city === "Roma")));
  ok(roma.radiusKm >= 4 && roma.radiusKm <= 8 && roma.lat > 41.89 && roma.lat < 41.91, `3i Roma centre is the median of its stops, radius between 4 and 8 km: ${roma.lat.toFixed(4)}, ${roma.radiusKm}`);
  await ctx.close();
}
{
  const { ctx, page } = await open({ delay: 700, reduced: true });
  const an = await page.$eval(".ideasBlock .skelTile", (e) => getComputedStyle(e).animationName);
  ok(an === "none", "3j no shimmer under reduced motion (animation: " + an + ")");
  await ctx.close();
}
{
  const { ctx, page } = await open({ delay: 700 });
  const an = await page.$eval(".ideasBlock .skelTile", (e) => getComputedStyle(e).animationName);
  ok(an !== "none", "3k with motion allowed the skeleton pulses");
  await ctx.close();
}

// ---------- 4. the cards ----------
{
  const { ctx, page } = await open({});
  await ready(page, "Roma");
  const b = block(page, "Roma");
  ok((await txt(page, '.ideasBlock[data-city="Roma"] .ideasHead')) === "Ideas for Roma" && (await b.locator(".ideasHead").evaluate((h) => h.tagName)) === "H3", "4a heading: Ideas for Roma (h3)");
  ok((await b.getAttribute("aria-labelledby")) === (await b.locator(".ideasHead").getAttribute("id")) && (await b.evaluate((e) => e.tagName)) === "SECTION", "4b a section labelled by its heading");
  ok((await b.locator(".ideasSub").textContent()) === "Near your stops and across the city", "4c sub line");
  const n = await names(page, "Roma");
  ok(n.length === 3 && n[0] === "Castel Sant'Angelo" && n[1] === "Galleria Borghese", "4d three cards: " + n.join(" | "));
  const card0 = b.locator(".ideaCard").first(), card1 = b.locator(".ideaCard").nth(1);
  const geo = await card0.evaluate((li) => { const q = (s) => li.querySelector(s); const r = (e) => e.getBoundingClientRect(); const cs = (e, p) => getComputedStyle(e)[p];
    return { tile: [r(q(".rowThumb")).width, r(q(".rowThumb")).height], name: cs(q(".stopName"), "fontSize") + "/" + cs(q(".stopName"), "fontWeight"), sub: cs(q(".rowSub"), "fontSize"), imgSrc: q(".rowThumb img")?.getAttribute("src"), sr: [...li.querySelectorAll(".rowSub")].map((e) => e.textContent) }; });
  ok(geo.tile[0] === 52 && geo.tile[1] === 52 && geo.name === "16px/600" && geo.sub === "13px", "4e a 52 px tile, name 16/600, small lines 13 px: " + JSON.stringify(geo));
  ok(geo.sr[0] === "Castle or palace · About 2 h" && geo.sr[1] === "About 300 m from Passetto di Borgo", "4f type and time line, then reason line: " + geo.sr.join(" / "));
  ok(/^https:\/\/upload\.wikimedia\.org\//.test(geo.imgSrc), "4g the tile uses the idea's photo");
  ok((await card1.locator(".rowSub").nth(1).textContent()) === "One of the best-known places in Roma" && (await card1.locator(".ideaBook").textContent()).trim() === "Book ahead" && (await card1.locator(".ideaBook .ico-clock").count()) === 1, "4h the famous reason, and a Book ahead tag with the clock icon");
  ok((await card0.locator(".ideaBook").count()) === 0, "4i no tag when the idea has no booking entry");
  const third = b.locator(".ideaCard").nth(2);
  ok((await third.locator(".rowThumb.pin").count()) === 1 && (await third.locator(".rowSub").first().textContent()) === "Historic site · About 1.5 h", "4j a photo on a lookalike host is refused (pin tile); 90 min reads About 1.5 h");
  ok((await page.evaluate(() => window.__pwn)) === undefined && (await third.locator(".stopName").textContent()).includes("<img src=x"), "4k a name with markup is shown as text, nothing runs");
  const btns = await b.locator(".ideaCard button, .ideasMoreRow button").evaluateAll((l) => l.map((x) => ({ t: x.textContent.trim(), a: x.getAttribute("aria-label"), h: x.getBoundingClientRect().height })));
  ok(btns.every((x) => x.h >= 44), "4l every button in the block is at least 44 px tall");
  ok(btns.some((x) => x.a === "Add Castel Sant'Angelo to Roma") && btns.some((x) => x.a === "Not for me, Castel Sant'Angelo") && btns.some((x) => x.a === "Show more ideas for Roma"), "4m accessible names contain the visible words and the place: " + btns.slice(0, 4).map((x) => x.a).join(" | "));
  const tg = card0.locator(".ideaToggle");
  ok((await tg.getAttribute("aria-expanded")) === "false" && await card0.locator(".ideaMore").isHidden(), "4n the detail starts closed");
  await tg.click();
  const link = card0.locator(".ideaLinks a");
  ok((await tg.getAttribute("aria-expanded")) === "true" && await card0.locator(".ideaMore").isVisible() && (await link.getAttribute("target")) === "_blank" && (await link.getAttribute("rel")) === "noopener noreferrer" && /^https:\/\/en\.wikipedia\.org\/wiki\//.test(await link.getAttribute("href")), "4o the detail opens: Wikipedia link with target _blank and rel noopener noreferrer");
  ok((await card0.locator(".ideaMore p").first().getAttribute("lang")) === null && (await card0.locator(".ideaMore .photoCredit").count()) === 1, "4p English interface: description without a lang; photo credit sits in the detail");
  const book = await page.evaluate(() => [ideaMoreHtml({ qid: "Q10285", bookAhead: true, name: "x" }), ideaMoreHtml({ qid: "Q1002", bookAhead: true, bookKey: "uffizi", name: "x" }), (LANG = "es", ideaMoreHtml({ qid: "Q10285", bookAhead: true, name: "x" }))]);
  await page.evaluate(() => { LANG = "en"; });
  ok(book[0].includes("Timed slot required. Tickets go on sale 30 days ahead.") && /Book online\. Closed Mondays\./.test(book[1]) && book[2].includes("Entrada con hora obligatoria"), "4q the Book ahead sentence comes only for ids in the shipped table (Colosseum), in both languages; bookKey picks the sentence");
  ok(await page.locator("#ideasNote").isVisible() && (await txt(page, "#ideasNote")) === "Ideas from Wikipedia and Wikidata" && (await page.locator("#ideasNote").getAttribute("class")) === "photosNote", "4r the credit line is shown with the photosNote style");
  ok(await page.evaluate(() => { const a = document.getElementById("photosNote"), b = document.getElementById("ideasNote"); return a.nextElementSibling === b; }), "4s it sits right under the photos note");
  ok((await page.evaluate(() => getComputedStyle(document.getElementById("ideasNote")).fontSize)) === (await page.evaluate(() => getComputedStyle(document.getElementById("photosNote")).fontSize)), "4t same size as the photos note");
  await ctx.close();
}

// ---------- 5. Add and Undo ----------
{
  const { ctx, page } = await open({ geo: true });
  await ready(page, "Roma");
  const b = block(page, "Roma");
  const top0 = await b.evaluate((e) => e.getBoundingClientRect().top);
  const first = (await names(page, "Roma"))[0], second = (await names(page, "Roma"))[1], fourth = "Circus Maximus";
  const n0 = (await saved(page, "stops")).length;
  await b.locator('[data-idea="add"]').first().click();
  const stops1 = await saved(page, "stops"), added = stops1.find((s) => s.name === first);
  ok(stops1.length === n0 + 1 && added && added.city === "Roma" && added.lat === 41.9 && added.source === "wikidata", "5a Add saves a stop in Roma from the idea's own coordinates");
  ok(added.wikidata === "Q1001", "5b the stop keeps the Wikidata id" + (added?.wikidata ? "" : " (needs store.js to keep the field)"));
  ok((await page.evaluate(() => (window.__geo || 0))) === 0, "5c no Google call was made for the idea");
  ok(!("day" in added), "5d it starts unplanned (no day)");
  ok((await page.locator("#tripToast").isVisible()) && (await txt(page, "#tripToastText")) === `Added "${first}" in Roma.` && (await txt(page, "#tripToastUndo")) === "Undo", "5e toast with Undo: " + await txt(page, "#tripToastText"));
  ok(/^Added "Castel Sant'Angelo" in Roma, stop \d+ of 11\.$/.test(await status(page)), "5f live line: " + await status(page));
  const n1 = await names(page, "Roma");
  ok(n1.length === 3 && !n1.includes(first) && n1[0] === second && n1.includes(fourth), "5g the card left, the next idea slid in so three stay: " + n1.join(" | "));
  ok((await page.locator('#groups .stop[data-id]').filter({ hasText: first }).count()) === 1, "5h the stop is in Roma's list");
  const a = await active(page);
  ok(a.act === "add" && a.inBlock === "Roma", "5i focus is on an Add button in the block: " + JSON.stringify(a));
  ok(a.id !== "wd:Q1001", "5j focus is not on the idea that left");
  const top1 = await b.evaluate((e) => e.getBoundingClientRect().top);
  ok(Math.abs(top1 - top0) <= 2, `5k the block stays where it was under her thumb (${Math.round(top0)} then ${Math.round(top1)})`);
  await page.click("#tripToastUndo");
  ok((await saved(page, "stops")).length === n0 && (await names(page, "Roma"))[0] === first, "5l Undo removes the stop and the idea is back at its place: " + (await names(page, "Roma")).join(" | "));
  ok((await active(page)).id === "wd:Q1001" && (await active(page)).act === "add", "5m focus goes to that idea's Add");
  ok((await status(page)).startsWith(`Removed "${first}". It's back in the ideas.`), "5n live line after Undo");
  // Add the last visible card: focus goes to the previous one
  await b.locator('[data-idea="add"]').nth(2).click();
  ok((await active(page)).act === "add" && (await active(page)).inBlock === "Roma", "5o adding the last card keeps focus on an Add in the block");
  await ctx.close();
}
{
  const { ctx, page } = await open({ trip: "p1" });
  await ready(page, "Roma");
  await block(page, "Roma").locator('[data-idea="add"]').first().click();
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem("italy-itinerary-trip:p1")).stops);
  const added = st.find((s) => s.name === "Castel Sant'Angelo");
  ok(added && !("day" in added), "5p with days planned, the new stop has no day (Unplanned)");
  ok((await txt(page, "#tripToastText")) === "Added Castel Sant'Angelo in Roma. It's unplanned." && (await txt(page, "#tripToastUndo")) === "Undo", "5q the plan-again wording: " + await txt(page, "#tripToastText"));
  await ctx.close();
}
{
  // The Add button is busy while it works, and a failed add says why and keeps the card
  const { ctx, page } = await open({});
  await ready(page, "Roma");
  await page.evaluate(() => { Ideas.toStop = () => { throw new Error("nope"); }; });
  await block(page, "Roma").locator('[data-idea="add"]').first().click();
  ok((await block(page, "Roma").locator(".ideaErr").first().textContent()).trim() === "Couldn't add Castel Sant'Angelo. Try again." && (await names(page, "Roma"))[0] === "Castel Sant'Angelo", "5r a failed Add keeps the card and says why: " + (await block(page, "Roma").locator(".ideaErr").first().textContent()).trim());
  const a = await active(page);
  ok(a.act === "add" && !(await block(page, "Roma").locator('[data-idea="add"]').first().isDisabled()), "5s focus stays on Add, which is ready again");
  await ctx.close();
}

// ---------- 6. Not for me, Hidden ideas, Bring back ----------
{
  const { ctx, page } = await open({});
  await ready(page, "Roma");
  const b = block(page, "Roma");
  await b.locator('[data-idea="no"]').first().click();
  const n = await names(page, "Roma");
  ok(n.length === 3 && !n.includes("Castel Sant'Angelo"), "6a the card goes at once and the next slides in: " + n.join(" | "));
  ok((await txt(page, "#tripToastText")) === 'Hidden "Castel Sant\'Angelo".' && (await txt(page, "#tripToastUndo")) === "Undo", "6b toast with Undo");
  ok((await status(page)) === 'Hidden "Castel Sant\'Angelo". Undo is in the message at the bottom.', "6c live line: " + await status(page));
  ok((await active(page)).act === "add" && (await active(page)).inBlock === "Roma", "6d focus goes to an Add in the block");
  ok(JSON.stringify(await page.evaluate(() => trip.hiddenIdeas)) === '["wd:Q1001"]', "6e hiddenIdeas is set in the open trip");
  if (storeReady) ok(JSON.stringify(await saved(page, "hiddenIdeas")) === '["wd:Q1001"]', "6f hiddenIdeas is saved");
  else console.log("SKIP 6f hiddenIdeas saved (store.js does not know hiddenIdeas yet)");
  const link = b.locator('[data-idea="hidden"]');
  ok((await link.textContent()) === "Hidden ideas (1)" && (await link.getAttribute("aria-label")) === "Hidden ideas, 1" && (await link.getAttribute("aria-expanded")) === "false" && (await link.boundingBox()).height >= 44, "6g Hidden ideas (1), collapsed, 44 px");
  await link.click();
  ok((await link.getAttribute("aria-expanded")) === "true" && (await b.locator(".ideasHiddenList li").count()) === 1 && (await b.locator('[data-idea="back"]').getAttribute("aria-label")) === "Bring back Castel Sant'Angelo", "6h it opens in place with a Bring back button");
  ok((await active(page)).act === "hidden", "6i focus stays on the Hidden ideas link");
  await b.locator('[data-idea="back"]').click();
  ok((await names(page, "Roma"))[0] === "Castel Sant'Angelo" && (await b.locator('[data-idea="hidden"]').count()) === 0, "6j Bring back returns it to its rank and the link goes");
  ok((await active(page)).id === "wd:Q1001" && (await active(page)).act === "add" && (await status(page)) === '"Castel Sant\'Angelo" is back in Ideas for Roma.', "6k focus on its Add; live line: " + await status(page));
  // Undo of a hide
  await b.locator('[data-idea="no"]').first().click();
  await page.click("#tripToastUndo");
  ok((await names(page, "Roma"))[0] === "Castel Sant'Angelo" && (await status(page)) === 'Brought back "Castel Sant\'Angelo".', "6l Undo on the toast brings it back");
  // hide a lower idea, then bring it back: the block grows if it is beyond the visible cards
  const before = await names(page, "Roma");
  await b.locator('[data-idea="no"]').first().click(); await b.locator('[data-idea="no"]').first().click();
  await b.locator('[data-idea="hidden"]').click(); await b.locator('[data-idea="back"]').first().click();
  ok((await names(page, "Roma")).length >= 3, "6m bringing back keeps three or more cards: " + (await names(page, "Roma")).join(" | "));
  await ctx.close();
}

// ---------- 7. Show more and the end ----------
{
  const { ctx, page } = await open({});
  await ready(page, "Roma");
  const b = block(page, "Roma");
  const cap = 10;     // no cap: Show more goes on until the stub's ten Roma ideas run out
  ok((await b.locator('[data-idea="more"]').count()) === 1 && (await txt(page, '.ideasBlock[data-city="Roma"] [data-idea="more"]')) === "Show more", `7a Show more is there (cap ${cap})`);
  await b.locator('[data-idea="more"]').click();
  const n = (await names(page, "Roma")).length;
  ok(n === 6 && (await status(page)) === `Showing ${n} of ${cap} ideas for Roma.`, `7b Show more adds up to 3: ${n} cards; ${await status(page)}`);
  ok((await active(page)).act === "toggle" && (await b.locator(".ideaCard").nth(3).locator(".ideaToggle").evaluate((e) => e === document.activeElement)), "7c focus goes to the first new card");
  while (await b.locator('[data-idea="more"]').count()) await b.locator('[data-idea="more"]').click();
  ok((await names(page, "Roma")).length === cap && (await b.locator(".ideasMsg").last().textContent()) === "That's every idea for Roma. Know another place? Use Add a place.", "7d at the cap the button becomes: " + (await b.locator(".ideasMsg").last().textContent()));
  ok((await b.locator('[data-idea="more"]').count()) === 0, "7e no Show fewer, no Show more");
  await ctx.close();
}

// ---------- 8. states ----------
{
  const mode = { Firenze: "failed", Milano: "limited", Verona: "offlineNone", Napoli: "offline", Torino: "stale", Pisa: "empty" };
  const { ctx, page } = await open({ mode });
  for (const c of ["Firenze", "Milano", "Verona", "Napoli", "Torino", "Pisa"]) await ready(page, c);
  const t = (c, s) => block(page, c).locator(s).first().textContent().then((x) => x.replace(/\s+/g, " ").trim());
  ok((await t("Firenze", ".ideasMsg")) === "Couldn't load ideas for Firenze." && (await block(page, "Firenze").locator('[data-idea="retry"]').getAttribute("aria-label")) === "Try again, ideas for Firenze", "8a failed: message and Try again");
  ok((await t("Milano", ".ideasMsg")) === "Ideas are busy right now. Try again in a minute." && (await block(page, "Milano").locator('[data-idea="retry"]').count()) === 1, "8b limited: busy message and Try again");
  ok((await t("Verona", ".ideasMsg")) === "You're offline. Connect to see ideas for Verona." && (await block(page, "Verona").locator("button").count()) === 0 && (await block(page, "Verona").locator(".ideaSkel").count()) === 0, "8c offline with nothing saved: one line, no spinner, no button");
  ok((await block(page, "Napoli").locator(".ideaCard").count()) === 1 && (await t("Napoli", ".ideasMsg")) === "You're offline. Showing ideas saved on this phone.", "8d offline with a copy: cards and one line");
  ok((await block(page, "Torino").locator(".ideaCard").count()) === 1 && /^Couldn't update\. Showing ideas saved on [A-Z][a-z]{2} \d+\.$/.test(await t("Torino", ".ideasMsg")), "8e stale: cards and the date line: " + await t("Torino", ".ideasMsg"));
  ok((await t("Pisa", ".ideasMsg")) === "Nothing to suggest in Pisa right now." && (await block(page, "Pisa").locator("button").count()) === 0, "8f nothing to suggest: one line, no button");
  // Try again
  await page.evaluate(() => { __mode.Firenze = "ok"; });
  await block(page, "Firenze").locator('[data-idea="retry"]').click();
  const a = await active(page);
  ok(a.cls.includes("ideasHead") || a.inBlock === "Firenze", "8h Try again moves focus to the block heading");
  ok(/^Finding ideas for Firenze…/.test(await status(page)) || /ideas for Firenze/.test(await status(page)), "8i it says it is looking: " + await status(page));
  await page.waitForSelector('.ideasBlock[data-city="Firenze"] .ideaCard');
  ok((await names(page, "Firenze")).length === 2 && (await status(page)) === "2 ideas for Firenze.", "8j then the ideas arrive and are announced: " + await status(page));
  await ctx.close();
}
{
  // Add offline works from the idea's own coordinates (no network call)
  const { ctx, page } = await open({});
  await ready(page, "Roma");
  await ctx.setOffline(true);
  const n0 = (await saved(page, "stops")).length;
  await block(page, "Roma").locator('[data-idea="add"]').first().click();
  ok((await saved(page, "stops")).length === n0 + 1, "8k Add works with the network off");
  await ctx.close();
}

// ---------- 9. no ideas where there is nothing to add to ----------
{
  const { ctx, page } = await open({ trip: "r1" });
  await page.waitForTimeout(400);
  ok((await page.locator(".intCard, .ideasBar, .ideasBlock").count()) === 0 && (await page.locator("#ideasNote").isHidden()) && (await calls(page)).length === 0, "9a a read-only shared trip shows no card, no bar, no blocks, and asks for nothing");
  await ctx.close();
}
{
  const { ctx, page } = await open({ trip: "p1" });
  await ready(page, "Roma");
  ok(await page.locator("#ideasNote").isVisible(), "9b By city: the credit shows");
  await page.check('input[name="planView"][value="day"]');
  ok((await page.locator(".ideasBlock, .intCard, .ideasBar").count()) === 0 && await page.locator("#ideasNote").isHidden(), "9c By day: no ideas, no credit");
  await page.check('input[name="planView"][value="budget"]');
  ok((await page.locator(".ideasBlock, .intCard, .ideasBar").count()) === 0 && await page.locator("#ideasNote").isHidden(), "9d Budget: no ideas, no credit");
  await page.check('input[name="planView"][value="city"]');
  await page.waitForSelector(".ideasBlock .ideaCard");
  ok((await names(page, "Roma")).length === 3 && (await calls(page)).length === 1, "9e back in By city the block comes back without asking again");
  await ctx.close();
}
{
  const { ctx, page } = await open({ trip: "e1" });
  ok((await page.locator(".intCard, .ideasBar, .ideasBlock").count()) === 0 && await page.locator("#ideasNote").isHidden(), "9f no stops: no picker, no blocks");
  await ctx.close();
}
{
  // a city with a stop but no ideas.js at all (Ideas undefined): the page is as before
  const ctx = await browser.newContext();
  await ctx.addInitScript((s) => { if (!localStorage.getItem("__seeded")) { localStorage.setItem("__seeded", "1"); for (const [a, b] of Object.entries(s)) localStorage.setItem(a, JSON.stringify(b)); } }, seed);
  const page = await ctx.newPage(); page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${url}/?trip=t1`); await page.waitForSelector("#groups .group");
  ok((await page.locator(".intCard, .ideasBar, .ideasBlock").count()) === 0, "9g without ideas.js there is no picker and no block, and no error");
  await ctx.close();
}

// ---------- 10. Spanish ----------
{
  const { ctx, page } = await open({ lang: "es" });
  await page.waitForFunction(() => document.querySelector(".intCard"));
  ok((await txt(page, ".intTitle")) === "¿Qué te gusta ver?" && (await page.getAttribute(".intCard .chips", "aria-label")) === "Intereses" && (await txt(page, ".intActions")) === "ListoOmitir", "10a Spanish card: " + await txt(page, ".intTitle"));
  ok((await page.locator(".intCard .chip").nth(3).textContent()).trim() === "Castillos, palacios y fortalezas", "10b chip names in Spanish");
  await page.click('.intCard .chip[data-chip="history"]');
  ok((await txt(page, ".intCount")) === "1 elegido", "10c '1 elegido'");
  await page.click("#intDone");
  ok((await txt(page, ".ideasBarText")) === "Intereses: Historia y sitios antiguos" && (await txt(page, "#ideasChange")) === "Cambiar", "10d Spanish bar");
  await ready(page, "Roma");
  const b = block(page, "Roma");
  ok((await b.locator(".ideasHead").textContent()) === "Ideas para Roma" && (await b.locator(".ideasSub").textContent()) === "Cerca de tus paradas y por toda la ciudad", "10e Spanish heading and sub line");
  const sub = await b.locator(".ideaCard").first().locator(".rowSub").allTextContents();
  ok(sub[0] === "Castillo o palacio · Aprox. 2 h" && sub[1] === "A unos 300 m de Passetto di Borgo", "10f type, time and reason in Spanish: " + sub.join(" / "));
  ok((await b.locator(".ideaCard").nth(1).locator(".ideaBook").textContent()).trim() === "Reservar con tiempo", "10g Reservar con tiempo");
  const lab = await b.locator(".ideaCard").first().locator("button[aria-label]").evaluateAll((l) => l.map((x) => x.getAttribute("aria-label")));
  ok(lab.includes("Añadir Castel Sant'Angelo a Roma") && lab.includes("No me interesa, Castel Sant'Angelo"), "10h Spanish button names");
  await b.locator(".ideaCard").first().locator(".ideaToggle").click();
  ok((await b.locator(".ideaCard").first().locator(".ideaMore p").first().getAttribute("lang")) === "en" && /Leer en Wikipedia/.test(await b.locator(".ideaCard").first().locator(".ideaMore").textContent()), "10i the English description carries lang=en; the link is in Spanish");
  ok((await txt(page, "#ideasNote")) === "Ideas de Wikipedia y Wikidata", "10j Spanish credit");
  await b.locator('[data-idea="add"]').first().click();
  ok((await txt(page, "#tripToastText")) === "Añadido «Castel Sant'Angelo» en Roma." && (await txt(page, "#tripToastUndo")) === "Deshacer" && /^Añadido «Castel Sant'Angelo» en Roma, parada \d+ de 11\.$/.test(await status(page)), "10k Spanish toast and live line: " + await status(page));
  await b.locator('[data-idea="no"]').first().click();
  ok((await txt(page, "#tripToastText")) === "Ocultado «Galleria Borghese»." && (await b.locator('[data-idea="hidden"]').textContent()) === "Ideas ocultas (1)", "10l Spanish hide");
  await ctx.close();
}

// ---------- 11. layout: no sideways scroll, targets, light and dark ----------
for (const dark of [false, true]) for (const width of [320, 390, 1280]) {
  const tag = `${width} ${dark ? "dark" : "light"}`;
  const { ctx, page } = await open({ width, height: width > 600 ? 900 : 844, dark });
  ok((await sideways(page)) <= 0, `11a ${tag}: no sideways scroll with the picker card`);
  await page.click('.intCard .chip[data-chip="castles"]');
  await page.click("#intDone");
  await ready(page, "Roma");
  await block(page, "Roma").locator(".ideaToggle").first().click();
  await block(page, "Roma").locator('[data-idea="no"]').first().click();
  await block(page, "Roma").locator('[data-idea="hidden"]').click();
  await block(page, "Roma").locator('[data-idea="more"]').click();
  ok((await sideways(page)) <= 0, `11b ${tag}: no sideways scroll with cards, an open detail, the hidden list and Show more`);
  const small = await page.$$eval(".ideasBlock button, .ideasBar button, .intCard button", (l) => l.filter((b) => b.getBoundingClientRect().height > 0 && b.getBoundingClientRect().height < 43.5).map((b) => b.textContent.trim()));
  ok(small.length === 0, `11c ${tag}: every button is 44 px or taller` + (small.length ? ": " + small.join(", ") : ""));
  const out = await page.evaluate(() => { const w = document.documentElement.clientWidth; return [...document.querySelectorAll(".ideasBlock *, .ideasBar *")].filter((e) => e.getBoundingClientRect().right > w + 1).length; });
  ok(out === 0, `11d ${tag}: nothing in the block leaves the screen`);
  if (width < 600) {
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    ok((await sideways(page)) <= 0, `11e ${tag}: no sideways scroll with 200% text`);
    const clipped = await page.evaluate(() => [...document.querySelectorAll(".ideaCard .rowText, .ideaActions")].filter((e) => e.scrollWidth > e.clientWidth + 1).length);
    ok(clipped === 0, `11f ${tag}: nothing is cut off at 200% text`);
  }
  await ctx.close();
}
{
  const { ctx, page } = await open({ width: 320 });
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  await page.waitForSelector(".intCard");
  ok((await sideways(page)) <= 0 && (await page.$$eval(".intCard .chip", (l) => l.every((c) => c.getBoundingClientRect().right <= innerWidth))), "11g 320 px at 200% text: the picker card fits, chips wrap");
  await ctx.close();
}

ok(errors.length === 0, "no page errors: " + errors.join(" | "));
ok(external.length === 0, "nothing left the machine: " + [...new Set(external)].join(", "));
server.close(); await browser.close(); done();
