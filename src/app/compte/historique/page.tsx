import AccountHeader from "@/components/account/AccountHeader";
import Link from "next/link";
import { ChevronRight, ReceiptText, ShoppingBag, Store, Truck } from "lucide-react";
import { requireUserWithLegalConsent } from "@/server/legal/consent";

const HISTORY_LINKS = [
  {
    href: "/compte/commandes",
    title: "Mes achats",
    description: "Commandes, livraisons et suivi des achats",
    Icon: ShoppingBag,
  },
  {
    href: "/compte/recus",
    title: "Mes reçus",
    description: "Documents des commandes livrées",
    Icon: ReceiptText,
  },
  {
    href: "/compte/boutique/commandes",
    title: "Mes ventes",
    description: "Commandes reçues par ta boutique",
    Icon: Store,
  },
  {
    href: "/compte/livraisons",
    title: "Mes livraisons",
    description: "Missions et tournées des livreurs activés",
    Icon: Truck,
  },
];

export default async function HistoriquePage() {
  await requireUserWithLegalConsent();

  return (
    <main className="desk narrow studio">
      <div>
        <AccountHeader title="Historique" back="/parametres" />
        <div className="studio-index">
          {HISTORY_LINKS.map(({ href, title, description, Icon }) => (
            <Link key={href} href={href} prefetch={false}>
              <span>
                <Icon size={22} aria-hidden />
              </span>
              <div>
                <strong>{title}</strong>
                <p>{description}</p>
              </div>
              <ChevronRight size={18} aria-hidden />
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
