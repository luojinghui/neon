import { useId } from 'react';
import styles from './voyage.module.css';

export const ink = 'hsl(var(--shadow-color))';
export const milk = 'hsl(var(--primary-foreground))';
export const paint = (tone: string) => `hsl(var(--${tone}))`;
const trim = paint('warning');

export function Lighthouse() {
  return <g stroke={ink} strokeWidth="1.6" strokeLinejoin="round">
    <path d="m-19 23 6-57h24l7 57Z" fill={milk}/>
    <path d="m-15-13 28-10 2 13-32 12Z" fill={paint('accent')} stroke="none"/>
    <path d="m-19-34 1-5h36l1 5Z" fill={ink}/><path d="M-12-40v-14h24v14Z" fill={trim}/>
    <path d="M-17-54 0-66l17 12Z" fill={paint('accent')}/><path d="M0-52v11" strokeWidth="2.5"/>
    <path d="M-4 23v-10a4 4 0 0 1 8 0v10Z" fill={ink}/>
  </g>;
}

function Sky() {
  const uid = useId().replace(/:/g, '');
  const tone = 'info';
  return <>
    <defs><linearGradient id={uid} x2=".85" y2="1" gradientUnits="objectBoundingBox"><stop stopColor={paint(tone + '-soft')}/><stop offset="1" stopColor={paint(tone)} stopOpacity=".58"/></linearGradient></defs>
    <rect width="320" height="192" fill={`url(#${uid})`}/>
    <circle cx="253" cy="60" r="49" fill={milk} opacity=".32"/>
    <g fill={paint(tone)} opacity=".29">{Array.from({ length: 32 }, (_, index) => <circle key={index} cx={10 + index * 67 % 305} cy={8 + index * 41 % 174} r={index % 4 ? .65 : 1.3}/>)}</g>
    <g fill="none" stroke={paint(tone)} opacity=".32"><ellipse cx="154" cy="105" rx="146" ry="52" transform="rotate(-18 154 105)" strokeDasharray="3 5"/><circle cx="213" cy="60" r="59"/></g>
    {[[29, 39], [61, 83], [278, 31], [257, 135], [35, 151], [210, 21], [292, 98], [81, 21]].map(([left, top], index) =>
      <path key={left} transform={`translate(${left} ${top}) scale(${index % 3 === 0 ? 1 : 0.52})`} d="M0-6 1.8-1.8 6 0 1.8 1.8 0 6-1.8 1.8-6 0-1.8-1.8Z" fill={milk}/>)}
  </>;
}

export function Poster() {
  return <svg viewBox="0 0 320 192" className={styles.poster} aria-hidden="true">
    <Sky/>
    <path d="m161 86 155-57v79Z" fill={trim} opacity=".43"/>
    <path d="M0 139q41-13 78 0t77 0 75 1 90-2v54H0Z" fill={paint('info')} opacity=".7"/>
    <path d="m96 148 34-33 44-8 45 25 16 17-60 13Z" fill={paint('success')}/>
    <path d="m96 148 79 14 60-13-43 22-66-5Z" fill={ink} opacity=".75"/>
    <g transform="translate(161 126)"><Lighthouse/></g>
    <path d="m24 157 39-2m187 0 42-3M52 175l32-1m120 6 34-3" stroke={milk} strokeWidth="2.5" strokeLinecap="round"/>
  </svg>;
}
