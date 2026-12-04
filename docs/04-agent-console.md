# 04. Agent Console: design, security and long jobs

The Agent Console is a page inside the deployed app where the owner can:

1. see every agent defined in `.claude/agents/` with its **name, model and personality**
2. **chat** with any agent (the Claude API is called only from a Netlify Function; the key is an environment variable)
3. let an agent **propose code changes**, which are committed to GitHub **only after the owner clicks Approve**; the commit triggers a Netlify redeploy

Researched Dec 4, 2026 from the Claude API docs, Claude Code subagent docs, GitHub REST docs and Netlify docs (Sources at the end).

## 1. Listing the agents

### File format (Claude Code subagents)

Agents are Markdown files with YAML frontmatter in `.claude/agents/`. Only `name` and `description` are required. The body after the closing `---` is the agent's system prompt. Claude Code scans subfolders too, and identity comes only from `name`.

Useful official fields: `name`, `description`, `tools`, `model` (`sonnet`, `opus`, `haiku`, `fable`, a full model ID, or `inherit`), `effort`, `color`.

There is **no official `personality` field**. Claude Code "ignores a field it doesn't recognize without reporting an error", so we add our own field and Claude Code keeps working:

```markdown
---
name: itinerary-planner
description: Designs the grouping and scheduling logic for trips.
model: opus
effort: high
personality: Calm, precise, explains tradeoffs with small examples.
color: blue
---
You are the itinerary planning expert for this travel app...
```

Team rule: **every agent file must have `name`, `description`, `model` and `personality`.** A CI check should fail when one is missing.

### How the console reads them

Functions do not read the repository at runtime. Instead:

1. A build script (`scripts/build-agents-manifest.mjs`) parses every `.claude/agents/**/*.md` file at build time.
2. It writes `netlify/functions/_lib/agents.generated.json` with `name`, `description`, `model`, `effort`, `personality`, `color` and the system prompt.
3. `GET /api/console/agents` returns the public part (no system prompts needed in the browser, but they are not secret either).

Because every approved commit triggers a new build, the list stays in sync with the repository.

### Model names to API model IDs

The `model` field uses Claude Code aliases. The function maps them to Claude API model IDs and rejects anything not on the list:

| Frontmatter `model` | Claude API model ID |
|---|---|
| `opus`, missing, or `inherit` | `claude-opus-5-5` (our default) |
| `sonnet` | `claude-sonnet-5-5` |
| `haiku` | `claude-haiku-5-5` |
| `fable` | `claude-fable-5-2` (most capable, highest price; use only on purpose) |
| a full ID such as `claude-opus-5-5` | passed through if it is on the allow list |

Pricing per million tokens (input / output) at the time of writing: Opus 5.5 $4 / $20, Sonnet 5.5 $2 / $10, Haiku 5.5 $0.10 / $0.50, Fable 5.2 $8 / $40. Check current prices before setting budgets.

## 2. Chatting with an agent

`POST /api/console/agents/:name/chat` (streaming function, 60 second limit).

- Body: the conversation so far (`messages`) and the new user message. The browser keeps the history; the function stays stateless.
- The function loads the agent from the generated manifest, builds the request and **streams** the reply back as Server-Sent Events.
- Use the official TypeScript SDK `@anthropic-ai/sdk`. `new Anthropic()` reads `ANTHROPIC_API_KEY` from the environment.

Sketch:

```ts
import Anthropic from "@anthropic-ai/sdk"
import type { Config, Context } from "@netlify/functions"

const client = new Anthropic()

export default async (req: Request, context: Context) => {
  await requireConsoleSession(req)               // see section 4
  const agent = getAgent(context.params.name)    // from agents.generated.json
  const { messages } = await req.json()          // validate shape and size first

  const stream = client.messages.stream({
    model: agent.apiModel,
    max_tokens: 8000,
    system: agent.systemPrompt,
    messages,
    tools: [proposeChangeTool],
    output_config: { effort: agent.effort ?? "medium" },
  })

  const encoder = new TextEncoder()
  const body = new ReadableStream({
    async start(controller) {
      for await (const event of stream) {
        if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
          controller.enqueue(encoder.encode(`event: text\ndata: ${JSON.stringify(event.delta.text)}\n\n`))
        }
      }
      const final = await stream.finalMessage()
      // if final.stop_reason === "tool_use", save the proposal (section 3) and send its id
      controller.enqueue(encoder.encode(`event: done\ndata: ${JSON.stringify({ stop: final.stop_reason })}\n\n`))
      controller.close()
    },
  })
  return new Response(body, { headers: { "content-type": "text/event-stream" } })
}

export const config: Config = {
  path: "/api/console/agents/:name/chat",
  method: "POST",
  rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ["ip", "domain"] },
}
```

Claude API notes for the team (from Anthropic's current API guidance):

- On Opus 5.5 thinking is always on; control depth with `output_config.effort` (`low` to `max`). Its default is `medium`, so set it explicitly per agent.
- Do not send `temperature`, `top_p`, `top_k` or assistant prefill; current models reject them.
- `tool_choice` of `any` or a forced tool returns a 400 on Opus 5.5 and Sonnet 5.5. Use `auto`, `strict: true` on the tool and an instruction in the system prompt.
- Always check `stop_reason` (`end_turn`, `tool_use`, `max_tokens`, `refusal`) before using the content.
- Anthropic recommends opting in to server side refusal fallbacks for Opus 5.5 (beta header `server-side-fallback-2026-07-01` with `fallbacks: "default"` on the beta messages endpoint). Decide this in the first build task.
- Use prompt caching on the system prompt; agent prompts are long and repeated every turn.

## 3. Proposing and approving code changes

### The tool

The agent can only **propose**. It never writes. It gets one custom tool:

```ts
const proposeChangeTool = {
  name: "propose_change",
  description:
    "Propose a set of file changes for the owner to review. Nothing is written until the owner approves. Only paths under the allowed folders are accepted.",
  strict: true,
  input_schema: {
    type: "object",
    additionalProperties: false,
    required: ["title", "summary", "files"],
    properties: {
      title: { type: "string" },
      summary: { type: "string" },
      files: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["path", "action", "content"],
          properties: {
            path: { type: "string" },
            action: { type: "string", enum: ["create", "update", "delete"] },
            content: { type: "string" },
          },
        },
      },
    },
  },
}
```

Parse tool input with `JSON.parse` and validate it again on the server (for example with zod), even with `strict: true`. If the tool streams its input (`eager_input_streaming`), the parsed input can be incomplete, so validation is required.

### Flow

```
agent calls propose_change
  └─► function validates paths and sizes (section 4)
      └─► saves proposal in Blobs: { id, agent, title, summary, files, baseSha, status: "pending" }
          └─► console shows a diff (current file from GitHub vs proposed)
              └─► owner clicks Approve  ─► POST /api/console/proposals/:id/approve
                    1. check session, CSRF, proposal status is "pending"
                    2. validate the files AGAIN (never trust the stored copy blindly)
                    3. create ONE commit on main with the GitHub Git Data API
                    4. mark proposal "committed" with the commit SHA
                  Netlify sees the push to main and builds and deploys
              └─► owner clicks Reject ─► status "rejected"
```

### Making one commit for many files (GitHub REST)

The "Create or update file contents" endpoint (`PUT /repos/{owner}/{repo}/contents/{path}`) changes **one file per commit**, needs the current blob `sha` to update a file, and GitHub warns that parallel calls to it and to "Delete a file" conflict. For multi file proposals use the Git Data API to make a single atomic commit:

1. `GET /repos/{o}/{r}/git/ref/heads/main` to get the head commit SHA.
2. If the head moved since the proposal was made (`baseSha`), check that none of the proposed files changed in between. If they did, mark the proposal "stale" and ask the agent to redo it.
3. `GET /repos/{o}/{r}/git/commits/{headSha}` to get its tree SHA.
4. `POST /repos/{o}/{r}/git/trees` with `base_tree` set to that tree and one entry per file: `{ path, mode: "100644", type: "blob", content }`, or `sha: null` to delete.
5. `POST /repos/{o}/{r}/git/commits` with `message`, the new `tree` and `parents: [headSha]`. Put the agent name and proposal id in the message.
6. `PATCH /repos/{o}/{r}/git/refs/heads/main` with the new commit SHA and `force: false`. If this fails because main moved, go back to step 1.

Send `Accept: application/vnd.github+json` and `X-GitHub-Api-Version: 2022-11-28`.

### Option to consider: branch and pull request instead of direct to main

The owner asked for commits to main. A safer variant is to commit to `agent/<proposal-id>` and open a pull request. Netlify then builds a **Deploy Preview** the owner can test on a phone before merging. This needs the extra token permission "Pull requests: write". Recommended once more than one person uses the console.

## 4. Security

### Threats we design for

- A stranger finds `/console` and tries passwords.
- Someone steals the session cookie or tricks the owner's browser into a request (CSRF).
- An agent (through a bad prompt, prompt injection in pasted text, or a mistake) proposes a change that weakens security, leaks secrets or breaks the build.
- The Claude bill grows because of abuse or a loop.
- A secret ends up in the browser, the repository or logs.

### 4.1 Password gate

Netlify's own password protection does not fit: it protects the **whole site** (we need the public app open), and basic password protection is a **Pro plan** feature (not available on credit based Free and Personal plans). Private project visibility with Netlify team login also applies to the whole site.

So the console has its own gate inside our functions:

- `POST /api/console/login` compares the password with `CONSOLE_PASSWORD_HASH` using **scrypt** from `node:crypto` and `timingSafeEqual`. Store only the hash, never the password.
- On success it sets a session cookie:
  `__Host-console=<id>.<expiry>.<hmac>; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=28800`
  signed with `CONSOLE_SESSION_SECRET`. Keep the session record in Blobs (`console-sessions`) so we can revoke it.
- **Every** console function checks the session first. Hiding the page is not protection; the functions are the protection.
- Login rate limit: Netlify `rateLimit` of about 5 per minute per IP, plus a lockout counter in Blobs (for example 10 failures in an hour locks login for an hour).
- CSRF: `SameSite=Strict` plus a check that the `Origin` header equals the site URL on every `POST`.
- Accessibility: the password field must allow paste and password managers (WCAG 2.2, 3.3.8 Accessible Authentication).
- Later: replace the shared password with a real identity provider or Netlify team login if more people need access.

### 4.2 GitHub token

Use a **fine-grained personal access token** (GitHub docs):

- **Resource owner:** the account that owns the repository.
- **Repository access:** "Only select repositories", select only `travelapp`.
- **Permissions:** Repository "Contents: Read and write" (Metadata read is added automatically). Add "Pull requests: Read and write" only if we use the PR option. **Do not grant "Workflows"**, so the token cannot change `.github/workflows`.
- **Expiration:** set one (for example 90 days) and keep a calendar reminder to rotate it. GitHub removes tokens unused for a year; there is a limit of 50 fine-grained tokens per user.
- Store it as `GITHUB_TOKEN` in Netlify, Functions scope, marked secret.
- If several people will use the console long term, move to a **GitHub App** (GitHub recommends this for automation).
- If `main` gets branch protection that requires pull requests, direct commits will fail by design. That is a signal to switch to the PR option.

### 4.3 Allow list of paths agents may change

The server enforces this on proposal **and** again on approve. The prompt is not a security control.

Allowed (starting point, adjust as the app grows):

```
src/**
public/**        except public/sw.js and public/manifest.webmanifest
docs/**
tests/**
```

Always denied, even if inside an allowed folder:

```
netlify/functions/**      (agents must not edit the code that guards the console)
netlify.toml
.github/**
.claude/**                 (agents must not rewrite their own instructions or other agents)
package.json, package-lock.json, pnpm-lock.yaml, yarn.lock   (supply chain)
**/.env*, **/*.pem, **/*.key
scripts/**
```

Path checks:

- Normalize the path; reject absolute paths, `..`, backslashes, empty segments, leading `/`, and anything with control characters.
- Match against the allow list **after** normalizing.
- Limit to text files with known extensions, at most 20 files and 200 KB per proposal.
- Scan proposed content for things that look like secrets (API key patterns) and reject them.

### 4.4 No secrets in the browser

- All keys are Functions scoped environment variables. Nothing secret is bundled into the front end.
- Functions never return environment values or raw provider errors that might contain headers.
- Do not log full prompts or tool inputs in production logs; log ids and sizes.
- A strict Content Security Policy (see [03-architecture.md](03-architecture.md)) so injected scripts cannot send data elsewhere.

### 4.5 Rate limits and spend limits

| Endpoint | Limit (starting point) |
|---|---|
| `POST /api/console/login` | 5 per minute per IP, plus lockout |
| `POST .../chat` | 20 per minute per IP |
| `POST .../jobs` | 5 per minute, at most 2 running jobs at once |
| `POST .../approve` | 10 per minute |

Also:

- A daily spend counter in Blobs: add each response's `usage` tokens times the model price; refuse new requests above `CLAUDE_DAILY_BUDGET_USD`.
- Set a spend limit on the Anthropic workspace in the Claude Console as a final backstop.
- Cap `max_tokens` per request and the number of tool loop turns per job.

## 5. Long agent jobs within Netlify's time limits

| Work | Fits in | How |
|---|---|---|
| A chat reply | 60 second streaming function | stream text as it arrives |
| Planning a change across several files | 15 minute background function | job pattern below |
| Longer than 15 minutes | not one function | split into steps, or use Anthropic Managed Agents |

### Job pattern

```
POST /api/console/jobs            (sync function)
  - check session and limits
  - jobId = crypto.randomUUID()
  - Blobs "console-jobs": setJSON(jobId, { status: "queued", agent, input, events: [] }, { onlyIfNew: true })
  - fetch(`${siteUrl}/api/console/jobs/run`, { method: "POST", body: { jobId }, headers: internal secret })
  - return { jobId }

/api/console/jobs/run             (background function, 15 minutes, body under 256 KB)
  - verify the internal secret header
  - read the job with strong consistency; if status is not "queued", stop (makes retries safe)
  - set status "running"
  - run the agent loop: call Claude, handle tool_use, append progress events, save proposals
  - write events to Blobs after each step
  - set status "done" or "failed" with a short error

GET /api/console/jobs/:id         (sync function)
  - return status and events, read with { consistency: "strong" }
  - the browser polls every 2 to 3 seconds and stops when done
```

Why these details matter:

- Background functions retry after 1 and 2 minutes on error. The `status` check makes a retry harmless.
- Pass only the `jobId` to the background function (256 KB payload limit); keep the real input in Blobs.
- Blobs reads are eventual by default; job status must be read with `strong` consistency or the UI can show old state for up to 60 seconds.
- Stop the loop well before 15 minutes (for example at 13 minutes), save a checkpoint, and either start a follow up job or mark the job "needs continue".

### Option for even longer work: Anthropic Managed Agents

Anthropic's Managed Agents runs the agent loop and a sandbox container on Anthropic's side, with sessions that stream events. Our function would only start a session and relay events, so Netlify's time limits stop mattering. Tradeoffs: it is in **beta**, it bills **session runtime on top of tokens**, and it keeps session history until deleted. Worth evaluating if jobs regularly run longer than 15 minutes. Netlify also offers **Async Workloads** (durable, multi step, retryable functions); not researched in this round.

## 6. Build checklist for the console

- [ ] Agent manifest build script and CI check for required frontmatter fields
- [ ] Login, session cookie, logout, lockout
- [ ] Session check helper used by every console function
- [ ] Agents list page with name, model, personality
- [ ] Streaming chat with one agent
- [ ] `propose_change` tool, server validation, proposal store
- [ ] Diff view, Approve and Reject
- [ ] Single commit via Git Data API with stale check
- [ ] Job pattern for long tasks
- [ ] Spend counter and limits
- [ ] Tests from [05-testing-accessibility.md](05-testing-accessibility.md), especially allow list and auth tests

## Sources

- Claude API (Messages, models, tool use, streaming): https://platform.claude.com/docs/en/api/messages and https://platform.claude.com/docs/en/build-with-claude/tool-use
- Claude Code subagents: https://code.claude.com/docs/en/sub-agents
- GitHub REST, repository contents: https://docs.github.com/en/rest/repos/contents?apiVersion=2022-11-28
- GitHub REST, Git trees: https://docs.github.com/en/rest/git/trees?apiVersion=2022-11-28
- GitHub REST, Git commits and refs: https://docs.github.com/en/rest/git/commits and https://docs.github.com/en/rest/git/refs
- GitHub, Managing your personal access tokens: https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens
- Netlify Functions API (config, rateLimit, streaming): https://docs.netlify.com/build/functions/api/
- Netlify Background Functions: https://docs.netlify.com/build/functions/background-functions/
- Netlify Blobs: https://docs.netlify.com/build/data-and-storage/netlify-blobs/
- Netlify password protection: https://docs.netlify.com/manage/security/secure-access-to-sites/password-protection/
