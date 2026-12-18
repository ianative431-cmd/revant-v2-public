// Theme-aware illustrations. No remote asset or image request on navigation.
export default function Scene({ shop = false }: { shop?: boolean }) {
  return (
    <svg
      className="desk-scene"
      viewBox="0 0 180 150"
      fill="none"
      aria-hidden="true"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <g stroke="#ffffff" opacity=".13" strokeWidth="1.3">
        <path d="m8 91 67-39-5-38m-31 65 68 40 70-42M88 4l5 36 84 46m-42-67-27 16 76 40m-51 80-89-52-39 21m10 11 38-21m120 13-32-19" />
        <circle cx="127" cy="74" r="61" strokeDasharray="1 6" />
      </g>
      <ellipse cx="103" cy="128" rx="70" ry="11" fill="#000" opacity=".36" />
      {shop ? (
        <g>
          <path d="M27 112 99 84l70 24-69 32z" fill="#545957" />
          <path d="M27 112v6l73 28v-6z" fill="#363a39" />
          <path d="M100 140v6l69-32v-6z" fill="#717975" />
          <path d="M43 110V49l59 20v62z" fill="#e5e8e4" />
          <path d="m102 69 51-26v64l-51 24z" fill="#9baba6" />
          <path d="m43 49 52-24 58 18-51 26z" fill="#f5f6ef" />
          <path d="M51 110V77l18 6v34m6 1V86l21 7v33" fill="#24302f" stroke="#fff" strokeWidth="2" />
          <path d="m55 101 11-13m13 20 13-14m-11 22 12-14" stroke="#526965" strokeWidth="3" />
          <path d="m110 119 35-17V67l-35 17z" fill="#34413e" stroke="#bfcac6" strokeWidth="2" />
          <path d="m120 107 22-32m-12 32 12-18" stroke="#607670" strokeWidth="4" />
          <path d="m39 48 57-27 60 20v7l-54 26-63-21z" fill="currentColor" />
          <path d="m39 48 63 21v5L39 53z" fill="#000" opacity=".15" />
          <path d="m50 46 46-21 49 16-44 22z" fill="#26302e" />
          <path d="m39 53 63 21 8 14-81-27z" fill="#fafbf4" />
          {Array.from({ length: 6 }, (_, i) => (
            <g key={i}>
              <path
                d={`M${39 + i * 10.5} ${53 + i * 3.5} l10.5 3.5 ${-7 + i * 3} ${9 + i} -13.5 -4.5Z`}
                fill={i % 2 ? "#fafbf3" : "currentColor"}
              />
              <path
                d={`M${29 + i * 13.5} ${61 + i * 4.5}l13.5 4.5v3q0 12-13.5-4.5Z`}
                fill={i % 2 ? "#dddfd8" : "currentColor"}
              />
            </g>
          ))}
          <path d="m102 74 54-26 7 13-53 27z" fill="currentColor" />
          <path d="m110 88 53-27v8l-53 26z" fill="currentColor" />
          <path d="m110 88 53-27v8l-53 26z" fill="#000" opacity=".24" />
          <path d="m129 84 17-9v12l-17 9z" fill="currentColor" stroke="#25312f" />
          <path d="m69 36 30 10V23L69 13z" fill="currentColor" stroke="#232923" strokeWidth="2" />
          <path d="m79 33 0-12 6 2q7 3 0 7l-6-2m5 2 5 6" stroke="#1d241f" strokeWidth="2.8" />
        </g>
      ) : (
        <g>
          <path
            d="M7 122q-3-13 20-20M20 136q31 14 55-4m69-5q39-14 16-35t-7-40"
            stroke="currentColor"
            strokeWidth="2"
            strokeDasharray="4 6"
          />
          <path d="M152 54s-17-15-17-26a17 17 0 0 1 34 0c0 11-17 26-17 26Z" fill="currentColor" />
          <circle cx="152" cy="28" r="7" fill="#29312f" />
          <path d="m30 91 68 31 63-29-65-26z" fill="#212728" />
          <path d="m27 45 48-20 69 24-50 23z" fill="#fafbf4" />
          <path d="M27 45v51l67 30V72z" fill="#e2e6df" />
          <path d="m94 72 50-23v52l-50 25z" fill="#acb8b2" />
          <path d="m27 85 67 29v12L27 96z" fill="currentColor" />
          <path d="m94 87 49-23 16 9 10 21v17l-48 25-27-11z" fill="currentColor" />
          <path d="m94 87 26 10 1 39-27-11z" fill="#171d19" opacity=".21" />
          <path d="m120 97 39-24-22-7-43 21z" fill="white" opacity=".32" />
          <path d="m124 99 33-20 8 16-37 20zm-25-7 17 7 6 15-23-10z" fill="#293635" />
          <path d="m132 107 14-18m-7 18 15-20" stroke="#536662" strokeWidth="3" />
          <path d="m126 132 44-22m-42 13 4-2m30-16 4-2" stroke="#e8ebe4" strokeWidth="4" />
          <path d="m139 119 16-8" stroke="#24332b" strokeWidth="4" />
          {[
            [48, 103],
            [108, 128],
          ].map(([x, y]) => (
            <g key={x} transform={`translate(${x} ${y}) skewY(20)`}>
              <ellipse cx="4" cy="-3" rx="11" ry="13" fill="#101513" />
              <ellipse rx="11" ry="13" fill="#29312d" />
              <ellipse rx="5.5" ry="6.5" fill="#d9e0d9" />
              <circle r="2.8" fill="#758379" />
            </g>
          ))}
          <text
            x="36"
            y="64"
            transform="skewY(22)"
            fill="#222926"
            fontSize="14"
            fontWeight="900"
            letterSpacing="-.7"
          >
            Revant
          </text>
          <path d="m6 55 14 6M1 68l19 8M8 86l10 4" stroke="currentColor" strokeWidth="3" />
        </g>
      )}
      <path d="M34 11v12m-6-6h12m74-10v6m-3-3h6" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}
