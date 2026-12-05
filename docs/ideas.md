# Upgrade ideas

Written Dec 5, 2026, by comparing the app with the problem-aware customer avatar ("Dani", a 37-year-old studio
owner in Tampa who plans her own trips, client visits and a team retreat each year). Her problem in her own words:

> "I have 40 places saved and I still don't know what we're doing on Tuesday, or if half of them are even open that day."

The app does the first step well: it takes a messy list, puts it on a map, groups it by city and orders the stops.
It does not yet answer "what are we doing on Tuesday?".

## Where the app stands

| What Dani needs | App today |
|---|---|
| Grouped by location and proximity | Yes: by city, nearest-next order |
| Works with her Google Maps lists | Yes: paste import |
| Several trips in one place (her trips, client visits, the team retreat) | No: one list per browser |
| Split into days ("what are we doing on Tuesday?") | No |
| Timed around opening hours ("is it open Monday?") | No |
| Grouped by neighborhood, "is it walkable?" | Partly: city only, straight-line distance |
| Not missing the famous place near the route | No |
| Suggestions that match her hobbies (food markets, photo spots) | No |
| Places saved in five spots (Instagram, Notes, screenshots, email) | Partly: Google Maps list and typing |
| Print, export, share with family or team | No |

## Phase 0: My trips (in progress)

A landing page that lists every trip she has (for example "Mexico City, March", "Nashville team retreat",
"Client visit, Chicago"). She can create, rename and delete a trip. Choosing a trip opens today's planner for that
trip only. Existing saved stops become her first trip, so nothing is lost.

## Phase 1: My list becomes a day by day plan

This is her main reason to buy: seeing her own messy list turned into a day by day plan.

| # | Idea | How it works | Cost and effort |
|---|---|---|---|
| 1 | Trip dates and days per city | She enters arrival and departure dates. Each city's stops are split into days of 4 to 6 nearby stops, shown as tabs ("Tue, Mar 10"). | Free (runs in the browser). Medium. |
| 2 | Opening hours and closed-day warnings | Ask Google Places for each stop's weekly hours once and save them with the stop. Put stops on days they are open, or warn: "Closed Mondays, moved to Tuesday". | Hours cost more per lookup than an address; fetched once per stop and saved. Medium. |
| 3 | Hotel as the start of each day | She adds where she is staying; each day starts and ends there. | Free. Small. |
| 4 | Neighborhood groups and walking time | Group stops inside a city by neighborhood. Show "12 min walk" between stops and flag gaps over 25 minutes. | Free (estimate). Small. |
| 5 | Open this day in Google Maps | One button opens Google Maps with the day's stops as a walking route. | Free (a link). Small. |

## Phase 2: Don't let me miss anything

| # | Idea | How it works | Cost and effort |
|---|---|---|---|
| 6 | Must-sees near the route | Search Google Places near each day's stops for top-rated museums, landmarks and historic sites she hasn't added. One tap adds one. | One paid search per trip day. Medium. |
| 7 | Interests | Chips such as Food markets, Photo spots, History, Kid friendly, mapped to Google place types. | Same as 6. Small on top of it. |
| 8 | Most reviewed nearby | Google has no "trending" data. Rank by review count and rating, labeled honestly. Instagram and Reddit trends have no legal API. | Comes with 6. |

## Phase 3: Capture and share

| # | Idea | How it works | Cost and effort |
|---|---|---|---|
| 9 | Paste anything | Paste text from Notes, an email or a blog; the app finds place names and asks her to confirm. | Free version: one place per line. Smart version needs the Claude API (paid). |
| 10 | Share to Trip Itinerary | On Android, an installed app can receive a shared link from Instagram or Maps. | Free. Android only; iPhone needs a native app. |
| 11 | Print and export | Print-friendly day sheets, a calendar file (.ics), a CSV for spreadsheets. | Free. Small. |
| 12 | Share the plan | A read-only link for family or the team. | Uses the existing Supabase sign-in. Medium. |

## Later

- Team retreat mode: several travelers, a group hotel, group-friendly stops.
- Screenshot import with the Claude API (paid).
- A paid plan within her price range ($5 to $12 a month): planning free, Google-powered suggestions paid.

## Source

`Problem_Aware_Customer_Avatar_Travel_Itinerary_Planner.docx` (Dec 3, 2026), sections D, G and H.
