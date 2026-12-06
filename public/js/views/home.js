import { apiRequest } from '../api.js';
import { CATEGORY_LABELS, escapeHtml, formatDateTime, renderPlatformIcon } from '../platforms.js';
import { applyGeneratedKitToDraft, openVoiceAssistantModal } from '../voice-ui.js';

function statusBadge(status) {
  if (status === 'published') return `<span class="badge ok">Published</span>`;
  if (status === 'ready_share') return `<span class="badge info">Ready to Launch</span>`;
  if (status === 'scheduled') return `<span class="badge info">Scheduled</span>`;
  if (status === 'partial') return `<span class="badge warn">Partial</span>`;
  if (status === 'failed') return `<span class="badge err">Needs Attention</span>`;
  return `<span class="badge">Draft</span>`;
}

function formatCountdown(endsIso) {
  const diff = Math.max(0, Date.parse(endsIso) - Date.now());
  const mins = Math.floor(diff / 60000);
  const secs = Math.floor((diff % 60000) / 1000);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

let pinCountdownTimer = null;

export function cleanupHomeView() {
  if (pinCountdownTimer) {
    clearInterval(pinCountdownTimer);
    pinCountdownTimer = null;
  }
}

export async function renderHomeView(ctx) {
  cleanupHomeView();
  const { state, switchTab, openLaunchDeckModal, showToast, applyTheme, refreshAll } = ctx;
  const root = document.getElementById('view-root');

  let dashboard;
  try {
    dashboard = await apiRequest('/api/dashboard');
  } catch (err) {
    root.innerHTML = `<div class="card"><div class="error-text">${escapeHtml(err.message)}</div></div>`;
    return;
  }

  const { stats, creatorProfile, activePinWindows = [], todayScheduled, recentPosts, channels } = dashboard;
  const curTheme = state.settings?.uiTheme || 'midnight';
  let activeCat = state.homeCategoryFilter || 'all';

  const pinTimers = [...activePinWindows];
  if (state.manualPinTimerEndsAt && Date.parse(state.manualPinTimerEndsAt) > Date.now()) {
    pinTimers.unshift({
      id: 'manual_timer',
      title: 'Manual 30-Min Pin Window Active',
      pinWindowEndsAt: state.manualPinTimerEndsAt,
      isManual: true,
    });
  }

  const filteredChannels = activeCat === 'all'
    ? channels
    : channels.filter((c) => c.spec?.category === activeCat);

  root.innerHTML = `
    <div class="card hero-card" style="margin-bottom:14px">
      <div class="card-head" style="margin-bottom:8px">
        <div>
          <div class="row-wrap" style="gap:6px;margin-bottom:6px">
            <span class="badge ok">${escapeHtml(creatorProfile?.handle || '@the.black.tear.boy')}</span>
            <span class="badge info">${stats.memoriesCount || 0} Memories</span>
            <span class="badge">${stats.installedAppsCount}/${stats.totalAppsCount || channels.length} Apps</span>
          </div>
          <h2 class="card-title" style="font-size:1.12rem">Instant 15-Platform Content Generator</h2>
          <p class="muted" style="margin:3px 0 0;font-size:0.8rem">
            Topic likhein ya Voice AI use karein — har app ke alag Caption, #Hashtags, Description aur Pin Comment turant ready honge!
          </p>
        </div>
        <div class="row-wrap" style="gap:6px">
          <button type="button" class="btn btn-primary btn-sm" id="home-open-autoflow-btn">&#9889; AutoFlow</button>
          <button type="button" class="btn btn-sm" id="home-open-voice-btn">Voice AI</button>
        </div>
      </div>

      <form id="home-quick-kit-form" class="col-stack">
        <input type="text" id="home-kit-topic" placeholder="Topic daalein — e.g. Silent Discipline, Focus Rules..." />
        <div class="row-wrap">
          <select id="home-kit-theme" style="flex:1 1 130px">
            <option value="Dark Fire">Dark Fire</option>
            <option value="Gold Minimal">Gold Minimal</option>
            <option value="Neon Purple">Neon Purple</option>
          </select>
          <button type="submit" class="btn btn-primary" style="flex:2 1 180px">Auto-Fill All 15 Apps</button>
        </div>
      </form>

      <div class="theme-pills" id="home-theme-pills" style="margin-top:12px">
        ${[
          ['midnight', 'Midnight'],
          ['light', 'Clean Light'],
          ['dark_fire', 'Dark Fire'],
          ['gold_minimal', 'Gold Minimal'],
        ].map(([id, label]) => `
          <button type="button" class="seg-btn ${curTheme === id ? 'active' : ''}" data-theme="${id}">${label}</button>
        `).join('')}
      </div>
    </div>

    ${pinTimers.length > 0 ? `
      <div class="card pin-alert-card" style="margin-bottom:14px">
        <div class="card-head" style="margin-bottom:8px">
          <div>
            <h3 class="card-title" style="color:var(--warn)">30-Min Golden Pin Comment Window</h3>
            <div class="muted" style="font-size:0.78rem">Post karne ke pehle 30 min ke andar Pinned Comment zaroor lagayein!</div>
          </div>
        </div>
        <div class="col-stack">
          ${pinTimers.map((p) => `
            <div class="result-row" style="margin:0;align-items:center">
              <div>
                <div style="font-weight:700;font-size:0.86rem">${escapeHtml(p.title || p.masterContent?.slice(0, 50) || 'Recent Launch')}</div>
                <div class="muted" style="font-size:0.76rem">Remaining: <strong class="pin-countdown" data-ends="${escapeHtml(p.pinWindowEndsAt)}">${formatCountdown(p.pinWindowEndsAt)}</strong></div>
              </div>
              ${!p.isManual ? `<button type="button" class="btn btn-success btn-sm home-pin-done" data-id="${escapeHtml(p.id)}">Pin Done ✓</button>` : ''}
            </div>
          `).join('')}
        </div>
      </div>
    ` : ''}

    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-value">${stats.installedAppsCount}/${stats.totalAppsCount || channels.length}</div>
        <div class="stat-label">Apps Ready</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">${stats.avgEngagementScore || 92}%</div>
        <div class="stat-label">Avg Engagement</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">${stats.memoriesCount || 0}</div>
        <div class="stat-label">Memories</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">${stats.publishedCount}</div>
        <div class="stat-label">Published (${stats.autoPostAppsCount} Auto)</div>
      </div>
    </div>

    <div class="card" style="margin-bottom:14px">
      <div class="card-head" style="margin-bottom:10px">
        <div>
          <h3 class="card-title">All 15 Platforms (Tap to Edit &amp; Share)</h3>
          <div class="muted" style="font-size:0.76rem">Kisi bhi platform par tap karke uske separate fields kholein</div>
        </div>
        <button type="button" class="btn btn-sm" id="home-goto-apps">Manage</button>
      </div>

      <div class="seg-group" id="home-cat-pills" style="margin-bottom:10px">
        ${Object.entries(CATEGORY_LABELS).map(([k, label]) => `
          <button type="button" class="seg-btn ${activeCat === k ? 'active' : ''}" data-cat="${k}">${label}</button>
        `).join('')}
      </div>

      <div class="channels-mini-grid">
        ${filteredChannels.map((ch) => {
          const isDirect = ch.deliveryMode === 'direct_api' && ch.directConfigured;
          return `
            <button type="button" class="mini-ch-tile" data-jump-p="${escapeHtml(ch.platform)}">
              <div class="row-wrap" style="gap:8px;justify-content:space-between;width:100%">
                <div class="row-wrap" style="gap:8px;min-width:0;flex:1">
                  ${renderPlatformIcon(ch.platform)}
                  <div style="min-width:0;text-align:left">
                    <div style="font-weight:700;font-size:0.84rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(ch.displayName)}</div>
                    <div class="muted" style="font-size:0.72rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(ch.handle || ch.spec?.defaultHandle || '1-Tap Ready')}</div>
                  </div>
                </div>
                <span class="badge ${!ch.installed || !ch.enabled ? '' : (isDirect ? 'ok' : 'info')}" style="font-size:0.68rem">
                  ${!ch.installed ? 'Off' : (!ch.enabled ? 'Paused' : (isDirect ? 'Auto' : `${ch.spec?.engagementScore || 90}%`))}
                </span>
              </div>
            </button>
          `;
        }).join('')}
      </div>
    </div>

    <div class="card">
      <div class="card-head">
        <h3 class="card-title">Recent Posts &amp; Launch Decks</h3>
        <button type="button" class="btn btn-ghost btn-sm" id="home-goto-queue">View Queue</button>
      </div>

      ${todayScheduled.length > 0 ? `
        <div style="margin-bottom:12px">
          <div class="muted" style="font-size:0.75rem;font-weight:700;margin-bottom:6px">SCHEDULED TODAY</div>
          ${todayScheduled.map((p) => `
            <div class="result-row" style="margin-bottom:6px">
              <div>
                <div style="font-weight:650;font-size:0.85rem">${escapeHtml(p.title || p.masterContent?.slice(0, 55) || 'Scheduled Post')}</div>
                <div class="muted" style="font-size:0.74rem">${escapeHtml(formatDateTime(p.scheduledAt))}</div>
              </div>
              ${statusBadge(p.status)}
            </div>
          `).join('')}
        </div>
      ` : ''}

      ${recentPosts.length === 0 ? `
        <div class="muted" style="padding:18px 0;text-align:center">
          Abhi koi post nahi bana hai. Upar topic likhkar <strong>Auto-Fill All 15 Apps</strong> dabayein!
        </div>
      ` : recentPosts.map((p) => `
        <div class="result-row" style="margin-bottom:8px;align-items:center">
          <div style="min-width:0;flex:1">
            <div style="font-weight:650;font-size:0.86rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
              ${escapeHtml(p.title || p.masterContent || '(Media Post)')}
            </div>
            <div class="muted" style="font-size:0.74rem">${escapeHtml(formatDateTime(p.createdAt))} &middot; ${(p.targetPlatforms || []).length} apps</div>
          </div>
          <div class="row-wrap">
            ${statusBadge(p.status)}
            ${(p.results && p.results.length > 0) ? `<button type="button" class="btn btn-primary btn-sm home-open-deck" data-id="${escapeHtml(p.id)}">Launch Deck</button>` : ''}
          </div>
        </div>
      `).join('')}
    </div>
  `;

  root.querySelectorAll('#home-cat-pills .seg-btn').forEach((btn) => {
    btn.onclick = () => {
      state.homeCategoryFilter = btn.dataset.cat;
      renderHomeView(ctx);
    };
  });

  root.querySelectorAll('.mini-ch-tile').forEach((tile) => {
    tile.onclick = () => {
      const p = tile.dataset.jumpP;
      state.composerDraft.activeFieldPlatform = p;
      state.composerDraft.previewPlatform = p;
      state.composerDraft.studioSubTab = 'fields';
      switchTab('compose');
    };
  });

  root.querySelectorAll('#home-theme-pills .seg-btn').forEach((btn) => {
    btn.onclick = () => {
      const t = btn.dataset.theme;
      applyTheme(t, true);
      root.querySelectorAll('#home-theme-pills .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.theme === t));
    };
  });

  root.querySelector('#home-open-autoflow-btn').onclick = () => switchTab('autoflow');
  root.querySelector('#home-open-voice-btn').onclick = () => openVoiceAssistantModal(ctx);

  root.querySelector('#home-quick-kit-form').onsubmit = async (e) => {
    e.preventDefault();
    const topic = document.getElementById('home-kit-topic').value.trim() || 'Silent Discipline aur Consistency';
    const themeChoice = document.getElementById('home-kit-theme').value;
    try {
      const res = await apiRequest('/api/voice/generate-kit', {
        method: 'POST',
        body: { topic, contentType: 'carousel', theme: themeChoice },
      });
      applyGeneratedKitToDraft(state, res.kit);
      showToast(`All 15 platforms auto-filled for "${res.kit.topic}"!`, 'ok');
      switchTab('compose');
    } catch (err) {
      showToast(err.message, 'err');
    }
  };

  if (pinTimers.length > 0) {
    pinCountdownTimer = setInterval(() => {
      root.querySelectorAll('.pin-countdown').forEach((el) => {
        el.textContent = formatCountdown(el.dataset.ends);
      });
    }, 1000);
  }

  root.querySelectorAll('.home-pin-done').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await apiRequest(`/api/posts/${btn.dataset.id}/mark-pin-done`, { method: 'POST' });
        await refreshAll();
        renderHomeView(ctx);
        showToast('Pinned Comment window marked done ✓', 'ok');
      } catch (err) {
        showToast(err.message, 'err');
      }
    };
  });

  root.querySelector('#home-goto-apps').onclick = () => switchTab('channels');
  root.querySelector('#home-goto-queue').onclick = () => switchTab('schedule');

  root.querySelectorAll('.home-open-deck').forEach((btn) => {
    btn.onclick = () => {
      const found = recentPosts.find((p) => p.id === btn.dataset.id);
      if (found) {
        openLaunchDeckModal({ post: found, results: found.results || [] });
      } else {
        showToast('Post details reload ho rahe hain.', 'err');
      }
    };
  });
}
