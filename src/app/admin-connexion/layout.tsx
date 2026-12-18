import "./manual.css";
import type { Metadata } from "next";
import "../super-admin-minimal.css";

export const metadata: Metadata = {
  title: "Revant — Connexion Administrateur",
  description: "Accès privé à l’administration de Revant.",
  applicationName: "Revant Administrateur",
  manifest: "/admin/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Revant Admin", statusBarStyle: "black-translucent" },
};

export default function AdminConnexionLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className="sa-auth-shell">{children}</div>;
}
