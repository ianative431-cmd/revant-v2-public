"use client";

import { useCallback, useSyncExternalStore } from "react";

// Keep the controls in sync with the current document even after a cached navigation.
export function useThemeAttribute<T extends string>(
  attribute: string,
  initial: T,
  valid: (value: string | null) => value is T,
) {
  const subscribe = useCallback(
    (notify: () => void) => {
      const observer = new MutationObserver(notify);
      observer.observe(document.documentElement, { attributes: true, attributeFilter: [attribute] });
      return () => observer.disconnect();
    },
    [attribute],
  );
  return useSyncExternalStore(
    subscribe,
    () => {
      const value = document.documentElement.getAttribute(attribute);
      return valid(value) ? value : initial;
    },
    () => initial,
  );
}
