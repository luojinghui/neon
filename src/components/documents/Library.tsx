'use client';

import { useEffect, useRef, useState } from 'react';
import { UploadOutlined } from '@ant-design/icons';
import { Button } from '@/components/ui/button';
import { Dropdown } from '@/components/ui/dropdown';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Icon } from '@/components/ui/icon';
import { message } from '@/components/ui/message';
import { NOTE_LIMIT_MESSAGE } from '@/lib/uploadLimits';
import { DocumentViewer } from './index';
import { accept, format, library, type Note } from './client';
import { Share } from './Share';
import './documents.css';

function time(value: number) {
  const date = new Date(value);
  return date.toDateString() === new Date().toDateString()
    ? '今天 ' + date.toTimeString().slice(0, 5)
    : date.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric', year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined });
}
function size(bytes: number) {
  if (bytes < 1024) return bytes + ' B';
  return bytes < 1048576 ? Math.ceil(bytes / 1024) + ' KB' : (bytes / 1048576).toFixed(1) + ' MB';
}
function FileIcon({ kind }: { kind: string }) {
  const symbols: Record<string, string> = {
    html: 'M11 20l-5 5 5 5M23 20l5 5-5 5M19 17l-4 15',
    json: 'M13 17q-4 0-4 4t-3 4q3 0 3 4t4 4M21 17q4 0 4 4t3 4q-3 0-3 4t-4 4',
    md: 'M8 31V18l6 8 6-8v13M26 20v10m-3-4 3 4 3-4',
    txt: 'M9 17h16M9 23h16M9 29h10'
  };
  return (
    <svg className={'note-file note-' + kind} viewBox="0 0 34 40" fill="currentColor" aria-hidden>
      <path opacity=".12" d="M1 5Q1 0 6 0H22L33 11V35Q33 40 28 40H6Q1 40 1 35Z" />
      <path opacity=".4" d="M22 0V7Q22 11 26 11H33Z" />
      <path fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d={symbols[kind]} />
    </svg>
  );
}

export default function Library() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [ascending, setAscending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState<{ file: File; reason: string }[]>([]);
  const [active, setActive] = useState<{ id: string; action: 'read' | 'share' | 'remove' | 'rename' }>();
  const [name, setName] = useState('');
  const [drag, setDrag] = useState(false);
  const [searching, setSearching] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const current = notes.find((n) => n.id === active?.id);
  const close = () => setActive(undefined);
  useEffect(() => {
    let alive = true;
    library
      .list()
      .then((list) => {
        if (alive) setNotes(list);
      })
      .catch(() => {
        if (alive) setFailed(true);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [attempt]);
  function update(item: Note) {
    setNotes((previous) => [item, ...previous.filter((entry) => entry.id !== item.id)]);
  }
  async function upload(files: File[]) {
    if (!files.length) return;
    if (loading || uploading) {
      message.warning(loading ? '请等文档列表加载完成后再拖入' : '正在上传，请完成后再拖入');
      return;
    }
    setUploading(true);
    setQuery('');
    setAscending(false);
    const failures: { file: File; reason: string }[] = [];
    for (const file of files) {
      try {
        if (!format(file.name)) throw new Error('仅支持 HTML、Markdown、JSON、TXT');
        update(await library.create(file));
      } catch (e) {
        failures.push({ file, reason: e instanceof Error ? e.message : '上传失败' });
      }
    }
    setErrors((previous) => [...previous.filter((entry) => !files.includes(entry.file)), ...failures]);
    setUploading(false);
  }
  const shown = notes.filter((n) => n.name.toLowerCase().includes(query.toLowerCase())).sort((a, b) => (ascending ? a.modified - b.modified : b.modified - a.modified));
  const extension = current?.name.slice(current.name.lastIndexOf('.')) || '';
  return (
    <section
      className="notes"
      data-over={drag}
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(!loading && !uploading);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrag(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        void upload(Array.from(e.dataTransfer.files));
      }}
    >
      <div className="note-tools" data-search={searching}>
        <h2 className="text-title font-semibold">
          我的文档 <span className="ml-1 text-body text-foreground-muted font-regular">{notes.length}</span>
        </h2>
        <div className="ml-auto flex min-w-0 items-center gap-2">
          {!searching && <Button className="sm:hidden" variant="ghost" iconOnly icon={<Icon name="search" />} aria-label="查找" onClick={() => setSearching(true)} />}
          <div className={searching ? 'min-w-0' : 'hidden sm:block sm:w-48'}>
            <Input
              key={String(searching)}
              autoFocus={searching}
              value={query}
              allowClear
              prefix={<Icon name="search" />}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="搜索文档"
              placeholder="搜索文档"
              onBlur={() => {
                if (!query) setSearching(false);
              }}
            />
          </div>
          <Button variant="primary" icon={<UploadOutlined />} disabled={loading} loading={uploading} onClick={() => picker.current?.click()}>
            上传
          </Button>
          <input
            ref={picker}
            type="file"
            multiple
            hidden
            accept={accept}
            onChange={(e) => {
              void upload(Array.from(e.target.files || []));
              e.target.value = '';
            }}
          />
        </div>
      </div>
      {errors.map(({ file, reason }, i) => (
        <div key={i} className="flex items-center gap-2 text-caption text-danger" role="alert">
          <span className="min-w-0 truncate">
            {file.name} · {reason}
          </span>
          <Button variant="ghost" size="sm" onClick={() => void upload([file])}>
            重试
          </Button>
        </div>
      ))}
      {loading ? (
        <div role="status" className="p-8 text-center">
          <Icon name="loading" />
        </div>
      ) : failed ? (
        <Button
          onClick={() => {
            setFailed(false);
            setLoading(true);
            setAttempt((a) => a + 1);
          }}
        >
          重新加载
        </Button>
      ) : !shown.length ? (
        <div className="p-8 text-center text-foreground-muted">
          {query ? (
            '未找到文档'
          ) : (
            <>
              <Icon name="file-text" size={32} />
              <p className="my-2">还没有文档</p>
              <span className="text-caption">HTML · Markdown · JSON · TXT · {NOTE_LIMIT_MESSAGE}</span>
            </>
          )}
        </div>
      ) : (
        <>
          <div className="note-row note-head">
            <span>文档名称</span>
            <span>分享</span>
            <span>大小</span>
            <Button variant="ghost" size="sm" onClick={() => setAscending((a) => !a)}>
              最近修改 {ascending ? '↑' : '↓'}
            </Button>
          </div>
          {shown.map((item) => {
            const show = (action: NonNullable<typeof active>['action']) => setActive({ action, id: item.id });
            const dot = item.name.lastIndexOf('.');
            return (
              <div className="note-row" key={item.id}>
                <Button
                  variant="ghost"
                  align="start"
                  className="min-w-0"
                  icon={<FileIcon kind={format(item.name)} />}
                  title={item.name}
                  aria-label={item.name}
                  onClick={() => show('read')}
                >
                  <span className="block min-w-0 truncate text-left">
                    {item.name.slice(0, dot)}
                    <span className="text-foreground-muted">{item.name.slice(dot)}</span>
                    <span className="block truncate text-caption text-foreground-muted sm:hidden">
                      {time(item.modified)}　·　{size(item.size)}
                    </span>
                  </span>
                </Button>
                <Button variant="ghost" align="start" size="sm" aria-label={'分享 ' + item.name} onClick={() => show('share')}>
                  <span className={'flex items-center gap-1 text-caption ' + (item.token ? 'text-success' : 'text-foreground-muted')}>
                    <Icon name={item.token ? 'link' : 'lock'} />
                    <span className="hidden sm:inline">{item.token ? '已分享' : '仅自己'}</span>
                  </span>
                </Button>
                <span className="hidden sm:block">{size(item.size)}</span>
                <span className="hidden sm:block">{time(item.modified)}</span>
                <Dropdown
                  aria-label="文档选项"
                  items={[
                    {
                      key: 'rename',
                      label: '重命名',
                      icon: <Icon name="edit" />,
                      onClick: () => {
                        setName(item.name.slice(0, dot));
                        show('rename');
                      }
                    },
                    { key: 'share', label: '分享', icon: <Icon name="link" />, onClick: () => show('share') },
                    {
                      key: 'download',
                      label: '下载',
                      icon: <Icon name="download" />,
                      onClick: () => void library.download(item).catch(() => message.error('下载失败'))
                    },
                    { key: 'delete', label: '删除', danger: true, icon: <Icon name="trash" />, onClick: () => show('remove') }
                  ]}
                >
                  <Button variant="ghost" iconOnly aria-label={'更多 ' + item.name} icon={<Icon name="ellipsis" size="lg" />} />
                </Dropdown>
              </div>
            );
          })}
        </>
      )}
      {current && active?.action === 'read' && <DocumentViewer source={{ noteId: current.id, onUpdate: update }} onClose={close} />}
      {current && active?.action === 'share' && <Share note={current} onUpdate={update} onClose={close} />}
      {current && active?.action === 'rename' && (
        <Modal
          open
          centered
          title="重命名"
          onCancel={close}
          okButtonProps={{ disabled: !name.trim() }}
          onOk={async () => {
            update(await library.update(current.id, { name: name.trim() + extension }));
            close();
          }}
        >
          <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} aria-label="文档名称" suffix={extension} />
        </Modal>
      )}
      {current && active?.action === 'remove' && (
        <Modal
          open
          centered
          title="删除文档？"
          okText="删除"
          okButtonProps={{ danger: true }}
          onCancel={close}
          onOk={async () => {
            await library.remove(current.id);
            try {
              sessionStorage.removeItem('neon:note-draft:' + current.id);
            } catch {}
            setNotes((prev) => prev.filter((n) => n.id !== current.id));
            close();
          }}
        >
          <p className="break-all">
            {current.name}
            {current.token ? ' · 链接将同时失效' : ''}
          </p>
        </Modal>
      )}
    </section>
  );
}
