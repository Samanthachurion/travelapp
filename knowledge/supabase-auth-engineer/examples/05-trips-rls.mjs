// Runs the real migrations (profiles, then trips) in a throwaway local Postgres with the stand-in auth schema
// (auth-standin.sql), then checks public.trips as each role: owner-only read and write, signed-out gets nothing,
// no moving a row to another account, newer-wins enforced by the database, deleted rows hold no trip content,
// size (512 KB), id, future-time, 100-live-trip and 2,000-row limits, and the upsert sync.js sends (INSERT ... ON CONFLICT DO UPDATE).
// No network. If Postgres isn't installed, it says SKIP and exits 0.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, chmodSync, rmSync, copyFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { ROOT, ok, done } from "../../_tools/app.mjs";

const pgRoot = "/usr/lib/postgresql";
const ver = existsSync(pgRoot) ? readdirSync(pgRoot).sort().pop() : null;
const bin = ver && path.join(pgRoot, ver, "bin");
if (!bin || !existsSync(path.join(bin, "initdb"))) { console.log("SKIP no local Postgres; install postgresql to run this check"); process.exit(0); }

const asRoot = process.getuid?.() === 0;
const dir = mkdtempSync(path.join(os.tmpdir(), "pgtest-"));
chmodSync(dir, 0o777);
const run = (cmd, args) => asRoot ? execFileSync("runuser", ["-u", "postgres", "--", cmd, ...args], { stdio: "ignore" }) : execFileSync(cmd, args, { stdio: "ignore" });
const mig = (suffix) => path.join(ROOT, "supabase/migrations", readdirSync(path.join(ROOT, "supabase/migrations")).find((f) => f.endsWith(suffix)));
for (const [from, to] of [[new URL("./auth-standin.sql", import.meta.url).pathname, "s.sql"], [mig("_profiles.sql"), "p.sql"], [mig("_trips.sql"), "t.sql"]]) {
  copyFileSync(from, path.join(dir, to)); chmodSync(path.join(dir, to), 0o644);
}

run(path.join(bin, "initdb"), ["-D", path.join(dir, "data"), "-A", "trust", "-U", "postgres"]);
run(path.join(bin, "pg_ctl"), ["-D", path.join(dir, "data"), "-l", path.join(dir, "log"), "-o", `-k ${dir} -c listen_addresses=''`, "-w", "start"]);
// SQL goes in on stdin, not as an argument: Linux caps one argument at 128 KB, and the size tests send over 500 KB.
// (Each statement's result is printed on its own line; checks read the last line.)
const psql = (sql) => {
  const args = ["-h", dir, "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-qtA", "-f", "-"];
  const opts = { encoding: "utf8", input: sql, maxBuffer: 16 * 1024 * 1024 };
  const r = asRoot ? spawnSync("runuser", ["-u", "postgres", "--", path.join(bin, "psql"), ...args], opts) : spawnSync(path.join(bin, "psql"), args, opts);
  return { ok: r.status === 0, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
};
const file = (f) => psql(`\\i ${path.join(dir, f)}`);
const as = (role, sub, sql) => psql(`begin; set local role ${role}; select set_config('request.jwt.claim.sub', '${sub}', true); ${sql}; commit;`);
const last = (r) => r.out.split("\n").pop();
const A = "11111111-1111-1111-1111-111111111111", B = "22222222-2222-2222-2222-222222222222";
const now = Date.now();
const rec = (id, updated, extra = {}) => JSON.stringify({ v: 1, id, name: "Trip " + id, created: 1, updated, stops: [], ...extra }).replace(/'/g, "''");
// The statement PostgREST builds for sync.js's upsert(..., { onConflict: "user_id,id" }).
const upsert = (user, id, updated, data = rec(id, updated), deleted = false) =>
  `insert into public.trips (user_id, id, data, updated, deleted) values ('${user}', '${id}', '${data}', ${updated}, ${deleted})
   on conflict (user_id, id) do update set user_id = excluded.user_id, id = excluded.id, data = excluded.data, updated = excluded.updated, deleted = excluded.deleted`;
const stored = (user, id) => psql(`select updated || '|' || deleted || '|' || coalesce(data->>'name', '') from public.trips where user_id='${user}' and id='${id}'`).out;

try {
  ok(file("s.sql").ok, "stand-in auth schema loads");
  ok(file("p.sql").ok, "profiles migration runs");
  const m = file("t.sql"); ok(m.ok, "trips migration runs" + (m.ok ? "" : " " + m.err));
  ok(file("t.sql").ok, "trips migration can be run again safely");
  psql(`insert into auth.users (id, email) values ('${A}', 'ana@example.com'), ('${B}', 'ben@example.com')`);

  // Insert and read: own rows only.
  ok(as("authenticated", A, upsert(A, "rome", now - 5000)).ok, "a signed-in user can add a trip (the upsert sync.js sends)");
  ok(as("authenticated", B, upsert(B, "rome", now - 5000)).ok, "another user can have a trip with the same id (key is user + id)");
  ok(as("authenticated", A, `insert into public.trips (id, data, updated) values ('paris', '${rec("paris", now - 4000)}', ${now - 4000})`).ok &&
     psql(`select user_id from public.trips where id='paris'`).out === A, "user_id defaults to the signed-in user");
  ok(last(as("authenticated", A, "select count(*) from public.trips")) === "2", "a user sees only their own trips");
  ok(last(as("authenticated", A, `select count(*) from public.trips where user_id='${B}'`)) === "0", "asking for someone else's trips returns nothing");
  const intoB = as("authenticated", A, upsert(B, "evil", now));
  ok(!intoB.ok && /row-level security/.test(intoB.err), "a user can't add a trip to someone else's account");

  // Signed out: no grant at all.
  ok(!as("anon", "", "select * from public.trips").ok, "signed-out requests can't read trips");
  ok(!as("anon", "", `insert into public.trips (user_id, id, data, updated) values ('${A}', 'x', '${rec("x", now)}', ${now})`).ok, "signed-out requests can't add trips");

  // Update and delete: own rows only.
  as("authenticated", A, `update public.trips set data='${rec("rome", now, { name: "hacked" })}', updated=${now} where user_id='${B}'`);
  ok(stored(B, "rome").endsWith("|Trip rome"), "a user can't change someone else's trip");
  as("authenticated", A, `delete from public.trips where user_id='${B}'`);
  ok(psql(`select count(*) from public.trips where user_id='${B}'`).out === "1", "a user can't remove someone else's trip");
  const move = as("authenticated", A, `update public.trips set user_id='${B}' where user_id='${A}' and id='rome'`);
  ok(!move.ok, "a user can't move their trip into another account");
  ok(!as("authenticated", A, `update public.trips set id='rome2', data='${rec("rome2", now)}', updated=${now} where user_id='${A}' and id='rome'`).ok, "a trip can't change its id");

  // Newer wins, in the database.
  ok(as("authenticated", A, upsert(A, "rome", now - 1000, rec("rome", now - 1000, { name: "Newer" }))).ok && stored(A, "rome") === `${now - 1000}|false|Newer`, "a newer write replaces the trip");
  const stale = as("authenticated", A, upsert(A, "rome", now - 9000, rec("rome", now - 9000, { name: "Stale" })));
  ok(stale.ok && stored(A, "rome") === `${now - 1000}|false|Newer`, "an older write is ignored without an error (the newer trip stays)");
  ok(as("authenticated", A, upsert(A, "rome", now - 1000, rec("rome", now - 1000, { name: "Same time" }))).ok && stored(A, "rome").endsWith("|Newer"), "a write with the same time is ignored too");
  const future = as("authenticated", A, upsert(A, "rome", now + 3 * 86400000));
  ok(!future.ok && /future/.test(future.err), "a time days in the future is refused (a wrong clock can't win forever)");

  // Deleting: the row stays as a marker, with no trip content.
  ok(as("authenticated", A, upsert(A, "rome", now, JSON.stringify({ id: "rome" }), true)).ok && stored(A, "rome") === `${now}|true|`, "a deletion is stored as deleted=true with only the id");
  ok(!as("authenticated", A, upsert(A, "paris", now, rec("paris", now), true)).ok, "a deleted row can't keep the trip's content");
  ok(as("authenticated", A, upsert(A, "rome", now + 10, rec("rome", now + 10, { name: "Back" }))).ok && stored(A, "rome") === `${now + 10}|false|Back`, "a trip restored later (newer) comes back");
  ok(as("authenticated", A, `delete from public.trips where user_id='${A}' and id='paris'`).ok &&
     last(as("authenticated", A, "select count(*) from public.trips where id='paris'")) === "0", "a user can remove their own row");

  // What a row may hold.
  ok(!as("authenticated", A, upsert(A, "Bad_ID", now, rec("Bad_ID", now))).ok, "ids must match ^[a-z0-9-]{1,40}$, as in store.js");
  ok(!as("authenticated", A, upsert(A, "lyon", now, rec("milan", now))).ok, "the record's id must match the row's id");
  ok(!as("authenticated", A, upsert(A, "lyon", now, "[1,2]")).ok, "data must be an object");
  const big = as("authenticated", A, upsert(A, "lyon", now, rec("lyon", now, { pad: "x".repeat(530000) })));
  ok(!big.ok && /trips_data_size/.test(big.err), "a trip over 512 KB is refused by the size rule");
  const under = as("authenticated", A, upsert(A, "lyon", now, rec("lyon", now, { pad: "x".repeat(500000) })));
  ok(under.ok && as("authenticated", A, `delete from public.trips where id='lyon'`).ok, "a trip just under 512 KB is accepted");
  ok(!as("authenticated", A, upsert(A, "lyon", -1, rec("lyon", -1))).ok, "updated can't be negative");

  // 100 live trips per account; updates still work at the limit.
  psql(`insert into public.trips (user_id, id, data, updated) select '${A}', 't' || g, jsonb_build_object('id', 't' || g), 1 from generate_series(1, 99) g`);
  ok(last(as("authenticated", A, "select count(*) from public.trips")) === "100", "test account now has 100 trips");
  const over = as("authenticated", A, upsert(A, "one-more", now));
  ok(!over.ok && /too many trips/.test(over.err), "the 101st trip is refused");
  ok(as("authenticated", A, upsert(A, "rome", now + 20, rec("rome", now + 20, { name: "Still editable" }))).ok && stored(A, "rome").endsWith("|Still editable"), "at the limit, existing trips can still be updated");

  // Deleted trips don't use up the 200; all rows together stop at 2,000.
  const del = (id, at) => upsert(A, id, at, JSON.stringify({ id }), true);
  ok(as("authenticated", A, del("t1", now + 21)).ok && as("authenticated", A, upsert(A, "one-more", now + 22)).ok,
    "deleting a trip frees its place: a new trip fits again");
  const revive = as("authenticated", A, upsert(A, "t1", now + 23));
  ok(!revive.ok && /too many trips/.test(revive.err) && stored(A, "t1").includes("|true|"), "at 100 live trips, a deleted one can't come back (no way around the limit)");
  ok(as("authenticated", A, del("t2", now + 24)).ok && as("authenticated", A, upsert(A, "t1", now + 25)).ok && stored(A, "t1").includes("|false|"),
    "below the limit, a deleted trip can come back");
  ok(as("authenticated", A, del("brand-new-gone", now + 26)).ok, "at 100 live trips, a new deletion mark is still accepted");
  psql(`insert into public.trips (user_id, id, data, updated, deleted) select '${A}', 'd' || g, jsonb_build_object('id', 'd' || g), 1, true
        from generate_series(1, 2000 - (select count(*) from public.trips where user_id='${A}')::int) g`);
  ok(psql(`select count(*) from public.trips where user_id='${A}'`).out === "2000", "test account now has 2,000 rows");
  const markOver = as("authenticated", A, del("mark-2001", now + 27));
  ok(!markOver.ok && /too many trips/.test(markOver.err), "the 2,001st row is refused, even a deletion mark (marks stay bounded)");
  ok(as("authenticated", A, del("t3", now + 28)).ok && as("authenticated", A, upsert(A, "rome", now + 29, rec("rome", now + 29, { name: "Edit at 2000" }))).ok,
    "at 2,000 rows, existing trips can still be changed and deleted");

  // Someone else's existing row: same RLS error as a missing one (no "this id exists" oracle), and nothing written.
  const hit = as("authenticated", A, upsert(B, "rome", now + 30, rec("rome", now + 30, { name: "pwned" })));
  const miss = as("authenticated", A, upsert(B, "nothere", now + 30));
  ok(!hit.ok && !miss.ok && hit.err.split("\n")[0] === miss.err.split("\n")[0] && stored(B, "rome").endsWith("|Trip rome"),
    "an upsert onto another account's trip fails like one onto a missing trip (no oracle, no write)");

  // Two requests at once can't each see room under the limit (per-account lock in trips_guard).
  const R = "66666666-6666-6666-6666-666666666666";
  psql(`insert into auth.users (id, email) values ('${R}', 'rae@example.com')`);
  const { spawn } = await import("node:child_process");
  const tx = (tag) => new Promise((res) => {
    const sql = `begin; set local role authenticated; select set_config('request.jwt.claim.sub', '${R}', true);
      insert into public.trips (user_id, id, data, updated) select '${R}', '${tag}' || g, jsonb_build_object('id', '${tag}' || g), 1 from generate_series(1, 60) g;
      select pg_sleep(1); commit;`;
    const args = ["-h", dir, "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-qtA", "-c", sql];
    const c = asRoot ? spawn("runuser", ["-u", "postgres", "--", path.join(bin, "psql"), ...args]) : spawn(path.join(bin, "psql"), args);
    c.on("close", res);
  });
  await Promise.all([tx("p"), tx("q")]);
  ok(Number(psql(`select count(*) from public.trips where user_id='${R}'`).out) <= 100, "two parallel requests of 60 can't pass the 100-trip limit together");

  ok(psql(`select count(*) from public.trips where user_id='${R}'`).out === "60", "one of the two parallel requests got in whole (the lock queues, it doesn't just refuse)");
  ok(file("t.sql").ok && psql("select pg_get_constraintdef(oid) from pg_constraint where conname='trips_data_size'").out.includes("524288"), "running the file again keeps the 512 KB size rule");

  // The trigger function isn't callable from the app; the account's deletion removes its trips.
  ok(!as("authenticated", A, "select public.trips_guard()").ok, "the trigger function can't be called over the API");
  psql(`delete from auth.users where id='${B}'`);
  ok(psql(`select count(*) from public.trips where user_id='${B}'`).out === "0", "deleting the account deletes its trips");
  ok(psql("select relrowsecurity from pg_class where oid = 'public.trips'::regclass").out === "t", "RLS is on");
  ok(psql(`select count(*) from information_schema.role_table_grants where table_name='trips' and grantee='anon'`).out === "0", "anon has no grant on trips");
} finally {
  try { run(path.join(bin, "pg_ctl"), ["-D", path.join(dir, "data"), "-m", "immediate", "stop"]); } catch {}
  rmSync(dir, { recursive: true, force: true });
}
done();
