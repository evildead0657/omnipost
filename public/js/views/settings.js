import { apiRequest } from '../api.js';
import { escapeHtml } from '../platforms.js';

export function renderSettingsView(ctx) {
  const { state, showToast, refreshAll, applyTheme } = ctx;
  const s = state.settings || {};

  const root = document.getElementById('view-root');
  root.innerHTML = `
    <div class="grid-2">
      <div class="card">
        <div class="card-head">
          <div>
            <h2 class="card-title">Studio, Voice AI &amp; App Settings</h2>
            <p class="muted" style="margin:2px 0 0">On-phone private AI, theme, WhatsApp options aur PIN lock</p>
          </div>
        </div>

        <form id="settings-form">
          <div class="field">
            <label>App Theme</label>
            <select id="set-ui-theme">
              <option value="midnight" ${(s.uiTheme === 'midnight' || s.uiTheme === 'cyber_neon') ? 'selected' : ''}>Midnight Slate (Crisp High-Contrast Dark)</option>
              <option value="light" ${s.uiTheme === 'light' ? 'selected' : ''}>Clean Light Mode (Bright Daylight)</option>
              <option value="dark_fire" ${s.uiTheme === 'dark_fire' ? 'selected' : ''}>Dark Fire (Crimson + Gold — Signature)</option>
              <option value="gold_minimal" ${s.uiTheme === 'gold_minimal' ? 'selected' : ''}>Gold Minimal (Obsidian + Gold)</option>
            </select>
          </div>

          <div class="field">
            <label>Default App Workflow</label>
            <select id="set-provider">
              <option value="share_hub" ${s.activeProvider === 'share_hub' ? 'selected' : ''}>1-Tap Phone Share Hub (Zero API Setup — Recommended)</option>
              <option value="postiz" ${s.activeProvider === 'postiz' ? 'selected' : ''}>Advanced: Postiz Cloud / Self-Hosted</option>
              <option value="ayrshare" ${s.activeProvider === 'ayrshare' ? 'selected' : ''}>Advanced: Ayrshare API</option>
              <option value="webhook" ${s.activeProvider === 'webhook' ? 'selected' : ''}>Advanced: Custom Webhook (n8n / Make)</option>
              <option value="sandbox" ${s.activeProvider === 'sandbox' ? 'selected' : ''}>Offline Simulator (Testing Only)</option>
            </select>
          </div>

          <div class="accordion">
            <div class="accordion-head"><span>On-Phone Voice &amp; Personal AI Brain</span><span class="badge ok">${escapeHtml(s.aiMode || 'local_offline')}</span></div>
            <div class="accordion-body">
              <div class="field">
                <label>AI Processing Mode (100% Phone Local by Default)</label>
                <select id="set-ai-mode">
                  <option value="local_offline" ${(s.aiMode || 'local_offline') === 'local_offline' ? 'selected' : ''}>100% Local Offline Smart Engine (Zero Upload — Recommended)</option>
                  <option value="local_ollama" ${s.aiMode === 'local_ollama' ? 'selected' : ''}>Local Termux Ollama / llama.cpp + Offline Fallback</option>
                  <option value="custom_openai_compatible" ${s.aiMode === 'custom_openai_compatible' ? 'selected' : ''}>Optional Private OpenAI-Compatible Endpoint</option>
                </select>
              </div>
              <div class="row-wrap">
                <div class="field" style="flex:1 1 180px">
                  <label>Default Creator Handle</label>
                  <input type="text" id="set-creator-handle" value="${escapeHtml(s.creatorHandleDefault || '@the.black.tear.boy')}" />
                </div>
                <div class="field" style="flex:1 1 140px">
                  <label>Voice Mic Language</label>
                  <select id="set-voice-lang">
                    <option value="en-IN" ${(s.voiceLang || 'en-IN') === 'en-IN' ? 'selected' : ''}>Hinglish / English (en-IN)</option>
                    <option value="hi-IN" ${s.voiceLang === 'hi-IN' ? 'selected' : ''}>Hindi (hi-IN)</option>
                  </select>
                </div>
              </div>
              <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px">
                <span style="font-size:0.82rem;font-weight:600">Voice Assistant Auto-Speak Replies</span>
                <label class="switch">
                  <input type="checkbox" id="set-voice-speak" ${s.voiceAutoSpeak !== false ? 'checked' : ''} />
                  <span class="slider"></span>
                </label>
              </div>
              <div class="row-wrap">
                <div class="field" style="flex:1 1 200px">
                  <label>Optional Local Ollama URL</label>
                  <input type="url" id="set-ollama-url" value="${escapeHtml(s.ollamaBaseUrl || 'http://127.0.0.1:11434')}" />
                </div>
                <div class="field" style="flex:1 1 150px">
                  <label>Ollama Model</label>
                  <input type="text" id="set-ollama-model" value="${escapeHtml(s.ollamaModel || 'qwen2.5:3b')}" />
                </div>
              </div>
              <div class="row-wrap" style="margin-bottom:0">
                <div class="field" style="flex:1 1 200px;margin:0">
                  <label>Optional Custom AI Base URL</label>
                  <input type="url" id="set-ai-url" value="${escapeHtml(s.aiApiBaseUrl || '')}" placeholder="https://..." />
                </div>
                <div class="field" style="flex:1 1 160px;margin:0">
                  <label>Optional AI Key</label>
                  <input type="password" id="set-ai-key" value="${escapeHtml(s.aiApiKey || '')}" autocomplete="off" />
                </div>
              </div>
            </div>
          </div>

          <div class="accordion">
            <div class="accordion-head"><span>WhatsApp Options</span><span class="badge info">${escapeHtml(s.whatsappMode || 'share_kit')}</span></div>
            <div class="accordion-body">
              <div class="field">
                <label>WhatsApp Mode</label>
                <select id="set-wa-mode">
                  <option value="share_kit" ${s.whatsappMode === 'share_kit' ? 'selected' : ''}>1-Tap Phone Share (Status, Groups, Channels — Free)</option>
                  <option value="cloud_api" ${s.whatsappMode === 'cloud_api' ? 'selected' : ''}>Meta WhatsApp Business Cloud API</option>
                  <option value="bridge_webhook" ${s.whatsappMode === 'bridge_webhook' ? 'selected' : ''}>Custom Bridge Webhook</option>
                </select>
              </div>
              <div class="field">
                <label>Meta Cloud API Token (Sirf Cloud API mode ke liye)</label>
                <input type="password" id="set-wa-token" value="${escapeHtml(s.whatsappCloudToken || '')}" placeholder="Optional Meta Bearer Token" autocomplete="off" />
              </div>
              <div class="field">
                <label>WhatsApp Phone Number ID</label>
                <input type="text" id="set-wa-phoneid" value="${escapeHtml(s.whatsappPhoneNumberId || '')}" placeholder="e.g. 123456789012345" />
              </div>
              <div class="field">
                <label>Target Numbers (Comma-separated with country code)</label>
                <input type="text" id="set-wa-recip" value="${escapeHtml(s.whatsappRecipients || '')}" placeholder="919876543210" />
              </div>
              <div class="field">
                <label>Bridge Webhook URL (Optional)</label>
                <input type="url" id="set-wa-wh" value="${escapeHtml(s.whatsappWebhookUrl || '')}" placeholder="http://127.0.0.1:8080/send-post" />
              </div>
            </div>
          </div>

          <div class="accordion">
            <div class="accordion-head"><span>Security PIN &amp; Cloud URL</span><span class="badge ${s.pinEnabled ? 'ok' : ''}">${s.pinEnabled ? 'PIN Active' : 'No PIN'}</span></div>
            <div class="accordion-body">
              <div class="field">
                <label>Public Base URL (Sirf cloud deploy ya Direct IG API ke liye)</label>
                <input type="url" id="set-public-url" value="${escapeHtml(s.publicBaseUrl || '')}" placeholder="https://omnipost.yourdomain.com" />
              </div>
              <div class="field">
                <label>Set / Change Access PIN (min 4 digits)</label>
                <input type="password" id="set-new-pin" placeholder="Leave blank to keep existing" autocomplete="new-password" />
              </div>
              ${s.pinEnabled ? `<button type="button" class="btn btn-danger btn-sm" id="btn-clear-pin">Remove PIN Lock</button>` : ''}
            </div>
          </div>

          <div class="accordion">
            <button type="button" class="accordion-head" id="toggle-adv-agg">
              <span>Advanced: External Aggregator Keys (Postiz / Ayrshare / Webhook)</span>
              <span class="muted">Optional</span>
            </button>
            <div class="accordion-body hidden" id="adv-agg-body">
              <div class="field">
                <label>Postiz Public API Base URL</label>
                <input type="url" id="set-postiz-url" value="${escapeHtml(s.postizBaseUrl || 'https://api.postiz.com/public/v1')}" />
              </div>
              <div class="field">
                <label>Postiz API Key</label>
                <input type="password" id="set-postiz-key" value="${escapeHtml(s.postizApiKey || '')}" placeholder="Optional Postiz Key" autocomplete="off" />
              </div>
              <div class="field">
                <label>Ayrshare API Key</label>
                <input type="password" id="set-ayr-key" value="${escapeHtml(s.ayrshareApiKey || '')}" placeholder="Optional Ayrshare Key" autocomplete="off" />
              </div>
              <div class="field">
                <label>Ayrshare Profile Key</label>
                <input type="password" id="set-ayr-prof" value="${escapeHtml(s.ayrshareProfileKey || '')}" placeholder="Optional Profile Key" autocomplete="off" />
              </div>
              <div class="field">
                <label>Custom Webhook POST URL</label>
                <input type="url" id="set-wh-url" value="${escapeHtml(s.webhookUrl || '')}" placeholder="https://..." />
              </div>
              <div class="field" style="margin:0">
                <label>Webhook HMAC Secret</label>
                <input type="password" id="set-wh-secret" value="${escapeHtml(s.webhookSecret || '')}" autocomplete="off" />
              </div>
            </div>
          </div>

          <div class="row-wrap" style="margin-top:16px">
            <button type="submit" class="btn btn-primary">Save Settings</button>
            <button type="button" class="btn" id="btn-test-provider">Check Status</button>
          </div>
        </form>
      </div>

      <div class="card">
        <h2 class="card-title" style="margin-bottom:10px">Personal Phone AI &amp; Privacy Guide</h2>
        <div class="alert-list">
          <div class="alert-item ok">
            <strong>100% Private Local Storage:</strong> Saara code, SQLite database (<code>data/omnipost.db</code>), Voice AI logic, aur Personal Memory Vault aapke personal phone par hi rehta hai — kahin upload nahi hota.
          </div>
          <div class="alert-item ok">
            <strong>15 High-Engagement Handles:</strong> TikTok, Instagram, YouTube, Threads, Facebook, X, LinkedIn, Snapchat, Pinterest, Telegram, Reddit, Bluesky, Discord, Mastodon &amp; WhatsApp sab ready hain.
          </div>
          <div class="alert-item ok">
            <strong>Free Direct Auto-Post (9 Apps):</strong> Telegram Bot, Discord Webhook, Bluesky AT Proto, Mastodon, FB, IG, YT, LinkedIn &amp; X par free direct posting support hai.
          </div>
          <div class="alert-item warn">
            <strong>Security Tip:</strong> Phone par extra safety ke liye upar <strong>Security PIN Lock</strong> set kar sakte hain.
          </div>
        </div>
        <div id="provider-test-output" style="margin-top:14px"></div>
      </div>
    </div>
  `;

  root.querySelector('#toggle-adv-agg').onclick = () => {
    root.querySelector('#adv-agg-body').classList.toggle('hidden');
  };

  root.querySelector('#set-ui-theme').onchange = (e) => {
    applyTheme(e.target.value, false);
  };

  root.querySelector('#settings-form').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        uiTheme: document.getElementById('set-ui-theme').value,
        activeProvider: document.getElementById('set-provider').value,
        aiMode: document.getElementById('set-ai-mode').value,
        creatorHandleDefault: document.getElementById('set-creator-handle').value,
        voiceLang: document.getElementById('set-voice-lang').value,
        voiceAutoSpeak: document.getElementById('set-voice-speak').checked,
        ollamaBaseUrl: document.getElementById('set-ollama-url').value,
        ollamaModel: document.getElementById('set-ollama-model').value,
        aiApiBaseUrl: document.getElementById('set-ai-url').value,
        aiApiKey: document.getElementById('set-ai-key').value,
        ayrshareApiKey: document.getElementById('set-ayr-key').value,
        ayrshareProfileKey: document.getElementById('set-ayr-prof').value,
        postizBaseUrl: document.getElementById('set-postiz-url').value,
        postizApiKey: document.getElementById('set-postiz-key').value,
        webhookUrl: document.getElementById('set-wh-url').value,
        webhookSecret: document.getElementById('set-wh-secret').value,
        whatsappMode: document.getElementById('set-wa-mode').value,
        whatsappCloudToken: document.getElementById('set-wa-token').value,
        whatsappPhoneNumberId: document.getElementById('set-wa-phoneid').value,
        whatsappRecipients: document.getElementById('set-wa-recip').value,
        whatsappWebhookUrl: document.getElementById('set-wa-wh').value,
        publicBaseUrl: document.getElementById('set-public-url').value,
        newPin: document.getElementById('set-new-pin').value,
      };
      await apiRequest('/api/settings', { method: 'PUT', body: payload });
      await refreshAll();
      applyTheme(state.settings.uiTheme, false);
      renderSettingsView(ctx);
      showToast('Settings saved!', 'ok');
    } catch (err) {
      showToast(err.message, 'err');
    }
  };

  const clearPinBtn = root.querySelector('#btn-clear-pin');
  if (clearPinBtn) {
    clearPinBtn.onclick = async () => {
      try {
        await apiRequest('/api/settings', { method: 'PUT', body: { clearPin: true } });
        await refreshAll();
        renderSettingsView(ctx);
        showToast('PIN lock removed.', 'ok');
      } catch (err) {
        showToast(err.message, 'err');
      }
    };
  }

  root.querySelector('#btn-test-provider').onclick = async () => {
    const out = document.getElementById('provider-test-output');
    out.innerHTML = `<div class="muted">Checking status...</div>`;
    try {
      const res = await apiRequest('/api/providers/test', { method: 'POST' });
      out.innerHTML = `
        <div class="alert-item ${res.ok ? 'ok' : 'err'}">
          ${escapeHtml(res.message || res.error || (res.ok ? 'All good!' : 'Error'))}
        </div>
      `;
    } catch (err) {
      out.innerHTML = `<div class="alert-item err">${escapeHtml(err.message)}</div>`;
    }
  };
}
