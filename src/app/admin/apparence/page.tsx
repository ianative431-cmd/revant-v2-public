import { cookies } from "next/headers";
import { requireAdmin } from "@/server/auth/roles";
import Studio from "../parametres/Studio";
import { paletteIndex } from "../palettes";
export default async function Appearance() {
  await requireAdmin();
  const jar = await cookies();
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="studio-head">
        <h1>Mes réglages</h1>
      </header>
      <Studio
        mode={jar.get("revant-super-admin-appearance")?.value === "dark" ? "dark" : "light"}
        initial={{
          palette: paletteIndex(jar.get("revant-studio-palette")?.value),
          compact: Number(jar.get("revant-studio-compact")?.value === "1"),
          flat: Number(jar.get("revant-studio-flat")?.value === "1"),
        }}
      />
    </div>
  );
}
