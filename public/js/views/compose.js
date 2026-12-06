import { apiRequest, uploadMediaFile } from '../api.js';
import {
  buildSinglePlatformSharePayload,
  CATEGORY_LABELS,
  copyToClipboard,
  escapeHtml,
  formatBytes,
  preloadMediaFiles,
  renderPlatformIcon,
  resolveClientPreview,
  triggerPlatformShare,
} from '../platforms.js';
import { applyGeneratedKitToDraft, openVoiceAssistantModal } from '../voice-ui.js';

const CONTENT_TYPES = [
  ['carousel', '10-Slide Carousel'],
  ['short_video', 'Short / Reel / TikTok'],
  ['long_video', 'Long Video'],
  ['image', 'Single Image'],
  ['text', 'Text / Thread'],
];

const SHORT_VIDEO_PACK = ['instagram', 'tiktok', 'youtube', 'snapchat', 'facebook'];
const DEFAULT_GEO_LINE = '📍 Delhi • Mumbai • Bangalore • Pune • Hyderabad • Chennai • Kolkata | Follow @the.black.tear.boy';
const DEFAULT_IG_15_TAGS = '#mindset #motivation #success #hindimotivation #growth #discipline #consistency #india #indiancreators #selfimprovement #focus #mentalstrength #dailyinspiration #hustleindia #theblacktearboy';

function countHashTags(str = '') {
  return String(str || '').split(/\s+/).filter((t) => t.startsWith('#')).length;
}

export function renderComposeView(ctx) {
  const { state, showToast, openModal, closeModal, refreshAll, switchTab, openLaunchDeckModal } = ctx;
  const draft = state.composerDraft;
  const channels = state.channels || [];
  const specs = state.platformSpecs || {};
  const mediaById = new Map((state.media || []).map((m) => [m.id, m]));

  if (!draft._targetsInitialized) {
    draft.targetPlatforms = channels.filter((c) => c.installed && c.enabled).map((c) => c.platform);
    draft._targetsInitialized = true;
  }

  if (!draft.studioSubTab) draft.studioSubTab = 'fields';
  if (!draft.categoryFilter) draft.categoryFilter = 'all';
  if (!draft.activeFieldPlatform) {
    draft.activeFieldPlatform = draft.targetPlatforms[0] || channels[0]?.platform || 'instagram';
  }
  if (!draft.previewPlatform || !draft.targetPlatforms.includes(draft.previewPlatform)) {
    draft.previewPlatform = draft.activeFieldPlatform || draft.targetPlatforms[0] || channels[0]?.platform || 'instagram';
  }

  const attachedMedia = (draft.mediaIds || []).map((id) => mediaById.get(id)).filter(Boolean);
  let preloadedMediaFiles = [];
  if (attachedMedia.length > 0) {
    preloadMediaFiles(attachedMedia).then((files) => {
      preloadedMediaFiles = files;
    }).catch(() => {});
  }
  const filteredPickerChannels = draft.categoryFilter === 'all'
    ? channels
    : channels.filter((c) => c.spec?.category === draft.categoryFilter);

  const root = document.getElementById('view-root');
  root.innerHTML = `
    <div class="card hero-card" style="margin-bottom:14px">
      <div class="card-head" style="margin-bottom:10px">
        <div>
          <h2 class="card-title">AI Memory Kit Auto-Fill (15 Trending Platforms)</h2>
          <p class="muted" style="margin:2px 0 0;font-size:0.78rem">
            Ek topic daalein ya Voice AI bolein — har platform ke Caption, Hook, Description, Hashtags, Pin Comment aur Native Fields alag-alag organize ho jayenge!
          </p>
        </div>
        <button type="button" class="btn btn-sm" id="cmp-voice-btn">Voice Mic</button>
      </div>
      <div class="row-wrap">
        <input type="text" id="cmp-ai-topic" value="${escapeHtml(draft.kitMeta?.topic || draft.title || '')}" placeholder="Topic e.g. Silent Discipline, Focus Rules, Late Night Hustle..." style="flex:1;min-width:210px" />
        <select id="cmp-ai-theme" style="width:auto;min-width:135px">
          <option value="Dark Fire" ${(draft.kitMeta?.theme || 'Dark Fire') === 'Dark Fire' ? 'selected' : ''}>Dark Fire</option>
          <option value="Gold Minimal" ${draft.kitMeta?.theme === 'Gold Minimal' ? 'selected' : ''}>Gold Minimal</option>
          <option value="Neon Purple" ${draft.kitMeta?.theme === 'Neon Purple' ? 'selected' : ''}>Neon Purple</option>
        </select>
        <button type="button" class="btn btn-primary" id="cmp-ai-generate-btn">Auto-Fill All 15 Platforms</button>
      </div>
    </div>

    <div class="grid-2">
      <div>
        <div class="card">
          <div class="card-head" style="margin-bottom:10px">
            <div>
              <h2 class="card-title">Step 1: Select Platforms (${draft.targetPlatforms.length}/${channels.length})</h2>
              <p class="muted" style="margin:2px 0 0;font-size:0.78rem">TikTok, Instagram, YouTube, Threads, LinkedIn &amp; 10 more high-engagement apps</p>
            </div>
            <div class="row-wrap">
              <button type="button" class="btn btn-sm" id="btn-select-all-15">All 15</button>
              <button type="button" class="btn btn-sm" id="btn-select-shortpack">Short Video Pack</button>
              <button type="button" class="btn btn-ghost btn-sm" id="btn-select-clear">Clear</button>
            </div>
          </div>

          <div class="seg-group" id="cmp-cat-filters" style="margin-bottom:10px">
            ${Object.entries(CATEGORY_LABELS).map(([k, label]) => `
              <button type="button" class="seg-btn ${draft.categoryFilter === k ? 'active' : ''}" data-cat="${k}">${label}</button>
            `).join('')}
          </div>

          <div class="platform-picker" id="compose-platform-picker">
            ${filteredPickerChannels.map((ch) => {
              const selected = draft.targetPlatforms.includes(ch.platform);
              const preview = resolveClientPreview(draft, ch.platform, ch, attachedMedia, specs);
              const isDirect = ch.deliveryMode === 'direct_api' && ch.directConfigured;
              const ov = draft.platformOverrides?.[ch.platform] || {};
              const hasCustom = Boolean(ov.content || ov.description || ov.hashtags || ov.pinnedComment || ov.hook);
              const dotClass = !ch.installed || !ch.enabled ? 'warn' : (preview && !preview.ok ? 'err' : (preview && preview.warnings.length ? 'warn' : 'ok'));
              return `
                <button type="button" class="plat-chip ${selected ? 'selected' : ''} ${(!ch.installed || !ch.enabled) ? 'uninstalled' : ''}" data-platform="${escapeHtml(ch.platform)}">
                  ${renderPlatformIcon(ch.platform)}
                  <div class="plat-chip-meta">
                    <div class="plat-chip-name">${escapeHtml(ch.displayName)}</div>
                    <div class="plat-chip-sub">
                      ${!ch.installed || !ch.enabled ? 'Tap Enable' : (isDirect ? 'Auto' : '1-Tap')}
                      ${hasCustom ? ' &middot; Custom' : ''}
                    </div>
                  </div>
                  ${selected ? `<span class="status-dot ${dotClass}"></span>` : ''}
                </button>
              `;
            }).join('')}
          </div>

          <div class="quick-media-bar">
            <div class="row-wrap" style="justify-content:space-between;width:100%">
              <span style="font-size:0.8rem;font-weight:700">Media (${attachedMedia.length} attached)</span>
              <div class="row-wrap" style="gap:6px">
                <label class="btn btn-primary btn-sm" style="cursor:pointer;margin:0">
                  + Gallery Upload
                  <input type="file" id="quick-media-input" multiple accept="image/*,video/*" hidden />
                </label>
                <button type="button" class="btn btn-sm" id="quick-lib-btn">Library (${(state.media || []).length})</button>
              </div>
            </div>
            <div class="progress-track hidden" id="quick-upload-track"><div class="progress-fill" id="quick-upload-fill"></div></div>
            ${attachedMedia.length > 0 ? `
              <div class="quick-media-pills">
                ${attachedMedia.map((m, idx) => `
                  <span class="badge info">${m.mediaKind === 'video' ? 'Video' : `Img ${idx + 1}`}: ${escapeHtml(m.originalName.slice(0, 18))}</span>
                `).join('')}
              </div>
            ` : ''}
          </div>
        </div>

        <div class="card">
          <div class="card-head" style="margin-bottom:12px">
            <h2 class="card-title">Step 2: Organized Studio Workspace</h2>
            <select id="compose-template-select" style="width:auto;min-width:170px;padding:6px 10px;font-size:0.8rem">
              <option value="">Use Saved Template...</option>
              ${(state.templates || []).map((t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)}</option>`).join('')}
            </select>
          </div>

          <div class="seg-group" id="studio-subtabs" style="margin-bottom:14px">
            <button type="button" class="seg-btn ${draft.studioSubTab === 'fields' ? 'active' : ''}" data-subtab="fields">15-App Separate Fields</button>
            <button type="button" class="seg-btn ${draft.studioSubTab === 'master' ? 'active' : ''}" data-subtab="master">Master &amp; Media (${attachedMedia.length})</button>
            <button type="button" class="seg-btn ${draft.studioSubTab === 'carousel' ? 'active' : ''}" data-subtab="carousel">10-Slide &amp; 9:16 Thumb</button>
            <button type="button" class="seg-btn ${draft.studioSubTab === 'variants' ? 'active' : ''}" data-subtab="variants">IG &amp; LI + Pin Comments</button>
          </div>

          <div id="studio-subtab-body"></div>
        </div>

        <div class="card">
          <div class="card-head" style="margin-bottom:10px">
            <h2 class="card-title">Step 3: Launch Everywhere</h2>
          </div>

          <div class="row-wrap" style="margin-bottom:12px">
            <button type="button" class="btn btn-primary" id="btn-publish-now" style="flex:1 1 220px;padding:12px 16px;font-size:0.95rem">
              Publish &amp; Launch ${draft.targetPlatforms.length}-App Deck
            </button>
            <button type="button" class="btn" id="btn-save-draft">Save Draft</button>
            <button type="button" class="btn btn-ghost" id="btn-save-template">Save Template</button>
          </div>

          <div class="accordion">
            <button type="button" class="accordion-head" id="btn-toggle-sched">
              <span>Schedule for Later</span>
              <span class="muted">${draft.scheduleOpen ? 'Hide' : 'Set Date & Time'}</span>
            </button>
            <div class="accordion-body ${draft.scheduleOpen ? '' : 'hidden'}" id="schedule-body">
              <div class="row-wrap">
                <div class="field" style="flex:1 1 210px">
                  <label>Publish Date &amp; Time</label>
                  <input type="datetime-local" id="cmp-sched-at" value="${escapeHtml(draft.scheduledAtLocal || '')}" />
                </div>
                <div class="field" style="flex:1 1 200px">
                  <label>Schedule Mode</label>
                  <select id="cmp-sched-mode">
                    <option value="local" ${draft.scheduleMode === 'local' ? 'selected' : ''}>Local Phone Queue</option>
                    <option value="provider" ${draft.scheduleMode === 'provider' ? 'selected' : ''}>Cloud Provider Schedule</option>
                  </select>
                </div>
              </div>
              <button type="button" class="btn btn-primary full-width" id="btn-schedule-post">Schedule Post</button>
            </div>
          </div>
        </div>
      </div>

      <div>
        <div class="card">
          <div class="card-head" style="margin-bottom:10px">
            <h2 class="card-title">Live App Preview</h2>
            <div class="row-wrap">
              <button type="button" class="btn btn-ghost btn-sm" id="btn-copy-preview">Copy Full Text</button>
              <span class="badge">${draft.targetPlatforms.length} Selected</span>
            </div>
          </div>
          <div class="seg-group" id="preview-tabs" style="margin-bottom:12px"></div>
          <div id="live-preview-container"></div>
          <div id="validation-summary" class="alert-list"></div>
        </div>
      </div>
    </div>
  `;

  renderSubTabContent();
  renderLivePreview();

  function ensureOverride(platformId) {
    if (!draft.platformOverrides[platformId]) {
      draft.platformOverrides[platformId] = { settings: {} };
    }
    if (!draft.platformOverrides[platformId].settings) {
      draft.platformOverrides[platformId].settings = {};
    }
    return draft.platformOverrides[platformId];
  }

  function renderSubTabContent() {
    const bodyEl = root.querySelector('#studio-subtab-body');
    if (draft.studioSubTab === 'fields') {
      renderSeparatePlatformFields(bodyEl);
    } else if (draft.studioSubTab === 'master') {
      renderMasterAndMediaTab(bodyEl);
    } else if (draft.studioSubTab === 'carousel') {
      renderCarouselAndThumbTab(bodyEl);
    } else if (draft.studioSubTab === 'variants') {
      renderVariantsAndPinsTab(bodyEl);
    }
  }

  function renderSeparatePlatformFields(container) {
    const p = draft.activeFieldPlatform;
    const ch = channels.find((c) => c.platform === p) || channels[0];
    const spec = specs[p] || ch?.spec || {};
    const ov = draft.platformOverrides?.[p] || {};
    const settings = { ...(spec.defaultSettings || {}), ...(ch?.defaultSettings || {}), ...(ov.settings || {}) };
    const effectiveHashtags = ov.hashtags !== undefined ? ov.hashtags : (draft.hashtags || '');
    const effectiveCaption = ov.content !== undefined ? ov.content : '';
    const effectiveTitle = ov.title !== undefined ? ov.title : '';
    const tagCount = countHashTags(effectiveHashtags);

    container.innerHTML = `
      <div class="row-wrap" style="justify-content:space-between;margin-bottom:10px">
        <span class="muted" style="font-size:0.78rem">Har platform ke separate fields (Title, Hook, Caption, Description, Hashtags, Pin Comment &amp; Native Settings)</span>
        <button type="button" class="btn btn-sm" id="btn-toggle-matrix-view">${draft.matrixView ? 'Single Platform Focus' : 'All 15 Matrix View'}</button>
      </div>

      ${draft.matrixView ? `
        <div class="matrix-15-grid">
          ${channels.map((item) => {
            const sp = item.spec || {};
            const pov = draft.platformOverrides?.[item.platform] || {};
            const prev = resolveClientPreview(draft, item.platform, item, attachedMedia, specs);
            return `
              <div class="matrix-card">
                <div class="card-head" style="margin-bottom:8px">
                  <div class="row-wrap" style="gap:8px">
                    ${renderPlatformIcon(item.platform)}
                    <div>
                      <strong style="font-size:0.86rem">${escapeHtml(item.displayName)}</strong>
                      <div class="muted" style="font-size:0.7rem">${escapeHtml(item.handle || sp.defaultHandle || '')}</div>
                    </div>
                  </div>
                  <button type="button" class="btn btn-primary btn-sm mtx-focus-btn" data-p="${escapeHtml(item.platform)}">Edit Fields</button>
                </div>
                <div class="mtx-field-line"><strong>Title/Hook:</strong> ${escapeHtml(pov.title || pov.hook || draft.title || '—')}</div>
                <div class="mtx-field-line"><strong>Caption:</strong> ${escapeHtml((pov.content || draft.masterContent || '—').slice(0, 120))}</div>
                <div class="mtx-field-line"><strong>Description:</strong> ${escapeHtml((pov.description || '—').slice(0, 90))}</div>
                <div class="mtx-field-line"><strong>Hashtags:</strong> ${escapeHtml((pov.hashtags ?? draft.hashtags ?? '—').slice(0, 90))}</div>
                <div class="mtx-field-line"><strong>Pin Comment:</strong> ${escapeHtml((pov.pinnedComment || '—').slice(0, 80))}</div>
                <div class="row-wrap" style="margin-top:8px;justify-content:space-between">
                  <span class="badge ${prev?.ok ? 'ok' : 'err'}">${prev?.text.length || 0}/${prev?.maxChars || sp.maxChars} chars</span>
                  <div class="row-wrap" style="gap:6px">
                    <button type="button" class="btn btn-primary btn-sm mtx-share-btn" data-p="${escapeHtml(item.platform)}">Share</button>
                    <button type="button" class="btn btn-ghost btn-sm mtx-copy-btn" data-p="${escapeHtml(item.platform)}">Copy</button>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : `
        <div class="platform-pill-rail" id="pf-rail">
          ${channels.map((item) => {
            const sp = item.spec || {};
            const pov = draft.platformOverrides?.[item.platform] || {};
            const customized = Boolean(pov.content || pov.description || pov.hashtags || pov.pinnedComment || pov.hook || pov.title);
            return `
              <button type="button" class="pf-pill ${item.platform === p ? 'active' : ''}" data-pf="${escapeHtml(item.platform)}">
                ${renderPlatformIcon(item.platform)}
                <span>${escapeHtml(sp.shortName || item.platform.toUpperCase())}</span>
                ${customized ? '<span class="pf-dot"></span>' : ''}
              </button>
            `;
          }).join('')}
        </div>

        <div class="pf-editor-shell">
          <div class="card-head" style="margin-bottom:10px">
            <div class="row-wrap" style="gap:10px">
              ${renderPlatformIcon(p)}
              <div>
                <div style="font-weight:800;font-size:1rem">${escapeHtml(ch?.displayName || p)} — Organized Fields</div>
                <div class="muted" style="font-size:0.74rem">
                  Best: ${escapeHtml(spec.bestFormat || 'Post')} &middot; Peak: ${escapeHtml(spec.peakHoursIST || 'Evening IST')}
                </div>
              </div>
            </div>
            <div class="row-wrap" style="gap:6px">
              <button type="button" class="btn btn-primary btn-sm" id="pf-share-now-btn">1-Tap Share ${escapeHtml(spec.shortName || p.toUpperCase())}</button>
              <button type="button" class="btn btn-sm" id="pf-copy-bundle">Copy All</button>
              <button type="button" class="btn btn-ghost btn-sm" id="pf-reset-btn">Reset</button>
            </div>
          </div>

          <div class="pf-section">
            <div class="pf-section-title">1. Handle, Title &amp; Opening Hook</div>
            <div class="row-wrap">
              <div class="field" style="flex:1 1 180px">
                <label>Account Handle / Channel</label>
                <input type="text" id="pf-handle" value="${escapeHtml(ov.accountHandle || ch?.handle || spec.defaultHandle || '')}" placeholder="@handle" />
              </div>
              <div class="field" style="flex:1 1 220px">
                <label>
                  <span>Title / Headline ${spec.titleRequired ? '(Required)' : ''}</span>
                  <button type="button" class="copy-mini" data-copy-target="pf-title">Copy</button>
                </label>
                <input type="text" id="pf-title" value="${escapeHtml(effectiveTitle)}" placeholder="${escapeHtml(draft.title || 'Platform-specific title...')}" maxlength="${spec.maxTitleChars || 200}" />
              </div>
            </div>
            <div class="field" style="margin-bottom:0">
              <label>
                <span>Opening Hook / Cover Text</span>
                <button type="button" class="copy-mini" data-copy-target="pf-hook">Copy</button>
              </label>
              <input type="text" id="pf-hook" value="${escapeHtml(ov.hook || '')}" placeholder="First 3-second scroll-stopping hook..." />
            </div>
          </div>

          <div class="pf-section">
            <div class="pf-section-title">
              <span>2. Caption &amp; Extended Description</span>
              ${p === 'instagram' && draft.kitMeta?.igVariants ? `
                <div class="row-wrap">
                  <button type="button" class="btn btn-ghost btn-sm pf-ig-style" data-style="viralHook">Viral Hook</button>
                  <button type="button" class="btn btn-ghost btn-sm pf-ig-style" data-style="emotionalHook">Emotional</button>
                  <button type="button" class="btn btn-ghost btn-sm pf-ig-style" data-style="shortPunchy">Short Punchy</button>
                </div>
              ` : ''}
              ${p === 'linkedin' && draft.kitMeta?.liVariants ? `
                <div class="row-wrap">
                  <button type="button" class="btn btn-ghost btn-sm pf-li-style" data-style="thoughtLeadership">Thought Leadership</button>
                  <button type="button" class="btn btn-ghost btn-sm pf-li-style" data-style="shortSharp">Short &amp; Sharp</button>
                </div>
              ` : ''}
            </div>

            <div class="field">
              <label>
                <span>Caption / Main Post Text (Blank = Master caption use hoga)</span>
                <span class="row-wrap" style="gap:6px">
                  <span class="muted">${(effectiveCaption || draft.masterContent || '').length}/${spec.maxChars} chars</span>
                  <button type="button" class="copy-mini" data-copy-target="pf-caption">Copy</button>
                </span>
              </label>
              <textarea id="pf-caption" style="min-height:100px" placeholder="${escapeHtml(draft.masterContent || 'Is platform ka alag caption likhein...')}">${escapeHtml(effectiveCaption)}</textarea>
            </div>

            <div class="field" style="margin-bottom:0">
              <label>
                <span>Separate Description / Show Notes / Video Info</span>
                <span class="row-wrap" style="gap:6px">
                  <span class="muted">${(ov.description || '').length}/${spec.maxDescriptionChars || spec.maxChars}</span>
                  <button type="button" class="copy-mini" data-copy-target="pf-description">Copy</button>
                </span>
              </label>
              <textarea id="pf-description" style="min-height:85px" placeholder="YouTube description, Pinterest pin SEO description, ya 10-slide breakdown...">${escapeHtml(ov.description || '')}</textarea>
            </div>
          </div>

          <div class="pf-section">
            <div class="pf-section-title">3. Hashtags, Pinned Comment, GEO &amp; CTA</div>

            <div class="field">
              <label>
                <span>Hashtags (${tagCount}/${spec.optimalHashtags || 0} optimal)</span>
                <span class="row-wrap" style="gap:6px">
                  <button type="button" class="copy-mini" id="pf-fill-tags">+ Niche Tags</button>
                  <button type="button" class="copy-mini" data-copy-target="pf-hashtags">Copy</button>
                </span>
              </label>
              <input type="text" id="pf-hashtags" value="${escapeHtml(effectiveHashtags)}" placeholder="#mindset #motivation #india..." />
            </div>

            <div class="field">
              <label>
                <span>Pinned / First Comment (30-min pin window reminder active)</span>
                <span class="row-wrap" style="gap:6px">
                  ${p === 'instagram' && draft.kitMeta?.igPinnedComments ? `
                    <button type="button" class="copy-mini pf-pin-preset" data-key="maxEngagementPoll">Poll</button>
                    <button type="button" class="copy-mini pf-pin-preset" data-key="saveTag">Save+Tag</button>
                    <button type="button" class="copy-mini pf-pin-preset" data-key="followCta">Follow</button>
                    <button type="button" class="copy-mini pf-pin-preset" data-key="storyHook">Story</button>
                  ` : ''}
                  <button type="button" class="copy-mini" data-copy-target="pf-pin">Copy</button>
                </span>
              </label>
              <textarea id="pf-pin" style="min-height:72px" placeholder="First comment jo post ke 30 min ke andar pin karna hai...">${escapeHtml(ov.pinnedComment || '')}</textarea>
            </div>

            <div class="row-wrap">
              <div class="field" style="flex:1 1 220px">
                <label>
                  <span>GEO / Location Line</span>
                  <span class="row-wrap" style="gap:6px">
                    <button type="button" class="copy-mini" id="pf-fill-geo">+ India GEO</button>
                    <button type="button" class="copy-mini" data-copy-target="pf-geo">Copy</button>
                  </span>
                </label>
                <input type="text" id="pf-geo" value="${escapeHtml(ov.geoTags || '')}" placeholder="Delhi • Mumbai • Bangalore..." />
              </div>
              <div class="field" style="flex:1 1 180px">
                <label>
                  <span>Call To Action (CTA)</span>
                  <button type="button" class="copy-mini" data-copy-target="pf-cta">Copy</button>
                </label>
                <input type="text" id="pf-cta" value="${escapeHtml(ov.cta || '')}" placeholder="Save & Follow @the.black.tear.boy" />
              </div>
            </div>

            <div class="row-wrap" style="margin-bottom:0">
              <div class="field" style="flex:1 1 200px;margin-bottom:0">
                <label>Alt Text / SEO Accessibility</label>
                <input type="text" id="pf-alt" value="${escapeHtml(ov.altText || '')}" placeholder="Image/Video description for accessibility & SEO" />
              </div>
              <div class="field" style="flex:1 1 200px;margin-bottom:0">
                <label>Platform Link URL</label>
                <input type="url" id="pf-link" value="${escapeHtml(ov.linkUrl || '')}" placeholder="${escapeHtml(draft.linkUrl || 'https://...')}" />
              </div>
            </div>
          </div>

          ${Array.isArray(spec.nativeFields) && spec.nativeFields.length > 0 ? `
            <div class="pf-section" style="margin-bottom:0">
              <div class="pf-section-title">4. ${escapeHtml(spec.name)} Native Platform Settings</div>
              <div class="native-fields-grid">
                ${spec.nativeFields.map((nf) => {
                  const val = settings[nf.key];
                  if (nf.type === 'select') {
                    return `
                      <div class="field" style="margin-bottom:6px">
                        <label>${escapeHtml(nf.label)}</label>
                        <select class="pf-native-field" data-nkey="${escapeHtml(nf.key)}" data-ntype="select">
                          ${(nf.options || []).map((opt) => `<option value="${escapeHtml(opt)}" ${String(val) === String(opt) ? 'selected' : ''}>${escapeHtml(opt)}</option>`).join('')}
                        </select>
                      </div>
                    `;
                  }
                  if (nf.type === 'boolean') {
                    return `
                      <div class="field" style="margin-bottom:6px">
                        <label>${escapeHtml(nf.label)}</label>
                        <select class="pf-native-field" data-nkey="${escapeHtml(nf.key)}" data-ntype="boolean">
                          <option value="true" ${Boolean(val) ? 'selected' : ''}>${escapeHtml(nf.trueLabel || 'Yes')}</option>
                          <option value="false" ${!val ? 'selected' : ''}>${escapeHtml(nf.falseLabel || 'No')}</option>
                        </select>
                      </div>
                    `;
                  }
                  if (nf.type === 'textarea') {
                    return `
                      <div class="field" style="grid-column:1 / -1;margin-bottom:6px">
                        <label>${escapeHtml(nf.label)}</label>
                        <textarea class="pf-native-field" data-nkey="${escapeHtml(nf.key)}" data-ntype="text" style="min-height:66px" placeholder="${escapeHtml(nf.placeholder || '')}">${escapeHtml(val || '')}</textarea>
                      </div>
                    `;
                  }
                  return `
                    <div class="field" style="margin-bottom:6px">
                      <label>${escapeHtml(nf.label)}</label>
                      <input type="text" class="pf-native-field" data-nkey="${escapeHtml(nf.key)}" data-ntype="text" value="${escapeHtml(val || '')}" placeholder="${escapeHtml(nf.placeholder || '')}" />
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      `}
    `;

    container.querySelector('#btn-toggle-matrix-view').onclick = () => {
      draft.matrixView = !draft.matrixView;
      renderSeparatePlatformFields(container);
    };

    if (draft.matrixView) {
      container.querySelectorAll('.mtx-focus-btn').forEach((b) => {
        b.onclick = () => {
          draft.activeFieldPlatform = b.dataset.p;
          draft.previewPlatform = b.dataset.p;
          draft.matrixView = false;
          renderSeparatePlatformFields(container);
          renderLivePreview();
        };
      });
      container.querySelectorAll('.mtx-share-btn').forEach((b) => {
        b.onclick = async () => {
          const tp = b.dataset.p;
          const tch = channels.find((c) => c.platform === tp);
          const payload = buildSinglePlatformSharePayload(draft, tp, tch, attachedMedia, specs);
          if (!payload) return;
          await triggerPlatformShare(payload, showToast, preloadedMediaFiles);
        };
      });
      container.querySelectorAll('.mtx-copy-btn').forEach((b) => {
        b.onclick = () => {
          const prev = resolveClientPreview(draft, b.dataset.p, channels.find((c) => c.platform === b.dataset.p), attachedMedia, specs);
          copyToClipboard(prev?.text || '', `${b.dataset.p.toUpperCase()} Bundle`, showToast);
        };
      });
      return;
    }

    container.querySelectorAll('#pf-rail .pf-pill').forEach((btn) => {
      btn.onclick = () => {
        draft.activeFieldPlatform = btn.dataset.pf;
        draft.previewPlatform = btn.dataset.pf;
        renderSeparatePlatformFields(container);
        renderLivePreview();
      };
    });

    const bindVal = (id, key) => {
      const el = container.querySelector(`#${id}`);
      if (!el) return;
      el.oninput = () => {
        const cur = ensureOverride(p);
        cur[key] = el.value;
        renderLivePreview();
      };
    };

    bindVal('pf-handle', 'accountHandle');
    bindVal('pf-title', 'title');
    bindVal('pf-hook', 'hook');
    bindVal('pf-caption', 'content');
    bindVal('pf-description', 'description');
    bindVal('pf-hashtags', 'hashtags');
    bindVal('pf-pin', 'pinnedComment');
    bindVal('pf-geo', 'geoTags');
    bindVal('pf-cta', 'cta');
    bindVal('pf-alt', 'altText');
    bindVal('pf-link', 'linkUrl');

    container.querySelectorAll('.pf-native-field').forEach((el) => {
      const handler = () => {
        const cur = ensureOverride(p);
        const key = el.dataset.nkey;
        cur.settings[key] = el.dataset.ntype === 'boolean' ? (el.value === 'true') : el.value;
        renderLivePreview();
      };
      el.oninput = handler;
      el.onchange = handler;
    });

    container.querySelectorAll('.copy-mini[data-copy-target]').forEach((btn) => {
      btn.onclick = () => {
        const target = container.querySelector(`#${btn.dataset.copyTarget}`);
        copyToClipboard(target?.value || '', 'Field', showToast);
      };
    });

    container.querySelector('#pf-fill-tags')?.addEventListener('click', () => {
      const el = container.querySelector('#pf-hashtags');
      const cur = ensureOverride(p);
      const count = spec.optimalHashtags || 5;
      const tags = DEFAULT_IG_15_TAGS.split(' ').slice(0, count).join(' ');
      cur.hashtags = tags;
      if (el) el.value = tags;
      renderLivePreview();
      showToast(`${count} niche hashtags inserted!`, 'ok');
    });

    container.querySelector('#pf-fill-geo')?.addEventListener('click', () => {
      const el = container.querySelector('#pf-geo');
      const cur = ensureOverride(p);
      cur.geoTags = DEFAULT_GEO_LINE;
      if (el) el.value = DEFAULT_GEO_LINE;
      renderLivePreview();
      showToast('India 7-city GEO line inserted!', 'ok');
    });

    container.querySelectorAll('.pf-ig-style').forEach((btn) => {
      btn.onclick = () => {
        const text = draft.kitMeta?.igVariants?.[btn.dataset.style];
        if (!text) return;
        ensureOverride('instagram').content = text;
        container.querySelector('#pf-caption').value = text;
        renderLivePreview();
        showToast('Instagram caption variant applied!', 'ok');
      };
    });

    container.querySelectorAll('.pf-li-style').forEach((btn) => {
      btn.onclick = () => {
        const text = draft.kitMeta?.liVariants?.[btn.dataset.style];
        if (!text) return;
        ensureOverride('linkedin').content = text;
        container.querySelector('#pf-caption').value = text;
        renderLivePreview();
        showToast('LinkedIn tone variant applied!', 'ok');
      };
    });

    container.querySelectorAll('.pf-pin-preset').forEach((btn) => {
      btn.onclick = () => {
        const text = draft.kitMeta?.igPinnedComments?.[btn.dataset.key];
        if (!text) return;
        ensureOverride('instagram').pinnedComment = text;
        container.querySelector('#pf-pin').value = text;
        renderLivePreview();
        showToast('Pinned comment preset applied!', 'ok');
      };
    });

    container.querySelector('#pf-share-now-btn').onclick = async () => {
      const payload = buildSinglePlatformSharePayload(draft, p, ch, attachedMedia, specs);
      if (!payload) return;
      await triggerPlatformShare(payload, showToast, preloadedMediaFiles);
    };

    container.querySelector('#pf-copy-bundle').onclick = () => {
      const prev = resolveClientPreview(draft, p, ch, attachedMedia, specs);
      const full = [
        prev?.title ? `TITLE: ${prev.title}` : '',
        prev?.text || '',
        prev?.pinnedComment ? `\nPINNED COMMENT:\n${prev.pinnedComment}` : '',
      ].filter(Boolean).join('\n\n');
      copyToClipboard(full, `${spec.name || p} Complete Bundle`, showToast);
    };

    container.querySelector('#pf-reset-btn').onclick = () => {
      delete draft.platformOverrides[p];
      renderSeparatePlatformFields(container);
      renderLivePreview();
      showToast(`${spec.name || p} fields reset to Master.`, 'ok');
    };
  }

  function renderMasterAndMediaTab(container) {
    container.innerHTML = `
      <div class="field">
        <label>Post Format</label>
        <div class="seg-group" id="compose-type-group">
          ${CONTENT_TYPES.map(([k, label]) => `
            <button type="button" class="seg-btn ${draft.contentType === k ? 'active' : ''}" data-ctype="${k}">${label}</button>
          `).join('')}
        </div>
      </div>

      <div class="field">
        <label>
          <span>Master Title ${draft.targetPlatforms.includes('youtube') ? '(YouTube ke liye zaroori)' : '(Optional)'}</span>
          <span class="muted" id="title-char-count">${(draft.title || '').length}/100</span>
        </label>
        <input type="text" id="cmp-title" value="${escapeHtml(draft.title || '')}" placeholder="Hook ya YouTube video title..." maxlength="150" />
      </div>

      <div class="field">
        <label>
          <span>Master Caption / Post Text</span>
          <span class="muted" id="master-char-count">${(draft.masterContent || '').length} chars</span>
        </label>
        <textarea id="cmp-content" placeholder="Master text — agar kisi platform ka separate caption blank hai toh yeh text use hoga.">${escapeHtml(draft.masterContent || '')}</textarea>
      </div>

      <div class="row-wrap" style="align-items:flex-start">
        <div class="field" style="flex:1 1 220px">
          <label>Master Hashtags</label>
          <input type="text" id="cmp-hashtags" value="${escapeHtml(draft.hashtags || '')}" placeholder="#mindset #motivation #india" />
        </div>
        <div class="field" style="flex:1 1 200px">
          <label>Master Link URL (Optional)</label>
          <input type="url" id="cmp-link" value="${escapeHtml(draft.linkUrl || '')}" placeholder="https://..." />
        </div>
      </div>

      <div class="field" style="margin-bottom:6px">
        <label>
          <span>Photo, 10-Slide Carousel Images ya Reel/Video Upload Karein</span>
          <button type="button" class="btn btn-ghost btn-sm" id="btn-pick-from-lib" style="padding:2px 8px">Pick from Library</button>
        </label>
        <div class="dropzone" id="compose-dropzone">
          <div style="font-weight:600;font-size:0.86rem">Phone Gallery se Photo / Video Select Karein</div>
          <div class="muted" style="font-size:0.76rem;margin-top:3px">Tap to browse or drag &amp; drop (JPG, PNG, WEBP, MP4, MOV)</div>
          <input type="file" id="compose-file-input" multiple accept="image/*,video/*" hidden />
          <div class="progress-track hidden" id="upload-progress-track"><div class="progress-fill" id="upload-progress-fill"></div></div>
        </div>
        <div id="attached-media-strip" class="attached-strip"></div>
      </div>
    `;

    renderAttachedStrip(container);

    container.querySelectorAll('#compose-type-group .seg-btn').forEach((btn) => {
      btn.onclick = () => {
        draft.contentType = btn.dataset.ctype;
        renderMasterAndMediaTab(container);
        renderLivePreview();
      };
    });

    const titleInput = container.querySelector('#cmp-title');
    const contentInput = container.querySelector('#cmp-content');
    const hashInput = container.querySelector('#cmp-hashtags');
    const linkInput = container.querySelector('#cmp-link');

    titleInput.oninput = () => {
      draft.title = titleInput.value;
      container.querySelector('#title-char-count').textContent = `${draft.title.length}/100`;
      renderLivePreview();
    };
    contentInput.oninput = () => {
      draft.masterContent = contentInput.value;
      container.querySelector('#master-char-count').textContent = `${draft.masterContent.length} chars`;
      renderLivePreview();
    };
    hashInput.oninput = () => {
      draft.hashtags = hashInput.value;
      renderLivePreview();
    };
    linkInput.oninput = () => {
      draft.linkUrl = linkInput.value;
      renderLivePreview();
    };

    const dropzone = container.querySelector('#compose-dropzone');
    const fileInput = container.querySelector('#compose-file-input');
    dropzone.onclick = () => fileInput.click();
    dropzone.ondragover = (e) => {
      e.preventDefault();
      dropzone.classList.add('dragover');
    };
    dropzone.ondragleave = () => dropzone.classList.remove('dragover');
    dropzone.ondrop = async (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
      if (e.dataTransfer?.files?.length) {
        await handleUploadBatch(Array.from(e.dataTransfer.files));
      }
    };
    fileInput.onchange = async () => {
      if (fileInput.files?.length) {
        await handleUploadBatch(Array.from(fileInput.files));
        fileInput.value = '';
      }
    };

    container.querySelector('#btn-pick-from-lib').onclick = openLibraryPicker;
  }

  function openLibraryPicker() {
    const items = state.media || [];
    openModal(`
      <div class="card-head">
        <h3 class="card-title">Pick Media from Library</h3>
        <button class="btn btn-ghost btn-sm" id="lib-pick-close">Close</button>
      </div>
      ${items.length === 0 ? `<div class="muted">Library abhi khali hai.</div>` : `
        <div class="media-grid">
          ${items.map((m) => {
            const added = draft.mediaIds.includes(m.id);
            return `
              <div class="card" style="padding:8px;background:var(--bg)">
                <div class="media-thumb-box" style="height:95px;border-radius:6px;overflow:hidden;margin-bottom:6px">
                  ${m.mediaKind === 'video' ? `<video src="${escapeHtml(m.url)}"></video>` : `<img src="${escapeHtml(m.url)}" alt="" />`}
                </div>
                <div style="font-size:0.74rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(m.originalName)}</div>
                <div class="muted" style="font-size:0.68rem;margin-bottom:6px">${escapeHtml(formatBytes(m.sizeBytes))}</div>
                <button type="button" class="btn btn-sm full-width ${added ? 'btn-success' : 'btn-primary'} pick-lib-btn" data-id="${escapeHtml(m.id)}">
                  ${added ? 'Attached' : 'Attach'}
                </button>
              </div>
            `;
          }).join('')}
        </div>
      `}
    `);
    document.getElementById('lib-pick-close').onclick = closeModal;
    document.querySelectorAll('.pick-lib-btn').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.id;
        if (!draft.mediaIds.includes(id)) draft.mediaIds.push(id);
        closeModal();
        renderComposeView(ctx);
      };
    });
  }

  function renderCarouselAndThumbTab(container) {
    const slides = draft.kitMeta?.carouselSlides || [];
    const thumb = draft.kitMeta?.thumbnailSpec || {
      ratio: '9:16',
      theme: 'Dark Fire',
      headline: (draft.title || 'SILENT DISCIPLINE').toUpperCase(),
      subline: 'JO KOI NAHI BATATA ⚡',
      footerWatermark: '@the.black.tear.boy',
    };

    if (slides.length === 0) {
      container.innerHTML = `
        <div class="alert-item warn" style="margin-bottom:10px">
          Upar <strong>Auto-Fill All 15 Platforms</strong> dabayein — aapka signature 10-Slide Carousel (Hook &rarr; Truth &rarr; Value &rarr; Quote &rarr; Deep dive &rarr; Pillars &rarr; Wake-up &rarr; Hindi wisdom &rarr; Harsh truth &rarr; CTA) aur 9:16 Thumbnail turant ban jayega!
        </div>
      `;
      return;
    }

    const themeCls = thumb.theme === 'Gold Minimal' ? 'thumb-gold' : (thumb.theme === 'Neon Purple' ? 'thumb-purple' : 'thumb-fire');

    container.innerHTML = `
      <div class="row-wrap" style="justify-content:space-between;margin-bottom:12px">
        <span class="badge info">10-Slide Signature Carousel + 9:16 Thumbnail (${escapeHtml(thumb.footerWatermark)})</span>
        <button type="button" class="btn btn-primary btn-sm" id="btn-copy-all-slides">Copy All 10 Slides</button>
      </div>

      <div class="carousel-thumb-split">
        <div class="slides-stack">
          ${slides.map((s) => `
            <div class="slide-card">
              <div class="row-wrap" style="justify-content:space-between;margin-bottom:4px">
                <span class="badge">Slide ${s.slide}: ${escapeHtml(s.role)}</span>
                <button type="button" class="copy-mini copy-slide-btn" data-s="${s.slide}">Copy</button>
              </div>
              <div style="font-weight:700;font-size:0.88rem">${escapeHtml(s.headline)}</div>
              <div class="muted" style="font-size:0.78rem;white-space:pre-wrap;margin-top:3px">${escapeHtml(s.body)}</div>
              <div style="text-align:right;font-size:0.68rem;color:var(--accent-glow);margin-top:4px">${escapeHtml(s.watermark)}</div>
            </div>
          `).join('')}
        </div>

        <div class="thumb-9-16-preview ${themeCls}">
          <div class="thumb-badge">9:16 REEL COVER &middot; ${escapeHtml(thumb.theme)}</div>
          <div class="thumb-center">
            <div class="thumb-headline">${escapeHtml(thumb.headline)}</div>
            <div class="thumb-sub">${escapeHtml(thumb.subline)}</div>
          </div>
          <div class="thumb-footer">${escapeHtml(thumb.footerWatermark)}</div>
        </div>
      </div>
    `;

    container.querySelector('#btn-copy-all-slides').onclick = () => {
      const full = slides.map((s) => `Slide ${s.slide} (${s.role})\n${s.headline}\n${s.body}\nWatermark: ${s.watermark}`).join('\n\n---\n\n');
      copyToClipboard(full, 'All 10 Slides', showToast);
    };
    container.querySelectorAll('.copy-slide-btn').forEach((btn) => {
      btn.onclick = () => {
        const s = slides.find((x) => String(x.slide) === btn.dataset.s);
        if (s) copyToClipboard(`${s.headline}\n\n${s.body}\n\n${s.watermark}`, `Slide ${s.slide}`, showToast);
      };
    });
  }

  function renderVariantsAndPinsTab(container) {
    const meta = draft.kitMeta;
    if (!meta?.igVariants) {
      container.innerHTML = `
        <div class="alert-item warn">
          Pehle upar <strong>Auto-Fill All 15 Platforms</strong> dabayein — aapko Instagram ke 3 Captions + 4 Pinned Comments aur LinkedIn ke 2 Captions + 2 Pinned Comments mil jayenge!
        </div>
      `;
      return;
    }

    const igCapCards = [
      ['Viral Hook Caption', meta.igVariants.viralHook],
      ['Emotional Hook Caption', meta.igVariants.emotionalHook],
      ['Short Punchy Caption', meta.igVariants.shortPunchy],
    ];
    const igPinCards = [
      ['IG Pin 1: Max Engagement Poll', meta.igPinnedComments?.maxEngagementPoll],
      ['IG Pin 2: Save + Tag', meta.igPinnedComments?.saveTag],
      ['IG Pin 3: Follow CTA', meta.igPinnedComments?.followCta],
      ['IG Pin 4: Story Hook', meta.igPinnedComments?.storyHook],
    ];
    const liCapCards = [
      ['LinkedIn 1: Thought Leadership', meta.liVariants?.thoughtLeadership],
      ['LinkedIn 2: Short & Sharp', meta.liVariants?.shortSharp],
    ];
    const liPinCards = [
      ['LinkedIn Pin 1: Poll', meta.liPinnedComments?.poll],
      ['LinkedIn Pin 2: Value CTA', meta.liPinnedComments?.valueCta],
    ];

    container.innerHTML = `
      <div class="alert-item ok" style="margin-bottom:12px">
        <strong>30-Minute Pin Window Rule:</strong> Post publish karne ke first 30 mins mein neeche se koi bhi Pinned Comment copy karke pin kar dein!
      </div>

      <h4 style="margin:0 0 8px">Instagram Captions (3 Signature Variants)</h4>
      <div class="variant-stack">
        ${igCapCards.map(([label, text]) => `
          <div class="variant-card">
            <div class="row-wrap" style="justify-content:space-between;margin-bottom:6px">
              <strong>${escapeHtml(label)}</strong>
              <div class="row-wrap">
                <button type="button" class="btn btn-sm var-apply-btn" data-p="instagram" data-field="content" data-text="${escapeHtml(text)}">Use on IG</button>
                <button type="button" class="btn btn-ghost btn-sm var-copy-btn" data-text="${escapeHtml(text)}">Copy</button>
              </div>
            </div>
            <div class="muted" style="white-space:pre-wrap;font-size:0.8rem">${escapeHtml(text)}</div>
          </div>
        `).join('')}
      </div>

      <h4 style="margin:14px 0 8px">Instagram Pinned Comments (4 Variants + GEO + 10 Tags)</h4>
      <div class="variant-stack">
        ${igPinCards.map(([label, text]) => `
          <div class="variant-card">
            <div class="row-wrap" style="justify-content:space-between;margin-bottom:6px">
              <strong>${escapeHtml(label)}</strong>
              <div class="row-wrap">
                <button type="button" class="btn btn-sm var-apply-btn" data-p="instagram" data-field="pinnedComment" data-text="${escapeHtml(text)}">Set IG Pin</button>
                <button type="button" class="btn btn-ghost btn-sm var-copy-btn" data-text="${escapeHtml(text)}">Copy</button>
              </div>
            </div>
            <div class="muted" style="white-space:pre-wrap;font-size:0.8rem">${escapeHtml(text)}</div>
          </div>
        `).join('')}
      </div>

      <h4 style="margin:14px 0 8px">LinkedIn Captions &amp; Pinned Comments</h4>
      <div class="variant-stack">
        ${liCapCards.map(([label, text]) => `
          <div class="variant-card">
            <div class="row-wrap" style="justify-content:space-between;margin-bottom:6px">
              <strong>${escapeHtml(label)}</strong>
              <div class="row-wrap">
                <button type="button" class="btn btn-sm var-apply-btn" data-p="linkedin" data-field="content" data-text="${escapeHtml(text)}">Use on LinkedIn</button>
                <button type="button" class="btn btn-ghost btn-sm var-copy-btn" data-text="${escapeHtml(text)}">Copy</button>
              </div>
            </div>
            <div class="muted" style="white-space:pre-wrap;font-size:0.8rem">${escapeHtml(text)}</div>
          </div>
        `).join('')}
        ${liPinCards.map(([label, text]) => `
          <div class="variant-card">
            <div class="row-wrap" style="justify-content:space-between;margin-bottom:6px">
              <strong>${escapeHtml(label)}</strong>
              <div class="row-wrap">
                <button type="button" class="btn btn-sm var-apply-btn" data-p="linkedin" data-field="pinnedComment" data-text="${escapeHtml(text)}">Set LI Pin</button>
                <button type="button" class="btn btn-ghost btn-sm var-copy-btn" data-text="${escapeHtml(text)}">Copy</button>
              </div>
            </div>
            <div class="muted" style="white-space:pre-wrap;font-size:0.8rem">${escapeHtml(text)}</div>
          </div>
        `).join('')}
      </div>
    `;

    container.querySelectorAll('.var-copy-btn').forEach((b) => {
      b.onclick = () => copyToClipboard(b.dataset.text, 'Text', showToast);
    });
    container.querySelectorAll('.var-apply-btn').forEach((b) => {
      b.onclick = () => {
        ensureOverride(b.dataset.p)[b.dataset.field] = b.dataset.text;
        draft.activeFieldPlatform = b.dataset.p;
        draft.previewPlatform = b.dataset.p;
        renderLivePreview();
        showToast(`${b.dataset.p.toUpperCase()} ${b.dataset.field} updated!`, 'ok');
      };
    });
  }

  function renderAttachedStrip(container) {
    const strip = container.querySelector('#attached-media-strip');
    if (!strip) return;
    if (attachedMedia.length === 0) {
      strip.innerHTML = '';
      return;
    }

    strip.innerHTML = attachedMedia.map((m, idx) => `
      <div class="media-thumb-card">
        <div class="media-thumb-box">
          ${m.mediaKind === 'video' ? `<video src="${escapeHtml(m.url)}" muted></video>` : `<img src="${escapeHtml(m.url)}" alt="" />`}
          <span class="media-slide-badge">${m.mediaKind === 'video' ? 'Video' : `Slide ${idx + 1}`}</span>
        </div>
        <div class="media-thumb-actions">
          <button type="button" class="icon-mini-btn m-left" data-idx="${idx}" ${idx === 0 ? 'disabled' : ''}>&larr;</button>
          <button type="button" class="icon-mini-btn m-right" data-idx="${idx}" ${idx === attachedMedia.length - 1 ? 'disabled' : ''}>&rarr;</button>
          <button type="button" class="icon-mini-btn m-rem" data-idx="${idx}" style="color:#fca5a5">&times;</button>
        </div>
      </div>
    `).join('');

    strip.querySelectorAll('.m-left').forEach((b) => {
      b.onclick = () => {
        const i = Number(b.dataset.idx);
        [draft.mediaIds[i - 1], draft.mediaIds[i]] = [draft.mediaIds[i], draft.mediaIds[i - 1]];
        renderComposeView(ctx);
      };
    });
    strip.querySelectorAll('.m-right').forEach((b) => {
      b.onclick = () => {
        const i = Number(b.dataset.idx);
        [draft.mediaIds[i + 1], draft.mediaIds[i]] = [draft.mediaIds[i], draft.mediaIds[i + 1]];
        renderComposeView(ctx);
      };
    });
    strip.querySelectorAll('.m-rem').forEach((b) => {
      b.onclick = () => {
        const i = Number(b.dataset.idx);
        draft.mediaIds.splice(i, 1);
        renderComposeView(ctx);
      };
    });
  }

  async function handleUploadBatch(files) {
    const track = root.querySelector('#upload-progress-track') || root.querySelector('#quick-upload-track');
    const fill = root.querySelector('#upload-progress-fill') || root.querySelector('#quick-upload-fill');
    track?.classList.remove('hidden');
    try {
      for (const file of files) {
        if (fill) fill.style.width = '10%';
        const uploaded = await uploadMediaFile(file, (pct) => {
          if (fill) fill.style.width = `${pct}%`;
        });
        draft.mediaIds.push(uploaded.id);
      }
      await refreshAll();
      const latestMedia = draft.mediaIds.map((id) => state.media.find((m) => m.id === id)).filter(Boolean);
      const vids = latestMedia.filter((m) => m.mediaKind === 'video');
      const imgs = latestMedia.filter((m) => m.mediaKind === 'image');
      if (vids.length > 0 && draft.contentType === 'text') draft.contentType = 'short_video';
      else if (imgs.length > 1 && (draft.contentType === 'text' || draft.contentType === 'image')) draft.contentType = 'carousel';
      else if (imgs.length === 1 && draft.contentType === 'text') draft.contentType = 'image';

      renderComposeView(ctx);
      showToast(`${files.length} file(s) attached!`, 'ok');
    } catch (err) {
      showToast(err.message, 'err');
    } finally {
      track?.classList.add('hidden');
      if (fill) fill.style.width = '0%';
    }
  }

  function renderLivePreview() {
    const tabsEl = root.querySelector('#preview-tabs');
    const previewEl = root.querySelector('#live-preview-container');
    const summaryEl = root.querySelector('#validation-summary');

    const tabPlatforms = draft.targetPlatforms.length > 0 ? draft.targetPlatforms : channels.map((c) => c.platform);
    if (!tabPlatforms.includes(draft.previewPlatform)) draft.previewPlatform = tabPlatforms[0];

    tabsEl.innerHTML = tabPlatforms.map((p) => `
      <button type="button" class="seg-btn ${draft.previewPlatform === p ? 'active' : ''}" data-preview-p="${escapeHtml(p)}">
        ${escapeHtml(specs[p]?.shortName || p.toUpperCase())}
      </button>
    `).join('');

    tabsEl.querySelectorAll('.seg-btn').forEach((b) => {
      b.onclick = () => {
        draft.previewPlatform = b.dataset.previewP;
        draft.activeFieldPlatform = b.dataset.previewP;
        renderLivePreview();
        if (draft.studioSubTab === 'fields' && !draft.matrixView) {
          renderSubTabContent();
        }
      };
    });

    const p = draft.previewPlatform;
    const ch = channels.find((c) => c.platform === p);
    const preview = resolveClientPreview(draft, p, ch, attachedMedia, specs);

    if (preview) {
      const charRatio = `${preview.text.length}/${preview.maxChars}`;
      const mediaHtml = preview.videos.length > 0
        ? `<div class="preview-media-frame"><video src="${escapeHtml(preview.videos[0].url)}" controls></video></div>`
        : preview.images.length > 0
          ? `<div class="preview-media-frame">
              <img src="${escapeHtml(preview.images[0].url)}" alt="Preview" />
              ${preview.images.length > 1 ? `<div style="padding:6px 10px;font-size:0.74rem;background:var(--surface-2)">Carousel: ${preview.images.length} slides attached</div>` : ''}
            </div>`
          : '';

      const handleLabel = draft.platformOverrides?.[p]?.accountHandle || ch?.handle || preview.spec.defaultHandle || preview.spec.name;
      previewEl.innerHTML = `
        <div class="preview-box">
          <div class="preview-header">
            <div class="preview-avatar" style="background:var(--surface-3)">${renderPlatformIcon(p)}</div>
            <div style="flex:1;min-width:0">
              <div style="font-weight:700;font-size:0.86rem">${escapeHtml(handleLabel)}</div>
              <div class="muted" style="font-size:0.72rem">${escapeHtml(preview.spec.name)} &middot; ${escapeHtml(charRatio)} chars</div>
            </div>
            <span class="badge ${preview.ok ? 'ok' : 'err'}">${preview.ok ? 'Ready' : 'Fix Needed'}</span>
          </div>
          ${preview.title ? `<div style="font-weight:700;margin-bottom:6px;font-size:0.92rem">${escapeHtml(preview.title)}</div>` : ''}
          <div class="preview-text">${escapeHtml(preview.text || 'Auto-Fill dabayein ya caption likhein — preview yahan dikhega.')}</div>
          ${preview.linkUrl ? `<div style="font-size:0.78rem;color:#7dd3fc">${escapeHtml(preview.linkUrl)}</div>` : ''}
          ${mediaHtml}
          ${preview.pinnedComment ? `
            <div class="preview-pin-box">
              <small>PINNED COMMENT (30-Min Window):</small>
              <div style="white-space:pre-wrap;font-size:0.76rem;margin-top:3px">${escapeHtml(preview.pinnedComment)}</div>
            </div>
          ` : ''}
        </div>
      `;
    }

    const checks = draft.targetPlatforms.map((tp) => {
      const tch = channels.find((c) => c.platform === tp);
      return resolveClientPreview(draft, tp, tch, attachedMedia, specs);
    }).filter(Boolean);

    const allErrors = checks.flatMap((c) => c.errors);
    const allWarnings = checks.flatMap((c) => c.warnings);

    if (checks.length === 0) {
      summaryEl.innerHTML = `<div class="alert-item warn">Kam se kam 1 app select karein.</div>`;
    } else if (allErrors.length === 0 && allWarnings.length === 0) {
      summaryEl.innerHTML = `<div class="alert-item ok">Sab ${checks.length} selected apps launch hone ke liye ready hain!</div>`;
    } else {
      summaryEl.innerHTML = [
        ...allErrors.slice(0, 5).map((e) => `<div class="alert-item err">${escapeHtml(e)}</div>`),
        ...allWarnings.slice(0, 4).map((w) => `<div class="alert-item warn">${escapeHtml(w)}</div>`),
        allErrors.length > 5 ? `<div class="alert-item err">+ ${allErrors.length - 5} more media/title items needed for video/image platforms.</div>` : '',
      ].join('');
    }
  }

  // Top AI Kit & Voice actions
  root.querySelector('#cmp-voice-btn').onclick = () => openVoiceAssistantModal(ctx);

  const quickMediaInput = root.querySelector('#quick-media-input');
  if (quickMediaInput) {
    quickMediaInput.onchange = async () => {
      if (quickMediaInput.files?.length) {
        await handleUploadBatch(Array.from(quickMediaInput.files));
        quickMediaInput.value = '';
      }
    };
  }
  const quickLibBtn = root.querySelector('#quick-lib-btn');
  if (quickLibBtn) quickLibBtn.onclick = openLibraryPicker;

  root.querySelector('#cmp-ai-generate-btn').onclick = async () => {
    const topic = root.querySelector('#cmp-ai-topic').value.trim() || 'Silent Discipline aur Consistency';
    const theme = root.querySelector('#cmp-ai-theme').value;
    const btn = root.querySelector('#cmp-ai-generate-btn');
    btn.disabled = true;
    try {
      const res = await apiRequest('/api/voice/generate-kit', {
        method: 'POST',
        body: { topic, contentType: draft.contentType || 'carousel', theme },
      });
      applyGeneratedKitToDraft(state, res.kit);
      renderComposeView(ctx);
      showToast(`15 platforms ke separate fields ready ho gaye: "${res.kit.topic}"`, 'ok');
    } catch (err) {
      showToast(err.message, 'err');
    } finally {
      btn.disabled = false;
    }
  };

  root.querySelector('#btn-copy-preview').onclick = () => {
    const p = draft.previewPlatform;
    const ch = channels.find((c) => c.platform === p);
    const prev = resolveClientPreview(draft, p, ch, attachedMedia, specs);
    copyToClipboard(prev?.text || '', `${specs[p]?.name || p} Preview`, showToast);
  };

  // Step 1 category & platform picker bindings
  root.querySelectorAll('#cmp-cat-filters .seg-btn').forEach((btn) => {
    btn.onclick = () => {
      draft.categoryFilter = btn.dataset.cat;
      renderComposeView(ctx);
    };
  });

  root.querySelector('#btn-select-all-15').onclick = async () => {
    const disabled = channels.filter((c) => !c.installed || !c.enabled);
    if (disabled.length > 0) {
      await Promise.all(
        disabled.map((c) => apiRequest(`/api/channels/${c.platform}`, { method: 'PATCH', body: { installed: true, enabled: true } }))
      );
      await refreshAll();
    }
    draft.targetPlatforms = (state.channels || []).map((c) => c.platform);
    renderComposeView(ctx);
  };

  root.querySelector('#btn-select-shortpack').onclick = () => {
    draft.targetPlatforms = [...SHORT_VIDEO_PACK];
    draft.activeFieldPlatform = 'tiktok';
    draft.previewPlatform = 'tiktok';
    draft.contentType = 'short_video';
    renderComposeView(ctx);
    showToast('Short Video Pack selected (IG, TikTok, YT, Snap, FB)', 'ok');
  };

  root.querySelector('#btn-select-clear').onclick = () => {
    draft.targetPlatforms = [];
    renderComposeView(ctx);
  };

  root.querySelectorAll('#compose-platform-picker .plat-chip').forEach((chip) => {
    chip.onclick = async () => {
      const p = chip.dataset.platform;
      const ch = channels.find((c) => c.platform === p);
      if (!ch?.installed || !ch?.enabled) {
        try {
          await apiRequest(`/api/channels/${p}`, { method: 'PATCH', body: { installed: true, enabled: true } });
          await refreshAll();
          if (!draft.targetPlatforms.includes(p)) draft.targetPlatforms.push(p);
          draft.activeFieldPlatform = p;
          draft.previewPlatform = p;
          renderComposeView(ctx);
          showToast(`${ch.displayName} enabled & selected!`, 'ok');
        } catch (err) {
          showToast(err.message, 'err');
        }
        return;
      }

      if (draft.targetPlatforms.includes(p)) {
        draft.targetPlatforms = draft.targetPlatforms.filter((x) => x !== p);
      } else {
        draft.targetPlatforms.push(p);
        draft.activeFieldPlatform = p;
        draft.previewPlatform = p;
      }
      renderComposeView(ctx);
    };
  });

  // Subtab & Template bindings
  root.querySelectorAll('#studio-subtabs .seg-btn').forEach((btn) => {
    btn.onclick = () => {
      draft.studioSubTab = btn.dataset.subtab;
      renderComposeView(ctx);
    };
  });

  root.querySelector('#compose-template-select').onchange = (e) => {
    const tpl = (state.templates || []).find((t) => t.id === e.target.value);
    if (!tpl) return;
    draft.masterContent = tpl.content;
    draft.hashtags = tpl.hashtags || '';
    if (tpl.defaultContentType) draft.contentType = tpl.defaultContentType;
    renderComposeView(ctx);
    showToast(`Template "${tpl.name}" loaded.`, 'ok');
  };

  // Step 3 Schedule & Publish
  root.querySelector('#btn-toggle-sched').onclick = () => {
    draft.scheduleOpen = !draft.scheduleOpen;
    renderComposeView(ctx);
  };

  const schedInput = root.querySelector('#cmp-sched-at');
  const schedMode = root.querySelector('#cmp-sched-mode');
  if (schedInput) schedInput.onchange = () => { draft.scheduledAtLocal = schedInput.value; };
  if (schedMode) schedMode.onchange = () => { draft.scheduleMode = schedMode.value; };

  root.querySelector('#btn-save-draft').onclick = () => submitPost('draft');
  root.querySelector('#btn-publish-now').onclick = () => submitPost('publish_now');
  root.querySelector('#btn-schedule-post').onclick = () => submitPost('schedule');

  root.querySelector('#btn-save-template').onclick = () => {
    openModal(`
      <div class="card-head">
        <h3 class="card-title">Save as Template</h3>
        <button class="btn btn-ghost btn-sm" id="tpl-modal-close">Close</button>
      </div>
      <form id="quick-tpl-form">
        <div class="field">
          <label>Template Name</label>
          <input type="text" id="quick-tpl-name" placeholder="e.g. Daily Reel Caption" required />
        </div>
        <div class="row-wrap" style="justify-content:flex-end">
          <button type="submit" class="btn btn-primary">Save Template</button>
        </div>
      </form>
    `);
    document.getElementById('tpl-modal-close').onclick = closeModal;
    document.getElementById('quick-tpl-form').onsubmit = async (e) => {
      e.preventDefault();
      try {
        await apiRequest('/api/templates', {
          method: 'POST',
          body: {
            name: document.getElementById('quick-tpl-name').value,
            content: draft.masterContent || ' ',
            hashtags: draft.hashtags || '',
            defaultContentType: draft.contentType,
          },
        });
        closeModal();
        await refreshAll();
        renderComposeView(ctx);
        showToast('Template saved!', 'ok');
      } catch (err) {
        showToast(err.message, 'err');
      }
    };
  };

  async function submitPost(action) {
    if (action !== 'draft' && draft.targetPlatforms.length === 0) {
      showToast('Kam se kam ek app select karein.', 'err');
      return;
    }

    let scheduledAtIso = null;
    if (action === 'schedule') {
      if (!draft.scheduledAtLocal) {
        showToast('Schedule date aur time select karein.', 'err');
        return;
      }
      scheduledAtIso = new Date(draft.scheduledAtLocal).toISOString();
    }

    const pubBtn = root.querySelector('#btn-publish-now');
    pubBtn.disabled = true;

    try {
      const outcome = await apiRequest('/api/posts', {
        method: 'POST',
        body: {
          action,
          title: draft.title,
          masterContent: draft.masterContent,
          hashtags: draft.hashtags,
          contentType: draft.contentType,
          mediaIds: draft.mediaIds,
          linkUrl: draft.linkUrl,
          platformOverrides: draft.platformOverrides,
          targetPlatforms: draft.targetPlatforms,
          scheduleMode: draft.scheduleMode || 'local',
          scheduledAt: scheduledAtIso,
        },
      });

      await refreshAll();

      if (action === 'publish_now' || (action === 'schedule' && draft.scheduleMode === 'provider')) {
        openLaunchDeckModal(outcome);
      } else if (action === 'schedule') {
        showToast('Post schedule ho gaya!', 'ok');
        switchTab('schedule');
      } else {
        showToast('Draft save ho gaya!', 'ok');
        switchTab('schedule');
      }
    } catch (err) {
      showToast(err.message, 'err');
    } finally {
      pubBtn.disabled = false;
    }
  }
}
