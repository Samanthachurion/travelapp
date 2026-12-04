# 03. Netlify Free plan note

Itinerary's `docs/decisions.md` keeps the site on the Netlify Free plan (decision of 2026-11-29). This note lists what that plan does not include, according to Netlify's docs checked on Dec 4, 2026, and one line in Itinerary's `docs/security.md` that should be corrected.

**Confirmed on Dec 4, 2026 through the Netlify connector:** the team that owns `itineraryit` ("FAU") is on the **Free** plan, has 1 member (the owner), and does not enforce MFA. Turning on two-factor sign-in for the Netlify account is worth doing, because that account can read and change the Claude key and the GitHub token.

## Environment variable scopes are Pro and Enterprise only

Netlify's "Environment variables overview" marks **Scopes** (Builds, Functions, Runtime, Post processing) with: "This feature is available on Pro and Enterprise plans." By default, "environment variables apply to all scopes."

Itinerary's `docs/security.md` says the Claude key and the GitHub token live "Only in Netlify environment variables (secret, Functions scope)". **On the Free plan they can't be limited to Functions**, so `ANTHROPIC_API_KEY`, `GITHUB_TOKEN` and `PROPOSAL_SIGNING_SECRET` are also available during builds.

**Why the risk is low today:** `netlify.toml` has `command = ""` and publishes the repo root, so nothing runs at build time that could read or print them.

**When it would matter:**

- adding a build command or a build plugin (for example for a PWA tool or a bundler)
- adding Capacitor or any framework with a build step
- a dependency that runs install scripts during a build

Then a build step could read the keys or print them in the build log.

**Suggested actions:**

1. Change that line in Itinerary's `docs/security.md` to: "Only in Netlify environment variables, marked secret. On the Free plan they are available to builds too (scopes need Pro); the site has no build step, so nothing reads them at build time."
2. Add a rule to Itinerary's `docs/decisions.md`: any change that adds a build step needs a `security` review of build time access to secrets first, or a move to Pro so the keys can be scoped to Functions.
3. Check in the Netlify UI that each key is marked "Contains secret values". Whether the Secrets Controller is fully available on the Free plan was **not verified** this round.

## Other Free plan limits that touch the app

| Feature | Free plan | Effect on the Itinerary app |
|---|---|---|
| Password protection for the site | Not available on credit based Free and Personal plans | None. The console already uses Supabase sign-in with `super_admin`, which is the better design. |
| Background functions (15 minutes) | Available on credit based plans, Free included | An option if a console task ever needs more than 60 seconds; today the browser runs each step separately. |
| Synchronous and streaming functions | 60 seconds, 20 MB streamed | Same as other plans |
| Credits | 300 a month, hard limit; at the limit **every project on the account pauses** until the next cycle (from Itinerary's own `knowledge/netlify-engineer/docs/netlify-free-plan.md`) | A Pointify integration or heavy console use spends the same credits as the planner, so keep public endpoints behind sign-in |
| Function `rateLimit` config | **Not verified.** Netlify's Rate limiting page says "Full functionality is available on Enterprise plans" but does not say which parts work on Free | Itinerary's `docs/security.md` notes there is no server side rate limit today. Check this before adding public `/api/` endpoints. |
| Memory or vCPU settings | Pro and Enterprise only | Default 1024 MB is enough today |

## Sources

- Netlify, Environment variables overview: https://docs.netlify.com/build/environment-variables/overview/
- Netlify, Password protection: https://docs.netlify.com/manage/security/secure-access-to-sites/password-protection/
- Netlify, Background Functions: https://docs.netlify.com/build/functions/background-functions/
- Netlify, Functions configuration (default values, memory): https://docs.netlify.com/build/functions/configuration/
- Netlify, Functions API (`rateLimit`): https://docs.netlify.com/build/functions/api/
- Netlify, Rate limiting: https://docs.netlify.com/manage/security/secure-access-to-sites/rate-limiting/
- Netlify, Secrets Controller: https://docs.netlify.com/build/environment-variables/secrets-controller/
