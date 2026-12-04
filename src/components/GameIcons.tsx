import type { BirdType } from '../game/types';

export function AngrySlingEmblem() {
  return (
    <svg
      viewBox="0 0 540 168"
      className="w-full max-w-[496px] h-auto drop-shadow-[0_12px_18px_rgba(34,17,5,0.48)]"
      role="img"
      aria-label="怒鸟弹弓 Angry Sling"
    >
      <defs>
        <linearGradient id="plaqueWoodOuter" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#d97706" />
          <stop offset="100%" stopColor="#92400e" />
        </linearGradient>
        <linearGradient id="plaqueWoodInner" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fbbf24" />
          <stop offset="55%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>
      </defs>

      {/* Back crimson ribbon tails */}
      <path
        d="M42 108 L14 130 L48 136 L74 114 Z"
        fill="#991b1b"
        stroke="#2b180b"
        strokeWidth="4.5"
        strokeLinejoin="round"
      />
      <path
        d="M498 108 L526 130 L492 136 L466 114 Z"
        fill="#991b1b"
        stroke="#2b180b"
        strokeWidth="4.5"
        strokeLinejoin="round"
      />

      {/* Wooden carved banner shield */}
      <path
        d="M52 46 Q270 16 488 46 L474 128 Q270 150 66 128 Z"
        fill="url(#plaqueWoodOuter)"
        stroke="#2b180b"
        strokeWidth="6"
        strokeLinejoin="round"
      />
      <path
        d="M64 56 Q270 28 476 56 L464 118 Q270 138 76 118 Z"
        fill="url(#plaqueWoodInner)"
        stroke="#593317"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />

      {/* Subtle carved top sheen & woodgrain streaks */}
      <path
        d="M84 58 Q270 34 456 58"
        fill="none"
        stroke="rgba(255, 251, 235, 0.55)"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="M98 112 Q270 128 442 112"
        fill="none"
        stroke="rgba(120, 53, 15, 0.28)"
        strokeWidth="2.5"
        strokeLinecap="round"
      />

      {/* Brass wood nail studs */}
      <circle cx="80" cy="86" r="6.5" fill="#451a03" />
      <circle cx="78.5" cy="84.5" r="2.4" fill="#fef08a" />
      <circle cx="460" cy="86" r="6.5" fill="#451a03" />
      <circle cx="458.5" cy="84.5" r="2.4" fill="#fef08a" />

      {/* Emblem Red Bird perched at top center with side feathers */}
      <g transform="translate(270, 34)">
        <ellipse cx="-24" cy="-2" rx="10" ry="5" transform="rotate(-22)" fill="#b91c1c" stroke="#2b180b" strokeWidth="2.6" />
        <ellipse cx="-16" cy="-12" rx="9" ry="5" transform="rotate(-32)" fill="#dc2626" stroke="#2b180b" strokeWidth="2.8" />
        <circle cx="0" cy="0" r="24" fill="#dc2626" stroke="#2b180b" strokeWidth="4.5" />
        <ellipse cx="-6" cy="-11" rx="9" ry="5" transform="rotate(-22)" fill="rgba(255,220,220,0.35)" />
        <ellipse cx="2" cy="12" rx="15" ry="8.5" fill="#fde68a" />
        <circle cx="-5" cy="-2" r="5.6" fill="#fff" stroke="#2b180b" strokeWidth="2.2" />
        <circle cx="9.5" cy="-2" r="5.6" fill="#fff" stroke="#2b180b" strokeWidth="2.2" />
        <circle cx="-3.5" cy="-2" r="2.3" fill="#111827" />
        <circle cx="11" cy="-2" r="2.3" fill="#111827" />
        <path d="M-13.5 -9.5 L3 -5 L17.5 -10.5" fill="none" stroke="#18181b" strokeWidth="4.6" strokeLinecap="round" />
        <polygon points="1,2 18,6 2,11.5" fill="#f59e0b" stroke="#2b180b" strokeWidth="2.5" strokeLinejoin="round" />
      </g>

      {/* Main Title Lettering */}
      <text
        x="270"
        y="105"
        textAnchor="middle"
        fill="#fffdf5"
        stroke="#2b180b"
        strokeWidth="9.5"
        paintOrder="stroke fill"
        style={{ fontFamily: 'Fredoka, "Noto Sans SC", sans-serif', fontWeight: 900, fontSize: '49px', letterSpacing: '4px' }}
      >
        怒鸟弹弓
      </text>

      {/* Subtle carved English sub-plaque */}
      <rect
        x="175"
        y="126"
        width="190"
        height="28"
        rx="10"
        fill="#593317"
        stroke="#2b180b"
        strokeWidth="3.5"
      />
      <text
        x="270"
        y="145"
        textAnchor="middle"
        fill="#fef08a"
        style={{ fontFamily: 'Fredoka, sans-serif', fontWeight: 700, fontSize: '15px', letterSpacing: '2.5px' }}
      >
        ANGRY SLING
      </text>
    </svg>
  );
}

export function BirdBadgeSvg({
  type,
  size = 28,
}: {
  type: BirdType;
  size?: number;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true">
      {type === 'yellow' ? (
        <>
          <path
            d="M18 4 L32 29 Q18 33 4 29 Z"
            fill="#facc15"
            stroke="#2b180b"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <ellipse cx="18" cy="25" rx="9" ry="4" fill="#fef9c3" />
        </>
      ) : (
        <>
          <circle
            cx="18"
            cy="19"
            r="13"
            fill={
              type === 'red' ? '#dc2626' : type === 'blue' ? '#2563eb' : '#27272a'
            }
            stroke="#2b180b"
            strokeWidth="2.6"
          />
          <ellipse
            cx="19"
            cy="26"
            rx="8"
            ry="4.5"
            fill={
              type === 'red' ? '#fde68a' : type === 'blue' ? '#bfdbfe' : '#52525b'
            }
          />
          {type === 'black' && (
            <>
              <path d="M18 6 Q21 2 25 3" stroke="#18181b" strokeWidth="2.4" fill="none" />
              <circle cx="26" cy="3.5" r="2.8" fill="#fb923c" />
            </>
          )}
        </>
      )}
      <circle cx="15" cy="18" r="3.4" fill="#fff" stroke="#2b180b" strokeWidth="1.4" />
      <circle cx="22.5" cy="18" r="3.4" fill="#fff" stroke="#2b180b" strokeWidth="1.4" />
      <circle cx="16" cy="18" r="1.4" fill="#111827" />
      <circle cx="23.5" cy="18" r="1.4" fill="#111827" />
      <path
        d="M10.5 13 L19 15.5 L27 13"
        fill="none"
        stroke={type === 'black' ? '#ea580c' : '#18181b'}
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <polygon
        points="19,19.5 28,21.5 19.5,24.5"
        fill="#f59e0b"
        stroke="#2b180b"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PigBadgeSvg({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true">
      <circle cx="10" cy="10" r="4.5" fill="#65c428" stroke="#1d4009" strokeWidth="2.2" />
      <circle cx="26" cy="10" r="4.5" fill="#65c428" stroke="#1d4009" strokeWidth="2.2" />
      <circle cx="18" cy="19" r="13" fill="#7ae032" stroke="#1d4009" strokeWidth="2.6" />
      <circle cx="12" cy="17" r="3.2" fill="#fff" stroke="#1d4009" strokeWidth="1.4" />
      <circle cx="24" cy="17" r="3.2" fill="#fff" stroke="#1d4009" strokeWidth="1.4" />
      <circle cx="12" cy="17" r="1.4" fill="#111827" />
      <circle cx="24" cy="17" r="1.4" fill="#111827" />
      <ellipse cx="18" cy="21" rx="5.6" ry="4" fill="#9cf542" stroke="#1d4009" strokeWidth="1.8" />
      <circle cx="16.2" cy="21" r="1.3" fill="#1a3808" />
      <circle cx="19.8" cy="21" r="1.3" fill="#1a3808" />
    </svg>
  );
}

export function StarSvg({
  filled,
  size = 28,
}: {
  filled: boolean;
  size?: number;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path
        d="M16 2.5 L20.1 10.9 L29.4 12.2 L22.7 18.7 L24.3 28 L16 23.6 L7.7 28 L9.3 18.7 L2.6 12.2 L11.9 10.9 Z"
        fill={filled ? '#facc15' : '#856546'}
        stroke="#3c200b"
        strokeWidth="2.3"
        strokeLinejoin="round"
      />
      {filled && (
        <path
          d="M16 6.2 L18.5 11.4 L24.1 12.2"
          fill="none"
          stroke="#fef9c3"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}
