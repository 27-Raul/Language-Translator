/**
 * AI Voice Translator — app.js  (Mobile-Compatible Rewrite)
 * ─────────────────────────────────────────────────────────
 *  MOBILE FIX SUMMARY
 *  ──────────────────
 *  ✅ Removed getUserMedia pre-gate → no double permission prompt
 *  ✅ SpeechRecognition manages its own permission (HTTPS remembers it)
 *  ✅ Detects iOS / Firefox mobile → auto-switches to Type Mode
 *  ✅ Single reused recognition instance (no re-prompt on each click)
 *  ✅ Better network-error handling for slow mobile connections
 *  ✅ Touch-friendly event handling
 * ─────────────────────────────────────────────────────────
 */

'use strict';

// ═══════════════════════════════════════════════════
//  CONFIG
// ═══════════════════════════════════════════════════
// Primary: Google Translate (free unofficial endpoint — supports ALL languages + real translations)
const GOOGLE_API   = 'https://translate.googleapis.com/translate_a/single';
// Fallback: MyMemory (backup if Google is blocked)
const MYMEMORY_API = 'https://api.mymemory.translated.net/get';
// Languages that use non-Latin scripts — romanized detection applies to these.
// (Google Input Tools API is CORS-blocked in browsers, so we use Google Translate
//  itself to transliterate: en→native_lang converts romanized → native script)
const NON_LATIN_LANGS = new Set([
  'hi', 'ta', 'ta-IN', 'te', 'mr', 'bn', 'ur',
  'ar', 'fa', 'he', 'ru', 'uk', 'el',
  'zh', 'ja', 'ko', 'th', 'ml', 'gu', 'kn', 'pa',
]);

// ═══════════════════════════════════════════════════
//  BROWSER / DEVICE DETECTION
// ═══════════════════════════════════════════════════
const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
const hasSpeechRecognition  = !!SpeechRecognitionAPI;

// Detect iOS (all browsers on iOS use WebKit — no Speech API)
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;

// Detect Firefox (no SpeechRecognition)
const isFirefox = navigator.userAgent.toLowerCase().includes('firefox');

// Detect mobile in general
const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);

// ═══════════════════════════════════════════════════
//  STATE
// ═══════════════════════════════════════════════════
const state = {
  mode:          'voice',   // 'voice' | 'type'
  isRecording:   false,
  isSpeaking:    false,
  recognition:   null,      // single instance, reused every click
  synthesis:     window.speechSynthesis,
  voices:        [],
  history:       [],
  debounceTimer: null,      // real-time translation debounce
  lastInterim:   '',        // last interim text sent to translate (dedup)
};

// Language name lookup
const LANG_NAMES = {
  auto:'Auto-detect', hi:'Hindi',  es:'Spanish', fr:'French',
  de:'German',  zh:'Chinese', ja:'Japanese', ar:'Arabic',
  pt:'Portuguese', ru:'Russian', ko:'Korean',  it:'Italian',
  nl:'Dutch',   pl:'Polish',   tr:'Turkish',  sv:'Swedish',
  da:'Danish',  fi:'Finnish',  el:'Greek',    cs:'Czech',
  ro:'Romanian', hu:'Hungarian', uk:'Ukrainian', vi:'Vietnamese',
  th:'Thai',    id:'Indonesian', ms:'Malay',   bn:'Bengali',
  ta:'Tamil (Sri Lanka)', 'ta-IN':'Tamil (India)', te:'Telugu', mr:'Marathi', ur:'Urdu',
  fa:'Persian', he:'Hebrew',   sw:'Swahili',
};

// Flag emoji lookup for detected-language display
const LANG_FLAGS = {
  auto:'🌐', hi:'🇮🇳', ta:'🇮🇳', te:'🇮🇳', mr:'🇮🇳', kn:'🇮🇳', ml:'🇮🇳', gu:'🇮🇳', pa:'🇮🇳', bn:'🇧🇩',
  ur:'🇵🇰', es:'🇪🇸', fr:'🇫🇷', de:'🇩🇪', zh:'🇨🇳', ja:'🇯🇵', ar:'🇸🇦', pt:'🇧🇷', ru:'🇷🇺',
  ko:'🇰🇷', it:'🇮🇹', nl:'🇳🇱', pl:'🇵🇱', tr:'🇹🇷', sv:'🇸🇪', da:'🇩🇰', fi:'🇫🇮', el:'🇬🇷',
  cs:'🇨🇿', ro:'🇷🇴', hu:'🇭🇺', uk:'🇺🇦', vi:'🇻🇳', th:'🇹🇭', id:'🇮🇩', ms:'🇲🇾',
  fa:'🇮🇷', he:'🇮🇱', sw:'🇰🇪', en:'🇬🇧',
};

// ═══════════════════════════════════════════════════
//  DOM REFERENCES
// ═══════════════════════════════════════════════════
const $ = id => document.getElementById(id);

const micBtn             = $('micBtn');
const statusDot          = $('statusDot');
const statusText         = $('statusText');
const sourceLanguageEl   = $('sourceLanguage');
const tabVoice           = $('tabVoice');
const tabType            = $('tabType');
const voicePanel         = $('voicePanel');
const typePanel          = $('typePanel');
const typeInput          = $('typeInput');
const charCount          = $('charCount');
const clearTypeBtn       = $('clearTypeBtn');
const translateTypeBtn   = $('translateTypeBtn');
const translateBtnIcon   = $('translateBtnIcon');
const translateBtnText   = $('translateBtnText');
const originalTextEl     = $('originalText');
const translatedTextEl   = $('translatedText');
const speakToggleBtn     = $('speakToggleBtn');
const speakControls      = $('speakControls');
const voiceSelect        = $('voiceSelect');
const rateSlider         = $('rateSlider');
const pitchSlider        = $('pitchSlider');
const rateVal            = $('rateVal');
const pitchVal           = $('pitchVal');
const playTranslationBtn = $('playTranslationBtn');
const playBtnIcon        = $('playBtnIcon');
const playBtnText        = $('playBtnText');
const copyBtn            = $('copyBtn');
const clearOriginal      = $('clearOriginal');
const clearHistory       = $('clearHistory');
const historyList        = $('historyList');
const toast              = $('toast');
const browserWarning     = $('browserWarning');
const warningText        = $('warningText');
const detectedLangEl     = $('detectedLang');
const detectedLangName   = $('detectedLangName');
const liveBadgeEl        = $('liveBadge');

// ═══════════════════════════════════════════════════
//  INIT — called on page load
// ═══════════════════════════════════════════════════
function init() {
  loadHistory();
  renderHistory();
  loadVoices();
  if ('onvoiceschanged' in window.speechSynthesis) {
    window.speechSynthesis.onvoiceschanged = loadVoices;
  }

  if (!hasSpeechRecognition || isIOS || isFirefox) {
    // ── Unsupported browser: guide user to Type Mode ──
    let reason = '';
    if (isIOS)           reason = 'iOS Safari does not support voice input yet.';
    else if (isFirefox)  reason = 'Firefox does not support the Voice API.';
    else                 reason = 'This browser does not support voice input.';

    showBrowserWarning(`⚠️ ${reason} Use <strong>Type Mode</strong> below — it works great on mobile!`);

    micBtn.disabled       = true;
    micBtn.style.opacity  = '0.35';
    micBtn.style.cursor   = 'not-allowed';
    setStatus('error', `Voice not supported — please use Type Mode`);

    // Auto-switch to Type Mode
    setTimeout(() => switchMode('type'), 400);

  } else {
    // ── Supported browser: build ONE recognition instance ──
    buildRecognitionInstance();
    micBtn.disabled = false;
    setStatus('idle', isMobile
      ? 'Tap the mic button to start'
      : '✅ Ready — tap the mic or press Space');

    setTimeout(() => showToast(
      isMobile ? '🎤 Tap the mic to start speaking' : '💡 Space = mic · S = speak · T = type',
      'info'
    ), 600);
  }
}

// ═══════════════════════════════════════════════════
//  BROWSER WARNING BANNER
// ═══════════════════════════════════════════════════
function showBrowserWarning(html) {
  if (!browserWarning) return;
  warningText.innerHTML  = html;
  browserWarning.classList.remove('hidden');
}

// ═══════════════════════════════════════════════════
//  BUILD SINGLE RECOGNITION INSTANCE
//  Created once → reused on every recording click.
//  SpeechRecognition manages mic permission itself.
//  On HTTPS (Netlify), the browser remembers the grant.
// ═══════════════════════════════════════════════════
function buildRecognitionInstance() {
  state.recognition = new SpeechRecognitionAPI();
  state.recognition.continuous     = false;
  state.recognition.interimResults = true;
  state.recognition.maxAlternatives = 1;
}

// ═══════════════════════════════════════════════════
//  MIC BUTTON
// ═══════════════════════════════════════════════════
micBtn.addEventListener('click', () => {
  state.isRecording ? stopRecording() : startRecording();
});

function startRecording() {
  if (!state.recognition) return;

  const langCode = sourceLanguageEl.value;
  state.recognition.lang = langCode === 'auto' ? '' : langCode;

  // Re-attach handlers fresh each click (safe on same instance)
  state.recognition.onstart = () => {
    state.isRecording = true;
    micBtn.classList.add('recording');
    setStatus('listening', '🎙️ Listening… speak now');
    setOriginalText('', false);
    setTranslatedText('', false);
    hideDetectedLanguage();
    hideLiveBadge();
    state.lastInterim = '';
    clearTimeout(state.debounceTimer);
    speakToggleBtn.disabled = true;
  };

  state.recognition.onresult = (event) => {
    let interim = '', final = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const t = event.results[i][0].transcript;
      event.results[i].isFinal ? (final += t) : (interim += t);
    }

    if (final) {
      // ── Final result: cancel debounce, do definitive translation ──
      clearTimeout(state.debounceTimer);
      state.lastInterim = '';
      setOriginalText(final, true);
      hideLiveBadge();
      translateText(final.trim(), langCode);             // not interim
    } else if (interim) {
      // ── Interim: show text immediately, debounce translation ──
      originalTextEl.textContent = interim;
      originalTextEl.className   = 'output-text interim-text';
      showLiveBadge();

      // Only re-translate when text has meaningfully changed
      if (interim.trim() !== state.lastInterim && interim.trim().length > 2) {
        clearTimeout(state.debounceTimer);
        state.debounceTimer = setTimeout(() => {
          state.lastInterim = interim.trim();
          translateText(interim.trim(), langCode, { isInterim: true });
        }, 500);  // 500ms debounce — balances responsiveness vs API calls
      }
    }
  };

  state.recognition.onerror = (event) => {
    const msgs = {
      'not-allowed':   '🚫 Microphone blocked. Please allow mic access in your browser settings.',
      'no-speech':     '🤫 No speech detected. Try again.',
      'network':       '📡 Network error — check your connection and try again.',
      'audio-capture': '🎤 Microphone not found or in use by another app.',
      'aborted':       '',   // user stopped — silent
      'service-not-allowed': '🚫 Speech service blocked. Try Type Mode.',
    };
    const msg = msgs[event.error] ?? `Speech error: ${event.error}`;
    if (msg) { setStatus('error', msg); showToast(msg, 'error'); }
    else      { setStatus('idle', 'Tap the mic to start speaking'); }
    stopRecordingUI();
  };

  state.recognition.onend = () => {
    stopRecordingUI();
  };

  try {
    state.recognition.start();
  } catch (e) {
    if (e.name === 'InvalidStateError') {
      // Already running — abort then restart after a tick
      state.recognition.abort();
      setTimeout(() => {
        try { state.recognition.start(); } catch (_) {}
      }, 250);
    } else {
      setStatus('error', 'Could not start mic: ' + e.message);
      stopRecordingUI();
    }
  }
}

function stopRecording() {
  try { state.recognition?.stop(); } catch (_) {}
  stopRecordingUI();
}

function stopRecordingUI() {
  state.isRecording = false;
  micBtn.classList.remove('recording');
  hideLiveBadge();
  clearTimeout(state.debounceTimer);
  state.lastInterim = '';
  if (statusDot.classList.contains('listening')) {
    setStatus('idle', 'Tap the mic to start speaking');
  }
}

// ═══════════════════════════════════════════════════
//  TYPE MODE
// ═══════════════════════════════════════════════════
typeInput.addEventListener('input', () => {
  const len = typeInput.value.length;
  charCount.textContent = len;
  const cc = charCount.parentElement;
  cc.className = 'char-counter' +
    (len >= 1000 ? ' at-limit' : len >= 800 ? ' near-limit' : '');
});

clearTypeBtn.addEventListener('click', () => {
  typeInput.value = '';
  charCount.textContent = '0';
  charCount.parentElement.className = 'char-counter';
  hideDetectedLanguage();
  hideLiveBadge();
  setOriginalText('', false);
  setTranslatedText('', false);
  speakToggleBtn.disabled = true;
  speakControls.classList.add('hidden');
  speakToggleBtn.classList.remove('active');
  typeInput.focus();
});

translateTypeBtn.addEventListener('click', async () => {
  const text = typeInput.value.trim();
  if (!text) { showToast('Please type some text first!', 'info'); typeInput.focus(); return; }
  const lang = sourceLanguageEl.value;
  hideDetectedLanguage();
  setOriginalText(text, true);
  setTranslationLoading(true);
  await translateText(text, lang);
  setTranslationLoading(false);
});

// Ctrl/Cmd + Enter → translate
typeInput.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault();
    translateTypeBtn.click();
  }
});

function setTranslationLoading(on) {
  translateTypeBtn.disabled    = on;
  translateBtnIcon.textContent = on ? '⏳' : '🌐';
  translateBtnText.textContent = on ? 'Translating…' : 'Translate to English';
  translateTypeBtn.classList.toggle('loading', on);
}

// ═══════════════════════════════════════════════════
//  ROMANIZED INPUT HELPERS
//  When a user types a language using English letters
//  (e.g. "vanakkam" for Tamil, "namaste" for Hindi),
//  we use Google Translate itself to convert to native
//  script first, then translate to English.
//
//  HOW IT WORKS (verified — no external API needed):
//    Step 1: Google Translate  en → ta  "vanakkam" → "வணக்கம்"
//    Step 2: Google Translate  ta → en  "வணக்கம்"  → "Hello"
//
//  The Google Input Tools API was removed because it
//  does NOT send CORS headers, so browsers block it.
// ═══════════════════════════════════════════════════

/**
 * Returns true if text is mostly Latin/ASCII characters.
 * Used to detect romanized input (e.g. "vanakkam", "namaste").
 */
function isRomanizedInput(text) {
  const clean = text.replace(/[\s.,!?'"()\-;:0-9]/g, '');
  if (!clean.length) return false;
  const latinCount = (clean.match(/[a-zA-Z]/g) || []).length;
  return (latinCount / clean.length) > 0.85;
}

/**
 * Converts romanized text → native script using Google Translate.
 * Translates the romanized word AS IF it were an English word
 * into the target language. Google Translate recognises common
 * phonetic spellings and returns the native script.
 *
 * e.g. romanizedToNative("vanakkam", "ta") → "வணக்கம்"
 *      romanizedToNative("namaste",  "hi") → "नमस्ते"
 *      romanizedToNative("marhaba",  "ar") → "مرحبا"
 */
async function romanizedToNative(romanText, nativeLang) {
  // Translate  en → native_lang  to get the native script
  const url = `${GOOGLE_API}?client=gtx&sl=en&tl=${nativeLang}&dt=t&q=${encodeURIComponent(romanText)}`;
  const res  = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();

  if (Array.isArray(data) && data[0]) {
    const native = data[0]
      .filter(chunk => chunk && chunk[0])
      .map(chunk => chunk[0])
      .join('')
      .trim();
    return native || null;
  }
  return null;
}

// ═══════════════════════════════════════════════════
//  TRANSLATION
//  Primary  : Google Translate (unofficial free endpoint)
//             → properly translates Tamil, Hindi, Arabic,
//               Chinese, and all 100+ languages
//  Fallback : MyMemory API (if Google is unavailable)
//
//  ROMANIZED MODE (Type Mode only):
//  If user selects Tamil/Hindi/Arabic etc. and types in
//  English letters, text is first converted to native
//  script, then translated to English:
//    "vanakkam"         → வணக்கம்   → Hello
//    "namaste"          → नमस्ते    → Hello / Greetings
//    "aap kaise hain"   → आप कैसे हैं → How are you?
//    "marhaba"          → مرحبا      → Hello
// ═══════════════════════════════════════════════════
async function translateText(text, sourceLang, { isInterim = false } = {}) {
  setStatus('translating', isInterim ? '⚡ Translating live…' : '⚙️ Translating to English…');

  // Strip BCP-47 region code for APIs (e.g. ta-IN → ta)
  const baseLang = sourceLang.includes('-') ? sourceLang.split('-')[0] : sourceLang;
  const sl       = sourceLang === 'auto' ? 'auto' : baseLang;

  // ── Romanized detection (Type Mode only) ──────────
  let textToTranslate = text;

  if (state.mode === 'type' && sourceLang !== 'auto'
      && isRomanizedInput(text) && NON_LATIN_LANGS.has(sourceLang)) {
    setStatus('translating', '🔤 Converting romanized text to native script…');
    try {
      const native = await romanizedToNative(text, baseLang);
      if (native && native.trim() !== text.trim()) {
        textToTranslate = native;
        // Show: romanized input → native script
        setOriginalText(`${text}  →  ${native}`, true);
        showToast(`🔤 Converted: "${native}"`, 'info');
      }
    } catch {
      // Transliteration failed — proceed with original text
    }
  }

  setStatus('translating', isInterim ? '⚡ Translating live…' : '🌐 Translating…');

  // ── 1st attempt: Google Translate ──────────────────
  try {
    const url = `${GOOGLE_API}?client=gtx&sl=${sl}&tl=en&dt=t&q=${encodeURIComponent(textToTranslate)}`;
    const res  = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    // Google response: [[["translated","original",...], ...], null, "detected_lang"]
    if (Array.isArray(data) && data[0]) {
      // Join all sentence chunks
      const translated = data[0]
        .filter(chunk => chunk && chunk[0])
        .map(chunk => chunk[0])
        .join('')
        .trim();

      // ── Show detected language when Auto is selected ──
      if (sourceLang === 'auto' && data[2]) showDetectedLanguage(data[2]);

      if (translated && translated.toLowerCase() !== textToTranslate.trim().toLowerCase()) {
        setTranslatedText(translated, true, isInterim);
        setStatus('done', isInterim ? '⚡ Live translation' : '✅ Translation complete!');
        if (!isInterim) { speakToggleBtn.disabled = false; addToHistory(text, translated, sourceLang); }
        return;
      }
      // If Google returned the same text, it might already be English
      if (translated) {
        setTranslatedText(translated + ' (Already in English)', true, isInterim);
        setStatus('done', isInterim ? '⚡ Live' : '✅ Done!');
        if (!isInterim) {
          speakToggleBtn.disabled = false;
          addToHistory(text, translated, sourceLang);
        }
        return;
      }
    }
    throw new Error('Empty response from Google Translate');

  } catch (googleErr) {
    if (isInterim) return; // skip slow MyMemory fallback for real-time streaming
    console.warn('[Google Translate] failed, trying MyMemory…', googleErr.message);
  }

  // ── 2nd attempt: MyMemory fallback (up to 3 retries) ──
  const langPair = sl === 'auto' ? 'autodetect|en' : `${sl}|en`;
  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const url  = `${MYMEMORY_API}?q=${encodeURIComponent(textToTranslate)}&langpair=${langPair}`;
      const res  = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      if (data.responseStatus === 200 && data.responseData?.translatedText) {
        let translated = data.responseData.translatedText;
        if (translated.trim().toLowerCase() === textToTranslate.trim().toLowerCase()) {
          translated += ' (Already in English)';
        }
        setTranslatedText(translated, true);
        setStatus('done', '✅ Translation complete!');
        speakToggleBtn.disabled = false;
        addToHistory(text, translated, sourceLang);
        return;
      }
      throw new Error(data.responseDetails || 'Unknown MyMemory error');

    } catch (err) {
      lastErr = err;
      if (attempt < 3) await sleep(700 * attempt);
    }
  }

  // Both APIs failed
  setStatus('error', '❌ Translation failed. Check your internet and try again.');
  showToast('Translation failed — check your connection and retry.', 'error');
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

// ═══════════════════════════════════════════════════
//  TEXT-TO-SPEECH
// ═══════════════════════════════════════════════════
function loadVoices() {
  const all = state.synthesis.getVoices();
  state.voices = all.filter(v => v.lang.startsWith('en'));
  if (!state.voices.length) state.voices = all;

  voiceSelect.innerHTML = '';
  if (!state.voices.length) {
    voiceSelect.innerHTML = '<option value="">Default Voice</option>';
    return;
  }
  state.voices.forEach((v, i) => {
    const o = document.createElement('option');
    o.value = i;
    o.textContent = `${v.name} (${v.lang})`;
    voiceSelect.appendChild(o);
  });
}

// Toggle speak controls panel
speakToggleBtn.addEventListener('click', () => {
  const hidden = speakControls.classList.toggle('hidden');
  speakToggleBtn.classList.toggle('active', !hidden);
});

rateSlider.addEventListener('input',  () => { rateVal.textContent  = parseFloat(rateSlider.value).toFixed(1) + '×'; });
pitchSlider.addEventListener('input', () => { pitchVal.textContent = parseFloat(pitchSlider.value).toFixed(1); });

playTranslationBtn.addEventListener('click', () => {
  state.isSpeaking ? stopSpeech() : speakTranslation();
});

function speakTranslation() {
  const text = translatedTextEl.textContent.trim();
  if (!text || text.startsWith('English translation') || text.includes('Translation failed')) {
    showToast('No translation to speak yet!', 'info');
    return;
  }
  state.synthesis.cancel();

  const utt   = new SpeechSynthesisUtterance(text);
  utt.lang    = 'en-US';
  utt.rate    = parseFloat(rateSlider.value);
  utt.pitch   = parseFloat(pitchSlider.value);
  const idx   = parseInt(voiceSelect.value);
  if (!isNaN(idx) && state.voices[idx]) utt.voice = state.voices[idx];

  utt.onstart = () => {
    state.isSpeaking = true;
    playBtnIcon.textContent = '⏹';
    playBtnText.textContent = 'Stop Speaking';
    playTranslationBtn.classList.add('playing');
  };
  utt.onend = utt.onerror = () => {
    state.isSpeaking = false;
    playBtnIcon.textContent = '▶';
    playBtnText.textContent = 'Speak Translation';
    playTranslationBtn.classList.remove('playing');
  };
  state.synthesis.speak(utt);
}

function stopSpeech() {
  state.synthesis.cancel();
  state.isSpeaking = false;
  playBtnIcon.textContent = '▶';
  playBtnText.textContent = 'Speak Translation';
  playTranslationBtn.classList.remove('playing');
}

// ═══════════════════════════════════════════════════
//  COPY
// ═══════════════════════════════════════════════════
copyBtn.addEventListener('click', async () => {
  const text = translatedTextEl.textContent.trim();
  if (!text || text.startsWith('English translation')) return;
  try {
    await navigator.clipboard.writeText(text);
    copyBtn.textContent = '✅';
    showToast('Copied!', 'success');
    setTimeout(() => { copyBtn.textContent = '📋'; }, 2000);
  } catch {
    showToast('Could not copy — select and copy manually.', 'error');
  }
});

// ═══════════════════════════════════════════════════
//  CLEAR OUTPUT
// ═══════════════════════════════════════════════════
clearOriginal.addEventListener('click', () => {
  clearTimeout(state.debounceTimer);
  state.lastInterim = '';
  hideDetectedLanguage();
  hideLiveBadge();
  setOriginalText('', false);
  setTranslatedText('', false);
  speakToggleBtn.disabled = true;
  speakControls.classList.add('hidden');
  speakToggleBtn.classList.remove('active');
  setStatus('idle', hasSpeechRecognition && !isIOS && !isFirefox
    ? 'Tap the mic to start speaking'
    : 'Type your text and tap Translate');
});

// Reset detected language indicator when user changes language
sourceLanguageEl.addEventListener('change', () => {
  hideDetectedLanguage();
  if (state.recognition && state.isRecording) {
    stopRecording();
  }
});

// ═══════════════════════════════════════════════════
//  MODE TABS
// ═══════════════════════════════════════════════════
tabVoice.addEventListener('click', () => switchMode('voice'));
tabType.addEventListener('click',  () => switchMode('type'));

function switchMode(mode) {
  state.mode = mode;
  const isVoice = mode === 'voice';

  tabVoice.classList.toggle('active', isVoice);
  tabVoice.setAttribute('aria-selected', String(isVoice));
  tabType.classList.toggle('active', !isVoice);
  tabType.setAttribute('aria-selected', String(!isVoice));

  voicePanel.classList.toggle('hidden', !isVoice);
  typePanel.classList.toggle('hidden', isVoice);

  if (!isVoice && state.isRecording) stopRecording();
  if (!isVoice) setTimeout(() => typeInput.focus(), 100);
}

// ═══════════════════════════════════════════════════
//  HISTORY
// ═══════════════════════════════════════════════════
function loadHistory() {
  try { state.history = JSON.parse(localStorage.getItem('vtx_history') || '[]'); }
  catch (_) { state.history = []; }
}

function addToHistory(original, translated, lang) {
  state.history.unshift({
    original, translated,
    lang:   LANG_NAMES[lang] || lang,
    source: state.mode === 'type' ? '⌨️' : '🎙️',
    time:   new Date().toLocaleTimeString(),
  });
  if (state.history.length > 50) state.history.pop();
  renderHistory();
  try { localStorage.setItem('vtx_history', JSON.stringify(state.history)); } catch (_) {}
}

function renderHistory() {
  if (!state.history.length) {
    historyList.innerHTML = '<p class="empty-history">No translations yet. Start speaking or typing!</p>';
    return;
  }
  historyList.innerHTML = state.history.map((e, i) => `
    <div class="history-item" onclick="loadFromHistory(${i})" role="button" tabindex="0"
         onkeydown="if(event.key==='Enter')loadFromHistory(${i})">
      <div class="hist-source">${e.source} ${e.lang} → English · ${e.time}</div>
      <div class="hist-original">${esc(e.original)}</div>
      <div class="hist-translated">${esc(e.translated)}</div>
    </div>`).join('');
}

window.loadFromHistory = (i) => {
  const e = state.history[i]; if (!e) return;
  setOriginalText(e.original, true);
  setTranslatedText(e.translated, true);
  speakToggleBtn.disabled = false;
  showToast('Loaded from history', 'info');
  window.scrollTo({ top: 0, behavior: 'smooth' });
};

clearHistory.addEventListener('click', () => {
  state.history = [];
  try { localStorage.removeItem('vtx_history'); } catch (_) {}
  renderHistory();
  showToast('History cleared', 'info');
});

// ═══════════════════════════════════════════════════
//  STATUS + UI HELPERS
// ═══════════════════════════════════════════════════
function setStatus(type, message) {
  statusDot.className    = `status-dot ${type}`;
  statusText.textContent = message;
}

function setOriginalText(text, isFinal) {
  if (!text) {
    originalTextEl.textContent = 'Your input will appear here…';
    originalTextEl.className   = 'output-text placeholder-text';
    return;
  }
  originalTextEl.textContent = text;
  originalTextEl.className   = 'output-text' + (isFinal ? '' : ' placeholder-text');
}

function setTranslatedText(text, isTranslation, isInterim = false) {
  if (!text) {
    translatedTextEl.textContent = 'English translation will appear here…';
    translatedTextEl.className   = 'output-text placeholder-text';
    return;
  }
  translatedTextEl.textContent = text;
  translatedTextEl.className   = 'output-text' +
    (isTranslation ? ' translated-content' : '') +
    (isInterim ? ' live-interim' : '');
}

function showLiveBadge() {
  if (liveBadgeEl) liveBadgeEl.classList.remove('hidden');
}

function hideLiveBadge() {
  if (liveBadgeEl) liveBadgeEl.classList.add('hidden');
}

function showDetectedLanguage(langCode) {
  if (!detectedLangEl || !detectedLangName) return;
  const baseCode = (langCode || '').split('-')[0].toLowerCase();
  const flag = LANG_FLAGS[baseCode] || '🌐';
  const name = LANG_NAMES[baseCode] || LANG_NAMES[langCode] || langCode.toUpperCase();
  detectedLangName.textContent = `${flag} ${name}`;
  detectedLangEl.classList.remove('hidden');
}

function hideDetectedLanguage() {
  if (detectedLangEl) detectedLangEl.classList.add('hidden');
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, c =>
    ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' })[c]);
}

// ═══════════════════════════════════════════════════
//  TOAST
// ═══════════════════════════════════════════════════
let toastTimer;
function showToast(msg, type = 'info') {
  toast.textContent = msg;
  toast.className   = `toast show ${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.className = 'toast'; }, 3500);
}

// ═══════════════════════════════════════════════════
//  KEYBOARD SHORTCUTS (desktop only)
// ═══════════════════════════════════════════════════
if (!isMobile) {
  document.addEventListener('keydown', e => {
    const inInput = ['INPUT','SELECT','TEXTAREA'].includes(document.activeElement.tagName);
    if (inInput) return;
    if (e.code === 'Space' && state.mode === 'voice') { e.preventDefault(); micBtn.click(); }
    if (e.code === 'KeyS' && !speakToggleBtn.disabled) playTranslationBtn.click();
    if (e.code === 'KeyT') switchMode('type');
    if (e.code === 'KeyV') switchMode('voice');
  });
}

// ═══════════════════════════════════════════════════
//  START
// ═══════════════════════════════════════════════════
init();
