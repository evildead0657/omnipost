import crypto from 'node:crypto';
import { makeId, nowIso } from '../utils.mjs';

/**
 * Dispatch a structured multi-platform JSON payload to a custom Webhook
 * (works with n8n, Make.com, Pipedream, or custom automation servers).
 */
export async function publishWithWebhook({ post, items, settings, scheduledAt = null }) {
  const startedAt = Date.now();
  const url = settings.webhookUrl;

  if (!url) {
    return items.map(({ platform }) => ({
      platform,
      provider: 'webhook',
      status: 'failed',
      externalPostId: '',
      externalUrl: '',
      response: {},
      errorMessage: 'Custom Webhook URL Settings mein set nahi hai.',
      durationMs: Date.now() - startedAt,
      publishedAt: nowIso(),
    }));
  }

  const baseUrl = settings.publicBaseUrl || '';
  const bodyObj = {
    event: 'omnipost.publish',
    postId: post.id,
    contentType: post.contentType,
    scheduledAt,
    platforms: items.map(({ platform, resolved }) => ({
      platform,
      text: resolved.text,
      title: resolved.title,
      linkUrl: resolved.linkUrl,
      settings: resolved.settings,
      media: [...resolved.images, ...resolved.videos].map((m) => ({
        id: m.id,
        mimeType: m.mimeType,
        mediaKind: m.mediaKind,
        localUrl: m.url,
        publicUrl: baseUrl ? `${baseUrl}${m.url}` : '',
      })),
    })),
    timestamp: nowIso(),
  };

  const bodyStr = JSON.stringify(bodyObj);
  const headers = { 'Content-Type': 'application/json' };
  if (settings.webhookSecret) {
    const sig = crypto.createHmac('sha256', settings.webhookSecret).update(bodyStr).digest('hex');
    headers['X-OmniPost-Signature'] = `sha256=${sig}`;
  }

  try {
    const resp = await fetch(url, { method: 'POST', headers, body: bodyStr });
    const data = await resp.json().catch(() => ({ status: resp.status }));
    const durationMs = Date.now() - startedAt;

    return items.map(({ platform }) => {
      const perPlatform = data?.results?.[platform];
      const ok = perPlatform ? Boolean(perPlatform.ok) : resp.ok;
      return {
        platform,
        provider: 'webhook',
        status: ok ? (scheduledAt ? 'scheduled' : 'success') : 'failed',
        externalPostId: String(perPlatform?.id || data?.id || (ok ? makeId('wh') : '')),
        externalUrl: String(perPlatform?.url || ''),
        response: perPlatform || data,
        errorMessage: ok ? '' : String(perPlatform?.error || data?.error || `Webhook HTTP ${resp.status}`),
        durationMs,
        publishedAt: nowIso(),
      };
    });
  } catch (err) {
    const durationMs = Date.now() - startedAt;
    return items.map(({ platform }) => ({
      platform,
      provider: 'webhook',
      status: 'failed',
      externalPostId: '',
      externalUrl: '',
      response: {},
      errorMessage: err.message,
      durationMs,
      publishedAt: nowIso(),
    }));
  }
}

export async function testWebhookConnection(settings) {
  if (!settings.webhookUrl) {
    return { ok: false, error: 'Webhook URL blank hai.' };
  }
  const body = JSON.stringify({ event: 'omnipost.ping', timestamp: nowIso() });
  const headers = { 'Content-Type': 'application/json' };
  if (settings.webhookSecret) {
    headers['X-OmniPost-Signature'] = `sha256=${crypto.createHmac('sha256', settings.webhookSecret).update(body).digest('hex')}`;
  }
  const resp = await fetch(settings.webhookUrl, { method: 'POST', headers, body });
  return { ok: resp.ok, status: resp.status, error: resp.ok ? '' : `HTTP ${resp.status}` };
}
