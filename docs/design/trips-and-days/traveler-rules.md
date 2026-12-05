# Traveler rules: My trips and days

By Chiara (travel-planner), written 2026-12-05. Advice for Phase 0 (My trips) and Phase 1 (days). Numbers are
starting defaults, not facts: put them in one constants object so they can be tuned. They apply worldwide.

## 1. My trips

### Kinds of trip Dani has
| Kind | What is different | Needs from the app |
|---|---|---|
| Own vacation (1-3 cities, 5-14 days) | Many places, several cities | City order, days per city |
| Weekend away (2-3 days, one city) | Few places, tight time | Fast to create, one city |
| Client visit (1-3 days, work hours busy) | A few stops, only evenings and gaps free | Short day length, hotel/office as start |
| Team retreat (3-4 days, one place, group) | One base, fixed venue, group size | One base for every day; later: group mode |

Do not make "type" a required field. Offer it as an optional label later; the rules below work without it.

### Trip card: useful at a glance
Show, in this order, and hide what is empty (never show "0" or "undefined"):
1. **Name** (editable). A new trip gets a default from its main city ("Rome, trip") or "New trip".
2. **Cities** as text ("Rome, Florence, Venice"; with more than 3, "Rome + 4 more"), taken from the stops.
3. **Number of stops** ("59 places").
4. **Dates** if set ("Mar 10-17"); otherwise nothing. Phase 1: "5 days" and a small "starts in 12 days" or "past" tag.
5. **Last edited** date, to sort by (default order: next trip by date first, then most recently edited; trips with no dates sit below).

Rules: the card needs no network. Empty trip says "No places yet". Deleting asks to confirm and names the trip and
its stop count. The saved stops from before My trips become the first trip, named from its main city.
Use the same names for the country in both languages (Spanish and English) and local city names via the app's
city grouping (Roma/Rome counts once).

## 2. Stops per day

### Time per stop type (visit time, not travel)
| Type | Default |
|---|---|
| Big museum or site (Uffizi, Vatican Museums, Louvre, Anthropology Museum, Colosseum+Forum+Palatine) | 4 h (counts as half a day) |
| Mid museum, palace, castle, large temple or garden | 2 h |
| Small museum, gallery, church with a paid visit | 1 h |
| Church, shrine, small free sight, fountain, square | 20-30 min |
| Viewpoint, photo stop, bridge, gate | 30 min (15 min if only passing) |
| Market, food hall, shopping street | 1.5 h (range 1 to 2 h) |
| Climb (tower, dome), guided tour, show | 1.5 h |
| Restaurant, cafe, gelato | cafe/gelato 30 min, meal 1.5 h |
| Day trip site (Pisa, Teotihuacan) | whole day, see section 3 |
| Unknown type | 1 h |

Type comes from Google place types or the name; when unsure use "Unknown type", do not guess big.
Let the traveler change the time on any stop (one tap, steps of 30 min), and remember it.

### Day budget
- **Full day:** 9:30 to 18:00 = 8.5 h, minus 1 h lunch break (12:30-13:30 default) = **7.5 h of visiting and walking**.
- **Day length setting:** Relaxed (6 h), Normal (7.5 h, default), Packed (9 h). Client visit trips can default to Relaxed.
- **Arrival day and departure day count as half a day** (3.5 h). Add a long-flight rule: the first day after a
  long flight (over about 6 hours) is also light (3.5 h). Between cities by train, the travel day is half a day
  for the arrival city.
- A day is "full" when visit time + walking time reaches the budget. Typical result: 4-6 small stops, or 1 big museum + 2-3 small ones.
- A big museum plus a second big museum on the same day: allowed but warn ("Two big museums in one day is tiring").

## 3. Splitting a city into days

Plain steps the code can follow, per city:
1. **Days available** from the dates (arrival and departure days as half days). With no dates, use the days the
   stops need (sum of times divided by the budget, rounded up) and say "suggested".
2. **Cluster by neighborhood.** Start from the hotel (or the city center if none). Group stops with a greedy
   rule: a stop joins a cluster if it is within **15 min walk** (about 1.2 km straight line, 20-40% longer in reality, so use 1.0 km straight line to mean 15 min of real walking) of the cluster's center. Otherwise it starts a new cluster. Neighborhood names are a bonus for labels, not required.
3. **Fill days.** Take clusters in order of the nearest-next route. Add stops to a day until the budget (section 2) is full. A cluster larger than a day is split along the route order.
4. **Walkable day:** maximum **20 min walk between two consecutive stops** and about **90 min walking in total** per day. Above 20 min show "25 min walk: take a taxi or metro" (cities with a metro: Tokyo, Mexico City, Rome). Estimate walking minutes as straight-line km x 1.3 / 5 km/h x 60.
5. **Hotel as the start and end of each day.** The first and last leg count in the walking total; if the hotel is more than 3 km from the first stop, flag "Far from your hotel" rather than moving anything.
6. **Pinned stops win.** Stops with a booked time (Colosseum slot, Ghibli Museum) are pinned to a day and time by the traveler; the splitter plans around them and never moves them.
7. **Far-away stop (day trip):** a stop more than **20 km** (or about 45 min by train) from the city center, or in another town (Pisa from Florence, Teotihuacan from Mexico City, Nikko from Tokyo), gets its own half or full day: "Day trip: Pisa, about 1 h each way". Use half a day if the visit is under 3 h, otherwise a full day. If several stops are in the same far area (Cinque Terre), they share one day trip. Do not mix a day trip with a big museum day.
8. **Too many stops:** if the visit time of all stops is more than the days available can hold, do not squeeze. Fill the days to the budget, put the rest in an "Unplaced" list on top and say: "10 places don't fit in 3 days. Add a day, or pick what to drop." Show the count of days needed ("You need about 5 days").
9. **Too few stops:** a day with only one small stop is fine; say "Light day", do not pull stops from other days.
10. **Order inside a day:** morning for sights that open early or sell out (Uffizi, Colosseum), food stops near 12:30-13:30 and 19:00, viewpoints near sunset when known, then nearest-next for the rest.
11. Re-run the split only when the traveler asks ("Plan my days"); never rearrange days they have edited.

## 4. Opening hours

### What to store per stop
Weekly hours (from Google Places `regularOpeningHours` only, fetched once, with the date fetched), or "unknown". Keep
the date and the source so the text can say "checked 2026-12-05". Never treat hours as final.

### Rules the planner applies
| Case | What the app does |
|---|---|
| Weekly closing day (Uffizi Monday, Tokyo National Museum Monday, Ghibli Tuesday, most Mexican INAH museums Monday) | Never put the stop on that day by itself; if every available day is a closing day, keep it and warn. |
| Midday closure (many churches, shops in Italy and Spain close about 12:30-15:30) | Treat the closed window as unavailable; schedule before or after. |
| Last entry (Vatican Museums 18:00, Uffizi ticket office 17:30, Teotihuacan 16:30) | Plan the visit to start at least visit-time + 30 min before closing; use last entry when known. |
| Public holidays | App has no holiday list at first. Show a general note if a day is a known national holiday (later: a small dated table per country). Until then the warning is generic: "Check holiday hours". |
| Special rules (Vatican last Sunday free, Monday holiday moves the closing day in Japan) | Not in code. A "book ahead" or note text on the stop, dated, with the official link. |
| Hours unknown (OSM and Photon results usually have none) | Do not guess and do not block. Show "Hours unknown" in grey on the stop and place it by distance. Offer "Check hours on Google Maps" (a link). Count how many stops in a day have unknown hours and say it once per day, not on every stop. |

Never use the old OSM `opening_hours` string unless parsing is tested; if shown, show it as plain text only.

### Wording (short, calm, in Spanish and English, no scare words)
- Closed that day: "Closed Mondays. Moved to Tuesday." (when moved) or "Closed Mondays. Pick another day." (when not).
- Midday: "Closes 13:00 to 15:30. Visit before 13:00."
- Late arrival: "Last entry 17:30. Start before 16:30."
- Booking: "Book ahead: tickets sell out." plus link to the official site.
- Unknown: "Hours unknown. Check before you go."
- Holiday: "May be closed on a public holiday. Check before you go."
- Footer on every day with hours: "Hours from Google, checked on {date}. Confirm on the official site."
Tell what to do in each message; avoid "Warning" and exclamation marks.

## 5. Test trips for QA

Check each place again within a week of the test: hours change. Date checked is 2026-12-05 unless noted; items
marked **verify** came from memory or only one weak source and must be confirmed on the official site first.
Treat "Closed" as the weekly closing day. The app must handle each place with and without hours.

### A. Italy (the owner's list; 59 places, Rome, Florence, Pisa, Verona, Venice, Belluno area, Cinque Terre)
The owner's raw list is not in the repo, so use these places from `knowledge/travel-planner/`. For the full test, use the owner's list.
| Place | City | Closed / rule | Source (checked 2026-11-29 in knowledge folder) |
|---|---|---|---|
| Uffizi Gallery | Florence | Mon; 1 Jan; 25 Dec; open 8:15-18:30; ticket office closes 17:30 | uffizi.it/en/the-uffizi |
| Vatican Museums | Rome | Sun (except last Sunday of the month, free, 9:00-14:00); last entry 18:00 | museivaticani.va |
| Colosseum, Forum, Palatine | Rome | Timed slot, sales open 30 days ahead; Forum-Palatine opens 9:00 | colosseo.it |
| Pantheon | Rome | Paid entry €7; free days listed on the ministry page | direzionemuseiroma.cultura.gov.it |
| Cinque Terre (trails and trains) | Liguria | Day card; far-away stop, one day trip | parconazionale5terre.it |
| Tower of Pisa | Pisa | Timed tickets; half-day trip from Florence | knowledge example 02 |
| Trevi Fountain, Spanish Steps, Piazza Navona, Campo de' Fiori, Piazza del Popolo | Rome | Open air, no closing day (test with no hours) | knowledge example 01 |
| Galleria dell'Accademia (David) | Florence | **verify**: closing day not in the notes | accademia official site |
| Churches (Santa Maria sopra Minerva, Il Gesu, Sant'Andrea della Valle) | Rome | Midday closure likely; **verify** | each parish site |
| Piazzale Michelangelo | Florence | Open air viewpoint | knowledge example 02 |

Expect: Rome day 1 Ancient Rome with a Colosseum pin; the Vatican day not on Sunday; Uffizi not on Monday; Cinque Terre and Pisa as day trips; Belluno area as a far-away stop.

### B. Mexico City (Mexico). Museum rule: most INAH and city museums close Monday.
| Place | Closed / rule | Source |
|---|---|---|
| Museo Nacional de Antropologia | Mon closed; Tue-Sun, hours differ by source (INAH lists 10:00-17:00): **verify hours** | lugares.inah.gob.mx/en/node/4955 |
| Museo Frida Kahlo (Casa Azul), Coyoacan | Mon closed; Tue-Sun 10:00-18:00, Wed from 11:00; timed tickets online only, no changes | museofridakahlo.org.mx/visit |
| Museo del Templo Mayor, Centro | Mon closed; Tue-Sun 9:00-17:00; entry includes the archaeological zone | lugares.inah.gob.mx/en/fut-cultura/6494 |
| Teotihuacan (day trip, about 50 km) | Open daily 8:00-17:00, last entry 16:30; pyramids not climbable in 2026 sources, **verify** | lugares.inah.gob.mx/en/fut-cultura/6731 and INAH bulletins 2026 |
| Castillo de Chapultepec | Mon closed (**verify**) | museodehistoria.gob.mx |
| Palacio de Bellas Artes | Closed Mon (**verify**) | museopalaciodebellasartes.gob.mx |
| Zocalo and Catedral Metropolitana | Open daily; cathedral closes for services (**verify**) | cathedral official page |
| Mercado de Coyoacan | Open daily, shorter on Sunday (**verify**) | no official page found |
| Xochimilco (trajineras) | Open daily; weekend crowds | no official page found |
| Mercado de San Juan or La Merced | Market; busy mornings (**verify**) | no official page found |

Expect: no Monday museum days (the app should move them or warn); Coyoacan (Frida + market) as one neighborhood day; Teotihuacan as a full day trip; Chapultepec (Anthropology, Castle) as another cluster; Spanish interface; no postcode needed.

### C. Tokyo (Japan). Rule: when a Monday is a public holiday, the museum opens and closes the next weekday.
| Place | Closed / rule | Source |
|---|---|---|
| Tokyo National Museum (Ueno) | Mon closed; usually 9:30-17:00, later Fri/Sat per one source; year-end closure; **verify** | tnm.jp, gotokyo.org/en/spot/123 |
| Ghibli Museum (Mitaka) | Closed Tuesdays, New Year, irregular days; date-and-time tickets for a month go on sale 10:00 JST on the 10th of the previous month, non-refundable | ghibli-museum.jp/en/ticket-information |
| teamLab Planets (Toyosu) | Sources conflict on closing days: **verify** on the official site | official teamLab site |
| Senso-ji (Asakusa) | Grounds open all day; main hall hours **verify** | senso-ji.jp |
| Meiji Jingu (Shibuya) | Open daily from sunrise; closing at sunset (**verify**) | meijijingu.or.jp |
| Shibuya Sky | Daily; timed tickets (**verify**) | shibuya-scramble-square.com |
| Tsukiji Outer Market | Many stalls closed Sundays, holidays and some Wednesdays (**verify**) | no official single page |
| Nezu Museum | Mon closed (**verify**) | nezu-muse.or.jp |
| Mori Art Museum (Roppongi Hills) | Hours vary by exhibition; **verify** | mori.art.museum |
| Tokyo Skytree | Daily; timed tickets (**verify**) | tokyo-skytree.jp |
| Shibuya Crossing, Harajuku Takeshita Street | Open air, no hours (test with no hours) | none needed |
| Nikko (far-away, about 2 h) | Day trip; test the far-away rule | tobu.co.jp |

Expect: Tuesday is not a Ghibli day; Monday is not a museum day; Ueno, Asakusa, Shibuya-Harajuku as clusters; Japanese names (Tokyo/東京, wards instead of cities, no street addresses, so search by name); Golden Week (about 29 April-5 May) and year-end closures flagged as holidays.

Sources were read on 2026-12-05 from official INAH, Frida Kahlo and Ghibli pages through search results; none of them was opened page by page. All times are starting data. Say so in the app.

## Handoffs from this note
- `ux-designer-apple-hig` (Wren): card layout, "Unplaced" list, day tabs, the wording in section 4 in Spanish and English.
- `software-architect` (Vittorio): store day length, per-stop visit time and pin, hours with fetch date, trip name and dates.
- `maps-places-integration` (Marco): Places `regularOpeningHours` fetched once per stop; "Check hours on Google Maps" link; place types for section 2.
- `qa-engineer` (Tess): the three test trips; verify every "verify" line first.
