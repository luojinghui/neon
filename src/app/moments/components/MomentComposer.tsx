'use client';

import { message } from '@/components/ui/message';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import {
  AudioOutlined,
  RetweetOutlined,
  DeleteOutlined,
  EnvironmentOutlined,
  LoadingOutlined,
  PictureOutlined,
  StopOutlined,
  VideoCameraOutlined
} from '@ant-design/icons';
import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { createMoment, importMomentImage, updateMoment } from '../client';
import {
  buildMomentSubmission,
  countDraftInlineImages,
  countDraftTextLength,
  createDraftBlocksFromMoment,
  createEmptyDraftBlocks,
  insertSegmentsIntoBlocks,
  MAX_MOMENT_INLINE_IMAGES,
  MAX_MOMENT_TEXT_LENGTH,
  removeImageBlock,
  type DraftBlock
} from '../blockDraft';
import { formatVoiceDuration } from '../format';
import { parseMomentClipboard, type ParsedPasteSegment } from '../pasteParser';
import type { Moment, MomentLocation, Quote, MomentVoice } from '../types';
import { MomentBlockEditor } from './MomentBlockEditor';
import { MomentVoicePlayer } from './MomentVoice';
import { locationName } from '../locations';
import { LocationPicker } from './MomentLocation';
import { QuotePicker, QuoteSummary, summarize } from './MomentQuote';
import { MomentBody } from './MomentBody';
import { MomentTail } from './MomentTail';
import { useConfirm } from '@/components/ui/confirm';
import type { ContentBlock } from '../blockDraft';

const REMOTE_IMPORT_CONCURRENCY = 4;

type Props = {
  appearance?: 'journal';
  open: boolean;
  moment?: Moment | null;
  initialQuote?: Moment | null;
  onClose: () => void;
  onPublished: (moment: Moment) => void;
};

function useObjectUrl(file: File | null) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!file) {
      setUrl('');
      return;
    }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}

export function MomentComposer({ open, initialQuote, moment: editingMoment = null, onClose, onPublished, appearance }: Props) {
  const isEditing = Boolean(editingMoment);
  const [blocks, setBlocks] = useState<DraftBlock[]>(() => createEmptyDraftBlocks());
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteId, setQuoteId] = useState('');
  const [panel, setPanel] = useState<'quote' | 'place' | 'preview' | null>(null);
  const [voiceLast, setVoiceLast] = useState(false);
  const confirm = useConfirm();
  const mixedRef = useRef<HTMLInputElement>(null);
  const appendTarget = useRef('');
  const [existingVoice, setExistingVoice] = useState<MomentVoice | null>(null);
  const [voice, setVoice] = useState<File | null>(null);
  const [voiceDurationMs, setVoiceDurationMs] = useState(0);
  const [location, setLocation] = useState<MomentLocation | null>(null);
  const [recording, setRecording] = useState(false);
  const [requestingMicrophone, setRequestingMicrophone] = useState(false);
  const [recordingMs, setRecordingMs] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const [pendingFocus, setPendingFocus] = useState<{ blockId: string; caret: number } | null>(null);
  const dragDepthRef = useRef(0);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recordingStartedAtRef = useRef(0);
  const recordingRequestIdRef = useRef(0);
  const requestingMicrophoneRef = useRef(false);
  const activeCursorRef = useRef<{ blockId: string; start: number; end: number }>({ blockId: blocks[0].id, start: 0, end: 0 });
  const importControllersRef = useRef<Map<string, AbortController>>(new Map());
  const previewUrlsRef = useRef<Set<string>>(new Set());
  const sessionIdRef = useRef(0);
  const voiceUrl = useObjectUrl(voice);

  const trackPreviewUrl = useCallback((file: File) => {
    const url = URL.createObjectURL(file);
    previewUrlsRef.current.add(url);
    return url;
  }, []);

  const revokePreviewUrl = useCallback((url?: string) => {
    if (!url) return;
    if (previewUrlsRef.current.has(url)) {
      URL.revokeObjectURL(url);
      previewUrlsRef.current.delete(url);
    }
  }, []);

  const cancelAllImports = useCallback(() => {
    importControllersRef.current.forEach((controller) => controller.abort());
    importControllersRef.current.clear();
  }, []);

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };

  const reset = useCallback(() => {
    sessionIdRef.current += 1;
    cancelAllImports();
    previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    previewUrlsRef.current.clear();
    const initial = createEmptyDraftBlocks();
    setBlocks(initial);
    activeCursorRef.current = { blockId: initial[0].id, start: 0, end: 0 };
    setPendingFocus(null);
    setExistingVoice(null);
    setVoice(null);
    setVoiceDurationMs(0);
    setLocation(null);
    setQuote(null);
    setQuoteId('');
    setVoiceLast(false);
    setRecording(false);
    setRequestingMicrophone(false);
    requestingMicrophoneRef.current = false;
    setRecordingMs(0);
    setError('');
    dragDepthRef.current = 0;
    setDragging(false);
    if (imageInputRef.current) imageInputRef.current.value = '';
    if (videoInputRef.current) videoInputRef.current.value = '';
  }, [cancelAllImports]);

  // Hydrate composer state whenever opened in edit mode (or reset for fresh compose).
  useEffect(() => {
    if (!open) return;
    setPanel(null);
    if (!editingMoment) {
      if (initialQuote) {
        const original = summarize(initialQuote);
        setQuote(original);
        setQuoteId(original.id);
      }
      return;
    }
    sessionIdRef.current += 1;
    cancelAllImports();
    previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    previewUrlsRef.current.clear();
    setError('');
    setDragging(false);
    dragDepthRef.current = 0;
    setVoice(null);
    setVoiceDurationMs(0);
    setQuote(editingMoment.quote || null);
    setQuoteId(editingMoment.quoteId || '');
    setVoiceLast(!!editingMoment.voiceLast);
    const hydrated = createDraftBlocksFromMoment(editingMoment);
    setBlocks(hydrated);
    const firstText = hydrated.find((b) => b.type === 'text');
    const caret = firstText && firstText.type === 'text' ? firstText.text.length : 0;
    activeCursorRef.current = { blockId: firstText?.id || hydrated[0].id, start: caret, end: caret };
    setPendingFocus({ blockId: firstText?.id || hydrated[0].id, caret });
    setExistingVoice(editingMoment.voice || null);
    setLocation(editingMoment.location || null);
  }, [open, editingMoment, initialQuote, cancelAllImports]);

  useEffect(
    () => () => {
      cancelAllImports();
      previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      previewUrlsRef.current.clear();
    },
    [cancelAllImports]
  );

  const fetchOneRemoteImage = useCallback(
    async (blockId: string, url: string, sessionId: number) => {
      const controller = new AbortController();
      importControllersRef.current.set(blockId, controller);
      try {
        const file = await importMomentImage(url, controller.signal);
        if (sessionId !== sessionIdRef.current || controller.signal.aborted) return;
        const previewUrl = trackPreviewUrl(file);
        setBlocks((current) =>
          current.map((block) => {
            if (block.id !== blockId || block.type !== 'image') return block;
            return { ...block, status: 'ready', file, previewUrl, errorMessage: undefined };
          })
        );
      } catch (importError) {
        if (sessionId !== sessionIdRef.current || controller.signal.aborted) return;
        const message = importError instanceof Error ? importError.message : '图片拉取失败，请手动替换';
        setBlocks((current) =>
          current.map((block) =>
            block.id === blockId && block.type === 'image' ? { ...block, status: 'error', errorMessage: message } : block
          )
        );
      } finally {
        if (importControllersRef.current.get(blockId) === controller) {
          importControllersRef.current.delete(blockId);
        }
      }
    },
    [trackPreviewUrl]
  );

  const runRemoteImports = useCallback(
    (items: { id: string; url: string }[]) => {
      if (!items.length) return;
      const sessionId = sessionIdRef.current;
      let cursor = 0;
      const workerCount = Math.min(REMOTE_IMPORT_CONCURRENCY, items.length);
      for (let i = 0; i < workerCount; i += 1) {
        void (async () => {
          while (cursor < items.length && sessionId === sessionIdRef.current) {
            const next = items[cursor];
            cursor += 1;
            await fetchOneRemoteImage(next.id, next.url, sessionId);
          }
        })();
      }
    },
    [fetchOneRemoteImage]
  );

  const insertSegments = useCallback(
    (blockId: string, start: number, end: number, segments: ParsedPasteSegment[]) => {
      if (!segments.length) return;
      const result = insertSegmentsIntoBlocks(blocks, blockId, start, end, segments, { createPreviewUrl: trackPreviewUrl });
      if (result.overflowImageCount) {
        message.warning(`最多添加 ${MAX_MOMENT_INLINE_IMAGES} 张图片，已忽略超出的图片`);
        if (result.overflowImageCount === segments.length) return;
      } else if (
        countDraftInlineImages(blocks) < MAX_MOMENT_INLINE_IMAGES &&
        countDraftInlineImages(result.blocks) === MAX_MOMENT_INLINE_IMAGES
      ) {
        message.info(`已达到 ${MAX_MOMENT_INLINE_IMAGES} 张图片上限`);
      }
      setBlocks(result.blocks);
      activeCursorRef.current = { blockId: result.focusBlockId, start: result.focusCaret, end: result.focusCaret };
      setPendingFocus({ blockId: result.focusBlockId, caret: result.focusCaret });
      setError('');
      if (result.pendingRemoteIds.length) runRemoteImports(result.pendingRemoteIds);
    },
    [blocks, runRemoteImports, trackPreviewUrl]
  );

  const totalVideoCount = blocks.filter((b) => b.type === 'image' && b.video).length;
  const maxVideos = 9 - (editingMoment?.attachments?.length || 0);
  const addFiles = (files: FileList | File[] | null, after?: string) => {
    const list = Array.from(files || []);
    if (!list.length) return;
    if (
      list.some(
        (file) =>
          !['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm', 'video/quicktime'].includes(
            file.type
          )
      )
    ) {
      setError('请选择支持的图片或视频');
      return;
    }
    if (totalVideoCount + list.filter((file) => file.type.startsWith('video/')).length > maxVideos) {
      setError('每条星语最多添加 9 个视频或附件');
      return;
    }
    const { blockId, start, end } = after ? { blockId: after, start: 0, end: 0 } : activeCursorRef.current;
    insertSegments(
      blockId,
      start,
      end,
      list.map((file) => ({ type: file.type.startsWith('video/') ? 'video-file' : 'image-file', file, alt: '' }))
    );
  };

  const handleRemoveImage = (id: string) => {
    importControllersRef.current.get(id)?.abort();
    importControllersRef.current.delete(id);
    const result = removeImageBlock(blocks, id);
    revokePreviewUrl(result.removed?.previewUrl);
    setBlocks(result.blocks);
    activeCursorRef.current = { blockId: result.focusBlockId, start: result.focusCaret, end: result.focusCaret };
    setError('');
  };

  const handleRetryImage = useCallback(
    (imageBlockId: string) => {
      const target = blocks.find((block) => block.id === imageBlockId && block.type === 'image');
      if (!target || target.type !== 'image' || !target.sourceUrl) return;
      const sessionId = sessionIdRef.current;
      setBlocks((current) =>
        current.map((block) =>
          block.id === imageBlockId && block.type === 'image' ? { ...block, status: 'loading', errorMessage: undefined } : block
        )
      );
      void fetchOneRemoteImage(imageBlockId, target.sourceUrl, sessionId);
    },
    [blocks, fetchOneRemoteImage]
  );

  const handleReplaceImage = useCallback(
    (imageBlockId: string, file: File) => {
      if (!file.type.startsWith('image/')) {
        setError('仅支持 JPG/PNG/WebP/GIF 图片');
        return;
      }
      importControllersRef.current.get(imageBlockId)?.abort();
      importControllersRef.current.delete(imageBlockId);
      const previewUrl = trackPreviewUrl(file);
      const previous = blocks.find((b) => b.id === imageBlockId);
      if (previous?.type === 'image') revokePreviewUrl(previous.previewUrl);
      setBlocks((current) =>
        current.map((block) => {
          if (block.id !== imageBlockId || block.type !== 'image') return block;
          return { ...block, status: 'ready', existingId: undefined, file, previewUrl, errorMessage: undefined };
        })
      );
      setError('');
    },
    [blocks, revokePreviewUrl, trackPreviewUrl]
  );

  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - recordingStartedAtRef.current;
      setRecordingMs(elapsed);
      if (elapsed >= 5 * 60_000 && recorderRef.current?.state === 'recording') recorderRef.current.stop();
    }, 250);
    return () => window.clearInterval(timer);
  }, [recording]);

  useEffect(
    () => () => {
      recordingRequestIdRef.current += 1;
      if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
      stopStream();
    },
    []
  );

  useEffect(() => {
    if (open) return;
    recordingRequestIdRef.current += 1;
    requestingMicrophoneRef.current = false;
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    stopStream();
    setRecording(false);
    setRequestingMicrophone(false);
  }, [open]);

  const close = () => {
    if (saving) return;
    recordingRequestIdRef.current += 1;
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    stopStream();
    if (isEditing) reset();
    setPanel(null);
    onClose();
  };

  const hasFiles = (event: DragEvent<HTMLElement>) => Array.from(event.dataTransfer?.types || []).includes('Files');
  const endDrag = () => {
    dragDepthRef.current = 0;
    setDragging(false);
  };

  const startRecording = async () => {
    if (saving || requestingMicrophoneRef.current) return;
    if (recording) {
      if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('当前浏览器不支持语音录制');
      return;
    }
    setError('');
    setRequestingMicrophone(true);
    requestingMicrophoneRef.current = true;
    const requestId = ++recordingRequestIdRef.current;
    let requestedStream: MediaStream | null = null;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      requestedStream = stream;
      if (requestId !== recordingRequestIdRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const candidates = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'];
      const mimeType = candidates.find((candidate) => MediaRecorder.isTypeSupported(candidate)) || '';
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks: Blob[] = [];
      let failed = false;
      streamRef.current = stream;
      recorderRef.current = recorder;
      const startedAt = Date.now();
      recordingStartedAtRef.current = startedAt;
      setRecordingMs(0);
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      recorder.onerror = () => {
        failed = true;
        stream.getTracks().forEach((track) => track.stop());
        if (requestId === recordingRequestIdRef.current) {
          setRecording(false);
          setError('录音失败，请重试');
        }
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        if (streamRef.current === stream) streamRef.current = null;
        if (recorderRef.current === recorder) recorderRef.current = null;
        if (requestId !== recordingRequestIdRef.current) return;
        const duration = Math.max(0, Date.now() - startedAt);
        const type = recorder.mimeType || chunks[0]?.type || 'audio/webm';
        if (!failed && chunks.length > 0) {
          const extension = type.startsWith('audio/mp4') ? 'm4a' : 'webm';
          const blob = new Blob(chunks, { type });
          setExistingVoice(null);
          setVoice(new File([blob], `voice-${Date.now()}.${extension}`, { type }));
          setVoiceDurationMs(duration);
          setVoiceLast(true);
        }
        setRecording(false);
        setRecordingMs(0);
      };
      recorder.start(250);
      setRecording(true);
    } catch (recordError) {
      requestedStream?.getTracks().forEach((track) => track.stop());
      if (requestId !== recordingRequestIdRef.current) return;
      recorderRef.current = null;
      streamRef.current = null;
      setRecording(false);
      setError(
        recordError instanceof DOMException && recordError.name === 'NotAllowedError'
          ? '需要允许麦克风权限才能录制语音'
          : '暂时无法使用麦克风'
      );
    } finally {
      if (requestId === recordingRequestIdRef.current) {
        requestingMicrophoneRef.current = false;
        setRequestingMicrophone(false);
      }
    }
  };

  const loadingImageCount = blocks.filter((block) => block.type === 'image' && block.status === 'loading').length;
  const failedImageCount = blocks.filter((block) => block.type === 'image' && block.status === 'error').length;
  const imageCount = countDraftInlineImages(blocks);
  const textLength = countDraftTextLength(blocks);
  const atTextLimit = textLength === MAX_MOMENT_TEXT_LENGTH;
  useEffect(() => {
    if (open && atTextLimit) return message.info('已达到 10 万字上限');
  }, [open, atTextLimit]);

  const activeVoice = voice && voiceUrl ? { url: voiceUrl, durationMs: voiceDurationMs } : existingVoice;

  const valid =
    !!(textLength || imageCount || totalVideoCount || activeVoice || editingMoment?.attachments?.length || quoteId) &&
    textLength <= MAX_MOMENT_TEXT_LENGTH &&
    !failedImageCount;
  const hasDraft = !!(textLength || imageCount || totalVideoCount || activeVoice || location || quoteId);
  const alert =
    textLength > MAX_MOMENT_TEXT_LENGTH
      ? `最多 10 万字，请删减 ${textLength - MAX_MOMENT_TEXT_LENGTH} 字`
      : failedImageCount
        ? `${failedImageCount} 张图片转存失败，请替换或移除`
        : error;
  const locationChip = location && (
    <div className="flex items-center justify-between gap-2">
      <Button variant="ghost" data-ui-surface onClick={() => setPanel('place')}>
        <span className="star-place">
          <EnvironmentOutlined />
          {locationName(location)}
        </span>
      </Button>
      <Button variant="ghost" size="sm" icon={<Icon name="close" />} aria-label="移除位置" onClick={() => setLocation(null)} />
    </div>
  );
  const clear = () =>
    confirm.confirm({ title: '清空草稿？', content: '已添加的文字、媒体、位置和引用都会移除。', okText: '清空', onOk: reset });
  const submit = async () => {
    if (saving || recording || requestingMicrophone || loadingImageCount > 0) return;
    if (failedImageCount > 0) {
      setError('还有未能拉取的图片，请先替换或移除后再提交');
      return;
    }
    if (textLength > MAX_MOMENT_TEXT_LENGTH) {
      setError(`星语文字不能超过 ${MAX_MOMENT_TEXT_LENGTH} 个字符`);
      return;
    }
    const submission = buildMomentSubmission(blocks);
    const hasExistingAttachments = Boolean(editingMoment?.attachments?.length);
    if (!submission.text && imageCount === 0 && totalVideoCount === 0 && !activeVoice && !hasExistingAttachments && !quoteId) {
      setError('写点文字，或添加图片、视频、语音后再提交');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const saved = editingMoment
        ? await updateMoment(editingMoment, {
            text: submission.text,
            blocks: submission.blocks || [],
            inlineImages: submission.inlineImages,
            media: [],
            quoteId,
            voiceLast,
            keepMediaIds: [],
            voice,
            removeVoice: Boolean(editingMoment.voice && !existingVoice && !voice),
            voiceDurationMs,
            location
          })
        : await createMoment({
            text: submission.text,
            blocks: submission.blocks,
            inlineImages: submission.inlineImages,
            media: [],
            quoteId,
            voiceLast,
            voice,
            voiceDurationMs,
            location
          });
      reset();
      onPublished(saved);
      onClose();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : isEditing ? '保存失败，请重试' : '发布失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onCancel={close}
      footer={null}
      centered
      destroyOnHidden
      width={680}
      title={null}
      closable={false}
      aria-labelledby="moment-composer-heading"
      mask={{ closable: !saving }}
      keyboard={!saving}
      styles={{ container: { padding: 0, overflow: 'hidden' }, body: { padding: 0 } }}
      rootClassName={appearance === 'journal' ? 'moment-sheet moment-journal-composer' : 'moment-sheet'}
    >
      <div
        className="moment-composer"
        data-dragging={dragging || undefined}
        onDragEnter={(event) => {
          if (!hasFiles(event) || saving) return;
          event.preventDefault();
          dragDepthRef.current += 1;
          setDragging(true);
        }}
        onDragOver={(event) => {
          if (!hasFiles(event) || saving) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
        }}
        onDragLeave={(event) => {
          if (!hasFiles(event)) return;
          dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
          if (!dragDepthRef.current) setDragging(false);
        }}
        onDrop={(event) => {
          if (!hasFiles(event)) return;
          event.preventDefault();
          endDrag();
          addFiles(event.dataTransfer.files);
        }}
        onPaste={(event) => {
          if (panel) return;
          const parsed = parseMomentClipboard(event.clipboardData);
          if (!parsed.segments.length || (!parsed.hasHtml && !parsed.hasImages)) return;
          event.preventDefault();
          const { blockId, start, end } = activeCursorRef.current;
          insertSegments(blockId, start, end, parsed.segments);
        }}
      >
        {dragging && (
          <div className="moment-drop-hint" aria-hidden="true">
            <PictureOutlined />
            <span>松开以插入图片或视频</span>
          </div>
        )}
        <header className="moment-composer-head">
          <div className="flex items-center">
            <Button variant="ghost" type="button" onClick={close} disabled={saving}>
              取消
            </Button>
            {hasDraft && (
              <Button
                variant="ghost"
                size="sm"
                aria-label="清空草稿"
                title="清空草稿"
                icon={<Icon name="trash" />}
                disabled={saving || recording || requestingMicrophone}
                onClick={clear}
              />
            )}
          </div>
          <h2 id="moment-composer-heading">{isEditing ? '编辑星语' : '发布星语'}</h2>
          <div className="flex items-center justify-end gap-1">
            {hasDraft && (
              <Button
                variant="ghost"
                size="sm"
                aria-label="预览"
                title="预览"
                icon={<Icon name="eye" />}
                disabled={!valid || saving || recording || loadingImageCount > 0}
                onClick={() => setPanel('preview')}
              />
            )}
            <Button
              variant="primary"
              type="button"
              onClick={() => void submit()}
              disabled={!valid || saving || recording || requestingMicrophone || loadingImageCount > 0}
            >
              {(saving || loadingImageCount > 0) && <LoadingOutlined />}
              {saving ? (isEditing ? '保存中' : '发布中') : loadingImageCount > 0 ? '转存中' : isEditing ? '保存' : '发布'}
            </Button>
          </div>
        </header>

        <div className="moment-composer-body">
          <div className="star-draft chat-scrollbar">
            <MomentBlockEditor
              onAppend={(id) => {
                appendTarget.current = id;
                mixedRef.current?.click();
              }}
              blocks={blocks}
              disabled={saving}
              pendingFocus={pendingFocus}
              onPendingFocusHandled={() => setPendingFocus(null)}
              onActiveTextChange={(blockId, start, end) => {
                activeCursorRef.current = { blockId, start, end };
              }}
              onTextChange={(blockId, nextText) => {
                setBlocks((current) =>
                  current.map((block) => (block.id === blockId && block.type === 'text' ? { ...block, text: nextText } : block))
                );
              }}
              onInsertSegments={insertSegments}
              onRemoveImage={handleRemoveImage}
              onRetryImage={handleRetryImage}
              onReplaceImage={handleReplaceImage}
            />

            {voiceLast && locationChip}
            {activeVoice && !recording && !requestingMicrophone && (
              <div className="moment-voice-draft">
                <MomentVoicePlayer voice={activeVoice} />
                <Button
                  variant="ghost"
                  iconOnly
                  type="button"
                  className="moment-voice-remove"
                  onClick={() => {
                    setVoice(null);
                    setExistingVoice(null);
                    setVoiceDurationMs(0);
                  }}
                  disabled={saving}
                  aria-label="删除语音"
                >
                  <DeleteOutlined />
                </Button>
              </div>
            )}

            {recording && (
              <div className="moment-recording" aria-live="polite">
                <span className="moment-recording-dot" />
                <span>正在录音</span>
                <span className="font-mono">{formatVoiceDuration(recordingMs)}</span>
                <Button
                  variant="ghost"
                  type="button"
                  onClick={() => {
                    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
                  }}
                >
                  <StopOutlined />
                  完成
                </Button>
              </div>
            )}

            {!voiceLast && locationChip}
            {quoteId && (
              <div className="star-quote">
                <div className="flex items-center gap-1 px-2 text-caption text-foreground-secondary">
                  <RetweetOutlined />
                  引用星语
                  <Button className="ml-auto" size="sm" variant="ghost" onClick={() => setPanel('quote')}>
                    更换
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Icon name="close" />}
                    aria-label="移除引用"
                    onClick={() => {
                      setQuote(null);
                      setQuoteId('');
                    }}
                  />
                </div>
                {quote ? <QuoteSummary quote={quote} compact /> : <span className="p-3">原帖已删除</span>}
              </div>
            )}
          </div>
          <input
            ref={mixedRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
            multiple
            hidden
            onChange={(e) => {
              addFiles(e.target.files, appendTarget.current);
              e.target.value = '';
            }}
          />
          <input
            ref={imageInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            multiple
            hidden
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <input
            ref={videoInputRef}
            type="file"
            accept="video/mp4,video/webm,video/quicktime"
            multiple
            hidden
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = '';
            }}
          />
          {panel === 'place' && (
            <LocationPicker
              onClose={() => setPanel(null)}
              onPick={(value) => {
                setLocation(value);
                if (value) setVoiceLast(false);
                setPanel(null);
              }}
            />
          )}
          {panel === 'quote' && (
            <QuotePicker
              exclude={editingMoment?.id}
              selected={quoteId}
              onClose={() => setPanel(null)}
              onPick={(q) => {
                setQuote(q);
                setQuoteId(q.id);
                setPanel(null);
              }}
            />
          )}
          {panel === 'preview' && (
            <Modal open title="发布预览" footer={null} onCancel={() => setPanel(null)}>
              <div className="star-preview">
                <MomentBody
                  content={blocks.flatMap<ContentBlock>((b) =>
                    b.type === 'text'
                      ? [b]
                      : b.previewUrl
                        ? [
                            {
                              type: b.video ? 'video' : 'image',
                              id: b.id,
                              url: b.previewUrl,
                              mimeType: b.file?.type || '',
                              size: b.file?.size || 0,
                              name: b.alt
                            }
                          ]
                        : []
                  )}
                />
                <MomentTail moment={{ location, voiceLast, voice: activeVoice, quote, quoteId }} />
              </div>
            </Modal>
          )}

          <div className="moment-composer-bar">
            <div className="moment-composer-tools">
              <Button
                variant="ghost"
                size="sm"
                type="button"
                aria-label="插入图片"
                onClick={() => {
                  if (imageCount >= MAX_MOMENT_INLINE_IMAGES) message.warning(`最多添加 ${MAX_MOMENT_INLINE_IMAGES} 张图片`);
                  else imageInputRef.current?.click();
                }}
                disabled={saving}
              >
                <PictureOutlined />
                <span>图片</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                type="button"
                aria-label="添加视频"
                onClick={() => {
                  if (totalVideoCount >= maxVideos) message.warning('最多添加 9 个视频或附件');
                  else videoInputRef.current?.click();
                }}
                disabled={saving}
              >
                <VideoCameraOutlined />
                <span>视频</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                type="button"
                aria-label={requestingMicrophone ? '等待麦克风' : recording ? '停止录音' : activeVoice ? '重新录音' : '录制语音'}
                onClick={() => void startRecording()}
                disabled={requestingMicrophone || saving}
                aria-pressed={recording || !!activeVoice}
              >
                {requestingMicrophone ? <LoadingOutlined /> : <AudioOutlined />}
                <span>{requestingMicrophone ? '等待麦克风' : recording ? '停止录音' : activeVoice ? '重新录音' : '语音'}</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                aria-label="选择位置"
                onClick={() => setPanel('place')}
                aria-pressed={!!location}
                disabled={saving}
              >
                <EnvironmentOutlined />
                <span>位置</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                aria-label="引用星语"
                onClick={() => setPanel('quote')}
                aria-pressed={!!quoteId}
                disabled={saving}
              >
                <RetweetOutlined />
                <span>引用</span>
              </Button>
            </div>
          </div>
          {alert && (
            <p className="moment-inline-error" role="alert">
              {alert}
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
}
