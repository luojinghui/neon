'use client';

import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Tabs } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { characters } from '@/lib/fireworksText';
import { days, limits, validDay } from '@/lib/fireworksCard';
import { backdropHtml, catalog, frameHtml, giftHtml, lookClass, lookColors, paperHtml, pools, setHtml, shuffle } from './catalog';
import type { Dates } from './dates';
import type { Phase } from './GiftCard';
import { moods, occasions, partKeys, sameLook, suiteLook, suiteName, suites, wording, type Card, type Look, type Occasion } from './model';
import { palettes, paint } from './palettes';
import { clip, type Draft } from './useCard';
import './scene.css';
import styles from './CardEditor.module.css';

const tabs = [
  { key: 'suites', label: '成套' },
  { key: 'parts', label: '搭配' },
  { key: 'words', label: '照片与文字' }
];
const poolOptions = Object.entries(pools).map(([value, label]) => ({ value: value as keyof typeof pools, label }));
const dateOptions: { value: Card['dateStyle']; label: string }[] = [
  { value: 'solar', label: '公历' },
  { value: 'lunar', label: '农历' },
  { value: 'both', label: '公历与农历' },
  { value: 'none', label: '不显示' }
];
const names = { to: '收件人', from: '落款', title: '标题', body: '正文' };
const onFace = ['frame', 'paper', 'layout', 'type'];
const illustrated = ['gift', 'set', 'frame', 'paper'];

/** 缩略图用真实素材缩小绘制，内容只来自素材常量和已校验的日期。 */
const Thumb = memo(function Thumb({ part, name, look, date, calendar }: { part: string; name: string; look: Look } & Dates) {
  const dates = { date, calendar };
  const face = (key: Look['paper'], front = '') =>
    `<div class="card"><div class="paper">${paperHtml(key)}<div class="win"></div></div></div>` + (front && `<div class="front">${front}</div>`);
  const draw: Record<string, () => [string, string]> = {
    suite: () => ['scene ' + lookClass(look), `<div class="backdrop">${backdropHtml(look)}</div>` + giftHtml(look.gift, dates)],
    gift: () => ['g-' + name, giftHtml(name as Look['gift'], dates)],
    set: () => ['scene s-' + name, `<div class="backdrop">${setHtml(name as Look['set'])}</div>`],
    frame: () => ['front-only f-' + name, face('plain', frameHtml(name as Look['frame'], dates))],
    paper: () => ['sheet p-' + name, face(name as Look['paper']) + '<div class="copy"><p></p></div>']
  };
  const [variant, content] = draw[part]();
  // 信纸会改变字色与边线，其余缩略图沿用外层的当前配色。
  const colors = part === 'suite' ? lookColors(look) : part === 'paper' ? paint(look.palette, 'bg3', name as Look['paper']) : undefined;
  return (
    <span className={'thumb' + (part === 'frame' || part === 'paper' ? ' square' : '')}>
      <span className={'mini ' + variant} style={colors as CSSProperties} dangerouslySetInnerHTML={{ __html: content }} />
    </span>
  );
});

function Tile({ name, on, pick, children }: { name: string; on: boolean; pick: () => void; children: ReactNode }) {
  return (
    <Button variant="ghost" feedback="none" data-ui-surface="" className={styles.tile} aria-pressed={on} aria-label={name} onClick={pick}>
      {children}
      <span>{name}</span>
    </Button>
  );
}

function Chips({ label, options, value, pick }: { label: string; options: [string, string][]; value: string; pick: (key: string) => void }) {
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = row.current!;
    const item = host.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (item) host.scrollLeft = item.offsetLeft - (host.clientWidth - item.offsetWidth) / 2;
  }, [value]);
  return (
    <div ref={row} className={styles.chips} role="group" aria-label={label}>
      {options.map(([key, name]) => (
        <Button key={key} variant="ghost" aria-pressed={value === key} onClick={() => pick(key)}>
          {name}
        </Button>
      ))}
    </div>
  );
}

function TextField({ name, card, edit }: { name: keyof typeof names; card: Card; edit: Draft['edit'] }) {
  const Field = name === 'body' ? Textarea : Input;
  const limit = limits[name];
  const save = (value: string) => edit({ [name]: clip(value, limit) });
  return (
    <label className={styles.field}>
      <span>
        {names[name]}
        <small>
          {characters(card[name]).length} / {limit}
        </small>
      </span>
      <Field
        {...(name === 'body' ? { rows: 2 } : {})}
        value={card[name]}
        aria-label={names[name]}
        // 拼音输入途中先不截断，否则候选字会被打断。
        onChange={(e) => ((e.nativeEvent as InputEvent).isComposing ? edit({ [name]: e.target.value }) : save(e.target.value))}
        onCompositionEnd={(e) => save(e.currentTarget.value)}
      />
    </label>
  );
}

function DayField({ label, value, change }: { label: string; value: string; change: (day: string) => void }) {
  // 键盘输入年份时会先出现不完整的日期，等有效后再写入。
  const [typed, setTyped] = useState<string>();
  return (
    <label className={styles.field}>
      <span>{label}</span>
      <Input
        type="date"
        aria-label={label}
        min={days.min}
        max={days.max}
        value={typed ?? value}
        onChange={(e) => {
          setTyped(e.target.value);
          if (validDay(e.target.value)) change(e.target.value);
        }}
        onBlur={() => setTyped(undefined)}
      />
    </label>
  );
}

/** 画窗照片：没有时只有一个按钮，选好后直接在上方的窗里拖动取景。 */
function PhotoField({ draft, show }: { draft: Draft; show: (phase: Phase) => void }) {
  const { picture, card, edit, addPhoto, removePhoto } = draft;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const pick = () => input.current?.click();
  async function load(file?: File) {
    if (!file || loading) return;
    setLoading(true);
    setError('');
    try {
      await addPhoto(file);
      show('card');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  const { photo } = card;
  return (
    <div className={styles.field}>
      {picture && photo ? (
        <div className={styles.photo}>
          {/* 本机照片的临时地址，不经过图片优化。 */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={picture.url} alt="" />
          <small
            tabIndex={0}
            role="group"
            aria-label="照片取景，用方向键移动"
            onKeyDown={(e) => {
              const step = { ArrowLeft: [0.05, 0], ArrowRight: [-0.05, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] }[e.key];
              if (!step) return;
              e.preventDefault();
              const within = (value: number) => Math.max(0, Math.min(1, value));
              edit({ photo: { x: within(photo.x + step[0]), y: within(photo.y + step[1]) } });
            }}
          >
            在卡片上拖动取景。照片会随链接上传，持有链接的人和管理员可以看到。
          </small>
          <Button variant="ghost" aria-label="更换照片" title="更换照片" icon={<Icon name="refresh" />} loading={loading} onClick={pick} />
          <Button
            variant="ghost"
            aria-label="移除照片"
            title="移除照片"
            icon={<Icon name="delete" />}
            disabled={loading}
            onClick={() => {
              setError('');
              removePhoto();
            }}
          />
        </div>
      ) : (
        <Button block icon={<Icon name="picture" />} loading={loading} onClick={pick}>
          添加照片
        </Button>
      )}
      <input
        hidden
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        aria-label="选择卡片照片"
        onChange={(e) => {
          void load(e.currentTarget.files?.[0]);
          e.currentTarget.value = '';
        }}
      />
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** 首屏只展示文字和常用入口，照片取景与完整素材库共用同一个草稿。 */
export function CardFields({ draft, open, show }: { draft: Draft; open: (page: 'design' | 'details') => void; show: (phase?: Phase) => void }) {
  const { enabled, setEnabled, card, edit } = draft;
  return (
    <div className={styles.words}>
      <div className={styles.quick}>
        <Switch
          aria-label="礼品卡"
          checked={enabled}
          onChange={(on) => {
            setEnabled(on);
            show(on ? 'card' : undefined);
          }}
        />
        {enabled ? (
          <>
            <Button variant="ghost" data-ui-surface="" aria-label="卡片样式" onClick={() => open('design')}>
              <Icon name="gift" tone="primary" />
              {suiteName(card.look)}
              <Icon name="right" size="sm" />
            </Button>
            <Button variant="ghost" data-ui-surface="" onClick={() => open('details')}>
              <Icon name="picture" />
              照片与日期
            </Button>
          </>
        ) : (
          <span>不附卡片，直接看烟花</span>
        )}
      </div>
      {enabled && (
        <>
          <div className={styles.pair}>
            <TextField name="to" card={card} edit={edit} />
            <TextField name="from" card={card} edit={edit} />
          </div>
          <TextField name="title" card={card} edit={edit} />
          <TextField name="body" card={card} edit={edit} />
        </>
      )}
    </div>
  );
}

export default function CardEditor({ draft, words, show, done }: { draft: Draft; words: boolean; show: (phase: Phase) => void; done: () => void }) {
  const { card, enabled, choose, undo, edit } = draft;
  const { look } = card;
  const [tab, setTab] = useState(words ? 'words' : 'suites');
  const [mood, setMood] = useState('');
  const [part, setPart] = useState<keyof Look>('gift');
  const [locks, setLocks] = useState<ReadonlySet<keyof Look>>(new Set());
  const [pool, setPool] = useState<keyof typeof pools>('fresh');
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const host = scroller.current;
    if (!host) return;
    const observer = new ResizeObserver(() => host.style.setProperty('--grid', host.clientWidth + 'px'));
    observer.observe(host);
    return () => observer.disconnect();
  }, [enabled]);
  useLayoutEffect(() => {
    scroller.current?.scrollTo(0, 0);
  }, [tab, part, mood]);
  useEffect(() => {
    // 键盘弹出后可视区变矮，把正在填写的一项移回可见范围。
    const view = window.visualViewport;
    const follow = () => {
      const field = document.activeElement;
      if (field?.matches('input, textarea') && root.current?.contains(field)) field.scrollIntoView({ block: 'center' });
    };
    view?.addEventListener('resize', follow);
    return () => view?.removeEventListener('resize', follow);
  }, []);

  const finish = (
    <Button variant="primary" data-pill="" size="lg" onClick={done}>
      完成
    </Button>
  );
  if (!enabled) return <div className={styles.bar}>{finish}</div>;
  const { name, options } = catalog[part];
  const locked = locks.has(part);
  // 换卡面上的部件时停在读卡阶段，换礼物和布景则回到礼物。
  const face = (part: keyof Look) => {
    if (onFace.includes(part)) show('card');
    else if (part === 'gift' || part === 'set') show('sealed');
  };
  const pick = (key: string) => {
    choose({ ...look, [part]: key });
    face(part);
  };
  return (
    <div ref={root} className={styles.panel}>
      <Tabs
        data-mode="dark"
        size="lg"
        block
        aria-label="卡片设置"
        items={tabs}
        activeKey={tab}
        onChange={(key) => {
          setTab(key);
          if (key === 'words') show('card');
          if (key === 'suites') show('sealed');
          if (key === 'parts') face(part);
        }}
      />
      {tab === 'suites' && <Chips label="风格" options={[['', '全部'], ...Object.entries(moods)]} value={mood} pick={setMood} />}
      {tab === 'parts' && (
        <Chips
          label="部件"
          options={partKeys.map((key) => [key, catalog[key].name])}
          value={part}
          pick={(key) => {
            setPart(key as keyof Look);
            face(key as keyof Look);
          }}
        />
      )}
      <div ref={scroller} className={styles.scroller} data-tab={tab}>
        {tab === 'suites' && (
          <div className={'gift-scene ' + styles.suites} role="group" aria-label="成套方案">
            {Object.entries(suites)
              .filter(([, suite]) => !mood || suite[0] === mood)
              .map(([key, [, name, about]]) => {
                const next = suiteLook(key);
                return (
                  <Tile
                    key={key}
                    name={name}
                    on={sameLook(look, next)}
                    pick={() => {
                      choose(next, about);
                      show('sealed');
                    }}
                  >
                    <SuiteThumb name={key} />
                  </Tile>
                );
              })}
          </div>
        )}
        {tab === 'parts' && (
          <>
            <div className={styles.line}>
              <Button
                variant="ghost"
                icon={<Icon name="lock" />}
                aria-pressed={locked}
                aria-label={'锁定' + name}
                onClick={() => {
                  const next = new Set(locks);
                  if (!next.delete(part)) next.add(part);
                  setLocks(next);
                }}
              >
                {locked ? '已锁定' : '锁定'}
              </Button>
              <span className={styles.range}>
                随机范围
                <Select aria-label="随机范围" value={pool} options={poolOptions} onChange={(value) => setPool(value as keyof typeof pools)} />
              </span>
            </div>
            {illustrated.includes(part) || part === 'palette' ? (
              <div
                key={part}
                className={'gift-scene ' + (part === 'palette' ? styles.swatches : styles.parts)}
                role="group"
                aria-label={name}
                style={lookColors(look) as CSSProperties}
              >
                {Object.entries(options).map(([key, option]) => (
                  <Tile key={key} name={option.name} on={look[part] === key} pick={() => pick(key)}>
                    {part === 'palette' ? (
                      <Swatch name={key as Look['palette']} />
                    ) : (
                      <Thumb part={part} name={key} look={look} date={card.date} calendar={card.calendar} />
                    )}
                  </Tile>
                ))}
              </div>
            ) : (
              <div className={styles.options} role="group" aria-label={name}>
                {Object.entries(options).map(([key, option]) => (
                  <Button key={key} aria-pressed={look[part] === key} onClick={() => pick(key)}>
                    {option.name}
                  </Button>
                ))}
              </div>
            )}
          </>
        )}
        {tab === 'words' && (
          <div className={styles.words}>
            <PhotoField draft={draft} show={show} />
            <Chips
              label="场合"
              options={Object.entries(occasions).map(([key, { name }]) => [key, name])}
              value={draft.occasion}
              pick={(key) => draft.setOccasion(key as Occasion)}
            />
            <div className={styles.pair}>
              <TextField name="to" card={card} edit={edit} />
              <TextField name="from" card={card} edit={edit} />
            </div>
            <TextField name="title" card={card} edit={edit} />
            <TextField name="body" card={card} edit={edit} />
            <div className={styles.pair}>
              <DayField label="日期" value={card.date} change={(date) => edit({ date })} />
              <label className={styles.field}>
                <span>时间</span>
                <Input type="time" aria-label="时间" value={card.time ?? ''} onChange={(e) => edit({ time: e.target.value })} />
              </label>
            </div>
            <div className={styles.field}>
              <span>日期写法</span>
              <Select
                aria-label="日期写法"
                value={card.dateStyle}
                options={dateOptions}
                onChange={(value) => edit({ dateStyle: value as Card['dateStyle'] })}
              />
            </div>
            {look.gift === 'calendar' && (
              <DayField label="日历撕开后的日期" value={card.calendar || card.date} change={(calendar) => edit({ calendar })} />
            )}
          </div>
        )}
      </div>
      <div className={styles.bar}>
        <Button size="lg" aria-label="上一套" title="上一套" icon={<Icon name="undo" />} disabled={!undo} onClick={undo} />
        <Button size="lg" data-pill="" icon={<Icon name="refresh" />} onClick={() => choose(shuffle(look, locks, pool))}>
          随机搭配
        </Button>
        {finish}
      </div>
    </div>
  );
}

// 成套缩略图与当前草稿无关，各自固定，输入文字或换部件时不会重画。
const SuiteThumb = memo(function SuiteThumb({ name }: { name: string }) {
  const { date } = wording(suites[name][2]);
  return <Thumb part="suite" name={name} look={suiteLook(name)} date={date} />;
});

function Swatch({ name }: { name: Look['palette'] }) {
  const [, , bg2, , accent, foil, paper] = palettes[name];
  return (
    <i
      className={styles.swatch}
      style={{ background: `linear-gradient(90deg, ${bg2} 0 46%, ${accent} 46% 70%, ${foil} 70% 82%, ${paper} 82%)` }}
    />
  );
}
