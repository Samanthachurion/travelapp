// Runs the real Hours.fromOsm() and Hours.dayLinks() from hours.js in Node (no browser, no network).
// fromOsm: common OpenStreetMap opening_hours text becomes Places-style periods (day 0 = Sunday); anything else is null.
// dayLinks: Google Maps walking links, place IDs only when every point has one, split by the waypoint limit.
import { createRequire } from "node:module";
import { ok, done } from "../../_tools/app.mjs";
const Hours = createRequire(import.meta.url)("../../../hours.js");

const t = (h, m = 0, day) => ({ day, hour: h, minute: m });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const days = (p) => p.map((x) => x.open.day).join();

// ---- fromOsm ----
let p = Hours.fromOsm("Mo-Fr 09:00-17:00");
ok(p.length === 5 && days(p) === "1,2,3,4,5" && same(p[0], { open: t(9, 0, 1), close: t(17, 0, 1) }), "Mo-Fr 09:00-17:00: five periods, Monday to Friday");
p = Hours.fromOsm("Mo-Sa 09:00-19:00; Su off; PH off");
ok(p.length === 6 && !days(p).includes("0"), "Su off and PH off: Sunday closed, holiday part ignored");
p = Hours.fromOsm("24/7");
ok(same(p, [{ open: t(0, 0, 0) }]), "24/7: one period, Sunday 00:00, no close (open 24 hours)");
p = Hours.fromOsm("Mo-Su 00:00-24:00");
ok(same(p, [{ open: t(0, 0, 0) }]), "every day 00:00-24:00 is the same as 24/7");
p = Hours.fromOsm("Mo-Fr 09:00-12:00,14:00-18:00");
ok(p.length === 10 && p[1].open.hour === 14 && p[1].close.hour === 18, "two ranges a day: two periods on the same day (lunch break)");
p = Hours.fromOsm("Mo,We,Fr 10:00-13:00");
ok(days(p) === "1,3,5", "comma list of days");
p = Hours.fromOsm("Sa-Mo 10:00-18:00");
ok(days(p) === "0,1,6", "a range that wraps over the weekend (Sa-Mo)");
p = Hours.fromOsm("Fr,Sa 22:00-02:00");
ok(same(p[0], { open: t(22, 0, 5), close: t(2, 0, 6) }) && same(p[1], { open: t(22, 0, 6), close: t(2, 0, 0) }), "overnight: close is on the next day (Saturday night runs into Sunday)");
p = Hours.fromOsm("Mo-Fr 09:00-17:00; We off");
ok(days(p) === "1,2,4,5", "a later rule overrides an earlier one");
p = Hours.fromOsm("Mo-Su 10:00-18:00; Tu 12:00-14:00");
ok(p.find((x) => x.open.day === 2).open.hour === 12 && p.length === 7, "a later rule replaces that day's hours");
ok(same(Hours.fromOsm("mo-fr 09:00-17:00"), Hours.fromOsm("Mo-Fr 09:00-17:00")), "day names are not case sensitive");
p = Hours.fromOsm("Mo-Fr 09:00-17:00; PH 10:00-14:00");
ok(p.length === 5, "holiday-only hours are ignored (the app says holidays aren't included)");

for (const bad of ["", "   ", null, undefined, 42, "sunrise-sunset", "Mo-Fr 09:00-17:00+", "Jan-Mar Mo-Fr 09:00-17:00", "week 1-10 Mo 09:00-10:00",
  "Mo-Fr 09:00-17:00 \"by appointment\"", "Mo[1] 09:00-10:00", "Mo-Fr 09:00-17:00 || Sa 10:00-12:00", "Mo-Fr 25:00-26:00", "Mo-Fr 09:00-09:00",
  "off", "PH off", "Mo-Su off", "closed", "x".repeat(600)]) {
  ok(Hours.fromOsm(bad) === null, "not understood gives null: " + JSON.stringify(typeof bad === "string" ? bad.slice(0, 40) : bad));
}

// ---- dayLinks ----
const stop = (n, withId = true) => ({ lat: 41.9 + n / 100, lng: 12.4 + n / 100, ...(withId && { placeId: "ChIJplace0000" + n }) });
const q = (u) => new URL(u).searchParams;
ok(Hours.dayLinks([], null).length === 0, "no stops: no links");
let l = Hours.dayLinks([stop(1)], null);
ok(l.length === 1 && l[0].startsWith("https://www.google.com/maps/search/?api=1&query=41.91,12.41") && q(l[0]).get("query_place_id") === "ChIJplace00001", "one stop: a place link with its place ID");
ok(!Hours.dayLinks([stop(1, false)], null)[0].includes("query_place_id"), "one stop with no place ID: coordinates only");
{ const h = Hours.dayLinks([stop(1, false)], { lat: 41.9, lng: 12.4 }); const u = new URL(h[0]).searchParams;
  ok(h.length === 1 && h[0].includes("/maps/dir/") && u.get("origin") === "41.9,12.4" && u.get("destination") === "41.9,12.4" && u.get("waypoints") === "41.91,12.41", "one stop with a hotel: a walk from the hotel and back"); }
l = Hours.dayLinks([stop(1), stop(2), stop(3)], null);
let s = q(l[0]);
ok(l.length === 1 && l[0].startsWith("https://www.google.com/maps/dir/?api=1&travelmode=walking") && s.get("origin") === "41.91,12.41" && s.get("destination") === "41.93,12.43" && s.get("waypoints") === "41.92,12.42", "three stops: origin, one waypoint, destination, walking");
ok(s.get("origin_place_id") === "ChIJplace00001" && s.get("waypoint_place_ids") === "ChIJplace00002" && s.get("destination_place_id") === "ChIJplace00003", "place IDs line up with origin, waypoints, destination");
ok(Hours.dayLinks([stop(1), stop(2), stop(3), stop(4)], null)[0].includes("waypoints=41.92%2C12.42%7C41.93%2C12.43"), "waypoints are URL-encoded (| as %7C)");
l = Hours.dayLinks([stop(1), stop(2, false), stop(3)], null);
ok(!l[0].includes("place_id"), "one stop without an ID: no IDs at all (lists would misalign)");
const hotel = { lat: 41.8, lng: 12.3, placeId: "ChIJhotel00001" };
l = Hours.dayLinks([stop(1), stop(2)], hotel);
s = q(l[0]);
ok(s.get("origin") === "41.8,12.3" && s.get("destination") === "41.8,12.3" && s.get("waypoints") === "41.91,12.41|41.92,12.42", "with a hotel: starts and ends at the hotel");
ok(s.get("origin_place_id") === "ChIJhotel00001" && s.get("waypoint_place_ids") === "ChIJplace00001|ChIJplace00002", "hotel place ID used too");

const many = Array.from({ length: 9 }, (_, i) => stop(i + 1));
l = Hours.dayLinks(many, null);
const wp = (u) => (q(u).get("waypoints") || "").split("|").filter(Boolean).length;
ok(l.length === 2 && l.every((u) => wp(u) <= 3), "9 stops, default limit 3 waypoints: 2 links (5 points each), none over the limit");
ok(q(l[0]).get("destination") === q(l[1]).get("origin") && q(l[0]).get("destination") === "41.95,12.45", "links share their boundary stop (stop 5)");
ok(q(l[0]).get("origin") === "41.91,12.41" && q(l[1]).get("destination") === "41.99,12.49", "first link starts at stop 1, last ends at stop 9");
const thirteen = Hours.dayLinks(Array.from({ length: 13 }, (_, i) => stop(i + 1)), null);
ok(thirteen.length === 3 && thirteen.every((u) => wp(u) <= 3), "13 stops: 3 links");
l = Hours.dayLinks(many, null, { maxWaypoints: 9 });
ok(l.length === 1 && wp(l[0]) === 7, "with the desktop limit (9) the same day is one link");
l = Hours.dayLinks(Array.from({ length: 5 }, (_, i) => stop(i + 1)), null);
ok(l.length === 1 && wp(l[0]) === 3, "5 points fit one link (origin + 3 waypoints + destination)");
l = Hours.dayLinks(Array.from({ length: 6 }, (_, i) => stop(i + 1)), null);
ok(l.length === 2 && q(l[1]).get("origin") === q(l[0]).get("destination"), "6 points need two links");
l = Hours.dayLinks([stop(1), stop(2), stop(3), stop(4)], hotel);
ok(l.length === 2 && q(l[0]).get("origin") === "41.8,12.3" && q(l[1]).get("destination") === "41.8,12.3", "hotel round trip split in two links keeps the hotel at both ends");
l = Hours.dayLinks([stop(1), { lat: NaN, lng: 1 }, { ...stop(2), placeId: "a\"><script>" }], null);
ok(l.length === 1 && !l[0].includes("script") && !l[0].includes("place_id") && !l[0].includes("NaN"), "bad coordinates dropped; a place ID that isn't a plain ID is never put in a link");
ok(Hours.dayLinks(many, null).every((u) => u.length < 1500), "links stay short");
done();
