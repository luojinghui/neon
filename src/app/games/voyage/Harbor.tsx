'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import type { EmbeddedGameProps } from '../types';
import { ShipArt } from './Art';
import { Console, ShareLink } from './Console';
import { BEARINGS, canLaunch, fleetFor, GRID, type Ship } from './solo-engine';
import styles from './voyage.module.css';

const tones = ['accent', 'info', 'warning', 'success'];
const exits = [[0, -1], [1, 0], [0, 1], [-1, 0]];

export default function Harbor({ paused, onStatusChange }: EmbeddedGameProps) {
  const [seed, setSeed] = useState(0);
  const [fleet, setFleet] = useState<Ship[]>([]);
  const [target, setTarget] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [mark, setMark] = useState<{ ship: Ship; kind: 'leave' | 'bump' | 'hint' } | null>(null);
  const [message, setMessage] = useState('轻点飞船，沿船头方向离港');
  const [best, setBest] = useState(0);
  const [url, setUrl] = useState('');
  const chartRef = useRef<HTMLDivElement>(null);
  const restartRef = useRef<HTMLButtonElement>(null);
  const focusAfterLaunch = useRef<number | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const daily = Number(new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10).replace(/-/g, ''));
    const code = params.get('chart') || '';
    const chart = /^\d{8}$/.test(code) ? Number(code) || daily : daily;
    const ships = fleetFor(chart);
    setSeed(chart); setFleet(ships); setTarget(ships.length);
    setUrl(`${location.origin}/games/harbor?chart=${chart}`);
    try { const memory = JSON.parse(localStorage.getItem('voyage:harbor') || 'null'); if (memory?.chart === chart) setBest(memory.best); } catch {}
  }, []);
  useEffect(() => {
    if (!mark || mark.kind === 'hint') return;
    const timer = window.setTimeout(() => setMark(null), 470);
    return () => window.clearTimeout(timer);
  }, [mark]);
  const done = target > 0 && !fleet.length;
  useEffect(() => {
    const cell = focusAfterLaunch.current;
    if (cell === null) return;
    focusAfterLaunch.current = null;
    const buttons = Array.from(chartRef.current?.querySelectorAll<HTMLButtonElement>('button[data-cell]') || []);
    (buttons.find(button => Number(button.dataset.cell) > cell) || buttons[0] || restartRef.current)?.focus({ preventScroll: true });
  }, [fleet]);
  useEffect(() => { if (target) onStatusChange?.(done ? '全员离港' : `剩余 ${fleet.length} 艘`); }, [onStatusChange, done, fleet.length, target]);
  function launch(ship: Ship, keyboard: boolean) {
    if (paused) return;
    const next = attempts + 1;
    setAttempts(next);
    if (!canLaunch(ship, fleet)) {
      setMark({ ship, kind: 'bump' }); setMessage('航线被挡，先放走前面的船'); return;
    }
    if (keyboard) focusAfterLaunch.current = ship.cell;
    setFleet(fleet.filter(other => other.cell !== ship.cell)); setMark({ ship, kind: 'leave' });
    setMessage(fleet.length === 1 ? '全员离港！' : '顺利离港');
    if (fleet.length === 1 && (!best || best > next)) {
      setBest(next); try { localStorage.setItem('voyage:harbor', JSON.stringify({ chart: seed, best: next })); } catch {}
    }
  }

  return <Console game="harbor" station="每日航图" meter={<span>离港 {target - fleet.length} / {target} · {attempts} 步</span>}
    display={<div className={styles.chart}>
      <div ref={chartRef} className={styles.board} role="group" aria-label="星港航图">
        {Array.from({ length: GRID * GRID }, (_, cell) => {
          const ship = fleet.find(item => item.cell === cell);
          const flag = mark?.ship.cell === cell ? mark.kind : undefined;
          const sprite = ship || (flag === 'leave' ? mark?.ship : null);
          return <div key={cell} className={styles.berth} data-mark={flag}>
            {sprite && <svg aria-hidden="true" viewBox="0 0 64 64" className={styles.ship} style={{ '--flight-x': `${exits[sprite.bearing][0] * 160}%`, '--flight-y': `${exits[sprite.bearing][1] * 160}%` } as CSSProperties}>
              <g transform={`rotate(${sprite.bearing * 90} 32 32)`}><ShipArt tone={tones[cell % 4]}/></g></svg>}
            {ship && <Button data-ui-surface data-cell={cell} variant="ghost" className={styles.hit} disabled={paused}
              aria-label={`${Math.floor(cell / GRID) + 1} 行 ${cell % GRID + 1} 列，向${BEARINGS[ship.bearing]}离港`} onClick={event => launch(ship, event.detail === 0)}/>}
          </div>;
        })}
      </div></div>}>
    {done && <h2>星港已清空</h2>}
    <p role="status">{message}</p>
    {done && <p>本次 {attempts} 步 · 最佳 {best} 步</p>}
    <div className={styles.actions}>
      {!done && <Button disabled={!fleet.length || paused} icon={<Icon name="bulb"/>} onClick={() => {
        const ship = fleet.find(item => canLaunch(item, fleet));
        if (ship) { setMark({ ship, kind: 'hint' }); setMessage(`第 ${Math.floor(ship.cell / GRID) + 1} 行亮起的飞船可以放行`); }
      }}>领航灯</Button>}
      <Button ref={restartRef} variant={done ? 'primary' : 'ghost'} disabled={!seed || paused} icon={<Icon name="redo"/>} onClick={() => {
        setFleet(fleetFor(seed)); setAttempts(0); setMark(null); setMessage('航图已复位');
      }}>重开</Button>
      {url && <ShareLink url={url} label="挑战同一张图" compact={!done}/>}
    </div>
  </Console>;
}
