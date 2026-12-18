import { Package, Bike, Box, Truck, Check } from "lucide-react";
const steps = [
  ["Prépa.", Package],
  ["Livreur", Bike],
  ["Retrait", Box],
  ["Trajet", Truck],
  ["Remise", Check],
] as const;
import { deliveryProgress } from "@/lib/delivery-progress.mjs";

export default function Progress({
  status,
  delivery,
}: {
  status: string;
  delivery?: { status: string; requested_at?: string | null } | null;
}) {
  const { step, label, group } = deliveryProgress(status, delivery);
  return (
    <div className="space-y-2 text-left">
      <p
        className="text-sm font-bold"
        style={{ color: group === "incidents" ? "var(--brand-text)" : "var(--brand-accent-text)" }}
      >
        {label}
      </p>
      {step > 0 && (
        <ol aria-label="Étapes de livraison" className="desk-flow">
          {steps.map(([name, Icon], index) => (
            <li
              key={name}
              data-complete={index + 1 < step}
              aria-current={index + 1 === step ? "step" : undefined}
            >
              <span>
                <Icon size={16} />
              </span>
              {name}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
