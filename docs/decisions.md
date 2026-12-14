# Decisions

Project decisions for the Trip Itinerary app. Each one has the date, what was decided and why.
Agents follow these unless a newer decision replaces them.

The original decisions were made for a weather app. They are recorded here in the form that
applies to this app.

## 2026-11-29: No server proxy for Google Maps lists. Link out to Google Maps instead.

- **Decision:** The app does not run a server helper (such as a Netlify Function) that reads
  Google Maps shared lists or other Google pages for it. To bring in a saved list, the user copies
  it in Google Maps and pastes it into **Import a Google Maps list**. To see a place's details,
  reviews or opening hours, the app links out to Google Maps.
- **Why:** Google has no official way for other sites to read saved lists. A proxy would depend
  on Google pages that are not meant for other apps, could break without warning, and would add a
  server to look after. *(Originally: "No rip-current proxy. Link out to the National Weather
  Service instead.")*

## 2026-11-29: Approved changes go straight to `main`

- **Decision:** Once a change passes QA, it is committed and pushed straight to `main`, without a
  pull request. Netlify deploys `main` to tripsg.netlify.app.
- **How:** Small, clear commits. Undo a change with a new revert commit. Never rewrite or
  force-push `main`. The orchestrator makes the commit after `qa-engineer` passes it.

## 2026-11-29: Stay on the Netlify Free plan for now

- **Decision:** The site stays on Netlify's Free plan.
- **What this means:** Keep the app a static site with no build step, and avoid features that
  need a paid plan or use up the Free plan's monthly limits (for example heavy Netlify Functions
  use). `netlify-engineer` checks Netlify's current plan limits before adding anything server-side.
- **Changed 2026-11-29:** the Agent Console adds three Netlify Functions (see "Agent Console" below). The app
  itself is still static with no build step; the Free plan still applies.

## 2026-11-29: Use a fine-grained personal access token if a GitHub token is ever needed

- **Decision:** If the app or its tools ever need to write to GitHub, use a **fine-grained**
  personal access token. Limit it to the `Samanthachurion/travelapp` repository with only the
  permissions needed (for commits: *Contents: Read and write*), give it an expiry date, and keep it
  in Netlify's environment variables, never in the code.
- **Today (2026-11-29):** used by the Agent Console's commit function as the Netlify variable `GITHUB_TOKEN`.
  Steps to create it: `guide/index.html`, step 6.

## 2026-11-29: Travel buddies get a link to a copy of the trip

- **Decision:** The app is for the user and their travel buddies. Sharing is a link that carries the
  whole trip; opening it gives the recipient their own copy. No shared live trip and no server.
- **Why:** Works on the static site and the Netlify Free plan, and keeps every person's edits separate.
  A live shared trip would need Netlify Functions and storage (see the Netlify engineer's notes).
- **Built 2026-12-14 (Vittorio):** **Share trip** in the trip bar (a round icon under Edit trip, so the name keeps its width) and on each
  card with places. Phones: the share sheet; elsewhere the clipboard ("Link copied..."); if both fail, the link in a selected read-only field.
  - **Format:** `https://<site>/#share=z.<base64url(deflate-raw(JSON))>` (`CompressionStream`), or `j.<base64url(JSON)>` where the
    browser can't compress. The JSON has `v: 1`; a higher `v` says "made with a newer version". Code: `share.js` (`Share.link`,
    `Share.read`), `Store.importTrip`. A 57-stop Italy trip (long names, full addresses, place ids, notes, days, budget) is **5,834
    characters**; place ids are most of it, since they don't compress. An address equal to `formatted` is sent once; coordinates to 6 decimals.
  - **Carries:** name, dates, start and end city, city order, days, places to stay, budget (a stop's price follows the stop), and per stop:
    name, note, address, formatted, city, country, area, lat, lng, placeId, source, wikidata, day, time, keepDay, must, ticket, and
    `located` for Google stops (the copy refreshes coordinates on the original's 30-day clock, not a new one). **Not:** ids, times,
    interests and hidden ideas (2026-12-09: one person's taste), To do, dismissed suggestions, anything about the account.
  - **Opening:** strict check of the untrusted link (shape, types, at most 500 stops, string lengths, lat and lng ranges, real dates,
    at most 400,000 characters, unpacked at most 1.5 MB; unknown keys dropped), then a prompt: Add to My trips or Not now. Add saves a
    NEW trip (new trip and stop ids; never overwrites), then Store cleans it again as for storage; signed in, sync uploads it. The hash is
    removed (`history.replaceState`) after Add, Not now or an error. A broken link: "This share link is damaged or incomplete.", nothing saved.
  - **Privacy:** the trip is only in the hash, which browsers never send to a server (not Netlify, not `sw.js`). It is a **snapshot,
    not a live trip**: later changes need a new link. Anyone who has the link can read the trip, so the README says so.
  - Test: `knowledge/software-architect/examples/14-share-trip.mjs`.
- **Security (Bruno, 2026-12-14):** the Add prompt focuses **Not now**, so a page that opens the app on a share link cannot add a trip with one stray Enter. Share links carry Google coordinates and addresses into chat histories; accepted for friends sharing one trip, and the copy refreshes them on its original 30-day clock when a key is present.

## 2026-11-29: Spanish and English, matching the phone's language

- **Decision:** The interface is available in Spanish and English with a switch. It starts in the
  device's language (Spanish if the phone is in Spanish, otherwise English) and remembers the user's choice.

## 2026-11-29: Split app.js into i18n.js and store.js before adding Spanish

- **Decision:** The words the app shows live in `i18n.js` and are read with `t(key)`. Everything saved
  in the browser goes through `Store` in `store.js`; nothing else touches `localStorage`. `index.html`
  loads `config.js`, `i18n.js`, `store.js`, `app.js` as plain `<script>` tags (no modules, no build step).
  The split itself changed no behaviour, storage format or keys. The one fix: saved data that isn't a
  list now loads as an empty trip instead of breaking the page, and the saved text is not deleted.
- **Why:** Proposed by `software-architect` and approved by the user. Spanish needs one place for all
  the text, and checking saved stops and versioned migrations need one place for saved data.
- **Next:** (done 2026-12-11, see "Language switch" below) text in `index.html` moves into `i18n.js` when the language switch is built.

## 2026-11-29: Optional sign-in with Supabase Auth

- **Decision:** People can ~~create an account and~~ sign in with email and password (~~sign up,~~ sign in, sign out,
  forgot password; sign-up removed from the app on 2026-12-11, see "No create-account option") or **Continue with Google** (`signInWithOAuth({ provider: 'google' })`), through Supabase Auth.
- **Signed out stays the default.** The app works exactly as before without signing in, and the trip stays saved
  in this browser (`localStorage`) either way. ~~Signing in doesn't copy the trip anywhere yet.~~ (Replaced on
  2026-12-10 by "Trips sync to the account".) If `config.js` has no Supabase settings, no sign-in code is loaded at all.
- **Why:** The user asked for accounts and an admin role. Optional sign-in adds that without breaking the
  quick, no-account use on a phone in Italy.
- **Text and storage:** sign-in text lives in `i18n.js` (keys starting with `auth`). One exception to "only
  `Store` touches `localStorage`": supabase-js saves its own session under `sb-<project-ref>-auth-token`.
- **Owner:** `supabase-auth-engineer` (Livia), reviewed by `security`. Setup steps: `docs/setup-supabase-auth.md`.

## 2026-11-29: Only the Supabase project URL and publishable key; never the secret key

- **Decision:** The app and the repo use only the Supabase **project URL** and the **publishable key**
  (`sb_publishable_...`, or the legacy `anon` key). The **secret** / `service_role` key is never used:
  not in `config.js`, not in the repo, not in Netlify environment variables, not in Netlify Functions.
- **Why:** The publishable key is safe in a web page because Row Level Security limits what it reaches. The
  secret key bypasses Row Level Security, so anyone who saw it would own the database. `auth.js` refuses to
  start if it is given a secret key.

## 2026-11-29: Roles live in `public.profiles`; only `super_admin` may use admin features

- **Decision:** Every account has a row in `public.profiles` (created by a trigger on sign-up) with
  `role` = `user` (default) or `super_admin`. Row Level Security lets people read only their own row and change
  only their display name; nobody can change a role from the app. `super_admin` is granted only by hand in the
  Supabase SQL Editor. SQL: `supabase/migrations/20261129120000_profiles.sql`.
- **Binding rule for admin features:** Any admin page or action (for example an Agents page, chatting with
  agents, or approving changes, as in the user's other app) is open **only to `super_admin`**. Hiding a button in
  the browser is cosmetic; the real check is in the database (RLS) or on the server.
- **Today (2026-11-29):** the **Agents** page (Agent Console) is the first admin feature. Its link shows only for
  `super_admin`, and every function behind it checks the role on every request.

## 2026-11-29: Every Netlify Function checks the Supabase token and role on every request

- **Decision:** If this app ever adds Netlify Functions, each one, on **every** request: reads
  `Authorization: Bearer <access token>`, verifies it with the Supabase Auth server (`GET /auth/v1/user`, which
  is what `getUser(token)` does; or `getClaims`), reads the caller's role from `public.profiles` as that user
  (publishable key, so RLS applies), allows only the roles the action needs (`super_admin` for admin actions),
  and refuses if Supabase can't be reached. Never trust a role sent by the browser or found in `user_metadata`.
- **Reference code:** `knowledge/supabase-auth-engineer/examples/03-function-guard.mjs` (tested).
- **Today (2026-11-29):** `netlify/lib/guard.mjs` does this for all three Agent Console functions.

## 2026-11-29: Load supabase-js from a vendored, pinned file

- **Decision:** The official browser build of supabase-js 2.119.2 is copied into `vendor/supabase-js/` (with
  its MIT license, version and SHA-256 in the README there) and loaded by `auth.js` only when Supabase is set up.
  No npm install, no build step, no third-party script host.
- **Why:** A copy we serve ourselves can't change under us or be swapped by a CDN, keeps `script-src 'self'` in the
  Content Security Policy, and keeps the site static. The cost: about 220 KB, downloaded only when sign-in is
  set up; updating is a manual, reviewed copy (steps in `vendor/supabase-js/README.md`).
- **Content Security Policy:** when `_headers` is added, `connect-src` must include the Supabase host (since 2026-12-10 the
  project's own host, `https://pwlxdrfeavcdtpvilsbj.supabase.co`, not `https://*.supabase.co`). See `docs/security.md`.

## 2026-11-29: Sign-in doesn't change "stay static, Free plan"

- **Decision:** Supabase Auth runs on Supabase, called straight from the browser. The site stays static on
  Netlify's Free plan with no build step. Supabase's own plan and limits are the user's choice
  in their Supabase account. (Since 2026-11-29 the Agent Console adds functions; sign-in itself needs none.)

## 2026-11-29: An admin-only Agent Console, with Netlify Functions

- **Decision:** The site gets an **Agents** page (`agents.html`, `console.js`) where a `super_admin` sees every agent in
  `.claude/agents/` (name, model, personality, knowledge) and chats with any of them. Three Netlify Functions do the
  server work: `GET /api/agents`, `POST /api/agent-chat`, `POST /api/agent-commit` (`netlify/functions/`, shared code in
  `netlify/lib/`). This replaces "stay static" for these three endpoints only; every other page is still static, and
  there is still no build step (`netlify.toml` has an empty build command).
- **Why:** The user asked for it (2026-11-29). Chatting with Claude and committing to GitHub need secrets that can't be in
  the browser, so they must run on a server.
- **Free plan limits** (from `knowledge/netlify-engineer/docs/`): 300 credits a month for deploys, compute, bandwidth and
  requests; **a 60-second limit on synchronous functions**; and at the limit **every project on the account pauses**
  until the next month (the user's other app shares it). So: the console is for one admin, each chat message is one
  function call, each Approve is one production deploy, and the setup guide tells the user to watch **Usage**.
- **Fitting in 60 seconds:** each message allows at most 6 model calls (tool rounds), `max_tokens` 4000 and effort `low`
  by default (`CONSOLE_MAX_TOKENS`, `CONSOLE_EFFORT`), no new model call after 34 s and a hard abort at 52 s. Answers are
  not streamed yet: the local build marks functions as streaming-capable, but the 60-second limit applies either way and
  the official Netlify docs couldn't be read from the build sandbox to confirm streaming limits. Revisit if answers are
  often cut off.
- **Each agent is itself:** its system prompt is its own `.claude/agents/<name>.md` body, the skills it preloads and the
  files in `knowledge/<name>/` (capped at 140 KB), on the model in its file. `netlify.toml` bundles those files with
  `included_files` (checked with `netlify build --offline`: they sit next to the bundled function). A generated JSON
  manifest was not needed, which keeps the repo free of a build step.
- **Models:** `opus`, `sonnet`, `haiku` map to Claude API IDs in `netlify/lib/agent-models.json`, taken from
  https://platform.claude.com/docs/en/models/overview on 2026-11-29 (`claude-opus-5-5`, `claude-sonnet-5-5`,
  `claude-haiku-5-5`). Override with `MODEL_OPUS` / `MODEL_SONNET` / `MODEL_HAIKU`. Owner: `agent-console-engineer`.
- **Secrets:** `ANTHROPIC_API_KEY` and `GITHUB_TOKEN` only in Netlify environment variables (secret, Functions scope).
  Supabase: only the URL and publishable key, as before. Never the secret key.

## 2026-11-29: Agents propose; only the owner's Approve commits

- **Decision:** An agent can read repo files on GitHub and propose changes through a strict tool (`propose_changes`:
  exact find-and-replace edits, whole-file writes or deletes). The server applies them to the current files, and the
  page shows a line diff. Nothing is committed until the owner clicks **Approve and commit**. The commit goes straight
  to `main` through the GitHub Git database API (one commit for all files, `force: false`), and Netlify redeploys.
- **Safety (reviewed against `docs/security.md`):** the proposal is sealed with an HMAC (key: `PROPOSAL_SIGNING_SECRET`, or
  derived from the GitHub token) and expires after 30 minutes; at Approve the server checks the token and `super_admin`
  again, that the same person asked for it, every path and the content again, and that no file changed on GitHub since
  the diff (base blob SHAs). Never: `.env`, `.git`, `.github`, `vendor/`, hidden files, key files, files outside the repo,
  non-Markdown files in `.claude/`, content that looks like a secret, or new hidden text-direction characters.
  `netlify.toml`, `_headers`, `_redirects`, `netlify/`, `config.js`, `auth.js`, `supabase/`, `.claude/`, `agents.html`,
  `console.js`, `i18n.js`, `sw.js` and dependency files (`package.json`, `requirements.txt`, ...) need an extra tick
  ("I've read the changes to the sensitive files"). Security review 2026-11-29 added the last group.
- **Commit messages:** the agent's subject and summary, then "Proposed in the Agent Console by <Name> (<agent>);
  approved there by a super_admin." and a proposal ID. No email (the history may be public) and no model name.
- **Undo:** revert the commit (`git revert`), never force-push.

## 2026-11-29: How it works, Resources and a Setup guide at /guide/

- **Decision:** Three plain pages with links in the header of every page: **How it works** (`how-it-works.html`),
  **Resources** (`resources.html`: the GitHub repo, the live site, https://mcp-api.netlify.app/, the setup guide and every
  official doc the project relies on) and the **Setup guide** at `/guide/` (`guide/index.html`).
- **Why /guide/ is here:** the user named "the step-by-step guide at /guide/". No such page existed in this repo, and
  neither mcp-api.netlify.app nor the live site could be opened from the build sandbox to check whether it meant a page
  elsewhere, so the guide was written here. https://mcp-api.netlify.app/ is linked as given.
- **Update (2026-12-10):** the owner had Resources and How it works brought up to date with every current feature;
  the https://mcp-api.netlify.app/ link was removed from Resources because it isn't part of this app.

See `docs/personalization.md` for all of the user's preferences.

## 2026-11-29: No two-factor requirement for super_admin (for now)

- **Decision:** The super_admin signs in with a password (or Google); two-factor sign-in is not required
  before using the Agent Console. Functions don't check `aal2`.
- **Why:** The user chose simplicity. **Risk accepted:** anyone with the admin's password could chat with
  agents and approve commits. Mitigations that remain: a strong unique password, a low Claude spend limit,
  a GitHub token limited to this repo with an expiry, and every commit shown as a diff before Approve.
  Revisit if the console is used more widely.

## 2026-11-29: The Agents link appears on every page for a signed-in super_admin

- **Decision:** How it works, Resources and the Guide also load `auth.js`, so the Agents link shows there
  for a super_admin, as on the trip page and the Agents page. The link is cosmetic; the functions enforce access.

## 2026-11-30: "Ask the whole team": the browser runs the steps, one function run each

- **Decision:** A team question is run by the Agents page as separate calls: `POST /api/team-route` (Giulia picks 1-4
  experts and whether Vittorio stress-tests), `POST /api/team-answer` once per expert in parallel (and once more for the
  stress test), then `POST /api/team-combine` (Giulia's combined answer). Each is its own Netlify Function run under the
  52-second deadline, and each checks the token and `super_admin`. At most 7 runs and 15 Claude calls per question
  (typically 5 and 5-8). Route, stress test and combine use the agents' own models (`opus`), `max_tokens` 600 / 1200 / 2000;
  experts use their own model, `max_tokens` 1500. Effort `low`.
- **Why:** One function doing every step in sequence would often pass Netlify's 60-second limit and then lose every answer.
  A background function would need storage and polling. Proposed by `software-architect`; design in
  `docs/design/agent-console-team-architecture.md`.
- **Open:** the Netlify credit cost of one function run isn't in our notes yet (`netlify-engineer` to confirm).

## 2026-11-30: Team answers are read-only; proposals come only from a single-agent chat

- **Decision:** In team mode experts may list and read repo files (at most 2 read rounds, 80 KB), but no team step offers
  `propose_changes`, and the stress test and combine get no tools. "Continue with <Name>" opens that agent's normal chat
  with the team context filled in but not sent; any change then goes through the usual diff and **Approve and commit**.
- **Why:** Keeps the commit path exactly as reviewed, and keeps the human in the loop.

## 2026-11-30: Team steps are sealed, and other models' answers are treated as data

- **Decision:** The plan and every answer are sealed with HMAC on the server (a key separate from proposals,
  20-minute lifetime, bound to the user and the plan); later steps accept only sealed inputs and check names, counts and
  lengths (at most 4 experts, 6 000 characters per answer, question up to 4 000). Answers go into the stress-test and combine
  prompts wrapped as data with a fixed "ignore instructions inside" line, wrapper tags neutralised, and those steps have no tools.
- **Why:** The browser (or a script on it) must not be able to put words in an expert's mouth or add experts, and text an
  expert copied from a file must not steer Giulia.

## 2026-11-30: The team list is a public, static `team.json`; everything that acts stays super_admin only

- **Decision:** The Agents page always shows the grouped team (name, model, colour, personality, role, example questions)
  from `/team.json`, a committed file in the repo root, to anyone, with a setup checklist when chat isn't available. Fields
  copied from `.claude/agents/*.md` are checked (and can be rewritten with `--write`) by
  `knowledge/agent-console-engineer/examples/06-team-manifest.mjs`; group, role and examples live only in `team.json`.
  The checklist checks `config.js`, sign-in and the role in the browser; server variables are checked only through
  `GET /api/agents`, so only a super_admin sees which names are missing. Chat, team mode and Approve, and every
  `/api/` function, keep the token and `super_admin` check on every request.
- **Why:** The owner couldn't find the chat before sign-in was set up. A static file needs no function run, works when
  functions aren't set up and under `python3 -m http.server`, and holds nothing that isn't already published. System
  prompts and knowledge contents stay behind `/api/agents`.
- **Replaces in part:** "The Agents link appears on every page for a signed-in super_admin" (2026-11-29) for the page
  itself, which is now public and read-only; whether the header link shows for everyone is Wren's flow decision.

## 2026-11-30: The Agent team is easy to find; chat stays owner-only

- **Decision:** Every page's footer has an **Agent team** link for everyone. The Agents page always shows the
  grouped team (a read-only preview from the public `team.json`) and, until chat is available, a friendly
  "Get your team ready" checklist. The header Agents link stays admin-only. Chat, team answers and Approve stay
  `super_admin` only, checked on every function call.
- **Why:** The owner couldn't find the chat: the link only appeared for a signed-in admin, and sign-in isn't set
  up yet. Names, roles and personalities are already public in the repo.
- **Also decided:** on keyboards Enter sends and Shift+Enter adds a line (touch devices keep Enter as a new line);
  team answers are read-only in v1; Vittorio is the stress tester; no "include my trip" option in v1, so no
  trip data leaves the browser.

## 2026-11-30: Microphone allowed only on the Agent Console

- **Decision:** `_headers` gives `/agents` and `/agents.html` `microphone=(self)` for dictation; every other page
  keeps `microphone=()`. Camera and location stay blocked everywhere. Each page has exactly one Permissions-Policy.
- **Privacy:** in some browsers (e.g. Chrome) dictation sends the audio to the browser maker's speech service,
  outside the site's CSP. The console says so next to the mic, and dictation never sends a message by itself.

## 2026-11-30: Chat needs the GitHub token too (for now)

- **Decision:** The Agent Console unlocks only when all five setup steps are done, including the GitHub token.
  This replaces the design's "chat works without GitHub; only Approve needs it".
- **Why:** The functions derive their signing keys (for proposals and team steps) from `GITHUB_TOKEN` when
  `PROPOSAL_SIGNING_SECRET` isn't set, and the token is needed for Approve anyway. Changing this would be a server
  change for security to review first. Revisit if the owner wants chat before GitHub is set up.

## 2026-12-04: The app moves to the `travelapp` repository and the `tripsg` Netlify project

- **Decision:** The code now lives in `Samanthachurion/travelapp` and deploys from its `main` branch to the
  Netlify project `tripsg` (https://tripsg.netlify.app). `Samanthachurion/Itinerary` and the `itineraryit`
  project are the old copy: archive the repository and delete the project once `tripsg` works, so the two
  don't use the Free plan's credits twice.
- **What changed:** every link and default (`GITHUB_REPO`, docs, skills, agents) now names `travelapp` and
  `tripsg.netlify.app`. The research notes from before the move are in `docs/research/`.
- **Still to do by the owner:** add `https://tripsg.netlify.app/*` to the Google Maps key's HTTP referrers,
  and the new URL to Supabase's Site URL, redirect URLs and Google's authorized origins
  (`docs/setup-supabase-auth.md`).

## 2026-12-04: Any build step needs a security review first

- **Decision:** On the Free plan, environment variables can't be limited to Functions, so a build can read
  `GITHUB_TOKEN` and `ANTHROPIC_API_KEY`. Any change that adds a build command, a build plugin or a framework
  with a build step needs a `security` review of build time access to secrets first, or a move to Pro so the
  keys can be scoped to Functions. Details: `docs/research/03-netlify-free-plan-note.md`.

## 2026-12-04: The app plans trips anywhere in the world, as Trip Itinerary

- **Decision:** Searches (Geocoding, Places, Photon, Nominatim, the list import) no longer limit
  results to Italy, the map opens on a world view, and the app is called **Trip Itinerary**.
  The Italy-only agent and skills are now worldwide (`travel-planner`, `trip-planning`,
  `getting-around`, `places-and-addresses`); Italy stays as a worked example.
- **Kept on purpose:** the browser storage keys still start with `italy-itinerary-`, so trips people
  already saved keep loading. Never rename them without a migration.
- **Known limit:** stops are grouped by city name only, so two different cities with the same name
  (Paris in France and Texas) would share a group. Fix by grouping on city and country if it matters.

## 2026-12-04: The site's Google Maps key is never shown to visitors

- **Decision:** When `config.js` has a key, the **Google Maps key** card is hidden and the key is never
  copied into any input. If Google rejects that key, visitors see a plain "The map isn't available right now"
  message on the map, with no card, since only the site owner can fix the site's key.
- **Own copies keep the card:** when `config.js` is empty the card shows as before, and the key a visitor
  pastes is saved only in their browser. The input is never prefilled, even with their own saved key: a working
  map already shows a key is saved, and a key on screen ends up in screenshots. Paste a new key to replace it.
- **Note:** the key in `config.js` is still public in the page source and the map script's address; that is
  how browser keys work. Its safety comes from the HTTP referrer and API restrictions in Google Cloud.
- Test: `knowledge/qa-engineer/examples/08-site-key-hidden.mjs`.

## 2026-12-05: The app checks opening hours for the traveler

- **Decision (owner):** in Phase 1 the app itself checks each stop's opening hours, so the traveler doesn't
  have to look them up one by one. It places stops on days they are open and warns about closed days.
- **How, within Google's terms:** only the Google place ID is saved with a stop. Hours are fetched fresh from
  Places (New) when the traveler plans days, and kept in memory, never saved (Places policies, checked
  2026-12-05; see `docs/design/trips-and-days/places-and-maps.md`). Stops found through the free OpenStreetMap
  searches use OSM opening hours when present, and show "Hours unknown" otherwise.
- **Cost guard (recommended, owner unsure 2026-12-05):** hours are looked up only when the traveler taps
  "Plan my days", at most once per stop per planning session, and at most 60 stops per trip per session. The
  real safety net is in Google Cloud: a budget alert and a daily request quota on Places API (New) for the
  site's key, so a mistake can never run up a bill. Revisit with real usage numbers.

## 2026-12-05: A stop can have a fixed time

- **Decision (owner):** a stop can be pinned to a day and a time (a client meeting, a booked ticket, a tour).
  Pinned stops never move when the app plans or re-plans days; other stops are planned around them.
- **Why:** Dani's client visits and timed tickets (Vatican Museums, Ghibli Museum) have fixed times.

## 2026-12-05: My trips (Phase 0) is built: a list of trips, one planner per trip

- **Decision (built, design in `docs/design/trips-and-days/`):** `index.html` has two views. `index.html` is **My trips**
  (a card per trip, newest change first); `index.html?trip=<id>` is the planner for that trip. Navigation uses
  `pushState`/`popstate` and real links, so Back, Forward, reload and bookmarks work. A query, not a hash: the hash
  stays free for sign-in callbacks and a future share link, and other query parameters are kept.
- **Opens on the list**, even with one trip (predictable, one tap away). An unknown or deleted id shows "We can't find that trip".
- **Delete:** a trip with stops asks first and can't be undone (no "Recently deleted" for now); an empty trip is
  deleted at once with a 15-second Undo. Rename and delete live in one sheet.
- **Google Maps loads lazily:** only when a trip is opened, once per page load. The list never makes a Maps request.
- **Old saved stops** become one trip named from the cities, with a one-time notice. `italy-itinerary-stops` is never
  deleted (safety copy). A trip written by newer code opens read-only ("made with a newer version").
- **Everything about trips is on this device.** A `?trip=` link doesn't work on another device.
- Tests: `knowledge/qa-engineer/examples/10-my-trips.mjs`; the other browser examples now open a trip first
  (`newTrip()` in `knowledge/_tools/app.mjs`).

## 2026-12-05: Saved lists are kept forever

- **Decision (owner):** a traveler's saved stops and trips are never deleted or expired by the app. The old keys
  (`italy-itinerary-stops`, `italy-itinerary-trips`) stay as well.
- **How this fits Google's terms (to build, not built yet):** Google allows a place ID to be stored with no time
  limit, and a place's latitude and longitude for up to 30 days. So each stop found with Google will also save its
  place ID. A stop's name, note, day and time are the traveler's own and are kept forever. When a Google stop's
  coordinates are more than 30 days old (by the stop's `added` or last refresh date), the app looks them up again
  from the place ID the next time the trip is opened, instead of deleting anything. Stops found with Photon or
  Nominatim (OpenStreetMap) have no 30-day limit.
- **Open:** stops saved before this change have no place ID. They will be matched again by name and address once,
  then refreshed the same way. Cost and limits follow the opening-hours cost guard above.

## 2026-12-06: Phase 1 is built: a day by day plan

- **Built (design in `docs/design/trips-and-days/`, contract in `phase1-contract.md`):** trip dates; days per city
  (setup with steppers; nearby small towns share a city's days, e.g. "Firenze + Pisa", "Sedico + Belluno");
  **Plan my days** splits each city into walkable days by estimated visit time (at most 8 stops a full day, 5 a
  short day); the day view (picker, All days, Unplanned, Move with Undo, remove); fixed times; a place to stay as
  each day's start and end; walking time between stops, with legs over 3 km shown as a ride; "Open this day in
  Google Maps" (3 stops in between on phones, 9 on wide screens, as Google documents); opening hours checked
  only on **Plan my days** or **Check opening hours**, kept in memory, at most 60 lookups per trip per page session.
- **Choices made while building:** a stop moved by hand keeps its day on re-plan (`keepDay`); shortening dates past
  a fixed-time stop asks first; a fixed-time stop gets a time-level hours check ("Opens at 13:00"); the app says
  when a city needs more days than given and when a day is full.
- **Google data refresh:** Google-found stops and places to stay are looked up again from their place ID after 25
  days (location, address, neighborhood, country; never the city, which holds the plan). Refresh only happens when
  the trip is opened with a working key, at most 60 places per visit, so a trip left unopened keeps older
  coordinates until it's opened. Nothing is deleted (decision of 2026-12-05).
- Reviews: security pass with follow-ups (all applied), QA pass after one fix (long legs counted as walks).
  Tests: `knowledge/qa-engineer/examples/12-day-plan.mjs`, `13-phase1-qa.mjs`, software-architect 04, maps 04 and 05.
- **Not in this release:** suggestion cards. `planner.js` already has the logic (`Planner.suggest`), but nothing calls
  it yet; it ships with its UI after its own QA and security review.

## 2026-12-06: Suggestion cards: the app recommends what to do

- **Built (owner's request "the app should recommend me what to do"; rules in
  `docs/design/trips-and-days/recommendations.md`, design in `ux.md` Part C):** after **Plan my days**, the app shows a
  card for each problem it finds (a city short of days, a packed day, a far town, a stop closed on all its days,
  a fixed time when a place is closed, a long walk, a likely duplicate). Each card offers up to 3 one-tap options,
  ordered to protect booked stops first, then must-see stops, then the trip dates. Nothing changes until the
  traveler taps; every option undoes exactly (toast, plus a persistent "Undo last change" until the next change).
- **Choices:** at most 3 cards per view; a card replaces the plain note about the same problem and "Not now" brings
  the note back; "Keep both" for duplicates is permanent; a must-see star (By day) keeps a stop out of every move
  option; a day trip mark survives re-planning; the Undo toast stays 15 seconds (the persistent button covers
  WCAG 2.2.1).
- Reviews: security pass with follow-ups (a stale day move is refused; a throw shows "Couldn't make that change"),
  QA pass. Tests: software-architect 05, qa-engineer 14 and 15.
- **Follow-ups:** a toast Undo that no longer applies should say so; put "Undo last change" near the top for keyboard
  users; "Move N stops to Unplanned" ranks a major sight (Uffizi) before a gelato shop: the rule should weigh how
  important a place is, not only how far it is (Chiara and Vittorio); planner guardrails if the planner is ever fed
  from outside the page; keep "Keep both" and transit choices apart from the 200 "Not now" entries.

## 2026-12-07: One city, one name (Roma and Rome are one city)

- **Decision (owner: "Roma and Rome are the same, same city different language"):** two city names are one city when
  they are the same once case, accents and punctuation are ignored (Bogotá, Bogota), in the same country and within
  50 km of each other, or when their stops' centres are **4 km** apart or less, in the same country (or a country is
  unknown). The rule is `Planner.sameCityGroups` in `planner.js`. `organize()` (By city, trip cards), the setup, the
  plan and suggestions all use it. There is no translation list.
- **Why 4 km, not 15:** separate towns that matter sit 5 to 20 km apart (Firenze and Fiesole 5 km, Paris and
  Neuilly 7 km, Sedico and Belluno 10 km, Pisa and Livorno 21 km), while two halves of one city's sights are 1 to 3 km
  apart (Munich's Marienplatz half and its English Garden half: 3.2 km). Sedico and Belluno stay two cities but still
  share days through the planner's 15 km area rule.
- **Name shown:** the name most of the group's stops use; ties go to the name already in `trip.days` / `trip.stays`,
  then the first added. Two different cities with one name (Paris in France and in Texas) stay apart. The later one
  is shown as "Paris (US)" (its country) or "Paris (2)", which replaces the 2026-12-04 known limit.
- **Saved data converges:** when a trip is opened (or changed in another tab), and after every added stop, the app
  renames stops, `trip.days[].city` (and a day trip's `host`), `trip.stays[].city`, `startCity` and `endCity` to the
  group's name in **one write** (`Store.saveStops(trip, stops, { days, stays, ... })`). Nothing is deleted, no day moves, the
  format stays `v: 1`, and a renamed stop keeps its old name in `cityWas`. A read-only trip (newer code) is grouped
  on screen but never written. Why rewrite rather than only group on screen: the planner, the hotel lookup and the
  day headings all compare city names, and one name everywhere keeps them simple and correct.
- **Known limits:** a lone stop far from a big city's other sights, saved under the other language (a "Munich"
  stop at the Allianz Arena, 10 km out, in a München trip) stays a separate city. It still shares days through the
  15 km area rule. Hill towns under 4 km from a city's sights would merge. If a merge is ever wrong, `cityWas` keeps
  the old name. Hidden suggestion ids that named the old city reappear once.
- Tests: `knowledge/software-architect/examples/06-same-city.mjs` (Node), `08-same-city-browser.mjs` (browser).

## 2026-12-07: Start and end city: the plan runs from where the trip starts

- **Decision (owner: "My trip is going to start in Milan, then it should plan my itinerary from there"):** a trip
  may have `startCity` and `endCity` (optional, checked in `store.js`, `v: 1`). Each names one of the trip's city
  groups by the same-city rule. A name with no stops now is kept but ignored (ux.md D4). The city order then starts at
  the start group and ends at the end group. In between is the shortest straight-line path found by nearest-next
  from either end, cleaned up with 2-opt (reverse any stretch that makes the path shorter). Without either city the
  order is as before. `suggestDays`, `planDays`, suggestions and By city all follow it (`Planner.cityOrder`).
- **Round trip (start = end), v1:** one block of the start city's days at the start, and the city nearest to it last.
- **Fixed times:** a pinned stop (fixed time or "Keep on this day") never moves. If the order gives its date to
  another city, the plan keeps it and lists it in `plan.orderConflicts` [{ stopId, date, city, dayCity, fixed }], so
  the setup can name it before planning. The order does not bend around it in v1.
- **Saved plan:** changing the cities never reshuffles days already planned. `Planner.orderStale(trip, stops)` says
  when the plan no longer starts or ends there, for the "Plan days again" notice (ux.md D2.B).
- Owner's Italy trip, Milano to Roma: Milano > Verona > Sedico + Belluno > Venezia (+ Padova) > Cinque Terre >
  Firenze (+ Pisa) > Roma, 952 km in a straight line. Plain nearest-next doubled back (985 km). Test:
  `knowledge/software-architect/examples/07-start-end.mjs`.

## 2026-12-07: Vatican City is part of Roma

- **Decision (owner):** places in Vatican City (country `VA`) join the Roma group and are shown and saved as Roma; a trip
  with only Vatican places still says Vatican City. The rule is data, not an Italy case: `Planner.RULES.enclaves`
  lists states that lie wholly inside one city, each with its host country and a distance, today only
  `{ VA: { in: "IT", km: 8 } }`. An enclave's stops count as the host country's for the same-city rule and join a group
  whose centre is within that distance (other names keep the 4 km rule). The group keeps the host city's name, even when
  the Vatican stops are more. Monaco and San Marino are not inside one city, so they are not in the table and stay their
  own cities (Monaco and Beausoleil, 0.5 km apart, stay two).
- **Why a table, and why 8 km:** a country-to-country rule ("VA is IT") alone would still need the 4 km centre test, and a
  Roma trip spread south and east (Termini, Colosseum, Caracalla, Via Appia) has its centre about 4.5 km from the
  Vatican's. Roma's own limits run at least about 10 km out from the Vatican on every side (an estimate from the map,
  not checked against official boundaries), so 8 km reaches only Roma; Fiumicino (about 20 km) stays its own town.
- **Saved data:** as "One city, one name": stops, days, hotels, start and end city and `cityOrder` are renamed in one
  write; a renamed stop keeps "Vatican City" in `cityWas`; its `country` stays `VA`. Format `v: 1`.
- **Known limit:** a Vatican stop saved with no country is matched by the plain 4 km rule (as before), and if most of a
  group's stops are such, the group may be named Vatican City.
- Test: `knowledge/software-architect/examples/06-same-city.mjs`.

## 2026-12-07: Cities in your own order, and a long-leg warning

- **Decision (owner, from Chiara's review `start-end-review.md` §4 and Wren's `ux.md` Part E):** the city order is a draft
  the traveler can change, and her order wins over the app's. It is saved as `trip.cityOrder`, the rows' main city names
  (at most 60, each at most 120 characters, checked in `store.js`; absent = the app's order; format stays `v: 1`).
  `Planner.cityOrder` follows it, and so do the setup, `planDays`, suggestions and By city: the start row first and the
  end row last always (a round trip pins only the start); her rows in her order; a row she hasn't ordered (a city added
  later) right after the row before it in the app's order. Names are matched to rows by any city in the row (as the
  start city), so a row whose main city changes keeps its place; two saved names that become one row take the earlier
  place; a name with no stops now is kept, so Undo of a delete puts the row back.
- **One place for the rules:** `Planner.moveCity`, `setCityOrder` and `resetCityOrder` give the UI the order to save and
  why a move is blocked, so `app.js` never repeats the pin and edge rules.
- **Saved plan:** a new order never moves planned days. With `trip.cityOrder`, `Planner.orderStale` is also true when
  the plan's rows come in another order (the "Plan days again" notice). Without one, only the start and end are checked,
  as before: the app's own order shifts as places are added, and an old plan should not nag. So **Reset** (and clearing
  a start city) does not raise the notice.
- **Long legs:** `Planner.longLegs(trip, stops)` flags a move between consecutive rows over **250 km** in a straight line
  ("far"), or over **120 km** into or out of a whole-day row (one day's worth of visits on its own, like Cinque Terre)
  or a row with a day marked day trip or night away ("wholeDay"). The numbers live in `Planner.RULES`. Straight-line km
  can't see which train lines exist (Chiara), so the warning informs and links out; it never reorders.
  No penalty was added to the automatic order.
- Test: `knowledge/software-architect/examples/09-city-order.mjs`.

## 2026-12-07: Budget: estimates from a shipped table, rates from Frankfurter

- **Decision (owner asked "how much will all this cost?"; design `docs/design/budget/ux.md`, prices `defaults.md`):** the
  Budget view estimates from a small table shipped in `budget.js` (`Budget.TABLE`: 5 price tiers in USD, 48 countries with
  their tier, ISO currency and tourist tax, a per-km rule for trains, ticket prices by type, and well-known paid sights with
  a checked date and a link). There are **no price APIs**: no free source exists for hotel, train or ticket prices, and a
  paid one would need a server. Every estimate says so, and the traveler's own price replaces it and is never overwritten.
  The table has a `version` and a `reviewed` date; the travel planner reviews tiers each January and sights every six months.
- **Exchange rates** come from Frankfurter v2 (`https://api.frankfurter.dev/v2/rates?base=USD&quotes=...`, no key,
  central bank reference rates; `apis.md`). One request when the Budget view opens and needs it, only currency codes sent.
  The rates and their date are saved in the trip so the budget works offline. A rate she types wins until she chooses the
  fetched one again. Without any rate, estimates show in US dollars, as the table has them. The only exception is a shipped
  sight priced in euros, which is counted in USD through the table's own dated reference rate (`TABLE.refRates`).
- **Saved shape:** `trip.budget = { travelers, rooms, style, homeCurrency, localCurrency, rates, rateDate, rateManual, items }`,
  checked in `store.js` (`cleanBudget`: each bad value fixed or left out by itself), format still `v: 1`. An item's
  `amount` is the unit price. Its key names the line: `stay:<city>`, `food:<city>`, `local:<city>`, `stop:<id>`,
  `leg:<from>><to>`, `other:<n>`. A city is a planner row's main city, and a row finds items under any of its cities.
  City renames and merges move the keys in the same write (`Planner.unifyCities`). Items for removed stops, cities or legs
  from an older order stay saved (orphans), unused, so Undo and a returning city find her price. A stop may carry
  `ticket` (museum, church, monument, park), set from types the search already returns, with no extra Google call.
- **Engine:** `Budget.compute(trip, stops)` is pure and testable in Node, like `Planner`. Nights and days come from the
  plan (the night after a day trip is at the host), else from `Planner.suggestDays`. A total is the sum of whole-unit
  line totals; "about" rounding is for display only.
- Test: `knowledge/software-architect/examples/10-budget.mjs`. With Chiara's rate, the owner's Italy trip comes out within
  about 7 percent of her estimate at all three styles, for 1 and 2 travelers (Comfort for two is the widest, at -6.3%).
  The app is lower because her estimate also counts airport transfers and small extras, which the app leaves to
  "Other costs".

## 2026-12-08: Place photos: free Wikipedia / Commons images, never Google Place Photos

- **Decision (owner's choice):** places get a photo from Wikipedia / Wikimedia Commons when a free one exists (CC BY, CC BY-SA, CC0,
  public domain); otherwise the app shows an icon. Google Place Photos are not used: they cost money per request and Google's terms
  don't let us store them. Every photo shows its author and licence, linked to its Commons file page, as the licences require.
- **How:** `photos.js` (`Photos.cached`, `Photos.lookup`, `Photos.creditText`), called by the layout for visible rows only. It finds an
  article within 250 m whose title fits the name (UI language, the stop's country language, English), then reads the licence from
  Commons. A wrong photo is worse than an icon, so matching is strict. Thumbnails are 250 and 500 px (Wikimedia's standard widths).
- **Cost and limits:** no key, no money. At most 2 requests in flight, a 60 s pause on rate limiting, results cached in
  `localStorage` (`itinerary-photos-v1`, 2,000 entries, 30 days found, 7 days none). Only the place name, city and coordinates (3 decimals, about 110 m, chosen by the owner
  on 2026-12-09 so a private stop such as a rental flat is not given away exactly) are sent. No custom `User-Agent` (browsers can't; `Api-User-Agent` would add a CORS preflight).
- **CSP:** `connect-src` adds the en, es and it Wikipedias and Commons by name (no wildcard); `img-src` adds `thumb.wikimedia.org` (where Commons thumbnails live) and `upload.wikimedia.org`. Query strings (utm tracking) are cut from picture URLs.
- Endpoint shapes checked live by the orchestrator on 2026-12-08; see `docs/design/layout/photos.md`.
- Test: `knowledge/maps-places-integration/examples/06-photos.mjs`.


## 2026-12-09: Ideas near your stops and in each city: free Wikidata and Wikipedia, ranked by what people read

- **Decision (owner approved):** the By city view suggests important places from free Wikidata and Wikipedia data, never from Google (no
  Google call, no key needed). Design: `docs/design/ideas/` (`data.md` data, `travel.md` ranking and filters, `ux.md` and `strings.md` flow and words).
- **How:** `ideas.js` (global `Ideas`, Node-testable like `photos.js`). One pool per city: one Wikidata SPARQL request (places around the
  city centre with at least 20 Wikipedia languages and an English article; an upward closure `?item wdt:P31/wdt:P279* ?root` from each
  candidate to Chiara's root classes, no shipped subclass list; streets, stations, cities and dissolved places excluded by a direct "instance of" check, which is cheap), then
  one or two English Wikipedia requests for 60 days of page views and the picture file name (50 titles each), then one Commons request for the
  licences (`Photos.fromFiles`, which keeps every licence check of `photos.js`). About 4 requests per city, 0 Google calls, cached 14 days in
  `itinerary-ideas-v1` (24 cities at most; none found 3 days; a failure is never cached; stale up to 60 days while it refreshes).
  Interests, saved stops, "near a stop" and the dedupe against saved stops are all done on the phone in `Ideas.rank`, so changing an interest
  never makes a request. Expanding the classes downwards offline was tried and timed out (60 s even for "art"), so it was dropped.
  `Ideas.rank` returns every idea above the floors (no cap): the page shows 3, then 3 more per tap, and `Ideas.capFor(days)`
  (`min(8, 2+2*days)`, at least 4) is the usual cap if the UI wants one. It never pads with places below the floors.
- **Privacy:** only the city centre rounded to 2 decimals (about 1.1 km; the owner's 3-decimal rule for photos is for single places, a
  radius in km makes 2 harmless), a radius, class ids and a language code go to Wikidata; article titles of public places go to Wikipedia.
  Never a stop or trip name, an id, a date or an interest. No cookies, no custom headers.
- **Ranking:** Chiara's formula with one change: the UNESCO term is dropped because Wikidata does not mark monuments directly (live check
  2026-12-09), so `fame = (0.45 v + 0.40 s) / 0.85`. Floors stay 0.50 and 0.40; must-see is 0.75 (not 0.70), calibrated on the real Roma
  page views so the pool has 13 must-see places (her target is 8 to 15; 0.70 gave 21). Firenze is not calibrated yet.
- **CSP:** `connect-src` adds `https://query.wikidata.org` (report-only on the main page). If the Wikidata Query Service moves to
  `query-next.wikidata.org` (announced for 2026-2027, Blazegraph to QLever), change `WDQS` in `ideas.js` and `_headers` together and re-run the
  query there first; it uses `wikibase:around` and the label service, which QLever may not support in the same form.
- **Fallback:** if SPARQL fails (not on 429), a Wikipedia geosearch around the centre (nearest 50, 10 km at most) with page views; items
  then have no sitelinks and are typed from the article's short description. Cached 1 day. Worse ranking, no new host.
- **Open:** on the real Roma page views 6 of Chiara's 10 expected places are in the top 12 (her pass mark is 7; the seventh is at rank 13), because
  interests history and art lift almost everything and "near" is true almost everywhere in the centre. Firenze is not recorded. Book-ahead Q ids
  other than the Colosseum are unverified; those entries match by English article title. The settlement exclusion (Q515 and others) is not yet
  checked live against Trastevere (`fixtures/settlement-check.rq`).
- Test: `knowledge/maps-places-integration/examples/07-ideas.mjs` (stubbed fetch only).

## 2026-12-09: Ideas: saved fields (interests, hidden ideas, a stop's Wikidata id)

- **Decision (Vittorio, for the Ideas feature above):** three optional fields, format still `v: 1`, checked in `store.js` on load and on
  every save (`updateTrip`, `saveStops`); a bad value drops that field, never the trip or the stop.
  - `trip.interests`: absent = never asked (the card shows), `[]` = skipped, else keys from `Store.INTERESTS` (Chiara's eleven:
    history, art, churches, castles, squares, parks, nature, stage, towers, quarters, kids). Unknown keys and repeats are left out; a list
    of only unknown keys reads as skipped. `null` in a patch clears it (asked again).
  - `trip.hiddenIdeas`: "Not for me" ids `wd:Q123`, newest last, each once, the newest **500** kept (about 10 KB at most); absent when empty.
  - `stop.wikidata`: `Q` and 1 to 13 digits, no leading zero (`/^Q[1-9]\d{0,12}$/`), set when an idea is added, so Ideas knows it is saved.
  - `stop.source` gains `"wikidata"`. The check stays "any string up to 20 characters" on purpose: a value written by newer code
    survives an older tab. `hours.js` treats it like Google (hours looked up when a key is set); a Google match then sets
    `source: "google"` and `placeId`, so the 30-day refresh applies as for any Google stop.
- **Merges keep the id:** `Planner.applySuggestion` "merge" gives the kept stop the other's `wikidata` when it has none, so a
  "Duomo di Milano" / "Milan Cathedral" merge does not bring the idea back. Renames (`unifyCities`) and list import keep it like any field.
- **Share link (built 2026-12-14 as below; 2026-11-29 says it carries the whole trip as the friend's own copy):** it should carry `stop.wikidata`
  (place identity, tiny), and **not** `interests` or `hiddenIdeas`: they are one person's taste, the friend gets asked their own way,
  and 500 ids would lengthen the link. The share encoder should list the trip fields it carries, not list the ones it leaves out.
- **Storage budget:** measured 2026-12-09 in Chromium: about 5,242,000 characters per origin (keys plus values), then
  `QuotaExceededError` (code 22, Store's `"full"`). Typical use: trips under 100 KB, photos about 500 KB, ideas about 350 KB (24 cities of
  about 15 KB, measured on the Roma fixture). Worst case for ideas is about 2.2 MB (every field at its limit), so `ideas.js` should also
  cap the written text at about 400,000 characters, dropping the oldest cities first.
- **When storage is full, the user's own data wins (approved by the orchestrator 2026-12-09):** a trip write that hits the quota removes
  the two caches that can be fetched again, `itinerary-photos-v1` (`photos.js`) and `itinerary-ideas-v1` (`ideas.js`), listed as
  `CACHE_KEYS` in `store.js`, and tries once more. Other keys and other writes are never touched. If it is still full, the save returns
  `{ ok: false, reason: "full" }` and the page shows "couldn't save" (the change lives only until reload). The caches keep their memory
  copy and later write a smaller one (all, then the newest 50%, then 20%).
- Test: `knowledge/software-architect/examples/11-ideas-fields.mjs`.

## 2026-12-10: A stop's ticket type can be guessed from its Wikipedia description (never saved)

- **Why:** stops from a pasted Google Maps list or a plain geocode have no `stop.ticket`, so the By city row showed no type and no price.
- **What:** the photo lookup already asks Wikipedia for the matching article. It now also reads that article's short description and Q id
  (`pageprops`, in the same request: no new request, no new data sent) and keeps them in the photo cache (`Photos.cachedInfo`).
  `Budget.ticketFromDesc` turns an English description into museum, church, monument, park or nothing; anything unclear is nothing.
- **Not saved:** a guessed type is worked out each time (`budgetStops()` in `app.js`) and passed to `Budget.compute`. It is never written
  to `stop.ticket`, so it cannot be mistaken for her choice, goes stale with the 30-day photo cache, and is not synced.
- **Her own choice always wins:** a `stop.ticket` set by her or by the search is never overwritten by a guess. The By city rows and the
  Budget view use the same `budgetStops()`, so they agree.
- **A guessed park shows "Free" without the word "Park"** (a city gate is free but is not a park). Museum, church and monument guesses show their word and price.
- **Limits, on purpose:** English descriptions only (it.wikipedia has no short descriptions); the name match for the article is not loosened
  (a wrong article would give a wrong type and a wrong photo). A stop with no match, or no description, stays without a price; she can type her own in Budget.
- Old photo-cache entries without a description are looked up once more (the same two requests as any lookup).
- Test: `knowledge/maps-places-integration/examples/08-ticket-from-desc.mjs` with the recorded `fixtures/verona-shortdesc.json`.

## 2026-12-10: Trip page map on the left (laptop) or a foldable strip (phone); photo cards on My trips

- **Why:** the owner chose these layouts on the design canvas ("Map 2", "Map 3", "Home 1", "Home 3"). She did not like a map over the itinerary.
- **Laptop (above 820 px):** the map is the left column, `clamp(420px, 40%, 560px)`, `position: sticky; top: 0`, as tall as the window below the header
  (`--mapTop`, set by `app.js` from the header's position). **Sticky, not a separate scroller:** the page scrolls as usual, so the keyboard,
  find-in-page, scroll restore and the photo observers keep working. By city and By day, an IntersectionObserver on each city (or day) block moves the
  map to that block's pins once its top crosses a line 30% down the window. It uses only the pins already drawn: no new Google request. **Whole trip** refits all pins.
- **Phone (820 px and below):** a 180 px strip between the header and the view switch (`.mapWrap` in the page grid, so it cannot overlap the list).
  **Hide map** folds it; **Show map** brings it back. The choice is per device, saved by `Store.saveMapFolded` (`italy-itinerary-map-folded`), not per trip.
  The strip does not follow the list. Expand map (full screen) is unchanged. Budget: no map and no Show map.
- **My trips:** each card has a cover photo, a flag pill and a countdown pill. The cover stop is chosen from saved data only (Wikidata id with the best
  saved Ideas fame; else a stop with a saved photo in the biggest city; else the first stop) and only that one stop is looked up, when its card nears the
  screen. Credit stays in the card as a small line, and "Photos from Wikimedia Commons" shows under the list.
- **Flags:** vendored `flag-icons` 7.8.0 (MIT, 4x3 SVGs) in `vendor/flag-icons/`, with its LICENSE. The page loads only the file it needs, from our own host
  (no outside request). The path is built only from a code that matches `/^[a-z]{2}$/`; the country is `stop.country` (ISO-2, cleaned in `store.js`), the most
  common one in the trip. Country names come from `Intl.DisplayNames` in the app language. A trip with no country shows no flag pill.
- Test: `knowledge/qa-engineer/examples/22-layout-map-home.mjs`. `20-trip-layout.mjs` was updated (180 px strip, map on the left).

## 2026-12-10: Trips sync to the account (email and password; Google later)

- **Decision (approved by the owner, 2026-12-10):** signed in, her trips are copied to her Supabase account and show on every
  device where she signs in (phone and laptop). This replaces "Signing in doesn't copy the trip anywhere yet" (2026-11-29).
  Sign-in is email and password only for now: **Continue with Google** is hidden unless `config.js` sets
  `window.SUPABASE_GOOGLE_SIGN_IN = true` (after the Google provider is set up, `docs/setup-supabase-auth.md` steps 5 and 6).
- **Where:** table `public.trips` (`supabase/migrations/20261210120000_trips.sql`): primary key (user_id, id), `data` = the whole
  trip record as `store.js` saves it (512 KB at most), `updated` (ms), `deleted`. Row Level Security: owner only, for
  `authenticated`; `anon` has no grant. Code: `sync.js` (loaded after `store.js` and `auth.js`, before `app.js`), using the page's one
  Supabase client (`ItineraryAuth.client`). The trips stay in `localStorage` too: the device copy is what the app reads, the account
  copy is what other devices read. Only `Store` touches `localStorage`; sync calls new Store functions.
- **Merge, per trip:** the newer change wins, by the trip's sync time (`updated`, or `restored` after an Undo, whichever is later);
  a deletion counts with its time. Both devices changing the same trip while offline: the later one wins whole (no field merge).
  The database enforces this too: an update that isn't newer than the stored row is ignored (trigger `trips_guard`), so a device that
  was offline for days can't overwrite newer changes.
- **When:** on sign-in (and on load when signed in), the device downloads what's newer in the account and uploads what's newer here,
  so trips already on the device move to the account the first time. A change here is uploaded 1.5 s after the last edit. Other
  devices' changes are checked when the page comes back into view and every 60 s while it's on screen (polling: no Realtime, no
  WebSocket). The CSP's `connect-src` now names only the project's host, `https://pwlxdrfeavcdtpvilsbj.supabase.co`, instead of
  `https://*.supabase.co`, in `_headers` (site-wide and `/agents`) and `knowledge/security/examples/02-_headers`. A new Supabase project needs it changed there. Offline: the app works as before, the
  Account sheet says "Offline, will sync later", and everything is sent when the device is back online.
- **Deleting:** deleting a trip leaves a deletion mark on the device (`italy-itinerary-trips-deleted`, id -> time) and, signed in, a row
  with `deleted = true` and only the id (the database refuses content in a deleted row), so other devices remove it. Undo sets
  `restored` (new optional trip field, ms, format still `v: 1`) so the restore beats the deletion while the list keeps its order.
- **Safety:** every trip from the account goes through the same checks as a trip read from storage (`Store.applyRemote` ->
  `cleanTrip`) before the page sees it; a row whose record has another id or another time is ignored. Limits in the database:
  100 trips per account (deleted ones don't count), 2,000 rows in all (deletion marks stay bounded), 512 KB per trip, an `updated`
  time at most one day in the future. Limit checks take a per-account lock, so parallel requests can't pass them together.
- **One account per device:** the device records its account (`italy-itinerary-sync-owner`) the moment its first sync starts,
  before anything is sent, and marks the first sync finished separately (`italy-itinerary-sync-done`). If a
  different account signs in on it, nothing is uploaded or downloaded, and the Account sheet says why, so a friend signing in on her
  laptop never receives her trips.
- **First sync of a device:** every device names its migrated first trip `first`. If that id is already in the account with another
  time, it is a different trip: this device's copy gets a new id, so both are kept. Deletion marks made before the first sync are ignored.
- **Signing out** (this browser only, as before) leaves the trips on the device; the sheet says so.
- **Not built:** sharing a trip with someone else, choosing what to sync, merging two offline edits field by field, Realtime.
- **Tests:** `knowledge/supabase-auth-engineer/examples/05-trips-rls.mjs` (the migration in a local Postgres) and
  `06-trip-sync.mjs` (merge rules, Store, two devices in Chromium with a stand-in Supabase).
- **Owner:** `supabase-auth-engineer` (Livia), reviewed by `security`.

## 2026-12-10: Sign-ups stay off (only the owner); if ever opened, email confirmation and per-account limits

- **Decision (the owner, 2026-12-10):** she is the only one who signs up, so sign-ups stay **off** and her account was made
  by hand (Add user, Auto Confirm). ~~Opening sign-ups for others stays possible as an **optional** step
  (`docs/setup-supabase-auth.md` step 10); the rules below apply if she ever does.~~ (Replaced on 2026-12-11 by "No
  create-account option": the app has no sign-up screen any more; the rules below would only matter for a new decision.)
- **When open:** **Confirm email** stays on; email goes through her own SMTP sender (Supabase's built-in one is for testing);
  sign-up links come back to `https://tripsg.netlify.app/` (`emailRedirectTo`, PKCE). Each person sees only their own trips
  (Row Level Security). Limits per account, in the database: 100 trips (deleted ones don't count), 2,000 rows in all, 512 KB per
  trip (a 300-stop trip at every `store.js` cap is about 300 KB).
- **If fake accounts appear:** turn sign-ups off again, or add Cloudflare Turnstile to the app (sign-up, sign-in and reset send a
  `captchaToken`) and only then turn on CAPTCHA in Supabase. Turning CAPTCHA on first would stop every sign-in.
- **Links opened in another browser:** with PKCE an email link signs in only the browser that asked. The email is still
  confirmed, so the app says so in plain words and opens **Sign in** (`authLinkOtherBrowser`).
- **Tests:** `knowledge/qa-engineer/examples/04-sign-in-stub.mjs` section 3b (sign-up to signed in, links in another browser),
  `knowledge/supabase-auth-engineer/examples/05-trips-rls.mjs` (limits).

## 2026-12-10: To do list per trip (a fourth view, saved with the trip)

- **Decision (the owner approved the TodoA design, 2026-12-10):** a fourth view, **To do** ("Por hacer"), after By city, By day and
  Budget. A checklist per trip: progress ("7 of 18 done", "84 days to go" with a start date), groups by when (Book now, A month
  before, A week before, My tasks, a folding Packing list), add, tick, edit and delete (an edit sheet, with Undo). No map.
- **Saved fields (store.js, still trip format v: 1):** `trip.todos` = `[{ id, text, group, done, created, from? }]`, oldest first;
  text 1-200 characters (control characters become spaces); group `book | month | week | packing | mine`; at most **200** items
  (the brief said about 300; 200 keeps the worst case, 200 items of 200 three-byte characters, near 150 KB, so a trip stays inside
  the account's 512 KB next to every other list at its cap). Unknown item fields are dropped. `trip.todoHidden` = suggestion ids
  she removed (`gen:bank`, `book:colosseum`), newest 100. Both are absent when empty, cleaned on load, on `updateTrip` and on
  `applyRemote`, so they sync through sync.js with no sync change. Old code keeps both untouched (it keeps unknown trip fields and
  writes only the fields it changes), so no version bump; tested against `git show HEAD:store.js`.
- **Suggestions are not saved until she chooses:** the starter list shows until **Add to my list** or **No thanks**; a removed
  or deleted suggestion goes into `todoHidden` and never comes back. A hidden-id list replaces a "seeded" flag: one rule covers
  No thanks, single removals, deleting a kept suggestion, and a sight added later (offered on its own).
- **Book ahead only from sourced data:** `Ideas.BOOK_AHEAD` (travel.md section 4, dated 2026-12-09, notes in i18n
  `ideasBookNote_*`). A stop matches by its Wikidata id, its exact English name, or, for the four sights also in
  `Budget.TABLE.sights` (Colosseum, Vatican Museums, Uffizi, Tower of Pisa), by that table's name-and-distance rule. Sights with
  a price but no booking source (Last Supper, Pantheon, Louvre, ...) get nothing. Items are marked **Suggested**.
- **Code:** `todo.js` (loaded before app.js), one hook in `renderView`; words in i18n.js (`todo*`); CSS in its own section.
  Two tabs editing the same list at once: the later save wins for the whole list (as for hidden ideas).
- **Tests:** `knowledge/software-architect/examples/12-todo-store.mjs` (cleaning, old code, size, sync records, suggestion rules)
  and `13-todo-browser.mjs` (the tab in Chromium at 390 px). **Owner:** `software-architect` (Vittorio).

## 2026-12-11: Language switch (English / Español)

- **Decision (the owner asked for it; it was planned since 2026-11-29, "Spanish and English, matching the phone's language"):**
  a small **English | Español** control, each language named in itself. Which language shows: the saved choice, else Spanish when
  `navigator.languages[0]` is `es` or `es-*`, else English. Choosing saves it and **reloads the page**.
- **Why reload, not redraw:** most of the words are written into the page when a view is drawn (hundreds of places). One reload
  draws every word, date and number again with nothing left behind, and can't leave a half-English screen. The cost is about a second.
  The trip is in the URL; the view (By city, By day, Budget, To do) and where the focus goes travel in `history.state`
  (`langKeep()` in app.js, `setLanguage()` in i18n.js), so no storage and no extra URL.
- **Saved by `Store`:** `Store.loadLang()` / `saveLang()`, key `italy-itinerary-lang` (`"en"` or `"es"`). A device setting: outside the
  trip keys, so it is never synced. An unknown value is ignored. i18n.js reads it, so `store.js` now loads **before** `i18n.js` on every page.
- **Where the control is:** header and footer of every page (`data-lang-switch="head"` / `"foot"`, built by `i18n.js`). On a phone the
  header copy is hidden on the trip page (little room); its footer copy stays. Targets 44 px, `aria-pressed`, a check mark as well as colour.
- **`<html lang>` follows the language** (it was fixed to `en`). Side effect: Google place search, opening-hours and Wikipedia look-ups
  and the read-aloud voice, which read it, now ask in Spanish. Saved stops keep the city names they were saved with.
- **Dates and numbers follow the language** through one function, `uiLocale()` in i18n.js (all `Intl` calls in app.js use it, and the
  price field is filled back with the language's decimal mark; typing a comma or a point still works). It returns plain `es`
  (`12.345,5`, "4.960 €", "8–10 mar 2027"), because the Budget design asks for a decimal comma (`docs/design/budget/ux.md`) and
  `19-budget-qa.mjs` tests it. **Open question for the owner:** Latin American readers (Mexico, for example) write `12,345.5`;
  returning `"es-419"` gives that. It is a one-line change, and then those three Budget checks change with it.
  Wording keeps the file's existing choices ("móvil", "Añadir", "tú").
- **Text that stays English for now:** the body of `how-it-works.html`, `resources.html` and `guide/index.html`. They carry
  `data-lang-fixed="en"`: when Spanish is on, i18n.js adds a one-line note ("Esta página todavía está solo en inglés.") and marks the text
  `lang="en"`. Also still English: the agents' own knowledge files, Wikipedia descriptions, and the "Unknown author" already saved
  inside cached photo credits (shown as "Autor desconocido" now).
- **QA hook:** the old examples force Spanish by rewriting the line `let LANG = "en";`. Keep that line as it is; the saved-choice pick
  runs only while it still says `"en"`.
- **Test:** `knowledge/qa-engineer/examples/23-language-switch.mjs` (every key has Spanish, no hard-coded English in `index.html`,
  the pick, the switch, persistence, trip and view kept, dates and numbers, no sideways scroll at 320 px).

## 2026-12-11: First-use tips: one small dismissible card per place, no tour

- **Decision (the owner asked for short instructions for newcomers who won't open "How it works"):** a small card, shown only until
  **Got it**, in five places: **My trips** (with no trips, "Start a trip" below the Create your first trip card, so the main action stays
  first; once there are trips, "Your trips" above the list, so a long list doesn't hide it: owner, 2026-12-11), and on the trip page one per view: **By city**, **By day**, **Budget**, **To do**. Each has a title, one to three short
  sentences naming the buttons as they read in the app, **Got it** and a **How it works** link. Never a modal, never a step-by-step tour.
- **Saved:** `Store.loadTipsSeen()` / `saveTipSeen(id)` / `resetTips()`, key `italy-itinerary-tips`, a JSON list of dismissed ids
  (`trips`, `city`, `day`, `budget`, `todo`; anything else is ignored). A device setting, outside the trip keys, so never synced.
  Dismissing one tip leaves the others; a trip that someone opens read-only gets none.
- **Bringing them back:** **Show tips again** in the footer clears the list and says "Tips are back." beside the button (a status line).
- **Accessibility and layout:** real button and link, 44 px high; the card is an `aside` named by its title; after **Got it** focus goes
  to Create your first trip or New trip (My trips) or the **Your trip** heading (trip page) and a status line says where the tips come back.
  Solid `--soft` card like the notices (content layer, not glass), light and dark. At 320 px the icon is hidden to give the words
  its width; no card is taller than about 330 px there (the test checks it).
- **Not added:** a "sign-in is only for the owner" hint (the sign-in sheet already says it, and a fifth line is clutter).
- **Words:** `tipTitle_<id>`, `tipBody_<id>`, `tipsShowAgain`, `tipsBackSay`, `tipHiddenSay` in `i18n.js`; "Got it" and "How it works" reuse
  `tripsGotIt` and `navHowItWorks`. Spanish in "tú", button names in «».
- **Test:** `knowledge/ux-designer-apple-hig/examples/04-first-use-tips.mjs` (first visit in every view, Got it and reload, Show tips again,
  English and Spanish, 320 px, no page errors; `SHOTS=folder` saves 390 px light and dark screenshots).
- **Owner:** `ux-designer-apple-hig` (Wren).

## 2026-12-11: No create-account option; sign-in is for the owner only

- **Decision (the owner, 2026-12-11):** "I want that to work for me only, so I can enter from different devices." The sign-in
  sheet (`index.html`, `agents.html`) has **Sign in**, **Forgot password?** and the **Account** view only. The **Create an
  account** link, the `signUp` view and its `sb.auth.signUp` call in `auth.js`, and the strings `authTitle_signUp`,
  `authSubmit_signUp`, `authCheckEmail` and `authCreateLink` are gone, in English and Spanish. No config flag brings them back:
  opening the app to others would be a new decision.
- **Sign-ups stay off** in Supabase (**Allow new users to sign up**). That setting is the real lock: the public key can still
  call `POST /auth/v1/signup` directly, and Supabase answers `signup_disabled`. Removing the button only stops people from
  reaching a dead end. Nothing in the repo creates users: no secret / `service_role` key, no admin API calls, and the
  `on_auth_user_created` trigger only adds a `profiles` row (role `user`) after a user exists.
- **Wording:** the sheet says sign-in is for the site owner, and that the app works fully without it, with trips saved on this
  device (`authStaysSaved`). If someone without an account gets through (for example with Google, once it's on), they see
  `authError_signup_disabled`: "Sign-in is only for the owner of this site. The app works fully without it."
- **Replaces:** the optional "open sign-ups for the class" step (`docs/setup-supabase-auth.md` step 10, now "Other people's
  accounts"). A trusted person can still be added by hand in Supabase (Add user).
- **Tests:** `knowledge/qa-engineer/examples/04-sign-in-stub.mjs` (no sign-up control on either page, in either language, and no
  request to `/auth/v1/signup`).
- **Owner:** `supabase-auth-engineer` (Livia), reviewed by `security`.

## 2026-12-11: The Agents page shows visitors only the team's names and descriptions

- **Decision:** anyone who isn't the signed-in `super_admin` (signed out, signed in without the role, sign-in not set up, or
  the sign-in library failed) sees only the team list on `agents.html`: each agent's name, role and personality line. No
  "Get your team ready" checklist, no setup card or banner, no message box, Send, mic or read aloud, no "Ask the whole team"
  row, and rows aren't links (tapping does nothing). The intro and tagline are worded for visitors.
- **Why:** the owner asked that people who follow the link don't see her setup steps or server-key hints.
- **How:** the page starts as the visitor view in the HTML (`<main class="console visitor">`, `#chat` hidden), so nothing
  flashes while sign-in loads. `console.js` switches to the console only when `ItineraryAuth.role` (read from
  `public.profiles`) is `super_admin`, and back on sign-out (chats are dropped from memory and the page). The header's
  sign-in button reads **Owner sign in** on this page while nobody is signed in; it opens the existing sheet.
- **Not a lock:** this is display only. Every `/api/` function still checks the token and role on every request.
- **Tests:** `knowledge/qa-engineer/examples/05-agent-console.mjs`, `06-console-independent-qa.mjs`, `07-team-mode.mjs`,
  `knowledge/supabase-auth-engineer/examples/04-admin-link-on-pages.mjs` (agents.html under the real CSP).
- **Owner:** `agent-console-engineer` (Enzo); `security` to review.

## 2026-12-11: Sign in is for the owner only, so visitors don't see it

- The owner asked to hide the header **Sign in** from everyone but her. Sign-ups are off, so nobody else can use it anyway.
- On the trip page the header button shows only when someone is signed in, or on a device where she signed in before
  (`Store.loadOwnerDevice()`, key `italy-itinerary-owner-device`, set by `auth.js` on sign-in, kept after sign-out).
- Everywhere else she uses a quiet **Owner sign in** button in the footer, which opens the same sign-in sheet. agents.html is unchanged.
- This hides a button; it is not a security control. Accounts are protected by sign-ups being off and by Row Level Security.

## 2026-12-11: No "Keep on <day>" button when a stop was moved off a day it is closed

- When the day planner moves a stop because it is closed that day, the row says so ("Closed on Wednesday. Moved to …") with no
  button to put it back. Keeping a place on a day it's closed makes no sense (owner). Move still lets her pick any day by hand.

## 2026-12-11: Installable app = a PWA (free, no store)

- **Decision:** The owner wants the app installable on Windows and phones for free. We ship a Progressive Web App:
  `manifest.webmanifest`, `sw.js`, `icons/`. Edge and Chrome offer **Install**; phones use their own install menu.
- **Offline:** `sw.js` keeps the app shell (HTML, CSS, JS, icons), network first for HTML and JS so a deploy shows at once,
  stale-while-revalidate for the rest. Saved trips live in `localStorage`, so they open offline. It never caches or even
  answers requests to Google Maps/Places, Photon, Nominatim, Wikipedia/Wikidata, Supabase or `/api/` (Google's terms, freshness).
- **Release rule:** bump `CACHE` in `sw.js` when a shell file is added or renamed (new files must be listed in `SHELL`).
- **No store listing now.** Later options: Microsoft Store via PWABuilder (free route; confirm current fees first)
  or Google Play via a Trusted Web Activity. Not planned.
- **Not done:** `display_override` with `window-controls-overlay` (would need header changes), an in-app Install button.
- **Owner:** `mobile-pwa` (Nico); `netlify-engineer` for the headers; `security` to review.

## 2026-12-11: Agent Console chat is off; the owner sees the team list like visitors

- The owner decided not to set up the chat (no `GITHUB_TOKEN` or `ANTHROPIC_API_KEY` in Netlify) and asked to hide the
  "Get your team ready" checklist.
- `window.AGENT_CHAT_ON = false` in config.js. With it off, console.js keeps everyone, a signed-in super_admin too, on the
  visitor view (names and descriptions) and makes no `/api/` calls. Set it to `true` after adding both keys to turn the
  console back on. The Netlify Functions still check the token and role on every request either way.

## 2026-12-11: An "Install app" button at the bottom of the main page

- The owner asked for an install button that goes away once the app is installed. It sits in the footer of index.html.
- Edge and Chrome: it shows only after the browser fires `beforeinstallprompt` (they don't while the app is installed),
  opens the browser's own install prompt, and hides after the answer and on `appinstalled`.
- iPhone and iPad Safari have no install prompt: the button shows and tells her to tap Share, then Add to Home Screen.
  It is hidden when the page runs as the installed app (`display-mode: standalone` or `navigator.standalone`).
- Firefox on a computer can't install web apps, so nothing shows there.
- Test: `knowledge/mobile-pwa/examples/06-install-button.mjs`.

## 2026-12-11: First revenue feature: GetYourGuide affiliate booking links

- **Decision (owner):** the app earns through GetYourGuide's free affiliate program. Facts checked December 2026 at
  partner.getyourguide.support: deep links carry `partner_id`; attribution is a first-party cookie for 31 days; commission is at
  least 8%. The search link is `https://www.getyourguide.com/s/?q=<query>&partner_id=<id>` (built with `URL` and `URLSearchParams`;
  the owner verifies the search page format on the live site).
- **Where:** a small **Tickets and tours ↗** link in a stop's expanded row (By city and By day) and in the Budget price sheet of a
  ticket line. Shown for museums, monuments and churches, and for stops with no known type unless the name says food, lodging or
  transport; never for parks and squares (free) or for restaurants, cafes, hotels, stations. Query: "<name> <city>" (the city is left
  out when the name already holds it). No per-city link for now: quiet is the rule. Never an ad, never blocks a flow, never opens by itself.
- **Partner ID:** `window.GYG_PARTNER_ID` in `config.js`. It is a public value (it is in every link), not a secret. Used only when it
  matches `/^[A-Z0-9]{4,20}$/i`; otherwise the link is built without `partner_id` (it works and earns nothing).
- **Disclosure (FTC and EU):** one plain line with every link: "Booking links go to GetYourGuide. If you book, we may earn a
  commission at no extra cost to you." (English, and Spanish with "tú", `gygNote` in `i18n.js`). Links use `rel="sponsored noopener noreferrer"`
  and `target="_blank"`, and their accessible name says they open GetYourGuide in a new tab.
- **No tracking on our side:** no script, no new host fetched, no click counting, no analytics. The CSP needs no change (navigation only).
  Works signed out, offline (a link) and on read-only trips.
- **Not built:** Pro and payments. This is the only revenue feature so far.
- **Known limit:** a stop's type may be guessed later from a Wikipedia description; a row already drawn keeps its link until the next redraw.
- Setup for the owner: `docs/pitch/affiliate-setup.md`. Test: `knowledge/ux-designer-apple-hig/examples/05-booking-links.mjs`.
