import { resolvePlatformPayload } from '../platforms.mjs';
import { nowIso } from '../utils.mjs';
import { publishWithSandbox } from './sandbox.mjs';
import { publishWithAyrshare, testAyrshareConnection } from './ayrshare.mjs';
import { fetchPostizIntegrations, publishWithPostiz } from './postiz.mjs';
import { publishWithWebhook, testWebhookConnection } from './webhook.mjs';
import { publishToWhatsApp } from './whatsapp.mjs';
import { publishWithDirectApi } from './direct.mjs';
import { buildShareHubItem } from './sharehub.mjs';

/**
 * Determine aggregate post status from per-platform results.
 */
export function computeAggregateStatus(results, wasScheduledViaProvider = false) {
  if (!results || results.length === 0) return 'failed';
  const okStates = new Set(['success', 'scheduled', 'manual_action', 'shared']);
  const readyShareStates = new Set(['ready_share', 'manual_action']);

  const failCount = results.filter((r) => r.status === 'failed').length;
  const okCount = results.filter((r) => okStates.has(r.status)).length;
  const readyShareCount = results.filter((r) => r.status === 'ready_share').length;

  if (failCount === 0 && wasScheduledViaProvider) return 'scheduled';
  if (failCount === 0 && readyShareCount > 0 && results.every((r) => r.status === 'ready_share' || r.status === 'shared' || r.status === 'success')) {
    return readyShareCount === results.length || okCount < results.length ? 'ready_share' : 'published';
  }
  if (failCount === 0) return 'published';
  if (okCount > 0 || results.some((r) => readyShareStates.has(r.status))) return 'partial';
  return 'failed';
}

/**
 * Dispatch a post simultaneously across all requested platforms.
 * Respects per-platform mode (`share_hub`, `direct_api`) as well as global aggregator mode (`ayrshare`, `postiz`, `webhook`, `sandbox`).
 */
export async function dispatchPostSimultaneously(db, post, { platformsOverride = null, scheduledAt = null } = {}) {
  const settings = db.getInternalSettings();
  const globalProvider = settings.activeProvider || 'share_hub';
  const channels = new Map(db.listChannels().map((c) => [c.platform, c]));

  const requestedPlatforms = Array.isArray(platformsOverride) && platformsOverride.length > 0
    ? platformsOverride
    : post.targetPlatforms;

  const shareHubItems = [];
  const directApiItems = [];
  const aggregatorItems = [];
  const whatsappItems = [];
  const skippedFailures = [];

  for (const platform of requestedPlatforms) {
    const channel = channels.get(platform);
    if (!channel || !channel.installed || !channel.enabled) {
      skippedFailures.push({
        platform,
        provider: globalProvider,
        status: 'failed',
        externalPostId: '',
        externalUrl: '',
        response: {},
        errorMessage: `${platform}: App installed ya enabled nahi hai.`,
        durationMs: 0,
        publishedAt: nowIso(),
      });
      continue;
    }

    const resolved = resolvePlatformPayload(post, platform, channel, post.media || []);

    if (platform === 'whatsapp') {
      // In Share Hub mode with share_kit default, unify neatly into the 1-Tap Launch Deck unless Cloud/Bridge is set
      const waMode = resolved.settings.deliveryMode || settings.whatsappMode || 'share_kit';
      if (waMode === 'cloud_api' || waMode === 'bridge_webhook') {
        whatsappItems.push({ platform, channel, resolved });
      } else {
        shareHubItems.push({ platform, channel, resolved });
      }
      continue;
    }

    // Channel-level Direct Free API takes priority when user explicitly configured & enabled direct_api
    if (channel.deliveryMode === 'direct_api' && channel.directConfigured) {
      directApiItems.push({ platform, channel, resolved });
      continue;
    }

    if (globalProvider === 'ayrshare' || globalProvider === 'postiz' || globalProvider === 'webhook' || globalProvider === 'sandbox') {
      aggregatorItems.push({ platform, channel, resolved });
    } else {
      shareHubItems.push({ platform, channel, resolved });
    }
  }

  const parallelJobs = [];

  if (shareHubItems.length > 0) {
    parallelJobs.push(
      Promise.resolve(shareHubItems.map(({ platform, resolved }) => buildShareHubItem({ post, platform, resolved })))
    );
  }

  for (const item of directApiItems) {
    parallelJobs.push(
      publishWithDirectApi({ post, platform: item.platform, resolved: item.resolved, db, settings }).then((r) => [r])
    );
  }

  if (aggregatorItems.length > 0) {
    if (globalProvider === 'ayrshare') {
      parallelJobs.push(publishWithAyrshare({ post, items: aggregatorItems, settings, db, scheduledAt }));
    } else if (globalProvider === 'postiz') {
      parallelJobs.push(publishWithPostiz({ post, items: aggregatorItems, settings, db, scheduledAt }));
    } else if (globalProvider === 'webhook') {
      parallelJobs.push(publishWithWebhook({ post, items: aggregatorItems, settings, scheduledAt }));
    } else {
      parallelJobs.push(publishWithSandbox({ post, items: aggregatorItems, scheduledAt }));
    }
  }

  for (const waItem of whatsappItems) {
    parallelJobs.push(
      publishToWhatsApp({ post, resolved: waItem.resolved, settings }).then((res) => [res])
    );
  }

  const settled = await Promise.all(parallelJobs);
  const allResults = [...skippedFailures, ...settled.flat()];

  for (const result of allResults) {
    db.upsertPostResult(post.id, result);
  }

  const finalStatus = computeAggregateStatus(allResults, Boolean(scheduledAt));
  const pinWindowEndsAt = !scheduledAt && finalStatus !== 'failed' && !post.pinWindowEndsAt
    ? new Date(Date.now() + 30 * 60 * 1000).toISOString()
    : post.pinWindowEndsAt;

  const updatedPost = db.updatePost(post.id, {
    status: finalStatus,
    publishedAt: scheduledAt ? null : nowIso(),
    pinWindowEndsAt,
  });

  return { post: updatedPost, results: allResults };
}

/** Test connectivity for the currently configured publishing engine. */
export async function testActiveProvider(db) {
  const settings = db.getInternalSettings();
  const provider = settings.activeProvider || 'share_hub';

  if (provider === 'ayrshare') {
    return { provider, ...(await testAyrshareConnection(settings)) };
  }
  if (provider === 'postiz') {
    const res = await fetchPostizIntegrations(settings);
    return { provider, ...res };
  }
  if (provider === 'webhook') {
    return { provider, ...(await testWebhookConnection(settings)) };
  }
  if (provider === 'share_hub') {
    return {
      provider: 'share_hub',
      ok: true,
      message: '1-Tap Phone Share Hub active hai — zero API key setup, saare 15 trending apps ready hain.',
    };
  }
  return {
    provider: 'sandbox',
    ok: true,
    message: 'Offline Simulator mode active hai.',
  };
}
