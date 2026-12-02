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
