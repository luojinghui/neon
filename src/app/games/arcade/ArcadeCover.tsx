import { Mark } from './branding';
import type { ArcadeId } from './catalog';
import styles from '../games-hub.module.css';

// These illustrations share their colours with the game sprites.
export function ArcadeCover({ id }: { id: ArcadeId }) {
  const sky = { merge: '#92daf7', road: '#8bdfac', city: '#555a86', ink: '#b5b3fa' }[id];
  return (
    <div className={styles.coverStage} aria-hidden="true">
      <svg viewBox="0 0 240 210" preserveAspectRatio="xMidYMid slice" className={styles.coverSvg}>
        <path fill={sky} d="M0 0h240v210H0z" />
        {id === 'merge' && (
          <>
            <path d="M0 168Q46 119 118 155T240 143V210H0" fill="#79cd77" />
            {['#9368ea', '#ffae39', '#6dd5a6', '#ffc855'].map((fill, i) => (
              <g key={fill} transform={'translate(' + (30 + i * 63) + ' ' + (i % 2 ? 174 : 158) + ')'}>
                <circle r="35" fill={fill} />
                <circle r="7" cx="-14" cy="-15" fill="#fff" opacity=".55" />
                <path d="M-8 0v4m16-4v4" stroke="#39284b" strokeWidth="5" strokeLinecap="round" />
              </g>
            ))}
          </>
        )}
        {id === 'city' && (
          <g transform="rotate(-20 120 105)">
            <path d="M-60 107H300M120 -55V258" stroke="#33375d" strokeWidth="75" />
            <path d="M-60 107H300M120 -55V258" stroke="#fff0b1" strokeWidth="4" strokeDasharray="14 12" />
            {[0, 1, 2, 3].map((i) => (
              <g key={i} transform={'rotate(' + i * 90 + ' 120 105)'}>
                <path d="M19 3h53v55H19z" fill="#eb8051" />
                <path d="M13 -4h53v54H13z" fill="#ffd489" />
                <path d="M24 7h20v13H24z" fill="#fff0ba" />
                <circle cx="98" cy="18" r="9" fill="#69d8a4" />
              </g>
            ))}
          </g>
        )}
        {id === 'road' && (
          <g transform="rotate(-9 120 105)">
            <path stroke="#596582" strokeWidth="63" d="M-20 13h280M-20 184h280" />
            <path stroke="#fffcca" strokeWidth="4" strokeDasharray="23 12" d="M-20 13h280M-20 184h280" />
            {[0, 1].map((i) => (
              <g key={i} transform={i ? 'translate(127 166)' : 'translate(42 -4)'}>
                <rect width="75" height="36" rx="9" fill={i ? '#ffcc59' : '#ec694f'} />
                <path fill="#38435b" d="M15 4h44v28H15z" />
                <path fill="#fff2e0" d="M22 3h29v30H22z" />
              </g>
            ))}
          </g>
        )}
        {id === 'ink' && (
          <g transform="rotate(-18 120 105)">
            <path fill="#6354ce" d="M-32 34H75v48h44v102H-32z" />
            <path fill="#ff9971" d="M173 -26H300v186h-64v-33h-63z" />
            <path fill="none" stroke="#51e1df" strokeWidth="16" d="M45 222v-37h129v-32h41V54h-96v52" />
          </g>
        )}
        <g transform={'translate(120 ' + (id === 'merge' ? 83 : 105) + ') scale(4) translate(-12.5 -12.5)'}>
          <Mark id={id} />
        </g>
      </svg>
    </div>
  );
}
