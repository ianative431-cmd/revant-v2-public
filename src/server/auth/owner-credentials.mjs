import { scrypt, createHmac, timingSafeEqual } from "node:crypto";

export function readOwnerCredentials(form) {
  const name = (field) =>
    String(form.get(field) ?? "")
      .normalize("NFKC")
      .trim()
      .replace(/\s+/gu, " ");
  const first = name("firstName");
  const last = name("lastName");
  const key = form.get("accessKey");
  if (![first, last].every((value) => /^[\p{L}\p{M} .’'-]{2,60}$/u.test(value) && /\p{L}/u.test(value)))
    return null;
  if (
    typeof key !== "string" ||
    key.length < 24 ||
    key.length > 128 ||
    key.trim() !== key ||
    /[\p{C}]/u.test(key)
  )
    return null;
  return { first, last, key };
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

// Read only the original Supabase recovery token, never follow a submitted URL.
export function recoveryInput(raw, origin, email) {
  if (typeof raw !== "string" || raw.length > 8192) return null;
  const text = raw
    .trim()
    .replace(/[\u200b\u200e\u200f\ufeff]/gu, "")
    .replace(/&amp;/gi, "&");
  if (/^\d{6,10}$/.test(text)) return { type: "recovery", email, token: text };
  try {
    let link = new URL(text);
    // Gmail may wrap the original URL. Decode it locally without fetching either URL.
    if (link.origin === "https://www.google.com" && link.pathname === "/url") {
      link = new URL(link.searchParams.get("q") || link.searchParams.get("url") || "");
    }
    if (
      link.origin !== new URL(origin).origin ||
      link.protocol !== "https:" ||
      link.username ||
      link.password ||
      link.pathname !== "/auth/v1/verify" ||
      link.searchParams.getAll("token").length !== 1 ||
      link.searchParams.getAll("type").length !== 1 ||
      link.searchParams.get("type") !== "recovery"
    )
      return null;
    const hash = link.searchParams.get("token");
    if (!hash || !/^[a-zA-Z0-9_-]{32,256}$/.test(hash)) return null;
    return { type: "recovery", token_hash: hash };
  } catch {
    return null;
  }
}
