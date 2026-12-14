// Trip Itinerary
// You add a place + address. Each stop is located on the map, grouped by city,
// and put in a "nearest next stop" order so the trip flows from place to place.

// Saved data lives in store.js (Store); the words shown live in i18n.js (t).

const COLORS = ["#009246", "#ce2b37", "#1f6feb", "#b8860b", "#8a3ffc", "#0f8b8d", "#d9480f", "#c2255c"];

let trip = null;      // the open trip (from Store.loadTrip), or null on the trips list
let stops = [];       // its stops: always the same array as trip.stops (use setStops to replace it)
let map, info, overlays = [], markerById = {};

const $ = (id) => document.getElementById(id);

// The map before any stop is added: the whole world
const WORLD_VIEW = { center: { lat: 25, lng: 0 }, zoom: 2 };

// ---------- Saving ----------
function setStops(list) { stops = list; if (trip) trip.stops = list; }

// Saves a trip's stops. On failure the stops stay on screen and a notice says changes may be lost.
function save(target = trip, list = stops) {
  const r = Store.saveStops(target, list);
  noteSave(r, target);
  return r;
}

// One name per city (Planner.unifyCities): "Rome" stops in a trip that says "Roma" become "Roma", with the plan's
// days and hotels, in one write. In memory always; saved when the trip can be saved. true if anything changed.
function unify(tr) {
  const u = Planner.unifyCities(tr, tr.stops);
  if (!u.changed) return false;
  const patch = {};
  for (const k of ["days", "stays", "startCity", "endCity", "cityOrder", "budget"]) if (k in u) patch[k] = tr[k] = u[k];
  tr.stops = u.stops;
  if (tr === trip) stops = tr.stops;
  if (!tr.readOnly) noteSave(Store.saveStops(tr, tr.stops, patch), tr);
  return true;
}

// The key in config.js wins; otherwise the one typed into the app.
// The site's own key (config.js) is never shown: visitors can't change it, so the key card stays hidden.
const SITE_KEY = (window.GOOGLE_MAPS_API_KEY || "").trim();
function getKey() {
  return SITE_KEY || Store.loadGoogleKey();
}

// ---------- Finding an address ----------
// stop.ticket (museum, church, monument, park) for the Budget, from the types the search already returned: no extra call.
const ticketPart = (ticket) => (ticket ? { ticket } : {});

async function geocode(address) {
  if (window.google?.maps?.Geocoder) {
    try { return await geocodeGoogle(address); } catch (e) { /* fall back below */ }
  }
  return geocodeOSM(address);
}

function geocodeGoogle(address) {
  return new Promise((resolve, reject) => {
    new google.maps.Geocoder().geocode(
      { address },
      (results, status) => {
        const r = results && results[0];
        if (status !== "OK" || !r || r.types.includes("country")) return reject(new Error(status));
        const part = (t) => r.address_components.find((c) => c.types.includes(t))?.long_name;
        const country = r.address_components.find((c) => c.types.includes("country"))?.short_name;
        const area = part("neighborhood") || part("sublocality_level_1") || part("sublocality");
        resolve({
          formatted: r.formatted_address,
          city: part("locality") || part("postal_town") || part("administrative_area_level_3") || part("administrative_area_level_2") || "Other",
          lat: r.geometry.location.lat(),
          lng: r.geometry.location.lng(),
          // saved with the stop: the place ID may be kept for good; the coordinates are looked up again after 30 days
          source: "google", located: Date.now(),
          ...(r.place_id && { placeId: r.place_id }), ...(country && { country }), ...(area && { area }),
          ...ticketPart(Budget.ticketFromTypes(r.types)),
        });
      }
    );
  });
}

// Free OpenStreetMap lookup, used when there's no Google key (or Geocoding API is off)
async function geocodeOSM(address) {
  const url = "https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&extratags=1&limit=1&q=" + encodeURIComponent(address);
  const res = await fetch(url, { headers: { "Accept-Language": navigator.language || "en" } });
  const [r] = await res.json();
  if (!r) throw new Error("not found");
  const a = r.address || {};
  return {
    formatted: r.display_name,
    city: a.city || a.town || a.village || a.municipality || a.county || "Other",
    lat: +r.lat,
    lng: +r.lon,
    source: "osm", located: Date.now(),
    ...(a.country_code && { country: String(a.country_code).toUpperCase() }),
    ...((a.suburb || a.neighbourhood || a.quarter || a.city_district) && { area: a.suburb || a.neighbourhood || a.quarter || a.city_district }),
    ...(r.extratags?.opening_hours && { osmHours: String(r.extratags.opening_hours) }),
    ...ticketPart(Budget.ticketFromOsm(r.class, r.type)),
  };
}

// ---------- Organizing ----------
function km(a, b) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Start from the first item, then keep going to the closest one not visited yet
function nearestOrder(items) {
  if (items.length < 3) return items.slice();
  const left = items.slice(1), out = [items[0]];
  while (left.length) {
    const last = out[out.length - 1];
    let best = 0;
    left.forEach((p, i) => { if (km(last, p) < km(last, left[best])) best = i; });
    out.push(left.splice(best, 1)[0]);
  }
  return out;
}

// Group stops by city (one city under two names, Roma and Rome, is one group: Planner.sameCityGroups),
// order the cities (her own order when she made one, else from the trip's start city to its end city, as the plan does),
// then order the stops inside each city
function organize(list = stops, tr = trip) {
  const own = tr && tr.stops === list ? tr : null;
  const groups = Planner.sameCityGroups(list, own).map(({ city, stops, lat, lng }) => ({ city, stops, lat, lng }));
  const route = own && (own.startCity || own.endCity || hasOrder(own)) ? Planner.cityOrder(own, list) : [];
  const order = route.some((g) => g.start || g.end) || (own && hasOrder(own)) ? route.flatMap((g) => g.cities) : null;
  const rank = (g) => (order.includes(g.city) ? order.indexOf(g.city) : Infinity);
  const ordered = order ? [...groups].sort((a, b) => rank(a) - rank(b)) : nearestOrder(groups);

  return ordered.map((g, i) => ({
    ...g,
    color: COLORS[i % COLORS.length],
    stops: nearestOrder(g.stops),
  }));
}

function directionsLink(list) {
  const ll = (s) => `${s.lat},${s.lng}`;
  if (list.length === 1) return `https://www.google.com/maps/search/?api=1&query=${ll(list[0])}`;
  const mid = list.slice(1, -1).map(ll).join("|");
  return `https://www.google.com/maps/dir/?api=1&travelmode=walking&origin=${ll(list[0])}&destination=${ll(list[list.length - 1])}` +
    (mid ? `&waypoints=${encodeURIComponent(mid)}` : "");
}

// ---------- Drawing the list ----------
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtKm = (d) => (d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(1)} km`);

// "Mar 3 to Mar 16 · 14 days · 59 places" when the trip has dates, else "59 stops in 7 cities"
function summaryText(groups) {
  const dates = tripDateList();
  if (!dates.length) return stops.length ? t("tripSummary", { stops: stops.length, cities: groups.length }) : "";
  const parts = [t("datesFromTo", { from: shortDate(dates[0]), to: shortDate(dates[dates.length - 1]) }), t("tripDaysCount", { n: dates.length })];
  if (stops.length) parts.push(t("placesCount", { n: stops.length }));
  return parts.join(" · ");
}

function render() { renderView(); syncIdeasNote(); queueTop(); $("shareTripBtn").hidden = !stops.length; }
function renderView() {
  if (!trip) return;
  const groups = organize();
  $("summary").textContent = summaryText(groups);
  renderSwitch();
  renderTips();
  const byDay = view === "day", byBudget = view === "budget", byTodo = view === "todo", noMap = byBudget || byTodo;
  $("groups").hidden = byDay || noMap;
  $("dayArea").hidden = !byDay;
  $("budgetArea").hidden = !byBudget;
  $("todoArea").hidden = !byTodo;
  if (!byTodo) $("todoBody").innerHTML = "";
  $("mapWrap").hidden = noMap;                                      // no map in Budget (owner, 2026-12-09) or To do
  $("add").hidden = noMap; $("importBox").hidden = noMap;           // nor Add a stop / Import a list (owner, 2026-12-11)
  document.querySelector(".layout")?.classList.toggle("noMap", noMap);
  if (byDay) { $("groups").innerHTML = ""; $("budgetBody").innerHTML = ""; return renderDays(groups); }     // the other views are emptied so ids stay unique
  $("hotelHolder").append($("hotelBox"));
  $("dayBody").innerHTML = "";
  if (byTodo) { $("groups").innerHTML = ""; $("budgetBody").innerHTML = ""; return Todo.render(trip); }   // todo.js
  if (byBudget) { $("groups").innerHTML = ""; renderBudget(); return; }    // the map is hidden here; it is drawn again on leaving Budget
  $("budgetBody").innerHTML = "";
  renderCity(groups);
  drawMap(groups, { restart: true });       // pins numbered from 1 in each city, as in the list
}

// By city: today's list. With two or more rows she can move, each row's first city header has up and down arrows (ux.md E3).
function renderCity(groups) {
  const box = $("groups");
  if (!stops.length) {
    box.innerHTML = `<p class="empty">${esc(t("emptyTrip"))}</p><p class="sub">${esc(t("emptyTripHint"))}</p>`;
  } else {
    let n = 0;
    suggCompute("city");
    const top = suggSummaryHtml() + suggMoreHtml() + (undoReady() ? `<div class="dayTools">${undoLastHtml()}</div>` : "");
    const o = orderInfo(), legs = Planner.longLegs(trip, stops), seen = new Set();
    readTickets();
    ideaGroups = new Map(groups.map((g) => [g.city, g]));
    box.innerHTML = orderLineHtml(o) + top + interestsHtml() + groups.map((g, gi) => {
      const row = o.rows.find((r) => r.cities.includes(g.city)), first = !!row && !seen.has(row);
      if (row) seen.add(row);
      const nextRow = groups[gi + 1] && o.rows.find((r) => r.cities.includes(groups[gi + 1].city));
      const leg = row && nextRow && nextRow !== row ? legs.find((l) => l.from === row.city && l.to === nextRow.city) : null;
      const timed = g.stops.some((x) => TIME_RE.test(x.time));      // a time column only where a stop has a fixed time
      const tag = o.on && row && (row.start || row.end) && first
        ? `<span class="cityTag">${esc(t(row.start && row.end ? "cityTagBoth" : row.start ? "cityTagStart" : "cityTagEnd"))}</span>` : "";
      return `
      <div class="group" data-follow="${esc(g.city)}" data-ids="${esc(g.stops.map((x) => x.id).join(" "))}">
        <div class="groupHead${o.on ? " ordered" : ""}">
          <div class="cityHead"><div class="cityName" data-city="${esc(g.city)}" tabindex="-1"><span class="dot" style="background:${g.color}"></span>${esc(g.city)}</div>${tag}</div>
          ${o.on && first && !row.start && !row.end ? orderBtnsHtml(o, row) : ""}
          <a class="go" href="${directionsLink(g.stops)}" target="_blank" rel="noopener">${esc(t("openInGoogleMaps"))}</a>
        </div>
        ${o.on && row ? orderNoteHtml(row, first) : ""}
        <div class="stopsCard">
          <ol class="stops">
            ${g.stops.map((s, i) => {
              n = i + 1;                          // each city starts at 1, like its map pins
              const hop = i > 0 ? `<li class="hop">↓ ${fmtKm(km(g.stops[i - 1], s))}</li>` : "";
              return hop + rowHtml(s, { num: n, showTime: timed, alerts: alertsHtml(dupCardHtml(s)) });
            }).join("")}
          </ol>
          ${cardFootHtml(g.stops, false)}
        </div>
        ${ideasBlockHtml(g)}
      </div>${leg ? legHtml(leg) : ""}`;
    }).join("");
    watchPhotos();
    watchIdeas();
    watchMapFollow();
  }
}

// ---------- City order by hand, and the long-leg note (ux.md Part E) ----------
// A row is the planner's unit: cities that share days (Firenze + Pisa). Her order is trip.cityOrder, the main city of each row.
const hasOrder = (tr) => !!tr && Array.isArray(tr.cityOrder) && tr.cityOrder.length > 0;
let orderUndo = null, orderTimer = 0, legsNow = [];    // orderUndo: { tripId, old } for the 8 s Undo after Reset

// The rows, and whether she can move any: two or more rows that are not the start or the end. Otherwise no controls.
function orderInfo() {
  const rows = Planner.cityOrder(trip, stops), movable = rows.filter((r) => !r.start && !r.end).length;
  return { rows, movable, on: !trip.readOnly && movable >= 2 };
}
const orderUndoLive = () => (orderUndo && trip && orderUndo.tripId === trip.id && !hasOrder(trip) ? orderUndo : null);

// One status line for screen readers (#pageStatus). The same sentence twice in a row still gets read out.
function say(text) {
  const el = $("pageStatus");
  el.textContent = el.textContent === text ? text + "\u00a0" : text;
}

// ---------- Tips: one small card per place, until "Got it" (decisions.md 2026-12-11 "First-use tips") ----------
// The ids are in Store.TIPS. "trips" shows on My trips (under Create your first trip with no trips, above the list once there are some); "city", "day", "budget" and "todo" show on the trip page for
// the view on screen. "Got it" is saved on this device only (Store.saveTipSeen); "Show tips again" in the footer clears it.
function tipHtml(id, text = id) {                    // text: which words to show ("tripsHave" is the My trips tip once trips exist)
  return `<span class="ico ico-tip" aria-hidden="true"></span>
    <div class="tipText">
      <p class="tipTitle" id="tipH_${esc(id)}">${esc(t("tipTitle_" + text))}</p>
      <p class="tipBody">${esc(t("tipBody_" + text))}</p>
      <div class="tipActions">
        <button type="button" class="btnSecondary" data-tip-ok="${esc(id)}">${esc(t("tripsGotIt"))}</button>
        <a class="tipMore" href="how-it-works.html">${esc(t("navHowItWorks"))}</a>
      </div>
    </div>`;
}
function setTip(el, id, text = id) {
  const on = !!id && !Store.loadTipsSeen().includes(id);
  const now = on ? text : "";
  if ((el.dataset.tip || "") === now) return;          // already showing this one: leave it (and its focus) alone
  el.dataset.tip = now;
  el.hidden = !on;
  el.innerHTML = on ? tipHtml(id, text) : "";
  if (on) el.setAttribute("aria-labelledby", "tipH_" + id); else el.removeAttribute("aria-labelledby");
}
function renderTips(trips = Store.listTrips()) {
  const el = $("tipTrips"), have = trips.length > 0;
  const after = have ? $("tripList").previousElementSibling : $("tripsEmpty");   // with trips, above the list so it isn't lost under a long one
  if (el.previousElementSibling !== after && el !== after) after.after(el);      // move only when needed (moving drops focus)
  setTip(el, current === "tripsView" ? "trips" : "", have ? "tripsHave" : "trips");
  setTip($("tipTrip"), trip && !trip.readOnly ? { city: "city", day: "day", budget: "budget", todo: "todo" }[view] : "");
}
document.addEventListener("click", (e) => {
  const ok = e.target.closest?.("[data-tip-ok]");
  if (!ok) return;
  Store.saveTipSeen(ok.dataset.tipOk);
  renderTips();
  (ok.dataset.tipOk === "trips" ? (Store.listTrips().length ? $("newTripBtn") : $("createFirstBtn")) : $("yourTripTitle")).focus();     // the card is gone: land on the next thing
  say(t("tipHiddenSay"));
});
$("showTipsBtn").addEventListener("click", () => {
  Store.resetTips();
  for (const id of ["tipTrips", "tipTrip"]) $(id).dataset.tip = "";
  renderTips();
  $("tipsMsg").textContent = t("tipsBackSay");
});

function orderLineHtml(o) {
  if (!o.on) return "";
  const line = (key) => `<p id="orderState" class="orderState" tabindex="-1">${esc(t(key))}</p>`;
  const body = orderUndoLive() ? line("orderResetDone") + `<button type="button" id="orderUndoBtn" class="link">${esc(t("tripUndo"))}</button>`
    : hasOrder(trip) ? line("orderStateYours") + `<button type="button" id="orderResetBtn" class="btnSecondary">${esc(t("orderReset"))}</button>`
    : line("orderStateSuggested");
  return `<div class="orderBar">${body}</div>`;
}

// Up and down on the header of a row's first city. An arrow that can't move stays focusable (aria-disabled) and says why when pressed.
function orderBtnsHtml(o, row) {
  const i = o.rows.indexOf(row), n = o.rows.length, names = listOf(row.cities);
  const off = { up: i === 0 || o.rows[i - 1].start, down: i === n - 1 || o.rows[i + 1].end };
  const btn = (dir) => `<button type="button" class="orderBtn ${dir}" data-city="${esc(row.city)}" data-dir="${dir}"${off[dir] ? ' aria-disabled="true"' : ""} aria-label="${esc(t(dir === "up" ? "orderMoveUp" : "orderMoveDown", { names, i: i + 1, n }))}"></button>`;
  return `<div class="orderBtns">${btn("up")}${btn("down")}</div>`;
}

function orderNoteHtml(row, first) {
  const text = !first ? t("orderWith", { main: row.city }) : row.start ? t("orderPinFirst") : row.end ? t("orderPinLast") : "";
  return text ? `<p class="orderNote">${esc(text)}</p>` : "";
}

// The long travel day note: text and a train icon (not colour alone). Link: transit directions between the two row centres, never driving.
function legHtml(l) {
  const km = new Intl.NumberFormat(uiLocale()).format(Math.round(l.km / 10) * 10);
  const href = `https://www.google.com/maps/dir/?api=1&travelmode=transit&origin=${l.fromAt.lat},${l.fromAt.lng}&destination=${l.toAt.lat},${l.toAt.lng}`;
  return `<div class="legNote"><span class="ico ico-train" aria-hidden="true"></span><div class="legText">
    <p class="legTitle">${esc(t("legLongTitle"))}</p>
    <p class="legDetail">${esc(t("legLongDetail", { from: l.from, to: l.to, km }))}</p>
    <a class="legLink" href="${esc(href)}" target="_blank" rel="noopener" aria-label="${esc(t("legLongLinkNamed", { from: l.from, to: l.to }))}">${esc(t("legLongLink"))} <span aria-hidden="true">↗</span></a>
  </div></div>`;
}

// The plan is behind her order (the By day notice shows). The sentence is added only the first time it falls behind.
const planBehind = () => hasPlan() && Planner.orderStale(trip, stops);
function keptSentence(before) {
  if (before || !planBehind()) return "";
  staleLater = false;
  return " " + t("orderPlanKept");
}

function saveOrder(names) {
  noteSave(Store.updateTrip(trip, { cityOrder: names }), trip);
  if (names) trip.cityOrder = names; else delete trip.cityOrder;
}

function blockedText(name, dir, blocked) {
  const rows = Planner.cityOrder(trip, stops), row = rows.find((r) => r.cities.includes(name)), city = row?.city ?? name;
  const pin = rows.find((r) => (blocked === "start" ? r.start : r.end));
  if (blocked === "start" && pin) return t("orderCantUpStart", { city, pin: pin.city });
  if (blocked === "end" && pin) return t("orderCantDownEnd", { city, pin: pin.city });
  return t(dir === "up" ? "orderFirst" : "orderLast", { city });
}

function moveRow(btn) {
  if (!trip || trip.readOnly) return;
  const name = btn.dataset.city, dir = btn.dataset.dir;
  const names = listOf((Planner.cityOrder(trip, stops).find((r) => r.cities.includes(name)) || { cities: [name] }).cities);
  const r = Planner.moveCity(trip, stops, name, dir);
  if (r.blocked || !r.names) return say(blockedText(name, dir, r.blocked));
  const before = planBehind();
  clearTimeout(orderTimer); orderUndo = null;
  saveOrder(r.names);
  render();
  const again = [...$("groups").querySelectorAll(".orderBtn")].find((b) => b.dataset.city === name && b.dataset.dir === dir);
  if (again) { again.focus({ preventScroll: true }); again.closest(".groupHead").scrollIntoView({ block: "nearest" }); }
  else $("orderState")?.focus();
  say(t(dir === "up" ? "orderMovedUp" : "orderMovedDown", { names, i: r.position, n: r.count }) + keptSentence(before));
}

function resetOrder() {
  if (!trip || trip.readOnly || !hasOrder(trip)) return;
  const old = trip.cityOrder.slice(), before = planBehind();
  saveOrder(null);
  orderUndo = { tripId: trip.id, old };
  render();
  startOrderTimer();
  $("orderState")?.focus();
  say(t("orderResetDone") + keptSentence(before));
}

function undoReset() {
  const u = orderUndoLive();
  if (!u) return;
  const before = planBehind();
  clearTimeout(orderTimer); orderUndo = null;
  saveOrder(u.old);
  render();
  ($("orderResetBtn") || $("orderState"))?.focus();
  say(t("orderResetUndone") + keptSentence(before));
}

// The Undo line lasts 8 s and waits while the pointer or focus is on it, as the other Undo lines do
function startOrderTimer() {
  clearTimeout(orderTimer);
  orderTimer = setTimeout(() => {
    orderUndo = null;
    const bar = $("groups").querySelector(".orderBar");
    if (!bar || !trip) return;
    const had = bar.contains(document.activeElement);
    bar.outerHTML = orderLineHtml(orderInfo());
    if (had) $("orderState")?.focus();
  }, 8000);
}
const inOrderBar = (el) => !!el?.closest?.(".orderBar");
$("groups").addEventListener("mouseover", (e) => { if (orderUndoLive() && inOrderBar(e.target)) clearTimeout(orderTimer); });
$("groups").addEventListener("focusin", (e) => { if (orderUndoLive() && inOrderBar(e.target)) clearTimeout(orderTimer); });
const leaveBar = (e) => { if (orderUndoLive() && inOrderBar(e.target) && !inOrderBar(e.relatedTarget)) startOrderTimer(); };
$("groups").addEventListener("mouseout", (e) => { if (!inOrderBar(document.activeElement)) leaveBar(e); });
$("groups").addEventListener("focusout", leaveBar);

$("groups").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b || !trip) return;
  if (b.classList.contains("orderBtn")) moveRow(b);
  else if (b.id === "orderResetBtn") resetOrder();
  else if (b.id === "orderUndoBtn") undoReset();
});

// A stop in a new city while she has her own order: the new row goes where the rule puts it and is saved at once (ux.md E2.E).
// before: every city name the trip had. Returns the main cities of the new rows.
function extendOrder(cur, before) {
  const fresh = Planner.cityOrder(cur, cur.stops).filter((r) => !r.cities.some((c) => before.has(c))).map((r) => r.city);
  if (fresh.length) {
    const names = Planner.setCityOrder(cur, cur.stops, cur.cityOrder).cityOrder;
    noteSave(Store.updateTrip(cur, { cityOrder: names }), cur);
    if (names) cur.cityOrder = names; else delete cur.cityOrder;
  }
  return fresh;
}
const orderNewText = (fresh) => (fresh.length === 1 ? t("orderNewOne", { city: fresh[0] }) : fresh.length > 1 ? t("orderNewMany", { n: fresh.length }) : "");

// ---------- Drawing the map ----------
// restart: number each group from 1 (a day). hotels: stays drawn as a house instead of a number.
let lastDraw = null;    // the last drawMap call, so the map can be redrawn when its box changes size (Expand map)
function drawMap(groups, { restart = false, hotels = [] } = {}) {
  lastDraw = { groups, restart, hotels };
  if (!map) return;
  showCity("");
  overlays.forEach((o) => o.setMap(null));   // switching trips starts from a clean map
  overlays = [];
  markerById = {};
  info?.close?.();
  if (!stops.length) { map.setCenter(WORLD_VIEW.center); map.setZoom(WORLD_VIEW.zoom); return; }

  const bounds = new google.maps.LatLngBounds();
  let n = 0, count = 0;
  groups.forEach((g) => {
    const path = [];
    if (restart) n = 0;
    g.stops.forEach((s) => {
      n++; count++;
      const pos = { lat: s.lat, lng: s.lng };
      path.push(pos);
      bounds.extend(pos);
      const m = new google.maps.Marker({
        map, position: pos, title: s.name,
        label: { text: String(n), color: "#fff", fontWeight: "700", fontSize: "12px" },
        icon: { path: google.maps.SymbolPath.CIRCLE, scale: 13, fillColor: g.color, fillOpacity: 1, strokeColor: "#fff", strokeWeight: 2 },
      });
      m.addListener("click", () => openInfo(s, m));
      overlays.push(m);
      markerById[s.id] = m;
    });
    if (path.length > 1) {
      // The route is dashed: an invisible line carries a repeating dash symbol
      overlays.push(new google.maps.Polyline({ map, path, strokeColor: g.color, strokeOpacity: 0, strokeWeight: 3,
        icons: [{ icon: { path: "M 0,-1 0,1", strokeOpacity: 0.85, strokeColor: g.color, strokeWeight: 3, scale: 1 }, offset: "0", repeat: "12px" }] }));
    }
  });

  hotels.forEach((h) => {
    const pos = { lat: h.lat, lng: h.lng };
    bounds.extend(pos); count++;
    overlays.push(new google.maps.Marker({ map, position: pos, title: t("hotelMarker", { name: h.name }),
      icon: { path: HOUSE_PATH, scale: 1.3, fillColor: "#1f2328", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 1.5 } }));
  });
  allView = count ? { bounds, count } : null;
  followKey = "";
  fitAll();
}
let allView = null;     // the box round every pin of the last drawMap, for Whole trip
function fitAll() {
  if (!map || !allView) return;
  if (allView.count === 1) { map.setCenter(allView.bounds.getCenter()); map.setZoom(15); }
  else map.fitBounds(allView.bounds, 50);
}
const HOUSE_PATH = "M0-10L-10-1H-7V9H-2V3H2V9H7V-1H10Z";

function openInfo(s, marker) {
  info.setContent(`<div style="color:#1f2328;max-width:220px"><strong>${esc(s.name)}</strong><br><small>${esc(s.formatted)}</small>${s.note ? `<br><em>${esc(s.note)}</em>` : ""}</div>`);
  info.open({ map, anchor: marker });
}

// Called by the Google Maps script once it loads
window.initMap = function () {
  map = new google.maps.Map($("map"), {
    center: WORLD_VIEW.center, zoom: WORLD_VIEW.zoom,
    mapTypeControl: false, streetViewControl: false, fullscreenControl: false, clickableIcons: false,   // Expand map replaces Google's full screen button
  });
  info = new google.maps.InfoWindow();
  $("mapNote").hidden = true;
  $("mapExpand").hidden = mapFull;
  $("mapWhole").hidden = false;
  applyMapMode();
  render();   // does nothing until a trip is open
  refreshStale();
};

// Google calls this if the key is wrong or not allowed on this website
window.gm_authFailure = function () {
  $("mapNote").hidden = false;
  setMapFull(false);
  $("mapExpand").hidden = true;
  // A visitor can't fix the site's key, so they get a plain message and no key card
  if (SITE_KEY) { $("mapNote").textContent = t("mapUnavailable"); return; }
  $("mapNote").textContent = t("mapKeyRejected");
  $("keyBox").open = true;
};

// ---------- The map strip and Expand map ----------
// Phone: a short strip that doesn't catch the finger (so the page still scrolls); Expand map opens it full screen.
// Laptop: a sticky box on the right. Both use the same Expand map button.
const phoneMq = window.matchMedia("(max-width: 820px)");
let mapFull = false, mapOpener = null;
const mapOthers = () => [document.querySelector(".top"), document.querySelector(".tripHead"), document.querySelector(".panel"), document.querySelector(".foot")];

function applyMapMode() {
  if (!map) return;
  const strip = phoneMq.matches && !mapFull;
  map.setOptions?.({ gestureHandling: strip ? "none" : mapFull ? "greedy" : "auto", zoomControl: !strip, keyboardShortcuts: !strip });
}

function redrawMap() {
  if (!map) return;
  window.google?.maps?.event?.trigger?.(map, "resize");
  if (lastDraw) drawMap(lastDraw.groups, { restart: lastDraw.restart, hotels: lastDraw.hotels });
  followNow();
}

function setMapFull(on) {
  if (on === mapFull) return;
  if (on) mapOpener = document.activeElement;       // before the Expand button is hidden
  mapFull = on;
  const w = $("mapWrap");
  w.classList.toggle("full", on);
  document.body.classList.toggle("mapOpen", on);
  if (on) { w.setAttribute("role", "dialog"); w.setAttribute("aria-modal", "true"); w.setAttribute("aria-label", t("mapExpandedLabel")); }
  else { w.removeAttribute("role"); w.removeAttribute("aria-modal"); w.setAttribute("aria-label", t("mapLabel")); }
  mapOthers().forEach((el) => { if (el) el.inert = on; });      // nothing behind the map can take focus
  $("mapExpand").hidden = on || !map;
  $("mapClose").hidden = !on;
  applyMapMode();
  requestAnimationFrame(redrawMap);
  if (on) $("mapClose").focus();
  else { (mapOpener && mapOpener.isConnected && !mapOpener.hidden ? mapOpener : $("mapExpand")).focus?.(); mapOpener = null; }
}
$("mapExpand").addEventListener("click", () => setMapFull(true));
$("mapClose").addEventListener("click", () => setMapFull(false));
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && mapFull) { e.preventDefault(); setMapFull(false); } });
phoneMq.addEventListener?.("change", () => { applyMapMode(); requestAnimationFrame(redrawMap); });

// ---- Phone: fold the strip away (remembered on this device) ----
const layoutEl = document.querySelector(".layout");
function setMapFolded(on, { save = true, focus = false } = {}) {
  layoutEl.classList.toggle("mapFolded", on);
  $("mapHide").setAttribute("aria-expanded", String(!on));
  $("mapShow").setAttribute("aria-expanded", String(!on));
  if (save) Store.saveMapFolded(on);
  if (!on) requestAnimationFrame(redrawMap);       // the box had no size while it was folded
  if (focus) (on ? $("mapShow") : $("mapHide")).focus();
}
$("mapHide").addEventListener("click", () => setMapFolded(true, { focus: true }));
$("mapShow").addEventListener("click", () => setMapFolded(false, { focus: true }));
setMapFolded(Store.loadMapFolded(), { save: false });
$("mapWhole").hidden = true;      // shown once the map exists
$("mapWhole").addEventListener("click", () => { fitAll(); followKey = "*"; showCity(t("mapShowingAll")); });

// ---- Laptop: the map follows the city (or day) whose heading is at the top of the list ----
// Uses only the pins already drawn. The label says which one; Whole trip fits every pin again.
let followIO = null, followKey = "";
const showCity = (text) => { const el = $("mapCity"); el.textContent = text; el.hidden = !text; };
function followEls() { return [...document.querySelectorAll("#groups [data-follow], #dayBody [data-follow]")].filter((el) => el.offsetParent !== null); }
function watchMapFollow() {
  followIO?.disconnect(); followIO = null; followKey = "";
  showCity("");
  if (!("IntersectionObserver" in window) || !followEls().length) return;
  followIO = new IntersectionObserver(followNow, { rootMargin: "-30% 0px -70% 0px" });     // a line 30% down the window
  document.querySelectorAll("#groups [data-follow], #dayBody [data-follow]").forEach((el) => followIO.observe(el));
}
function followNow() {
  if (!map || phoneMq.matches || mapFull || $("mapWrap").hidden) return;
  const els = followEls();
  if (!els.length) return;
  const line = window.innerHeight * 0.3;
  let cur = els[0];
  for (const el of els) if (el.getBoundingClientRect().top <= line) cur = el;
  const key = cur.dataset.follow + "|" + cur.dataset.ids;
  if (key === followKey) return;
  followKey = key;
  const at = (cur.dataset.ids || "").split(" ").map((id) => markerById[id]?.getPosition?.()).filter(Boolean);
  showCity(t("mapShowing", { city: cur.dataset.follow }));
  if (!at.length) return;
  if (at.length === 1) { map.setCenter(at[0]); map.setZoom(15); return; }
  const b = new google.maps.LatLngBounds();
  at.forEach((p) => b.extend(p));
  map.fitBounds(b, 50);
}
// --mapTop: the part of the header still on screen, so the sticky map always ends at the bottom of the window (style.css)
let topQueued = false;
function syncMapTop() {
  topQueued = false;
  const head = document.querySelector(".tripHead");
  if (!head || phoneMq.matches || $("plannerView").hidden) return;
  const px = Math.max(0, Math.round(head.getBoundingClientRect().bottom)) + "px";
  if (layoutEl.style.getPropertyValue("--mapTop") !== px) layoutEl.style.setProperty("--mapTop", px);
}
const queueTop = () => { if (!topQueued) { topQueued = true; requestAnimationFrame(syncMapTop); } };
window.addEventListener("scroll", queueTop, { passive: true });
window.addEventListener("resize", queueTop);

// The pin of the row she tapped grows a little, so it is easy to find on a full-height map
let litMarker = null;
function lightMarker(m) {
  const set = (mk, scale, weight) => { const ic = mk?.getIcon?.(); if (ic && mk.setIcon) mk.setIcon({ ...ic, scale, strokeWeight: weight }); };
  set(litMarker, 13, 2);
  litMarker = m || null;
  set(litMarker, 17, 3);
  litMarker?.setZIndex?.((google.maps.Marker.MAX_ZINDEX || 1e6) + 1);
}
$("addPlaceBtn").addEventListener("click", () => { if (view === "budget" || view === "todo") { view = "city"; render(); syncPhotosNote(); } $("add").scrollIntoView({ block: "center" }); $("name").focus({ preventScroll: true }); });

// The Google Maps script loads once, the first time a trip is opened (never on the trips list).
let mapsStarted = false;
function loadGoogleMaps() {
  if (mapsStarted) return;
  mapsStarted = true;
  $("keyBox").hidden = !!SITE_KEY;
  $("mapNote").textContent = SITE_KEY ? "" : t("mapNoKey");   // with the site's own key there is no key card to point to
  const key = getKey();
  if (!key) { $("keyBox").open = true; return; }
  // The input is never prefilled with a key: the working map shows one is saved, and a key on screen ends up in screenshots
  const s = document.createElement("script");
  s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&callback=initMap&loading=async&v=weekly`;
  s.async = true;
  s.onerror = () => { $("mapNote").textContent = t("mapLoadFailed"); };
  document.head.appendChild(s);
}

// ---------- Suggestions while typing the place name ----------
// Uses Google Places when it's turned on for the key, otherwise the free Photon (OpenStreetMap) search.
let picked = null;            // the place chosen from the list, with its address and location
let options = [], active = -1, typingTimer, searchNo = 0, sessionToken = null, googlePlacesOK = true;

function cityFrom(part) {
  return part("locality") || part("postal_town") || part("administrative_area_level_3") || part("administrative_area_level_2") || "Other";
}

async function suggestGoogle(text) {
  const { AutocompleteSuggestion, AutocompleteSessionToken } = await google.maps.importLibrary("places");
  sessionToken ||= new AutocompleteSessionToken();
  const { suggestions } = await AutocompleteSuggestion.fetchAutocompleteSuggestions({
    input: text, language: document.documentElement.lang || "en", sessionToken,
  });
  return suggestions.filter((s) => s.placePrediction).slice(0, 5).map(({ placePrediction: p }) => ({
    title: p.mainText?.text || p.text.text,
    subtitle: p.secondaryText?.text || "",
    resolve: async () => {
      const place = p.toPlace();
      await place.fetchFields({ fields: ["id", "formattedAddress", "location", "addressComponents"] }); // id adds no cost
      sessionToken = null;
      const part = (t) => place.addressComponents?.find((c) => c.types.includes(t))?.longText;
      const country = place.addressComponents?.find((c) => c.types.includes("country"))?.shortText;
      const area = part("neighborhood") || part("sublocality_level_1") || part("sublocality");
      return { formatted: place.formattedAddress, city: cityFrom(part), lat: place.location.lat(), lng: place.location.lng(),
        source: "google", located: Date.now(),
        ...(place.id && { placeId: place.id }), ...(country && { country }), ...(area && { area }), ...ticketPart(Budget.ticketFromTypes(p.types)) };   // the prediction already carries the types: free
    },
  }));
}

async function suggestPhoton(text) {
  // Worldwide search. With a map on screen, results near its center come first.
  const near = typeof map !== "undefined" && map ? `&lat=${map.getCenter().lat().toFixed(3)}&lon=${map.getCenter().lng().toFixed(3)}` : "";
  const res = await fetch("https://photon.komoot.io/api/?limit=5" + near + "&q=" + encodeURIComponent(text));
  const data = await res.json();
  return data.features.slice(0, 5).map((f) => {
    const p = f.properties;
    const street = [p.street, p.housenumber].filter(Boolean).join(" ");
    const city = p.city || (["city", "town", "village"].includes(p.type) ? p.name : "") || p.county || p.state || "Other";
    const title = p.name || street || city;
    const formatted = [...new Set([title, street, [p.postcode, city].filter(Boolean).join(" "), p.country].filter(Boolean))].join(", ");
    return {
      title,
      subtitle: [street, city, p.country].filter(Boolean).join(", "),
      resolve: async () => ({ formatted, city, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0],
        source: "osm", located: Date.now(),
        ...(p.countrycode && { country: String(p.countrycode).toUpperCase() }), ...(p.district && { area: p.district }),
        ...(p.extra?.opening_hours && { osmHours: String(p.extra.opening_hours) }),
        ...ticketPart(Budget.ticketFromOsm(p.osm_key, p.osm_value)) }),
    };
  });
}

async function findSuggestions(text) {
  if (googlePlacesOK && window.google?.maps?.importLibrary) {
    try { return await suggestGoogle(text); }
    catch { googlePlacesOK = false; } // Places API not enabled for this key; use the free search instead
  }
  return suggestPhoton(text);
}

function showSuggestions(list) {
  options = list;
  active = -1;
  const box = $("suggest");
  box.innerHTML = list.map((s, i) =>
    `<li role="option" data-i="${i}"><strong>${esc(s.title)}</strong>${s.subtitle ? `<span>${esc(s.subtitle)}</span>` : ""}</li>`).join("");
  box.hidden = !list.length;
  $("name").setAttribute("aria-expanded", String(!!list.length));
}

function hideSuggestions() {
  searchNo++; // ignore any search still on its way
  showSuggestions([]);
}

function highlight(i) {
  active = (i + options.length) % options.length;
  [...$("suggest").children].forEach((li, n) => li.classList.toggle("active", n === active));
  $("suggest").children[active]?.scrollIntoView({ block: "nearest" });
}

async function choose(i) {
  const s = options[i];
  if (!s) return;
  hideSuggestions();
  $("name").value = s.title;
  $("address").value = s.subtitle || s.title;
  message(t("gettingAddress"));
  const tripId = trip?.id;
  try {
    const place = await s.resolve();
    if (trip?.id !== tripId) return; // the user switched trips while this loaded
    picked = place;
    $("address").value = picked.formatted;
    message(t("addressFilledIn"), "ok");
    if (map) { map.panTo({ lat: picked.lat, lng: picked.lng }); map.setZoom(Math.max(map.getZoom(), 14)); }
    $("note").focus();
  } catch {
    if (trip?.id !== tripId) return;
    picked = null;
    message(t("addressNotFetched"), "err");
  }
}

$("name").addEventListener("input", () => {
  clearTimeout(typingTimer);
  const text = $("name").value.trim();
  if (text.length < 3) return hideSuggestions();
  typingTimer = setTimeout(async () => {
    const mine = ++searchNo;
    try {
      const list = await findSuggestions(text);
      if (mine === searchNo) showSuggestions(list);
    } catch { /* no suggestions; the user can still type the address */ }
  }, 300);
});

$("name").addEventListener("keydown", (e) => {
  if ($("suggest").hidden) return;
  if (e.key === "ArrowDown") { e.preventDefault(); highlight(active + 1); }
  else if (e.key === "ArrowUp") { e.preventDefault(); highlight(active - 1); }
  else if (e.key === "Enter" && active >= 0) { e.preventDefault(); choose(active); }
  else if (e.key === "Escape") hideSuggestions();
});

// mousedown (not click) so the list doesn't close before the tap registers
$("suggest").addEventListener("mousedown", (e) => {
  const li = e.target.closest("li");
  if (li) { e.preventDefault(); choose(+li.dataset.i); }
});
$("name").addEventListener("blur", () => setTimeout(hideSuggestions, 150));
$("address").addEventListener("input", () => { picked = null; });

// ---------- Buttons and forms ----------
function message(text, kind = "") {
  $("msg").textContent = text;
  $("msg").className = "msg " + kind;
}

$("add").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("name").value.trim();
  const address = $("address").value.trim();
  const note = $("note").value.trim();
  if (!name || !address || !trip || trip.readOnly) return;
  const target = trip.id;

  $("addBtn").disabled = true;
  message(t("findingAddress"));
  try {
    const place = picked && address === picked.formatted ? picked : await geocode(address);
    const stop = { id: Store.newId(), name, note, address, added: Date.now(), ...place };
    const put = addStopTo(target, stop);
    if (!put) return;                               // the trip was deleted while we were looking
    if (trip?.id !== target) return;                // you moved to another trip; the stop was saved in the first one
    const saved = stopById(stop.id) || stop;        // its city may be the trip's name for it (Roma, not Rome)
    render();
    $("add").reset();
    picked = null;
    $("name").focus();
    const newRows = orderNewText(put.fresh) ? " " + orderNewText(put.fresh) : "";
    if (hasPlan()) {                                 // a plan exists: the new stop has no day yet
      const text = t("addedUnplanned", { name, city: saved.city });
      const dups = dupCountFor(stop.id);
      message(text + (dups ? " " + t("suggDupFound", { n: dups }) : "") + newRows, "ok");
      showToast(text, { label: t("stopMove"), act: () => openMove(stop.id), trip: target });
    } else message(t("stopAdded", { name, city: saved.city }) + newRows, "ok");
    const m = markerById[stop.id];
    if (m) openInfo(saved, m);
  } catch {
    if (trip?.id === target) message(t("addressNotFound"), "err");
  } finally {
    $("addBtn").disabled = false;
  }
});

// Adds a stop to a trip by id and saves. The open trip is used when it is that trip; otherwise (you moved on
// while a search was running) the trip is read again so nothing newer is overwritten. false if it is gone.
function addStopTo(id, stop) {
  const cur = trip?.id === id ? trip : Store.loadTrip(id);
  if (!cur || cur.readOnly) return false;
  const before = hasOrder(cur) ? new Set(Planner.cityOrder(cur, cur.stops).flatMap((r) => r.cities)) : null;
  cur.stops.push(stop);
  if (!unify(cur)) save(cur, cur.stops);           // a "Rome" stop in a Roma trip is saved as Roma
  return { fresh: before ? extendOrder(cur, before) : [] };     // the main cities of rows that are new to her own order
}

// Remove (×) and click-to-show-on-map, in By city and in the day view
function stopClick(e) {
  const del = e.target.closest("[data-del]");
  if (del && trip && !trip.readOnly) {
    setStops(stops.filter((s) => s.id !== del.dataset.del));
    moveInfo.delete(del.dataset.del);
    save();
    render();
    return true;
  }
  const tg = e.target.closest(".rowToggle");
  if (tg && tg.closest(".stop")) {                 // tap a row: open or close its detail, and show it on the map
    const li = tg.closest(".stop"), more = li.querySelector(".rowMore"), open = more.hidden;
    more.hidden = !open; tg.setAttribute("aria-expanded", String(open));
    if (open) openRows.add(li.dataset.id); else openRows.delete(li.dataset.id);
    const s = stops.find((x) => x.id === li.dataset.id), m = markerById[li.dataset.id];
    if (s && m && map) {
      lightMarker(m);
      map.panTo(m.getPosition());
      if (!phoneMq.matches || mapFull) { map.setZoom(Math.max(map.getZoom(), 15)); openInfo(s, m); }   // a 132 px strip has no room for a pop-up
    }
    return true;
  }
  return false;
}
$("groups").addEventListener("click", stopClick);

// ---------- Importing a Google Maps list ----------
// Reads the text you get by copying a saved list in Google Maps. Each place looks like:
//   Trevi Fountain          <- name
//   4.7(532,245)            <- rating (not always there)
//   Fountain                <- type of place
//   Note                    <- Google's empty note box, or your own note
// Places without a rating (towns, addresses) list their address instead.
const RATING = /^\d(?:[.,]\d)?\s*\(\d[\d.,]*\)$/;
const PRICE = /^[€$£]|^·/;

function parseGoogleList(text) {
  const groups = text.replace(/\r/g, "").split(/\n[ \t]*\n/)
    .map((g) => g.split("\n").map((l) => l.trim()).filter(Boolean))
    .filter((g) => g.length && !(g.length === 1 && /^(note|add a place|saved|share)$/i.test(g[0])));
  const seen = new Set(), places = [];
  for (const [name, ...rest] of groups) {
    const r = rest.findIndex((l) => RATING.test(l));
    let address = "", note = "";
    if (r >= 0) {
      // After the rating comes the type of place (or a price), then your note if you wrote one
      const after = rest.slice(r + 1);
      if (after.length && !PRICE.test(after[0])) after.shift();
      note = after.filter((l) => !PRICE.test(l) && !/^note$/i.test(l)).join(" ");
    } else {
      address = rest.filter((l) => !/^note$/i.test(l)).join(", ");
    }
    const key = (name + "|" + address).toLowerCase();
    if (!seen.has(key)) { seen.add(key); places.push({ name, address, note }); }
  }
  return places;
}

async function searchGooglePlace(query) {
  const { Place } = await google.maps.importLibrary("places");
  const { places } = await Place.searchByText({
    textQuery: query, maxResultCount: 1,
    fields: ["id", "displayName", "formattedAddress", "location", "addressComponents", "types"], // id adds no cost; types is in the same Pro tier as displayName
  });
  const p = places && places[0];
  if (!p || !p.location) return null;
  const part = (t) => p.addressComponents.find((c) => c.types.includes(t))?.longText;
  const country = p.addressComponents.find((c) => c.types.includes("country"))?.shortText;
  const area = part("neighborhood") || part("sublocality_level_1") || part("sublocality");
  return { formatted: p.formattedAddress, city: cityFrom(part), lat: p.location.lat(), lng: p.location.lng(),
    source: "google", located: Date.now(),
    ...(p.id && { placeId: p.id }), ...(country && { country }), ...(area && { area }), ...ticketPart(Budget.ticketFromTypes(p.types)) };
}

// Find one place from the list: Google Places if the key allows it, otherwise the free search
async function findListPlace({ name, address }) {
  const query = [name, address].filter(Boolean).join(", ");
  if (googlePlacesOK && window.google?.maps?.importLibrary) {
    try { const p = await searchGooglePlace(query); if (p) return p; }
    catch { googlePlacesOK = false; } // Places API not on for this key
  }
  for (const q of [query, name]) {
    try { const [s] = await suggestPhoton(q); if (s) return await s.resolve(); } catch {}
  }
  return geocode(query); // last try; throws if nothing is found
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

$("importBtn").addEventListener("click", async () => {
  const list = parseGoogleList($("importText").value);
  const say = (t, kind = "") => { $("importMsg").textContent = t; $("importMsg").className = "msg " + kind; };
  $("importMissing").hidden = true;
  if (!list.length) return say(t("importEmpty"), "err");

  if (!trip || trip.readOnly) return;
  const target = trip.id;
  const have = new Set(stops.map((s) => s.name.trim().toLowerCase()));
  const todo = list.filter((p) => !have.has(p.name.toLowerCase()));
  const already = list.length - todo.length;
  const missing = [], fresh = new Set();
  let added = 0;

  $("importBtn").disabled = true;
  for (const [i, p] of todo.entries()) {
    say(t("importProgress", { n: i + 1, total: todo.length }));
    try {
      const place = await findListPlace(p);
      const stop = { id: Store.newId(), name: p.name, note: p.note,
        address: [p.name, p.address].filter(Boolean).join(", "), added: Date.now(), ...place };
      const put = addStopTo(target, stop);
      if (!put) break;                              // the trip was deleted
      put.fresh.forEach((c) => fresh.add(c));
      added++;
      if (trip?.id === target) render();
    } catch {
      missing.push(p.name);
    }
    await wait(350); // be gentle with the free search services
  }
  $("importBtn").disabled = !!trip?.readOnly;
  if (trip?.id !== target) return;                  // you moved to another trip; the places were saved in the first one

  const parts = [t("importAdded", { n: added })];
  if (already) parts.push(t("importAlready", { n: already }));
  if (missing.length) parts.push(t("importMissing", { n: missing.length }));
  const dups = hasPlan() ? suggRaw().list.filter((s) => s.kind === "duplicate").length : 0;
  if (dups) parts.push(t("suggDupFound", { n: dups }));
  const newRows = orderNewText([...new Set([...fresh].map((c) => Planner.matchCity(trip, stops, c)).filter(Boolean))]);
  if (newRows) parts.push(newRows);
  say(parts.join(" "), missing.length ? "err" : "ok");
  $("importMissing").innerHTML = missing.map((n) => `<li>${esc(n)}</li>`).join("");
  $("importMissing").hidden = !missing.length;
  if (added) $("importText").value = "";
});

$("clear").addEventListener("click", () => {
  if (!trip || trip.readOnly || !stops.length || !confirm(t("confirmClearAll"))) return;
  setStops([]);
  save();
  render();
});

$("keyForm").addEventListener("submit", (e) => {
  e.preventDefault();
  Store.saveGoogleKey($("keyInput").value.trim());
  location.reload();
});

// ---------- My trips: the list, the router, the sheets ----------
// One page, three views: #tripsView (index.html), #plannerView (index.html?trip=ID) and #tripNotFound.
// Other query parameters (sign-in callbacks) and the hash are kept whenever the app rewrites the URL.
// Trip names are user text: they go into the page with textContent or esc(), never raw.
const VIEWS = ["tripsView", "plannerView", "tripNotFound"];
let current = "";                       // the view on screen
let lastTripId = null;                  // the trip you just left, to focus its card on the way back
const flags = { saveFailed: false, unreadable: false, shareError: "" };   // shareError: a broken share link's message

const tripLabel = (tr) => tr.name || t("tripNameFallback");
const announce = (text) => {
  if (current === "plannerView") message(text, "ok"); else $("pageStatus").textContent = text;
};

// "Trip to Roma and 6 more": first city in travel order. No stops, no cities: "My first trip".
function nameFor(list) {
  const cities = organize(list).map((g) => g.city);
  if (!cities.length) return t("tripNameFallback");
  return cities.length === 1 ? t("tripNameOne", { city: cities[0] }) : t("tripNameMore", { city: cities[0], n: cities.length - 1 });
}

function show(view) {
  current = view;
  document.body.dataset.view = view;      // the header's language switch hides on the trip page (the footer one stays)
  VIEWS.forEach((v) => { $(v).hidden = v !== view; });
}

// ---- the URL ----
function tripUrl(id) {
  const u = new URL(location.href);
  if (id === null) u.searchParams.delete("trip"); else u.searchParams.set("trip", id);
  return u.toString();
}

// i18n.js asks this before it reloads for a language switch: what to open again afterwards (the trip itself is in the URL)
function langKeep() { return current === "plannerView" && trip ? { view } : {}; }

function go(id, { replace = false } = {}) {
  const next = tripUrl(id);
  if (next !== location.href) history[replace ? "replaceState" : "pushState"]({}, "", next);
  route({ focus: true });
}

function route({ focus = false } = {}) {
  const id = new URLSearchParams(location.search).get("trip");
  if (id === null) showList(focus); else openTrip(id, focus);
  refreshNotice();
}

window.addEventListener("popstate", () => route({ focus: true }));

// Real links: middle-click and "open in new tab" work. A plain click stays on the page.
document.addEventListener("click", (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest("a.tripLink, a.tripBack, a.brand, #tripNotFound a");
  if (!a) return;
  e.preventDefault();
  go(new URL(a.href, location.href).searchParams.get("trip"));
});

// ---- the list ----
// The flag file is built only from a two-letter code (stop.country is cleaned in store.js, and checked again here)
const FLAG_CODE = /^[a-z]{2}$/;
const flagSrc = (cc) => { const c = String(cc ?? "").toLowerCase(); return FLAG_CODE.test(c) ? `vendor/flag-icons/4x3/${c}.svg` : null; };
// Countries of a trip, most stops first
function tripCountries(tr) {
  const n = new Map();
  for (const s of tr.stops) if (typeof s.country === "string" && /^[A-Z]{2}$/.test(s.country)) n.set(s.country, (n.get(s.country) || 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]).map(([c]) => c);
}
function flagPillHtml(tr) {
  const list = tripCountries(tr).filter((c) => flagSrc(c));
  if (!list.length) return "";
  const imgs = list.slice(0, 3).map((c) => `<img class="flagImg" src="${esc(flagSrc(c))}" width="30" height="20" alt="">`).join("");
  // one country: its name; two or more: "4 countries". Flags are drawn for the first 3; "+n" counts the ones not drawn.
  const one = list.length === 1, rest = list.length - 3, names = list.map(regionName);
  const text = one ? names[0] : t("tripCountriesN", { n: list.length });
  const sr = one ? "" : `<span class="sr">${esc(t("tripCountriesSr", { names: names.slice(0, 5).join(", "), k: Math.max(0, names.length - 5) }))}</span>`;
  return `<span class="tripPill flagPill">${imgs}${rest > 0 ? `<span class="flagMore" aria-hidden="true">${esc(t("tripMoreCountries", { n: rest }))}</span>` : ""}<span class="flagName"${one ? "" : ' aria-hidden="true"'}>${esc(text)}</span>${sr}</span>`;
}
const dayDiff = (a, b) => Math.round((isoMs(b) - isoMs(a)) / 86400000);
function whenPillHtml(tr) {
  if (!tr.startDate || !tr.endDate) return "";
  const today = localToday();
  if (tr.endDate < today) return `<span class="tripPill whenPill past">${esc(t("tripPastBadge"))}</span>`;
  const text = tr.startDate > today ? t("tripIn", { n: dayDiff(today, tr.startDate) }) : tr.startDate === today ? t("tripToday") : t("tripOngoing");
  return `<span class="tripPill whenPill">${esc(text)}</span>`;
}
// The stop whose photo is the cover: a stop with a Wikidata id and the best Ideas fame already saved; else a stop with a saved photo in the
// city with the most stops; else the first stop. Only this one stop is ever looked up.
function coverStop(tr, groups) {
  const fame = new Map();
  try {
    if (typeof Ideas !== "undefined") for (const g of groups) for (const it of Ideas.cached(ideaPlace(g), { lang: LANG })?.items || []) if (Number.isFinite(it.fame)) fame.set(it.qid, it.fame);
  } catch { /* no saved ideas */ }
  const best = tr.stops.filter((s) => s.wikidata && fame.has(s.wikidata)).sort((a, b) => fame.get(b.wikidata) - fame.get(a.wikidata))[0];
  if (best) return best;
  const big = [...groups].sort((a, b) => b.stops.length - a.stops.length)[0];
  return big?.stops.find((s) => photoUrl(photoOf(s))) || tr.stops[0] || null;
}
const tripCovers = new Map();      // trip id -> its cover stop, for the lazy lookup
function photoBoxHtml(tr, groups, cover, label = "") {
  const p = cover ? photoOf(cover) : null, url = photoUrl(p);
  const city = cover?.city || groups[0]?.city || Array.from(String(label))[0]?.toUpperCase() || "";    // no stops: the first letter of the name
  const inner = url ? coverImgsHtml(p)
    : `<span class="tripNoPhoto">${esc(city)}</span>`;
  const col = groups[0]?.color || "var(--line)";
  return `<div class="tripPhoto${url ? " has" : ""}" style="--c:${esc(col)}" data-cover="${esc(tr.id)}" data-city-name="${esc(city)}">${inner}</div>`;
}
function cardHtml(tr, past = false) {
  const groups = organize(tr.stops, tr);
  const names = groups.map((g) => g.city);
  const shown = names.slice(0, 3).join(", ");
  const label = tripLabel(tr);
  const cover = coverStop(tr, groups), p = cover ? photoOf(cover) : null;
  if (cover) tripCovers.set(tr.id, cover);
  const n = Planner.tripDates(tr).length;
  const dates = tr.startDate && tr.endDate ? rangeText(tr.startDate, tr.endDate) + (n ? " · " + t("tripDaysCount", { n }) : "") : "";
  return `<li class="tripCard${past ? " past" : ""}">
    <div class="tripMedia">${photoBoxHtml(tr, groups, cover, label)}<div class="tripPills">${flagPillHtml(tr)}${whenPillHtml(tr)}</div></div>
    <div class="tripBody">
      <div class="tripCardHead">
        <h2><a class="tripLink" href="?trip=${esc(encodeURIComponent(tr.id))}">${esc(label)}</a></h2>
        <div class="tripCardBtns">${tr.stops.length ? `<button type="button" class="tripShare" data-share="${esc(tr.id)}" aria-label="${esc(t("shareTripNamed", { name: label }))}"></button>` : ""}<button type="button" class="tripEdit" data-trip="${esc(tr.id)}" aria-label="${esc(t("tripEditNamed", { name: label }))}"></button></div>
      </div>
      ${dates ? `<p class="tripDates">${esc(dates)}</p>` : ""}
      <p class="tripCounts">${esc(tr.stops.length ? t("tripCounts", { stops: tr.stops.length, cities: names.length }) : t("tripNoStops"))}</p>
      ${names.length ? `<p class="tripCities">${esc(names.length > 3 ? t("tripCitiesMore", { names: shown, n: names.length - 3 }) : shown)}</p>` : ""}
      <p class="tripCredit photoCredit" data-credit-trip="${esc(tr.id)}"${photoUrl(p) ? "" : " hidden"}>${photoUrl(p) ? creditLinkHtml(p) : ""}</p>
    </div>
  </li>`;
}

// A cover with no saved photo is looked up once, when its card is near the screen (the same lookup a stop row makes)
let coverIO = null;
function watchCovers() {
  coverIO?.disconnect();
  const boxes = [...$("tripsView").querySelectorAll(".tripPhoto[data-cover]:not(.has)")];
  if (typeof Photos === "undefined" || !("IntersectionObserver" in window)) return;
  coverIO = new IntersectionObserver((entries) => entries.forEach((en) => {
    if (!en.isIntersecting) return;
    coverIO.unobserve(en.target);
    lookupCover(en.target);
  }), { rootMargin: "200px 0px" });
  boxes.forEach((b) => { const c = tripCovers.get(b.dataset.cover); if (c && photoOf(c) === undefined) coverIO.observe(b); });
}
function lookupCover(box) {
  const id = box.dataset.cover, c = tripCovers.get(id);
  if (!c) return;
  Promise.resolve().then(() => Photos.lookup(c, { signal: photoAbort.signal })).then((p) => {
    const url = photoUrl(p);
    if (!url || !box.isConnected) return;
    box.classList.add("has"); box.innerHTML = coverImgsHtml(p);
    const cr = box.closest(".tripCard")?.querySelector(".tripCredit");
    if (cr) { cr.innerHTML = creditLinkHtml(p); cr.hidden = false; }
    syncTripsNote();
  }).catch(() => {});
}
const syncTripsNote = () => { $("tripsPhotosNote").hidden = !$("tripsView").querySelector(".tripPhoto.has"); };
// A flag or photo that fails to load goes away; the text beside it stays
document.addEventListener("error", (e) => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement)) return;
  if (img.classList.contains("flagImg")) img.remove();
  else if ((img.classList.contains("tripImg") || img.classList.contains("tripImgBg")) && img.dataset.fb) {   // try the next, smaller copy
    const [next, ...rest] = img.dataset.fb.split(" ");
    if (wmUrl(next)) { img.dataset.fb = rest.join(" "); img.setAttribute("src", next); } else delete img.dataset.fb;
    if (!wmUrl(next) && img.classList.contains("tripImg")) img.dispatchEvent(new Event("error"));
  }
  else if (img.classList.contains("tripImgBg")) img.remove();
  else if (img.classList.contains("tripImg")) { const b = img.closest(".tripPhoto"); b?.classList.remove("has"); b?.replaceChildren(Object.assign(document.createElement("span"), { className: "tripNoPhoto", textContent: b?.dataset.cityName || "" })); syncTripsNote(); }
}, true);

// Upcoming (soonest first), No dates (most recently changed first), Past (most recent first)
function groupTrips(list) {
  const today = localToday(), up = [], nod = [], past = [];
  for (const tr of list) (tr.startDate && tr.endDate ? (tr.endDate >= today ? up : past) : nod).push(tr);
  up.sort((a, b) => (a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : 0));
  past.sort((a, b) => (a.endDate < b.endDate ? 1 : a.endDate > b.endDate ? -1 : 0));
  return { up, nod, past };
}

function renderList() {
  const trips = Store.listTrips();
  const { up, nod, past } = groupTrips(trips);
  const sections = trips.length > 3;      // headings only from 4 trips
  const cards = (l, p) => l.map((x) => cardHtml(x, p)).join("");
  $("tripList").innerHTML = sections ? "" : cards(up, false) + cards(nod, false) + cards(past, true);
  const sec = (id, key, l, p) => (l.length ? `<section class="tripSection" aria-labelledby="${id}"><h2 id="${id}" class="tripSectionHead">${esc(t(key))}</h2><ul class="tripList">${cards(l, p)}</ul></section>` : "");
  $("tripSections").innerHTML = sections ? sec("secUpcoming", "tripsUpcoming", up, false) + sec("secNoDates", "tripsNoDates", nod, false) + sec("secPast", "tripsPast", past, true) : "";
  $("tripSections").hidden = !sections;
  $("tripList").hidden = !trips.length || sections;
  $("newTripBtn").hidden = !trips.length;
  $("tripsEmpty").hidden = !!trips.length;
  syncTripsNote();
  watchCovers();
  renderTips(trips);                                   // the My trips tip follows the list (delete, undo, sync, another tab)
  return trips;
}

const cardLink = (id) => [...$("tripsView").querySelectorAll(".tripLink")].find((a) => new URL(a.href).searchParams.get("trip") === id);

function showList(focus) {
  setMapFull(false);       // Back from an expanded map: un-inert the header and footer, let the page scroll again
  trip = null; stops = [];
  show("tripsView");
  document.title = t("tripPageTitle", { name: t("tripsTitle") });
  const trips = renderList();
  renderTips(trips);
  const back = lastTripId && cardLink(lastTripId);
  lastTripId = null;
  if (focus) (back || $("tripsTitle")).focus();
}

// ---- the planner ----
function showNotFound(focus) {
  setMapFull(false);
  trip = null; stops = [];
  show("tripNotFound");
  document.title = t("tripPageTitle", { name: t("tripNotFoundTitle") });
  if (focus) $("tripNotFound").querySelector("h1").focus();
}

// Clears everything typed or shown for the previous trip.
function resetPlanner() {
  resetDayState();
  resetIdeas();
  photoAbort.abort(); photoAbort = new AbortController(); photoPending.clear(); openRows.clear();   // photos asked for the trip we left are dropped
  setMapFull(false);
  clearTimeout(typingTimer);
  $("add").reset();
  picked = null;
  hideSuggestions();
  message("");
  $("importText").value = "";
  $("importMsg").textContent = "";
  $("importMissing").hidden = true;
  $("importMissing").innerHTML = "";
}

function setTripHeading() {
  $("tripName").textContent = tripLabel(trip);
  document.title = t("tripPageTitle", { name: tripLabel(trip) });
}

function applyReadOnly() {
  const ro = !!trip?.readOnly;
  ["addBtn", "importBtn", "clear", "editTripBtn", "addDatesBtn"].forEach((id) => { $(id).disabled = ro; });
}

function openTrip(id, focus) {
  const found = Store.loadTrip(id);
  if (!found) return showNotFound(focus);
  if (trip?.id !== found.id) resetPlanner();
  // Just after a language switch the page reloaded: open the same view again (langKeep, i18n.js)
  const kept = history.state && history.state.view;
  if (kept !== undefined) {
    if (["city", "day", "budget", "todo"].includes(kept)) view = kept;
    try { const { view: _gone, ...rest } = history.state; history.replaceState(rest, ""); } catch { /* nothing to clean */ }
  }
  trip = found; stops = found.stops;
  unify(trip);
  lastTripId = found.id;
  staleLater = false;
  show("plannerView");
  setTripHeading();
  applyReadOnly();
  loadGoogleMaps();
  if (map) window.google?.maps?.event?.trigger?.(map, "resize");   // the map was created while hidden
  render();
  refreshStale();
  if (focus) $("tripName").focus();
}

// ---- notices ----
function noteSave(r, target) {
  if (r.ok) flags.saveFailed = false;
  else if (r.reason === "newer") { target.readOnly = true; if (target === trip) applyReadOnly(); }
  else flags.saveFailed = true;
  refreshNotice();
}

// Which notice applies right now: couldn't read > couldn't save > newer version > "we saved your stops"
function noticeFor() {
  if (flags.shareError) return { text: flags.shareError, warn: true, alert: true, button: t("tripsGotIt"),
    act: () => { flags.shareError = ""; refreshNotice(); (current === "plannerView" ? $("tripName") : $("tripsTitle")).focus(); } };
  if (flags.unreadable) return { text: t("tripsUnreadable"), warn: true, button: t("tripTryAgain"), act: () => location.reload() };
  if (flags.saveFailed) return { text: t("tripSaveFailed"), warn: true, alert: true };
  if (current === "plannerView" && trip?.readOnly) return { text: t("tripNewer"), warn: true };
  if (current === "tripsView" && !Store.loadTripsNotice()) {
    const first = Store.loadTrip("first");
    if (first && first.stops.length) {
      return { text: t("tripsMigrated", { n: first.stops.length, name: tripLabel(first) }), button: t("tripsGotIt"),
        act: () => { Store.saveTripsNotice(true); refreshNotice(); $("tripsTitle").focus(); } };
    }
  }
  return null;
}

function refreshNotice() {
  const box = $("pageNotice"), n = noticeFor();
  box.hidden = !n;
  box.replaceChildren();
  if (!n) return;
  const wrap = document.createElement("div");
  wrap.className = "notice" + (n.warn ? " warn" : "");
  wrap.setAttribute("role", n.alert ? "alert" : "status");
  const p = document.createElement("p");
  p.textContent = n.text;
  wrap.append(p);
  if (n.button) {
    const b = document.createElement("button");
    b.type = "button"; b.id = "noticeDismiss"; b.textContent = n.button;
    b.addEventListener("click", n.act);
    wrap.append(b);
  }
  box.append(wrap);
}

// ---- create and rename ----
const dlg = $("tripDialog");
let dlgMode = "new", dlgId = null;

function openTripDialog(mode, id) {
  dlgMode = mode; dlgId = id;
  const tr = mode === "edit" ? Store.loadTrip(id) : null;
  if (mode === "edit" && !tr) return renderList();
  $("tripDialogTitle").textContent = t(mode === "edit" ? "tripEditTitle" : "tripNewTitle");
  $("tripSubmit").textContent = t(mode === "edit" ? "tripSave" : "tripCreate");
  $("tripNameInput").value = tr ? tr.name : "";
  $("tripNameErr").hidden = true;
  $("tripDeleteRow").hidden = mode !== "edit";
  $("tripDates").hidden = mode !== "edit";          // dates are asked for when editing a trip, not when making one
  $("tripStartInput").value = tr?.startDate || "";
  $("tripEndInput").value = tr?.endDate || "";
  dateError("");
  fillCities(tr);
  dlg.showModal();
  $("tripNameInput").focus();
}

// ---- starting and ending city (ux.md Part D) ----
// Both selects offer "Any" and the trip's own cities (the same groups as By city), A to Z. A saved city with no places now
// stays as an extra "{city} (no places now)" option, so nothing she chose disappears. With no stops both are disabled.
const citySel = () => [$("tripStartCity"), $("tripEndCity")];

function fillCities(tr) {
  const box = $("tripCities");
  box.hidden = !tr || !!tr.readOnly;
  if (box.hidden) return;
  const cities = organize(tr.stops, tr).map((g) => g.city).filter((c) => c.length <= 120) // the longest name Store keeps
    .sort((a, b) => a.localeCompare(b, uiLocale()));
  const any = `<option value="">${esc(t("tripCityAny"))}</option>`;
  [["tripStartCity", tr.startCity], ["tripEndCity", tr.endCity]].forEach(([id, saved]) => {
    const here = saved ? Planner.matchCity(tr, tr.stops, saved) : null;
    const gone = saved && !here ? `<option value="${esc(saved)}" data-gone="1">${esc(t("tripCityNoPlaces", { city: saved }))}</option>` : "";
    $(id).innerHTML = any + gone + cities.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
    $(id).value = saved ? (here || saved) : "";
    $(id).disabled = !cities.length;
  });
  $("tripCitiesLive").textContent = "";
  $("tripCitiesKeeps").hidden = !hasOrder(tr);
  citiesHint();
}

// The sentence for a choice (Save and the live line use the same words)
function endsSentence(a, b) {
  if (a && b) return a === b ? t("tripCitiesRound", { city: a }) : t("tripCitiesBoth", { start: a, end: b });
  return a ? t("tripCitiesStart", { city: a }) : b ? t("tripCitiesEnd", { city: b }) : t("tripCitiesAny");
}

function citiesHint() {
  const gone = citySel().map((el) => el.selectedOptions[0]).find((o) => o?.dataset.gone);
  $("tripCitiesHint").textContent = $("tripStartCity").disabled ? t("tripCitiesNone") : gone ? t("tripCitiesGone", { city: gone.value }) : t("tripCitiesHint");
}

citySel().forEach((el) => el.addEventListener("change", () => {
  el.querySelectorAll("option[data-gone]").forEach((o) => { if (!o.selected) o.remove(); });   // picking another city drops the stale option
  $("tripCitiesLive").textContent = endsSentence($("tripStartCity").value, $("tripEndCity").value);
  citiesHint();
}));

function dateError(text) {
  $("tripDateErr").textContent = text;
  $("tripDateErr").hidden = !text;
  $("tripEndInput").toggleAttribute("aria-invalid", !!text);
  if (text) $("tripEndInput").focus();
}
$("tripClearDates").addEventListener("click", () => { $("tripStartInput").value = ""; $("tripEndInput").value = ""; dateError(""); $("tripStartInput").focus(); });

function dialogError(text) {
  $("tripNameErr").textContent = text;
  $("tripNameErr").hidden = false;
  $("tripNameInput").focus();
}

$("tripForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = $("tripNameInput").value.trim();
  if (!name) return dialogError(t("tripNeedName"));
  if (dlgMode === "new") {
    const r = Store.createTrip(name);
    if (!r.ok) return dialogError(t("tripSaveFailed"));
    dlg.close();
    go(r.trip.id);
    announce(t("tripCreated", { name }));
    $("name").focus();                              // ux A1: the cursor starts in Place name
    return;
  }
  const tr = Store.loadTrip(dlgId);
  if (!tr) { dlg.close(); return route(); }
  // One date given: a one-day trip. End before start: say so and stay in the sheet.
  const a = $("tripStartInput").value, b = $("tripEndInput").value;
  const start = a || b || null, end = b || a || null;
  if (start && end && end < start) return dateError(t("tripEndBeforeStart"));
  dateError("");
  const ch = reconcileDates(tr, start, end);
  // Start and end city: written with the rest; left alone when the selects aren't there (no stops, read-only)
  const ends = $("tripCities").hidden || $("tripStartCity").disabled ? null : { startCity: $("tripStartCity").value || null, endCity: $("tripEndCity").value || null };
  if (ch.fixed.length) return askFixed(ch.fixed, () => commitEdit(tr, name, start, end, ch, ends));
  commitEdit(tr, name, start, end, ch, ends);
});

// What new dates do to the saved plan: days outside them are dropped, their stops become unplanned.
// Stops with a fixed time on a dropped day are listed in `fixed`; their times are only cleared after the traveler agrees.
function reconcileDates(tr, start, end) {
  const dates = Planner.tripDates({ startDate: start, endDate: end });
  const old = Array.isArray(tr.days) ? tr.days : [];
  const keep = old.filter((d) => dates.includes(d.date));
  let days = [];
  if (keep.length) {                                 // new dates beyond the old plan join the nearest city
    let city = keep[0].city;
    days = dates.map((d) => { const k = keep.find((x) => x.date === d); if (k) city = k.city; return { date: d, city }; });
  }
  const live = new Set(days.map((d) => d.date));
  const fixed = [];
  let unplanned = 0;
  const next = tr.stops.map((s) => {
    if (!s.day || live.has(s.day)) return s;
    unplanned++;
    if (TIME_RE.test(s.time)) fixed.push(s);
    const { day, keepDay, time, ...rest } = s;       // applied only after the check below (time is dropped with its day)
    return rest;
  });
  return { days, stops: next, fixed, unplanned, removed: old.length - keep.length };
}

function askFixed(list, proceed) {
  const names = listOf(list.map((s) => s.name));
  $("fixedAlertBody").textContent = t("datesFixedBody", { n: list.length, names });
  $("fixedAlert").showModal();
  $("fixedAlertCancel").focus();
  $("fixedAlertOk").onclick = () => { $("fixedAlert").close(); proceed(); };
}
$("fixedAlertCancel").addEventListener("click", () => { $("fixedAlert").close(); $("tripEndInput").focus(); });

function commitEdit(tr, name, start, end, ch, ends) {
  const same = !ends || ((tr.startCity || null) === ends.startCity && (tr.endCity || null) === ends.endCity);
  const r = Store.updateTrip(tr, { name, startDate: start, endDate: end, days: ch.days.length ? ch.days : null, ...(same ? {} : ends) });
  if (!r.ok) return dialogError(t(r.reason === "newer" ? "tripNewer" : "tripSaveFailed"));
  const changed = ch.stops.some((s, i) => s !== tr.stops[i]);
  if (changed) { const r2 = Store.saveStops(tr, ch.stops); if (!r2.ok) return dialogError(t("tripSaveFailed")); }
  dlg.close();
  if (trip?.id === dlgId) {
    const fresh = Store.loadTrip(dlgId);
    if (fresh) { trip = fresh; stops = fresh.stops; }
    if (ch.removed || ch.unplanned) moveInfo = new Map();
    setTripHeading(); render();
  } else renderList();
  const parts = [];
  if (name !== tr.name) parts.push(t("tripRenamed", { name }));
  if (ch.removed) parts.push(t("tripDaysRemoved", { n: ch.removed }));
  if (ch.unplanned) parts.push(t("tripStopsUnplanned", { n: ch.unplanned }));
  if (ch.fixed.length) parts.push(t("tripTimesCleared", { n: ch.fixed.length }));
  if (!same) parts.push(endsSentence(ends.startCity, ends.endCity));
  announce(parts.length ? parts.join(" ") : t("tripRenamed", { name }));
}

$("tripCancel").addEventListener("click", () => dlg.close());
let dlgOpener = null;   // id of the setup button that opened the sheet (it is redrawn by render, so focus goes to its replacement)
dlg.addEventListener("close", () => {
  const back = dlgOpener && $(dlgOpener);
  dlgOpener = null;
  if (back) return back.focus();
  // The card or button that opened the sheet may have been redrawn; put focus on its replacement
  if (dlgMode === "edit" && (!document.activeElement || document.activeElement === document.body)) {
    (current === "plannerView" ? $("editTripBtn") : $("tripsView").querySelector(`.tripEdit[data-trip="${CSS.escape(dlgId)}"]`))?.focus();
  }
});

$("newTripBtn").addEventListener("click", () => openTripDialog("new"));
$("createFirstBtn").addEventListener("click", () => openTripDialog("new"));
$("editTripBtn").addEventListener("click", () => trip && openTripDialog("edit", trip.id));
$("tripsView").addEventListener("click", (e) => {
  const b = e.target.closest(".tripEdit");
  if (b) openTripDialog("edit", b.dataset.trip);
  const sh = e.target.closest(".tripShare");
  if (sh) shareTrip(sh.dataset.share, sh);
});

// ---- delete (with stops: an alert; without: at once, with Undo) ----
const alertBox = $("tripAlert");
let toastTimer = null, toastAct = null, toastTrip = null;   // toastAct: what the toast's button does (Undo, Move)

$("tripDeleteBtn").addEventListener("click", () => {
  const id = dlgId, tr = Store.loadTrip(id);
  dlg.close();
  if (!tr) return route();
  if (!tr.stops.length) return deleteNow(tr);
  $("tripAlertTitle").textContent = t("tripDeleteTitle", { name: tripLabel(tr) });
  $("tripAlertBody").textContent = t("tripDeleteBody", { n: tr.stops.length });
  alertBox.dataset.id = id;
  alertBox.showModal();
  $("tripAlertCancel").focus();
});

$("tripAlertCancel").addEventListener("click", () => alertBox.close());
$("tripAlertDelete").addEventListener("click", () => {
  const tr = Store.loadTrip(alertBox.dataset.id);
  alertBox.close();
  if (tr) deleteNow(tr, false); else route();
});

// After a delete from the planner, go to the list; focus goes to the next card, or New trip.
function deleteNow(tr, withUndo = true) {
  const order = Store.listTrips().map((x) => x.id);
  const at = order.indexOf(tr.id);
  if (!Store.deleteTrip(tr.id)) { flags.saveFailed = true; return refreshNotice(); }
  const wasOpen = trip?.id === tr.id;
  if (wasOpen) { lastTripId = null; go(null, { replace: true }); } else renderList();
  const left = order.filter((id) => id !== tr.id);
  const next = left.length ? cardLink(left[Math.min(Math.max(at, 0), left.length - 1)]) : null;
  (next || (left.length ? $("newTripBtn") : $("createFirstBtn"))).focus();
  announce(t("tripDeleted", { name: tripLabel(tr) }));
  if (withUndo) showToast(t("tripDeleted", { name: tripLabel(tr) }), { act: () => undoDelete(tr) }); else hideToast();
}

function showToast(text, { label = t("tripUndo"), act = null, trip: forTrip = null } = {}) {
  toastAct = act; toastTrip = forTrip;
  $("tripToastText").textContent = text;
  $("tripToastUndo").textContent = label;
  $("tripToastUndo").hidden = !act;              // a plain message (Link copied) has no button
  $("tripToast").hidden = false;
  startToastTimer();
}
function startToastTimer() { clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, 15000); }
function hideToast() { clearTimeout(toastTimer); $("tripToast").hidden = true; toastAct = null; toastTrip = null; }
// The 15 seconds wait while the pointer or keyboard focus is on the toast
$("tripToast").addEventListener("mouseenter", () => clearTimeout(toastTimer));
$("tripToast").addEventListener("focusin", () => clearTimeout(toastTimer));
$("tripToast").addEventListener("mouseleave", () => { if (toastAct && !$("tripToast").contains(document.activeElement)) startToastTimer(); });
$("tripToast").addEventListener("focusout", () => { if (toastAct) startToastTimer(); });

$("tripToastUndo").addEventListener("click", () => {
  const act = toastAct;
  hideToast();
  act?.();
});

function undoDelete(tr) {
  const r = Store.restoreTrip(tr);
  if (!r.ok) { flags.saveFailed = true; return refreshNotice(); }
  if (current === "tripsView") { renderList(); (cardLink(tr.id) || $("tripsTitle")).focus(); }
  announce(t("tripRestored", { name: tripLabel(tr) }));
}

// ---- another tab changed a trip, or sync brought one from the account (sync.js) ----
Store.onTripsChanged(({ id, deleted }) => {
  if (current === "tripsView") renderList();
  else if (current === "tripNotFound" && !deleted && (id === null || id === new URLSearchParams(location.search).get("trip"))) route();
  else if (current === "plannerView" && trip && (id === null || id === trip.id)) {
    const fresh = Store.loadTrip(trip.id);
    if (!fresh) return showNotFound(false);         // deleted over there; this tab shows the can't-find state
    trip = fresh; stops = fresh.stops;
    unify(trip);
    setTripHeading(); applyReadOnly(); render();
  }
  refreshNotice();
});

// ---------- Day by day plan (Phase 1) ----------

// Design: docs/design/trips-and-days/ux.md Part B and ui-phase1.md. The plan (trip.days, each stop's day, time and
// keepDay) is saved with the trip. Opening hours are NOT: they live in hoursMap for this visit only.
let view = "city";             // "city" | "day" | "budget" | "todo" (kept for this visit only)
let dayShown = null;           // "YYYY-MM-DD" | "all" | "unplanned"
let replanning = false;        // the setup is shown again over an existing plan
let setup = null;              // { key, counts: [{ city, days, stops }] } while the setup is on screen
let hoursMap = new Map();      // stop id -> hours entry, this visit only
let hoursChecked = false;      // a check ran for this trip this visit
let moveInfo = new Map();      // stop id -> { from, to } for stops the plan moved because they were closed
let hoursRun = null;           // AbortController while hours are being checked
let pickerHtml = "";           // the day picker's options; rebuilt only when they change (keeps focus in the select)

function resetDayState() {
  hoursRun?.abort();
  view = "city"; dayShown = null; replanning = false; setup = null;
  hoursMap = new Map(); hoursChecked = false; moveInfo = new Map(); pickerHtml = "";
  suggMoreOpen = false; lastChange = null;
  $("hoursProgress").hidden = true; $("hoursNotice").hidden = true; $("hoursNote").hidden = true;
  $("hotelName").value = ""; $("hotelMsg").textContent = ""; $("hotelBox").open = false;
  hideHotelSuggest();
  if (toastTrip && toastTrip !== trip?.id) hideToast();
}

// ---- dates and times, written in the app language ----
const isoMs = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const fmtDate = (d, o) => new Intl.DateTimeFormat(uiLocale(), { timeZone: "UTC", ...o }).format(isoMs(d));
const dayShort = (d) => fmtDate(d, { weekday: "short", month: "short", day: "numeric" });
const dayLong = (d) => fmtDate(d, { weekday: "long", month: "short", day: "numeric" });
const weekdayName = (wd) => new Intl.DateTimeFormat(uiLocale(), { weekday: "long", timeZone: "UTC" }).format(Date.UTC(2023, 0, 1 + wd));
const weekdayOf = (d) => new Date(isoMs(d)).getUTCDay();
const fmtClock = (hhmm) => new Intl.DateTimeFormat(uiLocale(), { hour: "numeric", minute: "2-digit", timeZone: "UTC" })
  .format(Date.UTC(1970, 0, 1, +hhmm.slice(0, 2), +hhmm.slice(3, 5)));
const listOf = (a) => new Intl.ListFormat(uiLocale(), { style: "long", type: "conjunction" }).format(a);
const rangeText = (a, b) => new Intl.DateTimeFormat(uiLocale(), { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).formatRange(isoMs(a), isoMs(b));
function localToday() {
  const d = new Date(), p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const hhmm = (min) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

// ---- the plan in the open trip ----
const tripDateList = () => Planner.tripDates(trip);
const plannedDays = () => { const ok = new Set(tripDateList()); return (Array.isArray(trip.days) ? trip.days : []).filter((d) => ok.has(d.date)); };
const hasPlan = () => !!trip && plannedDays().length > 0;
const stayFor = (city) => (Array.isArray(trip.stays) ? trip.stays.find((x) => x.city === city) : null) || null;
const stopById = (id) => stops.find((s) => s.id === id);
function replaceStop(next) { setStops(stops.map((s) => (s.id === next.id ? next : s))); }
function unplannedList() {
  const ids = new Set(Planner.unplannedStops(trip, stops));
  return stops.filter((s) => ids.has(s.id));
}
function defaultDay(dates) {
  const today = localToday();
  return dates.includes(today) ? today : dates[0] || "unplanned";
}
const delButton = (s) => (trip.readOnly ? "" : `<button class="del" data-del="${esc(s.id)}" title="${esc(t("removeStop"))}" aria-label="${esc(t("removeStopNamed", { name: s.name }))}">${esc(t("removeStop"))}</button>`);

// ---------- Suggestions: the app recommends, the traveler taps (ux.md Part C, ui-phase1.md section 13) ----------
// Planner.suggest reads the saved plan. Nothing changes until a button is tapped; every tap can be undone.
// A card replaces the plain note about the same problem; "Not now" brings the note back.
const SUGG_CAP = 3;            // cards per view; the rest wait behind "Show n more"
let suggMoreOpen = false;      // "Show n more" is open
let lastChange = null;         // { undo, after, tripId, id }: the last applied suggestion, until the next change
let sg = { mode: "city", items: [], hidden: [], shown: new Set(), extra: 0 };   // this render's suggestions

const hashText = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
const suggDomId = (id) => "sg-" + hashText(id);
const fingerprint = () => JSON.stringify([trip.startDate, trip.endDate, trip.days, trip.dismissed, stops]);
const undoReady = () => { if (lastChange && (!trip || lastChange.tripId !== trip.id || lastChange.after !== fingerprint())) lastChange = null; return !!lastChange; };
const fmtNum = (n) => new Intl.NumberFormat(uiLocale(), { maximumFractionDigits: 1 }).format(n);
const shortDate = (d) => fmtDate(d, { month: "short", day: "numeric" });
const nameList = (a) => (a.length <= 2 ? listOf(a) : t("tripCitiesMore", { names: listOf(a.slice(0, 2)), n: a.length - 2 }));

// Every suggestion for the plan on screen (empty without a finished plan, on a read-only trip, or if the planner fails).
function suggRaw() {
  if (!trip || trip.readOnly || !hasPlan() || replanning) return { list: [], hid: [] };
  try {
    const h = hoursRun ? new Map() : hoursMap;      // no opening-hours cards while the check runs
    return { list: Planner.suggest(trip, stops, null, h), hid: Planner.hiddenSuggestions(trip, stops, null, h) };
  } catch { return { list: [], hid: [] }; }
}

// mode "city": only duplicates, in the By city list. mode "day": everything that has a day, ranked.
function suggCompute(mode) {
  sg = { mode, items: [], hidden: [], shown: new Set(), extra: 0 };
  const { list, hid } = suggRaw();
  if (!list.length && !hid.length) return sg;
  const order = mode === "city" ? organize().flatMap((g) => g.stops.map((s) => s.id))
    : plannedDays().flatMap((d) => Planner.dayStops(trip, stops, d.date).map((s) => s.id));
  const place = (s) => {
    if (s.kind === "duplicate") {          // under the first of the pair, in the order she reads
      const at = s.where.stopIds.filter((id) => order.includes(id)).sort((a, b) => order.indexOf(a) - order.indexOf(b))[0];
      return at ? { s, date: stopById(at)?.day || null, stop: at } : null;
    }
    if (mode === "city") return null;
    return { s, date: s.where.date, stop: ["closedAll", "fixedClosed"].includes(s.kind) ? s.where.stopIds[0] : null };
  };
  const ok = (x) => x && (mode === "city" || (x.date && plannedDays().some((d) => d.date === x.date)));
  sg.items = list.map(place).filter(ok);
  sg.hidden = hid.map(place).filter(ok);
  const scope = mode === "city" ? sg.items : /^\d{4}-/.test(dayShown || "") ? sg.items.filter((x) => x.date === dayShown) : [];
  sg.extra = Math.max(0, scope.length - SUGG_CAP);
  (suggMoreOpen ? scope : scope.slice(0, SUGG_CAP)).forEach((x) => sg.shown.add(x.s.id));
  return sg;
}
const shownWhere = (pred) => sg.items.filter((x) => sg.shown.has(x.s.id) && pred(x));
const dayCards = (date) => shownWhere((x) => x.date === date && ["cityOver", "farTown", "dayFull"].includes(x.s.kind));
const stopCard = (id, kinds) => shownWhere((x) => x.stop === id && kinds.includes(x.s.kind))[0];
const legCard = (a, b) => shownWhere((x) => x.s.id === `far:${a}-${b}`)[0];

function suggMsg(s) {
  const p = s.params;
  switch (s.kind) {
    case "cityOver": return t("planOver", { city: p.city, needed: p.needed, given: p.given });
    case "dayFull": return t("suggDayFull", { hours: fmtNum(p.hours), n: p.n });
    case "farTown": return t("suggFarTown", { town: p.town, host: p.host, h: fmtNum(p.h) });
    case "closedAll": return t("suggClosedAll", { stop: p.stop, city: p.city });
    case "fixedClosed": return t("suggFixedClosed", { stop: p.stop, day: dayShort(p.date), time: fmtClock(p.time) });
    case "farApart": return t("suggFar", { min: p.min });
    default: return t("suggDupMsg", { a: p.a, b: p.b });
  }
}

// The label and the small text of one option (strings-phase1.md section 11).
function suggOpt(s, o) {
  const p = o.params || {}, h = o.hint || {}, hint = [];
  const unplanned = () => { if (h.unplanned?.length) hint.push(t("suggHintUnplanned", { names: nameList(h.unplanned) })); };
  const ends = () => { if (h.endDate) hint.push(t("suggHintEndMoves", { date: shortDate(h.endDate) })); };
  const frees = () => { if (h.frees) hint.push(t("suggHintFrees", { city: h.frees })); };
  let label = "";
  switch (o.id) {
    case "useDay": label = t("suggUseDay", { donor: p.donor }); unplanned(); break;
    case "unplan":
      if (s.kind === "cityOver") { label = t("suggMoveNUnplanned", { n: p.n }); unplanned(); }
      else if (s.kind === "farTown") { label = t("moveToUnplanned"); unplanned(); frees(); }
      else if (s.kind === "closedAll") label = t("moveToUnplanned");
      else label = t("suggMoveStopUnplanned", { stop: p.stop });
      break;
    case "addDay": label = t("suggAddDay"); ends(); break;
    case "moveToDay": label = t("suggMoveStopTo", { stop: p.stop, day: dayShort(p.day) }); break;
    case "dayTrip": label = t("suggDayTripFrom", { host: p.host }); hint.push(t("suggCostDays", { n: 0 })); break;
    case "overnight": label = t("suggStayNight", { town: p.town }); hint.push(t("suggCostDays", { n: 1 })); break;
    case "joinHost": label = t("suggAddToHost", { host: p.host }); frees(); break;
    case "addOpenDay": label = t("suggAddOpenDay", { date: dayShort(p.date) }); ends();
      if (h.startDate) hint.push(t("suggHintStartMoves", { date: shortDate(h.startDate) })); break;
    case "keep": label = t("suggKeepIt"); hint.push(t("suggHintKeepClosed")); break;
    case "setTime": label = t("suggChangeTimeTo", { time: fmtClock(p.time) }); break;
    case "checkHours": label = t("suggCheckHours"); break;
    case "unpin": label = t("suggUnpinMove", { day: dayShort(p.day) }); hint.push(t("suggHintTicket")); break;
    case "transit": label = t("suggUseTransit"); break;
    case "merge": label = t("suggMerge", { name: p.name }); hint.push(t("suggHintMerge")); break;
    default: label = t("suggKeepBoth"); hint.push(t("suggHintKeepBoth"));
  }
  return { label, hint: hint.join(" ") };
}

function suggActionsHtml(s) {
  const btns = s.options.map((o) => {
    const v = suggOpt(s, o), cls = `${o.primary ? "btnPrimary" : "btnSecondary"} suggBtn`;
    const hint = v.hint ? `<span class="sr">. </span><span class="suggBtnHint">${esc(v.hint)}</span>` : "";
    if (o.apply?.type === "link") {
      const stop = stopById(o.apply.stopId);
      return `<a class="${cls}" href="${esc(stop ? placeLink(stop) : "#")}" target="_blank" rel="noopener noreferrer"><span class="suggBtnLabel">${esc(v.label)} <span aria-hidden="true">↗</span><span class="sr">${esc(t("footerNewTab"))}</span></span></a>`;
    }
    return `<button type="button" class="${cls}" data-opt="${esc(o.id)}"><span class="suggBtnLabel">${esc(v.label)}</span>${hint}</button>`;
  }).join("");
  return `<div class="suggActions">${btns}<button type="button" class="link suggNot">${esc(t("suggNotNow"))}</button></div>`;
}

function suggCardHtml(x) {
  const s = x.s, dom = suggDomId(s.id), dup = s.kind === "duplicate";
  const compare = dup ? `<ul class="suggCompare">${s.where.stopIds.map(stopById).filter(Boolean).map((o) =>
    `<li><strong>${esc(o.name)}</strong><span>${esc(o.formatted)}</span></li>`).join("")}</ul>` : "";
  const both = dup && s.params.bothFixed ? `<p class="suggDetail">${esc(t("suggDupBothFixed"))}</p>` : "";
  return `<div class="notice suggCard${dup ? " suggDup" : ""}" id="${dom}" role="group" aria-labelledby="${dom}-l ${dom}-m" tabindex="-1" data-sugg="${esc(s.id)}" data-kind="${esc(s.kind)}">
    <p class="suggEyebrow" id="${dom}-l">${esc(t(dup ? "suggDupTitle" : "suggLabel"))}</p>
    <p class="suggMsg" id="${dom}-m">${esc(suggMsg(s))}</p>${compare}${both}${suggActionsHtml(s)}</div>`;
}

function suggLegHtml(x) {
  const dom = suggDomId(x.s.id);
  return `<li class="hop walk far suggLeg" id="${dom}" role="group" aria-labelledby="${dom}-m" tabindex="-1" data-sugg="${esc(x.s.id)}" data-kind="far">
    <span class="ico ico-warn" aria-hidden="true"></span><span id="${dom}-m">${esc(suggMsg(x.s))}</span>${suggActionsHtml(x.s)}</li>`;
}

function transitLegHtml(a, b) {
  const link = `https://www.google.com/maps/dir/?api=1&travelmode=transit&origin=${a.lat},${a.lng}&destination=${b.lat},${b.lng}`;
  return `<li class="hop walk transit"><span>${esc(t("legTransit", { min: Planner.RULES.transitMin }))}</span>
    <a class="rowBtn" href="${esc(link)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(t("legDirectionsNamed", { from: a.name, to: b.name }))}">${esc(t("legDirections"))} <span aria-hidden="true">↗</span><span class="sr">${esc(t("footerNewTab"))}</span></a>
    ${trip.readOnly ? "" : `<button type="button" class="rowBtn" data-act="walk" data-a="${esc(a.id)}" data-b="${esc(b.id)}" aria-label="${esc(t("legWalkNamed", { from: a.name, to: b.name }))}">${esc(t("legWalkInstead"))}</button>`}</li>`;
}

function suggSummaryHtml() {
  const n = sg.items.length, h = sg.hidden.length;
  if (!n && !h) return "";
  return `<div id="suggSummary" class="suggSummary"><div class="suggSummaryRow">
    <p id="suggCount" class="suggCount">${esc(n ? t(sg.mode === "city" ? "suggDupCount" : "suggCount", { n }) : t("suggNone"))}</p>
    <button type="button" id="suggReview" class="btnSecondary" aria-label="${esc(t("suggReviewLabel"))}"${n ? "" : " hidden"}>${esc(t("suggReview"))}</button></div>
    ${n ? `<p class="suggIntro muted">${esc(t("suggIntro"))}</p>` : ""}
    ${h ? `<button type="button" id="suggShowHidden" class="link">${esc(t("suggHidden", { n: h }))}</button>` : ""}</div>`;
}
const suggMoreHtml = () => (sg.extra ? `<p class="suggMoreRow"><button type="button" id="suggMore" class="link" aria-expanded="${suggMoreOpen}">${esc(suggMoreOpen ? t("suggFewer") : t("suggMore", { n: sg.extra }))}</button></p>` : "");
const undoLastHtml = () => `<button type="button" id="undoLastBtn" class="btnSecondary"${undoReady() ? "" : " hidden"}>${esc(t("suggUndoLast"))}</button>`;

// ---- tapping ----
function writePlan(nextTrip, nextStops) {
  const patch = Planner.tripPatch(nextTrip);
  noteSave(Store.updateTrip(trip, patch), trip);
  Object.assign(trip, patch);
  setStops(nextStops);
  save();
}

function focusCard(id, firstButton = false) {
  const el = [...document.querySelectorAll(".suggCard, .suggLeg")].find((c) => c.dataset.sugg === id);
  if (!el) return false;
  (firstButton ? el.querySelector(".suggBtn") || el : el).focus();
  return true;
}
function focusHeading(city) {
  if (view === "city") ([...$("groups").querySelectorAll(".cityName[data-city]")].find((e) => e.dataset.city === city) || $("groups").querySelector(".cityName[data-city]"))?.focus();
  else $("dayBody").querySelector(".dayHeading")?.focus();
}
const leftText = () => (sg.items.length ? t("suggLeft", { n: sg.items.length }) : t("suggAllDone"));
const newSuggText = (before) => { const n = sg.items.filter((x) => !before.has(x.s.id)).length; return n ? " " + t("suggNew", { n }) : ""; };

// What the tap did, in the traveler's words (strings-phase1.md "Results").
function suggResult(s, o, r) {
  const p = o.params || {}, byId = (id) => r.stops.find((x) => x.id === id) || stops.find((x) => x.id === id);
  const moved = r.unplanned.length ? t("suggMovedUnplanned", { n: r.unplanned.length, names: nameList(r.unplanned.map((id) => byId(id)?.name || "")) }) : "";
  const end = r.trip.endDate;
  switch (o.id) {
    case "useDay": return [t("suggDoneUseDay", { donor: p.donor, city: p.city }), moved].filter(Boolean).join(" ");
    case "addDay": return end && end !== trip.endDate ? t("suggDoneAddDayEnd", { city: p.city || s.params.city, date: shortDate(end) }) : t("suggDoneAddDay", { city: p.city || s.params.city });
    case "unplan": return moved || t("movedUnplanned", { name: p.stop || "" });
    case "moveToDay": return t("moved", { name: p.stop, date: dayLong(p.day) });
    case "dayTrip": return t("suggDoneDayTrip", { town: p.town, host: p.host });
    case "overnight": return t("suggDoneNight", { town: p.town });
    case "joinHost": return t("suggDoneToHost", { town: s.params.town, host: p.host });
    case "addOpenDay": return t("suggDoneOpenDay", { date: dayShort(p.date), city: p.city, stop: p.stop });
    case "keep": return t("suggDoneKeep", { stop: p.stop });
    case "setTime": return t("fixedSaved", { name: p.stop, time: fmtClock(p.time) });
    case "unpin": return t("suggDoneUnpin", { stop: p.stop, day: dayShort(p.day) });
    case "transit": return t("suggDoneTransit");
    case "merge": return t("suggDoneMerge", { gone: p.drop, kept: p.keep });
    default: return t("suggDoneKeepBoth");
  }
}

function applySugg(id, optId, card) {
  if (!trip || trip.readOnly) return;
  const cur = suggRaw().list.find((s) => s.id === id);
  if (!cur) { announce(t("suggStale")); render(); return; }
  const o = optId === "notNow" ? null : cur.options.find((x) => x.id === optId);
  if (optId !== "notNow" && !o) { announce(t("suggStale")); render(); return; }
  card?.querySelectorAll("button").forEach((b) => { b.disabled = true; });
  const host = sg.items.find((x) => x.s.id === id);
  const city = (host?.stop && stopById(host.stop)?.city) || cur.where.city;
  let r;
  try { r = Planner.applySuggestion(trip, stops, cur, optId, hoursMap); } catch { r = { ok: false }; }
  if (!r.ok) {
    card?.querySelectorAll("button").forEach((b) => { b.disabled = false; });
    if (card && !card.querySelector(".suggErr")) card.querySelector(".suggActions").insertAdjacentHTML("beforebegin", `<p class="fieldErr suggErr" role="alert">${esc(t("suggFailed"))}</p>`);
    return;
  }
  const text = o ? suggResult(cur, o, r) : "";
  writePlan(r.trip, r.stops);
  lastChange = o ? { undo: r.undo, tripId: trip.id, after: fingerprint(), id } : null;
  for (const sid of [...r.unplanned, ...r.removed]) moveInfo.delete(sid);
  render();
  focusHeading(city);
  if (o) {
    announce(`${text} ${leftText()}`);
    showToast(text, { act: undoLast, trip: trip.id });
  } else { hideToast(); announce(`${t("suggDismissed")} ${leftText()}`); }
}

function undoLast() {
  const c = lastChange;
  if (!c || !undoReady()) { hideToast(); lastChange = null; if (trip) render(); return; }
  writePlan(c.undo.trip, c.undo.stops);
  lastChange = null; hideToast();
  render();
  if (!focusCard(c.id, true)) focusHeading();
  announce(t("suggUndone"));
}

function suggClick(e) {
  if (!trip) return false;
  const btn = e.target.closest("button");
  if (!btn) return false;
  const card = btn.closest(".suggCard, .suggLeg");
  if (card && btn.classList.contains("suggBtn")) { applySugg(card.dataset.sugg, btn.dataset.opt, card); return true; }
  if (card && btn.classList.contains("suggNot")) { applySugg(card.dataset.sugg, "notNow", card); return true; }
  if (btn.id === "suggReview") {
    const first = sg.items[0];
    if (!first) return true;
    if (sg.mode === "day") { dayShown = first.date; suggMoreOpen = false; }
    render();
    focusCard(first.s.id);
    return true;
  }
  if (btn.id === "suggMore") { suggMoreOpen = !suggMoreOpen; render(); $("suggMore")?.focus(); return true; }
  if (btn.id === "undoLastBtn") { undoLast(); return true; }
  if (btn.id === "suggShowHidden") {
    const patch = Planner.tripPatch(Planner.showHidden(trip));
    noteSave(Store.updateTrip(trip, patch), trip);
    Object.assign(trip, patch);
    render();
    announce(sg.items.length ? t("suggCount", { n: sg.items.length }) + "." : t("suggNone"));
    const first = sg.items[0];
    if (!(first && focusCard(first.s.id))) $("suggReview")?.focus();
    return true;
  }
  return false;
}
$("groups").addEventListener("click", suggClick);

// "Walk instead": puts a leg back on foot
function walkInstead(a, b) {
  if (!trip || trip.readOnly) return;
  const patch = Planner.tripPatch(Planner.setTransit(trip, a, b, false));
  noteSave(Store.updateTrip(trip, patch), trip);
  Object.assign(trip, patch);
  render();
  if (!focusCard(`far:${a}-${b}`)) focusHeading();
}

// Must-see: a stop she has marked is never moved by a suggestion
function toggleMust(id) {
  const s = stopById(id);
  if (!s || trip.readOnly) return;
  const on = s.must !== true, next = { ...s };
  if (on) next.must = true; else delete next.must;
  replaceStop(next); save(); render();
  announce(t(on ? "mustOn" : "mustOff", { name: s.name }));
  focusRow(id, "must");
}
const mustBadge = (s, hide) => (s.must === true ? ` <span class="mustBadge"${hide ? ' aria-hidden="true"' : ""}><span class="ico ico-star-fill" aria-hidden="true"></span>${esc(t("mustLabel"))}</span>` : "");
const mustButton = (s) => `<button type="button" class="rowBtn mustBtn" data-act="must" data-id="${esc(s.id)}" aria-pressed="${s.must === true}" aria-label="${esc(t("mustNamed", { name: s.name }))}"><span class="ico ${s.must === true ? "ico-star-fill" : "ico-star"}" aria-hidden="true"></span>${esc(t("mustLabel"))}</button>`;

// How many suggestions a stop she just added is part of (for the status line)
const dupCountFor = (id) => suggRaw().list.filter((s) => s.kind === "duplicate" && s.where.stopIds.includes(id)).length;

// Day trip and night away labels (ux.md C7)
function dayTypeHtml(d, i) {
  const days = plannedDays();
  if (d.type === "dayTrip") {
    return `<p class="dayTag dayTrip">${esc(t("dayTripTag", { host: d.host }))}</p>
      <p class="dayNote"><span>${esc(t("dayTripMeta", { h: fmtNum((d.eachWayMin || 0) / 60), time: fmtClock("08:30") }))}</span></p>`;
  }
  if (d.type === "overnight") {
    return `<p class="dayTag dayNight"><span class="ico ico-house" aria-hidden="true"></span>${esc(t("nightTag", { town: d.city }))}</p>
      <p class="dayNote"><span>${esc(t("nightHotel"))}</span></p>`;
  }
  if (days[i + 1]?.type === "overnight") return `<p class="dayNote"><span>${esc(t("nightBefore", { town: days[i + 1].city }))}</span></p>`;
  if (days[i - 1]?.type === "overnight") return `<p class="dayNote"><span>${esc(t("nightAfter"))}</span></p>`;
  return "";
}

// ---- the By city | By day switch ----
function renderSwitch() {
  const hasDates = tripDateList().length > 0, can = hasDates && stops.length > 0;
  if (view === "day" && !can) view = "city";
  const radios = document.querySelectorAll('input[name="planView"]');
  radios.forEach((r) => { r.checked = r.value === view; if (r.value === "day") r.disabled = !can; });   // Budget needs no dates: never disabled
  $("viewSwitchNote").hidden = can || view === "budget" || view === "todo";
  $("viewSwitchNoteText").textContent = t(hasDates ? "planNeedStops" : "planNeedDates");
  $("addDatesBtn").hidden = hasDates;
}

document.querySelectorAll('input[name="planView"]').forEach((r) => r.addEventListener("change", () => {
  if (!r.checked) return;
  view = r.value; replanning = false; suggMoreOpen = false;
  render();
  syncPhotosNote();
}));
$("addDatesBtn").addEventListener("click", () => { if (trip) { openTripDialog("edit", trip.id); $("tripStartInput").focus(); } });

// ---- the setup: how many days in each city ----
function currentCounts() {
  const sug = Planner.suggestDays(trip, stops);
  if (!(replanning && hasPlan())) return sug;
  const per = Object.create(null);
  plannedDays().forEach((d) => { per[d.city] = (per[d.city] || 0) + 1; });
  return sug.map((c) => ({ ...c, days: per[c.city] || 0 }));
}

function renderSetup() {
  const dates = tripDateList(), total = dates.length;
  const key = [trip.id, total, replanning, trip.startCity || "", trip.endCity || "", (trip.cityOrder || []).join("|"), stops.map((s) => s.city).join("|")].join("~");
  if (!setup || setup.key !== key) setup = { key, counts: currentCounts() };
  const counts = setup.counts, one = counts.length <= 1;
  if (one && counts[0]) counts[0].days = total;
  const colors = new Map(organize().map((g) => [g.city, g.color]));
  const order = Planner.cityOrder(trip, stops), from = order.find((g) => g.start), to = order.find((g) => g.end);
  const tagOf = (city) => {
    const g = order.find((o) => o.city === city);
    return !g || !(g.start || g.end) ? "" : ` <span class="cityTag">${esc(t(g.start && g.end ? "cityTagBoth" : g.start ? "cityTagStart" : "cityTagEnd"))}</span>`;
  };
  const rows = counts.map((c) => `<li class="cityDay">
      <span class="cityName"><span class="dot" style="background:${esc(colors.get(c.city) || COLORS[0])}"></span><span class="cityLabel">${esc(Array.isArray(c.cities) && c.cities.length > 1 ? c.cities.join(" + ") : c.city)}${tagOf(c.city)}</span></span>
      <span class="stepper" role="group" aria-label="${esc(t("planDaysIn", { city: c.city }))}">
        <button type="button" class="stepBtn minus" data-city="${esc(c.city)}" aria-label="${esc(t("planFewer", { city: c.city }))}"></button>
        <output class="stepVal">${Number(c.days) || 0}</output>
        <button type="button" class="stepBtn plus" data-city="${esc(c.city)}" aria-label="${esc(t("planMore", { city: c.city }))}"></button>
      </span>
      <span class="cityStops">${esc(t("stopsCount", { n: c.stops }))}</span>
    </li>`).join("");
  $("daySetup").innerHTML = `
    <h3 id="daySetupTitle">${esc(t("planTitle"))}</h3>
    <p class="muted" id="daySetupRange">${esc(t("planRange", { range: rangeText(dates[0], dates[total - 1]), n: total }))}</p>
    ${one ? "" : endsHtml(from, to)}
    ${one ? `<p class="daySetupQ" id="daySetupQ">${esc(t("planAllIn", { n: total, city: counts[0]?.city || "" }))}</p>`
      : `<p class="daySetupQ" id="daySetupQ">${esc(t("planHowMany"))}</p><ul class="cityDays" aria-labelledby="daySetupQ">${rows}</ul>`}
    <p id="daySetupCount" class="daySetupCount" role="status"${one ? " hidden" : ""}></p>
    <div id="daySetupOver"></div>
    <div id="daySetupConflict"></div>
    <p id="daySetupFix" class="daySetupFix" hidden></p>
    <p id="daySetupKey" class="daySetupKey"${getKey() ? " hidden" : ""}><a href="#keyBox">${esc(t("planNeedKey"))}</a></p>
    <button type="button" id="planDaysBtn" class="btnPrimary" aria-describedby="daySetupFix" disabled>${esc(t("planButton"))}</button>`;
  updateSetup();
}

// "Starts in Milano. Ends in Roma. [Change]" and, for a round trip, how its days are laid out (ux.md D3, D5)
function endsHtml(from, to) {
  const a = from?.city, b = to?.city, manual = hasOrder(trip) && orderInfo().movable >= 2;
  const base = a && b ? (a === b ? t("planStartsEndsIn", { city: a }) : `${t("planStartsIn", { city: a })} ${t("planEndsIn", { city: b })}`)
    : a ? t("planStartsIn", { city: a }) : b ? t("planEndsIn", { city: b }) : "";
  const line = manual ? [base, t("orderStateYours")].filter(Boolean).join(" ") : base || t("planAppPicks");
  const btn = trip.readOnly ? "" : ` <button type="button" id="daySetupEndsBtn" class="link" aria-label="${esc(t("planEndsLabel"))}">${esc(t(a || b ? "planEndsChange" : "planEndsSet"))}</button>`;
  const order = manual && !trip.readOnly ? ` <button type="button" id="daySetupOrderBtn" class="link" aria-label="${esc(t("planOrderChangeLabel"))}">${esc(t("planOrderChange"))}</button>` : "";
  const round = a && a === b && !manual ? `<p id="daySetupRound" class="daySetupRound muted">${esc(t("planRoundTrip", { city: a }))}</p>` : "";
  return `<p id="daySetupEnds" class="daySetupEnds muted"><span id="daySetupEndsText">${esc(line)}</span>${btn}${order}</p>${round}`;
}

// Rewrites the numbers and the count line in place, so a focused stepper keeps focus
function updateSetup() {
  const total = tripDateList().length, counts = setup.counts;
  const used = counts.reduce((n, c) => n + c.days, 0), ok = used === total;
  $("daySetup").querySelectorAll(".cityDay").forEach((li, i) => {
    li.querySelector(".stepVal").textContent = counts[i].days;
    li.querySelector(".minus").disabled = counts[i].days <= 0;
    li.querySelector(".plus").disabled = counts[i].days >= total;
  });
  $("daySetupCount").innerHTML = `<span class="ico ${ok ? "ico-check" : "ico-warn"}" aria-hidden="true"></span>${esc(t("planUsed", { used, total }))}`;
  $("daySetupFix").hidden = ok;
  if (!ok) $("daySetupFix").textContent = total > used ? t("planAddDays", { n: total - used }) : t("planTakeDays", { n: used - total });
  $("planDaysBtn").disabled = !ok || !!trip.readOnly || !!hoursRun;
  const plan = ok ? previewPlan(counts) : null;          // a plan that is never saved
  $("daySetupOver").innerHTML = (plan?.over || []).map((o) => overHtml(o)).join("");
  const conflicts = conflictHtml(plan?.orderConflicts || []);
  if ($("daySetupConflict").innerHTML !== conflicts) $("daySetupConflict").innerHTML = conflicts;   // untouched when same, so it isn't read out again
}

// What Plan my days would do with these numbers (nothing is saved)
function previewPlan(counts) {
  try { return Planner.planDays(trip, stops, counts.map((c) => ({ city: c.city, days: c.days }))); } catch { return null; }
}

// A pinned stop the new city order would leave in another city's days is named before she plans (ux.md D6); at most 3
function conflictHtml(list) {
  return list.filter((c) => c.fixed && stopById(c.stopId)).slice(0, 3).map((c) =>
    `<p class="notice warn" role="status"><span class="ico ico-warn" aria-hidden="true"></span><span>${esc(t("planFixedConflict", { name: stopById(c.stopId).name, date: dayShort(c.date), city: c.city }))}</span></p>`).join("");
}
const overHtml = (o) => `<p class="dayNote"><span class="ico ico-clock" aria-hidden="true"></span><span>${esc(t("planOver", { city: o.city, needed: o.needed, given: o.given }))}</span></p>`;

$("daySetup").addEventListener("click", (e) => {
  const step = e.target.closest(".stepBtn");
  if (step && setup) {
    const c = setup.counts.find((x) => x.city === step.dataset.city);
    if (!c) return;
    c.days = Math.max(0, Math.min(tripDateList().length, c.days + (step.classList.contains("plus") ? 1 : -1)));
    updateSetup();
    if (step.disabled) step.parentElement.querySelector(".stepBtn:not(:disabled)")?.focus();
    return;
  }
  if (e.target.closest("#planDaysBtn")) planFlow();
  if (e.target.closest("#daySetupEndsBtn") && trip && !trip.readOnly) { openTripDialog("edit", trip.id); dlgOpener = "daySetupEndsBtn"; $("tripStartCity").focus(); }
  if (e.target.closest("#daySetupOrderBtn")) {      // her order lives in By city
    view = "city"; replanning = false; suggMoreOpen = false;
    render();
    ($("orderState") || $("groups").querySelector(".orderBtn"))?.focus();
  }
  if (e.target.closest("#daySetupKey a")) $("keyBox").open = true;
});

// ---- Plan my days ----
async function planFlow() {
  if (!trip || trip.readOnly || hoursRun || !setup) return;
  const id = trip.id, counts = setup.counts.map((c) => ({ city: c.city, days: c.days }));
  const r = await runHours();
  if (!r || trip?.id !== id) return;
  const plan = Planner.planDays(trip, stops, counts, hoursMap);
  Store.updateTrip(trip, { days: plan.days });
  trip.days = plan.days;
  setStops(Planner.applyPlan(stops, plan));
  save();
  moveInfo = new Map(plan.moved.map((m) => [m.id, m]));
  replanning = false; setup = null; dayShown = null;
  render();
  $("dayBody").querySelector(".dayHeading")?.focus();
  const parts = [t("planDone", { n: plan.days.length })];
  if (plan.unplanned.length) parts.push(t("planPlanned", { n: plan.unplanned.length }));
  if (sg.items.length) parts.push(t("suggCount", { n: sg.items.length }) + ".");
  announce(parts.join(" "));
}

// ---- opening hours (asked for only here, in memory only) ----
function setBusy(on) {
  ["planDaysBtn", "checkHoursBtn", "replanBtn"].forEach((id) => { if ($(id)) $(id).disabled = on || (id === "planDaysBtn" && !!trip?.readOnly); });
  $("dayArea").setAttribute("aria-busy", String(on));
}

async function runHours() {
  const id = trip.id;
  hoursRun = new AbortController();
  setBusy(true);
  let r;
  try {
    r = await Hours.fetchFor(stops, { tripId: id, signal: hoursRun.signal, onProgress: ({ done, total }) => {
      if (trip?.id !== id) return;
      $("hoursProgress").hidden = false;
      $("hoursProgressText").textContent = t("hoursChecking", { n: done, total });
      $("hoursBar").max = Math.max(1, total); $("hoursBar").value = done;
    } });
  } catch {
    r = { hours: new Map(), failed: [], skipped: [], placeIds: new Map(), offline: navigator.onLine === false, aborted: false };
  }
  hoursRun = null;
  $("hoursProgress").hidden = true;
  if (trip?.id !== id) return null;
  setBusy(false);
  absorbHours(r);
  return r;
}

function absorbHours(r) {
  r.hours.forEach((v, k) => hoursMap.set(k, v));
  hoursChecked = r.hours.size > 0 || (!r.offline && r.reason !== "nokey");
  if (r.placeIds.size && !trip.readOnly) {        // old stops matched on Google: keep the place ID (allowed to be saved)
    const next = stops.map((s) => (r.placeIds.has(s.id) && !s.placeId ? { ...s, placeId: r.placeIds.get(s.id), source: "google" } : s)); // its coordinates came from Google: refresh them too
    setStops(next); save();
  }
  showHoursNotice(r);
  const osm = [...hoursMap.values()].some((e) => e.source === "osm");
  $("hoursNote").innerHTML = esc(t("hoursFooter")) + (osm ? ` <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">${esc(t("hoursOsmCredit"))}</a>` : "");
  $("hoursNote").hidden = !hoursChecked;
}

function showHoursNotice(r) {
  const parts = [];
  let warn = false;
  if (r.offline) { parts.push(t("hoursOffline")); warn = true; }
  else if (r.reason === "nokey" && !r.hours.size) { parts.push(t("planNeedKey")); warn = true; }
  else {
    if (r.hours.size) parts.push(t("hoursDone", { n: r.hours.size }));
    if (r.failed.length) { parts.push(t("hoursPartial", { n: r.failed.length })); warn = true; }
    if (r.reason === "cap") parts.push(t("hoursCap", { max: Hours.LIMIT }));
  }
  $("hoursNotice").hidden = !parts.length;
  $("hoursNotice").classList.toggle("warn", warn);
  $("hoursNoticeText").textContent = parts.join(" ");
  $("hoursRetry").hidden = !(r.failed.length && !r.offline);
}

async function checkHours() {
  if (!trip || hoursRun) return;
  await runHours();
  if (trip && current === "plannerView") render();
}
$("hoursCancel").addEventListener("click", () => hoursRun?.abort());
$("hoursRetry").addEventListener("click", checkHours);

// ---- warnings under a stop (only after a check) ----
const closedWeekdays = (entry) => [0, 1, 2, 3, 4, 5, 6].filter((wd) => Planner.isOpenOn(entry, `2023-01-0${1 + wd}`) === false);
const placeLink = (s) => Hours.dayLinks([s], null)[0] || "#";
const warnHtml = (text, btn = "") => `<div class="stopWarn"><p><span class="ico ico-warn" aria-hidden="true"></span><span>${esc(text)}</span></p>${btn}</div>`;
const rowBtn = (act, s, label, aria, extra = "") => `<button type="button" class="rowBtn" data-act="${act}" data-id="${esc(s.id)}"${extra} aria-label="${esc(aria)}">${esc(label)}</button>`;

function stopHoursHtml(s) {
  if (!hoursChecked || !s.day) return "";
  const card = stopCard(s.id, ["closedAll", "fixedClosed"]);     // a suggestion replaces the plain warning
  if (card) return suggCardHtml(card);
  const entry = hoursMap.get(s.id);
  if (!entry) {
    return `<p class="stopHours">${esc(t("hoursUnknown"))} <a href="${esc(placeLink(s))}" target="_blank" rel="noopener noreferrer">${esc(t("hoursCheckGoogle"))} <span aria-hidden="true">↗</span><span class="sr">${esc(t("footerNewTab"))}</span></a></p>`;
  }
  const fixed = TIME_RE.test(s.time), open = Planner.isOpenOn(entry, s.day), mv = moveInfo.get(s.id);
  const days = listOf(closedWeekdays(entry).map(weekdayName));
  if (fixed && open === false) {
    return warnHtml(t("fixedClosed", { days }), rowBtn("time", s, t("fixedChangeDay"), t("fixedChangeDay") + ": " + s.name, ' data-focus="day"'));
  }
  if (mv && mv.to === s.day && !fixed) {
    const from = weekdayName(weekdayOf(mv.from));
    // Just the note: no "Keep on <closed day>" button, since keeping it on a day it is closed makes no sense (owner, 2026-12-11)
    return warnHtml(t("hoursClosedMoved", { days: from, date: dayLong(s.day) }));
  }
  if (open === false) {
    const city = plannedDays().find((d) => d.date === s.day)?.city || s.city;     // the group's main city (Pisa shares Florence's days)
    const mine = plannedDays().filter((d) => d.city === city).map((d) => d.date);
    if (mine.length && mine.every((d) => Planner.isOpenOn(entry, d) === false)) return warnHtml(t("hoursClosedAll", { city }));
    return warnHtml(t(s.keepDay ? "hoursClosed" : "hoursClosedPick", { days }));
  }
  if (fixed && open === true && Planner.isOpenAt(entry, s.day, s.time) === false) {
    const wd = weekdayOf(s.day), at = +s.time.slice(0, 2) * 60 + +s.time.slice(3);
    const later = entry.periods.filter((p) => p.open.day === wd).map((p) => p.open.hour * 60 + p.open.minute).filter((m) => m > at).sort((a, b) => a - b)[0];
    const text = later === undefined ? t("fixedClosesBefore", { time: fmtClock(s.time) }) : t("fixedOpensAt", { time: fmtClock(s.time), opens: fmtClock(hhmm(later)) });
    return warnHtml(text, rowBtn("time", s, t("fixedChange"), t("fixedChangeNamed", { name: s.name })));
  }
  return "";
}

// ---------- Compact rows: time, thumbnail, name and a small line (docs/design/layout) ----------
// Everything the old row showed is still there: warnings and suggestions stay under the row; the address, note,
// buttons and photo credit open when the row is tapped.
const openRows = new Set();      // stop ids whose detail is open (kept across redraws)
const TICKET_TYPES = { museum: "typeMuseum", church: "typeChurch", monument: "typeMonument", park: "typePark" };
const clock24 = (min) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`;
const timeMin = (hm) => +hm.slice(0, 2) * 60 + +hm.slice(3);
const fmtVisit = (min) => (min < 60 ? t("minutesShort", { m: min }) : t("visitHM", { h: Math.floor(min / 60), m: min % 60 }));
const aboutText = (min) => (min < 60 ? t("aboutMinutes", { m: Math.max(5, Math.round(min / 5) * 5) }) : t("aboutHours", { h: fmtNum(Math.round(min / 30) / 2) }));

// https only, and only the Wikimedia host that really serves it (a lookalike such as upload.wikimedia.org@evil.example is refused)
const httpsHost = (u, host) => { try { const x = new URL(u); return x.protocol === "https:" && x.hostname === host && !x.username && !x.password; } catch { return false; } };
const photoOf = (s) => { try { return typeof Photos !== "undefined" ? Photos.cached(s) : null; } catch { return null; } };
const wmUrl = (u) => (httpsHost(u, "thumb.wikimedia.org") || httpsHost(u, "upload.wikimedia.org") ? u : null);
const photoUrl = (p) => (p ? wmUrl(p.url) : null);
// Trip covers: the 960 px picture, falling back to 500 px, then the small one, if Wikimedia has no bigger copy
function coverImgsHtml(p) {
  const small = photoUrl(p);
  if (!small) return "";
  const urls = [...new Set([wmUrl(p.cover), wmUrl(p.big), small].filter(Boolean))];
  const fb = esc(urls.slice(1).join(" "));
  return `<img class="tripImgBg" src="${esc(urls[0])}" data-fb="${fb}" alt="" aria-hidden="true" loading="lazy" decoding="async">` +
    `<img class="tripImg" src="${esc(urls[0])}" data-fb="${fb}" alt="" loading="lazy" decoding="async">`;
}

// Ticket prices come from the Budget engine (estimates, or her own price). Free only when the place type is known to be free.
let ticketNow = new Map();       // stop id -> { text, say } | "free"
// A stop that was not picked from the search has no stop.ticket. Its type is then read from the Wikipedia short description the
// photo lookup already cached (Budget.ticketFromDesc). Never saved: the description can change, and a saved guess could not be
// told from her own choice. What she chose or the search set (stop.ticket) always wins.
const ownType = (s) => (Object.hasOwn(TICKET_TYPES, s.ticket) ? s.ticket : null);
function guessType(s) {
  try { return ownType(s) || (typeof Photos !== "undefined" && typeof Budget !== "undefined" ? Budget.ticketFromDesc(Photos.cachedInfo(s)?.desc) : null); } catch { return null; }
}
// The stops as Budget.compute should see them: copies with the guessed type, the saved ones untouched. Budget view and rows both use it.
const budgetStops = () => stops.map((s) => { const g = ownType(s) ? null : guessType(s); return g ? { ...s, ticket: g } : s; });
// Wanting the description: no type yet, so the photo lookup (a cache hit, or the same request as for the photo) is worth running
const wantsDesc = (s) => !ownType(s) && !guessType(s);
function readTickets() {
  ticketNow = new Map();
  try {
    if (typeof Budget === "undefined" || !trip) return;
    const B = Budget.compute(trip, budgetStops());
    for (const l of B.lines) {
      if (l.kind !== "stop" || !l.unit) continue;
      if (!(l.unit.amount > 0)) { ticketNow.set(l.stopId, "free"); continue; }
      const cents = l.tag === "yours" && !Number.isInteger(l.unit.amount), v = cents ? l.unit.amount : Math.round(l.unit.amount);
      const shown = money(v, l.unit.currency, { cents });
      ticketNow.set(l.stopId, l.tag === "yours" ? { text: shown, say: shown } : { text: shown, say: t("priceAbout", { amount: shown }) });
    }
    for (const c of B.cities) for (const id of c.free) { const s = stopById(id); if (s && guessType(s) && !ticketNow.has(id)) ticketNow.set(id, "free"); }
  } catch { ticketNow = new Map(); }       // a price that can't be worked out is left out, never an error
}

function rowSubHtml(s, fixed) {
  const bits = [], ty = guessType(s);
  // A guess from a description shows "Free" for a gate or a square, but no "Park" word: it would name a gate a park
  if (ty && (ownType(s) || ty !== "park")) bits.push(esc(t(TICKET_TYPES[ty])));
  bits.push(esc(fmtVisit(Planner.visitMinutes(s))));
  const tk = ticketNow.get(s.id);
  if (tk === "free") bits.push(esc(t("priceFree")));
  else if (tk) bits.push(`<span aria-hidden="true">${esc(tk.text)}</span><span class="sr">${esc(tk.say)}</span>`);
  if (fixed) bits.push(`<span class="rowFixed">${esc(t("fixedWord"))}</span>`);
  return bits.join(" · ");
}

// The 52 px tile: a free Wikimedia photo, or the pin. id (a stop's) lets the lookup find the tile again; an idea has none.
function tileHtml(p, id, watch) {
  const url = photoUrl(p), at = id ? ` data-photo="${esc(id)}"` : "", info = watch ? " data-info" : "";
  if (url) return `<span class="rowThumb has"${at}${info}><img src="${esc(url)}" width="52" height="52" loading="lazy" decoding="async" alt=""></span>`;
  return `<span class="rowThumb pin"${p === undefined || watch ? at : ""}${info}><span class="ico ico-pin" aria-hidden="true"></span></span>`;
}
const thumbHtml = (s) => tileHtml(photoOf(s), s.id, wantsDesc(s));

function creditHtml(s) {
  const p = photoOf(s);
  return `<p class="photoCredit" data-credit-for="${esc(s.id)}"${photoUrl(p) ? "" : " hidden"}>${photoUrl(p) ? creditLinkHtml(p) : ""}</p>`;
}
function creditLinkHtml(p) {
  const text = esc(p && p.credit && p.license ? t("photoCredit", { who: p.credit === "Unknown author" ? t("photoUnknownAuthor") : p.credit, lic: p.license }) : "");
  return httpsHost(p.page, "commons.wikimedia.org") ? `<a href="${esc(p.page)}" target="_blank" rel="noopener noreferrer">${text}</a>` : text;
}

// o: { num, showTime, at (minutes, planned), walk (minutes from the previous stop), day (show the day buttons), unp, alerts }
function timeColHtml(s, o) {
  if (!o.showTime) return "";
  const fixed = TIME_RE.test(s.time), min = fixed ? timeMin(s.time) : o.at;
  if (!Number.isFinite(min)) return `<span class="rowTime"></span>`;
  const walk = o.walk >= 1 ? `<small><span aria-hidden="true">${esc(t("minutesShort", { m: o.walk }))}</span><span class="sr">${esc(t("walkFromPrev", { m: o.walk }))}</span></small>` : "";
  return `<span class="rowTime"><b><time datetime="${hhmm(min)}">${clock24(min)}</time></b>${walk}</span>`;
}

// ---- Booking links: GetYourGuide affiliate (docs/decisions.md 2026-12-11) ----
// A search link, opened by the traveler in a new tab. Nothing is fetched, nothing is tracked here. The partner ID is public (config.js);
// without a valid one the link is built with no partner_id: it works and earns nothing.
const GYG_ID_RE = /^[A-Z0-9]{4,20}$/i;
function gygUrl(query) {
  const u = new URL("https://www.getyourguide.com/s/");
  u.searchParams.set("q", query);
  const id = typeof window !== "undefined" && typeof window.GYG_PARTNER_ID === "string" ? window.GYG_PARTNER_ID.trim() : "";
  if (GYG_ID_RE.test(id)) u.searchParams.set("partner_id", id);
  return u.href;
}
// Not a thing you book a ticket or tour for: food, lodging, transport, errands (by name; the stop has no category of its own)
const NOT_BOOKABLE = /restaurant|ristorante|trattoria|osteria|pizzeria|caf[eé]|\bbar\b|gelat|bakery|panader[ií]a|pasticceri|hotel|hostel|\bb&b\b|airbnb|station|stazione|estaci[oó]n|airport|aeroporto|aeropuerto|supermarket|supermercato|pharmacy|farmacia/i;
// Museums, monuments and churches: yes. Parks, squares, gates, fountains (free): no. Type unknown: yes unless the name says food or lodging.
function gygWanted(s) {
  const ty = guessType(s);
  return ty ? ty !== "park" : !NOT_BOOKABLE.test(s.name || "");
}
function gygQuery(s) {
  const name = String(s.name || "").trim(), city = String(s.city || "").trim();
  return (city && !name.toLowerCase().includes(city.toLowerCase()) ? `${name} ${city}` : name).slice(0, 120);
}
const gygLinkHtml = (s) => gygWanted(s)
  ? `<p class="gygRow"><a class="gygLink" href="${esc(gygUrl(gygQuery(s)))}" target="_blank" rel="sponsored noopener noreferrer" aria-label="${esc(t("gygLinkNamed", { name: s.name }))}">${esc(t("gygLink"))} <span aria-hidden="true">↗</span></a></p><p class="gygNote">${esc(t("gygNote"))}</p>` : "";

function rowHtml(s, o) {
  const ro = !!trip.readOnly, fixed = TIME_RE.test(s.time) && !o.unp, open = openRows.has(s.id), id = esc(s.id);
  const btns = ro || !o.day ? "" : `<div class="stopActions">${mustButton(s)}${rowBtn("move", s, t("stopMove"), t("stopMoveNamed", { name: s.name }), ' aria-haspopup="dialog"')}${
    rowBtn("time", s, t(fixed ? "fixedChange" : "fixedSet"), t(fixed ? "fixedChangeNamed" : "fixedSetNamed", { name: s.name }))}</div>`;
  const unpBtns = ro || !o.unp ? "" : `<div class="stopActions">${rowBtn("move", s, t("stopMove"), t("stopMoveNamed", { name: s.name }), ' aria-haspopup="dialog"')}</div>`;
  return `<li class="stop${o.day ? " dayStop" : ""}${o.unp ? " unplanned" : ""}" data-id="${id}">
    <button type="button" class="rowLine rowToggle" aria-expanded="${open}" aria-controls="more-${id}">
      ${timeColHtml(s, o)}${thumbHtml(s)}
      <span class="rowText"><span class="stopName">${o.num ? esc(o.num + ". ") : ""}${esc(s.name)}${mustBadge(s, !!o.day && !o.unp && !ro)}</span><span class="rowSub" data-sub="${esc(s.id)}"${fixed ? " data-fixed" : ""}>${rowSubHtml(s, fixed)}</span></span>
      <span class="ico ico-chev rowChev" aria-hidden="true"></span>
    </button>
    ${o.alerts || ""}
    <div class="rowMore" id="more-${id}"${open ? "" : " hidden"}>
      ${s.formatted ? `<div class="stopAddr">${esc(s.formatted)}</div>` : ""}
      ${s.note ? `<div class="stopNote">${esc(s.note)}</div>` : ""}
      ${gygLinkHtml(s)}${btns}${unpBtns}${delButton(s)}${creditHtml(s)}
    </div>
  </li>`;
}

const alertsHtml = (h) => (h ? `<div class="rowAlerts">${h}</div>` : "");
const dupCardHtml = (s) => { const c = stopCard(s.id, ["duplicate"]); return c ? suggCardHtml(c) : ""; };

// The footer of a day's card: the times note. (The Wikimedia note is one small line at the bottom of the page.)
function cardFootHtml(list, times) {
  return times ? `<p class="cardFoot"><span>${esc(t("rowGuide"))}</span></p>` : "";
}
// "Photos from Wikimedia Commons" shows at the bottom of the page while any photo is on screen
function syncPhotosNote() {
  const n = document.getElementById("photosNote");
  // only pictures that are on screen count: rows of a view that is switched off (Budget) stay in the page, hidden
  if (n) n.hidden = ![...document.querySelectorAll("#plannerView .rowThumb.has")].some((el) => el.offsetParent !== null);
}

// ---- Photos: look up only what is near the screen, then swap the picture in without moving anything ----
let photoIO = null, photoAbort = new AbortController();
const photoPending = new Set();

function watchPhotos() {
  syncPhotosNote();
  if (typeof Photos === "undefined" || !("IntersectionObserver" in window)) return;
  photoIO?.disconnect();
  photoIO ??= new IntersectionObserver((entries) => entries.forEach((en) => {
    if (en.isIntersecting) { photoIO.unobserve(en.target); lookupPhoto(en.target.dataset.photo); }
  }), { rootMargin: "200px 0px" });
  document.querySelectorAll("#groups .rowThumb.pin[data-photo], #dayBody .rowThumb.pin[data-photo], #groups .rowThumb[data-info], #dayBody .rowThumb[data-info]").forEach((el) => photoIO.observe(el));
}

function lookupPhoto(id) {
  const s = stopById(id);
  if (!s || photoPending.has(id)) return;
  photoPending.add(id);
  Promise.resolve().then(() => Photos.lookup(s, { signal: photoAbort.signal }))
    .then((p) => { if (p && photoUrl(p) && stopById(id)) showPhoto(id, p); if (stopById(id)) subsSoon(); })
    .catch(() => {})
    .finally(() => photoPending.delete(id));
}

// The description may have arrived: work out the prices again and redraw only the small text under each name, as the photo tile
// is swapped in (no render, so scroll and focus stay). Batched, so a screen of lookups costs one pass.
let subsTimer = null;
function subsSoon() {
  if (subsTimer) return;
  subsTimer = setTimeout(() => {
    subsTimer = null;
    const spans = document.querySelectorAll(".rowSub[data-sub]");
    if (!spans.length) return;
    readTickets();
    spans.forEach((el) => {
      const s = stopById(el.dataset.sub);
      if (!s) return;
      const html = rowSubHtml(s, el.hasAttribute("data-fixed"));
      if (el.innerHTML !== html) el.innerHTML = html;
    });
  }, 120);
}

function showPhoto(id, p) {
  const url = photoUrl(p);
  document.querySelectorAll(".rowThumb[data-photo]").forEach((el) => {
    if (el.dataset.photo !== id || el.classList.contains("has")) return;
    const img = document.createElement("img");
    img.width = 52; img.height = 52; img.loading = "lazy"; img.decoding = "async"; img.alt = "";
    img.setAttribute("src", url);
    el.classList.remove("pin"); el.classList.add("has");
    el.replaceChildren(img);
  });
  document.querySelectorAll(".photoCredit[data-credit-for]").forEach((el) => {
    if (el.dataset.creditFor !== id) return;
    el.innerHTML = creditLinkHtml(p); el.hidden = false;
  });
  syncPhotosNote();
}
// A picture that fails to load goes back to the icon tile
document.addEventListener("error", (e) => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement) || !img.closest(".rowThumb")) return;
  const el = img.closest(".rowThumb");
  el.classList.remove("has"); el.classList.add("pin");
  el.replaceChildren(Object.assign(document.createElement("span"), { className: "ico ico-pin" }));
  el.firstChild.setAttribute("aria-hidden", "true");
  // No picture shown, so no credit for it; the Commons note stays only while another picture in the card shows
  el.closest(".ideaCard")?.querySelector(".photoCredit")?.setAttribute("hidden", "");
  const id = el.dataset.photo;
  if (id) document.querySelectorAll(".photoCredit[data-credit-for]").forEach((c) => { if (c.dataset.creditFor === id) { c.hidden = true; c.textContent = ""; } });
  syncPhotosNote();
}, true);

// ---------- Ideas (By city only) ----------
// Design: docs/design/ideas/ux.md. ideas.js (Ideas) finds and ranks the places; this section draws them and saves her choices
// (trip.interests: absent = ask, [] = skipped, else keys; trip.hiddenIdeas: ["wd:Q..."]). No Google call is ever made for an idea:
// Add uses the coordinates the idea came with. Everything from Wikimedia and every stop name goes through esc().
const IDEAS_FIRST = 3, IDEAS_STEP = 3;
const BOOK_IDS = { Q10285: "colosseum" };      // fallback when an item has no bookKey (ideasBookNote_*)
const ideasReady = () => typeof Ideas !== "undefined" && !!Ideas && Array.isArray(Ideas.INTERESTS);
const ideasOn = () => ideasReady() && !!trip && !trip.readOnly && view === "city" && stops.length > 0;
const interestKeys = () => Ideas.INTERESTS.map((x) => x && x.key).filter((k) => typeof k === "string");

let ideaStates = new Map();     // city -> what this block knows (this visit only; the picks and hides are saved on the trip)
let ideaGroups = new Map();     // city -> its group, from the last By city draw
let ideaAbort = new AbortController(), ideaQueue = [], ideaBusy = false, ideaIO = null;
let intDraft = new Set();       // chips ticked on the card, until Done or Skip

function resetIdeas() {
  ideaAbort.abort(); ideaAbort = new AbortController();
  ideaStates = new Map(); ideaGroups = new Map(); ideaQueue = []; intDraft = new Set();
  ideaIO?.disconnect();
}

function ideaSt(city) {
  let st = ideaStates.get(city);
  if (!st) {
    st = { res: null, next: null, shown: IDEAS_FIRST, open: new Set(), hiddenOpen: false, loading: false, asked: false, stale: false, touched: false, errors: new Map(), adding: new Set() };
    ideaStates.set(city, st);
  }
  return st;
}

const blockEl = (city) => [...document.querySelectorAll("#groups .ideasBlock")].find((b) => b.dataset.city === city);
const ideaBtn = (root, act, id) => [...root.querySelectorAll("[data-idea]")].find((b) => b.dataset.idea === act && (id === undefined || b.dataset.id === id));
const hiddenNow = () => (Array.isArray(trip?.hiddenIdeas) ? trip.hiddenIdeas.filter((x) => typeof x === "string") : []);
const interestsNow = () => (Array.isArray(trip?.interests) ? interestKeys().filter((k) => trip.interests.includes(k)) : null);

// Saved like the budget: on screen whatever the store kept, and the "Couldn't save" banner when it could not save.
function commitIdeasField(patch) {
  const r = Store.updateTrip(trip, patch);
  noteSave(r, trip);
  Object.assign(trip, patch);
  return r;
}

// Credit note: only while an ideas block is on the page
function syncIdeasNote() {
  const n = $("ideasNote");
  if (n) n.hidden = ![...document.querySelectorAll("#groups .ideasBlock")].some((el) => el.offsetParent !== null);
}

// ---- the interests: first a card, afterwards one line with Change ----
const pickCountText = (n) => (n ? t("ideasPickCount", { n }) : t("ideasPickNone"));
const chipHtml = (k, on) => `<button type="button" class="chip" data-chip="${esc(k)}" aria-pressed="${on}"><span class="ico ico-check" aria-hidden="true"></span><span>${esc(t("ideasInt_" + k))}</span></button>`;
const chipsHtml = (set) => `<div class="chips" role="group" aria-label="${esc(t("ideasPickGroup"))}">${interestKeys().map((k) => chipHtml(k, set.has(k))).join("")}</div>`;

function interestsHtml() {
  if (!ideasOn()) return "";
  const cur = interestsNow();
  if (cur === null) {
    return `<section class="intCard" aria-labelledby="intTitle"><h3 id="intTitle" class="intTitle">${esc(t("ideasPickTitle"))}</h3>
      <p class="intBody">${esc(t("ideasPickBody"))}</p>${chipsHtml(intDraft)}
      <p class="intCount">${esc(pickCountText(intDraft.size))}</p>
      <div class="intActions"><button type="button" id="intDone" class="intDone">${esc(t("ideasDone"))}</button><button type="button" id="intSkip" class="link">${esc(t("ideasSkip"))}</button></div></section>`;
  }
  const names = cur.map((k) => t("ideasInt_" + k));
  const text = !names.length ? t("ideasBarNone") : names.length > 2 ? t("ideasBarMore", { a: names[0], b: names[1], k: names.length - 2 }) : t("ideasBarSome", { list: listOf(names) });
  return `<div class="ideasBar"><p class="ideasBarText">${esc(text)}</p>
    <button type="button" id="ideasChange" class="link" aria-haspopup="dialog"${names.length ? ` aria-label="${esc(t("ideasChangeLabel"))}"` : ""}>${esc(t(names.length ? "ideasChange" : "ideasPick"))}</button></div>`;
}

function chipClick(e, set, root) {
  const c = e.target.closest(".chip");
  if (!c || !root.contains(c)) return false;
  const k = c.dataset.chip;
  if (set.has(k)) set.delete(k); else set.add(k);
  c.setAttribute("aria-pressed", String(set.has(k)));
  root.querySelector(".intCount").textContent = pickCountText(set.size);
  return true;
}

function saveInterests(list, from) {
  if (!trip || trip.readOnly) return;
  commitIdeasField({ interests: list });
  intDraft = new Set();
  render();
  if (from === "sheet") $("ideasChange")?.focus();
  else (document.querySelector("#groups .ideasHead") || $("ideasChange"))?.focus();
  say(from !== "sheet" && !list.length ? t("ideasSkippedSay") : t("ideasSavedSay"));
}
const pickedKeys = (set) => interestKeys().filter((k) => set.has(k));

const interestsDlg = $("interestsDialog");
let intSheet = new Set();
function openInterests() {
  if (!ideasReady() || !trip || trip.readOnly) return;
  intSheet = new Set(interestsNow() || []);
  $("interestsSheetChips").innerHTML = chipsHtml(intSheet);
  $("interestsSheetCount").textContent = pickCountText(intSheet.size);
  interestsDlg.showModal();
  interestsDlg.querySelector(".chip")?.focus();
}
interestsDlg.addEventListener("click", (e) => chipClick(e, intSheet, interestsDlg));
$("interestsSheetCount").classList.add("intCount");
$("interestsCancel").addEventListener("click", () => interestsDlg.close());
$("interestsSave").addEventListener("click", () => { interestsDlg.close(); saveInterests(pickedKeys(intSheet), "sheet"); });

// ---- one block of ideas under a city ----
function ideaPlace(g) {
  const med = (a) => { const v = [...a].sort((x, y) => x - y), m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
  const c = { lat: med(g.stops.map((s) => s.lat)), lng: med(g.stops.map((s) => s.lng)) };
  const far = Math.max(...g.stops.map((s) => km(c, s)));
  // Chiara's rule: farthest stop + 1.5 km, between 4 and 8 km; with fewer than 3 stops there is no real spread, so 5 km
  const radiusKm = g.stops.length < 3 ? 5 : Math.round(Math.min(8, Math.max(4, far + 1.5)) * 10) / 10;
  return { city: g.city, lat: c.lat, lng: c.lng, radiusKm };
}

function ideaDays(g) {
  const planned = hasPlan() ? plannedDays().filter((d) => d.city === g.city).length : 0;
  if (planned) return planned;
  try { return Planner.suggestDays(trip, stops).find((c) => c.cities.includes(g.city))?.days || 1; } catch { return 1; }
}

// The ranked ideas for a city: visible (not hidden, not saved) and the ones she hid. No cap: Show more goes on until the list runs out.
function ideaList(g) {
  const st = ideaSt(g.city), none = { all: [], visible: [], hidden: [] };
  if (st.next && !st.touched) { st.res = st.next; st.next = null; st.stale = false; }   // a quiet refresh is used only before she has touched the block
  if (!st.res || !Array.isArray(st.res.items) || !ideasReady()) return none;
  const hid = new Set(hiddenNow()), saved = new Set(stops.map((s) => s.wikidata).filter(Boolean));
  const base = { interests: interestsNow() || [], stops, days: ideaDays(g) };
  const rank = (hidden) => { try { const r = Ideas.rank(st.res.items, { ...base, hidden }); return Array.isArray(r) ? r.filter((i) => i && typeof i.id === "string" && !saved.has(i.qid)) : []; } catch { return []; } };
  return { all: rank([]), visible: rank([...hid]).filter((i) => !hid.has(i.id)), hidden: rank([]).filter((i) => hid.has(i.id)) };
}

function ideaWhy(item, city) {
  const r = item.reason && typeof item.reason === "object" ? item.reason : {};
  if (r.code === "unesco") return t("ideasWhyUnesco");
  if (r.code === "near" && Number.isFinite(r.metres) && r.stopName) return t("ideasWhyNear", { m: Math.max(50, Math.round(r.metres / 50) * 50), stop: r.stopName });
  if (r.code === "interest" && interestKeys().includes(r.interest)) return t("ideasWhyInterest", { interest: t("ideasInt_" + r.interest) });
  return t("ideasWhyFamous", { city });
}
function ideaTypeTime(item) {
  const kinds = Array.isArray(item.kinds) ? item.kinds : [], keys = interestKeys();
  const k = item.type === "" ? null : keys.includes(item.type) ? item.type : keys.find((x) => kinds.includes(x));   // type "" = no type word
  const parts = [];
  if (k) parts.push(t("ideasType_" + k));
  if (Number.isFinite(item.visitMin) && item.visitMin > 0) {
    const m = Math.max(30, Math.round(item.visitMin / 30) * 30);
    parts.push(m < 60 ? t("ideasAboutMin", { m }) : t("ideasAboutH", { h: fmtNum(m / 60) }));
  }
  return parts.join(" · ");
}
const httpsUrl = (u) => { try { const x = new URL(u); return x.protocol === "https:" && !x.username && !x.password ? x.href : null; } catch { return null; } };
const wikiUrl = (u) => (httpsHost(u, "en.wikipedia.org") ? httpsUrl(u) : null);   // ideas.js builds only en.wikipedia.org links
const ideaDomId = (id) => "im-" + hashText(id);

function ideaMoreHtml(item) {
  const b = item.bookAhead, key = (typeof item.bookKey === "string" && item.bookKey) || (b && typeof b === "object" && b.key) || BOOK_IDS[item.qid], note = key && t("ideasBookNote_" + key) !== "ideasBookNote_" + key ? t("ideasBookNote_" + key) : "";
  const site = b && typeof b === "object" ? httpsUrl(b.url) : null, wiki = wikiUrl(item.wiki), url = photoUrl(item.photo);
  const lang = LANG !== "en" ? ' lang="en"' : "";      // Wikipedia's description is English
  const links = [site ? `<a href="${esc(site)}" target="_blank" rel="noopener noreferrer">${esc(t("ideasBookLink"))}</a>` : "",
    wiki ? `<a href="${esc(wiki)}" target="_blank" rel="noopener noreferrer">${esc(t("ideasWiki"))}</a>` : ""].filter(Boolean).join(" ");
  return `${typeof item.desc === "string" && item.desc ? `<p${lang}>${esc(item.desc)}</p>` : ""}${b && note ? `<p>${esc(note)}</p>` : ""}${links ? `<p class="ideaLinks">${links}</p>` : ""}${url ? `<p class="photoCredit">${creditLinkHtml(item.photo)}</p>` : ""}`;
}

function ideaCardHtml(item, city, st) {
  const id = esc(item.id), name = item.name, open = st.open.has(item.id), more = "more-" + ideaDomId(item.id), busy = st.adding.has(item.id);
  const sub = ideaTypeTime(item), err = st.errors.get(item.id);
  return `<li class="ideaCard" data-idea-id="${id}">
    <button type="button" class="rowLine rowToggle ideaToggle" data-idea="toggle" data-id="${id}" aria-expanded="${open}" aria-controls="${more}">
      ${tileHtml(item.photo)}
      <span class="rowText"><span class="stopName">${esc(name)}</span>${sub ? `<span class="rowSub">${esc(sub)}</span>` : ""}<span class="rowSub">${esc(ideaWhy(item, city))}</span>${
        item.bookAhead ? `<span class="ideaBook"><span class="ico ico-clock" aria-hidden="true"></span>${esc(t("ideasBook"))}</span>` : ""}</span>
      <span class="ico ico-chev rowChev" aria-hidden="true"></span>
    </button>
    <div class="ideaActions">
      <button type="button" class="rowBtn ideaAdd" data-idea="add" data-id="${id}" aria-label="${esc(t("ideasAddLabel", { name, city }))}"${busy ? " disabled aria-busy=\"true\"" : ""}>${busy ? esc(t("ideasAdding")) : `<span class="ico ico-plus" aria-hidden="true"></span>${esc(t("ideasAdd"))}`}</button>
      <button type="button" class="link ideaNo" data-idea="no" data-id="${id}" aria-label="${esc(t("ideasNoLabel", { name }))}">${esc(t("ideasNo"))}</button>
    </div>
    ${err ? `<p class="ideaErr"><span class="ico ico-warn" aria-hidden="true"></span><span>${esc(err)}</span></p>` : ""}
    <div class="rowMore ideaMore" id="${more}"${open ? "" : " hidden"}>${ideaMoreHtml(item)}</div>
  </li>`;
}

const ideaSkelHtml = () => `<ul class="ideaList" aria-hidden="true">${'<li class="ideaSkel"><span class="skelTile"></span><span class="skelBars"><span class="skelBar"></span><span class="skelBar"></span></span></li>'.repeat(3)}</ul>`;
const dateText = (ms) => (Number.isFinite(ms) ? new Intl.DateTimeFormat(uiLocale(), { month: "short", day: "numeric" }).format(ms) : "");

function ideasBlockHtml(g) {
  if (!ideasOn()) return "";
  const city = g.city, st = ideaSt(city), hid = "ideasH-" + hashText(city), res = st.res;
  const msg = (text) => `<p class="ideasMsg">${esc(text)}</p>`;
  const retry = (text) => `${msg(text)}<p class="ideasMoreRow"><button type="button" class="btnSecondary" data-idea="retry" aria-label="${esc(t("ideasRetryLabel", { city }))}">${esc(t("ideasRetry"))}</button></p>`;
  const head = `<h3 id="${hid}" class="ideasHead" tabindex="-1">${esc(t("ideasHeading", { city }))}</h3>`, sub = `<p class="ideasSub">${esc(t("ideasSub"))}</p>`;
  const wrap = (body, busy = false) => `<section class="ideasBlock" data-city="${esc(city)}" aria-labelledby="${hid}"${busy ? ' aria-busy="true"' : ""}>${head}${body}</section>`;
  if (!res) return wrap(`${sub}<p class="sr">${esc(t("ideasLoading", { city }))}</p>${ideaSkelHtml()}`, true);
  const L = ideaList(g), items = L.visible, shown = Math.min(st.shown, items.length), when = dateText(res.fetchedAt);
  if (!L.all.length) {
    if (res.status === "failed") return wrap(retry(t("ideasFailed", { city })));
    if (res.status === "limited") return wrap(retry(t("ideasBusy")));
    if (res.status === "offline") return wrap(msg(t("ideasOfflineNone", { city })));
    return wrap(msg(t("ideasNone", { city })));
  }
  const note = res.status === "offline" ? msg(t("ideasOfflineCached")) : (res.status === "stale" || st.stale) && when ? msg(t("ideasStaleFail", { date: when })) : "";
  const cards = shown ? `<ul class="ideaList">${items.slice(0, shown).map((i) => ideaCardHtml(i, city, st)).join("")}</ul>` : "";
  const more = shown < items.length
    ? `<p class="ideasMoreRow"><button type="button" class="btnSecondary" data-idea="more" aria-label="${esc(t("ideasMoreLabel", { city }))}">${esc(t("ideasMore"))}</button></p>`
    : msg(t("ideasAllDone", { city, add: t("addPlace") }));
  const hiddenId = "hidden-" + hashText(city);
  const hiddenList = L.hidden.length ? `<div class="ideasHidden"><button type="button" class="link" data-idea="hidden" aria-expanded="${st.hiddenOpen}" aria-controls="${hiddenId}" aria-label="${esc(t("ideasHiddenLabel", { n: L.hidden.length }))}">${esc(t("ideasHiddenLink", { n: L.hidden.length }))}</button>
    <ul class="ideasHiddenList" id="${hiddenId}"${st.hiddenOpen ? "" : " hidden"}>${L.hidden.map((i) => `<li><span class="ideaHidName">${esc(i.name)}</span><button type="button" class="rowBtn" data-idea="back" data-id="${esc(i.id)}" aria-label="${esc(t("ideasBringBackLabel", { name: i.name }))}">${esc(t("ideasBringBack"))}</button></li>`).join("")}</ul></div>` : "";
  return wrap(`${sub}${note}${cards}${more}${hiddenList}`);
}

// Replaces one block in place (the rest of the page is not redrawn). Focus stays on the same button; a block that is
// above the screen is kept from pushing what she reads down (iOS Safari has no scroll anchoring).
function refreshBlock(city) {
  const el = blockEl(city), g = ideaGroups.get(city);
  if (!el || !g || !ideasOn()) return;
  const a = document.activeElement, was = a && el.contains(a) ? { act: a.dataset.idea, id: a.dataset.id } : null;
  const before = el.getBoundingClientRect(), box = document.createElement("template");
  box.innerHTML = ideasBlockHtml(g);
  const fresh = box.content.firstElementChild;
  if (!fresh) return;
  el.replaceWith(fresh);
  const after = fresh.getBoundingClientRect();
  if (before.bottom < 0 && after.height !== before.height) window.scrollBy(0, after.height - before.height);
  if (was?.act) (ideaBtn(fresh, was.act, was.id) || fresh.querySelector(".ideasHead"))?.focus({ preventScroll: true });
  syncIdeasNote();
}

// Measures the block's top edge before and after a change that redraws the page, and scrolls by the difference
function keepStill(city, change) {
  const top = () => blockEl(city)?.getBoundingClientRect().top;
  const before = top();
  change();
  const after = top();
  if (Number.isFinite(before) && Number.isFinite(after) && Math.abs(after - before) > 0.5) window.scrollBy(0, after - before);
}

// Focus goes to the Add of the idea now at this place in the block, or the last one, or the heading when none is left
function focusIdeaAt(city, idx) {
  const el = blockEl(city), g = ideaGroups.get(city);
  if (!el || !g) return;
  const st = ideaSt(city), list = ideaList(g).visible.slice(0, st.shown), pick = list[Math.min(idx, list.length - 1)];
  (pick && ideaBtn(el, "add", pick.id) || el.querySelector(".ideasHead"))?.focus();
}
function focusIdea(city, id, act = "add") {
  const el = blockEl(city);
  (el && id && ideaBtn(el, act, id) || el?.querySelector(".ideasHead"))?.focus();
}
const shownIds = (g) => ideaList(g).visible.slice(0, ideaSt(g.city).shown).map((i) => i.id);

// ---- loading: the first block starts at once, the others only when they come within 200 px of the screen; one city at a time ----
function watchIdeas() {
  ideaIO?.disconnect();
  if (!ideasOn()) return;
  const waiting = [...document.querySelectorAll("#groups .ideasBlock")].filter((b) => { const st = ideaSt(b.dataset.city); return !st.res && !st.loading; });
  if (!("IntersectionObserver" in window)) return waiting.forEach((b) => queueIdeas(b.dataset.city));
  ideaIO ??= new IntersectionObserver((entries) => entries.forEach((en) => {
    if (en.isIntersecting) { ideaIO.unobserve(en.target); queueIdeas(en.target.dataset.city); }
  }), { rootMargin: "200px 0px" });
  waiting.forEach((b, i) => { if (i === 0) queueIdeas(b.dataset.city); else ideaIO.observe(b); });    // the first city starts at once (the question card may push it down); the rest as they come near
}

function queueIdeas(city, asked = false) {
  const st = ideaSt(city);
  if (st.res || st.loading) return;
  st.loading = true; st.asked = asked;
  ideaQueue.push(city);
  pumpIdeas();
}
async function pumpIdeas() {
  if (ideaBusy) return;
  ideaBusy = true;
  try { while (ideaQueue.length) await loadIdeas(ideaQueue.shift()); } finally { ideaBusy = false; }
}

async function loadIdeas(city) {
  const st = ideaStates.get(city), g = ideaGroups.get(city);
  if (!st) return;
  if (!g || !ideasOn()) { st.loading = false; return; }       // not on screen any more: it asks again when it is
  const place = ideaPlace(g), tripId = trip.id;
  try {
    const c = Ideas.cached(place, { lang: LANG });
    if (c && Array.isArray(c.items)) { st.res = c; refreshBlock(city); }
  } catch { /* no saved copy */ }
  if (st.res?.status === "ok") { st.loading = false; return; }
  let res;
  try { res = await Ideas.forCity(place, { signal: ideaAbort.signal, lang: LANG }); } catch { res = { status: "failed", items: [] }; }
  if (ideaStates.get(city) !== st || trip?.id !== tripId) return;
  st.loading = false;
  if (!res || typeof res !== "object" || res.status === "aborted") { if (!st.res) ideaStates.delete(city); return; }
  if (!Array.isArray(res.items)) res = { ...res, items: [] };
  if (!st.res) st.res = res;
  else if (res.status === "ok") st.next = res;                       // she is reading the old cards: the new answer waits for the next draw
  else if (res.items.length) st.res = res;
  else st.stale = true;
  refreshBlock(city);
  if (st.asked) { st.asked = false; say(t("ideasLoadedSay", { n: ideaList(g).visible.length, city })); }
}

function retryIdeas(city) {
  const st = ideaSt(city);
  Object.assign(st, { res: null, next: null, stale: false, loading: false, touched: false });
  say(t("ideasLoadingSay", { city }));
  refreshBlock(city);
  blockEl(city)?.querySelector(".ideasHead")?.focus();              // the button is gone: focus goes to the heading
  queueIdeas(city, true);
}

// ---- Add, Not for me, Bring back, Show more ----
function addIdea(city, id) {
  const g = ideaGroups.get(city), st = ideaSt(city);
  if (!g || !trip || trip.readOnly || st.adding.has(id)) return;
  const item = ideaList(g).all.find((i) => i.id === id);
  if (!item) return;
  st.touched = true; st.errors.delete(id); st.adding.add(id);
  const idx = shownIds(g).indexOf(id), target = trip.id, btn = ideaBtn(blockEl(city), "add", id);
  if (btn) { btn.disabled = true; btn.setAttribute("aria-busy", "true"); btn.textContent = t("ideasAdding"); }
  let stop = null;
  try {
    const base = Ideas.toStop(item, city);
    if (!base || typeof base.name !== "string" || !base.name || !Number.isFinite(base.lat) || !Number.isFinite(base.lng)) throw new Error("bad idea");
    stop = { id: Store.newId(), note: "", address: base.name, added: Date.now(), ...base };
    if (!addStopTo(target, stop) || trip?.id !== target) stop = null;
  } catch { stop = null; }
  st.adding.delete(id);
  if (!stop) {
    const text = t(navigator.onLine === false ? "ideasAddOffline" : "ideasAddFail", { name: item.name });
    st.errors.set(id, text);
    refreshBlock(city);
    focusIdea(city, id);
    return say(text);
  }
  keepStill(city, render);
  const saved = stopById(stop.id) || stop, flat = organize().flatMap((x) => x.stops);
  const text = t(hasPlan() ? "addedUnplanned" : "stopAdded", { name: saved.name, city: saved.city });
  showToast(text, { act: () => undoIdeaAdd(stop.id, id, city, saved.name), trip: target });
  say(t("ideasAddedSay", { name: saved.name, city: saved.city, n: flat.findIndex((s) => s.id === stop.id) + 1, total: flat.length }));
  const li = [...document.querySelectorAll("#groups .stop")].find((x) => x.dataset.id === stop.id);
  if (li) { li.classList.add("justAdded"); setTimeout(() => li.classList.remove("justAdded"), 1500); }
  focusIdeaAt(city, idx);
}

function undoIdeaAdd(stopId, id, city, name) {
  if (!trip || trip.readOnly || !stopById(stopId)) return;
  keepStill(city, () => { setStops(stops.filter((s) => s.id !== stopId)); moveInfo.delete(stopId); save(); render(); });
  say(t("ideasAddUndone", { name }));
  focusIdea(city, ideaList(ideaGroups.get(city) || { city, stops: [] }).visible.some((i) => i.id === id) ? id : null);
}

function hideIdea(city, id) {
  const g = ideaGroups.get(city), st = ideaSt(city);
  const item = g && ideaList(g).all.find((i) => i.id === id);
  if (!item) return;
  st.touched = true;
  const idx = shownIds(g).indexOf(id);
  commitIdeasField({ hiddenIdeas: [...new Set([...hiddenNow(), id])] });
  refreshBlock(city);
  showToast(t("ideasHiddenToast", { name: item.name }), { act: () => unhideIdea(city, id, item.name, true), trip: trip.id });
  say(t("ideasHiddenSay", { name: item.name }));
  focusIdeaAt(city, idx);
}

function unhideIdea(city, id, name, fromUndo) {
  const g = ideaGroups.get(city), st = ideaSt(city);
  if (!g || !trip || trip.readOnly) return;
  st.touched = true;
  commitIdeasField({ hiddenIdeas: hiddenNow().filter((x) => x !== id) });
  const at = ideaList(g).visible.findIndex((i) => i.id === id);
  if (at >= st.shown) st.shown = at + 1;                             // it comes back to its rank: the block grows to show it
  if (!ideaList(g).hidden.length) st.hiddenOpen = false;
  refreshBlock(city);
  say(t(fromUndo ? "ideasHiddenUndone" : "ideasBroughtBack", { name, city }));
  focusIdea(city, at >= 0 ? id : null);
}

function moreIdeas(city) {
  const g = ideaGroups.get(city), st = ideaSt(city);
  if (!g) return;
  st.touched = true;
  const list = ideaList(g).visible, old = Math.min(st.shown, list.length);
  st.shown = Math.min(old + IDEAS_STEP, list.length);
  refreshBlock(city);
  const el = blockEl(city), first = list[old];
  (first && el && ideaBtn(el, "toggle", first.id) || el?.querySelector(".ideasHead"))?.focus();
  say(t("ideasShownSay", { n: st.shown, total: list.length, city }));
}

function ideasClick(e) {
  if (chipClick(e, intDraft, $("groups"))) return;
  if (e.target.closest("#intDone")) return saveInterests(pickedKeys(intDraft), "card");
  if (e.target.closest("#intSkip")) return saveInterests([], "card");
  if (e.target.closest("#ideasChange")) return openInterests();
  const b = e.target.closest("[data-idea]"), city = b?.closest(".ideasBlock")?.dataset.city;
  if (!b || !city || !trip || trip.readOnly) return;
  const id = b.dataset.id, st = ideaSt(city);
  switch (b.dataset.idea) {
    case "toggle": {                                                  // open or close the detail, in place
      const more = b.closest(".ideaCard").querySelector(".ideaMore"), open = more.hidden;
      more.hidden = !open; b.setAttribute("aria-expanded", String(open));
      if (open) st.open.add(id); else st.open.delete(id);
      break;
    }
    case "add": addIdea(city, id); break;
    case "no": hideIdea(city, id); break;
    case "more": moreIdeas(city); break;
    case "retry": retryIdeas(city); break;
    case "hidden": st.hiddenOpen = !st.hiddenOpen; refreshBlock(city); break;
    case "back": unhideIdea(city, id, ideaList(ideaGroups.get(city)).hidden.find((i) => i.id === id)?.name || "", false); break;
  }
}
$("groups").addEventListener("click", ideasClick);

// ---- the day view ----
// When each stop starts (the planner's own clock: 9:30, visits plus walks, lunch at 12:30) and the walk from the one before.
function daySchedule(list, stay) {
  const R = Planner.RULES, out = new Map();
  let clock = R.startMin, pos = stay || null, lunched = false;
  list.forEach((s) => {
    const walk = pos ? legMinutes(pos, s) : 0, fixed = TIME_RE.test(s.time) ? timeMin(s.time) : 0;
    const at = Math.max(clock + walk, fixed);
    out.set(s.id, { at });
    clock = at + Planner.visitMinutes(s) + R.stopOverheadMin;
    if (!lunched && clock > R.lunchAt) { clock += R.lunchMin; lunched = true; }
    pos = s;
  });
  return out;
}

function dayRowsHtml(list, { stay = null, color, showStay = false }) {
  const out = [], ro = !!trip.readOnly, sched = daySchedule(list, stay);
  const house = (extra) => `<span class="rowThumb house"><span class="ico ico-house" aria-hidden="true"></span></span>${extra}`;
  const anchor = (cls, time, name, sub, withBtn) => `<li class="dayAnchor ${cls}"><div class="rowLine">${time}${house(`<span class="rowText"><span class="stopName">${esc(name)}</span>${sub ? `<span class="rowSub">${esc(sub)}</span>` : ""}</span>`)}</div>${
    withBtn && !ro ? `<button type="button" class="rowBtn" id="changeHotelBtn" aria-label="${esc(t("hotelChangeNamed", { name: stay.name }))}">${esc(t("hotelChange"))}</button>` : ""}</li>`;
  // A plain walk goes into the time column. Rides, far walks, transit and suggestions keep their own row.
  const walk = (a, b) => {
    if (a.id && b.id) {
      if (Planner.isTransit(trip, a.id, b.id)) { out.push(transitLegHtml(a, b)); return null; }
      const card = legCard(a.id, b.id);
      if (card) { out.push(suggLegHtml(card)); return null; }
    }
    const d = fmtKm(km(a, b)), min = Planner.walkMinutes(a, b);
    if (km(a, b) > RIDE_KM) {                       // a day trip or a hop between towns: not a walk
      out.push(`<li class="hop walk far"><span class="ico ico-warn" aria-hidden="true"></span><span>${esc(t("rideLeg", { km: d, min: fmtMinutes(legMinutes(a, b)) }))}</span></li>`);
      return null;
    }
    if (Planner.farApart(a, b)) {
      out.push(`<li class="hop walk far"><span class="ico ico-warn" aria-hidden="true"></span><span>${esc(d + " · " + t("walkFar", { min }))}</span></li>`);
      return null;
    }
    return min;
  };
  if (showStay && stay) out.push(anchor("start", `<span class="rowTime"><b class="rowStart">${esc(t("rowStart"))}</b></span>`, stay.name, t("rowHotel"), true));
  let prev = showStay && stay ? stay : null, area = null;
  list.forEach((s, i) => {
    const w = prev ? walk(prev, s) : null;
    if (s.area && s.area !== area) {
      let n = 1;
      while (list[i + n] && list[i + n].area === s.area) n++;
      out.push(`<li class="areaHead"><h4>${esc(t("areaHeading", { area: s.area, n }))}</h4></li>`);
    }
    area = s.area || null;
    out.push(dayStopHtml(s, i + 1, color, list, { at: sched.get(s.id)?.at, walk: w }));
    prev = s;
  });
  if (showStay && stay && list.length) { walk(prev, stay); out.push(anchor("end", `<span class="rowTime"></span>`, t("dayEnd", { name: stay.name }), "", false)); }
  return out.join("");
}

function dayStopHtml(s, num, color, dayList, extra = {}) {
  const unp = num === null;
  const dayCity = unp ? s.city : plannedDays().find((d) => d.date === s.day)?.city;
  const trippy = !unp && dayCity && s.city !== dayCity    // a satellite town sharing a base city's days (Pisa from Florence)
    ? `<p class="stopHours"><span class="ico ico-walk" aria-hidden="true"></span>${esc(t("dayTripTo", { city: s.city }))}</p>` : "";
  const same = TIME_RE.test(s.time) && dayList.some((o) => o.id !== s.id && o.time === s.time && o.day === s.day)
    ? `<p class="stopHours">${esc(t("fixedSameTime", { time: fmtClock(s.time) }))}</p>` : "";
  const alerts = trippy + (unp ? "" : stopHoursHtml(s)) + same + (unp ? "" : dupCardHtml(s));
  return rowHtml(s, { num: unp ? null : num, showTime: !unp, at: extra.at, walk: extra.walk, day: !unp, unp, alerts: alertsHtml(alerts) });
}

function renderDays(groups) {
  $("dayStaleNote").hidden = !staleShown();
  if (!hasPlan() || replanning) {
    $("daySetup").hidden = false; $("dayView").hidden = true;
    renderSetup();
    drawMap(groups);
    return;
  }
  $("daySetup").hidden = true; $("dayView").hidden = false;
  renderDayView();
}

function renderDayView() {
  const days = plannedDays(), dates = days.map((d) => d.date), unplanned = unplannedList();
  if (dayShown !== "all" && dayShown !== "unplanned" && !dates.includes(dayShown)) dayShown = defaultDay(dates);
  const colors = new Map(organize().map((g) => [g.city, g.color]));
  const col = (c) => colors.get(c) || COLORS[0];

  // the day buttons (rebuilt only when they change, so focus stays on the button she pressed)
  const chip = (day, top, sub, cls = "") => `<button type="button" class="dayChip${cls}" data-day="${esc(day)}"><span class="chipTop">${esc(top)}</span>${sub ? `<span class="chipSub">${esc(sub)}</span>` : ""}</button>`;
  const opts = days.map((d) => chip(d.date, `${fmtDate(d.date, { weekday: "short" })} ${fmtDate(d.date, { day: "numeric" })}`, d.city)).join("")
    + chip("all", t("dayAll"), "", " plain") + chip("unplanned", t("dayUnplanned", { n: unplanned.length }), "", " plain");
  if (opts !== pickerHtml) { $("dayStrip").innerHTML = opts; pickerHtml = opts; }
  markDayChips();

  $("hotelHolder").append($("hotelBox"));         // park it so the body can be rebuilt
  suggCompute("day");
  legsNow = Planner.longLegs(trip, stops);
  readTickets();
  let html = suggSummaryHtml() + (hoursChecked ? "" : `<p class="dayNote"><span class="ico ico-clock" aria-hidden="true"></span><span>${esc(t("hoursNotSaved"))}</span></p>`);
  const drawn = [], hotels = [];
  let restart = true;
  if (dayShown === "unplanned") {
    html += `<div class="dayBlock"><h3 class="dayHeading" tabindex="-1">${esc(t("dayUnplanned", { n: unplanned.length }))}</h3>
      <p class="dayMeta">${esc(t(unplanned.length ? "dayUnplannedIntro" : "dayUnplannedNone"))}</p>
      ${unplanned.length ? `<div class="stopsCard"><ol class="stops dayList">${unplanned.map((s) => dayStopHtml(s, null, "", unplanned)).join("")}</ol>${cardFootHtml(unplanned, false)}</div>` : ""}</div>`;
    drawn.push({ color: "#6b7280", stops: unplanned });
  } else {
    const shown = dayShown === "all" ? days : days.filter((d) => d.date === dayShown);
    const over = Planner.planDays(trip, stops, perCityCounts(days)).over || [];
    const cities = new Set(shown.map((d) => d.city));
    const carded = new Set(dayCards(dayShown).filter((x) => x.s.kind === "cityOver").map((x) => x.s.params.city));
    html += over.filter((o) => cities.has(o.city) && !carded.has(o.city)).map(overHtml).join("");
    shown.forEach((d) => {
      const list = Planner.dayStops(trip, stops, d.date), stay = stayFor(d.city), single = dayShown !== "all";
      html += dayBlockHtml(d, dates.indexOf(d.date), dates.length, list, stay, col(d.city), single);
      drawn.push({ color: col(d.city), stops: list });
      if (single && stay) hotels.push(stay);
    });
  }
  $("dayBody").innerHTML = html;
  const slot = $("dayBody").querySelector("[data-hotel-slot]");
  if (slot) { slot.replaceWith($("hotelBox")); prepHotel(slot.dataset.city); }
  setBusy(!!hoursRun);
  drawMap(drawn, { restart, hotels });
  watchPhotos();
  watchMapFollow();
}

// The current day's button: filled, aria-current="date" (the All days and Unplanned buttons use "true"), and scrolled into view
function markDayChips() {
  const strip = $("dayStrip");
  let cur = null;
  strip.querySelectorAll(".dayChip").forEach((b) => {
    const on = b.dataset.day === dayShown;
    if (on) { b.setAttribute("aria-current", /^\d/.test(b.dataset.day) ? "date" : "true"); cur = b; } else b.removeAttribute("aria-current");
  });
  if (cur) {
    const left = cur.offsetLeft - (strip.clientWidth - cur.offsetWidth) / 2;
    if (Math.abs(strip.scrollLeft - left) > 1) strip.scrollTo({ left: Math.max(0, left), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }
}

// Minutes a day asks for: each visit and its overhead, plus the walks (the planner's own numbers)
// Minutes to get from a to b: walking when it's walkable, otherwise a ride (train, bus or taxi).
// A ride is at least the planner's transitMin and grows with distance, so a 70 km day trip isn't "a 40 min hop".
const RIDE_KM = 3; // beyond this, walking isn't a real option
function legMinutes(a, b) {
  const R = Planner.RULES, w = Planner.walkMinutes(a, b);
  if (w <= R.farMin) return w;
  const d = km(a, b);
  return d > RIDE_KM ? Math.max(R.transitMin, Math.round(d / (R.transitKmh || 40) * 60 / 5) * 5) : w;
}
const fmtMinutes = (min) => (min >= 90 ? t("hoursMinutes", { h: Math.floor(min / 60), m: min % 60 }) : t("minutesShort", { m: min }));

function dayLoad(list) {
  const R = Planner.RULES;
  return list.reduce((n, s, i) => n + Planner.visitMinutes(s) + (R.stopOverheadMin || 0) + (i ? legMinutes(list[i - 1], s) : 0), 0);
}

function perCityCounts(days) {
  const per = new Map();
  days.forEach((d) => per.set(d.city, (per.get(d.city) || 0) + 1));
  return [...per].map(([city, n]) => ({ city, days: n }));
}

// The long-leg note on the first day in the next row, when the day before is in the previous row (ux.md E5)
function dayLegHtml(i) {
  const days = plannedDays();
  if (!legsNow.length || !days[i] || !days[i - 1]) return "";
  const a = Planner.matchCity(trip, stops, days[i - 1].city), b = Planner.matchCity(trip, stops, days[i].city);
  const leg = a && b && a !== b ? legsNow.find((l) => l.from === a && l.to === b) : null;
  return leg ? legHtml(leg) : "";
}

function dayBlockHtml(d, i, n, list, stay, color, single) {
  const heading = t("dayHeadingFull", { i: i + 1, date: dayShort(d.date), city: d.city });
  const moved = list.filter((s) => moveInfo.get(s.id)?.to === d.date).length;
  const cards = single ? dayCards(d.date) : [], cardFull = cards.some((x) => x.s.kind === "dayFull");
  const mine = sg.items.filter((x) => x.date === d.date).length;
  let h = `<div class="dayBlock" data-follow="${esc(d.city)}" data-ids="${esc(list.map((x) => x.id).join(" "))}"><h3 class="dayHeading" tabindex="-1"><span class="dot" style="background:${esc(color)}"></span>${esc(heading)}</h3>
    ${dayTypeHtml(d, i)}<p class="dayMeta">${esc([t("placesCount", { n: list.length }), ...(list.length ? [aboutText(dayLoad(list))] : [])].join(" · ") + (!single && mine ? " · " + t("suggCount", { n: mine }) : ""))}</p>
    ${dayLegHtml(i)}${single ? suggMoreHtml() : ""}${cards.map((x) => suggCardHtml(x)).join("")}`;
  if (single && list.length) {
    const wide = window.matchMedia("(min-width: 700px)").matches;
    const links = Hours.dayLinks(list, stay, wide ? { maxWaypoints: Hours.MAX_WAYPOINTS.other } : {});
    h += `<div class="dayLinks" role="group" aria-label="${esc(t("dayOpenMaps"))}">${links.map((u, k) =>
      `<a class="btnSecondary" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(links.length > 1 ? t("dayOpenPart", { i: k + 1, n: links.length }) : t("dayOpenMaps"))} <span aria-hidden="true">↗</span><span class="sr">${esc(t("footerNewTab"))}</span></a>`).join("")}</div>`;
  }
  if (moved) h += `<p class="dayNote warn"><span class="ico ico-warn" aria-hidden="true"></span><span>${esc(t("hoursMovedCount", { n: moved }))}</span></p>`;
  const mins = dayLoad(list);
  if (!cardFull && mins > Planner.RULES.dayMin) h += `<p class="dayNote warn"><span class="ico ico-clock" aria-hidden="true"></span><span>${esc(t("dayFull", { h: Math.round(mins / 60) }))}</span></p>`;
  if (!cardFull && list.length > 6) h += `<p class="dayNote warn"><span class="ico ico-warn" aria-hidden="true"></span><span>${esc(t("dayBusy", { n: list.length }))}</span></p>`;
  const unknown = hoursChecked ? list.filter((s) => !hoursMap.has(s.id)).length : 0;
  if (unknown > 1) h += `<p class="dayNote"><span>${esc(t("hoursUnknownCount", { n: unknown }))}</span></p>`;
  h += list.length
    ? `<div class="stopsCard"><ol class="stops dayList">${dayRowsHtml(list, { stay: stay || null, color, showStay: single })}</ol>${cardFootHtml(list, true)}</div>`
    : `<div class="dayState"><p>${esc(t("dayEmpty"))}</p><button type="button" class="btnSecondary" data-act="addstop">${esc(t("dayAddStop"))}</button></div>`;
  if (single) {
    h += `<div data-hotel-slot data-city="${esc(d.city)}"></div>
      <div class="dayTools"><button type="button" id="checkHoursBtn" class="btnSecondary" data-act="check">${esc(t("hoursCheck"))}</button>
      <button type="button" id="replanBtn" class="btnSecondary" data-act="replan">${esc(t("planAgain"))}</button>${undoLastHtml()}</div>`;
  }
  return h + "</div>";
}

// The day picker
function selectDay(v) {
  dayShown = v; suggMoreOpen = false;
  render();
  const d = plannedDays().find((x) => x.date === v);
  $("dayStatus").textContent = d ? `${t("dayHeading", { date: dayShort(v), city: d.city })}, ${t("stopsCount", { n: Planner.dayStops(trip, stops, v).length })}`
    : v === "all" ? t("dayAll") : t("dayUnplanned", { n: unplannedList().length });
}
$("dayStrip").addEventListener("click", (e) => {
  const b = e.target.closest("[data-day]");
  if (b && trip) selectDay(b.dataset.day);
});
// Arrow keys, Home and End move between the day buttons (Tab reaches them all as well)
$("dayStrip").addEventListener("keydown", (e) => {
  const keys = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 };
  const all = [...$("dayStrip").querySelectorAll(".dayChip")], i = all.indexOf(document.activeElement);
  if (i < 0 || !(e.key in keys || e.key === "Home" || e.key === "End")) return;
  e.preventDefault();
  all[e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : Math.min(all.length - 1, Math.max(0, i + keys[e.key]))].focus();
});

$("dayBody").addEventListener("click", (e) => {
  if (suggClick(e) || stopClick(e)) return;
  const b = e.target.closest("[data-act], #changeHotelBtn");
  if (!b || !trip) return;
  const act = b.dataset.act;
  if (b.id === "changeHotelBtn") { $("hotelBox").open = true; $("hotelName").focus(); }
  else if (act === "move") openMove(b.dataset.id);
  else if (act === "time") openTime(b.dataset.id, b.dataset.focus === "day");
  else if (act === "keep") keepOnDay(b.dataset.id, b.dataset.day);
  else if (act === "must") toggleMust(b.dataset.id);
  else if (act === "walk") walkInstead(b.dataset.a, b.dataset.b);
  else if (act === "check") checkHours();
  else if (act === "replan") startReplan();
  else if (act === "addstop") { if (view === "budget" || view === "todo") { view = "city"; render(); } $("add").scrollIntoView({ block: "center" }); $("name").focus(); }
});

function startReplan() { replanning = true; setup = null; render(); $("planDaysBtn")?.focus(); }

// "Your days don't follow your starting and ending cities yet" (ux.md D2.B): only a notice; nothing reshuffles until Plan my days
let staleLater = false;          // "Not now": hidden for this visit to the trip
$("dayStalePlan").addEventListener("click", startReplan);
$("dayStaleLater").addEventListener("click", () => { staleLater = true; $("dayStaleNote").hidden = true; ($("dayStrip").querySelector("[aria-current]") || $("dayStrip").querySelector(".dayChip"))?.focus(); });
const staleShown = () => !!trip && !trip.readOnly && !staleLater && !replanning && hasPlan() && Planner.orderStale(trip, stops);

// Keep on Monday: back to the first day and never moved by a re-plan (keepDay)
function keepOnDay(id, date) {
  const s = stopById(id);
  if (!s || trip.readOnly || !date) return;
  replaceStop({ ...s, day: date, keepDay: true });
  moveInfo.delete(id);
  save(); render();
  announce(t("moved", { name: s.name, date: dayLong(date) }));
  focusRow(id, "move");
}

function focusRow(id, act) {
  openRows.add(id);                                    // the buttons live in the row's detail: open it
  [...$("dayBody").querySelectorAll(".stop")].find((x) => x.dataset.id === id)?.querySelector(".rowToggle")?.setAttribute("aria-expanded", "true");
  [...$("dayBody").querySelectorAll(".stop")].find((x) => x.dataset.id === id)?.querySelector(".rowMore")?.removeAttribute("hidden");
  const el = [...$("dayBody").querySelectorAll(`.stopActions [data-act="${act}"]`)].find((x) => x.dataset.id === id);
  (el || $("dayBody").querySelector(".dayHeading"))?.focus();
}

// ---- Move ----
const moveDlg = $("moveDialog");
let moveId = null;
function openMove(id) {
  const s = stopById(id);
  if (!s || !trip || trip.readOnly || !hasPlan()) return;
  moveId = id;
  $("moveDialogTitle").textContent = t("stopMoveNamed", { name: s.name });
  $("moveList").innerHTML = plannedDays().map((d) => {
    const cur = d.date === s.day;
    return `<li><button type="button" class="moveItem" data-day="${esc(d.date)}"${cur ? ' aria-current="true" disabled' : ""} aria-label="${esc(t("moveTo", { date: dayShort(d.date) }) + ", " + d.city)}">
      <span class="moveDay">${esc(dayShort(d.date))}</span><span class="moveCity">${esc(d.city + (cur ? " · " + t("moveCurrent") : ""))}</span></button></li>`;
  }).join("");
  const unp = !plannedDays().some((d) => d.date === s.day);
  $("moveUnplanned").disabled = unp;
  if (unp) $("moveUnplanned").setAttribute("aria-current", "true"); else $("moveUnplanned").removeAttribute("aria-current");
  moveDlg.showModal();
  moveDlg.querySelector(".moveItem:not(:disabled)")?.focus();
}
moveDlg.addEventListener("click", (e) => {
  const b = e.target.closest(".moveItem");
  if (b && !b.disabled) { moveDlg.close(); doMove(moveId, b.dataset.day); }
});
$("moveCancel").addEventListener("click", () => moveDlg.close());

function doMove(id, date) {
  const s = stopById(id);
  if (!s || !trip || trip.readOnly) return;
  const before = { ...s }, seen = new Set(sg.items.map((x) => x.s.id));
  let next;
  if (date) next = { ...s, day: date, keepDay: true };          // a hand move is never undone by a re-plan
  else { const { day, time, keepDay, ...rest } = s; next = rest; }   // Unplanned: a time needs a day, so it goes too (Undo brings it back)
  replaceStop(next); moveInfo.delete(id);
  save(); render();
  const text = !date ? t("movedUnplanned", { name: s.name })
    : TIME_RE.test(s.time) ? t("fixedMovedKeeps", { name: s.name, date: dayLong(date), time: fmtClock(s.time) })
    : t("moved", { name: s.name, date: dayLong(date) });
  announce(text + newSuggText(seen));
  showToast(text, { act: () => undoMove(before), trip: trip.id });
  focusRow(id, "move");
}

function undoMove(before) {
  if (!trip || !stopById(before.id)) return;
  replaceStop(before); save(); render();
  focusRow(before.id, "move");
}

// ---- Fixed time ----
const timeDlg = $("timeDialog");
let timeId = null;
function openTime(id, focusDay = false) {
  const s = stopById(id);
  if (!s || !trip || trip.readOnly) return;
  if (!tripDateList().length) return openTripDialog("edit", trip.id);
  timeId = id;
  $("timeDialogTitle").textContent = t("fixedTitle", { name: s.name });
  $("timeDay").innerHTML = (s.day && plannedDays().some((d) => d.date === s.day) ? "" : `<option value="">—</option>`)
    + plannedDays().map((d) => `<option value="${esc(d.date)}">${esc(t("dayHeading", { date: dayShort(d.date), city: d.city }))}</option>`).join("");
  $("timeDay").value = s.day || "";
  $("timeInput").value = TIME_RE.test(s.time) ? s.time : "";
  ["timeDayErr", "timeErr"].forEach((x) => { $(x).hidden = true; });
  $("timeRemoveRow").hidden = !TIME_RE.test(s.time);
  timeDlg.showModal();
  (focusDay || !s.day ? $("timeDay") : $("timeInput")).focus();
}
$("timeCancel").addEventListener("click", () => timeDlg.close());
function timeError(id, text) { $(id).textContent = text; $(id).hidden = false; $(id === "timeErr" ? "timeInput" : "timeDay").focus(); }
$("timeForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const s = stopById(timeId), day = $("timeDay").value, time = $("timeInput").value;
  $("timeDayErr").hidden = true; $("timeErr").hidden = true;
  if (!s) return timeDlg.close();
  if (!day) return timeError("timeDayErr", t("fixedNeedDay"));
  if (!TIME_RE.test(time)) return timeError("timeErr", t("fixedNeedTime"));
  replaceStop({ ...s, day, time }); moveInfo.delete(s.id);
  timeDlg.close();
  if (/^\d{4}-/.test(dayShown || "") && dayShown !== day) dayShown = day;
  save(); render();
  announce(t("fixedSaved", { name: s.name, time: fmtClock(time) }));
  focusRow(s.id, "time");
});
$("timeRemoveBtn").addEventListener("click", () => {
  const s = stopById(timeId);
  timeDlg.close();
  if (!s) return;
  const { time, ...rest } = s;
  replaceStop(rest); save(); render();
  announce(t("fixedRemoved", { name: s.name }));
  focusRow(s.id, "time");
});

// ---- Where you're staying (the same suggestions as the add form) ----
let hotelPicked = null, hotelOptions = [], hotelActive = -1, hotelTimer, hotelNo = 0;
const hotelSay = (text, kind = "") => { $("hotelMsg").textContent = text; $("hotelMsg").className = "msg " + kind; };

function prepHotel(city) {
  const box = $("hotelBox"), stay = stayFor(city);
  if (box.dataset.city !== city) { $("hotelName").value = ""; hotelPicked = null; hotelSay(""); box.open = false; }
  box.dataset.city = city;
  box.hidden = !!trip.readOnly;
  $("hotelSummary").textContent = stay ? `${t("hotelTitle")}: ${stay.name}` : t("hotelAsk", { city });
  $("hotelAddBtn").textContent = t(stay ? "hotelChange" : "hotelAdd");
  $("hotelRemoveBtn").hidden = !stay;
}

function showHotelSuggest(list) {
  hotelOptions = list; hotelActive = -1;
  $("hotelSuggest").innerHTML = list.map((s, i) => `<li role="option" data-i="${i}"><strong>${esc(s.title)}</strong>${s.subtitle ? `<span>${esc(s.subtitle)}</span>` : ""}</li>`).join("");
  $("hotelSuggest").hidden = !list.length;
  $("hotelName").setAttribute("aria-expanded", String(!!list.length));
}
function hideHotelSuggest() { hotelNo++; showHotelSuggest([]); }

async function chooseHotel(i) {
  const s = hotelOptions[i];
  if (!s) return;
  hideHotelSuggest();
  $("hotelName").value = s.title;
  hotelSay(t("gettingAddress"));
  const id = trip?.id;
  try {
    const place = await s.resolve();
    if (trip?.id !== id) return;
    hotelPicked = { title: s.title, place };
    hotelSay(t("addressFilledIn"), "ok");
  } catch { hotelPicked = null; hotelSay(t("addressNotFetched"), "err"); }
}

$("hotelName").addEventListener("input", () => {
  hotelPicked = null;
  clearTimeout(hotelTimer);
  const text = $("hotelName").value.trim();
  if (text.length < 3) return hideHotelSuggest();
  hotelTimer = setTimeout(async () => {
    const mine = ++hotelNo;
    try { const list = await findSuggestions(text); if (mine === hotelNo) showHotelSuggest(list); } catch { /* typing the name still works */ }
  }, 300);
});
$("hotelName").addEventListener("keydown", (e) => {
  if ($("hotelSuggest").hidden) return;
  const move = (n) => { hotelActive = (n + hotelOptions.length) % hotelOptions.length;
    [...$("hotelSuggest").children].forEach((li, k) => li.classList.toggle("active", k === hotelActive)); };
  if (e.key === "ArrowDown") { e.preventDefault(); move(hotelActive + 1); }
  else if (e.key === "ArrowUp") { e.preventDefault(); move(hotelActive - 1); }
  else if (e.key === "Enter" && hotelActive >= 0) { e.preventDefault(); chooseHotel(hotelActive); }
  else if (e.key === "Escape") hideHotelSuggest();
});
$("hotelSuggest").addEventListener("mousedown", (e) => {
  const li = e.target.closest("li");
  if (li) { e.preventDefault(); chooseHotel(+li.dataset.i); }
});
$("hotelName").addEventListener("blur", () => setTimeout(hideHotelSuggest, 150));

function saveStays(list) {
  const r = Store.updateTrip(trip, { stays: list });
  noteSave(r, trip);
  trip.stays = list;
  return r;
}

$("hotelForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("hotelName").value.trim(), city = $("hotelBox").dataset.city;
  if (!name || !trip || trip.readOnly || !city) return;
  const id = trip.id;
  $("hotelAddBtn").disabled = true;
  hotelSay(t("findingAddress"));
  try {
    const place = hotelPicked ? hotelPicked.place : await geocode(name);
    if (trip?.id !== id) return;
    const { city: _own, ...rest } = place;          // the stay belongs to the day's city, whatever the lookup calls it
    const stay = { ...rest, city, name: hotelPicked?.title || name };
    saveStays([...(trip.stays || []).filter((x) => x.city !== city), stay]);
    hotelPicked = null; $("hotelName").value = ""; hotelSay("");
    $("hotelBox").open = false;
    render();
    announce(t("hotelSet", { name: stay.name }));
    $("changeHotelBtn")?.focus();
  } catch { if (trip?.id === id) hotelSay(t("hotelNotFound"), "err"); }
  finally { $("hotelAddBtn").disabled = false; }
});
$("hotelRemoveBtn").addEventListener("click", () => {
  const city = $("hotelBox").dataset.city, stay = stayFor(city);
  if (!stay || !trip || trip.readOnly) return;
  saveStays((trip.stays || []).filter((x) => x.city !== city));
  $("hotelBox").open = false;
  render();
  announce(t("hotelRemoved", { name: stay.name }));
});

// ---- Google places looked up again after 30 days (only when a key is working; never deletes anything) ----
const refreshing = new Set();
async function refreshStale() {
  if (!trip || refreshing.has(trip.id) || !window.google?.maps?.importLibrary) return;
  const id = trip.id;
  refreshing.add(id);
  try {
    const own = trip?.id === id ? trip : Store.loadTrip(id);
    const stays = (own?.stays || []).map((x) => ({ ...x, id: "stay:" + x.city })); // hotels found on Google follow the same rule
    const { updated } = await Hours.refreshStale([...stops, ...stays], { tripId: id });
    if (!updated.length) return;
    const cur = trip?.id === id ? trip : Store.loadTrip(id);
    if (!cur || cur.readOnly) return;
    const by = new Map(updated.map((u) => [u.id, u.fresh]));
    const next = cur.stops.map((s) => (by.has(s.id) ? { ...s, ...by.get(s.id) } : s));
    if (cur === trip) setStops(next); else cur.stops = next;
    save(cur, next);
    if ((cur.stays || []).some((x) => by.has("stay:" + x.city))) {
      const nextStays = cur.stays.map((x) => (by.has("stay:" + x.city) ? { ...x, ...by.get("stay:" + x.city) } : x));
      noteSave(Store.updateTrip(cur, { stays: nextStays }), cur);
      cur.stays = nextStays;
    }
    if (trip?.id === id) render();
  } catch { /* the saved coordinates stay as they are */ } finally { refreshing.delete(id); }
}

// ---------- Budget view (docs/design/budget/ux.md; the numbers come from Budget.compute in budget.js) ----------
// The view only draws what Budget.compute returns and saves what the traveler types, through Budget.setItem, removeItem,
// mergeRates, setPairRate and useEcbRate and Store.updateTrip(trip, { budget }). The estimates and the rates are checked in
// budget.js and store.js; here every value that reaches innerHTML goes through esc() (or a number from Intl).
const bud = {
  B: null,                   // the last Budget.compute result on screen
  useCodes: false,           // both currencies would show the same symbol: show their codes
  draft: null,               // the first-run and details answers while she makes them: { tripId, travelers, rooms, touched, style, home }
  fetched: new Set(),        // trip ids whose rates were asked for this page load
  busy: false,               // a rates request is running
  rate: { tripId: null, state: "idle", code: "" },   // idle | loading | ok | failed | busy | offline | missing
  freeOpen: new Set(),       // cities whose "free or unknown entry" list is open
  focus: null,               // "key:<line key>" or "id:<element id>": where focus goes after the next redraw
  edit: null,                // the line being edited: { key, line, kind, newOther }
  rateEdit: null,            // { from, to, needUsd }
  showSecond: false,         // the € / £ switch: show the second currency (this visit only)
};
const RATE_TIMEOUT_MS = 8000;

// ---- small helpers ----
class Html { constructor(html) { this.html = html; } }
const H = (html) => new Html(html);
// t() with some values already HTML (from H()): the words are escaped, the marked values go in as they are.
function tHtml(key, vals = {}) {
  const parts = [], plain = {};
  for (const [k, v] of Object.entries(vals)) {
    if (v instanceof Html) { plain[k] = `\u0001${parts.length}\u0002`; parts.push(v.html); }
    else plain[k] = typeof v === "string" ? v.replace(/[\u0001\u0002]/g, "") : v;   // a name can't fake a marker
  }
  return esc(t(key, plain)).replace(/\u0001(\d+)\u0002/g, (_, i) => parts[+i]);
}

const moneyFmt = new Map();
function money(v, code, { cents = false, name = false, asCode = false } = {}) {
  const frac = cents ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { minimumFractionDigits: 0, maximumFractionDigits: 0 };
  const k = [LANG, code, cents, name, asCode].join("|");
  if (!moneyFmt.has(k)) {
    try { moneyFmt.set(k, new Intl.NumberFormat(uiLocale(), { style: "currency", currency: code, currencyDisplay: name ? "name" : asCode ? "code" : "symbol", ...frac })); }
    catch { moneyFmt.set(k, { format: (n) => `${code} ${n}` }); }
  }
  return moneyFmt.get(k).format(v);
}
const symbolOf = (code) => { try { return new Intl.NumberFormat(uiLocale(), { style: "currency", currency: code }).formatToParts(0).find((p) => p.type === "currency")?.value || code; } catch { return code; } };
const currencyName = (() => {
  let dn = null;
  try { dn = new Intl.DisplayNames(uiLocale(), { type: "currency" }); } catch { /* old browser: show the code */ }
  return (code) => { try { return dn?.of(code) || code; } catch { return code; } };
})();
const regionName = (code) => { try { return new Intl.DisplayNames(uiLocale(), { type: "region" }).of(code) || code; } catch { return code; } };
const fmtPlain = (v, code) => money(v, code, { asCode: bud.useCodes });

// "about €1,500": the words and the symbol are for the eye (aria-hidden); a twin with the currency name is for the screen reader.
// kind: "exact" (her own price, cents kept), "est" (an estimate, whole units) or "round" (a total that holds an estimate: nearest 10).
function amt(v, code, kind, bare = false) {     // bare: no "about" (the sentence around it already says it)
  const n = kind === "round" ? Budget.roundAbout(v, code, trip.budget) : kind === "est" ? Math.round(v) : v;
  const cents = kind === "exact" && !Number.isInteger(n);
  const wrap = (s, skip) => (kind === "exact" || skip ? s : t("budAbout", { amount: s }));   // bare === "vis": no "about" on screen, still spoken
  const vis = money(n, code, { cents, asCode: bud.useCodes }), said = money(n, code, { cents, name: true });
  return H(`<span aria-hidden="true">${esc(wrap(vis, bare))}</span><span class="sr">${esc(wrap(said, bare === true))}</span>`);
}
// the main currency, then the second one: "about €540 · about $583". Totals that are null (no rate) are left out.
function pairHtml(totals, kind, bare = false) {
  const B = bud.B, codes = [B.main, B.second].filter((c) => c && Number.isFinite(totals?.[c]));
  return codes.map((c) => `<span class="budAmt">${amt(totals[c], c, kind, bare).html}</span>`)
    .join('<span aria-hidden="true" class="budDot"> · </span><span class="sr">, </span>');
}
// a unit price, shown in the main currency when it can be converted (a shipped euro price stays in euros)
function unitIn(unit, code) {
  if (!unit) return null;
  if (unit.currency === code) return unit;
  const ref = Budget.TABLE.refRates?.rates || {}, own = trip.budget?.rates || {};
  const per = (c) => (c === "USD" ? 1 : own[c] > 0 ? own[c] : ref[c] > 0 ? ref[c] : null);
  const a = per(unit.currency), b = per(code);
  return a && b ? { amount: unit.amount * b / a, currency: code } : unit;
}
const UNIT_KEY = { stay: "budPerNightRoom", food: "budPerPersonDay", local: "budPerPersonDay", stop: "budPerPersonOne", leg: "budPerPersonOne", other: "budWholeGroup" };
const unitHtml = (l, unit) => tHtml(UNIT_KEY[l.kind], { amount: amt(unit.amount, unit.currency, l.tag === "yours" ? "exact" : "est") });
const styleName = (s) => t({ budget: "budStyleBudget", mid: "budStyleMid", comfort: "budStyleComfort" }[s] || "budStyleMid");
const COMMON_CURRENCIES = "AED ARS AUD BRL CAD CHF CLP CNY COP CZK DKK EGP EUR GBP HKD HUF IDR ILS INR ISK JPY KRW MAD MXN MYR NOK NZD PEN PHP PLN QAR RON SAR SEK SGD THB TRY TWD UAH USD VES VND ZAR".split(" ");
function currencyList(...extra) {
  const set = new Set([...COMMON_CURRENCIES, ...Object.values(Budget.TABLE.countries).map((c) => c.currency), "USD", ...extra].filter((c) => /^[A-Z]{3}$/.test(c || "")));
  return [...set].map((code) => ({ code, label: `${currencyName(code)} (${code})`, name: currencyName(code) }))
    .sort((a, b) => a.name.localeCompare(b.name, uiLocale()));
}
const currencyOptions = (list, selected) => list.map((o) => `<option value="${esc(o.code)}"${o.code === selected ? " selected" : ""}>${esc(o.label)}</option>`).join("");

let budSaidAt = 0;
const bsay = (text, { append = false } = {}) => {
  const el = $("budStatus"), prev = el.textContent.trim();
  const next = append && prev && Date.now() - budSaidAt < 4000 ? `${prev} ${text}` : text;   // a rate update must not wipe "Budget ready"
  budSaidAt = Date.now();
  el.textContent = el.textContent === next ? next + "\u00a0" : next;
};
// "1.5" and "1,50" both work; thousands separators don't. Returns a number or null.
function parseDecimal(text, maxDecimals = 2) {
  const s = String(text ?? "").trim();
  if (!new RegExp(`^(\\d+([.,]\\d{1,${maxDecimals}})?|[.,]\\d{1,${maxDecimals}})$`).test(s)) return null;
  const n = Number(s.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}
// The decimal mark of the chosen language, for prices written back into a field (she may type a comma or a point; both are read)
const decimalMark = () => new Intl.NumberFormat(uiLocale()).formatToParts(1.5).find((p) => p.type === "decimal")?.value || ".";
const fmtRate = (n) => new Intl.NumberFormat(uiLocale(), { maximumSignificantDigits: 4 }).format(n);
const fmtRateInput = (n) => new Intl.NumberFormat(uiLocale(), { maximumSignificantDigits: 5, useGrouping: false }).format(n);
const fmtRateDate = (iso) => {
  const d = new Date(`${iso}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : new Intl.DateTimeFormat(uiLocale(), { month: "short", day: "numeric", timeZone: "UTC" }).format(d);
};

// ---- focus: after a redraw, find the row's button again by its line key ----
function captureBudFocus() {
  const el = document.activeElement;
  if (!el || !$("budgetBody").contains(el)) return null;
  if (el.dataset.key !== undefined && el.dataset.act) return "key:" + el.dataset.key;
  return el.id ? "id:" + el.id : null;
}
function focusBud(target) {
  if (!target) return;
  const [kind, ...rest] = target.split(":"), value = rest.join(":");
  const el = kind === "id" ? document.getElementById(value) : [...$("budgetBody").querySelectorAll("[data-act][data-key]")].find((b) => b.dataset.key === value);
  (el || $("budTitleH"))?.focus();
}

// ---- the page ----
function renderBudget() {
  const box = $("budgetBody"), keep = bud.focus || captureBudFocus();
  bud.focus = null;
  if (!stops.length) { bud.B = null; box.innerHTML = budEmptyHtml(); }
  else if (!trip.budget) { bud.B = null; box.innerHTML = budAskHtml(); syncAsk(box); }
  else {
    const B = Budget.compute(trip, budgetStops());
    bud.B = B;
    bud.useCodes = !!B.second && symbolOf(B.main) === symbolOf(B.second);
    box.innerHTML = budPageHtml(B);
    paintRate();
  }
  focusBud(keep);
  if (stops.length && trip.budget) fetchRates();
}

function budEmptyHtml() {
  return `<h3 id="budTitleH" tabindex="-1">${esc(t("budEmptyTitle"))}</h3><p class="muted">${esc(t("budEmpty"))}</p>
    <button type="button" id="budAddPlaceBtn" class="btnSecondary">${esc(t("budAddPlace"))}</button>`;
}

// ---- first run, and the details sheet: the same four questions ----
function newDraft(fresh) {
  const d = trip.budget && !fresh ? trip.budget : Budget.defaults(stops);
  bud.draft = { tripId: trip.id, travelers: d.travelers, rooms: d.rooms, touched: d.rooms !== Budget.roomsFor(d.travelers), style: d.style, home: d.homeCurrency };
  return bud.draft;
}
function stepperHtml(field, label, fewer, more, value) {
  return `<div class="budAskField"><p class="budLbl" id="bud-${field}-lbl">${esc(label)}</p>
    <div class="stepper" role="group" aria-labelledby="bud-${field}-lbl">
      <button type="button" class="stepBtn minus" data-bstep="${field}" data-dir="-1" aria-label="${esc(fewer)}"></button>
      <output class="stepVal" data-bout="${field}">${value}</output>
      <button type="button" class="stepBtn plus" data-bstep="${field}" data-dir="1" aria-label="${esc(more)}"></button>
    </div></div>`;
}
function askFieldsHtml(p, d) {
  const radios = Budget.STYLES.map((s) => {
    const K = { budget: "Budget", mid: "Mid", comfort: "Comfort" }[s];
    return `<label class="budRadio"><input type="radio" name="${p}Style" value="${s}"${d.style === s ? " checked" : ""}>
      <span class="budRadioText"><span class="budRadioName">${esc(t("budStyle" + K))}</span><span class="budRadioHint">${esc(t("budStyle" + K + "Hint"))}</span></span></label>`;
  }).join("");
  return `${stepperHtml("travelers", t("budTravelers"), t("budTravelersFewer"), t("budTravelersMore"), d.travelers)}
    ${stepperHtml("rooms", t("budRooms"), t("budRoomsFewer"), t("budRoomsMore"), d.rooms)}
    <p class="muted budHint">${esc(t("budRoomsHint"))}</p>
    <fieldset class="budStyleSet"><legend class="budLbl">${esc(t("budStyle"))}</legend>${radios}</fieldset>
    <label for="${p}Home">${esc(t("budHomeCurrency"))}</label>
    <select id="${p}Home" class="budHome" aria-describedby="${p}HomeHelp">${currencyOptions(currencyList(d.home), d.home)}</select>
    <p class="muted budHint" id="${p}HomeHelp">${esc(t("budHomeHelp"))}</p>`;
}
function budAskHtml() {
  const d = bud.draft?.tripId === trip.id ? bud.draft : newDraft(true);
  return `<section class="budAsk" aria-labelledby="budTitleH"><h3 id="budTitleH" tabindex="-1">${esc(t("budAskTitle"))}</h3>
    <p class="muted">${esc(t("budAskIntro"))}</p>
    <form id="budAskForm" novalidate>${askFieldsHtml("budAsk", d)}
      <button type="submit" class="btnPrimary budShow"${trip.readOnly ? " disabled" : ""}>${esc(t("budShow"))}</button></form></section>`;
}
// steppers write straight into the numbers on screen, so a focused button keeps focus
function syncAsk(root) {
  const d = bud.draft;
  if (!d) return;
  if (!d.touched) d.rooms = Budget.roomsFor(d.travelers);
  d.rooms = Math.min(d.rooms, d.travelers);
  root.querySelectorAll("[data-bout]").forEach((o) => { o.textContent = d[o.dataset.bout]; });
  root.querySelectorAll("[data-bstep]").forEach((b) => {
    const f = b.dataset.bstep, dir = +b.dataset.dir, hi = f === "travelers" ? Budget.LIMITS.travelers : d.travelers;
    b.disabled = dir < 0 ? d[f] <= 1 : d[f] >= hi;
  });
}
function askClick(e, root) {
  const b = e.target.closest("[data-bstep]");
  if (!b || !bud.draft) return;
  const d = bud.draft, f = b.dataset.bstep;
  if (f === "travelers") d.travelers = Math.min(Budget.LIMITS.travelers, Math.max(1, d.travelers + +b.dataset.dir));
  else { d.rooms = Math.min(d.travelers, Math.max(1, d.rooms + +b.dataset.dir)); d.touched = true; }
  syncAsk(root);
  if (b.disabled) b.parentElement.querySelector(".stepBtn:not(:disabled)")?.focus();
}
function askChange(e) {
  if (!bud.draft) return;
  if (e.target.matches('input[type="radio"]')) bud.draft.style = e.target.value;
  else if (e.target.matches("select.budHome")) bud.draft.home = e.target.value;
}

function setupText(B) { return t("budSetupLine", { travelers: B.travelers, rooms: B.rooms, style: styleName(B.style) }); }

// Shows what the store actually saved (it cleans the budget); when the save fails, the last saved budget stays.
function commitBudget(tr, next) {
  const r = Store.updateTrip(tr, { budget: next });
  noteSave(r, tr);
  // Saved: show what the store kept (it may have cleaned it). Not saved: keep the edit on screen
  // with the "Couldn't save" banner, as the rest of the app does with unsaved stops.
  const fresh = r.ok ? Store.loadTrip(tr.id) : null;
  if (fresh) { if (fresh.budget) tr.budget = fresh.budget; else delete tr.budget; }
  else if (!r.ok) { if (next) tr.budget = next; else delete tr.budget; }
  return r;
}

$("budgetBody").addEventListener("submit", (e) => {
  if (e.target.id !== "budAskForm") return;
  e.preventDefault();
  if (!trip || trip.readOnly || !stops.length) return;
  const d = bud.draft || newDraft(true), f = e.target;
  const next = { ...Budget.defaults(stops), travelers: d.travelers, rooms: d.rooms, style: f.querySelector('input[name="budAskStyle"]:checked')?.value || d.style,
    homeCurrency: f.querySelector("select.budHome")?.value || d.home };
  commitBudget(trip, next);
  bud.draft = null;
  bud.fetched.delete(trip.id);
  render();
  $("budTitleH")?.focus();
  const said = totalText();
  bsay(t("budReady", { amount: said.charAt(0).toLocaleUpperCase(uiLocale()) + said.slice(1), n: next.travelers }));
});

// "about 4,800 euros" for a status sentence: plain words from Intl, no symbols
function totalText() {
  const B = Budget.compute(trip, budgetStops()), c = B.main, v = B.estimated ? Budget.roundAbout(B.total[c], c, trip.budget) : B.total[c];
  const said = money(v, c, { name: true });
  return B.estimated ? t("budAbout", { amount: said }) : said;
}

// ---- the page, top to bottom ----
// Top card (the whole trip), then one table (cities x Hotel, Food, Sights), the sights lists, trains, other costs.
// Amounts show in one currency at a time: the main one, or the second one with the € / £ switch (not saved).
const kindOf = (est) => (est ? "round" : "exact");
const shownCode = (B) => (bud.showSecond && B.second ? B.second : B.main);
const BUD_DOT = '<span aria-hidden="true" class="budDot"> · </span><span class="sr">, </span>';
const oneAmt = (totals, code, kind, bare = false) => (Number.isFinite(totals?.[code]) ? `<span class="budAmt">${amt(totals[code], code, kind, bare).html}</span>` : "");
const plainNum = (v) => new Intl.NumberFormat(uiLocale(), { maximumFractionDigits: 0 }).format(v);
const BUD_CATS = [["stay", "budCatStay"], ["food", "budCatFood"], ["transport", "budCatTransport"], ["tickets", "budCatTickets"], ["other", "budCatOther"]];

function budPageHtml(B) {
  const ro = !!trip.readOnly, code = shownCode(B);
  const byKey = new Map(B.lines.map((l) => [l.key, l]));
  const noDates = B.source === "guess"
    ? `<div class="budNote"><p>${esc(t("budNoDates"))}</p>${ro ? "" : `<button type="button" id="budAddDatesBtn" class="btnSecondary">${esc(t("planAddDates"))}</button>`}</div>` : "";
  const add = ro ? "" : `<button type="button" id="budAddOtherBtn" class="budAdd"${Budget.nextOtherKey(trip.budget) ? "" : " disabled"}><span aria-hidden="true">+</span> ${esc(t("budAddOther"))}</button>`;
  return `<h3 id="budTitleH" tabindex="-1">${esc(t("budTitle"))}</h3>
    <p class="budSetup"><span>${esc(setupText(B))}</span>${ro ? "" : ` <button type="button" id="budChangeBtn" class="rowBtn" aria-label="${esc(t("budChangeNamed", { what: setupText(B) }))}">${esc(t("budChange"))}</button>`}</p>
    ${noDates}
    ${totalCardHtml(B, code)}
    <div id="budRateWrap" class="budRate"></div>
    <div class="budSecHead"><h4 id="budCityH" class="budH">${esc(t("budByCity"))}</h4>${add}</div>
    ${cityTableHtml(B, byKey, code)}
    <p class="budTableNote">${tHtml("budTableNote", { green: H(`<span class="budPill">${esc(t("budGreenWord"))}</span>`) })}</p>
    ${sightsHtml(B, byKey)}
    ${trainsHtml(B, byKey, code)}
    ${othersHtml(B, byKey, code)}
    <p class="muted budNotIncluded">${esc(t("budNotIncluded"))}</p>
    <p class="muted budFootnote">${esc(t("budFootnote"))}</p>`;
}

function totalCardHtml(B, code) {
  const kind = B.estimated ? "round" : "exact", out = B.leftOut[code] || 0, other = code === B.main ? B.second : B.main;
  const sub = [other ? oneAmt(B.total, other, kind) : "", B.perDay ? tHtml("budPerDayShort", { amount: H(oneAmt(B.perDay, code, kind, "vis")) }) : ""].filter(Boolean).join(BUD_DOT);
  const sw = B.second ? `<div class="budSwitch" role="group" aria-label="${esc(t("budShowIn"))}">${[B.main, B.second].map((c, i) => {
    const on = c === code, sym = bud.useCodes ? c : symbolOf(c);
    return `<button type="button" id="budCur${i}" class="budSw" data-act="cur" data-second="${i}" aria-pressed="${on}" aria-label="${esc(t("budShowInNamed", { name: currencyName(c) }))}">${esc(sym)}</button>`;
  }).join("")}</div>` : "";
  const parts = BUD_CATS.map(([c, k]) => ({ c, name: t(k), v: B.categories[c]?.[code] })).filter((p) => Number.isFinite(p.v) && (p.c !== "other" || p.v > 0));
  const sum = parts.reduce((s, p) => s + Math.max(0, p.v), 0);
  const estOf = (c) => B.lines.some((l) => l.cat === c && l.tag === "estimate");
  const bar = sum > 0 ? `<div class="budBar" role="img" aria-label="${esc(t("budBarAlt", { parts: parts.filter((p) => p.v > 0).map((p) => t("budBarPart", { name: p.name, pct: Math.round(p.v / sum * 100) })).join(", ") }))}">${
    parts.filter((p) => p.v > 0).map((p) => `<span class="budSeg budCat-${p.c}" style="flex-grow:${p.v}"></span>`).join("")}</div>` : "";
  const legend = parts.length ? `<ul class="budLegend">${parts.map((p) =>
    `<li><span class="budSwatch budCat-${p.c}" aria-hidden="true"></span><span class="budLegName">${esc(p.name)}</span><strong class="budLegAmt"><span class="budAmt">${amt(p.v, code, kindOf(estOf(p.c)), "vis").html}</span></strong></li>`).join("")}</ul>` : "";
  const pct = B.counted ? Math.min(100, Math.round(B.yours / B.counted * 100)) : 0;
  return `<section class="budTotalCard" aria-labelledby="budTotLbl">
    <div class="budTop"><div class="budTopMain">
      <p id="budTotLbl" class="budTotLbl">${esc(t(B.estimated ? "budTotalEstimated" : "budTotalYours", { n: B.travelers }))}</p>
      <p class="budBig">${oneAmt(B.total, code, kind, "vis")}</p>
      ${sub ? `<p class="budSub">${sub}</p>` : ""}</div>${sw}</div>
    ${B.estimated ? `<p class="budSub">${tHtml("budRange", { low: H(oneAmt(B.low, code, "round")), high: H(oneAmt(B.high, code, "round")) })}</p>` : ""}
    ${B.travelers > 1 ? `<p class="budSub">${esc(t("budPerPerson"))} <span class="budAmts">${oneAmt(B.perPerson, code, kind)}</span></p>` : ""}
    ${bar}${legend}
    <div class="budProg"><span class="budProgBar" aria-hidden="true"><span style="width:${pct}%"></span></span><span class="muted">${esc(t("budYourPrices", { n: B.yours, of: B.counted }))}</span></div>
    ${out > 0 ? `<p class="budLeft">${esc(t("budLeftOut", { n: out }))}</p>` : ""}</section>`;
}

// One price cell. lines: the lines it adds up; attrs: what the button does (edit one line, or open a list).
// Her own prices: green, bold, on a pill; estimates: gray. The words are in the label, so colour is never the only cue.
function cellHtml(B, code, what, lines, attrs, listN = 0) {
  const priced = lines.filter((l) => l.tag !== "none"), vals = priced.map((l) => l.totals[code]).filter(Number.isFinite);
  const mine = priced.length > 0 && priced.every((l) => l.tag === "yours");
  const amount = money(vals.reduce((a, b) => a + b, 0), code, { name: true });
  let text, label, cls = mine ? "mine" : "est";
  if (!priced.length) { text = "+"; label = t("budAddPriceNamed", { name: what }); cls = "none"; }
  else if (!vals.length) { text = "–"; label = t("budCellNoRate", { what }); }
  else { text = plainNum(vals.reduce((a, b) => a + b, 0)); label = t(mine ? "budCellYours" : "budCellEst", { what, amount }); }
  const act = listN ? t("budShowList", { n: listN }) : t("budEdit");
  if (trip.readOnly) return `<span class="budPrice ${cls}"><span aria-hidden="true">${esc(text)}</span><span class="sr">${esc(label)}</span></span>`;
  return `<button type="button" class="budPrice ${cls}" ${attrs} aria-label="${esc(priced.length ? `${label}. ${act}` : label)}"><span aria-hidden="true">${esc(text)}</span></button>`;
}

function cityTableHtml(B, byKey, code) {
  const sums = { stay: 0, food: 0, sights: 0, all: 0 };
  const add = (k, v) => { if (Number.isFinite(v)) sums[k] += v; };
  const rows = B.cities.map((c, i) => {
    const L = c.keys.map((k) => byKey.get(k)), title = c.cities.length > 1 ? c.cities.join(" + ") : c.city;
    const stay = L.find((l) => l.kind === "stay"), food = L.find((l) => l.kind === "food");
    const sights = L.filter((l) => l.kind === "local" || l.kind === "stop");
    const one = (l, what) => cellHtml(B, code, what, [l], `data-act="edit" data-key="${esc(l.key)}"`);
    const sightsWhat = t("budSightsIn", { city: title });
    const sightsCell = sights.length === 1 ? cellHtml(B, code, sightsWhat, sights, `data-act="edit" data-key="${esc(sights[0].key)}"`)
      : cellHtml(B, code, sightsWhat, sights, `id="budSightsBtn${i}" data-act="sights" data-i="${i}"`, sights.length + c.free.length);
    add("stay", stay.totals[code]); add("food", food.totals[code]); add("all", c.totals[code]);
    add("sights", sights.reduce((s, l) => s + (Number.isFinite(l.totals[code]) ? l.totals[code] : 0), 0));
    const nights = stay.qtyGuess ? t("budNightsGuess", { n: stay.qty }) : t("budNightsN", { n: stay.qty });
    return `<tr><th scope="row"><span class="budCityName">${esc(title)}</span><span class="budCityNights">${esc(nights)}</span></th>
      <td>${one(stay, lineName(stay))}</td><td>${one(food, lineName(food))}</td><td>${sightsCell}</td>
      <td class="budTot">${Number.isFinite(c.totals[code]) ? esc(plainNum(c.totals[code])) : "–"}</td></tr>`;
  }).join("");
  const head = ["budColCity", "budColHotel", "budColFood", "budColSights", "budColTotal"].map((k) => `<th scope="col">${esc(t(k))}</th>`).join("");
  return `<div class="budTableWrap"><table class="budTable" aria-labelledby="budCityH"><caption class="sr">${esc(t("budTableIn", { name: currencyName(code) }))}</caption>
    <thead><tr>${head}</tr></thead><tbody>${rows}</tbody>
    <tfoot><tr><th scope="row">${esc(t("budRowTotal"))}</th><td>${esc(plainNum(sums.stay))}</td><td>${esc(plainNum(sums.food))}</td><td>${esc(plainNum(sums.sights))}</td><td class="budTot">${esc(plainNum(sums.all))}</td></tr></tfoot></table></div>`;
}

// The places and prices behind each city's Sights cell: one disclosure per city; free or unknown entries stay folded inside.
function sightsHtml(B, byKey) {
  const items = B.cities.map((c, i) => {
    const L = c.keys.map((k) => byKey.get(k)).filter((l) => l.kind === "local" || l.kind === "stop");
    const free = c.free.map((sid) => stopById(sid)).filter(Boolean), list = L.length > 1 ? L : [];
    if (!list.length && !free.length) return "";
    const title = c.cities.length > 1 ? c.cities.join(" + ") : c.city;
    const freeHtml = free.length ? `<details class="budFree" data-city="${esc(c.city)}"${bud.freeOpen.has(c.city) ? " open" : ""}><summary>${esc(t("budFreeGroup", { n: free.length }))}</summary>
      <ul class="budLines">${free.map((s) => freeRowHtml(s)).join("")}</ul></details>` : "";
    return `<details class="budSightsCity" id="budSightsCity${i}" data-city="${esc(c.city)}"${bud.freeOpen.has("s:" + c.city) ? " open" : ""}><summary>${esc(t("budSightsSum", { city: title, n: list.length + free.length }))}</summary>
      ${list.length ? `<ul class="budLines">${list.map((l) => lineHtml(B, l, c)).join("")}</ul>` : ""}${freeHtml}</details>`;
  }).join("");
  return items ? `<section class="budGroup" aria-labelledby="budSightsH"><h4 id="budSightsH" class="budH">${esc(t("budSightsHead"))}</h4><p class="muted">${esc(t("budSightsHelp"))}</p>${items}</section>` : "";
}

function trainsHtml(B, byKey, code) {
  if (!B.between.keys.length) return "";
  const rows = B.between.keys.map((k) => {
    const l = byKey.get(k), name = lineName(l), links = budLinksHtml(l, "budLink");
    return `<li class="budLeg"><span class="budLegTitle">${esc(name)}</span>${cellHtml(B, code, name, [l], `data-act="edit" data-key="${esc(l.key)}"`)}
      ${l.tag === "none" ? `<span class="budLegNote muted">${esc(t(l.reason === "flight" ? "budLegFlight" : "budNoEstimate"))}</span>` : ""}${links ? `<span class="budLegLinks">${links}</span>` : ""}</li>`;
  }).join("");
  return `<section class="budGroup budCard" aria-labelledby="budBetweenH"><div class="budSecHead"><h4 id="budBetweenH" class="budH">${esc(t("budBetween"))}</h4>
    <strong class="budSecTotal">${oneAmt(B.between.totals, code, kindOf(B.between.estimated))}</strong></div><ul class="budLegs">${rows}</ul></section>`;
}

function othersHtml(B, byKey, code) {
  const some = B.others.keys.length;
  return `<section class="budGroup" aria-labelledby="budOtherH"><div class="budSecHead"><h4 id="budOtherH" class="budH">${esc(t("budOtherHead"))}</h4>
    ${some ? `<strong class="budSecTotal">${oneAmt(B.others.totals, code, "exact")}</strong>` : ""}</div>
    <p class="muted">${esc(t("budOtherHelp"))}</p>
    ${some ? `<ul class="budLines">${B.others.keys.map((k) => lineHtml(B, byKey.get(k), null)).join("")}</ul>` : `<p class="muted">${esc(t("budOtherNone"))}</p>`}</section>`;
}

const editBtn = (key, none, name) => trip.readOnly ? "" :
  `<button type="button" class="rowBtn budEditBtn" data-act="edit" data-key="${esc(key)}" aria-label="${esc(t(none ? "budAddPriceNamed" : "budEditNamed", { name }))}">${esc(t(none ? "budAddPrice" : "budEdit"))}</button>`;

function freeRowHtml(s) {
  return `<li class="budLine budFreeRow"><div class="budLineHead"><p class="budName">${esc(s.name)}</p>${editBtn(Budget.key.stop(s.id), true, s.name)}</div>
    <p class="muted">${esc(t("budFreeEntry"))}</p></li>`;
}

function lineName(l) {
  return l.kind === "stay" ? t("budLineStay", { city: l.city }) : l.kind === "food" ? t("budLineFood", { city: l.city })
    : l.kind === "local" ? t("budLineLocal", { city: l.city }) : l.kind === "stop" ? l.name
    : l.kind === "leg" ? t("budLegName", { from: l.from, to: l.to }) : l.label || t("budOtherNew");
}
function stayOf(c) {
  const names = c ? [c.city, ...c.cities] : [];
  return (Array.isArray(trip.stays) ? trip.stays : []).find((x) => names.includes(x.city)) || null;
}
// "3 nights, 1 room" / "4 days, 2 travelers" / "2 tickets": how many the price is multiplied by
function lineQty(B, l) {
  if (l.kind === "stay") return t(l.qtyGuess ? "budStayQtyGuess" : "budStayQty", { nights: l.qty, rooms: B.rooms });
  if (l.kind === "food" || l.kind === "local") return t(l.qtyGuess ? "budDaysQtyGuess" : "budDaysQty", { days: l.qty, n: B.travelers });
  return l.kind === "stop" ? t("budTicketQty", { n: B.travelers }) : "";
}

function lineHtml(B, l, c) {
  const name = lineName(l), none = l.tag === "none";
  let detail = "";
  const qty = lineQty(B, l);
  if (l.kind === "stay") {
    const stay = stayOf(c);
    detail = stay ? t("budStayAt", { name: stay.name }) : t("budNoHotel");
  } else if (l.kind === "leg") detail = t("budLegDetail", { km: new Intl.NumberFormat(uiLocale()).format(Math.round(l.km / 10) * 10), n: B.travelers });
  const unit = none ? null : l.tag === "yours" ? l.unit : unitIn(l.unit, B.main);   // her price stays in the currency she typed
  const tag = l.tag === "yours" ? `<span class="budTag yours"><span class="ico ico-check" aria-hidden="true"></span>${esc(t("budYourPrice"))}</span>`
    : l.tag === "estimate" ? `<span class="budTag est"><span class="ico ico-est" aria-hidden="true"></span>${esc(t("budEstimate"))}</span>` : "";
  const totals = Number.isFinite(l.totals[B.main]) ? pairHtml(l.totals, l.tag === "yours" ? "exact" : "est") : "";
  const body = none ? `<p class="budNone">${esc(t(l.reason === "flight" ? "budLegFlight" : "budNoEstimate"))}</p>`
    : `<p class="budUnit">${unitHtml(l, unit)} ${tag}</p>${totals ? `<p class="budLineTotal">${totals}</p>` : `<p class="muted">${esc(t("budNoRateHere"))}</p>`}`;
  return `<li class="budLine${l.tag === "yours" ? " mine" : ""}"><div class="budLineHead"><p class="budName">${esc(name)}</p>${editBtn(l.key, none, name)}</div>
    ${detail ? `<p class="budDetail">${esc(detail)}</p>` : ""}${qty ? `<p class="budQty">${esc(qty)}</p>` : ""}${body}</li>`;
}

// ---- the exchange rate line ----
function rateParts(B) {
  const b = trip.budget, from = B.localCurrency || "USD", to = B.homeCurrency;
  if (from === to) return null;
  return { b, from, to, pair: Budget.pairRate(b, from, to), mine: !!(b.rateManual?.[from] || b.rateManual?.[to]) };
}
function paintRate() {
  const wrap = $("budRateWrap");
  if (!wrap || !bud.B || !trip?.budget) return;
  const p = rateParts(bud.B);
  if (!p) { wrap.innerHTML = ""; return; }
  const had = wrap.contains(document.activeElement) ? document.activeElement.id : "";   // the redraw must not drop her focus
  const rs = bud.rate.tripId === trip.id ? bud.rate : { state: "idle", code: "" }, date = p.b.rateDate ? fmtRateDate(p.b.rateDate) : "";
  const retry = !trip.readOnly && (rs.state === "failed" || rs.state === "busy") ? `<button type="button" id="budRateRetryBtn" class="rowBtn">${esc(t("tripTryAgain"))}</button>` : "";
  let text, change = "";
  if (rs.state === "loading") text = t("budRateLoading");
  else if (p.pair) {
    const shown = fmtRate(p.pair), args = { from: p.from, rate: shown, to: p.to, date };
    text = p.mine || !date ? t("budRateManual", args) : rs.state === "offline" ? t("budRateOffline", { date })
      : rs.state === "failed" || rs.state === "busy" ? t("budRateStale", { date }) : t("budRateLine", args);
    change = `<button type="button" id="budRateChangeBtn" class="rowBtn" aria-label="${esc(t("budRateChangeNamed", { from: p.from, to: p.to }))}">${esc(t("budRateChange"))}</button>`;
  } else {
    const local = p.from === "USD" ? p.to : p.from;
    text = rs.state === "offline" ? t("budRateNoneOffline") : rs.state === "busy" ? t("budRateBusy")
      : rs.state === "missing" ? t("budRateUnsupported", { code: rs.code || local }) : t("budRateNone", { local });
    change = `<button type="button" id="budRateChangeBtn" class="rowBtn">${esc(t("budRateEnter"))}</button>`;
  }
  const buttons = trip.readOnly || rs.state === "loading" ? "" : `<span class="budRateBtns">${change}${retry}</span>`;
  wrap.innerHTML = `<p class="budRateText">${esc(text)}</p>${buttons}`;
  if (had) document.getElementById(had)?.focus();
}

function setRate(tripId, state, code = "") {
  bud.rate = { tripId, state, code };
  if (trip?.id === tripId && view === "budget") paintRate();
}

// One request when Budget opens and needs it, at most once per trip per page load (Try again asks again). A plain GET with
// no custom headers, about 8 seconds, no retry loop. Nothing waits for it: the numbers are already on screen.
async function fetchRates(force = false) {
  if (!trip?.budget || trip.readOnly || bud.busy) return;
  const id = trip.id, url = Budget.frankfurterUrl(trip.budget);
  if (!url) { if (bud.rate.tripId === id && bud.rate.state !== "idle") setRate(id, "idle"); return; }
  if (!force && bud.fetched.has(id)) return;
  if (navigator.onLine === false) return setRate(id, "offline");     // a hint only: a request that fails is handled below
  bud.fetched.add(id); bud.busy = true;
  setRate(id, "loading");
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), RATE_TIMEOUT_MS);
  let state = "failed", fetched = null;
  try {
    const res = await fetch(url, { signal: ctl.signal });
    if (res.ok) { fetched = Budget.ratesFromFrankfurter(await res.json()); state = fetched ? "ok" : "missing"; }
    else if (res.status === 503) state = "busy";                    // the service is busy (Retry-After): tell her, don't retry
    else if (res.status === 404 || res.status === 422) state = "missing";
  } catch { state = navigator.onLine === false ? "offline" : "failed"; }    // timeout, no signal, or an answer that isn't JSON
  finally { clearTimeout(timer); bud.busy = false; }

  const cur = trip?.id === id ? trip : Store.loadTrip(id);
  if (!cur?.budget) return setRate(id, state);
  let code = "", before = null, after = null;
  if (fetched && !cur.readOnly) {
    const was = cur.budget, next = Budget.mergeRates(was, fetched);
    const from = next.localCurrency || "USD", to = next.homeCurrency;
    before = from !== to ? Budget.pairRate(was, from, to) : null;
    after = from !== to ? Budget.pairRate(next, from, to) : null;
    commitBudget(cur, next);
    const lack = Budget.neededCodes(next).filter((c) => !(next.rates?.[c] > 0));
    if (lack.length) { state = "missing"; code = lack[0]; }
  } else if (state === "missing") {
    code = Budget.neededCodes(cur.budget).find((c) => !(cur.budget.rates?.[c] > 0)) || "";
  }
  if (trip?.id !== id) return;
  bud.rate = { tripId: id, state, code };
  if (view !== "budget") return;
  if (fetched) {
    render();
    const B = bud.B, p = B && rateParts(B);
    if (p?.pair && (!before || fmtRate(before) !== fmtRate(after))) bsay(t("budRateUpdated", { from: p.from, rate: fmtRate(p.pair), to: p.to }), { append: true });
  } else {
    paintRate();
    if (state === "busy") bsay(t("budRateBusy"));
  }
}
window.addEventListener("online", () => { if (view === "budget" && bud.rate.state === "offline" && trip?.id === bud.rate.tripId) fetchRates(); });

// ---- clicks on the page ----
$("budgetBody").addEventListener("click", (e) => {
  askClick(e, $("budgetBody"));
  if (!trip) return;
  const edit = e.target.closest('[data-act="edit"]');
  if (edit && !trip.readOnly) return openBudEdit(edit.dataset.key, edit);
  const sw = e.target.closest('[data-act="cur"]');
  if (sw) { bud.showSecond = sw.dataset.second === "1"; return renderBudget(); }
  const list = e.target.closest('[data-act="sights"]');
  if (list) return openSights(list.dataset.i);
  const id = e.target.closest("button")?.id;
  if (id === "budChangeBtn") openBudDetails();
  else if (id === "budRateChangeBtn") openBudRate();
  else if (id === "budRateRetryBtn") fetchRates(true);
  else if (id === "budAddOtherBtn") openBudEdit(null, e.target.closest("button"));
  else if (id === "budAddDatesBtn") { openTripDialog("edit", trip.id); dlgOpener = "budAddDatesBtn"; $("tripStartInput").focus(); }
  else if (id === "budAddPlaceBtn") $("addPlaceBtn").click();   // the Add a stop card lives in By city: the header button switches there and focuses the name
});
$("budgetBody").addEventListener("change", askChange);
$("budgetBody").addEventListener("toggle", (e) => {                        // the sights and free-entry lists keep their state through a redraw
  const d = e.target, k = d.matches?.("details.budSightsCity") ? "s:" + d.dataset.city : d.matches?.("details.budFree") ? d.dataset.city : null;
  if (k) d.open ? bud.freeOpen.add(k) : bud.freeOpen.delete(k);
}, true);
// a Sights price that adds up several lines opens the list under the table and puts focus on it
function openSights(i) {
  const d = $("budSightsCity" + i);
  if (!d) return;
  d.open = true;
  const s = d.querySelector("summary");
  s.focus();
  s.scrollIntoView({ block: "nearest" });
}

// ---- Travelers and style (sheet) ----
const budDetailsDlg = $("budDetailsDialog");
function openBudDetails() {
  if (!trip?.budget || trip.readOnly) return;
  const d = newDraft(false);
  $("budDetailsBody").innerHTML = askFieldsHtml("budDet", d);
  syncAsk($("budDetailsBody"));
  bud.focus = "id:budChangeBtn";
  budDetailsDlg.showModal();
  $("budDetailsBody").querySelector(".stepBtn:not(:disabled)")?.focus();
}
$("budDetailsBody").addEventListener("click", (e) => askClick(e, $("budDetailsBody")));
$("budDetailsBody").addEventListener("change", askChange);
$("budDetailsCancel").addEventListener("click", () => budDetailsDlg.close());
budDetailsDlg.addEventListener("close", () => { $("budDetailsBody").innerHTML = ""; bud.draft = null; if (bud.focus) { focusBud(bud.focus); bud.focus = null; } });
$("budDetailsForm").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!trip?.budget || trip.readOnly) return budDetailsDlg.close();
  const old = trip.budget, d = bud.draft;
  const style = $("budDetailsBody").querySelector('input[name="budDetStyle"]:checked')?.value || d.style;
  const home = $("budDetailsBody").querySelector("select.budHome")?.value || d.home;
  const next = { ...old, travelers: d.travelers, rooms: d.rooms, style, homeCurrency: home };
  budDetailsDlg.close();
  commitBudget(trip, next);
  if (home !== old.homeCurrency && Budget.neededCodes(next).some((c) => !(next.rates?.[c] > 0))) bud.fetched.delete(trip.id);   // ask only when a code has no rate yet
  bud.focus = "id:budChangeBtn";
  render();
  bsay(home !== old.homeCurrency ? t("budHomeSaved", { currency: home })
    : d.travelers !== old.travelers || d.rooms !== old.rooms ? t("budSaved", { n: d.travelers })
    : style !== old.style ? t("budStyleSaved", { style: styleName(style) }) : t("budSaved", { n: d.travelers }));
});

// ---- Edit a price (sheet) ----
const budEditDlg = $("budEditDialog");
const PRICE_LABEL = { stay: "budPriceNight", food: "budPricePersonDay", local: "budPricePersonDay", stop: "budPricePerson", leg: "budPricePerson", other: "budPriceGroup" };

// a line, or (for a stop folded into "free or unknown entry", or a new cost) one made up from the key
function lineForKey(key) {
  const B = bud.B, found = B.lines.find((l) => l.key === key);
  if (found) return found;
  const p = Budget.parseKey(key), s = p?.kind === "stop" ? stopById(p.id) : null;
  if (s) return { key, kind: "stop", cat: "tickets", city: null, name: s.name, stopId: s.id, tag: "none", unit: null, estimate: null, qty: 1, per: B.travelers, totals: {} };
  return null;
}
function openBudEdit(key, opener) {
  if (!trip?.budget || trip.readOnly || !bud.B) return;
  const B = bud.B, isNew = key === null;
  if (isNew) key = Budget.nextOtherKey(trip.budget);
  const l = isNew ? { key, kind: "other", cat: "other", city: null, label: "", tag: "none", unit: null, estimate: null, qty: 1, per: 1, totals: {} } : lineForKey(key);
  if (!l) return;
  bud.edit = { key, line: l, isNew, mode: "unit" };
  bud.focus = opener?.id ? "id:" + opener.id : isNew ? "id:budAddOtherBtn" : "key:" + key;
  const item = trip.budget.items?.[key], mine = l.tag === "yours";
  $("budEditTitle").textContent = isNew ? t("budOtherNew") : lineName(l);
  const hotel = l.kind === "stay" ? stayOf(B.cities.find((c) => c.keys.includes(l.key))) : null;       // "At Hotel Dolomiti" when she chose one
  $("budEditSub").textContent = isNew ? "" : [hotel ? t("budStayAt", { name: hotel.name }) : "", lineQty(B, l)].filter(Boolean).join(" · ");
  $("budEditSub").hidden = !$("budEditSub").textContent;
  $("budEditInfo").innerHTML = budInfoHtml(B, l);
  $("budEditLabelRow").hidden = l.kind !== "other";
  $("budEditLabel").value = l.kind === "other" ? l.label || "" : "";
  $("budEditPriceLbl").textContent = t(PRICE_LABEL[l.kind]);
  $("budEditPrice").value = mine ? String(item.amount).replace(".", decimalMark()) : "";
  const cur = mine ? item.currency : B.main, extra = [B.main, B.second, cur].filter(Boolean);
  $("budEditCur").innerHTML = currencyOptions(currencyList(...extra).filter((o) => extra.includes(o.code)), cur);
  const hasQty = ["stay", "food", "local"].includes(l.kind);
  $("budEditQtyRow").hidden = !hasQty;
  if (hasQty) {
    $("budEditQtyLbl").textContent = t(l.kind === "stay" ? "budNights" : "budDays");
    $("budEditQty").value = String(l.qty);
  }
  $("budEditHint").hidden = l.kind !== "stay";
  $("budEditHint").textContent = l.kind === "stay" ? t("budFreeStay") : "";
  $("budEditLinks").innerHTML = budLinksHtml(l);
  $("budEditUseEstimate").hidden = !(mine && l.kind !== "other");
  $("budEditRemove").hidden = !(l.kind === "other" && !isNew);
  $("budEditUndoRow").hidden = $("budEditRemove").hidden;
  $("budEditModeRow").hidden = !hasQty;
  budPaintMode();
  ["budEditLabelErr", "budEditPriceErr", "budEditQtyErr"].forEach((id) => { $(id).hidden = true; });
  budEditPreview();
  budEditDlg.showModal();
  (l.kind === "other" ? $("budEditLabel") : $("budEditPrice")).focus();
}

function budInfoHtml(B, l) {
  const out = [];
  if (l.estimate) {
    const u = unitIn(l.estimate, B.main), text = tHtml(UNIT_KEY[l.kind], { amount: amt(u.amount, u.currency, "est") });
    out.push(`<p>${tHtml("budEstimateIs", { text: H(text) })}</p>`);
    const c = l.kind === "leg" ? B.cities.find((x) => x.city === l.from || x.cities.includes(l.from)) : B.cities.find((x) => x.keys.includes(l.key));
    if (c && l.kind !== "stop") {
      out.push(`<p class="muted">${esc(c.world || !c.country ? t("budBasisWorld")
        : t("budBasis", { country: regionName(c.country), level: t("budLevel" + c.tier), style: styleName(B.style).toLocaleLowerCase(uiLocale()) }))}</p>`);
    }
    if (l.kind === "stay") {
      const usd = l.taxUSD > 0 ? { amount: l.taxUSD, currency: "USD" } : null;   // the table is in dollars: "about $5"
      out.push(`<p class="muted">${usd ? tHtml("budCityTax", { amount: amt(usd.amount, usd.currency, "est", true) }) : esc(t("budTaxMayApply"))}</p>`);
    }
  } else if (l.kind !== "other") out.push(`<p>${esc(t(l.reason === "flight" ? "budLegFlight" : "budNoEstimate"))}</p>`);
  return out.join("");
}

// The links go to Google Maps, Rome2rio and the sight's own site, with no key and nothing of hers in them but a place name.
// Rome2rio: /map/{from}/{to}, each a name with its country in English ("San-José-Costa-Rica"), spaces as hyphens.
// The country keeps a name like San José from landing in another country (checked live 2026-12-10).
function rome2rioUrl(from, fromCc, to, toCc) {
  const en = (cc) => { try { return /^[A-Z]{2}$/.test(cc || "") ? new Intl.DisplayNames("en", { type: "region" }).of(cc) || "" : ""; } catch { return ""; } };
  const part = (name, cc) => encodeURIComponent([name, en(cc)].filter(Boolean).join(" ").trim().replace(/[\s/]+/g, "-"));
  return `https://www.rome2rio.com/map/${part(from, fromCc)}/${part(to, toCc)}`;
}
function budLinksHtml(l, cls = "btnSecondary") {
  const a = (href, text, label) => `<a class="${cls}" href="${esc(href)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(label)}">${esc(text)} <span aria-hidden="true">↗</span></a>`;
  if (l.kind === "stay") return a("https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent("hotels in " + l.city), t("budCheckHotels"), t("budCheckHotelsNamed", { city: l.city }));
  if (l.kind === "leg") return a(`https://www.google.com/maps/dir/?api=1&travelmode=transit&origin=${encodeURIComponent(l.from)}&destination=${encodeURIComponent(l.to)}`, t("budCheckTrains"), t("budCheckTrainsNamed", { from: l.from, to: l.to })) +
    a(rome2rioUrl(l.from, l.fromCc, l.to, l.toCc), t("budCompareRoutes"), t("budCompareRoutesNamed", { from: l.from, to: l.to }));
  if (l.kind === "stop") {
    const sight = l.sight ? Budget.TABLE.sights.find((s) => s.id === l.sight) : null, s = stopById(l.stopId);
    const href = sight && /^https:\/\//.test(sight.url) ? sight.url : s ? placeLink(s) : "#";
    return (href === "#" ? "" : a(href, t("budCheckTickets"), t("budCheckTicketsNamed", { name: l.name }))) +
      (s && gygWanted(s) && cls === "btnSecondary" ? `<a class="${cls} gygLink" href="${esc(gygUrl(gygQuery(s)))}" target="_blank" rel="sponsored noopener noreferrer" aria-label="${esc(t("gygLinkNamed", { name: s.name }))}">${esc(t("gygLink"))} <span aria-hidden="true">↗</span></a><p class="gygNote">${esc(t("gygNote"))}</p>` : "");
  }
  return "";
}

// what she has typed so far, as the line total in the main and second currency (not announced on every key)
function budEditPreview() {
  const B = bud.B, e = bud.edit;
  if (!e) return;
  const price = parseDecimal($("budEditPrice").value), cur = $("budEditCur").value, q = parseInt($("budEditQty").value, 10);
  const qty = !$("budEditQtyRow").hidden && /^\d{1,2}$/.test($("budEditQty").value.trim()) ? q : e.line.qty;
  const out = $("budEditOut"), noRate = $("budEditNoRate");
  noRate.hidden = true;
  if (price === null) { out.textContent = ""; return; }
  const total = e.mode === "total" ? price : price * qty * e.line.per, parts = [];
  for (const code of [B.main, B.second].filter(Boolean)) {
    const r = code === cur ? 1 : Budget.pairRate(trip.budget, cur, code);
    if (r) parts.push(`<span class="budAmt">${amt(total * r, code, code === cur ? "exact" : "est").html}</span>`);
  }
  if (!parts.length) { out.textContent = ""; noRate.textContent = t("budNoRateHere"); noRate.hidden = false; return; }
  const sum = H(parts.join(BUD_DOT)), l = e.line;
  out.innerHTML = ["stay", "food", "local"].includes(l.kind) ? tHtml(l.kind === "stay" ? "budResultNights" : "budResultDays", { n: qty, rooms: B.rooms, total: sum }) : tHtml("budTotalIs", { total: sum });
}
// per night / per day, or the total for all of them: the saved price is always the unit price (budget.js is unchanged)
const budQtyNow = () => (/^\d{1,2}$/.test($("budEditQty").value.trim()) ? +$("budEditQty").value.trim() : null);
function budPaintMode() {
  const e = bud.edit, l = e?.line;
  if (!l || !["stay", "food", "local"].includes(l.kind)) return;
  const stay = l.kind === "stay", total = e.mode === "total";
  $("budModeUnit").textContent = t(stay ? "budModeNight" : "budModeDay");
  $("budModeTotal").textContent = t(stay ? "budModeTotalNights" : "budModeTotalDays", { n: budQtyNow() ?? l.qty });
  $("budModeUnit").setAttribute("aria-pressed", String(!total));
  $("budModeTotal").setAttribute("aria-pressed", String(total));
  $("budEditPriceLbl").textContent = t(total ? (stay ? "budPriceTotalStay" : "budPriceTotalFood") : PRICE_LABEL[l.kind]);
}
function setBudMode(mode) {
  const e = bud.edit;
  if (!e || e.mode === mode) return;
  const price = parseDecimal($("budEditPrice").value), mult = (budQtyNow() ?? e.line.qty) * e.line.per;
  if (price !== null && mult > 0) $("budEditPrice").value = String(Math.round((mode === "total" ? price * mult : price / mult) * 100) / 100).replace(".", decimalMark());
  e.mode = mode;
  budPaintMode();
  budEditPreview();
}
$("budModeUnit").addEventListener("click", () => setBudMode("unit"));
$("budModeTotal").addEventListener("click", () => setBudMode("total"));
["input", "change"].forEach((ev) => budEditDlg.addEventListener(ev, (e) => { if (e.target.matches("#budEditPrice, #budEditCur, #budEditQty")) budEditPreview(); }));
$("budEditQty").addEventListener("input", () => {
  budPaintMode();
  const e = bud.edit, l = e?.line, v = $("budEditQty").value.trim();
  const showPlan = !!l && ["stay", "food", "local"].includes(l.kind);
  $("budEditQtyHelp").textContent = showPlan && bud.B.source === "plan" && /^\d{1,2}$/.test(v) && +v !== l.qtyPlan
    ? t(l.kind === "stay" ? "budPlanNights" : "budPlanDays", { n: l.qtyPlan, city: l.city }) : "";
});
$("budEditCancel").addEventListener("click", () => budEditDlg.close());
budEditDlg.addEventListener("close", () => { bud.edit = null; if (bud.focus) { focusBud(bud.focus); bud.focus = null; } });

function budErr(id, text, focusId) {
  $(id).textContent = text; $(id).hidden = false;
  $(focusId).setAttribute("aria-invalid", "true");
  $(focusId).focus();
}
$("budEditForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const ed = bud.edit;
  if (!ed || !trip?.budget || trip.readOnly) return budEditDlg.close();
  ["budEditLabel", "budEditPrice", "budEditQty"].forEach((id) => $(id).removeAttribute("aria-invalid"));
  ["budEditLabelErr", "budEditPriceErr", "budEditQtyErr"].forEach((id) => { $(id).hidden = true; });
  const l = ed.line, item = {};
  if (l.kind === "other") {
    item.label = $("budEditLabel").value.trim();
    if (!item.label) return budErr("budEditLabelErr", t("budErrLabel"), "budEditLabel");
  }
  let price = parseDecimal($("budEditPrice").value);
  if (price === null || price > Budget.LIMITS.amount) return budErr("budEditPriceErr", t("budErrPrice"), "budEditPrice");
  let count = l.qty;
  if (!$("budEditQtyRow").hidden) {
    const q = $("budEditQty").value.trim();
    if (!/^\d{1,2}$/.test(q) || +q > Budget.LIMITS.qty) return budErr("budEditQtyErr", t("budErrQty"), "budEditQty");
    if (+q !== l.qtyPlan) item.qty = +q;                  // a count that matches the plan keeps following the plan
    count = +q;
  }
  if (ed.mode === "total") {                               // she typed the total: save the price for one night (or day)
    if (!(count > 0)) return budErr("budEditQtyErr", t("budErrTotalQty"), "budEditQty");
    price = Math.round(price / (count * l.per) * 100) / 100;
  }
  item.amount = price; item.currency = $("budEditCur").value;
  const next = Budget.setItem(trip.budget, ed.key, item);
  if (!next) return budErr("budEditPriceErr", t("budErrPrice"), "budEditPrice");
  budEditDlg.close();
  commitBudget(trip, next);
  bud.focus = ed.isNew ? "id:budAddOtherBtn" : "key:" + ed.key;
  render();
  const name = l.kind === "other" ? item.label : lineName(l);
  bsay(ed.isNew ? t("budCostAdded", { name }) : t("budPriceSaved", { name, total: totalText() }));
});
$("budEditUseEstimate").addEventListener("click", () => {
  const ed = bud.edit;
  if (!ed || !trip?.budget || trip.readOnly) return;
  budEditDlg.close();
  commitBudget(trip, Budget.removeItem(trip.budget, ed.key));
  bud.focus = "key:" + ed.key;
  render();
  bsay(t("budEstimateBack", { name: lineName(ed.line) }));
});
$("budEditRemove").addEventListener("click", () => {
  const ed = bud.edit;
  if (!ed || !trip?.budget || trip.readOnly) return;
  const was = trip.budget, item = was.items?.[ed.key], name = ed.line.label || t("budOtherNew"), id = trip.id;
  budEditDlg.close();
  commitBudget(trip, Budget.removeItem(was, ed.key));
  bud.focus = "id:budAddOtherBtn";
  render();
  bsay(t("budCostRemoved", { name }));
  showToast(t("budCostRemoved", { name }), { trip: id, act: () => {
    if (!trip || trip.id !== id || !trip.budget || trip.readOnly || !item) return;
    const back = Budget.setItem(trip.budget, ed.key, item);
    if (!back) return;
    commitBudget(trip, back);
    render();
    bsay(t("budCostRestored", { name }));
  } });
});

// ---- The exchange rate (sheet) ----
const budRateDlg = $("budRateDialog");
function openBudRate() {
  if (!trip?.budget || trip.readOnly || !bud.B) return;
  const p = rateParts(bud.B);
  if (!p) return;
  bud.rateEdit = { from: p.from, to: p.to, needUsd: false };
  $("budRateLbl").textContent = t("budRateLabel", { from: p.from });
  $("budRateUnit").textContent = p.to;
  $("budRateInput").value = p.pair ? fmtRateInput(p.pair) : "";
  $("budRateUsdRow").hidden = true; $("budRateUsd").value = "";
  $("budRateErr").hidden = true;
  $("budRateLatestRow").hidden = !p.mine;
  bud.focus = "id:budRateChangeBtn";
  budRateDlg.showModal();
  $("budRateInput").focus();
}
$("budRateCancel").addEventListener("click", () => budRateDlg.close());
budRateDlg.addEventListener("close", () => { bud.rateEdit = null; if (bud.focus) { focusBud(bud.focus); bud.focus = null; } });
function budRateErr(text, id) { $("budRateErr").textContent = text; $("budRateErr").hidden = false; $(id).focus(); }
$("budRateForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const re = bud.rateEdit;
  if (!re || !trip?.budget || trip.readOnly) return budRateDlg.close();
  $("budRateErr").hidden = true;
  const v = parseDecimal($("budRateInput").value, 6);
  if (v === null || v <= 0) return budRateErr(t("budErrRate"), "budRateInput");
  let b = trip.budget, r = Budget.setPairRate(b, re.from, re.to, v);
  if (!r.ok && r.reason === "needUsdRate") {                       // neither side is dollars and her home currency has no rate yet
    if ($("budRateUsdRow").hidden) {
      $("budRateNeedUsd").textContent = t("budRateNeedUsd", { code: re.to });
      $("budRateUsdLbl").textContent = t("budRateLabel", { from: "USD" });
      $("budRateUsdUnit").textContent = re.to;
      $("budRateUsdRow").hidden = false;
      return $("budRateUsd").focus();
    }
    const u = parseDecimal($("budRateUsd").value, 6), first = u !== null && u > 0 ? Budget.setPairRate(b, "USD", re.to, u) : null;
    if (!first?.ok) return budRateErr(t("budErrRate"), "budRateUsd");
    b = first.budget;
    r = Budget.setPairRate(b, re.from, re.to, v);
  }
  if (!r.ok) return budRateErr(t("budErrRate"), "budRateInput");
  budRateDlg.close();
  commitBudget(trip, r.budget);
  bud.focus = "id:budRateChangeBtn";
  render();
  bsay(t("budRateSaved", { from: re.from, rate: fmtRate(v), to: re.to }));
});
$("budRateLatestBtn").addEventListener("click", () => {
  const re = bud.rateEdit;
  if (!re || !trip?.budget || trip.readOnly) return;
  budRateDlg.close();
  commitBudget(trip, Budget.useEcbRate(Budget.useEcbRate(trip.budget, re.from), re.to));    // her flag off: the fetched rate counts again
  bud.fetched.delete(trip.id);
  bud.focus = "id:budRateChangeBtn";
  render();
  bsay(t("budRateLatestBack"));
});

// ---------- Share trip: a link to a copy (share.js; decisions.md 2026-11-29, built 2026-12-14) ----------
// Sending: the phone's share sheet where there is one, else the clipboard, else the link in a field to copy by hand.
// Opening: #share=... asks first; Add saves a NEW trip (Store.importTrip) and opens it, Not now saves nothing. The hash stays
// while the question is on screen (a reload or a language switch asks again), and is removed after Add or Not now, or at once
// for a broken link, so a later reload doesn't ask again. The hash never reaches a server.
const shareIn = $("shareIn"), shareOut = $("shareOut");
let incoming = null, shareOpener = null;      // incoming: the checked trip waiting for Add or Not now

async function shareTrip(id, opener) {
  const tr = Store.loadTrip(id);
  if (!tr || !tr.stops.length) return;
  if (tr.stops.length > Share.MAX_STOPS) return shareSay(t("shareTooBig", { max: Share.MAX_STOPS }));
  let url;
  try { url = await Share.link(tr); } catch { return shareSay(t("shareFailed")); }
  const name = tripLabel(tr);
  if (typeof navigator.share === "function") {
    try { await navigator.share({ title: name, text: t("shareText", { name }), url }); return; }
    catch (e) { if (e?.name === "AbortError") return; }     // closed the share sheet: nothing to say. Other errors: copy instead
  }
  try {
    await navigator.clipboard.writeText(url);
    shareSay(t("shareCopied"));
  } catch {
    shareOpener = opener || null;
    $("shareOutLink").value = url;
    shareOut.showModal();
    $("shareOutLink").focus();
    $("shareOutLink").select();
  }
}
function shareSay(text) { showToast(text, { act: null }); $("pageStatus").textContent = text; }
$("shareTripBtn").addEventListener("click", (e) => trip && shareTrip(trip.id, e.currentTarget));
$("shareOutDone").addEventListener("click", () => shareOut.close());
shareOut.addEventListener("close", () => { const o = shareOpener; shareOpener = null; if (o?.isConnected) o.focus(); });

function clearShareHash() {
  if (location.hash) history.replaceState(history.state, "", location.pathname + location.search);
}
async function readShareLink() {
  if (!location.hash.startsWith("#share=")) return;
  const r = await Share.read(location.hash.slice(7));
  if (!r.ok) {
    clearShareHash();
    flags.shareError = t(r.reason === "newer" ? "shareNewer" : r.reason === "browser" ? "shareBrowser" : "shareDamaged");
    return refreshNotice();
  }
  incoming = r.trip;
  const n = r.trip.stops.length, m = organize(r.trip.stops, r.trip).length;
  $("shareInTitle").textContent = t("shareInTitle", { name: tripLabel(r.trip) });
  $("shareInBody").textContent = t("shareInBody", { n, m });
  if (shareIn.open) shareIn.close("replace");
  shareIn.showModal();
}
$("shareInAdd").addEventListener("click", () => {
  const tr = incoming;
  incoming = null;
  shareIn.close();
  clearShareHash();                           // before go(): it keeps the hash of the address it starts from
  if (!tr) return;
  const r = Store.importTrip(tr);
  if (!r.ok) { flags.saveFailed = true; return refreshNotice(); }
  go(r.id);
  announce(t("shareAdded", { name: tripLabel(tr) }));
});
$("shareInLater").addEventListener("click", () => { incoming = null; shareIn.close(); clearShareHash(); });
shareIn.addEventListener("close", () => {    // Not now, Escape, or Add (already done)
  if (shareIn.returnValue !== "replace") { incoming = null; clearShareHash(); }
  shareIn.returnValue = "";
});
window.addEventListener("hashchange", readShareLink);    // a share link pasted into this tab's address bar

// ---- start ----
const mig = Store.migrate({ nameFor });
flags.unreadable = !mig.ok && mig.reason === "unreadable";
route();
readShareLink();

// ---- Install app (footer): shown only when the browser can install it and it isn't installed (decisions.md 2026-12-11) ----
// Edge and Chrome fire beforeinstallprompt only while the app is NOT installed, so the button never shows once it is.
// iPhone Safari has no install prompt: the button shows how to add it, and it's hidden when opened from the home screen.
{
  const btn = $("installBtn"), msg = $("installMsg");
  const installed = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  let prompt = null;
  if (btn && !installed()) {
    if (ios) btn.hidden = false;
    window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); prompt = e; btn.hidden = false; });
    btn.addEventListener("click", async () => {
      if (!prompt) { msg.textContent = t("installIos"); return; }
      prompt.prompt();
      await prompt.userChoice.catch(() => {});
      const had = document.activeElement === btn;
      prompt = null; btn.hidden = true;          // a prompt works once; the browser fires beforeinstallprompt again if it may ask again
      if (had) $("showTipsBtn").focus();          // keyboard users keep their place in the footer
    });
    window.addEventListener("appinstalled", () => { prompt = null; btn.hidden = true; msg.textContent = t("installDone"); });
  }
}

// ---- offline: service worker (sw.js keeps the app shell; only on https or localhost) ----
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {}));
}
