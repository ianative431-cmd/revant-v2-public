import Link from "next/link";
import { getCurrentUser } from "@/server/auth/session";
import ContactForm from "./ContactForm";
export default async function Contact() {
  const user = await getCurrentUser();
  return (
    <main className="min-h-screen bg-brand-bg px-4 py-24 text-brand-text">
      <section className="mx-auto grid max-w-lg gap-5 rounded-3xl border border-brand-border bg-brand-surface p-6">
        <h1 className="text-2xl font-bold">Contacter Revant</h1>
        {user ? (
          <>
            <p className="text-sm">
              Les administrateurs recevront ton message. La réponse arrivera dans tes notifications.
            </p>
            <ContactForm />
            <Link className="underline" href="/compte/notifications">
              Mes notifications
            </Link>
          </>
        ) : (
          <Link className="underline" href="/connexion">
            Me connecter pour envoyer un message
          </Link>
        )}
        <a className="text-sm underline" href="mailto:ianative431@gmail.com">
          Écrire par e-mail
        </a>
      </section>
    </main>
  );
}
