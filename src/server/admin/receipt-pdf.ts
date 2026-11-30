import "server-only";
import { Buffer } from "node:buffer";

export type ReceiptSnapshot = {
  buyerName: string;
  orderNumber: string;
  orderCreatedAt: string;
  currency: string;
  subtotal: number;
  deliveryFee: number;
  total: number;
  verificationUrl: string;
  items: Array<{
    productName: string;
    variantLabel: string | null;
    shopName: string | null;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
  payments: Array<{
    provider: string;
    paidAt: string | null;
    maskedReference: string | null;
    amount: number;
  }>;
  note: string;
};

const WIN_ANSI_SPECIAL: Record<string, number> = {
  "€": 0x80, "‚": 0x82, "ƒ": 0x83, "„": 0x84, "…": 0x85,
  "†": 0x86, "‡": 0x87, "ˆ": 0x88, "‰": 0x89, "Š": 0x8a,
  "‹": 0x8b, "Œ": 0x8c, "Ž": 0x8e, "‘": 0x91, "’": 0x92,
  "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97,
  "˜": 0x98, "™": 0x99, "š": 0x9a, "›": 0x9b, "œ": 0x9c,
  "ž": 0x9e, "Ÿ": 0x9f, " ": 0xa0,
};

function winAnsiBytes(value: string): number[] {
  const bytes: number[] = [];
  for (const char of value) {
    const code = char.codePointAt(0) ?? 63;
    if (WIN_ANSI_SPECIAL[char] !== undefined) bytes.push(WIN_ANSI_SPECIAL[char]);
    else if (code <= 0x7f || (code >= 0xa0 && code <= 0xff)) bytes.push(code);
    else if (char === "’" || char === "‘") bytes.push(0x27);
    else if (char === "–" || char === "—") bytes.push(0x2d);
    else bytes.push(0x3f);
  }
  return bytes;
}

function pdfText(value: string): string {
  return "<" + winAnsiBytes(value).map((byte) => byte.toString(16).padStart(2, "0")).join("") + ">";
}

function money(value: number, currency: string): string {
  const digits = currency === "XOF" ? 0 : 2;
  return new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(Number.isFinite(value) ? value : 0) + " " + currency;
}

function date(value: string | null | undefined): string {
  if (!value) return "Non renseignée";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Non renseignée";
  return new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Niamey",
  }).format(parsed);
}

function color(hex: string): string {
  const normalized = hex.replace("#", "");
  const r = parseInt(normalized.slice(0, 2), 16) / 255;
  const g = parseInt(normalized.slice(2, 4), 16) / 255;
  const b = parseInt(normalized.slice(4, 6), 16) / 255;
  return [r, g, b].map((part) => part.toFixed(3)).join(" ");
}

function buildPageCommands(
  snapshot: ReceiptSnapshot,
  documentNumber: string,
  issuedAt: string,
  pageIndex: number,
  pageCount: number,
): string {
  const commands: string[] = [];
  const text = (x: number, y: number, value: string, size = 10, bold = false, hex = "#191919") => {
    commands.push(`${color(hex)} rg BT /${bold ? "F2" : "F1"} ${size} Tf 1 0 0 1 ${x} ${y} Tm ${pdfText(value)} Tj ET`);
  };
  const line = (x1: number, y1: number, x2: number, y2: number) => {
    commands.push(`0.88 0.87 0.84 RG 0.7 w ${x1} ${y1} m ${x2} ${y2} l S`);
  };

  text(40, 795, "REVANT", 22, true, "#F28A24");
  text(40, 770, "REÇU DE PAIEMENT", 14, true);
  text(40, 748, "Document : " + documentNumber, 9, false, "#555555");
  text(350, 748, "Émis le : " + date(issuedAt), 9, false, "#555555");
  line(40, 735, 555, 735);

  if (pageIndex === 0) {
    text(40, 712, "COMMANDE", 8, true, "#77736D");
    text(40, 694, snapshot.orderNumber, 12, true);
    text(320, 712, "CLIENT", 8, true, "#77736D");
    text(320, 694, snapshot.buyerName.slice(0, 36), 11, true);
    text(40, 674, "Date de commande : " + date(snapshot.orderCreatedAt), 9, false, "#555555");
    text(40, 656, "Paiement(s) enregistré(s)", 9, true);
    snapshot.payments.slice(0, 2).forEach((payment, index) => {
      const details = `${payment.provider} · ${date(payment.paidAt)} · ${money(payment.amount, snapshot.currency)}`;
      text(40, 640 - index * 14, details.slice(0, 92), 8, false, "#555555");
    });
    if (snapshot.payments.length > 2) text(40, 612, `+${snapshot.payments.length - 2} autre(s) paiement(s)`, 8, false, "#555555");
  } else {
    text(40, 704, "COMMANDE " + snapshot.orderNumber + " — SUITE DES ARTICLES", 10, true);
  }

  const tableTop = pageIndex === 0 ? 590 : 670;
  text(40, tableTop, "ARTICLE", 8, true, "#77736D");
  text(340, tableTop, "QTÉ", 8, true, "#77736D");
  text(390, tableTop, "PRIX UNIT.", 8, true, "#77736D");
  text(485, tableTop, "TOTAL", 8, true, "#77736D");
  line(40, tableTop - 8, 555, tableTop - 8);

  const start = pageIndex * 16;
  const pageItems = snapshot.items.slice(start, start + 16);
  pageItems.forEach((item, index) => {
    const y = tableTop - 28 - index * 18;
    const name = (item.productName + (item.variantLabel ? " · " + item.variantLabel : "")).slice(0, 44);
    text(40, y, name, 8, false);
    text(344, y, String(item.quantity), 8);
    text(390, y, money(item.unitPrice, snapshot.currency).slice(0, 14), 8);
    text(485, y, money(item.lineTotal, snapshot.currency).slice(0, 14), 8);
    if (item.shopName) text(40, y - 10, ("Boutique : " + item.shopName).slice(0, 60), 6, false, "#77736D");
  });

  if (pageIndex === pageCount - 1) {
    const summaryY = Math.max(160, tableTop - 54 - pageItems.length * 18 - 26);
    line(345, summaryY + 18, 555, summaryY + 18);
    text(355, summaryY, "Sous-total", 9, false, "#555555");
    text(485, summaryY, money(snapshot.subtotal, snapshot.currency), 9, true);
    text(355, summaryY - 18, "Livraison", 9, false, "#555555");
    text(485, summaryY - 18, money(snapshot.deliveryFee, snapshot.currency), 9, true);
    line(345, summaryY - 27, 555, summaryY - 27);
    text(355, summaryY - 48, "TOTAL PAYÉ", 11, true, "#9A4D0A");
    text(465, summaryY - 48, money(snapshot.total, snapshot.currency), 12, true, "#9A4D0A");
    text(40, 92, snapshot.note.slice(0, 110), 7, false, "#77736D");
    text(40, 74, "Vérification publique : " + snapshot.verificationUrl, 5.5, false, "#77736D");
  }

  line(40, 58, 555, 58);
  text(40, 42, "REVANT · Niger", 8, true, "#77736D");
  text(440, 42, `Page ${pageIndex + 1}/${pageCount}`, 8, false, "#77736D");
  return commands.join("\n");
}

export function buildReceiptPdf(snapshot: ReceiptSnapshot, documentNumber: string, issuedAt: string): Buffer {
  if (!snapshot || !Array.isArray(snapshot.items) || !Array.isArray(snapshot.payments) || !snapshot.verificationUrl) {
    throw new Error("Contenu du reçu invalide.");
  }
  const pageCount = Math.max(1, Math.ceil(snapshot.items.length / 16));
  const objects: string[] = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
  ];
  const kids: string[] = [];
  for (let pageIndex = 0; pageIndex < pageCount; pageIndex++) {
    const pageId = 5 + pageIndex * 2;
    const contentId = pageId + 1;
    kids.push(`${pageId} 0 R`);
    const stream = buildPageCommands(snapshot, documentNumber, issuedAt, pageIndex, pageCount);
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`);
    objects.push(`<< /Length ${Buffer.byteLength(stream, "ascii")} >>\nstream\n${stream}\nendstream`);
  }
  objects[1] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${pageCount} >>`;
  let output = "%PDF-1.4\n%REVANT\n";
  const offsets: number[] = [0];
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(output, "ascii"));
    output += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(output, "ascii");
  output += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let index = 1; index < offsets.length; index++) output += offsets[index].toString().padStart(10, "0") + " 00000 n \n";
  output += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(output, "ascii");
}
