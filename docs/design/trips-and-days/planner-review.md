# Review of planner.js (Phase 1) from the traveler's side

By Chiara (travel-planner), 2026-12-05. Read-only review of the uncommitted `planner.js` against
`traveler-rules.md` and the owner's Italy list. Numbers here are starting defaults, not facts; they apply worldwide.

**What I could and could not check.** This session had no shell, so I could not run
`node knowledge/software-architect/examples/04-planner.mjs` or print the day split myself. The split
"Rome 4 / 9 / 7 / 8 / 3" is Vittorio's number. Everything else below I worked out by hand from the regexes in
`VISIT`, the coordinates in 04-planner.mjs and the arithmetic in `planDays`. Where I estimated, I say so. Tess
should rerun 04 after the changes. No hours, prices or train times were checked online; the two train times are
from memory and marked "check".

## Short answers to Vittorio's questions

| Question | Answer |
|---|---|
| Is a 9-stop day acceptable? | Only as a ceiling, and only if most of the nine are free 30-minute stops (church, piazza, fountain) inside one walkable area with no timed ticket and no big site. It is not acceptable on the day the Colosseum slot is pinned. My own rule says a normal day is 4-6 stops (`traveler-rules.md` section 2). Cap a full day at 8 stops and a half day at 5, and flag anything above 6 as a dense day. |
| Balance days more evenly? | Keep balancing by time, not by count. 4 / 9 / 7 / 8 / 3 is roughly even in minutes because stops differ in length. The real faults are the visit times (below) and the missing count cap. |
| Does a one-stop town get a whole day? | Depends on the town. Cinque Terre: yes, a full day. Pisa and Padova: no, each is a half day that shares a day with Florence and Venice. Sedico: a whole day is plausible (far away), but not as a separate day from Belluno, which is also in the list. |
| Visit-time guesses? | Too short where it matters (Colosseum complex, St Peter's Basilica, Duomo of Florence), double-counted for meals, and too long for some small stops. See changes 1 and 4. The "unknown = 1 h" default is right and safe. |
| Day budgets 7.5 h and 3.5 h? | Keep 7.5 h (450) and 3.5 h (210) for the first and last day of the trip. Optionally 4 h (240) for the first day in a new city when the train is under 2 h. Not urgent. |
| Walk estimate? | Reasonable. 1 km straight line gives 16 min (x1.3 at 4.8 km/h, about 3.7 km/h real). That is a little slow, which is the safe side in crowded centers. Keep it. Two fixes: far legs and `farMin` (changes 3 and 7). |

## Changes for Vittorio, in priority order

### 1. Fix the visit-time table (cheap, biggest effect on realism)
Today the big sights fall through to 60 min or 30 min, so the plan has room for far too much. Add these rows
**before** the existing ones, because the first row that matches wins (a name like "St Peter's Basilica" would
otherwise hit the 30-minute `basilica` word):

| Minutes | Pattern (case-insensitive) | Why |
|---|---|---|
| 120 | `colosse(um\|o)` | Colosseum is 60 today; "Colosseum" does not contain "museum". |
| 60 | `roman forum\|foro romano\|palatin` | Forum and Palatine are 60 each today by default. Colosseum 120 + Forum 60 + Palatine 60 = 4 h, the rule for the three (one ticket, one area). |
| 90 | `peter\W?s basilica\|basilica di san pietro\|san pietro in vaticano` | Free entry, but a security queue of 30-60 min is normal. It is 30 today. Saint Peter's Square stays 30 (it has no "basilica"). |
| 60 | `santa maria del fiore` | Florence cathedral is 30 today. 60 covers the church; the Bell Tower (90, already in the table) covers the climb. |
| 120 | `tower of pisa\|torre di pisa\|leaning tower` | Currently 90 from "tower". With the walk from the station and the square it is a half day. |
| 360 | `cinque terre\|teotihuac\|nikko\|machu picchu` | Whole-day trips from `traveler-rules.md` section 3, step 7. Today Cinque Terre is a 60 minute "light day". |
| 30 | `restaurant\|ristorante\|trattoria\|osteria\|pizzeria\|mcdonald\|starbucks` | Take these out of the 90 row. The 1 h lunch is already removed from the 7.5 h budget, so a 90 minute meal counts the lunch twice. Also fixes "Risoelatte Duomo" (a restaurant), which matches `duomo` and is 30 by accident: put this row above the church row. |

Spanish and Japanese gaps (for the Mexico City and Tokyo tests): `catedral|templo|capilla|mirador|fuente`
are missing from the 30 minute row, because "cathedral" does not match "catedral". Japanese names (Senso-ji,
Meiji Jingu, Shibuya Sky) land on the 60 minute default, which is safe. Place types from Google will do this
better than names (see Handoffs to `maps-places-integration`).

Hand estimate for Rome after changes 1: visit time goes from about 24.5 h to about 25 h. It barely moves,
because the meal and the removed duplicate (change 8) offset the big sights. The effect is on the Colosseum
day: it now holds 4 h of Ancient Rome instead of 3 h, and about 4 fewer other stops.

### 2. Cap the stop count per day, and add a per-stop overhead
- `RULES.stopOverheadMin: 10`, added to each stop's load in `planDays` (`load[i]`) next to visit and walk time.
  Why: every stop costs entry, security, photos and finding the door. Ten minutes on a 30 minute church is a
  third more; on a 4 h museum it is nothing. That stops a day of nine small stops looking cheap.
- `RULES.maxStops: 8` for a full day, `RULES.maxStopsHalf: 5` for a half day. After the proportional cut, while a
  day is over its cap and a **neighbouring** day (the one before or after, same city) is under its cap, move the
  boundary stop across (the last stop of the earlier day or the first of the later day). Moving only boundary
  stops keeps each day a contiguous piece of the route. If every day in the city is at its cap, leave it and
  report it (change 5).
- Effect on Rome 4 / 9 / 7 / 8 / 3: the 9 becomes 8 and the half day with 4 takes one more. I have not run it.
- Also, `suggestDays` uses 5 stops a day while the cut allows 9. Keep `perDay: 5` for suggesting; the cap above
  closes the gap.

### 3. Small towns near a bigger city share its days; far legs cost transit, not walking
- **Satellite rule (in words).** A city group with at most 2 stops and a total load of at most 210 minutes
  (`halfDayMin`), whose nearest other group is within `RULES.satelliteKm: 75` (straight line, about 1 h by
  regional train), joins that group's days. Its stops are counted and cut with the host city. Padova is about
  35 km from Venice (check the train time, about 30-50 minutes) and Pisa about 70 km from Florence (a regional
  train, see example 02). Both qualify. Cinque Terre (about 120 km from Florence), Sedico (about 95 km from
  Venice) and Milan (about 140 km from Verona) do not.
- Why: in the owner's 14 days Padova and Pisa each take a day plus the half-day arrival penalty. Merged, they
  free about two days, which Rome and Florence need more. For a traveler, "Padova by train from Venice on one
  afternoon" is the normal way to do it.
- **Far legs.** In `planDays`, a leg longer than `farMin` minutes on foot should cost
  `RULES.transitMin: 40` instead of `walkMinutes`. Without this, a satellite stop 35 km away would count as
  about 570 minutes of walking and wreck the day. It also fixes Rome legs like Gianicolo to Santa Maria
  Maggiore (about 40 minutes on foot; 40 by bus or metro with the wait is about the same, but it caps the
  worst case).
- **Same area, one day.** Group cities whose centers are within 15 km into one group for counting days
  (Sedico and Belluno; Cinque Terre geocodes to Riomaggiore, Vernazza or Monterosso depending on the search, and
  today each spelling would take its own day). This is my section 3 step 7 rule ("stops in the same far area
  share one day trip").

### 4. Day trips and travel days: do not halve a day that is already a whole day
`budget()` gives a half day to the first day in every new city. For a one-stop day trip (Cinque Terre, 360 min)
that would be 210, and the stop does not fit. Rule in words: if a city group is a full-day stop (load over
`dayMin`'s 60%) its single day gets `dayMin`. Also allow a separate
`RULES.travelDayMin: 240` for the first day in a new city when the trip's first and last days stay at 210. A
train leaving at 10:30 and arriving at 13:00 leaves about 4 h of daylight sightseeing, not 3.5. Low priority.

### 5. Say how full each day is (the UI cannot warn without it)
The plan returns `assign`, `unplanned` and so on, but not the load. Add `plan.load` = `{ "YYYY-MM-DD": minutes }`
and `plan.over` = a list of `{ city, needDays }` where the city's total load exceeds the total of its days'
budgets (needDays = ceil(total load / 450)). Keeping "nothing dropped" is fine and safer than silently
removing places. But `traveler-rules.md` section 3 step 8 wants the message "Rome needs about 6 days, you gave
it 5", and Wren cannot show that from today's output. My hand estimate for the owner's Rome after changes 1 to
3: about 2,000 minutes of load against 1,770 minutes of budget for 5 days, so "about 6 days".

### 6. Cut the route at a long gap, not at an arbitrary stop
The cut puts the day boundary where the cumulative load crosses the proportional share. A nearest-next route
can leave the boundary in the middle of a tight cluster while a 15 minute gap sits one stop away. Rule in words:
for each boundary, look at the 2 stops either side of the proportional point and cut at the largest
`walkMinutes` between consecutive stops; on a tie, the one nearest the proportional point. Then apply the cap in
change 2. This is the cheap version of my "cluster by 15 min walk" step (section 3 step 2), which the code
does not do. The Vatican test (St Peter's, the square and Passetto share a day) must still pass.

### 7. Two constants
- `farMin: 20` (it is 25). My rule says "above 20 min show: take a taxi or metro". At 25 the gap between
  Colosseum and Trevi (about 1.4 km, 23 min) is never flagged.
- Keep `walkKmh 4.8`, `detour 1.3`, `dayMin 450`, `halfDayMin 210`, `perDay 5`, the 60 minute default, and the
  rule that a stop with no hours is never blocked.

### 8. Duplicates (not planner code, but it distorts the plan)
"Vicolo del Puttarello, 25" is the same place as "Vicus Caprarius - The Water City" (example 01), and
"Portoni Borsari Verona" the same as "Porta Borsari". Today each counts as a stop, so Rome has one stop too many
and Verona one. A saved list needs a "same place" check on import (the same Google place id, or two stops
under 50 m apart with similar names): ask before merging.

## What the owner would find wrong in the plan as it is

1. **Rome is short and squeezed.** 32 places in 5 days, with the first and last of those days halved. The plan
   shows them all as done and calm; nothing says "too much".
2. **The Colosseum day is not Ancient Rome.** The Colosseum is counted at one hour, so the day beside it takes
   many other stops. The Forum and Palatine are separate one hour stops and may land on a different day from the
   Colosseum slot, although they are one ticket and one walk. (I could not check where they land; the pinned
   stop only removes capacity from its day, it does not attract neighbours.)
3. **Padova, Pisa and Sedico each eat a whole day,** and each also costs a half-day arrival, while Florence (10
   places) and Rome (32) are squeezed. The owner would call this backwards: Pisa is a morning from Florence.
4. **Cinque Terre is a 1 h "light day".** It is a full day with a trail or train card
   (`knowledge/travel-planner/docs/cinque-terre-card.md`).
5. **St Peter's Basilica is 30 minutes, Florence cathedral is 30 minutes,** and the lunch place is 30 minutes
   (it matches `duomo`). People notice that when the schedule says lunch is shorter than a stop at a fountain.
6. **The 59 places do not fit in 14 days, and the app does not say so.** My rough need is 17-19 days for this
   list (Rome 6, Florence 3, Venice 2, Verona 1-2, Cinque Terre 1, Pisa and Padova half days, Milan, Belluno area
   1, plus the moves). That is for the owner to decide: add days, or drop places.
7. **Evening and sunset places use daytime budget.** Piazzale Michelangelo, Gianicolo, Naviglio Grande,
   Tiber Island and Trevi at night are best at the end of the day. `dayStops` orders by nearest-next only, so
   the Uffizi (open from 8:15) and the sunset viewpoint can swap places. Rule 3.10 is not in the code yet.
   Phase 2, not now.

## Checks I could not do (for Tess)
- Rerun 04-planner.mjs after changes 1 to 3; the assertion "half days carry less than full days" must still hold.
- Add a Mexico City run (Anthropology Museum, Frida Kahlo, Teotihuacan; no Mondays) and a Tokyo run
  (Ghibli on Tuesday, Nikko as a satellite or day trip, ward names instead of cities) so the table does not
  only fit Italy. Names in Spanish and Japanese are not in the table yet.

## Done
Reviewed `planner.js` against `traveler-rules.md` and the owner's Italy list. Answers and eight ordered changes are above.
