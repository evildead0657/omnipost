import { apiRequest } from './api.js';
import { escapeHtml } from './platforms.js';

const QUICK_PROMPTS = [
  'Silent discipline aur focus par 15 platform kit banao',
  'Meri memories aur handle batao',
  'Clean Light theme lagao',
  'Sab 15 platforms select karo',
  '30 min pin timer start karo',
  'Remember ki mera TikTok handle @the.black.tear.boy hai',
];

let activeRecognition = null;
let isListening = false;

export function applyGeneratedKitToDraft(state, kit) {
  if (!kit) return;
  const draft = state.composerDraft;
  draft.title = kit.master?.title || '';
  draft.masterContent = kit.master?.masterContent || '';
  draft.hashtags = kit.master?.hashtags || '';
  draft.contentType = kit.master?.contentType || 'carousel';
  draft.linkUrl = kit.master?.linkUrl || '';
  draft.platformOverrides = JSON.parse(JSON.stringify(kit.platformOverrides || {}));
  draft.kitMeta = {
    topic: kit.topic,
    theme: kit.theme,
    carouselSlides: kit.carouselSlides || [],
    thumbnailSpec: kit.thumbnailSpec || null,
    igVariants: kit.igVariants || null,
    igPinnedComments: kit.igPinnedComments || null,
    liVariants: kit.liVariants || null,
    liPinnedComments: kit.liPinnedComments || null,
    pinWindowMinutes: kit.pinWindowMinutes || 30,
  };
  if (!draft._targetsInitialized || draft.targetPlatforms.length === 0) {
    draft.targetPlatforms = (state.channels || []).filter((c) => c.installed && c.enabled).map((c) => c.platform);
    draft._targetsInitialized = true;
  }
  draft.studioSubTab = 'fields';
}

export function speakHinglish(text, enabled = true) {
  if (!enabled || !text || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'en-IN';
    utter.rate = 1.02;
    utter.pitch = 1.0;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore browser speech synthesis failures
  }
}

export async function runVoiceCommandText(ctx, transcript, { speak = true } = {}) {
  const { state, showToast, applyTheme, switchTab, refreshAll } = ctx;
  const fabBtn = document.getElementById('voice-fab-btn');
  if (fabBtn) fabBtn.classList.add('busy');

  try {
    const res = await apiRequest('/api/voice/command', {
      method: 'POST',
      body: {
        transcript,
        activeDraft: {
          title: state.composerDraft.title,
          contentType: state.composerDraft.contentType,
          targetPlatforms: state.composerDraft.targetPlatforms,
        },
      },
    });

    if (Array.isArray(res.memories)) state.memories = res.memories;
    if (res.settings) state.settings = res.settings;

    state.voiceChatHistory = state.voiceChatHistory || [];
    state.voiceChatHistory.push({ role: 'user', text: transcript });
    state.voiceChatHistory.push({
      role: 'assistant',
      text: res.replyText,
      engine: res.engine,
      usedMemories: res.usedMemories || [],
    });

    let navTab = null;
    for (const act of res.actions || []) {
      if (act.type === 'apply_kit' && act.kit) {
        applyGeneratedKitToDraft(state, act.kit);
        showToast(`15-Platform Kit ready: "${act.kit.topic}"`, 'ok');
      } else if (act.type === 'set_theme' && act.theme) {
        applyTheme(act.theme, false);
        showToast(`Theme changed to ${act.theme.replace('_', ' ')}`, 'ok');
      } else if (act.type === 'select_platforms' && Array.isArray(act.platforms)) {
        state.composerDraft.targetPlatforms = act.platforms;
        state.composerDraft._targetsInitialized = true;
        navTab = 'compose';
      } else if (act.type === 'start_pin_timer') {
        const mins = Number(act.minutes || 30);
        state.manualPinTimerEndsAt = new Date(Date.now() + mins * 60 * 1000).toISOString();
        showToast(`${mins}-min Golden Pin Window timer started!`, 'ok');
      } else if (act.type === 'save_memory') {
        await refreshAll();
        showToast('Memory Vault mein save ho gaya!', 'ok');
      } else if (act.type === 'navigate' && act.tab) {
        navTab = act.tab;
      }
    }

    const shouldSpeak = speak && state.settings?.voiceAutoSpeak !== false;
    if (shouldSpeak && res.spokenText) {
      speakHinglish(res.spokenText, true);
    }

    if (navTab) {
      switchTab(navTab);
    } else if (state.activeTab === 'home' || state.activeTab === 'compose' || state.activeTab === 'memories') {
      switchTab(state.activeTab);
    }

    return res;
  } catch (err) {
    showToast(err.message, 'err');
    return null;
  } finally {
    if (fabBtn) fabBtn.classList.remove('busy');
  }
}

export function initVoiceFab(ctx) {
  const fabBtn = document.getElementById('voice-fab-btn');
  if (!fabBtn) return;
  fabBtn.onclick = () => openVoiceAssistantModal(ctx);
}

export function openVoiceAssistantModal(ctx) {
  const { state, openModal, closeModal, showToast, switchTab } = ctx;
  const activeMemories = (state.memories || []).filter((m) => m.active);
  const history = state.voiceChatHistory || [];
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;

  function drawModal() {
    const speakOn = state.settings?.voiceAutoSpeak !== false;
    const lang = state.settings?.voiceLang || 'en-IN';

    openModal(`
      <div class="vox-modal">
        <div class="card-head" style="margin-bottom:10px">
          <div>
            <h3 class="card-title" style="margin:0">OmniVoice AI — Personal Phone Brain</h3>
            <div class="muted" style="font-size:0.76rem">
              100% Local Offline AI &middot; ${activeMemories.length} Memories Loaded
            </div>
          </div>
          <div class="row-wrap">
            <button type="button" class="btn btn-sm" id="vox-goto-mem">Memories (${activeMemories.length})</button>
            <button type="button" class="btn btn-ghost btn-sm" id="vox-close">Close</button>
          </div>
        </div>

        <div class="vox-mem-strip">
          ${activeMemories.slice(0, 4).map((m) => `<span class="badge info">${escapeHtml(m.title.slice(0, 32))}</span>`).join('')}
        </div>

        <div class="vox-chat-log" id="vox-chat-log">
          ${history.length === 0 ? `
            <div class="vox-msg assistant">
              <strong>OmniVoice AI:</strong> Namaste! Mujhe aapki personal memories yaad hain (<code>${escapeHtml(state.settings?.creatorHandleDefault || '@the.black.tear.boy')}</code>, Hinglish template, 10-slide carousel, India GEO tags &amp; 30-min pin rule). Mic dabakar boliye ya neeche likhiye!
            </div>
          ` : history.slice(-10).map((msg) => `
            <div class="vox-msg ${msg.role === 'user' ? 'user' : 'assistant'}">
              <strong>${msg.role === 'user' ? 'Aap' : 'OmniVoice AI'}:</strong>
              <div style="white-space:pre-wrap;margin-top:3px">${escapeHtml(msg.text)}</div>
              ${msg.engine ? `<div class="muted" style="font-size:0.68rem;margin-top:4px">Engine: ${escapeHtml(msg.engine)}</div>` : ''}
            </div>
          `).join('')}
        </div>

        <div class="vox-quick-chips">
          ${QUICK_PROMPTS.map((q) => `
            <button type="button" class="seg-btn vox-chip-btn" data-q="${escapeHtml(q)}">${escapeHtml(q)}</button>
          `).join('')}
        </div>

        <form id="vox-input-form" class="vox-controls">
          <button type="button" class="btn ${isListening ? 'btn-danger' : 'btn-primary'}" id="vox-mic-btn">
            ${isListening ? 'Listening... Stop' : 'Speak (Mic)'}
          </button>
          <input type="text" id="vox-text-input" placeholder="Boliye ya likhiye (e.g. Consistency par 15-app kit banao)..." style="flex:1;min-width:170px" />
          <button type="submit" class="btn btn-primary">Send</button>
        </form>

        <div class="row-wrap" style="justify-content:space-between;margin-top:10px">
          <div class="row-wrap">
            <button type="button" class="btn btn-ghost btn-sm" id="vox-toggle-speak">${speakOn ? 'Voice Reply: ON' : 'Voice Reply: OFF'}</button>
            <button type="button" class="btn btn-ghost btn-sm" id="vox-toggle-lang">Mic: ${escapeHtml(lang)}</button>
          </div>
          <span class="muted" id="vox-live-status" style="font-size:0.75rem">
            ${SpeechRec ? 'Mic ready' : 'Text command ready'}
          </span>
        </div>
      </div>
    `);

    const logEl = document.getElementById('vox-chat-log');
    if (logEl) logEl.scrollTop = logEl.scrollHeight;

    document.getElementById('vox-close').onclick = () => {
      if (activeRecognition && isListening) {
        try { activeRecognition.stop(); } catch {}
        isListening = false;
      }
      closeModal();
    };

    document.getElementById('vox-goto-mem').onclick = () => {
      closeModal();
      switchTab('memories');
    };

    document.querySelectorAll('.vox-chip-btn').forEach((btn) => {
      btn.onclick = async () => {
        const res = await runVoiceCommandText(ctx, btn.dataset.q);
        if (res && !res.actions?.some((a) => a.type === 'navigate' || a.type === 'apply_kit' || a.type === 'select_platforms')) {
          drawModal();
        } else if (res?.actions?.some((a) => a.type === 'apply_kit' || a.type === 'navigate' || a.type === 'select_platforms')) {
          closeModal();
        }
      };
    });

    document.getElementById('vox-input-form').onsubmit = async (e) => {
      e.preventDefault();
      const input = document.getElementById('vox-text-input');
      const val = input.value.trim();
      if (!val) return;
      input.value = '';
      const res = await runVoiceCommandText(ctx, val);
      if (res && res.actions?.some((a) => a.type === 'apply_kit' || a.type === 'navigate' || a.type === 'select_platforms')) {
        closeModal();
      } else {
        drawModal();
      }
    };

    document.getElementById('vox-toggle-speak').onclick = async () => {
      const next = !(state.settings?.voiceAutoSpeak !== false);
      try {
        const res = await apiRequest('/api/settings', { method: 'PUT', body: { voiceAutoSpeak: next } });
        state.settings = res.settings;
        if (!next && 'speechSynthesis' in window) window.speechSynthesis.cancel();
        drawModal();
      } catch (err) {
        showToast(err.message, 'err');
      }
    };

    document.getElementById('vox-toggle-lang').onclick = async () => {
      const nextLang = (state.settings?.voiceLang || 'en-IN') === 'en-IN' ? 'hi-IN' : 'en-IN';
      try {
        const res = await apiRequest('/api/settings', { method: 'PUT', body: { voiceLang: nextLang } });
        state.settings = res.settings;
        drawModal();
      } catch (err) {
        showToast(err.message, 'err');
      }
    };

    document.getElementById('vox-mic-btn').onclick = () => {
      if (!SpeechRec) {
        showToast('Is browser mein Web Speech Mic nahi mila — text command box use karein.', 'err');
        document.getElementById('vox-text-input')?.focus();
        return;
      }

      if (isListening && activeRecognition) {
        try { activeRecognition.stop(); } catch {}
        isListening = false;
        drawModal();
        return;
      }

      const rec = new SpeechRec();
      activeRecognition = rec;
      rec.lang = state.settings?.voiceLang || 'en-IN';
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      isListening = true;
      const statusEl = document.getElementById('vox-live-status');
      const micBtn = document.getElementById('vox-mic-btn');
      if (micBtn) {
        micBtn.className = 'btn btn-danger';
        micBtn.textContent = 'Listening... Stop';
      }
      if (statusEl) statusEl.textContent = 'Sun raha hoon... Hinglish mein boliye!';

      let finalTranscript = '';
      rec.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const piece = event.results[i][0].transcript;
          if (event.results[i].isFinal) finalTranscript += `${piece} `;
          else interim += piece;
        }
        const input = document.getElementById('vox-text-input');
        if (input) input.value = (finalTranscript + interim).trim();
      };

      rec.onerror = (ev) => {
        isListening = false;
        showToast(`Mic error: ${ev.error || 'permission denied'}`, 'err');
        drawModal();
      };

      rec.onend = async () => {
        isListening = false;
        const spoken = finalTranscript.trim() || document.getElementById('vox-text-input')?.value?.trim() || '';
        if (spoken) {
          const res = await runVoiceCommandText(ctx, spoken);
          if (res && res.actions?.some((a) => a.type === 'apply_kit' || a.type === 'navigate' || a.type === 'select_platforms')) {
            closeModal();
            return;
          }
        }
        if (!document.getElementById('modal-root')?.classList.contains('hidden')) {
          drawModal();
        }
      };

      try {
        rec.start();
      } catch (err) {
        isListening = false;
        showToast(err.message, 'err');
      }
    };
  }

  drawModal();
}
