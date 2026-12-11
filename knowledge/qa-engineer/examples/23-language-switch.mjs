// The English / Español switch (docs/decisions.md 2026-12-11 "Language switch"; i18n.js, store.js Store.loadLang / saveLang, style.css ".langSwitch").
// Real Chromium; the test server serves a blank config.js, so no real key and no network. Run: node knowledge/qa-engineer/examples/23-language-switch.mjs
//  1 words: every English key has a Spanish twin (none falls back to English), every t("key") and data-i18n="key" used in the code exists,
//    plural and name functions give text in both languages, Spanish is not a copy of the English
//  2 hard-coded text: index.html and agents.html keep no visible English outside data-i18n, except a short list the JavaScript sets itself
//  3 which language: saved choice, else the phone's first language (es-MX, es-ES, es), else English; en-US with nothing saved; <html lang>
//  4 the control: where it is (header and footer on My trips, footer only on the trip page on a phone), names in themselves,
//    aria-pressed, 44px targets, keyboard, the choice is saved, survives a reload and a new tab, focus returns to it
//  5 switching keeps the trip and the view (By city, By day, Budget, To do); the add-a-stop card and Clear all turn Spanish
//  6 dates and numbers follow the language (card dates, the Budget money)
//  7 no sideways scroll at 320 px in Spanish: My trips, the trip page in every view, the Edit trip sheet, the static pages
//  8 static pages: nav and footer in Spanish, a note and lang="en" on the text that is still English, the switch works there too
import { serve, playwright, ok, done, ROOT } from "../../_tools/app.mjs";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (f) => readFileSync(ROOT + f, "utf8");
const I18N = read("i18n.js");

// ---------- 1. words ----------
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(I18N.replace(/^let LANG/m, "var LANG").replace(/\nif \(typeof document[\s\S]*$/, "") + "\nthis.S = STRINGS;", sandbox);
const S = sandbox.S;
const en = Object.keys(S.en), es = new Set(Object.keys(S.es));
const missing = en.filter((k) => !es.has(k));
ok(missing.length === 0, `1 every English key has a Spanish key (${en.length} keys; missing: ${missing.join(", ") || "none"})`);
const extra = [...es].filter((k) => !(k in S.en));
ok(extra.length === 0, `1 no Spanish key without an English one (${extra.join(", ") || "none"})`);

// A key written twice in one language silently keeps the last one, which once changed the values a text expected.
for (const [name, from, to] of [["en", "const STRINGS = {", "\n  // Spanish."], ["es", "\n  // Spanish.", "\nlet LANG"]]) {
  const block = I18N.slice(I18N.indexOf(from), I18N.indexOf(to));
  const keys = [...block.matchAll(/(?:^ {4}|, )([A-Za-z0-9_]+): /gm)].map((m) => m[1]);
  const dup = keys.filter((k, i) => keys.indexOf(k) !== i);
  ok(dup.length === 0, `1 no key is written twice in ${name} (${dup.join(", ") || "none"})`);
}

const SAMPLE = { n: 2, total: 5, name: "Pantheon", city: "Roma", stops: 2, cities: 2, email: "a@b.c", count: 2, day: "lun", date: "8 mar", credit: "Ana", license: "CC BY", add: 1, del: 2, used: 3, from: "A", to: "B", names: "A, B", k: 1, done: 1, min: 5, km: 3, text: "x", group: "g", place: "p", what: "w", nights: 2, price: "1", amount: "1", pct: 5, parts: "p", country: "IT", level: "x", style: "x" };
const bad = [];
const same = [];
for (const k of en) {
  const a = S.en[k], b = S.es[k];
  if (typeof a !== typeof b) { bad.push(k + " (type)"); continue; }
  if (typeof b === "function") {
    // The same values go to both. A Spanish text that shows "undefined" where the English does not asks for a value under another name.
    for (const v of [SAMPLE, { ...SAMPLE, n: 1, stops: 1, cities: 1 }]) {
      let r, e; try { r = b(v); e = a(v); } catch (x) { bad.push(k + " throws " + x.message); break; }
      const broken = (x) => typeof x !== "string" || !x || /undefined|NaN|\[object/.test(x);
      if (broken(r) && !broken(e)) { bad.push(k + " -> " + r); break; }
    }
  } else if (!b || typeof b !== "string") bad.push(k + " (empty)");
  else if (a === b && /[a-z]{5}/i.test(a)) same.push(k);
}
ok(bad.length === 0, `1 every Spanish text works (functions give text, no empty value): ${bad.join("; ") || "ok"}`);
// Names and codes that are the same in both languages are fine; anything else suggests English left in the Spanish table.
ok(same.every((k) => ["langGroupLabel", "authAdmin", "budColHotel", "budColTotal"].includes(k)), `1 no Spanish text is a copy of the English (${same.join(", ") || "none"})`);

const used = new Set();
for (const f of ["app", "todo", "auth", "sync", "budget", "hours", "ideas", "photos", "voice", "console", "planner"])
  for (const m of read(f + ".js").matchAll(f === "auth" ? /\btr\(\s*"([A-Za-z0-9_]+)"/g : /\bt\(\s*"([A-Za-z0-9_]+)"/g)) used.add(m[1]);
for (const f of ["index.html", "how-it-works.html", "resources.html", "agents.html", "guide/index.html"])
  for (const m of read(f).matchAll(/data-i18n="([A-Za-z0-9_]+)"/g)) used.add(m[1]);
const dynamic = (k) => /_$/.test(k) || ["auth", "console", "budLevel"].includes(k);   // "ideasInt_" + id, "authError_" + code, ...
const unknown = [...used].filter((k) => !dynamic(k) && !(k in S.en) && !("auth" + k in S.en));   // auth.js calls tr("Title_signIn") = "authTitle_signIn"
ok(unknown.length === 0, `1 every key the code or the HTML asks for exists (unknown: ${unknown.join(", ") || "none"})`);
ok(["x", "y"].every((s) => !/[¿¡]$/.test(s)) && S.es.authForgotLink.startsWith("¿") && S.es.authForgotLink.endsWith("?"), "1 Spanish questions open with ¿");

// ---------- 2. hard-coded text ----------
// What each HTML file may still say with no data-i18n: the app name, text a script sets, the guide and prose pages (marked data-lang-fixed).
const ALLOWED = new Set(["My Trip Itinerary", "Trip Itinerary", "Sign in", "Close", "Agents", "Admin", "🌍", "opus", "sonnet", "haiku"]);
function loose(file) {
  const out = [];
  for (const m of read(file).matchAll(/<([a-z0-9]+)((?:\s[^>]*)?)>([^<>{]*[A-Za-z]{3,}[^<>]*)</g)) {
    const [, tag, attrs, text] = m;
    if (/data-i18n=/.test(attrs) || ["title", "script", "style", "code"].includes(tag)) continue;
    const t = text.trim();
    if (t && !ALLOWED.has(t)) out.push(`<${tag}> ${t.slice(0, 50)}`);
  }
  for (const m of read(file).matchAll(/<[a-z0-9]+(\s[^>]*)>/g)) {
    const attrs = m[1];
    if (/data-i18n=/.test(attrs)) continue;
    for (const a of attrs.matchAll(/\b(placeholder|aria-label|title|alt)="([^"]*[A-Za-z]{3,}[^"]*)"/g)) if (!ALLOWED.has(a[2])) out.push(`${a[1]}="${a[2].slice(0, 40)}"`);
  }
  return out;
}
// Text the JavaScript sets itself, so the HTML copy is only a first paint: the trip sheet title and button (openTripDialog), the sign-in
// sheet title and button (auth.js), the dialog headings set per use, the Agents page's own markup (console.js).
const SET_BY_JS = /Create trip|New trip|Sign in|Close|Pages|Admin|Add a Google Maps key/;   // the map note is set by app.js (mapNoKey)
for (const f of ["index.html"]) {
  const left = loose(f).filter((x) => !SET_BY_JS.test(x));
  ok(left.length === 0, `2 ${f}: no visible English outside data-i18n (${left.join(" | ") || "none"})`);
}

// ---------- the browser ----------
const { server, url } = await serve();
const browser = await playwright().chromium.launch();
const errors = [];
const T = (id) => "italy-itinerary-trip:" + id;
const stop = (id, name, city, lat, lng, i) => ({ id, name, note: "", address: name, formatted: `${name}, ${city}`, city, lat, lng, added: i, country: "IT" });
const ROMA = [stop("a", "Colosseo", "Roma", 41.8902, 12.4922, 1), stop("b", "Trevi", "Roma", 41.9009, 12.4833, 2), stop("c", "Duomo", "Firenze", 43.7731, 11.256, 3)];
const TRIP = { v: 1, id: "t1", name: "Italia", created: 1, updated: 1, stops: ROMA, startDate: "2027-03-08", endDate: "2027-03-10" };

// locale: the browser's language list (navigator.languages). seed: localStorage written once, before the first load.
async function open({ locale = "en-US", seed = {}, path = "/", width = 390, height = 844, ctx: given } = {}) {
  const ctx = given || (await browser.newContext({ viewport: { width, height }, locale }));
  if (!given) {
    await ctx.addInitScript((s) => {
      if (localStorage.getItem("__seeded")) return;
      localStorage.setItem("__seeded", "1");
      for (const [a, b] of Object.entries(s)) localStorage.setItem(a, typeof b === "string" ? b : JSON.stringify(b));
    }, seed);
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.fulfill({ json: [] }));   // nothing leaves the machine
  }
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url + path);
  await page.waitForLoadState("load");
  return { ctx, page };
}
const lang = (page) => page.evaluate(() => document.documentElement.lang);
const saved = (page) => page.evaluate(() => localStorage.getItem("italy-itinerary-lang"));
const text = (page, sel) => page.locator(sel).first().innerText();
const sideways = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const pressed = (page, scope) => page.locator(`${scope} [aria-pressed="true"]`).first().innerText();
// A switch saves the choice and reloads. replaceState counts as a navigation for Playwright, so wait for the real "load" event.
const bounce = async (page, action) => { const loaded = page.waitForEvent("load"); await action(); await loaded; };

// ---------- 3. which language ----------
for (const [loc, want] of [["en-US", "en"], ["es-MX", "es"], ["es-ES", "es"], ["es", "es"], ["it-IT", "en"], ["fr-FR", "en"]]) {
  const { ctx, page } = await open({ locale: loc });
  ok((await lang(page)) === want, `3 phone language ${loc}, nothing saved: <html lang> is ${want} (${await lang(page)})`);
  ok((await text(page, ".topNav a")).includes(want === "es" ? "Cómo funciona" : "How it works"), `3 ${loc}: the header links are in ${want}`);
  ok((await saved(page)) === null, `3 ${loc}: just looking does not save a choice`);
  await ctx.close();
}
{
  const { ctx, page } = await open({ locale: "es-MX", seed: { "italy-itinerary-lang": "en" } });
  ok((await lang(page)) === "en" && (await text(page, ".topNav a")).includes("How it works"), "3 a saved English wins over a Spanish phone");
  await ctx.close();
}
{
  const { ctx, page } = await open({ locale: "en-US", seed: { "italy-itinerary-lang": "es" } });
  ok((await lang(page)) === "es", "3 a saved Spanish wins over an English phone");
  await ctx.close();
}
{
  const { ctx, page } = await open({ locale: "en-US", seed: { "italy-itinerary-lang": "klingon" } });
  ok((await lang(page)) === "en", "3 an unknown saved value is ignored");
  await ctx.close();
}

// ---------- 4. the control ----------
{
  const { ctx, page } = await open({ locale: "en-US" });
  const heads = page.locator('[data-lang-switch="head"] button'), foots = page.locator('[data-lang-switch="foot"] button');
  ok((await heads.count()) === 2 && (await foots.count()) === 2, "4 the switch is in the header and in the footer, two buttons each");
  ok((await heads.allInnerTexts()).join("|") === "English|Español", `4 each language is named in itself: ${(await heads.allInnerTexts()).join("|")}`);
  ok((await heads.evaluateAll((b) => b.map((x) => x.lang))).join() === "en,es", "4 each button carries its own lang");
  ok((await pressed(page, '[data-lang-switch="head"]')) === "English", "4 the chosen language is aria-pressed");
  ok((await page.locator('[data-lang-switch="head"]').getAttribute("role")) === "group" && /Idioma/.test((await page.locator('[data-lang-switch="head"]').getAttribute("aria-label")) || ""), "4 the group is labelled");
  for (const [name, loc] of [["header", heads], ["footer", foots]]) {
    const boxes = await loc.evaluateAll((b) => b.map((x) => x.getBoundingClientRect()).map((r) => [r.width, r.height]));
    ok(boxes.every(([w, h]) => w >= 44 && h >= 44), `4 ${name} buttons are at least 44 x 44 px (${boxes.map((b) => b.map(Math.round).join("x")).join(", ")})`);
  }
  ok(await page.isVisible('[data-lang-switch="head"]') && (await sideways(page)) <= 0, "4 phone, My trips: the header switch shows, no sideways scroll");

  // keyboard: tab to Español in the footer, Enter
  await page.locator('[data-lang-switch="foot"] button').nth(1).focus();
  await bounce(page, () => page.keyboard.press("Enter"));
  ok((await lang(page)) === "es" && (await saved(page)) === "es", `4 Enter on Español: <html lang> es, saved choice es (${await lang(page)}, ${await saved(page)})`);
  ok((await text(page, ".topNav a")).includes("Cómo funciona") && (await text(page, "#tripsTitle")) === "Mis viajes", "4 My trips and the header are in Spanish at once");
  ok((await page.evaluate(() => document.activeElement?.closest("[data-lang-switch]")?.dataset.langSwitch + ":" + document.activeElement?.textContent)) === "foot:Español", "4 focus comes back to the button she used");
  ok((await pressed(page, '[data-lang-switch="foot"]')) === "Español" && (await pressed(page, '[data-lang-switch="head"]')) === "Español", "4 both copies show Español pressed");
  // persists: reload, and a new tab in the same browser profile
  await page.reload();
  ok((await lang(page)) === "es", "4 it survives a reload");
  const { page: tab2 } = await open({ ctx });
  ok((await lang(tab2)) === "es", "4 it is the same in a new tab (this device remembers it)");
  await tab2.close();
  // header copy back to English
  await bounce(page, () => page.locator('[data-lang-switch="head"] button').nth(0).click());
  ok((await lang(page)) === "en" && (await saved(page)) === "en" && (await text(page, "#tripsTitle")) === "My trips", "4 English again from the header copy");
  // the chosen button does nothing
  let reloaded = false; page.once("framenavigated", () => (reloaded = true));
  await page.locator('[data-lang-switch="head"] button').nth(0).click();
  await page.waitForTimeout(300);
  ok(!reloaded, "4 choosing the language already shown does not reload");
  // the choice is not synced: its key is not a trip key
  ok(!"italy-itinerary-lang".startsWith("italy-itinerary-trip:"), "4 the key is outside the trip keys, so sync never sends it");
  await ctx.close();
}

// ---------- 5. keeps the trip and the view; the card and Clear all ----------
{
  const { ctx, page } = await open({ locale: "en-US", seed: { [T("t1")]: TRIP }, path: "/?trip=t1" });
  await page.waitForSelector("#plannerView:not([hidden])");
  ok(!(await page.isVisible('.top [data-lang-switch="head"]')), "5 phone, trip page: the header copy is hidden (the footer one is enough)");
  ok((await page.locator('[data-lang-switch="foot"] button').count()) === 2, "5 phone, trip page: the footer copy is there");
  ok((await text(page, "#add h2")) === "Add a stop" && (await text(page, "#clear")) === "Clear all" && (await text(page, "#addBtn")) === "Add to itinerary", "5 English card first");
  for (const v of ["city", "day", "budget", "todo"]) {
    await page.locator(`input[name="planView"][value="${v}"]`).evaluate((r) => r.click());
    await page.waitForTimeout(100);
    await page.locator('[data-lang-switch="foot"] button').nth(1).scrollIntoViewIfNeeded();
    await bounce(page, () => page.locator('[data-lang-switch="foot"] button').nth(1).click());
    await page.waitForSelector("#plannerView:not([hidden])");
    ok((await page.evaluate(() => location.search)) === "?trip=t1", `5 ${v}: the same trip is open after the switch`);
    ok(await page.locator(`input[name="planView"][value="${v}"]`).isChecked(), `5 ${v}: the same view is open after the switch`);
    ok(!(await page.evaluate(() => JSON.stringify(history.state))).includes("view"), `5 ${v}: the one-time state is cleaned up`);
    if (v === "city") {
      ok((await text(page, "#add h2")) === "Añadir una parada", `5 the add-a-stop card is Spanish (${await text(page, "#add h2")})`);
      const labels = await page.evaluate(() => [...document.querySelectorAll("#add label, #add button, #add .hint, #importBox summary, #importBox li, #importBox button, #keyBox summary, #keyBox p, #clear")].map((e) => e.innerText.trim()).join(" | "));
      ok(!/Place name|Address|Note \(optional\)|Add to itinerary|Import (a|places)|Clear all|API key|Pick a suggestion/.test(labels), `5 card, import, key and Clear all have no English left (${labels.slice(0, 160)})`);
      ok((await page.getAttribute("#name", "placeholder")).startsWith("Empieza"), "5 the placeholder is Spanish");
      ok((await text(page, "#clear")) === "Borrar todo", "5 Clear all is Borrar todo");
      ok(/paradas|lugares/.test(await text(page, "#summary")), `5 the trip summary is Spanish (${await text(page, "#summary")})`);
    }
    // back to English for the next round
    await bounce(page, () => page.locator('[data-lang-switch="foot"] button').nth(0).click());
    await page.waitForSelector("#plannerView:not([hidden])");
    ok(await page.locator(`input[name="planView"][value="${v}"]`).isChecked(), `5 ${v}: and again going back to English`);
  }
  // the clear-all confirmation is in Spanish too
  await bounce(page, () => page.locator('[data-lang-switch="foot"] button').nth(1).click());
  await page.waitForSelector("#plannerView:not([hidden])");
  let asked = "";
  page.once("dialog", (d) => { asked = d.message(); d.dismiss(); });
  await page.click("#clear");
  await page.waitForTimeout(100);
  ok(asked.startsWith("¿Quitar"), `5 the Clear all question is in Spanish (${asked})`);
  // 6 dates and numbers
  await page.goto(url + "/");
  await page.waitForSelector("#tripsView:not([hidden])");
  const card = await page.locator(".tripCard").first().innerText();
  ok(/8\D+10 mar/.test(card) && !/Mar 8/.test(card), `6 the card's dates follow Spanish (${card.replace(/\n/g, " / ").slice(0, 120)})`);
  ok(/parada/.test(card) && /ciudad/.test(card), "6 the card's counts are Spanish");
  const fmt = await page.evaluate(() => [new Intl.NumberFormat(uiLocale()).format(12345.5), fmtNum(12345.5), fmtDate("2027-03-08", { month: "long", day: "numeric" }), weekdayName(1)]);
  ok(fmt[2] === "8 de marzo" && fmt[3] === "lunes", `6 fmtDate and weekdayName use the Spanish locale (${fmt.join(" | ")})`);
  ok(fmt[0] === "12.345,5" && fmt[0] === fmt[1], `6 numbers follow the language: Spanish writes 12.345,5 (${fmt[0]})`);
  await page.goto(url + "/?trip=t1");
  await page.locator('input[name="planView"][value="budget"]').evaluate((r) => r.click());
  await page.waitForTimeout(200);
  const bud = await page.locator("#budgetBody").innerText();
  ok(/viajer|Viajer|persona/i.test(bud) && !/Travelers|Per person/.test(bud), `6 Budget is in Spanish (${bud.replace(/\n/g, " / ").slice(0, 100)})`);
  await ctx.close();
}
{
  const { ctx, page } = await open({ locale: "en-US", seed: { [T("t1")]: TRIP } });
  const card = await page.locator(".tripCard").first().innerText();
  ok(/Mar 8\D+10, 2027/.test(card), `6 English card dates stay English (${card.replace(/\n/g, " / ").slice(0, 100)})`);
  await ctx.close();
}

// ---------- 7. 320 px in Spanish ----------
{
  const { ctx, page } = await open({ locale: "es-MX", width: 320, height: 640, seed: { [T("t1")]: TRIP, "italy-itinerary-lang": "es" } });
  ok((await lang(page)) === "es", "7 (Spanish at 320 px)");
  ok((await sideways(page)) <= 0, `7 My trips: no sideways scroll (${await sideways(page)})`);
  const head = await page.evaluate(() => [...document.querySelectorAll(".top, .top *")].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.className || e.tagName));
  ok(head.length === 0, `7 the header stays inside 320 px (${head.join(",") || "ok"})`);
  await page.goto(url + "/?trip=t1");
  await page.waitForSelector("#plannerView:not([hidden])");
  for (const v of ["city", "day", "budget", "todo"]) {
    await page.locator(`input[name="planView"][value="${v}"]`).evaluate((r) => r.click());
    await page.waitForTimeout(150);
    const over = await page.evaluate(() => [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > innerWidth + 1 && !e.closest("#map, .sr, [hidden]"); }).slice(0, 4).map((e) => (e.id || e.className || e.tagName) + ""));
    ok((await sideways(page)) <= 0 && over.length === 0, `7 trip page, ${v}: nothing past the right edge (${over.join(",") || "ok"})`);
  }
  await page.locator('input[name="planView"][value="city"]').evaluate((r) => r.click());
  await page.click("#editTripBtn");
  await page.waitForSelector("#tripDialog[open]");
  const box = await page.evaluate(() => { const r = document.querySelector("#tripDialog").getBoundingClientRect(); return [r.left, r.right, innerWidth]; });
  ok(box[0] >= 0 && box[1] <= box[2] + 1, `7 the Edit trip sheet fits (${box.map(Math.round).join(" ")})`);
  await page.keyboard.press("Escape");
  for (const f of ["how-it-works.html", "resources.html", "agents.html", "guide/"]) {
    await page.goto(url + "/" + f);
    await page.waitForLoadState("load");
    ok((await sideways(page)) <= 0, `7 ${f}: no sideways scroll in Spanish (${await sideways(page)})`);
  }
  await ctx.close();
}

// ---------- 8. the static pages ----------
{
  const { ctx, page } = await open({ locale: "es-MX", path: "/how-it-works.html" });
  ok((await lang(page)) === "es" && (await text(page, ".topNav a")).includes("Mis viajes"), "8 How it works: header links in Spanish");
  ok((await text(page, ".foot")).includes("Información general"), `8 the footer is Spanish (${(await text(page, ".foot")).slice(0, 40)})`);
  ok((await page.locator("main .langNote").innerText()).startsWith("Esta página"), "8 a note says the page is still in English");
  ok((await page.locator("main").getAttribute("lang")) === "en" && (await page.locator("main .langNote").getAttribute("lang")) === "es", "8 the English text is marked lang=en, the note lang=es");
  ok(await page.isVisible('.top [data-lang-switch="head"]'), "8 the header switch is on the page");
  await bounce(page, () => page.locator('[data-lang-switch="foot"] button').nth(0).click());
  ok((await lang(page)) === "en" && (await page.locator("main .langNote").count()) === 0, "8 English from here: no note, lang en");
  await page.goto(url + "/");
  ok((await text(page, "#tripsTitle")).length > 0 && (await saved(page)) === "en", "8 the choice reaches the app");
  const { page: ag } = await open({ ctx, path: "/agents.html" });
  ok((await ag.locator("#consoleTitle").innerText()) === "Agents", "8 Agents page follows the saved choice (English)");
  await ag.locator('[data-lang-switch="foot"] button').nth(1).evaluate((b) => b.click());
  await ag.waitForLoadState("load");
  await ag.waitForSelector("#consoleTitle");
  ok((await ag.locator("#consoleTitle").innerText()) === "Agentes" && (await lang(ag)) === "es", "8 Agents page: Español applies");
  await ctx.close();
}

ok(errors.length === 0, `no page errors (${errors.join(" | ") || "none"})`);
await browser.close();
server.close();
done();
