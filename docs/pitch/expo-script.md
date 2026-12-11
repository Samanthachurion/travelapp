# My Trip Itinerary: 7-minute expo script

About 840 spoken words, which is about 7 minutes at a calm pace. Bold lines are what you do on screen. The times are
where you should be, so you can check the clock.

Before you start: open https://tripsg.netlify.app in Edge or Chrome, signed out, with an empty trip, and keep your
Google Maps list copied (select the list, Ctrl+C). If the Wi-Fi fails, show the installed app: it opens offline.

---

## 1. The problem (0:00 to 1:00)

"Last year I started planning a trip to Italy with friends. Like most people, I saved places in Google Maps. I ended up
with 57 places across Rome, Florence, Venice, Verona, Pisa and Padua, 30 of them in Rome alone.

And then I was stuck. Google Maps saved the places, but it didn't tell me which ones go together, in what order to
visit them, or which day each one fits. I had a map full of pins, a spreadsheet for the budget, a notes app for the
packing list, and a group chat where we kept asking: is the museum open on Monday?

That's the problem I'm solving. Saving places is easy. Turning them into a plan you can follow is slow and full of
mistakes. People lose hours, and they find out a museum is closed when they're standing at the door."

## 2. Who has this problem (1:00 to 1:30)

"My users are people who plan their own trips: students, friends traveling together, families. Especially people
like me, who travel in two languages. Many of them already use Google Maps lists, so they already have the raw
material. They're missing the step in between."

## 3. The solution, live (1:30 to 3:30)

"This is My Trip Itinerary. It's live, it's free, and you can open it right now."

**Create a trip, paste the Google Maps list, tap Import places.**

"I paste the list I already had. The app finds every place, groups them by city and puts them in order: each next
stop is the closest one left, so you don't walk back and forth."

**Show By city and the map.**

**Under a city, show Ideas.**

"Under each city, Ideas suggests famous places nearby that I might have missed, with a photo, and I add them with one tap."

**Add dates, tap Plan my days, then Check opening hours.**

"Now I add my dates and it splits the stops into real days. Here is my favorite part: it checks opening hours. The
Uffizi Gallery in Florence is closed on Mondays, so the app moved it to another day and told me why. That's the mistake that
ruins a day, and it's caught before the trip."

**Open Budget, then To do.**

"The budget tab estimates what each place costs, in the local currency, and I can type my real prices. To do gives me
a starter checklist and a packing list."

**Switch to Español at the bottom, then point at Install app.**

"It works in English and Spanish, and it installs like an app on a laptop or a phone, and it even opens offline."

## 4. How it makes money (3:30 to 5:30)

"Now the business. I'm a business analytics student, so I want to show that this can make money, and I'll be clear
about what is fact and what is an assumption.

First, the cost side. Today the app costs me almost nothing to run. The hosting is on Netlify's free plan, the database
is on Supabase's free tier, and Google Maps gives 10,000 free calls per month for each of its basic services. So I can
grow to my first users at close to zero cost.

Second, revenue. I see three streams.

One: affiliate commissions. When a traveler plans a day, that's exactly the moment they book a tour or a museum
ticket. Programs like GetYourGuide pay at least 8 percent per booking. On a 150 dollar activity, that's 12 dollars.
This one is already built: museums and sights in the app have a Tickets and tours link. I haven't switched on my
partner account yet, because it needs tax and payout details, and as a student I'll set that up once the business is
registered. Until then the links help travelers but don't earn.

Two: a Pro plan. My competitors charge for their premium versions: Wanderlog Pro starts at 39.99 dollars a year and
TripIt Pro is 49 dollars a year. I would offer Pro for 19.99 a year, with things like sharing a trip with the group,
syncing across devices, and exporting the plan.

Three: business clients. Study-abroad offices and small travel agencies could use a branded version for their groups.

Let me show a simple example with my assumptions on the screen. Say I reach 10,000 users in a year. If 3 percent pay
for Pro, that's 300 people times 19.99, about 6,000 dollars. If 20 percent book just one activity through the app, at
12 dollars commission, that's 2,000 bookings, about 24,000 dollars. Together, around 30,000 dollars a year.

Costs grow with use. If each of those users opened the map 10 times a month, the map loads above the free tier would
cost about 630 dollars a month, about 7,560 a year. That still leaves around 22,000 dollars. These are assumptions,
not results, and the first thing I'd measure is the real conversion and booking rates."

## 5. How I'll get users (5:30 to 6:30)

"To grow on a small budget, I'll go where travelers already are. Short videos on TikTok and Instagram that show one
thing: paste your Google Maps list, get a plan in a minute. Travel groups on Reddit and Facebook. University and study
abroad groups. And Spanish-speaking travelers, because most planners are English first and this one is built for both.

As an analyst, I'll track three numbers: how many visitors import a list, how many come back to plan a second trip,
and how many book through the app. Those tell me if the business works."

## 6. Close (6:30 to 7:00)

"So: the problem is real, I lived it. The app solves it today, it's live and free to try. It costs almost nothing to
run, and it has three ways to make money: commissions, a Pro plan and business clients.

My next steps are to activate the partner account for the booking links, build the Pro plan, and test the real numbers
with the first 1,000 users.

Thank you. I'm happy to take questions."

---

## If the professor asks

| Question | Short answer |
|---|---|
| Why not just use Google Maps? | Google Maps saves places. It doesn't group them by city, order them, plan dated days, warn about closed days, or track a budget. This app starts from the Google list people already have. |
| What stops Google or Wanderlog from copying you? | Nothing stops them, so the edge is focus: bilingual, students and groups, free core, lower Pro price, and fast changes. |
| Are your numbers real? | Prices and commissions are real and were checked in December 2026. User counts and conversion rates are assumptions to test. |
| What if Google raises its prices? | The app already uses free OpenStreetMap searches when Google isn't available, so I can move more of the work there. |
| Is the data safe? | Trips are saved in the browser. Sign-in is off for the public; only the owner can sign in, and each account can only see its own trips. |

## Sources (checked December 2026)

- Google Maps Platform free usage, 10,000 calls a month per Essentials service:
  https://developers.google.com/maps/billing-and-pricing/overview
- Google Maps Dynamic Maps price above the free tier, 7 dollars per 1,000 loads: https://mapatlas.eu/blog/google-maps-api-pricing-2026
  (a third-party summary; confirm on Google's price list before the expo)
- GetYourGuide affiliate commission, at least 8 percent: https://partner.getyourguide.com/en-en/
- Wanderlog Pro from 39.99 dollars a year: https://wanderlog.com/pro
- TripIt Pro 49 dollars a year: https://www.tripit.com/web/pro/pricing

## The math, for your notes

| Line | Assumption | Result |
|---|---|---|
| Users in year one | 10,000 | |
| Pro | 3% pay 19.99 a year | 300 × 19.99 ≈ $6,000 |
| Affiliate | 20% book one activity, $150 average, 8% | 2,000 × $12 = $24,000 |
| Revenue | | ≈ $30,000 |
| Map cost | 10 map loads per user per month = 100,000 loads; 90,000 above the free 10,000 × $7 per 1,000 | ≈ $630 a month, ≈ $7,560 a year |
| Left after map costs | | ≈ $22,000 |
