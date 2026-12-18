"use client";
import { ArrowUpRight } from "lucide-react";
import Image from "next/image";
import { useState, useRef, useEffect } from "react";
import { banners, homeBanner } from "@/lib/home-banner";
import { publishBanner } from "./actions";

async function compress(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 12 * 1024 * 1024)
    throw Error();
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = 1440;
  canvas.height = 800;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    throw Error();
  }
  const scale = Math.max(1440 / bitmap.width, 800 / bitmap.height);
  const w = bitmap.width * scale,
    h = bitmap.height * scale;
  ctx.drawImage(bitmap, (1440 - w) * 0.72, (800 - h) * 0.31, w, h);
  bitmap.close();
  for (const quality of [0.88, 0.72, 0.55]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (blob && blob.size < 850000) return blob;
  }
  throw Error();
}
export default function Banner({ current }: { current: ReturnType<typeof homeBanner> }) {
  const [live, setLive] = useState(current);
  const [choice, pick] = useState(current);
  const photo = useRef<Blob | null>(null);
  const [busy, lock] = useState(false);
  const [status, message] = useState("");
  const [confirm, ask] = useState(false);
  useEffect(
    () => () => {
      if (choice.src.startsWith("blob:")) URL.revokeObjectURL(choice.src);
    },
    [choice],
  );
  function choose(next: typeof choice) {
    ask(false);
    message("");
    pick(next);
  }
  async function preview(file: File) {
    lock(true);
    try {
      const blob = await compress(file);
      photo.current = blob;
      choose({ id: "photo", src: URL.createObjectURL(blob), name: "Ma photo" });
    } catch {
      message("Choisis une photo JPEG, PNG ou WebP de 12 Mo maximum.");
    } finally {
      lock(false);
    }
  }
  async function publish() {
    lock(true);
    ask(false);
    const body = new FormData();
    body.set("choice", choice.id);
    if (choice.id === "photo" && photo.current) body.set("photo", photo.current, "banner.jpg");
    try {
      const result = await publishBanner(body);
      if (result.error || !result.value) {
        message(result.error || "Publication impossible.");
        return;
      }
      const saved = homeBanner(result.value);
      setLive(saved);
      choose(saved);
      message("Bannière publiée sur Revant.");
    } catch {
      message("Vérifie ta connexion et recharge la page pour contrôler la publication.");
    } finally {
      lock(false);
    }
  }
  return (
    <section id="panel1" className="studio-panel">
      <h2>Bannière de Revant</h2>
      <small>En ligne · {live.name}</small>
      <div className="studio-grid">
        <div className="studio-preview" data-mode={choice.id}>
          <Image src={choice.src} fill alt={choice.name} unoptimized />
          <strong>
            Donne une
            <br />
            seconde vie
            <br />à <em>ton style.</em>
          </strong>
          <span>
            Vendre <ArrowUpRight className="inline" size={15} aria-hidden />
          </span>
        </div>
        <fieldset disabled={busy} className="studio-options">
          <legend>Aperçu · {choice.name}</legend>
          <div className="studio-row">
            {banners.map((b) => (
              <button key={b.id} aria-pressed={choice.id === b.id} onClick={() => choose(b)}>
                {b.name}
              </button>
            ))}
          </div>
          <label>
            Importer une photo
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void preview(file);
              }}
            />
          </label>
          <small>
            JPEG, PNG ou WebP · 12 Mo max. Place le sujet à droite. La photo publiée sera publique.
          </small>
          {confirm ? (
            <>
              <strong>Remplacer la bannière pour tous les visiteurs ?</strong>
              <div className="studio-row">
                <button onClick={() => choose(live)}>Annuler</button>
                <button className="studio-action" onClick={publish}>
                  Confirmer
                </button>
              </div>
            </>
          ) : (
            <button className="studio-action" disabled={choice.id === live.id} onClick={() => ask(true)}>
              Publier la bannière
            </button>
          )}
          <div role="status">{busy ? "Traitement…" : status}</div>
        </fieldset>
      </div>
    </section>
  );
}
