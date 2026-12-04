---
name: trip-planning
description: "Plan realistic trips anywhere in the world (days per city, order of cities, day trips, stops per day) and turn traveler needs into features for the Trip Itinerary app."
---
# Trip planning

## Rules of thumb (any country)
- Days per city: a major capital 3-4 days, a mid-size city 2-3, a small town or single big sight 1.
  Add a travel day, or half of one, for every long move between cities.
- A good city day: 4-6 sights plus meals and rest. A big museum takes half a day.
- Order cities along one line or loop to avoid backtracking, and fly into one city and out of another
  ("open jaw") when it saves a return trip.
- Group sights by area per day, so each day is walkable or one short ride.
- Plan around closing days, holidays and bookings (see `sights-hours-and-bookings`).
- Weather and season: hot afternoons, rainy seasons, short winter days. Local holidays can close
  most shops and sights (for example Ferragosto in Italy, Golden Week in Japan, Semana Santa in
  Latin America and Spain).
- Jet lag: keep the first day light after a long flight.

## Worked example: Italy
- Rome 3-4 days, Florence 2-3, Venice 2, Verona 1, Cinque Terre 1-2. Pisa is a half day from Florence.
- Order along the train line: Rome → Florence (± Pisa, Cinque Terre) → Verona → Venice.
- More in `knowledge/travel-planner/` (the user's own Italy list).

## Turning this into the app
- Ideas that fit travelers: split a city into days, flag "book ahead" sights, show time between
  cities, warn about too many stops in one day, mark closed days.
- Judge every feature by: does it help someone abroad with a phone, a weak signal and 10 minutes?
- Test ideas on at least two different trips (for example Italy and Japan), so nothing assumes one
  country, language or address format.
