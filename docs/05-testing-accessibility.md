# 05. Testing and accessibility

Researched Dec 4, 2026. Target: **WCAG 2.2 level AA** on phones first.

## Test layers

| Layer | Tool | What it covers |
|---|---|---|
| Unit | Vitest | grouping and scheduling logic, opening hours parsing, path allow list, session signing, model mapping, provider adapters (with recorded responses) |
| Function | Vitest calling the handler with a web `Request` | status codes, auth required, validation errors, rate limit config present, no secret in responses |
| End to end | Playwright | full user flows on mobile viewports, offline mode, service worker update, console flows with mocked Claude and GitHub |
| PWA install check | Playwright with Chromium and the DevTools Protocol | manifest parses, icons present, `Page.getInstallabilityErrors` returns no errors |
| Performance and quality | Lighthouse CI | performance, accessibility, best practices, SEO budgets on key pages |
| Accessibility | `@axe-core/playwright` plus manual checks | automated WCAG rules, then screen reader and keyboard checks by a person |
| Real devices | iPhone (Safari) and Android (Chrome) | install, offline use, push (later), touch targets |

### Notes per layer

- **Never call the real Claude, GitHub or Pointify APIs in CI.** Mock them at the adapter boundary. Keep a separate, manual "smoke" script that hits real APIs with test keys.
- **Lighthouse no longer has a PWA category.** It was removed in Lighthouse 12.0.0 (Chrome 126 DevTools). Use DevTools Application > Manifest by hand, and the DevTools Protocol method `Page.getInstallabilityErrors` in CI, for installability. Use Lighthouse for performance, accessibility, best practices and SEO.
- **Playwright projects:** run at least `Mobile Safari` (WebKit, iPhone profile) and `Mobile Chrome` (Pixel profile). WebKit in Playwright is not real iOS Safari, so keep the real device check before each release.
- **Offline test:** load a trip, call `context.setOffline(true)`, reload, and assert the itinerary still shows.
- **Service worker update test:** deploy version A, then B; assert the "New version available" banner appears and nothing reloads by itself.
- **Netlify locally:** use `netlify dev` or the Netlify Vite plugin so functions, Blobs and environment variables behave like production.
- Run Playwright with `--trace off` in CI unless a test fails and you need a trace.

### Must have security tests for the Agent Console

- Every console endpoint returns `401` without a valid session cookie.
- A tampered or expired cookie is rejected.
- `POST` with a wrong `Origin` header is rejected.
- Login lockout triggers after the set number of failures.
- Allow list: each of these paths is rejected: `../x`, `/etc/passwd`, `netlify/functions/a.mts`, `.github/workflows/x.yml`, `.claude/agents/x.md`, `package.json`, `src/../netlify.toml`, `src\\x.ts`, `.env`.
- Approve twice on the same proposal creates only one commit.
- A stale proposal (main moved and a touched file changed) is not committed.
- No response body or log line contains the value of any secret environment variable (test with fake secrets).

## Accessibility for this app

Automated tools catch only part of the problems. Playwright's own guide says to combine automated scans with manual checks.

### Automated

```ts
import { test, expect } from "@playwright/test"
import AxeBuilder from "@axe-core/playwright"

test("day plan has no automatic a11y violations", async ({ page }) => {
  await page.goto("/trip/demo/day/1")
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze()
  expect(results.violations).toEqual([])
})
```

Run it on: home, import, trip setup, day plan (list and map), suggestion sheet, share, console login, console chat, proposal diff.

### WCAG 2.2 points that matter most here

- **2.5.7 Dragging Movements:** reordering stops by drag and drop needs a non drag way too (Move up, Move down, "Move to day..." menu).
- **2.5.8 Target Size (Minimum):** touch targets at least 24 by 24 CSS pixels (aim for 44 by 44 on mobile).
- **2.4.11 Focus Not Obscured:** sticky headers, bottom sheets and the install banner must not hide the focused element.
- **3.3.8 Accessible Authentication:** the console password field allows paste and password managers.
- **1.4.3 Contrast** and **1.4.11 Non-text Contrast:** map pins, route lines and day colors need enough contrast and must not rely on color alone (add day numbers and labels).
- **1.3.1 Info and Relationships:** the day plan is an ordered list with real headings per day, not just a map.
- **Maps:** every map view has an equal list view with the same information (name, time, walking minutes, open or closed).
- **Status messages (4.1.3):** "Plan ready", "Museum moved to Wednesday", "Saved offline" are announced with a live region.
- **Streaming chat in the console:** announce when a reply finishes rather than every token; keep the chat log as a list with clear author labels.
- **Motion:** respect `prefers-reduced-motion` for map animations and transitions.
- **Language:** set `lang` on `<html>`; the owner and many users are bilingual (English and Spanish), so plan for translated UI later.

### Manual checks before each release

- VoiceOver on iPhone: import a list, read the plan, move a stop to another day.
- TalkBack on Android: same flow.
- Keyboard only on desktop: every action reachable, visible focus, no traps in dialogs or bottom sheets.
- Zoom to 200% and with large system text: no cut off text, no horizontal scrolling on the plan.

## Definition of done for any feature

- Unit and function tests pass; new logic has tests.
- Playwright flow for the feature passes on Mobile Safari and Mobile Chrome profiles.
- axe scan of affected pages has no violations.
- Works offline if it is part of viewing a trip.
- No new secret reaches the browser bundle (search the build output for key prefixes such as `sk-ant-`, `pt_live_`, `github_pat_`).

## Sources

- Playwright, Accessibility testing: https://playwright.dev/docs/accessibility-testing
- Lighthouse 12.0.0 release notes (PWA category removed): https://github.com/GoogleChrome/lighthouse/releases/tag/v12.0.0
- Chrome, Revisiting Chrome's installability criteria: https://developer.chrome.com/blog/update-install-criteria
- DevTools Protocol, Page.getInstallabilityErrors: https://chromedevtools.github.io/devtools-protocol/tot/Page/#method-getInstallabilityErrors
- W3C, WCAG 2.2: https://www.w3.org/TR/WCAG22/
- Netlify CLI local development: https://docs.netlify.com/api-and-cli-guides/cli-guides/local-development/
