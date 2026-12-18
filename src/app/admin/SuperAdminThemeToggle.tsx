"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

type Appearance = "dark" | "light";

function subscribe(fn: () => void) {
  window.addEventListener("studio-mode", fn);
  return () => window.removeEventListener("studio-mode", fn);
}
export default function SuperAdminThemeToggle({
  compact = false,
  initialAppearance = "dark",
}: {
  compact?: boolean;
  initialAppearance?: Appearance;
}) {
  const appearance = useSyncExternalStore(
    subscribe,
    () =>
      document.querySelector<HTMLElement>(".revant-super-admin-theme")?.dataset.superAdminMode ??
      initialAppearance,
    () => initialAppearance,
  );

  function toggleAppearance() {
    const next: Appearance = appearance === "dark" ? "light" : "dark";
    const root = document.querySelector<HTMLElement>(".revant-super-admin-theme");
    if (root) root.dataset.superAdminMode = next;
    window.dispatchEvent(new Event("studio-mode"));
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `revant-super-admin-appearance=${next}; Path=/admin; Max-Age=31536000; SameSite=Lax${secure}`;
  }

  const label = appearance === "dark" ? "Passer en mode clair" : "Passer en mode sombre";
  const Icon = appearance === "dark" ? Sun : Moon;

  return (
    <button
      type="button"
      onClick={toggleAppearance}
      aria-label={label}
      aria-pressed={appearance === "light"}
      title={label}
      className={compact ? "sa-theme-toggle sa-theme-toggle-compact" : "sa-theme-toggle"}
    >
      <Icon size={16} strokeWidth={2.1} />
      {!compact && <span>{appearance === "dark" ? "Mode clair" : "Mode sombre"}</span>}
    </button>
  );
}
