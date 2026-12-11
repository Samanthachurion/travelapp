# Expert roster: Trip Itinerary

The team of expert agents needed to design, build, test and deploy the Trip Itinerary app
(tripsg.netlify.app). The site owner can also chat with each of them on the **Agents** page (the Agent Console).

**The app today:** plain HTML, CSS and JavaScript with no build step, deployed on Netlify from `main`.
You add places anywhere in the world and the app finds them on a Google map, groups them by city and orders each
city's stops so each next stop is the closest one left. It suggests places as you type and can import
a pasted Google Maps list. Stops are saved in the browser. It uses the Google Maps JavaScript API,
Geocoding API and Places API (New), with the free Photon and Nominatim (OpenStreetMap) searches as
fallbacks.

## The team

15 agents: the 10 roles the project lead asked for, plus 5 added. Two of them (14, 15) prepare the owner's final-project expo pitch. Models and personalities are in `docs/agent-brains.md`.

| # | Agent | Name | Model | Role | Job |
|---|-------|------|-------|------|-----|
| 1 | `orchestrator` | **Giulia** | Opus | Required | Runs the team: turns requests into tasks, sends each to the right expert, merges their work and decides when it is ready to ship. |
| 2 | `meta-agent` | **Ada** | Sonnet | Required | Builds and improves the other agents and skills: writes their instructions, picks their tools and tunes them based on how their work turns out. |
| 3 | `software-architect` | **Vittorio** | Opus | Required | Owns the app's structure and data model (stops, cities, saved data in the browser) and keeps it simple, fast and free of a build step. |
| 4 | `maps-places-integration` | **Marco** | Sonnet | Required | Owns every place and map service: Google Maps JavaScript API, Geocoding and Places API (New), the free Photon and Nominatim searches, and the Google Maps list import. |
| 5 | `mobile-pwa` | **Nico** | Sonnet | Required | Makes the app work well on a phone while traveling: installable to the home screen, usable on a weak signal, and showing the saved trip offline. |
| 6 | `security` | **Bruno** | Opus | Required | Protects users and keys: restricts the Google key, keeps pasted text and notes from running as code, guards secrets and limits what goes to outside services. |
| 7 | `ui-designer-apple-liquid-glass` | **Sable** | Sonnet | Required | Gives the app an Apple-style Liquid Glass look: materials, color, type, icons and motion, in light and dark mode. |
| 8 | `ux-designer-apple-hig` | **Wren** | Sonnet | Required | Designs how the app works, following Apple's Human Interface Guidelines: adding and importing places, the trip list and map, empty states, errors and wording. |
| 9 | `qa-engineer` | **Tess** | Sonnet | Required | Tests every change in real browsers, with stand-ins for the map and place services, and blocks a release that breaks adding stops, grouping, ordering, import or the map. |
| 10 | `netlify-engineer` | **Dario** | Haiku | Required | Runs hosting on the Free plan: deploys from `main`, deploy previews, headers, rollbacks, environment variables and the site address the Google key allows. |
| 11 | `travel-planner` | **Chiara** | Sonnet | Added | Brings the traveler's view for trips anywhere in the world: realistic days per city, travel between cities, opening hours and sights to book ahead. |
| 12 | `supabase-auth-engineer` | **Livia** | Opus | Added | Owns sign-in with Supabase Auth, the profiles table and roles, Row Level Security, and the token and role check every server function runs. |
| 13 | `agent-console-engineer` | **Enzo** | Opus | Added | Owns the Agent Console: the Agents page, the Netlify Functions that chat with each agent through the Claude API, proposals shown as diffs, and commits to GitHub on Approve. |
| 14 | `marketing-strategist` | **Valentina** | Sonnet | Added | Positioning, personas, the problem and value proposition, sourced competitor comparison, near-zero-budget growth, English and Spanish messaging and the pitch story. Writes in `docs/pitch/`. |
| 15 | `sales-and-monetization` | **Luca** | Sonnet | Added | Business model and pricing (freemium Pro, affiliate, B2B white-label, labeled sponsored ideas), unit economics and break-even, simple projections with stated assumptions, and pitch Q&A. Writes in `docs/pitch/`. |

### Why the added roles

- **`travel-planner`:** an itinerary app needs someone who knows how trips are planned, not only how apps are built. Chiara decides what a good day in a city looks like, how long to stay in each place, which sights need tickets booked ahead and how to get between cities, in any country. The other roles turn that into features.
- **`supabase-auth-engineer`:** the app has sign-in and a `super_admin` role that guards the Agent Console. Auth mistakes are silent and costly, so it has its own owner on Opus, and `security` reviews every change.
- **`agent-console-engineer`:** the console calls the Claude API and commits to GitHub with a token. That is server code with real keys, so it has its own owner on Opus, and `security` reviews every change.
- **`marketing-strategist`:** the owner must show a professor the problem the app solves in a 7-minute expo. Valentina keeps the problem, audience, competitor facts and story tied to what the app really does (`README.md`) and to sources.
- **`sales-and-monetization`:** the same pitch must show the app can make money. Luca keeps every number labeled (fact, estimate, assumption) so no invented figure reaches a slide. Neither agent changes app code.

### Considered and not added

| Possible role | Why not |
|---|---|
| Accessibility specialist | Covered by the shared `accessibility` skill: Wren designs for it, Sable checks contrast on glass, Tess tests it. |
| Backend or database engineer | The app is static and keeps trips in the browser. The only server code is the console's functions (Enzo) and the profiles table (Livia). |
| Translator or content writer | The app has English and Spanish strings in `i18n.js`. Wren owns the wording through `clear-writing`; Spanish is the owner's native language. |
| Travel API expert (TripIt, Pointify) | TripIt is closed to new developers and Pointify's trip planner is not public (`docs/research/01-travel-apis.md`). If Pointify's flight search is ever added, Marco and Enzo cover it. |
| DevOps or CI engineer | Netlify deploys from `main` with no build step. Dario and Tess cover deploys and checks. |
| Native mobile developer (Capacitor) | The app stays a PWA for now (`docs/research/02-pwa-plan.md`). Add one only if an App Store listing or "Share to Itinerary" becomes a goal. |

## Skills, and which agents share them

Checked on Dec 11, 2026: every agent's `skills:` list in `.claude/agents/` matches this table (34 skills).


| Skill | What it covers | Agents |
|-------|----------------|--------|
| Team planning and task routing | Breaking requests into tasks, picking the owner, sequencing work, judging when it's done | `orchestrator`, `meta-agent` |
| Agent design and evaluation | Writing agent instructions, choosing tools, testing agents on sample tasks and improving them | `meta-agent`, `orchestrator` |
| Plain HTML, CSS and JavaScript (no build) | Modern browser JavaScript, the DOM, CSS layout, no frameworks or bundlers | `software-architect`, `maps-places-integration`, `mobile-pwa`, `security`, `ui-designer-apple-liquid-glass`, `qa-engineer`, `supabase-auth-engineer`, `agent-console-engineer` |
| App structure and browser storage | The data model for stops, saving in `localStorage`, moving old saved data forward safely | `software-architect`, `mobile-pwa`, `security`, `supabase-auth-engineer` |
| Google Maps Platform | Maps JavaScript API, Geocoding, Places API (New), markers and route lines, quotas, billing, API key setup | `maps-places-integration`, `software-architect`, `security`, `netlify-engineer` |
| Free place searches | Photon and Nominatim: worldwide results, usage rules, rate limits, fallbacks when Google isn't available | `maps-places-integration`, `qa-engineer` |
| Map maths and stop ordering | Distance between points, nearest-next-stop ordering, grouping stops by city | `software-architect`, `maps-places-integration`, `qa-engineer` |
| Places and addresses | Local and English names (Roma and Rome), regions and towns, how addresses are written in different countries, same city names in different countries | `maps-places-integration`, `travel-planner`, `ux-designer-apple-hig`, `qa-engineer` |
| Trip planning | How many days per city, the order of cities, day trips, a realistic number of stops per day, holidays and seasons, in any country | `travel-planner`, `ux-designer-apple-hig`, `orchestrator` |
| Getting around | Trains, buses, flights and ferries between cities, metro and walking in cities, driving rules and limited-traffic zones, airports, in any country | `travel-planner`, `maps-places-integration` |
| Sights, hours and bookings | Opening hours and closing days, timed tickets to book ahead (for example the Vatican Museums, the Alhambra, Machu Picchu), entry rules and dress codes at religious sites | `travel-planner`, `maps-places-integration`, `qa-engineer` |
| Reading pasted text safely | Parsing a copied Google Maps list (names, ratings, notes, addresses) without trusting its contents | `maps-places-integration`, `security`, `qa-engineer` |
| Web security | Escaping text before showing it, Content Security Policy, restricting the Google key to the site, privacy of what goes to outside services | `security`, `software-architect`, `netlify-engineer`, `qa-engineer`, `supabase-auth-engineer`, `agent-console-engineer` |
| Installable and offline web apps | Web app manifest, service worker, offline trip view, staying within Google's rules on storing map data | `mobile-pwa`, `maps-places-integration`, `security`, `netlify-engineer` |
| Mobile layout and touch | Small screens, safe areas, touch targets, keyboard and suggestion list on phones | `mobile-pwa`, `ui-designer-apple-liquid-glass`, `ux-designer-apple-hig`, `qa-engineer` |
| Apple Human Interface Guidelines | Navigation, lists, forms, empty and error states, clear in-app wording | `ux-designer-apple-hig`, `ui-designer-apple-liquid-glass`, `mobile-pwa` |
| Liquid Glass visual design | Glass materials, color, type, icons, motion, light and dark mode, contrast on glass | `ui-designer-apple-liquid-glass`, `ux-designer-apple-hig` |
| Accessibility | WCAG 2.2, screen readers (VoiceOver), keyboard use, color contrast, reduced motion | `ux-designer-apple-hig`, `ui-designer-apple-liquid-glass`, `qa-engineer`, `mobile-pwa` |
| Browser testing | Playwright tests with stand-ins for Google and the free searches, phone and desktop sizes, screenshots | `qa-engineer`, `maps-places-integration`, `netlify-engineer`, `supabase-auth-engineer`, `agent-console-engineer` |
| Performance and cost | Fast first load, loading Google's script without blocking, limiting paid place lookups, especially during imports | `software-architect`, `maps-places-integration`, `mobile-pwa` |
| Netlify hosting | Git deploys from `main`, deploy previews, `_headers` and redirects, rollbacks, custom domain, Netlify Functions settings | `netlify-engineer`, `security`, `mobile-pwa`, `agent-console-engineer` |
| Git and releases | Small clear commits, undoing changes with new commits instead of rewriting history, pushing to `main` | `orchestrator`, `netlify-engineer`, `software-architect` |
| Code review | Checking changes for bugs, security problems and needless complexity before they ship | `software-architect`, `security`, `qa-engineer`, `meta-agent`, `supabase-auth-engineer`, `agent-console-engineer` |
| Clear writing | README, in-app help and messages in plain language | `ux-designer-apple-hig`, `orchestrator`, `meta-agent`, `marketing-strategist`, `sales-and-monetization` |
| Supabase Auth and sessions | Email and password sign-in, password reset, Continue with Google, supabase-js sessions, publishable vs secret keys, verifying tokens on a server | `supabase-auth-engineer`, `security`, `software-architect`, `qa-engineer`, `agent-console-engineer` |
| Supabase Row Level Security | Grants and policies, the profiles table and sign-up trigger, locking the role column, testing policies | `supabase-auth-engineer`, `security` |
| Claude Messages API | Model IDs, headers and API version, tool use and strict tools, effort, max_tokens, stop reasons, prompt caching, fitting in 60 seconds | `agent-console-engineer` |
| GitHub commits API | Reading files and committing several files at once with a fine-grained token: contents and Git database endpoints, base SHA checks, no force updates | `agent-console-engineer` |
| Positioning and messaging | Problem statement, personas, value proposition, sourced competitor table, English and Spanish messages; only real features | `marketing-strategist` |
| Growth on a small budget | Short video, Reddit, university and Latin American travel groups, city pages for search; channel rules to check, no invented results | `marketing-strategist` |
| Pitch storytelling | 7-minute expo arc, slide timings, demo script, speaker notes in English and Spanish | `marketing-strategist` |
| Business model and pricing | Freemium Pro, affiliate, B2B white-label, labeled sponsored ideas; programs to verify; pricing method | `sales-and-monetization` |
| Unit economics | Cost per user from Google Maps, Supabase and Netlify limits, break-even, low/base/high cases | `sales-and-monetization` |
| Pitch Q&A and objections | Honest 20-second answers to a professor's questions, with evidence and the next test | `sales-and-monetization` |

## Where the team lives

Each agent above is a Claude Code project subagent in `.claude/agents/<agent>.md`, and each skill
is a project skill in `.claude/skills/<skill>/SKILL.md`. Each agent's `skills:` list matches its
rows in the table above. Skill folder names:

| Skill | Folder |
|-------|--------|
| Team planning and task routing | `team-planning-and-routing` |
| Agent design and evaluation | `agent-design-and-evaluation` |
| Plain HTML, CSS and JavaScript (no build) | `vanilla-web-development` |
| App structure and browser storage | `app-structure-and-storage` |
| Google Maps Platform | `google-maps-platform` |
| Free place searches | `free-place-searches` |
| Map maths and stop ordering | `map-maths-and-stop-ordering` |
| Places and addresses | `places-and-addresses` |
| Trip planning | `trip-planning` |
| Getting around | `getting-around` |
| Sights, hours and bookings | `sights-hours-and-bookings` |
| Reading pasted text safely | `parsing-pasted-text` |
| Web security | `web-security` |
| Installable and offline web apps | `installable-offline-web-apps` |
| Mobile layout and touch | `mobile-layout-and-touch` |
| Apple Human Interface Guidelines | `apple-human-interface-guidelines` |
| Liquid Glass visual design | `liquid-glass-visual-design` |
| Accessibility | `accessibility` |
| Browser testing | `browser-testing` |
| Performance and cost | `performance-and-cost` |
| Netlify hosting | `netlify-hosting` |
| Git and releases | `git-and-releases` |
| Code review | `reviewing-changes` (named so it doesn't clash with Claude Code's built-in `/code-review`) |
| Clear writing | `clear-writing` |
| Supabase Auth and sessions | `supabase-auth-and-sessions` |
| Supabase Row Level Security | `supabase-row-level-security` |
| Claude Messages API | `claude-api-messages` |
| GitHub commits API | `github-commits-api` |
| Positioning and messaging | `positioning-and-messaging` |
| Growth on a small budget | `growth-on-a-small-budget` |
| Pitch storytelling | `pitch-storytelling` |
| Business model and pricing | `business-model-and-pricing` |
| Unit economics | `unit-economics` |
| Pitch Q&A and objections | `pitch-qa-and-objections` |

## 2026-12-04: worldwide

The app now plans trips anywhere in the world, not only Italy, and is called **Trip Itinerary**. Renamed: agent
`travel-planner-italy` → `travel-planner`; skills `italy-trip-planning` → `trip-planning`, `getting-around-italy` →
`getting-around`, `italian-places-and-addresses` → `places-and-addresses`. `sights-hours-and-bookings` keeps its name and
now covers any country. Italy stays as a worked example in `knowledge/travel-planner/`.
