"use client";

import { useRef, useState, useEffect } from "react";
import { saveAvatar } from "./avatar-actions";
import { Camera } from "lucide-react";
import { AVATAR_MAX_BYTES, AVATAR_OUTPUT_SIZE, AVATAR_ALLOWED_TYPES, initialsFromUser } from "@/lib/avatar";

type Status =
  | "idle"
  | "preparing"
  | "error-profile"
  | "error-storage"
  | "error-session"
  | "cropping"
  | "uploading"
  | "success"
  | "error-type"
  | "error-size"
  | "error-network"
  | "error-offline"
  | "error-generic";

const ERROR_MESSAGES: Record<string, string> = {
  "error-type": "Ce fichier n'est pas une image valide (JPEG, PNG ou WebP attendus).",
  "error-size": "L'image dépasse la taille maximale autorisée (20 Mo).",
  "error-network": "Le téléversement a échoué. Vérifie ta connexion et réessaie.",
  "error-offline": "Tu es hors ligne. Reconnecte-toi pour changer ta photo.",
  "error-generic": "Impossible de lire la photo sur cet appareil. Essaie une image JPEG, PNG ou WebP.",
  "error-profile": "Le profil n’a pas pu être enregistré. Réessaie.",
  "error-session": "Session expirée. Reconnecte-toi pour changer ta photo.",
  "error-storage": "Impossible d’enregistrer la photo dans le stockage. Réessaie.",
};

export default function AvatarUploader({
  initialAvatarUrl,
  email,
  phone,
}: {
  initialAvatarUrl: string | null;
  email?: string | null;
  phone?: string | null;
}) {
  const [avatarUrl, setAvatarUrl] = useState(initialAvatarUrl);
  const [status, setStatus] = useState<Status>("idle");
  const [pendingBlob, setPendingBlob] = useState<Blob | null>(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(
    () => () => {
      if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl);
    },
    [pendingPreviewUrl],
  );
  function handleFileSelected(file: File | undefined) {
    setMenuOpen(false);
    if (!file) return; // annulation ou permission refusée : pas de fausse erreur

    if (
      !AVATAR_ALLOWED_TYPES.includes(file.type.toLowerCase()) &&
      !(
        (!file.type || file.type === "application/octet-stream") &&
        /\.(jpe?g|webp|png|heic|heif|avif)$/i.test(file.name)
      )
    ) {
      setStatus("error-type");
      return;
    }
    if (file.size > AVATAR_MAX_BYTES) {
      setStatus("error-size");
      return;
    }

    setStatus("preparing");
    cropToSquare(file)
      .then((blob) => {
        setPendingBlob(blob);
        setPendingPreviewUrl(URL.createObjectURL(blob));
        setStatus("cropping");
      })
      .catch(() => setStatus("error-generic"));
  }

  function cancelCrop() {
    setPendingBlob(null);
    setPendingPreviewUrl(null);
    setStatus("idle");
  }

  async function persist(remove = false) {
    setConfirmDelete(false);
    if (!navigator.onLine) {
      setStatus("error-offline");
      return;
    }
    const form = new FormData();
    if (remove) form.set("intent", "delete");
    else if (pendingBlob) form.set("photo", pendingBlob, "avatar.jpg");
    else return;
    setStatus("uploading");
    try {
      const result = await saveAvatar(form);
      if (result.error) {
        setStatus(result.error);
        return;
      }
      setAvatarUrl(result.url);
      cancelCrop();
      setStatus(remove ? "idle" : "success");
    } catch {
      setStatus("error-network");
    }
  }
  const isBusy = status === "uploading" || status === "preparing";
  return (
    <div className="flex flex-col items-center gap-3 mb-6">
      <input
        ref={galleryInput}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-label="Choisir une photo"
        onChange={(e) => {
          handleFileSelected(e.currentTarget.files?.[0]);
          e.currentTarget.value = "";
        }}
      />
      <input
        ref={cameraInput}
        type="file"
        accept="image/*"
        capture="user"
        className="sr-only"
        tabIndex={-1}
        aria-label="Prendre une photo"
        onChange={(e) => {
          handleFileSelected(e.currentTarget.files?.[0]);
          e.currentTarget.value = "";
        }}
      />
      <div className="relative">
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          disabled={isBusy || !!pendingBlob}
          className="w-24 h-24 rounded-full overflow-hidden bg-brand-text/10 flex items-center justify-center text-xl font-semibold text-brand-text/70 border border-brand-text/15 disabled:opacity-60"
          aria-label="Modifier la photo de profil"
        >
          {pendingPreviewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={pendingPreviewUrl} alt="" className="w-full h-full object-cover" />
          ) : avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatarUrl} alt="Photo de profil" className="w-full h-full object-cover" />
          ) : (
            <span>{initialsFromUser(email, phone)}</span>
          )}
          {isBusy && (
            <span className="absolute inset-0 bg-brand-text/40 flex items-center justify-center text-white text-xs">
              …
            </span>
          )}
        </button>
        {!isBusy && !pendingBlob && (
          <span className="pointer-events-none absolute right-0 bottom-0 rounded-full bg-brand-accent text-white p-2">
            <Camera size={16} />
          </span>
        )}
        {menuOpen && !pendingBlob && (
          <div className="absolute z-10 top-full mt-2 left-1/2 -translate-x-1/2 bg-[var(--brand-surface)] border border-[var(--brand-border)] text-brand-text rounded-xl shadow-md text-sm overflow-hidden w-48">
            <button
              type="button"
              className="block w-full px-4 py-3 text-left border-b border-[var(--brand-border)] touch-manipulation"
              onClick={() => galleryInput.current?.click()}
            >
              Choisir dans la galerie
            </button>
            <button
              type="button"
              className="block w-full px-4 py-3 text-left touch-manipulation"
              onClick={() => cameraInput.current?.click()}
            >
              Prendre une photo
            </button>
            {avatarUrl && (
              <button
                type="button"
                className="w-full text-left px-4 py-3 hover:bg-[var(--brand-bg)] border-t border-[var(--brand-border)] text-red-600"
                onClick={() => {
                  setMenuOpen(false);
                  setConfirmDelete(true);
                }}
              >
                Supprimer la photo
              </button>
            )}
          </div>
        )}
      </div>

      {pendingBlob && !isBusy && (
        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={cancelCrop}
            className="min-h-11 px-4 py-2 rounded-full border border-brand-text/15 text-sm font-medium"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={() => persist()}
            className="min-h-11 px-4 py-2 rounded-full bg-brand-accent text-white text-sm font-medium"
          >
            {status.startsWith("error-") ? "Réessayer" : "Confirmer la photo"}
          </button>
        </div>
      )}

      {isBusy && (
        <p role="status" className="text-sm">
          {status === "preparing" ? "Préparation…" : "Enregistrement…"}
        </p>
      )}
      {status === "success" && <p className="text-xs text-green-700">Photo de profil mise à jour.</p>}
      {status.startsWith("error-") && (
        <p role="alert" className="text-xs text-red-600 text-center max-w-[220px]">
          {ERROR_MESSAGES[status]}
        </p>
      )}

      {confirmDelete && (
        <div className="fixed inset-0 bg-black/55 flex items-center justify-center z-20 px-6">
          <div className="bg-[var(--brand-surface)] text-brand-text border border-[var(--brand-border)] rounded-2xl p-5 w-full max-w-xs text-center shadow-xl">
            <p className="text-sm mb-4">Supprimer définitivement ta photo de profil ?</p>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="flex-1 py-2 rounded-full border border-[var(--brand-border)] text-sm"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => persist(true)}
                className="flex-1 py-2 rounded-full bg-red-600 text-white text-sm font-medium"
              >
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Recadrage carré centré + redimensionnement + compression, entièrement
 * côté navigateur (Canvas API native — aucune dépendance ajoutée).
 */
function cropToSquare(file: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const side = Math.min(img.width, img.height);
      const sx = (img.width - side) / 2;
      const sy = (img.height - side) / 2;

      const canvas = document.createElement("canvas");
      canvas.width = AVATAR_OUTPUT_SIZE;
      canvas.height = AVATAR_OUTPUT_SIZE;
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("canvas indisponible"));

      ctx.drawImage(img, sx, sy, side, side, 0, 0, AVATAR_OUTPUT_SIZE, AVATAR_OUTPUT_SIZE);
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("compression échouée"))),
        "image/jpeg",
        0.85,
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("image invalide"));
    };
    img.src = objectUrl;
  });
}
