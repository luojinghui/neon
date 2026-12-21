'use strict';

// One editorial release. Stable IDs make concurrent runs and deployment retries idempotent.
// Illustrations: m-26.jp collection, https://github.com/dharmx/walls/tree/main/m-26.jp
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { momentRepository } = require('../../src/server/moment/momentRepository');
const { profileRepository } = require('../../src/server/user/profileRepository');

const posts = [
  {
    id: '4cIGbk-ESi6j6TE2',
    label: '厦门 · 环岛路',
    content: ['等到灯塔亮起来，晚霞刚好变成了粉色。', 20, '日落前的十分钟，舍不得眨眼。', 19, 27, 31, 18, 2]
  },
  {
    id: 'r1uPUT2Z5WhhBfo4',
    label: '厦门 · 鼓浪屿',
    content: ['赶上了去岛上的第一班船。', 14, '有海鸥一路跟着我们，像是在送行。', 26, 5, 34, 33, 7, 3]
  }
];

async function publish(repo) {
  if (!profileRepository.getByUserId('planetguide')?.isSystem) throw new Error('Missing system profile');
  const drafts = posts.map(({ id, label, content }) => {
    const inlineImages = [];
    const blocks = content.map((value) => {
      if (typeof value === 'string') return { type: 'text', text: value };
      const name = value + '.webp';
      const inlineIndex = inlineImages.push({ name, mimeType: 'image/webp', buffer: fs.readFileSync(path.join(__dirname, name)) }) - 1;
      return { type: 'image', inlineIndex, alt: label + ' · 插画 m-26.jp' };
    });
    return { id, label, blocks, inlineImages };
  });
  for (const { id, label, blocks, inlineImages } of drafts) {
    // System profiles do not have a login UUID. Never bind a system post to a browser identity.
    await repo.createMoment({ ownerUuid: randomUUID(), blocks, location: { label } }, { inlineImages }, { guidePostId: id });
  }
}

async function verify(port) {
  for (const { id, content } of posts) {
    const origin = 'http://127.0.0.1:' + port;
    const response = await fetch(origin + '/api/moments/' + id, { signal: AbortSignal.timeout(15000) });
    const { item } = await response.json();
    if (!response.ok || item?.author?.userId !== 'planetguide' || !item.author.isSystem || item.blocks.length !== content.length) {
      throw new Error('Could not verify official post ' + id);
    }
    for (const block of item.blocks.filter((b) => b.type === 'image')) {
      const image = await fetch(origin + block.url, { method: 'HEAD', signal: AbortSignal.timeout(10000) });
      if (!image.ok || !image.headers.get('content-type')?.startsWith('image/')) throw new Error('Missing illustration on ' + id);
    }
    console.log('Verified https://luojh.com/moments/' + id);
  }
}

if (require.main === module) {
  const port = Number(process.argv[2]);
  if (!Number.isInteger(port) || port < 1 || !process.env.MOMENT_DATA_FILE || !process.env.MOMENT_UPLOAD_DIRECTORY)
    throw new Error('Missing deployment settings');
  publish(momentRepository)
    .then(() => verify(port))
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
}
module.exports = { publish, verify, posts };
