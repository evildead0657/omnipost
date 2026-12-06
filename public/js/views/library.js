import { apiRequest, uploadMediaFile } from '../api.js';
import { escapeHtml, formatBytes, formatDateTime } from '../platforms.js';

export function renderLibraryView(ctx) {
  const { state, showToast, refreshAll, switchTab, loadDraftIntoComposer, openConfirm } = ctx;
  const media = state.media || [];
  const templates = state.templates || [];

  const root = document.getElementById('view-root');
  root.innerHTML = `
    <div class="grid-2">
      <div class="card">
        <div class="card-head">
          <div>
            <h2 class="card-title">Media Vault (${media.length})</h2>
            <p class="muted" style="margin:2px 0 0">Uploaded photos, carousels aur videos</p>
          </div>
          <label class="btn btn-primary btn-sm" style="cursor:pointer">
            + Upload Media
            <input type="file" id="lib-upload-input" multiple accept="image/*,video/*" hidden />
          </label>
        </div>

        ${media.length === 0 ? `<div class="muted" style="padding:20px 0;text-align:center">Abhi koi media upload nahi hai.</div>` : `
          <div class="media-grid">
            ${media.map((m) => `
              <div class="card" style="padding:10px;background:var(--bg)">
                <div class="media-thumb-box" style="height:120px;border-radius:8px;overflow:hidden;margin-bottom:8px">
                  ${m.mediaKind === 'video'
                    ? `<video src="${escapeHtml(m.url)}" controls preload="metadata"></video>`
                    : `<img src="${escapeHtml(m.url)}" alt="${escapeHtml(m.originalName)}" loading="lazy" />`}
                </div>
                <div style="font-size:0.78rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${escapeHtml(m.originalName)}">${escapeHtml(m.originalName)}</div>
                <div class="muted" style="font-size:0.72rem;margin-bottom:8px">${escapeHtml(formatBytes(m.sizeBytes))} &middot; ${escapeHtml(m.mediaKind)}</div>
                <div class="row-wrap" style="justify-content:space-between">
                  <button class="btn btn-sm lib-use-media" data-id="${escapeHtml(m.id)}">Use</button>
                  <button class="btn btn-danger btn-sm lib-del-media" data-id="${escapeHtml(m.id)}">Del</button>
                </div>
              </div>
            `).join('')}
          </div>
        `}
      </div>

      <div class="card">
        <div class="card-head">
          <div>
            <h2 class="card-title">Caption &amp; Hashtag Templates (${templates.length})</h2>
            <p class="muted" style="margin:2px 0 0">1-click presets jo Composer mein load ho jaate hain</p>
          </div>
        </div>

        <form id="tpl-create-form" style="margin-bottom:16px;padding-bottom:14px;border-bottom:1px solid var(--border)">
          <div class="field">
            <label>New Template Name</label>
            <input type="text" id="tpl-name" placeholder="e.g. Daily Reel Caption" required />
          </div>
          <div class="field">
            <label>Caption Body</label>
            <textarea id="tpl-content" style="min-height:80px" placeholder="Default post text..." required></textarea>
          </div>
          <div class="field">
            <label>Default Hashtags</label>
            <input type="text" id="tpl-tags" placeholder="#motivation #growth #india" />
          </div>
          <button type="submit" class="btn btn-primary btn-sm">+ Save Template</button>
        </form>

        <div style="display:flex;flex-direction:column;gap:10px">
          ${templates.map((t) => `
            <div style="padding:12px;border:1px solid var(--border);border-radius:10px;background:var(--bg)">
              <div class="row-wrap" style="justify-content:space-between;margin-bottom:6px">
                <strong>${escapeHtml(t.name)}</strong>
                <span class="badge">${escapeHtml(t.defaultContentType)}</span>
              </div>
              <div class="muted" style="font-size:0.82rem;white-space:pre-wrap;margin-bottom:6px">${escapeHtml(t.content)}</div>
              ${t.hashtags ? `<div style="font-size:0.78rem;color:#a5b4fc;margin-bottom:8px">${escapeHtml(t.hashtags)}</div>` : ''}
              <div class="row-wrap" style="justify-content:space-between">
                <span class="muted" style="font-size:0.72rem">${escapeHtml(formatDateTime(t.createdAt))}</span>
                <div class="row-wrap">
                  <button class="btn btn-sm tpl-use-btn" data-id="${escapeHtml(t.id)}">Use in Compose</button>
                  <button class="btn btn-danger btn-sm tpl-del-btn" data-id="${escapeHtml(t.id)}">Del</button>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    </div>
  `;

  root.querySelector('#lib-upload-input').addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    try {
      for (const f of files) {
        await uploadMediaFile(f);
      }
      await refreshAll();
      renderLibraryView(ctx);
      showToast(`${files.length} file(s) uploaded.`, 'ok');
    } catch (err) {
      showToast(err.message, 'err');
    }
  });

  root.querySelectorAll('.lib-use-media').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      if (!state.composerDraft.mediaIds.includes(id)) {
        state.composerDraft.mediaIds.push(id);
      }
      switchTab('compose');
      showToast('Media Composer mein attach ho gaya.', 'ok');
    });
  });

  root.querySelectorAll('.lib-del-media').forEach((btn) => {
    btn.addEventListener('click', () => {
      openConfirm({
        title: 'Delete Media?',
        message: 'Yeh media file disk aur library se permanently delete ho jayegi.',
        confirmLabel: 'Delete',
        danger: true,
        onConfirm: async () => {
          await apiRequest(`/api/media/${btn.dataset.id}`, { method: 'DELETE' });
          state.composerDraft.mediaIds = state.composerDraft.mediaIds.filter((id) => id !== btn.dataset.id);
          await refreshAll();
          renderLibraryView(ctx);
          showToast('Media deleted.', 'ok');
        },
      });
    });
  });

  root.querySelector('#tpl-create-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/api/templates', {
        method: 'POST',
        body: {
          name: document.getElementById('tpl-name').value,
          content: document.getElementById('tpl-content').value,
          hashtags: document.getElementById('tpl-tags').value,
        },
      });
      await refreshAll();
      renderLibraryView(ctx);
      showToast('Template saved!', 'ok');
    } catch (err) {
      showToast(err.message, 'err');
    }
  });

  root.querySelectorAll('.tpl-use-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tpl = templates.find((t) => t.id === btn.dataset.id);
      if (!tpl) return;
      loadDraftIntoComposer({
        masterContent: tpl.content,
        hashtags: tpl.hashtags,
        contentType: tpl.defaultContentType || 'text',
      });
      switchTab('compose');
      showToast(`Template "${tpl.name}" loaded.`, 'ok');
    });
  });

  root.querySelectorAll('.tpl-del-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiRequest(`/api/templates/${btn.dataset.id}`, { method: 'DELETE' });
        await refreshAll();
        renderLibraryView(ctx);
        showToast('Template deleted.', 'ok');
      } catch (err) {
        showToast(err.message, 'err');
      }
    });
  });
}
