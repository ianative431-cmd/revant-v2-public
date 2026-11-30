"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

type Appearance = "dark" | "light";
const STORAGE_KEY = "revant-super-admin-appearance-v1";

export default function SuperAdminThemeToggle({ compact = false }: { compact?: boolean }) {
  const [appearance, setAppearance] = useState<Appearance>("dark");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      const next: Appearance = saved === "light" ? "light" : "dark";
      setAppearance(next);
      document.documentElement.dataset.superAdminMode = next;
    } catch {
      document.documentElement.dataset.superAdminMode = "dark";
    }
  }, []);

  function toggleAppearance() {
    const next: Appearance = appearance === "dark" ? "light" : "dark";
    setAppearance(next);
    document.documentElement.dataset.superAdminMode = next;
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Keep the current page responsive when browser storage is unavailable.
    }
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
      className={compact
        ? "sa-theme-toggle sa-theme-toggle-compact"
        : "sa-theme-toggle"}
    >
      <Icon size={16} strokeWidth={2.1} />
      {!compact && <span>{appearance === "dark" ? "Mode clair" : "Mode sombre"}</span>}
    </button>
  );
}
