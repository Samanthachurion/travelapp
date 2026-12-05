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
| `hotelAdd` | Add hotel | Añadir hotel | Button (v1 wording; a rented home also works if the lookup finds it) |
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
