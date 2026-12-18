"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import {
  floatingCurrency,
  validRates,
  parseRegion,
  readRegionCookie,
  regionalPrices,
  REGION_COOKIE,
} from "../../../public/offline/region.js";
import { translator } from "../../../public/offline/translations.js";
import { useRates } from "./useRates";

type Region = ReturnType<typeof parseRegion>;
function regionalDisplay(region: Region, rates: ReturnType<typeof validRates>, loading: boolean) {
  const prices = regionalPrices(region, rates);
  const t = translator(region.language);
  return { ...region, ...prices, rates, loading, t };
}
type Context = ReturnType<typeof regionalDisplay> & {
  update: (changes: Partial<Region>) => void;
  saved: boolean | null;
};
const RegionalContext = createContext<Context | null>(null);

export default function RegionalProvider({ initial, children }: { initial: Region; children: ReactNode }) {
  const [region, setRegion] = useState(initial);
  const [saved, setSaved] = useState<boolean | null>(null);
  const { rates, loading } = useRates(floatingCurrency(region.currency));
  const value = useMemo(() => {
    function update(changes: Partial<Region>) {
      const { language, country, currency } = { ...region, ...changes };
      const next = parseRegion([language, country, currency].join("."));
      const raw = [next.language, next.country, next.currency].join(".");
      document.documentElement.lang = next.language;
      setRegion(next);
      try {
        document.cookie = REGION_COOKIE + "=" + raw + "; Path=/; Max-Age=31536000; SameSite=Lax";
        setSaved(readRegionCookie(document.cookie) === raw);
      } catch {
        setSaved(false);
      }
    }
    return { ...regionalDisplay(region, rates, loading), saved, update };
  }, [region, saved, rates, loading]);
  return <RegionalContext.Provider value={value}>{children}</RegionalContext.Provider>;
}

export function useRegion() {
  const context = useContext(RegionalContext);
  if (!context) throw new Error("RegionalProvider missing");
  return context;
}

export function Translated({ children }: { children: string }) {
  return useRegion().t(children);
}

export function Price({
  amount,
  currency,
  checkout = false,
}: {
  amount: number;
  currency: string;
  checkout?: boolean;
}) {
  const { estimate, original } = useRegion();
  const base = original(amount, currency);
  const converted = estimate(amount, currency);
  if (!converted) return base;
  return (
    <>
      {checkout ? base : converted}
      <span className="block text-xs font-medium text-brand-muted">{checkout ? converted : base}</span>
    </>
  );
}
