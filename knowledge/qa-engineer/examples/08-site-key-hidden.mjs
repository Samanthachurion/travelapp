// The site's own Google Maps key (config.js) is never shown to visitors.
// (a) config key set: the "Google Maps key" card is hidden and no input or text holds the key.
// (b) config empty: the card shows, opens, and a key typed by the visitor is saved and used, not prefilled.
// (c) config key rejected (gm_authFailure): a plain message on the map, no card, no key.
// config.js and Google are stubbed: no real key, no network.
import { serve, playwright, newTrip, ok, done } from "../../_tools/app.mjs";
const FAKE = "AIzaFAKE-site-key-for-tests";
const fakeGoogle = (fail) => `
window.google = { maps: {
  Map: class { setCenter(){} setZoom(){} getZoom(){ return 2; } fitBounds(){} panTo(){} },
  Marker: class { addListener(){} setMap(){} }, Polyline: class { setMap(){} },
  InfoWindow: class { setContent(){} open(){} }, LatLngBounds: class { extend(){} }, SymbolPath: { CIRCLE: 0 },
  importLibrary: async () => { throw new Error("off"); }, Geocoder: class { geocode(r, cb){ cb([], "ZERO_RESULTS"); } },
} };
setTimeout(() => ${fail ? "gm_authFailure()" : "initMap()"}, 0);`;
const { server, url } = await serve();
const browser = await playwright().chromium.launch();

async function open({ siteKey = "", saved = "", fail = false } = {}) {
  const page = await browser.newPage();
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  const scripts = [];
  await page.route("**/config.js", (r) => r.fulfill({ contentType: "text/javascript",
    body: `window.GOOGLE_MAPS_API_KEY = ${JSON.stringify(siteKey)}; window.SUPABASE_URL = ""; window.SUPABASE_PUBLISHABLE_KEY = "";` }));
  await page.route("**maps.googleapis.com/**", (r) => { scripts.push(r.request().url()); r.fulfill({ contentType: "text/javascript", body: fakeGoogle(fail) }); });
  await page.route(/photon|nominatim/, (r) => r.abort());
  if (saved) await page.addInitScript((k) => localStorage.setItem("italy-itinerary-gmaps-key", k), saved);
  await page.goto(url + "/");
  await newTrip(page);   // the map and the key card belong to the planner, which loads Google only then
  return { page, errors, scripts };
}
// Looks for the key in every input value and in the visible page text
const keyShown = (page, key) => page.evaluate((k) =>
  [...document.querySelectorAll("input, textarea")].some((i) => i.value.includes(k)) || document.body.innerText.includes(k), key);

// (a) site key set
{
  const { page, errors, scripts } = await open({ siteKey: FAKE });
  await page.waitForFunction(() => document.querySelector("#mapNote").hidden);
  ok(!(await page.isVisible("#keyBox")), "(a) key card is not shown when config.js has a key");
  ok(await page.evaluate(() => getComputedStyle(document.querySelector("#keyBox")).display === "none"), "(a) no CSS rule overrides [hidden] on the card");
  ok(!(await keyShown(page, FAKE)), "(a) no input or page text contains the site key");
  ok(scripts.some((s) => s.includes(encodeURIComponent(FAKE))), "(a) the map still loads with the site key");
  ok(errors.length === 0, "(a) no page errors " + errors.join("; "));
  await page.close();
}
// (b) empty config: card shows, opens, and saves the visitor's own key
{
  const { page, errors, scripts } = await open();
  ok(await page.isVisible("#keyBox"), "(b) key card shows when config.js has no key");
  ok(await page.evaluate(() => document.querySelector("#keyBox").open), "(b) card opens by itself with no key");
  ok(scripts.length === 0, "(b) no Google script without a key");
  await page.fill("#keyInput", "MY-OWN-KEY");
  await Promise.all([page.waitForEvent("load"), page.click("#keyForm button[type=submit]")]);
  await page.waitForFunction(() => document.querySelector("#mapNote").hidden);
  ok(await page.evaluate(() => localStorage.getItem("italy-itinerary-gmaps-key")) === "MY-OWN-KEY", "(b) the visitor's key is saved in this browser");
  ok(scripts.some((s) => s.includes("MY-OWN-KEY")), "(b) the map loads with the visitor's key");
  ok(await page.isVisible("#keyBox"), "(b) card still shows so the key can be changed");
  ok((await page.inputValue("#keyInput")) === "", "(b) the saved key is not prefilled into the input");
  ok(errors.length === 0, "(b) no page errors " + errors.join("; "));
  await page.close();
}
// (b2) a visitor's own key that Google rejects: the card opens so they can fix it
{
  const { page } = await open({ saved: "BAD-OWN-KEY", fail: true });
  await page.waitForFunction(() => !document.querySelector("#mapNote").hidden && document.querySelector("#mapNote").textContent.includes("rejected"));
  ok(await page.evaluate(() => document.querySelector("#keyBox").open), "(b2) rejected own key opens the card");
  ok(!(await keyShown(page, "BAD-OWN-KEY")), "(b2) the rejected key is not shown");
  await page.close();
}
// (c) site key rejected
{
  const { page, errors } = await open({ siteKey: FAKE, fail: true });
  await page.waitForFunction(() => document.querySelector("#mapNote").textContent.length > 0 && !document.querySelector("#mapNote").hidden);
  const note = await page.textContent("#mapNote");
  ok(note.includes("The map isn't available right now"), "(c) visitor sees a plain message: " + note);
  ok(!/key/i.test(note), "(c) the message doesn't talk about keys");
  ok(!(await page.isVisible("#keyBox")), "(c) no key card");
  ok(!(await keyShown(page, FAKE)), "(c) the site key appears nowhere on the page");
  ok(errors.length === 0, "(c) no page errors " + errors.join("; "));
  await page.close();
}
await browser.close(); server.close(); done();
