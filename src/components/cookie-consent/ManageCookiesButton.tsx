"use client";
import { useRegion } from "@/components/region/RegionalProvider";

export default function ManageCookiesButton() {
  const { t } = useRegion();
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new CustomEvent("revant:open-cookie-prefs"))}
      className="underline"
    >
      {t("Gérer mes cookies")}
    </button>
  );
}
