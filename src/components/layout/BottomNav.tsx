import { getCurrentUser } from "@/server/auth/session";
import BottomNavClient from "./BottomNavClient";
export default async function BottomNav() {
  const user = await getCurrentUser();
  return <BottomNavClient signedIn={Boolean(user)} />;
}
