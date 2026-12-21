const { profileRepository } = require('../user/profileRepository');

const FALLBACK_AUTHOR = {
  userId: 'unknown',
  name: '星球旅人',
  avatarUrl: '',
  publicKey: 'unknown',
  isSystem: false
};

function presentAuthor(ownerUuid, systemAuthor) {
  const profile = systemAuthor === 'planetguide' ? profileRepository.getByUserId(systemAuthor) : profileRepository.getByUuid(ownerUuid);
  if (!profile) return { ...FALLBACK_AUTHOR };
  const publicProfile = profileRepository.toPublic(profile);
  return {
    userId: publicProfile.userId,
    name: publicProfile.name,
    avatarUrl: publicProfile.avatarUrl,
    publicKey: publicProfile.publicKey,
    isSystem: publicProfile.isSystem === true
  };
}

function presentComment(comment, viewer = {}) {
  const isOwner = Boolean(viewer.uuid && viewer.uuid === comment.ownerUuid);
  return {
    id: comment.id,
    text: comment.text,
    author: presentAuthor(comment.ownerUuid),
    replyTo: comment.replyToOwnerUuid ? presentAuthor(comment.replyToOwnerUuid) : null,
    createdAt: comment.createdAt,
    updatedAt: comment.updatedAt,
    isEdited: comment.updatedAt !== comment.createdAt,
    isOwner,
    canEdit: isOwner,
    canDelete: isOwner || viewer.isAdmin === true
  };
}

function presentMoment(moment, viewer = {}, options = {}) {
  const source = moment.quoteId ? require('./momentRepository').momentRepository.getMoment(moment.quoteId) : null;
  const commentLimit = Math.max(0, Math.min(100, Number.parseInt(options.commentLimit, 10) || 0));
  const comments = commentLimit ? moment.comments.slice(0, commentLimit) : moment.comments;
  const likedBy = moment.likedBy || [];
  const isOwner = Boolean(!moment.systemAuthor && viewer.uuid && viewer.uuid === moment.ownerUuid);
  return {
    id: moment.id,
    voiceLast: moment.voiceLast === true,
    quoteId: moment.quoteId || '',
    quote: source ? {
      id: source.id, author: presentAuthor(source.ownerUuid, source.systemAuthor), createdAt: source.createdAt,
      text: source.text.slice(0, 300), media: [...(source.blocks || []).filter(b => b.type === 'image'), ...source.media],
      voice: Boolean(source.voice), attachments: source.attachments?.length || 0
    } : null,
    text: moment.text,
    blocks: (moment.blocks || []).map((block) => ({ ...block })),
    media: moment.media.map((item) => ({ ...item })),
    attachments: (moment.attachments || []).map((item) => ({ ...item })),
    voice: moment.voice ? { ...moment.voice } : null,
    location: moment.location ? { ...moment.location } : null,
    author: presentAuthor(moment.ownerUuid, moment.systemAuthor),
    comments: comments.map((comment) => presentComment(comment, viewer)),
    commentCount: moment.comments.length,
    likeCount: likedBy.length,
    liked: Boolean(viewer.uuid && likedBy.includes(viewer.uuid)),
    createdAt: moment.createdAt,
    updatedAt: moment.updatedAt,
    isEdited: moment.updatedAt !== moment.createdAt,
    isOwner,
    canEdit: isOwner || viewer.isAdmin === true,
    canDelete: isOwner || viewer.isAdmin === true
  };
}

module.exports = { presentAuthor, presentComment, presentMoment };
