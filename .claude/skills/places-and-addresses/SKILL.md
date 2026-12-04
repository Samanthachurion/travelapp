---
name: places-and-addresses
description: "Handle place names, cities, regions and address formats from any country correctly in the Trip Itinerary app."
---
# Places and addresses

- Many places have a local and an English name: Roma/Rome, München/Munich, Lisboa/Lisbon,
  Ciudad de México/Mexico City, 東京/Tokyo. Google returns names in the `language` the app asks
  for; OpenStreetMap often returns the local name. Group by one form so a city doesn't appear twice.
- Address order differs: street then number in most of Europe and Latin America
  (`Piazza del Colosseo, 1, 00184 Roma RM`), number then street in the US, UK and France
  (`5 Av. Anatole France, 75007 Paris`), and largest area first in Japan
  (`〒100-0005 東京都千代田区丸の内1丁目`). Show the address as the service returns it; don't rebuild it.
- Postcodes vary: 5 digits in Italy, the US and Mexico, letters and digits in the UK and Canada,
  none in some countries. Never require one.
- The city field: Google's `locality` is usually right; some places only have a `postal_town` (UK),
  a ward or district (Tokyo) or a county. The app falls back through these levels.
- Same city name in different countries (Paris, France and Paris, Texas; Córdoba in Spain and
  Argentina): show the country in suggestions so the traveler picks the right one.
- Small countries and enclaves (Vatican City, Monaco, San Marino) are separate countries but
  travelers treat them as part of the nearby city.
- Some places have no street addresses (Venice uses sestiere + number, rural areas, many places in
  Japan): search by place name.
- Accents, apostrophes and other scripts matter for display but not for matching: Sant'Andrea,
  São Paulo, Kraków.
