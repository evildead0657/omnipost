import { apiRequest } from '../api.js';
import { escapeHtml, formatDateTime, renderPlatformIcon } from '../platforms.js';

function postStatusBadge(status) {
  if (status === 'published') return `<span class="badge ok">Published</span>`;
  if (status === 'ready_share') return `<span class="badge info">Ready to Launch</span>`;
  if (status === 'scheduled') return `<span class="badge info">Scheduled</span>`;
  if (status === 'partial') return `<span class="badge warn">Partial</span>`;
  if (status === 'failed') return `<span class="badge err">Needs Attention</span>`;
  return `<span class="badge">Draft</span>`;
}

function resultBadgeClass(status) {
  if (status === 'success' || status === 'shared') return 'ok';
  if (status === 'ready_share' || status === 'manual_action' || status === 'scheduled') return 'info';
  if (status === 'partial') return 'warn';
  return 'err';
}

export function renderScheduleView(ctx, activeFilter = 'all') {
  const { state, showToast, refreshAll, loadDraftIntoComposer, switchTab, openConfirm, openLaunchDeckModal } = ctx;
  const allPosts = state.posts || [];
  const filtered = activeFilter === 'all'
    ? allPosts
    : activeFilter === 'issues'
      ? allPosts.filter((p) => p.status === 'partial' || p.status === 'failed')
      : allPosts.filter((p) => p.status === activeFilter);

  const root = document.getElementById('view-root');
  root.innerHTML = `
    <div class="card" style="margin-bottom:16px">
      <div class="card-head" style="margin-bottom:10px">
        <div>
          <h2 class="card-title">Queue &amp; Launch History (${allPosts.length})</h2>
          <p class="muted" style="margin:2px 0 0">Scheduled posts, 1-Tap Launch Decks, drafts aur publish history</p>
        </div>
        <button class="btn btn-sm" id="btn-run-scheduler">Check Scheduled Queue Now</button>
      </div>
      <div class="seg-group" id="queue-filters">
        ${[
          ['all', 'All'],
          ['ready_share', 'Ready to Launch'],
          ['scheduled', 'Scheduled'],
          ['published', 'Published'],
          ['issues', 'Failed / Partial'],
          ['draft', 'Drafts'],
        ].map(([key, label]) => `
          <button class="seg-btn ${activeFilter === key ? 'active' : ''}" data-filter="${key}">${label}</button>
        `).join('')}
      </div>
    </div>

    ${filtered.length === 0 ? `
      <div class="card" style="text-align:center;padding:34px">
        <div class="muted">Is filter mein abhi koi post nahi hai.</div>
      </div>
    ` : filtered.map((post) => `
      <div class="card">
        <div class="card-head" style="margin-bottom:8px">
          <div class="row-wrap">
            ${postStatusBadge(post.status)}
            <span class="badge">${escapeHtml(post.contentType)}</span>
            <span class="muted" style="font-size:0.78rem">
              ${post.scheduledAt ? `Scheduled: ${escapeHtml(formatDateTime(post.scheduledAt))}` : `Created: ${escapeHtml(formatDateTime(post.createdAt))}`}
            </span>
          </div>
          <div class="row-wrap">
            ${(post.results && post.results.length > 0) ? `<button class="btn btn-primary btn-sm q-deck-btn" data-id="${escapeHtml(post.id)}">Open Launch Deck</button>` : ''}
            ${(post.status === 'draft' || post.status === 'scheduled') ? `<button class="btn btn-primary btn-sm q-pub-btn" data-id="${escapeHtml(post.id)}">Launch Now</button>` : ''}
            ${(post.status === 'partial' || post.status === 'failed') ? `<button class="btn btn-sm q-retry-btn" data-id="${escapeHtml(post.id)}">Retry Failed</button>` : ''}
            <button class="btn btn-sm q-dup-btn" data-id="${escapeHtml(post.id)}">Duplicate</button>
            <button class="btn btn-danger btn-sm q-del-btn" data-id="${escapeHtml(post.id)}">Delete</button>
          </div>
        </div>

        ${post.title ? `<div style="font-weight:700;margin-bottom:4px">${escapeHtml(post.title)}</div>` : ''}
        <div style="white-space:pre-wrap;font-size:0.88rem;margin-bottom:8px">${escapeHtml(post.masterContent || '(No text caption)')}</div>
        ${post.hashtags ? `<div style="font-size:0.8rem;color:#a5b4fc;margin-bottom:10px">${escapeHtml(post.hashtags)}</div>` : ''}

        ${post.media && post.media.length > 0 ? `
          <div class="row-wrap" style="margin-bottom:10px">
            ${post.media.slice(0, 5).map((m) => m.mediaKind === 'video'
              ? `<span class="badge info">Video: ${escapeHtml(m.originalName)}</span>`
              : `<img src="${escapeHtml(m.url)}" alt="" style="width:48px;height:48px;object-fit:cover;border-radius:8px;border:1px solid var(--border)" />`
            ).join('')}
          </div>
        ` : ''}

        <div class="row-wrap" style="gap:8px">
          ${post.results && post.results.length > 0 ? post.results.map((r) => `
            <span class="badge ${resultBadgeClass(r.status)}" style="gap:6px;padding:5px 10px">
              ${escapeHtml(r.platform.toUpperCase())}: ${escapeHtml(r.status === 'ready_share' ? 'Tap in Deck' : r.status)}
            </span>
          `).join('') : `
            <span class="muted" style="font-size:0.8rem">Targets: ${escapeHtml((post.targetPlatforms || []).join(', ') || 'None')}</span>
          `}
        </div>
      </div>
    `).join('')}
  `;

  root.querySelectorAll('#queue-filters .seg-btn').forEach((btn) => {
    btn.onclick = () => renderScheduleView(ctx, btn.dataset.filter);
  });

  root.querySelector('#btn-run-scheduler').onclick = async () => {
    try {
      const res = await apiRequest('/api/scheduler/tick', { method: 'POST' });
      await refreshAll();
      renderScheduleView(ctx, activeFilter);
      showToast(`Checked queue: ${res.processedCount} due post(s) processed.`, 'ok');
    } catch (err) {
      showToast(err.message, 'err');
    }
  };

  root.querySelectorAll('.q-deck-btn').forEach((btn) => {
    btn.onclick = () => {
      const post = allPosts.find((p) => p.id === btn.dataset.id);
      if (post) openLaunchDeckModal({ post, results: post.results || [] }, () => renderScheduleView(ctx, activeFilter));
    };
  });

  root.querySelectorAll('.q-pub-btn').forEach((btn) => {
    btn.onclick = async () => {
      btn.disabled = true;
      try {
        const outcome = await apiRequest(`/api/posts/${btn.dataset.id}/publish`, { method: 'POST', body: {} });
        await refreshAll();
        openLaunchDeckModal(outcome, () => renderScheduleView(ctx, activeFilter));
      } catch (err) {
        showToast(err.message, 'err');
      } finally {
        btn.disabled = false;
      }
    };
  });

  root.querySelectorAll('.q-retry-btn').forEach((btn) => {
    btn.onclick = async () => {
      btn.disabled = true;
      try {
        const outcome = await apiRequest(`/api/posts/${btn.dataset.id}/retry`, { method: 'POST' });
        await refreshAll();
        openLaunchDeckModal(outcome, () => renderScheduleView(ctx, activeFilter));
      } catch (err) {
        showToast(err.message, 'err');
      } finally {
        btn.disabled = false;
      }
    };
  });

  root.querySelectorAll('.q-dup-btn').forEach((btn) => {
    btn.onclick = () => {
      const post = allPosts.find((p) => p.id === btn.dataset.id);
      if (!post) return;
      loadDraftIntoComposer({
        title: post.title,
        masterContent: post.masterContent,
        hashtags: post.hashtags,
        contentType: post.contentType,
        mediaIds: [...(post.mediaIds || [])],
        linkUrl: post.linkUrl,
        platformOverrides: JSON.parse(JSON.stringify(post.platformOverrides || {})),
        targetPlatforms: [...(post.targetPlatforms || [])],
      });
      switchTab('compose');
      showToast('Post Create tab mein copy ho gaya.', 'ok');
    };
  });

  root.querySelectorAll('.q-del-btn').forEach((btn) => {
    btn.onclick = () => {
      openConfirm({
        title: 'Delete Post?',
        message: 'Kya aap is post ko queue/history se delete karna chahte hain?',
        confirmLabel: 'Delete',
        danger: true,
        onConfirm: async () => {
          await apiRequest(`/api/posts/${btn.dataset.id}`, { method: 'DELETE' });
          await refreshAll();
          renderScheduleView(ctx, activeFilter);
          showToast('Post deleted.', 'ok');
        },
      });
    };
  });
}
