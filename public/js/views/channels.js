import { apiRequest } from '../api.js';
import { CATEGORY_LABELS, escapeHtml, formatDateTime, renderPlatformIcon } from '../platforms.js';

const WIZARD_GUIDES = {
  facebook: {
    idLabel: 'Facebook Page ID',
    idPlaceholder: 'e.g. 102938475610293',
    tokenLabel: 'Page Access Token',
    steps: [
      'Meta Developers (developers.facebook.com) par ek free Business App banayein.',
      'Graph API Explorer mein jakar "pages_manage_posts" aur "pages_read_engagement" permissions select karein.',
      'Apne Facebook Page ko select karke Page Access Token aur Page ID neeche paste karein.',
    ],
  },
  instagram: {
    idLabel: 'Instagram Account ID (Business/Creator)',
    idPlaceholder: 'e.g. 17841400012345678',
    tokenLabel: 'Instagram / Page Access Token',
    steps: [
      'Apna Instagram account Business ya Creator mein switch karke Facebook Page se link karein.',
      'Meta Graph API Explorer mein "instagram_basic" aur "instagram_content_publish" token lein.',
      'Note: Direct IG API sirf Public HTTPS media URL par chalti hai (Settings mein Public URL lagayein, warna 1-Tap Phone Share sabse easy hai!).',
    ],
  },
  youtube: {
    idLabel: 'Channel Handle (Optional)',
    idPlaceholder: '@the.black.tear.boy',
    tokenLabel: 'Google OAuth Access Token (youtube.upload)',
    steps: [
      'Google Cloud Console (console.cloud.google.com) mein "YouTube Data API v3" enable karein.',
      'OAuth Consent Screen par apni Gmail ID ko "Test Users" mein add karein.',
      'OAuth Playground se "https://www.googleapis.com/auth/youtube.upload" scope ka Access Token (aur optional Refresh Token) generate karke neeche paste karein.',
    ],
  },
  linkedin: {
    idLabel: 'Author URN (Test dabane par auto-fill ho sakta hai)',
    idPlaceholder: 'urn:li:person:ABC123xyz',
    tokenLabel: 'LinkedIn Access Token (w_member_social)',
    steps: [
      'LinkedIn Developers (linkedin.com/developers) par App banayein.',
      'Products tab mein "Share on LinkedIn" aur "Sign In with LinkedIn using OpenID Connect" add karein.',
      'Auth tab ke OAuth Token Tool se "w_member_social", "openid", "profile" scope token banakar neeche paste karein.',
    ],
  },
  twitter: {
    idLabel: 'X Username (Optional)',
    idPlaceholder: '@the_blacktearboy',
    tokenLabel: 'X OAuth 2.0 User Access Token (tweet.write)',
    steps: [
      'X Developer Portal (developer.x.com) par Free account aur App banayein.',
      'User Authentication Settings mein "Read and Write" aur OAuth 2.0 ON karein.',
      '"tweet.write" aur "users.read" scope wala OAuth 2.0 User Token generate karke neeche paste karein.',
    ],
  },
  telegram: {
    idLabel: 'Channel Username or Chat ID',
    idPlaceholder: '@yourchannel or -1001234567890',
    tokenLabel: 'Telegram Bot Token (@BotFather)',
    steps: [
      'Telegram par @BotFather kholkar /newbot se ek free bot banayein aur Bot Token copy karein.',
      'Apne bot ko apne Telegram Channel ya Group mein Admin add karein (Post Messages permission ke saath).',
      'Channel @username (ya Chat ID) aur Bot Token neeche paste karke Save & Test dabayein.',
    ],
  },
  discord: {
    idLabel: 'Channel Label (Optional)',
    idPlaceholder: '#daily-mindset',
    tokenLabel: 'Discord Channel Webhook URL',
    steps: [
      'Discord server ke target channel ki Settings (gear icon) -> Integrations -> Webhooks kholein.',
      '"New Webhook" banayein aur "Copy Webhook URL" click karein.',
      'Webhook URL neeche paste karein — rich embeds + images/videos free auto-post honge!',
    ],
  },
  bluesky: {
    idLabel: 'Bluesky Handle',
    idPlaceholder: 'username.bsky.social',
    tokenLabel: 'Bluesky App Password',
    steps: [
      'Bluesky app mein Settings -> Privacy & Security -> App Passwords kholein.',
      'Ek naya App Password generate karein (main password mat dalna).',
      'Apna Bluesky Handle aur App Password paste karke Test dabayein.',
    ],
  },
  mastodon: {
    idLabel: 'Mastodon Instance URL',
    idPlaceholder: 'https://mastodon.social',
    tokenLabel: 'Mastodon Access Token (write:statuses, write:media)',
    steps: [
      'Apne Mastodon instance mein Preferences -> Development -> New Application kholein.',
      'Write:statuses aur write:media scopes enable karke Access Token copy karein.',
      'Instance URL aur Access Token neeche paste karein.',
    ],
  },
};

function statusBadge(ch) {
  if (!ch.installed) return `<span class="badge">Off</span>`;
  if (!ch.enabled) return `<span class="badge warn">Paused</span>`;
  if (ch.deliveryMode === 'direct_api' && ch.directConfigured) return `<span class="badge ok">Auto-Post ON</span>`;
  if (ch.status === 'connected') return `<span class="badge ok">Connected</span>`;
  if (ch.status === 'needs_setup') return `<span class="badge warn">Check Token</span>`;
  return `<span class="badge info">1-Tap Ready</span>`;
}

export function renderChannelsView(ctx, activeCat = 'all') {
  const { state, showToast, openModal, closeModal, refreshAll, switchTab } = ctx;
  const channels = state.channels || [];
  const readyCount = channels.filter((c) => c.installed && c.enabled).length;
  const filtered = activeCat === 'all'
    ? channels
    : channels.filter((c) => c.spec?.category === activeCat);

  const root = document.getElementById('view-root');
  root.innerHTML = `
    <div class="card" style="margin-bottom:16px">
      <div class="card-head" style="margin-bottom:10px">
        <div>
          <h2 class="card-title">Your 15 High-Engagement Social Handles (${readyCount}/${channels.length} Ready)</h2>
          <p class="muted" style="margin:4px 0 0">
            Saare 15 platforms <strong>1-Tap Phone Share</strong> par ready hain. Telegram, Discord, Bluesky, Mastodon, FB, IG, YT, LinkedIn &amp; X par <strong>Free Direct Auto-Post</strong> bhi setup kar sakte hain!
          </p>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="btn-enable-all-apps">Enable All 15 Apps</button>
      </div>

      <div class="seg-group" id="ch-cat-filters">
        ${Object.entries(CATEGORY_LABELS).map(([k, label]) => `
          <button type="button" class="seg-btn ${activeCat === k ? 'active' : ''}" data-cat="${k}">${label}</button>
        `).join('')}
      </div>
    </div>

    <div class="grid-cards">
      ${filtered.map((ch) => {
        const spec = ch.spec || {};
        const isDirect = ch.deliveryMode === 'direct_api' && ch.directConfigured;
        const canDirect = Boolean(WIZARD_GUIDES[ch.platform]);
        return `
          <div class="card" data-channel-card="${escapeHtml(ch.platform)}">
            <div class="card-head" style="margin-bottom:10px">
              <div class="row-wrap" style="gap:10px">
                ${renderPlatformIcon(ch.platform)}
                <div>
                  <div style="font-weight:700">${escapeHtml(ch.displayName)}</div>
                  <div class="muted" style="font-size:0.74rem">${escapeHtml(spec.tagline || '')}</div>
                </div>
              </div>
              ${statusBadge(ch)}
            </div>

            <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;padding:7px 10px;background:var(--bg);border-radius:10px;border:1px solid var(--border)">
              <span class="badge" style="font-size:0.7rem">Engagement: ${spec.engagementScore || 90}%</span>
              <span class="muted" style="font-size:0.7rem">${escapeHtml(spec.peakHoursIST || '')}</span>
            </div>

            <div class="field" style="margin-bottom:10px">
              <label>
                <span>Handle / Username</span>
                <button type="button" class="copy-mini ch-save-handle" data-platform="${escapeHtml(ch.platform)}">Save Handle</button>
              </label>
              <input type="text" class="ch-handle-input" data-platform="${escapeHtml(ch.platform)}" value="${escapeHtml(ch.handle || '')}" placeholder="${escapeHtml(spec.defaultHandle || '@handle')}" style="padding:7px 10px;font-size:0.82rem" />
            </div>

            <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px;padding:8px 10px;background:var(--bg);border-radius:10px;border:1px solid var(--border)">
              <span style="font-size:0.82rem;font-weight:600">Include in 15-App Launch</span>
              <label class="switch">
                <input type="checkbox" class="ch-enable-toggle" data-platform="${escapeHtml(ch.platform)}" ${ch.installed && ch.enabled ? 'checked' : ''} />
                <span class="slider"></span>
              </label>
            </div>

            <p class="muted" style="font-size:0.76rem;min-height:36px;margin:0 0 10px">${escapeHtml(spec.notes || '')}</p>

            <div class="muted" style="font-size:0.73rem;margin-bottom:10px">
              Mode: <strong>${isDirect ? 'Direct Free Auto-Post' : '1-Tap Phone Share'}</strong>
              ${ch.lastTestedAt ? ` &middot; Tested: ${escapeHtml(formatDateTime(ch.lastTestedAt))}` : ''}
            </div>

            <div class="row-wrap">
              ${canDirect ? `
                <button type="button" class="btn btn-primary btn-sm ch-wizard-btn" data-platform="${escapeHtml(ch.platform)}">
                  ${isDirect ? 'Edit Auto-Post' : 'Setup Auto-Post'}
                </button>
              ` : ch.platform === 'whatsapp' ? `
                <button type="button" class="btn btn-primary btn-sm ch-wa-cfg-btn">WhatsApp Options</button>
              ` : `
                <button type="button" class="btn btn-primary btn-sm ch-studio-btn" data-platform="${escapeHtml(ch.platform)}">Open Fields</button>
              `}
              ${isDirect ? `<button type="button" class="btn btn-sm ch-test-btn" data-platform="${escapeHtml(ch.platform)}">Test</button>` : ''}
              ${isDirect ? `<button type="button" class="btn btn-ghost btn-sm ch-sharemode-btn" data-platform="${escapeHtml(ch.platform)}">Use 1-Tap</button>` : ''}
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;

  root.querySelectorAll('#ch-cat-filters .seg-btn').forEach((btn) => {
    btn.onclick = () => renderChannelsView(ctx, btn.dataset.cat);
  });

  root.querySelector('#btn-enable-all-apps').onclick = async () => {
    try {
      await Promise.all(
        channels.map((c) =>
          apiRequest(`/api/channels/${c.platform}`, {
            method: 'PATCH',
            body: { installed: true, enabled: true },
          })
        )
      );
      await refreshAll();
      renderChannelsView(ctx, activeCat);
      showToast('Saare 15 trending apps ready hain!', 'ok');
    } catch (err) {
      showToast(err.message, 'err');
    }
  };

  root.querySelectorAll('.ch-save-handle').forEach((btn) => {
    btn.onclick = async () => {
      const platform = btn.dataset.platform;
      const input = root.querySelector(`.ch-handle-input[data-platform="${platform}"]`);
      try {
        await apiRequest(`/api/channels/${platform}`, {
          method: 'PATCH',
          body: { handle: input?.value || '' },
        });
        await refreshAll();
        showToast(`${platform.toUpperCase()} handle saved!`, 'ok');
      } catch (err) {
        showToast(err.message, 'err');
      }
    };
  });

  root.querySelectorAll('.ch-studio-btn').forEach((btn) => {
    btn.onclick = () => {
      state.composerDraft.activeFieldPlatform = btn.dataset.platform;
      state.composerDraft.previewPlatform = btn.dataset.platform;
      state.composerDraft.studioSubTab = 'fields';
      switchTab('compose');
    };
  });

  root.querySelectorAll('.ch-enable-toggle').forEach((input) => {
    input.onchange = async () => {
      const platform = input.dataset.platform;
      try {
        await apiRequest(`/api/channels/${platform}`, {
          method: 'PATCH',
          body: { installed: true, enabled: input.checked },
        });
        await refreshAll();
        renderChannelsView(ctx, activeCat);
        showToast(`${platform.toUpperCase()} ${input.checked ? 'enabled' : 'paused'}.`, 'ok');
      } catch (err) {
        input.checked = !input.checked;
        showToast(err.message, 'err');
      }
    };
  });

  root.querySelectorAll('.ch-test-btn').forEach((btn) => {
    btn.onclick = async () => {
      const platform = btn.dataset.platform;
      btn.disabled = true;
      try {
        const res = await apiRequest(`/api/channels/${platform}/test`, { method: 'POST' });
        await refreshAll();
        renderChannelsView(ctx, activeCat);
        showToast(res.message, res.ok ? 'ok' : 'err');
      } catch (err) {
        showToast(err.message, 'err');
      } finally {
        btn.disabled = false;
      }
    };
  });

  root.querySelectorAll('.ch-sharemode-btn').forEach((btn) => {
    btn.onclick = async () => {
      const platform = btn.dataset.platform;
      try {
        await apiRequest(`/api/channels/${platform}`, {
          method: 'PATCH',
          body: { deliveryMode: 'share_hub', status: 'ready_share' },
        });
        await refreshAll();
        renderChannelsView(ctx, activeCat);
        showToast(`${platform.toUpperCase()} wapas 1-Tap Phone Share mode par set ho gaya.`, 'ok');
      } catch (err) {
        showToast(err.message, 'err');
      }
    };
  });

  root.querySelectorAll('.ch-wizard-btn').forEach((btn) => {
    btn.onclick = () => {
      const ch = state.channels.find((c) => c.platform === btn.dataset.platform);
      if (ch) openDirectWizardModal(ch);
    };
  });

  const waBtn = root.querySelector('.ch-wa-cfg-btn');
  if (waBtn) {
    waBtn.onclick = () => switchTab('settings');
  }

  function openDirectWizardModal(ch) {
    const guide = WIZARD_GUIDES[ch.platform];
    if (!guide) return;
    const f = ch.directFields || {};
    const isYt = ch.platform === 'youtube';

    openModal(`
      <div class="card-head">
        <div class="row-wrap">${renderPlatformIcon(ch.platform)}<h3 class="card-title">${escapeHtml(ch.displayName)} — Free Direct Auto-Post Wizard</h3></div>
        <button type="button" class="btn btn-ghost btn-sm" id="wiz-close">Close</button>
      </div>

      <div style="margin-bottom:12px">
        ${guide.steps.map((step, i) => `
          <div class="wizard-step"><strong>Step ${i + 1}:</strong> ${escapeHtml(step)}</div>
        `).join('')}
      </div>

      <form id="wiz-form">
        <div class="field">
          <label>${escapeHtml(guide.idLabel)}</label>
          <input type="text" id="wiz-account-id" value="${escapeHtml(f.accountId || ch.handle || '')}" placeholder="${escapeHtml(guide.idPlaceholder)}" />
        </div>
        <div class="field">
          <label>${escapeHtml(guide.tokenLabel)}</label>
          <input type="password" id="wiz-access-token" value="${escapeHtml(f.accessToken || '')}" placeholder="Paste token / webhook / app password here" autocomplete="off" />
        </div>

        ${isYt ? `
          <div class="accordion" style="margin-bottom:12px">
            <div class="accordion-head"><span>Optional: Auto-Refresh Token (1-hour expiry se bachne ke liye)</span></div>
            <div class="accordion-body">
              <div class="field">
                <label>Google Client ID</label>
                <input type="text" id="wiz-client-id" value="${escapeHtml(f.clientId || '')}" placeholder="xxx.apps.googleusercontent.com" />
              </div>
              <div class="field">
                <label>Google Client Secret</label>
                <input type="password" id="wiz-client-secret" value="${escapeHtml(f.clientSecret || '')}" autocomplete="off" />
              </div>
              <div class="field" style="margin:0">
                <label>Google Refresh Token</label>
                <input type="password" id="wiz-refresh-token" value="${escapeHtml(f.refreshToken || '')}" autocomplete="off" />
              </div>
            </div>
          </div>
        ` : ''}

        <div class="row-wrap" style="justify-content:space-between;margin-top:14px">
          ${ch.directConfigured ? `<button type="button" class="btn btn-danger btn-sm" id="wiz-clear-btn">Disconnect Token</button>` : '<span></span>'}
          <div class="row-wrap">
            <button type="button" class="btn btn-ghost" id="wiz-cancel">Cancel</button>
            <button type="submit" class="btn btn-primary">Save &amp; Test Connection</button>
          </div>
        </div>
      </form>
    `);

    document.getElementById('wiz-close').onclick = closeModal;
    document.getElementById('wiz-cancel').onclick = closeModal;

    const clearBtn = document.getElementById('wiz-clear-btn');
    if (clearBtn) {
      clearBtn.onclick = async () => {
        await apiRequest(`/api/channels/${ch.platform}/credentials`, { method: 'DELETE' });
        closeModal();
        await refreshAll();
        renderChannelsView(ctx, activeCat);
        showToast(`${ch.displayName} wapas 1-Tap Share mode par aa gaya.`, 'ok');
      };
    }

    document.getElementById('wiz-form').onsubmit = async (e) => {
      e.preventDefault();
      const body = {
        accountId: document.getElementById('wiz-account-id').value,
        accessToken: document.getElementById('wiz-access-token').value,
        enableDirect: true,
      };
      if (isYt) {
        body.clientId = document.getElementById('wiz-client-id').value;
        body.clientSecret = document.getElementById('wiz-client-secret').value;
        body.refreshToken = document.getElementById('wiz-refresh-token').value;
      }

      try {
        await apiRequest(`/api/channels/${ch.platform}/credentials`, { method: 'PUT', body });
        const testRes = await apiRequest(`/api/channels/${ch.platform}/test`, { method: 'POST' });
        closeModal();
        await refreshAll();
        renderChannelsView(ctx, activeCat);
        showToast(testRes.message, testRes.ok ? 'ok' : 'err');
      } catch (err) {
        showToast(err.message, 'err');
      }
    };
  }
}
