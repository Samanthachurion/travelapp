# Default trip costs the app can ship (Chiara, 2026-12-07)

Decided: there is no free API for hotel, train or ticket prices. So the app ships a small table of rough defaults, shows them as estimates, and lets the traveler type the real price. No server, no key.

## How sure am I
- Every number here is a rough planning default, not a quote. Only the Italy row was cross checked (see `docs/design/budget/italy-estimate.md`, itself mostly from travel sites). The other tiers are my experience and one round of web searches. Nothing was checked on official sites unless the row says so.
- Review the whole table once a year (each January), and sight prices every six months. Prices of famous sights rise in steps (Venezia museums and the Louvre for non EU visitors both rose in January 2026).
- Basis for all amounts: US dollars, one currency for the whole table, so the app needs no exchange rate to compare countries. Euro area countries are not stored in EUR. At 1 EUR = 1.12 USD (ECB reference, 3 Nov 2026, as quoted by a search result; not rechecked today), divide by 1.12 to show euros. The app should keep a fixed display rate it can edit, not call a rate service.

## 1. Price level tiers (USD)
Hotel is per room per night for a double (a single traveler pays about 75 percent). Food and local transport are per person per day. Local transport is buses, metro, taxis within a city, not between cities and not airports.

| Tier | Level | Hotel B / M / C | Food B / M / C | Local transport B / M / C |
|---|---|---|---|---|
| 1 | Very low | 15 / 40 / 100 | 10 / 20 / 45 | 3 / 6 / 15 |
| 2 | Low | 30 / 65 / 150 | 18 / 35 / 70 | 4 / 8 / 20 |
| 3 | Medium (also the world average fallback) | 60 / 110 / 230 | 30 / 55 / 110 | 5 / 10 / 25 |
| 4 | High | 120 / 190 / 340 | 40 / 75 / 145 | 6 / 12 / 30 |
| 5 | Very high | 150 / 270 / 500 | 55 / 100 / 200 | 8 / 15 / 35 |

B = Budget, M = Mid range, C = Comfort. Italy's own estimate used lower local transport (about 3 / 5 / 11 USD a day) because the cities are walkable; store that as a country override, not in the tier.
Check: Italy in the Italy estimate works out to about 120 / 190 / 340 USD for hotels (110 / 170 / 300 EUR), 40 / 73 / 146 for food. Both match tier 4.

## 2. Countries by tier (ISO codes, about the 48 most visited)
| Tier | Countries |
|---|---|
| 1 | IN India, VN Vietnam, EG Egypt, KH Cambodia |
| 2 | TH Thailand, MX Mexico, TR Turkiye, MA Morocco, MY Malaysia, ID Indonesia, PH Philippines, PE Peru, CO Colombia, BR Brazil, AR Argentina, ZA South Africa, PL Poland, HU Hungary, CN China |
| 3 | ES Spain, PT Portugal, GR Greece, HR Croatia, CZ Czechia, JP Japan, KR South Korea, TW Taiwan, HK Hong Kong, SA Saudi Arabia |
| 4 | FR France, IT Italy, DE Germany, AT Austria, NL Netherlands, BE Belgium, GB United Kingdom, IE Ireland, CA Canada, US United States, AU Australia, AE United Arab Emirates, SE Sweden, NZ New Zealand |
| 5 | CH Switzerland, NO Norway, DK Denmark, IS Iceland, SG Singapore |
| other | Any country not listed: use tier 3 and label it "world average" |

Rough spots: Greece, Croatia and Spain jump in July and August (use one tier up). Large capitals (London, Paris, Tokyo, New York, Zurich) are above the country row. Cuba, Iran, North Korea and some others have unusual or unavailable pricing; fall back to tier 3 and say it is unknown. Tier placements are my judgement and the first thing to review.

## 3. Intercity trains and buses: a per km rule
The app knows straight line km between city groups. Rule:
- Rail km = straight line km times 1.25 (rail is longer than straight).
- Mid price = rail km times the tier rate below. Budget = 0.8 times that (advance, 2nd class, bus). Comfort = 1.5 times (flexible or 1st class).
- Bus = 0.6 times the train price. Minimum 2 USD.
- Over about 700 km straight line, do not estimate: show "probably a flight, not included".

| Tier | USD per rail km (mid) |
|---|---|
| 1 | 0.02 |
| 2 | 0.04 |
| 3 | 0.09 |
| 4 | 0.13 |
| 5 | 0.18 |

Check against Italy (advance fares): Verona to Belluno about 120 km straight gives about 19.5 USD (17 EUR); Firenze to Pisa gives 11 USD (10 EUR); Venezia to Firenze gives 33 USD (30 EUR). All near my Italy estimates. Weak spots: Switzerland and the UK sell very expensive walk up fares; Japan Shinkansen is dearer per km (about 0.20 USD); India and Vietnam overnight sleepers differ. Treat the rule as plus or minus 40 percent and say so.

## 4. Sight tickets by type (adult, USD, by tier)
| Type | Tier 1 | 2 | 3 | 4 | 5 | Notes |
|---|---|---|---|---|---|---|
| Museum or gallery | 4 | 8 | 13 | 18 | 25 | Uffizi 25 EUR, Pantheon 7 EUR average out here |
| Monument, castle, ruins, tower | 6 | 12 | 15 | 20 | 28 | Colosseum 18 EUR |
| Church or cathedral | 0 | 0 | 0 | 0 | 0 | Free by default; a tower, treasury or museum inside is a "monument" |
| Park, square, viewpoint, street | 0 | 0 | 0 | 0 | 0 | Free by default |

The place type comes from the Places result the app already has; unknown type means no price (do not guess). Foreigners often pay more than locals (Louvre from 14 Jan 2026 for non EU visitors, Taj Mahal, Angkor), so defaults are the visitor price.

## 5. Well known paid sights (adult, local currency, visitor price)
Retrieved 2026-12-07 by web search unless marked memory. "3rd" means a travel site, not the official site. Check before quoting.

| Sight | Price | Status |
|---|---|---|
| Colosseum, Forum, Palatine, Rome | 18 EUR | 3rd |
| Vatican Museums, Rome | 25 EUR online (20 plus 5 fee) | 3rd |
| Pantheon, Rome | 7 EUR | official ministry page (our knowledge note) |
| Uffizi, Florence | 25 EUR | official fares page |
| Doge's Palace, Venice | 35 EUR (official page shows older 30 and 25) | 3rd, conflict |
| Last Supper, Milan | 15 EUR | 3rd |
| Leaning Tower of Pisa, climb | 20 EUR | 3rd |
| Louvre, Paris | 32 EUR non EU visitors (22 EU) | news, from 14 Jan 2026 |
| Acropolis, Athens | 30 EUR | news, Jan 2026 |
| Tower of London | 37 GBP | official (a 38 GBP list also seen) |
| Angkor Wat, Cambodia | 37 USD one day, 62 USD three days | one 2026 report |
| Taj Mahal, India | about 1,100 INR for foreigners | one 2026 report |
| Eiffel Tower summit, Sagrada Familia, Alhambra, Machu Picchu, Statue of Liberty | not verified | search found no 2026 price; leave out of the shipped table until checked |

Sources: https://www.uffizi.it/en/pages/tickets-fares , https://www.euronews.com/2025/11/28/louvre-to-hike-ticket-prices-for-non-eu-visitors-by-45-next-year , https://www.hrp.org.uk/tower-of-london/visit/tickets-and-prices/ , https://www.finestresullarte.info/en/museums/venice-museum-tickets-rise-doge-s-palace-becomes-a-35-euro-bloodletting , `knowledge/travel-planner/docs/pantheon.md`.
The shipped table should have only the rows with a source, and each row carries the date it was checked and a link to the official page.

## 6. Tourist tax per person per night (USD, rough)
Only where common; the default for any other country is 0 with a note "local tax may apply, paid at the hotel".

| Country | Default | Note |
|---|---|---|
| IT Italy | 5 | By city and stars; Milano about 9.50 EUR, Roma 6 to 10 EUR, Firenze 5 to 8 EUR (sources differ). Caps of 5 to 10 nights |
| FR France | 3 | By stars and city (memory) |
| ES Spain | 2 | Mostly Catalonia and the Balearics (memory) |
| PT Portugal | 4 | Lisbon about 4 EUR, capped nights (memory) |
| GR Greece | 4 | Per room, by stars and season (memory) |
| AT Austria, DE Germany | 3 | City taxes; some German cities are a percent of the room price (memory) |
| NL Netherlands | 8 | Amsterdam is a percent of the price, high (memory) |
| HR Croatia, CZ Czechia, HU Hungary | 2 | memory |
| CH Switzerland | 3 | memory |
| JP Japan | 2 | Some cities, rising (memory) |

All "memory" rows need checking before shipping. Italy rows were from 2026 web sources.

## 7. How the app should show these
- Every default amount carries the word "estimate" and a small marker. Wording: "Estimate. Edit to your real price."
- One tap on the amount opens an editor. Once edited, the marker changes to "Your price" and the number is never overwritten by a later update to the defaults.
- Show the tier source in one line: "Based on typical prices in Italy (high), mid range." So she knows why.
- Totals say "about", round to 10 USD, and show the range (minus 20 percent to plus 20 percent) in the detail view.
- Never imply a booking, availability or a price from a live source.
- Unknown country: "World average, not specific to this country."
- Currency: show USD as stored, and optionally the traveler's own display currency using a rate she enters once.
- Flights and insurance are never included; say so in the budget screen.

## 8. Neutral links to check the real price
Plain URLs, no key, no tracking. The app opens them in a new tab.

| Category | Link |
|---|---|
| Hotel (any city) | `https://www.google.com/travel/hotels/{city}` or `https://www.booking.com/searchresults.html?ss={city}` (both search pages, check they open) |
| Trains, any country | `https://www.rome2rio.com/map/{from}/{to}` and the guide https://www.seat61.com |
| Italy | https://www.trenitalia.com and https://www.italotreno.com |
| France | https://www.sncf-connect.com |
| Spain | https://www.renfe.com |
| Germany | https://www.bahn.de |
| Austria | https://www.oebb.at |
| Switzerland | https://www.sbb.ch |
| UK | https://www.nationalrail.co.uk |
| Netherlands | https://www.ns.nl |
| Portugal | https://www.cp.pt |
| Poland | https://www.intercity.pl |
| Czechia | https://www.cd.cz |
| Japan | https://www.japan.travel/en/plan/transportation/ (JNTO, general) |
| South Korea | https://www.letskorail.com |
| India | https://www.irctc.co.in |
| Others | the Rome2rio link above |
| Sight tickets | the sight's own website from the Places result; never a reseller |

I have not opened these links. Marco or Tess should check each before they ship, and the per country rail list should grow only when a link is confirmed.

## Handoffs
- `software-architect` (Vittorio): define the data shape. Suggested: `tiers[1..5]` with `hotel`, `food`, `transport` each `{budget, mid, comfort}` in USD, `railPerKm`; `countries[ISO]` with `tier`, optional per-field overrides (Italy transport), `tax`, `rail` URL; `sights[]` with `id`, `price`, `currency`, `checked` date, `url`, `bookAhead`; plus `tableVersion` and `reviewedOn`. Decide where a traveler's edited price lives (per trip, per day or per stop) and how it survives a table update, how it fits the saved trip size limit, and whether the country comes from the Places result or the city group.
- `ux-designer-apple-hig` (Wren): design the estimate marker and "edit to your real price" flow, the budget summary (by category, 1 or 2 travelers, Budget / Mid / Comfort switch), the "about" and range wording, the link out buttons, and the empty state when the country is unknown. Keep it usable with a weak signal.
- `maps-places-integration` (Marco): confirm the place type to price type mapping (museum, monument, church, park) from Places and whether the country code can be read from the address components the app already stores; check the hotel and rail links open.

## Questions
- Does she want currency shown in EUR, USD or her own? I assumed USD storage.
- Is Last Supper, Vatican Museums and Accademia wanted? They are not on her saved list by name.
