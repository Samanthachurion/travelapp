# My trips (Phase 0): markup contract

By Sable. Date: 2026-12-05. Styles are in `style.css`, section "My trips". Flow and wording: `ux.md` Part A.
Text shown below is placeholder; real text comes from `i18n.js` (`t(key)`), and every value put into the page with
`innerHTML` goes through `esc()`. No new fonts, images or libraries.

## Rules for the builder

- Two views, `#tripsView` and `#plannerView`. Show one, set `hidden` on the other. Every class below that sets
  `display` has a `[hidden]` rule, so `el.hidden = true` always works.
- Icons come from CSS masks (`.tripEdit`, `.tripBack`). Don't put an emoji or glyph in those buttons or links.
- Colors: only the cover blocks take a color from the app (see Cover). Everything else is a token.
- Glass is used only on `.toast`. Cards, sheets and notices are solid.
- One `h1` per view. The site header brand becomes `<a class="brand" href="index.html">` (not an `h1`); `a.brand` is styled (no blue underline) in the same CSS section.

## 1. Trips list view

```html
<div id="pageNotice" class="pageNotice" hidden></div>      <!-- migration / save-failed / unreadable: section 8 -->
<main id="tripsView" class="tripsPage" hidden>
  <div class="tripsHead">
    <h1 id="tripsTitle" tabindex="-1">My trips</h1>
    <button type="button" id="newTripBtn" class="btnPrimary">New trip</button>   <!-- hidden in the empty state -->
  </div>
  <ul id="tripList" class="tripList"> <!-- cards, section 2 --> </ul>
  <section id="tripsEmpty" class="tripState" hidden> <!-- section 3 --> </section>
</main>
```

- Phones: one column. From 820px: `repeat(auto-fill, minmax(260px, 1fr))`, 16px gap, content max 960px, centered.
- Keep the migration notice (section 8) above `.tripsPage`, inside `#pageNotice`, so it can also show on the planner.
- With no trips: set `#tripList` to `hidden`, `#newTripBtn` to `hidden`, show `#tripsEmpty`.

## 2. Trip card (one `<li>` per trip)

```html
<li class="tripCard">
  <span class="tripCover" aria-hidden="true">
    <span style="--c:#009246"></span><span style="--c:#ce2b37"></span><span style="--c:#1f6feb"></span>
  </span>
  <div class="tripBody">
    <div class="tripCardHead">
      <h2><a class="tripLink" href="?trip=ID">Mexico City, March</a></h2>
      <button type="button" class="tripEdit" data-trip="ID" aria-label="Edit Mexico City, March"></button>
    </div>
    <p class="tripDates" hidden>Mar 10-16, 2027</p>        <!-- Phase 1 only; leave it out in Phase 0 -->
    <p class="tripCounts">12 stops · 3 cities</p>          <!-- or "No stops yet" -->
    <p class="tripCities">Ciudad de México, Coyoacán +1 more</p>   <!-- omit for an empty trip -->
  </div>
</li>
```

- The name link is the only link; its `::after` stretches over the card, so the whole card opens the trip.
  The edit button sits above that overlay (`z-index: 1`). Tab order: link, then edit button.
- `.tripEdit` is empty (the "..." icon is a CSS mask) and always has an `aria-label` with the trip name.
- Names, counts and cities wrap (`overflow-wrap: anywhere`); don't truncate in JS.

### Cover (the strip of city colors)

- Element: `span.tripCover` (first child of the `li`, `aria-hidden="true"`), one child `<span>` per city, up to 8, in travel
  order.
- Color: the builder sets the custom property `--c` inline on each child span: `style="--c:#009246"`. Use the same
  city color the map marker uses (hex, e.g. from the same palette function that colors `.dot` and `.num`). CSS
  turns it into the background; blocks share the width equally.
- No cities (an empty trip): output `<span class="tripCover" aria-hidden="true"></span>` with no children. It shows a
  neutral strip.
- The strip is decoration only: the cities line says the same in text.

## 3. Empty state ("No trips yet")

```html
<section id="tripsEmpty" class="tripState" hidden>
  <h2>No trips yet</h2>
  <p>Make a trip for each plan: your own getaway, a client visit, a team retreat.</p>
  <button type="button" id="createFirstBtn" class="btnPrimary">Create your first trip</button>
</section>
```

`h2` here, since `#tripsTitle` is the view's `h1`. Button opens the create sheet (section 6).

## 4. Planner view and trip bar

```html
<div id="plannerView" class="plannerView" hidden>
  <div class="tripBar">
    <a class="tripBack" href="index.html" aria-label="Back to My trips">My trips</a>
    <div class="tripBarRow">
      <h1 id="tripName" tabindex="-1">Mexico City, March</h1>
      <button type="button" id="editTripBtn" class="tripEditBtn">Edit trip</button>
    </div>
    <p id="summary" class="muted">12 stops in 3 cities</p>
  </div>
  <main class="layout"> ... today's panel and map, unchanged ... </main>
</div>
```

- Wrap today's `<main class="layout">` in `#plannerView`. The wrapper keeps the panel and map filling the screen
  height on desktop (the bar's height doesn't matter); under 820px it is plain flow.
- `.tripBack` is a real link (no query). `.tripEditBtn` has visible text, not an icon.
- The long hint (`.sub`) moves into the planner's empty text, not the trip bar.

## 5. "We can't find that trip"

```html
<main id="tripNotFound" class="tripState" hidden>
  <h1 tabindex="-1">We can't find that trip</h1>
  <p>It may have been deleted, or the link came from another device. Trips are saved on the device where you made them.</p>
  <a class="btnPrimary" href="index.html">Go to My trips</a>
</main>
```

## 6. Create / rename sheet and delete alert

Both are `<dialog>` elements using `.sheet` (the sign-in look), opened with `showModal()`.

```html
<dialog id="tripDialog" class="sheet" aria-labelledby="tripDialogTitle">
  <div class="sheetHead">
    <h2 id="tripDialogTitle">New trip</h2>                   <!-- "Edit trip" when renaming -->
  </div>
  <form id="tripForm" class="tripForm" novalidate>
    <label for="tripNameInput">Trip name</label>
    <input id="tripNameInput" type="text" maxlength="60" autocomplete="off" enterkeyhint="done"
           placeholder="e.g. Mexico City, March" aria-describedby="tripNameErr" />
    <p id="tripNameErr" class="fieldErr" role="alert" hidden>Give your trip a name.</p>
    <div class="sheetActions">
      <button type="button" id="tripCancel" class="secondary">Cancel</button>   <!-- leading -->
      <button type="submit" id="tripSubmit">Create trip</button>                <!-- trailing: "Save" when renaming -->
    </div>
    <div id="tripDeleteRow" class="sheetDanger" hidden>      <!-- only when renaming -->
      <button type="button" id="tripDeleteBtn" class="danger">Delete trip</button>
    </div>
  </form>
</dialog>

<dialog id="tripAlert" class="sheet alert" role="alertdialog" aria-labelledby="tripAlertTitle" aria-describedby="tripAlertBody">
  <h2 id="tripAlertTitle">Delete "Mexico City, March"?</h2>
  <p id="tripAlertBody">Its 12 stops will be removed from this device. This can't be undone.</p>
  <div class="sheetActions">
    <button type="button" id="tripAlertCancel" class="secondary" autofocus>Cancel</button>   <!-- leading, default focus -->
    <button type="button" id="tripAlertDelete" class="btnDanger">Delete</button>             <!-- trailing -->
  </div>
</dialog>
```

- Cancel is `class="secondary"` (`.sheetActions .secondary`); the primary action uses the default green button.
- Show the error by removing `hidden` from `#tripNameErr` and keep focus in the input.
- Use `<label for>` with the input outside the label, as above, so the error line sits between input and buttons.
- Both dialogs get the existing `.sheet` open animation (turned off for reduced motion) and dim backdrop.

## 7. Undo toast

```html
<div id="tripToast" class="toast" hidden>
  <p id="tripToastText">Deleted "Client visit".</p>
  <button type="button" id="tripToastUndo">Undo</button>
</div>
```

- Fixed, bottom center, above the iPhone home bar. Glass over the page; solid card color when the user asks for
  more contrast or less transparency, or when `backdrop-filter` isn't supported.
- Also write the same text into the page's existing `role="status"` region so VoiceOver reads it. Don't put
  `role="status"` on the toast itself (it is removed from the page when hidden).
- Pause the 15 second timer on hover and focus (JS); hide it with the `hidden` attribute.

## 8. Notices (migration, save failed, unreadable)

```html
<div id="pageNotice" class="pageNotice">                 <!-- remove its hidden attribute when it has a notice -->
  <div class="notice" role="status">                       <!-- add class "warn" for save failed / unreadable -->
    <p>We saved your 59 stops as "Trip to Roma and 6 more". Rename it any time.</p>
    <button type="button" id="noticeDismiss">Got it</button>
  </div>
</div>
```

For "Try again", use the same button. The `.warn` variant has an amber border; the text is the same color as the rest, so
nothing relies on color. Save-failed uses `role="alert"` instead of `role="status"`.

## 9. What I checked

Light and dark, 320px to 1200px, no sideways scroll, targets at least 44px (edit button, back link, New trip,
sheet buttons, toast Undo), focus ring on the name link (drawn on the card edge), the edit button and every sheet
control; reduced motion removes the toast, sheet and card transitions; `prefers-contrast: more`,
`prefers-reduced-transparency` and forced colors give solid surfaces and system colors.
