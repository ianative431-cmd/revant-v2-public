"use client";

import Image from "next/image";
import { useActionState } from "react";
import { removeCategoryImage, uploadCategoryImage, type CategoryImageActionState } from "./actions";

const INITIAL_STATE: CategoryImageActionState = { error: null, success: null };

export default function CategoryImageForm({ categoryId, categoryName, imageUrl }: { categoryId: string; categoryName: string; imageUrl: string | null }) {
  const [uploadState, uploadAction, uploadPending] = useActionState(uploadCategoryImage, INITIAL_STATE);
  const [removeState, removeAction, removePending] = useActionState(removeCategoryImage, INITIAL_STATE);
  const state = uploadState.error || uploadState.success ? uploadState : removeState;

  return (
    <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center">
      <div className="relative h-24 w-full shrink-0 overflow-hidden rounded-xl bg-[#f0eeeb] sm:w-32">
        {imageUrl ? <Image src={imageUrl} alt={`Image de la catégorie ${categoryName}`} fill sizes="128px" unoptimized className="object-cover" /> : <div className="flex h-full items-center justify-center px-3 text-center text-xs text-black/35">Aucune image</div>}
      </div>
      <div className="min-w-0 flex-1">
        <form action={uploadAction} className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <input type="hidden" name="categoryId" value={categoryId} />
          <input type="file" name="image" accept="image/jpeg,image/png,image/webp" required className="min-w-0 flex-1 text-xs file:mr-2 file:rounded-lg file:border-0 file:bg-[#f1ece8] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#803e2f]" />
          <button type="submit" disabled={uploadPending} className="rounded-xl bg-[#803e2f] px-4 py-2.5 text-xs font-semibold text-white disabled:opacity-50">{uploadPending ? "Envoi…" : imageUrl ? "Remplacer" : "Ajouter l’image"}</button>
        </form>
        {imageUrl && <form action={removeAction} className="mt-2"><input type="hidden" name="categoryId" value={categoryId} /><button type="submit" disabled={removePending} className="text-xs font-medium text-red-600 underline underline-offset-4 disabled:opacity-50">{removePending ? "Retrait…" : "Retirer l’image"}</button></form>}
        <p className="mt-2 text-[11px] text-black/40">JPG, PNG ou WebP · 5 Mo maximum</p>
        {state.error && <p role="alert" className="mt-2 text-xs text-red-600">{state.error}</p>}
        {state.success && <p role="status" className="mt-2 text-xs text-green-700">{state.success}</p>}
      </div>
    </div>
  );
}
