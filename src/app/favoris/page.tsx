import BottomNav from "@/components/layout/BottomNav";
import FavoriteProducts from "./FavoriteProducts";

export default function FavoritesPage() {
  return (
    <div className="market-catalog">
      <main className="market-content">
        <h1 className="text-2xl font-bold tracking-tight">Mes favoris</h1>
        <p className="mb-5 mt-1 text-sm text-brand-muted">Enregistrés sur cet appareil</p>
        <FavoriteProducts />
      </main>
      <BottomNav />
    </div>
  );
}
