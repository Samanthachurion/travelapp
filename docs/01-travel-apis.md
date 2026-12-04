# 01. Travel APIs: TripIt, Pointify, and how our app uses other APIs

Researched Dec 4, 2026 from the official pages listed under Sources.

## Summary

| API | Can we use it? | What it gives us | What it does not give us |
|---|---|---|---|
| TripIt API v1 | **No, not for a new app.** TripIt closed the public API to new developer integrations. | Nothing we can get credentials for | n/a |
| Pointify trip planner (`/api/trips/plan`) | **No.** It is a first party endpoint of Pointify's own web app, not part of its public API. | n/a | n/a |
| Pointify public API (`https://api.pointifytravels.com/v1/`) | **Yes, with a key, from our server only.** | Flights, award seats, hotels, cars, cruises, fare calendars, deals, trending routes, points data | Places, opening hours, walking routes, neighborhood grouping |

The core of our product (places, opening hours, distances, routing) is **not covered by either API**. We still need a places and routing provider. That choice is an open question for the team (see the end of this file).

## TripIt

### What the docs say

- The v1 API covers trips and travel objects: air, activity, car, cruise, directions, lodging, map, note, rail, restaurant, transport, weather (read only), and more. Methods are `get`, `list`, `create`, `replace` and `delete`, with `format=json` recommended over the XML default.
- `list/trip` and `list/object` support filters such as `past`, `traveler`, `modified_since`, `include_objects` and `type`, with pagination (`page_num`, `page_size`; defaults 5 trips or 25 objects per page).
- Authentication is **OAuth 1.0a** with HMAC-SHA1 signatures and a consumer key and secret you get by registering an app. A simpler Basic auth mode exists but is off by default per account and only for testing.

### Why we cannot use it

TripIt's help center article "TripIt Public API" says: "The TripIt public API is no longer available for new developer integrations. Existing API connections will continue to function normally." We do not have an existing connection, so we cannot get a consumer key.

### What to do instead

- Keep TripIt's object list as a **reference for our own data model** (trip, lodging, transport, activity, restaurant, note). It is a good, proven shape.
- Offer **import from a calendar file (ICS)** and from pasted confirmation text later. Many users can export their trips to a calendar. We have not verified TripIt's calendar export for this project; check it before promising it in the UI.

## Pointify

### The OpenAPI file we were given

The file at `artifacts.apis.io/.../pointifytravels-com-trip-planner-api-openapi.yml` describes two endpoints:

- `POST /api/trips/plan` with `prompt`, `home_city` (default `JFK`) and `user_preferences`
- `POST /api/trips/plan/refine` with `prompt` and `current_plan`

Both responses are untyped (`schema: {}`). The file itself says: "Requests without an API key are allowed for first-party web-app access." apis.io is a third party catalog, not Pointify.

Pointify's own developer docs say: "Only the endpoints in the reference are reachable with a key. Anything else returns `endpoint_not_in_public_api`." The trip planner is not in that reference. So these endpoints belong to Pointify's own website. Calling them from our server without a key would mean using a private endpoint of another company's product. **Do not build on them.**

### The public API we can use

From `pointifytravels.com/developers` and `/developers/docs`:

- Base URL `https://api.pointifytravels.com/v1/`, header `Authorization: Bearer <key>`.
- **Server only.** "It does not allow browser (CORS) requests, so never put a key in front-end code." This fits our design: the browser calls our Netlify Function, the function calls Pointify.
- **Keys:** `pt_test_` keys are free on every plan, never count toward a quota, are limited to 60 requests a minute, and return **sample data in the live shape** (some deals and points endpoints return real data). `pt_live_` keys need a paid Pointify plan. Live calls per day: Pro 100, Business 1,000, Developer 10,000, Enterprise unlimited.
- Every keyed response has a `Pointify-Mode: test` or `live` header. Dates are `YYYY-MM-DD` and cannot be in the past.
- 23 endpoints. The useful ones for us:
  - `POST /v1/search` (flights), `POST /v1/search/multi-city`
  - `POST /v1/hotels/search`, `POST /v1/cars/search`
  - `GET /v1/calendar/fares` (cheapest fare per day)
  - `GET /v1/deals/feed`, `GET /v1/trending`
- Search endpoints answer with **Server-Sent Events** (`progress`, `result`, `complete`) as each source replies.
- There is also a hosted MCP server (`https://pointifytravels.com/mcp`) with tools such as `search_flights` and `plan_group_trip`. Useful later if our Agent Console agents need live travel data.
- No official SDK. Plain `fetch` works.

So the API is "free" for building and testing, but real prices need a paid Pointify plan. Budget for that before launch.

## How our app uses other APIs ("our app is the hub")

Our itinerary is the source of truth. Other APIs are **providers** that add data to it. Rules for the team:

1. **Every provider call goes through a Netlify Function.** Keys stay in Netlify environment variables scoped to Functions. The browser never sees a provider key or URL with a key.
2. **One adapter per provider** in `netlify/functions/_lib/providers/<name>.ts`, each implementing a small interface (for example `searchFlights`, `searchHotels`, `getPlaceDetails`). The UI only knows our own types.
3. **Normalize into our data model** (trip, day, stop, place, lodging, transport). Keep the provider name and provider ID on each record so we can refresh it later.
4. **Stream when the provider streams.** For Pointify searches, pass the SSE stream through the function to the browser. Netlify streamed responses can run up to 60 seconds and 20 MB (see [03-architecture.md](03-architecture.md)).
5. **Cache read only answers** (deals, trending) in Netlify Blobs or with cache headers to save quota. Never cache user specific results in a shared cache.
6. **Feature flag each provider** so the app still works if one is down or out of quota, and so we can switch `pt_test_` to `pt_live_` with only an environment variable change.

## Open questions for the team

- **Places and routing provider.** We need place search, place details with opening hours, travel times and walking routes. Candidates to research next: Google Places API and Routes API, or open data options (OpenStreetMap with Nominatim or Overpass for places and `opening_hours` tags, plus a routing engine such as OSRM or a hosted service). Compare price, terms (storage and display rules), coverage of opening hours, and rate limits. This research was not part of this round.
- Do we need flights and hotels in the MVP at all, or is the MVP only places and days? The avatar's main pain is places, hours and routing, not booking.
- Pointify plan and budget for live keys if we show real prices.

## Sources

- TripIt API v1 documentation: https://tripit.github.io/api/doc/v1/
- TripIt help center, "TripIt Public API": https://help.tripit.com/en/support/solutions/articles/103000391296-tripit-public-api
- Pointify OpenAPI file (apis.io catalog): https://artifacts.apis.io/pointifytravels-com/openapi/pointifytravels-com-trip-planner-api-openapi.yml
- Pointify developers page: https://pointifytravels.com/developers
- Pointify developer docs: https://pointifytravels.com/developers/docs
- Pointify test mode: https://pointifytravels.com/developers/docs/test-mode
