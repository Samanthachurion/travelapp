// Checks the real PWA files: manifest.webmanifest (fields and icon files), the pages link it, sw.js registers on
// localhost (app.js does it), the shell opens offline after one visit, and nothing from outside services is cached.
import { readFileSync, existsSync } from "node:fs";
import { serve, playwright, newTrip, ok, done, ROOT } from "../../_tools/app.mjs";
const m = JSON.parse(readFileSync(ROOT + "manifest.webmanifest", "utf8"));
ok(m.name === "My Trip Itinerary" && !!m.short_name, "name and short_name");
ok(m.start_url === "/" && m.scope === "/" && m.id, "start_url, scope and id");
ok(m.display === "standalone", "display standalone");
ok(/^#[0-9a-f]{6}$/i.test(m.theme_color) && /^#[0-9a-f]{6}$/i.test(m.background_color), "theme and background colours");
ok(m.prefer_related_applications !== true, "no store app preferred");
const has = (s, p) => m.icons.some((i) => i.sizes === s && (i.purpose || "any") === p);
ok(has("192x192", "any") && has("512x512", "any") && has("512x512", "maskable"), "192, 512 and maskable 512 icons");
ok(m.icons.every((i) => existsSync(ROOT + i.src.slice(1))), "every icon file exists");
for (const p of ["index.html", "how-it-works.html", "resources.html", "agents.html", "guide/index.html"]) {
  const h = readFileSync(ROOT + p, "utf8");
  ok(/rel="manifest"/.test(h) && /name="theme-color"/.test(h) && /rel="apple-touch-icon"/.test(h), p + " links manifest, theme-color, touch icon");
}
const { server, url } = await serve();
const browser = await playwright().chromium.launch();
const context = await browser.newContext();
const page = await context.newPage();
await context.route(/nominatim|photon\.komoot|googleapis/, (r) => r.fulfill({ json: [] }));
await page.goto(url + "/");
await page.evaluate(() => navigator.serviceWorker.ready);
await page.evaluate(async () => { if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r)); });
ok(await page.evaluate(() => !!navigator.serviceWorker.controller), "sw.js registered on localhost and controls the page");
const man = await page.evaluate(async () => (await fetch("/manifest.webmanifest")).ok);
ok(man, "manifest is served");
await newTrip(page, "Rome");
await context.setOffline(true);
await page.reload();
ok(await page.isVisible("#add"), "offline reload: app shell loads from the cache");
await page.click(".tripBack");
ok((await page.textContent(".tripLink")) === "Rome", "offline: saved trip is listed");
const keys = await page.evaluate(async () => { const out = []; for (const n of await caches.keys()) for (const r of await (await caches.open(n)).keys()) out.push(r.url); return out; });
ok(keys.length > 5 && keys.every((u) => u.startsWith(url + "/")), "cache holds only this site's files (" + keys.length + ")");
ok(keys.every((u) => !/google|gstatic|photon|nominatim|wikipedia|wikidata|supabase|\/api\//i.test(u)), "no Google, Photon, Nominatim, Wikipedia, Supabase or /api/ URL cached");
await browser.close(); server.close(); done();
