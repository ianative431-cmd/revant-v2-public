/**
 * Aperçu compact des palettes de couleurs de la boutique.
 * Les codes hex restent visibles sans créer une longue pile verticale.
 */
function readableTextColor(hex: string): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? "#111111" : "#FFFFFF";
}

export default function PaletteStackPreview({ colors }: { colors: string[] }) {
  return (
    <div
      className="grid w-full grid-cols-2 gap-2 sm:grid-cols-3"
      aria-label="Couleurs de cette palette"
    >
      {colors.map((hex, i) => (
        <div
          key={`${hex}-${i}`}
          className="flex min-h-[58px] items-center justify-center rounded-xl border border-black/5 px-2 py-3 shadow-inner sm:min-h-[64px]"
          style={{ backgroundColor: hex }}
        >
          <span
            className="rounded-md bg-black/10 px-2 py-1 text-[11px] font-semibold font-mono tracking-wide"
            style={{ color: readableTextColor(hex) }}
          >
            {hex.toUpperCase()}
          </span>
        </div>
      ))}
    </div>
  );
}
