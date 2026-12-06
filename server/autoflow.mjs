import fs from 'node:fs';
import path from 'node:path';
import { PLATFORM_SPECS } from './platforms.mjs';
import { dispatchPostSimultaneously, computeAggregateStatus } from './providers/index.mjs';
import { generateFull15PlatformKit } from './voice-ai.mjs';
import { makeId, nowIso } from './utils.mjs';

/**
 * Parse a single CSV line supporting quoted cells and escaped double quotes.
 */
function parseCsvRow(line) {
  const cells = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

/**
 * Parse AppFlowy Markdown, CSV table export, or plain lines into workflow items.
 * @param {string} rawText
 * @returns {Array<{ topic: string, masterContent: string, contentType: string }>}
 */
export function parseAppFlowyInput(rawText = '') {
  const text = String(rawText || '').replace(/\r\n/g, '\n').trim();
  if (!text) return [];

  const lines = text.split('\n');
  const firstNonEmpty = lines.find((l) => l.trim().length > 0)?.trim() || '';

  // 1. Detect AppFlowy CSV export (header row or multi-column comma rows)
  if (firstNonEmpty.includes(',') && /^(title|topic|name|hook|idea|content|type|status)/i.test(firstNonEmpty)) {
    const header = parseCsvRow(firstNonEmpty).map((h) => h.toLowerCase());
    const findCol = (candidates) => {
      for (const candidate of candidates) {
        const idx = header.indexOf(candidate);
        if (idx >= 0) return idx;
      }
      return -1;
    };
    const topicIdx = findCol(['topic', 'subject', 'idea', 'title', 'name']);
    const bodyIdx = findCol(['content', 'script', 'caption', 'body', 'description', 'notes']);
    const typeIdx = findCol(['type', 'content_type', 'contenttype', 'format']);
    const statusIdx = findCol(['status']);

    const startLineIdx = lines.findIndex((l) => l.trim() === firstNonEmpty) + 1;
    const items = [];
    for (let i = startLineIdx; i < lines.length; i += 1) {
      const raw = lines[i].trim();
      if (!raw) continue;
      const cols = parseCsvRow(raw);
      const rowStatus = statusIdx >= 0 ? (cols[statusIdx] || '').toLowerCase() : '';
      if (rowStatus && ['posted', 'published', 'done', 'archived'].includes(rowStatus)) continue;

      const topic = (topicIdx >= 0 ? cols[topicIdx] : cols[0]) || '';
      const masterContent = bodyIdx >= 0 ? (cols[bodyIdx] || '') : '';
      const rawType = typeIdx >= 0 ? (cols[typeIdx] || '').toLowerCase() : '';
      const contentType = rawType.includes('video') || rawType.includes('reel') || rawType.includes('short')
        ? 'short_video'
        : rawType.includes('text')
          ? 'text'
          : 'carousel';

      if (topic.trim() || masterContent.trim()) {
        items.push({
          topic: (topic || masterContent.slice(0, 60)).trim(),
          masterContent: masterContent.trim(),
          contentType,
        });
      }
    }
    if (items.length > 0) return items;
  }

  // 2. Detect Markdown sections (# Heading / ## Heading / ---)
  const hasMarkdownHeadings = lines.some((l) => /^#{1,3}\s+/.test(l.trim()));
  if (hasMarkdownHeadings) {
    const sections = [];
    let current = null;
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (line === '---') {
        if (current && (current.topic || current.body.length > 0)) sections.push(current);
        current = null;
        continue;
      }
      const hMatch = line.match(/^#{1,3}\s+(.+)$/);
      if (hMatch) {
        if (current && (current.topic || current.body.length > 0)) sections.push(current);
        current = { topic: hMatch[1].trim(), body: [] };
      } else if (line) {
        if (!current) current = { topic: '', body: [] };
        const cleaned = line.replace(/^[-*]\s+(\[[ xX]\]\s*)?/, '');
        if (cleaned) current.body.push(cleaned);
      }
    }
    if (current && (current.topic || current.body.length > 0)) sections.push(current);
    if (sections.length > 0) {
      return sections.map((sec) => ({
        topic: sec.topic || sec.body[0]?.slice(0, 70) || 'Mindset Post',
        masterContent: sec.body.join('\n').trim(),
        contentType: 'carousel',
      }));
    }
  }

  // 3. Fallback: bullet items or one topic per line
  const items = [];
  for (const rawLine of lines) {
    const cleaned = rawLine.trim().replace(/^[-*]\s+(\[[ xX]\]\s*)?/, '').trim();
    if (!cleaned) continue;
    items.push({
      topic: cleaned.slice(0, 120),
      masterContent: '',
      contentType: 'carousel',
    });
  }
  return items;
}

/**
 * Compute the next available schedule slot (default IST daily slots) avoiding existing scheduled posts.
 */
export function computeNextAutoSlot({
  existingPosts = [],
  slots = ['09:00', '19:30'],
  intervalHours = 12,
  tzOffsetMinutes = 330,
  nowMs = Date.now(),
} = {}) {
  const occupiedMs = existingPosts
    .filter((p) => p && (p.status === 'scheduled' || p.status === 'publishing') && p.scheduledAt)
    .map((p) => Date.parse(p.scheduledAt))
    .filter((t) => Number.isFinite(t));

  const minTargetMs = nowMs + 5 * 60 * 1000;
  const parsedSlots = (Array.isArray(slots) && slots.length > 0 ? slots : ['09:00', '19:30'])
    .map((s) => {
      const m = String(s).trim().match(/^(\d{2}):(\d{2})$/);
      if (!m) return null;
      return { hh: Number(m[1]), mm: Number(m[2]) };
    })
    .filter((s) => s && s.hh >= 0 && s.hh <= 23 && s.mm >= 0 && s.mm <= 59)
    .sort((a, b) => (a.hh * 60 + a.mm) - (b.hh * 60 + b.mm));

  const activeSlots = parsedSlots.length > 0 ? parsedSlots : [{ hh: 9, mm: 0 }, { hh: 19, mm: 30 }];
  const offsetMs = tzOffsetMinutes * 60 * 1000;
  const localNow = new Date(nowMs + offsetMs);
  const baseUtcMidnightLocal = Date.UTC(
    localNow.getUTCFullYear(),
    localNow.getUTCMonth(),
    localNow.getUTCDate(),
    0,
    0,
    0,
    0
  );

  for (let dayOffset = 0; dayOffset < 45; dayOffset += 1) {
    for (const slot of activeSlots) {
      const candidateLocalMs = baseUtcMidnightLocal + dayOffset * 86400000 + (slot.hh * 60 + slot.mm) * 60000;
      const candidateUtcMs = candidateLocalMs - offsetMs;
      if (candidateUtcMs < minTargetMs) continue;
      const collides = occupiedMs.some((t) => Math.abs(t - candidateUtcMs) < 45 * 60 * 1000);
      if (!collides) {
        return new Date(candidateUtcMs).toISOString();
      }
    }
  }

  let fallbackMs = nowMs + Math.max(1, Number(intervalHours) || 12) * 3600000;
  while (occupiedMs.some((t) => Math.abs(t - fallbackMs) < 45 * 60 * 1000)) {
    fallbackMs += Math.max(1, Number(intervalHours) || 12) * 3600000;
  }
  return new Date(fallbackMs).toISOString();
}

function sanitizeKitOverrides(kit) {
  const overrides = { ...(kit.platformOverrides || {}) };
  if (overrides.twitter) {
    const tw = { ...overrides.twitter };
    const tags = String(tw.hashtags || '').trim();
    const maxBody = Math.max(80, 265 - (tags ? tags.length + 2 : 0));
    const content = String(tw.content || '').trim();
    if (content.length > maxBody) {
      tw.content = `${content.slice(0, maxBody - 3).trimEnd()}...`;
    }
    tw.cta = '';
    overrides.twitter = tw;
  }
  if (overrides.youtube) {
    const yt = { ...overrides.youtube };
    if (!yt.title || !String(yt.title).trim()) {
      yt.title = String(kit.masterTitle || kit.topic || 'Short Video').slice(0, 100);
    }
    overrides.youtube = yt;
  }
  return overrides;
}

export async function checkMoneyPrinterHealth(moneyPrinterUrl = 'http://127.0.0.1:8080', fetchImpl = fetch) {
  const base = String(moneyPrinterUrl || 'http://127.0.0.1:8080').replace(/\/+$/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 900);
  try {
    const res = await fetchImpl(`${base}/docs`, { signal: controller.signal });
    return { ok: res.ok, url: base, status: res.status };
  } catch (err) {
    return { ok: false, url: base, error: err.message };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Call MoneyPrinterTurbo API to generate a vertical short video and save it into OmniPost media library.
 */
export async function generateVideoWithMoneyPrinter({
  topic,
  script = '',
  moneyPrinterUrl = 'http://127.0.0.1:8080',
  db,
  config,
  fetchImpl = fetch,
  pollIntervalMs = 2000,
  maxPollAttempts = 45,
}) {
  const base = String(moneyPrinterUrl || 'http://127.0.0.1:8080').replace(/\/+$/, '');
  const submitRes = await fetchImpl(`${base}/api/v1/videos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      video_subject: topic,
      video_script: script || '',
      video_aspect: '9:16',
      video_concat_mode: 'random',
      voice_name: 'en-US-AriaNeural-Female',
      subtitle_enabled: true,
    }),
  });
  const submitData = await submitRes.json().catch(() => ({}));
  if (!submitRes.ok) {
    throw new Error(submitData.message || submitData.detail || `MoneyPrinter API error (${submitRes.status})`);
  }
  const taskId = submitData?.data?.task_id || submitData?.task_id;
  if (!taskId) {
    throw new Error('MoneyPrinter did not return a task_id');
  }

  let videoUrl = '';
  for (let i = 0; i < maxPollAttempts; i += 1) {
    if (i > 0 && pollIntervalMs > 0) {
      await new Promise((r) => setTimeout(r, pollIntervalMs));
    }
    const taskRes = await fetchImpl(`${base}/api/v1/tasks/${encodeURIComponent(taskId)}`);
    const taskJson = await taskRes.json().catch(() => ({}));
    const state = taskJson?.data || taskJson;
    const videos = state?.videos || [];
    if (state?.state === 1 && videos.length > 0) {
      videoUrl = videos[0];
      break;
    }
    if (state?.state === -1) {
      throw new Error(state?.message || 'MoneyPrinter video task failed');
    }
  }

  if (!videoUrl) {
    throw new Error('MoneyPrinter video generation timed out');
  }

  const resolvedVideoUrl = /^https?:\/\//i.test(videoUrl) ? videoUrl : `${base}${videoUrl.startsWith('/') ? '' : '/'}${videoUrl}`;
  const fileResp = await fetchImpl(resolvedVideoUrl);
  if (!fileResp.ok) {
    throw new Error(`Could not download MoneyPrinter video (${fileResp.status})`);
  }
  const buf = Buffer.from(await fileResp.arrayBuffer());
  const assetId = makeId('med');
  const filename = `${assetId}.mp4`;
  const localPath = path.join(config.uploadsDir, filename);
  fs.mkdirSync(config.uploadsDir, { recursive: true });
  fs.writeFileSync(localPath, buf);

  return db.createMedia({
    id: assetId,
    filename,
    originalName: `${topic.slice(0, 40).replace(/[^a-zA-Z0-9_-]+/g, '_') || 'autoflow'}.mp4`,
    mimeType: 'video/mp4',
    sizeBytes: buf.length,
    mediaKind: 'video',
    localPath,
  });
}

function makeNode(id, label, status = 'pending', summary = '') {
  return { id, label, status, summary, updatedAt: nowIso() };
}

function patchNode(nodes, id, patch) {
  return nodes.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: nowIso() } : n));
}

/**
 * Execute the 5-node n8n-style AutoFlow pipeline:
 * 1. Trigger/Input -> 2. AI 15-App Kit -> 3. Optional Video Gen -> 4. Auto-Schedule -> 5. Auto-Publish
 */
export async function executeAutoFlowPipeline({
  db,
  config,
  input = {},
  fetchImpl = fetch,
} = {}) {
  const flowConfig = db.getAutoFlowConfig();
  const topic = String(input.topic || input.title || '').trim() || 'Silent Discipline aur Consistency';
  const sourceType = String(input.sourceType || 'manual');
  const mediaIds = Array.isArray(input.mediaIds) ? input.mediaIds.filter(Boolean) : [];
  const requestedMode = input.scheduleMode || 'auto_slot'; // 'auto_slot' | 'now' | 'custom'
  const generateVideo = input.generateVideo !== undefined ? Boolean(input.generateVideo) : flowConfig.autoGenerateVideo;
  const contentType = input.contentType || (mediaIds.length > 0 || generateVideo ? 'short_video' : flowConfig.defaultContentType);
  const theme = input.theme || flowConfig.defaultTheme || 'Dark Fire';

  let nodes = [
    makeNode('1_trigger', '1. Input Trigger', 'done', `${sourceType}: ${topic}`),
    makeNode('2_ai_kit', '2. AI 15-App Kit', 'running', 'Generating captions, hooks & #tags...'),
    makeNode('3_video_gen', '3. Video Generator', 'pending', 'Waiting...'),
    makeNode('4_auto_schedule', '4. Smart Schedule', 'pending', 'Waiting...'),
    makeNode('5_auto_publish', '5. Auto-Publish', 'pending', 'Waiting...'),
  ];

  let run = db.createAutoFlowRun({
    sourceType,
    inputTopic: topic,
    inputMediaId: mediaIds[0] || '',
    nodes,
    status: 'running',
  });

  try {
    // Node 2: Generate memory-aware 15-platform kit
    const memories = db.listMemories({ activeOnly: true });
    const channels = db.listChannels();
    const kit = generateFull15PlatformKit({ topic, contentType, theme, memories, channels });
    const overrides = sanitizeKitOverrides(kit);
    const masterContent = String(input.masterContent || '').trim() || kit.masterCaption;
    const title = String(input.title || '').trim() || kit.masterTitle;

    const enabledChannels = channels.filter((c) => c.installed && c.enabled).map((c) => c.platform);
    let targetPlatforms = Array.isArray(input.targetPlatforms) && input.targetPlatforms.length > 0
      ? input.targetPlatforms
      : (flowConfig.defaultTargets && flowConfig.defaultTargets.length > 0 ? flowConfig.defaultTargets : enabledChannels);

    nodes = patchNode(nodes, '2_ai_kit', {
      status: 'done',
      summary: `Generated ${Object.keys(overrides).length}-app kit (${theme})`,
    });
    run = db.updateAutoFlowRun(run.id, { nodes });

    // Node 3: Optional MoneyPrinterTurbo video generation
    const finalMediaIds = [...mediaIds];
    if (finalMediaIds.length === 0 && generateVideo) {
      nodes = patchNode(nodes, '3_video_gen', { status: 'running', summary: 'Calling MoneyPrinterTurbo...' });
      run = db.updateAutoFlowRun(run.id, { nodes });
      try {
        const asset = await generateVideoWithMoneyPrinter({
          topic,
          script: masterContent,
          moneyPrinterUrl: flowConfig.moneyPrinterUrl,
          db,
          config,
          fetchImpl,
        });
        finalMediaIds.push(asset.id);
        nodes = patchNode(nodes, '3_video_gen', {
          status: 'done',
          summary: `Video ready (${asset.originalName})`,
        });
      } catch (vidErr) {
        nodes = patchNode(nodes, '3_video_gen', {
          status: 'error',
          summary: `Skipped video: ${vidErr.message}`,
        });
      }
    } else if (finalMediaIds.length > 0) {
      nodes = patchNode(nodes, '3_video_gen', {
        status: 'done',
        summary: `Attached ${finalMediaIds.length} uploaded media file(s)`,
      });
    } else {
      nodes = patchNode(nodes, '3_video_gen', {
        status: 'skipped',
        summary: 'No media attached (MoneyPrinter off)',
      });
    }
    run = db.updateAutoFlowRun(run.id, { nodes });

    // When publishing immediately without media, restrict automatic targets to text-friendly platforms unless user forced targets
    const mediaAssets = db.getMediaByIds(finalMediaIds);
    const hasMedia = mediaAssets.length > 0;
    const hasVideo = mediaAssets.some((m) => m.mediaKind === 'video');
    if (!hasMedia && !Array.isArray(input.targetPlatforms)) {
      targetPlatforms = targetPlatforms.filter((p) => !PLATFORM_SPECS[p]?.requiresMedia);
    } else if (hasMedia && !hasVideo && !Array.isArray(input.targetPlatforms)) {
      targetPlatforms = targetPlatforms.filter((p) => !PLATFORM_SPECS[p]?.requiresVideo);
    }
    if (targetPlatforms.length === 0) {
      targetPlatforms = enabledChannels.filter((p) => !PLATFORM_SPECS[p]?.requiresMedia);
    }

    // Node 4: Schedule or Prepare Immediate Publish
    let scheduledAt = null;
    let postStatus = 'scheduled';
    if (requestedMode === 'now') {
      postStatus = 'publishing';
      nodes = patchNode(nodes, '4_auto_schedule', { status: 'done', summary: 'Immediate dispatch selected' });
    } else {
      scheduledAt = requestedMode === 'custom' && input.scheduledAt
        ? input.scheduledAt
        : computeNextAutoSlot({
            existingPosts: db.listPosts(),
            slots: flowConfig.slots,
            intervalHours: flowConfig.intervalHours,
          });
      nodes = patchNode(nodes, '4_auto_schedule', {
        status: 'done',
        summary: `Queued for ${scheduledAt}`,
      });
    }

    const post = db.createPost({
      title,
      masterContent,
      hashtags: kit.masterHashtags,
      contentType: hasVideo ? 'short_video' : (hasMedia ? 'carousel' : 'text'),
      mediaIds: finalMediaIds,
      platformOverrides: overrides,
      targetPlatforms,
      scheduleMode: 'local',
      scheduledAt,
      status: postStatus,
    });

    run = db.updateAutoFlowRun(run.id, { nodes, postId: post.id, scheduledAt });

    // Node 5: Dispatch Now or Arm Scheduler
    let outcome = null;
    if (requestedMode === 'now') {
      outcome = await dispatchPostSimultaneously(db, post);
      const finalStatus = outcome.post.status;
      nodes = patchNode(nodes, '5_auto_publish', {
        status: finalStatus === 'failed' ? 'error' : 'done',
        summary: `Dispatched (${finalStatus}) across ${targetPlatforms.length} apps`,
      });
      run = db.updateAutoFlowRun(run.id, {
        nodes,
        status: finalStatus === 'failed' ? 'failed' : 'completed',
      });
    } else {
      const directCount = channels.filter(
        (c) => targetPlatforms.includes(c.platform) && c.deliveryMode === 'direct_api' && c.directConfigured
      ).length;
      nodes = patchNode(nodes, '5_auto_publish', {
        status: 'armed',
        summary: `Armed (${targetPlatforms.length} apps: ${directCount} Direct API + ${targetPlatforms.length - directCount} 1-Tap)`,
      });
      run = db.updateAutoFlowRun(run.id, { nodes, status: 'scheduled' });
    }

    return { run, post: outcome ? outcome.post : post, outcome };
  } catch (err) {
    nodes = nodes.map((n) => (n.status === 'running' ? { ...n, status: 'error', summary: err.message } : n));
    run = db.updateAutoFlowRun(run.id, {
      nodes,
      status: 'failed',
      errorMessage: err.message,
    });
    throw Object.assign(err, { autoflowRun: run });
  }
}

/**
 * Sync an AutoFlow run record after the background scheduler executes its post.
 */
export function syncAutoFlowRunForPost(db, outcome) {
  const post = outcome?.post;
  if (!post) return null;
  const run = db.getAutoFlowRunByPostId(post.id);
  if (!run) return null;

  const status = post.status || computeAggregateStatus(outcome.results || []);
  const nodes = patchNode(run.nodes, '5_auto_publish', {
    status: status === 'failed' ? 'error' : 'done',
    summary: `Executed at ${nowIso()}: ${status}`,
  });
  return db.updateAutoFlowRun(run.id, {
    nodes,
    status: status === 'failed' ? 'failed' : 'completed',
  });
}

/**
 * Poll configured Telegram Bot inbox for incoming topics/videos and trigger AutoFlow automatically.
 */
export async function pollTelegramInbox({ db, config, fetchImpl = fetch } = {}) {
  const settings = db.getInternalSettings();
  const token = settings.autoflowTelegramToken || '';
  if (!token) {
    throw Object.assign(new Error('Telegram Trigger Bot Token configured nahi hai.'), { statusCode: 400 });
  }
  const flowConfig = db.getAutoFlowConfig();
  const offset = flowConfig.telegramOffset ? flowConfig.telegramOffset + 1 : 0;
  const url = `https://api.telegram.org/bot${token}/getUpdates?timeout=1&offset=${offset}`;
  const resp = await fetchImpl(url);
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data.ok) {
    throw new Error(data.description || `Telegram API error (${resp.status})`);
  }

  const updates = Array.isArray(data.result) ? data.result : [];
  let maxUpdateId = flowConfig.telegramOffset || 0;
  const triggered = [];

  for (const upd of updates) {
    if (upd.update_id > maxUpdateId) maxUpdateId = upd.update_id;
    const msg = upd.message || upd.channel_post;
    if (!msg) continue;

    const text = (msg.caption || msg.text || '').trim();
    const mediaIds = [];
    const fileId = msg.video?.file_id || (Array.isArray(msg.photo) && msg.photo.length > 0 ? msg.photo[msg.photo.length - 1].file_id : '');

    if (fileId) {
      try {
        const gfRes = await fetchImpl(`https://api.telegram.org/bot${token}/getFile?file_id=${encodeURIComponent(fileId)}`);
        const gfJson = await gfRes.json().catch(() => ({}));
        const filePath = gfJson?.result?.file_path;
        if (filePath) {
          const dlRes = await fetchImpl(`https://api.telegram.org/file/bot${token}/${filePath}`);
          if (dlRes.ok) {
            const buf = Buffer.from(await dlRes.arrayBuffer());
            const isVid = Boolean(msg.video);
            const ext = path.extname(filePath) || (isVid ? '.mp4' : '.jpg');
            const assetId = makeId('med');
            const filename = `${assetId}${ext}`;
            const localPath = path.join(config.uploadsDir, filename);
            fs.mkdirSync(config.uploadsDir, { recursive: true });
            fs.writeFileSync(localPath, buf);
            const asset = db.createMedia({
              id: assetId,
              filename,
              originalName: path.basename(filePath),
              mimeType: isVid ? 'video/mp4' : 'image/jpeg',
              sizeBytes: buf.length,
              mediaKind: isVid ? 'video' : 'image',
              localPath,
            });
            mediaIds.push(asset.id);
          }
        }
      } catch {
        // Proceed with text even if media fetch fails
      }
    }

    if (!text && mediaIds.length === 0) continue;
    const result = await executeAutoFlowPipeline({
      db,
      config,
      fetchImpl,
      input: {
        sourceType: 'telegram_bot',
        topic: text || 'Telegram Media Drop',
        masterContent: text,
        mediaIds,
        scheduleMode: 'auto_slot',
      },
    });
    triggered.push(result.run);
  }

  if (maxUpdateId > (flowConfig.telegramOffset || 0)) {
    db.saveAutoFlowConfig({ telegramOffset: maxUpdateId });
  }

  return { ok: true, checkedCount: updates.length, triggeredCount: triggered.length, runs: triggered };
}
