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
  const action = certificationStatus === "approved" ? "revoke" : "approve";

  if (certificationStatus !== "pending" && certificationStatus !== "approved") {
    return (
      <p className="mt-4 border-t border-[#E8E3DC] pt-4 text-xs text-[#667085]">
        {certificationStatus === "revoked" ? "Certification révoquée. Le vendeur devra déposer une nouvelle demande." :
          certificationStatus === "rejected" ? "Demande refusée. Le vendeur pourra présenter une nouvelle demande." :
          "Aucune demande de certification déposée par cette boutique."}
      </p>
    );
  }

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
      <form action={setShopCertificationAction}>
        <input type="hidden" name="shopId" value={shopId} />
        <input type="hidden" name="action" value={action} />
        <input type="hidden" name="note" value={note} />
        <button
          type="submit"
          disabled={!validNote}
          className={"w-full rounded-xl px-4 py-3 text-xs font-bold text-white transition disabled:cursor-not-allowed disabled:opacity-40 " + (action === "approve" ? "bg-blue-600 hover:bg-blue-700" : "bg-[#202939] hover:bg-[#344054]")}
        >
          {action === "approve" ? "Approuver la demande et certifier" : "Révoquer la certification bleue"}
        </button>
      </form>
      <p className="text-[10px] leading-5 text-[#667085]">
        La certification bleue est gratuite. Le statut professionnel et les avantages Premium sont gérés séparément.
      </p>
    </div>
  );
}
