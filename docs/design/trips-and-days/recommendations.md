# Recommendations: Sedico and Belluno, and "suggest, don't just warn"

By Chiara (travel-planner), 2026-12-06. Numbers are starting defaults and apply worldwide. Web facts are dated
2026-12-06 and come from timetable aggregators and tourism pages, not from official timetables: marked **(unverified)**
where it matters. Vittorio's coordinates and the 95 km are made up, so I did not use them as facts.

## Part 1. Sedico and Belluno

### What the list actually has
`knowledge/travel-planner/examples/04-owners-italy-list.txt`, lines 153-164:

| Entry | What the list holds |
|---|---|
| Sedico | Name, "Province of Belluno", "Italy". No rating, no category, no street address, no note. It is a town (comune), not a sight. |
| Belluno | Name only. Nothing else. |

Neither has a note. The only note in the whole list is on Santa Maria in Trastevere (a letter to Saint Anthony),
which has nothing to do with them. So the list does not say why the owner saved Sedico. Everything below is
therefore my reading, and the owner's reason matters (see Questions).

### Is Sedico the same trip as Belluno? Yes, for planning
- Sedico is a town in the province of Belluno, about 12 km from Belluno city by road (Rome2Rio, 10.6 km road, 12 km
  direct) **(unverified)**. Both are in the same valley on the same rail line (Venezia-Padova-Calalzo line, station
  Sedico-Bribano).
- Train Sedico-Bribano to Belluno: about 13 minutes, roughly hourly **(unverified)**. Dolomiti Bus from Sedico
  Centro, about every 3 hours **(unverified)**. Both are far inside the "same area" rule (15 km, planner-review
  change 3), so they must be **one group, one day**, never two days.
- A traveler who saved "Sedico" and "Belluno" almost certainly means one outing: "the Belluno area".

### How to get there from Venice
- Train from Venezia Santa Lucia to Belluno: roughly 2 hours each way, 1h53 to 2h27 depending on the train and
  whether there is a change, 2h16 with a transfer on one listing **(unverified, aggregators disagree)**. Many trains
  a day (about 30 listed). Check Trenitalia for the real time and the last train back.
- Belluno city is about 78 km by rail from Venice **(unverified)**. Sedico is about 12 km closer to Venice on the
  same line, so a little shorter. Both are well inside "far away" for a day in Italy.
- Car: not needed, and Venice has no cars (park at Piazzale Roma or Tronchetto at a cost). A car only pays if the
  owner wants the Dolomites proper (Cortina, Tre Cime, Misurina), which need a car, a coach or a train to Calalzo
  plus a bus. That is a different trip and nothing in the list asks for it.
- The Dolomiti Bellunesi National Park (Lago del Mis, Val Falcina, Valle Imperina, Certosa di Vedana) sits just
  north of Belluno and Sedico; the town is the gateway. Sights there are walks and nature, not a city list
  **(unverified, from tourism pages)**.

### Recommendation: a day trip from Venice, as one "Belluno area" day
1. **Do a day trip, not an overnight.** Leave Venice about 8:00, be there about 10:00, walk Belluno old town and, if
   Sedico matters to you, stop there on the way (13 minutes by train). Leave about 16:30-17:30 and be in Venice
   for dinner. That is about 4 hours on trains for about 5-6 hours on the ground. It is a modest day, not a great one.
2. **Why not overnight:** with no sights listed besides two town names, a night there costs 1 to 1.5 days
   (arrive afternoon, leave next morning, and the next city starts as a half day) for almost no extra things to do.
   Overnight only makes sense if the owner wants to walk in the park or go on to the Dolomites. If so, say so and
   we plan it as a separate mountain stop.
3. **Why not join another day:** nothing else in the list is within an hour of Belluno. Padova is the other
   direction. Verona to Belluno has no good direct link. A 4-hour round trip cannot share a day with Venice
   sights. So it is its own day.
4. **What it costs in days:** 1 day (what Vittorio's plan already spends on day 5). Overnight: 1.5 to 2 days.
5. **My honest take:** this is the cheapest day in the plan to give up. The owner needs about 17-19 days for these
   59 places (planner-review) and has 14. Firenze needs 3 days and has 2. If the owner has no reason for Sedico, the
   Belluno day is the one to give to Firenze (the recommendation rules below offer exactly that, in one tap). If
   the owner does have a reason (family, a friend, a hike), keep it as the day trip above.
6. **Planner fix:** Sedico and Belluno must be one group. Today they would be two city groups if the geocoder
   names differ; Vittorio's 15 km grouping handles it. Label the day "Day trip: Belluno area, about 2 h each way".

## Part 2. Recommendation rules (suggest an action, never act alone)

### Rules that apply to all seven
1. **The traveler always chooses.** A recommendation is a card with one line saying what is wrong and 1 to 3
   buttons. Nothing changes until a button is tapped. Never auto-apply, never apply on a re-plan.
2. **One tap, undoable.** Each button does the whole job in one tap, then shows a status line with **Undo**
   (reuse `tripUndo`, 8 seconds, and also under the day menu as "Undo last change"). Before each action, save a
   snapshot of `days`, `unplanned` and fixed times; Undo restores it exactly.
3. **Order the buttons by what it keeps.** First the option that keeps the most of: (a) booked or fixed stops,
   (b) stops the traveler marked must-see, (c) the trip dates, (d) all stops. The first button is the primary
   (filled) one; the others are plain. Show at most 3, plus "Not now".
4. **Never move or change** a fixed (booked) stop, or a bundle that shares a ticket or area (Colosseum + Forum +
   Palatine stay together). If an option would need to, do not offer it.
5. **Never drop silently.** Moving to Unplanned says which stops and how many. Nothing is deleted.
6. **"Not now"** hides the card for that problem until the plan changes (remember the dismissal per trip).
7. **No jargon, no exclamation marks, no "Warning".** Say what to do (same tone as `traveler-rules.md` section 4).
8. **Order of must-see/low priority** (used by options that "move the least important"): lowest priority first =
   duplicates, chain food (McDonald's), shops, then the stop farthest from the day's cluster, then shortest visit.
   Never a stop marked must-see (needs a `must` flag, see Handoffs) or fixed. Until `must` exists, treat the
   top rated 20% of the city by review count as protected.
9. All texts below are strings with `{city}`, `{n}`, `{stop}`, `{day}`, `{date}`, `{min}`. Spanish uses the "tu"
   form, as in `strings-phase1.md`. Use existing words "Unplanned / Sin planificar".

### Rule A. A city needs more days than given (`plan.over`)
- **Triggers:** `plan.over` contains `{city, needDays}` with `needDays` > days given. Show on the city's first day.
- **Message:** EN "{city} needs about {needed} days. You gave it {given}." / ES "{city} necesita unos {needed} días. Le diste {given}." (the existing `planOver`).
- **Options, in this order (hide any that does not apply):**

| # | When offered | EN button | ES button | What the tap does |
|---|---|---|---|---|
| 1 | Another city (or a far day trip group) has a spare day: its days exceed its need by 1, or it is a lone day-trip group of 2 stops or fewer; the day touches the city's block; the day has no fixed stop. Pick the donor with the most slack, then the one whose stops are least important. | Use {donor}'s day | Usar el día de {donor} | The donor day is given to {city} and only {city}'s days are re-split. If the donor was a day trip, its stops go to Unplanned (the status line names them). Other days untouched. |
| 2 | Trip has no fixed dates, or the traveler says dates are flexible | Add a day to {city} | Añadir un día a {city} | Trip grows by one day placed after {city}'s last day; later days shift by 1; only {city} is re-split. |
| 2b | Trip has dates | Add a day (end date moves) | Añadir un día (cambia la fecha final) | Same, and the end date moves by one. Shown after option 3 when dates are set, because it changes bookings. |
| 3 | Always | Move {n} to Unplanned | Mover {n} a Sin planificar | Moves the {n} lowest priority stops (rule 8) that bring the city under budget. The card line lists them. Fixed and must-see stay. |

- **Default (primary) button:** 1 if offered, else 2 (no dates), else 3 (dates set).
- **Owner's example:** Firenze needs 3, has 2. The Belluno area day is a lone day-trip group, so button 1 reads
  "Use Belluno's day" (the status line says "Sedico and Belluno are now Unplanned"). Button 2 "Add a day to Firenze".
  Button 3 "Move 5 to Unplanned".

### Rule B. A day is too full
- **Triggers:** day load over the day's budget (450 min full, 210 half, or the traveler's day length) or stop count
  over the cap (8 full, 5 half; planner-review change 2). Show on that day.
- **Message:** EN "This day is packed: about {hours} h and {n} stops." / ES "Este día está muy lleno: unas {hours} h y {n} paradas."
- **Options:**

| # | When offered | EN button | ES button | What the tap does |
|---|---|---|---|---|
| 1 | The neighbouring day in the same city (before, else after) has room for the boundary stop (under budget and cap after it) | Move {stop} to {day} | Mover {stop} a {day} | Moves the last (or first) stop of the day to the neighbour. Keeps the route contiguous. One stop per tap; the card reappears if the day is still over. |
| 2 | Always | Move {stop} to Unplanned | Mover {stop} a Sin planificar | Moves the lowest priority unfixed stop (rule 8) not part of a bundle. |
| 3 | The whole city is over (Rule A applies) | Add a day | Añadir un día | As Rule A, option 2. |

- **Primary:** 1 if offered, else 3 when the city is over and no dates, else 2.
- **Colosseum day (about 9.5 h):** Colosseum + Forum + Palatine (4 h) is one bundle and stays. Button 1 moves a
  non-Ancient-Rome stop to the next day.
### Rule C. A small town far from everything gets a whole day (Sedico)
- **Triggers:** a group of 2 stops or fewer and total load of 210 min or less (half day) whose nearest other group
  is farther than `satelliteKm` (75 km) or where transit is over 45 min each way, and that holds a day on its own.
- **Message:** EN "{town} is about {h} h from {host} each way. It takes a whole day." / ES "{town} está a unas {h} h de {host} por trayecto. Ocupa un día entero."
- **Options:**

| # | When offered | EN button | ES button | What the tap does |
|---|---|---|---|---|
| 1 | Always (the default; it is the cheapest that keeps the stops) | Day trip from {host} | Excursión desde {host} | Marks the day as a day trip with {host} as base: label "Day trip: {town}, about {h} h each way", placed right after {host}'s last day, no other stops that day, start time hint "Leave by 8:30". Hotel stays in {host}. |
| 2 | Always | Stay a night in {town} | Dormir una noche en {town} | Marks one night away: the day before is a half day, this is a full day, the day after starts as a half day (travel). Shows "Hotel changes tonight". Costs about 1 extra day. |
| 3 | The host city has a half day with room for both legs (load + 2 x transit under budget) | Add to {host}'s day | Añadir al día de {host} | Moves the stops into that host day (satellite rule). Not offered for Sedico (4 h round trip). |
| 4 | Always | Move to Unplanned | Mover a Sin planificar | Moves the stops out and frees the day. If another city is over (Rule A), say "Frees a day for {city}". |

- **Primary:** 1. If any city is over (Rule A), put 4 second, so the next tap solves it.
- **Cost line:** buttons 1 and 2 must show the cost in days in the card line ("0 extra days" / "about 1 extra day").

### Rule D. A stop is closed on its day and on all the city's days
- **Triggers:** the stop has hours from Google, is not fixed, and every day the city has is a closing day or a
  holiday. Needs trip dates (without dates, no trigger; hint "Add dates to check closing days").
- **Message:** EN "{stop} is closed every day you are in {city}." / ES "{stop} está cerrado todos los días que estás en {city}."
- **Options:**

| # | When offered | EN button | ES button | What the tap does |
|---|---|---|---|---|
| 1 | Adding one day to the city (after or before its block) creates an open day, and trip dates allow | Add {date}, it's open | Añadir {date}, está abierto | Adds that day to {city} and puts {stop} there. |
| 2 | Always | Move to Unplanned | Mover a Sin planificar | Moves it out so it does not sit on a closed day. |
| 3 | Always | Keep it, I'll check | Dejarlo, lo reviso | Keeps it on the day with a grey "Closed" tag and an "Check hours" link; hides this card. |

- **Primary:** 1 if offered, else 2. Never move another city's day to fix this.

### Rule E. A fixed-time stop on a closed day or outside opening hours
- **Triggers:** the stop is fixed (booked day and time) and the day is a closing day, or the time is before opening,
  after last entry, or inside a midday closure.
- **Why it matters:** this is a booking. The app never moves it. The likeliest cause is wrong hours or a wrong
  date, so the first thing to offer is to check.
- **Message:** EN "{stop} is booked for {day} {time}, but the hours say it is closed." / ES "{stop} está reservado para {day} a las {time}, pero el horario dice que está cerrado."
- **Options:**

| # | When offered | EN button | ES button | What the tap does |
|---|---|---|---|---|
| 1 | Always | Check the hours | Revisar el horario | Opens the official site, or Google Maps if none, in a new tab. Changes nothing. |
| 2 | The problem is only the time and a valid time exists the same day | Change time to {time} | Cambiar la hora a {time} | Sets the fixed time to the nearest valid time (opening time, or last entry minus visit time minus 30). |
| 3 | The day is a closing day and an open day exists in the city | Unpin and move to {day} | Quitar la hora y mover a {day} | Clears the fixed time and moves the stop to the nearest open day. Status line: "Cancel or change your ticket." |

- **Primary:** 2 if offered (small change), else 1. Option 3 is never primary.

### Rule F. Two stops far apart in one day (walk over 20 min)
- **Triggers:** consecutive stops in a day with a walk over `farMin` (20 min). Show on that leg (existing `walkFar`).
- **Message:** EN "Far apart: about {min} min walk." / ES "Lejos: aprox. {min} min a pie."
- **Options:**

| # | When offered | EN button | ES button | What the tap does |
|---|---|---|---|---|
| 1 | Reordering the day's unfixed stops saves at least 10 minutes of walking | Reorder to save {min} min | Reordenar y ahorrar {min} min | Re-sorts only this day, nearest-next, fixed stops stay in place. |
| 2 | A day in the same city has a stop within 15 min walk of the far one, and room | Move {stop} to {day} | Mover {stop} a {day} | Moves the outlier next to its neighbours. |
| 3 | Always | Take transit for this leg | Ir en transporte público | Marks the leg as transit: counts `transitMin` (40) instead of the walk, and keeps a "Directions" link to Maps. Warning goes away. |

- **Primary:** 1 if offered, else 2, else 3. In cities with a metro or taxis, option 3 is always acceptable.

### Rule G. Likely duplicates
- **Triggers:** two stops in the same trip with the same Google place id, or under 50 m apart and either the
  names share a main word after dropping filler (porta/portoni/vicolo/via/piazza/the/di/del) or one name looks like
  an address (starts with Via/Vicolo/Viale/Calle or ends in a number) and the other's address holds that street.
  Matches: "Vicolo del Puttarello, 25" and "Vicus Caprarius - The Water City"; "Portoni Borsari Verona" and
  "Porta Borsari". Does not match: Saint Peter's Basilica and Saint Peter's Square (about 200 m), Porta Borsari and
  Porta Leoni (different gate, far apart).
- **When:** at import and when adding, and a "Possible duplicates" count in the trip menu. Not mid-plan popups.
- **Message:** EN "{a} and {b} look like the same place." / ES "{a} y {b} parecen el mismo lugar."
- **Options:**

| # | EN button | ES button | What the tap does |
|---|---|---|---|
| 1 | Merge into {name} | Unir en {name} | Keeps the stop with a Google place id and more reviews (the name people know; an address-style name loses). Copies notes, fixed time and visit time from the other if empty. The other leaves the trip. Days re-fill that day only. |
| 2 | Keep both | Mantener los dos | Remembers the pair so it is never asked again. |

- **Primary:** 1. Fixed stop wins as the one kept. If both are fixed, show only "Keep both".

### Summary table of texts
| Situation | Primary button (EN / ES) |
|---|---|
| City over | Use {donor}'s day / Usar el día de {donor} |
| Day full | Move {stop} to {day} / Mover {stop} a {day} |
| Far town | Day trip from {host} / Excursión desde {host} |
| Closed all days | Add {date}, it's open / Añadir {date}, está abierto |
| Fixed time problem | Change time to {time} / Cambiar la hora a {time} |
| Far apart | Reorder to save {min} min / Reordenar y ahorrar {min} min |
| Duplicate | Merge into {name} / Unir en {name} |
| Shared | Not now / Ahora no; Undo / Deshacer (existing `tripUndo`) |

## Checks
Not run: no shell. I read the list, `planner-review.md`, `traveler-rules.md` and `strings-phase1.md`, and searched the
web for Belluno rail and bus facts (Trip.com, Omio, Rome2Rio, italia.it pages). I did not open Trenitalia's official
timetable. Sedico-Belluno data is one aggregator; treat every time as a start value.

## Done
Part 1 and Part 2 answered. Seven rules written with triggers, options, texts and tap effects.

## Files
`/home/user/travelapp/docs/design/trips-and-days/recommendations.md`

## Handoffs
- `software-architect` (Vittorio): `plan.suggestions` list of `{kind, ids, options[{id, labelKey, params, apply}]}`;
  one snapshot for Undo; per-stop `must` flag; day type `dayTrip` with `host`; `overnight` flag; leg `mode:
  'transit'`; remembered dismissals and "keep both" pairs; group Sedico and Belluno as one area group (15 km);
  duplicate detector (rule G thresholds).
- `ux-designer-apple-hig` (Wren): the card (message plus at most 3 buttons plus "Not now"), where it shows
  (city header, day header, leg), the Undo status, the day-trip and overnight labels; add the strings above to
  `strings-phase1.md` style with plural forms.
- `maps-places-integration` (Marco): place id and address for duplicate checks; "Check the hours" link.
- `qa-engineer` (Tess): run the owner's list (Firenze over, Sedico day, Colosseum day, the two duplicates), a
  Mexico City run (all days Monday closed) and a Tokyo run; every button must be undoable.

## Questions
1. Why did you save Sedico? A family visit, a friend, a hike, or just a pin on the way to the Dolomites? If it is
   only a pin, I recommend moving the Belluno area to Unplanned and giving its day to Firenze.
2. Are your trip dates fixed (flights booked), or can the trip grow? That decides whether "Add a day" is offered first.
