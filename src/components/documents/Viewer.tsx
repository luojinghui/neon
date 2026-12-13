'use client';

import { useEffect, useRef, useState } from 'react';
import { ReadOutlined } from '@ant-design/icons';
import { Button } from '@/components/ui/button';
import { Dropdown, type DropdownItem } from '@/components/ui/dropdown';
import { Icon } from '@/components/ui/icon';
import { Modal } from '@/components/ui/modal';
import { message } from '@/components/ui/message';
import { library, format, readText, download, limit, type Note, type DocumentFile } from './client';
import { Share } from './Share';
import { MarkupView } from './MarkupView';
import { JsonView, PlainView } from './JsonView';
import './documents.css';

type Source = { noteId: string; onUpdate: (item: Note) => void } | { token: string } | { name: string; url: string } | { file: File; replace: (file: File) => void };
type Props = { source: Source; onClose: () => void };
type Content = DocumentFile & { note?: Note };

async function load(source: Source, signal: AbortSignal): Promise<Content> {
  if ('noteId' in source) {
    const { content, ...note } = await library.open(source.noteId);
    source.onUpdate(note);
    return { name: note.name, content, note };
  }
  if ('token' in source) return library.shared(source.token);
  if ('file' in source) return { name: source.file.name, content: await readText(source.file) };
  const response = await fetch(source.url, { signal, mode: 'same-origin' });
  if (!response.ok) throw new Error('文档读取失败');
  if (Number(response.headers.get('content-length')) > limit) throw new Error('单篇文档最多 5 MB');
  return { name: source.name, content: await readText(await response.blob()) };
}

export default function Viewer({ source, onClose }: Props) {
  const [initial] = useState(source);
  const [file, setFile] = useState<Content>();
  const [error, setError] = useState('');
  const [wide, setWide] = useState(false);
  const [retry, setRetry] = useState(0);
  const guest = 'token' in initial;
  useEffect(() => {
    const controller = new AbortController();
    load(initial, controller.signal)
      .then((item) => {
        if (!controller.signal.aborted) setFile(item);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message || '加载失败');
      });
    return () => controller.abort();
  }, [initial, retry]);
  const closeRef = useRef<() => void>(onClose);
  function back() {
    if (wide) setWide(false);
    else if (file) closeRef.current();
    else onClose();
  }
  return (
    <Modal
      open
      centered
      footer={null}
      closable={false}
      draggable={false}
      onCancel={back}
      rootClassName={'note-view' + (wide || guest ? ' note-wide' : '') + (wide ? ' note-focus' : '')}
      mobilePresentation="dialog"
      width={1060}
      aria-label={file?.name || '文档查看器'}
    >
      {file ? (
        <Reader file={file} source={initial} wide={wide} toggle={() => setWide(!wide)} onClose={onClose} back={back} closeRef={closeRef} />
      ) : (
        <div className="m-auto flex flex-col items-center gap-4 p-6" role="status">
          {error || <Icon name="loading" />}
          <div className="flex gap-2">
            {error && (
              <Button
                onClick={() => {
                  setError('');
                  setRetry((r) => r + 1);
                }}
              >
                重试
              </Button>
            )}
            <Button onClick={onClose}>返回</Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

type ReaderProps = Props & { file: Content; wide: boolean; toggle: () => void; back: () => void; closeRef: { current: () => void } };

function Reader({ source, file, onClose, back, wide, toggle, closeRef }: ReaderProps) {
  const guest = 'token' in source;
  const [note, setNote] = useState(file.note);
  const [sharing, setSharing] = useState(false);
  const [editing, setEditing] = useState(false);
  const [status, setStatus] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState(false);
  const name = note?.name || file.name;
  const kind = format(name);
  const bom = file.content.startsWith('\uFEFF') ? '\uFEFF' : '';
  const text = useRef(file.content);
  const saved = useRef(file.content);
  const revision = useRef(file.note?.revision);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const fade = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const writing = useRef<Promise<boolean> | null>(null);
  const valid = useRef(true);
  const composing = useRef(false);
  const key = note ? 'neon:note-draft:' + note.id : '';
  const [draft] = useState(() => {
    if (!key) return;
    try {
      const value = JSON.parse(sessionStorage.getItem(key) || 'null');
      if (value && typeof value.text === 'string' && value.text !== file.content) return value as { text: string; revision: number; valid: boolean };
    } catch {}
  });
  const [initial] = useState(() => draft?.text ?? file.content);
  function remember() {
    if (!key) return;
    try {
      if (saved.current === text.current) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, JSON.stringify({ text: text.current, revision: revision.current, valid: valid.current }));
    } catch {
      /* The live editor remains usable with storage disabled. */
    }
  }
  function update(item: Note) {
    setNote(item);
    if ('noteId' in source) source.onUpdate(item);
  }
  // Serialize writes. A change made while saving is committed against the returned revision.
  function flush(): Promise<boolean> {
    clearTimeout(timer.current);
    if (writing.current) return writing.current;
    if (!valid.current) {
      setProblem('请修正 JSON 格式');
      remember();
      return Promise.resolve(false);
    }
    if (text.current === saved.current) {
      setStatus('');
      setProblem('');
      remember();
      return Promise.resolve(true);
    }
    remember();
    async function send() {
      while (text.current !== saved.current && valid.current) {
        const content = text.current;
        if (note) {
          const item = await library.update(note.id, { content, revision: revision.current! });
          revision.current = item.revision;
          update(item);
        } else if ('file' in source) {
          source.replace(new File([content], name, { type: source.file.type }));
        }
        saved.current = content;
        remember();
      }
      if (!valid.current) {
        setProblem('请修正 JSON 格式');
        return false;
      }
      setProblem('');
      setStatus('已自动保存');
      clearTimeout(fade.current);
      fade.current = setTimeout(() => setStatus(''), 1800);
      return true;
    }
    writing.current = send()
      .catch((e) => {
        setConflict(e.status === 409);
        setProblem(e.message || '保存失败');
        return false;
      })
      .finally(() => {
        writing.current = null;
      });
    return writing.current;
  }
  const rememberNow = useRef(remember);
  rememberNow.current = remember;
  const latest = useRef(flush);
  latest.current = flush;
  useEffect(() => {
    if (draft) {
      revision.current = draft.revision;
      valid.current = draft.valid;
      text.current = draft.text;
      setEditing(true);
      void latest.current();
    }
    const commit = () => {
      if (!composing.current) {
        rememberNow.current();
        void latest.current();
      }
    };
    const hide = () => {
      if (document.hidden) commit();
    };
    window.addEventListener('pagehide', commit);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('pagehide', commit);
      document.removeEventListener('visibilitychange', hide);
      clearTimeout(fade.current);
      commit();
    };
  }, [draft]);
  function schedule() {
    clearTimeout(fade.current);
    clearTimeout(timer.current);
    setProblem('');
    setStatus(valid.current ? '保存中…' : '格式待修正');
    if (!composing.current) timer.current = setTimeout(() => void latest.current(), 700);
  }
  function change(value: string, ok = true) {
    text.current = bom + value;
    valid.current = ok;
    schedule();
  }
  function composition(active: boolean) {
    composing.current = active;
    if (active) clearTimeout(timer.current);
    else schedule();
  }
  async function leave(close: boolean) {
    if (busy) return;
    if (editing && !(await flush())) {
      if (close && key) {
        try {
          if (JSON.parse(sessionStorage.getItem(key) || 'null')?.text === text.current) {
            message.warning('草稿已留在本标签页');
            onClose();
          }
        } catch {}
      }
      return;
    }
    if (close) onClose();
    else setEditing(false);
  }
  closeRef.current = () => void leave(true);
  async function copy() {
    setBusy(true);
    try {
      const item = await library.create({ name, content: text.current });
      if (conflict) {
        if (key) sessionStorage.removeItem(key);
        saved.current = text.current;
        onClose();
      }
      update(item);
      revision.current = item.revision;
      message.success('已存入云记');
    } catch (e) {
      message.error(e instanceof Error ? e.message : '未能存入云记');
    } finally {
      setBusy(false);
    }
  }
  const editable = !!note || 'file' in source;
  const menu: DropdownItem[] = [
    { key: 'full', label: wide ? '退出全屏' : '全屏', icon: <Icon name={wide ? 'fullscreen-exit' : 'fullscreen'} />, onClick: toggle },
    ...(note
      ? [
          {
            key: 'link',
            label: '分享链接',
            icon: <Icon name="link" />,
            onClick: async () => {
              if (await flush()) setSharing(true);
            }
          }
        ]
      : []),
    { key: 'download', label: '下载', icon: <Icon name="download" />, onClick: () => download({ name, content: text.current }) }
  ];
  const editor = { source: initial.slice(bom.length), editing, onText: change, onComposition: composition };
  return (
    <>
      <div className="note-bar">
        <div>
          <Button iconOnly variant="ghost" size="lg" aria-label={wide ? '退出全屏' : '返回'} icon={<Icon name={wide ? 'fullscreen-exit' : 'left'} size="lg" />} onClick={back} />
        </div>
        <div className="min-w-0 text-center">
          <div className="truncate font-medium" title={name}>
            {name}
          </div>
          <div className="text-caption text-foreground-muted" role="status">
            {editing ? (problem ? '' : status || '编辑中') : guest ? '仅查看' : ''}
          </div>
        </div>
        <div className="flex justify-end">
          {guest ? (
            !wide && <Button variant="ghost" size="lg" iconOnly aria-label="全屏" icon={<Icon name="fullscreen" />} onClick={toggle} />
          ) : (
            <>
              {editable ? (
                <Button
                  variant="ghost"
                  size="lg"
                  iconOnly
                  aria-label={editing ? '返回阅读' : '编辑'}
                  title={editing ? '返回阅读' : '编辑'}
                  icon={editing ? <ReadOutlined className="text-primary text-heading" /> : <Icon name="edit" size="lg" />}
                  onClick={() => (editing ? void leave(false) : setEditing(true))}
                />
              ) : (
                <Button variant="ghost" size="lg" iconOnly aria-label="存入云记" title="存入云记" loading={busy} onClick={copy} icon={<Icon name="cloud" size="lg" />} />
              )}
              <Dropdown items={menu} aria-label="文档操作">
                <Button variant="ghost" size="lg" iconOnly aria-label="更多" title="更多" icon={<Icon name="ellipsis" size="lg" />} />
              </Dropdown>
            </>
          )}
        </div>
      </div>
      {problem && (
        <div role="alert" className="flex items-center justify-center gap-2 text-danger text-caption">
          {problem}
          {valid.current && (
            <Button size="sm" loading={busy} onClick={() => (conflict ? void copy() : void flush())}>
              {conflict ? '另存副本' : '重试'}
            </Button>
          )}
        </div>
      )}
      <div className="note-scroll" data-selectable="" onCompositionStart={() => composition(true)} onCompositionEnd={() => composition(false)}>
        {kind === 'json' ? <JsonView {...editor} /> : kind === 'txt' ? <PlainView {...editor} /> : <MarkupView {...editor} markdown={kind === 'md'} onEscape={back} />}
      </div>
      {note && sharing && <Share note={note} onUpdate={update} onClose={() => setSharing(false)} />}
    </>
  );
}
