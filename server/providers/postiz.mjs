import { openAsBlob } from 'node:fs';
import { nowIso } from '../utils.mjs';
import { validatePlatformPayload } from '../platforms.mjs';

function getBaseUrl(settings) {
  return (settings.postizBaseUrl || 'https://api.postiz.com/public/v1').replace(/\/+$/, '');
}

/** Fetch connected social integrations from Postiz Public API v1. */
export async function fetchPostizIntegrations(settings) {
  if (!settings.postizApiKey) {
    return { ok: false, error: 'Postiz API Key set nahi hai.', integrations: [] };
  }

  const baseUrl = getBaseUrl(settings);
  const resp = await fetch(`${baseUrl}/integrations`, {
    method: 'GET',
    headers: { Authorization: settings.postizApiKey },
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    return {
      ok: false,
      error: data.message || `Postiz error (${resp.status})`,
      integrations: [],
    };
  }

  const list = Array.isArray(data) ? data : (Array.isArray(data.integrations) ? data.integrations : []);
  return { ok: true, integrations: list };
}

async function resolvePostizMedia(asset, settings, db) {
  if (asset.remoteCache?.postiz?.path && asset.remoteCache?.postiz?.id) {
    return asset.remoteCache.postiz;
  }

  const baseUrl = getBaseUrl(settings);
  const blob = await openAsBlob(asset.localPath, { type: asset.mimeType });
  const form = new FormData();
  form.append('adjust', 'false');
  form.append('file', blob, asset.originalName || asset.filename);

  const resp = await fetch(`${baseUrl}/upload`, {
    method: 'POST',
    headers: { Authorization: settings.postizApiKey },
    body: form,
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data.path) {
    throw new Error(data.message || `Postiz upload failed (${resp.status})`);
  }

  const cached = { id: data.id || asset.id, path: data.path };
  db.updateMediaRemoteCache(asset.id, 'postiz', cached);
  return cached;
}

function buildPostizPlatformSettings(platform, resolved, mediaRefMap) {
  const s = resolved.settings || {};
  if (platform === 'facebook') {
    const out = { __type: 'facebook', post_type: s.postType === 'story' ? 'story' : 'post' };
    if (resolved.linkUrl) out.url = resolved.linkUrl;
    if (resolved.title && resolved.videos.length > 0) out.title = resolved.title;
    return out;
  }
  if (platform === 'twitter') {
    return {
      __type: 'x',
      who_can_reply_post: s.whoCanReply || 'everyone',
      made_with_ai: false,
    };
  }
  if (platform === 'instagram') {
    return {
      __type: s.accountType === 'standalone' ? 'instagram-standalone' : 'instagram',
      post_type: s.postType === 'story' ? 'story' : 'post',
      is_trial_reel: false,
      made_with_ai: false,
    };
  }
  if (platform === 'youtube') {
    const tags = (resolved.hashtags || '')
      .split(/\s+/)
      .map((t) => t.replace(/^#/, '').trim())
      .filter(Boolean)
      .slice(0, 15)
      .map((t) => ({ value: t, label: t }));
    const out = {
      __type: 'youtube',
      title: (resolved.title || 'Untitled Video').slice(0, 100),
      type: s.visibility || 'public',
      selfDeclaredMadeForKids: s.madeForKids === 'yes' ? 'yes' : 'no',
      tags,
    };
    if (resolved.thumbnail && mediaRefMap.has(resolved.thumbnail.id)) {
      out.thumbnail = mediaRefMap.get(resolved.thumbnail.id);
    }
    return out;
  }
  if (platform === 'linkedin') {
    return {
      __type: s.accountType === 'page' ? 'linkedin-page' : 'linkedin',
      post_as_images_carousel: Boolean(s.postAsCarousel && resolved.images.length > 1),
    };
  }
  return { __type: platform };
}

/** Build Postiz Public API v1 /posts payload across all mapped platforms. */
export function buildPostizPostPayload({ validItems, mediaRefMap, scheduledAt = null }) {
  return {
    type: scheduledAt ? 'schedule' : 'now',
    date: scheduledAt ? new Date(scheduledAt).toISOString() : new Date().toISOString(),
    shortLink: false,
    tags: [],
    posts: validItems.map(({ platform, channel, resolved }) => {
      const attachments = [...resolved.images, ...resolved.videos]
        .map((m) => mediaRefMap.get(m.id))
        .filter(Boolean);
      const textWithLink = resolved.linkUrl && platform !== 'facebook' && !resolved.text.includes(resolved.linkUrl)
        ? `${resolved.text}\n${resolved.linkUrl}`.trim()
        : resolved.text;

      return {
        integration: { id: channel.externalIntegrationId },
        value: [
          {
            content: textWithLink,
            image: attachments,
          },
        ],
        settings: buildPostizPlatformSettings(platform, resolved, mediaRefMap),
      };
    }),
  };
}

/** Publish simultaneously to mapped integrations via Postiz Public API v1. */
export async function publishWithPostiz({ post, items, settings, db, scheduledAt = null }) {
  const startedAt = Date.now();
  if (!settings.postizApiKey) {
    return items.map(({ platform }) => ({
      platform,
      provider: 'postiz',
      status: 'failed',
      externalPostId: '',
      externalUrl: '',
      response: {},
      errorMessage: 'Postiz API Key Settings mein set nahi hai.',
      durationMs: Date.now() - startedAt,
      publishedAt: nowIso(),
    }));
  }

  const readyItems = [];
  const earlyFailures = [];

  for (const item of items) {
    const check = validatePlatformPayload(item.resolved, post.contentType);
    if (!check.ok) {
      earlyFailures.push({
        platform: item.platform,
        provider: 'postiz',
        status: 'failed',
        externalPostId: '',
        externalUrl: '',
        response: { errors: check.errors },
        errorMessage: check.errors.join(' '),
        durationMs: Date.now() - startedAt,
        publishedAt: nowIso(),
      });
      continue;
    }

    if (!item.channel?.externalIntegrationId) {
      earlyFailures.push({
        platform: item.platform,
        provider: 'postiz',
        status: 'failed',
        externalPostId: '',
        externalUrl: '',
        response: {},
        errorMessage: `${item.resolved.spec.name}: Postiz Integration ID mapped nahi hai. Channels tab mein Sync karein.`,
        durationMs: Date.now() - startedAt,
        publishedAt: nowIso(),
      });
      continue;
    }

    readyItems.push(item);
  }

  if (readyItems.length === 0) return earlyFailures;

  const mediaRefMap = new Map();
  try {
    const uniqueAssets = new Map();
    for (const { resolved } of readyItems) {
      for (const m of [...resolved.images, ...resolved.videos]) {
        uniqueAssets.set(m.id, m);
      }
      if (resolved.thumbnail) {
        uniqueAssets.set(resolved.thumbnail.id, resolved.thumbnail);
      }
    }
    for (const asset of uniqueAssets.values()) {
      const ref = await resolvePostizMedia(asset, settings, db);
      mediaRefMap.set(asset.id, ref);
    }
  } catch (err) {
    return [
      ...earlyFailures,
      ...readyItems.map(({ platform }) => ({
        platform,
        provider: 'postiz',
        status: 'failed',
        externalPostId: '',
        externalUrl: '',
        response: {},
        errorMessage: `Postiz media upload failed: ${err.message}`,
        durationMs: Date.now() - startedAt,
        publishedAt: nowIso(),
      })),
    ];
  }

  const payload = buildPostizPostPayload({ validItems: readyItems, mediaRefMap, scheduledAt });
  const baseUrl = getBaseUrl(settings);

  try {
    const resp = await fetch(`${baseUrl}/posts`, {
      method: 'POST',
      headers: {
        Authorization: settings.postizApiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    const data = await resp.json().catch(() => ({}));
    const durationMs = Date.now() - startedAt;

    if (!resp.ok) {
      const errMsg = data.message || `Postiz publish error (${resp.status})`;
      return [
        ...earlyFailures,
        ...readyItems.map(({ platform }) => ({
          platform,
          provider: 'postiz',
          status: 'failed',
          externalPostId: '',
          externalUrl: '',
          response: data,
          errorMessage: String(errMsg),
          durationMs,
          publishedAt: nowIso(),
        })),
      ];
    }

    const createdList = Array.isArray(data) ? data : [];
    const results = readyItems.map(({ platform, channel }) => {
      const match = createdList.find((r) => r.integration === channel.externalIntegrationId) || createdList[0];
      return {
        platform,
        provider: 'postiz',
        status: scheduledAt ? 'scheduled' : 'success',
        externalPostId: String(match?.postId || ''),
        externalUrl: '',
        response: match || data,
        errorMessage: '',
        durationMs,
        publishedAt: nowIso(),
      };
    });

    return [...earlyFailures, ...results];
  } catch (err) {
    const durationMs = Date.now() - startedAt;
    return [
      ...earlyFailures,
      ...readyItems.map(({ platform }) => ({
        platform,
        provider: 'postiz',
        status: 'failed',
        externalPostId: '',
        externalUrl: '',
        response: {},
        errorMessage: err.message,
        durationMs,
        publishedAt: nowIso(),
      })),
    ];
  }
}
