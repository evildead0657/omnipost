import { apiRequest } from '../api.js';
import {
  copyToClipboard,
  escapeHtml,
  preloadMediaFiles,
  renderPlatformIcon,
  triggerPlatformShare,
} from '../platforms.js';

function statusPill(status) {
  if (status === 'success' || status === 'shared') return `<span class="badge ok">${status === 'shared' ? 'Shared ✓' : 'Published ✓'}</span>`;
  if (status === 'ready_share' || status === 'manual_action') return `<span class="badge info">Tap to Share</span>`;
  if (status === 'scheduled') return `<span class="badge info">Scheduled</span>`;
  return `<span class="badge err">Failed</span>`;
}

/**
 * Phone-optimized 15-App Launch Deck modal.
 * Preloads media files for instant gesture-safe Android Web Share,
 * displays separate Caption / #Hashtags / Description / Pinned Comment boxes per platform,
 * and includes individual 1-tap Copy & Download Media actions.
 */
export function showLaunchDeckModal(ctx, initialOutcome, onDoneRefresh = null) {
  const { openModal, closeModal, showToast, refreshAll, switchTab } = ctx;
  let currentPost = initialOutcome.post;
  let currentResults = initialOutcome.results || currentPost?.results || [];
  const preloadedCache = new Map();

  async function warmPreload() {
    for (const r of currentResults) {
      const mediaFiles = r?.response?.mediaFiles;
      if (Array.isArray(mediaFiles) && mediaFiles.length > 0 && !preloadedCache.has(r.platform)) {
        preloadMediaFiles(mediaFiles).then((files) => {
          if (files.length > 0) preloadedCache.set(r.platform, files);
        }).catch(() => {});
      }
    }
  }

  function draw() {
    const total = currentResults.length || 1;
    const doneCount = currentResults.filter((r) => r.status === 'success' || r.status === 'shared' || r.status === 'scheduled').length;
    const pct = Math.round((doneCount / total) * 100);
    const hasPinWindow = Boolean(currentPost?.pinWindowEndsAt && !currentPost?.pinCompletedAt);

    openModal(`
      <div class="card-head" style="margin-bottom:8px">
        <div>
          <h3 class="card-title">${total}-App Launch Deck (${doneCount}/${total} Done)</h3>
          <div class="muted" style="font-size:0.76rem">Har platform par alag Caption + #Hashtags + Media ready hai — ek-ek tap mein share &amp; upload karein</div>
        </div>
        <button type="button" class="btn btn-ghost btn-sm" id="deck-close-btn">Done</button>
      </div>

      <div class="progress-track" style="margin-bottom:12px;height:8px">
        <div class="progress-fill" style="width:${pct}%"></div>
      </div>

      ${hasPinWindow ? `
        <div class="alert-item warn" style="margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
          <span><strong>30-Min Pin Window:</strong> Post karne ke baad har app ka Pinned Comment copy karke pin karein!</span>
          <button type="button" class="btn btn-success btn-sm" id="deck-pin-done-btn">Mark Pin Done ✓</button>
        </div>
      ` : ''}

      <div>
        ${currentResults.map((r) => {
          const isShareCard = r.status === 'ready_share' || r.status === 'manual_action' || r.status === 'shared';
          const isDone = r.status === 'success' || r.status === 'shared' || r.status === 'scheduled';
          const payload = r.response || {};
          const mediaFiles = Array.isArray(payload.mediaFiles) ? payload.mediaFiles : [];
          const composeUrl = payload.composeUrl || payload.waMeUrl || (r.externalUrl && isShareCard ? r.externalUrl : '');

          return `
            <div class="launch-card ${isDone ? 'done' : ''}">
              <div class="row-wrap" style="justify-content:space-between;align-items:flex-start">
                <div class="row-wrap" style="gap:10px;align-items:flex-start;flex:1;min-width:0">
                  ${renderPlatformIcon(r.platform)}
                  <div style="min-width:0;flex:1">
                    <div style="font-weight:750;font-size:0.94rem">${escapeHtml(r.platform.toUpperCase())}</div>
                    <div class="muted" style="font-size:0.74rem;margin-top:2px">
                      ${r.errorMessage
                        ? `<span style="color:#fca5a5">${escapeHtml(r.errorMessage)}</span>`
                        : escapeHtml(payload.note || (isDone ? `Completed (${r.provider})` : 'Ready'))}
                      ${mediaFiles.length > 0 ? ` &middot; ${mediaFiles.length} media` : ''}
                    </div>
                  </div>
                </div>
                ${statusPill(r.status)}
              </div>

              ${isShareCard ? `
                <div class="deck-sep-fields">
                  ${payload.caption ? `
                    <div class="deck-field-box">
                      <div class="deck-field-head">
                        <span>Caption</span>
                        <button type="button" class="copy-mini deck-copy-field" data-platform="${escapeHtml(r.platform)}" data-field="caption">Copy Caption</button>
                      </div>
                      <div class="deck-field-val">${escapeHtml(payload.caption.slice(0, 140))}${payload.caption.length > 140 ? '...' : ''}</div>
                    </div>
                  ` : ''}
                  ${payload.hashtags ? `
                    <div class="deck-field-box">
                      <div class="deck-field-head">
                        <span>Hashtags (#)</span>
                        <button type="button" class="copy-mini deck-copy-field" data-platform="${escapeHtml(r.platform)}" data-field="hashtags">Copy #Tags</button>
                      </div>
                      <div class="deck-field-val" style="color:var(--accent-glow)">${escapeHtml(payload.hashtags)}</div>
                    </div>
                  ` : ''}
                  ${payload.description ? `
                    <div class="deck-field-box">
                      <div class="deck-field-head">
                        <span>Description</span>
                        <button type="button" class="copy-mini deck-copy-field" data-platform="${escapeHtml(r.platform)}" data-field="description">Copy Desc</button>
                      </div>
                      <div class="deck-field-val">${escapeHtml(payload.description.slice(0, 110))}${payload.description.length > 110 ? '...' : ''}</div>
                    </div>
                  ` : ''}
                  ${payload.pinnedComment ? `
                    <div class="deck-field-box">
                      <div class="deck-field-head">
                        <span>Pinned Comment</span>
                        <button type="button" class="copy-mini deck-copy-field" data-platform="${escapeHtml(r.platform)}" data-field="pinnedComment">Copy Pin</button>
                      </div>
                      <div class="deck-field-val">${escapeHtml(payload.pinnedComment.slice(0, 110))}${payload.pinnedComment.length > 110 ? '...' : ''}</div>
                    </div>
                  ` : ''}
                </div>

                <div class="row-wrap" style="margin-top:10px">
                  <button type="button" class="btn ${isDone ? 'btn-success' : 'btn-primary'} btn-sm deck-share-btn" style="flex:1 1 170px" data-platform="${escapeHtml(r.platform)}">
                    ${isDone ? `Share Again` : `${escapeHtml(payload.actionLabel || '1-Tap Share')} (Cap + #)`}
                  </button>
                  <button type="button" class="btn btn-sm deck-copy-btn" data-platform="${escapeHtml(r.platform)}">Copy All</button>
                  ${composeUrl ? `<a class="btn btn-ghost btn-sm" href="${escapeHtml(composeUrl)}" target="_blank" rel="noopener">Open App</a>` : ''}
                  ${mediaFiles[0]?.url ? `<a class="btn btn-ghost btn-sm" href="${escapeHtml(mediaFiles[0].url)}" download="${escapeHtml(mediaFiles[0].originalName || mediaFiles[0].filename || 'media')}">Save Media</a>` : ''}
                  ${!isDone ? `<button type="button" class="btn btn-ghost btn-sm deck-mark-btn" data-platform="${escapeHtml(r.platform)}">Mark Done</button>` : ''}
                </div>
              ` : (r.externalUrl ? `
                <div style="margin-top:8px">
                  <a class="btn btn-sm" href="${escapeHtml(r.externalUrl)}" target="_blank" rel="noopener">View Live Post</a>
                </div>
              ` : '')}
            </div>
          `;
        }).join('')}
      </div>

      <div class="row-wrap" style="justify-content:space-between;margin-top:12px">
        <button type="button" class="btn btn-ghost btn-sm" id="deck-copy-all-btn">Copy Master Text</button>
        <button type="button" class="btn btn-sm" id="deck-queue-btn">Open Queue</button>
      </div>
    `);

    document.getElementById('deck-close-btn').onclick = () => {
      closeModal();
      if (onDoneRefresh) onDoneRefresh();
    };
    document.getElementById('deck-queue-btn').onclick = () => {
      closeModal();
      switchTab('schedule');
    };
    document.getElementById('deck-copy-all-btn').onclick = () => {
      const txt = [currentPost?.title, currentPost?.masterContent, currentPost?.hashtags].filter(Boolean).join('\n\n');
      copyToClipboard(txt, 'Master Caption', showToast);
    };

    const pinDoneBtn = document.getElementById('deck-pin-done-btn');
    if (pinDoneBtn) {
      pinDoneBtn.onclick = async () => {
        try {
          const res = await apiRequest(`/api/posts/${currentPost.id}/mark-pin-done`, { method: 'POST' });
          currentPost = res.post;
          await refreshAll();
          draw();
          showToast('Pinned Comment window complete ✓', 'ok');
        } catch (err) {
          showToast(err.message, 'err');
        }
      };
    }

    document.querySelectorAll('.deck-share-btn').forEach((btn) => {
      btn.onclick = async () => {
        const p = btn.dataset.platform;
        const result = currentResults.find((r) => r.platform === p);
        if (!result) return;
        const cached = preloadedCache.get(p) || null;
        const ok = await triggerPlatformShare(result.response, showToast, cached);
        if (ok && result.status !== 'shared') {
          try {
            const res = await apiRequest(`/api/posts/${currentPost.id}/mark-shared`, {
              method: 'POST',
              body: { platform: p },
            });
            currentPost = res.post;
            currentResults = res.post.results;
            await refreshAll();
            draw();
          } catch {
            // Non-fatal UI state refresh
          }
        }
      };
    });

    document.querySelectorAll('.deck-copy-btn').forEach((btn) => {
      btn.onclick = () => {
        const result = currentResults.find((r) => r.platform === btn.dataset.platform);
        const text = result?.response?.shareText || currentPost?.masterContent || '';
        copyToClipboard(text, `${btn.dataset.platform.toUpperCase()} Full Caption + #Tags`, showToast);
      };
    });

    document.querySelectorAll('.deck-copy-field').forEach((btn) => {
      btn.onclick = () => {
        const result = currentResults.find((r) => r.platform === btn.dataset.platform);
        const val = result?.response?.[btn.dataset.field] || '';
        copyToClipboard(val, `${btn.dataset.platform.toUpperCase()} ${btn.dataset.field}`, showToast);
      };
    });

    document.querySelectorAll('.deck-mark-btn').forEach((btn) => {
      btn.onclick = async () => {
        const p = btn.dataset.platform;
        try {
          const res = await apiRequest(`/api/posts/${currentPost.id}/mark-shared`, {
            method: 'POST',
            body: { platform: p },
          });
          currentPost = res.post;
          currentResults = res.post.results;
          await refreshAll();
          draw();
        } catch (err) {
          showToast(err.message, 'err');
        }
      };
    });
  }

  draw();
  warmPreload();
}
