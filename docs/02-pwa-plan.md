# 02. PWA plan for the Itinerary app

Researched Dec 4, 2026. Checked against the Itinerary repo at commit `1476c6f` (Nov 30, 2026).

## Where the app is today

- **Not installable yet:** no web app manifest, no service worker.
- Trips are already saved in the browser (`store.js`, `localStorage`), so the data is there offline. What's missing is the app files.
- The site is plain HTML and JavaScript with no build step; the repo root is published. Headers live in `_headers`.
- The `mobile-pwa` agent already has reference notes in `knowledge/mobile-pwa/` (MDN installability and service workers, web.dev install prompt and iOS/Android installation, example manifest and `sw.js`). This plan builds on them.

## What makes it installable (MDN)

1. A manifest linked from **every page** (`index.html`, `agents.html`, `how-it-works.html`, `resources.html`, `guide/index.html`):
   ```html
   <link rel="manifest" href="/manifest.webmanifest" />
   <link rel="apple-touch-icon" href="/icons/apple-touch-icon-180.png" />
   ```
2. HTTPS. Netlify already provides it.
3. Required manifest members for Chromium browsers: `name` or `short_name`; `icons` with **192px and 512px** icons; `start_url`; `display` and/or `display_override`; `prefer_related_applications` false or absent.

A service worker is not required for installing any more (Chrome dropped that in Chrome 108 on Android and 112 on desktop). We still add one for offline use.

Starting manifest (`/manifest.webmanifest`):

```json
{
  "id": "/",
  "name": "Italy Itinerary",
  "short_name": "Itinerary",
  "description": "Your Italy stops, grouped by city and in an easy order.",
  "start_url": "/?source=pwa",
  "scope": "/",
  "display": "standalone",
  "background_color": "#ffffff",
  "theme_color": "#ffffff",
  "icons": [
    { "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png" },
    { "src": "/icons/maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ]
}
```

Match `theme_color` and `background_color` to `style.css`. `description` and `screenshots` show in the install prompt on Android only.

## iPhone vs Android

| | Android | iPhone and iPad |
|---|---|---|
| Real app install | Chrome on devices with Google services, and Samsung Internet, install a WebAPK (launcher, app switcher, settings). Other browsers add a shortcut. | Share > Add to Home Screen. Since iOS 16.4 this also works from Chrome, Edge, Firefox and Orion. |
| Our own Install button | Yes: catch `beforeinstallprompt`, call `preventDefault()`, call `prompt()` on our button | **No.** iOS has no `beforeinstallprompt`. Show short instructions with a picture instead. |
| Push notifications | Yes | Only for Home Screen apps on iOS 16.4+, asked after a tap |

Install UX: don't ask on the first visit. Offer it after the user has a few stops ("Keep your trip on your phone, even offline"). Add the strings in English and Spanish through `i18n.js`. Hide the hint when `matchMedia('(display-mode: standalone)')` matches (and `navigator.standalone` on older iOS).

## Offline plan

| What | Strategy |
|---|---|
| App files: `index.html`, `style.css`, `pages.css`, `app.js`, `store.js`, `i18n.js`, `config.js`, `auth.js`, `voice.js`, the vendored supabase-js, icons | Precache in the service worker `install` event, then cache first |
| Other pages (`how-it-works`, `resources`, `guide/`) | Stale while revalidate |
| The trip itself | Already in `localStorage`, nothing to change |
| `/api/*` (Agent Console), Supabase, Google Maps, Places, Photon, Nominatim | **Network only. Never cache.** Console data is private, sign-in must be live, and Google's terms limit caching of Maps content (see `knowledge/maps-places-integration/docs/google-maps-policies-caching.md` in Itinerary). |

Other rules:

- Put a version in the cache name (`itinerary-shell-v1`) and delete old caches in `activate`. Bump it with every change to a precached file.
- When a new service worker is waiting, show "New version, tap to refresh" rather than reloading by itself.
- Offline, the map can't load. Show the stop list for each city instead, and keep **Open in Google Maps** visible (it works when the phone is back online).
- `localStorage` is small (a few MB) and is best effort storage. Call `navigator.storage.persist()` after the first stop is saved. If trips get large, move them to IndexedDB in `store.js`. Safari's eviction rules for sites that aren't installed were **not verified** this round.
- Register the service worker from a small shared script loaded on every page. It must live at the root (`/sw.js`) so its scope covers the whole site.

### `_headers` additions

```
/sw.js
  Cache-Control: no-cache

/manifest.webmanifest
  Content-Type: application/manifest+json
```

The current CSP (`default-src 'self'`) already allows a same-origin manifest and service worker. The repo's header check (`knowledge/netlify-engineer/examples/04-check-site-headers.mjs`) wants a Permissions-Policy block for every HTML page, so no new HTML pages should be added for this.

## When to use Capacitor instead

Capacitor runs the same web code inside a native iOS and Android shell with access to native SDKs.

**Stay a PWA for now.** Planning, the map, the Google Maps list import and offline viewing all work on the web, and Netlify updates are instant.

**Consider Capacitor if one of these becomes a goal:**

- A listing in the Apple App Store. Apple doesn't list plain PWAs. Android can list a packaged PWA in Google Play.
- **"Share to Itinerary" from Google Maps or Instagram.** This needs a native share extension. It fits the main pain (places saved everywhere) and would replace copy and paste import, so it is the most likely reason to switch.
- Background location ("you're near a saved stop").
- Push for iPhone users who won't add the app to the Home Screen.

Capacitor needs a build step and app store accounts. That conflicts with the "no build step" and "Free plan" decisions, so it needs a new decision entry first.

## Testing

- Lighthouse 12 removed the PWA category. Check installability in Chrome DevTools > Application > Manifest, and in CI with the DevTools Protocol method `Page.getInstallabilityErrors` from Playwright (Chromium).
- Playwright offline test: open a trip, `context.setOffline(true)`, reload, and check that the stops still show.
- Before release, test on a real iPhone (Safari, Add to Home Screen) and a real Android phone (Chrome install).

## Sources

- MDN, Making PWAs installable: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable
- MDN, Caching: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Caching
- MDN, Storage quotas and eviction criteria: https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
- WebKit, Web Push for Web Apps on iOS and iPadOS: https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/
- Chrome, Revisiting Chrome's installability criteria: https://developer.chrome.com/blog/update-install-criteria
- Lighthouse 12.0.0 release notes: https://github.com/GoogleChrome/lighthouse/releases/tag/v12.0.0
- Capacitor docs: https://capacitorjs.com/docs
