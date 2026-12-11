---
name: business-model-and-pricing
description: "Choose and price revenue streams for the Trip Itinerary app: freemium Pro, affiliate links, B2B white-label for agencies and study-abroad offices, labeled sponsored ideas. Assumptions first, verify programs."
---
# Business model and pricing

## What exists today
Free web app. No payments, ads or affiliate links. Owner-only sign-in; sign-ups are off (decisions 2026-12-10 and 2026-12-11). Netlify Free plan (decisions 2026-11-29). Everything below is a proposal, marked "not built".

## Streams to evaluate
| Stream | Idea | Dependency | Risk |
|---|---|---|---|
| Freemium Pro | Free core stays free. Paid: for example sync across devices, shared editing, more AI help. Pick by what costs money to run. | Needs public sign-up and payments: a new decision, plus `supabase-auth-engineer` and `security`. | Free users may not convert. |
| Affiliate | Links to book tickets, hotels, tours from a stop's page. Earn a commission per booking. | Apply to each program. | Rates, approval and cookie terms change. |
| B2B white-label | A branded copy for travel agencies and university study-abroad offices. | A buyer, a price test, support time. | Long sales cycle; custom work. |
| Sponsored ideas | A paid place shown among Ideas. | Clear "Sponsored" label; never reorders organic ideas. | Trust loss. |

## Affiliate programs: verify before quoting (not read in this project)
Booking.com, Viator, GetYourGuide, Skyscanner, Stay22 and Travelpayouts are candidates. For each, read on the official page: who may join, commission, cookie length, payout terms, rules for apps. Until read, write "rate: UNVERIFIED".

## Pricing method
1. Start from cost to serve one active user (see `unit-economics`).
2. Compare 3 competitors' price pages (link, date).
3. Offer one price and one test: a survey or fake-door button, with its sample size stated.
4. Pitch 2-3 prices with the reasoning, not one "right" number.

## Rules
- Label each number: fact (source, date), estimate (how), assumption (why). No invented number as fact.
- Money must not break privacy promises in README.md (what is sent where). Any new data flow goes to `security`.
