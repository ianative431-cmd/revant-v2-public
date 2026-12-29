import { adminLoginRoute } from "@/server/auth/admin-login-route";
import { loginOwner } from "../actions";

export function POST(request: Request) {
  return adminLoginRoute(request, "super_admin", loginOwner);
}
