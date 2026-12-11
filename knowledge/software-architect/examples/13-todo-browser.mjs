// The To do tab in a real browser (todo.js; decisions.md 2026-12-10 "To do list"). No Google key, no network: ideas.js is the real
// file (its book-ahead table), and every outside request is refused. Checks: the fourth tab, the starter list (generic items plus
// book-ahead items only for sights in the sourced table), removing a suggestion, keeping the rest, checking, adding, editing,
// deleting with Undo, a removed suggestion never coming back, reload keeps everything, text is never markup, a read-only trip
// is never written, and at 390 px nothing is wider than the screen.
// Screenshots (light and dark, 390 px) when TODO_SHOTS=<folder> is set.
import { serve, playwright, ok, done, ROOT } from "../../_tools/app.mjs";

const SHOTS = process.env.TODO_SHOTS || "";
const stop = (id, name, city, lat, lng, i) => ({ id, name, note: "", address: name, formatted: `${name}, ${city}`, city, lat, lng, added: i });
const STOPS = [stop("r1", "Colosseo", "Roma", 41.8902, 12.4922, 1), stop("r2", "Pantheon", "Roma", 41.8986, 12.4769, 2),
  stop("f1", "Galleria degli Uffizi", "Firenze", 43.7678, 11.2553, 3), stop("m1", "Cenacolo Vinciano", "Milano", 45.4659, 9.1709, 4)];
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const start = new Date(); start.setDate(start.getDate() + 84);
const end = new Date(start); end.setDate(end.getDate() + 13);
const rec = (id, extra = {}) => ({ v: 1, id, name: "Italy", created: 1, updated: 1, stops: STOPS, startDate: iso(start), endDate: iso(end), ...extra });
const SEED = {
  "italy-itinerary-trip:t1": rec("t1"),
  "italy-itinerary-trip:ro": rec("ro", { v: 2, todos: [{ id: "a1", text: "Made on a newer app", group: "mine", done: true, created: 1 }] }),
};

const { server, url } = await serve({ overrides: { "/ideas.js": ROOT + "ideas.js" } });
const browser = await playwright().chromium.launch();

async function context(colorScheme = "light") {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme });
  await ctx.addInitScript((s) => {
    if (localStorage.getItem("__seeded")) return;
    localStorage.setItem("__seeded", "1");
    localStorage.setItem("italy-itinerary-layout", "2");
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(v));
  }, SEED);
  await ctx.route((u) => !u.href.startsWith(url), (r) => r.abort());
  return ctx;
}
const ctx = await context();
const P = await ctx.newPage();
const errors = [];
P.on("pageerror", (e) => errors.push(e.message));
const stored = (id) => P.evaluate((k) => JSON.parse(localStorage.getItem(k)), "italy-itinerary-trip:" + id);
const open = async (id) => {
  await P.goto(url + "/?trip=" + id); await P.waitForSelector("#plannerView:not([hidden])");
  await P.check('input[name="planView"][value="todo"]'); await P.waitForSelector("#todoArea:not([hidden]) .todoHead");
};
const texts = (sel) => P.locator(sel).allTextContents().then((a) => a.map((x) => x.trim()));
const noOverflow = () => P.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth &&
  [...document.querySelectorAll("#todoArea *, #viewSwitch *")].every((e) => e.getBoundingClientRect().right <= window.innerWidth + 0.5));

// 1. The fourth tab, and the starter list before anything is saved
await open("t1");
const tabs = await texts("#viewSwitch label.seg");
ok(tabs.join("|") === "By city|By day|Budget|To do", "1a four views, To do last: " + tabs.join(", "));
const tops = await P.$$eval("#viewSwitch label.seg", (els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
ok(new Set(tops).size === 1, "1b at 390 px the four views fit on one row");
ok(await P.isHidden("#mapWrap") && await P.isHidden("#groups"), "1c no map and no city list on To do");
ok((await P.textContent(".todoSub")).includes("84 days to go"), "1d the head says 84 days to go: " + (await P.textContent(".todoSub")));
const sugg = await texts(".todoSugg .todoText");
ok(sugg[0] === "Book tickets: Colosseo" && sugg[1] === "Book tickets: Galleria degli Uffizi" && sugg.length === 12,
  "1e starter list: book-ahead for Colosseo and the Uffizi, then 10 generic items (" + sugg.length + ")");
ok(!sugg.some((s) => /Cenacolo|Pantheon/.test(s)), "1f nothing for the Last Supper or the Pantheon (no sourced book-ahead entry)");
ok(await P.locator(".todoSugg .todoBadge").count() === 2 && (await P.textContent(".todoSugg .todoItem .todoNote")).includes("30 days"),
  "1g the two sight items say Suggested and carry the sourced note");
ok(!("todos" in await stored("t1")), "1h nothing is saved just by showing the list");
ok(await noOverflow(), "1i 390 px: nothing wider than the screen (starter list)");
if (SHOTS) await P.screenshot({ path: SHOTS + "/todo-starter-light-390.png", fullPage: true });

// 2. Remove one suggestion, keep the rest
await P.click('[data-todo-hide="gen:pack-adapter"]');
ok(!(await texts(".todoSugg .todoText")).includes("Plug adapter"), "2a a removed suggestion leaves the list");
ok(JSON.stringify((await stored("t1")).todoHidden) === '["gen:pack-adapter"]', "2b and is remembered (todoHidden)");
ok(await P.evaluate(() => document.activeElement?.dataset.todoHide === "gen:pack-meds"), "2c focus moves to the next suggestion's Remove");
await P.click("[data-todo-keep]");
let t1 = await stored("t1");
ok(t1.todos.length === 11 && t1.todos[0].from === "book:colosseum" && t1.todos.every((x) => x.done === false) && t1.v === 1, "2d Add to my list saves 11 items, v: 1");
ok(await P.locator(".todoSugg").count() === 0, "2e the starter list is gone");
ok((await P.textContent(".todoCount")) === "0 of 11 done", "2f progress: 0 of 11 done");
ok((await texts(".todoGroupH")).join("|") === "Book now|A month before|A week before", "2g groups by when: " + (await texts(".todoGroupH")).join(", "));
ok((await P.textContent("#todoPack summary")).replace(/\s+/g, " ").trim() === "Packing list 0 of 5" && !(await P.$eval("#todoPack", (d) => d.open)),
  "2h the packing list is folded and says 0 of 5");

// 3. Check, add, edit
await P.check('#todoArea input[type="checkbox"] >> nth=2');
t1 = await stored("t1");
ok(t1.todos.filter((x) => x.done).length === 1 && (await P.textContent(".todoCount")) === "1 of 11 done", "3a checking saves done and counts it");
const deco = await P.$eval(".todoItem.done .todoText", (e) => getComputedStyle(e).textDecorationLine);
ok(deco.includes("line-through"), "3b a done item is struck through");
ok(await P.evaluate(() => document.activeElement?.type === "checkbox" && document.activeElement.checked), "3c focus stays on the checkbox after the redraw");
await P.fill("#todoNew", "<img src=x onerror=window.__x=1> Renew rail pass");
await P.click("#todoAddForm button[type=submit]");
t1 = await stored("t1");
ok(t1.todos.length === 12 && t1.todos[11].group === "mine" && !("from" in t1.todos[11]), "3d Add puts her item in My tasks");
ok((await texts(".todoGroupH")).at(-1) === "My tasks" && await P.evaluate(() => window.__x === undefined) &&
  (await texts(".todoText")).includes("<img src=x onerror=window.__x=1> Renew rail pass"), "3e it shows under My tasks as plain text, never markup");
ok((await P.inputValue("#todoNew")) === "" && await P.evaluate(() => document.activeElement?.id === "todoNew"), "3f the field is empty and keeps focus");
await P.selectOption("#todoGroupPick", "packing");
await P.fill("#todoNew", "Sun hat");
await P.press("#todoNew", "Enter");
ok((await P.$eval("#todoPack", (d) => d.open)) && (await P.textContent("#todoPack summary")).includes("0 of 6"), "3g adding to the packing list opens it: 0 of 6");
await P.click("#todoAddForm button[type=submit]");
ok((await P.textContent("#todoMsg")) === "Type something to do first.", "3h an empty Add says what to do");
const herId = (await stored("t1")).todos[11].id;
await P.click(`[data-todo-edit="${herId}"]`);
await P.waitForSelector("#todoDialog[open]");
await P.fill("#todoEditText", "Renew the rail pass");
await P.selectOption("#todoEditGroup", "week");
await P.click("#todoEditForm button[type=submit]");
t1 = await stored("t1");
ok(t1.todos[11].text === "Renew the rail pass" && t1.todos[11].group === "week", "3i the edit sheet saves new words and a new group");

// 4. Delete with Undo; a deleted suggestion never comes back
const bank = t1.todos.find((x) => x.from === "gen:bank"), bankAt = t1.todos.indexOf(bank);
await P.click(`[data-todo-edit="${bank.id}"]`);
await P.click("#todoDelete");
t1 = await stored("t1");
ok(!t1.todos.some((x) => x.id === bank.id) && t1.todoHidden.includes("gen:bank"), "4a Delete removes it and remembers the suggestion");
ok(await P.isVisible("#tripToast") && (await P.textContent("#tripToastText")).includes("Tell my bank"), "4b an Undo toast says what was deleted");
await P.click("#tripToastUndo");
t1 = await stored("t1");
ok(bankAt > 0 && t1.todos.findIndex((x) => x.id === bank.id) === bankAt && JSON.stringify(t1.todos[bankAt]) === JSON.stringify(bank) && !t1.todoHidden.includes("gen:bank"), "4c Undo puts it back in its place");
await P.click(`[data-todo-edit="${bank.id}"]`);
await P.click("#todoDelete");
await P.evaluate(() => document.getElementById("tripToast").hidden = true);

// 5. Reload keeps everything; nothing comes back
const before = JSON.stringify((await stored("t1")).todos);
await open("t1");
ok(JSON.stringify((await stored("t1")).todos) === before && (await P.textContent(".todoCount")) === "1 of 12 done", "5a after reload: same 12 items, 1 done");
ok(await P.locator(".todoSugg").count() === 0, "5b no starter list again (kept or removed, none comes back)");
ok(await noOverflow(), "5c 390 px: nothing wider than the screen (the list)");
await P.click("#todoPack summary");
if (SHOTS) await P.screenshot({ path: SHOTS + "/todo-list-light-390.png", fullPage: true });

// 6. A new sight later is offered on its own, as Suggested
await P.evaluate(() => {
  const k = "italy-itinerary-trip:t1", t = JSON.parse(localStorage.getItem(k));
  t.stops.push({ id: "v1", name: "Musei Vaticani", city: "Roma", lat: 41.9065, lng: 12.4536, added: 9 });
  localStorage.setItem(k, JSON.stringify(t));
});
await open("t1");
ok(JSON.stringify(await texts(".todoSugg .todoText")) === '["Book tickets: Musei Vaticani"]' &&
  (await P.textContent(".todoSugg h3")) === "Suggested for your places", "6a a new sight gets one suggestion, not the whole starter list again");
await P.click("[data-todo-nothanks]");
ok((await stored("t1")).todoHidden.includes("book:vatican") && await P.locator(".todoSugg").count() === 0, "6b No thanks hides it for good");

// 7. A trip made by newer code: shown, never written
await open("ro");
const roBefore = JSON.stringify(await stored("ro"));
ok(await P.isDisabled('#todoArea input[type="checkbox"]') && await P.locator("#todoAddForm, .todoSugg, [data-todo-edit]").count() === 0,
  "7a read-only: boxes disabled, no add field, no suggestions, no edit buttons");
ok(JSON.stringify(await stored("ro")) === roBefore, "7b and nothing was written");

// 8. Leaving the tab: other views draw as before
await open("t1");
await P.check('input[name="planView"][value="city"]');
ok(await P.isHidden("#todoArea") && (await P.innerHTML("#todoBody")) === "" && await P.isVisible("#groups .cityName >> nth=0"), "8a By city is back; the To do body is emptied");
ok(errors.length === 0, "8b no page errors" + (errors.length ? ": " + errors.join("; ") : ""));

// Dark screenshots
if (SHOTS) {
  const d = await (await context("dark")).newPage();
  await d.goto(url + "/?trip=t1"); await d.waitForSelector("#plannerView:not([hidden])");
  await d.check('input[name="planView"][value="todo"]'); await d.waitForSelector(".todoSugg");
  await d.screenshot({ path: SHOTS + "/todo-starter-dark-390.png", fullPage: true });
  await d.click("[data-todo-keep]");
  await d.check('#todoArea input[type="checkbox"] >> nth=0'); await d.check('#todoArea input[type="checkbox"] >> nth=3');
  await d.click("#todoPack summary");
  await d.screenshot({ path: SHOTS + "/todo-list-dark-390.png", fullPage: true });
}

await browser.close();
server.close();
done();
