# My Trip Itinerary: 7-minute expo script

This follows the professor's structure from "The Art of the SaaS Pitch": the pain, a real person, the after picture,
the live demo, the story with data, how it makes money, why I win, and the ask.

About 850 spoken words, which is about 7 minutes at a calm pace. Bold lines are what you do on screen. The times tell
you where you should be, so you can check the clock. Each part matches a slide.

Before you start: open https://tripsg.netlify.app in Edge or Chrome, signed out, with an empty trip, and keep your
Google Maps list copied (select the list, Ctrl+C). If the Wi-Fi fails, show the installed app: it opens offline.

---

## 1. The pain (0:00 to 0:35) · slide 2

"Saving places for a trip is easy. Everyone does it in Google Maps. Turning those places into a plan is the hard part.
Which places go together, in what order, on which day?

So people plan in four apps at once: a map full of pins, a spreadsheet for the budget, a notes app for packing, and a
group chat full of questions. It takes hours, and the mistakes show up during the trip, like a museum that's closed
when you get to the door."

## 2. A real person (0:35 to 1:05) · slide 3

"That person was me. I'm planning a trip to Italy with friends. I saved 52 places in a Google Maps list: Rome,
Florence, Venice, Verona, Pisa, Padua. 27 of them are in Rome alone.

And I was stuck. I'm not the only one: students, friends and families who plan their own trips, and people like me
who plan in two languages. They all have the list. They're missing the step from list to plan."

## 3. The after picture (1:05 to 1:30) · slide 4

"Now imagine this instead. You paste that same list, and one minute later every place is grouped by city, each city is
in walking order, your stops are split into real dated days, closed days are caught before you leave, and your budget
and packing list sit in the same place. That's what I built. Let me show you."

## 4. Live demo (1:30 to 3:15) · slide 5

**Create a trip, paste the Google Maps list, tap Import places.**

"I paste the list I already had. The app finds every place, groups them by city and puts them in order: each next stop
is the closest one left, so you don't walk back and forth."

**Show By city and the map. Under a city, open Ideas and add one place.**

"Ideas suggests famous places nearby that I might have missed, and I add them with one tap."

**Add dates, tap Plan my days, then Check opening hours.**

"Now I add my dates and it splits the stops into real days. And it checks opening hours. The Uffizi in Florence is
closed on Mondays, so the app moves it to another day and tells me why. That's the mistake that ruins a day, caught
before the trip."

**Tap the share icon under Edit trip.**

"And I send the whole plan to my friends with one tap. They open the link and get their own copy."

**Open Budget, then To do. Switch to Español at the bottom.**

"Budget estimates costs in the local currency. To do has a checklist and a packing list. And it works in English and
Spanish."

## 5. The story in data (3:15 to 4:00) · slide 6

"Here's what the app did with my real trip. My Google list jumped between cities 18 times, because I saved places as
I found them. The app put them into six cities with zero jumps.

In Rome, my 27 places in the order I saved them add up to about 48 kilometers in straight lines. In the app's order,
about 23. That's less than half the distance for the same places. Ideas added five places I had missed, so my trip went
from 52 to 57 places. And all of this costs me nothing to run today: hosting, database and Google Maps are all inside
their free tiers."

## 6. How it makes money (4:00 to 5:20) · slides 7 and 8

"I'll be clear about what's fact and what's an assumption. I see three revenue streams.

One: booking commissions. Planning a day is when people book tours and tickets. GetYourGuide pays at
least 8 percent, so a 150 dollar activity earns me 12 dollars. This is already built: sights in the app have a Tickets
and tours link. I haven't switched on my partner account yet, because it needs tax and payout details, and as a
student I'll set that up once the business is registered.

Two: a Pro plan at 19.99 dollars a year, for group sharing, sync across devices and export. Three: a branded version
for study-abroad offices and small travel agencies.

Say I reach 10,000 users in year one. If 3 percent pay for Pro, that's about 6,000 dollars. If 20
percent book one activity, that's 2,000 bookings at 12 dollars, about 24,000. Together around 30,000 a year. Map costs
at that size are about 7,560 a year, which leaves around 22,000. These are assumptions to test, not results."

## 7. Why I win (5:20 to 6:10) · slide 9

"Why would someone pick this over what exists? Google Maps saves the places, but it doesn't turn the list into days.
Wanderlog is a good planner, but two things I give for free, putting stops in order and working offline, are part of
its Pro plan at 39.99 dollars a year. TripIt Pro is 49 dollars a year.

My app starts from the Google list people already have, checks opening hours, works in English and Spanish, and has a
free core. Because my costs are close to zero, my Pro price can be half of Wanderlog's and still make money. I don't have a moat yet. My edge is focus: students, groups and Spanish-speaking travelers."

## 8. The ask (6:10 to 7:00) · slide 10

"So: the problem is real, I lived it. The app is live and free today. It costs almost nothing to run, and it has three
ways to make money.

I have two asks. First, scan this code, plan your next trip with it, and tell me what breaks or what's missing. I want
my first 50 testers. Second, I'd love an introduction to our study-abroad office, to
run a pilot with one student group. That pilot is how I test the business version and get my first real numbers.

Thank you. I'm happy to take questions."

---

## If the professor asks

The full list of 20 harder questions is in `hard-questions.md`. The five most likely:

| Question | Short answer |
|---|---|
| Why not just use Google Maps? | Google Maps saves places. It doesn't group them by city, order them, plan dated days, warn about closed days, or track a budget. This app starts from the Google list people already have. |
| What stops Google or Wanderlog from copying you? | Nothing stops them, so the edge is focus: bilingual, students and groups, free core, lower Pro price, and fast changes. |
| Are your numbers real? | The trip numbers come from my real trip in the app. Prices and commissions were checked in December 2026. User counts and conversion rates are assumptions to test. |
| Why straight-line kilometers? | It's a fair simple measure: the same method for both orders. Real walking distance is longer for both. |
| What if Google raises its prices? | The app already uses free OpenStreetMap searches when Google isn't available, so I can move more of the work there. |

## Sources (checked December 2026)

- My trip data: the Italy trip saved in the app (52 places imported from Google Maps, 5 added from Ideas). Distances
  are straight lines between stops (haversine formula) for Rome's 27 imported places, in saved order and in the app's
  nearest-next order.
- Google Maps Platform free usage, 10,000 calls a month per Essentials service:
  https://developers.google.com/maps/billing-and-pricing/overview
- Google Maps Dynamic Maps price above the free tier, 7 dollars per 1,000 loads: https://mapatlas.eu/blog/google-maps-api-pricing-2026
  (a third-party summary; confirm on Google's price list before the expo)
- GetYourGuide affiliate commission, at least 8 percent: https://partner.getyourguide.com/en-en/
- Wanderlog: free plan; Pro from 39.99 dollars a year includes offline access and route optimization: https://wanderlog.com/pro
- TripIt Pro 49 dollars a year: https://www.tripit.com/web/pro/pricing

## The math, for your notes

| Line | Assumption | Result |
|---|---|---|
| City jumps in the Google list | 52 places, counted each time the next place is in another city | 18 |
| Rome distance, saved order | 27 places, straight lines | ≈ 47.6 km |
| Rome distance, app order | nearest-next from the first place | ≈ 22.8 km (52% less) |
| Users in year one | 10,000 | |
| Pro | 3% pay 19.99 a year | 300 × 19.99 ≈ $6,000 |
| Affiliate | 20% book one activity, $150 average, 8% | 2,000 × $12 = $24,000 |
| Revenue | | ≈ $30,000 |
| Map cost | 10 map loads per user per month = 100,000 loads; 90,000 above the free 10,000 × $7 per 1,000 | ≈ $630 a month, ≈ $7,560 a year |
| Left after map costs | | ≈ $22,000 |
