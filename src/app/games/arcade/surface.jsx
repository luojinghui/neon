import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Wordmark } from './branding';
import { Badge, ArtButton, SkillToken } from './sprites';
import { Dialog } from './social';
import { scoreText } from './network';
const ico = (n) => <Icon name={n} size={19} />;
export function Tool({ name, label, act, ...rest }) {
  return <Button variant="ghost" aria-label={label} title={label} onClick={act} icon={ico(name)} {...rest} />;
}
function Side({ icon, label, act }) {
  return (
    <Button data-ui-surface="" variant="ghost" aria-label={label} onClick={act}>
      <span className="medal">
        <Badge type={icon} />
        <b>{label}</b>
      </span>
    </Button>
  );
}
export function Interface({
  control,
  data,
  stats,
  mode,
  reason,
  best,
  variant,
  select,
  show,
  net,
  leave,
  challenge,
  pending,
  table,
  onlineError,
  remaining
}) {
  const [id, title, options, help] = data;
  const ready = mode === 'ready',
    run = mode === 'run',
    end = mode === 'end',
    merge = id === 'merge';
  const back = () => (net ? leave() : control.current.back());
  const start = () => control.current.go();
  const choose = (d) => select((variant + d + options.length) % options.length);
  let score = parseFloat(stats[0]?.[1]) || 0;
  const units = id === 'ink' ? '%' : '';
  return (
    <>
      {ready ? (
        <div className="opening">
          <div className="logo">
            <Wordmark id={id} title={title} />
            <div className="record">
              <Icon name="trophy" tone="primary" />
              {challenge ? '挑战 ' + scoreText(id, challenge.score) : '最佳 ' + best + units}
            </div>
          </div>
          <section className="launch" aria-label="选择玩法">
            <div className="wheel">
              <Tool label="上一模式" name="left" act={() => choose(-1)} />
              <Button variant="ghost" data-ui-surface="" onClick={() => choose(1)} aria-label="切换模式">
                <span className="modeName" aria-live="polite">
                  {options[variant]}
                </span>
              </Button>
              <Tool label="下一模式" name="right" act={() => choose(1)} />
            </div>
            <div className="gameActions">
              <Side
                icon={merge ? 'share' : 'room'}
                label={merge ? '挑战' : '好友局'}
                act={() => show(merge ? 'invite' : 'room')}
              />
              <ArtButton label="开始游戏" onClick={start}>
                {challenge ? '应战' : '开始游戏'}
              </ArtButton>
              <Side icon="trophy" label="排行榜" act={() => show('ranks')} />
            </div>
          </section>
        </div>
      ) : mode === 'count' ? (
        <div className="count">
          <strong key={remaining}>{remaining || 'GO!'}</strong>
        </div>
      ) : run ? (
        <>
          {merge ? (
            <>
              <div className="mergeStatus">
                <div className="tools">
                  <Tool name="pause" label="暂停" act={() => control.current.pause()} size="lg" />
                </div>
                <div className="hud merge" data-long={score >= 10000}>
                  <div aria-label={'得分 ' + score}>
                    <Icon name="star-filled" tone="primary" size={17} />
                    <strong>{score}</strong>
                  </div>
                </div>
              </div>
              <div className="skills">
                {['交换', '摇晃'].map((s, i) => {
                  const n = stats[i + 1]?.[1] ?? 0;
                  return (
                    <Button
                      key={s}
                      variant="ghost"
                      aria-label={s + ' ×' + n}
                      title={s}
                      data-ui-surface=""
                      disabled={!n}
                      onClick={() => control.current.action(i)}
                    >
                      <SkillToken swap={i === 0} count={n} />
                    </Button>
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <div className={'hud ' + id}>
                {stats.slice(0, 3).map(([k, v], i) => (
                  <div key={k} aria-label={k + ' ' + v}>
                    <Icon
                      name={
                        i === 0
                          ? id === 'ink'
                            ? 'apps'
                            : id === 'road'
                              ? 'environment'
                              : 'star-filled'
                          : i === 1
                            ? 'trophy'
                            : id === 'road'
                              ? 'safety-certificate'
                              : 'clock-circle'
                      }
                      tone={i === 0 ? 'primary' : 'inherit'}
                      size={17}
                    />
                    <strong>{v}</strong>
                  </div>
                ))}
              </div>
              <div className="tools">
                <Tool
                  name={net ? 'logout' : 'pause'}
                  label={net ? '离开比赛' : '暂停'}
                  act={() => (net ? show('quit') : control.current.pause())}
                />
              </div>
            </>
          )}
          {onlineError && <small className="reconnect">正在重连…</small>}
          {id === 'city' && (
            <div className="boost">
              <Button
                variant="ghost"
                aria-label="冲刺"
                disabled={stats[3]?.[1] < 100}
                data-ui-surface=""
                onClick={() => control.current.action(0)}
              >
                <span className="orb" style={{ '--amount': (stats[3]?.[1] || 0) + '%' }}>
                  <Badge type="boost" />
                  <b>{stats[3]?.[1] === 100 ? '冲刺' : (stats[3]?.[1] || 0) + '%'}</b>
                </span>
              </Button>
            </div>
          )}
        </>
      ) : (
        <Dialog
          title={end ? (net ? '好友局战绩' : reason) : '暂停'}
          badge={end ? 'trophy' : 'pad'}
          close={end ? back : start}
        >
          <div className="stack">
            {end && net ? (
              <div>
                {table?.map((p, i) => (
                  <div className="ranking" key={p.id} data-mine={p.slot === net.self}>
                    <b>{i + 1}</b>
                    <span>
                      {p.name}
                      {p.slot === net.self ? ' · 我' : ''}
                    </span>
                    <strong>{p.score == null ? '离线' : scoreText(id, p.score)}</strong>
                  </div>
                )) || (
                  <div className="wait">
                    <Icon name="loading" spin />
                    结算中
                  </div>
                )}
              </div>
            ) : (
              <>
                <div className="victory">
                  <strong>{scoreText(id, score)}</strong>
                  <small>
                    {end && challenge ? (score > challenge.score ? '挑战成功' : '再试一次') : '个人最佳 ' + best + units}
                  </small>
                </div>
                {!end && <p>{help[0][1]}</p>}
                {end && id !== 'merge' && (
                  <div className="scoreline">
                    {stats
                      .filter(([k], i) => i > 0 && k !== '冲刺' && k !== '剩余')
                      .map(([k, v]) => (
                        <span key={k}>
                          {k} <b>{v}</b>
                        </span>
                      ))}
                  </div>
                )}
              </>
            )}
            <div className="row equal">
              <Button icon={ico('apps')} onClick={back}>
                主菜单
              </Button>
              {end ? (
                <Button icon={ico('trophy')} onClick={() => show('ranks')}>
                  排行
                </Button>
              ) : (
                <Button icon={ico('refresh')} onClick={() => control.current.go(true)}>
                  重开
                </Button>
              )}
              {end && (
                <Button icon={ico('share')} disabled={!table && !!net} loading={pending} onClick={() => show('share')}>
                  分享
                </Button>
              )}
            </div>
            <div className="center">
              <ArtButton onClick={net ? () => leave(true) : start}>
                {end ? (net ? '再约一局' : '再来一局') : '继续'}
              </ArtButton>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}
