// Runs the real suggestPhoton() from app.js against a recorded-style Photon response (no network):
// checks the request URL (worldwide, no country filter) and how features become suggestions and stops.
import { createRequire } from "node:module";
import { grab, ok, done } from "../../_tools/app.mjs";
const Budget = createRequire(import.meta.url)("../../../budget.js");     // suggestPhoton sets stop.ticket through Budget
const ticketPart = (ticket) => (ticket ? { ticket } : {});
const src = grab("async function suggestPhoton", "async function findSuggestions");
let requested = "";
const fakeFetch = async (url) => { requested = url; return { json: async () => ({ features: [
  { geometry: { coordinates: [12.4833, 41.9009] }, properties: { countrycode: "IT", country: "Italy", name: "Fontana di Trevi", street: "Piazza di Trevi", city: "Roma", postcode: "00187", type: "house", osm_key: "tourism", osm_value: "attraction" } },
  { geometry: { coordinates: [2.29, 48.85] }, properties: { countrycode: "FR", country: "France", name: "Fontaine", city: "Paris", type: "house" } },
  { geometry: { coordinates: [12.21, 46.14] }, properties: { countrycode: "IT", name: "Belluno", type: "city", state: "Veneto" } },
] }) }; };
const suggestPhoton = new Function("fetch", "Budget", "ticketPart", src + "; return suggestPhoton;")(fakeFetch, Budget, ticketPart);

const list = await suggestPhoton("trevi");
ok(requested.startsWith("https://photon.komoot.io/api/?") && !requested.includes("bbox") && requested.endsWith("q=trevi"), "queries Photon worldwide (no Italy box)");
ok(list.length === 3, "keeps results from every country");
const trevi = await list[0].resolve();
ok(trevi.city === "Roma" && trevi.lat === 41.9009 && trevi.lng === 12.4833, "GeoJSON [lon, lat] becomes { lat, lng } correctly");
ok(trevi.formatted === "Fontana di Trevi, Piazza di Trevi, 00187 Roma, Italy", "builds a readable address with the country");
ok(list[1].subtitle === "Paris, France" && (await list[1].resolve()).city === "Paris", "a result in France is kept, with its country");
ok((await list[2].resolve()).city === "Belluno", "a town result uses its own name as the city");
done();
