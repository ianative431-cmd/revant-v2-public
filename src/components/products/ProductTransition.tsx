"use client";
import { useRegion } from "@/components/region/RegionalProvider";

import {
  createContext,
  startTransition,
  useCallback,
  useContext,
  useOptimistic,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import type { Product } from "@/types/product";
import { ArrowLeft } from "lucide-react";
import ProductDetailReference from "./ProductDetailReference";
import { ProductChoiceContext, type ProductChoice } from "./ProductChoice";

type Request = { product: Product; thumbnail: string };
const DismissContext = createContext<(() => void) | null>(null);
export const useDismissProduct = () => useContext(DismissContext);
const OpenContext = createContext<((request: Request) => void) | null>(null);
export const useOpenProduct = () => useContext(OpenContext);

// Keep the feed mounted while Next fetches the authoritative product and seller.
// React drops the optimistic view on commit, cancellation or a superseding navigation.
export default function ProductTransition({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const scroll = useRef<{ href: string; top: number } | null>(null);
  const [pending, show] = useOptimistic<Request | null>(null);
  const [choice, setChoice] = useState<ProductChoice | null>(null);
  useLayoutEffect(() => {
    if (pending || !scroll.current) return;
    if (path === scroll.current.href) window.scrollTo({ top: scroll.current.top, behavior: "instant" });
    scroll.current = null;
  }, [pending, path]);
  const open = useCallback(
    (request: Request) => {
      const href = "/produit/" + request.product.id;
      scroll.current = { href, top: 0 };
      setChoice({ id: request.product.id, thumbnail: request.thumbnail, size: "", quantity: 1, index: 0 });
      startTransition(() => {
        show(request);
        router.push(href, { scroll: false });
      });
    },
    [router, show],
  );
  function dismiss() {
    scroll.current = null;
    setChoice(null);
    show(null);
  }
  function cancel() {
    startTransition(() => {
      dismiss();
      router.replace(location.pathname + location.search + location.hash, { scroll: false });
    });
  }
  return (
    <OpenContext.Provider value={open}>
      <ProductChoiceContext.Provider value={{ choice, setChoice }}>
        <DismissContext.Provider value={pending ? dismiss : null}>{children}</DismissContext.Provider>
        {pending && (
          <Preview
            key={pending.product.id}
            product={pending.product}
            cancel={cancel}
            onScroll={(top) => {
              if (scroll.current) scroll.current.top = top;
            }}
          />
        )}
      </ProductChoiceContext.Provider>
    </OpenContext.Provider>
  );
}

function Preview({
  product,
  cancel,
  onScroll,
}: {
  product: Product;
  cancel: () => void;
  onScroll: (top: number) => void;
}) {
  const { t } = useRegion();
  const sizes = product.product_type === "clothing" ? product.size_stock : {};
  return (
    <section
      data-product-preview=""
      onScroll={(e) => onScroll(e.currentTarget.scrollTop)}
      aria-label={product.name}
      aria-busy="true"
      onKeyDown={(e) => {
        if (e.key === "Escape") cancel();
      }}
    >
      <div className="relative mx-auto max-w-[560px]">
        <button
          type="button"
          className="absolute left-3 top-[calc(env(safe-area-inset-top,0px)+18px)] z-10 flex h-11 w-11 items-center justify-center rounded-full border border-brand-border bg-brand-surface/90 shadow-md"
          aria-label={t("Retour à la page précédente")}
          onClick={cancel}
        >
          <ArrowLeft size={19} aria-hidden />
        </button>
        <ProductDetailReference
          preview
          product={{
            id: product.id,
            shopId: product.shop_id,
            shopName: null,
            name: product.name,
            price: product.base_price,
            currency: product.currency,
            description: product.description,
            stockQuantity: product.stock_quantity,
            categoryName: product.categoryName,
            perfumeVolumeMl: product.product_type === "perfume" ? product.perfume_volume_ml : null,
          }}
          images={product.images}
          sizeStock={sizes}
          outOfStock={
            product.stock_quantity <= 0 ||
            (Object.keys(sizes).length > 0 && !Object.values(sizes).some((n) => n > 0))
          }
          isOwner={false}
        />
      </div>
    </section>
  );
}
