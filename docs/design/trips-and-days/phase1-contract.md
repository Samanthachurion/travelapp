# Phase 1 build contract (day by day plan)

Approved by the owner on 2026-12-05 ("Go with phase 1"). This file fixes the names and shapes that several
builders share, so they can work in parallel. The full designs are `ux.md` Part B, `data-model.md` §4,
`places-and-maps.md` and `traveler-rules.md`. Where they disagree, this file and `docs/decisions.md` win.

## Decisions that apply

- Google opening hours are fetched fresh and kept in memory only, never saved. They are fetched only when the
  traveler taps **Plan my days** or **Check opening hours**, at most 60 stops per trip per page session.
- A stop can have a fixed time. A stop with `time` is pinned: the planner never moves it to another day.
- Saved lists are kept forever. Nothing is deleted or expired. Google coordinates older than 25 days (Google allows 30) are looked
  up again from the place ID when the trip is opened (with a key), never deleted.
- `ux.md` B6 "Hours are fetched once per stop and saved with it" is replaced by the first point.

## Who owns which file

| File | Owner in this build |
|---|---|
| `planner.js` (new, no DOM, no network) | `software-architect` |
| `store.js` (new fields allowed through `updateTrip` and `saveStops`) | `software-architect` |
| `hours.js` (new: Google hours, OSM hours, day links, coordinate refresh) | `maps-places-integration` |
| `app.js` lookup code only (`choose()`, suggestion and import lookups) so stops save the new place fields | `maps-places-integration` |
| `style.css` (Phase 1 section appended) and `docs/design/trips-and-days/ui-phase1.md` | `ui-designer-apple-liquid-glass` |
| `docs/design/trips-and-days/ux.md` Part B and `strings-phase1.md` | `ux-designer-apple-hig` |
| `index.html`, the rest of `app.js`, `i18n.js` (wiring the UI) | `mobile-pwa`, in the second wave |

`index.html` loads, in this order: `config.js`, `i18n.js`, `store.js`, `planner.js`, `hours.js`, `app.js`.
Each new file is a plain script that defines one global (`Planner`, `Hours`) and also works in Node for tests
(`if (typeof module !== "undefined") module.exports = Planner;`).

## Data (all fields optional; trip format stays `v: 1`)

Trip: `startDate`, `endDate` (`"YYYY-MM-DD"`), `days: [{ date, city }]`, `stays: [{ city, name, formatted, lat,
lng, placeId?, source, located }]`.

Stop, new fields: `day` (`"YYYY-MM-DD"`), `time` (`"HH:MM"`, 24 h, needs `day`; the fixed time), `keepDay`
(`true`), `placeId`, `source` (`"google"` | `"osm"` | `"user"` | `"wikidata"`, an idea added as a stop, 2026-12-09; any string up to 20 characters is kept), `located` (ms; absent means use `added`),
`country` (ISO code), `area` (neighborhood, only if the lookup gives one), `osmHours` (OSM `opening_hours`
text).

## Hours in memory (shape `Hours` returns and `Planner` reads)

`Map` from stop id to `{ periods, weekdayDescriptions, fetched }`, where `periods` uses the Places (New) shape
`[{ open: { day, hour, minute }, close?: { day, hour, minute } }]` (`day` 0 = Sunday, place local time; a
period with no `close` means open 24 hours). OSM hours are turned into the same shape by `Hours.fromOsm(text)`.
No entry means "Hours unknown".

## Functions

`Planner` (pure; same input gives the same output; works offline):

- `Planner.tripDates(trip)` → `["YYYY-MM-DD", ...]`, empty without both dates.
- `Planner.suggestDays(trip, stops)` → `[{ city, days, stops }]` in travel order, totals matching the trip
  length (about one day per 5 stops, at least 1).
- `Planner.planDays(trip, stops, daysPerCity, hours?)` → `{ days: [{ date, city }], assign: { stopId: date },
  moved: [{ id, from, to, closedDays }], closedAll: [id], unplanned: [id] }`. Keeps fixed-time and `keepDay`
  stops on their day. Uses each city's nearest-next order cut into walkable days. With `hours`, moves a stop
  closed on its day to the nearest open day in the same city.
- `Planner.dayStops(trip, stops, date)` → that day's stops in visiting order (fixed-time stops in time order,
  the rest nearest-next from the hotel or the first stop).
- `Planner.isOpenOn(entry, date)` → `true` | `false` | `null` (unknown).
- `Planner.walkMinutes(a, b)` → about `km × 1.3 / 4.8 km/h`, rounded; `Planner.farApart` at 25 minutes.

`Hours`:

- `Hours.fetchFor(stops, { onProgress, signal })` → `Promise<{ hours: Map, failed: [id] }>`; Google key
  required; at most 60 lookups per trip per page session; field mask limited to what is needed.
- `Hours.fromOsm(text)` → periods or `null`.
- `Hours.dayLinks(stops, hotel)` → `[url, ...]`, a Google Maps walking route split by the documented waypoint
  limit; one stop gives a place link.
- `Hours.refreshStale(stops)` → `Promise<{ updated: [stop] }>` for `source: "google"` stops whose `located`
  is over 25 days old; looks up location, address and its parts by `placeId` (never the city).
