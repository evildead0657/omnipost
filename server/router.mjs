import fs from 'node:fs';
import path from 'node:path';
import { PLATFORM_CATEGORIES, PLATFORM_ORDER, PLATFORM_SPECS, resolvePlatformPayload, validatePlatformPayload } from './platforms.mjs';
import { dispatchPostSimultaneously, testActiveProvider } from './providers/index.mjs';
import { testAyrshareConnection } from './providers/ayrshare.mjs';
import { fetchPostizIntegrations } from './providers/postiz.mjs';
import { testDirectChannelConnection } from './providers/direct.mjs';
import { handleMediaUpload } from './media.mjs';
import { generateFull15PlatformKit, processVoiceCommand } from './voice-ai.mjs';
import {
  checkMoneyPrinterHealth,
  executeAutoFlowPipeline,
  parseAppFlowyInput,
  pollTelegramInbox,
} from './autoflow.mjs';
import {
  nowIso,
  parseCookies,
  readJsonBody,
  resolveSafePath,
  sendJson,
  signSessionToken,
  verifySessionToken,
} from './utils.mjs';

const STATIC_MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.ico': 'image/x-icon',
};

function serveFile(res, filePath, cacheControl = 'no-cache') {
  if (!filePath || !fs.existsSync(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  const stat = fs.statSync(filePath);
  if (!stat.isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': STATIC_MIME[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': cacheControl,
    'X-Content-Type-Options': 'nosniff',
  });
  fs.createReadStream(filePath).pipe(res);
}

function isAuthenticated(req, db) {
  const pinHash = db.getSettingRaw('pinHash', '');
  if (!pinHash) return true;
  const cookies = parseCookies(req.headers.cookie);
  const secret = db.getSettingRaw('sessionSecret', '');
  return verifySessionToken(cookies.omnipost_session, secret);
}

function isAllowedLocalOrigin(origin = '') {
  if (!origin) return false;
  return /^https:\/\/[a-z0-9.-]+\.antigem\.invalid$/i.test(origin)
    || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
}

export function createRequestHandler({ db, config, scheduler }) {
  return async function handleRequest(req, res) {
    const method = (req.method || 'GET').toUpperCase();
    const origin = String(req.headers.origin || '');
    if (isAllowedLocalOrigin(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-File-Name');
      res.setHeader('Vary', 'Origin');
    }

    if (method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = urlObj.pathname;
    if (process.env.OMNIPOST_REQUEST_LOG === '1' && pathname !== '/api/health') {
      console.log(`[${nowIso()}] ${method} ${pathname}`);
    }

    try {
      // --- Health & Auth ---
      if (method === 'GET' && pathname === '/api/health') {
        return sendJson(res, 200, {
          ok: true,
          app: 'omnipost',
          version: '2.0.0',
          time: nowIso(),
          provider: db.getSettingRaw('activeProvider', 'share_hub'),
        });
      }

      if (method === 'GET' && pathname === '/api/auth/status') {
        const pinEnabled = Boolean(db.getSettingRaw('pinHash', ''));
        return sendJson(res, 200, {
          pinEnabled,
          authenticated: isAuthenticated(req, db),
        });
      }

      if (method === 'POST' && pathname === '/api/auth/login') {
        const body = await readJsonBody(req);
        if (!db.verifyAccessPin(body.pin || '')) {
          return sendJson(res, 401, { error: 'Galat PIN dala gaya hai.' });
        }
        const token = signSessionToken(db.getSettingRaw('sessionSecret', ''));
        return sendJson(
          res,
          200,
          { ok: true },
          { 'Set-Cookie': `omnipost_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800` }
        );
      }

      if (method === 'POST' && pathname === '/api/auth/logout') {
        return sendJson(
          res,
          200,
          { ok: true },
          { 'Set-Cookie': 'omnipost_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' }
        );
      }

      if (pathname.startsWith('/api/') && !isAuthenticated(req, db)) {
        return sendJson(res, 401, { error: 'PIN lock active hai. Pehle unlock karein.', authRequired: true });
      }

      // --- Dashboard Home Summary ---
      if (method === 'GET' && pathname === '/api/dashboard') {
        return sendJson(res, 200, db.getDashboardSummary());
      }

      // --- Settings & Provider Hub ---
      if (method === 'GET' && pathname === '/api/settings') {
        return sendJson(res, 200, {
          settings: db.getPublicSettings(),
          platformSpecs: PLATFORM_SPECS,
          platformCategories: PLATFORM_CATEGORIES,
        });
      }

      if ((method === 'PUT' || method === 'PATCH') && pathname === '/api/settings') {
        const body = await readJsonBody(req);
        const settings = db.updateSettings(body);
        return sendJson(res, 200, { settings });
      }

      // --- Personal Memory Vault ---
      if (method === 'GET' && pathname === '/api/memories') {
        return sendJson(res, 200, { memories: db.listMemories() });
      }

      if (method === 'POST' && pathname === '/api/memories/sync') {
        const memories = db.syncMemoriesFromDisk();
        return sendJson(res, 200, { ok: true, memories });
      }

      if (method === 'POST' && pathname === '/api/memories') {
        const body = await readJsonBody(req);
        if (!body.content || !String(body.content).trim()) {
          return sendJson(res, 400, { error: 'Memory content zaroori hai.' });
        }
        const memory = db.createMemory(body);
        return sendJson(res, 201, { memory });
      }

      const memMatch = pathname.match(/^\/api\/memories\/([a-zA-Z0-9_]+)$/);
      if (memMatch && (method === 'PUT' || method === 'PATCH')) {
        const body = await readJsonBody(req);
        const memory = db.updateMemory(memMatch[1], body);
        return sendJson(res, memory ? 200 : 404, memory ? { memory } : { error: 'Memory not found' });
      }

      if (memMatch && method === 'DELETE') {
        const deleted = db.deleteMemory(memMatch[1]);
        return sendJson(res, deleted ? 200 : 404, deleted ? { ok: true } : { error: 'Memory not found' });
      }

      // --- On-Phone Memory-Aware Voice Assistant & 15-Platform Kit AI ---
      if (method === 'GET' && pathname === '/api/voice/history') {
        return sendJson(res, 200, { history: db.listVoiceLogs(25) });
      }

      if (method === 'POST' && pathname === '/api/voice/command') {
        const body = await readJsonBody(req);
        const memories = db.listMemories({ activeOnly: true });
        const channels = db.listChannels();
        const settings = db.getInternalSettings();
        const result = await processVoiceCommand({
          transcript: body.transcript || '',
          memories,
          channels,
          settings,
          activeDraft: body.activeDraft || {},
        });

        for (const act of result.actions || []) {
          if (act.type === 'save_memory' && act.memory) {
            act.savedMemory = db.createMemory(act.memory);
          } else if (act.type === 'set_theme' && act.theme) {
            db.updateSettings({ uiTheme: act.theme });
          }
        }

        db.logVoiceInteraction({
          transcript: body.transcript || '',
          replyText: result.replyText,
          engine: result.engine,
          actions: (result.actions || []).map((a) => a.type),
        });

        return sendJson(res, 200, {
          ...result,
          memories: db.listMemories(),
          settings: db.getPublicSettings(),
        });
      }

      if (method === 'POST' && pathname === '/api/voice/generate-kit') {
        const body = await readJsonBody(req);
        const memories = db.listMemories({ activeOnly: true });
        const channels = db.listChannels();
        const kit = generateFull15PlatformKit({
          topic: body.topic || 'Silent Discipline aur Consistency',
          contentType: body.contentType || 'carousel',
          theme: body.theme || 'Dark Fire',
          memories,
          channels,
        });
        return sendJson(res, 200, { ok: true, kit });
      }

      if (method === 'POST' && pathname === '/api/providers/test') {
        const result = await testActiveProvider(db);
        return sendJson(res, 200, result);
      }

      if (method === 'POST' && pathname === '/api/providers/sync-channels') {
        const settings = db.getInternalSettings();
        const provider = settings.activeProvider || 'share_hub';

        if (provider === 'postiz') {
          const syncRes = await fetchPostizIntegrations(settings);
          if (!syncRes.ok) {
            return sendJson(res, 400, syncRes);
          }
          const updated = [];
          for (const integ of syncRes.integrations) {
            const idKey = String(integ.identifier || '').toLowerCase();
            let mapTarget = null;
            if (idKey === 'x' || idKey === 'twitter') mapTarget = 'twitter';
            else if (idKey.startsWith('instagram')) mapTarget = 'instagram';
            else if (idKey.startsWith('linkedin')) mapTarget = 'linkedin';
            else {
              for (const pid of PLATFORM_ORDER) {
                const pzKey = PLATFORM_SPECS[pid]?.aggregatorKeys?.postiz;
                if (pzKey && idKey === pzKey) {
                  mapTarget = pid;
                  break;
                }
              }
            }
            if (mapTarget) {
              const ch = db.updateChannel(mapTarget, {
                installed: true,
                enabled: !integ.disabled,
                handle: integ.profile || integ.name || '',
                externalIntegrationId: integ.id || '',
                status: 'connected',
                lastTestedAt: nowIso(),
              });
              updated.push(ch);
            }
          }
          return sendJson(res, 200, {
            ok: true,
            provider,
            integrations: syncRes.integrations,
            channels: db.listChannels(),
            matchedCount: updated.length,
          });
        }

        if (provider === 'ayrshare') {
          const syncRes = await testAyrshareConnection(settings);
          if (!syncRes.ok) {
            return sendJson(res, 400, syncRes);
          }
          const networks = new Set(syncRes.activeSocialNetworks.map((s) => String(s).toLowerCase()));
          for (const platform of PLATFORM_ORDER) {
            const ayrKey = PLATFORM_SPECS[platform].aggregatorKeys.ayrshare;
            if (ayrKey && networks.has(ayrKey)) {
              db.updateChannel(platform, {
                installed: true,
                enabled: true,
                status: 'connected',
                lastTestedAt: nowIso(),
              });
            }
          }
          return sendJson(res, 200, {
            ok: true,
            provider,
            activeSocialNetworks: syncRes.activeSocialNetworks,
            channels: db.listChannels(),
          });
        }

        return sendJson(res, 200, {
          ok: true,
          provider,
          message: '1-Tap Phone Share Hub mein saare apps already ready hain!',
          channels: db.listChannels(),
        });
      }

      // --- Channels ("Apps") & Direct Free API Credentials ---
      if (method === 'GET' && pathname === '/api/channels') {
        return sendJson(res, 200, { channels: db.listChannels() });
      }

      const channelMatch = pathname.match(/^\/api\/channels\/([a-z]+)$/);
      if (channelMatch && (method === 'PATCH' || method === 'PUT')) {
        const platform = channelMatch[1];
        const body = await readJsonBody(req);
        const channel = db.updateChannel(platform, body);
        return sendJson(res, 200, { channel });
      }

      const channelCredsMatch = pathname.match(/^\/api\/channels\/([a-z]+)\/credentials$/);
      if (channelCredsMatch) {
        const platform = channelCredsMatch[1];
        if (!PLATFORM_SPECS[platform]) return sendJson(res, 404, { error: 'Platform not found' });

        if (method === 'PUT' || method === 'POST') {
          const body = await readJsonBody(req);
          db.saveChannelSecrets(platform, body);
          const enableDirect = body.enableDirect !== false;
          const channel = db.updateChannel(platform, {
            installed: true,
            enabled: true,
            deliveryMode: enableDirect ? 'direct_api' : 'share_hub',
            status: enableDirect ? 'connected' : 'ready_share',
          });
          return sendJson(res, 200, { ok: true, channel });
        }

        if (method === 'DELETE') {
          const channel = db.clearChannelSecrets(platform);
          return sendJson(res, 200, { ok: true, channel });
        }
      }

      const channelTestMatch = pathname.match(/^\/api\/channels\/([a-z]+)\/test$/);
      if (channelTestMatch && method === 'POST') {
        const platform = channelTestMatch[1];
        const existing = db.getChannel(platform);
        if (!existing) return sendJson(res, 404, { error: 'Platform not found' });
        const settings = db.getInternalSettings();
        const provider = settings.activeProvider || 'share_hub';

        let ok = existing.installed;
        let message = ok ? `${existing.displayName} 1-Tap Share ke liye ready hai.` : `${existing.displayName} installed nahi hai.`;
        let handlePatch = {};

        if (ok && existing.deliveryMode === 'direct_api' && platform !== 'whatsapp') {
          const creds = db.getChannelSecretsInternal(platform);
          const check = await testDirectChannelConnection(platform, creds, db);
          ok = check.ok;
          message = check.message || check.error || 'Connection checked';
          if (check.handle) handlePatch.handle = check.handle;
          if (check.suggestedAccountId && !creds.accountId) {
            db.saveChannelSecrets(platform, { accountId: check.suggestedAccountId });
          }
        } else if (ok && platform !== 'whatsapp' && provider === 'ayrshare') {
          const check = await testAyrshareConnection(settings);
          const ayrKey = PLATFORM_SPECS[platform].aggregatorKeys.ayrshare;
          ok = check.ok && check.activeSocialNetworks.includes(ayrKey);
          message = ok
            ? `${existing.displayName} Ayrshare par connected hai.`
            : (check.error || `${existing.displayName} Ayrshare dashboard mein link nahi hai.`);
        } else if (ok && platform !== 'whatsapp' && provider === 'postiz') {
          const check = await fetchPostizIntegrations(settings);
          ok = check.ok && Boolean(existing.externalIntegrationId);
          message = ok
            ? `${existing.displayName} Postiz integration (${existing.externalIntegrationId}) se mapped hai.`
            : (check.error || 'Postiz Integration ID missing hai. Sync Channels dabayein.');
        }

        const nextStatus = !existing.installed
          ? 'not_installed'
          : existing.deliveryMode === 'share_hub'
            ? 'ready_share'
            : (ok ? 'connected' : 'needs_setup');

        const channel = db.updateChannel(platform, {
          ...handlePatch,
          status: nextStatus,
          lastTestedAt: nowIso(),
        });
        return sendJson(res, 200, { ok, message, channel });
      }

      // --- Media Library ---
      if (method === 'GET' && pathname === '/api/media') {
        return sendJson(res, 200, { media: db.listMedia() });
      }

      if (method === 'POST' && pathname === '/api/media/upload') {
        const asset = await handleMediaUpload(req, urlObj, db, config);
        return sendJson(res, 201, { media: asset });
      }

      const mediaMatch = pathname.match(/^\/api\/media\/([a-zA-Z0-9_]+)$/);
      if (mediaMatch && method === 'DELETE') {
        const deleted = db.deleteMedia(mediaMatch[1]);
        return sendJson(res, deleted ? 200 : 404, deleted ? { ok: true } : { error: 'Media not found' });
      }

      // --- Templates ---
      if (method === 'GET' && pathname === '/api/templates') {
        return sendJson(res, 200, { templates: db.listTemplates() });
      }

      if (method === 'POST' && pathname === '/api/templates') {
        const body = await readJsonBody(req);
        if (!body.name || !body.content) {
          return sendJson(res, 400, { error: 'Template name aur content dono zaroori hain.' });
        }
        const template = db.createTemplate(body);
        return sendJson(res, 201, { template });
      }

      const tplMatch = pathname.match(/^\/api\/templates\/([a-zA-Z0-9_]+)$/);
      if (tplMatch && method === 'DELETE') {
        const deleted = db.deleteTemplate(tplMatch[1]);
        return sendJson(res, deleted ? 200 : 404, deleted ? { ok: true } : { error: 'Template not found' });
      }

      // --- Posts, Launch Deck & Simultaneous Dispatch ---
      if (method === 'GET' && pathname === '/api/posts') {
        const status = urlObj.searchParams.get('status') || null;
        return sendJson(res, 200, { posts: db.listPosts(status) });
      }

      if (method === 'POST' && pathname === '/api/posts/validate') {
        const body = await readJsonBody(req);
        const channels = new Map(db.listChannels().map((c) => [c.platform, c]));
        const media = db.getMediaByIds(body.mediaIds || []);
        const targets = Array.isArray(body.targetPlatforms) ? body.targetPlatforms : [];
        const checks = {};
        for (const p of targets) {
          const resolved = resolvePlatformPayload(body, p, channels.get(p), media);
          checks[p] = {
            ...validatePlatformPayload(resolved, body.contentType || 'text'),
            resolvedTextLength: resolved.text.length,
            imagesCount: resolved.images.length,
            videosCount: resolved.videos.length,
          };
        }
        return sendJson(res, 200, { checks });
      }

      if (method === 'POST' && pathname === '/api/posts') {
        const body = await readJsonBody(req);
        const action = body.action || 'draft'; // 'draft' | 'publish_now' | 'schedule'
        const targetPlatforms = Array.isArray(body.targetPlatforms) ? body.targetPlatforms : [];

        if (action !== 'draft' && targetPlatforms.length === 0) {
          return sendJson(res, 400, { error: 'Kam se kam ek app select karein.' });
        }

        if (action === 'schedule') {
          if (!body.scheduledAt || Number.isNaN(Date.parse(body.scheduledAt))) {
            return sendJson(res, 400, { error: 'Valid schedule date/time select karein.' });
          }
        }

        const post = db.createPost({
          ...body,
          status: action === 'publish_now' ? 'publishing' : action === 'schedule' ? 'scheduled' : 'draft',
        });

        if (action === 'publish_now') {
          const outcome = await dispatchPostSimultaneously(db, post);
          return sendJson(res, 201, outcome);
        }

        if (action === 'schedule' && body.scheduleMode === 'provider') {
          const outcome = await dispatchPostSimultaneously(db, post, { scheduledAt: body.scheduledAt });
          return sendJson(res, 201, outcome);
        }

        return sendJson(res, 201, { post, results: post.results });
      }

      const postMarkSharedMatch = pathname.match(/^\/api\/posts\/([a-zA-Z0-9_]+)\/mark-shared$/);
      if (postMarkSharedMatch && method === 'POST') {
        const body = await readJsonBody(req);
        if (!body.platform) return sendJson(res, 400, { error: 'Platform name zaroori hai.' });
        const post = db.markPlatformShared(postMarkSharedMatch[1], body.platform);
        return sendJson(res, post ? 200 : 404, post ? { post } : { error: 'Post or result not found' });
      }

      const postPinDoneMatch = pathname.match(/^\/api\/posts\/([a-zA-Z0-9_]+)\/mark-pin-done$/);
      if (postPinDoneMatch && method === 'POST') {
        const post = db.markPostPinDone(postPinDoneMatch[1]);
        return sendJson(res, post ? 200 : 404, post ? { post } : { error: 'Post not found' });
      }

      const postPublishMatch = pathname.match(/^\/api\/posts\/([a-zA-Z0-9_]+)\/publish$/);
      if (postPublishMatch && method === 'POST') {
        const existing = db.getPost(postPublishMatch[1]);
        if (!existing) return sendJson(res, 404, { error: 'Post not found' });
        const body = await readJsonBody(req).catch(() => ({}));
        const platformsOverride = Array.isArray(body.platforms) && body.platforms.length > 0
          ? body.platforms
          : null;
        db.updatePost(existing.id, { status: 'publishing' });
        const outcome = await dispatchPostSimultaneously(db, db.getPost(existing.id), { platformsOverride });
        return sendJson(res, 200, outcome);
      }

      const postRetryMatch = pathname.match(/^\/api\/posts\/([a-zA-Z0-9_]+)\/retry$/);
      if (postRetryMatch && method === 'POST') {
        const existing = db.getPost(postRetryMatch[1]);
        if (!existing) return sendJson(res, 404, { error: 'Post not found' });
        const failedPlatforms = existing.results
          .filter((r) => r.status === 'failed')
          .map((r) => r.platform);
        const targets = failedPlatforms.length > 0 ? failedPlatforms : existing.targetPlatforms;
        const outcome = await dispatchPostSimultaneously(db, existing, { platformsOverride: targets });
        return sendJson(res, 200, outcome);
      }

      if (method === 'POST' && pathname === '/api/scheduler/tick') {
        const processed = await scheduler.tick();
        return sendJson(res, 200, { ok: true, processedCount: processed.length, processed });
      }

      // --- n8n-Style AutoFlow Automation Pipeline ---
      if (method === 'GET' && pathname === '/api/autoflow/state') {
        const flowConfig = db.getAutoFlowConfig();
        const moneyPrinter = await checkMoneyPrinterHealth(flowConfig.moneyPrinterUrl);
        return sendJson(res, 200, {
          config: flowConfig,
          runs: db.listAutoFlowRuns(30),
          moneyPrinter,
        });
      }

      if ((method === 'PUT' || method === 'PATCH') && pathname === '/api/autoflow/config') {
        const body = await readJsonBody(req);
        const updated = db.saveAutoFlowConfig(body);
        return sendJson(res, 200, { ok: true, config: updated });
      }

      if (method === 'POST' && pathname === '/api/autoflow/parse-appflowy') {
        const body = await readJsonBody(req);
        const items = parseAppFlowyInput(body.text || '');
        return sendJson(res, 200, { ok: true, count: items.length, items });
      }

      if (method === 'POST' && pathname === '/api/autoflow/run') {
        const body = await readJsonBody(req);
        const items = Array.isArray(body.items) && body.items.length > 0
          ? body.items
          : [{
              topic: body.topic || body.title || 'Silent Discipline aur Consistency',
              title: body.title || '',
              masterContent: body.masterContent || '',
              contentType: body.contentType,
              theme: body.theme,
              mediaIds: body.mediaIds,
              targetPlatforms: body.targetPlatforms,
              generateVideo: body.generateVideo,
              scheduleMode: body.scheduleMode || 'auto_slot',
              scheduledAt: body.scheduledAt,
              sourceType: body.sourceType || 'manual',
            }];

        const executed = [];
        for (const item of items.slice(0, 20)) {
          const resItem = await executeAutoFlowPipeline({
            db,
            config,
            input: {
              ...item,
              generateVideo: item.generateVideo !== undefined ? item.generateVideo : body.generateVideo,
              scheduleMode: item.scheduleMode || body.scheduleMode || 'auto_slot',
              theme: item.theme || body.theme,
              targetPlatforms: item.targetPlatforms || body.targetPlatforms,
              sourceType: item.sourceType || body.sourceType || 'manual',
            },
          });
          executed.push(resItem);
        }
        return sendJson(res, 201, {
          ok: true,
          count: executed.length,
          runs: executed.map((e) => e.run),
          posts: executed.map((e) => e.post),
        });
      }

      if (method === 'POST' && pathname === '/api/autoflow/telegram-sync') {
        const result = await pollTelegramInbox({ db, config });
        return sendJson(res, 200, result);
      }

      const postMatch = pathname.match(/^\/api\/posts\/([a-zA-Z0-9_]+)$/);
      if (postMatch && method === 'GET') {
        const post = db.getPost(postMatch[1]);
        return sendJson(res, post ? 200 : 404, post ? { post } : { error: 'Post not found' });
      }

      if (postMatch && (method === 'PUT' || method === 'PATCH')) {
        const body = await readJsonBody(req);
        const updated = db.updatePost(postMatch[1], body);
        return sendJson(res, updated ? 200 : 404, updated ? { post: updated } : { error: 'Post not found' });
      }

      if (postMatch && method === 'DELETE') {
        const deleted = db.deletePost(postMatch[1]);
        return sendJson(res, deleted ? 200 : 404, deleted ? { ok: true } : { error: 'Post not found' });
      }

      // --- Uploaded Media Files ---
      if (method === 'GET' && pathname.startsWith('/uploads/')) {
        const rel = decodeURIComponent(pathname.slice('/uploads/'.length));
        const filePath = resolveSafePath(config.uploadsDir, rel);
        return serveFile(res, filePath, 'public, max-age=3600');
      }

      // --- Static Frontend Files ---
      if (method === 'GET') {
        const rel = pathname === '/' ? 'index.html' : decodeURIComponent(pathname.slice(1));
        const safePath = resolveSafePath(config.publicDir, rel);
        if (safePath && fs.existsSync(safePath) && fs.statSync(safePath).isFile()) {
          return serveFile(res, safePath, 'no-store, no-cache, must-revalidate');
        }
        if (!path.extname(pathname)) {
          return serveFile(res, path.join(config.publicDir, 'index.html'), 'no-store, no-cache, must-revalidate');
        }
      }

      return sendJson(res, 404, { error: 'Route not found' });
    } catch (err) {
      const code = err.statusCode || 500;
      if (code >= 500) {
        console.error('[OmniPost Error]', method, pathname, err);
      }
      return sendJson(res, code, { error: err.message || 'Internal server error' });
    }
  };
}
