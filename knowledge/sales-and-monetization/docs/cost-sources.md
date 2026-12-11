# Cost and limit facts: what is verified and what is not

- Source: knowledge/netlify-engineer/docs/netlify-free-plan.md (cites https://www.netlify.com/pricing/, read 2026-11-29)
- Source: docs/security.md in this repository (per-account limits on trips, read 2026-12-11)
- Source: https://developers.google.com/maps/billing-and-pricing/pricing (Google Maps Platform pricing)
- Source: https://supabase.com/pricing (Supabase plans)
- Retrieved: Netlify line 2026-11-29 (project note); Google and Supabase NOT RETRIEVED on 2026-12-11 (network blocked). UNVERIFIED until read.

## Verified (from the project's own files)
- Netlify Free: $0, "hard monthly limits"; 300 credits a month; a site over its limit is paused until the next cycle. The cost of one function invocation in credits was never read (netlify-free-plan.md says so).
- Per-account limits in the app's database: 512 KB per trip, 100 live trips, 2,000 rows (docs/security.md).
- Calls the app makes: the map loads only when a trip opens; import is one Google Text Search per place; opening hours are asked only on tap, up to 60 stops per visit; place photos, ideas and exchange rates use free services (README.md, docs/decisions.md).
- Agent Console chat is off (docs/decisions.md, 2026-12-11), so no Claude API cost today.

## To read before quoting any cost (UNVERIFIED)
| Item | Read on | What to copy |
|---|---|---|
| Google Maps: map loads, Geocoding, Places (New) Text Search and Autocomplete | the Google pricing page | price per 1,000 calls per SKU, the free monthly usage rule today, billing date |
| Supabase Free tier | the Supabase pricing page | monthly active users, database size, egress, pause rules |
| Netlify credits per unit | the Netlify pricing page | credits for bandwidth and requests (static site) |
| Payment fees (for a Pro tier) | the payment provider's price page | percentage and fixed fee |
| Affiliate programs | each program's own page | who may join, commission, cookie days, app rules |

Rule: write the number, the link and the date together. If any is missing, the number stays out of the pitch.
