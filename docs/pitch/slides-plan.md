# Slide plan: My Trip Itinerary, 7-minute expo

Follows `docs/pitch/expo-script.md` in order, timings and numbers. No figure here is new: each one is in the script's math table, its sources, or its spoken text. Rule for every slide: one idea, under 25 words, and the number she says aloud is on the slide with its label.

Status labels used on slides: **Built** (in README.md) and **Not built** (planned). Payments, ads, affiliate links and a Pro plan do not exist today (docs/pitch app-facts, README.md).

| # | Slide title | Script section | Clock |
|---|---|---|---|
| 1 | Problem: 57 saved places, no plan | 1. The problem | 0:00-1:00 |
| 2 | Who has this problem | 2. Who has this problem | 1:00-1:30 |
| 3 | Paste a list, get a plan | 3. Live demo (part 1) | 1:30-2:20 |
| 4 | Real days, closed-day warnings, budget | 3. Live demo (part 2) | 2:20-3:05 |
| 5 | Two languages, installs, works offline | 3. Live demo (part 3) | 3:05-3:30 |
| 6 | Cost to run today: almost zero | 4. How it makes money (cost) | 3:30-4:00 |
| 7 | How it makes money: three streams | 4. How it makes money (revenue) | 4:00-4:40 |
| 8 | How it makes money: year-one example | 4. How it makes money (example, cost) | 4:40-5:30 |
| 9 | How I'll get users | 5. How I'll get users | 5:30-6:30 |
| 10 | Thank you | 6. Close | 6:30-7:00 |

---

## Slide 1. Problem: 57 saved places, no plan
**Script:** 1. The problem (0:00-1:00)

On-slide lines:
- 57 places saved in Google Maps
- Rome 30, Florence 9, Venice 5, Verona 5, Pisa 3, Padua 2
- No grouping, no order, no day plan
- Closed museum found at the door

Visual: screenshot of her own Google Maps list (map full of pins), with a spreadsheet, a notes app and a chat bubble "Is the museum open Monday?" around it. Label under the pins: "57 places (her own Italy list)".

Notes: the 57 is a fact from her own trip. Do not add a market size; the script has none.

## Slide 2. Who has this problem
**Script:** 2. Who has this problem (1:00-1:30)

On-slide lines:
- Students, friends, families
- People who plan their own trips
- Travel in two languages
- Already have a Google Maps list

Visual: three simple icons (student, friends, family) and a Google Maps list icon with an arrow to "the missing step".

Notes: these are the script's audience claims. Label the slide footer "Audience: hypothesis to test" (only the owner and her travel buddies are confirmed users, docs/personalization.md).

## Slide 3. Paste a list, get a plan
**Script:** 3. The solution, live (1:30-2:20)

On-slide lines:
- Free, live, open now
- Paste list, tap **Import places**
- Grouped by city
- Next stop is the closest one left

Visual: screenshot of the **By city** view with the map (her 57-place list after import). Second small screenshot: Ideas under a city (Louvre, Notre-Dame in Paris).

Demo fallback: screenshots of these two views, in case Wi-Fi fails.

## Slide 4. Real days, closed-day warnings, budget
**Script:** 3. The solution, live (2:20-3:05)

On-slide lines:
- Add dates, **Plan my days**
- **Check opening hours**
- Uffizi closed Monday: moved to another day
- **Budget** in local currency, **To do** list

Visual: screenshot of **By day** with the closed-day warning visible; small screenshot of **Budget** and **To do**.

Notes: hours check needs a Google Maps key (README.md). Budget lines are estimates until edited; say "estimate" aloud.

## Slide 5. Two languages, installs, works offline
**Script:** 3. The solution, live (3:05-3:30)

On-slide lines:
- English and Spanish
- Installs like an app
- Opens offline
- Next: this is where Pro would start

Visual: screenshot of the **Español** switch and the **Install app** button. Phone mockup of the installed app (offline saved trip).

Notes: the last line is the bridge to money (pitch-storytelling rule). Offline covers the saved trip only; the map and searches need a connection.

## Slide 6. Cost to run today: almost zero
**Script:** 4. How it makes money, cost side (3:30-4:00)

On-slide lines:
- Hosting: Netlify free plan
- Database: Supabase free tier
- Google Maps: 10,000 free calls a month per basic service

Visual: three logos or labels in a row, each tagged "free tier". Footnote with source: Google Maps Platform free usage, https://developers.google.com/maps/billing-and-pricing/overview (checked December 2026).

Notes: this is a fact with a source. The script says "10,000 free calls per month for each of its basic services".

## Slide 7. How it makes money: three streams
**Script:** 4. How it makes money, revenue (4:00-4:40)

On-slide lines:
- Affiliate: at least 8% per booking
- Pro plan: $19.99 a year
- Business clients: study-abroad offices, agencies
- Status: all three Not built

Visual: simple bar chart, price per year, exact numbers:
- Wanderlog Pro: $39.99
- TripIt Pro: $49
- Ours (Pro): $19.99

Under the chart: "Example: 8% of a $150 activity = $12". Sources in the footer (checked December 2026): GetYourGuide https://partner.getyourguide.com/en-en/ ; Wanderlog https://wanderlog.com/pro ; TripIt https://www.tripit.com/web/pro/pricing.

Notes: competitor prices and the 8% are facts with sources; $19.99 is her proposed price (assumption). Pro features she lists (sharing, syncing, export) are not built; do not show them as screenshots. Sync today works for the owner's account only.

## Slide 8. How it makes money: year-one example
**Script:** 4. How it makes money, example and costs (4:40-5:30)

On-slide lines:
- 10,000 users: assumption
- Revenue about $30,000 a year
- Map cost about $7,560 a year
- Left after map costs about $22,000

Visual: bar chart, dollars per year, exact numbers:
- Pro: $6,000
- Affiliate: $24,000
- Map cost: $7,560

Optional line under the chart: "Total revenue about $30,000; left about $22,000".

**Assumptions note (put in a box on this slide, small but readable):**
- 10,000 users in year one
- 3% pay Pro: 300 x $19.99, about $6,000
- 20% book one activity at $150 and 8%: 2,000 x $12 = $24,000
- 10 map loads per user per month = 100,000 loads; 90,000 above the free 10,000, at $7 per 1,000: about $630 a month
- These are assumptions, not results. First thing to measure: real conversion and booking rates

Notes: the map price ($7 per 1,000 loads) comes from a third-party summary (https://mapatlas.eu/blog/google-maps-api-pricing-2026). The script says to confirm it on Google's price list before the expo; do that before presenting. She says "about 7,500" aloud, the table says $7,560. Put $7,560 on the slide and say "about 7,500" as the script does, or say "about 7,560" so the two match.

## Slide 9. How I'll get users
**Script:** 5. How I'll get users (5:30-6:30)

On-slide lines:
- Short videos: paste list, get plan
- Reddit and Facebook travel groups
- University and study-abroad groups
- Spanish-speaking travelers

Visual: four small channel icons, then a strip titled "Three numbers I'll track": visitors who import a list; visitors who plan a second trip; bookings through the app.

Notes: channels are hypotheses to test, not results. The app has no analytics today, so these counts need a method first. Community rules are not yet read (UNVERIFIED in knowledge/marketing-strategist/docs/channel-rules.md); say "I'll read each group's rules first" if asked.

## Slide 10. Thank you
**Script:** 6. Close (6:30-7:00)

On-slide lines:
- Problem is real. App is live and free.
- Next: booking links, Pro plan, first 1,000 users
- Thank you. Questions?
- https://tripsg.netlify.app

Visual: large QR code for https://tripsg.netlify.app and the URL in big type.

Notes: "booking links and Pro plan" are Not built; say "next step", as the script does.

---

## Before the expo
1. Confirm the $7 per 1,000 map-load price on Google's own price list (script flags it).
2. Take the screenshots for slides 3, 4 and 5 from the tested script, and record a short screen recording as the offline fallback.
3. Total slide words stay under 25 per slide. If a slide runs long, cut the line, not the number.
4. Time check: 10 slides in 7 minutes, with slides 3 to 5 sharing the 2-minute demo; stay on the clock in the script.
