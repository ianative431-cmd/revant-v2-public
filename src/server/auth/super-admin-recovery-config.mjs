/** @param {string | undefined} value */
export function parseRecoveryDigest(value) {
  const digest = value?.trim() ?? "";
  return /^[a-f0-9]{64}$/i.test(digest) ? digest.toLowerCase() : null;
}
