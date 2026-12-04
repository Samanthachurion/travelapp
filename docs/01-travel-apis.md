# 01. Travel APIs: TripIt and Pointify

Researched Dec 4, 2026 from the official pages listed under Sources. Neither API is used in the Itinerary app today. Its places come from Google Maps (Maps JavaScript, Geocoding, Places API New) with OpenStreetMap (Nominatim, Photon) as the free fallback, and that stays as it is.

## Summary

| API | Can we use it? | What it would add |
|---|---|---|
| TripIt API v1 | **No.** Closed to new developer integrations. | Nothing |
| Pointify trip planner (`/api/trips/plan`) | **No.** A first party endpoint of Pointify's own web app, not part of its public API. | Nothing |
| Pointify public API (`https://api.pointifytravels.com/v1/`) | **Yes, with a key, from a Netlify Function only.** | Flights into and between Italian cities, hotels, rental cars, cheapest fare per day, deals |

## TripIt

### What the docs say

- The v1 API covers trips and travel objects: air, activity, car, cruise, directions, lodging, map, note, rail, restaurant, transport and weather (read only). Methods are `get`, `list`, `create`, `replace` and `delete`; JSON is recommended over the XML default.
- `list/trip` and `list/object` support filters such as `past`, `traveler`, `modified_since`, `include_objects` and `type`, with pagination (default 5 trips or 25 objects per page).
- Authentication is **OAuth 1.0a** (HMAC-SHA1) with a consumer key and secret from registering an app.

### Why we can't use it

TripIt's help center article "TripIt Public API" says: "The TripIt public API is no longer available for new developer integrations. Existing API connections will continue to function normally." We have no existing connection, so we can't get a consumer key.

### What to take from it anyway

TripIt's object list (lodging, rail, transport, activity, restaurant, note) is a proven shape. If the app later adds hotels and trains next to stops, use it as a reference for the data saved by `store.js`. Importing a calendar file (ICS) is a possible substitute for "import from TripIt". TripIt's calendar export was **not verified** for this project.

## Pointify

### The OpenAPI file we were given

`artifacts.apis.io/pointifytravels-com/openapi/pointifytravels-com-trip-planner-api-openapi.yml` lists:

- `POST /api/trips/plan` with `prompt`, `home_city` (default `JFK`) and `user_preferences`
- `POST /api/trips/plan/refine` with `prompt` and `current_plan`

Both responses are untyped. The file says: "Requests without an API key are allowed for first-party web-app access." apis.io is a third party catalog, not Pointify.

Pointify's own docs say: "Only the endpoints in the reference are reachable with a key. Anything else returns `endpoint_not_in_public_api`." The trip planner is not in that reference. Calling it without a key would mean using a private endpoint of another company's product. **Don't build on it.** The Itinerary app already does the planning part itself.

### The public API

From `pointifytravels.com/developers` and `/developers/docs`:

- Base URL `https://api.pointifytravels.com/v1/`, header `Authorization: Bearer <key>`.
- **Server only:** "It does not allow browser (CORS) requests, so never put a key in front-end code."
- **Keys:** `pt_test_` keys are free on every plan, never count toward a quota, allow 60 requests a minute and return **sample data in the live shape**. `pt_live_` keys need a paid Pointify plan. Live calls per day: Pro 100, Business 1,000, Developer 10,000, Enterprise unlimited.
- Each keyed response has a `Pointify-Mode: test` or `live` header. Dates are `YYYY-MM-DD` and can't be in the past.
- Useful endpoints for an Italy trip: `POST /v1/search` and `/v1/search/multi-city` (flights, for example JFK to Rome and Rome to Venice), `POST /v1/hotels/search`, `POST /v1/cars/search`, `GET /v1/calendar/fares`, `GET /v1/deals/feed`.
- Searches answer with **Server-Sent Events** (`progress`, `result`, `complete`).
- A hosted MCP server exists (`https://pointifytravels.com/mcp`, tools such as `search_flights` and `plan_group_trip`). It could later be offered to the `travel-planner-italy` agent.
- No official SDK; plain `fetch` works.
- No trains. Italian rail still needs the approach in the Itinerary skill `getting-around-italy`.

### How it would fit the Itinerary app

Follow the patterns already in the repo:

1. **A new function per use**, for example `netlify/functions/travel-flights.mjs` with `export const config = { path: "/api/travel-flights" }`, using `netlify/lib/http.mjs` for responses and `netlify/lib/env.mjs` for settings.
2. **Key in Netlify only:** `POINTIFY_API_KEY`, marked secret. Use a `pt_test_` key in Deploy Previews. See [03-netlify-free-plan-note.md](03-netlify-free-plan-note.md) about scopes on the Free plan.
3. **Require sign in.** The console functions use `requireRole` from `netlify/lib/guard.mjs` for `super_admin`. Travel search is a user feature, so require any signed in user. The site has no server side rate limit today, and a live key with 100 calls a day would run out quickly if anyone could call it.
4. **Stream or buffer within 60 seconds.** Pass the SSE stream through, or collect results and return JSON. Either way the function has 60 seconds.
5. **Credits:** every call uses Netlify Free plan credits as well as Pointify quota. Cache read only answers (deals, fare calendar) where possible.
6. **CSP:** no change needed, because the browser only calls the site's own `/api/` path.
7. **Record the decision** in Itinerary's `docs/decisions.md` before building, including whether flights and hotels belong in the app at all. The current app is about places and days, not booking.

## Sources

- TripIt API v1 documentation: https://tripit.github.io/api/doc/v1/
- TripIt help center, "TripIt Public API": https://help.tripit.com/en/support/solutions/articles/103000391296-tripit-public-api
- Pointify OpenAPI file (apis.io catalog): https://artifacts.apis.io/pointifytravels-com/openapi/pointifytravels-com-trip-planner-api-openapi.yml
- Pointify developers page: https://pointifytravels.com/developers
- Pointify developer docs: https://pointifytravels.com/developers/docs
- Pointify test mode: https://pointifytravels.com/developers/docs/test-mode
