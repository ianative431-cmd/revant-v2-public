import AdminLoginForm from "@/components/auth/AdminLoginForm";
import Wave from "../admin/WorkspaceWave";

export default async function AdminConnexionPage({
  searchParams,
}: {
  searchParams: Promise<{ acces?: string; etat?: string; reason?: string }>;
}) {
  const { acces, etat, reason } = await searchParams;
  const marketing = acces === "marketing";
  const kind = marketing ? "marketing" : "team";
  const initialResult = etat ?? (reason === "key-required" ? reason : undefined);
  return (
    <main className="revant-super-admin-auth manual-login flex min-h-screen items-center justify-center px-5 py-8">
      <section className="w-full max-w-md">
        <div className="manual-title">
          <Wave />
          <p className="text-xs font-semibold uppercase tracking-[.22em]">Revant · Équipe</p>
          <h1 className="mt-3 text-2xl font-semibold">{marketing ? "Admin Marketing" : "Administrateur"}</h1>
          <p className="mt-2 text-sm">Utilise les identifiants remis par ton responsable.</p>
        </div>

        <AdminLoginForm key={kind} kind={kind} initialResult={initialResult}>
          <input type="hidden" name="accessScope" value="admin" />
          {marketing ? (
            <label className="grid gap-2 text-sm">
              Nom d’accès
              <input
                name="username"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                minLength={2}
                maxLength={60}
                required
                className="w-full rounded-xl border px-4 py-3"
              />
            </label>
          ) : (
            <>
              <label className="grid gap-2 text-sm">
                Nom
                <input
                  className="w-full rounded-xl border px-4 py-3"
                  required
                  name="lastName"
                  minLength={2}
                  maxLength={55}
                  autoComplete="family-name"
                  autoCorrect="off"
                  spellCheck={false}
                />
              </label>
              <label className="grid gap-2 text-sm">
                Prénom
                <input
                  className="w-full rounded-xl border px-4 py-3"
                  required
                  name="firstName"
                  minLength={2}
                  maxLength={55}
                  autoComplete="given-name"
                  autoCorrect="off"
                  spellCheck={false}
                />
              </label>
            </>
          )}
        </AdminLoginForm>
      </section>
    </main>
  );
}
