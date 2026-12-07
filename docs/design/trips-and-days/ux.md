# My trips and day-by-day plans: UX design

By Wren. Date: 2026-12-05. Sources: `docs/ideas.md`, `docs/personalization.md`, `docs/decisions.md`, `index.html`,
`app.js`, `i18n.js`, `store.js`, and `knowledge/ux-designer-apple-hig/`.

Who and when: Dani (or any traveler) has several trips: her own, a client visit, a team retreat. On the train or
in a hotel lobby she wants the right trip in one tap. Everything below serves that.

Part A is built (Phase 0). Part B is Phase 1, approved 2026-12-05; where it disagrees with `phase1-contract.md` or `docs/decisions.md`, those win. Part C (suggestions, 2026-12-06) follows Part B. Part D (start and end city, 2026-12-07) follows Part C. Part E (city order by hand and long-leg warning, 2026-12-07) follows Part D. Every string is in `strings-phase1.md`.

---

## Part A: My trips (Phase 0)

### A1. The flow, step by step

**First visit (nothing saved)**
1. Opens the site. Sees **My trips** with an empty state and one button, **Create your first trip**.
2. Taps it. A sheet asks only for **Trip name**. She types "Mexico City, March" and taps **Create trip**.
3. The planner opens for that trip, empty, with the cursor in **Place name**. Status line: Created "Mexico City, March". Add your first place.

**Returning visitor with stops already saved (before this change)**
1. Opens the site. Sees **My trips** with one card, named after her cities (A4). A notice above the cards says what happened.
2. Taps the card. The planner opens with all her stops, exactly as before.

**Returning visitor with trips**
1. Opens the site, sees her trips, most recently changed first.
2. Taps a card. Planner opens for that trip. **My trips** at the top-left takes her back.

**Create more:** **New trip** (top right of the list) opens the same sheet, then opens the new trip.
**Rename:** the card's edit button (or **Edit trip** in the planner) opens the sheet with the name filled in. **Save**.
**Delete:** inside that sheet, **Delete trip** (red text, bottom). Rules in A5.

### A2. Page layout

One page, `index.html`, two views. Only one shows at a time.

**Site header** (as today): brand, nav (How it works, Resources, Agents), Sign in. Change: the brand text stops
being the `h1` and becomes a link to the trips list (`<a href="index.html">`), so each view has exactly one `h1`.
The long subtitle ("Add a place and its address...") moves into the empty trip state (A6).

**Trips list view**

```
Phone (one column, 16px side margins)         Desktop (>= 820px, content max ~960px, centered)

[ site header ]                               [ site header ]
My trips                    [ + New trip ]    My trips                          [ + New trip ]
(notice, if migrated)                         (notice, if migrated)
+---------------------------------+           +----------------+ +----------------+ +--------------+
| ▮▮▮▮▮▮  (cover strip)           |           | cover strip    | | cover strip    | | cover strip  |
| Mexico City, March          [⋯] |           | Mexico City..[⋯]| | Nashville..[⋯] | | Client visit |
| 12 stops · 3 cities             |           | 12 stops·3 cit | | 4 stops·1 city | | No stops yet |
| Ciudad de México, Coyoacán +1   |           | CDMX, Coyoac+1 | | Nashville      | |              |
+---------------------------------+           +----------------+ +----------------+ +--------------+
+---------------------------------+           grid: repeat(auto-fill, minmax(260px, 1fr)), 16px gap
| ...                             |
+---------------------------------+
[ footer ]
```

- The list is a `<ul>` of cards. The **trip name is the link** (`<a href="?trip=ID">`), and its tap area
  stretches over the whole card (a `::after` overlay). The edit button sits above the overlay.
- Tab order per card: trip link, then edit button. One tab stop to open, one to edit.
- New trip is the single primary action. On phones it is at least 44 px high, in the title row.
- Names wrap (`overflow-wrap: anywhere`), never clip, never cause horizontal scroll at 320 px or 200% text.

**Trip card content (top to bottom)**

| Row | Shows | Notes |
|---|---|---|
| Cover | A strip of the trip's city colors (the same colors as the map markers), one block per city, up to 8 | No images, no Maps request, works offline. An empty trip gets a neutral strip. Sable styles it. |
| Name | Trip name, `h2` | Wraps to as many lines as needed |
| Dates | "Mar 10-16, 2027", only when the trip has dates | Phase 0 has no dates: the row is absent. Built with `Intl.DateTimeFormat` in the app language. |
| Counts | "12 stops · 3 cities" or "No stops yet" | Plural-aware, both languages |
| Cities | "Roma, Firenze, Pisa +4 more" (first 3 in travel order) | Hidden for an empty trip |
| Edit button | "⋯" icon, 44x44, `aria-label` "Edit Mexico City, March" | Icon is a line icon, not an emoji |

The color strip carries no information that isn't also in the text (cities line), so it is decoration
(`aria-hidden`).

**Sort order:** most recently changed first (a change is a new or removed stop, or a rename). A new trip is first.
Phase 1 changes this to Upcoming, then Undated, then Past (B1).

**Planner view** (today's screen, plus a trip bar under the site header)

```
[ site header ]
‹ My trips                                   (link, left, 44px high)
Mexico City, March                [ Edit trip ]   (h1; button is text, not icon only)
12 stops in 3 cities                         (today's #summary, moved up)
[ 1. Add a stop ] [ Import a Google Maps list ] [ 2. Your trip ] [ Google Maps key ]   (as today)
[ map ]
```

- `‹ My trips` is a real link to `index.html` (no query). It is the first thing after the site header, so it is
  the first tab stop in the page content. Its accessible name is "Back to My trips".
- The trip name is the `h1`. `document.title` becomes "Mexico City, March · Trip Itinerary".
- The browser's Back button also returns to the list (A3).
- The rest of the planner is unchanged: same cards, same order, same map. Only the stops of this trip show.
- "Clear all" now clears this trip's stops only. Its confirmation text is unchanged ("Remove all stops from your itinerary?")
  and does not need the trip name, because the trip name is the page title.

### A3. URL shape and history

| URL | View |
|---|---|
| `index.html` (and `/`) | My trips |
| `index.html?trip=<id>` | Planner for that trip |
| `index.html?trip=<unknown>` | "We can't find that trip" state (A6) with a link to My trips |

Why a query and not a hash: the hash is likely needed by Supabase sign-in callbacks and by the future
"link to a copy" share link (a hash carries the whole trip). A query keeps both free. It also works with
`python3 -m http.server` and Netlify with no redirect rules.

Behavior (for Nico/Vittorio to build):
- One router function reads `location.search` and shows one view. It runs on load and on `popstate`.
- Opening a card or **My trips** uses `history.pushState` (no reload). Create uses `pushState` to the new trip.
  Rename and delete use `replaceState` when they change the current URL. Back and Forward then work, and a
  bookmark of `?trip=<id>` opens that trip on the same device.
- The links are real `href`s, so middle-click, "Open in new tab" and no-JS fallbacks work.
- Keep any other query parameters (sign-in callbacks) when the app rewrites the URL. **Livia: please confirm**
  `auth.js` only strips its own parameters.
- Trip ids are the opaque random ids the app makes (like stop ids). A trip id is not a secret, and the link only
  works on the device where the trip is saved. Wording in A6 says so.
- Focus on navigation: after a route change, move focus to the new view's `h1` (`tabindex="-1"`) and update
  `document.title`. When returning to the list, move focus to the card just left (if it still exists).

**Performance and cost:** load the Google Maps script only when the planner view opens, not on the list.
The list needs no map, loads faster, and avoids a billed map load. (Marco: confirm the map and markers reset
cleanly when switching from one trip to another without a reload.)

### A4. People who already have stops saved

On first load of the new version, if there are saved stops and no trips yet:
1. Make one trip from them. Keep the stops and their ids as they are.
2. Name it from the cities, in the language of the app at that moment, and store it as plain text:
   - One city: "Trip to Roma" / "Viaje a Roma"
   - Two or more: "Trip to Roma and 6 more" / "Viaje a Roma y 6 más" (first city in today's travel order)
   - No cities known: "My first trip" / "Mi primer viaje"
3. Show a notice above the cards on the list, with a **Got it** button: `We saved your 59 stops as "Trip to Roma and 6 more". Rename it any time.`
   It shows once (remember the dismissal), and it is `role="status"`-friendly plain text, not a modal.
4. Never delete the old saved stops (key `italy-itinerary-stops`). Leave them in place as a safety copy so a
   revert of this feature loses nothing. The keys keep their `italy-itinerary-` prefix (decision 2026-12-04).
5. The older key `italy-itinerary-trips` was left by a reverted "My trips" attempt. Its shape is unknown. Do not
   read it as trips without checking, do not overwrite it, do not delete it. **Vittorio decides** (see Questions).
6. People with no saved stops and no trips are first-time visitors (A1).

### A5. Create, rename, delete

All three use one `<dialog class="sheet">` (the app already uses this for sign-in), opened with `showModal()`.
That gives the focus trap and Esc to close for free; focus returns to the button that opened it.

**Create sheet:** title **New trip**. Field **Trip name** (placeholder "e.g. Mexico City, March", max 60 characters,
`autocomplete="off"`, 16px text, `enterkeyhint="done"`). Buttons: **Create trip** (primary), **Cancel**.
Enter in the field submits. Empty or spaces only: inline error under the field, `role="alert"`, "Give your trip a
name.", focus stays in the field. Two trips may share a name; we don't block it.

**Edit sheet:** title **Edit trip**, same field filled in, buttons **Save**, **Cancel**. At the bottom, separated,
a destructive text button **Delete trip**. (Phase 1 adds the two date fields here.) After save, status "Renamed to
"X"." in the page's `role="status"`.

**Delete:**
- Trip has stops: an alert (second `<dialog>`, `role="alertdialog"`).
  Title: `Delete "Mexico City, March"?` Message: "Its 12 stops will be removed from this device. This can't be undone."
  Buttons: **Cancel** (default focus), **Delete** (destructive). Cancel is on the leading side, Delete on the trailing side.
  This follows HIG Alerts: an uncommon destructive action that can't be undone gets an alert.
- Trip has no stops: no alert. It is deleted at once and a toast says `Deleted "Client visit". Undo` for 15 seconds.
  The toast pauses while it has hover or focus, and also appears in the `role="status"` region so VoiceOver reads it.
  **Undo** restores the trip with the same id and name.
- After either delete: if the user was in the planner, go to the list (`replaceState`). Focus goes to the next
  card, or **New trip** if none are left. If none are left, show the empty state.

**Not designed in Phase 0:** reorder trips, duplicate a trip, archive, search. With fewer than about 10 trips they
aren't needed. Duplicate ("Copy this trip") is a good Phase 1 idea for repeat client visits.

### A6. States

| State | What people see | Notes |
|---|---|---|
| First visit, no trips | `h1` My trips. Title "No trips yet". Text: "Make a trip for each plan: your own getaway, a client visit, a team retreat." Button **Create your first trip**. | Primary button inside the empty state; the header **New trip** is hidden here so there is one primary action |
| Migrated | One card and the notice from A4 | |
| Empty trip (card) | "No stops yet", no cities row | |
| Empty trip (planner) | Today's empty text: "No stops yet. Add your first place above." and the long hint "Add a place and its address. Stops are grouped by city and put in an easy walking order." | The hint moves from the site header to here |
| Trip not found | `h1` "We can't find that trip". Text: "It may have been deleted, or the link came from another device. Trips are saved on the device where you made them." Link **Go to My trips**. | `document.title` also says so |
| Saving fails (storage full or blocked) | A persistent banner at the top of either view: "Couldn't save. This browser's storage is full or blocked, so changes may be lost when you close the page." | `Store` already returns false; show it on the first failure |
| Saved trips unreadable | "We couldn't read your saved trips. Nothing was deleted." with **Try again** (reloads) | Only if `Store` finds data it can't parse |
| Offline | Both views work (everything is local). The existing offline messages stay on search and import. | |
| Delete undone | Status: `Restored "Client visit".` | |
| Signed in | No change. The sign-in dialog text changes "trip" to "trips" (strings below). | Trips stay on this device |

### A7. Accessibility checklist (WCAG 2.2 AA)

- One `h1` per view; cards are `h2`; the list is a real `<ul>`.
- Everything is reachable with Tab; visible focus ring (3:1) on cards, on the edit button and in sheets.
- The card's tap area is large, but the link text is the trip name. No "Click here".
- Touch targets at least 44x44 (edit button, **My trips**, **New trip**, sheet buttons).
- Icons have text names (`aria-label`). The edit button's label includes the trip name so a list of buttons is
  not "Edit, Edit, Edit".
- Status messages (created, renamed, deleted, restored) go in a `role="status"` region that exists before the
  message is set. Errors in the sheet use `role="alert"`.
- Color alone never says anything: the cover strip repeats the cities as text.
- Works at 200% zoom and 320 px, light and dark, with `prefers-reduced-motion` (no sliding between views; a
  short fade at most) and `prefers-reduced-transparency` (Sable provides solid fallbacks).
- Tess: VoiceOver on iPhone and Mac, a keyboard-only run of create, rename, delete, undo, Back and Forward.

### A8. Every new and changed string

Add to `i18n.js`, `en` and `es`. Keys follow the `trip` prefix. Functions take the values shown. Spanish uses
"viaje" for trip and "parada" for stop. Quotes in Spanish are «».

**New**

| Key | English | Spanish |
|---|---|---|
| `tripsTitle` | My trips | Mis viajes |
| `tripsNew` | New trip | Nuevo viaje |
| `tripsEmptyTitle` | No trips yet | Aún no tienes viajes |
| `tripsEmpty` | Make a trip for each plan: your own getaway, a client visit, a team retreat. | Crea un viaje para cada plan: tu escapada, la visita a un cliente, el retiro del equipo. |
| `tripsCreateFirst` | Create your first trip | Crea tu primer viaje |
| `tripsMigrated` `({n, name})` | We saved your {n} stops as "{name}". Rename it any time. | Guardamos tus {n} paradas como «{name}». Puedes cambiarle el nombre cuando quieras. |
| `tripsGotIt` | Got it | Entendido |
| `tripNameOne` `({city})` | Trip to {city} | Viaje a {city} |
| `tripNameMore` `({city, n})` | Trip to {city} and {n} more | Viaje a {city} y {n} más |
| `tripNameFallback` | My first trip | Mi primer viaje |
| `tripCounts` `({stops, cities})` | {stops} stop(s) · {cities} cit(y/ies) | {stops} parada(s) · {cities} ciudad(es) |
| `tripNoStops` | No stops yet | Sin paradas |
| `tripCitiesMore` `({names, n})` | {names} +{n} more | {names} y {n} más |
| `tripEditNamed` `({name})` | Edit {name} | Editar {name} |
| `tripEditTitle` | Edit trip | Editar viaje |
| `tripNewTitle` | New trip | Nuevo viaje |
| `tripNameLabel` | Trip name | Nombre del viaje |
| `tripNamePlaceholder` | e.g. Mexico City, March | p. ej. Ciudad de México, marzo |
| `tripNeedName` | Give your trip a name. | Ponle un nombre al viaje. |
| `tripCreate` | Create trip | Crear viaje |
| `tripSave` | Save | Guardar |
| `tripCancel` | Cancel | Cancelar |
| `tripDelete` | Delete trip | Eliminar viaje |
| `tripDeleteTitle` `({name})` | Delete "{name}"? | ¿Eliminar «{name}»? |
| `tripDeleteBody` `({n})` | Its {n} stop(s) will be removed from this device. This can't be undone. | Sus {n} parada(s) se quitarán de este dispositivo. No se puede deshacer. |
| `tripDeleteConfirm` | Delete | Eliminar |
| `tripCreated` `({name})` | Created "{name}". Add your first place. | Creado «{name}». Añade tu primer lugar. |
| `tripRenamed` `({name})` | Renamed to "{name}". | Ahora se llama «{name}». |
| `tripDeleted` `({name})` | Deleted "{name}". | Eliminado «{name}». |
| `tripUndo` | Undo | Deshacer |
| `tripRestored` `({name})` | Restored "{name}". | Restaurado «{name}». |
| `tripBack` | My trips | Mis viajes |
| `tripBackLabel` | Back to My trips | Volver a Mis viajes |
| `tripPageTitle` `({name})` | {name} · Trip Itinerary | {name} · Trip Itinerary |
| `tripNotFoundTitle` | We can't find that trip | No encontramos ese viaje |
| `tripNotFound` | It may have been deleted, or the link came from another device. Trips are saved on the device where you made them. | Puede que se haya eliminado, o que el enlace venga de otro dispositivo. Los viajes se guardan en el dispositivo donde los creaste. |
| `tripGoToList` | Go to My trips | Ir a Mis viajes |
| `tripSaveFailed` | Couldn't save. This browser's storage is full or blocked, so changes may be lost when you close the page. | No se pudo guardar. El almacenamiento de este navegador está lleno o bloqueado, así que los cambios pueden perderse al cerrar la página. |
| `tripsUnreadable` | We couldn't read your saved trips. Nothing was deleted. | No pudimos leer tus viajes guardados. No se borró nada. |
| `tripTryAgain` | Try again | Reintentar |

Plural forms (English `1 stop`, `2 stops`; Spanish `1 parada`, `2 paradas`; `1 city`/`1 ciudad`) follow the
existing pattern in `tripSummary` and `importAdded`.

**Changed** (so the words match "trips")

| Key | Now | Becomes (en) | Becomes (es) |
|---|---|---|---|
| `navTrip` | Trip / Viaje | My trips | Mis viajes |
| `authSignedOut` | ...Your trip is still saved on this device. | You're signed out. Your trips are still saved on this device. | Cerraste sesión. Tus viajes siguen guardados en este dispositivo. |
| `index.html` sign-in dialog, two lines | "Your trip stays saved on this device either way." and "Your trip is saved on this device. Signing in doesn't copy it anywhere yet." | "Your trips stay saved on this device either way." and "Your trips are saved on this device. Signing in doesn't copy them anywhere yet." | Same meaning in Spanish when those lines move into `i18n.js` |

Text in `index.html` (headings, labels) still has to move into `i18n.js` for the language switch; this design
adds no new text to `index.html` that isn't in the table above. Also update `how-it-works.html` and `README.md`
to say trips (Nico/Vittorio with the build).

### A9. What the build needs from the data (for Vittorio)

Not a data model, just what the screens read:
- A list of trips: `id`, `name`, `created`, `updated`; Phase 1 adds optional `startDate`, `endDate`.
- Per trip, its stops (same stop shape as today). The cards need only the counts and the city list, in the same
  travel order `organize()` gives.
- Phase 1 per-trip data: city days, hotel, day assignment per stop, cached opening hours per stop.
- Migration as in A4, run once, never destructive.

---

## Part B: Phase 1, from a list to a day-by-day plan (plan only)

Goal: answer "What are we doing on Tuesday, and is it open?" Judge each piece by one test: does it help someone
abroad with a phone, a weak signal and ten minutes? So everything except the opening-hours lookup must work offline.

### B1. Trip dates (Edit trip sheet and card)

- **Edit trip** sheet gets **Start date** and **End date** (two native `<input type="date">`, optional). Native
  pickers give each language and country its own date format and a good phone picker for free.
- Validation, inline: end before start: "The end date is before the start date." A trip over 31 days: allowed,
  no warning in v1.
- Cards show "Mar 10-16, 2027" under the name. The list groups into **Upcoming** (today or later, soonest first),
  **No dates** (most recently changed first) and **Past** (most recent first). Section headings are `h2`;
  with 3 or fewer trips, skip the headings.
- Shortening dates after days are planned: stops from removed days go to **Unplanned**, nothing is deleted, and
  a status says "2 days removed. 7 stops are now unplanned." Fixed times on those stops are cleared (a time needs a day) and the status says so (B6a).

### B2. Days per city and the first split

New in the planner, shown only when the trip has dates and at least one stop. Under the trip summary, a
two-option switch **By city** | **By day** (a real radio group or segmented control, not tabs). **By city** is today's list, unchanged.

First time in **By day** (no days planned yet) shows a short setup, not a wall of options:

```
Plan your days
Tue, Mar 10 to Sun, Mar 15 · 6 days

How many days in each city?
  Roma        [ - ]  3  [ + ]    14 stops
  Firenze     [ - ]  2  [ + ]     9 stops
  Pisa        [ - ]  1  [ + ]     3 stops
5 of 6 days used.                       (status; "1 day left", or "1 day too many")

[ Plan my days ]
```

- Prefilled using the planning rule of thumb from the `trip-planning` skill: about one day per 5 stops, at least 1, then
  trimmed or grown to match the trip length. Cities in travel order. She can change any number.
- Steppers are real buttons with labels "Fewer days in Roma" / "More days in Roma" and a number readout.
- **Plan my days** is enabled when the days used equal the trip's days. If not: text under the button says what to
  fix ("Add 1 more day or take 1 away."). It never silently drops stops.
- One-city trips (a client visit) skip this step: all days go to that city.
- A travel day between cities is not modelled in v1 (B10 #2).
- The split: within each city, take the nearest-next order the app already computes and cut it into that city's
  number of days, so each day is one walkable cluster (B5). Runs in the browser, works offline, takes under a second.

### B3. The day view

```
‹ My trips
Italy, March                       [ Edit trip ]
By city | [By day]

Day  [ ‹ ]  Tue, Mar 10 · Roma  [ ›  ]      (native select under it lists all days + "Unplanned (3)")
Start: Hotel Raphael  [change]               (B4)
[ Open this day in Google Maps ↗ ]           (B7)

1  Colosseum              ⚠ none            
   ↓ 12 min walk
2  Roman Forum
   ↓ 4 min walk
3  Pantheon               ⚠ Closed Mondays. Moved to Tue.   [ Keep on Mon ]
...
Move to another day: each stop has a "Move" button -> a menu of days.
```

- A **day picker** (previous, next, and a select) replaces tabs. It never scrolls sideways, works at 320 px and
  200% zoom, and VoiceOver reads it as ordinary controls. (Open question: Sable may prefer day tabs on desktop.)
- The select also has **All days** (a list of every day in order, headings per day) and **Unplanned**.
- The map shows only the chosen day's stops, numbered 1..n for that day, plus the hotel marker. **All days** shows all.
  Every stop on the map is also in the list.
- **Move**: each stop row gets a **Move** button (not drag-and-drop in v1, since drag is hard on a phone and not
  keyboard-friendly). It opens a menu: "Move to Wed, Mar 11", ...,"Unplanned". After the move: status `Moved Pantheon to Wed, Mar 11.` with **Undo**.
- Stop numbers reset each day. The `h2` per day is `Tue, Mar 10 · Roma`.
- A day with no stops: "Nothing planned for this day. Move a stop here, or add one." (**Add a stop** scrolls to the form.)
- A city whose days differ: a day belongs to one city in v1.

### B4. Hotel as the start of the day

- Per city, a card "Where are you staying in Roma?" with the same **Place name** suggestions field and
  **Add place to stay**. Optional; asked once, shown in a collapsed section "Hotel" in the day view until set.
- Saved as a hotel for that city (not counted in "12 stops" and not on **By city**'s stop list).
- Each day shows a first row **Start: Hotel Raphael** and the first walk "↓ 9 min walk"; a last row **Back to Hotel Raphael**.
- Map: the hotel gets a different marker shape (a house), not a number.
- Changing hotel mid-city (two hotels in one city) is not in v1.

### B5. Neighborhood groups and walking time

- Within a day, if the stops' addresses give a neighborhood (Google `neighborhood` or `sublocality`), show a small
  heading when it changes: "Trastevere · 3 stops". No neighborhood data (Photon, Nominatim, address-only
  stops): no headings. Never invent a name.
- Between stops, the row `↓ 1.2 km` becomes `↓ 1.2 km · about 15 min walk`. It is an estimate from straight-line distance
  (about 1.3 x the line, at 4.8 km/h); the word "about" always shows. No Directions API in v1.
- Gaps over 25 minutes get a flag with an icon and text (not color alone): "Far apart: about 32 min walk. Consider a taxi or metro."
- A day with more than 7 stops: "This day has 9 stops. Most people manage 4 to 6." Not blocking; links to **Move**.

### B6. Opening hours and closed-day warnings

Decisions that apply (`docs/decisions.md`, 2026-12-05): Google hours are fetched fresh and kept **in memory only,
never saved**. They are fetched only when she taps **Plan my days** or **Check opening hours**, never on every add,
at most 60 stops per trip per page session. This keeps the paid lookup rare and in her hands.

**What she sees, in order**

1. Progress in place: "Checking opening hours… 12 of 40" (same pattern as import). The plan can't be used by
   mistake while it runs: the button is disabled and says so.
2. A stop open on its assigned day stays put. A stop closed on its day is moved to the nearest day in the same
   city where it is open. The row says **Closed on Monday. Moved to Tuesday, Mar 11.** with **Keep on Monday**
   (undo; it sets `keepDay`, so a later **Plan my days** leaves it there. A manual **Move** also sets `keepDay`). The day summary says how many moved
   ("2 stops moved because they're closed").
3. A stop closed on every day she's in that city stays where it is, flagged "Closed on all your days in Roma.
   Check your dates."
4. A stop with no hours (no Google key, address only, Google has none, OSM text we can't read): "Hours unknown" in
   secondary text, no warning, and a link **Check on Google Maps ↗** (decision 2026-11-29: link out for details).
5. A footer note once per trip, not on every row: "Hours can change, and holidays aren't included. Check before you go."
6. Failure. Offline: "You're offline. Connect to check opening hours." The days still plan, without hours.
   Partial: "Couldn't check hours for 3 places. They show Hours unknown." with **Try again**.
7. Over the cap: stops past the 60th show Hours unknown, with one line: "Opening hours are checked for up to 60 stops
   per visit. The rest show Hours unknown."
8. A Google Maps key is required (Photon and Nominatim have no hours). Without one: "Opening hours need a Google
   Maps key." in the day setup, linking to the key section. Stops from OSM that carry readable OSM hours still get
   warnings, with no network call.

**After a reload (the traveler's view)**

Hours live in memory only, so a reload or a new visit forgets them. What stays and what goes:

| Stays (saved) | Goes (needs another check) |
|---|---|
| The plan: every stop's day, the order, the hotel | The "Closed on…" warnings and "Moved to…" notes |
| Fixed times and **Keep on…** choices | The "Hours unknown" labels (they only mean something after a check) |
| Walking times and **Open in Google Maps** | The "2 stops moved" summary |

In the day view, a quiet line sits under the day picker until she checks again:
"Opening hours aren't saved. Check again to see warnings." with a **Check opening hours** button. Nothing is
re-fetched on its own, so the traveler stays in charge of the paid lookup. The plan itself is never changed by a
reload, and **Check opening hours** only warns; it does not move stops (only **Plan my days** moves them).
The same line shows right after she first plans without a key or when she is offline.

Why a single line and not a warning on every stop: with no check done, "Hours unknown" on every row would look like a
problem. Silence plus one honest line is calmer.

Wording list: see `strings-phase1.md` (English and Spanish).

### B6a. Fixed times

For a client meeting, a booked ticket, a tour: Dani knows the day and the hour, and the app must never argue.

**Set a time**

1. Needs trip dates. Without them, **Set time** shows "Add trip dates to fix a time." with **Add dates**.
2. In **By day**, each stop row has a **Set time** button (accessible name "Set time for Vatican Museums").
   **By city** shows the badge but has no button (v1 choice: one place to edit keeps it simple).
3. It opens the app's usual sheet, **Fixed time for Vatican Museums**, with two fields:
   **Day** (a select of the trip's days, "Tue, Mar 10 · Roma"; preselected when the stop already has a day, else
   empty) and **Time** (a native `<input type="time">`, so each country gets its own 12 or 24 hour picker).
   Help text: "This stop stays on this day and time when you plan your days."
4. Buttons: **Save** (primary), **Cancel**; when a time is already set, **Remove fixed time** (text button, bottom,
   not red: it's undoable by setting it again).
5. Empty day or time: inline error under the field, `role="alert"`, "Choose a day." / "Enter a time.". Focus goes to that field.
6. After save: status "Fixed Vatican Museums at 10:00." The stop moves to its day if it was elsewhere, and focus
   returns to the stop's **Set time** button (now **Change time**).

**How it shows in the day**

- The row starts with a pin icon and the time in text: **Fixed 10:00**. Icon plus words, never color alone.
- Fixed stops sit in time order; the other stops are placed nearest-next around them (the planner's rule). There is
  no visit length in v1, so the app does not promise the other stops fit between two fixed times.
- Two stops fixed at the same time: a gentle line on both, "Another stop is fixed at the same time: 10:00." No block.
- Walking minutes between rows work as for any stop.

**It never moves**

- **Plan my days** and **Check opening hours** never change a fixed stop's day or time, and the planner plans
  around it. This is also why a fixed stop shows no **Keep on…** button: it is already kept.
- She can still move it herself with **Move**. The time stays and the status says so:
  "Moved Vatican Museums to Wed, Mar 11. Still fixed at 10:00." with **Undo**. (v1 choice: a manual move keeps the
  time, because she chose the day; the time is hers to change.)
- Removing the time (**Remove fixed time**) keeps the stop on its day and lets the planner move it again.

**If the place is closed on that day**

The app can't move it, so it says so and gives one way out:

> Closed on Monday. This stop is fixed, so it didn't move. Pick another day.   **Change day**

- **Change day** opens the same sheet, focused on **Day**, time unchanged.
- The warning appears only after a check (B6) and uses the same icon-plus-text style as other closed warnings.
- Fixed stops also get a time-level check once hours are known (orchestrator decision 3): "Closed at 8:00 AM. Opens at 1:00 PM." with **Change time**. Last entry is not checked. The footer still says to check before you go.
- If hours are unknown, the stop shows **Hours unknown** as usual and nothing is claimed.

**When days change under a fixed stop**

Shortening the trip dates so a fixed stop's day disappears: the stop goes to **Unplanned** and its time is cleared,
because a time needs a day. The status says so ("1 day removed. 3 stops are now unplanned. 1 fixed time was cleared.").
Nothing else is deleted. Decision 2: the app asks first ("Clear fixed times?") and never clears a time quietly.

**Accessibility**

- The sheet is a `<dialog>` with `showModal()`: focus trap, Esc closes, focus returns to the opener.
- Visible labels on both fields (no placeholder-only). The time field has a 16px font so iOS doesn't zoom.
- The pin icon is `aria-hidden`; the text "Fixed 10:00" is what a screen reader reads, inside the stop's row text.

### B7. Open this day in Google Maps

- Button at the top of each day: **Open this day in Google Maps ↗** (opens a new tab, `rel="noopener"`, like today's link).
- The walking route runs hotel, stop 1, ..., last stop, hotel (if there is a hotel).
- Google Maps links take a limited number of waypoints, so a long day splits into **Open part 1 of 2 ↗**,
  **Open part 2 of 2 ↗**. **Marco: confirm the current limit** in the Maps URLs documentation. Today's per-city
  link has no cap and needs the same check.
- One stop: opens that place instead of a route (as today).
- The existing per-city **Open in Google Maps** stays in **By city**.

### B8. Empty and error states in Phase 1

| State | What people see |
|---|---|
| No dates yet | In the planner, under the summary: "Add dates to plan your days." and **Add dates** (opens the Edit trip sheet). **By day** is disabled with that text. |
| No stops yet | "Add some places first, then plan your days." |
| Stops changed after planning | A new stop goes to **Unplanned**; a status: "Added Trevi Fountain in Roma. It's unplanned." with **Move**. Removing a stop just renumbers the day. |
| Days don't add up | The count status under the steppers (B2). |
| Offline | Day plan, move, fixed times, walking times and **Open in Google Maps** work as far as their data is saved; only the hours check needs a connection. |
| After a reload | The plan stays. Opening-hours warnings are gone until she taps **Check opening hours** (B6). |

### B9. Estimate

| Piece | Size | Needs |
|---|---|---|
| B1 dates, card dates, list sections | Small | Vittorio: trip fields |
| B2 setup and split | Medium | Vittorio: day assignments; Chiara: rule check on Italy and Japan trips |
| B3 day view, move, map by day | Medium to large | Marco: markers per day; Sable: day picker |
| B4 hotel | Small | Marco: suggestions reuse |
| B5 neighborhoods, walking time | Small | Marco: neighborhood field from Places |
| B6 hours (in memory) | Medium | Marco: `regularOpeningHours`, 60-stop cap; Tess: tests with time zones |
| B6a fixed times | Small to medium | Vittorio: `day` and `time` on the stop; Tess: closed fixed stop, same-time stops |
| B7 day link | Small | Marco: waypoint limit |

Suggested order: B1, B2 + B3 (with B5 walking time), B7, B4, then B6 (it has a cost and the most edge cases).

### B10. Open questions, answered or marked

Settled by the owner's decisions (2026-12-05):

3. **Opening hours cost:** accepted, with the guard: hours only on **Plan my days** or **Check opening hours**, at most
   60 stops per trip per page session, kept in memory only. The rest of the safety net (budget alert, daily quota)
   is in Google Cloud.
5. **Fixed-time stops:** yes, in Phase 1 (B6a). A stop can have a day and a time and never moves on its own.
9. **Saved lists:** kept forever (decision 2026-12-05). Nothing the app saves expires. Google coordinates over 30
   days old are refreshed from the place ID when the trip opens, never deleted.

Chosen for v1 (change later if real use says so):

1. **Time zones:** "closed on Monday" uses the place's own weekday from the Places data (`day` in place local time),
   never the phone's. Marco still confirms the data is enough; if not, the warning is skipped, not guessed.
2. **Travel days between cities:** not modelled. A day belongs to one city. A long move is a note on the stop or
   the first stop of the next city. Chiara to revisit after real trips.
4. **Times inside a day:** closed days only (also for fixed stops). No "Open 9:00-17:00", no last-entry warning.
6. **Several hotels in one city, and rented homes:** one hotel per city. A rented home works if it can be found as a
   place; if not, it is left out and the day starts at its first stop.
7. **Day picker or tabs on desktop:** day picker (previous, next, select) everywhere. Sable and Tess compare once built.
8. **Group trips (team retreat):** not in this design (`ideas.md` "Later").

Still open:

10. **Share link to a copy** (decision 2026-11-29): does it carry days and fixed times? Fixed times are the
    traveler's own, so I lean yes; hours never (they aren't saved). Vittorio and Bruno.
11. **Trip with fixed stops and shortened dates:** clear the times with a status (the v1 behavior above), or ask first?

---

## Part C: Suggestions ("suggest, don't just warn")

By Wren, 2026-12-06. Rules and tap effects: `recommendations.md` (Chiara), shortened here only in wording. Markup:
`ui-phase1.md` section 13. Words: `strings-phase1.md` sections 9 to 14. Vittorio builds `Planner.suggest()` and
`applySuggestion()`; this part is only what the traveler sees and does.

Who and when: Dani has planned her days and the app has found a problem (Firenze needs 3 days and has 2). She is on a
train with ten minutes. She wants to know what is wrong, see the cheapest fix in one line, and tap it, or ignore it
without being nagged. Three promises: **nothing changes until she taps**, **every tap can be undone**, **no stop is
ever dropped without saying which**.

### C1. The flow, step by step (the owner's Firenze example)

1. She taps **Plan my days**. The plan appears. Under the day picker a quiet line says "3 suggestions. Nothing changes
   until you choose." with **Review**.
2. She taps **Review**. The picker moves to the day that has the most important suggestion, and focus lands on its card.
3. The card on Firenze's first day reads "Firenze needs about 3 days. You gave it 2." Three buttons, the first one
   filled: **Use Belluno's day** (small text: "Unplanned: Sedico and Belluno."), **Add a day to Firenze**, **Move 5
   stops to Unplanned** (small text names two and says "+3 more"). Under them, a plain **Not now**.
4. She taps **Use Belluno's day**. The plan changes at once. The card is gone. A line at the bottom of the screen says
   "Gave Belluno's day to Firenze. Moved 2 stops to Unplanned: Sedico and Belluno." with **Undo**. A screen reader says
   the same, then "2 suggestions left."
5. Focus goes to the heading of that day, so she is not dropped at the top of the page.
6. If she taps **Undo** (in the line, or **Undo last change** at the bottom of the day), the plan is exactly as it was
   and the card is back, with focus on its first button.
7. If instead she taps **Not now**, the card hides. The count drops by one and a link "Show 1 hidden suggestion"
   appears in the summary. The plain note ("Firenze needs about 3 days...") stays visible, so the problem is still
   told, only without buttons.

Principle behind every choice below: the traveler's list and plan are the content; a suggestion is a guest in it. It
sits where the problem is, speaks once, and leaves when asked.

### C2. The card

```
+------------------------------------------------------------+
| Suggestion                                                  |   small label (so it is clear this is optional)
| Firenze needs about 3 days. You gave it 2.                  |   one line of message
|                                                            |
| [ Use Belluno's day                       ]  filled        |   primary: keeps the most
|   Unplanned: Sedico and Belluno.                            |   small text inside the button
| [ Add a day to Firenze                    ]  plain         |
| [ Move 5 stops to Unplanned               ]  plain         |
|   Fiaschetteria and 4 more                                  |
|                                                    Not now |   text button, trailing
+------------------------------------------------------------+
```

- **Message:** one sentence, what is wrong in the traveler's words. No "Warning", no exclamation mark, no red.
- **Buttons:** 1 to 3, in the order Chiara set (the option that keeps the most booked stops, then must-see stops,
  then the dates, then all stops). The first is filled; the others are plain. A button that does nothing to the plan
  (**Check the hours**) is a link and opens a new tab with "(opens in a new tab)" for screen readers.
- **Button text:** a verb and the thing it acts on ("Add a day to Firenze", not "Yes"). Long stop names wrap; they are
  never cut off.
- **Small text inside a button (the hint):** says the cost or the consequence *before* the tap, so she never learns it
  from the Undo line. Used for: the cost in days ("No extra days", "About 1 extra day"), which stops go to Unplanned,
  "The end date moves to Mar 17." when the trip has dates, "You'll need to change your ticket." and "Frees a day for
  Firenze." One short line each. A button with nothing to warn about has no hint.
- **Not now:** always last, always the same words. It hides this card for this problem until the plan changes
  (remembered per trip). It is not red and not a Cancel.
- **While applying:** the card's buttons are disabled for the instant it takes, so a double tap cannot apply twice.
- **If the plan changed under the card** (rare: another tab, or an Undo): "The plan changed, so we updated the
  suggestions." and the cards redraw. Nothing is applied.
- **If applying fails:** "Couldn't make that change. Nothing was changed." in the card, buttons enabled again.

### C3. Where cards appear

A card sits **next to the thing it is about**, and replaces the plain note about the same thing. If she taps **Not now**,
the plain note comes back, so a warning is never lost.

| Rule (recommendations.md) | Placement | Replaces this plain text |
|---|---|---|
| A. City needs more days | City level: under the city's row in **Plan your days** (setup, reopened with **Plan days again**) and, in the day view, directly under the heading and meta line of that city's first day | `planOver` note |
| B. Day is too full | Day level: under the day heading, after the meta line and any city card | `dayBusy` and `dayFull` notes |
| C. Far town needs a whole day | Day level, on the day that holds the town (or city level when the town has no day yet) | none |
| D. Stop closed on all the city's days | Stop level: inside the stop's row, after its warning | `hoursClosedAll` warning |
| E. Fixed stop is closed | Stop level, same place | `fixedClosed` warning and its **Change day** button (both come back if she taps **Not now**) |
| F. Far apart | Leg level: the far walking row itself grows the buttons; its text becomes the card's message | the longer `walkFar` text |
| G. Duplicates | Stop level, under the first of the two stops in list order, in **By city** and **By day**. Both names and addresses are shown, so she can compare | none |

- **By city** shows only duplicate cards (the other rules need days). **By day** shows all. **All days** and
  **Unplanned** show no cards, only the summary and a "1 suggestion" mention in each day's meta line, so she can see
  which days have one.
- No card is a popup, a modal or a banner pinned to the screen. Cards scroll with the content. Nothing covers the map.

### C4. Order and how many at once

**Order**, most at stake first: (1) a fixed stop that looks closed (E), (2) a city short of days (A), (3) a far town
that fills a day (C), (4) a stop closed on all the city's days (D), (5) a packed day (B), (6) possible duplicates (G),
(7) a far walk (F). Ties go to the earlier day. This ranking decides which cards show and the order of **Review**; on
the page each card stays where it belongs (C3).

**How many:** at most **3 cards per view** (one day in **By day**, the whole list in **By city**). More are not
dropped: a text button under the day's meta line says "Show 2 more suggestions", then "Show fewer". The summary count
always counts all of them. Three is a ceiling, not a target: most days show none or one.

**Never in the middle of an edit:** no card appears or disappears while a sheet is open or while the hours check runs.
Cards that depend on opening hours (D, E) only appear after a check, as hours do (B6).

### C5. The summary count

At the top of the day view, below the sticky day picker, one block:

```
3 suggestions                                [ Review ]
Nothing changes until you choose.
Show 1 hidden suggestion
```

- Shows only when there is something to say: at least one suggestion or at least one hidden one. With none and none
  hidden, nothing shows (an empty box saying "All good" every time would be noise).
- Only hidden ones left: "No suggestions." and the **Show 2 hidden suggestions** link.
- **Review** goes to the first suggestion by the C4 order: it sets the day picker to that day and focuses the card.
- **Show hidden** brings every hidden card back (it clears "Not now" for this trip).
- In **By city** the same block counts duplicates only ("2 possible duplicates"). After an add or an import that finds
  one, the status says so: "Added Trevi Fountain in Roma. 1 possible duplicate." (see `suggDupFound`).
- The count is not a live region. It is announced only through the status line after an action (C6, C9).

### C6. After a tap: the Undo line

Reuse the toast (`#tripToast`) and the page status (`#pageStatus`); no new component.

- **Text:** what happened, with the names of any stop that moved to Unplanned. Calm, past tense, one or two
  sentences. Examples: "Added a day to Firenze. The trip now ends Mar 17." / "Moved 5 stops to Unplanned:
  Fiaschetteria and 4 more." (It names up to two stops, then "+3 more"; the full list is in **Unplanned**.)
- **Undo button** in the line (`tripUndo`). Undo restores days, Unplanned, fixed times and must-see marks exactly, and
  brings the card back.
- **Time:** the line stays 8 seconds (Chiara's rule) and pauses while it has hover or focus, like the delete toast. A
  timer alone fails WCAG 2.2.1 for people who read slowly or use a screen reader, so the same undo is always available
  as **Undo last change** (a text button in the day's tools), until the next change or until she leaves the trip.
- **Status text:** the same sentence goes to `#pageStatus` (polite) so VoiceOver reads it, followed by "2 suggestions
  left." or "No more suggestions."
- **After Undo:** status "Undone." Focus returns to the first button of the card that came back (or the day heading if no card).
- **Focus after a tap:** the tapped button disappears, so focus moves to the heading of the day that held the card (city
  groups in **By city**). Never to the top of the page and never into the day she did not choose to open.
- A move to another day that the card caused does **not** switch the picker: she stays on the day she is looking at
  and the status names the target day.

### C7. Day trip and overnight labels

A day that is a day trip says so in three places, in text (no color or icon alone):

- **Heading:** `Tue, Mar 10 · Belluno area` as always, with a tag under it: **Day trip from Venezia**.
- **Note under the meta line** (soft, not amber): "About 2 h each way. Leave by 8:30." The time is a hint, not a fixed
  time; it has no badge.
- **Day select:** `Tue, Mar 10 · Belluno area · Day trip` (kept short for 320 px).

A night away (Rule C, button 2):

- **Heading tag** on the night's day: **Night in Sedico** with the house icon; note: "Hotel changes tonight."
- The day before: note "Half day. You sleep in Sedico tonight." The day after: "Half day. You travel this morning."
- The hotel row of the night's day says the new hotel once she adds one (**Where are you staying in Sedico?** is
  offered, as for any city).

A stop shown in a satellite town on a base city's day keeps today's `dayTripTo` label; the new tags are for whole days.

A transit leg (Rule F, button 3): the walking row becomes "Transit · about 40 min" with **Directions** (opens Google
Maps) and **Walk instead** (undoes it for that leg only). No icon for transit in v1; the words say it.

### C8. The must-see toggle

- **Where:** a **Must-see** button in each stop's row in **By day** (next to **Move** and **Set time**), with a star
  icon. **By city** shows only the result, as with fixed times (B6a). Unplanned stops have no toggle (they only have
  **Move**).
- **State:** a real toggle button with `aria-pressed`. On: a filled star and a heavier border. Off: an outline star.
  The shape and `aria-pressed` carry the state, not color. The button's name stays "Must-see" in both states.
- **Badge:** when on, a **Must-see** star badge appears beside the stop name in both views. In **By day** it is hidden
  from screen readers (the button already says "pressed").
- **Status (not an Undo toast; the toggle undoes itself):** "Marked Colosseum as must-see. Suggestions will leave it where it is." / "Colosseum is no longer a must-see."
- **What it does:** suggestions never move a must-see stop to Unplanned or another day (Rule 3 and 8). If every stop
  of a day is must-see and the day is packed, the card's second and third options vanish and only the options that
  keep stops remain (for example **Add a day**).
- Nothing else changes. It is not a rating and does not show on the map.

### C9. Duplicates: "Same place?"

```
Same place?
Vicus Caprarius - The Water City and Vicolo del Puttarello, 25 look like the same place.
  Vicus Caprarius - The Water City      Vicolo del Puttarello, 25, Roma
  Vicolo del Puttarello, 25             Vicolo del Puttarello, 25, Roma
[ Merge into Vicus Caprarius - The Water City ]   filled
   The other one is removed. Notes and times are copied.
[ Keep both ]
   We won't ask again.
                                              Not now
```

- The two names and their addresses are listed so she can check with her own eyes. The kept stop is the one named in
  **Merge into** (Chiara's rule G chooses it).
- **Merge** removes one stop, so it is the one card button that deletes something. It is still undoable (Undo line, and
  the removed stop's name is in the sentence: "Merged Vicolo del Puttarello, 25 into Vicus Caprarius - The Water City."), so no alert.
- **Keep both** is permanent for that pair (remembered); **Not now** is not. Both are offered because a traveler who is
  unsure should not have to decide forever.
- If both stops have a fixed time, only **Keep both** and **Not now** show, with "Both have a fixed time, so we won't merge them."
- Shown at import and when adding (status line mentions the count, C5), never as a popup in the middle of planning.

### C10. Screen reader and keyboard (WCAG 2.2 AA)

- **Card:** a `div role="group"` named by its label and message ("Suggestion: Firenze needs about 3 days. You gave it
  2."). Not `role="alert"`, not `aria-live`: a suggestion is never urgent, and a card that appears on its own must not
  interrupt. Not a `section`, to avoid a landmark per card.
- **Reading order = visual order:** label, message, buttons in order, **Not now** last. Tab goes through them in that
  order; no arrow-key menus, no Escape handler (Escape never dismisses a card by accident).
- **Button names** include the hint (the hint is inside the button), so "Add a day to Firenze. The end date moves to
  Mar 17." is read as one name. **Not now** is in the card's group, so context names it.
- **Announcements (polite, one per action, in `#pageStatus` or `#dayStatus`):** the result sentence plus "2 suggestions
  left."; after **Plan my days**: "Planned 6 days. 3 suggestions." (replaces the plain "Planned 6 days."); after a
  change she makes that creates one: "Moved Pantheon to Wed, Mar 11. 1 new suggestion." The count block itself is not
  live, so nothing is announced twice.
- **Focus:** programmatic only to: the card (from **Review**), the day heading (after a tap), the first button of a
  restored card (after Undo). The card has `tabindex="-1"` for that; it is not a Tab stop.
- **Touch and zoom:** every button at least 44 px high, at least 8 px apart; at 320 px or 200% text the buttons are full
  width and stacked, and the card never scrolls sideways. The hint wraps inside its button.
- **Contrast:** 4.5:1 for text, 3:1 for the card edge, star and focus ring, in light and dark and on solid fallbacks
  (`prefers-contrast`, `prefers-reduced-transparency`). The card is solid (content layer, not glass).
- **Motion:** none required. With `prefers-reduced-motion: no-preference` a 150 ms fade in or out is allowed; never a
  slide or a height animation.
- **The map:** nothing about a suggestion appears only on the map. A transit leg and a day trip are in the list text.
- **Language:** every string exists in English and Spanish (`strings-phase1.md`); times, dates, numbers and lists
  come from `Intl`.

### C11. States

| State | What she sees |
|---|---|
| No plan yet | No cards, no summary. The setup text is unchanged. |
| Plan with no problems | Nothing extra. No "All good" banner. |
| All suggestions hidden | "No suggestions." and **Show 2 hidden suggestions** |
| Last suggestion applied | Status "No more suggestions." and the summary disappears |
| Hours check running | D and E cards are not shown yet; others stay |
| No Google key, or offline | Suggestions that need no hours work offline. **Check the hours** is a link and needs the connection like any link. |
| Trip has no dates | Rules D and E do not trigger; **Add a day** has no end-date hint; **Add dates** (existing) is the way to unlock more |
| Apply fails or the plan moved | See C2 |

### C12. Not designed here

A "Recently changed" history list; reordering suggestions; suggestions for a whole trip on **My trips**; a per-rule
setting to turn suggestions off (the summary's hidden link and **Not now** are enough for v1); a trip menu (there is
none, so the duplicate count lives in the summary).

---

## Part D: Start and end city

By Wren, 2026-12-07. Owner's words: "I want to tell the app where I am going to start my trip. My trip in this case is going
to start in Milan, then it should plan my itinerary from there." Plus an optional ending city (fly in to Milan, out of Rome).
Data: Vittorio adds `trip.startCity` and `trip.endCity` (each names one of the trip's city groups, or nothing) and makes
**Plan my days** order cities from the start and finish at the end. Markup: `ui-phase1.md` section 15. Words:
`strings-phase1.md` section 15.

Who and when: she lands in Milano on a Tuesday, flies home from Roma ten days later. She is on the sofa, or in the airport
queue with ten minutes. She wants one answer: "does the app know I start in Milano?" Three promises: **the app never reshuffles
days she already has**, **a fixed-time stop never moves**, **nothing she chose is dropped without saying so**.

### D1. Where it lives (decided)

**One place to set it: the Edit trip sheet, as two native selects under the dates. One place to see it: the Plan your days
setup, as a line and two small tags. A Change link in the setup opens the sheet.**

Why:

- **The trip is the owner of this fact.** "We start in Milano" belongs to the trip like its name and dates, not to one
  planning session. It also has to work with no dates (the **By city** list uses the same order) and when days are already
  planned. The setup only exists with dates and no plan, so it can't be the only home.
- **Save and Cancel are a safety net.** The sheet commits on **Save**, so a slip on a select changes nothing. Selects that
  reorder a live list on every tap would feel like the app reshuffling behind her back.
- **Where she thinks about it is the setup.** She sees her cities there in order, so the setup shows the result
  (D3) and one tap on **Change** gets her to the right field with focus on it. No second set of controls to keep in step.
- **Native selects (HIG: pickers for a short list, not a text field).** Few choices, no typing, the phone shows its wheel,
  VoiceOver says "pop-up button". Visible labels above each select, never placeholder-only (HIG text fields).
- **Taps:** from the trip page: **Edit trip**, Starting city, pick, **Save** is 4. From the setup: **Change**, pick, **Save** is 3.

Rejected: a "start here" star on each city (hidden, no end city, no place for the hint); selects directly in the setup
(only there with dates, and no Save safety); a separate screen (a whole page for two choices).

### D2. The flow, step by step

**A. First time (no plan yet), her Milano case**

1. She opens the trip **Italy, March** (Milano, Verona, Firenze, Roma have stops) and taps **Edit trip**.
2. The sheet shows name, dates, then **Starting city** and **Ending city**, both **Any**, with one line under them:
   "Any means the app picks the order. Only cities with a place are listed."
3. She picks **Milano** in Starting city. A polite status line under the selects says "Your trip starts in Milano."
4. She picks **Roma** in Ending city. The line says "Your trip starts in Milano and ends in Roma."
5. She taps **Save**. The sheet closes and the page status says the same sentence.
6. In **By city** the city groups now follow Milano first, Roma last. In **By day**, the setup shows "Starts in Milano. Ends in
   Roma. Change", and the city rows run Milano, then the nearest-next cities, then Roma, with a **Start** tag on the first
   row and an **End** tag on the last.
7. She sets days per city and taps **Plan my days**. Day 1 is in Milano; the last day is in Roma.

**B. She already has a plan and changes the start or end city**

1. She saves the sheet with a new city. **Nothing in the plan changes.** Days, moves and fixed times stay.
2. If the planned days no longer begin in the starting city or end in the ending city, a calm notice shows at the top of
   **By day**: "Your days don't follow your starting and ending cities yet. Plan the days again to fix that. Fixed times stay on their days."
   Buttons: **Plan days again** and **Not now**. (Rule: show it when the first planned day's city is not the start city,
   or the last planned day's city is not the end city. If the plan already fits, no notice and nothing to do.)
3. **Plan days again** opens the setup (existing `planAgain`) with the new order and her last days-per-city numbers kept. She
   reads the order, changes numbers if she wants, then taps **Plan my days**. That second tap is the ask: nothing reshuffles
   before it.
4. **Not now** hides the notice until she opens the trip again. It comes back then; it is not a nag within one visit.
5. Fixed-time stops never move (existing decision, 2026-12-05). If the new order would put another city on the date a stop
   is fixed to, the setup says so before she plans (D6) and plans nothing until she chooses.

**C. She clears it**

She picks **Any** again and saves. The order goes back to the app's choice on the next plan. Nothing else changes, and the
same notice rules apply (D2.B has nothing to say when the choice is Any).

### D3. What the setup shows

```
Plan your days
Tue, Mar 10 to Sun, Mar 19 · 10 days
Starts in Milano. Ends in Roma.   [ Change ]

How many days in each city?
  Milano    Start   [ - ] 2 [ + ]    4 stops
  Verona            [ - ] 1 [ + ]    5 stops
  Firenze           [ - ] 3 [ + ]   12 stops
  Roma      End     [ - ] 4 [ + ]   14 stops
10 of 10 days used.
```

- The line above the steppers has four forms: "Starts in {city}." / "Ends in {city}." / both with two cities / "Starts and ends
  in {city}." With neither set, and two or more cities: "The app picks the order." and a link **Set start and end** (this is how
  she finds the feature without opening the sheet first). With one city or none, the line is left out.
- **Start** and **End** are short text tags on the first and last row (round trip: one tag, "Start and end"). Text, not color or position
  alone.
- The tags and the line state the order; they don't make her reorder. Reordering the middle by hand is Part E.

### D4. A city that has no stops yet (Milano, nothing saved there)

**v1: the selects list only cities the trip already has stops in.** Under them, one hint says what to do: "Only cities with a
place are listed. Not there? Add a place in that city first, then come back."

Why this is the simplest honest v1: the app groups stops by city name (`decisions.md`, 2026-12-04), so a "city" exists only
because a stop is in it. A typed-in city would need the app to find it, spell it the way Google does (Milano or Milan),
and decide how many days a city with no stops gets. Each of those is a real design. A hint costs one sentence and
nothing breaks. It costs her one extra step (add her Milano hotel or the Duomo, 20 seconds), and that stop is useful anyway.

What it looks like when she has nothing yet:

| She has | Sheet shows |
|---|---|
| No stops | Both selects disabled, showing **Any**. Hint: "Add some places first. Then you can choose where your trip starts and ends." |
| Stops in one city | Both selects enabled with that city and **Any**. Choosing the only city changes nothing in the order; harmless. |
| Stops in 2 or more cities | As in D2. |

**v2 (not now):** a last option in each select, **Another city...**, opens a city search (the same suggestions as the add
form, limited to cities) and adds an empty city to the trip. Open decisions for that version: how many days an empty start
city gets (an arrival day? zero?), how it shows in **By city** (a header with "No stops yet. Add a place."), and what happens
to it if she never adds a stop. Other v2 ideas: use the **place to stay** (B4) as the start, an arrival airport, split a
round trip's days between the first and the last day (D5). (Moving cities up and down by hand is now Part E.)

**If a saved start or end city loses its stops** (she removes the last Milano stop): her choice is kept, not cleared. The select
keeps it as "Milano (no places now)" and the hint says why; the planner treats it like **Any** until a place comes back.
Nothing she chose disappears without her seeing it (same spirit as "Saved lists are kept forever").

### D5. Round trip (start and end are the same city)

Allowed. Line: "Starts and ends in Milano." Status in the sheet: "Round trip: your trip starts and ends in Milano."

- **v1 behavior (Vittorio confirms):** a city has one block of days. Milano's days come first, and the other cities are ordered
  so the **last** one is the nearest to Milano, which makes the way back short. The ending is not a second block of days in
  Milano. The setup says so plainly: "You fly out of Milano. Its days are at the start." The wording is `planRoundTrip` in the
  strings file. The row tag reads **Start and end**.
- **Why not split the days:** it needs two Milano blocks, two lines in the stepper list and a rule for how many nights go where.
  Chiara should say whether travelers really want a last night near the airport; if yes, that is v2.
- One-city trip with start = end: the line is left out (nothing to order).

### D6. Fixed times and a conflicting order

Fixed-time stops never move. After a change of order, **Plan days again** compares the new order with every fixed stop. If a
fixed stop's date would fall in a different city's days, the setup shows a warning notice above **Plan my days** (icon plus
words) naming the stop, its date and city:

"Colosseum is fixed on Sat, Mar 14 in Roma, which no longer fits the order. Change the starting or ending city, or move the fixed time."

**Plan my days** keeps its usual rule (enabled when the day counts add up); the planner keeps the fixed stop on its date and
puts that city's days around it. Which of the two (keep the date and let the city order bend, or refuse) is Vittorio's rule
to write; this design needs only that the app **names the conflict before planning** and never moves the stop. See D10.

### D7. States and edge cases

| State | What she sees |
|---|---|
| No stops | Selects disabled with the hint (D4). |
| One city | Enabled, harmless. Setup shows no order line. |
| Start and end both Any | The setup line says the app picks, with **Set start and end**. |
| Start set, trip has no dates | Sheet and **By city** work. **By day** keeps its "Add dates" note. |
| Saved start city has no stops now | Kept as "{city} (no places now)" with the hint; the planner ignores it for now (D4). |
| City renamed or merged (all its stops moved) | Same as above. |
| A plan already fits the new start and end | No notice. |
| Language switched | Labels and hints change; city names are data and stay as they are. |
| Offline | Everything works. No lookups here. |
| Share link to a copy | Carries `startCity` and `endCity` with the trip. (Vittorio and Bruno, with open question 10 in B10.) |
| Newer-version trip (read-only) | The sheet isn't available; the setup line is shown without **Change**. |

### D8. Accessibility (WCAG 2.2 AA)

- Two real `<label for>` and `<select>` pairs; the hint and round-trip line are tied with `aria-describedby`. "Any" is a real
  option, so VoiceOver says "Starting city, Any, pop-up button".
- The status line under the selects is `aria-live="polite"` and says the full result, not just the city.
- Keyboard: Tab to each select, arrows to change, Enter or Esc as usual. **Change** and **Set start and end** are buttons styled as
  links; they open the sheet and put focus on **Starting city**. When the sheet closes, focus returns to the control that opened it.
- The city rows' **Start** / **End** tags are text; the rest of the row reads as before. 44px tall controls, stacked full width
  so a 320px phone and 200% zoom never scroll sideways. Long city names wrap inside the select's closed state by truncation
  only (a native select cannot wrap); the full name shows in the open list and the status line.
- The notice in **By day** is `role="status"`, not an alert: it is information, not an error. Its focus order is before the
  day picker so keyboard users meet it first.
- Everything on the map is in the list; this part adds nothing to the map.

### D9. Spanish

Latin American, "tú", sentence case. "Start" and "end" follow the existing **Fecha de inicio / Fecha de fin**, so the sheet reads
as one family: **Ciudad de inicio**, **Ciudad de fin**. **Any** is **Cualquiera** (works for both). "Round trip" is "ida y vuelta",
which every traveler knows. All strings with plural or city forms are in `strings-phase1.md` section 15.

### D10. Handoffs and open questions

For Vittorio:
- Fields and behavior: `startCity`, `endCity` on the trip; a value that matches no city group is ignored by the planner but
  kept (D4). The **By city** order should follow the same start and end, so both views agree (recommended).
- Notice rule (D2.B) uses the plan itself (first and last planned day's city), no extra saved field.
- Round trip (D5) and the fixed-stop conflict (D6): the rules, and what **Planner.plan** reports for the setup to name.
- Include both fields in the share link.

For Chiara: does a round trip want a last night in the arrival city? Does "start city first, end city last, nearest-next in
the middle" give sensible routes for Italy and for Japan (Tokyo in, Osaka out)? Should a start city with a long way to the next
one suggest a travel day (B10 #2, not modelled yet)?

For Sable: section 15 of `ui-phase1.md`; two small rules at most.

For Tess: change start and end with and without a plan; round trip; a start city whose last stop is removed; a fixed stop in a
city that would move; Spanish; 320px and 200% zoom; VoiceOver on the sheet and the notice.

---

## Part E: City order by hand, and the long-leg warning

By Wren, 2026-12-07. Owner's trip: Italy, 14 fixed days, starts in Milano, ends in Roma, family in Sedico/Belluno. Chiara's review
(`start-end-review.md` section 4, points 1 and 2): the app's order comes from straight-line km and can't see which train lines exist,
so **the order is a first draft the traveler can change, and a long-leg flag shows where the draft hurts**. Words: `strings-phase1.md`
section 16. Planner needs: E8.

Who and when: Dani sees the suggested order, notices "Venezia, then Cinque Terre" has a warning on it, and wants Firenze in between.
She is on a sofa or a train with a few minutes. She wants to fix one thing with one or two taps and see it stay fixed.
Promises: **a manual order always wins over the app's**, **nothing in her day plan moves until she taps Plan my days**, **the warning
informs, never blocks**.

### E1. Decisions

| Question | Decision | Why |
|---|---|---|
| Where to reorder | **Move up / Move down buttons on each city's header in By city.** | One place, already where she reads the cities. Real buttons work with VoiceOver, keyboard, switch control and a thumb. |
| Drag and drop | **Not in v1.** | Touch drag in plain JS fights page scrolling, needs long-press, auto-scroll and a keyboard twin anyway (the buttons). Two ways to do one thing doubles the testing. With 5 to 10 rows, buttons are fast enough. Revisit if real use says otherwise. |
| What moves | **A row**, the planner's unit (cities that share days: Firenze + Pisa, Sedico + Belluno, the 15 km rule). | The days are per row, so the order must be too. |
| Pins | **Starting city is always first, ending city always last** (Part D). Their rows have no arrows. | Her flights fix them. The order of the middle is what is open. |
| Undo | Moves have none (move it back). **Reset** has an Undo line. | A move is its own undo; Reset throws away many moves. HIG Alerts: no alert for undoable actions. |
| Compact "order" panel above the list | Rejected for v1. | A second list to keep in step. If tall rows make long scrolls annoying, it is the upgrade. |
| Long-leg link | **Google Maps transit directions between the two rows' centres** (`travelmode=transit`, no key). | Fits the decision "link out to Google Maps", works worldwide, never driving. |

### E2. Flows

**A. First reorder (the owner's case).** Trip: Milano (start), Verona, Sedico + Belluno, Venezia, Cinque Terre, Firenze + Pisa, Roma (end).

1. In **By city** a quiet line under the summary says "Cities are in the app's suggested order. Use the arrows to change it."
   Between **Venezia** and **Cinque Terre** a note says "Long travel day, check train times" (E5).
2. Milano and Roma show their tag (**Start**, **End**) and "Stays first. Change it in Edit trip." / "Stays last...". No arrows.
3. She taps **Move Firenze and Pisa up, 6 of 7** (the arrow on Firenze's header). The row swaps with Cinque Terre. Focus stays on
   that same arrow, now on its new spot, and the page scrolls so the header stays visible.
4. The status says "Moved Firenze and Pisa up. Now in position 5 of 7." The quiet line becomes "Cities are in your order." with
   **Reset to suggested order**. The Venezia and Cinque Terre note is gone; a check on the new neighbours may show another.
5. Stop numbers and map colors follow the new order. The map and the list agree.

**B. She already has a plan.** Same taps. Nothing in her days changes. The status adds one sentence the first time the plan falls
behind: "Your days keep the old order until you plan them again." In **By day** the existing notice (Part D2.B) shows with
**Plan days again** and **Not now**. It now covers any order change (its words change, see strings 16). **Plan days again** opens
the setup with the new order and her days-per-city kept; **Plan my days** is the ask. Fixed-time stops never move, and a conflict is
named in the setup as in D6.

**C. She changes the start or end city after ordering by hand.** The new start goes first, the new end last. Every other row keeps
its manual order. The old start becomes the first of the middle (its place, one step down); a city that was last and is no longer the
end stays where it is, at the end of the middle. The sheet says, once, under the selects: "Your own city order is kept. The starting
city goes first and the ending city last." Choosing **Any** unpins that end; rows keep their order.

**D. Reset.** She taps **Reset to suggested order**. The app's nearest-next order (from the start to the end) comes back at once. The
line below the summary says "Back to the suggested order." with **Undo** (8 s, pauses on hover and focus like the other Undo lines).
Focus goes to the "suggested order" line. **Undo** brings her order back, and focus returns to **Reset to suggested order**.
The day plan is not touched (same notice rule as B).

**E. A new city appears later** (she adds a stop, or imports a list). The new row goes where the app's order puts it, and the rest
of her order is kept: right after the row that comes before it in the app's order (at the start of the middle if none). The status adds
"{city} was added to your city order." (or, for several, "3 new cities were added to your city order. Check it in By city."). The app
saves the extended order right away, so the new row stays where it was put. With no manual order, nothing changes: the app orders
everything as before.

**F. A long leg.** She reads the note, taps **Check routes on Google Maps**, and a new tab opens with transit directions from the
centre of the one row to the centre of the next. She picks times there. Nothing comes back into the app.

### E3. Layout

```
By city (phone, 16 px side margins)
Italy, March · 12 stops in 7 cities
Cities are in your order.  [ Reset to suggested order ]     <- one line of text, then a 44 px button

[●] Milano   Start
    Stays first. Change it in Edit trip.
    Open in Google Maps ↗
 1  ...stops...

[●] Verona                      [ ↑ ] [ ↓ ]      <- two 44x44 icon buttons
    Open in Google Maps ↗
 2  ...stops...

[●] Firenze                     [ ↑ ] [ ↓ ]      <- one row = Firenze + Pisa
    ...stops...
[●] Pisa
    Moves with Firenze
 ...
(train icon) Long travel day, check train times           <- between rows, after the last block of the row
Cinque Terre to Roma · about 360 km in a straight line.
[ Check routes on Google Maps ↗ ]

[●] Roma   End
    Stays last. Change it in Edit trip.
```

- The arrows sit on the header of a row's **first** city block (its main city). Other city blocks of the same row show "Moves with
  Firenze" and no arrows, so she sees why Pisa won't go alone. Row blocks stay together in the list.
- At 320 px: dot and name take the first line and wrap; the two arrows sit at the right (44 px, 8 px apart). The Google Maps link drops
  to its own line (44 px high). At 200% zoom the arrows wrap under the name. Nothing scrolls sideways; names use `overflow-wrap: anywhere`.
- The leg note is full width, between two rows' blocks, never inside one. It is content, not glass (Sable: solid surface, text plus a
  train line icon, `aria-hidden`; not color alone).
- **Show the controls only when they do something:** at least two rows she can move (not the start, not the end). Otherwise there are
  no arrows, no "Stays first", no "Moves with" and no state line. (Three rows with a start and an end: nothing to move.)

### E4. The rules

1. **Pins.** The start row is first and the end row last, always. Their rows have no arrows, so "above the start" can't happen by
   hand. The first movable row's up arrow stays visible but is marked unavailable (`aria-disabled`, dimmed). Pressing it says why
   (strings 16: "Verona can't go above Milano. It's your starting city."). Same at the bottom for the end. With no start city, the first
   row is just the first and the message is "Verona is already first."
2. **Round trip** (start = end): only the start is pinned. The app's "last city is the closest to the start" is part of the draft and a
   manual order wins over it, so the last row can be moved. The tag stays **Start and end**. The setup note `planRoundTrip` is
   shown only without a manual order.
3. **A move is one step:** swap with the neighbour row, skipping nothing (pins never sit between movable rows).
4. **A manual order beats the app's**, including the start-to-end nearest-next work. Reset is the only way back, plus changing nothing.
5. **Plan days never reorders by itself** while a manual order is set: it plans in her order.
6. **Rows that merge or split.** A new stop can join two rows (15 km rule) or a satellite can change host. A merged row takes the
   earlier of the two places. The order is matched by any city name in the row (as the start city is), so a renamed main city does not lose its place.
7. **A city that loses its stops** drops out of the list, but its name stays in the saved order and takes its place back if a stop
   returns. The next move or Reset rewrites the saved order.
8. **No auto-clear.** If she moves things back to the app's order, it still counts as "your order" until she taps Reset.

### E5. The long-leg warning

**Rule** (Chiara; Vittorio holds the numbers in one place): between consecutive rows in the order, flag a straight-line leg over about
250 km, or over about 120 km into or out of a whole-day group (coast or mountain). No wrap-around leg from the end back to the start.

**What she sees** (text and icon, no color alone, no alert, no `role="alert"`):

> **Long travel day, check train times**
> Venezia to Cinque Terre · about 290 km in a straight line.
> [ Check routes on Google Maps ↗ ]

- The distance is rounded to the nearest 10 and says "in a straight line", because trains are longer and slower. We never claim a
  time. The words say nothing about driving and the link never uses driving.
- **Link:** `https://www.google.com/maps/dir/?api=1&travelmode=transit&origin=LAT,LNG&destination=LAT,LNG`, from row centre to row
  centre (coordinates, so "Paris, Texas" can't be mistaken for Paris). Opens in a new tab, `rel="noopener"`. Her tab in Maps starts
  at a point in the city; she can change it to a station there. Accessible name: "Check routes on Google Maps, Venezia to Cinque
  Terre (opens in a new tab)", starting with the visible words.
- **By city:** between the two rows, after the last city block of the first row.
- **In the day plan (By day):** on the **first day in the next row** when the day before is in the previous row, as a note under the day
  heading and tags (before suggestion cards). Same three lines. The app does not model a travel day (B10 #2); the note says which
  day to read it on, and a travel day is hers to plan. If the plan is out of date (the notice shows), only legs that are still long
  legs show; they correct themselves on **Plan my days**.
- Both places say the same words, so a traveler who sees one knows the other.
- She can't dismiss it: it is a fact about the route, not a suggestion. It disappears when the order no longer has the leg.

### E6. States

| State | What she sees |
|---|---|
| No stops | Nothing new. The empty text is unchanged. |
| One city, or all cities in one row | No arrows, no state line, no legs. |
| Two rows, no start or end | Arrows on both (the first can only go down, the second only up). |
| Start and end set, three rows | Nothing to move: no arrows or notes. Legs still show. |
| Many rows, no manual order | State line "...suggested order. Use the arrows to change it." No Reset. |
| Many rows, manual order | "Cities are in your order." and **Reset to suggested order**. |
| Row at the edge of the movable rows | Arrow dimmed (`aria-disabled`). Pressing says why in the status. |
| Plan exists, order changed | Status sentence once, then the By day notice (E2.B). |
| No plan yet | Setup rows follow the new order at once. Setup says "Cities are in your order." with **Change order** (goes to By city). |
| Trip has no dates | Everything in By city works; the day-plan note is simply not there. |
| Saving fails | The existing "Couldn't save" banner; the order on screen stays until reload. |
| Read-only (newer-version) trip | No arrows or Reset. Legs still show. |
| Offline | Everything works. The link needs a connection in its own tab. |
| Language switched | Strings change; city names stay as data. |

### E7. Accessibility (WCAG 2.2 AA)

- **Buttons:** `<button type="button">` with line-icon arrows (`aria-hidden`) and `aria-label` "Move Verona up, 2 of 7" / "Move Verona
  down, 2 of 7" (current position, rows not city blocks; a two-city row names both: "Move Firenze and Pisa up, 6 of 7"). The number
  is read from the data, so it is right after every render. 44x44 px, 8 px apart, 3:1 icon and focus ring in light and dark.
- **Unavailable arrows:** `aria-disabled="true"`, not `disabled`, so focus never drops. Pressing one changes nothing and says why in the status.
- **Live region:** the page's existing `role="status"` (`#pageStatus`, polite, present before the text is set). One sentence per
  action: "Moved Verona up. Now in position 1 of 7." plus the day-plan sentence when it applies. Not on the buttons.
- **Focus after a move:** the list re-draws, so the app puts focus back on the **same button of the same row** (found by the row's
  name), so repeating the key keeps moving it. It scrolls that header into view (`block: "nearest"`, no animation under reduced
  motion). It never jumps to the top.
- **Focus after Reset:** the suggested-order line (`tabindex="-1"`). After Undo: **Reset to suggested order**.
- **Order in the page:** state line, then rows. The leg note is read between its two rows, as the sighted order shows it.
- **Keyboard:** Tab reaches each arrow in list order; Enter or Space presses. No shortcuts, no focus trap.
- **Not color alone:** tags are words; the leg note has text and an icon; the dot colors only repeat the city name.
- **Everything on the map is in the list:** the order, the numbers and the legs are all text; the map adds nothing.
- **Motion:** none required; no sliding rows. Under `prefers-reduced-motion`, no scroll animation.
- **Tess:** VoiceOver (iPhone and Mac) on a move, an edge move, Reset and Undo; keyboard only; 320 px and 200% zoom; Spanish; dark mode.

### E8. What the planner must provide (compared with Vittorio's proposal)

I match the API. Changes and additions, so the UI never has to repeat a rule:

| Item | Proposal | Wren: match, or change |
|---|---|---|
| `trip.cityOrder` | array of row names, at most 60, each at most 120 characters | Match. A row's name is its main city (`group.city`). The planner matches by any city in the row, the same way as `startCity`, so a renamed main city keeps its place. A bad entry is dropped, never a stop. Include in the share link. |
| `Planner.cityOrder(trip, stops)` honours it | yes | Match, with the rules: start first, end last (round trip: only the start), the middle in her order, rows she hasn't ordered placed right after the row before them in the app's order. Return the same rows as today (`start`, `end`). Round trip with a manual order: leave `end` true on the start row; the UI treats the last row as movable. |
| `Planner.longLegs(trip)` returns `[{from, to, km, reason}]` | yes | **Change:** same arguments as its neighbours, `(trip, stops)`, since `cityOrder` takes stops. **Add** `fromAt` and `toAt` as `{lat, lng}` (the row centres) for the link. `from` and `to` are row main-city names; `km` is the straight-line number (the UI rounds); `reason` is `"far"` or `"wholeDay"` (the UI shows one message for both, so it is for tests). Thresholds (250, 120) live in `RULES` with the others. |
| `Planner.setCityOrder(trip, names)` | yes | Match, returning the patch to save, `{cityOrder}`, cleaned: matched to current rows, no repeats, pins enforced, new rows placed by the rule above, at most 60. |
| `Planner.resetCityOrder(trip)` | yes | Match, returning `{cityOrder: null}`. The app keeps the old array for **Undo**. |
| **Add** `Planner.moveCity(trip, stops, name, "up"\|"down")` | not in the proposal | Please add. It keeps the pin and edge rules in one tested place. Return `{names, position, count, blocked}`, where `blocked` is `null`, `"start"`, `"end"` or `"edge"` and names say which message the UI shows. Otherwise the same rules get written again in `app.js`. |
| `orderStale(trip, stops)` | today it checks the first and last planned day only | **Change:** also true when the order in which rows first appear in `trip.days` differs from the order `cityOrder` returns (rows without days skipped). One check, one notice, for start, end and middle. |
| Saved order after an add | not in the proposal | The app saves the extended order the moment a new row appears while `cityOrder` is set. The planner still copes with names it doesn't know. |

`organize()` in `app.js` orders By city only when a start or end is set (`route.some(...)`). It must use `Planner.cityOrder` whenever
the trip has a start, an end or a `cityOrder`, so the list, the setup and the map always agree.

### E9. Not designed here

Drag and drop; a compact order panel; "move to top / bottom"; a travel day as its own planned day; real train times; a long-leg line in
the setup rows; per-leg "I know, hide this"; moving stops between cities; a minimum day count for a long leg.

---

## Questions for decision before building Part A

1. **Sort and open:** is "most recently changed first" right, and should the app open straight into the planner
   when there is only one trip? I recommend no: the list is the home page and one tap away, so it's predictable.
2. **Old key `italy-itinerary-trips`:** what, if anything, is in it? (Vittorio)
3. **Auth callback:** does `auth.js` keep unrelated URL parameters? (Livia)
4. **Recently deleted:** a trip with stops is gone for good after the alert. Is that enough, or do you want a
   30-day "Recently deleted" (more storage and a screen)? I recommend the alert for now.
