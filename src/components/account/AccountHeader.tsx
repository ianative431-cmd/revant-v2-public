import type { ReactNode } from "react";
import { BackLink } from "@/components/layout/LocalTabs";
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
      <BackLink href={back} className="desk-icon" aria-label="Retour à la page précédente">
        <ArrowLeft size={21} aria-hidden />
      </BackLink>
      <h1>{title}</h1>
      {children || <span />}
    </header>
  );
}
