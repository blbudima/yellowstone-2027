// Open or seal the encrypted trip data file (data/trip.enc.json).
//   YS_PASSWORD=... node tools/data.mjs open  > /tmp/trip.json   (prints the data)
//   YS_PASSWORD=... node tools/data.mjs seal /tmp/trip.json        (encrypts it back)
// Keep the opened copy outside the repo (for example in /tmp), and delete it when done.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { requirePassword, deriveKey, encrypt, decrypt } from "./crypto.mjs";
import { validate } from "./validate.mjs";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..");
export const DATA_FILE = join(repo, "data", "trip.enc.json");

export async function openData(key) {
  return JSON.parse(decrypt(key, JSON.parse(readFileSync(DATA_FILE, "utf8")), "data"));
}
export function sealData(key, obj) {
  validate(obj);
  writeFileSync(DATA_FILE, JSON.stringify(encrypt(key, JSON.stringify(obj), "data")) + "\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [cmd, file] = process.argv.slice(2);
  const key = await deriveKey(requirePassword());
  if (cmd === "open") process.stdout.write(JSON.stringify(await openData(key), null, 1) + "\n");
  else if (cmd === "seal" && file) { sealData(key, JSON.parse(readFileSync(file, "utf8"))); console.error("sealed " + DATA_FILE); }
  else { console.error("usage: node tools/data.mjs open | seal <file.json>"); process.exit(1); }
}
