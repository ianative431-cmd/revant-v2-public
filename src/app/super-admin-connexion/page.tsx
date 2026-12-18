import OwnerLogin from "./OwnerLogin";

export default async function SuperAdminConnexionPage({
  searchParams,
}: {
  searchParams: Promise<{ etat?: string }>;
}) {
  const { etat } = await searchParams;
  return <OwnerLogin initialResult={etat} />;
}
