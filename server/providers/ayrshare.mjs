import { openAsBlob } from 'node:fs';
import { nowIso } from '../utils.mjs';
import { validatePlatformPayload } from '../platforms.mjs';

const AYRSHARE_API = 'https://api.ayrshare.com/api';

function buildHeaders(settings, isJson = true) {
  const headers = {
    Authorization: `Bearer ${settings.ayrshareApiKey}`,
  };
  if (settings.ayrshareProfileKey) {
    headers['Profile-Key'] = settings.ayrshareProfileKey;
  }
  if (isJson) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

/** Verify Ayrshare API key and return active connected social networks. */
export async function testAyrshareConnection(settings) {
  if (!settings.ayrshareApiKey) {
    return { ok: false, error: 'Ayrshare API Key set nahi hai.' };
  }

  const resp = await fetch(`${AYRSHARE_API}/user`, {
    method: 'GET',
    headers: buildHeaders(settings, false),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    return {
      ok: false,
      error: data.message || `Ayrshare error (${resp.status})`,
      raw: data,
    };
  }

  return {
    ok: true,
    activeSocialNetworks: Array.isArray(data.activeSocialNetworks) ? data.activeSocialNetworks : [],
    quota: { used: data.usedQuota, total: data.postQuota },
    raw: data,
  };
}

/** Resolve public URL for a local media asset, uploading to Ayrshare media storage if needed. */
async function resolveAyrshareMediaUrl(asset, settings, db) {
  if (asset.remoteCache?.ayrshare?.url) {
    return asset.remoteCache.ayrshare.url;
  }

  if (settings.publicBaseUrl && !settings.publicBaseUrl.includes('localhost') && !settings.publicBaseUrl.includes('127.0.0.1')) {
    return `${settings.publicBaseUrl}${asset.url}`;
  }

  const blob = await openAsBlob(asset.localPath, { type: asset.mimeType });
  const form = new FormData();
  form.append('file', blob, asset.originalName || asset.filename);
  form.append('fileName', asset.originalName || asset.filename);

  const resp = await fetch(`${AYRSHARE_API}/media/upload`, {
    method: 'POST',
    headers: buildHeaders(settings, false),
    body: form,
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data.url) {
    throw new Error(data.message || `Ayrshare media upload failed (${resp.status})`);
  }

  db.updateMediaRemoteCache(asset.id, 'ayrshare', { url: data.url, uploadedAt: nowIso() });
  return data.url;
}

/** Build a verified Ayrshare /api/post JSON body for one or more platforms. */
export function buildAyrsharePostPayload({ groupItems, mediaUrlMap, scheduledAt = null }) {
  const lead = groupItems[0].resolved;
  const platforms = groupItems.map((i) => i.resolved.spec.aggregatorKeys.ayrshare).filter(Boolean);

  const mediaList = [];
  for (const asset of [...lead.images, ...lead.videos]) {
    const url = mediaUrlMap.get(asset.id);
    if (url) mediaList.push(url);
  }

  const postText = lead.linkUrl && !lead.text.includes(lead.linkUrl)
    ? `${lead.text}\n${lead.linkUrl}`.trim()
    : lead.text;

  const payload = {
    post: postText,
    platforms,
  };

  if (mediaList.length > 0) {
    payload.mediaUrls = mediaList;
  }

  if (scheduledAt) {
    payload.scheduleDate = new Date(scheduledAt).toISOString();
  }

  const ytItem = groupItems.find((i) => i.platform === 'youtube');
  if (ytItem) {
    const r = ytItem.resolved;
    const rawTags = (r.hashtags || '')
      .split(/\s+/)
      .map((t) => t.replace(/^#/, '').trim())
      .filter(Boolean)
      .slice(0, 15);
    payload.youTubeOptions = {
      title: r.title.slice(0, 100),
      visibility: r.settings.visibility || 'public',
      shorts: Boolean(r.settings.isShorts),
    };
    if (rawTags.length > 0) payload.youTubeOptions.tags = rawTags;
    if (r.thumbnail && mediaUrlMap.has(r.thumbnail.id)) {
      payload.youTubeOptions.thumbNail = mediaUrlMap.get(r.thumbnail.id);
    }
  }

  const igItem = groupItems.find((i) => i.platform === 'instagram');
  if (igItem) {
    const s = igItem.resolved.settings;
    payload.instagramOptions = {
      stories: s.postType === 'story',
      reels: Boolean(s.isReel || igItem.resolved.videos.length > 0),
    };
  }

  return payload;
}

/** Publish to one or multiple social platforms simultaneously via Ayrshare. */
export async function publishWithAyrshare({ post, items, settings, db, scheduledAt = null }) {
  const startedAt = Date.now();
  if (!settings.ayrshareApiKey) {
    return items.map(({ platform }) => ({
      platform,
      provider: 'ayrshare',
      status: 'failed',
      externalPostId: '',
      externalUrl: '',
      response: {},
      errorMessage: 'Ayrshare API Key Settings mein set nahi hai.',
      durationMs: Date.now() - startedAt,
      publishedAt: nowIso(),
    }));
  }

  // Validate locally first and separate invalid platforms
  const validItems = [];
  const earlyFailures = [];
  for (const item of items) {
    const check = validatePlatformPayload(item.resolved, post.contentType);
    if (!check.ok) {
      earlyFailures.push({
        platform: item.platform,
        provider: 'ayrshare',
        status: 'failed',
        externalPostId: '',
        externalUrl: '',
        response: { errors: check.errors },
        errorMessage: check.errors.join(' '),
        durationMs: Date.now() - startedAt,
        publishedAt: nowIso(),
      });
    } else {
      validItems.push(item);
    }
  }

  if (validItems.length === 0) return earlyFailures;

  // Upload unique local media assets once
  const mediaUrlMap = new Map();
  try {
    const uniqueAssets = new Map();
    for (const { resolved } of validItems) {
      for (const m of [...resolved.images, ...resolved.videos]) {
        uniqueAssets.set(m.id, m);
      }
      if (resolved.thumbnail) {
        uniqueAssets.set(resolved.thumbnail.id, resolved.thumbnail);
      }
    }
    for (const asset of uniqueAssets.values()) {
      const url = await resolveAyrshareMediaUrl(asset, settings, db);
      mediaUrlMap.set(asset.id, url);
    }
  } catch (err) {
    return [
      ...earlyFailures,
      ...validItems.map(({ platform }) => ({
        platform,
        provider: 'ayrshare',
        status: 'failed',
        externalPostId: '',
        externalUrl: '',
        response: {},
        errorMessage: `Media upload failed: ${err.message}`,
        durationMs: Date.now() - startedAt,
        publishedAt: nowIso(),
      })),
    ];
  }

  // Group items that share identical text + media + link so they execute in one atomic call
  const groups = new Map();
  for (const item of validItems) {
    const mediaSig = [...item.resolved.images, ...item.resolved.videos].map((m) => m.id).join(',');
    const sig = `${item.resolved.text}||${item.resolved.linkUrl}||${mediaSig}`;
    if (!groups.has(sig)) groups.set(sig, []);
    groups.get(sig).push(item);
  }

  const groupResults = await Promise.all(
    Array.from(groups.values()).map(async (groupItems) => {
      const reqStart = Date.now();
      const body = buildAyrsharePostPayload({ groupItems, mediaUrlMap, scheduledAt });

      try {
        const resp = await fetch(`${AYRSHARE_API}/post`, {
          method: 'POST',
          headers: buildHeaders(settings, true),
          body: JSON.stringify(body),
        });
        const data = await resp.json().catch(() => ({}));
        const durationMs = Date.now() - reqStart;

        const postIds = Array.isArray(data.postIds) ? data.postIds : [];
        const errors = Array.isArray(data.errors) ? data.errors : [];

        return groupItems.map(({ platform, resolved }) => {
          const ayrKey = resolved.spec.aggregatorKeys.ayrshare;
          const okEntry = postIds.find((p) => p.platform === ayrKey);
          const errEntry = errors.find((e) => e.platform === ayrKey);

          if (okEntry && okEntry.status !== 'error') {
            return {
              platform,
              provider: 'ayrshare',
              status: scheduledAt ? 'scheduled' : 'success',
              externalPostId: String(okEntry.id || data.id || ''),
              externalUrl: String(okEntry.postUrl || ''),
              response: okEntry,
              errorMessage: '',
              durationMs,
              publishedAt: nowIso(),
            };
          }

          const message = errEntry?.message || data.message || `Ayrshare publish failed (${resp.status})`;
          return {
            platform,
            provider: 'ayrshare',
            status: 'failed',
            externalPostId: '',
            externalUrl: '',
            response: errEntry || data,
            errorMessage: String(message),
            durationMs,
            publishedAt: nowIso(),
          };
        });
      } catch (err) {
        const durationMs = Date.now() - reqStart;
        return groupItems.map(({ platform }) => ({
          platform,
          provider: 'ayrshare',
          status: 'failed',
          externalPostId: '',
          externalUrl: '',
          response: {},
          errorMessage: err.message,
          durationMs,
          publishedAt: nowIso(),
        }));
      }
    })
  );

  return [...earlyFailures, ...groupResults.flat()];
}
