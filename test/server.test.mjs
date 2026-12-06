import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../server/config.mjs';
import { startServer } from '../server/index.mjs';

async function createTestServer() {
  const tmpBase = process.env.TMPDIR || os.tmpdir();
  const dataDir = fs.mkdtempSync(path.join(tmpBase, 'omnipost-srv-'));
  const config = loadConfig({ HOST: '127.0.0.1', PORT: '0' }, { dataDir });
  const srv = await startServer(config);
  return {
    ...srv,
    cleanup: async () => {
      await srv.close();
      fs.rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

test('full end-to-end workflow: default 1-Tap Share Hub, dashboard summary, mark-shared, sandbox/retry, schedule, PIN lock', async () => {
  const srv = await createTestServer();
  try {
    // 1. Health & Dashboard Home Summary (all 15 apps pre-installed in share_hub mode)
    const health = await fetch(`${srv.url}/api/health`).then((r) => r.json());
    assert.equal(health.ok, true);
    assert.equal(health.provider, 'share_hub');

    const dash = await fetch(`${srv.url}/api/dashboard`).then((r) => r.json());
    assert.equal(dash.stats.installedAppsCount, 15);
    assert.equal(dash.channels.length, 15);
    assert.equal(dash.creatorProfile.handle, '@the.black.tear.boy');

    const html = await fetch(`${srv.url}/`).then((r) => r.text());
    assert.match(html, /OmniPost/);

    // 1b. Personal Memory Vault & On-Phone Voice AI endpoints
    const memList = await fetch(`${srv.url}/api/memories`).then((r) => r.json());
    assert.ok(memList.memories.length >= 2);

    const voxCmd = await fetch(`${srv.url}/api/voice/command`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transcript: 'Remember ki mere YouTube Shorts 45 sec ke honge' }),
    }).then((r) => r.json());
    assert.equal(voxCmd.ok, true);
    assert.ok(voxCmd.memories.some((m) => m.content.includes('45 sec')));

    const kitRes = await fetch(`${srv.url}/api/voice/generate-kit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic: 'Silent Focus', contentType: 'short_video', theme: 'Dark Fire' }),
    }).then((r) => r.json());
    assert.equal(kitRes.ok, true);
    assert.equal(Object.keys(kitRes.kit.platformOverrides).length, 15);

    // 2. Streaming binary upload for video + JSON upload for image
    const videoRes = await fetch(`${srv.url}/api/media/upload?filename=short_clip.mp4`, {
      method: 'POST',
      headers: { 'Content-Type': 'video/mp4' },
      body: Buffer.from('00000018ftypmp42', 'utf8'),
    });
    assert.equal(videoRes.status, 201);
    const videoAsset = (await videoRes.json()).media;
    assert.equal(videoAsset.mediaKind, 'video');

    const imgRes = await fetch(`${srv.url}/api/media/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: 'thumb.png',
        data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      }),
    });
    assert.equal(imgRes.status, 201);
    const imgAsset = (await imgRes.json()).media;
    assert.equal(imgAsset.mediaKind, 'image');

    // Verify uploaded file can be served and traversal is blocked
    const servedImg = await fetch(`${srv.url}${imgAsset.url}`);
    assert.equal(servedImg.status, 200);
    const traversal = await fetch(`${srv.url}/uploads/..%2Fomnipost.db`);
    assert.equal(traversal.status, 404);

    // 3. Default 1-Tap Share Hub launch across all 15 apps + mark-shared progression + pin timer
    const platforms = [
      'instagram', 'tiktok', 'youtube', 'threads', 'facebook', 'twitter',
      'linkedin', 'snapchat', 'pinterest', 'telegram', 'reddit', 'bluesky',
      'discord', 'mastodon', 'whatsapp',
    ];
    const launchRes = await fetch(`${srv.url}/api/posts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'publish_now',
        title: 'Daily Discipline Reel',
        masterContent: 'Aaj ka kaam kal par mat chhodo.',
        hashtags: '#mindset #india',
        contentType: 'short_video',
        mediaIds: [videoAsset.id, imgAsset.id],
        platformOverrides: kitRes.kit.platformOverrides,
        targetPlatforms: platforms,
      }),
    });
    assert.equal(launchRes.status, 201);
    const launchJson = await launchRes.json();
    assert.equal(launchJson.post.status, 'ready_share');
    assert.equal(launchJson.results.length, 15);
    assert.ok(launchJson.results.every((r) => r.status === 'ready_share'));
    assert.ok(launchJson.post.pinWindowEndsAt);

    // Mark all 15 shared -> aggregate post becomes 'published'
    let latestPost;
    for (const p of platforms) {
      const markRes = await fetch(`${srv.url}/api/posts/${launchJson.post.id}/mark-shared`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ platform: p }),
      });
      assert.equal(markRes.status, 200);
      latestPost = (await markRes.json()).post;
    }
    assert.equal(latestPost.status, 'published');

    const pinDoneRes = await fetch(`${srv.url}/api/posts/${launchJson.post.id}/mark-pin-done`, { method: 'POST' });
    assert.equal(pinDoneRes.status, 200);
    assert.ok((await pinDoneRes.json()).post.pinCompletedAt);

    // 4. Switch to sandbox mode briefly to test partial failure & retry flow
    await fetch(`${srv.url}/api/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ activeProvider: 'sandbox' }),
    });

    const partialRes = await fetch(`${srv.url}/api/posts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'publish_now',
        masterContent: 'Text only check',
        contentType: 'text',
        mediaIds: [],
        targetPlatforms: ['facebook', 'instagram'],
      }),
    });
    const partialJson = await partialRes.json();
    assert.equal(partialJson.post.status, 'partial');

    await fetch(`${srv.url}/api/posts/${partialJson.post.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mediaIds: [imgAsset.id], contentType: 'image' }),
    });
    const retryRes = await fetch(`${srv.url}/api/posts/${partialJson.post.id}/retry`, { method: 'POST' });
    const retryJson = await retryRes.json();
    assert.equal(retryJson.post.status, 'published');

    // 5. Local scheduled post + scheduler tick execution
    const pastIso = new Date(Date.now() - 10_000).toISOString();
    const schedRes = await fetch(`${srv.url}/api/posts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'schedule',
        scheduleMode: 'local',
        scheduledAt: pastIso,
        masterContent: 'Scheduled post firing automatically!',
        contentType: 'text',
        targetPlatforms: ['facebook', 'linkedin'],
      }),
    });
    const schedJson = await schedRes.json();
    assert.equal(schedJson.post.status, 'scheduled');

    const tickRes = await fetch(`${srv.url}/api/scheduler/tick`, { method: 'POST' });
    const tickJson = await tickRes.json();
    assert.equal(tickJson.processedCount, 1);
    assert.equal(tickJson.processed[0].post.status, 'published');

    // 6. Channel direct credentials save & delete
    const credPut = await fetch(`${srv.url}/api/channels/twitter/credentials`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: '@tester', accessToken: 'tok_secret_12345' }),
    });
    assert.equal(credPut.status, 200);
    const credJson = await credPut.json();
    assert.equal(credJson.channel.deliveryMode, 'direct_api');
    assert.equal(credJson.channel.directConfigured, true);

    const credDel = await fetch(`${srv.url}/api/channels/twitter/credentials`, { method: 'DELETE' });
    assert.equal(credDel.status, 200);
    assert.equal((await credDel.json()).channel.deliveryMode, 'share_hub');

    // 7. PIN lock protection & login
    const setPin = await fetch(`${srv.url}/api/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ newPin: '4321' }),
    });
    assert.equal(setPin.status, 200);

    const blocked = await fetch(`${srv.url}/api/posts`);
    assert.equal(blocked.status, 401);

    const loginRes = await fetch(`${srv.url}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: '4321' }),
    });
    assert.equal(loginRes.status, 200);
    const cookie = loginRes.headers.get('set-cookie').split(';')[0];

    const allowed = await fetch(`${srv.url}/api/posts`, { headers: { Cookie: cookie } });
    assert.equal(allowed.status, 200);
  } finally {
    await srv.cleanup();
  }
});
