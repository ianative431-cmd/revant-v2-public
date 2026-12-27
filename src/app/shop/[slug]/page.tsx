import { startConversationWithShop } from "@/app/messages/actions";
import { getCurrentUser } from "@/server/auth/session";
import OfficialBadge from "@/components/OfficialBadge";
import {officialTier} from "@/server/official";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import SiteHeader from "@/components/layout/SiteHeader";
import BottomNav from "@/components/layout/BottomNav";
import ProductCard from "@/components/products/ProductCard";
import { getShopTypeLabel } from "@/content/shops/shop-type-labels";
import { getPaletteById } from "@/content/shops/color-palettes";
import type { CSSProperties } from "react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getActiveProductsForShop } from "@/server/products/products";
import {
  normalizeShopPhone,
  normalizeShopSocialUrl,
} from "@/lib/shop-contact.mjs";
import { formatShopLocation } from "@/lib/shop-location.mjs";
import { resolveShopBySlug } from "@/server/shops/shops";

type Props = { params: Promise<{ slug: string }> };

const SOCIAL_NETWORKS = [
  { key: "instagram", label: "Instagram" },
  { key: "tiktok", label: "TikTok" },
  { key: "snapchat", label: "Snapchat" },
] as const;

function safeImageUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const image = new URL(value);
    const configuredStorage = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!configuredStorage) return null;
    const storage = new URL(configuredStorage);
    const allowedPath = "/storage/v1/object/public/shop-media/";
    if (
      image.protocol !== "https:" ||
      image.origin !== storage.origin ||
      image.username ||
      image.password ||
      !image.pathname.startsWith(allowedPath)
    ) return null;
    return image.toString();
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  try {
    const supabase = await createSupabaseServerClient();
    const result = await resolveShopBySlug(supabase, slug);
    if (result.kind !== "found") return { title: "Boutique — Revant" };

    const image = safeImageUrl(result.shop.banner_url) ?? safeImageUrl(result.shop.logo_url);
    return {
      title: result.shop.name + " — Revant",
      description: result.shop.description ?? "Découvrez les produits de " + result.shop.name + " sur Revant.",
      openGraph: {
        title: result.shop.name + " — Revant",
        description: result.shop.description ?? undefined,
        images: image ? [image] : [],
      },
    };
  } catch {
    return { title: "Boutique — Revant" };
  }
}

export default async function ShopPublicPage({ params }: Props) {
  const { slug } = await params;
  const supabase = await createSupabaseServerClient();
  const result = await resolveShopBySlug(supabase, slug);

  if (result.kind === "not_found") notFound();
  if (result.kind === "redirect") permanentRedirect(`/shop/${result.toSlug}`);

  const { shop } = result;
  const tier = (await officialTier("shop_id",shop.id)) ?? (shop.is_pro ? "pro" : "simple");
  const isDefaultType = !shop.is_restaurant && !shop.is_pro && !shop.is_premium;
  const typeLabel = isDefaultType || shop.is_premium ? null : getShopTypeLabel(shop);
  const [products, certificationResult, visitor] = await Promise.all([
    getActiveProductsForShop(supabase, shop.id),
    supabase.from("certifications").select("id").eq("shop_id", shop.id).eq("type", "shop").eq("status", "approved").limit(1).maybeSingle(),
    getCurrentUser(),
  ]);
  const isCertified = Boolean(certificationResult.data?.id);
  const bannerUrl = safeImageUrl(shop.banner_url) ?? safeImageUrl(shop.background_image_url);
  const logoUrl = safeImageUrl(shop.logo_url);
  const defaultCallingCode = shop.country_code === "NE" ? "227" : null;
  const phone = normalizeShopPhone(shop.phone, defaultCallingCode) ?? null;
  const whatsapp = shop.whatsapp?.trim()
    ? normalizeShopPhone(shop.whatsapp, defaultCallingCode) ?? null
    : phone;
  const whatsappDigits = whatsapp?.replace(/\D/g, "");
  const savedPalette = shop.background_color ? getPaletteById(shop.background_color) : undefined;
  const customShopColor = shop.background_color && /^#[0-9a-fA-F]{6}$/.test(shop.background_color)
    ? shop.background_color
    : null;
  const shopColor = customShopColor ?? savedPalette?.colors[2] ?? "var(--brand-accent)";
  const shopAccent = savedPalette?.colors[1] ?? shopColor;
  const shopAccentHover = savedPalette?.colors[2] ?? customShopColor ?? shopAccent;
  const socials = SOCIAL_NETWORKS.flatMap((network) => {
    const value = shop[network.key];
    const href = normalizeShopSocialUrl(value, network.key) ?? null;
    return href ? [{ label: network.label, href }] : [];
  });
  const location = formatShopLocation(shop.city, shop.country_code);

  return (
    <div className="min-h-screen bg-[var(--brand-bg)] pb-24 text-[var(--brand-text)]">
      <SiteHeader />
      <main
        className="revant-storefront mx-auto w-full max-w-7xl px-4 pb-10 pt-3 sm:px-6 sm:pt-5 lg:px-8"
        style={savedPalette || customShopColor ? ({
          "--brand-accent": shopAccent,
          "--brand-accent-hover": shopAccentHover,
          "--brand-accent-text": shopAccent,
        } as CSSProperties & Record<"--brand-accent" | "--brand-accent-hover" | "--brand-accent-text", string>) : undefined}
      >
        <nav aria-label="Fil d’Ariane" className="mb-4 flex flex-wrap items-center gap-2 text-xs text-[var(--brand-muted)]">
          <Link href="/" className="transition hover:text-[var(--brand-accent)]">Accueil</Link>
          <span aria-hidden="true">/</span>
          <Link href="/boutiques" className="transition hover:text-[var(--brand-accent)]">Boutiques</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page" className="max-w-[55vw] truncate font-semibold text-[var(--brand-text)]">{shop.name}</span>
        </nav>

        <section id="accueil" aria-labelledby="shop-title" className="revant-storefront__hero">
          <div
            role={bannerUrl ? "img" : undefined}
            aria-label={bannerUrl ? `Bannière de ${shop.name}` : undefined}
            className="revant-storefront__banner relative h-44 overflow-hidden rounded-[24px] border border-white/10 bg-cover bg-center shadow-lg sm:h-60 sm:rounded-[30px] lg:h-72"
            style={{
              backgroundColor: shopColor,
              backgroundImage: bannerUrl
                ? `linear-gradient(100deg, rgba(20,29,38,.62), rgba(20,29,38,.08)), url("${bannerUrl}")`
                : "linear-gradient(115deg, var(--brand-accent), #FF914D 58%, #F8F5EF)",
            }}
          >
            {!bannerUrl && (
              <div aria-hidden="true" className="absolute inset-0 flex items-center justify-center text-7xl font-black text-white/20 sm:text-8xl">
                {shop.name.slice(0, 1).toLocaleUpperCase("fr")}
              </div>
            )}
            <div className="absolute inset-x-4 top-4 flex items-start justify-between gap-3 sm:inset-x-7 sm:top-6">
              <span className="rounded-full border border-white/30 bg-black/20 px-3 py-1.5 text-[9px] font-extrabold uppercase tracking-[0.2em] text-white backdrop-blur-md">
                Vitrine officielle Revant
              </span>
              {shop.is_premium && (
                <span className="rounded-full border border-amber-100/60 bg-amber-100 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wide text-amber-900 shadow-sm">
                  Premium
                </span>
              )}
            </div>
          </div>

          <div className="revant-storefront__identity relative pt-14 sm:pt-20">
            <div
              role={logoUrl ? "img" : undefined}
              aria-label={logoUrl ? `Logo de ${shop.name}` : undefined}
              className="absolute -top-11 left-4 flex h-[88px] w-[88px] items-center justify-center overflow-hidden rounded-[22px] border-[5px] border-[var(--brand-surface)] bg-contain bg-center bg-no-repeat p-1 text-3xl font-black text-white shadow-xl sm:left-8 sm:h-28 sm:w-28 sm:rounded-[26px]"
              style={{
                backgroundColor: shopColor,
                backgroundImage: logoUrl ? `url("${logoUrl}")` : undefined,
              }}
            >
              {!logoUrl && shop.name.slice(0, 1).toLocaleUpperCase("fr")}
            </div>

            <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
              <div className="min-w-0">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <h1 id="shop-title" className="text-2xl font-black tracking-tight sm:text-3xl">{shop.name}<OfficialBadge tier={tier}/></h1>
                  {typeLabel && (!shop.is_pro || !tier || shop.is_restaurant) && (
                    <span className="rounded-full bg-[var(--brand-bg)] px-3 py-1 text-[10px] font-bold text-[var(--brand-muted)]">{typeLabel}</span>
                  )}
                  {isCertified && <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-600 px-3 py-1 text-[11px] font-bold text-white">✓ Boutique vérifiée</span>}
                </div>
                {location && (
                  <p className="mb-3 flex items-center gap-1.5 text-xs font-medium text-[var(--brand-muted)]">
                    <span aria-hidden="true">⌖</span>{location}
                  </p>
                )}
                {shop.description && (
                  <p className="max-w-3xl whitespace-pre-line text-sm leading-7 text-[var(--brand-muted)]">{shop.description}</p>
                )}
              </div>
              <div className="flex w-full shrink-0 flex-col gap-2 sm:flex-row sm:flex-wrap lg:w-auto lg:max-w-[54%] lg:justify-end">
                <a href="#produits" className="inline-flex min-h-11 items-center justify-center rounded-full bg-[var(--brand-accent)] px-5 py-3 text-xs font-extrabold text-white shadow-sm transition hover:brightness-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-accent)]">
                  Découvrir les produits
                </a>
                {visitor?.id !== shop.owner_id && <form action={startConversationWithShop}>
                  <input type="hidden" name="shopId" value={shop.id} />
                  <button type="submit" className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[var(--brand-accent)] px-5 py-3 text-xs font-extrabold text-[var(--brand-text)] transition hover:text-[var(--brand-accent)]">
                    Écrire au vendeur
                  </button>
                </form>}
                {(phone||whatsappDigits||socials.length>0) && <a href="#contact" className="inline-flex min-h-11 items-center justify-center rounded-full border border-[var(--brand-border)] bg-[var(--brand-surface)] px-5 py-3 text-xs font-bold text-[var(--brand-text)] transition hover:border-[var(--brand-accent)] hover:text-[var(--brand-accent)]">
                  Contacter la boutique
                </a>}
              </div>
            </div>
          </div>
        </section>

        <nav aria-label="Navigation de la boutique" className="revant-storefront__nav mt-4 flex items-center gap-1 overflow-x-auto rounded-full border border-[var(--brand-border)] bg-[var(--brand-surface)] p-1.5 shadow-sm [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <a href="#accueil" className="shrink-0 rounded-full bg-[var(--brand-accent)] px-4 py-2.5 text-[11px] font-extrabold text-white">Accueil boutique</a>
          <a href="#produits" className="shrink-0 rounded-full px-4 py-2.5 text-[11px] font-bold text-[var(--brand-muted)] transition hover:bg-[var(--brand-bg)] hover:text-[var(--brand-text)]">Produits ({products.length})</a>
          <a href="#contact" className="shrink-0 rounded-full px-4 py-2.5 text-[11px] font-bold text-[var(--brand-muted)] transition hover:bg-[var(--brand-bg)] hover:text-[var(--brand-text)]">Contact & réseaux</a>
        </nav>

        <section id="produits" aria-labelledby="products-title" className="revant-storefront__products mt-8 scroll-mt-24">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[9px] font-extrabold uppercase tracking-[0.22em] text-[var(--brand-accent)]">La sélection de la boutique</p>
              <h2 id="products-title" className="mt-1 text-xl font-black tracking-tight sm:text-2xl">Les produits</h2>
              <p className="mt-1 text-xs text-[var(--brand-muted)]">{products.length} article{products.length > 1 ? "s" : ""} publié{products.length > 1 ? "s" : ""}</p>
            </div>
            <Link href="/boutiques" className="rounded-full border border-[var(--brand-border)] px-4 py-2.5 text-[10px] font-bold text-[var(--brand-text)] transition hover:border-[var(--brand-accent)] hover:text-[var(--brand-accent)]">
              Explorer les boutiques <span aria-hidden="true">→</span>
            </Link>
          </div>

          {products.length === 0 ? (
            <div className="rounded-[22px] border border-dashed border-[var(--brand-border)] bg-[var(--brand-bg)] px-5 py-12 text-center">
              <div aria-hidden="true" className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--brand-surface)] text-2xl shadow-sm">◇</div>
              <h3 className="mt-4 text-base font-extrabold">La boutique prépare ses produits</h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[var(--brand-muted)]">Aucun produit n’est publié pour le moment. Reviens bientôt pour découvrir les nouveautés.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 xl:grid-cols-5">
              {products.map((product) => <ProductCard key={product.id} product={product} />)}
            </div>
          )}
        </section>

        <section id="contact" aria-labelledby="contact-title" className="revant-storefront__contact mt-8 scroll-mt-24">
          <div className="rounded-[26px] border border-[var(--brand-border)] bg-[var(--brand-surface)] p-5 shadow-sm sm:rounded-[30px] sm:p-7">
            <p className="text-[9px] font-extrabold uppercase tracking-[0.22em] text-[var(--brand-accent)]">Échangez avec le vendeur</p>
            <h2 id="contact-title" className="mt-1 text-xl font-black tracking-tight">Contact & réseaux</h2>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {phone && (
                <a href={`tel:${phone}`} className="flex min-h-12 items-center justify-between rounded-2xl border border-[var(--brand-border)] px-4 text-xs font-semibold transition hover:border-[var(--brand-accent)]">
                  <span>Téléphone</span><span className="text-[var(--brand-muted)]">{phone}</span>
                </a>
              )}
              {whatsappDigits && (
                <a href={`https://wa.me/${whatsappDigits}`} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center justify-between rounded-2xl border border-[var(--brand-border)] px-4 text-xs font-semibold transition hover:border-[#128C7E]">
                  <span>WhatsApp</span><span className="text-[#128C7E]">Contacter ↗</span>
                </a>
              )}
              {socials.map((social) => (
                <a key={social.label} href={social.href} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center justify-between rounded-2xl border border-[var(--brand-border)] px-4 text-xs font-semibold transition hover:border-[var(--brand-accent)]">
                  <span>{social.label}</span><span className="text-[var(--brand-muted)]">Ouvrir ↗</span>
                </a>
              ))}
              {!phone && !whatsappDigits && socials.length === 0 && (
                <p className="rounded-2xl bg-[var(--brand-bg)] px-4 py-5 text-xs leading-6 text-[var(--brand-muted)]">Aucun moyen de contact public n’a été renseigné pour cette boutique.</p>
              )}
            </div>
          </div>
        </section>
      </main>
      <BottomNav />
    </div>
  );
}
