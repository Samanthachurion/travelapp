# Ideas: the flow and layout

By Wren (`ux-designer-apple-hig`), 2026-12-09. Design only: no app code, nothing committed. Words are in `strings.md`.
Built on `docs/personalization.md`, Chiara's `travel.md` and Marco's `data.md`, and on the current By city code
(`renderCity`, `rowHtml`, `.stopsCard`, `.rowThumb`, the toast, `say()`).

**What the traveler is trying to do.** She is in By city, looking at Roma on her phone, and wants to know "is there
anything big I haven't saved?" She wants to scan three suggestions, add the ones she likes with one tap, wave away the
rest, and get on with her day. Everything below serves that.

## 0. The design in one screen of words

- One **ideas block** under each city's stops, only in **By city**, only for cities that have a saved stop, and not in a
  read-only shared trip (nothing to add to).
- One **interests bar** above the first city. First time it is a short question card; afterwards it is one line with
  **Change**.
- Each block shows **3 cards**, then **Show more** (3 at a time, up to Chiara's cap).
- A card is a stop row in disguise: same 52 px tile, same text sizes, same tap-to-open detail. The two buttons, **Add**
  and **Not for me**, sit under the text so the card works at 320 px and at 200% text.
- The credit goes in the small note at the bottom of the page, next to "Photos from Wikimedia Commons".
- She can use the whole app without ever touching ideas. They add, they never block or nag.

## 1. Flows, step by step

### 1.1 First time (trip has stops, `trip.interests` not set)

1. She opens a trip in **By city**. Her stops show at once. Nothing waits on ideas.
2. Above the first city a card asks **What do you like to see?** with 11 chips, **Skip** and **Done**. It does not take
   focus and is not a dialog, so she can ignore it and scroll.
3. Behind it, the first city's block starts loading ideas (they do not depend on interests: Chiara, section 0). The other
   blocks load as they come near the screen.
4. She picks chips. Each chip toggles. No request is made.
5. **Done** (or **Skip**): the card closes, ideas re-rank on the phone, the bar becomes one line, and focus moves to the
   first ideas heading. Screen readers hear "Interests saved. Ideas updated." (or "Skipped. Showing the best-known places.").
6. The card never returns for this trip. (Skip counts as an answer: it saves an empty list.)

### 1.2 Reading and adding an idea

1. She scrolls to **Ideas for Roma**: 3 cards.
2. She reads name, type and visit time, the reason line, and a **Book ahead** flag if there is one. Tap the card to open
   the detail: a one-line description, **Read on Wikipedia**, the photo credit.
3. **Add** → the button says **Adding…** and is busy. The card stays put until the stop exists.
4. Success: the card leaves the block, the next idea slides up so 3 stay visible, and the stop appears in that city's list
   (the planner puts it where it belongs). She gets, together:
   - a toast at the bottom: `Added "Pantheon" in Roma.` with **Undo** (the app's existing toast, 15 s);
   - a screen reader line: `Added "Pantheon" in Roma, stop 4 of 6.`;
   - a short highlight on the new stop row (a 1.5 s tint, no movement).
5. **Focus** goes to the **Add** button of the idea that took the old card's place. If the block is now empty, focus goes to
   the block heading. Never to the top of the page, never lost. She is likely to keep going down the list, so we do not
   pull her to the new stop. Screen reader users learn the stop number from the line in step 4.
6. **Keep the screen still.** The new stop may land above the block and push it down. iOS Safari has no scroll anchoring, so
   the code measures the block's top edge before and after the change and scrolls by the difference. The card under her
   thumb does not jump.
7. **Undo** removes the stop again and puts the idea back in its old place. Focus goes to that idea's **Add**.
8. If the add fails: the button returns to **Add**, and a line under the card says why (see strings). Focus stays on
   **Add**.
9. After Add the normal flow runs: hours and closed-day checks, duplicate warning, and, when days are already planned,
   whatever any new stop does today (Unplanned or the plan-again note). Ideas add no special rule.

### 1.3 Not for me

1. **Not for me** → the card goes at once, the next idea slides in, toast `Hidden "Pantheon".` with **Undo**.
2. Focus goes to the next idea's **Add** (same rule as Add). Screen readers hear `Hidden "Pantheon". Undo is in the message at the bottom.`
3. A **Hidden ideas (n)** link appears under the cards for that city. It opens a small list in place. Each row has the name
   and **Bring back**. A restored idea returns to its rank; if that is beyond the visible cards the block grows to show it.
   Focus goes to its **Add**.
4. No confirmation alert: the action is common and undoable (HIG alerts note).

### 1.4 Show more

1. **Show more** appends 3 cards. Focus goes to the first new card (its row button), so a screen reader reads the new name.
2. Live line: `Showing 6 of 8 ideas for Roma.`
3. When all are shown, the button is replaced by the line "That's every idea for Roma. ...". There is no **Show fewer**:
   eight cards are about two screens, and a collapse control is one more thing to read. Revisit if testing says otherwise.

### 1.5 Change interests later

1. The bar above the first city says **Interests: History, Museums and art** with **Change**. With none: **Showing the
   best-known places** with **Pick interests**.
2. **Change** opens a **sheet** (the app's `dialog.sheet`): same chips, **Cancel** and **Done**. A sheet, not the inline card,
   because she may be far down the page. Escape and Cancel close it with no change. Native dialog handles the focus trap;
   focus returns to **Change**.
3. **Done** re-ranks every block on the phone. No new request. Hidden ideas stay hidden. Say: `Interests saved. Ideas updated.`

I kept **Edit trip** out of this on purpose. One place to change interests is easier to find than two, and the bar is
always in view where the ideas are. If testing shows people look in Edit trip, add the same line there; it opens the same sheet.

## 2. The interest picker

**Where.** In By city, directly above the first city (after the order line and the existing suggestion summary).
First time: a card. Afterwards: the one-line bar. Same slot, so nothing else moves.

**First-time card**

```
What do you like to see?
Pick a few and we'll show those first. The best-known places always show.

 [ History and ancient sites ] [ Museums and art ]
 [ Churches and cathedrals ] ...
 (11 chips)

 Nothing picked. You'll see the best-known places.
                                  [ Skip ]  [ Done ]
```

**Chips**
- Multi-select toggle buttons (`<button type="button" aria-pressed>`) in a `role="group"` labelled "Interests". Names and
  order from Chiara's table, section 1. The Spanish names are in `strings.md`.
- Off: outline. On: filled green with a **check icon**, so the state is not color alone.
- At least 44 px tall, 8 px gap, they wrap like text. A long name ("Castles, palaces and fortresses") wraps inside its chip;
  nothing is cut off. No sideways scroll, ever (unlike the day buttons, this is not a scroller).
- Order: the table order. No search, no "select all": 11 is a short list.
- The status line under the chips shows the count ("3 picked") or the no-interest sentence. It is not a live region: each chip
  already announces its own state.

**Buttons**
- **Done** is the primary action (green). It works with zero chips: the result is the same as **Skip**.
- **Skip** is the quiet one (text button). Both are 44 px tall and sit side by side; under 480 px they stack, full width,
  with **Done** first.
- No "Cancel" on the first-time card: ignoring the card is the way out.

**What is saved.** `trip.interests`: absent = never asked (show the card); `[]` = asked, none; otherwise the keys. Per trip.

**No interests.** The ranking is plain "fame" (Chiara, section 2): famous places only. The block works the same and the
bar says **Showing the best-known places**. Interests only reorder; they never hide something famous.

**Read-only shared trip:** no card, no bar, no blocks.

## 3. The ideas block

Sits after the city's `.stopsCard`, before the long-leg note. It is **not** inside the white stops card: those rows are her
trip, these are suggestions. Sable decides how to set it apart (a lighter card, a dashed edge); the layout below stays.

```
Ideas for Roma                                  <- h3, not a link
Near your stops and across the city              <- one muted line
 card
 card
 card
 [ Show more ]
 Hidden ideas (2)  v                             <- only when something is hidden
```

### 3.1 The card

```
[52 px tile]  Castel Sant'Angelo                      ⌄
              Castle or palace · About 2 h
              About 300 m from Passetto di Borgo
              [Book ahead]                      <- only if listed
              [ + Add ]  [ Not for me ]
```

- **Tile:** the same 52 px `.rowThumb`: a free Wikimedia photo when there is one (looked up the same way as stop photos,
  only near the screen), otherwise the pin on the beige tile. Decorative: `alt=""`.
- **Name:** `.stopName` style (1rem, 600). No number: ideas are not stops yet.
- **Type · visit time:** `.rowSub` style. The type is a **short word** per interest ("Museum", "Church", "Castle or palace"),
  not the long picker name, so it fits one line at 390 px. Strings are in `strings.md`. Visit time is "About 2 h" or
  "About 30 min", rounded to 30 min, from `Planner.visitMinutes` (Chiara, section 4).
- **Reason line** (one line, first match wins): UNESCO, then "About {N} m from {stop}", then "One of the best-known places in
  {city}", then "Matches your interest: {interest}". It wraps; it is never cut.
- **Book ahead:** a small outlined tag with the clock icon and the words, same shape as `.cityTag`, in the text color (it is
  advice, not an error, so no amber). Only for places in the shipped table; no entry means no tag, and the card never says
  "no booking needed". The detail has the sentence ("Timed slot compulsory...") and **Official site ↗** when the table has one.
- **Detail (tap the card, like a stop row):** the Wikipedia one-line description, **Read on Wikipedia ↗**, the photo credit
  line. The credit for Wikipedia text and for the photo sit exactly where that text and photo are. Structure follows
  `rowHtml`: the toggle `button` holds tile, text and chevron; the action buttons are **outside** it (buttons cannot nest);
  the detail `div` follows.
- **Buttons:** **Add** (secondary pill with a plus icon, text kept) and **Not for me** (text button). 44 px tall, 8 px apart,
  wrapping if they must. On wide screens (laptop) Sable may move **Add** to the trailing edge of the row.
- Names and reasons come from Wikimedia and from her own stop names: escape with `esc()`.

**Why the buttons sit under the text.** At 320 px the text column is about 130 px if **Add** sits beside it, and at 200%
text it collapses. Under the text it survives both. The cost is about 44 px per card; I think it is worth it for a
list she thumbs through.

### 3.2 How many, and what "Show more" does

- First 3; **Show more** adds 3; at most Chiara's cap (`min(8, 2 + 2 × days)`, never fewer than 4). If fewer pass the floors, show
  fewer. Never pad.
- After **Add** or **Not for me** the next idea slides in, so 3 stay visible. The cap limits what is shown **at one time**; it
  is not "used up" by adds and hides (so the list shrinks only when the floors run out). Chiara, please confirm.
- Both of her sources should be visible in the first 3 (Chiara's mix rule).
- Ideas already saved or hidden never show (Chiara, section 4).

### 3.3 Loading

Load a block when it is within 200 px of the screen (like photos); the first city's block starts at once. One city at a time
for the heavy request (Marco). **No prefetch at "Plan my days".** It is not needed and costs her data.

### 3.4 The credit

A second small line under "Photos from Wikimedia Commons" at the bottom of the page: **Ideas from Wikipedia and Wikidata**.
Same class (`.photosNote`), same size (.7rem), same muted color, centered. It shows only while an ideas block is on the page,
as the photos note does. Wikipedia text is CC BY-SA, so each opened card also links to its article. No credit inside the
block: it would repeat three times a screen.

## 4. States

Each block has its own state. The page never waits on ideas.

| State | What she sees | Focus and sound |
|---|---|---|
| **Loading** | Heading, then 3 skeleton rows: a 52 px square and two grey bars. `aria-busy="true"` on the block; skeleton `aria-hidden`. No shimmer under reduced motion | Polite status "Finding ideas for Roma…" only when she asked (Try again, or after a change). Silent on first scroll |
| **OK** | Heading, sub line, up to 3 cards, **Show more** | None |
| **Stale** (cache older than 14 days) | Cards as in OK. Refresh runs quietly; a new answer is used the next time the block draws, never while she is reading it, so cards do not move. If the refresh fails: one muted line "Couldn't update. Showing ideas saved on {date}." | None |
| **Offline, cache exists** | Cards, plus one muted line "You're offline. Showing ideas saved on this phone." **Add** still tries; if it needs the network it fails kindly (4.1) | None |
| **Offline, no cache** | Heading and one line "You're offline. Connect to see ideas for Roma." No spinner, no button | None |
| **Failed** | Heading and "Couldn't load ideas for Roma." with **Try again** | Try again starts loading; focus moves to the block heading (`tabindex="-1"`), since the button is replaced |
| **Rate limited** (Marco: `limited`) | "Ideas are busy right now. Try again in a minute." with **Try again** (it waits out the pause) | Same as failed |
| **Nothing more** (she reached the end) | Where **Show more** was: "That's every idea for Roma. Know another place? Use Add a place." **Hidden ideas** link stays | Focus is already on the last card she touched |
| **None at all** (thin city) | Heading and "Nothing to suggest in {city} right now." No button | None |
| **Aborted** (she left the page) | Nothing | None |

Rules: a failed block never shows an empty box. The error stays in the block, near the problem, and the rest of the page
works (HIG writing note). No exclamation marks, no blame. A failure is never cached (Marco), so **Try again** really tries.

### 4.1 Add failed or offline

Under the card, muted, with the warn icon: "Couldn't add Pantheon. Try again." or, offline, "You're offline. Connect to add
Pantheon." The card stays, **Add** is ready. If Marco can add from the Wikidata coordinates alone, offline Add can simply
work and the address fills in later; that is better for her on a weak signal (question below).

## 5. Day view and Budget

**By city only. I agree with the default.**

- **By day** is the plan she has already made. Suggestions there would ask her to re-plan, which is a different decision
  (Chiara: day trips and day choices belong to the plan). It is also the busiest screen on the phone.
- **Budget** has nothing to do with places to visit.
- The route is simple: ideas in By city, **Add**, then the stop follows the normal days rules. If she has planned days, the
  new stop lands the way any added stop does.
- The map strip shows her trip, not ideas. Everything on the map is in the list, and the list has ideas the map does not.
  That keeps the "map is also in the list" rule.
- Later, if she asks for it: one line in By day, "3 ideas for Roma", that switches to By city. Not now.

## 6. Accessibility

- **Targets:** chips, **Skip**, **Done**, **Add**, **Not for me**, **Show more**, **Try again**, **Hidden ideas**, **Bring back**, **Change**
  and the card's toggle row: 44 px minimum height; 8 px gaps. The card toggle is the whole text area (well over 44 px).
- **Labels (VoiceOver and voice control).** The accessible name must contain the visible words (WCAG 2.5.3), so Voice
  Control "tap Add" works:
  - Add: `Add Pantheon to Roma`
  - Not for me: `Not for me, Pantheon`
  - Show more: `Show more ideas for Roma`
  - Hidden ideas: `Hidden ideas, 2`, with `aria-expanded`
  - Bring back: `Bring back Pantheon`
  - Try again: `Try again, ideas for Roma`
  - Change: `Change interests`
  - Chip: its name, with `aria-pressed`; group label "Interests"
  - Card toggle: reads name, type and time, reason, book-ahead, with `aria-expanded`. The tile is `alt=""`.
- **Block:** `<section aria-labelledby>` with an `h3`, so the Headings rotor jumps between cities' ideas. The city name today
  is a plain div; I do not change that.
- **Live region:** `say()` into `#pageStatus` (polite). Say only what she caused: Add, Not for me, Undo, Bring back, Show more,
  Done, Try again. Do not announce every block that loads while she scrolls. Exact wording is in `strings.md`.
- **Keyboard:** Tab order is bar, then each city's stops, then that city's block (toggle, **Add**, **Not for me**, ... **Show more**,
  **Hidden ideas**). Enter and Space on chips and buttons. The sheet closes on Escape. No traps except the native dialog.
- **Focus after change:** as in section 1. Focus is never dropped onto `body` when a card disappears.
- **No sideways scroll at 320 px:** everything wraps (`min-width: 0`, `overflow-wrap: anywhere`); no fixed widths beyond the
  52 px tile; chips and buttons `flex-wrap`. Safe-area padding as the rest of the page. Test 320, 375, 390, 430, portrait
  and landscape.
- **200% text:** rows grow, nothing is cut or ellipsized, buttons wrap under the text, **Done** and **Skip** stack. Use `min-height`,
  never `height`, on chips and buttons.
- **Color:** a selected chip has the check; **Book ahead** has icon and words; the reason line is muted text at 13 px, the same
  as `.rowSub` (about 5:1 on the card, both modes). Focus ring 3 px `--focus`.
- **Motion:** cards leave and arrive with a 150 ms fade at most; none under `prefers-reduced-motion`. No skeleton shimmer under
  reduced motion.
- **Language of the description:** Wikipedia's one-line description is English. In the Spanish interface it is shown with
  `lang="en"` so the screen reader switches voice, and only inside the opened detail.

## 7. Mockup: Roma on a phone (390 px wide)

Saved: Trevi Fountain and Passetto di Borgo. Ideas: three, then **Show more**. The interests are History and Museums.
`[ ]` is a 52 px tile (photo or pin). `▢` is a button.

```
┌──────────────────────────────────────────────┐
│ ‹  Italia 2027                    Edit   (+) │
│    Mar 3 to Mar 16 · 14 days · 59 places     │
├──────────────────────────────────────────────┤
│ ░░░░░░░ map strip, 132 px ░░░░ [Expand map]  │
├──────────────────────────────────────────────┤
│  ( By city )     By day      Budget          │
│                                              │
│  Interests: History and ancient sites,       │
│  Museums and art                  Change     │  <- the bar (one line when there is room)
│                                              │
│  ● Roma                  Open in Google Maps ↗│
│ ┌──────────────────────────────────────────┐ │
│ │ [ ]  1. Trevi Fountain                 ⌄ │ │
│ │      Fountain · 30 min · Free            │ │
│ ├──────────────────────────────────────────┤ │
│ │ [ ]  2. Passetto di Borgo              ⌄ │ │
│ │      Historic site · 30 min · Free       │ │
│ └──────────────────────────────────────────┘ │
│                                              │
│  Ideas for Roma                              │
│  Near your stops and across the city         │
│ ┌ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┐ │
│   [ ]  Castel Sant'Angelo                ⌄   │
│        Castle or palace · About 2 h          │
│        About 300 m from Passetto di Borgo    │
│        [ + Add ]   Not for me                │
│ ├ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┤ │
│   [ ]  Galleria Borghese                 ⌄   │
│        Museum · About 2 h                    │
│        One of the best-known places in Roma  │
│        ( ◷ Book ahead )                      │
│        [ + Add ]   Not for me                │
│ ├ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┤ │
│   [ ]  Baths of Caracalla                ⌄   │
│        Historic site · About 2 h             │
│        Matches your interest: History and    │
│        ancient sites                         │
│        [ + Add ]   Not for me                │
│ └ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┘ │
│                                              │
│              [   Show more   ]               │
│                                              │
│  ↓ 3 km · Long travel day to Firenze ...     │  <- the leg note, as today
│                                              │
│            (rest of the page)                │
│       Photos from Wikimedia Commons          │  <- small, muted
│       Ideas from Wikipedia and Wikidata      │  <- same style, right under it
└──────────────────────────────────────────────┘
```

Order is by Chiara's rank: the near idea first here because it is also a must-see; the mix rule (one "near", one "top in the
city") holds in the first three.

**First-time card (same slot as the bar):**

```
│ ┌──────────────────────────────────────────┐ │
│ │ What do you like to see?                 │ │
│ │ Pick a few and we'll show those first.   │ │
│ │ The best-known places always show.       │ │
│ │                                          │ │
│ │ (✓ History and ancient sites)            │ │
│ │ ( Museums and art ) ( Churches and       │ │
│ │ cathedrals ) ( Castles, palaces and      │ │
│ │ fortresses ) ... 11 chips, wrapping      │ │
│ │                                          │ │
│ │ 1 picked                                 │ │
│ │ [          Done          ]               │ │
│ │ [          Skip          ]               │ │  <- stacked under 480 px
│ └──────────────────────────────────────────┘ │
```

**Loading (one block):**

```
│  Ideas for Roma                              │
│  Near your stops and across the city         │
│   ▢▢  ▬▬▬▬▬▬▬▬▬▬▬▬                           │
│   ▢▢  ▬▬▬▬▬▬▬                                │
│   ▢▢  ▬▬▬▬▬▬▬▬▬▬▬▬   (x3)                    │
```

**Hidden ideas opened:**

```
│  Hidden ideas (2)  ^                         │
│   Capuchin Crypt                [ Bring back ]│
│   Circus Maximus                [ Bring back ]│
```

## 8. What this design needs from the code (for Vittorio, Marco, Nico)

- `trip.interests`: absent, `[]` or keys; `trip.hiddenIdeas`: Wikidata ids (Chiara's handoff). Both per trip.
- One 52 px tile function shared with stops (`thumbHtml`), so photos, pin and the "photos near screen only" lookup are reused.
- A `renderIdeas(city)` that returns the block's HTML and a `focusAfter(el)` helper; a scroll-keeping helper around the
  re-render (measure the block's top before and after).
- The toast and `say()` already exist. The toast needs only a new action (Undo of an add or a hide).
- The ideas credit is one more `<p class="photosNote">`, shown when any block is on the page (like `syncPhotosNote`).

## 9. Not decided here (and who decides)

- Whether **Add** can work offline from Wikidata coordinates (Marco and Vittorio).
- Whether the cap is "at a time" (my reading) or "per trip" (Chiara).
- A Spanish wording for each book-ahead line is in `strings.md`; the facts stay Chiara's.
