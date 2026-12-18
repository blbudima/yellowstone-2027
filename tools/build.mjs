// Builds the locked page (index.html) from src/ and the encrypted data file.
//   YS_PASSWORD=... node tools/build.mjs                 build from data/trip.enc.json
//   YS_PASSWORD=... node tools/build.mjs /tmp/trip.json  seal that file into data/ first, then build
//   add --plain /tmp/preview.html to also write the unlocked page for a local look (never into the repo)
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { requirePassword, deriveKey, encrypt, decrypt } from "./crypto.mjs";
import { openData, sealData } from "./data.mjs";
import { validate } from "./validate.mjs";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = (f) => readFileSync(join(repo, "src", f), "utf8");
const args = process.argv.slice(2);
const plainAt = args.includes("--plain") ? args[args.indexOf("--plain") + 1] : null;
const input = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--plain");

const key = await deriveKey(requirePassword());
if (input) sealData(key, JSON.parse(readFileSync(input, "utf8")));
const data = await openData(key);
validate(data);

// one self-contained page: CSS, data and app code inline; Leaflet and fonts load from the site
const safeJSON = JSON.stringify(data).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
const app = src("app.html")
  .replace("/*APP_CSS*/", () => src("app.css"))
  .replace("/*APP_DATA*/", () => safeJSON)
  .replace("/*APP_JS*/", () => src("app.js"));

const box = encrypt(key, app, "page");
if (decrypt(key, box, "page") !== app) throw new Error("round-trip check failed");
const page = src("lock.html").replace("/*PAYLOAD*/", () => JSON.stringify(box));

// nothing readable may leak into the public page
const needles = [...data.travelers.map((t) => t.name), ...data.stays.map((s) => s.name), data.title, "TRIP=", "lodgingTotal"]
  .filter((x) => x && x.length > 3 && !"Yellowstone 2027".includes(x));
for (const nd of needles) if (page.includes(nd)) throw new Error(`STOP: "${nd}" shows up unencrypted in index.html`);

writeFileSync(join(repo, "index.html"), page);
if (plainAt) {
  const out = resolve(plainAt);
  if (out.startsWith(resolve(repo) + "/")) throw new Error("--plain must point outside the repo");
  writeFileSync(out, app);
  console.log("unlocked preview: " + out);
}
console.log(`built index.html (${(page.length / 1024).toFixed(0)} KB), data as of ${data.asOfLabel}`);
