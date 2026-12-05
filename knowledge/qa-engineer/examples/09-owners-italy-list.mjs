// The owner's real Google Maps list (Italy, pasted 2026-12-05), kept as a test trip in
// knowledge/travel-planner/examples/04-owners-italy-list.txt. Runs the real parseGoogleList() from app.js on it.
import { grab, ok, done } from "../../_tools/app.mjs";
import { readFileSync } from "node:fs";
const parse = new Function(grab("const RATING", "async function searchGooglePlace") + "; return parseGoogleList;")();
const text = readFileSync(new URL("../../travel-planner/examples/04-owners-italy-list.txt", import.meta.url), "utf8");
const places = parse(text);
const names = places.map((p) => p.name);
ok(places.length === 60, "all 60 places are found: " + places.length);
ok(names[0] === "Naviglio Grande" && names.at(-1) === "Colosseum", "first and last place");
ok(!names.some((n) => /^(add a place|note)$/i.test(n)), "UI lines are not places");
ok(!places.some((p) => /\d\.\d\(|€|Catholic church|Plaza/.test(p.address + p.note)), "ratings, prices and types are dropped");
ok(places.find((p) => p.name === "Sedico")?.address === "Province of Belluno, Italy", "a place without a rating keeps its lines as the address");
ok(places.find((p) => p.name === "Basilica of Santa Maria in Trastevere")?.note === "Lleva una carta a san antonio", "the owner's own note is kept");
ok(names.includes("McDonald’s") && names.includes("Vicolo del Puttarello, 25"), "curly apostrophes and street-address names survive");
done();
