"use client";

import { useState } from "react";
import { Trash2, Pencil, Package } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Product } from "@/types/product";
import { safeProductImageUrl } from "@/lib/product-image";

export default function ProductManageRow({
  product,
  shopStatus,
}: {
  product: Product;
  shopStatus: "draft" | "pending" | "active" | "suspended" | "closed";
}) {
  const router = useRouter();
  const [status, setStatus] = useState(product.status);
  const [pending, setPending] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const blocked = shopStatus === "suspended" || shopStatus === "closed";
  const canPublish = !blocked && product.images.length > 0 && (status === "archived" || status === "pending");

  async function toggleStatus() {
    setPending(true);
    setError(null);
    const supabase = createSupabaseBrowserClient();
    const nextStatus = status === "active" ? "archived" : "active";
    if (nextStatus === "active" && !canPublish) {
      setPending(false);
      setError("Cette annonce ne peut pas être publiée.");
      return;
    }

    const { data, error: updateError } = await supabase
      .from("products")
      .update({ status: nextStatus })
      .eq("id", product.id)
      .eq("shop_id", product.shop_id)
      .eq("status", status)
      .select("status")
      .maybeSingle();

    setPending(false);
    if (updateError || data?.status !== nextStatus) {
      setError("Impossible de mettre à jour l'annonce.");
      router.refresh();
      return;
    }
    setStatus(nextStatus);
    router.refresh();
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

  const empty = product.stock_quantity <= 0;
  return (
    <article
      id={"annonce-" + product.id}
      className="desk-card scroll-mt-6 target:ring-2 target:ring-brand-accent"
    >
      <div className="desk-product">
        <figure>
          {imageUrl ? (
            <Image src={imageUrl} alt={product.name} fill sizes="110px" className="object-contain" />
          ) : (
            <Package />
          )}
        </figure>
        <div>
          <span className={"desk-chip " + (status === "active" ? (empty ? "warn" : "live") : "")}>
            {status === "active" && empty ? "Stock épuisé" : labels[status]}
          </span>
          <h2>{product.name}</h2>
          <strong className="text-sm">
            {product.base_price.toLocaleString("fr-FR")} {product.currency}
          </strong>
          <p className="text-xs text-brand-muted">
            {product.categoryName && product.categoryName + " · "}Stock : {product.stock_quantity}
          </p>
        </div>
      </div>
      {status === "pending" && (
        <p className="desk-note mt-3">
          {blocked
            ? "La publication est indisponible pour cette boutique."
            : product.images.length === 0
              ? "Ajoute une photo pour terminer la publication."
              : "La publication a été interrompue. Tu peux la relancer ici."}
        </p>
      )}
      {confirmDelete ? (
        <>
          <p className="mt-3 text-sm">Supprimer définitivement cette annonce et ses photos ?</p>
          <div className="desk-actions">
            <button className="desk-button" disabled={pending} onClick={() => setConfirmDelete(false)}>
              Annuler
            </button>
            <button className="desk-button desk-danger" disabled={pending} onClick={handleDelete}>
              Confirmer
            </button>
          </div>
        </>
      ) : (
        <div className="desk-actions">
          <Link href={"/compte/boutique/produits/" + product.id + "/modifier"} className="desk-button solid">
            <Pencil size={14} />
            Modifier
          </Link>
          <button
            className="desk-button"
            disabled={pending || (status !== "active" && !canPublish)}
            onClick={toggleStatus}
          >
            {status === "active" ? "Archiver" : canPublish ? "Publier" : labels[status]}
          </button>
          <button
            className="desk-icon desk-danger"
            aria-label={"Supprimer " + product.name}
            disabled={pending}
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 size={17} />
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="desk-danger text-sm">
          {error}
        </p>
      )}
    </article>
  );
}
export const labels = {
  active: "En ligne",
  pending: "À finaliser",
  rejected: "Refusée",
  archived: "Archivée",
  draft: "Brouillon",
};
