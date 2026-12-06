import { apiRequest, uploadMediaFile } from '../api.js';
import { escapeHtml, formatDateTime } from '../platforms.js';

function nodeStatusBadge(status) {
  if (status === 'done') return 'ok';
  if (status === 'armed' || status === 'running' || status === 'scheduled') return 'info';
  if (status === 'skipped') return 'warn';
  if (status === 'error' || status === 'failed') return 'err';
  return '';
}

function renderNodePipeline(nodes = null) {
  const defaultNodes = [
    { id: '1_trigger', label: '1. 1-Place Drop', status: 'done', summary: 'Topic / Media / AppFlowy' },
    { id: '2_ai_kit', label: '2. AI 15-App Kit', status: 'done', summary: 'Hooks, Captions & #Tags' },
    { id: '3_video_gen', label: '3. Video Gen', status: 'info', summary: 'Upload or MoneyPrinter' },
    { id: '4_auto_schedule', label: '4. Auto-Slot', status: 'info', summary: 'IST Peak Queue' },
    { id: '5_auto_publish', label: '5. Auto-Upload', status: 'armed', summary: 'Direct APIs + 1-Tap' },
  ];
  const list = Array.isArray(nodes) && nodes.length > 0 ? nodes : defaultNodes;
  return `
    <div class="flow-canvas">
      ${list.map((n, idx) => `
        <div class="flow-node flow-${escapeHtml(nodeStatusBadge(n.status) || 'idle')}">
          <div class="flow-node-top">
            <strong>${escapeHtml(n.label)}</strong>
            <span class="badge ${nodeStatusBadge(n.status)}">${escapeHtml(n.status)}</span>
          </div>
          <div class="muted" style="font-size:0.72rem;margin-top:4px">${escapeHtml(n.summary || '')}</div>
        </div>
        ${idx < list.length - 1 ? '<div class="flow-arrow">&#8595;</div>' : ''}
      `).join('')}
    </div>
  `;
}

export async function renderAutoFlowView(ctx, subTab = 'drop') {
  const { state, showToast, refreshAll, openLaunchDeckModal, switchTab } = ctx;
  const root = document.getElementById('view-root');

  let flowState;
  try {
    flowState = await apiRequest('/api/autoflow/state');
  } catch (err) {
    root.innerHTML = `<div class="card"><div class="error-text">${escapeHtml(err.message)}</div></div>`;
    return;
  }

  const cfg = flowState.config || {};
  const runs = flowState.runs || [];
  const mpHealth = flowState.moneyPrinter || { ok: false };
  const channels = state.channels || [];
  const directCount = channels.filter((c) => c.installed && c.enabled && c.deliveryMode === 'direct_api' && c.directConfigured).length;
  const enabledCount = channels.filter((c) => c.installed && c.enabled).length;
  const latestRun = runs[0] || null;
  let uploadedMediaIds = [];
  let parsedBatchItems = [];

  root.innerHTML = `
    <div class="card hero-card">
      <div class="card-head" style="margin-bottom:8px">
        <div>
          <div class="row-wrap" style="gap:6px;margin-bottom:6px">
            <span class="badge ok">n8n-Style Pipeline</span>
            <span class="badge ${directCount > 0 ? 'ok' : 'warn'}">${directCount}/${enabledCount} Direct Auto-Upload</span>
            <span class="badge ${mpHealth.ok ? 'ok' : ''}">MoneyPrinter: ${mpHealth.ok ? 'Online' : 'Offline'}</span>
          </div>
          <h2 class="card-title">AutoFlow — 1 Upload &rarr; Auto-Generate &rarr; Auto-Schedule</h2>
          <p class="muted" style="margin:3px 0 0;font-size:0.78rem">
            Ek jagah topic, AppFlowy export, ya video daalein — yeh workflow khud 15-app kit banakar next IST slot par auto-schedule &amp; publish karta hai.
          </p>
        </div>
      </div>

      ${renderNodePipeline(latestRun ? latestRun.nodes : null)}

      <div class="seg-group" id="flow-subtabs" style="margin-top:12px">
        <button type="button" class="seg-btn ${subTab === 'drop' ? 'active' : ''}" data-sub="drop">1-Place Drop</button>
        <button type="button" class="seg-btn ${subTab === 'appflowy' ? 'active' : ''}" data-sub="appflowy">AppFlowy Import</button>
        <button type="button" class="seg-btn ${subTab === 'triggers' ? 'active' : ''}" data-sub="triggers">Triggers &amp; Slots</button>
      </div>
    </div>

    ${subTab === 'drop' ? `
      <div class="card">
        <h3 class="card-title" style="margin-bottom:10px">Single Upload / Topic Drop</h3>
        <form id="flow-drop-form" class="col-stack">
          <div class="field">
            <label>Topic / Video Idea</label>
            <input type="text" id="flow-topic" placeholder="e.g. Subah 5 baje uthne ke 3 silent rules" required />
          </div>
          <div class="field">
            <label>Optional Custom Script / Notes</label>
            <textarea id="flow-script" style="min-height:74px" placeholder="Khali chhodein toh AI khud script + 15-app captions bana dega..."></textarea>
          </div>
          <div class="row-wrap">
            <div class="field" style="flex:1 1 135px">
              <label>Theme</label>
              <select id="flow-theme">
                <option value="Dark Fire" ${cfg.defaultTheme === 'Dark Fire' ? 'selected' : ''}>Dark Fire</option>
                <option value="Gold Minimal" ${cfg.defaultTheme === 'Gold Minimal' ? 'selected' : ''}>Gold Minimal</option>
                <option value="Neon Purple" ${cfg.defaultTheme === 'Neon Purple' ? 'selected' : ''}>Neon Purple</option>
              </select>
            </div>
            <div class="field" style="flex:1 1 145px">
              <label>Schedule Action</label>
              <select id="flow-sched-mode">
                <option value="auto_slot">Auto-Schedule Next Slot (${escapeHtml((cfg.slots || ['09:00', '19:30']).join(', '))})</option>
                <option value="now">Publish Now</option>
              </select>
            </div>
          </div>

          <div class="field">
            <label>Optional Photo / Video Upload (Realme Gallery)</label>
            <div class="row-wrap">
              <label class="btn btn-sm" style="cursor:pointer">
                + Pick Video / Photo
                <input type="file" id="flow-media-input" accept="image/*,video/*" hidden />
              </label>
              <span id="flow-media-status" class="muted" style="font-size:0.78rem">No file selected</span>
            </div>
          </div>

          <label class="row-wrap" style="gap:8px;font-size:0.84rem;cursor:pointer">
            <input type="checkbox" id="flow-gen-video" ${cfg.autoGenerateVideo ? 'checked' : ''} style="width:auto" />
            <span>Agar media upload na ho toh MoneyPrinterTurbo API (${escapeHtml(cfg.moneyPrinterUrl || 'http://127.0.0.1:8080')}) se auto-video banayein</span>
          </label>

          <button type="submit" class="btn btn-primary full-width" id="flow-run-btn">&#9889; Run AutoFlow Pipeline</button>
        </form>
      </div>
    ` : ''}

    ${subTab === 'appflowy' ? `
      <div class="card">
        <h3 class="card-title" style="margin-bottom:6px">AppFlowy Markdown / CSV Batch Import</h3>
        <p class="muted" style="font-size:0.78rem;margin:0 0 10px">
          AppFlowy se apna page (<code>.md</code>) ya database table (<code>.csv</code>) export karke yahan upload/paste karein — har item automatically alag future slot par schedule ho jayega.
        </p>
        <div class="row-wrap" style="margin-bottom:10px">
          <label class="btn btn-sm" style="cursor:pointer">
            + Upload AppFlowy .md / .csv
            <input type="file" id="flow-appflowy-file" accept=".md,.csv,.txt,text/markdown,text/csv,text/plain" hidden />
          </label>
          <button type="button" class="btn btn-sm" id="flow-sample-btn">Load Sample</button>
        </div>
        <div class="field">
          <textarea id="flow-appflowy-text" style="min-height:130px" placeholder="Title,Topic,Content,Type&#10;Morning Rule,Silent Discipline,Roz subah 1 ghanta deep work...,carousel"></textarea>
        </div>
        <div class="row-wrap">
          <button type="button" class="btn btn-sm" id="flow-parse-btn">Preview Items</button>
          <button type="button" class="btn btn-primary" id="flow-batch-run-btn" style="flex:1">&#9889; Generate &amp; Auto-Schedule All</button>
        </div>
        <div id="flow-parse-preview" style="margin-top:10px"></div>
      </div>
    ` : ''}

    ${subTab === 'triggers' ? `
      <div class="card">
        <h3 class="card-title" style="margin-bottom:10px">Schedule Slots, MoneyPrinter &amp; Telegram Bot Trigger</h3>
        <form id="flow-config-form" class="col-stack">
          <div class="field">
            <label>Daily Auto-Schedule Slots (IST 24h, comma-separated)</label>
            <input type="text" id="cfg-slots" value="${escapeHtml((cfg.slots || ['09:00', '19:30']).join(', '))}" placeholder="09:00, 19:30" />
          </div>
          <div class="field">
            <label>MoneyPrinterTurbo API URL</label>
            <input type="url" id="cfg-mp-url" value="${escapeHtml(cfg.moneyPrinterUrl || 'http://127.0.0.1:8080')}" placeholder="http://127.0.0.1:8080" />
          </div>
          <div class="field">
            <label>Telegram Trigger Bot Token (optional — message/video bhejte hi AutoFlow trigger hoga)</label>
            <input type="password" id="cfg-tg-token" placeholder="${cfg.hasTelegramToken ? escapeHtml(cfg.telegramTokenMasked) : '123456:ABC-DEF...'}" />
          </div>
          <div class="row-wrap">
            <button type="submit" class="btn btn-primary">Save Flow Config</button>
            <button type="button" class="btn btn-sm" id="cfg-tg-sync-btn">Sync Telegram Inbox Now</button>
            <button type="button" class="btn btn-sm" id="cfg-apps-btn">Configure Direct APIs (${directCount})</button>
          </div>
        </form>
      </div>
    ` : ''}

    <div class="card">
      <div class="card-head" style="margin-bottom:8px">
        <h3 class="card-title">Recent AutoFlow Runs (${runs.length})</h3>
        <button type="button" class="btn btn-sm" id="flow-tick-btn">Run Due Schedule Check</button>
      </div>
      ${runs.length === 0 ? `<div class="muted" style="text-align:center;padding:16px">Abhi koi AutoFlow run nahi hua hai.</div>` : `
        <div class="col-stack">
          ${runs.slice(0, 12).map((r) => `
            <div class="result-row" style="flex-direction:column;align-items:stretch;gap:8px">
              <div class="row-wrap" style="justify-content:space-between">
                <div style="min-width:0;flex:1">
                  <strong style="font-size:0.88rem">${escapeHtml(r.inputTopic)}</strong>
                  <div class="muted" style="font-size:0.74rem">
                    ${escapeHtml(r.sourceType)} &middot; ${r.scheduledAt ? `Slot: ${escapeHtml(formatDateTime(r.scheduledAt))}` : escapeHtml(formatDateTime(r.createdAt))}
                  </div>
                </div>
                <div class="row-wrap">
                  <span class="badge ${nodeStatusBadge(r.status)}">${escapeHtml(r.status)}</span>
                  ${r.postId ? `<button type="button" class="btn btn-sm flow-open-post" data-post-id="${escapeHtml(r.postId)}">Launch Deck</button>` : ''}
                </div>
              </div>
              <div class="row-wrap" style="gap:6px">
                ${(r.nodes || []).map((n) => `
                  <span class="badge ${nodeStatusBadge(n.status)}" title="${escapeHtml(n.summary || '')}" style="font-size:0.68rem">
                    ${escapeHtml(n.label)}: ${escapeHtml(n.status)}
                  </span>
                `).join('')}
              </div>
            </div>
          `).join('')}
        </div>
      `}
    </div>
  `;

  root.querySelectorAll('#flow-subtabs .seg-btn').forEach((btn) => {
    btn.onclick = () => renderAutoFlowView(ctx, btn.dataset.sub);
  });

  if (subTab === 'drop') {
    const fileInput = root.querySelector('#flow-media-input');
    const statusSpan = root.querySelector('#flow-media-status');
    fileInput?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      statusSpan.textContent = 'Uploading 0%...';
      try {
        const asset = await uploadMediaFile(file, (pct) => {
          statusSpan.textContent = `Uploading ${pct}%...`;
        });
        uploadedMediaIds = [asset.id];
        statusSpan.textContent = `Uploaded: ${asset.originalName}`;
        showToast(`Media attached: ${asset.originalName}`, 'ok');
      } catch (err) {
        statusSpan.textContent = `Error: ${err.message}`;
        showToast(err.message, 'err');
      }
    });

    root.querySelector('#flow-drop-form').onsubmit = async (e) => {
      e.preventDefault();
      const btn = root.querySelector('#flow-run-btn');
      btn.disabled = true;
      btn.textContent = 'Running AutoFlow...';
      try {
        const res = await apiRequest('/api/autoflow/run', {
          method: 'POST',
          body: {
            sourceType: uploadedMediaIds.length > 0 ? 'media_drop' : 'manual',
            topic: root.querySelector('#flow-topic').value.trim(),
            masterContent: root.querySelector('#flow-script').value.trim(),
            theme: root.querySelector('#flow-theme').value,
            scheduleMode: root.querySelector('#flow-sched-mode').value,
            mediaIds: uploadedMediaIds,
            generateVideo: root.querySelector('#flow-gen-video').checked,
          },
        });
        await refreshAll();
        showToast(`AutoFlow complete (${res.runs?.[0]?.status || 'ok'})!`, 'ok');
        renderAutoFlowView(ctx, 'drop');
      } catch (err) {
        btn.disabled = false;
        btn.textContent = '⚡ Run AutoFlow Pipeline';
        showToast(err.message, 'err');
      }
    };
  }

  if (subTab === 'appflowy') {
    const ta = root.querySelector('#flow-appflowy-text');
    const preview = root.querySelector('#flow-parse-preview');
    root.querySelector('#flow-appflowy-file')?.addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      ta.value = await f.text();
    });
    root.querySelector('#flow-sample-btn').onclick = () => {
      ta.value = 'Title,Topic,Content,Type\nSilent Discipline,Silent Discipline,Motivation sirf start deta hai lekin discipline finish karwata hai.,carousel\nMorning Focus,5AM Focus Rule,Subah ke pehle 60 minutes bina phone ke deep work karo.,short_video';
    };
    const parseNow = async () => {
      const res = await apiRequest('/api/autoflow/parse-appflowy', {
        method: 'POST',
        body: { text: ta.value },
      });
      parsedBatchItems = res.items || [];
      preview.innerHTML = parsedBatchItems.length === 0
        ? '<div class="error-text">Koi valid topic/row parse nahi hua.</div>'
        : `<div class="col-stack">${parsedBatchItems.map((it, i) => `
            <div class="result-row" style="margin:0">
              <span><strong>#${i + 1} ${escapeHtml(it.topic)}</strong> <span class="badge">${escapeHtml(it.contentType)}</span></span>
            </div>
          `).join('')}</div>`;
      return parsedBatchItems;
    };
    root.querySelector('#flow-parse-btn').onclick = () => parseNow().catch((e) => showToast(e.message, 'err'));
    root.querySelector('#flow-batch-run-btn').onclick = async () => {
      try {
        const items = parsedBatchItems.length > 0 ? parsedBatchItems : await parseNow();
        if (!items.length) return;
        const res = await apiRequest('/api/autoflow/run', {
          method: 'POST',
          body: {
            sourceType: 'appflowy_import',
            scheduleMode: 'auto_slot',
            items,
          },
        });
        await refreshAll();
        showToast(`${res.count} AppFlowy items auto-scheduled!`, 'ok');
        renderAutoFlowView(ctx, 'appflowy');
      } catch (err) {
        showToast(err.message, 'err');
      }
    };
  }

  if (subTab === 'triggers') {
    root.querySelector('#flow-config-form').onsubmit = async (e) => {
      e.preventDefault();
      try {
        await apiRequest('/api/autoflow/config', {
          method: 'PUT',
          body: {
            slots: root.querySelector('#cfg-slots').value,
            moneyPrinterUrl: root.querySelector('#cfg-mp-url').value,
            telegramToken: root.querySelector('#cfg-tg-token').value,
          },
        });
        showToast('AutoFlow configuration saved!', 'ok');
        renderAutoFlowView(ctx, 'triggers');
      } catch (err) {
        showToast(err.message, 'err');
      }
    };
    root.querySelector('#cfg-tg-sync-btn').onclick = async () => {
      try {
        const res = await apiRequest('/api/autoflow/telegram-sync', { method: 'POST' });
        await refreshAll();
        showToast(`Telegram synced: ${res.triggeredCount} workflow(s) triggered.`, 'ok');
        renderAutoFlowView(ctx, 'triggers');
      } catch (err) {
        showToast(err.message, 'err');
      }
    };
    root.querySelector('#cfg-apps-btn').onclick = () => switchTab('channels');
  }

  root.querySelector('#flow-tick-btn').onclick = async () => {
    try {
      const res = await apiRequest('/api/scheduler/tick', { method: 'POST' });
      await refreshAll();
      showToast(`Checked queue: ${res.processedCount} due post(s) processed.`, 'ok');
      renderAutoFlowView(ctx, subTab);
    } catch (err) {
      showToast(err.message, 'err');
    }
  };

  root.querySelectorAll('.flow-open-post').forEach((btn) => {
    btn.onclick = () => {
      const post = (state.posts || []).find((p) => p.id === btn.dataset.postId);
      if (post) {
        openLaunchDeckModal({ post, results: post.results || [] });
      } else {
        switchTab('schedule');
      }
    };
  });
}
