'use client';

import { useEffect, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon, type IconName } from '@/components/ui/icon';
import type { EmbeddedGameProps } from '../types';
import { ink, Lighthouse, milk, paint } from './Art';
import { Console, Steps } from './Console';
import { beaconStart, build, location, nextWave, pads, route, tick, units, type Unit } from './solo-engine';
import styles from './voyage.module.css';

const lamps: Record<Unit, { name: string; icon: IconName; tone: string; effect: string }> = {
  pulse: { name: '脉冲', icon: 'thunderbolt', tone: 'warning', effect: '快射 · 单体' },
  frost: { name: '霜环', icon: 'aim', tone: 'info', effect: '减速 · 广域' },
  prism: { name: '棱镜', icon: 'star', tone: 'accent', effect: '折射 · 双目标' }
};
const trail = route.map(point => point.join(',')).join(' ');

export default function Beacon({ paused, onStatusChange }: EmbeddedGameProps) {
  const sky = useId();
  const ground = useId();
  const [state, setState] = useState(beaconStart);
  const [selected, setSelected] = useState(0);
  const [unit, setUnit] = useState<Unit>('pulse');
  const [hold, setHold] = useState(false);
  const [hidden, setHidden] = useState(false);
  const running = state.phase === 'running';
  const done = state.phase === 'won' || state.phase === 'lost';
  const tower = state.towers[selected];
  useEffect(() => {
    const update = () => setHidden(document.hidden);
    update(); document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  useEffect(() => {
    if (!running || hold || paused || hidden) return;
    let frame = 0, prior = performance.now();
    const step = (now: number) => {
      if (now - prior >= 40) {
        const delta = Math.min((now - prior) / 1000, 0.1); prior = now;
        setState(previous => tick(previous, delta));
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [running, hold, paused, hidden]);
  useEffect(() => { onStatusChange?.(`第 ${state.wave || 1} 波 · 灯火 ${state.light}`); }, [onStatusChange, state.wave, state.light]);
  return <Console game="beacon" station="灯塔值守"
    meter={<div className={styles.meter}><span>灯火 {state.light} / 5</span><Steps current={state.light} total={5}/></div>}
    display={<div className={styles.island}>
      <svg viewBox="0 0 400 250" className={styles.poster} aria-label="灯塔防线" role="img">
        <defs><linearGradient id={sky} x2=".13" y2="1"><stop stopColor={paint('info')}/><stop offset=".72" stopColor={paint('info-soft')}/></linearGradient>
          <linearGradient id={ground} x2=".6" y2="1"><stop stopColor={paint('success-soft')}/><stop offset=".78" stopColor={paint('success-soft')}/><stop offset="1" stopColor={paint('success')}/></linearGradient></defs>
        <rect width="400" height="250" fill={`url(#${sky})`}/>
        <g fill={milk} opacity=".77">{Array.from({ length: 26 }, (_, index) => <circle key={index} cx={index * 71 % 400} cy={8 + index * 13 % 55} r={index % 5 ? .65 : 1.45}/>)}</g>
        <g stroke={milk} fill="none" strokeLinecap="round" opacity=".48"><path d="M32 35h30m4 0h8m81-14h25m-12 4h23m150 20h29"/><path d="m87 24 8-4 8 4m2-2 5-3 6 3" strokeWidth="1.5"/></g>
        <circle cx="298" cy="46" r="29" fill={paint('warning-soft')}/><circle cx="298" cy="46" r="22" fill={paint('warning')} opacity=".42"/>
        <path d="m0 76 53-27 36 17 48-38 61 40 46-21 61 21 59-32 36 16v198H0Z" fill={paint('info')} opacity=".2"/>
        <path d="M0 130Q42 83 108 96t95-12 94-4 103-17v187H0Z" fill={`url(#${ground})`}/>
        <path d="M0 197q70 31 125 12t102 7 80 1 93-22v55H0Z" fill={paint('info')} opacity=".36"/>
        <g fill="none" stroke={milk} strokeLinecap="round" opacity=".65"><path d="m17 222 29 1m11 5 19 1m120-10 25 1m8 4 16 1m83-7 29-2m10-4 18-3"/><path d="m84 236 23-1m38 6 37-1m118-4 18-1"/></g>
        <g fill={paint('success')} opacity=".45">{[[18,121],[28,118],[68,83],[202,182],[213,187],[286,124],[301,113],[105,146],[361,174]].map(([left, top]) =>
          <path key={left} transform={`translate(${left} ${top})`} d="m0 0 5-12 5 12h-3l4 6H-1l4-6Z"/>)}</g>
        <polyline points={trail} fill="none" stroke={paint('warning')} strokeWidth="21" strokeLinejoin="round" opacity=".3"/>
        <polyline points={trail} fill="none" stroke={paint('foreground-secondary')} strokeWidth="1.5" strokeDasharray="3 5" opacity=".7"/>
        {!running && !done && <circle cx={pads[selected][0]} cy={pads[selected][1]} r={(tower?.unit || unit) === 'frost' ? 90 : 82} fill={paint('info')} fillOpacity=".07" stroke={paint('info')} strokeOpacity=".5" strokeWidth="1" strokeDasharray="2 5"/>}
        <path d="M380 37 273 13l-9 28Z" fill={paint('warning')} opacity={state.light ? '.38' : '0'}/>
        <g transform="translate(380 64) scale(.57)"><Lighthouse/></g>
        {pads.map(([left, top], index) => {
          const built = state.towers[index];
          return <g key={left} transform={`translate(${left} ${top})`}>
            {selected === index && !running && !done && <circle r="30" fill="none" stroke={paint('primary')} strokeDasharray="3 4" strokeWidth="1.8"/>}
            <ellipse cy="7" rx="18" ry="8" fill={ink} opacity=".23"/><ellipse cy="3" rx="17" ry="9" fill={paint('foreground-secondary')}/><ellipse rx="17" ry="9" fill={milk}/>
            {built ? <><path d="m-8 0 3-16h10L9 0q-8 6-17 0Z" fill={ink}/>
              <path d={built.unit === 'prism' ? 'M0-31 10-18 0-10-10-18Z' : built.unit === 'frost' ? 'm-9-23 9-5 9 5v9l-9 4-9-4Z' : 'm-6-26 15 2-3 12-14-2Z'} fill={paint(lamps[built.unit].tone)} stroke={ink} strokeWidth="1.5"/>
              {Array.from({ length: built.level }, (_, mark) => <circle key={mark} cx={-3 + mark * 3} cy="-4" r="1.1" fill={milk}/>)}</>
              : <path d="M-5 0H5M0-4v8" stroke={ink} strokeWidth="2"/>}
          </g>;
        })}
        {state.motes.map(mote => {
          const [left, top] = location(mote.along);
          return <g key={mote.id} transform={`translate(${left} ${top})`}>
            <ellipse cy="5" rx="8" ry="3" fill={ink} opacity=".22"/>
            <path d="M-8 3q-2-14 7-13 9-2 10 12l-4-1-2 3-4-2-4 2Z" fill={mote.slow ? paint('info') : paint('accent')} stroke={ink} strokeWidth="1.3"/>
            <path d="M1-5v2m4-2v2" stroke={milk} strokeWidth="2"/>
            <path d="M-7-14H7" stroke={ink} opacity=".28" strokeWidth="2"/><path d={`M-7-14h${14 * mote.hp / mote.max}`} stroke={paint('success')} strokeWidth="2"/>
          </g>;
        })}
        {state.rays.map((ray, index) => <line key={index} x1={pads[ray.from][0]} y1={pads[ray.from][1] - 18} x2={ray.to[0]} y2={ray.to[1] - 3} stroke={paint(lamps[ray.unit].tone)} strokeWidth="3.5" strokeLinecap="round" opacity={ray.life * 5}/>)}
      </svg>
      {pads.map(([left, top], index) => <Button key={index} data-ui-surface variant="ghost" className={styles.pad} disabled={running || done || paused}
        style={{ left: `${left / 4}%`, top: `${top / 2.5}%` }} aria-pressed={selected === index} aria-label={`选择 ${index + 1} 号灯座`} onClick={() => setSelected(index)}/>)}
    </div>}>
    <div className={styles.line}><h2 aria-live="polite">{done ? state.light ? '长夜已过' : '灯火熄灭' : running ? hold ? '值守暂停' : '雾灵来袭' : '布置光阵'}</h2><span className={styles.chip}>波次 {state.wave} / 5</span></div>
    {!running && !done && <>
      <div className={styles.line}><p>{selected + 1} 号灯座 · {tower ? `${lamps[tower.unit].name} Lv.${tower.level}` : '空闲'}</p><span>ϟ {state.charge}</span></div>
      {!tower && <div className={styles.actions}>{units.map(item => <Button key={item} size="sm" aria-pressed={unit === item} icon={<Icon name={lamps[item].icon}/>} onClick={() => setUnit(item)}>{lamps[item].name}</Button>)}</div>}
      <p>{lamps[tower?.unit || unit].effect}</p>
      <Button disabled={paused || state.charge < 2 || tower?.level === 3} onClick={() => setState(prior => build(prior, selected, unit))}>{tower ? tower.level === 3 ? '已满级' : '升级' : '点亮灯座'} · ϟ 2</Button>
    </>}
    {running && <p>守住航标，别让雾灵抵达灯塔。</p>}
    {done ? <Button variant="primary" onClick={() => { setState(beaconStart()); setHold(false); setSelected(0); }}>再次值守</Button>
      : running ? <Button icon={<Icon name={hold ? 'caret-right-filled' : 'pause'}/>} onClick={() => setHold(!hold)}>{hold ? '继续' : '暂停'}</Button>
      : <Button variant="primary" disabled={paused || !state.towers.some(Boolean)} icon={<Icon name="caret-right-filled"/>} onClick={() => setState(nextWave)}>迎接第 {state.wave + 1} 波</Button>}
  </Console>;
}
