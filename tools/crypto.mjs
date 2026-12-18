// Encryption shared by the build and the data tools.
//
// Key:  Argon2id(password, salt) -> 32 bytes. Settings live in tools/site.json.
//       The password is normalized first (lowercase, letters and digits only),
//       so "Moose Geyser" and "moosegeyser" both work. The browser does the same.
// Data: AES-256-GCM with a fresh random 12-byte IV for every encryption, and a
//       short "purpose" string bound in as additional data, so the page payload
//       and the data file can't be swapped for each other.
//
// Nothing here uses public-key crypto, so there's nothing for a quantum
// computer's Shor attack to break. AES-256 keeps about 128 bits of strength
// even against Grover's search. The weak point is the password itself: a short
// one can be guessed offline, and Argon2id's memory cost is what slows that down.
import { readFileSync } from "node:fs";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { argon2id } from "hash-wasm";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
export const SITE = JSON.parse(readFileSync(join(here, "site.json"), "utf8"));

export function normalizePassword(pw) {
  return String(pw || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function requirePassword() {
  const pw = normalizePassword(process.env.YS_PASSWORD);
  if (!pw) throw new Error("Set YS_PASSWORD (the site password; it's in the project memory, not in this repo).");
  return pw;
}

export async function deriveKey(password) {
  const { memoryKiB, iterations, parallelism } = SITE.kdf;
  const out = await argon2id({
    password: normalizePassword(password),
    salt: Buffer.from(SITE.salt, "hex"),
    parallelism,
    iterations,
    memorySize: memoryKiB,
    hashLength: 32,
    outputType: "binary",
  });
  return Buffer.from(out);
}

export function encrypt(key, plaintext, purpose) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  c.setAAD(Buffer.from("ys27:v1:" + purpose));
  const body = Buffer.concat([c.update(Buffer.from(plaintext, "utf8")), c.final(), c.getAuthTag()]);
  return {
    v: 1,
    purpose,
    kdf: { alg: SITE.kdf.alg, m: SITE.kdf.memoryKiB, t: SITE.kdf.iterations, p: SITE.kdf.parallelism, salt: SITE.salt },
    iv: iv.toString("base64"),
    ct: body.toString("base64"),
  };
}

export function decrypt(key, box, purpose) {
  if (box.purpose !== purpose) throw new Error(`expected a "${purpose}" box, got "${box.purpose}"`);
  const raw = Buffer.from(box.ct, "base64");
  const d = createDecipheriv("aes-256-gcm", key, Buffer.from(box.iv, "base64"));
  d.setAAD(Buffer.from("ys27:v1:" + purpose));
  d.setAuthTag(raw.subarray(raw.length - 16));
  return Buffer.concat([d.update(raw.subarray(0, raw.length - 16)), d.final()]).toString("utf8");
}
