import { apiRequest } from './api.js';
import { escapeHtml } from './platforms.js';
import { cleanupHomeView, renderHomeView } from './views/home.js';
import { renderComposeView } from './views/compose.js';
import { renderChannelsView } from './views/channels.js';
import { renderMemoriesView } from './views/memories.js';
import { renderScheduleView } from './views/schedule.js';
import { renderLibraryView } from './views/library.js';
import { renderSettingsView } from './views/settings.js';
import { showLaunchDeckModal } from './views/launchdeck.js';
import { initVoiceFab, openVoiceAssistantModal } from './voice-ui.js';

const TAB_META = {
  home: ['OmniPost Home', '15 Apps &middot; Separate Captions &amp; #Tags'],
  compose: ['Create & Share Studio', 'Har platform ka Caption, Hook, Description &amp; #Tags alag-alag'],
  channels: ['Your 15 Social Apps', 'Handles, engagement scores &amp; Auto-Post setup'],
  memories: ['Memory Vault & AI', '100% private on-phone memories for Voice AI'],
  schedule: ['Queue & History', 'Scheduled posts, Launch Decks aur pin reminders'],
  library: ['Media & Templates', 'Saved photos/videos aur Hinglish templates'],
  settings: ['App Settings', 'Theme, Local Voice AI, WhatsApp aur PIN lock'],
};

const state = {
  activeTab: 'home',
  channels: [],
  media: [],
  posts: [],
  templates: [],
  memories: [],
  settings: {},
  platformSpecs: {},
  platformCategories: {},
  homeCategoryFilter: 'all',
  voiceChatHistory: [],
  manualPinTimerEndsAt: null,
  composerDraft: {
    _targetsInitialized: false,
    title: '',
    masterContent: '',
    hashtags: '',
    contentType: 'carousel',
    mediaIds: [],
    linkUrl: '',
    platformOverrides: {},
    targetPlatforms: [],
    activeFieldPlatform: 'instagram',
    previewPlatform: 'instagram',
    studioSubTab: 'fields',
    categoryFilter: 'all',
    matrixView: false,
    kitMeta: null,
    scheduleMode: 'local',
    scheduledAtLocal: '',
    overridesOpen: false,
    scheduleOpen: false,
  },
};

function showToast(message, type = 'ok') {
  const root = document.getElementById('toast-root');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => el.remove(), 4000);
}

function openModal(html) {
  const modal = document.getElementById('modal-root');
  modal.innerHTML = `<div class="modal-card">${html}</div>`;
  modal.classList.remove('hidden');
  modal.onclick = (e) => {
    if (e.target === modal) closeModal();
  };
}

function closeModal() {
  const modal = document.getElementById('modal-root');
  modal.classList.add('hidden');
  modal.innerHTML = '';
}

function openConfirm({ title, message, confirmLabel = 'Confirm', danger = false, onConfirm }) {
  openModal(`
    <h3 class="card-title" style="margin-bottom:8px">${escapeHtml(title)}</h3>
    <p class="muted" style="margin:0 0 16px">${escapeHtml(message)}</p>
    <div class="row-wrap" style="justify-content:flex-end">
      <button type="button" class="btn btn-ghost" id="confirm-cancel-btn">Cancel</button>
      <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="confirm-ok-btn">${escapeHtml(confirmLabel)}</button>
    </div>
  `);
  document.getElementById('confirm-cancel-btn').onclick = closeModal;
  document.getElementById('confirm-ok-btn').onclick = async () => {
    closeModal();
    await onConfirm();
  };
}

function loadDraftIntoComposer(patch) {
  Object.assign(state.composerDraft, {
    ...patch,
    _targetsInitialized: true,
  });
}

function normalizeTheme(themeName) {
  if (themeName === 'light' || themeName === 'dark_fire' || themeName === 'gold_minimal' || themeName === 'midnight') {
    return themeName;
  }
  return 'midnight';
}

function applyTheme(themeName = 'midnight', persist = true) {
  const valid = normalizeTheme(themeName);
  document.body.dataset.theme = valid;
  const bg = valid === 'light' ? '#f1f5f9' : (valid === 'dark_fire' ? '#11070a' : (valid === 'gold_minimal' ? '#0b0a08' : '#0b1120'));
  const fg = valid === 'light' ? '#0f172a' : '#f8fafc';
  document.documentElement.style.background = bg;
  document.documentElement.style.color = fg;
  document.body.style.background = bg;
  document.body.style.color = fg;

  if (state.settings) state.settings.uiTheme = valid;
  try {
    localStorage.setItem('omnipost_ui_theme', valid);
  } catch {
    // Ignore storage errors
  }
  if (persist) {
    apiRequest('/api/settings', { method: 'PUT', body: { uiTheme: valid } }).catch(() => {});
  }
}

function updateTopBadges() {
  const totalCount = state.channels.length || 15;
  const readyCount = state.channels.filter((c) => c.installed && c.enabled).length;
  const memCount = (state.memories || []).filter((m) => m.active).length;

  const mobApps = document.getElementById('mob-apps-label');
  const mobMem = document.getElementById('mob-mem-label');
  if (mobApps) mobApps.textContent = `${readyCount}/${totalCount} Apps`;
  if (mobMem) mobMem.textContent = `Mem (${memCount})`;
}

async function refreshAll() {
  const [settingsRes, channelsRes, mediaRes, postsRes, templatesRes, memoriesRes] = await Promise.all([
    apiRequest('/api/settings'),
    apiRequest('/api/channels'),
    apiRequest('/api/media'),
    apiRequest('/api/posts'),
    apiRequest('/api/templates'),
    apiRequest('/api/memories'),
  ]);
  state.settings = settingsRes.settings;
  state.platformSpecs = settingsRes.platformSpecs;
  state.platformCategories = settingsRes.platformCategories || {};
  state.channels = channelsRes.channels;
  state.media = mediaRes.media;
  state.posts = postsRes.posts;
  state.templates = templatesRes.templates;
  state.memories = memoriesRes.memories || [];

  applyTheme(state.settings?.uiTheme || 'midnight', false);
  updateTopBadges();
}

const ctx = {
  state,
  showToast,
  openModal,
  closeModal,
  openConfirm,
  refreshAll,
  switchTab,
  applyTheme,
  loadDraftIntoComposer,
  openLaunchDeckModal: (outcome, onDone = null) => showLaunchDeckModal(ctx, outcome, onDone),
};

function switchTab(tab) {
  if (state.activeTab === 'home' && tab !== 'home') {
    cleanupHomeView();
  }
  state.activeTab = tab;
  const [title, subtitle] = TAB_META[tab] || TAB_META.home;
  document.getElementById('page-title').textContent = title;
  document.getElementById('page-subtitle').innerHTML = subtitle;

  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  });

  window.scrollTo?.(0, 0);

  if (tab === 'home') renderHomeView(ctx);
  else if (tab === 'compose') renderComposeView(ctx);
  else if (tab === 'channels') renderChannelsView(ctx);
  else if (tab === 'memories') renderMemoriesView(ctx);
  else if (tab === 'schedule') renderScheduleView(ctx);
  else if (tab === 'library') renderLibraryView(ctx);
  else if (tab === 'settings') renderSettingsView(ctx);
}

async function boot() {
  try {
    const savedTheme = localStorage.getItem('omnipost_ui_theme');
    if (savedTheme) applyTheme(savedTheme, false);
  } catch {
    // Ignore storage access errors
  }

  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
  document.getElementById('topbar-engine-btn')?.addEventListener('click', () => switchTab('settings'));
  document.getElementById('topbar-lib-btn')?.addEventListener('click', () => switchTab('library'));
  document.getElementById('topbar-voice-btn')?.addEventListener('click', () => openVoiceAssistantModal(ctx));

  const auth = await apiRequest('/api/auth/status');
  if (auth.pinEnabled && !auth.authenticated) {
    const lock = document.getElementById('lock-screen');
    lock.classList.remove('hidden');
    document.getElementById('lock-form').onsubmit = async (e) => {
      e.preventDefault();
      const errEl = document.getElementById('lock-error');
      errEl.textContent = '';
      try {
        await apiRequest('/api/auth/login', {
          method: 'POST',
          body: { pin: document.getElementById('lock-pin-input').value },
        });
        lock.classList.add('hidden');
        await refreshAll();
        initVoiceFab(ctx);
        switchTab('home');
      } catch (err) {
        errEl.textContent = err.message;
      }
    };
    return;
  }

  await refreshAll();
  initVoiceFab(ctx);
  switchTab('home');
}

boot().catch((err) => {
  document.getElementById('view-root').innerHTML = `
    <div class="card">
      <h2 class="card-title">Startup Error</h2>
      <p class="error-text">${escapeHtml(err.message)}</p>
    </div>
  `;
});
