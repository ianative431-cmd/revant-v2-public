"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Camera, Images, Check, PackageOpen } from "lucide-react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  PRODUCT_IMAGE_MAX_BYTES,
  PRODUCT_IMAGE_STORAGE_MAX_BYTES,
  PRODUCT_IMAGE_BUCKET,
  buildProductImagePath,
  compressProductImage,
  hasValidProductImageSignature,
} from "@/lib/product-image";
import type { Category } from "@/server/catalog/categories";
import { consumePendingProductImage } from "@/lib/pending-product-image";
import ProductPhotoStudio from "@/components/products/ProductPhotoStudio";
import { publishNewProductAction } from "@/server/products/publish-action";

const MAX_PRODUCT_IMAGES = 5;

type Status =
  | "idle"
  | "submitting"
  | "error-type"
  | "error-size"
  | "error-storage-size"
  | "error-network"
  | "error-generic"
  | "error-validation"
  | "error-sizes"
  | "error-count"
  | "error-publish";

const ERROR_MESSAGES: Record<string, string> = {
  "error-type": "Cette image n'est pas valide (JPEG, PNG ou WebP attendus).",
  "error-size": "Une image dépasse la taille maximale autorisée (25 Mo).",
  "error-storage-size":
    "Une photo reste trop lourde après optimisation (10 Mo maximum). Choisis une image plus légère.",
  "error-network": "L'envoi a échoué. Vérifie ta connexion et réessaie.",
  "error-generic": "Une erreur est survenue. Réessaie dans un instant.",
  "error-validation": "Vérifie le titre, le prix et ajoute au moins une photo.",
  "error-sizes":
    "Indique une taille par ligne sans doublon, par exemple M : 2. La quantité doit être un entier positif ou nul.",
  "error-count": "Tu peux ajouter jusqu’à 5 photos par produit.",
  "error-publish":
    "Annonce enregistrée. Sa publication reste à confirmer. Consulte son statut avant d’en créer une autre.",
};

function parseSizes(input: string) {
  const sizeLines = input
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const sizeStock: Record<string, number> = {};
  for (const line of sizeLines) {
    const match = line.match(/^([^:]{1,20}):\s*(\d+)$/);
    if (match) sizeStock[match[1].trim().toUpperCase()] = Number(match[2]);
  }
  if (
    sizeLines.length !== Object.keys(sizeStock).length ||
    sizeLines.length === 0 ||
    Object.keys(sizeStock).some((k) => !k || !Number.isSafeInteger(sizeStock[k]))
  )
    return null;
  return sizeStock;
}

export default function NewProductForm({
  shopId,
  shopStatus,
  categories,
}: {
  shopId: string;
  shopStatus: "draft" | "pending" | "active" | "suspended" | "closed";
  categories: Category[];
}) {
  const router = useRouter();
  const blocked = shopStatus === "suspended" || shopStatus === "closed";
  const [files, setFiles] = useState<File[]>([]);
  const [productType, setProductType] = useState<"clothing" | "perfume" | "other">("other");
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);
  const previewUrlsRef = useRef<string[]>([]);
  const [progress, setProgress] = useState("");
  const [savedId, setSavedId] = useState<string | null>(null);
  const [retryAllowed, setRetryAllowed] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [condition, setCondition] = useState("");
  const [category, setCategory] = useState("");
  const [stock, setStock] = useState("1");
  const [sizes, setSizes] = useState("");
  const variants = parseSizes(sizes);
  const count =
    productType === "clothing"
      ? variants && Object.values(variants).reduce((sum, n) => sum + n, 0)
      : stock !== ""
        ? Number(stock)
        : null;
  const stockLabel = count === null ? "Stock à préciser" : count + " en stock";
  const price = Number(amount);
  const fields = [
    files.length > 0,
    title.trim().length >= 2,
    !!category,
    !!condition && count !== null && count >= 0 && Number.isInteger(count),
    Number.isInteger(price) && price > 0,
  ];
  function makeCover(index: number) {
    const first = <T,>(items: T[]) => [items[index], ...items.filter((_, i) => i !== index)];
    previewUrlsRef.current = first(previewUrls);
    setPreviewUrls(previewUrlsRef.current);
    setFiles(first(files));
  }
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let action: string | null = null;
    let legacyDataUrl: string | null = null;
    try {
      action = sessionStorage.getItem("revant-photo-action");
      if (action !== "add") return;
      legacyDataUrl = sessionStorage.getItem("revant-photo-prefill");
      sessionStorage.removeItem("revant-photo-action");
      sessionStorage.removeItem("revant-photo-prefill");
    } catch {
      queueMicrotask(() => setStatus("error-generic"));
      return;
    }

    let active = true;
    async function restorePhoto() {
      try {
        let selected: File | null = null;
        try {
          selected = await consumePendingProductImage();
        } catch {
          if (!legacyDataUrl) throw new Error("Photo temporaire indisponible.");
        }
        if (!selected && legacyDataUrl) {
          const response = await fetch(legacyDataUrl);
          const blob = await response.blob();
          selected = new File([blob], "revant-product-photo.jpg", { type: blob.type || "image/jpeg" });
        }
        if (!active || !selected) return;
        if (selected.size > PRODUCT_IMAGE_MAX_BYTES) {
          setStatus("error-size");
          return;
        }
        if (!(await hasValidProductImageSignature(selected))) {
          setStatus("error-type");
          return;
        }
        const previewUrl = URL.createObjectURL(selected);
        previewUrlsRef.current = [previewUrl];
        setFiles([selected]);
        setPreviewUrls([previewUrl]);
      } catch {
        if (active) setStatus("error-generic");
      }
    }
    void restorePhoto();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  async function handleFilesSelected(selectedFiles: File[]) {
    if (selectedFiles.length === 0) return;
    const remaining = MAX_PRODUCT_IMAGES - files.length;
    if (remaining <= 0 || selectedFiles.length > remaining) {
      setStatus("error-count");
      return;
    }

    const accepted: File[] = [];
    for (const selected of selectedFiles.slice(0, Math.max(0, remaining))) {
      if (selected.size > PRODUCT_IMAGE_MAX_BYTES) {
        setStatus("error-size");
        return;
      }
      if (!(await hasValidProductImageSignature(selected))) {
        setStatus("error-type");
        return;
      }
      accepted.push(selected);
    }

    if (accepted.length > 0) {
      const newPreviewUrls = accepted.map((selected) => URL.createObjectURL(selected));
      previewUrlsRef.current = [...previewUrlsRef.current, ...newPreviewUrls];
      setFiles((current) => [...current, ...accepted].slice(0, MAX_PRODUCT_IMAGES));
      setPreviewUrls((current) => [...current, ...newPreviewUrls].slice(0, MAX_PRODUCT_IMAGES));
      setStatus("idle");
    }
  }

  function applyEditedPhoto(index: number, edited: File) {
    const oldUrl = previewUrls[index];
    if (oldUrl) URL.revokeObjectURL(oldUrl);
    const nextUrl = URL.createObjectURL(edited);
    previewUrlsRef.current = previewUrlsRef.current.map((url, i) => (i === index ? nextUrl : url));
    setFiles((current) => current.map((file, i) => (i === index ? edited : file)));
    setPreviewUrls((current) => current.map((url, i) => (i === index ? nextUrl : url)));
    setEditingIndex(null);
    setStatus("idle");
  }

  function removeImage(index: number) {
    const removedUrl = previewUrls[index];
    if (removedUrl) URL.revokeObjectURL(removedUrl);
    previewUrlsRef.current = previewUrlsRef.current.filter((url) => url !== removedUrl);
    setFiles((current) => current.filter((_, i) => i !== index));
    setPreviewUrls((current) => current.filter((_, i) => i !== index));
    setStatus("idle");
  }

  async function retryPublication() {
    if (!savedId || status !== "error-publish" || !retryAllowed) return;
    setStatus("submitting");
    setProgress("Vérification de l’annonce…");
    const result = await publishNewProductAction(savedId, shopId).catch(() => ({
      ok: false as const,
      reason: "failed",
    }));
    if (result.ok) {
      router.replace("/compte/boutique/produits#annonce-" + savedId);
      return;
    }
    setRetryAllowed(result.reason === "failed");
    setStatus("error-publish");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (blocked || status === "submitting" || savedId) return;

    const formData = new FormData(event.currentTarget);
    const name = String(formData.get("name") ?? "").trim();
    const description =
      "État : " + String(formData.get("condition")) + "\n" + String(formData.get("description") ?? "").trim();
    const priceRaw = String(formData.get("price") ?? "").trim();
    const categoryId = String(formData.get("categoryId") ?? "");
    const productType = String(formData.get("productType") ?? "other");
    const perfumeVolumeRaw = String(formData.get("perfumeVolumeMl") ?? "").trim();
    const perfumeVolumeMl = perfumeVolumeRaw ? Number(perfumeVolumeRaw) : null;
    const sizeStock = productType === "clothing" ? parseSizes(String(formData.get("sizeStock") ?? "")) : {};
    if (!sizeStock) {
      setStatus("error-sizes");
      event.currentTarget.querySelector<HTMLTextAreaElement>("textarea[name=sizeStock]")?.focus();
      return;
    }
    const price = Number(priceRaw);

    if (
      name.length < 2 ||
      name.length > 120 ||
      !Number.isFinite(price) ||
      price <= 0 ||
      files.length === 0 ||
      files.length > MAX_PRODUCT_IMAGES ||
      !["clothing", "perfume", "other"].includes(productType) ||
      (productType === "perfume" &&
        perfumeVolumeMl !== null &&
        (!Number.isInteger(perfumeVolumeMl) || perfumeVolumeMl < 1 || perfumeVolumeMl > 5000))
    ) {
      setStatus("error-validation");
      return;
    }

    setStatus("submitting");
    let supabase: ReturnType<typeof createSupabaseBrowserClient> | null = null;
    const uploadedPaths: string[] = [];
    let createdProductId: string | null = null;

    try {
      const client = createSupabaseBrowserClient();
      supabase = client;
      for (let index = 0; index < files.length; index += 1) {
        setProgress("Photo " + (index + 1) + " sur " + files.length + "…");
        const compressed = await compressProductImage(files[index]);
        if (compressed.size > PRODUCT_IMAGE_STORAGE_MAX_BYTES) {
          if (uploadedPaths.length > 0) {
            await client.storage.from(PRODUCT_IMAGE_BUCKET).remove(uploadedPaths);
          }
          setStatus("error-storage-size");
          return;
        }
        const basePath = buildProductImagePath(shopId);
        const path = basePath.replace(/\.jpg$/, "-" + index + ".jpg");
        const { error: uploadError } = await client.storage
          .from(PRODUCT_IMAGE_BUCKET)
          .upload(path, compressed, { contentType: "image/jpeg", upsert: false });

        if (uploadError) {
          if (uploadedPaths.length > 0) await client.storage.from(PRODUCT_IMAGE_BUCKET).remove(uploadedPaths);
          setStatus("error-network");
          return;
        }
        uploadedPaths.push(path);
      }

      setProgress("Enregistrement…");
      const { data: product, error: insertError } = await client
        .from("products")
        .insert({
          shop_id: shopId,
          name,
          description: description.length > 0 ? description : null,
          base_price: Math.round(price),
          category_id: categoryId.length > 0 ? categoryId : null,
          product_type: productType,
          size_stock: productType === "clothing" ? sizeStock : {},
          perfume_volume_ml: productType === "perfume" ? perfumeVolumeMl : null,
          status: "pending",
          stock_quantity:
            productType === "clothing"
              ? Object.values(sizeStock).reduce((sum, qty) => sum + qty, 0)
              : Math.max(0, Number(formData.get("stockQuantity") ?? 0)),
          slug:
            name
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, "-")
              .slice(0, 60) +
            "-" +
            Date.now().toString(36),
        })
        .select("id")
        .single();

      if (insertError || !product) {
        await client.storage.from(PRODUCT_IMAGE_BUCKET).remove(uploadedPaths);
        setStatus("error-generic");
        return;
      }

      createdProductId = product.id;

      const imageRows = uploadedPaths.map((path, index) => {
        const { data } = client.storage.from(PRODUCT_IMAGE_BUCKET).getPublicUrl(path);
        return {
          product_id: product.id,
          image_url: data.publicUrl,
          sort_order: index,
        };
      });

      const { error: imageError } = await client.from("product_images").insert(imageRows);

      if (imageError) throw imageError;

      // Les images et la publication ont été enregistrées ensemble. Une erreur
      // de confirmation ou de navigation ne doit jamais supprimer le produit.
      createdProductId = null;
      uploadedPaths.length = 0;
      setProgress("Publication…");
      const publication = await publishNewProductAction(product.id, shopId).catch(() => ({
        ok: false as const,
        reason: "failed",
      }));
      if (!publication.ok) {
        setSavedId(product.id);
        setRetryAllowed(publication.reason === "failed");
        setStatus("error-publish");
        return;
      }
      router.replace("/compte/boutique/produits#annonce-" + product.id);
      router.refresh();
    } catch {
      if (supabase && createdProductId) {
        // La réponse réseau peut se perdre après validation de la transaction.
        // Ne nettoyer les photos que si la ligne incomplète a bien été retirée.
        const { data: removed } = await supabase
          .from("products")
          .delete()
          .eq("id", createdProductId)
          .eq("shop_id", shopId)
          .eq("status", "pending")
          .select("id")
          .maybeSingle();
        if (!removed) {
          setSavedId(createdProductId);
          setRetryAllowed(true);
          setStatus("error-publish");
          return;
        }
      }
      if (supabase && uploadedPaths.length > 0) {
        await supabase.storage.from(PRODUCT_IMAGE_BUCKET).remove(uploadedPaths);
      }
      setStatus("error-generic");
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-4 [&_label_input]:text-base [&_label_select]:text-base [&_label_textarea]:text-base"
    >
      <section
        aria-label="Aperçu de l’annonce"
        className="rounded-3xl bg-brand-surface-soft p-4 border border-brand-border"
      >
        <div className="flex items-center gap-4">
          <div className="size-20 grid place-items-center shrink-0 rounded-2xl overflow-hidden bg-brand-surface">
            {previewUrls[0] ? (
              // eslint-disable-next-line @next/next/no-img-element -- aperçu local
              <img src={previewUrls[0]} alt="Couverture" className="size-full object-cover" />
            ) : (
              <PackageOpen size={30} />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-brand-muted">Aperçu · {stockLabel}</p>
            <p className="truncate font-bold my-1">{title.trim() || "Nom du produit"}</p>
            <p className="font-black text-lg">
              {price > 0 ? price.toLocaleString("fr-FR") + " FCFA" : "Prix à définir"}
            </p>
          </div>
        </div>
        <div
          className="mt-4 flex gap-1.5"
          aria-label="Champs principaux"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={5}
          aria-valuenow={fields.filter(Boolean).length}
        >
          {fields.map((_, i) => (
            <span
              key={i}
              className={
                "h-1 flex-1 rounded-full " +
                (i < fields.filter(Boolean).length ? "bg-brand-accent" : "bg-brand-border")
              }
            />
          ))}
        </div>
      </section>
      <p className="text-xs leading-relaxed text-[var(--brand-muted)]">
        {blocked
          ? "La publication est indisponible pour cette boutique."
          : shopStatus === "active"
            ? "Ton annonce apparaîtra dans le catalogue dès l’enregistrement des photos."
            : "En publiant cette annonce, tu ouvres aussi ta boutique au public."}
      </p>
      <fieldset className="contents" disabled={blocked || status === "submitting" || status === "error-publish"}>
        <section
          className="grid gap-3 rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-bg)] p-4 text-sm font-medium"
          aria-label="Photos du produit"
        >
          <h2 className="flex justify-between text-base font-bold">
            01 · Photos{" "}
            <span>
              {files.length} / {MAX_PRODUCT_IMAGES}
            </span>
          </h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={status === "submitting" || files.length >= MAX_PRODUCT_IMAGES}
              onClick={() => {
                if (cameraInputRef.current) {
                  cameraInputRef.current.value = "";
                  cameraInputRef.current.click();
                }
              }}
              className="flex items-center justify-center gap-2 flex-1 min-h-14 rounded-xl border border-[var(--brand-border)] bg-[var(--brand-surface)] px-2 py-3 text-sm font-semibold text-[var(--brand-text)] disabled:opacity-50"
              aria-label="Prendre une photo"
            >
              <Camera size={18} /> Photo
            </button>
            <button
              type="button"
              disabled={status === "submitting" || files.length >= MAX_PRODUCT_IMAGES}
              onClick={() => {
                if (galleryInputRef.current) {
                  galleryInputRef.current.value = "";
                  galleryInputRef.current.click();
                }
              }}
              className="flex items-center justify-center gap-2 flex-1 min-h-14 rounded-xl border border-[var(--brand-border)] bg-[var(--brand-surface)] px-2 py-3 text-sm font-semibold text-[var(--brand-text)] disabled:opacity-50"
              aria-label="Choisir dans la galerie"
            >
              <Images size={18} /> Galerie
            </button>
          </div>
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void handleFilesSelected([file]);
            }}
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="sr-only"
            onChange={(event) => {
              const selected = Array.from(event.currentTarget.files ?? []);
              event.currentTarget.value = "";
              void handleFilesSelected(selected);
            }}
          />
          <span className="text-xs font-normal text-[var(--brand-muted)]">
            Prends une photo directement ou sélectionne plusieurs images dans la galerie.
          </span>
        </section>

        {previewUrls.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {previewUrls.map((url, index) => (
              <div key={url} className="relative overflow-hidden rounded-2xl border border-brand-border">
                {/* eslint-disable-next-line @next/next/no-img-element -- aperçu local */}
                <img
                  src={url}
                  alt={"Aperçu photo " + (index + 1)}
                  className="aspect-square w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => removeImage(index)}
                  aria-label={"Retirer la photo " + (index + 1)}
                  className="absolute top-1 right-1 size-10 bg-black/70 rounded-full text-white text-xl"
                >
                  ×
                </button>
                <button
                  type="button"
                  onClick={() => setEditingIndex(index)}
                  className="w-full min-h-11 text-xs font-semibold"
                >
                  Améliorer
                </button>
                <button
                  type="button"
                  aria-pressed={index === 0}
                  onClick={() => makeCover(index)}
                  className={
                    "w-full min-h-11 flex items-center justify-center gap-1 text-xs font-semibold " +
                    (index === 0 ? "bg-brand-accent text-brand-accent-contrast" : "bg-brand-surface-soft")
                  }
                >
                  {index === 0 ? (
                    <>
                      <Check size={15} /> Principale
                    </>
                  ) : (
                    "Mettre en premier"
                  )}
                </button>
              </div>
            ))}
          </div>
        )}
        {editingIndex !== null && files[editingIndex] && (
          <ProductPhotoStudio
            file={files[editingIndex]}
            onApply={(edited) => applyEditedPhoto(editingIndex, edited)}
            onCancel={() => setEditingIndex(null)}
          />
        )}

        <h2 className="mt-2 border-t border-brand-border pt-5 font-bold">02 · Détails du produit</h2>
        <label className="grid gap-1.5 text-sm font-semibold">
          Nom du produit
          <input
            name="name"
            onChange={(e) => setTitle(e.target.value)}
            type="text"
            required
            minLength={2}
            maxLength={120}
            placeholder="Ex. Sac à main en cuir"
            className="w-full rounded-xl border border-[var(--brand-border)] bg-[var(--brand-surface)] px-4 py-3 text-sm font-normal text-[var(--brand-text)] placeholder:text-[var(--brand-muted)] focus:border-[var(--brand-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]/15"
          />
        </label>

        <label className="grid gap-1.5 text-sm font-semibold">
          Catégorie
          <select
            name="categoryId"
            onChange={(e) => setCategory(e.target.value)}
            required
            defaultValue=""
            className="w-full rounded-xl border border-[var(--brand-border)] bg-[var(--brand-surface)] px-4 py-3 text-sm font-normal text-[var(--brand-text)] focus:border-[var(--brand-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]/15"
          >
            <option value="" disabled>
              Choisir une catégorie
            </option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>

        <label className="grid gap-1.5 text-sm font-semibold">
          Type de produit
          <select
            name="productType"
            value={productType}
            onChange={(event) => setProductType(event.target.value as "clothing" | "perfume" | "other")}
            className="w-full rounded-xl border border-[var(--brand-border)] bg-[var(--brand-surface)] px-4 py-3 text-sm font-normal text-[var(--brand-text)] focus:border-[var(--brand-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]/15"
          >
            <option value="clothing">Vêtement</option>
            <option value="perfume">Parfum</option>
            <option value="other">Autre produit</option>
          </select>
        </label>

        <div hidden={productType === "clothing"}>
          <label className="grid gap-1.5 text-sm font-semibold">
            Stock disponible (unités)
            <input
              name="stockQuantity"
              required
              inputMode="numeric"
              onChange={(e) => setStock(e.target.value)}
              disabled={productType === "clothing"}
              type="number"
              min={0}
              step={1}
              defaultValue={1}
              className="w-full rounded-xl border border-[var(--brand-border)] bg-[var(--brand-surface)] px-4 py-3 text-sm font-normal text-[var(--brand-text)] focus:border-[var(--brand-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]/15"
            />
          </label>
        </div>

        <div hidden={productType !== "clothing"}>
          <label className="grid gap-1.5 text-sm font-semibold">
            Tailles et quantités
            <textarea
              name="sizeStock"
              onChange={(e) => setSizes(e.target.value)}
              disabled={productType !== "clothing"}
              required={productType === "clothing"}
              rows={3}
              placeholder={"S : 5\nM : 8\nL : 3"}
              className="w-full resize-y rounded-xl border border-[var(--brand-border)] bg-[var(--brand-surface)] px-4 py-3 text-sm font-normal text-[var(--brand-text)] placeholder:text-[var(--brand-muted)] focus:border-[var(--brand-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]/15"
            />
            <span className="text-xs font-normal leading-relaxed text-[var(--brand-muted)]">
              Une taille par ligne, au format « taille : quantité ». Exemple : S : 5.
            </span>
          </label>
        </div>

        <div hidden={productType !== "perfume"}>
          <label className="grid gap-1.5 text-sm font-semibold">
            Volume du parfum (ml, facultatif)
            <input
              name="perfumeVolumeMl"
              disabled={productType !== "perfume"}
              type="number"
              min={1}
              max={5000}
              step={1}
              placeholder="Ex. 100"
              className="w-full rounded-xl border border-[var(--brand-border)] bg-[var(--brand-surface)] px-4 py-3 text-sm font-normal text-[var(--brand-text)] placeholder:text-[var(--brand-muted)] focus:border-[var(--brand-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]/15"
            />
          </label>
        </div>

        <h2 className="mt-2 border-t border-brand-border pt-5 font-bold">03 · Prix et description</h2>
        <label className="grid gap-1.5 text-sm font-semibold">
          Prix (FCFA)
          <input
            name="price"
            inputMode="numeric"
            onChange={(e) => setAmount(e.target.value)}
            type="number"
            required
            min={1}
            step={1}
            placeholder="Ex. 15 000"
            className="w-full rounded-xl border border-[var(--brand-border)] bg-[var(--brand-surface)] px-4 py-3 text-sm font-normal text-[var(--brand-text)] placeholder:text-[var(--brand-muted)] focus:border-[var(--brand-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]/15"
          />
        </label>

        <label className="grid gap-1.5 text-sm font-semibold">
          Description (facultatif)
          <textarea
            name="description"
            maxLength={1960}
            rows={4}
            placeholder="Précise le modèle, les défauts, les accessoires et le format…"
            className="w-full resize-y rounded-xl border border-[var(--brand-border)] bg-[var(--brand-surface)] px-4 py-3 text-sm font-normal text-[var(--brand-text)] placeholder:text-[var(--brand-muted)] focus:border-[var(--brand-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--brand-accent)]/15"
          />
        </label>

        <label className="grid gap-1.5 text-sm font-semibold">
          État du produit
          <select
            name="condition"
            onChange={(e) => setCondition(e.target.value)}
            required
            defaultValue=""
            className="rounded-xl border border-brand-border bg-brand-surface p-3"
          >
            <option value="" disabled>
              Choisir l’état
            </option>
            {["Neuf", "Comme neuf", "Bon état", "État correct", "À réparer", "Non applicable"].map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
        <div className="rounded-2xl bg-brand-surface-soft p-4 text-sm">
          <strong className="block break-words">{title.trim() || "Ton annonce"}</strong>
          <p className="mt-1">
            {condition || "État à préciser"} · {stockLabel}
          </p>
          <p className="mt-1 font-bold">
            {price > 0 ? price.toLocaleString("fr-FR") + " FCFA / unité" : "Prix à définir"}
          </p>
        </div>
      </fieldset>
      {status === "error-publish" && savedId && (
        <div className="flex flex-wrap gap-3 text-sm">
          <a
            className="inline-flex min-h-11 items-center underline"
            href={"/compte/boutique/produits#annonce-" + savedId}
          >
            Retrouver mon annonce
          </a>
          {retryAllowed && (
            <button
              type="button"
              onClick={retryPublication}
              className="min-h-11 rounded-full border border-brand-border px-4 font-semibold"
            >
              Réessayer la publication
            </button>
          )}
        </div>
      )}
      {status !== "idle" && status !== "submitting" && (
        <p role="alert" className="text-red-600 text-sm">
          {ERROR_MESSAGES[status]}
        </p>
      )}

      <button
        type="submit"
        disabled={blocked || status === "submitting" || status === "error-publish"}
        className="rounded-full bg-[var(--brand-accent)] py-3 text-sm font-semibold text-[var(--brand-accent-contrast)] transition hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-accent)] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {status === "submitting" ? progress : "Publier l’annonce"}
      </button>
    </form>
  );
}
