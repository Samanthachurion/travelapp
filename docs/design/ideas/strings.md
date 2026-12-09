# Ideas: interface words (English and Spanish)

By Wren, 2026-12-09. For `i18n.js`, in both language tables. Keys start with `ideas`. Spanish uses "tú", «guillemets» for
names, and the app's existing words: parada, Añadir, Deshacer. Place names, reasons and descriptions from Wikimedia and her
stop names go through `esc()` where they are put into the page. A value in `{braces}` is a parameter.

Existing keys to reuse, not copy: `tripUndo` (Undo / Deshacer), `stopAdded` (`Added "{name}" in {city}.`), `addPlace`
(Add a place / Añadir un lugar), `stopsCount`. Spanish `stopAdded` is not in the file today; use
`Añadido «{name}» en {city}.` and add it.

## 1. Interests

| Key | English | Spanish |
|---|---|---|
| `ideasPickTitle` | What do you like to see? | ¿Qué te gusta ver? |
| `ideasPickBody` | Pick a few and we'll show those first. The best-known places always show. | Elige algunos y los mostraremos primero. Los lugares más conocidos siempre aparecen. |
| `ideasPickGroup` (group label) | Interests | Intereses |
| `ideasPickNone` | Nothing picked. You'll see the best-known places. | No elegiste nada. Verás los lugares más conocidos. |
| `ideasPickCount` | `n === 1 ? "1 picked" : "{n} picked"` | `n === 1 ? "1 elegido" : "{n} elegidos"` |
| `ideasSkip` | Skip | Omitir |
| `ideasDone` | Done | Listo |
| `ideasSheetTitle` (sheet) | Your interests | Tus intereses |
| `ideasSheetNote` (sheet, under the chips) | Saved for this trip only. | Se guarda solo para este viaje. |
| (Cancel in the sheet) | reuse the app's Cancel | reuse the app's Cancelar |
| `ideasBarSome` | Interests: {list} | Intereses: {list} |
| `ideasBarMore` | Interests: {a}, {b} and {k} more | Intereses: {a}, {b} y {k} más |
| `ideasBarNone` | Showing the best-known places | Mostrando los lugares más conocidos |
| `ideasChange` | Change | Cambiar |
| `ideasChangeLabel` | Change interests | Cambiar intereses |
| `ideasPick` (link when none) | Pick interests | Elegir intereses |

The bar lists up to 2 names, then "and {k} more". `{list}` is the names joined with ", " (Spanish: ", " and " y " before the last).

### The 11 interests

`Chip` is the picker name (Chiara). `Type` is the short word on the card's type line.

| Key | Chip, English | Chip, Spanish | Type, English | Type, Spanish |
|---|---|---|---|---|
| `history` | History and ancient sites | Historia y sitios antiguos | Historic site | Sitio histórico |
| `art` | Museums and art | Museos y arte | Museum | Museo |
| `churches` | Churches and cathedrals | Iglesias y catedrales | Church | Iglesia |
| `castles` | Castles, palaces and fortresses | Castillos, palacios y fortalezas | Castle or palace | Castillo o palacio |
| `squares` | Squares, fountains and bridges | Plazas, fuentes y puentes | Square or fountain | Plaza o fuente |
| `parks` | Parks and gardens | Parques y jardines | Park or garden | Parque o jardín |
| `nature` | Nature and views | Naturaleza y miradores | Nature | Naturaleza |
| `stage` | Theatre, opera and music | Teatro, ópera y música | Theatre or music | Teatro o música |
| `towers` | Towers and skyscrapers | Torres y rascacielos | Tower | Torre |
| `quarters` | Neighbourhoods and markets | Barrios y mercados | Neighbourhood or market | Barrio o mercado |
| `kids` | Fun with kids | Planes con niños | With kids | Con niños |

Keys: `ideasInt_{key}` for the chip, `ideasType_{key}` for the type. A place with no matching interest shows no type word, only
the visit time. (Chiara's spec says the type is the interest's name. I shortened it so the line fits one row at 390 px.)

## 2. The block

| Key | English | Spanish |
|---|---|---|
| `ideasHeading` | Ideas for {city} | Ideas para {city} |
| `ideasSub` | Near your stops and across the city | Cerca de tus paradas y por toda la ciudad |
| `ideasAboutMin` | About {m} min | Aprox. {m} min |
| `ideasAboutH` | About {h} h | Aprox. {h} h |
| `ideasTypeTime` | {type} · {time} (joined by code, with " · ") | {type} · {time} |
| `ideasWhyUnesco` | UNESCO World Heritage site | Patrimonio de la Humanidad |
| `ideasWhyNear` | About {m} m from {stop} | A unos {m} m de {stop} |
| `ideasWhyFamous` | One of the best-known places in {city} | De los lugares más conocidos de {city} |
| `ideasWhyInterest` | Matches your interest: {interest} | Encaja con tu interés: {interest} |
| `ideasBook` | Book ahead | Reservar con tiempo |
| `ideasBookLink` | Official site ↗ | Sitio oficial ↗ |
| `ideasWiki` | Read on Wikipedia ↗ | Leer en Wikipedia ↗ |
| `ideasMore` | Show more | Ver más |
| `ideasMoreLabel` | Show more ideas for {city} | Ver más ideas para {city} |
| `ideasAdd` | Add | Añadir |
| `ideasAddLabel` | Add {name} to {city} | Añadir {name} a {city} |
| `ideasAdding` | Adding… | Añadiendo… |
| `ideasNo` | Not for me | No me interesa |
| `ideasNoLabel` | Not for me, {name} | No me interesa, {name} |
| `ideasHiddenLink` | Hidden ideas ({n}) | Ideas ocultas ({n}) |
| `ideasHiddenLabel` | Hidden ideas, {n} | Ideas ocultas, {n} |
| `ideasBringBack` | Bring back | Volver a mostrar |
| `ideasBringBackLabel` | Bring back {name} | Volver a mostrar {name} |

Times: round to 30 min; 30 min is "About 30 min", 60 is "About 1 h", 90 is "About 1.5 h" (Spanish "Aprox. 1,5 h"), 120 is "About 2 h".
Distances in the reason line are rounded to 50 m and use no thousands separator (the idea is within 500 m).

## 3. Messages and what screen readers hear

`Toast` = the bottom toast with **Undo**. `Say` = `say()` into the polite `#pageStatus`.

| Key | Where | English | Spanish |
|---|---|---|---|
| `stopAdded` | Toast after Add | Added "{name}" in {city}. | Añadido «{name}» en {city}. |
| `ideasAddedSay` | Say after Add | Added "{name}" in {city}, stop {n} of {total}. | Añadido «{name}» en {city}, parada {n} de {total}. |
| `ideasAddUndone` | Say, toast Undo | Removed "{name}". It's back in the ideas. | Quitado «{name}». Vuelve a estar en las ideas. |
| `ideasHiddenToast` | Toast after Not for me | Hidden "{name}". | Ocultado «{name}». |
| `ideasHiddenSay` | Say | Hidden "{name}". Undo is in the message at the bottom. | Ocultado «{name}». Deshacer está en el mensaje de abajo. |
| `ideasHiddenUndone` | Say after Undo | Brought back "{name}". | «{name}» vuelve a mostrarse. |
| `ideasBroughtBack` | Say after Bring back | "{name}" is back in Ideas for {city}. | «{name}» vuelve a estar en Ideas para {city}. |
| `ideasShownSay` | Say after Show more | Showing {n} of {total} ideas for {city}. | Mostrando {n} de {total} ideas para {city}. |
| `ideasSavedSay` | Say after Done | Interests saved. Ideas updated. | Intereses guardados. Ideas actualizadas. |
| `ideasSkippedSay` | Say after Skip | Skipped. Showing the best-known places. | Omitido. Mostrando los lugares más conocidos. |
| `ideasLoadingSay` | Say, only when she asked | Finding ideas for {city}… | Buscando ideas para {city}… |
| `ideasLoadedSay` | Say after Try again | {n} ideas for {city}. | {n} ideas para {city}. |
| `ideasAddFail` | Under the card | Couldn't add {name}. Try again. | No se pudo añadir {name}. Inténtalo de nuevo. |
| `ideasAddOffline` | Under the card | You're offline. Connect to add {name}. | Sin conexión. Conéctate para añadir {name}. |

`ideasLoadedSay` for 1: "1 idea for {city}." / "1 idea para {city}." (use a plural function like `stopsCount`).

## 4. States

| Key | English | Spanish |
|---|---|---|
| `ideasLoading` (a visually hidden line inside the busy block) | Finding ideas for {city}… | Buscando ideas para {city}… |
| `ideasStaleFail` | Couldn't update. Showing ideas saved on {date}. | No se pudo actualizar. Mostrando ideas guardadas el {date}. |
| `ideasOfflineCached` | You're offline. Showing ideas saved on this phone. | Sin conexión. Mostrando ideas guardadas en este teléfono. |
| `ideasOfflineNone` | You're offline. Connect to see ideas for {city}. | Sin conexión. Conéctate para ver ideas para {city}. |
| `ideasFailed` | Couldn't load ideas for {city}. | No se pudieron cargar las ideas para {city}. |
| `ideasBusy` | Ideas are busy right now. Try again in a minute. | Las ideas están ocupadas ahora. Inténtalo de nuevo en un minuto. |
| `ideasRetry` | Try again | Reintentar |
| `ideasRetryLabel` | Try again, ideas for {city} | Reintentar, ideas para {city} |
| `ideasAllDone` | That's every idea for {city}. Know another place? Use Add a place. | Esas son todas las ideas para {city}. ¿Conoces otro lugar? Usa Añadir un lugar. |
| `ideasNone` | Nothing to suggest in {city} right now. | No hay nada que sugerir en {city} por ahora. |

`{date}` is the app's short date in the current language ("Nov 20" / "20 nov"). "Add a place" and "Añadir un lugar" must be the
text of the existing `addPlace` key; read it from there, so the two never drift apart.

## 5. The credit (bottom of the page, small, same style as the photos note)

| Key | English | Spanish |
|---|---|---|
| `ideasCredit` | Ideas from Wikipedia and Wikidata | Ideas de Wikipedia y Wikidata |

## 6. Book-ahead lines (the opened card)

Wording only. The facts are Chiara's (`travel.md`, section 4) and keyed by Wikidata id; the table is extended later. Two lines are
kept shorter than her source because she could not confirm the detail (Borghese sales window, Dome rules). Cut them back to the
checked facts when the table is checked. Colosseum is Q10285 (Marco's live check). The other ids come with the table.

| Place | English | Spanish |
|---|---|---|
| Colosseum | Timed slot required. Tickets go on sale 30 days ahead. Arrive 15 minutes early. | Entrada con hora obligatoria. Las entradas salen a la venta 30 días antes. Llega 15 minutos antes. |
| Vatican Museums | Book skip-the-line tickets. Closed Sundays except the last of the month. | Reserva entradas sin cola. Cerrado los domingos, salvo el último del mes. |
| Uffizi | Book online. Closed Mondays. | Reserva en línea. Cerrado los lunes. |
| Tower of Pisa | Timed tickets. Climbing has a minimum age. | Entradas con hora. Hay una edad mínima para subir. |
| Galleria Borghese | Reservation required, even when entry is free. Visits last about 2 hours. | Reserva obligatoria, incluso si la entrada es gratuita. Las visitas duran unas 2 horas. |
| Brunelleschi's Dome | Timed entry. 463 steps, no lift. (Check before shipping.) | Entrada con hora. 463 escalones, sin ascensor. (Revisar antes de publicar.) |
| Galleria dell'Accademia | Book a timed entry. | Reserva una entrada con hora. |
