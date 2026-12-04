# Research notes

Research for the **Italy Itinerary** app, done on Dec 4, 2026 from official docs (each file lists its sources). It was written while the code still lived in `Samanthachurion/Itinerary` and deployed to the `itineraryit` project. The app has since moved into this repository and deploys to https://tripsg.netlify.app (Netlify project `tripsg`). Where a note says "Itinerary's `docs/...`", read it as this repository's `docs/...`.

| File | Topic | Owner agent |
|---|---|---|
| [01-travel-apis.md](01-travel-apis.md) | TripIt and Pointify: what we can and cannot use, and how it would fit the app | `maps-places-integration`, `netlify-engineer`, `security` |
| [02-pwa-plan.md](02-pwa-plan.md) | Making the app installable and usable offline, iPhone vs Android, when to use Capacitor | `mobile-pwa`, `netlify-engineer`, `qa-engineer` |
| [03-netlify-free-plan-note.md](03-netlify-free-plan-note.md) | What the Free plan does not include, and one correction for Itinerary's `docs/security.md` | `netlify-engineer`, `security` |

## Key findings

1. **TripIt is closed to new apps.** Its help center says the public API is "no longer available for new developer integrations." We can't use it.
2. **The Pointify "trip planner" endpoints are not public.** They belong to Pointify's own web app. Pointify's public API (flights, hotels, cars, deals, trending) works with a key, from a Netlify Function only. Test keys are free but return sample data; live data needs a paid Pointify plan.
3. **The app is not installable yet.** It has no web app manifest and no service worker. Trips are already saved in `localStorage`, so offline viewing is mostly a matter of caching the app files.
4. **Environment variable scopes are a Pro feature.** On the Free plan the Claude key and GitHub token are not limited to Functions, unlike what Itinerary's `docs/security.md` says. The risk is low today because the site has no build step.
5. **The console's keys and token aren't set up yet** (checked Dec 4, 2026). The Netlify project has no environment variables, there is no GitHub token, and `main` has no protection. The setup order is in [03](03-netlify-free-plan-note.md#setup-order).

## Already applied

- The `docs/security.md` wording about secrets and scopes (from [03](03-netlify-free-plan-note.md)).
- A decision that any build step needs a security review first (`docs/decisions.md`, 2026-12-04).
