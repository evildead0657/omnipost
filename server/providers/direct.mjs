import crypto from 'node:crypto';
import fs from 'node:fs';
import { openAsBlob } from 'node:fs';
import { nowIso } from '../utils.mjs';
import { validatePlatformPayload } from '../platforms.mjs';

const META_GRAPH = 'https://graph.facebook.com/v21.0';

function failureResult(platform, startedAt, errorMessage, response = {}) {
  return {
    platform,
    provider: `direct_${platform}`,
    status: 'failed',
    externalPostId: '',
    externalUrl: '',
    response,
    errorMessage,
    durationMs: Date.now() - startedAt,
    publishedAt: nowIso(),
  };
}

function successResult(platform, startedAt, externalPostId, externalUrl = '', response = {}) {
  return {
    platform,
    provider: `direct_${platform}`,
    status: 'success',
    externalPostId: String(externalPostId || ''),
    externalUrl,
    response,
    errorMessage: '',
    durationMs: Date.now() - startedAt,
    publishedAt: nowIso(),
  };
}

function getPublicMediaUrl(asset, settings) {
  const base = (settings.publicBaseUrl || '').trim().replace(/\/+$/, '');
  if (!base || base.includes('localhost') || base.includes('127.0.0.1')) {
    return '';
  }
  return `${base}${asset.url}`;
}

async function publishFacebookDirect(resolved, creds, settings, startedAt) {
  const pageId = creds.accountId || creds.pageId;
  const token = creds.accessToken;
  if (!pageId || !token) {
    return failureResult('facebook', startedAt, 'Facebook Page ID aur Page Access Token zaroori hai.');
  }

  const text = resolved.linkUrl && !resolved.text.includes(resolved.linkUrl)
    ? `${resolved.text}\n${resolved.linkUrl}`.trim()
    : resolved.text;

  if (resolved.videos.length > 0) {
    const video = resolved.videos[0];
    const form = new FormData();
    form.append('access_token', token);
    form.append('description', text);
    if (resolved.title) form.append('title', resolved.title);
    const pubUrl = getPublicMediaUrl(video, settings);
    if (pubUrl) {
      form.append('file_url', pubUrl);
    } else {
      const blob = await openAsBlob(video.localPath, { type: video.mimeType });
      form.append('source', blob, video.originalName || video.filename);
    }

    const resp = await fetch(`${META_GRAPH}/${encodeURIComponent(pageId)}/videos`, { method: 'POST', body: form });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || data.error) {
      return failureResult('facebook', startedAt, data.error?.message || `Facebook API error (${resp.status})`, data);
    }
    return successResult('facebook', startedAt, data.id, `https://facebook.com/${data.id}`, data);
  }

  if (resolved.images.length > 0) {
    const img = resolved.images[0];
    const form = new FormData();
    form.append('access_token', token);
    form.append('caption', text);
    const pubUrl = getPublicMediaUrl(img, settings);
    if (pubUrl) {
      form.append('url', pubUrl);
    } else {
      const blob = await openAsBlob(img.localPath, { type: img.mimeType });
      form.append('source', blob, img.originalName || img.filename);
    }

    const resp = await fetch(`${META_GRAPH}/${encodeURIComponent(pageId)}/photos`, { method: 'POST', body: form });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || data.error) {
      return failureResult('facebook', startedAt, data.error?.message || `Facebook API error (${resp.status})`, data);
    }
    const postId = data.post_id || data.id;
    return successResult('facebook', startedAt, postId, `https://facebook.com/${postId}`, data);
  }

  const body = { message: text, access_token: token };
  if (resolved.linkUrl) body.link = resolved.linkUrl;
  const resp = await fetch(`${META_GRAPH}/${encodeURIComponent(pageId)}/feed`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || data.error) {
    return failureResult('facebook', startedAt, data.error?.message || `Facebook API error (${resp.status})`, data);
  }
  return successResult('facebook', startedAt, data.id, `https://facebook.com/${data.id}`, data);
}

async function publishInstagramDirect(resolved, creds, settings, startedAt) {
  const igUserId = creds.accountId || creds.igUserId;
  const token = creds.accessToken;
  if (!igUserId || !token) {
    return failureResult('instagram', startedAt, 'Instagram Business User ID aur Access Token zaroori hai.');
  }

  const mediaUrls = [...resolved.images, ...resolved.videos].map((m) => ({
    kind: m.mediaKind,
    url: getPublicMediaUrl(m, settings),
  }));

  if (mediaUrls.some((m) => !m.url)) {
    return failureResult(
      'instagram',
      startedAt,
      'Instagram Graph API ke liye Settings mein Public Base URL hona zaroori hai (localhost URL Meta fetch nahi karta). Ya 1-Tap Phone Share use karein.'
    );
  }

  let creationId = '';
  if (resolved.videos.length > 0) {
    const cResp = await fetch(`${META_GRAPH}/${encodeURIComponent(igUserId)}/media`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        media_type: 'REELS',
        video_url: mediaUrls[0].url,
        caption: resolved.text,
        share_to_feed: true,
        access_token: token,
      }),
    });
    const cData = await cResp.json().catch(() => ({}));
    if (!cResp.ok || !cData.id) {
      return failureResult('instagram', startedAt, cData.error?.message || `IG container error (${cResp.status})`, cData);
    }
    creationId = cData.id;
  } else if (resolved.images.length > 1) {
    const childIds = [];
    for (const item of mediaUrls) {
      const childResp = await fetch(`${META_GRAPH}/${encodeURIComponent(igUserId)}/media`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image_url: item.url,
          is_carousel_item: true,
          access_token: token,
        }),
      });
      const childData = await childResp.json().catch(() => ({}));
      if (!childResp.ok || !childData.id) {
        return failureResult('instagram', startedAt, childData.error?.message || 'IG carousel slide error', childData);
      }
      childIds.push(childData.id);
    }

    const parentResp = await fetch(`${META_GRAPH}/${encodeURIComponent(igUserId)}/media`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        media_type: 'CAROUSEL',
        children: childIds.join(','),
        caption: resolved.text,
        access_token: token,
      }),
    });
    const parentData = await parentResp.json().catch(() => ({}));
    if (!parentResp.ok || !parentData.id) {
      return failureResult('instagram', startedAt, parentData.error?.message || 'IG carousel container error', parentData);
    }
    creationId = parentData.id;
  } else {
    const cResp = await fetch(`${META_GRAPH}/${encodeURIComponent(igUserId)}/media`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image_url: mediaUrls[0].url,
        caption: resolved.text,
        access_token: token,
      }),
    });
    const cData = await cResp.json().catch(() => ({}));
    if (!cResp.ok || !cData.id) {
      return failureResult('instagram', startedAt, cData.error?.message || `IG container error (${cResp.status})`, cData);
    }
    creationId = cData.id;
  }

  const pubResp = await fetch(`${META_GRAPH}/${encodeURIComponent(igUserId)}/media_publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ creation_id: creationId, access_token: token }),
  });
  const pubData = await pubResp.json().catch(() => ({}));
  if (!pubResp.ok || !pubData.id) {
    return failureResult('instagram', startedAt, pubData.error?.message || `IG publish error (${pubResp.status})`, pubData);
  }
  return successResult('instagram', startedAt, pubData.id, '', pubData);
}

async function resolveGoogleAccessToken(creds, db) {
  if (creds.refreshToken && creds.clientId && creds.clientSecret) {
    const form = new URLSearchParams({
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      refresh_token: creds.refreshToken,
      grant_type: 'refresh_token',
    });
    const resp = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });
    const data = await resp.json().catch(() => ({}));
    if (resp.ok && data.access_token) {
      db.saveChannelSecrets('youtube', { accessToken: data.access_token });
      return data.access_token;
    }
  }
  return creds.accessToken;
}

async function publishYouTubeDirect(resolved, creds, db, startedAt) {
  const accessToken = await resolveGoogleAccessToken(creds, db);
  if (!accessToken) {
    return failureResult('youtube', startedAt, 'YouTube Google OAuth Access Token (ya Refresh Token) zaroori hai.');
  }
  const video = resolved.videos[0];
  if (!video) {
    return failureResult('youtube', startedAt, 'YouTube upload ke liye video file zaroori hai.');
  }

  const tags = (resolved.hashtags || '')
    .split(/\s+/)
    .map((t) => t.replace(/^#/, '').trim())
    .filter(Boolean)
    .slice(0, 15);

  const metadata = {
    snippet: {
      title: (resolved.title || 'Untitled Video').slice(0, 100),
      description: resolved.text,
      tags,
      categoryId: '22',
    },
    status: {
      privacyStatus: resolved.settings.visibility || 'public',
      selfDeclaredMadeForKids: resolved.settings.madeForKids === 'yes',
    },
  };

  const boundary = `omnipost_${crypto.randomBytes(12).toString('hex')}`;
  const part1 = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\nContent-Type: ${video.mimeType || 'video/mp4'}\r\n\r\n`,
    'utf8'
  );
  const videoBytes = fs.readFileSync(video.localPath);
  const part3 = Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8');
  const body = Buffer.concat([part1, videoBytes, part3]);

  const resp = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=multipart&part=snippet,status', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary="${boundary}"`,
    },
    body,
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data.id) {
    return failureResult('youtube', startedAt, data.error?.message || `YouTube upload failed (${resp.status})`, data);
  }
  return successResult('youtube', startedAt, data.id, `https://youtube.com/watch?v=${data.id}`, data);
}

async function publishLinkedInDirect(resolved, creds, startedAt) {
  const token = creds.accessToken;
  const rawId = (creds.accountId || '').trim();
  if (!token || !rawId) {
    return failureResult('linkedin', startedAt, 'LinkedIn Author URN (urn:li:person:...) aur Access Token zaroori hai.');
  }

  const author = rawId.startsWith('urn:li:') ? rawId : `urn:li:person:${rawId}`;
  const fullText = resolved.linkUrl && !resolved.text.includes(resolved.linkUrl)
    ? `${resolved.text}\n\n${resolved.linkUrl}`.trim()
    : resolved.text;

  const payload = {
    author,
    commentary: fullText,
    visibility: 'PUBLIC',
    distribution: {
      feedDistribution: 'MAIN_FEED',
      targetEntities: [],
      thirdPartyDistributionChannels: [],
    },
    lifecycleState: 'PUBLISHED',
    isReshareDisabledByAuthor: false,
  };

  const resp = await fetch('https://api.linkedin.com/rest/posts', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'LinkedIn-Version': '202611',
      'X-Restli-Protocol-Version': '2.0.0',
    },
    body: JSON.stringify(payload),
  });

  const postUrn = resp.headers.get('x-restli-id') || '';
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    return failureResult('linkedin', startedAt, data.message || `LinkedIn API error (${resp.status})`, data);
  }
  return successResult(
    'linkedin',
    startedAt,
    postUrn || data.id || 'published',
    postUrn ? `https://www.linkedin.com/feed/update/${postUrn}` : '',
    data
  );
}

async function publishTwitterDirect(resolved, creds, startedAt) {
  const token = creds.accessToken;
  if (!token) {
    return failureResult('twitter', startedAt, 'X (Twitter) OAuth 2.0 User Access Token zaroori hai.');
  }

  const text = resolved.linkUrl && !resolved.text.includes(resolved.linkUrl)
    ? `${resolved.text}\n${resolved.linkUrl}`.trim()
    : resolved.text;

  const resp = await fetch('https://api.x.com/2/tweets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ text }),
  });

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data.data?.id) {
    const msg = data.detail || data.title || data.errors?.[0]?.message || `X API error (${resp.status})`;
    return failureResult('twitter', startedAt, msg, data);
  }
  return successResult('twitter', startedAt, data.data.id, `https://x.com/i/status/${data.data.id}`, data);
}

async function publishTelegramDirect(resolved, creds, startedAt) {
  const botToken = creds.accessToken;
  const chatId = (creds.accountId || '').trim();
  if (!botToken || !chatId) {
    return failureResult('telegram', startedAt, 'Telegram Channel ID (@channel ya -100...) aur Bot Token zaroori hai.');
  }

  const baseApi = `https://api.telegram.org/bot${encodeURIComponent(botToken)}`;
  const text = resolved.linkUrl && !resolved.text.includes(resolved.linkUrl)
    ? `${resolved.text}\n\n${resolved.linkUrl}`.trim()
    : resolved.text;

  const parseMode = resolved.settings?.parseMode === 'Markdown' ? 'Markdown' : (resolved.settings?.parseMode === 'Plain' ? '' : 'HTML');
  const replyMarkup = resolved.settings?.buttonText && resolved.settings?.buttonUrl
    ? JSON.stringify({
        inline_keyboard: [[{ text: resolved.settings.buttonText, url: resolved.settings.buttonUrl }]],
      })
    : '';

  if (resolved.videos.length > 0 || resolved.images.length > 0) {
    const isVideo = resolved.videos.length > 0;
    const asset = isVideo ? resolved.videos[0] : resolved.images[0];
    const endpoint = isVideo ? 'sendVideo' : 'sendPhoto';
    const fieldName = isVideo ? 'video' : 'photo';

    const form = new FormData();
    form.append('chat_id', chatId);
    const blob = await openAsBlob(asset.localPath, { type: asset.mimeType });
    form.append(fieldName, blob, asset.originalName || asset.filename);
    if (text) form.append('caption', text.slice(0, 1024));
    if (parseMode) form.append('parse_mode', parseMode);
    if (replyMarkup) form.append('reply_markup', replyMarkup);

    const resp = await fetch(`${baseApi}/${endpoint}`, { method: 'POST', body: form });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data.ok) {
      return failureResult('telegram', startedAt, data.description || `Telegram API error (${resp.status})`, data);
    }
    const msgId = data.result?.message_id || '';
    const cleanChat = chatId.startsWith('@') ? chatId.slice(1) : '';
    const url = cleanChat && msgId ? `https://t.me/${cleanChat}/${msgId}` : '';
    return successResult('telegram', startedAt, msgId, url, data);
  }

  const payload = {
    chat_id: chatId,
    text: text.slice(0, 4096),
    disable_web_page_preview: resolved.settings?.disablePreview === 'true',
  };
  if (parseMode) payload.parse_mode = parseMode;
  if (replyMarkup) payload.reply_markup = JSON.parse(replyMarkup);

  const resp = await fetch(`${baseApi}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data.ok) {
    return failureResult('telegram', startedAt, data.description || `Telegram API error (${resp.status})`, data);
  }
  const msgId = data.result?.message_id || '';
  const cleanChat = chatId.startsWith('@') ? chatId.slice(1) : '';
  const url = cleanChat && msgId ? `https://t.me/${cleanChat}/${msgId}` : '';
  return successResult('telegram', startedAt, msgId, url, data);
}

async function publishDiscordDirect(resolved, creds, startedAt) {
  const webhookUrl = (creds.accessToken || '').trim();
  if (!webhookUrl || !/^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\//i.test(webhookUrl)) {
    return failureResult('discord', startedAt, 'Valid Discord Webhook URL (https://discord.com/api/webhooks/...) zaroori hai.');
  }

  const mention = resolved.settings?.mentionRole && resolved.settings.mentionRole !== 'none'
    ? `${resolved.settings.mentionRole} `
    : '';
  const hex = String(resolved.settings?.embedColor || '#f59e0b').replace('#', '');
  const colorInt = Number.parseInt(hex, 16) || 0xf59e0b;

  const payloadJson = {
    content: `${mention}${resolved.hook || ''}`.trim().slice(0, 2000),
    embeds: [
      {
        title: (resolved.settings?.embedTitle || resolved.title || 'OmniPost Drop').slice(0, 256),
        description: (resolved.text || '').slice(0, 4096),
        color: colorInt,
        url: resolved.linkUrl || undefined,
      },
    ],
  };

  const mediaAsset = resolved.videos[0] || resolved.images[0];
  let resp;
  if (mediaAsset) {
    const form = new FormData();
    form.append('payload_json', JSON.stringify(payloadJson));
    const blob = await openAsBlob(mediaAsset.localPath, { type: mediaAsset.mimeType });
    form.append('files[0]', blob, mediaAsset.originalName || mediaAsset.filename);
    resp = await fetch(`${webhookUrl}?wait=true`, { method: 'POST', body: form });
  } else {
    resp = await fetch(`${webhookUrl}?wait=true`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payloadJson),
    });
  }

  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    return failureResult('discord', startedAt, data.message || `Discord webhook error (${resp.status})`, data);
  }
  return successResult('discord', startedAt, data.id || 'discord_msg', '', data);
}

async function publishBlueskyDirect(resolved, creds, startedAt) {
  const identifier = (creds.accountId || '').trim();
  const appPassword = (creds.accessToken || '').trim();
  if (!identifier || !appPassword) {
    return failureResult('bluesky', startedAt, 'Bluesky Handle (user.bsky.social) aur App Password zaroori hai.');
  }

  const sessResp = await fetch('https://bsky.social/xrpc/com.atproto.server.createSession', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password: appPassword }),
  });
  const sess = await sessResp.json().catch(() => ({}));
  if (!sessResp.ok || !sess.accessJwt || !sess.did) {
    return failureResult('bluesky', startedAt, sess.message || `Bluesky login failed (${sessResp.status})`, sess);
  }

  let embed;
  if (resolved.images.length > 0) {
    const uploadedImages = [];
    for (const img of resolved.images.slice(0, 4)) {
      const bytes = fs.readFileSync(img.localPath);
      const upResp = await fetch('https://bsky.social/xrpc/com.atproto.repo.uploadBlob', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sess.accessJwt}`,
          'Content-Type': img.mimeType || 'image/jpeg',
        },
        body: bytes,
      });
      const upData = await upResp.json().catch(() => ({}));
      if (upResp.ok && upData.blob) {
        uploadedImages.push({ alt: resolved.altText || resolved.title || 'Post image', image: upData.blob });
      }
    }
    if (uploadedImages.length > 0) {
      embed = { $type: 'app.bsky.embed.images', images: uploadedImages };
    }
  }

  const postText = (resolved.linkUrl && !resolved.text.includes(resolved.linkUrl)
    ? `${resolved.text}\n${resolved.linkUrl}`
    : resolved.text).slice(0, 300);

  const record = {
    $type: 'app.bsky.feed.post',
    text: postText,
    langs: [resolved.settings?.lang || 'en'],
    createdAt: new Date().toISOString(),
  };
  if (embed) record.embed = embed;

  const recResp = await fetch('https://bsky.social/xrpc/com.atproto.repo.createRecord', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${sess.accessJwt}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      repo: sess.did,
      collection: 'app.bsky.feed.post',
      record,
    }),
  });
  const recData = await recResp.json().catch(() => ({}));
  if (!recResp.ok || !recData.uri) {
    return failureResult('bluesky', startedAt, recData.message || `Bluesky post failed (${recResp.status})`, recData);
  }
  const rkey = recData.uri.split('/').pop();
  const handle = sess.handle || identifier;
  return successResult('bluesky', startedAt, recData.uri, `https://bsky.app/profile/${handle}/post/${rkey}`, recData);
}

async function publishMastodonDirect(resolved, creds, startedAt) {
  const token = (creds.accessToken || '').trim();
  const rawInstance = (creds.accountId || resolved.settings?.instanceUrl || 'https://mastodon.social').trim().replace(/\/+$/, '');
  const instance = rawInstance.startsWith('http') ? rawInstance : `https://${rawInstance}`;
  if (!token) {
    return failureResult('mastodon', startedAt, 'Mastodon Access Token aur Instance URL zaroori hai.');
  }

  const mediaIds = [];
  for (const asset of [...resolved.images, ...resolved.videos].slice(0, 4)) {
    const form = new FormData();
    const blob = await openAsBlob(asset.localPath, { type: asset.mimeType });
    form.append('file', blob, asset.originalName || asset.filename);
    if (resolved.altText) form.append('description', resolved.altText.slice(0, 1500));

    const mResp = await fetch(`${instance}/api/v2/media`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
    const mData = await mResp.json().catch(() => ({}));
    if (mResp.ok && mData.id) mediaIds.push(mData.id);
  }

  const statusText = (resolved.linkUrl && !resolved.text.includes(resolved.linkUrl)
    ? `${resolved.text}\n\n${resolved.linkUrl}`
    : resolved.text).slice(0, 500);

  const payload = {
    status: statusText,
    visibility: resolved.settings?.visibility || 'public',
  };
  if (resolved.settings?.contentWarning) payload.spoiler_text = resolved.settings.contentWarning;
  if (mediaIds.length > 0) payload.media_ids = mediaIds;

  const resp = await fetch(`${instance}/api/v1/statuses`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok || !data.id) {
    return failureResult('mastodon', startedAt, data.error || `Mastodon error (${resp.status})`, data);
  }
  return successResult('mastodon', startedAt, data.id, data.url || '', data);
}

/**
 * Publish directly to a platform using the user's own free developer API token.
 */
export async function publishWithDirectApi({ post, platform, resolved, db, settings }) {
  const startedAt = Date.now();
  const check = validatePlatformPayload(resolved, post.contentType);
  if (!check.ok) {
    return failureResult(platform, startedAt, check.errors.join(' '), { errors: check.errors });
  }

  const creds = db.getChannelSecretsInternal(platform);
  try {
    if (platform === 'facebook') return await publishFacebookDirect(resolved, creds, settings, startedAt);
    if (platform === 'instagram') return await publishInstagramDirect(resolved, creds, settings, startedAt);
    if (platform === 'youtube') return await publishYouTubeDirect(resolved, creds, db, startedAt);
    if (platform === 'linkedin') return await publishLinkedInDirect(resolved, creds, startedAt);
    if (platform === 'twitter') return await publishTwitterDirect(resolved, creds, startedAt);
    if (platform === 'telegram') return await publishTelegramDirect(resolved, creds, startedAt);
    if (platform === 'discord') return await publishDiscordDirect(resolved, creds, startedAt);
    if (platform === 'bluesky') return await publishBlueskyDirect(resolved, creds, startedAt);
    if (platform === 'mastodon') return await publishMastodonDirect(resolved, creds, startedAt);
    return failureResult(platform, startedAt, `Direct API mode ${platform} ke liye 1-Tap Phone Share ya Postiz/Ayrshare se use karein.`);
  } catch (err) {
    return failureResult(platform, startedAt, err.message);
  }
}

/**
 * Verify a user's saved free direct API token for a single platform.
 */
export async function testDirectChannelConnection(platform, creds, db) {
  try {
    if (platform === 'facebook') {
      const pageId = creds.accountId || creds.pageId;
      if (!pageId || !creds.accessToken) return { ok: false, error: 'Page ID aur Access Token bharein.' };
      const resp = await fetch(`${META_GRAPH}/${encodeURIComponent(pageId)}?fields=id,name&access_token=${encodeURIComponent(creds.accessToken)}`);
      const data = await resp.json().catch(() => ({}));
      return resp.ok && data.id
        ? { ok: true, message: `Facebook Page "${data.name}" connected!`, handle: data.name }
        : { ok: false, error: data.error?.message || `HTTP ${resp.status}` };
    }

    if (platform === 'instagram') {
      const igId = creds.accountId || creds.igUserId;
      if (!igId || !creds.accessToken) return { ok: false, error: 'IG User ID aur Access Token bharein.' };
      const resp = await fetch(`${META_GRAPH}/${encodeURIComponent(igId)}?fields=id,username&access_token=${encodeURIComponent(creds.accessToken)}`);
      const data = await resp.json().catch(() => ({}));
      return resp.ok && data.id
        ? { ok: true, message: `Instagram @${data.username || data.id} connected!`, handle: data.username ? `@${data.username}` : '' }
        : { ok: false, error: data.error?.message || `HTTP ${resp.status}` };
    }

    if (platform === 'youtube') {
      const token = await resolveGoogleAccessToken(creds, db);
      if (!token) return { ok: false, error: 'Google OAuth Access Token (ya Refresh Token) bharein.' };
      const resp = await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await resp.json().catch(() => ({}));
      const title = data.items?.[0]?.snippet?.title;
      return resp.ok
        ? { ok: true, message: title ? `YouTube Channel "${title}" connected!` : 'YouTube token valid hai!', handle: title || '' }
        : { ok: false, error: data.error?.message || `HTTP ${resp.status}` };
    }

    if (platform === 'linkedin') {
      if (!creds.accessToken) return { ok: false, error: 'LinkedIn Access Token bharein.' };
      const resp = await fetch('https://api.linkedin.com/v2/userinfo', {
        headers: { Authorization: `Bearer ${creds.accessToken}` },
      });
      const data = await resp.json().catch(() => ({}));
      return resp.ok
        ? {
            ok: true,
            message: `LinkedIn "${data.name || 'Account'}" connected!`,
            handle: data.name || '',
            suggestedAccountId: data.sub ? `urn:li:person:${data.sub}` : '',
          }
        : { ok: false, error: data.message || `HTTP ${resp.status}` };
    }

    if (platform === 'twitter') {
      if (!creds.accessToken) return { ok: false, error: 'X OAuth 2.0 User Token bharein.' };
      const resp = await fetch('https://api.x.com/2/users/me', {
        headers: { Authorization: `Bearer ${creds.accessToken}` },
      });
      const data = await resp.json().catch(() => ({}));
      return resp.ok && data.data
        ? { ok: true, message: `X @${data.data.username} connected!`, handle: `@${data.data.username}` }
        : { ok: false, error: data.detail || data.title || `HTTP ${resp.status}` };
    }

    if (platform === 'telegram') {
      if (!creds.accessToken) return { ok: false, error: 'Telegram Bot Token bharein.' };
      const resp = await fetch(`https://api.telegram.org/bot${encodeURIComponent(creds.accessToken)}/getMe`);
      const data = await resp.json().catch(() => ({}));
      return resp.ok && data.ok
        ? { ok: true, message: `Telegram Bot @${data.result?.username} connected!`, handle: creds.accountId || `@${data.result?.username}` }
        : { ok: false, error: data.description || `HTTP ${resp.status}` };
    }

    if (platform === 'discord') {
      if (!creds.accessToken) return { ok: false, error: 'Discord Webhook URL bharein.' };
      const resp = await fetch(creds.accessToken);
      const data = await resp.json().catch(() => ({}));
      return resp.ok && data.id
        ? { ok: true, message: `Discord Webhook "${data.name || 'Connected'}" ready!`, handle: data.name || '' }
        : { ok: false, error: data.message || `HTTP ${resp.status}` };
    }

    if (platform === 'bluesky') {
      if (!creds.accountId || !creds.accessToken) return { ok: false, error: 'Bluesky Handle aur App Password bharein.' };
      const resp = await fetch('https://bsky.social/xrpc/com.atproto.server.createSession', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: creds.accountId, password: creds.accessToken }),
      });
      const data = await resp.json().catch(() => ({}));
      return resp.ok && data.did
        ? { ok: true, message: `Bluesky @${data.handle} connected!`, handle: `@${data.handle}` }
        : { ok: false, error: data.message || `HTTP ${resp.status}` };
    }

    if (platform === 'mastodon') {
      const rawInstance = (creds.accountId || 'https://mastodon.social').trim().replace(/\/+$/, '');
      const instance = rawInstance.startsWith('http') ? rawInstance : `https://${rawInstance}`;
      if (!creds.accessToken) return { ok: false, error: 'Mastodon Access Token bharein.' };
      const resp = await fetch(`${instance}/api/v1/accounts/verify_credentials`, {
        headers: { Authorization: `Bearer ${creds.accessToken}` },
      });
      const data = await resp.json().catch(() => ({}));
      return resp.ok && data.username
        ? { ok: true, message: `Mastodon @${data.username} connected!`, handle: `@${data.username}` }
        : { ok: false, error: data.error || `HTTP ${resp.status}` };
    }

    return { ok: true, message: '1-Tap Share mode active hai.' };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}
