# Trip Itinerary

A simple trip planner for anywhere in the world, using Google Maps.

1. Start typing a **place name** and pick a suggestion: the **address** fills in for you.
   (You can also type the address yourself.)
2. The app finds it on the map, **groups stops by city**, and puts each city's stops in an
   easy order (each next stop is the closest one left). One city under two names (Roma and Rome,
   Bogotá and Bogota) is one group, shown and saved under the name most of its stops use. Places in
   Vatican City count as Roma.
3. Click **Open in Google Maps** next to a city to get walking directions for that day.

## My trips

The site opens on **My trips**: one big card per trip, most recently changed first (soonest first for trips with dates). Each card
has a cover photo (from Wikimedia Commons, with its credit under the card; a tinted panel with the city name when there is none), a
**flag pill** with the country (up to three flags; the text is the country name, or "4 countries" for several, with "+n" after the flags when there are more than three; none when the trip has no country) and a
**countdown pill** ("In 84 days", "Today", "On now", or "Past trip"). Below the photo: the name, the dates and days, the number of
stops and cities, and the cities. On a phone the cards are stacked; on a laptop they are a 3-column grid with **New trip** at the top right.

- **New trip** (or **Create your first trip** the first time) asks only for a name, then opens the planner for it.
- Tap a card to open that trip. **My trips** at the top-left (or the browser's Back button) returns to the list.
  Each trip has its own address, `index.html?trip=<id>`, so reload, Back, Forward and bookmarks work on the same device.
- The **⋯** button on a card (or **Edit trip** inside a trip) renames it or deletes it. Deleting a trip with stops
  asks first and can't be undone; deleting an empty trip is undone with the **Undo** button for 15 seconds.
- If you already had stops saved before trips existed, they become one trip named after your cities
  (for example "Trip to Roma and 6 more"), with a note on the list. The old saved list is kept as a safety copy.
- Trips are saved in your browser on this device only. A link to a trip doesn't open it on another device.
- The map (Google Maps) loads only when you open a trip, not on the list.

## Share a trip with friends

**Share trip** (the share icon under **Edit trip** inside a trip, or on a trip's card in My trips) makes a link that carries the
whole plan: the trip's name and dates, its places with their notes and days, the city order, days per city, places to stay and
the budget. On a phone it opens the share sheet (Messages, WhatsApp, email); elsewhere it copies the link and says "Link copied.
Anyone with the link gets their own copy of this trip." If copying isn't allowed, the link shows in a box, selected, to copy by hand.

- Whoever opens the link sees "Italy with friends was shared with you" and "57 places in 7 cities" and chooses **Add to My trips** or **Not now**.
  **Add to My trips** saves their **own copy** as a new trip: their changes never change yours, and yours never change theirs.
  It is a snapshot of the trip at the moment you shared it; to send changes, share again. Opening a link twice makes two copies;
  it never replaces a trip. **Not now** saves nothing.
- The link doesn't carry your interests, hidden ideas, To do list or anything about your account. It works signed out; signed in,
  the copy syncs to the reader's account like any of their trips.
- The trip travels inside the link itself, after the `#`. Browsers never send that part to a website, so the trip isn't stored on any
  server; anyone you send the link to (or who sees it) can open it. A 57-place trip makes a link of about 6,000 characters.
  At most 500 places per link.
- A link that was cut short or changed shows "This share link is damaged or incomplete." and nothing is saved.

## English and Spanish

The app speaks English and Spanish (Latin American, "tú").

- **It starts in your phone's language:** Spanish if your first browser language is Spanish (`es`, `es-MX`, `es-ES`, ...), otherwise
  English. Your own choice, once you make one, always wins.
- **The switch** is a small **English | Español** control (each language named in itself; the chosen one is filled and checked).
  It is in the header of **My trips** and of every page, and in the footer of every page. On a phone it is in the footer of the
  trip page, to leave room for the plan. Choosing a language saves it on this device (it is not synced to your account) and
  reloads the page; you stay on the same trip and the same view (By city, By day, Budget, To do), and the keyboard focus returns to the switch.
- **Dates, numbers, money and sorting** follow the language: "8–10 mar 2027" and "12.345,5" in Spanish (decimal comma, as the Budget
  design asks), "Mar 8 – 10, 2027" and "12,345.5" in English. The page's `lang` is set too, so screen readers, spell check, Google's place names
  and the read-aloud voice use the same language.
- **Still English only:** the long text of **How it works**, **Resources** and the **Setup guide** (their header, footer and
  switch are translated; a note says so and the text is marked `lang="en"` for screen readers). The words of the app live in
  `i18n.js` (one English and one Spanish line per key); `knowledge/qa-engineer/examples/23-language-switch.mjs` fails if a key has no Spanish.

## Tips for newcomers

A small card with a title and a few plain sentences tells a first-time visitor what to do, in five places: **My trips** ("Start a
trip" with no trips, "Your trips" above the list once you have some) and, on the trip page, **By city**, **By day**, **Budget** and **To do**. Tap **Got it** and that card goes away on this
device for good; the others stay until you dismiss them. **How it works** on each card opens the full page. To see them again, use
**Show tips again** at the bottom of the page. Tips are in English and Spanish, never block the page, and are not synced to your
account. Words are in `i18n.js` (keys `tipTitle_*` and `tipBody_*`); test:
`knowledge/ux-designer-apple-hig/examples/04-first-use-tips.mjs`.

## The trip page layout

- **Phone:** the trip's name, its dates ("Mar 3 to Mar 16 · 14 days · 59 places") and **Edit trip** at the top; a short map
  strip (180 px) with numbered pins and a dashed route; then **By city | By day | Budget | To do**. The strip sits between the header and
  the list and never covers the list. **Hide map** folds it away and **Show map** brings it back; the choice is remembered on this
  device. The round button at its bottom right (**Expand map**) opens the map full screen; **Close map** or **Esc** returns.
  Budget and To do have no map.
- **Laptop (wider than 820 px):** the map is fixed on the left (40% of the width, 420 to 560 px) and stays in view while the page
  scrolls; the list is on the right. A small label says **Showing {city}**; as you scroll By city (or By day) the map zooms to the
  city (or day) at the top of the list. **Whole trip** fits every pin; tapping a stop row makes its pin bigger. **Expand map** is
  still there. The header holds the view switch and **Add a place** on one row (on a phone, **Add a place** is the green + in the
  header, beside **Edit trip**; it jumps to the form below the list).
- **Rows:** each stop is a compact row inside one white card: a time column (By day), a 52 px photo, the name, and a small
  line with the type, the visit time and the ticket price from the Budget ("Free" when free; estimates show plain, and screen readers hear "about"). A stop
  with a fixed time says **Fixed time** in green; the hotel is the first row ("Start"). Tap a row to open its address, note,
  **Must-see / Move / Set time / Remove** and the photo credit. Warnings and suggestions stay visible under the row.
  By city uses the same rows, with a time column only where a stop has a fixed time.
- **Times are a guide:** the day starts at 9:30 and adds each visit and walk (the planner's own numbers); a fixed time always
  wins. The walk from the stop before is under the time ("4 min"); rides over 3 km and far walks keep their own line.
- **Photos** come from Wikipedia and Wikimedia Commons (free licences only), looked up only for rows near the screen (and, on My trips, for one cover stop per trip). A place
  without a free photo shows a pin. Each photo's author and licence are linked in the row's detail, and each card says
  "Photos from Wikimedia Commons". Wikipedia and Wikimedia Commons are sent only the place's name, its city and its
  coordinates, rounded to about 110 m: never your notes, trip name or account. Found photos are remembered in this browser for up to 90 days.

## Plan day by day

- **Edit trip** has **Start date** and **End date** (both optional; **Clear dates** empties them). Cards show the dates, and
  with four or more trips the list groups into Upcoming, No dates and Past.
- With dates and at least one stop, **By day** appears next to **By city**. The first time it asks how many days
  to spend in each city (pre-filled, with a count of days used), then **Plan my days** cuts each city's stops into walkable days.
- **Starting and ending city.** **Edit trip** also has **Starting city** and **Ending city** (any city that has a place; **Any**
  lets the app choose; the same city in both is a round trip). Tell it you start in Milano and **Plan my days** begins there, and
  an ending city finishes the trip there. **By city** and the setup follow the same order, with **Start** and **End** tags, and
  the setup line has a **Change** link. Saving this never moves days you already planned: if the plan no longer starts or ends
  where you said, a note offers **Plan days again** (or **Not now**). If a stop with a fixed time would land in another city's
  days, the setup names it before you plan, and the stop keeps its date. A city you chose that has no places now is kept and
  marked "(no places now)". To use a city that isn't listed, add a place there first.
- **Your own city order.** In **By city**, the up and down arrows on each city move it earlier or later in the trip (the
  starting city stays first and the ending city last). **Reset to suggested order** brings back the app's order, with Undo.
  A day plan you already made keeps its order until you choose **Plan days again**. When two cities in a row are far apart,
  a **Long travel day** note shows with a link to public transport directions in Google Maps.
- A row of **day buttons** ("Tue 3 / Milano", plus **All days** and **Unplanned**) shows one day at a time with numbered stops,
  walking times (a flag when two stops are far apart), and **Open this day in Google Maps** (long days split into parts).
  Tap a day and the map strip shows only that day. Arrow keys move between the buttons.
- **Move** puts a stop on another day (**Undo** for 15 seconds; a re-plan never undoes a hand move). **Set time** fixes a day
  and time for a stop (a booking, a meeting); planning never moves it. Shortening the dates asks first if it would clear a fixed time.
- **Add place to stay** (per city) makes each day start and end at your hotel.
- **Check opening hours** (needs a Google Maps key) warns about closed days and, for fixed stops, closed times. **Plan my days**
  also uses them to move a closed stop to a day it is open. Hours are asked for only when you tap one of those buttons (up to
  60 stops per visit), kept in memory and never saved, so after a reload the warnings are gone until you check again. Some
  hours come from OpenStreetMap contributors.
- **Suggestions.** When the finished plan has a problem (a city short of days, a packed day, a far town that fills a day, a
  stop closed on every day you are there, a fixed stop on a closed day or outside its hours, a far walk, a likely duplicate)
  the app shows a card with one to three buttons and **Not now**. Nothing changes until you tap. Every tap can be undone:
  from the **Undo** line, or **Undo last change** (it stays until your next change). The card replaces the plain note about
  the same problem; **Not now** brings the note back and **Show hidden** restores the cards. A day shows at most 3 cards
  (**Show n more**); **Review** jumps to the most important one. **By city** shows only duplicates ("Same place?": **Merge**
  or **Keep both**). A far walk can become **Transit** (with **Directions** and **Walk instead**). A whole day can be marked
  **Day trip from** a base city or a **Night in** a town. **Must-see** (a star on each stop in By day) keeps a stop where
  it is. Fixed stops are never moved by a suggestion. Suggestions work offline; **Check the hours** is a link and needs a connection.
- Everything except the hours check works offline.

## Ideas

In **By city**, each city with a saved stop gets an "Ideas for {city}" block of places you may not have saved yet, from free Wikipedia and Wikidata data (no Google call).

- **Interests.** The first time, a card above the first city asks "What do you like to see?" with 11 chips. **Done** saves your picks, **Skip** saves none. Afterwards one line shows your picks with **Change** (a sheet with the same chips). Interests only reorder: the best-known places always show. They are saved per trip.
- **The block.** It loads when it comes near the screen, one city at a time, and shows 3 ideas. **Show more** adds 3 until the list runs out ("That's every idea for Roma").
- **A card** shows a photo or pin, type and visit time, why it was suggested, and a **Book ahead** tag where we know one. Tap it for the Wikipedia link.
- **Add** puts the place in your trip like any other stop (Unplanned if your days are planned), with an Undo. **Not for me** hides it for this trip, with an Undo; "Hidden ideas (n)" brings them back.
- Offline you see saved ideas, or a short note. If loading fails, **Try again**.
- Ideas show only in By city, and not in a shared read-only trip, By day or Budget. The credit "Ideas from Wikipedia and Wikidata" is at the bottom of the page. English and Spanish.
- **What is sent.** To find ideas, the app sends Wikidata an area of about 1 km (the middle of your stops in that city, rounded), a radius and the app's language. It sends Wikipedia and Wikimedia Commons only article titles and picture file names. It never sends your city name, stop names, interests or trip name.

## Budget

Open a trip and choose **Budget** next to **By city** and **By day**. It needs no dates, only places.

- **First time:** four questions (travelers, hotel rooms, travel style, your home currency), then **Show my budget**.
  **Change** reopens them any time.
- **Estimates come from a table shipped with the app** (typical prices by country and travel style, a few well-known
  sights). There are no price lookups, so every line says **Estimate** until you tap **Edit**, type the real price and save
  (it then says **Your price** and is never overwritten). Each sheet has a link to check the real price (Google Maps hotels,
  Google Maps transit plus Rome2rio to compare trains, buses and flights, the sight's own site). **Add a cost** covers flights, insurance and anything else.
- **The total** shows the whole group and each person, in the local currency and your home currency, with a likely range,
  a count of your own prices and a note when a line has no price. By category, then each city, then between cities.
- **Exchange rate:** one free request to [Frankfurter](https://frankfurter.dev) (central bank reference rates, no key, only
  the currency codes are sent) when you open Budget, at most once per page load. The rate and its date are saved in the trip, so
  **the budget works offline with the last rate**. **Change** lets you type your own rate; **Use the latest rate** goes back.
  With no rate at all the amounts show in US dollars.

## To do

Open a trip and choose **To do** (the fourth view). It is a checklist for this trip, saved with it.

- **At the top:** how much is done ("7 of 18 done"), and "84 days to go" when the trip has a start date.
- **Groups by when:** Book now, A month before, A week before, My tasks, and a **Packing list** that folds open ("4 of 9").
  Tick a box when it's done (the item is struck through). **Add something to do** puts a new item in **My tasks**, or in the
  group you pick under the field. The **⋯** button on an item edits its words or group, or deletes it (with Undo).
- **A starter list** the first time: travel insurance, telling your bank, offline maps, passport dates and packing basics.
  Remove anything you don't need, then **Add to my list** (or **No thanks**). Nothing is saved until you choose, and a
  suggestion you removed or deleted never comes back.
- **Book ahead, only where the app knows.** For a few well-known sights with a checked, dated note (the Colosseum, Vatican
  Museums, Uffizi, Tower of Pisa, Galleria Borghese, Brunelleschi's Dome, Galleria dell'Accademia), a "Book tickets" item marked
  **Suggested** is offered, with that note. Other places get nothing: no suggestion never means "no booking needed". Always
  check the official site.
- Up to 200 items per trip, 200 characters each. Works offline and with no Google key; nothing is sent anywhere. Signed in, the
  list syncs with the trip. English and Spanish ("Por hacer").

## Tickets and tours (booking links)

- **Where:** open a stop's row (By city or By day) and, for museums, monuments, churches and other sights, you see a quiet
  **Tickets and tours ↗** link. It also shows in Budget, in the price sheet of a ticket line. Restaurants, cafes, hotels,
  stations and parks (free) don't get one.
- **What it does:** it opens a GetYourGuide search for "place name + city" in a new tab. Nothing opens by itself, and nothing
  in the app waits for it.
- **Honest about it:** a line next to every link says "Booking links go to GetYourGuide. If you book, we may earn a commission
  at no extra cost to you." It is in English and Spanish (**Entradas y tours**).
- **Privacy:** the app adds no tracking and no script, and loads nothing from GetYourGuide. Only when you tap the link does
  GetYourGuide see you, as any website does. Their attribution is a cookie in your browser for 31 days.
- **Owner:** put your free GetYourGuide partner ID in `config.js` (`window.GYG_PARTNER_ID`). Steps: `docs/pitch/affiliate-setup.md`.
  Without a valid ID the links still work and earn nothing.
- Test: `knowledge/ux-designer-apple-hig/examples/05-booking-links.mjs`.

## Import a Google Maps list

1. Open your saved list in Google Maps and scroll to the bottom so every place loads.
2. Select the whole list, copy it, and paste it into **Import a Google Maps list** in the app.
3. Click **Import places**. Each place is found and added as a stop, with any notes you wrote in Google Maps.

Places already in your trip are skipped, so you can import again after your list changes.
Places the app can't find are listed so you can add them by hand. With a Google Maps key that
has the **Places API (New)** turned on, places are found with Google; otherwise a free search is used.

## Google Maps key

In the [Google Cloud Console](https://console.cloud.google.com/google/maps-apis), create an API key
and turn on **Maps JavaScript API**, **Geocoding API** and **Places API (New)**
(Places gives the suggestions while you type a place name). Then either:

- paste it into `config.js` (the site's own key), or
- paste it into the **Google Maps key** box in the app (saved only in that browser).

When `config.js` has a key, visitors never see it: the **Google Maps key** box is hidden, and if
Google rejects the key the map shows "The map isn't available right now" instead. The box only
appears when `config.js` is empty, and it never shows a saved key back (paste a new one to replace it).

Restrict the key to your Netlify website address (HTTP referrers) so others can't use it.
Without a key, addresses are still found (using OpenStreetMap) and listed, but the map is hidden.

## Sign in (optional)

The app works fully without an account, and your trip is always saved in your browser. Sign-in is only for the
site owner, so she sees the same trips on every device. There is no way to create an account in the app, and
sign-ups are off in Supabase; the owner's account was made by hand. Visitors don't see a Sign in button. On a new
device the owner taps **Owner sign in** at the bottom of the page; after that, a **Sign in** / **Account** button stays
at the top right on that device:

- **Sign in** with email and password. (**Continue with Google** appears once Google sign-in is set up.)
- **Forgot password?** sends a link to choose a new password. Open it in the same browser.
- **Account** shows who is signed in, whether your trips are synced, and **Sign out**.

**Your trips on every device.** Signed in, your trips are copied to your account, so the same trips show on your phone
and your computer. The first time you sign in on a device, the trips already on it move to your account too. A change
is sent a moment after you make it; other devices pick it up when you open the app or within a minute while it's open.
Deleting a trip deletes it everywhere. Offline, the app works as usual and syncs when you're back online. If you
change the same trip on two devices while both are offline, the later change wins. Signing out keeps your trips on
that device. A device whose trips were synced with one account never sends them to another account.

To set it up (Supabase project, the `profiles` table, Google sign-in, and making yourself `super_admin`), follow
[docs/setup-supabase-auth.md](docs/setup-supabase-auth.md). Use only the Supabase **project URL** and
**publishable key** in `config.js`, never the secret key. Security rules: [docs/security.md](docs/security.md).

## Install it as an app (free)

The site is a Progressive Web App, so it can be installed like an app with no store and no cost.

The easiest way: tap **Install app** at the bottom of My trips. It shows only when your browser can install the app
and it isn't installed yet, and goes away once it is. On iPhone it tells you to tap Share, then Add to Home Screen.

- **Windows (Edge or Chrome):** open https://tripsg.netlify.app, then click the **Install** icon at the right end of the
  address bar, or open the menu (the three dots) > **Apps** > **Install this site as an app** (in Chrome: **Cast, save and
  share** > **Install page as app**). It gets its own window, and a Start menu and taskbar icon.
- **Android (Chrome):** menu > **Install app** (or **Add to Home screen**).
- **iPhone and iPad:** Share > **Add to Home Screen** (installed apps keep their saved trips longer on iOS).
- **Mac:** Chrome or Edge as on Windows; Safari 17+: File > **Add to Dock**.

Once you have opened the site once, the app and your saved trips open with no connection. The map, searches and import
need a connection. Google Maps, Photon, Nominatim, Wikipedia and sign-in answers are never stored by the app's service
worker (`sw.js`). Files: `manifest.webmanifest`, `sw.js`, `icons/` (made by
`knowledge/mobile-pwa/examples/04-make-icons.py`). When a release changes a shell file, bump `CACHE` in `sw.js`.

## Pages

Every page has the **English | Español** switch (see above).

- **Trip** (`index.html`): the planner.
- **How it works** (`how-it-works.html`): what the app does, where your trip is saved, and how the team and the Agent
  Console work.
- **Resources** (`resources.html`): every link the project relies on (this repo, the live site,
  the setup guide, and the official docs for each service).
- **Setup guide** (`guide/`): step by step, from deploying to switching on the Agent Console.
- **Agents** (`agents.html`): the agent team and the Agent Console. Anyone can open it from the **Agent team** link in
  every page's footer and see each agent's name and what they do; only a `super_admin` sees the console and can chat.
  The header link appears once you're signed in as one.

## Agent Console (admins only)

**Finding it:** click **Agent team** in the footer of any page. Visitors (signed out, or signed in without the
`super_admin` role) see only the team: each agent's name, role and personality, grouped like Coordination, Trips & places,
Design, Engineering and Safety & release (from the public `team.json`). Nothing to tap, no setup steps, no message box.
The owner signs in with the small **Owner sign in** button in the header, and the console appears without a reload.
The chat is turned off for now (`window.AGENT_CHAT_ON = false` in config.js), so she sees the same team list as
visitors. With it on, until chat is ready, she sees a **Get your team ready** checklist: Claude key added, GitHub token added (sign-in and the
role are already done by then). Each step links to the guide and ticks itself when done; then the message box unlocks.
Hiding the console from visitors is only a display choice: every `/api/` function checks the token and role itself.

**Ask the whole team:** the pinned card at the top. Giulia (the orchestrator) picks 2–4 experts, they answer in
parallel, Vittorio stress-tests big decisions, and Giulia combines it all into one answer (you can also pick the experts
yourself). Team answers can't change files: use **Ask {name} directly** to continue with one agent, who can then
propose a change for you to approve. A team question uses about 5 (at most 7) function runs and several Claude calls,
so it costs more than a single chat; each step stays under Netlify's 60-second limit.

**Voice:** **Read answers aloud** (off by default) reads the final answer with a voice you choose in **Change voice**.
The microphone button lets you dictate your question; it never sends by itself. In some browsers (e.g. Chrome) dictation
sends your voice to the browser maker's speech service. The mic is hidden where the browser can't dictate.

**On keyboards** Enter sends and Shift+Enter adds a line; on phones Enter adds a line.

The **Agents** page lists every agent in `.claude/agents/` with its name, model, personality and knowledge. Pick one
and chat: each agent answers with its own instructions, the skills it preloads, its own `knowledge/<agent>/` folder and
the model named in its file, through a Netlify Function. An agent can read the repo's files on GitHub and propose
changes. You see them as a diff, and nothing is saved until you click **Approve and commit**. Then the change is
committed to `main` on GitHub and Netlify redeploys the site.

- Only accounts with the `super_admin` role can use it; the server checks the sign-in and the role on every request.
- `.env`, `.git`, `.github`, `vendor/`, key files and non-Markdown files in `.claude/` can never be changed from the
  console. Hosting, sign-in and server files (`netlify.toml`, `_headers`, `netlify/`, `config.js`, `auth.js`, `supabase/`,
  `.claude/`), the console's own files (`agents.html`, `console.js`, `i18n.js`, `store.js`, `voice.js`, `pages.css`, `team.json`), `sw.js` and dependency files
  (`package.json`, `requirements.txt`) need an extra tick.
- If a file changed on GitHub after the diff was made, Approve stops and asks you to ask the agent again.
- To undo an approved change, revert its commit. Never force-push `main`.
- Rules and reasons: [docs/decisions.md](docs/decisions.md) and [docs/security.md](docs/security.md).

## Deploy on Netlify

The app is plain HTML/CSS/JS with no build step. `netlify.toml` holds the settings: the repo root is published as it is,
and the Agent Console's three functions are in `netlify/functions/` (with `.claude/` and `knowledge/` bundled for them).

1. In Netlify: **Add new project** > **Import an existing project** > pick this GitHub repo. Leave the build settings
   empty; `netlify.toml` sets them. Click **Deploy**. Every commit to `main` redeploys.
2. Optional: add a Google Maps key (above).
3. For the Agent Console:
   1. Set up sign-in and make yourself `super_admin`: [docs/setup-supabase-auth.md](docs/setup-supabase-auth.md).
   2. Create a Claude API key in the Claude Console (https://platform.claude.com/) and set a monthly spend limit.
   3. Create a GitHub **fine-grained** personal access token: only the `Samanthachurion/travelapp` repository,
      **Contents: Read and write**, with an expiry date.
   4. In Netlify, **Project configuration** > **Environment variables**, add the variables below with the **Functions**
      scope, marking the key and token **Contains secret values**.
   5. **Deploys** > **Trigger deploy**, then open **Agents** on the site.

The full walk-through, with every click, is the [setup guide](guide/index.html).

### Environment variables (Netlify, Functions scope)

| Name | Needed | What it is |
|---|---|---|
| `ANTHROPIC_API_KEY` | For chat | Claude API key. Secret. |
| `GITHUB_TOKEN` | For chat and Approve | Fine-grained token: this repo only, Contents read/write, with an expiry. Secret. |
| `SUPABASE_URL` | Yes | The Supabase project URL (same as in `config.js`). |
| `SUPABASE_PUBLISHABLE_KEY` | Yes | The publishable key (same as in `config.js`). Never the secret key; the functions refuse one. |
| `GITHUB_REPO` | No | Default `Samanthachurion/travelapp`. |
| `GITHUB_BRANCH` | No | Default `main`. |
| `PROPOSAL_SIGNING_SECRET` | No | Long random text that seals proposals. Default: derived from `GITHUB_TOKEN`. |
| `CONSOLE_MAX_TOKENS` | No | Cap on each answer, default `4000` (512-16000). Keeps a message inside Netlify's 60-second limit. |
| `CONSOLE_EFFORT` | No | `low` (default), `medium` or `high`. Higher is slower. |
| `MODEL_OPUS`, `MODEL_SONNET`, `MODEL_HAIKU` | No | Override the Claude model ID for that tier. Defaults are in `netlify/lib/agent-models.json`. |

The Netlify Free plan has 300 credits a month for deploys, bandwidth, requests and function time, and a 60-second limit
per function call. If the limit is reached, every project on the account pauses until next month. Each chat message is
one function call and each Approve is one production deploy, so check **Usage** in Netlify now and then. Claude API use
is billed by Anthropic, separately.

## Run it on your computer

The trip planner:

```bash
python3 -m http.server 8000      # then open http://localhost:8000
```

The Agent Console, with stand-ins for Supabase, Claude and GitHub (no keys, nothing leaves your computer):

```bash
node knowledge/_tools/console-stubs.mjs 8787     # prints the variables to use
# in a second terminal, with those variables set:
SUPABASE_URL=http://127.0.0.1:8787/supabase SUPABASE_PUBLISHABLE_KEY=sb_publishable_test \
ANTHROPIC_API_KEY=sk-test-claude ANTHROPIC_API_BASE=http://127.0.0.1:8787/claude \
GITHUB_TOKEN=ghtest_token GITHUB_API_BASE=http://127.0.0.1:8787/github GITHUB_REPO=test-owner/test-repo \
npx netlify-cli dev --offline --port 8888
curl -H "Authorization: Bearer test-admin-token" http://localhost:8888/api/agents
```

`ANTHROPIC_API_BASE` and `GITHUB_API_BASE` only accept `https://` addresses or this computer, and are for testing only.

## Tests

```bash
bash knowledge/run-examples.sh
```

Runs every example and browser test (Node 18+ and Playwright with Chromium). The Agent Console tests are
`knowledge/agent-console-engineer/examples/*.mjs` and `knowledge/qa-engineer/examples/05-agent-console.mjs`
(desktop and phone, the full Approve flow against a mocked GitHub). No test calls a real outside service.
