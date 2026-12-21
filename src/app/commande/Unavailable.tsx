import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { getTranslator } from "@/server/region";

export default async function Unavailable() {
  const { t } = await getTranslator();
  return (
    <main className="mx-auto flex min-h-[65vh] max-w-md flex-col items-center justify-center gap-5 px-6 text-center">
      <ShoppingBag aria-hidden size={34} />
      <h1 className="text-xl font-bold">{t("Cette sélection n’est plus disponible.")}</h1>
      <Link className="market-cta" href="/panier">{t("Corriger le panier")}</Link>
      <Link className="underline" href="/#produits">{t("Découvrir les articles")}</Link>
    </main>
  );
}
