import { getCurrentUser } from "@/server/auth/session";
import FloatingNavigation from "./FloatingNavigation";
export default async function SiteHeader({ hideSearch = false }: { hideSearch?: boolean }) {
  const user = await getCurrentUser();
  return <FloatingNavigation hideSearch={hideSearch} allowAdd={Boolean(user)} />;
}
