"use client";

import { useState } from "react";
import { setShopCertificationAction, setShopProfessionalStatusAction } from "@/server/admin/certification-actions";

export default function CertificationShopActions({
  shopId,
  isCertified,
  isPro,
  kycApproved,
}: {
  shopId: string;
  isCertified: boolean;
  isPro: boolean;
  kycApproved: boolean;
}) {
  const [note, setNote] = useState("");
  const validNote = note.trim().length >= 5 && note.trim().length <= 500;

  return (
    <div className="mt-4 space-y-3 border-t border-[#E8E3DC] pt-4">
      <label className="block text-xs font-semibold text-[#475467]">
        Motif administratif obligatoire
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          minLength={5}
          maxLength={500}
          rows={2}
          placeholder="Ex. Dossier et justificatifs examinés, décision validée."
          className="mt-1.5 w-full resize-y rounded-xl border border-[#D9D2C8] bg-white px-3 py-2.5 text-sm text-[#202939] outline-none focus:border-[#2563EB]"
        />
      </label>
      {!kycApproved && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
          Le vendeur doit d’abord avoir un dossier KYC approuvé. L’approbation KYC ne certifie plus automatiquement ses boutiques.
        </p>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        <form action={setShopCertificationAction}>
          <input type="hidden" name="shopId" value={shopId} />
          <input type="hidden" name="action" value={isCertified ? "revoke" : "approve"} />
          <input type="hidden" name="note" value={note} />
          <button
            type="submit"
            disabled={!validNote || (!isCertified && !kycApproved)}
            className="w-full rounded-xl bg-blue-600 px-4 py-3 text-xs font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isCertified ? "Révoquer la certification bleue" : "Certifier cette boutique"}
          </button>
        </form>
        <form action={setShopProfessionalStatusAction}>
          <input type="hidden" name="shopId" value={shopId} />
          <input type="hidden" name="isPro" value={isPro ? "false" : "true"} />
          <input type="hidden" name="note" value={note} />
          <button
            type="submit"
            disabled={!validNote || (!isPro && !kycApproved)}
            className="w-full rounded-xl bg-[#202939] px-4 py-3 text-xs font-bold text-white transition hover:bg-[#344054] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isPro ? "Retirer le statut professionnel" : "Passer en boutique professionnelle"}
          </button>
        </form>
      </div>
      <p className="text-[10px] leading-5 text-[#667085]">
        La certification bleue, le statut professionnel et le statut Premium doré sont trois informations distinctes.
      </p>
    </div>
  );
}
