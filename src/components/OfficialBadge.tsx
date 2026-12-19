import { BadgeCheck } from "lucide-react";
export default function OfficialBadge({ tier }: { tier?: string | null }) {
  if (tier !== "pro" && tier !== "certified") return null;
  const pro = tier === "pro",
    label = pro ? "Pro Revant" : "Certifié par Revant";
  return (
    <span className="inline-flex shrink-0 align-middle mx-1" title={label} role="img" aria-label={label}>
      {pro ? (
        <span
          style={{
            width: 17,
            height: 17,
            borderRadius: "50%",
            background: "radial-gradient(circle at 30% 23%,#fff6bb,#f3bb36 43%,#b77909 85%)",
            border: "1px solid #be851a",
          }}
        />
      ) : (
        <BadgeCheck size={21} fill="#1478ed" color="white" aria-hidden />
      )}
    </span>
  );
}
