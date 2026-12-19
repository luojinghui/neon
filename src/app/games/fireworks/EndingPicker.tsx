import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Icon } from '@/components/ui/icon';
import { characters, validEmoji, validSign } from '@/lib/fireworksText';
import { drawStoryEnding } from './finales';
import { endings, type Ending } from './show';
import styles from './Editor.module.css';

function Artwork({ style, color, emoji }: { style: Ending; color: string; emoji: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 174, 126);
    ctx.save();
    ctx.translate(0, 6);
    drawStoryEnding(ctx, 174, 180, 2.91, style, color, true, emoji);
    ctx.restore();
  }, [style, color, emoji]);
  return style === 'none' ? <Icon name="stop" size="lg" /> : <canvas aria-hidden="true" ref={canvas} width={174} height={126} />;
}

export type Outro = { ending: Ending; emoji: string; sign: string };
const picks = ['💖', '🥰', '🌹', '🎂', '🦋', '🌙'];
export function EndingPicker({
  value,
  change,
  color,
  apply
}: {
  value: Outro;
  change: (v: Outro) => void;
  color: string;
  apply: (play: boolean) => void;
}) {
  const { ending, sign, emoji } = value;
  const on = ending !== 'none';
  const valid = validSign(sign) && (ending !== 'emoji' || validEmoji(emoji));
  return (
    <>
      <div className={styles.finales} role="group" aria-label="收尾效果">
        {(Object.keys(endings) as Ending[]).map((key) => (
          <Button
            key={key}
            variant="ghost"
            aria-pressed={key === ending}
            data-ui-surface=""
            onClick={() => change({ ...value, ending: key })}
          >
            <span className={styles.tile}>
              <span>
                <Artwork style={key} color={color} emoji={key === 'emoji' && validEmoji(emoji) ? emoji : '💖'} />
              </span>
              {endings[key]}
            </span>
          </Button>
        ))}
      </div>
      {ending === 'emoji' && (
        <div className={styles.emojiPicker}>
          <div className={styles.emojis}>
            {picks.map((item) => (
              <Button
                key={item}
                variant="ghost"
                iconOnly
                aria-pressed={emoji === item}
                onClick={() => change({ ...value, emoji: item })}
              >
                <span>{item}</span>
              </Button>
            ))}
          </div>
          <Input
            aria-label="输入一个表情"
            placeholder="自选"
            value={picks.includes(emoji) ? '' : emoji}
            maxLength={80}
            autoComplete="off"
            onFocus={(e) => e.target.select()}
            status={!validEmoji(emoji) ? 'error' : undefined}
            onChange={(e) => change({ ...value, emoji: characters(e.currentTarget.value.trim()).at(-1) ?? '' })}
          />
        </div>
      )}
      {on && (
        <Input
          aria-label="落款"
          placeholder="落款（选填）"
          allowClear
          maxLength={384}
          value={sign}
          suffix={<small>{characters(sign).length} / 12</small>}
          status={!validSign(sign) ? 'error' : undefined}
          onChange={(e) => change({ ...value, sign: e.currentTarget.value })}
        />
      )}
      {!valid && (
        <p role="alert" className={styles.error}>
          {!validSign(sign) ? '落款最多 12 个字或表情' : '请选择或输入一个 Emoji'}
        </p>
      )}
      <div className={styles.actions}>
        {on && (
          <Button data-pill="" size="lg" disabled={!valid} icon={<Icon name="caret-right-filled" />} onClick={() => apply(true)}>
            试看收尾
          </Button>
        )}
        <Button data-pill="" variant="primary" size="lg" disabled={!valid} onClick={() => apply(false)}>
          完成
        </Button>
      </div>
    </>
  );
}
