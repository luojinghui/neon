'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Radio } from '@/components/ui/radio';
import { Message, Metrics, Pedal, Stage, useDriveClock, type SessionProps } from './Cabinet';
import { elevation, newRally, orders, photoRatios, rallyScore, roads, safeSpeed, tickRally, type Cargo, type Road } from './rally-engine';
import { ink, Pine, Wagon } from './Scenery';
import styles from './drives.module.css';

function MountainRun({ cargo, road, paused, finish }: SessionProps & { cargo: Cargo; road: Road }) {
  const run = useRef(newRally(cargo, road)), s = run.current;
  useDriveClock(!paused, dt => tickRally(s, dt));
  useEffect(() => {
    if (s.phase === 'driving') return;
    const condition = Math.round(s.integrity);
    finish({ won: s.phase === 'won', title: s.phase === 'won' ? '山顶签收' : '这单有些颠簸',
      score: rallyScore(s), detail: `${orders[cargo].name}走过${roads[road].name}，用时 ${s.time.toFixed(1)} 秒，完整度 ${condition}%${cargo === 'camera' ? '，拍到 ' + s.photos + ' 张照片' : ''}。${orders[cargo].need}。` });
  }, [s.phase, s, cargo, road, finish]);
  const carX = 116, offset = s.position - carX, length = roads[road].length;
  const yAt = (world: number) => 170 - elevation(world, road);
  const line = Array.from({ length: 63 }, (_, i) => `${i * 8 - 8},${yAt(i * 8 - 8 + offset).toFixed(1)}`).join(' ');
  const angle = Math.atan2(yAt(s.position + 9) - yAt(s.position - 9), 18) * 180 / Math.PI;
  const limit = safeSpeed(s.position + 28, road);
  const message = s.feedbackTime > 0 ? s.feedback : s.speed > limit + 5 ? '前方颠簸，松油门护住后备箱' : cargo === 'camera' ? '靠近相机标牌时，加速到 66 以上' : '观察前方坡形，平缓路段可以加速';
  return <div className={styles.play}>
    <Metrics items={[[orders[cargo].name, Math.round(s.integrity) + '%'], ['车速', Math.round(s.speed)], [cargo === 'camera' ? '取景' : '用时', cargo === 'camera' ? s.photos + ' / 2' : s.time.toFixed(1) + ' s'], ['剩余路程', Math.ceil(length - s.position) + ' m']]}/>
    <Stage label={`${roads[road].name}，剩余 ${Math.ceil(length - s.position)} 米`}>
      <rect width="480" height="240" fill="#edc49f"/><circle cx="377" cy="53" r="32" fill="#ffe9b3"/>
      <path d="m0 91 52-27 37 14 48-47 29 17 21-7 45 39 42-29 19 12 56-43 46 33 19-7 66 31v80H0Z" fill="#96979d"/>
      <path d="m96 78 41-47 29 17-14-3-12 5-6-8-17 24Zm220-31 33-27 25 18-20-5-7 3-5-4Z" fill={ink.cream}/>
      <path d="m0 130 68-32 38 13 61-33 46 25 41-13 48 21 75-41 50 28 53-15v77H0Z" fill="#688c87"/>
      <path d="M0 145q76-39 145-13t134-1 123-6 78-9v79H0Z" fill={ink.leaf}/>
      {Array.from({length: 17}, (_,i) => <Pine key={i} x={i*34 - (s.position*.32 % 34)} y={147 + (i%3)*3} scale={.55 + (i%4)*.14}/>)}
      <polygon points={`-8,245 ${line} 488,245`} fill={ink.rock}/>
      <polyline points={line} fill="none" stroke={ink.sand} strokeWidth="11"/><polyline points={line} fill="none" stroke={ink.navy} strokeWidth="6"/>
      {Array.from({length: 8}, (_, i) => {
        const world = (Math.floor(offset / 75) + i) * 75, x = world - offset, y = yAt(world);
        return <g key={world}><path d={`M${x} ${y-4}v-10`} stroke={ink.cream} strokeWidth="2"/><circle cx={x} cy={y-14} r="2" fill={ink.coral}/></g>;
      })}
      {(cargo === 'camera' ? [...photoRatios, 1] : [1]).map(ratio => {
        const x = length * ratio - offset, y = yAt(length * ratio);
        return <g key={ratio} transform={`translate(${x} ${y})`}><path d="M0-2v-32" stroke={ink.navy} strokeWidth="2"/>
          {ratio === 1 ? <path d="M0-32h18l-4 5 4 5H0" fill={ink.coral}/> : <g fill={ink.cream} stroke={ink.navy} strokeWidth="2"><rect x="-8" y="-32" width="17" height="12" rx="2"/><circle cx="1" cy="-26" r="3"/></g>}</g>;
      })}
      <Wagon x={carX} y={yAt(s.position) - 4} cargo={cargo} angle={angle}/>
    </Stage>
    <Message>{message}</Message>
    <div className={styles.controlRow}><Pedal label="油门" pressed={s.throttle} paused={paused} change={v => { s.throttle = v; }} />
      <span className={styles.hint}>按住空格或按钮加速，松开减速</span></div>
  </div>;
}
export function Rally(props: SessionProps) {
  const [cargo, setCargo] = useState<Cargo>('pizza'), [road, setRoad] = useState<Road>('ridge'), [departed, setDeparted] = useState(false);
  if (departed) return <MountainRun {...props} cargo={cargo} road={road}/>;
  return <div className={styles.play}>
    <fieldset className={styles.options}><legend>选一份订单</legend>
      <Radio.Group appearance="card" value={cargo} onChange={e => setCargo(e.target.value as Cargo)}
        options={(Object.keys(orders) as Cargo[]).map(key => ({ value: key, label: orders[key].name, description: orders[key].need }))}/></fieldset>
    <fieldset className={styles.options}><legend>选择送货路线</legend>
      <Radio.Group appearance="card" value={road} onChange={e => setRoad(e.target.value as Road)}
        options={[{ value: 'ridge', label: '山脊近道', description: '1.4 km · 连续陡坡' }, { value: 'valley', label: '河谷长路', description: '1.84 km · 平缓起伏' }]}/></fieldset>
    <Button variant="primary" size="lg" disabled={props.paused} onClick={() => setDeparted(true)}>接单发车</Button>
  </div>;
}
