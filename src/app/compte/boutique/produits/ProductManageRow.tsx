"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Product } from "@/types/product";
import { safeProductImageUrl } from "@/lib/product-image";

export default function ProductManageRow({ product, shopStatus }: { product: Product; shopStatus: "draft" | "pending" | "active" | "suspended" | "closed" }) {
  const router = useRouter();
  const [status, setStatus] = useState(product.status);
  const [pending, setPending] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggleStatus() {
    setPending(true);
    setError(null);
    const supabase = createSupabaseBrowserClient();
    const nextStatus = status === "active" ? "archived" : "active";
    if (shopStatus !== "active" || status === "pending" || status === "rejected") {
      setPending(false);
      setError("Cette annonce ne peut pas être publiée avant la validation de la boutique ou après un refus.");
      return;
    }

    const { error: updateError } = await supabase
      .from("products")
      .update({ status: nextStatus })
      .eq("id", product.id);

    setPending(false);
    if (updateError) {
      setError("Impossible de mettre à jour l'annonce.");
      return;
    }
    setStatus(nextStatus);
  }

  async function handleDelete() {
    setPending(true);
    setError(null);
    const supabase = createSupabaseBrowserClient();
    const { data: imageRows, error: imageQueryError } = await supabase
      .from("product_images")
      .select("image_url")
      .eq("product_id", product.id);
    if (imageQueryError) {
      setPending(false);
      setError("Impossible de préparer la suppression des photos.");
      return;
    }

    const { error: deleteError } = await supabase.from("products").delete().eq("id", product.id);

    setPending(false);
    if (deleteError) {
      setError("Impossible de supprimer l'annonce.");
      return;
    }
    const storagePrefix = "/storage/v1/object/public/product-images/";
    const imagePaths = (imageRows ?? []).flatMap((row) => {
      const marker = row.image_url.indexOf(storagePrefix);
      if (marker < 0) return [];
      const path = decodeURIComponent(row.image_url.slice(marker + storagePrefix.length));
      return path.startsWith(product.shop_id + "/") && !path.includes("..") ? [path] : [];
    });
    if (imagePaths.length > 0) {
      const { error: storageError } = await supabase.storage.from("product-images").remove(imagePaths);
      if (storageError) setError("Annonce supprimée, mais certaines photos n'ont pas pu être nettoyées.");
    }
    router.refresh();
  }

  const imageUrl = safeProductImageUrl(product.images[0]);

  return (
    <div id={"annonce-"+product.id} className="scroll-mt-6 target:ring-2 target:ring-brand-accent flex min-w-0 gap-3 rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-surface)] p-3 shadow-sm sm:p-4">
      <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-[var(--brand-border)] bg-[var(--brand-bg)] sm:h-24 sm:w-24">
        {imageUrl ? (
          <Image src={imageUrl} alt={product.name} fill sizes="64px" className="object-contain" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center px-1 text-center text-[10px] text-[var(--brand-muted)]">
            Pas de photo
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-extrabold text-[var(--brand-text)]">{product.name}</p>
        {product.categoryName && <p className="text-xs text-[var(--brand-muted)]">{product.categoryName}</p>}
        <p className="text-sm font-black text-[var(--brand-accent)]">
          {product.base_price.toLocaleString("fr-FR")} {product.currency}
        </p>

        {status==="pending" && <p className="mt-2 text-xs text-brand-muted">{shopStatus==="active"?"En attente de publication. Vérifie le statut avant de créer une autre annonce.":"La boutique doit être validée avant la mise en vente."}</p>}
        <div className="mt-2 flex flex-wrap gap-2">
          <Link
            href={"/compte/boutique/produits/" + product.id + "/modifier"}
            className="rounded-full border border-[var(--brand-border)] px-3 py-1 text-xs font-semibold text-[var(--brand-text)]"
          >
            Modifier
          </Link>
          <button
            type="button"
            onClick={toggleStatus}
            disabled={pending || shopStatus !== "active" || status === "pending" || status === "rejected"}
            className="min-h-11 rounded-full border border-[var(--brand-border)] bg-[var(--brand-surface)] px-3 py-2 text-xs font-semibold text-[var(--brand-text)] transition hover:border-[var(--brand-accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-accent)] disabled:opacity-50"
          >
            {status === "active" ? "Retirer de la vente" : status === "archived" ? "Remettre en vente" : status === "pending" ? "En attente" : status === "rejected" ? "Refusée" : "Publier"}
          </button>

          {confirmDelete ? (
            <button type="button" onClick={handleDelete} disabled={pending} className="min-h-11 rounded-full bg-red-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-red-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 disabled:opacity-50">
              Confirmer
            </button>
          ) : (
            <button type="button" onClick={() => setConfirmDelete(true)} className="min-h-11 rounded-full border border-red-200 bg-[var(--brand-surface)] px-3 py-2 text-xs font-semibold text-red-700 underline-offset-2 transition hover:bg-red-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600">
              Supprimer
            </button>
          )}
        </div>

        {error && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
      </div>
    </div>
  );
}
