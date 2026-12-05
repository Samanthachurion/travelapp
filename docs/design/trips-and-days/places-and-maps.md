# Trips and days: places and maps design (Marco)

> **Verified on 2026-12-05 (main session, through a web search of Google's own pages):** the storage rule is as this doc remembers it.
> Google's "Policies and attributions for Places API" page says Places content must not be pre-fetched, cached or stored, with two
> exceptions: the **place ID** may be stored indefinitely, and **latitude and longitude** may be cached for up to 30 consecutive
> calendar days (Places, Geocoding and Routes all grant this). So **opening hours can't be saved with a stop**: store the place ID
> and fetch hours fresh when the traveler plans days (option A). Sources:
> https://developers.google.com/maps/documentation/places/web-service/policies#data-storage and
> https://cloud.google.com/maps-platform/terms/maps-service-terms (section 5.4 in the archived 2020 copy).
> Open question for `security`: today the app keeps Google's `formatted` address, `city` and `lat/lng` in the browser with no time limit.
> The other `[verify]` items (SKUs, prices, waypoint caps, type names) are still unverified.

Date: 2026-12-05. Scope: Phase 1 (ideas 2, 4, 5) and the Phase 2 preview (ideas 6 to 8) from `docs/ideas.md`.
Design and research only; no app code was changed.

## Read this first: what could and could not be checked

- **developers.google.com and nominatim.org were unreachable from this session** (DNS failed in WebFetch; the proxy
  refused with HTTP 403 in curl). Every Google statement below is therefore **from memory and the knowledge folder,
  not re-read today**. Each one is marked `[verify]` with the page to open. Do not build on a `[verify]` line,
  especially prices and the 30-day / storage terms, until someone with access has read the page. The network
  settings for the session need `developers.google.com` (and `nominatim.org`) allowed to finish this.
- **Read today (2026-12-05):** the Photon API doc, https://raw.githubusercontent.com/komoot/photon/master/docs/api-v1.md
  (results carry an `extra` object "containing any extra tags, if available", plus `osm_type` and `osm_id`; structured
  search has a `district` parameter "as in city district or suburb"). The live Photon server (photon.komoot.io) was also
  blocked, so I could not test what `extra` contains for a real museum.
- Knowledge folder notes (retrieved 2026-11-29) used: `places-text-search-new.md`, `places-autocomplete-data.md`,
  `google-maps-policies-caching.md`, `google-geocoding-service.md`, `photon-api.md`, `nominatim-search-and-usage-policy.md`.
  There is **no note yet** for Place Details/Place class fields, Nearby Search, Routes, or Maps URLs. Suggest meta-agent
  adds them once the pages can be read (see Handoffs).

## 1. Opening hours

### Fields (Maps JavaScript API, Places library (New), `Place.fetchFields`)
Source: https://developers.google.com/maps/documentation/javascript/place-class-data-fields and
https://developers.google.com/maps/documentation/javascript/reference/place `[verify]` (not reachable 2026-12-05).

| Need | Field | SKU (from memory, `[verify]`) |
|---|---|---|
| Stable ID | `id` | Essentials (IDs only), no extra charge inside a bigger request |
| What we fetch today | `formattedAddress`, `location`, `addressComponents`, `displayName` | Pro |
| Closed for good / for now | `businessStatus` | Pro |
| Time zone offset | `utcOffsetMinutes` | Pro (I believe; could be Enterprise) |
| Weekly hours | `regularOpeningHours` | Enterprise |
| Next 7 days incl. holiday changes | `currentOpeningHours` | Enterprise |
| Secondary hours (kitchen, pick-up) | `regularSecondaryOpeningHours`, `currentSecondaryOpeningHours` | Enterprise |

Rule confirmed in our knowledge note (Text Search, retrieved 2026-11-29): the request "is billed once, at the highest
SKU among the requested fields". So adding `regularOpeningHours` to a call that is Pro today makes **that whole call**
Enterprise. List prices (my memory, `[verify]` on https://developers.google.com/maps/billing-and-pricing/pricing):
Pro about $17 per 1,000, Enterprise about $20 per 1,000, with monthly free caps per SKU (roughly 5,000 Pro and
1,000 Enterprise since the March 2025 change). The step up per stop is small (about $3 per 1,000), but the free cap
is much lower, so a heavy month hits billing sooner.

### Hours shape (what the app must handle)
`regularOpeningHours.periods[]`: each period has `open` and optional `close`, each `{ day, hour, minute }` with
`day` 0 = Sunday to 6 = Saturday, in the **place's local time**. Quirks `[verify]`:
- Open all day, every day: one period, `open` Sunday 00:00, no `close`.
- Overnight (bars): `close.day` is the next day. A period belongs to the day it **opens**.
- Split hours (lunch break): two periods on the same `day`.
- No `regularOpeningHours` at all: hours unknown. Treat as "unknown", never "closed".
- `weekdayDescriptions[]` is ready-made localized text ("Monday: Closed"). Show this to the traveler; do not rebuild it.
- `currentOpeningHours` adds `specialDays[]` (dates with exceptional hours) and `periods[].open.date`, **only for the
  next 7 days**. A trip planned for a date more than a week away has no holiday data at all.

### One fetch per stop, in the same call
- **New stop through Autocomplete:** `choose()` ends the session with `fetchFields`. Put `id`, `regularOpeningHours`,
  `utcOffsetMinutes`, `businessStatus` in that same list. Autocomplete requests inside the session are free once a
  place is picked, so the stop costs **1 paid call (Enterprise)**, not Pro plus a second call.
- **New stop through list import:** `Place.searchByText` already runs once per place. Add the same fields. Cost becomes
  Enterprise instead of Pro per place: **59 Enterprise Text Search calls** for the 59-place list, no extra calls.
- **Existing stops (no place ID today):** one `searchByText` per stop to backfill, 1 Enterprise call each. Do it
  only when the traveler opens "Plan days", and show the count first ("12 stops need hours: about 12 lookups").
- **Stops with no key:** zero Google calls (see "OSM stops" below).

### What we may store `[verify, highest risk in this document]`
- `knowledge/.../google-maps-policies-caching.md` (from https://developers.google.com/maps/documentation/javascript/policies,
  retrieved 2026-11-29): place IDs "can be stored indefinitely"; latitude/longitude may be cached up to 30
  consecutive calendar days.
- My memory of the Service Specific Terms (https://cloud.google.com/maps-platform/terms/maps-service-terms, not
  re-read): only place ID and (temporarily) lat/lng are exempt from the no-caching rule. **Opening hours, address text,
  names and ratings are not on the exempt list.** If that is right, `docs/ideas.md` idea 2 ("save them with the stop")
  is **not allowed as written**, and today's stored `formatted` and `city` already sit in the same grey area (the
  skill and the knowledge note already flag this).
- Options (Bruno and the user decide, see Questions):
  - **A. Store place ID only; hold hours in memory for the page session.** Compliant. Cost: one Enterprise call per
    stop each time the traveler opens a plan after a reload. Mitigate by fetching only for the day being viewed.
  - **B. Store hours with a fetched-at date and refetch after N days.** Only if the terms are read and allow it. N is
    not known; do not guess.
  - **C. Store our own value the traveler enters** ("closed Mondays", typed by them). Always allowed, no Google calls,
    but loses the main selling point.
  - Recommendation: **A** now, make the code keep hours in a `Map` keyed by place ID, so B is a one-line change later.

### "Is it open on date D?" (including time zones)
1. The traveler picks a **calendar date** for the day tab. Weekday of that date: `new Date(Date.UTC(y, m - 1, d)).getUTCDay()`
   (0 = Sunday, same as Google). Do not use local `Date` parsing of "2027-03-10"; it can shift a day in some zones.
2. Because Google's hours are already in the place's local time, **no time-zone conversion is needed to answer "open on
   that weekday?"**: the date and the place are both local to the same city. Result: `open` if a period opens that
   weekday; `closed` if none opens that weekday **and** no overnight period from the previous weekday runs into it
   (only matters for times, not for "is the place usable that day"); `unknown` if no hours.
3. For a time-of-day check ("open at 10:30"), compare the local clock time against periods; still no conversion if the
   traveler thinks in destination time. Convert only for "open right now" or when the user's device is somewhere else:
   `place.isOpen(date)` in the JS library does this using `utcOffsetMinutes` `[verify]`. Otherwise
   `localNow = utcNow + utcOffsetMinutes`.
4. Holiday dates: use `currentOpeningHours.specialDays` only when D is within 7 days; otherwise label the result
   "usually open Tuesdays" and keep the "check the official site" line the `sights-hours-and-bookings` skill requires.
5. Do not bake in DST rules: `utcOffsetMinutes` is a snapshot for today and can differ on D. Another reason to avoid
   absolute-time maths for future dates.

### Stops found through Photon or Nominatim (no key)
- **Photon:** the doc read today says results carry an `extra` object "of any extra tags, if available" and the
  properties include `osm_type` / `osm_id`. From memory, `extra.opening_hours` is present when the OSM object has the tag
  (`[verify]` against a live museum query: `https://photon.komoot.io/api/?q=Museo%20Egizio&limit=1`).
- **Nominatim:** `extratags=1` adds an `extratags` object that includes `opening_hours` when mapped
  (`[verify]` at https://nominatim.org/release-docs/latest/api/Search/, unreachable today). Same 1 request per second
  policy, no extra cost.
- **Format:** the OSM `opening_hours` grammar, for example `Mo-Sa 09:00-19:00; Su off; PH off`, `Tu-Su 10:00-18:00`,
  `24/7`, `sunrise-sunset`, `Mo-Fr 09:00-12:00,14:00-18:00`, with `PH` (public holiday) and `SH` rules. Not
  everyone is covered: many OSM places have no tag. OSM data is open (ODbL), so it **may be stored** with attribution.
- **Design:** write a small parser for only the simple forms (`Mo-Fr`, comma weekday lists, `off`, `24/7`, time
  ranges, `;` rules). Anything else (PH, SH, week numbers, months, sunrise) gives `unknown` and shows the raw text
  with "check the official site". No new library (rule: no npm in the app).
- OSM stops have no Google place ID, so they cannot use idea 2 through Google; they use the OSM tag or show "hours
  unknown".

## 2. Neighborhoods

Address component types, in order to try (from memory, `[verify]` at
https://developers.google.com/maps/documentation/geocoding/requests-geocoding#component-types):
`neighborhood` then `sublocality_level_1` then `sublocality` then `sublocality_level_2`. Not `administrative_area_level_3`
for this: in Italy that is the **comune** (the city), the field we already use for the city.

| Country | What Google tends to return (my memory; `[verify]` by test) | Reliability |
|---|---|---|
| US (New York) | `neighborhood` ("Greenwich Village"), `sublocality_level_1` is the borough ("Manhattan") | Good for neighborhood |
| Mexico (CDMX) | `sublocality_level_1` often the colonia ("Roma Norte"); locality "Mexico City" | Good |
| Japan (Tokyo) | `locality` can be the ward ("Chiyoda City"); `sublocality_level_1` the area ("Marunouchi"); numbered blocks as levels 2 to 4 | Good, but the "city" can be a ward, which already splits groups wrongly |
| France (Paris) | `sublocality_level_1` = arrondissement ("7th arrondissement") | Arrondissement, not quartier |
| UK (London) | `postal_town` London; `sublocality_level_1` borough-like ("Westminster") or `neighborhood` | Patchy |
| Italy (Rome) | Often none; rioni (Trastevere, Monti) seldom appear | Poor |

Conclusion: **never rely on it**. Treat it as an optional label.

**Fallback (free, always works):** cluster stops inside a city by distance. Greedy: sort by `nearestOrder`, start a new
cluster when the next stop is farther than about 1.0 km (straight line) from the cluster's centre. Name a cluster by
the most common neighborhood label among its stops; if none, "Near <name of its first stop>". This also applies to
OSM stops and works with no key. Photon `district` / `locality` and Nominatim `address.suburb`, `neighbourhood`,
`quarter`, `city_district` can feed the label `[verify Nominatim; Photon `district` is in the structured-search doc read today]`.

Cost: zero. `addressComponents` is already requested. Store it as one extra string per stop (subject to the storage
question above: it is Google content).

## 3. Walking time

**Recommendation: free estimate from straight-line distance, shown as "about 12 min walk".**
- `minutes = km(a, b) * 1.3 / 4.8 * 60`. The 1.3 detour factor matches the "20 to 40% longer" note in the
  `getting-around` skill (grids lower, old centres higher); 4.8 km/h is an easy tourist pace (Google's own walking
  estimates sit around 5 km/h, `[verify]`).
- Round to the nearest 5 minutes above 10, show "under 5 min" below 400 m. Never show seconds.
- 25-minute flag threshold = 25 / 60 * 4.8 / 1.3 = **about 1.5 km** straight line. Use that number for "gap over 25 min".
- Add an "approx." wording; the app already says distances are straight-line.
- Known failures: rivers and hills, Venice, long motorway barriers. Honest wording covers it.

**Paid alternative:** Routes API Compute Routes / Compute Route Matrix (New), the Maps JS `Route` class, or the legacy
Distance Matrix (legacy since March 2025; do not start new work on it) `[verify]`
(https://developers.google.com/maps/documentation/routes/usage-and-billing). Roughly $5 per 1,000 routes at the basic
tier (walking has no traffic, so basic), $10 at the next tier `[verify]`. A 6-stop day has 5 legs: 5 calls, about
$0.025. A 10-day trip about $0.25. Cheap in money, but each recompute (reorder, add stop) pays again, needs the
Routes API enabled on the key (key restriction change, `security`), and gives no gain when the traveler only needs
"is this walkable". Offer later as an optional "exact times" button if travelers ask. Not for Phase 1.

## 4. "Open this day in Google Maps"

Source: https://developers.google.com/maps/documentation/urls/get-started `[verify]`, not reachable today. Free; no API
key, no billing.

- Today's code builds `https://www.google.com/maps/dir/?api=1&travelmode=walking&origin=lat,lng&destination=lat,lng&waypoints=lat,lng|lat,lng`,
  which is the documented shape. `api=1` is required. `travelmode` values: `driving`, `walking`, `bicycling`, `transit`
  (and `two-wheeler`). `dir_action=navigate` starts turn-by-turn on mobile.
- **Waypoint limit:** the documentation states a cap; my memory is 9 waypoints on desktop and a **lower number on
  mobile apps** (some sources say 3). `[verify]` and **test on a real iPhone and Android**. A day of 4 to 6 stops needs
  4 waypoints (origin + 4 + destination) if the hotel is not a stop. Design for a safe limit: if the day has more
  stops than the tested limit, split into several links ("Part 1: stops 1 to 5", "Part 2: stops 5 to 9", sharing the
  boundary stop). Today's `directionsLink()` has no cap.
- **Place IDs:** `origin_place_id`, `destination_place_id` and `waypoint_place_ids` (pipe-separated, same order and
  count as `waypoints`). From memory, the ID parameters **only work when the matching text or lat,lng parameter is
  also given** (`origin` is still required). With IDs Google shows the real place name and details instead of bare
  coordinates; with coordinates alone the pins are unnamed. Use IDs only when **every** stop in the link has one
  (mixed lists would misalign the order); otherwise coordinates only. Place IDs are storable (see above), so this
  is the one Google datum we can keep forever and use here for free.
- **Hotel as the start** (idea 3): hotel is `origin` and also `destination` for a round trip.
- **Length:** keep the URL under about 2,000 characters; 6 stops with coordinates and IDs is well under.
- **Mobile behavior** `[verify on devices]`: with the Google Maps app installed, the link opens the app (iOS and
  Android) with the route and a Start button; without it, the mobile web. In an installed home-screen web app (PWA)
  on iOS the link may open inside the in-app browser; test it with `mobile-pwa`. Keep `target="_blank"` and
  `rel="noopener"` as now.
- One-stop days: use the `search` URL already in `directionsLink()` (`api=1&query=...` plus `&query_place_id=ID` when known).
- Not possible with a URL: dates, times of day, or opening hours. The link cannot carry the plan's schedule.

## 5. Phase 2 preview: Nearby Search (New)

Source: https://developers.google.com/maps/documentation/javascript/nearby-search `[verify]`, unreachable today.

- Call: `Place.searchNearby({ fields, locationRestriction: { center, radius }, includedPrimaryTypes: [...],
  maxResultCount: 20, rankPreference: SearchNearbyRankPreference.POPULARITY, language, region })`. Radius up to
  50,000 m; `maxResultCount` 1 to 20; **no pagination** (20 is the most per call).
- **Types** (must come from Table A "supported types" at
  https://developers.google.com/maps/documentation/places/web-service/place-types `[verify each name]`; I will not
  guess spellings): museums `museum`; galleries `art_gallery`; landmarks `tourist_attraction`, `historical_landmark`,
  `cultural_landmark`, `monument`; historic sites `historical_place`; markets `market`, `farmers_market`; viewpoints
  `observation_deck` (I am not sure a plain "viewpoint" type exists; check); religious `church`, `mosque`,
  `hindu_temple`, `synagogue`, `place_of_worship`; parks `park`. `includedPrimaryTypes` matches only the **primary**
  type, so a famous church tagged `tourist_attraction` first would be missed; use `includedTypes` (any type) for
  discovery and `includedPrimaryTypes` to cut noise. Chips for Phase 2 idea 7 map to these lists, one list per chip.
- **Ranking:** `POPULARITY` is Google's own sort (default), not review count. For idea 8 ("most reviewed"), request
  `userRatingCount` and `rating`, sort in the browser by a score such as `rating * log10(userRatingCount)`, drop
  places with fewer than about 200 ratings, and label it "ranked by rating and number of reviews". `minRating` is not
  a Nearby Search option (it is on Text Search).
- **Cost per call (`[verify]`):** Nearby Search Pro about $32 per 1,000 if only Pro fields (`displayName`, `location`,
  `types`, `formattedAddress`, `id`); **Enterprise about $35 per 1,000 once `rating`, `userRatingCount` or
  `regularOpeningHours` are requested**. That is about $0.035 per day-search. A 10-day trip is $0.35; one chip
  change that re-searches multiplies it. Idea 6 says "one paid search per trip day": keep it that way with **one call
  per day** using all chip types together, then filter by chip in the browser. Cache results in memory for the
  session and do not re-search on re-render. Free monthly caps are small; set a quota and a budget alert (CLAUDE.md
  key rules) before shipping.
- **Search area:** centre = the day's centroid, radius = farthest stop from the centroid + 500 m, clamped 600 to
  3,000 m. Then drop places the traveler already has (match by place ID: another reason to store it).
- **Key only.** With no key, Photon cannot do "nearby by type" (its `q` search needs text; `osm_tag=tourism:museum`
  filters but is still a text search). Free option for later: OSM Overpass API, with its own fair-use rules; not
  designed here.
- Storage: results are Google content; keep them in memory only, store nothing but a place ID if the traveler taps Add.

## What blocks this in today's code

1. **No place ID is stored anywhere.** `suggestGoogle().resolve()` and `searchGooglePlace()` do not request `id`;
   `geocodeGoogle()` has `results[0].place_id` free in the response and drops it. A stop's saved shape
   (`store.js` line 10: `{ id, name, note, address, formatted, city, lat, lng, added }`) has no field for it. Photon's
   `osm_type` and `osm_id` are dropped too. Needed: `placeId`, `source` ("google" or "osm"), `osmRef`, `neighborhood`,
   and a way to say hours are unknown. This is a `software-architect` data-model change plus a Store migration
   (existing stops get `placeId: ""`).
2. **Every resolver returns `{ formatted, city, lat, lng }`.** Three code paths (`geocodeGoogle`, `suggestGoogle`,
   `searchGooglePlace`) plus `geocodeOSM` and `suggestPhoton` each build this by hand, and `cityFrom` is separate again.
   One shared "place from result" function should add `placeId`, `neighborhood` and `hours` in one place.
3. **Storage terms.** The app stores Google `formatted`, `city`, lat/lng with no time limit; hours would join them.
   Decide (Questions 1) before the hours field is added to the schema.
4. **`organize()` groups by exact `city` string.** Neighborhood groups and day splitting add a second level;
   Tokyo-style ward results already split one city into several. Normalise first (the skill already says so).
5. **`directionsLink()` has no waypoint cap and no place IDs.**
6. **Billing step-up:** adding hour fields moves the add-stop and list-import calls from Pro to Enterprise; a
   backfill for existing stops costs a call each. Needs a visible "N lookups" confirmation, as the performance skill asks.
7. **Photon call ignores `extra`;** nothing requests `extratags` from Nominatim. Both are free changes.
8. **`google-maps-platform` skill is out of date** where it says `region=IT`, Geocoder restricted to IT and
   `includedRegionCodes: ["it"]`; the code (line 226) now loads worldwide. Skill update for `meta-agent`.
9. **Key restrictions:** a Routes call (if ever added) would need Routes API on the key; today only Maps JavaScript,
   Geocoding and Places (New).

## Cost summary (paid Google calls this design adds)

| Feature | New paid calls | SKU change |
|---|---|---|
| Hours when adding a stop | 0 extra; the one existing call goes Pro to Enterprise | Pro to Enterprise per stop |
| Hours in list import | 0 extra; each Text Search goes Pro to Enterprise | Same, x59 for the 59-place list |
| Backfill of old stops | 1 Enterprise call per old stop, once (or per plan session under option A) | new |
| Neighborhood label | 0 | none |
| Walking time estimate | 0 | none |
| Open in Google Maps | 0 | none |
| Must-sees (Phase 2) | 1 Nearby Search per day (Enterprise if ratings requested) | new |

With no key every Phase 1 item still works: hours from OSM when present (else "unknown"), neighborhoods from OSM
labels or distance clusters, walking time and the Maps link unchanged. Phase 2 requires a key and says so.

## Test ideas for QA (stubs; not live)
- Hours: stub Place with a Monday-closed period set; day tab on a Monday shows "Closed Mondays".
- No-hours place shows "Hours unknown", not "Closed".
- Overnight and split-hour periods; `24/7` OSM string; unparseable OSM string shows raw text.
- Date maths: `2027-03-10` gives Wednesday in any browser time zone (test with TZ set to Pacific/Auckland and America/Los_Angeles).
- Walking: two points 1.5 km apart give about 25 min and the flag; two points 100 m apart give "under 5 min".
- Link: day with 9 stops splits into two links sharing a boundary stop; IDs used only when every stop has one.
- Not testable by stub: real Google field SKUs, real mobile app handoff, real waypoint limits.
