'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Metrics, Message, Stage, type SessionProps } from './Cabinet';
import { moveRover, newRoom, rooms, roomWidth, type Direction, type RoverState } from './rover-engine';
import { ink, TopCar } from './Scenery';
import styles from './drives.module.css';

const keys: Record<string, Direction> = { ArrowUp: 'up', w: 'up', ArrowDown: 'down', s: 'down', ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right' };
const rotations = { up: -90, down: 90, left: 180, right: 0 };
function RoomTile({ tile, bridged }: { tile: string; bridged: boolean }) {
  switch (tile) {
    case '#': return <g><rect x="-20" y="-17" width="41" height="35" rx="6" fill={ink.rock}/><rect x="-19" y="-18" width="38" height="31" rx="6" fill="#b5674a" stroke="#874d41" strokeWidth="1.3"/><path d="M-15-12q15-5 29-1M-14 9q14 3 26 0" fill="none" stroke="#d99165" strokeWidth="1.7"/><circle cy="-1" r="1.6" fill={ink.rock}/></g>;
    case 'G': return <g><path d="M-20-17h39l-3 8 4 8-4 7 3 10h-39l4-9-3-8 3-7Z" fill={ink.deep}/>
      {bridged ? <g transform="rotate(-8)"><rect x="-19" y="-9" width="38" height="18" rx="7" fill={ink.teal} stroke={ink.cream} strokeWidth="2"/><path d="M0-8v16M5-8v16" stroke={ink.glass}/></g> : <path d="m-13 12 7-14 4 4 6-12" stroke={ink.teal} fill="none"/>}</g>;
    case 'V': return <g><ellipse cy="3" rx="15" ry="12" fill={ink.rock}/><ellipse rx="15" ry="12" fill={ink.foam} stroke={ink.teal} strokeWidth="2"/><path d="M-10 5Q0 13 11 4" fill="none" stroke={ink.teal}/><ellipse cx="2" cy="-3" rx="5" ry="4" fill={ink.teal}/></g>;
    case 'B': return <g><ellipse cy="5" rx="11" ry="5" fill={ink.rock} opacity=".5"/><circle r="9" fill="#d9db56" stroke={ink.pine} strokeWidth="1.5"/><path d="M-7-6q8 4 4 14M7-5Q0-1 7 6" stroke={ink.white} fill="none" strokeWidth="1.8"/></g>;
    case 'H': return <path d="m-11 1 11-9 11 9M-7-1v9H7v-9" stroke={ink.rock} fill="none" opacity=".65"/>;
    default: return null;
  }
}
export function Rover({ paused, finish }: SessionProps) {
  const [trail, setTrail] = useState<RoverState[]>(() => [newRoom()]);
  const s = trail[trail.length - 1], room = rooms[s.index];
  const padFocus = useRef<HTMLButtonElement>(null);
  const swipe = useRef<{ id: number; x: number; y: number } | null>(null);
  const nextFocus = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!paused) (s.cleared ? nextFocus : padFocus).current?.focus({ preventScroll: true });
  }, [paused, s.cleared, s.index]);
  const move = (dir: Direction) => {
    if (paused) return;
    // The top-down room turns counterclockwise on a portrait display.
    const turned = !!padFocus.current?.parentElement?.querySelector('svg[data-turned]');
    const screenToRoom: Record<Direction, Direction> = { up: 'right', down: 'left', left: 'up', right: 'down' };
    const heading = turned ? screenToRoom[dir] : dir;
    setTrail(prev => {
      const current = prev[prev.length - 1], next = moveRover(current, heading);
      return next === current ? prev : [...prev, next];
    });
  };
  const keyboard = (e: KeyboardEvent) => {
    const dir = keys[e.key];
    if (!dir || paused || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault(); move(dir);
  };
  const next = () => {
    const steps = s.previousSteps + s.steps;
    if (s.index + 1 === rooms.length) {
      finish({ won: true, title: '失物全部归队', detail: `遥控车用 ${steps} 步找回三颗网球，午后的客厅恢复了平静。`, score: Math.max(100, 3000 - steps * 15) });
    } else setTrail([newRoom(s.index + 1, steps)]);
  };
  return <div className={styles.play} onKeyDown={keyboard}>
    <Metrics items={[[room.name, `房间 ${s.index + 1} / 3`], ['行驶步数', s.previousSteps + s.steps], ['找回网球', s.index + Number(s.cleared)]]}/>
    <div className={styles.field}><Stage room label={`${room.name}，遥控车在第 ${Math.floor(s.car / roomWidth) + 1} 行、第 ${s.car % roomWidth + 1} 列。`}>
      <rect x="-640" y="-640" width="1760" height="1520" fill={ink.ochre}/>
      {Array.from({length: 12}, (_,i) => <g key={i}><path d={`M-240 ${i*22}h960 m-80 0v22m-150-22v22m-160-22v22`} fill="none" stroke={ink.rock} opacity=".45"/><path d={`M${(i*43)%300} ${i*22+9}q34-3 72 0`} stroke={ink.sand} fill="none"/></g>)}
      <rect x="38" y="14" width="404" height="212" rx="7" fill={ink.rock} opacity=".5"/>
      <rect x="40" y="10" width="400" height="211" rx="6" fill={ink.teal}/><rect x="45" y="15" width="390" height="201" rx="4" fill={ink.sand} stroke={ink.foam} strokeWidth="2" strokeDasharray="4 3"/>
      {room.map.map((row, y) => Array.from(row, (tile,x) => {
        const idx = y*roomWidth + x;
        return <g key={idx} transform={`translate(${64+x*44} ${37+y*39})`}>
          <rect x="-21" y="-18" width="42" height="37" fill={ink.cream} opacity={(x+y)%2 ? .18 : .38}/>
          <RoomTile tile={tile === 'B' && s.cleared ? '.' : tile} bridged={s.bridged}/>
          {s.slipper === idx && <g transform="rotate(-15)"><path d="M-16-3q0-7 8-7H8q11 0 10 9T6 10H-8q-11 0-8-13Z" fill={ink.teal} stroke={ink.navy} strokeWidth="1.4"/><path d="M0-9q-5 9 0 18l12-1q9-9 0-16Z" fill={ink.glass}/><path d="M3-7q-3 7 0 14" stroke={ink.cream} fill="none"/></g>}
        </g>;
      }))}
      <g data-rover><TopCar x={64 + s.car % roomWidth * 44} y={37 + Math.floor(s.car / roomWidth) * 39} angle={rotations[s.heading]} paint={ink.coral}/></g>
    </Stage>
      <Button ref={padFocus} aria-label="轻点车旁、滑动地毯或用方向键开车" variant="ghost" data-ui-surface className={styles.pedal}
        disabled={paused || s.cleared} onPointerDown={e => {
          if (e.button !== 0 || !e.isPrimary) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          swipe.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        }} onPointerUp={e => {
          const start = swipe.current;
          if (!start || e.pointerId !== start.id) return;
          swipe.current = null;
          let dx = e.clientX - start.x, dy = e.clientY - start.y;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 12) {
            const car = e.currentTarget.parentElement?.querySelector('[data-rover]')?.getBoundingClientRect();
            if (!car) return;
            dx = e.clientX - (car.left + car.width / 2);
            dy = e.clientY - (car.top + car.height / 2);
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
          }
          const horizontal = dx < 0 ? 'left' : 'right';
          const vertical = dy < 0 ? 'up' : 'down';
          move(Math.abs(dx) > Math.abs(dy) ? horizontal : vertical);
        }} onLostPointerCapture={() => { swipe.current = null; }} />
    </div>
    <Message>{s.cleared ? '找到网球了！' : s.message || (s.index === 1 ? '开上银色扫地机，搭车穿过家具。' : '滑动地毯推拖鞋过沟，开到网球处。')}</Message>
    <div className={styles.roverControls}>
      <div className={styles.actions}>{s.cleared ? <Button ref={nextFocus} variant="primary" onClick={next}>{s.index === rooms.length - 1 ? '完成远征' : '进入下一间'}</Button> : <>
        <Button size="sm" icon={<Icon name="undo"/>} disabled={trail.length === 1 || paused} onClick={() => {
          setTrail(t => t.slice(0, -1)); padFocus.current?.focus();
        }}>撤一步</Button>
        <Button size="sm" variant="ghost" disabled={trail.length === 1 || paused} onClick={() => {
          setTrail([newRoom(s.index, s.previousSteps)]); padFocus.current?.focus();
        }}>重置房间</Button></>}</div>
    </div>

  </div>;
}
