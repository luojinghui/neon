// Original arcade artwork. UIKit owns the hit target, its focus, pressed and disabled states.
import { Button } from '@/components/ui/button';
// Illustrated collectibles use the same ink and highlight palette as the arcade badges.
export function SkillToken({ swap, count }) {
  return (
    <svg className="skillToken" viewBox="0 0 56 56" aria-hidden="true">
      <g stroke="#272043" strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="round">
        <circle cx="26" cy="27" r="23" fill={swap ? '#208dda' : '#e96136'} />
        <ellipse cx="26" cy="24.5" rx="22" ry="20.5" fill={swap ? '#4ce0ef' : '#ffbd36'} stroke="none" />
        <path d="M10 17Q14 9 23 8M28 8h1" fill="none" stroke="#fff" opacity=".8" />
        {swap ? (
          <path fill="#fff" d="M13 19H29V14L40 24H13ZM39 33H23V38L12 28H39Z" strokeWidth="2.3" />
        ) : (
          <>
            <path fill="#fff8bf" d="M26 11H36L29 22H37L19 40L23 28H15Z" />
            <path d="M13 17l-2 5m30 5-2 5" strokeWidth="2.3" />
          </>
        )}
        <circle cx="44" cy="44" r="10.5" fill="#fff9e2" strokeWidth="2.5" />
      </g>
      <text
        x="44"
        y="49"
        textAnchor="middle"
        fontFamily="system-ui,sans-serif"
        fontWeight="900"
        fontSize="15"
        fill="#272043"
      >
        {count}
      </text>
    </svg>
  );
}
export function Badge({ type }) {
  return (
    <svg className="badge" viewBox="0 0 72 72" aria-hidden="true">
      <g stroke="#212244" strokeWidth="3.6" strokeLinejoin="round" strokeLinecap="round">
        {type === 'trophy' ? (
          <>
            <path d="M17 17H6Q6 41 27 38M53 17H66Q65 41 45 38" fill="none" strokeWidth="9" />
            <path d="M17 17H6Q6 41 27 38M53 17H66Q65 41 45 38" fill="none" stroke="#ffbd34" strokeWidth="3.3" />
            <path d="M17 12H55Q56 40 40 44V52H49V60H23V52H32V44Q15 40 17 12Z" fill="#ffa221" />
            <path d="M20 13H48Q47 40 35 41Q20 35 20 13Z" stroke="none" fill="#ffda3f" />
            <rect x="13" y="7" width="46" height="9" rx="4" fill="#fff496" />
            <rect x="18" y="56" width="36" height="10" rx="4" fill="#944acf" />
            <path d="M35 18l4 7 8 1-6 6 1 8-7-4-7 4 1-8-6-6 8-1Z" fill="#fffdec" stroke="#ec9432" strokeWidth="1.5" />
          </>
        ) : type === 'room' ? (
          <>
            <path fill="#7650d5" d="M5 53Q7 36 22 36Q39 36 40 56Q24 65 5 53Z" />
            <circle cx="22" cy="25" r="13" fill="#bc8dfc" />
            <path fill="#32cddf" d="M25 58Q28 39 45 39Q63 39 66 58Q44 70 25 58Z" />
            <circle cx="45" cy="25" r="16" fill="#70effd" />
            <path d="M40 22v4m10-4v4" />
            <path d="M33 52l6-4" stroke="white" />
            <path fill="#ffdc47" d="M57 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z" strokeWidth="2.7" />
          </>
        ) : type === 'share' ? (
          <>
            <path d="M9 42q1-14 28-19V9l27 23-27 23V41Q18 40 9 56Z" fill="#31bdeb" />
            <path d="M17 37q8-8 22-8" stroke="#a0f8ff" fill="none" />
            <path d="M12 4l3 8 9 3-9 3-3 9-3-9-7-3 7-3Z" fill="#ffce43" strokeWidth="2" />
          </>
        ) : type === 'boost' ? (
          <path fill="#ffe250" d="M33 4H58L42 26H64L18 68L28 40H10Z" />
        ) : (
          <>
            <rect x="6" y="17" width="60" height="40" rx="17" fill="#faefff" />
            <path d="M17 36h16m-8-8v16" strokeWidth="6" />
            <circle cx="46" cy="41" r="4" fill="#fe8051" />
            <circle cx="55" cy="30" r="4" fill="#3ce3e4" />
          </>
        )}
      </g>
    </svg>
  );
}
export function ArtButton({ children, onClick, label, type = 'play', compact = false, disabled = false }) {
  const fill = type === 'room' ? '#59dfef' : type === 'share' ? '#b99cff' : '#ffcf43',
    shade = type === 'room' ? '#2384d8' : type === 'share' ? '#8659d2' : '#ff802a';
  return (
    <Button data-ui-surface="" variant="ghost" aria-label={label || children} disabled={disabled} onClick={onClick}>
      <svg className={compact ? 'plate compact' : 'plate'} viewBox="0 0 230 74" aria-hidden="true">
        <g strokeLinejoin="round">
          <path
            d="M34 6H201Q228 6 224 30L218 50Q213 70 190 70H29Q3 70 6 49L12 23Q16 6 34 6Z"
            stroke="#272043"
            strokeWidth="6"
            fill={shade}
          />
          <path
            d="M35 6H202Q225 6 222 26L217 40Q213 59 190 59H29Q4 59 10 37L15 21Q19 6 35 6Z"
            fill={fill}
            stroke="#292147"
            strokeWidth="3"
          />
          <path
            fill="none"
            d="M22 29Q24 15 39 15H90m9 0h9"
            stroke="#fffbe8"
            opacity=".87"
            strokeLinecap="round"
            strokeWidth="5"
          />
          {type === 'play' && <path d="M51 21L70 34 51 47Z" fill="#fffce4" stroke="#2f2136" strokeWidth="4" />}
          <text
            x={type === 'play' ? 133 : 115}
            y="43"
            textAnchor="middle"
            fontSize="25"
            fontWeight="900"
            fontFamily="Microsoft YaHei,PingFang SC,sans-serif"
            fill="#271f40"
            stroke="#271f40"
            strokeWidth=".55"
          >
            {children}
          </text>
        </g>
      </svg>
    </Button>
  );
}
