import { useId } from 'react';
import styles from './together.module.css';

/** A shared landscape for the chooser and invitations. */
export function Horizon() {
  const id = useId();
  return (
    <svg className={styles.horizon} viewBox="0 0 900 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={id + 'sky'} x2="0" y2="1">
          <stop stopColor="hsl(var(--surface-inset))" />
          <stop offset=".52" stopColor="hsl(var(--primary-soft))" />
          <stop offset="1" stopColor="hsl(var(--accent))" stopOpacity=".36" />
        </linearGradient>
        <linearGradient id={id + 'planet'} x2=".35" y2="1">
          <stop stopColor="hsl(var(--primary))" stopOpacity=".9" />
          <stop offset="1" stopColor="hsl(var(--accent))" stopOpacity=".25" />
        </linearGradient>
        <path id={id + 'spark'} d="M0 -7 Q1 -1 6 0 Q1 1 0 7 Q-1 1 -6 0 Q-1 -1 0 -7" />
      </defs>
      <rect width="900" height="420" fill={'url(#' + id + 'sky)'} />
      <g fill="none" stroke="hsl(var(--primary))" strokeOpacity=".22">
        <ellipse cx="450" cy="172" rx="337" ry="114" transform="rotate(-14 450 172)" strokeDasharray="3 9" />
        <ellipse cx="450" cy="172" rx="270" ry="93" transform="rotate(20 450 172)" />
      </g>
      <g fill="hsl(var(--primary))">
        {[
          [123, 89],
          [296, 115],
          [380, 57],
          [528, 96],
          [705, 206],
          [841, 62],
          [230, 212],
          [584, 175],
          [733, 126],
          [83, 190],
          [496, 42]
        ].map(([x, y], i) => (
          <use key={i} href={'#' + id + 'spark'} transform={`translate(${x} ${y}) scale(${[0.5, 1, 0.8][i % 3]})`} />
        ))}
        <circle cx="272" cy="56" r="8" opacity=".45" />
        <circle cx="634" cy="135" r="5" />
      </g>
      <circle cx="450" cy="157" r="73" fill={'url(#' + id + 'planet)'} />
      <ellipse
        cx="450"
        cy="157"
        rx="106"
        ry="24"
        transform="rotate(-19 450 157)"
        fill="none"
        stroke="hsl(var(--surface))"
        strokeWidth="3"
        opacity=".85"
      />
      <g fill="hsl(var(--primary))">
        <path opacity=".14" d="M0 212 Q95 172 201 232 T397 291 Q605 303 717 229 T900 202 V420 H0Z" />
        <path opacity=".24" d="M0 236 Q123 208 268 288 T584 310 Q674 307 784 245 T900 247 V420 H0Z" />
      </g>
      <path fill="hsl(var(--accent))" opacity=".22" d="M0 271 Q78 258 219 314 T541 343 T900 276 V420 H0Z" />
      <path fill="hsl(var(--accent))" opacity=".27" d="M0 317 Q229 400 383 376 T683 367 Q782 353 900 310 V420 H0Z" />
    </svg>
  );
}
