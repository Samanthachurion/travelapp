// Trip Itinerary: free place photos from Wikipedia and Wikimedia Commons (design: docs/design/layout/photos.md).
// A plain script that defines one global, Photos (also works in Node for tests; fetch and localStorage are read
// when used, so a test can stub them).
//
//   Photos.cached(stop)                 -> photo | null | undefined   sync. undefined = not looked up yet, null = looked up, none found
//   Photos.lookup(stop, { signal, lang }) -> Promise<photo | null | undefined>   network, caches the result
//   Photos.cachedInfo(stop)             -> { desc, qid } | null   sync. The chosen article's short description (plain text, 140 characters at
//                                          most) and Wikidata id, read from the same request as the photo (pageprops); null when unknown
//   Photos.cachedFile(file)             -> photo | null | undefined   sync, by Commons file name (key "f:<file>")
//   Photos.fromFiles(files, { signal }) -> Promise<Map<file, photo|null>>   up to 50 files per request; failures are left out, never cached
//   Photos.creditText(photo)            -> "Photo: Jane Doe, CC BY-SA 4.0" (plain text, show with textContent)
//   Photos.reset(clearStorage?)         -> forget memory (tests; "start over")
//   Photos.flush()                      -> write the cache to localStorage now
//
// photo = { url, width, height,        a small picture (about 250 px wide) for list rows
//           big, bigWidth, bigHeight,  a larger one (500 px wide) for a detail view; same as url when the original is smaller
//           credit,                    the author, plain text
//           license,                   e.g. "CC BY-SA 4.0", "CC0", "Public domain"
//           page }                     the Commons file page (link the credit to it; the licence requires attribution)
//   undefined from lookup = not looked up (offline, a failure, backing off, or the caller's signal aborted). Nothing is cached then.
//
// Rules this file keeps:
// - Free photos only: CC BY, CC BY-SA, CC0 and public domain, read from Commons' own licence data. No Google Place Photos.
// - Wikimedia gets only the place name, the city and the coordinates (4 decimals). No trip names, no ids, no cookies.
// - At most 2 requests in flight, lookups from the same moment are queued after an 80 ms pause, 429 pauses everything for 60 s.
// - Results are cached in localStorage under one key, capped, with a time to re-check. Storage or network failing never throws.
// - Everything read back from storage or the network is validated before it can reach an <img src> or an href.

const Photos = (() => {
  const KEY = "itinerary-photos-v1";
  const CAP = 2000;                              // entries kept; the oldest go first
  const TTL_FOUND = 30 * 24 * 60 * 60 * 1000;    // re-check a photo after 30 days
  const TTL_NONE = 7 * 24 * 60 * 60 * 1000;      // re-check "none found" after 7 days
  const KEEP_MS = 90 * 24 * 60 * 60 * 1000;      // a stale photo may still show for up to 90 days while it is re-checked
  const SMALL = 250, BIG = 500, COVER = 960;                  // Wikimedia's standard thumbnail widths (others are rate limited)
  const IN_FLIGHT = 2, DEBOUNCE_MS = 80, TIMEOUT_MS = 8000, BACKOFF_MS = 60 * 1000;
  const LANGS = ["en", "es", "it"];              // the Wikipedias the CSP allows (_headers connect-src)
  const COUNTRY_LANG = { IT: "it", ES: "es", GB: "en", US: "en", IE: "en", AU: "en", CA: "en", NZ: "en", MX: "es", AR: "es" };
  const COMMONS = "https://commons.wikimedia.org/w/api.php";
  const UPLOAD = "https://upload.wikimedia.org/wikipedia/commons/";   // originals
  const THUMB = "https://thumb.wikimedia.org/wikipedia/commons/";     // thumbnails (what imageinfo returns for iiurlwidth)
  const PAGE = "https://commons.wikimedia.org/wiki/File:";

  const mem = new Map();        // key -> { t, c }  c = compact photo or null
  const built = new WeakMap();  // compact -> photo object (so the same object is handed out each time)
  const pending = new Map();    // key -> queue item being looked up
  const retryAt = new Map();    // key -> time before which we don't try again (this page session)
  const queue = [];
  let loaded = false, active = 0, timer = null, saveTimer = null, pausedUntil = 0, dirty = false;

  const now = () => Date.now();
  const finite = (n) => typeof n === "number" && Number.isFinite(n);
  const online = () => typeof navigator === "undefined" || navigator.onLine !== false;
  const cleanId = (id) => (typeof id === "string" && /^[A-Za-z0-9_-]{10,300}$/.test(id) ? id : "");
  const store = () => { try { return globalThis.localStorage || null; } catch { return null; } };

  // ---------- text ----------
  const MARKS = /[̀-ͯ]/g;
  const norm = (s) => String(s ?? "").normalize("NFD").replace(MARKS, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const STOP = new Set(("the a an of and di del della dei delle degli da il lo la le l i gli un una de del el los las y e en et der die das von du des al ai").split(" "));
  const tokens = (s) => norm(s).split(" ").filter((w) => w && !STOP.has(w));
  const same = (a, b) => a === b || (Math.min(a.length, b.length) >= 5 && (a.startsWith(b) || b.startsWith(a)));

  // 0..1: how much of the stop's name is in the article title (and the title isn't mostly something else).
  function score(title, name) {
    const T = tokens(String(title).replace(/\s*\([^)]*\)\s*/g, " ")), N = tokens(name);
    if (!T.length || !N.length) return 0;
    if (norm(title) === norm(name)) return 1;
    const hit = N.filter((n) => T.some((t) => same(t, n))).length;
    return hit / T.length >= 0.34 ? hit / N.length : 0;
  }

  const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
  function decode(s) {
    return s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,6});/gi, (m, e) => {
      if (e[0] !== "#") return ENT[e.toLowerCase()] ?? m;
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 31 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : " ";
    });
  }
  // HTML from Commons (Artist, licence) -> plain text. Tags go first (repeatedly, so "<<b>script>" can't survive),
  // entities are decoded once, then any angle bracket left is dropped. The result is for textContent, not innerHTML.
  function plain(html, max) {
    // Cut first: the tag regexes are quadratic on a long run of "<" (200k of them took 18 s), and a credit is short.
    let s = String(html ?? "").slice(0, 5000).replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, " ").replace(/<(?:br|\/p|\/div|\/li)\b[^>]*>/gi, " ");
    for (let prev; prev !== s;) { prev = s; s = s.replace(/<[^>]*>/g, ""); }
    s = decode(s.replace(/<[^>]*$/, "")).replace(/[<>]/g, "").replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, " ");
    s = s.replace(/\s+/g, " ").trim();
    return s.length > max ? s.slice(0, max - 1).trimEnd() + "…" : s;
  }

  // ---------- licence and file rules ----------
  function freeLicence(short, lic) {
    const s = String(short ?? "").trim(), l = String(lic ?? "").trim().toLowerCase();
    if (/^cc0\b/i.test(s) || l === "cc0" || l === "cc-zero") return true;
    if (/^cc[ -]by(?:[ -]sa)?[ -]\d/i.test(s) || /^cc-by(?:-sa)?-\d/.test(l)) return true;
    return /^public domain\b/i.test(s) || /^pd\b/i.test(s) || l === "pd" || /^pd-/.test(l);
  }
  // Names that tell us the picture is not a photo of the place.
  const NOT_PHOTO = /\b(logo|flag|map|mappa|mapa|carte|locator|location|diagram|plan|plano|pianta|coat of arms|arms|seal|emblem|stemma|escudo|bandera|bandiera|blason|symbol|icon|signature|banner)\b/i;
  const MIME_OK = new Set(["image/jpeg", "image/png", "image/webp"]);
  const BAD_RESTRICTION = /trademarked|insignia|currency/i;
  // No "." or ".." path segments (also %2e): "a/ab/../../x" would resolve outside /wikipedia/commons/.
  const FILE_URL = /^(?!(?:.*\/)?(?:\.|%2[eE]){1,2}(?:\/|$))(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/[^\s"'<>\\?#]{1,400}$/;

  // One Commons imageinfo page -> compact photo, or null when it must not be used.
  function fromInfo(page) {
    const ii = page?.imageinfo?.[0];
    if (!ii || page.missing) return null;
    const em = ii.extmetadata || {};
    const val = (k) => em[k]?.value;
    if (!MIME_OK.has(ii.mime) || String(val("NonFree") ?? "").toLowerCase() === "true") return null;
    if (BAD_RESTRICTION.test(String(val("Restrictions") ?? ""))) return null;
    if (!freeLicence(val("LicenseShortName"), val("License"))) return null;
    const name = String(page.title || "").replace(/^File:/, "");
    if (!name || NOT_PHOTO.test(name.replace(/[_.]/g, " "))) return null;
    const ow = ii.width, oh = ii.height, tw = ii.thumbwidth || ow, th = ii.thumbheight || oh;
    if (!finite(ow) || !finite(oh) || !finite(tw) || !finite(th) || ow < 200 || oh < 120 || ow / oh > 5 || oh / ow > 3) return null;
    // Live answers carry utm_* tracking parameters: cut the query off, and keep only a strict path on one of the two hosts.
    const clean = (u) => String(u || "").split(/[?#]/)[0];
    const url = clean(ii.thumburl || ii.url);
    const x = url.startsWith(THUMB) ? 1 : 0, path = url.slice((x ? THUMB : UPLOAD).length);
    if (!(x || url.startsWith(UPLOAD)) || !FILE_URL.test(path) || (x && !/^thumb\//.test(path))) return null;
    const r2 = clean(ii.responsiveUrls?.["2"]);   // the 500 px version
    const big = x && r2 === THUMB + path.replace(/\/\d+px-([^/]+)$/, `/${BIG}px-$1`) && r2 !== url ? 1 : 0;
    const license = plain(val("LicenseShortName") || val("License"), 40);
    if (!license) return null;
    return {
      u: path, x, w: Math.round(tw), h: Math.round(th), b: big, o: Math.round(ow),
      c: plain(val("Artist"), 100) || "Unknown author", l: license, g: name.replace(/ /g, "_").slice(0, 240),
    };
  }

  // Compact (stored) form -> the object the app uses. Returns null for anything that doesn't pass the checks.
  function build(c) {
    if (!c || typeof c !== "object") return null;
    if (built.has(c)) return built.get(c);
    const okStr = (s, n) => typeof s === "string" && s.length > 0 && s.length <= n && !/[<>\u0000-\u001f]/.test(s);
    if (!okStr(c.u, 400) || !FILE_URL.test(c.u) || !okStr(c.c, 120) || !okStr(c.l, 60) || !okStr(c.g, 240)) return null;
    if (!finite(c.w) || !finite(c.h) || c.w < 1 || c.h < 1 || c.w > 4000 || c.h > 4000) return null;
    if (c.x && !/^thumb\//.test(c.u)) return null;
    if (c.o !== undefined && !(finite(c.o) && c.o >= 1 && c.o <= 100000)) return null;   // original width (older entries have none)
    const url = (c.x ? THUMB : UPLOAD) + c.u;
    const big = c.x && c.b && /\/\d+px-[^/]+$/.test(url) ? url.replace(/\/\d+px-([^/]+)$/, `/${BIG}px-$1`) : url;
    const enc = encodeURIComponent(c.g).replace(/[!'()*]/g, (ch) => "%" + ch.charCodeAt(0).toString(16).toUpperCase());
    const p = Object.freeze({
      url, width: c.w, height: c.h,
      big, bigWidth: big === url ? c.w : BIG, bigHeight: big === url ? c.h : Math.round(BIG * c.h / c.w),
      credit: c.c, license: c.l, page: PAGE + enc,
      // a sharper picture for trip covers: the 960 px thumbnail (a standard width), unless the original is known to be smaller
      cover: c.x && /\/\d+px-[^/]+$/.test(url) && !(c.o < COVER) ? url.replace(/\/\d+px-([^/]+)$/, `/${COVER}px-$1`) : big,
    });
    built.set(c, p);
    return p;
  }

  // ---------- keys, memory and storage ----------
  function keyOf(stop) {
    const name = typeof stop?.name === "string" ? stop.name.trim() : "";
    if (!name) return "";
    const id = cleanId(stop.placeId);
    if (id) return "p:" + id;
    const ll = finite(stop.lat) && finite(stop.lng) ? `${stop.lat.toFixed(3)},${stop.lng.toFixed(3)}` : "";
    return "n:" + norm(name).slice(0, 80) + "|" + ll;
  }

  function load() {
    if (loaded) return;
    loaded = true;
    try {
      const raw = store()?.getItem(KEY);
      const data = raw ? JSON.parse(raw) : null;
      if (!data || data.v !== 1 || !data.items || typeof data.items !== "object") return;
      const t0 = now();
      for (const [k, e] of Object.entries(data.items)) {
        if (typeof k !== "string" || k.length > 400 || !e || !finite(e.t) || e.t > t0 + 86400000 || t0 - e.t > KEEP_MS) continue;
        if (e.c !== null && !build(e.c)) continue;
        // d and q are optional (older entries have none); anything that fails the checks is dropped, the photo stays
        mem.set(k, okDesc(e.d) && okQid(e.q || "Q1") ? { t: e.t, c: e.c, d: e.d, q: e.q || "" } : { t: e.t, c: e.c });
      }
    } catch { /* unreadable storage or bad JSON: start empty */ }
  }

  function trim() {
    if (mem.size <= CAP) return;
    const old = [...mem.entries()].sort((a, b) => a[1].t - b[1].t).slice(0, mem.size - CAP);
    for (const [k] of old) mem.delete(k);
  }

  function flush() {
    clearTimeout(saveTimer); saveTimer = null;
    if (!dirty) return;
    trim();
    const ls = store();
    if (!ls) return;
    // Try everything, then the newest 50%, then the newest 20%. A full or blocked storage never costs us the memory copy.
    const newest = [...mem.entries()].sort((x, y) => y[1].t - x[1].t);
    for (const share of [1, 0.5, 0.2]) {
      try {
        const items = {};
        for (const [k, e] of newest.slice(0, Math.ceil(newest.length * share))) items[k] = e;
        ls.setItem(KEY, JSON.stringify({ v: 1, items }));
        dirty = false;
        return;
      } catch { /* full or blocked: try a smaller copy */ }
    }
  }
  function later() {
    dirty = true;
    if (!saveTimer) saveTimer = setTimeout(flush, 400);
    if (saveTimer?.unref) saveTimer.unref();
  }
  if (typeof document !== "undefined" && document.addEventListener) {
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
  }

  // info = { d, q } for a stop lookup (strings, "" when unknown); file entries have none
  function put(key, c, info) {
    mem.set(key, info ? { t: now(), c, d: info.d, q: info.q } : { t: now(), c });
    if (mem.size > CAP + 50) trim();
    later();
  }
  function valueOf(key) {
    const e = mem.get(key);
    return e ? build(e.c) : undefined; // build(null) is null: "looked up, none found"
  }
  const fresh = (e) => !!e && now() - e.t < (e.c ? TTL_FOUND : TTL_NONE);
  // An entry saved before descriptions existed has no d: it is looked up once more (the same request as always) to get one.
  const hasInfo = (e) => typeof e?.d === "string";

  // ---------- network ----------
  async function api(base, params) {
    if (now() < pausedUntil) throw new Error("paused");
    const ctl = new AbortController(), timeout = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    try {
      const qs = new URLSearchParams({ format: "json", formatversion: "2", origin: "*", ...params });
      // No custom headers: Api-User-Agent would turn each call into a CORS preflight, and the Referer already names the site.
      const res = await fetch(`${base}?${qs}`, { signal: ctl.signal, credentials: "omit", mode: "cors" });
      if (res.status === 429) { pausedUntil = now() + BACKOFF_MS; throw new Error("rate limited"); }
      if (!res.ok) throw new Error("http " + res.status);
      const data = await res.json();
      if (data?.error) {
        if (/ratelimit/i.test(String(data.error.code))) pausedUntil = now() + BACKOFF_MS;
        throw new Error("api " + data.error.code);
      }
      return data;
    } finally { clearTimeout(timeout); }
  }
  const wiki = (lang) => `https://${lang}.wikipedia.org/w/api.php`;
  // 3 decimals: about 110 m, so a private stop (a rental flat) is not given away exactly
  const r3 = (n) => (Math.round(n * 1e3) / 1e3).toString();
  const pagesOf = (d) => (Array.isArray(d?.query?.pages) ? d.query.pages : []);

  const langsFor = (stop, opts) => {
    const ui = String(opts?.lang || (typeof document !== "undefined" && document.documentElement?.lang) ||
      (typeof navigator !== "undefined" && navigator.language) || "en").slice(0, 2).toLowerCase();
    const list = [ui, COUNTRY_LANG[String(stop.country || "").toUpperCase()], "en"];
    return [...new Set(list.filter((l) => LANGS.includes(l)))];
  };

  const hasPoint = (s) => finite(s.lat) && finite(s.lng) && Math.abs(s.lat) <= 90 && Math.abs(s.lng) <= 180;
  // pageprops rides on the same request: the article's short description and Wikidata id (Budget.ticketFromDesc reads the description)
  const WITH_IMAGE = { prop: "pageimages|coordinates|pageprops", piprop: "name", pilicense: "free", colimit: "max",
    ppprop: "wikibase-shortdesc|wikibase_item" };
  const DESC_MAX = 140, QID = /^Q[1-9]\d{0,12}$/;
  const okDesc = (d) => typeof d === "string" && d.length <= DESC_MAX && !/[<>\u0000-\u001f]/.test(d);
  const okQid = (q) => typeof q === "string" && QID.test(q);
  // An article page -> { d, q } (always strings, "" when missing or not usable)
  const infoOf = (p) => {
    const pp = p?.pageprops, q = pp?.wikibase_item;
    return { d: typeof pp?.["wikibase-shortdesc"] === "string" ? plain(pp["wikibase-shortdesc"], DESC_MAX) : "", q: okQid(q) ? q : "" };
  };

  // Articles within 250 m whose title fits the name, best first; only those that have a page image.
  async function nearby(lang, stop) {
    const d = await api(wiki(lang), { action: "query", generator: "geosearch", ggscoord: `${r3(stop.lat)}|${r3(stop.lng)}`,
      ggsradius: "250", ggslimit: "10", ggsnamespace: "0", ...WITH_IMAGE });
    return rank(pagesOf(d), stop.name, 0.66);
  }
  // Title search with the name and city; stricter match, and the article's own point (if it has one) must be near.
  async function byTitle(lang, stop) {
    const q = [stop.name, stop.city].filter((x) => typeof x === "string" && x.trim()).join(" ").slice(0, 120);
    const d = await api(wiki(lang), { action: "query", generator: "search", gsrsearch: q, gsrnamespace: "0", gsrlimit: "5", ...WITH_IMAGE });
    const near = (p) => { const c = p.coordinates?.[0]; return !c || !hasPoint(stop) || km(stop, { lat: c.lat, lng: c.lon }) <= 5; };
    return rank(pagesOf(d).filter(near), stop.name, 0.8);
  }
  function rank(pages, name, min) {
    return pages.filter((p) => typeof p.pageimage === "string" && p.pageimage)
      .map((p) => ({ file: p.pageimage, s: score(p.title, name), i: p.index || 0, info: infoOf(p) }))
      .filter((x) => x.s >= min).sort((a, b) => b.s - a.s || a.i - b.i).slice(0, 4);
  }
  function km(a, b) {
    const R = 6371, rad = Math.PI / 180, dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  // One Commons query for up to 50 files: Map of file name (underscores) -> imageinfo page.
  async function infoFor(files) {
    const d = await api(COMMONS, { action: "query", prop: "imageinfo", titles: files.map((f) => "File:" + f.replace(/_/g, " ")).join("|"),
      iiprop: "url|size|mime|extmetadata", iiurlwidth: String(SMALL),
      iiextmetadatafilter: "Artist|LicenseShortName|License|NonFree|Restrictions" });
    return new Map(pagesOf(d).map((p) => [String(p.title || "").replace(/^File:/, "").replace(/ /g, "_"), p]));
  }
  // The candidates (rank() results) in one query; first free photo in rank order wins. info is the winning article's, else the
  // best-ranked article's (it matched the name even though its picture was not usable).
  async function firstFree(list) {
    if (!list.length) return { c: null, info: null };
    const byName = await infoFor(list.map((x) => x.file));
    for (const x of list) {
      const c = fromInfo(byName.get(x.file.replace(/ /g, "_")));
      if (c) return { c, info: x.info };
    }
    return { c: null, info: list[0].info };
  }

  async function find(stop, opts) {
    const langs = langsFor(stop, opts);
    let spare = null;   // the first article that fit the name, in case no language gives a usable photo
    if (hasPoint(stop)) {
      for (const lang of langs) {
        const r = await firstFree(await nearby(lang, stop));
        if (r.c) return r;
        spare ??= r.info;
      }
    }
    const r = await firstFree(await byTitle(langs[0], stop));
    return r.c ? r : { c: null, info: spare || r.info };
  }

  // ---------- queue ----------
  function pump() {
    timer = null;
    while (active < IN_FLIGHT && queue.length) {
      const it = queue.shift();
      if (it.live <= 0) { pending.delete(it.key); it.done(undefined); continue; } // every caller gave up before we started
      active++;
      run(it).finally(() => { active--; pump(); });
    }
  }
  async function run(it) {
    try {
      const { c, info } = await find(it.stop, it.opts);
      put(it.key, c, info || { d: "", q: "" });
      it.done(valueOf(it.key));
    } catch {
      retryAt.set(it.key, now() + BACKOFF_MS); // nothing cached: a failure is not "none found"
      it.done(valueOf(it.key));
    } finally { pending.delete(it.key); }
  }

  // ---------- public ----------
  function cached(stop) {
    try {
      load();
      const k = keyOf(stop);
      return k ? valueOf(k) : undefined;
    } catch { return undefined; }
  }

  // Sync: { desc, qid } from the article the photo lookup chose, or null (not looked up, no article, or an older entry).
  function cachedInfo(stop) {
    try {
      load();
      const k = keyOf(stop), e = k ? mem.get(k) : null;
      return hasInfo(e) && (e.d || e.q) ? Object.freeze({ desc: e.d, qid: e.q || "" }) : null;
    } catch { return null; }
  }

  function lookup(stop, opts = {}) {
    try {
      load();
      const key = keyOf(stop);
      if (!key) return Promise.resolve(null);
      if (opts.signal?.aborted) return Promise.resolve(undefined);
      if (fresh(mem.get(key)) && hasInfo(mem.get(key))) return Promise.resolve(valueOf(key));
      if (!online() || now() < pausedUntil || now() < (retryAt.get(key) || 0)) return Promise.resolve(valueOf(key));
      let it = pending.get(key);
      if (!it) {
        it = { key, stop: { name: String(stop.name).slice(0, 200), city: typeof stop.city === "string" ? stop.city.slice(0, 100) : "",
          country: typeof stop.country === "string" ? stop.country : "", lat: stop.lat, lng: stop.lng }, opts: { lang: opts.lang }, live: 0, waiters: [] };
        it.done = (v) => it.waiters.splice(0).forEach((w) => w(v));
        pending.set(key, it);
        queue.push(it);
        if (!timer) timer = setTimeout(pump, DEBOUNCE_MS);
      }
      return new Promise((resolve) => {
        it.live++;
        let over = false;
        const finish = (v) => { if (!over) { over = true; resolve(v); } };
        it.waiters.push(finish);
        opts.signal?.addEventListener?.("abort", () => { if (!over) { it.live--; finish(undefined); } }, { once: true });
      });
    } catch { return Promise.resolve(undefined); }
  }

  // ---------- by file name (the Ideas feature already knows the Commons file from the article) ----------
  const fileOk = (f) => typeof f === "string" && /^[^\u0000-\u001f<>|\[\]{}#?%\\/]{3,200}$/.test(f) && /\.[A-Za-z0-9]{2,5}$/.test(f);
  const fileKey = (f) => "f:" + f.replace(/ /g, "_");

  // Sync: photo | null (looked up, none usable) | undefined (not looked up yet).
  function cachedFile(file) {
    try { load(); return fileOk(file) ? valueOf(fileKey(file)) : undefined; } catch { return undefined; }
  }

  // Looks up Commons files in batches of 50 (one request each). Returns a Map of file -> photo | null. A file whose
  // lookup failed, was skipped (offline, paused, aborted) or is not a valid name is left out and nothing is cached for it.
  async function fromFiles(files, opts = {}) {
    const out = new Map();
    try {
      load();
      const want = [...new Set((Array.isArray(files) ? files : []).filter(fileOk))];
      const need = [];
      for (const f of want) {
        const e = mem.get(fileKey(f));
        if (fresh(e)) out.set(f, valueOf(fileKey(f)));
        else { need.push(f); if (e) out.set(f, valueOf(fileKey(f))); } // a stale answer still shows if the refresh fails
      }
      for (let i = 0; i < need.length && online() && now() >= pausedUntil && !opts.signal?.aborted; i += 50) {
        const batch = need.slice(i, i + 50);
        const byName = await infoFor(batch);
        for (const f of batch) { put(fileKey(f), fromInfo(byName.get(f.replace(/ /g, "_")))); out.set(f, valueOf(fileKey(f))); }
      }
    } catch { /* this batch failed: nothing cached for it, the caller shows no picture */ }
    return out;
  }

  const creditText = (p) => (p && p.credit && p.license ? `Photo: ${p.credit}, ${p.license}` : "");

  function reset(clearStorage) {
    mem.clear(); pending.clear(); retryAt.clear(); queue.length = 0;
    clearTimeout(timer); clearTimeout(saveTimer);
    timer = saveTimer = null; loaded = false; dirty = false; pausedUntil = 0; active = 0;
    if (clearStorage) try { store()?.removeItem(KEY); } catch { /* ignore */ }
  }

  return { cached, cachedInfo, lookup, cachedFile, fromFiles, creditText, reset, flush, _score: score, _plain: plain, _norm: norm, _tokens: tokens, _freeLicence: freeLicence, KEY, CAP };
})();

if (typeof module !== "undefined" && module.exports) module.exports = Photos;
