"use client";
import { useRegion, Price } from "@/components/region/RegionalProvider";

import { checkoutRoute, isCheckoutProductId } from "@/lib/checkout-route.mjs";
import { stockLimit, stockProductIds } from "@/lib/cart-stock.mjs";
import { Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { safeProductImageUrl } from "@/lib/product-image";

type StockProduct = {
  id: string;
  stock_quantity: number;
  product_type: string;
  size_stock: Record<string, number>;
  base_price: number;
  currency: string;
};

type CartItem = {
  id: string;
  name: string;
  price: number;
  currency: string;
  image: string | null;
  shopId?: string;
  shopName?: string | null;
  variantLabel?: string | null;
  quantity?: number;
  limit?: number;
};

type CartGroup = { id: string; name: string; items: CartItem[] };
function cartLineKey(item: CartItem): string {
  return `${item.id}::${item.variantLabel?.trim() || ""}`;
}
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function normalizeItems(value: unknown): CartItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (item): item is CartItem =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof item.id === "string" &&
        typeof item.name === "string" &&
        typeof item.price === "number" &&
        Number.isFinite(item.price) &&
        item.price >= 0 &&
        typeof item.currency === "string",
    )
    .map((item) => ({
      ...item,
      id: item.id.trim().toLowerCase(),
      shopId: typeof item.shopId === "string" && UUID_PATTERN.test(item.shopId) ? item.shopId : undefined,
      shopName: typeof item.shopName === "string" ? item.shopName.slice(0, 100) : null,
      variantLabel:
        typeof item.variantLabel === "string" && item.variantLabel.trim()
          ? item.variantLabel.trim().slice(0, 50)
          : null,
      quantity: Math.max(1, Math.min(99, Math.floor(Number(item.quantity) || 1))),
    }));
}

function groupItems(items: CartItem[]): CartGroup[] {
  const groups = new Map<string, CartGroup>();
  for (const item of items) {
    // Older localStorage entries have no shop metadata; keep them separate rather than guessing.
    const key = item.shopId && isCheckoutProductId(item.id) ? `shop:${item.shopId}` : `unresolved:${item.id}`;
    const existing = groups.get(key);
    if (existing) {
      if (!existing.name && item.shopName) existing.name = item.shopName;
      existing.items.push(item);
    } else {
      groups.set(key, {
        id: key,
        name: item.shopName || "",
        items: [item],
      });
    }
  }
  return [...groups.values()];
}

function currencyTotals(items: CartItem[]): [string, number][] {
  const totals = new Map<string, number>();
  for (const item of items) {
    const currency = item.currency.trim() || "XOF";
    totals.set(currency, (totals.get(currency) ?? 0) + item.price * (item.quantity ?? 1));
  }
  return [...totals.entries()];
}

function subscribeToCart(refresh: () => void) {
  const sync = (event: StorageEvent) => {
    if (event.key === null || event.key === "revant-cart") refresh();
  };
  window.addEventListener("storage", sync);
  window.addEventListener("revant-cart-updated", refresh);
  return () => {
    window.removeEventListener("storage", sync);
    window.removeEventListener("revant-cart-updated", refresh);
  };
}

function cartSnapshot() {
  try {
    return localStorage.getItem("revant-cart") ?? "[]";
  } catch {
    return "";
  }
}

export default function CartPage() {
  const { t, money } = useRegion();
  const snapshot = useSyncExternalStore(subscribeToCart, cartSnapshot, () => null);
  const { items: savedItems, readError } = useMemo(() => {
    try {
      const value: unknown = JSON.parse(snapshot ?? "[]");
      return { items: normalizeItems(value), readError: !Array.isArray(value) };
    } catch {
      return { items: [], readError: true };
    }
  }, [snapshot]);
  const [warning, setWarning] = useState("");
  const [catalog, setCatalog] = useState<Record<string, StockProduct | null>>({});
  const items = savedItems.map((item) => {
    const latest = catalog[item.id];
    return latest && Number.isFinite(latest.base_price) && latest.currency
      ? { ...item, price: latest.base_price, currency: latest.currency }
      : item;
  });
  const pricesChanged = items.some((item, i) =>
    item.price !== savedItems[i].price || item.currency !== savedItems[i].currency
  );
  const [removed, setRemoved] = useState<{ item: CartItem; index: number } | null>(null);
  useEffect(() => {
    if (!removed) return;
    const timer = window.setTimeout(() => setRemoved(null), 6500);
    return () => window.clearTimeout(timer);
  }, [removed]);

  const lines = JSON.stringify(stockProductIds(savedItems));
  useEffect(() => {
    const controller = new AbortController();
    const check = async () => {
      const ids: string[] = JSON.parse(lines);
      const products: Record<string, StockProduct | null> = {};
      for (let i = 0; i < ids.length; i += 20) {
        const batch = ids.slice(i, i + 20);
        const params = new URLSearchParams();
        batch.forEach((id) => params.append("id", id));
        const result = await fetch("/api/products/stock?" + params, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!result.ok) throw new Error();
        const rows: StockProduct[] = await result.json();
        for (const id of batch) products[id] = rows.find((p) => p.id === id) ?? null;
      }
      if (!controller.signal.aborted) setCatalog(products);
    };
    let pending = false;
    const refreshStock = () => {
      if (pending || !navigator.onLine) return;
      pending = true;
      void check()
        .then(() => {
          if (!controller.signal.aborted)
            setWarning((prev) => (prev === "Stock à confirmer lors de la commande." ? "" : prev));
        })
        .catch(() => {
          if (!controller.signal.aborted) setWarning("Stock à confirmer lors de la commande.");
        })
        .finally(() => {
          pending = false;
        });
    };
    refreshStock();
    window.addEventListener("focus", refreshStock);
    window.addEventListener("online", refreshStock);
    return () => {
      controller.abort();
      window.removeEventListener("focus", refreshStock);
      window.removeEventListener("online", refreshStock);
    };
  }, [lines]);
  const limitFor = (item: CartItem) => {
    if (!isCheckoutProductId(item.id)) return 0;
    return Object.hasOwn(catalog, item.id)
      ? stockLimit(catalog[item.id], item.variantLabel)
      : item.limit ?? 99;
  };
  function save(next: CartItem[]) {
    try {
      localStorage.setItem("revant-cart", JSON.stringify(next));
    } catch {
      setWarning(t("Enregistrement du panier impossible."));
      return false;
    }

    window.dispatchEvent(new Event("revant-cart-updated"));
    return true;
  }

  function remove(key: string) {
    const index = items.findIndex((item) => cartLineKey(item) === key);
    if (index >= 0 && save(items.filter((_, i) => i !== index))) setRemoved({ item: items[index], index });
  }

  function undo() {
    if (!removed) return;
    if (!items.some((item) => cartLineKey(item) === cartLineKey(removed.item))) {
      const next = [...items];
      next.splice(removed.index, 0, removed.item);
      if (!save(next)) return;
    }
    setRemoved(null);
  }

  function updateQuantity(key: string, quantity: number) {
    const next = items.map((item) =>
      cartLineKey(item) === key
        ? { ...item, quantity: Math.max(1, Math.min(limitFor(item), Math.floor(quantity))) }
        : item,
    );
    save(next);
  }

  const groups = groupItems(items);

  const totalUnits = items.reduce((sum, item) => sum + (item.quantity ?? 1), 0);

  return (
    <main className="market-cart">
      <div className="market-cart-body">
        <header>
          <h1>{t("Mon panier")}</h1>
          {totalUnits > 0 && (
            <span>
              {totalUnits} {t(totalUnits > 1 ? "articles" : "article")}
            </span>
          )}
        </header>
        {removed && (
          <div role="status" className="market-undo">
            <span className="truncate">{removed.item.name} {t("retiré")}</span>
            <button onClick={undo}>{t("Annuler")}</button>
          </div>
        )}
        {pricesChanged && <p role="status">{t("Prix mis à jour par la boutique. Vérifie le sous-total.")}</p>}
        {warning && <p role="status">{t(warning)}</p>}
        {snapshot === null ? null : readError ? (
          <p role="alert">{t("Lecture du panier impossible sur cet appareil.")}</p>
        ) : items.length === 0 ? (
          <section className="market-empty">
            <ShoppingBag aria-hidden size={32} />
            <h2>{t("Ton panier est vide")}</h2>
            <p>{t("Choisis un article et touche « Ajouter au panier ».")}</p>
            <Link className="market-cta" href="/#produits">
              {t("Découvrir les articles")}
            </Link>
          </section>
        ) : (
          <div className="space-y-6">
            {groups.length > 1 && (
              <p className="text-sm text-brand-muted">
                {t("Passe une commande par boutique. Les autres articles restent dans le panier.")}
              </p>
            )}
            {groups.map((group) => {
              const totals = currencyTotals(group.items);
              const groupUnits = group.items.reduce((sum, item) => sum + (item.quantity ?? 1), 0);
              const shopScoped = group.items.every(
                (item) => Boolean(item.shopId) && item.shopId === group.items[0]?.shopId,
              );
              const unitsById = new Map<string, number>();
              for (const item of group.items) {
                unitsById.set(item.id, (unitsById.get(item.id) ?? 0) + (item.quantity ?? 1));
              }
              const invalidStock = group.items.some((item) =>
                (item.quantity ?? 1) > limitFor(item) ||
                (unitsById.get(item.id) ?? 0) > (catalog[item.id]?.stock_quantity ?? Infinity)
              );
              const canBatchCheckout = shopScoped && totals.length === 1 && group.items.length <= 20;
              const checkoutItems = group.items.map((item) => ({
                productId: item.id,
                quantity: item.quantity ?? 1,
                variantLabel: item.variantLabel ?? null,
              }));
              const checkoutHref = `/commande/panier?items=${encodeURIComponent(JSON.stringify(checkoutItems))}`;

              const dock = groups.length === 1 && canBatchCheckout && !invalidStock;
              return (
                <section key={group.id} className="market-cart-shop">
                  <h2>{group.name || t(shopScoped ? "Boutique" : "Boutique à confirmer")}</h2>
                  {group.items.map((item) => {
                    const key = cartLineKey(item);
                    const quantity = item.quantity ?? 1;
                    const limit = limitFor(item);
                    const imageUrl = safeProductImageUrl(item.image);
                    const productHref = "/produit/" + encodeURIComponent(item.id);
                    return (
                      <div className="cart-swipe" key={key}>
                        <article>
                          <Link href={productHref} className="cart-photo" aria-label={t("Voir ") + item.name}>
                            {imageUrl ? (
                              <Image
                                src={imageUrl}
                                alt=""
                                fill
                                sizes="96px"
                                unoptimized
                                className="object-cover"
                              />
                            ) : (
                              <ShoppingBag aria-hidden />
                            )}
                          </Link>
                          <div className="cart-details">
                            <h3>
                              <Link href={productHref}>{item.name}</Link>
                            </h3>
                            <button
                              className="cart-remove"
                              aria-label={t("Retirer ") + item.name}
                              onClick={() => remove(key)}
                            >
                              <X size={17} />
                            </button>
                            <p>{item.variantLabel ? t("Taille · ") + item.variantLabel : t("Prix unitaire")}</p>
                            <div className="cart-controls">
                              <strong>
                                {money(item.price, item.currency)}
                              </strong>
                              <div>
                                <button
                                  type="button"
                                  aria-label={t("Diminuer la quantité de ") + item.name}
                                  onClick={() => updateQuantity(key, quantity - 1)}
                                  disabled={quantity <= 1 || !limit}
                                >
                                  <Minus size={16} />
                                </button>
                                <span aria-live="polite">{quantity}</span>
                                <button
                                  type="button"
                                  aria-label={t("Augmenter la quantité de ") + item.name}
                                  onClick={() => updateQuantity(key, quantity + 1)}
                                  disabled={quantity >= limit}
                                >
                                  <Plus size={16} />
                                </button>
                              </div>
                            </div>
                            {quantity >= limit && (
                              <p role="status">
                                {limit === 0
                                  ? t("Indisponible. Retire cet article.")
                                  : quantity > limit
                                    ? t("Stock insuffisant. Réduis la quantité à ") + limit + "."
                                    : t("Stock maximal atteint")}
                              </p>
                            )}
                            {!canBatchCheckout && quantity <= limit && (
                              <Link
                                prefetch={false}
                                href={checkoutRoute(item.id, quantity, item.variantLabel)}
                                className="inline-flex items-center min-h-11 text-sm font-bold underline"
                              >
                                {t("Commander cet article")}
                              </Link>
                            )}
                          </div>
                        </article>
                        <button
                          className="cart-delete"
                          tabIndex={-1}
                          aria-label={t("Supprimer ") + item.name}
                          onClick={() => remove(key)}
                        >
                          <Trash2 size={21} />
                        </button>
                      </div>
                    );
                  })}
                  <div className={dock ? "cart-summary docked" : "cart-summary"}>
                    <div>
                      <div aria-live="polite">
                        <p>{t("Sous-total hors livraison")}</p>
                        {totals.map(([currency, amount]) => (
                          <strong key={currency}>
                            <Price amount={amount} currency={currency} />
                          </strong>
                        ))}
                      </div>
                      {invalidStock ? (
                        <p role="alert">{t("Vérifie les quantités avant de commander.")}</p>
                      ) : canBatchCheckout ? (
                        <Link
                          prefetch={false}
                          href={checkoutHref}
                          className="market-cta"
                          aria-label={
                            groupUnits === 1
                              ? t("Commander cet article")
                              : t("Commander les ") + groupUnits + t(" articles")
                          }
                        >
                          {t("Commander")}
                        </Link>
                      ) : (
                        <p>
                          {!shopScoped
                            ? t("Boutique à confirmer.")
                            : group.items.length > 20
                              ? t("20 lignes maximum par commande.")
                              : t("Plusieurs devises.")}{" "}
                          {t("Commande chaque article séparément.")}
                        </p>
                      )}
                    </div>
                  </div>
                </section>
              );
            })}
          </div>
        )}
        {items.length > 0 && (
          <aside>{t("La boutique confirme les frais de livraison avant le paiement. Aucun débit en ligne.")}</aside>
        )}
      </div>
    </main>
  );
}
