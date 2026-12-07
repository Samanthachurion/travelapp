# Budget: UX design

By Wren. Date: 2026-12-07. Sources: `docs/personalization.md`, `docs/decisions.md`, `docs/design/trips-and-days/ux.md`
(Parts A to E), `index.html` and `app.js` (the view switch, the setup, the Edit trip sheet, the stay lookup),
`docs/design/budget/defaults.md` and `italy-estimate.md` (Chiara), `knowledge/ux-designer-apple-hig/`.
Every string, English and Spanish, is in `strings.md` (keys start with `bud`).

Who and when: the owner is planning Italy with a friend. She wants one answer, "how much will all this cost?", and
she will come back to it for weeks as she finds real prices. At the airport or on a train she opens it, sees the
total, fixes one number, and closes it. Three promises: **every number says whether it is a guess or hers**,
**her own prices are never overwritten**, **the budget works with no signal**.

Chiara writes a separate one-off estimate (`italy-estimate.md`). This document is the part she keeps updating in the app.

---

## 1. Where Budget lives

**Decision: a third view in the existing switch, `By city | By day | Budget`, inside the "2. Your trip" card.
Editing a price opens the app's usual sheet (`<dialog class="sheet">`).**

Why:

- **It is a view she returns to, not a quick task.** A sheet is for one decision (set a fixed time, rename). A budget is a
  page she scrolls, compares and updates. A sheet that shows 30 lines is a page pretending to be a dialog.
- **The switch already means "another way to look at my trip".** She knows it, VoiceOver reads it as a radio group, and
  it costs no new navigation. One tap from the list.
- **Unlike By day, Budget needs no dates.** It works the moment there are places, so the segment is never disabled. (A
  disabled segment is a dead end; with no places it opens an empty state that says what to do.)
- **The map stays as it is.** Budget changes nothing on the map, so nothing is on the map and missing from the list.
- **One line is edited at a time, in a sheet.** Inline fields on every row would put 30 text fields on a phone, each with
  a keyboard, a currency and a unit. A row with one **Edit** button keeps the page calm and the touch target big.

Rejected:

- *A sheet for the whole budget:* too much content, and Back and Esc would throw away her place in a long list.
- *A separate page or route (`?trip=...&budget`):* more navigation to build and keep in step with the two views; not worth it in v1.
- *Budget numbers inside each city group in By city:* it would clutter the list that is the heart of the app, and flights
  and "other" have no city.

**The switch at narrow widths.** Three segments no longer fit in one row at 320 px or 200% text. The segmented control
stays one row while all three labels fit and wraps to a second row (two plus one) when they don't, never clipping or
scrolling sideways. Labels stay short: **By city**, **By day**, **Budget**. (Nico and Sable: see Handoffs.)

---

## 2. The flows, step by step

### A. First time in Budget (her Italy trip, places already added)

1. In **2. Your trip** she taps **Budget**. The list is replaced by a card, **Plan your budget**, with four prefilled fields:
   **How many travelers?** (2), **How many hotel rooms?** (1), **Travel style** (three radio rows, **Mid-range** selected),
   **Your home currency** (US dollar, USD). Text under the title: "A few questions so the app can estimate your costs. You can change them any time."
2. She taps **Show my budget**. Nothing else is needed: the defaults are already a sensible answer.
3. The budget appears at once, in the local currency (euro). Focus goes to the **Budget** heading and the status says
   "Budget ready. About 4,800 euros for 2 travelers."
4. If a rate is needed, the rate line reads "Getting today's rate…". When it arrives, the dollar amounts appear next to
   the euro ones and the line becomes "1 EUR = 1.08 USD. ECB rate of Dec 5. Change". Nothing waits for it.
5. She scrolls: total, category summary, then each city. Every line says **Estimate**.
6. She taps **Edit** on "Hotel in Roma", opens **Check hotel prices** (new tab), comes back, types 135, **Save**. The
   row now says **Your price**, the totals move, the status reads "Your price for Hotel in Roma is saved. Trip total: about 4,790 euros."

If she leaves Budget before **Show my budget**, nothing is saved and the questions come back next time. Once saved, they
are never asked again; **Change** reopens them.

### B. Coming back (the usual case)

1. Opens the trip, taps **Budget**. The last numbers are there from the device, instantly, offline or not.
2. If the home currency differs from the local one and the page hasn't fetched yet this visit, one request for the rate
   starts. The numbers don't wait for it and don't jump (section 6).
3. She finds the line she wants, **Edit**, **Save**. Focus returns to that line's **Edit** button.

### C. Change travelers, rooms or style

1. **Change** in the line "2 travelers · 1 room · Mid-range" opens the sheet **Travelers and style** with the same four fields.
2. Rooms follows travelers while she hasn't touched it (2 travelers 1 room; 3 travelers 2 rooms: `ceil(n / 2)`), live in the sheet.
   Once she types in Rooms, it stays hers. Rooms can't be more than travelers.
3. **Save**. Estimates update at once. **Her own prices don't change**, but per-person lines (tickets, trains, food) are
   multiplied by the new number of travelers. The status says so: "Budget updated for 3 travelers."

### D. Change the exchange rate

1. **Change** on the rate line opens the sheet **Exchange rate**: "1 EUR equals [ 1.08 ] USD", help text, **Save**,
   **Cancel**, and **Use the ECB rate**.
2. After **Save** the line reads "1 EUR = 1.10 USD. Your rate." and the app never replaces it until she taps **Use the ECB rate**.

### E. Add a cost that isn't a line (flights, insurance)

1. At the end of **Other costs**, **Add a cost** opens the sheet with **What is it for?** and the price (whole group).
2. **Save**. It joins the list as **Your price**. **Remove this cost** in the same sheet, with an Undo toast (no alert: it is common and undoable).

---

## 3. The page

```
2. Your trip                                   [ Clear all ]
[ By city ] [ By day ] [ Budget ]                       (segmented control)

Budget                                                  (h3, tabindex -1)
2 travelers · 1 room · Mid-range                [ Change ]
No dates yet, so nights and days are a guess from      (only without dates)
your places. Add dates for a closer number.   [ Add dates ]

+----------------------------------------------+
| Estimated total, 2 travelers                 |
| €4,800         about $5,200                  |
| Likely range: €3,900 to €5,800               |
| Per person  €2,400 · about $2,600            |
| About €480 a day                             |   (only with dates)
| Your prices: 4 of 31 lines                   |
+----------------------------------------------+
1 EUR = 1.08 USD. ECB rate of Dec 5.   [ Change ]

By category                                              (h4)
Hotels                    about €1,500   $1,620
Trains and transport      about €600     $650
Tickets                   about €340     $370
Food                      about €1,900   $2,050
Other                     €0             $0
Flights and insurance aren't included. Add them under Other costs.

Roma · about €2,300                                      (h4 per city, in travel order)
  Hotel in Roma                                     [ Edit ]
  At Hotel Raphael · 4 nights, 1 room
  about €135 a night per room · Your price
  about €540 · about $583
  ...
  Food in Roma  /  Getting around in Roma
  Colosseum, Forum and Palatine  (ticket, 2 tickets)
  > 9 places with free or unknown entry              (details, closed)
Firenze · about €1,400
  ...
Between cities                                           (h4)
  Roma to Firenze   about 260 km, 2 travelers       [ Edit ]
Other costs                                              (h4)
  No other costs yet.                           [ Add a cost ]
Estimates are averages for the country and your travel style. ...
```

- Same width as the other views (the left panel on desktop, full width on phones). No tables: every row is a list item
  that stacks. Nothing scrolls sideways at 320 px.
- **Order:** total card, rate line, by category (five rows, always the same order), one group per city in the trip's
  city order (`Planner.cityOrder`), **Between cities**, **Other costs**, footnote. The category rows are a summary; the
  editable lines live under the cities. So each cost appears once as a line and once in a subtotal, never twice as a field.
- **Why not "per day" in v1:** the by-category and by-city views answer "where does the money go". A day table needs the
  plan, doubles the content, and wouldn't help the first question. v1 gives one line, "About €480 a day" (total divided by
  trip days, only when the trip has dates). A per-day breakdown is v2.

### The total card

- **Whole group** first, big, in the local currency; the home currency beside it. **Per person** under it (group total
  divided by travelers; it doesn't split rooms). One traveler: the per-person line is left out.
- **Label:** **Estimated total** while any line is an estimate (almost always). It says **Your total** only when every
  line is her price.
- **Rounding (Chiara's rule, `defaults.md` section 7):** when a total or subtotal contains an estimate it says "about"
  and rounds to the nearest 10 (nearest 1,000 in currencies where one US dollar buys 50 units or more, such as yen).
  A total made only of her own prices is exact and has no "about".
- **Likely range:** one line, shown when there is an estimate: her own prices stay fixed and the estimated part moves by
  plus or minus 20 percent ("Likely range: €3,900 to €5,800"). It shows that the number is a guess without a warning box.
- **Your prices: 4 of 31 lines:** a quiet progress count, not a goal. It tells her how much of the page is still a guess.
  A line counts when its amount isn't zero as an estimate, or when it is her price.
- **Both currencies everywhere:** local first (it is what she hands over), home second. See "Money on screen" below.

### The anatomy of a line

```
Hotel in Roma                                  [ Edit ]       line 1: name, button
At Hotel Raphael                                              line 2: what it is (hotel name, stop address city, from to)
4 nights, 1 room                                              line 3: the quantity
about €135 a night per room    Estimate                       line 4: unit price and its tag
about €540 · about $583                                       line 5: line total, both currencies
```

- **The tag is text**, **Estimate** or **Your price**, next to the unit price, plus a small icon (Sable: a dotted outline for
  an estimate, a check for her price). Never color alone. Her prices are also bolder.
- The amount of an estimate starts with "about". Hers never does.
- **Edit** is a text button, at least 44 px high, its name includes the line ("Edit Hotel in Roma").
- A line with **No estimate** (a country or sight type the table doesn't know, a leg over about 700 km) shows **Add price**
  in place of **Edit** and no amount: "No estimate yet. Add your price." It counts as nothing in the totals, and the card says
  "The total leaves out 2 lines with no price." (never a silent zero).
- Long names wrap; nothing is cut off.

### What each line is, and how its total is worked out

| Line (key) | Where it shows | One price is | Total = | Notes |
|---|---|---|---|---|
| Hotel in {city} (`stay:<city>`) | city group | per night, for one room | nights x rooms x price | The hotel name is the stay she chose in the day view. Estimate adds the city tax (see below). |
| Food in {city} (`food:<city>`) | city group | per person per day | days x travelers x price | |
| Getting around in {city} (`local:<city>`) | city group | per person per day | days x travelers x price | Metro, buses, taxis inside the city. |
| a ticket (`stop:<id>`) | city group | per person | travelers x price | Only stops with a paid estimate, or her price, are listed; the rest are folded (below). |
| {from} to {to} (`leg:<from>><to>`) | Between cities | per person | travelers x price | Train or bus by the per-km rule; 0 over about 700 km, shown as "Probably a flight. Not included." |
| a cost she adds (`other:<n>`) | Other costs | the whole group | price | Has a label. |

- **Nights and days come from the plan, in this order:** (1) the planned days of that city, when she has planned her days
  (nights = days in the city, minus one for the last day of the trip); (2) otherwise the trip's dates, split by the
  same suggested days per city the setup uses (`Planner.suggestDays`); (3) with no dates, that same suggestion, shown as
  "about 3 nights" and with the no dates note at the top. Vittorio owns the exact rule; the principle is: **use the same
  count the day view already uses for "Start: Hotel"**, so the budget never disagrees with the plan.
- **City tax:** for the estimate only, `tax per person per night x travelers / rooms` is added to the room price and
  the sheet says "Includes about $5 a person a night in city tax." (`defaults.md` section 6). Where the table has no tax
  the sheet says "A local tax may apply. You pay it at the hotel." Her own price replaces the whole room price, taxes included
  if she knows them.
- **One traveler:** the hotel estimate is 75 percent of the double room price (`defaults.md` section 1).
- **Free places are folded.** Stops whose estimate is 0 (parks, churches, squares) don't get a row each. A closed
  disclosure at the end of the city's tickets says "9 places with free or unknown entry"; opened, it lists them with **Add
  price** so a church that charges can still get a price. A city with no paid tickets shows only that disclosure.
- **Nothing is listed for a city until it has a place.** Budget follows the places, as the setup does. A start or end
  city kept with no places now (Part D) is not a row here.

### Money on screen

- Amounts use `Intl.NumberFormat` with the app language, whole units, never trailing `.00`. Her own prices keep the
  cents she typed (12.50).
- Local and home are joined by " · ". If both currencies would show the same symbol (USD and MXN as "$"), both are
  shown with their codes ("USD 5,200 · MXN 90,000").
- **Screen readers hear words, not symbols:** each amount is drawn twice, the visible text with `aria-hidden="true"` and a
  visually hidden twin from `Intl` with `currencyDisplay: "name"` ("1,500 euros", "1,620 US dollars"). The sentence reads,
  for example, "Hotel in Roma. 4 nights, 1 room. About 135 euros a night per room. Your price. About 540 euros, about 583 US dollars."
- When there is no rate, only the currency that can be shown is shown. Never a made up conversion.

---

## 4. The first-run questions and the details sheet

One form, used twice: inline on the first visit, and in a `<dialog class="sheet">` (title **Travelers and style**) from **Change**.

| Field | Control | Default | Rules |
|---|---|---|---|
| How many travelers? | Stepper (minus, number, plus) like the days stepper, labels "Fewer travelers" / "More travelers" | 2 | 1 to 20 |
| How many hotel rooms? | Stepper | travelers / 2, rounded up | 1 to the number of travelers. Hint: "We suggest one room for every two travelers." |
| Travel style | Three radio rows, each with a one line description | Mid-range | Budget, Mid-range, Comfort (Chiara's three tiers) |
| Your home currency | Native select, sorted by currency name, e.g. "US dollar (USD)" | US dollar | Names from `Intl.DisplayNames`; the owner's USD is the default |

- Visible labels above every field (HIG text fields), 16 px text so iOS doesn't zoom, native number input is **not** used
  for the steppers' readout (it is an `<output>`), so no spinner arrows and no comma problems.
- Radio rows are real `<input type="radio">` in a `<fieldset>` with a `<legend>`, 44 px high at least, description text wraps.
- One primary button: **Show my budget** (first run) or **Save** (sheet), plus **Cancel** in the sheet.
- Why only these four: the owner asked to be asked "what I am looking for". Dates, cities, hotels and places are already in
  the trip. Anything else (children, flights, a daily spending limit) is v2.
- Style names match the tiers in `defaults.md` ("Budget / Mid range / Comfort"). The word **Budget** is both the view and
  the cheapest style. In the first-run card the heading says "Plan your budget" and the style is a labelled group, so
  the two never share a line.

---

## 5. Editing a price: the sheet

`<dialog class="sheet">`, `showModal()`, the same pattern as **Fixed time**: focus trap, Esc closes, focus returns to the **Edit** button.

```
Hotel in Roma                                     (title: the line's name)
The estimate is about €120 a night per room. Based on typical prices in Italy (high), mid range.
Includes about $5 a person a night in city tax.

Price per night for one room          Currency
[ 135       ]                         [ Euro (EUR) v ]
Nights
[ 4 ]       Your plan has 3 nights in Roma.
Staying with friends? Enter 0.
Total: €540 · about $583                          (an <output>)

[ Check hotel prices ↗ ]                          (link out, new tab)
[ Save ]  [ Cancel ]            [ Use the estimate ]  (text button; only when it is her price)
```

- **Fields by line type:** price always; **Currency** always (two choices: the local and the home currency, so she can type
  what a site shows in dollars); **Nights** for hotels; **Days** for food and local; **What is it for?** for other costs.
- **Unit in the label, never a placeholder:** "Price per night for one room", "Price per person", "Price per person per day",
  "Price for the whole group". The unit is the thing people get wrong, so it is the label.
- **The estimate is shown in the sheet** with its reason (country level, style) so she can judge it, and she can compare it with
  the price in the link she just opened.
- **Plan and nights:** when her nights differ from the plan, the helper says "Your plan has 3 nights in Roma." (no button; she
  can retype it). Her number is kept when the plan changes later.
- **Typing numbers:** `type="text"` with `inputmode="decimal"`, 16 px. The app accepts both "1.50" and "1,50" (Spanish keyboards
  type the comma), and thousands separators are not accepted while typing. Never `type="number"` (the comma breaks it on iOS in
  Spanish).
- **Validation, inline under the field, `role="alert"`, focus on the field:** "Enter a price, 0 or more." / "Enter a
  whole number from 0 to 60." / "Say what it is for." 0 is a valid price (free, with friends).
- **Save** stores `{ amount, currency }` (plus the nights or days when she changed them). **Use the estimate** deletes her
  item, with no alert: it is undoable by typing again, and the status says "Hotel in Roma is back to the estimate."
- **A tiny preview** (the `<output>`) shows the line total in both currencies as she types, so she sees the effect before
  saving. It follows her entry; it is not announced on every key.
- **After Save:** the sheet closes, the row updates and shows **Your price**, the totals update, the page status says what
  changed ("Your price for Hotel in Roma is saved. Trip total: about 4,790 euros."), and focus returns to that row's **Edit** button
  (the app finds it again by line key after redrawing).

### Links out to check the real price

The link is in the sheet, next to the field, not on every row. That is where she is about to type the real price, and it keeps
a 30 line page free of 30 extra tab stops. Each is a real `<a target="_blank" rel="noopener">` with "(opens in a new tab)" in its
accessible name, like the app's other link-outs. All are plain URLs with no key and no tracking; the app saves nothing from them.

| Line | Link text | Goes to |
|---|---|---|
| Hotel | Check hotel prices | hotel search for the city (`defaults.md` section 8: Google hotels or Booking search), or Google Maps for the chosen hotel's place when she has one |
| Ticket | Check ticket prices | the sight's own website when the Places result has one; otherwise its Google Maps page. Never a reseller |
| Leg | Check trains | the country's official rail site from the table in `defaults.md` section 8; otherwise the Google Maps transit link the long-leg note already builds |
| Food, getting around, other | none | |

Chiara's note says the links are untested ("Marco or Tess should check each"). Until then the app ships only confirmed ones.

---

## 6. The exchange rate

**The line** sits under the total card: "1 EUR = 1.08 USD. ECB rate of Dec 5." and a text button **Change** (44 px). It is left out when the local and home
currencies are the same.

| State | The line says | Buttons |
|---|---|---|
| Rate saved, from the ECB | "1 EUR = 1.08 USD. ECB rate of Dec 5." | Change |
| Fetching | "Getting today's rate…" (the saved rate stays visible in the amounts) | none |
| Just updated | status only: "Rate updated: 1 EUR = 1.08 USD." | Change |
| Her own rate | "1 EUR = 1.10 USD. Your rate." | Change |
| Fetch failed, a rate is saved | "Couldn't update the rate. Using the rate of Dec 3." | Try again, Change |
| Offline, a rate is saved | "You're offline. Using the rate of Dec 3." | Change |
| Fetch failed or offline, no rate ever | "No exchange rate yet, so amounts show in US dollars. Enter a rate to see EUR." | Enter a rate (Try again when online) |
| The ECB has no rate for that currency (for example COP, ARS) | "The ECB doesn't publish a rate for COP. Enter one by hand." | Enter a rate |
| Local and home are the same | no line | |

- **Fetched only when Budget opens and needs it:** the view is open, local and home differ, the rate is not hers, and this
  page load hasn't fetched yet. At most once per page load, plus **Try again**. Never at startup, never in the other views,
  never while offline (`navigator.onLine` is a hint, not proof: a failed request is handled as "couldn't update").
- **Free, no key, no trip data sent:** the request carries only currency codes (Frankfurter, ECB daily rates). It is cached with
  its date in the trip, so a trip that is opened a week later on a train still has a rate.
- **Never blocks.** The budget is drawn first from what is saved. A new rate recalculates the dollar amounts in place; the
  euro amounts don't move (they are the unit prices she or the table set). Amounts that change under her are announced once, in the rate status.
- **The date is the ECB's date** (a weekday), formatted in the app language ("Dec 5" / "5 dic").
- **Her own rate wins** and is kept (`rateManual`). **Use the ECB rate** in the sheet clears it and fetches. Validation: "Enter a rate above 0."
  Comma or point accepted.
- **The table is in US dollars** (`defaults.md`): estimates are stored as USD and shown through the rate. So the app needs a
  rate even for euro estimates. With no rate at all (first visit offline, fetch failed) estimates show in US dollars, as the
  table has them, rather than invented euro figures. Prices she typed in another currency can't be added to that total
  until there is a rate; the sheet says so ("No exchange rate yet. Enter one to count this price in the total.") and the total
  card says "The total leaves out 1 line with no price." Rare, and never silent.

---

## 7. When something changes

| What changes | What happens to the budget | What she is told |
|---|---|---|
| **Travelers** | Estimates and every per-person line rescale. Her unit prices stay. Rooms follow only if she hadn't set it. | "Budget updated for 3 travelers." |
| **Rooms** | Hotel totals change. | same status |
| **Style** | Estimates change. Her prices stay. | "Budget updated. Style: Comfort." |
| **Dates, or days per city (plan changes)** | Nights and days recalculate for lines whose count she hasn't set. A count she typed is kept. | Nothing. The line detail shows the new count. |
| **A place is added** | Its ticket line appears (if paid) and its city may appear. | Nothing extra; the stop's own status stands. |
| **A place is removed** | Its ticket line goes. Her price for it is kept (not shown, not counted), so **Undo** brings it back as it was. | Nothing extra. |
| **A city appears or goes** | Its group and its legs appear or go. Items are kept, never deleted. | Nothing extra. |
| **City order changes** | Legs are redrawn for the new pairs. A leg price she set stays with its pair, so Roma to Firenze keeps hers if the pair returns. | Nothing extra. |
| **Roma and Rome merge, or a city is renamed** | Its keys follow the new name in the same write that renames its stays and days. If both had a price for the same line, the one she typed wins. | Nothing. |
| **Home currency** | Amounts redraw; a new rate is fetched when Budget opens. A price she typed in the old home currency keeps that currency and converts if a rate is saved, and counts as "no price" if not. | "Home currency is now EUR." (status) |
| **Newer version of the trip (read only)** | Budget shows, with no **Edit**, **Change** or **Add a cost**. | The existing read only note. |

Nothing the traveler entered is deleted without her asking (same spirit as "Saved lists are kept forever").

---

## 8. Empty and edge states

| State | What she sees |
|---|---|
| **No places yet** | Budget segment works. View: "Nothing to budget yet" / "Add some places and the app will estimate what the trip may cost." and **Add a place** (scrolls to the form, focus in **Place name**). No questions yet. |
| **First visit, places exist** | The questions card (section 4). No numbers until she taps **Show my budget**. |
| **No dates** | The budget works. A quiet note at the top: "No dates yet, so nights and days are a guess from your places. Add dates for a closer number." with **Add dates** (opens the Edit trip sheet, as in By day). Hotel and food lines say "about 3 nights" / "about 3 days". |
| **Dates but no plan** | Nights and days come from the suggested split. No note. After she plans, they come from the plan. |
| **No hotel in a city** | The hotel line shows, as an estimate, "No hotel chosen yet" under its name. The budget never asks for a hotel first. In the sheet: "Staying with friends or in a rented home? Enter 0." |
| **A city with no paid tickets** | The city's group has hotel, food and getting around, and one closed line, "5 places with free or unknown entry". No empty heading. |
| **A city with no places** | Not listed (section 3). The budget follows places. |
| **Country not in the table** | The table's fallback applies: "World average, not specific to this country." in the sheet's reason. No blocking. |
| **A leg over about 700 km** | "Probably a flight. Not included." and **Add price**. |
| **No estimate for a line** | **Add price**; counted in "The total leaves out N lines with no price." |
| **No rate / offline / fetch failed** | Section 6. The budget is never blocked. |
| **Storage full** | The existing "Couldn't save" banner (Part A). |
| **A travelers value that isn't valid** | Inline: "Enter a number from 1 to 20." Focus on the field. |
| **Language switched** | Words, dates, numbers and currency names change. Her typed labels (other costs) are data and stay as typed. |

---

## 9. Accessibility (WCAG 2.2 AA, Apple HIG)

- **Structure:** one `h3` **Budget** (focus target, `tabindex="-1"`); `h4` for By category, each city, Between cities, Other
  costs. Lines are `<ul>`/`<li>`. The category summary is a `<dl>`. No layout tables.
- **Names:** every **Edit** and **Add price** button names its line ("Edit Hotel in Roma", "Add price for Colosseum").
  Steppers have "Fewer/More travelers" labels and an `<output>` readout.
- **Amounts for VoiceOver:** words from `Intl` (section 3, Money on screen). The tag **Estimate** / **Your price** is real
  text, and "about" is real text, so the sentence is whole.
- **Status messages** go to the existing `role="status"` regions that exist before the text is set: budget ready, price
  saved, rate updated or failed, travelers updated. Errors in sheets are `role="alert"`. The totals themselves are not live
  (they would chatter on every keystroke); the status sentence gives the new total once.
- **Keyboard:** Tab order is Change, rate Change, then the lines top to bottom; Enter in a sheet field saves; Esc closes the
  sheet; the segmented control works with arrow keys like the other views. No focus traps outside sheets. Focus returns to
  the control that opened a sheet, found again by line key after the redraw.
- **Color:** estimate and her price differ by words and icon shape; the progress count is text. Contrast 4.5:1 for text,
  3:1 for icons and focus rings, in light and dark and on the solid fallbacks. The budget is content, so it is solid, not glass.
- **320 px and 200% zoom:** one column; amounts wrap onto their own line below the name; buttons full width and stacked when
  they don't fit; the city heading and its subtotal wrap onto two lines; sheets scroll inside (`max-height`), buttons
  at least 44 px with 8 px between. Test also at 200% text with the segmented control wrapped.
- **Motion:** none required. A 150 ms fade is allowed under `prefers-reduced-motion: no-preference`; never a number that counts up.
- **Touch:** every control 44 x 44 or more; the radio rows and the free places disclosure included.
- **Map:** unaffected. The map shows the same stops as before; the budget adds nothing that exists only on it.
- **Language:** every string is in English and Spanish (`strings.md`); Spanish uses a comma decimal, a space before the euro
  sign where `Intl` puts it, and "unos" for "about".

---

## 10. v1 and later

**v1 (this design):** third view; four first-run questions; estimates from Chiara's table in the five categories;
edit one line in a sheet (price, currency, nights or days, label); link out per line type; total for the group and
per person in two currencies, a likely range, a per day average; the rate line with fetch, cache and manual rate;
all the states above.

**Marked v2, not designed here:**

- **Paid already:** a small checkbox in the sheet, a **Paid** tag on the row, one line "Paid so far" in the total card. It
  needs its own thought about what "paid" means for an estimate (it must become her price first), so it waits. Data is
  ready for it: `paid: true` on an item, added later with no migration.
- Per day breakdown; several local currencies in one trip (Italy then Switzerland: the v1 budget shows everything in the one
  local currency of the trip's main country, converted); several hotels per city; a different style per city; children and
  free travelers; a budget limit and "over budget" warnings; flights and car costs (car rental, fuel, tolls); sharing the
  budget as text or a spreadsheet; the Budget style switch inside the budget itself (v1 is **Change**, 3 taps).

---

## 11. The data shape: what I need Vittorio to match, and what I change

Matches the proposal: `trip.budget = { travelers, rooms, style, homeCurrency, items }`, the six key forms, "anything without
an item uses the default estimate", `other:<n>` has a label. Changes and additions, with the reason:

1. **`items[key].amount` is the unit price, not the line total.** The unit is fixed by the key kind (table in section 3: per
   room per night for `stay`, per person per day for `food` and `local`, per person for `stop` and `leg`, whole group for
   `other`). Why: totals then follow travelers, rooms, nights and days with no extra bookkeeping, and it is the price the
   websites show.
2. **`items[key].qty` (optional whole number)** for `stay` (nights) and `food`/`local` (days). Absent means "use the plan's
   count". Why: she may stay 4 nights where the plan says 3, and the sheet needs a place to keep it.
3. **`items[key].currency`** is any of the trip's local currency or her home currency (a 3 letter code). Kept per item so a
   price typed in dollars stays in dollars.
4. **`rate` and `rateManual` become `rates`, `rateDate`, `rateManual`:** `rates: { [code]: unitsPerUSD }` (USD is 1 and not
   stored), `rateDate: "YYYY-MM-DD"` (the ECB date of the last fetch), `rateManual: { [code]: true }`. Why: Chiara's table
   is in US dollars, so estimates convert USD to local and USD to home; one Frankfurter request
   (`base=USD&symbols=<local>,<home>`, plus the currency of any well known sight priced in another currency) returns one
   date for all. The line "1 EUR = 1.08 USD" is derived: `rates[home] / rates[local]`. Her manual edit of the pair sets
   `rates[local]` (so `rates[home] / typed`), flagged in `rateManual`. A fetch never overwrites a flagged code. (Edge for Vittorio: if home is not USD and no rate was ever fetched, a typed pair can't pin both codes; the sheet then also asks "1 USD equals ___ {home}". Your call.)
5. **`localCurrency` (3 letter code or null).** Set from the main country of the trip's places (the country with most stops)
   when the budget is created; null when the table has no currency for it (then only home amounts show). Needs a currency code per
   country in `defaults.md` (not there today; see Handoffs).
6. **No separate "asked" flag:** `trip.budget` exists (travelers, rooms, style, homeCurrency set) exactly when she finished
   the first-run questions.
7. **Keep orphans.** Items for a removed stop, city or leg stay saved, never shown or counted, so Undo works and a city that
   comes back finds her price. City renames and merges move the keys in the same write as stays and days (decision 2026-12-07).
8. **Limits for `store.js`:** travelers 1 to 20, rooms 1 to travelers, qty 0 to 60, amount 0 to 1,000,000,000, label up to 40
   characters, `other` up to 30 lines, keys up to 160 characters. Reject bad entries individually, never the whole budget.
9. **Pure engine, testable in Node** (like `Planner`): `Budget.compute(trip, stops, table)` returns every line with its unit
   price, tag (`estimate` | `yours` | `none`), quantity, total, and the group, category and city subtotals; the view only draws it.
   **One rule so the page always adds up:** a total in a currency is the sum of the line totals in that currency, each
   rounded to whole units (the "about" rounding to 10 applies only to what is displayed in a card or subtotal, never inside
   the sum).

---

## 12. Open points (also in the report)

- **"Mid-range" has a hyphen.** The owner wrote it that way and it is a compound word, not a dash, so I kept it. Spanish is
  "Intermedio". If she means no hyphen at all, the English is "Mid range".
- Frankfurter's current address (`https://api.frankfurter.dev/v1/latest`) is from memory: the build sandbox's proxy refused
  the connection, so I couldn't open it. Marco confirms the URL and the response (`base`, `date`, `rates`); Bruno adds it to
  `connect-src`.
- The Google hotels and Booking search links in `defaults.md` section 8 are unopened (Chiara says so). Marco or Tess opens each before launch.
- Does the share link carry the budget? Prices are the traveler's own and small; I lean yes, rates and all. Vittorio and Bruno.
