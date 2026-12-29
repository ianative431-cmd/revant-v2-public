import { adminLoginRoute } from "@/server/auth/admin-login-route";
import { loginTeamAdmin } from "../login";

export function POST(request: Request) {
  return adminLoginRoute(request, "admin", loginTeamAdmin);
}
