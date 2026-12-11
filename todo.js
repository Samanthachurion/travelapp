// Trip Itinerary: the To do tab (a checklist per trip). Design: TodoA (owner-approved 2026-12-10); decisions.md 2026-12-10 "To do list".
// A plain script that defines one global, Todo. The pure part also works in Node for tests.
//
//   Todo.suggestions(trip, { book, sights }) -> [{ id, group, words } | { id, group, key, place }] every suggestion this trip could get
//   Todo.pending(trip, opts)                 -> those not yet kept (no item has that from) and not removed (todoHidden)
//   Todo.bookKeysFor(stops, { book, sights }) -> [{ key, stop }] book-ahead sights among the stops, each key once
//   Todo.progress(todos), Todo.daysToGo(startDate, today)
//   Todo.render(trip)                        -> draws #todoBody (browser; uses app.js's esc, t, noteSave, announce, showToast)
//
// Saved data: trip.todos and trip.todoHidden, checked by store.js (cleanTodos, cleanTodoHidden). Nothing here talks to the network.
// Book ahead comes ONLY from the dated, sourced table in ideas.js (Ideas.BOOK_AHEAD, travel.md section 4): a stop matches by its
// Wikidata id, by the exact English name, or (for the four sights also in budget.js) by Budget.TABLE.sights' name-and-distance rule.
// No entry means no suggestion, never "no booking needed". Without ideas.js, only the budget.js matches are offered.

const Todo = (() => {
  const GROUPS = ["book", "month", "week", "mine", "packing"];        // the order on screen; packing folds at the end
  const MAX = 200, TEXT_MAX = 200;                                     // as store.js (TODO_MAX, TODO_TEXT)
  // Generic starter items: id (saved as from), group, the words key in i18n.js.
  const GENERIC = Object.freeze([
    ["gen:passport", "book", "todoSug_passport"], ["gen:insurance", "month", "todoSug_insurance"], ["gen:bank", "month", "todoSug_bank"],
    ["gen:offline", "week", "todoSug_offline"],
    ["gen:pack-id", "packing", "todoSug_packId"], ["gen:pack-cards", "packing", "todoSug_packCards"],
    ["gen:pack-charger", "packing", "todoSug_packCharger"], ["gen:pack-adapter", "packing", "todoSug_packAdapter"],
    ["gen:pack-meds", "packing", "todoSug_packMeds"], ["gen:pack-shoes", "packing", "todoSug_packShoes"],
  ].map(([id, group, words]) => Object.freeze({ id, group, words })));
  // budget.js sight id -> Ideas.BOOK_AHEAD key, only where both tables name the same place.
  const SIGHT_BOOK = Object.freeze({ colosseum: "colosseum", vaticanMuseums: "vatican", uffizi: "uffizi", pisaTower: "pisa" });

  // ideas.js and budget.js load before this file; their globals are read when needed (tests pass the tables in).
  const defaults = () => ({ book: (typeof Ideas !== "undefined" && Ideas.BOOK_AHEAD) || [],
    sights: (typeof Budget !== "undefined" && Budget.TABLE?.sights) || [] });
  // As budget.js: no accents or case, apostrophes and punctuation become spaces.
  const norm = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[’'`]/g, " ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  function km(a, b) {
    const R = 6371, rad = Math.PI / 180, dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  // The book-ahead key for one stop, or null.
  function bookKeyFor(stop, book, sights) {
    const name = norm(stop?.name);
    if (!name) return null;
    for (const b of book) {
      if ((b.qid && stop.wikidata === b.qid) || (Array.isArray(b.en) && b.en.some((x) => norm(x) === name))) return b.key;
    }
    const keys = new Set(book.map((b) => b.key));
    for (const s of sights) {
      const key = SIGHT_BOOK[s.id];
      if (!key || !keys.has(key) || !Number.isFinite(stop.lat) || !Number.isFinite(stop.lng)) continue;
      if (s.names.some((n) => ` ${name} `.includes(` ${n} `)) && km(stop, s) <= s.km) return key;
    }
    return null;
  }
  function bookKeysFor(stops, { book, sights } = defaults()) {
    const out = [], seen = new Set();
    for (const s of Array.isArray(stops) ? stops : []) {
      const key = bookKeyFor(s, book || [], sights || []);
      if (key && !seen.has(key)) { seen.add(key); out.push({ key, stop: s }); }
    }
    return out;
  }

  function suggestions(trip, opts = defaults()) {
    const books = bookKeysFor(trip?.stops, opts).map(({ key, stop }) => ({ id: "book:" + key, group: "book", key, place: stop.name }));
    return [...books, ...GENERIC];
  }
  function pending(trip, opts) {
    const taken = new Set([...(trip?.todos || []).map((x) => x.from).filter(Boolean), ...(trip?.todoHidden || [])]);
    return suggestions(trip, opts).filter((s) => !taken.has(s.id));
  }
  const progress = (todos) => { const list = Array.isArray(todos) ? todos : []; return { done: list.filter((x) => x.done).length, total: list.length }; };
  // Whole days from today ("YYYY-MM-DD", the traveler's own calendar day) to the start date; null without a date.
  function daysToGo(startDate, today) {
    const ms = (d) => (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) ? Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) : NaN);
    const n = Math.round((ms(startDate) - ms(today)) / 864e5);
    return Number.isFinite(n) ? n : null;
  }

  const api = { GROUPS, GENERIC, MAX, TEXT_MAX, suggestions, pending, bookKeysFor, progress, daysToGo, norm };
  if (typeof document === "undefined") return api;     // node tests: the pure part only

  // ---------- the browser part ----------
  let current = null;           // the trip drawn last (app.js's trip object; changed in place, as app.js does)
  let packOpen = false;         // the packing list fold, this visit only
  let editId = null;            // the item in the edit sheet
  const $ = (id) => document.getElementById(id);
  const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const textOf = (s) => (s.words ? t(s.words) : t("todoBookItem", { place: s.place }));
  const noteOf = (item) => {
    const key = /^book:([a-z0-9-]+)$/.exec(item.from || "")?.[1], k = key && "ideasBookNote_" + key;
    return k && t(k) !== k ? t(k) : "";
  };
  const groupName = (g) => t("todoGroup_" + g);

  // Saves trip.todos / todoHidden (whole lists). In memory first, so the screen shows the change even if storage is full.
  function save(patch) {
    const tr = current;
    if (!tr || tr.readOnly) return;
    for (const [k, v] of Object.entries(patch)) { if (Array.isArray(v) && v.length) tr[k] = v; else delete tr[k]; }
    const r = Store.updateTrip(tr, patch);
    if (typeof noteSave === "function") noteSave(r, tr);
  }
  const todos = () => current?.todos || [];
  const item = (s) => ({ id: Store.newId(), text: textOf(s).slice(0, TEXT_MAX), group: s.group, done: false, created: Date.now(), from: s.id });

  // ---- drawing ----
  function ringSvg(p) {
    const c = 2 * Math.PI * 15, f = p.total ? (p.done / p.total) * c : 0;
    return `<svg class="todoRing" width="52" height="52" viewBox="0 0 36 36" aria-hidden="true" focusable="false"><circle cx="18" cy="18" r="15" class="todoRingBack"/>` +
      (f ? `<circle cx="18" cy="18" r="15" class="todoRingDone" stroke-dasharray="${f.toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 18 18)"/>` : "") + `</svg>`;
  }
  function headHtml(tr) {
    const p = progress(tr.todos), n = daysToGo(tr.startDate, todayIso());
    const toBook = (tr.todos || []).filter((x) => x.group === "book" && !x.done).length;
    const sub = [n > 0 ? t("todoDaysToGo", { n }) : n === 0 ? t("todoStartsToday") : "", toBook ? t("todoLeftToBook", { n: toBook }) : ""].filter(Boolean).join(" · ");
    return `<section class="todoHead">${ringSvg(p)}<div class="todoHeadText">
      <p class="todoCount">${esc(p.total ? t("todoProgress", p) : t("todoEmpty"))}</p>${sub ? `<p class="todoSub">${esc(sub)}</p>` : ""}</div></section>`;
  }
  function suggHtml(tr) {
    if (tr.readOnly) return "";
    const list = pending(tr);
    if (!list.length) return "";
    const starter = list.some((s) => s.words);
    return `<section class="todoSugg" aria-labelledby="todoSuggH"><h3 id="todoSuggH">${esc(t(starter ? "todoStarterTitle" : "todoSuggTitle"))}</h3>
      <p class="todoHelp">${esc(t("todoStarterHelp"))}</p>
      <ul class="todoList">${list.map((s) => {
        const text = textOf(s), note = s.place ? noteOf({ from: s.id }) : "";
        return `<li class="todoItem"><span class="todoLabel"><span class="todoText">${esc(text)}</span>
          <span class="todoNote">${esc([groupName(s.group), note].filter(Boolean).join(" · "))}</span></span>
          ${s.place ? `<span class="todoBadge">${esc(t("todoSuggested"))}</span>` : ""}
          <button type="button" class="todoIconBtn todoX" data-todo-hide="${esc(s.id)}" aria-label="${esc(t("todoRemoveSugg", { text }))}"><span class="ico ico-x" aria-hidden="true"></span></button></li>`;
      }).join("")}</ul>
      <div class="todoSuggActions"><button type="button" class="btnPrimary" data-todo-keep>${esc(t("todoAddAll"))}</button>
        <button type="button" class="link" data-todo-nothanks>${esc(t("todoNoThanks"))}</button></div></section>`;
  }
  function rowHtml(x, ro) {
    const id = "td-" + x.id, note = noteOf(x);
    return `<li class="todoItem${x.done ? " done" : ""}"><input type="checkbox" id="${esc(id)}" data-todo-done="${esc(x.id)}"${x.done ? " checked" : ""}${ro ? " disabled" : ""} />
      <label for="${esc(id)}" class="todoLabel"><span class="todoText">${esc(x.text)}</span>${note ? `<span class="todoNote">${esc(note)}</span>` : ""}</label>
      ${x.from?.startsWith("book:") && !x.done ? `<span class="todoBadge">${esc(t("todoSuggested"))}</span>` : ""}
      ${ro ? "" : `<button type="button" class="todoIconBtn" id="${esc("tdm-" + x.id)}" data-todo-edit="${esc(x.id)}" aria-label="${esc(t("todoEditLabel", { text: x.text }))}"><span class="ico ico-more" aria-hidden="true"></span></button>`}</li>`;
  }
  function groupsHtml(tr) {
    const ro = !!tr.readOnly;
    return GROUPS.map((g) => {
      const list = todos().filter((x) => x.group === g);
      if (!list.length) return "";
      const ul = `<ul class="todoList">${list.map((x) => rowHtml(x, ro)).join("")}</ul>`;
      if (g !== "packing") return `<h3 class="todoGroupH${g === "book" ? " todoBookH" : ""}">${esc(groupName(g))}</h3>${ul}`;
      const p = progress(list);
      return `<details class="todoFold" id="todoPack"${packOpen ? " open" : ""}><summary><span class="todoFoldName">${esc(groupName(g))}</span>
        <span class="todoFoldCount">${esc(t("todoFoldCount", p))}</span></summary>${ul}</details>`;
    }).join("");
  }
  function formHtml(tr) {
    if (tr.readOnly) return "";
    return `<form id="todoAddForm" class="todoAdd" novalidate>
      <div class="todoAddRow"><label for="todoNew" class="sr">${esc(t("todoNew"))}</label>
        <input id="todoNew" type="text" maxlength="${TEXT_MAX}" autocomplete="off" enterkeyhint="done" placeholder="${esc(t("todoPlaceholder"))}" aria-describedby="todoMsg" />
        <button type="submit" class="btnPrimary">${esc(t("todoAdd"))}</button></div>
      <div class="todoAddTo"><label for="todoGroupPick">${esc(t("todoAddTo"))}</label>
        <select id="todoGroupPick">${["mine", "book", "month", "week", "packing"].map((g) => `<option value="${g}">${esc(groupName(g))}</option>`).join("")}</select></div>
      <p id="todoMsg" class="todoMsg" role="status"></p></form>`;
  }

  // Keeps what she was typing and where focus was across a redraw.
  function render(tr) {
    current = tr;
    const box = $("todoBody");
    if (!box || !tr) return;
    const focusId = box.contains(document.activeElement) ? document.activeElement.id : "";
    const typed = $("todoNew")?.value || "", pick = $("todoGroupPick")?.value || "mine";
    box.innerHTML = headHtml(tr) + suggHtml(tr) + groupsHtml(tr) + formHtml(tr);
    if ($("todoNew")) { $("todoNew").value = typed; $("todoGroupPick").value = pick; }
    if (focusId && $(focusId)) $(focusId).focus();
  }
  const redraw = (focusId) => { render(current); if (focusId && $(focusId)) $(focusId).focus(); };
  const tell = (text) => { if (typeof announce === "function") announce(text); };

  // ---- actions ----
  function keepAll() {
    const room = MAX - todos().length, list = pending(current).slice(0, Math.max(0, room));
    if (!list.length) return;
    save({ todos: [...todos(), ...list.map(item)] });
    redraw("todoNew");
    tell(t("todoKept", { n: list.length }));
  }
  function hide(ids) { save({ todoHidden: [...(current.todoHidden || []), ...ids] }); }
  function add(e) {
    e.preventDefault();
    const input = $("todoNew"), text = input.value.replace(/\s+/g, " ").trim().slice(0, TEXT_MAX), msg = $("todoMsg");
    if (!text) { msg.textContent = t("todoNeedText"); return input.focus(); }
    if (todos().length >= MAX) { msg.textContent = t("todoFull", { n: MAX }); return input.focus(); }
    const group = GROUPS.includes($("todoGroupPick").value) ? $("todoGroupPick").value : "mine";
    if (group === "packing") packOpen = true;
    save({ todos: [...todos(), { id: Store.newId(), text, group, done: false, created: Date.now() }] });
    input.value = "";
    redraw("todoNew");
    $("todoMsg").textContent = t("todoAdded", { text, group: groupName(group) });
  }
  function toggle(id, done) {
    save({ todos: todos().map((x) => (x.id === id ? { ...x, done } : x)) });
    redraw("td-" + id);
  }
  function remove(id) {
    const list = todos(), i = list.findIndex((x) => x.id === id), gone = list[i];
    if (!gone) return;
    const patch = { todos: list.filter((x) => x.id !== id) };
    if (gone.from) patch.todoHidden = [...(current.todoHidden || []), gone.from];   // a removed suggestion never comes back
    save(patch);
    redraw("todoNew");
    const tripNow = current;
    const undo = () => {
      if (current !== tripNow || todos().some((x) => x.id === id)) return;
      const back = todos().slice(); back.splice(Math.min(i, back.length), 0, gone);
      const p = { todos: back };
      if (gone.from) p.todoHidden = (current.todoHidden || []).filter((h) => h !== gone.from);
      save(p); redraw("td-" + id);
    };
    if (typeof showToast === "function") showToast(t("todoDeleted", { text: gone.text }), { act: undo, trip: tripNow.id });
    else tell(t("todoDeleted", { text: gone.text }));
  }

  // ---- the edit sheet (index.html #todoDialog) ----
  function openEdit(id) {
    const x = todos().find((y) => y.id === id), dlg = $("todoDialog");
    if (!x || !dlg || current.readOnly) return;
    editId = id;
    $("todoEditText").value = x.text;
    $("todoEditGroup").innerHTML = GROUPS.map((g) => `<option value="${g}">${esc(groupName(g))}</option>`).join("");
    $("todoEditGroup").value = x.group;
    $("todoEditErr").hidden = true;
    dlg.showModal();
    $("todoEditText").focus();
  }
  function saveEdit(e) {
    e.preventDefault();
    const text = $("todoEditText").value.replace(/\s+/g, " ").trim().slice(0, TEXT_MAX), group = $("todoEditGroup").value;
    if (!text) { $("todoEditErr").textContent = t("todoNeedText"); $("todoEditErr").hidden = false; return $("todoEditText").focus(); }
    const x = todos().find((y) => y.id === editId);
    $("todoDialog").close();
    if (!x) return;
    if (group === "packing") packOpen = true;
    // An edited suggestion is hers now: from stays, so it isn't offered again.
    save({ todos: todos().map((y) => (y.id === x.id ? { ...y, text, group: GROUPS.includes(group) ? group : y.group } : y)) });
    redraw("tdm-" + x.id);
    tell(t("todoSaved"));
  }

  function wire() {
    const box = $("todoBody");
    if (!box) return;
    box.addEventListener("change", (e) => {
      const id = e.target.dataset?.todoDone;
      if (id) toggle(id, e.target.checked);
    });
    box.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b || !current) return;
      if (b.dataset.todoEdit) openEdit(b.dataset.todoEdit);
      else if (b.dataset.todoHide) {
        const next = b.closest("li")?.nextElementSibling?.querySelector("button")?.dataset.todoHide;
        hide([b.dataset.todoHide]);
        redraw(next ? null : "todoNew");
        const btn = next && box.querySelector(`[data-todo-hide="${CSS.escape(next)}"]`);
        (btn || box.querySelector("[data-todo-keep]") || $("todoNew"))?.focus();
      }
      else if ("todoKeep" in b.dataset) keepAll();
      else if ("todoNothanks" in b.dataset) { hide(pending(current).map((s) => s.id)); redraw("todoNew"); }
    });
    box.addEventListener("submit", (e) => { if (e.target.id === "todoAddForm") add(e); });
    box.addEventListener("toggle", (e) => { if (e.target.id === "todoPack") packOpen = e.target.open; }, true);
    $("todoEditForm")?.addEventListener("submit", saveEdit);
    $("todoEditCancel")?.addEventListener("click", () => $("todoDialog").close());
    $("todoDelete")?.addEventListener("click", () => { $("todoDialog").close(); remove(editId); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire); else wire();

  return { ...api, render };
})();

if (typeof module !== "undefined" && module.exports) module.exports = Todo;
