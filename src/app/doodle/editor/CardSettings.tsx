import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { DEFAULT_PORTRAIT, MOODS } from '../portrait/settings';
import { DOODLE_THEMES } from '../poster';
import type { Edit } from './image';
import s from './studio.module.css';

export default function CardSettings({ edit, close, apply }: { edit: Edit; close: () => void; apply: (patch: Partial<Edit>) => void }) {
  const [theme, setTheme] = useState(edit.theme);
  const { signature, mood, caption, decoration } = DEFAULT_PORTRAIT;
  const [draft, setDraft] = useState(edit.card ?? { signature, mood, caption, decoration });
  const [captioned, enable] = useState(!!edit.card);
  return (
    <Modal
      open
      centered
      width={420}
      title="海报设置"
      onCancel={close}
      okText="应用"
      onOk={() => apply({ theme, card: captioned ? draft : undefined })}
    >
      <div className={s.sheet}>
        <div className={s.colors}>
          {DOODLE_THEMES.map(({ name, primary, secondary }, i) => (
            <Button
              key={name}
              title={name}
              aria-label={name}
              aria-pressed={theme === i}
              variant="ghost"
              data-ui-surface=""
              onClick={() => setTheme(i)}
            >
              <span style={{ background: 'linear-gradient(120deg,' + primary + ' 50%,' + secondary + ' 50%)' }} />
            </Button>
          ))}
        </div>
        <Button
          variant="outline"
          aria-label={captioned ? '移除心情签名' : '添加心情签名'}
          aria-pressed={captioned}
          onClick={() => enable(!captioned)}
        >
          {captioned ? '− 心情签名' : '＋ 心情签名'}
        </Button>
        {captioned && (
          <>
            <div className={s.chips}>
              {MOODS.map((m) => (
                <Button key={m} size="sm" aria-pressed={draft.mood === m} onClick={() => setDraft({ ...draft, mood: m })}>
                  {m}
                </Button>
              ))}
            </div>
            <Input
              aria-label="今日宣言"
              placeholder="今日宣言"
              maxLength={36}
              allowClear
              value={draft.caption}
              onChange={(e) => setDraft({ ...draft, caption: e.target.value })}
            />
            <Input
              aria-label="签名"
              placeholder="签名"
              maxLength={12}
              allowClear
              value={draft.signature}
              onChange={(e) => setDraft({ ...draft, signature: e.target.value })}
            />
            <div className={s.chips}>
              {(
                [
                  ['spark', '星光'],
                  ['hearts', '心动'],
                  ['orbit', '星轨'],
                  ['none', '留白']
                ] as const
              ).map(([key, label]) => (
                <Button
                  key={key}
                  size="sm"
                  variant="ghost"
                  aria-pressed={draft.decoration === key}
                  onClick={() => setDraft({ ...draft, decoration: key })}
                >
                  {label}
                </Button>
              ))}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
