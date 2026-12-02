import { useId } from 'react';
import styles from './voyage.module.css';

export type VoyageId = 'harbor' | 'radio' | 'repair' | 'beacon';
export const plates = {
  harbor: ['01', 'PORT', '星港挪挪船'],
  radio: ['02', 'FM', '默契电台'],
  repair: ['03', 'LUNA', '月背维修局'],
  beacon: ['04', 'LUX', '守住最后一盏灯']
} as const;
export const ink = 'hsl(var(--shadow-color))';
export const milk = 'hsl(var(--primary-foreground))';
export const paint = (tone: string) => `hsl(var(--${tone}))`;
const trim = paint('warning');

export function ShipArt({ tone = 'info' }: { tone?: string }) {
  const finish = useId();
  return <g strokeLinejoin="round">
    <defs><linearGradient id={finish} x2="1" y2=".28"><stop stopColor={paint('info-soft')}/><stop offset=".38" stopColor={milk}/><stop offset=".66" stopColor={milk}/><stop offset="1" stopColor={paint('info')} stopOpacity=".78"/></linearGradient></defs>
    <path d="M23 37 8 54l2-19 12-15Zm18 0 15 17-2-19-12-15Z" fill={paint(tone)} stroke={ink} strokeWidth="1.6"/>
    <path d="M23 49 25 57h14l2-8" fill={ink}/><path d="M28 54q4 15 8 0" fill={trim}/>
    <path d="M32 3Q15 18 21 46q10 9 22 0Q49 18 32 3Z" fill={`url(#${finish})`} stroke={ink} strokeWidth="1.7"/>
    <path d="M32 3q-7 7-9 15 9-4 18 0-3-9-9-15Z" fill={paint(tone)}/>
    <circle cx="32" cy="29" r="7" fill={ink}/><circle cx="32" cy="29" r="4.8" fill={paint('info')}/><path d="m29 27 4-2" stroke={milk} strokeWidth="2" strokeLinecap="round"/>
    <path d="M24 44q8 4 16 0" fill="none" stroke={paint(tone)} strokeWidth="3"/>
    <path d="m15 37-3 8m36-9 4 9M29 12l3-4" stroke={milk} strokeWidth="1.6" strokeLinecap="round" opacity=".8"/>
  </g>;
}

function RadioArt({ dial }: { dial: number }) {
  const finish = useId();
  return <g transform="translate(78 56) rotate(-5 80 56)" strokeLinejoin="round">
    <defs><linearGradient id={finish} x2=".65" y2="1"><stop stopColor={paint('accent-soft')}/><stop offset=".34" stopColor={paint('accent')}/><stop offset="1" stopColor={paint('accent')}/></linearGradient></defs>
    <path d="m117 12 31-50" stroke={ink} strokeWidth="4" strokeLinecap="round"/><circle cx="148" cy="-38" r="4" fill={milk}/>
    <path d="M24 10V0q0-8 8-8h65q8 0 8 8v9" fill="none" stroke={ink} strokeWidth="7"/>
    <rect x="3" y="14" width="164" height="96" rx="20" fill={ink}/>
    <rect width="160" y="8" height="96" rx="20" fill={`url(#${finish})`}/>
    <rect x="9" y="17" width="142" height="77" rx="14" fill={milk}/>
    <rect x="17" y="24" width="125" height="26" rx="5" fill={ink}/>
    {Array.from({ length: 23 }, (_, index) => <path key={index} d={`M${23 + index * 5} 30v${index % 4 === 0 ? 10 : 5}`} stroke={milk} opacity=".72"/>)}
    <path d={`M${36 + dial * 15} 26v21`} stroke={paint('accent')} strokeWidth="3.5"/>
    <path d="M24 27h89l-13 4H23Z" fill={milk} opacity=".16"/>
    {[0, 1, 2, 3, 4].map(row => <path key={row} d={`M20 ${60 + row * 5}h62`} stroke={ink} strokeWidth="2.5" strokeLinecap="round" opacity=".7"/>)}
    {[106, 131].map((left, index) => <g key={left}><circle cx={left} cy="70" r={index ? 10 : 13} fill={ink}/><circle cx={left - 1} cy="68" r={index ? 8 : 10} fill={index ? trim : paint('accent')}/><path d={`m${left - 1} 67 3-5`} stroke={milk} strokeWidth="2"/></g>)}
    <path d="M18 99h114M29 0v-2h61" stroke={milk} strokeOpacity=".55" strokeWidth="2" strokeLinecap="round"/>
    {[15, 144].map(left => <g key={left}><circle cx={left} cy="88" r="1.8" fill={ink} opacity=".6"/><path d={`m${left - 1} 89 2-2`} stroke={milk} strokeWidth=".7"/></g>)}
  </g>;
}

function RepairArt() {
  return <g transform="translate(93 44) rotate(6 64 64)">
    <path d="M20 106C-12 134-36 81-56 116" fill="none" stroke={ink} strokeWidth="6"/>
    <rect x="3" y="6" width="139" height="112" rx="19" fill={ink}/>
    <rect width="138" height="112" rx="18" fill={trim}/>
    <rect x="9" y="9" width="120" height="64" rx="12" fill={ink}/>
    <rect x="15" y="15" width="108" height="51" rx="8" fill={paint('success')}/>
    <g stroke={milk} strokeWidth=".65" opacity=".27">{[27, 43, 59].map(top => <path key={top} d={`M19 ${top}h99`}/>)}{[28, 44, 60, 76, 92, 108].map(left => <path key={left} d={`M${left} 18v44`}/>)}</g>
    <path d="m23 45 16-1 5-13 7 27 7-20 9 7h15l7-14 7 18 12-4" stroke={milk} strokeWidth="3" fill="none" strokeLinejoin="round"/>
    {[25, 48, 71].map((left, index) => <g key={left}><circle cx={left} cy="91" r="8" fill={ink}/><circle cx={left} cy="89" r="5" fill={[paint('danger'), milk, paint('success')][index]}/></g>)}
    <path d="M92 86h27m-27 7h27m-27 7h20" stroke={ink} strokeWidth="3" opacity=".65"/>
    <path d="M12 5h104M20 109h87" stroke={milk} strokeWidth="2" opacity=".65" strokeLinecap="round"/>
  </g>;
}

export function Lighthouse() {
  return <g stroke={ink} strokeWidth="1.6" strokeLinejoin="round">
    <path d="m-19 23 6-57h24l7 57Z" fill={milk}/>
    <path d="m-15-13 28-10 2 13-32 12Z" fill={paint('accent')} stroke="none"/>
    <path d="m-19-34 1-5h36l1 5Z" fill={ink}/><path d="M-12-40v-14h24v14Z" fill={trim}/>
    <path d="M-17-54 0-66l17 12Z" fill={paint('accent')}/><path d="M0-52v11" strokeWidth="2.5"/>
    <path d="M-4 23v-10a4 4 0 0 1 8 0v10Z" fill={ink}/>
  </g>;
}

export function Sky({ game, backdrop = true }: { game: VoyageId; backdrop?: boolean }) {
  const uid = useId().replace(/:/g, '');
  const tone = { harbor: 'info', radio: 'accent', repair: 'success', beacon: 'info' }[game];
  return <>
    <defs><linearGradient id={uid} x2=".85" y2="1" gradientUnits="objectBoundingBox"><stop stopColor={paint(tone + '-soft')}/><stop offset="1" stopColor={paint(tone)} stopOpacity=".58"/></linearGradient></defs>
    {backdrop && <rect width="320" height="192" fill={`url(#${uid})`}/>}
    <circle cx={game === 'beacon' ? 253 : 213} cy="60" r="49" fill={milk} opacity=".32"/>
    <g fill={paint(tone)} opacity=".29">{Array.from({ length: 32 }, (_, index) => <circle key={index} cx={10 + index * 67 % 305} cy={8 + index * 41 % 174} r={index % 4 ? .65 : 1.3}/>)}</g>
    <g fill="none" stroke={paint(tone)} opacity=".32"><ellipse cx="154" cy="105" rx="146" ry="52" transform="rotate(-18 154 105)" strokeDasharray="3 5"/><circle cx="213" cy="60" r="59"/></g>
    {[[29, 39], [61, 83], [278, 31], [257, 135], [35, 151], [210, 21], [292, 98], [81, 21]].map(([left, top], index) =>
      <path key={left} transform={`translate(${left} ${top}) scale(${index % 3 === 0 ? 1 : 0.52})`} d="M0-6 1.8-1.8 6 0 1.8 1.8 0 6-1.8 1.8-6 0-1.8-1.8Z" fill={milk}/>)}
  </>;
}

export function Poster({ game, dial = 1, backdrop = true }: { game: VoyageId; dial?: number; backdrop?: boolean }) {
  return <svg viewBox="0 0 320 192" className={styles.poster} aria-hidden="true">
    <Sky game={game} backdrop={backdrop}/>
    {game === 'harbor' && <>
      <g fill="none" stroke={paint('info')} strokeWidth="2" opacity=".7"><path d="M38 160q38-29 71-38m-56 40 45-22" strokeDasharray="15 5"/></g>
      <g transform="translate(127 1) rotate(38 39 90) scale(2.6)"><ShipArt tone="accent"/></g>
      <g transform="translate(62 96) rotate(38 18 30) scale(.77)"><ShipArt/></g>
    </>}
    {game === 'radio' && <RadioArt dial={dial}/>}
    {game === 'repair' && <RepairArt/>}
    {game === 'beacon' && <>
      <path d="m161 86 155-57v79Z" fill={trim} opacity=".43"/>
      <path d="M0 139q41-13 78 0t77 0 75 1 90-2v54H0Z" fill={paint('info')} opacity=".7"/>
      <path d="m96 148 34-33 44-8 45 25 16 17-60 13Z" fill={paint('success')}/>
      <path d="m96 148 79 14 60-13-43 22-66-5Z" fill={ink} opacity=".75"/>
      <g transform="translate(161 126)"><Lighthouse/></g>
      <path d="m24 157 39-2m187 0 42-3M52 175l32-1m120 6 34-3" stroke={milk} strokeWidth="2.5" strokeLinecap="round"/>
    </>}
  </svg>;
}
