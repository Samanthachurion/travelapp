// The footer "Install app" button (app.js "Install app"): hidden until the browser says it can install the app
// (beforeinstallprompt, faked here), opens the browser's prompt, hides after it and after appinstalled, never shows
// when the app is already open as an installed app, and on iPhone shows how to add it. EN and ES.
import { serve, playwright, ok, done } from "../../_tools/app.mjs";

const { server, url } = await serve();
const browser = await playwright().chromium.launch();
const errors = [];
async function open(opts = {}, init) {
  const context = await browser.newContext({ serviceWorkers: "block", viewport: { width: 390, height: 844 }, ...opts });
  await context.route(/nominatim|photon\.komoot|googleapis|wikipedia|wikidata/, (r) => r.fulfill({ json: [] }));
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url + "/");
  await page.waitForSelector("#tripsView:not([hidden])");
  return { context, page };
}
// A stand-in for Chrome's BeforeInstallPromptEvent.
const fire = (page, outcome = "accepted") => page.evaluate((outcome) => {
  const e = new Event("beforeinstallprompt", { cancelable: true });
  e.prompt = () => { window.__prompted = (window.__prompted || 0) + 1; };
  e.userChoice = Promise.resolve({ outcome });
  window.dispatchEvent(e);
}, outcome);

// 1. Desktop Chrome/Edge, not installed
{
  const { context, page } = await open({ viewport: { width: 1280, height: 900 } });
  ok(await page.isHidden("#installBtn"), "1a hidden until the browser offers install");
  await fire(page);
  ok(await page.isVisible("#installBtn") && (await page.textContent("#installBtn")) === "Install app", "1b shows 'Install app' once the browser can install");
  const h = (await page.locator("#installBtn").boundingBox()).height;
  ok(h >= 44, "1c 44 px tall (" + h + ")");
  await page.click("#installBtn");
  await page.waitForFunction(() => document.getElementById("installBtn").hidden);
  ok((await page.evaluate(() => window.__prompted)) === 1, "1d tapping it opens the browser's install prompt");
  ok(await page.isHidden("#installBtn"), "1e hidden after the prompt");
  await fire(page, "dismissed");
  await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
  ok(await page.isHidden("#installBtn"), "1f hidden after appinstalled");
  ok(/Installed/.test(await page.textContent("#installMsg")), "1g says it's installed");
  await context.close();
}

// 2. Already opened as the installed app: never shown, even if the event fires
{
  const { context, page } = await open({}, () => { const mm = window.matchMedia.bind(window); window.matchMedia = (q) => q.includes("display-mode: standalone") ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : mm(q); });
  await fire(page);
  ok(await page.isHidden("#installBtn"), "2 installed app: no Install button");
  await context.close();
}

// 3. iPhone Safari: shows how to add it
{
  const ua = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
  const { context, page } = await open({ userAgent: ua });
  ok(await page.isVisible("#installBtn"), "3a iPhone: the button shows");
  await page.click("#installBtn");
  ok(/Add to Home Screen/.test(await page.textContent("#installMsg")), "3b iPhone: says Share, then Add to Home Screen");
  await context.close();
  const b = await open({ userAgent: ua }, () => { Object.defineProperty(navigator, "standalone", { value: true }); });
  ok(await b.page.isHidden("#installBtn"), "3c iPhone home-screen app: no button");
  await b.context.close();
}

// 4. Spanish
{
  const { context, page } = await open({ locale: "es-MX" }, () => localStorage.setItem("italy-itinerary-lang", "es"));
  await fire(page);
  ok((await page.textContent("#installBtn")) === "Instalar la app", "4 Spanish label");
  ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 390, "4 no sideways scroll at 390 px");
  await context.close();
}

ok(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.join(" | ") : ""));
await browser.close(); server.close(); done();
