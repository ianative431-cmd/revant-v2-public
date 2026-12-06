// The marker contains only a deadline, never a code, token or user data.
// Persist across WebView recreation; consume once before exchanging PKCE.
const KEY = "revant:native-oauth-pending";
const TTL = 15 * 60 * 1000;

export function createNativeOAuthFlow(getStorage, now = Date.now) {
  let fallback = null;
  function clear() {
    fallback = null;
    try { getStorage().removeItem(KEY); } catch {}
  }
  return {
    begin() {
      fallback = now() + TTL;
      try { getStorage().setItem(KEY, String(fallback)); } catch {}
    },
    clear,
    claim() {
      let deadline = fallback;
      try {
        const value = getStorage().getItem(KEY);
        deadline = value === null ? null : Number(value);
      } catch {}
      clear();
      return typeof deadline === "number" && Number.isFinite(deadline) &&
        deadline > now() && deadline <= now() + TTL;
    },
  };
}
export const nativeOAuthFlow = createNativeOAuthFlow(() => globalThis.localStorage);
