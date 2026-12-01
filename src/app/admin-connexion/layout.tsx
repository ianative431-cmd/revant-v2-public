import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Revant — Connexion Super Admin",
  description: "Accès privé à l’administration de Revant.",
  applicationName: "Revant Super Admin",
  manifest: "/admin/manifest.webmanifest",
  icons: { icon: [], shortcut: [], apple: [] },
  appleWebApp: { capable: true, title: "Revant Admin", statusBarStyle: "black-translucent" },
};

export default function AdminConnexionLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
