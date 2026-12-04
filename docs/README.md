# Docs index

Research and design notes for the travel itinerary PWA. These files are the shared context for the team of expert agents that will build the app. Read them in order. Researched on Dec 4, 2026 from official docs; each file lists its sources.

| File | Topic | Read it if you work on |
|---|---|---|
| [00-product-brief.md](00-product-brief.md) | The problem, the user (Dani), MVP features, success measures | everything |
| [01-travel-apis.md](01-travel-apis.md) | TripIt, Pointify, and how our app pulls data from other APIs | provider adapters, flights and hotels, data model |
| [02-pwa-installability.md](02-pwa-installability.md) | Manifest, service worker, iPhone vs Android install, offline, when to use Capacitor | front end, PWA, offline |
| [03-architecture.md](03-architecture.md) | Static Netlify site plus Functions, limits, environment variables, Blobs, layout | anything server side or deploy related |
| [04-agent-console.md](04-agent-console.md) | Agent Console: listing agents, chat, proposals, approve to commit, security, long jobs | the console, Claude API, GitHub integration |
| [05-testing-accessibility.md](05-testing-accessibility.md) | Test layers, security tests, WCAG 2.2 checks, definition of done | every feature |

## Key findings in one minute

1. **TripIt is closed to new apps.** Its help center says the public API is "no longer available for new developer integrations". We cannot use it. We keep its object model as a reference.
2. **The Pointify "trip planner" endpoints are not public.** They belong to Pointify's own web app. Pointify's real public API (flights, hotels, cars, deals, trending) works with a key, **from the server only** (no CORS). Test keys are free but return sample data; live data needs a paid Pointify plan.
3. **Neither API covers our core need** (places, opening hours, walking routes). Choosing a places and routing provider is the next research task.
4. **A PWA is enough for the MVP.** Android installs it like an app (Chrome with Google services, Samsung Internet). iPhone installs it through Share > Add to Home Screen, with no install prompt we can trigger. Capacitor becomes worth it for the App Store, "Share to app" import, or background location.
5. **Netlify limits drive the console design:** 60 seconds for normal and streaming functions, 15 minutes for background functions (256 KB request body), Blobs eventually consistent unless you ask for strong reads.
6. **Agent Console security is enforced on the server:** own password gate (Netlify password protection is site wide and Pro only), fine-grained GitHub token for this one repository with Contents write only, a path allow list checked twice, Functions scoped secrets, rate limits and a daily spend cap.

## Decisions still open

- Places and routing provider (Google Places and Routes, or OpenStreetMap based options).
- Front end framework (Vite with TypeScript is assumed; React, Preact or plain web components).
- Commit agent changes straight to `main` (as requested) or to a branch with a pull request and Deploy Preview.
- Netlify plan: Pro unlocks environment variable scopes and site password options.
- Whether flights and hotels (Pointify) are in the MVP at all.
- Server side refusal fallbacks and prompt caching settings for the Claude API calls.

## Conventions for agents editing these docs

- Keep one topic per file and add new files to the table above.
- Cite the official source for every limit or number, with the date you checked it.
- Mark anything not verified as "not verified" instead of guessing.
