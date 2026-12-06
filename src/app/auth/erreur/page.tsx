type Props = {
  searchParams: Promise<{ flow?: string; reason?: string; code?: string }>;
};

export default async function AuthErrorPage({ searchParams }: Props) {
  const { flow, reason, code } = await searchParams;
  const isAdmin = flow === "admin";
  const destination = isAdmin ? "/admin-connexion" : "/connexion";
  const messages: Record<string, string> = {
    not_admin: "Ce compte Google n'est pas autorisé à ouvrir l'espace super-administrateur.",
    callback: "Google n'a pas renvoyé le code de connexion à Revant. Vérifie l'adresse de retour configurée dans Google et Supabase.",
    exchange: "Google a répondu, mais Supabase n'a pas pu créer la session. Vérifie la configuration de connexion.",
    session: "Le code Google a été reçu, mais la session utilisateur n'a pas pu être créée.",
  };
  const rawMessage = code === "pkce_code_verifier_not_found"
    ? "Le navigateur qui a ouvert Google n'a pas conservé la preuve de connexion. Relance la connexion depuis le même navigateur. Si tu utilises l'application Android, le retour du navigateur vers l'application doit être vérifié."
    : messages[reason ?? ""] ?? "La connexion Google n'a pas abouti. Vérifie que le fournisseur Google est activé et que l'adresse de retour est autorisée.";

  const marketplaceMessages: Record<string, string> = {
    callback: "Le fournisseur de connexion n’a pas renvoyé de code. Réessaie depuis le même navigateur.",
    exchange: "La session n’a pas pu être créée. Relance la connexion.",
    session: "La session utilisateur n’a pas pu être retrouvée. Réessaie.",
  };
  const message = isAdmin ? rawMessage : code === "pkce_code_verifier_not_found"
    ? "Relance la connexion depuis le même navigateur ou la même application."
    : marketplaceMessages[reason ?? ""] ?? "La connexion n’a pas abouti. Réessaie ou utilise une autre méthode.";

  return (
    <main className={isAdmin ? "min-h-screen bg-[#0B0B10] px-5 py-10 text-white flex items-center justify-center" : "min-h-screen bg-brand-bg px-5 py-10 text-brand-text flex items-center justify-center"}>
      <section className={isAdmin ? "w-full max-w-md rounded-3xl border border-white/10 bg-white/[0.04] p-7" : "w-full max-w-md rounded-3xl border border-brand-border bg-brand-surface p-7 shadow-sm"}>
        <h1 className="text-xl font-semibold">{isAdmin ? "Connexion Google impossible" : "Connexion impossible"}</h1>
        <p role="alert" className={isAdmin ? "mt-3 text-sm text-white/70" : "mt-3 text-sm text-brand-muted"}>{message}</p>
        <a href={destination} className={isAdmin ? "mt-6 inline-flex rounded-full bg-white px-5 py-3 text-sm font-semibold text-black" : "mt-6 inline-flex rounded-full bg-brand-accent px-5 py-3 text-sm font-semibold text-white"}>Réessayer</a>
      </section>
    </main>
  );
}
