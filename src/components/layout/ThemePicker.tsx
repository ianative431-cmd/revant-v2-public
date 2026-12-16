"use client";

import { Check, MonitorSmartphone, Moon, Sun } from "lucide-react";
import { useState } from "react";
import { useThemeAttribute } from "./useThemeAttribute";
import { DISPLAY_MODE_COOKIE, isDisplayMode, type DisplayMode } from "@/content/theme/display-mode";

const modes = [
  { id: "light", title: "Clair", Icon: Sun },
  { id: "dark", title: "Sombre", Icon: Moon },
  { id: "system", title: "Auto", Icon: MonitorSmartphone },
] as const;

function applyMode(mode: DisplayMode) {
  document.documentElement.setAttribute("data-theme-mode", mode);
  const entry = DISPLAY_MODE_COOKIE + "=" + mode;
  try {
    document.cookie = entry + "; Path=/; Max-Age=31536000; SameSite=Lax";
    return document.cookie.split("; ").includes(entry);
  } catch {
    return false;
  }
}

export default function ThemePicker({ current }: { current: DisplayMode }) {
  const active = useThemeAttribute("data-theme-mode", current, isDisplayMode);
  const [saved, setSaved] = useState(true);
  function select(mode: DisplayMode) {
    setSaved(applyMode(mode));
  }
  return (
    <fieldset className="min-w-0">
      <legend className="mb-3 text-base font-bold">Mode d’affichage</legend>
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        {modes.map(({ id, title, Icon }) => (
          <label key={id} className="mode-option">
            <input
              className="sr-only"
              type="radio"
              name="display-mode"
              value={id}
              checked={id === active}
              onChange={() => select(id)}
            />
            <span className="mode-sample" data-mode={id} aria-hidden="true">
              <span className="mode-ui">
                <i />
                <i />
                <i />
                <i />
                <i />
              </span>
              {id === active && <Check size={18} strokeWidth={3} />}
            </span>
            <span className="flex items-center justify-center gap-1 text-xs font-semibold sm:text-sm">
              <Icon size={15} aria-hidden />
              {title}
            </span>
          </label>
        ))}
      </div>
      <p className="mt-4 text-sm text-brand-muted" role="status">
        {!saved
          ? "Choix temporaire. Autorise les cookies pour le conserver."
          : active === "system"
            ? "Le thème suit les réglages de ton appareil."
            : active === "light"
              ? "Le mode clair reste actif sur cet appareil."
              : "Le mode sombre reste actif sur cet appareil."}
      </p>
    </fieldset>
  );
}
