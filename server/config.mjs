import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = path.resolve(__dirname, '..');

/**
 * Load runtime configuration from environment variables with safe local defaults.
 * @param {Record<string, string | undefined>} env
 * @param {{ dataDir?: string, memoryDir?: string }} [overrides]
 */
export function loadConfig(env = process.env, overrides = {}) {
  const dataDir = overrides.dataDir || env.OMNIPOST_DATA_DIR || path.join(PROJECT_ROOT, 'data');
  const uploadsDir = path.join(dataDir, 'uploads');
  const dbPath = path.join(dataDir, 'omnipost.db');
  const memoryDir = overrides.memoryDir !== undefined
    ? overrides.memoryDir
    : (env.OMNIPOST_MEMORY_DIR || path.join(os.homedir(), '.antigem', 'memory'));

  const parsedPort = Number.parseInt(env.PORT ?? '7979', 10);

  return {
    host: env.HOST || '127.0.0.1',
    port: Number.isFinite(parsedPort) ? parsedPort : 7979,
    publicDir: path.join(PROJECT_ROOT, 'public'),
    dataDir,
    uploadsDir,
    dbPath,
    memoryDir,
    publicBaseUrl: (env.PUBLIC_BASE_URL || '').replace(/\/+$/, ''),
    schedulerIntervalMs: Math.max(2000, Number.parseInt(env.SCHEDULER_INTERVAL_MS || '15000', 10) || 15000),
    maxMediaBytes: Number.parseInt(env.MAX_MEDIA_BYTES || String(500 * 1024 * 1024), 10),
    envDefaults: {
      ayrshareApiKey: env.AYRSHARE_API_KEY || '',
      ayrshareProfileKey: env.AYRSHARE_PROFILE_KEY || '',
      postizBaseUrl: (env.POSTIZ_BASE_URL || 'https://api.postiz.com/public/v1').replace(/\/+$/, ''),
      postizApiKey: env.POSTIZ_API_KEY || '',
      webhookUrl: env.WEBHOOK_URL || '',
      webhookSecret: env.WEBHOOK_SECRET || '',
      whatsappCloudToken: env.WHATSAPP_CLOUD_TOKEN || '',
      whatsappPhoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID || '',
      whatsappWebhookUrl: env.WHATSAPP_WEBHOOK_URL || '',
    },
  };
}
