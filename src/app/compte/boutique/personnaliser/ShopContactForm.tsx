"use client";

import { useActionState } from "react";
import {
  updateShopContacts,
  type ShopContactActionState,
} from "@/server/shops/contact-actions";

type Props = {
  countryCode: string;
  phone: string | null;
  whatsapp: string | null;
  instagram: string | null;
  tiktok: string | null;
  snapchat: string | null;
};

const INITIAL_STATE: ShopContactActionState = { error: null, success: null };

const fieldClassName =
  "mt-1.5 min-h-11 w-full rounded-xl border border-[var(--brand-border)] bg-[var(--brand-bg)] px-3.5 py-3 text-sm text-[var(--brand-text)] placeholder:text-[var(--brand-muted)] outline-none transition focus:border-[var(--brand-accent)] focus:ring-2 focus:ring-[var(--brand-accent)]/15";

const labelClassName = "block text-xs font-semibold text-[var(--brand-text)]";

export default function ShopContactForm({
  countryCode,
  phone,
  whatsapp,
  instagram,
  tiktok,
  snapchat,
}: Props) {
  const [state, formAction, pending] = useActionState(updateShopContacts, INITIAL_STATE);
  const phonePlaceholder = countryCode === "NE" ? "90 12 34 56 ou +227..." : "+indicatif numéro";

  return (
    <section
      id="contacts"
      className="mt-6 rounded-[26px] border border-[var(--brand-border)] bg-[var(--brand-surface)] p-4 shadow-sm sm:p-6"
    >
      <div className="mb-5">
        <p className="text-[9px] font-extrabold uppercase tracking-[0.2em] text-[var(--brand-accent)]">
          Informations de contact
        </p>
        <h2 className="mt-1 text-base font-extrabold text-[var(--brand-text)]">
          Coordonnées et réseaux sociaux
        </h2>
        <p className="mt-1 text-xs leading-5 text-[var(--brand-muted)]">
          Ces informations apparaissent sur la vitrine publique de ta boutique.
        </p>
      </div>

      <form action={formAction} className="grid gap-x-4 gap-y-4 sm:grid-cols-2">
        <label className={labelClassName}>
          Téléphone
          <input
            name="phone"
            type="tel"
            autoComplete="tel"
            maxLength={25}
            defaultValue={phone ?? ""}
            placeholder={phonePlaceholder}
            className={fieldClassName}
          />
        </label>

        <label className={labelClassName}>
          WhatsApp
          <input
            name="whatsapp"
            type="tel"
            autoComplete="tel"
            maxLength={25}
            defaultValue={whatsapp ?? ""}
            placeholder={phonePlaceholder}
            className={fieldClassName}
          />
        </label>

        <p className="text-[11px] leading-5 text-[var(--brand-muted)] sm:col-span-2 sm:-mt-2">
          Au Niger, un numéro local est enregistré avec +227. Pour un autre pays, saisis le numéro avec son indicatif international. Si WhatsApp reste vide, le numéro de téléphone sera utilisé.
        </p>

        <label className={labelClassName}>
          Instagram
          <input
            name="instagram"
            type="text"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={300}
            defaultValue={instagram ?? ""}
            placeholder="@boutique ou lien HTTPS"
            className={fieldClassName}
          />
        </label>

        <label className={labelClassName}>
          TikTok
          <input
            name="tiktok"
            type="text"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={300}
            defaultValue={tiktok ?? ""}
            placeholder="@boutique ou lien HTTPS"
            className={fieldClassName}
          />
        </label>

        <label className={`${labelClassName} sm:col-span-2`}>
          Snapchat
          <input
            name="snapchat"
            type="text"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={300}
            defaultValue={snapchat ?? ""}
            placeholder="Pseudo ou lien HTTPS"
            className={fieldClassName}
          />
        </label>

        {state.error && (
          <p role="alert" className="text-sm text-red-600 sm:col-span-2">
            {state.error}
          </p>
        )}
        {state.success && (
          <p role="status" className="text-sm text-green-700 sm:col-span-2">
            {state.success}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="min-h-11 rounded-full bg-[var(--brand-accent)] px-5 py-3 text-sm font-bold text-[var(--brand-accent-contrast)] transition hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-accent)] disabled:cursor-not-allowed disabled:opacity-50 sm:col-span-2"
        >
          {pending ? "Enregistrement..." : "Enregistrer les coordonnées"}
        </button>
      </form>
    </section>
  );
}
