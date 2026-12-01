'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import type { EmbeddedGameProps } from '../types';
import { ink, milk, paint, Poster } from './Art';
import { Console, ShareLink, Steps } from './Console';
import bank from './questions.json';
import { useDuet, type Radio, type Repair } from './useDuet';
import styles from './voyage.module.css';

const ports = ['A', 'B', 'C'];
const signs = ['☾', '✦', '△', '◇'];
const names = ['月牙', '星芒', '三角', '菱形'];
function Jack({ index }: { index: number }) {
  return <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <circle cx="12" cy="13" r="9.5" fill={ink}/>
    <circle cx="12" cy="11" r="9" fill={paint(['accent', 'info', 'warning'][index])}/>
    <circle cx="12" cy="11" r="5.5" fill={ink}/><circle cx="12" cy="11" r="2" fill={milk} opacity=".7"/>
    <path d="M5.5 9q1-4 5-5" fill="none" stroke={milk} strokeWidth="1.5" strokeLinecap="round" opacity=".7"/>
  </svg>;
}
function Glyph({ signal }: { signal: number }) {
  const lines = signal % 3 + 1;
  return <span className={styles.glyph} role="img" aria-label={`${names[Math.floor(signal / 3)]}，${lines} 格`}>
    <span aria-hidden="true">{signs[Math.floor(signal / 3)]}</span><span aria-hidden="true" className={styles.bars}>{Array.from({ length: lines }, (_, index) => <i key={index}/>)}</span>
  </span>;
}
function Scope({ session }: { session: Repair }) {
  return <div className={styles.scope}>
    <div className={styles.scopeRail}><span>◉ &nbsp; {session.seat ? 'DECODER' : 'SCOPE'}</span><span>{session.round === 3 ? 'OK' : `0${session.round + 1}`}</span></div>
    <div className={styles.screen}>
      {session.done ? <Icon name={session.lives ? 'check-circle' : 'close-circle'} size={56}/> :
        session.signal !== null ? <Glyph signal={session.signal}/> : <span className={styles.trace}>∿</span>}
    </div>
    <div className={styles.scopeRail}><span>◌ &nbsp; {session.seat ? '译码工位' : '接线工位'}</span><Steps current={session.lives} total={3}/></div>
  </div>;
}
function RadioReveal({ session }: { session: Radio }) {
  const [host, guest] = session.answers!;
  return <><h2>同频 {host.filter((value, index) => value === guest[index]).length} / 3</h2>
    {session.questions.map((question, index) => <div className={styles.result} key={question}>
      <strong>{bank[question][0]}</strong><span>{host[index] === guest[index] ? '◎ ' + bank[question][1 + host[index]] :
        [session.mine[index], session.answers![1 - session.seat][index]].map(choice => bank[question][1 + choice]).join(' / ')}</span></div>)}</>;
}

export default function Duet({ game, paused, onStatusChange }: EmbeddedGameProps & { game: 'radio' | 'repair' }) {
  const { session, id, booting, busy, error, act } = useDuet(game, paused);
  const radio = session?.game === 'radio' ? session : null;
  const repair = session?.game === 'repair' ? session : null;
  const step = radio?.mine.length ?? repair?.round ?? 0;
  const stateLabel = session?.done ? '已完成' : session?.paired ? '双人在线局' : '双人频道';
  useEffect(() => { onStatusChange?.(stateLabel); }, [stateLabel, onStatusChange]);
  const question = radio && step < 3 ? bank[radio.questions[step]] : null;
  const disabled = busy || paused;
  const invite = session ? `${window.location.origin}/games/${game}?duet=${session.id}` : '';
  const action = (type: string, value?: number) => void act({ type, value, round: step, revision: session?.revision });
  return <Console game={game} station={game === 'radio' ? '双人盲选' : '双人协作'}
    meter={<div className={styles.meter}><span>{session ? session.seat ? '频道 B' : '频道 A' : '双人联机'}</span><Steps current={step} total={3}/></div>}
    display={repair ? <Scope session={repair}/> : <div className={styles.receiver}>
      <Poster game={game} dial={Math.min(6, step * 2 + 1)}/>
      <div className={styles.frequency}><span>{game === 'radio' ? `FM　${(87.6 + step * 3.4).toFixed(1)}` : 'LUNA　03'}</span>
        <div className={styles.wave} aria-hidden="true">{Array.from({ length: 27 }, (_, index) => <i key={index} style={{ height: `${20 + Math.abs(Math.sin(index * 0.87 + step) * Math.cos(index / 9)) * 80}%` }}/>)}</div></div>
    </div>}>
    {!session ? <>
      <h2>{game === 'radio' ? '调到同一频率' : '接通月背控制台'}</h2>
      <p>{game === 'radio' ? '各选三次，最后一起揭晓。' : '一人看信号，一人查手册。'}</p>
      <Button variant="primary" loading={booting || busy} disabled={paused} icon={<Icon name="team"/>} onClick={() => action(id ? 'join' : 'create')}>
        {id ? '加入频道' : '开启频道'}</Button>
      {id && !booting && <Button variant="ghost" disabled={disabled} onClick={() => action('create')}>另开一局</Button>}
    </> : <>
      {radio && (radio.done ? <RadioReveal session={radio}/> : question ? <>
        <h2>{question[0]}</h2>
        <div className={styles.picks}>{question.slice(1).map((label, index) => <Button key={label} align="start" disabled={disabled} onClick={() => action('pick', index)}>
          <span className={styles.keycap}>{index ? 'B' : 'A'}</span>{label}</Button>)}</div>
      </> : <><h2>信号已封存</h2><p>搭档已调频 {radio.partnerCount} / 3，双人完成后揭晓。</p></>)}
      {repair && (repair.done ? <><h2>{repair.lives ? '月背已复电' : '保险丝已熔断'}</h2><p>修复模块 {repair.round} / 3</p></>
        : !repair.paired ? <><h2>等待译码员</h2><p>把频道发给搭档，分头上岗。</p></>
        : repair.seat === 0 ? <>
          <div className={styles.line}><h2>连接端口</h2><span className={styles.chip}>保险丝 × {repair.lives}</span></div>
          <Button disabled={disabled || repair.sent} icon={<Icon name="send"/>} onClick={() => action('signal')}>{repair.sent ? '信号已发出' : '发送面板信号'}</Button>
          <p role="status">{repair.reply === null ? '等待搭档回传端口' : `搭档建议接入 ${ports[repair.reply]} 口`}</p>
          <div className={styles.ports}>{ports.map((port, index) => <Button key={port} icon={<Jack index={index}/>} disabled={disabled} aria-label={`连接 ${port} 口`} onClick={() => action('connect', index)}>{port}</Button>)}</div>
        </> : <>
          <h2>译码手册</h2><div className={styles.legend}>{repair.rows?.map(row => <div key={row.signal}><Glyph signal={row.signal}/><b>→ {ports[row.port]}</b></div>)}</div>
          <p role="status">{repair.reply === null ? '对照信号，回传端口' : `已回传 ${ports[repair.reply]} 口`}</p>
          <div className={styles.ports}>{ports.map((port, index) => <Button key={port} icon={<Jack index={index}/>} disabled={disabled} aria-label={`回传 ${port} 口`} aria-pressed={repair.reply === index} onClick={() => action('relay', index)}>{port}</Button>)}</div>
        </>)}
      {!session.paired && <ShareLink url={invite}/>}
      {session.done && <Button variant="primary" loading={busy} onClick={() => action('create')}>新开频道</Button>}
    </>}
    {error && <p role="alert">{error}</p>}
  </Console>;
}
