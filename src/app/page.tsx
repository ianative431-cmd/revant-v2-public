import {Suspense} from "react";
import Spotlights from "@/components/studio/Spotlights";
import {homeBanner,bannerKey} from "@/lib/home-banner";
import { Translated } from "@/components/region/RegionalProvider";
import Image from "next/image";
import CatalogBrowser from "@/components/home/CatalogBrowser";
import { catalogOptions, catalogParams } from "@/lib/catalog-options.mjs";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/server/auth/session";
import { getActiveProducts } from "@/server/products/products";
import { getActiveCategories, type Category } from "@/server/catalog/categories";
import { resolveCatalogCategoryFilter } from "@/lib/catalog-category-filter.mjs";
import type { Product } from "@/types/product";
import BottomNav from "@/components/layout/BottomNav";
import HomeHeader from "@/components/home/HomeHeader";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Home({ searchParams }: Props) {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(await searchParams)) {
    if (typeof value === "string") params.set(name, value);
  }
  const options = catalogOptions(params);
  const filterQuery = catalogParams(options).toString();
  const term = params.get("q")?.trim().slice(0, 120) ?? "";
  const categorySlug = params.get("categorie")?.trim() ?? "";
  const browse = params.get("vue") === "catalogue";
  const productQuery = { ...options, limit: 24, searchTerm: term || undefined };

  const userPromise = getCurrentUser();
  let categories: Category[] = [];

  let products: Product[] = [];

  let banner=homeBanner(null);
  let productsUnavailable = false;

  try {
    const supabase = await createSupabaseServerClient();

    const [catalog, initial, selection] = await Promise.all([
      getActiveCategories(supabase)
        .then((rows) => ({ rows, failed: false }))
        .catch(() => ({ rows: [], failed: true })),
      categorySlug ? null : getActiveProducts(supabase, productQuery),
      Promise.resolve(supabase.from("system_settings").select("value").eq("key",bannerKey).eq("is_public",true).maybeSingle()).catch(()=>null),
    ]);
    banner=homeBanner(selection?.data?.value);
    categories = catalog.rows;
    const filter = resolveCatalogCategoryFilter(categorySlug, categories, catalog.failed);
    if (catalog.failed && categorySlug && !filter) throw new Error("Catégories indisponibles");
    products = initial ?? (filter ? await getActiveProducts(supabase, { ...filter, ...productQuery }) : []);
  } catch {
    productsUnavailable = true;
  }

  const user = await userPromise;
  const meta = (user?.user_metadata ?? {}) as Record<string, unknown>;
  const rawName = [meta.full_name, meta.name, meta.first_name, meta.display_name].find(
    (value): value is string => typeof value === "string" && value.trim().length > 0,
  );
  const displayName = rawName ? rawName.trim().split(/\s+/)[0] : null;

  const avatar =
    typeof meta.avatar_url === "string" &&
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    meta.avatar_url.startsWith(
      process.env.NEXT_PUBLIC_SUPABASE_URL + "/storage/v1/object/public/avatars/" + user?.id + "/",
    )
      ? meta.avatar_url
      : undefined;
  return (
    <div className="market-catalog">
      <main id="produits" className="market-content">
        <CatalogBrowser
          products={products}
          categories={categories.map(({ id, slug, name }) => ({ id, slug, name }))}
          categorySlug={categorySlug}
          term={term}
          filterQuery={filterQuery}
          browse={browse}
          productsUnavailable={productsUnavailable}
          header={<HomeHeader avatar={avatar} displayName={displayName} signedIn={Boolean(user)} />}
          hero={
            <><section className="market-hero">
              <Image src={banner.src} alt="" fill unoptimized preload />
              {banner.id!=="mode" && <span aria-hidden style={{position:"absolute",inset:0,zIndex:-1,background:"linear-gradient(90deg,#000c,#0009 54%,transparent 85%)"}}/>}
              <h1>
                <Translated>Donne une</Translated>
                <br />
                <Translated>seconde vie</Translated>
                <br /><Translated>à </Translated><em><Translated>ton style.</Translated></em>
              </h1>
              <Link href="/vendre" prefetch={false}>
                <Translated>Vendre</Translated> <ArrowUpRight size={18} aria-hidden />
              </Link>
            </section><Suspense fallback={null}><Spotlights/></Suspense></>
          }
        />
      </main>
      <BottomNav />
    </div>
  );
}
