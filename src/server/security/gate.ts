import "server-only";
import { env } from "@/lib/env";

// Only the scalar RPC is reachable during a stop. Never cache a permission to proceed.
export async function accessState() {
  try {
    const response = await fetch(new URL("/rest/v1/rpc/revant_access_state", env.supabaseUrl()), {
      method: "POST",
      headers: { apikey: env.supabaseAnonKey(), "Content-Type": "application/json" },
      body: "{}",
      signal: AbortSignal.timeout(3500),
      cache: "no-store",
      redirect: "error",
    });
    if (response.ok) {
      const state: unknown = await response.json();
      if (state === "open" || state === "stopped") return state;
    }
  } catch {
    // Neither network details nor credentials belong in the maintenance response.
  }
  return "unknown";
}

export async function requireOpenService() {
  if (await accessState() !== "open") throw new Error("Service temporairement indisponible");
}
