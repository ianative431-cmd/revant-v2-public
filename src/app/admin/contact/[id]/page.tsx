import Link from "next/link";
import { contactForStaff } from "@/server/support/direct";
import ContactForm from "@/app/compte/contact/ContactForm";
export default async function Inbox({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const request = await contactForStaff(id);
  return (
    <section className="rv-card mx-auto grid max-w-2xl gap-5">
      <Link href="/compte/notifications">← Notifications</Link>
      <h1>Message à Revant</h1>
      <p className="whitespace-pre-wrap rounded-xl bg-brand-bg p-4">{request.text}</p>
      {request.answered ? (
        <p role="status">L’équipe a déjà répondu à ce message.</p>
      ) : (
        <ContactForm id={id} />
      )}
    </section>
  );
}
