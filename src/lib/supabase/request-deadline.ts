import "server-only";

// Keep the caller's cancellation and the SDK's per-request timeout.
export function withDeadline(signal?: AbortSignal) {
  if (!signal) return {};
  const boundedFetch: typeof fetch = (input, init) => {
    const other = init?.signal ?? (input instanceof Request ? input.signal : undefined);
    return fetch(input, { ...init, signal: other ? AbortSignal.any([signal, other]) : signal });
  };
  return { global: { fetch: boundedFetch } };
}
