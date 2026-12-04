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
3. When each key is added, tick "Contains secret values". Netlify's pricing page lists Secrets Controller on every plan, Free included, so this works today (see the next section). Applied to `docs/security.md` on Dec 4, 2026.

## Account settings checked on Dec 4, 2026

Read in the Netlify and GitHub dashboards with Claude in Chrome, read only. Nothing was changed.

| Where | Found | What it means |
|---|---|---|
| Netlify > itineraryit > Environment variables | "No environment variables set for this project." | `ANTHROPIC_API_KEY`, `GITHUB_TOKEN` and `PROPOSAL_SIGNING_SECRET` don't exist yet. The Agent Console functions on the live site can't call Claude or commit until they are added. |
| Netlify > itineraryit > Security | Firewall Traffic Rules, WAF (locked, needs an upgrade) and OAuth. No Secrets Controller section. | Expected. Secrets Controller is not a separate page; it is the "Contains secret values" box on each variable. |
| Netlify pricing page | Secrets Controller included on all plans, Free too. "Smart secret detection" (scanning for secrets that were never marked) needs Personal or higher. | Mark every key as secret by hand. Netlify's 2023 launch post limited Secrets Controller to Enterprise and Open Source plans, so older guides are out of date. |
| GitHub > Settings > Fine-grained tokens | "No fine-grained tokens created." No classic tokens either. | The token for the console still has to be made. |
| GitHub > Itinerary > Settings > Branches and Rulesets | No branch protection rules and no rulesets. | `main` can be force pushed or deleted by anyone with push access, including a leaked token. |

### Status after setup (Dec 4, 2026)

- Done: fine-grained token for `Samanthachurion/travelapp` only (Contents read and write), saved in the Netlify project `tripsg` as `GITHUB_TOKEN` (secret), with `GITHUB_REPO` set to `Samanthachurion/travelapp`.
- Done: branch ruleset "Protect main" on travelapp, active, with Restrict deletions and Block force pushes. No pull request rule, because the console commits straight to `main`.
- Done: Google Maps key restricted to the three Maps APIs and to `https://tripsg.netlify.app/*`.
- Skipped for now: `ANTHROPIC_API_KEY` (the API has no free plan) and the Supabase variables. The planner works without them; the Agent Console shows its setup checklist.

### Setup order

1. **GitHub token.** Create a fine-grained token with repository access to `Itinerary` only and the permission **Contents: Read and write** (Metadata: Read is added by GitHub). Give it an expiry date and put a reminder in the calendar to rotate it.
2. **Netlify variables.** Add `ANTHROPIC_API_KEY`, `GITHUB_TOKEN` and `PROPOSAL_SIGNING_SECRET` (a long random string, for example from `openssl rand -hex 32`) and tick "Contains secret values" on each. On the Free plan they apply to all scopes (see above).
3. **Ruleset on `main`.** Add a branch ruleset that targets `main` and turns on **Restrict deletions** and **Block force pushes**. Don't turn on "Require a pull request before merging" unless the console is changed to open pull requests: the Approve button commits straight to `main` through the token, and that rule would block it.
4. **Two-factor sign-in** on both the Netlify and GitHub accounts, since either one can read or replace these keys.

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
- Netlify, Pricing (Secrets Controller and Smart secret detection by plan): https://www.netlify.com/pricing/
- GitHub, About rulesets: https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets
