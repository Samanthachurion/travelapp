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

// The key in config.js wins; otherwise the one typed into the app.
// The site's own key (config.js) is never shown: visitors can't change it, so the key card stays hidden.
const SITE_KEY = (window.GOOGLE_MAPS_API_KEY || "").trim();
function getKey() {
  return SITE_KEY || Store.loadGoogleKey();
}

// ---------- Finding an address ----------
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
        resolve({
          formatted: r.formatted_address,
          city: part("locality") || part("postal_town") || part("administrative_area_level_3") || part("administrative_area_level_2") || "Other",
          lat: r.geometry.location.lat(),
          lng: r.geometry.location.lng(),
        });
      }
    );
  });
}

// Free OpenStreetMap lookup, used when there's no Google key (or Geocoding API is off)
async function geocodeOSM(address) {
  const url = "https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=1&q=" + encodeURIComponent(address);
  const res = await fetch(url, { headers: { "Accept-Language": navigator.language || "en" } });
  const [r] = await res.json();
  if (!r) throw new Error("not found");
  const a = r.address || {};
  return {
    formatted: r.display_name,
    city: a.city || a.town || a.village || a.municipality || a.county || "Other",
    lat: +r.lat,
    lng: +r.lon,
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

// Group stops by city, order the cities, then order the stops inside each city
function organize(list = stops) {
  const byCity = Object.create(null);
  [...list].sort((a, b) => a.added - b.added).forEach((s) => (byCity[s.city] ||= []).push(s));

  const groups = Object.entries(byCity).map(([city, list]) => ({
    city,
    stops: list,
    lat: list.reduce((t, s) => t + s.lat, 0) / list.length,
    lng: list.reduce((t, s) => t + s.lng, 0) / list.length,
  }));

  return nearestOrder(groups).map((g, i) => ({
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

function render() {
  if (!trip) return;
  const groups = organize();
  const box = $("groups");

  $("summary").textContent = stops.length ? t("tripSummary", { stops: stops.length, cities: groups.length }) : "";

  if (!stops.length) {
    box.innerHTML = `<p class="empty">${esc(t("emptyTrip"))}</p><p class="sub">${esc(t("emptyTripHint"))}</p>`;
  } else {
    let n = 0;
    box.innerHTML = groups.map((g) => `
      <div class="group">
        <div class="groupHead">
          <div class="cityName"><span class="dot" style="background:${g.color}"></span>${esc(g.city)}</div>
          <a class="go" href="${directionsLink(g.stops)}" target="_blank" rel="noopener">${esc(t("openInGoogleMaps"))}</a>
        </div>
        <ol class="stops">
          ${g.stops.map((s, i) => {
            n++;
            const hop = i > 0 ? `<li class="hop">↓ ${fmtKm(km(g.stops[i - 1], s))}</li>` : "";
            return `${hop}
            <li class="stop" data-id="${esc(s.id)}">
              <span class="num" style="background:${g.color}">${n}</span>
              <div class="stopBody">
                <div class="stopName">${esc(s.name)}</div>
                <div class="stopAddr">${esc(s.formatted)}</div>
                ${s.note ? `<div class="stopNote">${esc(s.note)}</div>` : ""}
              </div>
              ${trip.readOnly ? "" : `<button class="del" data-del="${esc(s.id)}" title="${esc(t("removeStop"))}" aria-label="${esc(t("removeStopNamed", { name: s.name }))}">×</button>`}
            </li>`;
          }).join("")}
        </ol>
      </div>`).join("");
  }

  drawMap(groups);
}

// ---------- Drawing the map ----------
function drawMap(groups) {
  if (!map) return;
  overlays.forEach((o) => o.setMap(null));   // switching trips starts from a clean map
  overlays = [];
  markerById = {};
  info?.close?.();
  if (!stops.length) { map.setCenter(WORLD_VIEW.center); map.setZoom(WORLD_VIEW.zoom); return; }

  const bounds = new google.maps.LatLngBounds();
  let n = 0;
  groups.forEach((g) => {
    const path = [];
    g.stops.forEach((s) => {
      n++;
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
      overlays.push(new google.maps.Polyline({ map, path, strokeColor: g.color, strokeOpacity: 0.8, strokeWeight: 3 }));
    }
  });

  if (stops.length === 1) { map.setCenter(bounds.getCenter()); map.setZoom(15); }
  else map.fitBounds(bounds, 50);
}

function openInfo(s, marker) {
  info.setContent(`<div style="color:#1f2328;max-width:220px"><strong>${esc(s.name)}</strong><br><small>${esc(s.formatted)}</small>${s.note ? `<br><em>${esc(s.note)}</em>` : ""}</div>`);
  info.open({ map, anchor: marker });
}

// Called by the Google Maps script once it loads
window.initMap = function () {
  map = new google.maps.Map($("map"), {
    center: WORLD_VIEW.center, zoom: WORLD_VIEW.zoom,
    mapTypeControl: false, streetViewControl: false, fullscreenControl: true,
  });
  info = new google.maps.InfoWindow();
  $("mapNote").hidden = true;
  render();   // does nothing until a trip is open
};

// Google calls this if the key is wrong or not allowed on this website
window.gm_authFailure = function () {
  $("mapNote").hidden = false;
  // A visitor can't fix the site's key, so they get a plain message and no key card
  if (SITE_KEY) { $("mapNote").textContent = t("mapUnavailable"); return; }
  $("mapNote").textContent = t("mapKeyRejected");
  $("keyBox").open = true;
};

// The Google Maps script loads once, the first time a trip is opened (never on the trips list).
let mapsStarted = false;
function loadGoogleMaps() {
  if (mapsStarted) return;
  mapsStarted = true;
  $("keyBox").hidden = !!SITE_KEY;
  if (SITE_KEY) $("mapNote").textContent = "";   // its default text points to the hidden key card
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
      await place.fetchFields({ fields: ["formattedAddress", "location", "addressComponents"] });
      sessionToken = null;
      const part = (t) => place.addressComponents?.find((c) => c.types.includes(t))?.longText;
      return { formatted: place.formattedAddress, city: cityFrom(part), lat: place.location.lat(), lng: place.location.lng() };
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
      resolve: async () => ({ formatted, city, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] }),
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
    if (!addStopTo(target, stop)) return;          // the trip was deleted while we were looking
    if (trip?.id !== target) return;                // you moved to another trip; the stop was saved in the first one
    render();
    $("add").reset();
    picked = null;
    $("name").focus();
    message(t("stopAdded", { name, city: place.city }), "ok");
    const m = markerById[stop.id];
    if (m) openInfo(stop, m);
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
  cur.stops.push(stop);
  save(cur, cur.stops);
  return true;
}

$("groups").addEventListener("click", (e) => {
  const del = e.target.closest("[data-del]");
  if (del && trip && !trip.readOnly) {
    setStops(stops.filter((s) => s.id !== del.dataset.del));
    save();
    render();
    return;
  }
  const li = e.target.closest(".stop");
  if (li && map) {
    const s = stops.find((x) => x.id === li.dataset.id);
    const m = markerById[li.dataset.id];
    if (s && m) { map.panTo(m.getPosition()); map.setZoom(Math.max(map.getZoom(), 15)); openInfo(s, m); }
  }
});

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
    fields: ["displayName", "formattedAddress", "location", "addressComponents"],
  });
  const p = places && places[0];
  if (!p || !p.location) return null;
  const part = (t) => p.addressComponents.find((c) => c.types.includes(t))?.longText;
  return { formatted: p.formattedAddress, city: cityFrom(part), lat: p.location.lat(), lng: p.location.lng() };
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
  const missing = [];
  let added = 0;

  $("importBtn").disabled = true;
  for (const [i, p] of todo.entries()) {
    say(t("importProgress", { n: i + 1, total: todo.length }));
    try {
      const place = await findListPlace(p);
      const stop = { id: Store.newId(), name: p.name, note: p.note,
        address: [p.name, p.address].filter(Boolean).join(", "), added: Date.now(), ...place };
      if (!addStopTo(target, stop)) break;          // the trip was deleted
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
const flags = { saveFailed: false, unreadable: false };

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
  VIEWS.forEach((v) => { $(v).hidden = v !== view; });
}

// ---- the URL ----
function tripUrl(id) {
  const u = new URL(location.href);
  if (id === null) u.searchParams.delete("trip"); else u.searchParams.set("trip", id);
  return u.toString();
}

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
function cardHtml(tr) {
  const groups = organize(tr.stops);
  const names = groups.map((g) => g.city);
  const shown = names.slice(0, 3).join(", ");
  const label = tripLabel(tr);
  const cover = groups.slice(0, 8).map((g) => `<span style="--c:${g.color}"></span>`).join("");
  return `<li class="tripCard">
    <span class="tripCover" aria-hidden="true">${cover}</span>
    <div class="tripBody">
      <div class="tripCardHead">
        <h2><a class="tripLink" href="?trip=${esc(encodeURIComponent(tr.id))}">${esc(label)}</a></h2>
        <button type="button" class="tripEdit" data-trip="${esc(tr.id)}" aria-label="${esc(t("tripEditNamed", { name: label }))}"></button>
      </div>
      <p class="tripCounts">${esc(tr.stops.length ? t("tripCounts", { stops: tr.stops.length, cities: names.length }) : t("tripNoStops"))}</p>
      ${names.length ? `<p class="tripCities">${esc(names.length > 3 ? t("tripCitiesMore", { names: shown, n: names.length - 3 }) : shown)}</p>` : ""}
    </div>
  </li>`;
}

function renderList() {
  const trips = Store.listTrips();
  $("tripList").innerHTML = trips.map(cardHtml).join("");
  $("tripList").hidden = !trips.length;
  $("newTripBtn").hidden = !trips.length;
  $("tripsEmpty").hidden = !!trips.length;
  return trips;
}

const cardLink = (id) => [...$("tripList").querySelectorAll(".tripLink")].find((a) => new URL(a.href).searchParams.get("trip") === id);

function showList(focus) {
  trip = null; stops = [];
  show("tripsView");
  document.title = t("tripPageTitle", { name: t("tripsTitle") });
  renderList();
  const back = lastTripId && cardLink(lastTripId);
  lastTripId = null;
  if (focus) (back || $("tripsTitle")).focus();
}

// ---- the planner ----
function showNotFound(focus) {
  trip = null; stops = [];
  show("tripNotFound");
  document.title = t("tripPageTitle", { name: t("tripNotFoundTitle") });
  if (focus) $("tripNotFound").querySelector("h1").focus();
}

// Clears everything typed or shown for the previous trip.
function resetPlanner() {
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
  ["addBtn", "importBtn", "clear", "editTripBtn"].forEach((id) => { $(id).disabled = ro; });
}

function openTrip(id, focus) {
  const found = Store.loadTrip(id);
  if (!found) return showNotFound(focus);
  if (trip?.id !== found.id) resetPlanner();
  trip = found; stops = found.stops;
  lastTripId = found.id;
  show("plannerView");
  setTripHeading();
  applyReadOnly();
  loadGoogleMaps();
  if (map) window.google?.maps?.event?.trigger?.(map, "resize");   // the map was created while hidden
  render();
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
  dlg.showModal();
  $("tripNameInput").focus();
}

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
  const r = Store.updateTrip(tr, { name });
  if (!r.ok) return dialogError(t(r.reason === "newer" ? "tripNewer" : "tripSaveFailed"));
  dlg.close();
  if (trip?.id === dlgId) { trip.name = name; setTripHeading(); } else renderList();
  announce(t("tripRenamed", { name }));
});

$("tripCancel").addEventListener("click", () => dlg.close());
dlg.addEventListener("close", () => {
  // The card or button that opened the sheet may have been redrawn; put focus on its replacement
  if (dlgMode === "edit" && (!document.activeElement || document.activeElement === document.body)) {
    (current === "plannerView" ? $("editTripBtn") : $("tripList").querySelector(`.tripEdit[data-trip="${CSS.escape(dlgId)}"]`))?.focus();
  }
});

$("newTripBtn").addEventListener("click", () => openTripDialog("new"));
$("createFirstBtn").addEventListener("click", () => openTripDialog("new"));
$("editTripBtn").addEventListener("click", () => trip && openTripDialog("edit", trip.id));
$("tripList").addEventListener("click", (e) => {
  const b = e.target.closest(".tripEdit");
  if (b) openTripDialog("edit", b.dataset.trip);
});

// ---- delete (with stops: an alert; without: at once, with Undo) ----
const alertBox = $("tripAlert");
let toastTimer = null, kept = null;       // kept: the deleted empty trip, for Undo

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
  if (withUndo) showToast(tr); else hideToast();
}

function showToast(tr) {
  kept = tr;
  $("tripToastText").textContent = t("tripDeleted", { name: tripLabel(tr) });
  $("tripToast").hidden = false;
  startToastTimer();
}
function startToastTimer() { clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, 15000); }
function hideToast() { clearTimeout(toastTimer); $("tripToast").hidden = true; kept = null; }
// The 15 seconds wait while the pointer or keyboard focus is on the toast
$("tripToast").addEventListener("mouseenter", () => clearTimeout(toastTimer));
$("tripToast").addEventListener("focusin", () => clearTimeout(toastTimer));
$("tripToast").addEventListener("mouseleave", () => { if (kept && !$("tripToast").contains(document.activeElement)) startToastTimer(); });
$("tripToast").addEventListener("focusout", () => { if (kept) startToastTimer(); });

$("tripToastUndo").addEventListener("click", () => {
  const tr = kept;
  if (!tr) return;
  const r = Store.restoreTrip(tr);
  hideToast();
  if (!r.ok) { flags.saveFailed = true; return refreshNotice(); }
  if (current === "tripsView") { renderList(); (cardLink(tr.id) || $("tripsTitle")).focus(); }
  announce(t("tripRestored", { name: tripLabel(tr) }));
});

// ---- another tab changed a trip ----
Store.onTripsChanged(({ id, deleted }) => {
  if (current === "tripsView") renderList();
  else if (current === "plannerView" && trip && (id === null || id === trip.id)) {
    const fresh = Store.loadTrip(trip.id);
    if (!fresh) return showNotFound(false);         // deleted over there; this tab shows the can't-find state
    trip = fresh; stops = fresh.stops;
    setTripHeading(); applyReadOnly(); render();
  }
  refreshNotice();
});

// ---- start ----
const mig = Store.migrate({ nameFor });
flags.unreadable = !mig.ok && mig.reason === "unreadable";
route();
