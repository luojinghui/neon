export function Mark() {
  return (
    <svg width="39" height="39" viewBox="0 0 44 44" aria-hidden>
      <g transform="rotate(-9 21 23)">
        <path fill="currentColor" d="M2 20Q2 12 9 12H10L13 8Q14 6 17 6H23Q26 6 27 9L29 12H32Q39 12 39 19V30Q39 38 31 38H10Q2 38 2 30Z" />
        <g fill="none" stroke="hsl(var(--primary-foreground))" strokeWidth="2.7" strokeLinecap="round">
          <circle cx="20" cy="24" r="9.5" />
          <path d="M16 25Q20 31 24 25" />
        </g>
      </g>
      <path
        fill="currentColor"
        stroke="hsl(var(--background))"
        strokeLinejoin="round"
        strokeWidth="1.8"
        d="M36 0Q37 7 44 8Q37 10 36 17Q34 10 27 8Q34 7 36 0Z"
      />
    </svg>
  );
}

export const tools = {
  风格: (
    <>
      <circle cx="12" cy="8.3" r="5.8" />
      <circle cx="7.7" cy="15.6" r="5.8" />
      <circle cx="16.3" cy="15.6" r="5.8" />
    </>
  ),
  调节: (
    <>
      <path d="M3 6h4m4 0h10M3 12h10m4 0h4M3 18h5m4 0h9" />
      <circle cx="9" cy="6" r="2" />
      <circle cx="15" cy="12" r="2" />
      <circle cx="10" cy="18" r="2" />
    </>
  ),
  美颜: (
    <path d="M10 4C11 11 12 12 19 13C12 14 11 15 10 22C9 15 8 14 1.7 13C8 12 9 11 10 4ZM18 2Q18.5 5.5 22 6Q18.5 6.5 18 10Q17.5 6.5 14 6Q17.5 5.5 18 2ZM19 17v4m-2-2h4" />
  ),
  贴纸: (
    <>
      <path d="M21.4 12.2C21.4 6.5 17.2 2.5 12 2.5a9.5 9.5 0 1 0 .3 19q1.7 0 3-1.3l4.9-5q1.2-1.1 1.2-3ZM13.8 21v-3a4.2 4.2 0 0 1 4.2-4.2h3" />
      <path d="M8 9v1m7-1v1m-7 3.5q2 2 4.2.8" />
    </>
  ),
  涂鸦: (
    <>
      <path d="M13 16l-5-5L16.8 2a2.3 2.3 0 0 1 3.3 0l1.4 1.4a2.3 2.3 0 0 1 0 3.3Z" />
      <path d="M8 11C1 12 6 18 2 20c8 2 11-2 11-4M15 20q3-3 7 0" />
    </>
  ),
  文字: <path d="M3.2 7V4h17.6v3M12 4v16m-4 0h8" strokeWidth="2.15" />,
  裁剪: <path d="M6 2v14q0 2 2 2h14M2 6h2m5 0h7q2 0 2 2v7m0 3v4" />,
  海报: (
    <>
      <rect x="4" y="2.6" width="16" height="18.8" rx="2.5" />
      <path d="M4 15h16M8 18h4M4 12l5-5 5 5 2-2 4 4" />
      <circle cx="15.3" cy="6.7" r=".65" />
    </>
  )
};
export type Tool = keyof typeof tools;
const art = {
  ...tools,
  undo: <path d="M8 4 2.8 9 8 14M3.5 9H15a6 6 0 0 1 0 12h-2" />,
  redo: <path d="m16 4 5.2 5L16 14m4.5-5H9a6 6 0 0 0 0 12h2" />,
  compare: <path d="M8.8 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3.8M12 2v20M15.5 4H19a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3.5M12 15l5-5 4 4" />,
  expand: <path d="M3 9V5q0-2 2-2h4m6 0h4q2 0 2 2v4m0 6v4q0 2-2 2h-4m-6 0H5q-2 0-2-2v-4" />,
  dice: (
    <g transform="rotate(-14 12 12)">
      <rect x="3" y="3" width="18" height="18" rx="4" />
      <path strokeWidth="2.9" d="M8 8h.1m7.9 0h.1M12 12h.1M8 16h.1m7.9 0h.1" />
    </g>
  ),
  album: (
    <>
      <rect x="2.5" y="3.5" width="19" height="17" rx="3.5" />
      <path d="m3 16 4.5-4 5 4 4.5-5 4 3.5" />
      <circle cx="12.2" cy="8.4" r="1.2" />
    </>
  ),
  save: <path d="M12 3v12m-5-5 5 5 5-5M3 15v3q0 2.5 2.5 2.5h13Q21 20.5 21 18v-3" />,
  reset: <path d="M3.6 10a8.5 8.5 0 1 1 1.2 7M3 4v6h6" />,
  brightness: (
    <>
      <circle cx="12" cy="12" r="5" />
      <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
    </>
  ),
  contrast: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path fill="currentColor" d="M12 3a9 9 0 0 0 0 18Z" />
    </>
  ),
  saturation: <path d="M12 2Q5 10 5 14a7 7 0 0 0 14 0Q19 10 12 2ZM9 14q0 3 3 3" />,
  warmth: <path d="M9 12V5a3 3 0 1 1 6 0v7a5 5 0 1 1-6 0ZM12 16v-6m6-5h2m-2 4h2" />,
  grain: <path strokeWidth="2.8" d="M5 5h0m7 0h0m7 0h0M5 12h0m7 0h0m7 0h0M5 19h0m7 0h0m7 0h0M8.5 8.5h0m7 0h0m-7 7h0m7 0h0" />,
  sharpen: <path d="M12 3 2 20h20ZM12 3v17" />,
  vignette: (
    <>
      <rect x="2.5" y="3.5" width="19" height="17" rx="3.5" />
      <circle cx="12" cy="12" r="5.2" />
    </>
  ),
  smooth: <path d="M3 11V8a4.5 4.5 0 0 1 4.5-4.5h9A4.5 4.5 0 0 1 21 8v3q0 10-9 10T3 11ZM7 10h2m6 0h2M9 15q3 3 6 0" />,
  blush: <path d="M12 21C-9 8 7-2 12 7 17-2 33 8 12 21Z" />,
  mirror: <path d="M12 2v20M8 5 2 18h6Zm8 0 6 13h-6Z" />,
  none: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M6 18 18 6" />
    </>
  )
};
export function Art({ name, size = 23 }: { name: keyof typeof art; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      strokeWidth="1.8"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {art[name]}
    </svg>
  );
}
