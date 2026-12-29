import { createHash, scrypt } from "node:crypto";
import { readAdminNames } from "./owner-credentials.mjs";
export function validAdminKey(key) {
  // Password inputs are single-line. Preserve the exact key, including spaces.
  return typeof key === "string" && key.length > 0 && !/[\r\n]/.test(key);
}
export function manualIdentity(form) {
  const names = readAdminNames(form);
  const key = form.get("accessKey");
  if (!names || !validAdminKey(key)) return null;
  const { last, first } = names;
  const label = last + " · " + first;
  if (label.length > 60) return null;
  const login =
    "adm:" + createHash("sha256").update(label.toLocaleLowerCase("fr")).digest("hex").slice(0, 56);
  return { first, last, key, label, login };
}
export function adminDigest(key, salt) {
  return new Promise((resolve, reject) =>
    scrypt(
      key,
      "revant-admin-v1:" + salt,
      32,
      { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (err, bytes) => (err ? reject(err) : resolve(bytes.toString("hex"))),
    ),
  );
}
