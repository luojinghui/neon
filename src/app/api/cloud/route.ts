import { readUploadForm, UploadLimitError } from '@/server/uploadForm';
import { connectDB } from '@/server/models/index';
import { CloudMessage, CLOUD_MESSAGE_LIFETIME_MS } from '@/server/models/cloud';
import mongoose from 'mongoose';
import path from 'path';
import fs from 'fs/promises';
import { cloudPasswordQuery, generateCloudPassword } from '@/server/models/cloudPassword';

const UPLOAD_DIR = path.join(process.cwd(), 'upload');

async function ensureUploadDir() {
  await fs.mkdir(UPLOAD_DIR, { recursive: true });
}

/** Optional passwordLength (2-4); anything else keeps the legacy 2-character code. */
function getPasswordLength(value: unknown) {
  const length = Number(value);
  return Number.isInteger(length) && length >= 2 && length <= 4 ? length : 2;
}

async function getPassword(length: number) {
  for (let attempt = 0; attempt < 64; attempt++) {
    const password = generateCloudPassword(length);
    if (!(await CloudMessage.exists({ password: cloudPasswordQuery(password) }))) return password;
  }
  return null;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const password = cloudPasswordQuery(searchParams.get('password'));
  if (!password) return Response.json({ message: '请输入 2–4 位字母或数字查询码', state: 400, data: null }, { status: 400 });
  await connectDB();

  const cloudMessage = await CloudMessage.findOne({ password, expireAt: { $gt: new Date() } });

  if (!cloudMessage) {
    return Response.json({ message: '未找到内容', state: 404, data: null });
  }

  return Response.json({
    message: 'ok',
    state: 200,
    data: {
      text: cloudMessage.content || '',
      files: (cloudMessage.files || []).map((f: any) => ({
        fileId: f.fileId,
        fileName: f.fileName,
        fileSize: f.fileSize,
        mimeType: f.mimeType,
        relativePath: f.relativePath
      }))
    }
  });
}

export async function POST(request: Request) {
  await connectDB();

  const contentType = request.headers.get('content-type') || '';

  let text = '';
  let passwordLength = 2;
  const fileRecords: Array<{
    fileId: string;
    fileName: string;
    fileSize: number;
    mimeType: string;
    relativePath: string;
    storagePath: string;
  }> = [];

  if (contentType.includes('multipart/form-data')) {
    let formData: FormData;
    try {
      formData = await readUploadForm(request);
    } catch (error) {
      if (error instanceof UploadLimitError) return Response.json({ message: error.message, state: 413 }, { status: 413 });
      throw error;
    }
    await ensureUploadDir();

    text = (formData.get('text') as string) || '';
    passwordLength = getPasswordLength(formData.get('passwordLength'));

    const relativePaths = formData.getAll('relativePaths') as string[];
    const files = formData.getAll('files') as File[];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const fileId = new mongoose.Types.ObjectId().toString();
      const ext = path.extname(file.name) || '';
      const storageName = `${fileId}${ext}`;
      const storagePath = path.join(UPLOAD_DIR, storageName);

      const buffer = Buffer.from(await file.arrayBuffer());
      await fs.writeFile(storagePath, buffer);

      fileRecords.push({
        fileId,
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type || 'application/octet-stream',
        relativePath: relativePaths[i] || file.name,
        storagePath: storageName
      });
    }
  } else {
    const body = await request.json();
    text = body.text || '';
    passwordLength = getPasswordLength(body.passwordLength);
  }

  const hasText = !!text.trim();
  const hasFiles = fileRecords.length > 0;

  if (!hasText && !hasFiles) {
    return Response.json({ message: '内容不能为空', state: 400 }, { status: 400 });
  }

  const messageId = new mongoose.Types.ObjectId().toString();
  const expireAt = new Date(Date.now() + CLOUD_MESSAGE_LIFETIME_MS);
  const password = await getPassword(passwordLength);
  if (!password) {
    await Promise.all(fileRecords.map(file => fs.rm(path.join(UPLOAD_DIR, file.storagePath), { force: true })));
    return Response.json({ message: '暂时无法分配查询码，请稍后重试', state: 503, data: null }, { status: 503 });
  }

  let messageType: 'text' | 'file' | 'mixed' = 'text';
  if (hasText && hasFiles) messageType = 'mixed';
  else if (hasFiles) messageType = 'file';

  const cloudMessage = new CloudMessage({
    messageId,
    messageType,
    content: text,
    files: fileRecords,
    userId: null,
    password,
    expireAt
  });

  try {
    await cloudMessage.save();
    return Response.json({
      message: 'ok',
      state: 200,
      data: { messageId, password }
    });
  } catch (error: any) {
    console.error('Save cloud message failed:', error);
    return Response.json({ message: 'Failed to save message', state: 500, error: error.message }, { status: 500 });
  }
}
