import { makeId, nowIso } from '../utils.mjs';
import { validatePlatformPayload } from '../platforms.mjs';

function buildComposeUrl(platform, shareText, linkUrl, title = '') {
  const encodedText = encodeURIComponent(shareText);
  if (platform === 'twitter') {
    return `https://twitter.com/intent/tweet?text=${encodedText}`;
  }
  if (platform === 'whatsapp') {
    return `https://wa.me/?text=${encodedText}`;
  }
  if (platform === 'linkedin') {
    return `https://www.linkedin.com/feed/?shareActive=true&text=${encodedText}`;
  }
  if (platform === 'facebook' && linkUrl) {
    return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(linkUrl)}&quote=${encodedText}`;
  }
  if (platform === 'threads') {
    return `https://www.threads.net/intent/post?text=${encodedText}`;
  }
  if (platform === 'bluesky') {
    return `https://bsky.app/intent/compose?text=${encodedText}`;
  }
  if (platform === 'telegram') {
    const shareUrl = linkUrl || 'https://instagram.com/the.black.tear.boy';
    return `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodedText}`;
  }
  if (platform === 'reddit') {
    const postTitle = encodeURIComponent(title || shareText.split('\n')[0].slice(0, 120) || 'Mindset Post');
    return `https://www.reddit.com/submit?title=${postTitle}&text=${encodedText}`;
  }
  if (platform === 'pinterest') {
    const urlPart = linkUrl ? `&url=${encodeURIComponent(linkUrl)}` : '';
    return `https://www.pinterest.com/pin/create/button/?description=${encodedText}${urlPart}`;
  }
  if (platform === 'mastodon') {
    return `https://mastodon.social/share?text=${encodedText}`;
  }
  return '';
}

const SHARE_ACTION_LABELS = {
  instagram: 'Share on Instagram',
  tiktok: 'Post on TikTok',
  youtube: 'Upload to YouTube',
  threads: 'Post on Threads',
  facebook: 'Share on Facebook',
  twitter: 'Post on X (Twitter)',
  linkedin: 'Post on LinkedIn',
  snapchat: 'Share on Snapchat',
  pinterest: 'Pin on Pinterest',
  telegram: 'Send to Telegram',
  reddit: 'Post on Reddit',
  bluesky: 'Post on Bluesky',
  discord: 'Share to Discord',
  mastodon: 'Post on Mastodon',
  whatsapp: 'Send on WhatsApp',
};

/**
 * Prepare a 1-Tap Phone Share Hub entry for any of the 15 platforms without needing API keys.
 * Carries exact resolved text, separate fields (hook, description, hashtags, pinned comment),
 * direct intent URL, and local media list.
 */
export function buildShareHubItem({ post, platform, resolved }) {
  const startedAt = Date.now();
  const check = validatePlatformPayload(resolved, post.contentType);

  if (!check.ok) {
    return {
      platform,
      provider: 'share_hub',
      status: 'failed',
      externalPostId: '',
      externalUrl: '',
      response: { errors: check.errors, warnings: check.warnings },
      errorMessage: check.errors.join(' '),
      durationMs: Date.now() - startedAt,
      publishedAt: nowIso(),
    };
  }

  const baseText = resolved.linkUrl && !resolved.text.includes(resolved.linkUrl)
    ? `${resolved.text}\n\n${resolved.linkUrl}`.trim()
    : resolved.text;

  const shareText = platform === 'youtube' && resolved.title
    ? `${resolved.title}\n\n${baseText}`.trim()
    : baseText;

  const mediaFiles = [...resolved.images, ...resolved.videos].map((m) => ({
    id: m.id,
    filename: m.filename,
    originalName: m.originalName,
    mimeType: m.mimeType,
    mediaKind: m.mediaKind,
    url: m.url,
  }));

  const composeUrl = buildComposeUrl(platform, shareText, resolved.linkUrl, resolved.title);

  return {
    platform,
    provider: 'share_hub',
    status: 'ready_share',
    externalPostId: makeId('tap'),
    externalUrl: composeUrl,
    response: {
      mode: 'share_hub',
      actionLabel: SHARE_ACTION_LABELS[platform] || `Share to ${platform}`,
      title: resolved.title || '',
      hook: resolved.hook || '',
      caption: resolved.rawContent || '',
      description: resolved.description || '',
      hashtags: resolved.hashtags || '',
      pinnedComment: resolved.pinnedComment || '',
      geoTags: resolved.geoTags || '',
      cta: resolved.cta || '',
      altText: resolved.altText || '',
      shareText,
      composeUrl,
      mediaFiles,
      warnings: check.warnings,
      note: mediaFiles.length > 0
        ? 'Tap karte hi caption copy hoga aur phone Share sheet media ke saath khulegi.'
        : 'Tap karte hi caption copy hoga aur app compose screen khulegi.',
    },
    errorMessage: '',
    durationMs: Date.now() - startedAt,
    publishedAt: nowIso(),
  };
}
