import { BadgeCheck } from "lucide-react";
export default function OfficialBadge({ tier }: { tier?: string | null }) {
  if (tier !== "pro" && tier !== "certified") return null;
  const pro = tier === "pro",
    label = pro ? "Pro Revant" : "Certifié par Revant";
  return (
    <span className="inline-flex shrink-0 align-middle mx-1" title={label} role="img" aria-label={label}>
      <BadgeCheck size={21} fill={pro ? "#c58b0a" : "#1478ed"} color="white" aria-hidden />
    </span>
  );
}
