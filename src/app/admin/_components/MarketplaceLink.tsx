import { ArrowUpRight } from "lucide-react";

export default function MarketplaceLink({ type, reference }: { type: "shop" | "produit"; reference: string }) {
  const site = process.env.NEXT_PUBLIC_MARKETPLACE_URL || "https://revant-v2-ui-premium.onrender.com";
  const href = new URL("/" + type + "/" + encodeURIComponent(reference), site);
  return (
    <a href={href.href} target="_blank" rel="noopener noreferrer">
      {type === "shop" ? "Voir la boutique" : "Voir le produit"} <ArrowUpRight size={15} aria-hidden />
    </a>
  );
}
