import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_PUBLIC_DIR = path.resolve(__dirname, '..', 'public');
const DEFAULT_MINIAPP_DIR = path.join(os.homedir(), 'mini-apps', 'omnipost');

export const MINIAPP_MANIFEST = {
  manifest_version: 1,
  id: 'com.omnipost.studio',
  name: 'OmniPost',
  version: '2.0.0',
  description: '15-Platform AI Social Studio + n8n-style AutoFlow automation.',
  entry: 'index.html',
  icon: 'icon.png',
  theme_color: '#0b1120',
  permissions: {
    network: true,
    localhost: {
      ports: [7979, 8080, 8501],
    },
  },
};

async function listFilesRecursive(dir, prefix = '') {
  const entries = await fsp.readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const rel = prefix ? path.join(prefix, entry.name) : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...await listFilesRecursive(full, rel));
    } else if (entry.isFile()) {
      files.push(rel);
    }
  }
  return files;
}

/**
 * Sync OmniPost frontend assets and manifest.json into AntiGem Mini Apps folder.
 */
export async function syncMiniApp({
  publicDir = DEFAULT_PUBLIC_DIR,
  targetDir = DEFAULT_MINIAPP_DIR,
} = {}) {
  const srcRoot = path.resolve(publicDir);
  const dstRoot = path.resolve(targetDir);

  await fsp.mkdir(dstRoot, { recursive: true });
  const srcFiles = await listFilesRecursive(srcRoot);
  const expected = new Set([...srcFiles, 'manifest.json']);

  for (const rel of srcFiles) {
    const src = path.join(srcRoot, rel);
    const dst = path.join(dstRoot, rel);
    await fsp.mkdir(path.dirname(dst), { recursive: true });
    await fsp.copyFile(src, dst);
  }

  await fsp.writeFile(
    path.join(dstRoot, 'manifest.json'),
    `${JSON.stringify(MINIAPP_MANIFEST, null, 2)}\n`,
    'utf8'
  );

  if (fs.existsSync(dstRoot)) {
    const dstFiles = await listFilesRecursive(dstRoot);
    for (const rel of dstFiles) {
      if (rel === 'data' || rel.startsWith(`data${path.sep}`)) continue;
      if (!expected.has(rel)) {
        await fsp.unlink(path.join(dstRoot, rel));
      }
    }
  }

  return { targetDir: dstRoot, fileCount: srcFiles.length + 1 };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  const res = await syncMiniApp();
  console.log(`Synced ${res.fileCount} files to Mini App: ${res.targetDir}`);
}
