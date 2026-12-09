# Ideas for what to see: the traveler's side

By Chiara (travel-planner), 2026-12-09. Design only, no app code. For the owner's Italy trip (3 to 16 March 2027:
Milano, Roma, Firenze, Venezia area, Pisa, family near Belluno, back to Milano) and written to work in any country.

The owner wants the app to suggest places so she "doesn't miss anything". Her four choices are fixed:

1. Ideas come from two places: important places **near her saved stops**, and **top places anywhere in each city** on the trip. No towns between cities.
2. Free Wikipedia and Wikidata data only, ranked by how much people read about places.
3. She picks interests from a list, once per trip.
4. A few ideas appear under each city in the By city view, each with an Add button.

Dates for the trip, worked out from the calendar: 3 March 2027 is a Wednesday; Mondays are 8 and 15 March (Uffizi
closed, `knowledge/travel-planner/docs/uffizi.md`); Sundays are 7 and 14 March (Vatican Museums closed; the last
Sunday of the month is 28 March, after the trip, `knowledge/travel-planner/docs/vatican-museums.md`).

## 0. How it fits together (so the numbers below make sense)

- **One pool per city, not per interest.** The app builds the list of candidate places for a city from every kind of
  place in section 1, whatever interests she picked. Interests only **re-rank** that list on the phone. So changing an
  interest never makes a new request, and a famous sight outside her interests is still found. This is what "doesn't
  miss anything" needs.
- **City = the app's city group** (`Planner.sameCityGroups`: Roma and Rome are one; Vatican City counts as Roma).
  Ideas are made only for cities that already have a saved stop. Nothing is suggested for Verona or Cinque Terre if she
  has not saved them, and nothing for towns on the way ("no towns between cities").
- **What leaves the phone:** the city's centre (rounded to 3 decimals, about 110 m, as for photos, `docs/design/layout/photos.md`),
  a radius, and class numbers. Her saved stops, notes and trip name are never sent. The "near a saved stop" test is done
  on the phone.
- **Requests (to be live-checked, see Handoffs):**
  1. One Wikidata Query Service (SPARQL) request per city: places within the radius of the centre, with their
     "instance of" classes, number of Wikipedia languages (sitelinks), UNESCO status, labels and aliases in English,
     Spanish and Italian, coordinates, and the article titles.
  2. Page views: the MediaWiki API `prop=pageviews` (last 60 days of daily views, up to 50 titles per request) on the
     English Wikipedia and on the country's language Wikipedia (Italian for Italy), for the 80 candidates with the most
     sitelinks. Fallback if it is unavailable: the per-article REST pageviews endpoint, or rank by sitelinks alone.
  3. Reuse the article lookup that `photos.js` already does for saved stops, and also read the Wikidata item number
     (`prop=pageprops&ppprop=wikibase_item`) so each saved stop can be matched exactly (section 4).
- **About 5 requests per city, about 30 for the owner's trip, once.** Candidate pool cached 14 days, page views 7 days.
  Offline: show what is cached, otherwise show nothing and say nothing is saved for offline (no spinner forever).
- **Wikidata data is CC0; Wikipedia page views are public.** Show "Ideas from Wikipedia and Wikidata" once under the list.

## 1. Interest list

Eleven interests, English and Spanish. She can pick none (no lift, the plain ranking in section 2), any number, and
change them later. Saved on the trip, not on the account.

A place matches an interest when its Wikidata "instance of" (P31) is one of the classes, **or a subclass** (follow
"subclass of", P279, up the tree). A place can match several interests and counts once.

All 40 Q-ids used below (34 in the table, 6 for filtering and UNESCO), plus Q860861 which I left out on purpose, were checked on **2026-12-09** against the Wikidata item page (label and description). **How:** my
session could not open `www.wikidata.org` (blocked host), so I checked each id through a web search that returned that
item's own page title and description. That confirms the label for every id. It does not show how many items use a class;
that count belongs in the live check.

| Key | English | Spanish | Matches (Wikidata class) |
|---|---|---|---|
| `history` | History and ancient sites | Historia y sitios antiguos | Q839954 archaeological site; Q109607 ruins; Q1081138 historic site; Q4989906 monument |
| `art` | Museums and art | Museos y arte | Q33506 museum; Q207694 art museum |
| `churches` | Churches and cathedrals | Iglesias y catedrales | Q16970 church building; Q2977 cathedral; Q163687 basilica; Q124936 major basilica; Q120560 minor basilica; Q44613 monastery |
| `castles` | Castles, palaces and fortresses | Castillos, palacios y fortalezas | Q23413 castle; Q16560 palace; Q57821 fortification |
| `squares` | Squares, fountains and bridges | Plazas, fuentes y puentes | Q174782 square; Q483453 fountain; Q12280 bridge |
| `parks` | Parks and gardens | Parques y jardines | Q22698 park; Q1107656 garden |
| `nature` | Nature and views | Naturaleza y miradores | Q8502 mountain; Q23442 island; Q23397 lake; Q34038 waterfall |
| `stage` | Theatre, opera and music | Teatro, ópera y música | Q24354 theatre building; Q153562 opera house; Q1060829 concert hall |
| `towers` | Towers and skyscrapers | Torres y rascacielos | Q12518 tower; Q11303 skyscraper |
| `quarters` | Neighbourhoods and markets | Barrios y mercados | Q123705 neighborhood; Q330284 marketplace |
| `kids` | Fun with kids | Planes con niños | Q43501 zoo; Q2281788 public aquarium; Q194195 amusement park |

Things to know, so nobody is surprised:

- **Q860861 "sculpture" is deliberately not in `art`.** Fountains (Q483453) are a subclass of sculpture, so the subclass
  walk would make every fountain an art match. Michelangelo's David is covered by the museum that holds it.
- **Q108325 "chapel" is a subclass of church building**, so chapels match `churches`; the tiny-chapel rule in section 4
  keeps them out unless they are famous.
- **Q43501 zoo is a subclass of park**, so a zoo also matches `parks`. Harmless; it counts once.
- **Views and panoramas are poorly typed in Wikidata.** Piazzale Michelangelo is a square, not a "viewpoint". City views
  therefore arrive through `squares` and `parks`; `nature` matters on the Belluno and lagoon legs (mountains, islands such as Murano and Burano).
- **There is no food interest.** Restaurants and shops are not what "people read about", the ranking would be noise,
  and the list already has places for those. Skipped on purpose.
- **Class lists never filter the pool.** Every class above is searched for every city. The interests only lift (section 2).
- **Used only to filter out (section 4):** Q79007 street, Q34442 road, Q55488 railway station, Q928830 metro station,
  Q19860854 destroyed building or structure. **UNESCO status:** Q9259 World Heritage Site, read through heritage
  designation (P1435), on the place itself or on the item it is part of (P361). **Properties checked:** P576
  dissolved/abolished/demolished, P1435 heritage designation, P5817 state of use, P757 World Heritage Site ID. P31, P279, P361, P276 and P625 are standard and
  I did not look each up.

## 2. Ranking "important"

### The formula

For each candidate (inputs from section 0):

- `V` = average daily page views over the last 60 days on the English Wikipedia plus the country-language Wikipedia (Italian for Italy). Missing article = 0.
- `S` = number of Wikipedia language editions with an article (sitelinks).
- `U` = 1 if the place or the item it is part of is a UNESCO World Heritage Site, else 0.

```
v    = min(1, log10(1 + V) / 3.5)        10,000 a day is not needed: 3,000 a day already gives 1.0
s    = min(1, log10(S) / 2.3)            200 languages = 1.0; 30 = 0.64; 12 = 0.47
fame = 0.45 * v + 0.40 * s + 0.15 * U    from 0 to 1
```

`fame` does not depend on her interests or on where she saved stops. It is the "important" number.

**Two tiers, then score:**

```
must-see = fame >= 0.70                          always ranked above everything that is not must-see
score    = fame + 0.10 * interest + 0.05 * near  interest = 1 if she picked a matching interest; near = 1 if within 500 m of a saved stop
rank     = must-see first, then by score, high to low
```

### Why this keeps a famous sight above an obscure one

- Must-see is decided on `fame` **before** any lift, and the lift is at most 0.15. So no interest match and no
  "near my stop" can move a place into must-see, and every must-see place ranks above every place that is not.
- Among places that are not must-see, a match lifts by 0.10 (0.15 with near). So a moderately famous place (fame
  0.54) that matches her interests (0.64) passes an unmatched place of fame 0.60, but never a famous one.
- Obscure places cannot appear at all: the floors in section 3 are applied to `fame` before lifting.
- Inside the must-see group her interests still order things: an art lover sees the Borghese Gallery before a famous
  fountain. They only reorder; nothing famous is hidden.

### Worked check (numbers are illustrative, not measured: nobody ran the real data yet)

| Place type | V | S | U | v | s | fame | After lifts (match + near) | Result |
|---|---|---|---|---|---|---|---|---|
| Colosseum-sized sight | 4,000 | 150 | 1 | 1.00 | 0.95 | 0.98 | up to 1.13 | must-see |
| Moderately known palace | 150 | 30 | 0 | 0.62 | 0.64 | 0.54 | 0.64 (match), 0.69 (match and near) | not must-see; above unmatched 0.60 places |
| Small parish church | 20 | 14 | 0 | 0.38 | 0.50 | 0.37 | 0.47 | below both floors, never shown |

**Starting values, to calibrate once:** 0.70 (must-see), 0.50 and 0.40 (floors), 3.5 and 2.3 (scales). Tess or Marco
should print `fame` for the sanity lists (section 5) from real data and nudge the thresholds so the must-see group has
roughly 8 to 15 places in Roma and Firenze. **The structure must not change:** tier first, lift smaller than 0.15, floors before lift.

**If page views fail:** use `fame = 0.85 * s + 0.15 * U` and say "ranked by how many languages cover it" in the small print.

**Languages beyond English, Spanish, Italian:** page views on one more Wikipedia need its host in the Content Security
Policy (`connect-src`, `photos.md`). For Mexico use English plus Spanish. For Japan use English only until `ja.wikipedia.org` is added. Sitelinks carry the weight, so the ranking still works.

## 3. Counts and distances

| Setting | Value | Why |
|---|---|---|
| Ideas shown first, per city | **3** | A phone screen under a city header; she adds with one tap and sees the plan, not a list |
| "Show more" | 3 more per tap | Keeps the By city view short |
| Most per city | `min(8, 2 + 2 * days in that city)`, never fewer than 4 | Roma with 4 days: 8. Pisa half day (1 day): 4. More ideas than days can use is noise |
| Most in the whole trip | **40** | About 6 cities times the cap; stops runaway lists |
| Never pad | If fewer pass the floors, show fewer (Belluno area may show 1 or 2) | A weak idea is worse than none |
| Mix of the first 3 | If both kinds exist, at least 1 "near a stop" and 1 "top in the city" | Her two sources should both be visible |
| Near a saved stop | **500 m straight line** | About 6 minutes on foot; real walking is 20 to 40% longer, about 8 minutes. 1 km would make all of Roma's centre "near" |
| City radius | `clamp(farthest saved stop from the centre + 1.5 km, 4 km, 8 km)` | Roma's list spans about 3 km from its centre, so about 4.5 km. Pisa and Belluno get the 4 km minimum |
| City centre | The median latitude and longitude of the city's saved stops; with fewer than 3 stops use the city centre from the geocoder and a 5 km radius | Milano has one saved stop (Naviglio Grande), which is a poor centre |
| Floor for the whole-city list | `fame >= 0.50` and at least 12 sitelinks | "Important" means people across languages read it |
| Floor for "near a stop" | `fame >= 0.40` and at least 12 sitelinks | A moderately known place next to what she saved is worth a mention |

Notes: if a city has stops in two towns (Sedico and Belluno are about 10 km apart and are two city groups), each group gets its own
pool, its own centre and radius. Day trips are not suggested (Teotihuacan from Mexico City, Cinque Terre from Firenze
are outside the radius). That follows her "no towns between cities" choice, and I think it is right: the day-trip decision belongs to the plan.

## 4. The idea card

### What it shows

```
[photo, free Wikimedia image or an icon]   Palazzo Vecchio                  [ Add ]
                                           Palace  ·  About 2 h
                                           UNESCO World Heritage · About 50 m from Piazza della Signoria
                                           Book ahead: ...                  [ Not for me ]
```

| Part | Rule |
|---|---|
| Name | The Wikidata label in the app's language, else the country language, else English. Escape it with `esc()` |
| Type | The first matching interest's name (for example "Churches and cathedrals"), else the class label |
| **Why it was suggested** | One line, first match wins, then the interest as a second small phrase: 1. "UNESCO World Heritage site" 2. "About {N} m from {saved stop}" (N rounded to 50 m; the nearest saved stop) 3. "One of the best-known places in {city}" (must-see) 4. "Matches your interest: {interest}". Spanish: "Patrimonio de la Humanidad", "A unos {N} m de {stop}", "De los lugares más conocidos de {city}", "Encaja con tu interés: {interest}" |
| Visit time | Use `Planner.visitMinutes({ name })` so the card and the plan always agree. If it returns the unknown value (60), use the class default from `traveler-rules.md` section 2: church, square, fountain, bridge 30 min; museum, palace, castle, garden 2 h; tower or market 90 min. Starting default of mine for zoo, aquarium and amusement park: 3 h. Round to 30 min, say "About 2 h" |
| **Book ahead** | Only from a small shipped table, **keyed by Wikidata id** so names and languages do not matter. Show "Book ahead" and a link to the official site where it is listed. **No table entry means show nothing**, never "no booking needed". Wikidata has no booking data |
| After Add | The stop goes through the normal flow, so opening hours and closing days are checked the usual way. The card does not store hours |
| Buttons | **Add**, **Not for me** (hides that id for this trip; a "Show hidden ideas" link brings them back), and a small "Wikipedia" link to the article |

**The book-ahead table (dated; recheck every six months, as for the budget table).** Facts come from the knowledge folder
or, where marked, from a search of the official site on 2026-12-09:

| Place | What to say | Source |
|---|---|---|
| Colosseum | Timed slot compulsory; sales open 30 days before; arrive 15 min early | `knowledge/travel-planner/docs/colosseum-forum-palatine.md` |
| Vatican Museums | Book skip-the-line tickets; closed Sundays except the last of the month | `knowledge/travel-planner/docs/vatican-museums.md` |
| Uffizi | Book online at tickets.uffizi.it; closed Mondays | `knowledge/travel-planner/docs/uffizi.md` |
| Tower of Pisa | Timed tickets; climbing has a minimum age | `knowledge/travel-planner/examples/02-florence-and-pisa.md` |
| Galleria Borghese (Roma) | Reservation compulsory, even when entry is free; slots of about 2 hours. Sales window reported as 10 days ahead, **I did not confirm that on the official page** | galleriaborghese.cultura.gov.it (search result, 2026-12-09) |
| Brunelleschi's Dome (Firenze) | Timed entry; 463 steps, no lift; the booking cannot be changed | tickets.duomo.firenze.it (search result, 2026-12-09, not opened) |
| Galleria dell'Accademia (Firenze) | Book a timed entry. **Closing day not in our notes, check the official site** | `knowledge/travel-planner/examples/02-florence-and-pisa.md` |

Not verified, so left out: The Last Supper in Milano (it sells out far ahead, but I have no source to quote). Add it
when someone checks the official site.

### What to filter out

Apply in this order, before ranking.

1. **Already saved, including under another name.** The idea is dropped when any of these holds for any saved stop in the trip:
   - **Same Wikidata id.** Saved stops get their id from the article lookup (section 0), or from an earlier Add (the stop keeps it). This is the main rule. "Duomo di Milano" and "Milan Cathedral" are one item.
   - **Same name in any language.** Compare the saved name with the candidate's labels **and aliases** in English, Spanish and Italian, ignoring case, accents, punctuation and small words (di, del, della, de, the, of, la, il). Italian label "Duomo di Milano" and English label "Milan Cathedral" are on one item, so a saved "Duomo di Milano" matches. "Santa Maria Maggiore" and "Papal Basilica of Saint Mary Major" match the same way.
   - **Inside, or containing.** Within 150 m, and one is part of (P361, P527) or located in (P276) the other. Sistine Chapel is dropped when the Vatican Museums are saved or shown; **Galleria dell'Accademia is dropped when "David" is saved**, because the David stop is held in it; a Duomo's dome is dropped when the cathedral is saved. Among candidates, show the larger one (the museum, not its room).
   - **Same spot, address-style names.** A saved stop named only by an address (her "Vicolo del Puttarello, 25") with no article: any candidate within 40 m is treated as that stop. This is what catches the Vicus Caprarius pair.
   - **Two candidates for one place** (within 60 m, a shared word, same class family): keep the one with more fame.
2. **Closed for good.** Drop when the item has a date in "dissolved, abolished or demolished" (P576) in the past; or is an instance of Q19860854 destroyed building or structure; or its "state of use" (P5817) is a value other than "in use" (Marco to list the values from the property's constraint page and check each id before using it). A second guard after Add: if Google Places says the place is permanently closed, show it once and offer Remove.
3. **Tiny chapels.** A place whose only matching class is chapel (Q108325) needs `fame >= 0.60`. Chapels inside bigger sights are already merged into them. Any place with fewer than 12 sitelinks is gone by the floor anyway.
4. **Streets and stations.** Drop anything that is an instance (or subclass) of Q79007 street, Q34442 road, Q55488 railway station or Q928830 metro station. This is why "Via Appia", "Via del Corso", "Roma Termini" and "Firenze Santa Maria Novella" (the station) never appear.
5. **Not a place to visit.** No coordinates, no label in English, Spanish or Italian, or her own saved place to stay.
6. **Hidden by her** with Not for me.

Check that no positive class is itself under an excluded one (a square or bridge under "thoroughfare" is fine; under
street is not). The live run in section 5 will show it if so.

## 5. Sanity lists (for QA)

These are what I would expect with the interests **history and art**, for the owner's saved list
(`knowledge/travel-planner/examples/04-owners-italy-list.txt`). **Order is approximate; the real order depends on
live page views.** Pass mark: at least 7 of the 10 appear in the app's top 12 for the city, and none of the "must not appear" items do.

### Roma

Already saved, so they must **not** appear: Colosseum, Roman Forum, Palatine Hill, Pantheon, Trevi Fountain, Spanish
Steps, St Peter's Basilica and Square, Piazza Navona, Piazza del Popolo, Campo de' Fiori, Santa Maria Maggiore, Il Gesù,
Sant'Ignazio, Santa Maria sopra Minerva, Sant'Andrea della Valle, Santa Maria in Trastevere, Victor Emmanuel II monument,
Mouth of Truth, Orange Garden, Tiber Island, Vicus Caprarius, Passetto di Borgo, Gianicolo, Ponte Sisto, Knights of Malta Keyhole.

| # | Idea | Why it belongs |
|---|---|---|
| 1 | Vatican Museums (with the Sistine Chapel merged in) | Must-see, art. Vatican City is part of Roma by the 2026-12-07 decision. Book ahead; closed Sundays except the last of the month |
| 2 | Castel Sant'Angelo | Must-see, history. About 300 m from her saved Passetto di Borgo, so "near" too |
| 3 | Galleria Borghese | Must-see, art. Reservation compulsory |
| 4 | Capitoline Museums | Art and history. Next to her saved Victor Emmanuel II monument |
| 5 | Baths of Caracalla | History. Not near a stop: a "top in the city" idea |
| 6 | Archbasilica of St John Lateran | Church and history; one of the four major basilicas |
| 7 | Trajan's Markets / Imperial Forums | History. Near Piazza Venezia |
| 8 | Circus Maximus | History |
| 9 | Ara Pacis Museum | History and art |
| 10 | Domus Aurea, or Basilica of San Clemente | History; the exact one depends on the data |

Also fine anywhere in the first 15: Galleria Doria Pamphilj, Palazzo Barberini (national art gallery), Capuchin Crypt,
Mausoleum of Augustus, Villa Borghese (a park, so it only shows if it is famous enough on its own). The Catacombs of San Callisto lie on the Appian Way, probably outside the radius: **not expected**.

**Must not appear:** Roma Termini (station), Via dei Fori Imperiali or any street, the Sistine Chapel as its own card,
"Historic Centre of Rome" (a heritage listing, not a place), tiny chapels, Giolitti, Venchi, McDonald's (not in the pool).

### Firenze

Already saved: Uffizi, Ponte Vecchio, Piazza della Signoria, Cathedral of Santa Maria del Fiore, Giotto's Bell Tower,
David, Piazzale Michelangelo, the Michelangelo statue.

| # | Idea | Why it belongs |
|---|---|---|
| 1 | Palazzo Pitti | Must-see, art and history |
| 2 | Palazzo Vecchio | History. On her saved Piazza della Signoria (a square, so it is a different place) |
| 3 | Basilica of Santa Croce | Church, history, art |
| 4 | Florence Baptistery | Church, art. Next to the saved cathedral |
| 5 | Santa Maria Novella (the church) | Church, art |
| 6 | Basilica of San Lorenzo and the Medici Chapels | Church, art, history |
| 7 | Bargello Museum | Art |
| 8 | San Miniato al Monte | Church and history. About 400 m from her saved Piazzale Michelangelo |
| 9 | Orsanmichele | Church and art |
| 10 | Museo dell'Opera del Duomo, or Palazzo Medici Riccardi | Art and history |

Also fine: Boboli Gardens (a garden, appears on its own fame), Loggia dei Lanzi, Santo Spirito, Museo Galileo, San Marco Museum.

**Must not appear:** **Galleria dell'Accademia** (her "David" is in it, the containing rule), Brunelleschi's Dome as its own
card (part of the saved cathedral), Firenze Santa Maria Novella (the station).

### Other checks for QA

- **Milano:** "Duomo di Milano" saved by hand must hide the "Milan Cathedral" idea, in both app languages. Without
  it, expect the Duomo, Sforza Castle (Castello Sforzesco), Teatro alla Scala and Santa Maria delle Grazie in the first 6.
- **Pisa:** her saved Tower hides the Tower; the Cathedral, Baptistery and Camposanto (all within about 200 m) show as near ideas.
- **Belluno area:** a thin list (1 or 2) is correct. Do not pad it.
- **Spanish:** every line of the card and the interest list in Spanish; names fall back to the country language.
- **Another country** (Mexico City or Tokyo, for example): the interest list, the card and the formula work; the page views come from English only for Japan until a Wikipedia host is added.
- **No interests picked:** the ranking is plain `fame`; nothing breaks.
- **Offline or blocked request:** the list shows what is cached or nothing; the app still works.

## Things I could not confirm

- All Wikidata ids were confirmed through search results, not by opening the Wikidata API (the host was blocked from my session).
- The exact SPARQL, the CORS behaviour and the endpoint were not run. The query manual says the service is moving to a
  new backend with new endpoint URLs during 2026 and 2027, so the endpoint address must be a setting, checked before building.
- `prop=pageviews` is documented as the PageViewInfo extension with `pvipdays` 1 to 60; I did not see a live answer.
- Every threshold in section 2 is a starting value. No real page-view numbers were used.

## Sources (read 2026-12-09)

- Wikidata item pages for each Q-id above, for example https://www.wikidata.org/wiki/Q33506 and https://www.wikidata.org/wiki/Q9259; properties https://www.wikidata.org/wiki/Property:P1435, https://www.wikidata.org/wiki/Property:P576, https://www.wikidata.org/wiki/Property:P5817
- Wikidata Query Service manual: https://www.mediawiki.org/wiki/Wikidata_Query_Service/User_Manual
- MediaWiki PageViewInfo: https://www.mediawiki.org/wiki/Extension:PageViewInfo
- Galleria Borghese: https://galleriaborghese.cultura.gov.it/en/visita/
- Brunelleschi's Dome: https://tickets.duomo.firenze.it/en/support/faq and https://duomo.firenze.it/en/720/brune
- Team knowledge: `knowledge/travel-planner/docs/` (Colosseum, Vatican Museums, Uffizi, Pantheon) and `docs/design/layout/photos.md`, `docs/design/trips-and-days/traveler-rules.md`, `planner.js` (`visitMinutes`)

## Handoffs

- `ux-designer-apple-hig` (Wren): design the once-per-trip interest picker (11 items, English and Spanish from section 1, can skip), the idea card and the three-then-"Show more" list under each city in By city, with empty, loading and offline states, Add and Not for me, the hidden-ideas link and the one-line credit. Use the reason-line wording in section 4.
- `maps-places-integration` (Marco): prototype the SPARQL (class walk may time out at 60 s: shrink the radius or fetch classes in a second step), live-check the endpoint, CORS and `prop=pageviews`; extend the photo lookup to also return the Wikidata id of each saved stop; resolve **Add** to a real place by name and coordinates; list and check the P5817 values; print `fame` for the section 5 places so the thresholds can be calibrated.
- `software-architect` (Vittorio): `trip.interests`, `trip.hiddenIdeas` (Wikidata ids) and a Wikidata id on a stop; a pure, Node-testable ranking and filtering module like `Planner`, using `Planner.sameCityGroups` and `Planner.visitMinutes`; tests from section 5.
- `security` (Bruno): review requests to Wikidata and Wikipedia from the page (CSP `connect-src` additions, `esc()` on every label and alias, SPARQL built only from numbers and the class list, coordinates rounded to 3 decimals). Dario (`netlify-engineer`) applies any `_headers` change after that.
- `qa-engineer` (Tess): run section 5 and "Other checks" in English and Spanish, including offline and no-interest cases, once Wren's flow and Marco's data exist.
- `meta-agent` (Ada): copy the verified Q-id table and the dated book-ahead table into `knowledge/travel-planner/docs/` with their source links, so they are read before answers.
- `orchestrator` (Giulia): no commit from me. Ask the owner whether she also wants the Last Supper and other sell-out sights added to the book-ahead table; I need someone to open the official sites first.

## Questions

- Does the owner want ideas only for cities with saved stops (my design), or also for a city she names but has not saved anything in yet?
- Is "Fun with kids" useful on this trip, or should it be dropped to keep the list at 10?
- Someone with network access to `www.wikidata.org` should re-check the Q-ids and run the SPARQL before building (my session could not).
