import { scrypt, createHmac, timingSafeEqual } from "node:crypto";

export function readAdminNames(form) {
  const name = (field) =>
    String(form.get(field) ?? "")
      .normalize("NFKC")
      .trim()
      .replace(/\s+/gu, " ");
  const first = name("firstName");
  const last = name("lastName");
  if (![first, last].every((value) => /^[\p{L}\p{M} .’'-]{2,60}$/u.test(value) && /\p{L}/u.test(value)))
    return null;
  return { first, last };
}

export function readOwnerCredentials(form) {
  const names = readAdminNames(form);
  if (!names) return null;
  const key = form.get("accessKey");
  if (
    typeof key !== "string" ||
    key.length < 24 ||
    key.length > 128 ||
    key.trim() !== key ||
    /[\p{C}]/u.test(key)
  )
    return null;
  return { ...names, key };
}

export function ownerPassword({ first, last, key }, salt) {
  const input = JSON.stringify([
    "revant-owner-v1",
    last.toLocaleLowerCase("fr"),
    first.toLocaleLowerCase("fr"),
    key,
  ]);
  return new Promise((resolve, reject) =>
    scrypt(input, salt, 32, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (error, bytes) =>
      error ? reject(error) : resolve(bytes.toString("hex")),
    ),
  );
}

export function ownerProof(secret, uid, sid, version, expiry) {
  return createHmac("sha256", secret)
    .update(JSON.stringify(["revant-owner-session-v1", uid, sid, version, expiry]))
    .digest("hex");
}
export function matchesOwnerProof(token, secret, uid, sid, version, now = Date.now()) {
  if (!secret || !uid || !sid || !version || !/^\d{13}\.[a-f0-9]{64}$/.test(token)) return false;
  const [expiry, mac] = token.split(".");
  if (Number(expiry) <= now) return false;
  return timingSafeEqual(
    Buffer.from(mac),
    Buffer.from(ownerProof(secret, uid, sid, version, Number(expiry))),
  );
}
