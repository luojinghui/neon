'use client';

import { useState } from 'react';
import { ImagePreview } from '@/components/image-viewer/ImagePreview';
import { Button, buttonClassName } from '@/components/ui/button';
import { Tag } from '@/components/ui/display';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { message } from '@/components/ui/message';
import { Modal } from '@/components/ui/modal';
import { Popconfirm } from '@/components/ui/popconfirm';
import { Table, type TableColumnsType } from '@/components/ui/table';
import { Tabs } from '@/components/ui/tabs';
import { Tooltip } from '@/components/ui/tooltip';
import { copyShareCode } from '@/app/cloud/clipboard';
import { GAMES_CATALOG, getGameMeta } from '@/app/games/catalog';
import { baseNames, describe } from '@/app/games/fireworks/backdrop/choice';
import { suiteName } from '@/app/games/fireworks/card/model';
import { endings, presets } from '@/app/games/fireworks/show';
import { ContactAvatar } from '@/app/social/ContactAvatar';
import { formatTime } from '@/app/soul/games/shared';
import { adminRequest } from './client';
import { LoadError, useAdminData } from './ContentTables';
import type { AdminFireworksItem, AdminGame, AdminGamePlayer } from './types';

type Props = { refreshToken: number; onUnauthorized: () => void };
const date = (value?: number | null) => (value ? new Date(value).toLocaleString('zh-CN', { hour12: false }) : '—');
const matches = (query: string, values: Array<string | undefined>) => values.join(' ').toLowerCase().includes(query.trim().toLowerCase());

function result(item?: AdminGamePlayer) {
  if (item?.level !== undefined) return `第 ${item.level} 关 · ${formatTime(item.seconds ?? 0)}`;
  return item?.score?.toLocaleString('zh-CN') ?? '—';
}

/** What the player's save says beyond the ranked result. */
function saveDetails(id: AdminGame['id'], save: AdminGamePlayer['progress']) {
  if (!save) return '—';
  const facts = {
    meow: [`解锁到第 ${save.unlocked} 关`, `通关 ${save.cleared} 关`],
    blocks: [`${save.games} 局`],
    stick: [`金币 ${save.coins}`],
    orbit: [`等级 ${save.tier}`, `${save.games} 局`, `最多撞碎 ${save.bestShatters}`],
    arena: [`到达第 ${save.bestWave} 关`, `${save.stars} 颗星`, `${save.games} 局`],
    pool: [`人机 ${save.aiWins} 胜 ${save.aiLosses} 负`, `双人 ${save.pvpGames} 局`, `最长连杆 ${save.bestRun}`, `总进球 ${save.totalPots}`]
  };
  return facts[id].join(' · ');
}

function GameOverview({ games, onSelect }: { games: AdminGame[]; onSelect: (id: string) => void }) {
  const columns: TableColumnsType<AdminGame> = [
    { title: '游戏', width: 150, render: (_, game) => <span className="font-medium">{getGameMeta(game.id).title}</span> },
    { title: '玩家', width: 80, render: (_, game) => game.items.length },
    { title: '最高纪录', width: 170, render: (_, game) => (getGameMeta(game.id).ranked ? result(game.items.find((item) => item.rank === 1)) : <span className="text-foreground-muted">无排行榜</span>) },
    { title: '纪录保持者', render: (_, game) => game.items.find((item) => item.rank === 1)?.name ?? '—' },
    { title: '最近刷新纪录', width: 190, render: (_, game) => date(Math.max(0, ...game.items.map((item) => item.updatedAt ?? 0))) },
    {
      title: '操作',
      fixed: 'right',
      width: 110,
      render: (_, game) => <Button variant="ghost" size="sm" onClick={() => onSelect(game.id)}>查看玩家</Button>
    }
  ];
  return <Table rowKey="id" columns={columns} dataSource={games} scroll={{ x: 860 }} />;
}

export function GameDataTable(props: Props) {
  const { data, error, loading, load, report } = useAdminData<{ games: AdminGame[]; totalPlayers: number }>('/games', props.refreshToken, props.onUnauthorized);
  const [selected, setSelected] = useState('overview');
  const [search, setSearch] = useState('');
  const [removing, setRemoving] = useState('');
  const game = data?.games.find((item) => item.id === selected);
  const meta = GAMES_CATALOG.find((item) => item.id === selected);

  const remove = async (item: AdminGamePlayer) => {
    setRemoving(item.key);
    try {
      await adminRequest(`/games/${selected}/scores/${encodeURIComponent(item.key)}`, { method: 'DELETE' });
      message.success(`已将「${item.name}」移出排行榜`);
      await load();
    } catch (error) {
      report(error);
    } finally {
      setRemoving('');
    }
  };

  const columns: TableColumnsType<AdminGamePlayer> = [
    {
      title: '玩家',
      width: 240,
      render: (_, item) => (
        <div className="flex items-center gap-2">
          <ContactAvatar name={item.name} src={item.avatarUrl} size={32} />
          <div className="min-w-0">
            <div className="break-words">{item.name}</div>
            {item.userId && <div className="text-caption text-foreground-muted">@{item.userId}</div>}
          </div>
        </div>
      )
    },
    { title: '游戏存档', render: (_, item) => <span className="text-foreground-secondary">{meta && saveDetails(meta.id, item.progress)}</span> }
  ];
  if (meta?.ranked) {
    columns.unshift({ title: '名次', width: 90, render: (_, item) => item.rank ?? (item.removed ? <Tag color="warning">已移出</Tag> : '—') });
    columns.splice(2, 0, { title: '最好成绩', width: 160, render: (_, item) => <span className="font-medium tabular-nums">{result(item)}</span> });
    columns.push(
      { title: '刷新时间', width: 190, render: (_, item) => date(item.updatedAt) },
      {
        title: '操作',
        fixed: 'right',
        width: 80,
        render: (_, item) =>
          item.rank !== null && (
            <Popconfirm
              title={`将「${item.name}」移出排行榜？`}
              description="这条成绩不会再上榜，玩家的游戏存档不受影响。之后打出其他成绩仍可上榜。"
              okText="移出"
              cancelText="取消"
              okButtonProps={{ danger: true }}
              onConfirm={() => remove(item)}
            >
              <Tooltip title="移出排行榜">
                <Button variant="ghost" size="sm" iconOnly aria-label={`将 ${item.name} 移出排行榜`} loading={removing === item.key} icon={<Icon name="trash" size="sm" />} />
              </Tooltip>
            </Popconfirm>
          )
      }
    );
  }

  return (
    <section>
      <h2 className="mb-2 text-lg font-semibold">游戏数据</h2>
      <p className="mb-4 text-xs text-foreground-muted">共 {data?.totalPlayers ?? 0} 位玩家有成绩或存档。</p>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs
          id="admin-games"
          panelId="admin-games-panel"
          size="sm"
          aria-label="选择游戏"
          className="max-w-full"
          activeKey={selected}
          onChange={setSelected}
          items={[{ key: 'overview', label: '总览' }, ...GAMES_CATALOG.map(({ id, title }) => ({ key: id, label: title }))]}
        />
        {meta && (
          <div className="w-full sm:w-64">
            <Input.Search placeholder="搜索昵称或 ID" aria-label="搜索玩家" value={search} onChange={(event) => setSearch(event.target.value)} />
          </div>
        )}
      </div>
      <LoadError error={error} retry={() => void load()} />
      <div id="admin-games-panel" role="tabpanel" aria-labelledby={`admin-games-tab-${selected}`}>
        {meta ? (
          <Table
            key={meta.id}
            rowKey="key"
            loading={loading}
            columns={columns}
            dataSource={(game?.items ?? []).filter((item) => matches(search, [item.name, item.userId]))}
            locale={{ emptyText: search.trim() ? '没有匹配的玩家' : '还没有人玩过' }}
            scroll={{ x: meta.ranked ? 980 : 720 }}
            pagination={{ pageSize: 20, showTotal: (count) => `共 ${count} 位` }}
          />
        ) : (
          data && <GameOverview games={data.games} onSelect={setSelected} />
        )}
      </div>
    </section>
  );
}

const linkOf = (id: string) => `/games/fireworks?invite=${id}`;
const kindNames = { show: '专属祝福', room: '双人同看' };
const themeName = (item: AdminFireworksItem) => presets.find((preset) => preset.theme === item.theme)?.name ?? '无';

function remaining(expires: number) {
  const hours = Math.max(0, (expires - Date.now()) / 3600000);
  return hours >= 24 ? `剩 ${Math.floor(hours / 24)} 天` : `剩 ${Math.max(1, Math.ceil(hours))} 小时`;
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-caption text-foreground-muted">{label}</dt>
      <dd className="mt-1 break-words text-body">{children}</dd>
    </div>
  );
}

function FireworksDetail({ item }: { item: AdminFireworksItem }) {
  const { card, backdrop } = item;
  const photos = [
    ...(backdrop?.scene === 'photo' ? [{ id: 'backdrop', url: `/api/fireworks/${item.id}/photo`, name: '背景照片' }] : []),
    ...(card?.photo ? [{ id: 'card', url: `/api/fireworks/${item.id}/card/photo`, name: '贺卡照片' }] : [])
  ];
  return (
    <div className="grid gap-5">
      <dl className="grid grid-cols-2 gap-4 rounded-lg bg-surface-inset p-4 sm:grid-cols-4">
        <Fact label="类型">{kindNames[item.kind]}</Fact>
        <Fact label="主题">{themeName(item)}</Fact>
        <Fact label="时长">{item.duration} 秒</Fact>
        <Fact label="结尾">{item.ending ? endings[item.ending] + (item.ending === 'emoji' ? ` ${item.emoji}` : '') : '—'}</Fact>
        <Fact label="背景">{describe(backdrop) + (backdrop?.scene === 'photo' ? ` · ${baseNames[backdrop.photo.base]}` : '')}</Fact>
        <Fact label="人像">{item.portraits} 张</Fact>
        <Fact label="语音祝福">{item.voice ? '有' : '无'}</Fact>
        <Fact label="落款">{item.sign || '—'}</Fact>
        <div className="col-span-2"><Fact label="生成时间">{date(item.created)}</Fact></div>
        <div className="col-span-2"><Fact label="到期时间">{date(item.expires)}</Fact></div>
      </dl>
      <div>
        <h3 className="mb-2 font-medium">烟花文字（{item.messages.length}）</h3>
        {item.messages.length ? (
          <ol className="list-inside list-decimal space-y-1 text-body">{item.messages.map((text, index) => <li key={index} className="break-words">{text}</li>)}</ol>
        ) : (
          <p className="text-foreground-muted">没有文字</p>
        )}
      </div>
      {card && (
        <div>
          <h3 className="mb-2 font-medium">贺卡 · {suiteName(card.look)}</h3>
          <div className="space-y-2 rounded-lg border border-border p-4 text-body">
            {card.to && <p>致 {card.to}</p>}
            {card.title && <p className="font-medium">{card.title}</p>}
            {card.body && <p className="whitespace-pre-wrap break-words">{card.body}</p>}
            <p className="text-foreground-muted">{[card.from, card.dateStyle !== 'none' && card.date, card.time].filter(Boolean).join(' · ')}</p>
          </div>
        </div>
      )}
      {photos.length > 0 && (
        <div>
          <h3 className="mb-2 font-medium">照片</h3>
          <div className="flex flex-wrap gap-3">
            {photos.map((photo) => (
              <ImagePreview key={photo.id} images={photos} imageId={photo.id} title="烟花照片">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo.url} alt={photo.name} className="h-32 max-w-full rounded-lg object-cover" />
              </ImagePreview>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function FireworksTable(props: Props) {
  const { data, error, loading, load, report } = useAdminData<{ items: AdminFireworksItem[] }>('/fireworks', props.refreshToken, props.onUnauthorized);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<AdminFireworksItem | null>(null);
  const [removing, setRemoving] = useState('');
  const all = data?.items ?? [];
  const items = all.filter((item) => matches(search, [item.id, ...item.messages, item.sign, item.card?.to, item.card?.from, item.card?.title, item.card?.body]));
  const rooms = all.filter((item) => item.kind === 'room').length;

  const copy = async (item: AdminFireworksItem) => {
    if (await copyShareCode(location.origin + linkOf(item.id))) message.success('链接已复制');
    else message.error('复制失败，请打开链接后手动复制');
  };
  const remove = async (item: AdminFireworksItem) => {
    setRemoving(item.id);
    try {
      await adminRequest(`/fireworks/${item.id}`, { method: 'DELETE' });
      message.success('链接已删除');
      await load();
    } catch (error) {
      report(error);
    } finally {
      setRemoving('');
    }
  };

  const columns: TableColumnsType<AdminFireworksItem> = [
    {
      title: '内容',
      render: (_, item) => (
        <div>
          <p className="line-clamp-2 break-words">{item.messages.join(' / ') || '没有文字'}</p>
          {item.sign && <p className="text-caption text-foreground-muted">落款：{item.sign}</p>}
        </div>
      )
    },
    {
      title: '类型',
      width: 120,
      render: (_, item) => (
        <div className="flex flex-col items-start gap-1">
          <Tag color={item.kind === 'room' ? 'accent' : 'processing'}>{kindNames[item.kind]}</Tag>
          {item.online > 0 && <Tag color="success">{item.online} 人在线</Tag>}
        </div>
      )
    },
    {
      title: '作品',
      width: 200,
      render: (_, item) => (
        <div>
          {describe(item.backdrop)} · {item.duration} 秒
          <p className="text-caption text-foreground-muted">主题 {themeName(item)} · 人像 {item.portraits} 张</p>
        </div>
      )
    },
    { title: '贺卡', width: 150, render: (_, item) => (item.card ? `${item.card.from || '未署名'} → ${item.card.to || '未填写'}` : '—') },
    { title: '生成时间', width: 180, render: (_, item) => date(item.created) },
    {
      title: '有效期至',
      width: 180,
      render: (_, item) => <div>{date(item.expires)}<p className="text-caption text-foreground-muted">{remaining(item.expires)}</p></div>
    },
    {
      title: '操作',
      fixed: 'right',
      width: 180,
      render: (_, item) => (
        <div className="flex items-center gap-1">
          <Tooltip title="查看详情"><Button variant="ghost" size="sm" iconOnly aria-label="查看详情" icon={<Icon name="eye" size="sm" />} onClick={() => setSelected(item)} /></Tooltip>
          <Tooltip title={item.kind === 'room' ? '打开链接。点「一起看」会占用受邀人的座位' : '打开链接'}>
            <a href={linkOf(item.id)} target="_blank" rel="noreferrer" aria-label="打开链接" className={buttonClassName({ variant: 'ghost', size: 'sm', iconOnly: true })}><Icon name="link" size="sm" /></a>
          </Tooltip>
          <Tooltip title="复制链接"><Button variant="ghost" size="sm" iconOnly aria-label="复制链接" icon={<Icon name="copy" size="sm" />} onClick={() => void copy(item)} /></Tooltip>
          <Popconfirm title="删除这个分享链接？" description="链接立即失效，照片一并删除，正在观看的双人场次会结束。无法恢复。" okText="删除" cancelText="取消" okButtonProps={{ danger: true }} onConfirm={() => remove(item)}>
            <Tooltip title="删除链接"><Button variant="ghost" size="sm" iconOnly aria-label="删除链接" loading={removing === item.id} icon={<Icon name="trash" size="sm" />} /></Tooltip>
          </Popconfirm>
        </div>
      )
    }
  ];

  return (
    <section>
      <h2 className="mb-2 text-lg font-semibold">烟花分享链接</h2>
      <p className="mb-4 text-xs text-foreground-muted">
        共 {all.length} 个有效链接 · 专属祝福 {all.length - rooms} · 双人同看 {rooms}。链接 30 天后自动清理，生成时不记录创建者。
      </p>
      <Input.Search className="mb-4 max-w-md" placeholder="搜索文字、落款、贺卡或链接 ID" aria-label="搜索烟花分享链接" value={search} onChange={(event) => setSearch(event.target.value)} />
      <LoadError error={error} retry={() => void load()} />
      <Table
        rowKey="id"
        loading={loading}
        columns={columns}
        dataSource={items}
        locale={{ emptyText: search.trim() ? '没有匹配的链接' : '暂无有效链接' }}
        scroll={{ x: 1240 }}
        pagination={{ pageSize: 20, showTotal: (count) => `共 ${count} 个` }}
      />
      <Modal title="烟花详情" open={Boolean(selected)} onCancel={() => setSelected(null)} footer={null} centered width={720} destroyOnHidden>
        {selected && <FireworksDetail item={selected} />}
      </Modal>
    </section>
  );
}
