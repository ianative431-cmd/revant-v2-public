"use client";

import Link from "next/link";
import { BackLink } from "@/components/layout/LocalTabs";
import { ArrowLeft, Download, Share2 } from "lucide-react";
import { useRef, useState } from "react";

type Line = { label: string; amount: string };
type Ticket = {
  number: string;
  reference: string;
  qr: string;
  ordered: string;
  delivered: string | null;
  subtotal: string;
  deliveryFee: string;
  total: string;
  items: Line[];
};

// Build a portable image locally. No customer profile or address is included.
async function exportTicket(ticket: Ticket, code: HTMLImageElement) {
  await code.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 880;
  const context = canvas.getContext("2d");
  if (!context) throw new Error();
  const lines = [
    ...ticket.items,
    { label: "Sous-total", amount: ticket.subtotal },
    { label: "Livraison", amount: ticket.deliveryFee },
  ];
  context.font = "26px sans-serif";
  const rows: Line[] = [];
  for (const { label, amount } of lines) {
    let part = "";
    for (const character of label) {
      if (context.measureText(part + character).width > 500) {
        rows.push({ label: part, amount: "" });
        part = "";
      }
      part += character;
    }
    rows.push({ label: part, amount });
  }
  canvas.height = 680 + rows.length * 44;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#171817";
  context.font = "bold 36px sans-serif";
  context.fillText("Revant · Reçu de commande", 48, 70);
  context.font = "26px sans-serif";
  context.fillText(ticket.number + " · " + ticket.ordered, 48, 120, 784);
  context.fillText("Livrée" + (ticket.delivered ? " le " + ticket.delivered : ""), 48, 163);
  let y = 232;
  for (const row of rows) {
    context.textAlign = "left";
    context.fillText(row.label, 48, y, 510);
    context.textAlign = "right";
    context.fillText(row.amount, 832, y, 265);
    y += 44;
  }
  context.textAlign = "left";
  context.font = "bold 32px sans-serif";
  context.fillText("Total    " + ticket.total, 48, y + 28, 784);
  context.drawImage(code, 320, y + 68, 240, 240);
  context.font = "22px sans-serif";
  context.fillText("Accès privé au reçu depuis ton compte Revant.", 48, y + 360);
  context.fillText("Ce reçu de livraison ne constitue pas une preuve de paiement.", 48, y + 398, 784);
  const filename = "Revant-" + ticket.reference + ".png";
  // WKWebView does not handle a download attribute like Safari. Offer Save to Files.
  if (document.documentElement.dataset.revantNative === "ios" && navigator.canShare) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (blob) {
      const files = [new File([blob], filename, { type: blob.type })];
      if (navigator.canShare({ files })) {
        try {
          await navigator.share({ files });
        } catch (error) {
          if (!(error instanceof DOMException && error.name === "AbortError")) throw error;
        }
        return;
      }
    }
  }
  const url = canvas.toDataURL("image/png");
  if (url === "data:,") throw new Error();
  const link = document.createElement("a");
  link.download = filename;
  link.href = url;
  link.click();
}

export default function ReceiptTicket(ticket: Ticket) {
  const [notice, setNotice] = useState("");
  const code = useRef<HTMLImageElement>(null);
  const fields = [
    ["Statut", "Livrée"],
    ["Date de livraison", ticket.delivered || "Non renseignée"],
    ["Sous-total", ticket.subtotal],
    ["Livraison", ticket.deliveryFee],
  ];
  async function share() {
    // Only the order summary is shared, never its private QR or URL.
    const text = "Revant · Commande " + ticket.number + " · " + ticket.total + " · Livraison confirmée";
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        setNotice("Résumé copié sans le lien privé.");
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        setNotice("Partage indisponible sur cet appareil.");
    }
  }
  return (
    <main className="receipt-page">
      <header>
        <BackLink href="/compte/commandes" aria-label="Retour à la page précédente">
          <ArrowLeft size={25} />
        </BackLink>
        <h1>Reçu de commande</h1>
      </header>
      <article>
        <div className="receipt-heading">
          <div>
            <h2>Revant · {ticket.number}</h2>
            <p>{ticket.ordered}</p>
          </div>
          <button aria-label="Partager le résumé sans le lien privé" onClick={share}>
            <Share2 size={22} />
          </button>
        </div>
        <dl>
          {fields.map(([name, value]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <ul>
          {ticket.items.map((item, index) => (
            <li key={index}>
              <span>{item.label}</span>
              <strong>{item.amount}</strong>
            </li>
          ))}
        </ul>
        <div className="receipt-total">
          Total<strong>{ticket.total}</strong>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- PNG du reçu généré côté serveur */}
        <img
          ref={code}
          src={ticket.qr}
          width={240}
          height={240}
          alt="QR code d’accès privé au reçu de commande"
        />
      </article>
      <p className="receipt-note">
        <strong>Accès privé</strong> Scanne ce code pour retrouver le reçu dans ton compte. Il confirme la
        livraison et ne constitue pas une preuve de paiement.
      </p>
      {notice && <p role="status">{notice}</p>}
      <div className="receipt-actions">
        <Link href="/compte/commandes">Mes commandes</Link>
        <button
          onClick={() => {
            if (code.current)
              void exportTicket(ticket, code.current).catch(() =>
                setNotice("Impossible de télécharger le reçu sur cet appareil."),
              );
          }}
        >
          <Download size={18} aria-hidden /> Télécharger
        </button>
      </div>
    </main>
  );
}
