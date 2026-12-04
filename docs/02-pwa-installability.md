# 02. PWA: installability on iPhone and Android, offline, and when to use Capacitor

Researched Dec 4, 2026. Facts marked "MDN" come from the MDN pages under Sources.

## What makes a web app installable

### The baseline (MDN)

1. **A web app manifest**, linked from **every page**:
   ```html
   <link rel="manifest" href="/manifest.webmanifest" />
   ```
2. **Served over HTTPS** (or `localhost` / `127.0.0.1` in development). Netlify gives us HTTPS by default.
3. **Required manifest members for Chromium browsers** (Chrome, Edge, Samsung Internet):
   - `name` or `short_name`
   - `icons` with a **192px and a 512px** icon
   - `start_url`
   - `display` and/or `display_override`
   - `prefer_related_applications` must be `false` or absent

A service worker is **not** an installability requirement any more. MDN notes it is "not a requirement", and Chrome dropped the `fetch` handler requirement in Chrome 108 (Android) and 112 (desktop). We still ship one because offline use during a trip is a core feature.

### Our manifest (starting point)

```json
{
  "id": "/",
  "name": "Trip Planner",
  "short_name": "Trips",
  "description": "Turn your saved places into a day by day plan.",
  "start_url": "/?source=pwa",
  "scope": "/",
  "display": "standalone",
  "background_color": "#ffffff",
  "theme_color": "#0b5cad",
  "icons": [
    { "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png" },
    { "src": "/icons/maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ],
  "screenshots": [
    { "src": "/screens/plan-narrow.png", "sizes": "1080x1920", "type": "image/png", "form_factor": "narrow" }
  ]
}
```

The app name is a placeholder until the product name is chosen. `description` and `screenshots` show in the install prompt **on Android only** (MDN).

### Android

- Only **Chrome on devices with Google Mobile Services** and **Samsung Internet on Samsung devices** install PWAs as **WebAPKs**: a real launcher entry, app switcher entry and system settings entry (MDN).
- Firefox, Edge, Opera, and Chrome without GMS add a browser badged home screen shortcut instead.
- Chromium fires `beforeinstallprompt` when the app is installable. We can show our own "Install" button:
  1. listen for `beforeinstallprompt`
  2. call `event.preventDefault()` and keep the event
  3. on our button click, call `event.prompt()`

### iPhone and iPad

- **No `beforeinstallprompt` on iOS** (MDN: "This is not supported on iOS"). We cannot trigger an install prompt. We must show **our own instructions**: "Tap Share, then Add to Home Screen".
- On **iOS 16.4 and later**, users can install from the Share menu in Safari, Chrome, Edge, Firefox and Orion. On 16.3 and earlier, Safari only (MDN).
- **Web Push on iOS works only for Home Screen web apps** on iOS 16.4 and later, and permission must be requested after a direct user action such as a tap (WebKit blog). iOS 16.4 also added the Badging API and manifest `id` support.
- Detect "running as installed app" to hide the install hint: `window.matchMedia('(display-mode: standalone)').matches`, plus `navigator.standalone` on older iOS Safari.
- Add `<link rel="apple-touch-icon" href="/icons/apple-touch-icon-180.png">` so the iOS home screen icon looks right.

### Install UX rule for our app

Do not ask on first visit. Offer install **after the first plan is generated** ("Keep this trip on your phone, even offline"). On Android use the `beforeinstallprompt` flow. On iOS show the Share sheet instructions with a picture.

## Offline and caching (MDN caching guide)

A trip is used where the network is weak (subway, roaming). Plan for offline from day one.

| What | Strategy | Why |
|---|---|---|
| App shell (HTML, JS, CSS, icons, fonts) | **Precache** in the service worker `install` event, then **cache first** | Static for a given version, must load instantly and offline |
| Trip data (days, stops, notes) | Store in **IndexedDB** on the device; the UI reads from IndexedDB | The user's own data must always be available offline |
| Read only API data (place details, deals) | **Stale while revalidate** ("cache first with cache refresh") | Fast, and fresh enough |
| Live data that must be current (opening hours today, prices) | **Network first**, fall back to cache with a "last updated" label | Show something rather than nothing |
| `POST` requests, Agent Console, Claude calls, login | **Network only, never cached** | MDN: caching POST is never appropriate; console data is sensitive |

Other rules:

- **Version the cache name** (for example `shell-v12`) and delete old caches in the `activate` event (MDN).
- When a new service worker is waiting, show a "New version available, refresh" banner rather than reloading under the user.
- Call `navigator.storage.persist()` after the user saves a trip, so the browser is less likely to evict data under storage pressure. Best effort storage can be evicted when space is low or the site is not used for a while (MDN storage quotas). Safari is stricter for sites that are not installed; installing to the home screen helps. Verify current WebKit rules before relying on long term offline storage.
- Map tiles: do not try to cache whole maps. Cache only the tiles for the active day, and always offer a **list view** of the day that works without a map.

### Netlify headers for the PWA

```toml
[[headers]]
  for = "/sw.js"
  [headers.values]
    Cache-Control = "no-cache"

[[headers]]
  for = "/manifest.webmanifest"
  [headers.values]
    Content-Type = "application/manifest+json"
```

`sw.js` must not be cached by the CDN or browser for long, or users get stuck on an old version.

## When we would need a native wrapper such as Capacitor

Capacitor is "a cross-platform native runtime" that runs a web app inside a native iOS and Android shell and gives it access to native SDKs (Capacitor docs).

**Stay a PWA (recommended for the MVP) because:**

- Our features (import, planning, maps, offline itinerary, share link, calendar export) work on the web.
- One codebase, instant updates through Netlify, no app store review.
- Install works on both platforms, and Android can still be listed in Google Play by packaging the PWA (MDN links PWABuilder and the Play Store guide).

**Move to Capacitor (same web code inside a native shell) if any of these become requirements:**

- **Listing in the Apple App Store.** Apple does not list plain PWAs; you need a native shell.
- **Native only features:** background location or geofencing ("you are near a saved place"), reliable background sync on iOS, share extensions ("Share to Trip Planner" from Instagram or Google Maps), Siri shortcuts, widgets.
- **Push notifications for iOS users who will not install to the home screen.**
- Very large offline data (whole city maps) that browser storage limits cannot hold reliably.

A reasonable path: PWA now, keep the code free of browser only hacks, and add Capacitor later if the "Share to app" import flow or the App Store become priorities. That import flow fits the avatar's pain (places saved in five spots), so it is the most likely trigger.

## Sources

- MDN, Making PWAs installable: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable
- MDN, Web app manifest: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest
- MDN, Caching: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Caching
- MDN, Storage quotas and eviction criteria: https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
- MDN, beforeinstallprompt: https://developer.mozilla.org/en-US/docs/Web/API/Window/beforeinstallprompt_event
- WebKit blog, Web Push for Web Apps on iOS and iPadOS: https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/
- Chrome, Revisiting Chrome's installability criteria: https://developer.chrome.com/blog/update-install-criteria
- Capacitor docs: https://capacitorjs.com/docs
