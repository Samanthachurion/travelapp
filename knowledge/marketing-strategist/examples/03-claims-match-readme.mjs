// Every feature claim in a pitch must match a phrase in README.md. Add your claim and the phrase that proves it.
// A claim with no phrase in the README fails: it is not built, or the README needs updating first.
import { readFileSync } from "node:fs";
import { ok, done, ROOT } from "../../_tools/app.mjs";

const readme = readFileSync(ROOT + "README.md", "utf8");
const claims = [
  ["Paste a Google Maps list", "Import a Google Maps list"],
  ["Groups stops by city", "groups stops by city"],
  ["Each next stop is the closest one left", "closest one left"],
  ["Dated days", "By day"],
  ["Budget with home currency", "home currency"],
  ["To do and packing list", "Packing list"],
  ["Ideas from Wikipedia", "Ideas from Wikipedia"],
  ["English and Spanish", "English and Spanish"],
  ["Installs as an app", "Install it as an app"],
  ["Works offline", "open with no connection"],
];
for (const [claim, phrase] of claims) ok(readme.includes(phrase), `claim "${claim}" is backed by README text "${phrase}"`);

// Things that are NOT built must not be in the claims, and the README must still say sign-up is not available.
ok(!/payment|subscription|affiliate|advert/i.test(claims.map((c) => c[0]).join(" ")), "no claim mentions payments, ads or affiliates (none are built)");
ok(/no way to create an account/i.test(readme), "README still says visitors cannot create an account (so no claim of public sync)");
done();
