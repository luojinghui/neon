// Illustrated marks and arcade title art use the in-game palettes.
export function Mark({ id }) {
  return (
    <svg aria-hidden="true" width="25" height="25" viewBox="0 0 32 32">
      {id === 'city' ? (
        <g transform="rotate(-18 16 16)">
          <ellipse fill="#302554" cx="16" cy="19" rx="15" ry="9" />
          <ellipse fill="#140f2d" stroke="#fe733c" strokeWidth="3" cx="16" cy="16" rx="13.3" ry="7.6" />
          <path stroke="#ffe095" strokeWidth="2" fill="none" d="M5 15Q11 7 24 12" />
          <path fill="#febd23" d="M18 1l2 4 5 1-4 3 1 5-4-3-5 3 1-5-4-3 5-1z" />
        </g>
      ) : id === 'ink' ? (
        <g>
          <path fill="#6a66cd" d="M2 14L10 3l20 10v10L12 31 2 25Z" />
          <path fill="#ff9168" d="M3 16V4l7 4 11-2 6-5 1 17-7 6-12-1Z" />
          <rect x="6" y="10" width="19" height="10" rx="5" fill="#fff3d5" />
          <path stroke="#23243b" strokeLinecap="round" strokeWidth="2.6" d="M11 14v2m9-2v2" />
        </g>
      ) : id === 'merge' ? (
        <g>
          <circle cx="16" cy="18" r="13" fill="#fa6556" />
          <path d="M15 8Q17-2 29 2Q23 11 15 8" fill="#5bc881" />
          <path stroke="white" strokeWidth="3" strokeLinecap="round" d="M8 13l2-2" />
          <path stroke="#47192e" strokeLinecap="round" strokeWidth="2.5" d="M12 17v2m9-2v2" />
          <path stroke="#47192e" fill="none" strokeWidth="1.8" d="M15 20q2 3 4 0" />
        </g>
      ) : (
        <g>
          <path fill="#f87d22" d="M2 3h8v5h12V3h8v21l-8 6H10l-8-6Z" />
          <path fill="#fff3dd" d="M2 19h8v3h12v-3h8v5l-8 6H10l-8-6Z" />
          <path fill="#2a283e" d="M2 3h8v4H2zm20 0h8v4h-8zM8 13h4v5H8zm12 0h4v5h-4zm-7 8h6v4h-6z" />
        </g>
      )}
    </svg>
  );
}
export function Wordmark({ id, title }) {
  let [a, b] = {
    city: ['#ffe79a', '#ff813d'],
    ink: ['#bcfaff', '#51dcef'],
    merge: ['#fff396', '#ffae43'],
    road: ['#ffe983', '#ff9039']
  }[id];
  return (
    <h1 className="art" aria-label={title}>
      <svg viewBox="0 0 530 145" aria-hidden="true">
        <defs>
          <linearGradient id="gum" x2="0" y2="1">
            <stop stopColor={a} />
            <stop offset=".55" stopColor={a} />
            <stop offset=".56" stopColor={b} />
          </linearGradient>
        </defs>
        <g strokeLinejoin="round" strokeLinecap="round">
          {[1, -1].map((d) => (
            <g
              key={d}
              transform={'translate(' + (265 + d * 214) + ' 79) scale(' + d + ' 1)'}
              stroke="#252648"
              strokeWidth="6"
            >
              <path d="M-2 -42 L6 -24 25 -19 9 -9 8 10 -5 -3 -24 -1 -16 -18 -24 -36 -6 -29Z" fill="#ffe343" />
              <path d="M19 12l14 7m-30 7 5 11" strokeWidth="9" />
              <path d="M19 12l14 7m-30 7 5 11" stroke="#fff7c9" strokeWidth="4" />
            </g>
          ))}
          <g
            transform="translate(265 78) rotate(-4) skewX(-8)"
            textAnchor="middle"
            fontFamily="Microsoft YaHei, PingFang SC, Noto Sans CJK SC, sans-serif"
            fontSize="86"
            fontWeight="1000"
            letterSpacing="3"
          >
            {[
              [0, 12, 23, '#232044'],
              [0, 8, 17, '#463d76'],
              [0, 0, 20, '#232044'],
              [0, 0, 10, '#fffdf3'],
              [0, 0, 3, '#232044']
            ].map(([x, y, s, k], i) => (
              <text
                key={i}
                x={x}
                y={y + 27}
                strokeWidth={s}
                stroke={k}
                fill={i === 4 ? 'url(#gum)' : k}
                paintOrder="stroke fill"
              >
                {title}
              </text>
            ))}
          </g>
        </g>
      </svg>
    </h1>
  );
}
