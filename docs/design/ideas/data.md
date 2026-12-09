# Ideas near your stops and in each city: data feasibility and API design (free Wikipedia and Wikidata)

Author: Marco (`maps-places-integration`). Date checked: **2026-12-09**. Status: design only, no app code written.
Companion: `docs/design/ideas/travel.md` (Chiara: interest list, Wikidata classes, ranking weights).

## 0. Read this first: what is verified and what is not

**Every Wikimedia host was blocked in this session** (`en.wikipedia.org`, `www.mediawiki.org`, `www.wikidata.org`,
`query.wikidata.org` path never reached, `api.wikimedia.org`, `doc.wikimedia.org`: proxy 403 "no rule or network setting
allows this host", DNS failure in WebFetch). I did not route around that. So:

- **No live response for Roma or Firenze was fetched by me.** Section 8 is a copy-and-run list for whoever has open network
  access (the orchestrator through Firecrawl, or `qa-engineer` in a real browser). Paste the results into section 9.
- Labels used below: **[live 12-08]** = checked live by the orchestrator on 2026-12-08 for photos (`docs/design/layout/photos.md`);
  **[docs]** = read in documentation through a search on 2026-12-09, mostly mirrors of the official API help pages, so
  re-check on the official page; **[memory]** = my recollection, not confirmed today; **[untested]** = my design or query, never run.
- Everything marked [memory] or [untested] must be run once before code is written. The design is built so that a wrong
  guess costs a constant or a query, not a rewrite.

## 1. Short answer

1. **Geosearch cannot find "top places in a city".** It sorts by distance, returns at most 500 per call and caps the radius at
   10 km. In central Rome the nearest 500 articles are mostly obscure. It is the right tool for "what is next to this stop"
   and a poor one for "what is famous".
2. **Use one Wikidata SPARQL query per city** (`wikibase:around`, no radius cap, ordered by sitelinks count, classes from
   Chiara's list), then **one or two Wikipedia calls per city** for page views, picture file name and short description
   (`titles=` up to 50, `prop=pageviews|pageimages|pageprops`), then **one Commons call** for licences. About **4 requests per
   city, 0 Google calls**, cached 14 days.
3. **"Near my stops" needs no request of its own.** Fetch the city once, compute distance to the nearest saved stop locally.
   Interests are also applied locally, so changing them never refetches, and **interests, stop names and trip names are never sent**.
4. Fallback if `query.wikidata.org` fails, is blocked, or moves (the Wikidata Query Service is migrating to a new backend in
   2026-2027 with new endpoint URLs [docs]): geosearch around the city centre and each stop, nearest 50, same Wikipedia call.
   Works, ranks worse. It adds no CSP host.
5. New CSP host: **`https://query.wikidata.org`** (connect-src) only. `www.wikidata.org` is not needed.

## 2. Endpoints

All reads, GET, JSON, no cookies, no custom headers (a custom header turns a call into a CORS preflight; `photos.js` made the
same choice).

### 2.1 Wikipedia geosearch (`https://en.wikipedia.org/w/api.php`)

| Item | Value |
|------|-------|
| Module | `list=geosearch` (prefix `gs`) or `generator=geosearch` (prefix `ggs`) |
| Centre | `gscoord=lat\|lng` (**latitude first**), or `gspage=<title>` |
| Radius | `gsradius` 10 to **10000 m** [docs] |
| Limit | `gslimit` max **500** for normal clients (5000 for bots) [docs]; default 10 |
| Filters | `gsnamespace=0`, `gsprimary=primary` (default; one primary coordinate per article), `gsprop=type\|name\|dim\|country\|region` |
| Order | nearest first; list form gives `dist` in metres; the generator form gives `index` (can be -1 for the nearest) [live 12-08] |
| No result | `{"batchcomplete":true,"limits":{"coordinates":500}}`, no `query` key [live 12-08] |

The generator form with `ggs` prefixes and `formatversion=2` is what `photos.js` already uses, so those parameters are proven [live 12-08].

Props added to the generator (each has its own limit; with many pages the answer carries a `continue` block that the
code must follow, with a hard cap on rounds):

| Prop | What we read | Limit |
|------|--------------|-------|
| `coordinates` | `lat`, `lon`, `primary` | `colimit=max` is 500 [live 12-08] |
| `pageprops` with `ppprop=wikibase_item\|wikibase-shortdesc` | the Wikidata id (`Q...`) and the one-line description | continues by `ppcontinue` [memory] |
| `pageimages` with `piprop=name`, `pilicense=free` | `pageimage`: Commons file name, underscores [live 12-08] | `pilimit` max **50** [memory] |
| `pageviews` with `pvipdays=60` | `pageviews: { "2026-10-11": 123, "2026-10-12": null, ... }` | `pvipdays` **1 to 60, default 60** [docs]; per-request page cap and `pvipcontinue` [memory] |

Real shape (verified, from photos): `{"batchcomplete":true,"query":{"pages":[{"pageid":1,"ns":0,"title":"Milan Cathedral","index":1,"coordinates":[{"lat":45.4641,"lon":9.1917,"primary":true,"globe":"earth"}],"pageimage":"Milan_Cathedral.jpg"}]}}` [live 12-08].
Expected extra fields, **[untested]**: `"pageprops":{"wikibase_item":"Q...","wikibase-shortdesc":"..."}` and `"pageviews":{"YYYY-MM-DD":n|null,...}`.
A page with no views data has `pageviews` absent or all `null`; the code treats null as 0.

- **CORS:** `origin=*` makes the API send `Access-Control-Allow-Origin: *`, with credentials off [docs, Wikimedia API etiquette]. `photos.js` runs on it [live 12-08].
- **Rate rules:** no fixed read limit for the action API; Wikimedia asks for a descriptive User-Agent, serial rather than parallel
  requests, and a stop on 429 with `Retry-After` [docs]. `maxlag` is for non-interactive jobs; interactive reads may omit it [docs].
  Browsers cannot set `User-Agent`; `Api-User-Agent` would add a preflight [docs]; we send neither, like `photos.js`.
  Plan: at most 2 in flight, 60 s pause on 429 (same constants as `photos.js`).
- **Response size [untested, estimate]:** `pageviews` carries 60 dates per page, about 1 KB, so 50 pages is about 50 KB per call.
  Fine on Wi-Fi; on mobile data it is another reason to fetch only 50 to 80 candidates per city.

### 2.2 Wikidata SPARQL (`https://query.wikidata.org/sparql?query=...&format=json`)

| Item | Value |
|------|-------|
| Method | GET (cacheable by the service) with `format=json`; POST `application/x-www-form-urlencoded` if the URL gets long |
| Headers | none needed: `format=json` replaces `Accept`, so no preflight |
| CORS | browser apps call it widely, and I recall `Access-Control-Allow-Origin: *` **[memory, must verify]** |
| Timeout | the service kills long queries (I recall 60 s) [memory]; set our own abort at **20 s** |
| Rate rules | one client gets a limited share of server time; a 429 carries `Retry-After`, ignoring it leads to temporary 403 bans [docs, Wikidata:Data access]; "set the lowest timeout that makes sense" [docs]; failing queries count against you [memory] |
| Radius | `wikibase:around` takes **kilometres**, no 10 km cap [docs]; centre is a WKT literal, **longitude first** |
| Migration | the manual warns of a new backend and new endpoint URLs for "v2" in 2026-2027 [docs]; **read the manual before coding** |

**Coordinate order, because it bites:** geosearch `ggscoord=41.903|12.496` is lat|lng; WKT `Point(12.4964 41.9028)` is lng lat;
Photon GeoJSON `[lng, lat]`. Test: every result must lie within the query radius of the city centre; a swap puts Rome in
Somalia.

Draft query **[untested, a sketch to run in section 8]**. All values are numbers or shipped class ids, none is typed text:

```sparql
SELECT ?item ?itemLabel ?coord ?sl ?title ?img ?unesco
       (GROUP_CONCAT(DISTINCT STRAFTER(STR(?cls), "/entity/"); separator=" ") AS ?classes)
WHERE {
  SERVICE wikibase:around {
    ?item wdt:P625 ?coord .
    bd:serviceParam wikibase:center "Point(12.496 41.903)"^^geo:wktLiteral ;
                    wikibase:radius "12" .
  }
  VALUES ?cls { wd:Q0000001 wd:Q0000002 }          # Chiara's classes, subclass-expanded offline (see 3.3)
  ?item wdt:P31 ?cls ;
        wikibase:sitelinks ?sl .
  FILTER(?sl >= 15)
  ?art schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?title .
  OPTIONAL { ?item wdt:P18 ?img }
  BIND(EXISTS { ?item wdt:P1435 wd:Q9259 } AS ?unesco)
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en" . }
}
GROUP BY ?item ?itemLabel ?coord ?sl ?title ?img ?unesco
ORDER BY DESC(?sl)
LIMIT 120
```

Expected row, **[untested]**: `item.value = "http://www.wikidata.org/entity/Q10285"`, `coord.value = "Point(12.4922 41.8902)"`,
`sl.value = "112"` (string), `title.value = "Colosseum"`, `classes.value = "Q... Q..."`, `unesco.value = "true"`.
Take the `Q` id from the end of the `item` URL and check it with `/^Q[1-9]\d{0,12}$/`.

Questions for the live check: is it fast for Roma (radius 12) with about 200 class ids? Does `P1435 = Q9259` hit directly on the
Colosseum, Pantheon, Uffizi, or only on the parent "Historic Centre of Rome" item? Is `P18` often a file that Commons accepts?

### 2.3 Wikidata `wbgetentities` (not recommended)

`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=Q10285|Q...&props=sitelinks&origin=*`: **50 ids per call** [docs].
It works, but `props=sitelinks` lists every sitelink (about 100 for a famous place), and `props=claims` returns every claim, with
no way to ask for only `P31` and `P1435` [memory]. For 50 famous places that is likely hundreds of KB to MB per call
**[estimate, untested]**. SPARQL returns the same two facts as a few bytes per row. Use `wbgetentities` only if SPARQL is unusable (and then the sitelink count has to be taken from the full `sitelinks` list,
since `sitefilter` narrows the list and so removes the count). Dropping it also removes the `www.wikidata.org` CSP host.

## 3. Covering a whole city

### 3.1 The cap problem
One geosearch circle reaches 10 km and 500 results, nearest first. A hexagonal grid of circles of radius *r* needs about
**1.21 (R/r)^2** circles for a city of radius *R* (each circle adds 2.6 r^2 of new area):

| City radius R | r = 10 km | r = 3 km | r = 1.5 km |
|---------------|-----------|----------|------------|
| 5 km (historic core) | 1 to 3 | about 4 to 7 | about 14 |
| 12 km (Roma inside the ring road) | 3 to 7 | about 20 | about 77 |

Any circle that hits 500 results is truncated, and ranking needs page views for every candidate: 500 candidates is 10 calls of 50
titles. A dense city is therefore **tens of requests per city** (about 90 for Rome at r = 1.5 km, my estimate), 20 times the
SPARQL route, and it still leaves holes. **Rejected for ranking.**

### 3.2 The chosen route: one SPARQL per city, centre and radius from the stops
- Centre: mean of the city group's stops, **rounded to 2 decimals** (about 1.1 km; see 6). Radius: farthest stop from the centre
  plus 3 km, clamped to **4 to 15 km**. A city is a `Planner.sameCityGroups` group, so Firenze and Pisa are two cities.
- Ask for about 120 rows (`LIMIT`), keep the best 80 after local filtering.
- Page views: `titles=<up to 50 English titles>` in one call with `prop=pageviews|pageimages|pageprops`. 80 candidates: 2 calls
  (more if continuation is needed, capped at 4).
- Pictures: the `pageimage` file names from that call go to Commons `imageinfo` in **one** call (up to 50 titles, as `photos.js`
  `firstFree` does).

### 3.3 Classes must be expanded offline
Direct `P31` of famous places is often a narrow subclass ("Roman amphitheatre", not "tourist attraction"). Runtime
`wdt:P31/wdt:P279*` over a city is the kind of query that times out. So Chiara's root classes are expanded **once, offline**
(a one-time query run by a developer, `P279*` downwards, kept to the classes that have real instances) into a shipped list
(`ideas.js`, data section, a few KB) mapping each class id to an interest kind. The runtime query then uses direct `P31` against
`VALUES`. A new class means a data update, not a query change. Cap the list at about 300 ids (a GET URL of about 4 KB; switch
to POST if over 6 KB).

### 3.4 Request count for the owner's Italy trip
Rows from `decisions.md` (2026-12-07): Milano > Verona > Sedico + Belluno > Venezia (+ Padova) > Cinque Terre > Firenze (+ Pisa) > Roma.
By the 4 km same-city rule that is about **10 to 11 city groups** (Sedico, Belluno, Padova, Pisa are their own; Cinque Terre
is 1 to 3).

| Route | Per city | Whole trip (about 11 cities), first time |
|-------|----------|------------------------------------------|
| **SPARQL + pageviews + Commons** | 1 SPARQL + 2 Wikipedia + 1 Commons = **4** (small towns 3) | **about 40**, then 0 for 14 days |
| Geosearch fallback (nearest 50 around the centre) | 1 to 2 Wikipedia + 1 Commons = 2 to 3 | about 30 |
| Geosearch grid (rejected) | about 20 to 90 | 200 to 700+ |
| Google calls (all routes) | **0** | **0** |

Load **lazily**: only when a city's ideas are opened (or its section scrolls into view), never for the whole trip at page load.
That keeps a typical session at 4 to 12 requests. Whether to prefetch at "Plan my days" is a UX decision (Wren).

Concurrency: 1 SPARQL in flight at a time (it is the expensive, fragile one), at most 2 Wikipedia or Commons calls in flight.

## 4. Ranking inputs and caching

### 4.1 Inputs (Chiara owns the weights; I deliver these numbers per place)
- `views60`: sum of `pageviews` over the last 60 days on **English** Wikipedia, null counted as 0. `prop=pageviews` returns
  up to 60 days [docs]. This is one call per 50 places. The Wikimedia per-article REST API would be one call per title and
  its CORS is unconfirmed [docs], so it is out.
- `sitelinks`: `wikibase:sitelinks` from SPARQL, how many Wikipedias have an article. A language-neutral fame signal that does not
  change with the season. Also the pre-filter and the SPARQL sort.
- `unesco`: `P1435 = Q9259` (World Heritage Site) on the item. Direct hit only in v1 [untested].
- `classes`: direct `P31` ids, mapped to interest kinds from the shipped list.
- `distance to nearest saved stop` (km, local) and which stop.

**Two cautions for the ranking.**
1. Views are English-only. One language keeps scores comparable (Spanish and Italian counts are different scales) and keeps CSP at
   en. The cost: a place with no English article is not suggested. For a trip planner that is acceptable ("important and famous").
   Display names can still be Spanish through the SPARQL label service when the UI is Spanish (cache key includes the language).
2. Sixty days is a season, not a year (a Christmas market spikes in December; a beach in July). Mixing sitelinks (stable) with
   views limits the swing. Normalise **within the city** (percentile of the log), so a small town still gets its own top 5.

### 4.2 Cache (like `photos.js`)
- One key, `itinerary-ideas-v1` = `{ v: 1, items: { <cityKey>: { t, rows } } }`; same pattern as `photos.js`: memory map, write 400 ms
  after the last change and when the page is hidden, try 100%, 50%, 20% on quota failure, validate everything read back.
- **cityKey** = `<lat 2dp>,<lng 2dp>|r<radius>|<lang>|q<query version>`. **Interests are not in the key**: the cached rows hold all
  kinds and the module filters at read time.
- Row (compact, about 150 bytes): `[qid, title, lat4, lng4, views60, sitelinks, flags(unesco), classIdx[], file, desc≤120]`.
  About 80 rows is about 12 KB per city.
- **Cap: 30 cities (oldest dropped first), about 400 KB in total.** `localStorage` is about 5 MB per origin and shared with the trips
  and `itinerary-photos-v1` (2000 x about 250 bytes = about 500 KB). Vittorio to confirm the budget.
- **Time to live:** found 14 days (views move, fame does not; show stale up to 60 days while re-checking), "no ideas found" 3 days,
  **a failure is never cached** (retry after 60 s, as `photos.js`).
- Offline: no request, return cached rows with `status: "offline"`. Wikimedia content is free to store (no Google data in it), so
  `google-maps-policies-caching.md` does not apply.
- Pictures: reuse `photos.js`. Its `lookup(stop)` takes a name and a place; for ideas we already know the Commons file name. Add one small
  entry point, `Photos.fromFiles(files, { signal }) -> Map<file, photo|null>`, that runs the existing `firstFree`-style Commons
  query for a batch of up to 50 files and caches under a new key type `f:<file>` in the same store. It keeps all of `photos.js`'s
  licence checks, thumbnail rules and credit text. Fallback for a visible idea with no file: `Photos.lookup({name,lat,lng})` as today.

## 5. What the response looks like to the app (return shape)
See section 7. Short descriptions (`wikibase-shortdesc`) make a good one-line description for each idea and a source for the "why" text, but
they are untrusted Wikipedia text (6).

## 6. Privacy and security

### 6.1 What is sent
| To | What | Not sent |
|----|------|----------|
| `query.wikidata.org` | the city centre (the median of the city's saved stops) rounded to **2 decimals**, a radius in km, shipped class ids, the language code | stop names, trip name, ids, notes, dates, interests |
| `en.wikipedia.org` | up to 50 article titles (public places, from Wikidata) | anything about the trip |
| `commons.wikimedia.org` | picture file names | anything about the trip |
| geosearch fallback (`en.wikipedia.org`) | the same centre rounded to **2 decimals**, a radius in metres, a limit | the same |

- The owner chose 3 decimals (about 110 m) for photos on 2026-12-09. For the city query the radius is kilometres, so I propose
  **2 decimals** (about 1.1 km) for the centre: no effect on results, and a lone stop (a rental flat) is not given away to 110 m.
  As built (checked by Bruno on 2026-12-09), the geosearch fallback also sends 2 decimals. With one stop in a city, the centre is that stop to about 1 km.
- The browser adds its normal request data (IP address, `Referer` origin `https://tripsg.netlify.app/`), as for any site. Wikimedia sees
  "someone near Rome asked for the top places", with no account and no cookies (`credentials: "omit"`). Queries that name cities
  also reveal which cities, not when. Interests are applied locally on purpose.
- No SPARQL string is built from typed text. Inputs: numbers (`toFixed`), a clamped radius, shipped class ids, a language code from a
  fixed list. There is no injection path.

### 6.2 CSP (`_headers`, `connect-src`)
- **New:** `https://query.wikidata.org`.
- **Not needed:** `www.wikidata.org` (no `wbgetentities`), any new image host (Commons thumbnails already allowed:
  `thumb.wikimedia.org`, `upload.wikimedia.org`), any new Wikipedia language (English views only; `en` is already listed).
- If the Wikidata Query Service moves host (see 2.2), the constant and the CSP line change together; keep the endpoint in one constant.
- `_headers` needs `security` review at implementation time; the policy is still report-only on the main page.

### 6.3 Untrusted text
Everything from Wikimedia is untrusted: titles, labels, short descriptions, file names, class ids, numbers.
- Text goes into the page with `textContent` or `esc()`; never `innerHTML` raw. Strip control and bidi characters and tags with the same
  `plain()` rule as `photos.js` (reuse it, do not copy it), cap title 120, description 140, label 120.
- Ids: `qid` must match `/^Q[1-9]\d{0,12}$/`; file names are accepted only through `Photos`' existing strict path checks.
- **Links are built by us, never taken from a response:** `https://en.wikipedia.org/wiki/` + `encodeURIComponent(title)` (and
  `https://www.wikidata.org/wiki/Q...` if wanted). `target="_blank" rel="noopener noreferrer"`.
- Numbers: `Number.isFinite`, latitude -90 to 90, longitude -180 to 180, views and sitelinks 0 to 1e9, else the row is dropped.
- A row from storage is validated again, exactly like `photos.js` (storage can be edited).
- Response size cap (reject a body over about 2 MB) and row cap (120), so a hostile or broken answer cannot flood memory.

### 6.4 Attribution
Wikidata data is CC0. Wikipedia text (titles, short descriptions) is CC BY-SA; each idea links to its Wikipedia article ("Wikipedia"),
and the section says "Ideas from Wikipedia and Wikidata". Pictures keep their own credit through `Photos.creditText`.

## 7. Proposed module interface (`ideas.js`, global `Ideas`, same style as `photos.js`; works in Node for tests)

```
Ideas.forCity(city, stops, interests, { signal, lang, radiusKm }) -> Promise<{ items: Idea[], status, source, fetchedAt }>
Ideas.cached(city, stops, interests, { lang })                    -> { items, status, ... } | null    sync, from the cache
Ideas.rank(rows, stops, interests)                                -> Idea[]     pure, no network (re-rank when interests change)
Ideas.cityKey(stops)                                              -> string      the cache key (tests)
Ideas.reset(clearStorage?) / Ideas.flush()                        same as Photos
```
- `city`: the planner row's main city name (used only for the cache label and the message; never sent). `stops`: that city group's stops
  (for the centre, the radius and the de-duplication). **I suggest dropping `trip` from the signature:** the module needs nothing from it;
  hidden ("Not now") ideas stay with the trip in `planner.js`/`store.js` and are filtered by the caller using `idea.id`.
- `interests`: kind ids from Chiara's list (`["history","art","food"]`); empty means all kinds.
- Return an **object, not a bare array**, so the page can tell "nothing found" from "offline" or "service down":
  `status` is `"ok" | "stale" | "offline" | "limited" | "failed" | "aborted"`; `source` is `"wikidata" | "geosearch"`.
  `undefined` rows are never returned; a failure is never cached (same contract as `Photos.lookup`).

```
Idea = {
  id: "wd:Q10285",            // stable key for "Not now" and dedupe
  qid, title, label, desc,    // plain text: label is in the UI language when known, title is the English article, desc is the short description
  lat, lng,                   // numbers, validated
  kinds: ["history","architecture"],   // interest kinds, from classes
  unesco: true,
  views60, sitelinks,         // the raw inputs, for tuning and tests
  score: 0..100,              // Chiara's formula, relative to the city
  reason: { code: "famous" | "unesco" | "near" | "interest", stopId?, m?, kind? },   // codes, not sentences: the page translates with t()
  nearStop: { id, m } | null, // nearest saved stop and its distance in metres
  savedMatch: null | "likely",// see below
  file: "Colosseo_2020.jpg" | null,   // Commons file name; the picture comes from Photos
  wiki: "https://en.wikipedia.org/wiki/Colosseum"   // built by us
}
```
`reason` carries codes because the interface is in Spanish and English (`i18n.js`); the module returns no display sentences.

### 7.1 De-duplication against saved stops (in `Ideas.rank`, local, no request)
1. **Exact:** a saved stop with `wikidata === idea.qid` (see below) is the same place: drop the idea.
2. **Name and distance:** name is compared with the `photos.js` rule (`norm`, `tokens`, `same`, score 0 to 1), against the idea's `title`
   and `label`. Drop when **distance <= 150 m and score >= 0.66**. Reuse that code; move `score`/`norm` to a shared helper or expose
   them from `Photos` rather than copy them (a handoff to the same owner, below).
3. **Probable:** distance <= 100 m and score < 0.66: **keep the idea** and set `savedMatch: "likely"`. A translation ("Sforza Castle" vs
   "Castello Sforzesco", the case `photos.js` already documents) fails the name test, and hiding a real suggestion is worse than showing a near-duplicate.
   The page may show "You may already have this" (Wren decides).
4. Never drop by distance alone: a gelato shop 30 m from the Pantheon must not hide the Pantheon.
5. Across the trip, ideas dedupe by `qid` (Firenze and Fiesole share some).

A stop has **no Wikidata id today** (`store.js` `STOP_FIELDS`: `placeId` is Google's). Add an optional `wikidata` field
(`/^Q[1-9]\d{0,12}$/`, format stays `v: 1`) and **set it when the traveler adds an idea** as a stop, so the next dedupe is exact. This is
a saved-data change: **Vittorio** (and a `store.js` check). It is optional: without it rule 2 still works.

## 8. Live checks to run (not done: hosts blocked in this session)
Run each, keep the raw JSON, and fill in section 9. URLs are shown readable; encode `|` as `%7C` when using curl. Roma
`41.9028|12.4964`, Firenze `43.7696|11.2558`.

```
# 1. geosearch generator with every prop, Roma
https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&generator=geosearch&ggscoord=41.903|12.496&ggsradius=10000&ggslimit=50&ggsnamespace=0&prop=coordinates|pageprops|pageimages|pageviews&ppprop=wikibase_item|wikibase-shortdesc&piprop=name&pilicense=free&colimit=max&pvipdays=60
#    record: pages returned, is there a "continue" block, size in KB, number of keys in pageviews (60?), null days, any page with no wikibase_item
# 2. same for Firenze (43.770|11.256), gglimit=500 once: how many pages come back, and what the continue block asks for
# 3. list form, to see "dist": ...&list=geosearch&gscoord=41.903|12.496&gsradius=10000&gslimit=500   (count; check the 500 cap in Roma's core)
# 4. page views by titles (the main pipeline)
https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&prop=pageviews|pageimages|pageprops&ppprop=wikibase_item|wikibase-shortdesc&piprop=name&titles=Colosseum|Pantheon,_Rome|Trevi_Fountain
#    record: values for 60 days, are titles with "|" or accents fine, is a missing title flagged
# 5. headers (curl -D -): Access-Control-Allow-Origin on 1 and on query.wikidata.org/sparql; any Retry-After or rate headers
# 6. SPARQL: the draft query in 2.2 with a real class list and radius 12 around Point(12.4964 41.9028), then Firenze Point(11.2558 43.7696) radius 8
#    record: seconds taken, row count, a sample row, whether Colosseum, Pantheon, Uffizi appear with unesco=true, anything over 20 s, the 429 headers
# 7. the new endpoint: read https://www.mediawiki.org/wiki/Wikidata_Query_Service/User_Manual (migration notice, "Query limits", current URL, CORS)
# 8. Commons imageinfo for the 5 file names from check 4: confirm one call resolves them all (as photos.js does)
```

## 9. Live results to fill in

Run by the orchestrator on 2026-12-09 through Firecrawl (a plain GET, so response headers such as CORS were **not** seen).

**Check 4, page views by titles: works.**
- One call for `Colosseum|Pantheon,_Rome|Trevi_Fountain` answered 200 with `query.normalized` (underscores turned into spaces)
  and one page each.
- `pageviews` has **60 keys** (2026-10-10 to 2026-12-08); the last day is `null` (today, not counted yet). Treat `null` as 0 and
  average over the days that have numbers.
- 60-day totals, roughly: Colosseum about 2,800 a day, Pantheon about 1,950, Trevi Fountain about 800.
- `pageimage` (Commons file name) and `pageprops.wikibase_item` (Q10285, Q99309, Q185382) and `wikibase-shortdesc` are present.

**Check 6, SPARQL for Roma: works, with two findings.**
- Query: the draft in 2.2 with 13 hand-picked classes (Q33506 museum, Q16970 church building, Q839954 archaeological site,
  Q483453 fountain, Q163687 basilica, Q16560 palace, Q54831 amphitheatre, Q44539 temple, Q4989906 monument, Q22698 park,
  Q2977 cathedral, Q207694 art museum, Q1370598 place of worship), radius 12 km around `Point(12.496 41.903)`, sitelinks at
  least 15, LIMIT 40. Answer: HTTP 200, `application/sparql-results+json`, 40 rows, about 36 KB, fast (well under the 20 s abort).
- Top rows by sitelinks: Colosseum 148, Roman Forum 72, Trevi Fountain 68, Vatican Museums 65, Palatine Hill 63, Apostolic
  Palace 60, Castel Sant'Angelo 58, Trajan's Column 56, Circus Maximus 52, Arch of Constantine 50, Galleria Borghese 47,
  Capitoline Museums 46, Baths of Caracalla 43. The `classes` column works (for example "Q207694 Q33506").
- **Finding 1: direct P31 misses big sights.** The Pantheon, St Peter's Basilica and the Spanish Steps were missing: their
  direct classes are not in a 13-item list. The subclass-expanded class list (3.3) is required, not optional. Re-run the
  sanity list after expanding.
- **Finding 2: UNESCO is never set directly.** `unesco` was `false` for every row, the Colosseum included: `P1435 = Q9259`
  sits on the "Historic Centre of Rome" item, not on its monuments. Do not use UNESCO as a ranking input in this form.
- The row shape matches the "expected row" in 2.2 except that `coord` was not selected in this test.

**Check 7, migration (read 2026-12-09 on wikidata.org through a search):**
- "In 2026-2027, the Wikidata Query Service is migrating to a new backend" (Blazegraph to QLever), with new v2 URLs:
  `query.wikidata.org` becomes `query-next.wikidata.org` (https://www.wikidata.org/wiki/Wikidata:SPARQL_query_service/WDQS_backend_update/Migrate).
  "Some queries will need to be adapted" (Query Service Days, Oct 2026).
- Since 9 May 2025 `query.wikidata.org` holds the main graph only; scholarly articles moved out. Places are in the main graph,
  so our query is not affected by the split.
- Risk: our query uses Blazegraph extras (`SERVICE wikibase:around`, `SERVICE wikibase:label`) that QLever may not support in
  the same form. So: build against `query.wikidata.org` now, keep the geosearch fallback working on its own, keep the SPARQL
  text in one place, and run the same query on `query-next.wikidata.org` before v1 is switched off.

**Not checked yet:** CORS headers on `query.wikidata.org` (needs a real browser: qa-engineer), the query manual's migration
notice (check 7), Firenze (check 6b), Commons for the file names (check 8; `photos.js` already proved that call on 2026-12-08).
Not run on 2026-12-09 (blocked). To be pasted here: Roma geosearch, Firenze geosearch, pageviews by titles, SPARQL Roma and Firenze,
CORS and rate headers for both hosts, the migration notice.

## 10. Risks and open points
- `query.wikidata.org` is the fragile part (timeouts, rate limits, the 2026-2027 migration). The fallback keeps the feature working
  with worse ranking. The UI must say "ideas unavailable right now" rather than show an empty list.
- English-only views leave out places with no English article.
- SPARQL cost may force a smaller class list or a higher sitelinks threshold. The numbers (`sl >= 15`, `LIMIT 120`, radius clamps) are
  constants to tune after check 6.
- A cached city may include a place that has since closed. Ideas are suggestions, never facts about opening hours (the opening-hours rules
  stay with Google or OSM).
- `P1435` may not be set directly on every monument. If so, add a small shipped list of well-known World Heritage parent items.
- No Google call is added, no key is needed, and the feature works with no Google key.

## 11. Sources (accessed 2026-12-09 through a web search; the pages themselves were not reachable)
- MediaWiki API:Geosearch, GeoData extension (gsradius 10 to 10000, gslimit 500 / 5000 bots, gscoord): https://www.mediawiki.org/wiki/API:Geosearch and https://www.mediawiki.org/wiki/Extension:GeoData
- PageViewInfo extension (`prop=pageviews`, `pvipdays` 1 to 60, default 60): https://www.mediawiki.org/wiki/Extension:PageViewInfo
- Wikimedia API etiquette, `origin=*`, Api-User-Agent, maxlag: https://www.mediawiki.org/wiki/API:Etiquette
- Wikimedia APIs access policy and rate limits: https://www.mediawiki.org/wiki/Wikimedia_APIs/Access_policy
- Wikidata Query Service manual (`wikibase:around`, km, migration notice): https://www.mediawiki.org/wiki/Wikidata_Query_Service/User_Manual
- Wikidata:Data access (429 and Retry-After, lowest timeout): https://www.wikidata.org/wiki/Wikidata:Data_access
- `wbgetentities` API help (50 ids, `sitelinks`, `sitefilter`): https://www.wikidata.org/w/api.php?action=help&modules=wbgetentities
- Pageview API access policy and rate talk: https://doc.wikimedia.org/generated-data-platform/aqs/analytics-api/documentation/access-policy.html
- In this repo: `photos.js`, `docs/design/layout/photos.md` (live 2026-12-08), `docs/decisions.md` (2026-12-08 photos, 2026-12-07 one city), `_headers`.
