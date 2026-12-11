# Example: the sign-in flows in this app (auth.js)

How each flow maps to supabase-js, and why. Tested by `knowledge/qa-engineer/examples/04-sign-in-stub.mjs`.

| Flow | Call | What the person sees |
|---|---|---|
| Not set up (`config.js` empty) | nothing loaded | the app exactly as before; no **Sign in** button |
| Secret key in `config.js` | refused before loading | no **Sign in** button; console says to remove and rotate it |
| Create an account | **none, on purpose** (decisions.md 2026-12-11): owner-only sign-in; sign-ups are off in Supabase, the account was made by hand | no such link or view; a stale `data-go=signUp` opens nothing |
| **Sign in** | `signInWithPassword({ email, password })` | **Account** sheet with email, display name, and an **Admin** label for `super_admin` (display only) |
| **Continue with Google** | `signInWithOAuth({ provider: 'google', options: { redirectTo: here } })` | Google, then back; supabase-js exchanges `?code=` (PKCE) and cleans the URL |
| Google, address with no account | Supabase returns `?error_code=signup_disabled` (sign-ups off) | "Sign-in is only for the owner of this site. The app works fully without it." |
| **Forgot password?** | `resetPasswordForEmail(email, { redirectTo: here })` | the same message whether or not the account exists |
| Reset link opened | `PASSWORD_RECOVERY` event → `updateUser({ password })` | **Choose a new password**, then "Password changed" |
| **Sign out** | `signOut({ scope: 'local' })` | signed out on this browser only; trip untouched |

Choices:
- `flowType: 'pkce'`: tokens never appear in the URL. Cost: email links work only in the same browser, so the
  messages say so.
- Words live in `i18n.js` (keys starting with `auth`) and go into the page with `textContent` only. Profile names come from Google or the user: hostile until shown as text.
- Trips stay in `localStorage` whether signed in or not. Signed in, `sync.js` also copies them to `public.trips`
  (newer wins per trip; see docs/decisions.md 2026-12-10 and `06-trip-sync.mjs`). Google is hidden unless
  `window.SUPABASE_GOOGLE_SIGN_IN = true`.
- Real permissions are enforced by RLS (`supabase/migrations/`) and, for any server code, by
  `examples/03-function-guard.mjs`. Hiding a button is never a security control.
- No sign-up in the app is a convenience, not the lock: `POST /auth/v1/signup` stays reachable with the public key, and
  **Allow new users to sign up = off** in Supabase is what refuses it. `04-sign-in-stub.mjs` section 3b checks no sign-up control exists.
