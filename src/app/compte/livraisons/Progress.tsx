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
        <div aria-hidden className="flex gap-1.5">
          {[1, 2, 3, 4, 5].map((index) => (
            <span
              key={index}
              className="h-1.5 flex-1 rounded-full"
              style={{ background: index <= step ? "var(--brand-accent-text)" : "var(--brand-border)" }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
