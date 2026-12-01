'use client';

import { useEffect, useRef } from 'react';
import { Metrics, Message, Pedal, Stage, useDriveClock, type SessionProps } from './Cabinet';
import { bends, exitGate, newSling, orbitPoint, pivot, radius, slingInput, tickSling } from './sling-engine';
import { ink, Pine, TopCar } from './Scenery';
import styles from './drives.module.css';

export function Sling({ paused, finish }: SessionProps) {
  const run = useRef(newSling()), s = run.current;
  const lastPoint = useRef<{ x: number; y: number }[]>([]);
  useDriveClock(!paused, dt => {
    tickSling(s, dt);
    const track = lastPoint.current;
    if (track.length && Math.hypot(s.x - track[track.length - 1].x, s.y - track[track.length - 1].y) > 30) track.length = 0;
    track.push({ x: s.x, y: s.y });
    if (track.length > 20) track.shift();
  });
  useEffect(() => {
    if (s.phase === 'won' || s.phase === 'lost') {
      const won = s.phase === 'won', cleared = won ? bends.length : s.index;
      finish({ won, title: won ? '驶入落日港' : '救援车到场', score: cleared * 200 + s.clean * 80 + (won ? s.rescues * 50 : 0),
        detail: `通过 ${cleared} 道旗门，${s.clean} 次贴线出弯。对准两面方格旗之间的虚线松手，落点最准。` });
    }
  }, [s, s.phase, finish]);
  const bend = bends[s.index], end = orbitPoint(bend.angle), gate = exitGate(s.index);
  const road = `M-24 151 H${pivot.x} A${radius} ${radius} 0 0 0 ${end.x} ${end.y} L${gate.x + Math.cos(bend.angle) * 260} ${gate.y - Math.sin(bend.angle) * 260}`;
  const aligned = s.phase === 'arc' && Math.abs(s.angle - bend.angle) <= .13;
  const status = s.phase === 'verdict' ? s.verdict : aligned ? '对准旗门，松手！' : s.phase === 'arc' ? '看车头，朝旗门松手' : s.phase === 'flight' ? '脱钩滑行' : s.held ? '已备索，保持按住' : '入弯前按住牵引索';
  return <div className={styles.play}>
    <Metrics items={[[bend.name, `弯道 ${s.index + 1} / 5`], ['剩余救援', s.rescues], ['贴线过弯', s.clean]]} />
    <Stage label={`${bend.name}。车辆${status}`}>
      <rect width="480" height="240" fill={ink.sea}/>
      <g transform={s.index % 2 ? 'translate(0 216) scale(1 -.96)' : 'translate(0 20) scale(1 .96)'}>
        <path d="M0-80h480v167l-58 17-33-4-53 28-50 4-42 32-49 12-46 24-41-4-48 18-60-6Z" fill={ink.foam}/>
        <path d="M0-80h480v159l-61 19-33-5-54 28-50 4-40 30-48 12-46 24-43-3-48 20-57-7Z" fill={ink.rock}/>
        <path d="M0-80h480v151l-66 20-32-6-53 28-50 4-41 29-46 12-45 25-45-3-43 19-59-9Z" fill={ink.sand}/>
        <path d="M-10 20q47 29 87 9t75 6 76-4 64-36l-13-29H-10Z" fill={ink.ochre} opacity=".55"/>
        <path d="M-10 14q46 29 87 9t75 6 76-4 64-36M-10 8q46 29 87 9t75 6 76-4" stroke={ink.cream} fill="none" opacity=".5"/>
        {Array.from({length: 28}, (_, i) => <path key={i} d={`M${(i * 73) % 480} ${192 + (i * 43) % 76}q9-2 19-1`} fill="none" stroke={ink.foam} opacity=".65" />)}
        {[[36,41],[48,46],[23,54],[70,71],[115,86],[122,79],[134,83],[255,24],[263,16],[278,18],[391,47],[400,54],[412,38]].map(([x,y]) => <Pine key={x} x={x} y={y} scale={.48 + (x%4)*.08}/>)}
        <g transform="translate(395 151)">
          <path d="M-34 7q23-11 48-5t31 4q-30 9-79 1Z" fill={ink.foam}/>
          <path d="m-24 5 9-9 11 2 5-10 13 3 6 8 13 5-22 3Z" fill={ink.rock}/><path d="m-15-4 11 2 5-10 4 12-19 4Z" fill={ink.sand}/>
          <path d="m-2-6 3-18h5L9-6Z" fill={ink.cream}/><path d="m0-17 .7-4.5H6.7l.6 4.5Z" fill={ink.coral}/>
          <path d="M0-24h7v-5H0Z" fill={ink.glass} stroke={ink.navy}/><path d="m-2-29 5.5-4 5.5 4Z" fill={ink.coral}/>
        </g>
        <path d={road} fill="none" stroke={ink.rock} strokeWidth="54"/>
        <path d={road} fill="none" stroke={ink.cream} strokeWidth="48"/>
        <path d={road} fill="none" stroke={ink.coral} strokeWidth="48" strokeDasharray="8 12"/>
        <path d={road} fill="none" stroke={ink.navy} strokeWidth="41"/>
        <path d={road} fill="none" stroke={ink.sand} opacity=".8" strokeWidth="1.8" strokeDasharray="7 8"/>
        <circle cx={pivot.x} cy={pivot.y} r="19" fill={ink.ochre} opacity=".7"/>
        <circle cx={pivot.x} cy={pivot.y} r="11" fill={ink.cream} stroke={ink.navy} strokeWidth="2"/>
        <circle cx={pivot.x} cy={pivot.y} r="6" fill={ink.coral}/>
        <g transform={`translate(${gate.x} ${gate.y}) rotate(${-bend.angle * 180 / Math.PI})`}>
          <path d="M0-23v46" stroke={ink.white} strokeWidth="5"/><path d="M0-23v46" stroke={ink.deep} strokeWidth="5" strokeDasharray="4 4"/>
          {[-25,25].map(y => <circle key={y} cx="0" cy={y} r="3" fill={ink.coral} stroke={ink.cream} strokeWidth="1.2"/>)}
        </g>
        {s.phase === 'arc' && <>
          <line x1={pivot.x} y1={pivot.y} x2={s.x} y2={s.y} stroke={ink.coral} strokeWidth="2"/>
          <path d={`M${s.x} ${s.y}l${Math.cos(s.angle) * 112} ${-Math.sin(s.angle) * 112}`} stroke={aligned ? ink.foam : ink.white} strokeWidth={aligned ? 3 : 2} strokeDasharray="4 4"/>
        </>}
        <polyline points={lastPoint.current.map(p => p.x + ',' + p.y).join(' ')} fill="none" stroke={ink.cream} opacity=".38" strokeWidth="3"/>
        <TopCar x={s.x} y={s.y} angle={-s.angle * 180 / Math.PI}/>
      </g>
    </Stage>
    <Message>{status}</Message>
    <div className={styles.controlRow}><Pedal label="牵引索" paused={paused} pressed={s.held} change={v => slingInput(s, v)} />
      <span className={styles.hint}>按住空格或按钮挂索，松开出弯</span></div>
  </div>;
}
