import OwnerLogin from "./OwnerLogin";

export const metadata = {
  title: "Revant Super Admin",
  manifest: "/admin/manifest.webmanifest",
  icons: { apple: "/images/revant-box-mark-192.png" },
  appleWebApp: { capable: true, title: "Super Admin" },
};

export default async function SuperAdminConnexionPage({
  searchParams,
}: {
  searchParams: Promise<{ etat?: string }>;
}) {
  const { etat } = await searchParams;
  return <OwnerLogin initialResult={etat} />;
}
