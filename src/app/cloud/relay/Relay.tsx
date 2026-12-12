'use client';

import { useEffect, useReducer, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dropdown } from '@/components/ui/dropdown';
import { Modal } from '@/components/ui/modal';
import { message } from '@/components/ui/message';
import { copyShareCode } from '../clipboard';
import { MAX_FILE, RelayMesh, type Device, type Room } from './mesh';
import styles from './relay.module.css';

type Invite = { device: Device; count: number; token: string };
type Panel = 'code' | 'add' | 'settings' | null;

function identity() {
  let secret = crypto.randomUUID() as string;
  let trust: string[] = [];
  let visible = true;
  try {
    secret = localStorage.getItem('relay.secret') || secret;
    localStorage.setItem('relay.secret', secret);
    visible = localStorage.getItem('relay.visible') !== 'no';
    const keys = JSON.parse(localStorage.getItem('relay.trust') || '[]');
    if (Array.isArray(keys)) trust = keys.filter((key) => typeof key === 'string');
  } catch {
    /* Private windows may only support a temporary identity. */
  }
  const ua = navigator.userAgent;
  const tablet = /iPad|Tablet/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const phone = /Android|iPhone|Mobile/.test(ua);
  const label = tablet ? '平板' : /iPhone/.test(ua) ? 'iPhone' : phone ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : '电脑';
  return { secret, trust, visible, name: label + ' · ' + crypto.randomUUID().slice(-4), kind: tablet ? 'tablet' : phone ? 'phone' : 'computer' };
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
  const [near, setNear] = useState<Device[]>([]);
  const [invite, setInvite] = useState<Invite | null>(null);
  const [waiting, setWaiting] = useState('');
  const [panel, setPanel] = useState<Panel>(null);
  const [code, setCode] = useState('');
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('正在连接…');
  const editor = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const folder = useRef<HTMLInputElement>(null);
  const auto = useRef(true);
  const room = mesh.room;
  const others = room?.members.filter((m) => m.id !== socket.id) || [];
  const direct = others.filter((m) => mesh.links.get(m.id)?.state === 'ready').length;
  const trusted = near.filter((m) => m.trusted && !m.count);

  useEffect(() => {
    const clear = () => {
      mesh.close();
      setWaiting('');
      setNear([]);
      setInvite(null);
      setDraft('');
      setPanel(null);
      setCode('');
      redraw();
    };
    socket.on('ready', ({ stun }) => {
      mesh.stun = stun;
      setStatus('');
    });
    socket.on('nearby', (devices: Device[]) => {
      setNear(devices);
      setWaiting((id) => (devices.some((m) => m.id === id) ? id : ''));
      if (!auto.current || mesh.room) return;
      const targets = devices.filter((d) => d.trusted && !d.count);
      if (targets.length) {
        auto.current = false;
        socket.emit(
          'group',
          targets.slice(0, 5).map((m) => m.id)
        );
      } else if (devices.length === 1 && devices[0].trusted && devices[0].count) {
        auto.current = false;
        socket.emit('pair', devices[0].id);
      }
    });
    socket.on('room', (next: Room | null) => {
      auto.current = false;
      setWaiting((id) => (!next || next.members.some((m) => m.id === id) ? '' : id));
      if (next?.id !== mesh.room?.id) {
        setPanel(null);
        setDraft('');
        setCode('');
        setInvite(null);
      }
      mesh.sync(next);
    });
    socket.on('signal', (data) => void mesh.handleSignal(data));
    socket.on('waiting', setWaiting);
    socket.on('notice', (text) => {
      setWaiting('');
      message.info(text);
    });
    socket.on('invite', setInvite);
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
      socket.removeAllListeners();
      socket.disconnect();
      mesh.close();
    };
  }, [mesh, socket]);

  useEffect(() => {
    if (!invite) return;
    const timer = setTimeout(() => setInvite(null), 30000);
    return () => clearTimeout(timer);
  }, [invite]);

  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => {
      setWaiting('');
      message.info('配对请求已过期，请重试');
    }, 30000);
    return () => clearTimeout(timer);
  }, [waiting]);

  function toggleTrust(device?: Device) {
    auth.trust = device?.key ? (device.saved ? auth.trust.filter((k) => k !== device.key) : [device.key, ...auth.trust].slice(0, 40)) : [];
    try {
      localStorage.setItem('relay.trust', JSON.stringify(auth.trust));
    } catch {
      message.info('本次信任仅在当前页面有效');
    }
    socket.emit('trust', auth.trust);
    redraw();
  }

  async function shareFiles(files: File[], zip = false) {
    if (!room || !files.length) return;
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
    if (code.length === 6) {
      auto.current = false;
      socket.emit('join', code);
    }
  }
  function answer(accept: boolean) {
    if (invite) socket.emit('answer', { token: invite.token, accept });
    setInvite(null);
  }
  function nearby() {
    return (
      <>
        <div className={styles.line}>
          <strong>局域网设备 · {near.length}</strong>
          <Button variant="ghost" size="sm" icon={<Icon name="refresh" />} onClick={() => (socket.connected ? socket.emit('refresh') : socket.connect())}>
            刷新
          </Button>
        </div>
        <div className={styles.list}>
          {near.map((d) => (
            <Button
              block
              variant="ghost"
              size="lg"
              align="start"
              key={d.id}
              disabled={!!waiting}
              onClick={() => {
                auto.current = false;
                socket.emit('pair', d.id);
              }}
            >
              <span className={styles.device}>
                {glyph(d)}
                <b>{d.name}</b>
                <small>{d.count ? d.count + ' 台在线' : d.trusted ? '已信任' : '首次配对'}</small>
                <span className={waiting === d.id ? styles.waiting : undefined}>{waiting === d.id ? '等待同意…' : d.count ? '加入' : d.trusted ? '连接' : '配对'}</span>
              </span>
            </Button>
          ))}
          {!near.length && <div className={styles.empty}>{status || (!auth.visible ? '已关闭附近发现，可输入配对码加入' : '等待其他设备打开「云传 · 接力」')}</div>}
        </div>
        {!room && trusted.length > 1 && (
          <Button
            variant="primary"
            block
            size="lg"
            onClick={() =>
              socket.emit(
                'group',
                trusted.slice(0, 5).map((m) => m.id)
              )
            }
          >
            连接已信任设备（{Math.min(5, trusted.length)}）
          </Button>
        )}
      </>
    );
  }

  const roomCode = room && (
    <Button variant="ghost" size="sm" aria-label="复制配对码" onClick={() => copy(room.code)}>
      配对码 <b className={styles.code}>{room.code}</b>
      <Icon name="copy" size="sm" />
    </Button>
  );
  return (
    <div className={styles.relay}>
      {!room ? (
        <section className={styles.lobby}>
          <div className={styles.art} role="img" aria-label="平板、电脑和手机之间的无线接力" />
          <h1>无线接力</h1>
          <div className={styles.identity}>
            <Button variant="ghost" icon={<Icon name="setting" />} onClick={() => setPanel('settings')}>
              本机 · {auth.name}
            </Button>
          </div>
          {panel === 'code' ? (
            <>
              <p>在其他设备点「创建房间」，在这里输入同一个配对码。</p>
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
              <Button variant="primary" size="lg" block disabled={code.length !== 6 || !!status} onClick={join}>
                加入房间
              </Button>
              <Button
                block
                variant="ghost"
                onClick={() => {
                  setPanel(null);
                  setCode('');
                }}
              >
                返回局域网设备
              </Button>
            </>
          ) : (
            <>
              {nearby()}
              <div className={styles.actions}>
                <Button
                  size="lg"
                  onClick={() => {
                    auto.current = false;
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
                    auto.current = false;
                    socket.emit('create');
                  }}
                >
                  创建房间
                </Button>
              </div>
              <p>同一网络出口的设备可能来自公共网络，请先核对名称。</p>
            </>
          )}
        </section>
      ) : (
        <>
          <div className={styles.banner}>
            <div className={styles.art} />
            <div className={styles.summary}>
              <strong>{room.members.length} 台在线</strong>
              {roomCode}
            </div>
            <Button icon={<Icon name="plus" />} size="sm" onClick={() => setPanel('add')}>
              加设备
            </Button>
          </div>
          <div className={styles.members}>
            {room.members.map((m) =>
              m.id === socket.id ? (
                <small key={m.id}>本机 · {m.name}</small>
              ) : (
                <Dropdown
                  key={m.id}
                  items={[
                    { key: 'trust', label: m.saved ? '取消信任' : '信任此设备', description: '双方信任后可在同网自动连接', onClick: () => toggleTrust(m) },
                    { key: 'retry', label: '重新直连', onClick: () => mesh.retry(m.id) }
                  ]}
                >
                  <Button size="sm" icon={glyph(m)}>
                    {m.name} {mesh.links.get(m.id)?.state === 'ready' ? <Icon name="check-circle" tone="success" /> : mesh.links.get(m.id)?.state === 'failed' ? '重试' : '连接中'}
                  </Button>
                </Dropdown>
              )
            )}
            <Button size="sm" variant="ghost" onClick={() => socket.emit('leave')}>
              退出
            </Button>
          </div>
          {others.some((m) => mesh.links.get(m.id)?.state === 'failed') && <p role="status">部分设备未能直连，请点设备名重试或换个网络。</p>}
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
              placeholder="输入文字，或粘贴、拖入文件直接共享…"
              rows={3}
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
            <div className={styles.line}>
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
              <Dropdown
                items={[
                  { key: 'file', label: '照片或文件', onClick: () => picker.current?.click() },
                  {
                    key: 'folder',
                    label: '文件夹打包为 ZIP',
                    onClick: () => {
                      if (folder.current && 'webkitdirectory' in folder.current) folder.current.click();
                      else message.info('此浏览器不支持目录，请先压缩或多选文件');
                    }
                  }
                ]}
              >
                <Button variant="ghost" size="sm" icon={<Icon name="paperclip" />} loading={busy}>
                  文件
                </Button>
              </Dropdown>
              <Button variant="ghost" size="sm" icon={<Icon name="copy" />} onClick={paste}>
                粘贴即发
              </Button>
              <Button variant="primary" className={styles.send} disabled={!draft.trim()} onClick={submit}>
                共享
              </Button>
            </div>
          </div>
          <p role="status">{others.length ? '已直连 ' + direct + ' / ' + others.length + ' 台 · 新成员可查看当前记录' : '等待其他设备输入配对码 · 新成员可查看当前记录'}</p>
          <div aria-live="polite">
            {[...room.items]
              .sort((a, b) => Number(b.pin) - Number(a.pin))
              .map((item) => {
                const body = mesh.bodies.get(item.id);
                const text = body && 'text' in body ? body.text : '';
                const file = body && 'file' in body ? body : null;
                const d = mesh.downloads.get(item.id);
                const available = item.by === socket.id || mesh.links.get(item.by)?.state === 'ready';
                const edit = (props: { pin?: boolean; remove?: boolean }) => socket.emit('edit', { room: room.id, id: item.id, ...props });
                return (
                  <div className={styles.item} key={item.id}>
                    <span className={styles.tile}>
                      <Icon size="lg" name={file ? (file.mime.startsWith('image/') ? 'picture' : 'file') : /^https?:/.test(text) ? 'link' : 'file-text'} />
                    </span>
                    <div className={styles.body}>
                      <div className={styles.value}>{file?.file || text || (available ? '正在同步…' : '等待源设备连接')}</div>
                      <small>
                        {item.pin ? '已置顶 · ' : ''}
                        {item.by === socket.id ? '本机' : item.name} · {new Date(item.time).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}
                        {file ? ' · ' + (file.size > 1048576 ? (file.size / 1048576).toFixed(1) + ' MB' : Math.ceil(file.size / 1024) + ' KB') : ''}
                        {file && !available ? ' · 暂不可用' : ''}
                        {d ? ' · ' + (d.paused ? '已暂停 ' : '') + Math.floor((100 * d.offset) / (file?.size || 1)) + '%' : ''}
                      </small>
                    </div>
                    {file ? (
                      <Button
                        size="sm"
                        aria-label={d && !d.paused ? '暂停' : d ? '继续' : '保存'}
                        disabled={!available}
                        icon={<Icon name={d && !d.paused ? 'pause' : d ? 'play-circle' : 'download'} />}
                        onClick={() => (d && !d.paused ? mesh.pause(item.id) : mesh.download(item))}
                      />
                    ) : (
                      <Button aria-label="复制" size="sm" disabled={!text} icon={<Icon name="copy" />} onClick={() => copy(text)} />
                    )}
                    <Dropdown
                      items={[
                        { key: 'pin', label: item.pin ? '取消置顶' : '置顶', onClick: () => edit({ pin: !item.pin }) },
                        { key: 'remove', label: '从房间移除', danger: true, onClick: () => edit({ remove: true }) }
                      ]}
                    >
                      <Button size="sm" variant="ghost" aria-label="更多操作" icon={<Icon name="ellipsis" />} />
                    </Dropdown>
                  </div>
                );
              })}
          </div>
        </>
      )}
      <Modal open={panel === 'add' && !!room} title="添加设备" width={420} footer={null} onCancel={() => setPanel(null)}>
        <div className={styles.dialog}>
          {roomCode}
          <p>多台设备可用同一个码加入，配对码每 10 分钟更新。新成员能看到当前共享记录。</p>
          {nearby()}
        </div>
      </Modal>
      <Modal open={panel === 'settings'} title="附近发现" width={400} footer={null} onCancel={() => setPanel(null)}>
        <div className={styles.dialog}>
          <p>打开接力时可被同一网络出口的其他设备发现。首次连接需同意，双方信任后可自动连接。退出接力即断开。</p>
          <Button
            onClick={() => {
              auth.visible = !auth.visible;
              socket.emit('visible', auth.visible);
              redraw();
              try {
                localStorage.setItem('relay.visible', auth.visible ? 'yes' : 'no');
              } catch {
                message.info('设置仅本次有效');
              }
            }}
          >
            {auth.visible ? '关闭附近发现' : '开启附近发现'}
          </Button>
          <Button disabled={!auth.trust.length} onClick={() => toggleTrust()}>
            清空信任列表
          </Button>
        </div>
      </Modal>
      <Modal open={!!invite} title="接力配对请求" width={400} onCancel={() => answer(false)} onOk={() => answer(true)} okText="同意配对" cancelText="拒绝">
        <p>
          {invite?.device.name} 请求与你连接。{invite?.count ? '对方房间已有 ' + invite.count + ' 台设备。' : ''}加入后可查看房间内已有内容，请核对设备名称。
        </p>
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
