const fs = require('fs');
const path = require('path');
const { randomBytes } = require('crypto');
const { runFileExclusive, writeFileAtomic } = require('../storage/filePersistence');

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ID_PATTERN = /^[A-Za-z0-9_-]{16}$/;
const UPLOAD_PATTERN = /^\/uploads\/moments\/([A-Za-z0-9_-]{16}-[A-Za-z0-9_-]{8}\.(?:jpg|png|webp|gif|mp4|webm|mov|m4a|mp3|ogg|wav|aac))$/;
const ATTACHMENT_URL_PATTERN = /^\/api\/moments\/([A-Za-z0-9_-]{16})\/attachments\/([A-Za-z0-9_-]{16})$/;
const MAX_TEXT_LENGTH = 10000;
const MAX_COMMENT_LENGTH = 500;
const MAX_MEDIA_ITEMS = 9;
const MAX_INLINE_IMAGES = 30;
const { MAX_UPLOAD_BYTES: MAX_ATTACHMENT_BYTES, UPLOAD_LIMIT_MESSAGE } = require('../../lib/uploadLimits');

const MIME_TYPES = new Map([
  ['image/jpeg', { extension: 'jpg', kind: 'image' }],
  ['image/png', { extension: 'png', kind: 'image' }],
  ['image/webp', { extension: 'webp', kind: 'image' }],
  ['image/gif', { extension: 'gif', kind: 'image' }],
  ['video/mp4', { extension: 'mp4', kind: 'video' }],
  ['video/webm', { extension: 'webm', kind: 'video' }],
  ['video/quicktime', { extension: 'mov', kind: 'video' }],
  ['audio/webm', { extension: 'webm', kind: 'audio' }],
  ['audio/mp4', { extension: 'm4a', kind: 'audio' }],
  ['audio/x-m4a', { extension: 'm4a', kind: 'audio' }],
  ['audio/mpeg', { extension: 'mp3', kind: 'audio' }],
  ['audio/ogg', { extension: 'ogg', kind: 'audio' }],
  ['audio/wav', { extension: 'wav', kind: 'audio' }],
  ['audio/aac', { extension: 'aac', kind: 'audio' }]
]);

class MomentRepositoryError extends Error {
  constructor(message, code) {
    super(message);
    this.name = 'MomentRepositoryError';
    this.code = code;
  }
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

class MomentRepository {
  constructor(options = {}) {
    this.dataFile = options.dataFile || process.env.MOMENT_DATA_FILE || path.join(process.cwd(), '.data', 'moments.json');
    this.uploadDirectory = options.uploadDirectory || process.env.MOMENT_UPLOAD_DIRECTORY || path.join(process.cwd(), 'public', 'uploads', 'moments');
    this.now = options.now || (() => Date.now());
    this.moments = new Map();
    this.writeQueue = Promise.resolve();
    this.cleanupQueue = Promise.resolve();
    this.lastLoadedMtime = -1;
    this.loadError = null;
    this.load(true);
  }

  load(force = false) {
    try {
      if (!fs.existsSync(this.dataFile)) {
        if (force) {
          this.moments = new Map();
          this.lastLoadedMtime = -1;
        }
        this.loadError = null;
        return;
      }
      const mtime = fs.statSync(this.dataFile).mtimeMs;
      if (!force && mtime <= this.lastLoadedMtime) return;
      const data = JSON.parse(fs.readFileSync(this.dataFile, 'utf8'));
      if (!data || !Array.isArray(data.moments)) throw new Error('moments must be an array');
      const moments = new Map();
      for (const raw of data.moments) {
        const moment = this.normalizeStoredMoment(raw);
        if (moments.has(moment.id)) throw new Error(`duplicate moment ${moment.id}`);
        moments.set(moment.id, moment);
      }
      this.moments = moments;
      this.lastLoadedMtime = mtime;
      this.loadError = null;
    } catch (error) {
      this.loadError = error;
      console.error('Moments could not be loaded:', error.message);
    }
  }

  ensureLoaded(force = false) {
    this.load(force);
    if (this.loadError) throw new MomentRepositoryError('星河数据暂时无法读取，请稍后重试', 'MOMENT_STORAGE_UNAVAILABLE');
  }

  runMutation(task) {
    const operation = runFileExclusive(this.dataFile, async () => {
      this.ensureLoaded(true);
      return task();
    }).catch((error) => {
      if (error instanceof MomentRepositoryError) throw error;
      console.error('Moment storage operation failed:', error.message);
      throw new MomentRepositoryError('星河数据保存失败，请稍后重试', 'MOMENT_STORAGE_UNAVAILABLE');
    });
    this.writeQueue = operation.then(() => undefined, () => undefined);
    return operation;
  }

  async persistUnlocked() {
    await writeFileAtomic(this.dataFile, JSON.stringify({ version: 1, moments: [...this.moments.values()] }, null, 2));
    this.lastLoadedMtime = fs.statSync(this.dataFile).mtimeMs;
  }

  listMoments(options = {}) {
    this.ensureLoaded();
    const ownerUuid = options.ownerUuid ? this.requireUuid(options.ownerUuid) : '';
    const page = Math.max(1, Number.parseInt(options.page, 10) || 1);
    const pageSize = Math.max(1, Math.min(100, Number.parseInt(options.pageSize, 10) || 20));
    const search = String(options.search || '').trim().toLowerCase().slice(0, 100);
    const all = [...this.moments.values()]
      .filter((moment) => options.systemAuthor ? moment.systemAuthor === options.systemAuthor : !ownerUuid || moment.ownerUuid === ownerUuid)
      .filter((moment) => !search || moment.text.toLowerCase().includes(search) || moment.id.toLowerCase().includes(search) || options.matchesAuthor?.(moment.ownerUuid, moment.systemAuthor))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id.localeCompare(a.id));
    const offset = (page - 1) * pageSize;
    return {
      items: all.slice(offset, offset + pageSize).map(clone),
      total: all.length,
      page,
      pageSize,
      hasMore: offset + pageSize < all.length
    };
  }

  getMoment(idValue) {
    this.ensureLoaded();
    const id = this.requireId(idValue, '星语地址无效', 'MOMENT_ID_INVALID');
    const moment = this.moments.get(id);
    return moment ? clone(moment) : null;
  }

  async createMoment(input = {}, attachments = {}, { guidePostId } = {}) {
    const ownerUuid = this.requireUuid(input.ownerUuid);
    const hasBlocksInput = Array.isArray(input.blocks) && input.blocks.length > 0;
    const inlineImageInput = Array.isArray(attachments.inlineImages) ? attachments.inlineImages : [];
    const preparedBlocks = hasBlocksInput ? this.validateBlockDrafts(input.blocks, inlineImageInput) : null;
    const text = preparedBlocks
      ? preparedBlocks.derivedText
      : this.optionalText(input.text, MAX_TEXT_LENGTH, `星语文字不能超过 ${MAX_TEXT_LENGTH} 个字符`, 'MOMENT_TEXT_INVALID');
    const location = this.normalizeLocation(input.location);
    const mediaInput = Array.isArray(attachments.media) ? attachments.media : [];
    const fileInput = Array.isArray(attachments.files) ? attachments.files : [];
    const voiceInput = attachments.voice || null;
    if ((preparedBlocks?.videoCount || 0) + mediaInput.length + fileInput.length > MAX_MEDIA_ITEMS) throw new MomentRepositoryError(`每条星语最多上传 ${MAX_MEDIA_ITEMS} 个图片、视频或附件`, 'MOMENT_MEDIA_INVALID');
    if (!text && (!preparedBlocks || preparedBlocks.imageCount + preparedBlocks.videoCount === 0) && mediaInput.length === 0 && fileInput.length === 0 && !voiceInput && !input.quoteId) {
      throw new MomentRepositoryError('写点文字，或添加图片、视频、附件、语音后再发布', 'MOMENT_CONTENT_EMPTY');
    }

    return this.runMutation(async () => {
      const id = guidePostId ? this.requireId(guidePostId, '官方星语 ID 无效', 'MOMENT_ID_INVALID') : this.createId(this.moments);
      if (guidePostId && this.moments.has(id)) {
        const prior = this.moments.get(id);
        if (prior.systemAuthor !== 'planetguide') throw new MomentRepositoryError('星语 ID 已存在', 'MOMENT_ID_INVALID');
        return clone(prior);
      }
      const quoteId = this.validateQuote(input.quoteId, id);
      const stored = [];
      try {
        const media = [];
        const blocks = await this.writeBlocks(id, preparedBlocks, inlineImageInput, null, media, stored);
        for (const item of mediaInput) {
          const attachment = await this.writeAttachment(id, item, ['image', 'video']);
          media.push(attachment);
          stored.push(attachment.url);
        }
        const files = [];
        for (const item of fileInput) {
          const attachment = await this.writeFileAttachment(id, item);
          files.push(attachment);
          stored.push(attachment.url);
        }
        let voice = null;
        if (voiceInput) {
          voice = await this.writeAttachment(id, voiceInput, ['audio']);
          voice.durationMs = this.normalizeDuration(input.voiceDurationMs);
          stored.push(voice.url);
        }
        const now = new Date(this.now()).toISOString();
        const moment = {
          id,
          ...(guidePostId ? { systemAuthor: 'planetguide' } : {}),
          ownerUuid,
          text,
          ...(blocks.length > 0 ? { blocks } : {}),
          media,
          attachments: files,
          voice,
          location,
          quoteId,
          voiceLast: input.voiceLast === true,
          comments: [],
          likedBy: [],
          createdAt: now,
          updatedAt: now
        };
        this.moments.set(id, moment);
        try {
          await this.persistUnlocked();
        } catch (error) {
          this.moments.delete(id);
          throw error;
        }
        return clone(moment);
      } catch (error) {
        await Promise.all(stored.map((url) => this.deleteStoredAttachment(url)));
        throw error;
      }
    });
  }

  async updateMoment(idValue, actorUuidValue = '', input = {}, attachments = {}, options = {}) {
    const id = this.requireId(idValue, '星语地址无效', 'MOMENT_ID_INVALID');
    const actorUuid = actorUuidValue ? this.requireUuid(actorUuidValue) : '';
    const hasBlocksInput = Array.isArray(input.blocks) && input.blocks.length > 0;
    const inlineImageInput = Array.isArray(attachments.inlineImages) ? attachments.inlineImages : [];
    const mediaInput = Array.isArray(attachments.media) ? attachments.media : [];
    const voiceInput = attachments.voice || null;

    return this.runMutation(async () => {
      const existing = this.moments.get(id);
      if (!existing) throw new MomentRepositoryError('这条星语不存在或已被删除', 'MOMENT_NOT_FOUND');
      if (options.isAdmin !== true && (existing.systemAuthor || existing.ownerUuid !== actorUuid)) {
        throw new MomentRepositoryError('只能编辑自己发布的星语', 'MOMENT_FORBIDDEN');
      }

      // Collect existing image assets owned by this moment (both block images and legacy gallery images).
      const existingImageById = new Map();
      for (const block of existing.blocks || []) {
        if (block.type === 'image') existingImageById.set(block.id, block);
      }
      for (const item of existing.media || []) {
        if (!existingImageById.has(item.id)) {
          existingImageById.set(item.id, { ...item, alt: '' });
        }
      }

      const existingMediaById = new Map();
      for (const item of existing.media || []) existingMediaById.set(item.id, item);

      const preparedBlocks = hasBlocksInput
        ? this.validateBlockDrafts(input.blocks, inlineImageInput, existingImageById)
        : null;
      const text = preparedBlocks
        ? preparedBlocks.derivedText
        : this.optionalText(input.text, MAX_TEXT_LENGTH, `星语文字不能超过 ${MAX_TEXT_LENGTH} 个字符`, 'MOMENT_TEXT_INVALID');

      const keptMediaIds = Array.isArray(input.keepMediaIds) ? input.keepMediaIds : null;
      const keptMedia = [];
      const seenKeptMedia = new Set();
      if (keptMediaIds) {
        for (const rawMediaId of keptMediaIds) {
          const mediaId = String(rawMediaId || '').trim();
          if (!mediaId || seenKeptMedia.has(mediaId)) continue;
          const found = existingMediaById.get(mediaId);
          if (!found) throw new MomentRepositoryError('保留的媒体文件不存在', 'MOMENT_MEDIA_INVALID');
          seenKeptMedia.add(mediaId);
          keptMedia.push({ ...found });
        }
      } else if (!hasBlocksInput) {
        for (const item of existing.media || []) keptMedia.push({ ...item });
      }

      const existingFiles = (existing.attachments || []).map((item) => ({ ...item }));
      if ((preparedBlocks?.videoCount || 0) + keptMedia.length + mediaInput.length + existingFiles.length > MAX_MEDIA_ITEMS) {
        throw new MomentRepositoryError(`每条星语最多上传 ${MAX_MEDIA_ITEMS} 个图片、视频或附件`, 'MOMENT_MEDIA_INVALID');
      }

      const location = input.location !== undefined
        ? this.normalizeLocation(input.location)
        : existing.location ? { ...existing.location } : null;

      const quoteId = input.quoteId === undefined || input.quoteId === existing.quoteId
        ? existing.quoteId : this.validateQuote(input.quoteId, id);
      const willHaveVoice = Boolean(voiceInput || (!input.removeVoice && existing.voice));
      const willHaveInlineImages = Boolean(preparedBlocks && (preparedBlocks.imageCount + preparedBlocks.videoCount) > 0);
      if (!text && !willHaveInlineImages && keptMedia.length + mediaInput.length === 0 && existingFiles.length === 0 && !willHaveVoice && !quoteId) {
        throw new MomentRepositoryError('写点文字，或添加图片、视频、附件、语音后再保存', 'MOMENT_CONTENT_EMPTY');
      }

      const newlyStoredUrls = [];
      try {
        const media = [...keptMedia];
        const blocks = await this.writeBlocks(id, preparedBlocks, inlineImageInput, existingImageById, media, newlyStoredUrls);
        for (const item of mediaInput) {
          const attachment = await this.writeAttachment(id, item, ['image', 'video']);
          media.push(attachment);
          newlyStoredUrls.push(attachment.url);
        }

        let voice = null;
        if (voiceInput) {
          voice = await this.writeAttachment(id, voiceInput, ['audio']);
          voice.durationMs = this.normalizeDuration(input.voiceDurationMs);
          newlyStoredUrls.push(voice.url);
        } else if (!input.removeVoice && existing.voice) {
          voice = { ...existing.voice };
        }

        const now = new Date(this.now()).toISOString();
        const updated = {
          ...existing,
          text,
          media,
          attachments: existingFiles,
          voice,
          location,
          quoteId,
          voiceLast: input.voiceLast ?? existing.voiceLast ?? false,
          updatedAt: now
        };
        if (blocks.length > 0) updated.blocks = blocks;
        else delete updated.blocks;

        this.moments.set(id, updated);
        try {
          await this.persistUnlocked();
        } catch (error) {
          this.moments.set(id, existing);
          throw error;
        }

        // Clean up any old files that are no longer referenced by the updated moment.
        const retainedUrls = new Set([
          ...(updated.blocks || []).filter((block) => block.type === 'image').map((block) => block.url),
          ...updated.media.map((item) => item.url),
          ...(updated.attachments || []).map((item) => item.url),
          updated.voice?.url
        ].filter(Boolean));
        const previousUrls = [
          ...(existing.blocks || []).filter((block) => block.type === 'image').map((block) => block.url),
          ...(existing.media || []).map((item) => item.url),
          existing.voice?.url
        ].filter((url) => url && !retainedUrls.has(url));
        if (previousUrls.length > 0) {
          this.cleanupQueue = Promise.all(previousUrls.map((url) => this.deleteStoredAttachment(url))).then(() => undefined);
          await this.cleanupQueue;
        }

        return clone(updated);
      } catch (error) {
        await Promise.all(newlyStoredUrls.map((url) => this.deleteStoredAttachment(url)));
        throw error;
      }
    });
  }

  async deleteMoment(idValue, actorUuidValue = '', options = {}) {
    const id = this.requireId(idValue, '星语地址无效', 'MOMENT_ID_INVALID');
    const actorUuid = actorUuidValue ? this.requireUuid(actorUuidValue) : '';
    return this.runMutation(async () => {
      const moment = this.moments.get(id);
      if (!moment) throw new MomentRepositoryError('这条星语不存在或已被删除', 'MOMENT_NOT_FOUND');
      if (options.isAdmin !== true && (moment.systemAuthor || moment.ownerUuid !== actorUuid)) throw new MomentRepositoryError('只能删除自己发布的星语', 'MOMENT_FORBIDDEN');
      this.moments.delete(id);
      try {
        await this.persistUnlocked();
      } catch (error) {
        this.moments.set(id, moment);
        throw error;
      }
      await this.deleteMomentAttachments(moment);
      return clone(moment);
    });
  }

  async deleteByOwner(ownerUuidValue) {
    const ownerUuid = this.requireUuid(ownerUuidValue);
    return this.runMutation(async () => {
      const removed = [...this.moments.values()].filter((moment) => moment.ownerUuid === ownerUuid);
      const changed = [];
      let commentCount = removed.reduce((sum, moment) => sum + moment.comments.length, 0);
      for (const moment of removed) this.moments.delete(moment.id);

      for (const moment of this.moments.values()) {
        const removedComments = moment.comments.filter((comment) => comment.ownerUuid === ownerUuid);
        const likedBy = moment.likedBy.filter((uuid) => uuid !== ownerUuid);
        if (removedComments.length === 0 && likedBy.length === moment.likedBy.length) continue;
        const removedIds = new Set(removedComments.map((comment) => comment.id));
        const comments = moment.comments
          .filter((comment) => comment.ownerUuid !== ownerUuid)
          .map((comment) =>
            removedIds.has(comment.replyToCommentId)
              ? { ...comment, replyToCommentId: '', replyToOwnerUuid: '' }
              : comment
          );
        changed.push({ id: moment.id, moment });
        commentCount += removedComments.length;
        this.moments.set(moment.id, { ...moment, comments, likedBy, updatedAt: new Date(this.now()).toISOString() });
      }

      if (removed.length === 0 && changed.length === 0) return { count: 0, commentCount: 0 };
      try {
        await this.persistUnlocked();
      } catch (error) {
        for (const moment of removed) this.moments.set(moment.id, moment);
        for (const item of changed) this.moments.set(item.id, item.moment);
        throw error;
      }
      for (const moment of removed) await this.deleteMomentAttachments(moment);
      return { count: removed.length, commentCount };
    });
  }

  async setMomentLiked(momentIdValue, actorUuidValue, liked) {
    const momentId = this.requireId(momentIdValue, '星语地址无效', 'MOMENT_ID_INVALID');
    const actorUuid = this.requireUuid(actorUuidValue);
    if (typeof liked !== 'boolean') throw new MomentRepositoryError('点赞状态必须为布尔值', 'MOMENT_LIKE_INVALID');
    return this.runMutation(async () => {
      const moment = this.moments.get(momentId);
      if (!moment) throw new MomentRepositoryError('这条星语不存在或已被删除', 'MOMENT_NOT_FOUND');
      const alreadyLiked = moment.likedBy.includes(actorUuid);
      if (alreadyLiked === liked) return { liked, likeCount: moment.likedBy.length };
      const likedBy = liked ? [...moment.likedBy, actorUuid] : moment.likedBy.filter((uuid) => uuid !== actorUuid);
      this.moments.set(momentId, { ...moment, likedBy, updatedAt: new Date(this.now()).toISOString() });
      try {
        await this.persistUnlocked();
      } catch (error) {
        this.moments.set(momentId, moment);
        throw error;
      }
      return { liked, likeCount: likedBy.length };
    });
  }

  listComments(momentIdValue) {
    this.ensureLoaded();
    const moment = this.requireMoment(momentIdValue);
    return moment.comments.map(clone);
  }

  async createComment(momentIdValue, ownerUuidValue, input = {}) {
    const momentId = this.requireId(momentIdValue, '星语地址无效', 'MOMENT_ID_INVALID');
    const ownerUuid = this.requireUuid(ownerUuidValue);
    const text = this.requireText(input.text, MAX_COMMENT_LENGTH, '评论不能为空且不能超过 500 个字符', 'COMMENT_TEXT_INVALID');
    const requestedReplyId = String(input.replyToCommentId || '').trim();
    const replyToCommentId = requestedReplyId ? this.requireId(requestedReplyId, '回复的评论无效', 'COMMENT_ID_INVALID') : '';

    return this.runMutation(async () => {
      const moment = this.moments.get(momentId);
      if (!moment) throw new MomentRepositoryError('这条星语不存在或已被删除', 'MOMENT_NOT_FOUND');
      const replyTarget = replyToCommentId ? moment.comments.find((comment) => comment.id === replyToCommentId) : null;
      if (replyToCommentId && !replyTarget) throw new MomentRepositoryError('回复的评论不存在或已被删除', 'COMMENT_NOT_FOUND');
      const now = new Date(this.now()).toISOString();
      const comment = {
        id: this.createId(new Set(moment.comments.map((item) => item.id))),
        ownerUuid,
        text,
        replyToCommentId,
        replyToOwnerUuid: replyTarget?.ownerUuid || '',
        createdAt: now,
        updatedAt: now
      };
      const updated = { ...moment, comments: [...moment.comments, comment], updatedAt: now };
      this.moments.set(momentId, updated);
      try {
        await this.persistUnlocked();
      } catch (error) {
        this.moments.set(momentId, moment);
        throw error;
      }
      return clone(comment);
    });
  }

  async updateComment(momentIdValue, commentIdValue, actorUuidValue, input = {}) {
    const momentId = this.requireId(momentIdValue, '星语地址无效', 'MOMENT_ID_INVALID');
    const commentId = this.requireId(commentIdValue, '评论地址无效', 'COMMENT_ID_INVALID');
    const actorUuid = this.requireUuid(actorUuidValue);
    const text = this.requireText(input.text, MAX_COMMENT_LENGTH, '评论不能为空且不能超过 500 个字符', 'COMMENT_TEXT_INVALID');
    return this.runMutation(async () => {
      const moment = this.moments.get(momentId);
      if (!moment) throw new MomentRepositoryError('这条星语不存在或已被删除', 'MOMENT_NOT_FOUND');
      const index = moment.comments.findIndex((comment) => comment.id === commentId);
      if (index < 0) throw new MomentRepositoryError('评论不存在或已被删除', 'COMMENT_NOT_FOUND');
      const current = moment.comments[index];
      if (current.ownerUuid !== actorUuid) throw new MomentRepositoryError('只能编辑自己的评论', 'COMMENT_FORBIDDEN');
      const updatedComment = { ...current, text, updatedAt: new Date(this.now()).toISOString() };
      const comments = [...moment.comments];
      comments[index] = updatedComment;
      this.moments.set(momentId, { ...moment, comments, updatedAt: updatedComment.updatedAt });
      try {
        await this.persistUnlocked();
      } catch (error) {
        this.moments.set(momentId, moment);
        throw error;
      }
      return clone(updatedComment);
    });
  }

  async deleteComment(momentIdValue, commentIdValue, actorUuidValue = '', options = {}) {
    const momentId = this.requireId(momentIdValue, '星语地址无效', 'MOMENT_ID_INVALID');
    const commentId = this.requireId(commentIdValue, '评论地址无效', 'COMMENT_ID_INVALID');
    const actorUuid = actorUuidValue ? this.requireUuid(actorUuidValue) : '';
    return this.runMutation(async () => {
      const moment = this.moments.get(momentId);
      if (!moment) throw new MomentRepositoryError('这条星语不存在或已被删除', 'MOMENT_NOT_FOUND');
      const comment = moment.comments.find((item) => item.id === commentId);
      if (!comment) throw new MomentRepositoryError('评论不存在或已被删除', 'COMMENT_NOT_FOUND');
      if (options.isAdmin !== true && comment.ownerUuid !== actorUuid) throw new MomentRepositoryError('只能删除自己的评论', 'COMMENT_FORBIDDEN');
      const now = new Date(this.now()).toISOString();
      const comments = moment.comments
        .filter((item) => item.id !== commentId)
        .map((item) => item.replyToCommentId === commentId ? { ...item, replyToCommentId: '', replyToOwnerUuid: '' } : item);
      this.moments.set(momentId, { ...moment, comments, updatedAt: now });
      try {
        await this.persistUnlocked();
      } catch (error) {
        this.moments.set(momentId, moment);
        throw error;
      }
      return clone(comment);
    });
  }

  requireMoment(idValue) {
    const id = this.requireId(idValue, '星语地址无效', 'MOMENT_ID_INVALID');
    const moment = this.moments.get(id);
    if (!moment) throw new MomentRepositoryError('这条星语不存在或已被删除', 'MOMENT_NOT_FOUND');
    return moment;
  }

  validateQuote(value, id) {
    if (!value) return '';
    const target = this.requireMoment(value);
    const visited = new Set([id]);
    let next = target;
    while (next) {
      if (visited.has(next.id)) throw new MomentRepositoryError('不能循环引用星语', 'MOMENT_QUOTE_INVALID');
      visited.add(next.id);
      next = this.moments.get(next.quoteId);
    }
    return target.id;
  }

  // Keep videos in media for older readers. Their indices refer to the full ordered
  // stream, including text, images and previously inserted videos.
  async writeBlocks(id, draft, files, existing, media, stored) {
    if (!draft || !(draft.imageCount + draft.videoCount)) return [];
    const blocks = [];
    for (const [blockIndex, entry] of draft.entries.entries()) {
      if (entry.type === 'text') {
        blocks.push(entry);
        continue;
      }
      const asset = entry.existingId
        ? existing.get(entry.existingId)
        : await this.writeAttachment(id, files[entry.inlineIndex], [entry.type]);
      if (!entry.existingId) stored.push(asset.url);
      if (entry.type === 'video') media.push({ ...asset, blockIndex });
      else blocks.push({ ...asset, alt: entry.alt || asset.alt || '' });
    }
    return blocks;
  }

  normalizeStoredMoment(raw) {
    const media = Array.isArray(raw?.media) ? raw.media.map((item) => this.normalizeStoredAttachment(item, ['image', 'video'])) : [];
    const attachments = Array.isArray(raw?.attachments) ? raw.attachments.map((item) => this.normalizeStoredFileAttachment(item, raw.id)) : [];
    if (media.length + attachments.length > MAX_MEDIA_ITEMS) throw new Error('too many media items');
    const blocks = this.normalizeStoredBlocks(raw?.blocks);
    const voice = raw?.voice ? { ...this.normalizeStoredAttachment(raw.voice, ['audio']), durationMs: this.normalizeDuration(raw.voice.durationMs) } : null;
    const text = this.optionalText(raw?.text, MAX_TEXT_LENGTH, 'invalid stored text', 'MOMENT_TEXT_INVALID');
    const quoteId = raw.quoteId ? this.requireId(raw.quoteId, '引用地址无效', 'MOMENT_QUOTE_INVALID') : '';
    if (!text && blocks.length === 0 && media.length === 0 && attachments.length === 0 && !voice && !quoteId) throw new Error('empty moment');
    const likedBy = raw?.likedBy == null ? [] : raw.likedBy;
    if (!Array.isArray(likedBy)) throw new Error('invalid stored likes');
    return {
      ...(raw.systemAuthor === 'planetguide' ? { systemAuthor: raw.systemAuthor } : {}),
      id: this.requireId(raw?.id, 'invalid stored moment id', 'MOMENT_ID_INVALID'),
      ownerUuid: this.requireUuid(raw?.ownerUuid),
      text,
      ...(blocks.length > 0 ? { blocks } : {}),
      media,
      attachments,
      voice,
      location: this.normalizeLocation(raw?.location),
      quoteId,
      voiceLast: raw.voiceLast === true,
      comments: Array.isArray(raw?.comments) ? raw.comments.map((comment) => this.normalizeStoredComment(comment)) : [],
      likedBy: [...new Set(likedBy.map((uuid) => this.requireUuid(uuid)))],
      createdAt: this.requireDate(raw?.createdAt),
      updatedAt: this.requireDate(raw?.updatedAt || raw?.createdAt)
    };
  }

  validateBlockDrafts(rawBlocks, inlineImages, existingImageById = null) {
    if (!Array.isArray(rawBlocks) || rawBlocks.length > (MAX_INLINE_IMAGES + MAX_MEDIA_ITEMS) * 2 + 5) {
      throw new MomentRepositoryError('正文排版数据无效', 'MOMENT_BLOCKS_INVALID');
    }
    const entries = [];
    const usedIndices = new Set();
    const usedExistingIds = new Set();
    let videoCount = 0;
    let imageCount = 0;
    for (const raw of rawBlocks) {
      if (!raw || typeof raw !== 'object') throw new MomentRepositoryError('正文排版数据无效', 'MOMENT_BLOCKS_INVALID');
      if (raw.type === 'text') {
        const text = typeof raw.text === 'string' ? raw.text.replace(/\r\n?/g, '\n').trim() : '';
        if (!text) continue;
        const previous = entries[entries.length - 1];
        if (previous && previous.type === 'text') previous.text = `${previous.text}\n\n${text}`;
        else entries.push({ type: 'text', text });
      } else if (raw.type === 'image' || raw.type === 'video') {
        const type = raw.type;
        if (type === 'video') videoCount++;
        else imageCount++;
        if (imageCount > MAX_INLINE_IMAGES) throw new MomentRepositoryError(`每条星语正文最多内嵌 ${MAX_INLINE_IMAGES} 张图片`, 'MOMENT_MEDIA_INVALID');
        const existingId = typeof raw.existingId === 'string' ? raw.existingId.trim() : '';
        const alt = this.optionalText(raw.alt, 200, '图片说明无效', 'MOMENT_BLOCKS_INVALID');
        if (existingId) {
          if (existingImageById?.get(existingId)?.type !== type || usedExistingIds.has(existingId)) {
            throw new MomentRepositoryError('引用的已有媒体无效', 'MOMENT_BLOCKS_INVALID');
          }
          usedExistingIds.add(existingId);
          entries.push({ type, existingId, alt });
        } else {
          const inlineIndex = raw.inlineIndex;
          if (!Number.isInteger(inlineIndex) || inlineIndex < 0 || inlineIndex >= inlineImages.length || usedIndices.has(inlineIndex)) {
            throw new MomentRepositoryError('内嵌媒体索引无效', 'MOMENT_BLOCKS_INVALID');
          }
          usedIndices.add(inlineIndex);
          entries.push({ type, inlineIndex, alt });
        }
      } else {
        throw new MomentRepositoryError('正文排版数据无效', 'MOMENT_BLOCKS_INVALID');
      }
    }
    const derivedText = entries
      .filter((entry) => entry.type === 'text')
      .map((entry) => entry.text)
      .join('\n\n')
      .trim();
    if (derivedText.length > MAX_TEXT_LENGTH) {
      throw new MomentRepositoryError(`星语文字不能超过 ${MAX_TEXT_LENGTH} 个字符`, 'MOMENT_TEXT_INVALID');
    }
    return { entries, imageCount, videoCount, derivedText };
  }

  normalizeStoredBlocks(rawBlocks) {
    if (!Array.isArray(rawBlocks) || rawBlocks.length === 0) return [];
    const blocks = [];
    let imageCount = 0;
    for (const raw of rawBlocks) {
      if (!raw || typeof raw !== 'object') throw new Error('invalid stored block');
      if (raw.type === 'text') {
        const text = this.optionalText(raw.text, MAX_TEXT_LENGTH, 'invalid stored block text', 'MOMENT_TEXT_INVALID');
        if (text) blocks.push({ type: 'text', text });
      } else if (raw.type === 'image') {
        imageCount += 1;
        if (imageCount > MAX_INLINE_IMAGES) throw new Error('too many inline images');
        const attachment = this.normalizeStoredAttachment(raw, ['image']);
        const alt = this.optionalText(raw.alt, 200, 'invalid stored block alt', 'MOMENT_BLOCKS_INVALID');
        blocks.push({ ...attachment, alt });
      } else {
        throw new Error('invalid stored block type');
      }
    }
    return blocks;
  }

  normalizeStoredComment(raw) {
    return {
      id: this.requireId(raw?.id, 'invalid stored comment id', 'COMMENT_ID_INVALID'),
      ownerUuid: this.requireUuid(raw?.ownerUuid),
      text: this.requireText(raw?.text, MAX_COMMENT_LENGTH, 'invalid stored comment text', 'COMMENT_TEXT_INVALID'),
      replyToCommentId: raw?.replyToCommentId ? this.requireId(raw.replyToCommentId, 'invalid stored reply id', 'COMMENT_ID_INVALID') : '',
      replyToOwnerUuid: raw?.replyToOwnerUuid ? this.requireUuid(raw.replyToOwnerUuid) : '',
      createdAt: this.requireDate(raw?.createdAt),
      updatedAt: this.requireDate(raw?.updatedAt || raw?.createdAt)
    };
  }

  normalizeStoredAttachment(raw, allowedKinds) {
    const mime = MIME_TYPES.get(String(raw?.mimeType || '').toLowerCase());
    const match = UPLOAD_PATTERN.exec(String(raw?.url || ''));
    if (!mime || !allowedKinds.includes(mime.kind) || raw?.type !== mime.kind || !match) throw new Error('invalid stored attachment');
    return {
      id: this.requireId(raw?.id, 'invalid stored attachment id', 'MOMENT_MEDIA_INVALID'),
      type: mime.kind,
      ...(mime.kind === 'video' && Number.isSafeInteger(raw.blockIndex) && raw.blockIndex >= 0 ? { blockIndex: raw.blockIndex } : {}),
      mimeType: String(raw.mimeType).toLowerCase(),
      url: String(raw.url),
      size: Math.max(0, Number.parseInt(raw.size, 10) || 0),
      name: this.optionalText(raw?.name, 120, 'invalid stored attachment name', 'MOMENT_MEDIA_INVALID')
    };
  }

  async writeAttachment(momentId, raw, allowedKinds) {
    const mimeType = String(raw?.mimeType || '').split(';')[0].trim().toLowerCase();
    const config = MIME_TYPES.get(mimeType);
    if (!config || !allowedKinds.includes(config.kind)) throw new MomentRepositoryError('文件类型不受支持', 'MOMENT_MEDIA_INVALID');
    if (!Buffer.isBuffer(raw?.buffer) || raw.buffer.length === 0) throw new MomentRepositoryError('不能上传空文件', 'MOMENT_MEDIA_INVALID');
    if (raw.buffer.length > MAX_ATTACHMENT_BYTES) throw new MomentRepositoryError(UPLOAD_LIMIT_MESSAGE, 'MOMENT_MEDIA_TOO_LARGE');
    const name = this.optionalText(raw.name, 120, '文件名无效', 'MOMENT_MEDIA_INVALID');
    const id = randomBytes(12).toString('base64url');
    const suffix = randomBytes(6).toString('base64url');
    const fileName = `${momentId}-${suffix}.${config.extension}`;
    const filePath = path.join(this.uploadDirectory, fileName);
    await fs.promises.mkdir(this.uploadDirectory, { recursive: true });
    await fs.promises.writeFile(filePath, raw.buffer, { flag: 'wx', mode: 0o600 });
    return { id, type: config.kind, mimeType, url: `/uploads/moments/${fileName}`, size: raw.buffer.length, name };
  }

  normalizeStoredFileAttachment(raw, momentId) {
    const id = this.requireId(raw?.id, 'invalid stored attachment id', 'MOMENT_MEDIA_INVALID');
    const url = `/api/moments/${momentId}/attachments/${id}`;
    if (raw?.type !== 'file' || raw?.url !== url || !ATTACHMENT_URL_PATTERN.test(url)) throw new Error('invalid stored file attachment');
    const size = Number(raw.size);
    if (!Number.isSafeInteger(size) || size < 1 || size > MAX_ATTACHMENT_BYTES) throw new Error('invalid stored attachment size');
    return { id, type: 'file', mimeType: this.normalizeFileMimeType(raw.mimeType), url, size, name: this.fileAttachmentName(raw.name) };
  }

  normalizeFileMimeType(value) {
    const mimeType = String(value || '').split(';')[0].trim().toLowerCase();
    return /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/.test(mimeType) ? mimeType : 'application/octet-stream';
  }

  fileAttachmentName(value) {
    // 名称仅用于下载展示，绝不拼接进磁盘路径或响应头。
    const name = String(value || '').split(/[\\/]/).pop().replace(/[\u0000-\u001f\u007f]/g, '').trim();
    return Buffer.from(name.slice(0, 120), 'utf8').toString('utf8') || 'attachment';
  }

  async writeFileAttachment(momentId, raw) {
    if (!Buffer.isBuffer(raw?.buffer) || raw.buffer.length === 0) throw new MomentRepositoryError('不能上传空文件', 'MOMENT_MEDIA_INVALID');
    if (raw.buffer.length > MAX_ATTACHMENT_BYTES) throw new MomentRepositoryError(UPLOAD_LIMIT_MESSAGE, 'MOMENT_MEDIA_TOO_LARGE');
    const id = randomBytes(12).toString('base64url');
    const fileName = `${momentId}-${id}.bin`;
    const filePath = path.join(this.uploadDirectory, fileName);
    await fs.promises.mkdir(this.uploadDirectory, { recursive: true });
    await fs.promises.writeFile(filePath, raw.buffer, { flag: 'wx', mode: 0o600 });
    return { id, type: 'file', mimeType: this.normalizeFileMimeType(raw.mimeType), url: `/api/moments/${momentId}/attachments/${id}`, size: raw.buffer.length, name: this.fileAttachmentName(raw.name) };
  }

  getFileAttachment(momentIdValue, attachmentIdValue) {
    this.ensureLoaded();
    const moment = this.requireMoment(momentIdValue);
    const id = this.requireId(attachmentIdValue, '附件地址无效', 'MOMENT_MEDIA_INVALID');
    const file = (moment.attachments || []).find((item) => item.id === id);
    if (!file) throw new MomentRepositoryError('附件不存在或已被删除', 'MOMENT_NOT_FOUND');
    return { file: clone(file), filePath: path.join(this.uploadDirectory, `${moment.id}-${file.id}.bin`) };
  }

  async deleteMomentAttachments(moment) {
    const blockUrls = (moment.blocks || []).filter((block) => block.type === 'image').map((block) => block.url);
    const urls = [...blockUrls, ...moment.media.map((item) => item.url), ...(moment.attachments || []).map((item) => item.url), moment.voice?.url].filter(Boolean);
    this.cleanupQueue = Promise.all(urls.map((url) => this.deleteStoredAttachment(url))).then(() => undefined);
    await this.cleanupQueue;
  }

  async deleteStoredAttachment(url) {
    const match = UPLOAD_PATTERN.exec(String(url || ''));
    const fileMatch = ATTACHMENT_URL_PATTERN.exec(String(url || ''));
    if (!match && !fileMatch) return;
    const fileName = match ? match[1] : `${fileMatch[1]}-${fileMatch[2]}.bin`;
    await fs.promises.unlink(path.join(this.uploadDirectory, fileName)).catch((error) => {
      if (error.code !== 'ENOENT') console.error('Moment attachment could not be deleted:', error.message);
    });
  }

  normalizeLocation(value) {
    if (!value || typeof value !== 'object') return null;
    const name = this.optionalText(value.label, 100, '位置名称无效', 'MOMENT_LOCATION_INVALID');
    if (value.latitude == null && value.longitude == null && name) return { label: name };
    const latitude = Number(value.latitude);
    const longitude = Number(value.longitude);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      throw new MomentRepositoryError('位置信息无效', 'MOMENT_LOCATION_INVALID');
    }
    const label = name || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
    return { latitude: Number(latitude.toFixed(6)), longitude: Number(longitude.toFixed(6)), label };
  }

  normalizeDuration(value) {
    const durationMs = Number.parseInt(value, 10) || 0;
    return Math.max(0, Math.min(30 * 60 * 1000, durationMs));
  }

  createId(collection) {
    let id = '';
    do id = randomBytes(12).toString('base64url');
    while (collection.has(id));
    return id;
  }

  requireUuid(value) {
    const uuid = String(value || '').trim().toLowerCase();
    if (!UUID_PATTERN.test(uuid)) throw new MomentRepositoryError('浏览器身份无效，请刷新页面重试', 'UUID_INVALID');
    return uuid;
  }

  requireId(value, message, code) {
    const id = String(value || '').trim();
    if (!ID_PATTERN.test(id)) throw new MomentRepositoryError(message, code);
    return id;
  }

  requireText(value, maxLength, message, code) {
    const text = typeof value === 'string' ? value.trim() : '';
    if (!text || text.length > maxLength) throw new MomentRepositoryError(message, code);
    return text;
  }

  optionalText(value, maxLength, message, code) {
    const text = typeof value === 'string' ? value.trim() : '';
    if (text.length > maxLength) throw new MomentRepositoryError(message, code);
    return text;
  }

  requireDate(value) {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) throw new Error('invalid date');
    return date.toISOString();
  }
}

const momentRepository = new MomentRepository();

module.exports = {
  MAX_COMMENT_LENGTH,
  MAX_INLINE_IMAGES,
  MAX_MEDIA_ITEMS,
  MAX_ATTACHMENT_BYTES,
  MAX_TEXT_LENGTH,
  MIME_TYPES,
  MomentRepository,
  MomentRepositoryError,
  momentRepository
};
