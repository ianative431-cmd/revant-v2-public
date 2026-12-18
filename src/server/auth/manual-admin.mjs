import { createHash, scrypt } from "node:crypto";
import { readOwnerCredentials } from "./owner-credentials.mjs";
export function validAdminKey(key) {
  return (
    typeof key === "string" &&
    key.length >= 24 &&
    key.length <= 128 &&
    key.trim() === key &&
    !/[\p{C}]/u.test(key)
  );
}
export function manualIdentity(form) {
  const parsed = readOwnerCredentials(form);
  if (!parsed) return null;
  const { last, first, key } = parsed;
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
