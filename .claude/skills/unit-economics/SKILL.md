---
name: unit-economics
description: "Work out cost per user and break-even for the Trip Itinerary app from Google Maps, Supabase and Netlify limits, with stated assumptions and low/base/high cases."
---
# Unit economics

## Cost drivers (where the app spends or could spend)
| Driver | How the app uses it | Where to read the price or limit |
|---|---|---|
| Google Maps (map load, Geocoding, Places New) | A trip's map loads only when a trip opens; import is one Text Search per place; opening hours only on tap, up to 60 stops per visit (README.md, docs/decisions.md). | Google Maps Platform pricing page. Free monthly credit: read the current rules there, they have changed before. |
| Supabase (Free tier) | Auth and the `trips` table, limited to 512 KB per trip, 100 live trips and 2,000 rows per account (docs/security.md). | Supabase pricing page. |
| Netlify (Free plan) | Static site; 300 credits a month; a project that exceeds limits is paused (knowledge/netlify-engineer/docs/netlify-free-plan.md, read 2026-11-29). | Netlify pricing page. |
| Free data (Photon, Nominatim, Wikipedia, Wikidata, Frankfurter) | No key; usage rules apply. | Their policies (see knowledge/maps-places-integration/docs). |

Price pages are not stored here. Read each one and write its link and the date. If you couldn't, write UNVERIFIED.

## Method
1. Define one "active user" (for example: opens a trip in a month).
2. Count calls per active user from the code and README (list them; mark the counts as estimates).
3. Multiply by the price read from the official page: cost per user per month.
4. Add fixed costs (domain, if any). Today the stack is free tiers: state the user count where a free limit ends.
5. Break-even users = fixed monthly cost / (revenue per paying user - cost per paying user). Show the formula and a table for low, base and high.

## Rules
- Free credits and tiers are limits, not guarantees. Say what happens at the limit (Netlify pauses the site).
- Conversion, churn and commission rates are assumptions unless you have data. Show a sensitivity table.
- Keep the arithmetic runnable: see knowledge/sales-and-monetization/examples/.
