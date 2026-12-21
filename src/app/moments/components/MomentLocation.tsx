'use client';

import { useEffect, useRef, useState } from 'react';
import { AimOutlined, EnvironmentOutlined, SearchOutlined } from '@ant-design/icons';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Popover } from '@/components/ui/popover';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { nearestCity, coordinates } from '../locations';
import type { MomentLocation } from '../types';

type Suggestion = { label: string; detail: string };
type Feature = { properties: Record<string, string>; geometry?: { coordinates: number[] } };
type Point = { latitude: number; longitude: number };
async function lookup(input: Point | string, signal: AbortSignal) {
  const reverse = typeof input !== 'string';
  const url = new URL(reverse ? 'https://photon.komoot.io/reverse' : 'https://photon.komoot.io/api/');
  url.searchParams.set('limit', '10');
  if (reverse) {
    url.searchParams.set('lat', input.latitude.toFixed(4));
    url.searchParams.set('lon', input.longitude.toFixed(4));
    url.searchParams.set('radius', '2');
  } else url.searchParams.set('q', input);
  const response = await fetch(url, { signal, referrerPolicy: 'no-referrer', credentials: 'omit' });
  if (!response.ok) throw new Error();
  const { features } = (await response.json()) as { features: Feature[] };
  const names = new Map<string, string>();
  for (const { properties: p, geometry } of features) {
    const city = p.city || p.county || p.state;
    const place = p.name || p.street || p.district;
    if (city && !names.has(city)) names.set(city, '仅显示城市或地区');
    if (!place || place === city) continue;
    const label = [city, place].filter(Boolean).join(' · ');
    const details = [p.state, p.district, p.street].filter((v) => v && v !== city && v !== place);
    if (reverse && geometry) {
      const [lon, lat] = geometry.coordinates;
      const meters = Math.round(
        Math.hypot(input.latitude - lat, (input.longitude - lon) * Math.cos((lat * Math.PI) / 180)) * 111195
      );
      if (Number.isFinite(meters)) details.push(`约 ${meters} 米`);
    }
    if (label.length <= 100 && !names.has(label)) names.set(label, details.join(' · '));
  }
  return Array.from(names, ([label, detail]) => ({ label, detail }));
}

export function LocationPicker({ onPick, onClose }: { onPick: (place: MomentLocation | null) => void; onClose: () => void }) {
  const [text, setText] = useState('');
  const [items, setItems] = useState<Suggestion[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const query = text.trim();
  const valid = !!query && !coordinates.test(query) && !/^[\d.\s+，,-]+$/.test(query);
  async function find(nearby: boolean) {
    controller.current?.abort();
    const task = (controller.current = new AbortController());
    setItems([]);
    setBusy(true);
    setMessage(nearby ? '正在定位…' : '正在搜索…');
    if (nearby) setText('');
    let fallback = '';
    try {
      const input = nearby
        ? await new Promise<Point>((resolve, reject) => {
            navigator.geolocation.getCurrentPosition((p) => resolve(p.coords), reject, {
              enableHighAccuracy: true,
              timeout: 10000,
              maximumAge: 30000
            });
          })
        : query;
      if (task.signal.aborted) return;
      if (typeof input !== 'string') fallback = nearestCity(input.latitude, input.longitude);
      const timer = window.setTimeout(() => task.abort(), 8000);
      let results;
      try {
        results = await lookup(input, task.signal);
      } finally {
        window.clearTimeout(timer);
      }
      if (task !== controller.current) return;
      if (!results.length && fallback) results.push({ label: fallback, detail: '附近城市 · 请核对' });
      setItems(results);
      setMessage(results.length ? '' : '没有匹配的地点，可直接输入地名');
    } catch {
      if (task === controller.current) {
        if (fallback) setItems([{ label: fallback, detail: '附近城市 · 请核对' }]);
        setMessage('无法获取详细地点，请重试或手动输入地名');
      }
    } finally {
      if (task === controller.current) setBusy(false);
    }
  }
  return (
    <Modal
      open
      width={480}
      footer={null}
      onCancel={onClose}
      rootClassName="moment-sheet"
      aria-label="所在位置"
      title={
        <span className="flex items-center">
          所在位置
          <Popover
            trigger="click"
            fitViewport
            boundaryPadding={12}
            width={248}
            content="搜索词或附近定位会发送给 Photon。发布只保存地名。地图数据 © OpenStreetMap 贡献者。"
          >
            <Button variant="ghost" size="sm" icon={<Icon name="info-circle" size="sm" />} aria-label="位置隐私与数据来源" />
          </Popover>
        </span>
      }
    >
      <div className="flex gap-2">
        <Input
          aria-label="位置名称"
          placeholder="输入城市、地点或街道"
          maxLength={100}
          value={text}
          onChange={(e) => {
            controller.current?.abort();
            controller.current = null;
            setBusy(false);
            setText(e.target.value);
            setItems([]);
            setMessage('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && valid && !e.nativeEvent.isComposing) void find(false);
          }}
        />
        <Button icon={<SearchOutlined />} aria-label="搜索地点" disabled={!valid || busy} onClick={() => void find(false)} />
      </div>
      <div className="mt-2 flex justify-between">
        <Button variant="ghost" onClick={() => onPick(null)}>
          不显示位置
        </Button>
        <Button variant="ghost" icon={<AimOutlined />} disabled={busy} onClick={() => void find(true)}>
          附近地点
        </Button>
      </div>
      {valid && (
        <Button block onClick={() => onPick({ label: query })}>
          <span className="truncate">使用「{query}」</span>
        </Button>
      )}
      {message && (
        <p className="my-2 text-caption text-foreground-secondary" role="status">
          {message}
        </p>
      )}
      {items.map((item) => (
        <Button
          block
          variant="ghost"
          align="start"
          icon={<EnvironmentOutlined />}
          key={item.label}
          onClick={() => onPick({ label: item.label })}
        >
          <span className="min-w-0 text-left">
            {item.label}
            <span className="block text-caption text-foreground-secondary">{item.detail}</span>
          </span>
        </Button>
      ))}
    </Modal>
  );
}
