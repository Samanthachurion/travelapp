# My Trip Itinerary: project summary

**Samantha Garcia · Master's in Business Analytics · Final project**\
**Live app:** https://tripsg.netlify.app (free, no sign-up needed)

## 1. The problem it solves

Travelers save places in Google Maps, but a saved list is not a plan. It doesn't say which places go together, in what
order, on which day, or whether a place is open that day. So people plan in four tools at once (a map, a budget
spreadsheet, a notes app and a group chat) and find their mistakes during the trip, like a museum that is closed when
they arrive. I had this problem myself: for a trip to Italy I saved 52 places in one Google Maps list, and the list
jumped from one city to another 18 times.

## 2. Who it is for

People who plan their own trips (students, friends and families), especially bilingual travelers who plan in English
and Spanish. Later, study-abroad offices and small travel agencies that plan trips for groups. They all already have a
Google Maps list. What they lack is the step from that list to a plan.

## 3. What the app does, step by step

1. **Import:** you paste your Google Maps list. The app finds every place on the map.
2. **Group and order:** it groups places by city and orders each city so the next stop is the closest one left.
3. **Ideas:** it suggests famous places nearby that you missed. One tap adds them.
4. **Plan my days:** you enter your dates and it splits the stops into real dated days.
5. **Opening hours:** if a place is closed on its day (the Uffizi closes on Mondays), it moves it and says why.
6. **Budget and To do:** cost estimates in the local currency, a checklist and a packing list.
7. **Tickets and tours:** sights have a GetYourGuide booking link, which will earn commissions.
8. **Everywhere:** English and Spanish, installs like an app on a computer or phone, and opens offline.

**Result with my real trip:** 52 places sorted into 6 cities with no jumps. In Rome, the same 27 places add up to about
48 km (straight lines) in the order I saved them and about 23 km in the app's order, less than half. Ideas added 5
places I had missed.

**How it is built:** plain HTML, CSS and JavaScript on Netlify's free plan, Google Maps for places, free OpenStreetMap
searches as a backup, and optional sign-in with Supabase. It costs $0 a month to run today.

## 4. What my agent team did

I built the app with Claude Code and a team of 15 AI agents. Each agent is an expert with one role, its own skills (34
skill guides) and its own notes from the official documentation. I was the product owner: I decided what to build and
approved every change before it went live.

| Agent | What it did in this project |
|------------------------------|-----------------------------------------------------------------------------|
| **Giulia**, orchestrator | Split each request into tasks, ran experts in parallel, published only after tests passed |
| **Vittorio**, architect | Designed the app's structure and how trips are saved |
| **Marco**, maps and places | Built the Google Maps list import, place search and the map |
| **Chiara**, travel planner | Defined realistic days per city, opening-hours rules and what to book ahead |
| **Wren**, UX designer | Designed the flows and wording, and built the booking links |
| **Sable**, UI designer | Designed the look, in light and dark mode |
| **Nico**, mobile | Made the app work on phones, install like an app and open offline |
| **Bruno**, security | Reviewed every change for safety: escaping text, keys, privacy |
| **Tess**, QA engineer | Tested every change in real browsers; nothing shipped without a pass |
| **Dario**, hosting | Deployed the site on Netlify and checked each release |
| **Livia**, sign-in | Set up the owner-only sign-in and the data rules in Supabase |
| **Enzo**, Agent Console | Built the page that shows the team inside the app |
| **Ada**, meta-agent | Created and improved the other agents and their skills |
| **Valentina**, marketing | Wrote the positioning, the pitch story and the slide plan |
| **Luca**, sales and pricing | Built the business model, the year-one numbers and 20 practice questions |

**How the team worked:** for each request, the orchestrator briefed the right experts. They built the change, Bruno
checked security, and Tess ran the browser tests (75 automated test files). Only when both passed did the change go to
the live site.

## 5. How it makes money

- **Booking commissions (built):** GetYourGuide pays at least 8%, so a $150 tour earns $12. The partner account waits
  for tax and payout details, which I'll set up once the business is registered.
- **Pro plan, $19.99 a year (planned):** group sharing, sync and export. Wanderlog Pro is $39.99, TripIt Pro is $49.
- **Business version (planned):** a branded app for study-abroad offices and agencies.

**Year-one example (assumptions, not results):** 10,000 users; 3% buy Pro (≈ $6,000); 20% book one activity
(≈ $24,000). Revenue ≈ $30,000; map costs ≈ $7,560; left ≈ $22,000. **Next:** 50 testers, a study-abroad pilot,
the partner account, then Pro. *Prices checked December 2026; trip figures from my own trip in the app.*
