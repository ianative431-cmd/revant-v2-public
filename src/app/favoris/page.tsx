import { Translated } from "@/components/region/RegionalProvider";
import BottomNav from "@/components/layout/BottomNav";
import FavoriteProducts from "./FavoriteProducts";

export default function FavoritesPage() {
  return (
    <div className="market-catalog">
      <main className="market-content">
        <h1 className="text-2xl font-bold tracking-tight"><Translated>Mes favoris</Translated></h1>
        <p className="mb-5 mt-1 text-sm text-brand-muted"><Translated>Enregistrés sur cet appareil</Translated></p>
        <FavoriteProducts />
      </main>
      <BottomNav />
    </div>
  );
}
