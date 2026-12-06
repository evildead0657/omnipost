import fs from 'node:fs';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { PLATFORM_ORDER, PLATFORM_SPECS } from './platforms.mjs';
import { extractCreatorProfile, loadMemoriesFromDisk } from './memory-loader.mjs';
import {
  hashPin,
  isMaskedValue,
  makeId,
  maskSecret,
  nowIso,
  safeJsonParse,
  verifyPin,
} from './utils.mjs';

const DEFAULT_TEMPLATES = [
  {
    id: 'tpl_hinglish_carousel',
    name: 'Hinglish 10-Slide Mindset Carousel (@the.black.tear.boy)',
    category: 'Creator',
    content: 'Jo insaan roz 1% better banta hai, ek saal mein uski life 37x badal jaati hai.\n\nSwipe all 10 slides & save karo!\n📍 Delhi • Mumbai • Bangalore • Pune • Hyderabad • Chennai • Kolkata | Follow @the.black.tear.boy',
    hashtags: '#mindset #motivation #success #hindimotivation #growth #discipline #consistency #india #indiancreators #selfimprovement #focus #mentalstrength #dailyinspiration #hustleindia #theblacktearboy',
    defaultContentType: 'carousel',
  },
  {
    id: 'tpl_reel_hook',
    name: 'TikTok / Reel / Shorts Viral Hook',
    category: 'Video',
    content: 'Yeh 3 silent habits aapke agle 6 mahine decide karengi. End tak zaroor dekhna! 🔥\nFollow @the.black.tear.boy',
    hashtags: '#shorts #reels #tiktok #motivation #focus #dailyhabits #viralindia #mindset',
    defaultContentType: 'short_video',
  },
  {
    id: 'tpl_linkedin_value',
    name: 'LinkedIn Thought Leadership + Repost CTA',
    category: 'LinkedIn',
    content: 'Consistency beats intensity every single time. Building quiet daily systems is what creates compounding results.\n\nRepost to help someone in your network stay locked in.',
    hashtags: '#Leadership #Productivity #GrowthMindset #Consistency #India',
    defaultContentType: 'text',
  },
];

const SECRET_KEYS = ['accessToken', 'refreshToken', 'clientSecret', 'apiSecret'];

export class OmniDatabase {
  constructor(config) {
    this.config = config;
    fs.mkdirSync(config.dataDir, { recursive: true });
    fs.mkdirSync(config.uploadsDir, { recursive: true });

    this.db = new DatabaseSync(config.dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.initSchema();
    this.seedDefaults();
  }

  close() {
    this.db.close();
  }

  initSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS channels (
        platform TEXT PRIMARY KEY,
        installed INTEGER NOT NULL DEFAULT 1,
        enabled INTEGER NOT NULL DEFAULT 1,
        display_name TEXT NOT NULL,
        handle TEXT NOT NULL DEFAULT '',
        external_integration_id TEXT NOT NULL DEFAULT '',
        account_type TEXT NOT NULL DEFAULT '',
        delivery_mode TEXT NOT NULL DEFAULT 'share_hub',
        default_settings_json TEXT NOT NULL DEFAULT '{}',
        status TEXT NOT NULL DEFAULT 'ready_share',
        last_tested_at TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS channel_secrets (
        platform TEXT PRIMARY KEY,
        credentials_json TEXT NOT NULL DEFAULT '{}',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS media_assets (
        id TEXT PRIMARY KEY,
        filename TEXT NOT NULL,
        original_name TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        size_bytes INTEGER NOT NULL,
        media_kind TEXT NOT NULL,
        local_path TEXT NOT NULL,
        remote_cache_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS posts (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL DEFAULT '',
        master_content TEXT NOT NULL DEFAULT '',
        hashtags TEXT NOT NULL DEFAULT '',
        content_type TEXT NOT NULL DEFAULT 'text',
        media_ids_json TEXT NOT NULL DEFAULT '[]',
        link_url TEXT NOT NULL DEFAULT '',
        platform_overrides_json TEXT NOT NULL DEFAULT '{}',
        target_platforms_json TEXT NOT NULL DEFAULT '[]',
        schedule_mode TEXT NOT NULL DEFAULT 'local',
        scheduled_at TEXT,
        status TEXT NOT NULL DEFAULT 'draft',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        published_at TEXT
      );

      CREATE TABLE IF NOT EXISTS post_results (
        id TEXT PRIMARY KEY,
        post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
        platform TEXT NOT NULL,
        provider TEXT NOT NULL,
        status TEXT NOT NULL,
        external_post_id TEXT NOT NULL DEFAULT '',
        external_url TEXT NOT NULL DEFAULT '',
        response_json TEXT NOT NULL DEFAULT '{}',
        error_message TEXT NOT NULL DEFAULT '',
        duration_ms INTEGER NOT NULL DEFAULT 0,
        published_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS templates (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'General',
        content TEXT NOT NULL,
        hashtags TEXT NOT NULL DEFAULT '',
        default_content_type TEXT NOT NULL DEFAULT 'text',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS memories (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'custom',
        content TEXT NOT NULL,
        tags_json TEXT NOT NULL DEFAULT '[]',
        source TEXT NOT NULL DEFAULT 'user',
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS voice_logs (
        id TEXT PRIMARY KEY,
        transcript TEXT NOT NULL,
        reply_text TEXT NOT NULL,
        engine TEXT NOT NULL DEFAULT 'local_offline',
        actions_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS autoflow_runs (
        id TEXT PRIMARY KEY,
        source_type TEXT NOT NULL DEFAULT 'manual',
        input_topic TEXT NOT NULL DEFAULT '',
        input_media_id TEXT NOT NULL DEFAULT '',
        nodes_json TEXT NOT NULL DEFAULT '[]',
        post_id TEXT NOT NULL DEFAULT '',
        scheduled_at TEXT,
        status TEXT NOT NULL DEFAULT 'running',
        error_message TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_posts_status_sched ON posts(status, scheduled_at);
      CREATE INDEX IF NOT EXISTS idx_post_results_post ON post_results(post_id);
      CREATE INDEX IF NOT EXISTS idx_memories_active ON memories(active, category);
      CREATE INDEX IF NOT EXISTS idx_autoflow_runs_created ON autoflow_runs(created_at);
    `);

    // Safe migration if upgrading an older omnipost.db without delivery_mode or pin window fields
    const cols = this.db.prepare('PRAGMA table_info(channels)').all();
    if (!cols.some((c) => c.name === 'delivery_mode')) {
      this.db.exec("ALTER TABLE channels ADD COLUMN delivery_mode TEXT NOT NULL DEFAULT 'share_hub';");
    }

    const postCols = this.db.prepare('PRAGMA table_info(posts)').all();
    if (!postCols.some((c) => c.name === 'pin_window_ends_at')) {
      this.db.exec('ALTER TABLE posts ADD COLUMN pin_window_ends_at TEXT;');
    }
    if (!postCols.some((c) => c.name === 'pin_completed_at')) {
      this.db.exec('ALTER TABLE posts ADD COLUMN pin_completed_at TEXT;');
    }
  }

  seedDefaults() {
    const now = nowIso();
    const env = this.config.envDefaults;

    this.ensureSetting('sessionSecret', crypto.randomBytes(32).toString('hex'));

    const defaultProvider = env.ayrshareApiKey
      ? 'ayrshare'
      : env.postizApiKey
        ? 'postiz'
        : env.webhookUrl
          ? 'webhook'
          : 'share_hub';

    const initialSettings = {
      activeProvider: defaultProvider,
      publicBaseUrl: this.config.publicBaseUrl || '',
      timezone: 'Asia/Kolkata',
      uiTheme: 'midnight',
      aiMode: 'local_offline',
      ollamaBaseUrl: 'http://127.0.0.1:11434',
      ollamaModel: 'qwen2.5:3b',
      aiApiBaseUrl: '',
      aiApiKey: '',
      aiApiModel: '',
      voiceLang: 'en-IN',
      voiceAutoSpeak: 'true',
      creatorHandleDefault: '@the.black.tear.boy',
      ayrshareApiKey: env.ayrshareApiKey || '',
      ayrshareProfileKey: env.ayrshareProfileKey || '',
      postizBaseUrl: env.postizBaseUrl || 'https://api.postiz.com/public/v1',
      postizApiKey: env.postizApiKey || '',
      webhookUrl: env.webhookUrl || '',
      webhookSecret: env.webhookSecret || '',
      whatsappMode: env.whatsappCloudToken ? 'cloud_api' : (env.whatsappWebhookUrl ? 'bridge_webhook' : 'share_kit'),
      whatsappCloudToken: env.whatsappCloudToken || '',
      whatsappPhoneNumberId: env.whatsappPhoneNumberId || '',
      whatsappRecipients: '',
      whatsappWebhookUrl: env.whatsappWebhookUrl || '',
      pinHash: '',
    };

    for (const [k, v] of Object.entries(initialSettings)) {
      this.ensureSetting(k, v);
    }

    // Seed Personal Memory Vault from ~/.antigem/memory (and core creator profile)
    const memCount = this.db.prepare('SELECT COUNT(*) AS cnt FROM memories').get().cnt;
    if (memCount === 0) {
      this.syncMemoriesFromDisk();
    }

    const profile = extractCreatorProfile(this.listMemories({ activeOnly: true }));

    // All 15 trending apps start installed & ready in 1-Tap Phone Share mode so zero-setup works immediately
    const insertChannel = this.db.prepare(`
      INSERT OR IGNORE INTO channels (
        platform, installed, enabled, display_name, handle,
        external_integration_id, account_type, delivery_mode, default_settings_json,
        status, last_tested_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const platform of PLATFORM_ORDER) {
      const spec = PLATFORM_SPECS[platform];
      const defaultHandle = platform === 'instagram'
        ? profile.handle
        : (spec.defaultHandle || '');
      insertChannel.run(
        platform,
        1,
        1,
        spec.name,
        defaultHandle,
        '',
        spec.defaultSettings.accountType || 'default',
        'share_hub',
        JSON.stringify(spec.defaultSettings),
        'ready_share',
        null,
        now
      );
    }

    // If upgrading an existing DB where Instagram handle was blank, populate it from memory
    this.db.prepare("UPDATE channels SET handle = ? WHERE platform = 'instagram' AND handle = ''").run(profile.handle);

    const tplCount = this.db.prepare('SELECT COUNT(*) AS cnt FROM templates').get().cnt;
    if (tplCount === 0) {
      const insertTpl = this.db.prepare(`
        INSERT INTO templates (id, name, category, content, hashtags, default_content_type, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      for (const tpl of DEFAULT_TEMPLATES) {
        insertTpl.run(tpl.id, tpl.name, tpl.category, tpl.content, tpl.hashtags, tpl.defaultContentType, now);
      }
    }
  }

  ensureSetting(key, value) {
    this.db.prepare(`
      INSERT OR IGNORE INTO settings (key, value, updated_at)
      VALUES (?, ?, ?)
    `).run(key, String(value ?? ''), nowIso());
  }

  getSettingRaw(key, fallback = '') {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
    return row ? row.value : fallback;
  }

  setSettingRaw(key, value) {
    this.db.prepare(`
      INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `).run(key, String(value ?? ''), nowIso());
  }

  getInternalSettings() {
    const rows = this.db.prepare('SELECT key, value FROM settings').all();
    const map = {};
    for (const row of rows) {
      map[row.key] = row.value;
    }
    return map;
  }

  getPublicSettings() {
    const raw = this.getInternalSettings();
    return {
      activeProvider: raw.activeProvider || 'share_hub',
      publicBaseUrl: raw.publicBaseUrl || '',
      timezone: raw.timezone || 'Asia/Kolkata',
      uiTheme: raw.uiTheme || 'midnight',
      aiMode: raw.aiMode || 'local_offline',
      ollamaBaseUrl: raw.ollamaBaseUrl || 'http://127.0.0.1:11434',
      ollamaModel: raw.ollamaModel || 'qwen2.5:3b',
      aiApiBaseUrl: raw.aiApiBaseUrl || '',
      aiApiKey: maskSecret(raw.aiApiKey),
      hasAiApiKey: Boolean(raw.aiApiKey),
      aiApiModel: raw.aiApiModel || '',
      voiceLang: raw.voiceLang || 'en-IN',
      voiceAutoSpeak: raw.voiceAutoSpeak !== 'false',
      creatorHandleDefault: raw.creatorHandleDefault || '@the.black.tear.boy',
      ayrshareApiKey: maskSecret(raw.ayrshareApiKey),
      hasAyrshareApiKey: Boolean(raw.ayrshareApiKey),
      ayrshareProfileKey: maskSecret(raw.ayrshareProfileKey),
      hasAyrshareProfileKey: Boolean(raw.ayrshareProfileKey),
      postizBaseUrl: raw.postizBaseUrl || 'https://api.postiz.com/public/v1',
      postizApiKey: maskSecret(raw.postizApiKey),
      hasPostizApiKey: Boolean(raw.postizApiKey),
      webhookUrl: raw.webhookUrl || '',
      webhookSecret: maskSecret(raw.webhookSecret),
      hasWebhookSecret: Boolean(raw.webhookSecret),
      whatsappMode: raw.whatsappMode || 'share_kit',
      whatsappCloudToken: maskSecret(raw.whatsappCloudToken),
      hasWhatsappCloudToken: Boolean(raw.whatsappCloudToken),
      whatsappPhoneNumberId: raw.whatsappPhoneNumberId || '',
      whatsappRecipients: raw.whatsappRecipients || '',
      whatsappWebhookUrl: raw.whatsappWebhookUrl || '',
      autoflowTelegramToken: maskSecret(raw.autoflowTelegramToken),
      hasAutoflowTelegramToken: Boolean(raw.autoflowTelegramToken),
      pinEnabled: Boolean(raw.pinHash),
    };
  }

  updateSettings(patch = {}) {
    const plainFields = [
      'activeProvider',
      'publicBaseUrl',
      'timezone',
      'uiTheme',
      'aiMode',
      'ollamaBaseUrl',
      'ollamaModel',
      'aiApiBaseUrl',
      'aiApiModel',
      'voiceLang',
      'creatorHandleDefault',
      'postizBaseUrl',
      'webhookUrl',
      'whatsappMode',
      'whatsappPhoneNumberId',
      'whatsappRecipients',
      'whatsappWebhookUrl',
      'autoflowSlots',
      'autoflowMoneyPrinterUrl',
      'autoflowContentType',
      'autoflowTheme',
    ];

    for (const field of plainFields) {
      if (typeof patch[field] === 'string') {
        let val = patch[field].trim();
        if (field === 'publicBaseUrl' || field === 'postizBaseUrl' || field === 'ollamaBaseUrl' || field === 'aiApiBaseUrl' || field === 'autoflowMoneyPrinterUrl') {
          val = val.replace(/\/+$/, '');
        }
        this.setSettingRaw(field, val);
      }
    }

    if (typeof patch.voiceAutoSpeak === 'boolean') {
      this.setSettingRaw('voiceAutoSpeak', patch.voiceAutoSpeak ? 'true' : 'false');
    } else if (typeof patch.voiceAutoSpeak === 'string') {
      this.setSettingRaw('voiceAutoSpeak', patch.voiceAutoSpeak === 'false' ? 'false' : 'true');
    }

    const secretFields = [
      ['aiApiKey', 'clearAiApiKey'],
      ['ayrshareApiKey', 'clearAyrshareApiKey'],
      ['ayrshareProfileKey', 'clearAyrshareProfileKey'],
      ['postizApiKey', 'clearPostizApiKey'],
      ['webhookSecret', 'clearWebhookSecret'],
      ['whatsappCloudToken', 'clearWhatsappCloudToken'],
      ['autoflowTelegramToken', 'clearAutoflowTelegramToken'],
    ];

    for (const [field, clearFlag] of secretFields) {
      if (patch[clearFlag] === true) {
        this.setSettingRaw(field, '');
      } else if (typeof patch[field] === 'string' && !isMaskedValue(patch[field])) {
        this.setSettingRaw(field, patch[field].trim());
      }
    }

    if (patch.clearPin === true) {
      this.setSettingRaw('pinHash', '');
    } else if (typeof patch.newPin === 'string' && patch.newPin.trim().length > 0) {
      const pin = patch.newPin.trim();
      if (pin.length < 4) {
        throw Object.assign(new Error('PIN kam se kam 4 characters ka hona chahiye.'), { statusCode: 400 });
      }
      this.setSettingRaw('pinHash', hashPin(pin));
    }

    return this.getPublicSettings();
  }

  verifyAccessPin(pin) {
    const hash = this.getSettingRaw('pinHash', '');
    if (!hash) return true;
    return verifyPin(pin, hash);
  }

  // --- Per-Platform Direct API Credentials (kept masked for UI) ---

  getChannelSecretsInternal(platform) {
    const row = this.db.prepare('SELECT credentials_json FROM channel_secrets WHERE platform = ?').get(platform);
    return row ? safeJsonParse(row.credentials_json, {}) : {};
  }

  getChannelSecretsMasked(platform) {
    const raw = this.getChannelSecretsInternal(platform);
    const masked = {};
    for (const [k, v] of Object.entries(raw)) {
      masked[k] = SECRET_KEYS.includes(k) ? maskSecret(String(v || '')) : String(v || '');
    }
    return {
      configured: Boolean(raw.accessToken),
      fields: masked,
    };
  }

  saveChannelSecrets(platform, input = {}) {
    const existing = this.getChannelSecretsInternal(platform);
    const next = { ...existing };

    for (const [k, v] of Object.entries(input)) {
      if (typeof v !== 'string') continue;
      const trimmed = v.trim();
      if (SECRET_KEYS.includes(k)) {
        if (trimmed && !isMaskedValue(trimmed)) {
          next[k] = trimmed;
        }
      } else {
        next[k] = trimmed;
      }
    }

    this.db.prepare(`
      INSERT INTO channel_secrets (platform, credentials_json, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(platform) DO UPDATE SET credentials_json = excluded.credentials_json, updated_at = excluded.updated_at
    `).run(platform, JSON.stringify(next), nowIso());

    return this.getChannelSecretsMasked(platform);
  }

  clearChannelSecrets(platform) {
    this.db.prepare('DELETE FROM channel_secrets WHERE platform = ?').run(platform);
    return this.updateChannel(platform, { deliveryMode: 'share_hub', status: 'ready_share' });
  }

  // --- Channels ("Apps Store") ---

  mapChannelRow(row) {
    if (!row) return null;
    const spec = PLATFORM_SPECS[row.platform];
    const secretsInfo = this.getChannelSecretsMasked(row.platform);
    return {
      platform: row.platform,
      installed: Boolean(row.installed),
      enabled: Boolean(row.enabled),
      displayName: row.display_name,
      handle: row.handle,
      externalIntegrationId: row.external_integration_id,
      accountType: row.account_type,
      deliveryMode: row.delivery_mode || 'share_hub',
      directConfigured: secretsInfo.configured,
      directFields: secretsInfo.fields,
      defaultSettings: {
        ...(spec ? spec.defaultSettings : {}),
        ...safeJsonParse(row.default_settings_json, {}),
      },
      status: row.status,
      lastTestedAt: row.last_tested_at,
      updatedAt: row.updated_at,
      spec,
    };
  }

  listChannels() {
    const rows = this.db.prepare('SELECT * FROM channels').all();
    const byId = new Map(rows.map((r) => [r.platform, this.mapChannelRow(r)]));
    return PLATFORM_ORDER.map((id) => byId.get(id)).filter(Boolean);
  }

  getChannel(platform) {
    const row = this.db.prepare('SELECT * FROM channels WHERE platform = ?').get(platform);
    return this.mapChannelRow(row);
  }

  updateChannel(platform, patch = {}) {
    const existing = this.getChannel(platform);
    if (!existing) {
      throw Object.assign(new Error(`Unknown platform: ${platform}`), { statusCode: 404 });
    }

    const installed = typeof patch.installed === 'boolean' ? (patch.installed ? 1 : 0) : (existing.installed ? 1 : 0);
    const enabled = typeof patch.enabled === 'boolean' ? (patch.enabled ? 1 : 0) : (existing.enabled ? 1 : 0);
    const displayName = typeof patch.displayName === 'string' && patch.displayName.trim()
      ? patch.displayName.trim()
      : existing.displayName;
    const handle = typeof patch.handle === 'string' ? patch.handle.trim() : existing.handle;
    const externalIntegrationId = typeof patch.externalIntegrationId === 'string'
      ? patch.externalIntegrationId.trim()
      : existing.externalIntegrationId;
    const accountType = typeof patch.accountType === 'string' ? patch.accountType.trim() : existing.accountType;
    const deliveryMode = typeof patch.deliveryMode === 'string' && patch.deliveryMode.trim()
      ? patch.deliveryMode.trim()
      : existing.deliveryMode;
    const defaultSettings = patch.defaultSettings && typeof patch.defaultSettings === 'object'
      ? { ...existing.defaultSettings, ...patch.defaultSettings }
      : existing.defaultSettings;

    let status = existing.status;
    if (typeof patch.status === 'string') {
      status = patch.status;
    } else if (!installed) {
      status = 'not_installed';
    } else if (deliveryMode === 'share_hub') {
      status = 'ready_share';
    } else if (installed && status === 'not_installed') {
      status = 'installed';
    }

    const lastTestedAt = patch.lastTestedAt !== undefined ? patch.lastTestedAt : existing.lastTestedAt;

    this.db.prepare(`
      UPDATE channels SET
        installed = ?, enabled = ?, display_name = ?, handle = ?,
        external_integration_id = ?, account_type = ?, delivery_mode = ?,
        default_settings_json = ?, status = ?, last_tested_at = ?, updated_at = ?
      WHERE platform = ?
    `).run(
      installed,
      enabled,
      displayName,
      handle,
      externalIntegrationId,
      accountType,
      deliveryMode,
      JSON.stringify(defaultSettings),
      status,
      lastTestedAt,
      nowIso(),
      platform
    );

    return this.getChannel(platform);
  }

  // --- Media Assets ---

  mapMediaRow(row) {
    if (!row) return null;
    return {
      id: row.id,
      filename: row.filename,
      originalName: row.original_name,
      mimeType: row.mime_type,
      sizeBytes: row.size_bytes,
      mediaKind: row.media_kind,
      localPath: row.local_path,
      url: `/uploads/${encodeURIComponent(row.filename)}`,
      remoteCache: safeJsonParse(row.remote_cache_json, {}),
      createdAt: row.created_at,
    };
  }

  createMedia({ id, filename, originalName, mimeType, sizeBytes, mediaKind, localPath }) {
    const assetId = id || makeId('med');
    const createdAt = nowIso();
    this.db.prepare(`
      INSERT INTO media_assets (
        id, filename, original_name, mime_type, size_bytes, media_kind, local_path, remote_cache_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, '{}', ?)
    `).run(assetId, filename, originalName, mimeType, sizeBytes, mediaKind, localPath, createdAt);
    return this.getMedia(assetId);
  }

  getMedia(id) {
    const row = this.db.prepare('SELECT * FROM media_assets WHERE id = ?').get(id);
    return this.mapMediaRow(row);
  }

  getMediaByIds(ids = []) {
    if (!Array.isArray(ids) || ids.length === 0) return [];
    const results = [];
    for (const id of ids) {
      const item = this.getMedia(id);
      if (item) results.push(item);
    }
    return results;
  }

  listMedia() {
    const rows = this.db.prepare('SELECT * FROM media_assets ORDER BY created_at DESC').all();
    return rows.map((r) => this.mapMediaRow(r));
  }

  updateMediaRemoteCache(id, providerKey, cacheValue) {
    const existing = this.getMedia(id);
    if (!existing) return null;
    const nextCache = { ...existing.remoteCache, [providerKey]: cacheValue };
    this.db.prepare('UPDATE media_assets SET remote_cache_json = ? WHERE id = ?')
      .run(JSON.stringify(nextCache), id);
    return this.getMedia(id);
  }

  deleteMedia(id) {
    const existing = this.getMedia(id);
    if (!existing) return false;
    this.db.prepare('DELETE FROM media_assets WHERE id = ?').run(id);
    if (existing.localPath && fs.existsSync(existing.localPath)) {
      fs.rmSync(existing.localPath, { force: true });
    }
    return true;
  }

  // --- Posts & Per-Platform Delivery Results ---

  mapResultRow(row) {
    return {
      id: row.id,
      postId: row.post_id,
      platform: row.platform,
      provider: row.provider,
      status: row.status,
      externalPostId: row.external_post_id,
      externalUrl: row.external_url,
      response: safeJsonParse(row.response_json, {}),
      errorMessage: row.error_message,
      durationMs: row.duration_ms,
      publishedAt: row.published_at,
    };
  }

  mapPostRow(row) {
    if (!row) return null;
    const mediaIds = safeJsonParse(row.media_ids_json, []);
    const results = this.db.prepare('SELECT * FROM post_results WHERE post_id = ? ORDER BY published_at ASC').all(row.id);
    return {
      id: row.id,
      title: row.title,
      masterContent: row.master_content,
      hashtags: row.hashtags,
      contentType: row.content_type,
      mediaIds,
      media: this.getMediaByIds(mediaIds),
      linkUrl: row.link_url,
      platformOverrides: safeJsonParse(row.platform_overrides_json, {}),
      targetPlatforms: safeJsonParse(row.target_platforms_json, []),
      scheduleMode: row.schedule_mode,
      scheduledAt: row.scheduled_at,
      status: row.status,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      publishedAt: row.published_at,
      pinWindowEndsAt: row.pin_window_ends_at || null,
      pinCompletedAt: row.pin_completed_at || null,
      results: results.map((r) => this.mapResultRow(r)),
    };
  }

  createPost(input) {
    const id = makeId('post');
    const now = nowIso();
    this.db.prepare(`
      INSERT INTO posts (
        id, title, master_content, hashtags, content_type, media_ids_json,
        link_url, platform_overrides_json, target_platforms_json,
        schedule_mode, scheduled_at, status, created_at, updated_at, published_at,
        pin_window_ends_at, pin_completed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      String(input.title || '').trim(),
      String(input.masterContent || ''),
      String(input.hashtags || '').trim(),
      String(input.contentType || 'text'),
      JSON.stringify(Array.isArray(input.mediaIds) ? input.mediaIds : []),
      String(input.linkUrl || '').trim(),
      JSON.stringify(input.platformOverrides && typeof input.platformOverrides === 'object' ? input.platformOverrides : {}),
      JSON.stringify(Array.isArray(input.targetPlatforms) ? input.targetPlatforms : []),
      String(input.scheduleMode || 'local'),
      input.scheduledAt || null,
      String(input.status || 'draft'),
      now,
      now,
      input.publishedAt || null,
      input.pinWindowEndsAt || null,
      input.pinCompletedAt || null
    );
    return this.getPost(id);
  }

  updatePost(id, patch = {}) {
    const existing = this.getPost(id);
    if (!existing) return null;

    const next = {
      title: patch.title !== undefined ? String(patch.title).trim() : existing.title,
      masterContent: patch.masterContent !== undefined ? String(patch.masterContent) : existing.masterContent,
      hashtags: patch.hashtags !== undefined ? String(patch.hashtags).trim() : existing.hashtags,
      contentType: patch.contentType !== undefined ? String(patch.contentType) : existing.contentType,
      mediaIds: Array.isArray(patch.mediaIds) ? patch.mediaIds : existing.mediaIds,
      linkUrl: patch.linkUrl !== undefined ? String(patch.linkUrl).trim() : existing.linkUrl,
      platformOverrides: patch.platformOverrides !== undefined ? patch.platformOverrides : existing.platformOverrides,
      targetPlatforms: Array.isArray(patch.targetPlatforms) ? patch.targetPlatforms : existing.targetPlatforms,
      scheduleMode: patch.scheduleMode !== undefined ? String(patch.scheduleMode) : existing.scheduleMode,
      scheduledAt: patch.scheduledAt !== undefined ? patch.scheduledAt : existing.scheduledAt,
      status: patch.status !== undefined ? String(patch.status) : existing.status,
      publishedAt: patch.publishedAt !== undefined ? patch.publishedAt : existing.publishedAt,
      pinWindowEndsAt: patch.pinWindowEndsAt !== undefined ? patch.pinWindowEndsAt : existing.pinWindowEndsAt,
      pinCompletedAt: patch.pinCompletedAt !== undefined ? patch.pinCompletedAt : existing.pinCompletedAt,
    };

    this.db.prepare(`
      UPDATE posts SET
        title = ?, master_content = ?, hashtags = ?, content_type = ?,
        media_ids_json = ?, link_url = ?, platform_overrides_json = ?,
        target_platforms_json = ?, schedule_mode = ?, scheduled_at = ?,
        status = ?, updated_at = ?, published_at = ?,
        pin_window_ends_at = ?, pin_completed_at = ?
      WHERE id = ?
    `).run(
      next.title,
      next.masterContent,
      next.hashtags,
      next.contentType,
      JSON.stringify(next.mediaIds),
      next.linkUrl,
      JSON.stringify(next.platformOverrides),
      JSON.stringify(next.targetPlatforms),
      next.scheduleMode,
      next.scheduledAt,
      next.status,
      nowIso(),
      next.publishedAt,
      next.pinWindowEndsAt,
      next.pinCompletedAt,
      id
    );

    return this.getPost(id);
  }

  getPost(id) {
    const row = this.db.prepare('SELECT * FROM posts WHERE id = ?').get(id);
    return this.mapPostRow(row);
  }

  listPosts(statusFilter = null) {
    const rows = statusFilter
      ? this.db.prepare('SELECT * FROM posts WHERE status = ? ORDER BY created_at DESC').all(statusFilter)
      : this.db.prepare('SELECT * FROM posts ORDER BY created_at DESC').all();
    return rows.map((r) => this.mapPostRow(r));
  }

  listDueLocalScheduledPosts(referenceIso = nowIso()) {
    const rows = this.db.prepare(`
      SELECT * FROM posts
      WHERE status = 'scheduled'
        AND schedule_mode = 'local'
        AND scheduled_at IS NOT NULL
        AND scheduled_at <= ?
      ORDER BY scheduled_at ASC
    `).all(referenceIso);
    return rows.map((r) => this.mapPostRow(r));
  }

  deletePost(id) {
    const info = this.db.prepare('DELETE FROM posts WHERE id = ?').run(id);
    return info.changes > 0;
  }

  upsertPostResult(postId, result) {
    this.db.prepare('DELETE FROM post_results WHERE post_id = ? AND platform = ?').run(postId, result.platform);
    const id = makeId('res');
    this.db.prepare(`
      INSERT INTO post_results (
        id, post_id, platform, provider, status,
        external_post_id, external_url, response_json,
        error_message, duration_ms, published_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      postId,
      result.platform,
      result.provider || 'share_hub',
      result.status,
      result.externalPostId || '',
      result.externalUrl || '',
      JSON.stringify(result.response || {}),
      result.errorMessage || '',
      Number(result.durationMs || 0),
      result.publishedAt || nowIso()
    );
  }

  /** Mark a 1-Tap Phone Share card as shared once the user completes sharing on phone. */
  markPlatformShared(postId, platform) {
    const row = this.db.prepare('SELECT * FROM post_results WHERE post_id = ? AND platform = ?').get(postId, platform);
    if (!row) return null;
    const response = safeJsonParse(row.response_json, {});
    response.sharedAt = nowIso();
    this.db.prepare('UPDATE post_results SET status = ?, response_json = ?, published_at = ? WHERE id = ?')
      .run('shared', JSON.stringify(response), nowIso(), row.id);

    const existingPost = this.getPost(postId);
    const pinEnds = existingPost?.pinWindowEndsAt || new Date(Date.now() + 30 * 60 * 1000).toISOString();

    const allResults = this.db.prepare('SELECT status FROM post_results WHERE post_id = ?').all(postId);
    const pendingShare = allResults.some((r) => r.status === 'ready_share' || r.status === 'manual_action');
    const anyFail = allResults.some((r) => r.status === 'failed');
    if (!pendingShare && !anyFail) {
      this.updatePost(postId, { status: 'published', publishedAt: nowIso(), pinWindowEndsAt: pinEnds });
    } else if (!existingPost?.pinWindowEndsAt) {
      this.updatePost(postId, { pinWindowEndsAt: pinEnds });
    }
    return this.getPost(postId);
  }

  markPostPinDone(postId) {
    return this.updatePost(postId, { pinCompletedAt: nowIso() });
  }

  // --- Templates ---

  listTemplates() {
    const rows = this.db.prepare('SELECT * FROM templates ORDER BY created_at DESC').all();
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      category: r.category,
      content: r.content,
      hashtags: r.hashtags,
      defaultContentType: r.default_content_type,
      createdAt: r.created_at,
    }));
  }

  createTemplate({ name, category = 'General', content, hashtags = '', defaultContentType = 'text' }) {
    const id = makeId('tpl');
    const createdAt = nowIso();
    this.db.prepare(`
      INSERT INTO templates (id, name, category, content, hashtags, default_content_type, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, name.trim(), category.trim() || 'General', content, hashtags.trim(), defaultContentType, createdAt);
    return this.listTemplates().find((t) => t.id === id);
  }

  deleteTemplate(id) {
    const info = this.db.prepare('DELETE FROM templates WHERE id = ?').run(id);
    return info.changes > 0;
  }

  // --- Personal Memory Vault & Voice AI History ---

  mapMemoryRow(row) {
    if (!row) return null;
    return {
      id: row.id,
      title: row.title,
      category: row.category,
      content: row.content,
      tags: safeJsonParse(row.tags_json, []),
      source: row.source,
      active: Boolean(row.active),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  listMemories({ activeOnly = false } = {}) {
    const rows = activeOnly
      ? this.db.prepare('SELECT * FROM memories WHERE active = 1 ORDER BY updated_at DESC').all()
      : this.db.prepare('SELECT * FROM memories ORDER BY active DESC, updated_at DESC').all();
    return rows.map((r) => this.mapMemoryRow(r));
  }

  getMemory(id) {
    const row = this.db.prepare('SELECT * FROM memories WHERE id = ?').get(id);
    return this.mapMemoryRow(row);
  }

  createMemory({ id = null, title, category = 'custom', content, tags = [], source = 'user', active = true }) {
    const memId = id || makeId('mem');
    const now = nowIso();
    this.db.prepare(`
      INSERT INTO memories (id, title, category, content, tags_json, source, active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      memId,
      String(title || '').trim() || 'Personal Note',
      String(category || 'custom').trim(),
      String(content || '').trim(),
      JSON.stringify(Array.isArray(tags) ? tags : []),
      String(source || 'user'),
      active ? 1 : 0,
      now,
      now
    );
    return this.getMemory(memId);
  }

  updateMemory(id, patch = {}) {
    const existing = this.getMemory(id);
    if (!existing) return null;
    const title = typeof patch.title === 'string' && patch.title.trim() ? patch.title.trim() : existing.title;
    const category = typeof patch.category === 'string' && patch.category.trim() ? patch.category.trim() : existing.category;
    const content = typeof patch.content === 'string' ? patch.content.trim() : existing.content;
    const tags = Array.isArray(patch.tags) ? patch.tags : existing.tags;
    const active = typeof patch.active === 'boolean' ? (patch.active ? 1 : 0) : (existing.active ? 1 : 0);

    this.db.prepare(`
      UPDATE memories SET title = ?, category = ?, content = ?, tags_json = ?, active = ?, updated_at = ?
      WHERE id = ?
    `).run(title, category, content, JSON.stringify(tags), active, nowIso(), id);
    return this.getMemory(id);
  }

  deleteMemory(id) {
    const info = this.db.prepare('DELETE FROM memories WHERE id = ?').run(id);
    return info.changes > 0;
  }

  syncMemoriesFromDisk() {
    const entries = loadMemoriesFromDisk(this.config.memoryDir);
    const now = nowIso();
    const stmt = this.db.prepare(`
      INSERT INTO memories (id, title, category, content, tags_json, source, active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        title = excluded.title,
        category = excluded.category,
        content = excluded.content,
        tags_json = excluded.tags_json,
        source = excluded.source,
        updated_at = excluded.updated_at
    `);
    for (const m of entries) {
      stmt.run(m.id, m.title, m.category, m.content, JSON.stringify(m.tags || []), m.source, now, now);
    }
    return this.listMemories();
  }

  logVoiceInteraction({ transcript, replyText, engine = 'local_offline', actions = [] }) {
    const id = makeId('vox');
    const createdAt = nowIso();
    this.db.prepare(`
      INSERT INTO voice_logs (id, transcript, reply_text, engine, actions_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, String(transcript || ''), String(replyText || ''), String(engine), JSON.stringify(actions || []), createdAt);
    return { id, transcript, replyText, engine, actions, createdAt };
  }

  listVoiceLogs(limit = 20) {
    const rows = this.db.prepare('SELECT * FROM voice_logs ORDER BY created_at DESC LIMIT ?').all(Number(limit) || 20);
    return rows.map((r) => ({
      id: r.id,
      transcript: r.transcript,
      replyText: r.reply_text,
      engine: r.engine,
      actions: safeJsonParse(r.actions_json, []),
      createdAt: r.created_at,
    }));
  }

  // --- n8n-Style AutoFlow Config & Run History ---

  getAutoFlowConfig() {
    const raw = this.getInternalSettings();
    const rawSlots = (raw.autoflowSlots || '09:00,19:30')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^\d{2}:\d{2}$/.test(s));
    const defaultTargets = safeJsonParse(raw.autoflowTargetsJson || '', null);
    return {
      enabled: raw.autoflowEnabled !== 'false',
      slots: rawSlots.length > 0 ? rawSlots : ['09:00', '19:30'],
      intervalHours: Math.max(1, Number.parseInt(raw.autoflowIntervalHours || '12', 10) || 12),
      autoGenerateVideo: raw.autoflowAutoVideo === 'true',
      moneyPrinterUrl: (raw.autoflowMoneyPrinterUrl || 'http://127.0.0.1:8080').replace(/\/+$/, ''),
      defaultContentType: raw.autoflowContentType || 'carousel',
      defaultTheme: raw.autoflowTheme || 'Dark Fire',
      defaultTargets: Array.isArray(defaultTargets) ? defaultTargets : null,
      telegramTriggerEnabled: raw.autoflowTelegramEnabled === 'true',
      hasTelegramToken: Boolean(raw.autoflowTelegramToken),
      telegramTokenMasked: maskSecret(raw.autoflowTelegramToken || ''),
      telegramOffset: Number.parseInt(raw.autoflowTelegramOffset || '0', 10) || 0,
    };
  }

  saveAutoFlowConfig(patch = {}) {
    if (typeof patch.enabled === 'boolean') {
      this.setSettingRaw('autoflowEnabled', patch.enabled ? 'true' : 'false');
    }
    if (Array.isArray(patch.slots)) {
      const cleanSlots = patch.slots
        .map((s) => String(s).trim())
        .filter((s) => /^\d{2}:\d{2}$/.test(s));
      if (cleanSlots.length > 0) this.setSettingRaw('autoflowSlots', cleanSlots.join(','));
    } else if (typeof patch.slots === 'string') {
      const cleanSlots = patch.slots
        .split(',')
        .map((s) => s.trim())
        .filter((s) => /^\d{2}:\d{2}$/.test(s));
      if (cleanSlots.length > 0) this.setSettingRaw('autoflowSlots', cleanSlots.join(','));
    }
    if (patch.intervalHours !== undefined) {
      const hrs = Math.max(1, Number.parseInt(String(patch.intervalHours), 10) || 12);
      this.setSettingRaw('autoflowIntervalHours', String(hrs));
    }
    if (typeof patch.autoGenerateVideo === 'boolean') {
      this.setSettingRaw('autoflowAutoVideo', patch.autoGenerateVideo ? 'true' : 'false');
    }
    if (typeof patch.moneyPrinterUrl === 'string' && patch.moneyPrinterUrl.trim()) {
      this.setSettingRaw('autoflowMoneyPrinterUrl', patch.moneyPrinterUrl.trim().replace(/\/+$/, ''));
    }
    if (typeof patch.defaultContentType === 'string' && patch.defaultContentType.trim()) {
      this.setSettingRaw('autoflowContentType', patch.defaultContentType.trim());
    }
    if (typeof patch.defaultTheme === 'string' && patch.defaultTheme.trim()) {
      this.setSettingRaw('autoflowTheme', patch.defaultTheme.trim());
    }
    if (Array.isArray(patch.defaultTargets)) {
      this.setSettingRaw('autoflowTargetsJson', JSON.stringify(patch.defaultTargets));
    }
    if (typeof patch.telegramTriggerEnabled === 'boolean') {
      this.setSettingRaw('autoflowTelegramEnabled', patch.telegramTriggerEnabled ? 'true' : 'false');
    }
    if (patch.clearTelegramToken === true) {
      this.setSettingRaw('autoflowTelegramToken', '');
    } else if (typeof patch.telegramToken === 'string' && patch.telegramToken.trim() && !isMaskedValue(patch.telegramToken)) {
      this.setSettingRaw('autoflowTelegramToken', patch.telegramToken.trim());
    }
    if (patch.telegramOffset !== undefined && Number.isFinite(Number(patch.telegramOffset))) {
      this.setSettingRaw('autoflowTelegramOffset', String(Number(patch.telegramOffset)));
    }
    return this.getAutoFlowConfig();
  }

  mapAutoFlowRow(row) {
    if (!row) return null;
    return {
      id: row.id,
      sourceType: row.source_type,
      inputTopic: row.input_topic,
      inputMediaId: row.input_media_id,
      nodes: safeJsonParse(row.nodes_json, []),
      postId: row.post_id,
      scheduledAt: row.scheduled_at || null,
      status: row.status,
      errorMessage: row.error_message || '',
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  createAutoFlowRun(input = {}) {
    const id = makeId('flow');
    const now = nowIso();
    this.db.prepare(`
      INSERT INTO autoflow_runs (
        id, source_type, input_topic, input_media_id, nodes_json,
        post_id, scheduled_at, status, error_message, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      String(input.sourceType || 'manual'),
      String(input.inputTopic || ''),
      String(input.inputMediaId || ''),
      JSON.stringify(Array.isArray(input.nodes) ? input.nodes : []),
      String(input.postId || ''),
      input.scheduledAt || null,
      String(input.status || 'running'),
      String(input.errorMessage || ''),
      now,
      now
    );
    return this.getAutoFlowRun(id);
  }

  updateAutoFlowRun(id, patch = {}) {
    const existing = this.getAutoFlowRun(id);
    if (!existing) return null;
    const next = {
      nodes: Array.isArray(patch.nodes) ? patch.nodes : existing.nodes,
      postId: patch.postId !== undefined ? String(patch.postId) : existing.postId,
      scheduledAt: patch.scheduledAt !== undefined ? patch.scheduledAt : existing.scheduledAt,
      status: patch.status !== undefined ? String(patch.status) : existing.status,
      errorMessage: patch.errorMessage !== undefined ? String(patch.errorMessage) : existing.errorMessage,
    };
    this.db.prepare(`
      UPDATE autoflow_runs
      SET nodes_json = ?, post_id = ?, scheduled_at = ?, status = ?, error_message = ?, updated_at = ?
      WHERE id = ?
    `).run(
      JSON.stringify(next.nodes),
      next.postId,
      next.scheduledAt,
      next.status,
      next.errorMessage,
      nowIso(),
      id
    );
    return this.getAutoFlowRun(id);
  }

  getAutoFlowRun(id) {
    const row = this.db.prepare('SELECT * FROM autoflow_runs WHERE id = ?').get(id);
    return this.mapAutoFlowRow(row);
  }

  getAutoFlowRunByPostId(postId) {
    if (!postId) return null;
    const row = this.db.prepare('SELECT * FROM autoflow_runs WHERE post_id = ? ORDER BY created_at DESC LIMIT 1').get(postId);
    return this.mapAutoFlowRow(row);
  }

  listAutoFlowRuns(limit = 30) {
    const rows = this.db.prepare('SELECT * FROM autoflow_runs ORDER BY created_at DESC LIMIT ?').all(Number(limit) || 30);
    return rows.map((r) => this.mapAutoFlowRow(r));
  }

  /** Summary metrics & today's queue for the Dashboard Home screen. */
  getDashboardSummary() {
    const channels = this.listChannels();
    const posts = this.listPosts();
    const memories = this.listMemories({ activeOnly: true });
    const profile = extractCreatorProfile(memories);
    const now = new Date();
    const nowMs = now.getTime();
    const todayPrefix = now.toISOString().slice(0, 10);

    const scheduledPosts = posts.filter((p) => p.status === 'scheduled');
    const todayScheduled = scheduledPosts.filter((p) => (p.scheduledAt || '').startsWith(todayPrefix));
    const readySharePosts = posts.filter((p) => p.status === 'ready_share');
    const publishedPosts = posts.filter((p) => p.status === 'published');
    const activeChannels = channels.filter((c) => c.installed && c.enabled);
    const avgEngagementScore = activeChannels.length > 0
      ? Math.round(activeChannels.reduce((acc, c) => acc + (c.spec?.engagementScore || 85), 0) / activeChannels.length)
      : 0;

    const activePinWindows = posts.filter(
      (p) => p.pinWindowEndsAt && !p.pinCompletedAt && Date.parse(p.pinWindowEndsAt) > nowMs
    );

    return {
      stats: {
        totalPosts: posts.length,
        publishedCount: publishedPosts.length,
        scheduledCount: scheduledPosts.length,
        todayScheduledCount: todayScheduled.length,
        pendingShareCount: readySharePosts.length,
        totalAppsCount: channels.length,
        installedAppsCount: activeChannels.length,
        autoPostAppsCount: activeChannels.filter((c) => c.deliveryMode === 'direct_api' && c.directConfigured).length,
        avgEngagementScore,
        memoriesCount: memories.length,
        activePinWindowsCount: activePinWindows.length,
      },
      creatorProfile: profile,
      activePinWindows: activePinWindows.slice(0, 4),
      todayScheduled: todayScheduled.slice(0, 5),
      recentPosts: posts.slice(0, 6),
      channels,
    };
  }
}
