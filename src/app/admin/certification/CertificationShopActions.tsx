"use client";

import { useState } from "react";
import { setShopCertificationAction } from "@/server/admin/certification-actions";

export default function CertificationShopActions({
  shopId,
  certificationStatus,
}: {
  shopId: string;
  certificationStatus: string | null;
}) {
  const [note, setNote] = useState("");
  const validNote = note.trim().length >= 5 && note.trim().length <= 500;

  if (certificationStatus !== "pending" && certificationStatus !== "approved") {
    return (
      <p className="mt-4 border-t border-[#E8E3DC] pt-4 text-xs text-[#667085]">
        {certificationStatus === "revoked" ? "Certification révoquée. Le vendeur devra déposer une nouvelle demande." :
          certificationStatus === "rejected" ? "Demande refusée. Le vendeur pourra présenter une nouvelle demande." :
          "Aucune demande de certification déposée par cette boutique."}
      </p>
    );
  }

  const submitButton = (action: "approve" | "reject" | "revoke", label: string, style: string) => (
    <button
      type="submit"
      name="action"
      value={action}
      disabled={!validNote}
      className={"w-full rounded-xl px-4 py-3 text-xs font-bold text-white transition disabled:cursor-not-allowed disabled:opacity-40 " + style}
    >
      {label}
    </button>
  );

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
          placeholder="Ex. Dossier et informations de la boutique examinés."
          className="mt-1.5 w-full resize-y rounded-xl border border-[#D9D2C8] bg-white px-3 py-2.5 text-sm text-[#202939] outline-none focus:border-[#2563EB]"
        />
      </label>
      <form action={setShopCertificationAction} className={certificationStatus === "pending" ? "grid gap-2 sm:grid-cols-2" : "grid"}>
        <input type="hidden" name="shopId" value={shopId} />
        <input type="hidden" name="note" value={note} />
        {certificationStatus === "pending" ? (
          <>
            {submitButton("approve", "Approuver et attribuer le badge bleu", "bg-blue-600 hover:bg-blue-700")}
            {submitButton("reject", "Refuser la demande", "bg-white !text-red-700 border border-red-200 hover:bg-red-50")}
          </>
        ) : submitButton("revoke", "Révoquer la certification bleue", "bg-[#202939] hover:bg-[#344054]")}
      </form>
      <p className="text-[10px] leading-5 text-[#667085]">
        La certification bleue est gratuite. Le statut professionnel et les avantages Premium sont gérés séparément.
      </p>
    </div>
  );
}
