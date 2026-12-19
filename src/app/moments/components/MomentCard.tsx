'use client';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import { Icon } from '@/components/ui/icon';
import { DeleteOutlined, EnvironmentOutlined, LoadingOutlined, MoreOutlined } from '@ant-design/icons';
import { Dropdown, type DropdownItem } from '@/components/ui/dropdown';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { createProfileHref } from '@/app/profile/navigation';
import { deleteMoment } from '../client';
import { formatMomentTime, splitMomentParagraphs, splitTrailingImages } from '../format';
import { readExpandedMomentIds, rememberMomentListScroll, setMomentExpanded } from '../listScroll';
import type { Moment } from '../types';
import { MomentAvatar } from './MomentAvatar';
import { MomentActions, type MomentReactionPatch } from './MomentActions';
import { useMomentCollapse } from './MomentFeed';
import { MomentBody } from './MomentBody';
import { MomentMediaView } from './MomentMedia';
import { MomentVoicePlayer } from './MomentVoice';
import { MomentAttachments } from './MomentAttachments';
import { MomentComposer } from './MomentComposer';

type Props = {
  moment: Moment;
  onDeleted: (id: string) => void;
  onUpdated?: (moment: Moment) => void;
};

export function MomentCard({ moment, onDeleted, onUpdated }: Props) {
  const modal = useConfirm();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const router = useRouter();
  const [expanded, setExpanded] = useState(false);
  const [canExpand, setCanExpand] = useState(false);
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [localMoment, setLocalMoment] = useState<Moment>(moment);
  const [liveState, setLiveState] = useState({
    liked: moment.liked ?? false,
    likeCount: moment.likeCount ?? 0,
    commentCount: moment.commentCount
  });
  const textRef = useRef<HTMLDivElement>(null);
  const textId = useId();
  const expandRef = useRef<HTMLButtonElement>(null);
  const activeMoment = localMoment.id === moment.id && Date.parse(localMoment.updatedAt) >= Date.parse(moment.updatedAt) ? localMoment : moment;
  const { interleavedBlocks, trailingImages, hasInterleavedImages } = splitTrailingImages(activeMoment.blocks);
  const displayMedia = trailingImages.length > 0 ? [...trailingImages, ...activeMoment.media] : activeMoment.media;
  const hasBodyContent = interleavedBlocks.length > 0 || (activeMoment.text ? splitMomentParagraphs(activeMoment.text).length > 0 : false);
  const currentMoment: Moment = { ...activeMoment, ...liveState };
  const canEdit = activeMoment.canEdit ?? activeMoment.canDelete;

  useEffect(() => {
    setLocalMoment(moment);
    setLiveState({
      liked: moment.liked ?? false,
      likeCount: moment.likeCount ?? 0,
      commentCount: moment.commentCount
    });
  }, [moment]);

  const applyReactionPatch = (patch: MomentReactionPatch) => {
    setLiveState((current) => ({ ...current, ...patch }));
  };

  const handleUpdated = (updated: Moment) => {
    setLocalMoment(updated);
    setLiveState({
      liked: updated.liked ?? false,
      likeCount: updated.likeCount ?? 0,
      commentCount: updated.commentCount
    });
    onUpdated?.(updated);
  };

  useLayoutEffect(() => {
    setExpanded(readExpandedMomentIds().includes(activeMoment.id));
  }, [activeMoment.id]);

  useLayoutEffect(() => {
    const element = textRef.current;
    if (!element) {
      setCanExpand(false);
      return;
    }
    const measure = () => {
      const style = getComputedStyle(element);
      const lineHeight = parseFloat(style.lineHeight);
      const previewLines = parseInt(style.getPropertyValue('--moment-preview-lines'), 10) || 10;
      const previewCap = hasInterleavedImages ? Math.max(lineHeight * previewLines, 448) : lineHeight * previewLines;
      setCanExpand(element.scrollHeight > previewCap + 2);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [activeMoment.id, activeMoment.text, activeMoment.blocks, hasInterleavedImages]);

  const collapse = useCallback(() => {
    setExpanded(false);
    setMomentExpanded(activeMoment.id, false);
    const card = textRef.current?.closest('.moment-card');
    const scroller = card?.closest('[data-moment-list]');
    requestAnimationFrame(() => {
      expandRef.current?.focus({ preventScroll: true });
      if (card && scroller && card.getBoundingClientRect().top < scroller.getBoundingClientRect().top) {
        card.scrollIntoView({ block: 'start' });
      }
    });
  }, [activeMoment.id]);

  const focusCollapse = useMomentCollapse(textRef, canExpand && expanded, collapse);
  const showMore = canExpand && !expanded;
  const expand = (event: MouseEvent<HTMLElement>) => {
    focusCollapse.current = event.detail === 0;
    setExpanded(true);
    setMomentExpanded(activeMoment.id, true);
  };

  useEffect(() => {
    if (!copied) return undefined;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const share = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/moments/${activeMoment.id}`);
      setCopied(true);
    } catch {
      setError('复制失败，请进入详情后手动复制链接');
    }
  };

  const remember = (event: MouseEvent<HTMLElement>) => {
    if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) rememberMomentListScroll(event.currentTarget);
  };
  const previewComments = activeMoment.comments || [];

  const remove = () => {
    if (deleting) return;
    modal.confirm({
      title: '删除整条星语？',
      content: '正文、媒体、语音和全部评论都会被永久删除。',
      okText: '删除星语',
      cancelText: '取消',
      async onOk() {
        setDeleting(true);
        setError('');
        try {
          await deleteMoment(moment);
          onDeleted(moment.id);
        } catch (deleteError) {
          setError(deleteError instanceof Error ? deleteError.message : '删除失败，请重试');
          setDeleting(false);
        }
      }
    });
  };

  const menuItems: DropdownItem[] = [
    ...(canEdit
      ? [{
          key: 'edit',
          icon: <Icon name="edit" size="sm" />,
          label: '编辑',
          disabled: deleting,
          onClick: () => setEditing(true)
        }]
      : []),
    ...(activeMoment.canDelete
      ? [{
          key: 'delete',
          danger: true,
          icon: deleting ? <LoadingOutlined /> : <DeleteOutlined />,
          label: '删除',
          disabled: deleting,
          onClick: () => void remove()
        }]
      : [])
  ];

  return (
    <Card padding="none" bodyWrap={false} id={`moment-${activeMoment.id}`} className={`moment-card${displayMedia.length > 0 ? ' has-media' : ''}`}>
      <header className="moment-card-head">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <MomentAvatar author={activeMoment.author} size={30} />
          <div className="moment-card-who">
            <Link href={createProfileHref(activeMoment.author.userId, { returnTo: '/moments' })} title={`@${activeMoment.author.userId}`} className="moment-card-author truncate font-semibold text-foreground hover:text-primary">
              {activeMoment.author.name}
            </Link>
            <div className="moment-card-byline">
              <Link href={`/moments/${activeMoment.id}`} title="查看详情" onClick={remember}>
                <time dateTime={activeMoment.createdAt}>{formatMomentTime(activeMoment.createdAt)}</time>
              </Link>
              {activeMoment.isEdited ? <span>已编辑</span> : null}
              {activeMoment.location ? <span className="moment-card-place" title={activeMoment.location.label}><EnvironmentOutlined />{activeMoment.location.label}</span> : null}
            </div>
          </div>
        </div>
        {menuItems.length > 0 && (
          <Dropdown items={menuItems} trigger={['click']} placement="bottomRight">
            <Button variant="ghost" iconOnly type="button" aria-label="管理这条星语"><MoreOutlined /></Button>
          </Dropdown>
        )}
      </header>

      <div className="moment-entry-content" onClick={(event) => {
        const target = event.target as HTMLElement;
        if (!event.currentTarget.contains(target) || target.closest('a, button, input, textarea, video, audio, [role="menuitem"]')) return;
        if (window.getSelection()?.toString()) return;
        if (showMore && !target.closest('.moment-card-comments')) {
          expand(event);
          return;
        }
        rememberMomentListScroll(event.currentTarget);
        router.push(`/moments/${activeMoment.id}`);
      }}>
        {hasBodyContent && (
          <div className="moment-post-copy">
            <div ref={textRef} id={textId} className={`moment-card-text${!expanded ? ' is-collapsed' : ''}${hasInterleavedImages ? ' has-inline-images' : ''}${showMore ? ' has-overflow' : ''}`}>
              <MomentBody text={activeMoment.text} blocks={interleavedBlocks} />
            </div>
            {showMore && (
              <Button ref={expandRef} variant="ghost" size="sm" aria-expanded={false} aria-controls={textId} onClick={expand}>
                查看更多<Icon name="down" size="sm" />
              </Button>
            )}
          </div>
        )}
        <MomentMediaView media={displayMedia} />
        <MomentAttachments attachments={activeMoment.attachments} />
        {activeMoment.voice && <div className="moment-card-voice"><MomentVoicePlayer voice={activeMoment.voice} /></div>}

        <MomentActions key={activeMoment.id} moment={currentMoment} appearance="journal" onChange={applyReactionPatch} share={{ copied, onShare: () => void share() }} />
        {previewComments.length > 0 && (
          <div className="moment-card-comments" aria-label="最新评论">
            {previewComments.map((comment) => (
              <p key={comment.id} className="moment-card-comment">
                <strong>{comment.author.name}</strong>
                {comment.replyTo ? <> 回复 <strong>{comment.replyTo.name}</strong></> : null}
                <span>：{comment.text}</span>
              </p>
            ))}
            {liveState.commentCount > previewComments.length && <span className="moment-card-comments-more">查看全部 {liveState.commentCount} 条评论</span>}
          </div>
        )}
        {error && <p className="moment-inline-error" role="alert">{error}</p>}
      </div>
      {canEdit && (
        <MomentComposer
          appearance="journal"
          open={editing}
          moment={currentMoment}
          onClose={() => setEditing(false)}
          onPublished={handleUpdated}
        />
      )}
    </Card>
  );
}
