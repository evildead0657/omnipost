import fs from 'node:fs';
import path from 'node:path';
import { makeId, readJsonBody } from './utils.mjs';

const MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'video/mp4': '.mp4',
  'video/quicktime': '.mov',
  'video/webm': '.webm',
  'video/x-m4v': '.m4v',
};

const EXT_TO_MIME = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.m4v': 'video/x-m4v',
};

export function resolveMediaType(mimeHeader, originalName) {
  const rawMime = String(mimeHeader || '').split(';')[0].trim().toLowerCase();
  const ext = path.extname(String(originalName || '')).toLowerCase();

  if (MIME_TO_EXT[rawMime]) {
    return { mimeType: rawMime === 'image/jpg' ? 'image/jpeg' : rawMime, ext: MIME_TO_EXT[rawMime] };
  }
  if (EXT_TO_MIME[ext]) {
    return { mimeType: EXT_TO_MIME[ext], ext };
  }
  return null;
}

/**
 * Stream a raw file upload directly to disk without buffering entire videos in memory.
 */
export async function handleMediaUpload(req, urlObj, db, config) {
  const contentType = String(req.headers['content-type'] || '').toLowerCase();

  // Optional JSON base64 upload mode (handy for automation & tests)
  if (contentType.includes('application/json')) {
    const body = await readJsonBody(req, Math.min(config.maxMediaBytes, 25 * 1024 * 1024));
    const originalName = path.basename(String(body.fileName || body.name || 'upload.bin'));
    const dataStr = String(body.data || '');
    const dataUrlMatch = dataStr.match(/^data:([^;]+);base64,(.+)$/);
    const rawMime = dataUrlMatch ? dataUrlMatch[1] : body.mimeType;
    const base64Payload = dataUrlMatch ? dataUrlMatch[2] : dataStr;

    const resolved = resolveMediaType(rawMime, originalName);
    if (!resolved) {
      throw Object.assign(new Error('Unsupported media format. JPG, PNG, WEBP, GIF, MP4, MOV, WEBM allowed.'), { statusCode: 400 });
    }

    const buffer = Buffer.from(base64Payload, 'base64');
    if (buffer.length === 0) {
      throw Object.assign(new Error('Empty media payload.'), { statusCode: 400 });
    }
    if (buffer.length > config.maxMediaBytes) {
      throw Object.assign(new Error('File size limit exceeded.'), { statusCode: 413 });
    }

    const id = makeId('med');
    const filename = `${id}${resolved.ext}`;
    const localPath = path.join(config.uploadsDir, filename);
    fs.writeFileSync(localPath, buffer);

    return db.createMedia({
      id,
      filename,
      originalName,
      mimeType: resolved.mimeType,
      sizeBytes: buffer.length,
      mediaKind: resolved.mimeType.startsWith('video/') ? 'video' : 'image',
      localPath,
    });
  }

  // Streaming binary upload
  const rawHeaderName = req.headers['x-file-name'] || urlObj.searchParams.get('filename') || 'upload.bin';
  let originalName;
  try {
    originalName = path.basename(decodeURIComponent(String(rawHeaderName)));
  } catch {
    originalName = path.basename(String(rawHeaderName));
  }

  const resolved = resolveMediaType(contentType, originalName);
  if (!resolved) {
    throw Object.assign(new Error('Unsupported media type. JPG, PNG, WEBP, GIF, MP4, MOV, WEBM allowed.'), { statusCode: 400 });
  }

  const id = makeId('med');
  const filename = `${id}${resolved.ext}`;
  const localPath = path.join(config.uploadsDir, filename);
  const ws = fs.createWriteStream(localPath);

  let sizeBytes = 0;
  try {
    for await (const chunk of req) {
      sizeBytes += chunk.length;
      if (sizeBytes > config.maxMediaBytes) {
        throw Object.assign(new Error('Media file exceeds max size limit.'), { statusCode: 413 });
      }
      if (!ws.write(chunk)) {
        await new Promise((resolve) => ws.once('drain', resolve));
      }
    }
    await new Promise((resolve, reject) => {
      ws.end((err) => (err ? reject(err) : resolve()));
    });
  } catch (err) {
    ws.destroy();
    fs.rmSync(localPath, { force: true });
    throw err;
  }

  if (sizeBytes === 0) {
    fs.rmSync(localPath, { force: true });
    throw Object.assign(new Error('Uploaded file is empty.'), { statusCode: 400 });
  }

  return db.createMedia({
    id,
    filename,
    originalName,
    mimeType: resolved.mimeType,
    sizeBytes,
    mediaKind: resolved.mimeType.startsWith('video/') ? 'video' : 'image',
    localPath,
  });
}
