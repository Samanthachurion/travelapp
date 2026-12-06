# My trips: data model, migration and Store API

Vittorio (`software-architect`), 2026-12-05. Status: **Store layer built** (2026-12-05, `store.js`); UI not yet switched over.

This covers Phase 0 of `docs/ideas.md` ("My trips") and leaves room for Phase 1 (dates, days, hotels,
opening hours, neighborhoods). It goes with `ux.md` (Wren) and `places-and-maps.md` (Marco) in this folder,
and with the decision of 2026-12-05 "The app checks opening hours".

Plain JS, no build step, no libraries. `app.js` still never touches `localStorage`; everything goes through
`Store` in `store.js`. Keys keep the `italy-itinerary-` prefix (decision 2026-12-04).

## 1. Storage layout

### 1.1 The choice: one key per trip, and no index key

| Key | Value | Written by |
|---|---|---|
| `italy-itinerary-trip:<id>` | one trip record, JSON (1.2) | create, rename, every stop change |
| `italy-itinerary-layout` | `"2"` once the migration finished | `Store.migrate()`, once |
| `italy-itinerary-trips-notice` | `"1"` once **Got it** was tapped on the "We saved your stops as…" notice (`ux.md` A4) | the notice |
| `italy-itinerary-stops` | today's list. **Kept, read-only from now on** | nothing (a rollback can still read it) |
| `italy-itinerary-trips` | left by the reverted feature. **Kept, read-only** | nothing |
| `-gmaps-key`, `-voice-on`, `-voice-name`, `-mic-ok` | unchanged | unchanged |

The list of trips is "every key that starts with `italy-itinerary-trip:`". The colon matters: the old
`italy-itinerary-trips` key does not match. No separate index key exists.

Why not one key holding every trip:

| Concern | One key for all trips | One key per trip (chosen) |
|---|---|---|
| **Size (about 5 MB per site, shared by every key)** | Splitting doesn't raise the limit either way. But every save rewrites all trips, and near the limit **every** trip stops saving at once. | A save rewrites one trip. Near the limit, small trips still save, and deleting one old trip makes room. |
| **Write atomicity** | One `setItem` is all-or-nothing, so this is atomic. | Create, rename, save, delete and undo are **each one `setItem` or `removeItem`**, so also atomic. With no index there is no second write to leave half-done (no dangling index entry, no orphan). |
| **Quota error** | Nothing is written and the old value stays. Every edit after that is unsaved, in every trip. | Nothing is written and that trip's last good copy stays. Other trips are unaffected. |
| **Two tabs** | Tab A edits "Rome" and tab B edits "Chicago". The last save overwrites the other's trip. | Different trips never collide. For the same trip, see 3.4. |
| **One corrupt value** | Every trip is lost. | Only that trip is lost. |
| **Later: a `trips` table for signed-in people (`personalization.md` step 7), "Share a link to a copy"** | Must be split anyway. | One record = one row = one shared copy. |

What it costs: the **My trips** list parses every trip to show its name, counts and cities (the cards need
them anyway, `ux.md` A2). At realistic sizes that is nothing. The prototype measured the owner's 59-place test
list at **about 18 KB** as a trip today, and **about 57 KB** with every Phase 1 field filled. Fifty trips that
size come to about 3 MB. If parsing ever shows up as slow, add a summary cache key then, not now.

There is no size pre-check: `navigator.storage.estimate()` reports the whole origin quota, not the
localStorage limit. A save that fails returns `reason: "full"` and the app says so (3.3).

### 1.2 The trip record (format `v: 1`)

```js
{
  v: 1,                       // trip format version (4.3)
  id: "lq3k2x9a7f",           // /^[a-z0-9-]{1,40}$/; also the key suffix and the ?trip= value
  name: "Mexico City, March", // user text, at most 80 characters
  created: 1733400000000,     // ms
  updated: 1733400000000,     // ms, set by Store on every write; the list sorts by it, newest first
  stops: [ /* stop objects, exactly today's shape */ ],
  // Phase 1 fields: all optional, absent until used (section 4)
}
```

A stop is unchanged: `{ id, name, note, address, formatted, city, lat, lng, added }`. The migration copies
stops as they are, ids included (`ux.md` A4.1).

New ids use today's generator (`Date.now().toString(36)` + 4 random base-36 characters), moved into
`Store.newId()` so trips and stops share it. Migrated trips get **fixed** ids: `first`, then `old1`,
`old2`… That is what makes the migration safe twice and in two tabs (2.1).

## 2. Migration (layout 1 to layout 2)

`app.js` calls `Store.migrate({ nameFor })` first, before anything renders. `nameFor(stops)` is a function
from `app.js` that returns the name from `ux.md` A4.2 ("Trip to Roma and 6 more", in the current language,
first city in `organize()` order). Store can't compute that name itself, since it doesn't know `organize()`
or `t()`. The steps, which **delete nothing**:

1. If `italy-itinerary-layout` is `"2"`, stop (already done).
2. Read `italy-itinerary-stops`.
   - The JSON can't be parsed: **stop without setting the marker**. The text stays untouched, and the
     migration tries again on the next load (today's app also leaves unreadable data alone). The list page
     shows `tripsUnreadable` ("We couldn't read your saved trips. Nothing was deleted.").
   - Otherwise keep the valid stops (checks in 3.5) and skip bad entries.
3. If there is at least one valid stop **and** `italy-itinerary-trip:first` doesn't exist yet, write
   `{ v:1, id:"first", name: nameFor(stops), created: now, updated: now, stops }`.
4. Old `italy-itinerary-trips` (2.2): for each readable old trip with at least one stop **not** already in
   the first trip (compared on `name|lat|lng`), write `italy-itinerary-trip:old<N>` (N = its position, from 1)
   if that key doesn't exist, with `importedFrom: "italy-itinerary-trips"`.
5. Only when every write above succeeded, set `italy-itinerary-layout` = `"2"`.
   `migrate()` returns `made: ["first", …]`. The list shows the A4 notice while trip `first` exists and the
   notice flag isn't set. **Got it** sets the flag.

If a write fails (quota, blocked), `migrate()` returns `{ ok:false, reason }` and leaves the marker unset.
The app then opens the old list **in memory** as an unsaved trip with the "can't save" message. Nothing is
lost, and the next load tries again.

### 2.1 Why this is safe

- **Run twice:** the marker makes a later run a no-op. If the marker is lost, "write only if the key doesn't
  exist" keeps step 3 from overwriting newer edits, and the fixed ids rule out duplicates (prototype check 8).
- **Two tabs at once:** both tabs compute the same records under the same fixed keys. Each one checks that
  the key doesn't exist and writes in the same synchronous task. If tab A already migrated and the user added
  a stop there, tab B finds `trip:first` and leaves it alone (prototype check 2).
- **An old tab still open after the deploy** keeps writing to `italy-itinerary-stops`, which the new app no
  longer reads. Those edits aren't shown, but they aren't destroyed either. This is rare, Phase 0 doesn't fix
  it, and QA checks it.
- **Deleting the last trip** doesn't bring the old list back, because the marker is set (prototype check 7).
- **Rollback** (the last "My trips" feature was reverted): older code reads `italy-itinerary-stops`, which
  still holds the list as it was at migration time. Edits made in trips since then don't show until the
  feature returns. That is the reason to keep the old key. Delete it no earlier than one release after
  Phase 1, in its own reviewed change.

### 2.2 The leftover `italy-itinerary-trips`: import it defensively, and keep the key

Wren's question (`ux.md`, Questions 2) is answered here.

- **What is known:** store.js says the key was "left behind by a reverted 'My trips' feature" and has never
  been written or deleted since. That feature's code is **not** in this repository's history (the app moved
  here on 2026-12-04), and the old `Samanthachurion/Itinerary` repository was not readable from this session.
  **So the exact shape is unconfirmed.** My knowledge example (`knowledge/software-architect/examples/02-migration.mjs`)
  assumes `[{ name, stops: [stop, …] }]`.
- **What the migration accepts:** a JSON array of trips, or an object with a `trips` array. From each trip it
  reads only `name` (a string, cut to 80 characters; if empty, the list shows `nameFor`'s fallback "My first trip")
  and `stops` (an array, each entry checked like any stop). Anything else is skipped: not JSON, another shape,
  a trip without valid stops. Nothing throws and nothing is deleted.
- **Why import:** the reverted feature hid real places people had saved, and a one-time defensive read brings
  them back. Old trips that only repeat the current list are skipped, so in the likely case (the old feature
  copied the same stops) nothing is added. Anyone who doesn't want an imported trip deletes it like any other.
- **Why keep the key:** it costs nothing, and if the real shape turns out to be different, a later fix can
  read it again.
- **Before building:** if someone can open the old repository, confirm the shape from the reverted commit. If
  it differs from the shape above, nothing is imported and nothing breaks.

## 3. Store API

These functions are added to `store.js`. They are plain functions that never throw, and every
`localStorage` call is in try/catch.

### 3.1 Functions

| Function | Input | Output | Failure behavior |
|---|---|---|---|
| `Store.migrate({ nameFor })` | `nameFor(stops) → string` | `{ ok:true, ran, made:[ids] }` or `{ ok:false, reason }` | Section 2. `reason`: `"full"`, `"unavailable"`, `"unreadable"`. |
| `Store.listTrips()` | none | `[{ id, name, created, updated, stops, startDate, endDate }]`, newest `updated` first | `[]` when storage is blocked. Unreadable records are left out, never deleted. (`stops` is included because the cards need counts and cities.) |
| `Store.loadTrip(id)` | id string | the checked trip, plus `readOnly: boolean` (4.3), or `null` | `null` for a bad id, a missing key, unreadable JSON, or a record whose `id` doesn't match its key. |
| `Store.createTrip(name)` | string | `{ ok, reason?, trip }` | On failure `trip` is still returned, so the planner can work in memory with the "can't save" message. |
| `Store.saveStops(trip, stops)` | the open trip, the whole stops array | `{ ok:true }` or `{ ok:false, reason }` | Reads the stored record fresh, replaces **only** `stops`, sets `updated`, writes. If the key has just gone (deleted in another tab a moment before), it writes the trip again, so the edit in hand is never lost. |
| `Store.updateTrip(trip, patch)` | the open trip; a patch with only `name`, `startDate`, `endDate`, `days`, `stays`, `dismissed` | `{ ok, reason? }` | Same read-fresh-then-write as `saveStops`. Any other field in `patch` is ignored. |
| `Store.deleteTrip(id)` | id | `true` / `false` | `false` only if storage is blocked. Deleting a missing trip returns `true`. |
| `Store.restoreTrip(trip)` | the trip object kept by the Undo toast (`ux.md` A5) | `{ ok, reason? }` | Writes it back under the same id and name. |
| `Store.loadTripsNotice()` / `saveTripsNotice(seen)` | none / boolean | boolean / boolean | Same as the existing flag helpers. |
| `Store.onTripsChanged(fn)` | callback | none | Wraps the `storage` event, which fires only in **other** tabs. Calls `fn({ id, deleted })` for a trip key, or `fn({ id: null })` when storage was cleared. |
| `Store.newId()` | none | id string | none |

`reason` is `"full"` (QuotaExceededError), `"unavailable"` (private mode or blocked), `"newer"` (4.3),
`"unreadable"` (migration only) or `"bad"` (a trip object without a valid id; a programming error, never
expected in use). `app.js` turns it into one message with `t()`; `"bad"` can share the "can't save" message.

**Removed when app.js switches:** `Store.loadStops()` and `Store.saveStops(stops)` with one argument (an
array). Built 2026-12-05, they still work so today's `app.js` keeps running; `saveStops` tells the two calls
apart by its first argument. The change that switches `app.js` to trips removes them. `KEYS.stops` and
`KEYS.oldTrips` stay, read only by `migrate()`. Tested in `knowledge/software-architect/examples/03-trips-store.mjs`.

### 3.2 What changes in app.js (shape only)

- `let stops = Store.loadStops()` becomes `let trip = null, stops = []`. `save()` becomes
  `Store.saveStops(trip, stops)` and shows the message when the result isn't `ok`. Add, delete, Clear all
  (this trip's stops only, `ux.md` A2) and import keep calling `save()` as now.
- One `route()` function shows **My trips** or the planner (two sections in `index.html`, one of them
  `hidden`). The Google Maps script loads the first time the planner opens, and only once (`ux.md` A3).
- Every trip name on the list goes through `esc()` or `textContent`, like `render()`.

### 3.3 Choosing the trip: `?trip=<id>` (as in `ux.md` A3)

My first draft used `#trip=`. Wren's reasons for the query are sound, so we follow `ux.md`:

- `pushState` and `popstate` give Back, Forward and real links with no reload, so there is one map load per visit.
- The hash stays free for the future "link to a copy" share link (`#share=…`).

What I checked about the query: the id is opaque and not secret, and `Referrer-Policy:
strict-origin-when-cross-origin` keeps it out of other sites' logs. Sign-in returns with `?code=` (PKCE), so
`route()` must keep other parameters and read only `trip`. Wren has asked Livia to confirm this.

| URL | Result |
|---|---|
| no `trip` parameter | My trips |
| `?trip=<id>` and `Store.loadTrip(id)` returns a trip | planner for that trip; `document.title` = trip name |
| `?trip=` with a bad, unknown or deleted id | the "We can't find that trip" state (`ux.md` A6, `tripNotFound`). The id is never used as a key unless it matches `/^[a-z0-9-]{1,40}$/`. |
| `migrate()` failed and the old list has stops | planner with that list in memory, and the "can't save" message |
| another tab changes the open trip | `Store.loadTrip` again and `render()` (the add form isn't touched) |
| another tab deletes the open trip | the "We can't find that trip" state. Someone deleted it on purpose, so we don't bring it back. |

### 3.4 Two tabs on the same trip

The last writer wins **per field group**. A save in tab A replaces only `stops` and keeps a rename made in
tab B (prototype check 3). Two tabs adding stops to the same trip in the same moment can still lose one stop.
Reloading on `onTripsChanged` makes that window tiny, and the risk is the same as today's single list, so no locks.

### 3.5 Checking what is read (untrusted data)

- **Trip:** an object whose `id` equals its key suffix. `name` is a string (else `""`) of at most 80
  characters. `created` and `updated` are finite numbers (else 0). `stops` is an array (else `[]`).
- **Stop:** `name` and `city` are strings; `lat` and `lng` are finite and in range (±90, ±180). A missing `id`
  gets `"s<index>"` and a missing `added` gets its index. Bad stops are dropped in memory only; the stored text
  changes at the next save.
- **Unknown fields are kept.** The checks filter, they don't copy chosen fields, so a field added later
  survives being saved by older code (prototype check 10).
- Phase 1 fields are checked where they are used. For example, a `day` that isn't a `YYYY-MM-DD` string on
  one of the trip's days means "unplanned".

## 4. Phase 1 fields (forward-compatible plan)

### 4.1 Rules

- Every new field is **optional**. Absent means "not set yet", so every record already saved stays valid,
  with **no migration** and no version change.
- **Store what the person decided, and compute the rest.** Stored: dates, the days per city, which day each
  stop is on, hotels and place IDs. Computed in `render()`: walking times, neighborhood headings, closed-day
  warnings.
- Dates are local calendar strings, `"YYYY-MM-DD"`, never timestamps, so a trip doesn't shift a day when the
  phone changes time zone. Weekday is `new Date(Date.UTC(y, m - 1, d)).getUTCDay()` (`places-and-maps.md`).

### 4.2 Fields

On the **trip**:

| Field | Shape | From `ux.md` |
|---|---|---|
| `startDate`, `endDate` | `"YYYY-MM-DD"` | B1 Edit trip |
| `days` | `[{ date: "YYYY-MM-DD", city, type?, host?, eachWayMin? }]`, one entry per trip day, in order. `type` (2026-12-06, Rule C): `"dayTrip"` with `host` (the base city) and `eachWayMin` (travel each way, as the card said), or `"overnight"` (a night away). A bad `type` drops all three. Re-planning (**Plan my days**) writes plain days, so the mark goes and the card can come back | B2: the result of **Plan my days** (days per city). "A day belongs to one city in v1." `city` matches `stop.city`. Shortening the dates removes entries; their stops become unplanned (B1). |
| `stays` | `[{ city, name, formatted, lat, lng, placeId?, source, located }]`, one per city in v1 | B4 hotel per city. A list keyed by city, so "two hotels in one city" can add `from`/`to` later without a new version. Not counted as stops. |
| `dismissed` | `[string]`, newest 200 kept | Suggestions (`recommendations.md`, `ux.md` Part C). Three kinds of entry: a suggestion id hidden with **Not now** (an id is the problem's signature, e.g. `over:Firenze:2:3`, so the card returns only when that problem changes); `keep:<stopId>-<stopId>` for **Keep both** on a duplicate pair (permanent); `transit:<fromId>-<toId>` for a leg taken by transit (Rule F; **Walk instead** removes it). **Show hidden** clears only the first kind (`Planner.showHidden`). Only ever compared, never shown. |

On a **stop** (new fields next to today's):

| Field | Shape | Notes |
|---|---|---|
| `day` | `"YYYY-MM-DD"` | Set by **Plan my days** and **Move** (B2, B3). Absent, or not one of `trip.days`, means **Unplanned**. A new stop added after planning has none, so it is unplanned (B8). |
| `keepDay` | `true` | Set by **Keep on Monday** (B6), so the next hours check doesn't move it again. |
| `must` | `true` | Must-see (2026-12-06, `ux.md` C8). Suggestions never move a must-see stop to another day or to Unplanned. Any other value is dropped. |
| `placeId` | string | Google place ID. May be stored indefinitely. It is how hours are fetched (decision 2026-12-05). |
| `source` | `"google"` \| `"osm"` \| `"user"` | Where `lat`, `lng` and `formatted` came from. Needed for Google's 30-day rule on coordinates (open item for `security` in `places-and-maps.md`). |
| `located` | ms | When the coordinates were fetched. If absent, use `added`. |
| `country` | ISO code, e.g. `"IT"` | So grouping can later use `city|country` (the "Paris, France vs Paris, Texas" limit, decision 2026-12-04). |
| `area` | string | Neighborhood for B5 headings, from the lookup that already finds the place, so it costs nothing extra. Absent means no heading ("never invent a name"). |
| `osmHours` | string, e.g. `"Mo-Sa 09:00-19:00; Su off"` | OSM `opening_hours` from Photon or Nominatim. OSM data is open (ODbL) and **may** be stored (`places-and-maps.md`). |

**Google opening hours are not a stored field.** The decision of 2026-12-05 says hours from Google are
fetched fresh and kept in memory, never saved. `app.js` holds them in a `Map` from `placeId` to
`{ periods, weekdayDescriptions, fetched }` for the page's session. `ux.md` B6 ("fetched once per stop and
saved with it") and A9 ("cached opening hours per stop") were written before that decision and should
follow it (handoff to Wren).

### 4.3 Versions

- `v` on each trip is the **format** version. `italy-itinerary-layout` is the **layout** version (`"2"` =
  one key per trip). They change for different reasons.
- Bump `v` only when a field changes **meaning or shape**. Adding an optional field never does, so all of
  Phase 1 stays `v: 1`. On a bump, Store gets one `upgradeTrip` step per version (`v1 → v2`), run in
  `loadTrip`, and the record is written back at its next normal save.
- A record with a `v` **greater** than the code knows comes from newer code, which means a rollback
  happened. It opens with `readOnly: true`, saves return `reason: "newer"`, and the planner says the trip was
  made with a newer version and disables editing. Old code never damages new data (prototype check 10).

## 5. How it degrades

- **No Google key, or no network:** trips, migration, routing and the day plan touch no network and work
  offline. Only the Google hours check needs a connection and a key (`ux.md` B6).
- **No storage (private mode, blocked):** `migrate()` and `listTrips()` report failure or return nothing.
  New trips live in memory (`createTrip` returns the trip even on failure), with the "can't save" message as today.
- **No saved data:** no trips, and the empty state with **Create your first trip** (`ux.md` A1).
- **Safari's 7-day eviction** (`safari-storage-eviction.md`) now removes **all** trips at once. With many
  trips, export (Phase 3, idea 11) and Add to Home Screen (Nico) matter more. Suggest calling
  `navigator.storage.persist()` when the first trip is created.

## 6. Test cases for qa-engineer

Seed `localStorage` with Playwright's `addInitScript`, then load the page. Cases 1-10 and 12 already pass
against the prototype Store from this design (21 checks, not in the repo).

1. **Migration:** seed `italy-itinerary-stops` with the owner's 59-place list plus one malformed entry. Expect
   one trip named "Trip to Roma and 6 more" (or the Spanish form) with 59 stops, the same ids and the same
   order and grouping as before. `italy-itinerary-stops` is unchanged byte for byte, `layout` = `"2"`, and
   the notice shows once and stays gone after **Got it** and a reload.
2. **Run twice:** reload, and there is still one trip. Remove the `layout` key and reload: still one trip, no duplicate.
3. **Two tabs migrating:** open two pages on the same seeded storage at the same time. Expect one trip. Add a
   stop in tab A, then reload tab B: the stop is there.
4. **Two tabs editing:** rename the trip in tab B while tab A has it open, then add a stop in tab A. The new
   name and the stop both survive. Delete the trip in tab B: tab A shows "We can't find that trip" and nothing crashes.
5. **Quota full during migration:** fill storage with a filler key so the trip write fails. Expect the old
   stops on screen, the "can't save" message, the old key intact and no `layout` key. Remove the filler and
   reload: the migration completes.
6. **Quota full on save:** add stops until a save fails. Expect the message, no crash, and the last good copy
   after a reload. Other trips still load and save.
7. **Corrupt data:** `italy-itinerary-stops` = `"{broken"`: the list shows `tripsUnreadable`, the text is
   untouched and there is no `layout` key. A trip key with bad JSON is left out of the list and not deleted.
   Stops with `lat: "x"` or `name: 5` are skipped. A trip named `<img src=x onerror=alert(1)>` shows as text.
8. **Delete the last trip:** expect the empty state. After a reload the migrated list does **not** come back.
   Undo on an empty trip brings back the same id and name.
9. **Bad links:** `?trip=nope`, `?trip=../x` and `?trip=` show "We can't find that trip". Back and Forward
   work. `?trip=<id>&code=abc` keeps `code` in the URL.
10. **Old `italy-itinerary-trips`:** seed `[{name:"Copy",stops:[same as current]},{name:"Summer",stops:[…, a
    new place]},"junk"]`. Expect "Summer" imported once (as `old2`), "Copy" skipped, and the key still there.
    Seed `"{broken"`: nothing imported, no error.
11. **Private mode or blocked storage:** the page loads, a trip can be planned in memory, and the "can't save" message shows.
12. **Newer format:** a trip with `v: 99` and an unknown field opens read-only, and after trying to edit, the
    field is still stored.
13. **No key, no network:** list, create, open, add a stop through the free search, then switch trips with Back and Forward.
14. **Old tab after deploy:** an old-version tab adds a stop after the new version migrated. The new version
    doesn't show it, and `italy-itinerary-stops` still contains it (known limit, 2.1).

## 7. Plan summary

- **Data:** new `italy-itinerary-trip:<id>`, `italy-itinerary-layout` and `italy-itinerary-trips-notice`.
  The old keys are kept read-only. Stops are unchanged in Phase 0.
- **Functions touched:** `store.js` (new API and `migrate`); in `app.js`, `save()`, the startup lines and
  a new `route()`; `index.html` gets the list section; `i18n.js` gets Wren's strings.
- **Risks:** the old trips key's shape is unconfirmed (it is read defensively); an old tab after the deploy;
  one eviction now takes every trip; the hours cost cap is still open (decision 2026-12-05).
