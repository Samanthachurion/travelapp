// Optional sign-in with Supabase Auth, for the site owner only: email and password (sign in, forgot password), and
// Continue with Google only when config.js sets window.SUPABASE_GOOGLE_SIGN_IN = true (the provider must be on in
// Supabase first). The app works signed out; trips stay saved on this device, and sync.js copies them to the account.
// Nothing here runs unless SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are set in config.js.
// There is no sign-up here on purpose (docs/decisions.md 2026-12-11): sign-ups are off in Supabase too, and the owner's
// account was made by hand. Hiding sign-up is not the lock; the Supabase setting is.
// All text shown to people is in i18n.js (keys starting with "auth").
// Security: never put text into the page with innerHTML here; use textContent.
// The "Admin" label is only a display hint. Real access rules live in the database
// (Row Level Security in supabase/migrations) and in server checks (docs/decisions.md).
// Pages without the sign-in sheet (How it works, Resources, Guide) load this too: there it only reads the
// saved session and role to show [data-admin-only] links, with no sign-in UI and no URL handling.

(() => {
  // Resolved next to auth.js itself, so pages in subfolders (guide/) load the same file.
  const SUPABASE_JS = new URL("vendor/supabase-js/supabase-2.119.2.js", document.currentScript?.src || location.href).href;
  const VIEWS = ["signIn", "forgot", "newPassword", "account"];
  let sb = null, view = "signIn", user = null, profile = null, busy = false;

  // All text comes from i18n.js (keys starting with "auth"), ready for the Spanish/English switch.
  const tr = (key, values) => t("auth" + key, values);
  const has = (key) => tr(key) !== "auth" + key;

  // A small read-only view of the sign-in state for other pages (the Agent Console in console.js).
  // Admin-only links ([data-admin-only]) are shown to super_admin as a display hint; the server enforces access.
  const listeners = new Set();
  const state = { configured: false, ready: false, failed: false, user: null, role: null };
  window.ItineraryAuth = {
    get configured() { return state.configured; },
    get ready() { return state.ready; },
    get user() { return state.user ? { id: state.user.id, email: state.user.email || "" } : null; },
    get role() { return state.role; },
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    get failed() { return !!state.failed; },
    // The one Supabase client (and session) of this page, for sync.js. Read-only. It holds no more power than any
    // script on the page already has (the session sits in localStorage); what it may read and write is decided by
    // Row Level Security in the database.
    get client() { return state.configured ? sb : null; },
    async accessToken() {
      if (!state.configured || !sb) return null;
      try { const { data } = await sb.auth.getSession(); return data?.session?.access_token || null; } catch { return null; }
    },
    openSignIn() { if (state.configured && sheet) open(user ? "account" : "signIn"); },
  };
  function changed() {
    state.user = user; state.role = profile?.role || null;
    document.querySelectorAll("[data-admin-only]").forEach((el) => { el.hidden = state.role !== "super_admin"; });
    listeners.forEach((fn) => { try { fn(window.ItineraryAuth); } catch { /* a listener's error never breaks sign-in */ } });
  }

  const url = String(window.SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const key = String(window.SUPABASE_PUBLISHABLE_KEY || "").trim();
  if (!url || !key) return; // not set up: the app stays exactly as it was

  // Refuse a secret key: it would give anyone who opens the page full access to the database.
  function isSecretKey(k) {
    if (/^sb_secret_/i.test(k)) return true;
    const parts = k.split(".");
    if (parts.length === 3) {
      try { return JSON.parse(atob(parts[1].replace(/-/g, "+").replace(/_/g, "/"))).role === "service_role"; } catch { return false; }
    }
    return false;
  }
  if (isSecretKey(key)) {
    console.error("config.js has a Supabase SECRET key. Remove it now, rotate it in Supabase, and use the publishable key. Sign-in is off.");
    return;
  }
  if (!/^https:\/\//.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(url)) {
    console.error("SUPABASE_URL must start with https://. Sign-in is off.");
    return;
  }

  const $ = (id) => document.getElementById(id);
  const btn = $("accountBtn"), dialog = $("authDialog"), form = $("authForm");
  const email = $("authEmail"), password = $("authPassword"), msg = $("authMsg");
  // The trip page and agents.html have the sign-in sheet; other pages only show the Agents link.
  const sheet = !!(btn && dialog && form && email && password && msg);
  const here = () => location.origin + location.pathname;
  // Email and password only until Google is set up in Supabase (docs/setup-supabase-auth.md, steps 5 and 6).
  const googleOn = window.SUPABASE_GOOGLE_SIGN_IN === true;

  function say(text, kind = "") { msg.textContent = text; msg.className = "msg " + kind; }

  function errorText(error) {
    if (!error) return tr("Error_other");
    if (error.name === "AuthRetryableFetchError" || error.status === 0 || error instanceof TypeError) return tr("Error_offline");
    if (error.code && has("Error_" + error.code)) return tr("Error_" + error.code);
    return tr(error.status === 429 ? "Error_over_request_rate_limit" : "Error_other");
  }

  // Show one view of the sheet: signIn, forgot, newPassword or account.
  function show(next, { keepMessage = false } = {}) {
    view = next;
    $("authTitle").textContent = tr("Title_" + view);
    dialog.querySelectorAll("[data-view]").forEach((el) => {
      const on = el.dataset.view.split(" ").includes(view);
      el.hidden = !on;
      // Hidden fields must not block the form, so turn them off as well.
      el.querySelectorAll("input").forEach((i) => { i.disabled = !on; });
    });
    $("authSubmit").textContent = view === "account" ? "" : tr("Submit_" + view);
    password.autocomplete = view === "signIn" ? "current-password" : "new-password";
    if (!keepMessage) say("");
    if (view === "account") {
      $("authWho").textContent = user?.email || "";
      $("authName").textContent = profile?.display_name || "";
      $("authBadge").hidden = profile?.role !== "super_admin"; // display only
    }
  }

  function open(next, opts) {
    show(next, opts);
    if (!dialog.open) dialog.showModal();
    const first = dialog.querySelector("input:not([disabled])");
    (first || $("authClose")).focus();
  }

  function setUser(u) {
    if (u?.id !== user?.id) profile = null;
    user = u;
    if (btn) {
      btn.textContent = tr(u ? "AccountButton" : "SignInButton");
      btn.setAttribute("aria-label", u ? `${tr("AccountButton")}: ${u.email || ""}` : tr("SignInButton"));
      btn.classList.toggle("signedIn", !!u);
      // Only the owner signs in (sign-ups are off): visitors don't see a Sign in button. Once she has signed in on a device it
      // stays there, signed out too; elsewhere she uses "Owner sign in" in the footer (decisions.md 2026-12-11).
      const store = typeof Store !== "undefined" ? Store : null;      // a classic-script const, not a window property
      if (u) store?.saveOwnerDevice?.();
      btn.classList.toggle("ownerDevice", !!u || !!store?.loadOwnerDevice?.());
      const foot = $("ownerSignInBtn");
      if (foot) foot.hidden = !!u || btn.classList.contains("ownerDevice");
    }
    if (u) loadProfile(u);
    changed();
  }

  // Reads the user's own row. Row Level Security lets each person read only their own profile.
  async function loadProfile(u) {
    try {
      const { data, error } = await sb.from("profiles").select("display_name, role").eq("id", u.id).maybeSingle();
      if (error || !data || user?.id !== u.id) return;
      profile = data;
      changed();
      if (sheet && view === "account") show("account", { keepMessage: true });
    } catch { /* profile table not set up yet; sign-in still works */ }
  }

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const mail = email.value.trim(), pass = password.value;
    if (!email.disabled && !mail) return say(tr("NeedEmail"), "err");
    if (!password.disabled && pass.length < 8) return say(tr("NeedPassword"), "err");
    busy = true; $("authSubmit").disabled = true; say(tr("Working"));
    try {
      if (view === "signIn") {
        const { data, error } = await sb.auth.signInWithPassword({ email: mail, password: pass });
        if (error) return say(errorText(error), "err");
        password.value = "";
        setUser(data.user);
        show("account"); say(tr("SignedIn"), "ok");
      } else if (view === "forgot") {
        const { error } = await sb.auth.resetPasswordForEmail(mail, { redirectTo: here() });
        // Same answer whether or not the account exists, so nobody can test which emails have accounts.
        if (error && errorText(error) !== tr("Error_other")) return say(errorText(error), "err");
        say(tr("ResetSent"), "ok");
      } else if (view === "newPassword") {
        const { error } = await sb.auth.updateUser({ password: pass });
        if (error) return say(errorText(error), "err");
        password.value = "";
        show("account"); say(tr("PasswordSaved"), "ok");
      }
    } catch (err) {
      say(errorText(err), "err");
    } finally {
      busy = false; $("authSubmit").disabled = false;
    }
  }

  async function google() {
    say(tr("Working"));
    try {
      const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: here() } });
      if (error) say(errorText(error), "err"); // on success the browser goes to Google
    } catch (err) { say(errorText(err), "err"); }
  }

  async function signOut() {
    try { await sb.auth.signOut({ scope: "local" }); } catch { /* the local session is cleared anyway */ }
    setUser(null);
    show("signIn"); say(tr("SignedOut"), "ok");
  }

  // Coming back from Google or an email link with an error: say so, and tidy the address bar.
  function urlError() {
    const q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.slice(1));
    const code = q.get("error") || h.get("error") || q.get("error_code") || h.get("error_code");
    if (!code) return null;
    const clean = new URL(location.href);
    ["error", "error_code", "error_description", "code", "state"].forEach((p) => clean.searchParams.delete(p));
    clean.hash = "";
    history.replaceState(history.state, "", clean.toString());
    // Google with an address that has no account: sign-ups are off, so say who sign-in is for.
    if (/signup_disabled/i.test(code + (q.get("error_code") || h.get("error_code") || ""))) return tr("Error_signup_disabled");
    return /otp|expired|flow_state|code/i.test(code + (q.get("error_description") || "")) ? tr("LinkFailed") : tr("GoogleFailed");
  }

  // An email link (reset password) or Google sends the browser back with ?code=. With PKCE only the
  // browser that asked can use it, so a link opened elsewhere signs nobody in: say what happened and tidy the address bar.
  function codeUnused() {
    const clean = new URL(location.href);
    clean.searchParams.delete("code");
    history.replaceState(history.state, "", clean.toString());
    open("signIn"); say(tr("LinkOtherBrowser"), "err");
  }

  function start() {
    const failed = sheet ? urlError() : null;
    const hadCode = sheet && !failed && new URLSearchParams(location.search).has("code");
    // Only pages with the sheet take a code from the address bar (sign-in and reset links come back there).
    sb = window.supabase.createClient(url, key, {
      auth: { flowType: "pkce", detectSessionInUrl: sheet, persistSession: true, autoRefreshToken: true },
    });
    // Don't await other Supabase calls inside this callback (supabase-js can deadlock); defer them.
    sb.auth.onAuthStateChange((event, session) => setTimeout(() => {
      if (event === "PASSWORD_RECOVERY") { setUser(session?.user || null); if (sheet) open("newPassword"); return; }
      if (event === "SIGNED_OUT") return setUser(null);
      if (["INITIAL_SESSION", "SIGNED_IN", "USER_UPDATED"].includes(event)) {
        const u = session?.user || null;
        if (u?.id !== user?.id || event === "USER_UPDATED") setUser(u);
        if (!u && event === "INITIAL_SESSION") setUser(null);
      }
      if (event === "INITIAL_SESSION" && hadCode && !session) codeUnused();
      if (event === "INITIAL_SESSION" && !state.ready) { state.ready = true; changed(); }
    }, 0));
    if (sheet) btn.hidden = false;
    state.configured = true; changed();
    if (failed) open("signIn"), say(failed, "err");
  }

  if (sheet) {
    if (!googleOn) [$("googleBtn"), dialog.querySelector(".or")].forEach((el) => { if (el) el.hidden = true; });
    btn.addEventListener("click", () => open(user ? "account" : "signIn"));
    $("ownerSignInBtn")?.addEventListener("click", () => open("signIn"));
    form.addEventListener("submit", submit);
    $("googleBtn")?.addEventListener("click", google);
    $("signOutBtn")?.addEventListener("click", signOut);
    dialog.addEventListener("click", (e) => {
      const go = e.target.closest("[data-go]");
      if (go) { if (VIEWS.includes(go.dataset.go)) open(go.dataset.go); } // only known views (no sign-up view exists)
      else if (e.target === dialog) { // the backdrop counts as the dialog too; close only for taps outside the sheet
        const r = dialog.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
      }
    });
  }

  const s = document.createElement("script");
  s.src = SUPABASE_JS;
  s.onload = start;
  s.onerror = () => { console.warn("Couldn't load the sign-in library; the app works signed out."); state.failed = true; state.ready = true; changed(); };
  document.head.appendChild(s);
})();
