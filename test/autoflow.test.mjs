import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { loadConfig } from '../server/config.mjs';
import { OmniDatabase } from '../server/db.mjs';
import { startServer } from '../server/index.mjs';
import {
  computeNextAutoSlot,
  executeAutoFlowPipeline,
  parseAppFlowyInput,
  pollTelegramInbox,
} from '../server/autoflow.mjs';
import { syncMiniApp } from '../scripts/sync-miniapp.mjs';

function makeTempConfig() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'omnipost-autoflow-test-'));
  return {
    dir,
    config: loadConfig({}, { dataDir: path.join(dir, 'data'), memoryDir: path.join(dir, 'no-memories') }),
  };
}

test('parseAppFlowyInput parses AppFlowy CSV, Markdown sections, and bullet lists cleanly', () => {
  const csv = [
    'Title,Topic,Content,Type,Status',
    'Morning Focus,5AM Focus Rule,"Subah bina phone ke 1 ghanta kaam karo.",short_video,Draft',
    'Already Done,Skip Topic,"Should be skipped",carousel,Published',
    'Night Rule,Silence,Raat ko agle din ka plan likho.,carousel,Todo',
  ].join('\n');

  const csvItems = parseAppFlowyInput(csv);
  assert.equal(csvItems.length, 2);
  assert.equal(csvItems[0].topic, '5AM Focus Rule');
  assert.equal(csvItems[0].contentType, 'short_video');
  assert.equal(csvItems[1].topic, 'Silence');

  const md = [
    '# Hook One',
    '- Silent discipline beats loud motivation.',
    '---',
    '## Hook Two',
    'Consistency creates compounding results.',
  ].join('\n');

  const mdItems = parseAppFlowyInput(md);
  assert.equal(mdItems.length, 2);
  assert.equal(mdItems[0].topic, 'Hook One');
  assert.match(mdItems[0].masterContent, /Silent discipline/);
  assert.equal(mdItems[1].topic, 'Hook Two');
});

test('computeNextAutoSlot selects next open IST slot without colliding with existing posts', () => {
  const nowMs = Date.parse('2026-12-06T02:00:00.000Z'); // 07:30 IST
  const slot1 = computeNextAutoSlot({
    existingPosts: [],
    slots: ['09:00', '19:30'],
    nowMs,
  });
  // 09:00 IST == 03:30 UTC
  assert.equal(slot1, '2026-12-06T03:30:00.000Z');

  const slot2 = computeNextAutoSlot({
    existingPosts: [{ status: 'scheduled', scheduledAt: slot1 }],
    slots: ['09:00', '19:30'],
    nowMs,
  });
  // 19:30 IST == 14:00 UTC
  assert.equal(slot2, '2026-12-06T14:00:00.000Z');
});

test('executeAutoFlowPipeline runs 5-node pipeline with MoneyPrinter video mock & keeps Twitter <= 280 chars', async () => {
  const { dir, config } = makeTempConfig();
  const db = new OmniDatabase(config);
  try {
    db.saveAutoFlowConfig({
      autoGenerateVideo: true,
      moneyPrinterUrl: 'http://127.0.0.1:8080',
      slots: ['09:00', '19:30'],
    });

    const fakeMp4 = Buffer.from('FAKE_MP4_BYTES');
    const fakeFetch = async (url) => {
      if (url.endsWith('/api/v1/videos')) {
        return new Response(JSON.stringify({ data: { task_id: 'mp_task_1' } }), { status: 200 });
      }
      if (url.includes('/api/v1/tasks/mp_task_1')) {
        return new Response(JSON.stringify({ data: { state: 1, videos: ['http://127.0.0.1:8080/tasks/out.mp4'] } }), { status: 200 });
      }
      if (url.endsWith('/tasks/out.mp4')) {
        return new Response(fakeMp4, { status: 200 });
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const res = await executeAutoFlowPipeline({
      db,
      config,
      fetchImpl: fakeFetch,
      input: {
        sourceType: 'manual',
        topic: 'Silent Discipline aur Focus',
        scheduleMode: 'auto_slot',
        generateVideo: true,
      },
    });

    assert.equal(res.run.status, 'scheduled');
    assert.equal(res.run.nodes.length, 5);
    assert.equal(res.run.nodes[2].status, 'done');
    assert.equal(res.post.status, 'scheduled');
    assert.equal(res.post.media.length, 1);
    assert.ok(res.post.platformOverrides.twitter.content.length <= 265);
    assert.ok(res.post.platformOverrides.youtube.title.length > 0);
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('pollTelegramInbox triggers AutoFlow from new Telegram messages and advances offset', async () => {
  const { dir, config } = makeTempConfig();
  const db = new OmniDatabase(config);
  try {
    db.saveAutoFlowConfig({ telegramToken: '123:test_token' });
    const fakeFetch = async (url) => {
      if (url.includes('/getUpdates')) {
        return new Response(
          JSON.stringify({
            ok: true,
            result: [
              { update_id: 501, message: { text: 'Daily Habit Formula' } },
            ],
          }),
          { status: 200 }
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const syncRes = await pollTelegramInbox({ db, config, fetchImpl: fakeFetch });
    assert.equal(syncRes.triggeredCount, 1);
    assert.equal(db.getAutoFlowConfig().telegramOffset, 501);
    assert.equal(db.listAutoFlowRuns().length, 1);
    assert.equal(db.listAutoFlowRuns()[0].sourceType, 'telegram_bot');
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('AutoFlow HTTP endpoints, CORS preflight for AntiGem Mini App, and syncMiniApp work end-to-end', async () => {
  const { dir, config } = makeTempConfig();
  const app = await startServer({ ...config, port: 0, host: '127.0.0.1' });
  try {
    // 1. CORS preflight for AntiGem Mini App origin
    const preflight = await fetch(`${app.url}/api/autoflow/state`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://com-omnipost-studio.antigem.invalid' },
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), 'https://com-omnipost-studio.antigem.invalid');

    // 2. Parse AppFlowy text and run batch AutoFlow via HTTP
    const parseResp = await fetch(`${app.url}/api/autoflow/parse-appflowy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '# Idea A\nFirst note\n# Idea B\nSecond note' }),
    });
    const parseJson = await parseResp.json();
    assert.equal(parseJson.count, 2);

    const runResp = await fetch(`${app.url}/api/autoflow/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sourceType: 'appflowy_import', scheduleMode: 'auto_slot', items: parseJson.items }),
    });
    assert.equal(runResp.status, 201);
    const runJson = await runResp.json();
    assert.equal(runJson.count, 2);
    assert.notEqual(runJson.runs[0].scheduledAt, runJson.runs[1].scheduledAt);

    // 3. Sync Mini App to temporary folder
    const miniTarget = path.join(dir, 'mini-app-out');
    const syncRes = await syncMiniApp({ targetDir: miniTarget });
    assert.ok(syncRes.fileCount >= 10);
    const manifest = JSON.parse(fs.readFileSync(path.join(miniTarget, 'manifest.json'), 'utf8'));
    assert.equal(manifest.id, 'com.omnipost.studio');
    assert.deepEqual(manifest.permissions.localhost.ports, [7979, 8080, 8501]);
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
