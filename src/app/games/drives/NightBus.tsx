'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Message, Metrics, Stage, type SessionProps } from './Cabinet';
import { board, busOutcome, connections, links, newBus, passengers, stations, travel } from './bus-engine';
import { ink, Pine } from './Scenery';
import styles from './drives.module.css';

function Spirit({ id, x, y }: { id: number; x: number; y: number }) {
  return <g transform={`translate(${x} ${y})`}>
    {id === 0 ? <g stroke={ink.foam} fill={ink.glass}><path d="M-7 0a7 7 0 1 1 14 0q-3 3-5 0-2 3-4 0-3 3-5 0Z"/><path d="M-4 1q2 3 0 6m5-6q-2 4 1 7m3-7q2 2 1 4" fill="none"/></g>
      : id === 1 ? <g stroke={ink.cream}><path d="M0-1q-2 5 1 10m-1-10-5-4m5 4v-7m0 7 5-4"/>{[-5,0,5].map((n,i) => <circle key={n} cx={n} cy={i===1?-8:-5} r="3" fill={ink.foam}/>)}</g>
      : <g fill={ink.ochre}><path d="m-7-5 0-5 5 4q3-1 5 0l5-4-1 7q1 8-7 8-9 0-7-10Z"/><path d="m-6-3 5 2-3 2Zm12 0-5 2 3 2Z" fill={ink.deep}/></g>}
  </g>;
}
export function NightBus({ paused, finish }: SessionProps) {
  const [s, set] = useState(newBus), status = busOutcome(s);
  const firstAction = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!paused) firstAction.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true });
  }, [paused, s.stop]);
  useEffect(() => {
    if (status === 'playing') return;
    const won = status === 'won', count = s.tickets.filter(t => t === 'delivered').length;
    finish({ won, title: won ? '末班车抵达' : '灯油见底了', detail: `本班途经 ${s.trips} 段山路，送达 ${count} 位乘客，剩余 ${s.fuel} 格灯油。${won ? '森林里的灯一盏盏亮了起来。' : '下次可以载着水母走隧道，省下绕路的灯油。'}`, score: count * 300 + s.fuel * 100 });
  }, [s, status, finish]);
  const station = stations[s.stop], aboard = s.tickets.filter(t => t === 'aboard').length;
  const routes = connections(s);
  const waiting = passengers.findIndex((p, i) => p.from === s.stop && s.tickets[i] === 'waiting');
  return <div className={styles.play}>
    <Metrics items={[[station.name, '当前车站'], ['车上乘客', aboard + ' / 2'], ['剩余灯油', s.fuel + ' 格'], ['已送达', s.tickets.filter(t => t === 'delivered').length + ' / 3']]}/>
    <div className={styles.field} ref={firstAction}><Stage interactive label={`月桂森林路线图。当前${station.name}。虚线是需要乘客能力的近路。`}>
      <rect x="-640" y="-640" width="1760" height="1520" fill="#173642"/>
      <circle cx="417" cy="30" r="14" fill={ink.cream}/><circle cx="422" cy="25" r="14" fill="#173642"/>
      {Array.from({length: 36}, (_,i) => <circle key={i} cx={(i*61+13)%480} cy={(i*37+7)%160} r={i%4===0?1.4:.8} fill={ink.sand} opacity=".75"/>)}
      <path d="m0 74 44-28 34 15 56-40 54 29 46-30 44 26 35-14 51 23 37-13 79 24v174H0Z" fill="#284951"/>
      <path d="M0 133q86-60 164-18t139-16 177 8v133H0Z" fill="#294e4c"/>
      <path d="M0 222q75-37 137-17t126-20 117-20 100-23" fill="none" stroke="#4f8380" strokeWidth="13"/>
      {Array.from({length: 39}, (_,i) => <Pine key={i} x={(i*59+9)%480} y={65 + (i*47)%177} scale={.36+(i%4)*.14} color="#193e3d"/>)}
      {links.map(l => {
        const a = stations[l.a], b = stations[l.b], lit = (l.a === s.stop || l.b === s.stop) && (l.requires === undefined || s.tickets[l.requires] === 'aboard');
        return <g key={l.a + '-' + l.b}><path d={`M${a.x} ${a.y}L${b.x} ${b.y}`} stroke={ink.deep} strokeWidth="6"/>
          <path d={`M${a.x} ${a.y}L${b.x} ${b.y}`} stroke={lit ? ink.sand : ink.sea} strokeWidth={lit ? 3.5 : 2} strokeDasharray={l.requires !== undefined ? '5 4' : undefined}/></g>;
      })}
      {stations.map((st,i) => <g key={st.name} transform={`translate(${st.x} ${st.y})`}>
        <g className={styles.stationLabel}><circle r={i === s.stop ? 10 : 6} fill={i === s.stop ? ink.ochre : ink.foam} stroke={ink.deep} strokeWidth="3"/>
        <text y="22" textAnchor="middle" fontSize="12" fill={ink.white} stroke={ink.deep} strokeWidth="3" paintOrder="stroke">{st.name}</text>
        {passengers.map((p, j) => p.from === i && s.tickets[j] === 'waiting' ? <Spirit key={p.name} id={j} x={15} y={-11}/> : null)}
        </g>
      </g>)}
      <g className={styles.busMove} style={{ transform: `translate(${station.x}px, ${station.y-9}px)` }}>
        <rect x="-13" y="-10" width="26" height="13" rx="4" fill={ink.teal} stroke={ink.cream} strokeWidth="1.5"/>
        {[-9,-3,3].map(x => <rect key={x} x={x} y="-7" width="4" height="5" fill={ink.sand}/>)}
        <circle cx="-8" cy="3" r="3" fill={ink.deep}/><circle cx="8" cy="3" r="3" fill={ink.deep}/>
      </g>
      {stations.map((st, i) => {
        const road = routes.find(link => link.dest === i);
        const pickup = i === s.stop && waiting >= 0;
        if (!road && !pickup) return null;
        const disabled = paused || (pickup ? aboard >= 2 : !!road?.reason);
        const label = pickup ? '接上' + passengers[waiting].name : '驶向' + st.name;
        return <g key={i} transform={`translate(${st.x} ${st.y})`}><g className={styles.stationLabel}>
          <circle r="14" fill="none" stroke={ink.sand} strokeDasharray={disabled ? '2 4' : undefined} opacity={disabled ? .5 : 1}/>
          <text y="36" textAnchor="middle" fontSize="11" fill={ink.cream} stroke={ink.deep} strokeWidth="3" paintOrder="stroke">
            {pickup ? '接乘客' : road?.reason || road?.cost + ' 格油'}</text>
          <foreignObject x="-28" y="-23" width="56" height="60">
            <Button data-ui-surface variant="ghost" className={styles.mapHit} aria-label={label}
              disabled={disabled} onClick={() => set(prev => pickup ? board(prev, waiting) : travel(prev, i))}/>
          </foreignObject>
        </g></g>;
      })}
    </Stage></div>
    <Message>{s.note} {waiting >= 0 ? passengers[waiting].name + '要去' + stations[passengers[waiting].to].name : '轻点亮起的车站前往'}</Message>
    <details className={styles.manifest}><summary>乘客车票 · {aboard} / 2</summary>
      {passengers.map((p, i) => <p key={p.name}>{p.name} · {s.tickets[i] === 'delivered' ? '已送达' : s.tickets[i] === 'aboard' ? '车上' : stations[p.from].name} → {stations[p.to].name} · {p.ability}</p>)}
    </details>
  </div>;
}
