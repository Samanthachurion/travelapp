# Set up sign-in (Supabase Auth) and trip sync

Signed in, your trips are copied to your account and show on every device where you sign in (`sync.js`).
Email and password is all you need; Google sign-in (steps 5 and 6) is optional and can come later.

The app works without any of this: until `config.js` has your Supabase settings, there is no **Sign in**
button and nothing changes. Do these steps when you're ready. Allow about 30 minutes.

You need: a Supabase account (https://supabase.com), a Google Cloud account (https://console.cloud.google.com),
and access to edit `config.js` in this repo.

## 1. Create the Supabase project

1. In Supabase, click **New project**. Pick a name (for example *trip-itinerary*), a strong database password
   (keep it in your password manager) and a region close to you (for example *Central EU (Frankfurt)*).
2. Wait until the project is ready.
3. Open **Project Settings > API Keys**. Copy:
   - the **Project URL** (looks like `https://abcdefghijkl.supabase.co`; also on **Project Settings > Data API**),
   - the **Publishable key** (starts with `sb_publishable_`). If you only see legacy keys, use the **anon** key.
4. Do **not** copy the **secret** key or the legacy **service_role** key. The app never needs it, and anyone
   who sees it controls your whole database. If one is ever exposed, rotate it on this page.

## 2. Create the profiles and trips tables

1. Open **SQL Editor > New query**.
2. Paste the whole of `supabase/migrations/20261129120000_profiles.sql` from this repo.
3. Click **Run**. It should say *Success. No rows returned*.
4. **New query** again, paste the whole of `supabase/migrations/20261210120000_trips.sql`, click **Run**.
   (Order matters: profiles first, then trips. Running either file again is safe.)
5. Check: **Table Editor** shows `profiles` and `trips`, each with the **RLS enabled** label.

## 3. Email sign-in settings

1. Open **Authentication > Sign In / Providers**. **First**, turn **Allow new users to sign up** off (at the top) and
   click **Save**. Until you decide to open the site to others (step 10, optional), only accounts you make yourself
   can sign in, so nobody else can store trips in your project.
2. **Email** is on by default. Keep **Confirm email** on: anyone who makes an account in the app later (step 10) must
   prove the address first.
3. Set **Minimum password length** to **8** (the app asks for at least 8).
4. Make your account: **Authentication > Users > Add user > Create new user**. Enter your email and a password of at
   least 8 characters, tick **Auto Confirm User**, click **Create user**. (Auto confirm is safe here: you are adding
   your own address by hand.) You can add a few other people the same way, without opening sign-ups.

## 4. Site address and redirect URLs

Open **Authentication > URL Configuration**.

1. **Site URL:** `https://tripsg.netlify.app`
2. **Redirect URLs**, add each:
   - `https://tripsg.netlify.app/`
   - `http://localhost:8000/` (for testing on your computer with `python3 -m http.server 8000`)
   - Optional, for Netlify deploy previews: `https://**--tripsg.netlify.app/**`
3. Click **Save**.

## 5. Google Cloud: the sign-in client (optional, later)

Skip steps 5 and 6 for email and password only. The app hides **Continue with Google** until step 7.3.

In https://console.cloud.google.com, select a project (the one with your Google Maps key is fine, or create one).

1. Open **Google Auth Platform** (https://console.cloud.google.com/auth/overview). If asked, click **Get started**:
   app name *Trip Itinerary*, your support email, audience **External**, your contact email, then **Create**.
2. **Audience:** while the app is in *Testing*, add yourself and your travel buddies under **Test users**, or click
   **Publish app** to let anyone with a Google account sign in.
3. **Data Access:** click **Add or remove scopes** and make sure `openid`, `.../auth/userinfo.email` and
   `.../auth/userinfo.profile` are selected. Save. Don't add other scopes.
4. **Branding (optional):** app name, logo, home page `https://tripsg.netlify.app`. This replaces the
   Supabase address on Google's consent screen after Google verifies it (can take a few business days).
5. **Clients > Create client**, Application type **Web application**, name *Trip Itinerary web*.
   - **Authorized JavaScript origins:** `https://tripsg.netlify.app` and `http://localhost:8000`
   - **Authorized redirect URIs:** your Supabase callback URL, `https://<your-project-ref>.supabase.co/auth/v1/callback`.
     Copy it exactly from Supabase **Authentication > Sign In / Providers > Google** (it's shown there).
   - Click **Create**. Copy the **Client ID** and **Client secret**.
6. Remove `http://localhost:8000` from the origins once you've finished testing on your computer.

## 6. Turn on Google in Supabase

1. Supabase: **Authentication > Sign In / Providers > Google**. Turn it on.
2. Paste the **Client ID** and **Client secret** from step 5. Click **Save**.
   (This Google client secret stays in Supabase. It never goes in this repo.)

## 7. Put the URL and publishable key in the app

1. Edit `config.js`:
   ```js
   window.SUPABASE_URL = "https://<your-project-ref>.supabase.co";
   window.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_...";
   ```
2. Commit and push to `main` (or ask the team to). Netlify redeploys. These two values are meant to be public.
3. Only after steps 5 and 6: add `window.SUPABASE_GOOGLE_SIGN_IN = true;` to `config.js` to show **Continue with Google**.

## 8. Try it

1. Open https://tripsg.netlify.app. A **Sign in** button appears at the top right.
2. **Sign in** with the email and password from step 3.4. (While sign-ups are off, **Create an account** in the app
   says new accounts can't be made right now: that's step 3.1 working.)
3. Open **Account**: under your email it says **Trips synced**. Your trips are now in **Table Editor > trips**.
4. On your phone, open the site, **Sign in** with the same email and password: your trips appear. Change one, then open
   the app on the computer (or wait a minute): the change is there.
5. **Forgot password?**: open the email link in the same browser, then choose a new password.
6. If you set up Google (steps 5 and 6): sign out, then **Continue with Google**.

## 9. Make yourself super_admin

Only you can do this, by hand. Nobody can do it from the app.

1. Sign in to the app once (so your profile exists).
2. Supabase **SQL Editor > New query**, run, with your own email:
   ```sql
   update public.profiles set role = 'super_admin' where email = 'you@example.com';
   select email, role from public.profiles;
   ```
3. Reload the app and open **Account**: it shows an **Admin** label. (The label is display only; admin features
   are protected by the database and server checks, see `docs/decisions.md`.)

To remove it: `update public.profiles set role = 'user' where email = '...';`

## 10. Optional: let your class make their own accounts

Do this only when you've decided to open the site (for example after asking your professor). Each person then makes
their own account in the app and sees only their own trips. Allow about 20 minutes.

1. **Your own email sender (SMTP) first.** Supabase's built-in sender is for testing: it sends only a few emails an
   hour, and may only deliver to addresses of your Supabase team, so classmates might never get their confirmation
   email. Sign up with an email-sending service (any that offers SMTP), verify your sending address or domain there,
   then in Supabase open **Authentication > Emails > SMTP Settings**, turn on **Enable custom SMTP** and fill in the
   host, port, username and password from that service, the sender email (the verified one) and a sender name such as
   *Trip Itinerary*. Click **Save**.
2. **Authentication > Rate Limits:** check **Rate limit for sending emails** (sign-up and reset emails per hour) fits a
   class signing up at once, for example 60. Click **Save**.
3. Check step 4 is done: **Site URL** `https://tripsg.netlify.app` and `https://tripsg.netlify.app/` in the redirect
   URLs. The confirmation link brings people back there, signed in.
4. Keep **Confirm email** on (step 3.2). Then turn **Allow new users to sign up** on and click **Save**.
5. Try it with a second email address of yours: **Create an account**, the app says to check your email, the email
   arrives, the link opens the app signed in. Tell people to open the link **in the same browser** where they made the
   account; opened elsewhere, the email is still confirmed and the app asks them to sign in.
6. Limits that protect your project, set by the database: each account holds up to 100 trips (deleted ones don't
   count), 512 KB each.
7. Look at **Authentication > Users** now and then. If accounts you don't recognise appear, turn **Allow new users to
   sign up** off again (existing accounts keep working) and delete the strangers. To keep sign-ups open but stop
   robots, the team can add Cloudflare Turnstile to the app; **don't** turn on **Attack Protection > CAPTCHA** in
   Supabase before the app supports it, or every sign-in and password reset will fail.

## If something goes wrong

| What you see | Fix |
|---|---|
| No **Sign in** button | `config.js` is empty, the URL doesn't start with `https://`, or it holds a secret key (the browser console says so). |
| Google says `redirect_uri_mismatch` | The Supabase callback URL in Google Cloud (step 5) isn't exactly right. |
| Back from Google with "Google sign-in didn't finish" | Google provider off or wrong secret (step 6), or you're not a test user (step 5.2). |
| Email link: "That link didn't work" | It expired, was used already, or was opened in another browser. Ask for a new one in the same browser. |
| Email link opens `localhost:3000` | Site URL not set (step 4). |
| "Database error saving new user" when signing up | The SQL in step 2 was changed or only partly run. Run the whole file again. |
| Few or no emails arrive | Built-in email sender limits; set up your own sender (step 10.1). |
| "New accounts can't be created right now" | Sign-ups are off (step 3.1). That's the default; open them only with step 10. |
| "That link couldn't sign you in here" | The email link was opened in another browser or app. The email is confirmed anyway: sign in. For a password reset, ask for a new link in the browser you'll use. |
| Account says "Couldn't sync right now" | The trips table is missing (run step 2.4), or the project is paused: on the Free plan Supabase pauses a project that isn't used for a while. Open the project in Supabase and click **Restore**. Your trips are safe on each device meanwhile. |
| Account says the trips "were synced with a different account" | This device's trips belong to the account you signed in with first. Sign in with that account to sync them. |
