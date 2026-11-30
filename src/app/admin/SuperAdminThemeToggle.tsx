"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

type Appearance = "dark" | "light";

export default function SuperAdminThemeToggle({ compact = false }: { compact?: boolean }) {
  const [appearance, setAppearance] = useState<Appearance>("dark");

  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".revant-super-admin-theme");
    const saved: Appearance = root?.dataset.superAdminMode === "light" ? "light" : "dark";
    setAppearance(saved);
  }, []);

  function toggleAppearance() {
    const next: Appearance = appearance === "dark" ? "light" : "dark";
    const root = document.querySelector<HTMLElement>(".revant-super-admin-theme");
    if (root) root.dataset.superAdminMode = next;
    setAppearance(next);
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `revant-super-admin-appearance=${next}; Path=/admin; Max-Age=31536000; SameSite=Lax${secure}`;
  }

  const label = appearance === "dark" ? "Passer en mode clair" : "Passer en mode sombre";
  const Icon = appearance === "dark" ? Sun : Moon;

  return (
    <button type="button" onClick={toggleAppearance} aria-label={label}
      aria-pressed={appearance === "light"} title={label}
      className={compact ? "sa-theme-toggle sa-theme-toggle-compact" : "sa-theme-toggle"}>
      <Icon size={16} strokeWidth={2.1} />
      {!compact && <span>{appearance === "dark" ? "Mode clair" : "Mode sombre"}</span>}
    </button>
  );
}
