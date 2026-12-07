# Start and end city: traveler review (Chiara, 2026-12-07)

Scope: Vittorio's uncommitted start/end ordering in `planner.js` (`ends`, `untangle`, `travelOrder`), judged on the owner's
Italy list, 14 fixed days, with Sedico/Belluno (family) a must. Read-only for code.

## How sure am I
- I had no shell, so I did NOT run `knowledge/software-architect/examples/07-start-end.mjs`. The orchestrator's results are taken as given.
- Rail times: two web searches, mostly aggregator pages (Omio, Trip.com, Trainline). Verified = seen in a source.
  Everything marked (unverified) is from my memory or an estimate; check Trenitalia / Italo before telling the owner a time.
- Straight-line km below are my rough estimates from city coordinates, not app output.
- Trenitalia note in the knowledge folder (retrieved 2026-11-29): Roma-Firenze "just over 1.5 hours" by Frecciarossa.

## Rail facts used
| Leg | Time | Status |
|-----|------|--------|
| Belluno - Venezia Santa Lucia | about 1h55-2h, direct regional, about 25 a day | verified on aggregators (Omio, Trip.com); check Trenitalia |
| La Spezia Centrale - Roma Termini | direct 3h15-4h15 (Frecciabianca/Frecciargento faster than the once-a-day Intercity); about 17 trains a day incl. changes | verified on aggregators, schedules vary by date |
| Roma - Firenze | just over 1.5h | verified (Trenitalia note) |
| Venezia - Firenze | about 2h on Frecciarossa/Italo | unverified (search returned nothing) |
| Firenze - Pisa | about 1h | unverified |
| Pisa - La Spezia (Cinque Terre gateway) | about 1h-1h15 | unverified |
| Venezia - La Spezia | about 5.5-6h, change(s) at Bologna/Firenze/Pisa or Milano/Genova | unverified estimate |
| Verona - Belluno | no direct train that I know of; change at Padova or Venezia Mestre, about 3h+ | unverified |
| Verona - Venezia | about 1h10-1h30 | unverified |
| Belluno - Firenze | about 4h+ via Venezia/Padova | unverified estimate |

## 1. Venezia > Cinque Terre > Firenze > Roma: not realistic as drawn
Straight line says CT sits "between" Venezia and Firenze (about 290 km in, 110 km out). By rail it does not.
Cinque Terre hangs on the Tyrrhenian coast line (La Spezia - Pisa - Roma, and La Spezia - Genova - Milano). Nothing
fast joins it to Venezia, so the first leg is about 6h with changes, then CT - Firenze about 2.5h (unverified), then the fast hop.
That is about 10h of trains in 3 legs, two of them slow.

Options by real rail time (unverified totals, from the table):
- A (app): Venezia > CT > Firenze > Roma: about 6 + 2.5 + 1.5 = 10h. Two hard days.
- B: Venezia > Firenze (+Pisa) > CT > Roma: about 2 + 2.5 + 3.75 = 8.25h. The fast leg comes first and the slow
  CT - Roma leg is direct (La Spezia - Roma, verified direct trains). Pisa sits on the way (Firenze - Pisa - La Spezia),
  so the Pisa half day costs no extra move. This is the one I recommend.
- C: Venezia > Firenze > CT as a day trip from Firenze > Firenze > Roma: about 5h of train in one day plus a 2.5h
  hop each way. No: Cinque Terre is a whole-day place, and a day trip from Firenze eats it. If CT is sleepable, B beats C.

Recommended order of days (sample for 14 days, to adjust): Milano 1, Verona 1, Belluno 2 nights, Venezia 2 (+Padova half day if wanted),
Firenze 2-3 with a Pisa morning on the way out, Cinque Terre 1-2 nights (base Monterosso or La Spezia), Roma 3.
Practical: book the La Spezia - Roma direct train early (few direct trains, the Intercity is about one a day); Frecce seats are limited.

## 2. Verona > Sedico+Belluno > Venezia, or Verona > Venezia > Sedico+Belluno day trip
Either way Belluno is a dead-end branch about 2h from Venezia. The branch costs about 4h of train however it is placed.
- The app order (Verona > Belluno > Venezia): the straight line is shorter, and it ends the branch at Venezia, from where
  the fast train to Firenze leaves. The cost is Verona - Belluno, about 3h+ with a change (unverified).
- Verona > Venezia > Belluno > (back through Venezia/Padova) > Firenze: Verona - Venezia is easy, but you pass through
  Venezia twice and Belluno - Firenze is about 4h+.
- Day trip from Venezia: 2h each way means about 4h on trains and about 4h in Belluno. Too little for a family visit. Do not plan it as a day trip.
Both orders cost about the same in train hours, so choose by the family, not by the km. My advice:
1. Give the family visit **2 nights in Belluno** (stay in Belluno town; Sedico is a small place, lodging there unverified). The visit is the point
   of that part of the trip, and a fixed 14 days cannot absorb a missed connection.
2. Keep the app's order (Verona > Belluno > Venezia): the heavy leg is Verona - Belluno, so do it as a morning move with nothing
   else planned that day. Venezia is then the exit to the fast train south.
3. Ask the owner which days the family is free (weekend? a family event?) and pin Belluno to those dates before arranging the rest.
   Her dates are fixed, so Belluno's dates are the anchor and the other cities flex around them.

## 3. Round trip from Milano
Milano > CT > Firenze > Roma > Venezia > Sedico > Verona (> Milano). It is a sound loop and there is no better loop on this list:
about 3 + 2.5 + 1.5 + 3.75 + 2 + 3 + 1.3 = about 17h of train (unverified), the mirror loop is about the same. Two comments:
- The worst stretch comes at the end: Roma - Venezia - Belluno - Verona - Milano is about 10h in the last 3-4 days, with a day of
  fatigue and a flight home. Warn the owner; suggest she leaves Milano as an open jaw (fly home from Roma) if the airline allows, which saves about 3h.
- It puts Roma - Venezia (about 3h45 direct, unverified) as one long leg. Fine on Frecciarossa/Italo; book ahead.
- Venezia > Sedico > Verona makes Belluno a "pass through" again. Same advice as above: 2 nights.

## 4. The two v1 choices
- **A satellite start city (Pisa) starts with its base city's days: agree.** The common real case is flying into Pisa (airport) and
  seeing the Tower in the first hours, then moving to Firenze on the same day. Check one thing in code (unverified, can't run it):
  when the start city is a satellite, the Pisa stops should come *first* in the days of the Firenze group, and for an end city, last.
  If not, it is a small follow-up, not a blocker.
- **Cinque Terre keeps its own days: agree, strongly.** It is a whole-day place that needs a Cinque Terre Card (Trekking about 10-15 EUR/day,
  Train card from about 29 EUR; check the park site) and weather flexibility. Never fold it into Firenze: it is 2.5h each way.
  Cinque Terre is also not a satellite of Pisa (about 70-85 km), so keep the 75 km limit as it is.

## Minimal rule changes (for Vittorio)
I looked for a cheap rule that makes the order follow rail reality, and honestly there is none that is worth shipping.
I tried, on paper:
- a flat penalty on legs touching a whole-day group (coast/mountain): A and B both have two such legs, so the penalty does not
  change which wins (A stays shorter by about 25 km straight-line);
- a speed model (fast between big cities, slow to small places): A still wins, because CT - Roma has a direct train and a model
  can't know that.
The reason is that straight-line km can't see which lines exist. So I recommend **not** adding a clever penalty and doing these instead:
1. **City order is a suggestion the traveler can change** (drag, or "move up/down" on the By-city list), and a manual order wins over
   the algorithm. This is the real fix. Wren to design.
2. **A "long leg" flag** on any leg over about 250 km straight, or over about 120 km into/out of a whole-day group: show "long train day,
   check times" and a link to a general train search (Trenitalia/Italo/Rome2rio), never driving directions. The flag would catch Venezia > CT here (about 290 km).
3. **A "branch" hint** (optional, later): a group whose only near neighbour is one other group, such as Sedico+Belluno, gets a note "far from the main line: allow 2 nights".
   Data-driven (distance to nearest group over about 70 km), not country-specific.
4. **Later, optional:** real travel times between city pairs from a routing service with transit. N cities means N(N-1)/2 pairs, which is small.
   `maps-places-integration` to check whether this fits the browser-key setup, the Free plan and `docs/decisions.md`.

## What to tell the owner (short version)
- The app's order is a first draft from distances. Rail reality is different in two places.
- Cinque Terre: do it after Firenze/Pisa and go from there straight to Roma (a direct train exists), not before Firenze.
- Belluno: give your family 2 nights, not a day trip; we plan the rest around those dates.
- Roma - Cinque Terre and Belluno - anywhere are the days with long trains. Book those tickets first.
- Times above are estimates to check, not promises.
