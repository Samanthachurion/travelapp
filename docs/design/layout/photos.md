# Free place photos (Wikipedia and Wikimedia Commons)

Owner's choice: free photos from Wikipedia / Commons first; a place with no free photo shows an icon. No Google Place Photos
(they cost money and may not be stored). Code: `photos.js`. Test: `knowledge/maps-places-integration/examples/06-photos.mjs`.

## Verified live (2026-12-08, by the orchestrator through Firecrawl)

The orchestrator ran the live checks. Corrections to my first draft are in the sections below (thumbnail host, `index` can be -1, `normalized`).
The original draft said "not verified"; what remains unconfirmed is marked (check).

## Old note

The sandbox blocks Wikimedia hosts and no Firecrawl tool was available to this agent, so the endpoint shapes below come from the
MediaWiki documentation and memory, and the test stubs follow them. **Nothing here was compared with a real response for Duomo di
Milano, Galleria Vittorio Emanuele II, Castello Sforzesco, the Colosseum, Naviglio Grande or a small place with no article.** Someone
with open network access (the orchestrator via Firecrawl, or `qa-engineer` in a real browser) should run the URLs under
"Live check" and compare. The points most likely to differ are marked (check).

## Endpoints

All GET, JSON, `format=json&formatversion=2&origin=*` (origin=* is the CORS switch for anonymous reads), no cookies.

1. **Articles near the point** (per language, `https://{en|es|it}.wikipedia.org/w/api.php`):
   `action=query&generator=geosearch&ggscoord=45.4642|9.1919&ggsradius=250&ggslimit=10&ggsnamespace=0&prop=pageimages|coordinates&piprop=name&pilicense=free&colimit=max`
   Answer: `{ "batchcomplete": true, "query": { "pages": [ { "pageid": 1, "ns": 0, "title": "Milan Cathedral", "index": 1,
   "coordinates": [ { "lat": 45.4641, "lon": 9.1917, "primary": true, "globe": "earth" } ], "pageimage": "Milan_Cathedral.jpg" } ] } }`.
   `index` is the distance order. A page without a picture has no `pageimage`. No results: `query` is absent (check).
   `pilicense=free` keeps fair-use images (logos, posters stored on one Wikipedia) out (check that the default is not already `free`).
2. **Title search** (only when step 1 finds nothing, first language only): the same with `generator=search&gsrsearch=<name> <city>&gsrnamespace=0&gsrlimit=5`.
3. **Licence and thumbnail** (Commons, `https://commons.wikimedia.org/w/api.php`): one query for the candidate files (the API accepts up to 50 titles):
   `action=query&prop=imageinfo&titles=File:A.jpg|File:B.jpg&iiprop=url|size|mime|extmetadata&iiurlwidth=250&iiextmetadatafilter=Artist|LicenseShortName|License|NonFree|Restrictions`
   Answer: `pages[]` with `title: "File:A.jpg"` and `imageinfo[0] = { thumburl, thumbwidth, thumbheight, url, width, height, mime,
   descriptionurl, extmetadata: { Artist: { value: "<a href=...>Jane Doe</a>" }, LicenseShortName: { value: "CC BY-SA 4.0" },
   License: { value: "cc-by-sa-4.0" }, NonFree?: { value: "true" }, Restrictions?: { value: "trademarked" } } }`.
   A file that is not on Commons (a local, usually non-free, Wikipedia file) comes back `missing: true`: it is skipped.

Requests per stop: at most 3 geosearches (UI language, the stop's country language, English), 1 title search, and a Commons query
after each step that found candidates. Typical stop with a photo: 2 requests. A stop with none: 4 to 5, then 7 days of silence.

### Live check (run these and compare)
```
https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&generator=geosearch&ggscoord=45.4642|9.1919&ggsradius=250&ggslimit=10&ggsnamespace=0&prop=pageimages|coordinates&piprop=name&pilicense=free&colimit=max
https://it.wikipedia.org/w/api.php?...same with ggscoord=45.4705|9.1906  (Galleria Vittorio Emanuele II)
https://it.wikipedia.org/w/api.php?...ggscoord=45.4705|9.1794             (Castello Sforzesco; en title is "Sforza Castle")
https://en.wikipedia.org/w/api.php?...ggscoord=41.8902|12.4922            (Colosseum)
https://it.wikipedia.org/w/api.php?...ggscoord=45.4533|9.1690             (Naviglio Grande)
https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&prop=imageinfo&titles=File:<pageimage>&iiprop=url|size|mime|extmetadata&iiurlwidth=250&iiextmetadatafilter=Artist|LicenseShortName|License|NonFree|Restrictions
```

## Matching a name to an article

Names are lowercased, accents and punctuation removed, small words dropped (`di`, `the`, `de`...). A candidate's score is the share of the
stop's name words found in the title (a word also matches when one starts with the other and is 5+ letters long: `Sforzesco` ~ `Sforza`),
and the title must not be mostly other words. Near the point (250 m) a score of 0.66 is enough; a title search needs 0.8 and any
article point within 5 km. A translation does not match (`Castello Sforzesco` vs `Sforza Castle`), which is why the stop's country
language is tried too. A wrong photo is worse than an icon, so the matching is strict.

## Licence rules

Accepted: CC BY and CC BY-SA (any version), CC0, public domain (`LicenseShortName` or `License`: `cc-by-*`, `cc-by-sa-*`, `cc0`, `pd*`).
Skipped: CC BY-NC, CC BY-ND, GFDL alone, "Fair use", `NonFree=true`, `Restrictions` containing trademarked / insignia / currency.
Skipped files: not JPEG, PNG or WebP (so no SVG diagrams, GIF, TIFF, PDF); file name with a whole word like logo, flag, map, locator,
diagram, plan, coat of arms, seal, emblem, icon, banner (also in Spanish and Italian); under 200 x 120 px or a very long strip.
Credit: `Artist` as plain text (tags removed repeatedly, `<script>`/`<style>` blocks removed, entities decoded once, `<` and `>` dropped,
control and direction characters removed, 100 characters), `Unknown author` if empty. Shown as `Photo: Jane Doe, CC BY-SA 4.0`, linked to the
Commons file page. CC BY and BY-SA require author, licence and a link; keep the credit on screen next to the photo (a detail view may
show it in full, a list row may show it small or on tap, but it must be reachable from the photo).

## Live facts that changed the code

- `imageinfo.thumburl` is on **`https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8a/File.jpg/250px-File.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail`**,
  `responsiveUrls["2"]` is the 500 px one, `url` is the original on `upload.wikimedia.org` (also with `utm_*`), `descriptionurl` the file page.
  The code accepts only these two hosts with a strict path, **cuts the query string off** (no tracking parameters are sent), and stores the host
  as a flag (`x`). `big` is used only when `responsiveUrls["2"]` is the same file at 500 px.
- Geosearch `index` can be -1 (nearest article); `pageimage` uses underscores (`Milan_Cathedral_from_Piazza_del_Duomo.jpg`) and may be an SVG
  (`Milano_in_Italy.svg`, skipped). Near the Duomo the English title is "Milan Cathedral", so "Duomo di Milano" matches on it.wikipedia only
  (the country language is tried). Near the Castello the it title is "Castello Sforzesco" (`Castello_Sforzesco_da_alto.jpg`); "Porta Giovia" has no image.
- No results: `{"batchcomplete":true,"limits":{"coordinates":500}}` (no `query`).
- Commons titles come back with spaces and `query.normalized` ([{from:"File:A_b.jpg", to:"File:A b.jpg"}]); the code compares with underscores and spaces alike.
  A missing file: `{"ns":6,"title":"File:...","missing":true,"imagerepository":""}`.
- `extmetadata`: `Artist.value` may have trailing spaces ("TUBS  "; trimmed), `Restrictions.value` may be an empty string, `NonFree` is absent for free files.
- `pilicense=free` made no visible difference in the answers checked (both looked normal); it stays as a harmless guard.

## Thumbnails

Wikimedia asks for its standard widths (20, 40, 60, 120, 250, 330, 500, 960 ...) and rate-limits others. So the list size is **250 px**
(not 160; it still looks sharp at 120 CSS px on a 2x screen) and the detail size is **500 px** (not 640). The 500 px URL is made from the
250 px one by swapping the width in the file name, only when the original is at least 500 px wide.

## Being gentle

- At most 2 requests in flight; lookups made in the same 80 ms are queued together; the same stop is looked up once however many callers ask.
- Only stops the app asks about (Nico calls `lookup` for visible rows and passes an `AbortSignal` that is aborted when a row scrolls away).
- No custom header. Wikimedia wants the client identified; browsers cannot set `User-Agent`, and `Api-User-Agent` is not a simple header, so it
  would add a CORS preflight to every call (and an older report says the preflight was refused, check). The browser's `Referer`
  (`https://tripsg.netlify.app/`, the origin only) identifies the site. If Wikimedia ever asks for more, add `Api-User-Agent` after testing.
- A 429 (or a rate-limit API error) pauses every lookup for 60 s. Any other failure is not cached and the same stop waits 60 s.
- Sent to Wikimedia: place name, city, coordinates rounded to 3 decimals (about 110 m; the owner chose this over 4 decimals on 2026-12-09). Never a trip name, a stop id, a place id or a note.
  The browser adds its normal request data (IP address, `Referer` origin) as for any website.

## Cache

`localStorage["itinerary-photos-v1"] = { v: 1, items: { <key>: { t, c } } }`, `c` is `null` (none found) or a compact photo
`{ u, w, h, b, c, l, g }` (path after `https://upload.wikimedia.org/wikipedia/commons/`, thumbnail size, 500 px possible, author, licence, file
name). Key: `p:<placeId>` when the stop has one, else `n:<normalized name>|<lat 3 decimals>,<lng 3 decimals>`. Capped at 2,000 entries
(oldest dropped), about 250 bytes each. Found photos are re-checked after 30 days (and shown stale until then; dropped from storage at 90
days); "none found" after 7 days. Written 400 ms after the last change and when the page is hidden. If storage is full or blocked the
memory copy stays and the app carries on. Everything read back is validated again (URL shape, no angle brackets), because storage can be edited.
Offline: `lookup` makes no request and returns what is cached. Wikimedia content is free to store, so this does not conflict with
`google-maps-policies-caching.md` (no Google data is in it).

## CSP

`connect-src` adds `https://en.wikipedia.org https://es.wikipedia.org https://it.wikipedia.org https://commons.wikimedia.org`;
`img-src` adds `https://thumb.wikimedia.org` (thumbnails) and `https://upload.wikimedia.org` (originals of small images). A wildcard `https://*.wikipedia.org` was rejected: it would allow reads from any of 300
language hosts although the code only ever asks three, and an exact list costs one line per new language (also change `LANGS` in
`photos.js`). The Agent Console CSP is unchanged (no photos there). The policy is still report-only on the main page.

## Open points

- Compare with live responses (above).
- The service worker (if any) should not cache `upload.wikimedia.org` images as opaque responses (each can count as several MB of quota); put `crossorigin="anonymous"` on the `<img>` (Wikimedia sends `Access-Control-Allow-Origin: *`) if photos should work offline.
- Languages: `LANGS` is en, es, it. Another interface language falls back to the country language and English.
