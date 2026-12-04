import type { Enums } from "@/types/database";

export type ProductStatus = Enums<"product_status">;

/**
 * Modèle réel (table products + product_images + categories, schéma
 * Supabase actuel) : plusieurs photos par produit (ordonnées), prix
 * avec devise explicite, catégorie reliée à une vraie table plutôt
 * qu'une chaîne libre. "sold" n'existe plus comme statut dédié — le
 * stock (stock_quantity = 0) indique un article épuisé.
 */
export type Product = {
  /** Revant ID stable de l'annonce. */
  id: string;
  shop_id: string;
  name: string;
  description: string | null;
  base_price: number;
  currency: string;
  stock_quantity: number;
  product_type: string;
  size_stock: Record<string, number>;
  perfume_volume_ml: number | null;
  status: ProductStatus;
  slug: string;
  category_id: string | null;
  categoryName: string | null;
  /** URLs publiques, dans l'ordre d'affichage (image principale en premier). */
  images: string[];
  /** Moyenne calculée uniquement sur les avis publiés. */
  ratingAverage?: number | null;
  /** Nombre d'avis publiés pour ce produit. */
  reviewCount?: number;
  created_at: string;
  updated_at: string;
};
