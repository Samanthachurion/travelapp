// Helpers for the runnable examples in knowledge/*/examples.
// grab(): pull real functions out of app.js so examples test the code that ships.
// serve(): a tiny static server for the repo (or another folder), with optional extra headers.
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";

export const ROOT = new URL("../../", import.meta.url).pathname;
export const APP = readFileSync(path.join(ROOT, "app.js"), "utf8");
export const playwright = () => createRequire(import.meta.url)("playwright");

export function grab(startMarker, endMarker) {
  const a = APP.indexOf(startMarker), b = APP.indexOf(endMarker, a + 1);
  if (a < 0 || b < 0) throw new Error(`markers not found in app.js: ${startMarker} … ${endMarker}`);
  return APP.slice(a, b);
}

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".webmanifest": "application/manifest+json", ".png": "image/png", ".svg": "image/svg+xml" };

const BLANK_CONFIG = 'window.GOOGLE_MAPS_API_KEY = "";\nwindow.SUPABASE_URL = "";\nwindow.SUPABASE_PUBLISHABLE_KEY = "";\n';
// No ideas.js unless a test brings its own: the Ideas block and the interests card stay off, and nothing asks Wikidata.
const NO_IDEAS = "// no ideas in this test\n";
const NO_PHOTOS = 'const Photos = { cached: () => null, lookup: async () => null, creditText: () => "", reset() {}, flush() {}, KEY: "itinerary-photos-v1", CAP: 2000 };\n';

// overrides: { "/sw.js": "/abs/path/to/file" } to serve extra files next to the app.
// openDetails: the compact rows keep their address, note and buttons in a panel that opens on tap. Most examples test those
// buttons, not the panel, so by default the server adds one rule that shows every panel. Pass openDetails: false to test the real
// collapse (20-trip-layout.mjs does).
const OPEN_DETAILS = "<style>.rowMore[hidden]{display:block!important}</style>";
export function serve({ headers = {}, overrides = {}, openDetails = true } = {}) {
  return new Promise((resolve) => {
    const server = http.createServer(async (req, res) => {
      let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
      if (p.endsWith("/")) p += "index.html";
      const file = overrides[p] || path.join(ROOT, path.normalize(p));
      try {
        // Tests never use the real keys in config.js: they get the empty config, and stub Google where needed.
        // Nor do they call Wikipedia or Commons: photos.js is a stand-in that finds nothing (a page.route stub, as in
        // 20-trip-layout.mjs, still wins; pass overrides: { "/photos.js": ROOT + "photos.js" } for the real file).
        let body = p === "/config.js" && !overrides[p] ? BLANK_CONFIG : p === "/photos.js" && !overrides[p] ? NO_PHOTOS : p === "/ideas.js" && !overrides[p] ? NO_IDEAS : await readFile(file);
        if (openDetails && p === "/index.html") body = body.toString().replace("</head>", OPEN_DETAILS + "</head>");
        res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", ...headers });
        res.end(body);
      } catch { res.writeHead(404); res.end("not found"); }
    });
    server.listen(0, "127.0.0.1", () => resolve({ server, url: `http://127.0.0.1:${server.address().port}` }));
  });
}

// The app opens on "My trips". Makes a trip through the screen (like a visitor) and waits for its planner.
export async function newTrip(page, name = "Test trip") {
  await page.locator("#createFirstBtn:visible, #newTripBtn:visible").first().click();
  await page.fill("#tripNameInput", name);
  await page.press("#tripNameInput", "Enter");
  await page.waitForSelector("#plannerView:not([hidden])");
}

let failed = 0;
export const ok = (cond, label) => { console.log((cond ? "PASS " : "FAIL ") + label); if (!cond) { failed++; process.exitCode = 1; } };
export const done = () => console.log(failed ? `${failed} check(s) failed` : "all checks passed");
