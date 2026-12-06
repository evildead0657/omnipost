import { makeId, nowIso } from '../utils.mjs';
import { validatePlatformPayload } from '../platforms.mjs';

function buildShareKitResponse(resolved, settings, startedAt, note) {
  const shareText = resolved.linkUrl
    ? `${resolved.text}\n\n${resolved.linkUrl}`.trim()
    : resolved.text;

  const mediaFiles = [...resolved.images, ...resolved.videos].map((m) => ({
    id: m.id,
    filename: m.filename,
    originalName: m.originalName,
    mimeType: m.mimeType,
    url: m.url,
    publicUrl: settings.publicBaseUrl ? `${settings.publicBaseUrl}${m.url}` : '',
  }));

  return {
    platform: 'whatsapp',
    provider: 'whatsapp_share_kit',
    status: 'manual_action',
    externalPostId: makeId('wa_kit'),
    externalUrl: `https://wa.me/?text=${encodeURIComponent(shareText)}`,
    response: {
      mode: 'share_kit',
      shareText,
      waMeUrl: `https://wa.me/?text=${encodeURIComponent(shareText)}`,
      mediaFiles,
      note,
    },
    errorMessage: '',
    durationMs: Date.now() - startedAt,
    publishedAt: nowIso(),
  };
}

/**
 * Send message via official Meta WhatsApp Business Cloud API.
 * Requires public media URLs if sending images/videos.
 */
async function sendViaCloudApi(resolved, settings, startedAt) {
  const token = settings.whatsappCloudToken;
  const phoneNumberId = settings.whatsappPhoneNumberId;
  const recipients = (settings.whatsappRecipients || '')
    .split(',')
    .map((s) => s.trim().replace(/[^\d]/g, ''))
    .filter(Boolean);

  if (!token || !phoneNumberId || recipients.length === 0) {
    return {
      platform: 'whatsapp',
      provider: 'whatsapp_cloud_api',
      status: 'failed',
      externalPostId: '',
      externalUrl: '',
      response: {},
      errorMessage: 'WhatsApp Cloud API ke liye Token, Phone Number ID aur kam se kam 1 recipient number zaroori hai.',
      durationMs: Date.now() - startedAt,
      publishedAt: nowIso(),
    };
  }

  const endpoint = `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`;
  const baseUrl = settings.publicBaseUrl || '';
  const firstVideo = resolved.videos[0];
  const firstImage = resolved.images[0];
  const captionText = resolved.linkUrl ? `${resolved.text}\n${resolved.linkUrl}`.trim() : resolved.text;

  const perRecipient = [];
  for (const to of recipients) {
    let body;
    if (firstVideo && baseUrl) {
      body = {
        messaging_product: 'whatsapp',
        to,
        type: 'video',
        video: { link: `${baseUrl}${firstVideo.url}`, caption: captionText.slice(0, 1024) },
      };
    } else if (firstImage && baseUrl) {
      body = {
        messaging_product: 'whatsapp',
        to,
        type: 'image',
        image: { link: `${baseUrl}${firstImage.url}`, caption: captionText.slice(0, 1024) },
      };
    } else {
      body = {
        messaging_product: 'whatsapp',
        to,
        type: 'text',
        text: { preview_url: Boolean(resolved.linkUrl), body: captionText },
      };
    }

    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    const data = await resp.json().catch(() => ({}));
    perRecipient.push({ to, ok: resp.ok, status: resp.status, data });
  }

  const okCount = perRecipient.filter((r) => r.ok).length;
  const firstSuccess = perRecipient.find((r) => r.ok);
  const firstFail = perRecipient.find((r) => !r.ok);

  return {
    platform: 'whatsapp',
    provider: 'whatsapp_cloud_api',
    status: okCount === recipients.length ? 'success' : okCount > 0 ? 'partial' : 'failed',
    externalPostId: firstSuccess?.data?.messages?.[0]?.id || '',
    externalUrl: '',
    response: { perRecipient },
    errorMessage: okCount === 0
      ? (firstFail?.data?.error?.message || `Cloud API error (${firstFail?.status || 'unknown'})`)
      : '',
    durationMs: Date.now() - startedAt,
    publishedAt: nowIso(),
  };
}

async function sendViaBridgeWebhook(resolved, settings, startedAt) {
  const url = settings.whatsappWebhookUrl;
  if (!url) {
    return {
      platform: 'whatsapp',
      provider: 'whatsapp_bridge',
      status: 'failed',
      externalPostId: '',
      externalUrl: '',
      response: {},
      errorMessage: 'WhatsApp Bridge Webhook URL configure nahi hai.',
      durationMs: Date.now() - startedAt,
      publishedAt: nowIso(),
    };
  }

  const baseUrl = settings.publicBaseUrl || '';
  const payload = {
    platform: 'whatsapp',
    text: resolved.text,
    linkUrl: resolved.linkUrl,
    recipients: settings.whatsappRecipients || '',
    media: [...resolved.images, ...resolved.videos].map((m) => ({
      id: m.id,
      mimeType: m.mimeType,
      mediaKind: m.mediaKind,
      localUrl: m.url,
      publicUrl: baseUrl ? `${baseUrl}${m.url}` : '',
    })),
    timestamp: nowIso(),
  };

  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await resp.json().catch(() => ({ status: resp.status }));

  return {
    platform: 'whatsapp',
    provider: 'whatsapp_bridge',
    status: resp.ok ? 'success' : 'failed',
    externalPostId: String(data.id || data.messageId || (resp.ok ? makeId('wa_br') : '')),
    externalUrl: String(data.url || ''),
    response: data,
    errorMessage: resp.ok ? '' : (data.error || `Webhook HTTP ${resp.status}`),
    durationMs: Date.now() - startedAt,
    publishedAt: nowIso(),
  };
}

/** Dispatch a WhatsApp post according to configured WhatsApp mode. */
export async function publishToWhatsApp({ post, resolved, settings }) {
  const startedAt = Date.now();
  const check = validatePlatformPayload(resolved, post.contentType);
  if (!check.ok) {
    return {
      platform: 'whatsapp',
      provider: 'whatsapp',
      status: 'failed',
      externalPostId: '',
      externalUrl: '',
      response: { errors: check.errors },
      errorMessage: check.errors.join(' '),
      durationMs: Date.now() - startedAt,
      publishedAt: nowIso(),
    };
  }

  const mode = resolved.settings.deliveryMode || settings.whatsappMode || 'share_kit';

  if (mode === 'cloud_api') {
    try {
      return await sendViaCloudApi(resolved, settings, startedAt);
    } catch (err) {
      return {
        platform: 'whatsapp',
        provider: 'whatsapp_cloud_api',
        status: 'failed',
        externalPostId: '',
        externalUrl: '',
        response: {},
        errorMessage: err.message,
        durationMs: Date.now() - startedAt,
        publishedAt: nowIso(),
      };
    }
  }

  if (mode === 'bridge_webhook') {
    try {
      return await sendViaBridgeWebhook(resolved, settings, startedAt);
    } catch (err) {
      return {
        platform: 'whatsapp',
        provider: 'whatsapp_bridge',
        status: 'failed',
        externalPostId: '',
        externalUrl: '',
        response: {},
        errorMessage: err.message,
        durationMs: Date.now() - startedAt,
        publishedAt: nowIso(),
      };
    }
  }

  return buildShareKitResponse(
    resolved,
    settings,
    startedAt,
    'WhatsApp Status/Channels par 1-tap Phone Share button se turant post karein (caption auto-copy ho jayega).'
  );
}
