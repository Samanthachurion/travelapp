# Phase 1 strings (day by day plan)

By Wren, 2026-12-05. For `i18n.js`, `en` and `es`. Design: `ux.md` Part B. Contract: `phase1-contract.md`.

How to read the tables:
- **Key**: the i18n key. `(a, b)` means a function that takes those values.
- **Plural forms**: `one` is for exactly 1, `other` for everything else. Spanish never writes "1 paradas" or
  "tus 1 parada". Where a count can be 1, both forms are given.
- `{braces}` are values the code fills in. Dates and times are built with `Intl.DateTimeFormat` in the app
  language (so "Tue, Mar 10" and "mar, 10 mar" come from the browser, not from these strings). `{days}` is a list of
  weekday names made with `Intl.ListFormat` ("Monday and Tuesday" / "lunes y martes").
- Spanish is Latin American ("tú", "feriados", "celular" is avoided). Quotes in Spanish are «».
- Tone: short, calm, sentence case, no exclamation marks, no blame. Each warning says what to do.
- Where "Move"/"Undo"/"Save"/"Cancel" are needed, reuse `tripUndo`, `tripSave`, `tripCancel`.

## 1. Changes to existing strings (for the builder)

| Key | Change | English | Spanish | Where |
|---|---|---|---|---|
| `tripBackLabel` (index.html) | Not a new string: **the markup is wrong.** The "My trips" back link uses `data-i18n="tripBack"` on its `aria-label`, so screen readers hear "My trips". Change that attribute to `data-i18n="tripBackLabel"`. | Back to My trips | Volver a Mis viajes | `aria-label` of `a.tripBack`; the visible text stays `tripBack` ("My trips") |
| `tripsMigrated` (n, name) | Fix the Spanish singular ("tus 1 parada"). English also reads better with "only". | one: We saved your only stop as "{name}". Rename it any time.<br>other: We saved your {n} stops as "{name}". Rename it any time. | one: Guardamos tu única parada como «{name}». Puedes cambiarle el nombre cuando quieras.<br>other: Guardamos tus {n} paradas como «{name}». Puedes cambiarle el nombre cuando quieras. | Notice on My trips after the first migration |
| `tripDeleteBody` (n) | Same bug in Spanish ("Sus 1 parada se quitarán"). English one stays "Its 1 stop..." but change to "Its only stop" for the same reason. | one: Its only stop will be removed from this device. This can't be undone.<br>other: Its {n} stops will be removed from this device. This can't be undone. | one: Su única parada se quitará de este dispositivo. No se puede deshacer.<br>other: Sus {n} paradas se quitarán de este dispositivo. No se puede deshacer. | Delete trip alert |

Check for the builder: search `i18n.js` for any other `${n}` or `${stops}` placed after "tus", "sus", "your", "its" and give it a singular form.

## 2. Trip dates (Edit trip sheet, My trips list)

| Key | English | Spanish | Where |
|---|---|---|---|
| `tripStartLabel` | Start date | Fecha de inicio | Edit trip sheet, label (native date input) |
| `tripEndLabel` | End date | Fecha de fin | Edit trip sheet, label |
| `tripDatesHint` | Optional. Add dates to plan day by day. | Opcional. Añade fechas para planificar día por día. | Edit trip sheet, help text under the two fields |
| `tripEndBeforeStart` | The end date is before the start date. | La fecha de fin es anterior a la de inicio. | Inline error, `role="alert"`, focus goes to End date |
| `tripDaysCount` (n) | one: 1 day<br>other: {n} days | one: 1 día<br>other: {n} días | Trip card after the dates ("Mar 10-16, 2027 · 7 days"), day setup |
| `tripsUpcoming` | Upcoming | Próximos | `h2` on My trips (only with 4 or more trips) |
| `tripsNoDates` | No dates | Sin fechas | Same |
| `tripsPast` | Past | Pasados | Same |
| `tripDaysRemoved` (n) | one: 1 day removed.<br>other: {n} days removed. | one: Se quitó 1 día.<br>other: Se quitaron {n} días. | Status after saving shorter dates, first sentence |
| `tripStopsUnplanned` (n) | one: 1 stop is now unplanned.<br>other: {n} stops are now unplanned. | one: 1 parada quedó sin planificar.<br>other: {n} paradas quedaron sin planificar. | Same status, second sentence (leave out when 0) |
| `tripTimesCleared` (n) | one: 1 fixed time was cleared.<br>other: {n} fixed times were cleared. | one: Se quitó 1 hora fija.<br>other: Se quitaron {n} horas fijas. | Same status, third sentence (leave out when 0) |

## 3. By city and By day, plan setup

| Key | English | Spanish | Where |
|---|---|---|---|
| `viewLabel` | View | Vista | Visually hidden legend of the **By city / By day** radio group |
| `viewByCity` | By city | Por ciudad | Segmented control |
| `viewByDay` | By day | Por día | Segmented control |
| `planNeedDates` | Add dates to plan your days. | Añade fechas para planificar tus días. | Planner, when the trip has no dates; **By day** is disabled |
| `planAddDates` | Add dates | Añadir fechas | Button next to that text (opens Edit trip) |
| `planNeedStops` | Add some places first, then plan your days. | Primero añade algunos lugares y luego planifica tus días. | Planner, dates set but no stops |
| `planTitle` | Plan your days | Planifica tus días | `h2` of the setup |
| `planRange` (range, n) | {range} · {n} day(s) (use `tripDaysCount`) | {range} · {n} día(s) (use `tripDaysCount`) | Line under the title, e.g. "Tue, Mar 10 to Sun, Mar 15 · 6 days" |
| `planHowMany` | How many days in each city? | ¿Cuántos días en cada ciudad? | Setup, above the steppers |
| `planAllIn` (n, city) | one: Your day in {city}.<br>other: All {n} days in {city}. | one: Tu día en {city}.<br>other: Los {n} días en {city}. | One-city trips, instead of steppers |
| `stopsCount` (n) | one: 1 stop<br>other: {n} stops | one: 1 parada<br>other: {n} paradas | Right of each city in the setup |
| `planFewer` (city) | Fewer days in {city} | Menos días en {city} | `aria-label` of the minus button |
| `planMore` (city) | More days in {city} | Más días en {city} | `aria-label` of the plus button |
| `planUsed` (used, total) | {used} of {total} days used. | {used} de {total} días asignados. | `role="status"` under the steppers |
| `planAddDays` (n) | one: Add 1 day to a city.<br>other: Add {n} days to a city. | one: Suma 1 día a una ciudad.<br>other: Suma {n} días a una ciudad. | Under the disabled button when days used are fewer than the trip's |
| `planTakeDays` (n) | one: Take 1 day from a city.<br>other: Take {n} days from a city. | one: Quita 1 día a una ciudad.<br>other: Quita {n} días a una ciudad. | Same, when more |
| `planButton` | Plan my days | Planificar mis días | Primary button |
| `planNeedKey` | Opening hours need a Google Maps key. | Los horarios de apertura necesitan una clave de Google Maps. | Setup, only without a key; links to the key section |
| `planDone` (n) | one: Planned 1 day.<br>other: Planned {n} days. | one: Planificaste 1 día.<br>other: Planificaste {n} días. | Status after planning |
| `planPlanned` (n) | one: 1 stop is unplanned.<br>other: {n} stops are unplanned. | one: 1 parada está sin planificar.<br>other: {n} paradas están sin planificar. | Status line added after **Plan my days** if any stop has no day (leave out when 0) |

## 4. The day view

| Key | English | Spanish | Where |
|---|---|---|---|
| `dayPrev` | Previous day | Día anterior | `aria-label` of the ‹ button (disabled on the first day) |
| `dayNext` | Next day | Día siguiente | `aria-label` of the › button |
| `daySelectLabel` | Day | Día | Label of the day select |
| `dayAll` | All days | Todos los días | Select option |
| `dayUnplanned` (n) | Unplanned ({n}) | Sin planificar ({n}) | Select option, and heading of that list |
| `dayUnplannedIntro` | These stops don't have a day yet. | Estas paradas aún no tienen día. | Top of the Unplanned list |
| `dayUnplannedNone` | Every stop has a day. | Todas las paradas tienen día. | Unplanned list when empty |
| `dayHeading` (date, city) | {date} · {city} | {date} · {city} | `h2` per day |
| `dayPosition` (i, n) | Day {i} of {n} | Día {i} de {n} | Small text next to the picker (also read by screen readers) |
| `dayEmpty` | Nothing planned for this day. Move a stop here, or add one. | No hay nada planificado para este día. Mueve una parada aquí o añade una. | Empty day |
| `dayAddStop` | Add a stop | Añadir una parada | Link in the empty day (scrolls to the form) |
| `dayBusy` (n) | This day has {n} stops. Most people manage 4 to 6. | Este día tiene {n} paradas. La mayoría hace entre 4 y 6. | Note under the day heading when n is 8 or more |
| `dayStart` (name) | Start: {name} | Inicio: {name} | First row, when a hotel is set |
| `dayEnd` (name) | Back to {name} | Volver a {name} | Last row |
| `areaHeading` (area, n) | {area} · {n} stop(s) (use `stopsCount`) | {area} · {n} parada(s) (use `stopsCount`) | Heading when the neighborhood changes |
| `walkAbout` (km, min) | {km} · about {min} min walk | {km} · aprox. {min} min a pie | Between two stops |
| `walkFar` (min) | Far apart: about {min} min walk. Consider a taxi or metro. | Lejos: aprox. {min} min a pie. Considera un taxi o el metro. | Same row when over 25 minutes; warning icon plus this text |
| `dayOpenMaps` | Open this day in Google Maps | Abrir este día en Google Maps | Button at the top of each day (opens a new tab) |
| `dayOpenPart` (i, n) | Open part {i} of {n} | Abrir parte {i} de {n} | When a long day splits into several links |
| `stopMove` | Move | Mover | Button on each stop row |
| `stopMoveNamed` (name) | Move {name} | Mover {name} | `aria-label` of that button, and title of the menu |
| `moveTo` (date) | Move to {date} | Mover a {date} | Menu item per day |
| `moveToUnplanned` | Move to Unplanned | Mover a Sin planificar | Menu item |
| `moved` (name, date) | Moved {name} to {date}. | Moviste {name} a {date}. | Status with **Undo** |
| `movedUnplanned` (name) | Moved {name} to Unplanned. | Moviste {name} a Sin planificar. | Status with **Undo** |
| `addedUnplanned` (name, city) | Added {name} in {city}. It's unplanned. | Añadiste {name} en {city}. Aún no tiene día. | Status when a stop is added to a trip that already has days; has a **Move** button |

## 5. Where you're staying

| Key | English | Spanish | Where |
|---|---|---|---|
| `hotelTitle` | Where you're staying | Dónde te alojas | Collapsed section title in the day view |
| `hotelAsk` (city) | Where are you staying in {city}? | ¿Dónde te alojas en {city}? | Label of the place field, one per city |
| `hotelAdd` | Add place to stay | Agregar alojamiento | Button (orchestrator decision 4; a rented home also works if the lookup finds it) |
| `hotelSet` (name) | Hotel set: {name}. | Hotel guardado: {name}. | Status |
| `hotelChangeNamed` (name) | Change hotel, {name} | Cambiar hotel, {name} | `aria-label` of the **Change** button |
| `hotelChange` | Change | Cambiar | Visible text of that button |
| `hotelRemove` | Remove hotel | Quitar hotel | Button inside the change view |
| `hotelRemoved` (name) | Removed hotel {name}. | Quitaste el hotel {name}. | Status |
| `hotelMarker` (name) | Hotel: {name} | Hotel: {name} | Map marker label and the text twin in the list |

## 6. Opening hours (checked each visit, never saved)

| Key | English | Spanish | Where |
|---|---|---|---|
| `hoursCheck` | Check opening hours | Revisar horarios | Button in the day view |
| `hoursChecking` (n, total) | Checking opening hours… {n} of {total} | Revisando horarios… {n} de {total} | Progress, `role="status"` |
| `hoursDone` (n) | one: Checked hours for 1 place.<br>other: Checked hours for {n} places. | one: Revisaste el horario de 1 lugar.<br>other: Revisaste los horarios de {n} lugares. | Status when done |
| `hoursNotSaved` | Opening hours aren't saved. Check again to see warnings. | Los horarios no se guardan. Revísalos de nuevo para ver los avisos. | Quiet line under the day picker after a reload, until she checks |
| `hoursUnknown` | Hours unknown | Horario desconocido | Secondary text on a stop after a check, no warning |
| `hoursUnknownCount` (n) | one: Hours unknown for 1 stop.<br>other: Hours unknown for {n} stops. | one: Horario desconocido para 1 parada.<br>other: Horario desconocido para {n} paradas. | Once per day, not on every row (only when n is 2 or more; the row text covers 1) |
| `hoursCheckGoogle` | Check on Google Maps | Ver en Google Maps | Link beside Hours unknown |
| `hoursClosed` (days) | Closed on {days}. | Cierra el {days}. | Stop closed on its day, not moved (the stop was kept) |
| `hoursClosedMoved` (days, date) | Closed on {days}. Moved to {date}. | Cierra el {days}. Se movió al {date}. | Stop moved by the plan; {date} starts with the weekday ("Tuesday, Mar 11" / "martes 11 de marzo") |
| `hoursClosedPick` (days) | Closed on {days}. Pick another day. | Cierra el {days}. Elige otro día. | Stop closed on its day and nowhere better in the city |
| `hoursClosedAll` (city) | Closed on all your days in {city}. Check your dates. | Cierra todos los días que estás en {city}. Revisa tus fechas. | Stop closed on every day of that city |
| `hoursKeepOn` (date) | Keep on {date} | Dejar el {date} | Button on a moved stop (sets `keepDay`; {date} is the weekday, "Monday") |
| `hoursKeepOnNamed` (name, date) | Keep {name} on {date} | Dejar {name} el {date} | `aria-label` of that button |
| `hoursMovedCount` (n) | one: 1 stop moved because it's closed.<br>other: {n} stops moved because they're closed. | one: Se movió 1 parada porque está cerrada.<br>other: Se movieron {n} paradas porque están cerradas. | Day summary after planning with hours |
| `hoursFooter` | Hours can change, and holidays aren't included. Check before you go. | Los horarios pueden cambiar y no incluyen feriados. Confirma antes de ir. | Once per trip, under the day |
| `hoursOffline` | You're offline. Connect to check opening hours. | Sin conexión. Conéctate para revisar los horarios. | Status when the check can't start |
| `hoursPartial` (n) | one: Couldn't check hours for 1 place. It shows Hours unknown.<br>other: Couldn't check hours for {n} places. They show Hours unknown. | one: No se pudo revisar el horario de 1 lugar. Aparece como Horario desconocido.<br>other: No se pudieron revisar los horarios de {n} lugares. Aparecen como Horario desconocido. | Status with **Try again** (`tripTryAgain`) |
| `hoursCap` (max) | Opening hours are checked for up to {max} stops per visit. The rest show Hours unknown. | Se revisan los horarios de hasta {max} paradas por visita. El resto aparece como Horario desconocido. | Shown with the result when a trip has more than {max} stops that need a check |

Note on Spanish weekdays: `{days}` is "lunes y martes", so "Cierra el lunes y martes" reads naturally and avoids plural
weekday names ("los lunes") that Intl doesn't give. In `hoursKeepOn`, `{date}` is the weekday only ("lunes").

## 7. Fixed times

| Key | English | Spanish | Where |
|---|---|---|---|
| `fixedSet` | Set time | Fijar hora | Button on a stop row in **By day** |
| `fixedChange` | Change time | Cambiar hora | Same button when a time is set |
| `fixedSetNamed` (name) | Set time for {name} | Fijar hora para {name} | `aria-label` of **Set time** |
| `fixedChangeNamed` (name) | Change time for {name} | Cambiar hora de {name} | `aria-label` of **Change time** |
| `fixedTitle` (name) | Fixed time for {name} | Hora fija para {name} | Sheet title |
| `fixedHelp` | This stop stays on this day and time when you plan your days. | Esta parada se queda en este día y a esta hora cuando planificas tus días. | Under the fields |
| `fixedDayLabel` | Day | Día | Sheet field label |
| `fixedTimeLabel` | Time | Hora | Sheet field label (native time input) |
| `fixedNeedDay` | Choose a day. | Elige un día. | Inline error, `role="alert"` |
| `fixedNeedTime` | Enter a time. | Escribe una hora. | Inline error, `role="alert"` |
| `fixedNeedDates` | Add trip dates to fix a time. | Añade fechas al viaje para fijar una hora. | Shown instead of the sheet when the trip has no dates, with `planAddDates` |
| `fixedRemove` | Remove fixed time | Quitar hora fija | Text button in the sheet (not red) |
| `fixedBadge` (time) | Fixed {time} | Hora fija: {time} | On the stop row, with a pin icon (`aria-hidden`); {time} comes from `Intl` |
| `fixedSaved` (name, time) | Fixed {name} at {time}. | Fijaste {name}: {time}. | Status after save |
| `fixedRemoved` (name) | Removed the fixed time from {name}. | Quitaste la hora fija de {name}. | Status |
| `fixedMovedKeeps` (name, date, time) | Moved {name} to {date}. Still fixed at {time}. | Moviste {name} a {date}. Sigue con hora fija: {time}. | Status when she moves a fixed stop by hand; has **Undo** |
| `fixedClosed` (days) | Closed on {days}. This stop is fixed, so it didn't move. Pick another day. | Cierra el {days}. Esta parada tiene hora fija, así que no se movió. Elige otro día. | Warning on a fixed stop closed on its day |
| `fixedChangeDay` | Change day | Cambiar día | Button on that warning (opens the sheet on Day) |
| `fixedSameTime` (time) | Another stop is fixed at the same time: {time}. | Otra parada tiene la misma hora fija: {time}. | Gentle line on both stops |

## 8. Added while wiring the UI (Nico, 2026-12-06; Wren to review)

| Key | English | Spanish | Where |
|---|---|---|---|
| `tripClearDates` | Clear dates | Quitar fechas | Link under the date fields (iOS date inputs can't be emptied) |
| `datesFixedTitle` / `datesFixedBody` (n, names) / `datesFixedConfirm` | Clear fixed times? / one: "{names} is fixed on a day these dates remove. Its time will be cleared and it will move to Unplanned." other: "...are fixed on days...Their times..." / Clear times and save | ¿Quitar horas fijas? / ... / Quitar horas y guardar | Ask before shortened dates clear a fixed time |
| `planAgain` | Plan days again | Planificar los días de nuevo | Day view, to reopen the setup |
| `planOver` (city, needed, given) | {city} needs about {needed} days. You gave it {given}. | {city} necesita unos {needed} días. Le diste {given}. | Calm note when the planner reports `over` |
| `planDaysIn` (city) | Days in {city} | Días en {city} | Stepper group label |
| `moveCurrent` | Current day | Día actual | Move sheet, the disabled current day |
| `dayChoose`, `dayViewLabel` | Choose a day, Day plan | Elige un día, Plan del día | Picker group and day region labels |
| `hotelPlace`, `hotelPlaceholder`, `hotelNotFound` | Place name, Start typing, e.g. Hotel Raphael, Couldn't find that place... | Nombre del lugar, ... | Hotel field |
| `hoursOsmCredit` | Some opening hours: © OpenStreetMap contributors | Algunos horarios: © colaboradores de OpenStreetMap | Link to the OSM copyright page where OSM hours are used |
| `hoursCancel` | Cancel | Cancelar | Cancel the hours check |
| `fixedOpensAt` (time, opens) / `fixedClosesBefore` (time) | Closed at {time}. Opens at {opens}. / Already closed at {time}. Pick another time. | Cerrado a las {time}. Abre a las {opens}. / Ya está cerrado a las {time}. Elige otra hora. | Time-level check for fixed stops (decision 3) |

Changed: `dayBusy` shows from 7 stops (more than 6), not 8 (orchestrator, with the planner's new limits).

Also added: `dayTripTo` (city) Day trip to {city} / Excursión a {city} (a stop in a satellite town on a base city's day); `dayFull` (h) Full day: about {h} hours planned. / Día completo: unas {h} horas planeadas. (day load over 450 min, icon plus text).

## 9. Suggestions: the card, the count, the status (Wren, 2026-12-06)

Design: `ux.md` Part C. Markup: `ui-phase1.md` section 13. Rules and tap effects: `recommendations.md`. Spanish keeps the
tú form and the app's infinitives on buttons ("Añadir", "Mover"), as in the sections above. `{names}` is up to 2 stop names
joined with `Intl.ListFormat`, then the existing `tripCitiesMore` ("{names} +{n} more") when there are more. `{h}` is
formatted with `Intl.NumberFormat` ("1.5" / "1,5"). Reused as they are, not repeated below: `planOver`, `moved`,
`moveToUnplanned`, `tripUndo`, `fixedSaved`, `hoursClosed`, `hoursCheckGoogle`, `planDone`, `dayTripTo`, `stopsCount`.

| Key | English | Spanish | Where |
|---|---|---|---|
| `suggLabel` | Suggestion | Sugerencia | Small label on top of every card; read first by screen readers |
| `suggNotNow` | Not now | Ahora no | Last button of every card |
| `suggCount` (n) | one: 1 suggestion<br>other: {n} suggestions | one: 1 sugerencia<br>other: {n} sugerencias | Summary block; also at the end of a day's meta line in **All days** ("... · 1 suggestion"); after **Plan my days** the status joins `planDone` and `suggCount` with a space ("Planned 6 days. 3 suggestions.", left out when 0) |
| `suggIntro` | Nothing changes until you choose. | Nada cambia hasta que elijas. | Under the count |
| `suggReview` | Review | Revisar | Button in the summary (visible text) |
| `suggReviewLabel` | Review suggestions | Revisar sugerencias | `aria-label` of that button (starts with the visible word) |
| `suggNone` | No suggestions. | No hay sugerencias. | Summary when only hidden ones are left |
| `suggHidden` (n) | one: Show 1 hidden suggestion<br>other: Show {n} hidden suggestions | one: Mostrar 1 sugerencia oculta<br>other: Mostrar {n} sugerencias ocultas | Text button in the summary |
| `suggMore` (n) | one: Show 1 more suggestion<br>other: Show {n} more suggestions | one: Mostrar 1 sugerencia más<br>other: Mostrar {n} sugerencias más | Under a day's meta line when it has more than 3 |
| `suggFewer` | Show fewer | Mostrar menos | Same button once open |
| `suggDupCount` (n) | one: 1 possible duplicate<br>other: {n} possible duplicates | one: 1 posible duplicado<br>other: {n} posibles duplicados | Summary in **By city** |
| `suggDismissed` | Hidden for now. | Oculta por ahora. | Status after **Not now** |
| `suggLeft` (n) | one: 1 suggestion left.<br>other: {n} suggestions left. | one: Queda 1 sugerencia.<br>other: Quedan {n} sugerencias. | Status after a tap or **Not now** (when n is 1 or more) |
| `suggAllDone` | No more suggestions. | No hay más sugerencias. | Status after the last one |
| `suggNew` (n) | one: 1 new suggestion.<br>other: {n} new suggestions. | one: 1 sugerencia nueva.<br>other: {n} sugerencias nuevas. | Added to a status when a change she made creates one |
| `suggStale` | The plan changed, so we updated the suggestions. | El plan cambió, así que actualizamos las sugerencias. | Status, when a card no longer applies; nothing is applied |
| `suggFailed` | Couldn't make that change. Nothing was changed. | No se pudo hacer el cambio. No se cambió nada. | Inline error in the card, `role="alert"` |
| `suggUndone` | Undone. | Deshecho. | Status after **Undo** |
| `suggUndoLast` | Undo last change | Deshacer el último cambio | Button in the day's tools, until the next change |

## 10. Suggestions: messages (the sentence on the card)

| Key | English | Spanish | Where |
|---|---|---|---|
| `planOver` | (existing) {city} needs about {needed} days. You gave it {given}. | (existing) {city} necesita unos {needed} días. Le diste {given}. | Rule A card message |
| `suggDayFull` (hours, n) | This day is packed: about {hours} h and {n} stops. | Este día está muy lleno: unas {hours} h y {n} paradas. | Rule B. `n` is always 2 or more here, so no singular form |
| `suggFarTown` (town, host, h) | {town} is about {h} h from {host} each way. It takes a whole day. | {town} está a unas {h} h de {host} por trayecto. Ocupa un día entero. | Rule C |
| `suggClosedAll` (stop, city) | {stop} is closed on all your days in {city}. | {stop} está cerrado todos los días que estás en {city}. | Rule D. Shorter than the row's `hoursClosedAll`, which it replaces while the card shows |
| `suggFixedClosed` (stop, day, time) | {stop} is fixed for {day} at {time}, but the hours say it's closed. | {stop} tiene hora fija el {day} a las {time}, pero el horario dice que está cerrado. | Rule E. "Fixed", the word the app uses, not "booked" |
| `suggFar` (min) | Far apart: about {min} min walk. | Lejos: aprox. {min} min a pie. | Rule F. The message of the far walking row while its card shows |
| `suggDupTitle` | Same place? | ¿El mismo lugar? | Rule G, instead of the "Suggestion" label |
| `suggDupMsg` (a, b) | {a} and {b} look like the same place. | {a} y {b} parecen el mismo lugar. | Rule G message |
| `suggDupBothFixed` | Both have a fixed time, so we won't merge them. | Las dos tienen hora fija, así que no las uniremos. | Rule G when both are fixed (only Keep both shows) |
| `suggDupFound` (n) | one: 1 possible duplicate.<br>other: {n} possible duplicates. | one: 1 posible duplicado.<br>other: {n} posibles duplicados. | Added to the status after an add or an import that finds some |

## 11. Suggestions: buttons, their small text and the results

Buttons (the first of each rule is the filled one). The small text under a button is its `Hint`; leave it out when "none".

| Key | English | Spanish | Where / Hint |
|---|---|---|---|
| `suggUseDay` (donor) | Use {donor}'s day | Usar el día de {donor} | A1. Hint `suggHintUnplanned` only when the donor was a day trip |
| `suggAddDayTo` (city) | Add a day to {city} | Añadir un día a {city} | A2 (no dates). Hint none |
| `suggAddDay` | Add a day | Añadir un día | A2b with dates, B3, and the end date moves. Hint `suggHintEndMoves` when the trip has dates |
| `suggMoveNUnplanned` (n) | one: Move 1 stop to Unplanned<br>other: Move {n} stops to Unplanned | one: Mover 1 parada a Sin planificar<br>other: Mover {n} paradas a Sin planificar | A3. Hint `suggHintUnplanned` with the names |
| `suggMoveStopTo` (stop, day) | Move {stop} to {day} | Mover {stop} a {day} | B1, F2. Hint none |
| `suggMoveStopUnplanned` (stop) | Move {stop} to Unplanned | Mover {stop} a Sin planificar | B2. Hint none |
| `suggDayTripFrom` (host) | Day trip from {host} | Excursión desde {host} | C1. Hint `suggCostDays` (0) |
| `suggStayNight` (town) | Stay a night in {town} | Dormir una noche en {town} | C2. Hint `suggCostDays` (1) |
| `suggAddToHost` (host) | Add to {host}'s day | Añadir al día de {host} | C3 |
| `moveToUnplanned` | (existing) Move to Unplanned | (existing) Mover a Sin planificar | C4, D2. Hint `suggHintUnplanned`, or `suggHintFrees` when another city is over |
| `suggAddOpenDay` (date) | Add {date}, it's open | Añadir {date}, está abierto | D1. {date} comes with its weekday ("Tue, Mar 10") |
| `suggKeepIt` | Keep it, I'll check | Dejarlo, lo reviso | D3. Hint: "It shows Closed." (`suggHintKeepClosed`) |
| `suggCheckHours` | Check the hours | Revisar el horario | E1. A link; opens a new tab (add the "(opens in a new tab)" text) |
| `suggChangeTimeTo` (time) | Change time to {time} | Cambiar la hora a {time} | E2 |
| `suggUnpinMove` (day) | Remove time, move to {day} | Quitar la hora y mover a {day} | E3. Hint `suggHintTicket` |
| `suggReorder` (min) | Reorder to save {min} min | Reordenar y ahorrar {min} min | F1 |
| `suggUseTransit` | Use transit for this leg | Usar transporte público | F3 |
| `suggMerge` (name) | Merge into {name} | Unir en {name} | G1. Hint `suggHintMerge` |
| `suggKeepBoth` | Keep both | Mantener los dos | G2. Hint `suggHintKeepBoth` |

Small texts (hints):

| Key | English | Spanish |
|---|---|---|
| `suggHintUnplanned` (names) | Unplanned: {names}. | Sin planificar: {names}. |
| `suggHintEndMoves` (date) | The end date moves to {date}. | La fecha final cambia al {date}. |
| `suggCostDays` (n) | zero: No extra days.<br>one: About 1 extra day.<br>other: About {n} extra days. | zero: Sin días extra.<br>one: Aprox. 1 día extra.<br>other: Aprox. {n} días extra. |
| `suggHintFrees` (city) | Frees a day for {city}. | Libera un día para {city}. |
| `suggHintKeepClosed` | It shows Closed. | Aparecerá como cerrado. |
| `suggHintTicket` | You'll need to change your ticket. | Tendrás que cambiar tu entrada. |
| `suggHintMerge` | The other one is removed. Notes and times are copied. | Se quita la otra. Se copian las notas y las horas. |
| `suggHintKeepBoth` | We won't ask again. | No volveremos a preguntar. |

Results (the Undo line and the status; each is followed in the status by `suggLeft` or `suggAllDone`):

| Key | English | Spanish | After |
|---|---|---|---|
| `suggDoneUseDay` (donor, city) | Gave {donor}'s day to {city}. | Diste el día de {donor} a {city}. | A1, then `suggMovedUnplanned` if stops moved |
| `suggDoneAddDay` (city) | Added a day to {city}. | Añadiste un día a {city}. | A2, B3 (no dates) |
| `suggDoneAddDayEnd` (city, date) | Added a day to {city}. The trip now ends {date}. | Añadiste un día a {city}. El viaje ahora termina el {date}. | A2b, B3 with dates |
| `suggMovedUnplanned` (n, names) | one: Moved {names} to Unplanned.<br>other: Moved {n} stops to Unplanned: {names}. | one: Moviste {names} a Sin planificar.<br>other: Moviste {n} paradas a Sin planificar: {names}. | A3, B2, C4, D2, and A1 when stops moved |
| `suggDoneDayTrip` (town, host) | {town} is now a day trip from {host}. | {town} ahora es una excursión desde {host}. | C1 |
| `suggDoneNight` (town) | Set up a night in {town}. Your hotel changes that night. | Preparaste una noche en {town}. Cambias de hotel esa noche. | C2 |
| `suggDoneToHost` (town, host) | Added {town} to a day in {host}. | Añadiste {town} a un día en {host}. | C3 |
| `suggDoneOpenDay` (date, city, stop) | Added {date} to {city} and put {stop} there. | Añadiste {date} a {city} y pusiste allí {stop}. | D1 |
| `suggDoneKeep` (stop) | Kept {stop}. It shows Closed. | Dejaste {stop}. Aparece como cerrado. | D3 (the row then uses `hoursClosed` and `hoursCheckGoogle`) |
| `fixedSaved` | (existing) Fixed {name} at {time}. | (existing) Fijaste {name}: {time}. | E2 |
| `suggDoneUnpin` (stop, day) | Removed the time from {stop} and moved it to {day}. Cancel or change your ticket. | Quitaste la hora de {stop} y la moviste a {day}. Cancela o cambia tu entrada. | E3 |
| `suggDoneReorder` (day, min) | Reordered {day}. About {min} min less walking. | Reordenaste {day}. Unos {min} min menos a pie. | F1 |
| `suggDoneTransit` | Using transit for that leg. | Usarás transporte público en ese tramo. | F3 |
| `suggDoneMerge` (gone, kept) | Merged {gone} into {kept}. | Uniste {gone} en {kept}. | G1 |
| `suggDoneKeepBoth` | Keeping both. We won't ask again. | Se mantienen los dos. No volveremos a preguntar. | G2 |

Transit leg (Rule F, button 3):

| Key | English | Spanish | Where |
|---|---|---|---|
| `legTransit` (min) | Transit · about {min} min | Transporte · aprox. {min} min | The walking row after the change |
| `legDirections` | Directions | Cómo llegar | Link on that row (opens a new tab) |
| `legDirectionsNamed` (from, to) | Directions from {from} to {to} | Cómo llegar de {from} a {to} | `aria-label` of that link |
| `legWalkInstead` | Walk instead | Ir a pie | Button on that row (puts the walk back) |
| `legWalkNamed` (from, to) | Walk from {from} to {to} | Ir a pie de {from} a {to} | `aria-label` of that button |

## 12. Day trip and night away labels

| Key | English | Spanish | Where |
|---|---|---|---|
| `dayTripTag` (host) | Day trip from {host} | Excursión desde {host} | Tag under the day heading |
| `dayTripMeta` (h, time) | About {h} h each way. Leave by {time}. | Unas {h} h por trayecto. Sal antes de las {time}. | Soft note under the tag; {time} from `Intl`, a hint and not a fixed time |
| `dayOptDayTrip` (date, city) | {date} · {city} · Day trip | {date} · {city} · Excursión | Day select option |
| `nightTag` (town) | Night in {town} | Noche en {town} | Tag on the night's day (house icon) |
| `nightHotel` | Hotel changes tonight. | Hoy cambias de hotel. | Note under that tag |
| `nightBefore` (town) | Half day. You sleep in {town} tonight. | Medio día. Esta noche duermes en {town}. | Note on the day before |
| `nightAfter` | Half day. You travel this morning. | Medio día. Hoy viajas por la mañana. | Note on the day after |
| `dayOptNight` (date, city) | {date} · {city} · Night away | {date} · {city} · Noche fuera | Day select option |

## 13. Must-see

| Key | English | Spanish | Where |
|---|---|---|---|
| `mustLabel` | Must-see | Imprescindible | Visible text of the toggle and of the badge |
| `mustNamed` (name) | Must-see: {name} | Imprescindible: {name} | `aria-label` of the toggle (starts with the visible text; the state is `aria-pressed`) |
| `mustOn` (name) | Marked {name} as must-see. Suggestions will leave it where it is. | Marcaste {name} como imprescindible. Las sugerencias lo dejarán donde está. | Status |
| `mustOff` (name) | {name} is no longer a must-see. | {name} ya no es imprescindible. | Status |

## 14. Changes to words already in this file (so suggestions and notes don't say it twice)

- `planOver`, `dayBusy`, `dayFull`, `hoursClosedAll`, `fixedClosed`, `walkFar`: still used. A card with the same problem
  replaces the plain note while it shows; **Not now** brings the note back (`ux.md` C3). No text change.
- `suggFar` is the short form of `walkFar` (it drops "Consider a taxi or metro", because the buttons now say that).
- Chiara's wording kept: the rule A, B, C, F and G messages and every button label. Shortened: D and E messages, "Unpin and
  move to {day}" (now "Remove time, move to {day}"), "Add {date}, it's open" (unchanged), the "(end date moves)" and cost
  parts of buttons (moved into the small text under the button), "Stay a night in {town}" (unchanged).
- Spanish `suggFixedClosed` and `suggUnpinMove` use "hora fija" and "quitar la hora", the words the app already uses, and
  not "reservado".

## 15. Start and end city (Wren, 2026-12-07)

Design: `ux.md` Part D. Markup: `ui-phase1.md` section 15. `{city}`, `{start}`, `{end}` are the trip's city names as the app
shows them (data, never translated). Reuse `tripSave`, `tripCancel`, `planAgain`, `suggNotNow`.

| Key | English | Spanish | Where |
|---|---|---|---|
| `tripStartCityLabel` | Starting city | Ciudad de inicio | Label of the first select, Edit trip sheet |
| `tripEndCityLabel` | Ending city | Ciudad de fin | Label of the second select |
| `tripCityAny` | Any | Cualquiera | First option of both selects (value empty) |
| `tripCityNoPlaces` (city) | {city} (no places now) | {city} (sin lugares por ahora) | Extra option when the saved city has no stops |
| `tripCitiesHint` | Any means the app picks the order. Only cities with a place are listed. Not there? Add a place in that city first, then come back. | Cualquiera deja que la app elija el orden. Solo aparecen las ciudades con algún lugar. ¿No está? Primero añade un lugar en esa ciudad y vuelve. | Help text under the selects (`aria-describedby`) |
| `tripCitiesNone` | Add some places first. Then you can choose where your trip starts and ends. | Primero añade algunos lugares. Después podrás elegir dónde empieza y termina tu viaje. | Help text instead of the hint when the trip has no stops (selects disabled) |
| `tripCitiesGone` (city) | {city} has no places now, so the app ignores it for now. Add a place there to use it. | {city} no tiene lugares por ahora, así que la app la ignora. Añade un lugar allí para usarla. | Help text when a saved city has no stops |
| `tripCitiesStart` (city) | Your trip starts in {city}. | Tu viaje empieza en {city}. | Live line and page status after Save |
| `tripCitiesEnd` (city) | Your trip ends in {city}. | Tu viaje termina en {city}. | Same |
| `tripCitiesBoth` (start, end) | Your trip starts in {start} and ends in {end}. | Tu viaje empieza en {start} y termina en {end}. | Same |
| `tripCitiesRound` (city) | Round trip: your trip starts and ends in {city}. | Viaje de ida y vuelta: empieza y termina en {city}. | Same, start and end the same |
| `tripCitiesAny` | The app picks the order of your cities. | La app elige el orden de tus ciudades. | Page status after both are set back to Any |
| `planStartsIn` (city) | Starts in {city}. | Empieza en {city}. | Setup line, start only |
| `planEndsIn` (city) | Ends in {city}. | Termina en {city}. | Setup line, end only (two sentences are joined with a space when both are set) |
| `planStartsEndsIn` (city) | Starts and ends in {city}. | Empieza y termina en {city}. | Setup line, round trip |
| `planAppPicks` | The app picks the order. | La app elige el orden. | Setup line, neither set |
| `planEndsChange` | Change | Cambiar | Button after the line |
| `planEndsSet` | Set start and end | Elegir inicio y fin | Button after the line when neither is set |
| `planEndsLabel` | Change starting and ending city | Cambiar la ciudad de inicio y de fin | `aria-label` of both buttons |
| `planRoundTrip` (city) | {city}'s days come first. The last city is the one closest to it. | Los días de {city} van primero. La última ciudad es la más cercana. | Setup note, round trip with two or more cities |
| `cityTagStart` | Start | Inicio | Tag on the first city row |
| `cityTagEnd` | End | Fin | Tag on the last city row |
| `cityTagBoth` | Start and end | Inicio y fin | Tag on the first row, round trip |
| `planStale` | Your days don't follow your starting and ending cities yet. Plan the days again to fix that. Fixed times stay on their days. | Tus días aún no siguen tus ciudades de inicio y de fin. Planifica los días de nuevo para arreglarlo. Las horas fijas se quedan en sus días. | Notice in By day |
| `planFixedConflict` (name, date, city) | {name} is fixed on {date} in {city}, which no longer fits the order. Change the starting or ending city, or move the fixed time. | {name} tiene hora fija el {date} en {city}, y eso ya no encaja con el orden. Cambia la ciudad de inicio o de fin, o mueve la hora fija. | Warning above **Plan my days** |

Notes:
- "Ciudad de inicio / de fin" follow the existing **Fecha de inicio / Fecha de fin**.
- Spanish `Cualquiera` is correct for a feminine noun ("ciudad") and reads fine in a select.
- No plurals here: every sentence names one city. `{date}` comes from `Intl`, as elsewhere.

## 16. City order by hand and long legs (Wren, 2026-12-07)

Design: `ux.md` Part E. `{city}`, `{names}`, `{from}`, `{to}`, `{pin}` are city names as the app shows them (data, never translated).
`{names}` is a row's cities joined with `Intl.ListFormat` ("Firenze and Pisa" / "Firenze y Pisa"). `{i}`, `{n}` come from the data
(`{i}` is the row's position, `{n}` the number of rows). `{km}` is rounded to the nearest 10 and formatted with `Intl.NumberFormat`.
Reuse: `tripUndo`, `cityTagStart`, `cityTagEnd`, `cityTagBoth`. Nothing here needs a plural form (`orderNewMany` is only used for 2 or more).

### New

| Key | English | Spanish | Where |
|---|---|---|---|
| `orderStateSuggested` | Cities are in the app's suggested order. Use the arrows to change it. | Las ciudades están en el orden que sugiere la app. Usa las flechas para cambiarlo. | Line under the summary in By city (controls showing, no manual order) |
| `orderStateYours` | Cities are in your order. | Las ciudades están en tu orden. | Same line with a manual order; also the setup line |
| `orderReset` | Reset to suggested order | Volver al orden sugerido | Text button beside the line |
| `orderResetDone` | Back to the suggested order. | Volviste al orden sugerido. | Undo line and status after Reset (with `tripUndo`) |
| `orderResetUndone` | Your city order is back. | Tu orden de ciudades volvió. | Status after Undo |
| `orderMoveUp` (names, i, n) | Move {names} up, {i} of {n} | Mover {names} hacia arriba, {i} de {n} | `aria-label` of the up arrow (icon only, no visible text) |
| `orderMoveDown` (names, i, n) | Move {names} down, {i} of {n} | Mover {names} hacia abajo, {i} de {n} | `aria-label` of the down arrow |
| `orderMovedUp` (names, i, n) | Moved {names} up. Now in position {i} of {n}. | Moviste {names} hacia arriba. Ahora está en la posición {i} de {n}. | Status after a move (`{i}` is the new position) |
| `orderMovedDown` (names, i, n) | Moved {names} down. Now in position {i} of {n}. | Moviste {names} hacia abajo. Ahora está en la posición {i} de {n}. | Same |
| `orderPlanKept` | Your days keep the old order until you plan them again. | Tus días mantienen el orden anterior hasta que los planifiques de nuevo. | Added to the move status the first time the plan falls behind |
| `orderCantUpStart` (city, pin) | {city} can't go above {pin}. It's your starting city. | {city} no puede ir antes de {pin}. Es tu ciudad de inicio. | Status when pressing the unavailable up arrow under the start |
| `orderCantDownEnd` (city, pin) | {city} can't go below {pin}. It's your ending city. | {city} no puede ir después de {pin}. Es tu ciudad de fin. | Status when pressing the unavailable down arrow above the end |
| `orderFirst` (city) | {city} is already first. | {city} ya es la primera. | Status, no start city, up arrow on the first row |
| `orderLast` (city) | {city} is already last. | {city} ya es la última. | Status, no end city, down arrow on the last row |
| `orderPinFirst` | Stays first. Change it in Edit trip. | Va al inicio. Cámbialo en Editar viaje. | Small text under the start row's header (only when arrows show) |
| `orderPinLast` | Stays last. Change it in Edit trip. | Va al final. Cámbialo en Editar viaje. | Same, end row |
| `orderWith` (main) | Moves with {main} | Se mueve con {main} | Small text on the other city blocks of a row |
| `orderNewOne` (city) | {city} was added to your city order. | Se añadió {city} a tu orden de ciudades. | Added to the add-stop or import status when one new row appears with a manual order |
| `orderNewMany` (n) | {n} new cities were added to your city order. Check it in By city. | Se añadieron {n} ciudades nuevas a tu orden de ciudades. Revísalo en Por ciudad. | Same, 2 or more |
| `planOrderChange` | Change order | Cambiar orden | Button after the setup line when the order is hers (opens By city) |
| `planOrderChangeLabel` | Change the order of cities | Cambiar el orden de las ciudades | `aria-label` of that button (starts with its visible words) |
| `tripCitiesKeepsOrder` | Your own city order is kept. The starting city goes first and the ending city last. | Se mantiene tu orden de ciudades. La ciudad de inicio va primero y la de fin al final. | Edit trip sheet, under the selects, only when the trip has a manual order |
| `legLongTitle` | Long travel day, check train times | Día de viaje largo, revisa los horarios de tren | Heading of the note, in By city and in the day plan |
| `legLongDetail` (from, to, km) | {from} to {to} · about {km} km in a straight line. | De {from} a {to} · unos {km} km en línea recta. | Second line of the note |
| `legLongLink` | Check routes on Google Maps | Ver rutas en Google Maps | Link (transit directions, new tab) |
| `legLongLinkNamed` (from, to) | Check routes on Google Maps, {from} to {to} (opens in a new tab) | Ver rutas en Google Maps, de {from} a {to} (se abre en una pestaña nueva) | `aria-label` of that link |

### Changed

| Key | Now | Becomes (en) | Becomes (es) | Why |
|---|---|---|---|---|
| `planStale` | Your days don't follow your starting and ending cities yet. Plan the days again to fix that. Fixed times stay on their days. | Your days don't follow your city order yet. Plan the days again to fix that. Fixed times stay on their days. | Tus días aún no siguen el orden de tus ciudades. Planifica los días de nuevo para arreglarlo. Las horas fijas se quedan en sus días. | One notice for start, end and a hand-made order |

Notes:
- The setup line is joined from existing parts: "Starts in Milano. Ends in Roma." then `orderStateYours` (in place of `planAppPicks`
  when the order is hers), then **Change order** (`planOrderChange`). `planRoundTrip` shows only without a manual order.
- Spanish "arriba / abajo" follow the app's "Mover"; "posición" is used (not "lugar", which means a place here).
- "Check train times" is the owner's wording. The link says "routes" because transit may be a bus or a ferry elsewhere.
- No exclamation marks, no blame. Each status says what happened; the move buttons and the Reset button say what they do.
