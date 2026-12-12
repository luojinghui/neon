'use client';

import { useId, useEffect, useReducer, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card } from '@/components/ui/card';
import { ImageViewer } from '@/components/image-viewer/ImageViewer';
import { RelayCard } from './RelayCard';
import { watchLocalPeers } from './discovery';
import { Modal } from '@/components/ui/modal';
import { message } from '@/components/ui/message';
import { copyShareCode } from '../clipboard';
import { RelayMesh, type Device, type Room } from './mesh';
import styles from './relay.module.css';

type Panel = 'code' | 'rename' | null;

function identity() {
  const ua = navigator.userAgent;
  const tablet = /iPad|Tablet/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const phone = /Android|iPhone|Mobile/.test(ua);
  const label = tablet ? '平板' : /iPhone/.test(ua) ? 'iPhone' : phone ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : '电脑';
  const secret = crypto.randomUUID();
  let name = label + ' · ' + secret.slice(-4);
  try {
    name = localStorage.getItem('relay.name') || name;
    localStorage.setItem('relay.name', name);
  } catch {
    // Private browsing can limit storage.
  }
  return { secret, name, kind: tablet ? 'tablet' : phone ? 'phone' : 'computer' };
}

function createClient(redraw: () => void) {
  const auth = identity();
  const socket = io('/relay', { path: '/im', autoConnect: false, forceNew: true, auth, transports: ['websocket', 'polling'] });
  const mesh = new RelayMesh(socket, redraw, (reason) => message.warning(reason));
  return { auth, socket, mesh };
}

function glyph(device: Device) {
  return <Icon name={device.kind === 'phone' ? 'phone' : device.kind === 'tablet' ? 'apps' : 'desktop'} />;
}

async function copy(text: string) {
  if (await copyShareCode(text)) message.success('已复制');
  else message.info('请长按或选中文字复制');
}

async function pack(files: File[]) {
  if (files.length > 2000 || files.reduce((n, f) => n + f.size, 0) > 128 * 1024 * 1024) throw Error('文件夹最多 2000 项、128 MB');
  const { zipSync } = await import('fflate');
  const data: Record<string, Uint8Array> = Object.create(null);
  for (const file of files) {
    const path = file.webkitRelativePath || file.name;
    if (path.split(/[\\/]/).some((part) => !part || part === '..' || part === '.' || part === '__proto__')) throw Error('文件路径无效');
    data[path] = new Uint8Array(await file.arrayBuffer());
  }
  const name = files[0].webkitRelativePath.split('/')[0] || '接力文件';
  return new File([new Uint8Array(zipSync(data, { level: 0 }))], name + '.zip', { type: 'application/zip' });
}

function RelayPanel() {
  const [, redraw] = useReducer((n) => n + 1, 0);
  const [{ auth, mesh, socket }] = useState(() => createClient(redraw));
  const [name, setName] = useState(auth.name);
  const [searching, setSearching] = useState(true);
  const [panel, setPanel] = useState<Panel>(null);
  const [code, setCode] = useState('');
  const devicesId = useId();
  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('正在连接…');
  const editor = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const folder = useRef<HTMLInputElement>(null);
  const auto = useRef(true);
  const resumeSearch = useRef(false);
  const room = mesh.room;
  const others = room?.members.filter((m) => m.id !== socket.id) || [];
  const direct = others.filter((m) => mesh.links.get(m.id)?.state === 'ready').length;

  useEffect(() => {
    const stopProbes = watchLocalPeers(socket);
    const clear = () => {
      mesh.close();
      setExpanded(false);
      setDraft('');
      setPanel(null);
      setCode('');
      redraw();
    };
    socket.on('ready', ({ stun }) => {
      mesh.stun = stun;
      setSearching(auto.current);
      if (auto.current) socket.emit('discover', true);
      setStatus('');
    });
    socket.on('room', (next: Room | null) => {
      if (next?.id !== mesh.room?.id) {
        setExpanded(false);
        setPanel((current) => (current === 'rename' ? current : null));
        setDraft('');
        setCode('');
      }
      if (next && !next.local) auto.current = false;
      mesh.sync(next);
    });
    socket.on('signal', (data) => void mesh.handleSignal(data));
    socket.on('notice', (text) => message.info(text));
    socket.on('disconnect', () => {
      clear();
      setStatus('连接中断，正在重连…');
    });
    socket.on('connect_error', () => setStatus('连接失败，请检查网络'));
    const stop = () => {
      socket.disconnect();
      clear();
    };
    const resume = (event: PageTransitionEvent) => {
      if (event.persisted) socket.connect();
    };
    window.addEventListener('pagehide', stop);
    window.addEventListener('pageshow', resume);
    socket.connect();
    return () => {
      window.removeEventListener('pagehide', stop);
      window.removeEventListener('pageshow', resume);
      stopProbes();
      socket.removeAllListeners();
      socket.disconnect();
      mesh.close();
    };
  }, [mesh, socket]);

  const cleanName = name
    .replace(/[\p{C}]/gu, '')
    .trim()
    .slice(0, 24);
  function rename() {
    if (!cleanName) return;
    auth.name = cleanName;
    socket.emit('rename', cleanName);
    try {
      localStorage.setItem('relay.name', cleanName);
    } catch {
      message.info('名称仅本次有效');
    }
    setPanel(null);
  }

  function search(enabled: boolean) {
    auto.current = enabled;
    setSearching(enabled);
    if (socket.connected) socket.emit('discover', enabled);
    else if (enabled) socket.connect();
  }

  async function shareFiles(files: File[], zip = false) {
    if (!room || !files.length || busy) return;
    if (!zip && files.length > 20) {
      message.warning('每次最多 20 个文件，文件夹请选择打包发送');
      return;
    }
    setBusy(true);
    try {
      const selected = zip ? [await pack(files)] : files;
      for (const f of selected) if (mesh.room?.id === room.id) await mesh.publish(f);
    } catch (e) {
      message.error(e instanceof Error ? e.message : '读取失败');
    } finally {
      setBusy(false);
    }
  }

  async function paste() {
    try {
      if (navigator.clipboard.read) {
        const [item] = await navigator.clipboard.read();
        if (item?.types.includes('image/png')) {
          const blob = await item.getType('image/png');
          if (mesh.room?.id === room?.id) await shareFiles([new File([blob], '剪贴板.png', { type: blob.type })]);
          return;
        }
        if (item?.types.includes('text/plain')) {
          const text = await (await item.getType('text/plain')).text();
          if (text.trim() && mesh.room?.id === room?.id) await mesh.publish(text);
          return;
        }
      }
      const text = await navigator.clipboard.readText();
      if (text.trim() && mesh.room?.id === room?.id) await mesh.publish(text);
    } catch {
      editor.current?.focus();
      message.info('请在输入框内长按粘贴或按 Ctrl / ⌘ + V');
    }
  }

  function submit() {
    if (!draft.trim()) return;
    void mesh.publish(draft);
    setDraft('');
  }
  function join() {
    if (code.length === 6 && !status) socket.emit('join', code);
  }

  const failed = others.some((member) => mesh.links.get(member.id)?.state === 'failed');
  const mode = room?.local ? '局域网接力' : '私密接力';
  const summary = failed ? '连接异常' : !others.length ? mode : direct < others.length ? '连接中' : `${room?.local ? '局域网' : '私密'} · ${direct} 台`;
  const identityButton = (
    <Button
      variant="ghost"
      size="sm"
      aria-label={`修改本机名称，当前为${auth.name}`}
      onClick={() => {
        setName(auth.name);
        setPanel('rename');
      }}
    >
      <span className={styles.truncate}>本机 · {auth.name}</span>
      <Icon name="edit" size="sm" />
    </Button>
  );

  return (
    <div className={room ? styles.workspace : styles.relay}>
      {!room ? (
        <Card as="section" bodyClassName={styles.lobby}>
          <div className={styles.art} aria-hidden />
          <div className={styles.identity}>
            <h1>无线接力</h1>
            {identityButton}
            <div className={styles.status} role="status">
              {status || (searching ? '同一局域网，打开即连接' : '已断开')}
              <Button variant="ghost" size="sm" icon={<Icon name="refresh" />} aria-label="重新连接" onClick={() => search(true)}>
                {!searching && '重新连接'}
              </Button>
            </div>
          </div>
          <div className={styles.actions}>
            <Button
              size="lg"
              disabled={!!status}
              onClick={() => {
                resumeSearch.current = auto.current;
                search(false);
                setCode('');
                setPanel('code');
              }}
            >
              输入配对码
            </Button>
            <Button
              variant="primary"
              size="lg"
              disabled={!!status}
              onClick={() => {
                search(false);
                socket.emit('create');
              }}
            >
              创建配对码
            </Button>
          </div>
        </Card>
      ) : (
        <>
          <Card as="section" bodyClassName={styles.room} aria-label={mode}>
            <div className={styles.banner}>
              <h1>{mode}</h1>
              <span className={styles.toggle}>
                <Button variant="ghost" size="sm" aria-controls={devicesId} aria-expanded={expanded} aria-label={`连接设备，${summary}`} onClick={() => setExpanded(!expanded)}>
                  <span className={styles.dot} data-state={failed ? 'failed' : direct ? 'ready' : 'pending'} />
                  {summary}
                  <Icon name="down" size="sm" className={expanded ? styles.up : undefined} />
                </Button>
              </span>
              <div className={styles.art} aria-hidden />
              <div className={styles.pairing}>
                <Button variant="ghost" size="sm" aria-label="复制配对码" onClick={() => copy(room.code)}>
                  <span className={styles.codeLabel}>配对码</span>
                  <b className={styles.code}>{room.code}</b>
                  <Icon name="copy" size="sm" />
                </Button>
              </div>
              <Button
                size="sm"
                variant="ghost"
                aria-label="退出"
                title="退出接力"
                icon={<Icon name="logout" />}
                onClick={() => {
                  auto.current = false;
                  setSearching(false);
                  socket.emit('leave');
                }}
              />
            </div>
            <div id={devicesId} className={styles.members} data-expanded={expanded}>
              {identityButton}
              {others.map((m) => {
                const state = mesh.links.get(m.id)?.state;
                return (
                  <div key={m.id} className={styles.peer}>
                    {glyph(m)}
                    <span title={m.name} className={styles.truncate}>
                      {m.name}
                    </span>
                    {state === 'failed' ? (
                      <Button size="sm" icon={<Icon name="refresh" />} onClick={() => mesh.retry(m.id)}>
                        重试
                      </Button>
                    ) : state === 'ready' ? (
                      <span className={styles.dot} data-state="ready" role="img" aria-label="已连接" />
                    ) : (
                      <Icon name="loading" label="连接中" />
                    )}
                  </div>
                );
              })}
            </div>
            <span className={others.length ? 'sr-only' : styles.waiting} role="status">
              {others.length ? `已直连 ${direct} / ${others.length}` : room.local ? '等待同网设备' : '等待其他设备输入配对码'}
            </span>
          </Card>
          <div className={styles.sharing}>
            <Card as="section" aria-label="发送内容" bodyClassName={styles.editor}>
              <div
                className={styles.composer}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (Array.from(e.dataTransfer.items).some((i) => i.webkitGetAsEntry?.()?.isDirectory)) {
                    message.info('请用「文件夹」选择目录');
                    return;
                  }
                  if (e.dataTransfer.files.length) void shareFiles(Array.from(e.dataTransfer.files));
                  else if (e.dataTransfer.getData('text/plain')) void mesh.publish(e.dataTransfer.getData('text/plain'));
                }}
              >
                <Textarea
                  ref={editor}
                  aria-label="接力内容"
                  placeholder="输入文字或链接，拖入文件"
                  rows={2}
                  autoSize={{ minRows: 2, maxRows: 6 }}
                  size="lg"
                  variant="borderless"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      submit();
                    }
                  }}
                  onPaste={(e) => {
                    const files = Array.from(e.clipboardData.files);
                    const text = e.clipboardData.getData('text/plain');
                    if (files.length) {
                      e.preventDefault();
                      void shareFiles(files);
                    } else if (!draft && text.trim()) {
                      e.preventDefault();
                      void mesh.publish(text);
                    }
                  }}
                />
                <div className={styles.toolbar}>
                  <input
                    hidden
                    type="file"
                    multiple
                    ref={picker}
                    onChange={(e) => {
                      void shareFiles(Array.from(e.target.files || []));
                      e.target.value = '';
                    }}
                  />
                  <input
                    hidden
                    type="file"
                    multiple
                    ref={folder}
                    {...{ webkitdirectory: '' }}
                    onChange={(e) => {
                      void shareFiles(Array.from(e.target.files || []), true);
                      e.target.value = '';
                    }}
                  />
                  <Button variant="ghost" size="sm" loading={busy} onClick={() => picker.current?.click()}>
                    <span className={styles.toolIcon}>
                      <Icon name="paperclip" />
                    </span>
                    文件
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => {
                      if (folder.current && 'webkitdirectory' in folder.current) folder.current.click();
                      else message.info('请先压缩文件夹');
                    }}
                  >
                    文件夹
                  </Button>
                  <Button variant="ghost" size="sm" onClick={paste}>
                    <span className={styles.toolIcon}>
                      <Icon name="copy" />
                    </span>
                    粘贴发送
                  </Button>
                  <Button variant="primary" className={styles.end} disabled={!draft.trim()} onClick={submit}>
                    发送
                  </Button>
                </div>
              </div>
            </Card>
            <Card as="section" aria-label="共享记录" bodyClassName={styles.history}>
              <h2>共享记录{room.items.length > 0 && <span>{room.items.length}</span>}</h2>
              <div aria-live="polite">
                {!room.items.length && (
                  <div className={styles.blank}>
                    <Icon name="inbox" size={32} />
                    暂无共享内容
                  </div>
                )}
                {[...room.items]
                  .sort((a, b) => Number(b.pin) - Number(a.pin))
                  .map((item) => (
                    <RelayCard
                      key={item.id}
                      item={item}
                      mesh={mesh}
                      own={item.by === socket.id}
                      copy={copy}
                      edit={(props) => socket.emit('edit', { room: room.id, id: item.id, ...props })}
                    />
                  ))}
              </div>
            </Card>
          </div>
          {mesh.preview && <ImageViewer images={[mesh.preview]} currentIndex={0} onSelect={() => {}} onClose={() => mesh.closePreview()} />}
        </>
      )}
      <Modal
        open={panel === 'rename'}
        title="本机名称"
        width={380}
        okText="保存"
        onOk={rename}
        okButtonProps={{ disabled: !cleanName }}
        onCancel={() => setPanel(null)}
        destroyOnHidden
      >
        <Input autoFocus aria-label="本机名称" value={name} maxLength={24} allowClear onChange={(e) => setName(e.target.value)} onPressEnter={rename} />
      </Modal>
      <Modal
        open={panel === 'code'}
        title="输入配对码"
        width={380}
        okText="加入"
        onOk={join}
        okButtonProps={{ disabled: code.length !== 6 || !!status }}
        onCancel={() => {
          setPanel(null);
          if (resumeSearch.current) search(true);
        }}
        destroyOnHidden
      >
        <Input
          aria-label="配对码"
          inputMode="numeric"
          autoComplete="off"
          autoFocus
          size="lg"
          placeholder="6 位配对码"
          inputClassName={styles.digits}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          onPressEnter={join}
        />
      </Modal>
    </div>
  );
}

export default function Relay() {
  return globalThis.isSecureContext && globalThis.RTCPeerConnection && typeof globalThis.crypto?.randomUUID === 'function' ? (
    <RelayPanel />
  ) : (
    <p className={styles.empty}>接力需要 HTTPS 和支持 WebRTC 的浏览器。</p>
  );
}
