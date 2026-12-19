export default function Wave() {
  return (
    <svg viewBox="0 0 560 220" preserveAspectRatio="xMidYMid slice" className="rv-wave" aria-hidden="true">
      {Array.from({ length: 38 }, (_, i) => (
        <path
          key={i}
          d={
            "M-45 " +
            (156 + i * 2) +
            " C115 " +
            (208 - i * 4) +
            " 132 " +
            (112 - i * 3) +
            " 225 " +
            (124 - i * 2) +
            " S364 " +
            (212 + i * 2) +
            " 440 " +
            (60 + i * 2) +
            " S574 " +
            (35 - i) +
            " 635 " +
            (47 + i * 3)
          }
          fill="none"
          stroke={i % 5 ? "var(--studio-light)" : "white"}
          opacity={0.18 + i * 0.014}
          strokeWidth={i % 5 ? 1 : 1.6}
        />
      ))}
    </svg>
  );
}
