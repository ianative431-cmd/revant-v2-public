import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import "./account.css";

export default function AccountHeader({
  title,
  back = "/compte",
  children,
}: {
  title: string;
  back?: string;
  children?: ReactNode;
}) {
  return (
    <header className="desk-head">
      <Link
        href={back}
        className="desk-icon"
        aria-label={
          back === "/compte"
            ? "Mon compte"
            : back === "/compte/boutique"
              ? "Ma boutique"
              : back.endsWith("produits")
                ? "Mes annonces"
                : "Retour"
        }
      >
        <ArrowLeft size={21} aria-hidden />
      </Link>
      <h1>{title}</h1>
      {children || <span />}
    </header>
  );
}
