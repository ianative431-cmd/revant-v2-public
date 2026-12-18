// Hue and saturation are shared between the two contrast scales.
const ranges: [string, number, number, string][] = [
  ["Nature", 84, 55, "Olive|Citron vert|Vert clair|Prairie|Forêt|Jade|Menthe"],
  ["Lagons", 151, 62, "Émeraude|Malachite|Lagon|Turquoise|Canard|Glacier|Cyan"],
  ["Bleus", 193, 67, "Ciel|Azur|Océan|Denim|Saphir|Bleu roi|Indigo"],
  ["Violets", 235, 58, "Iris|Lavande|Lilas|Améthyste|Prune|Orchidée|Mauve"],
  ["Roses", 300, 59, "Fuchsia|Pivoine|Framboise|Rose|Pétale|Grenade|Cerise"],
  ["Terres", 0, 50, "Brique|Argile|Terracotta|Cuivre|Cannelle|Ocre|Ambre"],
  ["Soleil", 32, 83, "Mandarine|Orange|Abricot|Miel|Jaune|Citron|Anis"],
  ["Sables", 18, 32, "Marron|Noisette|Caramel|Beige|Sable|Blé|Lin"],
  ["Neutres", 195, 8, "Gris|Acier|Ardoise|Graphite|Brume|Étain|Galet"],
  ["Pastels", 11, 45, "Pêche|Vanille|Pistache|Amande|Eau|Perle|Pervenche"],
];
export const palettes = ranges.flatMap(([family, start, sat, names], i) =>
  names.split("|").map((name, j) => {
    const h = start + j * [10, 6, 6, 9, 9, 5, 6, 5, 12, 37][i];
    const s = sat + (j % 3) * 3;
    const tone = (l: number) => "hsl(" + h + " " + s + "% " + l + "%)";
    return {
      name,
      family,
      swatch:
        name === "Jaune"
          ? "#f2d330"
          : name === "Beige"
            ? "#e6d3b3"
            : name === "Sable"
              ? "#d6b37f"
              : tone([46, 52, 72, 45, 40, 47, 65][j] + (i === 9 ? 17 : i === 7 && j >= 3 ? 32 : 0)),
      vars: { "--studio-deep": tone(24), "--studio-light": tone(80), "--studio-color": tone(60) },
    };
  }),
);
export function paletteIndex(raw?: string) {
  const i = Number(raw);
  return Number.isInteger(i) && i >= 0 && i < palettes.length ? i : 0;
}
