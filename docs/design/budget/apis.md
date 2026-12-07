# Budget view: outside services, CSP, links and place types (Marco, 2026-12-07)

No app code was changed. Paid Google calls added by anything in this note: **0** (details in section 4).

## What I could and could not verify

The session's proxy blocks `frankfurter.dev`, `api.frankfurter.dev`, `developers.google.com`, `github.com` pages and every travel site in section 3 (HTTP 403 on CONNECT; WebFetch says the host does not resolve). So **nothing below was fetched live from the real API or the real sites**. What I did read:

- The Frankfurter source and OpenAPI file on `raw.githubusercontent.com` (reachable), branch `main`: `README.md`, `lib/app.rb`, `lib/versions/v2.rb`, `lib/request_timeout.rb`, `lib/public/v2/openapi.json` (spec version 2.1.1), `CHANGELOG.md` (latest entry 2.6.1, 2026-10-02), `AGENTS.md`. These describe the code that runs the public API. They are strong evidence, not a live test.
- Search result summaries of the official pages (frankfurter.dev docs, Google Maps Platform docs). Marked "search" below.
- Our own app code and `knowledge/maps-places-integration/docs/`.

To allow a live check, add these hosts to the session network settings: `api.frankfurter.dev`, `frankfurter.dev`, `developers.google.com`, and the travel sites in section 3. Then `qa-engineer` or I can rerun the requests below.

## 1. Frankfurter exchange rates

### Current URL and version
- Public API: `https://api.frankfurter.dev` (README, `lib/app.rb`). HTTPS only in the docs; the OpenAPI server entry is `https://api.frankfurter.dev/v2`.
- **v2 is current. v1 is "frozen"** (root JSON of the API: `v1 ... status: "frozen"`, `v2 ... status: "current"`). v1 answers carry Deprecation and Link headers pointing to v2 (changelog 2.4.0). A search result for the Chinese docs page says v1 keeps being served. Use v2.
- **Correction to the brief:** v2 is not ECB only. It "blends" rates from many central banks and official sources ("over 200 currencies from over 100 central banks and other official sources", README). v1 was ECB only. So the old "ECB list" limits do not apply to v2.

### Exact request: base USD, symbols EUR and JPY
```
GET https://api.frankfurter.dev/v2/rates?base=USD&quotes=EUR,JPY
```
- `base` (default EUR) and `quotes` (comma list; omit for all) are the v2 names. v1's `symbols` is not used in v2.
- The docs examples use lowercase (`?base=usd`, `?quotes=usd,gbp`); the OpenAPI examples use uppercase. I recommend uppercase. I could not test whether lowercase is accepted by the live server.
- One request covers both currencies. The helper should send the trip's local currency and the home currency in one `quotes` list, de-duplicated, and leave out USD (see "identity row" below). If both are USD, make no request.
- Single pair alternative: `GET /v2/rate/usd/eur` returns one flat object. Not needed.
- Do not send custom request headers. A plain GET (with or without `Accept: application/json`) is a "simple" request, so the browser sends no preflight.

### Sample response (shape from `openapi.json`; **numbers are made up, not live**)
```json
[
  { "date": "2026-12-04", "base": "USD", "quote": "EUR", "rate": 0.8721 },
  { "date": "2026-12-04", "base": "USD", "quote": "JPY", "rate": 154.32 }
]
```
- The body is a **JSON array, one object per pair**, not a `{ base, date, rates: {...} }` object. Fields: `date` (string, the date of the rate, not today), `base`, `quote`, `rate` (number greater than 0).
- Meaning: 1 USD = `rate` units of `quote`. So local amount = USD amount times `rate`; USD amount = local amount divided by `rate`.
- **Identity row:** if `base` is also listed in `quotes`, the array holds `{ base: "USD", quote: "USD", rate: 1 }` (per the `/rates` description). Handle it or leave USD out of `quotes`.
- A quote the API has no rate for is, by the source's "any matching pair suffices" rule, probably just missing from the array rather than an error. **Unverified live.** The helper must check each wanted code is present and treat a missing one as "no rate". An invalid code gives 422 with a JSON message (search summary of the Python docs).
- For orientation, v1 used `https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR,JPY` and answered `{ "amount": 1.0, "base": "USD", "date": "...", "rates": { "EUR": ..., "JPY": ... } }`. That shape is from my memory, not from this session. Do not use it.

### Other endpoints
- `GET /v2/currencies` returns an array of `{ iso_code, iso_numeric, name, symbol, type, start_date, end_date }` (`type` is `currency`, `metal` or `crypto`). Not needed for the Budget view: the app has its own country to currency table, and `Intl.NumberFormat` shows symbols. It could validate codes, but that is a second request for little gain.
- `GET /v2/coverage`, `/v2/providers`, `/v2/currency/{code}`: not needed.

### Currencies covered
- Colombian peso **COP**: Banco de la República (BANREP) is a listed provider, data from 2000 (search result of `frankfurter.dev/providers/banrep/`).
- Argentine peso **ARS**: Banco Central de la República Argentina (BCRA) is a listed provider, data from 2000, 38 currencies (search result of `frankfurter.dev/providers/bcra/`).
- Venezuelan bolivar **VES**: Banco Central de Venezuela (BCV) was added as a provider in 2.4.0 (2026-09-09, `CHANGELOG.md`).
- So all three have a source. **Not verified:** that each appears in the default blended `/v2/rates` answer today (the currency catalogue "covers eligible daily sources plus pegged currencies"). The app must cope with a missing code anyway.
- Caution for the wording: these are official reference rates. The rate a traveler gets in cash (VES especially, ARS to a lesser degree) can differ. Budget amounts are already "about" and editable; add no promise of accuracy.
- Provider counts differ between the docs' language pages (98, 106 or 112), so do not quote a number in the app.

### Rate limits, CORS, key, terms
- **Limit:** no numeric rate limit is stated in anything I could read. The server has a 90 second request timeout (`request_timeout.rb`) and answers **503 with a `Retry-After` header** when it is busy with heavy range queries (OpenAPI). Our one small latest-rates request is not a heavy query. Treat it as fair use: one request when the view opens.
- **Caching:** v2 sends `Cache-Control: public, max-age=86400, stale-while-revalidate=86400, stale-if-error=86400` (`lib/versions/v2.rb`) and an ETag. The browser's HTTP cache will therefore serve repeat opens within a day without a new request, so the app need not build a cache to be polite. It does mean a rate can be up to a day old; show the `date` field.
- **CORS:** the app code allows every origin for GET and OPTIONS (`Rack::Cors`: `origins "*"`, `methods: [:get, :options]`, `headers: :any`). A page at `https://tripsg.netlify.app` can read the answer. **Source evidence only; one live `curl -i -H "Origin: https://tripsg.netlify.app"` should confirm the `access-control-allow-origin: *` header.** Errors from the server (404, 422, 503) are also read by the app code with the same CORS rule, but I did not verify that error bodies carry the header.
- **Key:** none. No sign-up. (Only a self-hosted copy uses optional provider keys.)
- **Terms:** the software is MIT licensed and the service is described as free and open source. I could not read a terms-of-use page. Data comes from central banks and each provider has a `terms_url` in `/v2/providers`. I suggest a small credit line ("Rates: Frankfurter, central bank data, dated ...") and no resale or bulk use. The public `robots.txt` and a `Noindex` rule exist but do not affect browser calls.
- **Privacy:** the request leaks only the visitor's IP and the page origin (Referer, trimmed to origin by our `strict-origin-when-cross-origin`). No trip data is sent: only two currency codes.

## 2. The CSP change

Host to add to `connect-src`: **`https://api.frankfurter.dev`** (exact host; no wildcard needed, and `https://*.googleapis.com` does not cover it).

Where the policy lives:

| File | Line | Change |
|---|---|---|
| `/home/user/travelapp/_headers` | 15, the site-wide `/*` rule (currently `Content-Security-Policy-Report-Only`) | add `https://api.frankfurter.dev` after `https://nominatim.openstreetmap.org` in `connect-src` |
| `/home/user/travelapp/_headers` | 56 and 60 (`/agents.html`, `/agents`) | **no change**: the Agent Console does not show the Budget view, and its strict CSP should stay `'self'` plus Supabase |
| `/home/user/travelapp/.claude/skills/web-security/SKILL.md` | 26 | keep the starting policy in step |
| `/home/user/travelapp/knowledge/security/examples/02-_headers` | 3 | the tested policy; also check `02-csp-check.mjs` still passes |
| `/home/user/travelapp/knowledge/netlify-engineer/examples/01-_headers` | 4 | keep in step |
| `/home/user/travelapp/docs/security.md` | 80-86 | mention the new host in the recommended policy text |

- There is no `<meta http-equiv>` CSP in `index.html` and nothing in `netlify.toml` (checked with grep).
- The policy is report-only today, so nothing breaks now. When it is promoted to enforcing, a missing host would silently block the rates and the budget would fall back to USD only. Add the host in the same change as the Budget view.
- No service worker exists in the repo (no `sw.js`), so no cache rule is needed. If one is added, do not cache this response in it beyond the browser's normal rules (our PWA notes say do not cache third-party responses).

## 3. Check-the-price links (`defaults.md` section 8)

**Result: I could open none of them.** Every host is blocked in this session (403 or no DNS). So the table says what I know from documentation and search, not a live check. The column "Verdict" is my recommendation; `qa-engineer` should open each in a real browser (desktop and phone) before shipping.

### Links that take a city name as a query parameter
| Purpose | URL shape | Evidence | Verdict |
|---|---|---|---|
| Hotels, any city | `https://www.google.com/maps/search/?api=1&query=hotels+in+{city}` | Documented Google Maps URL format (`api=1` and `query` required, URL-encode, 2,048 character limit; Maps URLs docs, search). The `hotels in {city}` wording is my inference from their pizza example. Needs no key. | **Use as the primary hotel link.** It also shows prices and a map. Encode with `encodeURIComponent`, then spaces as `+` is fine. |
| Hotels, any city | `https://www.booking.com/searchresults.html?ss={city}` | Third-party scraping docs use `?ss=Amsterdam` and `?ss=Barcelona%2C+Spain`. One notes ambiguous names can silently pick another place. | **Keep as the second link**, pass `city, country` (e.g. `Cordoba, Argentina`) to avoid wrong matches. It may show a cookie banner or a login nudge. Unverified live. |
| Hotels, any city | `https://www.google.com/travel/hotels/{city}` | **No source confirms a path style URL.** The vendor examples use `https://www.google.com/travel/hotels?q={text}`. | **Change the shape** to `https://www.google.com/travel/hotels?q={city}+hotels` if used at all, or drop it: the Maps link above does the same job on a documented URL. Recommend drop. |
| Between two cities, any country | `https://www.google.com/maps/dir/?api=1&origin={A}&destination={B}&travelmode=transit` | Documented Maps URLs format; the app already builds `dir/` links for walking (`map-maths-and-stop-ordering` skill). `transit` is a documented `travelmode`. Takes city names. | **Add this and make it the main intercity link.** It works in every country with no brand. It shows Google transit times, and often fares, where Google has the data (patchy in some countries). |
| Between two cities | `https://www.rome2rio.com/map/{from}/{to}` | The path style is the well known one (e.g. `/map/Rome/Florence`), but I could not confirm how multi-word names are written (probably hyphens: `New-York`). | **Different URL shape risk.** Keep only as an optional second link after a browser test of names with spaces and accents. Drop if it breaks on them. |

### Links that are a fixed home page (no city parameter)
Operator sites have no stable public search deep link that takes a city name, and I would not guess one. Use the home page only, labeled with the operator name. None could be opened here. I mark the ones I am least sure of.

| Link | Verdict |
|---|---|
| https://www.trenitalia.com | Keep. Plain home page. |
| https://www.italotreno.com | Keep, but it may redirect to `italotreno.it`. Prefer the final address after a browser test. |
| https://www.sncf-connect.com | Keep. |
| https://www.renfe.com | Keep. |
| https://www.bahn.de | Keep. |
| https://www.oebb.at | Keep. |
| https://www.sbb.ch | Keep. |
| https://www.nationalrail.co.uk | Keep. |
| https://www.ns.nl | Keep. |
| https://www.cp.pt | Keep. |
| https://www.intercity.pl | Keep. |
| https://www.cd.cz | Keep. |
| https://www.japan.travel/en/plan/transportation/ | **Drop or replace.** It is a general tourism board page, not a fare search. |
| https://www.letskorail.com | **Unsure** (a Korea rail booking site that has changed before). Drop unless a browser test passes. |
| https://www.irctc.co.in | **Unsure for foreigners** (booking needs an account; the site may refuse some browsers). Keep only as a plain "official site" link, or drop. |
| https://www.seat61.com | Keep as the guide. Country pages exist (for example `https://www.seat61.com/Italy.htm`, from memory), which would be better links per country. Unverified. |
| Sight tickets: the sight's own website | There is **no website stored** for any stop (section 4). Google's website field is a paid Enterprise field. Use the OpenStreetMap `website` tag where we have it, otherwise a Google Maps place link (below). |

Place link for any stop that has a `placeId` (documented Maps URLs, no key, no cost): `https://www.google.com/maps/search/?api=1&query={name}&query_place_id={placeId}`. It opens the place's own Google page with its official website button.

Shortest honest list to ship: Google Maps hotels, Booking (with country), Google Maps transit directions, plus the per country operator home pages that pass a browser test. Grow the per country list only when a link is confirmed, as `defaults.md` says.

## 4. Place type to ticket type

### What the app stores today
A stop holds: `id, name, note, address, added, formatted, city, lat, lng, source, located` and optionally `placeId, country, area, osmHours, day, time, keepDay, must` (`app.js` lines 56-97, 462-503, 693-707; the whitelist is `STOP_FIELDS` in `store.js` line 76).

- **No place type is stored.** Not a Google `types` array, not an OSM `key:value`, not a website. So today a stop cannot be mapped to a ticket type. A small change is needed to keep one value at the moment the traveler picks a place.
- **Country is stored**, as two capital letters (`country`), on all three paths (Google short name, Photon `countrycode`, Nominatim `country_code`). That is enough to pick the price tier and the local currency. The budget table needs a country to currency code table (about 50 entries; euro area countries all map to EUR).
- `placeId` exists for Google stops. `name` is the title the traveler sees.

### What each source already returns for free (no extra call)
| Source | Where the type is | Already in the response the app fetches? |
|---|---|---|
| Google Autocomplete (New) | `placePrediction.types` (array of strings) | Yes. Adds no request and no cost. The app currently ignores it. |
| Google Place Details after a pick (`fetchFields`) | `types` field | Add `"types"` to the existing field list (`id, formattedAddress, location, addressComponents`). **Cost:** `types` is listed under the Essentials tier for Place Details (search of Google's field tables, legacy JS page; the live page was blocked), the same tier as the fields already asked, so the SKU should not change. **Unverified on the current page: confirm before shipping, because adding a Pro field such as `primaryType` or `displayName` would raise every pick.** |
| Google Text Search (list import), `searchByText` | `types` | Request already runs at the Pro tier (`displayName` is asked); `types` is Pro there too, so no change. |
| Google Geocoder (`geocodeGoogle`) | `result.types` | Returns address kinds. For a place it often has only `establishment` and `point_of_interest`, sometimes a specific type. Weak; use only as a fallback. |
| Photon | `properties.osm_key` and `properties.osm_value` (for example `tourism` and `museum`) | Yes, already in the GeoJSON (`knowledge/.../photon-api.md`). `suggestPhoton` just does not keep them. Do not confuse with `properties.type`, which is city/street/house. |
| Nominatim | `class` and `type` (for example `tourism`, `museum`) | Yes, in the JSON answer (`format=json`). `geocodeOSM` already asks `extratags=1`, which also brings `website` and `opening_hours` when the place has them. |

### Mapping table
Chiara's four ticket types: Museum or gallery, Monument/castle/ruins/tower, Church (free), Park/square/viewpoint/street (free). Anything else: **no ticket price** (do not guess).

| Ticket type | Google `types` (Places New, Table A names) | OSM `key:value` (Photon and Nominatim) |
|---|---|---|
| **museum** | `museum`, `art_gallery`, `art_museum`, `history_museum` | `tourism:museum`, `tourism:gallery` |
| **monument** | `monument`, `castle`, `historical_landmark`, `historical_place`, `cultural_landmark` | `historic:monument`, `historic:castle`, `historic:ruins`, `historic:archaeological_site`, `historic:fort`, `historic:tower`, `man_made:tower` |
| **church** (free by default) | `church`, `place_of_worship`, `hindu_temple`, `mosque`, `synagogue`, `buddhist_temple`, `shinto_shrine` | `amenity:place_of_worship`, `building:church`, `building:cathedral`, `building:chapel`, `building:mosque`, `building:synagogue`, `building:temple`, `building:shrine` |
| **park** (free by default) | `park`, `national_park`, `state_park`, `garden`, `plaza`, `fountain`, `hiking_area`, `sculpture` | `leisure:park`, `leisure:garden`, `leisure:nature_reserve`, `place:square`, `highway:pedestrian`, `tourism:viewpoint`, `tourism:artwork`, `amenity:fountain` |
| **no price** | `tourist_attraction` alone, `zoo`, `aquarium`, `amusement_park`, `botanical_garden`, `visitor_center`, `observation_deck`, and anything else | `tourism:attraction` alone, `tourism:zoo`, `tourism:aquarium`, `tourism:theme_park`, `historic:memorial`, and anything else |

Notes on the Google names: the culture and worship groups (`art_museum`, `castle`, `cultural_landmark`, `fountain`, `historical_place`, `history_museum`, `monument`, `sculpture`, `buddhist_temple`, `shinto_shrine`) come from a search summary of the current Places API (New) place types page; the park group, `plaza` and `observation_deck` are from my memory of that page. **Check every string on the live Table A page before coding** (it was blocked), and fall back to "no price" for a string that is not found. `place_of_worship` is, I believe, a Table B (response only) type, which is fine for reading `types`.

### Rules for picking one when a place has several types
1. Look for **museum** first. A museum inside a church or castle is a museum.
2. Then **church**. Many churches also carry `historical_landmark`, and charging a church as a monument would show a wrong price. Wrong high is worse than wrong low, and the traveler can edit.
3. Then **monument**.
4. Then **park**.
5. Otherwise **no price**. `tourist_attraction` alone means nothing about cost (Trevi Fountain is free, the Colosseum is not).
- Known weak spots: big cathedrals that charge (Sagrada Familia, Duomo di Milano, St Paul's, Seville) will show as free. The named sights table in `defaults.md` section 5 should override by `placeId` or name, and "Edit to your real price" covers the rest. Botanical gardens and some parks charge; they are "no price", not free.
- OSM tagging varies by country. Treat the map as a guess and keep the label "Estimate".

### What to store (suggestion for software-architect)
Store **one short string**, not the raw type array: `ticket: "museum" | "monument" | "church" | "park"`, written when the stop is added (pick, typed search with Photon or Nominatim, or list import), and leave it out when unknown. It needs an entry in `STOP_FIELDS` in `store.js` (the whitelist drops unknown fields), about 10 bytes per stop. Stops added before this change have no `ticket`; the Budget view should show them as "no price" and let the traveler set a type, and must **not** make a lookup to fill them in (a lookup is a paid call for Google stops). Also keep the `website` string from OSM `extratags`/Photon `extra.website` if she wants "official site" links; skip it for Google stops (Enterprise field).

### Paid Google calls added by this feature
- Rates: 0 (Frankfurter, not Google).
- `placePrediction.types`: 0.
- `types` added to the existing `fetchFields` after a pick: 0 extra requests; SKU unchanged if the Essentials listing holds (to confirm).
- List import: 0 extra (already one Pro Text Search per place; `types` is in that tier).
- Not to add: `primaryType`, `primaryTypeDisplayName` (Pro, would raise the autocomplete pick), `websiteURI`, `regularOpeningHours`, `rating` (Enterprise).
- Free searches (no key): 0 calls added, since Photon and Nominatim already return the fields.

## Handoffs

- `software-architect` (Vittorio), **rates helper shape.** Suggested: one module-level `rates` object `{ base: "USD", date: "2026-12-04", fetchedAt: <ms>, quotes: { EUR: 0.8721, JPY: 154.32 } }` plus small pure functions `fxLoad(codes)` (returns the object or `null`), `usdTo(amount, code)` and `toUsd(amount, code)` that return `null` when the code is missing. Build the request from a de-duplicated list of the trip's local currency and the home currency, minus USD; make no call when the list is empty. Keep a last good copy in `localStorage` (try/catch) so a failed fetch can still show yesterday's rate marked with its date; treat a copy over 7 days old as stale. Keep the "rate she enters once" from `defaults.md` as the manual fallback and let it win over the fetched one if she set it. Add the country to currency table (about 50 countries; euro area to EUR) and the `ticket` stop field (`STOP_FIELDS` in `store.js`, section 4). Rates are central bank reference rates and may not be stored as Google data, so no 30 day limit applies.
- `mobile-pwa` (Nico), **fetch code.** One `fetch("https://api.frankfurter.dev/v2/rates?base=USD&quotes=...")` when the view opens, no custom headers, no retry loop. Use `AbortController` with about 8 seconds timeout (server limit is 90 s, far too long for a phone with a weak signal). Check `navigator.onLine === false` first and skip the call. States to design: loading (show USD amounts at once, add the second currency when it arrives), offline or timeout (USD only plus the last saved rate with its date), HTTP 503 (read `Retry-After`, say "try again later", do not auto retry), 404 or 422 (a currency not covered: show USD and say "no rate for {code}"), empty array or missing code (same as not covered), `response.json()` failing (treat as error). Validate that `rate` is a finite number greater than 0 before use. Escape any code or text that goes to `innerHTML` with `esc()`. If a service worker is added later, leave this request out of its cache.
- `security` (Bruno), **CSP.** Review adding `https://api.frankfurter.dev` to `connect-src` in the site-wide report-only rule at `_headers` line 15, and the four mirror copies in section 2. Confirm `/agents.html` and `/agents` stay unchanged. Decide whether to promote the policy to enforcing after the live map check. The answer is public data with no key and no user data sent; the new third party sees the visitor's IP and the page origin only. Treat the response as untrusted: numbers only, validated.
- `qa-engineer` (Tess): open every link in section 3 in a real browser on desktop and phone (this session could not), including a city with a space and accent (for example "Zürich" and "New York") for the Maps, Booking and Rome2rio links; check the live Frankfurter answer and CORS header once the hosts are allowed. Stub Frankfurter with `page.route` in tests (success, 503 with `Retry-After`, 422, empty array, timeout, offline).
- `meta-agent` (Ada): add a knowledge note `knowledge/maps-places-integration/docs/frankfurter-rates-api.md` from this file once the live check is done (source links: https://frankfurter.dev, https://api.frankfurter.dev/v2/openapi.json, https://github.com/lineofflight/frankfurter). Also `places-text-search-new.md` lists `types` under Pro only; that holds for Text Search, but Place Details (the `fetchFields` after an autocomplete pick) lists `types` in Essentials. The note should say which request type it is talking about and add the Place Types Table A list. Both need re-checking against the live pages.

## Questions
- Should the session network allow `api.frankfurter.dev`, `developers.google.com` and the travel sites so I can complete the live checks? Until then every "unverified live" item above stays open.
- Does Chiara want a church that is also a paid attraction (Sagrada Familia, St Paul's, Duomo di Milano) handled by the named-sights table only, or should a church type be "no price" instead of "free" when the stop has no price row?

## Live check (2026-12-07, by the orchestrator through a fetch service, not a browser)

`GET https://api.frankfurter.dev/v2/rates?base=USD&quotes=EUR,JPY,COP,VES,ARS` returned HTTP 200,
`application/json; charset=utf-8`:

```json
[{"date":"2026-12-07","base":"USD","quote":"ARS","rate":1618.78},
 {"date":"2026-12-07","base":"USD","quote":"COP","rate":3514.12},
 {"date":"2026-12-07","base":"USD","quote":"EUR","rate":0.92307},
 {"date":"2026-12-07","base":"USD","quote":"JPY","rate":160.79},
 {"date":"2026-12-07","base":"USD","quote":"VES","rate":934.47}]
```

- The array shape is confirmed: one object per pair with `date`, `base`, `quote` and `rate` (1 USD = `rate` units).
- COP, ARS and VES are in the default answer today.
- Rows come sorted by quote code, not in request order.
- Still not checked live: the CORS header seen by a browser page. Stub Frankfurter in tests.
