import type { ReactNode } from "react";
import { ShieldCheck } from "lucide-react";
import Signature from "../admin/Signature";
import "./owner.css";

export default function OwnerFrame({ children, title }: { children: ReactNode; title: string }) {
  return (
    <main className="revant-super-admin-auth rv-owner-gate">
      <section>
        <header>
          <strong>
            <i>R</i>Revant
          </strong>
          <Signature />
          <span>
            <ShieldCheck size={17} /> Accès privé
          </span>
        </header>
        <div className="rv-keybox">
          <small>ESPACE SUPER ADMIN</small>
          <h1>{title}</h1>
          {children}
        </div>
      </section>
    </main>
  );
}
