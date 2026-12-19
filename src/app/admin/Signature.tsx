import { useId } from "react";

// A folded stack of transparent lenses. The paths scale with the viewport and
// use the selected palette without a canvas, frame loop or external assets.
export default function Signature() {
  const id = useId();
  return (
    <svg className="rv-sculpture" viewBox="0 0 500 320" fill="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={id} x1=".1" y1=".12" x2=".88" y2=".9">
          <stop stopColor="#fff" />
          <stop offset=".22" stopColor="var(--studio-light)" />
          <stop offset=".41" stopColor="var(--studio-color)" stopOpacity=".34" />
          <stop offset=".52" stopColor="#fff" stopOpacity=".86" />
          <stop offset=".67" stopColor="var(--studio-color)" stopOpacity=".65" />
          <stop offset=".93" stopColor="var(--studio-light)" />
          <stop offset="1" stopColor="#fff" />
        </linearGradient>
        <path
          id={id + "-lens"}
          d="M-129 -26 C-135 -86 -67 -114 4 -95 C76 -76 152 -16 135 39 C116 97 29 98 -34 76 C-81 59 -125 12 -129 -26Z"
        />
      </defs>
      <g transform="translate(250 160) rotate(-22)">
        <ellipse rx="235" ry="97" stroke="var(--studio-light)" strokeOpacity=".22" strokeDasharray="2 6" />
        <ellipse rx="217" ry="89" stroke="var(--studio-light)" strokeOpacity=".25" />
        <circle cx="217" r="3.5" fill="var(--studio-light)" />
        <circle cx="-145" cy="-66" r="2.5" fill="white" />
        {Array.from({ length: 60 }, (_, i) => (
          <use
            key={i}
            href={"#" + id + "-lens"}
            transform={"translate(" + (i * 2.55 - 75) + " 0) rotate(" + (i * 2.45 - 68) + ")"}
            stroke={"url(#" + id + ")"}
            strokeWidth={i % 6 === 0 ? 1.65 : 1.12}
            fill={"url(#" + id + ")"}
            fillOpacity=".022"
          />
        ))}
      </g>
    </svg>
  );
}
