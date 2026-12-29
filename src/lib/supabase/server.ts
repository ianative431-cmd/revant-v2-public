import { withDeadline } from "./request-deadline";
/**
 * Client Supabase utilisable UNIQUEMENT côté serveur (Server Components,
 * Route Handlers, Server Actions). Utilise la clé publique + les cookies
 * de session de l'utilisateur courant — respecte donc les règles RLS
 * définies en base pour CET utilisateur, jamais un accès admin.
 */
import { createServerClient, type CookieMethodsServer, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/types/database";

function serverClient(cookieMethods: CookieMethodsServer, signal?: AbortSignal) {
  // Utiliser les mêmes variables publiques que le navigateur en priorité :
  // une ancienne SUPABASE_ANON_KEY peut être obsolète ou pointer ailleurs.
  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    throw new Error(
      "Configuration Supabase serveur manquante : vérifier NEXT_PUBLIC_SUPABASE_URL et la clé publique Supabase dans l'environnement du service."
    );
  }

  return createServerClient<Database>(supabaseUrl, supabaseKey, {
    ...withDeadline(signal),
    cookies: cookieMethods,
  });
}

export async function createSupabaseServerClient(signal?: AbortSignal) {
  const store = await cookies();
  return serverClient({
    getAll: () => store.getAll(),
    setAll(changes) {
      try {
        changes.forEach(({ name, value, options }) => store.set(name, value, options));
      } catch {
        // Les Server Components sont en lecture seule. Le proxy assure le rafraîchissement.
      }
    },
  }, signal);
}

// Supabase emits cookies as soon as Auth succeeds. Keep them private to this
// request until the corresponding admin authorization has been verified.
export async function createSupabaseLoginClient(signal: AbortSignal) {
  const store = await cookies();
  const pending: { name: string; value: string; options: CookieOptions }[] = [];
  const supabase = serverClient({
    getAll: () => store.getAll(),
    setAll(changes) {
      pending.push(...changes);
    },
  }, signal);
  function commitSession() {
    signal.throwIfAborted();
    if (!pending.length) throw new Error("Missing login cookies");
    pending.forEach(({ name, value, options }) => store.set(name, value, options));
  }
  return { supabase, commitSession };
}
