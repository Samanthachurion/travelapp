# Budget: every string, English and Spanish

By Wren, 2026-12-07. Goes with `ux.md`. Add to `i18n.js` in `en` and `es`. Keys start with `bud`. Values in braces are
passed in. "One / other" means a plural function like `stopsCount`. Spanish uses tú, "viaje" and "parada" as the rest of the
app. Spanish quotes are «». No dashes in any string. The one hyphen, in "Mid-range", is part of the word (see ux.md,
section 12). Amounts, dates and currency names are built with `Intl` in the app language and passed in as text; they are
not written here. "Estimate" in Spanish is "Estimación" and "about" is "unos".

Reuse, don't duplicate: `tripSave` (Save), `tripCancel` (Cancel), `tripUndo` (Undo), `tripTryAgain` (Try again),
`planAddDates` (Add dates), `footerNewTab` ((opens in a new tab)).

## 1. The view and the first run

| Key | English | Spanish |
|---|---|---|
| `viewBudget` | Budget | Presupuesto |
| `budTitle` | Budget | Presupuesto |
| `budEmptyTitle` | Nothing to budget yet | Aún no hay nada que presupuestar |
| `budEmpty` | Add some places and the app will estimate what the trip may cost. | Añade algunos lugares y la app calculará cuánto puede costar el viaje. |
| `budAddPlace` | Add a place | Añadir un lugar |
| `budAskTitle` | Plan your budget | Planifica tu presupuesto |
| `budAskIntro` | A few questions so the app can estimate your costs. You can change them any time. | Unas preguntas para que la app estime tus gastos. Puedes cambiarlas cuando quieras. |
| `budTravelers` | How many travelers? | ¿Cuántas personas viajan? |
| `budTravelersFewer` | Fewer travelers | Menos viajeros |
| `budTravelersMore` | More travelers | Más viajeros |
| `budRooms` | How many hotel rooms? | ¿Cuántas habitaciones de hotel? |
| `budRoomsFewer` | Fewer rooms | Menos habitaciones |
| `budRoomsMore` | More rooms | Más habitaciones |
| `budRoomsHint` | We suggest one room for every two travelers. | Sugerimos una habitación por cada dos viajeros. |
| `budStyle` | Travel style | Estilo de viaje |
| `budStyleBudget` | Budget | Económico |
| `budStyleBudgetHint` | Hostels and simple hotels, casual meals, buses and metro. | Hostales y hoteles sencillos, comidas informales, autobuses y metro. |
| `budStyleMid` | Mid-range | Intermedio |
| `budStyleMidHint` | Three star hotels, restaurant meals, a taxi now and then. | Hoteles de tres estrellas, comidas en restaurantes, algún taxi. |
| `budStyleComfort` | Comfort | Confort |
| `budStyleComfortHint` | Four star hotels, nice restaurants, taxis when handy. | Hoteles de cuatro estrellas, buenos restaurantes, taxis cuando conviene. |
| `budHomeCurrency` | Your home currency | Tu moneda |
| `budHomeHelp` | Amounts also show in this currency. | Los importes también se muestran en esta moneda. |
| `budShow` | Show my budget | Ver mi presupuesto |
| `budReady` `({amount, n})` | Budget ready. {amount} for {n} travelers. (one: "...for 1 traveler.") | Presupuesto listo. {amount} para {n} viajeros. (one: "...para 1 viajero.") |
| `budErrTravelers` | Enter a number from 1 to 20. | Escribe un número del 1 al 20. |
| `budErrRooms` `({n})` | Enter a number from 1 to {n}. | Escribe un número del 1 al {n}. |

## 2. The setup line and the details sheet

| Key | English | Spanish |
|---|---|---|
| `budSetupLine` `({travelers, rooms, style})` | {travelers} travelers · {rooms} rooms · {style} (one: "1 traveler", "1 room") | {travelers} viajeros · {rooms} habitaciones · {style} (one: "1 viajero", "1 habitación") |
| `budChange` | Change | Cambiar |
| `budChangeNamed` `({what})` | Change {what} | Cambiar {what} |
| `budDetailsTitle` | Travelers and style | Viajeros y estilo |
| `budSaved` `({n})` | Budget updated for {n} travelers. (one: "...for 1 traveler.") | Presupuesto actualizado para {n} viajeros. (one: "...para 1 viajero.") |
| `budStyleSaved` `({style})` | Budget updated. Style: {style}. | Presupuesto actualizado. Estilo: {style}. |
| `budHomeSaved` `({currency})` | Home currency is now {currency}. | Tu moneda ahora es {currency}. |
| `budNoDates` | No dates yet, so nights and days are a guess from your places. Add dates for a closer number. | Aún no hay fechas, así que las noches y los días son una suposición según tus lugares. Añade fechas para un cálculo más cercano. |

(`{what}` for `budChangeNamed` is the setup line text, used as the button's accessible name: "Change 2 travelers, 1 room, Mid-range".)

## 3. The total card

| Key | English | Spanish |
|---|---|---|
| `budTotalEstimated` `({n})` | Estimated total, {n} travelers (one: "..., 1 traveler") | Total estimado, {n} viajeros (one: "..., 1 viajero") |
| `budTotalYours` `({n})` | Your total, {n} travelers (one: "..., 1 traveler") | Tu total, {n} viajeros (one: "..., 1 viajero") |
| `budAbout` `({amount})` | about {amount} | unos {amount} |
| `budRange` `({low, high})` | Likely range: {low} to {high} | Rango probable: de {low} a {high} |
| `budPerPerson` | Per person | Por persona |
| `budPerDay` `({amount})` | About {amount} a day | Unos {amount} al día |
| `budYourPrices` `({n, of})` | Your prices: {n} of {of} lines (one: "...of 1 line") | Tus precios: {n} de {of} líneas (one: "...de 1 línea") |
| `budLeftOut` `({n})` | The total leaves out {n} lines with no price. (one: "...leaves out 1 line with no price.") | El total no incluye {n} líneas sin precio. (one: "...no incluye 1 línea sin precio.") |
| `budCategoriesTitle` | By category | Por categoría |
| `budCatStay` | Hotels | Hoteles |
| `budCatTransport` | Trains and transport | Trenes y transporte |
| `budCatTickets` | Tickets | Entradas |
| `budCatFood` | Food | Comida |
| `budCatOther` | Other | Otros |
| `budNotIncluded` | Flights and insurance aren't included. Add them under Other costs. | Los vuelos y el seguro no están incluidos. Añádelos en Otros gastos. |

## 4. The lines

| Key | English | Spanish |
|---|---|---|
| `budCityHead` `({city, total})` | {city} · {total} | {city} · {total} |
| `budLineStay` `({city})` | Hotel in {city} | Hotel en {city} |
| `budStayAt` `({name})` | At {name} | En {name} |
| `budNoHotel` | No hotel chosen yet | Aún no hay hotel |
| `budStayQty` `({nights, rooms})` | {nights} nights, {rooms} rooms (one: "1 night", "1 room") | {nights} noches, {rooms} habitaciones (one: "1 noche", "1 habitación") |
| `budStayQtyGuess` `({nights, rooms})` | about {nights} nights, {rooms} rooms (one: "about 1 night", "1 room") | unas {nights} noches, {rooms} habitaciones (one: "una noche", "1 habitación") |
| `budPerNightRoom` `({amount})` | {amount} a night per room | {amount} por noche y habitación |
| `budLineFood` `({city})` | Food in {city} | Comida en {city} |
| `budLineLocal` `({city})` | Getting around in {city} | Transporte en {city} |
| `budDaysQty` `({days, n})` | {days} days, {n} travelers (one: "1 day", "1 traveler") | {days} días, {n} viajeros (one: "1 día", "1 viajero") |
| `budDaysQtyGuess` `({days, n})` | about {days} days, {n} travelers (one: "about 1 day", "1 traveler") | unos {days} días, {n} viajeros (one: "un día", "1 viajero") |
| `budPerPersonDay` `({amount})` | {amount} per person a day | {amount} por persona al día |
| `budTicketQty` `({n})` | {n} tickets (one: "1 ticket") | {n} entradas (one: "1 entrada") |
| `budPerPersonOne` `({amount})` | {amount} per person | {amount} por persona |
| `budLegName` `({from, to})` | {from} to {to} | De {from} a {to} |
| `budLegDetail` `({km, n})` | About {km} km, {n} travelers (one: "1 traveler") | Unos {km} km, {n} viajeros (one: "1 viajero") |
| `budLegFlight` | Probably a flight. Not included. | Probablemente un vuelo. No incluido. |
| `budBetween` | Between cities | Entre ciudades |
| `budFreeGroup` `({n})` | {n} places with free or unknown entry (one: "1 place") | {n} lugares con entrada gratis o sin dato (one: "1 lugar") |
| `budFreeEntry` | Free or unknown entry | Entrada gratis o sin dato |
| `budOtherHead` | Other costs | Otros gastos |
| `budOtherHelp` | Flights, insurance, a SIM card, gifts. Add anything the lines above don't cover. | Vuelos, seguro, una tarjeta SIM, regalos. Añade lo que no cubran las líneas de arriba. |
| `budOtherNone` | No other costs yet. | Aún no hay otros gastos. |
| `budWholeGroup` `({amount})` | {amount} for the whole group | {amount} para todo el grupo |
| `budAddOther` | Add a cost | Añadir un gasto |
| `budEstimate` | Estimate | Estimación |
| `budYourPrice` | Your price | Tu precio |
| `budNoEstimate` | No estimate yet. Add your price. | Aún no hay estimación. Añade tu precio. |
| `budEdit` | Edit | Editar |
| `budEditNamed` `({name})` | Edit {name} | Editar {name} |
| `budAddPrice` | Add price | Añadir precio |
| `budAddPriceNamed` `({name})` | Add price for {name} | Añadir precio para {name} |
| `budFootnote` | Estimates are averages for the country and your travel style. Prices change with the season and the day. Check before you book. | Las estimaciones son promedios del país y de tu estilo de viaje. Los precios cambian con la temporada y el día. Compruébalos antes de reservar. |

Read aloud, the amount twin (visually hidden) is built from `Intl` with `currencyDisplay: "name"`. The sentence for a line is
name, detail, "about" or nothing plus the unit price, the tag, then the totals.

## 5. The edit sheet

| Key | English | Spanish |
|---|---|---|
| `budEstimateIs` `({text})` | The estimate is {text}. | La estimación es {text}. |
| `budBasis` `({country, level, style})` | Based on typical prices in {country} ({level}), {style}. | Basado en precios típicos de {country} ({level}), {style}. |
| `budBasisWorld` | World average, not specific to this country. | Promedio mundial, no específico de este país. |
| `budLevel1` | very low | muy bajos |
| `budLevel2` | low | bajos |
| `budLevel3` | medium | medios |
| `budLevel4` | high | altos |
| `budLevel5` | very high | muy altos |
| `budCityTax` `({amount})` | Includes about {amount} a person a night in city tax. | Incluye unos {amount} por persona y noche de tasa turística. |
| `budTaxMayApply` | A local tax may apply. You pay it at the hotel. | Puede haber una tasa local. Se paga en el hotel. |
| `budPriceNight` | Price per night for one room | Precio por noche de una habitación |
| `budPricePerson` | Price per person | Precio por persona |
| `budPricePersonDay` | Price per person per day | Precio por persona y día |
| `budPriceGroup` | Price for the whole group | Precio para todo el grupo |
| `budCurrency` | Currency | Moneda |
| `budNights` | Nights | Noches |
| `budDays` | Days | Días |
| `budPlanNights` `({n, city})` | Your plan has {n} nights in {city}. (one: "1 night") | Tu plan tiene {n} noches en {city}. (one: "1 noche") |
| `budPlanDays` `({n, city})` | Your plan has {n} days in {city}. (one: "1 day") | Tu plan tiene {n} días en {city}. (one: "1 día") |
| `budFreeStay` | Staying with friends or in a rented home? Enter 0. | ¿Te quedas con amigos o en una casa alquilada? Escribe 0. |
| `budTotalIs` `({total})` | Total: {total} | Total: {total} |
| `budOtherLabel` | What is it for? | ¿Para qué es? |
| `budOtherPlaceholder` | e.g. Flights | p. ej. Vuelos |
| `budOtherNew` | New cost | Nuevo gasto |
| `budUseEstimate` | Use the estimate | Usar la estimación |
| `budRemoveCost` | Remove this cost | Quitar este gasto |
| `budNoRateHere` | No exchange rate yet. Enter one to count this price in the total. | Aún no hay tipo de cambio. Escribe uno para sumar este precio al total. |
| `budErrPrice` | Enter a price, 0 or more. | Escribe un precio, 0 o más. |
| `budErrQty` | Enter a whole number from 0 to 60. | Escribe un número entero del 0 al 60. |
| `budErrLabel` | Say what it is for. | Di para qué es. |
| `budPriceSaved` `({name, total})` | Your price for {name} is saved. Trip total: {total}. | Tu precio para {name} está guardado. Total del viaje: {total}. |
| `budEstimateBack` `({name})` | {name} is back to the estimate. | {name} vuelve a la estimación. |
| `budCostAdded` `({name})` | Added {name}. | Añadido: {name}. |
| `budCostRemoved` `({name})` | Removed {name}. | Quitado: {name}. |
| `budCostRestored` `({name})` | Restored {name}. | Restaurado: {name}. |

## 6. Links out

Each has a short visible text and a longer accessible name that names the line and ends with `footerNewTab`.

| Key | English | Spanish |
|---|---|---|
| `budCheckHotels` | Check hotel prices | Ver precios de hoteles |
| `budCheckHotelsNamed` `({city})` | Check hotel prices in {city} (opens in a new tab) | Ver precios de hoteles en {city} (se abre en una pestaña nueva) |
| `budCheckTickets` | Check ticket prices | Ver precios de entradas |
| `budCheckTicketsNamed` `({name})` | Check ticket prices for {name} (opens in a new tab) | Ver precios de entradas para {name} (se abre en una pestaña nueva) |
| `budCheckTrains` | Check trains | Ver trenes |
| `budCheckTrainsNamed` `({from, to})` | Check trains from {from} to {to} (opens in a new tab) | Ver trenes de {from} a {to} (se abre en una pestaña nueva) |

## 7. The exchange rate

`{from}` and `{to}` are currency codes (EUR, USD). `{rate}` and `{date}` come from `Intl`. The rates come from Frankfurter v2,
which blends many central banks, so no string says "ECB" (orchestrator decision, 2026-12-07; keys renamed from `budRateUseEcb` and `budRateEcbBack`).

| Key | English | Spanish |
|---|---|---|
| `budRateLine` `({from, rate, to, date})` | 1 {from} = {rate} {to}. Rate of {date}. | 1 {from} = {rate} {to}. Tipo del {date}. |
| `budRateManual` `({from, rate, to})` | 1 {from} = {rate} {to}. Your rate. | 1 {from} = {rate} {to}. Tu tipo de cambio. |
| `budRateChange` | Change | Cambiar |
| `budRateChangeNamed` `({from, to})` | Change the exchange rate, {from} to {to} | Cambiar el tipo de cambio, de {from} a {to} |
| `budRateLoading` | Getting today's rate… | Buscando el tipo de cambio de hoy… |
| `budRateUpdated` `({from, rate, to})` | Rate updated: 1 {from} = {rate} {to}. | Tipo de cambio actualizado: 1 {from} = {rate} {to}. |
| `budRateStale` `({date})` | Couldn't update the rate. Using the rate of {date}. | No se pudo actualizar el tipo de cambio. Se usa el del {date}. |
| `budRateOffline` `({date})` | You're offline. Using the rate of {date}. | Sin conexión. Se usa el tipo de cambio del {date}. |
| `budRateNone` `({local})` | No exchange rate yet, so amounts show in US dollars. Enter a rate to see {local}. | Aún no hay tipo de cambio, así que los importes se muestran en dólares estadounidenses. Escribe uno para ver {local}. |
| `budRateNoneOffline` | You're offline and there's no exchange rate yet. Enter one by hand, or connect later. | Sin conexión y aún sin tipo de cambio. Escribe uno a mano o conéctate más tarde. |
| `budRateUnsupported` `({code})` | No rate is available for {code}. Enter one by hand. | No hay un tipo de cambio para {code}. Escríbelo a mano. |
| `budRateBusy` | The rate service is busy. Try again later. | El servicio de tipos de cambio está ocupado. Inténtalo más tarde. |
| `budRateNeedUsd` `({code})` | We have no saved rate for {code} yet. First enter how many {code} one US dollar buys. | Aún no hay un tipo guardado para {code}. Primero escribe cuántos {code} se compran con un dólar estadounidense. |
| `budRateEnter` | Enter a rate | Escribir un tipo de cambio |
| `budRateTitle` | Exchange rate | Tipo de cambio |
| `budRateLabel` `({from})` | 1 {from} equals | 1 {from} equivale a |
| `budRateHelp` | Use your bank's rate or the one you were quoted. We won't replace it until you choose. | Usa el tipo de tu banco o el que te dieron. No lo cambiaremos hasta que lo decidas. |
| `budRateUseLatest` | Use the latest rate | Usar el tipo más reciente |
| `budErrRate` | Enter a rate above 0. | Escribe un tipo de cambio mayor que 0. |
| `budRateSaved` `({from, rate, to})` | Using your rate: 1 {from} = {rate} {to}. | Se usa tu tipo de cambio: 1 {from} = {rate} {to}. |
| `budRateLatestBack` | Using the latest rate again. | Se usa de nuevo el tipo más reciente. |

## 8. Messages that already exist and are reused

| Key | Where | Note |
|---|---|---|
| `planAddDates` | "No dates" note button | Opens the Edit trip sheet, as in By day |
| `tripSave`, `tripCancel`, `tripUndo`, `tripTryAgain` | Sheets, toast, rate retry | |
| `footerNewTab` | Every link out | Appended to the accessible name |
| The existing "Couldn't save" banner (`tripSaveFailed`) | Storage full | No new text |
