# Docs index

These notes add to the **Italy Itinerary** app:

- Live site: https://itineraryit.netlify.app (Netlify project `itineraryit`)
- Code and its own docs: https://github.com/Samanthachurion/Itinerary (`README.md`, `CLAUDE.md`, `docs/decisions.md`, `docs/security.md`, `knowledge/`)

That repository is the source of truth for the app, the agent team and the Agent Console. This folder holds only research that the Itinerary repo does not have yet. Researched Dec 4, 2026 from official docs; each file lists its sources.

| File | Topic | Owner agent in Itinerary |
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

## Moving these into the Itinerary repo

When a session has push access to `Samanthachurion/Itinerary`, copy each finding into that repo's own structure: a dated entry in `docs/decisions.md` for each decision, and the reference material under `knowledge/<agent>/docs/`. Then this folder can point to it or be removed.
