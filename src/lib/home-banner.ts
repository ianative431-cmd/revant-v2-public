export const bannerKey = "revant_home_banner";
export const banners = [
  { id: "mode", name: "Mode", src: "/images/hero/revant-mode.webp" },
  { id: "studio", name: "Studio 3D", src: "/images/hero/revant-studio.webp" },
  { id: "dunes", name: "Dunes", src: "/images/hero/accueil-dunes.jpg" },
];
export function homeBanner(value: unknown) {
  if (
    typeof value === "string" &&
    /^revant-banners\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\.webp$/.test(value) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL
  )
    return {
      id: value,
      name: "Photo personnalisée",
      src: process.env.NEXT_PUBLIC_SUPABASE_URL + "/storage/v1/object/public/shop-media/" + value,
    };
  return banners.find((b) => b.id === value) ?? banners[0];
}
