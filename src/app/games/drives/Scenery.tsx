// Pigments and geometry in this file describe illustrated game objects.
// Interface controls and text outside the playfield use UIKit theme tokens.
export const ink = {
  navy: '#203240', deep: '#142b32', teal: '#347c80', sea: '#68b3ad', foam: '#d7e8cc',
  pine: '#395c50', leaf: '#67846a', sand: '#e8c992', cream: '#fff1cd', ochre: '#d9a055',
  rock: '#a66c54', coral: '#e96b47', tire: '#26333a', glass: '#91c6c0', white: '#fff8db'
};
export function Pine({ x, y, scale = 1, color = ink.pine }: { x: number; y: number; scale?: number; color?: string }) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <path d="M-1 0v-13h2V0z" fill={ink.deep}/><path d="m0-29-6 11h3l-6 10h4l-5 6H10L5-8h4l-6-10h3Z" fill={color}/>
  </g>;
}
export function TopCar({ x, y, angle, paint = ink.coral }: { x: number; y: number; angle: number; paint?: string }) {
  return <g transform={`translate(${x} ${y}) rotate(${angle})`}>
    <ellipse rx="13" ry="6" cx="-1" cy="2" fill={ink.deep} opacity=".3"/>
    <path d="M-8-6h4m6 0h4m-14 12h4m6 0h4" stroke={ink.tire} strokeWidth="3" strokeLinecap="round"/>
    <rect x="-12" y="-5.5" width="25" height="11" rx="3.5" fill={paint} stroke={ink.deep} strokeWidth="1"/>
    <path d="M-11 0H12" stroke={ink.cream} strokeWidth="2"/>
    <path d="m-6-4 2 1v6l-2 1Zm8 0 3 1v6L2 4Z" fill={ink.glass} stroke={ink.navy} strokeWidth=".9"/>
    <path d="M10-4h2m-2 8h2" stroke={ink.white} strokeWidth="2"/>
  </g>;
}
export function Wagon({ x, y, angle, cargo }: { x: number; y: number; angle: number; cargo: string }) {
  return <g transform={`translate(${x} ${y}) rotate(${angle})`}>
    <ellipse cy="0" rx="27" ry="3" fill={ink.deep} opacity=".28"/>
    <path d="m-25-11 2-12 28-1 9 9 10 3 2 7-3 3h-48Z" fill={ink.ochre} stroke={ink.navy} strokeWidth="1.6"/>
    <path d="m-19-21 12-.4v8h-13Zm15 0h9l7 7H-4Z" fill={ink.glass} stroke={ink.navy} strokeWidth="1.4"/>
    <path d="M-22-10H22" stroke={ink.cream} strokeWidth="2.8"/>
    <path d="M19-12h6v3h-5z" fill={ink.white}/>
    <path d="M-22-26H3" stroke={ink.navy} strokeWidth="2"/>
    {cargo === 'cake' ? <g><path d="M-19-27v-7H-3v7" fill={ink.cream}/><path d="M-17-34v-4h12v4" fill={ink.foam}/><circle cx="-10" cy="-39" r="2" fill={ink.coral}/></g>
      : <g fill={cargo === 'camera' ? ink.teal : ink.coral} stroke={ink.navy} strokeWidth="1"><rect x="-21" y="-32" width="22" height="5" rx="1"/><rect x="-17" y="-36" width="15" height="4" rx="1"/></g>}
    {[-15, 16].map(n => <g key={n}><circle cx={n} cy="-3" r="5.8" fill={ink.tire}/><circle cx={n} cy="-3" r="2.8" fill={ink.sand}/></g>)}
  </g>;
}
