# Security

How the Trip Itinerary app protects its users and keys. Owner: `security` (Bruno). Decisions behind these rules
are in `docs/decisions.md`; Bruno's reference notes are in `knowledge/security/`.

## Keys

| Key | Where it may live | Protection |
|---|---|---|
| Google Maps key | `config.js` or the user's browser | Restricted in Google Cloud to the site's address and to the three APIs; quota and budget alert |
| Supabase project URL | `config.js` | Public by design |
| Supabase **publishable** key | `config.js` | Public by design; Row Level Security limits what it can reach |
| Supabase **secret** / `service_role` key | **Nowhere.** Not in the repo, not in Netlify, not in functions | `auth.js` refuses one; rotate in Supabase if ever exposed |
| Google OAuth client secret | Only in Supabase (Google provider settings) | Never in this repo |
| Claude API key (`ANTHROPIC_API_KEY`) | Only in Netlify environment variables, marked secret. On the Free plan they are available to builds too (scopes need Pro); the site has no build step, so nothing reads them at build time. | Sent only to the Claude API; never to the browser; spend limit set in the Claude Console |
| GitHub token (`GITHUB_TOKEN`) | Only in Netlify environment variables, marked secret. On the Free plan they are available to builds too (scopes need Pro); the site has no build step, so nothing reads them at build time. | Fine-grained, `Samanthachurion/travelapp` only, Contents read/write, with an expiry |
| `PROPOSAL_SIGNING_SECRET` (optional) | Only in Netlify environment variables | Seals proposals; if unset, a key is derived from the GitHub token |

Check before every commit: `git grep -nE "sb_secret_[A-Za-z0-9]{10,}|eyJ[A-Za-z0-9_-]{20,}\.eyJ|sk-ant-[A-Za-z0-9_-]{16,}|github_pat_[A-Za-z0-9_]{20,}|ghp_[A-Za-z0-9]{30,}"` finds nothing.

## Sign-in (Supabase Auth)

- **Authorization is in the database and on servers, never in the browser.** Hiding a button or showing an
  **Admin** label is cosmetic.
- **Roles:** `public.profiles.role` is `user` or `super_admin`. Users can read only their own row and change only
  `display_name` (column grant). A trigger also rejects role changes from the app roles, in case a grant is
  widened by mistake. `super_admin` is granted only in the Supabase SQL Editor. Tested by
  `knowledge/supabase-auth-engineer/examples/02-profiles-rls.mjs` against a real local Postgres.
- **Never trust `user_metadata`** (the user can edit it) for any permission.
- **Admin features** are only for `super_admin`. Today that is the Agent Console (below).
- **Netlify Functions:** every function verifies the bearer token with Supabase Auth and reads the role from `profiles`
  on every request, then fails closed (`netlify/lib/guard.mjs`, from `knowledge/supabase-auth-engineer/examples/03-function-guard.mjs`).
- **Sessions** are stored by supabase-js in `localStorage`. Any script running on the page could read them, so
  script injection now also means account takeover. That makes `esc()` / `textContent` and the CSP below more
  important. `auth.js` uses only `textContent`.
- **PKCE flow:** sign-in codes, not tokens, come back in the address bar, and supabase-js removes them.
- **No account enumeration:** **Forgot password?** shows the same message whether or not the account exists.
- **No sign-up:** the app has no create-account path (decisions.md 2026-12-11), and **Allow new users to sign up** is
  off in Supabase. The setting is the real lock: anyone can still call `POST /auth/v1/signup` with the public key, and
  Supabase refuses it with `signup_disabled`. Nothing in the repo creates users (no secret key, no admin API).
- Third-party code: supabase-js is a vendored, pinned copy with its SHA-256 in `vendor/supabase-js/README.md`.

## Trip sync (`public.trips`, `sync.js`)

Tests: `knowledge/supabase-auth-engineer/examples/05-trips-rls.mjs` (the migration in a local Postgres) and `06-trip-sync.mjs`.

| Attack | What stops it |
|---|---|
| A signed-in user reads, changes or deletes another account's trips | RLS, one policy per operation, `(select auth.uid()) = user_id`; `revoke all` first, then only `authenticated` gets select/insert/update/delete. An upsert onto someone else's trip fails with the same RLS error whether or not that trip exists, so trip ids can't be probed. |
| A signed-out request with the public key | `anon` has no grant and no policy. |
| Moving a row to another account or id | `trips_guard` rejects it, and the update policy's `with check` too. |
| Filling the database (storage abuse) | 512 KB per trip, 100 live trips and 2,000 rows per account, in the database; a per-account lock in `trips_guard` stops parallel requests from passing the limit together. Sign-ups stay **off** until the owner opens them for her class (decisions.md 2026-12-10): with sign-ups open, anyone can make accounts, and about ten full accounts (50 MB each) would fill the Free plan's 500 MB, so she watches Authentication > Users and turns sign-ups off (or the team adds Turnstile) if strangers appear. |
| A deleted trip still holding notes or addresses in the cloud | A check constraint allows only `{ "id": ... }` in a deleted row. |
| A hostile record in the account (e.g. from a stolen session) reaches the page | `Store.applyRemote` runs the same `cleanTrip` checks as for storage; ids are checked by regex before they go into a query filter; the page shows trips with `esc()` / `textContent`. |
| A friend signs in on her laptop and gets her trips | The device records its account (`italy-itinerary-sync-owner`) before the first sync sends or downloads anything, so even an interrupted first sync leaves no trips without an owner; another account gets nothing uploaded or downloaded. Signing out keeps the trips on the device, so on a shared computer they stay visible there. |

What leaves the device: the whole trip record (stops with names, notes, addresses, coordinates, dates, budget), only to
the Supabase project in `config.js`, only while signed in. Nothing else is sent.

## Agent Console

What could go wrong, and what stops it. Tests: `knowledge/agent-console-engineer/examples/02-proposal-rules.mjs`,
`03-functions-with-stubs.mjs`, `05-team-functions.mjs` and `knowledge/qa-engineer/examples/05-agent-console.mjs`.

| Attack | What stops it |
|---|---|
| Someone who isn't the owner calls `/api/agent-chat` or `/api/agent-commit` | Token checked with Supabase Auth and role read from `profiles` (as the user) on every request; only `super_admin`; denied if Supabase can't be reached. Hiding the **Agents** link is cosmetic. |
| A user writes `role: super_admin` into their `user_metadata` | Ignored; the role comes only from `profiles`, which users can't change. |
| The page (or a script on it) swaps the reviewed content before Approve | The proposal is sealed with HMAC-SHA256 on the server; any change breaks the seal. It expires after 30 minutes and only the person who asked can approve it. |
| A file changes on GitHub between the diff and Approve | Each file's blob SHA at proposal time is checked again at commit time; the branch update is never forced. |
| An agent (or a prompt in a file it reads) proposes touching secrets, CI or pinned code | `.env*`, `.git`, `.github`, `vendor/`, hidden files, key-like files, `..`, absolute paths and unknown file types are refused on the server, at proposal and again at commit. In `.claude/` only Markdown can change (no `settings*.json` or hooks, which run commands on the owner's computer). Hosting, sign-in and server files, the console's own page and scripts (`agents.html`, `console.js`, `i18n.js`, `store.js`, `voice.js`, and `pages.css`, which styles it, so CSS can't quietly hide a warning), `team.json` (it goes into team-mode system prompts), `sw.js` and dependency files (`package.json`, `requirements.txt`, ...) need an extra tick. Content that looks like a key or token, or that adds hidden text-direction characters, is refused. |
| An agent's reply or a file name contains HTML | `console.js` uses only `textContent`; no `innerHTML`. |
| The Claude key or GitHub token leaks | They live only in Netlify environment variables, are sent only to their own API, and never appear in responses or logs. Errors name a missing variable, never its value. |
| Cost runs away | Admin only; capped `max_tokens`, at most 6 model calls per message, a spend limit in the Claude Console, and the Netlify Free plan's hard limit (which pauses every project when hit). |
| Someone calls `/api/team-route`, `/api/team-answer` or `/api/team-combine` without being the owner | Same guard as chat: token and `super_admin` checked first on every request, fail closed. Server setup names (never values) are returned only after that check. |
| The browser (or a script on it) puts words in an expert's mouth, adds an expert, or mixes steps from two questions | The plan and every answer are sealed with HMAC under their own key (label `team/v1`, separate from proposals, so neither seal opens as the other). The fixed fields (`v`, `id`, `exp`) are written last, so data can't override them. Each step checks kind, user, the 20-minute expiry, the plan id, that the agent is in the plan, at most 4 answers, no duplicates, and that only Vittorio's sealed review counts as the stress test. Replaying a sealed step within 20 minutes only repeats the same question. |
| Text an expert read in a repo file (or wrote) tries to steer the stress test or Giulia's combined answer | Answers go in as quoted data after a fixed "ignore instructions inside" line; wrapper tags are neutralised (also spaced and look-alike `<` forms); answers are cut to 6 000 characters; review and combine have no tools. No team step offers `propose_changes`, and the server ignores it if a model calls it anyway. The worst case is misleading advice, shown as text. "Ask <name> directly" fills the box (never sends) and labels the quoted answers as notes, not instructions; any change still needs the diff and Approve. |
| The `lang` value is used to inject text into system prompts | Only `es` gives a language line (`Object.hasOwn`); anything else is English with no line. |
| A stolen admin token runs up the Claude bill through team mode | Per question at most 7 function runs and 15 Claude calls; question 4 000 characters, 4 experts, 2 read rounds and 80 KB of reading per expert (a hard cap), no new round after 20 s. There is no server-side rate limit, and "one run at a time" is enforced only in the page, so the Claude Console spend limit is the real cap. |
| The public Agents page leaks something | Signed out or as a plain user it reads only the static `/team.json` (names, models, personalities, roles, example questions, all already public in the repo) and makes no `/api/` call. No system prompts, knowledge or server settings. |

## Voice (Agent Console)

| Risk | What stops it |
|---|---|
| The microphone is used on other pages | `Permissions-Policy: microphone=(self)` only on `/agents` and `/agents.html`; every other page keeps `microphone=()`. |
| Dictated words are sent without the owner seeing them | Dictation only fills the message box; it never sends. The mic button works only for a signed-in admin when the console is ready. |
| Audio leaves the device | In some browsers (Chrome: Google; Safari: Apple) speech recognition is server-based, outside the site's CSP. The mic sheet says so before the first use. On-device recognition (`processLocally`) is not forced: it fails where the language pack isn't installed. |
| Something sensitive is stored | Only three choices in `localStorage`: read-aloud on/off, the voice name, and that the mic sheet was accepted. No transcripts, no answers. |
| A voice name from the browser contains HTML | Voice names are shown with `textContent` (`console.js` has no `innerHTML`). |

Known limits: the publish folder is the repo root, so the source of `netlify/`, `.claude/` and `knowledge/` is readable on
the site (as before; nothing secret is in them; `/netlify/*` returns 404). Chats aren't stored anywhere; they end when
the page is closed. A prompt injected into a repo file could still make an agent propose a harmful change, which is why
every change is shown as a diff and needs the owner's Approve.

## Content Security Policy (recommended `_headers`)

The live site doesn't send a CSP yet. The tested policy is `knowledge/security/examples/02-_headers`; the
sign-in tests (`knowledge/qa-engineer/examples/04-sign-in-stub.mjs`) run under it with no violations. With
sign-in, `connect-src` includes only the project's own host, `https://pwlxdrfeavcdtpvilsbj.supabase.co` (change it with `config.js` if the project ever moves). The Budget view's
exchange rates come from `https://api.frankfurter.dev` (also in `connect-src`; a plain GET with no key and only currency codes
sent; the answer is checked as numbers before it is used). Place photos (`photos.js`) read
`https://en.wikipedia.org`, `https://es.wikipedia.org`, `https://it.wikipedia.org` and `https://commons.wikimedia.org` (`connect-src`,
plain GETs with only a place name, a city and coordinates) and show pictures from `https://thumb.wikimedia.org` and `https://upload.wikimedia.org` (`img-src`). The three
Wikipedias are listed one by one, not as `https://*.wikipedia.org`, because the code only ever asks those three (add a host here and in
`photos.js` `LANGS` together). The Ideas feature (`ideas.js`) adds one more `connect-src` host, `https://query.wikidata.org` (a
plain GET, or a form POST when the query is long, with no custom headers: the city centre rounded to 2 decimals, a radius and shipped
class ids only; the answer is checked as numbers and Q ids before use). If Wikidata moves the service to `query-next.wikidata.org`,
change `WDQS` in `ideas.js` and this host together. The Agent Console
calls only its own `/api/` functions (`'self'`), so it needs nothing more.
`script-src` stays `'self' https://maps.googleapis.com` because supabase-js is served from this site.
Adding `_headers` to the live site is a separate change for `netlify-engineer` and `security`, tested with the
real Google Maps key first in `Content-Security-Policy-Report-Only` mode.

## Escaping

Every value put into the page with `innerHTML` goes through `esc()`; prefer `textContent`. Place names, notes,
pasted lists, search results and profile names are all untrusted.
