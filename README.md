# 🌐 VoiceTranslate AI

A mobile-friendly, browser-based **AI Voice & Text Translator** that converts spoken or typed input from any supported language into English with real-time live translation and text-to-speech playback.

---

## ✨ Features

- **🎙️ Voice Mode (Web Speech API)**
  - Real-time speech recognition (`SpeechRecognition` / `webkitSpeechRecognition`) with live interim translation (`LIVE` badge and 500ms debounce).
  - Reuses a single recognition instance to minimize repeated microphone permission prompts on HTTPS.
  - Automatically detects unsupported browsers (such as iOS Safari and Firefox) and switches smoothly to **Type Mode**.
- **⌨️ Type Mode**
  - Supports up to 1,000 characters with a live character counter and `Ctrl`/`Cmd + Enter` shortcut.
  - **Romanized Input Support:** When a non-Latin language is selected (e.g., Hindi, Tamil, Arabic) and you type using English letters (such as `namaste` or `vanakkam`), the app automatically converts it to native script before translating to English.
- **🌐 Dual Translation Engine & Auto-Detection**
  - **Primary:** Google Translate endpoint (`translate.googleapis.com`) with automatic language detection and detected-language badge.
  - **Fallback:** MyMemory Translation API (`api.mymemory.translated.net`) with automatic retries if the primary endpoint fails.
  - Supports 35+ languages including Hindi, Spanish, French, German, Chinese, Japanese, Arabic, Portuguese, Russian, Korean, Tamil, Telugu, Bengali, Urdu, and more.
- **🔊 Text-to-Speech Playback**
  - Listen to the English translation using the browser's `speechSynthesis` API with configurable **voice**, **speed** (`0.5×` – `2.0×`), and **pitch** (`0.5` – `2.0`).
- **📜 Local History & Quick Actions**
  - Stores up to 50 recent translations in `localStorage` (`vtx_history`) for one-click reload, plus one-click clipboard copy.
- **📱 Mobile-First Glassmorphic UI**
  - Responsive dark theme with safe-area support for mobile devices and desktop keyboard shortcuts.

---

## ⌨️ Keyboard Shortcuts (Desktop)

| Key | Action |
| --- | --- |
| `Space` | Start / stop recording (Voice Mode) |
| `S` | Speak / stop English translation |
| `T` | Switch to Type Mode |
| `V` | Switch to Voice Mode |
| `Ctrl` / `Cmd` + `Enter` | Translate typed text |

---

## 📁 Project Structure

```text
ai-voice-translator/
├── index.html      # Main HTML markup and UI layout
├── style.css       # Mobile-first glassmorphic styles and responsive rules
├── app.js          # Speech recognition, translation, romanization, TTS, and history
├── .gitignore      # Excludes .env, node_modules, logs, and IDE/OS files
└── README.md       # Project documentation
```

---

## 🚀 Getting Started

Because this is a pure client-side web app (HTML, CSS, and vanilla JavaScript), no build step or package installation is required.

1. **Clone the repository:**
   ```bash
   git clone https://github.com/27-Raul/ai-translator.git
   cd ai-translator
   ```

2. **Run locally:**
   Serve the folder over `localhost` (recommended for microphone permissions in Voice Mode):
   ```bash
   # Using Python
   python -m http.server 8000
   ```
   Or open `index.html` using VS Code **Live Server**, or deploy directly to any static host such as **Netlify**, **Vercel**, or **GitHub Pages** (HTTPS is required for microphone access on mobile/production).

---

## 🔐 Environment Variables & Security Note

- A local `.env` file is excluded via `.gitignore` so secrets are never pushed to GitHub.
- The current app uses public, unauthenticated endpoints and stores no API keys in `app.js`.
- If you add paid API keys in the future, never place them in frontend JavaScript — call them from a backend server or serverless function (e.g., Netlify Functions) using environment variables.

---

## 🌐 Browser Compatibility

- **Voice Mode:** Chrome and Edge (Desktop & Android).
- **Type Mode & Text-to-Speech:** All modern browsers (including iOS Safari and Firefox).
