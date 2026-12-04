# 03. Architecture: static Netlify site plus Netlify Functions

Researched Dec 4, 2026 from Netlify's docs (Sources at the end).

## Shape of the system

```
Phone / browser (PWA)
  ├─ static files from Netlify CDN (HTML, JS, CSS, icons, manifest, sw.js)
  ├─ IndexedDB: the user's trips (works offline)
  └─ fetch("/api/...")  ──►  Netlify Functions (Node, TypeScript)
                               ├─ /api/places/*     ─► places + routing provider (to be chosen)
                               ├─ /api/travel/*     ─► Pointify public API (server only)
                               ├─ /api/console/*    ─► Claude API + GitHub API (password gated)
                               └─ Netlify Blobs     ─► jobs, proposals, sessions, counters
```

Principles:

1. **The browser holds no secrets.** Every key lives in a Netlify environment variable that only Functions can read.
2. **Static first.** Pages and the app shell are static files. Functions only do work that needs a secret or a server.
3. **The user's trip lives on the device first** (IndexedDB), so the app works offline. Server storage for sharing and team trips comes later.
4. **Every function is small and does one job**, with its own route, method and rate limit.

## Netlify facts that shape the design

### Function limits (Functions configuration, "Default values")

| Setting | Value | Configurable |
|---|---|---|
| Synchronous execution limit | **60 seconds** | No |
| Streaming responses | **60 seconds**, **20 MB** response | No |
| Background execution limit | **15 minutes** | No |
| Scheduled function limit | 30 seconds | No |
| Buffered request or response payload | 6 MB (about 4.5 MB for binary, because of Base64) | No |
| Background function request payload | **256 KB** | No |
| Memory | 1024 MB default, 1024 to 4096 MB on credit based Pro and Enterprise | Yes |
| Default region | `cmh` (US East, Ohio) | Yes |

Consequences:

- A chat reply from Claude must finish streaming within 60 seconds. Use a sensible `max_tokens` and effort level for chat.
- Anything longer (an agent that plans several file changes) runs as a **background function** and reports progress through Blobs. See [04-agent-console.md](04-agent-console.md).

### Writing functions

- Files go in `netlify/functions/`. A modern function is a default export that receives a web `Request` and a Netlify `Context` and returns a `Response`.
- Routing and settings live in an exported `config`: `path`, `method`, `rateLimit`, `background`, `memory`, `region`.
- **Streaming:** return a `Response` whose body is a `ReadableStream`, with `content-type: text/event-stream` for SSE.
- **Background:** set `config.background = true`. The caller gets an empty `202` at once. On error, Netlify retries after 1 minute, then again 2 minutes later, so background work must be **idempotent**. Background functions cannot stream.
- `context.waitUntil(promise)` runs short follow up work after the response is sent (logging, analytics), still within the function's time limit.
- **Rate limiting in code:**
  ```ts
  export const config: Config = {
    path: "/api/console/login",
    method: "POST",
    rateLimit: { windowLimit: 5, windowSize: 60, aggregateBy: ["ip", "domain"] },
  }
  ```
  `action` can be `rate_limit` (the default) or `rewrite` to another path.

### Environment variables

- Set secrets in the **Netlify UI, CLI or API**, not in `netlify.toml` (the toml file is in the repository, and its variables are not available to Functions anyway).
- Mark secrets as **"Contains secret values"** (Secrets Controller) for extra protection and secret scanning.
- **Scopes** let us limit a variable to Functions only. Scopes are a **Pro and Enterprise** feature. On the Free plan, do not put any secret in a variable whose name a build tool would expose to the browser (for example a `VITE_` prefix with Vite).
- Different values per deploy context are possible (production, Deploy Previews, branch deploys, local development). Use test keys for previews.
- Limits: keys up to 255 characters, values up to 5,000 characters. Changes are recorded in the team audit log.

Planned variables:

| Name | Scope | Used by |
|---|---|---|
| `ANTHROPIC_API_KEY` | Functions | Agent Console chat and jobs |
| `POINTIFY_API_KEY` | Functions | travel provider adapter (`pt_test_` in previews) |
| `PLACES_API_KEY` | Functions | places and routing adapter (provider to be chosen) |
| `GITHUB_TOKEN` | Functions | Agent Console approve and commit |
| `GITHUB_REPO` | Functions | `samanthachurion/travelapp` |
| `CONSOLE_PASSWORD_HASH` | Functions | console login check |
| `CONSOLE_SESSION_SECRET` | Functions | signs the console session cookie |
| `CLAUDE_DAILY_BUDGET_USD` | Functions | spend guard |

### Netlify Blobs

- Key and value store usable from functions: `getStore(name)` for site wide data, `getDeployStore(name)` for data tied to one deploy.
- Methods include `set`, `setJSON` (with `onlyIfMatch` / `onlyIfNew` for safe concurrent writes), `get`, `getWithMetadata`, `list`, `delete`.
- **Consistency is eventual by default**: new keys are visible at once, but updates and deletes can take up to 60 seconds to reach every edge. Use `{ consistency: "strong" }` when reading job status, sessions and counters. Last write wins.
- Store names: no `/` or `:`, at most 64 bytes.
- Site wide stores default to region `us-east-2`.

Planned stores: `console-sessions`, `console-jobs`, `console-proposals`, `rate-counters`, `provider-cache`.

## Suggested repository layout

```
/
├─ index.html, src/            front end (TypeScript)
├─ public/                     manifest.webmanifest, icons/, sw.js, screenshots
├─ netlify/
│  └─ functions/
│     ├─ _lib/                 shared code: auth, providers/, github.ts, claude.ts, blobs.ts
│     ├─ places-search.mts
│     ├─ travel-flights.mts
│     ├─ console-login.mts
│     ├─ console-agents.mts
│     ├─ console-chat.mts       streaming
│     ├─ console-job-start.mts
│     ├─ console-job-run.mts    background
│     ├─ console-job-status.mts
│     └─ console-approve.mts
├─ scripts/build-agents-manifest.mjs
├─ .claude/agents/             agent definitions (see 04)
├─ docs/                       this folder
└─ netlify.toml
```

Front end framework is not decided. A light setup (Vite with TypeScript, and either plain web components, Preact or React) fits a PWA well. Pick one in the first build task and record the choice here.

## netlify.toml starting point

```toml
[build]
  command = "npm run build"
  publish = "dist"

[functions]
  node_bundler = "esbuild"

[[headers]]
  for = "/*"
  [headers.values]
    X-Content-Type-Options = "nosniff"
    Referrer-Policy = "strict-origin-when-cross-origin"
    Permissions-Policy = "camera=(), microphone=()"
    Content-Security-Policy = "default-src 'self'; connect-src 'self'; img-src 'self' data: https:; style-src 'self'; script-src 'self'; frame-ancestors 'none'"

[[headers]]
  for = "/sw.js"
  [headers.values]
    Cache-Control = "no-cache"
```

Adjust `connect-src` and `img-src` once the map and places provider is chosen (map tiles come from another origin).

## Local development

Use the Netlify Vite plugin (`@netlify/vite-plugin`) or the Netlify CLI (`netlify dev`). Both emulate functions, Blobs and environment variables locally, so the same code runs in development and production.

## Sources

- Functions overview: https://docs.netlify.com/build/functions/overview/
- Functions get started: https://docs.netlify.com/build/functions/get-started/
- Functions API reference (streaming, context, config, rateLimit): https://docs.netlify.com/build/functions/api/
- Functions configuration and default values: https://docs.netlify.com/build/functions/configuration/
- Background Functions: https://docs.netlify.com/build/functions/background-functions/
- Environment variables overview: https://docs.netlify.com/build/environment-variables/overview/
- Netlify Blobs: https://docs.netlify.com/build/data-and-storage/netlify-blobs/
