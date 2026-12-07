# Phase 1 (day by day plan): markup contract

By Sable. Date: 2026-12-05. Styles: `style.css`, section "Phase 1" (appended at the end). Flow and wording: `ux.md` Part B and
`strings-phase1.md`; shared names: `phase1-contract.md`. Text below is placeholder; real text comes from `t(key)`.
Same rules as `ui.md`: every value put into the page with `innerHTML` goes through `esc()`, no emoji or glyph as an icon, and
every class that sets `display` has a `[hidden]` rule, so `el.hidden = true` works.

## Rules for the builder

- Icons: `<span class="ico ico-warn" aria-hidden="true"></span>`. Names: `ico-warn`, `ico-clock`, `ico-house`, `ico-walk`,
  `ico-check`, `ico-prev`, `ico-next`, `ico-minus`, `ico-plus`. They are CSS masks and take the text colour. The only text
  glyph kept is the trailing "↗" on links that open a new tab, in `<span aria-hidden="true">↗</span>` plus a `.sr`
  "(opens in a new tab)".
- Nothing here carries meaning by colour alone: every warning has an icon and words, the selected switch option has a check
  and a heavier border, a disabled option has a dashed border.
- City colour: reuse the existing `.dot` and `.num` (inline `background`). The city name is always in the text beside it.
- Glass is used on one thing only: the sticky day picker (`.dayPicker`). Rows, cards and sheets are solid.
- Heading levels: `h1` trip name, `h2` "2. Your trip", `h3` for "Plan your days" and for each day, `h4` for a neighborhood.
- Reuse, don't redefine: `.card`, `.sheet`, `.sheetActions`, `.fieldErr`, `.notice` (+ `.warn`), `.toast`, `.suggest`, `.field`,
  `.stop`, `.num`, `.stopBody/.stopName/.stopAddr/.stopNote`, `.hop`, `.sr`, `button.link`, `.btnPrimary`.

## 1. Trip dates

### Edit trip sheet (`#tripDialog`): add after the name input and its error, before `.sheetActions`

```html
<div class="dateRow">
  <div class="dateField">
    <label for="tripStartInput">Start date</label>
    <input id="tripStartInput" type="date" autocomplete="off" aria-describedby="tripDateErr" />
  </div>
  <div class="dateField">
    <label for="tripEndInput">End date</label>
    <input id="tripEndInput" type="date" autocomplete="off" aria-describedby="tripDateErr" />
  </div>
</div>
<p id="tripDateErr" class="fieldErr" role="alert" hidden>The end date is before the start date.</p>
```

- Two columns when the sheet is at least 292px wide, one column below (320px phones). Native pickers; inputs 44px high.
- On error: remove `hidden`, set `aria-invalid="true"` on the end input, keep focus there; clear both when fixed.
- Removing dates: native clearing differs by browser (iOS has none). See Questions.

### Trip card and the list sections

`<p class="tripDates">Mar 10-16, 2027</p>` stays as in `ui.md` (remove its `hidden`). A past trip's card gets the extra class
`past` (`<li class="tripCard past">`): only its colour strip fades; the heading "Past" says the rest.

With 4 or more trips, hide `#tripList` and show the sections container; with 3 or fewer keep today's flat `#tripList`:

```html
<div id="tripSections" class="tripSections" hidden>
  <section class="tripSection" aria-labelledby="secUpcoming">
    <h2 id="secUpcoming" class="tripSectionHead">Upcoming</h2>
    <ul class="tripList"> <li class="tripCard"> ... </li> </ul>
  </section>
  <!-- "No dates" (id secNoDates), "Past" (id secPast): leave out a section that has no trips -->
</div>
```

Put `#tripSections` right after `#tripList` inside `#tripsView`.

## 2. By city | By day switch

Two real radios, one visible control. Put it as the first thing inside the "2. Your trip" card, under the heading row.
`#groups` (By city) and `#dayArea` (By day) are siblings under it; show one.

```html
<fieldset id="viewSwitch" class="viewSwitch">
  <legend class="sr">Show the trip</legend>
  <div class="segs">
    <label class="seg"><input type="radio" name="planView" value="city" checked><span>By city</span></label>
    <label class="seg"><input type="radio" name="planView" value="day"><span>By day</span></label>
  </div>
</fieldset>
<div id="viewSwitchNote" class="viewSwitchNote" hidden>     <!-- no dates, or no stops -->
  <p>Add dates to plan your days.</p>
  <button type="button" id="addDatesBtn" class="btnSecondary">Add dates</button>   <!-- opens the Edit trip sheet -->
</div>
```

- No dates: `disabled` on the By day radio, `aria-describedby="viewSwitchNote"` on the fieldset, show the note (`.viewSwitchNote`
  has a `[hidden]` rule). No stops: same, with the "Add some places first" text and no button.
- Arrow keys switch the radios natively; no script needed for keyboard. Listen to `change`.
- Selected: card-coloured pill, 2px green border, check icon, bold. Focus: 3px ring on the pill.

## 3. "Plan your days" setup (`#daySetup`, shown in By day until days exist)

```html
<section id="daySetup" class="daySetup" aria-labelledby="daySetupTitle">
  <h3 id="daySetupTitle">Plan your days</h3>
  <p class="muted" id="daySetupRange">Tue, Mar 10 to Sun, Mar 15 · 6 days</p>
  <p class="daySetupQ" id="daySetupQ">How many days in each city?</p>
  <ul class="cityDays" aria-labelledby="daySetupQ">
    <li class="cityDay">
      <span class="cityName"><span class="dot" style="background:#009246"></span>Roma</span>
      <span class="stepper" role="group" aria-label="Days in Roma">
        <button type="button" class="stepBtn minus" data-city="Roma" aria-label="Fewer days in Roma"></button>
        <output class="stepVal">3</output>
        <button type="button" class="stepBtn plus" data-city="Roma" aria-label="More days in Roma"></button>
      </span>
      <span class="cityStops">14 stops</span>
    </li>
  </ul>
  <p id="daySetupCount" class="daySetupCount" role="status"><span class="ico ico-check" aria-hidden="true"></span>6 of 6 days used.</p>
  <p id="daySetupFix" class="daySetupFix" hidden>Take 1 day away.</p>     <!-- "Add 1 more day or take 1 away." -->
  <p id="daySetupKey" class="daySetupKey" hidden>Opening hours need a <a href="#keyBox">Google Maps key</a>.</p>
  <button type="button" id="planDaysBtn" class="btnPrimary" aria-describedby="daySetupFix" disabled>Plan my days</button>
</section>
```

- Count line: use `ico-check` when the totals match, `ico-warn` when not (icon plus words, never colour). Rewrite its text on
  every step; `role="status"` announces it.
- Disable the minus button at the minimum, keep it in the tab order only when enabled. `Plan my days` is `disabled` until the totals
  match; the reason is in `#daySetupFix`, linked with `aria-describedby`.
- 44px steppers; the city name wraps; the stops count sits under the name; at 320px nothing scrolls sideways.
- One-city trips skip the list: build the page without `.cityDays`.

## 4. Day picker: previous, select, next (decision: one picker at every width, no tabs)

```html
<div id="dayPicker" class="dayPicker" role="group" aria-label="Choose a day">
  <button type="button" id="dayPrev" class="dayNav" aria-label="Previous day"><span class="ico ico-prev" aria-hidden="true"></span></button>
  <div class="daySelectWrap">
    <label for="daySelect" class="sr">Day</label>
    <select id="daySelect" class="daySelect">
      <option value="2027-03-10">Tue, Mar 10 · Roma</option>
      <!-- one per day, in order -->
      <option value="all">All days</option>
      <option value="unplanned">Unplanned (3)</option>
    </select>
  </div>
  <button type="button" id="dayNext" class="dayNav" aria-label="Next day"><span class="ico ico-next" aria-hidden="true"></span></button>
</div>
```

Why a picker and not tabs, also on desktop (this answers `ux.md` B10 question 7):

- The planner panel is 400px wide, so 6 to 14 day tabs do not fit; they would scroll sideways, which hides days and fails at
  200% zoom and at 320px.
- Tabs need the ARIA tab pattern (roving tabindex, arrows, panels). A select is native: the phone gives a wheel, VoiceOver
  and keyboard work with no script, and "All days" and "Unplanned" fit in the same list.
- One pattern at every width means one thing to test and to learn.

Behaviour: Previous and Next step through dates only; disabled (`disabled`) on the first and last day and when All days or
Unplanned is chosen. The bar is sticky and glass (solid under `prefers-contrast: more`, `prefers-reduced-transparency`, and
without `backdrop-filter`). On phones it bleeds 8px past the card padding so the select keeps about 150px at 320px; option
text is short ("Tue, Mar 10 · Roma"; the heading below has the full text).

## 5. The day (`#dayView`, one `.dayBlock` per day shown)

```html
<section id="dayView" class="dayView" aria-label="Day plan">   <!-- #dayPicker is its first child -->
  <p id="dayStatus" class="sr" role="status"></p>               <!-- "Showing Wed, Mar 11 · Firenze, 4 stops" -->
  <div class="dayBlock">
    <h3 class="dayHeading" tabindex="-1"><span class="dot" style="background:#009246"></span>Tue, Mar 10 · Roma</h3>
    <p class="dayMeta">Day 1 of 6 · 5 stops</p>
    <div class="dayLinks" role="group" aria-label="Open this day in Google Maps"> ... section 8 ... </div>
    <p class="dayNote warn"><span class="ico ico-warn" aria-hidden="true"></span><span>2 stops moved because they're closed.</span></p>
    <ol class="stops dayList"> ... rows ... </ol>
    <p class="dayNote warn">...This day has 9 stops. Most people manage 4 to 6. <button type="button" class="link">Move some</button></p>
    <details id="hotelBox" class="hotelBox"> ... section 7 ... </details>
    <div class="dayTools"><button type="button" id="checkHoursBtn" class="btnSecondary">Check opening hours</button></div>
    <!-- progress, result notice, footer note: section 9 -->
  </div>
</section>
```

- All days: several `.dayBlock`, each with its own `h3` and list, and no links, hotel box or tools. Unplanned: one block, heading
  "Unplanned", rows from section 6 without number, walking rows or time badge.
- Empty day: `<div class="dayState"><p>Nothing planned for this day. Move a stop here, or add one.</p><button type="button" class="btnSecondary">Add a stop</button></div>` instead of the `ol`.
- `.dayNote` (soft) is for information; add `warn` (amber, icon) for moved stops, long days and "Closed on all your days".
  Reuse `.notice` (with its button) for results that need an action (section 9).
- After a day change, don't move focus; update `#dayStatus` and the `h3`.

## 6. Rows in the list (`ol.stops.dayList`)

Order inside the `ol`: start row, walking row, [neighborhood heading], stop, walking row, ..., last stop, back row.

```html
<!-- Start and end of the day, only when the city has a hotel -->
<li class="dayAnchor">
  <span class="anchorMark"><span class="ico ico-house" aria-hidden="true"></span></span>
  <span class="anchorText"><span class="anchorLabel">Start:</span><strong>Hotel Raphael</strong></span>
  <button type="button" class="rowBtn" id="changeHotelBtn">Change</button>        <!-- the end row has no button -->
</li>

<!-- Walking row between two stops (and hotel to first stop) -->
<li class="hop walk"><span class="ico ico-walk" aria-hidden="true"></span><span>1.2 km · about 15 min walk</span></li>
<li class="hop walk far"><span class="ico ico-warn" aria-hidden="true"></span><span>1.9 km · Far apart: about 32 min walk. Consider a taxi or metro.</span></li>

<!-- Neighborhood heading, only when it changes and only when the data has one -->
<li class="areaHead"><h4>Trastevere · 3 stops</h4></li>

<!-- A stop -->
<li class="stop dayStop" data-id="ID">
  <span class="num" style="background:#009246">1</span>
  <div class="stopBody">
    <div class="stopName">Colosseum
      <span class="timeBadge"><span class="ico ico-clock" aria-hidden="true"></span><span class="sr">Fixed time </span><time datetime="10:00">10:00</time></span>
    </div>                                                   <!-- badge only with a fixed time -->
    <div class="stopAddr">Piazza del Colosseo, 1, Roma</div>
    <div class="stopNote">Tickets at 10:00</div>
    <!-- hours line: exactly one of the next three, or none when open -->
    <p class="stopHours">Hours unknown <a href="..." target="_blank" rel="noopener noreferrer">Check on Google Maps <span aria-hidden="true">↗</span><span class="sr">(opens in a new tab)</span></a></p>
    <div class="stopWarn"><p><span class="ico ico-warn" aria-hidden="true"></span><span>Closed Mondays. Moved to Tuesday.</span></p>
      <button type="button" class="rowBtn" data-act="keep" data-id="ID" data-day="2027-03-09">Keep on Monday</button></div>
    <div class="stopWarn"><p><span class="ico ico-warn" aria-hidden="true"></span><span>Closed on all your days in Roma. Check your dates.</span></p></div>
    <div class="stopActions">
      <button type="button" class="rowBtn" data-act="move" data-id="ID" aria-haspopup="dialog" aria-label="Move Colosseum to another day">Move</button>
      <button type="button" class="rowBtn" data-act="time" data-id="ID" aria-label="Set time for Colosseum">Set time</button>
    </div>
  </div>
</li>
```

- Walking rows are plain list text: "about" always shows. The far flag has an icon, a left bar and the words.
- The hours text is secondary grey; the closed-day box is amber with icon and words. A day with a stop open on its day shows no
  hours line (nothing to say). Every row's buttons are 44px high; they wrap under the text at 320px.
- Stop rows keep today's click-to-focus behaviour (`.stop` hover). Stops can be removed from the day view too (orchestrator decision 6): the same `×` as By city, no confirm.
- Unplanned row: `<li class="stop dayStop unplanned">` without `.num`, `.timeBadge` or "Set time"; only Move.

## 7. Hotel card

```html
<details id="hotelBox" class="hotelBox">          <!-- closed until a hotel is set; summary text changes when set -->
  <summary>Where are you staying in Roma?</summary>      <!-- set: "Hotel in Roma: Hotel Raphael" -->
  <form id="hotelForm" class="hotelForm" novalidate>
    <label for="hotelName">Place name</label>
    <div class="field">
      <input id="hotelName" type="text" placeholder="Start typing, e.g. Hotel Raphael" autocomplete="off"
             role="combobox" aria-autocomplete="list" aria-controls="hotelSuggest" aria-expanded="false" />
      <ul id="hotelSuggest" class="suggest" role="listbox" hidden></ul>
    </div>
    <button type="submit" id="hotelAddBtn">Add hotel</button>
    <p id="hotelMsg" class="msg" role="status"></p>
  </form>
</details>
```

The start row's **Change** opens this `details` and focuses `#hotelName`. It uses the same suggestion code as the add form.

## 8. Open this day in Google Maps

```html
<div class="dayLinks" role="group" aria-label="Open this day in Google Maps">
  <a class="btnSecondary" href="URL" target="_blank" rel="noopener noreferrer">Open this day in Google Maps <span aria-hidden="true">↗</span><span class="sr">(opens in a new tab)</span></a>
</div>
```

Split days: one `a.btnSecondary` per URL with the text "Open part 1 of 2 ↗", "Open part 2 of 2 ↗" (the group label still
names the whole). The links flex and wrap, each at least 200px wide. It is secondary on purpose: the one primary action is
**Plan my days** / **Add to itinerary**.

## 9. Opening hours check: progress, results, footer note

```html
<div id="hoursProgress" class="hoursProgress" hidden>
  <div class="hoursRow">
    <p id="hoursProgressText" role="status">Checking opening hours… 12 of 40</p>
    <button type="button" id="hoursCancel" class="link">Cancel</button>          <!-- aborts through the AbortSignal -->
  </div>
  <progress id="hoursBar" max="40" value="12" aria-hidden="true"></progress>   <!-- the text says it; hide the bar from readers -->
</div>
<div id="hoursNotice" class="notice warn" role="status" hidden>                  <!-- offline / partial failure; add .warn only for failures -->
  <p>Couldn't check hours for 3 places. They show Hours unknown.</p>
  <button type="button" id="hoursRetry">Try again</button>
</div>
<p id="hoursNote" class="hoursNote" hidden>Hours can change, and holidays aren't included. Check before you go.</p>
```

- Show `#hoursNote` once, at the bottom of the day view (not on rows), after a check ran. While checking, disable
  `#planDaysBtn` or `#checkHoursBtn` (`disabled`) and hide the Cancel when no `signal` is used.
- Moved-stop count goes in a `.dayNote warn` (section 5), the per-row message in `.stopWarn` (section 6).
- The progress bar is a determinate `<progress>` with a 1px outline, so it needs no animation.

## 10. Setting a fixed time on a stop (keyboard and phone)

Decision: the row's **Set time** button (**Change time** once set) opens a small sheet with a native `<input type="time">`. On a
phone it is the system time wheel; on a keyboard the field takes typed digits, Tab, Esc and Enter, and the dialog returns
focus to the button. No custom popover or drag.

```html
<dialog id="timeDialog" class="sheet" aria-labelledby="timeDialogTitle">
  <div class="sheetHead"><h2 id="timeDialogTitle">Set a time for Colosseum</h2></div>
  <form id="timeForm" class="tripForm" novalidate>
    <p id="timeHelp" class="muted">Tue, Mar 10. It stays on this day, at this time.</p>
    <label for="timeInput">Time</label>
    <input id="timeInput" type="time" aria-describedby="timeHelp timeErr" />
    <p id="timeErr" class="fieldErr" role="alert" hidden>Enter a time, like 10:00.</p>
    <div class="sheetActions">
      <button type="button" id="timeCancel" class="secondary">Cancel</button>
      <button type="submit" id="timeSave">Save</button>
    </div>
    <div id="timeRemoveRow" class="sheetDanger" hidden>                 <!-- only when a time is set -->
      <button type="button" id="timeRemoveBtn" class="link">Remove time</button>
    </div>
  </form>
</dialog>
```

Only stops that have a day get the button (not Unplanned). The badge on the row is text, not a control.

## 11. The Move menu

Decision: a modal sheet with one button per day, not a floating `role="menu"` (arrow-key menus, positioning and a 14-day list
are fragile at 320px; a `<dialog>` gives focus handling and Esc for free, and matches every other sheet in the app).

```html
<dialog id="moveDialog" class="sheet" aria-labelledby="moveDialogTitle">
  <div class="sheetHead"><h2 id="moveDialogTitle">Move Pantheon to</h2></div>
  <ul class="moveList">
    <li><button type="button" class="moveItem" aria-current="true" disabled>
      <span class="moveDay">Tue, Mar 10</span><span class="moveCity">Roma · Current day</span></button></li>
    <li><button type="button" class="moveItem" data-day="2027-03-11"><span class="moveDay">Wed, Mar 11</span><span class="moveCity">Roma</span></button></li>
  </ul>
  <button type="button" class="moveItem unplannedItem" data-day=""><span class="moveDay">Unplanned</span></button>
  <div class="sheetActions"><button type="button" id="moveCancel" class="secondary">Cancel</button></div>
</dialog>
```

The current day is `disabled` with `aria-current="true"` and the words "Current day" (written by the builder, no colour or CSS text).
Each item names its city, so moving to another city's day is visible. After the move, reuse `#tripToast` ("Moved Pantheon to
Wed, Mar 11." plus **Undo**) and write the same text into `#pageStatus`.

## 12. Changes to existing rules

None changed (section 13 adds the suggestion classes). Phase 1 only adds rules at the end of `style.css`. They rely on existing tokens and extend `.hop`, `.stop` and
`.notice` by adding classes (`hop walk`, `stop dayStop`).

## 13. Suggestions (markup contract, Wren, 2026-12-06)

Flow and wording: `ux.md` Part C and `strings-phase1.md` sections 9 to 14. Sable styles every class marked **new**; the
rest exist. Same rules as above: `esc()` on every value, `[hidden]` rule on every class that sets `display`, no emoji.
Text below is placeholder; real text comes from `t(key)`. One new icon: `ico-star` (outline) and `ico-star-fill`
(filled), as CSS masks like the others.

### 13.1 The card (`.notice.suggCard`)

```html
<div class="notice suggCard" id="sg-ID" role="group" aria-labelledby="sg-ID-l sg-ID-m" tabindex="-1"
     data-sugg="ID" data-kind="over">
  <p class="suggEyebrow" id="sg-ID-l">Suggestion</p>
  <p class="suggMsg" id="sg-ID-m">Firenze needs about 3 days. You gave it 2.</p>
  <div class="suggActions">
    <button type="button" class="btnPrimary suggBtn" data-opt="0">
      <span class="suggBtnLabel">Use Belluno's day</span><span class="sr">. </span>
      <span class="suggBtnHint">Unplanned: Sedico and Belluno.</span>
    </button>
    <button type="button" class="btnSecondary suggBtn" data-opt="1">
      <span class="suggBtnLabel">Add a day to Firenze</span>
    </button>
    <!-- a link-type option (Check the hours) -->
    <a class="btnSecondary suggBtn" href="URL" target="_blank" rel="noopener noreferrer">
      <span class="suggBtnLabel">Check the hours <span aria-hidden="true">↗</span><span class="sr">(opens in a new tab)</span></span>
    </a>
    <button type="button" class="link suggNot">Not now</button>
  </div>
</div>
```

- **Reuse `.notice` for border, background and the dark and forced-colour rules, but not its layout:** `.suggCard` is
  `display:block` (not flex wrap), and `.suggCard .suggBtn` must re-assert the button look, because `.notice button`
  (transparent, green text) would otherwise beat `.btnPrimary` and `.btnSecondary`. Add `.suggCard[hidden]`.
- **Not `role="alert"`, not `aria-live`, not a `section`** (no landmark per card). `tabindex="-1"` only so script can
  focus it; it is not a Tab stop. Ids are built from the suggestion id and escaped.
- 1 to 3 option buttons, in the order the planner gives. The first is `.btnPrimary`, the others `.btnSecondary`;
  **Not now** is last, `.link`, trailing. Never more than 3 options plus Not now.
- `.suggBtn`: full width at 480px and below (stacked, 8px gap), otherwise `flex: 1 1 200px`; at least 44px high; label on
  top, hint underneath in secondary text, both wrap (`overflow-wrap: anywhere`). The hint is inside the button so it is part
  of the accessible name; the `.sr` ". " keeps the two apart when read.
- **Eyebrow** `.suggEyebrow` is small, secondary-colour text. Duplicates replace it with "Same place?" (13.6).
- While applying, set `disabled` on every button of the card; the next render replaces the card.
- If apply fails, add `<p class="fieldErr suggErr" role="alert">…</p>` (reuse `.fieldErr`) before `.suggActions`.
- No icon on the card: it is advice, not a warning, so no `ico-warn` and no amber (`.warn` is not added).

### 13.2 Where each card goes

```html
<!-- City level, in setup: after the city's li.cityDay content, inside the li -->
<li class="cityDay"> … <div class="notice suggCard">…</div> </li>

<!-- City and day level, in the day view: after .dayMeta (and .dayTag / .dayNote), before .dayLinks and the ol -->
<h3 class="dayHeading" tabindex="-1">…</h3>
<p class="dayMeta">Day 1 of 6 · 5 stops · 1 suggestion</p>
<div class="notice suggCard" data-kind="over">…</div>          <!-- city card first -->
<div class="notice suggCard" data-kind="full">…</div>          <!-- then day card -->

<!-- Stop level: inside .stopBody after .stopWarn, before .stopActions -->
<div class="notice suggCard" data-kind="closedAll">…</div>

<!-- Leg level: the far walking row is the card (13.4) -->
```

- **A card replaces its plain note.** The renderer leaves out `planOver`'s note, `dayBusy`, `dayFull`, `hoursClosedAll`
  and `fixedClosed` (and its **Change day** button) while a card for that problem is visible, and puts them back when the
  card is hidden with **Not now** or is over the cap (see 13.3). A problem is never shown twice.
- Cap: at most 3 `.suggCard` per rendered view. In **All days** and **Unplanned** render none.

### 13.3 Summary, "Show more" and hidden

```html
<div id="suggSummary" class="suggSummary" hidden>        <!-- first child of #dayView after #dayStatus; moved into the By city list for duplicates -->
  <div class="suggSummaryRow">
    <p id="suggCount" class="suggCount">3 suggestions</p>
    <button type="button" id="suggReview" class="btnSecondary" aria-label="Review suggestions">Review</button>
  </div>
  <p class="suggIntro muted">Nothing changes until you choose.</p>
  <button type="button" id="suggShowHidden" class="link" hidden>Show 1 hidden suggestion</button>
</div>

<!-- Under .dayMeta of a day that has more than 3 -->
<p class="suggMoreRow" hidden>
  <button type="button" id="suggMore" class="link" aria-expanded="false">Show 2 more suggestions</button>
</p>
```

- One `#suggSummary`; the builder moves it between views. `#suggCount` is **not** a live region. Announcements go through
  `#dayStatus` / `#pageStatus` (13.8). When only hidden suggestions remain, `#suggCount` reads "No suggestions." and
  `#suggReview` is `hidden`.
- `#suggMore` toggles `aria-expanded` and its text ("Show fewer"). Add `[hidden]` rules for `.suggSummary`, `.suggMoreRow`.
- In **All days**, each day's `.dayMeta` ends with "· 1 suggestion" as plain text.

### 13.4 Far apart (leg) and transit leg

```html
<!-- Far leg with a suggestion: the row is the card; its text is the message -->
<li class="hop walk far suggLeg" id="sg-ID" role="group" aria-labelledby="sg-ID-m" data-kind="far">
  <span class="ico ico-warn" aria-hidden="true"></span><span id="sg-ID-m">Far apart: about 32 min walk.</span>
  <div class="suggActions"> …buttons as 13.1, then Not now… </div>
</li>

<!-- Same leg after "Use transit for this leg" -->
<li class="hop walk transit">
  <span>Transit · about 40 min</span>
  <a class="rowBtn" href="URL" target="_blank" rel="noopener noreferrer" aria-label="Directions from Pantheon to Trastevere">Directions <span aria-hidden="true">↗</span><span class="sr">(opens in a new tab)</span></a>
  <button type="button" class="rowBtn" data-act="walk" data-leg="ID" aria-label="Walk from Pantheon to Trastevere">Walk instead</button>
</li>
```

`.suggLeg` is a `.hop` that wraps: text first line, `.suggActions` below. If the card is hidden or capped, the row goes
back to the ordinary `.hop.walk.far` with the longer `walkFar` text. The transit row has no icon (no `ico-` for it in v1).

### 13.5 Undo line

No new markup. Reuse `#tripToast` (`<p>` with the result text, **Undo** button `tripUndo`, 8 s, paused on hover and
focus) and write the same text into `#pageStatus` followed by the left-count. Add one button to `.dayTools`:

```html
<div class="dayTools">
  <button type="button" id="checkHoursBtn" class="btnSecondary">Check opening hours</button>
  <button type="button" id="undoLastBtn" class="btnSecondary" hidden>Undo last change</button>   <!-- shown after any change until the next one -->
</div>
```

Focus after a tap: the day's `h3.dayHeading` (`tabindex="-1"`) or the city group heading in By city. After Undo: the first
`.suggBtn` of the restored card, else the heading.

### 13.6 Duplicates ("Same place?")

```html
<div class="notice suggCard suggDup" role="group" aria-labelledby="sg-ID-l sg-ID-m" tabindex="-1" data-kind="dup">
  <p class="suggEyebrow" id="sg-ID-l">Same place?</p>
  <p class="suggMsg" id="sg-ID-m">Vicus Caprarius - The Water City and Vicolo del Puttarello, 25 look like the same place.</p>
  <ul class="suggCompare">
    <li><strong>Vicus Caprarius - The Water City</strong><span>Via del Puttarello, Roma</span></li>
    <li><strong>Vicolo del Puttarello, 25</strong><span>Vicolo del Puttarello, 25, Roma</span></li>
  </ul>
  <div class="suggActions"> Merge into … (primary, hint "The other one is removed. Notes and times are copied.") · Keep both (hint "We won't ask again.") · Not now </div>
</div>
```

If both stops are fixed, render only **Keep both** and **Not now**, plus `<p class="suggDetail">Both have a fixed time, so we won't merge them.</p>` before the buttons.
Placement: inside `.stopBody` of the first of the pair in list order, in By city and By day.

### 13.7 Day trip, night away, must-see

```html
<!-- Day trip: under .dayHeading, before .dayMeta -->
<p class="dayTag dayTrip">Day trip from Venezia</p>
<p class="dayNote">About 2 h each way. Leave by 8:30.</p>             <!-- soft, no .warn -->

<!-- Night away -->
<p class="dayTag dayNight"><span class="ico ico-house" aria-hidden="true"></span>Night in Sedico</p>
<p class="dayNote">Hotel changes tonight.</p>
<!-- the day before: <p class="dayNote">Half day. You sleep in Sedico tonight.</p>  after: "Half day. You travel this morning." -->

<!-- Day select option text -->
<option value="2027-03-10">Tue, Mar 10 · Belluno area · Day trip</option>

<!-- Must-see: badge in the name line (both views), button in .stopActions (By day only) -->
<div class="stopName">Colosseum
  <span class="mustBadge" aria-hidden="true"><span class="ico ico-star-fill"></span>Must-see</span>   <!-- By city: no aria-hidden, the text is read -->
</div>
<div class="stopActions">
  <button type="button" class="rowBtn mustBtn" data-act="must" data-id="ID" aria-pressed="true" aria-label="Must-see: Colosseum">
    <span class="ico ico-star-fill" aria-hidden="true"></span>Must-see</button>   <!-- off: aria-pressed="false", ico-star -->
  <!-- Move, Set time as before -->
</div>
```

- `.dayTag`: a small pill, text always present; `.dayTrip` and `.dayNight` differ only by the icon on the night one.
- The `.mustBtn` pressed state needs more than colour: filled star, 2px border. The accessible name starts with the
  visible text "Must-see" (label in name). The visible text does not change between states.
- The day's select option, the heading and the tag give the day's type three times in text; none depends on colour.

### 13.8 Status lines (all polite, written into the existing regions)

| Moment | Region | Text (keys in `strings-phase1.md`) |
|---|---|---|
| After **Plan my days** | `#pageStatus` | `planDone` + `suggCount` |
| After a card button | `#pageStatus` and `#tripToast` | result sentence, then `suggLeft` or `suggAllDone` (status only) |
| After **Not now** | `#pageStatus` | `suggDismissed` + `suggLeft` |
| After Undo | `#pageStatus` | `suggUndone` |
| After a move she made that creates one | `#pageStatus` | `moved…` + `suggNew` |
| After an add or an import that finds a duplicate | `#msg` / `#importMsg` | add `suggDupFound` |

## 14. What I checked

Preview pages (scratchpad, not in the repo) at 320, 390 and 1200px, light and dark: no sideways scroll; every button, select,
date/time/hotel input and link-button at least 44px high (the scan flags only Phase 0 items: "Clear all" and the trip name
input); text contrast at least 4.5:1 by script (the stop number circle is darkened by the app's inset shadow, which the script
can't see); reduced motion removes the day fade and hover transitions; `prefers-contrast: more`,
`prefers-reduced-transparency`, no-`backdrop-filter` and forced colours give solid or system colours.

## 15. Start and end city (Wren, 2026-12-07)

Flow: `ux.md` Part D. Words: `strings-phase1.md` section 15. Reuse the sheet, `.sheet select`, `.muted`, `.notice`, `.btnSecondary`,
`button.link`. Nothing here needs glass, a new icon or a new color.

### 15.1 Edit trip sheet (`#tripDialog`): add after `#tripDates`, before `.sheetActions`

Shown when editing an existing trip, hidden when creating one (as `#tripDates` is). It does not depend on dates.

```html
<div id="tripCities" class="tripCities" hidden>
  <label for="tripStartCity">Starting city</label>
  <select id="tripStartCity" aria-describedby="tripCitiesLive tripCitiesHint">
    <option value="">Any</option>
    <option value="Firenze">Firenze</option>
    <option value="Milano" selected>Milano</option>
    <option value="Roma">Roma</option>
    <option value="Verona">Verona</option>
  </select>
  <label for="tripEndCity">Ending city</label>
  <select id="tripEndCity" aria-describedby="tripCitiesLive tripCitiesHint">
    <option value="">Any</option>
    <!-- same options, Roma selected -->
  </select>
  <p id="tripCitiesLive" class="muted" aria-live="polite">Your trip starts in Milano and ends in Roma.</p>
  <p id="tripCitiesHint" class="muted">Any means the app picks the order. Only cities with a place are listed. Not there? Add a place in that city first, then come back.</p>
</div>
```

- Options: **Any** first, then the trip's cities in alphabetical order by display name (the same names as the group headers; sorted
  with `localeCompare` in the app language). Alphabetical on purpose: the By city order changes when a start city is set, and a
  select whose options jump around while she picks is confusing. `value` is the city key stored in `startCity` / `endCity`;
  the visible text and the value both go through `esc()`.
- Both selects use the same options. Same city in both is allowed (round trip).
- Update `#tripCitiesLive` on every `change` (five texts: none, start only, end only, both, round trip). It is the only live region
  here; leave it empty when both are Any and the sheet has just opened.
- No stops: add `disabled` to both selects, replace the hint text with the "add places first" text, leave the live line empty.
- A saved city with no stops now: add one extra option, `selected`, with the text "Milano (no places now)" and the same `value`;
  the hint becomes the "{city} has no places now" text. Picking another value removes it.
- Sheet fields are stacked full width at every size (not the two-column `.dateRow`): city names are longer than dates.
  Spacing between the two pairs: the `.sheet select` margin already gives it. Add `#tripCities .muted { margin: 0 0 4px; font-size: .88rem; }`
  and `#tripCities[hidden] { display: none; }` next to the `#tripDates` rules.
- On **Save**: write both values, then set `#pageStatus` to the live line's text. No days change.

### 15.2 "Plan your days" setup: the line and the tags

Add between `#daySetupRange` and `#daySetupQ`. Leave the whole paragraph out with fewer than two cities.

```html
<p id="daySetupEnds" class="daySetupEnds muted">
  <span id="daySetupEndsText">Starts in Milano. Ends in Roma.</span>
  <button type="button" id="daySetupEndsBtn" class="link" aria-label="Change starting and ending city">Change</button>
</p>
<!-- Round trip only: -->
<p id="daySetupRound" class="muted">Milano's days come first. The last city is the one closest to it.</p>
<!-- Neither set: text "The app picks the order." and the button text "Set start and end" (aria-label stays the same) -->
```

The first and last `li.cityDay` get a tag inside `.cityName`, after the name:

```html
<span class="cityName"><span class="dot" style="background:#009246"></span>Milano <span class="cityTag">Start</span></span>
```

- `.cityTag`: small text (0.8rem), 1px border in `--line`, 6px radius, 2px 6px padding, no color meaning; wraps under the name at 320px.
  A round trip uses one tag, "Start and end", on the first row only.
- **Change** opens `#tripDialog` and focuses `#tripStartCity`; closing returns focus to this button (re-focus it if the setup was
  re-rendered). The button is at least 44px high like other `button.link`s. In a read-only (newer version) trip, omit the button.
- When a fixed-time stop conflicts (ux D6), add above `#planDaysBtn`: `<p class="notice warn" role="status"><span class="ico ico-warn"
  aria-hidden="true"></span>Colosseum is fixed on Sat, Mar 14 in Roma, which no longer fits the order. Change the starting or ending city, or move the fixed time.</p>`
  One paragraph per conflicting stop, at most 3, then "and 2 more" is not needed in v1.

### 15.3 The "days don't follow the cities" notice (By day, with days planned)

First child of `#dayArea`, before the day picker. Calm `.notice`, not `.warn`, no icon beyond the standard.

```html
<div id="dayStaleNote" class="notice" role="status">
  <p>Your days don't follow your starting and ending cities yet. Plan the days again to fix that. Fixed times stay on their days.</p>
  <div class="noticeActions">
    <button type="button" id="dayStalePlan" class="btnSecondary">Plan days again</button>
    <button type="button" id="dayStaleLater" class="link">Not now</button>
  </div>
</div>
```

- Show it when startCity is set and the first planned day's city is not it, or endCity is set and the last planned day's city is
  not it. No extra saved field. `role="status"` on a block that is present on load is not announced until it changes; that is
  right here, because she meets it by reading the page, and the Save already announced the new start and end.
- **Plan days again** runs the existing action (opens the setup with the new order and her last days-per-city numbers).
  **Not now** hides the block for this page visit only (in memory).
- Reuse `.noticeActions` if the suggestion card has one; otherwise reuse `.suggActions` (13.1). Same button heights (44px).

### 15.4 What I checked

Not built yet, so not previewed. To check after the build: 320px and 200% zoom (stacked selects, tags wrap, no sideways scroll),
dark mode, the sheet with a 20-city trip, a `select` with a very long city name, VoiceOver reading order in the sheet and the notice.
