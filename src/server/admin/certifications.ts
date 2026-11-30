import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type CertificationShopRecord = {
  id: string;
  name: string;
  slug: string;
  ownerId: string;
  ownerName: string | null;
  status: string;
  isPro: boolean;
  isPremium: boolean;
  isRestaurant: boolean;
  city: string | null;
  countryCode: string;
  createdAt: string;
  kycStatus: string;
  certificationStatus: string | null;
  certificationReviewedAt: string | null;
};

export async function getCertificationManagementData(): Promise<CertificationShopRecord[]> {
  const admin = createSupabaseAdminClient();
  const { data: shops, error: shopsError } = await admin
    .from("shops")
    .select("id,name,slug,owner_id,status,is_pro,is_premium,is_restaurant,city,country_code,created_at")
    .order("created_at", { ascending: false });

  if (shopsError) throw new Error("Impossible de charger les boutiques pour la certification.");
  if (!shops?.length) return [];

  const ownerIds = [...new Set(shops.map((shop) => shop.owner_id))];
  const shopIds = shops.map((shop) => shop.id);
  const [{ data: kycRows, error: kycError }, { data: profiles, error: profilesError }, { data: certifications, error: certificationsError }] = await Promise.all([
    admin.from("kyc_profiles").select("user_id,status").in("user_id", ownerIds),
    admin.from("profiles").select("id,display_name").in("id", ownerIds),
    admin.from("certifications").select("shop_id,status,reviewed_at").eq("type", "shop").in("shop_id", shopIds),
  ]);

  if (kycError || profilesError || certificationsError) {
    throw new Error("Impossible de charger les dossiers de certification.");
  }

  const kycByOwner = new Map((kycRows ?? []).map((row) => [row.user_id, row.status]));
  const nameByOwner = new Map((profiles ?? []).map((profile) => [profile.id, profile.display_name]));
  const certificationByShop = new Map((certifications ?? []).map((item) => [item.shop_id, item]));

  return shops.map((shop) => {
    const certification = certificationByShop.get(shop.id);
    return {
      id: shop.id,
      name: shop.name,
      slug: shop.slug,
      ownerId: shop.owner_id,
      ownerName: nameByOwner.get(shop.owner_id) ?? null,
      status: shop.status,
      isPro: shop.is_pro,
      isPremium: shop.is_premium,
      isRestaurant: shop.is_restaurant,
      city: shop.city,
      countryCode: shop.country_code,
      createdAt: shop.created_at,
      kycStatus: kycByOwner.get(shop.owner_id) ?? "not_started",
      certificationStatus: certification?.status ?? null,
      certificationReviewedAt: certification?.reviewed_at ?? null,
    };
  });
}
