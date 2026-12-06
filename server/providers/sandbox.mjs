import { makeId, nowIso } from '../utils.mjs';
import { validatePlatformPayload } from '../platforms.mjs';

const PREVIEW_URLS = {
  facebook: (id) => `https://facebook.com/posts/${id}`,
  twitter: (id) => `https://x.com/i/status/${id}`,
  instagram: (id) => `https://instagram.com/p/${id}`,
  youtube: (id) => `https://youtube.com/watch?v=${id}`,
  linkedin: (id) => `https://linkedin.com/feed/update/${id}`,
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Simulate simultaneous multi-platform publishing locally without external API keys.
 * Enforces real platform character & media constraints so users can test accurately.
 */
export async function publishWithSandbox({ post, items, scheduledAt = null }) {
  const tasks = items.map(async ({ platform, resolved }) => {
    const started = Date.now();
    await sleep(60 + Math.floor(Math.random() * 120));

    const check = validatePlatformPayload(resolved, post.contentType);
    if (!check.ok) {
      return {
        platform,
        provider: 'sandbox',
        status: 'failed',
        externalPostId: '',
        externalUrl: '',
        response: { warnings: check.warnings, errors: check.errors },
        errorMessage: check.errors.join(' '),
        durationMs: Date.now() - started,
        publishedAt: nowIso(),
      };
    }

    const simId = makeId('sim');
    const urlBuilder = PREVIEW_URLS[platform] || ((id) => `https://example.com/${platform}/${id}`);
    const status = scheduledAt ? 'scheduled' : 'success';

    return {
      platform,
      provider: 'sandbox',
      status,
      externalPostId: simId,
      externalUrl: urlBuilder(simId),
      response: {
        simulated: true,
        scheduledAt,
        warnings: check.warnings,
        charCount: resolved.text.length,
        mediaCount: resolved.images.length + resolved.videos.length,
      },
      errorMessage: '',
      durationMs: Date.now() - started,
      publishedAt: nowIso(),
    };
  });

  return Promise.all(tasks);
}
