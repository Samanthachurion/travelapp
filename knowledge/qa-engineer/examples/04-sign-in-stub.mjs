// Sign-in tests with a stand-in Supabase. Runs the real app, the real auth.js and the real vendored
// supabase-js, but every request to https://testproj.supabase.co is answered here (no network).
// Covers: hidden when not set up, secret key refused, no sign-up anywhere (owner-only sign-in, both pages, English and
// Spanish), sign-in / wrong password, a reset link opened in another browser,
// profile shown as text (hostile name), sign-out, forgot password + reset link, Continue with Google
// (PKCE round trip; only when config.js turns Google on), a Google error coming back, the site CSP, and the phone layout.
// Trip sync (sync.js) is answered with an empty trips table here; it is tested in
// knowledge/supabase-auth-engineer/examples/06-trip-sync.mjs.
import { readFileSync } from "node:fs";
import { serve, playwright, ok, done } from "../../_tools/app.mjs";

const SB = "https://testproj.supabase.co";
const realCsp = readFileSync(new URL("../../security/examples/02-_headers", import.meta.url), "utf8")
  .split("\n").find((l) => l.trim().startsWith("Content-Security-Policy:")).split(": ").slice(1).join(": ").trim();
// The CSP names only the project's own host; the stand-in answers on another host, so it takes that host's place here.
const PROJECT = "https://pwlxdrfeavcdtpvilsbj.supabase.co";
ok(realCsp.includes(PROJECT) && !realCsp.includes("*.supabase.co"), "CSP connect-src names only the project's Supabase host (no *.supabase.co)");
const csp = realCsp.replaceAll(PROJECT, SB);
const { server, url } = await serve({ headers: { "Content-Security-Policy": csp } });
const browser = await playwright().chromium.launch();

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const user = (id, email, provider = "email") => ({ id, email, aud: "authenticated", role: "authenticated",
  app_metadata: { provider }, user_metadata: {}, identities: [{ id, provider }], created_at: "2026-11-29T00:00:00Z" });
const session = (u) => { const exp = Math.floor(Date.now() / 1000) + 3600;
  return { access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: u.id, email: u.email, role: "authenticated", aud: "authenticated", exp })}.sig`,
    token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: "refresh-1", user: u }; };
const ANA = user("11111111-1111-1111-1111-111111111111", "ana@example.com");
const GOO = user("33333333-3333-3333-3333-333333333333", "gio@example.com", "google");

async function newPage({ key = "sb_publishable_test", configured = true, google = false } = {}) {
  const context = await browser.newContext({ serviceWorkers: "block" });   // sw.js would fetch config.js itself, past the stubs below
  const page = await context.newPage();
  const log = { calls: [], errors: [], console: [], unknown: [] };
  page.on("pageerror", (e) => log.errors.push(e.message));
  page.on("console", (m) => log.console.push(m.type() + ": " + m.text()));
  await page.addInitScript(() => { window.__violations = [];
    document.addEventListener("securitypolicyviolation", (e) => window.__violations.push(e.violatedDirective + " " + e.blockedURI)); });
  await page.route("**/config.js", (r) => r.fulfill({ contentType: "text/javascript",
    body: `window.GOOGLE_MAPS_API_KEY = ""; window.SUPABASE_URL = ${JSON.stringify(configured ? SB : "")}; window.SUPABASE_PUBLISHABLE_KEY = ${JSON.stringify(configured ? key : "")};${google ? " window.SUPABASE_GOOGLE_SIGN_IN = true;" : ""}` }));
  await page.route("**photon.komoot.io/**", (r) => r.fulfill({ json: { features: [] } }));
  await page.route(SB + "/**", async (r) => {
    const req = r.request(), u = new URL(req.url()), body = req.postDataJSON?.() ?? null;
    log.calls.push(`${req.method()} ${u.pathname}${u.search}`);
    const json = (status, obj) => r.fulfill({ status, contentType: "application/json", headers: { "x-supabase-api-version": "2024-01-01", "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" }, body: JSON.stringify(obj) });
    if (req.method() === "OPTIONS") return json(200, {});
    if (u.pathname === "/auth/v1/token" && u.searchParams.get("grant_type") === "password")
      return body.password === "right-password-1" ? json(200, session(ANA)) : json(400, { code: "invalid_credentials", error_code: "invalid_credentials", msg: "Invalid login credentials" });
    if (u.pathname === "/auth/v1/token" && u.searchParams.get("grant_type") === "pkce") {
      if (!body.code_verifier) return json(400, { code: "bad_code_verifier", msg: "no verifier" });
      if (body.auth_code === "GOOGLE-CODE") return json(200, session(GOO));
      if (body.auth_code === "RECOVERY-CODE") return json(200, session(ANA));
      return json(400, { code: "flow_state_not_found", msg: "invalid flow state" });
    }
    if (u.pathname === "/auth/v1/recover") return json(200, {});
    if (u.pathname === "/auth/v1/user" && req.method() === "PUT") return json(200, ANA);
    if (u.pathname === "/auth/v1/logout") return r.fulfill({ status: 204, body: "" });
    if (u.pathname === "/auth/v1/authorize") // Google consent "succeeds" and Supabase sends the browser back with a code
      return r.fulfill({ status: 302, headers: { location: `${u.searchParams.get("redirect_to")}?code=GOOGLE-CODE` } });
    if (u.pathname === "/rest/v1/profiles") {
      const row = u.searchParams.get("id") === `eq.${ANA.id}` ? { display_name: "<img src=x onerror=window.__pwned=1>", role: "super_admin" } : { display_name: null, role: "user" };
      return json(200, (req.headers()["accept"] || "").includes("vnd.pgrst.object") ? row : [row]);
    }
    if (u.pathname === "/rest/v1/trips") return req.method() === "GET" ? json(200, []) : r.fulfill({ status: 201, body: "" });
    log.unknown.push(`${req.method()} ${u.pathname}`);
    return json(404, { msg: "not stubbed" });
  });
  return { context, page, log };
}
// Owner-only Sign in (decisions.md 2026-12-11): on index.html a fresh device has no header Sign in; the footer "Owner sign in"
// opens the sheet. agents.html keeps its header button. These helpers use whichever one is showing.
const ready = (page) => page.waitForSelector("#accountBtn:visible, #ownerSignInBtn:visible");
const openSheet = async (page) => { await ready(page); await page.click((await page.isVisible("#accountBtn")) ? "#accountBtn" : "#ownerSignInBtn"); };
const msg = (page) => page.textContent("#authMsg");
const waitMsg = (page, text) => page.waitForFunction((t) => document.querySelector("#authMsg").textContent.includes(t), text, { timeout: 10000 });

// 1. Not set up: nothing changes, nothing is loaded.
{
  const { context, page, log } = await newPage({ configured: false });
  await page.goto(url + "/");
  await page.waitForTimeout(300);
  ok(await page.isHidden("#accountBtn") && await page.isHidden("#ownerSignInBtn"), "not set up: neither the header Sign in nor the footer Owner sign in shows");
  ok(!(await page.evaluate(() => [...document.scripts].some((s) => s.src.includes("supabase")))), "not set up: supabase-js is not loaded");
  ok(log.calls.length === 0 && log.errors.length === 0, "not set up: no Supabase calls, no page errors");
  await context.close();
}

// 2. A secret key is refused.
{
  const { context, page, log } = await newPage({ key: "sb_secret_DO_NOT_USE" });
  await page.goto(url + "/"); await page.waitForTimeout(300);
  ok(await page.isHidden("#accountBtn") && await page.isHidden("#ownerSignInBtn") && log.calls.length === 0, "secret key: neither sign-in button shows and nothing is sent");
  ok(log.console.some((l) => l.startsWith("error") && /SECRET key/.test(l)), "secret key: console says to remove and rotate it");
  await context.close();
  const legacy = `x.${b64({ role: "service_role" })}.y`;
  const p2 = await newPage({ key: legacy }); await p2.page.goto(url + "/"); await p2.page.waitForTimeout(300);
  ok(await p2.page.isHidden("#accountBtn") && await p2.page.isHidden("#ownerSignInBtn"), "legacy service_role key: refused too (neither button)");
  await p2.context.close();
}

// 3. Email and password, profile, sign-out, forgot password and the reset link.
{
  const { context, page, log } = await newPage();
  await page.goto(url + "/");
  await ready(page);
  ok(await page.isHidden("#accountBtn"), "set up, fresh device: a visitor sees no Sign in in the header");
  ok(await page.isVisible("#ownerSignInBtn") && (await page.textContent("#ownerSignInBtn")).trim() === "Owner sign in", "set up, fresh device: the footer has \"Owner sign in\"");
  ok(await page.evaluate(() => !localStorage.getItem("italy-itinerary-owner-device")), "fresh device: the owner-device flag is not set");
  await page.click("#ownerSignInBtn");
  ok(await page.isVisible("#authDialog") && (await page.textContent("#authTitle")) === "Sign in", "Sign in sheet opens");
  ok(await page.evaluate(() => document.activeElement.id) === "authEmail", "focus starts in the email field");
  ok(await page.isHidden("#googleBtn") && await page.isHidden("#authDialog .or"), "Google not turned on in config.js: no Continue with Google button");

  ok((await page.textContent("#authDialog [data-i18n=authStaysSaved]")).includes("only for the owner of this site"), "sheet says sign-in is for the site owner");
  await page.fill("#authEmail", "ana@example.com"); await page.fill("#authPassword", "short");
  await page.click("#authSubmit");
  ok((await msg(page)).includes("at least 8"), "short password: asks for 8 characters, nothing sent");
  ok(!log.calls.some((c) => c.includes("/token")), "short password: no sign-in request");

  await page.fill("#authEmail", "ana@example.com"); await page.fill("#authPassword", "wrong-password");
  await page.click("#authSubmit");
  await waitMsg(page, "don't match");
  ok(true, "wrong password: plain message");
  await page.fill("#authPassword", "right-password-1"); await page.click("#authSubmit");
  await waitMsg(page, "You're signed in.");
  ok((await page.textContent("#authWho")) === "ana@example.com", "signed in: shows the email");
  await page.waitForFunction(() => !document.querySelector("#authBadge").hidden);
  ok((await page.textContent("#authName")) === "<img src=x onerror=window.__pwned=1>", "hostile display name shows as text");
  ok((await page.$$("#authDialog img")).length === 0 && !(await page.evaluate(() => window.__pwned)), "no markup injected from the profile");
  ok((await page.textContent("#accountBtn")) === "Account" && await page.isVisible("#accountBtn") && await page.isHidden("#ownerSignInBtn"), "header button now says Account and is shown; the footer button is gone");
  ok(await page.evaluate(() => localStorage.getItem("italy-itinerary-owner-device") === "1"), "signing in marks this device as the owner's");
  ok(await page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith("sb-testproj-auth-token"))), "session is kept in this browser");

  await page.reload(); await page.waitForFunction(() => document.querySelector("#accountBtn").textContent === "Account");
  ok(true, "still signed in after a reload");
  await page.click("#accountBtn");
  await page.waitForFunction(() => !document.querySelector("#authBadge").hidden);
  ok((await page.textContent("#authWho")) === "ana@example.com" && (await page.textContent("#authName")).startsWith("<img"), "reopening Account after a reload shows email, name and Admin label");
  await page.click("#signOutBtn");
  await waitMsg(page, "signed out");
  ok((await page.textContent("#accountBtn")) === "Sign in" && log.calls.some((c) => c.startsWith("POST /auth/v1/logout")), "sign out clears the session");
  ok(await page.isVisible("#accountBtn") && await page.isHidden("#ownerSignInBtn"), "after sign-out the header Sign in stays on this device and the footer button stays hidden");
  await page.reload(); await ready(page);
  ok(await page.isVisible("#accountBtn") && await page.isHidden("#ownerSignInBtn") && (await page.textContent("#accountBtn")) === "Sign in", "owner device after a reload (signed out): header Sign in, no footer button");
  await page.click("#accountBtn");

  await page.click("[data-go=forgot]");
  ok((await page.textContent("#authTitle")) === "Reset your password" && await page.isHidden("#authPassword"), "forgot password view has only the email field");
  await page.fill("#authEmail", "nobody@example.com"); await page.click("#authSubmit");
  await waitMsg(page, "If an account uses that email");
  ok(log.calls.some((c) => c.startsWith("POST /auth/v1/recover")), "reset email requested");
  // Open the emailed link in the same browser: Supabase sends it back with a code.
  await page.goto(url + "/?code=RECOVERY-CODE");
  await page.waitForFunction(() => document.querySelector("#authDialog").open && document.querySelector("#authTitle").textContent === "Choose a new password", null, { timeout: 10000 });
  ok(!page.url().includes("code="), "reset link: the code is removed from the address bar");
  await page.fill("#authPassword", "brand-new-pass-2"); await page.click("#authSubmit");
  await waitMsg(page, "Password changed");
  ok(log.calls.some((c) => c.startsWith("PUT /auth/v1/user")), "new password saved with updateUser");
  ok((await page.evaluate(() => window.__violations)).length === 0, "no CSP violations " + (await page.evaluate(() => window.__violations)).join(", "));
  ok(log.errors.length === 0 && log.unknown.length === 0, "no page errors or unexpected requests " + [...log.errors, ...log.unknown].join("; "));
  await context.close();
}

// 3b. No sign-up anywhere (docs/decisions.md 2026-12-11): sign-in is for the site owner only. Both pages with the sheet, in
// English and Spanish, have no create-account control, no sign-up view and no sign-up words; nothing ever calls /auth/v1/signup.
// (The real lock is "Allow new users to sign up" off in Supabase; this checks the app doesn't lead anyone to a dead end.)
// A reset link opened in another browser (no PKCE verifier there) signs nobody in: the app says so in plain words.
{
  const SIGNUP_WORDS = /create (an )?account|sign[ -]?up|crear (una )?cuenta|registr/i;
  for (const [pageName, lang] of [["/", "en"], ["/", "es"], ["/agents.html", "en"], ["/agents.html", "es"]]) {
    const { context, page, log } = await newPage();
    if (lang === "es") await page.addInitScript(() => localStorage.setItem("italy-itinerary-lang", "es"));
    await page.goto(url + pageName);
    await openSheet(page);
    const where = `${pageName} (${lang})`;
    ok(await page.evaluate(() => !document.querySelector("[data-go=signUp], [data-view~=signUp], [data-i18n=authCreateLink]")),
      `${where}: no sign-up control or sign-up view in the sheet`);
    const sheetText = await page.evaluate(() => document.querySelector("#authDialog").textContent);
    ok(!SIGNUP_WORDS.test(sheetText), `${where}: no create-account words in the sheet`);
    const allViews = await page.evaluate(() => [...document.querySelectorAll("#authDialog [data-view]")].flatMap((el) => el.dataset.view.split(" ")));
    ok(allViews.every((v) => ["signIn", "forgot", "newPassword", "account"].includes(v)), `${where}: only Sign in, Forgot password, new password and Account views`);
    const owner = lang === "es" ? "solo para la persona dueña de este sitio" : "only for the owner of this site";
    ok((await page.textContent("#authDialog [data-i18n=authStaysSaved]")).includes(owner), `${where}: the sheet says sign-in is for the site owner`);
    ok(await page.isVisible("[data-go=forgot]"), `${where}: Forgot password? is still there`);
    // A stale cached page that still had the old link must not open a sign-up view either.
    await page.evaluate(() => { const b = document.createElement("button"); b.type = "button"; b.dataset.go = "signUp"; b.id = "staleSignUp";
      document.querySelector("#authDialog .authLinks").appendChild(b); });
    await page.click("#staleSignUp");
    ok((await page.textContent("#authTitle")) === (lang === "es" ? "Iniciar sesión" : "Sign in"), `${where}: an old sign-up link opens nothing`);
    ok(!log.calls.some((c) => c.includes("/signup")) && log.errors.length === 0, `${where}: no sign-up request, no page errors ` + log.errors.join("; "));
    await context.close();
  }
  const src = readFileSync(new URL("../../../auth.js", import.meta.url), "utf8");
  ok(!/\.signUp\s*\(|auth\/v1\/signup/.test(src), "auth.js never calls signUp");
  const i18n = readFileSync(new URL("../../../i18n.js", import.meta.url), "utf8");
  ok(!/authTitle_signUp|authSubmit_signUp|authCheckEmail|authCreateLink/.test(i18n), "i18n.js has no sign-up strings left");

  const other = await newPage();                 // a reset link opened in another browser: no verifier
  await other.page.goto(url + "/?code=RECOVERY-CODE");
  await other.page.waitForFunction(() => document.querySelector("#authDialog").open, null, { timeout: 10000 });
  const m = await other.page.textContent("#authMsg");
  ok(/browser where you asked/.test(m) && /Ask for a new link in this browser/.test(m) && !/confirm/i.test(m) &&
    (await other.page.textContent("#authTitle")) === "Sign in" && !other.page.url().includes("code="),
    "reset link opened in another browser: plain message (no sign-up wording), Sign in open, address bar tidied");
  ok((await other.page.textContent("#accountBtn")) === "Sign in" && other.log.errors.length === 0, "reset link in another browser: nobody signed in, no page errors");
  await other.context.close();

  // Google (once on) with an address that has no account: Supabase sends the browser back with error_code=signup_disabled.
  const g = await newPage();
  await g.page.goto(url + "/?error=access_denied&error_code=signup_disabled&error_description=Signups+not+allowed+for+this+instance");
  await g.page.waitForFunction(() => document.querySelector("#authDialog").open);
  ok((await g.page.textContent("#authMsg")).includes("only for the owner of this site") && !g.page.url().includes("error"),
    "sign-ups off, coming back from Google: says sign-in is for the owner, address bar tidied");
  await g.context.close();
}

// 4. Continue with Google (PKCE) and a Google error coming back. Google is on only when config.js says so.
{
  const { context, page, log } = await newPage({ google: true });
  await page.goto(url + "/");
  await openSheet(page);
  await Promise.all([page.waitForURL(/code=GOOGLE-CODE/), page.click("#googleBtn")]);
  const auth = log.calls.find((c) => c.includes("/auth/v1/authorize"));
  ok(/provider=google/.test(auth) && /code_challenge=/.test(auth) && /redirect_to=/.test(auth), "Google: goes to Supabase authorize with provider=google and PKCE");
  await page.waitForFunction(() => document.querySelector("#accountBtn").textContent === "Account", null, { timeout: 10000 });
  ok(log.calls.some((c) => c.includes("grant_type=pkce")), "Google: code exchanged for a session");
  await page.waitForFunction(() => !location.search.includes("code="));
  ok(true, "Google: the code is removed from the address bar");
  await page.click("#accountBtn");
  ok((await page.textContent("#authWho")) === "gio@example.com" && await page.isHidden("#authBadge"), "Google user signed in, no Admin label for role user");
  await context.close();

  const p2 = await newPage();
  await p2.page.goto(url + "/?error=access_denied&error_description=The+user+denied");
  await p2.page.waitForFunction(() => document.querySelector("#authDialog").open);
  ok((await p2.page.textContent("#authMsg")).includes("Google sign-in didn't finish"), "Google error: plain message");
  ok(!p2.page.url().includes("error"), "Google error: address bar tidied");
  await p2.context.close();
}

// 5. Phone and desktop layout: the sheet fits, the trip form still works signed out, and the owner-only buttons are 44 px targets.
{
  const { context, page } = await newPage();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(url + "/");
  await ready(page);
  ok(await page.isHidden("#accountBtn"), "phone: no header Sign in on a fresh device");
  await page.locator("#ownerSignInBtn").scrollIntoViewIfNeeded();
  const b = await page.locator("#ownerSignInBtn").boundingBox();
  ok(b.height >= 44 && b.x >= 0 && b.x + b.width <= 390, `phone: footer Owner sign in is a 44pt target inside the screen (${Math.round(b.width)}x${Math.round(b.height)})`);
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), "phone: no sideways scroll");
  await page.click("#ownerSignInBtn");
  const s = await page.locator("#authDialog").boundingBox();
  ok(s.x >= 0 && s.x + s.width <= 390, "phone: sheet fits the screen width");
  await page.waitForTimeout(400); // let the open animation finish
  await page.screenshot({ path: "/tmp/qa-sign-in-phone.png" });
  await page.mouse.click(s.x + 6, s.y + s.height - 6); // blank padding inside the sheet
  ok(await page.evaluate(() => document.querySelector("#authDialog").open), "tapping blank space inside the sheet keeps it open");
  await page.mouse.click(195, 830); // backdrop below the sheet
  ok(!(await page.evaluate(() => document.querySelector("#authDialog").open)), "tapping outside the sheet closes it");
  await page.click("#ownerSignInBtn");
  await page.keyboard.press("Escape");
  ok(!(await page.evaluate(() => document.querySelector("#authDialog").open)), "Escape closes the sheet");
  // sign in on the phone: the header shows Account, 44 px, inside the screen
  await page.click("#ownerSignInBtn");
  await page.fill("#authEmail", "ana@example.com"); await page.fill("#authPassword", "right-password-1"); await page.click("#authSubmit");
  await waitMsg(page, "You're signed in."); await page.click("#authClose");
  await page.evaluate(() => scrollTo(0, 0));
  const h = await page.locator("#accountBtn").boundingBox();
  ok(h.height >= 44 && h.x + h.width <= 390 && await page.isHidden("#ownerSignInBtn"), `phone: signed in, header Account is a 44pt target inside the screen (${Math.round(h.width)}x${Math.round(h.height)})`);
  await context.close();
}
{
  // desktop 1280 px, English and Spanish label
  for (const lang of ["en", "es"]) {
    const { context, page } = await newPage();
    await page.setViewportSize({ width: 1280, height: 900 });
    if (lang === "es") await page.addInitScript(() => localStorage.setItem("italy-itinerary-lang", "es"));
    await page.goto(url + "/"); await ready(page);
    const label = (await page.textContent("#ownerSignInBtn")).trim();
    ok(await page.isHidden("#accountBtn") && label === (lang === "es" ? "Acceso de la dueña" : "Owner sign in"), `1280 ${lang}: no header Sign in; footer says "${label}"`);
    await page.locator("#ownerSignInBtn").scrollIntoViewIfNeeded();
    const d = await page.locator("#ownerSignInBtn").boundingBox();
    ok(d.height >= 44, `1280 ${lang}: footer button is at least 44 px high (${Math.round(d.height)})`);
    await page.click("#ownerSignInBtn");
    ok(await page.evaluate(() => document.querySelector("#authDialog").open), `1280 ${lang}: the footer button opens the sign-in sheet`);
    await page.screenshot({ path: `/tmp/qa-sign-in-1280-${lang}.png` });
    await context.close();
  }
  // a device that signed in before (flag seeded): header Sign in shows, footer button does not
  const { context, page } = await newPage();
  await page.addInitScript(() => localStorage.setItem("italy-itinerary-owner-device", "1"));
  await page.goto(url + "/"); await ready(page);
  const h = await page.locator("#accountBtn").boundingBox();
  ok(await page.isVisible("#accountBtn") && await page.isHidden("#ownerSignInBtn") && h.height >= 44, "owner device (flag seeded): header Sign in shows at 44 px, footer button hidden");
  await context.close();
  // the flag alone does not show anything when sign-in is not set up
  const off = await newPage({ configured: false });
  await off.page.addInitScript(() => localStorage.setItem("italy-itinerary-owner-device", "1"));
  await off.page.goto(url + "/"); await off.page.waitForTimeout(300);
  ok(await off.page.isHidden("#accountBtn") && await off.page.isHidden("#ownerSignInBtn"), "not set up, even with the owner-device flag: neither button shows");
  await off.context.close();
}

await browser.close(); server.close(); done();
