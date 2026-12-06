import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../server/config.mjs';
import { OmniDatabase } from '../server/db.mjs';
import { resolvePlatformPayload } from '../server/platforms.mjs';
import { buildAyrsharePostPayload, publishWithAyrshare } from '../server/providers/ayrshare.mjs';
import { buildPostizPostPayload, publishWithPostiz } from '../server/providers/postiz.mjs';
import { publishWithWebhook } from '../server/providers/webhook.mjs';
import { publishToWhatsApp } from '../server/providers/whatsapp.mjs';
import { publishWithDirectApi } from '../server/providers/direct.mjs';
import { computeAggregateStatus } from '../server/providers/index.mjs';
import { generateFull15PlatformKit, processVoiceCommand } from '../server/voice-ai.mjs';

function makeTempDb() {
  const tmpBase = process.env.TMPDIR || os.tmpdir();
  const dataDir = fs.mkdtempSync(path.join(tmpBase, 'omnipost-db-'));
  const config = loadConfig({}, { dataDir });
  const db = new OmniDatabase(config);
  return { db, dataDir, cleanup: () => { db.close(); fs.rmSync(dataDir, { recursive: true, force: true }); } };
}

test('database seeds all 15 channels, memories, templates, and masks/preserves secrets', () => {
  const { db, cleanup } = makeTempDb();
  try {
    const channels = db.listChannels();
    assert.equal(channels.length, 15);
    assert.deepEqual(
      channels.map((c) => c.platform),
      [
        'instagram', 'tiktok', 'youtube', 'threads', 'facebook', 'twitter',
        'linkedin', 'snapchat', 'pinterest', 'telegram', 'reddit', 'bluesky',
        'discord', 'mastodon', 'whatsapp',
      ]
    );
    assert.equal(channels.find((c) => c.platform === 'instagram')?.handle, '@the.black.tear.boy');
    assert.ok(db.listMemories().length >= 2);
    assert.ok(db.listTemplates().length >= 3);

    // Save API key -> must come back masked
    db.updateSettings({ activeProvider: 'ayrshare', ayrshareApiKey: 'ayr_secret_token_98765' });
    const pub1 = db.getPublicSettings();
    assert.equal(pub1.activeProvider, 'ayrshare');
    assert.equal(pub1.hasAyrshareApiKey, true);
    assert.equal(pub1.ayrshareApiKey, 'ayr_••••8765');

    // Sending masked placeholder back should NOT overwrite raw secret
    db.updateSettings({ activeProvider: 'ayrshare', ayrshareApiKey: pub1.ayrshareApiKey });
    assert.equal(db.getInternalSettings().ayrshareApiKey, 'ayr_secret_token_98765');

    // Explicit clear wipes it
    db.updateSettings({ clearAyrshareApiKey: true });
    assert.equal(db.getInternalSettings().ayrshareApiKey, '');
  } finally {
    cleanup();
  }
});

test('buildAyrsharePostPayload and buildPostizPostPayload construct accurate schemas', () => {
  const mediaVideo = { id: 'v1', mediaKind: 'video', url: '/uploads/v1.mp4' };
  const mediaThumb = { id: 'i1', mediaKind: 'image', url: '/uploads/i1.jpg' };
  const post = {
    title: 'How to Focus Daily',
    masterContent: 'Daily discipline unlocks everything.',
    hashtags: '#focus #mindset',
    linkUrl: 'https://example.com',
    platformOverrides: {},
  };

  const ytResolved = resolvePlatformPayload(post, 'youtube', null, [mediaVideo, mediaThumb]);
  const igResolved = resolvePlatformPayload(post, 'instagram', null, [mediaVideo, mediaThumb]);
  const fbResolved = resolvePlatformPayload(post, 'facebook', null, [mediaVideo, mediaThumb]);

  const ayrUrlMap = new Map([
    ['v1', 'https://cdn.example.com/v1.mp4'],
    ['i1', 'https://cdn.example.com/i1.jpg'],
  ]);
  const ayrPayload = buildAyrsharePostPayload({
    groupItems: [
      { platform: 'facebook', resolved: fbResolved },
      { platform: 'instagram', resolved: igResolved },
      { platform: 'youtube', resolved: ytResolved },
    ],
    mediaUrlMap: ayrUrlMap,
    scheduledAt: '2026-12-25T10:00:00.000Z',
  });

  assert.deepEqual(ayrPayload.platforms, ['facebook', 'instagram', 'youtube']);
  assert.equal(ayrPayload.youTubeOptions.title, 'How to Focus Daily');
  assert.equal(ayrPayload.youTubeOptions.visibility, 'public');
  assert.equal(ayrPayload.instagramOptions.reels, true);
  assert.equal(ayrPayload.scheduleDate, '2026-12-25T10:00:00.000Z');

  const postizPayload = buildPostizPostPayload({
    validItems: [
      { platform: 'facebook', channel: { externalIntegrationId: 'int_fb' }, resolved: fbResolved },
      { platform: 'youtube', channel: { externalIntegrationId: 'int_yt' }, resolved: ytResolved },
    ],
    mediaRefMap: new Map([
      ['v1', { id: 'p_v1', path: 'https://uploads.postiz.com/v1.mp4' }],
      ['i1', { id: 'p_i1', path: 'https://uploads.postiz.com/i1.jpg' }],
    ]),
    scheduledAt: null,
  });

  assert.equal(postizPayload.type, 'now');
  assert.equal(postizPayload.posts.length, 2);
  assert.equal(postizPayload.posts[0].settings.__type, 'facebook');
  assert.equal(postizPayload.posts[1].settings.__type, 'youtube');
  assert.equal(postizPayload.posts[1].settings.title, 'How to Focus Daily');
});

test('computeAggregateStatus accurately summarizes mixed platform outcomes', () => {
  assert.equal(computeAggregateStatus([{ status: 'success' }, { status: 'manual_action' }]), 'published');
  assert.equal(computeAggregateStatus([{ status: 'success' }, { status: 'failed' }]), 'partial');
  assert.equal(computeAggregateStatus([{ status: 'failed' }]), 'failed');
  assert.equal(computeAggregateStatus([{ status: 'scheduled' }], true), 'scheduled');
});

test('publishWithAyrshare, publishWithPostiz, publishWithWebhook, and WhatsApp Cloud/Bridge handle HTTP responses accurately', async () => {
  const { db, cleanup } = makeTempDb();
  const originalFetch = globalThis.fetch;
  try {
    const post = {
      id: 'post_1',
      title: 'Test Video',
      masterContent: 'Simultaneous test post!',
      hashtags: '#test',
      contentType: 'text',
      linkUrl: '',
      platformOverrides: {},
    };

    // Mock Ayrshare batch success + partial platform error
    globalThis.fetch = async (url, opts) => {
      assert.equal(url, 'https://api.ayrshare.com/api/post');
      const body = JSON.parse(opts.body);
      assert.deepEqual(body.platforms, ['facebook', 'twitter']);
      return new Response(
        JSON.stringify({
          postIds: [{ platform: 'facebook', id: 'fb_99', postUrl: 'https://fb.com/99', status: 'success' }],
          errors: [{ platform: 'twitter', message: 'Duplicate tweet' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const ayrRes = await publishWithAyrshare({
      post,
      items: [
        { platform: 'facebook', resolved: resolvePlatformPayload(post, 'facebook', null, []) },
        { platform: 'twitter', resolved: resolvePlatformPayload(post, 'twitter', null, []) },
      ],
      settings: { ayrshareApiKey: 'test_key', publicBaseUrl: '' },
      db,
    });
    assert.equal(ayrRes.find((r) => r.platform === 'facebook').status, 'success');
    assert.equal(ayrRes.find((r) => r.platform === 'twitter').status, 'failed');
    assert.match(ayrRes.find((r) => r.platform === 'twitter').errorMessage, /Duplicate tweet/);

    // Mock Postiz simultaneous post
    globalThis.fetch = async (url) => {
      assert.equal(url, 'https://api.postiz.com/public/v1/posts');
      return new Response(
        JSON.stringify([{ postId: 'pz_101', integration: 'int_li' }]),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const pzRes = await publishWithPostiz({
      post,
      items: [
        {
          platform: 'linkedin',
          channel: { externalIntegrationId: 'int_li' },
          resolved: resolvePlatformPayload(post, 'linkedin', null, []),
        },
      ],
      settings: { postizApiKey: 'pz_key', postizBaseUrl: 'https://api.postiz.com/public/v1' },
      db,
    });
    assert.equal(pzRes[0].status, 'success');
    assert.equal(pzRes[0].externalPostId, 'pz_101');

    // Mock Custom Webhook with HMAC signature header
    globalThis.fetch = async (url, opts) => {
      assert.equal(url, 'https://hook.example.com/publish');
      assert.ok(opts.headers['X-OmniPost-Signature']?.startsWith('sha256='));
      return new Response(JSON.stringify({ ok: true, id: 'wh_55' }), { status: 200 });
    };

    const whRes = await publishWithWebhook({
      post,
      items: [{ platform: 'facebook', resolved: resolvePlatformPayload(post, 'facebook', null, []) }],
      settings: { webhookUrl: 'https://hook.example.com/publish', webhookSecret: 'sec_123' },
    });
    assert.equal(whRes[0].status, 'success');
    assert.equal(whRes[0].externalPostId, 'wh_55');

    // Mock WhatsApp Cloud API
    globalThis.fetch = async (url) => {
      assert.match(url, /graph\.facebook\.com\/v21\.0\/112233\/messages/);
      return new Response(JSON.stringify({ messages: [{ id: 'wamid.123' }] }), { status: 200 });
    };

    const waCloudRes = await publishToWhatsApp({
      post,
      resolved: resolvePlatformPayload(post, 'whatsapp', { defaultSettings: { deliveryMode: 'cloud_api' } }, []),
      settings: {
        whatsappMode: 'cloud_api',
        whatsappCloudToken: 'wa_tok',
        whatsappPhoneNumberId: '112233',
        whatsappRecipients: '+91 9876543210',
      },
    });
    assert.equal(waCloudRes.status, 'success');
    assert.equal(waCloudRes.externalPostId, 'wamid.123');
  } finally {
    globalThis.fetch = originalFetch;
    cleanup();
  }
});

test('direct free API connectors (FB, IG, YT, LinkedIn, X) and secret masking work accurately', async () => {
  const { db, dataDir, cleanup } = makeTempDb();
  const originalFetch = globalThis.fetch;
  try {
    // Secrets are masked on read and preserved when masked value is re-submitted
    db.saveChannelSecrets('twitter', { accountId: '@demo', accessToken: 'x_oauth2_secret_9988' });
    const masked = db.getChannelSecretsMasked('twitter');
    assert.equal(masked.configured, true);
    assert.equal(masked.fields.accessToken, 'x_oa••••9988');

    db.saveChannelSecrets('twitter', { accessToken: masked.fields.accessToken });
    assert.equal(db.getChannelSecretsInternal('twitter').accessToken, 'x_oauth2_secret_9988');

    const videoFile = path.join(dataDir, 'clip.mp4');
    fs.writeFileSync(videoFile, Buffer.from('00000018ftypmp42'));
    const videoMedia = { id: 'v1', filename: 'clip.mp4', originalName: 'clip.mp4', mimeType: 'video/mp4', mediaKind: 'video', localPath: videoFile, url: '/uploads/clip.mp4' };

    const post = {
      id: 'post_direct',
      title: 'Direct YT Test',
      masterContent: 'Direct API post!',
      hashtags: '#direct',
      contentType: 'short_video',
      linkUrl: '',
      platformOverrides: {},
    };

    // Mock X v2 tweet
    globalThis.fetch = async (url, opts) => {
      assert.equal(url, 'https://api.x.com/2/tweets');
      assert.equal(opts.headers.Authorization, 'Bearer x_oauth2_secret_9988');
      return new Response(JSON.stringify({ data: { id: 'tw_777' } }), { status: 201 });
    };
    const xOut = await publishWithDirectApi({
      post,
      platform: 'twitter',
      resolved: resolvePlatformPayload(post, 'twitter', null, []),
      db,
      settings: {},
    });
    assert.equal(xOut.status, 'success');
    assert.equal(xOut.externalPostId, 'tw_777');

    // Mock LinkedIn /rest/posts
    db.saveChannelSecrets('linkedin', { accountId: 'urn:li:person:abc123', accessToken: 'li_tok_1' });
    globalThis.fetch = async (url, opts) => {
      assert.equal(url, 'https://api.linkedin.com/rest/posts');
      assert.equal(opts.headers['LinkedIn-Version'], '202611');
      return new Response('', { status: 201, headers: { 'x-restli-id': 'urn:li:share:555' } });
    };
    const liOut = await publishWithDirectApi({
      post,
      platform: 'linkedin',
      resolved: resolvePlatformPayload(post, 'linkedin', null, []),
      db,
      settings: {},
    });
    assert.equal(liOut.status, 'success');
    assert.equal(liOut.externalPostId, 'urn:li:share:555');

    // Mock YouTube Data API v3 multipart upload
    db.saveChannelSecrets('youtube', { accessToken: 'yt_tok_1' });
    globalThis.fetch = async (url) => {
      assert.match(url, /googleapis\.com\/upload\/youtube\/v3\/videos/);
      return new Response(JSON.stringify({ id: 'yt_vid_888' }), { status: 200 });
    };
    const ytOut = await publishWithDirectApi({
      post,
      platform: 'youtube',
      resolved: resolvePlatformPayload(post, 'youtube', null, [videoMedia]),
      db,
      settings: {},
    });
    assert.equal(ytOut.status, 'success');
    assert.equal(ytOut.externalPostId, 'yt_vid_888');

    // Mock Facebook Page feed post
    db.saveChannelSecrets('facebook', { accountId: '100200300', accessToken: 'fb_tok_1' });
    globalThis.fetch = async (url) => {
      assert.match(url, /graph\.facebook\.com\/v21\.0\/100200300\/feed/);
      return new Response(JSON.stringify({ id: 'fb_100_1' }), { status: 200 });
    };
    const fbOut = await publishWithDirectApi({
      post,
      platform: 'facebook',
      resolved: resolvePlatformPayload(post, 'facebook', null, []),
      db,
      settings: {},
    });
    assert.equal(fbOut.status, 'success');
    assert.equal(fbOut.externalPostId, 'fb_100_1');

    // Mock Telegram Bot API
    db.saveChannelSecrets('telegram', { accountId: '@theblacktearboy', accessToken: 'tg_bot_tok' });
    globalThis.fetch = async (url) => {
      assert.match(url, /api\.telegram\.org\/bot.*\/sendMessage/);
      return new Response(JSON.stringify({ ok: true, result: { message_id: 42 } }), { status: 200 });
    };
    const tgOut = await publishWithDirectApi({
      post,
      platform: 'telegram',
      resolved: resolvePlatformPayload(post, 'telegram', null, []),
      db,
      settings: {},
    });
    assert.equal(tgOut.status, 'success');
    assert.equal(tgOut.externalPostId, '42');

    // Mock Discord Webhook API
    db.saveChannelSecrets('discord', { accessToken: 'https://discord.com/api/webhooks/123/abc' });
    globalThis.fetch = async (url) => {
      assert.match(url, /discord\.com\/api\/webhooks\/123\/abc/);
      return new Response(JSON.stringify({ id: 'dc_901' }), { status: 200 });
    };
    const dcOut = await publishWithDirectApi({
      post,
      platform: 'discord',
      resolved: resolvePlatformPayload(post, 'discord', null, []),
      db,
      settings: {},
    });
    assert.equal(dcOut.status, 'success');
    assert.equal(dcOut.externalPostId, 'dc_901');

    // Mock Bluesky AT Protocol API
    db.saveChannelSecrets('bluesky', { accountId: 'creator.bsky.social', accessToken: 'app-pass-123' });
    globalThis.fetch = async (url) => {
      if (url.endsWith('createSession')) {
        return new Response(JSON.stringify({ accessJwt: 'jwt1', did: 'did:plc:123', handle: 'creator.bsky.social' }), { status: 200 });
      }
      assert.match(url, /createRecord/);
      return new Response(JSON.stringify({ uri: 'at://did:plc:123/app.bsky.feed.post/3abc' }), { status: 200 });
    };
    const bskyOut = await publishWithDirectApi({
      post,
      platform: 'bluesky',
      resolved: resolvePlatformPayload(post, 'bluesky', null, []),
      db,
      settings: {},
    });
    assert.equal(bskyOut.status, 'success');
    assert.match(bskyOut.externalUrl, /bsky\.app\/profile\/creator\.bsky\.social\/post\/3abc/);

    // Mock Mastodon REST API
    db.saveChannelSecrets('mastodon', { accountId: 'https://mastodon.social', accessToken: 'mast_tok_1' });
    globalThis.fetch = async (url) => {
      assert.equal(url, 'https://mastodon.social/api/v1/statuses');
      return new Response(JSON.stringify({ id: 'm_501', url: 'https://mastodon.social/@user/501' }), { status: 200 });
    };
    const mastOut = await publishWithDirectApi({
      post,
      platform: 'mastodon',
      resolved: resolvePlatformPayload(post, 'mastodon', null, []),
      db,
      settings: {},
    });
    assert.equal(mastOut.status, 'success');
    assert.equal(mastOut.externalPostId, 'm_501');
  } finally {
    globalThis.fetch = originalFetch;
    cleanup();
  }
});

test('memory-aware Voice AI generates complete 15-platform kit and parses Hinglish commands', async () => {
  const { db, cleanup } = makeTempDb();
  try {
    const memories = db.listMemories({ activeOnly: true });
    const channels = db.listChannels();
    const kit = generateFull15PlatformKit({
      topic: 'Silent Discipline',
      contentType: 'carousel',
      theme: 'Dark Fire',
      memories,
      channels,
    });

    assert.equal(Object.keys(kit.platformOverrides).length, 15);
    assert.equal(kit.carouselSlides.length, 10);
    assert.equal(kit.carouselSlides[0].watermark, '@the.black.tear.boy');
    assert.ok(kit.igVariants.viralHook);
    assert.ok(kit.igVariants.emotionalHook);
    assert.ok(kit.igVariants.shortPunchy);
    assert.ok(kit.igPinnedComments.maxEngagementPoll);
    assert.ok(kit.liVariants.thoughtLeadership);
    assert.ok(kit.platformOverrides.tiktok.hashtags.includes('#fyp'));
    assert.ok(kit.platformOverrides.youtube.description.includes('Chapters:'));
    assert.equal(kit.platformOverrides.reddit.settings.subreddit, 'r/selfimprovement');

    const memQuery = await processVoiceCommand({
      transcript: 'Mera handle aur memories batao',
      memories,
      channels,
    });
    assert.equal(memQuery.ok, true);
    assert.match(memQuery.replyText, /@the\.black\.tear\.boy/);

    const saveCmd = await processVoiceCommand({
      transcript: 'Remember ki mere TikTok par cover text red gold rakhna hai',
      memories,
      channels,
    });
    assert.equal(saveCmd.actions[0]?.type, 'save_memory');

    const genCmd = await processVoiceCommand({
      transcript: 'Night Hustle ke upar 15 platform kit banao',
      memories,
      channels,
    });
    assert.equal(genCmd.actions[0]?.type, 'apply_kit');
    assert.equal(Object.keys(genCmd.generatedKit.platformOverrides).length, 15);
  } finally {
    cleanup();
  }
});
