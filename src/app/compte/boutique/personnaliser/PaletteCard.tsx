"use client";

import { useActionState } from "react";
import { selectShopColorPalette } from "@/server/shops/actions";
import type { ShopColorPalette } from "@/content/shops/color-palettes";
import PaletteStackPreview from "./PaletteStackPreview";

export default function PaletteCard({
  palette,
  selected,
}: {
  palette: ShopColorPalette;
  selected: boolean;
}) {
  const [state, formAction, pending] = useActionState(selectShopColorPalette, { error: null });

  return (
    <article
      className={`flex h-full flex-col rounded-[22px] border bg-[var(--brand-surface)] p-4 shadow-sm transition sm:p-5 ${
        selected
          ? "border-[var(--brand-accent)] ring-2 ring-[var(--brand-accent)]/15"
          : "border-[var(--brand-border)] hover:border-[var(--brand-accent)]/50"
      }`}
      aria-current={selected ? "true" : undefined}
    >
      <div className="mb-3 flex min-h-7 items-center justify-between gap-2">
        <h3 className="min-w-0 truncate text-sm font-bold text-[var(--brand-text)]">
          {palette.name}
        </h3>
        {selected && (
          <span className="shrink-0 rounded-full bg-[var(--brand-accent-soft)] px-2.5 py-1 text-[10px] font-bold text-[var(--brand-accent)]">
            Palette actuelle
          </span>
        )}
      </div>

      <PaletteStackPreview colors={palette.colors} />

      <div className="mt-auto pt-4">
        {selected ? (
          <p className="text-xs font-medium text-[var(--brand-muted)]">
            Cette palette est appliquée à ta vitrine.
          </p>
        ) : (
          <form action={formAction}>
            <input type="hidden" name="paletteId" value={palette.id} />
            <button
              type="submit"
              disabled={pending}
              className="min-h-10 w-full rounded-full bg-[var(--brand-accent)] px-4 py-2.5 text-xs font-bold text-[var(--brand-accent-contrast)] transition hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-accent)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pending ? "Application..." : "Choisir cette palette"}
            </button>
          </form>
        )}
        {state.error && (
          <p role="alert" className="mt-2 text-xs text-red-600">
            {state.error}
          </p>
        )}
      </div>
    </article>
  );
}
