import { apiRequest } from '../api.js';
import { escapeHtml, formatDateTime } from '../platforms.js';
import { openVoiceAssistantModal } from '../voice-ui.js';

export async function renderMemoriesView(ctx) {
  const { state, showToast, openModal, closeModal, openConfirm, refreshAll } = ctx;
  const memories = state.memories || [];
  const activeCount = memories.filter((m) => m.active).length;

  let voiceHistory = [];
  try {
    const res = await apiRequest('/api/voice/history');
    voiceHistory = res.history || [];
  } catch {
    voiceHistory = [];
  }

  const root = document.getElementById('view-root');
  root.innerHTML = `
    <div class="card hero-card" style="margin-bottom:14px">
      <div class="card-head" style="margin-bottom:8px">
        <div>
          <h2 class="card-title">Personal Memory Vault &amp; On-Phone AI Brain (${activeCount}/${memories.length} Active)</h2>
          <p class="muted" style="margin:2px 0 0">
            Yeh saari memories 100% locally aapke phone par (<code>data/omnipost.db</code>) save rehti hain — kahin upload nahi hoti. OmniVoice AI har post, caption, aur 15-app kit inhi memories se banata hai.
          </p>
        </div>
        <div class="row-wrap">
          <button type="button" class="btn btn-primary btn-sm" id="mem-open-voice">Talk to Voice AI</button>
          <button type="button" class="btn btn-sm" id="mem-sync-btn">Sync Phone Memories</button>
        </div>
      </div>
    </div>

    <div class="grid-2">
      <div>
        <div class="card" style="margin-bottom:16px">
          <div class="card-head" style="margin-bottom:10px">
            <h3 class="card-title">Stored Memories (${memories.length})</h3>
          </div>
          <div style="display:flex;flex-direction:column;gap:10px">
            ${memories.length === 0 ? `<div class="muted">Koi memory nahi hai — Sync dabayein ya nayi memory add karein.</div>` : memories.map((m) => `
              <div class="result-row" style="flex-direction:column;align-items:stretch;gap:8px;opacity:${m.active ? '1' : '0.58'}">
                <div class="row-wrap" style="justify-content:space-between">
                  <div class="row-wrap" style="gap:8px">
                    <span class="badge ${m.active ? 'ok' : ''}">${escapeHtml(m.category)}</span>
                    <strong>${escapeHtml(m.title)}</strong>
                  </div>
                  <label class="switch" title="Active in Voice AI">
                    <input type="checkbox" class="mem-toggle" data-id="${escapeHtml(m.id)}" ${m.active ? 'checked' : ''} />
                    <span class="slider"></span>
                  </label>
                </div>
                <div style="font-size:0.82rem;white-space:pre-wrap;color:#cbd5e1">${escapeHtml(m.content)}</div>
                <div class="row-wrap" style="justify-content:space-between">
                  <div class="row-wrap" style="gap:6px">
                    <span class="badge">${escapeHtml(m.source)}</span>
                    ${(m.tags || []).slice(0, 4).map((t) => `<span class="badge info">${escapeHtml(t)}</span>`).join('')}
                  </div>
                  <div class="row-wrap">
                    <button type="button" class="btn btn-sm mem-edit-btn" data-id="${escapeHtml(m.id)}">Edit</button>
                    <button type="button" class="btn btn-danger btn-sm mem-del-btn" data-id="${escapeHtml(m.id)}">Del</button>
                  </div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>

      <div>
        <div class="card" style="margin-bottom:16px">
          <h3 class="card-title" style="margin-bottom:10px">+ Add Personal Memory</h3>
          <form id="mem-add-form">
            <div class="field">
              <label>Title</label>
              <input type="text" id="mem-title" placeholder="e.g. TikTok Viral Hook Style" required />
            </div>
            <div class="row-wrap">
              <div class="field" style="flex:1 1 150px">
                <label>Category</label>
                <select id="mem-cat">
                  <option value="identity">Identity / Handle</option>
                  <option value="template">Content Template</option>
                  <option value="platforms">Platform Rule</option>
                  <option value="voice">Voice / Tone</option>
                  <option value="audience">Audience / GEO</option>
                  <option value="custom" selected>Custom Note</option>
                </select>
              </div>
              <div class="field" style="flex:1 1 150px">
                <label>Tags (comma-separated)</label>
                <input type="text" id="mem-tags" placeholder="tiktok, hook, hinglish" />
              </div>
            </div>
            <div class="field">
              <label>Memory Fact / Rule</label>
              <textarea id="mem-content" style="min-height:95px" placeholder="e.g. Mere TikTok par first 3 seconds mein dark fire text hook dalna hai aur end mein @the.black.tear.boy CTA lagana hai." required></textarea>
            </div>
            <button type="submit" class="btn btn-primary full-width">Save to Phone Memory Vault</button>
          </form>
        </div>

        <div class="card">
          <div class="card-head" style="margin-bottom:8px">
            <h3 class="card-title">Recent Voice AI Commands</h3>
          </div>
          ${voiceHistory.length === 0 ? `<div class="muted" style="font-size:0.82rem">Abhi koi voice command run nahi hui hai.</div>` : `
            <div style="display:flex;flex-direction:column;gap:8px">
              ${voiceHistory.slice(0, 8).map((v) => `
                <div class="result-row" style="flex-direction:column;gap:4px">
                  <div style="font-weight:700;font-size:0.8rem">Aap: ${escapeHtml(v.transcript)}</div>
                  <div class="muted" style="font-size:0.76rem">${escapeHtml(v.replyText)}</div>
                  <div class="muted" style="font-size:0.68rem">${escapeHtml(formatDateTime(v.createdAt))} &middot; ${escapeHtml(v.engine)}</div>
                </div>
              `).join('')}
            </div>
          `}
        </div>
      </div>
    </div>
  `;

  root.querySelector('#mem-open-voice').onclick = () => openVoiceAssistantModal(ctx);

  root.querySelector('#mem-sync-btn').onclick = async () => {
    try {
      const res = await apiRequest('/api/memories/sync', { method: 'POST' });
      state.memories = res.memories;
      await refreshAll();
      renderMemoriesView(ctx);
      showToast('Phone memories sync ho gayi!', 'ok');
    } catch (err) {
      showToast(err.message, 'err');
    }
  };

  root.querySelector('#mem-add-form').onsubmit = async (e) => {
    e.preventDefault();
    const tagsRaw = document.getElementById('mem-tags').value;
    const tags = tagsRaw.split(',').map((s) => s.trim()).filter(Boolean);
    try {
      await apiRequest('/api/memories', {
        method: 'POST',
        body: {
          title: document.getElementById('mem-title').value,
          category: document.getElementById('mem-cat').value,
          content: document.getElementById('mem-content').value,
          tags,
        },
      });
      await refreshAll();
      renderMemoriesView(ctx);
      showToast('Memory saved locally!', 'ok');
    } catch (err) {
      showToast(err.message, 'err');
    }
  };

  root.querySelectorAll('.mem-toggle').forEach((inp) => {
    inp.onchange = async () => {
      try {
        await apiRequest(`/api/memories/${inp.dataset.id}`, {
          method: 'PATCH',
          body: { active: inp.checked },
        });
        await refreshAll();
        renderMemoriesView(ctx);
      } catch (err) {
        inp.checked = !inp.checked;
        showToast(err.message, 'err');
      }
    };
  });

  root.querySelectorAll('.mem-edit-btn').forEach((btn) => {
    btn.onclick = () => {
      const mem = memories.find((m) => m.id === btn.dataset.id);
      if (!mem) return;
      openModal(`
        <div class="card-head">
          <h3 class="card-title">Edit Memory</h3>
          <button type="button" class="btn btn-ghost btn-sm" id="em-close">Close</button>
        </div>
        <form id="em-form">
          <div class="field">
            <label>Title</label>
            <input type="text" id="em-title" value="${escapeHtml(mem.title)}" required />
          </div>
          <div class="field">
            <label>Content</label>
            <textarea id="em-content" style="min-height:110px" required>${escapeHtml(mem.content)}</textarea>
          </div>
          <div class="row-wrap" style="justify-content:flex-end">
            <button type="button" class="btn btn-ghost" id="em-cancel">Cancel</button>
            <button type="submit" class="btn btn-primary">Save Changes</button>
          </div>
        </form>
      `);
      document.getElementById('em-close').onclick = closeModal;
      document.getElementById('em-cancel').onclick = closeModal;
      document.getElementById('em-form').onsubmit = async (e) => {
        e.preventDefault();
        try {
          await apiRequest(`/api/memories/${mem.id}`, {
            method: 'PATCH',
            body: {
              title: document.getElementById('em-title').value,
              content: document.getElementById('em-content').value,
            },
          });
          closeModal();
          await refreshAll();
          renderMemoriesView(ctx);
          showToast('Memory updated!', 'ok');
        } catch (err) {
          showToast(err.message, 'err');
        }
      };
    };
  });

  root.querySelectorAll('.mem-del-btn').forEach((btn) => {
    btn.onclick = () => {
      openConfirm({
        title: 'Delete Memory?',
        message: 'Kya aap yeh personal memory delete karna chahte hain?',
        confirmLabel: 'Delete',
        danger: true,
        onConfirm: async () => {
          await apiRequest(`/api/memories/${btn.dataset.id}`, { method: 'DELETE' });
          await refreshAll();
          renderMemoriesView(ctx);
          showToast('Memory deleted.', 'ok');
        },
      });
    };
  });
}
