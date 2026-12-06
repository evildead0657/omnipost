export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let val = Number(bytes);
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function syncFallbackCopy(text) {
  if (!text || typeof document === 'undefined') return false;
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export async function copyToClipboard(text, label = 'Text', showToast = null) {
  if (!text) {
    showToast?.(`${label} abhi empty hai.`, 'err');
    return false;
  }
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      showToast?.(`${label} copied!`, 'ok');
      return true;
    } catch {
      // Fallback below
    }
  }
  if (syncFallbackCopy(text)) {
    showToast?.(`${label} copied!`, 'ok');
    return true;
  }
  showToast?.('Copy failed — long press karke select karein.', 'err');
  return false;
}

export const CATEGORY_LABELS = {
  all: 'All 15',
  short_video: 'Short Video',
  visual_social: 'Visual & Pins',
  microblog: 'Microblog',
  community: 'Community',
  messaging: 'Messaging',
};

export const PLATFORM_UI = {
  instagram: {
    name: 'Instagram',
    hex: '#ec4899',
    color: 'linear-gradient(135deg,#f59e0b,#ec4899,#8b5cf6)',
    svg: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>`,
  },
  tiktok: {
    name: 'TikTok',
    hex: '#00f2ea',
    color: 'linear-gradient(135deg,#00f2ea,#111827,#ff0050)',
    svg: `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.27 6.27 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.8a8.18 8.18 0 0 0 4.76 1.52V6.87a4.84 4.84 0 0 1-1-.18z"/></svg>`,
  },
  youtube: {
    name: 'YouTube',
    hex: '#ff2424',
    color: '#FF0000',
    svg: `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M21.6 7.2a2.7 2.7 0 0 0-1.9-1.9C18 4.8 12 4.8 12 4.8s-6 0-7.7.5a2.7 2.7 0 0 0-1.9 1.9C1.9 9 1.9 12 1.9 12s0 3 .5 4.8a2.7 2.7 0 0 0 1.9 1.9c1.7.5 7.7.5 7.7.5s6 0 7.7-.5a2.7 2.7 0 0 0 1.9-1.9c.5-1.8.5-4.8.5-4.8s0-3-.5-4.8zM10 15.1V8.9l5.2 3.1-5.2 3.1z"/></svg>`,
  },
  threads: {
    name: 'Threads',
    hex: '#e2e8f0',
    color: 'linear-gradient(135deg,#1e293b,#090d16)',
    svg: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 12a7 7 0 1 0-2.5 5.4M15 11.5c0-2-1.3-3.2-3-3.2-1.8 0-3 1.2-3 3.2 0 1.9 1.2 3.1 3 3.1 1.3 0 2.4-.7 2.8-1.8.5-1.4.2-3.3.2-4.8 0 3.7 1.3 6 3 6 1.5 0 2-1.5 2-2.5"/></svg>`,
  },
  facebook: {
    name: 'Facebook',
    hex: '#1877f2',
    color: '#1877F2',
    svg: `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.9.3-1.5 1.6-1.5h1.6V4.9c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.4-4 4.1V11H7.6v3h2.7v8h3.2z"/></svg>`,
  },
  twitter: {
    name: 'X (Twitter)',
    hex: '#94a3b8',
    color: '#0f172a',
    svg: `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M18.2 2.25h3.3l-7.2 8.23 8.5 11.27h-6.6l-5.2-6.8-6 6.8H1.7l7.7-8.8L1.2 2.25H8l4.7 6.2 5.5-6.2zm-1.2 17.5h1.8L7.1 4.1H5.2l11.8 15.65z"/></svg>`,
  },
  linkedin: {
    name: 'LinkedIn',
    hex: '#0a66c2',
    color: '#0A66C2',
    svg: `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M6.9 8.5v11.6H3V8.5h3.9zM5 3a2.2 2.2 0 1 1 0 4.4A2.2 2.2 0 0 1 5 3zm16 10.6v6.5h-3.8v-6c0-1.5-.5-2.5-1.9-2.5-1 0-1.7.7-1.9 1.4-.1.2-.1.6-.1.9v6.2H9.5s.1-10 0-11.6h3.8v1.6c.5-.8 1.4-1.9 3.4-1.9 2.5 0 4.3 1.6 4.3 5.4z"/></svg>`,
  },
  snapchat: {
    name: 'Snapchat',
    hex: '#facc15',
    color: '#eab308',
    svg: `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M12 2c-3.1 0-5.1 2.2-5.1 5.5 0 .7.1 1.5.2 2.2-.5.2-1 .2-1.4 0-.4-.2-.8-.1-1 .2-.2.4 0 .8.4 1 .7.3 1.4.7 1.6 1.1-.4 1.3-1.4 2.4-2.8 3-.5.2-.7.7-.4 1.1.3.4 1.1.7 2 .8.3.4.5.9.9 1.2.5.4 1.2.3 2 .1.7-.2 1.6-.4 2.6-.4s1.9.2 2.6.4c.8.2 1.5.3 2-.1.4-.3.6-.8.9-1.2.9-.1 1.7-.4 2-.8.3-.4.1-.9-.4-1.1-1.4-.6-2.4-1.7-2.8-3 .2-.4.9-.8 1.6-1.1.4-.2.6-.6.4-1-.2-.3-.6-.4-1-.2-.4.2-.9.2-1.4 0 .1-.7.2-1.5.2-2.2C17.1 4.2 15.1 2 12 2z"/></svg>`,
  },
  pinterest: {
    name: 'Pinterest',
    hex: '#e60023',
    color: '#E60023',
    svg: `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M12 2a10 10 0 0 0-3.6 19.3c-.1-.8-.1-2 .1-2.9l1.3-5.3s-.3-.7-.3-1.7c0-1.6.9-2.8 2.1-2.8 1 0 1.4.7 1.4 1.6 0 1-.6 2.4-.9 3.7-.3 1.1.5 2 1.6 2 1.9 0 3.3-2 3.3-4.9 0-2.6-1.8-4.4-4.5-4.4-3.1 0-4.9 2.3-4.9 4.7 0 .9.4 1.9.8 2.5.1.1.1.2.1.3l-.3 1.2c0 .2-.2.2-.4.1-1.3-.6-2.1-2.5-2.1-4.1 0-3.3 2.4-6.4 7-6.4 3.7 0 6.5 2.6 6.5 6.1 0 3.6-2.3 6.6-5.5 6.6-1.1 0-2.1-.6-2.4-1.2l-.7 2.5c-.2.9-.9 2.1-1.3 2.8A10 10 0 1 0 12 2z"/></svg>`,
  },
  telegram: {
    name: 'Telegram',
    hex: '#29b6f6',
    color: '#229ED9',
    svg: `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M21.4 3.7 2.9 10.8c-1.3.5-1.3 1.2-.2 1.5l4.7 1.5 11-6.9c.5-.3 1-.1.6.2l-8.9 8-.3 4.8c.5 0 .7-.2 1-.5l2.3-2.2 4.8 3.5c.9.5 1.5.2 1.7-.8l3.1-14.6c.3-1.3-.5-1.9-1.3-1.6z"/></svg>`,
  },
  reddit: {
    name: 'Reddit',
    hex: '#ff4500',
    color: '#FF4500',
    svg: `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm5.8 11.4a1.5 1.5 0 0 1-1.6 1.5c-.4 0-.7-.1-1-.4a7 7 0 0 1-3.2.8 7 7 0 0 1-3.2-.8c-.3.3-.6.4-1 .4a1.5 1.5 0 0 1-1.6-1.5c0-.6.4-1.1.9-1.3a3.7 3.7 0 0 1 0-.6c0-2.3 2.2-4.2 4.9-4.2l1-3.4a.4.4 0 0 1 .5-.3l2.4.5a1.1 1.1 0 1 1-.2.8l-2-.4-.8 2.6c2.6.1 4.8 1.9 4.8 4.2 0 .2 0 .4-.1.6.6.2 1 .7 1 1.3z"/></svg>`,
  },
  bluesky: {
    name: 'Bluesky',
    hex: '#38bdf8',
    color: '#0285FF',
    svg: `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M12 10.8c-1.4-2.8-5.1-7.4-8.1-8.8C1.7 1 1 2.2 1 3.7c0 1.4.8 7.1 1.3 8.2 1.1 2.5 3.6 3.3 6 3-3.5.6-6.2 2.2-2.6 6.8 3.8 4.9 5.5-.8 6.3-3.6.8 2.8 2.1 8.2 6.3 3.6 3.4-3.7 1-6.2-2.6-6.8 2.4.3 4.9-.5 6-3 .5-1.1 1.3-6.8 1.3-8.2 0-1.5-.7-2.7-2.9-1.7-3 1.4-6.7 6-8.1 8.8z"/></svg>`,
  },
  discord: {
    name: 'Discord',
    hex: '#5865f2',
    color: '#5865F2',
    svg: `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M19.3 5.3A16 16 0 0 0 15.4 4l-.5 1a14.6 14.6 0 0 0-5.8 0L8.6 4a16 16 0 0 0-3.9 1.3C2.2 9 1.5 12.6 1.8 16.2a16.2 16.2 0 0 0 4.9 2.5l1-1.7a10.4 10.4 0 0 1-1.6-.8l.4-.3a11.4 11.4 0 0 0 9 0l.4.3c-.5.3-1 .6-1.6.8l1 1.7a16.2 16.2 0 0 0 4.9-2.5c.4-4.2-.6-7.8-2.9-10.9zM9.2 14c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2zm5.6 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2z"/></svg>`,
  },
  mastodon: {
    name: 'Mastodon',
    hex: '#6364ff',
    color: '#6364FF',
    svg: `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M21.3 13.9c-.3 1.6-2.7 3.4-5.5 3.7-1.4.2-2.9.3-4.4.2-2.4-.1-4.3-.6-4.3-.6 0 .2 0 .5.1.7.3 1.9 1.9 2 3.5 2.1 1.6.1 3-.4 3-.4l.1 1.4s-1.1.6-3.1.7c-1.1.1-2.5 0-4.1-.4-3.5-.9-4.1-4.6-4.2-8.4V8.8C2.4 4.1 5.5 2.7 5.5 2.7 7 2 9.7 1.7 12.4 1.7h.1c2.7 0 5.4.3 6.9 1 0 0 3.1 1.4 3.1 6.1 0 0 0 3.5-1.2 5.1zM17.5 13V8.7c0-1-.3-1.8-.8-2.4-.5-.6-1.3-.9-2.2-.9-1 0-1.8.4-2.3 1.2l-.5.8-.5-.8c-.5-.8-1.3-1.2-2.3-1.2-.9 0-1.7.3-2.2.9-.5.6-.8 1.4-.8 2.4V13h2V8.8c0-.9.4-1.4 1.1-1.4.8 0 1.2.5 1.2 1.5v2.3h2V8.9c0-1 .4-1.5 1.2-1.5.7 0 1.1.5 1.1 1.4V13h2z"/></svg>`,
  },
  whatsapp: {
    name: 'WhatsApp',
    hex: '#25d366',
    color: '#25D366',
    svg: `<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M12 2a9.9 9.9 0 0 0-8.5 15l-1.3 4.8 5-1.3A9.9 9.9 0 1 0 12 2zm5.7 13.9c-.2.7-1.4 1.3-2 1.4-.5.1-1.2.1-1.9-.1-.5-.2-1.1-.4-1.9-.7-3.3-1.4-5.4-4.7-5.6-4.9-.2-.2-1.3-1.7-1.3-3.3 0-1.5.8-2.3 1.1-2.6.3-.3.6-.4.9-.4h.6c.2 0 .5-.1.7.5.3.6.9 2.2 1 2.4.1.2.1.4 0 .6-.1.2-.2.4-.4.6l-.5.6c-.2.2-.3.4-.1.7.2.3.8 1.4 1.8 2.2 1.2 1.1 2.3 1.4 2.6 1.6.3.1.5.1.7-.1.2-.2.9-1 1.1-1.4.2-.4.5-.3.8-.2.3.1 2 .9 2.3 1.1.3.2.6.3.7.4.1.2.1.8-.1 1.5z"/></svg>`,
  },
};

export function renderPlatformIcon(platform) {
  const ui = PLATFORM_UI[platform] || { color: '#475569', svg: '' };
  return `<span class="plat-icon" style="background:${ui.color}">${ui.svg}</span>`;
}

/**
 * Client-side preview & live validation matching server/platforms.mjs rules.
 */
export function resolveClientPreview(draft, platform, channel, attachedMedia, platformSpecs) {
  const spec = platformSpecs[platform];
  if (!spec) return null;
  const overrides = (draft.platformOverrides && draft.platformOverrides[platform]) || {};
  const defaults = (channel && channel.defaultSettings) || spec.defaultSettings || {};
  const settings = { ...defaults, ...(overrides.settings || {}) };

  const rawText = typeof overrides.content === 'string' && overrides.content.trim()
    ? overrides.content
    : (draft.masterContent || '');
  const hook = typeof overrides.hook === 'string' ? overrides.hook.trim() : '';
  const description = typeof overrides.description === 'string' ? overrides.description.trim() : '';
  const hashtags = typeof overrides.hashtags === 'string'
    ? overrides.hashtags.trim()
    : (draft.hashtags || '').trim();
  const pinnedComment = typeof overrides.pinnedComment === 'string' ? overrides.pinnedComment.trim() : '';
  const geoTags = typeof overrides.geoTags === 'string' ? overrides.geoTags.trim() : '';
  const cta = typeof overrides.cta === 'string' ? overrides.cta.trim() : '';
  const altText = typeof overrides.altText === 'string' ? overrides.altText.trim() : '';

  const parts = [];
  if (hook && !rawText.includes(hook)) parts.push(hook);
  if (rawText) parts.push(rawText);
  if (description && description !== rawText && !rawText.includes(description)) parts.push(description);
  if (cta && !rawText.includes(cta) && !description.includes(cta)) parts.push(cta);
  if (geoTags && !rawText.includes(geoTags) && !description.includes(geoTags)) parts.push(geoTags);

  const coreText = parts.join('\n\n');
  const text = hashtags && !coreText.includes(hashtags)
    ? (coreText ? `${coreText}\n\n${hashtags}` : hashtags)
    : coreText;

  const title = typeof overrides.title === 'string' && overrides.title.trim()
    ? overrides.title.trim()
    : (draft.title || '').trim();
  const linkUrl = typeof overrides.linkUrl === 'string'
    ? overrides.linkUrl.trim()
    : (draft.linkUrl || '').trim();

  const images = attachedMedia.filter((m) => m.mediaKind === 'image');
  const videos = attachedMedia.filter((m) => m.mediaKind === 'video');

  const usableImages = platform === 'youtube'
    ? []
    : (spec.maxImages > 0 ? images.slice(0, spec.maxImages) : []);
  const usableVideos = spec.maxVideos > 0 ? videos.slice(0, spec.maxVideos) : [];
  const thumbnail = platform === 'youtube' ? (images[0] || null) : null;

  const maxChars = platform === 'twitter' && settings.longPost
    ? (spec.premiumMaxChars || 25000)
    : spec.maxChars;

  const errors = [];
  const warnings = [];

  if (!text.trim() && usableImages.length === 0 && usableVideos.length === 0) {
    errors.push(`${spec.name}: Caption ya media add karein.`);
  }
  if (text.length > maxChars) {
    errors.push(`${spec.name}: ${text.length}/${maxChars} chars limit cross ho gayi.`);
  }
  if (spec.requiresVideo && usableVideos.length === 0) {
    errors.push(`${spec.name}: Video file zaroori hai.`);
  } else if (spec.requiresMedia && usableImages.length === 0 && usableVideos.length === 0) {
    errors.push(`${spec.name}: Kam se kam 1 photo ya video lagayein.`);
  }
  if (spec.titleRequired) {
    if (!title) errors.push(`${spec.name}: Video Title zaroori hai.`);
    else if (title.length > spec.maxTitleChars) errors.push(`${spec.name}: Title ${title.length}/${spec.maxTitleChars} chars se bada hai.`);
  }
  if (platform !== 'youtube' && images.length > spec.maxImages && spec.maxImages > 0) {
    warnings.push(`${spec.name}: Max ${spec.maxImages} images hi bheji jayengi (${images.length} attached).`);
  }

  const tagCount = (hashtags || '').split(/\s+/).filter((t) => t.startsWith('#')).length;
  if (spec.optimalHashtags === 0 && tagCount > 0) {
    warnings.push(`${spec.name}: Hashtags zaroori nahi hote.`);
  } else if (spec.optimalHashtags > 0 && tagCount > spec.optimalHashtags + 3) {
    warnings.push(`${spec.name}: ${tagCount} hashtags lage hain (recommended ~${spec.optimalHashtags}).`);
  }

  return {
    platform,
    spec,
    text,
    rawText,
    hook,
    description,
    hashtags,
    pinnedComment,
    geoTags,
    cta,
    altText,
    title,
    linkUrl,
    images: usableImages,
    videos: usableVideos,
    thumbnail,
    maxChars,
    settings,
    errors,
    warnings,
    ok: errors.length === 0,
  };
}

const preloadedFileCache = new Map();

/**
 * Preload local uploaded media into browser File objects (cached by asset URL)
 * so navigator.share({ files }) can fire synchronously inside a tap gesture without memory churn.
 */
export async function preloadMediaFiles(mediaFiles = []) {
  if (!Array.isArray(mediaFiles) || mediaFiles.length === 0) return [];
  const files = [];
  for (const item of mediaFiles.slice(0, 10)) {
    try {
      if (preloadedFileCache.has(item.url)) {
        files.push(preloadedFileCache.get(item.url));
        continue;
      }
      const resp = await fetch(item.url);
      if (!resp.ok) continue;
      const blob = await resp.blob();
      const file = new File([blob], item.originalName || item.filename || 'media', { type: item.mimeType || blob.type });
      if (preloadedFileCache.size > 20) preloadedFileCache.clear();
      preloadedFileCache.set(item.url, file);
      files.push(file);
    } catch {
      // Ignore individual fetch errors
    }
  }
  return files;
}

function buildComposeUrlClient(platform, shareText, linkUrl = '', title = '') {
  const enc = encodeURIComponent(shareText);
  if (platform === 'twitter') return `https://twitter.com/intent/tweet?text=${enc}`;
  if (platform === 'whatsapp') return `https://wa.me/?text=${enc}`;
  if (platform === 'linkedin') return `https://www.linkedin.com/feed/?shareActive=true&text=${enc}`;
  if (platform === 'facebook' && linkUrl) return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(linkUrl)}&quote=${enc}`;
  if (platform === 'threads') return `https://www.threads.net/intent/post?text=${enc}`;
  if (platform === 'bluesky') return `https://bsky.app/intent/compose?text=${enc}`;
  if (platform === 'telegram') {
    const u = linkUrl || 'https://instagram.com/the.black.tear.boy';
    return `https://t.me/share/url?url=${encodeURIComponent(u)}&text=${enc}`;
  }
  if (platform === 'reddit') {
    const t = encodeURIComponent(title || shareText.split('\n')[0].slice(0, 120) || 'Post');
    return `https://www.reddit.com/submit?title=${t}&text=${enc}`;
  }
  if (platform === 'pinterest') return `https://www.pinterest.com/pin/create/button/?description=${enc}`;
  if (platform === 'mastodon') return `https://mastodon.social/share?text=${enc}`;
  return '';
}

export function buildSinglePlatformSharePayload(draft, platform, channel, attachedMedia, platformSpecs) {
  const prev = resolveClientPreview(draft, platform, channel, attachedMedia, platformSpecs);
  if (!prev) return null;
  const baseText = prev.linkUrl && !prev.text.includes(prev.linkUrl)
    ? `${prev.text}\n\n${prev.linkUrl}`.trim()
    : prev.text;
  const shareText = platform === 'youtube' && prev.title
    ? `${prev.title}\n\n${baseText}`.trim()
    : baseText;
  const mediaFiles = [...prev.images, ...prev.videos].map((m) => ({
    id: m.id,
    filename: m.filename,
    originalName: m.originalName,
    mimeType: m.mimeType,
    mediaKind: m.mediaKind,
    url: m.url,
  }));
  return {
    title: prev.title || prev.spec?.name || 'OmniPost',
    caption: prev.rawText || '',
    description: prev.description || '',
    hashtags: prev.hashtags || '',
    pinnedComment: prev.pinnedComment || '',
    shareText,
    composeUrl: buildComposeUrlClient(platform, shareText, prev.linkUrl, prev.title),
    mediaFiles,
  };
}

/**
 * Copy caption + #hashtags synchronously & invoke native mobile Web Share API
 * (with preloaded media files) or open compose deep link for any of the 15 platforms.
 */
export async function triggerPlatformShare(responsePayload, showToast, preloadedFiles = null) {
  const shareText = responsePayload?.shareText || '';
  const title = responsePayload?.title || 'OmniPost';
  const composeUrl = responsePayload?.composeUrl || responsePayload?.waMeUrl || '';
  const mediaFiles = Array.isArray(responsePayload?.mediaFiles) ? responsePayload.mediaFiles : [];

  // Synchronous copy preserves transient user activation for navigator.share / window.open
  if (shareText) {
    syncFallbackCopy(shareText);
  }

  if (navigator.share) {
    try {
      const files = Array.isArray(preloadedFiles) && preloadedFiles.length > 0
        ? preloadedFiles
        : (mediaFiles.length > 0 ? await preloadMediaFiles(mediaFiles) : []);

      if (files.length > 0 && navigator.canShare && navigator.canShare({ files })) {
        await navigator.share({ title, text: shareText, files });
        if (shareText) navigator.clipboard?.writeText?.(shareText).catch(() => {});
        showToast?.('Caption + #Hashtags copied & phone Share Sheet open!', 'ok');
        return true;
      }

      if (!composeUrl) {
        await navigator.share({ title, text: shareText });
        if (shareText) navigator.clipboard?.writeText?.(shareText).catch(() => {});
        showToast?.('Caption + #Hashtags copied & Share Sheet open!', 'ok');
        return true;
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return false;
    }
  }

  if (shareText && navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(shareText).catch(() => {});
  }

  if (composeUrl) {
    const a = document.createElement('a');
    a.href = composeUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast?.('Caption + #Hashtags copied — platform compose open ho raha hai!', 'ok');
    return true;
  }

  showToast?.('Caption + #Hashtags copy ho gaya! App kholkar paste karein.', 'ok');
  return true;
}

export const triggerWhatsAppShare = triggerPlatformShare;
